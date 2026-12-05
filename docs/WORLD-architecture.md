# A living world run by the app — architecture and roadmap

> **Parked** (see `docs/CHARTER.md`): to be re-read against the charter before any use.

Status: **design, nothing implemented**. This document replaces the ordering of `docs/DESIGN-skills.md` (K), which becomes one domain of §7. No code is touched until the domain documents of the first slice (§9) are written and read.

## 1. Vision

Most of the world runs **inside the app**: the hero, the people, the places, the money, the calendar, chance. The **AI does a small part around the hero**: it turns the player's free text into intentions, plays the social exchanges, describes. The **Story Bible** keeps what is not applicative: story facts, prose, memories, atmosphere. The app is the authority on every number and every fact it models.

Principles:
1. **The app decides, the AI narrates.** The AI proposes (an intention, a fact to record); the app validates, rolls (seeded `Rng`), applies, and gives the result back as a fact. The player's text is never altered.
2. **Everything is generated on demand and deterministic.** `(world seed, path)` always gives the same place, person or company. Only what the player touched is stored (a delta). Undo, regenerate and import/export replay identically.
3. **Level of detail.** The hero is fully simulated; close people moderately; the rest is coarse and generated when needed.
4. **Show, do not read out.** Numbers hidden, words shown; debug view for numbers. Panels are read-only: actions come from the prompt and the AI.
5. **Relevance budget.** The prompt carries only what matters *here and now* (a few lines per domain, only for what is present, open or recent).
6. **Safety rules stay in the foundation.** Adult-only gates and willingness for intimate content are unchanged and cannot be overridden by any score (dominance, affection, respect…).
7. **Old games stay importable.** Every state is versioned with a migration.

## 2. Owner decisions so far

| # | Decision |
|---|---|
| 1 | **Scale: unlimited, procedural.** A new town is generated on arrival (shops, venues). A village has a few, limited shops. |
| 2 | **Era free in the design**, but the first versions generate and play **the present day only**. Tables are structured by era so that other eras can be added. |
| 3 | **People are permanent.** A generated person who has appeared exists for good (same name, job, schedule, relations). |
| 4 | **Start with the complete hero**, keeping the Story Bible for everything not applicative. |
| 5 | **Creation menu** at the start: the player makes the choices, and everything the app knows about the hero is shown in it. |
| 6 | K (skills, injuries, missions, studies…) is **one domain of the new plan**, designed after the foundation and the hero. |

## 3. Layers

```
Player text ─▶ AI (intent + dialogue + description) ─▶ footer (typed proposals)
                                                         │
                                  App validates ◀────────┘
                                                │
        ┌───────────────┬──────────────┬────────┴────────┬────────────┐
        Hero            People         Places & markets  Calendar     Chance
        (sheet, body,   (sheet-lite,   (generated,        (schedules,  (seeded Rng,
        clothes, skills) relations)     prices, housing)   events)      checks)
                                                │
        Facts & refusals ─▶ prompt block (only what is relevant) ─▶ AI
        Bible: story prose, memories, anything not modelled
```

- The **footer vocabulary stays closed and typed** (as today for clothing, money, marks, npcs, routine). New domains add entries only when they truly need AI input; many will be driven by the app alone (generation, schedules, prices).
- **Intent** is the AI's most important job: "I go to the pub and challenge the bouncer" → place move, a check proposal, a person. The app turns it into facts.

## 4. Shared building blocks

Every domain reuses the same few primitives (today each module has its own variant):

- **Entity**: `{ id, kind (hero, person, company, place, object), seed, … }`. Generated from `(worldSeed, path)`; a stored *delta* overrides.
- **Trait**: a named quality with a level in words and a number hidden (temperament, taste, habit, skill). A trait has tags and effects (modifiers on needs, checks, reactions).
- **Identity** (archetype): a named bundle of traits, practices, habits and style (punk, professional, athlete, student, parent…). A person has one or two main identities and a few minor ones; identities drive clothing style, taste, routine, compatibility.
- **Relationship**: directed link between two entities with **independent dimensions**: affection, trust, respect, fear, attraction (adult pairs only, gated), dominance (who defers), rivalry, familiarity, plus the **role** (family, partner, friend, colleague, boss…) and a short history. Same structure for hero↔person and person↔person.
- **Schedule**: weekly pattern + dated items, owned by a person, a company or a place (opening hours). Already exists for the hero (`routine`); generalised.
- **Place**: a node of the world tree with a kind, a character (§5) and contents (shops, homes, rooms).
- **Market**: prices, rents, stock, by place wealth and era factor (extends `money` and `shop`).
- **Event**: a timed happening with a cause, effects and a fact to tell the AI (extends body events, missions, random events).
- **Fact / refusal**: the typed text the app gives the AI (extends what exists).

