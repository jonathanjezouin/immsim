const test = require("node:test"), assert = require("node:assert/strict");
const { start } = require("./bible-app.js"), { loadApp } = require("./load-app.js");

const J = v => JSON.parse(JSON.stringify(v)), at = (d, h = 0, m = 0, month = 5) => new Date(2026, month, d, h, m).getTime();
const JOB = { id: "j1", name: "Assistante chez Valmont", boss: "Hélène Valmont", place: "bureau Valmont", days: [1, 2, 3, 4, 5], from: "09:00", to: "17:00", since: at(1) };
const PAY = { id: "s1", name: "Salaire Valmont", change: 1800, every: "month", date: at(30, 8), job: "j1" }, RENT = { id: "r1", name: "Loyer", change: -450, every: "month", date: at(1, 8, 0, 6) }, DEBT = { id: "k1", name: "Dette à Karim", change: -200, date: at(15, 23, 57), auto: false };
// Wednesday 3 June 2026, 14:00.
function open({ money = "compte 1 420 € ; liquide 80 €", sim = {}, answers = [], clock = "mercredi 3 juin 2026, 14:00" } = {}) {
  const app = start({ tabs: { "<Hero>": "Nom : Maya\n  Lieu : port", "<World>": "Lieu : port", "<Plot>": "En cours : le vol", "<Cast>": "", "<Outfit>": "Tenue portée : aucun", "<Life>": `Horloge : ${clock}\nTâches : aucun\nArgent : ${money}` }, story: "", answers });
  const el = () => ({ hidden: false, value: "", style: {}, textContent: "", innerHTML: "", contains: () => false, scrollTop: 0 });
  for (const n of ["simHudEl", "simCardsEl", "simTextBtn", "notepadEditorCtn"]) app[n] = el();
  app.notices = []; app.showStoryDriveNotice = m => app.notices.push(m); app.confirm = () => true;
  app.setCurrentLifeSim(app.normalizeLifeSim({ on: true, started: true, needs: [], hero: { gender: "f", traits: [] }, eventAt: 9e15, banks: true, budgeted: true, ...sim }));
  app.money = () => app.page("<Life>").match(/Argent : (.*)/)[1];
  app.life = () => app.getLifeSim();
  app.data = () => app.getNotebookDataForScope("bible");
  app.card = () => { app.show("<Life>"); app.renderSimCards(true); return app.simCardsEl.innerHTML; };
  return app;
}
const jump = (minutes, quote, sim = {}) => ({ time: { minutes, quote }, sim });

test("two sums: card first, cash when told, withdrawal, theft; one movement each", async () => {
  const app = open({ answers: [
    a => { assert.match(a, /"money" : OBLIGATOIRE/); assert.match(a, /Argent : passe par "money"/); return { time: { minutes: 30 }, sim: { money: [{ what: "déjeuner", change: -18, by: "", quote: "Elle déjeune" }] }, changes: [{ id: "L3", change: -18, quote: "Elle déjeune" }] }; },
    { time: { minutes: 10 }, sim: { money: [{ what: "retrait", change: 100, by: "withdraw", quote: "retire cent euros" }, { what: "courses", change: -24.5, by: "cash", quote: "paie ses courses" }] } },
    { time: { minutes: 10 }, sim: { money: [{ what: "vol", change: -500, by: "stolen", quote: "lui vole" }, { what: "rêve", change: -900, quote: "absent du texte" }] } }] });
  await app.turn("Elle déjeune à la brasserie.");
  assert.equal(app.money(), "compte 1 402 € ; liquide 80 €", "told twice, counted once");
  await app.turn("Elle retire cent euros et paie ses courses.");
  assert.equal(app.money(), "compte 1 302 € ; liquide 155,50 €");
  await app.turn("Un homme lui vole son portefeuille.");
  assert.equal(app.money(), "compte 1 302 € ; liquide 0 €", "a thief only takes the cash");
  assert.match(app.card(), /Compte courant[^]*1 302 €[^]*Argent liquide[^]*0 €[^]*Prochaines échéances[^]*Engagements[^]*Derniers mouvements[^]*vol[^]*courses[^]*retrait[^]*déjeuner/);
});

