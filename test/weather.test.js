"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadApp, plain } = require("./helpers/load");

const { Weather, WEATHER_CLIMATES, WEATHER_EXPOSURE } = loadApp({ files: ["rng.js", "weather.js"] });
const at = (y, m, d, h = 12) => Date.UTC(y, m - 1, d, h);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

test("climates are read from words, with aliases, and default to temperate north", () => {
  assert.deepEqual(plain(Weather.climateFor("mediterranean")), { type: "mediterranean", hemisphere: "north" });
  assert.deepEqual(plain(Weather.climateFor("Desert")), { type: "arid", hemisphere: "north" });
  assert.deepEqual(plain(Weather.climateFor("sub-arctic")), { type: "subarctic", hemisphere: "north" });
  assert.deepEqual(plain(Weather.climateFor({ type: "humid", hemisphere: "South" })), { type: "tropical", hemisphere: "south" });
  for (const bad of [null, undefined, 5, "", "atlantis", {}, { type: 7 }, []]) assert.deepEqual(plain(Weather.climateFor(bad)), { type: "temperate", hemisphere: "north" }, String(bad));
  for (const c of Object.keys(WEATHER_CLIMATES)) {
    const k = WEATHER_CLIMATES[c];
    assert.equal(k.means.length, 12);
    assert.equal(k.rain.length, 12);
    assert.ok(k.rain.every((p) => p >= 0 && p <= 1) && k.amp > 0 && k.sd > 0);
  }
});

test("the weather is deterministic: same seed, climate and time give the same result; another seed another weather", () => {
  const a = Weather.outdoors("temperate", 7, at(2024, 3, 14, 9));
  assert.deepEqual(plain(a), plain(Weather.outdoors("temperate", 7, at(2024, 3, 14, 9))));
  const days = Array.from({ length: 30 }, (_, d) => Weather.outdoors("temperate", 7, at(2024, 3, d + 1, 9)).outdoorC);
  const other = Array.from({ length: 30 }, (_, d) => Weather.outdoors("temperate", 8, at(2024, 3, d + 1, 9)).outdoorC);
  assert.notDeepEqual(days, other);
});

test("seasons: summer is warmer than winter, and the southern hemisphere is the other way round", () => {
  const month = (climate, m) => mean(Array.from({ length: 28 }, (_, d) => Weather.outdoors(climate, 3, at(2024, m, d + 1, 12)).outdoorC));
  const north = { type: "temperate", hemisphere: "north" };
  const south = { type: "temperate", hemisphere: "south" };
  assert.ok(month(north, 7) > month(north, 1) + 12, `${month(north, 7)} vs ${month(north, 1)}`);
  assert.ok(month(south, 1) > month(south, 7) + 12);
  const m = month(north, 1);
  assert.ok(m > 3 && m < 13, "a January noon in a temperate climate: " + m);
  assert.ok(month("tropical", 1) > 25 && Math.abs(month("tropical", 1) - month("tropical", 7)) < 3);
  assert.ok(month("arid", 7) > 33);
  assert.ok(month("subarctic", 1) < -10);
  assert.ok(month("continental", 1) < 3);
});

test("the seasonal mean moves smoothly from month to month", () => {
  const climate = Weather.climateFor("temperate");
  let previous = Weather.seasonalMean(climate, new Date(at(2024, 1, 1)));
  for (let d = 2; d <= 366; d++) {
    const t = Weather.seasonalMean(climate, new Date(Date.UTC(2024, 0, d)));
    assert.ok(Math.abs(t - previous) < 0.6, `jump on day ${d}: ${previous} -> ${t}`);
    previous = t;
  }
});

test("the day has a cycle: coldest in the early morning, warmest in the afternoon", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const t = (h) => Weather.outdoors("temperate", seed, at(2024, 5, 10, h)).outdoorC;
    const rainless = [4, 15].every((h) => !Weather.outdoors("temperate", seed, at(2024, 5, 10, h)).raining);
    if (!rainless) continue;
    assert.ok(t(15) > t(4) + 5, `seed ${seed}: ${t(4)} -> ${t(15)}`);
    assert.ok(t(15) >= t(11) && t(4) <= t(10));
  }
});

test("rain follows the climate: tropical and oceanic often, arid almost never, always in whole episodes of a few hours", () => {
  const share = (climate) => {
    let rainy = 0;
    let total = 0;
    for (let d = 0; d < 365; d++) for (const h of [3, 9, 15, 21]) { total++; if (Weather.outdoors(climate, 5, Date.UTC(2024, 0, 1 + d, h)).raining) rainy++; }
    return rainy / total;
  };
  assert.ok(share("tropical") > 0.08 && share("tropical") > share("temperate"), "tropical " + share("tropical"));
  assert.ok(share("oceanic") > share("mediterranean"));
  assert.ok(share("temperate") > 0.05 && share("temperate") < 0.25, "temperate " + share("temperate"));
  assert.ok(share("arid") < 0.01, "arid " + share("arid"));
  // an episode lasts at least a couple of hours: no isolated rainy hour in a dry stretch (except short second episodes)
  let isolated = 0;
  let episodes = 0;
  for (let d = 0; d < 120; d++) {
    const hours = Array.from({ length: 24 }, (_, h) => Weather.outdoors("oceanic", 9, Date.UTC(2024, 0, 1 + d, h)).raining);
    for (let h = 0; h < 24; h++) if (hours[h] && !hours[h - 1]) { episodes++; if (!hours[h + 1]) isolated++; }
  }
  assert.ok(episodes > 50 && isolated / episodes < 0.15, `episodes ${episodes}, isolated ${isolated}`);
});