## 5. Procedural world

A **seed tree**: `world → region → settlement → district → place → people`. Each level has rules; each generation is deterministic from its path.

- **Settlements** have a size class (hamlet, village, town, city, metropolis) which fixes the **catalogue of venues**: a hamlet has a bus stop and maybe a café; a village a baker, a café, a small shop, a school; a town adds a supermarket, doctor, bank, pub; a city adds a hospital, university, malls, offices.
- **Coherence by constraints**: a venue needs its conditions (a supermarket needs a minimum population and a road; a harbour needs water; no mall in a forest). Rules in data tables, checked by tests.
- **Social character** of a settlement or district: wealth, culture/subcultures, safety, density, atmosphere; it shapes venue styles (a squat bar vs a wine bar), people (jobs, identities, clothing), housing and prices.
- **Housing**: types, rents or prices by district; the hero's home is a place with rooms and storage (already used for the wardrobe).
- **Possessions**: only valuable or meaningful objects are tracked (computer, phone, car, instrument, jewellery, tools, heirlooms), not everyday clutter. Vehicles are possessions with cost, running costs and range.
- **Companies and institutions** (company, shop, school, university, hospital, police station) are entities with a headcount **generated as people on demand** (a company of 40 has 40 permanent people, created when first needed), departments, schedules (meetings, classes, interventions) and a workplace in the tree.
- **Travel** between places costs time and money (distance classes), generating the destination when first reached.
- **Era**: tables keyed by era (venues, jobs, prices, technology). V1 content = present day.

## 6. People

- **Permanent** once generated. Stored as `seed + delta`; everything not touched is regenerated identically.
- **Sheet-lite** per person: identity and traits (temperament, tastes, a few skills), appearance (the same generator as the hero, lighter), job and workplace, schedule, home, a style/outfit by context.
- **Relationships**: §4. Updated by the app from shared time, events and AI-reported social acts (compliment, conflict, favour, humiliation, kindness…), with inertia. Between people (NPC↔NPC) relations are generated at creation (family, colleagues, friends) and evolve only when relevant or by a rare coarse tick; they matter for gossip, jealousy, alliances, introductions.
- **Presence**: where a person is now comes from their schedule, so the app can say "Sam is at work" or "Léa is free at 19:00".
- **LOD**: *foreground* (present or recently met): full sheet and relation dimensions; *background* (known but absent): schedule and coarse state; *latent* (not generated): nothing stored.

## 7. Domain map and dependencies

| Id | Domain | Status today | Depends on |
|---|---|---|---|
| **F** | Foundations: seed tree, entities, traits, identities, relationships, schedules, markets, events, state/versioning | partly (Rng, state, money, npc) | — |
| **H** | **Hero**: identity, global appearance, character traits, identity archetypes, tastes, skills, creation menu, hero info interface | partial (profile, appearance, body) | F |
| **CL** | Clothing v2: layers, coverage, lengths, necklines, transparency, outline, sizes, style identities | big base exists (`clothing*.js`, `appearance`) | H (identity, body), F |
| **BD** | Needs and body (as now), injuries, training, fitness | exists (`body*.js`); injuries new | H |
| **W** | World: settlements, districts, venues, housing, vehicles, possessions | coarse (`place`, `shop`) | F |
| **B** | Budgets, prices, rents, banking | exists (`money*.js`, `routine`) | W, H |
| **P** | People: sheet-lite, schedules, outfits, temperaments | exists in small (`npc*.js`) | F, H, W |
| **R** | Relationships (advanced, NPC↔NPC) | exists in small | P |
| **O** | Organisations: companies, universities, headcount, schedules | none | W, P |
| **K** | Skills checks, fights, training, studies, missions, evaluation | designed (`DESIGN-skills.md`) | H, O, R |
| **E** | Random events | none | W, P, R |
| **U** | Interface: hero info, creation menu, panels | partial | all |

The Bible stays throughout for story prose and memories; each domain says which of its facts leave the Bible (the app is the authority) and which stay.

## 8. AI contract

- **App → AI**, per turn: a compact block built from what is relevant (hero state in words, present people with relation words, the place and its character, open missions, injuries, facts and refusals of the last turn). Budget per domain, enforced in tests.
- **AI → app**, footer: closed, typed proposals; unknown ids are ignored; caps per turn; the validation script scores usage (as for C11).
- **Never by the AI**: numbers, prices, dice results, schedules, who exists in the world (it may *name* someone; the app creates the permanent person and returns the sheet).
- **Dialogue**: for people the AI sees the sheet-lite (temperament, mood, relation words, goal) and plays them.

## 9. First slice: the complete hero (H) and the creation menu

