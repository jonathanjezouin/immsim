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
    const state = { version: 1, job: null, noJob: null, recurring: [], appointments: [], leave: [], sleep: null };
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
  function toPrompt(state, ms) {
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

  // ---- Persistence ----

  // Reads a stored routine tolerantly; null when it cannot be used.
  function sanitize(raw) {
    if (!raw || typeof raw !== "object") return null;
    const okTime = (t) => toMin(t) !== null;
    const okDays = (d) => Array.isArray(d) && d.length > 0 && d.every((x) => Number.isInteger(x) && x >= 0 && x <= 6);
    const block = (b) => b && okDays(b.days) && okTime(b.from) && okTime(b.to) && toMin(b.from) < toMin(b.to);
    const state = { version: 1, job: null, noJob: cleanLabel(raw.noJob, 80), recurring: [], appointments: [], leave: [], sleep: null };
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

  return { generate, at, next, alarm, panel, week, dayBlocks, addAppointment, prune, toPrompt, jobLine, dayText, sanitize, toMin, toText, hm };
})();
