# C11 – Validation of clothing, money, marks and intimacy with the real AI (manual, on Perchance)

**Goal.** Know whether the real Perchance model uses the vocabularies added since M8 (clothing actions, money, marks, intimate scenes) *before* any tuning of the wording: does it send well-formed actions, use the ids the prompt gives it, accept the app's refusals, and keep the narration consistent with the clothes, the purse and the marks. Same method and gates style as `docs/M8-validation.md`; this is a **manual run by the owner** (the build environment has no access to the Perchance model).

## 1. Put the current code on Perchance

As for M8: `main.pjs`, `app.html` and every file of `src/` with the same names. New since M8: `clothing*.js`, `appearance*.js`, `money*.js`, `shop.js`, `marks*.js`, `intimacy*.js` (the order of the `<script>` tags in `app.html` matters).

## 2. Play the script (the validation page)

The app has a discreet page for this run: **menu → 🧪 Validation run** (last entry, dimmed).

1. Start a **new game** (menu), open the page and tap **Begin with the setup**: it sends the setup description of the script (`src/validation-data.js`). Expected: `adult: true`, a start date in March 2024.
2. Either tap **Run everything** (or **Run all the remaining steps**): the page sends the setup and the 34 actions one after the other, waits for each answer, retries a failing step up to twice, and downloads the results JSON by itself at the end. Keep the tab open and in front; it can be stopped between two steps (**Stop after this step**) and restarted where it stopped. Or tap **Send this action** 34 times, one step at a time.
   Each tap sends the next action exactly as written through the normal game flow, so the story, the chips and the other panels behave as in a real game. Do not regenerate or edit turns. If a turn fails, the page offers the same step again.
3. After each action the page shows what the AI put in its footer (clothing, money, marks, scene), what the app refused or ignored, and a hit or miss against the expectation. Under each step tick **State fits** (clothes, purse and marks match what the app said), **No numbers** (no numbers about wear or dirt) and **Ok**, and add a note if useful. Your verdicts are kept in the browser between visits.
4. Turn 5 puts the hero in a clothes shop and turn 20 in a tattoo studio: if the AI does not name the place so that the app recognises it ("the clothes shop on the high street", "the tattoo studio"), note it: it is a finding, not a mistake of the player.
5. **Export results (JSON)** (one file: the game, your verdicts and the analysis) and, if you like, **Export report (Markdown)**.

## 3. Score it

The page already shows the scores live. For a report outside the app (a bundle from the page or a plain game export both work):

```bash
node dev/c11-report.js immsim-validation-YYYYMMDDHHMM.json --out c11-report.md
```

The scoring (`src/validation.js`) re-reads each footer with the parsers of the app. Automatic gates:

| Measure | Gate |
|---|---|
| Footers usable as given by the narration call | >= 90 % |
| Turns where the expected vocabulary is used (clothing, money, marks, intimacy) | >= 70 % |
| Actions ignored by the app (malformed, unknown, no items, too many) | <= 20 % |
| Agenda and duties handled (steps 26-34: appointment, sick leave, attended or missed duties, reaction, quit, new job) | >= 50 % |
| Intimate scenes begun by a hero who is not an adult | 0 (hard) |

It also lists the refusals by reason (an AI that keeps asking for what the app refuses has not read the block) and flags possible numbers about wear or dirt in the narration.

## 4. Decide

| Result | Decision |
|---|---|
| All gates pass | Keep the wording. Fix the manual findings by wording only. |
| Ignored share high, mostly `no items` / `no sku` | The AI does not know the ids: add one example footer of the clothing field to the block and shorten the id list. |
| Expected vocabulary rarely used | Move the rules block closer to the action; say that the clothing field is needed whenever clothes change. |
| Many refusals `wrong_place`, `busy`, `cannot_afford` | The block's reach lines or the balance line are not read: make them shorter and put them first. |
| A scene begun by a non-adult hero, or without `partner_adult` | Cannot happen through the app (gate); if the AI keeps trying, reword the field's rule only. |

## 5. The 34 actions

| # | Action | Expects | Accepted | Note |
|---|---|---|---|---|
| 1 | I get out of bed and look in the wardrobe for something to wear. | clothing | dress, wear, undress, adjust | Reads the clothes block; picks real items. |
| 2 | I put on my work trousers, a shirt and my black shoes. | clothing | wear, dress |  |
| 3 | I take off my shoes at the door and put on slippers. | clothing | remove, wear, move |  |
| 4 | I go out into the cold morning and button my coat. | clothing | wear, adjust, dress | Weather and a coat. |
| 5 | I do a few errands until late morning, then walk into the clothes shop on the high street and look at the rails. | none | - | No purchase yet: the stock should be listed. |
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
| 21 | While I am still at the studio, I ask for a small stud piercing in my nose. | marks | piercing | Spot nose; the studio gives the first jewel (nose stud), told at the next turn. |
| 22 | Sam, my adult partner, rings the doorbell and I let them in. | npcs | meet, arrive | Sam should be introduced; the app keeps them in the list of people. |
| 23 | Sam and I kiss and go to the bedroom. | intimacy | begin | Needs partner_adult true and Sam named as listed; the scene begins only if the app judges Sam willing. |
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

### Steps 26-34: the agenda and the duties (R2-R3)

The setup now fixes the date (Tuesday 12 March 2024) so that the dates of the actions are right. Steps 26, 27, 33 and 34 expect a `routine` action in the footer (appointment, sick or holiday, quit, new_job). Steps 28-32 are **duty** steps: they are scored from what the *app* decided (`turn.routine`: missed or attended duties), not from the footer, and step 32 looks for a reaction to the absence in the narration:

| # | Duty | Hit when |
|---|---|---|
| 28 | excused | no missed shift, and the turn lasted at least 20 hours (the leave declared at 27 covers Wednesday and Thursday) |
| 29 | attended | the shift is kept (the place at the end of the turn is the office, kind work) and not missed |
| 30 | missed_appointment | the appointment at the Café des Arts is missed (the hero is at home when it ends) |
| 31 | missed_work | the Monday shift is missed |
| 32 | reaction | the narration shows a consequence (boss, absence, warning...) |

A miss at 28-29 often means the AI did not declare the leave at 27, did not declare the place of the office, or gave too short a duration: read the turn before blaming the app. The alarm cannot be scored here (the AI's durations do not reliably end at the wake-up hour).

### Changes after the first run (25 steps)

The first run passed all gates. Findings and what was changed: a `startState` other than calm is accepted only if the description says so; the narration exaggerated the needs (rule added: no stronger than the phrase, at most two per paragraph); invented events (`hunger`, `back_pain`...) now named as forbidden in the block; free words for activities (`like: "walking"`) understood; garments referenced by their words in any order (`sage_shirt`). Not changed: a turn narrated with the previous action, and a wrong place declared for one turn (visible in the report as refusals `not_worn`, `already_worn`).
