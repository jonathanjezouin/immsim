// Clothing protocol with the AI (docs/DESIGN-clothing.md §8, milestone C5): the prompt block that carries the clothes, the
// weather, the comfort and the appearance to the narration; the footer fields (`clothing` actions and, at the start,
// `climate`, `physique`, `means`, `job`); the tolerant reading of the reply; the application of the actions to the wardrobe
// with the refusal reasons that come back to the AI as facts at the next turn. Pure logic, no AI call.
// Depends on clothing.js, clothing-wear.js, clothing-comfort.js, weather.js, appearance.js. Not wired into the game yet (C6).
//
// The AI never invents a garment: it sees the garments with their ids, tells what happened in a closed vocabulary, and
// whatever it says that cannot be done is refused and told back ("the black dress is not in the flat").

const CLOTHING_ACTIONS = ["wear", "remove", "move", "adjust", "undress", "dress", "care", "discard", "buy", "order", "try", "sell", "donate"];
// What the AI may call a care task, and the task it is.
const CLOTHING_CARE_ALIASES = {
  wash: "wash", laundry: "wash", machine_wash: "wash", do_laundry: "wash", hand_wash: "hand_wash", handwash: "hand_wash", wash_by_hand: "hand_wash",
  tumble: "tumble", tumble_dry: "tumble", dry: "tumble", dry_clothes: "tumble", iron: "iron", press: "iron", ironing: "iron",
  repair: "repair", mend: "repair", sew: "repair", fix: "repair", clean: "clean", wipe: "clean", polish: "clean", spot_clean: "clean",
  dry_clean: "dry_clean", dry_cleaning: "dry_clean", dry_cleaner: "dry_clean",
  pro_repair: "pro_repair", tailor: "pro_repair", alter: "pro_repair", alteration: "pro_repair", cobble: "pro_repair", resole: "pro_repair", shoe_repair: "pro_repair", professional_repair: "pro_repair",
};
const CLOTHING_MAX_ACTIONS = 8;
const CLOTHING_MAX_LISTED = 40; // garments listed with ids in the prompt (what is worn is always listed)
const CLOTHING_MAX_REFUSALS = 5;
const CLOTHING_PLACE_NAMES = { home: "home" };

