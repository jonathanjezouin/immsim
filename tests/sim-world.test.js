// People who bargain and remember, initiatives, hidden threads, places and works.
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./load-app.js");
const { start } = require("./bible-app.js");

const J = x => JSON.stringify(x), D = 86400000, H = 3600000, T0 = Date.UTC(2026, 5, 3, 14);
function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
function make(sim, seed = 5) {
  const app = loadApp();
  app.simRng = rng(seed);
  app.localStorage.setItem?.("uiLanguage", "fr");
  app.storyOverviewEl = { value: "" };
  return { app, sim: app.normalizeLifeSim({ on: true, started: true, ...sim }, false) };
}
const npc = (name, trust, traits = [], more = {}) => ({ name, trust, traits: traits.map(id => ({ id, state: "hidden" })), ...more });
const LIFE = "Horloge : mercredi 3 juin 2026, 14:00\nArgent : 500 €";
const TABS = () => ({ "<Hero>": "Nom : Maya\n  Lieu : gare", "<Cast>": "Nom : Léa\n  Apparence : 30 ans", "<Life>": LIFE, "<Outfit>": "Tenue portée : manteau", "<World>": "Lieu : gare", "<Plot>": "Terminé : rien" });
function startWorld(opts, sim = {}) {
  const app = start({ story: "", ...opts, tabs: opts.tabs || TABS() });
  app.simRng = rng(3);
  app.storyOverviewEl = { value: "Une vie simple au port." };
  app.currentLifeSim = app.normalizeLifeSim({ on: true, started: true, npcs: { lea: npc("Léa", 40) }, ...sim }, false);
  return app;
}
const judge = o => ({ needsRoll: false, dc: 12, modifier: 0, reasons: [], autoOutcome: "success", reason: "facile", ...o });

test("asking again with nothing new is refused and offends; a real argument reopens the discussion", () => {
  const { app, sim } = make({ npcs: { lea: npc("Léa", 40) } }), lea = sim.npcs.lea;
  const ask = { ask: "money", size: 2, about: "prêter cent euros" };
  const first = app.simNegotiate(sim, lea, ask, T0);
  assert.equal(first.refused, "");
  app.simRecordTalk(sim, { ...first, grant: app.getSimGrant(first, "fail") }, T0);
  assert.equal(lea.asks.length, 1);
  const again = app.simNegotiate(sim, lea, { ...ask, about: "les cent euros à prêter" }, T0 + H);
  assert.equal(again.refused, "again");
  assert.equal(app.getSimGrant(again, "auto-fail"), "offended");
  const trust = lea.trust;
  for (let i = 1; i <= 3; i++) app.simRecordTalk(sim, { ...again, grant: "offended" }, T0 + i * H);
  assert.ok(lea.trust < trust && app.getSimUpset(lea, T0 + 3 * H) > 2.5);
  assert.equal(app.simNegotiate(sim, lea, { ...ask, fresh: true, gain: 1 }, T0 + 3 * H).refused, "upset", "too angry even to listen");
  const later = app.simNegotiate(sim, lea, { ...ask, fresh: true, gain: 2 }, T0 + 6 * D);
  assert.equal(later.refused, "", "time and a counterpart");
  assert.equal(app.getSimOpenAsks(lea, T0 + 30 * D).length, 0, "forgotten in the end");
});

test("a huge request is won in stages; the best throw gives it at once", () => {
  const { app, sim } = make({ npcs: { lea: npc("Léa", 55) } }), lea = sim.npcs.lea;
  const ask = { ask: "favor", size: 3, about: "cacher un fugitif", gain: 0 };
  const talk = app.simNegotiate(sim, lea, ask, T0);
  assert.equal(talk.big, true);
  assert.equal(app.getSimGrant(talk, "success"), "step");
  assert.equal(app.getSimGrant(talk, "partial"), "terms");
  assert.equal(app.getSimGrant(talk, "crit-success"), "yes");
  app.simRecordTalk(sim, { ...talk, grant: "step" }, T0);
  const next = app.simNegotiate(sim, lea, ask, T0 + H);
  assert.equal(next.refused, "", "a request partly granted may go on");
  assert.equal(next.big, false);
  assert.ok(next.dice > talk.dice);
  app.simRecordTalk(sim, { ...next, grant: "yes" }, T0 + H);
  assert.equal(lea.asks.length, 0);
  assert.equal(lea.owed, "cacher un fugitif", "it will be recalled one day");
});

