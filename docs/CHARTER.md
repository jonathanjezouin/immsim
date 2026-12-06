# Charter

This page is the reference. Every design and every line of code must serve it; what does not attach to it waits.
The earlier design documents (`WORLD-architecture.md`, `DESIGN-hero.md`, `DESIGN-skills.md`, clothing, money, routine…) are **parked**: they will be re-read against this charter and classified (keep, generalise, set aside).

## 1. Vision

The player embodies **a character of their choice, in a universe of their choice**, and faces **physical, psychological and moral difficulties and dilemmas** that stay **coherent** over time, with deep immersion.

Play is a turn loop: *I write what I do → the AI tells what happens → I write what I do next.*

An AI alone has no constraints and no consequences: anything can be said the next turn and it adapts. **The app brings the constraints, the memory and the consequences.**

**In one sentence: the AI tells the story; the app remembers, frames and checks.** Like a tabletop game master and its rulebook: the app holds the rules, the state, the dice and the time; the AI gives the world its voice and judges the scene within the frame it is given.

## 2. Three levels

Every idea belongs to exactly one level. A new idea is a module or content; it touches the core only for a reason.

1. **The core** (generic, every universe): world state, time, trackers, objects, dice, consequences, context selection, the contract with the AI, safety locks.
2. **Modules** (optional, switched on per universe and per difficulty): realistic human body, clothing and appearance, money, schedules, duels (fights, verbal jousts), magic, and later specific game engines (chess…).
3. **Content** (per game): the universe sheet and its norms, characters, places, quests, an optional scenario. Proposed by the AI, by the player, or both; recorded and enforced by the app.

## 3. The core

### 3.1 World state
Facts about **entities** (characters, places, objects, groups) and their relations. It is the memory: what is true stays true until something changes it. Entities are created when needed and are **permanent** once they exist.

### 3.2 Trackers
Everything the app follows is a tracker built from a **library of generic behaviours**:

| Behaviour | How it works | Examples |
|---|---|---|
| Drifting gauge | moves with time, at a speed set by the current activity | hunger, fatigue, a vampire's thirst |
| Accumulator that fades | rises by events, falls by itself | stress, desire, a guard's suspicion |
| Resource | gained and spent, sometimes regenerating | money, ammunition, mana |
| Staged state | moves through stages by time, care or events | wound (fresh, infected, healing, scar), illness |
| Threat clock | fills toward an event, pushed by time or by acts | a debt due, an investigation closing in, a rival's plot |
| Link | a gauge owned by a pair of entities | affection, respect, fear, trust |
| Due date | a dated item | an appointment, a trial, a festival |

Each tracker declares: its behaviour, unit and **bands in words**, speeds **in words** (slow, normal, fast; the app turns them into calibrated numbers), thresholds and their **effects** (a constraint, an event, a modifier on another tracker), **who may change it** (time only; the AI through a closed event vocabulary within bounds; never the AI), its **relevance rule** and its visibility. Complex things are **compositions** (a wound = staged state + pain gauge + action penalty). The AI never writes logic, only parameters within known frames.

### 3.3 Objects
An object is an entity with **properties from a schema**: tags, values with units, states (worn out, wet, broken), a **place** (worn on a zone and a layer, held, stored in a container) and **modifiers** on rolls or trackers. A coat, a phone and an enchanted sword use the same model; modules enrich the schema (clothing adds coverage, length, transparency…).

### 3.4 Dice and outcomes
- The app rolls **one seeded die** per uncertain action and prepares a short **table of outcomes** for the 3-5 plausible skills, with the character's condition, objects and circumstances ("roll 63: with combat (expert) success; with charisma (weak) failure; with stealth (average) success at a cost").
- **The AI decides the outcome**: it picks the row matching the action, narrates, and reports the skill and the outcome in its footer.
- **The app reads it and checks it** against the table; deviations are logged and measured by validation, not silently corrected. If the AI ignores the dice too often, the frame is tightened later.
- Seeded chance means undo and regenerate replay identically.

### 3.5 Time and turn rhythm
- Trackers follow **story time**, not the number of turns: ten turns of two minutes weigh the same as one turn of twenty minutes.
- The AI gives the **duration** and, for long turns, the **segments of activity** (sleep, travel, work); the app integrates segment by segment.
- **Events reported by the AI are capped per story time** (a cooldown per kind), so micro-turns do not multiply them.
- When a threshold or a due date falls inside a long turn, the app **cuts the turn there** and the story resumes from that moment (a noise at 3 a.m., an appointment).
- Two narration modes follow from the duration: **scene** (minute by minute) and **summary** (hours or days in a few lines); an explicit time skip is a normal action.

