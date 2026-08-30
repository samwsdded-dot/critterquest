# HUSH — a night in Ashgrove House

A 3D, choice-driven horror game that runs in the browser. You never steer a
character directly: you **click where to go and what to do**, and the game walks
you there and does it.

- Click a floor or a doorway → you walk there.
- Click a wardrobe, locker, tub or cupboard → you climb inside and hide.
- Click a drawer, shelf or crate → you search it, noisily.
- Click a door → you open it, or shut it behind you.

Something else is in the house. It hears far better than it sees.

## The night

You wake in a house you have been sitting for a fortnight, with the power out
and no memory of going to bed. The front door draws its bolt from the mains, so
it is dead too.

1. Find something to see by.
2. Find **three fuses**. They are hidden in a different set of containers every
   run.
3. Find the **cellar key** — also hidden differently every run.
4. Seat the fuses in the cellar board. The lights come up, and so does it.
5. Get to the front door.

Three endings: get out, bar yourself in the cellar until morning, or be found.

## Controls

| | |
|---|---|
| Left click | walk there / use that |
| Shift (hold) | sneak — quiet, slow |
| Space (hold) | run — very loud |
| Space / mouse (hold, while hidden) | hold your breath |
| F | torch on/off |
| Q / E | rotate the camera |
| 1–9 | pick a choice |
| Esc | pause, or close a note |

Touch works too: tap to act, press and hold to hold your breath.

## The systems worth knowing

**Noise.** Sneaking is nearly silent; walking carries about five metres; running
carries twelve, and the hallway runner carries it further still. Searching a
container makes noise the whole time you are doing it. So does a slammed door,
a struck piano, and a gasp you could not hold in.

**Doors.** The Thing cannot work a handle — it shoulders the wood instead, which
takes it a moment and makes a noise that tells you exactly where it is. Every
door you deliberately shut behind you is time you did not have.

**Light.** The torch is the only way to see detail, and it roughly doubles the
range at which the Thing can pick you out. Batteries run down. Some choices are
between seeing and being seen.

**Fear.** Rises in the dark, and much faster when it is near or looking at you.
At the top you gasp involuntarily, which is a very loud noise in a quiet house.
Fear also drains held breath faster.

**Hiding.** Inside a box you are invisible — unless it comes to check that box,
which it will if it was already onto you. Then you hold your breath while it
stands outside. Tight spots (under the bed, in the tub) drain breath faster.

**Lures.** The piano and the grandfather clock make a great deal of noise
somewhere you are not. Used deliberately, that is a tool.

## Sound

Audio runs in two layers, and the second one is optional.

The **synth layer** needs no files: footsteps are filtered noise bursts, the
heartbeat is a pitch-dropping sine, the drone is three detuned saws behind a
lowpass that opens as the tension rises.

The **sound pack** in `audio/` is a set of generated recordings — a looping
dread bed, four footstep surfaces, a door creak and a slam, two growls (near and
far), a stinger, a death sting, drawer rummaging, the power surge, and the piano
cluster. When a file has loaded it takes over for that one sound. Anything the
pack does not cover — the heartbeat, the held breath, the gasp, the clock chime,
the whispers — stays synthesised, because those are driven continuously by game
state rather than simply triggered.

Every file is independent and every one is optional. A missing file, a blocked
request, or a page opened over `file://` all fall back to the oscillators rather
than to silence — which is also what you hear for the first second of a run,
before the pack has finished decoding. **Sound effects therefore need the page to
be served over http**; `file://` gets the synth layer only.

Growls, doors and the piano are placed in stereo against the camera's current
heading, so a door going in on your left sounds like it is on your left, and
stays correct after you turn the camera with Q or E.

## Running it

It is a static site with no build step and no network calls:

```
python3 -m http.server 8000     # or any static file server
# then open http://localhost:8000/hush/
```

Opening `index.html` straight off the filesystem renders and plays fine, but
`file://` blocks the sound pack from loading, so you get the synth layer only —
use a server if you want the recordings. To publish (itch.io and similar), zip
the contents of this folder with `index.html` at the top level.

Requires WebGL and JavaScript. The first click is what starts the audio context,
because browsers require a gesture before audio may play.

## How it is built

Vanilla JavaScript, one global namespace (`Hush`), classic script tags in a
fixed load order — the same shape as the rest of this repository. The only
dependency is Three.js, vendored in `vendor/`.

Every texture is painted into a canvas at boot and every prop is assembled from
boxes, so the only binary assets in the project are the fourteen sound files in
`audio/` — and the game runs without those too (see **Sound** above).

```
index.html
css/style.css          all interface styling
vendor/three.min.js    Three.js r160 (MIT — see THREE-LICENSE.txt)
audio/                 14 generated sound files, all optional
js/
  config.js            every tunable number
  util.js              maths, seeded RNG, rectangles
  audio.js             the synth layer and the sample layer over it
  data/house.js        the floorplan: rooms, walls, doors, lamps, furniture
  data/story.js        notes, objectives, endings, whispers
  data/sounds.js       the sound pack manifest
  ui/ui.js             all DOM
  engine/textures.js   canvas-painted materials
  engine/nav.js        occupancy grid + A*, and exact sightline raycasts
  engine/build.js      the floorplan turned into geometry and hotspots
  engine/player.js     path following, animation, torch, hiding
  engine/monster.js    the Thing's state machine and senses
  engine/interact.js   picking, and where you stand to use something
  engine/game.js       rules, run state, camera, the frame update
  main.js              boot, input, loop
```

Two questions are answered separately and deliberately differently: *can I walk
there* (a coarse grid where furniture blocks you) and *can it see me* (exact ray
casts against walls, shut doors and tall furniture — a dining table does not
block a sightline, a bookcase does).

`window.__game` is exposed for poking at from the console.

## Tuning

Almost everything you would want to change is a number in `js/config.js`:
speeds, noise radii, sight range and field of view, the five aggression stages,
breath, fear rates, camera framing. The house itself is pure data in
`js/data/house.js` — rooms are rectangles, walls are segments, doors punch holes
through them, and a `hs` block on any piece of furniture is what makes it
clickable.
