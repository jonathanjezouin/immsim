// View-model of the body / mood state (milestone M7): what the interface shows, as plain data and text. No DOM here, so
// it is unit-tested in Node. Depends on body-data.js and body.js (and clock.js for the debug view).
//
// The player only ever sees signifiers (phrases), never numbers: `chips` and `turnNotice`. The debug view
// (`debugText`) shows everything and is only a view over the state and the journal.

const BodyView = (() => {
  // Short names and icons of the trackers, for the chips of the top bar.
  const NAMES = {
    hunger: { name: "Hunger", icon: "🍽" },
    thirst: { name: "Thirst", icon: "💧" },
    bladder: { name: "Bladder", icon: "🚻" },
    sleepiness: { name: "Tiredness", icon: "😴" },
    discomfort: { name: "Discomfort", icon: "😣" },
    boredom: { name: "Boredom", icon: "🥱" },
    stress: { name: "Stress", icon: "😰" },
    craving: { name: "Craving", icon: "🍪" },
    desire: { name: "Desire", icon: "❤️" },
    contactNeed: { name: "Company", icon: "👥" },
    solitudeNeed: { name: "Solitude", icon: "🚪" },
    viceUrge: { name: "Habit", icon: "🌀" },
    willpower: { name: "Willpower", icon: "💪" },
    mood: { name: "Mood", icon: "🙂" },
  };
  // Colour tone by band index. Needs: 1 mild, 2 medium, 3 strong, 4 critical. Mood goes both ways.
  const NEED_TONES = [null, "mild", "medium", "strong", "critical"];
  const MOOD_TONES = ["critical", "strong", "mild", null, "good", "good"];

  const CUT_REASONS = {
    bladder: "needed the toilet",
    hunger: "too hungry to sleep on",
    alarm: "the alarm rang",
    rested: "rested enough",
  };

  // The latest change of displayed band of a tracker in the last turn: "up", "down" or null.
  function trendOf(info, id) {
    let trend = null;
    for (const c of (info && Array.isArray(info.crossings) ? info.crossings : [])) if (c.id === id) trend = c.up ? "up" : "down";
    return trend;
  }

  // The chips of the top bar: one per tracker that is not in a neutral (displayed) band, in the order of the trackers.
  //   { id, name, icon, label (the signifier phrase), band, tone, trend, value (only with options.numbers) }
  function chips(state, info, options) {
    if (!state) return [];
    const out = [];
    for (const s of Body.signifiers(state)) {
      const tone = (s.id === "mood" ? MOOD_TONES : NEED_TONES)[s.band] || null;
      const meta = NAMES[s.id];
      const chip = {
        id: s.id, name: meta.name, icon: s.id === "mood" && state.values.mood < 0 ? "🙁" : meta.icon,
        label: s.label, band: s.band, tone, trend: trendOf(info, s.id),
      };
      if (options && options.numbers) chip.value = Math.round(state.values[s.id]);
      out.push(chip);
    }
    return out;
  }

  // What a tracker reads when it is in its neutral band (the "always" display), and the group it belongs to.
  const NEUTRAL = {
    hunger: "not hungry", thirst: "not thirsty", bladder: "comfortable", sleepiness: "rested", discomfort: "comfortable",
    boredom: "engaged", stress: "calm", craving: "no craving", desire: "at ease", contactNeed: "content with company",
    solitudeNeed: "fine among people", viceUrge: "no urge", willpower: "steady", mood: "even",
  };
  const GROUPS = [
    { id: "body", name: "Body", ids: ["hunger", "thirst", "bladder", "sleepiness", "discomfort"] },
    { id: "mind", name: "Mind", ids: ["mood", "stress", "boredom", "willpower"] },
    { id: "wants", name: "Wants", ids: ["craving", "desire", "contactNeed", "solitudeNeed", "viceUrge"] },
  ];

  // Every tracker the hero has, neutral ones included, for the "always" display: the same shape as `chips`, plus `neutral`
  // (true when nothing is displayed for it), `group`, and tone "ok" for a neutral one. Appetites the hero does not have are left out.
  function allChips(state, info, options) {
    if (!state) return [];
    const shown = {};
    for (const c of chips(state, info, options)) shown[c.id] = c;
    const out = [];
    for (const g of GROUPS) {
      for (const id of g.ids) {
        if (BODY_APPETITE_IDS.includes(id) && !(BODY_APPETITE_STRENGTH[state.hero.appetites[id]] > 0)) continue;
        const meta = NAMES[id];
        const c = shown[id] || { id, name: meta.name, icon: meta.icon, label: NEUTRAL[id], band: 0, tone: "ok", trend: trendOf(info, id) };
        if (options && options.numbers && c.value === undefined) c.value = Math.round(state.values[id]);
        out.push(Object.assign({}, c, { neutral: !shown[id], group: g.id }));
      }
    }
    return out;
  }

  // The line shown when a chip is tapped.
  function chipDetail(chip) {
    const trend = chip.trend === "up" ? " (rising)" : chip.trend === "down" ? " (easing)" : "";
    return `${chip.name}: ${chip.label}${trend}`;
  }

  const arrow = (trend) => (trend === "up" ? "↑" : trend === "down" ? "↓" : "");

  function minutesText(m) {
    const n = Math.round(m);
    return n >= 120 ? `${Math.floor(n / 60)} h${n % 60 ? " " + (n % 60) + " min" : ""}` : `${n} min`;
  }

  // A short notice for the status bar after a turn: a sleep cut short, and what has become noticeable. Null if nothing.
  function turnNotice(info) {
    if (!info) return null;
    const parts = [];
    const cut = info.interrupted;
    if (cut && CUT_REASONS[cut.reason]) {
      parts.push(`Woke up after ${minutesText(cut.minutesDone)} instead of ${minutesText(cut.minutesPlanned)}: ${CUT_REASONS[cut.reason]}.`);
    }
    const now = [];
    const last = {};
    for (const c of Array.isArray(info.crossings) ? info.crossings : []) last[c.id] = c;
    for (const id of Object.keys(last)) {
      const c = last[id];
      const tracker = BODY_TRACKER_BY_ID[id];
      if (c.up && tracker && tracker.bands[c.to] && tracker.bands[c.to].label && c.to >= 2 && id !== "mood") now.push(tracker.bands[c.to].label);
    }
    if (now.length) parts.push("Now: " + now.slice(0, 3).join(", ") + ".");
    return parts.length ? parts.join(" ") : null;
  }

  // ---- Debug view ----

  const pad = (text, n) => String(text).padEnd(n);
  const num = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : String(x));

  // The deltas, segments, events and cut of one turn, from its journal (`turn.journal`).
  function journalLines(turn) {
    const lines = [];
    const j = turn && turn.journal;
    if (!j || !j.integrate) return ["(no journal for this turn)"];
    for (const s of j.integrate.segments || []) {
      const done = s.minutes === s.plannedMinutes ? `${s.minutes} min` : `${s.minutes}/${s.plannedMinutes} min`;
      const extras = [s.portion ? s.portion : null, s.with && s.with.length ? "with " + s.with.join("+") : null, `variance ${num(s.variance, 2)}`, s.sleepQuality !== null && s.sleepQuality !== undefined ? `sleep quality ${num(s.sleepQuality, 2)}` : null].filter(Boolean);
      lines.push(`segment: ${s.activity} ${done} (${extras.join(", ")})`);
    }
    const before = j.integrate.before.values;
    const afterIntegrate = j.integrate.after.values;
    const changes = BODY_TRACKERS.map((t) => t.id).filter((id) => Math.abs((afterIntegrate[id] || 0) - (before[id] || 0)) >= 0.05);
    for (const id of changes) lines.push(`  ${pad(id, 13)} ${num(before[id])} -> ${num(afterIntegrate[id])}`);
    if (j.integrate.interrupted) {
      const c = j.integrate.interrupted;
      lines.push(`CUT: ${c.reason} after ${c.minutesDone}/${c.minutesPlanned} min`);
    }
    if (j.events) {
      for (const e of j.events.applied || []) {
        const bits = [`mood ${num(e.mood)}`, `factor ${num(e.factor, 2)}`];
        for (const id of Object.keys(e.effects || {})) bits.push(`${id} ${e.effects[id] >= 0 ? "+" : ""}${num(e.effects[id])}`);
        if (e.cue) bits.push(`cue ${e.cue.appetite} +${num(e.cue.amount)}`);
        if (e.mask) bits.push(`mask ${e.mask} min`);
        lines.push(`event: ${e.type} ${e.intensity} (${bits.join(", ")})`);
      }
      for (const e of j.events.ignored || []) lines.push(`event ignored: ${e.reason}${e.type ? " (" + e.type + ")" : ""}`);
      lines.push(`mood ${num(j.events.moodBefore)} -> ${num(j.events.moodAfter)}`);
    }
    for (const w of (turn.report && turn.report.warnings) || []) lines.push("warning: " + w);
    return lines;
  }

  // The whole debug text: seed, hero sheet, every tracker with its felt value and bands, active offsets / masks / cues,
  // and the journal of the last turn. `data` = { body, bodyInfo, seed, rngState, clockMs, lastTurn }.
  function debugText(data) {
    const { body, bodyInfo, seed, rngState, clockMs, lastTurn } = data;
    if (!body) return "No body state yet: it is created by the first turn.";
    const lines = [];
    lines.push(`seed ${seed}   rng ${rngState ? rngState.s : "-"}   clock ${Number.isFinite(clockMs) ? new Date(clockMs).toISOString().slice(0, 16).replace("T", " ") : "-"}`);
    const h = body.hero;
    lines.push("", "HERO");
    lines.push(`  adult ${h.adult ? "yes" : "no"}   guilt-prone ${h.guiltProne ? "yes" : "no"}   vice ${h.viceKind || "-"}`);
    lines.push("  " + BODY_HERO_MULTIPLIERS.map((k) => `${k} ${num(h[k], 2)}`).join("  ") + `  chronotype ${num(h.chronotypeShiftHours, 2)} h`);
    lines.push("  appetites: " + BODY_APPETITE_IDS.map((id) => `${id} ${h.appetites[id]}`).join(", "));
    lines.push("", pad("TRACKER", 14) + pad("value", 8) + pad("felt", 8) + pad("band", 6) + "shown");
    for (const t of BODY_TRACKERS) {
      const felt = Body.felt(body, t.id);
      lines.push(pad(t.id, 14) + pad(num(body.values[t.id]), 8) + pad(num(felt), 8) + pad(body.bands[t.id], 6) + Body.shownBand(body, t.id) + (Body.shownBand(body, t.id) !== body.bands[t.id] ? " (masked)" : ""));
    }
    lines.push(`circadian offset ${num(body.circadian)}`);
    const age = (startMs) => (Number.isFinite(clockMs) ? `${num((clockMs - startMs) / 3600000)} h ago` : "");
    if (body.offsets.length) {
      lines.push("", "MOOD OFFSETS");
      for (const o of body.offsets) lines.push(`  ${pad(o.type, 22)} ${num(o.amount)} (half-life ${o.halfLifeHours} h, ${age(o.startMs)})`);
    }
    if (body.masks.length) {
      lines.push("", "MASKS");
      for (const m of body.masks) lines.push(`  ${pad(m.tracker, 12)} -${m.drop} band(s) until ${Number.isFinite(m.untilMs) ? new Date(m.untilMs).toISOString().slice(11, 16) : "?"}`);
    }
    const cues = BODY_APPETITE_IDS.filter((id) => body.cues[id] > 0.05);
    if (cues.length) {
      lines.push("", "CUES");
      for (const id of cues) lines.push(`  ${pad(id, 13)} +${num(body.cues[id])}`);
    }
    const pressures = Body.pressures(body);
    if (pressures.length) lines.push("", "PRESSURES", ...pressures.map((p) => "  " + p));
    if (bodyInfo && bodyInfo.crossings && bodyInfo.crossings.length) {
      lines.push("", "CHANGES LAST TURN");
      for (const c of bodyInfo.crossings) lines.push(`  ${pad(c.id, 13)} band ${c.from} -> ${c.to}`);
    }
    lines.push("", "LAST TURN", ...journalLines(lastTurn).map((l) => (l.startsWith("  ") ? l : "  " + l)));
    return lines.join("\n");
  }

  return { NAMES, chips, allChips, GROUPS, chipDetail, arrow, trendOf, turnNotice, journalLines, debugText };
})();
