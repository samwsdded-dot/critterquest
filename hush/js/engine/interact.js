/* HUSH — pointing at things.
 *
 * Turns a mouse position into "what is under the cursor", and works out where
 * the player has to stand in order to use it. Approach points are solved once
 * and cached, because furniture never moves.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var util = window.Hush.util;
  var nav = window.Hush.nav;

  var ray = new THREE.Raycaster();
  var ndc = new THREE.Vector2();

  function Interact(camera, world) {
    this.camera = camera;
    this.world = world;
    this.approachCache = {};
  }

  // Returns { hotspot, point, room } or null.
  Interact.prototype.pick = function (clientX, clientY, rect) {
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(ndc, this.camera);

    var hits = ray.intersectObjects(this.world.pickables, false);
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i];
      var obj = h.object;
      if (obj.userData.hotspot) {
        return { hotspot: obj.userData.hotspot, point: h.point, room: null };
      }
      if (obj.userData.floorRoom) {
        return { hotspot: null, point: h.point, room: obj.userData.floorRoom };
      }
    }
    return null;
  };

  // Where do you stand to use this? Prefer the face the piece opens on, then
  // the other three sides, then simply the nearest free cell.
  Interact.prototype.approachFor = function (hs) {
    if (this.approachCache[hs.id]) return this.approachCache[hs.id];

    var result = null;
    if (hs.small) {
      // Loose items sit on top of furniture, so the useful standing spot is
      // simply the nearest free cell rather than a face of the piece.
      result = nav.nearestWalkable(hs.x, hs.z);
    } else if (hs.foot) {
      var order = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
      for (var i = 0; i < order.length && !result; i++) {
        var ang = (hs.rot || 0) + order[i];
        var depth = (i % 2 === 0 ? hs.foot.d : hs.foot.w) / 2 + 0.8;
        var px = hs.x + Math.sin(ang) * depth;
        var pz = hs.z + Math.cos(ang) * depth;
        if (nav.walkableAt(px, pz)) result = { x: px, z: pz };
      }
    } else {
      // Wall fittings and loose paper: step off the wall along its normal.
      var a = hs.rot || 0;
      var cand = [
        { x: hs.x + Math.sin(a) * 0.95, z: hs.z + Math.cos(a) * 0.95 },
        { x: hs.x - Math.sin(a) * 0.95, z: hs.z - Math.cos(a) * 0.95 }
      ];
      for (var c = 0; c < cand.length && !result; c++) {
        if (nav.walkableAt(cand[c].x, cand[c].z)) result = cand[c];
      }
    }

    if (!result) result = nav.nearestWalkable(hs.x, hs.z) || { x: hs.x, z: hs.z };
    this.approachCache[hs.id] = result;
    return result;
  };

  // Doors are approached from whichever side the player is already on.
  Interact.prototype.approachDoor = function (door, fromX, fromZ) {
    var off = 1.05;
    var a, b;
    if (door.axis === "x") {
      a = { x: door.center.x, z: door.center.z - off };
      b = { x: door.center.x, z: door.center.z + off };
    } else {
      a = { x: door.center.x - off, z: door.center.z };
      b = { x: door.center.x + off, z: door.center.z };
    }
    var da = util.dist2(fromX, fromZ, a.x, a.z);
    var db = util.dist2(fromX, fromZ, b.x, b.z);
    var first = da <= db ? a : b;
    var second = da <= db ? b : a;
    if (nav.walkableAt(first.x, first.z)) return first;
    if (nav.walkableAt(second.x, second.z)) return second;
    return nav.nearestWalkable(door.center.x, door.center.z) || first;
  };

  // The verb shown in the cursor label.
  Interact.prototype.verbFor = function (hs, state) {
    if (hs.kind === "door") {
      var d = hs.door;
      if (d.locked) return "Locked";
      return d.open ? "Close the door" : "Open the door";
    }
    if (hs.kind === "hide") return hs.verb || "Hide inside";
    if (hs.kind === "search") return state && state.searched[hs.id] ? "Already searched" : "Search";
    if (hs.kind === "read") return state && state.read[hs.id] ? "Read again" : "Read";
    if (hs.kind === "lure") return "Strike the keys";
    if (hs.kind === "use") {
      if (hs.use === "fusebox") return "The fuse board";
      if (hs.use === "mirror") return "Look in the mirror";
      if (hs.use === "fridge") return "Open the refrigerator";
      if (hs.use === "clock") return "Wind the clock";
    }
    return "Look";
  };

  window.Hush.Interact = Interact;
})();
