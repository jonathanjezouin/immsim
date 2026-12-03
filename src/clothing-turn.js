// One turn of clothes (docs/DESIGN-clothing.md, milestone C6): puts together what the clothing modules do during a turn.
// Pure logic (no DOM, no AI call); the game calls `run` once per turn. Depends on body.js, clothing-protocol.js,
// clothing-comfort.js, weather.js, appearance.js.
//
// Order of a turn:
//   1. the clothing actions of the footer marked "before" (the default) are applied, at the place where the hero was
//      (or where the hero ended up, for what is out of reach at the first);
//   2. the relief of what was taken off is given to the body;
//   3. the activities are played through the body with the comfort of the clothes and the weather, and the wardrobe and
//      the looks (grooming, fitness) move on by the time really spent;
//   4. the events reported by the AI are applied;
//   5. the actions marked "after" are applied, and their relief given;
//   6. the events of the app: the pleasure of a relief, and the feelings about the appearance when the outfit or the
//      context has changed since last time.

const ClothingTurn = (() => {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const ACTIVE_OUTDOORS = ["walk", "exercise_light", "exercise_hard"];

  // The place of the hero for a segment of a turn that may change place. A walk or a run is outdoors, a ride is in transit;
  // otherwise the hero is where the turn began, except in the last segment, where the hero is where the turn ended.
  function placeForSegment(place0, place1, index, count, activity) {
    if (!place1 || Place.same(place0, place1)) return place0;
    if (ACTIVE_OUTDOORS.includes(activity)) return { kind: "street", name: "on the way" };
    if (activity === "transit") return { kind: "transit", name: "on the way" };
    return index < count - 1 ? place0 : place1;
  }

  // The posture that lasted longest in the turn (it decides how hard the clothes are worked).
  function dominantPosture(segments) {
    const by = {};
    for (const seg of segments || []) { const p = (CLOTHING_ACTIVITY[seg.activity] || CLOTHING_ACTIVITY.idle).posture; by[p] = (by[p] || 0) + (seg.minutes || 0); }
    return Object.keys(by).sort((a, b) => by[b] - by[a])[0] || "sitting";
  }

  // A signature of what is worn (and how it is adjusted): when it changes, the hero looks at themselves again.
  function outfitKey(w, contextId) {
    const ids = [...new Set(Object.values(w.worn))].sort();
    return contextId + "|" + ids.map((id) => id + JSON.stringify(w.items[id].adj || {})).join(",");
  }

  // inp = { body, wardrobe, sheet, place0, place1, climate, seed, clockMs, segments, events (clean, from BodyProtocol),
  //   actionsRaw (the `clothing` of the footer), rng, job, company, lastKey, options (for Body.integrate) }.
  // Returns { body (new), result (as Body.integrate, crossings merged), wardrobe, sheet, key, clothing: { actions, ignored,
  //   refusals, results, minutes, released, relief, appearance, events }, ambient }.
  function run(inp) {
    const place0 = inp.place0 || null;
    const place1 = inp.place1 || place0;
    const parsed = ClothingProtocol.parseActions(inp.actionsRaw);
    const before = parsed.actions.filter((a) => a.when !== "after");
    const after = parsed.actions.filter((a) => a.when === "after");
    const results = [];
    let minutes = 0;
    let released = 0;
    let body = Body.restore(Body.snapshot(inp.body));
    let relief = 0;

    // 0. what finished while the hero was elsewhere (the washing, the dry cleaner)
    const care = inp.rng.fork("care");
    const notes = [];
    const finished = [];
    const noteFinished = (list, w) => {
      const kinds = { wash: [], tumble: [], dry_clean: [], pro_repair: [] };
      for (const f of list) if (w.items[f.id]) kinds[f.kind].push(Clothing.label(w.items[f.id]));
      if (kinds.wash.length) notes.push(`The washing is done in the machine: ${kinds.wash.slice(0, 4).join(", ")}${kinds.wash.length > 4 ? " and more" : ""}, clean and soaked.`);
      if (kinds.tumble.length) notes.push(`The dryer is done: ${kinds.tumble.slice(0, 4).join(", ")}.`);
      if (kinds.pro_repair.length) notes.push(`The repair is done: ${kinds.pro_repair.slice(0, 4).join(", ")} ${kinds.pro_repair.length > 1 ? "are" : "is"} back at home.`);
      if (kinds.dry_clean.length) notes.push(`The dry cleaning is done: ${kinds.dry_clean.slice(0, 4).join(", ")} ${kinds.dry_clean.length > 1 ? "are" : "is"} back in the wardrobe at home.`);
    };
    const start = ClothingCare.advanceTasks(ClothingCare.ensureContainers(inp.wardrobe), inp.clockMs);
    finished.push(...start.finished);
    noteFinished(start.finished, start.state);

    // 1-2. before the activities
    const r1 = ClothingProtocol.applyActions(start.state, before, { place: place0, fallbackPlace: place1, clockMs: inp.clockMs, rng: care, budgetCents: inp.budgetCents, era: inp.era, shop: inp.shop0, online: inp.online });
    results.push(...r1.results);
    minutes += r1.minutes;
    released += r1.released;
    relief += ClothingComfort.applyRelief(body, r1.released).relieved;

    // 3. the activities
    const count = (inp.segments || []).length;
    const played = ClothingComfort.playTurn({
      body, wardrobe: r1.state, sheet: inp.sheet, segments: inp.segments, clockMs: inp.clockMs, rng: inp.rng, climate: inp.climate, seed: inp.seed,
      place: (i, seg) => placeForSegment(place0, place1, i, count, seg ? seg.activity : (inp.segments[i] || {}).activity),
      options: inp.options,
    });
    const result = played.result;
    const crossings = result.crossings.slice();

    // 4. the events of the AI
    const ev = Body.applyEvents(result.state, inp.events || [], result.clockMs);
    body = ev.state;
    crossings.push(...ev.crossings);

    // 5. after the activities (and what the machines finished meanwhile)
    const mid = ClothingCare.advanceTasks(played.wardrobe, result.clockMs);
    finished.push(...mid.finished);
    noteFinished(mid.finished, mid.state);
    const r2 = ClothingProtocol.applyActions(mid.state, after, { place: place1, fallbackPlace: place0, clockMs: result.clockMs, rng: care, budgetCents: Number.isFinite(inp.budgetCents) ? inp.budgetCents - r1.charges.reduce((a, c) => a + c.cents, 0) : undefined, era: inp.era, shop: inp.shop1, online: inp.online && Object.assign({}, inp.online, { offers: inp.online.offers.filter((o) => !r1.ordered.some((x) => x.sku === o.sku)) }) });
    notes.push(...r1.notes, ...r2.notes);
    results.push(...r2.results);
    minutes += r2.minutes;
    released += r2.released;
    const relief2 = ClothingComfort.applyRelief(body, r2.released);
    relief += relief2.relieved;

    // 5bis. wear and tear of what was worn during the turn: rolled by the app, told to the AI at the next turn
    const posture = dominantPosture(inp.segments);
    const dmg = ClothingCare.damage(r2.state, inp.rng.fork("damage"), { minutes: result.elapsedMinutes, posture });
    for (const e of dmg.events) notes.push(`The ${e.label} got ${e.what}.`);
    for (const d of dmg.destroyed) notes.push(`The ${d.label} fell apart: it is ruined and gone.`);
    for (const l of dmg.lost) notes.push(`The ${l.label} slipped off unnoticed and is lost${l.meaning === "heirloom" ? ": a family heirloom" : l.meaning === "gift" ? ": it was a gift" : ""}.`);

    // 6. the events of the app
    const wardrobe = dmg.state;
    const ambient = played.ambient;
    const context = Appearance.contextFor(place1, { job: inp.job, company: inp.company });
    const key = outfitKey(wardrobe, context.id);
    const appEvents = [];
    for (const l of dmg.lost) appEvents.push({ type: "setback", intensity: l.meaning === "heirloom" ? 3 : l.meaning === "gift" ? 2 : 1 });
    const reliefEvent = ClothingComfort.reliefEvent(relief); // `relief` is what the body actually relieved, as in ClothingComfort.applyRelief
    if (reliefEvent) appEvents.push({ type: reliefEvent.type, intensity: reliefEvent.intensity });
    let appearance = null;
    if (played.sheet) {
      const prof = ClothingComfort.profile(wardrobe, { ambient, activity: "idle", hero: body.hero });
      const assessment = Appearance.assess({ sheet: played.sheet, wardrobe, place: place1, job: inp.job, company: inp.company, thermal: prof.thermal, marks: Marks.forAssess(inp.marks, wardrobe) });
      const self = Appearance.selfView(played.sheet, assessment);
      // The hero reacts to a change of outfit or context, not to the very first look nor to the same look turn after turn.
      const changed = inp.lastKey !== null && inp.lastKey !== undefined && key !== inp.lastKey;
      appearance = { context: assessment.context, tags: assessment.tags.slice(0, 4), overall: assessment.overall, self: self.label, changed };
      if (changed) for (const e of Appearance.selfEvents(played.sheet, assessment).concat(Marks.selfEvents(inp.marks, wardrobe, assessment.milieu)).slice(0, 3)) appEvents.push({ type: e.type, intensity: e.intensity });
    }
    let appResult = null;
    if (appEvents.length) {
      appResult = Body.applyEvents(body, appEvents, result.clockMs);
      body = appResult.state;
      crossings.push(...appResult.crossings);
    }
    const merged = Object.assign({}, result, { state: body, crossings });
    return {
      body, result: merged, wardrobe, sheet: played.sheet, key, ambient,
      eventsJournal: { ai: ev.journal, app: appResult ? appResult.journal : null },
      clothing: {
        actions: parsed.actions.map((a) => ({ action: a.action, when: a.when })), ignored: parsed.ignored, results,
        refusals: results.filter((r) => !r.ok), minutes: Math.round(minutes * 10) / 10, released: Math.round(released * 10) / 10,
        relieved: Math.round(relief * 10) / 10, appearance, appEvents,
        cost: Math.round((r1.cost + r2.cost) * 100) / 100, charges: r1.charges.concat(r2.charges), bought: { before: r1.bought, after: r2.bought }, ordered: r1.ordered.concat(r2.ordered.filter((o) => !r1.ordered.some((x) => x.sku === o.sku))), finished, damage: { events: dmg.events, destroyed: dmg.destroyed, lost: dmg.lost }, notes,
      },
    };
  }

  return { run, placeForSegment, outfitKey, dominantPosture };
})();
