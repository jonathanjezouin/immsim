// Body / mood protocol with the AI (milestone M5): the prompt block that carries the body state to the narration, the
// format lines for the JSON footer, and the parsing of the reply (segments and events). Pure logic, no AI call.
// Depends on clock.js, body-data.js and body.js. Not loaded by the app until M6.
//
// The app tells the AI what the body feels (labels, never numbers); the AI tells the app what happened in a closed
// vocabulary (activity ids and event types). Whatever the AI returns is cleaned and capped here and then by Body.

const BODY_EVENT_MEANINGS = {
  humiliation: "public embarrassment, being put down",
  shame: "private shame or regret",
  pride: "an achievement felt as personal",
  compliment: "recognition by someone",
  warm_contact: "affection, a friendly moment",
  laugh: "shared amusement",
  conflict: "an argument, hostility",
  rejection: "being refused or excluded",
  small_success: "a task done, a little win",
  setback: "something fails",
  relief: "pressure released",
  treat: "a pleasure: good food, a warm drink, cosiness",
  scare: "sudden fear",
  worry: "an anxious thought",
  pressure: "a deadline, being watched",
  pain_sharp: "sudden pain",
  unpleasant_sensation: "cold, wet, a smell, noise",
  pleasant_sensation: "warmth, softness, a taste, light",
  temptation: "a cue for an urge (add \"appetite\": food, sex, contact, solitude or vice)",
  exhaustion_spike: "sudden weariness",
  indulgence: "the hero gives in to an urge: a cigarette, a drink, sex... (add \"appetite\": vice, sex, food; intensity = how fully)",
};