test("bribe, threat and seduction depend on the person, and leave traces", () => {
  const { app, sim } = make({ npcs: { garde: npc("Garde", 25, ["order"]), marin: npc("Marin", 25, ["opportunism"]), lea: npc("Léa", 90) } });
  const bribe = { ask: "bribe", size: 2, gain: 1, about: "fermer les yeux" };
  const honest = app.simNegotiate(sim, sim.npcs.garde, bribe, T0);
  assert.equal(honest.refused, "far");
  app.simRecordTalk(sim, { ...honest, grant: "no" }, T0);
  assert.equal(sim.npcs.garde.report, true);
  assert.equal(app.simNegotiate(sim, sim.npcs.marin, bribe, T0).refused, "");
  assert.match(app.getSimTalkGuidance({ ...bribe, who: "Marin", refused: "", grant: "terms" }), /condition/);
  app.simRecordTalk(sim, { who: "Marin", ask: "threat", size: 1, about: "le dénoncer", refused: "", grant: "yes" }, T0);
  assert.equal(sim.npcs.marin.trust, 10);
  assert.equal(app.simNegotiate(sim, sim.npcs.lea, { ask: "intimacy", size: 1 }, T0, { minor: true, ease: 60 }).refused, "limit", "never with a minor, whatever the difficulty");
  assert.equal(app.simNegotiate(sim, sim.npcs.lea, { ask: "favor", size: 2, line: true }, T0).refused, "", "a very close friend may cross a line, with difficulty");
  assert.equal(app.simNegotiate(sim, sim.npcs.marin, { ask: "favor", size: 3, line: true }, T0).refused, "limit");
});

test("a stranger who is not on the Cast page resists too, and an 'easy' request still rolls", async () => {
  const app = startWorld({ story: "Le garde du port te regarde.", answers: [judge({ target: "garde du port", ask: "bribe", size: 2, about: "ouvrir la grille" }), judge({ target: "Léa", ask: "favor", size: 2, about: "garder le chat" })] }, { eventAt: 9e15 });
  app.roll = () => 1;
  await app.evaluateFateForAction("je glisse un billet au garde");
  const guard = app.getLifeSim().npcs["garde du port"];
  assert.ok(guard.passer && guard.away && guard.traits.length >= 4);
  assert.notEqual(app.lastFate.outcome, "auto-success");
  await app.evaluateFateForAction("je demande à Léa de garder le chat, et elle accepte");
  assert.equal(app.lastFate.needsRoll, true);
  assert.equal(app.lastFate.sim.pending.talk.grant, "offended");
  assert.equal(app.getLifeSim().pending.talk.grant, "offended");
  assert.match(app.getDifficultyModifiers(), /SIMULATION/);
  assert.match(app.getSimPrompt(), /Léa refuse et se vexe/);
  assert.match(app.prompts[1], /"again"/);
});

test("the refusal is remembered once the scene is read, and forgotten with it", async () => {
  const app = startWorld({ story: "Léa est là.", answers: [judge({ target: "Léa", ask: "secret", size: 3, about: "son passé" }), { time: { minutes: 5 }, sim: { memory: [{ who: "Léa", what: "a fouillé dans ses affaires", weight: -2, quote: "Léa se ferme" }] } }] }, { eventAt: 9e15, npcs: { lea: npc("Léa", 20) } });
  for (const t of Object.keys(TABS())) app.advanceBibleCursorToEnd(t, app.storySoFarEl.value);
  await app.evaluateFateForAction("je demande son passé");
  assert.equal(app.getLifeSim().npcs.lea.asks.length, 0);
  await app.turn("Léa se ferme et ne dit rien.");
  assert.equal(app.getLifeSim().npcs.lea.asks.length, 1);
  assert.equal(app.getLifeSim().npcs.lea.mem.at(-1).w, "a fouillé dans ses affaires");
  app.undoLastBibleReading();
  assert.equal(app.getLifeSim().npcs.lea.asks.length, 0);
  assert.equal(app.getLifeSim().npcs.lea.mem.length, 0);
});

