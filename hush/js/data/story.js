/* HUSH — written content.
 *
 * Notes the player can read, the objective ladder, the lines the game whispers
 * at you, and the endings. Kept apart from logic so the writing can be edited
 * without touching the engine.
 */
(function () {
  "use strict";

  window.Hush = window.Hush || {};

  var notes = {
    n_intro: {
      title: "Folded note, in your own handwriting",
      body:
        "You agreed to sit the house for a fortnight. Empty rooms, a wage, nothing to it.\n\n" +
        "Six nights in you started writing yourself instructions before sleeping, because you " +
        "kept waking with no idea how you had got to bed.\n\n" +
        "Tonight's says only: THE POWER GOES AT ELEVEN. DO NOT BE IN THE HALL WHEN IT DOES."
    },
    n_study: {
      title: "Page torn from the house ledger",
      body:
        "…and the board was rewired in the spring, on the owner's instruction, so that the front " +
        "door draws its bolt from the mains.\n\n" +
        "I raised the obvious objection. He said that was the point. A house should not be easy " +
        "to walk out of at night.\n\n" +
        "Three fuses. Cellar board. Nobody else is to hold the cellar key."
    },
    n_library: {
      title: "Diary page, water-stained",
      body:
        "It hears better than it sees. I have stood a yard from it with my hand over my mouth and " +
        "it looked through me like weather.\n\n" +
        "It cannot work a handle. It puts its shoulder to the wood instead, and that takes it a " +
        "moment, and the moment is loud. SHUT THE DOORS BEHIND YOU. Every one you close is a second " +
        "you did not have.\n\n" +
        "And do not run in the long hall. That floor is loud, and it knows the sound."
    },
    n_stairs: {
      title: "Notice, nailed to the boards",
      body:
        "STAIRCASE UNSAFE — DO NOT ASCEND.\n\n" +
        "Underneath, in a different hand, pressed hard enough to tear:\n\n" +
        "it isn't the stairs that are unsafe"
    },
    n_dining: {
      title: "Dinner invitation, never sent",
      body:
        "Places laid for six. The card in the middle of the table has six names on it.\n\n" +
        "Five have been scratched out so hard the pen went through the paper.\n\n" +
        "The sixth is yours."
    },
    n_cellar: {
      title: "Maintenance log",
      body:
        "Board takes three fuses, seated left to right. Power restores to the whole house at once — " +
        "lamps, bolts, everything.\n\n" +
        "Warning from the last man who did it: the lights come up and it stops pretending. " +
        "Whatever you plan to do after, be already doing it.\n\n" +
        "The cellar door can be barred from the inside. It has been, before. He was still in here in the spring."
    }
  };

  // Flavour text for searching containers that hold nothing.
  var emptySearch = [
    "Dust, and a dead moth.",
    "Nothing. Something has been through here already.",
    "Old receipts. A key that fits nothing.",
    "Empty. The wood is damp all the way through.",
    "A photograph, face down. You leave it that way.",
    "Buttons, string, a child's tooth."
  ];

  // Ambient lines that surface as the night wears on.
  var whispers = [
    "The house settles somewhere above you. There is no above you.",
    "You can hear your own pulse in your teeth.",
    "Something drags, two rooms away, and stops when you stop.",
    "The air here is colder than the air behind you.",
    "You have the strong sense of having done this already.",
    "A door you did not open is open."
  ];

  var objectives = {
    torch: "Find something to see by.",
    fuses: "Find three fuses. The house has swallowed them.",
    key: "The cellar is locked. Find the key.",
    cellar: "Get down to the cellar.",
    board: "Seat the three fuses in the board.",
    escape: "The bolt is live. Get to the front door.",
    done: ""
  };

  var endings = {
    escape: {
      title: "OUT",
      tone: "good",
      body:
        "The bolt goes back with a sound like a swallowed word and the door gives, and the cold " +
        "outside is an ordinary cold.\n\n" +
        "You do not look behind you. Halfway down the drive the windows of Ashgrove House come " +
        "on, all of them, one floor at a time — including the floor above, the one with no stairs.\n\n" +
        "You keep walking."
    },
    bar: {
      title: "ENDURE",
      tone: "grey",
      body:
        "You drop the bar across the cellar door and sit with your back against the boiler while " +
        "the house works at the wood.\n\n" +
        "It takes hours. Then it takes no time at all, because it is morning, and the sound has " +
        "stopped, and grey light is coming down the coal chute.\n\n" +
        "You survived the night. The bar is still down. You find you cannot make yourself lift it."
    },
    caught: {
      title: "FOUND",
      tone: "bad",
      body:
        "It does not hurry, at the end. That is the worst of it.\n\n" +
        "You are still trying to be quiet when it reaches you — as though quiet were ever the point, " +
        "as though the house had not simply been waiting for you to be finished looking.\n\n" +
        "The lamp in the hall goes on behind it. Somebody has restored the power."
    },
    breath: {
      title: "HEARD",
      tone: "bad",
      body:
        "Your chest gives out and the breath goes out of you in one long ragged pull.\n\n" +
        "The sound is very small. It is quite loud enough.\n\n" +
        "The door of your hiding place does not open quickly. It opens the way a mouth opens."
    }
  };

  window.Hush.story = {
    notes: notes,
    emptySearch: emptySearch,
    whispers: whispers,
    objectives: objectives,
    endings: endings
  };
})();
