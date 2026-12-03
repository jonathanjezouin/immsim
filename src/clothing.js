// Clothing module (docs/DESIGN-clothing.md, milestone C1): the physique sheet, garment items drawn by the app, starting
// wardrobes with their containers, and the consistency rules of the wardrobe. Pure logic: no DOM, no AI, seeded randomness.
// Data and tuning are in clothing-data.js. Not wired into the game yet (milestone C6): the AI never invents a garment.
//
// Wardrobe state (JSON-friendly):
//   { version, nextId, profile: { year, means, job }, physique,
//     items: { <id>: item }, containers: { <id>: { id, name, type, capacity, access, place, items: [ids] } },
//     worn: { <slot>: <itemId> } }
// An item: { id, type, tier, fabric, colour, size, wearHours, durability, cleanliness, wrinkle, defects, breakIn, origin,
//   price, loc } where `loc` is a container id or "worn". An item is in exactly one place (see `check`).

const Clothing = (() => {
  const VERSION = 1;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const MEANS_IDS = Object.keys(CLOTHING_MEANS);
  const PRESENTATION_INDEX = { feminine: 0, masculine: 1, mixed: 2 };
  const WASHABLE = ["top", "knit", "bottom", "dress", "underTop", "underBottom", "socks", "nightwear", "gown"];

  // [[value, weight], ...] -> a value, drawn with the generator. Zero or negative weights never win.
  function pickWeighted(rng, entries) {
    const total = entries.reduce((a, e) => a + Math.max(0, e[1]), 0);
    if (total <= 0) return entries.length ? entries[0][0] : null;
    let r = rng.next() * total;
    for (const [value, weight] of entries) {
      if (weight <= 0) continue;
      if (r < weight) return value;
      r -= weight;
    }
    return entries[entries.length - 1][0];
  }

  // ---- Physique ----

  // A physique sheet. `declared` = what the setup states (age, build, heightCm, presentation); the rest is drawn.
  // `presentation` is the wardrobe pool ("feminine", "masculine" or "mixed" when the setup does not say).
  // Children's sizes are not modelled: the adult catalogue is used from about 14 years old.
  function drawPhysique(rng, declared) {
    const d = declared && typeof declared === "object" ? declared : {};
    const presentation = CLOTHING_PRESENTATIONS.includes(d.presentation) ? d.presentation : "mixed";
    const age = Number.isFinite(d.age) ? clamp(Math.round(d.age), 5, 100) : rng.int(19, 58);
    const drawnBuild = pickWeighted(rng, Object.keys(CLOTHING_BUILDS).map((k) => [k, CLOTHING_BUILDS[k].weight]));
    const build = CLOTHING_BUILDS[d.build] ? d.build : drawnBuild;
    const [mean, spread] = CLOTHING_HEIGHT[presentation];
    const normal = (rng.next() + rng.next() + rng.next() - 1.5) * 2; // about N(0, 1)
    const drawnHeight = clamp(Math.round(mean + spread * normal), 150, 205);
    const heightCm = Number.isFinite(d.heightCm) ? clamp(Math.round(d.heightCm), 100, 220) : drawnHeight;
    const adj = presentation === "masculine" ? 0.3 : presentation === "feminine" ? -0.3 : 0;
    const b = CLOTHING_BUILDS[build];
    const index = (x) => clamp(Math.round(x), 0, CLOTHING_SIZE_LETTERS.length - 1);
    const top = index(b.top + (heightCm - 171) / 12 + adj + rng.range(-0.4, 0.4));
    const bottom = index(b.bottom + (heightCm - 171) / 14 + adj + rng.range(-0.5, 0.5));
    const shoe = clamp(Math.round(37 + (heightCm - 150) / 4.2 + (presentation === "masculine" ? 0.5 : 0) + rng.range(-0.8, 0.8)), 33, 49);
    return { age, presentation, build, heightCm, sizes: { top, bottom, shoe, underwear: top, one: 0 } };
  }

  // How an item fits its owner: { delta, label } (delta in size steps: item size - hero size).
  function fit(item, physique) {
    const family = CLOTHING_FAMILIES[CLOTHING_TYPE_BY_ID[item.type].family];
    if (family.sizeKind === "one") return { delta: 0, label: "right" };
    const delta = item.size - physique.sizes[family.sizeKind];
    const label = delta <= -2 ? "too small" : delta === -1 ? "snug" : delta === 0 ? "right" : delta === 1 ? "loose" : "too big";
    return { delta, label };
  }

  // ---- Items ----

  const wearFraction = (item) => (item.durability > 0 ? item.wearHours / item.durability : 1);

  function wearLevel(item) {
    const f = wearFraction(item);
    return f < 0.05 ? "new" : f < 0.3 ? "good" : f < 0.7 ? "worn" : f < 1 ? "very worn" : "worn out";
  }

  // A short text built only from the attributes of the item: "worn black leather dress shoes (scuffed)".
  function label(item) {
    const t = CLOTHING_TYPE_BY_ID[item.type];
    const fabric = CLOTHING_FABRICS[item.fabric];
    const level = wearLevel(item);
    const parts = [];
    if (level === "very worn" || level === "worn out") parts.push(level === "worn out" ? "worn-out" : "very worn");
    else if (level === "worn") parts.push("worn");
    else if (level === "new") parts.push("new");
    parts.push(item.colour);
    const implied = (item.fabric === "denim" && t.id === "jeans") || t.name.includes(fabric.name) || (item.fabric === "metal" && t.family === "jewellery");
    if (!implied && item.fabric !== "metal") parts.push(fabric.name);
    parts.push(t.name);
    const notes = [];
    if (item.wrinkle >= 50) notes.push("creased");
    if (item.cleanliness < 50) notes.push("dirty");
    for (const id of item.defects) notes.push(CLOTHING_DEFECTS.find((d) => d.id === id).label);
    if (item.meaning === "heirloom") notes.push("a family heirloom");
    else if (item.meaning === "gift") notes.push("a gift");
    return parts.join(" ") + (notes.length ? ` (${notes.join(", ")})` : "");
  }

  // The short name used in lists: colour and type ("navy coat"), with the fabric only where it is the point ("black leather boots").
  // No wear words and no notes (they are shown apart). See `shortNames` for the lists.
  const NOTABLE_FABRICS = ["leather", "wool", "silk", "linen", "fleece", "denim"];
  function shortName(item, withFabric) {
    const t = CLOTHING_TYPE_BY_ID[item.type];
    const fabric = CLOTHING_FABRICS[item.fabric];
    const implied = !fabric || t.name.includes(fabric.name) || (item.fabric === "denim" && t.id === "jeans");
    const showFabric = !implied && (withFabric || NOTABLE_FABRICS.includes(item.fabric) && item.fabric !== "denim") && item.fabric !== "metal";
    return [item.colour, showFabric ? fabric.name : null, t.name].filter(Boolean).join(" ");
  }

  // The short names of a list of item ids: { id: name }. Names that collide inside the list are told apart by the fabric,
  // then by a number ("white shirt (2)"), so that one list never shows two identical lines.
  function shortNames(ids, items) {
    const out = {};
    for (const id of ids) out[id] = shortName(items[id], false);
    const groups = {};
    for (const id of ids) (groups[out[id]] = groups[out[id]] || []).push(id);
    for (const name of Object.keys(groups)) {
      const g = groups[name];
      if (g.length < 2) continue;
      for (const id of g) out[id] = shortName(items[id], true);
      const again = {};
      for (const id of g) (again[out[id]] = again[out[id]] || []).push(id);
      for (const n of Object.keys(again)) if (again[n].length > 1) again[n].forEach((id, i) => { if (i > 0) out[id] = `${n} (${i + 1})`; });
    }
    return out;
  }

  // The types available in a year, in the catalogue order.
  function typesFor(year) {
    return CLOTHING_TYPES.filter((t) => t.from <= year && year <= t.to);
  }

  // The weight of a type in a wardrobe for a profile: pool by presentation, job, age, era. 0 = never.
  function typeWeight(t, profile, physique) {
    if (!(t.from <= profile.year && profile.year <= t.to)) return 0;
    let w = t.pool[PRESENTATION_INDEX[physique.presentation]];
    const job = CLOTHING_JOBS[profile.job] || CLOTHING_JOBS.none;
    w *= job.boost[t.id] || 1;
    if (physique.age < 20) {
      if (["hoodie", "sneakers", "sweatshirt"].includes(t.id)) w *= 1.3;
      if (["suit_trousers", "tie", "blazer", "dress_shoes", "cardigan"].includes(t.id)) w *= 0.3;
    } else if (physique.age > 55) {
      if (["hoodie", "leggings"].includes(t.id)) w *= 0.6;
      if (["cardigan", "coat", "dress_shoes"].includes(t.id)) w *= 1.4;
    }
    return w;
  }

  // Draws one item of a type. `ctx` = { means, physique, id, origin?, tier? } (origin and tier are imposed by a shop).
  function makeItem(rng, typeId, ctx) {
    const t = CLOTHING_TYPE_BY_ID[typeId];
    const means = CLOTHING_MEANS[ctx.means] || CLOTHING_MEANS.modest;
    const meansIndex = Math.max(0, MEANS_IDS.indexOf(ctx.means));
    const family = CLOTHING_FAMILIES[t.family];

    let origin = ctx.origin;
    if (!origin) {
      origin = pickWeighted(rng, Object.keys(CLOTHING_ORIGINS).map((k) => [k, CLOTHING_ORIGINS[k].w[meansIndex]]));
      if (origin !== "second_hand" && rng.chance(means.secondHand * 0.5)) origin = "second_hand";
    }
    let tier = ctx.tier || pickWeighted(rng, Object.keys(means.tiers).map((k) => [k, means.tiers[k]]));
    const cap = CLOTHING_TIER_CAP[t.family];
    if (cap && CLOTHING_TIER_ORDER.indexOf(tier) > CLOTHING_TIER_ORDER.indexOf(cap)) tier = cap;
    const fabric = rng.pick(t.fabrics);
    const usable = Object.keys(t.colours).filter((k) => CLOTHING_COLOURS[k].some((c) => !t.avoid.includes(c)));
    const group = pickWeighted(rng, usable.map((k) => [k, t.colours[k]]));
    const colour = rng.pick(CLOTHING_COLOURS[group].filter((c) => !t.avoid.includes(c)));

    let size = family.sizeKind === "one" ? 0 : ctx.physique.sizes[family.sizeKind];
    const misfit = CLOTHING_MISFIT_CHANCE * (["second_hand", "hand_me_down", "gift", "sale"].includes(origin) ? 2 : 1);
    if (family.sizeKind !== "one" && rng.chance(misfit)) size += rng.pick([-2, -1, 1, 2]);
    if (family.sizeKind !== "shoe" && family.sizeKind !== "one") size = clamp(size, 0, CLOTHING_SIZE_LETTERS.length - 1);

    const durability = Math.round(t.hours * CLOTHING_FABRICS[fabric].durability * CLOTHING_TIERS[tier].quality);
    let wearHours;
    if (CLOTHING_ORIGINS[origin].fresh) wearHours = rng.range(0, durability * 0.03);
    else {
      const u = Math.max(rng.next(), 1e-9);
      wearHours = Math.min(-Math.log(u) * durability * 0.35 * means.wear, durability * 1.15);
      if (origin === "second_hand") wearHours = Math.min(wearHours + durability * 0.15, durability * 1.15);
    }
    wearHours = Math.round(wearHours);

    const wf = durability > 0 ? wearHours / durability : 1;
    const defects = [];
    const candidates = CLOTHING_DEFECTS.filter((d) => !d.damageOnly && d.families.includes(t.family) && wf >= d.from * 0.7);
    if (candidates.length && rng.chance(clamp(0.04 + 0.6 * wf, 0, 0.7))) {
      const first = rng.pick(candidates);
      defects.push(first.id);
      const rest = candidates.filter((d) => d.id !== first.id);
      if (rest.length && rng.chance(0.25)) defects.push(rng.pick(rest).id);
    }
    const price = Math.max(1, Math.round(t.price * CLOTHING_TIERS[tier].price * (CLOTHING_FABRICS[fabric].price / CLOTHING_FABRICS[t.fabrics[0]].price) * (origin === "second_hand" ? 0.35 : 1) * rng.range(0.85, 1.15)));
    // What a piece of jewellery means (drawn from a fork, so the other draws keep their sequence).
    let meaning = null;
    let meaningPrice = 1;
    if (t.family === "jewellery") {
      const mr = rng.fork("meaning");
      if (mr.chance(0.1)) { meaning = "heirloom"; meaningPrice = 3; } else if (mr.chance(0.1)) meaning = "gift";
    }
    return {
      id: ctx.id, type: typeId, tier, fabric, colour, size, wearHours, durability, adj: defaultAdjustments(typeId), strain: 0, wet: 0, smell: 0, cleanliness: 100,
      wrinkle: t.iron ? Math.round(rng.range(0, 25)) : 0, defects, breakIn: t.breakIn > 0 ? clamp(wearHours / t.breakIn, 0, 1) : 1, origin, price: Math.round(price * meaningPrice), loc: null, ...(meaning ? { meaning } : {}),
    };
  }

  function defaultAdjustments(typeId) {
    const spec = CLOTHING_ADJUSTS[typeId] || {};
    return Object.fromEntries(Object.keys(spec).map((k) => [k, spec[k][0]]));
  }

  // ---- Wardrobes ----

  function homeContainers() {
    return Object.fromEntries(CLOTHING_HOME_CONTAINERS.map((c) => [c.id, { ...c, place: c.place || "home", items: [] }]));
  }

  function addToContainer(state, item, preferred) {
    for (const id of preferred) {
      const c = state.containers[id];
      if (c && c.items.length < c.capacity) { c.items.push(item.id); item.loc = id; return id; }
    }
    const floor = state.containers.c_floor; // the floor takes everything
    floor.items.push(item.id);
    item.loc = floor.id;
    return floor.id;
  }

  // Draws a starting wardrobe. profile = { year, age, presentation, means, job, declared: { age, build, heightCm, presentation } }.
  // `hour` (0..24) and `place` give the outfit worn at the start (see startOutfit).
  function startingWardrobe(rng, profile) {
    const p = Object.assign({ year: 2024, means: "modest", job: "none", hour: 9, place: "home" }, profile);
    if (!CLOTHING_MEANS[p.means]) p.means = "modest";
    if (!CLOTHING_JOBS[p.job]) p.job = "none";
    const declared = Object.assign({}, p.declared, p.presentation && !(p.declared && p.declared.presentation) ? { presentation: p.presentation } : {}, Number.isFinite(p.age) && !(p.declared && p.declared.age) ? { age: p.age } : {});
    const physique = drawPhysique(rng.fork("physique"), declared);
    const r = rng.fork("wardrobe");
    const means = CLOTHING_MEANS[p.means];
    const state = {
      version: VERSION, nextId: 1, profile: { year: p.year, means: p.means, job: p.job }, physique,
      items: {}, containers: homeContainers(), worn: {}, skin: { feet: 0, hips: 0, neck: 0 },
    };
    const weights = Object.fromEntries(CLOTHING_TYPES.map((t) => [t.id, typeWeight(t, p, physique)]));
    const make = (typeId) => {
      const item = makeItem(r, typeId, { means: p.means, physique, id: "i" + state.nextId++ });
      state.items[item.id] = item;
      return item;
    };

    const made = [];
    for (const familyId of Object.keys(CLOTHING_FAMILIES)) {
      const family = CLOTHING_FAMILIES[familyId];
      const types = CLOTHING_TYPES.filter((t) => t.family === familyId);
      const total = types.reduce((a, t) => a + weights[t.id], 0);
      const nominal = types.length * 0.6;
      const factor = clamp(total / nominal, 0, 1.2);
      const n = Math.round(r.int(family.count[0], family.count[1]) * means.count * factor);
      const local = { ...weights };
      for (let i = 0; i < n; i++) {
        const typeId = pickWeighted(r, types.map((t) => [t.id, local[t.id]]));
        if (!typeId || local[typeId] <= 0) break;
        made.push(make(typeId));
        local[typeId] *= CLOTHING_REPEAT_DECAY[familyId] || 0.6; // variety: a second pair of the same thing is less likely
      }
    }
    // What the job asks for: at least one of each group.
    const job = CLOTHING_JOBS[p.job];
    for (const group of job.guarantee) {
      if (made.some((it) => group.includes(it.type))) continue;
      const available = group.filter((id) => weights[id] > 0);
      if (!available.length) continue;
      made.push(make(pickWeighted(r, available.map((id) => [id, weights[id]]))));
    }

    placeItems(r, state, made);
    startOutfit(r, state, { hour: p.hour, place: p.place, job: p.job });
    return state;
  }

  // Puts the items in the home containers: dirty ones in the laundry basket, a few on the chair, shoes on the rack,
  // hanging things on hangers, the rest folded in the drawers; overflow goes to the chair then the floor.
  function placeItems(r, state, items) {
    const dirtyShare = r.range(CLOTHING_DIRTY_SHARE[0], CLOTHING_DIRTY_SHARE[1]);
    const chairTarget = r.int(CLOTHING_CHAIR_ITEMS[0], CLOTHING_CHAIR_ITEMS[1]);
    let chair = 0;
    for (const item of items) {
      const t = CLOTHING_TYPE_BY_ID[item.type];
      const washable = WASHABLE.includes(t.family);
      if (washable && r.chance(dirtyShare)) {
        item.cleanliness = Math.round(r.range(15, 55));
        item.wrinkle = Math.round(r.range(30, 70));
        addToContainer(state, item, ["c_basket", "c_floor"]);
        continue;
      }
      if (chair < chairTarget && ["top", "knit", "bottom"].includes(t.family)) {
        item.cleanliness = Math.round(r.range(65, 90));
        item.wrinkle = Math.round(r.range(20, 50));
        chair++;
        addToContainer(state, item, ["c_chair", "c_floor"]);
        continue;
      }
      if (t.family === "shoes") addToContainer(state, item, ["c_shoes", "c_floor"]);
      else if (CLOTHING_HANG_FAMILIES.includes(t.family) || CLOTHING_HANG_TYPES.includes(t.id) || ["belt", "tie"].includes(t.id)) {
        item.wrinkle = Math.min(item.wrinkle, 15);
        addToContainer(state, item, ["c_wardrobe", "c_drawers", "c_chair", "c_floor"]);
      } else if (t.id === "bag") addToContainer(state, item, ["c_chair", "c_floor"]);
      else {
        if (t.iron) item.wrinkle = Math.round(r.range(10, 35));
        addToContainer(state, item, ["c_drawers", "c_chair", "c_floor"]);
      }
    }
  }

  const idsIn = (state, predicate) => Object.keys(state.items).filter((id) => state.items[id].loc !== "worn" && predicate(state.items[id], CLOTHING_TYPE_BY_ID[state.items[id].type]));

  // Puts an item on: removes it from its container and fills its slots.
  function wearInto(state, id) {
    const item = state.items[id];
    const t = CLOTHING_TYPE_BY_ID[item.type];
    const c = state.containers[item.loc];
    if (c) c.items = c.items.filter((x) => x !== id);
    item.loc = "worn";
    for (const slot of t.occupies) state.worn[slot] = id;
  }

  // The outfit at the start: nightwear at night at home, otherwise a day outfit whose pieces are close in formality.
  function startOutfit(r, state, { hour, place, job }) {
    const used = new Set();
    const free = (t) => t.occupies.every((s) => !used.has(s));
    const pick = (filter, weight, minClean = 70) => {
      const ids = idsIn(state, (it, t) => it.cleanliness >= minClean && free(t) && filter(it, t));
      if (!ids.length) return null;
      const id = pickWeighted(r, ids.map((x) => [x, weight ? weight(state.items[x], CLOTHING_TYPE_BY_ID[state.items[x].type]) : 1]));
      const t = CLOTHING_TYPE_BY_ID[state.items[id].type];
      t.occupies.forEach((s) => used.add(s));
      wearInto(state, id);
      return t;
    };
    const night = (hour >= 22 || hour < 6.5) && (!place || place === "home" || place.kind === "home");
    if (night) {
      if (r.chance(0.6)) pick((it, t) => t.family === "underBottom");
      pick((it, t) => t.family === "nightwear", null, 0); // one sleeps in what there is, clean or not
      if (r.chance(0.4)) pick((it, t) => t.id === "slippers");
      return;
    }
    const atHome = !place || place === "home" || place.kind === "home";
    if (r.chance(0.95)) pick((it, t) => t.family === "underTop");
    pick((it, t) => t.family === "underBottom");
    const dresses = idsIn(state, (it, t) => t.family === "dress" && it.cleanliness >= 70).length;
    let anchorF = 2;
    if (dresses && r.chance(0.3)) {
      const t = pick((it, t) => t.family === "dress");
      anchorF = t ? t.f : anchorF;
    } else {
      const bottom = pick((it, t) => t.family === "bottom" && t.id !== "work_trousers" || (job === "manual" && t.id === "work_trousers"));
      anchorF = bottom ? bottom.f : anchorF;
      pick((it, t) => t.family === "top", (it, t) => Math.exp(-Math.abs(t.f - anchorF) * 0.8) * (job === "manual" && t.id === "work_shirt" ? 2 : 1));
    }
    if (r.chance(0.3)) pick((it, t) => t.family === "knit", (it, t) => Math.exp(-Math.abs(t.f - anchorF) * 0.6));
    if (r.chance(0.9)) pick((it, t) => t.family === "socks" && t.id === "socks");
    if (atHome) {
      if (r.chance(0.5)) pick((it, t) => t.id === "slippers");
    } else {
      pick((it, t) => t.family === "shoes" && t.id !== "slippers", (it, t) => Math.exp(-Math.abs(t.f - anchorF) * 0.7));
      if (r.chance(0.6)) pick((it, t) => t.family === "outer");
      if (r.chance(0.7)) pick((it, t) => t.id === "bag");
    }
    if (r.chance(0.5)) pick((it, t) => t.id === "belt");
    for (const id of ["watch", "ring", "necklace", "earrings"]) if (r.chance(0.5)) pick((it, t) => t.id === id);
  }

  // ---- Consistency ----

  // The list of problems of a wardrobe (empty when it is consistent): every item in exactly one place, containers within
  // capacity, worn slots coherent. Used by the tests and by `sanitize`.
  function check(state) {
    const problems = [];
    if (!state || typeof state !== "object" || !state.items || !state.containers || !state.worn) return ["not a wardrobe"];
    const seen = {};
    for (const id of Object.keys(state.containers)) {
      const c = state.containers[id];
      if (c.items.length > c.capacity) problems.push(`${id} is over capacity`);
      for (const itemId of c.items) {
        if (!state.items[itemId]) problems.push(`${id} holds unknown item ${itemId}`);
        else if (state.items[itemId].loc !== id) problems.push(`${itemId} is in ${id} but says ${state.items[itemId].loc}`);
        seen[itemId] = (seen[itemId] || 0) + 1;
      }
    }
    const wornIds = new Set(Object.values(state.worn));
    for (const [slot, id] of Object.entries(state.worn)) {
      const item = state.items[id];
      if (!item) { problems.push(`worn slot ${slot} holds unknown item ${id}`); continue; }
      if (item.loc !== "worn") problems.push(`${id} is worn in ${slot} but says ${item.loc}`);
      const t = CLOTHING_TYPE_BY_ID[item.type];
      if (!t || !t.occupies.includes(slot)) problems.push(`${id} cannot occupy ${slot}`);
    }
    for (const id of wornIds) {
      const t = CLOTHING_TYPE_BY_ID[state.items[id] && state.items[id].type];
      if (t) for (const slot of t.occupies) if (state.worn[slot] !== id) problems.push(`${id} does not fill all its slots (${slot})`);
      seen[id] = (seen[id] || 0) + 1;
    }
    for (const id of Object.keys(state.items)) {
      const item = state.items[id];
      if (item.id !== id) problems.push(`item ${id} has id ${item.id}`);
      if (!CLOTHING_TYPE_BY_ID[item.type]) problems.push(`${id} has an unknown type`);
      if ((seen[id] || 0) !== 1) problems.push(`${id} is in ${seen[id] || 0} places`);
      if (item.task !== undefined && !(item.task && typeof item.task.kind === "string" && Number.isFinite(item.task.doneMs))) problems.push(`${id} has a broken task`);
    }
    return problems;
  }

  function snapshot(state) { return clone(state); }
  function restore(snap) { return clone(snap); }

  // Raw data (an import) -> a consistent wardrobe, or null.
  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || raw.version !== VERSION) return null;
    const state = clone(raw);
    return check(state).length ? null : state;
  }

  return {
    VERSION, drawPhysique, fit, wearFraction, wearLevel, label, shortName, shortNames, typesFor, typeWeight, makeItem, homeContainers, startingWardrobe,
    startOutfit, wearInto, check, snapshot, restore, sanitize, pickWeighted,
  };
})();
