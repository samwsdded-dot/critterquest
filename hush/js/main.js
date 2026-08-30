/* HUSH — boot and input.
 *
 * Wires the DOM, the keyboard and the pointer to the game object, then runs the
 * frame loop. Nothing here knows any rules.
 */
(function () {
  "use strict";

  var Hush = window.Hush;
  var cfg = Hush.config;
  var ui = Hush.ui;
  var audio = Hush.audio;

  var host = document.getElementById("game");
  var canvas = document.getElementById("view");
  var game = new Hush.Game(host, canvas);
  var started = false;

  // Handy from the console, and used by the smoke test.
  window.__game = game;

  // Shown instead of the game when the 3D context cannot be created at all.
  function failed(err) {
    if (window.console && console.error) console.error(err);
    game.running = false;
    var panel = document.getElementById("no-webgl");
    if (panel) panel.classList.remove("hidden");
  }

  // --------------------------------------------------------------------------
  // Settings
  // --------------------------------------------------------------------------
  function loadSettings() {
    try {
      var raw = window.localStorage.getItem(cfg.SAVE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) || {};
    } catch (e) {
      return {};
    }
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(cfg.SAVE_KEY, JSON.stringify({ quality: game.quality, sound: game.soundOn }));
    } catch (e) {
      /* private browsing — settings simply do not persist */
    }
  }

  var settings = loadSettings();
  game.quality = settings.quality || "medium";
  game.soundOn = settings.sound !== false;

  // --------------------------------------------------------------------------
  // UI wiring
  // --------------------------------------------------------------------------
  ui.init(host, {
    onBegin: function () {
      audio.init();
      audio.setEnabled(game.soundOn);
      // Decodes in the background; until it lands, the synth layer covers.
      audio.loadPack(Hush.sounds);
      try {
        game.newRun();
      } catch (e) {
        // No WebGL context, or the 3D library never arrived.
        failed(e);
        return;
      }
      started = true;
    },
    onQuality: function (q) {
      game.quality = q;
      saveSettings();
      if (game.renderer) game.applyQuality();
    },
    onLeaveHide: function () {
      game.leaveHide();
    },
    onCloseNote: function () {
      game.paused = false;
      game.time = performance.now() / 1000;
    },
    onResume: function () {
      setPaused(false);
    },
    onQuit: function () {
      ui.setPaused(false);
      ui.hideChoices();
      game.running = false;
      game.over = true;
      ui.showTitle();
      started = false;
    },
    onToggleSound: function () {
      game.soundOn = !game.soundOn;
      audio.setEnabled(game.soundOn);
      ui.setSoundLabel(game.soundOn);
      saveSettings();
    }
  });

  ui.setQualityButton(game.quality);
  ui.setSoundLabel(game.soundOn);
  ui.showTitle();

  function setPaused(on) {
    if (!started || game.over) return;
    game.paused = on;
    ui.setPaused(on);
    if (!on) game.time = performance.now() / 1000;
  }

  // --------------------------------------------------------------------------
  // Pointer
  // --------------------------------------------------------------------------
  canvas.addEventListener("mousemove", function (e) {
    game.mouse.x = e.clientX;
    game.mouse.y = e.clientY;
    game.mouse.inside = true;
  });

  canvas.addEventListener("mouseleave", function () {
    game.mouse.inside = false;
  });

  canvas.addEventListener("mousedown", function (e) {
    if (e.button !== 0) return;
    if (started && game.state && game.state.hiding) {
      game.state.holding = true;
      audio.breathStart();
    }
  });

  window.addEventListener("mouseup", function () {
    if (started && game.state && game.state.holding) {
      game.state.holding = false;
      audio.breathStop();
    }
  });

  canvas.addEventListener("click", function (e) {
    if (!started) return;
    audio.init();
    game.clickWorld(e.clientX, e.clientY);
  });

  canvas.addEventListener("contextmenu", function (e) {
    e.preventDefault();
  });

  // Touch: a tap is a click; a press-and-hold is held breath while hiding.
  canvas.addEventListener(
    "touchstart",
    function (e) {
      if (!started) return;
      audio.init();
      var t = e.changedTouches[0];
      if (game.state && game.state.hiding) {
        game.state.holding = true;
        audio.breathStart();
      } else {
        game.mouse.x = t.clientX;
        game.mouse.y = t.clientY;
        game.mouse.inside = true;
        game.clickWorld(t.clientX, t.clientY);
      }
      e.preventDefault();
    },
    { passive: false }
  );

  canvas.addEventListener("touchend", function () {
    if (started && game.state && game.state.holding) {
      game.state.holding = false;
      audio.breathStop();
    }
  });

  // --------------------------------------------------------------------------
  // Keyboard
  // --------------------------------------------------------------------------
  window.addEventListener("keydown", function (e) {
    var k = e.key.toLowerCase();

    if (k === "escape") {
      if (ui.noteVisible()) {
        ui.hideNote();
      } else if (ui.choicesVisible()) {
        ui.hideChoices();
      } else if (started && !game.over) {
        setPaused(!game.paused);
      }
      e.preventDefault();
      return;
    }

    if (ui.choicesVisible() && k >= "1" && k <= "9") {
      ui.pickChoiceByIndex(parseInt(k, 10) - 1);
      e.preventDefault();
      return;
    }

    if (!started || game.over) return;

    if (k === "shift") game.keys.shift = true;
    if (k === " " || k === "spacebar") {
      e.preventDefault();
      if (game.state.hiding) {
        if (!game.state.holding) {
          game.state.holding = true;
          audio.breathStart();
        }
      } else {
        game.keys.space = true;
      }
    }
    if (k === "f") {
      if (!game.state.torch) {
        ui.log("You have nothing to light.");
      } else if (game.player.battery <= 0) {
        ui.log("The cells are flat.");
      } else {
        game.player.torchOn = !game.player.torchOn;
        ui.log(game.player.torchOn ? "The beam wobbles out ahead of you." : "You kill the light and stand very still.");
      }
    }
    if (k === "q") game.camYawTarget += Math.PI / 4;
    if (k === "e") game.camYawTarget -= Math.PI / 4;
  });

  window.addEventListener("keyup", function (e) {
    var k = e.key.toLowerCase();
    if (k === "shift") game.keys.shift = false;
    if (k === " " || k === "spacebar") {
      game.keys.space = false;
      if (started && game.state && game.state.holding) {
        game.state.holding = false;
        audio.breathStop();
      }
    }
  });

  window.addEventListener("blur", function () {
    game.keys = {};
    if (started && game.state && game.state.holding) {
      game.state.holding = false;
      audio.breathStop();
    }
  });

  window.addEventListener("resize", function () {
    if (game.renderer) game.resize();
  });

  // --------------------------------------------------------------------------
  // Loop
  // --------------------------------------------------------------------------
  function tick() {
    window.requestAnimationFrame(tick);
    if (!game.renderer) return;
    game.frame();
  }

  var splash = document.getElementById("boot-splash");
  if (splash) splash.remove();
  tick();
})();
