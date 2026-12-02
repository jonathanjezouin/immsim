// Thin wrapper around the Perchance ai-text-plugin (the global `ai` defined in main.pjs).
// The rest of the code only talks to AIClient, so the plugin can be mocked locally (see dev/mock-ai.js).

const AIClient = (() => {
  const active = new Set(); // one entry per in-flight call: { stop() }

  // Resolves with the generated text (without `startWith`). Rejects if the plugin throws.
  // Stopping a call keeps the partial text if `keepPartial` is true (narration), and rejects otherwise (JSON / bible updates).
  function call({ instruction, startWith = "", stopSequences = [], onText = null, keepPartial = false }) {
    return new Promise((resolve, reject) => {
      let text = "";
      let settled = false;
      let stream = null;
      const handle = {
        stop() {
          try { if (stream && typeof stream.stop === "function") stream.stop(); } catch (e) { /* ignore */ }
          if (keepPartial) finish(); else fail(new Error("Stopped."));
        },
      };
      function finish(result) {
        if (settled) return;
        settled = true;
        active.delete(handle);
        resolve(result !== undefined && !text ? result : text);
      }
      function fail(err) {
        if (settled) return;
        settled = true;
        active.delete(handle);
        reject(err);
      }
      active.add(handle);
      try {
        stream = ai({
          instruction,
          startWith,
          stopSequences,
          onChunk: (data) => {
            if (settled || data.isFromStartWith) return;
            text += data.textChunk;
            if (onText) onText(text);
          },
          onFinish: () => finish(),
        });
        // Depending on the plugin version the return value may also be awaitable.
        if (stream && typeof stream.then === "function") {
          stream.then((r) => finish(typeof r === "string" ? r : undefined), fail);
        }
      } catch (err) {
        fail(err);
      }
    });
  }

  function stopAll() {
    for (const handle of Array.from(active)) handle.stop();
  }

  return { call, stopAll };
})();