test("rhythm: events come with the turns too, never in a burst, more often when lively", () => {
  const count = pace => {
    const { app, sim } = make({ charter: { pace }, npcs: { lea: npc("Léa", 50, [], { goal: "vendre sa barque" }), marin: npc("Marin", 40) } }, 11);
    let n = 0, last = -99, gap = 99;
    for (let i = 0; i < 600; i++) {
      sim.turn++;
      const t = T0 + i * H / 2;
      app.settleSimMove(sim, "told", t);
      if (app.simDrawMove(sim, 0.5, t, { people: true }, [])) { n++; gap = Math.min(gap, i - last); last = i; }
    }
    return { n, gap };
  };
  const calm = count("calm"), normal = count("normal"), lively = count("lively");
  assert.ok(normal.n > 20 && normal.n < 60, J(normal));
  assert.ok(calm.n < normal.n && normal.n < lively.n, J([calm, normal, lively]));
  assert.ok(normal.gap >= 5 && calm.gap >= 9);
});

test("someone acts for a reason of their own, by a means of this world; what is ignored fades", () => {
  const { app, sim } = make({ turn: 50, charter: { contact: "letter", set: ["contact"] }, npcs: { lea: npc("Léa", 50, ["dependence"], { goal: "retrouver sa sœur", mem: [{ w: "l'a aidée", d: 3 }] }) } }, 2);
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    sim.move = sim.hook = null; sim.eventTurn = 0; sim.taste = {};
    const m = app.simDrawMove(sim, 24, T0, { people: true }, []);
    if (m?.type !== "person") continue;
    seen.add(m.how);
    assert.ok(m.why);
  }
  assert.deepEqual([...seen].sort(), ["letter", "messenger", "visit"]);
  sim.move = app.normalizeSimMove({ type: "person", who: "Léa", how: "letter", why: "x", what: "demande des nouvelles" });
  app.settleSimMove(sim, "absent", T0);
  assert.ok(sim.move, "the scene had no room: later");
  app.settleSimMove(sim, "told", T0);
  assert.ok(!sim.move && sim.hook);
  sim.turn += 4;
  app.settleSimMove(sim, "told", T0);
  assert.equal(sim.hook, null);
  assert.ok(sim.taste["p:lea"] < 1);
  assert.match(sim.npcs.lea.mem.at(-1).w, /pas répondu/);
});

const WORLD = { charter: { magic: "no", violence: "real", scale: "daily", contact: "phone" }, people: [{ name: "Léa", goal: "ouvrir un café", limit: "mentir à sa sœur", lever: "de l'argent honnête" }], plans: [{ who: "Léa", how: "message", why: "cherche un local", what: "demande au héros de visiter un local", hours: 2 }, { who: "Inconnu", what: "x" }],
  born: { kind: "threat", who: "Léa", title: "Un fantôme au port", aim: "hanter", next: "un spectre apparaît", days: 1 }, places: [{ name: "La Mouette", kind: "vehicle", home: true, mobile: true, comfort: 3, storage: 1, safety: 2, upkeep: 50, at: "le port" }] };

test("world turn: deduces the rules, gives goals, refuses what does not belong; undone with its passage", async () => {
  const app = startWorld({ answers: [{ time: { minutes: 30 } }, WORLD] }, { turn: 2 });
  await app.turn("Léa range sa barque.");
  const sim = app.getLifeSim();
  assert.equal(app.prompts.length, 2);
  assert.match(app.prompts[1], /EN COULISSES/);
  assert.equal(sim.charter.done, true);
  assert.equal(sim.charter.contact, "phone");
  assert.equal(sim.npcs.lea.goal, "ouvrir un café");
  assert.equal(sim.plans.length, 1);
  assert.equal(sim.threads.length, 0, "no ghost in a realistic story");
  assert.equal(sim.places[0].name, "La Mouette");
  assert.match(app.getSimPrompt(), /aucun élément surnaturel/);
  assert.equal(J(app.normalizeLifeSim(sim)), J(app.normalizeLifeSim(app.normalizeLifeSim(sim))));
  app.undoLastBibleReading();
  assert.equal(app.getLifeSim().npcs.lea.goal, "");
  assert.equal(app.getLifeSim().places.length, 0);
  assert.equal(app.getLifeSim().turn, 2);
});

test("a silent or broken world turn never blocks the story", async () => {
  const app = startWorld({ answers: [{ time: { minutes: 30 } }, "désolé"] }, { turn: 2 });
  await app.turn("Léa range sa barque.");
  assert.equal(app.isBibleBusy(), false);
  assert.equal(app.getLifeSim().tour.ok, false);
  assert.equal(app.needsSimWorldTurn(app.getLifeSim(), T0), false, "not again at once");
  assert.equal(app.lastBibleReading.pages["<Life>"] !== undefined, true);
});

