// Upkeep and damage of the clothes (docs/DESIGN-clothing.md §4, milestone C7): laundry, drying, ironing, repair, cleaning,
// dry-cleaning and throwing away are TIME TASKS; wear and tear is rolled by the app, never by the AI.
// Pure logic on the wardrobe (copy-on-write, like ClothingWear). Depends on clothing.js, clothing-wear.js, clothing-data.js.
//
//   perform(w, task, ids, opts)   starts or does a task; { ok, state, minutes, reason, cost, results, failed }
//   advanceTasks(w, clockMs)      finishes the machine tasks that are due; { state, finished }
//   damage(w, rng, opts)          wear and tear of what is worn during `minutes`; { state, events, destroyed }
//   discard(w, id, opts)          throws a garment away
//   ensureContainers(w)           adds the washing machine and the drying rack to a wardrobe that lacks them (old saves)
//
// Simplifications until the shops of C8: a garment given to the dry cleaner is back in the wardrobe at home when it is done; the
// cost of a task is returned (`cost`) but nothing is charged until the money module exists.

const CLOTHING_CARE_TASKS = ["wash", "hand_wash", "tumble", "iron", "repair", "clean", "dry_clean", "pro_repair"];

const CLOTHING_CARE = {
  wash: { max: 8, hands: 4, perItem: 0.6, delayMin: 95 },
  hand_wash: { max: 2, hands: 4, perItem: 10 },
  tumble: { max: 8, hands: 3, perItem: 0.4, delayMin: 70, minWet: 20 },
  iron: { minWrinkle: 15, base: 3, perDress: 1.4, maxWet: 40 },
  clean: { perItem: 4, cleanBy: 35, smellBy: 30, stainChance: 0.65, scuffChance: 0.7 },
  dry_clean: { max: 6, hands: 4, perItem: 1, delayMin: 2880, kinds: ["shop", "street"], base: 4, priceShare: 0.18 },
  // The tailor and the cobbler (C8): what they mend, what they alter, the delay and the price.
  pro_repair: { max: 4, hands: 4, perItem: 2, delayMin: 4320, base: 6, priceShare: 0.15, perDefect: 4, alter: 10, tailor: ["broken_zip", "small_hole", "split_seam", "missing_button", "loose_thread"], cobbler: ["worn_heel", "torn_sole", "scuffed"], alterMax: 2 },
  // What a needle does at home, in minutes; the rest needs a tailor, a cobbler (C8).
  repairable: { loose_thread: 4, missing_button: 8, small_hole: 22, split_seam: 28, scuffed: 8 },
  specialist: ["broken_zip", "worn_heel", "torn_sole"],
  washWrinkle: 40, washWrinkleEasy: 15, tumbleWrinkle: 10, shrinkChance: 0.45,
  // Wear and tear: chance per hour = base x (1 + wearUp x how far past 40 % of its life) x fit x posture x flawed.
  damage: { base: 0.0008, wearUp: 12, fitMult: { "too small": 4, snug: 1.5 }, flawed: 1.4, posture: { lying: 0.1, sitting: 0.3, standing: 0.6, walking: 1, active: 2.5 }, destroyFrom: 1, destroyPerHour: 0.02 },
};

