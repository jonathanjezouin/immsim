// Pure data for the body / mood module: trackers, signifier bands and phrases, hero traits.
// All the tuning lives here (see docs/DESIGN-v1-body-mood.md). Numbers are placeholders to adjust with the debug mode.
//
// Conventions:
// - Internal values are numbers, never shown to the player (except in debug mode).
// - A tracker has a *scale value* x: the value itself, or `max - value` for reserves (`inverse: true`), so that a
//   higher x always means "more noticeable". Bands are lower edges on x. The first band is always the lowest.
// - A band with `label: null` is neutral: nothing is displayed or sent to the AI.

const BODY_HYSTERESIS = 5; // points below a band's lower edge needed to leave that band downwards (avoids flicker)

// Generic five-band table for needs (0 = fine, 100 = critical); the first band is neutral.
function needBands(labels) {
  return [{ from: 0, label: null }, ...labels.map((label, i) => ({ from: 20 * (i + 1), label }))];
}

const BODY_TRACKERS = [
  { id: "hunger", kind: "reservoir", min: 0, max: 100, baseDriftPerHour: 8,
    bands: needBands(["a faint emptiness in the stomach", "hungry", "a hunger that occupies the mind", "gnawing hunger"]) },
  { id: "thirst", kind: "reservoir", min: 0, max: 100, baseDriftPerHour: 10,
    bands: needBands(["a dry mouth", "thirsty", "very thirsty, lips dry", "parched"]) },
  { id: "bladder", kind: "reservoir", min: 0, max: 100, baseDriftPerHour: 7,
    bands: needBands(["a slight urge to use the toilet", "needs the toilet", "bladder uncomfortably full", "desperate for the toilet"]) },
  { id: "sleepiness", kind: "rhythm", min: 0, max: 100, baseDriftPerHour: 4.5, // homeostatic part; the circadian part comes with M2
    bands: needBands(["a bit tired", "heavy eyelids", "struggling to stay awake", "about to collapse from exhaustion"]) },
  { id: "discomfort", kind: "accumulator", min: 0, max: 100, baseDriftPerHour: 0,
    bands: needBands(["slightly uncomfortable", "uncomfortable and aching", "in real discomfort", "hurting badly"]) },
  { id: "boredom", kind: "accumulator", min: 0, max: 100, baseDriftPerHour: 0,
    bands: needBands(["a little bored", "bored", "restless with boredom", "unbearably bored"]) },
  { id: "stress", kind: "accumulator", min: 0, max: 100, baseDriftPerHour: 0,
    bands: needBands(["a bit tense", "stressed", "very tense, on edge", "overwhelmed"]) },
  { id: "craving", kind: "urge", min: 0, max: 100, baseDriftPerHour: 0,
    bands: needBands(["a small urge to eat", "an urge to eat", "a strong urge to eat", "an obsessive urge to eat"]) },
  // A reserve: 100 = full. Displayed when it gets low (inverse scale).
  { id: "willpower", kind: "reserve", min: 0, max: 100, baseDriftPerHour: 6, inverse: true,
    bands: needBands(["a little worn down", "running low on willpower", "willpower nearly gone", "no willpower left"]) },
  // Signed, with a neutral zone around 0 and bands in both directions.
  { id: "mood", kind: "signed", min: -100, max: 100, baseDriftPerHour: 0,
    bands: [
      { from: -100, label: "miserable" },
      { from: -60, label: "in a low mood" },
      { from: -30, label: "a bit flat" },
      { from: -10, label: null },
      { from: 20, label: "in a good mood" },
      { from: 50, label: "elated" },
    ] },
];

const BODY_TRACKER_IDS = BODY_TRACKERS.map((t) => t.id);
const BODY_TRACKER_BY_ID = Object.fromEntries(BODY_TRACKERS.map((t) => [t.id, t]));

// Per-hero traits drawn once at the start of a game (see Body.init). Multipliers are uniform in [1 - spread, 1 + spread].
const BODY_HERO_SPREAD = 0.2;
const BODY_HERO_MULTIPLIERS = ["metabolism", "bladder", "sensitivity", "reactivity", "selfControl"];
const BODY_CHRONOTYPE_MAX_SHIFT_HOURS = 2; // shifts the circadian peak and the usual wake-up time
const BODY_GUILT_PRONE_CHANCE = 0.3; // giving in to a craving costs mood for these heroes

// Used to start the first turn from the clock: a story begins at a plausible moment, not in a crisis.
const BODY_START = {
  mealHours: [7.5, 12.5, 19.5], // usual meal times (hours, decimal)
  maxHoursSinceMeal: 6,
  usualWakeHour: 7,
  maxHoursAwake: 16,
  jitter: 3, // random +/- points added to each starting value
};