test("a thread: one step at a time, goes on alone, ends when ignored; the player's choice survives an undo", () => {
  const { app, sim } = make({ turn: 20, charter: { done: true }, npcs: { lea: npc("Léa", 50) } });
  assert.equal(app.applySimWorldTurn(sim, { born: { kind: "promise", who: "Léa", title: "La dette", aim: "rembourser", next: "un créancier écrit", days: 2 } }, T0), true);
  const h = sim.threads[0];
  assert.equal(sim.threads.length, 1);
  assert.equal(app.canSimThreadBeBorn(sim), false, "not two births in a row");
  app.advanceSimThreadsAlone(sim, T0 + 3 * D);
  assert.equal(sim.threads[0].done.length, 0);
  app.advanceSimThreadsAlone(sim, T0 + 6 * D);
  assert.equal(sim.threads[0].done[0].off, true);
  assert.equal(sim.threads[0].next, "");
  assert.match(app.buildSimWorldPrompt(sim, "x", T0), /sans le héros/);
  app.applySimWorldTurn(sim, { threads: [{ id: h.id, state: "on", next: "le créancier vient", days: 1 }] }, T0 + 6 * D);
  assert.equal(sim.threads[0].next, "le créancier vient");
  const before = app.simSnapshot(sim);
  sim.threads[0].state = "cut"; sim.threads[0].rev++;
  app.simRestore(sim, before);
  assert.equal(sim.threads[0].state, "cut");
  const other = app.normalizeSimThread({ title: "t", aim: "a", next: "n" });
  sim.threads.push(other);
  for (let i = 0; i < 3; i++) { sim.hook = app.normalizeSimMove({ type: "thread", id: other.id, what: "n" }); app.closeSimHook(sim, "ignored", T0); }
  assert.equal(other.state, "dropped");
});

test("an old Story Drive becomes one thread, once", () => {
  const app = loadApp();
  const steps = Array.from({ length: 10 }, (_, i) => ({ title: "étape " + i, trigger: "", hint: "indice " + i, doneWhen: "" }));
  const data = app.normalizeStoryData({ storySoFar: "x", storyDrive: { goal: "trouver le trésor", currentIndex: 3, steps } });
  assert.equal(data.lifeSim.threads.length, 1);
  const h = data.lifeSim.threads[0];
  assert.equal(h.aim, "trouver le trésor");
  assert.equal(h.next, "étape 3");
  assert.equal(h.done.length, 3);
  assert.equal(J(app.normalizeStoryData(JSON.parse(J(data)))), J(data));
  assert.equal(app.normalizeStoryData({ storyDrive: { goal: "g", currentIndex: 10, steps } }).lifeSim.threads[0].state, "won");
});

test("the player's rules win over what the AI deduces", () => {
  const { app, sim } = make({ charter: { magic: "yes", set: ["magic"], not: "maladie, infidélité", pace: "calm" } });
  app.applySimWorldTurn(sim, { charter: { magic: "no", scale: "epic" } }, T0);
  assert.equal(J([sim.charter.magic, sim.charter.scale, sim.charter.pace]), J(["yes", "epic", "calm"]));
  assert.equal(app.breaksSimCharter(sim, "Une grave maladie frappe la ville"), true);
  assert.equal(app.breaksSimCharter(sim, "Un vampire passe"), false);
});

test("a place wears out, comforts, sails and arrives", () => {
  const { app, sim } = make({ at: "m1", places: [{ id: "m1", name: "La Mouette", kind: "vehicle", home: true, mobile: true, comfort: 5, upkeep: 80, at: "Nantes" }] });
  sim.npcs = {};
  const p = () => sim.places[0];
  sim.mood = 50; sim.will = 20;
  app.simAdvance(sim, T0, 0, 480, {}, {});
  assert.ok(sim.causes.some(c => /bien dormi/.test(c.w)));
  app.startSimTrip(p(), "Lisbonne", 4, T0);
  assert.equal(app.isSimTravelling(sim), true);
  app.simAdvance(sim, T0, 2 * 1440, 0, {}, {});
  assert.equal(p().at, "Nantes");
  app.simAdvance(sim, T0 + 2 * D, 2 * 1440, 0, {}, {});
  assert.equal(p().at, "Lisbonne");
  assert.equal(p().route, null);
  assert.ok(p().upkeep < 75);
  p().upkeep = 10;
  assert.equal(app.getSimComfort(p()), 3);
  assert.equal(app.addSimPlaceContext(sim, { kept: 0, neglected: 0 }).neglected, 1);
});

