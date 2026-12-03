// Shops (docs/DESIGN-clothing.md §7, milestone C8): what a place sells, when it is open, the stock drawn for a visit (the same
// for the same shop on the same day), the prices, buying, trying on, selling and the services (tailor, cobbler).
// Pure logic. Depends on rng.js, clothing-data.js, clothing.js, money.js (only through the numbers it is given).
//
// A shop is recognised by the words of the name of the place (the AI names the places): "the second-hand shop on the high
// street", "a tailor", "the department store". A place that is not recognised sells no clothes.

const CLOTHING_SHOPS = {
  chain: { label: "clothes shop", tiers: { unbranded: 0.2, budget: 0.5, mid: 0.3 }, origin: "shop_new", size: 14, markup: 1, hours: "retail", buys: false },
  department: { label: "department store", tiers: { budget: 0.2, mid: 0.5, premium: 0.3 }, origin: "shop_new", size: 16, markup: 1.1, hours: "department", buys: false },
  boutique: { label: "boutique", tiers: { mid: 0.2, premium: 0.6, luxury: 0.2 }, origin: "shop_new", size: 8, markup: 1.25, hours: "boutique", buys: false },
  shoes: { label: "shoe shop", tiers: { budget: 0.3, mid: 0.5, premium: 0.2 }, origin: "shop_new", size: 10, markup: 1, hours: "retail", buys: false, families: ["shoes", "socks"] },
  sports: { label: "sports shop", tiers: { budget: 0.3, mid: 0.5, premium: 0.2 }, origin: "shop_new", size: 10, markup: 1.05, hours: "retail", buys: false, register: "sport" },
  market: { label: "market stall", tiers: { unbranded: 0.6, budget: 0.4 }, origin: "shop_new", size: 10, markup: 0.75, hours: "market", buys: false, keepDefects: true },
  second_hand: { label: "second-hand shop", tiers: { budget: 0.3, mid: 0.4, premium: 0.25, luxury: 0.05 }, origin: "second_hand", size: 12, markup: 1, hours: "thrift", buys: true, keepDefects: true },
  tailor: { label: "tailor", service: ["tailor"], hours: "craft" },
  cobbler: { label: "cobbler", service: ["cobbler"], hours: "craft" },
  tattoo: { label: "tattoo studio", service: ["tattoo"], hours: "studio" },
  clinic: { label: "clinic", service: ["clinic"], hours: "clinicHours" },
  // Ordering from home (C8b): never recognised from a place name, offered by the app when the hero asks to order.
  online: { label: "online shop", tiers: { unbranded: 0.15, budget: 0.4, mid: 0.35, premium: 0.1 }, origin: "shop_new", size: 14, markup: 0.95, hours: "always", buys: false, remote: true },
};

// Words of the name of a place -> the kind of shop, first match wins. Not clothes: no entry.
const CLOTHING_SHOP_WORDS = [
  ["tattoo", /\b(tattoo|piercing|ink studio|body art)/], ["clinic", /\b(laser|dermatolog|clinic)/], ["tailor", /\b(tailor|seamstress|alteration)/], ["cobbler", /\b(cobbler|shoe repair|heel bar)/],
  ["second_hand", /(second.?hand|thrift|charity|vintage|oxfam|op shop|jumble|resale)/], ["boutique", /\b(boutique|designer|couture|luxury)/],
  ["department", /\b(department|mall|galleries|emporium)/], ["shoes", /\b(shoe|shoes|footwear)\b/], ["sports", /\b(sport|sports|running|outdoor)/],
  ["market", /\b(market|stall|bazaar)/], ["chain", /\b(clothes|clothing|fashion|menswear|womenswear|apparel|outfitter|garment)/],
];