test("an old story: one sum goes to the account; without banks it stays one purse", async () => {
  const app = open({ money: "50 € ; salaire le 30", sim: { banks: null, budgeted: false }, answers: [a => { assert.match(a, /"banks" : TOUJOURS/); assert.match(a, /"commit" : TOUJOURS cette fois/); return { time: { minutes: 5 }, sim: { banks: true, commit: [] } }; }, a => { assert.doesNotMatch(a, /"banks" :|TOUJOURS cette fois/); return { time: { minutes: 5 } }; }] });
  await app.turn("Elle attend."); await app.turn("Elle attend encore.");
  assert.equal(app.money(), "compte 50 € ; liquide 0 € ; salaire le 30");
  const old = open({ money: "40 pièces d'or", sim: { banks: false }, answers: [{ time: { minutes: 5 }, sim: { money: [{ what: "auberge", change: -3, by: "card", quote: "paie l'aubergiste" }] } }] });
  await old.turn("Elle paie l'aubergiste.");
  assert.equal(old.money(), "37 pièces d'or");
  assert.doesNotMatch(old.card(), /Compte courant|Séparer/);
});

test("the clock applies dated sums over a jump; told again, they count once; cancelling puts all back", async () => {
  const app = open({ sim: { dues: [PAY, RENT, DEBT], jobs: [JOB] }, answers: [jump(30 * 1440, "Un mois passe", { money: [{ what: "salaire", change: 1800, by: "transfer", quote: "Un mois passe" }], presence: [] })] });
  await app.turn("Un mois passe.");
  assert.equal(app.money(), "compte 2 770 € ; liquide 80 €");
  let sim = app.life(), due = id => sim.dues.find(d => d.id === id);
  assert.equal(due("s1").date, at(30, 8, 0, 6)); assert.equal(due("r1").date, at(1, 8, 0, 7));
  assert.equal(due("k1").owed, 200, "a debt to someone is handed over in the story, not by the clock");
  assert.match(app.notices.join(" "), /Échéances : Salaire Valmont \+1 800 €, Loyer −450 €\.[^]*Impayé : Dette à Karim/);
  assert.match(app.getSimPrompt(), /IMPAYÉS : Dette à Karim 200 €/);
  assert.equal(app.getSimMoneyLines(sim, app.getSimMoney(app.data()))[0].d, -10);
  app.cancelBibleReading?.();
  app.simRestore(sim, app.lastBibleReading.sim);
  assert.equal(due("k1").owed, 0); assert.equal(due("s1").date, at(30, 8)); assert.equal(sim.moves.length, 0);
});

test("unpaid rent is taken as soon as money comes; a debt is paid in the story, in parts", async () => {
  const app = open({ money: "compte 100 € ; liquide 0 €", sim: { dues: [{ ...RENT, date: at(3, 15) }, DEBT] }, answers: [
    { time: { minutes: 120 }, sim: {} }, { time: { minutes: 5 }, sim: { money: [{ what: "prime", change: 600, by: "transfer", quote: "reçoit sa prime" }] } },
    a => { assert.match(a, /k1 = Dette à Karim −200 €/); return { time: { minutes: 5 }, sim: { paid: [{ id: "k1", amount: 50, by: "card", quote: "donne cinquante" }], money: [{ what: "Karim", change: -50, quote: "donne cinquante" }] } }; }] });
  await app.turn("Elle attend deux heures.");
  assert.equal(app.life().dues.find(d => d.id === "r1").owed, 450);
  assert.equal(app.money(), "compte 100 € ; liquide 0 €", "never half paid by itself");
  await app.turn("Elle reçoit sa prime.");
  assert.equal(app.money(), "compte 250 € ; liquide 0 €");
  assert.equal(app.life().dues.find(d => d.id === "r1").owed, 0);
  await app.turn("Elle donne cinquante euros à Karim.");
  assert.equal(app.money(), "compte 200 € ; liquide 0 €");
  assert.equal(app.life().dues.find(d => d.id === "k1").change, -150);
});

test("months of different lengths: the 31st falls on the last day, then comes back", () => {
  const app = loadApp(), d = app.normalizeSimDue({ name: "x", change: -1, every: "month", date: at(31, 8, 0, 0) });
  const feb = app.getSimNextDate(d, d.date);
  assert.equal(feb, at(28, 8, 0, 1)); assert.equal(app.getSimNextDate(d, feb), at(31, 8, 0, 2));
});

