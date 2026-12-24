// Plays 60 days with simple habits, to check the balance of the simulation. `node tests/sim-days.js` prints the table.
const { loadApp } = require("./load-app.js");

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

const FOOD = { name: "Faim", hours: 18, act: "Repas", dose: 40 };
const SLEEP = { name: "Sommeil", hours: 24, refill: "sleep", full: 8 };
const home = (comfort, upkeep = 70) => [{ id: "h", name: "Chez soi", kind: "home", home: true, comfort, size: 2, upkeep }];

// hour(h, day, sim, values): {sleep, feel:[kind, size], fill:[[name, dose]], effort, nature, project, aim, clean}
// life: what the pages would say {money, overdue, looks}. Looks: {style, comfort, ...} as in getSimLooks().
function play({ needs = [], bonds = [], traits = [], places = home(2), hour, days = 60, seed = 7, level = "normal", projects = [], life = {}, start = {} }) {
  const app = loadApp();
  app.simRng = rng(seed);
  const sim = app.normalizeLifeSim({ on: true, level, needs, projects, places, dues: [{ name: "Loyer", change: -1000, every: "month", date: 1 }] }, false);
  sim.bonds = bonds.map(b => ({ need: sim.needs.find(n => n.name === b[0]).id, kind: b[1], state: "known", active: true, clues: [] }));
  sim.hero.traits = traits.map(id => ({ id, state: "known", clues: [] }));
  sim.aims = ["mastery", "friendship"].map(id => ({ id, state: "known", progress: 0, clues: [], goal: null, done: false }));
  Object.assign(sim, { started: true }, start);
  const looks = life.looks && { suits: 1, comfort: 0, cold: 0, excess: 0, good: [], bad: [], reg: { id: "casual", bare: 2 }, style: 50, painful: "", brand: "", ...life.looks };
  let values = Object.fromEntries(sim.needs.map(n => [n.id, 80])), t = Date.UTC(2026, 0, 5, 7), log = [], zero = 0, refused = 0, tried = 0;
  const need = n => sim.needs.find(x => x.name === n);
  const update = () => { sim.mood = app.getSimMoodLines(sim, { t, values, looks, eyes: 1, money: { amount: life.money ?? 2000, unit: "€" }, overdue: life.overdue || 0 }).v; };
  update();
  for (let h = 0; h < days * 24; h++) {
    const a = hour((h + 7) % 24, Math.floor((h + 7) / 24), sim, values) || {};
    let done = true;
    if (a.effort) {
      const v = app.simVerdict(sim, { effort: a.effort, nature: a.nature }, t);
      tried++;
      if (v.ok) { sim.pending = v; app.simPayPending(sim, t); } else { done = false; refused++; }
    }
    if (done) {
      if (a.project) app.simProjectSession(sim, sim.projects[0].id, t);
      if (a.aim) app.simAimStep(sim, a.aim, 1, "x", t);
      if (a.feel) app.simFeel(sim, a.feel[0], a.feel[1], "", t);
      if (a.clean) for (const p of sim.places) p.upkeep = Math.min(100, p.upkeep + 30);
    }
    for (const f of a.fill || []) values[need(f[0]).id] = app.simFillNeed(sim, need(f[0]), f[1] || "normal", 0, values[need(f[0]).id], t);
    values = app.simAdvance(sim, t, a.sleep ? 0 : 60, a.sleep ? 60 : 0, values);
    zero += Object.values(values).filter(v => v <= 0).length;
    t += 3600000;
    update();
    if (!a.sleep) log.push(sim.mood);
  }
  const avg = l => Math.round(l.reduce((n, x) => n + x, 0) / l.length), late = log.slice(-14 * 14);
  return { mood: avg(late), early: avg(log.slice(0, 7 * 14)), min: Math.min(...late), max: Math.max(...late), refused: Math.round(100 * refused / (tried || 1)), zero, values };
}

