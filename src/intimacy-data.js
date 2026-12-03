// Data of the intimacy module (docs/DESIGN-clothing.md §5, milestone C10). Pure data.
"use strict";

// How openly the AI writes an intimate scene: an option of the owner, kept with the game. The adult gate does not depend on it.
const INTIMACY_TONES = {
  veiled: "Fade out at the point of intimacy: imply what happens, do not describe the act itself.",
  sensual: "Write the desire, the touch and the bodies with heat and sensory detail, but without an explicit description of the act.",
  explicit: "Write the act openly and in detail, in the register the story calls for.",
};
const INTIMACY_DEFAULT_TONE = "explicit";
const INTIMACY_SCENE_ACTIONS = ["begin", "end", "none"];
const INTIMACY_PARTNER_MAX = 40;
// Feelings about a zone, from the looks sheet (bodyShame 0..100): at or above `shy` the hero is self-conscious, at or below `easy` at ease.
const INTIMACY_FEELING = { shy: 45, easy: 12, modest: 70, free: 30 };
