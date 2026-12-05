# The complete hero (H) — design

> **Parked** (see `docs/CHARTER.md`): to be re-read against the charter before any use.

Status: **design, nothing implemented**. First domain of the slice defined in `docs/WORLD-architecture.md` §9. Clothing v2 (`CL`) and the foundations (`F`) have their own documents; this one says what the hero *is* and how the player creates and reads it.

Decisions applied (owner): appearance by region as **hidden dimensions with words shown**; identities **chosen by the player or proposed from the brief (both)**; sexual preferences as a **descriptive sheet for adults**, never a way around a refusal; creation menu with a **short path by default and an advanced mode**; **one default culture first**, structured so that others can be added.

## 1. What exists and what is new

| Part | Today | In this design |
|---|---|---|
| Identity (name, age, gender, origin) | scattered (`profile`, brief, Bible) | one sheet |
| Looks (`face`, `body`, `skin`, `bearing`, features, fitness) | `appearance.js` | kept as the *face and presence* part; body becomes regional (§3) |
| Build (slim…heavy) and height | `CLOTHING_BUILDS`, physique in the clothing footer | **derived from the body model**, sizes derived from it |
| Temperament (appetites, chronotype, self-control) | `body-data.js` | kept inside the character sheet (§4) |
| Self-view (`selfEsteem`, `vanity`, `modesty`, `bodyShame`, codes of milieux) | `appearance.js` | kept, moved into the sheet |
| Tastes, values, habits, fears | none | new (§4) |
| Sexual preferences | none | new, adults only (§4.5) |
| Identities (archetypes) | none | new (§5) |
| Skills | designed in `DESIGN-skills.md` | referenced (§4.6) |
| Creation | free-text brief only | menu + brief (§7) |
| Interface | needs, Clothes, Money | **Hero** panel (§6) |

Rule: reuse the existing code as the base of each part; the sheet is a view and a generator on top of the modules, not a rewrite of them.

## 2. The hero sheet (state `game.hero`, versioned)

```
hero = {
  version,
  identity:   { name, age, birthYear, gender, presentation, origin, languages, adult, culture },
  body:       { heightCm, weightKg, frame, regions: { <region>: { muscle, fat, shape } }, shapeWords, posture,
                skin: { tone, texture, condition }, hair: { colour, length, style, texture, facial? }, signs },
  looks:      { face, body, skin, bearing, features[], fitness }          // existing sheet, body fed by regions
  character:  { temperament, personality, values, tastes, habits, fears, quirks, selfView },
  intimacy:   { adult-only sheet, §4.5 },
  identities: { main, minors[] },
  skills:     { … }                                                    // K
  means, home, possessions: { … },                                     // owned by money / world, shown here
  locks:      [<field paths fixed by the player in the menu>],
  source:     { menu: [...], brief: "<text>", derived: [...] }          // what came from where
}
```

- All **hidden numbers** live here; the UI shows words. Derived words are computed by pure functions (`Hero.words(hero)`) and tested.
- `locks` list fields the player set: generation and AI extraction never overwrite them.
- Existing games import with a **migration**: `profile`, `sheet`, body temperament and the clothing physique populate the new sheet (missing parts are drawn from the seed).

## 3. Global appearance (body by region)

**Model B**: a few hidden numeric dimensions per region, words derived.

- **Global**: `heightCm`, `weightKg`, `frame` (narrow, medium, broad; shoulders and hips), `posture`. `bodyFat` and `muscleMass` are *computed* from the regions and the weight; BMI is computed (shown as words only).
- **Regions** (about nine): neck and shoulders, arms, chest or bust, back, abdomen, waist and hips, buttocks, thighs, calves. Each has `muscle` 0-100 and `fat` 0-100 and a `shape` word where relevant (broad, narrow, full, flat, toned, soft, defined, wiry).
- **Distribution archetypes** drive the draw: where fat is carried (pear, apple, even, upper, lower) and where muscle shows (upper-heavy, lower-heavy, balanced, wiry); a built athlete has wide shoulders and defined arms; a heavy person may carry weight on the belly or the thighs.
- **Words** per region by bands ("toned arms", "soft belly", "broad shoulders", "strong thighs"), then one **summary line** ("tall, broad-shouldered, athletic, with a soft stomach"), and a derived **build** (slim, average, athletic, stocky, heavy) that feeds the existing clothing sizes and the observer's taste.
- **Beauty** stays the existing looks sheet (face, body, skin, bearing, features) with the observer's taste. Regions now feed the `body` dimension and the observer's liking of builds; no region decides beauty alone.
- **Change over time** (later): training and diet move `muscle` and `fat` slowly; the app updates the regions, the summary line and clothing fit. Foundations first; the fitness link follows K5.
- **Descriptive only for the AI**: the prompt carries the summary line and the notable regions, not numbers.

