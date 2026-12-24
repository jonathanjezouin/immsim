// Simulation: money and commitments. Two sums, dated income and expenses, jobs and classes.
// Plain script loaded by index.html; its functions are global. Screen: src/sim-budget-cards.js.
//
// - The sums live on the Money line of the Life page: "compte 1 420 € ; liquide 80 €", or one sum when the world has no bank.
// - sim.dues: income and expenses with a date. The clock applies them, even over a jump of several weeks.
// - Daily spending (meals, shopping) is told by the story: the AI gives the price, the app moves the money.
// - sim.jobs: where and when the hero must be. The app only notes facts (there, late, absent, excused, work to hand in).
//   What the employer does about it (remark, warning, dismissal) is played by the AI: it only counts once narrated.
// - A new line proposed by the AI waits in sim.asks until the player accepts it.

const SIM_EVERY = {"": ["une seule fois", "once"], week: ["chaque semaine", "every week"], month: ["chaque mois", "every month"], year: ["chaque année", "every year"]};
const SIM_JOB_STATES = {fine: ["en règle", "in order"], fragile: ["situation fragile", "shaky"], warned: ["avertissement", "warned"], last: ["dernier avertissement", "last warning"], fired: ["renvoi", "dismissed"], quit: ["départ", "left"]};
const SIM_DAY_STATES = {present: ["présence", "present"], late: ["retard", "late"], absent: ["absence", "absent"], excused: ["absence excusée", "excused"], todo: ["pas encore sur place", "not there yet"], "?": ["non noté", "not noted"]};
const SIM_LATE_MIN = 10;      // minutes after the start before it is called late
const SIM_JUMP_H = 24;        // a longer passage is a jump: present unless the story says otherwise
const SIM_DAY_MS = 86400000;
const SIM_BY = ["card", "transfer", "cash", "withdraw", "deposit", "stolen"];

