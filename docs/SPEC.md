# Immersive Simulator – Specification

Living document. Status tags: **[DECIDED]** agreed with the owner, **[PROPOSED]** suggested, not yet validated, **[OPEN]** question pending.

## 1. Goal

A first-person, text-based immersive simulator: the user writes what the hero does, the AI narrates the result, and the app keeps a reliable structured world state that feeds the next turn.

Reference implementation (for inspiration only, not to be extended): `archive/perchance-rpg-example/`.

## 2. Platform and constraints

- **[DECIDED]** Runs on Perchance (`ai-text-plugin`). Files written here are later copied into the Perchance editor (pjs panel + HTML panel).
- **[DECIDED]** Everything in the code base is in English (identifiers, comments, prompts, UI, this spec). Conversations with the owner are in French.
- **[DECIDED]** Must be usable on a smartphone (mobile-first interface).
- **[DECIDED]** Dropped from the example: music, backgrounds, text-to-image, themes, auto-backups, comments, share links.
- **[DECIDED]** Kept: JSON import/export of the whole game.
- **[DECIDED]** Fixed options: replies are 1 paragraph, narration is first person. Other options are deferred.

## 3. Turn pipeline

1. **Input** – the user writes the hero's action.
2. **Narration call** (one AI call), given the action plus app data (state context, recent turns, constraints, dice outcome). The reply covers:
   - 2a. the hero's action (kept short, the user just wrote it),
   - 2b. the impact on the environment,
   - 2c. the NPC reactions,
   - 2d. what happens to the hero, if anything.

   After the narration the reply also carries a small machine-readable footer: the real duration in minutes, and the list of tracker categories to update.
3. **State update** – the app applies the duration to the clock, then runs one AI call per tracker category flagged in the footer **[PROPOSED]**. Each call receives only the narration and the current state of its own category, and returns a validated JSON delta.

- **[PROPOSED]** The footer is separated from the narration by a delimiter line; the UI only displays what comes before it.
- **[PROPOSED]** Step 3 calls run in parallel; the app always updates time itself (no AI call needed for it).
- **[PROPOSED]** Every turn stores the state before and after, so regenerate / delete-last restore the exact previous state.

## 4. Tracker modules

Story Bible text sheets stay for everything not yet migrated. Trackers move out of the Bible into app-managed JS objects one at a time; each migrated tracker is removed from the Bible auto-update.

A module has four roles **[PROPOSED]**:
- `init` – the AI proposes starting values, the app validates them.
- `apply` – the AI proposes a delta after a turn, the app validates and applies it.
- `toPrompt` – the app renders the module state as text for the next narration call.
- `render` – the app displays the state in the UI.

### 4.1 Time module (first module)

- **[DECIDED]** Real (Gregorian) calendar. Precision: weekday, date, hours, minutes.
- **[DECIDED]** No manual edit of the clock by the user.
- **[DECIDED]** Initialisation: the user gives a brief description; the first turn initialises the start date/time from it.
- **[DECIDED]** Each turn reports its real duration, given after the narration.
- **[PROPOSED]** Stored as a single UTC timestamp in ms; weekday/date/time are derived, never stored. Duration is an integer number of minutes, clamped to a sane range by the app. Invalid or missing start date falls back to a default.
- **[PROPOSED]** The next prompt receives e.g. `Current time: Tuesday 14 March 1995, 08:42`.

## 5. Hero constraints (app can veto actions)

The app may make an action impossible or degraded based on state (e.g. injured leg means the hero cannot run).

- **[PROPOSED]** Active constraints are injected into the narration prompt as hard rules, so the hero *attempts* the action and the narration shows it failing or being adapted. The code cannot parse free-text actions itself, so the AI interprets the action against the rules.
- **[OPEN]** Do we want an optional lightweight pre-check call later to flag impossible actions before narrating?

## 6. Dice

- **[DECIDED]** Dice may exist; they influence the environment and NPC reactions (2b, 2c), not the hero's stated intent (2a).
- **[PROPOSED]** The app rolls each turn and passes an outcome tier (critical failure / failure / mixed / success / critical success) with the instruction to apply it only if the outcome is genuinely uncertain.
- **[PROPOSED]** Hero state can modify the roll (e.g. injury penalty).
- **[OPEN]** Is the roll visible to the user or hidden?
- **[OPEN]** On regenerate, keep the same roll (avoids re-roll abuse) or roll again?

## 7. Narration prompt (to design)

Inherited ideas worth keeping from the example prompt: do not railroad the player; the world and NPCs have their own motivations; no repetition of earlier phrasing; end at a point where the player must decide; never act on behalf of the player; grounded consequences without contrived coincidences. Needs adapting to first person and to the 1-paragraph limit.

## 8. Import / export

- **[DECIDED]** One JSON file containing the whole game: settings, trackers, Bible sheets, turn history.
- **[PROPOSED]** Include a schema version number.

## 9. Decision log

- Archived the Perchance example under `archive/perchance-rpg-example/`.
- Hybrid approach: keep the Story Bible, migrate trackers to JS objects progressively.
- Time is the first migrated tracker.