### 9.1 Hero sheet (all of it is visible to the player)
- **Identity**: name, age, gender, origin, era, languages; adult flag (gates).
- **Global appearance**: attractiveness in words, height, build (slim → heavy), **fat and muscle by region** (arms, shoulders, chest, abs, hips, thighs, calves; carries weight as legs, belly…), posture, skin, hair, face traits, signs (marks exist). Changes over weeks with food, training and age (fitness link, later).
- **Character traits**: temperament (the body module's temperament sheet is the base), values, habits, fears, tastes (food, music, style, hobbies), **sexual preferences** (adults only, as a descriptive sheet, never a tool to override refusals), skills (domains and specialties from K), quirks.
- **Identities** (archetype bundles): punk, professional, athlete, student, artist, parent, outdoorsman… Each gives traits, tastes, habits and a clothing style; the hero has a main one and minors, and they can shift slowly.
- **Needs**: as now.
- **Money and possessions**: in the hero's sheet view.

### 9.2 Clothing v2 (on the sheet, after the hero model)
- Layers (existing), **coverage per body zone** with lengths (dress, skirt, shorts), necklines, slits, sleeves, sizes and fit (existing), **transparency and outline** (what shows through at each layer given the light and the fabric), **style identities** (punk, pro, sporty…) that make an outfit read as a statement; the identity of the hero and the observer's taste feed the impression (existing appearance module).

### 9.3 Interface for the hero
- A **Hero** panel (new top button) with tabs: *Identity*, *Body* (global appearance, measurable parts in words), *Character* (traits, tastes, identities, skills), *Wearing* (links to clothes), *Possessions*. Read-only; the existing needs and Clothes and Money panels remain.

### 9.4 Creation menu (new game)
A guided flow before the first AI call, **showing everything the app will use**, each step with *choose / random / let the app decide from my text* and a *lock* once set:
1. **Setting**: era (present at first), country and place type (village, town, city) → generated.
2. **Identity**: name, age, gender, origin; adult flag.
3. **Appearance**: attractiveness, height, build, muscle and fat by region, hair, skin; or a preset.
4. **Character**: temperament, tastes, habits, values; identities to pick (main and minors); sexual preferences (adults).
5. **Skills and past**: domains and specialties; education; job (or none, student) and means.
6. **Life**: home, income, possessions, relationships to start with (family, friends), the day it begins (calm start, S1).
7. **Free text**: a brief that the app and AI use for what the menus do not cover; everything stated in menus overrides the AI's inventions.
A **summary page** shows the whole sheet (the same view as the Hero panel) before starting. Everything remains editable in the free-text path (as now), so quick starts stay possible. The Bible receives the prose version.

## 10. Roadmap

0. **W0 — Architecture and cartography** (this document). Read and fix it; decide stack-level questions (§12).
1. **H0 — Hero design document** (`DESIGN-hero.md`): sheet, appearance model by region, traits catalogue, identities catalogue, creation menu steps, panel.
2. **CL0 — Clothing v2 design document**: layers, coverage, transparency/outline, sizes, identities.
3. **F0 — Foundations design document**: entity/trait/identity/relationship/schedule/market/event formats, state size and versioning, prompt budget.
4. **Implementation of the first slice**: F (minimum), H, creation menu, Hero panel, CL v2 — each as shippable steps with tests and a validation run.
5. Then W, P, R, B, O, E, K in dependency order, each with a design document first. Order to be decided after the first slice is played.

## 11. Risks

- **Scope**: each domain is as large as the clothing module. Strict order and shippable steps; stop points after H and after W+P.
- **Prompt budget and footer overload**: more domains mean more fields; the AI already over-reports at six. Many domains will be app-driven; caps and validation gates remain mandatory.
- **State size**: delta storage; a size budget per export enforced in tests.
- **Coherence of generation**: constraint tables with tests, plus a review view for generated places.
- **Perchance**: one page, limited storage and calculation time; budget per turn.
- **Migration**: the current modules (body, clothing, money, npc, routine) keep working while the foundation grows; each migrates when its domain is redesigned.

## 12. Questions for the next step

1. **Appearance by region**: how detailed do you want it? (A. 6-8 words per region, B. a few numeric hidden dimensions with words shown — I recommend B.)
2. **Identities**: should the player pick them in the menu, or should the app propose them from the brief? (Recommended: both.)
3. **Sexual preferences**: part of the character sheet as a descriptive trait for adults, used by the app only to colour attraction and the AI's description. Confirm?
4. **Creation menu depth**: mandatory steps, or one screen with presets and an advanced mode? (Recommended: short path by default, advanced mode for everything.)
5. **Country and culture**: generation of names and places by culture from the start (a few cultures), or one default culture first?
