// Pure data of the appearance module (docs/DESIGN-clothing.md §3, milestone C4): contexts and what they expect, how
// revealing zones are, the looks of a person (dimensions, features, labels), grooming, observers, milieus' codes.
// Numbers are placeholders to adjust in play. Not loaded by the app until the clothing module is wired in (C6).

// ---- Contexts: what a place or an occasion expects of an outfit ----
// formality [min, max] on the 0..5 scale of the garment types; `registers` the expected ones; `strict` 0..1 how much a
// deviation counts; `reveal` the most revealing an outfit may be before it is noticed (see APPEARANCE_REVEAL); `milieu`
// the social world whose codes apply.
const APPEARANCE_CONTEXTS = {
  home_alone: { formality: [0, 5], registers: ["home", "sleep", "casual", "sport", "beach"], strict: 0, reveal: 99, milieu: "private" },
  home_guests: { formality: [0.5, 3.5], registers: ["home", "casual", "smart_casual", "sport"], strict: 0.25, reveal: 1.2, milieu: "private" },
  office: { formality: [3, 4.7], registers: ["work_office", "smart_casual", "formal"], strict: 0.7, reveal: 0.35, milieu: "professional" },
  workshop: { formality: [0.8, 2.6], registers: ["work_manual", "uniform", "casual"], strict: 0.45, reveal: 0.6, milieu: "trades" },
  school: { formality: [0.3, 2.8], registers: ["casual", "sport", "smart_casual"], strict: 0.3, reveal: 0.6, milieu: "youth" },
  shop: { formality: [0.6, 3.5], registers: ["casual", "smart_casual", "sport", "work_office", "work_manual"], strict: 0.25, reveal: 0.7, milieu: "street" },
  street: { formality: [0.2, 4.7], registers: ["casual", "smart_casual", "sport", "work_office", "work_manual", "formal", "evening"], strict: 0.15, reveal: 0.9, milieu: "street" },
  transit: { formality: [0.2, 4.7], registers: ["casual", "smart_casual", "sport", "work_office", "work_manual", "formal"], strict: 0.15, reveal: 0.8, milieu: "street" },
  cafe: { formality: [0.8, 3.6], registers: ["casual", "smart_casual", "evening", "sport"], strict: 0.35, reveal: 0.9, milieu: "street" },
  evening_out: { formality: [3, 4.8], registers: ["evening", "smart_casual", "formal", "party"], strict: 0.65, reveal: 1.6, milieu: "upscale" },
  party: { formality: [1.5, 4.8], registers: ["party", "evening", "casual", "smart_casual"], strict: 0.45, reveal: 2.2, milieu: "youth" },
  ceremony: { formality: [3.8, 5], registers: ["formal", "evening", "work_office"], strict: 0.85, reveal: 0.2, milieu: "upscale" },
  interview: { formality: [3.6, 5], registers: ["formal", "work_office"], strict: 0.9, reveal: 0.2, milieu: "professional" },
  gym: { formality: [0, 1.6], registers: ["sport"], strict: 0.6, reveal: 1.6, milieu: "youth" },
  beach: { formality: [0, 1.8], registers: ["beach", "casual", "sport"], strict: 0.3, reveal: 3.5, milieu: "street" },
  outdoors: { formality: [0.2, 2.4], registers: ["sport", "casual", "work_manual"], strict: 0.2, reveal: 1.2, milieu: "street" },
};
// Place kind -> context, and keywords of the place name that override it (first match wins; lowercase, whole words).
const APPEARANCE_KIND_CONTEXT = { home: "home_alone", work: "office", shop: "shop", street: "street", transit: "transit", venue: "cafe", outdoors: "outdoors", other: "street" };
const APPEARANCE_KEYWORDS = [
  ["interview", "interview"], ["funeral", "ceremony"], ["wedding", "ceremony"], ["ceremony", "ceremony"], ["church", "ceremony"], ["memorial", "ceremony"],
  ["opera", "evening_out"], ["theatre", "evening_out"], ["theater", "evening_out"], ["gala", "evening_out"], ["ballroom", "evening_out"], ["fine dining", "evening_out"],
  ["club", "party"], ["nightclub", "party"], ["disco", "party"], ["party", "party"],
  ["gym", "gym"], ["fitness", "gym"], ["beach", "beach"], ["pool", "beach"],
];
const APPEARANCE_JOB_CONTEXT = { manual: "workshop", student: "school", retail: "shop" }; // a work place by job (default: office)