const meals = (h, times) => times.includes(h) ? [["Faim"]] : [];
const night = h => h >= 23 || h < 7;
const PROFILES = {
  balanced: { needs: [FOOD, SLEEP], projects: [{ name: "Piano", sessions: 40, aim: "mastery" }], hour: (h, d) => night(h) ? { sleep: 1 } : { fill: meals(h, [8, 13, 20]), ...(h === 10 ? { effort: 1, nature: "routine", clean: d % 5 === 0 } : h === 18 && d % 2 ? { effort: 2, nature: "study", project: 1 } : h === 21 && d % 3 === 0 ? { feel: ["closeness", 1], aim: "friendship" } : h === 15 && d % 4 === 0 ? { feel: ["frustration", 1] } : {}) } },
  easy: { needs: [FOOD, SLEEP], places: home(5, 90), life: { money: 40000, looks: { style: 80 } }, hour: (h, d) => night(h) ? { sleep: 1 } : { fill: meals(h, [8, 13, 20]), clean: h === 9, ...(h === 21 ? { feel: ["pleasure", 2] } : {}) } },
  poor: { needs: [FOOD, SLEEP], places: home(0, 40), life: { money: -500, overdue: 1 }, hour: (h, d) => night(h) ? { sleep: 1 } : { fill: meals(h, [8, 13, 20]), clean: h === 12 && d % 7 === 0, ...(h === 9 || h === 15 ? { effort: 1, nature: "routine" } : h === 21 && d % 3 === 0 ? { feel: ["closeness", 2] } : {}) } },
  party: { needs: [FOOD, SLEEP], hour: h => h >= 4 && h < 9 ? { sleep: 1 } : { fill: meals(h, [12, 18, 22]), ...(h === 23 ? { feel: ["pleasure", 3] } : h === 1 ? { feel: ["joy", 2] } : h === 10 ? { feel: ["pain", 2] } : {}) } },
  workaholic: { needs: [FOOD, SLEEP], projects: [{ name: "Carrière", sessions: 120, aim: "mastery" }], hour: h => h >= 1 && h < 6 ? { sleep: 1 } : { fill: meals(h, [8, 21]), ...(h === 9 || h === 15 || h === 20 ? { effort: 2, nature: "study", project: 1 } : h === 18 ? { feel: ["frustration", 1] } : {}) } },
  smoker: { needs: [FOOD, SLEEP, { name: "Nicotine", hours: 6, act: "Fumer", dose: 50, bad: 5, worse: 12 }], hour: (h, d, sim, v) => night(h) ? { sleep: 1 } : { fill: [...meals(h, [8, 13, 20]), ...(h % 3 === 0 ? [["Nicotine"]] : [])], ...(h === 10 ? { effort: 1, nature: "routine", clean: d % 5 === 0 } : h === 21 && d % 3 === 0 ? { feel: ["closeness", 1] } : {}) } },
  vampire: { needs: [{ name: "Sang", hours: 72, act: "Boire", dose: 60, bad: 8, worse: 20 }], hour: (h, d) => ({ fill: h === 2 && d % 3 ? [["Sang"]] : [], clean: h === 3 && d % 5 === 0, ...(h === 22 && d % 3 === 0 ? { feel: ["closeness", 1] } : {}) }) },
  sport: { needs: [FOOD, SLEEP], hour: (h, d) => night(h) ? { sleep: 1 } : { fill: meals(h, [8, 13, 20]), clean: h === 12 && d % 5 === 0, ...(h === 18 ? { effort: 2, nature: "physical", feel: ["achievement", 1] } : {}) } },
  exhausted: { needs: [FOOD, SLEEP], hour: h => h >= 3 && h < 5 ? { sleep: 1 } : { fill: meals(h, [13]), ...(h === 9 || h === 17 ? { effort: 1, nature: "routine" } : {}) } },
};
module.exports = { play, PROFILES };
if (require.main === module) for (const [name, p] of Object.entries(PROFILES)) { const r = play(p); delete r.values; console.log(name.padEnd(11), JSON.stringify(r)); }
