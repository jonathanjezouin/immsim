// NPCs (docs/DESIGN-npc.md): the people the hero meets. The app keeps who they are (role, age, presentation, orientation, appetite,
// taste), how they stand with the hero (closeness, attitude, mood), who is present, and decides whether they are willing in an
// intimate scene. The AI introduces and moves them with a closed vocabulary; it cannot change their age or their feelings directly.
// Pure logic. Depends on rng.js (through the rng it is given).
"use strict";

const Npc = (() => {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const DAY = 86400000;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const norm = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");

  const create = () => ({ version: 1, list: [], nextId: 1 });

  function find(state, name) {
    if (!state) return null;
    const n = norm(name);
    if (!n) return null;
    const exact = state.list.filter((p) => norm(p.name) === n);
    if (exact.length === 1) return exact[0];
    const first = state.list.filter((p) => norm(p.name).split(" ")[0] === n.split(" ")[0]);
    return first.length === 1 ? first[0] : null;
  }

  const pickW = (rng, table) => { const keys = Object.keys(table); let r = rng.next() * keys.reduce((a, k) => a + table[k], 0); for (const k of keys) { r -= table[k]; if (r <= 0) return k; } return keys[keys.length - 1]; };

  // ---- Reading the footer ----

  const cleanName = (x) => (typeof x === "string" ? x.trim().replace(/[\[\]{}"]/g, "").replace(/\s+/g, " ").slice(0, NPC_NAME_MAX) : "");
  const cleanRole = (x) => { const r = norm(x); return NPC_ROLES[r] ? r : NPC_ROLE_ALIASES[r] || null; };

  // The `npcs` field of a footer -> { actions, ignored }. Never throws.
  function parseActions(raw) {
    const actions = [];
    const ignored = [];
    for (const item of Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : []) {
      if (!item || typeof item !== "object" || Array.isArray(item)) { ignored.push({ reason: "not an object" }); continue; }
      const name = cleanName(item.name);
      const action = { meet: "meet", introduce: "meet", arrive: "arrive", join: "arrive", leave: "leave", depart: "leave", event: "event", interaction: "event" }[norm(item.action)];
      if (!action) { ignored.push({ reason: "unknown action" }); continue; }
      if (!name) { ignored.push({ reason: "no name", action }); continue; }
      if (actions.length >= NPC_MAX_ACTIONS) { ignored.push({ reason: "too many", action }); continue; }
      const a = { action, name };
      if (action === "meet") {
        const role = cleanRole(item.role);
        if (role) a.role = role;
        if (Number.isFinite(item.age)) a.age = clamp(Math.round(item.age), 1, 100);
        const pres = norm(item.presentation);
        if (NPC_PRESENTATIONS.includes(pres)) a.presentation = pres;
        const ori = norm(item.orientation);
        if (NPC_ORIENTATIONS[ori] !== undefined) a.orientation = ori;
      } else if (action === "event") {
        const ev = norm(item.event).replace(/\s+/g, "_");
        if (!NPC_EVENTS[ev]) { ignored.push({ reason: "unknown event", action }); continue; }
        a.event = ev;
        a.size = NPC_SIZES[norm(item.size)] !== undefined ? norm(item.size) : "medium";
      }
      actions.push(a);
    }
    return { actions, ignored };
  }

  // ---- Making a person ----

  function draw(rng, spec, clockMs) {
    const r = rng.fork("npc|" + norm(spec.name));
    const role = spec.role || "other";
    const R = NPC_ROLES[role];
    const age = Number.isFinite(spec.age) ? spec.age : r.int(R.age[0], R.age[1]);
    const orientation = spec.orientation || pickW(r, NPC_ORIENTATIONS);
    let desire = pickW(r, NPC_DESIRE_LEVELS);
    if (orientation === "ace") desire = "none";
    return {
      name: spec.name, role, age, presentation: spec.presentation || (r.chance(0.08) ? "mixed" : r.chance(0.5) ? "feminine" : "masculine"), orientation, desire, taste: Math.round(r.range(0, 1) * 100) / 100,
      romantic: !!R.romantic, bond: R.romantic ? 60 : R.floor, warmth: R.romantic ? 40 : role === "family" || role === "friend" ? 20 : 0, mood: 0,
      present: false, firstMs: clockMs, lastMs: clockMs,
    };
  }

  // ---- Applying ----

  // ctx = { clockMs, rng, heroAppeal, heroPresentation }. Returns { state, notes, results: [{ action, name, ok, reason }], withdrew: [names] }.
  function applyActions(s0, actions, ctx) {
    let s = s0;
    const notes = [];
    const results = [];
    const withdrew = [];
    const mutate = () => { if (s === s0) s = clone(s0); return s; };
    for (const a of actions || []) {
      const res = (ok, reason) => results.push({ action: a.action, name: a.name, ok, reason: reason || null });
      let p = find(s, a.name);
      if (a.action === "meet") {
        if (p) { const n = mutate(); const q = find(n, a.name); q.present = true; q.lastMs = ctx.clockMs; res(true, "known"); continue; }
        if (s.list.length >= NPC_MAX) {
          const n = mutate();
          const away = n.list.filter((x) => !x.present).sort((x, y) => x.bond - y.bond || x.lastMs - y.lastMs)[0];
          if (!away) { res(false, "full"); continue; }
          n.list = n.list.filter((x) => x !== away);
        }
        const n = mutate();
        const person = Object.assign({ id: "n" + n.nextId++ }, draw(ctx.rng, a, ctx.clockMs));
        person.present = true;
        n.list.push(person);
        res(true);
        continue;
      }
      if (!p) { res(false, "unknown_person"); continue; }
      const n = mutate();
      p = find(n, a.name);
      if (a.action === "arrive") { p.present = true; p.lastMs = ctx.clockMs; res(true); continue; }
      if (a.action === "leave") { p.present = false; p.lastMs = ctx.clockMs; res(true); continue; }
      const E = NPC_EVENTS[a.event];
      const k = NPC_SIZES[a.size] || 1;
      p.lastMs = ctx.clockMs;
      if (E.special === "decline") { withdrew.push(p.name); p.mood = clamp(p.mood + E.mood * k, -100, 100); notes.push(`${p.name} declined: that must be respected in the story.`); res(true); continue; }
      let bond = E.bond, warmth = E.warmth, mood = E.mood;
      if (E.special === "flirt") {
        const d = disposition(p, ctx);
        if (d.level === "unwilling" || d.level === "hesitant" && p.warmth < 10) { bond = 0; warmth = -4; mood = -5; notes.push(`${p.name} did not welcome the advance.`); }
      }
      p.bond = clamp(p.bond + bond * k, 0, 100);
      p.warmth = clamp(p.warmth + warmth * k, -100, 100);
      p.mood = clamp(p.mood + mood * k, -100, 100);
      p.present = true;
      res(true);
    }
    return { state: s, notes, results, withdrew };
  }

  // Time away: closeness fades slowly down to the floor of the role, attitude and mood go back towards neutral.
  function advance(s0, fromMs, toMs) {
    if (!s0 || !s0.list.length || toMs <= fromMs) return s0;
    const days = Math.floor(toMs / DAY) - Math.floor(fromMs / DAY);
    if (days <= 0) return s0;
    const s = clone(s0);
    for (const p of s.list) {
      p.mood = Math.round(p.mood * Math.pow(NPC_DECAY.moodKeepPerDay, days) * 10) / 10;
      const away = Math.floor((toMs - p.lastMs) / DAY);
      if (!p.present) {
        const floor = NPC_ROLES[p.role].floor;
        if (away > NPC_DECAY.absentAfterDays) p.bond = Math.max(floor, p.bond - NPC_DECAY.bondPerDay * Math.min(days, away - NPC_DECAY.absentAfterDays));
        if (away > NPC_DECAY.warmthAfterDays) p.warmth = p.warmth > 0 ? Math.max(0, p.warmth - NPC_DECAY.warmthPerDay * days) : Math.min(0, p.warmth + NPC_DECAY.warmthPerDay * days);
      }
      p.bond = Math.round(p.bond * 10) / 10;
      p.warmth = Math.round(p.warmth * 10) / 10;
    }
    return s;
  }

  // ---- Willingness ----

  function compatible(p, heroPresentation) {
    const hp = heroPresentation || "mixed";
    if (p.orientation === "ace") return false;
    if (p.orientation === "bi") return true;
    if (p.presentation === "mixed" || hp === "mixed") return true;
    return p.orientation === "gay" ? p.presentation === hp : p.presentation !== hp;
  }
  // { level: eager | receptive | hesitant | unwilling, reason }: decided by the app, from facts the AI cannot edit.
  function disposition(p, ctx) {
    const D = NPC_DISPOSITION;
    if (p.age < 18 || p.role === "child" || p.role === "teen") return { level: "unwilling", reason: "minor" };
    if (p.role === "family") return { level: "unwilling", reason: "family" };
    if (p.desire === "none" || !compatible(p, ctx && ctx.heroPresentation)) return { level: "unwilling", reason: "not interested" };
    if (p.warmth < D.minWarmth) return { level: "unwilling", reason: "cold" };
    const appeal = ctx && Number.isFinite(ctx.heroAppeal) ? ctx.heroAppeal : 50;
    const attraction = clamp(0.5 + (appeal - 50) / 100 + (p.taste - 0.5) * 0.4, 0, 1);
    const score = attraction * D.attraction + p.bond * D.bond + (p.warmth + 100) / 200 * D.warmth + (p.romantic ? D.romantic : 0) + (p.mood > 20 ? 5 : p.mood < -30 ? -10 : 0) + (p.desire === "marked" ? 5 : p.desire === "low" ? -8 : 0);
    return { level: score >= D.eager ? "eager" : score >= D.receptive ? "receptive" : score >= D.hesitant ? "hesitant" : "unwilling", reason: score >= D.hesitant ? null : "no bond yet" };
  }
  // Can this person take part in an intimate scene now? { ok, npc, reason: "partner_unknown" | "partner_minor" | "partner_unwilling", level }.
  function consent(state, name, ctx) {
    const p = find(state, name);
    if (!p) return { ok: false, reason: "partner_unknown", npc: null, level: null };
    const d = disposition(p, ctx);
    if (d.reason === "minor") return { ok: false, reason: "partner_minor", npc: p, level: d.level };
    if (!(d.level === "eager" || d.level === "receptive")) return { ok: false, reason: "partner_unwilling", npc: p, level: d.level };
    return { ok: true, npc: p, level: d.level, reason: null };
  }

  // ---- Prompt ----

  const bondWord = (b) => NPC_BOND_BANDS.find(([from]) => b >= from)[1];
  const warmthWord = (w) => (w <= -50 ? "hostile to the hero" : w <= -15 ? "cold toward the hero" : w >= 60 ? "devoted to the hero" : w >= 15 ? "warm toward the hero" : "neutral toward the hero");
  const moodWord = (m) => (m >= 40 ? "in a very good mood" : m >= 15 ? "in a good mood" : m <= -40 ? "in a foul mood" : m <= -15 ? "in a low mood" : "");
  function describe(p) {
    const role = NPC_ROLES[p.role].label;
    const rel = p.bond >= 10 && !["family", "partner", "ex", "child", "teen"].includes(p.role) ? `${bondWord(p.bond)} tie` : "";
    const parts = [`${p.age} years old`, role, rel, warmthWord(p.warmth), moodWord(p.mood)].filter(Boolean);
    return `${p.name} (${parts.join("; ")})`;
  }

  function block(ctx) {
    const s = ctx && ctx.state;
    if (!s) return "";
    const here = s.list.filter((p) => p.present);
    const away = s.list.filter((p) => !p.present);
    const lines = ["# People (computed by the app: facts to respect)"];
    lines.push(here.length ? "Present: " + here.map(describe).join("; ") + "." : "Nobody the hero knows is here.");
    if (away.length) lines.push("Known, not here: " + away.slice(0, 8).map((p) => `${p.name} (${NPC_ROLES[p.role].label.replace(/^an? /, "")})`).join(", ") + ".");
    lines.push(
      "Rules for people:",
      "- Introduce a named person who will matter beyond this paragraph with the footer \"npcs\" (meet), say when someone arrives or leaves, and report how the hero treated them (event). Passers-by and extras are not listed.",
      "- Do not make a listed person warmer, colder or more familiar with the hero than described: their attitude changes only through what happens (events).",
      "- Never sexualise a child or a teenager. Anyone in an intimate scene must be a listed adult, and the app decides whether they are willing: if it says no, they decline in the story.",
    );
    return lines.join("\n");
  }

  const jsonFields = ', "npcs": []';
  const formatLines = [
    "- npcs: the people of your paragraph ([] if none). action is meet (a new named person who matters: \"name\", \"role\" among " + Object.keys(NPC_ROLES).join(", ") + ", optional \"age\", \"presentation\" feminine|masculine|mixed), arrive or leave (\"name\" of a listed person), or event (\"name\", \"event\" among " + Object.keys(NPC_EVENTS).join(", ") + ", \"size\" small|medium|large: what the hero did to them or what they did together; use decline when the person refuses or withdraws).",
  ];

  // ---- Saves and views ----

  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || raw.version !== 1 || !Array.isArray(raw.list)) return null;
    const int = (x) => (Number.isFinite(x) && Math.abs(x) < 1e15 ? Math.round(x) : null);
    const s = { version: 1, list: [], nextId: int(raw.nextId) };
    if (s.nextId === null || s.nextId < 1 || raw.list.length > NPC_MAX) return null;
    const ids = new Set();
    for (const p of raw.list) {
      if (!p || typeof p !== "object" || !/^n\d+$/.test(p.id) || ids.has(p.id) || !NPC_ROLES[p.role] || typeof p.name !== "string" || !cleanName(p.name)) return null;
      if (!Number.isFinite(p.age) || p.age < 1 || p.age > 120 || !NPC_PRESENTATIONS.includes(p.presentation) || NPC_ORIENTATIONS[p.orientation] === undefined || NPC_DESIRE_LEVELS[p.desire] === undefined) return null;
      if (int(p.firstMs) === null || int(p.lastMs) === null) return null;
      ids.add(p.id);
      s.list.push({
        id: p.id, name: cleanName(p.name), role: p.role, age: Math.round(p.age), presentation: p.presentation, orientation: p.orientation, desire: p.desire, taste: clamp(Number(p.taste) || 0, 0, 1),
        romantic: !!p.romantic, bond: clamp(Number(p.bond) || 0, 0, 100), warmth: clamp(Number(p.warmth) || 0, -100, 100), mood: clamp(Number(p.mood) || 0, -100, 100), present: !!p.present, firstMs: int(p.firstMs), lastMs: int(p.lastMs),
      });
    }
    return s;
  }

  function refusalsToPrompt(results) {
    const text = { unknown_person: "That person is not in the list: introduce them with npcs meet first.", full: "There is no room for another recurring person." };
    return (results || []).filter((r) => !r.ok).slice(0, 3).map((r) => text[r.reason] || "That could not be done.");
  }

  // For the People panel: [{ name, line, present }].
  function panel(s) {
    if (!s) return [];
    return s.list.map((p) => ({ name: p.name, present: p.present, line: describe(p).replace(/^[^(]*\(/, "").replace(/\)$/, "") }));
  }
  function debugText(s, ctx) {
    if (!s) return "NPCS\nnone";
    return ["NPCS", ...s.list.map((p) => `${p.id} ${p.name} ${p.role} ${p.age}y ${p.presentation}/${p.orientation} desire ${p.desire} bond ${p.bond} warmth ${p.warmth} mood ${p.mood}${p.present ? " present" : ""}  -> ${disposition(p, ctx || {}).level}`)].join("\n");
  }

  return { create, find, parseActions, applyActions, advance, disposition, consent, compatible, block, jsonFields, formatLines, sanitize, refusalsToPrompt, panel, debugText, describe };
})();