const ClothingProtocol = (() => {
  const typeOf = (w, id) => CLOTHING_TYPE_BY_ID[w.items[id].type];
  const wornIds = (w) => [...new Set(Object.values(w.worn))];
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

  // ---- Reading references ----

  // Any value the AI may give for an item -> a clean id ("i12"), a label to look up, or null.
  //   12, "12", "i12", "[i12]", "I12" -> "i12"; any other text -> { label }.
  function itemRef(raw) {
    if (typeof raw === "number" && Number.isInteger(raw) && raw >= 0) return { id: "i" + raw };
    if (typeof raw !== "string") return null;
    const text = raw.trim();
    if (!text) return null;
    const m = /^\[?\s*i?(\d+)\s*\]?$/i.exec(text);
    if (m) return { id: "i" + m[1] };
    return { label: text.slice(0, 80) };
  }

  const containerRef = (raw) => {
    if (typeof raw !== "string" || !raw.trim()) return null;
    const t = raw.trim().replace(/^\[|\]$/g, "").slice(0, 60);
    return /^c_[\w:.\- ]+$/i.test(t) ? { id: t.toLowerCase() } : { label: t };
  };

  // The sku of the one offer a name stands for ("navy blazer"), or null when none or several fit.
  function skuByName(offers, said) {
    const w = norm(said);
    if (!w) return null;
    const names = (o) => [norm(Clothing.label(o.item)), norm(CLOTHING_TYPE_BY_ID[o.item.type].name), norm(`${o.item.colour} ${CLOTHING_TYPE_BY_ID[o.item.type].name}`)];
    for (const test of [(n) => n === w, (n) => n.includes(w) || w.includes(n)]) {
      const hit = offers.filter((o) => names(o).some(test));
      if (hit.length === 1) return hit[0].sku;
      if (hit.length > 1) return null;
    }
    return null;
  }

  // Finds the item the AI means among the garments of the wardrobe. Returns { id } or { reason, candidates? }.
  function resolveItem(w, ref) {
    if (!ref) return { reason: "unknown_item" };
    if (ref.id) return w.items[ref.id] ? { id: ref.id } : { reason: "unknown_item" };
    const wanted = norm(ref.label);
    if (!wanted) return { reason: "unknown_item" };
    const all = Object.keys(w.items);
    const exact = all.filter((id) => norm(Clothing.label(w.items[id])) === wanted);
    // then the same kind of garment ("shirt", "the grey jumper"), then any label that contains the words
    const sameType = all.filter((id) => {
      const it = w.items[id];
      const t = CLOTHING_TYPE_BY_ID[it.type];
      return wanted === norm(t.name) || wanted === norm(`${it.colour} ${t.name}`) || wanted === norm(`${it.colour} ${CLOTHING_FABRICS[it.fabric].name} ${t.name}`);
    });
    const loose = all.filter((id) => norm(Clothing.label(w.items[id])).includes(wanted));
    // then every significant word of the reference found in the label, in any order ("sage shirt" for "sage linen shirt", "old jumper" for a jumper)
    const words = wanted.split(" ").filter((x) => x.length > 1 && !["the", "my", "old", "new", "some", "pair", "of", "and"].includes(x));
    const tokens = words.length ? all.filter((id) => { const l = " " + norm(Clothing.label(w.items[id])) + " "; return words.every((x) => l.includes(" " + x + " ") || l.includes(" " + x + "s ")); }) : [];
    const found = exact.length ? exact : sameType.length ? sameType : loose.length ? loose : tokens;
    if (found.length === 1) return { id: found[0] };
    if (found.length > 1) return { reason: "ambiguous", candidates: found.slice(0, 4) };
    return { reason: "unknown_item" };
  }

  function resolveContainer(w, ref) {
    if (!ref) return { reason: "unknown_container" };
    if (ref.id) return w.containers[ref.id] ? { id: ref.id } : { reason: "unknown_container" };
    const wanted = norm(ref.label).replace(/^(the|my|a) /, "");
    const found = Object.keys(w.containers).filter((id) => norm(w.containers[id].name) === wanted || norm(w.containers[id].name).includes(wanted));
    return found.length === 1 ? { id: found[0] } : { reason: "unknown_container" };
  }

  // ---- Reading the footer ----

  // The `clothing` field of a footer -> { actions, ignored }. Never throws. At most CLOTHING_MAX_ACTIONS actions are kept.
  function parseActions(raw) {
    const actions = [];
    const ignored = [];
    const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
    for (const item of list) {
      if (!item || typeof item !== "object" || Array.isArray(item)) { ignored.push({ reason: "not an object" }); continue; }
      const action = typeof item.action === "string" ? item.action.trim().toLowerCase().replace(/[\s-]+/g, "_") : "";
      const careTask = action === "care" ? CLOTHING_CARE_ALIASES[String(item.task || "").trim().toLowerCase().replace(/[\s-]+/g, "_")] : CLOTHING_CARE_ALIASES[action];
      const normalized = careTask ? "care" : { purchase: "buy", buy: "buy", order: "order", order_online: "order", order_by_post: "order", try_on: "try", try: "try", sell: "sell", donate: "donate", give_away: "donate", discard: "discard", throw_away: "discard", bin: "discard", put_on: "wear", wear: "wear", don: "wear", take_off: "remove", remove: "remove", doff: "remove", put_away: "move", move: "move", fetch: "move", adjust: "adjust", undress: "undress", dress: "dress", get_dressed: "dress", get_undressed: "undress" }[action];
      if (!normalized) { ignored.push({ reason: "unknown action", action }); continue; }
      if (actions.length >= CLOTHING_MAX_ACTIONS) { ignored.push({ reason: "too many actions", action: normalized }); continue; }
      const a = { action: normalized, when: typeof item.when === "string" && item.when.trim().toLowerCase() === "after" ? "after" : "before" };
      if (normalized === "buy" || normalized === "try" || normalized === "order") {
        const m = /^\[?\s*s(\d+)\s*\]?$/i.exec(String(item.sku !== undefined ? item.sku : item.item !== undefined ? item.item : "").trim());
        const said = String(item.sku !== undefined ? item.sku : item.item !== undefined ? item.item : item.label !== undefined ? item.label : "").trim().replace(/[_\s]+/g, " ").slice(0, 60);
        if (!m && (!said || /^\d+$/.test(said))) { ignored.push({ reason: "no sku", action: normalized }); continue; }
        if (m) a.sku = "s" + m[1]; else { a.sku = null; a.label = said; } // a name instead of a sku: matched against the offers when applied
        if (normalized === "buy" && item.wear === true) a.wear = true;
      } else if (normalized === "care") {
        a.task = careTask;
        const refs = (Array.isArray(item.items) ? item.items : item.item !== undefined ? [item.item] : []).map(itemRef).filter(Boolean).slice(0, 12);
        if (refs.length) a.items = refs;
        else if (["basket", "dirty", "laundry"].includes(String(item.which || "").trim().toLowerCase())) a.which = "basket";
        else { ignored.push({ reason: "no items", action: normalized }); continue; }
      } else if (normalized === "dress") {
        const refs = (Array.isArray(item.items) ? item.items : item.item !== undefined ? [item.item] : []).map(itemRef).filter(Boolean).slice(0, 12);
        if (!refs.length) { ignored.push({ reason: "no items", action: normalized }); continue; }
        a.items = refs;
      } else if (normalized === "undress") {
        a.which = ["all", "everything", "naked", "nude"].includes(String(item.which || item.item || "").toLowerCase()) ? "all" : "clothes";
        const refs = Array.isArray(item.items) ? item.items.map(itemRef).filter(Boolean).slice(0, 12) : [];
        if (refs.length) { a.items = refs; delete a.which; }
      } else {
        const ref = itemRef(item.item);
        if (!ref) { ignored.push({ reason: "no item", action: normalized }); continue; }
        a.item = ref;
        if (normalized === "move" || (normalized === "remove" && item.to !== undefined)) {
          const to = containerRef(item.to);
          if (to) a.to = to;
          else if (normalized === "move") { ignored.push({ reason: "no destination", action: normalized }); continue; }
        }
        if (normalized === "adjust") {
          const key = typeof item.key === "string" ? item.key.trim().toLowerCase() : "";
          let value = item.value;
          if (value === "true") value = true;
          if (value === "false") value = false;
          if (typeof value === "string") value = value.trim().toLowerCase();
          if (!key || !(typeof value === "string" || typeof value === "boolean")) { ignored.push({ reason: "no adjustment", action: normalized }); continue; }
          a.key = key;
          a.value = value;
        }
      }
      actions.push(a);
    }
    return { actions, ignored };
  }

  // The fields declared in the first footer, validated: { climate, declared, means, job }. Never throws.
  function parseInit(raw) {
    const r = raw && typeof raw === "object" ? raw : {};
    const phys = r.physique && typeof r.physique === "object" ? r.physique : {};
    const declared = {};
    if (Number.isFinite(phys.age)) declared.age = Math.min(100, Math.max(5, Math.round(phys.age)));
    if (typeof phys.build === "string" && CLOTHING_BUILDS[phys.build.trim().toLowerCase()]) declared.build = phys.build.trim().toLowerCase();
    if (Number.isFinite(phys.heightCm)) declared.heightCm = Math.min(220, Math.max(100, Math.round(phys.heightCm)));
    if (typeof phys.presentation === "string" && CLOTHING_PRESENTATIONS.includes(phys.presentation.trim().toLowerCase())) declared.presentation = phys.presentation.trim().toLowerCase();
    if (typeof phys.looks === "string" && APPEARANCE_DECLARED_SHIFT[phys.looks.trim().toLowerCase()] !== undefined) declared.looks = phys.looks.trim().toLowerCase();
    if (typeof phys.selfEsteem === "string" && phys.selfEsteem.trim()) declared.selfEsteem = phys.selfEsteem.trim().toLowerCase().slice(0, 20);
    const means = typeof r.means === "string" && CLOTHING_MEANS[r.means.trim().toLowerCase()] ? r.means.trim().toLowerCase() : null;
    const job = typeof r.job === "string" && CLOTHING_JOBS[r.job.trim().toLowerCase()] ? r.job.trim().toLowerCase() : null;
    const text = (t) => (typeof t === "string" && t.trim() && t.length <= 60 && !/[\n\r\[\]{}"]/.test(t) ? t.trim() : null);
    return { climate: Weather.climateFor(r.climate !== undefined ? { type: r.climate, hemisphere: r.hemisphere } : null), declared, means, job, jobTitle: text(r.jobTitle), workplace: text(r.workplace) };
  }

  // ---- Applying the actions ----

  // Applies the actions of a turn to the wardrobe, in order. Each is checked by ClothingWear; a refusal changes nothing and
  // is reported, and the next actions go on. place = the hero's place (reach depends on it).
  // Returns { state, minutes, released, results: [{ action, ok, reason, minutes, ... }], refusals: [result] }.
  function applyActions(w, actions, opts) {
    const place = opts && opts.place;
    const fallbackPlace = opts && opts.fallbackPlace; // where the hero ended up: tried when something is out of reach at the first place
    let state = w;
    let minutes = 0;
    let released = 0;
    let cost = 0;
    let cents = 0; // shop money moved in this call: spent (+) or received (-)
    const charges = [];
    const bought = [];
    const ordered = [];
    const notes = [];
    const era = opts && Number.isFinite(opts.era) ? opts.era : 1;
    const shop = opts && opts.shop;
    const wallet = () => (opts && Number.isFinite(opts.budgetCents) ? opts.budgetCents - cents - Math.round(cost * 100 * era) : Infinity);
    const results = [];
    const retry = (fn) => { let r = fn(place); if (!r.ok && r.reason === "unreachable" && fallbackPlace) { const r2 = fn(fallbackPlace); if (r2.ok) r = r2; } return r; };
    const done = (res, a, extra) => { const r = Object.assign({ action: a.action, ok: !!res.ok, reason: res.reason || null, minutes: res.minutes || 0, blockedBy: res.blockedBy || null, where: res.where || null, cleared: res.cleared || null }, extra || {}); results.push(r); if (res.ok) { state = res.state; minutes += res.minutes; released += res.released || 0; } return r; };
    for (const a of Array.isArray(actions) ? actions : []) {
      const refuse = (reason, extra) => results.push(Object.assign({ action: a.action, ok: false, reason, minutes: 0 }, extra || {}));
      if (a.action === "dress" || (a.action === "undress" && a.items)) {
        const ids = [];
        let bad = null;
        for (const ref of a.items) { const r = resolveItem(state, ref); if (r.id) ids.push(r.id); else bad = bad || { reason: r.reason, ref }; }
        if (bad && !ids.length) { refuse(bad.reason, { ref: bad.ref }); continue; }
        const res = a.action === "dress" ? ClothingWear.dress(state, ids, { place }) : ClothingWear.undress(state, ids, { place });
        if (fallbackPlace) { const again = a.action === "dress" ? ClothingWear.dress(res.state, ids, { place: fallbackPlace }) : null; if (again && again.minutes > 0) { res.state = again.state; res.minutes += again.minutes; res.results = res.results.map((x) => (x.ok ? x : (again.results.find((y) => y.id === x.id) || x))); res.ok = res.results.every((x) => x.ok); } }
        const failed = res.results.find((x) => !x.ok);
        state = res.state; minutes += res.minutes; released += res.released || 0;
        results.push({ action: a.action, ok: res.ok && !bad, reason: failed ? failed.reason : bad ? bad.reason : null, minutes: res.minutes, ids, blockedBy: failed ? failed.blockedBy : null, failedItem: failed ? failed.id : null });
        continue;
      }
      if (a.action === "buy" || a.action === "try") {
        const mk = (ok, reason, extra) => results.push(Object.assign({ action: a.action, ok, reason, minutes: ok ? 4 : 0, sku: a.sku }, extra || {}));
        if (!shop || !shop.offers) { mk(false, "no_shop"); continue; }
        if (shop.isOpen && !shop.isOpen(opts.clockMs)) { mk(false, "closed"); continue; }
        if (!a.sku && a.label) a.sku = skuByName(shop.offers.filter((o) => !bought.includes(o.sku)), a.label);
        const offer = shop.offers.find((o) => o.sku === a.sku && !bought.includes(o.sku));
        if (!offer) { mk(false, shop.sold && shop.sold.includes(a.sku) ? "sold" : "unknown_sku"); continue; }
        const lab = Clothing.label(offer.item);
        if (a.action === "try") { notes.push(Shop.tryOn(offer.item, state.physique)); minutes += 4; mk(true, null, { label: lab }); continue; }
        if (offer.cents > wallet()) { mk(false, "cannot_afford", { label: lab }); continue; }
        const b = Shop.buy(state, offer);
        if (!b.ok) { mk(false, b.reason, { label: lab }); continue; }
        state = b.state; minutes += 4; cents += offer.cents; bought.push(offer.sku);
        charges.push({ cents: offer.cents, kind: "clothes", text: "bought " + lab });
        let worn = false;
        if (a.wear) { const wr = ClothingWear.wear(state, b.id, { place }); if (wr.ok) { state = wr.state; minutes += wr.minutes; released += wr.released || 0; worn = true; } }
        mk(true, null, { label: lab, item: b.id, worn, cents: offer.cents });
        continue;
      }
      if (a.action === "order") {
        const online = opts && opts.online;
        const mk = (ok, reason, extra) => results.push(Object.assign({ action: "order", ok, reason, minutes: ok ? 2 : 0, sku: a.sku }, extra || {}));
        if (!online || !online.mode) { mk(false, "no_online"); continue; }
        if (!a.sku && a.label) a.sku = skuByName(online.offers.filter((o) => !ordered.some((x) => x.sku === o.sku)), a.label);
        const offer = online.offers.find((o) => o.sku === a.sku && !ordered.some((x) => x.sku === o.sku));
        if (!offer) { mk(false, online.sold && online.sold.includes(a.sku) ? "sold" : "unknown_sku"); continue; }
        const lab = Clothing.label(offer.item);
        const fee = ordered.length ? 0 : Shop.deliveryFee(online.mode, offer.cents, online.year);
        if (offer.cents + fee > wallet()) { mk(false, "cannot_afford", { label: lab }); continue; }
        cents += offer.cents + fee; minutes += 2;
        ordered.push({ sku: offer.sku, item: JSON.parse(JSON.stringify(offer.item)), label: lab, cents: offer.cents, mode: online.mode });
        charges.push({ cents: offer.cents, kind: "clothes", text: "ordered " + lab });
        if (fee) charges.push({ cents: fee, kind: "clothes", text: "delivery fee" });
        mk(true, null, { label: lab, cents: offer.cents + fee });
        continue;
      }
      if (a.action === "care") {
        let ids = [];
        let bad = null;
        if (a.items) for (const ref of a.items) { const r = resolveItem(state, ref); if (r.id) ids.push(r.id); else bad = bad || { reason: r.reason, ref }; }
        else if (state.containers.c_basket) ids = state.containers.c_basket.items.slice(0, 8);
        if (!ids.length) { refuse(bad ? bad.reason : "no_need", { ref: bad && bad.ref, task: a.task }); continue; }
        const res = ClothingCare.perform(state, a.task, ids, { place, clockMs: opts && opts.clockMs, rng: opts && opts.rng, shop: shop ? shop.kind : null, budget: Number.isFinite(wallet()) ? wallet() / 100 / era : Infinity });
        const failed = res.failed && res.failed[0];
        if (res.ok || (res.results && res.results.some((x) => x.ok))) {
          state = res.state; minutes += res.minutes; cost += res.cost || 0;
          if (res.cost > 0) charges.push({ cents: Math.round(res.cost * 100 * era), kind: "clothes_care", text: a.task === "pro_repair" ? "repair or alteration" : "dry cleaning" });
        }
        results.push({ action: "care", task: a.task, ok: res.ok && !bad, reason: failed ? failed.reason : res.reason || (bad ? bad.reason : null), minutes: res.minutes || 0, ids, failedItem: failed ? failed.id : null, item: failed ? failed.id : ids[0], cost: res.cost || 0, readyMs: res.readyMs || null, needs: res.needs || null });
        continue;
      }
      if (a.action === "undress") { const res = ClothingWear.undress(state, a.which, { place: fallbackPlace && !place ? fallbackPlace : place }); const failed = res.results.find((x) => !x.ok); state = res.state; minutes += res.minutes; released += res.released || 0; results.push({ action: "undress", ok: res.ok, reason: failed ? failed.reason : null, minutes: res.minutes, blockedBy: failed ? failed.blockedBy : null, failedItem: failed ? failed.id : null }); continue; }
      const found = resolveItem(state, a.item);
      if (!found.id) { refuse(found.reason, { ref: a.item, candidates: found.candidates }); continue; }
      if (a.action === "sell" || a.action === "donate") {
        const mk = (ok, reason, extra) => results.push(Object.assign({ action: a.action, ok, reason, minutes: ok ? 2 : 0, item: found.id }, extra || {}));
        if (!shop || !shop.buys) { mk(false, "no_buyer"); continue; }
        if (shop.isOpen && !shop.isOpen(opts.clockMs)) { mk(false, "closed"); continue; }
        const it = state.items[found.id];
        const why = ClothingCare.blocked(state, found.id, place);
        if (why) { mk(false, why); continue; }
        const value = a.action === "sell" ? Shop.sellValue(it, shop.year || 2024) : 0;
        const r = ClothingCare.discard(state, found.id, { place });
        if (!r.ok) { mk(false, r.reason); continue; }
        state = r.state; minutes += 2;
        if (value > 0) { cents -= value; charges.push({ cents: -value, kind: "clothes", text: "sold a garment" }); }
        mk(true, null, { cents: -value });
        continue;
      }
      if (a.action === "discard") { done(ClothingCare.discard(state, found.id, { place }), a, { item: found.id }); continue; }
      if (a.action === "wear") {
        // What is in the way (the pyjamas when the shirt goes on) comes off first, as for a person: told in a note.
        const before = state;
        const r = done(retry((pl) => ClothingWear.wear(state, found.id, { place: pl, auto: true })), a, { item: found.id });
        const cl = r.ok && r.cleared ? [...new Set(r.cleared)] : [];
        if (cl.length) notes.push(`To put on the ${label(before, found.id)}, the ${cl.map((id) => label(before, id)).join(" and the ")} had to come off first: ${cl.length > 1 ? "they are" : "it is"} off now.`);
      }
      else if (a.action === "adjust") done(ClothingWear.adjust(state, found.id, a.key, a.value), a, { item: found.id, key: a.key });
      else if (a.action === "remove") {
        let to;
        if (a.to) { const c = resolveContainer(state, a.to); if (!c.id) { refuse("unknown_container", { ref: a.to, item: found.id }); continue; } to = c.id; }
        // What is over the garment comes off first, as it would for a person (the AI often forgets the order): told in a note.
        const before = state;
        const r = done(retry((pl) => ClothingWear.remove(state, found.id, { place: pl, to, auto: true })), a, { item: found.id });
        const cl = r.ok && r.cleared ? r.cleared : [];
        if (cl.length) notes.push(`To take off the ${label(before, found.id)}, the ${cl.map((id) => label(before, id)).join(" and the ")} had to come off first: ${cl.length > 1 ? "they are" : "it is"} off now.`);
      } else if (a.action === "move") {
        const c = resolveContainer(state, a.to);
        if (!c.id) { refuse("unknown_container", { ref: a.to, item: found.id }); continue; }
        done(retry((pl) => ClothingWear.move(state, found.id, c.id, { place: pl })), a, { item: found.id, container: c.id });
      }
    }
    return { state, minutes: Math.round(minutes * 10) / 10, released: Math.round(released * 10) / 10, cost, charges, bought, ordered, notes, results, refusals: results.filter((r) => !r.ok) };
  }

  // ---- Facts for the prompt ----

  const label = (w, id) => (w.items[id] ? Clothing.label(w.items[id]) : "a garment");
  // "are" for things that come in pairs or plurals (jeans, trousers, shoes, socks), "is" for the rest.
  const isAre = (w, id) => { const n = w.items[id] ? CLOTHING_TYPE_BY_ID[w.items[id].type].name : ""; return /s$/.test(n) && !/(ss|dress)$/.test(n) ? "are" : "is"; };
  const placeName = (key) => (key === "home" ? "at home" : key === "carried" ? "in the bag" : `at ${String(key).split(":")[1] || "another place"}`);

  // One sentence per refusal, to tell the AI what could not be done at the last turn (no ids, no numbers).
  function refusalsToPrompt(w, refusals) {
    const out = [];
    for (const r of (refusals || []).slice(0, CLOTHING_MAX_REFUSALS)) {
      const what = r.label ? r.label : r.item && w.items[r.item] ? label(w, r.item) : r.failedItem && w.items[r.failedItem] ? label(w, r.failedItem) : r.ref && r.ref.label ? `"${r.ref.label}"` : "that garment";
      const blockers = (r.blockedBy || []).filter((id) => w.items[id]).map((id) => label(w, id)).slice(0, 2).join(" and ");
      let text;
      switch (r.reason) {
        case "unknown_item": text = `There is no garment ${r.ref && r.ref.label ? `called "${r.ref.label}"` : "like that"} among the hero's clothes.`; break;
        case "ambiguous": text = `"${r.ref && r.ref.label}" could mean several garments: ${(r.candidates || []).filter((id) => w.items[id]).map((id) => label(w, id)).join(", ")}.`; break;
        case "unreachable": {
          const c = r.container && w.containers[r.container];
          const where = r.where || (c && c.place);
          text = `The ${what} is ${where ? placeName(where) : "elsewhere"}, out of reach here.`;
          break;
        }
        case "not_pierced": text = `The ${what} could not be put on: the hero has no piercing for it (no pierced ${r.spot === "ears" ? "ear" : r.spot || "spot"}).`; break;
        case "slot_taken": text = `The ${what} could not be put on: ${blockers || "something else"} is already worn there.`; break;
        case "covered_by": text = `The ${what} could not be put on or taken off: ${blockers || "something"} is over it.`; break;
        case "cannot_clear": text = `The ${what} could not be changed: ${blockers || "something"} is in the way.`; break;
        case "busy": text = `The ${what} is ${r.task === "dry_clean" ? "at the dry cleaner" : r.task === "pro_repair" ? "being repaired" : "in the machine"} and cannot be used until the task is done.`; break;
        case "wrong_place": text = r.needs === "home" || !r.needs ? `The ${what} cannot be looked after here: it needs the hero's home.` : `That needs ${r.needs}, and the hero is not at one.`; break;
        case "cannot_afford": text = r.action === "buy" || r.action === "order" ? `The hero could not afford the ${what}: it was not ${r.action === "order" ? "ordered" : "bought"}.` : `The hero could not afford the work on the ${what}.`; break;
        case "closed": text = "The shop is closed: nothing was bought, sold or handed in."; break;
        case "no_online": text = "The hero cannot order clothes from here and now: nothing was ordered."; break;
        case "no_shop": text = "The hero is not in a clothes shop: nothing is for sale here."; break;
        case "unknown_sku": text = "That is not for sale here."; break;
        case "sold": text = "That was already sold."; break;
        case "no_buyer": text = "Nobody here buys or takes clothes."; break;
        case "too_many": text = "That is too many garments for one task."; break;
        case "care_label": text = `The ${what} cannot go through that: its care label says otherwise.`; break;
        case "no_need": text = `The ${what} does not need that.`; break;
        case "not_wet": text = `The ${what} is not wet: there is nothing to dry.`; break;
        case "wet": text = `The ${what} is too wet to be ironed.`; break;
        case "needs_specialist": text = `The ${what} needs a tailor or a cobbler: it cannot be mended at home.`; break;
        case "already_worn": text = `The ${what} is already worn.`; break;
        case "not_worn": text = `The ${what} is not worn.`; break;
        case "worn_item": text = `The ${what} is worn: it must be taken off first.`; break;
        case "full": text = "There is no room left there."; break;
        case "same_container": text = `The ${what} is already there.`; break;
        case "unknown_container": text = "There is no such place to put it."; break;
        case "not_adjustable": text = `The ${what} cannot be adjusted that way.`; break;
        case "bad_value": text = `The ${what} cannot be adjusted that way.`; break;
        default: text = r.item || r.failedItem ? `The ${what} could not be handled.` : "That could not be done.";
      }
      out.push(text);
    }
    return out;
  }

  const COMFORT_WORDS = ["slightly uncomfortable", "uncomfortable", "painful"];
  const THERMAL_WORDS = { freezing: "freezing", cold: "cold", cool: "a bit cool", warm: "warm", hot: "hot", sweltering: "sweltering hot" };

  // The comfort of the clothes as facts: garments that hurt, cold or heat, wet clothes, sore skin. No numbers.
  function comfortFacts(w, profile) {
    const facts = [];
    for (const n of profile.itemNotes) if (w.items[n.id]) facts.push(`the ${label(w, n.id)} ${isAre(w, n.id)} ${COMFORT_WORDS[n.level - 1]}`);
    if (THERMAL_WORDS[profile.thermal.state]) facts.push(`the hero is ${THERMAL_WORDS[profile.thermal.state]}`);
    if (profile.dampPerHour > 1) facts.push("some of the clothes are wet");
    for (const zone of Object.keys(profile.skin)) {
      const plural = zone !== "neck";
      const state = profile.skin[zone];
      facts.push(state === "a raw blister" ? `the ${zone} ${plural ? "have" : "has"} a raw blister` : `the ${zone} ${plural ? "are" : "is"} ${state}`);
    }
    return facts;
  }

  const EXPOSURE_WORDS = { nude: "The hero is not wearing anything.", underwear: "The hero is in underwear.", partly_clothed: "The hero is partly dressed.", clothed: "" };
  const KEY_ZONES = ["shoulders", "chest", "back", "belly", "upperArms", "forearms", "hips", "buttocks", "groin", "thighs", "knees", "calves"];

  // What is exposed, in words.
  function exposureFacts(w) {
    const d = ClothingWear.describeExposure(w);
    const zones = ClothingWear.exposure(w);
    const lines = [];
    if (EXPOSURE_WORDS[d.level]) lines.push(EXPOSURE_WORDS[d.level]);
    const show = KEY_ZONES.filter((z) => zones[z] !== "covered" && (d.level === "clothed" || d.level === "partly_clothed"));
    const word = (z) => `${z.replace(/([A-Z])/g, " $1").toLowerCase()} (${zones[z] === "sheer" ? "seen through" : zones[z] === "partly" ? "partly" : "bare"})`;
    if (show.length) lines.push("Visible: " + show.map(word).join(", ") + ".");
    return lines;
  }

  // The garments within reach, with their ids, by container (the AI must use these ids). Worn ones first.
  function reachLines(w, place, clockMs) {
    const lines = [];
    const entry = (id) => {
      const it = w.items[id];
      const task = it && it.task ? ` (${it.task.kind === "dry_clean" ? "at the dry cleaner" : it.task.kind === "pro_repair" ? "being repaired" : it.task.kind === "tumble" ? "in the dryer" : "in the wash"}, ready in ${ClothingCare.readyIn(it.task, clockMs || 0)})` : "";
      return `[${id}] ${label(w, id)}${task}`;
    };
    const layer = (id) => Math.max(...CLOTHING_TYPE_BY_ID[w.items[id].type].occupies.map((s) => CLOTHING_SLOTS[s]));
    const worn = wornIds(w).sort((a, b) => layer(b) - layer(a)); // outermost first: that is the order to take them off
    lines.push("Wearing: " + (worn.length ? worn.map(entry).join("; ") : "nothing") + ".");
    let budget = CLOTHING_MAX_LISTED;
    const elsewhere = new Set();
    for (const id of Object.keys(w.containers)) {
      const c = w.containers[id];
      if (!c.items.length) continue;
      if (!ClothingWear.reachable(w, c, place)) { elsewhere.add(c.place); continue; }
      // What is in a task (the wash, the dry cleaner) is always listed: the AI must be able to tell it is not available.
      const busy = c.items.filter((i) => w.items[i] && w.items[i].task);
      const shown = busy.concat(c.items.filter((i) => !busy.includes(i)).slice(0, Math.max(0, budget - busy.length)));
      budget = Math.max(0, budget - shown.length);
      const more = c.items.length - shown.length;
      if (shown.length) lines.push(`In the ${c.name} (${c.id}): ${shown.map(entry).join("; ")}${more > 0 ? `; and more not listed` : ""}.`);
      else lines.push(`In the ${c.name} (${c.id}): more clothes, not listed.`);
    }
    if (elsewhere.size) lines.push("Other clothes are " + [...elsewhere].map(placeName).join(" and ") + ", out of reach here.");
    return lines;
  }

  // The block inserted in the narration prompt. ctx = { wardrobe, place, climate, seed, clockMs, sheet (looks), body, job,
  // company, observer, activity, refusals (of the previous turn) }. Everything in it is a fact; it contains ids but no numbers.
  function block(ctx) {
    const w = ctx.wardrobe;
    if (!w) return "";
    const lines = ["# Clothes, weather and appearance (computed by the app: facts to respect)"];
    const amb = ctx.climate ? Weather.ambient(ctx.climate, ctx.seed || 0, ctx.clockMs || 0, ctx.place) : null;
    if (amb) lines.push("Weather: " + Weather.describe(amb));
    lines.push(...reachLines(w, ctx.place, ctx.clockMs));
    lines.push(...exposureFacts(w));
    if (ctx.shop) lines.push(...Shop.block(ctx.shop));
    if (ctx.online) lines.push(...Shop.onlineBlock(ctx.online));
    const hero = ctx.body ? ctx.body.hero : undefined;
    const profile = ClothingComfort.profile(w, { ambient: amb || undefined, activity: ctx.activity || "idle", hero });
    const comfort = comfortFacts(w, profile);
    if (comfort.length) lines.push("Comfort: " + comfort.join("; ") + ".");
    if (ctx.sheet) {
      const assessment = Appearance.assess({ sheet: ctx.sheet, wardrobe: w, place: ctx.place, job: ctx.job, company: ctx.company, observer: ctx.observer, thermal: profile.thermal, marks: ctx.marksVisible });
      lines.push(...Appearance.toPrompt(assessment, Appearance.selfView(ctx.sheet, assessment)));
    }
    const refusals = refusalsToPrompt(w, ctx.refusals);
    if (refusals.length) lines.push("Last turn the app could not do: " + refusals.join(" "));
    const notes = (ctx.notes || []).filter((n) => typeof n === "string").slice(0, 6);
    if (notes.length) lines.push("Since the last paragraph, the app noted (tell it naturally, without changing it): " + notes.join(" "));
    lines.push(
      "",
      "Rules for the clothes:",
      "- The garments above are the only ones the hero has. Never invent a garment, a colour, a stain, a tattoo or a piece of jewellery, and do not describe the hero's clothes differently from the lists.",
      "- If the player's action needs a garment that is not within reach or does not exist, the hero tries and fails, or does without; never produce it.",
      "- Describe comfort, warmth and how the clothes look naturally from the facts; never give numbers.",
      "- Clothes are bought only in a place named as a clothes shop (a clothes shop, a department store, a boutique, a shoe shop, a sports shop, a market stall, a second-hand shop); a tailor or a cobbler repairs and alters. Only what is listed for sale exists there. When the app lists garments that can be ordered from home, one of them can also be ordered with the action order and arrives in a few days.",
      "- Report what changed in the footer \"clothing\", using the ids in brackets and the container ids in parentheses. The app only knows what the footer says: a garment you narrate putting on, taking off, washing, ironing, mending, buying or selling but leave out of the footer did not happen.",
      "- Garments come off from the outside in (the Wearing list is outermost first): a coat before the jumper under it, the jumper before the shirt. List them in that order (the app takes off what is in the way, but you must narrate it). To change outfit use the action dress with the list of ids: it takes off what is in the way. wear puts a garment on (the app takes off what is in its place); remove only works on what is worn now (see the lists).",
      "- To sell or give away a garment use the action sell or donate with its id, not a money entry.",
      "- To buy a garment, use the clothing action buy with the sku the shop lists for it (try for trying it on); do not report it as money, the app charges the price itself.",
    );
    return lines.join("\n");
  }

  // Footer additions (see src/prompts.js).
  const jsonFields = ', "clothing": [{"action": <action>, "item": <id>}]';
  const formatLines = [
    "- clothing: EVERY change of clothes of your paragraph, in order (0 to " + CLOTHING_MAX_ACTIONS + " entries): each garment put on, taken off, moved, adjusted, washed, dried, ironed, mended, thrown away, tried, bought or sold. [] only if no garment at all changed or was handled. Example: [{\"action\": \"wear\", \"item\": \"i12\"}, {\"action\": \"care\", \"task\": \"iron\", \"items\": [\"i7\"]}]. action is one of: wear (put on the item), remove (take the item off; optional \"to\": a container id), move (put the item in the container \"to\"), adjust (\"key\" and \"value\": buttons closed|open, sleeves down|rolled, tucked true|false), undress (\"which\": clothes or all), dress (\"items\": a list of ids), care (\"task\": wash, hand_wash, tumble, iron, repair, clean or dry_clean; \"items\": a list of ids, or \"which\": \"basket\" for the laundry basket), discard (throw the item away), buy (\"sku\": the sku of an item for sale, optional \"wear\": true to put it on at once), order (\"sku\": a sku offered for ordering from home; it arrives in a few days), try (\"sku\"), sell and donate (\"item\": an id; second-hand shops only); care also takes the task pro_repair at a tailor or a cobbler. Washing and drying take time: the garments stay in the machine until they are done. Use only the ids shown in the lists. Entries are applied before the activities of the turn; add \"when\": \"after\" for a change that happens at the end of them (taking a coat off on arrival).",
  ];
  const initJsonFields = ', "climate": <climate>, "physique": {"age": <number>, "build": <build>, "heightCm": <number>, "presentation": <presentation>, "looks": <word>}, "means": <means>, "job": <job>, "jobTitle": <text>, "workplace": <text>';
  const initFormatLines = [
    "- climate: the climate of the setting among temperate, oceanic, mediterranean, continental, subarctic, tropical, arid (add \"hemisphere\": \"south\" if it applies).",
    "- physique: only what the setup description states about the hero (age, build among slim, average, athletic, stocky, heavy; height in cm; presentation among feminine, masculine, mixed; looks as one word such as plain, attractive or striking); leave out anything that is not stated.",
    "- means: tight, modest, comfortable or wealthy, and job: office, manual, student, retail or none, as far as the description tells.",
    "- jobTitle and workplace: only if the description names them (\"baker\", \"Marlow's bakery\"); otherwise leave them out. Never invent them.",
  ];

  return { block, jsonFields, formatLines, initJsonFields, initFormatLines, parseActions, parseInit, applyActions, resolveItem, resolveContainer, itemRef, refusalsToPrompt, comfortFacts, exposureFacts, reachLines };
})();
