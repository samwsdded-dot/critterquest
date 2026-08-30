/* HUSH — the game.
 *
 * Owns the renderer, the run state and the rules. The loop is:
 *
 *   click -> resolve a target -> solve a path -> walk -> perform the action
 *
 * Everything else (fear, breath, the Thing's interest in you) is a consequence
 * of where you chose to walk and how loudly you got there.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var cfg = window.Hush.config;
  var util = window.Hush.util;
  var house = window.Hush.house;
  var story = window.Hush.story;
  var nav = window.Hush.nav;
  var audio = window.Hush.audio;
  var ui = window.Hush.ui;

  function Game(host, canvas) {
    this.host = host;
    this.canvas = canvas;
    this.quality = "medium";
    this.running = false;
    this.paused = false;
    this.over = false;
    this.time = 0;
    this.camYaw = 0;
    this.camYawTarget = 0;
    this.shake = 0;
    this.keys = {};
    this.pointerDown = false;
    this.mouse = { x: 0, y: 0, inside: false };
    this.hover = null;
    this.pending = null;
    this.busy = null;
    this.soundOn = true;
  }

  // ==========================================================================
  // Boot
  // ==========================================================================
  // The renderer is made once and kept: a canvas only ever gets one WebGL
  // context, so a quality change adjusts the existing one rather than
  // rebuilding it.
  Game.prototype.createRenderer = function () {
    var renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance"
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.5;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;
    this.applyQuality();
    this.resize();
  };

  Game.prototype.applyQuality = function () {
    var q = this.quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === "low" ? 0.85 : q === "medium" ? 1.4 : 2));
    this.renderer.shadowMap.enabled = q !== "low";
    this.resize();
  };

  Game.prototype.buildScene = function () {
    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.Fog(0x03040a, 17, 42);

    // Just enough moonlight to read the shape of a room. Detail is the torch's
    // job; this only stops the screen being a black rectangle.
    scene.add(new THREE.AmbientLight(0x2a3855, 1.45));
    scene.add(new THREE.HemisphereLight(0x33436a, 0x12111a, 1.0));
    var moon = new THREE.DirectionalLight(0x4a6a9c, 0.7);
    moon.position.set(-14, 20, 8);
    scene.add(moon);

    this.scene = scene;
    this.world = window.Hush.build.world(scene, this.quality);

    nav.build(this.world.blockers, this.lockedDoorIds());
    nav.setOccluders(this.world.occluderSegs, this.world.occluderRects);
    nav.setDoorOccluders(
      this.world.doors.map(function (d) {
        var s = d.blockSeg;
        return { x0: s.x0, z0: s.z0, x1: s.x1, z1: s.z1, door: d };
      })
    );

    var aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    this.camera = new THREE.PerspectiveCamera(50, aspect, 0.4, 120);
    this.camera.position.set(house.start.x, cfg.CAM_HEIGHT, house.start.z + cfg.CAM_DIST);
    this.camLook = new THREE.Vector3(house.start.x, 1, house.start.z);

    this.player = new window.Hush.Player(scene);
    this.monster = new window.Hush.Monster(scene, this.rnd);
    this.interact = new window.Hush.Interact(this.camera, this.world);

    if (this.quality !== "low") {
      this.player.torch.castShadow = true;
      this.player.torch.shadow.mapSize.set(this.quality === "high" ? 1024 : 512, this.quality === "high" ? 1024 : 512);
      this.player.torch.shadow.camera.near = 0.4;
      this.player.torch.shadow.camera.far = cfg.TORCH_RANGE + 4;
      this.player.torch.shadow.bias = -0.0022;
    }
  };

  Game.prototype.lockedDoorIds = function () {
    var out = [];
    var st = this.state;
    house.doors.forEach(function (d) {
      if (!d.locked) return;
      if (d.locked === "cellar_key" && st && st.cellarUnlocked) return;
      if (d.locked === "power" && st && st.power) return;
      out.push(d.id);
    });
    return out;
  };

  // ==========================================================================
  // A new night
  // ==========================================================================
  Game.prototype.newRun = function (seed) {
    this.seed = seed === undefined ? Math.floor(Math.random() * 1e9) : seed;
    this.rnd = util.rng(this.seed);
    this.runId = (this.runId || 0) + 1;
    window.clearTimeout(this.endTimer);

    this.state = {
      torch: false,
      fuses: 0,
      batteries: 0,
      hasKey: false,
      cellarUnlocked: false,
      power: false,
      searched: {},
      read: {},
      fear: 0,
      breath: cfg.BREATH_MAX,
      hiding: null,
      holding: false,
      caughtTimer: 0,
      notesRead: 0,
      doorsClosed: 0,
      whisperTimer: 30,
      wakeTimer: 26,
      elapsed: 0
    };
    this.over = false;
    this.paused = false;
    this.pending = null;
    this.busy = null;

    if (this.scene) this.disposeScene();
    if (!this.renderer) this.createRenderer();
    else this.applyQuality();
    this.buildScene();
    this.distributeLoot();

    this.player.placeAt(house.start.x, house.start.z, Math.PI * 0.15);
    this.monster.placeAt(house.monsterStart.x, house.monsterStart.z);
    this.monster.setStage(0);

    this.camYaw = 0;
    this.camYawTarget = 0;
    this.snapCamera();

    ui.startGame();
    ui.setDanger(0);
    ui.setHiding(false);
    this.refreshHud();
    ui.log("You wake in the dark with your heart already going.", "big");
    ui.log("There is a note on the floor by the bed, in your own handwriting.");
    this.running = true;
    this.time = performance.now() / 1000;
  };

  Game.prototype.disposeScene = function () {
    var self = this;
    this.scene.traverse(function (o) {
      if (o.isMesh) {
        if (o.geometry) o.geometry.dispose();
      }
    });
    this.scene = null;
    self.world = null;
  };

  // Fuses, the key and spare batteries are scattered differently every night.
  Game.prototype.distributeLoot = function () {
    var containers = this.world.hotspots.filter(function (h) {
      return h.kind === "search" && h.id !== "c_nightstand";
    });
    util.shuffle(containers, this.rnd);

    var loot = {};
    loot.c_nightstand = ["torch", "battery"];

    var cellarRoom = house.roomById("cellar");
    var keyIndex = 0;
    for (var i = 0; i < containers.length; i++) {
      var c = containers[i];
      var inCellar = c.x >= cellarRoom.x0 && c.x <= cellarRoom.x1 && c.z >= cellarRoom.z0 && c.z <= cellarRoom.z1;
      if (!inCellar) {
        keyIndex = i;
        break;
      }
    }
    loot[containers[keyIndex].id] = ["key"];
    containers.splice(keyIndex, 1);

    for (var f = 0; f < cfg.FUSES_NEEDED && f < containers.length; f++) {
      loot[containers[f].id] = ["fuse"];
    }
    for (var b = cfg.FUSES_NEEDED; b < cfg.FUSES_NEEDED + 3 && b < containers.length; b++) {
      loot[containers[b].id] = ["battery"];
    }
    this.loot = loot;
  };

  // ==========================================================================
  // Camera
  // ==========================================================================
  Game.prototype.cameraAnchor = function () {
    var st = this.state;
    if (st.hiding) {
      return { x: st.hiding.x, z: st.hiding.z, height: 2.9, dist: 3.8, look: 1.35 };
    }
    return { x: this.player.x, z: this.player.z, height: cfg.CAM_HEIGHT, dist: cfg.CAM_DIST, look: 1.1 };
  };

  Game.prototype.snapCamera = function () {
    var a = this.cameraAnchor();
    this.camera.position.set(a.x + Math.sin(this.camYaw) * a.dist, a.height, a.z + Math.cos(this.camYaw) * a.dist);
    this.camLook.set(a.x, a.look, a.z);
    this.camera.lookAt(this.camLook);
  };

  Game.prototype.updateCamera = function (dt) {
    this.camYaw = util.damp(this.camYaw, this.camYawTarget, 6, dt);
    var a = this.cameraAnchor();
    var want = new THREE.Vector3(
      a.x + Math.sin(this.camYaw) * a.dist,
      a.height,
      a.z + Math.cos(this.camYaw) * a.dist
    );

    var k = this.state.hiding ? 5.5 : cfg.CAM_LERP;
    this.camera.position.x = util.damp(this.camera.position.x, want.x, k, dt);
    this.camera.position.y = util.damp(this.camera.position.y, want.y, k, dt);
    this.camera.position.z = util.damp(this.camera.position.z, want.z, k, dt);

    this.camLook.x = util.damp(this.camLook.x, a.x, k, dt);
    this.camLook.y = util.damp(this.camLook.y, a.look, k, dt);
    this.camLook.z = util.damp(this.camLook.z, a.z, k, dt);

    // Shake scales with fear and spikes when something happens.
    var tremor = (this.state.fear / 100) * cfg.CAM_SHAKE + this.shake;
    this.shake = util.damp(this.shake, 0, 4, dt);
    if (tremor > 0.001) {
      var t = this.time * 21;
      this.camera.position.x += Math.sin(t * 1.7) * tremor * 0.11;
      this.camera.position.y += Math.sin(t * 2.3) * tremor * 0.08;
      this.camera.position.z += Math.cos(t * 1.9) * tremor * 0.11;
    }
    this.camera.lookAt(this.camLook);
  };

  // Fade any wall standing between the camera and the space around the player.
  // Where a world point sits across the screen, for stereo placement. The
  // camera can be turned, so this follows its current heading rather than +X.
  Game.prototype.panAt = function (x, z) {
    var dx = x - this.camLook.x;
    var dz = z - this.camLook.z;
    return util.clamp((dx * Math.cos(this.camYaw) - dz * Math.sin(this.camYaw)) / 9, -1, 1);
  };

  Game.prototype.updateWallFade = function (dt) {
    var cx = this.camera.position.x;
    var cz = this.camera.position.z;
    var a = this.cameraAnchor();
    var dx = a.x - cx;
    var dz = a.z - cz;
    var len = Math.max(0.001, Math.sqrt(dx * dx + dz * dz));
    var px = (-dz / len) * 3.0;
    var pz = (dx / len) * 3.0;

    var probes = [
      [a.x, a.z],
      [a.x + px, a.z + pz],
      [a.x - px, a.z - pz]
    ];

    for (var i = 0; i < this.world.walls.length; i++) {
      var w = this.world.walls[i];
      if (!w.userData.full) continue;
      var s = w.userData.seg;
      var blocks = false;
      for (var p = 0; p < probes.length && !blocks; p++) {
        blocks = segCross(cx, cz, probes[p][0], probes[p][1], s.x0, s.z0, s.x1, s.z1);
      }
      var want = blocks ? 0.1 : 1;
      w.material.opacity = util.damp(w.material.opacity, want, 9, dt);
      w.castShadow = this.quality !== "low" && w.material.opacity > 0.55;
    }
  };

  function segCross(ax, az, bx, bz, cx, cz, dx, dz) {
    var r1 = bx - ax;
    var r2 = bz - az;
    var s1 = dx - cx;
    var s2 = dz - cz;
    var den = r1 * s2 - r2 * s1;
    if (Math.abs(den) < 1e-9) return false;
    var t = ((cx - ax) * s2 - (cz - az) * s1) / den;
    var u = ((cx - ax) * r2 - (cz - az) * r1) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  }

  // ==========================================================================
  // Lights
  // ==========================================================================
  Game.prototype.updateLights = function (dt) {
    var maxOn = this.quality === "low" ? 3 : this.quality === "medium" ? 4 : 6;
    var px = this.player.x;
    var pz = this.player.z;

    var list = this.world.lamps.slice().sort(function (a, b) {
      return util.dist2(a.x, a.z, px, pz) - util.dist2(b.x, b.z, px, pz);
    });

    for (var i = 0; i < list.length; i++) {
      var l = list[i];
      var lit = l.on && i < maxOn;
      if (!lit) {
        l.light.visible = false;
        l.bulb.emissiveIntensity = util.damp(l.bulb.emissiveIntensity, l.on ? 0.7 : 0, 6, dt);
        continue;
      }
      // Emergency bulbs stutter; restored mains light is steadier but not calm.
      var jitter = l.def.emergency && !this.state.power ? 0.45 + 0.55 * Math.abs(Math.sin(this.time * 9.1 + l.x)) : 1;
      if (Math.random() < 0.004) jitter *= 0.2;
      l.light.visible = true;
      l.light.intensity = util.damp(l.light.intensity, l.def.power * 40 * jitter, 12, dt);
      l.bulb.emissiveIntensity = util.damp(l.bulb.emissiveIntensity, 1.6 * jitter, 12, dt);
    }
  };

  Game.prototype.restorePower = function () {
    this.state.power = true;
    this.world.lamps.forEach(function (l) {
      l.on = true;
    });
    this.world.doors.forEach(function (d) {
      if (d.lockKind === "power") d.locked = false;
    });
    nav.build(null, this.lockedDoorIds());
    this.monster.setStage(4);
    this.monster.wake();
    audio.power();
    ui.flash("#fff3d0", 0.55);
    this.shake = 0.8;
    ui.log("Every lamp in the house comes on at once.", "big");
    ui.log("Somewhere behind you, something stops pretending.", "bad");
    window.setTimeout(function () {
      audio.scream();
    }, 1400);
  };

  // ==========================================================================
  // Noise
  // ==========================================================================
  Game.prototype.noise = function (x, z, radius, loudness) {
    var loud = loudness === undefined ? radius : loudness;
    if (this.monster.state === "dormant") {
      // Anything really loud brings the night forward.
      if (loud >= 25) {
        this.monster.wake();
        audio.stinger();
        this.shake = 0.5;
      } else if (radius >= cfg.NOISE_SEARCH) {
        this.state.wakeTimer = Math.min(this.state.wakeTimer, 4);
      }
    }
    this.monster.hear(x, z, radius, loud);
  };

  // ==========================================================================
  // Actions
  // ==========================================================================
  Game.prototype.clickWorld = function (clientX, clientY) {
    if (this.over || this.paused || ui.noteVisible() || ui.choicesVisible()) return;
    var st = this.state;
    if (st.hiding) return;
    if (this.player.state === "dead") return;

    var rect = this.canvas.getBoundingClientRect();
    var hit = this.interact.pick(clientX, clientY, rect);
    if (!hit) return;

    if (hit.hotspot) {
      this.targetHotspot(hit.hotspot);
      return;
    }
    if (hit.room) {
      var p = hit.point;
      if (this.player.goTo(p.x, p.z)) {
        this.pending = null;
        this.busy = null;
        var v = new THREE.Vector3(p.x, 0.1, p.z).project(this.camera);
        ui.showMarker(((v.x + 1) / 2) * rect.width, ((-v.y + 1) / 2) * rect.height);
        audio.ui("click");
      } else {
        ui.log("You can't get there from here.");
      }
    }
  };

  Game.prototype.targetHotspot = function (hs) {
    var approach;
    if (hs.kind === "door") {
      approach = this.interact.approachDoor(hs.door, this.player.x, this.player.z);
      // Doors swing open as you reach them. Remember what the click asked for,
      // or walking up to a shut door would open it and then the click would
      // immediately close it again.
      this.doorIntent = hs.door.open ? "close" : "open";
    }  else {
      approach = this.interact.approachFor(hs);
    }
    var d = util.dist(this.player.x, this.player.z, approach.x, approach.z);
    this.busy = null;

    if (d < 1.3) {
      this.pending = null;
      this.player.stop();
      this.performAction(hs);
      return;
    }
    if (this.player.goTo(approach.x, approach.z)) {
      this.pending = hs;
      audio.ui("click");
    } else {
      this.pending = null;
      ui.log("You can't reach that.");
    }
  };

  Game.prototype.performAction = function (hs) {
    var st = this.state;
    this.player.faceToward(hs.x, hs.z);

    switch (hs.kind) {
      case "door":
        this.actDoor(hs.door);
        break;
      case "hide":
        this.actHide(hs);
        break;
      case "search":
        if (st.searched[hs.id]) {
          ui.log("You have already been through it.");
          break;
        }
        this.busy = { t: cfg.SEARCH_TIME, kind: "search", hs: hs, noiseAt: 0 };
        ui.log("You go through the " + hs.label.toLowerCase() + "…");
        break;
      case "read":
        if (this.monster.state === "hunt") {
          ui.log("Not now. Not with that in the room.", "bad");
          break;
        }
        st.read[hs.id] = true;
        st.notesRead++;
        ui.showNote(story.notes[hs.note]);
        this.paused = true;
        break;
      case "lure":
        this.actPiano(hs);
        break;
      case "use":
        this.actUse(hs);
        break;
      default:
        ui.log("Nothing to do with that.");
    }
  };

  Game.prototype.finishSearch = function (hs) {
    var st = this.state;
    st.searched[hs.id] = true;
    var found = this.loot[hs.id];
    if (!found || !found.length) {
      ui.log(util.pick(story.emptySearch, this.rnd));
      return;
    }
    var self = this;
    found.forEach(function (item) {
      if (item === "torch") {
        st.torch = true;
        self.player.torchOn = true;
        ui.log("A rubber torch, cold and heavy. It still works.", "good");
      } else if (item === "fuse") {
        st.fuses++;
        self.monster.setStage(Math.min(3, st.fuses));
        audio.fuse();
        ui.log("A ceramic fuse. " + st.fuses + " of " + cfg.FUSES_NEEDED + ".", "good");
        if (st.fuses === cfg.FUSES_NEEDED) ui.log("That is all three. The board is in the cellar.", "good");
      } else if (item === "key") {
        st.hasKey = true;
        ui.log("A long iron key, greasy with use. The cellar.", "good");
      } else if (item === "battery") {
        st.batteries++;
        self.player.battery = Math.min(100, self.player.battery + cfg.BATTERY_PICKUP);
        ui.log("Spare cells. The torch drinks them gratefully.", "good");
      }
    });
    audio.pickup();
    this.refreshHud();
  };

  Game.prototype.actDoor = function (door) {
    var st = this.state;

    if (door.locked) {
      if (door.lockKind === "cellar_key" && st.hasKey) {
        door.locked = false;
        st.cellarUnlocked = true;
        nav.build(null, this.lockedDoorIds());
        audio.door("open");
        ui.log("The iron key turns. Cold air comes up at you.", "good");
        this.setDoorOpen(door, true);
        this.noise(door.center.x, door.center.z, cfg.NOISE_DOOR);
        this.refreshHud();
        return;
      }
      audio.door("locked");
      var self = this;
      if (door.lockKind === "power") {
        ui.showChoices("The front door will not move. The bolt is electric, and dead.", [
          { label: "Put your shoulder to it", hint: "very loud, and it will not work", tone: "bad" },
          { label: "Step back" }
        ], function (opt) {
          if (opt.label.indexOf("shoulder") >= 0) {
            audio.door("slam");
            self.shake = 0.7;
            self.noise(door.center.x, door.center.z, cfg.NOISE_SLAM);
            ui.log("The frame shudders. The bolt does not care.", "bad");
            ui.log("Something a long way off starts moving toward the noise.", "bad");
          }
        });
      } else {
        ui.log("Locked. There is a keyhole, and no key in it.");
      }
      return;
    }

    // The cellar has a bar on the inside. Once the power is back, staying put
    // is a real option — a worse one than leaving, but a survivable one.
    if (door.def.id === "d_pantry_cellar" && st.power && house.roomAt(this.player.x, this.player.z).id === "cellar") {
      var self2 = this;
      ui.showChoices("There is a bar for this door, on this side.", [
        { label: "Drop the bar and wait for morning", hint: "you would not have to cross the house again", tone: "grey" },
        { label: "Leave it. The front door is open to you now." }
      ], function (opt) {
        if (opt.label.indexOf("Drop the bar") === 0) {
          self2.setDoorOpen(door, false);
          audio.door("slam");
          self2.endRun("bar");
        }
      });
      return;
    }

    var intent = this.doorIntent || (door.open ? "close" : "open");
    this.doorIntent = null;

    if (intent === "close") {
      if (!door.open) {
        ui.log("It is already shut.");
        return;
      }
      this.setDoorOpen(door, false);
      door.manualClosed = true;
      st.doorsClosed++;
      audio.door("close", this.panAt(door.center.x, door.center.z));
      this.noise(door.center.x, door.center.z, 3.2);
      ui.log("You ease it shut. Every second counts later.");
    } else {
      if (!door.open) {
        audio.door("open", this.panAt(door.center.x, door.center.z));
        this.noise(door.center.x, door.center.z, cfg.NOISE_DOOR * 0.6);
      }
      this.setDoorOpen(door, true);
      door.manualClosed = false;
    }

    if (door.def.id === "d_front" && door.open) this.endRun("escape");
  };

  Game.prototype.setDoorOpen = function (door, open) {
    door.open = open;
    door.target = open ? 1 : 0;
  };

  Game.prototype.actHide = function (hs) {
    var st = this.state;
    var spot = { x: hs.x, z: hs.z, label: hs.label, tight: !!hs.tight, id: hs.id };
    st.hiding = spot;
    st.breath = cfg.BREATH_MAX;
    st.holding = false;
    this.player.enterHide(spot);
    ui.setHiding(true, hs.label);
    ui.setBreath(1, false, false);
    ui.log("You fold yourself into the " + hs.label.toLowerCase() + " and pull it closed.");
    audio.door("close");
    this.noise(hs.x, hs.z, 2.6);
    // If it was already interested in this part of the house, it comes to look.
    this.monster.suspectHide(spot);
  };

  Game.prototype.leaveHide = function () {
    var st = this.state;
    if (!st.hiding) return;
    var spot = st.hiding;
    var out = nav.nearestWalkable(spot.x, spot.z) || { x: spot.x, z: spot.z };
    st.hiding = null;
    st.holding = false;
    audio.breathStop();
    this.player.exitHide();
    this.player.placeAt(out.x, out.z, this.player.yaw);
    ui.setHiding(false);
    this.noise(out.x, out.z, 2.4);
  };

  Game.prototype.actPiano = function (hs) {
    var self = this;
    ui.showChoices("The lid is up. The keys are yellow as old teeth.", [
      { label: "Bring your hand down on the keys", hint: "it will hear this from anywhere", tone: "bad" },
      { label: "Press one key, very softly", hint: "a small noise, close by" },
      { label: "Close the lid and step away" }
    ], function (opt) {
      if (opt.label.indexOf("down on the keys") >= 0) {
        audio.piano(self.panAt(hs.x, hs.z));
        self.noise(hs.x, hs.z, 40, 60);
        self.monster.wake();
        ui.log("The chord goes through the house like a hand through water.", "bad");
        ui.log("Whatever it was doing, it is doing this now.", "bad");
      } else if (opt.label.indexOf("one key") >= 0) {
        audio.piano(self.panAt(hs.x, hs.z));
        self.noise(hs.x, hs.z, 9, 12);
        ui.log("One note. It hangs there far longer than it should.");
      } else {
        ui.log("You lower the lid without a sound.");
      }
    });
  };

  Game.prototype.actUse = function (hs) {
    var st = this.state;
    var self = this;

    if (hs.use === "fusebox") {
      if (st.power) {
        ui.log("The board hums. It is doing all it can.");
        return;
      }
      if (st.fuses < cfg.FUSES_NEEDED) {
        ui.log("Three empty slots. You have " + st.fuses + ".");
        return;
      }
      ui.showChoices("Three fuses, three slots. The house is very quiet.", [
        { label: "Seat them and throw the switch", hint: "the lights come up — and so does it", tone: "bad" },
        { label: "Wait. Not yet." }
      ], function (opt) {
        if (opt.label.indexOf("Seat") === 0) self.restorePower();
      });
      return;
    }

    if (hs.use === "mirror") {
      var lines = [
        "You look older than you did yesterday. Yesterday was six days ago.",
        "Your reflection is a beat late. You decide not to test it again.",
        "There is nothing behind you. You check twice anyway."
      ];
      ui.log(util.pick(lines, this.rnd));
      this.state.fear = Math.min(100, this.state.fear + 8);
      audio.whisper();
      return;
    }

    if (hs.use === "fridge") {
      ui.log("Warm inside, and sweet, and you close it again straight away.");
      this.noise(hs.x, hs.z, 4);
      return;
    }

    if (hs.use === "clock") {
      ui.showChoices("The clock stopped at eleven. The key is still in the winder.", [
        { label: "Wind it", hint: "it will chime — loud, and not where you are going", tone: "bad" },
        { label: "Leave it stopped" }
      ], function (opt) {
        if (opt.label === "Wind it") {
          audio.clock();
          self.noise(hs.x, hs.z, 30, 45);
          self.monster.wake();
          ui.log("One chime, then another. The hall fills up with it.");
        } else {
          ui.log("Eleven o'clock, indefinitely.");
        }
      });
    }
  };

  // ==========================================================================
  // Endings
  // ==========================================================================
  Game.prototype.endRun = function (key) {
    if (this.over) return;
    this.over = true;
    this.running = false;
    audio.breathStop();
    ui.setHiding(false);
    ui.hideChoices();

    if (key === "caught" || key === "breath") {
      audio.scream();
      ui.flash("#5a0a08", 0.85);
      this.player.die();
    }

    var st = this.state;
    var mins = Math.floor(st.elapsed / 60);
    var secs = Math.floor(st.elapsed % 60);
    var self = this;
    var runId = this.runId;
    this.endTimer = window.setTimeout(function () {
      // A quick restart must not be interrupted by the previous run's card.
      if (self.runId !== runId) return;
      ui.showEnding(key, [
        { k: "survived", v: mins + "m " + (secs < 10 ? "0" : "") + secs + "s" },
        { k: "fuses found", v: st.fuses + "/" + cfg.FUSES_NEEDED },
        { k: "notes read", v: st.notesRead },
        { k: "doors shut", v: st.doorsClosed }
      ]);
      self.renderOnce();
    }, key === "escape" ? 900 : 1500);
  };

  // ==========================================================================
  // Per-frame update
  // ==========================================================================
  Game.prototype.update = function (dt) {
    var st = this.state;
    var player = this.player;
    var monster = this.monster;

    st.elapsed += dt;

    // ---- Movement mode ----------------------------------------------------
    if (!st.hiding) {
      var mode = this.keys.shift ? "sneak" : this.keys.space ? "run" : "walk";
      if (mode !== player.mode) {
        player.mode = mode;
        ui.setMode(mode);
      }
    }

    // ---- Busy actions -----------------------------------------------------
    if (this.busy) {
      this.busy.t -= dt;
      this.busy.noiseAt -= dt;
      if (this.busy.noiseAt <= 0) {
        this.busy.noiseAt = 0.45;
        audio.search();
        this.noise(player.x, player.z, cfg.NOISE_SEARCH);
      }
      if (this.busy.t <= 0) {
        var done = this.busy;
        this.busy = null;
        if (done.kind === "search") this.finishSearch(done.hs);
      }
    }

    // ---- Player -----------------------------------------------------------
    var arrived = player.update(dt, st.fear);
    if (arrived && this.pending) {
      var hs = this.pending;
      this.pending = null;
      this.performAction(hs);
    }

    // Footsteps and the noise they make.
    while (player.events.length) {
      var ev = player.events.shift();
      if (ev.type === "footstep") {
        var room = house.roomAt(player.x, player.z);
        audio.footstep(room ? room.floor : "wood", ev.effort);
        var r = player.noiseRadius();
        // The hall runner is over bare board — it carries.
        if (room && room.id === "hall") r *= 1.35;
        if (r > 0) this.noise(player.x, player.z, r);
      }
    }

    // Doors swing open as you reach them; ones you shut on purpose stay shut.
    if (!st.hiding && player.isMoving()) {
      for (var i = 0; i < this.world.doors.length; i++) {
        var d = this.world.doors[i];
        if (d.open || d.locked || d.manualClosed) continue;
        if (util.dist2(player.x, player.z, d.center.x, d.center.z) < 1.32) {
          this.setDoorOpen(d, true);
          audio.door("open", this.panAt(d.center.x, d.center.z));
          this.noise(d.center.x, d.center.z, cfg.NOISE_DOOR * 0.5);
        }
      }
    }

    // ---- Door animation ---------------------------------------------------
    for (var j = 0; j < this.world.doors.length; j++) {
      var dr = this.world.doors[j];
      dr.angle = util.damp(dr.angle, dr.target, 6, dt);
      dr.pivot.rotation.y = dr.baseRot + dr.angle * 1.72 * dr.swing;
    }

    // ---- The Thing --------------------------------------------------------
    if (monster.state === "dormant") {
      st.wakeTimer -= dt;
      if (st.wakeTimer <= 0) {
        st.wakeTimer = Infinity;
        monster.wake();
        audio.stinger();
        this.shake = 0.5;
        ui.log("Somewhere in the house, something that was still is not still.", "bad");
      }
    }

    var playerRoom = house.roomAt(player.x, player.z);
    monster.update(dt, { player: player, doors: this.world.doors, playerRoom: playerRoom });
    this.handleMonsterEvents();

    // ---- Fear -------------------------------------------------------------
    var mDist = util.dist(player.x, player.z, monster.x, monster.z);
    var monsterAwake = monster.state !== "dormant";
    var youSeeIt = monsterAwake && mDist < 18 && nav.sightLine(player.x, player.z, monster.x, monster.z, true);
    var itSeesYou = monster.state === "hunt";

    var dFear = 0;
    var threatened = false;
    if (st.hiding) {
      dFear = cfg.FEAR_HIDDEN_CALM;
      if (monsterAwake && mDist < 5) dFear = cfg.FEAR_NEAR * 1.2;
    } else {
      if (itSeesYou) {
        dFear += cfg.FEAR_SEEN;
        threatened = true;
      } else if (youSeeIt) {
        dFear += cfg.FEAR_NEAR * 0.8;
        threatened = true;
      }
      if (monsterAwake && mDist < cfg.PANIC_DIST) {
        dFear += cfg.FEAR_NEAR * (1 - mDist / cfg.PANIC_DIST);
        threatened = true;
      }
      if (!threatened) {
        var lit = player.torchOn && player.battery > 0;
        dFear = lit ? cfg.FEAR_CALM : cfg.FEAR_DARK;
      }
    }
    st.fear = util.clamp(st.fear + dFear * dt, 0, 100);

    if (st.fear >= cfg.GASP_THRESHOLD && !st.hiding && !this.over) {
      st.fear = 62;
      audio.gasp();
      this.shake = 0.6;
      this.noise(player.x, player.z, cfg.NOISE_GASP);
      ui.log("Your breath goes out of you in one ragged pull.", "bad");
    }

    // ---- Hiding and breath -----------------------------------------------
    if (st.hiding) this.updateHiding(dt, mDist);

    // ---- Ambience ---------------------------------------------------------
    st.whisperTimer -= dt;
    if (st.whisperTimer <= 0) {
      st.whisperTimer = 40 + this.rnd() * 50;
      if (!st.hiding && monster.state !== "hunt") {
        ui.log(util.pick(story.whispers, this.rnd), "whisper");
        audio.whisper();
      }
    }

    // ---- Presentation -----------------------------------------------------
    var tension = util.clamp(st.fear / 100 * 0.7 + (itSeesYou ? 0.4 : 0) + (monsterAwake ? 0.12 : 0), 0, 1);
    audio.setTension(tension);
    audio.update(dt, st.fear > 22 || !!st.hiding);
    ui.setDanger(util.clamp(st.fear / 100, 0, 1));
    ui.setFear(st.fear);
    ui.setBattery(player.battery, st.torch);
    this.updateObjective();

    this.updateCamera(dt);
    this.updateWallFade(dt);
    this.updateLights(dt);
    this.updateHover();
  };

  Game.prototype.updateHiding = function (dt, mDist) {
    var st = this.state;
    var monster = this.monster;
    var spot = st.hiding;
    var inspecting = monster.state === "inspect" && monster.inspectSpot && monster.inspectSpot.id === spot.id;
    var danger = inspecting || (monster.state !== "dormant" && mDist < 4.2);

    var holding = st.holding;
    if (holding) {
      var strain = 1 + (st.fear / 100) * cfg.BREATH_FEAR_PENALTY + (spot.tight ? 0.25 : 0);
      st.breath -= dt * strain;
      audio.breathStrain(1 - util.clamp(st.breath / cfg.BREATH_MAX, 0, 1));
    } else {
      st.breath = Math.min(cfg.BREATH_MAX, st.breath + cfg.BREATH_RECOVER * dt);
    }

    if (st.breath <= 0) {
      st.holding = false;
      audio.breathStop();
      audio.gasp();
      st.breath = cfg.BREATH_MAX * 0.35;
      this.noise(spot.x, spot.z, cfg.NOISE_GASP);
      if (danger) {
        this.endRun("breath");
        return;
      }
      ui.log("You cannot hold it any longer. The sound is small, and quite loud enough.", "bad");
    }

    if (danger && !holding) {
      st.caughtTimer += dt;
      if (st.caughtTimer > 1.1) {
        this.endRun("caught");
        return;
      }
    } else {
      st.caughtTimer = Math.max(0, st.caughtTimer - dt * 0.8);
    }

    ui.setBreath(util.clamp(st.breath / cfg.BREATH_MAX, 0, 1), holding, danger);
  };

  Game.prototype.handleMonsterEvents = function () {
    var st = this.state;
    while (this.monster.events.length) {
      var e = this.monster.events.shift();
      switch (e.type) {
        case "spotted":
          audio.stinger();
          this.shake = 0.9;
          ui.log("IT HAS SEEN YOU.", "bad");
          break;
        case "lostYou":
          ui.log("It stops. It is listening for you.");
          break;
        case "caught":
          this.endRun("caught");
          break;
        case "growl":
          audio.growl(e.near, this.panAt(e.x, e.z));
          break;
        case "shoulderDoor":
          audio.door("locked");
          break;
        case "forcedDoor":
          audio.door("slam", this.panAt(e.x, e.z));
          this.shake = Math.max(this.shake, 0.35);
          if (util.dist(this.player.x, this.player.z, e.x, e.z) < 22) ui.log("A door goes in somewhere behind you.", "bad");
          break;
        case "inspect":
          if (st.hiding && e.spot.id === st.hiding.id) {
            ui.log("It is standing right outside.", "bad");
            this.shake = 0.4;
          }
          break;
        case "inspectDone":
          if (st.hiding) ui.log("It moves off. Slowly.");
          break;
        case "woke":
          break;
      }
    }
  };

  Game.prototype.updateObjective = function () {
    var st = this.state;
    var o = story.objectives;
    var text;
    if (!st.torch) text = o.torch;
    else if (st.fuses < cfg.FUSES_NEEDED) text = "Find three fuses. You have " + st.fuses + ".";
    else if (!st.cellarUnlocked && !st.hasKey) text = o.key;
    else if (!st.power) text = st.cellarUnlocked ? o.board : o.cellar;
    else text = o.escape;
    ui.setObjective(text);
  };

  Game.prototype.refreshHud = function () {
    var st = this.state;
    var items = [];
    items.push({ text: "FUSE " + st.fuses + "/" + cfg.FUSES_NEEDED, hot: st.fuses === cfg.FUSES_NEEDED });
    if (st.hasKey) items.push({ text: "CELLAR KEY", hot: !st.cellarUnlocked });
    if (st.power) items.push({ text: "POWER", hot: true });
    ui.setInventory(items);
  };

  // ==========================================================================
  // Hover
  // ==========================================================================
  Game.prototype.updateHover = function () {
    if (!this.mouse.inside || this.state.hiding || this.over || ui.choicesVisible() || ui.noteVisible()) {
      ui.hideCursor();
      this.canvas.style.cursor = "default";
      return;
    }
    var rect = this.canvas.getBoundingClientRect();
    var hit = this.interact.pick(this.mouse.x, this.mouse.y, rect);
    if (hit && hit.hotspot) {
      var hs = hit.hotspot;
      var label = hs.kind === "door" ? this.doorName(hs.door) : hs.label;
      ui.showCursor(this.interact.verbFor(hs, this.state), label, this.mouse.x - rect.left, this.mouse.y - rect.top, hs.kind);
      this.canvas.style.cursor = "pointer";
    } else if (hit && hit.room) {
      var room = house.roomById(hit.room);
      ui.showCursor("Walk to", room ? room.name : "", this.mouse.x - rect.left, this.mouse.y - rect.top, "walk");
      this.canvas.style.cursor = "crosshair";
    } else {
      ui.hideCursor();
      this.canvas.style.cursor = "default";
    }
  };

  Game.prototype.doorName = function (door) {
    if (door.def.id === "d_front") return "Front door";
    var a = house.roomById(door.def.a);
    var b = house.roomById(door.def.b);
    if (a && b) return a.name + " — " + b.name;
    return "Door";
  };

  // ==========================================================================
  // Loop plumbing
  // ==========================================================================
  Game.prototype.resize = function () {
    var w = this.host.clientWidth;
    var h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    if (this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  };

  Game.prototype.renderOnce = function () {
    if (this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera);
  };

  Game.prototype.frame = function () {
    var now = performance.now() / 1000;
    var dt = Math.min(0.05, now - this.time);
    this.time = now;
    if (this.running && !this.paused) this.update(dt);
    this.renderOnce();
  };

  window.Hush.Game = Game;
})();
