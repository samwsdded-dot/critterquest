/* HUSH — the player character.
 *
 * You never steer directly. You click, a path is solved, and this module walks
 * the figure along it — optionally with an action queued for the moment it
 * arrives. Hiding is handled here too, since it is really just another state of
 * the same body.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var cfg = window.Hush.config;
  var util = window.Hush.util;
  var nav = window.Hush.nav;

  function limb(w, h, d, mat, pivotY) {
    var g = new THREE.Group();
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.y = -h / 2;
    m.castShadow = true;
    g.add(m);
    g.position.y = pivotY;
    return g;
  }

  function Player(scene) {
    var skin = new THREE.MeshStandardMaterial({ color: 0xa88a72, roughness: 0.85 });
    var cloth = new THREE.MeshStandardMaterial({ color: 0x5d6a7c, roughness: 0.95 });
    var trouser = new THREE.MeshStandardMaterial({ color: 0x3d434e, roughness: 0.95 });

    var root = new THREE.Group();
    var body = new THREE.Group();
    root.add(body);

    var torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.27), cloth);
    torso.position.y = 1.06;
    torso.castShadow = true;
    body.add(torso);

    var hips = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.26), trouser);
    hips.position.y = 0.76;
    hips.castShadow = true;
    body.add(hips);

    var head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), skin);
    head.position.y = 1.5;
    head.castShadow = true;
    body.add(head);

    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.163, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ color: 0x231a16, roughness: 1 }));
    hair.position.y = 1.51;
    body.add(hair);

    var armL = limb(0.12, 0.56, 0.12, cloth, 1.3);
    armL.position.x = -0.28;
    var armR = limb(0.12, 0.56, 0.12, cloth, 1.3);
    armR.position.x = 0.28;
    var legL = limb(0.15, 0.72, 0.15, trouser, 0.78);
    legL.position.x = -0.11;
    var legR = limb(0.15, 0.72, 0.15, trouser, 0.78);
    legR.position.x = 0.11;
    body.add(armL, armR, legL, legR);

    // The torch itself lives in the right hand.
    var torchProp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.05, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x2f3338, roughness: 0.5, metalness: 0.4 })
    );
    torchProp.rotation.x = Math.PI / 2;
    torchProp.position.set(0, -0.52, 0.12);
    armR.add(torchProp);
    var torchLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.045, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffe6a8, emissiveIntensity: 0 })
    );
    torchLens.position.set(0, -0.52, 0.235);
    armR.add(torchLens);

    scene.add(root);

    // Spotlight kept at scene level; its transform is copied from the hand.
    var torch = new THREE.SpotLight(0xffe9c4, 0, cfg.TORCH_RANGE, cfg.TORCH_ANGLE, 0.55, 1.3);
    torch.position.set(0, 1.2, 0);
    scene.add(torch);
    scene.add(torch.target);

    // A faint personal glow so the figure never vanishes entirely.
    var aura = new THREE.PointLight(0x9ab0d8, 12, 7, 1.7);
    root.add(aura);
    aura.position.y = 1.2;

    this.scene = scene;
    this.root = root;
    this.body = body;
    this.parts = { torso: torso, head: head, armL: armL, armR: armR, legL: legL, legR: legR, torchLens: torchLens, hair: hair };
    this.torch = torch;
    this.aura = aura;

    this.x = 0;
    this.z = 0;
    this.yaw = 0;
    this.speed = 0;
    this.phase = 0;
    this.mode = "walk"; // sneak | walk | run
    this.path = null;
    this.pathIndex = 0;
    this.state = "idle"; // idle | walk | hiding | dead
    this.hideSpot = null;
    this.torchOn = false;
    this.battery = 100;
    this.lastFoot = 0;
    this.bob = 0;
    this.events = [];
  }

  Player.prototype.placeAt = function (x, z, yaw) {
    this.x = x;
    this.z = z;
    this.yaw = yaw === undefined ? 0 : yaw;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = this.yaw;
    this.path = null;
  };

  Player.prototype.moveSpeed = function () {
    if (this.mode === "sneak") return cfg.SNEAK_SPEED;
    if (this.mode === "run") return cfg.RUN_SPEED;
    return cfg.WALK_SPEED;
  };

  Player.prototype.noiseRadius = function () {
    if (this.speed < 0.05) return 0;
    if (this.mode === "sneak") return cfg.NOISE_SNEAK;
    if (this.mode === "run") return cfg.NOISE_RUN;
    return cfg.NOISE_WALK;
  };

  Player.prototype.goTo = function (x, z) {
    if (this.state === "hiding" || this.state === "dead") return false;
    var p = nav.findPath(this.x, this.z, x, z);
    if (!p || p.length === 0) return false;
    // Drop the first node when we are already effectively standing on it.
    if (p.length > 1 && util.dist(this.x, this.z, p[0].x, p[0].z) < cfg.CELL) p.shift();
    this.path = p;
    this.pathIndex = 0;
    this.state = "walk";
    return true;
  };

  Player.prototype.stop = function () {
    this.path = null;
    if (this.state === "walk") this.state = "idle";
  };

  Player.prototype.isMoving = function () {
    return !!this.path && this.state === "walk";
  };

  Player.prototype.remainingDistance = function () {
    if (!this.path) return 0;
    var d = util.dist(this.x, this.z, this.path[this.pathIndex].x, this.path[this.pathIndex].z);
    for (var i = this.pathIndex; i < this.path.length - 1; i++) {
      d += util.dist(this.path[i].x, this.path[i].z, this.path[i + 1].x, this.path[i + 1].z);
    }
    return d;
  };

  Player.prototype.enterHide = function (spot) {
    this.path = null;
    this.state = "hiding";
    this.hideSpot = spot;
    this.speed = 0;
    this.root.visible = false;
    this.torch.intensity = 0;
    this.aura.intensity = 0;
  };

  Player.prototype.exitHide = function () {
    this.state = "idle";
    this.hideSpot = null;
    this.root.visible = true;
    this.aura.intensity = 12;
  };

  Player.prototype.die = function () {
    this.state = "dead";
    this.path = null;
    this.speed = 0;
  };

  // Advance along the path. Returns "arrived" on the frame the path completes.
  Player.prototype.update = function (dt, fear) {
    var arrived = null;

    if (this.state === "walk" && this.path) {
      var target = this.path[this.pathIndex];
      var dx = target.x - this.x;
      var dz = target.z - this.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      var want = this.moveSpeed();

      // Ease down into the final waypoint so arrival does not jerk.
      if (this.pathIndex === this.path.length - 1) {
        want *= util.clamp(dist / 0.9, 0.35, 1);
      }
      this.speed = util.damp(this.speed, want, 9, dt);

      var step = this.speed * dt;
      if (dist <= Math.max(step, cfg.ARRIVE_EPS)) {
        this.x = target.x;
        this.z = target.z;
        this.pathIndex++;
        if (this.pathIndex >= this.path.length) {
          this.path = null;
          this.state = "idle";
          arrived = "arrived";
        }
      } else {
        this.x += (dx / dist) * step;
        this.z += (dz / dist) * step;
        var desired = Math.atan2(dx, dz);
        this.yaw += util.angleDelta(this.yaw, desired) * util.clamp(cfg.TURN_SPEED * dt, 0, 1);
      }
    } else {
      this.speed = util.damp(this.speed, 0, 12, dt);
    }

    // ---- Animation --------------------------------------------------------
    var moving = this.speed > 0.1;
    var swing = moving ? Math.min(1, this.speed / cfg.WALK_SPEED) : 0;
    this.phase += this.speed * dt * 3.1;

    var a = Math.sin(this.phase) * 0.72 * swing;
    var b = Math.sin(this.phase + Math.PI) * 0.72 * swing;
    this.parts.legL.rotation.x = a;
    this.parts.legR.rotation.x = b;
    this.parts.armL.rotation.x = b * 0.62;
    // The torch arm stays forward when lit so the beam points where you look.
    var armRTarget = this.torchOn ? -1.05 + a * 0.14 : a * 0.62;
    this.parts.armR.rotation.x = util.damp(this.parts.armR.rotation.x, armRTarget, 8, dt);

    this.bob = util.damp(this.bob, moving ? 1 : 0, 8, dt);
    this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.035 * this.bob;

    // Crouched posture while sneaking.
    var crouch = this.mode === "sneak" && moving ? 0.12 : 0;
    this.body.scale.y = util.damp(this.body.scale.y, 1 - crouch, 8, dt);

    // Fear makes the whole body tremble.
    var tremble = (fear || 0) / 100;
    this.body.rotation.z = Math.sin(this.phase * 7.3) * 0.012 * tremble;

    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.yaw;

    // ---- Footstep events --------------------------------------------------
    if (moving) {
      var beat = Math.floor(this.phase / Math.PI);
      if (beat !== this.lastFoot) {
        this.lastFoot = beat;
        this.events.push({ type: "footstep", effort: this.mode === "run" ? 1 : this.mode === "sneak" ? 0.18 : 0.5 });
      }
    } else {
      this.lastFoot = Math.floor(this.phase / Math.PI);
    }

    // ---- Torch ------------------------------------------------------------
    var lit = this.torchOn && this.battery > 0 && this.state !== "hiding" && this.state !== "dead";
    if (lit) this.battery = Math.max(0, this.battery - cfg.BATTERY_DRAIN * dt);
    if (this.battery <= 0) this.torchOn = false;

    // Weak batteries stutter.
    var brownout = this.battery < 18 ? 0.45 + 0.55 * Math.abs(Math.sin(performance.now() * 0.013)) : 1;
    var wantIntensity = lit ? 65 * brownout : 0;
    this.torch.intensity = util.damp(this.torch.intensity, wantIntensity, 14, dt);
    this.parts.torchLens.material.emissiveIntensity = util.damp(
      this.parts.torchLens.material.emissiveIntensity,
      lit ? 2.2 : 0,
      14,
      dt
    );

    var hx = Math.sin(this.yaw);
    var hz = Math.cos(this.yaw);
    this.torch.position.set(this.x + hx * 0.35, 1.18, this.z + hz * 0.35);
    this.torch.target.position.set(this.x + hx * cfg.TORCH_RANGE, 0.55, this.z + hz * cfg.TORCH_RANGE);
    this.torch.target.updateMatrixWorld();

    this.aura.intensity = util.damp(this.aura.intensity, this.state === "hiding" ? 0 : lit ? 5 : 12, 6, dt);

    return arrived;
  };

  // True when the torch beam is roughly pointed at the given spot.
  Player.prototype.beamCovers = function (x, z) {
    if (!this.torchOn || this.battery <= 0) return false;
    var ang = Math.atan2(x - this.x, z - this.z);
    return Math.abs(util.angleDelta(this.yaw, ang)) < cfg.TORCH_ANGLE * 1.25;
  };

  Player.prototype.faceToward = function (x, z) {
    this.yaw = Math.atan2(x - this.x, z - this.z);
    this.root.rotation.y = this.yaw;
  };

  window.Hush.Player = Player;
})();
