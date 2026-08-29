/* HUSH — navigation.
 *
 * Two separate questions get answered here, and they are deliberately not the
 * same question:
 *
 *   "can I walk from A to B"  — a coarse occupancy grid plus A*. Furniture
 *                               blocks it, because you cannot walk through a
 *                               sofa.
 *   "can it see me"           — exact ray casts against wall segments, closed
 *                               doors and tall furniture. A dining table does
 *                               not block a sightline; a bookcase does.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var cfg = window.Hush.config;
  var util = window.Hush.util;
  var house = window.Hush.house;

  var CELL = cfg.CELL;
  var ox = house.bounds.x0;
  var oz = house.bounds.z0;
  var W = Math.ceil((house.bounds.x1 - house.bounds.x0) / CELL);
  var H = Math.ceil((house.bounds.z1 - house.bounds.z0) / CELL);

  var walk = new Uint8Array(W * H); // 1 = standable
  var occSegs = []; // opaque wall segments {x0,z0,x1,z1}
  var occRects = []; // opaque furniture boxes
  var doorSegs = []; // {door, seg} — consulted only while the leaf is shut

  // A* scratch, reused between queries.
  var gScore = new Float32Array(W * H);
  var fScore = new Float32Array(W * H);
  var cameFrom = new Int32Array(W * H);
  var closed = new Uint8Array(W * H);
  var openMark = new Uint8Array(W * H);
  var stamp = new Int32Array(W * H);
  var runId = 0;

  function idx(cx, cz) {
    return cz * W + cx;
  }
  function cellX(x) {
    return Math.floor((x - ox) / CELL);
  }
  function cellZ(z) {
    return Math.floor((z - oz) / CELL);
  }
  function centerX(cx) {
    return ox + (cx + 0.5) * CELL;
  }
  function centerZ(cz) {
    return oz + (cz + 0.5) * CELL;
  }

  function markRect(r, value) {
    var x0 = util.clamp(cellX(r.x0), 0, W - 1);
    var x1 = util.clamp(cellX(r.x1), 0, W - 1);
    var z0 = util.clamp(cellZ(r.z0), 0, H - 1);
    var z1 = util.clamp(cellZ(r.z1), 0, H - 1);
    for (var cz = z0; cz <= z1; cz++) {
      for (var cx = x0; cx <= x1; cx++) {
        var px = centerX(cx);
        var pz = centerZ(cz);
        if (px >= r.x0 && px <= r.x1 && pz >= r.z0 && pz <= r.z1) walk[idx(cx, cz)] = value;
      }
    }
  }

  // The footprint a doorway punches through its wall, in world space.
  function doorRect(d) {
    var half = d.w / 2 - 0.34;
    var deep = cfg.WALL_T / 2 + 0.75;
    if (d.axis === "x") return util.rect(d.at - half, d.on - deep, d.at + half, d.on + deep);
    return util.rect(d.on - deep, d.at - half, d.on + deep, d.at + half);
  }

  // --------------------------------------------------------------------------
  // Grid construction
  // --------------------------------------------------------------------------
  var lastBlockers = [];

  // `locked` is a list of door ids that are currently impassable; they are cut
  // out of the grid so no path is ever solved through a bolted door.
  function build(blockers, locked) {
    if (blockers) lastBlockers = blockers;
    walk.fill(0);
    var inset = cfg.PLAYER_R + cfg.WALL_T / 2;
    var lockSet = {};
    (locked || []).forEach(function (id) {
      lockSet[id] = true;
    });

    for (var i = 0; i < house.rooms.length; i++) {
      var r = house.rooms[i];
      markRect(util.rect(r.x0 + inset, r.z0 + inset, r.x1 - inset, r.z1 - inset), 1);
    }
    for (var d = 0; d < house.doors.length; d++) {
      var door = house.doors[d];
      if (door.b === "outside") continue; // no walkable space beyond the shell
      if (lockSet[door.id]) continue;
      markRect(doorRect(door), 1);
    }
    for (var b = 0; b < lastBlockers.length; b++) {
      markRect(util.expandRect(lastBlockers[b], cfg.PLAYER_R * 0.82), 0);
    }
    // Nothing more is needed to seal a locked door: the per-room inset already
    // leaves a gap at every wall, and only an unlocked doorway bridges it.
  }

  function walkableAt(x, z) {
    var cx = cellX(x);
    var cz = cellZ(z);
    if (cx < 0 || cz < 0 || cx >= W || cz >= H) return false;
    return walk[idx(cx, cz)] === 1;
  }

  // Breadth-first ring search for the closest standable cell to a point. Used
  // to place approach spots in front of furniture and to unstick actors.
  function nearestWalkable(x, z, maxRings) {
    if (walkableAt(x, z)) return { x: x, z: z };
    var cx = cellX(x);
    var cz = cellZ(z);
    var max = maxRings || 22;
    for (var ring = 1; ring <= max; ring++) {
      var best = null;
      var bestD = Infinity;
      for (var dz = -ring; dz <= ring; dz++) {
        for (var dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          var nx = cx + dx;
          var nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
          if (walk[idx(nx, nz)] !== 1) continue;
          var px = centerX(nx);
          var pz = centerZ(nz);
          var dd = util.dist2(px, pz, x, z);
          if (dd < bestD) {
            bestD = dd;
            best = { x: px, z: pz };
          }
        }
      }
      if (best) return best;
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // A*
  // --------------------------------------------------------------------------
  var heap = new Int32Array(W * H);
  var heapLen = 0;

  function heapPush(node) {
    var i = heapLen++;
    heap[i] = node;
    while (i > 0) {
      var p = (i - 1) >> 1;
      if (fScore[heap[p]] <= fScore[heap[i]]) break;
      var t = heap[p];
      heap[p] = heap[i];
      heap[i] = t;
      i = p;
    }
  }

  function heapPop() {
    var top = heap[0];
    heapLen--;
    if (heapLen > 0) {
      heap[0] = heap[heapLen];
      var i = 0;
      for (;;) {
        var l = i * 2 + 1;
        var r = l + 1;
        var s = i;
        if (l < heapLen && fScore[heap[l]] < fScore[heap[s]]) s = l;
        if (r < heapLen && fScore[heap[r]] < fScore[heap[s]]) s = r;
        if (s === i) break;
        var t = heap[s];
        heap[s] = heap[i];
        heap[i] = t;
        i = s;
      }
    }
    return top;
  }

  var NB = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.41421],
    [1, -1, 1.41421],
    [-1, 1, 1.41421],
    [-1, -1, 1.41421]
  ];

  function gridPath(sx, sz, tx, tz) {
    var s = nearestWalkable(sx, sz);
    var t = nearestWalkable(tx, tz);
    if (!s || !t) return null;

    var start = idx(cellX(s.x), cellZ(s.z));
    var goal = idx(cellX(t.x), cellZ(t.z));
    if (start === goal) return [{ x: t.x, z: t.z }];

    runId++;
    heapLen = 0;
    gScore[start] = 0;
    fScore[start] = 0;
    cameFrom[start] = -1;
    stamp[start] = runId;
    closed[start] = 0;
    openMark[start] = 1;
    heapPush(start);

    var gx = goal % W;
    var gz = (goal / W) | 0;
    var found = false;

    while (heapLen > 0) {
      var cur = heapPop();
      if (cur === goal) {
        found = true;
        break;
      }
      if (closed[cur] === 1 && stamp[cur] === runId) continue;
      closed[cur] = 1;

      var cx = cur % W;
      var cz = (cur / W) | 0;
      for (var n = 0; n < NB.length; n++) {
        var nx = cx + NB[n][0];
        var nz = cz + NB[n][1];
        if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
        var ni = idx(nx, nz);
        if (walk[ni] !== 1) continue;
        // Refuse to cut a corner diagonally through a blocked cell.
        if (NB[n][0] !== 0 && NB[n][1] !== 0) {
          if (walk[idx(cx + NB[n][0], cz)] !== 1 || walk[idx(cx, cz + NB[n][1])] !== 1) continue;
        }
        if (stamp[ni] !== runId) {
          stamp[ni] = runId;
          gScore[ni] = Infinity;
          closed[ni] = 0;
          openMark[ni] = 0;
        }
        if (closed[ni] === 1) continue;
        var tentative = gScore[cur] + NB[n][2];
        if (tentative < gScore[ni]) {
          cameFrom[ni] = cur;
          gScore[ni] = tentative;
          var dx = Math.abs(nx - gx);
          var dz = Math.abs(nz - gz);
          fScore[ni] = tentative + (dx + dz) * 0.4142 + Math.min(dx, dz) * 0.5858 + Math.max(dx, dz) * 0.5858;
          if (openMark[ni] !== 1) {
            openMark[ni] = 1;
            heapPush(ni);
          }
        }
      }
    }
    if (!found) return null;

    var out = [];
    var node = goal;
    while (node !== -1) {
      out.push({ x: centerX(node % W), z: centerZ((node / W) | 0) });
      node = cameFrom[node];
      if (out.length > W * H) break;
    }
    out.reverse();
    out[out.length - 1] = { x: t.x, z: t.z };
    return out;
  }

  // Sample the grid along a segment. Conservative: any blocked sample fails.
  function clearWalk(ax, az, bx, bz) {
    var d = util.dist(ax, az, bx, bz);
    var steps = Math.ceil(d / (CELL * 0.5));
    for (var i = 0; i <= steps; i++) {
      var t = steps === 0 ? 0 : i / steps;
      if (!walkableAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  // String-pull: drop any waypoint we can see past.
  function smooth(path) {
    if (!path || path.length < 3) return path;
    var out = [path[0]];
    var anchor = 0;
    for (var i = 2; i < path.length; i++) {
      if (!clearWalk(path[anchor].x, path[anchor].z, path[i].x, path[i].z)) {
        out.push(path[i - 1]);
        anchor = i - 1;
      }
    }
    out.push(path[path.length - 1]);
    return out;
  }

  function findPath(sx, sz, tx, tz) {
    var p = gridPath(sx, sz, tx, tz);
    if (!p) return null;
    return smooth(p);
  }

  // --------------------------------------------------------------------------
  // Sight
  // --------------------------------------------------------------------------
  function setOccluders(segs, rects) {
    occSegs = segs;
    occRects = rects;
  }

  function setDoorOccluders(list) {
    doorSegs = list;
  }

  // Standard segment/segment intersection.
  function segHit(ax, az, bx, bz, cx, cz, dx, dz) {
    var r1 = bx - ax;
    var r2 = bz - az;
    var s1 = dx - cx;
    var s2 = dz - cz;
    var denom = r1 * s2 - r2 * s1;
    if (Math.abs(denom) < 1e-9) return false;
    var t = ((cx - ax) * s2 - (cz - az) * s1) / denom;
    var u = ((cx - ax) * r2 - (cz - az) * r1) / denom;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  }

  function rectHit(ax, az, bx, bz, r) {
    if (util.inRect(r, ax, az) || util.inRect(r, bx, bz)) return true;
    return (
      segHit(ax, az, bx, bz, r.x0, r.z0, r.x1, r.z0) ||
      segHit(ax, az, bx, bz, r.x1, r.z0, r.x1, r.z1) ||
      segHit(ax, az, bx, bz, r.x1, r.z1, r.x0, r.z1) ||
      segHit(ax, az, bx, bz, r.x0, r.z1, r.x0, r.z0)
    );
  }

  // True when nothing opaque stands between the two points.
  function sightLine(ax, az, bx, bz, ignoreFurniture) {
    var i;
    for (i = 0; i < occSegs.length; i++) {
      var s = occSegs[i];
      if (segHit(ax, az, bx, bz, s.x0, s.z0, s.x1, s.z1)) return false;
    }
    for (i = 0; i < doorSegs.length; i++) {
      var ds = doorSegs[i];
      if (ds.door.open) continue;
      if (segHit(ax, az, bx, bz, ds.x0, ds.z0, ds.x1, ds.z1)) return false;
    }
    if (!ignoreFurniture) {
      for (i = 0; i < occRects.length; i++) {
        if (rectHit(ax, az, bx, bz, occRects[i])) return false;
      }
    }
    return true;
  }

  function randomIn(room, rnd) {
    var inset = 1.0;
    for (var tries = 0; tries < 40; tries++) {
      var x = util.lerp(room.x0 + inset, room.x1 - inset, rnd());
      var z = util.lerp(room.z0 + inset, room.z1 - inset, rnd());
      if (walkableAt(x, z)) return { x: x, z: z };
    }
    var c = util.rectCenter(room);
    return nearestWalkable(c.x, c.z) || c;
  }

  window.Hush.nav = {
    build: build,
    walkableAt: walkableAt,
    nearestWalkable: nearestWalkable,
    findPath: findPath,
    clearWalk: clearWalk,
    setOccluders: setOccluders,
    setDoorOccluders: setDoorOccluders,
    sightLine: sightLine,
    randomIn: randomIn,
    doorRect: doorRect,
    debugSize: function () {
      return { w: W, h: H, cell: CELL };
    }
  };
})();