// Opening hours by kind of day: [from, to] in hours, or null = closed. Index 0 = Sunday.
const CLOTHING_SHOP_HOURS = {
  retail: { week: [9, 18.5], sat: [9, 18], sun: [11, 17], sunFrom: 1994 },
  department: { week: [9, 19], sat: [9, 19], sun: [11, 17], sunFrom: 1994 },
  boutique: { week: [10, 18], sat: [10, 18], sun: null, closed: [1] },
  thrift: { week: [10, 17], sat: [10, 17], sun: null, closed: [1] },
  market: { week: null, sat: [8, 16], sun: [9, 14], sunFrom: 1980, days: [3, 5] , dayHours: [8, 16] },
  craft: { week: [9, 17.5], sat: [9, 12.5], sun: null },
  always: { week: [0, 24], sat: [0, 24], sun: [0, 24] },
  studio: MARK_STUDIO_HOURS.tattoo,
  clinicHours: MARK_STUDIO_HOURS.clinic,
};
// Ordering from home (C8b): by the web from 2000, from a mail-order catalogue between 1950 and 1999, nothing before. Garments cannot
// be tried on, a delivery fee applies under the free threshold (in the money of 2024, scaled by the era), and a garment ordered
// unseen sometimes comes in the wrong size.
const CLOTHING_ONLINE = {
  modes: { online: { from: 2000, label: "online shop", days: [2, 5], fee: 4.5, freeOver: 60 }, catalogue: { from: 1950, label: "mail-order catalogue", days: [7, 14], fee: 3.5, freeOver: 100000 } },
  asked: /\b(order|ordering|ordered|online|website|web ?site|catalogue|catalog|delivery|delivered|parcel|amazon|internet|mail.?order)\b/i,
  misfitChance: 0.12,
  maxOrders: 6,
};
const CLOTHING_SHOP_SALE = { chance: 0.15, factor: 0.7 };
const CLOTHING_SHOP_MAX_LISTED = 14;
const CLOTHING_SELL_SHARE = { new: 0.35, good: 0.28, worn: 0.18, "very worn": 0.08, "worn out": 0.03 }; // of the price new, from a second-hand shop

