// Time module: the in-story clock.
// The clock is a single number: milliseconds since the Unix epoch, interpreted as UTC "wall clock" time
// (no time zones, no daylight saving). Weekday, date and time are always derived, never stored.
// The calendar is the real Gregorian calendar.

const Clock = (() => {
  const MAX_DURATION_MINUTES = 7 * 24 * 60; // a single turn cannot skip more than a week
  const DEFAULT_DURATION_MINUTES = 1;
  const DEFAULT_START_MS = Date.UTC(2025, 5, 14, 9, 0); // Saturday 14 June 2025, 09:00

  const partsFormat = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  // "1995-03-14T08:42" (or with a space instead of the T) -> ms, or null if invalid (e.g. Feb 30).
  function parse(text) {
    const m = /^\s*(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(text == null ? "" : text));
    if (!m) return null;
    const [y, mo, d, h, mi] = m.slice(1).map(Number);
    const ms = Date.UTC(y, mo - 1, d, h, mi);
    const t = new Date(ms);
    const same =
      t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d &&
      t.getUTCHours() === h && t.getUTCMinutes() === mi;
    return same ? ms : null;
  }

  // Any value -> whole minutes within [0, MAX_DURATION_MINUTES], or null if it is not a usable duration.
  function normalizeDuration(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.min(n, MAX_DURATION_MINUTES);
  }

  function add(ms, minutes) {
    return ms + minutes * 60000;
  }

  function parts(ms) {
    const out = {};
    for (const p of partsFormat.formatToParts(new Date(ms))) out[p.type] = p.value;
    return out;
  }

  // For the UI: { weekday: "Tuesday", date: "14 March 1995", time: "08:42" }
  function format(ms) {
    const p = parts(ms);
    return { weekday: p.weekday, date: `${p.day} ${p.month} ${p.year}`, time: `${p.hour}:${p.minute}` };
  }

  // For the AI prompt: "Tuesday 14 March 1995, 08:42"
  function toPrompt(ms) {
    const f = format(ms);
    return `${f.weekday} ${f.date}, ${f.time}`;
  }

  return { MAX_DURATION_MINUTES, DEFAULT_DURATION_MINUTES, DEFAULT_START_MS, parse, normalizeDuration, add, format, toPrompt };
})();
