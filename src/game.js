// Game state and the turn pipeline.
//
// A turn = 1. the player writes an action  2. one narration AI call (paragraph + a STATE footer: duration and
// the Bible sections to update)  3. the app applies the effects: it advances the clock, then runs one AI call per
// Bible section flagged in the footer.
//
// Every turn keeps a snapshot of the state from BEFORE it ran (`turn.before`): clock, Bible, body/mood state and random
// generator. Regenerating, deleting or editing the last turn first restores that snapshot, so effects are never applied
// twice and the same inputs give the same result.
//
// Body / mood (docs/DESIGN-v1-body-mood.md): the narration reports the activities and events of the turn in its footer;
// the app integrates them into the body state (src/body.js) and the clock advances by the REAL elapsed time (a sleep can
// be cut short).
//
// Clothes (docs/DESIGN-clothing.md): the first turn creates the wardrobe, the looks sheet and the climate; each turn the
// `clothing` actions of the footer are applied, the activities are played with the comfort of the clothes and the weather,
// the relief of what is taken off goes to the body, and the refusals come back as facts at the next turn (src/clothing-turn.js).

const EXPORT_FORMAT = "immsim";
const EXPORT_VERSION = 6;
const IMPORTABLE_VERSIONS = [1, 2, 3, 4, 5, 6]; // version 1 has no body state, 2 has no place, 3 has no clothes, 4 has no money, 5 has no routine

const game = {
  phase: "setup", // "setup" until the first turn exists, then "playing"
  description: "", // the player's setup description
  clockMs: null, // in-story time (see clock.js)
  bible: emptyBible(),
  body: null, // body / mood state (Body), created by the first turn
  place: null, // where the hero is: { kind, name } (Place), declared by the AI every turn
  wardrobe: null, // the clothes: items, containers, what is worn (Clothing), created by the first turn
  sheet: null, // the looks sheet of the hero (Appearance)
  climate: null, // { type, hemisphere } (Weather), declared in the first footer
  profile: null, // { means, job, year, declared } used to draw the wardrobe
  clothingInfo: null, // { refusals, notes } of the last turn, told to the AI at the next one
  appearanceKey: null, // outfit + context of the last turn: the hero's feelings about the look are only suggested when it changes
  money: null, // the balance, the recurring flows and the ledger (Money), created by the first turn
  moneyInfo: null, // { refusals } of the last turn, told to the AI at the next one
  routineInfo: null, // { missed, notes } of the last turn (duties not attended, agenda actions refused), told to the AI at the next one
  routine: null, // the week of the hero: job and hours, commitments, appointments, sleep window (Routine), created by the first turn
  npcs: null, // the people the hero meets (Npc): who they are, how they stand with the hero, who is present
  intimacy: null, // { tone, scene }: the owner's tone option and the current intimate scene (Intimacy)
  marks: null, // tattoos, piercings, scars and birthmarks of the hero (Marks), created by the first turn
  orders: [], // parcels ordered from home and not yet delivered: [{ id, sku, label, item, cents, mode, placedMs, arriveMs }]
  shops: null, // { log: { "<shop>|<day>": [skus already bought] } }: what was taken from the stock of a visit
  prefs: { needsDisplay: "always" }, // view options kept with the game and across new games: needsDisplay "always" | "relevant"
  seed: null, // seed of the random generator of this game
  rng: null, // the generator itself (Rng); its state is part of every snapshot
  bodyInfo: null, // { crossings, interrupted } of the last turn: "since last turn" for the next prompt
  turns: [], // { action, isInit, narration, durationMinutes (real elapsed), updated, before, dirty, report, journal, interrupted, footer, footerSource }
  busy: false,
  status: "", // what the app is doing while busy
  notice: null, // { type: "error" | "warning" | "info", text }
};

