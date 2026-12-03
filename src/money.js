// Money (docs/DESIGN-money.md, milestone P2): the balance of the hero, the recurring flows (pay, rent, bills, living costs),
// what the AI reports spending or receiving in a closed vocabulary (priced by the app), and the words that tell the AI how the
// hero stands. Pure logic, no AI call. Depends on rng.js and money-data.js. Everything is in cents (integers).
//
// The app prices everything: the AI gets a short price list and the balance, tells what was bought with a kind and a size, and
// the app debits the table price (or the AI's amount when it is within a sane range of it). What cannot be paid is refused and
// told back at the next turn.

const Money = (() => {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const DAY = 86400000;
  const dayOf = (ms) => Math.floor(ms / DAY);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const cents = (units) => Math.round(units * 100);

  // Prices follow the years: 2024 = 1. About 3.7 % a year, so 1962 costs about a ninth of 2024.
  function eraFactor(year) {
    const y = Number.isFinite(year) ? year : 2024;
    return clamp(Math.exp(-0.037 * (2024 - y)), 0.03, 4);
  }

  // The currency symbol or word the AI declared: short, without digits or line breaks.
  function cleanCurrency(raw) {
    if (typeof raw !== "string") return null;
    const t = raw.trim();
    return t && t.length <= 4 && !/[\d\n\r\[\]{}"]/.test(t) ? t : null;
  }

  // The money of a new hero from the setting: means and job give the income and the costs, the seed the details.
  // opts = { year, means, job, currency }.
  function create(rng, opts) {
    const o = Object.assign({ year: 2024, means: "modest", job: "none", currency: null }, opts);
    const m = MONEY_MEANS[o.means] || MONEY_MEANS.modest;
    const job = MONEY_JOBS[o.job] || MONEY_JOBS.none;
    const f = eraFactor(o.year);
    const r = rng.fork("money");
    const wage = (o.job === "none" && o.means === "wealthy") ? 6000 : job.monthly * m.income;
    const income = cents(wage * f * r.range(0.9, 1.12));
    let housing = "rent";
    let rentUnits = m.rent * r.range(0.9, 1.1);
    if (o.job === "student") rentUnits *= 0.5;
    else if (o.job === "none" && (o.means === "tight" || o.means === "modest")) rentUnits *= 0.55;
    if (o.means === "wealthy" && r.chance(0.6)) { housing = "owned"; rentUnits = 0; }
    else if (o.means === "comfortable" && r.chance(0.25)) { housing = "owned"; rentUnits = m.rent * 0.35; } // a mortgage
    const rent = cents(rentUnits * f);
    const bills = cents(m.bills * f * r.range(0.9, 1.1));
    const living = cents(m.living * f * r.range(0.9, 1.1));
    const outgoings = rent + bills + Math.round(living * 4.33);
    const balance = Math.round(outgoings * r.range(m.balance[0], m.balance[1]));
    return {
      version: 1, currency: cleanCurrency(o.currency) || "$", year: o.year, means: MONEY_MEANS[o.means] ? o.means : "modest", housing,
      balance, overdraft: cents(m.overdraft * f), income, every: job.every, payDay: job.every === "month" ? r.int(25, 28) : 5, rent, bills, living,
      lastDay: null, ledger: [],
    };
  }

  // A new job (or none): the income and its cadence change, the rest of the money stays. job = a MONEY_JOBS id.
  function changeJob(s0, rng, job) {
    const s = clone(s0);
    const m = MONEY_MEANS[s.means] || MONEY_MEANS.modest;
    const def = MONEY_JOBS[job] || MONEY_JOBS.none;
    const r = rng.fork("money-job");
    const wage = (job === "none" && s.means === "wealthy") ? 6000 : def.monthly * m.income;
    s.income = cents(wage * eraFactor(s.year) * r.range(0.9, 1.12));
    s.every = def.every;
    s.payDay = def.every === "month" ? r.int(25, 28) : 5;
    return s;
  }

  const outgoingsPerMonth = (s) => s.rent + s.bills + Math.round(s.living * 4.33);

  // How the balance reads now: { id, label }.
  function band(s) {
    const share = s.balance / Math.max(1, outgoingsPerMonth(s));
    if (s.balance < 0) return MONEY_BANDS[0];
    return MONEY_BANDS.find((b, i) => i > 0 && share < b.upto) || MONEY_BANDS[MONEY_BANDS.length - 1];
  }
  const bandIndex = (s) => MONEY_BANDS.findIndex((b) => b.id === band(s).id);

  // What the hero can still pay: the balance plus the overdraft.
  const available = (s) => s.balance + s.overdraft;

  function addEntry(s, ms, amount, kind, text) {
    s.balance += amount;
    s.ledger.push({ t: ms, c: amount, k: kind, w: String(text).slice(0, 60) });
    if (s.ledger.length > MONEY_LEDGER_MAX) s.ledger.splice(0, s.ledger.length - MONEY_LEDGER_MAX);
  }

  // Sets the day from which flows are counted (the day the game starts: nothing is paid for the days before).
  function start(s, clockMs) { const n = clone(s); n.lastDay = dayOf(clockMs); return n; }

  // Pay, rent, bills and living costs between two moments: for every midnight crossed. Returns { state, entries, events }.
  // `events` suggests an event to the body: worry when the balance falls to nearly broke or below, relief when a pay lifts it.
  function advance(s0, toMs) {
    const last = s0.lastDay === null ? dayOf(toMs) : s0.lastDay;
    const to = dayOf(toMs);
    if (to <= last) return { state: s0.lastDay === null ? start(s0, toMs) : s0, entries: [], events: [] };
    const s = clone(s0);
    const before = bandIndex(s);
    const entries = [];
    const book = (ms, amount, kind, text) => { addEntry(s, ms, amount, kind, text); entries.push({ t: ms, c: amount, k: kind, w: text }); };
    let paid = false;
    for (let d = Math.max(last + 1, to - 800); d <= to; d++) {
      const date = new Date(d * DAY);
      const dom = date.getUTCDate();
      const dow = date.getUTCDay();
      const ms = d * DAY;
      const monthLen = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      if (s.income > 0 && ((s.every === "month" && dom === Math.min(s.payDay, monthLen)) || (s.every === "week" && dow === 5))) {
        book(ms, s.every === "month" ? s.income : Math.round(s.income / 4.33), "pay", "pay"); paid = true;
      }
      if (dom === 1 && s.rent > 0) book(ms, -s.rent, "rent", s.housing === "owned" ? "mortgage" : "rent");
      if (dom === 10 && s.bills > 0) book(ms, -s.bills, "bills", "bills");
      if (dow === 6 && s.living > 0) book(ms, -s.living, "living", "food and household");
    }
    s.lastDay = to;
    const after = bandIndex(s);
    const events = [];
    if (after <= 1 && after < before) events.push({ type: "worry", intensity: after === 0 ? 2 : 1 });
    else if (paid && before <= 1 && after >= 2) events.push({ type: "relief", intensity: 1 });
    return { state: s, entries, events };
  }

  // When the next pay and the next rent come, in days from `clockMs` (0 = today is the day): { pay, rent }.
  function upcoming(s, clockMs) {
    const from = dayOf(clockMs);
    let pay = null;
    let rent = null;
    for (let d = from + 1; d <= from + 40 && (pay === null || rent === null); d++) {
      const date = new Date(d * DAY);
      const dom = date.getUTCDate();
      const monthLen = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      if (pay === null && s.income > 0 && ((s.every === "month" && dom === Math.min(s.payDay, monthLen)) || (s.every === "week" && date.getUTCDay() === 5))) pay = d - from;
      if (rent === null && s.rent > 0 && dom === 1) rent = d - from;
    }
    return { pay, rent };
  }

  // ---- Prices ----

  // The price of something in cents: the table x the size x the era x the hero's habits when it is elastic.
  function price(s, kind, size) {
    const k = MONEY_SPEND_KINDS[kind] || MONEY_SPEND_KINDS.other;
    const mult = MONEY_SIZES[size] || 1;
    const habit = k.elastic ? (MONEY_MEANS[s.means] || MONEY_MEANS.modest).habit : 1;
    return Math.max(1, cents(k.base * mult * habit * eraFactor(s.year)));
  }
  // A day's wage, the base of extra work.
  const dayWage = (s) => Math.round((s.every === "month" ? s.income : s.income * 4.33) / 21);
  function earning(s, kind, size) {
    const k = MONEY_EARN_KINDS[kind] || MONEY_EARN_KINDS.windfall;
    const mult = MONEY_SIZES[size] || 1;
    if (k.base === null) return Math.max(1, Math.round(dayWage(s) * mult));
    const habit = k.elastic ? (MONEY_MEANS[s.means] || MONEY_MEANS.modest).habit : 1;
    return Math.max(1, cents(k.base * mult * habit * eraFactor(s.year)));
  }

  // ---- Formatting ----

  // 12345 -> "123.45" (two decimals below 100 units, none above); the symbol goes before a symbol, after a word.
  function fmt(c, currency) {
    const units = Math.abs(c) / 100;
    const text = units >= 100 ? String(Math.round(units)) : units.toFixed(2);
    const sym = currency || "$";
    const body = /^[^\w]$/.test(sym) ? sym + text : text + " " + sym;
    return (c < 0 ? "-" : "") + body;
  }
  // For the prompt: a rounded amount, so that the AI does not pretend to a precision the hero has no use for.
  function fmtRough(c, currency) {
    const units = Math.abs(c) / 100;
    if (units < 20) return fmt(c, currency);
    const step = units >= 1000 ? 50 : units >= 200 ? 10 : 5;
    return fmt(Math.sign(c) * Math.round(units / step) * step * 100, currency);
  }

  // ---- Spending and receiving ----

  // Charges `amount` cents. `force` allows going past the overdraft (a bill that must be paid). Returns { ok, state, reason }.
  function charge(s, amount, kind, text, ms, force) {
    if (!force && amount > available(s)) return { ok: false, state: s, reason: "cannot_afford" };
    const n = clone(s);
    addEntry(n, ms, -amount, kind, text);
    return { ok: true, state: n, reason: null };
  }

  // Adds `amount` cents to a money state IN PLACE (a sale, a pay): the ledger keeps it.
  function earn(s, amount, kind, text, ms) { addEntry(s, ms, amount, kind, text); return s; }

  // The `money` field of a footer -> { actions, ignored }. Never throws. Kinds and sizes are the closed vocabulary.
  function parseActions(raw) {
    const actions = [];
    const ignored = [];
    const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
    for (const item of list) {
      if (!item || typeof item !== "object" || Array.isArray(item)) { ignored.push({ reason: "not an object" }); continue; }
      const type = typeof item.type === "string" ? item.type.trim().toLowerCase() : "";
      if (type !== "spend" && type !== "earn") { ignored.push({ reason: "unknown type", type }); continue; }
      if (actions.length >= MONEY_MAX_ACTIONS) { ignored.push({ reason: "too many" }); continue; }
      const table = type === "spend" ? MONEY_SPEND_KINDS : MONEY_EARN_KINDS;
      const kind = typeof item.kind === "string" && table[item.kind.trim().toLowerCase()] ? item.kind.trim().toLowerCase() : type === "spend" ? "other" : "windfall";
      const size = typeof item.size === "string" && MONEY_SIZES[item.size.trim().toLowerCase()] ? item.size.trim().toLowerCase() : "medium";
      const a = { type, kind, size, what: typeof item.what === "string" ? item.what.trim().slice(0, 60) : "" };
      if (Number.isFinite(item.amount) && item.amount > 0) a.amount = cents(item.amount);
      actions.push(a);
    }
    return { actions, ignored };
  }

  // Applies the actions in order. Returns { state, entries, refusals: [{ kind, what, reason, amount }] }.
  function applyActions(s0, actions, clockMs) {
    let s = s0;
    const entries = [];
    const refusals = [];
    for (const a of actions || []) {
      const table = a.type === "spend" ? price(s, a.kind, a.size) : earning(s, a.kind, a.size);
      let amount = table;
      if (a.amount !== undefined && a.amount >= table * MONEY_AMOUNT_RANGE[0] && a.amount <= table * MONEY_AMOUNT_RANGE[1]) amount = a.amount;
      const text = a.what || (a.type === "spend" ? MONEY_SPEND_KINDS[a.kind].label : MONEY_EARN_KINDS[a.kind].label);
      if (a.type === "spend") {
        const r = charge(s, amount, a.kind, text, clockMs, false);
        if (!r.ok) { refusals.push({ kind: a.kind, what: text, reason: r.reason, amount }); continue; }
        s = r.state;
        entries.push({ t: clockMs, c: -amount, k: a.kind, w: text });
      } else {
        s = clone(s);
        addEntry(s, clockMs, amount, a.kind, text);
        entries.push({ t: clockMs, c: amount, k: a.kind, w: text });
      }
    }
    return { state: s, entries, refusals };
  }

  // ---- Prompt ----

  function daysWords(n) { return n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`; }

  function refusalsToPrompt(refusals, currency) {
    return (refusals || []).slice(0, 4).map((r) => `The hero could not pay for ${r.what} (${fmt(r.amount, currency)}): there was not enough money, so it did not happen.`);
  }

  // The block for the narration prompt. ctx = { money, clockMs, refusals (of the last turn) }.
  function block(ctx) {
    const s = ctx.money;
    if (!s) return "";
    const b = band(s);
    const up = upcoming(s, ctx.clockMs || 0);
    const lines = ["# Money (computed by the app: facts to respect)"];
    lines.push(`The hero has about ${fmtRough(s.balance, s.currency)} (${b.label}).${s.balance < 0 ? " The account is in the red." : ""}`);
    const due = [];
    if (up.rent !== null && up.rent <= 7) due.push(`${s.housing === "owned" ? "the mortgage" : "the rent"} is due ${daysWords(up.rent)}`);
    if (up.pay !== null && up.pay <= 7) due.push(`the next pay arrives ${daysWords(up.pay)}`);
    if (due.length) lines.push("Soon: " + due.join("; ") + ".");
    lines.push("Usual prices here (use them in the story): " + MONEY_PRICE_LIST.map((k) => `${MONEY_SPEND_KINDS[k].label} ${fmt(price(s, k, "medium"), s.currency)}`).join("; ") + ".");
    const ref = refusalsToPrompt(ctx.refusals, s.currency);
    if (ref.length) lines.push("Last turn the app could not do: " + ref.join(" "));
    lines.push(
      "",
      "Rules for money:",
      "- The hero can only pay what the hero has. Never let the hero spend more than the amount above; a purchase that is too dear is declined or given up. Rent, bills and food are paid by the app: do not narrate them.",
      "- Report every purchase and every sum received in the footer \"money\".",
    );
    return lines.join("\n");
  }

  const jsonFields = ', "money": [{"type": "spend", "kind": <kind>, "size": <size>, "what": "<text>"}]';
  const formatLines = [
    "- money: every purchase or sum received in your paragraph ([] if none). type is spend or earn; kind for spend is one of " + Object.keys(MONEY_SPEND_KINDS).join(", ") + "; kind for earn is one of " + Object.keys(MONEY_EARN_KINDS).join(", ") + "; size is small, medium or large; \"what\" is a few words. The app prices it (use the usual prices); add \"amount\" (a number) only if the story fixed a different price. Do not report rent, bills or the weekly food: the app pays them, nor a garment bought or sold (use the clothing actions buy and sell), nor a tattoo or piercing (the app charges the studio itself). Everything else the hero pays or receives in your paragraph (a coffee, a ticket, an online bill, a tip) must be here.",
  ];
  const initJsonFields = ', "currency": "<symbol>"';
  const initFormatLines = ["- currency: the symbol of the money of the setting, such as $, €, £ or ¥ (a word of up to 4 characters if there is none)."];

  // ---- View ----

  const when = (ms) => { const d = new Date(ms); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; };

  // What the Money panel shows: the balance with its words, what is coming, the regular flows and the latest entries.
  function panel(s, clockMs) {
    if (!s) return null;
    const up = upcoming(s, clockMs);
    const per = s.every === "month" ? "a month" : "a week";
    const lines = [];
    if (up.pay !== null) lines.push(`Next pay ${daysWords(up.pay)}.`);
    if (up.rent !== null && s.rent > 0) lines.push(`${s.housing === "owned" ? "Mortgage" : "Rent"} due ${daysWords(up.rent)}.`);
    return {
      balance: fmt(s.balance, s.currency), band: band(s).label, overdraft: s.overdraft > 0 ? `Overdraft allowed up to ${fmt(s.overdraft, s.currency)}.` : "No overdraft.", soon: lines,
      regular: [`Pay: ${fmt(s.every === "month" ? s.income : s.income, s.currency)} ${per}`, s.rent > 0 ? `${s.housing === "owned" ? "Mortgage" : "Rent"}: ${fmt(s.rent, s.currency)} a month` : "No rent", `Bills: ${fmt(s.bills, s.currency)} a month`, `Food and household: ${fmt(s.living, s.currency)} a week`],
      ledger: s.ledger.slice(-15).reverse().map((e) => `${when(e.t)}  ${e.c < 0 ? "−" : "+"}${fmt(Math.abs(e.c), s.currency)}  ${e.w}`),
    };
  }

  const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10 > 3 ? 0 : n % 10]}`;

  // The monthly picture, for the "Money & routine" panel: what comes in, what goes out, what is left.
  //   { pay: "£1,950 a month, on the 27th", costs: [{ label, text }], outgoings: text, leftover: text, positive: bool }
  function summary(s) {
    if (!s) return null;
    const month = s.income;
    const pay = s.income <= 0 ? "No regular income"
      : s.every === "month" ? `${fmt(s.income, s.currency)} a month, paid on the ${ordinal(s.payDay)}`
        : `${fmt(Math.round(s.income / 4.33), s.currency)} a week, paid on Fridays (about ${fmt(s.income, s.currency)} a month)`;
    const costs = [];
    if (s.rent > 0) costs.push({ label: s.housing === "owned" ? "Mortgage" : "Rent", text: `${fmt(s.rent, s.currency)} a month, on the 1st` });
    if (s.bills > 0) costs.push({ label: "Bills", text: `${fmt(s.bills, s.currency)} a month, on the 10th` });
    if (s.living > 0) costs.push({ label: "Food and household", text: `${fmt(s.living, s.currency)} a week, on Saturdays (about ${fmt(Math.round(s.living * 4.33), s.currency)} a month)` });
    const out = outgoingsPerMonth(s);
    const left = month - out;
    return { pay, costs, outgoings: `${fmt(out, s.currency)} a month`, leftover: `${left < 0 ? "−" : "+"}${fmt(Math.abs(left), s.currency)} a month`, positive: left >= 0 };
  }

  function debugText(s, clockMs) {
    if (!s) return "MONEY\nNo money yet.";
    const up = upcoming(s, clockMs);
    return ["MONEY", `balance ${s.balance} c (${fmt(s.balance, s.currency)}), band ${band(s).id}, overdraft ${s.overdraft}, available ${available(s)}`,
      `income ${s.income} c ${s.every}ly (payDay ${s.payDay}), rent ${s.rent} (${s.housing}), bills ${s.bills}, living ${s.living}/week, outgoings ${outgoingsPerMonth(s)}/month`,
      `era factor ${eraFactor(s.year).toFixed(3)} (${s.year}), means ${s.means}, next pay in ${up.pay} d, next rent in ${up.rent} d`,
      ...s.ledger.slice(-8).map((e) => `  ${when(e.t)} ${e.c} ${e.k} ${e.w}`)].join("\n");
  }

  // ---- Saves ----

  // Raw data (an import) -> a valid money state, or null.
  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || raw.version !== 1) return null;
    const int = (x) => Number.isFinite(x) && Math.abs(x) < 1e12 ? Math.round(x) : null;
    const ms = (x) => Number.isFinite(x) && Math.abs(x) < 1e15 ? Math.round(x) : null; // a moment in milliseconds (2024 is 1.7e12)
    const s = {
      version: 1, currency: cleanCurrency(raw.currency) || "$", year: int(raw.year), means: MONEY_MEANS[raw.means] ? raw.means : null, housing: raw.housing === "owned" ? "owned" : "rent",
      balance: int(raw.balance), overdraft: int(raw.overdraft), income: int(raw.income), every: raw.every === "week" ? "week" : "month", payDay: int(raw.payDay),
      rent: int(raw.rent), bills: int(raw.bills), living: int(raw.living), lastDay: raw.lastDay === null ? null : int(raw.lastDay), ledger: [],
    };
    for (const k of ["year", "means", "balance", "overdraft", "income", "payDay", "rent", "bills", "living"]) if (s[k] === null) return null;
    if (s.overdraft < 0 || s.income < 0 || s.rent < 0 || s.bills < 0 || s.living < 0 || s.payDay < 1 || s.payDay > 31) return null;
    if (!Array.isArray(raw.ledger)) return null;
    for (const e of raw.ledger.slice(-MONEY_LEDGER_MAX)) {
      if (!e || typeof e !== "object" || ms(e.t) === null || int(e.c) === null || typeof e.k !== "string") return null;
      s.ledger.push({ t: ms(e.t), c: int(e.c), k: e.k.slice(0, 20), w: typeof e.w === "string" ? e.w.slice(0, 60) : "" });
    }
    return s;
  }

  return {
    eraFactor, cleanCurrency, create, start, band, available, advance, upcoming, price, earning, dayWage, fmt, fmtRough, charge, earn,
    parseActions, applyActions, refusalsToPrompt, panel, summary, changeJob, debugText, block, jsonFields, formatLines, initJsonFields, initFormatLines, sanitize, outgoingsPerMonth,
  };
})();
