// Data of the NPC module (docs/DESIGN-npc.md): the people the hero meets, their relationship with the hero, and what makes them
// willing or not in an intimate scene. Pure data.
"use strict";

const NPC_ROLES = {
  family: { label: "a relative of the hero", age: [25, 70], floor: 50 },
  partner: { label: "the hero's partner", age: [22, 55], floor: 40, romantic: true },
  ex: { label: "an ex of the hero", age: [22, 55], floor: 10 },
  friend: { label: "a friend of the hero", age: [20, 60], floor: 15 },
  colleague: { label: "a colleague of the hero", age: [22, 62], floor: 0 },
  boss: { label: "the hero's boss", age: [35, 62], floor: 0 },
  teacher: { label: "a teacher", age: [28, 62], floor: 0 },
  neighbour: { label: "a neighbour of the hero", age: [20, 75], floor: 0 },
  acquaintance: { label: "an acquaintance of the hero", age: [20, 65], floor: 0 },
  stranger: { label: "a stranger", age: [20, 65], floor: 0 },
  child: { label: "a child", age: [4, 12], floor: 0 },
  teen: { label: "a teenager", age: [13, 17], floor: 0 },
  other: { label: "someone the hero knows", age: [20, 65], floor: 0 },
};
const NPC_ROLE_ALIASES = { relative: "family", sister: "family", brother: "family", mother: "family", father: "family", parent: "family", cousin: "family", lover: "partner", girlfriend: "partner", boyfriend: "partner", husband: "partner", wife: "partner", spouse: "partner", coworker: "colleague", "co-worker": "colleague", neighbor: "neighbour", kid: "child", teenager: "teen", adolescent: "teen" };
const NPC_PRESENTATIONS = ["feminine", "masculine", "mixed"];
const NPC_ORIENTATIONS = { straight: 0.84, gay: 0.07, bi: 0.07, ace: 0.02 };
const NPC_DESIRE_LEVELS = { none: 0.03, low: 0.2, normal: 0.62, marked: 0.15 };

// What an interaction does to the relationship. bond: closeness 0..100; warmth: attitude -100..100; mood: -100..100. Scaled by the size.
const NPC_EVENTS = {
  kindness: { bond: 2, warmth: 6, mood: 5 }, help: { bond: 3, warmth: 8, mood: 6 }, gift: { bond: 2, warmth: 8, mood: 8 }, compliment: { bond: 1, warmth: 4, mood: 5 },
  shared_time: { bond: 3, warmth: 2, mood: 3 }, shared_meal: { bond: 3, warmth: 3, mood: 4 }, support: { bond: 4, warmth: 8, mood: 4 },
  apology: { bond: 0, warmth: 6, mood: 2 }, reconciliation: { bond: 1, warmth: 12, mood: 6 }, intimacy_shared: { bond: 6, warmth: 10, mood: 10 },
  argument: { bond: -1, warmth: -10, mood: -10 }, insult: { bond: -2, warmth: -18, mood: -14 }, betrayal: { bond: -8, warmth: -35, mood: -25 }, rejection: { bond: -1, warmth: -6, mood: -6 },
  flirt: { bond: 2, warmth: 6, mood: 5, special: "flirt" }, decline: { bond: 0, warmth: 0, mood: -3, special: "decline" },
};
const NPC_SIZES = { small: 0.6, medium: 1, large: 1.6 };
const NPC_MAX = 12;
const NPC_MAX_ACTIONS = 4;
const NPC_NAME_MAX = 30;
const NPC_BOND_BANDS = [[85, "an intimate"], [60, "a close"], [30, "a friendly"], [10, "an acquaintance, nothing more"], [0, "hardly known to the hero"]];
const NPC_DECAY = { absentAfterDays: 14, bondPerDay: 0.1, warmthPerDay: 0.5, warmthAfterDays: 7, moodKeepPerDay: 0.8 };
// Willingness for an intimate scene: points from the attraction, the bond, the warmth, a romantic tie, the mood and the appetite.
const NPC_DISPOSITION = { eager: 75, receptive: 45, hesitant: 30, attraction: 40, bond: 0.4, warmth: 20, romantic: 25, minWarmth: -15 };
