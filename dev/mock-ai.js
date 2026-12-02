// LOCAL TESTING ONLY. Not used on Perchance.
// Defines a fake global `ai` (same call shape as the ai-text-plugin) so the app can be tried without the real AI.
// Load it before src/ai.js is used, e.g. in Playwright: page.addInitScript({ path: "dev/mock-ai.js" }).

(function () {
  const CHUNK_SIZE = 14;
  const CHUNK_DELAY_MS = 12;

  function between(text, startMarker, endMarker) {
    const i = text.indexOf(startMarker);
    if (i === -1) return "";
    const from = i + startMarker.length;
    const j = endMarker ? text.indexOf(endMarker, from) : -1;
    return (j === -1 ? text.slice(from) : text.slice(from, j)).trim();
  }

  // Body / mood fields of the footer (M5): what the hero did, split in activities, and a few notable events.
  function bodyFields(action, minutes) {
    let activity = "idle";
    let extra = {};
    if (/walk|run|go |head|cross/i.test(action)) activity = "walk";
    else if (/sleep|nap|lie down/i.test(action)) activity = "sleep";
    else if (/eat|sandwich|bread|food/i.test(action)) { activity = "eat_snack"; extra = { portion: "small" }; }
    else if (/drink|water|coffee/i.test(action)) { activity = "drink"; extra = { amount: "small" }; }
    else if (/talk|ask|chat/i.test(action)) activity = "chat_light";
    const events = [];
    if (/laugh|joke/i.test(action)) events.push({ type: "laugh", intensity: 1 });
    if (/afraid|scare|run away/i.test(action)) events.push({ type: "scare", intensity: 2 });
    return { segments: [Object.assign({ activity, minutes }, extra)], events };
  }

  function narration(prompt) {
    const isInit = /very first turn/.test(prompt);
    if (isInit) {
      const text =
        "I wake up with a start, my neck stiff against the cold window of a parked car. Rain drums on the roof and the harbour lights smear across the glass. " +
        "Somewhere nearby a foghorn sounds twice, and a man in a yellow coat glances at me from the pier before looking away.";
      return text + "\n### STATE\n" + JSON.stringify(Object.assign({ startDateTime: "1962-11-09T21:40", durationMinutes: 3, update: ["hero", "characters", "locations", "plot"], adult: true, place: { kind: "street", name: "the harbour front" } }, bodyFields("", 3)));
    }
    const action = between(prompt, "# Hero's action (final, narrate it as written)\n", "\n\n");
    const replies = [
      "The old wood creaks under my weight and a few heads turn, then turn back. A woman behind the counter wipes a glass without looking up. \"We close in an hour,\" she says flatly.",
      "The air smells of salt and diesel. Further down, the man in the yellow coat quickens his pace, one hand held close to his pocket. My knee aches from the cold.",
      "Nobody answers at first. Then a chair scrapes and a heavy man leans toward me. \"You're not from around here,\" he mutters, and the room goes quiet.",
    ];
    const reply = replies[(action.length + prompt.length) % replies.length];
    const minutes = Math.max(1, Math.round(action.split(/\s+/).length * 3));
    const update = /look|check|carry/i.test(action) ? ["hero"] : ["hero", "characters"];
    return action + " " + reply + "\n### STATE\n" + JSON.stringify(Object.assign({ durationMinutes: minutes, update }, bodyFields(action, minutes)));
  }

  function reply(prompt) {
    if (/^TASK: NARRATION/.test(prompt)) return narration(prompt);
    if (/^TASK: ANALYSIS/.test(prompt)) {
      const wantsStart = /startDateTime/.test(prompt);
      return JSON.stringify(Object.assign(wantsStart ? { startDateTime: "1962-11-09T21:40", adult: true } : {}, { durationMinutes: 12, update: ["hero", "plot"] }, bodyFields("", 12)));
    }
    if (/^TASK: BIBLE_UPDATE/.test(prompt)) {
      const id = between(prompt, "SECTION: ", "\n");
      const existing = between(prompt, "# Existing content of this section\n", "\n\n");
      const lastNarration = between(prompt, "Narration: ", "\n\n").slice(0, 70);
      const line = id.toUpperCase() + " NOTE: " + lastNarration + "…";
      return existing === "(empty)" ? line : existing + "\n" + line;
    }
    if (/^TASK: CONTINUE_PARAGRAPH/.test(prompt)) {
      return " The rain thickens. I notice a thin scar across the back of my hand that I do not remember getting.";
    }
    return "(mock: unknown task)";
  }

  window.ai = function (opts) {
    const text = reply(opts.instruction);
    let stopped = false;
    let done = false;
    function finish() { if (!done) { done = true; if (opts.onFinish) opts.onFinish({}); } }
    let i = 0;
    (function tick() {
      if (stopped || done) return;
      if (i >= text.length) return finish();
      const chunk = text.slice(i, i + CHUNK_SIZE);
      i += CHUNK_SIZE;
      if (opts.onChunk) opts.onChunk({ textChunk: chunk, isFromStartWith: false });
      setTimeout(tick, CHUNK_DELAY_MS);
    })();
    return { stop() { stopped = true; finish(); } };
  };
})();
