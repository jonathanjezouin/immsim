// View-model of the clothes for the interface (docs/DESIGN-clothing.md, milestone C6): what the "Clothes" panel and the
// comfort chips show, as plain data and text. No DOM here, so it is unit-tested in Node. Depends on the clothing modules.
// The player reads phrases, never numbers; the debug text shows everything.

const ClothingView = (() => {
  const typeOf = (w, id) => CLOTHING_TYPE_BY_ID[w.items[id].type];
  const wornIds = (w) => [...new Set(Object.values(w.worn))];
  const layerOf = (t) => Math.max(...t.occupies.map((s) => CLOTHING_SLOTS[s]));

  // Short state phrases of one garment: "creased", "dirty", "wet", "smelly", "a loose thread"...
  function conditionWords(it) {
    const t = CLOTHING_TYPE_BY_ID[it.type];
    const words = [];
    if (it.cleanliness < 50) words.push("dirty");
    if (t.iron && it.wrinkle >= 50) words.push("creased");
    if ((it.wet || 0) >= 50) words.push("wet");
    if ((it.smell || 0) >= 45) words.push("smelly");
    if (it.breakIn < 0.5 && t.breakIn > 0) words.push("not broken in");
    if (it.task) words.push(it.task.kind === "dry_clean" ? "at the dry cleaner" : it.task.kind === "pro_repair" ? "being repaired" : it.task.kind === "tumble" ? "drying" : "washing");
    return words;
  }

  // The garments worn, outermost first: [{ id, label, notes: [...] }].
  function wearing(w) {
    return wornIds(w).sort((a, b) => layerOf(typeOf(w, b)) - layerOf(typeOf(w, a))).map((id) => ({ id, label: Clothing.label(w.items[id]), notes: conditionWords(w.items[id]) }));
  }

  // The containers of the wardrobe: [{ id, name, here (within reach), items: [{ id, label, notes }] }], empty ones left out.
  function containers(w, place) {
    return Object.keys(w.containers).filter((id) => w.containers[id].items.length).map((id) => {
      const c = w.containers[id];
      return { id, name: c.name, here: ClothingWear.reachable(w, c, place), items: c.items.map((i) => ({ id: i, label: Clothing.label(w.items[i]), notes: conditionWords(w.items[i]) })) };
    });
  }

  // The regions of the "Worn" tab, in reading order. A garment goes to the first region that matches one of its slots.
  const REGIONS = [
    { id: "head", name: "Head", slots: ["head", "ear", "noseJewel", "lipJewel", "browJewel"], always: true },
    { id: "torso", name: "Torso", slots: ["underTop", "baseTop", "midTop", "outer", "navelJewel", "nippleJewel"], always: true },
    { id: "legs", name: "Legs", slots: ["underBottom", "baseBottom"], always: true },
    { id: "feet", name: "Feet", slots: ["socks", "shoes"], always: true },
    { id: "extras", name: "Neck, hands and extras", slots: [], always: false },
  ];
  function regionOf(t) {
    const r = REGIONS.find((g) => g.slots.some((s) => t.occupies.includes(s)));
    return r ? r.id : "extras";
  }

  // The worn garments by region, outermost first: [{ id, name, items: [{ id, name, notes }] }]. The first four regions are always listed (empty = bare).
  function regions(w) {
    const names = Clothing.shortNames(wornIds(w), w.items);
    const worn = wearing(w);
    return REGIONS.map((g) => ({
      id: g.id, name: g.name, always: g.always,
      items: worn.filter((x) => regionOf(typeOf(w, x.id)) === g.id).map((x) => ({ id: x.id, name: names[x.id], notes: x.notes })),
    })).filter((g) => g.items.length || g.always).map(({ id, name, items }) => ({ id, name, items }));
  }

  // The containers of the "Wardrobe" tab: what is within reach, with short names, and a summary of everything that is elsewhere.
  function wardrobeTab(w, place) {
    const all = containers(w, place);
    const here = all.filter((c) => c.here).map((c) => {
      const names = Clothing.shortNames(c.items.map((i) => i.id), w.items);
      return { id: c.id, name: c.name, items: c.items.map((i) => ({ id: i.id, name: names[i.id], notes: i.notes })) };
    });
    const away = all.filter((c) => !c.here);
    return { here, elsewhere: away.length ? { count: away.reduce((n, c) => n + c.items.length, 0), places: away.map((c) => c.name) } : null };
  }

  const TIER_WORDS = { unbranded: "no-name", budget: "budget", mid: "mid-range", premium: "premium", luxury: "luxury" };

  // The read-only card of one garment, in phrases: { title, lines: [string] }. Nothing here acts on the game.
  //   w = the wardrobe, id = the item, place = where the hero is (to say whether the container is within reach).
  function itemCard(w, id, place) {
    const it = w.items[id];
    if (!it) return null;
    const t = CLOTHING_TYPE_BY_ID[it.type];
    const fabric = CLOTHING_FABRICS[it.fabric];
    const lines = [];
    const made = [fabric && fabric.name !== "metal" && !t.name.includes(fabric.name) ? `Made of ${fabric.name}` : null, TIER_WORDS[it.tier] ? `${TIER_WORDS[it.tier]} quality` : null].filter(Boolean);
    if (made.length) lines.push(made.join(", ") + ".");
    const origin = CLOTHING_ORIGINS[it.origin];
    if (origin) lines.push(origin.label.charAt(0).toUpperCase() + origin.label.slice(1) + ".");
    const fit = Clothing.fit(it, w.physique);
    if (CLOTHING_FAMILIES[t.family].sizeKind !== "one") lines.push(`Fit: ${fit.label}.`);
    const state = [Clothing.wearLevel(it)].concat(conditionWords(it), it.defects.map((d) => CLOTHING_DEFECTS.find((x) => x.id === d).label));
    lines.push("Condition: " + state.join(", ") + ".");
    const warm = t.warm * (fabric ? fabric.warm : 1);
    if (!["jewellery", "accessory"].includes(t.family)) lines.push(`Warmth: ${warm < 0.3 ? "light" : warm < 0.7 ? "moderate" : "warm"}.`);
    if (t.reg.length) lines.push("Suits: " + t.reg.map((r) => r.replace(/_/g, " ")).join(", ") + ".");
    const covered = t.covers.length ? t.covers.join(", ") : null;
    if (covered && !["jewellery", "accessory"].includes(t.family)) lines.push("Covers: " + covered + ".");
    if (it.meaning === "heirloom") lines.push("A family heirloom.");
    else if (it.meaning === "gift") lines.push("A gift.");
    let where = null;
    if (wornIds(w).includes(id)) where = "Worn.";
    else {
      const c = Object.values(w.containers).find((x) => x.items.includes(id));
      if (c) where = `${c.name}${ClothingWear.reachable(w, c, place) ? "" : " (not here)"}.`;
    }
    if (where) lines.push("Where: " + where);
    return { title: Clothing.label(it), lines };
  }

  // Comfort chips for the top bar, in the same shape as BodyView.chips: cold or heat, wet clothes, a garment that hurts, sore skin.
  function chips(w, profile) {
    const out = [];
    const t = profile.thermal.state;
    if (["freezing", "cold", "cool"].includes(t)) out.push({ id: "cold", name: t === "cool" ? "Cool" : "Cold", icon: "🥶", label: t === "freezing" ? "freezing" : t === "cold" ? "cold" : "a bit cool", band: t === "freezing" ? 4 : t === "cold" ? 3 : 1, tone: t === "freezing" ? "critical" : t === "cold" ? "strong" : "mild", trend: null });
    if (["warm", "hot", "sweltering"].includes(t) && t !== "warm") out.push({ id: "heat", name: t === "hot" ? "Hot" : "Sweltering", icon: "🥵", label: t === "hot" ? "hot" : "sweltering hot", band: t === "hot" ? 3 : 4, tone: t === "hot" ? "strong" : "critical", trend: null });
    if (profile.dampPerHour > 1) out.push({ id: "wet", name: "Wet", icon: "💧", label: "some of the clothes are wet", band: 2, tone: "medium", trend: null });
    const worst = profile.itemNotes.slice().sort((a, b) => b.level - a.level)[0];
    if (worst && worst.level >= 2 && w.items[worst.id]) {
      out.push({ id: "garment", name: "Hurts", icon: "👟", label: `the ${Clothing.label(w.items[worst.id])} ${/s$/.test(typeOf(w, worst.id).name) && !/(ss|dress)$/.test(typeOf(w, worst.id).name) ? "are" : "is"} ${worst.level >= 3 ? "painful" : "uncomfortable"}`, band: worst.level + 1, tone: worst.level >= 3 ? "strong" : "medium", trend: null });
    }
    const skin = Object.keys(profile.skin);
    if (skin.length) out.push({ id: "skin", name: "Sore", icon: "🩹", label: skin.map((z) => `the ${z} ${z === "neck" ? "is" : "are"} ${profile.skin[z].replace(/^a /, "")}`).join("; "), band: 3, tone: "medium", trend: null });
    return out;
  }

  // Everything the Clothes panel shows. data = { wardrobe, place, ambient, profile, assessment, self } (see Game.clothesNow).
  function panel(data) {
    const w = data.wardrobe;
    if (!w) return null;
    const exposure = ClothingProtocol.exposureFacts(w);
    return {
      weather: data.ambient ? Weather.describe(data.ambient) : "",
      wearing: wearing(w),
      exposure,
      comfort: ClothingProtocol.comfortFacts(w, data.profile),
      appearance: data.assessment ? Appearance.toPrompt(data.assessment, data.self) : [],
      containers: containers(w, data.place),
      regions: regions(w),
      wardrobe: wardrobeTab(w, data.place),
      marks: data.marks ? Marks.panel(data.marks, w) : [],
      orders: Array.isArray(data.orders) ? data.orders : [],
      intimacy: data.intimacy && data.intimacy.adult ? { tone: data.intimacy.tone, scene: data.intimacy.scene } : null,
      shop: data.shop ? { kind: CLOTHING_SHOPS[data.shop.kind].label, hours: Shop.hoursWords(data.shop.kind, data.shop.clockMs, data.shop.year), open: data.shop.isOpen(data.shop.clockMs), offers: data.shop.offers.map((o) => Shop.offerLine(o, data.shop.currency)) } : null,
    };
  }

  const pad = (t, n) => String(t).padEnd(n);
  const num = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : String(x));

  // The debug text of the clothes: every item with its numbers, the skin, the looks sheet, the last turn's journal.
  function debugText(data) {
    const w = data.wardrobe;
    if (!w) return "No clothes yet: the wardrobe is created by the first turn.";
    const lines = [];
    const p = w.physique;
    lines.push("CLOTHES", `climate ${JSON.stringify(data.climate)}   profile ${JSON.stringify(data.profile)}`);
    lines.push(`physique: ${p.age} y, ${p.build}, ${p.heightCm} cm, ${p.presentation}; sizes top ${CLOTHING_SIZE_LETTERS[p.sizes.top]}, bottom ${CLOTHING_SIZE_LETTERS[p.sizes.bottom]}, shoes ${p.sizes.shoe}`);
    if (data.ambient) lines.push(`ambient: ${data.ambient.tempC} C (outdoors ${data.ambient.outdoorC}), exposure ${data.ambient.exposure}, rain ${data.ambient.raining ? "yes" : "no"}`);
    if (data.profile) {
      const th = data.profile.thermal;
      lines.push(`thermal: ${th.state} delta ${th.delta} (neutral ${th.neutralC}, insulation ${th.insulation}), heat ${num(th.heat)} cold ${num(th.cold)} sweat ${num(th.sweat)}; discomfort ${num(data.profile.discomfortPerHour)}/h (clothes ${num(Object.values(data.profile.items).reduce((a, b) => a + b, 0))}, damp ${num(data.profile.dampPerHour)}, skin ${num(data.profile.skinPain)})`);
    }
    lines.push(`skin: ${Object.keys(w.skin).map((z) => `${z} ${num(w.skin[z], 0)}`).join("  ")}`);
    lines.push("", pad("WORN", 5) + pad("item", 56) + "strain wet clean wrinkle smell breakIn");
    const row = (id, loc) => { const it = w.items[id]; return `${pad(id, 5)}${pad(Clothing.label(it).slice(0, 54), 56)}${pad(num(it.strain), 7)}${pad(num(it.wet, 0), 4)}${pad(num(it.cleanliness, 0), 6)}${pad(num(it.wrinkle, 0), 8)}${pad(num(it.smell, 0), 6)}${num(it.breakIn, 2)}${loc ? "  " + loc : ""}`; };
    for (const id of wornIds(w)) lines.push(row(id, ""));
    for (const c of Object.values(w.containers)) { if (!c.items.length) continue; lines.push("", `${c.name.toUpperCase()} (${c.id}, ${c.place}) ${c.items.length}/${c.capacity}`); for (const id of c.items) lines.push(row(id, "")); }
    const s = data.sheet;
    if (s) {
      lines.push("", "LOOKS", `face ${s.dims.face}  body ${s.dims.body}  skin ${s.dims.skin}  bearing ${s.dims.bearing}  fitness ${num(s.fitness, 0)}  grooming ${num(s.grooming, 0)}`, `vanity ${s.vanity}  modesty ${s.modesty}  self-esteem ${s.selfEsteem}  features ${s.features.map((f) => f.id).join(", ") || "-"}`);
      lines.push(`body shame ${Object.keys(s.bodyShame).filter((z) => s.bodyShame[z] >= 50).map((z) => `${z} ${s.bodyShame[z]}`).join(", ") || "-"}   codes ${Object.keys(s.codes).map((m) => `${m} ${s.codes[m]}`).join(" ")}`);
    }
    if (data.assessment) {
      const a = data.assessment;
      lines.push(`appearance here (${a.context}): appeal ${a.appeal.score} (${a.appeal.label}), overall ${a.overall.score} (${a.overall.label}); formality ${a.outfit.formality}, coherence ${a.outfit.coherence}, reveal ${a.outfit.reveal}, condition ${a.outfit.condition}, fit ${a.outfit.fit}`);
      lines.push("tags: " + (a.tags.map((t) => `${t.id} ${t.strength}`).join(", ") || "-"));
    }
    const c = data.lastTurn && data.lastTurn.clothing;
    if (c) {
      lines.push("", "LAST TURN (clothes)");
      for (const r of c.results || []) lines.push(`  ${r.action} ${r.ok ? "ok" : "REFUSED: " + r.reason} (${num(r.minutes)} min)`);
      lines.push(`  minutes ${c.minutes}, released ${c.released}, relieved ${c.relieved}` + ((c.appEvents || []).length ? `, app events ${c.appEvents.map((e) => e.type + " " + e.intensity).join(", ")}` : ""));
    }
    return lines.join("\n");
  }

  return { wearing, containers, regions, wardrobeTab, itemCard, chips, panel, debugText, conditionWords };
})();