// ── Saved form ──
function getSimIsoDate(v) {
  let m = (v ?? "").toString().match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2}))?/);
  if(!m) return null;
  let d = new Date(+m[1], m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
  return Number.isNaN(d.getTime()) || d.getDate() !== +m[3] ? null : {t: d.getTime(), hour: !!m[4]};
}
function formatSimIso(t) { if(!t) return ""; let d = new Date(t), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
function normalizeSimHour(v, fallback) {
  let m = (v ?? "").toString().match(/^\s*(\d{1,2})\s*[:h]\s*(\d{2})?/i);
  return m && +m[1] < 24 && +(m[2] || 0) < 60 ? `${m[1].padStart(2, "0")}:${m[2] || "00"}` : fallback;
}
function getSimMinutes(hour) { let [h, m] = hour.split(":").map(Number); return h * 60 + m; }

function normalizeSimDue(d) {
  let date = Number(d.date) || 0;
  return {id: simId(d.id) || simNewId("d"), name: simText(d.name, 60), change: Math.round(simNum(d.change, -1e9, 1e9, 0) * 100) / 100, every: simOneOf(d.every, Object.keys(SIM_EVERY), ""), date,
    day: Math.round(simNum(d.day, 1, 31, date ? new Date(date).getDate() : 1)), auto: d.auto !== false, to: simOneOf(d.to, ["bank", "cash"], "bank"), job: simId(d.job), owed: simNum(d.owed, 0, 1e9, 0), since: Number(d.since) || 0, last: Number(d.last) || 0, rev: Number(d.rev) || 0};
}
function normalizeSimDays(v) { return [...new Set((Array.isArray(v) ? v : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 7).map(n => n % 7))].sort((a, b) => (a || 7) - (b || 7)); } // 0 = Sunday
function normalizeSimJob(j) {
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object");
  return {id: simId(j.id) || simNewId("j"), kind: simOneOf(j.kind, ["job", "class"], "job"), name: simText(j.name, 60), boss: simText(j.boss, 60), place: simText(j.place, 60), days: normalizeSimDays(j.days),
    from: normalizeSimHour(j.from, "09:00"), to: normalizeSimHour(j.to, "17:00"), since: Number(j.since) || 0, state: simOneOf(j.state, Object.keys(SIM_JOB_STATES), "fine"), said: simText(j.said, 160), saidT: Number(j.saidT) || 0,
    log: list(j.log).map(x => ({t: Number(x.t) || 0, is: simOneOf(x.is, Object.keys(SIM_DAY_STATES), "?"), at: Number(x.at) || 0, note: simText(x.note, 80), unsure: !!x.unsure, hand: !!x.hand})).filter(x => x.t).slice(-60),
    leaves: list(j.leaves).map(x => ({from: Number(x.from) || 0, to: Number(x.to) || 0, note: simText(x.note, 60)})).filter(x => x.from && x.to >= x.from).slice(-12),
    tasks: list(j.tasks).map(x => ({what: simText(x.what, 80), t: Number(x.t) || 0, done: !!x.done})).filter(x => x.what).slice(-12), rev: Number(j.rev) || 0};
}
// A line waiting for the player. Dates stay as text: they go into a form.
function normalizeSimAsk(a) {
  let type = a.type === "job" ? "job" : "due", iso = v => { let d = getSimIsoDate(v); return d ? formatSimIso(d.t) : ""; }, base = {id: simId(a.id) || simNewId("a"), type, name: simText(a.name, 60), every: simOneOf(a.every, Object.keys(SIM_EVERY), type === "job" ? "month" : ""), to: simOneOf(a.to, ["bank", "cash"], "bank")};
  if(type === "due") return {...base, change: Math.round(simNum(a.change, -1e9, 1e9, 0) * 100) / 100, date: iso(a.date), auto: a.auto !== false};
  return {...base, kind: simOneOf(a.kind, ["job", "class"], "job"), boss: simText(a.boss, 60), place: simText(a.place, 60), days: normalizeSimDays(a.days), from: normalizeSimHour(a.from, "09:00"), to_: normalizeSimHour(a.to_, "17:00"), pay: simNum(a.pay, 0, 1e9, 0), date: iso(a.date)};
}
function normalizeSimCashMove(m) { return {id: simId(m.id) || simNewId("m"), t: Number(m.t) || 0, w: simText(m.w, 60), b: simNum(m.b, -1e9, 1e9, 0), c: simNum(m.c, -1e9, 1e9, 0)}; }
function normalizeSimBudget(r) {
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object");
  return {banks: typeof r.banks === "boolean" ? r.banks : null, budgeted: !!r.budgeted, dues: list(r.dues).map(normalizeSimDue).filter(d => d.name && (d.change || d.owed)).slice(0, 30), jobs: list(r.jobs).map(normalizeSimJob).filter(j => j.name).slice(0, 8),
    asks: list(r.asks).map(normalizeSimAsk).filter(a => a.name).slice(0, 8), moves: list(r.moves).map(normalizeSimCashMove).slice(-30), noLines: (Array.isArray(r.noLines) ? r.noLines : []).map(x => simText(x, 60)).filter(Boolean).slice(-40), dropped: (Array.isArray(r.dropped) ? r.dropped : []).map(simId).filter(Boolean).slice(-60)};
}
// A cancelled reading: what the player changed, deleted or answered since stays so.
function restoreSimBudget(sim, snap) {
  for(let k of ["dues", "jobs"]) sim[k] = simRestoreList(sim[k], snap[k]).filter(x => !sim.dropped.includes(x.id));
  if(Array.isArray(snap.asks)) sim.asks = sim.asks.filter(a => snap.asks.some(x => x.id === a.id));
}

// ── The two sums ──
function getSimPurseKind(piece) {
  let w = ` ${normalizeForMatch(piece.name + " " + piece.after)} `;
  return / (liquide|especes|cash|poche) /.test(w) ? "cash" : / (compte|banque|bancaire|account|bank) /.test(w) ? "bank" : "";
}
// null = money is not followed. split: the two sums are written apart. at: the pieces of the line.
function getSimMoney(data) {
  let life = getSimTab(data, "<Life>")?.content || "", value = lifeLineValue(life, "Money");
  if(!value || window.BibleLang.isUnknown(value) || !isBibleTracked("<Life>", "Money")) return null;
  let pieces = getNumberPieces("amount", value), bank = pieces.find(p => getSimPurseKind(p) === "bank"), cash = pieces.find(p => p !== bank && getSimPurseKind(p) === "cash"), one = pieces[0];
  if(!one) return window.BibleLang.isNone(value) ? {amount: 0, bank: 0, cash: 0, unit: "", split: false, at: {}} : null;
  let unit = p => p.after.split(/[\s,(]/)[0];
  if(bank || cash) return {amount: Math.round(((bank?.num || 0) + (cash?.num || 0)) * 100) / 100, bank: bank?.num || 0, cash: cash?.num || 0, unit: unit(bank || cash), split: !!bank && !!cash, at: {bank, cash}};
  let inCash = getLifeSim().banks === false;
  return {amount: one.num, bank: inCash ? 0 : one.num, cash: inCash ? one.num : 0, unit: unit(one), split: false, at: {[inCash ? "cash" : "bank"]: one}};
}

function writeSimMoneyValue(data, value) {
  let tab = getSimTab(data, "<Life>");
  if(!tab) return;
  tab.content = lifeLineValue(tab.content || "", "Money") || /^\s*(?:argent|money)\s*:/im.test(tab.content || "") ? window.BibleLang.setLineValue(tab.content, "Money", value) : (tab.content || "").trimEnd() + "\n" + simT("Argent", "Money") + simT(" : ", ": ") + value;
  tab.lastEditedTime = Date.now();
}
// "50 € ; salaire le 30" becomes "compte 50 € ; liquide 0 € ; salaire le 30".
function splitSimMoney(data) {
  let money = getSimMoney(data);
  if(!money || money.split) return;
  let value = lifeLineValue(getSimTab(data, "<Life>").content, "Money"), piece = money.at.bank || money.at.cash, side = money.at.bank ? "bank" : "cash";
  let from = piece ? value.lastIndexOf(";", piece.at) + 1 : 0, end = piece ? value.indexOf(";", piece.at) : -1, seg = piece ? value.slice(from, end < 0 ? value.length : end) : "0";
  let symbol = piece ? value.slice(from, piece.at).replace(/[\p{L}:]/gu, "").trim() : "", tail = piece ? value.slice(piece.at + piece.length, end < 0 ? value.length : end).replace(/\s*(?:en (?:liquide|espèces|banque|poche)|sur (?:le|son|mon) compte(?: courant)?|in (?:cash|the bank)|on (?:the )?account)\s*/i, "").trimEnd() : "";
  let sum = n => symbol + (piece ? formatPieceNumber(piece, n) : String(n)) + tail, rest = piece && end >= 0 ? value.slice(end + 1).trim() : "";
  // A note belongs to the sum that was there, not to the empty one.
  let empty = symbol + "0" + (money.unit ? " " + money.unit : "");
  writeSimMoneyValue(data, `${simT("compte", "account")} ${side === "bank" ? sum(money.bank) : empty} ; ${simT("liquide", "cash")} ${side === "cash" ? sum(money.cash) : empty}${rest ? " ; " + rest : ""}`.replace(/ ; /g, simT(" ; ", "; ")));
}
function setSimSum(data, side, num) {
  let money = getSimMoney(data);
  if(!money) return writeSimMoneyValue(data, String(num));
  let piece = money.at[side] || (!money.split ? money.at.bank || money.at.cash : null), value = lifeLineValue(getSimTab(data, "<Life>").content, "Money");
  if(!piece) return writeSimMoneyValue(data, window.BibleLang.isNone(value) ? String(num) : value);
  writeSimMoneyValue(data, value.slice(0, piece.at) + formatPieceNumber({...piece, decimals: Number.isInteger(num) ? 0 : 2, comma: piece.decimals ? piece.comma : getUiLanguage() === "fr"}, num) + value.slice(piece.at + piece.length));
}
function addSimSums(data, b, c) {
  let round = n => Math.round(n * 100) / 100;
  if(b) setSimSum(data, "bank", round(getSimMoney(data).bank + b));
  if(c) setSimSum(data, "cash", round(getSimMoney(data).cash + c));
}

// One movement. by: "" = card first, then cash. Returns it, or null when nothing moved.
function moveSimMoney(sim, data, {what, change, by, t}) {
  change = Math.round((Number(change) || 0) * 100) / 100;
  if(!change || !isBibleTracked("<Life>", "Money")) return null;
  if(!getSimMoney(data)) { if(change < 0 || !getSimTab(data, "<Life>")?.content) return null; writeSimMoneyValue(data, "0"); if(sim.banks) splitSimMoney(data); }
  if(["withdraw", "deposit"].includes(by)) { if(sim.banks === false) return null; splitSimMoney(data); }
  let money = getSimMoney(data), b = 0, c = 0, n = Math.abs(change);
  if(!money) return null;
  if(by === "withdraw") { n = Math.min(n, Math.max(0, money.bank)); b = -n; c = n; }
  else if(by === "deposit") { n = Math.min(n, Math.max(0, money.cash)); b = n; c = -n; }
  else if(!money.split) { if(money.at.cash || sim.banks === false) c = change; else b = change; if(by === "stolen" && n > money.amount) { b = b && -Math.max(0, money.amount); c = c && -Math.max(0, money.amount); } }
  else if(change > 0) { if(["card", "transfer"].includes(by)) b = change; else c = change; }
  else if(by === "stolen") c = -Math.min(n, Math.max(0, money.cash));
  else if(by === "cash" || (!["card", "transfer"].includes(by) && money.bank < n && money.cash >= n)) { c = -Math.min(n, Math.max(0, money.cash)); b = -(n + c); }
  else { let short = Math.max(0, n - Math.max(0, money.bank)); c = -Math.min(short, Math.max(0, money.cash)); b = -(n + c); }
  if(!b && !c) return null;
  addSimSums(data, b, c);
  let move = normalizeSimCashMove({t, w: simText(what, 60) || (change < 0 ? simT("Dépense", "Expense") : simT("Rentrée", "Income")), b: Math.round(b * 100) / 100, c: Math.round(c * 100) / 100});
  sim.moves = [...sim.moves, move].slice(-30);
  return move;
}

function formatSimSum(n, unit) { return (n < 0 ? "−" : "") + Math.abs(Math.round(n * 100) / 100).toLocaleString(getUiLanguage() === "fr" ? "fr" : "en", {maximumFractionDigits: 2}).replace(/\u202f/g, " ") + (unit ? " " + unit : ""); }
function formatSimMove(n, unit) { return (n > 0 ? "+" : "") + formatSimSum(n, unit); }
function formatSimDay(t) { return new Date(t).toLocaleDateString(getUiLanguage() === "fr" ? "fr" : "en", {weekday: "long", day: "numeric", month: "long"}).replace(/ 1 (?=\p{L})/u, " 1er "); }

// ── Dated income and expenses ──
function getSimNextDate(d, t, step = 1) {
  let x = new Date(t);
  if(d.every === "week") return new Date(x.getFullYear(), x.getMonth(), x.getDate() + 7 * step, x.getHours(), x.getMinutes()).getTime();
  let y = x.getFullYear() + (d.every === "year" ? step : 0), m = x.getMonth() + (d.every === "month" ? step : 0);
  return new Date(y, m, Math.min(d.day, new Date(y, m + 1, 0).getDate()), x.getHours(), x.getMinutes()).getTime();
}
// The hour of a day given without one: a debt can be paid until midnight, the rest falls in the morning.
function getSimDueTime(iso, change, auto) { let d = getSimIsoDate(iso); return !d ? 0 : d.hour ? d.t : change < 0 && !auto ? d.t + 23.95 * 3600000 : d.t + 8 * 3600000; }

function dropSimLine(sim, id) { sim.dues = sim.dues.filter(d => d.id !== id); sim.dropped = [...sim.dropped, id].slice(-60); }
function paySimDueNow(sim, data, d, n, by, t) {
  moveSimMoney(sim, data, {what: d.name, change: -n, by: by || (d.to === "cash" ? "cash" : ""), t});
  d.last = t;
}
// What was refused for lack of money is taken as soon as there is enough.
function retrySimUnpaid(sim, data, t, paid) {
  for(let d of [...sim.dues]) if(d.owed && d.auto) {
    let money = getSimMoney(data);
    if(!money || money.amount < d.owed) continue;
    paySimDueNow(sim, data, d, d.owed, "", t);
    paid.push([d.name, -d.owed]);
    d.owed = 0; d.since = 0;
    if(!d.date) dropSimLine(sim, d.id);
  }
}
// Everything dated up to `to`, in order. Returns {paid: [[name, change]], unpaid: [name]}.
function settleSimDues(sim, data, to) {
  let paid = [], unpaid = [];
  for(let i = 0; i < 400; i++) {
    let d = sim.dues.filter(d => d.date && d.date <= to).sort((a, b) => a.date - b.date)[0];
    if(!d) break;
    let at = d.date, money = getSimMoney(data);
    d.date = d.every ? getSimNextDate(d, at) : 0;
    if(money || d.change > 0) {
      if(d.change > 0) { if(moveSimMoney(sim, data, {what: d.name, change: d.change, by: d.to === "cash" ? "cash" : "transfer", t: at})) paid.push([d.name, d.change]); d.last = at; retrySimUnpaid(sim, data, at, paid); }
      else if(d.auto && money.amount >= -d.change) { paySimDueNow(sim, data, d, -d.change, "", at); paid.push([d.name, d.change]); }
      else { d.owed = Math.round((d.owed - d.change) * 100) / 100; d.since = d.since || at; unpaid.push(d.name); }
    }
    if(!d.date && !d.owed) dropSimLine(sim, d.id);
  }
  retrySimUnpaid(sim, data, to, paid);
  return {paid, unpaid: unpaid.filter(n => sim.dues.some(d => d.name === n && d.owed))};
}
// Money that will have come and gone by then: a purchase after payday is possible.
function getSimDuesSum(sim, to) {
  let sum = 0;
  for(let d of sim.dues) if(d.change > 0 || d.auto) for(let at = d.date, i = 0; at && at <= to && i < 60; i++, at = d.every ? getSimNextDate(d, at) : 0) sum += d.change;
  return sum;
}
// The hero pays (or receives) a line in the story. What is late comes first.
function paySimDue(sim, data, id, amount, by, t) {
  let d = sim.dues.find(x => x.id === id), n = Math.abs(Number(amount) || 0);
  if(!d) return 0;
  if(d.change > 0) {
    n = n || d.change;
    moveSimMoney(sim, data, {what: d.name, change: n, by: by || (d.to === "cash" ? "cash" : "transfer"), t});
    d.last = t;
    if(d.every) d.date = getSimNextDate(d, d.date || t); else dropSimLine(sim, id);
    return n;
  }
  n = Math.min(n || d.owed || -d.change, d.owed || -d.change);
  paySimDueNow(sim, data, d, n, by, t);
  let near = (a, b) => Math.abs(a - b) < 0.005;
  if(d.owed) { d.owed = near(d.owed, n) ? 0 : Math.round((d.owed - n) * 100) / 100; if(!d.owed) { d.since = 0; if(!d.date) dropSimLine(sim, id); } }
  else if(!d.every) { if(near(-d.change, n)) dropSimLine(sim, id); else d.change = Math.round((d.change + n) * 100) / 100; }
  else if(d.date && n >= -d.change - 0.005) d.date = getSimNextDate(d, d.date);
  return -n;
}
// What a month of dated expenses costs.
function getSimMonthCost(sim) { return sim.dues.filter(d => d.change < 0 && d.every).reduce((n, d) => n - d.change * {week: 4.33, month: 1, year: 1 / 12}[d.every], 0); }

// Mood: what is late, a job at risk, or enough ahead.
function getSimMoneyLines(sim, money) {
  let out = [], late = sim.dues.filter(d => d.owed), risk = sim.jobs.find(j => ["warned", "last"].includes(j.state)), cost = getSimMonthCost(sim);
  if(late.length) out.push({key: "debt", d: -10, w: simT("Impayé : ", "Unpaid: ") + late.map(d => d.name).join(", "), when: simT("tant que ce n'est pas payé", "until it is paid")});
  else if(money && money.amount < 0) out.push({key: "debt", d: -10, w: simT("Compte à découvert", "Overdrawn"), when: simT("tant que ce n'est pas remboursé", "until it is paid back")});
  else if(money && cost && money.amount >= 3 * cost) out.push({key: "easy", d: 5, w: simT("À l'aise financièrement", "Comfortable financially"), when: simT(`de quoi payer ${Math.floor(money.amount / cost)} mois d'échéances`, `enough for ${Math.floor(money.amount / cost)} months of bills`)});
  if(risk) out.push({key: "job:" + risk.id, d: -5, w: simT("Place menacée : ", "Position at risk: ") + risk.name, when: simT("tant que la situation ne s'arrange pas", "until things get better")});
  return out;
}

// ── Commitments: attendance ──
function isSimJobOpen(j) { return !["fired", "quit"].includes(j.state); }
// Sessions that share some time with [from, to]. A session may end after midnight.
function getSimSessions(j, from, to) {
  let out = [], a = getSimMinutes(j.from), b = getSimMinutes(j.to), day = new Date(from);
  if(b <= a) b += 1440;
  for(let i = -1; i < 800; i++) {
    let at = n => new Date(day.getFullYear(), day.getMonth(), day.getDate() + i, 0, n).getTime(), s = at(a), e = at(b);
    if(s >= to) break;
    if(e > from && s >= j.since && j.days.includes(new Date(s).getDay())) out.push({t: s, e});
  }
  return out;
}
function getSimSessionNow(j, t) { return isSimJobOpen(j) && t ? getSimSessions(j, t, t + 1)[0] || null : null; }
function getSimNextSession(j, t) { return isSimJobOpen(j) && t ? getSimSessions(j, t, t + 8 * SIM_DAY_MS).find(s => s.t > t) || null : null; }

// answer: what the reading says ("presence"), or null when it was not asked. Notes facts, judges nothing.
function recordSimPresence(sim, answer, from, to, activity, isProven) {
  let said = Array.isArray(answer) ? answer.filter(x => x && typeof x === "object") : null, jump = to - from >= SIM_JUMP_H * 3600000;
  for(let j of sim.jobs.filter(isSimJobOpen)) for(let s of getSimSessions(j, from, to)) {
    let r = said?.find(x => x.id === j.id), rec = j.log.find(x => x.t === s.t), leave = j.leaves.find(l => s.t >= l.from && s.t <= l.to);
    if(!rec) { rec = {t: s.t, is: "todo", at: 0, note: "", unsure: false, hand: false}; j.log = [...j.log, rec].sort((a, b) => a.t - b.t).slice(-60); }
    if(rec.hand || rec.is === "excused") continue;
    if(leave || (r?.is === "excused" && isProven(r.quote))) { Object.assign(rec, {is: "excused", note: leave?.note || simText(r?.why, 80)}); continue; }
    if(r?.is === "at" || (!r && jump) || (!said && activity === "work")) {
      if(rec.at) continue;
      let hour = !jump && normalizeSimHour(r?.time, ""), at = hour ? s.t + ((getSimMinutes(hour) - getSimMinutes(j.from) + 1440) % 1440) * 60000 : jump || rec.unsure ? s.t : Math.max(s.t, from);
      // "8:50" for a session at 9:00 is early, not 23 hours late.
      if(at >= s.e) at = s.t;
      rec.at = at;
      rec.is = at > s.t + SIM_LATE_MIN * 60000 ? "late" : "present";
    } else if(!rec.at) {
      if(!said) rec.unsure = true;
      rec.is = s.e > to ? "todo" : said ? "absent" : "?";
      if(rec.is === "absent" && r?.why) rec.note = simText(r.why, 80);
    }
  }
}

// The job is over: the salary line stops, the days worked are paid on the usual day.
function endSimJob(sim, j, state, t) {
  if(!isSimJobOpen(j)) return;
  let d = sim.dues.find(d => d.job === j.id && d.change > 0);
  if(d && d.every && d.date) {
    let start = Math.max(d.last, getSimNextDate(d, d.date, -1)), all = getSimSessions({...j, since: 0}, start, d.date), done = all.filter(s => s.t < t && !["absent", "todo"].includes(j.log.find(x => x.t === s.t)?.is));
    d.change = all.length ? Math.round(d.change * done.length / all.length * 100) / 100 : 0;
    d.every = "";
    d.name = simT("Solde : ", "Final pay: ") + d.name;
    if(!d.change) dropSimLine(sim, d.id);
  }
  j.state = state;
}

// ── New lines ──
function isSimLineKnown(sim, name) { let k = normalizeForMatch(name); return [...sim.dues, ...sim.jobs, ...sim.asks].some(x => normalizeForMatch(x.name) === k) || sim.noLines.some(n => normalizeForMatch(n) === k); }
function askSimLine(sim, raw) {
  let a = normalizeSimAsk(raw);
  if(!a.name || isSimLineKnown(sim, a.name) || sim.asks.length >= 8) return null;
  if(a.type === "due") {
    // The salary comes with its job.
    if(!a.change || (a.change > 0 && (sim.asks.some(x => x.type === "job" && x.pay === a.change) || sim.dues.some(d => d.job && d.change === a.change)))) return null;
  } else if(!a.days.length) return null;
  sim.asks.push(a);
  return a;
}
// Returns "" or what is missing.
function acceptSimLine(sim, a, t) {
  if(!a.name) return simT("Il manque un nom.", "A name is missing.");
  let pays = a.type === "due" || (a.kind === "job" && a.pay > 0), change = a.type === "due" ? a.change : a.pay;
  if(a.type === "due" && !change) return simT("Il manque un montant.", "An amount is missing.");
  if(a.type === "job" && !a.days.length) return simT("Choisis au moins un jour.", "Choose at least one day.");
  if(pays && !getSimIsoDate(a.date)) return simT("Il manque une date.", "A date is missing.");
  let job = a.type === "job" ? normalizeSimJob({...a, id: "", to: a.to_, since: t, rev: 1}) : null, date = pays ? getSimDueTime(a.date, change, a.auto !== false) : 0;
  if(job) sim.jobs = [...sim.jobs.filter(j => isSimJobOpen(j) || sim.jobs.length < 8), job].slice(-8);
  if(pays) {
    let d = normalizeSimDue({name: job ? simT("Salaire : ", "Salary: ") + job.name : a.name, change, every: a.every, date, auto: a.auto !== false, to: a.to, job: job?.id, rev: 1});
    while(d.every && t && d.date <= t) d.date = getSimNextDate(d, d.date); // a past month is already settled
    sim.dues = [...sim.dues, d].slice(-30);
  }
  return "";
}

// ── Reading ──
// Runs before the pages change: takes the money out of the usual lists. sums = purchases and sales already checked.
function takeSimMoneyMoves(answer, moneyId, sums, dead, passage) {
  let same = (a, b) => Math.abs(a - b) < 0.005, isMoney = x => (x.id ?? "").toString().trim().toUpperCase() === moneyId;
  let told = getSimNarrated(passage), moves = sums.map(s => ({...s}));
  let done = [...sums.map(s => s.change), ...dead], totals = [sums, dead.map(d => ({change: d}))].map(l => l.reduce((n, s) => n + s.change, 0)).filter(Boolean), used = [...done, ...totals];
  let add = (m, isKnown) => { if(m.change && Math.abs(m.change) < 1e9 && !isKnown) moves.push(m); };
  for(let m of (Array.isArray(answer.sim?.money) ? answer.sim.money : []).filter(m => m && isQuoteInPassage(m.quote, told)).slice(0, 8)) add({what: m.what, change: Number(m.change) || 0, by: SIM_BY.includes(m.by) ? m.by : ""}, !["withdraw", "deposit"].includes(m.by) && used.some(d => same(d, Number(m.change))));
  // An answer of the old kind still counts, once.
  for(let c of answer.changes.filter(isMoney)) if(isQuoteInPassage(c.quote, passage)) add({what: "", change: Number(c.change) || 0, by: ""}, [...used, ...moves.map(m => m.change)].some(d => same(d, Number(c.change))));
  answer.changes = answer.changes.filter(c => !isMoney(c));
  if(moves.length || done.length) answer.edits = answer.edits.filter(e => !isMoney(e));
  return moves;
}

function getSimBudgetReadingPart(data) {
  let sim = getLifeSim(), fr = getUiLanguage() === "fr", money = getSimMoney(data), out = [], shape = [], t = getSimNow(data), unit = money?.unit, on = isBibleTracked("<Life>", "Money");
  if(on) {
    out.push(fr ? `- "money" : OBLIGATOIRE pour tout argent dépensé, reçu, perdu ou volé dans le passage (repas, courses, trajet, sortie…), à la place de "changes" ; pas pour les objets de "trades". "what" : 2 à 5 mots ; "change" : la somme${unit ? ` en ${literal(unit)}` : ""}, négative pour une dépense (si elle n'est pas dite, le prix courant) ; "by" : card, transfer, cash, stolen, withdraw (retrait du compte vers le liquide), deposit (dépôt), ou "" si rien ne le dit.`
      : `- "money": REQUIRED for any money spent, received, lost or stolen in the passage (meals, shopping, travel, going out…), instead of "changes"; not for the objects of "trades". "what": 2 to 5 words; "change": the sum${unit ? ` in ${literal(unit)}` : ""}, negative for spending (if not told, the usual price); "by": card, transfer, cash, stolen, withdraw (from the account to cash), deposit, or "" if nothing tells.`);
    shape.push(`"money":[{"what":"…","change":-12,"by":"card","quote":"…"}]`);
    if(sim.dues.length) {
      out.push((fr ? `- "paid" : le héros règle ou reçoit VRAIMENT dans le passage l'une de ces échéances ("amount" si c'est une partie). L'application applique elle-même les dates : ne signale jamais ces sommes dans "money". ` : `- "paid": the hero REALLY pays or receives one of these in the passage ("amount" if only a part). The app applies the dates itself: never report these sums in "money". `)
        + sim.dues.map(d => `${d.id} = ${literal(d.name)} ${formatSimMove(d.owed ? -d.owed : d.change, unit)}${d.owed ? simT(" (en retard)", " (late)") : d.date ? ` (${formatSimIso(d.date)})` : ""}`).join(" ; "));
      shape.push(`"paid":[{"id":"${sim.dues[0].id}","amount":0,"by":"cash","quote":"…"}]`);
    }
    if(sim.banks === null) { out.push(fr ? `- "banks" : TOUJOURS, true si le héros a un compte en banque ou une carte dans ce monde, sinon false.` : `- "banks": ALWAYS, true if the hero has a bank account or card in this world, else false.`); shape.push(`"banks":true`); }
  }
  let jobs = sim.jobs.filter(isSimJobOpen);
  if(jobs.length) {
    let hours = j => `${j.days.map(d => simDayName(d)).join(", ")} ${j.from}-${j.to}${j.place ? ", " + literal(j.place) : ""}`;
    out.push((fr ? `- "presence" : TOUJOURS une liste, une entrée par engagement dont une séance tombe pendant le passage (sinon []). "is" : at (il y est ou y travaille), away (il n'y est pas), excused (absence acceptée par le responsable, avec "quote") ; "time" : heure d'arrivée si elle est dite ; "why" : 2 à 6 mots en cas d'absence. ` : `- "presence": ALWAYS a list, one entry per commitment with a session during the passage (else []). "is": at (there, or working for it), away (not there), excused (absence accepted by the person in charge, with a "quote"); "time": arrival time if told; "why": 2 to 6 words for an absence. `)
      + jobs.map(j => `${j.id} = ${literal(j.name)} (${hours(j)})`).join(" ; "));
    shape.push(`"presence":[{"id":"${jobs[0].id}","is":"at","time":"","why":"","quote":""}]`);
    out.push(fr ? `- "boss" : seulement si le passage RACONTE ce que le responsable décide ou dit de la place du héros. "state" : fine (tout va bien), fragile, warned (averti), last (dernier avertissement), fired (renvoyé, exclu), quit (le héros démissionne) ; "said" : sa phrase, 15 mots au plus. "leave" : congé accordé, dates "from" et "to". "tasks" : travail à rendre, "what", "due" (AAAA-MM-JJ HH:MM), "done" true quand il est rendu.`
      : `- "boss": only if the passage TELLS what the person in charge decides or says about the hero's position. "state": fine, fragile, warned, last (last warning), fired (dismissed, excluded), quit (the hero resigns); "said": their sentence, 15 words at most. "leave": time off granted, dates "from" and "to". "tasks": work to hand in, "what", "due" (YYYY-MM-DD HH:MM), "done" true once handed in.`);
    shape.push(`"boss":[{"id":"${jobs[0].id}","state":"warned","said":"…","quote":"…"}],"leave":[{"id":"${jobs[0].id}","from":"2026-06-10","to":"2026-06-12","quote":"…"}],"tasks":[{"id":"${jobs[0].id}","what":"…","due":"2026-06-05 18:00","done":false,"quote":"…"}]`);
  }
  let known = [...sim.jobs, ...sim.dues, ...sim.asks].map(x => literal(x.name)).join(" ; ");
  out.push((sim.budgeted ? (fr ? `- "commit" : seulement si le passage établit un NOUVEL emploi, cours régulier, loyer, abonnement, revenu ou dette. ` : `- "commit": only if the passage establishes a NEW job, regular class, rent, subscription, income or debt. `)
    : (fr ? `- "commit" : TOUJOURS cette fois, tout emploi, cours régulier, loyer, abonnement, revenu ou dette du héros que les pages ou l'histoire établissent déjà (sans "quote" ; [] si rien). N'invente rien. ` : `- "commit": ALWAYS this time, every job, regular class, rent, subscription, income or debt of the hero that the pages or the story already establish (no "quote"; [] if none). Invent nothing. `))
    + (fr ? `Emploi ou cours : "type":"job", "kind" job ou class, "boss" le responsable, "place", "days" (1 = lundi … 7 = dimanche), "from", "to", "pay" (0 sans salaire), "every" week ou month, "date" de la prochaine paie. Autre : "type":"due", "change" négatif pour une dépense, "date" (AAAA-MM-JJ), "every" week, month, year ou "" une fois, "auto" false s'il faut remettre l'argent à quelqu'un en personne. Pas les repas ni les courses.` : `Job or class: "type":"job", "kind" job or class, "boss", "place", "days" (1 = Monday … 7 = Sunday), "from", "to", "pay" (0 if unpaid), "every" week or month, "date" of the next pay. Other: "type":"due", "change" negative for an expense, "date" (YYYY-MM-DD), "every" week, month, year or "" once, "auto" false if the money must be handed to someone in person. Not meals nor shopping.`)
    + (known ? (fr ? " Déjà connus : " : " Already known: ") + known + "." : ""));
  shape.push(`"commit":[{"type":"job","kind":"job","name":"…","boss":"…","place":"…","days":[1,2],"from":"09:00","to":"17:00","pay":0,"every":"month","date":"2026-06-30","quote":"…"},{"type":"due","name":"…","change":-450,"date":"2026-07-01","every":"month","auto":true,"quote":"…"}]`);
  return {text: out.join("\n"), shape: shape.join(",")};
}

// time: {start, minutes, trades}. Returns the news, as text.
function applySimBudgetReading(sim, a, list, time, data, told) {
  let news = [], start = time.start || 0, t = start ? start + time.minutes * 60000 : 0, unit = () => getSimMoney(data)?.unit || "";
  if(sim.banks === null && typeof a.banks === "boolean") sim.banks = a.banks;
  if(sim.banks) splitSimMoney(data);
  // What the story itself pays is not taken a second time by the clock. counted: sums the reading may tell again in "money".
  let counted = [];
  for(let p of list(a.paid)) {
    let d = sim.dues.find(d => d.id === p.id), n = d ? paySimDue(sim, data, d.id, p.amount, SIM_BY.includes(p.by) ? p.by : "", t) : 0;
    if(n) { counted.push(n); news.push(`${d.name} : ${formatSimMove(n, unit())}.`); }
  }
  if(start) {
    let r = settleSimDues(sim, data, t);
    counted.push(...r.paid.map(([, d]) => d), ...sim.dues.filter(d => d.last && t - d.last < 3 * SIM_DAY_MS && !r.paid.some(([n]) => n === d.name)).map(d => d.change));
    if(r.paid.length) news.push(simT("Échéances : ", "Dated: ") + r.paid.slice(-4).map(([n, d]) => `${n} ${formatSimMove(d, unit())}`).join(", ") + ".");
    if(r.unpaid.length) news.push(simT("Impayé : ", "Unpaid: ") + [...new Set(r.unpaid)].join(", ") + ".");
  }
  for(let m of time.trades?.moves || []) {
    let i = m.trade ? -1 : counted.findIndex(d => Math.abs(d - m.change) < 0.005);
    if(i >= 0) { counted.splice(i, 1); continue; }
    moveSimMoney(sim, data, {...m, t});
  }
  if(start) {
    retrySimUnpaid(sim, data, t, []);
    for(let l of list(a.leave)) { let j = sim.jobs.find(j => j.id === l.id), from = getSimIsoDate(l.from), to = getSimIsoDate(l.to) || from; if(j && from && to.t >= from.t) j.leaves = [...j.leaves, {from: from.t, to: to.t + SIM_DAY_MS - 1, note: simT("congé accordé", "time off granted")}].slice(-12); }
    recordSimPresence(sim, a.presence, start, t, a.activity, q => !!q && isQuoteInPassage(q, told));
    for(let x of list(a.tasks)) {
      let j = sim.jobs.find(j => j.id === x.id), what = simText(x.what, 80), old = j?.tasks.find(k => normalizeForMatch(k.what) === normalizeForMatch(what)), due = getSimIsoDate(x.due);
      if(!j || !what) continue;
      if(old) { old.done = old.done || x.done === true; if(due) old.t = due.t + (due.hour ? 0 : 23.95 * 3600000); }
      else if(x.done !== true) j.tasks = [...j.tasks, {what, t: due ? due.t + (due.hour ? 0 : 23.95 * 3600000) : 0, done: false}].slice(-12);
    }
    for(let b of list(a.boss)) {
      let j = sim.jobs.find(j => j.id === b.id && isSimJobOpen(j)), state = SIM_JOB_STATES[b.state] ? b.state : "";
      if(!j || !state) continue;
      if(state !== j.state) news.push(`${j.name} : ${simT(...SIM_JOB_STATES[state])}.`);
      if(["fired", "quit"].includes(state)) endSimJob(sim, j, state, t); else j.state = state;
      Object.assign(j, {said: simText(b.said, 160) || j.said, saidT: t});
    }
  }
  let asked = (sim.budgeted ? list(a.commit) : (Array.isArray(a.commit) ? a.commit : []).filter(x => x && typeof x === "object").slice(0, 8))
    .sort((x, y) => (y.type === "job") - (x.type === "job")).map(x => askSimLine(sim, {...x, id: "", to_: x.to, to: ["bank", "cash"].includes(x.on) ? x.on : sim.banks === false ? "cash" : "bank"})).filter(Boolean);
  if(Array.isArray(a.commit)) sim.budgeted = true;
  if(asked.length) news.push(simT("À valider sur la page Vie : ", "To accept on the Life page: ") + asked.map(x => x.name).join(", ") + ".");
  return news;
}

function simDayName(d, long) { return new Date(2024, 0, 7 + d).toLocaleDateString(getUiLanguage() === "fr" ? "fr" : "en", {weekday: long ? "long" : "short"}).replace(".", ""); }
function describeSimJobDays(j) {
  let d = j.days.map(x => x || 7), run = d.length > 2 && d.every((x, i) => !i || x === d[i - 1] + 1);
  return run ? `${simDayName(d[0] % 7, true)} ${simT("au", "to")} ${simDayName(d.at(-1) % 7, true)}` : d.map(x => simDayName(x % 7, true)).join(", ");
}

// ── Story ──
function getSimBudgetPrompt(data) {
  let sim = getLifeSim(), fr = getUiLanguage() === "fr", t = getSimNow(data), money = getSimMoney(data), unit = money?.unit || "", out = [];
  if(money) {
    let late = sim.dues.filter(d => d.owed), soon = sim.dues.filter(d => d.date && t && d.date - t < 10 * SIM_DAY_MS).sort((a, b) => a.date - b.date).slice(0, 4);
    out.push((fr ? "- ARGENT DU HÉROS : " : "- THE HERO'S MONEY: ") + (money.split ? simT(`${formatSimSum(money.bank, unit)} sur le compte (carte, virement), ${formatSimSum(money.cash, unit)} en liquide sur lui. Sans liquide, il faut un distributeur ; seul le liquide peut être volé dans ses poches.`, `${formatSimSum(money.bank, unit)} on the account (card, transfer), ${formatSimSum(money.cash, unit)} in cash on them. Without cash, a cash machine is needed; only cash can be stolen from their pockets.`) : `${formatSimSum(money.amount, unit)}.`)
      + (fr ? " Il ne peut pas dépenser plus. Donne un prix crédible à ce qui se paie (repas, courses, trajet)." : " They cannot spend more. Give a credible price to what must be paid (meals, shopping, travel)."));
    if(soon.length) out.push((fr ? "- Prochaines échéances : " : "- Next dated sums: ") + soon.map(d => `${literal(d.name)} ${formatSimMove(d.change, unit)} (${formatSimDay(d.date)})`).join(" ; ") + ".");
    if(late.length) out.push((fr ? "- IMPAYÉS : " : "- UNPAID: ") + late.map(d => `${literal(d.name)} ${formatSimSum(d.owed, unit)}${d.since ? simT(" depuis le ", " since ") + formatSimDay(d.since) : ""}`).join(" ; ") + (fr ? ". Ceux à qui il doit cet argent réagissent selon leur caractère et le retard : rappel, frais, pression, rupture." : ". Those they owe react according to their character and the delay: reminder, fees, pressure, break-up."));
  }
  for(let j of sim.jobs.filter(isSimJobOpen)) {
    let now = getSimSessionNow(j, t), next = !now && getSimNextSession(j, t), rec = now && j.log.find(x => x.t === now.t), recent = j.log.filter(x => t - x.t < 30 * SIM_DAY_MS && ["late", "absent", "excused"].includes(x.is)).slice(-6), tasks = j.tasks.filter(x => !x.done);
    let here = now && (rec?.at ? simT("séance EN COURS, il y est", "session NOW, they are there") : rec?.is === "excused" ? simT("séance en cours, absence acceptée", "session now, absence accepted") : simT("séance EN COURS, il n'y est pas", "session NOW, they are not there"));
    out.push((fr ? "- ENGAGEMENT : " : "- COMMITMENT: ") + `${literal(j.name)}, ${describeSimJobDays(j)} ${j.from}-${j.to}${j.place ? ", " + literal(j.place) : ""}${j.boss ? simT(", responsable : ", ", in charge: ") + literal(j.boss) : ""}. `
      + (here || (next ? simT("Prochaine séance : ", "Next session: ") + formatSimDay(next.t) : "")) + simT(". Situation : ", ". Position: ") + simT(...SIM_JOB_STATES[j.state]) + (j.said ? ` (« ${literal(j.said)} »)` : "") + "."
      + (recent.length ? simT(" Faits des 30 derniers jours : ", " Facts of the last 30 days: ") + recent.map(x => `${formatSimDay(x.t)} ${simT(...SIM_DAY_STATES[x.is])}${x.note ? ` (${literal(x.note)})` : ""}`).join(" ; ") + "." : "")
      + (tasks.length ? simT(" À rendre : ", " To hand in: ") + tasks.map(x => literal(x.what) + (x.t ? ` (${formatSimDay(x.t)}${x.t < t ? simT(", EN RETARD", ", LATE") : ""})` : "")).join(" ; ") + "." : ""));
  }
  if(sim.jobs.some(isSimJobOpen)) out.push(fr ? "- Tu joues le responsable de chaque engagement : il sait ce que montrent les faits ci-dessus et réagit de lui-même, selon son caractère et leur gravité (appel, remarque, avertissement, dernier avertissement, renvoi ou exclusion). Un retard isolé se pardonne ; des absences répétées sans prévenir finissent par coûter la place, sans indulgence gratuite. Montre cette décision dans l'histoire, en clair, au moment où elle est prise ; ne la laisse jamais implicite."
    : "- You play the person in charge of each commitment: they know what the facts above show and react by themselves, according to their character and how serious it is (call, remark, warning, last warning, dismissal or exclusion). One delay is forgiven; repeated absences without notice end up costing the position, without free leniency. Show that decision in the story, plainly, when it is made; never leave it implicit.");
  return out.join("\n");
}