const Game = (() => {
  const hooks = { onChange: () => {}, onStream: () => {} }; // set by the UI

  function notify() { hooks.onChange(); }
  function lastTurn() { return game.turns[game.turns.length - 1] || null; }

  const clone = (value) => (value === undefined || value === null ? null : JSON.parse(JSON.stringify(value)));

  function snapshot() {
    return {
      clockMs: game.clockMs,
      bible: Object.assign({}, game.bible),
      body: game.body ? Body.snapshot(game.body) : null,
      rng: game.rng ? game.rng.getState() : null,
      bodyInfo: clone(game.bodyInfo),
      place: clone(game.place),
      wardrobe: game.wardrobe ? Clothing.snapshot(game.wardrobe) : null,
      sheet: clone(game.sheet),
      climate: clone(game.climate),
      profile: clone(game.profile),
      clothingInfo: clone(game.clothingInfo),
      appearanceKey: game.appearanceKey,
      money: clone(game.money),
      moneyInfo: clone(game.moneyInfo),
      shops: clone(game.shops),
      orders: clone(game.orders),
      marks: clone(game.marks),
      intimacy: clone(game.intimacy),
      npcs: clone(game.npcs),
      routine: clone(game.routine),
      routineInfo: clone(game.routineInfo),
    };
  }
  function restore(snap) {
    game.clockMs = snap.clockMs;
    game.bible = Object.assign({}, snap.bible);
    game.body = snap.body ? Body.restore(snap.body) : null;
    const rng = snap.rng ? Rng.restore(snap.rng) : null;
    if (rng) game.rng = rng;
    game.bodyInfo = clone(snap.bodyInfo);
    game.place = snap.place ? Place.normalize(snap.place) : null;
    game.wardrobe = snap.wardrobe ? Clothing.restore(snap.wardrobe) : null;
    game.sheet = snap.sheet ? clone(snap.sheet) : null;
    game.climate = snap.climate ? Weather.climateFor(snap.climate) : null;
    game.profile = snap.profile ? clone(snap.profile) : null;
    game.clothingInfo = clone(snap.clothingInfo);
    game.appearanceKey = snap.appearanceKey || null;
    game.money = snap.money ? clone(snap.money) : null;
    game.moneyInfo = clone(snap.moneyInfo);
    game.shops = snap.shops ? clone(snap.shops) : null;
    game.orders = snap.orders ? clone(snap.orders) : [];
    game.marks = snap.marks ? clone(snap.marks) : null;
    game.npcs = snap.npcs ? clone(snap.npcs) : null;
    game.routine = snap.routine ? clone(snap.routine) : null;
    game.routineInfo = clone(snap.routineInfo);
    game.intimacy = snap.intimacy ? clone(snap.intimacy) : Intimacy.create(game.intimacy && game.intimacy.tone);
  }

  function randomSeed() { return Math.floor(Math.random() * 4294967296); }

  // A game whose body state is missing (a version 1 save, or a snapshot from before the body existed) gets a default
  // one. Its hero is not considered an adult: nothing says otherwise.
  function ensureBody() {
    if (game.body || !Number.isFinite(game.clockMs)) return;
    if (!game.rng) game.rng = Rng.create(game.seed != null ? game.seed : 0);
    game.body = Body.init(game.rng.fork("hero"), { clockMs: game.clockMs, adult: false });
  }

  // A game whose clothes are missing (a save from before the clothes existed) gets a default wardrobe and looks sheet drawn
  // from the seed: modest means, no particular job, a temperate climate.
  function ensureWardrobe() {
    if (game.wardrobe || !Number.isFinite(game.clockMs)) return;
    if (!game.rng) game.rng = Rng.create(game.seed != null ? game.seed : 0);
    const d = new Date(game.clockMs);
    const profile = game.profile || { means: "modest", job: "none", year: d.getUTCFullYear(), declared: {} };
    game.profile = profile;
    game.climate = game.climate || Weather.climateFor(null);
    game.wardrobe = Clothing.startingWardrobe(game.rng.fork("wardrobe"), { year: profile.year, means: profile.means, job: profile.job, declared: profile.declared, hour: d.getUTCHours() + d.getUTCMinutes() / 60, place: game.place });
    if (!game.sheet) game.sheet = Appearance.drawSheet(game.rng.fork("looks"), profile.declared, { means: profile.means, job: profile.job });
  }

  // A game whose money is missing (a save from before money existed) gets a default one drawn from the seed and the profile.
  function ensureMoney() {
    if (game.money || !Number.isFinite(game.clockMs)) return;
    if (!game.rng) game.rng = Rng.create(game.seed != null ? game.seed : 0);
    const p = game.profile || { means: "modest", job: "none" };
    game.money = Money.start(Money.create(game.rng.fork("money"), { year: new Date(game.clockMs).getUTCFullYear(), means: p.means, job: p.job, currency: p.currency }), game.clockMs);
  }

  // The routine of a hero without one (a new game, or a save from before it): drawn from the profile, the money (the cadence of the pay),
  // the age and the hero's own wake-up hour. `declared` = { title, workplace } when the setup names them.
  function ensureRoutine(declared) {
    if (game.routine || !Number.isFinite(game.clockMs) || !game.wardrobe) return;
    if (!game.rng) game.rng = Rng.create(game.seed != null ? game.seed : 0);
    const p = game.profile || { means: "modest", job: "none" };
    const m = game.money;
    const shift = game.body && game.body.hero ? game.body.hero.chronotypeShiftHours : 0;
    game.routine = Routine.generate(game.rng.fork("routine"), {
      job: p.job, means: p.means, year: new Date(game.clockMs).getUTCFullYear(), age: game.wardrobe.physique.age, wakeHour: BODY_START.usualWakeHour + (Number.isFinite(shift) ? shift : 0),
      pay: m ? { every: m.every, day: m.every === "month" ? m.payDay : 5 } : null, title: declared && declared.title, workplace: declared && declared.workplace,
    });
  }

  // The routine part of a turn: the `routine` actions of the footer, then the duties that ended during the interval. Changes
  // game.routine, game.money (a new job, pay docked for a missed shift of a weekly-paid job) and game.profile. Returns
  // { events (for the body), record (kept on the turn) }.
  const DAY_MS = 86400000;
  function settleRoutine(footer, result, placeEnd, out) {
    ensureRoutine();
    const from = game.clockMs;
    const to = result.clockMs;
    const parsed = Routine.parseActions(footer.raw && footer.raw.routine);
    const p = game.profile || { means: "modest", job: "none" };
    const shift = game.body && game.body.hero ? game.body.hero.chronotypeShiftHours : 0;
    const applied = Routine.applyActions(game.routine, parsed.actions, from, {
      rng: game.rng.fork("routine-turn"), means: p.means, year: new Date(from).getUTCFullYear(), age: game.wardrobe.physique.age,
      wakeHour: BODY_START.usualWakeHour + (Number.isFinite(shift) ? shift : 0), pay: null,
    });
    let state = applied.state;
    if (applied.jobChange) {
      game.profile = Object.assign({}, game.profile, { job: applied.jobChange.job });
      game.money = Money.changeJob(game.money, game.rng.fork("money-turn"), applied.jobChange.job);
      state = Object.assign({}, state, state.job ? { job: Object.assign({}, state.job, { pay: { every: game.money.every, day: game.money.every === "month" ? game.money.payDay : 5 } }) } : {});
    }
    const settled = Routine.settle(state, from, to, [game.place, placeEnd || game.place]);
    state = settled.state;
    const events = [];
    const missedLines = [];
    for (const m of settled.missed) {
      const f = Clock.format(m.startMs);
      missedLines.push(`${m.label} (${f.weekday} ${f.time})`);
    }
    const missedWork = settled.missed.filter((m) => m.kind === "work");
    const strikes = state.strikes.filter((t) => t > to - 30 * DAY_MS).length;
    if (settled.missed.length) events.push({ type: "worry", intensity: strikes >= 3 ? 2 : 1 });
    let docked = 0;
    if (missedWork.length && state.job && state.job.pay.every === "week") {
      const weekly = game.money.income / 4.33;
      const hours = Routine.weeklyHours(state);
      if (hours > 0) {
        docked = Math.round(missedWork.reduce((n, m) => n + m.hours, 0) * weekly / hours);
        if (docked > 0) game.money = Money.charge(game.money, docked, "docked", "pay docked for a missed shift", to, true).state;
      }
    }
    game.routine = Routine.prune(state, to);
    const notes = applied.results.filter((r) => !r.ok).map((r) => `The agenda could not be changed: ${r.text}.`);
    if (docked > 0) notes.push("Pay was docked for the missed shift.");
    game.routineInfo = missedLines.length || notes.length ? { missed: missedLines.slice(0, 4), notes: notes.slice(0, 4) } : null;
    return { events, record: { results: applied.results, ignored: parsed.ignored, missed: settled.missed.map((m) => ({ kind: m.kind, label: m.label, startMs: m.startMs })), kept: settled.kept, docked } };
  }

  // The shop where `place` is, at `clockMs`: its kind, the stock of the day without what was bought, the hours. Null if there is none.
  function shopAt(place, clockMs) {
    const kind = Shop.kindFor(place);
    if (!kind || !game.wardrobe) return null;
    const year = new Date(clockMs).getUTCFullYear();
    const p = game.profile || {};
    const key = Shop.keyFor(place) + "|" + Math.floor(clockMs / 86400000);
    const sold = (game.shops && game.shops.log[key]) || [];
    const offers = Shop.stock(kind, { seed: game.seed || 0, place, clockMs, year, physique: game.wardrobe.physique, job: p.job, means: p.means }).filter((o) => !sold.includes(o.sku));
    return { kind, key, offers, sold, year, buys: !!CLOTHING_SHOPS[kind].buys, place, clockMs, currency: game.money ? game.money.currency : "$", isOpen: (ms) => Shop.hours(kind, ms, year).open };
  }
  // The online shop of the day: how the hero can order (by the web or a catalogue, by the era), its stock without what was ordered.
  function onlineAt(clockMs) {
    const year = new Date(clockMs).getUTCFullYear();
    const mode = Shop.onlineMode(year);
    if (!mode || !game.wardrobe) return null;
    const p = game.profile || {};
    const place = { kind: "online", name: mode };
    const key = Shop.keyFor(place) + "|" + Math.floor(clockMs / 86400000);
    const sold = (game.shops && game.shops.log[key]) || [];
    const offers = Shop.stock("online", { seed: game.seed || 0, place, clockMs, year, physique: game.wardrobe.physique, job: p.job, means: p.means }).filter((o) => !sold.includes(o.sku));
    return { mode, key, offers, sold, year, clockMs, currency: game.money ? game.money.currency : "$" };
  }
  function recordBought(key, skus) {
    if (!skus.length) return;
    if (!game.shops) game.shops = { log: {} };
    game.shops.log[key] = (game.shops.log[key] || []).concat(skus);
    const keys = Object.keys(game.shops.log);
    for (const k of keys.slice(0, Math.max(0, keys.length - 16))) delete game.shops.log[k];
  }

  function ensureNpcs() { if (!game.npcs) game.npcs = Npc.create(); }
  // What the app knows of the hero for the people around: how appealing they look and how they present.
  function heroForNpc() {
    const d = game.sheet && game.sheet.dims;
    return { heroAppeal: d ? (d.face + d.body + d.bearing) / 3 : 50, heroPresentation: game.wardrobe ? game.wardrobe.physique.presentation : "mixed" };
  }
  function ensureIntimacy() { if (!game.intimacy) game.intimacy = Intimacy.create(); }
  // The owner's option: how openly intimate scenes are written. Kept across games.
  function setPref(key, value) {
    if (key === "needsDisplay" && (value === "always" || value === "relevant")) { game.prefs = Object.assign({}, game.prefs, { needsDisplay: value }); notify(); }
  }
  function setTone(tone) { ensureIntimacy(); game.intimacy = Object.assign({}, game.intimacy, { tone: Intimacy.cleanTone(tone) }); notify(); }

  // A game whose marks are missing gets the marks drawn from the seed, the age and the profile. `declared`: what the setup states.
  function ensureMarks(declared) {
    if (game.marks || !game.wardrobe || !Number.isFinite(game.clockMs)) return;
    if (!game.rng) game.rng = Rng.create(game.seed != null ? game.seed : 0);
    const p = game.profile || {};
    const ph = game.wardrobe.physique;
    game.marks = Marks.drawInitial(game.rng, { age: ph.age, presentation: ph.presentation, means: p.means, job: p.job, clockMs: game.clockMs, declared: declared || null });
  }

  // What the prompts need to carry the body state, the place and the clothes, and to ask for segments, events and actions.
  function bodyPart(isInit) {
    if (!isInit) { ensureBody(); ensureWardrobe(); ensureMoney(); ensureRoutine(); ensureMarks(); ensureIntimacy(); ensureNpcs(); }
    const adultHero = !isInit && !!(game.body && game.body.hero.adult);
    const lastAction = !isInit && game.turns.length ? game.turns[game.turns.length - 1].action : "";
    const onlineNow = isInit || !game.wardrobe ? null : onlineAt(game.clockMs);
    const orderLines = (game.orders || []).map((o) => ({ label: o.label, arriveMs: o.arriveMs }));
    const asked = CLOTHING_ONLINE.asked.test(lastAction);
    const online = onlineNow && (asked || orderLines.length) ? { mode: onlineNow.mode, offers: asked ? onlineNow.offers : null, orders: orderLines, currency: onlineNow.currency, year: onlineNow.year, clockMs: game.clockMs } : null;
    const clothes = isInit || !game.wardrobe ? "" : ClothingProtocol.block({
      wardrobe: game.wardrobe, place: game.place, climate: game.climate, seed: game.seed || 0, clockMs: game.clockMs, sheet: game.sheet, body: game.body,
      job: game.profile && game.profile.job, refusals: game.clothingInfo && game.clothingInfo.refusals, notes: game.clothingInfo && game.clothingInfo.notes,
      shop: shopAt(game.place, game.clockMs), online,
    });
    const withClothes = !isInit && !!game.wardrobe;
    const money = isInit || !game.money ? "" : Money.block({ money: game.money, clockMs: game.clockMs, refusals: game.moneyInfo && game.moneyInfo.refusals });
    const withMoney = !isInit && !!game.money;
    const withRoutine = !isInit && !!game.routine;
    const routineBlock = isInit || !game.routine ? "" : Routine.toPrompt(game.routine, game.clockMs, game.routineInfo).join("\n");
    const shopKind = Shop.kindFor(game.place);
    const marksBlock = isInit || !game.marks ? "" : Marks.block({
      marks: game.marks, wardrobe: game.wardrobe, shop: ["tattoo", "clinic"].includes(shopKind) ? shopKind : null, clockMs: game.clockMs, year: new Date(game.clockMs).getUTCFullYear(),
      currency: game.money ? game.money.currency : "$", adult: !!(game.body && game.body.hero.adult), isOpen: (ms) => Shop.hours(shopKind, ms, new Date(ms).getUTCFullYear()).open,
    });
    const withMarks = !isInit && !!game.marks;
    const partner = game.intimacy && game.intimacy.scene && game.npcs ? Npc.find(game.npcs, game.intimacy.scene.partner) : null;
    const intimacyBlock = adultHero ? Intimacy.block({ state: game.intimacy, adult: true, wardrobe: game.wardrobe, sheet: game.sheet, body: game.body, marks: game.marks, partner: partner ? { text: Npc.describe(partner), level: Npc.disposition(partner, heroForNpc()).level } : null }) : "";
    const withNpcs = !isInit && !!game.npcs;
    const npcBlock = withNpcs ? Npc.block({ state: game.npcs }) : "";
    return {
      block: [BodyProtocol.block(isInit ? null : game.body, game.bodyInfo || {}), Place.block(isInit ? null : game.place), clothes, money, routineBlock, marksBlock, npcBlock, intimacyBlock].filter(Boolean).join("\n\n"),
      jsonFields: BodyProtocol.jsonFields + Place.jsonFields + (withClothes ? ClothingProtocol.jsonFields : "") + (withMoney ? Money.jsonFields : "") + (withRoutine ? Routine.jsonFields : "") + (withMarks ? Marks.jsonFields : "") + (withNpcs ? Npc.jsonFields : "") + (adultHero ? Intimacy.jsonFields : ""),
      formatLines: BodyProtocol.formatLines.concat(Place.formatLines, withClothes ? ClothingProtocol.formatLines : [], withMoney ? Money.formatLines : [], withRoutine ? Routine.formatLines : [], withMarks ? Marks.formatLines : [], withNpcs ? Npc.formatLines : [], adultHero ? Intimacy.formatLines : []),
      initJsonFields: BodyProtocol.initJsonFields + ClothingProtocol.initJsonFields + Money.initJsonFields + Marks.initJsonFields,
      initFormatLines: BodyProtocol.initFormatLines.concat(ClothingProtocol.initFormatLines, Money.initFormatLines, Marks.initFormatLines),
    };
  }

  function setBusy(status) {
    game.busy = !!status;
    game.status = status || "";
    notify();
  }
  function setNotice(type, text) { game.notice = text ? { type, text } : null; }

  function context() {
    return { description: game.description, bible: game.bible, clockMs: game.clockMs };
  }

  // ---- Applying the effects of a turn ----

  // Asks the AI for the duration and the sections to update (used after hand edits, or when the STATE line is unusable).
  async function analyzeTurn(turn) {
    const turns = game.turns.slice(0, game.turns.indexOf(turn));
    try {
      const raw = await AIClient.call({ instruction: buildAnalysisPrompt({ ...context(), turns, turn, body: bodyPart(turn.isInit) }) });
      const json = extractJson(raw);
      const footer = normalizeFooter(json, turn.isInit);
      if (footer) return Object.assign(footer, { raw: json, source: "analysis" });
    } catch (e) { /* handled below */ }
    setNotice("warning", `The AI gave no usable duration, so ${Clock.DEFAULT_DURATION_MINUTES} minute was assumed and the world state was not updated.`);
    return { durationMinutes: Clock.DEFAULT_DURATION_MINUTES, update: [], startMs: null, raw: null, source: "default" };
  }

  // Integrates the activities, events and clothing actions of the turn into the body, the wardrobe and the looks, and moves the
  // clock by the real elapsed time (see ClothingTurn for the order).
  function applyBody(turn, footer, placeEnd) {
    if (game.marks && game.wardrobe) game.wardrobe = Marks.syncJewellery(game.marks, game.wardrobe, game.rng.fork("jewel-start"), {}).wardrobe; // old saves: tells the wear rule where the hero is pierced
    const report = BodyProtocol.parseReport(footer.raw, footer.durationMinutes) || BodyProtocol.safeReport();
    const out = ClothingTurn.run({
      body: game.body, wardrobe: game.wardrobe, sheet: game.sheet, place0: game.place, place1: placeEnd || game.place, climate: game.climate, seed: game.seed || 0,
      clockMs: game.clockMs, segments: report.segments, events: report.events, actionsRaw: footer.raw && footer.raw.clothing, rng: game.rng,
      job: game.profile && game.profile.job, lastKey: game.appearanceKey,
      budgetCents: game.money ? Money.available(game.money) : undefined, era: game.money ? Money.eraFactor(game.money.year) : 1,
      marks: game.marks, online: onlineAt(game.clockMs), options: { alarmMs: Routine.alarm(game.routine, game.clockMs) },
      shop0: shopAt(game.place, game.clockMs), shop1: shopAt(placeEnd || game.place, game.clockMs + (report.durationMinutes || 0) * 60000),
    });
    recordBought(out.clothing.bought.before.length ? shopAt(game.place, game.clockMs).key : "", out.clothing.bought.before);
    if (out.clothing.bought.after.length) { const s1 = shopAt(placeEnd || game.place, game.clockMs + (report.durationMinutes || 0) * 60000); if (s1) recordBought(s1.key, out.clothing.bought.after); }
    const result = out.result;
    // Money: pay, rent and bills of the days that passed, what the AI reported, the cost of the care tasks.
    ensureMoney();
    const adv = Money.advance(game.money, result.clockMs);
    const parsedMoney = Money.parseActions(footer.raw && footer.raw.money);
    const spent = Money.applyActions(adv.state, parsedMoney.actions, result.clockMs);
    let money = spent.state;
    const entries = adv.entries.concat(spent.entries);
    for (const ch of out.clothing.charges) { // what the clothes cost (care, buying) or brought (selling)
      if (ch.cents >= 0) money = Money.charge(money, ch.cents, ch.kind, ch.text, result.clockMs, true).state;
      else { money = JSON.parse(JSON.stringify(money)); Money.earn(money, -ch.cents, ch.kind, ch.text, result.clockMs); }
      entries.push({ t: result.clockMs, c: -ch.cents, k: ch.kind, w: ch.text });
    }
    game.money = money;
    game.moneyInfo = { refusals: spent.refusals.slice(0, 4) };
    let moneyEvents = null;
    if (adv.events.length) {
      moneyEvents = Body.applyEvents(out.body, adv.events, result.clockMs);
      out.body = moneyEvents.state;
      result.crossings = result.crossings.concat(moneyEvents.crossings);
    }
    // The agenda: what the footer changes (appointments, leave, a new job), then the duties of this turn's interval (attended or not).
    const routineTurn = settleRoutine(footer, result, placeEnd, out);
    if (routineTurn.events.length) {
      const ev = Body.applyEvents(out.body, routineTurn.events, result.clockMs);
      out.body = ev.state;
      result.crossings = result.crossings.concat(ev.crossings);
    }
    turn.routine = routineTurn.record;
    game.body = out.body;
    game.wardrobe = out.wardrobe;
    // Parcels: what the hero ordered at this turn is on its way; what was due by now is at the door.
    const ordered = out.clothing.ordered || [];
    if (ordered.length) {
      const onl = onlineAt(game.clockMs);
      recordBought(onl ? onl.key : "", ordered.map((o) => o.sku));
      for (const o of ordered) game.orders = (game.orders || []).concat([{ id: `${out.result.clockMs}-${o.sku}`, sku: o.sku, label: o.label, item: o.item, cents: o.cents, mode: o.mode, placedMs: out.result.clockMs, arriveMs: Shop.arrival(o.mode, out.result.clockMs, game.rng.fork("order|" + o.sku + "|" + out.result.clockMs)) }]).slice(-CLOTHING_ONLINE.maxOrders);
    }
    const due = (game.orders || []).filter((o) => o.arriveMs <= out.result.clockMs);
    if (due.length) {
      let w = ClothingCare.ensureContainers(game.wardrobe);
      for (const o of due) {
        const d = Shop.deliver(w, o, game.rng.fork("deliver|" + o.id));
        if (d.ok && Clothing.check(d.state).length === 0) { w = d.state; out.clothing.notes.push(`A parcel arrived: ${o.label} (${d.where === "c_parcel" ? "in the parcels by the door" : d.where === "c_floor" ? "on the floor, the door area being full" : "in the shopping bag"})${d.misfit ? "; ordered unseen, it is not quite the right size" : ""}.`); }
        else out.clothing.notes.push(`The parcel with ${o.label} never arrived.`);
      }
      game.wardrobe = w;
      game.orders = game.orders.filter((o) => o.arriveMs > out.result.clockMs);
    }
    // Marks: what the AI asked for (studio, scar, care), healing, the allergy; paid with the hero's money; pain and the like go to the body.
    ensureMarks();
    ensureIntimacy();
    const year = new Date(result.clockMs).getUTCFullYear();
    const shopKind = Shop.kindFor(placeEnd || game.place);
    const parsedMarks = Marks.parseActions(footer.raw && footer.raw.marks);
    const mk = Marks.applyActions(game.marks, parsedMarks.actions, {
      place: placeEnd || game.place, shop: shopKind, isOpen: (ms) => Shop.hours(shopKind, ms, new Date(ms).getUTCFullYear()).open, clockMs: result.clockMs, era: Money.eraFactor(year),
      walletCents: Money.available(game.money), age: game.wardrobe.physique.age, adult: !!game.body.hero.adult, rng: game.rng.fork("marks-turn"),
    });
    const healed = Marks.advance(mk.state, result.clockMs - result.elapsedMinutes * 60000, result.clockMs, game.rng.fork("marks-heal"));
    const itch = Marks.irritation(healed.state, game.wardrobe, result.elapsedMinutes);
    game.marks = itch.state;
    const jewels = Marks.syncJewellery(game.marks, game.wardrobe, game.rng.fork("jewel"), { starter: true });
    game.wardrobe = jewels.wardrobe;
    out.clothing.notes.push(...jewels.notes);
    for (const ch of mk.charges) { game.money = Money.charge(game.money, ch.cents, ch.kind, ch.text, result.clockMs, true).state; entries.push({ t: result.clockMs, c: -ch.cents, k: ch.kind, w: ch.text }); }
    const marksEvents = mk.events.concat(healed.events, itch.events).slice(0, 4);
    if (marksEvents.length) {
      const applied = Body.applyEvents(game.body, marksEvents, result.clockMs);
      game.body = applied.state;
      result.crossings = result.crossings.concat(applied.crossings);
    }
    out.clothing.notes.push(...mk.notes, ...healed.notes, ...itch.notes, ...Marks.refusalsToPrompt(mk.results));
    game.clothingInfo = { refusals: out.clothing.refusals.slice(0, 5), notes: out.clothing.notes.slice(0, 8) };
    // People: who was met, who came or left, what happened between them and the hero; time away; then the intimate scene, which
    // needs a listed adult partner who is willing (the app decides).
    ensureNpcs();
    const hero = heroForNpc();
    const parsedNpcs = Npc.parseActions(footer.raw && footer.raw.npcs);
    const people = Npc.applyActions(Npc.advance(game.npcs, result.clockMs - result.elapsedMinutes * 60000, result.clockMs), parsedNpcs.actions, Object.assign({ clockMs: result.clockMs, rng: game.rng.fork("npc-turn") }, hero));
    game.npcs = people.state;
    out.clothing.notes.push(...people.notes, ...Npc.refusalsToPrompt(people.results));
    turn.npcs = { results: people.results, ignored: parsedNpcs.ignored };
    ensureIntimacy();
    const parsedIntimacy = Intimacy.parse(footer.raw && footer.raw.intimacy, { adult: !!game.body.hero.adult, active: !!game.intimacy.scene });
    if (parsedIntimacy.action === "begin") {
      const c = Npc.consent(game.npcs, parsedIntimacy.partner, hero);
      if (c.ok && !c.npc.present) { parsedIntimacy.action = null; parsedIntimacy.refused = "partner_absent"; }
      else if (c.ok) parsedIntimacy.partner = c.npc.name;
      else { parsedIntimacy.action = null; parsedIntimacy.refused = c.reason; }
    }
    let scene = Intimacy.apply(game.intimacy, parsedIntimacy, result.clockMs, !!game.body.hero.adult);
    if (scene.state.scene) { // a running scene stops when the partner declines or is no longer willing
      const p = Npc.find(game.npcs, scene.state.scene.partner);
      const gone = !p || !p.present || !Npc.consent(game.npcs, p.name, hero).ok || people.withdrew.some((n) => Npc.find(game.npcs, n) === p);
      if (gone && parsedIntimacy.action !== "begin") scene = { state: Object.assign({}, scene.state, { scene: null }), notes: scene.notes.concat(`${p ? p.name : "The partner"} is no longer willing or has left: the scene ends.`) };
    }
    game.intimacy = scene.state;
    out.clothing.notes.push(...scene.notes);
    turn.intimacy = { action: parsedIntimacy.action, refused: parsedIntimacy.refused };
    game.clothingInfo = { refusals: out.clothing.refusals.slice(0, 5), notes: out.clothing.notes.slice(0, 8) };
    turn.marks = { results: mk.results, ignored: parsedMarks.ignored, notes: mk.notes.concat(healed.notes, itch.notes) };
    game.sheet = out.sheet;
    game.appearanceKey = out.key;
    game.clockMs = result.clockMs;
    game.bodyInfo = { crossings: result.crossings, interrupted: result.interrupted };
    turn.durationMinutes = result.elapsedMinutes; // the real elapsed time: a sleep can be cut short
    turn.interrupted = result.interrupted;
    turn.footer = footer.raw || null; // what the AI actually returned (kept to judge how well it follows the protocol)
    turn.footerSource = footer.source || null; // "narration", "analysis" or "default"
    turn.report = { durationMinutes: report.durationMinutes, segments: report.segments, events: report.events, warnings: report.warnings, fallback: report.fallback };
    turn.journal = { integrate: result.journal, events: out.eventsJournal.ai, appEvents: out.eventsJournal.app };
    turn.clothing = Object.assign({}, out.clothing, { ordered: ordered.map((o) => ({ sku: o.sku, label: o.label, cents: o.cents })) });
    turn.money = { entries, refusals: spent.refusals, ignored: parsedMoney.ignored, events: adv.events, balance: game.money.balance, band: Money.band(game.money).id };
    const info = BodyView.turnNotice(game.bodyInfo);
    if (info && !game.notice) setNotice("info", info);
  }

  async function applyEffects(turn, footer) {
    const placeEnd = Place.normalize(footer.raw && footer.raw.place); // an unusable place keeps the previous one
    if (turn.isInit) {
      game.clockMs = footer.startMs == null ? Clock.DEFAULT_START_MS : footer.startMs;
      const adult = !!(footer.raw && footer.raw.adult === true); // when the AI does not say so, the hero is not an adult
      game.body = Body.init(game.rng.fork("hero"), { clockMs: game.clockMs, adult, startState: BodyProtocol.parseStartState(footer.raw, game.description) });
      // The clothes: what the setup states (climate, physique, means, job) and the seed give the wardrobe, the looks and the weather.
      const init = ClothingProtocol.parseInit(footer.raw);
      game.place = placeEnd || null;
      game.climate = init.climate;
      game.profile = { means: init.means || "modest", job: init.job || "none", year: new Date(game.clockMs).getUTCFullYear(), declared: init.declared, currency: Money.cleanCurrency(footer.raw && footer.raw.currency) || undefined };
      game.money = null;
      game.moneyInfo = null;
      game.wardrobe = null;
      game.sheet = null;
      ensureWardrobe();
      ensureMoney();
      game.routine = null;
      game.routineInfo = null;
      ensureRoutine({ title: init.jobTitle, workplace: init.workplace });
      game.marks = null;
      ensureMarks(Marks.parseInit(footer.raw && footer.raw.marks, game.wardrobe.physique.age));
      game.wardrobe = Marks.syncJewellery(game.marks, game.wardrobe, game.rng.fork("jewel-init"), { starter: true, prune: true }).wardrobe; // jewels follow the piercings
    } else {
      ensureBody();
      ensureWardrobe();
      ensureMoney();
      ensureRoutine();
      ensureMarks();
    }
    applyBody(turn, footer, placeEnd);
    if (placeEnd) game.place = placeEnd;
    turn.place = game.place ? clone(game.place) : null;
    turn.updated = footer.update.slice();
    notify();
    await updateBible(turn);
  }

  // One AI call per flagged section, in parallel. A failed section is left unchanged.
  async function updateBible(turn) {
    if (!turn.updated.length) return;
    setBusy("Updating: " + turn.updated.join(", ") + "…");
    const results = await Promise.allSettled(
      turn.updated.map(async (id) => {
        const raw = await AIClient.call({
          instruction: buildBibleUpdatePrompt({ sectionId: id, description: game.description, bible: game.bible, turn, isInit: turn.isInit }),
        });
        return [id, cleanBibleText(raw)];
      }),
    );
    const failed = [];
    results.forEach((r, i) => {
      if (r.status === "fulfilled" && r.value[1]) game.bible[r.value[0]] = r.value[1];
      else failed.push(turn.updated[i]);
    });
    if (failed.length) setNotice("warning", "Could not update: " + failed.join(", ") + ".");
  }

  // ---- Turns ----

  // Runs one turn. Returns true on success; on failure the state is rolled back and an error notice is set.
  async function runTurn({ action, isInit }) {
    const before = snapshot();
    const turn = { action, isInit, narration: "", durationMinutes: 0, updated: [], before, dirty: false, report: null, journal: null, interrupted: null, footer: null, footerSource: null, place: null, clothing: null };
    game.turns.push(turn);
    game.phase = "playing";
    setNotice(null);
    setBusy("Narrating…");
    try {
      const turns = game.turns.slice(0, -1);
      const raw = await AIClient.call({
        instruction: buildNarrationPrompt({ ...context(), turns, action, isInit, body: bodyPart(isInit) }),
        onText: (text) => { turn.narration = visibleNarration(text); hooks.onStream(turn.narration); },
        keepPartial: true,
      });
      const parsed = parseNarrationReply(raw);
      turn.narration = parsed.narration;
      if (!turn.narration) throw new Error("The AI returned an empty narration.");
      let footer = normalizeFooter(parsed.footer, isInit);
      if (footer) Object.assign(footer, { raw: parsed.footer, source: "narration" });
      else footer = await analyzeTurn(turn);
      await applyEffects(turn, footer);
      return true;
    } catch (err) {
      game.turns.pop();
      restore(before);
      if (isInit) game.phase = "setup";
      setNotice("error", "Generation failed: " + (err && err.message ? err.message : String(err)));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function begin(description) {
    description = description.trim();
    if (!description || game.busy) return false;
    game.description = description;
    if (game.seed == null) game.seed = randomSeed();
    game.rng = Rng.create(game.seed); // before the first snapshot, so that regenerating the opening replays the same hero
    const ok = await runTurn({ action: description, isInit: true });
    if (!ok) game.description = "";
    notify();
    return ok;
  }

  async function submit(action) {
    action = action.trim();
    if (!action || game.busy) return false;
    if (!(await commitEdits())) return false;
    return runTurn({ action, isInit: false });
  }

  async function regenerateLast() {
    const old = lastTurn();
    if (!old || game.busy) return;
    const afterSnap = snapshot();
    game.turns.pop();
    restore(old.before);
    const ok = await runTurn({ action: old.action, isInit: old.isInit });
    if (!ok) { // keep the previous version
      restore(afterSnap);
      game.turns.push(old);
      game.phase = "playing";
    }
    notify();
  }

  function deleteLast() {
    const old = lastTurn();
    if (!old || game.busy) return;
    game.turns.pop();
    restore(old.before);
    if (old.isInit) { game.phase = "setup"; game.description = ""; }
    setNotice(null);
    notify();
  }

  // ---- Editing and auto-completing the last narration ----

  // Called as soon as the last narration is edited: the effects of the turn are undone until the edit is committed.
  function beginEdit(silent) {
    const turn = lastTurn();
    if (!turn || game.busy || turn.dirty) return;
    turn.dirty = true;
    restore(turn.before);
    if (!silent) notify();
  }

  function onNarrationEdited(text) {
    const turn = lastTurn();
    if (!turn || game.busy) return;
    beginEdit(true); // silent: re-rendering now would replace the text field under the caret
    turn.narration = text;
  }

  // Re-applies the effects of the last turn from its (edited) text. Returns false if it failed.
  async function commitEdits() {
    const turn = lastTurn();
    if (!turn || !turn.dirty) return true;
    turn.narration = turn.narration.trim();
    if (!turn.narration) {
      setNotice("error", "The narration is empty. Write something, or delete the turn.");
      notify();
      return false;
    }
    setNotice(null);
    setBusy("Applying the edited narration…");
    try {
      restore(turn.before);
      await applyEffects(turn, await analyzeTurn(turn));
      turn.dirty = false;
      return true;
    } finally {
      setBusy(null);
    }
  }

  async function commitEditsFromButton() {
    if (game.busy) return;
    await commitEdits();
  }

  // The small arrow after the narration: the AI continues the paragraph, then the effects are recomputed.
  async function autocompleteLast() {
    const turn = lastTurn();
    if (!turn || game.busy) return;
    beginEdit();
    setNotice(null);
    setBusy("Continuing the paragraph…");
    const base = turn.narration.trimEnd();
    try {
      const turns = game.turns.slice(0, -1);
      const raw = await AIClient.call({
        instruction: buildContinuePrompt({ ...context(), turns, turn: { ...turn, narration: base } }),
        startWith: base,
        stopSequences: ["\n\n"],
        onText: (text) => hooks.onStream(base + " " + text.trim()),
        keepPartial: true,
      });
      const addition = raw.trim();
      if (addition) turn.narration = base + " " + addition;
      await commitEdits();
    } catch (err) {
      setNotice("error", "Generation failed: " + (err && err.message ? err.message : String(err)));
    } finally {
      setBusy(null);
    }
  }

  // ---- Manual Bible edits, new game, import / export ----

  function setBibleSection(id, text) {
    if (BIBLE_SECTION_IDS.includes(id)) game.bible[id] = text;
  }

  function newGame() {
    AIClient.stopAll();
    Object.assign(game, {
      phase: "setup", description: "", clockMs: null, bible: emptyBible(), body: null, place: null, seed: null, rng: null, bodyInfo: null,
      wardrobe: null, sheet: null, routine: null, routineInfo: null, climate: null, profile: null, clothingInfo: null, appearanceKey: null, money: null, moneyInfo: null, shops: null, orders: [], marks: null, npcs: null, intimacy: game.intimacy ? Intimacy.create(game.intimacy.tone) : null,
      turns: [], busy: false, status: "", notice: null,
    });
    notify();
  }

  function exportJson() {
    return JSON.stringify(
      {
        format: EXPORT_FORMAT,
        version: EXPORT_VERSION,
        description: game.description,
        clockMs: game.clockMs,
        bible: game.bible,
        seed: game.seed,
        rng: game.rng ? game.rng.getState() : null,
        body: game.body ? Body.snapshot(game.body) : null,
        place: game.place,
        bodyInfo: game.bodyInfo,
        wardrobe: game.wardrobe ? Clothing.snapshot(game.wardrobe) : null,
        sheet: game.sheet,
        climate: game.climate,
        profile: game.profile,
        clothingInfo: game.clothingInfo,
        appearanceKey: game.appearanceKey,
        money: game.money,
        moneyInfo: game.moneyInfo,
        shops: game.shops,
        orders: game.orders,
        marks: game.marks,
        intimacy: game.intimacy,
        npcs: game.npcs,
        routine: game.routine,
        routineInfo: game.routineInfo,
        prefs: game.prefs,
        turns: game.turns.map((t) => ({
          action: t.action, isInit: t.isInit, narration: t.narration, durationMinutes: t.durationMinutes,
          updated: t.updated, before: t.before, report: t.report, journal: t.journal, interrupted: t.interrupted,
          footer: t.footer, footerSource: t.footerSource, place: t.place, clothing: t.clothing, money: t.money, marks: t.marks, intimacy: t.intimacy, npcs: t.npcs, routine: t.routine,
        })),
      },
      null,
      2,
    );
  }

  // The "since last turn" information of an import: only well-formed crossings and a known interruption survive.
  function sanitizeBodyInfo(raw) {
    if (!raw || typeof raw !== "object") return null;
    const crossings = (Array.isArray(raw.crossings) ? raw.crossings : [])
      .filter((c) => c && BODY_TRACKER_IDS.includes(c.id) && Number.isInteger(c.from) && Number.isInteger(c.to))
      .map((c) => ({ id: c.id, from: c.from, to: c.to, up: c.to > c.from, atMs: Number.isFinite(c.atMs) ? c.atMs : 0, segment: Number.isInteger(c.segment) ? c.segment : null }));
    const i = raw.interrupted;
    const interrupted = i && typeof i === "object" && typeof i.reason === "string"
      ? { reason: i.reason, segment: Number.isInteger(i.segment) ? i.segment : 0, atMs: Number.isFinite(i.atMs) ? i.atMs : 0, minutesDone: Number.isFinite(i.minutesDone) ? i.minutesDone : 0, minutesPlanned: Number.isFinite(i.minutesPlanned) ? i.minutesPlanned : 0 }
      : null;
    return { crossings, interrupted };
  }

  // The clothes-related parts of a save (profile and refusals of the last turn), checked.
  function sanitizeProfile(raw) {
    if (!raw || typeof raw !== "object") return null;
    return {
      means: typeof raw.means === "string" && CLOTHING_MEANS[raw.means] ? raw.means : "modest",
      job: typeof raw.job === "string" && CLOTHING_JOBS[raw.job] ? raw.job : "none",
      currency: Money.cleanCurrency(raw.currency) || undefined,
      year: Number.isInteger(raw.year) && raw.year > 1000 && raw.year < 3000 ? raw.year : 2024,
      declared: raw.declared && typeof raw.declared === "object" && !Array.isArray(raw.declared) ? ClothingProtocol.parseInit({ physique: raw.declared }).declared : {},
    };
  }
  function sanitizeClothingInfo(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.refusals)) return null;
    const refusals = raw.refusals.filter((r) => r && typeof r === "object" && typeof r.reason === "string").slice(0, 5).map((r) => ({
      action: typeof r.action === "string" ? r.action : "", ok: false, reason: r.reason, minutes: 0,
      item: typeof r.item === "string" ? r.item : undefined, failedItem: typeof r.failedItem === "string" ? r.failedItem : undefined,
      blockedBy: Array.isArray(r.blockedBy) ? r.blockedBy.filter((x) => typeof x === "string").slice(0, 4) : null, where: typeof r.where === "string" ? r.where : null,
      container: typeof r.container === "string" ? r.container : undefined,
      task: typeof r.task === "string" ? r.task.slice(0, 20) : undefined, needs: typeof r.needs === "string" ? r.needs.slice(0, 40) : undefined,
      ref: r.ref && typeof r.ref === "object" && typeof r.ref.label === "string" ? { label: r.ref.label.slice(0, 80) } : undefined,
      candidates: Array.isArray(r.candidates) ? r.candidates.filter((x) => typeof x === "string").slice(0, 4) : undefined,
    }));
    const notes = Array.isArray(raw.notes) ? raw.notes.filter((n) => typeof n === "string").slice(0, 8).map((n) => n.slice(0, 200)) : [];
    return { refusals, notes };
  }
  // Parcels not yet delivered: only well-formed orders are kept (the garment itself is checked again when it is delivered).
  function sanitizeOrders(raw) {
    if (!Array.isArray(raw)) return [];
    const int = (x) => Number.isFinite(x) && Math.abs(x) < 1e15;
    return raw.slice(0, CLOTHING_ONLINE.maxOrders).filter((o) => o && typeof o === "object" && typeof o.id === "string" && typeof o.sku === "string" && typeof o.label === "string" && int(o.cents) && int(o.placedMs) && int(o.arriveMs)
      && CLOTHING_ONLINE.modes[o.mode] && o.item && typeof o.item === "object" && CLOTHING_TYPE_BY_ID[o.item.type])
      .map((o) => ({ id: o.id.slice(0, 40), sku: o.sku.slice(0, 8), label: o.label.slice(0, 80), item: JSON.parse(JSON.stringify(o.item)), cents: Math.round(o.cents), mode: o.mode, placedMs: Math.round(o.placedMs), arriveMs: Math.round(o.arriveMs) }));
  }
  function sanitizeShops(raw) {
    if (!raw || typeof raw !== "object" || !raw.log || typeof raw.log !== "object" || Array.isArray(raw.log)) return null;
    const log = {};
    for (const k of Object.keys(raw.log).slice(-16)) if (Array.isArray(raw.log[k])) log[k.slice(0, 120)] = raw.log[k].filter((x) => typeof x === "string" && /^s\d{1,3}$/.test(x)).slice(0, 30);
    return { log };
  }
  function sanitizeRoutineInfo(raw) {
    if (!raw || typeof raw !== "object") return null;
    const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.length <= 200 && !/[\n\r]/.test(x)).slice(0, 4) : []);
    const info = { missed: list(raw.missed), notes: list(raw.notes) };
    return info.missed.length || info.notes.length ? info : null;
  }

  function sanitizeMoneyInfo(raw) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.refusals)) return null;
    return { refusals: raw.refusals.filter((r) => r && typeof r === "object" && typeof r.what === "string" && Number.isFinite(r.amount)).slice(0, 4).map((r) => ({ kind: typeof r.kind === "string" ? r.kind.slice(0, 20) : "other", what: r.what.slice(0, 60), reason: "cannot_afford", amount: Math.round(r.amount) })) };
  }

  // Throws an Error with a readable message if the file is not a valid export. Version 1 files (no body state) are accepted:
  // the body is then created from the clock.
  function importJson(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error("This file is not valid JSON."); }
    if (!data || data.format !== EXPORT_FORMAT) throw new Error("This file is not an Immersive Simulator export.");
    if (!IMPORTABLE_VERSIONS.includes(data.version)) throw new Error("Unsupported export version: " + data.version + ".");
    if (!Array.isArray(data.turns)) throw new Error("The export has no turn list.");
    const clockOk = (v) => v === null || (typeof v === "number" && Number.isFinite(v));
    if (!clockOk(data.clockMs)) throw new Error("The export has an invalid clock.");
    const seed = typeof data.seed === "number" && Number.isFinite(data.seed) ? data.seed : null;
    let rng = null;
    if (data.rng !== undefined && data.rng !== null) {
      rng = Rng.restore(data.rng);
      if (!rng) throw new Error("The export has an invalid random state.");
    }
    let body = null;
    if (data.body !== undefined && data.body !== null) {
      body = Body.sanitize(data.body);
      if (!body) throw new Error("The export has an invalid body state.");
    }
    let wardrobe = null;
    if (data.wardrobe !== undefined && data.wardrobe !== null) {
      wardrobe = Clothing.sanitize(data.wardrobe);
      if (!wardrobe) throw new Error("The export has an invalid wardrobe.");
    }
    let sheet = null;
    if (data.sheet !== undefined && data.sheet !== null) {
      sheet = Appearance.sanitize(data.sheet);
      if (!sheet) throw new Error("The export has an invalid looks sheet.");
    }
    let money = null;
    if (data.money !== undefined && data.money !== null) {
      money = Money.sanitize(data.money);
      if (!money) throw new Error("The export has an invalid money state.");
    }
    const routine = Routine.sanitize(data.routine); // a missing or unusable routine is drawn again below
    let npcs = null;
    if (data.npcs !== undefined && data.npcs !== null) {
      npcs = Npc.sanitize(data.npcs);
      if (!npcs) throw new Error("The export has invalid people.");
    }
    let intimacy = null;
    if (data.intimacy !== undefined && data.intimacy !== null) {
      intimacy = Intimacy.sanitize(data.intimacy);
      if (!intimacy) throw new Error("The export has an invalid intimacy state.");
    }
    let marks = null;
    if (data.marks !== undefined && data.marks !== null) {
      marks = Marks.sanitize(data.marks);
      if (!marks) throw new Error("The export has invalid marks.");
    }
    const turns = data.turns.map((t, i) => {
      if (!t || typeof t.narration !== "string" || typeof t.action !== "string") throw new Error("Turn " + (i + 1) + " is invalid.");
      const b = t.before && typeof t.before === "object" ? t.before : null;
      const before = b && clockOk(b.clockMs) ? { clockMs: b.clockMs, bible: sanitizeBible(b.bible) } : { clockMs: null, bible: emptyBible() };
      before.body = null;
      if (b && b.body !== undefined && b.body !== null) {
        before.body = Body.sanitize(b.body);
        if (!before.body) throw new Error("Turn " + (i + 1) + " has an invalid body state.");
      }
      before.rng = null;
      if (b && b.rng !== undefined && b.rng !== null) {
        if (!Rng.restore(b.rng)) throw new Error("Turn " + (i + 1) + " has an invalid random state.");
        before.rng = { s: b.rng.s };
      }
      before.bodyInfo = sanitizeBodyInfo(b && b.bodyInfo);
      before.place = Place.normalize(b && b.place);
      before.wardrobe = null;
      if (b && b.wardrobe !== undefined && b.wardrobe !== null) {
        before.wardrobe = Clothing.sanitize(b.wardrobe);
        if (!before.wardrobe) throw new Error("Turn " + (i + 1) + " has an invalid wardrobe.");
      }
      before.sheet = null;
      if (b && b.sheet !== undefined && b.sheet !== null) {
        before.sheet = Appearance.sanitize(b.sheet);
        if (!before.sheet) throw new Error("Turn " + (i + 1) + " has an invalid looks sheet.");
      }
      before.climate = b && b.climate ? Weather.climateFor(b.climate) : null;
      before.profile = sanitizeProfile(b && b.profile);
      before.clothingInfo = sanitizeClothingInfo(b && b.clothingInfo);
      before.appearanceKey = b && typeof b.appearanceKey === "string" ? b.appearanceKey : null;
      before.money = null;
      if (b && b.money !== undefined && b.money !== null) {
        before.money = Money.sanitize(b.money);
        if (!before.money) throw new Error("Turn " + (i + 1) + " has an invalid money state.");
      }
      before.moneyInfo = sanitizeMoneyInfo(b && b.moneyInfo);
      before.shops = sanitizeShops(b && b.shops);
      before.orders = sanitizeOrders(b && b.orders);
      before.npcs = null;
      if (b && b.npcs !== undefined && b.npcs !== null) {
        before.npcs = Npc.sanitize(b.npcs);
        if (!before.npcs) throw new Error("Turn " + (i + 1) + " has invalid people.");
      }
      before.routine = Routine.sanitize(b && b.routine);
      before.routineInfo = sanitizeRoutineInfo(b && b.routineInfo);
      before.intimacy = null;
      if (b && b.intimacy !== undefined && b.intimacy !== null) {
        before.intimacy = Intimacy.sanitize(b.intimacy);
        if (!before.intimacy) throw new Error("Turn " + (i + 1) + " has an invalid intimacy state.");
      }
      before.marks = null;
      if (b && b.marks !== undefined && b.marks !== null) {
        before.marks = Marks.sanitize(b.marks);
        if (!before.marks) throw new Error("Turn " + (i + 1) + " has invalid marks.");
      }
      const object = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
      return {
        action: t.action,
        isInit: !!t.isInit,
        narration: t.narration,
        durationMinutes: Clock.normalizeDuration(t.durationMinutes) || 0,
        updated: Array.isArray(t.updated) ? t.updated.filter((id) => BIBLE_SECTION_IDS.includes(id)) : [],
        before,
        dirty: false,
        report: object(t.report),
        journal: object(t.journal),
        interrupted: object(t.interrupted),
        footer: object(t.footer),
        footerSource: ["narration", "analysis", "default"].includes(t.footerSource) ? t.footerSource : null,
        place: Place.normalize(t.place),
        clothing: object(t.clothing),
        money: object(t.money),
        marks: object(t.marks),
        intimacy: object(t.intimacy),
        npcs: object(t.npcs),
        routine: object(t.routine),
      };
    });
    AIClient.stopAll();
    Object.assign(game, {
      phase: turns.length ? "playing" : "setup",
      description: typeof data.description === "string" ? data.description : "",
      clockMs: data.clockMs,
      bible: sanitizeBible(data.bible),
      body,
      place: Place.normalize(data.place),
      seed,
      rng: rng || (seed !== null ? Rng.create(seed) : null),
      bodyInfo: sanitizeBodyInfo(data.bodyInfo),
      wardrobe,
      sheet,
      climate: data.climate ? Weather.climateFor(data.climate) : null,
      profile: sanitizeProfile(data.profile),
      clothingInfo: sanitizeClothingInfo(data.clothingInfo),
      appearanceKey: typeof data.appearanceKey === "string" ? data.appearanceKey : null,
      prefs: { needsDisplay: data.prefs && data.prefs.needsDisplay === "relevant" ? "relevant" : "always" },
      money,
      moneyInfo: sanitizeMoneyInfo(data.moneyInfo),
      shops: sanitizeShops(data.shops),
      orders: sanitizeOrders(data.orders),
      marks,
      intimacy,
      npcs,
      routine,
      routineInfo: sanitizeRoutineInfo(data.routineInfo),
      turns, busy: false, status: "", notice: null,
    });
    ensureBody();
    ensureWardrobe();
    ensureMoney();
    ensureRoutine();
    ensureMarks();
    ensureIntimacy();
    ensureNpcs();
    if (!(game.body && game.body.hero.adult) && game.intimacy.scene) game.intimacy = Object.assign({}, game.intimacy, { scene: null }); // the adult gate holds for imported games too
    notify();
  }

  // What the interface shows about the clothes right now: the weather, the comfort, the look. Computed, never stored.
  function clothesNow() {
    if (!game.wardrobe || !Number.isFinite(game.clockMs)) return null;
    const ambient = Weather.ambient(game.climate, game.seed || 0, game.clockMs, game.place);
    const profile = ClothingComfort.profile(game.wardrobe, { ambient, activity: "idle", hero: game.body ? game.body.hero : undefined });
    const assessment = game.sheet ? Appearance.assess({ sheet: game.sheet, wardrobe: game.wardrobe, place: game.place, job: game.profile && game.profile.job, thermal: profile.thermal, marks: Marks.forAssess(game.marks, game.wardrobe) }) : null;
    return {
      wardrobe: game.wardrobe, place: game.place, ambient, profile, assessment, self: assessment ? Appearance.selfView(game.sheet, assessment) : null,
      sheet: game.sheet, climate: game.climate, profile_: game.profile, lastTurn: lastTurn(), shop: shopAt(game.place, game.clockMs), marks: game.marks,
      orders: (game.orders || []).map((o) => ({ label: o.label, due: Shop.dueWords(o.arriveMs, game.clockMs) })),
      people: game.npcs ? Npc.panel(game.npcs) : [],
      intimacy: { adult: !!(game.body && game.body.hero.adult), tone: game.intimacy ? game.intimacy.tone : INTIMACY_DEFAULT_TONE, scene: game.intimacy && game.intimacy.scene ? game.intimacy.scene.partner : null },
    };
  }

  // Fixes the seed of the next game (tests and replays). Has no effect once a game is running.
  function setSeed(seed) { if (game.phase === "setup") game.seed = seed; }

  function stop() { AIClient.stopAll(); }

  return {
    hooks, begin, submit, regenerateLast, deleteLast, onNarrationEdited, commitEdits: commitEditsFromButton,
    autocompleteLast, setBibleSection, setTone, setPref, newGame, exportJson, importJson, setSeed, stop, lastTurn, clothesNow,
  };
})();
