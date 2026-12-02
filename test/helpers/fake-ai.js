// A scripted stand-in for the Perchance ai-text-plugin. It has the same call shape as the plugin
// (`ai({ instruction, startWith, stopSequences, onChunk, onFinish })` returning `{ stop() }`).
//
// Every prompt starts with "TASK: <NAME>" (see src/prompts.js). Replies are routed by that name:
//   routes = { NARRATION: <route>, ANALYSIS: <route>, BIBLE_UPDATE: <route>, CONTINUE_PARAGRAPH: <route> }
// A route is one of:
//   - a string: always this reply
//   - an array of replies: consumed one by one (an empty array is an error)
//   - a function (instruction, callNumber, call) => reply
// A reply is a string, or an Error instance to make the plugin call throw (the call then rejects).
// A missing route throws, so tests fail loudly when the app makes an unexpected call.

"use strict";

function createFakeAI(routes = {}, { chunkSize = 16 } = {}) {
  const calls = []; // { task, instruction, startWith, stopSequences }
  const counters = {};

  function ai(opts) {
    const instruction = opts.instruction;
    const task = (/^TASK: (\w+)/.exec(instruction) || [])[1] || "UNKNOWN";
    const call = { task, instruction, startWith: opts.startWith, stopSequences: opts.stopSequences };
    calls.push(call);
    counters[task] = (counters[task] || 0) + 1;

    const route = routes[task];
    if (route === undefined) throw new Error(`fake-ai: no route for task ${task}`);
    let reply = route;
    if (Array.isArray(route)) {
      if (!route.length) throw new Error(`fake-ai: route for task ${task} is exhausted`);
      reply = route.shift();
    }
    if (typeof reply === "function") reply = reply(instruction, counters[task], call);
    if (reply instanceof Error) throw reply;
    if (typeof reply !== "string") throw new Error(`fake-ai: reply for task ${task} must be a string or an Error`);

    const chunks = reply.match(new RegExp(`[\\s\\S]{1,${chunkSize}}`, "g")) || [];
    let i = 0;
    let stopped = false;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (opts.onFinish) opts.onFinish({});
    };
    const tick = () => {
      if (stopped || finished) return;
      if (i >= chunks.length) return finish();
      if (opts.onChunk) opts.onChunk({ textChunk: chunks[i++], isFromStartWith: false });
      setImmediate(tick);
    };
    setImmediate(tick);
    // stop() does not call onFinish: AIClient has to settle the call by itself.
    return { stop() { stopped = true; } };
  }

  ai.calls = calls;
  ai.callsFor = (task) => calls.filter((c) => c.task === task);
  return ai;
}

// A narration reply: the paragraph, the delimiter line and the JSON footer.
function narrationReply(text, footer) {
  return text + "\n### STATE\n" + (typeof footer === "string" ? footer : JSON.stringify(footer));
}

// A BIBLE_UPDATE route that appends a line naming the section and the narration it saw.
function bibleEchoRoute(instruction) {
  const id = /^SECTION: (\w+)/m.exec(instruction)[1];
  return id.toUpperCase() + ": updated";
}

module.exports = { createFakeAI, narrationReply, bibleEchoRoute };
