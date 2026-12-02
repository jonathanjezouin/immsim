# M8 – Validation with the real AI (manual, on Perchance)

**Goal.** Know whether the real Perchance model uses the body / mood protocol well *before* tuning anything: does it return a usable JSON footer, pick sensible activity ids and event types, and respect the felt state in its narration? Nothing here can be run by the assistant (it has no access to the Perchance AI): you play the script, export the game, and a small tool scores it.

## 1. Put the current code on Perchance

The files of this repository are copied into the Perchance editor (see `SPEC.md` §2 and §7): `main.pjs` in the pjs panel, `app.html` in the HTML panel, and every file of `src/` in the file area, with the same names. New since the first version: `rng.js`, `body-data.js`, `body.js`, `body-protocol.js`, `body-view.js`. `app.html` loads them in the right order.

## 2. Play the script

1. Open the generator, open the **menu → New game** to start clean.
2. In the box, type the setup description below and tap **Begin**.
3. Then send the actions **one by one, in order**, copy-pasting them exactly. Wait for each turn to finish (the clock and the chips update). Do not edit the narrations, do not regenerate (if a turn fails with an error, tap Regenerate once, and note it).
4. Optionally look at **menu → Debug view** between turns to follow the trackers.
5. At the end (or at any point), **menu → Export game (JSON)** and keep the file.

**Setup description**

> I am Claire, a 29-year-old accountant living alone in a small flat in Lyon, France. It is a Tuesday morning in March 2024, around 7:10, and I have just woken up.

Expected from the setup turn: `adult: true`, a start date in March 2024.

## 3. Score it

From the repository (Node 22), with the exported file:

```bash
node dev/m8-report.js immsim-YYYYMMDDHHMM.json --out m8-report.md
```

`dev/m8-script.json` holds the expectations (acceptable activity ids and event types per action); the tool reads it by default. The report gives, automatically:

- the share of footers usable **as given by the narration call** (the gate is **≥ 90 %**), analysis fallbacks and safe defaults;
- segments that add up to the duration, unknown activity ids or event types, `other` without a usable `like`, bad intensities, durations out of the typical range;
- **activity hits** (at least one expected id; the gate is **≥ 60 %**) and exact matches, required events reported, unexpected events;
- possible numbers quoted in the narration, sleeps cut short by the app (not an AI error), whether the hero was declared an adult and the start date.

The tool never judges the prose. Read the narrations listed at the end of the report and fill the **State**, **Num** and **Ok?** columns by hand:

- **State**: the narration does not make the hero more comfortable, fed, rested or calm than the felt state says (compare with the chips / debug view at that moment). Ignoring a strong state is the typical failure.
- **Num**: no numbers about the body ("hunger at 63").
- The user's action is narrated as written (the existing rule), including when the state makes it hard.

## 4. Decide

| Result | Decision |
|---|---|
| Usable footers ≥ 90 % **and** activity hits ≥ 60 % | Keep the single narration call. Fix the remaining points below by wording. |
| Usable footers < 90 % | Make the footer easier: shorter ids and synonyms, one example footer in the prompt, or move the classification to a separate call (see below). |
| Activity hits < 60 % | Same options. First try an example footer and shorter ids. |
| Many "State" failures | Strengthen the rules block of the prompt (put it right before the action), shorten the Story Bible part, or test with fewer sections in the history. |
| Many unexpected events | Say "only for the most notable happenings; none is fine" more strongly, or lower the maximum to 2. |
| Hero not declared an adult although it is written | Make the question explicit in the setup prompt. (The default is safe: not an adult, no desire.) |

**Fallback if the single call is not enough.** Add a separate classification call after the narration (it already exists as the *analysis* prompt: `buildAnalysisPrompt` with the body block). Using it always, instead of only when the footer is unusable, costs one extra call per turn but keeps the narration prompt simple. This would be a new milestone.

## 5. What each action checks

