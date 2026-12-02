"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/load");
const { createFakeAI } = require("./helpers/fake-ai");

function setup(routes, options) {
  const ai = createFakeAI(routes, options);
  const { AIClient } = loadApp({ ai, files: ["ai.js"] });
  return { ai, AIClient };
}

test("call resolves with the streamed text and reports growing text", async () => {
  const { AIClient } = setup({ T: "hello world, this is a reply" }, { chunkSize: 5 });
  const seen = [];
  const text = await AIClient.call({ instruction: "TASK: T", onText: (t) => seen.push(t) });
  assert.equal(text, "hello world, this is a reply");
  assert.ok(seen.length > 1);
  assert.equal(seen[seen.length - 1], text);
  assert.ok(seen.every((t, i) => i === 0 || t.startsWith(seen[i - 1])));
});

test("call rejects when the plugin throws", async () => {
  const { AIClient } = setup({ T: new Error("boom") });
  await assert.rejects(AIClient.call({ instruction: "TASK: T" }), /boom/);
});

test("call rejects with a clear message when no plugin is available", async () => {
  const { AIClient } = loadApp({ files: ["ai.js"] });
  await assert.rejects(AIClient.call({ instruction: "TASK: T" }), /AI plugin is not available/);
});

test("stop keeps the partial text when keepPartial is set", async () => {
  const { AIClient } = setup({ T: "x".repeat(200) }, { chunkSize: 10 });
  const p = AIClient.call({ instruction: "TASK: T", keepPartial: true, onText: (t) => { if (t.length >= 30) AIClient.stopAll(); } });
  const text = await p;
  assert.ok(text.length >= 30 && text.length < 200, "length " + text.length);
});

test("stop rejects when keepPartial is not set", async () => {
  const { AIClient } = setup({ T: "x".repeat(200) }, { chunkSize: 10 });
  const p = AIClient.call({ instruction: "TASK: T", onText: (t) => { if (t.length >= 30) AIClient.stopAll(); } });
  await assert.rejects(p, /Stopped/);
});

test("stopAll with nothing in flight is harmless", () => {
  const { AIClient } = setup({});
  AIClient.stopAll();
});

// KNOWN QUIRK, not fixed in M0 (no behaviour change): if the real plugin also fires onFinish when stopped, a call
// without keepPartial resolves with the partial text instead of rejecting, so a stopped Bible update would be applied.
// To check on Perchance (M8). Remove the `todo` flag once handled.
test("stop rejects even if the plugin fires onFinish when stopped", { todo: true }, async () => {
  const ai = createFakeAI({ T: "x".repeat(200) }, { chunkSize: 10 });
  const wrapped = (opts) => {
    const stream = ai(opts);
    return { stop() { stream.stop(); opts.onFinish({}); } };
  };
  const { AIClient } = loadApp({ ai: wrapped, files: ["ai.js"] });
  const p = AIClient.call({ instruction: "TASK: T", onText: (t) => { if (t.length >= 30) AIClient.stopAll(); } });
  await assert.rejects(p, /Stopped/);
});
