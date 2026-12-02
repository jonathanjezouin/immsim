// Game state and the turn pipeline.
//
// A turn = 1. the player writes an action  2. one narration AI call (paragraph + a STATE footer: duration and
// the Bible sections to update)  3. the app applies the effects: it advances the clock, then runs one AI call per
// Bible section flagged in the footer.
//
// Every turn keeps a snapshot of the state from BEFORE it ran (`turn.before`). Regenerating, deleting or
// editing the last turn first restores that snapshot, so effects are never applied twice.

const EXPORT_FORMAT = "immsim";
const EXPORT_VERSION = 1;

const game = {
  phase: "setup", // "setup" until the first turn exists, then "playing"
  description: "", // the player's setup description
  clockMs: null, // in-story time (see clock.js)
  bible: emptyBible(),
  turns: [], // { action, isInit, narration, durationMinutes, updated, before, dirty }
  busy: false,
  status: "", // what the app is doing while busy
  notice: null, // { type: "error" | "warning", text }
};

const Game = (() => {
  const hooks = { onChange: () => {}, onStream: () => {} }; // set by the UI

  function notify() { hooks.onChange(); }
  function lastTurn() { return game.turns[game.turns.length - 1] || null; }

  function snapshot() { return { clockMs: game.clockMs, bible: Object.assign({}, game.bible) }; }
  function restore(snap) { game.clockMs = snap.clockMs; game.bible = Object.assign({}, snap.bible); }

  function setBusy(status) {
    game.busy = !!status;
    game.status = status || "";
    notify();
  }
  function setNotice(type, text) { game.notice = text ? { type, text } : null; }

  function context() {
    return { description: game.description, bible: game.bible, clockMs: game.clockMs };
  }

  // ---- Applying the effects of a turn ----

  // Asks the AI for the duration and the sections to update (used after hand edits, or when the STATE line is unusable).
  async function analyzeTurn(turn) {
    const turns = game.turns.slice(0, game.turns.indexOf(turn));
    try {
      const raw = await AIClient.call({ instruction: buildAnalysisPrompt({ ...context(), turns, turn }) });
      const footer = normalizeFooter(extractJson(raw), turn.isInit);
      if (footer) return footer;
    } catch (e) { /* handled below */ }
    setNotice("warning", `The AI gave no usable duration, so ${Clock.DEFAULT_DURATION_MINUTES} minute was assumed and the world state was not updated.`);
    return { durationMinutes: Clock.DEFAULT_DURATION_MINUTES, update: [], startMs: null };
  }

  async function applyEffects(turn, footer) {
    if (turn.isInit) game.clockMs = footer.startMs == null ? Clock.DEFAULT_START_MS : footer.startMs;
    game.clockMs = Clock.add(game.clockMs, footer.durationMinutes);
    turn.durationMinutes = footer.durationMinutes;
    turn.updated = footer.update.slice();
    notify();
    await updateBible(turn);
  }

  // One AI call per flagged section, in parallel. A failed section is left unchanged.
  async function updateBible(turn) {
    if (!turn.updated.length) return;
    setBusy("Updating: " + turn.updated.join(", ") + "…");
    const results = await Promise.allSettled(
      turn.updated.map(async (id) => {
        const raw = await AIClient.call({
          instruction: buildBibleUpdatePrompt({ sectionId: id, description: game.description, bible: game.bible, turn, isInit: turn.isInit }),
        });
        return [id, cleanBibleText(raw)];
      }),
    );
    const failed = [];
    results.forEach((r, i) => {
      if (r.status === "fulfilled" && r.value[1]) game.bible[r.value[0]] = r.value[1];
      else failed.push(turn.updated[i]);
    });
    if (failed.length) setNotice("warning", "Could not update: " + failed.join(", ") + ".");
  }

  // ---- Turns ----

  // Runs one turn. Returns true on success; on failure the state is rolled back and an error notice is set.
  async function runTurn({ action, isInit }) {
    const before = snapshot();
    const turn = { action, isInit, narration: "", durationMinutes: 0, updated: [], before, dirty: false };
    game.turns.push(turn);
    game.phase = "playing";
    setNotice(null);
    setBusy("Narrating…");
    try {
      const turns = game.turns.slice(0, -1);
      const raw = await AIClient.call({
        instruction: buildNarrationPrompt({ ...context(), turns, action, isInit }),
        onText: (text) => { turn.narration = visibleNarration(text); hooks.onStream(turn.narration); },
        keepPartial: true,
      });
      const parsed = parseNarrationReply(raw);
      turn.narration = parsed.narration;
      if (!turn.narration) throw new Error("The AI returned an empty narration.");
      const footer = normalizeFooter(parsed.footer, isInit) || (await analyzeTurn(turn));
      await applyEffects(turn, footer);
      return true;
    } catch (err) {
      game.turns.pop();
      restore(before);
      if (isInit) game.phase = "setup";
      setNotice("error", "Generation failed: " + (err && err.message ? err.message : String(err)));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function begin(description) {
    description = description.trim();
    if (!description || game.busy) return false;
    game.description = description;
    const ok = await runTurn({ action: description, isInit: true });
    if (!ok) game.description = "";
    notify();
    return ok;
  }

  async function submit(action) {
    action = action.trim();
    if (!action || game.busy) return false;
    if (!(await commitEdits())) return false;
    return runTurn({ action, isInit: false });
  }

  async function regenerateLast() {
    const old = lastTurn();
    if (!old || game.busy) return;
    const afterSnap = snapshot();
    game.turns.pop();
    restore(old.before);
    const ok = await runTurn({ action: old.action, isInit: old.isInit });
    if (!ok) { // keep the previous version
      restore(afterSnap);
      game.turns.push(old);
      game.phase = "playing";
    }
    notify();
  }

  function deleteLast() {
    const old = lastTurn();
    if (!old || game.busy) return;
    game.turns.pop();
    restore(old.before);
    if (old.isInit) { game.phase = "setup"; game.description = ""; }
    setNotice(null);
    notify();
  }

  // ---- Editing and auto-completing the last narration ----

  // Called as soon as the last narration is edited: the effects of the turn are undone until the edit is committed.
  function beginEdit(silent) {
    const turn = lastTurn();
    if (!turn || game.busy || turn.dirty) return;
    turn.dirty = true;
    restore(turn.before);
    if (!silent) notify();
  }

  function onNarrationEdited(text) {
    const turn = lastTurn();
    if (!turn || game.busy) return;
    beginEdit(true); // silent: re-rendering now would replace the text field under the caret
    turn.narration = text;
  }

  // Re-applies the effects of the last turn from its (edited) text. Returns false if it failed.
  async function commitEdits() {
    const turn = lastTurn();
    if (!turn || !turn.dirty) return true;
    turn.narration = turn.narration.trim();
    if (!turn.narration) {
      setNotice("error", "The narration is empty. Write something, or delete the turn.");
      notify();
      return false;
    }
    setNotice(null);
    setBusy("Applying the edited narration…");
    try {
      restore(turn.before);
      await applyEffects(turn, await analyzeTurn(turn));
      turn.dirty = false;
      return true;
    } finally {
      setBusy(null);
    }
  }

  async function commitEditsFromButton() {
    if (game.busy) return;
    await commitEdits();
  }

  // The small arrow after the narration: the AI continues the paragraph, then the effects are recomputed.
  async function autocompleteLast() {
    const turn = lastTurn();
    if (!turn || game.busy) return;
    beginEdit();
    setNotice(null);
    setBusy("Continuing the paragraph…");
    const base = turn.narration.trimEnd();
    try {
      const turns = game.turns.slice(0, -1);
      const raw = await AIClient.call({
        instruction: buildContinuePrompt({ ...context(), turns, turn: { ...turn, narration: base } }),
        startWith: base,
        stopSequences: ["\n\n"],
        onText: (text) => hooks.onStream(base + " " + text.trim()),
        keepPartial: true,
      });
      const addition = raw.trim();
      if (addition) turn.narration = base + " " + addition;
      await commitEdits();
    } catch (err) {
      setNotice("error", "Generation failed: " + (err && err.message ? err.message : String(err)));
    } finally {
      setBusy(null);
    }
  }

  // ---- Manual Bible edits, new game, import / export ----

  function setBibleSection(id, text) {
    if (BIBLE_SECTION_IDS.includes(id)) game.bible[id] = text;
  }

  function newGame() {
    AIClient.stopAll();
    Object.assign(game, {
      phase: "setup", description: "", clockMs: null, bible: emptyBible(), turns: [], busy: false, status: "", notice: null,
    });
    notify();
  }

  function exportJson() {
    return JSON.stringify(
      {
        format: EXPORT_FORMAT,
        version: EXPORT_VERSION,
        description: game.description,
        clockMs: game.clockMs,
        bible: game.bible,
        turns: game.turns.map((t) => ({
          action: t.action, isInit: t.isInit, narration: t.narration, durationMinutes: t.durationMinutes,
          updated: t.updated, before: t.before,
        })),
      },
      null,
      2,
    );
  }

  // Throws an Error with a readable message if the file is not a valid export.
  function importJson(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error("This file is not valid JSON."); }
    if (!data || data.format !== EXPORT_FORMAT) throw new Error("This file is not an Immersive Simulator export.");
    if (data.version !== EXPORT_VERSION) throw new Error("Unsupported export version: " + data.version + ".");
    if (!Array.isArray(data.turns)) throw new Error("The export has no turn list.");
    const clockOk = (v) => v === null || (typeof v === "number" && Number.isFinite(v));
    if (!clockOk(data.clockMs)) throw new Error("The export has an invalid clock.");
    const turns = data.turns.map((t, i) => {
      if (!t || typeof t.narration !== "string" || typeof t.action !== "string") throw new Error("Turn " + (i + 1) + " is invalid.");
      const before = t.before && clockOk(t.before.clockMs) ? { clockMs: t.before.clockMs, bible: sanitizeBible(t.before.bible) } : { clockMs: null, bible: emptyBible() };
      return {
        action: t.action,
        isInit: !!t.isInit,
        narration: t.narration,
        durationMinutes: Clock.normalizeDuration(t.durationMinutes) || 0,
        updated: Array.isArray(t.updated) ? t.updated.filter((id) => BIBLE_SECTION_IDS.includes(id)) : [],
        before,
        dirty: false,
      };
    });
    AIClient.stopAll();
    Object.assign(game, {
      phase: turns.length ? "playing" : "setup",
      description: typeof data.description === "string" ? data.description : "",
      clockMs: data.clockMs,
      bible: sanitizeBible(data.bible),
      turns, busy: false, status: "", notice: null,
    });
    notify();
  }

  function stop() { AIClient.stopAll(); }

  return {
    hooks, begin, submit, regenerateLast, deleteLast, onNarrationEdited, commitEdits: commitEditsFromButton,
    autocompleteLast, setBibleSection, newGame, exportJson, importJson, stop, lastTurn,
  };
})();