## 4. Character traits

Closed groups in `src/hero-data.js`; each trait has an id, levels in words, tags, and **hooks** (what it changes). Numbers are hidden.

### 4.1 Temperament (base: body module)
Appetites (craving, desire, tobacco, alcohol, gambling…), chronotype (lark/owl), self-control, resilience (stress and mood recovery), pain tolerance. Already drives needs and urges; the sheet exposes it.

### 4.2 Personality (axes, each -2..+2 hidden, words shown)
Sociable ↔ reserved; calm ↔ anxious; bold ↔ cautious; orderly ↔ spontaneous; warm ↔ cool; assertive ↔ deferential; curious ↔ conventional; optimistic ↔ pessimistic. Hooks: reactions to events (`worry`, `pride`), social checks, how NPCs read the hero, compatibility.

### 4.3 Values and goals
A short set (family, career, freedom, security, status, creativity, pleasure, faith, justice, loyalty); a life goal in words; what the hero refuses (lines they will not cross). Feeds missions (K), decisions, NPC affinity and the AI's characterisation.

### 4.4 Tastes, habits, fears, quirks
- **Tastes**: food and drink, music, style and aesthetics, hobbies, entertainment, the kind of person they like (partner type: a few axes that tune the observer's taste in the looks module).
- **Habits** (a daily or weekly pattern, e.g. morning run, cigarette after lunch, doomscrolling at night): they plug into routine and body.
- **Fears and sore points**; **quirks** (a few memorable ones, free-text allowed, tagged for the prompt).

### 4.5 Intimacy sheet (adults only)
- Present only when `identity.adult`; for a non-adult hero the section does not exist and no intimate content is produced (existing three locks unchanged).
- **Descriptive**: orientation, kinds of attraction, what the hero finds attractive (taste axes), interests, **limits** (what the hero refuses). Words, coarse categories, no explicit detail in the sheet.
- **Use**: colours attraction in the observer model, the hero's own reactions and the AI's description. **Never** overrides a refusal, a limit, willingness or the adult gate; limits are applied as refusals by the app.
- Editable only by the player.

### 4.6 Skills
Domains and specialties from `DESIGN-skills.md` (combat, athletics, charisma, intellect, craft, stealth, care, creative); the starting levels come from the sheet's identity, job and the brief. The Hero panel shows them.

### 4.7 Self-view
Existing `selfEsteem`, `vanity`, `modesty`, `bodyShame` per zone, and the codes of milieux (with identities, §5: an identity knows its own codes).

## 5. Identities (archetypes)

An identity is a **named bundle** the app applies on top of the sheet.

```
identity = {
  id, label, group,
  traits:     { personality: {...bias}, values: [...], tastes: {...}, habits: [...], fears?: [...] },
  look:       { style tags (register, fabrics, colours, silhouettes), grooming, markers (tattoos, piercings, hair) },
  milieu:     codes known, places frequented, typical jobs and means,
  skills:     bias toward domains/specialties,
  social:     compatibility with other identities (attraction, friction), how others read it,
  clothing:   preferred garment types and colours, avoided ones, "statement" strength 0-3
}
```

- **First catalogue** (about 20, extensible): punk, goth, professional, executive, creative/artist, athlete, gym-goer, student, academic, parent, homebody, outdoorsperson, tradesperson, hospitality, party-goer, activist, minimalist, preppy, bohemian, streetwear, uniformed (military, police), devout. Several can combine (a main one and up to two minors).
- **Effects**: bias the draw of the sheet (never overwrite locked fields), shape the starting wardrobe and marks, set habits and tastes, bias the people the hero knows, change the observer's reading (a punk in a bank reads differently than in a squat; the `outfit × context` model already exists), unlock the codes of its milieu.
- **Strength by degree**: an identity can be marked or light; the clothing system uses it as the weight of "statement".
- **Can shift slowly** (later, with the habits mechanism): a new circle of friends or a job moves the minors.

## 6. The Hero panel (interface)

A new world button **🧍 Hero** in the top row, before Clothes. Read-only, as the other panels. Tabs:
1. **Identity**: name, age, origin, gender, identities (main and minors) and a one-line summary.
2. **Body**: the summary line, global words, the regions in words (grouped), looks in words (face, body, skin, presence) and distinctive features, signs.
3. **Character**: temperament, personality axes (as sliders in words, not editable), values and goal, tastes, habits, fears and quirks; the intimacy section only for adults and only when the player opens it (hidden by default behind a fold).
4. **Skills**: domains and specialties with word levels (K).
5. **Possessions and means**: money summary, home, objects of value, vehicle; links to Money and Clothes.

The glance on the button is the identity (e.g. "punk, 24"). Tap on a trait opens a read-only card (what it means, what it changes). A **"why"** line explains the main derived words (e.g. "athletic because muscle is high and fat low").

## 7. Creation menu (new game)

A step flow before the first AI call. Each field has **Choose / Random / From my text** and a **lock** icon once set. A **short path** (default) asks the few essential choices and fills the rest; **Advanced** shows every field.

1. **Setting**: era (present day for now), country (one default culture first), kind of place (village, town, city), the day it begins (calm start, S1).
2. **Identity**: name, age, gender, origin; adult flag (required to unlock the intimacy sheet and scenes).
3. **Appearance**: preset (slim, average, athletic, stocky, heavy) or per-region sliders in words (advanced); height, hair, skin; beauty in words (striking, attractive, ordinary, plain…); distinctive features.
4. **Character**: temperament preset, personality axes, values, tastes, habits; **identities** (pick main and minors, or "propose from my text"); intimacy sheet (adults only, optional, collapsed).
5. **Skills and past**: domains and specialties; education; job (or none, student) and means; housing and starting money.
6. **People**: starting relationships (family, a friend, a colleague) — optional; the app creates permanent people from their sheets.
7. **Free text**: the brief. The AI reads it and **proposes** values for the fields the menu left on "From my text" (never over a locked field), shown on the summary page for approval.
8. **Summary page**: the whole sheet as the Hero panel will show it, with `Change` links; **Start**. A "reroll this part" action per section (seeded: the same seed gives the same draw; changing the seed gives another).

The result is stored in `hero.source`, written as prose into the Bible, and handed to the existing first footer (so the old free-text path still works and fills the same sheet from the AI's reading).

## 8. How the AI and the app share the work

- **At creation**: the app draws everything the player did not fix; the AI reads the brief and returns a typed proposal (`heroInit`: identity, appearance words, traits, identities, job) validated against the closed vocabularies; unknown or locked entries are dropped; the player sees and may correct before starting.
- **In play**: the prompt receives a **short hero block** (name and age, summary line, identities, two or three personality words, the habit due now, relevant sore points), not the whole sheet; the intimacy sheet appears only in an active scene and only its relevant lines.
- **The AI proposes changes** through a small footer field (e.g. a new scar is a mark; a habit forming is a proposal) with caps; slow changes are the app's job.
- **Bible**: keeps the prose (the story of the hero, memories); the sheet holds the facts. The two are written from the same source at creation.

## 9. State, size, migration, tests

- `game.hero` in every snapshot and export (**version 7**, importable 1-7); migration from `profile`, `sheet`, body temperament and the clothing physique.
- Size: about 200 small fields; fine.
- **Tests**: determinism by seed; generators respect locks; words from numbers (bands); identities apply without overwriting locks; adult gate removes the intimacy sheet; export/import and undo restore it; the old free-text path produces a valid sheet.
- **Validation (C11 extension)**: a few steps that start from a brief and check that the proposal is valid, locks are respected and the hero block in the prompt stays within budget.

## 10. Phases of the slice

| Phase | Content |
|---|---|
| **H1** | `hero-data.js` / `hero.js` (pure): sheet, regions, words, derived build and sizes, migration, determinism; no UI |
| **H2** | Traits and identities catalogues (data), application of an identity, locks |
| **H3** | Hero panel (read-only), glance, `why` lines, smoke tests |
| **H4** | Creation menu (short path, advanced, summary, reroll) and the brief proposal (`heroInit`), prompt hero block |
| **H5** | Wire into existing modules: looks (body from regions), clothing (sizes, taste), body (temperament), routine (habits), validation extension |
| then | Clothing v2 (`CL`), foundations (`F`), world, people… per `WORLD-architecture.md` |

H1 and H2 are pure and can start as soon as this document is read. `DESIGN-clothing-v2.md` and `DESIGN-foundations.md` follow.

## 11. Open questions

1. **Region list**: nine regions are proposed; more (face as regions, hands, feet) or fewer?
2. **Personality axes**: eight proposed; add or remove? (More axes mean more rules to write and test.)
3. **Identity catalogue**: the 20 above; any you must have, any to remove? Is "devout" fine, or should faith be a value only?
4. **Intimacy sheet fields**: orientation, kinds of attraction, interests, limits — enough, or do you want more detail? (I recommend keeping it coarse.)
5. **Names and culture**: with one default culture first, which? (e.g. English-language names and a generic Western town for present-day, structured to add others.)
6. **Creation menu entry point**: before the first AI call (recommended), with the old free-text field kept as a "quick start" button?