// How much each zone counts as "revealing" when bare (x1), seen through (x0.8) or partly covered (x0.5).
const APPEARANCE_REVEAL = {
  hair: 0, face: 0, neck: 0, hands: 0, ankles: 0, feet: 0, calves: 0.05, knees: 0.1, forearms: 0.05, upperArms: 0.25, shoulders: 0.4,
  back: 0.5, thighs: 0.9, belly: 0.8, chest: 1.2, hips: 2, buttocks: 3, groin: 4,
};
const APPEARANCE_REVEAL_STATE = { bare: 1, sheer: 0.8, partly: 0.5, covered: 0 };

// ---- Tags: what an observer may notice about an outfit ----
const APPEARANCE_TAGS = {
  well_judged: "well turned out for the occasion", polished: "polished", underdressed: "underdressed", overdressed: "overdressed",
  out_of_place: "out of place", incoherent: "put together oddly", neglected: "neglected", unkempt: "unkempt", too_revealing: "too revealing for the setting",
  wrong_for_weather: "dressed wrongly for the weather",
  tattooed: "visibly tattooed", pierced: "visibly pierced", scarred: "visibly scarred",
};

// ---- Condition of the clothes ----
const APPEARANCE_CONDITION = {
  dirty: { from: 60, max: 0.5 }, creased: { from: 40, max: 0.3 }, defect: 0.08, defectMax: 0.25, wornOut: 0.2, veryWorn: 0.08,
  smell: { from: 40, max: 0.4 }, wet: { from: 50, value: 0.15 }, fit: { "too small": 0.25, snug: 0.08, loose: 0.03, "too big": 0.15, right: 0 },
  weights: { top: 1, knit: 1, bottom: 1, dress: 1, jacket: 1, outer: 1, shoes: 0.6, accessory: 0.2, jewellery: 0.1, socks: 0.05, underTop: 0.02, underBottom: 0.02, nightwear: 1, gown: 1 },
  visibleFamilies: ["top", "knit", "bottom", "dress", "jacket", "outer", "shoes", "nightwear", "gown", "accessory"],
};
const APPEARANCE_MAIN_PIECES = { top: ["top", "dress", "nightwear", "knit"], bottom: ["bottom", "dress", "nightwear"], shoes: ["shoes"] }; // for the coherence of formality

// ---- Looks: the person ----
// Dimensions, 0..100 (50 = ordinary). Hidden numbers; the signifier is a phrase.
const APPEARANCE_DIMENSIONS = ["face", "body", "skin", "bearing"];
const APPEARANCE_LOOKS_SPREAD = { mean: 50, sd: 20, min: 4, max: 96 }; // wide: an average of four dimensions still has a spread of about 14
const APPEARANCE_DECLARED_SHIFT = { // words the setup may use; the AI declares one in the first footer
  stunning: 30, striking: 24, "very attractive": 22, attractive: 14, handsome: 14, beautiful: 14, pretty: 12, "good-looking": 12, pleasant: 6, ordinary: 0, average: 0,
  plain: -10, unremarkable: -6, unattractive: -16, ugly: -22, homely: -14,
};
// Distinctive features: valence +1 (an asset) or -1 (a flaw, as seen by many), salience 0.3..1 (how much it stands out).
const APPEARANCE_FEATURES = [
  { id: "striking_eyes", label: "striking eyes", valence: 1 }, { id: "warm_smile", label: "a warm smile", valence: 1 }, { id: "freckles", label: "freckles", valence: 1 },
  { id: "strong_jaw", label: "a strong jaw", valence: 1 }, { id: "long_limbs", label: "long limbs", valence: 1 }, { id: "thick_hair", label: "thick hair", valence: 1 },
  { id: "dimples", label: "dimples", valence: 1 }, { id: "deep_voice", label: "a deep voice", valence: 1 },
  { id: "crooked_nose", label: "a crooked nose", valence: -1 }, { id: "gap_teeth", label: "a gap between the teeth", valence: -1 }, { id: "acne_scars", label: "acne scars", valence: -1 },
  { id: "receding_hair", label: "a receding hairline", valence: -1 }, { id: "big_ears", label: "big ears", valence: -1 }, { id: "weak_chin", label: "a weak chin", valence: -1 },
  { id: "scar", label: "a visible scar", valence: -1 }, { id: "lazy_eye", label: "a lazy eye", valence: -1 }, { id: "unibrow", label: "a heavy brow", valence: -1 },
  { id: "birthmark", label: "a birthmark", valence: 0 }, { id: "tall", label: "unusual height", valence: 0 }, { id: "gaunt", label: "a gaunt face", valence: 0 },
];
const APPEARANCE_FEATURE_CHANCE = [0.55, 0.3, 0.1]; // probability of at least 1, 2, 3 features
const APPEARANCE_FEATURE_WEIGHT = 7; // points of appeal per feature (valence x salience)
// Labels of an overall appearance (lower edges).
const APPEARANCE_LABELS = [[85, "stunning"], [72, "very attractive"], [58, "attractive"], [42, "ordinary-looking"], [28, "plain"], [15, "unattractive"], [-Infinity, "strikingly unattractive"]];
const APPEARANCE_BODY_FITNESS = 0.3; // weight of fitness (0..100, 50 neutral) on the body dimension
const APPEARANCE_BUILD_TASTE = { spread: 6 }; // each observer prefers some builds: bonus drawn in [-spread, +spread] per build

