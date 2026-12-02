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

// ---- Time integration (M2) ----

const BODY_SUBSTEP_MINUTES = 15; // a segment is integrated in sub-steps of at most this length
const BODY_VARIANCE = 0.15; // each segment draws a multiplier in [1 - V, 1 + V] applied to its rates
const BODY_SECONDARY_WEIGHT = 0.5; // weight of a compatible secondary activity ("with"), relative to the base drift
const BODY_MAX_SEGMENT_MINUTES = 7 * 24 * 60;
const BODY_MAX_SEGMENTS = 4;
const BODY_MAX_SECONDARY = 2;

// Instant effects spread over the segment (eating, drinking). Amounts are in points of the tracker.
const BODY_PORTIONS = {
  eat: { small: 20, medium: 45, large: 70 }, // hunger relief
  drink: { small: 15, medium: 35, large: 60 }, // thirst relief
};
const BODY_DEFAULT_PORTION = "medium";
const BODY_DRINK_BLADDER_FACTOR = 0.25; // drinking raises the bladder by this fraction of the thirst relief

// Felt sleepiness = homeostatic value (the stored tracker) + circadian offset, which only depends on the clock.
// offset(h) = a1 * cos(2*pi*(h - (peak1 + shift)) / 24) + a2 * cos(2*pi*(h - (peak2 + shift)) / 12), `shift` = chronotype.
// Shape: highest around 03:00, a small bump around 14:00, lowest around 09:00 and 18:00.
const BODY_CIRCADIAN = { a1: 14, peak1: 3.5, a2: 10, peak2: 14 };

// Sleep quality (1 = perfect): discomforts above their threshold reduce how much sleep recovers.
const BODY_SLEEP_QUALITY = {
  min: 0.3,
  penalties: [
    { tracker: "bladder", from: 60, span: 40, weight: 0.4 },
    { tracker: "stress", from: 60, span: 40, weight: 0.3 },
    { tracker: "discomfort", from: 60, span: 40, weight: 0.3 },
    { tracker: "hunger", from: 70, span: 30, weight: 0.2 },
  ],
};

// Activity catalogue. `rates` are ABSOLUTE changes per hour while doing the activity; a tracker that is not listed
// uses its base drift (BODY_TRACKERS). `channels` say what the activity occupies: two activities can be done together
// only if their channels do not overlap. `minutes` is the typical duration range (guidance for the AI; the app does not
// enforce it). `sleeping` activities recover sleepiness according to the sleep quality. `effect` is an instant effect
// spread over the segment: eat / drink (amount by portion) or toilet (bladder goes to 0).
const BODY_ACTIVITIES = {
  idle: { minutes: [5, 60], channels: ["body"], rates: { boredom: 8, stress: -3, discomfort: -3 } },
  sleep: { minutes: [180, 600], channels: ["body"], sleeping: true,
    rates: { hunger: 3, thirst: 3, bladder: 3, sleepiness: -12, boredom: -10, stress: -8, discomfort: -8, willpower: 10 } },
  nap: { minutes: [15, 90], channels: ["body"], sleeping: true,
    rates: { hunger: 3, thirst: 3, bladder: 4, sleepiness: -8, boredom: -5, stress: -5, discomfort: -5, willpower: 4 } },
  walk: { minutes: [5, 60], channels: ["body", "eyes"],
    rates: { hunger: 10, thirst: 12, sleepiness: 5, boredom: -4, stress: -3, discomfort: 6, willpower: 2 } },
  transit: { minutes: [10, 90], channels: ["body"],
    rates: { sleepiness: 3, boredom: 6, stress: 4, discomfort: 3, willpower: -2 } },
  desk_work: { minutes: [30, 240], channels: ["hands", "eyes", "attention"],
    rates: { hunger: 8, thirst: 8, sleepiness: 6, boredom: 6, stress: 6, discomfort: 4, willpower: -5 } },
  class_listen: { minutes: [30, 120], channels: ["eyes", "attention"],
    rates: { sleepiness: 7, boredom: 14, stress: 3, discomfort: 5, willpower: -5 } },
  study: { minutes: [30, 180], channels: ["hands", "eyes", "attention"],
    rates: { hunger: 8, thirst: 8, sleepiness: 7, boredom: 8, stress: 6, discomfort: 4, willpower: -6 } },
  chores: { minutes: [10, 90], channels: ["hands", "body"],
    rates: { hunger: 11, thirst: 10, sleepiness: 5, boredom: 5, stress: 2, discomfort: 6, willpower: -3 } },
  cook: { minutes: [15, 90], channels: ["hands", "eyes", "attention"],
    rates: { sleepiness: 4, boredom: -2, stress: 1, discomfort: 4, willpower: -2 } },
  eat_meal: { minutes: [10, 45], channels: ["hands", "mouth"], effect: "eat",
    rates: { hunger: 0, sleepiness: -2, boredom: -8, stress: -6, discomfort: -3, willpower: 3 } },
  eat_snack: { minutes: [2, 15], channels: ["hands", "mouth"], effect: "eat",
    rates: { hunger: 0, boredom: -4, stress: -2, willpower: 1 } },
  drink: { minutes: [1, 5], channels: ["hands", "mouth"], effect: "drink", rates: { thirst: 0 } },
  toilet: { minutes: [3, 15], channels: ["body"], effect: "toilet", rates: { bladder: 0, stress: -3, discomfort: -5 } },
  shower: { minutes: [8, 30], channels: ["body"],
    rates: { sleepiness: -3, boredom: -4, stress: -8, discomfort: -10, willpower: 2 } },
  dress: { minutes: [2, 20], channels: ["hands", "body"], rates: { stress: 1 } },
  undress: { minutes: [2, 20], channels: ["hands", "body"], rates: { stress: 1 } },
  shop: { minutes: [15, 90], channels: ["body", "eyes"],
    rates: { hunger: 9, thirst: 9, sleepiness: 4, boredom: -3, stress: 4, discomfort: 6, willpower: -3 } },
  chat_light: { minutes: [5, 120], channels: ["attention", "voice"], rates: { boredom: -10, stress: -5, willpower: 1 } },
  chat_tense: { minutes: [5, 60], channels: ["attention", "voice"],
    rates: { thirst: 6, sleepiness: 5, stress: 14, discomfort: 2, willpower: -8 } },
  exercise_light: { minutes: [15, 60], channels: ["body"],
    rates: { hunger: 14, thirst: 16, sleepiness: 4, boredom: -6, stress: -8, discomfort: 10, willpower: -2 } },
  exercise_hard: { minutes: [15, 90], channels: ["body", "attention"],
    rates: { hunger: 20, thirst: 30, sleepiness: 10, boredom: -4, stress: -10, discomfort: 22, willpower: -8 } },
  screen_leisure: { minutes: [15, 240], channels: ["eyes", "attention"],
    rates: { sleepiness: 5, boredom: -3, stress: -2, discomfort: 3, willpower: -2 } },
  hobby: { minutes: [30, 240], channels: ["hands", "attention"],
    rates: { sleepiness: 4, boredom: -12, stress: -6, discomfort: 3, willpower: 2 } },
};
const BODY_ACTIVITY_IDS = Object.keys(BODY_ACTIVITIES);

// The trackers moved by the integration in M2. `craving` and `mood` are derived in later milestones.
const BODY_INTEGRATED_TRACKERS = ["hunger", "thirst", "bladder", "sleepiness", "discomfort", "boredom", "stress", "willpower"];
