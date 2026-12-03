// All the prompts sent to the AI, and the parsing of its replies.
// Each prompt starts with a "TASK:" line naming it (the local mock in dev/mock-ai.js relies on it).

const MAX_HISTORY_TURNS = 20; // older turns are left out of the prompt (the Bible keeps the long-term memory)
const STATE_DELIMITER = "### STATE";

function formatHistory(turns) {
  const recent = turns.slice(-MAX_HISTORY_TURNS);
  const blocks = recent.map((t) => (t.isInit ? `(Setup) ${t.narration}` : `> ${t.action}\n${t.narration}`));
  if (turns.length > recent.length) blocks.unshift("(Earlier events are omitted. The world state above covers them.)");
  return blocks.join("\n\n") || "(Nothing yet.)";
}

function formatContext({ description, bible, clockMs, turns }) {
  return [
    "# Setup description (written by the player)",
    description || "(none)",
    "",
    "# Current time",
    clockMs == null ? "(not set yet)" : Clock.toPrompt(clockMs),
    "",
    "# World state (Story Bible)",
    bibleToPrompt(bible),
    "",
    "# Story so far (the hero's actions are prefixed with >)",
    formatHistory(turns),
  ].join("\n");
}

const SECTION_IDS_TEXT = BIBLE_SECTION_IDS.join(", ");

// `body` (optional) = { block, jsonFields, formatLines } from BodyProtocol: adds the body state and its footer fields.
function buildNarrationPrompt({ description, bible, clockMs, turns, action, isInit, body = null }) {
  const lines = [
    "TASK: NARRATION",
    "You are the narrator and game master of a first-person immersive simulation. The player controls the hero; you simulate everything else.",
    "",
    "# Rules",
    '- Write in the first person, as the hero ("I", "my"). Never call the hero "you" and never use the third person for the hero.',
    "- Write exactly ONE paragraph.",
    isInit
      ? "- This is the very first turn: there is no player action yet. Write the opening scene that follows from the setup description."
      : "- The hero's action is final: it is taken exactly as the player wrote it. Narrate it first, as written. Never refuse, cancel, change or question it.",
    "- Then, in the same paragraph, narrate the effects on the environment, how the other characters react, and, only if relevant, how the hero is physically or emotionally affected.",
    "- Never invent additional actions, decisions or words for the hero beyond the given action.",
    "- The world exists for itself: other characters have their own motivations and lives, unrelated to the hero.",
    "- Keep strict continuity with the current time, the world state and the story so far. Do not contradict them.",
    "- Do not repeat phrases from earlier turns. Vary vocabulary and sensory details. Avoid cliches and purple prose.",
    "- End at a moment where the player must decide what to do next. Do not wrap up with a summary or a question.",
    '- Spoken words go in double quotes, e.g. "Hello."',
    "",
    formatContext({ description, bible, clockMs, turns }),
    "",
  ];
  if (body) lines.push(body.block, "");
  if (!isInit) {
    lines.push("# Hero's action (final, narrate it as written)", action, "");
  }
  lines.push(
    "# Output format",
    `First the paragraph. Then, on its own line, exactly "${STATE_DELIMITER}", then ONE line of JSON, and nothing else after it.`,
  );
  if (isInit) {
    lines.push(
      'JSON: {"startDateTime": "YYYY-MM-DDTHH:mm", "durationMinutes": <whole number>, "update": [' + SECTION_IDS_TEXT + "]" + (body ? body.jsonFields + (body.initJsonFields || "") : "") + "}",
      "- startDateTime: when the story starts, in the real calendar, consistent with the setup description. If the description gives no date, pick something fitting; if it gives no time of day, open the scene when the hero wakes up at home, in the morning.",
      "- durationMinutes: how many minutes elapsed in the story during your paragraph.",
      '- update: for this first turn, list ALL the sections: "' + SECTION_IDS_TEXT.replace(/, /g, '", "') + '".',
    );
  } else {
    lines.push(
      'JSON: {"durationMinutes": <whole number>, "update": [<section ids>]' + (body ? body.jsonFields : "") + "}",
      "- durationMinutes: how many minutes REALLY elapsed in the story during the action and its consequences, as narrated in your paragraph. If the player names a time, a wait or a day (\"until noon\", \"the next morning\", \"all day\"), the duration must reach it.",
      "- update: the ids of the world state sections that your paragraph changes or must change, chosen among: " + SECTION_IDS_TEXT + ". Use [] if none.",
    );
  }
  if (body) lines.push(...body.formatLines, ...(isInit ? body.initFormatLines || [] : []));
  return lines.join("\n");
}