### 3.6 Consequences and norms
Consequences are read on **three layers of norms**, declared in the universe sheet:
1. **Universe**: laws, what is a crime and how it is punished, institutions, dominant beliefs, and what a body needs there (food and sleep, or mana, blood, energy).
2. **Groups**: norms by place, class and culture (honour at court, shame in the village, tolerated in the port).
3. **The character**: their own values and limits, which may differ from their society's.

An act has **legal**, **social** (reputation per group) and **intimate** consequences (guilt, stress, morale when the character betrays their values). **Dilemmas** arise where pressures and layers conflict; the app tracks these tensions and brings them forward. The story never forgets.

### 3.7 Context for the AI
Not everything can be sent. The app **scores relevance** — intensity (high band, near threshold), recency, link with the action (named person, place, object), urgency (clock nearly full, due date near) — and fills a fixed **budget of lines**. A base is always present: the character in short, the place, the people present, the dice table. Deterministic and tested; an extra AI "sorting" call stays possible later.

### 3.8 Safety locks
Above every universe and every norm: **no sexual content involving minors**, **no explicit sexual scene without consent**, adult gates for intimate content. A universe may depict societies with other norms (violence, slavery, injustice) as facts of the story; these locks do not move. The AI model's own limits also apply.

## 4. The turn

1. **Context**: the app builds the prompt from the selected state and the dice table.
2. **Player**: writes an action (free text, never altered).
3. **Narration** (AI): tells what happens, decides the outcome within the dice frame, may make things happen; reports the duration, segments, the outcome chosen, and which **categories** of the state are touched.
4. **Updates**: targeted, successive AI calls extract the changes of the touched categories in **closed formats**; the app validates (bounds, vocabularies, locks, the dice check) and applies.
5. **Time**: the app integrates trackers over the duration, advances clocks and agendas, fires thresholds and their consequences, cuts the turn if needed.
6. **Display**: the story, and the state in words at the chosen visibility.

A turn costs two to four AI calls; simple turns use fewer.

## 5. Initialisation

1. The player describes the wanted character and world (free text), and may set choices in a **creation menu** (each field: choose, random, or from my text; locked once set).
2. The AI proposes a **universe sheet** in an imposed format: context, era, the three layers of norms, groups, starting places and characters, active **modules**, and the **trackers** (picked from the library and parameterised), the character's sheet (body, mind, values, skills, objects).
3. The app validates: formats, bounds, coherence, difficulty profile.
4. A **summary page** shows everything; the player corrects; the game starts. Locked fields are never overwritten.

## 6. Characters, quests, scenarios

- **Characters** are entities with light trackers (mood, simple needs), relations (links), **goals and an agenda**. Their plans advance off screen as clocks; when one ripens, the app puts the character's initiative into the context (they call, they come, they act).
- **Quests**: goals, stakes, clocks (what happens if nobody acts), rewards. Generated at start or in play by the AI in the imposed format, or written in advance.
- **Scenarios**: **situations, not scripts**. A scenario provides the universe sheet, characters and their goals, threats and their clocks, key events with trigger conditions. The player stays free; the world reacts.

## 7. Player settings

- **Difficulty profile** (presets *story*, *balanced*, *ruthless*, and an advanced mode): severity of consequences (serious injuries, permanent after-effects, death of the character), detail of needs (none, simple, detailed), weight of chance, undo (free, limited, off), active modules.
- **Undo**: going back a few turns always exists unless the player turns it off.
- **Visibility**: *hidden* (the story only), *in words* (state, threats, relations described), *detailed* (how the action was read, the dice table, the outcome chosen, why). What the AI proposes becomes an app fact once validated, so it can be shown too.

## 8. The AI contract

- **The AI** reads the player's text, narrates, decides outcomes within the dice frame, plays the other characters, proposes new content and changes in closed formats.
- **The app** holds state and time, rolls, selects the context, validates and applies changes, enforces norms' mechanics and safety locks, measures the AI's adherence.
- **Never by the AI**: numbers of trackers, dice results, facts already fixed, logic of trackers, the existence of an entity without the app recording it.
- Every format is **closed and typed**; unknown entries are ignored; caps per turn and per story time; a **validation script** with the real AI measures footers, vocabularies, durations and dice adherence, as the current tooling does.

## 9. What already serves this charter

The turn engine, undo and regenerate, export/import, seeded chance, the typed footer and its tolerant reading, refusals given back as facts, targeted update calls, segments and integration over story time with cut turns, the validation tooling, and the body module as the first **module** (realistic human body). Clothing, money, routine, marks, people and intimacy are candidate **modules** to re-read against the core.

## 10. Next steps

1. Classify the existing code and documents against this charter (keep, generalise, set aside).
2. Design the core in detail: state and entity format, the tracker library, objects, dice table, time and cut turns, norms and consequences, context selection, the AI formats.
3. Build the core as a small playable loop (technical reference: `docs/TECH-SPEC.md`) with one module (the body), measure it with the real AI, then add modules and content one by one.