test("rain cools a little, and falls as snow in the cold", () => {
  let rainy = null;
  for (let d = 0; d < 200 && !rainy; d++) { const w = Weather.outdoors("temperate", 2, Date.UTC(2024, 0, 1 + d, 12)); if (w.raining) rainy = w; }
  assert.ok(rainy);
  let snow = null;
  for (let d = 0; d < 300 && !snow; d++) { const w = Weather.outdoors("subarctic", 2, Date.UTC(2024, 0, 1 + d, 12)); if (w.snowing) snow = w; }
  assert.ok(snow && snow.outdoorC <= 1 && snow.raining);
  for (let d = 0; d < 200; d++) { const w = Weather.outdoors("tropical", 2, Date.UTC(2024, 5, 1 + d % 30, 12)); assert.equal(w.snowing, false); }
});

test("bands name the temperature", () => {
  assert.equal(Weather.band(-5), "freezing");
  assert.equal(Weather.band(0), "cold");
  assert.equal(Weather.band(7.9), "cold");
  assert.equal(Weather.band(10), "chilly");
  assert.equal(Weather.band(18), "mild");
  assert.equal(Weather.band(25), "warm");
  assert.equal(Weather.band(30), "hot");
  assert.equal(Weather.band(40), "sweltering");
});

test("ambient: indoors stays mild whatever the weather, outdoors follows it, a bus is in between", () => {
  const out = Weather.outdoors("continental", 4, at(2024, 1, 15, 8)); // a cold morning
  assert.ok(out.outdoorC < 3);
  const home = Weather.ambient("continental", 4, at(2024, 1, 15, 8), { kind: "home", name: "the flat" });
  const street = Weather.ambient("continental", 4, at(2024, 1, 15, 8), { kind: "street", name: "the street" });
  const bus = Weather.ambient("continental", 4, at(2024, 1, 15, 8), { kind: "transit", name: "the bus" });
  assert.equal(home.indoor, true);
  assert.ok(home.tempC >= 16 && home.tempC <= 22);
  assert.equal(street.tempC, out.outdoorC);
  assert.equal(street.indoor, false);
  assert.ok(bus.tempC > street.tempC && bus.tempC < home.tempC);
  assert.equal(bus.exposure, 0.5);
  assert.equal(Weather.ambient("continental", 4, at(2024, 1, 15, 8), null).indoor, true);
  assert.equal(Weather.ambient("continental", 4, at(2024, 1, 15, 8), { kind: "spaceship", name: "x" }).indoor, true);
  // a hot day: the office is cooled
  const hot = Weather.ambient("arid", 4, at(2024, 7, 15, 15), { kind: "work", name: "the office" });
  assert.ok(hot.outdoorC > 32 && hot.tempC <= 27);
  for (const kind of Object.keys(WEATHER_EXPOSURE)) assert.ok(WEATHER_EXPOSURE[kind] >= 0 && WEATHER_EXPOSURE[kind] <= 1);
});

test("rain only reaches the hero outdoors (fully) or in transit (half)", () => {
  let found = 0;
  for (let d = 0; d < 400 && found < 5; d++) {
    const ms = Date.UTC(2024, 0, 1 + d, 12);
    if (!Weather.outdoors("oceanic", 6, ms).raining) continue;
    found++;
    assert.equal(Weather.ambient("oceanic", 6, ms, { kind: "street", name: "s" }).wetFactor, 1);
    assert.equal(Weather.ambient("oceanic", 6, ms, { kind: "transit", name: "t" }).wetFactor, 0.5);
    assert.equal(Weather.ambient("oceanic", 6, ms, { kind: "home", name: "h" }).wetFactor, 0);
    assert.equal(Weather.ambient("oceanic", 6, ms, { kind: "work", name: "w" }).raining, true); // it rains outside the office
  }
  assert.equal(found, 5);
});

test("the prompt sentence has no numbers", () => {
  for (const kind of ["street", "home"]) {
    for (let d = 0; d < 60; d++) {
      const text = Weather.describe(Weather.ambient("oceanic", 3, Date.UTC(2024, 0, 1 + d, 10), { kind, name: "x" }));
      assert.doesNotMatch(text, /\d/);
      assert.match(text, kind === "street" ? /^It is \w+( and (raining|snowing))? outside\.$/ : /^Outside it is \w+( and (raining|snowing))?; inside it feels \w+\.$/);
    }
  }
  assert.equal(Weather.describe(null), "");
});