test("works: a quote, money paid once, sessions told by the story, then a real effect", async () => {
  const app = startWorld({ answers: [{ cost: 120, hired: 300, sessions: 2, days: 3, needs: "planches", skill: "" }, { time: { minutes: 120 }, sim: { projects: [], place: { here: "m1", care: [] } } }] }, { eventAt: 9e15, places: [{ id: "m1", name: "Cabane", kind: "home", home: true, comfort: 1 }] });
  app.renderSimCards = () => {};
  app.simWorkDraft = { place: "m1", wish: "un vrai lit", gives: "comfort" };
  await app.askSimWorkQuote("m1");
  assert.equal(app.simWorkDraft.quote.sessions, 2);
  app.startSimWork(false);
  assert.match(app.page("<Life>"), /380/);
  app.startSimWork(false);
  assert.match(app.page("<Life>"), /380/, "not twice");
  const sim = app.getLifeSim(), w = sim.projects[0];
  await app.turn("Maya rentre à la cabane.");
  assert.equal(app.getLifeSim().at, "m1");
  app.simProjectSession(sim, w.id, T0);
  assert.equal(sim.places[0].comfort, 1);
  const before = app.simSnapshot(sim);
  app.simProjectSession(sim, w.id, T0 + D);
  assert.equal(sim.places[0].comfort, 2);
  app.simRestore(sim, before);
  assert.equal(sim.places[0].comfort, 1);
  assert.equal(sim.projects[0].applied, false);
  app.simProjectSession(sim, w.id, T0 + D);
  app.simProjectSession(sim, w.id, T0 + 3 * D);
  assert.equal(sim.places[0].comfort, 2, "only once");
  sim.projects.push(app.normalizeLifeSim({ projects: [{ id: "h", name: "Serrure", sessions: 1, place: "m1", gives: "safety", end: T0 + 5 * D }] }).projects[0]);
  assert.equal(app.simProjectSession(sim, "h", T0 + 4 * D), "", "others are doing it");
  app.simAdvance(sim, T0 + 4 * D, 2 * 1440, 0, {}, {});
  assert.equal(sim.places[0].safety, 3);
});

test("cards and window are drawn without unescaped text", () => {
  const app = startWorld({}, { turn: 9, threads: [{ id: "h1", title: "<b>x</b>", aim: "atteindre Ys", next: "nuit noire", done: [{ w: "fait" }] }], places: [{ id: "m1", name: "Cab<img>ane", kind: "vehicle", mobile: true, home: true, route: { to: "Brest", start: T0, end: T0 + D } }], npcs: { lea: npc("Léa", 70, [], { goal: "partir", mem: [{ w: "a tenu parole", d: 2 }], upset: { n: 3, t: T0 } }) } });
  const card = app.renderSimPlacesCard("Lieu : gare");
  assert.doesNotMatch(card, /<img>/);
  assert.match(card, /Brest/);
  assert.match(app.renderSimCastCard(app.page("<Cast>")), /partir/);
  app.storyDriveBodyEl = { innerHTML: "" };
  app.renderStoryDriveModal();
  assert.doesNotMatch(app.storyDriveBodyEl.innerHTML, /Ys|nuit noire/);
  app.storyDriveRevealed = true;
  app.renderStoryDriveModal();
  assert.match(app.storyDriveBodyEl.innerHTML, /nuit noire/);
  assert.doesNotMatch(app.storyDriveBodyEl.innerHTML, /<b>x/);
});

test("hastening a thread makes it happen with the hero, not behind their back", () => {
  const app = startWorld({}, { turn: 20, threads: [{ id: "h1", title: "x", aim: "y", next: "z", due: T0 + 9 * D, n: 20 }] });
  app.hastenSimThread("h1");
  const sim = app.getLifeSim(), t = app.getSimNow(app.getNotebookDataForScope("bible"));
  app.advanceSimThreadsAlone(sim, t + H);
  assert.equal(sim.threads[0].done.length, 0);
  assert.ok(t + H >= sim.threads[0].due);
});
