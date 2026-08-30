/* HUSH — pure helpers.
 *
 * No DOM, no THREE, no side effects beyond attaching to Hush.util.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var util = {};

  util.clamp = function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  util.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  // Frame-rate independent approach toward a target. `rate` is roughly
  // "fraction closed per second"; dt is the frame time.
  util.damp = function (a, b, rate, dt) {
    return b + (a - b) * Math.exp(-rate * dt);
  };

  util.smoothstep = function (t) {
    t = util.clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };

  util.dist2 = function (ax, az, bx, bz) {
    var dx = ax - bx;
    var dz = az - bz;
    return dx * dx + dz * dz;
  };

  util.dist = function (ax, az, bx, bz) {
    return Math.sqrt(util.dist2(ax, az, bx, bz));
  };

  // Shortest signed difference between two angles, in (-PI, PI].
  util.angleDelta = function (from, to) {
    var d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  // Seeded RNG (mulberry32). Deterministic per seed; used so a run can be
  // replayed and so container contents are stable within one game.
  util.rng = function (seed) {
    var a;
    if (typeof seed === "string") {
      a = 0x811c9dc5;
      for (var i = 0; i < seed.length; i++) {
        a ^= seed.charCodeAt(i);
        a = Math.imul(a, 0x01000193) >>> 0;
      }
    } else if (typeof seed === "number" && isFinite(seed)) {
      a = Math.floor(seed) >>> 0;
    } else {
      a = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    }
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // Fisher-Yates using a supplied rng(). Shuffles in place and returns it.
  util.shuffle = function (arr, rnd) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rnd() * (i + 1));
      var t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  };

  util.pick = function (arr, rnd) {
    return arr[Math.floor(rnd() * arr.length) % arr.length];
  };

  // Axis-aligned rectangle helpers. Rects are {x0,z0,x1,z1} with x0<x1, z0<z1.
  util.rect = function (x0, z0, x1, z1) {
    return { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) };
  };

  util.inRect = function (r, x, z) {
    return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  };

  util.expandRect = function (r, m) {
    return { x0: r.x0 - m, z0: r.z0 - m, x1: r.x1 + m, z1: r.z1 + m };
  };

  util.rectCenter = function (r) {
    return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
  };

  window.Hush.util = util;
})();
