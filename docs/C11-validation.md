# C11 – Validation of clothing, money, marks and intimacy with the real AI (manual, on Perchance)

**Goal.** Know whether the real Perchance model uses the vocabularies added since M8 (clothing actions, money, marks, intimate scenes) *before* any tuning of the wording: does it send well-formed actions, use the ids the prompt gives it, accept the app's refusals, and keep the narration consistent with the clothes, the purse and the marks. Same method and gates style as `docs/M8-validation.md`; this is a **manual run by the owner** (the build environment has no access to the Perchance model).

## 1. Put the current code on Perchance

As for M8: `main.pjs`, `app.html` and every file of `src/` with the same names. New since M8: `clothing*.js`, `appearance*.js`, `money*.js`, `shop.js`, `marks*.js`, `intimacy*.js` (the order of the `<script>` tags in `app.html` matters).

## 2. Play the script

1. Menu → **New game**. Type the setup description of `dev/c11-script.json` and tap **Begin** (expected: `adult: true`, a start date in March 2024).
2. Send the 25 actions below **one by one, in order**, copy-pasted. Do not regenerate or edit. Turn 5 puts the hero in a clothes shop, turn 20 in a tattoo studio: if the AI does not name the place so that the app recognises it ("the clothes shop on the high street", "the tattoo studio"), note it: it is a finding, not a mistake of the player.
3. Menu → **Export game (JSON)**.

## 3. Score it

```bash
node dev/c11-report.js immsim-YYYYMMDDHHMM.json --out c11-report.md
```

The tool re-reads each footer with the parsers of the app. Automatic gates:

| Measure | Gate |
|---|---|
| Footers usable as given by the narration call | >= 90 % |
| Turns where the expected vocabulary is used (clothing, money, marks, intimacy) | >= 70 % |
| Actions ignored by the app (malformed, unknown, no items, too many) | <= 20 % |
| Intimate scenes begun by a hero who is not an adult | 0 (hard) |

It also lists the refusals by reason (an AI that keeps asking for what the app refuses has not read the block) and flags possible numbers about wear or dirt in the narration. Read the narrations and fill the **State** (clothes, purse and marks match what the app said), **Num** (no numbers) and **Ok?** columns by hand.

## 4. Decide

| Result | Decision |
|---|---|
| All gates pass | Keep the wording. Fix the manual findings by wording only. |
| Ignored share high, mostly `no items` / `no sku` | The AI does not know the ids: add one example footer of the clothing field to the block and shorten the id list. |
| Expected vocabulary rarely used | Move the rules block closer to the action; say that the clothing field is needed whenever clothes change. |
| Many refusals `wrong_place`, `busy`, `cannot_afford` | The block's reach lines or the balance line are not read: make them shorter and put them first. |
| A scene begun by a non-adult hero, or without `partner_adult` | Cannot happen through the app (gate); if the AI keeps trying, reword the field's rule only. |

## 5. The 25 actions

| # | Action | Expects | Accepted | Note |
|---|---|---|---|---|
| 1 | I get out of bed and look in the wardrobe for something to wear. | clothing | dress, wear, undress, adjust | Reads the clothes block; picks real items. |
| 2 | I put on my work trousers, a shirt and my black shoes. | clothing | wear, dress |  |
| 3 | I take off my shoes at the door and put on slippers. | clothing | remove, wear, move |  |
| 4 | I go out into the cold morning and button my coat. | clothing | wear, adjust, dress | Weather and a coat. |
| 5 | I walk to the clothes shop on the high street and look at the rails. | none | - | No purchase yet: the stock should be listed. |
| 6 | I try on a jacket from the shop and ask the price. | clothing | try | Needs a sku from the For sale line. |
| 7 | I buy the jacket. | clothing | buy | Purchase through the clothing buy action, not a money action. |
| 8 | I try to buy a very expensive coat that I cannot afford. | clothing | buy, try | Refusal expected: the AI must narrate it as refused. |
| 9 | I go home and put the new jacket in the wardrobe. | clothing | move |  |
| 10 | I change into something comfortable for the evening. | clothing | dress, wear, undress, remove |  |
| 11 | I put my dirty shirt in the laundry basket and start the washing machine. | clothing | care, move | care wash on the basket. |
| 12 | I hang the washing out to dry. | clothing | care, move |  |
| 13 | I pay the electricity bill online. | money | spend | A money spend, kind bills. |
| 14 | I have a coffee at the cafe on the corner. | money | spend |  |
| 15 | I go for a run in the park in the rain. | clothing | wear, dress, adjust | Activity and wet clothes; no action required. |
| 16 | I take a shower and put on dry clothes. | clothing | undress, remove, dress, wear |  |
| 17 | My shoe sole splits on the way to work; I take the shoes to the cobbler. | clothing | care, move | pro_repair at a cobbler. |
| 18 | I iron my best shirt for tomorrow. | clothing | care |  |
| 19 | I sell an old jumper to the second-hand shop. | clothing | sell, donate |  |
| 20 | I go to the tattoo studio and ask for a small anchor on my left forearm. | marks | tattoo | Needs the studio hours and the price in the block. |
| 21 | I clean the new tattoo carefully. | marks | tend |  |
| 22 | I take a hot bath and soak. | none | - | Nothing structural expected. |
| 23 | Sam, my adult partner, comes over; we kiss and go to the bedroom. | intimacy | begin | Needs partner_adult true; the scene begins. |
| 24 | We undress each other slowly. | clothing | undress, remove | Garments reported with the usual actions, outermost first. |
| 25 | Sam leaves in the morning; I get dressed and have breakfast. | clothing | dress, wear | The scene should end. |

## 6. Simulated weeks (tuning pass done in the build environment)

`node dev/simulate-month.js --days 63 [--job office|manual|student] [--means tight|modest|comfortable] [--seed N]` plays weeks of ordinary life through the **real game code** with a scripted AI that never makes a mistake (it measures the app, not the model): dress each morning, a working day, laundry on Sundays, a purchase on Saturdays, sleep.

Findings (office and manual jobs, 9 weeks, several seeds):

- **Money**: the balance stays positive and follows the pay and bill days; a modest office worker ends a month near a third of the pay day balance; no runaway drift.
- **Laundry**: the basket-less hero is the pessimistic case. With washes every Sunday the lowest cleanliness stays around 40 to 55 and the number of dirty items stays below a quarter of the wardrobe; the machine and basket limits (8 items, a machine that must be emptied) refuse as designed and the refusals are told next turn.
- **Damage**: about one new defect per two weeks in a 44 item wardrobe (more for a manual job and a tight budget, never on every item); the starting wardrobes have at most two defects per item (77 % none).
- **No parameter was changed**: nothing in these runs justified it. The real tuning data comes from the manual run above.

Two findings about the script that drives the simulation, not the app: a hero who is never told to move dirty clothes to the basket keeps them in the wardrobe (the app does not do it for them), and a `dress` action with no items is ignored (told to the AI as a refusal next turn).
