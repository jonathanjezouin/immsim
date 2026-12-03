// P2: the money module.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const app = loadApp();
const { Rng, Money, MONEY_MEANS, MONEY_JOBS, MONEY_SPEND_KINDS, MONEY_EARN_KINDS } = app;
const DAY = 86400000;
const T0 = Date.UTC(1995, 2, 14, 8, 0); // a Tuesday
const mk = (over = {}, seed = 1) => Money.start(Money.create(Rng.create(seed), { year: 1995, means: "modest", job: "office", ...over }), T0);

test("era factor: 2024 is 1, the past is cheaper, bounded", () => {
  assert.equal(Money.eraFactor(2024), 1);
  assert.ok(Money.eraFactor(1995) < 0.4 && Money.eraFactor(1995) > 0.25);
  assert.ok(Money.eraFactor(1962) < Money.eraFactor(1995));
  assert.ok(Money.eraFactor(1200) >= 0.03 && Money.eraFactor(3000) <= 4);
  assert.equal(Money.eraFactor(NaN), 1);
});

test("create: deterministic, in cents, plausible for every means and job (net flow not ruinous)", () => {
  assert.deepEqual(plain(mk()), plain(mk()));
  assert.notDeepEqual(plain(mk({}, 1)), plain(mk({}, 2)));
  for (const means of Object.keys(MONEY_MEANS)) for (const job of Object.keys(MONEY_JOBS)) for (let seed = 1; seed <= 8; seed++) {
    const s = mk({ means, job }, seed);
    for (const k of ["balance", "income", "rent", "bills", "living", "overdraft"]) assert.ok(Number.isInteger(s[k]), `${means}/${job} ${k}`);
    const monthlyIncome = s.every === "month" ? s.income : s.income * 4.33;
    const net = monthlyIncome - Money.outgoingsPerMonth(s);
    assert.ok(net > -0.35 * monthlyIncome, `${means}/${job}: net ${net} of ${monthlyIncome}`);
    assert.ok(s.balance >= 0);
  }
  assert.ok(mk({ means: "wealthy" }).balance > mk({ means: "tight" }).balance);
});

test("advance: nothing within the same day; pay, rent, bills and living come on their days; deterministic", () => {
  const s = mk({ job: "office" });
  const same = Money.advance(s, T0 + 5 * 3600000);
  assert.equal(same.state, s);
  assert.deepEqual(plain(same.entries), []);
  const month = Money.advance(s, T0 + 62 * DAY);
  const kinds = (k) => month.entries.filter((e) => e.k === k).length;
  assert.equal(kinds("pay"), 2);
  assert.equal(kinds("rent"), s.rent > 0 ? 2 : 0);
  assert.equal(kinds("bills"), 2);
  assert.ok(kinds("living") >= 8);
  const sum = month.entries.reduce((a, e) => a + e.c, 0);
  assert.equal(month.state.balance, s.balance + sum);
  assert.deepEqual(plain(Money.advance(s, T0 + 62 * DAY)), plain(month));
  // splitting the time in two steps gives the same result as one
  const a = Money.advance(s, T0 + 20 * DAY);
  const b = Money.advance(a.state, T0 + 62 * DAY);
  assert.equal(b.state.balance, month.state.balance);
});

test("weekly pay falls on Fridays; the ledger is capped", () => {
  const s = mk({ job: "manual" });
  assert.equal(s.every, "week");
  const r = Money.advance(s, T0 + 28 * DAY);
  assert.equal(r.entries.filter((e) => e.k === "pay").length, 4);
  for (const e of r.entries.filter((e) => e.k === "pay")) assert.equal(new Date(e.t).getUTCDay(), 5);
  const long = Money.advance(s, T0 + 400 * DAY);
  assert.ok(long.state.ledger.length <= app.MONEY_LEDGER_MAX);
});

