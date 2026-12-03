# NPC module

Goal: a small, reliable cast. The app keeps facts and numbers; the AI narrates and reports with a closed vocabulary.

- Person: id, name, role (family, partner, ex, friend, colleague, boss, teacher, neighbour, acquaintance, stranger, child, teen, other), age, presentation, orientation, desire, taste, romantic, bond, warmth, mood, present, firstMs, lastMs. Up to 12 people.
- Footer `npcs`: meet / arrive / leave / event (kindness, help, gift, compliment, shared_time, shared_meal, support, apology, reconciliation, intimacy_shared, argument, insult, betrayal, rejection, flirt, decline) with a size. At most 4 actions per turn; unknown things are ignored.
- Time away lowers bond and warmth (`NPC_DECAY`).
- Willingness: `disposition` gives eager / receptive / hesitant / unwilling from attraction, bond, warmth, mood, role. Hard gates: under 18, child/teen, family, ace, no desire, incompatible orientation, cold.
- Intimacy: the partner must be listed, adult and eager/receptive. A decline event or lost consent ends the scene.
- Prompt: a `# People` block (present / known, not here, rules). Hero appeal comes from the sheet (face, body, bearing).
