/* HUSH — tunable constants.
 *
 * Everything a designer might want to tweak lives here. Nothing in this file
 * touches the DOM or THREE; it is loaded first and read by every other module.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  window.Hush.config = {
    // --- World geometry (metres) ------------------------------------------
    WALL_H: 3.2,
    WALL_T: 0.3,
    DOOR_H: 2.3,
    CELL: 0.4, // navigation grid resolution
    PLAYER_R: 0.42, // used to inset walkable space away from walls

    // --- Player ------------------------------------------------------------
    WALK_SPEED: 2.3,
    SNEAK_SPEED: 1.15,
    RUN_SPEED: 4.6,
    TURN_SPEED: 9.0,
    ARRIVE_EPS: 0.18,

    // Noise radius (metres) produced by each activity.
    NOISE_SNEAK: 1.6,
    NOISE_WALK: 5.0,
    NOISE_RUN: 12.0,
    NOISE_DOOR: 7.0,
    NOISE_SEARCH: 4.5,
    NOISE_GASP: 13.0,
    NOISE_SLAM: 18.0,

    // --- Flashlight --------------------------------------------------------
    BATTERY_DRAIN: 0.9, // percent per second while on
    BATTERY_PICKUP: 45, // percent restored per battery
    TORCH_RANGE: 15,
    TORCH_ANGLE: 0.42, // radians, half-cone

    // --- Fear --------------------------------------------------------------
    FEAR_DARK: 2.4, // per second, standing in darkness with no torch
    FEAR_SEEN: 26, // per second while the Thing has line of sight
    FEAR_NEAR: 14, // per second within PANIC_DIST
    FEAR_CALM: -7, // per second when safe and lit
    FEAR_HIDDEN_CALM: -4,
    PANIC_DIST: 9,
    GASP_THRESHOLD: 100, // fear at which the player involuntarily gasps

    // --- Breath (hiding) ---------------------------------------------------
    BREATH_MAX: 7.5, // seconds of held breath at zero fear
    BREATH_RECOVER: 2.2, // per second when breathing normally
    BREATH_FEAR_PENALTY: 0.55, // extra drain multiplier at max fear

    // --- The Thing ---------------------------------------------------------
    MON_PATROL_SPEED: 1.25,
    MON_INVESTIGATE_SPEED: 2.15,
    MON_HUNT_SPEED: 3.55,
    MON_SIGHT: 17,
    MON_FOV: 1.15, // radians, half-angle
    MON_PROXIMITY: 3.4, // senses you inside this radius regardless of facing
    MON_TORCH_BONUS: 1.7, // sight multiplier when your beam is on it
    MON_CATCH_DIST: 1.15,
    MON_SEARCH_TIME: 9,
    MON_INSPECT_TIME: 7.5, // how long it lingers at a hiding spot
    MON_LOSE_TIME: 2.4, // grace period after losing sight

    // Aggression ramps up as the player completes objectives.
    AGGRESSION: [
      { sight: 13, speed: 0.82, patrol: 0.75 }, // stage 0 — before it wakes properly
      { sight: 15, speed: 0.92, patrol: 0.9 },
      { sight: 17, speed: 1.0, patrol: 1.0 },
      { sight: 19, speed: 1.12, patrol: 1.15 },
      { sight: 23, speed: 1.28, patrol: 1.35 } // stage 4 — power restored, full hunt
    ],

    // --- Progression -------------------------------------------------------
    FUSES_NEEDED: 3,
    SEARCH_TIME: 1.9, // seconds to rummage through a container

    // --- Camera ------------------------------------------------------------
    CAM_HEIGHT: 9.6,
    CAM_DIST: 7.8,
    CAM_LERP: 3.2,
    CAM_SHAKE: 0.35,

    // --- Misc --------------------------------------------------------------
    SAVE_KEY: "hush.settings.v1"
  };
})();