test("bands follow the balance; overdrawn when negative", () => {
  const s = mk();
  const out = Money.outgoingsPerMonth(s);
  const at = (b) => Money.band({ ...s, balance: b }).id;
  assert.equal(at(-1), "overdrawn");
  assert.equal(at(0), "broke");
  assert.equal(at(Math.round(out * 0.3)), "tight");
  assert.equal(at(Math.round(out * 1)), "ok");
  assert.equal(at(Math.round(out * 3)), "comfortable");
  assert.equal(at(Math.round(out * 10)), "rich");
});

test("events: worry when the balance falls to broke, relief when a pay lifts it", () => {
  let s = { ...mk(), balance: 1000 };
  const poor = Money.advance({ ...s, balance: Math.round(Money.outgoingsPerMonth(s) * 0.8), income: 0 }, T0 + 9 * DAY); // bills + living leave little
  assert.ok(poor.events.length === 0 || poor.events[0].type === "worry");
  const down = Money.advance({ ...s, balance: 5000, income: 0, rent: 200000 }, T0 + 40 * DAY);
  assert.equal(down.events[0].type, "worry");
  const up = Money.advance({ ...s, balance: -2000, overdraft: 100000, income: 500000, payDay: 20 }, T0 + 7 * DAY);
  assert.equal(up.events[0].type, "relief");
});

test("prices: table x size x era x habits; fares do not follow the habits", () => {
  const tight = mk({ means: "tight" });
  const rich = mk({ means: "wealthy" });
  assert.ok(Money.price(rich, "meal", "medium") > Money.price(tight, "meal", "medium") * 2);
  assert.equal(Money.price(rich, "transport", "medium"), Money.price(tight, "transport", "medium"));
  assert.ok(Money.price(tight, "meal", "large") > Money.price(tight, "meal", "small"));
  assert.ok(Money.price({ ...tight, year: 2024 }, "coffee", "medium") > Money.price(tight, "coffee", "medium"));
  assert.ok(Money.price(tight, "nonsense", "huge") >= 1);
  assert.ok(Money.earning(mk({ job: "office" }), "extra_work", "medium") > Money.earning(mk({ job: "none" }), "extra_work", "medium"));
});

test("parseActions: tolerant, closed vocabulary, capped; applyActions: debit, refuse beyond the overdraft", () => {
  const p = Money.parseActions([{ type: "spend", kind: "coffee", size: "small", what: "a coffee at the kiosk" }, { type: "SPEND", kind: "weird", amount: 12.5 }, { type: "earn", kind: "gift" }, { type: "steal" }, null, "x", { type: "spend", kind: "meal", amount: -3 }]);
  assert.equal(p.actions.length, 4);
  assert.equal(p.ignored.length, 3);
  assert.equal(p.actions[1].kind, "other");
  assert.equal(p.actions[1].amount, 1250);
  assert.equal(p.actions[3].amount, undefined);
  assert.equal(Money.parseActions(Array(20).fill({ type: "spend", kind: "snack" })).actions.length, 6);
  assert.deepEqual(plain(Money.parseActions("junk")), { actions: [], ignored: [] });

  const s = { ...mk(), balance: 3000, overdraft: 500 };
  const r = Money.applyActions(s, Money.parseActions([{ type: "spend", kind: "coffee" }, { type: "spend", kind: "meal_fancy", size: "large" }, { type: "earn", kind: "found", size: "small" }]).actions, T0);
  assert.equal(r.refusals.length, 1);
  assert.equal(r.refusals[0].kind, "meal_fancy");
  assert.equal(r.entries.length, 2);
  assert.equal(r.state.balance, 3000 - Money.price(s, "coffee", "medium") + Money.earning(s, "found", "small"));
  assert.match(Money.refusalsToPrompt(r.refusals, "$")[0], /could not pay/);
  // an amount far from the table price is replaced by the table price
  const wild = Money.applyActions(s, Money.parseActions([{ type: "spend", kind: "coffee", amount: 900 }]).actions, T0);
  assert.equal(wild.state.balance, 3000 - Money.price(s, "coffee", "medium"));
  const fair = Money.applyActions(s, Money.parseActions([{ type: "spend", kind: "coffee", amount: 4 }]).actions, T0);
  assert.equal(fair.state.balance, 3000 - 400);
});

