// Game state and the turn pipeline.
//
// A turn = 1. the player writes an action  2. one narration AI call (paragraph + a STATE footer: duration and
// the Bible sections to update)  3. the app applies the effects: it advances the clock, then runs one AI call per
// Bible section flagged in the footer.
//
// Every turn keeps a snapshot of the state from BEFORE it ran (`turn.before`): clock, Bible, body/mood state and random
// generator. Regenerating, deleting or editing the last turn first restores that snapshot, so effects are never applied
// twice and the same inputs give the same result.
//
// Body / mood (docs/DESIGN-v1-body-mood.md): the narration reports the activities and events of the turn in its footer;
// the app integrates them into the body state (src/body.js) and the clock advances by the REAL elapsed time (a sleep can
// be cut short).

const EXPORT_FORMAT = "immsim";
const EXPORT_VERSION = 3;
const IMPORTABLE_VERSIONS = [1, 2, 3]; // version 1 has no body state, version 2 has no place

const game = {
  phase: "setup", // "setup" until the first turn exists, then "playing"
  description: "", // the player's setup description
  clockMs: null, // in-story time (see clock.js)
  bible: emptyBible(),
  body: null, // body / mood state (Body), created by the first turn
  place: null, // where the hero is: { kind, name } (Place), declared by the AI every turn
  seed: null, // seed of the random generator of this game
  rng: null, // the generator itself (Rng); its state is part of every snapshot
  bodyInfo: null, // { crossings, interrupted } of the last turn: "since last turn" for the next prompt
  turns: [], // { action, isInit, narration, durationMinutes (real elapsed), updated, before, dirty, report, journal, interrupted, footer, footerSource }
  busy: false,
  status: "", // what the app is doing while busy
  notice: null, // { type: "error" | "warning" | "info", text }
};

