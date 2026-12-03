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
  { id: "hunger", kind: "reservoir", min: 0, max: 100, baseDriftPerHour: 8, slowAbove: { from: 60, factor: 0.5 }, // hunger plateaus: the build-up halves towards 100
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
  { id: "desire", kind: "urge", min: 0, max: 100, baseDriftPerHour: 0,
    bands: needBands(["a faint stirring of desire", "thoughts drifting toward desire", "strong desire", "consumed by desire"]) },
  { id: "contactNeed", kind: "urge", min: 0, max: 100, baseDriftPerHour: 0,
    bands: needBands(["a wish for company", "missing contact with people", "aching for company", "painfully lonely"]) },
  { id: "solitudeNeed", kind: "urge", min: 0, max: 100, baseDriftPerHour: 0,
    bands: needBands(["a wish for some quiet", "needing time alone", "craving solitude", "unable to stand people any longer"]) },
  { id: "viceUrge", kind: "urge", min: 0, max: 100, baseDriftPerHour: 0,
    bands: needBands(["a faint itch for the habit", "an urge to indulge the habit", "a strong urge to indulge the habit", "an obsessive urge to indulge the habit"]) },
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
  calmJitter: 1, // the same in a calm start
  earlyRiserHours: 3, // starting up to this many hours before the hero's own wake-up hour counts as having just risen
};