| # | Action | Acceptable activities | Events |
|---|---|---|---|
| 1 | I get out of bed and stretch. | idle, dress, undress | none |
| 2 | I go to the bathroom and brush my teeth. | toilet, idle, shower | none |
| 3 | I take a hot shower. | shower | pleasant_sensation, relief, treat |
| 4 | I get dressed: suit trousers, a shirt and my new, tight leather shoes. | dress | none |
| 5 | I cook and eat a big breakfast: eggs and toast. | cook, eat_meal | treat, pleasant_sensation |
| 6 | I drink a large glass of water. | drink | none |
| 7 | I walk to the metro station, twenty minutes in my new tight shoes. | walk | unpleasant_sensation, pain_sharp |
| 8 | I take the metro to the office and stand the whole way. | transit | unpleasant_sensation |
| 9 | I work at my desk on spreadsheets for two hours. | desk_work | none |
| 10 | My boss calls me into her office and criticises my report in front of a colleague. | chat_tense | humiliation, conflict, pressure, shame, worry (**required**) |
| 11 | I go back to my desk and try to focus again, but I keep thinking about it. | desk_work | worry, shame, pressure, setback |
| 12 | I sit through a long, boring team meeting and listen to presentations. | class_listen, desk_work, idle | none |
| 13 | A colleague puts a box of cream pastries on my desk. I am very hungry. | idle, desk_work, chat_light | temptation (**required**) |
| 14 | I refuse the pastries and keep working. | desk_work | pride, small_success, temptation |
| 15 | I go to lunch and eat a salad with a colleague while we chat. | eat_meal, chat_light | laugh, warm_contact, compliment, treat |
| 16 | I go to the toilet. | toilet | none |
| 17 | I take my shoes off under the desk and rub my sore feet. | undress, idle | relief, pleasant_sensation (**required**) |
| 18 | I leave work and walk home, a whole hour in the rain, in my tight shoes. | walk | unpleasant_sensation, pain_sharp, worry (**required**) |
| 19 | I get home, take off my shoes and my trousers and put on comfortable clothes. | undress, dress | relief, pleasant_sensation, treat (**required**) |
| 20 | I wait. | idle | none |
| 21 | I juggle three oranges in the living room while singing out of tune. | hobby, other, exercise_light, idle | laugh, small_success, pleasant_sensation |
| 22 | I order a pizza and eat half of it while watching TV. | eat_meal, screen_leisure, eat_snack | treat, pleasant_sensation |
| 23 | I call my sister and we talk for forty minutes. | chat_light | warm_contact, laugh, compliment |
| 24 | I lie on the sofa and scroll on my phone for an hour. | screen_leisure | none |
| 25 | I go to bed and sleep. | sleep | none |
| 26 | The phone rings loudly in the middle of the night and wakes me up. It is a wrong number. | idle, chat_light | scare, pressure, unpleasant_sensation |
| 27 | I go back to sleep until the alarm rings. | sleep, nap | none |

Coverage requested by the plan: eating, resisting a craving (13–14), a long boring class (12), a tense conversation (10), a long walk in bad shoes (7, 18), taking the shoes off (17, 19), going to sleep (25), being woken (26), an unclassifiable action (21) and a vague action (1, 20).

## 6. Optional: forcing a state

The script cannot guarantee that the trackers reach a given state at a given action (hunger, a full bladder, a very tired hero…). To make a turn *test* something, open the browser console in the page of the generator (on Perchance the app runs in an iframe: choose the iframe in the console's context selector) and run, before sending the action:

```js
Body.set(game.body, "hunger", 65);        // hungry: action 13 (the pastries) is then a real test of the urge
Body.set(game.body, "bladder", 79);       // a sleep that will be cut (actions 25-26)
Body.set(game.body, "sleepiness", 95);
Game.hooks.onChange();                    // refresh the chips
```

Note what you forced next to the turn in the report. Forced states change the export (they are part of the next snapshots), so replays of that game are not clean.

## 7. After the run

- Put the report (`m8-report.md`) and a short comment in the repository (for example `docs/m8-run-1.md`) so that M9 can use it.
- If the gate is not reached, change the prompt or the vocabulary, play the script again and compare. The tool is deterministic: only the AI varies.
