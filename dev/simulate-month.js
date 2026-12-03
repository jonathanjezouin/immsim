#!/usr/bin/env node
// C11 helper (development only): plays weeks of ordinary life through the REAL game code with a scripted fake AI (no network),
// and prints how the clothes, the money and the marks drift. Used for the tuning pass of docs/C11-validation.md.
//
//   node dev/simulate-month.js [--days 28] [--seed N] [--job office|manual|student] [--means tight|modest|comfortable]
//
// Each day: morning (undress, dress with clean items), working day, evening (laundry when the basket is full); Saturday: a
// walk to the shop and one purchase; every third Sunday: a repair. The AI never makes a mistake: this measures the app.

"use strict";
const { loadApp } = require("../test/helpers/load");
const { createFakeAI, narrationReply } = require("../test/helpers/fake-ai");

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const DAYS = Number(opt("--days", 28));
const SEED = Number(opt("--seed", 7));
const JOB = opt("--job", "office");
const MEANS = opt("--means", "modest");
const HOME = { kind: "home", name: "the flat" };
const SHOP = { kind: "shop", name: "the clothes shop on the high street" };
const WORK = { kind: "workplace", name: "the office" };

async function main() {
  const holder = {};
  let step = null;
  const route = (p) => {
    const env = holder.env;
    const w = env.game.wardrobe;
    const f = { update: [], place: HOME, durationMinutes: 30, ...step.footer(env, w, p) };
    return narrationReply(step.text, f);
  };
  const ai = createFakeAI({ NARRATION: route, BIBLE_UPDATE: () => "X: ok" });
  const env = loadApp({ ai });
  holder.env = env;
  env.Game.setSeed(SEED);
  step = { text: "I wake up.", footer: () => ({ startDateTime: "2024-03-04T06:30", durationMinutes: 3, adult: true, climate: "oceanic", means: MEANS, job: JOB, place: HOME }) };
  await env.Game.begin("A quiet life in a small town.");
  const clean = (w, fams, n) => Object.values(w.items).filter((it) => {
    const t = env.CLOTHING_TYPE_BY_ID[it.type];
    return fams.includes(t.family) && it.cleanliness >= 45 && !it.task && Object.values(w.containers).some((c) => c.items.includes(it.id) && ["c_wardrobe", "c_drawers", "c_shoes", "c_chair", "c_machine", "c_rack"].includes(c.id));
  }).slice(0, n).map((it) => it.id);
  const log = [];
  const stats = (label) => {
    const g = env.game, w = g.wardrobe;
    const items = Object.values(w.items);
    const dirty = items.filter((it) => it.cleanliness < 70).length;
    const minClean = Math.round(Math.min(...items.map((it) => it.cleanliness)));
    log.push({ label, day: Math.floor((g.clockMs - Date.UTC(2024, 2, 4)) / 86400000), balance: Math.round(g.money.balance / 100), items: items.length, dirty, minClean, defects: items.reduce((a, it) => a + (it.defects || []).length, 0), marks: g.marks.list.length });
  };
  for (let d = 0; d < DAYS; d++) {
    const dow = (d + 1) % 7; // 4 March 2024 is a Monday: d=0 -> Monday
    const day = [
      ["I get dressed.", (e, w) => ({ clothing: [{ action: "undress" }, { action: "dress", items: [].concat(clean(w, ["underTop"], 1), clean(w, ["underBottom"], 1), clean(w, ["socks"], 1), clean(w, ["top"], 1), clean(w, ["bottom"], 1), clean(w, ["shoes"], 1)) }] }), 40],
      ["I spend the day at work.", () => ({ place: WORK }), 8 * 60],
      ["I go home and cook dinner.", () => ({ place: HOME }), 120],
    ];
    if (dow === 6) day.splice(1, 2, ["I walk to the shop.", () => ({ place: SHOP }), 30], ["I buy something.", () => ({ place: SHOP, clothing: [{ action: "buy", sku: "s1" }] }), 60], ["I go home.", () => ({ place: HOME }), 60]);
    if (dow === 0) day.push(["I do the laundry.", () => ({ clothing: [{ action: "care", task: "wash", items: Object.values(env.game.wardrobe.items).filter((it) => it.cleanliness < 60 && !it.task && !Object.values(env.game.wardrobe.worn).includes(it.id)).slice(0, 8).map((it) => it.id) }] }), 30]);
    day.push(["I sleep.", () => ({ place: HOME, clothing: [{ action: "undress", which: "all" }] }), 8 * 60]);
    for (const [text, footer, minutes] of day) {
      step = { text, footer: (e, w, p) => Object.assign(footer(e, w, p), { durationMinutes: Math.min(minutes, 600) }) };
      await env.Game.submit(text);
    }
    if (dow === 6) stats("week " + Math.round((d + 1) / 7));
  }
  console.log(`Simulated ${DAYS} days, seed ${SEED}, job ${JOB}, means ${MEANS}.`);
  console.table(log);
  const g = env.game;
  console.log("Ledger entries:", g.money.ledger.length, "| notes of the last turn:", (g.clothingInfo && g.clothingInfo.notes || []).slice(0, 3));
  const used = Object.values(g.wardrobe.items).sort((a, b) => a.cleanliness - b.cleanliness).slice(0, 5);
  console.log("Dirtiest items:", used.map((it) => `${it.type} clean ${Math.round(it.cleanliness)} wear ${Math.round(it.wear)}${it.defects && it.defects.length ? " defects " + it.defects.map((d) => d.id || d).join("/") : ""}`));
  if (args.includes("--trace")) for (const t of g.turns.slice(-6)) console.log(t.action, JSON.stringify(t.clothing && t.clothing.results.map((r) => [r.action, r.ok, r.reason])), JSON.stringify(t.clothing && t.clothing.ignored));
  console.log("Worn now:", Object.values(g.wardrobe.worn).filter((x, i, a) => a.indexOf(x) === i).map((id) => g.wardrobe.items[id].type));
  const refusals = {};
  for (const t of g.turns) for (const r of (t.clothing && t.clothing.results) || []) if (!r.ok) refusals[r.reason] = (refusals[r.reason] || 0) + 1;
  console.log("Refusals by reason:", refusals);
}
main().catch((e) => { console.error(e); process.exit(1); });
