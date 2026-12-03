#!/usr/bin/env node
// Development helper: prints the weather of a month (climate, season, seed).
//   node dev/show-weather.js [--climate temperate] [--hemisphere north] [--seed 1] [--month 1] [--year 2024]
"use strict";
const { loadApp } = require("../test/helpers/load");
const { Weather } = loadApp({ files: ["rng.js", "weather.js"] });
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i === -1 ? d : args[i + 1]; };
const climate = { type: opt("climate", "temperate"), hemisphere: opt("hemisphere", "north") };
const year = Number(opt("year", 2024));
const month = Number(opt("month", 1)) - 1;
console.log(`climate ${JSON.stringify(Weather.climateFor(climate))}, ${year}-${String(month + 1).padStart(2, "0")}`);
console.log("day  night  noon   evening  rain");
for (let d = 1; d <= new Date(Date.UTC(year, month + 1, 0)).getUTCDate(); d++) {
  const at = (h) => Weather.outdoors(climate, Number(opt("seed", 1)), Date.UTC(year, month, d, h));
  const rain = Array.from({ length: 24 }, (_, h) => at(h)).map((w) => (w.snowing ? "*" : w.raining ? "|" : ".")).join("");
  console.log(`${String(d).padStart(2)}   ${String(at(4).outdoorC).padStart(5)} ${String(at(14).outdoorC).padStart(5)}  ${String(at(21).outdoorC).padStart(6)}   ${rain}`);
}
