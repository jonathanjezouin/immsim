"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const { BIBLE_SECTION_IDS, emptyBible, sanitizeBible, bibleToPrompt } = loadApp({ files: ["bible.js"] });

test("sections are the four expected ids", () => {
  assert.deepEqual(plain(BIBLE_SECTION_IDS), ["hero", "characters", "locations", "plot"]);
});

test("emptyBible has every section as an empty string", () => {
  assert.deepEqual(plain(emptyBible()), { hero: "", characters: "", locations: "", plot: "" });
});

test("sanitizeBible keeps only known sections, as strings", () => {
  const out = plain(sanitizeBible({ hero: "H", plot: 5, extra: "x", locations: "L" }));
  assert.deepEqual(out, { hero: "H", characters: "", locations: "L", plot: "" });
  assert.deepEqual(plain(sanitizeBible(null)), plain(emptyBible()));
  assert.deepEqual(plain(sanitizeBible("nope")), plain(emptyBible()));
});

test("bibleToPrompt skips empty sections and has a placeholder when empty", () => {
  assert.match(bibleToPrompt(emptyBible()), /Empty/);
  const text = bibleToPrompt({ ...plain(emptyBible()), hero: "NAME: Ann", plot: "  " });
  assert.match(text, /## Hero\nNAME: Ann/);
  assert.doesNotMatch(text, /## Plot/);
});
