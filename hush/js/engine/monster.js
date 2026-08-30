/* HUSH — the Thing.
 *
 * A small state machine on top of the same navigation grid the player uses:
 *
 *   dormant     it has not woken yet
 *   patrol      drifting between rooms
 *   investigate walking toward a noise it heard
 *   search      quartering the area around where it lost you
 *   hunt        it can see you
 *   inspect     standing at the hiding place you just used
 *
 * It hears far better than it sees, and a shut door costs it time — which is
 * the entire reason closing one behind you is worth a click.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var cfg = window.Hush.config;
  var util = window.Hush.util;
  var nav = window.Hush.nav;
  var house = window.Hush.house;

  function limb(w, h, d, mat, pivotY) {
    var g = new THREE.Group();
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = -h / 2;
    m.castShadow = true;
    g.add(m);
    g.position.y = pivotY;
    return g;
  }

  function Monster(scene, rnd) {
    // A whisper of self-illumination: enough that the silhouette registers
    // against a dark wall without ever looking lit.
    var hide = new THREE.MeshStandardMaterial({ color: 0x363b45, roughness: 1, metalness: 0, emissive: 0x191d26, emissiveIntensity: 1 });
    var pale = new THREE.MeshStandardMaterial({ color: 0x6e6f66, roughness: 0.95, emissive: 0x14120e, emissiveIntensity: 1 });

    var root = new THREE.Group();
    var body = new THREE.Group();
    root.add(body);

    var torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.95, 0.32), hide);
    torso.position.y = 1.62;
    torso.castShadow = true;
    body.add(torso);

    var pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.3), hide);
    pelvis.position.y = 1.1;
    pelvis.castShadow = true;
    body.add(pelvis);

    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.42, 7), pale);
    neck.position.y = 2.24;
    body.add(neck);

    var headGroup = new THREE.Group();
    headGroup.position.y = 2.42;
    var head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.36), pale);
    head.castShadow = true;
    headGroup.add(head);
    var jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.3), hide);
    jaw.position.set(0, -0.19, 0.05);
    headGroup.add(jaw);
    var eyeMat = new THREE.MeshStandardMaterial({ color: 0x2a0c08, emissive: 0xff5a2a, emissiveIntensity: 2.4 });
    var eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), eyeMat);
    eyeL.position.set(-0.075, 0.04, 0.18);
    var eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), eyeMat);
    eyeR.position.set(0.075, 0.04, 0.18);
    headGroup.add(eyeL, eyeR);
    body.add(headGroup);

    // Absurdly long arms — the silhouette does the work.
    var armL = limb(0.11, 1.25, 0.11, hide, 2.02);
    armL.position.x = -0.31;
    var armR = limb(0.11, 1.25, 0.11, hide, 2.02);
    armR.position.x = 0.31;
    var legL = limb(0.14, 1.06, 0.14, hide, 1.12);
    legL.position.x = -0.14;
    var legR = limb(0.14, 1.06, 0.14, hide, 1.12);
    legR.position.x = 0.14;
    body.add(armL, armR, legL, legR);

    // A dim ember it carries with it; you see this before you see the shape.
    var glow = new THREE.PointLight(0xff4a1c, 0, 6.5, 1.9);
    glow.position.y = 2.3;
    root.add(glow);

    root.visible = false;
    scene.add(root);

    this.rnd = rnd;
    this.root = root;
    this.body = body;
    this.parts = { torso: torso, head: headGroup, armL: armL, armR: armR, legL: legL, legR: legR, eyes: eyeMat };
    this.glow = glow;

    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.speed = 0;
    this.phase = 0;
    this.state = "dormant";
    this.path = null;
    this.pathIndex = 0;
    this.repathTimer = 0;
    this.stateTimer = 0;
    this.loseTimer = 0;
    this.interest = 0; // loudness of the noise currently being chased
    this.target = null;
    this.lastSeen = null;
    this.forcing = null; // door being shouldered open
    this.forceTimer = 0;
    this.stage = 0;
    this.events = [];
    this.growlTimer = 0;
    this.inspectSpot = null;
  }

  Monster.prototype.placeAt = function (x, z) {
    this.x = x;
    this.z = z;
    this.root.position.set(x, 0, z);
  };

  Monster.prototype.aggression = function () {
    return cfg.AGGRESSION[util.clamp(this.stage, 0, cfg.AGGRESSION.length - 1)];
  };

  Monster.prototype.wake = function () {
    if (this.state !== "dormant") return;
    this.root.visible = true;
    this.state = "patrol";
    this.stateTimer = 0;
    this.path = null;
    this.events.push({ type: "woke" });
  };

  Monster.prototype.setStage = function (s) {
    this.stage = s;
  };

  // A noise happened. Louder noises override quieter interests.
  Monster.prototype.hear = function (x, z, radius, loudness) {
    if (this.state === "dormant" || this.state === "hunt") return;
    var d = util.dist(this.x, this.z, x, z);
    if (d > radius) return;
    var weight = loudness === undefined ? radius : loudness;
    if (this.state === "investigate" && weight <= this.interest * 0.9) return;
    this.interest = weight;
    this.target = { x: x, z: z };
    this.lastSeen = null;
    this.state = "investigate";
    this.stateTimer = 0;
    this.path = null;
    this.repathTimer = 0;
    this.events.push({ type: "heard", x: x, z: z });
  };

  // Called when the player disappears into a hiding place near enough that the
  // Thing saw or guessed where they went.
  Monster.prototype.suspectHide = function (spot) {
    if (this.state === "dormant") return;
    var d = util.dist(this.x, this.z, spot.x, spot.z);
    // It only comes to look if it was already onto you, or if you dived into
    // the box almost under its nose.
    var alerted = this.state === "hunt" || this.state === "investigate" || this.state === "search";
    if (!alerted && d > 5) return;
    if (d > 14) return;
    this.inspectSpot = spot;
    this.target = { x: spot.x, z: spot.z };
    this.state = "investigate";
    this.interest = 40;
    this.stateTimer = 0;
    this.path = null;
  };

  Monster.prototype.canSee = function (player) {
    if (player.state === "hiding" || player.state === "dead") return false;
    var aggr = this.aggression();
    var d = util.dist(this.x, this.z, player.x, player.z);
    var range = cfg.MON_SIGHT * (aggr.sight / cfg.MON_SIGHT);
    if (player.beamCovers(this.x, this.z)) range *= cfg.MON_TORCH_BONUS;
    if (player.torchOn && player.battery > 0) range *= 1.15;
    if (d > range) return false;
    if (d > cfg.MON_PROXIMITY) {
      var ang = Math.atan2(player.x - this.x, player.z - this.z);
      if (Math.abs(util.angleDelta(this.yaw, ang)) > cfg.MON_FOV) return false;
    }
    return nav.sightLine(this.x, this.z, player.x, player.z);
  };

  Monster.prototype.setPathTo = function (x, z) {
    var p = nav.findPath(this.x, this.z, x, z);
    if (p && p.length) {
      this.path = p;
      this.pathIndex = 0;
      return true;
    }
    this.path = null;
    return false;
  };

  Monster.prototype.pickPatrolTarget = function (playerRoom) {
    var rooms = house.rooms;
    // Weighted toward rooms it is not already in, and slightly toward yours.
    var candidates = [];
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i];
      var c = util.rectCenter(r);
      var d = util.dist(this.x, this.z, c.x, c.z);
      if (d < 4) continue;
      var weight = 1 + 8 / (1 + d);
      if (playerRoom && r.id === playerRoom.id) weight += 1.4 + this.stage * 0.7;
      candidates.push({ room: r, weight: weight });
    }
    if (!candidates.length) return null;
    var total = 0;
    for (var j = 0; j < candidates.length; j++) total += candidates[j].weight;
    var roll = this.rnd() * total;
    for (var k = 0; k < candidates.length; k++) {
      roll -= candidates[k].weight;
      if (roll <= 0) return nav.randomIn(candidates[k].room, this.rnd);
    }
    return nav.randomIn(candidates[0].room, this.rnd);
  };

  // Shoulder through any shut door directly ahead.
  Monster.prototype.handleDoors = function (doors, dt) {
    if (this.forcing) {
      this.forceTimer -= dt;
      if (this.forceTimer <= 0) {
        this.forcing.target = 1;
        this.forcing.open = true;
        this.events.push({ type: "forcedDoor", door: this.forcing, x: this.forcing.center.x, z: this.forcing.center.z });
        this.forcing = null;
      }
      return true;
    }
    if (!this.path) return false;
    var wp = this.path[this.pathIndex];
    var mx = wp.x - this.x;
    var mz = wp.z - this.z;
    for (var i = 0; i < doors.length; i++) {
      var d = doors[i];
      if (d.open || d.locked) continue;
      var dx = d.center.x - this.x;
      var dz = d.center.z - this.z;
      if (dx * dx + dz * dz > 1.44) continue;
      if (dx * mx + dz * mz <= 0) continue;
      this.forcing = d;
      this.forceTimer = 1.15;
      this.speed = 0;
      this.events.push({ type: "shoulderDoor", x: d.center.x, z: d.center.z });
      return true;
    }
    return false;
  };

  Monster.prototype.update = function (dt, world) {
    var player = world.player;
    var aggr = this.aggression();

    if (this.state === "dormant") {
      this.root.position.set(this.x, 0, this.z);
      return;
    }

    // ---- Perception -------------------------------------------------------
    var sees = this.canSee(player);
    if (sees) {
      this.lastSeen = { x: player.x, z: player.z };
      this.loseTimer = cfg.MON_LOSE_TIME;
      this.inspectSpot = null;
      if (this.state !== "hunt") {
        this.state = "hunt";
        this.stateTimer = 0;
        this.repathTimer = 0;
        this.events.push({ type: "spotted" });
      }
    } else if (this.state === "hunt") {
      this.loseTimer -= dt;
      if (this.loseTimer <= 0) {
        this.state = "search";
        this.stateTimer = 0;
        this.target = this.lastSeen ? { x: this.lastSeen.x, z: this.lastSeen.z } : null;
        this.path = null;
        this.events.push({ type: "lostYou" });
      }
    }

    this.stateTimer += dt;
    this.repathTimer -= dt;

    // ---- Decide where to walk --------------------------------------------
    var wantSpeed = cfg.MON_PATROL_SPEED;

    if (this.state === "hunt") {
      wantSpeed = cfg.MON_HUNT_SPEED * aggr.speed;
      if (this.repathTimer <= 0) {
        this.repathTimer = 0.35;
        this.setPathTo(player.x, player.z);
      }
      if (util.dist(this.x, this.z, player.x, player.z) < cfg.MON_CATCH_DIST && player.state !== "hiding") {
        this.events.push({ type: "caught" });
      }
    } else if (this.state === "investigate") {
      wantSpeed = cfg.MON_INVESTIGATE_SPEED * aggr.speed;
      if (!this.path && this.target) {
        if (!this.setPathTo(this.target.x, this.target.z)) {
          this.state = "patrol";
          this.stateTimer = 0;
        }
      }
      if (this.target && util.dist(this.x, this.z, this.target.x, this.target.z) < 1.1) {
        if (this.inspectSpot) {
          this.state = "inspect";
          this.stateTimer = 0;
          this.path = null;
          this.events.push({ type: "inspect", spot: this.inspectSpot });
        } else {
          this.state = "search";
          this.stateTimer = 0;
          this.path = null;
        }
      }
    } else if (this.state === "search") {
      wantSpeed = cfg.MON_INVESTIGATE_SPEED * 0.78 * aggr.speed;
      if (!this.path) {
        var anchor = this.target || { x: this.x, z: this.z };
        var ax = anchor.x + (this.rnd() - 0.5) * 8;
        var az = anchor.z + (this.rnd() - 0.5) * 8;
        var spot = nav.nearestWalkable(ax, az);
        if (spot) this.setPathTo(spot.x, spot.z);
      }
      if (this.stateTimer > cfg.MON_SEARCH_TIME) {
        this.state = "patrol";
        this.stateTimer = 0;
        this.path = null;
        this.interest = 0;
        this.events.push({ type: "gaveUp" });
      }
    } else if (this.state === "inspect") {
      wantSpeed = 0;
      this.path = null;
      if (this.inspectSpot) {
        this.yaw += util.angleDelta(this.yaw, Math.atan2(this.inspectSpot.x - this.x, this.inspectSpot.z - this.z)) * util.clamp(4 * dt, 0, 1);
      }
      if (this.stateTimer > cfg.MON_INSPECT_TIME) {
        this.inspectSpot = null;
        this.state = "search";
        this.stateTimer = 0;
        this.events.push({ type: "inspectDone" });
      }
    } else {
      // patrol
      wantSpeed = cfg.MON_PATROL_SPEED * aggr.patrol;
      if (!this.path) {
        if (this.stateTimer > 0.8 + this.rnd() * 1.6) {
          var t = this.pickPatrolTarget(world.playerRoom);
          if (t) {
            this.target = t;
            this.setPathTo(t.x, t.z);
            this.stateTimer = 0;
          }
        }
      }
    }

    // ---- Move -------------------------------------------------------------
    var blocked = this.handleDoors(world.doors, dt);
    if (blocked) wantSpeed = 0;

    if (this.path && !blocked) {
      var wp = this.path[this.pathIndex];
      var dx = wp.x - this.x;
      var dz = wp.z - this.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      this.speed = util.damp(this.speed, wantSpeed, 5, dt);
      var step = this.speed * dt;
      if (dist <= Math.max(step, 0.12)) {
        this.pathIndex++;
        if (this.pathIndex >= this.path.length) {
          this.path = null;
          if (this.state === "patrol") this.stateTimer = 0;
        }
      } else {
        this.x += (dx / dist) * step;
        this.z += (dz / dist) * step;
        this.yaw += util.angleDelta(this.yaw, Math.atan2(dx, dz)) * util.clamp(6 * dt, 0, 1);
      }
    } else {
      this.speed = util.damp(this.speed, 0, 8, dt);
    }

    // ---- Animation --------------------------------------------------------
    this.phase += this.speed * dt * 2.5 + dt * 0.6;
    var swing = util.clamp(this.speed / cfg.MON_HUNT_SPEED, 0, 1);
    var a = Math.sin(this.phase) * (0.5 + swing * 0.55);
    this.parts.legL.rotation.x = a;
    this.parts.legR.rotation.x = -a;
    this.parts.armL.rotation.x = -a * 0.75 - 0.25;
    this.parts.armR.rotation.x = a * 0.75 - 0.25;
    this.parts.armL.rotation.z = 0.12 + Math.sin(this.phase * 0.6) * 0.08;
    this.parts.armR.rotation.z = -0.12 - Math.sin(this.phase * 0.6) * 0.08;

    // Hunched forward, and it straightens up when it has you.
    var lean = this.state === "hunt" ? 0.05 : 0.26;
    this.body.rotation.x = util.damp(this.body.rotation.x, lean, 4, dt);
    this.parts.head.rotation.x = util.damp(this.parts.head.rotation.x, -lean * 1.3, 4, dt);
    // A twitch, off the walk cycle, so it never looks mechanical.
    this.parts.head.rotation.y = Math.sin(this.phase * 3.7) * 0.16 * (this.state === "hunt" ? 0.3 : 1);
    this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.06 * swing;

    this.parts.eyes.emissiveIntensity = this.state === "hunt" ? 3.6 + Math.sin(this.phase * 9) * 0.8 : 1.6;
    this.glow.intensity = util.damp(this.glow.intensity, this.state === "hunt" ? 7 : 2.4, 3, dt);

    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw;

    // ---- Growl ------------------------------------------------------------
    this.growlTimer -= dt;
    if (this.growlTimer <= 0) {
      var pd = util.dist(this.x, this.z, player.x, player.z);
      if (pd < 16) {
        this.growlTimer = 1.6 + this.rnd() * 2.4;
        this.events.push({ type: "growl", near: util.clamp(1 - pd / 16, 0, 1), x: this.x, z: this.z });
      } else {
        this.growlTimer = 2.5;
      }
    }
  };

  window.Hush.Monster = Monster;
})();