const BodyProtocol = (() => {
  const INTERRUPTIONS = {
    bladder: "The hero's sleep was cut short: a full bladder woke the hero.",
    hunger: "The hero's sleep was cut short: hunger woke the hero.",
    alarm: "The hero's sleep ended because the alarm rang.",
    rested: "The hero woke up rested, before the planned time.",
  };

  // "Since last turn" line from the changes of displayed band reported by Body.integrate / applyEvents.
  function crossingsToPrompt(crossings) {
    const parts = [];
    for (const c of Array.isArray(crossings) ? crossings : []) {
      const tracker = BODY_TRACKER_BY_ID[c && c.id];
      if (!tracker || !tracker.bands[c.to] || !tracker.bands[c.from]) continue;
      const now = tracker.bands[c.to].label;
      const before = tracker.bands[c.from].label;
      if (now) parts.push("now " + now);
      else if (before) parts.push("no longer " + before);
    }
    return parts.length ? "Since last turn: " + parts.join("; ") + "." : "";
  }

  function interruptionToPrompt(interrupted) {
    return interrupted && INTERRUPTIONS[interrupted.reason] ? INTERRUPTIONS[interrupted.reason] : "";
  }

  function activityList() {
    return BODY_ACTIVITY_IDS.map((id) => `${id} (${BODY_ACTIVITIES[id].minutes[0]}-${BODY_ACTIVITIES[id].minutes[1]} min)`).join(", ");
  }

  function eventList() {
    return BODY_EVENT_IDS.map((id) => `${id} = ${BODY_EVENT_MEANINGS[id] || id}`).join("; ");
  }

  // The block inserted in the narration (and analysis) prompt: the felt state, the pressures, what changed, the rules and
  // the vocabulary. It never contains a tracker value. `info` = { crossings, interrupted } from the previous turn.
  function block(state, info) {
    const { crossings, interrupted } = info || {};
    const lines = ["# Hero's body and mood (computed by the app: facts to respect)"];
    if (!state) {
      // The opening scene: the body is created by the app right after it.
      lines.push("The hero's body state is created by the app after this opening scene: describe the hero's condition naturally and keep it plausible for the time of day.");
    } else {
      const feels = Body.toPrompt(state);
      lines.push(feels || "Hero feels: nothing in particular.");
      const since = [crossingsToPrompt(crossings), interruptionToPrompt(interrupted)].filter(Boolean);
      if (since.length) lines.push(...since);
    }
    lines.push(
      "",
      "Rules for the body:",
      "- Treat the lines above as facts. Describe the sensations naturally; never give numbers and do not quote the labels unless it sounds natural.",
      "- Do not make the hero comfortable, fed, rested or calm when the state says otherwise, and do not invent needs or urges that are not listed.",
      "- Never exaggerate: a sensation is told in its own words and no stronger (a hero who is \"hungry\" is hungry, not starving or hollow). Mention at most two of them in a paragraph, the ones that matter for what the hero is doing, and not in every paragraph.",
      "- The hero's action stays exactly as the player wrote it. If the state makes it hard, the hero tries and it costs effort or fails; never refuse it.",
      "",
      "Activities (use these ids in the segments, typical durations in brackets): " + activityList() + ".",
      "Events (use ONLY these ids; hunger, thirst, tiredness, the bladder and aches are states computed by the app, never events): " + eventList() + ".",
    );
    return lines.join("\n");
  }

  // Additions to the JSON footer description of the prompts (see src/prompts.js).
  const jsonFields = ', "segments": [{"activity": <id>, "minutes": <whole number>}], "events": [{"type": <id>, "intensity": <1-3>}]';
  const formatLines = [
    "- segments: what the hero actually did during the turn, in order (1 to " + BODY_MAX_SEGMENTS + " segments). Their minutes must add up to durationMinutes. For eating or drinking add \"portion\": \"small\", \"medium\" or \"large\". Add \"with\": [ids] for something done at the same time (talking while walking). If no id fits, use \"other\" with \"like\": the closest id.",
    "- events: the notable emotional or physical happenings of your paragraph, 0 to " + BODY_MAX_EVENTS + " (intensity 1 = light, 2 = noticeable, 3 = strong). Use [] if nothing notable.",
  ];

  // First turn only: the app needs to know whether the hero is an adult (some appetites exist only for adults).
  // When the AI does not say so clearly, the hero is NOT considered an adult.
  const initJsonFields = ', "adult": <true or false>, "startState": "' + BODY_START_STATES.join('|') + '"';
  const initFormatLines = [
    '- adult: true only if the setup description or your opening scene makes it clear that the hero is an adult (18 or older); otherwise false.',
    '- startState: how the hero feels when the story opens. Use "calm" (rested, fed, relaxed) unless the setup description clearly says otherwise (an all-nighter: "tired"; late for something: "rushed"; skipped meals: "hungry"; a heavy night out: "hungover").',
  ];

  // The start state of the first footer. Anything unknown or missing is "calm". A real run showed the AI declaring "tired" for a hero
  // who "has just woken up": a state other than calm is therefore accepted only when the player's setup description itself says so
  // (words in English or French); otherwise it stays "calm".
  const START_STATE_WORDS = {
    tired: /\b(tired|exhaust\w*|sleep-?deprived|sleepless|insomnia|all-?nighter|barely slept|no sleep|didn'?t sleep|fatigu\w*|crev\w*|épuisé\w*|pas dormi|nuit blanche|insomnie|mal dormi)\b/i,
    rushed: /\b(late for|running late|in a rush|rushing|hurr(y|ied|ying)|no time|en retard|pressé\w*|précipit\w*|à la course)\b/i,
    hungry: /\b(hungry|starving|famished|skipped (a |the )?(meal|breakfast|lunch|dinner)|haven'?t eaten|not eaten|faim|affamé\w*|à jeun|pas mangé)\b/i,
    hungover: /\b(hungover|hang-?over|drunk last night|too much to drink|heavy night|gueule de bois|lendemain de (fête|soirée)|trop bu)\b/i,
  };
  function parseStartState(raw, description) {
    const v = raw && typeof raw.startState === "string" ? raw.startState.trim().toLowerCase() : "";
    if (!BODY_START_STATES.includes(v) || v === "calm") return "calm";
    return START_STATE_WORDS[v] && START_STATE_WORDS[v].test(String(description || "")) ? v : "calm";
  }

  // ---- Parsing the reply ----

  const idleSegment = (minutes) => ({ activity: "idle", minutes, with: [], portion: null });

  // The report used when nothing usable came back: one minute of idling, nothing else.
  function safeReport() {
    return {
      durationMinutes: Clock.DEFAULT_DURATION_MINUTES,
      segments: [idleSegment(Clock.DEFAULT_DURATION_MINUTES)],
      events: [],
      ignoredEvents: [],
      warnings: ["no usable report: assuming " + Clock.DEFAULT_DURATION_MINUTES + " minute of idling and no event"],
      fallback: true,
    };
  }

  // A footer (raw JSON object, or null) -> { durationMinutes, segments, events, ignoredEvents, warnings, fallback }, or null
  // when no duration can be found. `durationMinutes` overrides the one of the footer. Never throws.
  //   - no segments: one `idle` segment of the whole duration;
  //   - segments that do not add up to the duration: the last one is adjusted if the gap is small (max(2 min, 15 %)),
  //     otherwise they are replaced by one `idle` segment (a wrong activity is worse than a vague one);
  //   - without any duration, the sum of the segments is used.
  function parseReport(raw, durationMinutes) {
    const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const warnings = [];
    const norm = Body.normalizeSegments(obj.segments);
    warnings.push(...norm.warnings);
    let segments = norm.segments;
    const sum = segments.reduce((a, s) => a + s.minutes, 0);
    let duration = Clock.normalizeDuration(durationMinutes !== undefined ? durationMinutes : obj.durationMinutes);
    if (duration === null) {
      if (!segments.length) return null;
      duration = Math.min(sum, Clock.MAX_DURATION_MINUTES);
      warnings.push("no duration: using the sum of the segments");
    }
    if (duration === 0) segments = [];
    else if (!segments.length) segments = [idleSegment(duration)];
    else if (sum !== duration) {
      const diff = duration - sum;
      const last = segments[segments.length - 1];
      if (Math.abs(diff) <= Math.max(2, Math.round(0.15 * duration)) && last.minutes + diff >= 1) {
        last.minutes += diff;
        warnings.push(`the last segment was adjusted by ${diff} minute(s) to match the duration`);
      } else {
        segments = [idleSegment(duration)];
        warnings.push("the segments do not add up to the duration: using idle instead");
      }
    }
    const ev = Body.normalizeEvents(obj.events);
    for (const i of ev.ignored) warnings.push(`event ignored: ${i.reason}${i.type ? " (" + i.type + ")" : ""}`);
    return { durationMinutes: duration, segments, events: ev.events, ignoredEvents: ev.ignored, warnings, fallback: false };
  }

  // The whole chain: the footer of the narration, else the analysis call, else the safe report. Never null.
  function resolveReport(footerRaw, analysisRaw) {
    return parseReport(footerRaw) || parseReport(analysisRaw) || safeReport();
  }

  return { block, jsonFields, formatLines, initJsonFields, initFormatLines, parseStartState, crossingsToPrompt, interruptionToPrompt, parseReport, resolveReport, safeReport };
})();
