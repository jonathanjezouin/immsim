// Loads the browser-style scripts of src/ into an isolated `vm` context, in the same order as app.html, and returns
// their top-level names. Every call creates a fresh context, so tests never share state.
//
// Top-level `const` / `function` declarations of a script are NOT properties of the global object, but they stay
// visible to the scripts run after it in the same context. We read them back with a final expression.
// src/ui.js is never loaded: it needs the DOM (covered by the browser smoke test in a later milestone).

"use strict";
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");

const SRC_DIR = path.join(__dirname, "..", "..", "src");
const DEFAULT_FILES = ["ai.js", "clock.js", "bible.js", "place.js", "rng.js", "body-data.js", "body.js", "body-protocol.js", "body-view.js", "weather.js", "clothing-data.js", "clothing.js", "clothing-wear.js", "clothing-comfort.js", "clothing-care.js", "appearance-data.js", "appearance.js", "clothing-protocol.js", "clothing-turn.js", "clothing-view.js", "money-data.js", "money.js", "routine-data.js", "routine.js", "marks-data.js", "shop.js", "marks.js", "npc-data.js", "npc.js", "intimacy-data.js", "intimacy.js", "validation-data.js", "validation.js", "prompts.js", "game.js"];

const EXPORTED_NAMES = [
  "AIClient", "Clock", "Rng", "Place", "PLACE_KINDS", "Weather", "WEATHER_CLIMATES", "WEATHER_BANDS", "WEATHER_EXPOSURE", "WEATHER_ALIASES",
  "BODY_HYSTERESIS", "BODY_TRACKERS", "BODY_TRACKER_IDS", "BODY_TRACKER_BY_ID", "BODY_HERO_SPREAD", "BODY_HERO_MULTIPLIERS",
  "BODY_CHRONOTYPE_MAX_SHIFT_HOURS", "BODY_START", "BODY_START_STATES", "BODY_START_PROFILES", "BODY_SUBSTEP_MINUTES", "BODY_VARIANCE", "BODY_SECONDARY_WEIGHT",
  "BODY_MAX_SEGMENTS", "BODY_MAX_SECONDARY", "BODY_PORTIONS", "BODY_CIRCADIAN", "BODY_ACTIVITIES", "BODY_ACTIVITY_IDS", "BODY_ACTIVITY_ALIASES",
  "BODY_INTEGRATED_TRACKERS", "BODY_DRINK_BLADDER_FACTOR", "BODY_EAT_THIRST_FACTOR",
  "BODY_APPETITE_LEVELS", "BODY_APPETITE_STRENGTH", "BODY_APPETITE_IDS", "BODY_APPETITES", "BODY_VICE_KINDS", "BODY_RESIST",
  "BODY_CUE_MAX", "CLOTHING_ZONES", "CLOTHING_SLOTS", "CLOTHING_REGISTERS", "CLOTHING_FAMILIES", "CLOTHING_TYPES", "CLOTHING_TYPE_BY_ID", "CLOTHING_FABRICS", "CLOTHING_COLOURS", "CLOTHING_TIERS", "CLOTHING_MEANS", "CLOTHING_ORIGINS", "CLOTHING_DEFECTS", "CLOTHING_SIZE_LETTERS", "CLOTHING_BUILDS", "CLOTHING_PRESENTATIONS", "CLOTHING_JOBS", "CLOTHING_HOME_CONTAINERS", "CLOTHING_REPEAT_DECAY", "CLOTHING_TIER_CAP", "CLOTHING_TIER_ORDER", "CLOTHING_DIRTY_SHARE", "CLOTHING_MISFIT_CHANCE", "CLOTHING_ADJUSTS", "CLOTHING_ADJUST_EFFECTS", "CLOTHING_SHEER", "CLOTHING_MOVE", "CLOTHING_KEY_ZONES", "Clothing", "ClothingWear", "ClothingComfort", "ClothingCare", "CLOTHING_CARE", "CLOTHING_CARE_TASKS", "CLOTHING_CARE_ALIASES", "Appearance", "ClothingProtocol", "ClothingTurn", "ClothingView", "Money", "Marks", "Npc", "NPC_ROLES", "NPC_EVENTS", "NPC_DISPOSITION", "Intimacy", "Validation", "VALIDATION_SCRIPT", "VALIDATION_GATES", "INTIMACY_TONES", "MARK_KINDS", "MARK_SIZES", "MARK_SPOTS", "MARK_ZONES", "MARK_MOTIFS", "MARK_TATTOO", "MARK_LASER", "MARK_STANCE", "MARK_MAX", "Shop", "CLOTHING_ONLINE", "CLOTHING_SHOPS", "CLOTHING_SHOP_WORDS", "CLOTHING_SHOP_HOURS", "CLOTHING_SELL_SHARE", "MONEY_SIZES", "MONEY_SPEND_KINDS", "MONEY_EARN_KINDS", "MONEY_MEANS", "MONEY_JOBS", "MONEY_BANDS", "MONEY_PRICE_LIST", "MONEY_LEDGER_MAX", "CLOTHING_ACTIONS", "CLOTHING_MAX_ACTIONS", "CLOTHING_MAX_LISTED", "APPEARANCE_CONTEXTS", "APPEARANCE_KIND_CONTEXT", "APPEARANCE_REVEAL", "APPEARANCE_TAGS", "APPEARANCE_FEATURES", "APPEARANCE_DIMENSIONS", "APPEARANCE_LABELS", "APPEARANCE_GROOMING", "APPEARANCE_DECLARED_SHIFT", "APPEARANCE_OBSERVER_KINDS", "APPEARANCE_MILIEUS", "APPEARANCE_SELF", "APPEARANCE_SHAME", "APPEARANCE_FITNESS", "CLOTHING_ACTIVITY", "CLOTHING_COMFORT", "CLOTHING_FOOT_LOAD", "CLOTHING_BODY_LOAD", "BODY_GIVE_IN_FACTOR", "BODY_SLEEP_WAKE", "BODY_LOW_SELF_CONTROL",
  "BODY_MAX_EVENTS", "BODY_MOOD_TURN_CAP", "BODY_TRACKER_TURN_CAP", "BODY_REPEAT_HOURS", "BODY_REPEAT_FACTOR", "BODY_NEGATIVE_AMPLIFY",
  "BODY_AMPLIFY_FROM", "BODY_MOOD", "BODY_EVENTS", "BODY_EVENT_IDS", "BODY_EVENT_MEANINGS", "Body", "BodyProtocol", "BodyView",
  "BIBLE_SECTIONS", "BIBLE_SECTION_IDS", "emptyBible", "sanitizeBible", "bibleToPrompt",
  "Routine", "ROUTINE_JOBS", "ROUTINE_NO_JOB", "ROUTINE_SLEEP", "MAX_HISTORY_TURNS", "STATE_DELIMITER", "buildNarrationPrompt", "buildAnalysisPrompt", "buildBibleUpdatePrompt",
  "buildContinuePrompt", "visibleNarration", "parseNarrationReply", "extractJson", "normalizeFooter", "cleanBibleText",
  "EXPORT_FORMAT", "EXPORT_VERSION", "game", "Game",
];

// `ai` is the fake plugin (see fake-ai.js); it is exposed as window.ai, which AIClient looks for when `root` is absent.
function loadApp({ ai = null, files = DEFAULT_FILES } = {}) {
  const sandbox = { console, setTimeout, clearTimeout, setImmediate, queueMicrotask, window: {} };
  if (ai) sandbox.window.ai = ai;
  const context = vm.createContext(sandbox);
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(SRC_DIR, file), "utf8"), context, { filename: "src/" + file });
  }
  const expr = "({" + EXPORTED_NAMES.map((n) => `${n}: typeof ${n} === "undefined" ? undefined : ${n}`).join(",") + "})";
  return Object.assign(vm.runInContext(expr, context), { context });
}

// Objects created inside the vm context have other prototypes, so deepStrictEqual would fail against literals.
// `plain` brings a value back to this realm through JSON.
function plain(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

module.exports = { loadApp, plain };
