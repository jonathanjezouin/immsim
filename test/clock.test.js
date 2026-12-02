"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp } = require("./helpers/load");

const { Clock } = loadApp({ files: ["clock.js"] });

test("parse accepts T or space, with optional seconds", () => {
  assert.equal(Clock.parse("1995-03-14T08:42"), Date.UTC(1995, 2, 14, 8, 42));
  assert.equal(Clock.parse("1995-03-14 08:42"), Date.UTC(1995, 2, 14, 8, 42));
  assert.equal(Clock.parse("1995-03-14T08:42:59"), Date.UTC(1995, 2, 14, 8, 42));
  assert.equal(Clock.parse("  2000-02-29T00:00"), Date.UTC(2000, 1, 29, 0, 0)); // leap day
});

test("parse rejects invalid dates and non-dates", () => {
  for (const bad of ["1995-02-30T10:00", "1995-13-01T10:00", "1995-03-14T25:00", "1995-03-14T10:61",
    "1900-02-29T10:00", "garbage", "", "1995-03-14", null, undefined, 42]) {
    assert.equal(Clock.parse(bad), null, String(bad));
  }
});

test("normalizeDuration rounds, clamps and rejects", () => {
  assert.equal(Clock.normalizeDuration(12), 12);
  assert.equal(Clock.normalizeDuration("12"), 12);
  assert.equal(Clock.normalizeDuration(12.6), 13);
  assert.equal(Clock.normalizeDuration(0), 0);
  assert.equal(Clock.normalizeDuration(Clock.MAX_DURATION_MINUTES + 1000), Clock.MAX_DURATION_MINUTES);
  for (const bad of [null, undefined, "", -1, "abc", NaN, Infinity, {}]) {
    assert.equal(Clock.normalizeDuration(bad), null, String(bad));
  }
});

test("add moves the clock by whole minutes across day, month and year boundaries", () => {
  const t = Date.UTC(1995, 11, 31, 23, 50);
  assert.equal(Clock.add(t, 20), Date.UTC(1996, 0, 1, 0, 10));
  assert.equal(Clock.add(t, 0), t);
});

test("format and toPrompt use the real Gregorian calendar", () => {
  const t = Date.UTC(1995, 2, 14, 8, 42);
  assert.deepEqual({ ...Clock.format(t) }, { weekday: "Tuesday", date: "14 March 1995", time: "08:42" });
  assert.equal(Clock.toPrompt(t), "Tuesday 14 March 1995, 08:42");
  assert.equal(Clock.format(Date.UTC(2024, 1, 29, 0, 0)).weekday, "Thursday");
  assert.equal(Clock.format(Date.UTC(2024, 1, 29, 0, 0)).time, "00:00"); // h23, never "24:00"
});

test("default start is Saturday 14 June 2025, 09:00", () => {
  assert.equal(Clock.toPrompt(Clock.DEFAULT_START_MS), "Saturday 14 June 2025, 09:00");
  assert.equal(Clock.DEFAULT_DURATION_MINUTES, 1);
});
