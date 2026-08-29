/* HUSH — procedural audio.
 *
 * There are no sound files. Everything is synthesised from oscillators and one
 * shared noise buffer: footsteps are filtered noise bursts, the heartbeat is a
 * pitch-dropping sine, the drone is three detuned saws behind a lowpass that
 * opens as the tension rises.
 *
 * The context is created lazily on the first click, because browsers require a
 * user gesture before audio may start.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var ctx = null;
  var master = null;
  var noiseBuf = null;
  var ready = false;
  var enabled = true;
  var volume = 0.8;

  // Continuous voices.
  var drone = null;
  var breathNode = null;

  var heartTimer = 0;
  var heartRate = 1.4; // seconds between beats
  var tension = 0;

  function now() {
    return ctx ? ctx.currentTime : 0;
  }

  function makeNoise() {
    var len = Math.floor(ctx.sampleRate * 2);
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function init() {
    if (ready) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch (e) {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = enabled ? volume : 0;
    master.connect(ctx.destination);
    noiseBuf = makeNoise();
    buildDrone();
    ready = true;
    return true;
  }

  function resume() {
    if (ctx && ctx.state === "suspended") ctx.resume();
  }

  // --------------------------------------------------------------------------
  // Voice helpers
  // --------------------------------------------------------------------------
  function noiseBurst(opts) {
    if (!ready) return;
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    src.playbackRate.value = opts.rate || 1;

    var filt = ctx.createBiquadFilter();
    filt.type = opts.filterType || "bandpass";
    filt.frequency.value = opts.freq || 900;
    filt.Q.value = opts.q === undefined ? 1.2 : opts.q;

    var g = ctx.createGain();
    var t = now();
    var atk = opts.attack || 0.004;
    var dur = opts.dur || 0.12;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain || 0.2), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + atk + dur);

    if (opts.sweep) {
      filt.frequency.setValueAtTime(opts.freq, t);
      filt.frequency.exponentialRampToValueAtTime(Math.max(40, opts.sweep), t + atk + dur);
    }

    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + atk + dur + 0.05);
  }

  function tone(opts) {
    if (!ready) return;
    var osc = ctx.createOscillator();
    osc.type = opts.type || "sine";
    var t = now();
    osc.frequency.setValueAtTime(opts.freq, t);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + (opts.dur || 0.3));

    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain || 0.15), t + (opts.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, t + (opts.dur || 0.3));

    var dest = master;
    if (opts.filter) {
      var f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = opts.filter;
      f.connect(master);
      dest = f;
    }
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + (opts.dur || 0.3) + 0.05);
  }

  // --------------------------------------------------------------------------
  // The bed: a low drone that opens up as the night gets worse
  // --------------------------------------------------------------------------
  function buildDrone() {
    var g = ctx.createGain();
    g.gain.value = 0.0;
    var filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.value = 180;
    filt.Q.value = 0.7;
    filt.connect(g);
    g.connect(master);

    var oscs = [];
    [36.7, 55.0, 73.4].forEach(function (f, i) {
      var o = ctx.createOscillator();
      o.type = i === 2 ? "triangle" : "sawtooth";
      o.frequency.value = f;
      o.detune.value = (i - 1) * 9;
      var og = ctx.createGain();
      og.gain.value = i === 2 ? 0.18 : 0.4;
      o.connect(og);
      og.connect(filt);
      o.start();
      oscs.push(o);
    });

    // Slow wobble so the pad never sits still.
    var lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    var lfoGain = ctx.createGain();
    lfoGain.gain.value = 26;
    lfo.connect(lfoGain);
    lfoGain.connect(filt.frequency);
    lfo.start();

    drone = { gain: g, filter: filt, oscs: oscs };
  }

  // --------------------------------------------------------------------------
  // Public sounds
  // --------------------------------------------------------------------------
  var api = {
    init: function () {
      var ok = init();
      resume();
      return ok;
    },

    setEnabled: function (v) {
      enabled = v;
      if (master) master.gain.setTargetAtTime(enabled ? volume : 0, now(), 0.05);
    },

    setVolume: function (v) {
      volume = v;
      if (master && enabled) master.gain.setTargetAtTime(volume, now(), 0.05);
    },

    isEnabled: function () {
      return enabled;
    },

    // `tension` 0..1 drives the drone and the heartbeat rate.
    setTension: function (t) {
      tension = t;
      if (!ready) return;
      drone.gain.gain.setTargetAtTime(0.05 + t * 0.16, now(), 0.6);
      drone.filter.frequency.setTargetAtTime(140 + t * 620, now(), 0.8);
      heartRate = 1.5 - t * 0.95;
    },

    // Called every frame; schedules the heartbeat without a timer.
    update: function (dt, beating) {
      if (!ready || !beating) return;
      heartTimer -= dt;
      if (heartTimer <= 0) {
        heartTimer = heartRate;
        var vol = 0.05 + tension * 0.3;
        tone({ type: "sine", freq: 78, to: 42, gain: vol, dur: 0.16, attack: 0.008 });
        window.setTimeout(function () {
          tone({ type: "sine", freq: 66, to: 36, gain: vol * 0.62, dur: 0.15, attack: 0.008 });
        }, 175);
      }
    },

    footstep: function (surface, effort) {
      var freqs = { wood: 480, tile: 1500, carpet: 300, runner: 320, stone: 900 };
      var f = freqs[surface] || 600;
      noiseBurst({
        freq: f * (0.85 + Math.random() * 0.3),
        sweep: f * 0.35,
        q: 1.0,
        gain: 0.035 + effort * 0.075,
        dur: 0.06 + effort * 0.05,
        rate: 0.9 + Math.random() * 0.25
      });
      if (effort > 0.7) tone({ type: "sine", freq: 92, to: 55, gain: 0.05, dur: 0.1 });
    },

    door: function (kind) {
      if (kind === "slam") {
        noiseBurst({ freq: 260, sweep: 70, q: 0.7, gain: 0.4, dur: 0.28, filterType: "lowpass" });
        tone({ type: "sine", freq: 120, to: 40, gain: 0.28, dur: 0.4 });
      } else if (kind === "locked") {
        noiseBurst({ freq: 2200, sweep: 1400, q: 5, gain: 0.13, dur: 0.06 });
        tone({ type: "square", freq: 210, to: 180, gain: 0.05, dur: 0.09, filter: 900 });
      } else {
        // A long dry creak: a bandpass slowly walking up.
        noiseBurst({ freq: 420, sweep: 1250, q: 9, gain: 0.09, dur: 0.7, attack: 0.12 });
      }
    },

    search: function () {
      noiseBurst({ freq: 1700, sweep: 700, q: 2.2, gain: 0.075, dur: 0.19, rate: 1.4 });
    },

    pickup: function () {
      tone({ type: "triangle", freq: 660, to: 990, gain: 0.1, dur: 0.16 });
      tone({ type: "sine", freq: 1320, gain: 0.045, dur: 0.24 });
    },

    fuse: function () {
      noiseBurst({ freq: 900, sweep: 200, q: 1.5, gain: 0.16, dur: 0.14 });
      tone({ type: "square", freq: 150, to: 90, gain: 0.07, dur: 0.2, filter: 700 });
    },

    power: function () {
      noiseBurst({ freq: 60, sweep: 4200, q: 0.4, gain: 0.3, dur: 1.4, attack: 0.3, filterType: "lowpass" });
      tone({ type: "sawtooth", freq: 49, to: 98, gain: 0.16, dur: 1.8, filter: 500 });
      window.setTimeout(function () {
        tone({ type: "sine", freq: 100, gain: 0.06, dur: 2.4 });
      }, 500);
    },

    stinger: function () {
      [233, 247, 370].forEach(function (f, i) {
        tone({ type: "sawtooth", freq: f, to: f * 0.55, gain: 0.13 - i * 0.02, dur: 1.1, filter: 1800, attack: 0.006 });
      });
      noiseBurst({ freq: 3000, sweep: 300, q: 0.6, gain: 0.16, dur: 0.5 });
    },

    // Proximity growl. `near` is 0..1.
    growl: function (near) {
      if (!ready || near <= 0.02) return;
      noiseBurst({
        freq: 110 + near * 60,
        sweep: 70,
        q: 3.5,
        gain: 0.05 + near * 0.22,
        dur: 0.6 + near * 0.5,
        attack: 0.15,
        rate: 0.35
      });
      tone({ type: "sawtooth", freq: 41 + near * 12, to: 32, gain: 0.06 + near * 0.13, dur: 0.9, filter: 260 });
    },

    scream: function () {
      [520, 660, 780, 990].forEach(function (f, i) {
        tone({ type: "sawtooth", freq: f, to: f * 0.4, gain: 0.11 - i * 0.015, dur: 1.6, filter: 3000, attack: 0.02 });
      });
      noiseBurst({ freq: 1800, sweep: 120, q: 0.8, gain: 0.25, dur: 1.3 });
    },

    gasp: function () {
      noiseBurst({ freq: 700, sweep: 2400, q: 1.6, gain: 0.17, dur: 0.34, attack: 0.03 });
    },

    // Held breath: a tight filtered hiss that gets more strained over time.
    breathStart: function () {
      if (!ready || breathNode) return;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      var f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 620;
      f.Q.value = 3;
      var g = ctx.createGain();
      g.gain.value = 0.0001;
      g.gain.setTargetAtTime(0.05, now(), 0.2);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start();
      breathNode = { src: src, gain: g, filter: f };
    },

    breathStrain: function (t) {
      if (!breathNode) return;
      breathNode.filter.frequency.setTargetAtTime(500 + t * 900, now(), 0.2);
      breathNode.gain.gain.setTargetAtTime(0.03 + t * 0.09, now(), 0.2);
    },

    breathStop: function () {
      if (!breathNode) return;
      var b = breathNode;
      breathNode = null;
      b.gain.gain.setTargetAtTime(0.0001, now(), 0.12);
      window.setTimeout(function () {
        try {
          b.src.stop();
        } catch (e) {
          /* already stopped */
        }
      }, 500);
    },

    piano: function () {
      // A dissonant cluster, struck hard. Deliberately unpleasant.
      [138.6, 146.8, 207.7, 233.1].forEach(function (f, i) {
        window.setTimeout(function () {
          tone({ type: "triangle", freq: f, gain: 0.15, dur: 2.6, attack: 0.004, filter: 2600 });
          tone({ type: "sine", freq: f * 2, gain: 0.05, dur: 1.8 });
        }, i * 45);
      });
    },

    clock: function () {
      tone({ type: "sine", freq: 262, to: 240, gain: 0.14, dur: 2.2, attack: 0.004 });
      tone({ type: "triangle", freq: 523, gain: 0.05, dur: 1.6 });
    },

    ui: function (kind) {
      if (kind === "over") tone({ type: "sine", freq: 420, gain: 0.03, dur: 0.06 });
      else tone({ type: "triangle", freq: 300, to: 420, gain: 0.06, dur: 0.11 });
    },

    whisper: function () {
      noiseBurst({ freq: 1500, sweep: 2600, q: 6, gain: 0.05, dur: 1.1, attack: 0.3, rate: 0.6 });
    }
  };

  window.Hush.audio = api;
})();
