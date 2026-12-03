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

  // Clothing (C5): the garments shown in the prompt, with their ids, and the actions the player's words imply.
  function garments(prompt) {
    const out = [];
    for (const line of prompt.split("\n")) {
      const worn = line.startsWith("Wearing:");
      if (!worn && !line.startsWith("In the ")) continue;
      const re = /\[(i\d+)\] ([^;\n]+)/g;
      let m;
      while ((m = re.exec(line))) out.push({ id: m[1], label: m[2].replace(/\.$/, ""), worn });
    }
    return out;
  }
  function clothingActions(action, prompt) {
    const list = garments(prompt);
    const actions = [];
    const find = (word, worn) => list.find((g) => g.worn === worn && new RegExp(word, "i").test(g.label));
    const off = /(?:take off|remove) (?:my |the )?([a-z\-]+)/i.exec(action);
    if (off) { const g = find(off[1], true); if (g) actions.push({ action: "remove", item: g.id }); }
    const on = /put on (?:my |the )?([a-z\-]+)/i.exec(action);
    if (on) { const g = find(on[1], false); if (g) actions.push({ action: "wear", item: g.id }); }
    if (/(do|start|put on) the (laundry|washing)/i.test(action)) actions.push({ action: "care", task: "wash", which: "basket" });
    const iron = /iron (?:my |the )?([a-z\-]+)/i.exec(action);
    if (iron) { const g = list.find((x) => !x.worn && new RegExp(iron[1], "i").test(x.label)); if (g) actions.push({ action: "care", task: "iron", item: g.id }); }
    if (/undress|get undressed/i.test(action)) actions.push({ action: "undress", which: "clothes" });
    if (/roll up my sleeves/i.test(action)) { const g = list.find((x) => x.worn && /\b(shirt|blouse|jumper)\b/i.test(x.label)); if (g) actions.push({ action: "adjust", item: g.id, key: "sleeves", value: "rolled" }); }
    return actions;
  }

  // Money (P2): purchases implied by the player's words.
  function moneyActions(action) {
    const out = [];
    if (/coffee/i.test(action) && /buy|order|get/i.test(action)) out.push({ type: "spend", kind: "coffee", size: "medium", what: "a coffee" });
    if (/sandwich/i.test(action) && /buy/i.test(action)) out.push({ type: "spend", kind: "snack", size: "medium", what: "a sandwich" });
    return out;
  }

  // Marks (C9): a tattoo or a piercing asked for in a studio.
  function marksActions(action) {
    if (/get (a|my) tattoo/i.test(action)) return [{ action: "tattoo", spot: "forearms", side: "left", size: "small", motif: "anchor" }];
    if (/pierce my ears|get my ears pierced/i.test(action)) return [{ action: "piercing", spot: "ears", side: "both" }];
    return [];
  }

  function narration(prompt) {
    const isInit = /very first turn/.test(prompt);
    if (isInit) {
      const text =
        "I wake up with a start, my neck stiff against the cold window of a parked car. Rain drums on the roof and the harbour lights smear across the glass. " +
        "Somewhere nearby a foghorn sounds twice, and a man in a yellow coat glances at me from the pier before looking away.";
      return text + "\n### STATE\n" + JSON.stringify(Object.assign({ startDateTime: "1962-11-09T21:40", durationMinutes: 3, update: ["hero", "characters", "locations", "plot"], adult: true, place: { kind: "street", name: "the harbour front" }, climate: "oceanic", physique: { age: 40, build: "average", presentation: "mixed" }, means: "modest", job: "none", currency: "£" }, bodyFields("", 3)));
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
    return action + " " + reply + "\n### STATE\n" + JSON.stringify(Object.assign({ durationMinutes: minutes, update }, bodyFields(action, minutes), { clothing: clothingActions(action, prompt), money: moneyActions(action), marks: marksActions(action) }));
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