test("attendance: on time, late, absent, excused, jump, leave, forgotten by the reading", () => {
  const app = loadApp(), sim = app.normalizeLifeSim({ on: true, jobs: [JOB] }), rec = (a, from, to, act = "other") => app.recordSimPresence(sim, a, from, to, act, q => q === "ok"), log = () => J(sim.jobs[0].log.map(x => [new Date(x.t).getDate(), x.is]));
  rec([{ id: "j1", is: "at" }], at(1, 8, 40), at(1, 12)); rec([{ id: "j1", is: "away" }], at(1, 12), at(1, 18));
  rec([{ id: "j1", is: "away" }], at(2, 8, 30), at(2, 9, 20)); assert.deepEqual(log().at(-1), [2, "todo"]);
  rec([{ id: "j1", is: "at", time: "9:40" }], at(2, 9, 20), at(2, 10));
  rec([], at(3, 8), at(3, 18));
  rec([{ id: "j1", is: "excused", quote: "ok" }], at(4, 8), at(4, 10)); rec([], at(4, 10), at(4, 18));
  rec(undefined, at(5, 8), at(5, 18));
  assert.deepEqual(log(), [[1, "present"], [2, "late"], [3, "absent"], [4, "excused"], [5, "?"]]);
  sim.jobs[0].leaves = [{ from: at(10), to: at(11) - 1 }];
  rec([], at(6), at(6, 20));
  rec(undefined, at(6, 20), at(12, 20));
  assert.deepEqual(log().slice(5), [[8, "present"], [9, "present"], [10, "excused"], [11, "present"], [12, "present"]], "a jump: there unless told otherwise; no session at the weekend");
  rec([{ id: "j1", is: "away" }], at(12, 20), at(17, 20));
  assert.deepEqual(log().slice(-3), [[15, "absent"], [16, "absent"], [17, "absent"]]);
  const night = app.normalizeLifeSim({ jobs: [{ ...JOB, from: "22:00", to: "06:00", days: [3] }] }).jobs[0];
  assert.equal(app.getSimSessionNow(night, at(4, 3)).t, at(3, 22));
});

