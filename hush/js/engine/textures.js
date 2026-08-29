/* HUSH — procedural textures.
 *
 * The game ships no image files. Every surface is painted once into a canvas at
 * boot and handed to THREE as a texture. Results are cached by key so the same
 * floor is only ever drawn once.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var cache = {};

  function makeCanvas(size) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    return c;
  }

  function finish(canvas, repeatX, repeatY) {
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX || 1, repeatY || repeatX || 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Speckle a canvas with soft monochrome grain. `amt` is 0..1.
  function grain(ctx, size, amt, scale) {
    var n = Math.floor((size * size) / (scale || 12));
    for (var i = 0; i < n; i++) {
      var x = Math.random() * size;
      var y = Math.random() * size;
      var v = Math.random() < 0.5 ? 0 : 255;
      ctx.fillStyle = "rgba(" + v + "," + v + "," + v + "," + (Math.random() * amt).toFixed(3) + ")";
      ctx.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
  }

  // Irregular dark blotches — damp, soot, old spills.
  function stains(ctx, size, count, alpha, color) {
    for (var i = 0; i < count; i++) {
      var x = Math.random() * size;
      var y = Math.random() * size;
      var r = size * (0.04 + Math.random() * 0.16);
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(" + color + "," + alpha + ")");
      g.addColorStop(1, "rgba(" + color + ",0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  var builders = {
    wood: function () {
      var S = 512;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#4a382a";
      ctx.fillRect(0, 0, S, S);
      var plank = S / 8;
      for (var i = 0; i < 8; i++) {
        var shade = 58 + Math.floor(Math.random() * 26);
        ctx.fillStyle = "rgb(" + shade + "," + Math.floor(shade * 0.74) + "," + Math.floor(shade * 0.52) + ")";
        ctx.fillRect(0, i * plank, S, plank - 1);
        // Grain lines running the length of the plank.
        for (var g = 0; g < 14; g++) {
          ctx.strokeStyle = "rgba(20,12,7," + (0.05 + Math.random() * 0.14).toFixed(3) + ")";
          ctx.lineWidth = 0.5 + Math.random();
          ctx.beginPath();
          var y = i * plank + Math.random() * plank;
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(S * 0.3, y + (Math.random() - 0.5) * 5, S * 0.7, y + (Math.random() - 0.5) * 5, S, y);
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(10,6,4,0.55)";
        ctx.fillRect(0, i * plank + plank - 2, S, 2);
      }
      stains(ctx, S, 7, 0.32, "12,8,4");
      grain(ctx, S, 0.16, 9);
      return finish(c, 6);
    },

    tile: function () {
      var S = 512;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#2b2f2e";
      ctx.fillRect(0, 0, S, S);
      var n = 4;
      var t = S / n;
      for (var y = 0; y < n; y++) {
        for (var x = 0; x < n; x++) {
          var lit = (x + y) % 2 === 0;
          var base = lit ? 104 : 62;
          base += Math.floor(Math.random() * 18) - 9;
          ctx.fillStyle = "rgb(" + base + "," + (base + 4) + "," + (base - 2) + ")";
          ctx.fillRect(x * t + 2, y * t + 2, t - 4, t - 4);
        }
      }
      stains(ctx, S, 10, 0.34, "26,30,22");
      grain(ctx, S, 0.2, 7);
      return finish(c, 5);
    },

    carpet: function () {
      var S = 256;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#402a24";
      ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < 9000; i++) {
        var v = 30 + Math.random() * 40;
        ctx.fillStyle = "rgba(" + Math.floor(v * 1.9) + "," + Math.floor(v) + "," + Math.floor(v * 0.82) + ",0.5)";
        ctx.fillRect(Math.random() * S, Math.random() * S, 2, 2);
      }
      stains(ctx, S, 6, 0.4, "18,8,6");
      return finish(c, 8);
    },

    runner: function () {
      var S = 256;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#3a2320";
      ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < 6000; i++) {
        var v = 26 + Math.random() * 34;
        ctx.fillStyle = "rgba(" + Math.floor(v * 2.0) + "," + Math.floor(v * 0.85) + "," + Math.floor(v * 0.78) + ",0.5)";
        ctx.fillRect(Math.random() * S, Math.random() * S, 2, 2);
      }
      ctx.strokeStyle = "rgba(190,150,90,0.20)";
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 14, S - 28, S - 28);
      stains(ctx, S, 5, 0.42, "12,6,5");
      return finish(c, 10, 2);
    },

    stone: function () {
      var S = 512;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#3a3a38";
      ctx.fillRect(0, 0, S, S);
      var rows = 5;
      var h = S / rows;
      for (var y = 0; y < rows; y++) {
        var offset = (y % 2) * (h * 0.5);
        for (var x = -1; x < rows + 1; x++) {
          var v = 62 + Math.floor(Math.random() * 30);
          ctx.fillStyle = "rgb(" + v + "," + (v - 2) + "," + (v - 6) + ")";
          ctx.fillRect(x * h + offset + 2, y * h + 2, h - 4, h - 4);
        }
      }
      stains(ctx, S, 14, 0.36, "18,20,18");
      grain(ctx, S, 0.26, 6);
      return finish(c, 5);
    },

    plaster: function () {
      var S = 256;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#8d8377";
      ctx.fillRect(0, 0, S, S);
      stains(ctx, S, 12, 0.22, "40,34,28");
      stains(ctx, S, 5, 0.18, "220,210,190");
      grain(ctx, S, 0.22, 6);
      // A few hairline cracks.
      for (var i = 0; i < 6; i++) {
        ctx.strokeStyle = "rgba(30,24,20,0.35)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        var x = Math.random() * S;
        var y = Math.random() * S;
        ctx.moveTo(x, y);
        for (var s = 0; s < 5; s++) {
          x += (Math.random() - 0.5) * 40;
          y += Math.random() * 30;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      return finish(c, 3, 1);
    },

    woodDark: function () {
      var S = 256;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#3a2a1e";
      ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < 40; i++) {
        ctx.strokeStyle = "rgba(16,10,6," + (0.08 + Math.random() * 0.2).toFixed(3) + ")";
        ctx.lineWidth = 0.6 + Math.random() * 1.4;
        ctx.beginPath();
        var y = Math.random() * S;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(S * 0.4, y + (Math.random() - 0.5) * 12, S * 0.6, y + (Math.random() - 0.5) * 12, S, y);
        ctx.stroke();
      }
      grain(ctx, S, 0.18, 8);
      return finish(c, 1);
    },

    fabric: function () {
      var S = 128;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#4a3f46";
      ctx.fillRect(0, 0, S, S);
      for (var i = 0; i < 2600; i++) {
        var v = Math.random() * 34;
        ctx.fillStyle = "rgba(" + Math.floor(60 + v) + "," + Math.floor(50 + v) + "," + Math.floor(58 + v) + ",0.6)";
        ctx.fillRect(Math.random() * S, Math.random() * S, 2, 1);
      }
      return finish(c, 2);
    },

    concrete: function () {
      var S = 256;
      var c = makeCanvas(S);
      var ctx = c.getContext("2d");
      ctx.fillStyle = "#57544e";
      ctx.fillRect(0, 0, S, S);
      stains(ctx, S, 16, 0.3, "26,26,24");
      grain(ctx, S, 0.3, 5);
      return finish(c, 2);
    }
  };

  window.Hush.textures = {
    get: function (name) {
      if (!cache[name]) {
        if (!builders[name]) name = "plaster";
        cache[name] = builders[name]();
      }
      return cache[name];
    },
    // A distinct clone so two surfaces can tile at different densities.
    variant: function (name, rx, ry) {
      var base = this.get(name);
      var t = base.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry === undefined ? rx : ry);
      return t;
    }
  };
})();
