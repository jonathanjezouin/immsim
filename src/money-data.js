// Data of the money module (docs/DESIGN-money.md, milestone P2). Amounts are in 2024 units; the era factor and the means of
// the hero scale them. Everything is stored in cents (integers).

const MONEY_SIZES = { small: 0.6, medium: 1, large: 2 };

// What the AI may report spending, in 2024 units for a medium one. `elastic`: the hero's habits scale it (a tight hero eats
// cheaper, a wealthy one dearer); fares, medicine and fees do not follow the means.
const MONEY_SPEND_KINDS = {
  coffee: { label: "a coffee", base: 3.5, elastic: true },
  snack: { label: "a snack", base: 4, elastic: true },
  meal_cheap: { label: "a cheap meal out", base: 10, elastic: true },
  meal: { label: "a meal out", base: 20, elastic: true },
  meal_fancy: { label: "a restaurant dinner", base: 70, elastic: true },
  drink: { label: "a drink at a bar", base: 7, elastic: true },
  transport: { label: "a local ride", base: 3, elastic: false },
  transport_long: { label: "a long journey", base: 30, elastic: false },
  taxi: { label: "a taxi", base: 20, elastic: false },
  entertainment: { label: "a cinema ticket or similar", base: 14, elastic: true },
  gift: { label: "a gift", base: 30, elastic: true },
  medicine: { label: "medicine", base: 12, elastic: false },
  personal_care: { label: "a haircut or toiletries", base: 25, elastic: true },
  household: { label: "something for the home", base: 20, elastic: true },
  books: { label: "a book", base: 15, elastic: true },
  vice: { label: "cigarettes or alcohol", base: 12, elastic: true },
  fee: { label: "a fee or a fine", base: 40, elastic: false },
  other: { label: "something else", base: 20, elastic: true },
};

// What the AI may report receiving. extra_work follows the hero's own pay (a day's wage).
const MONEY_EARN_KINDS = {
  extra_work: { label: "extra work", base: null },
  gift: { label: "a gift of money", base: 40, elastic: true },
  windfall: { label: "a windfall", base: 150, elastic: true },
  sale: { label: "something sold", base: 60, elastic: true },
  found: { label: "money found", base: 10, elastic: false },
  refund: { label: "a refund", base: 25, elastic: false },
};

// Prices shown to the AI so that the story and the app agree (medium sizes).
const MONEY_PRICE_LIST = ["coffee", "snack", "meal_cheap", "meal", "transport", "taxi", "drink", "entertainment"];

// Habits by means: the multiplier of the elastic prices, the overdraft allowed, the starting balance in months of outgoings
// (min, max), the income and the costs of living in 2024 units per month (rent, bills) and per week (living: food and household).
const MONEY_MEANS = {
  tight: { habit: 0.8, overdraft: 0, balance: [0.05, 0.7], income: 0.9, rent: 650, bills: 130, living: 62 },
  modest: { habit: 1, overdraft: 150, balance: [0.3, 1.5], income: 1, rent: 850, bills: 160, living: 82 },
  comfortable: { habit: 1.3, overdraft: 500, balance: [1, 4], income: 1.4, rent: 1100, bills: 210, living: 110 },
  wealthy: { habit: 2.5, overdraft: 5000, balance: [4, 15], income: 3.2, rent: 2200, bills: 420, living: 210 },
};

// Net income per month in 2024 units by job, and how often it is paid.
const MONEY_JOBS = {
  office: { monthly: 2900, every: "month" },
  manual: { monthly: 2300, every: "week" },
  retail: { monthly: 1900, every: "week" },
  student: { monthly: 1000, every: "month" },
  none: { monthly: 1100, every: "month" }, // benefits, odd jobs, an allowance
};

// How the balance reads, as a share of one month of outgoings; the first band whose `upto` is above the share applies.
const MONEY_BANDS = [
  { id: "overdrawn", upto: 0, label: "overdrawn" },
  { id: "broke", upto: 0.15, label: "nearly broke" },
  { id: "tight", upto: 0.6, label: "tight until the next pay" },
  { id: "ok", upto: 2, label: "getting by" },
  { id: "comfortable", upto: 6, label: "comfortable" },
  { id: "rich", upto: Infinity, label: "well off" },
];

const MONEY_LEDGER_MAX = 40;
const MONEY_AMOUNT_RANGE = [0.3, 4]; // an amount given by the AI is kept when it is within this range of the table price
const MONEY_MAX_ACTIONS = 6;