const Shop = (() => {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const DAY = 86400000;

  // Which kind of shop a place is, or null.
  function kindFor(place) {
    if (!place || typeof place !== "object") return null;
    if (!["shop", "street", "venue", "other"].includes(place.kind)) return null;
    const name = String(place.name || "").toLowerCase();
    for (const [kind, re] of CLOTHING_SHOP_WORDS) if (re.test(name)) return kind;
    return null;
  }

  // A stable key for the shop: the same place gives the same stock on the same day.
  const keyFor = (place) => `${place.kind}:${String(place.name || "").trim().toLowerCase()}`;

  // Hours of a kind of shop on the day of `clockMs`: { open: bool, from, to } (hours, null when closed all day).
  function hours(kind, clockMs, year) {
    const spec = CLOTHING_SHOPS[kind] && CLOTHING_SHOP_HOURS[CLOTHING_SHOPS[kind].hours];
    if (!spec) return { open: false, from: null, to: null };
    const d = new Date(clockMs);
    const dow = d.getUTCDay();
    const h = d.getUTCHours() + d.getUTCMinutes() / 60;
    let range;
    if (spec.days) range = spec.days.includes(dow) || dow === 6 ? (dow === 6 ? spec.sat : spec.dayHours) : dow === 0 && year >= spec.sunFrom ? spec.sun : null;
    else if (dow === 0) range = !spec.sunFrom || year >= spec.sunFrom ? spec.sun : null;
    else if (dow === 6) range = spec.sat;
    else range = spec.closed && spec.closed.includes(dow) ? null : spec.week;
    return range ? { open: h >= range[0] && h < range[1], from: range[0], to: range[1] } : { open: false, from: null, to: null };
  }
  const clockWords = (h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
  function hoursWords(kind, clockMs, year) {
    const hs = hours(kind, clockMs, year);
    if (hs.from === null) return "closed today";
    if (hs.open) return `open until ${clockWords(hs.to)}`;
    return new Date(clockMs).getUTCHours() + new Date(clockMs).getUTCMinutes() / 60 < hs.from ? `closed until ${clockWords(hs.from)}` : "closed for the day";
  }

  const sizeLabel = (item) => {
    const t = CLOTHING_TYPE_BY_ID[item.type];
    const kind = CLOTHING_FAMILIES[t.family].sizeKind;
    return kind === "one" ? "" : kind === "shoe" ? `size ${item.size}` : `size ${CLOTHING_SIZE_LETTERS[item.size] || item.size}`;
  };

  // The stock of a shop for a day. opts = { seed, place, clockMs, year, physique, job, means }. Returns
  // [{ sku: "s1", item (a garment with id "s1"), cents, sale }] sorted by type, the same every time for the same arguments.
  function stock(kindId, opts) {
    const kind = CLOTHING_SHOPS[kindId];
    if (!kind || kind.service) return [];
    const day = Math.floor(opts.clockMs / DAY);
    const rng = Rng.create(`${opts.seed}|${keyFor(opts.place)}|${day}`);
    const era = Money.eraFactor(opts.year);
    const profile = { year: opts.year, job: opts.job || "none" };
    const types = CLOTHING_TYPES.filter((t) => (!kind.families || kind.families.includes(t.family)) && (!kind.register || t.reg.includes(kind.register) || t.family === "shoes")).map((t) => [t, Clothing.typeWeight(t, profile, opts.physique)]).filter(([, w]) => w > 0).map(([t, w]) => [t, w + 0.05]);
    const offers = [];
    let pool = types.slice();
    for (let i = 0; i < kind.size && types.length; i++) {
      if (!pool.length) pool = types.slice();
      const total = pool.reduce((a, [, w]) => a + w, 0);
      let r = rng.next() * total;
      let idx = 0;
      for (; idx < pool.length - 1; idx++) { r -= pool[idx][1]; if (r <= 0) break; }
      const t = pool.splice(idx, 1)[0][0];
      const tierPick = Object.keys(kind.tiers);
      let x = rng.next() * tierPick.reduce((a, k) => a + kind.tiers[k], 0);
      let tier = tierPick[tierPick.length - 1];
      for (const k of tierPick) { x -= kind.tiers[k]; if (x <= 0) { tier = k; break; } }
      const cap = CLOTHING_TIER_CAP[t.family];
      if (cap && CLOTHING_TIER_ORDER.indexOf(tier) > CLOTHING_TIER_ORDER.indexOf(cap)) tier = cap;
      const sku = "s" + (offers.length + 1);
      const item = Clothing.makeItem(rng, t.id, { means: opts.means || "modest", physique: opts.physique, id: sku, tier, origin: kind.origin });
      if (!kind.keepDefects) item.defects = [];
      const sale = rng.chance(CLOTHING_SHOP_SALE.chance);
      offers.push({ sku, item, sale, cents: Math.max(1, Math.round(item.price * 100 * era * kind.markup * (sale ? CLOTHING_SHOP_SALE.factor : 1))) });
    }
    return offers.sort((a, b) => (a.item.type < b.item.type ? -1 : a.item.type > b.item.type ? 1 : 0)).map((o, i) => o); // order only by type: skus keep their draw order
  }

  // The line that tells the AI what is for sale, with the skus to use in the footer.
  function offerLine(o, currency) {
    return `[${o.sku}] ${Clothing.label(o.item)}, ${sizeLabel(o.item)}${o.sale ? ", in the sale" : ""}: ${Money.fmt(o.cents, currency)}`.replace(", : ", ": ");
  }

  // Puts a bought garment in the shopping bag. Returns { ok, state, id } or { ok: false, reason }.
  function buy(w, offer, opts) {
    const bag = w.containers.c_shopping;
    if (!bag) return { ok: false, reason: "full" };
    if (bag.items.length >= bag.capacity) return { ok: false, reason: "full" };
    const next = clone(w);
    const id = "i" + next.nextId++;
    const item = clone(offer.item);
    item.id = id;
    item.loc = "c_shopping";
    next.items[id] = item;
    next.containers.c_shopping.items.push(id);
    return { ok: true, state: next, id };
  }

  // What a second-hand shop gives for a garment, in cents: a share of the price new by its condition, nothing for what is dirty or ruined.
  function sellValue(item, year) {
    const share = CLOTHING_SELL_SHARE[Clothing.wearLevel(item)] || 0.03;
    const cond = (item.cleanliness < 40 ? 0.5 : 1) * (item.defects.length ? 0.7 : 1);
    return Math.max(1, Math.round(item.price * 100 * Money.eraFactor(year) * share * cond));
  }

  // A try-on: how the garment fits, in words.
  function tryOn(item, physique) {
    const f = Clothing.fit(item, physique).label;
    const t = CLOTHING_TYPE_BY_ID[item.type];
    const fit = { right: "fits well", snug: "is snug", "too small": "is too small", loose: "is a little loose", "too big": "is too big" }[f];
    const stiff = t.stiff >= 0.6 && item.breakIn < 0.5 ? ", stiff, it will need breaking in" : "";
    return `The ${Clothing.label(item)} ${fit}${stiff}.`;
  }

  // The part of the narration prompt about a shop here: what is open, for sale, and the services. ctx = { kind, place, clockMs, year, offers, currency }.
  function block(ctx) {
    const kind = CLOTHING_SHOPS[ctx.kind];
    if (!kind) return [];
    const lines = [`This is a ${kind.label} (${hoursWords(ctx.kind, ctx.clockMs, ctx.year)}).`];
    const open = hours(ctx.kind, ctx.clockMs, ctx.year).open;
    if (!open) { lines.push("It is closed: nothing can be bought, sold or left here now."); return lines; }
    if (kind.service && !["tailor", "cobbler"].includes(kind.service[0])) return lines; // the studio and the clinic have their own lines (Marks.block)
    if (kind.service) {
      lines.push(kind.service[0] === "tailor" ? "The tailor mends zips, seams, holes and buttons and alters sizes (pro_repair; ready in about three days; the app prices it)." : "The cobbler mends heels and soles and polishes shoes (pro_repair; ready in about three days; the app prices it).");
      return lines;
    }
    if (ctx.offers.length) lines.push("For sale (to buy, copy the sku exactly into the footer, for instance {\"action\": \"buy\", \"sku\": \"s7\"}; to try on: try; the app takes the money; the garment you narrate must be one of these, nothing else is sold here): " + ctx.offers.slice(0, CLOTHING_SHOP_MAX_LISTED).map((o) => offerLine(o, ctx.currency)).join("; ") + ".");
    else lines.push("Nothing is left for sale today.");
    if (kind.buys) lines.push("The shop buys decent second-hand clothes (sell) and takes donations (donate).");
    return lines;
  }

  // ---- Ordering from home (C8b) ----

  // How the hero can order in a year: "online", "catalogue" or null.
  function onlineMode(year) {
    if (year >= CLOTHING_ONLINE.modes.online.from) return "online";
    if (year >= CLOTHING_ONLINE.modes.catalogue.from) return "catalogue";
    return null;
  }
  // The delivery fee in cents for an order of `cents` (free over the threshold).
  function deliveryFee(mode, cents, year) {
    const m = CLOTHING_ONLINE.modes[mode];
    const era = Money.eraFactor(year);
    return cents >= Math.round(m.freeOver * 100 * era) ? 0 : Math.round(m.fee * 100 * era);
  }
  // When a parcel ordered at `clockMs` arrives: a few days later, in the daytime. `rng` decides.
  function arrival(mode, clockMs, rng) {
    const m = CLOTHING_ONLINE.modes[mode];
    const days = rng.int(m.days[0], m.days[1]);
    return Math.floor(clockMs / DAY) * DAY + days * DAY + Math.round(rng.range(9, 17) * 3600000);
  }
  // Puts an order's garment in the parcels by the door (or the shopping bag when there is no room). A garment ordered unseen may
  // come one size off. Returns { ok, state, id, where, misfit } or { ok: false }.
  function deliver(w, order, rng) {
    const box = w.containers.c_parcel && w.containers.c_parcel.items.length < w.containers.c_parcel.capacity ? "c_parcel" : w.containers.c_shopping && w.containers.c_shopping.items.length < w.containers.c_shopping.capacity ? "c_shopping" : w.containers.c_floor ? "c_floor" : null;
    if (!box) return { ok: false };
    const next = clone(w);
    const id = "i" + next.nextId++;
    const item = clone(order.item);
    item.id = id;
    item.loc = box;
    let misfit = false;
    const kind = CLOTHING_FAMILIES[CLOTHING_TYPE_BY_ID[item.type].family].sizeKind;
    if (kind !== "one" && Number.isFinite(item.size) && rng.chance(CLOTHING_ONLINE.misfitChance)) { item.size += rng.chance(0.5) ? 1 : -1; misfit = true; }
    next.items[id] = item;
    next.containers[box].items.push(id);
    return { ok: true, state: next, id, where: box, misfit };
  }
  // "tomorrow", "in about three days", "today": when a parcel is due, in words.
  function dueWords(arriveMs, clockMs) {
    const days = Math.round((Math.floor(arriveMs / DAY) * DAY - Math.floor(clockMs / DAY) * DAY) / DAY);
    return days <= 0 ? "today" : days === 1 ? "tomorrow" : `in about ${days} days`;
  }
  // The online lines of the prompt. ctx = { mode, orders: [{ label, arriveMs }], offers (only when the hero asked), currency, year, clockMs }.
  function onlineBlock(ctx) {
    const lines = [];
    if (ctx.orders && ctx.orders.length) lines.push("Parcels on the way (the app delivers them to the flat): " + ctx.orders.map((o) => `${o.label}, due ${dueWords(o.arriveMs, ctx.clockMs)}`).join("; ") + ".");
    if (ctx.mode && ctx.offers) {
      const m = CLOTHING_ONLINE.modes[ctx.mode];
      const free = m.freeOver < 10000 ? `, free over ${Money.fmt(Math.round(m.freeOver * 100 * Money.eraFactor(ctx.year)), ctx.currency)}` : "";
      lines.push(`The hero can order clothes from the ${m.label} (cannot be tried on; delivery fee ${Money.fmt(Math.round(m.fee * 100 * Money.eraFactor(ctx.year)), ctx.currency)}${free}; arrives in ${m.days[0]} to ${m.days[1]} days; the app takes the money now).`);
      if (ctx.offers.length) lines.push("Available to order (copy the sku exactly into the footer, for instance {\"action\": \"order\", \"sku\": \"s7\"}; the garment you narrate must be one of these): " + ctx.offers.slice(0, CLOTHING_SHOP_MAX_LISTED).map((o) => offerLine(o, ctx.currency)).join("; ") + ".");
      else lines.push("Nothing more is available to order today.");
    }
    return lines;
  }

  return { onlineMode, deliveryFee, arrival, deliver, dueWords, onlineBlock, kindFor, keyFor, hours, hoursWords, stock, offerLine, sizeLabel, buy, sellValue, tryOn, block };
})();