// ---- Observers ----
// Weights of the dimensions for a kind of observer, before the individual variation (taste).
const APPEARANCE_OBSERVER_KINDS = {
  stranger: { face: 0.3, body: 0.25, skin: 0.15, bearing: 0.3, outfit: 1 },
  acquaintance: { face: 0.3, body: 0.2, skin: 0.15, bearing: 0.35, outfit: 0.8 },
  friend: { face: 0.25, body: 0.15, skin: 0.1, bearing: 0.5, outfit: 0.4 },
  colleague: { face: 0.25, body: 0.2, skin: 0.15, bearing: 0.4, outfit: 1.1 },
  partner: { face: 0.3, body: 0.3, skin: 0.1, bearing: 0.3, outfit: 0.5 },
  recruiter: { face: 0.15, body: 0.1, skin: 0.15, bearing: 0.6, outfit: 1.4 },
};
const APPEARANCE_TASTE_SD = 0.08; // variation of the weights between individuals

// ---- Grooming (hair, skin, shave, make-up...), 0..100 ----
const APPEARANCE_GROOMING = {
  decayPerHour: 1.2, sleepDrop: 12, // lost while awake; lost once per night's sleep (bed hair)
  rates: { shower: 160, dress: 40, undress: 0 }, // gained per hour (a 15-minute shower: +40, 10 minutes dressing: +7)
  sweatPerPoint: 0.5, rainPerHour: 14, windPerHour: 0, // lost per point of sweat, per hour of rain on the hero
  min: 0, max: 100, start: [60, 90],
};
const APPEARANCE_FITNESS = { exercisePerHour: { exercise_light: 0.6, exercise_hard: 1.5, walk: 0.12 }, decayPerDay: 0.15, min: 0, max: 100 }; // slow: a habit of weeks

// ---- The hero's own sheet ----
const APPEARANCE_MILIEUS = ["private", "professional", "trades", "youth", "street", "upscale"];
const APPEARANCE_MEANS_CODES = { tight: { upscale: 25, professional: 45 }, modest: { upscale: 35, professional: 55 }, comfortable: { upscale: 55, professional: 65 }, wealthy: { upscale: 80, professional: 70 } };
const APPEARANCE_SHAME = { base: [5, 30], insecure: [55, 90], insecureZones: [1, 3], zones: ["belly", "thighs", "chest", "back", "upperArms", "hips", "buttocks", "shoulders", "forearms"] };
// Hero feelings: events suggested to the body module.
const APPEARANCE_SELF = {
  shameFrom: [0.4, 1.0, 2.0], // exposure x shame thresholds for intensity 1, 2, 3
  prideFrom: 58, // overall appearance from which a vain hero is pleased
  worryFrom: 0.4, // strength of a negative tag (underdressed, out of place...) from which an aware hero worries
};
