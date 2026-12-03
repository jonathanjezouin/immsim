// Wearing, moving and exposure (docs/DESIGN-clothing.md, milestone C2). Pure logic on the wardrobe state of clothing.js.
// Every action works on a COPY of the wardrobe and returns { ok, state, minutes, ... } (like Body.integrate); on a
// refusal `ok` is false, `state` is the unchanged input, and `reason` / `blockedBy` say why, so that the AI can be told
// ("the black dress is not in the flat") and the hero can try something else.
//
// Rules:
//  - an item is reached only if its container is in the hero's place (or carried in the worn bag);
//  - two worn items cannot occupy the same slot;
//  - an item cannot be put on or taken off while a worn item of a HIGHER layer covers some of the same zones
//    (no socks under shoes, no shirt under a jacket, no trousers under a belt);
//  - what is taken off goes to a container: the one asked for, or a sensible default; away from home, into the bag or onto
//    the floor of the place, where it stays (and is out of reach elsewhere).
// Not wired into the game yet (C5-C6).

const ClothingWear = (() => {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const M = CLOTHING_MOVE;
  const round1 = (x) => Math.round(x * 10) / 10;

  // The key of a place for containers: "home" for any home, otherwise "kind:name".
  function placeKey(place) {
    if (!place) return null;
    if (typeof place === "string") return place === "home" ? "home" : place;
    if (place.kind === "home") return "home";
    return `${place.kind}:${String(place.name || "").trim().toLowerCase()}`;
  }

  const layerOf = (t) => Math.max(...t.occupies.map((s) => CLOTHING_SLOTS[s]));
  const wornIds = (state) => [...new Set(Object.values(state.worn))];
  const typeOf = (state, id) => CLOTHING_TYPE_BY_ID[state.items[id].type];

  function reachable(state, container, place) {
    if (!container) return false;
    if (container.place === "carried_always") return true;
    if (container.place === "carried") return !!state.worn.bag;
    return container.place === placeKey(place);
  }

  // The worn items of a higher layer that cover some of the zones of `t`: they stop it being put on or taken off.
  function coveringBlockers(state, t) {
    const mine = new Set(t.covers);
    const layer = layerOf(t);
    return wornIds(state).filter((id) => {
      const o = typeOf(state, id);
      return layerOf(o) > layer && o.covers.some((z) => mine.has(z));
    });
  }

  // The worn items in the slots that `t` needs.
  function slotHolders(state, t) {
    return [...new Set(t.occupies.map((s) => state.worn[s]).filter(Boolean))];
  }

  function stackDepth(state, container, itemId) {
    if (!CLOTHING_STACK_TYPES.includes(container.type)) return 0;
    return container.items.length - 1 - container.items.indexOf(itemId); // items lying on top of it
  }

  const fitFactor = (state, item) => M.fitFactor[Clothing.fit(item, state.physique).label] || 1;

  function fetchMinutes(state, item) {
    const c = state.containers[item.loc];
    return M.base + M.perAccess * c.access + M.perItemOnTop * stackDepth(state, c, item.id);
  }

  const fail = (state, reason, extra) => Object.assign({ ok: false, state, minutes: 0, reason }, extra || {});

  // The container on a place where something can be put down: created on demand away from home.
  function ensureHere(state, place) {
    const key = placeKey(place);
    const id = "c_here:" + key;
    if (!state.containers[id]) state.containers[id] = { id, name: "floor nearby", type: "floor", capacity: 99, access: 1, place: key, items: [] };
    return id;
  }

  // Where a garment taken off goes when nothing is said.
  function defaultDestination(state, item, place) {
    const t = CLOTHING_TYPE_BY_ID[item.type];
    const free = (id) => state.containers[id] && state.containers[id].items.length < state.containers[id].capacity && reachable(state, state.containers[id], place);
    if (placeKey(place) === "home") {
      let order;
      if (t.family === "shoes") order = ["c_shoes", "c_chair", "c_floor"];
      else if (["underTop", "underBottom", "socks"].includes(t.family) || item.cleanliness < 60) order = ["c_basket", "c_floor"];
      else if (["jacket", "outer", "dress", "gown"].includes(t.family)) order = ["c_wardrobe", "c_chair", "c_floor"];
      else if (t.family === "jewellery") order = ["c_drawers", "c_chair", "c_floor"];
      else if (t.family === "accessory" && t.id !== "bag") order = ["c_drawers", "c_chair", "c_floor"];
      else order = ["c_chair", "c_floor"];
      return order.find(free) || "c_floor";
    }
    if (["jewellery", "accessory", "knit", "socks"].includes(t.family) && t.id !== "bag" && free("c_bag")) return "c_bag";
    return ensureHere(state, place);
  }

  function takeOff(state, id, dest) {
    const item = state.items[id];
    const t = CLOTHING_TYPE_BY_ID[item.type];
    for (const s of t.occupies) delete state.worn[s];
    item.loc = dest;
    state.containers[dest].items.push(id);
  }

  // ---- Actions ----

  // Takes an item off. opts: { place, to (container id), auto (take off what covers it first) }.
  function remove(state, itemId, opts) {
    const o = Object.assign({ place: null, to: null, auto: false }, opts);
    const item = state.items[itemId];
    if (!item) return fail(state, "unknown_item");
    if (item.loc !== "worn") return fail(state, "not_worn");
    const t = CLOTHING_TYPE_BY_ID[item.type];
    const next = clone(state);
    let minutes = 0;
    let released = 0;
    let blockers = coveringBlockers(next, t);
    const cleared = [];
    if (blockers.length && !o.auto) return fail(state, "covered_by", { blockedBy: blockers });
    while (blockers.length) {
      const id = blockers.sort((a, b) => layerOf(typeOf(next, b)) - layerOf(typeOf(next, a)))[0];
      const r = remove(next, id, { place: o.place, auto: true });
      if (!r.ok) return fail(state, "cannot_clear", { blockedBy: [id], detail: r.reason });
      Object.assign(next, r.state);
      cleared.push(id, ...(r.cleared || []));
      minutes += r.minutes;
      released += r.released;
      blockers = coveringBlockers(next, t);
    }
    let dest = o.to;
    if (dest) {
      const c = next.containers[dest];
      if (!c) return fail(state, "unknown_container", { container: dest });
      if (!reachable(next, c, o.place)) return fail(state, "unreachable", { container: dest, where: c.place });
      if (c.items.length >= c.capacity) return fail(state, "full", { container: dest });
    } else dest = defaultDestination(next, item, o.place);
    minutes += Math.max(M.removeMin, t.dress * M.removeShare * fitFactor(next, item)) + M.base + M.perAccess * next.containers[dest].access;
    released += next.items[itemId].strain || 0; // the discomfort this garment caused is relieved with it (ClothingComfort.applyRelief)
    next.items[itemId].strain = 0;
    takeOff(next, itemId, dest);
    return { ok: true, state: next, minutes: round1(minutes), to: dest, released: round1(released), cleared };
  }

  // Puts an item on. opts: { place, auto (take off what is in the way first) }.
  function wear(state, itemId, opts) {
    const o = Object.assign({ place: null, auto: false }, opts);
    const item = state.items[itemId];
    if (!item) return fail(state, "unknown_item");
    if (item.task) return fail(state, "busy");
    if (item.loc === "worn") return fail(state, "already_worn");
    const from = state.containers[item.loc];
    if (!reachable(state, from, o.place)) return fail(state, "unreachable", { container: item.loc, where: from ? from.place : null });
    const t = CLOTHING_TYPE_BY_ID[item.type];
    if (t.pierce && Array.isArray(state.pierced) && !state.pierced.some((x) => x === t.pierce || x.startsWith(t.pierce + ":"))) return fail(state, "not_pierced", { spot: t.pierce });
    const next = clone(state);
    let minutes = 0;
    let released = 0;
    const inTheWay = () => [...new Set([...slotHolders(next, t), ...coveringBlockers(next, t)])];
    const clearedNow = [];
    let blockers = inTheWay();
    if (blockers.length && !o.auto) return fail(state, slotHolders(next, t).length ? "slot_taken" : "covered_by", { blockedBy: blockers });
    while (blockers.length) {
      const id = blockers.sort((a, b) => layerOf(typeOf(next, b)) - layerOf(typeOf(next, a)))[0];
      const r = remove(next, id, { place: o.place, auto: true });
      if (!r.ok) return fail(state, "cannot_clear", { blockedBy: [id], detail: r.reason });
      Object.assign(next, r.state);
      clearedNow.push(id, ...(r.cleared || []));
      minutes += r.minutes;
      released += r.released;
      blockers = inTheWay();
    }
    const nextItem = next.items[itemId];
    minutes += fetchMinutes(next, nextItem) + t.dress * fitFactor(next, nextItem);
    const c = next.containers[nextItem.loc];
    c.items = c.items.filter((x) => x !== itemId);
    nextItem.loc = "worn";
    for (const s of t.occupies) next.worn[s] = itemId;
    return { ok: true, state: next, minutes: round1(minutes), released: round1(released), cleared: clearedNow };
  }

  // Moves an item between two containers. opts: { place }.
  function move(state, itemId, toId, opts) {
    const o = Object.assign({ place: null }, opts);
    const item = state.items[itemId];
    if (!item) return fail(state, "unknown_item");
    if (item.task) return fail(state, "busy");
    if (item.loc === "worn") return fail(state, "worn_item");
    const from = state.containers[item.loc];
    const to = state.containers[toId];
    if (!to) return fail(state, "unknown_container", { container: toId });
    if (!reachable(state, from, o.place)) return fail(state, "unreachable", { container: item.loc, where: from.place });
    if (!reachable(state, to, o.place)) return fail(state, "unreachable", { container: toId, where: to.place });
    if (from.id === to.id) return fail(state, "same_container");
    if (to.items.length >= to.capacity) return fail(state, "full", { container: toId });
    const minutes = Math.min(M.max, fetchMinutes(state, item) + M.perAccess * to.access);
    const next = clone(state);
    next.containers[item.loc].items = next.containers[item.loc].items.filter((x) => x !== itemId);
    next.containers[toId].items.push(itemId);
    next.items[itemId].loc = toId;
    return { ok: true, state: next, minutes: round1(minutes), to: toId };
  }

  // Changes an adjustment of a garment (buttons, sleeves, tucked). Allowed values come from CLOTHING_ADJUSTS.
  function adjust(state, itemId, key, value) {
    const item = state.items[itemId];
    if (!item) return fail(state, "unknown_item");
    const spec = CLOTHING_ADJUSTS[item.type] && CLOTHING_ADJUSTS[item.type][key];
    if (!spec) return fail(state, "not_adjustable", { key });
    if (!spec.includes(value)) return fail(state, "bad_value", { key, allowed: spec.slice() });
    const next = clone(state);
    next.items[itemId].adj[key] = value;
    return { ok: true, state: next, minutes: M.adjust };
  }

  // Several items at once, in a sensible order (underneath first when dressing, outermost first when undressing).
  // Items that cannot be handled are reported and the others go on. Returns { ok (all done), state, minutes, results }.
  function sequence(state, ids, action, opts) {
    const sign = action === wear ? 1 : -1;
    const order = ids.slice().sort((a, b) => {
      const ta = state.items[a] && CLOTHING_TYPE_BY_ID[state.items[a].type];
      const tb = state.items[b] && CLOTHING_TYPE_BY_ID[state.items[b].type];
      return sign * ((ta ? layerOf(ta) : 0) - (tb ? layerOf(tb) : 0));
    });
    let current = state;
    let minutes = 0;
    let released = 0;
    const results = [];
    for (const id of order) {
      const r = action(current, id, opts);
      results.push({ id, ok: r.ok, minutes: r.minutes, reason: r.reason || null, blockedBy: r.blockedBy || null });
      if (r.ok) { current = r.state; minutes += r.minutes; released += r.released || 0; }
    }
    return { ok: results.every((r) => r.ok), state: current, minutes: round1(minutes), released: round1(released), results };
  }

  const dress = (state, ids, opts) => sequence(state, ids, wear, opts);

  // `which`: "clothes" (everything worn except jewellery and the bag), "all", or a list of ids.
  function undress(state, which, opts) {
    let ids;
    if (Array.isArray(which)) ids = which;
    else if (which === "all") ids = wornIds(state);
    else ids = wornIds(state).filter((id) => !CLOTHING_CLOTHES_FAMILIES_EXCLUDED.includes(typeOf(state, id).family) && typeOf(state, id).id !== "bag");
    return sequence(state, ids, remove, opts);
  }

  // ---- Exposure ----

  // For every zone: "bare", "sheer" (seen through), "partly" or "covered", from what is worn and how it is adjusted.
  function exposure(state) {
    const rank = { bare: 0, sheer: 1, partly: 2, covered: 3 };
    const zones = Object.fromEntries(CLOTHING_ZONES.map((z) => [z, "bare"]));
    for (const id of wornIds(state)) {
      const item = state.items[id];
      const t = CLOTHING_TYPE_BY_ID[item.type];
      for (const z of t.covers) {
        let s = (CLOTHING_SHEER[t.id] || []).includes(z) ? "sheer" : "covered";
        for (const key of Object.keys(item.adj || {})) {
          const effect = CLOTHING_ADJUST_EFFECTS[key] && CLOTHING_ADJUST_EFFECTS[key][item.adj[key]];
          if (!effect) continue;
          if (effect.partly && effect.partly.includes(z) && s === "covered") s = "partly";
          if (effect.bare && effect.bare.includes(z)) s = "bare";
        }
        if (rank[s] > rank[zones[z]]) zones[z] = s;
      }
    }
    return zones;
  }

  // A summary of how dressed the hero is: { level, bare, sheer, partly, outerwear }.
  //   nude · underwear (only the layer next to the skin covers the body) · partly_clothed (a part of the body is not
  //   covered: a topless hero in trousers) · clothed.
  function describeExposure(state) {
    const zones = exposure(state);
    const covered = (z) => zones[z] === "covered" || zones[z] === "partly";
    const key = [...CLOTHING_KEY_ZONES.torso, ...CLOTHING_KEY_ZONES.pelvis, ...CLOTHING_KEY_ZONES.legs];
    let maxLayer = -1;
    for (const id of wornIds(state)) {
      const t = typeOf(state, id);
      if (t.covers.some((z) => key.includes(z))) maxLayer = Math.max(maxLayer, layerOf(t));
    }
    let level;
    if (!key.some(covered) || maxLayer < 0) level = "nude";
    else if (maxLayer === 0) level = "underwear";
    else if (key.every(covered)) level = "clothed";
    else level = "partly_clothed";
    const list = (s) => CLOTHING_ZONES.filter((z) => zones[z] === s);
    return { level, bare: list("bare"), sheer: list("sheer"), partly: list("partly"), outerwear: wornIds(state).some((id) => typeOf(state, id).occupies.includes("outer")) };
  }

  return { placeKey, reachable, coveringBlockers, defaultDestination, remove, wear, move, adjust, dress, undress, exposure, describeExposure };
})();
