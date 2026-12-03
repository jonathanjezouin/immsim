// Weather (docs/DESIGN-clothing.md §4, milestone C3): a climate declared in the first footer + the season of the in-story
// calendar + a seeded variation give the temperature and the rain at any moment. Pure and deterministic: the same seed,
// climate and clock always give the same weather, so nothing needs to be stored or undone. Depends on rng.js.
//
// A climate is { type, hemisphere }: `type` one of WEATHER_CLIMATES, `hemisphere` "north" (default) or "south".

const WEATHER_CLIMATES = {
  // mean temperature by month (January..December, northern hemisphere), half range of the daily cycle, spread of the
  // day-to-day variation, probability of a rainy day by month.
  temperate: { means: [4, 5, 9, 12, 16, 20, 22, 22, 18, 13, 8, 5], amp: 5, sd: 3.5, rain: [0.4, 0.35, 0.33, 0.35, 0.35, 0.3, 0.25, 0.25, 0.28, 0.35, 0.4, 0.42] },
  oceanic: { means: [5, 5, 7, 9, 12, 15, 17, 17, 15, 11, 8, 6], amp: 3.5, sd: 3, rain: [0.55, 0.5, 0.5, 0.48, 0.45, 0.42, 0.42, 0.45, 0.5, 0.55, 0.58, 0.58] },
  mediterranean: { means: [9, 10, 12, 15, 19, 23, 26, 26, 22, 18, 13, 10], amp: 6, sd: 3, rain: [0.25, 0.22, 0.2, 0.18, 0.12, 0.06, 0.03, 0.05, 0.14, 0.2, 0.25, 0.25] },
  continental: { means: [-4, -2, 4, 11, 17, 21, 23, 22, 16, 9, 2, -3], amp: 6, sd: 5, rain: [0.3, 0.28, 0.28, 0.3, 0.32, 0.32, 0.3, 0.28, 0.26, 0.28, 0.3, 0.32] },
  subarctic: { means: [-20, -17, -10, -1, 6, 12, 15, 13, 7, 0, -9, -16], amp: 5, sd: 5, rain: [0.25, 0.22, 0.2, 0.2, 0.22, 0.26, 0.3, 0.3, 0.28, 0.26, 0.26, 0.26] },
  tropical: { means: [27, 27, 28, 28, 28, 27, 27, 27, 27, 27, 27, 27], amp: 4, sd: 1.5, rain: [0.5, 0.5, 0.55, 0.6, 0.65, 0.65, 0.65, 0.65, 0.65, 0.6, 0.55, 0.5] },
  arid: { means: [14, 17, 21, 26, 31, 35, 37, 36, 33, 27, 20, 15], amp: 9, sd: 3, rain: [0.04, 0.04, 0.04, 0.03, 0.02, 0.01, 0.02, 0.03, 0.02, 0.02, 0.03, 0.04] },
};
const WEATHER_ALIASES = {
  temperate: "temperate", mild: "temperate", moderate: "temperate",
  oceanic: "oceanic", maritime: "oceanic", rainy: "oceanic", atlantic: "oceanic",
  mediterranean: "mediterranean", warm: "mediterranean", dry_summer: "mediterranean",
  continental: "continental", cold: "continental", snowy: "continental",
  subarctic: "subarctic", sub_arctic: "subarctic", arctic: "subarctic", polar: "subarctic", nordic: "subarctic", boreal: "subarctic",
  tropical: "tropical", humid: "tropical", equatorial: "tropical", monsoon: "tropical",
  arid: "arid", desert: "arid", dry: "arid", semi_arid: "arid", semiarid: "arid",
};
const WEATHER_BANDS = [[-Infinity, "freezing"], [0, "cold"], [8, "chilly"], [15, "mild"], [22, "warm"], [28, "hot"], [34, "sweltering"]]; // lower edges (°C)
// How much of a place is exposed to the weather: 0 indoors, 1 outdoors.
const WEATHER_EXPOSURE = { home: 0, work: 0, shop: 0, venue: 0, other: 0, transit: 0.5, street: 1, outdoors: 1 };
const WEATHER_INDOOR = { base: 21, followsOutdoor: 0.12, min: 16, max: 27 }; // heating and cooling keep indoors near 21 °C
const WEATHER_DIURNAL_PEAK_HOUR = 15;
const WEATHER_RAIN_COOLING = 2; // °C lost while it rains
const WEATHER_SNOW_BELOW = 1; // precipitation falls as snow below this temperature (°C)

