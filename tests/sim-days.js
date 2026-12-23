// Plays 60 days with simple habits, to check the balance of the simulation.
const { loadApp } = require("./load-app.js");

function rng(seed) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }

const FOOD = { name: "Faim", hours: 18, act: "Repas", dose: 40, low: 35, crit: 15, mood: 2, will: 1, dice: 1 };
const SLEEP = { name: "Sommeil", hours: 24, refill: "sleep", full: 12, low: 30, crit: 12, mood: 2, will: 2, dice: 2 };

// day(d, api): what happens each hour. hour: {sleep, feel:[kind,size], fill:[name,dose], effort, project}
function play({ needs = [], bonds = [], traits = [], hour, days = 60, seed = 7, level = "normal", aim = true, projects = [], start = {} }) {
  const app = loadApp();
  app.simRng = rng(seed);
  const sim = app.normalizeLifeSim({ on: true, level, needs, projects }, false);
  sim.bonds = bonds.map(b => ({ need: sim.needs.find(n => n.name === b[0]).id, kind: b[1], state: "known", active: true, clues: [] }));
  sim.hero.traits = traits.map(id => ({ id, state: "known", clues: [] }));
  sim.aims = [{ id: "mastery", state: "known", real: true, progress: 0, clues: [] }, { id: "friendship", state: "known", real: true, progress: 0, clues: [] }];
  sim.npcs.ami = { name: "Ami", trust: 40, traits: [] };
  Object.assign(sim, { started: true }, start);
  let values = Object.fromEntries(sim.needs.map(n => [n.id, 80])), t = Date.UTC(2026, 0, 5, 7), log = [], zero = 0, lowHours = 0;
  for (let h = 0; h < days * 24; h++) {
    const a = hour((h + 7) % 24, Math.floor((h + 7) / 24), sim, values) || {};
    const id = n => sim.needs.find(x => x.name === n).id;
    if (a.effort) { const v = app.simVerdict(sim, { effort: a.effort, nature: a.nature }, values); if (!v.short) { sim.will -= v.price; if (a.project) app.simProjectSession(sim, sim.projects[0].id, t); if (a.aim) app.simAimStep(sim, a.aim, 1, "x", t); if (a.feel) app.simFeel(sim, a.feel[0], a.feel[1], "", t); } }
    else if (a.feel) app.simFeel(sim, a.feel[0], a.feel[1], "", t);
    for (const f of a.fill || []) values[id(f[0])] = app.simFillNeed(sim, sim.needs.find(x => x.name === f[0]), f[1] || "normal", f[2] || 0, values[id(f[0])], t);
    if (a.trust) app.simTrustChange(sim, "Ami", a.trust, t);
    values = app.simAdvance(sim, t, a.sleep ? 0 : 60, a.sleep ? 60 : 0, values, {});
    zero += Object.values(values).filter(v => v <= 0).length;
    t += 3600000;
    if (h % 24 === 16) log.push(sim.mood);
  }
  const avg = l => l.reduce((n, x) => n + x, 0) / l.length;
  return { mood: Math.round(avg(log.slice(-14))), early: Math.round(avg(log.slice(0, 7))), balance: Math.round(sim.balance), will: Math.round(sim.will), fulfil: Math.round(app.getSimFulfilment(sim)), zero, values, min: Math.round(Math.min(...log)) };
}

const meals = (h, times) => times.includes(h) ? [["Faim"]] : [];
const night = h => h >= 23 || h < 7;
const PROFILES = {
  balanced: { needs: [FOOD, SLEEP], projects: [{ name: "Piano", sessions: 40, aim: "mastery" }], hour: (h, d) => night(h) ? { sleep: 1 } : { fill: meals(h, [8, 13, 20]), ...(h === 10 ? { effort: 1, nature: "routine" } : h === 18 && d % 2 ? { effort: 2, nature: "study", project: 1 } : h === 21 && d % 3 === 0 ? { feel: ["closeness", 1], trust: 1, aim: "friendship", effort: 1 } : h === 15 && d % 4 === 0 ? { feel: ["frustration", 1] } : {}) } },
  party: { needs: [FOOD, SLEEP], hour: (h, d) => h >= 4 && h < 9 ? { sleep: 1 } : { fill: meals(h, [12, 18, 22]), ...(h === 23 ? { feel: ["pleasure", 3] } : h === 1 ? { feel: ["joy", 2] } : h === 10 ? { feel: ["pain", 1] } : {}) } },
  workaholic: { needs: [FOOD, SLEEP], projects: [{ name: "Carrière", sessions: 120, aim: "mastery" }], hour: (h, d) => h >= 1 && h < 6 ? { sleep: 1 } : { fill: meals(h, [8, 13, 21]), ...(h === 9 || h === 15 || h === 20 ? { effort: 2, nature: "study", project: 1 } : h === 18 ? { feel: ["frustration", 1] } : {}) } },
  smoker: { needs: [FOOD, SLEEP, { name: "Cigarette", hours: 8, act: "Fumer", dose: 45, low: 30, crit: 10, mood: 1, will: 1, dice: 0, stress: 2, relief: 1, cost: 1 }], hour: (h, d, sim, v) => night(h) ? { sleep: 1 } : { fill: [...meals(h, [8, 13, 20]), ...(v[sim.needs[2].id] < 30 ? [["Cigarette"]] : [])], ...(h === 10 ? { effort: 1, nature: "routine" } : h === 21 && d % 3 === 0 ? { feel: ["closeness", 1], trust: 1 } : {}) } },
  vampire: { needs: [{ name: "Sang", hours: 72, act: "Boire", dose: 60, low: 40, crit: 15, mood: 3, will: 2, dice: 2 }], hour: (h, d) => ({ fill: h === 2 && d % 3 ? [["Sang"]] : [], ...(h === 22 && d % 3 === 0 ? { feel: ["closeness", 1], trust: 1 } : {}) }) },
  cat: { needs: [{ name: "Sommeil", hours: 4, refill: "sleep", full: 20, low: 25, crit: 8, mood: 2, will: 1, dice: 1 }, { name: "Faim", hours: 20, act: "Gamelle", dose: 50, low: 30, crit: 10, mood: 2 }], hour: h => [7, 12, 18, 22].includes(h) ? { fill: h === 7 || h === 18 ? [["Faim", "big"]] : [], feel: h === 18 ? ["calm", 1] : undefined } : { sleep: 1 } },
  sport: { needs: [FOOD, SLEEP, { name: "Sport", hours: 48, act: "Courir", dose: 60, low: 25, crit: 5, mood: 1, will: 0, dice: 0, relief: 1, cost: 1 }], bonds: [["Sport", "pride"]], hour: h => night(h) ? { sleep: 1 } : { fill: [...meals(h, [8, 13, 20]), ...([7, 12, 17].includes(h) ? [["Sport", "big"]] : [])] } },
  restrict: { needs: [FOOD, SLEEP], bonds: [["Faim", "control"]], hour: h => night(h) ? { sleep: 1 } : { fill: meals(h, [13]) } },
};
module.exports = { play, PROFILES };
if (require.main === module) for (const [name, p] of Object.entries(PROFILES)) { const r = play(p); delete r.values; console.log(name.padEnd(11), JSON.stringify(r)); }