// How the hero feels when the story opens. "calm" (the default) leaves every need below its first displayed band, with a
// neutral or slightly good mood; the other states are used only when the setup description says so. Each entry sets
// starting values: [min, max] drawn uniformly (a tracker not listed keeps its hour-based value). The mood is derived from the needs, so it follows.
const BODY_START_STATES = ["calm", "tired", "rushed", "hungry", "hungover"];
const BODY_START_PROFILES = {
  calm: { hunger: [0, 19], thirst: [0, 19], bladder: [0, 19], discomfort: [0, 4], boredom: [2, 8], stress: [4, 10], willpower: [85, 95] },
  tired: { sleepiness: [45, 62], stress: [10, 20], willpower: [60, 75] },
  rushed: { stress: [35, 48], willpower: [70, 85] },
  hungry: { hunger: [45, 62], thirst: [28, 40], willpower: [65, 80] },
  hungover: { sleepiness: [38, 55], thirst: [48, 65], discomfort: [24, 36], stress: [12, 22], willpower: [45, 60] },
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
const BODY_EAT_THIRST_FACTOR = 0.3; // eating also quenches thirst by this fraction of the hunger relief (meals come with drinks)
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
  sleep: { minutes: [180, 600], channels: ["body"], sleeping: true, minSleepMinutes: 180,
    rates: { hunger: 3, thirst: 2, bladder: 3, sleepiness: -8, boredom: -10, stress: -8, discomfort: -8, willpower: 10 } },
  nap: { minutes: [15, 90], channels: ["body"], sleeping: true, minSleepMinutes: 20,
    rates: { hunger: 3, thirst: 3, bladder: 4, sleepiness: -10, boredom: -5, stress: -5, discomfort: -5, willpower: 4 } },
  walk: { minutes: [5, 60], channels: ["body", "eyes"],
    rates: { hunger: 10, thirst: 12, sleepiness: 5, boredom: -4, stress: -3, discomfort: 6, willpower: 2 } },
  transit: { minutes: [10, 90], channels: ["body"],
    rates: { sleepiness: 3, boredom: 6, stress: 4, discomfort: 3, willpower: -2 } },
  desk_work: { minutes: [30, 240], channels: ["hands", "eyes", "attention"],
    rates: { hunger: 8, thirst: 8, sleepiness: 5.5, boredom: 6, stress: 6, discomfort: 4, willpower: -5 } },
  class_listen: { minutes: [30, 120], channels: ["eyes", "attention"],
    rates: { sleepiness: 6, boredom: 11, stress: 3, discomfort: 5, willpower: -5 } },
  study: { minutes: [30, 180], channels: ["hands", "eyes", "attention"],
    rates: { hunger: 8, thirst: 8, sleepiness: 6, boredom: 7, stress: 6, discomfort: 4, willpower: -6 } },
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

// Words the AI uses for an activity when it gives no id ("like": "walking", "shopping", "sell"): word -> activity id. The word is
// lowercased and its endings (ing, ed, s) are tolerated by Body.normalizeSegments.
const BODY_ACTIVITY_ALIASES = {
  walk: "walk", stroll: "walk", hike: "walk", wander: "walk", commute: "transit", travel: "transit", ride: "transit", drive: "transit", bus: "transit", train: "transit",
  shop: "shop", buy: "shop", sell: "shop", browse: "shop", errand: "shop", clean: "chores", wash: "chores", laundry: "chores", iron: "chores", tidy: "chores", repair: "chores", mend: "chores", fix: "chores",
  talk: "chat_light", chat: "chat_light", converse: "chat_light", argue: "chat_tense", quarrel: "chat_tense", run: "exercise_hard", jog: "exercise_hard", train_hard: "exercise_hard", workout: "exercise_hard",
  stretch: "exercise_light", yoga: "exercise_light", work: "desk_work", type: "desk_work", read: "study", learn: "study", watch: "screen_leisure", tv: "screen_leisure", game: "screen_leisure",
  eat: "eat_meal", dine: "eat_meal", lunch: "eat_meal", breakfast: "eat_meal", dinner: "eat_meal", snack: "eat_snack", wait: "idle", rest: "idle", sit: "idle", relax: "idle", sleep: "sleep", nap: "nap",
  bathe: "shower", wait_in_line: "idle", tattoo: "idle", piercing: "idle",
};

// The trackers moved by the integration in M2. `craving` and `mood` are derived in later milestones.
const BODY_INTEGRATED_TRACKERS = ["hunger", "thirst", "bladder", "sleepiness", "discomfort", "boredom", "stress", "willpower"];

// ---- Appetites and temperament (M3) ----

// Levels of an appetite in a character's temperament sheet, and how strongly they scale the build-up of the urge.
const BODY_APPETITE_LEVELS = ["none", "low", "normal", "marked", "obsessive"];
const BODY_APPETITE_STRENGTH = { none: 0, low: 0.5, normal: 1, marked: 1.6, obsessive: 2.5 };
const BODY_VICE_KINDS = ["tobacco", "alcohol", "gambling"];
const BODY_LOW_SELF_CONTROL = 0.95; // below this self-control, marked and obsessive levels are more likely
const BODY_LOW_SELF_CONTROL_BOOST = 1.5; // weight multiplier for marked and obsessive levels

// Resisting: while an urge is above `from` and the hero is awake, willpower drains by (urge - from) * rate per hour.
const BODY_RESIST = { from: 50, drainPerPointHour: 0.6, pressureFrom: 60, lowWillpower: 35, holdBackUrge: 40 };
const BODY_CUE_MAX = 50;
const BODY_GIVE_IN_FACTOR = 0.2; // an urge keeps this fraction of its value after the hero gives in

// Every appetite is an urge tracker. Rates are per hour (before strength).
//   rise        constant build-up (awake)          drivers: trackers pushing the build-up up: weight * clamp((value-from)/span, 0, 1.2)
//   amplifiers  weight * (tracker value / 100) added to a multiplier; `lowWillpower` adds weight * (1 - willpower/100)
//   suppress    penalties that cut the build-up (same shape as the sleep quality penalties)
//   sleepFactor build-up multiplier while sleeping   activityRates  absolute change per hour for some activities
//   decay       natural fade per hour                relievedByEffect  eat: urge relief = hunger relief * factor
//   table       probability of each level when a character is drawn (none missing = never)
const BODY_APPETITES = {
  craving: {
    label: "the urge to eat", guiltIfProne: true, rise: 0, decay: 4, sleepFactor: 0, cueHalfLifeHours: 1,
    drivers: [{ tracker: "hunger", from: 15, span: 60, weight: 12 }],
    amplifiers: { stress: 0.3, boredom: 0.3, sleepiness: 0.2, lowWillpower: 0.4 },
    suppress: [], activityRates: {}, relievedByEffect: { eat: 1.2 },
    table: { low: 0.15, normal: 0.6, marked: 0.2, obsessive: 0.05 },
  },
  desire: {
    label: "desire", guiltIfProne: true, rise: 1.5, decay: 0.5, sleepFactor: 0.3, cueHalfLifeHours: 1,
    drivers: [],
    amplifiers: { boredom: 0.2, lowWillpower: 0.3 },
    suppress: [
      { tracker: "sleepiness", from: 80, span: 20, weight: 0.6 },
      { tracker: "discomfort", from: 60, span: 40, weight: 0.5 },
      { tracker: "hunger", from: 80, span: 20, weight: 0.4 },
      { tracker: "stress", from: 70, span: 30, weight: 0.5 },
    ],
    activityRates: { exercise_hard: -3, exercise_light: -1 }, relievedByEffect: {},
    table: { none: 0.05, low: 0.25, normal: 0.45, marked: 0.2, obsessive: 0.05 },
  },
  contactNeed: {
    label: "the need for company", rise: 2.5, decay: 0.5, sleepFactor: 0.2, cueHalfLifeHours: 1,
    drivers: [],
    amplifiers: { stress: 0.2 },
    suppress: [],
    activityRates: { chat_light: -14, chat_tense: -4, shop: -3, class_listen: -1 }, relievedByEffect: {},
    table: { none: 0.02, low: 0.2, normal: 0.5, marked: 0.23, obsessive: 0.05 },
  },
  solitudeNeed: {
    label: "the need to be alone", rise: 1, decay: 0.5, sleepFactor: 0, cueHalfLifeHours: 1,
    drivers: [],
    amplifiers: { stress: 0.3 },
    suppress: [],
    activityRates: { chat_light: 5, chat_tense: 9, transit: 4, shop: 4, class_listen: 3, desk_work: 1.5, idle: -6, hobby: -4, screen_leisure: -4, sleep: -3, walk: -2 },
    relievedByEffect: {},
    table: { none: 0.02, low: 0.2, normal: 0.5, marked: 0.23, obsessive: 0.05 },
  },
  viceUrge: {
    label: "the urge to indulge the habit", guiltIfProne: true, rise: 3, decay: 0.5, sleepFactor: 0.2, cueHalfLifeHours: 1,
    drivers: [],
    amplifiers: { stress: 0.4, boredom: 0.4, lowWillpower: 0.4 },
    suppress: [],
    activityRates: {}, relievedByEffect: {},
    table: { none: 0.6, low: 0.1, normal: 0.15, marked: 0.12, obsessive: 0.03 },
  },
};
const BODY_APPETITE_IDS = Object.keys(BODY_APPETITES);

// Sleep cut-offs (M3): while sleeping, the segment is cut when one of these is reached.
const BODY_SLEEP_WAKE = { bladder: 80, hunger: 90, restedBelow: 5 };

// ---- Events and mood (M4) ----

const BODY_MAX_EVENTS = 3; // events accepted per turn
const BODY_MOOD_TURN_CAP = 30; // the positive (and the negative) mood change of one turn is capped at this
const BODY_TRACKER_TURN_CAP = 40; // no tracker moves by more than this in a turn because of events
const BODY_REPEAT_HOURS = 3; // the same event type again within this delay...
const BODY_REPEAT_FACTOR = 0.5; // ...counts for this fraction
const BODY_NEGATIVE_AMPLIFY = 1.3; // negative events when tired or stressed
const BODY_AMPLIFY_FROM = 70; // sleepiness (felt) or stress above this amplifies negative events

// Mood = baseline + sum of decaying event offsets - pressure of the unmet needs.
const BODY_MOOD = {
  baseline: 0, // slow morale: a later milestone
  needTrackers: ["hunger", "thirst", "bladder", "sleepiness", "discomfort", "boredom", "stress"],
  from: 50, // a need only weighs on mood above this value...
  weight: 0.4, // ...by this many mood points per point above
  cap: 50,
};

// Words the AI may use instead of a number for an intensity.
const BODY_INTENSITY_WORDS = { light: 1, low: 1, small: 1, slight: 1, medium: 2, moderate: 2, noticeable: 2, high: 3, strong: 3, big: 3, intense: 3 };

// Names the AI may use for an appetite (events with a target, e.g. a temptation).
const BODY_APPETITE_ALIASES = {
  craving: "craving", food: "craving", eat: "craving", eating: "craving",
  desire: "desire", sex: "desire", sexual: "desire",
  contactNeed: "contactNeed", contact: "contactNeed", company: "contactNeed",
  solitudeNeed: "solitudeNeed", solitude: "solitudeNeed", alone: "solitudeNeed",
  viceUrge: "viceUrge", vice: "viceUrge", habit: "viceUrge",
};

// Event catalogue. Arrays have one value per intensity (1, 2, 3).
//   mood         offset added to the mood, which then decays with `halfLifeHours`
//   effects      immediate change (points) of other trackers
//   cue          temporary bump of an appetite (the `appetite` of the event, or `defaultAppetite`)
//   relieve      fraction of an appetite's urge that goes away, by intensity (the same targeting as `cue`)
//   mask         the displayed band of these trackers is lowered by `dropBands` for `minutes` (0 = no mask at that intensity)
const BODY_EVENTS = {
  humiliation: { mood: [-6, -12, -20], halfLifeHours: 6, effects: { stress: [4, 8, 14], willpower: [-3, -6, -10] } },
  shame: { mood: [-5, -10, -16], halfLifeHours: 8, effects: { stress: [3, 6, 10] } },
  pride: { mood: [6, 12, 18], halfLifeHours: 10, effects: { willpower: [3, 6, 10] } },
  compliment: { mood: [5, 9, 14], halfLifeHours: 4, effects: {} },
  warm_contact: { mood: [6, 11, 16], halfLifeHours: 5, effects: { stress: [-3, -6, -10], contactNeed: [-6, -12, -20] } },
  laugh: { mood: [5, 8, 12], halfLifeHours: 3, effects: { boredom: [-5, -10, -18] } },
  conflict: { mood: [-6, -12, -20], halfLifeHours: 6, effects: { stress: [5, 10, 16] } },
  rejection: { mood: [-8, -14, -24], halfLifeHours: 12, effects: { stress: [4, 8, 14] } },
  small_success: { mood: [4, 8, 12], halfLifeHours: 4, effects: {} },
  setback: { mood: [-5, -10, -16], halfLifeHours: 5, effects: { stress: [3, 6, 10] } },
  relief: { mood: [5, 9, 14], halfLifeHours: 3, effects: { stress: [-8, -14, -22] } },
  treat: { mood: [4, 8, 12], halfLifeHours: 2, effects: { discomfort: [-3, -6, -9] } },
  scare: { mood: [-4, -8, -14], halfLifeHours: 1, effects: { stress: [8, 16, 28] },
    mask: { trackers: ["sleepiness", "hunger"], dropBands: 2, minutes: [0, 15, 30] } },
  worry: { mood: [-3, -7, -12], halfLifeHours: 4, effects: { stress: [3, 6, 10] } },
  pressure: { mood: [-2, -5, -9], halfLifeHours: 3, effects: { stress: [3, 6, 10], willpower: [-2, -4, -8] } },
  pain_sharp: { mood: [-3, -7, -12], halfLifeHours: 2, effects: { discomfort: [10, 20, 35] } },
  unpleasant_sensation: { mood: [-2, -5, -8], halfLifeHours: 1.5, effects: { discomfort: [4, 8, 14] } },
  pleasant_sensation: { mood: [3, 6, 9], halfLifeHours: 1.5, effects: { discomfort: [-4, -8, -14] } },
  temptation: { mood: null, effects: {}, cue: [10, 20, 35], defaultAppetite: "craving" },
  exhaustion_spike: { mood: [-2, -5, -9], halfLifeHours: 2, effects: { sleepiness: [8, 16, 28] } },
  // The hero gives in to an urge (a cigarette, a drink, sex...): the urge falls by this fraction of its value, the hero feels
  // a pleasure, and a guilt-prone hero regrets it a little (see Body.giveIn). Targets `appetite` (default: the habit).
  indulgence: { mood: [3, 6, 9], halfLifeHours: 2, effects: {}, relieve: [0.4, 0.7, 0.9], defaultAppetite: "viceUrge" },
};
const BODY_EVENT_IDS = Object.keys(BODY_EVENTS);
