// Appearance and perception (docs/DESIGN-clothing.md §3, milestone C4): how an outfit reads in a context, the looks of a
// person (beauty as dimensions, features and a taste that varies between observers, never one universal score), grooming,
// and how the hero feels about all that (modesty, vanity, body shame, knowledge of the codes of a milieu).
// Pure logic. Depends on clothing.js, clothing-wear.js (exposure) and appearance-data.js. Not wired into the game yet (C5-C6).
//
// Looks sheet (per hero and, later, per NPC):
//   { version, dims: { face, body, skin, bearing }, features: [{ id, salience }], fitness, grooming, vanity, modesty,
//     selfEsteem, bodyShame: { zone: 0..100 }, codes: { milieu: 0..100 } }
// The numbers are hidden; the player and the AI see phrases.

const Appearance = (() => {
  const VERSION = 1;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const round1 = (x) => Math.round(x * 10) / 10;
  const normal = (rng) => (rng.next() + rng.next() + rng.next() - 1.5) * 2; // about N(0, 1)
  const typeOf = (item) => CLOTHING_TYPE_BY_ID[item.type];
  const wornItems = (w) => [...new Set(Object.values(w.worn))].map((id) => w.items[id]);
  const FEATURE_BY_ID = Object.fromEntries(APPEARANCE_FEATURES.map((f) => [f.id, f]));
  const OUTFIT_WEIGHT = { top: 1, knit: 0.7, bottom: 1, dress: 1.6, jacket: 0.8, outer: 0.5, shoes: 0.6, accessory: 0.15, nightwear: 1, gown: 0.7 };

  function labelOf(score) {
    for (const [edge, label] of APPEARANCE_LABELS) if (score >= edge) return label;
    return APPEARANCE_LABELS[APPEARANCE_LABELS.length - 1][1];
  }

  // ---- Contexts ----

  // The context of a place: its kind, keywords in its name ("the wedding hall", "job interview"), the job for a place of
  // work, and whether somebody else is there at home. place = { kind, name } or null.
  function contextFor(place, opts) {
    const o = opts || {};
    const name = place && typeof place.name === "string" ? ` ${place.name.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ")} ` : "";
    let id = null;
    for (const [word, ctx] of APPEARANCE_KEYWORDS) if (name.includes(` ${word} `)) { id = ctx; break; }
    if (!id) {
      const kind = place && place.kind;
      id = APPEARANCE_KIND_CONTEXT[kind] || "street";
      if (kind === "work") id = APPEARANCE_JOB_CONTEXT[o.job] || "office";
      if (kind === "home" && o.company) id = "home_guests";
    }
    return Object.assign({ id }, clone(APPEARANCE_CONTEXTS[id]));
  }

  // ---- The outfit ----

  const visibleItems = (w) => wornItems(w).filter((it) => APPEARANCE_CONDITION.visibleFamilies.includes(typeOf(it).family));

  // How the outfit reads: weighted formality, shares of registers, coherence of the main pieces, how revealing it is.
  function outfitProfile(w) {
    const items = visibleItems(w);
    let total = 0;
    let formality = 0;
    const registers = {};
    for (const it of items) {
      const t = typeOf(it);
      const wt = OUTFIT_WEIGHT[t.family] || 0.3;
      total += wt;
      formality += wt * t.f;
      for (const r of t.reg) registers[r] = (registers[r] || 0) + wt / t.reg.length;
    }
    if (total > 0) { formality /= total; for (const r of Object.keys(registers)) registers[r] /= total; }
    const mains = [];
    for (const group of Object.values(APPEARANCE_MAIN_PIECES)) {
      const piece = items.find((it) => group.includes(typeOf(it).family));
      if (piece) mains.push(typeOf(piece).f);
    }
    const spread = mains.length >= 2 ? Math.max(...mains) - Math.min(...mains) : 0;
    const zones = ClothingWear.exposure(w);
    let reveal = 0;
    const revealZones = {};
    for (const z of Object.keys(APPEARANCE_REVEAL)) {
      const f = APPEARANCE_REVEAL_STATE[zones[z]];
      if (APPEARANCE_REVEAL[z] > 0 && f > 0) { reveal += APPEARANCE_REVEAL[z] * f; revealZones[z] = zones[z]; }
    }
    return { formality: round1(formality * 100) / 100, registers, coherence: clamp(1 - Math.max(0, spread - 1) / 2.5, 0, 1), reveal: Math.round(reveal * 100) / 100, revealZones, pieces: items.length };
  }

  // The condition of the visible clothes, 0..1 (1 = new, clean, pressed, well fitting), and what is wrong with which item.
  function condition(w) {
    const C = APPEARANCE_CONDITION;
    const items = visibleItems(w);
    let weights = 0;
    let sum = 0;
    const issues = [];
    for (const it of items) {
      const t = typeOf(it);
      let p = 0;
      const flag = (issue) => issues.push({ id: it.id, issue });
      if (it.cleanliness < C.dirty.from) { p += ((C.dirty.from - it.cleanliness) / C.dirty.from) * C.dirty.max; flag("dirty"); }
      if (t.iron && it.wrinkle > C.creased.from) { p += ((it.wrinkle - C.creased.from) / (100 - C.creased.from)) * C.creased.max; flag("creased"); }
      if (it.defects.length) { p += Math.min(C.defectMax, it.defects.length * C.defect); flag("flawed"); }
      const level = Clothing.wearLevel(it);
      if (level === "worn out") { p += C.wornOut; flag("worn_out"); } else if (level === "very worn") p += C.veryWorn;
      if ((it.smell || 0) > C.smell.from) { p += (((it.smell - C.smell.from) / (100 - C.smell.from)) * C.smell.max); flag("smelly"); }
      if ((it.wet || 0) > C.wet.from) { p += C.wet.value; flag("wet"); }
      const fit = Clothing.fit(it, w.physique).label;
      p += C.fit[fit] || 0;
      if (fit === "too small" || fit === "too big") flag(fit === "too small" ? "too_small" : "too_big");
      const wt = C.weights[t.family] || 0.2;
      weights += wt;
      sum += wt * (1 - Math.min(1, p));
    }
    return { score: weights > 0 ? sum / weights : 1, issues };
  }

  // ---- Looks ----

  // Draws the looks sheet. declared = what the setup states { looks: "plain", build, selfEsteem: "shy"|"confident"... };
  // profile = { means, job }. Deterministic by the generator.
  function drawSheet(rng, declared, profile) {
    const d = declared && typeof declared === "object" ? declared : {};
    const p = profile && typeof profile === "object" ? profile : {};
    const r = rng.fork("looks");
    const shift = APPEARANCE_DECLARED_SHIFT[String(d.looks || "").trim().toLowerCase()] || 0;
    const S = APPEARANCE_LOOKS_SPREAD;
    const common = normal(r);
    const dims = {};
    for (const dim of APPEARANCE_DIMENSIONS) dims[dim] = Math.round(clamp(S.mean + shift + S.sd * (0.4 * common + 0.92 * normal(r)), S.min, S.max));
    const features = [];
    const roll = r.next();
    const count = roll < APPEARANCE_FEATURE_CHANCE[2] ? 3 : roll < APPEARANCE_FEATURE_CHANCE[1] ? 2 : roll < APPEARANCE_FEATURE_CHANCE[0] ? 1 : 0;
    const pool = APPEARANCE_FEATURES.slice();
    for (let i = 0; i < count; i++) {
      const f = pool.splice(r.int(0, pool.length - 1), 1)[0];
      features.push({ id: f.id, salience: Math.round(r.range(0.3, 1) * 100) / 100 });
    }
    const buildFitness = { athletic: 20, slim: 0, average: 0, stocky: -8, heavy: -20 }[d.build] || 0;
    const fitness = Math.round(clamp(50 + buildFitness + 15 * normal(r), 0, 100));
    const esteemWord = { shy: -14, insecure: -18, anxious: -14, confident: 14, proud: 16, "self-assured": 14 }[String(d.selfEsteem || "").toLowerCase()] || 0;
    const selfEsteem = Math.round(clamp(esteemWord + 12 * normal(r), -25, 25));
    const vanity = Math.round(clamp(50 + 20 * normal(r), 0, 100));
    const modesty = Math.round(clamp(50 + 20 * normal(r), 0, 100));
    const bodyShame = {};
    for (const z of APPEARANCE_SHAME.zones) bodyShame[z] = Math.round(r.range(APPEARANCE_SHAME.base[0], APPEARANCE_SHAME.base[1]));
    const insecure = clamp(APPEARANCE_SHAME.insecureZones[0] + (dims.body < 40 ? 1 : 0) + (selfEsteem < -10 ? 1 : 0), 0, APPEARANCE_SHAME.insecureZones[1]);
    const zonePool = APPEARANCE_SHAME.zones.slice();
    for (let i = 0; i < insecure; i++) bodyShame[zonePool.splice(r.int(0, zonePool.length - 1), 1)[0]] = Math.round(r.range(APPEARANCE_SHAME.insecure[0], APPEARANCE_SHAME.insecure[1]));
    const codes = { private: 100 };
    for (const m of APPEARANCE_MILIEUS) if (m !== "private") codes[m] = Math.round(r.range(20, 60));
    Object.assign(codes, APPEARANCE_MEANS_CODES[p.means] || {});
    if (p.job === "manual") codes.trades = clamp(codes.trades + 25, 0, 100);
    if (p.job === "office") codes.professional = clamp(codes.professional + 20, 0, 100);
    if (p.job === "student") codes.youth = clamp(codes.youth + 25, 0, 100);
    const G = APPEARANCE_GROOMING;
    return { version: VERSION, dims, features, fitness, grooming: Math.round(r.range(G.start[0], G.start[1])), vanity, modesty, selfEsteem, bodyShame, codes };
  }

  // A checked copy of a sheet (an import), or null.
  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || raw.version !== VERSION || !raw.dims) return null;
    const num = (v, lo, hi) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : null);
    const out = { version: VERSION, dims: {}, features: [], bodyShame: {}, codes: {} };
    for (const dim of APPEARANCE_DIMENSIONS) { const v = num(raw.dims[dim], 0, 100); if (v === null) return null; out.dims[dim] = v; }
    for (const f of Array.isArray(raw.features) ? raw.features.slice(0, 4) : []) {
      if (f && FEATURE_BY_ID[f.id] && !out.features.some((x) => x.id === f.id)) out.features.push({ id: f.id, salience: num(f.salience, 0.3, 1) ?? 0.5 });
    }
    for (const k of ["fitness", "grooming", "vanity", "modesty"]) { const v = num(raw[k], 0, 100); if (v === null) return null; out[k] = v; }
    out.selfEsteem = num(raw.selfEsteem, -25, 25) ?? 0;
    for (const z of APPEARANCE_SHAME.zones) out.bodyShame[z] = num(raw.bodyShame && raw.bodyShame[z], 0, 100) ?? 15;
    for (const m of APPEARANCE_MILIEUS) out.codes[m] = num(raw.codes && raw.codes[m], 0, 100) ?? (m === "private" ? 100 : 40);
    return out;
  }

  // ---- Observers ----

  // The average observer of a kind (no personal taste).
  function observerFor(kind, milieu) {
    const k = APPEARANCE_OBSERVER_KINDS[kind] || APPEARANCE_OBSERVER_KINDS.stranger;
    return { kind: APPEARANCE_OBSERVER_KINDS[kind] ? kind : "stranger", milieu: milieu || "street", weights: { face: k.face, body: k.body, skin: k.skin, bearing: k.bearing }, outfit: k.outfit, buildTaste: {}, featureTaste: {} };
  }

  // An individual observer: the weights of the dimensions vary, builds and neutral features are liked or not. So the same
  // person is not equally attractive to everybody.
  function drawObserver(rng, kind, milieu) {
    const base = observerFor(kind, milieu);
    const w = {};
    let total = 0;
    for (const dim of APPEARANCE_DIMENSIONS) { w[dim] = Math.max(0.02, base.weights[dim] + APPEARANCE_TASTE_SD * normal(rng)); total += w[dim]; }
    for (const dim of APPEARANCE_DIMENSIONS) w[dim] /= total;
    const buildTaste = {};
    for (const b of Object.keys(CLOTHING_BUILDS)) buildTaste[b] = round1(rng.range(-APPEARANCE_BUILD_TASTE.spread, APPEARANCE_BUILD_TASTE.spread));
    const featureTaste = {};
    for (const f of APPEARANCE_FEATURES) if (f.valence === 0) featureTaste[f.id] = rng.pick([-1, 0, 1]);
    return Object.assign(base, { weights: w, buildTaste, featureTaste });
  }

  // How attractive the person is to an observer, 0..100, before the outfit (innate looks, fitness, grooming, features, taste).
  function appeal(sheet, observer, build) {
    const body = clamp(sheet.dims.body + (sheet.fitness - 50) * APPEARANCE_BODY_FITNESS, 0, 100);
    const dims = { face: sheet.dims.face, body, skin: sheet.dims.skin, bearing: sheet.dims.bearing };
    let score = 0;
    for (const dim of APPEARANCE_DIMENSIONS) score += observer.weights[dim] * dims[dim];
    for (const f of sheet.features) {
      const def = FEATURE_BY_ID[f.id];
      score += (def.valence !== 0 ? def.valence : observer.featureTaste[f.id] || 0) * f.salience * APPEARANCE_FEATURE_WEIGHT;
    }
    score += observer.buildTaste[build] || 0;
    score += (sheet.grooming - 75) * 0.16; // well groomed: a little more; unkempt: up to -12
    return clamp(score, 0, 100);
  }

  // ---- Assessment ----

  // How the hero appears to an observer in a place.
  //   inp = { sheet, wardrobe, place, job, company, observer, thermal (the `thermal` of ClothingComfort.profile) }
  // Returns { context, milieu, outfit: { formality, registers, coherence, reveal, condition, fit }, tags: [{ id, strength }],
  //   appeal: { score, label }, overall: { score, label }, issues: [{ id, issue }] }.
  function assess(inp) {
    const ctx = contextFor(inp.place, { job: inp.job, company: inp.company });
    const observer = inp.observer || observerFor("stranger", ctx.milieu);
    const o = outfitProfile(inp.wardrobe);
    const c = condition(inp.wardrobe);
    const strict = ctx.strict;
    const [min, max] = ctx.formality;
    const under = Math.max(0, min - o.formality);
    const over = Math.max(0, o.formality - max);
    const share = Object.keys(o.registers).reduce((a, r) => a + (ctx.registers.includes(r) ? o.registers[r] : 0), 0);
    const registerMatch = o.pieces ? share : 1;
    const fitFormality = 1 - clamp((under + over) / 2, 0, 1) * (0.3 + 0.7 * strict);
    const fitRegister = 1 - (1 - registerMatch) * strict * 0.9;
    const fit = 0.65 * fitFormality + 0.35 * fitRegister;
    const grooming = inp.sheet.grooming;

    const tags = [];
    const add = (id, strength) => { if (strength > 0.05) tags.push({ id, strength: Math.round(clamp(strength, 0, 1) * 100) / 100 }); };
    add("underdressed", under > 0.5 ? clamp(under / 2, 0, 1) * (0.4 + 0.6 * strict) : 0);
    add("overdressed", over > 0.5 ? clamp(over / 2, 0, 1) * (0.4 + 0.6 * strict) * 0.8 : 0);
    add("out_of_place", registerMatch < 0.5 && strict >= 0.35 ? (0.5 - registerMatch) * 2 * strict : 0);
    add("incoherent", o.coherence < 0.7 ? 1 - o.coherence : 0);
    add("neglected", c.score < 0.75 ? (0.75 - c.score) / 0.45 : 0);
    add("unkempt", grooming < 45 ? (45 - grooming) / 45 : 0);
    add("too_revealing", o.reveal > ctx.reveal * 1.25 ? clamp((o.reveal - ctx.reveal) / Math.max(ctx.reveal, 0.3) / 2, 0, 1) : 0);
    const th = inp.thermal;
    if (th && ["freezing", "cold", "hot", "sweltering"].includes(th.state)) add("wrong_for_weather", (Math.abs(th.delta) - 4) / 8);
    const mk = inp.marks && inp.marks.length ? Marks.impression(inp.marks, ctx.milieu) : { delta: 0, tags: [] };
    for (const t of mk.tags) add(t.id, t.strength);
    const negative = tags.filter((t) => t.strength >= 0.3);
    if (fit >= 0.85 && c.score >= 0.9 && grooming >= 75 && o.coherence >= 0.85 && !negative.length) add("polished", 0.6 + 0.4 * (c.score - 0.9) * 10);
    else if (fit >= 0.85 && !negative.length) add("well_judged", fit);
    tags.sort((a, b) => b.strength - a.strength);

    const bonus = clamp(observer.outfit * (20 * (fit - 0.75) + 30 * (c.score - 0.8) + 6 * (o.coherence - 0.85)) - 10 * (tags.find((t) => t.id === "too_revealing") || { strength: 0 }).strength, -28, 12);
    const innate = appeal(inp.sheet, observer, inp.wardrobe.physique && inp.wardrobe.physique.build);
    const overall = clamp(innate + bonus + mk.delta, 0, 100);
    return {
      context: ctx.id, milieu: ctx.milieu,
      outfit: { formality: o.formality, registers: o.registers, coherence: o.coherence, reveal: o.reveal, revealZones: o.revealZones, condition: Math.round(c.score * 100) / 100, fit: Math.round(fit * 100) / 100 },
      tags, appeal: { score: round1(innate), label: labelOf(innate) }, overall: { score: round1(overall), label: labelOf(overall) }, issues: c.issues,
    };
  }

  // ---- The hero's feelings about it ----

  // How the hero sees themselves right now: { confidence -1..1, label }. A hero's self-esteem bends the view, vanity makes it matter.
  function selfView(sheet, assessment) {
    const seen = clamp(assessment.overall.score + sheet.selfEsteem, 0, 100);
    const confidence = clamp(((seen - 50) / 50) * (0.5 + sheet.vanity / 200), -1, 1);
    const label = confidence >= 0.5 ? "confident" : confidence >= 0.15 ? "at ease" : confidence > -0.15 ? "neutral" : confidence > -0.5 ? "self-conscious" : "ashamed of how they look";
    return { confidence: Math.round(confidence * 100) / 100, label, seen: round1(seen) };
  }

  // The events (for the body module) that the hero's own feelings suggest: shame about exposed zones, pride in a well-judged
  // outfit, worry about being out of place (only if the hero knows the codes of the milieu), a little shame if neglected.
  // Returns [{ type, intensity, reason }], at most three.
  function selfEvents(sheet, assessment) {
    const S = APPEARANCE_SELF;
    const events = [];
    if (assessment.context !== "home_alone") {
      let exposure = 0;
      let worst = null;
      for (const z of Object.keys(assessment.outfit.revealZones)) {
        const part = (sheet.bodyShame[z] ?? 15) / 100 * APPEARANCE_REVEAL[z] * APPEARANCE_REVEAL_STATE[assessment.outfit.revealZones[z]];
        exposure += part;
        if (!worst || part > worst.part) worst = { z, part };
      }
      const ctx = APPEARANCE_CONTEXTS[assessment.context];
      const over = Math.max(0, assessment.outfit.reveal - ctx.reveal);
      const felt = (exposure + over * 0.3) * (0.5 + sheet.modesty / 100);
      const intensity = felt >= S.shameFrom[2] ? 3 : felt >= S.shameFrom[1] ? 2 : felt >= S.shameFrom[0] ? 1 : 0;
      if (intensity) events.push({ type: "shame", intensity, reason: `self-conscious about the exposed ${worst ? worst.z : "skin"}` });
    }
    const good = assessment.tags.some((t) => t.id === "well_judged" || t.id === "polished");
    if (good && assessment.overall.score >= S.prideFrom && sheet.vanity >= 40) events.push({ type: "pride", intensity: assessment.overall.score >= 72 ? 2 : 1, reason: "pleased with how they look" });
    const aware = (sheet.codes[assessment.milieu] ?? 40) / 100;
    const worry = assessment.tags.filter((t) => ["underdressed", "out_of_place", "incoherent"].includes(t.id)).reduce((m, t) => Math.max(m, t.strength), 0) * aware;
    if (worry >= S.worryFrom) events.push({ type: "worry", intensity: worry >= 0.7 ? 2 : 1, reason: "aware of looking out of place" });
    const neglected = assessment.tags.find((t) => t.id === "neglected" || t.id === "unkempt");
    if (neglected && neglected.strength >= 0.5 && sheet.vanity >= 60) events.push({ type: "shame", intensity: 1, reason: "aware of being unkempt" });
    return events.slice(0, 3);
  }

  // ---- Prompt ----

  // Lines for the narration prompt, without numbers.
  function toPrompt(assessment, selfLooks) {
    const lines = [];
    const bad = assessment.tags.filter((t) => t.strength >= 0.3 && !["well_judged", "polished"].includes(t.id));
    const good = assessment.tags.find((t) => ["well_judged", "polished"].includes(t.id));
    if (bad.length) {
      const issues = [...new Set(assessment.issues.map((i) => i.issue.replace(/_/g, " ")))].slice(0, 3);
      lines.push(`To people here the hero looks ${bad.slice(0, 3).map((t) => APPEARANCE_TAGS[t.id]).join(", ")}${issues.length ? ` (${issues.join(", ")})` : ""}.`);
    } else if (good) lines.push(`To people here the hero looks ${APPEARANCE_TAGS[good.id]}.`);
    if (selfLooks) lines.push(`The hero feels ${selfLooks.label} about how they look.`);
    return lines;
  }

  // ---- Grooming and fitness over time ----

  // Grooming after `minutes` of an activity; env = { sweat (points of sweat per hour), wet (0..1 share of the time in the rain) }.
  function advanceGrooming(sheet, minutes, activity, env) {
    const G = APPEARANCE_GROOMING;
    const e = env || {};
    const hours = minutes / 60;
    let g = sheet.grooming;
    g += (G.rates[activity] || 0) * hours;
    if (activity !== "sleep" && activity !== "nap") g -= G.decayPerHour * hours;
    if ((activity === "sleep" || activity === "nap") && minutes >= 120) g -= G.sleepDrop;
    g -= (e.sweat || 0) * G.sweatPerPoint * hours;
    g -= (e.wet || 0) * G.rainPerHour * hours;
    const next = clone(sheet);
    next.grooming = clamp(g, G.min, G.max);
    return next;
  }

  // Fitness drifts slowly: with exercise, and back to rest.
  function advanceFitness(sheet, minutes, activity) {
    const F = APPEARANCE_FITNESS;
    const next = clone(sheet);
    next.fitness = clamp(sheet.fitness + (F.exercisePerHour[activity] || 0) * (minutes / 60) - F.decayPerDay * (minutes / 1440), F.min, F.max);
    return next;
  }

  // The phrases of the looks of a person, for the debug view or a description (innate, as seen by an average stranger).
  function describe(sheet, build) {
    const a = appeal(sheet, observerFor("stranger"), build);
    return { label: labelOf(a), score: round1(a), features: sheet.features.map((f) => FEATURE_BY_ID[f.id].label) };
  }

  return { contextFor, outfitProfile, condition, drawSheet, sanitize, observerFor, drawObserver, appeal, assess, selfView, selfEvents, toPrompt, advanceGrooming, advanceFitness, describe, labelOf };
})();
