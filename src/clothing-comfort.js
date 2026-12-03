// Comfort, temperature, wet and dirt (docs/DESIGN-clothing.md §4, milestone C3). Pure logic on the wardrobe state of
// clothing.js, the ambient of weather.js and the hero of body.js. Depends on clothing.js, clothing-wear.js (for the
// relief on removal), weather.js and body.js. Not wired into the game yet (C6): `playTurn` is the single entry point
// the game will call.
//
// Every worn garment has a discomfort per hour (tightness, fit, stiffness while new, itch, heels, worn out) times the
// hero's sensitivity; the sum feeds the body's `discomfort`. Each garment remembers what it caused (`strain`): taking it
// off relieves exactly that share (ClothingWear.remove returns it as `released`; `applyRelief` gives it to the body).
// The weather and the clothes' insulation give cold or heat (more discomfort and stress), rain wets garments, and
// sweat, dirt and creases accumulate. Rubbing builds skin trouble (sore feet, blisters) that outlasts the shoes.

const ClothingComfort = (() => {
  const C = CLOTHING_COMFORT;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const round1 = (x) => Math.round(x * 10) / 10;
  const meta = (activity) => CLOTHING_ACTIVITY[activity] || CLOTHING_ACTIVITY.idle;
  const typeOf = (item) => CLOTHING_TYPE_BY_ID[item.type];
  const wornItems = (w) => [...new Set(Object.values(w.worn))].map((id) => w.items[id]);
  const bodyFrac = (t) => t.covers.filter((z) => C.bodyZones.includes(z)).length / C.bodyZones.length;
  const layerOf = (t) => Math.max(...t.occupies.map((s) => CLOTHING_SLOTS[s]));

  // Discomfort of one worn garment, in points per hour (hero's sensitivity applied).
  function itemRate(item, w, posture, sensitivity) {
    const t = typeOf(item);
    const fit = Clothing.fit(item, w.physique).label;
    const tight = clamp(t.tight * C.tightShare + C.fitLoad[fit], 0, 1.3);
    const stiff = t.stiff * (1 - item.breakIn) * C.stiffShare;
    const itch = CLOTHING_FABRICS[item.fabric].itch * C.itchShare;
    const worn = Clothing.wearFraction(item) >= 1 ? C.wornOut : 0;
    const isShoe = t.family === "shoes";
    const load = isShoe ? CLOTHING_FOOT_LOAD[posture] : CLOTHING_BODY_LOAD[posture];
    const heel = isShoe && t.heel > C.heelFrom ? ((t.heel - C.heelFrom) / C.heelPer) * C.heelShare * CLOTHING_FOOT_LOAD[posture] : 0;
    return (((tight + stiff + itch + worn) * load + heel) * C.k * sensitivity);
  }

  const warmEff = (item) => Math.min(1.4, typeOf(item).warm * CLOTHING_FABRICS[item.fabric].warm) * (1 - 0.6 * (item.wet || 0) / 100);

  function thermalState(delta) {
    let s = C.states[0][1];
    for (const [edge, label] of C.states) if (delta >= edge) s = label;
    return s;
  }

  // The comfort of the hero for a moment: what the clothes, the weather and the skin cost per hour.
  //   ctx = { ambient (from Weather.ambient), activity, hero (body hero sheet) }
  // Returns { discomfortPerHour, stressPerHour, items: { id: points/h }, thermal: { delta, state, insulation, neutralC, heat,
  // cold, sweat }, dampPerHour, skinPain, itemNotes: [{ id, level 1..3 }], skin: { zone: label } }.
  function profile(w, ctx) {
    const a = meta(ctx.activity);
    const sens = ctx.hero && Number.isFinite(ctx.hero.sensitivity) ? ctx.hero.sensitivity : 1;
    const items = {};
    let clothes = 0;
    let insulation = 0;
    let breathNum = 0;
    let breathDen = 0;
    let damp = 0;
    let extremities = 0;
    const worn = wornItems(w);
    for (const item of worn) {
      const t = typeOf(item);
      const rate = itemRate(item, w, a.posture, sens);
      items[item.id] = rate;
      clothes += rate;
      const f = bodyFrac(t);
      insulation += warmEff(item) * f;
      breathNum += CLOTHING_FABRICS[item.fabric].breath * t.breath * f;
      breathDen += f;
      damp += ((item.wet || 0) / 100) * f * C.dampPoints;
      if (["head", "neck", "hands"].includes(t.occupies[0]) || (t.family === "shoes" && t.warm * CLOTHING_FABRICS[item.fabric].warm >= C.extremityWarm)) {
        if (warmEff(item) >= C.extremityWarm) extremities++;
      }
    }
    const amb = ctx.ambient || { tempC: 21, indoor: true };
    if (a.posture === "lying" && amb.indoor) insulation += C.bedding;
    const neutral = C.neutral.base - C.neutral.perInsulation * insulation - C.neutral.perMet * (a.met - 1);
    let delta = amb.tempC - neutral;
    if (delta < 0) delta = Math.min(0, delta + extremities * C.extremityBonus);
    const breath = breathDen > 0 ? breathNum / breathDen : 0.6;
    const heat = delta > C.heat.from ? Math.min(C.heat.max, C.heat.per * (delta - C.heat.from) * (1 - C.heat.breathRelief * breath)) : 0;
    const cold = delta < -C.cold.from ? Math.min(C.cold.max, C.cold.per * (-delta - C.cold.from)) : 0;
    const sweat = delta > C.sweat.from ? (delta - C.sweat.from) * C.sweat.per * a.met : 0;

    // Skin trouble from earlier rubbing hurts even when the shoe is off, a bit less.
    let skinPain = 0;
    const skinLabels = {};
    for (const zone of Object.keys(C.rub.zones)) {
      const rub = (w.skin && w.skin[zone]) || 0;
      if (rub <= 0) continue;
      const covered = worn.some((it) => typeOf(it).covers.some((z) => C.rub.zones[zone].includes(z)));
      skinPain += rub * C.rub.pain * (covered ? 1 : C.rub.uncoveredPain) * sens;
      const label = C.rub.labels.find(([edge]) => rub >= edge);
      if (label) skinLabels[zone] = label[1];
    }
    const thermalPoints = heat + cold;
    const itemNotes = Object.keys(items).filter((id) => items[id] >= 1.2).map((id) => ({ id, level: items[id] >= 4 ? 3 : items[id] >= 2.2 ? 2 : 1 }));
    return {
      discomfortPerHour: clothes + thermalPoints + damp + skinPain,
      stressPerHour: thermalPoints * C.stressShare,
      items, thermal: { delta: round1(delta), state: thermalState(delta), insulation: Math.round(insulation * 100) / 100, neutralC: round1(neutral), heat, cold, sweat },
      dampPerHour: damp, skinPain, itemNotes, skin: skinLabels,
    };
  }

  // ---- Time passing on the clothes ----

  function shieldOver(w, item) {
    const t = typeOf(item);
    const mine = new Set(t.covers);
    const layer = layerOf(t);
    let shield = 0;
    for (const o of wornItems(w)) {
      const ot = typeOf(o);
      if (o.id === item.id || layerOf(ot) <= layer || !ot.covers.some((z) => mine.has(z))) continue;
      shield = Math.max(shield, C.shield[ot.id] || 0);
    }
    return shield;
  }

  // Advances the wardrobe by `minutes` of one activity (in chunks of at most an hour, since break-in and the weather
  // move). ctx = { ambient | ambientAt(ms), activity, hero, startMs }. Returns { state, journal }.
  function advance(w, minutes, ctx) {
    const next = clone(w);
    const a = meta(ctx.activity);
    const journal = { minutes, strain: {}, discomfort: 0 };
    let left = minutes;
    let offset = 0;
    while (left > 1e-9) {
      const chunk = Math.min(60, left);
      const hours = chunk / 60;
      const amb = ctx.ambientAt ? ctx.ambientAt((ctx.startMs || 0) + (offset + chunk / 2) * 60000) : ctx.ambient;
      const prof = profile(next, { ambient: amb, activity: ctx.activity, hero: ctx.hero });
      journal.discomfort += prof.discomfortPerHour * hours;
      const worn = wornItems(next);
      for (const item of worn) {
        const t = typeOf(item);
        const f = CLOTHING_FABRICS[item.fabric];
        const layer = layerOf(t);
        item.wearHours += hours;
        if (t.breakIn > 0 && item.breakIn < 1) {
          const walk = a.posture === "walking" || a.posture === "active" ? 1 : a.posture === "standing" ? 0.5 : 0.25;
          item.breakIn = Math.min(1, item.breakIn + (hours * walk) / t.breakIn);
        }
        const rate = prof.items[item.id] || 0;
        item.strain = a.posture === "lying" ? item.strain * Math.pow(C.strainDecayLying, hours) : Math.min(100, item.strain + rate * hours);
        journal.strain[item.id] = (journal.strain[item.id] || 0) + rate * hours;
        // Dirt, smell, creases.
        const outer = layer >= 2 ? C.dirt.outerFactor : 1;
        const under = ["underTop", "underBottom", "socks"].includes(t.family) ? C.dirt.underwearFactor : 1;
        let dirt = (C.dirt.base + a.dirt * outer + prof.thermal.sweat * C.dirt.sweat * (layer <= 1 ? 1 : 0.3)) * under;
        if (amb && amb.wetFactor > 0 && amb.exposure >= 0.5 && (a.posture === "walking" || a.posture === "active")) {
          if (t.family === "shoes") dirt += C.dirt.mud;
          else if (t.family === "bottom") dirt += C.dirt.mud * 0.5;
        }
        item.cleanliness = Math.max(0, item.cleanliness - dirt * hours);
        item.smell = Math.min(100, (item.smell || 0) + (prof.thermal.sweat * C.smell.sweat + (item.cleanliness < 50 ? C.smell.dirty : 0)) * hours);
        item.wrinkle = Math.min(100, item.wrinkle + C.wrinkle[a.posture] * (t.iron ? f.wrinkle : f.wrinkle * 0.3) * hours + ((item.wet || 0) > 30 ? C.wrinkle.wet * hours : 0));
        // Wet and dry.
        let wetting = 0;
        if (amb && amb.wetFactor > 0) {
          wetting = C.wetPerHour * amb.wetFactor * (1 - shieldOver(next, item)) * (C.absorb[item.fabric] ?? 1) * (t.family === "shoes" ? C.shoesWet : 1);
          if (C.shield[t.id]) wetting *= 0.5; // a raincoat sheds most of it
        }
        const drying = amb && amb.raining && amb.wetFactor > 0 ? 0 : (amb && !amb.indoor ? C.dryOutdoors : C.dryPerHour) * (C.dryFabric[item.fabric] || 1);
        item.wet = clamp((item.wet || 0) + (wetting - drying) * hours, 0, 100);
      }
      // What is not worn dries where it lies.
      for (const item of Object.values(next.items)) {
        if (item.loc === "worn" || !(item.wet > 0)) continue;
        const c = next.containers[item.loc];
        const share = c ? C.dryContainer[c.type] ?? 0.5 : 0.5;
        item.wet = Math.max(0, item.wet - C.dryPerHour * share * (C.dryFabric[item.fabric] || 1) * hours);
      }
      // Rubbing builds up sore skin, which heals slowly once the pressure is off.
      for (const zone of Object.keys(C.rub.zones)) {
        let rate = 0;
        for (const item of worn) if (typeOf(item).covers.some((z) => C.rub.zones[zone].includes(z))) rate += prof.items[item.id] || 0;
        const cur = (next.skin && next.skin[zone]) || 0;
        if (!next.skin) next.skin = {};
        const covered = worn.some((it) => typeOf(it).covers.some((z) => C.rub.zones[zone].includes(z)));
        const heal = C.rub.heal * (covered ? C.rub.healCovered : 1); // skin heals slower under a shoe, even a comfortable one
        next.skin[zone] = clamp(rate > C.rub.from ? cur + (rate - C.rub.from) * C.rub.per * hours : cur - heal * hours, 0, 100);
      }
      left -= chunk;
      offset += chunk;
    }
    return { state: next, journal };
  }

  // ---- Relief ----

  // The event to report to the body for a relief of `points` ("shoes off"), or null if it is too small to notice.
  function reliefEvent(points) {
    for (const [edge, intensity] of C.reliefEvent) if (points >= edge) return { type: "pleasant_sensation", intensity };
    return null;
  }

  // Gives the relief of the garments taken off (`released` from ClothingWear) to the body, IN PLACE, never more than the
  // discomfort the hero has left. Returns { relieved, event }.
  function applyRelief(bodyState, released) {
    const relieved = Math.min(Math.max(0, released || 0) * C.releaseShare, bodyState.values.discomfort);
    if (relieved > 0) Body.add(bodyState, "discomfort", -relieved);
    return { relieved: round1(relieved), event: reliefEvent(relieved) };
  }

  // ---- A whole turn ----

  // Plays the segments of a turn through the body (with the comfort of the worn clothes and the weather as extra rates)
  // and then through the wardrobe, for the time really elapsed. in = { body, wardrobe, segments, clockMs, rng, climate,
  // seed, place, options }. Returns { result (as Body.integrate), wardrobe, ambient (at the end) }.
  function playTurn(inp) {
    const ambientAt = (ms, place) => Weather.ambient(inp.climate, inp.seed, ms, place);
    // `place` may be a function (segment index, segment) -> place, for a turn that changes place.
    const placeFor = typeof inp.place === "function" ? inp.place : () => inp.place;
    const segmentsIn = inp.segments;
    const environment = (info) => {
      const place = placeFor(info.segment, segmentsIn && segmentsIn[info.segment]);
      const prof = profile(inp.wardrobe, { ambient: ambientAt((info.startMs + info.endMs) / 2, place), activity: info.activity, hero: inp.body.hero });
      return { discomfort: prof.discomfortPerHour, stress: prof.stressPerHour };
    };
    const result = Body.integrate(inp.body, inp.segments, inp.clockMs, inp.rng, Object.assign({}, inp.options, { environment }));
    let wardrobe = inp.wardrobe;
    let sheet = inp.sheet || null;
    let t = inp.clockMs;
    result.journal.segments.forEach((seg, i) => {
      const place = placeFor(i, seg);
      const at = (ms) => ambientAt(ms, place);
      if (sheet) {
        const mid = at(t + (seg.minutes * 30000));
        const prof = profile(wardrobe, { ambient: mid, activity: seg.activity, hero: inp.body.hero });
        sheet = Appearance.advanceFitness(Appearance.advanceGrooming(sheet, seg.minutes, seg.activity, { sweat: prof.thermal.sweat, wet: mid.wetFactor > 0 ? 1 : 0 }), seg.minutes, seg.activity);
      }
      wardrobe = advance(wardrobe, seg.minutes, { ambientAt: at, activity: seg.activity, hero: inp.body.hero, startMs: t }).state;
      t += seg.minutes * 60000;
    });
    return { result, wardrobe, sheet, ambient: ambientAt(result.clockMs, placeFor(Math.max(0, result.journal.segments.length - 1), null)) };
  }

  return { profile, advance, applyRelief, reliefEvent, playTurn, itemRate };
})();
