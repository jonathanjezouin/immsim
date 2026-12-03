// Data of the body marks (docs/DESIGN-clothing.md §6, milestone C9): tattoos, piercings, scars and birthmarks.
// Prices are in 2024 units (scaled by the era in Money); healing in days; stances are the social cost or value of a visible
// mark by milieu (-1 = a real handicap there, +1 = a real asset), by size.

const MARK_KINDS = ["tattoo", "piercing", "scar", "birthmark"];
const MARK_SIZES = ["small", "medium", "large"];
const MARK_SIDES = ["left", "right", "both", "centre"];

// Where a tattoo, a scar or a birthmark can be. A zone with sides (arms, legs, hands, feet...) takes left/right/both.
const MARK_ZONES = ["neck", "shoulders", "chest", "back", "upperArms", "forearms", "hands", "belly", "hips", "buttocks", "thighs", "knees", "calves", "ankles", "feet", "face"];
const MARK_CENTRAL_ZONES = ["neck", "chest", "back", "belly", "face", "buttocks"]; // no side
const MARK_ZONE_NAMES = { upperArms: "upper arm", forearms: "forearm", shoulders: "shoulder", hands: "hand", hips: "hip", thighs: "thigh", knees: "knee", calves: "calf", ankles: "ankle", feet: "foot", buttocks: "buttock" };

// Where a piercing can be, and the zone that must be uncovered for it to be seen.
const MARK_SPOTS = {
  ears: { zone: "face", price: 30, minutes: 20, healDays: 42, minAge: 14, label: "ear", paired: true },
  nose: { zone: "face", price: 45, minutes: 20, healDays: 70, minAge: 18, label: "nose" },
  lip: { zone: "face", price: 45, minutes: 20, healDays: 60, minAge: 18, label: "lip" },
  eyebrow: { zone: "face", price: 40, minutes: 20, healDays: 56, minAge: 18, label: "eyebrow" },
  navel: { zone: "belly", price: 45, minutes: 20, healDays: 180, minAge: 18, label: "navel" },
  nipple: { zone: "chest", price: 60, minutes: 25, healDays: 120, minAge: 18, label: "nipple", adultOnly: true },
};

// Tattoos and the rest.
const MARK_MOTIFS = ["rose", "anchor", "swallow", "dragon", "star", "heart", "skull", "snake", "cross", "wings", "geometric pattern", "band", "script", "tribal pattern", "butterfly", "wolf", "compass", "koi", "feather", "lettering"];
const MARK_WHY = ["a youthful impulse", "a memorial", "a dare", "a group decision", "an art project", "a milestone", "a breakup", "a trip", "a promise"];
const MARK_TATTOO = { price: { small: 90, medium: 250, large: 700 }, minutes: { small: 45, medium: 120, large: 240 }, healDays: { small: 10, medium: 14, large: 21 }, minAge: 18, pain: { small: 1, medium: 2, large: 3 } };
const MARK_LASER = { price: { small: 100, medium: 180, large: 400 }, minutes: { small: 30, medium: 60, large: 90 }, gapDays: 28, fadePerSession: [30, 40] };
const MARK_COMPLICATION = { tattoo: 0.04, piercing: 0.08, tendedFactor: 0.4, inflamedDays: 4, treatedDays: 1 };
const MARK_SCAR_GAP_DAYS = 5; // the AI may report a scar at most this often

// What other people make of a visible mark: stance by milieu (private, professional, trades, youth, street, upscale), by kind, by size
// (small, medium, large). Piercings other than the ears count as "facial" where they are on the face.
const MARK_STANCE = {
  private: { tattoo: [0, 0, 0], piercing: [0, 0, 0], facial: [0, 0, 0], scar: [0, 0, -0.05], birthmark: [0, 0, 0] },
  professional: { tattoo: [-0.1, -0.3, -0.6], piercing: [0, 0, 0], facial: [-0.25, -0.3, -0.3], scar: [-0.05, -0.15, -0.3], birthmark: [0, -0.05, -0.1] },
  trades: { tattoo: [0, 0, -0.05], piercing: [0, 0, 0], facial: [-0.05, -0.05, -0.05], scar: [0, 0, -0.05], birthmark: [0, 0, 0] },
  youth: { tattoo: [0.1, 0.15, 0.1], piercing: [0.05, 0.05, 0.05], facial: [0.1, 0.1, 0.1], scar: [0, -0.05, -0.1], birthmark: [0, 0, 0] },
  street: { tattoo: [0, 0, -0.1], piercing: [0, 0, 0], facial: [0, -0.05, -0.1], scar: [-0.05, -0.1, -0.2], birthmark: [0, 0, -0.05] },
  upscale: { tattoo: [-0.05, -0.2, -0.5], piercing: [0, -0.05, -0.05], facial: [-0.2, -0.25, -0.3], scar: [-0.1, -0.2, -0.35], birthmark: [0, -0.05, -0.1] },
};
const MARK_IMPRESSION = { pointsPerStance: 14, min: -16, max: 8 };
const MARK_TAGS = { tattooed: "visibly tattooed", pierced: "visibly pierced", scarred: "visibly scarred" };
const MARK_STUDIO_HOURS = { tattoo: { week: [11, 19], sat: [11, 19], sun: null, closed: [1] }, clinic: { week: [9, 17], sat: null, sun: null } };
const MARK_MAX = 14; // marks of one hero
const MARK_MAX_ACTIONS = 3;
const MARK_ALLERGY = { chance: 0.06, perHour: 8, from: 40, decayPerHour: 10, cheapTiers: ["unbranded", "budget"], zones: ["neckJewel", "ear", "wristJewel", "finger", "wrist", "noseJewel", "lipJewel", "browJewel", "navelJewel", "nippleJewel"] };
const MARK_SPOT_JEWEL = { ears: "earrings", nose: "nose_stud", lip: "lip_ring", eyebrow: "brow_bar", navel: "navel_bar", nipple: "nipple_bar" }; // the jewel the studio puts in a new piercing
const MARK_LOSS = { perHour: 0.00018, posture: { lying: 0, sitting: 0.3, standing: 0.6, walking: 1, active: 2.5 } };
