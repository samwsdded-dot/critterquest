/* HUSH — world construction.
 *
 * Turns Hush.house into THREE geometry, and at the same time collects the three
 * side products the rest of the game needs:
 *
 *   blockers  — footprints that make navigation cells unwalkable
 *   occluders — wall segments and tall furniture that block a sightline
 *   hotspots  — the clickable things
 *
 * Every prop is boxes. There are no models to load.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var cfg = window.Hush.config;
  var util = window.Hush.util;
  var house = window.Hush.house;
  var tex = window.Hush.textures;

  var HALF = Math.PI / 2;

  // --------------------------------------------------------------------------
  // Materials
  // --------------------------------------------------------------------------
  var M = {};

  function initMaterials() {
    M.wall = new THREE.MeshStandardMaterial({ map: tex.get("plaster"), color: 0x8a8177, roughness: 0.96, metalness: 0 });
    M.wallTrim = new THREE.MeshStandardMaterial({ color: 0x2e2721, roughness: 0.9 });
    M.wood = new THREE.MeshStandardMaterial({ map: tex.get("woodDark"), color: 0x9b8570, roughness: 0.85 });
    M.metal = new THREE.MeshStandardMaterial({ color: 0x6b7076, roughness: 0.5, metalness: 0.55 });
    M.fabric = new THREE.MeshStandardMaterial({ map: tex.get("fabric"), color: 0x8f8894, roughness: 1 });
    M.white = new THREE.MeshStandardMaterial({ color: 0xc9c6bd, roughness: 0.6 });
    M.dark = new THREE.MeshStandardMaterial({ color: 0x22201d, roughness: 0.95 });
    M.paper = new THREE.MeshStandardMaterial({ color: 0xd8cfae, roughness: 0.95, emissive: 0x3a3220, emissiveIntensity: 0.6 });
    M.moon = new THREE.MeshStandardMaterial({ color: 0x1b2740, emissive: 0x38507a, emissiveIntensity: 0.85, roughness: 1 });
  }

  window.Hush.build = {};

  // ==========================================================================
  // Prop builders. Each returns { obj, foot:{w,d}, opaque, anchorY }.
  // Local space: +X right, +Z toward the "front" of the piece, origin at floor
  // centre. The caller rotates by `r` and moves it into place.
  // ==========================================================================
  function box(w, h, d, mat) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function at(mesh, x, y, z) {
    mesh.position.set(x, y, z);
    return mesh;
  }

  var propBuilders = {
    bed: function () {
      var g = new THREE.Group();
      g.add(at(box(1.9, 0.34, 2.4, M.wood), 0, 0.26, 0));
      g.add(at(box(1.9, 0.9, 0.12, M.wood), 0, 0.62, -1.2)); // headboard
      g.add(at(box(1.78, 0.2, 2.2, M.fabric), 0, 0.53, 0.02));
      var quilt = box(1.82, 0.12, 1.5, new THREE.MeshStandardMaterial({ color: 0x4a3540, roughness: 1 }));
      g.add(at(quilt, 0, 0.62, 0.42));
      g.add(at(box(0.8, 0.16, 0.4, M.white), 0, 0.68, -0.92));
      // Legs, so there is visibly a space beneath.
      [-0.8, 0.8].forEach(function (x) {
        [-1.05, 1.05].forEach(function (z) {
          g.add(at(box(0.12, 0.26, 0.12, M.wood), x, 0.13, z));
        });
      });
      return { obj: g, foot: { w: 1.9, d: 2.4 }, anchorY: 0.7 };
    },

    nightstand: function () {
      var g = new THREE.Group();
      g.add(at(box(0.62, 0.62, 0.55, M.wood), 0, 0.31, 0));
      g.add(at(box(0.5, 0.18, 0.05, M.wallTrim), 0, 0.42, 0.29));
      g.add(at(box(0.5, 0.18, 0.05, M.wallTrim), 0, 0.2, 0.29));
      return { obj: g, foot: { w: 0.62, d: 0.55 }, anchorY: 0.68 };
    },

    dresser: function () {
      var g = new THREE.Group();
      g.add(at(box(1.4, 1.0, 0.58, M.wood), 0, 0.5, 0));
      for (var i = 0; i < 3; i++) g.add(at(box(1.2, 0.24, 0.05, M.wallTrim), 0, 0.22 + i * 0.3, 0.3));
      return { obj: g, foot: { w: 1.4, d: 0.58 }, anchorY: 1.06 };
    },

    wardrobe: function () {
      var g = new THREE.Group();
      g.add(at(box(1.6, 2.2, 0.68, M.wood), 0, 1.1, 0));
      var door = new THREE.MeshStandardMaterial({ color: 0x3d2c20, roughness: 0.85 });
      g.add(at(box(0.74, 2.0, 0.06, door), -0.4, 1.1, 0.36));
      g.add(at(box(0.74, 2.0, 0.06, door), 0.4, 1.1, 0.36));
      g.add(at(box(0.06, 0.16, 0.06, M.metal), -0.06, 1.1, 0.41));
      g.add(at(box(0.06, 0.16, 0.06, M.metal), 0.06, 1.1, 0.41));
      return { obj: g, foot: { w: 1.6, d: 0.68 }, opaque: true, anchorY: 1.5 };
    },

    locker: function () {
      var g = new THREE.Group();
      g.add(at(box(0.92, 2.0, 0.6, M.metal), 0, 1.0, 0));
      g.add(at(box(0.84, 1.86, 0.05, new THREE.MeshStandardMaterial({ color: 0x565c60, roughness: 0.55, metalness: 0.5 })), 0, 1.0, 0.31));
      for (var i = 0; i < 3; i++) g.add(at(box(0.5, 0.03, 0.02, M.dark), 0, 1.6 + i * 0.09, 0.34));
      g.add(at(box(0.05, 0.2, 0.05, M.metal), 0.3, 1.0, 0.35));
      return { obj: g, foot: { w: 0.92, d: 0.6 }, opaque: true, anchorY: 1.4 };
    },

    cabinet: function () {
      var g = new THREE.Group();
      g.add(at(box(0.94, 1.9, 0.52, M.wood), 0, 0.95, 0));
      g.add(at(box(0.42, 1.7, 0.05, M.wallTrim), -0.23, 0.95, 0.27));
      g.add(at(box(0.42, 1.7, 0.05, M.wallTrim), 0.23, 0.95, 0.27));
      return { obj: g, foot: { w: 0.94, d: 0.52 }, opaque: true, anchorY: 1.3 };
    },

    trunk: function () {
      var g = new THREE.Group();
      g.add(at(box(1.2, 0.46, 0.68, M.wood), 0, 0.23, 0));
      var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.2, 12, 1, false, 0, Math.PI), M.wood);
      lid.rotation.z = HALF;
      lid.position.y = 0.46;
      lid.castShadow = true;
      g.add(lid);
      [-0.4, 0.4].forEach(function (x) {
        g.add(at(box(0.06, 0.5, 0.72, M.metal), x, 0.24, 0));
      });
      return { obj: g, foot: { w: 1.2, d: 0.68 }, anchorY: 0.8 };
    },

    desk: function () {
      var g = new THREE.Group();
      g.add(at(box(1.7, 0.08, 0.85, M.wood), 0, 0.76, 0));
      g.add(at(box(0.6, 0.5, 0.75, M.wood), -0.5, 0.45, 0));
      [0.75, -0.75].forEach(function (x) {
        [0.35, -0.35].forEach(function (z) {
          g.add(at(box(0.08, 0.72, 0.08, M.wood), x, 0.36, z));
        });
      });
      g.add(at(box(0.5, 0.14, 0.04, M.wallTrim), -0.5, 0.58, 0.38));
      return { obj: g, foot: { w: 1.7, d: 0.85 }, anchorY: 0.84 };
    },

    chair: function () {
      var g = new THREE.Group();
      g.add(at(box(0.46, 0.06, 0.46, M.wood), 0, 0.45, 0));
      g.add(at(box(0.46, 0.6, 0.06, M.wood), 0, 0.75, -0.2));
      [-0.19, 0.19].forEach(function (x) {
        [-0.19, 0.19].forEach(function (z) {
          g.add(at(box(0.06, 0.44, 0.06, M.wood), x, 0.22, z));
        });
      });
      return { obj: g, foot: { w: 0.5, d: 0.5 }, anchorY: 0.6 };
    },

    bookshelf: function () {
      var g = new THREE.Group();
      g.add(at(box(1.8, 2.1, 0.4, M.wood), 0, 1.05, 0));
      var bookMats = [0x5c2a25, 0x2d3a4a, 0x3f4a2c, 0x4a3a1e, 0x38273a].map(function (c) {
        return new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 });
      });
      for (var s = 0; s < 4; s++) {
        var y = 0.32 + s * 0.5;
        g.add(at(box(1.68, 0.04, 0.36, M.wallTrim), 0, y + 0.24, 0));
        var x = -0.78;
        while (x < 0.72) {
          var w = 0.05 + Math.random() * 0.06;
          var h = 0.24 + Math.random() * 0.14;
          if (Math.random() > 0.13) {
            var b = box(w, h, 0.3, bookMats[Math.floor(Math.random() * bookMats.length)]);
            g.add(at(b, x + w / 2, y + h / 2, 0.02));
          }
          x += w + 0.012;
        }
      }
      return { obj: g, foot: { w: 1.8, d: 0.4 }, opaque: true, anchorY: 1.3 };
    },

    shelfunit: function () {
      var g = new THREE.Group();
      [-0.65, 0.65].forEach(function (x) {
        g.add(at(box(0.08, 1.9, 0.42, M.wood), x, 0.95, 0));
      });
      for (var s = 0; s < 4; s++) g.add(at(box(1.38, 0.05, 0.42, M.wood), 0, 0.3 + s * 0.5, 0));
      var jarMat = new THREE.MeshStandardMaterial({ color: 0x7d8a6c, roughness: 0.55 });
      for (var i = 0; i < 8; i++) {
        var jar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 8), jarMat);
        jar.castShadow = true;
        g.add(at(jar, -0.55 + (i % 4) * 0.36, 0.42 + Math.floor(i / 4) * 0.5, 0));
      }
      return { obj: g, foot: { w: 1.4, d: 0.42 }, opaque: true, anchorY: 1.2 };
    },

    table: function (p) {
      var sx = p.sx || 2.0;
      var sz = p.sz || 1.2;
      var g = new THREE.Group();
      g.add(at(box(sx, 0.08, sz, M.wood), 0, 0.76, 0));
      var ix = sx / 2 - 0.12;
      var iz = sz / 2 - 0.12;
      [-ix, ix].forEach(function (x) {
        [-iz, iz].forEach(function (z) {
          g.add(at(box(0.09, 0.72, 0.09, M.wood), x, 0.36, z));
        });
      });
      return { obj: g, foot: { w: sx, d: sz }, anchorY: 0.84 };
    },

    console: function () {
      var g = new THREE.Group();
      g.add(at(box(1.2, 0.07, 0.42, M.wood), 0, 0.8, 0));
      g.add(at(box(1.1, 0.24, 0.36, M.wood), 0, 0.64, 0));
      [-0.5, 0.5].forEach(function (x) {
        g.add(at(box(0.07, 0.78, 0.07, M.wood), x, 0.39, 0));
      });
      return { obj: g, foot: { w: 1.2, d: 0.42 }, anchorY: 0.88 };
    },

    sofa: function () {
      var g = new THREE.Group();
      g.add(at(box(2.2, 0.42, 0.9, M.fabric), 0, 0.24, 0));
      g.add(at(box(2.2, 0.62, 0.22, M.fabric), 0, 0.62, -0.34));
      [-1.0, 1.0].forEach(function (x) {
        g.add(at(box(0.2, 0.5, 0.9, M.fabric), x, 0.5, 0));
      });
      return { obj: g, foot: { w: 2.2, d: 0.9 }, anchorY: 0.7 };
    },

    armchair: function () {
      var g = new THREE.Group();
      g.add(at(box(0.95, 0.42, 0.9, M.fabric), 0, 0.24, 0));
      g.add(at(box(0.95, 0.6, 0.2, M.fabric), 0, 0.6, -0.35));
      [-0.42, 0.42].forEach(function (x) {
        g.add(at(box(0.16, 0.46, 0.9, M.fabric), x, 0.48, 0));
      });
      return { obj: g, foot: { w: 0.95, d: 0.9 }, anchorY: 0.7 };
    },

    rug: function (p) {
      var mat = new THREE.MeshStandardMaterial({ map: tex.variant("carpet", 3, 3), color: p.color || 0x5a2f2c, roughness: 1 });
      var m = new THREE.Mesh(new THREE.PlaneGeometry(p.sx || 3, p.sz || 2), mat);
      m.rotation.x = -HALF;
      m.position.y = 0.012;
      m.receiveShadow = true;
      return { obj: m, foot: null, anchorY: 0.1 };
    },

    counter: function (p) {
      var sx = p.sx || 2.0;
      var g = new THREE.Group();
      g.add(at(box(sx, 0.86, 0.62, M.wood), 0, 0.43, 0));
      g.add(at(box(sx + 0.06, 0.07, 0.68, M.white), 0, 0.89, 0));
      var n = Math.max(1, Math.round(sx / 0.7));
      for (var i = 0; i < n; i++) {
        g.add(at(box(sx / n - 0.06, 0.2, 0.04, M.wallTrim), -sx / 2 + sx / n * (i + 0.5), 0.66, 0.32));
      }
      return { obj: g, foot: { w: sx, d: 0.62 }, anchorY: 0.96 };
    },

    island: function () {
      var g = new THREE.Group();
      g.add(at(box(2.2, 0.86, 1.1, M.wood), 0, 0.43, 0));
      g.add(at(box(2.3, 0.08, 1.2, M.white), 0, 0.9, 0));
      return { obj: g, foot: { w: 2.2, d: 1.1 }, anchorY: 0.96 };
    },

    stove: function () {
      var g = new THREE.Group();
      g.add(at(box(0.9, 0.9, 0.64, M.metal), 0, 0.45, 0));
      g.add(at(box(0.86, 0.05, 0.6, M.dark), 0, 0.92, 0));
      var ring = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.7 });
      [-0.2, 0.2].forEach(function (x) {
        [-0.15, 0.15].forEach(function (z) {
          var r = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12), ring);
          g.add(at(r, x, 0.95, z));
        });
      });
      return { obj: g, foot: { w: 0.9, d: 0.64 }, anchorY: 1.0 };
    },

    fridge: function () {
      var g = new THREE.Group();
      g.add(at(box(0.82, 1.9, 0.72, new THREE.MeshStandardMaterial({ color: 0x9aa39c, roughness: 0.4, metalness: 0.3 })), 0, 0.95, 0));
      g.add(at(box(0.06, 0.6, 0.05, M.metal), 0.3, 1.2, 0.37));
      g.add(at(box(0.76, 0.03, 0.02, M.dark), 0, 1.2, 0.37));
      return { obj: g, foot: { w: 0.82, d: 0.72 }, opaque: true, anchorY: 1.4 };
    },

    bathtub: function () {
      var g = new THREE.Group();
      g.add(at(box(1.75, 0.62, 0.82, M.white), 0, 0.31, 0));
      g.add(at(box(1.6, 0.4, 0.68, new THREE.MeshStandardMaterial({ color: 0x1a1c1a, roughness: 1 })), 0, 0.45, 0));
      return { obj: g, foot: { w: 1.75, d: 0.82 }, anchorY: 0.72 };
    },

    toilet: function () {
      var g = new THREE.Group();
      g.add(at(box(0.42, 0.42, 0.6, M.white), 0, 0.21, 0.04));
      g.add(at(box(0.46, 0.1, 0.56, M.white), 0, 0.45, 0.04));
      g.add(at(box(0.5, 0.62, 0.2, M.white), 0, 0.31, -0.32));
      return { obj: g, foot: { w: 0.5, d: 0.7 }, anchorY: 0.6 };
    },

    sink: function () {
      var g = new THREE.Group();
      g.add(at(box(0.62, 0.16, 0.44, M.white), 0, 0.82, 0));
      g.add(at(box(0.24, 0.74, 0.2, M.white), 0, 0.37, -0.08));
      var mirror = box(0.6, 0.8, 0.05, new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.12, metalness: 0.85 }));
      g.add(at(mirror, 0, 1.62, -0.2));
      return { obj: g, foot: { w: 0.62, d: 0.44 }, anchorY: 1.6 };
    },

    crate: function () {
      var g = new THREE.Group();
      g.add(at(box(0.9, 0.7, 0.9, M.wood), 0, 0.35, 0));
      g.add(at(box(0.7, 0.55, 0.7, M.wood), 0.06, 0.98, -0.05));
      g.add(at(box(0.92, 0.05, 0.92, M.wallTrim), 0, 0.7, 0));
      return { obj: g, foot: { w: 1.0, d: 1.0 }, anchorY: 1.3 };
    },

    boiler: function () {
      var g = new THREE.Group();
      var body = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.8, 14), M.metal);
      body.castShadow = true;
      g.add(at(body, 0, 0.9, 0));
      var pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 8), M.metal);
      g.add(at(pipe, 0.4, 2.0, 0.1));
      g.add(at(box(0.3, 0.24, 0.1, M.dark), 0, 1.1, 0.46));
      return { obj: g, foot: { w: 1.0, d: 1.0 }, opaque: true, anchorY: 1.2 };
    },

    fusebox: function () {
      var g = new THREE.Group();
      g.add(at(box(0.72, 0.86, 0.2, M.metal), 0, 1.45, 0));
      g.add(at(box(0.62, 0.74, 0.06, new THREE.MeshStandardMaterial({ color: 0x3c4348, roughness: 0.5, metalness: 0.4 })), 0, 1.45, 0.12));
      for (var i = 0; i < 3; i++) {
        var slot = box(0.14, 0.2, 0.06, M.dark);
        slot.name = "fuseslot" + i;
        g.add(at(slot, -0.18 + i * 0.18, 1.45, 0.16));
      }
      return { obj: g, foot: null, anchorY: 1.5, wall: true };
    },

    clock: function () {
      var g = new THREE.Group();
      g.add(at(box(0.6, 2.1, 0.34, M.wood), 0, 1.05, 0));
      g.add(at(box(0.46, 0.46, 0.05, M.paper), 0, 1.78, 0.18));
      g.add(at(box(0.3, 1.0, 0.04, M.dark), 0, 0.95, 0.18));
      return { obj: g, foot: { w: 0.6, d: 0.34 }, opaque: true, anchorY: 1.8 };
    },

    piano: function () {
      var g = new THREE.Group();
      g.add(at(box(1.5, 1.2, 0.62, new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.55 })), 0, 0.6, 0));
      g.add(at(box(1.36, 0.06, 0.24, M.white), 0, 0.86, 0.34));
      for (var i = 0; i < 14; i++) g.add(at(box(0.02, 0.05, 0.15, M.dark), -0.62 + i * 0.095, 0.9, 0.3));
      g.add(at(box(1.5, 0.06, 0.7, M.wallTrim), 0, 1.23, 0));
      return { obj: g, foot: { w: 1.5, d: 0.7 }, anchorY: 1.1 };
    },

    fireplace: function () {
      var g = new THREE.Group();
      g.add(at(box(1.9, 1.6, 0.5, new THREE.MeshStandardMaterial({ map: tex.get("stone"), color: 0x8b8880, roughness: 1 })), 0, 0.8, 0));
      g.add(at(box(1.0, 0.9, 0.3, new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 1 })), 0, 0.5, 0.18));
      var ember = box(0.7, 0.12, 0.2, new THREE.MeshStandardMaterial({ color: 0x2a1008, emissive: 0xd23c10, emissiveIntensity: 1.4, roughness: 1 }));
      g.add(at(ember, 0, 0.14, 0.2));
      return { obj: g, foot: { w: 1.9, d: 0.5 }, opaque: true, anchorY: 1.0, ember: ember };
    },

    coatrack: function () {
      var g = new THREE.Group();
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.8, 8), M.wood);
      pole.castShadow = true;
      g.add(at(pole, 0, 0.9, 0));
      g.add(at(box(0.5, 0.05, 0.05, M.wood), 0, 1.7, 0));
      var coat = box(0.44, 0.9, 0.22, new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 1 }));
      g.add(at(coat, 0.16, 1.25, 0));
      return { obj: g, foot: { w: 0.5, d: 0.5 }, anchorY: 1.5 };
    },

    painting: function () {
      var g = new THREE.Group();
      g.add(at(box(1.1, 0.86, 0.07, M.wallTrim), 0, 1.85, 0));
      g.add(at(box(0.94, 0.7, 0.02, new THREE.MeshStandardMaterial({ color: 0x35301f, roughness: 1 })), 0, 1.85, 0.05));
      return { obj: g, foot: null, anchorY: 1.85, wall: true };
    },

    window: function () {
      var g = new THREE.Group();
      g.add(at(box(1.5, 1.6, 0.1, M.moon), 0, 1.7, 0));
      g.add(at(box(1.62, 1.72, 0.06, M.wallTrim), 0, 1.7, -0.04));
      g.add(at(box(0.06, 1.6, 0.12, M.wallTrim), 0, 1.7, 0.02));
      g.add(at(box(1.5, 0.06, 0.12, M.wallTrim), 0, 1.7, 0.02));
      return { obj: g, foot: null, anchorY: 1.7, wall: true, glow: true };
    },

    rubble: function () {
      var g = new THREE.Group();
      var mat = new THREE.MeshStandardMaterial({ map: tex.get("woodDark"), color: 0x6b5844, roughness: 1 });
      for (var i = 0; i < 12; i++) {
        var b = box(0.4 + Math.random() * 1.8, 0.16, 0.28 + Math.random() * 0.4, mat);
        b.position.set((Math.random() - 0.5) * 2.6, 0.1 + Math.random() * 1.0, (Math.random() - 0.5) * 3.0);
        b.rotation.set(Math.random() * 0.7 - 0.35, Math.random() * Math.PI, Math.random() * 0.7 - 0.35);
        g.add(b);
      }
      g.add(at(box(2.8, 2.4, 0.3, M.wallTrim), 0, 1.2, -1.7));
      return { obj: g, foot: { w: 3.2, d: 3.6 }, opaque: true, anchorY: 1.2 };
    },

    // Loose paper. `y` puts it on a desk or a table; the default lays it on
    // the floor, where it still catches the light from above.
    note: function (p) {
      var y = p.y === undefined ? 0.06 : p.y;
      var g = new THREE.Group();
      var paper = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46), M.paper);
      paper.rotation.x = -HALF;
      g.add(at(paper, 0, y, 0));
      return { obj: g, foot: null, anchorY: y + 0.04, small: true };
    }
  };

  // ==========================================================================
  // World assembly
  // ==========================================================================
  window.Hush.build.world = function (scene, quality) {
    initMaterials();

    var root = new THREE.Group();
    scene.add(root);

    var result = {
      root: root,
      walls: [],
      doors: [],
      lamps: [],
      hotspots: [],
      blockers: [],
      occluderSegs: [],
      occluderRects: [],
      pickables: [],
      embers: [],
      moonPanels: []
    };

    var castShadows = quality !== "low";

    // ---- Floors -----------------------------------------------------------
    house.rooms.forEach(function (r) {
      var w = r.x1 - r.x0;
      var d = r.z1 - r.z0;
      var mat = new THREE.MeshStandardMaterial({
        map: tex.variant(r.floor, Math.max(2, w / 2.6), Math.max(2, d / 2.6)),
        color: 0xffffff,
        roughness: 0.95
      });
      var f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      f.rotation.x = -HALF;
      f.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2);
      f.receiveShadow = true;
      f.userData.floorRoom = r.id;
      root.add(f);
      result.pickables.push(f);
    });

    // ---- Walls, split around their doors ----------------------------------
    function addWallPiece(x0, z0, x1, z1, yBottom, yTop, normal) {
      var len = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
      if (len < 0.02) return null;
      var horizontal = Math.abs(x1 - x0) > Math.abs(z1 - z0);
      var h = yTop - yBottom;
      var geo = horizontal
        ? new THREE.BoxGeometry(len, h, cfg.WALL_T)
        : new THREE.BoxGeometry(cfg.WALL_T, h, len);
      var mat = M.wall.clone();
      mat.transparent = true;
      mat.opacity = 1;
      var m = new THREE.Mesh(geo, mat);
      m.position.set((x0 + x1) / 2, yBottom + h / 2, (z0 + z1) / 2);
      m.castShadow = castShadows;
      m.receiveShadow = true;
      m.userData.isWall = true;
      m.userData.seg = { x0: x0, z0: z0, x1: x1, z1: z1 };
      m.userData.normal = normal;
      m.userData.full = yBottom === 0;
      root.add(m);
      result.walls.push(m);
      return m;
    }

    house.walls.forEach(function (w) {
      var horizontal = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0);
      var onValue = horizontal ? w.z0 : w.x0;
      var lo = horizontal ? Math.min(w.x0, w.x1) : Math.min(w.z0, w.z1);
      var hi = horizontal ? Math.max(w.x0, w.x1) : Math.max(w.z0, w.z1);

      var cuts = house.doors
        .filter(function (d) {
          return (horizontal ? d.axis === "x" : d.axis === "z") && Math.abs(d.on - onValue) < 0.01 && d.at > lo && d.at < hi;
        })
        .sort(function (a, b) {
          return a.at - b.at;
        });

      var cursor = lo;
      cuts.forEach(function (d) {
        var a = d.at - d.w / 2;
        var b = d.at + d.w / 2;
        if (horizontal) {
          addWallPiece(cursor, onValue, a, onValue, 0, cfg.WALL_H, { x: 0, z: -1 });
          addWallPiece(a, onValue, b, onValue, cfg.DOOR_H, cfg.WALL_H, { x: 0, z: -1 });
        } else {
          addWallPiece(onValue, cursor, onValue, a, 0, cfg.WALL_H, { x: -1, z: 0 });
          addWallPiece(onValue, a, onValue, b, cfg.DOOR_H, cfg.WALL_H, { x: -1, z: 0 });
        }
        cursor = b;
      });
      if (horizontal) addWallPiece(cursor, onValue, hi, onValue, 0, cfg.WALL_H, { x: 0, z: -1 });
      else addWallPiece(onValue, cursor, onValue, hi, 0, cfg.WALL_H, { x: -1, z: 0 });

      // Sight occluders use the *unbroken* run minus the doorways.
      cursor = lo;
      cuts.forEach(function (d) {
        var a = d.at - d.w / 2;
        if (a - cursor > 0.05) {
          result.occluderSegs.push(
            horizontal
              ? { x0: cursor, z0: onValue, x1: a, z1: onValue }
              : { x0: onValue, z0: cursor, x1: onValue, z1: a }
          );
        }
        cursor = d.at + d.w / 2;
      });
      if (hi - cursor > 0.05) {
        result.occluderSegs.push(
          horizontal ? { x0: cursor, z0: onValue, x1: hi, z1: onValue } : { x0: onValue, z0: cursor, x1: onValue, z1: hi }
        );
      }
    });

    // ---- Doors ------------------------------------------------------------
    var doorLeafMat = new THREE.MeshStandardMaterial({ map: tex.get("woodDark"), color: 0xa08b72, roughness: 0.8 });
    var doorHeavyMat = new THREE.MeshStandardMaterial({ map: tex.get("woodDark"), color: 0x6c5a48, roughness: 0.85 });

    house.doors.forEach(function (d) {
      var pivot = new THREE.Group();
      var horizontal = d.axis === "x";
      var hinge = horizontal ? { x: d.at - (d.w / 2) * d.swing, z: d.on } : { x: d.on, z: d.at - (d.w / 2) * d.swing };
      pivot.position.set(hinge.x, 0, hinge.z);

      var leaf = new THREE.Group();
      var slab = box(d.w, cfg.DOOR_H - 0.06, 0.08, d.heavy ? doorHeavyMat : doorLeafMat);
      slab.position.set((d.w / 2) * d.swing, (cfg.DOOR_H - 0.06) / 2, 0);
      leaf.add(slab);
      var knob = box(0.09, 0.09, 0.16, M.metal);
      knob.position.set(d.w * 0.86 * d.swing, 1.05, 0.07);
      leaf.add(knob);
      if (d.locked) {
        var plate = box(0.2, 0.3, 0.05, M.metal);
        plate.position.set(d.w * 0.82 * d.swing, 1.42, 0.07);
        leaf.add(plate);
      }
      if (!horizontal) leaf.rotation.y = HALF;
      pivot.add(leaf);
      root.add(pivot);

      var rec = {
        def: d,
        pivot: pivot,
        leaf: leaf,
        open: false,
        angle: 0,
        target: 0,
        baseRot: horizontal ? 0 : HALF,
        locked: !!d.locked,
        lockKind: d.locked || null,
        center: horizontal ? { x: d.at, z: d.on } : { x: d.on, z: d.at },
        axis: d.axis,
        w: d.w,
        swing: d.swing
      };
      pivot.rotation.y = rec.baseRot;
      slab.userData.hotspot = {
        id: d.id,
        label: "Door",
        kind: "door",
        door: rec,
        x: rec.center.x,
        z: rec.center.z,
        y: cfg.DOOR_H / 2
      };
      knob.userData.hotspot = slab.userData.hotspot;
      result.pickables.push(slab, knob);
      result.doors.push(rec);

      // Sight blocker across the opening while the leaf is shut.
      var half = d.w / 2;
      rec.blockSeg = horizontal
        ? { x0: d.at - half, z0: d.on, x1: d.at + half, z1: d.on, door: rec }
        : { x0: d.on, z0: d.at - half, x1: d.on, z1: d.at + half, door: rec };

      // Frame.
      var frameMat = M.wallTrim;
      if (horizontal) {
        [-1, 1].forEach(function (s) {
          var f = box(0.12, cfg.DOOR_H, cfg.WALL_T + 0.06, frameMat);
          root.add(at(f, d.at + s * (d.w / 2 + 0.06), cfg.DOOR_H / 2, d.on));
        });
      } else {
        [-1, 1].forEach(function (s) {
          var f = box(cfg.WALL_T + 0.06, cfg.DOOR_H, 0.12, frameMat);
          root.add(at(f, d.on, cfg.DOOR_H / 2, d.at + s * (d.w / 2 + 0.06)));
        });
      }
    });

    // ---- Props ------------------------------------------------------------
    house.props.forEach(function (p) {
      var builder = propBuilders[p.t];
      if (!builder) return;
      var made = builder(p);
      var obj = made.obj;
      obj.position.set(p.x, 0, p.z);
      obj.rotation.y = p.r || 0;
      root.add(obj);

      // Footprint, axis-aligned around the rotated piece.
      if (made.foot) {
        var c = Math.abs(Math.cos(p.r || 0));
        var s = Math.abs(Math.sin(p.r || 0));
        var hw = (made.foot.w * c + made.foot.d * s) / 2;
        var hd = (made.foot.w * s + made.foot.d * c) / 2;
        var rect = util.rect(p.x - hw, p.z - hd, p.x + hw, p.z + hd);
        result.blockers.push(rect);
        if (made.opaque) result.occluderRects.push(rect);
      }

      if (made.ember) result.embers.push(made.ember);
      if (made.glow) result.moonPanels.push(obj);

      if (p.hs) {
        var hs = {};
        for (var k in p.hs) hs[k] = p.hs[k];
        hs.x = p.x;
        hs.z = p.z;
        hs.y = made.anchorY || 1.0;
        hs.rot = p.r || 0;
        hs.foot = made.foot;
        hs.object = obj;
        hs.small = !!made.small;
        result.hotspots.push(hs);

        obj.traverse(function (child) {
          if (child.isMesh) {
            child.userData.hotspot = hs;
            result.pickables.push(child);
          }
        });
      }
    });

    // ---- Lamps ------------------------------------------------------------
    house.lamps.forEach(function (l) {
      var g = new THREE.Group();
      g.position.set(l.x, 0, l.z);
      // Kept deliberately small and tight to the ceiling: the camera looks
      // almost straight down, and a wide shade would hide whoever stands under
      // it.
      var shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.17, 0.15, 10, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x2b2723, roughness: 0.9, side: THREE.DoubleSide })
      );
      g.add(at(shade, 0, cfg.WALL_H - 0.2, 0));
      var bulbMat = new THREE.MeshStandardMaterial({ color: 0x1a1a18, emissive: l.color, emissiveIntensity: 0 });
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bulbMat);
      g.add(at(bulb, 0, cfg.WALL_H - 0.3, 0));
      root.add(g);

      var light = new THREE.PointLight(l.color, 0, 16, 1.9);
      light.position.set(l.x, cfg.WALL_H - 0.42, l.z);
      light.visible = false;
      root.add(light);

      result.lamps.push({
        def: l,
        light: light,
        bulb: bulbMat,
        on: !!l.emergency,
        flicker: 1,
        room: l.room,
        x: l.x,
        z: l.z
      });
    });

    return result;
  };

  window.Hush.build.materials = M;
})();
