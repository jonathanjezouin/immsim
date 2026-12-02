# Tuning log – body and mood v1 (M9)

How the numbers were checked: `node dev/simulate-day.js <office|student|lazy|fasting|nightshift> [--levels craving=obsessive] [--variance] [--every]` plays a diary through the model and prints every tracker after each step (a hero with neutral multipliers, appetites at `normal` unless told otherwise). `test/body-day.test.js` turns what a day should feel like into assertions. **Everything here was tuned on simulated days only.**

## What an ordinary day should feel like (the target)

- Hungry (not starving) about 5 hours after a meal; never desperate when the hero eats three times a day.
- Tired in the evening ("struggling to stay awake" at most) but not collapsing; an afternoon dip that is a dip.
- A night of 7 to 9 hours, waking in the morning, with the body and mind rested.
- Thirst and bladder manageable with a few drinks and toilet visits; never "desperate".
- Mood close to neutral on an ordinary day, clearly negative only when needs go unmet (a fasting day).
- Willpower used up slowly by a working day; an ordinary person has no noticeable urge to eat, a marked one sometimes, an obsessive one often.

## Changes and why

| Change | Before → after | Evidence |
|---|---|---|
| Sleep recovery | −12 → −8 /h (nap −8 → −10) | At −12 /h a hero who was tired at 70 was "rested" after 5 h and woke at 4 am. At −8 /h a night is 7.5–8.5 h. |
| Waking rule | "rested" used the stored sleepiness → uses the **felt** sleepiness (circadian part included) | With the stored value a lazy day's night was cut at 4h45. With the felt value the body clock keeps a night sleeper asleep until about 6–7 am; a day sleeper still wakes as soon as the recovery is done. |
| Eating quenches thirst | none → thirst −30 % of the hunger relief | Meals come with drinks: without it thirst hit 100 by the evening of an ordinary day. |
| Thirst while asleep | +3 → +2 /h | A hero going to bed at 70 woke "parched" (98). |
| Tiredness of desk work, classes, study | desk 6 → 5.5; class 7 → 6; study 7 → 6 /h | A student day left the hero at 88 ("about to collapse") at 22:00; an office day is now ≈ 70 at 22:00. |
| Boredom of classes and study | class 14 → 11; study 8 → 7 /h | A day of classes reached 100 by the afternoon. |
| Hunger plateau | build-up halves linearly from 60 to 100 (`slowAbove`) | A fasting day reached the maximum after 8 hours; it now takes about 12. |
| Desire build-up | 3.5 → 1.5 /h (normal level) | A normal level of desire reached "thoughts drifting toward desire" within one working day, with no outlet. |
| New event `indulgence` | did not exist | **Gap found by the simulation:** nothing could relieve the desire or the vice (only `giveIn`, which the AI cannot call). `indulgence` (intensity 1–3, `appetite`) relieves 40 / 70 / 90 % of the urge, gives a pleasure, and a guilt-prone hero regrets it a little. |

## Left as it was (checked and judged fine)

Hunger +8 /h (hungry at about 5 h), thirst +10 /h, bladder +7 /h (with drinks, 4 visits a day), base sleepiness +4.5 /h, craving dynamics (normal ≈ no urge, marked ≈ 25, obsessive ≈ 46 at supper), contact and solitude, mood pressure of needs (0.4 per point above 50, capped at 50).

## Removed after review

A first version of this pass gave `undress` an `ease` effect (removing 40 % of the accumulated discomfort, to model the relief of taking tight shoes off). It was **removed**: `undress` does not know which garment is taken off, so it was a stand-in. The relief belongs to the clothing module (each garment carries its own share of discomfort; removing it removes exactly that share, with the pleasure that goes with it). See `DESIGN-clothing.md`.

## Known limits and ideas for later

- Mood is only needs and events; its slow baseline (morale over days) does not exist yet. A multi-day simulation (3–4 days in a row) has not been run: desire and vice build up with no outlet other than `indulgence`, so a week without one will read as strong urges. That may be right, or too strong: to watch in play.
- The activity profiles are averages: heavy and light versions of the same activity (a brisk walk, a slow one) are not distinguished.
- Variance is ±15 % per segment and the heroes are ±20 % apart; the 200-hero test only checks that nothing absurd happens (hunger before lunch 20–62, nights of 6–9.3 h, mood ≥ −40).
- To redo with the real AI: the activity ids actually chosen and their durations change the picture (a model that reports 8 h of "idle" for a workday would not show these trajectories). Re-run the days after M8 and compare with what the AI really reports.
