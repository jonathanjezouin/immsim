// Seeded random number generator (mulberry32). All randomness of the simulation goes through it, so that the same
// state + the same inputs + the same seed always give the same result (replays, undo, debugging).
// The state is one 32-bit integer: it is saved in snapshots and exports as { s }.

const Rng = (() => {
  // FNV-1a, 32 bits. Turns any text into a well-spread seed.
  function hashString(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
  }

  function make(initialState) {
    let state = initialState >>> 0;

    // Uniform float in [0, 1).
    function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    return {
      next,
      // Uniform float in [min, max).
      range(min, max) { return min + (max - min) * next(); },
      // Uniform integer in [min, max], both included.
      int(min, max) { return min + Math.floor(next() * (max - min + 1)); },
      // True with probability p.
      chance(p) { return next() < p; },
      pick(list) { return list[Math.floor(next() * list.length)]; },
      // A child generator derived from the current state and a label. It does NOT advance this generator, so
      // subsystems can each use their own fork without disturbing one another. Same state + label = same child.
      fork(label) { return make(hashString(state + ":" + label)); },
      getState() { return { s: state }; },
    };
  }

  // Any seed (number or text) -> a generator.
  function create(seed) { return make(hashString(String(seed))); }

  // From a saved { s }. Returns null if the saved state is unusable.
  function restore(saved) {
    if (!saved || !Number.isInteger(saved.s) || saved.s < 0 || saved.s > 0xffffffff) return null;
    return make(saved.s);
  }

  return { create, restore, hashString };
})();