const Weather = (() => {
  const DAY_MS = 86400000;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  // Any value -> { type, hemisphere }. Unknown or missing: temperate, northern hemisphere.
  function climateFor(raw) {
    const out = { type: "temperate", hemisphere: "north" };
    if (typeof raw === "string") raw = { type: raw };
    if (raw && typeof raw === "object") {
      const key = typeof raw.type === "string" ? raw.type.trim().toLowerCase().replace(/[\s-]+/g, "_") : "";
      if (WEATHER_ALIASES[key]) out.type = WEATHER_ALIASES[key];
      if (typeof raw.hemisphere === "string" && raw.hemisphere.trim().toLowerCase() === "south") out.hemisphere = "south";
    }
    return out;
  }

  const gauss = (rng) => (rng.next() + rng.next() + rng.next() - 1.5) * 2; // about N(0, 1)

  function monthIndex(date, hemisphere) {
    return (date.getUTCMonth() + (hemisphere === "south" ? 6 : 0)) % 12;
  }

  // The seasonal mean temperature of a day: the month means joined linearly from mid-month to mid-month.
  function seasonalMean(climate, date) {
    const c = WEATHER_CLIMATES[climate.type];
    const m = monthIndex(date, climate.hemisphere);
    const daysInMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    const frac = (date.getUTCDate() - 0.5) / daysInMonth; // 0..1 through the month
    const prev = c.means[(m + 11) % 12];
    const next = c.means[(m + 1) % 12];
    return frac < 0.5 ? prev + (c.means[m] - prev) * (0.5 + frac) : c.means[m] + (next - c.means[m]) * (frac - 0.5);
  }

  // Day-level weather: the offset to the seasonal mean (smoothed with the day before, like a front that lingers) and the
  // rain episodes of the day. Seeded by (seed, climate, day number).
  function dayWeather(climate, seed, dayNumber) {
    const c = WEATHER_CLIMATES[climate.type];
    const g = (d) => gauss(Rng.create(`${seed}:${climate.type}:t:${d}`));
    const offset = (0.6 * g(dayNumber) + 0.4 * g(dayNumber - 1)) * c.sd;
    const date = new Date(dayNumber * DAY_MS);
    const rng = Rng.create(`${seed}:${climate.type}:r:${dayNumber}`);
    const rainy = rng.next() < c.rain[monthIndex(date, climate.hemisphere)];
    const episodes = [];
    if (rainy) {
      const start = rng.int(0, 20);
      episodes.push([start, start + rng.int(2, 6)]);
      if (rng.chance(0.3)) { const s2 = rng.int(0, 20); episodes.push([s2, s2 + rng.int(1, 3)]); }
    }
    return { offset, episodes };
  }

  // The weather outdoors at a moment: { outdoorC, raining, snowing, band }.
  function outdoors(climateRaw, seed, clockMs) {
    const climate = climateFor(climateRaw);
    const c = WEATHER_CLIMATES[climate.type];
    const dayNumber = Math.floor(clockMs / DAY_MS);
    const date = new Date(clockMs);
    const hour = date.getUTCHours() + date.getUTCMinutes() / 60;
    const day = dayWeather(climate, seed, dayNumber);
    const raining = day.episodes.some(([a, b]) => hour >= a && hour < b);
    let t = seasonalMean(climate, date) + day.offset + c.amp * Math.cos((2 * Math.PI * (hour - WEATHER_DIURNAL_PEAK_HOUR)) / 24);
    if (raining) t -= WEATHER_RAIN_COOLING;
    const outdoorC = Math.round(t * 10) / 10;
    return { outdoorC, raining, snowing: raining && outdoorC <= WEATHER_SNOW_BELOW, band: band(outdoorC) };
  }

  function band(tempC) {
    let name = WEATHER_BANDS[0][1];
    for (const [edge, label] of WEATHER_BANDS) if (tempC >= edge) name = label;
    return name;
  }

  // What the hero experiences in a place: the temperature (indoors the heating and cooling keep it mild), and how much
  // rain reaches the hero. place = { kind, name } or null (indoors).
  function ambient(climate, seed, clockMs, place) {
    const out = outdoors(climate, seed, clockMs);
    const exposure = place && WEATHER_EXPOSURE[place.kind] !== undefined ? WEATHER_EXPOSURE[place.kind] : 0;
    const W = WEATHER_INDOOR;
    const indoorC = clamp(W.base + W.followsOutdoor * (out.outdoorC - W.base), W.min, W.max);
    const tempC = Math.round((indoorC + (out.outdoorC - indoorC) * exposure) * 10) / 10;
    return {
      tempC, outdoorC: out.outdoorC, exposure, indoor: exposure === 0, raining: out.raining, snowing: out.snowing,
      wetFactor: out.raining ? exposure : 0, band: band(tempC),
    };
  }

  // One sentence for the prompt (no numbers): "It is chilly and raining outside." / "Outside it is hot; inside it feels mild."
  function describe(amb) {
    if (!amb) return "";
    const sky = amb.snowing ? " and snowing" : amb.raining ? " and raining" : "";
    const outBand = band(amb.outdoorC);
    if (amb.exposure >= 0.5) return `It is ${outBand}${sky} outside.`;
    return `Outside it is ${outBand}${sky}; inside it feels ${amb.band}.`;
  }

  return { climateFor, seasonalMean, outdoors, ambient, band, describe };
})();
