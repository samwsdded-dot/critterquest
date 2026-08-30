/* HUSH — interface.
 *
 * All DOM lives here. The engine never touches an element directly; it calls
 * into this module, which owns the markup it builds in init().
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var util = window.Hush.util;
  var story = window.Hush.story;

  var el = {};
  var cb = {};
  var logTimer = null;
  var choiceOpen = false;

  var MARKUP = [
    '<div id="hud" class="hidden">',
    '  <div id="objective"><span class="obj-tag">TONIGHT</span><span id="objective-text"></span></div>',
    '  <div id="meters">',
    '    <div class="meter" id="meter-fear"><div class="meter-label">FEAR</div><div class="meter-track"><div class="meter-fill" id="fear-fill"></div></div></div>',
    '    <div class="meter" id="meter-batt"><div class="meter-label">TORCH</div><div class="meter-track"><div class="meter-fill batt" id="batt-fill"></div></div></div>',
    "  </div>",
    '  <div id="inventory"></div>',
    '  <div id="mode-pill"><span id="mode-name">WALK</span><span class="key-hint">shift sneak · space run</span></div>',
    "</div>",
    '<div id="log"></div>',
    '<div id="cursor-label" class="hidden"><span id="cursor-verb"></span><span id="cursor-name"></span></div>',
    '<div id="marker" class="hidden"></div>',
    '<div id="vignette"></div>',
    '<div id="pulse"></div>',
    '<div id="hide-overlay" class="hidden">',
    '  <div class="slat slat-a"></div><div class="slat slat-b"></div>',
    '  <div id="hide-panel">',
    '    <div id="hide-where"></div>',
    '    <div id="breath-wrap"><div id="breath-track"><div id="breath-fill"></div></div><div id="breath-hint">hold <b>SPACE</b> or <b>mouse</b> to hold your breath</div></div>',
    '    <button id="hide-leave" class="ghost-btn">Climb back out</button>',
    "  </div>",
    "</div>",
    '<div id="choices" class="hidden"><div id="choice-box"><div id="choice-title"></div><div id="choice-list"></div></div></div>',
    '<div id="note-reader" class="hidden"><div id="note-box"><h3 id="note-title"></h3><div id="note-body"></div><button id="note-close" class="ghost-btn">Put it down</button></div></div>',
    '<div id="title" class="hidden">',
    '  <div id="title-inner">',
    '    <h1>HUSH</h1>',
    '    <p class="sub">a night in Ashgrove House</p>',
    '    <div id="title-buttons">',
    '      <button id="btn-begin" class="big-btn">Begin the night</button>',
    '      <button id="btn-help" class="ghost-btn">How to play</button>',
    "    </div>",
    '    <div id="quality-row">Detail: <button class="q-btn" data-q="low">Low</button><button class="q-btn" data-q="medium">Medium</button><button class="q-btn" data-q="high">High</button></div>',
    '    <p class="warn">Dark rooms, sudden noise. Headphones recommended.</p>',
    "  </div>",
    "</div>",
    '<div id="help" class="hidden"><div id="help-box">',
    "  <h3>How to play</h3>",
    "  <ul>",
    "    <li><b>Click a floor or a doorway</b> and you walk there.</li>",
    "    <li><b>Click a wardrobe, locker or cupboard</b> and you climb inside it.</li>",
    "    <li><b>Click a drawer, shelf or crate</b> and you search it. Searching is noisy.</li>",
    "    <li><b>Click a door</b> to open it — or, once through, to shut it again. It cannot work a handle. Every closed door costs it time.</li>",
    "    <li>Hold <b>Shift</b> to sneak. Hold <b>Space</b> to run — running is very loud.</li>",
    "    <li><b>F</b> toggles the torch. Light lets it see you from much further away.</li>",
    "    <li>While hidden, hold <b>Space</b> or the <b>mouse</b> to hold your breath when it comes close.</li>",
    "    <li><b>Q</b> and <b>E</b> turn the camera. <b>Esc</b> pauses.</li>",
    "  </ul>",
    '  <p class="goal">Three fuses. The cellar board. Then the front door.</p>',
    '  <button id="help-close" class="big-btn">Back</button>',
    "</div></div>",
    '<div id="pause" class="hidden"><div id="pause-box"><h3>Paused</h3>',
    '  <button id="btn-resume" class="big-btn">Continue</button>',
    '  <button id="btn-sound" class="ghost-btn">Sound: on</button>',
    '  <button id="btn-quit" class="ghost-btn">Give up and start again</button>',
    "</div></div>",
    '<div id="ending" class="hidden"><div id="ending-box">',
    '  <h2 id="ending-title"></h2><div id="ending-body"></div><div id="ending-stats"></div>',
    '  <button id="btn-again" class="big-btn">Again</button>',
    "</div></div>",
    '<div id="flash"></div>'
  ].join("");

  function $(id) {
    return document.getElementById(id);
  }

  function init(host, callbacks) {
    cb = callbacks || {};
    host.insertAdjacentHTML("beforeend", MARKUP);

    [
      "hud", "objective-text", "meters", "fear-fill", "batt-fill", "meter-batt", "inventory",
      "mode-pill", "mode-name", "log", "cursor-label", "cursor-verb", "cursor-name", "marker",
      "vignette", "pulse", "hide-overlay", "hide-where", "breath-fill", "breath-hint", "hide-leave",
      "choices", "choice-title", "choice-list", "note-reader", "note-title", "note-body", "note-close",
      "title", "btn-begin", "btn-help", "help", "help-close", "pause", "btn-resume", "btn-sound",
      "btn-quit", "ending", "ending-title", "ending-body", "ending-stats", "btn-again", "flash"
    ].forEach(function (id) {
      el[id] = $(id);
    });

    el["btn-begin"].addEventListener("click", function () {
      if (cb.onBegin) cb.onBegin();
    });
    el["btn-help"].addEventListener("click", function () {
      el.help.classList.remove("hidden");
    });
    el["help-close"].addEventListener("click", function () {
      el.help.classList.add("hidden");
    });
    el["note-close"].addEventListener("click", function () {
      hideNote();
    });
    el["hide-leave"].addEventListener("click", function (e) {
      e.stopPropagation();
      if (cb.onLeaveHide) cb.onLeaveHide();
    });
    el["btn-resume"].addEventListener("click", function () {
      if (cb.onResume) cb.onResume();
    });
    el["btn-quit"].addEventListener("click", function () {
      if (cb.onQuit) cb.onQuit();
    });
    el["btn-again"].addEventListener("click", function () {
      if (cb.onQuit) cb.onQuit();
    });
    el["btn-sound"].addEventListener("click", function () {
      if (cb.onToggleSound) cb.onToggleSound();
    });

    var qbtns = host.querySelectorAll(".q-btn");
    Array.prototype.forEach.call(qbtns, function (b) {
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(qbtns, function (o) {
          o.classList.remove("on");
        });
        b.classList.add("on");
        if (cb.onQuality) cb.onQuality(b.getAttribute("data-q"));
      });
    });
  }

  function setQualityButton(q) {
    var btns = document.querySelectorAll(".q-btn");
    Array.prototype.forEach.call(btns, function (b) {
      b.classList.toggle("on", b.getAttribute("data-q") === q);
    });
  }

  // --------------------------------------------------------------------------
  // Screens
  // --------------------------------------------------------------------------
  function showTitle() {
    el.title.classList.remove("hidden");
    el.hud.classList.add("hidden");
    el.ending.classList.add("hidden");
    el.pause.classList.add("hidden");
  }

  function startGame() {
    el.title.classList.add("hidden");
    el.help.classList.add("hidden");
    el.ending.classList.add("hidden");
    el.hud.classList.remove("hidden");
    el.log.innerHTML = "";
  }

  function showEnding(key, stats) {
    var e = story.endings[key] || story.endings.caught;
    el["ending-title"].textContent = e.title;
    el["ending-title"].className = "tone-" + e.tone;
    el["ending-body"].innerHTML = e.body
      .split("\n\n")
      .map(function (p) {
        return "<p>" + p.replace(/\n/g, "<br>") + "</p>";
      })
      .join("");
    el["ending-stats"].innerHTML = stats
      .map(function (s) {
        return "<span><b>" + s.v + "</b> " + s.k + "</span>";
      })
      .join("");
    el.ending.classList.remove("hidden");
    el.hud.classList.add("hidden");
    hideCursor();
    hideChoices();
  }

  function setPaused(on) {
    el.pause.classList.toggle("hidden", !on);
  }

  function setSoundLabel(on) {
    el["btn-sound"].textContent = "Sound: " + (on ? "on" : "off");
  }

  // --------------------------------------------------------------------------
  // HUD
  // --------------------------------------------------------------------------
  function setObjective(text) {
    if (el["objective-text"].textContent === text) return;
    el["objective-text"].textContent = text;
    el["objective-text"].parentElement.classList.remove("bump");
    void el["objective-text"].parentElement.offsetWidth;
    el["objective-text"].parentElement.classList.add("bump");
  }

  function setFear(v) {
    el["fear-fill"].style.width = util.clamp(v, 0, 100) + "%";
    el["fear-fill"].classList.toggle("hot", v > 68);
  }

  function setBattery(v, has) {
    el["meter-batt"].classList.toggle("dim", !has);
    el["batt-fill"].style.width = util.clamp(v, 0, 100) + "%";
    el["batt-fill"].classList.toggle("low", v < 22);
  }

  function setInventory(items) {
    var html = "";
    for (var i = 0; i < items.length; i++) {
      html += '<span class="chip' + (items[i].hot ? " hot" : "") + '">' + items[i].text + "</span>";
    }
    el.inventory.innerHTML = html;
  }

  function setMode(mode) {
    el["mode-name"].textContent = mode.toUpperCase();
    el["mode-pill"].className = "mode-" + mode;
  }

  // --------------------------------------------------------------------------
  // Feedback
  // --------------------------------------------------------------------------
  function log(text, cls) {
    var line = document.createElement("div");
    line.className = "log-line" + (cls ? " " + cls : "");
    line.textContent = text;
    el.log.appendChild(line);
    while (el.log.children.length > 4) el.log.removeChild(el.log.firstChild);
    window.clearTimeout(logTimer);
    logTimer = window.setTimeout(function () {
      el.log.classList.add("fade");
    }, 5200);
    el.log.classList.remove("fade");
  }

  function flash(color, strength) {
    el.flash.style.background = color;
    el.flash.style.opacity = strength;
    window.setTimeout(function () {
      el.flash.style.opacity = 0;
    }, 40);
  }

  function setDanger(t) {
    el.vignette.style.opacity = (0.35 + t * 0.5).toFixed(3);
    el.vignette.style.boxShadow = "inset 0 0 " + (110 + t * 220) + "px " + (30 + t * 90) + "px rgba(" + Math.round(10 + t * 60) + ",4,6,0.96)";
    el.pulse.style.opacity = (t * 0.5).toFixed(3);
  }

  function showCursor(verb, name, x, y, kind) {
    el["cursor-verb"].textContent = verb;
    el["cursor-name"].textContent = name || "";
    el["cursor-label"].className = "kind-" + (kind || "look");
    el["cursor-label"].style.transform = "translate(" + (x + 16) + "px," + (y + 14) + "px)";
    el["cursor-label"].classList.remove("hidden");
  }

  function hideCursor() {
    el["cursor-label"].classList.add("hidden");
  }

  // Position with left/top, because the ping animation owns `transform`.
  function showMarker(sx, sy) {
    el.marker.classList.remove("hidden");
    el.marker.style.left = sx - 22 + "px";
    el.marker.style.top = sy - 22 + "px";
    el.marker.classList.remove("ping");
    void el.marker.offsetWidth;
    el.marker.classList.add("ping");
  }

  // --------------------------------------------------------------------------
  // Choices
  // --------------------------------------------------------------------------
  function showChoices(title, options, onPick) {
    el["choice-title"].textContent = title;
    el["choice-list"].innerHTML = "";
    options.forEach(function (o, i) {
      var b = document.createElement("button");
      b.className = "choice" + (o.tone ? " " + o.tone : "");
      b.innerHTML = '<span class="c-key">' + (i + 1) + "</span><span class=\"c-main\">" + o.label + "</span>" + (o.hint ? '<span class="c-hint">' + o.hint + "</span>" : "");
      b.disabled = !!o.disabled;
      b.addEventListener("click", function () {
        hideChoices();
        onPick(o);
      });
      el["choice-list"].appendChild(b);
    });
    el.choices.classList.remove("hidden");
    choiceOpen = true;
  }

  function hideChoices() {
    el.choices.classList.add("hidden");
    choiceOpen = false;
  }

  function choicesVisible() {
    return choiceOpen;
  }

  function pickChoiceByIndex(i) {
    var btns = el["choice-list"].querySelectorAll("button");
    if (btns[i] && !btns[i].disabled) btns[i].click();
  }

  // --------------------------------------------------------------------------
  // Notes
  // --------------------------------------------------------------------------
  function showNote(note) {
    el["note-title"].textContent = note.title;
    el["note-body"].innerHTML = note.body
      .split("\n\n")
      .map(function (p) {
        return "<p>" + p.replace(/\n/g, "<br>") + "</p>";
      })
      .join("");
    el["note-reader"].classList.remove("hidden");
  }

  function hideNote() {
    el["note-reader"].classList.add("hidden");
    if (cb.onCloseNote) cb.onCloseNote();
  }

  function noteVisible() {
    return !el["note-reader"].classList.contains("hidden");
  }

  // --------------------------------------------------------------------------
  // Hiding
  // --------------------------------------------------------------------------
  function setHiding(on, where) {
    el["hide-overlay"].classList.toggle("hidden", !on);
    if (on) el["hide-where"].textContent = where;
  }

  function setBreath(fraction, holding, danger) {
    el["breath-fill"].style.width = util.clamp(fraction * 100, 0, 100) + "%";
    el["breath-fill"].classList.toggle("holding", holding);
    el["breath-fill"].classList.toggle("critical", fraction < 0.28);
    el["hide-overlay"].classList.toggle("danger", danger);
    el["breath-hint"].textContent = danger
      ? holding
        ? "…it is right there. Do not let go."
        : "IT IS COMING — hold SPACE or the mouse"
      : holding
      ? "holding…"
      : "hold SPACE or the mouse to hold your breath";
  }

  window.Hush.ui = {
    init: init,
    showTitle: showTitle,
    startGame: startGame,
    showEnding: showEnding,
    setPaused: setPaused,
    setSoundLabel: setSoundLabel,
    setQualityButton: setQualityButton,
    setObjective: setObjective,
    setFear: setFear,
    setBattery: setBattery,
    setInventory: setInventory,
    setMode: setMode,
    log: log,
    flash: flash,
    setDanger: setDanger,
    showCursor: showCursor,
    hideCursor: hideCursor,
    showMarker: showMarker,
    showChoices: showChoices,
    hideChoices: hideChoices,
    choicesVisible: choicesVisible,
    pickChoiceByIndex: pickChoiceByIndex,
    showNote: showNote,
    hideNote: hideNote,
    noteVisible: noteVisible,
    setHiding: setHiding,
    setBreath: setBreath,
    el: el
  };
})();
