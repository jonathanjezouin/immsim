// Body marks (docs/DESIGN-clothing.md §6, milestone C9): tattoos, piercings, scars and birthmarks of the hero. They are permanent
// or costly to change, visible or hidden depending on what is worn, healed or healing, and they weigh differently in different
// milieus. The AI never invents one: it sees the list, and can only ask for a new tattoo or piercing at a studio (the app checks
// the place, the hours, the age, the money), report a scar after a real injury (rate limited), tend a healing mark, take a
// piercing out, or go to a clinic for laser sessions. Pure logic. Depends on rng.js, clothing-wear.js, money.js, shop.js.

const Marks = (() => {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const DAY = 86400000;
  const dayOf = (ms) => Math.floor(ms / DAY);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const zoneName = (z) => MARK_ZONE_NAMES[z] || z;
  const hasSides = (z) => !MARK_CENTRAL_ZONES.includes(z);

  const create = () => ({ version: 1, list: [], nextId: 1, allergy: null, irritation: 0, irritated: false, lastScarMs: null });

  // ---- Describing ----

  function zoneOf(m) { return m.kind === "piercing" ? MARK_SPOTS[m.spot].zone : m.spot; }

  function label(m) {
    const side = m.side && m.side !== "centre" ? m.side : null;
    let text;
    if (m.kind === "tattoo") text = `a ${m.size} ${m.motif} tattoo on the ${side && side !== "both" ? side + " " : ""}${zoneName(m.spot)}${side === "both" ? " (both)" : ""}`;
    else if (m.kind === "piercing") {
      const s = MARK_SPOTS[m.spot];
      text = s.paired ? (side === "both" ? "both ears pierced" : `the ${side || "left"} ear pierced`) : `a pierced ${s.label}`;
    } else if (m.kind === "scar") text = `a ${m.size} scar on the ${side && side !== "both" ? side + " " : ""}${zoneName(m.spot)}${m.cause ? ` (${m.cause})` : ""}`;
    else text = `a ${m.size} birthmark on the ${side && side !== "both" ? side + " " : ""}${zoneName(m.spot)}`;
    const notes = [];
    if (m.state === "healing") notes.push("still healing");
    if (m.state === "inflamed") notes.push("inflamed");
    if (m.faded >= 30) notes.push(m.faded >= 75 ? "almost gone" : "partly lasered away");
    return text + (notes.length ? ` (${notes.join(", ")})` : "");
  }

  // ---- Visibility ----

  // How a mark shows with what is worn: "visible", "partly" (seen through, or a big mark that shows in part) or "hidden".
  function showing(m, zones) {
    const state = zones[zoneOf(m)] || "covered";
    if (state === "bare") return "visible";
    if (state === "sheer") return "partly";
    if (state === "partly") return m.size === "large" ? "visible" : "hidden";
    return "hidden";
  }

  function visibility(state, wardrobe) {
    const zones = wardrobe ? ClothingWear.exposure(wardrobe) : {};
    return state.list.map((m) => ({ mark: m, showing: wardrobe ? showing(m, zones) : "hidden" }));
  }

  // The visible marks as the appearance module wants them: [{ kind, size, facial, faded }].
  function forAssess(state, wardrobe) {
    if (!state || !wardrobe) return [];
    return visibility(state, wardrobe).filter((v) => v.showing !== "hidden").map(({ mark }) => ({
      kind: mark.kind, size: mark.size || "small", facial: mark.kind === "piercing" && MARK_SPOTS[mark.spot].zone === "face" && mark.spot !== "ears", faded: mark.faded || 0, id: mark.id,
    }));
  }

  // What the visible marks do to the impression in a milieu: { delta (points), tags: [{ id, strength }] }.
  function impression(visible, milieu) {
    const table = MARK_STANCE[milieu] || MARK_STANCE.street;
    const by = { tattooed: 0, pierced: 0, scarred: 0 };
    let sum = 0;
    for (const v of visible || []) {
      const row = table[v.facial ? "facial" : v.kind] || [0, 0, 0];
      const s = row[Math.max(0, MARK_SIZES.indexOf(v.size))] * (1 - (v.faded || 0) / 100);
      sum += s;
      const tag = v.kind === "tattoo" ? "tattooed" : v.kind === "piercing" ? "pierced" : v.kind === "scar" ? "scarred" : null;
      if (tag) by[tag] += s;
    }
    const delta = clamp(sum * MARK_IMPRESSION.pointsPerStance, MARK_IMPRESSION.min, MARK_IMPRESSION.max);
    const tags = Object.keys(by).filter((t) => by[t] <= -0.25).map((t) => ({ id: t, strength: Math.round(clamp(-by[t], 0, 1) * 100) / 100 }));
    return { delta: Math.round(delta * 10) / 10, tags };
  }

  // The hero's own feelings about what shows, only when the outfit or the place changed: regret where it costs, pride where it counts.
  function selfEvents(state, wardrobe, milieu) {
    if (!state || !wardrobe) return [];
    const table = MARK_STANCE[milieu] || MARK_STANCE.street;
    const out = [];
    for (const { mark, showing: s } of visibility(state, wardrobe)) {
      if (s === "hidden" || mark.kind === "birthmark") continue;
      const row = table[mark.kind === "piercing" && MARK_SPOTS[mark.spot].zone === "face" && mark.spot !== "ears" ? "facial" : mark.kind] || [0, 0, 0];
      const stance = row[Math.max(0, MARK_SIZES.indexOf(mark.size || "small"))];
      if (mark.feeling <= -30 && stance < 0 && milieu !== "private") out.push({ type: "shame", intensity: 1, reason: `regrets the visible ${mark.kind}` });
      else if (mark.feeling >= 40 && stance > 0) out.push({ type: "pride", intensity: 1, reason: `proud of the visible ${mark.kind}` });
    }
    return out.slice(0, 1);
  }

  // ---- Drawing the marks of a new hero ----

  const pickW = (rng, pairs) => { const total = pairs.reduce((a, [, w]) => a + w, 0); let r = rng.next() * total; for (const [v, w] of pairs) { r -= w; if (r <= 0) return v; } return pairs[pairs.length - 1][0]; };

  function newMark(state, fields) {
    const m = Object.assign({ id: "m" + state.nextId++, kind: "tattoo", spot: "forearms", side: null, size: "small", motif: null, why: null, cause: null, atMs: 0, state: "healed", healUntil: null, inflamedUntil: null, tendedDay: null, feeling: 0, faded: 0, lasered: [] }, fields);
    state.list.push(m);
    return m;
  }

  function sideFor(rng, zone) { return hasSides(zone) ? rng.pick(["left", "right", "left", "right", "both"]) : "centre"; }

  // The marks a hero has at the start: drawn from age, presentation, means, job and the seed. opts = { age, presentation, means, job, clockMs, declared (list or null) }.
  function drawInitial(rng, opts) {
    const r = rng.fork("marks");
    const o = Object.assign({ age: 30, presentation: "mixed", means: "modest", job: "none", clockMs: 0, declared: null }, opts);
    const s = create();
    const ago = (years) => o.clockMs - Math.round(years * 365 * DAY);
    if (r.chance(MARK_ALLERGY.chance)) s.allergy = "nickel";
    if (o.declared) {
      for (const d of o.declared) {
        const m = newMark(s, Object.assign({}, d, { atMs: ago(r.range(1, Math.max(1.5, Math.min(12, o.age - 17)))), feeling: Math.round(r.range(-10, 60)) }));
        if (m.kind === "piercing" || m.kind === "tattoo") m.why = r.pick(MARK_WHY);
      }
      return s;
    }
    if (o.age >= 18) {
      let p = 0.12 * (o.age < 35 ? 1.8 : o.age < 50 ? 1 : 0.6);
      if (["manual", "student"].includes(o.job)) p *= 1.4; else if (o.job === "office") p *= 0.6;
      if (o.means === "wealthy") p *= 0.7;
      if (r.chance(Math.min(0.6, p))) {
        const n = pickW(r, [[1, 0.6], [2, 0.28], [3, 0.12]]);
        for (let i = 0; i < n; i++) {
          const spot = pickW(r, [["forearms", 3], ["upperArms", 3], ["shoulders", 2], ["calves", 1.5], ["back", 2], ["chest", 1.5], ["ankles", 1.2], ["hands", 0.3], ["neck", 0.4], ["thighs", 1]]);
          const size = pickW(r, [["small", 0.6], ["medium", 0.3], ["large", 0.1]]);
          if (s.list.some((m) => m.kind === "tattoo" && m.spot === spot)) continue;
          newMark(s, { kind: "tattoo", spot, side: sideFor(r, spot), size, motif: r.pick(MARK_MOTIFS), why: r.pick(MARK_WHY), atMs: ago(r.range(1, Math.max(1.5, Math.min(25, o.age - 17)))), feeling: Math.round(r.range(-40, 70)) });
        }
      }
    }
    const earP = o.presentation === "feminine" ? 0.55 : o.presentation === "mixed" ? 0.3 : 0.15;
    if (o.age >= 14 && r.chance(earP)) newMark(s, { kind: "piercing", spot: "ears", side: "both", why: r.pick(MARK_WHY), atMs: ago(r.range(1, Math.max(1.5, o.age - 12))), feeling: Math.round(r.range(0, 40)) });
    if (o.age >= 18 && r.chance(0.07)) newMark(s, { kind: "piercing", spot: r.pick(["nose", "eyebrow", "lip", "navel"]), side: "centre", why: r.pick(MARK_WHY), atMs: ago(r.range(1, 8)), feeling: Math.round(r.range(-20, 40)) });
    if (r.chance(0.12)) { const spot = r.pick(["forearms", "knees", "hands", "face", "thighs", "calves", "belly"]); newMark(s, { kind: "scar", spot, side: sideFor(r, spot), size: r.chance(0.8) ? "small" : "medium", cause: r.pick(["a childhood fall", "a kitchen accident", "an old injury", "a bicycle accident", "surgery"]), atMs: ago(r.range(1, Math.max(2, o.age - 5))), feeling: Math.round(r.range(-30, 10)) }); }
    if (r.chance(0.1)) { const spot = r.pick(["back", "shoulders", "thighs", "upperArms", "neck", "belly"]); newMark(s, { kind: "birthmark", spot, side: sideFor(r, spot), size: r.chance(0.7) ? "small" : "medium", atMs: ago(o.age), feeling: 0 }); }
    return s;
  }

  // The `marks` field of the first footer (what the setup states): a list of { kind, spot, side, size, motif }, cleaned; or null if absent.
  function parseInit(raw, age) {
    if (!Array.isArray(raw)) return null;
    const out = [];
    for (const d of raw.slice(0, 6)) {
      const f = cleanSpec(d);
      if (f && (age === undefined || age >= (f.kind === "tattoo" ? MARK_TATTOO.minAge : f.kind === "piercing" ? MARK_SPOTS[f.spot].minAge : 0))) out.push(f);
    }
    return out;
  }

  // One mark spec from the AI -> { kind, spot, side, size, motif } or null.
  function cleanSpec(d) {
    if (!d || typeof d !== "object") return null;
    const kind = typeof d.kind === "string" ? d.kind.trim().toLowerCase() : "";
    if (!MARK_KINDS.includes(kind)) return null;
    const spot = typeof d.spot === "string" ? d.spot.trim().replace(/\s+/g, "") : "";
    const size = MARK_SIZES.includes(String(d.size).toLowerCase()) ? String(d.size).toLowerCase() : "small";
    let side = typeof d.side === "string" && MARK_SIDES.includes(d.side.trim().toLowerCase()) ? d.side.trim().toLowerCase() : null;
    if (kind === "piercing") {
      const key = Object.keys(MARK_SPOTS).find((k) => k === spot.toLowerCase() || k === spot.toLowerCase() + "s");
      if (!key) return null;
      return { kind, spot: key, side: MARK_SPOTS[key].paired ? (side === "left" || side === "right" ? side : "both") : "centre", size: "small", motif: null };
    }
    const zone = MARK_ZONES.find((z) => z.toLowerCase() === spot.toLowerCase() || z.toLowerCase() === spot.toLowerCase() + "s" || zoneName(z).replace(/\s+/g, "").toLowerCase() === spot.toLowerCase());
    if (!zone) return null;
    side = hasSides(zone) ? (side || "left") : "centre";
    const motif = kind === "tattoo" ? (MARK_MOTIFS.find((m) => m === String(d.motif || "").trim().toLowerCase()) || "geometric pattern") : null;
    return { kind, spot: zone, side, size, motif, cause: kind === "scar" && typeof d.cause === "string" ? d.cause.trim().slice(0, 40) : null };
  }

  // ---- Actions of the footer ----

  const ACTIONS = { tattoo: "tattoo", piercing: "piercing", scar: "scar", tend: "tend", remove_piercing: "remove_piercing", take_out: "remove_piercing", laser: "laser", laser_session: "laser" };

  function parseActions(raw) {
    const actions = [];
    const ignored = [];
    for (const item of Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : []) {
      if (!item || typeof item !== "object") { ignored.push({ reason: "not an object" }); continue; }
      const name = ACTIONS[String(item.action || "").trim().toLowerCase().replace(/[\s-]+/g, "_")];
      if (!name) { ignored.push({ reason: "unknown action" }); continue; }
      if (actions.length >= MARK_MAX_ACTIONS) { ignored.push({ reason: "too many" }); continue; }
      if (["tattoo", "piercing", "scar"].includes(name)) {
        const spec = cleanSpec(Object.assign({}, item, { kind: name }));
        if (!spec) { ignored.push({ reason: "bad spot", action: name }); continue; }
        actions.push(Object.assign({ action: name }, spec, { why: typeof item.why === "string" ? item.why.trim().slice(0, 40) : null }));
      } else {
        const m = /^\[?\s*m(\d+)\s*\]?$/i.exec(String(item.mark || item.item || "").trim());
        const given = String(item.mark || item.item || "").trim();
        if (!m && !given) { ignored.push({ reason: "no mark", action: name }); continue; }
        actions.push({ action: name, mark: m ? "m" + m[1] : null }); // a description instead of an id: the app finds the only mark that fits
      }
    }
    return { actions, ignored };
  }

  const priceOf = (a, era) => {
    if (a.action === "tattoo") return Math.round(MARK_TATTOO.price[a.size] * 100 * era);
    if (a.action === "piercing") return Math.round(MARK_SPOTS[a.spot].price * (MARK_SPOTS[a.spot].paired && a.side === "both" ? 1.6 : 1) * 100 * era);
    return 0;
  };

  // Applies the actions. ctx = { place, shop (the kind of shop here or null), isOpen (ms) -> bool, clockMs, era, walletCents, age, adult, rng }.
  // Returns { state, results: [{ action, ok, reason, mark?, cents, minutes, label }], charges: [{ cents, kind, text }], notes, events }.
  function applyActions(s0, actions, ctx) {
    let s = s0;
    const results = [];
    const charges = [];
    const notes = [];
    const events = [];
    let spent = 0;
    const wallet = () => (Number.isFinite(ctx.walletCents) ? ctx.walletCents - spent : Infinity);
    const open = () => !ctx.isOpen || ctx.isOpen(ctx.clockMs);
    for (const a of actions || []) {
      const res = (ok, reason, extra) => results.push(Object.assign({ action: a.action, ok, reason, cents: 0, minutes: 0 }, extra || {}));
      const mutate = () => { if (s === s0) s = clone(s0); return s; };
      if (a.action === "tattoo" || a.action === "piercing") {
        const need = a.action === "tattoo" ? "tattoo" : "tattoo";
        if (ctx.shop !== need) { res(false, "no_studio"); continue; }
        if (!open()) { res(false, "closed"); continue; }
        const minAge = a.action === "tattoo" ? MARK_TATTOO.minAge : MARK_SPOTS[a.spot].minAge;
        if (ctx.age < minAge) { res(false, "too_young"); continue; }
        if (a.action === "piercing" && MARK_SPOTS[a.spot].adultOnly && !ctx.adult) { res(false, "too_young"); continue; }
        if (s.list.length >= MARK_MAX) { res(false, "full"); continue; }
        if (a.action === "tattoo" && s.list.some((m) => m.kind === "tattoo" && m.spot === a.spot && (m.side === a.side || m.side === "both" || a.side === "both") && m.size === "large")) { res(false, "occupied"); continue; }
        if (a.action === "piercing" && s.list.some((m) => m.kind === "piercing" && m.spot === a.spot && (m.side === a.side || m.side === "both" || a.side === "both"))) { res(false, "occupied"); continue; }
        const cents = priceOf(a, ctx.era);
        if (cents > wallet()) { res(false, "cannot_afford", { cents }); continue; }
        const n = mutate();
        const days = a.action === "tattoo" ? MARK_TATTOO.healDays[a.size] : MARK_SPOTS[a.spot].healDays;
        const m = newMark(n, { kind: a.action, spot: a.spot, side: a.side, size: a.size, motif: a.motif, why: a.why || null, atMs: ctx.clockMs, state: "healing", healUntil: ctx.clockMs + days * DAY, feeling: 30 });
        spent += cents;
        charges.push({ cents, kind: "body_mark", text: a.action === "tattoo" ? "a tattoo" : "a piercing" });
        const minutes = a.action === "tattoo" ? MARK_TATTOO.minutes[a.size] : MARK_SPOTS[a.spot].minutes;
        events.push({ type: "pain_sharp", intensity: a.action === "tattoo" ? MARK_TATTOO.pain[a.size] : 1 });
        notes.push(`The new ${a.action} (${label(m)}) will take about ${days} days to heal: it needs to be kept clean.`);
        res(true, null, { mark: m.id, cents, minutes, label: label(m) });
      } else if (a.action === "scar") {
        if (ctx.lastScarOk === false || (s.lastScarMs !== null && ctx.clockMs - s.lastScarMs < MARK_SCAR_GAP_DAYS * DAY)) { res(false, "too_soon"); continue; }
        if (s.list.length >= MARK_MAX) { res(false, "full"); continue; }
        const n = mutate();
        const m = newMark(n, { kind: "scar", spot: a.spot, side: a.side, size: a.size === "large" ? "medium" : a.size, cause: a.cause || "an injury", atMs: ctx.clockMs, state: "healing", healUntil: ctx.clockMs + 21 * DAY, feeling: -20 });
        n.lastScarMs = ctx.clockMs;
        res(true, null, { mark: m.id, label: label(m) });
      } else {
        const fits = { tend: (x) => x.state !== "healed", remove_piercing: (x) => x.kind === "piercing", laser: (x) => x.kind === "tattoo" };
        const only = a.mark ? [] : s.list.filter(fits[a.action] || (() => false));
        const m = a.mark ? s.list.find((x) => x.id === a.mark) : only.length === 1 ? only[0] : null;
        if (!m) { res(false, "unknown_mark"); continue; }
        if (a.action === "tend") {
          if (m.state === "healed") { res(false, "no_need", { mark: m.id, label: label(m) }); continue; }
          const n = mutate(); const t = n.list.find((x) => x.id === m.id);
          t.tendedDay = dayOf(ctx.clockMs);
          if (t.state === "inflamed") t.inflamedUntil = Math.min(t.inflamedUntil, ctx.clockMs + MARK_COMPLICATION.treatedDays * DAY);
          res(true, null, { mark: m.id, minutes: 5, label: label(m) });
        } else if (a.action === "remove_piercing") {
          if (m.kind !== "piercing") { res(false, "not_a_piercing", { mark: m.id, label: label(m) }); continue; }
          const n = mutate();
          n.list = n.list.filter((x) => x.id !== m.id);
          notes.push(`The piercing was taken out (${label(m)}): the hole will close in time.`);
          res(true, null, { mark: m.id, minutes: 2, label: label(m) });
        } else if (a.action === "laser") {
          if (m.kind !== "tattoo") { res(false, "not_a_tattoo", { mark: m.id, label: label(m) }); continue; }
          if (ctx.shop !== "clinic") { res(false, "no_clinic", { mark: m.id }); continue; }
          if (!open()) { res(false, "closed"); continue; }
          const last = m.lasered.length ? m.lasered[m.lasered.length - 1] : null;
          if (last !== null && ctx.clockMs - last < MARK_LASER.gapDays * DAY) { res(false, "too_soon", { mark: m.id, label: label(m) }); continue; }
          const cents = Math.round(MARK_LASER.price[m.size] * 100 * ctx.era);
          if (cents > wallet()) { res(false, "cannot_afford", { cents, label: label(m) }); continue; }
          const n = mutate(); const t = n.list.find((x) => x.id === m.id);
          const gain = ctx.rng ? Math.round(ctx.rng.range(MARK_LASER.fadePerSession[0], MARK_LASER.fadePerSession[1])) : 35;
          t.faded = Math.min(100, t.faded + gain);
          t.lasered.push(ctx.clockMs);
          spent += cents;
          charges.push({ cents, kind: "body_mark", text: "laser session" });
          events.push({ type: "pain_sharp", intensity: 1 });
          if (t.faded >= 100) { n.list = n.list.filter((x) => x.id !== t.id); notes.push("The tattoo is gone: the laser sessions have worked."); }
          else notes.push(`The laser session faded the tattoo (${label(t)}); another session is possible in about a month.`);
          res(true, null, { mark: m.id, cents, minutes: MARK_LASER.minutes[m.size], label: label(m) });
        }
      }
    }
    return { state: s, results, charges, notes, events };
  }

  // ---- Time ----

  // Healing and complications between two moments, a day at a time. rng decides the complications.
  function advance(s0, fromMs, toMs, rng) {
    if (!s0.list.some((m) => m.state !== "healed")) return { state: s0, notes: [], events: [] };
    const s = clone(s0);
    const notes = [];
    const events = [];
    const fromDay = dayOf(fromMs);
    const toDay = dayOf(toMs);
    for (let d = fromDay; d <= toDay; d++) {
      const ms = Math.max(fromMs, Math.min(toMs, d * DAY));
      for (const m of s.list) {
        if (m.state === "healing" && ms >= m.healUntil) { m.state = "healed"; notes.push(`The ${m.kind === "scar" ? "scar" : m.kind} has healed (${label(m)}).`); continue; }
        if (m.state === "inflamed" && ms >= m.inflamedUntil) { m.state = ms >= m.healUntil ? "healed" : "healing"; notes.push(`The inflammation of the ${m.kind} has gone down.`); continue; }
        if (m.state === "healing" && d > dayOf(m.atMs) && m.kind !== "scar") {
          const tended = m.tendedDay !== null && d - m.tendedDay <= 1;
          const p = MARK_COMPLICATION[m.kind] * (tended ? MARK_COMPLICATION.tendedFactor : 1);
          if (rng.chance(p)) { m.state = "inflamed"; m.inflamedUntil = ms + MARK_COMPLICATION.inflamedDays * DAY; notes.push(`The new ${m.kind} is inflamed: red, hot and sore (${label(m)}). Cleaning it would help.`); events.push({ type: "unpleasant_sensation", intensity: 1 }); }
        }
      }
    }
    return { state: s, notes, events };
  }

  // A hero allergic to nickel who wears cheap jewellery long enough gets a rash. Returns { state, notes, events }.
  function irritation(s0, wardrobe, minutes) {
    if (!s0.allergy || !wardrobe) return { state: s0, notes: [], events: [] };
    const cheap = Object.values(wardrobe.worn).filter((id, i, a) => a.indexOf(id) === i).map((id) => wardrobe.items[id]).filter((it) => CLOTHING_TYPE_BY_ID[it.type].family === "jewellery" && MARK_ALLERGY.cheapTiers.includes(it.tier) && it.fabric === "metal");
    const hours = minutes / 60;
    const level = clamp(s0.irritation + (cheap.length ? MARK_ALLERGY.perHour : -MARK_ALLERGY.decayPerHour) * hours, 0, 100);
    if (level === s0.irritation && s0.irritated === (level >= MARK_ALLERGY.from)) return { state: s0, notes: [], events: [] };
    const s = clone(s0);
    s.irritation = level;
    const notes = [];
    const events = [];
    if (level >= MARK_ALLERGY.from && !s.irritated && cheap.length) { s.irritated = true; notes.push(`The skin under the cheap ${CLOTHING_TYPE_BY_ID[cheap[0].type].name} is red and itches: the hero is allergic to cheap metal.`); events.push({ type: "unpleasant_sensation", intensity: 1 }); }
    if (level < MARK_ALLERGY.from * 0.5) s.irritated = false;
    return { state: s, notes, events };
  }

  // ---- Prompt ----

  // ---- Piercing jewellery ----

  // The places the hero is pierced: "ears:left", "ears:right", "nose"... (a healing piercing counts).
  function piercedSpots(s) {
    const out = [];
    for (const m of (s && s.list) || []) {
      if (m.kind !== "piercing") continue;
      if (MARK_SPOTS[m.spot].paired) { if (m.side !== "right") out.push(m.spot + ":left"); if (m.side !== "left") out.push(m.spot + ":right"); } else out.push(m.spot);
    }
    return out;
  }
  // Keeps the wardrobe in line with the piercings. Sets `wardrobe.pierced` (the wear rule reads it), takes off worn jewels whose
  // piercing is gone, and with opts.starter gives each pierced spot its jewel when the hero owns none (the studio's first one).
  // opts.prune also drops owned jewels that need a piercing the hero has not (used once, at the start). Returns { wardrobe, notes }.
  function syncJewellery(marks, wardrobe, rng, opts) {
    const o = Object.assign({ starter: false, prune: false }, opts);
    const w = clone(wardrobe);
    const spots = piercedSpots(marks);
    const has = (spot) => spots.some((x) => x === spot || x.startsWith(spot + ":"));
    const notes = [];
    w.pierced = spots;
    for (const id of Object.keys(w.items)) {
      const t = CLOTHING_TYPE_BY_ID[w.items[id].type];
      if (!t.pierce || has(t.pierce)) continue;
      if (o.prune) {
        const c = w.containers[w.items[id].loc];
        if (c) c.items = c.items.filter((x) => x !== id);
        for (const slot of Object.keys(w.worn)) if (w.worn[slot] === id) delete w.worn[slot];
        delete w.items[id];
      } else if (w.items[id].loc === "worn") {
        for (const slot of Object.keys(w.worn)) if (w.worn[slot] === id) delete w.worn[slot]; // taken out: no time, no place needed
        w.items[id].loc = "c_drawers";
        w.containers.c_drawers.items.push(id);
        notes.push(`The ${t.name} was taken out: nothing is pierced there any more.`);
      }
    }
    if (o.starter) {
      for (const spot of Object.keys(MARK_SPOT_JEWEL)) {
        const typeId = MARK_SPOT_JEWEL[spot];
        const t = CLOTHING_TYPE_BY_ID[typeId];
        if (!has(spot) || Object.values(w.items).some((it) => it.type === typeId)) continue;
        if (t.occupies.some((s) => w.worn[s])) continue;
        const item = Clothing.makeItem(rng.fork("jewel|" + spot), typeId, { means: w.profile.means, physique: w.physique, id: "i" + w.nextId++, tier: "budget" });
        item.defects = [];
        w.items[item.id] = item;
        item.loc = "c_drawers";
        w.containers.c_drawers.items.push(item.id);
        Clothing.wearInto(w, item.id);
        notes.push(`The hero got a ${t.name} with the piercing.`);
      }
    }
    return { wardrobe: w, notes };
  }

  // ctx = { marks, wardrobe, place, shop (kind), clockMs, year, currency, age, adult, isOpen }
  function block(ctx) {
    const s = ctx.marks;
    if (!s) return "";
    const lines = ["# Marks on the body (computed by the app: facts to respect)"];
    const vis = ctx.wardrobe ? visibility(s, ctx.wardrobe) : s.list.map((mark) => ({ mark, showing: "visible" }));
    const group = (st) => vis.filter((v) => v.showing === st).slice(0, 6).map((v) => label(v.mark));
    const shown = group("visible");
    const partly = group("partly");
    const hidden = group("hidden");
    if (!s.list.length) lines.push("The hero has no tattoo, piercing, scar or birthmark.");
    else {
      if (shown.length) lines.push("Visible now: " + shown.join("; ") + ".");
      if (partly.length) lines.push("Partly visible (seen through the clothes): " + partly.join("; ") + ".");
      if (hidden.length) lines.push("Hidden under the clothes (the hero knows them): " + hidden.join("; ") + ".");
    }
    if (s.allergy) lines.push("The hero is allergic to cheap metal jewellery.");
    const era = Money.eraFactor(ctx.year);
    const cur = ctx.currency;
    if (ctx.shop === "tattoo") {
      const open = ctx.isOpen ? ctx.isOpen(ctx.clockMs) : true;
      if (open) lines.push(`In the studio, tattoo: small ${Money.fmt(Math.round(MARK_TATTOO.price.small * 100 * era), cur)}, medium ${Money.fmt(Math.round(MARK_TATTOO.price.medium * 100 * era), cur)}, large ${Money.fmt(Math.round(MARK_TATTOO.price.large * 100 * era), cur)}; piercing from ${Money.fmt(Math.round(MARK_SPOTS.ears.price * 100 * era), cur)} (spots: ears, nose, lip, eyebrow, navel${ctx.adult ? ", nipple" : ""}). To get one, use the footer "marks" (tattoo or piercing, spot, side, size, motif); 18 or older for all but the ears. A new piercing comes with its first jewel.`);
    } else if (ctx.shop === "clinic") {
      if (!ctx.isOpen || ctx.isOpen(ctx.clockMs)) lines.push(`In the clinic, laser removal of a tattoo: ${Money.fmt(Math.round(MARK_LASER.price.small * 100 * era), cur)} to ${Money.fmt(Math.round(MARK_LASER.price.large * 100 * era), cur)} a session, one session a month at most (footer "marks": laser, mark id).`);
    }
    lines.push(
      "Rules for the marks:",
      "- The hero has only the marks above. Never invent a tattoo, a piercing, a scar or a birthmark; a new tattoo or piercing is only given in a studio, through the footer \"marks\", in the very paragraph where it is done (the app refuses it once the hero has left the studio).",
      "- A scar may be reported (action scar, spot, cause) only after a real, lasting injury in the story, and not more than once in five days.",
      "- A mark that is still healing needs care: tend it (action tend, mark id) or risk an infection.",
    );
    return lines.join("\n");
  }

  const jsonFields = ', "marks": []';
  const formatLines = [
    "- marks: changes to the marks on the body ([] if none). action is tattoo (spot among " + MARK_ZONES.join(", ") + "; side left, right or both; size small, medium or large; motif among " + MARK_MOTIFS.join(", ") + "; a studio), piercing (spot among " + Object.keys(MARK_SPOTS).join(", ") + "; a studio), scar (spot, cause), tend (mark: the id such as m1, for a healing mark), remove_piercing (mark) or laser (mark; a clinic). Report a tattoo or a piercing in the very paragraph where it is done: the app accepts it only while the hero is in the studio, so a later paragraph (back home) is too late.",
  ];
  const initJsonFields = ', "marks": []';
  const initFormatLines = ["- marks: only the tattoos, piercings, scars or birthmarks that the setup description states about the hero: each {\"kind\", \"spot\", \"side\", \"size\", \"motif\"}; [] if the description says there are none; leave the field out if it says nothing."];

  // The refusals as sentences, for the next turn.
  function refusalsToPrompt(results) {
    const text = {
      no_studio: "The hero is not in a tattoo studio: nothing was done.", closed: "The place is closed: nothing was done.", too_young: "The hero is too young for that: it was refused.",
      full: "There is no room for another mark.", occupied: "That spot already has a mark there: it was refused.", cannot_afford: "The hero could not afford it: nothing was done.",
      too_soon: "That is too soon: the hero has to wait.", unknown_mark: "There is no such mark.", no_need: "That mark does not need care.", not_a_piercing: "That is not a piercing.", unknown_spot: "That spot cannot be pierced.",
      not_a_tattoo: "That is not a tattoo.", no_clinic: "The hero is not in a clinic: nothing was done.",
    };
    return (results || []).filter((r) => !r.ok).slice(0, 4).map((r) => text[r.reason] || "That could not be done.");
  }

  // ---- Saves and view ----

  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || raw.version !== 1 || !Array.isArray(raw.list)) return null;
    const int = (x) => (Number.isFinite(x) && Math.abs(x) < 1e15 ? Math.round(x) : null);
    const s = { version: 1, list: [], nextId: int(raw.nextId), allergy: raw.allergy === "nickel" ? "nickel" : null, irritation: clamp(Number(raw.irritation) || 0, 0, 100), irritated: !!raw.irritated, lastScarMs: raw.lastScarMs === null ? null : int(raw.lastScarMs) };
    if (s.nextId === null || s.nextId < 1 || raw.list.length > MARK_MAX) return null;
    if (raw.lastScarMs !== null && s.lastScarMs === null) return null;
    const ids = new Set();
    for (const m of raw.list) {
      if (!m || typeof m !== "object" || !MARK_KINDS.includes(m.kind) || !/^m\d+$/.test(m.id) || ids.has(m.id)) return null;
      ids.add(m.id);
      const zone = m.kind === "piercing" ? (MARK_SPOTS[m.spot] ? MARK_SPOTS[m.spot].zone : null) : MARK_ZONES.includes(m.spot) ? m.spot : null;
      if (!zone || !MARK_SIZES.includes(m.size) || !["healed", "healing", "inflamed"].includes(m.state) || int(m.atMs) === null) return null;
      if (m.kind === "tattoo" && !MARK_MOTIFS.includes(m.motif)) return null;
      s.list.push({
        id: m.id, kind: m.kind, spot: m.spot, side: MARK_SIDES.includes(m.side) ? m.side : null, size: m.size, motif: m.kind === "tattoo" ? m.motif : null,
        why: typeof m.why === "string" ? m.why.slice(0, 40) : null, cause: typeof m.cause === "string" ? m.cause.slice(0, 40) : null, atMs: int(m.atMs), state: m.state,
        healUntil: m.healUntil === null ? null : int(m.healUntil), inflamedUntil: m.inflamedUntil === null ? null : int(m.inflamedUntil), tendedDay: m.tendedDay === null ? null : int(m.tendedDay),
        feeling: clamp(Number(m.feeling) || 0, -100, 100), faded: clamp(Number(m.faded) || 0, 0, 100), lasered: Array.isArray(m.lasered) ? m.lasered.map(int).filter((x) => x !== null).slice(0, 12) : [],
      });
    }
    return s;
  }

  // For the Marks lines of the Clothes panel: [{ label, showing }].
  function panel(s, wardrobe) {
    if (!s) return [];
    return visibility(s, wardrobe).map((v) => ({ label: label(v.mark), showing: v.showing }));
  }

  function debugText(s, wardrobe, clockMs) {
    if (!s) return "MARKS\nnone";
    return ["MARKS" + (s.allergy ? "  allergy " + s.allergy + `  irritation ${Math.round(s.irritation)}` : ""), ...visibility(s, wardrobe).map((v) => `${v.mark.id} ${v.mark.kind} ${v.mark.spot} ${v.mark.size} ${v.showing} ${v.mark.state} feeling ${v.mark.feeling} faded ${v.mark.faded}  ${label(v.mark)}`)].join("\n");
  }

  return {
    create, label, zoneOf, showing, visibility, forAssess, impression, selfEvents, drawInitial, parseInit, cleanSpec, parseActions, applyActions, advance, irritation, piercedSpots, syncJewellery,
    block, jsonFields, formatLines, initJsonFields, initFormatLines, refusalsToPrompt, sanitize, panel, debugText, priceOf,
  };
})();
