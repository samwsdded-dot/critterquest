/* HUSH — the sound pack manifest.
 *
 * Names map to files under audio/. Every one of these is optional: if a file
 * fails to load, that sound falls back to the oscillator version in audio.js,
 * which is also what plays before the pack has finished decoding.
 *
 * The single-file build rewrites these paths into inline data URIs.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  window.Hush.sounds = {
    amb: "audio/amb.mp3",
    door_creak: "audio/door_creak.mp3",
    door_slam: "audio/door_slam.mp3",
    growl_far: "audio/growl_far.mp3",
    growl_near: "audio/growl_near.mp3",
    piano: "audio/piano.mp3",
    power: "audio/power.mp3",
    scream: "audio/scream.mp3",
    search: "audio/search.mp3",
    step_carpet: "audio/step_carpet.mp3",
    step_stone: "audio/step_stone.mp3",
    step_tile: "audio/step_tile.mp3",
    step_wood: "audio/step_wood.mp3",
    stinger: "audio/stinger.mp3"
  };
})();
