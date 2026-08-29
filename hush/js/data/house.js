/* HUSH — the floorplan of Ashgrove House.
 *
 * Coordinates are metres. +X runs east, +Z runs south, +Y is up. The whole
 * building sits inside (0,0)-(34,26). Everything the world builder, the
 * navigation grid and the game logic know about the house comes from here.
 *
 * Rooms are axis-aligned rectangles. Walls are axis-aligned segments that get
 * split around any door that lies on them. Furniture entries carry an optional
 * `hs` block which turns that prop into a clickable hotspot.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  // --------------------------------------------------------------------------
  // Rooms
  // --------------------------------------------------------------------------
  var rooms = [
    { id: "bedroom", name: "Bedroom", x0: 0, z0: 0, x1: 9, z1: 11, floor: "wood", wall: 0x4a4038 },
    { id: "bathroom", name: "Bathroom", x0: 9, z0: 0, x1: 14, z1: 11, floor: "tile", wall: 0x46524f },
    { id: "study", name: "Study", x0: 14, z0: 0, x1: 22, z1: 11, floor: "wood", wall: 0x3f3a35 },
    { id: "library", name: "Library", x0: 22, z0: 0, x1: 34, z1: 11, floor: "carpet", wall: 0x453227 },
    { id: "hall", name: "Hallway", x0: 0, z0: 11, x1: 34, z1: 14.5, floor: "runner", wall: 0x413a33 },
    { id: "foyer", name: "Foyer", x0: 0, z0: 14.5, x1: 8, z1: 26, floor: "stone", wall: 0x474038 },
    { id: "living", name: "Sitting Room", x0: 8, z0: 14.5, x1: 17, z1: 26, floor: "wood", wall: 0x4c3f34 },
    { id: "dining", name: "Dining Room", x0: 17, z0: 14.5, x1: 25, z1: 26, floor: "wood", wall: 0x453b39 },
    { id: "kitchen", name: "Kitchen", x0: 25, z0: 14.5, x1: 34, z1: 21, floor: "tile", wall: 0x4b4b45 },
    { id: "pantry", name: "Pantry", x0: 25, z0: 21, x1: 29.5, z1: 26, floor: "stone", wall: 0x3d3a34 },
    { id: "cellar", name: "Cellar", x0: 29.5, z0: 21, x1: 34, z1: 26, floor: "stone", wall: 0x33322e }
  ];

  // --------------------------------------------------------------------------
  // Walls — segments are axis aligned; doors punch holes through them.
  // --------------------------------------------------------------------------
  var walls = [
    // Outer shell.
    { x0: 0, z0: 0, x1: 34, z1: 0 },
    { x0: 0, z0: 26, x1: 34, z1: 26 },
    { x0: 0, z0: 0, x1: 0, z1: 26 },
    { x0: 34, z0: 0, x1: 34, z1: 26 },
    // The two long spines that make the hallway.
    { x0: 0, z0: 11, x1: 34, z1: 11 },
    { x0: 0, z0: 14.5, x1: 34, z1: 14.5 },
    // North wing dividers.
    { x0: 9, z0: 0, x1: 9, z1: 11 },
    { x0: 14, z0: 0, x1: 14, z1: 11 },
    { x0: 22, z0: 0, x1: 22, z1: 11 },
    // South wing dividers.
    { x0: 8, z0: 14.5, x1: 8, z1: 26 },
    { x0: 17, z0: 14.5, x1: 17, z1: 26 },
    { x0: 25, z0: 14.5, x1: 25, z1: 26 },
    { x0: 25, z0: 21, x1: 34, z1: 21 },
    { x0: 29.5, z0: 21, x1: 29.5, z1: 26 }
  ];

  // --------------------------------------------------------------------------
  // Doors. `axis` is the axis the wall runs along: "x" for a wall of constant
  // z, "z" for a wall of constant x. `swing` is which way the leaf opens.
  // --------------------------------------------------------------------------
  var doors = [
    { id: "d_bedroom_hall", a: "bedroom", b: "hall", axis: "x", at: 4.5, on: 11, w: 1.9, swing: 1 },
    { id: "d_bath_hall", a: "bathroom", b: "hall", axis: "x", at: 11.5, on: 11, w: 1.5, swing: -1 },
    { id: "d_study_hall", a: "study", b: "hall", axis: "x", at: 18, on: 11, w: 1.7, swing: 1 },
    { id: "d_library_hall", a: "library", b: "hall", axis: "x", at: 28, on: 11, w: 2.0, swing: -1 },
    { id: "d_hall_foyer", a: "hall", b: "foyer", axis: "x", at: 4, on: 14.5, w: 1.9, swing: 1 },
    { id: "d_hall_living", a: "hall", b: "living", axis: "x", at: 12.5, on: 14.5, w: 1.9, swing: -1 },
    { id: "d_hall_dining", a: "hall", b: "dining", axis: "x", at: 21, on: 14.5, w: 1.9, swing: 1 },
    { id: "d_hall_kitchen", a: "hall", b: "kitchen", axis: "x", at: 26.4, on: 14.5, w: 1.8, swing: -1 },
    { id: "d_bed_bath", a: "bedroom", b: "bathroom", axis: "z", at: 5, on: 9, w: 1.5, swing: 1 },
    { id: "d_study_library", a: "study", b: "library", axis: "z", at: 5, on: 22, w: 1.7, swing: -1 },
    { id: "d_living_foyer", a: "living", b: "foyer", axis: "z", at: 20, on: 8, w: 1.7, swing: 1 },
    { id: "d_dining_kitchen", a: "dining", b: "kitchen", axis: "z", at: 18, on: 25, w: 1.7, swing: -1 },
    { id: "d_kitchen_pantry", a: "kitchen", b: "pantry", axis: "x", at: 27, on: 21, w: 1.5, swing: 1 },
    {
      id: "d_pantry_cellar",
      a: "pantry",
      b: "cellar",
      axis: "z",
      at: 23.5,
      on: 29.5,
      w: 1.5,
      swing: 1,
      locked: "cellar_key",
      heavy: true
    },
    // The way out. Bolted by the house's own dead electric lock.
    { id: "d_front", a: "foyer", b: "outside", axis: "x", at: 4, on: 26, w: 2.2, swing: -1, locked: "power", heavy: true }
  ];

  // --------------------------------------------------------------------------
  // Ceiling lamps. `on` marks the handful still burning before the power comes
  // back — a candle, a dying emergency bulb, the moon through a window.
  // --------------------------------------------------------------------------
  var lamps = [
    { room: "bedroom", x: 4.5, z: 5.5, color: 0xffc98a, power: 1.0 },
    { room: "bathroom", x: 11.5, z: 5.5, color: 0xd7e6ff, power: 0.8 },
    { room: "study", x: 18, z: 5.5, color: 0xffd39a, power: 0.9 },
    { room: "library", x: 28, z: 5.5, color: 0xffc07a, power: 1.0 },
    { room: "hall", x: 8, z: 12.75, color: 0xffcf9c, power: 0.7 },
    { room: "hall", x: 26, z: 12.75, color: 0xffcf9c, power: 0.7 },
    { room: "foyer", x: 4, z: 20, color: 0xffd7a8, power: 1.0, emergency: true },
    { room: "living", x: 12.5, z: 20.5, color: 0xffbe80, power: 1.0 },
    { room: "dining", x: 21, z: 20, color: 0xffc98a, power: 1.1 },
    { room: "kitchen", x: 29.5, z: 17.5, color: 0xe8f0ff, power: 1.0 },
    { room: "pantry", x: 27.2, z: 23.5, color: 0xffcf9c, power: 0.6 },
    { room: "cellar", x: 31.7, z: 23.5, color: 0xa8c4b0, power: 0.7, emergency: true }
  ];

  // --------------------------------------------------------------------------
  // Furniture. `t` selects the builder; `r` is the yaw in radians.
  //
  // An `hs` block promotes the prop to a hotspot:
  //   kind "search" — rummage for fuses, batteries, the cellar key
  //   kind "hide"   — climb inside and hold your breath
  //   kind "read"   — a scrap of the story
  //   kind "use"    — one-off scripted interaction
  //   kind "lure"   — deliberately makes noise somewhere you are not
  // --------------------------------------------------------------------------
  var HALF = Math.PI / 2;

  var props = [
    // ---- Bedroom ----------------------------------------------------------
    { t: "rug", x: 4.2, z: 6.6, sx: 4.4, sz: 3.4, color: 0x8c4a44 },
    { t: "bed", x: 2.4, z: 3.2, r: 0, hs: { id: "bed_under", label: "Your bed", kind: "hide", verb: "Crawl under", tight: true } },
    { t: "nightstand", x: 0.95, z: 5.6, r: 0, hs: { id: "c_nightstand", label: "Nightstand", kind: "search" } },
    { t: "wardrobe", x: 7.4, z: 1.1, r: 0, hs: { id: "bed_wardrobe", label: "Wardrobe", kind: "hide", verb: "Climb inside" } },
    { t: "dresser", x: 7.9, z: 8.4, r: HALF, hs: { id: "c_dresser", label: "Dresser", kind: "search" } },
    { t: "painting", x: 4.5, z: 0.2, r: 0 },
    { t: "window", x: 0.16, z: 3.0, r: HALF },
    { t: "note", x: 1.75, z: 6.9, r: -0.3, hs: { id: "n_intro", label: "Folded note", kind: "read", note: "n_intro" } },

    // ---- Bathroom ---------------------------------------------------------
    { t: "bathtub", x: 10.7, z: 1.9, r: 0, hs: { id: "bath_tub", label: "Bathtub", kind: "hide", verb: "Curl into it", tight: true } },
    { t: "toilet", x: 13.3, z: 4.4, r: -HALF },
    { t: "sink", x: 13.3, z: 7.4, r: -HALF, hs: { id: "u_mirror", label: "Cracked mirror", kind: "use", use: "mirror" } },
    { t: "cabinet", x: 9.9, z: 9.7, r: 0, hs: { id: "c_bathcab", label: "Medicine cabinet", kind: "search" } },
    { t: "window", x: 11.5, z: 0.16, r: 0 },

    // ---- Study ------------------------------------------------------------
    { t: "desk", x: 18, z: 3.0, r: 0, hs: { id: "c_desk", label: "Writing desk", kind: "search" } },
    { t: "chair", x: 18, z: 4.7, r: Math.PI },
    { t: "bookshelf", x: 15.4, z: 0.9, r: 0 },
    { t: "bookshelf", x: 21.3, z: 7.4, r: -HALF, hs: { id: "c_studyshelf", label: "Cluttered shelf", kind: "search" } },
    { t: "locker", x: 14.9, z: 9.5, r: HALF, hs: { id: "study_locker", label: "Filing locker", kind: "hide", verb: "Squeeze in" } },
    { t: "trunk", x: 20.4, z: 9.9, r: 0, hs: { id: "c_trunk", label: "Steamer trunk", kind: "search" } },
    { t: "note", x: 19.7, z: 4.5, r: 0.25, hs: { id: "n_study", label: "Ledger page", kind: "read", note: "n_study" } },
    { t: "window", x: 18, z: 0.16, r: 0 },

    // ---- Library ----------------------------------------------------------
    { t: "bookshelf", x: 24.0, z: 2.2, r: 0 },
    { t: "bookshelf", x: 24.0, z: 7.4, r: 0 },
    { t: "bookshelf", x: 27.6, z: 2.2, r: 0, hs: { id: "c_libshelf1", label: "Rotted shelf", kind: "search" } },
    { t: "bookshelf", x: 27.6, z: 7.4, r: 0 },
    { t: "bookshelf", x: 31.2, z: 2.2, r: 0 },
    { t: "bookshelf", x: 33.2, z: 6.0, r: -HALF, hs: { id: "c_libshelf2", label: "Locked case", kind: "search" } },
    { t: "table", x: 30.4, z: 8.4, r: 0, sx: 2.4, sz: 1.3 },
    { t: "chair", x: 30.4, z: 9.6, r: Math.PI },
    { t: "wardrobe", x: 22.9, z: 0.9, r: 0, hs: { id: "lib_cabinet", label: "Map cabinet", kind: "hide", verb: "Fold yourself in" } },
    { t: "note", x: 30.4, z: 8.4, y: 0.82, r: 0.4, hs: { id: "n_library", label: "Torn diary page", kind: "read", note: "n_library" } },

    // ---- Hallway ----------------------------------------------------------
    { t: "clock", x: 1.2, z: 11.6, r: 0, hs: { id: "u_clock", label: "Grandfather clock", kind: "use", use: "clock" } },
    { t: "console", x: 16.4, z: 11.5, r: 0, hs: { id: "c_console", label: "Hall table", kind: "search" } },
    { t: "painting", x: 24, z: 11.2, r: 0 },
    { t: "coatrack", x: 33.2, z: 12.0, r: 0 },
    { t: "rug", x: 17, z: 12.75, sx: 26, sz: 1.8, color: 0x77393a },

    // ---- Foyer ------------------------------------------------------------
    { t: "rubble", x: 1.9, z: 16.6, r: 0 },
    { t: "cabinet", x: 7.2, z: 16.3, r: -HALF, hs: { id: "c_foyercab", label: "Hall cupboard", kind: "search" } },
    { t: "coatrack", x: 0.9, z: 24.6, r: 0 },
    { t: "note", x: 3.6, z: 17.2, r: -0.15, hs: { id: "n_stairs", label: "Notice on the boards", kind: "read", note: "n_stairs" } },
    { t: "window", x: 0.16, z: 21, r: HALF },

    // ---- Sitting room -----------------------------------------------------
    { t: "rug", x: 12.6, z: 22.4, sx: 5.6, sz: 4.2, color: 0x6a4a63 },
    { t: "sofa", x: 12.6, z: 24.6, r: Math.PI },
    { t: "table", x: 12.6, z: 21.9, r: 0, sx: 2.0, sz: 1.1 },
    { t: "armchair", x: 9.4, z: 22.6, r: HALF },
    { t: "fireplace", x: 15.6, z: 25.6, r: 0 },
    { t: "piano", x: 9.6, z: 15.5, r: 0, hs: { id: "u_piano", label: "Upright piano", kind: "lure", use: "piano" } },
    { t: "cabinet", x: 16.3, z: 18.6, r: -HALF, hs: { id: "c_livcab", label: "Drinks cabinet", kind: "search" } },

    // ---- Dining -----------------------------------------------------------
    { t: "table", x: 21, z: 20.5, r: 0, sx: 3.6, sz: 1.6 },
    { t: "chair", x: 19.4, z: 19.2, r: Math.PI },
    { t: "chair", x: 21, z: 19.2, r: Math.PI },
    { t: "chair", x: 22.6, z: 19.2, r: Math.PI },
    { t: "chair", x: 19.4, z: 21.8, r: 0 },
    { t: "chair", x: 21, z: 21.8, r: 0 },
    { t: "chair", x: 22.6, z: 21.8, r: 0 },
    { t: "dresser", x: 17.7, z: 16.2, r: -HALF, hs: { id: "c_sideboard", label: "Sideboard", kind: "search" } },
    { t: "wardrobe", x: 24.1, z: 23.6, r: HALF, hs: { id: "dining_china", label: "China cabinet", kind: "hide", verb: "Get in behind the glass" } },
    { t: "note", x: 21, z: 20.5, y: 0.82, r: -0.3, hs: { id: "n_dining", label: "Dinner invitation", kind: "read", note: "n_dining" } },

    // ---- Kitchen ----------------------------------------------------------
    { t: "counter", x: 29.0, z: 15.1, r: 0, sx: 3.0, hs: { id: "c_kcounter", label: "Kitchen drawers", kind: "search" } },
    { t: "stove", x: 31.2, z: 15.1, r: 0 },
    { t: "counter", x: 32.9, z: 15.1, r: 0, sx: 2.0 },
    { t: "fridge", x: 33.2, z: 17.6, r: -HALF, hs: { id: "u_fridge", label: "Dead refrigerator", kind: "use", use: "fridge" } },
    { t: "island", x: 29.2, z: 18.4, r: 0, hs: { id: "c_island", label: "Kitchen island", kind: "search" } },
    { t: "cabinet", x: 25.7, z: 19.7, r: HALF, hs: { id: "kitchen_cupboard", label: "Tall cupboard", kind: "hide", verb: "Wedge yourself in" } },
    { t: "window", x: 31.0, z: 14.66, r: 0 },

    // ---- Pantry -----------------------------------------------------------
    { t: "shelfunit", x: 25.5, z: 22.6, r: HALF, hs: { id: "c_pantry1", label: "Pantry shelves", kind: "search" } },
    { t: "shelfunit", x: 28.6, z: 21.4, r: 0 },
    { t: "crate", x: 28.6, z: 25.1, r: 0.2, hs: { id: "c_pantrycrate", label: "Stack of crates", kind: "search" } },
    { t: "locker", x: 25.6, z: 25.2, r: HALF, hs: { id: "pantry_locker", label: "Broom locker", kind: "hide", verb: "Pull the door shut" } },

    // ---- Cellar -----------------------------------------------------------
    { t: "fusebox", x: 33.72, z: 23.4, r: -HALF, hs: { id: "u_fusebox", label: "Fuse board", kind: "use", use: "fusebox" } },
    { t: "boiler", x: 30.4, z: 21.9, r: 0 },
    { t: "crate", x: 32.6, z: 25.2, r: -0.3, hs: { id: "c_cellarcrate", label: "Damp crate", kind: "search" } },
    { t: "shelfunit", x: 29.9, z: 25.1, r: HALF },
    { t: "note", x: 31.1, z: 22.9, r: 0.2, hs: { id: "n_cellar", label: "Maintenance log", kind: "read", note: "n_cellar" } }
  ];

  window.Hush.house = {
    bounds: { x0: 0, z0: 0, x1: 34, z1: 26 },
    rooms: rooms,
    walls: walls,
    doors: doors,
    lamps: lamps,
    props: props,
    start: { x: 4.4, z: 7.6, room: "bedroom" },
    monsterStart: { x: 28, z: 4.5, room: "library" },
    exit: { x: 4, z: 27.6 },

    roomById: function (id) {
      for (var i = 0; i < rooms.length; i++) if (rooms[i].id === id) return rooms[i];
      return null;
    },

    roomAt: function (x, z) {
      for (var i = 0; i < rooms.length; i++) {
        var r = rooms[i];
        if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r;
      }
      return null;
    }
  };
})();