const Game = (() => {
  const hooks = { onChange: () => {}, onStream: () => {} }; // set by the UI

  function notify() { hooks.onChange(); }
  function lastTurn() { return game.turns[game.turns.length - 1] || null; }

  const clone = (value) => (value === undefined || value === null ? null : JSON.parse(JSON.stringify(value)));

  function snapshot() {
    return {
      clockMs: game.clockMs,
      bible: Object.assign({}, game.bible),
      body: game.body ? Body.snapshot(game.body) : null,
      rng: game.rng ? game.rng.getState() : null,
      bodyInfo: clone(game.bodyInfo),
      place: clone(game.place),
    };
  }
  function restore(snap) {
    game.clockMs = snap.clockMs;
    game.bible = Object.assign({}, snap.bible);
    game.body = snap.body ? Body.restore(snap.body) : null;
    const rng = snap.rng ? Rng.restore(snap.rng) : null;
    if (rng) game.rng = rng;
    game.bodyInfo = clone(snap.bodyInfo);
    game.place = snap.place ? Place.normalize(snap.place) : null;
  }

  function randomSeed() { return Math.floor(Math.random() * 4294967296); }

  // A game whose body state is missing (a version 1 save, or a snapshot from before the body existed) gets a default
  // one. Its hero is not considered an adult: nothing says otherwise.
  function ensureBody() {
    if (game.body || !Number.isFinite(game.clockMs)) return;
    if (!game.rng) game.rng = Rng.create(game.seed != null ? game.seed : 0);
    game.body = Body.init(game.rng.fork("hero"), { clockMs: game.clockMs, adult: false });
  }

  // What the prompts need to carry the body state and ask for segments and events.
  function bodyPart(isInit) {
    if (!isInit) ensureBody();
    return {
      block: BodyProtocol.block(isInit ? null : game.body, game.bodyInfo || {}) + "\n\n" + Place.block(isInit ? null : game.place),
      jsonFields: BodyProtocol.jsonFields + Place.jsonFields,
      formatLines: BodyProtocol.formatLines.concat(Place.formatLines),
      initJsonFields: BodyProtocol.initJsonFields,
      initFormatLines: BodyProtocol.initFormatLines,
    };
  }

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
      const raw = await AIClient.call({ instruction: buildAnalysisPrompt({ ...context(), turns, turn, body: bodyPart(turn.isInit) }) });
      const json = extractJson(raw);
      const footer = normalizeFooter(json, turn.isInit);
      if (footer) return Object.assign(footer, { raw: json, source: "analysis" });
    } catch (e) { /* handled below */ }
    setNotice("warning", `The AI gave no usable duration, so ${Clock.DEFAULT_DURATION_MINUTES} minute was assumed and the world state was not updated.`);
    return { durationMinutes: Clock.DEFAULT_DURATION_MINUTES, update: [], startMs: null, raw: null, source: "default" };
  }

  // Integrates the activities and events of the turn into the body state and moves the clock by the real elapsed time.
  function applyBody(turn, footer) {
    const report = BodyProtocol.parseReport(footer.raw, footer.durationMinutes) || BodyProtocol.safeReport();
    const result = Body.integrate(game.body, report.segments, game.clockMs, game.rng);
    const events = Body.applyEvents(result.state, report.events, result.clockMs);
    game.body = events.state;
    game.clockMs = result.clockMs;
    game.bodyInfo = { crossings: result.crossings.concat(events.crossings), interrupted: result.interrupted };
    turn.durationMinutes = result.elapsedMinutes; // the real elapsed time: a sleep can be cut short
    turn.interrupted = result.interrupted;
    turn.footer = footer.raw || null; // what the AI actually returned (kept to judge how well it follows the protocol)
    turn.footerSource = footer.source || null; // "narration", "analysis" or "default"
    turn.report = { durationMinutes: report.durationMinutes, segments: report.segments, events: report.events, warnings: report.warnings, fallback: report.fallback };
    turn.journal = { integrate: result.journal, events: events.journal };
    const info = BodyView.turnNotice(game.bodyInfo);
    if (info && !game.notice) setNotice("info", info);
  }

  async function applyEffects(turn, footer) {
    if (turn.isInit) {
      game.clockMs = footer.startMs == null ? Clock.DEFAULT_START_MS : footer.startMs;
      const adult = !!(footer.raw && footer.raw.adult === true); // when the AI does not say so, the hero is not an adult
      game.body = Body.init(game.rng.fork("hero"), { clockMs: game.clockMs, adult });
    } else {
      ensureBody();
    }
    applyBody(turn, footer);
    const place = Place.normalize(footer.raw && footer.raw.place); // an unusable place keeps the previous one
    if (place) game.place = place;
    turn.place = game.place ? clone(game.place) : null;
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
    const turn = { action, isInit, narration: "", durationMinutes: 0, updated: [], before, dirty: false, report: null, journal: null, interrupted: null, footer: null, footerSource: null, place: null };
    game.turns.push(turn);
    game.phase = "playing";
    setNotice(null);
    setBusy("Narrating…");
    try {
      const turns = game.turns.slice(0, -1);
      const raw = await AIClient.call({
        instruction: buildNarrationPrompt({ ...context(), turns, action, isInit, body: bodyPart(isInit) }),
        onText: (text) => { turn.narration = visibleNarration(text); hooks.onStream(turn.narration); },
        keepPartial: true,
      });
      const parsed = parseNarrationReply(raw);
      turn.narration = parsed.narration;
      if (!turn.narration) throw new Error("The AI returned an empty narration.");
      let footer = normalizeFooter(parsed.footer, isInit);
      if (footer) Object.assign(footer, { raw: parsed.footer, source: "narration" });
      else footer = await analyzeTurn(turn);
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
    if (game.seed == null) game.seed = randomSeed();
    game.rng = Rng.create(game.seed); // before the first snapshot, so that regenerating the opening replays the same hero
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
      phase: "setup", description: "", clockMs: null, bible: emptyBible(), body: null, place: null, seed: null, rng: null, bodyInfo: null,
      turns: [], busy: false, status: "", notice: null,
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
        seed: game.seed,
        rng: game.rng ? game.rng.getState() : null,
        body: game.body ? Body.snapshot(game.body) : null,
        place: game.place,
        bodyInfo: game.bodyInfo,
        turns: game.turns.map((t) => ({
          action: t.action, isInit: t.isInit, narration: t.narration, durationMinutes: t.durationMinutes,
          updated: t.updated, before: t.before, report: t.report, journal: t.journal, interrupted: t.interrupted,
          footer: t.footer, footerSource: t.footerSource, place: t.place,
        })),
      },
      null,
      2,
    );
  }

  // The "since last turn" information of an import: only well-formed crossings and a known interruption survive.
  function sanitizeBodyInfo(raw) {
    if (!raw || typeof raw !== "object") return null;
    const crossings = (Array.isArray(raw.crossings) ? raw.crossings : [])
      .filter((c) => c && BODY_TRACKER_IDS.includes(c.id) && Number.isInteger(c.from) && Number.isInteger(c.to))
      .map((c) => ({ id: c.id, from: c.from, to: c.to, up: c.to > c.from, atMs: Number.isFinite(c.atMs) ? c.atMs : 0, segment: Number.isInteger(c.segment) ? c.segment : null }));
    const i = raw.interrupted;
    const interrupted = i && typeof i === "object" && typeof i.reason === "string"
      ? { reason: i.reason, segment: Number.isInteger(i.segment) ? i.segment : 0, atMs: Number.isFinite(i.atMs) ? i.atMs : 0, minutesDone: Number.isFinite(i.minutesDone) ? i.minutesDone : 0, minutesPlanned: Number.isFinite(i.minutesPlanned) ? i.minutesPlanned : 0 }
      : null;
    return { crossings, interrupted };
  }

  // Throws an Error with a readable message if the file is not a valid export. Version 1 files (no body state) are accepted:
  // the body is then created from the clock.
  function importJson(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error("This file is not valid JSON."); }
    if (!data || data.format !== EXPORT_FORMAT) throw new Error("This file is not an Immersive Simulator export.");
    if (!IMPORTABLE_VERSIONS.includes(data.version)) throw new Error("Unsupported export version: " + data.version + ".");
    if (!Array.isArray(data.turns)) throw new Error("The export has no turn list.");
    const clockOk = (v) => v === null || (typeof v === "number" && Number.isFinite(v));
    if (!clockOk(data.clockMs)) throw new Error("The export has an invalid clock.");
    const seed = typeof data.seed === "number" && Number.isFinite(data.seed) ? data.seed : null;
    let rng = null;
    if (data.rng !== undefined && data.rng !== null) {
      rng = Rng.restore(data.rng);
      if (!rng) throw new Error("The export has an invalid random state.");
    }
    let body = null;
    if (data.body !== undefined && data.body !== null) {
      body = Body.sanitize(data.body);
      if (!body) throw new Error("The export has an invalid body state.");
    }
    const turns = data.turns.map((t, i) => {
      if (!t || typeof t.narration !== "string" || typeof t.action !== "string") throw new Error("Turn " + (i + 1) + " is invalid.");
      const b = t.before && typeof t.before === "object" ? t.before : null;
      const before = b && clockOk(b.clockMs) ? { clockMs: b.clockMs, bible: sanitizeBible(b.bible) } : { clockMs: null, bible: emptyBible() };
      before.body = null;
      if (b && b.body !== undefined && b.body !== null) {
        before.body = Body.sanitize(b.body);
        if (!before.body) throw new Error("Turn " + (i + 1) + " has an invalid body state.");
      }
      before.rng = null;
      if (b && b.rng !== undefined && b.rng !== null) {
        if (!Rng.restore(b.rng)) throw new Error("Turn " + (i + 1) + " has an invalid random state.");
        before.rng = { s: b.rng.s };
      }
      before.bodyInfo = sanitizeBodyInfo(b && b.bodyInfo);
      before.place = Place.normalize(b && b.place);
      const object = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
      return {
        action: t.action,
        isInit: !!t.isInit,
        narration: t.narration,
        durationMinutes: Clock.normalizeDuration(t.durationMinutes) || 0,
        updated: Array.isArray(t.updated) ? t.updated.filter((id) => BIBLE_SECTION_IDS.includes(id)) : [],
        before,
        dirty: false,
        report: object(t.report),
        journal: object(t.journal),
        interrupted: object(t.interrupted),
        footer: object(t.footer),
        footerSource: ["narration", "analysis", "default"].includes(t.footerSource) ? t.footerSource : null,
        place: Place.normalize(t.place),
      };
    });
    AIClient.stopAll();
    Object.assign(game, {
      phase: turns.length ? "playing" : "setup",
      description: typeof data.description === "string" ? data.description : "",
      clockMs: data.clockMs,
      bible: sanitizeBible(data.bible),
      body,
      place: Place.normalize(data.place),
      seed,
      rng: rng || (seed !== null ? Rng.create(seed) : null),
      bodyInfo: sanitizeBodyInfo(data.bodyInfo),
      turns, busy: false, status: "", notice: null,
    });
    ensureBody();
    notify();
  }

  // Fixes the seed of the next game (tests and replays). Has no effect once a game is running.
  function setSeed(seed) { if (game.phase === "setup") game.seed = seed; }

  function stop() { AIClient.stopAll(); }

  return {
    hooks, begin, submit, regenerateLast, deleteLast, onNarrationEdited, commitEdits: commitEditsFromButton,
    autocompleteLast, setBibleSection, newGame, exportJson, importJson, setSeed, stop, lastTurn,
  };
})();
