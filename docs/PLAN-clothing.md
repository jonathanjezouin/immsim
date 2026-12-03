# Implementation plan – clothing, appearance and exposure

Breaks `DESIGN-clothing.md` into milestones, in the same spirit as `PLAN-v1-body-mood.md`: pure logic first (data files, no DOM, no AI, seeded randomness), each milestone shippable and with a **test gate**, `SPEC.md` and the design updated at each step, existing games still importable. All **[PROPOSED]**; the order depends on the answers to the questions of §9 of the design.

## Prerequisites

- **P1 – Hero place** (question 1): a coarse place state, declared in the footer, in snapshots and exports. Small, used by clothing, shops and later modules.
- **P2 – Money (**done**)** (question 3, before the shops milestone): balance, transactions with a reason, prices, a trivial income, inertia (recurring costs) left for later. Pure module with the same pattern (data, journal, tests).

## Milestones

| # | Milestone | Content | Test gate |
|---|---|---|---|
| **C0** | Cleanup and place (**done**) | `ease` removed; P1 place state wired into the game (footer, prompts, snapshots, undo, export v3, shown under the clock) | The place is in snapshots, undo and export v3; v1 and v2 exports import |
| **C1** | Items and generation (**done**) | Garment catalogue (types, layers, zones, registers, properties), item model, physique sheet, seeded generator, starting wardrobe from the hero's profile | Determinism by seed; plausible wardrobes (counts, mix, defects); no cliché (distribution tests over thousands of seeds); sizes vs physique |
| **C2** | Containers and worn state (**done**) | Containers per place, moving items (time), wearing / removing with layer and slot rules, dressing time, adjustments, zone coverage and exposure | Rules (no shirt over a jacket, shoes after socks); time sums; exposure of each zone for a set of outfits; an item is always in exactly one place |
| **C3** | Comfort, temperature, dirt (**done**) | Per-item discomfort rate integrated in `Body.integrate`, break-in, blisters, ambient temperature by season, insulation, sweat, rain, dirt and smell; **proper relief when an item is removed** | A day in tight shoes builds the discomfort of those shoes, and removing them removes exactly their share; heels vs sneakers; winter coat in summer; day regression tests |
| **C4** | Appearance and perception (**done**) | Registers, context expectations, impression tags, hero sheet (vanity, modesty, body shame by zone, knowledge of codes), events towards mood; **looks sheet (beauty as dimensions, features, taste), grooming, fitness, overall appearance** | Outfit × context matrix gives the expected impressions; condition lowers them; a minimal-modesty and a high-modesty hero feel differently |
| **C5** | AI protocol (**done**) | Prompt block (wearing, exposed, comfort facts, appearance, within reach), footer `clothing` + `place`, tolerant parser and validator with refusal reasons, mock | Fuzzed footers never throw; refused actions come back as facts; prompt contains no internal numbers |
| **C6** | Game and interface (**done**) | Wardrobe in snapshots, undo, journal, export v3; wardrobe and "wearing" panels, comfort chips, debug view | Undo/regenerate/edit replay exactly; export round trip; smoke test in the browser |
| **C7** | Upkeep and damage (**done**) | Laundry, drying, ironing, dry-cleaning, repair as time tasks; durability, damage events; disposal | Task durations and states; damage probabilities by condition; a destroyed item is gone |
| **C8** | Shops and buying (**done**, online orders left out) | Shops as places (hours, drawn stock, prices, try-on, second-hand, online delivery), buying with P2, selling and donating | Stock determinism; prices by tier; cannot buy without money; delivery delay |
| **C9** | Body modifications and jewellery (**done**, hair and theft left out) | Tattoos, piercings, scars, hair; parlour; healing; visibility by outfit; jewellery with meaning, loss and theft | Visibility per zone and outfit; healing states; costs; irreversibility |
| **C10** | Intimacy facts (**done**) | Exposure scenes, per-zone feelings, adult gate, tone option, facts block for the AI (explicit scenes are written by the AI from the facts) | Adult gate cannot be bypassed; facts are complete and number-free; undressing order by layers |
| **C11** | Validation with the real AI (**tooling done; the run on Perchance is the owner's**) | Script of ~25 actions (dressing, shopping, laundry, shoes, weather, a wardrobe accident…), report tool as for M8, then a tuning pass on simulated days | Same gates as M8 for the clothing vocabulary |

## Later, linked to the looks sheet

- **NPC appearance**: the same sheet and generator for every NPC (with the NPC module), so that observers have a taste and the world is not made of attractive people.
- **Makeovers and style choices** (hair, make-up, shaving, a new wardrobe) as activities that move grooming and the impression, with time and money.
- **Body change over weeks**: fitness and weight as slow trackers tied to the habits module; ageing.
- **Swimwear and sport kit** in the garment catalogue (the beach context expects bare skin).

## Notes

- C1–C4 can be played in the browser only after C5–C6; until then they are covered by unit tests and a clothing day simulator (like `dev/simulate-day.js`).
- The temperature (C3) and the place (P1) are shared with later modules (weather, NPC meetings).
- **Not in this plan**: NPC temperament and relationships (needed for observers and for consent), habits and identity (the long-term ratchet), long time skips.