test("the employer decides in the story; a dismissal pays the days worked", async () => {
  const log = [1, 2].map(d => ({ t: at(d, 9), is: "present", at: at(d, 9) }));
  const app = open({ sim: { dues: [{ ...PAY, last: at(1, 8) }], jobs: [{ ...JOB, log }] }, answers: [
    a => { assert.match(a, /"presence" : TOUJOURS[^]*j1 = Assistante chez Valmont \(lun, mar, mer, jeu, ven 09:00-17:00, bureau Valmont\)/); return { time: { minutes: 30 }, sim: { presence: [{ id: "j1", is: "away", why: "sieste" }], boss: [{ id: "j1", state: "fired", said: "Dehors", quote: "pas dans le texte" }] } }; },
    { time: { minutes: 5 }, sim: { presence: [], boss: [{ id: "j1", state: "last", said: "C'est la dernière fois.", quote: "la dernière fois" }] } },
    { time: { minutes: 240 }, sim: { presence: [], boss: [{ id: "j1", state: "fired", said: "Tu es renvoyée.", quote: "Tu es renvoyée" }] } }] });
  await app.turn("Elle dort chez elle.");
  let j = () => app.life().jobs[0];
  assert.equal(j().state, "fine", "nothing without a quote");
  assert.match(app.getSimPrompt(), /séance EN COURS, il n'y est pas[^]*Tu joues le responsable/);
  assert.match(app.card(), /En cours maintenant, tu n'y es pas/);
  await app.turn("Hélène appelle : « C'est la dernière fois. »");
  assert.equal(j().state, "last");
  assert.equal(app.getSimMoneyLines(app.life(), null)[0].d, -5);
  await app.turn("« Tu es renvoyée », dit Hélène.");
  assert.equal(j().state, "fired"); assert.equal(j().log.at(-1).is, "absent");
  const pay = app.life().dues[0];
  assert.equal(pay.every, ""); assert.equal(pay.change, Math.round(1800 * 2 / 21 * 100) / 100, "2 days out of 21, paid on the usual day");
  assert.doesNotMatch(app.getSimPrompt(), /ENGAGEMENT : Assistante/);
});

test("new lines wait for the player; refused ones do not come back; the salary comes with its job", async () => {
  const job = { type: "job", kind: "job", name: "Serveuse", boss: "Marc", place: "Café", days: [6, 7], from: "11:00", to: "16:00", pay: 320, every: "month", date: "2026-07-05", quote: "tu commences samedi" }, debt = { type: "due", name: "Dette à Léa", change: -60, date: "2026-06-10", every: "", auto: false, quote: "tu commences samedi" };
  const app = open({ answers: [{ time: { minutes: 5 }, sim: { commit: [{ type: "due", name: "Paie", change: 320, date: "2026-07-05", quote: "tu commences samedi" }, job, debt, { ...debt, name: "Inventée", quote: "rien" }] } }, { time: { minutes: 5 }, sim: { commit: [debt] } }] });
  await app.turn("« C'est bon, tu commences samedi », dit Marc.");
  let sim = app.life();
  assert.deepEqual(J(sim.asks.map(a => a.name)), ["Serveuse", "Dette à Léa"]);
  assert.equal(sim.jobs.length + sim.dues.length, 0);
  assert.match(app.card(), /À valider[^]*Serveuse[^]*Accepter[^]*Refuser/);
  app.setSimBudgetField(sim.asks[0].id, "pay", "350"); app.answerSimAsk(sim.asks[0].id, true); app.answerSimAsk(app.life().asks[0].id, false);
  sim = app.life();
  assert.deepEqual(J([sim.jobs[0].days, sim.jobs[0].from, sim.jobs[0].to, sim.dues[0].change, sim.dues[0].job === sim.jobs[0].id]), [[6, 0], "11:00", "16:00", 350, true]);
  await app.turn("Tu commences samedi, et tu commences samedi.");
  assert.equal(app.life().asks.length, 0);
});

test("by hand: sums, lines, days, movements, and the clock buttons", () => {
  const app = open({ sim: { dues: [RENT], jobs: [{ ...JOB, log: [{ t: at(2, 9), is: "absent" }] }], moves: [{ id: "m1", t: at(2), w: "Repas", b: -18, c: 0 }] } });
  app.setSimSumByHand("cash", "30"); assert.equal(app.money(), "compte 1 420 € ; liquide 30 €");
  app.fixSimMove("m1", "8"); assert.equal(app.money(), "compte 1 430 € ; liquide 30 €");
  app.fixSimMove("m1", 0); assert.equal(app.money(), "compte 1 438 € ; liquide 30 €"); assert.equal(app.life().moves.length, 0);
  app.openSimBudget("r1"); app.setSimBudgetField("draft", "sum", "500"); app.setSimBudgetField("draft", "date", "2026-06-04"); assert.match(app.card(), /Payer maintenant/); app.saveSimDue("r1");
  assert.equal(app.life().dues[0].change, -500); assert.equal(app.life().dues[0].date, at(4, 8));
  app.openSimJob("j1"); assert.match(app.card(), /Le contrat[^]*Ce que l'application a noté[^]*mardi 2 juin[^]*absence[^]*Ta situation[^]*Démissionner/);
  app.setSimJobDay("j1", at(2, 9), "excused"); assert.equal(app.life().jobs[0].log[0].is, "excused");
  app.openSimJob("");
  app.advanceLifeClock("morning"); app.advanceLifeClock("4");
  assert.match(app.page("<Life>"), /jeudi 4 juin 2026, 11:00/);
  assert.equal(app.money(), "compte 938 € ; liquide 30 €");
  app.openSimBudget("new:due"); app.setSimBudgetField("draft", "name", "Abonnement"); app.addSimBudgetLine();
  assert.match(app.notices.at(-1), /montant/);
  app.deleteSimJob("j1"); assert.equal(app.life().jobs.length, 0);
});

test("saved and loaded: the same; texts of the reading exist in both languages", () => {
  const app = open({ sim: { dues: [PAY, DEBT], jobs: [JOB], asks: [{ type: "due", name: "Gaz", change: -20, date: "2026-06-10" }] } }), sim = app.life();
  assert.deepEqual(J(app.normalizeLifeSim(J(sim))), J(sim));
  app.localStorage.uiLanguage = "en";
  assert.doesNotMatch(app.getSimBudgetReadingPart(app.data()).text, /TOUJOURS|OBLIGATOIRE|échéance/);
});
