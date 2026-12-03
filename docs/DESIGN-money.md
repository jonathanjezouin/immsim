# Money (P2) — as implemented

Files: `src/money-data.js` (tables), `src/money.js` (pure module), game wiring in `src/game.js`, panel in `src/ui.js`.

- **Units**: integer cents. Prices are written in 2024 units and scaled by an **era factor** (about 3.7 % a year: 1995 is about a third, 1962 about a ninth) and, for what the hero chooses (meals, gifts, drinks), by the **habits of the means** (tight 0.8, modest 1, comfortable 1.3, wealthy 2.5). Fares, medicine and fees do not follow the means.
- **State** (`game.money`, in every snapshot, export version 5): currency (declared in the first footer: `$`, `€`, `£`...), balance, overdraft allowed (by means), pay (monthly on the 25th–28th, or weekly on Fridays for manual and retail jobs), rent or mortgage (the 1st), bills (the 10th), food and household (every Saturday), a ledger of the last 40 entries. Drawn at the start from means, job, era and seed; plausible for every means × job (the net flow is never ruinous, tested).
- **Flows are booked by the app** for every midnight crossed (`Money.advance`), also over a week-long turn; the AI is told not to narrate them. Falling to nearly broke gives the hero a `worry`; a pay that lifts the hero out of it, a `relief` (app events to the body).
- **Purchases**: the AI reports `money: [{type: spend|earn, kind, size, what}]` in a closed vocabulary (18 spend kinds, 6 earn kinds, sizes small/medium/large). The app prices it; an `amount` given by the AI is kept only within 0.3–4 × the table price. A purchase beyond the balance plus the overdraft is **refused** and told at the next turn (the AI is given the balance and a price list to avoid it). `extra_work` pays a day's wage.
- **Prompt**: "The hero has about £240 (getting by)", what is due within a week (rent, pay), the usual prices of eight common things, the refusals of the last turn, the rules. The balance is rounded for the AI; the Money panel shows the exact amount.
- **Clothes**: dry cleaning is paid (units × era) and refused when the hero cannot afford it (`cannot_afford`). Shops (C8) will use `Money.charge`.
- **UI**: a Money panel (balance and its words, what is coming, regular flows, latest entries); numbers in the debug view.
- **Not here yet**: debts and their consequences (arrears, eviction), changing jobs and raises, savings and interest, taxes. Going past the overdraft only happens for forced charges (dry cleaning is checked first).

## Routine link (R2)

The hero has a routine (`docs/DESIGN-ui-routine.md`, `src/routine.js`): `routine.job.pay` copies the cadence of the money state (`every`, pay day), so the panel and the booked flows cannot differ. The amounts stay here. `Money.summary` gives the monthly picture shown in the "Money and routine" panel (income, fixed costs, left over); a weekly pay is shown as a weekly amount (the stored `income` is always monthly).
