# Charter

This page is the reference. Every design and every line of code must serve it; what does not attach to it waits.
The other design documents (`WORLD-architecture.md`, `DESIGN-hero.md`, `DESIGN-skills.md`, clothing, money, routine…) are **parked**: they will be re-read against this charter and classified (keep, generalise, set aside).

## 1. Vision

The player embodies **a character of their choice, in a universe of their choice**, and faces **physical, psychological and moral difficulties and dilemmas** that stay **coherent** over time, with deep immersion.

The play is a turn loop: *I write what I do → the AI tells what happens → I write what I do next.*

The AI alone has no constraints and no consequences: anything can be said the next turn and it adapts. **The app brings the constraints and the consequences.**

## 2. One sentence

**The AI tells the story; the app remembers and arbitrates.**
Like a game master at a tabletop: the app holds the rules and the memory, the AI gives the world its voice.

## 3. The turn loop

1. The player writes an action (free text, never altered).
2. **Interpretation** (AI): the text becomes one or more typed *intentions* (do what, to whom, with what, how).
3. **Arbitration** (app): is it possible given the state? If not, the obstacle is a fact. If uncertain, the app decides the outcome: success, success at a cost, failure (from capacities, condition, circumstances and seeded chance).
4. **Narration** (AI): it tells the outcome it was given, without changing it, in the tone of the universe.
5. **Consequences** (app): the state changes (condition, possessions, relations, threats, time), and what is pending advances.
6. The player sees the story, and the state in words.

## 4. The core mechanisms (the only ones, generic for every universe)

1. **World state**: facts about entities (characters, places, objects, groups) and their relations. It is the memory: what is true stays true until something changes it.
2. **Resolution**: intention → possible or not → outcome with its degree and cost. One mechanism for every kind of action (a fight, a lie, a climb, a negotiation).
3. **Lasting consequences**: every outcome writes to the state; **pending threats and obligations** (a debt, an infection, an enemy's grudge, a deadline) advance with time and come back.
4. **The character, body and mind**: physical condition (needs, injuries, fatigue) and psychological state (stress, morale), capacities, and **values and limits** (what the character refuses to do and what it costs to cross them).
5. **Tensions and dilemmas**: the app tracks the pressures on the character (scarcity, loyalties, values, dangers) and brings forward the situations where they conflict; a choice always costs something.
6. **Universe content created by the AI, fixed by the app**: the app has no catalogue of a particular world. At creation and when needed, the AI proposes content (a currency, a town, a person, an object) in an imposed format; the app records it as fact and enforces it.

## 5. Who does what

| The app | The AI |
|---|---|
| holds the state and the time | interprets the player's text into intentions |
| decides what is possible and the outcomes (seeded chance) | narrates outcomes, describes, plays the other characters |
| applies consequences, advances threats | proposes new universe content in the imposed format |
| chooses what the AI must know this turn (short, relevant) | never decides an outcome, a number or a fact already fixed |
| enforces safety rules (adult content gates, consent) | |

## 6. Default positions (to confirm by playing)

- **Universe**: any universe is the goal; the first playable target is **contemporary realistic** (the existing code covers it), with every mechanism written generically.
- **Hard consequences**: the story never forgets (injuries, debts, deaths of others, a broken trust). The character can die or lose everything. **Undo stays available** as a player tool; a mode without undo can be added.
- **Visibility**: the rules stay **hidden behind the story** by default; the state is shown in words (condition, threats, relations); a "why" view shows the arbitration for those who want it.

## 7. Out of the core (optional detail modules)

Clothing, money detail, schedules, marks, shops, skills catalogues, identities… are **detail modules**: they plug into the core mechanisms (state, resolution, consequences) and are switched on when the universe and the player want them. None of them is built or extended before the core works.

## 8. What already serves the core

The turn engine, undo and regenerate, export/import, seeded chance, the typed AI footer and its tolerant reading, refusals given back as facts, the validation tooling, and the body (needs) as the first part of the character's condition.

## 9. Next steps

1. Classify the existing code and documents against this charter (keep, generalise, set aside).
2. Design the core: the state format, the intention format, the resolution rule, consequences and threats, the character's mind and values, the AI contract.
3. Build the core as a small playable loop, then measure it with the real AI before adding any detail module.