const ClothingCare = (() => {
  const C = CLOTHING_CARE;
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const round1 = (x) => Math.round(x * 10) / 10;
  const typeOf = (it) => CLOTHING_TYPE_BY_ID[it.type];
  const HOME = "c_machine";

  function ensureContainers(w) {
    if (CLOTHING_HOME_CONTAINERS.every((c) => w.containers[c.id])) return w;
    const next = clone(w);
    for (const c of CLOTHING_HOME_CONTAINERS) if (!next.containers[c.id]) next.containers[c.id] = { ...c, place: c.place || "home", items: [] };
    return next;
  }

  const fail = (state, reason, extra) => Object.assign({ ok: false, state, minutes: 0, reason, cost: 0, results: [], failed: [] }, extra || {});
  const atHome = (place) => ClothingWear.placeKey(place) === "home";

  const moveTo = (next, id, dest) => {
    const it = next.items[id];
    const from = next.containers[it.loc];
    if (from) from.items = from.items.filter((x) => x !== id);
    next.containers[dest].items.push(id);
    it.loc = dest;
  };

  // Why a garment cannot be given a task now, or null. `need` = where the task has to happen.
  function blocked(w, id, place) {
    const it = w.items[id];
    if (!it) return "unknown_item";
    if (it.loc === "worn") return "worn_item";
    if (it.task) return "busy";
    if (!ClothingWear.reachable(w, w.containers[it.loc], place)) return "unreachable";
    return null;
  }

  function dueMs(opts, minutes) { return (opts.clockMs || 0) + minutes * 60000; }

  // Does a task on a list of garments. opts = { place, clockMs, rng }. Garments that cannot be handled are listed in `failed`
  // ({ id, reason }) and the others are done: ok is true only when all were.
  function perform(w0, task, ids, opts) {
    const o = Object.assign({ place: null, clockMs: 0, rng: null, budget: Infinity, shop: null }, opts); // budget: what the hero can pay, in the units of the item prices
    if (!CLOTHING_CARE_TASKS.includes(task)) return fail(w0, "unknown_task");
    const list = [...new Set(ids)];
    if (!list.length) return fail(w0, "unknown_item");
    const spec = C[task] || {};
    if (spec.max && list.length > spec.max) return fail(w0, "too_many", { max: spec.max });
    const home = atHome(o.place);
    if (["wash", "hand_wash", "tumble", "iron", "repair"].includes(task) && !home) return fail(w0, "wrong_place", { needs: "home" });
    if (task === "pro_repair" && !["tailor", "cobbler"].includes(o.shop)) return fail(w0, "wrong_place", { needs: "a tailor or a cobbler" });
    if (task === "dry_clean" && (!o.place || !C.dry_clean.kinds.includes(o.place.kind))) return fail(w0, "wrong_place", { needs: "a dry cleaner" });
    const next = ensureContainers(w0) === w0 ? clone(w0) : ensureContainers(w0);
    const failed = [];
    const done = [];
    let minutes = spec.hands || 0;
    let cost = 0;
    const doneMs = spec.delayMin ? dueMs(o, spec.delayMin) : 0;
    for (const id of list) {
      const why = blocked(next, id, o.place);
      if (why) { failed.push({ id, reason: why }); continue; }
      const it = next.items[id];
      const t = typeOf(it);
      let reason = null;
      switch (task) {
        case "wash":
          if (t.care === "wipe") reason = "care_label";
          else if (it.cleanliness >= 95 && (it.smell || 0) < 10 && !(it.wet > 0)) reason = "no_need";
          else if (next.containers[HOME].items.length >= next.containers[HOME].capacity) reason = "full";
          else {
            if (t.care === "dry" && o.rng && o.rng.chance(C.shrinkChance) && t.family !== "shoes" && it.size > 0) it.size -= 1; // a dry-clean-only garment in the machine
            moveTo(next, id, HOME);
            it.task = { kind: "wash", doneMs };
            minutes += C.wash.perItem;
          }
          break;
        case "tumble":
          if (t.care === "dry" || t.care === "wipe") reason = "care_label";
          else if (!(it.wet >= C.tumble.minWet)) reason = "not_wet";
          else if (it.loc !== HOME && next.containers[HOME].items.length >= next.containers[HOME].capacity) reason = "full";
          else {
            if (it.fabric === "wool" && o.rng && o.rng.chance(C.shrinkChance) && it.size > 0) it.size -= 1;
            if (it.loc !== HOME) moveTo(next, id, HOME);
            it.task = { kind: "tumble", doneMs };
            minutes += C.tumble.perItem;
          }
          break;
        case "hand_wash":
          if (t.care === "wipe") reason = "care_label";
          else if (it.cleanliness >= 95 && (it.smell || 0) < 10) reason = "no_need";
          else { it.cleanliness = 100; it.smell = 0; it.wet = 80; it.wrinkle = t.iron ? Math.min(100, it.wrinkle + C.washWrinkleEasy) : it.wrinkle; minutes += C.hand_wash.perItem; }
          break;
        case "iron":
          if (!t.iron) reason = "no_need";
          else if (it.wrinkle < C.iron.minWrinkle) reason = "no_need";
          else if ((it.wet || 0) >= C.iron.maxWet) reason = "wet";
          else { it.wrinkle = 0; minutes += C.iron.base + C.iron.perDress * (t.dress || 0); }
          break;
        case "repair": {
          const fix = it.defects.filter((d) => C.repairable[d] !== undefined);
          if (!fix.length) reason = it.defects.some((d) => C.specialist.includes(d)) ? "needs_specialist" : "no_need";
          else { for (const d of fix) minutes += C.repairable[d]; it.defects = it.defects.filter((d) => !fix.includes(d)); }
          break;
        }
        case "clean": {
          const stained = it.defects.includes("small_stain");
          const scuffed = it.defects.includes("scuffed");
          if (it.cleanliness >= 90 && (it.smell || 0) < 15 && !stained && !scuffed) reason = "no_need";
          else {
            it.cleanliness = Math.min(100, it.cleanliness + C.clean.cleanBy);
            it.smell = Math.max(0, (it.smell || 0) - C.clean.smellBy);
            if (stained && (!o.rng || o.rng.chance(C.clean.stainChance))) it.defects = it.defects.filter((d) => d !== "small_stain");
            if (scuffed && t.family === "shoes" && (!o.rng || o.rng.chance(C.clean.scuffChance))) { it.defects = it.defects.filter((d) => d !== "scuffed"); it.cleanliness = 100; }
            minutes += C.clean.perItem;
          }
          break;
        }
        case "dry_clean":
          if (t.care === "wipe") reason = "care_label";
          else {
            const itemCost = C.dry_clean.base + Math.round(it.price * C.dry_clean.priceShare);
            if (cost + itemCost > o.budget) { reason = "cannot_afford"; break; }
            it.task = { kind: "dry_clean", doneMs, away: true }; minutes += C.dry_clean.perItem; cost += itemCost;
          }
          break;
        case "pro_repair": {
          const P = C.pro_repair;
          const fixable = P[o.shop];
          const fix = it.defects.filter((d) => fixable.includes(d));
          const sizeKind = CLOTHING_FAMILIES[t.family].sizeKind;
          const delta = o.shop === "tailor" && !["one", "shoe"].includes(sizeKind) ? it.size - w0.physique.sizes[sizeKind] : 0;
          const alter = delta !== 0 && Math.abs(delta) <= P.alterMax;
          if (o.shop === "cobbler" && t.family !== "shoes") { reason = "no_need"; break; }
          if (!fix.length && !alter) { reason = "no_need"; break; }
          const itemCost = P.base + Math.round(it.price * P.priceShare) + P.perDefect * fix.length + (alter ? P.alter : 0);
          if (cost + itemCost > o.budget) { reason = "cannot_afford"; break; }
          it.task = { kind: "pro_repair", doneMs, away: true, fix, size: alter ? w0.physique.sizes[sizeKind] : null };
          minutes += P.perItem; cost += itemCost;
          break;
        }
        default: reason = "unknown_task";
      }
      if (reason) failed.push({ id, reason }); else done.push(id);
    }
    if (!done.length) return fail(w0, failed[0] ? failed[0].reason : "no_need", { failed, results: failed.map((f) => ({ id: f.id, ok: false, reason: f.reason })) });
    return {
      ok: failed.length === 0, state: next, minutes: round1(minutes), reason: failed.length ? failed[0].reason : null, cost,
      results: [...done.map((id) => ({ id, ok: true })), ...failed.map((f) => ({ id: f.id, ok: false, reason: f.reason }))], failed, readyMs: doneMs || null,
    };
  }

  // Finishes the tasks that are due at `clockMs`. Washing leaves the garments clean, soaked and creased in the machine;
  // tumble drying leaves them dry; the dry cleaner gives them back clean and pressed in the wardrobe at home.
  function advanceTasks(w, clockMs) {
    const due = Object.keys(w.items).filter((id) => w.items[id].task && w.items[id].task.doneMs <= clockMs);
    if (!due.length) return { state: w, finished: [] };
    const next = ensureContainers(w) === w ? clone(w) : ensureContainers(w);
    const finished = [];
    for (const id of due) {
      const it = next.items[id];
      const t = typeOf(it);
      const kind = it.task.kind;
      if (kind === "wash") { it.cleanliness = 100; it.smell = 0; it.wet = 100; it.wrinkle = t.iron ? Math.min(100, it.wrinkle + C.washWrinkle) : Math.min(100, it.wrinkle + C.washWrinkleEasy); }
      else if (kind === "tumble") { it.wet = 0; it.wrinkle = Math.min(100, it.wrinkle + (t.iron ? C.tumbleWrinkle : 0)); }
      else if (kind === "dry_clean" || kind === "pro_repair") {
        if (kind === "dry_clean") { it.cleanliness = 100; it.smell = 0; it.wet = 0; it.wrinkle = 0; }
        else { it.defects = it.defects.filter((d) => !it.task.fix.includes(d)); if (it.task.size !== null && it.task.size !== undefined) it.size = it.task.size; }
        const home = t.family === "shoes" ? "c_shoes" : "c_wardrobe";
        const dest = next.containers[home].items.length < next.containers[home].capacity ? home : "c_floor";
        moveTo(next, id, dest);
      }
      delete it.task;
      finished.push({ id, kind });
    }
    return { state: next, finished };
  }

  // Throws a garment away: it is gone for good. It must not be worn, in a task, or out of reach.
  function discard(w, id, opts) {
    const o = Object.assign({ place: null }, opts);
    const why = blocked(w, id, o.place);
    if (why) return fail(w, why);
    const next = clone(w);
    const it = next.items[id];
    next.containers[it.loc].items = next.containers[it.loc].items.filter((x) => x !== id);
    delete next.items[id];
    return { ok: true, state: next, minutes: 1, reason: null, cost: 0, results: [{ id, ok: true }], failed: [] };
  }

  // Wear and tear of what is worn during `minutes` (opts: { minutes, posture }): a loose thread, a button, a hole, a split
  // seam, a worn heel, a torn sole, and at the end of its life the garment falls apart. Returns { state, events, destroyed }:
  // events = [{ id, defect, label }], destroyed = [{ id, label }]. The state is the same object when nothing happens.
  function damage(w, rng, opts) {
    const o = Object.assign({ minutes: 0, posture: "standing" }, opts);
    const D = C.damage;
    const hours = o.minutes / 60;
    if (!(hours > 0)) return { state: w, events: [], destroyed: [], lost: [] };
    const posture = D.posture[o.posture] ?? 0.6;
    let next = null;
    const events = [];
    const destroyed = [];
    const lost = [];
    const ids = [...new Set(Object.values(w.worn))].sort();
    for (const id of ids) {
      const it = w.items[id];
      const t = typeOf(it);
      const wf = it.durability > 0 ? it.wearHours / it.durability : 1;
      const fit = Clothing.fit(it, w.physique).label;
      const rate = D.base * (1 + D.wearUp * Math.min(1, Math.max(0, wf - 0.4))) * (D.fitMult[fit] || 1) * posture * (it.defects.length ? D.flawed : 1);
      const label = Clothing.label(it);
      if (t.family === "jewellery" && rng.chance(1 - Math.exp(-MARK_LOSS.perHour * (MARK_LOSS.posture[o.posture] ?? 0.6) * hours))) { // it slips off, the chain breaks...
        next = next || clone(w);
        for (const s of t.occupies) delete next.worn[s];
        delete next.items[id];
        lost.push({ id, label, meaning: it.meaning || null });
        continue;
      }
      const ruin = wf >= D.destroyFrom ? Math.min(0.95, 1 - Math.exp(-D.destroyPerHour * (wf - D.destroyFrom + 0.2) * posture * hours)) : 0;
      if (ruin > 0 && rng.chance(ruin)) {
        next = next || clone(w);
        for (const s of t.occupies) delete next.worn[s];
        delete next.items[id];
        destroyed.push({ id, label });
        continue;
      }
      if (!rng.chance(1 - Math.exp(-rate * hours))) continue;
      const pool = CLOTHING_DEFECTS.filter((d) => d.families.includes(t.family) && !it.defects.includes(d.id) && wf >= d.from * 0.5 && d.id !== "faded" && d.id !== "pilled" && d.id !== "stretched" && d.id !== "small_stain");
      if (!pool.length) continue;
      const pick = rng.pick(pool);
      next = next || clone(w);
      next.items[id].defects.push(pick.id);
      events.push({ id, defect: pick.id, label: Clothing.label(w.items[id]), what: pick.label });
    }
    return { state: next || w, events, destroyed, lost };
  }

  // How long until a task is done, in words: "a few minutes", "about an hour", "about 2 hours", "a couple of days".
  function readyIn(task, clockMs) {
    const min = Math.max(0, Math.round((task.doneMs - clockMs) / 60000));
    if (min <= 5) return "a few minutes";
    if (min < 50) return "about " + Math.round(min / 5) * 5 + " minutes";
    if (min < 75) return "about an hour";
    if (min < 105) return "about an hour and a half";
    if (min < 36 * 60) return "about " + Math.round(min / 60) + " hours";
    return "about " + Math.round(min / 1440) + " days";
  }

  return { perform, advanceTasks, discard, damage, ensureContainers, readyIn, blocked };
})();