test("charge: refuses beyond the overdraft unless forced; never mutates", () => {
  const s = { ...mk(), balance: 100, overdraft: 100 };
  const copy = JSON.stringify(s);
  assert.equal(Money.charge(s, 300, "x", "x", T0, false).ok, false);
  assert.equal(Money.charge(s, 200, "x", "x", T0, false).ok, true);
  assert.equal(Money.charge(s, 900, "x", "x", T0, true).state.balance, -800);
  assert.equal(JSON.stringify(s), copy);
});

test("format: symbol before a symbol, after a word; rough amounts in the prompt", () => {
  assert.equal(Money.fmt(1250, "$"), "$12.50");
  assert.equal(Money.fmt(-1250, "€"), "-€12.50");
  assert.equal(Money.fmt(1250, "CHF"), "12.50 CHF");
  assert.equal(Money.fmt(123456, "£"), "£1235");
  assert.equal(Money.fmtRough(123456, "£"), "£1250");
  assert.equal(Money.fmtRough(1250, "£"), "£12.50");
  assert.equal(Money.cleanCurrency("€"), "€");
  assert.equal(Money.cleanCurrency("12$"), null);
  assert.equal(Money.cleanCurrency("TOOLONG"), null);
});

test("block: band words, balance, what is due soon, prices, rules; nothing else numeric about the hero's life", () => {
  const s = { ...mk(), balance: 24310, currency: "£" };
  const text = Money.block({ money: s, clockMs: T0, refusals: [] });
  assert.match(text, /about £240 \(/);
  assert.match(text, /Usual prices here[^\n]*a coffee £/);
  assert.match(text, /Rules for money/);
  assert.match(text, /footer "money"/);
  const poor = Money.block({ money: { ...s, balance: -500 }, clockMs: T0, refusals: [{ what: "a taxi", amount: 2000 }] });
  assert.match(poor, /in the red/);
  assert.match(poor, /could not pay for a taxi/);
  assert.equal(Money.block({ money: null }), "");
  assert.match(Money.formatLines.join(" "), /meal_fancy/);
});

test("sanitize: accepts what it produced, refuses nonsense", () => {
  const s = mk();
  assert.deepEqual(plain(Money.sanitize(JSON.parse(JSON.stringify(s)))), plain(s));
  const bad = (f) => { const x = JSON.parse(JSON.stringify(s)); f(x); return Money.sanitize(x); };
  assert.equal(bad((x) => { x.balance = "rich"; }), null);
  assert.equal(bad((x) => { x.means = "godlike"; }), null);
  assert.equal(bad((x) => { x.ledger = "no"; }), null);
  assert.equal(bad((x) => { x.rent = -5; }), null);
  assert.equal(bad((x) => { x.version = 2; }), null);
  assert.equal(bad((x) => { x.ledger = [{ t: "a", c: 1, k: "x" }]; }), null);
  assert.equal(Money.sanitize(null), null);
});

test("panel and debug text", () => {
  const s = mk();
  const p = Money.panel(s, T0);
  assert.match(p.balance, /\d/);
  assert.ok(p.band.length > 3);
  assert.ok(p.regular.length >= 3);
  assert.match(Money.debugText(s, T0), /^MONEY/);
  assert.equal(Money.panel(null, T0), null);
});

test("a ledger with entries of the present day survives a save and a load (timestamps are large numbers)", () => {
  const { Money: M, Rng: R } = app;
  let s = M.start(M.create(R.create(3), { year: 2024, means: "comfortable", job: "office", currency: "$" }), Date.UTC(2024, 2, 14));
  s = M.charge(s, 450, "clothes", "delivery fee", Date.UTC(2024, 2, 14, 10), true).state;
  const back = M.sanitize(JSON.parse(JSON.stringify(s)));
  assert.ok(back, "the state is accepted");
  assert.equal(back.ledger.length, 1);
  assert.equal(back.ledger[0].t, Date.UTC(2024, 2, 14, 10));
});
