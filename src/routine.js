// Routine (docs/DESIGN-ui-routine.md, milestone R1): the week of the hero: job and its hours, the way to work, regular
// commitments, appointments (declared by the AI later), leave, and a sleep window. Pure logic, seeded, no AI call, no DOM.
// Depends on rng.js and routine-data.js. The amounts of money stay in the Money module; here only the cadence is copied.
//
//   routine = { version, job: null | { id, kind, title, workplace, register, commute, hours: [{ days, from, to }], pay: { every, day } },
//               noJob: null | string (what the days are made of), recurring: [{ id, label, kind, days, from, to, place }],
//               appointments: [{ id, label, kind, place, startMs, durationMin, withName }], leave: [{ fromMs, toMs, reason }],
//               sleep: { bed, wake } }
// Time is read from the in-story clock in UTC, like Clock.

const Routine = (() => {
  const DAY = 86400000;
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const dayIndex = (ms) => Math.floor(ms / DAY);

  // "HH:MM" <-> minutes of the day.
  function toMin(text) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(text));
    if (!m) return null;
    const h = Number(m[1]);
    const mi = Number(m[2]);
    return h <= 23 && mi <= 59 ? h * 60 + mi : null;
  }
  const toText = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  const roundTo = (min, step) => Math.round(min / step) * step;

  function dayText(days) {
    const d = [...new Set(days)].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)); // Monday first
    const run = d.length > 2 && d.every((x, i) => i === 0 || ((x + 6) % 7) === ((d[i - 1] + 6) % 7) + 1);
    if (run) return `${ROUTINE_DAY_NAMES[d[0]]}–${ROUTINE_DAY_NAMES[d[d.length - 1]]}`;
    return d.map((x) => ROUTINE_DAY_NAMES[x]).join(", ");
  }

  // ---- Generation ----

  // The routine of a new hero. opts = { job, means, year, age, wakeHour, pay: { every, day } (from the money state), title, workplace }.
  // `title` and `workplace`, when given (the setup states them), replace the drawn ones.
  function generate(rng, opts) {
    const o = Object.assign({ job: "none", means: "modest", year: 2024, age: 30, wakeHour: null, pay: null, title: null, workplace: null }, opts);
    const r = rng.fork("routine");
    const def = ROUTINE_JOBS[o.job] || null;
    const state = { version: 1, job: null, noJob: null, recurring: [], appointments: [], leave: [], sleep: null, seen: {}, strikes: [] };
    if (def) {
      const hours = clone(r.pick(def.patterns));
      const commute = roundTo(r.int(def.commute[0], def.commute[1]), 5);
      const cleanText = (t) => (typeof t === "string" && t.trim() && t.length <= 60 && !/[\n\r\[\]{}"]/.test(t) ? t.trim() : null);
      state.job = {
        id: o.job, kind: def.kind, title: cleanText(o.title) || r.pick(def.titles), workplace: cleanText(o.workplace) || def.workplace,
        register: def.register, commute, hours, learning: !!def.learning,
        pay: o.pay && ["month", "week"].includes(o.pay.every) ? { every: o.pay.every, day: Number.isFinite(o.pay.day) ? o.pay.day : 1 } : { every: "month", day: 25 },
      };
    } else {
      const alt = r.pick(ROUTINE_NO_JOB);
      state.noJob = alt.label;
      if (alt.blocks.length) state.recurring.push({ id: "daily_life", label: alt.label, kind: alt.kind, days: alt.blocks[0].days.slice(), from: alt.blocks[0].from, to: alt.blocks[0].to, place: alt.place });
    }
    const rc = r.fork("commitments");
    for (const c of ROUTINE_COMMITMENTS) {
      if (o.age >= 16 && rc.chance(c.chance)) state.recurring.push({ id: c.id, label: c.label, kind: c.kind, days: c.days.slice(), from: c.from, to: c.to, place: c.place });
    }
    state.sleep = sleepWindow(state, r.fork("sleep"), o.wakeHour);
    return state;
  }

  // Wake-up before the earliest duty of the week (with time to get ready), or the hero's own habit; bed one night earlier.
  function sleepWindow(state, r, wakeHour) {
    const S = ROUTINE_SLEEP;
    let wake = Number.isFinite(wakeHour) ? Math.round(wakeHour * 60) : S.defaultWake;
    if (state.job) {
      const first = Math.min(...state.job.hours.map((h) => toMin(h.from)));
      wake = Math.min(wake, first - state.job.commute - S.prepMinutes);
    }
    wake = clamp(roundTo(wake + r.int(-10, 10), 5), S.earliestWake, S.latestWake);
    return { bed: toText((wake - S.nightMinutes + 1440) % 1440), wake: toText(wake) };
  }

  // ---- The week as blocks ----

  const onLeave = (state, dayStartMs) => state.leave.find((l) => l.fromMs < dayStartMs + DAY && l.toMs > dayStartMs) || null;

  // The blocks of one day (the day of `ms`), in time order, without sleep: [{ kind, label, from, to (minutes), place, register, startMs }].
  function dayBlocks(state, ms) {
    const dayStart = dayIndex(ms) * DAY;
    const dow = new Date(dayStart).getUTCDay();
    const out = [];
    const leave = onLeave(state, dayStart);
    const job = state.job;
    if (job && !leave) {
      for (const h of job.hours) {
        if (!h.days.includes(dow)) continue;
        const from = toMin(h.from);
        const to = toMin(h.to);
        const what = job.learning ? "classes" : "work";
        out.push({ kind: "work", label: `${what} at ${job.workplace}`, from, to, place: job.workplace, register: job.register });
        if (job.commute > 0) {
          out.push({ kind: "commute", label: `on the way to ${job.workplace}`, from: Math.max(0, from - job.commute), to: from, place: "transit", register: job.register });
          out.push({ kind: "commute", label: "on the way home", from: to, to: Math.min(1440, to + job.commute), place: "transit", register: null });
        }
      }
    }
    for (const c of state.recurring) {
      if (c.days.includes(dow)) out.push({ kind: "commitment", label: c.label, from: toMin(c.from), to: toMin(c.to), place: c.place, register: null });
    }
    for (const a of state.appointments) {
      if (dayIndex(a.startMs) !== dayIndex(ms)) continue;
      const from = Math.round((a.startMs - dayStart) / 60000);
      out.push({ kind: "appointment", label: a.label, from, to: Math.min(1440, from + a.durationMin), place: a.place, register: null, startMs: a.startMs, id: a.id });
    }
    out.sort((a, b) => a.from - b.from || a.to - b.to);
    return out;
  }

  const PRIORITY = { work: 0, appointment: 1, commitment: 2, commute: 3 };

  // What the hero is expected to be doing at `ms`, and what comes next.
  //   { state: "sleep" | "work" | "commute" | "appointment" | "commitment" | "free" | "off", label, place, register, minutesLeft,
  //     next: null | { kind, label, inMin, startMs, place }, leave: null | reason }
  function at(state, ms) {
    const dayStart = dayIndex(ms) * DAY;
    const m = Math.floor((ms - dayStart) / 60000);
    const blocks = dayBlocks(state, ms);
    const here = blocks.filter((b) => b.from <= m && m < b.to).sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind])[0] || null;
    const wake = toMin(state.sleep.wake);
    const bed = toMin(state.sleep.bed);
    const asleep = m < wake || m >= bed;
    const leave = onLeave(state, dayStart);
    const hasWorkToday = blocks.some((b) => b.kind === "work");
    const out = { state: "free", label: "", place: null, register: null, minutesLeft: null, next: next(state, ms), leave: leave ? leave.reason : null };
    if (here && !(asleep && here.kind === "commute")) {
      Object.assign(out, { state: here.kind, label: here.label, place: here.place, register: here.register, minutesLeft: here.to - m });
    } else if (asleep) {
      Object.assign(out, { state: "sleep", label: "asleep", minutesLeft: m < wake ? wake - m : 1440 - m + wake });
    } else if (state.job && !hasWorkToday) {
      out.state = "off";
      out.label = leave ? `on leave (${leave.reason})` : state.job.learning ? "no classes today" : "day off";
    }
    return out;
  }

  // The next block that starts after `ms` (within 8 days), sleep excluded.
  function next(state, ms) {
    for (let d = 0; d < 8; d++) {
      const probe = ms + d * DAY;
      const dayStart = dayIndex(probe) * DAY;
      const m = d === 0 ? Math.floor((ms - dayStart) / 60000) : -1;
      const b = dayBlocks(state, probe).filter((x) => x.from > m && x.kind !== "commute").sort((x, y) => x.from - y.from)[0];
      if (b) {
        const commute = state.job && b.kind === "work" ? state.job.commute : 0;
        const startMs = dayStart + b.from * 60000;
        return { kind: b.kind, label: b.label, startMs, inMin: Math.round((startMs - ms) / 60000), leaveInMin: Math.round((startMs - commute * 60000 - ms) / 60000), place: b.place };
      }
    }
    return null;
  }

  // The next wake-up by the alarm: the wake time of the next day (within 3) that starts with a duty, after `ms`. Null if there is none.
  function alarm(state, ms) {
    if (!state || !state.job) return null;
    const wake = toMin(state.sleep.wake);
    for (let d = 0; d < 3; d++) {
      const dayStart = (dayIndex(ms) + d) * DAY;
      const t = dayStart + wake * 60000;
      if (t > ms && dayBlocks(state, dayStart).some((b) => b.kind === "work")) return t;
    }
    return null;
  }

  // The week from the day of `ms`: [{ dayMs, weekday, today, blocks (without commutes), pay }]. `pay`: the day pay arrives.
  function week(state, ms, days) {
    const n = days || 7;
    const out = [];
    for (let d = 0; d < n; d++) {
      const probe = ms + d * DAY;
      const dayStart = dayIndex(probe) * DAY;
      const date = new Date(dayStart);
      const dom = date.getUTCDate();
      const monthLen = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
      const p = state.job && state.job.pay;
      const pay = !!p && ((p.every === "month" && dom === Math.min(p.day, monthLen)) || (p.every === "week" && date.getUTCDay() === 5));
      out.push({ dayMs: dayStart, weekday: ROUTINE_DAY_NAMES[date.getUTCDay()], today: d === 0, blocks: dayBlocks(state, probe).filter((b) => b.kind !== "commute"), pay, leave: (onLeave(state, dayStart) || {}).reason || null });
    }
    return out;
  }

  // ---- Appointments and leave (declared later by the AI; the module only keeps them valid) ----

  function addAppointment(state, a) {
    const clean = cleanAppointment(a);
    if (!clean) return { state, ok: false };
    const s = clone(state);
    s.appointments = s.appointments.filter((x) => x.id !== clean.id).concat(clean).sort((x, y) => x.startMs - y.startMs).slice(-ROUTINE_MAX_APPOINTMENTS);
    return { state: s, ok: true };
  }

  // Drops the appointments that ended before `ms`.
  function prune(state, ms) {
    const keep = state.appointments.filter((a) => a.startMs + a.durationMin * 60000 >= ms - DAY);
    const keepLeave = state.leave.filter((l) => l.toMs >= ms - DAY);
    if (keep.length === state.appointments.length && keepLeave.length === state.leave.length) return state;
    const s = clone(state);
    s.appointments = keep;
    s.leave = keepLeave;
    return s;
  }

  const cleanLabel = (t, max) => (typeof t === "string" && t.trim() && !/[\n\r\[\]{}"]/.test(t) ? t.trim().slice(0, max) : null);
  function cleanAppointment(a) {
    if (!a || typeof a !== "object") return null;
    const label = cleanLabel(a.label, 80);
    const startMs = Number.isFinite(a.startMs) && Math.abs(a.startMs) < 1e15 ? Math.round(a.startMs) : null;
    if (!label || startMs === null) return null;
    return {
      id: cleanLabel(a.id, 30) || `appt_${startMs}`, label, kind: ROUTINE_APPOINTMENT_KINDS.includes(a.kind) ? a.kind : "other",
      place: cleanLabel(a.place, 60), startMs, durationMin: Number.isFinite(a.durationMin) ? clamp(Math.round(a.durationMin), 5, 12 * 60) : 60, withName: cleanLabel(a.withName, 40),
    };
  }

  // ---- Actions of the footer (R3) ----

  const MAX_ACTIONS = 3;
  const DAYS_AHEAD_MAX = 120;

  // The `routine` field of a footer -> { actions, ignored }. A closed vocabulary; never throws.
  //   { type: "appointment", label, start: "YYYY-MM-DDTHH:mm", durationMin?, kind?, place?, with? }
  //   { type: "cancel", label }
  //   { type: "holiday", days, from?: "YYYY-MM-DD..." }      { type: "sick", days }
  //   { type: "new_job", job: office|manual|retail|student|none, title?, workplace? }      { type: "quit" }
  function parseActions(raw) {
    const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
    const actions = [];
    const ignored = [];
    for (const item of list.slice(0, 12)) {
      if (actions.length >= MAX_ACTIONS) { ignored.push({ reason: "too many actions" }); break; }
      if (!item || typeof item !== "object") { ignored.push({ reason: "not an object" }); continue; }
      const type = typeof item.type === "string" ? item.type.trim().toLowerCase() : "";
      if (type === "appointment") {
        const label = cleanLabel(item.label, 80);
        const startMs = Clock.parse(item.start);
        if (!label || startMs === null) { ignored.push({ type, reason: "needs a label and a start" }); continue; }
        actions.push({ type, label, startMs, durationMin: item.durationMin, kind: item.kind, place: item.place, withName: item.with });
      } else if (type === "cancel") {
        const label = cleanLabel(item.label, 80);
        if (!label) { ignored.push({ type, reason: "needs a label" }); continue; }
        actions.push({ type, label });
      } else if (type === "holiday" || type === "sick") {
        const days = Number.isFinite(item.days) ? Math.round(item.days) : type === "sick" ? 1 : null;
        if (days === null || days < 1) { ignored.push({ type, reason: "needs a number of days" }); continue; }
        const a = { type, days: clamp(days, 1, type === "sick" ? 14 : 28) };
        if (item.from !== undefined) { const f = Clock.parse(`${String(item.from).slice(0, 10)}T00:00`); if (f !== null) a.fromMs = f; }
        actions.push(a);
      } else if (type === "new_job") {
        const job = typeof item.job === "string" ? item.job.trim().toLowerCase() : "";
        if (!["office", "manual", "retail", "student", "none"].includes(job)) { ignored.push({ type, reason: "unknown kind of job" }); continue; }
        actions.push({ type, job, title: item.title, workplace: item.workplace });
      } else if (type === "quit") actions.push({ type });
      else ignored.push({ type, reason: "unknown action" });
    }
    return { actions, ignored };
  }

  // Applies the actions, in order, at `clockMs`. ctx = { rng, means, year, age, wakeHour, pay } (to draw a new job).
  // Returns { state, results: [{ type, ok, text }], jobChange: null | { job } } (the game follows the money and the profile).
  function applyActions(state0, actions, clockMs, ctx) {
    let state = state0;
    const results = [];
    let jobChange = null;
    for (const a of actions) {
      if (a.type === "appointment") {
        if (a.startMs < clockMs - 5 * 60000) { results.push({ type: a.type, ok: false, text: `the appointment "${a.label}" is in the past` }); continue; }
        if (a.startMs > clockMs + DAYS_AHEAD_MAX * DAY) { results.push({ type: a.type, ok: false, text: `the appointment "${a.label}" is too far ahead` }); continue; }
        const r = addAppointment(state, { label: a.label, kind: a.kind, place: a.place, startMs: a.startMs, durationMin: a.durationMin, withName: a.withName });
        if (r.ok) state = r.state;
        results.push({ type: a.type, ok: r.ok, text: r.ok ? `noted: ${a.label}` : `the appointment "${a.label}" could not be noted` });
      } else if (a.type === "cancel") {
        const needle = a.label.toLowerCase();
        const hit = state.appointments.find((x) => x.label.toLowerCase().includes(needle) || needle.includes(x.label.toLowerCase()));
        if (hit) { state = Object.assign(clone(state), { appointments: state.appointments.filter((x) => x.id !== hit.id) }); }
        results.push({ type: a.type, ok: !!hit, text: hit ? `cancelled: ${hit.label}` : `no appointment matches "${a.label}"` });
      } else if (a.type === "holiday" || a.type === "sick") {
        const dayStart = dayIndex(clockMs) * DAY;
        const fromMs = a.fromMs !== undefined ? a.fromMs : a.type === "sick" ? dayStart : dayStart + DAY;
        const entry = { fromMs, toMs: fromMs + a.days * DAY, reason: a.type === "sick" ? "sick" : "holiday" };
        const s = clone(state);
        s.leave = s.leave.concat(entry).sort((x, y) => x.fromMs - y.fromMs).slice(-ROUTINE_MAX_LEAVE);
        state = s;
        results.push({ type: a.type, ok: true, text: `${entry.reason} for ${a.days} day${a.days > 1 ? "s" : ""}` });
      } else if (a.type === "new_job" || a.type === "quit") {
        const job = a.type === "quit" ? "none" : a.job;
        if (job === (state.job ? state.job.id : "none") && !a.title && !a.workplace) { results.push({ type: a.type, ok: false, text: "that is already the hero's situation" }); continue; }
        const fresh = generate(ctx.rng, { job, means: ctx.means, year: ctx.year, age: ctx.age, wakeHour: ctx.wakeHour, pay: ctx.pay, title: a.title, workplace: a.workplace });
        const s = clone(state);
        s.job = fresh.job;
        s.noJob = fresh.noJob;
        s.sleep = fresh.sleep;
        s.seen = {};
        s.strikes = [];
        s.recurring = state.recurring.filter((c) => c.id !== "daily_life").concat(fresh.recurring.filter((c) => c.id === "daily_life"));
        state = s;
        jobChange = { job };
        results.push({ type: a.type, ok: true, text: job === "none" ? "the hero has no regular job any more" : `the hero is now ${s.job.title} at ${s.job.workplace}` });
      }
    }
    return { state, results, jobChange };
  }

  // ---- Missed duties (R3) ----

  const sig = (text) => String(text || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length >= 4 && !["the", "with", "that", "this"].includes(w));
  const sameName = (a, b) => { const x = sig(a); const y = sig(b); return x.some((w) => y.includes(w)); };

  // Is the hero at the place of this block, at one of the given places ({ kind, name })?
  function present(state, block, places) {
    for (const p of places) {
      if (!p) continue;
      if (block.kind === "work") {
        const job = state.job;
        if (p.kind === "work" || (job && job.kind === "shop" && p.kind === "shop") || (job && sameName(p.name, job.workplace))) return true;
      } else if (block.place && (sameName(p.name, block.place) || p.name === block.place)) return true;
    }
    return false;
  }

  // Settles the interval of a turn: marks the duties the hero attended (the places at the start and at the end of the turn), and
  // reports the ones that ended during the turn without the hero. Only work and placed appointments are judged.
  //   Returns { state, missed: [{ kind, label, startMs, endMs, id?, hours }], kept: n }.
  function settle(state0, fromMs, toMs, places) {
    if (!(toMs > fromMs)) return { state: state0, missed: [], kept: 0 };
    const state = clone(state0);
    state.seen = state.seen || {};
    state.strikes = (state.strikes || []).filter((t) => t > toMs - 30 * DAY);
    const missed = [];
    let kept = 0;
    const last = dayIndex(toMs);
    for (let d = Math.max(dayIndex(fromMs), last - 14); d <= last; d++) {
      for (const b of dayBlocks(state, d * DAY)) {
        if (b.kind !== "work" && b.kind !== "appointment") continue;
        if (b.kind === "appointment" && !b.place) continue;
        const startMs = d * DAY + b.from * 60000;
        const endMs = d * DAY + b.to * 60000;
        const key = b.kind === "appointment" ? `appt:${b.id}` : `${d}:${b.from}`;
        if (startMs < toMs && endMs > fromMs && present(state, b, places)) state.seen[key] = 1;
        if (endMs > fromMs && endMs <= toMs) {
          if (state.seen[key]) kept++;
          else {
            missed.push({ kind: b.kind, label: b.label, startMs, endMs, id: b.id || null, hours: (b.to - b.from) / 60 });
            if (b.kind === "work") state.strikes.push(endMs);
          }
          delete state.seen[key];
        }
      }
    }
    for (const k of Object.keys(state.seen)) if (/^\d+:/.test(k) && Number(k.split(":")[0]) < last - 20) delete state.seen[k];
    return { state, missed, kept };
  }

  // Hours of work a week, and the pay lost for `hours` of a weekly-paid job (cents of the weekly pay `weeklyCents`). 0 for a monthly pay.
  function weeklyHours(state) {
    return state.job ? state.job.hours.reduce((n, h) => n + h.days.length * (toMin(h.to) - toMin(h.from)) / 60, 0) : 0;
  }

  // ---- Text ----

  const hm = (m) => { const n = Math.max(0, Math.round(m)); return n >= 120 ? `${Math.floor(n / 60)} h${n % 60 ? " " + String(n % 60).padStart(2, "0") : ""}` : `${n} min`; };

  // "shop assistant at the shop, Mon, Tue, Thu 08:00–16:30; Fri, Sat 12:00–20:30" and similar, for the panel and the prompt.
  function jobLine(state) {
    const j = state.job;
    if (!j) return state.noJob ? `No regular job: ${state.noJob}.` : "No regular job.";
    const hours = j.hours.map((h) => `${dayText(h.days)} ${h.from}–${h.to}`).join("; ");
    return `${j.title} at ${j.workplace}: ${hours}${j.commute ? `, about ${j.commute} min each way` : ""}.`;
  }

  // The routine block of the prompt: facts, never numbers of the engine. Empty if there is nothing to say.
  function toPrompt(state, ms, info) {
    if (!state) return [];
    const now = at(state, ms);
    const lines = ["# Routine of the hero", jobLine(state)];
    const rest = state.recurring.filter((c) => c.id !== "daily_life");
    for (const c of rest) lines.push(`Regular: ${c.label}, ${dayText(c.days)} ${c.from}–${c.to}.`);
    lines.push(`Sleeps about ${state.sleep.bed} to ${state.sleep.wake}.`);
    const status = now.state === "free" ? "free" : now.state === "sleep" ? "usually asleep at this hour" : now.label;
    lines.push(`Right now (by the routine): ${status}${now.leave ? ` (leave: ${now.leave})` : ""}.`);
    if (now.next) {
      const n = now.next;
      lines.push(`Next: ${n.label} in ${hm(n.inMin)}${n.kind === "work" && state.job && state.job.commute ? ` (leave home in about ${hm(Math.max(0, n.leaveInMin))})` : ""}.`);
    }
    const soon = state.appointments.filter((a) => a.startMs > ms && a.startMs < ms + 7 * DAY).slice(0, 5);
    for (const a of soon) { const f = Clock.format(a.startMs); lines.push(`Appointment: ${a.label}${a.withName ? " with " + a.withName : ""}${a.place ? " at " + a.place : ""}, ${f.weekday} ${f.time}.`); }
    const strikes = (state.strikes || []).filter((t) => t > ms - 30 * DAY).length;
    if (state.job && strikes >= 2) lines.push(`The hero has missed work ${strikes} times in the last month: the employer has noticed${strikes >= 3 ? " and a warning, or worse, is likely" : ""}.`);
    const missedLines = (info && info.missed) || [];
    if (missedLines.length) lines.push("Since the last turn the hero did not show up for: " + missedLines.join("; ") + ". The people concerned notice and react when it fits the story (a call, a message, a remark, pay held back); do not narrate it twice.");
    for (const n of (info && info.notes) || []) lines.push(n);
    lines.push("The routine is what is expected of the hero, not what happens: the hero may ignore it. If the player does, narrate the consequences (a boss who calls, a friend left waiting), never a refusal. Do not recite the routine every turn.");
    return lines;
  }

  // ---- Panel ----

  // The "Money & routine" panel, as phrases: { job, status, next, regular: [text], week: [{ label, today, pay, leave, items: [text] }] }.
  function panel(state, ms) {
    if (!state) return null;
    const now = at(state, ms);
    const status = now.state === "free" ? "Free for now" : now.state === "sleep" ? "Night: usually asleep" : now.label.charAt(0).toUpperCase() + now.label.slice(1);
    const nxt = now.next ? `${now.next.label.charAt(0).toUpperCase() + now.next.label.slice(1)}, in ${hm(now.next.inMin)}` : null;
    const regular = state.recurring.filter((c) => c.id !== "daily_life").map((c) => `${c.label}: ${dayText(c.days)} ${c.from}–${c.to}`);
    if (state.noJob && !state.recurring.some((c) => c.id === "daily_life")) regular.unshift(state.noJob.charAt(0).toUpperCase() + state.noJob.slice(1));
    return {
      job: jobLine(state), status, next: nxt, regular, sleep: `${state.sleep.bed} to ${state.sleep.wake}`,
      week: week(state, ms, 7).map((d) => {
        return { label: `${d.weekday} ${new Date(d.dayMs).getUTCDate()}`, today: d.today, pay: d.pay, leave: d.leave, items: d.blocks.map((b) => `${toText(b.from)}–${toText(b.to)} ${b.label}`) };
      }),
    };
  }

  // Footer field and its rules, for the prompt.
  const jsonFields = ', "routine": [{"type": "appointment", "label": "<text>", "start": "YYYY-MM-DDTHH:mm", "place": "<text>"}]';
  const formatLines = [
    "- routine: only changes of the hero's agenda, [] if none (at most " + MAX_ACTIONS + "). { \"type\": \"appointment\", \"label\", \"start\" (a future date and time), \"durationMin\", \"kind\" (" + ROUTINE_APPOINTMENT_KINDS.join(", ") + "), \"place\", \"with\" } when a meeting, a visit or a date is agreed for later; { \"type\": \"cancel\", \"label\" } only when the appointment is explicitly called off (never for one that was merely forgotten or missed); { \"type\": \"holiday\", \"days\", \"from\" (a date, default: tomorrow) } and { \"type\": \"sick\", \"days\", \"from\" (a date, default: today) } when the hero takes leave or falls ill (days counts the days off, the first one included); { \"type\": \"new_job\", \"job\" (office = desk or professional work; manual = physical or trade work; retail = shop, bar, restaurant, hotel or other service on the floor; student; none), \"title\", \"workplace\" } and { \"type\": \"quit\" } when the hero's work really changes: a new job counts as soon as the hero starts or is hired for it, even after a time skip. Do not report the usual routine.",
  ];

  // ---- Persistence ----

  // Reads a stored routine tolerantly; null when it cannot be used.
  function sanitize(raw) {
    if (!raw || typeof raw !== "object") return null;
    const okTime = (t) => toMin(t) !== null;
    const okDays = (d) => Array.isArray(d) && d.length > 0 && d.every((x) => Number.isInteger(x) && x >= 0 && x <= 6);
    const block = (b) => b && okDays(b.days) && okTime(b.from) && okTime(b.to) && toMin(b.from) < toMin(b.to);
    const state = { version: 1, job: null, noJob: cleanLabel(raw.noJob, 80), recurring: [], appointments: [], leave: [], sleep: null, seen: {}, strikes: [] };
    if (raw.seen && typeof raw.seen === "object" && !Array.isArray(raw.seen)) for (const k of Object.keys(raw.seen).slice(0, 60)) if (/^(\d+:\d+|appt:[\w:-]{1,40})$/.test(k)) state.seen[k] = 1;
    if (Array.isArray(raw.strikes)) state.strikes = raw.strikes.filter((t) => Number.isFinite(t) && Math.abs(t) < 1e15).slice(-30).map(Math.round);
    const j = raw.job;
    if (j && typeof j === "object") {
      const def = ROUTINE_JOBS[j.id];
      const hours = Array.isArray(j.hours) ? j.hours.filter(block).map((b) => ({ days: [...new Set(b.days)], from: b.from, to: b.to })) : [];
      if (def && hours.length && cleanLabel(j.title, 60) && cleanLabel(j.workplace, 60)) {
        state.job = {
          id: j.id, kind: def.kind, title: cleanLabel(j.title, 60), workplace: cleanLabel(j.workplace, 60), register: CLOTHING_REGISTERS.includes(j.register) ? j.register : def.register,
          commute: Number.isFinite(j.commute) ? clamp(Math.round(j.commute), 0, 180) : 20, hours, learning: !!def.learning,
          pay: j.pay && ["month", "week"].includes(j.pay.every) && Number.isFinite(j.pay.day) ? { every: j.pay.every, day: clamp(Math.round(j.pay.day), 1, 31) } : { every: "month", day: 25 },
        };
      }
    }
    if (Array.isArray(raw.recurring)) {
      for (const c of raw.recurring.slice(0, 12)) {
        if (!c || !block({ days: c.days, from: c.from, to: c.to }) || !cleanLabel(c.label, 80)) continue;
        state.recurring.push({ id: cleanLabel(c.id, 30) || "regular", label: cleanLabel(c.label, 80), kind: ROUTINE_APPOINTMENT_KINDS.includes(c.kind) ? c.kind : "other", days: [...new Set(c.days)], from: c.from, to: c.to, place: cleanLabel(c.place, 60) });
      }
    }
    if (Array.isArray(raw.appointments)) {
      for (const a of raw.appointments.slice(0, ROUTINE_MAX_APPOINTMENTS)) { const c = cleanAppointment(a); if (c) state.appointments.push(c); }
    }
    if (Array.isArray(raw.leave)) {
      for (const l of raw.leave.slice(0, ROUTINE_MAX_LEAVE)) {
        if (l && Number.isFinite(l.fromMs) && Number.isFinite(l.toMs) && l.toMs > l.fromMs) state.leave.push({ fromMs: Math.round(l.fromMs), toMs: Math.round(l.toMs), reason: cleanLabel(l.reason, 40) || "leave" });
      }
    }
    const s = raw.sleep;
    state.sleep = s && okTime(s.bed) && okTime(s.wake) ? { bed: s.bed, wake: s.wake } : { bed: "23:00", wake: "07:00" };
    return state;
  }

  return { generate, at, next, alarm, panel, week, parseActions, applyActions, settle, weeklyHours, jsonFields, formatLines, dayBlocks, addAppointment, prune, toPrompt, jobLine, dayText, sanitize, toMin, toText, hm };
})();