// Used when the narration was edited by hand, or when the narration reply had no usable STATE line.
function buildAnalysisPrompt({ description, bible, clockMs, turns, turn, body = null }) {
  const lines = [
    "TASK: ANALYSIS",
    "Below is one narrated turn of a first-person simulation. Read it and report what it implies. Do not write anything except the JSON line.",
    "",
    formatContext({ description, bible, clockMs, turns }),
    "",
    ...(body ? [body.block, ""] : []),
    turn.isInit ? "# Turn to analyse: the opening scene" : "# Turn to analyse",
  ];
  if (!turn.isInit) lines.push(`Hero's action: ${turn.action}`);
  lines.push(`Narration: ${turn.narration}`, "", "# Output format");
  if (turn.isInit) {
    lines.push('{"startDateTime": "YYYY-MM-DDTHH:mm", "durationMinutes": <whole number>, "update": [' + SECTION_IDS_TEXT + "]" + (body ? body.jsonFields + (body.initJsonFields || "") : "") + "}");
  } else {
    lines.push('{"durationMinutes": <whole number>, "update": [<section ids>]' + (body ? body.jsonFields : "") + "}");
  }
  if (body) lines.push(...body.formatLines, ...(turn.isInit ? body.initFormatLines || [] : []));
  lines.push(
    "- durationMinutes: how many minutes REALLY elapsed in the story during this turn. If the player names a time, a wait or a day (\"until noon\", \"the next morning\", \"all day\"), the duration must reach it.",
    "- update: ids of the world state sections that this turn changes, chosen among: " + SECTION_IDS_TEXT + ". Use [] if none." +
      (turn.isInit ? " For the opening scene, list all of them." : ""),
    turn.isInit ? "- startDateTime: when the story starts (real calendar), consistent with the setup description and the narration." : "",
  );
  return lines.filter((l) => l !== "").join("\n");
}

function buildBibleUpdatePrompt({ sectionId, description, bible, turn, isInit }) {
  const section = BIBLE_SECTIONS.find((s) => s.id === sectionId);
  return [
    "TASK: BIBLE_UPDATE",
    `SECTION: ${sectionId}`,
    `You maintain one section of a story bible: "${section.title}" (${section.hint}). Update ONLY this section.`,
    "",
    "# Rules",
    "- Keep every existing fact unless the new events explicitly contradict it. Change values, do not delete entries.",
    "- Add only what is new or changed in the new events. Never invent information.",
    "- Be concise. One entry per line, in the form LABEL: value (labels in capitals).",
    "- Refer to the hero as the hero, or by name if a name is known.",
    "- If nothing changes, return the existing content exactly as it is.",
    "- Output ONLY the full updated content of the section: no title, no commentary.",
    "",
    "# Existing content of this section",
    (bible[sectionId] || "").trim() || "(empty)",
    "",
    isInit ? "# Setup description (written by the player)" : "# Context: setup description",
    description || "(none)",
    "",
    "# New events",
    ...(turn.isInit ? [] : [`Hero's action: ${turn.action}`]),
    `Narration: ${turn.narration}`,
    "",
    "# Updated content of this section",
  ].join("\n");
}

// Continues the last paragraph in place (the small arrow after the narration).
function buildContinuePrompt({ description, bible, clockMs, turns, turn }) {
  return [
    "TASK: CONTINUE_PARAGRAPH",
    "You are the narrator of a first-person immersive simulation. Continue the paragraph below exactly where it stops.",
    "",
    "# Rules",
    "- Write at most 3 sentences, in the same paragraph, in the first person (I, my). No line break.",
    "- Do not repeat what the paragraph already says. Never invent additional actions or words for the hero.",
    "- Keep continuity with the time, the world state and the story so far.",
    "- Output only the continuation, not the existing text.",
    "",
    formatContext({ description, bible, clockMs, turns }),
    "",
    ...(turn.isInit ? [] : [`# Hero's action`, turn.action, ""]),
    "# Paragraph to continue",
    turn.narration,
  ].join("\n");
}

// ---- Reply parsing ----

// Streaming: the part of the reply the player should see (everything before the STATE line).
function visibleNarration(raw) {
  const m = /\n?\s*#{2,3}\s*STATE/i.exec(raw);
  let text = m ? raw.slice(0, m.index) : raw;
  text = text.replace(/\s*#{1,3}\s*(S(T(A(T)?)?)?)?$/i, ""); // partial delimiter at the end of the stream
  return text.trim();
}

// Complete reply -> { narration, footer } where footer is the raw parsed JSON object or null.
function parseNarrationReply(raw) {
  const m = /\n?\s*#{2,3}\s*STATE\b[^\n]*\n?/i.exec(raw);
  if (!m) return { narration: raw.trim(), footer: null };
  return { narration: raw.slice(0, m.index).trim(), footer: extractJson(raw.slice(m.index + m[0].length)) };
}

function extractJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1));
    return value && typeof value === "object" ? value : null;
  } catch (e) {
    return null;
  }
}

// Raw JSON object -> a clean footer, or null if the duration is unusable (the caller then falls back to an analysis call).
function normalizeFooter(raw, isInit) {
  if (!raw) return null;
  const durationMinutes = Clock.normalizeDuration(raw.durationMinutes);
  if (durationMinutes === null) return null;
  const update = Array.isArray(raw.update) ? raw.update.filter((id) => BIBLE_SECTION_IDS.includes(id)) : [];
  const footer = { durationMinutes, update: Array.from(new Set(update)) };
  if (isInit) {
    footer.startMs = Clock.parse(raw.startDateTime);
    footer.update = BIBLE_SECTION_IDS.slice(); // the first turn initialises every section
  }
  return footer;
}

// The AI sometimes wraps a section in a code fence or repeats the title.
function cleanBibleText(text) {
  return text.replace(/^```[a-z]*\n?/i, "").replace(/\n?```\s*$/, "").trim();
}
