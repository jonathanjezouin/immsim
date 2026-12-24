// Simulation engine: hidden traits, needs, time, verdict on an action. Mood: src/sim-mood.js.
// Plain script loaded by index.html; its functions are global. Lists: src/sim-catalog.js.
//
// The app computes and decides; the AI spots facts (with a quote) and narrates.
// Nothing here calls the AI or the page: every function works on the "sim" object,
// saved with the story as lifeSim. Times (t) are story times in milliseconds.

const SIM_MIN_POOL = 6;       // hidden traits accepted by the player: fewer would spoil the surprise
const SIM_CLUE_GAP_H = 2;     // two clues count twice only if they come from different moments
const SIM_MINUTES = {talk: 3, wait: 5, move: 10, cook: 20, rest: 20, study: 30, sport: 30, work: 60, other: 5}; // least time a turn takes
const SIM_NEED_LOW = 25, SIM_NEED_CRIT = 10; // a need lacks, then is at its lowest (%)
const SIM_LEVELS = {soft: 0.7, normal: 1, hard: 1.3}; // how hard bad things hit
// What goes back when a reading is cancelled. Settings (needs, level...) are not in it.
const SIM_LIVE = ["hero", "aims", "npcs", "mood", "effects", "before", "habits", "eventAt", "eventTurn", "turn", "born", "tour", "plans", "move", "hook", "taste", "at", "struggles", "pending", "scene", "denied", "started", "moves", "budgeted"];

function simRandom() { return (window.simRng || Math.random)(); }
function simPick(list) { return list[Math.floor(simRandom() * list.length)]; }
function simClamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
function simNum(v, min, max, fallback) { v = Number(v); return Number.isFinite(v) ? simClamp(v, min, max) : fallback; }
function simText(v, n) { return (v ?? "").toString().replace(/[<>{}\[\]\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, n); }
function simId(v) { return (v ?? "").toString().replace(/[^\w-]/g, "").slice(0, 20); } // ids go into onclick="..."
function simClone(v) { return JSON.parse(JSON.stringify(v ?? null)); }
function simOneOf(v, list, fallback) { return list.includes(v) ? v : fallback; }

// ── Saved data ──
function normalizeSimNeed(n) {
  n = n && typeof n === "object" ? n : {};
  let name = simText(n.name, 30).replace(/[:;%\d]/g, " ").replace(/\s+/g, " ").trim();
  // Before v2.23.0: a strength from 0 to 3.
  let force = simOneOf(n.mood, [0, 1, 2, 3], 2), bad = Math.round(simNum(n.bad, 0, 40, [0, 3, 5, 8][force])), worse = Math.max(bad, Math.round(simNum(n.worse, 0, 40, [0, 8, 12, 20][force])));
  return {
    id: simId(n.id) || "n" + Math.floor(Math.random() * 1e9).toString(36), name,
    hours: simNum(n.hours, 0.5, 8760, 24),                             // from 100 to 0 %
    refill: simOneOf(n.refill, ["dose", "hours", "sleep"], "dose"),    // one act, a lasting activity, or sleep
    act: simText(n.act, 60), dose: simNum(n.dose, 1, 100, 50), full: simNum(n.full, 0.25, 8760, 8),
    asleep: simOneOf(n.asleep, ["same", "slow", "stop"], "slow"),
    low: SIM_NEED_LOW, crit: SIM_NEED_CRIT, bad, worse,                // points of mood lost when it lacks, then at its lowest
    dice: worse >= 10 ? 1 : 0,                                         // for other people only (src/sim-crew.js)
    zero: simText(n.zero, 160), start: simNum(n.start, 0, 100, 100),
    npc: !!n.npc,                                                      // also followed for other people (src/sim-crew.js)
  };
}

function normalizeSimEntry(e) {
  let clues = (Array.isArray(e.clues) ? e.clues : []).slice(-4).map(c => ({q: simText(c?.q, 160), t: Number(c?.t) || 0}));
  return {...e, state: simOneOf(e.state, ["known", "hidden", "suspected", "found"], "hidden"), clues};
}

// hasStory: a story already under way starts without the simulation, a new one with it.
function normalizeLifeSim(raw, hasStory) {
  let r = raw && typeof raw === "object" ? simClone(raw) : {}, before = window.simCustomScope;
  let custom = window.simCustomScope = normalizeSimCustom(r); // its own traits are known while it is read
  try {
    let sim = {...buildLifeSim(r, !!raw, hasStory), ...custom};
    // Before v2.21.0 a trait without opposite could be marked as fought, and nothing moved.
    for(let x of sim.hero.traits) if(x.stance === "fight" && !sim.struggles.some(s => s.from === x.id)) sim.struggles.push({from: x.id, stage: 0, points: 0, t: 0});
    return sim;
  }
  finally { window.simCustomScope = before; }
}
function buildLifeSim(r, raw, hasStory) {
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object");
  let traits = v => list(v).filter(x => simTrait(x.id)).map(normalizeSimEntry);
  let needs = list(r.needs).map(normalizeSimNeed).filter(n => n.name).slice(0, 12);
  let person = n => ({name: simText(n.name, 60), gender: simOneOf(n.gender, ["f", "m", "x"], ""), trust: simNum(n.trust, 0, 100, 35), away: !!n.away, traits: traits(n.traits), ...normalizeSimWill(n), ...normalizeSimCrew(n)});
  let npcs = {};
  for(let [key, n] of Object.entries(r.npcs && typeof r.npcs === "object" ? r.npcs : {})) if(n && typeof n === "object") npcs[key] = person(n);
  return {
    v: 1, on: raw ? !!r.on : !hasStory, legacy: !!r.legacy, wardrobe: !!r.wardrobe, started: !!r.started, level: simOneOf(r.level, Object.keys(SIM_LEVELS), "normal"),
    heroPick: simCompatibleTraits((Array.isArray(r.heroPick) ? r.heroPick : []).filter(simTrait)).slice(0, 3),
    aimsPick: (Array.isArray(r.aimsPick) ? r.aimsPick : []).filter(simAimInfo).slice(0, 1),
    pool: Array.isArray(r.pool) ? [...new Set(r.pool)].filter(id => simTrait(id) && simTrait(id).family !== "drive") : null,
    needs,
    // Traits written in the player's own words, and those of the list they contradict (src/sim-story.js).
    own: list(r.own).map(o => ({key: normalizeForMatch(o.key), against: [...new Set(Array.isArray(o.against) ? o.against : [])].filter(simTrait), hand: !!o.hand})).filter(o => o.key).slice(-60),
    // People the player took off the Cast page: never added again by the AI, can be put back.
    removed: list(r.removed).map(p => ({name: simText(p.name, 60), text: (p.text ?? "").toString().slice(0, 4000), npc: p.npc && typeof p.npc === "object" ? person(p.npc) : null})).filter(p => p.name && p.text).slice(-40),
    bonds: list(r.bonds).filter(b => simBondInfo(b.kind) && needs.some(n => n.id === b.need)).map(b => ({...normalizeSimEntry(b), maybe: !!b.maybe, active: b.active !== false})),
    skills: normalizeSimSkills(list(r.skills)), npcSkills: normalizeSimNpcSkills(list(r.npcSkills)),
    body: normalizeSimBody(r.body), marks: normalizeSimMarks(list(r.marks)), things: normalizeSimThings(list(r.things)),
    scene: normalizeSimScene(r.scene), denied: (Array.isArray(r.denied) ? r.denied : []).map(x => simText(x, 60)).filter(Boolean).slice(0, 5),
    projects: list(r.projects).map(p => ({id: simId(p.id) || "p" + Math.floor(Math.random() * 1e9).toString(36), name: simText(p.name, 60), sessions: Math.round(simNum(p.sessions, 1, 1000, 20)), done: Math.round(simNum(p.done, 0, 1000, 0)), last: Number(p.last) || 0, aim: simAimInfo(p.aim) ? p.aim : "", ...normalizeSimWork(p)})).filter(p => p.name).slice(-12),
    places: normalizeSimPlaces(list(r.places)), noPlaces: (Array.isArray(r.noPlaces) ? r.noPlaces : []).map(x => simText(x, 60)).filter(Boolean).slice(-20), at: simId(r.at),
    ...normalizeSimWorld(r),
    hero: {gender: simOneOf(r.hero?.gender, ["f", "m", "x"], ""), traits: traits(r.hero?.traits)},
    aims: list(r.aims).filter(a => simAimInfo(a.id)).map(a => ({id: a.id, state: normalizeSimEntry(a).state, clues: normalizeSimEntry(a).clues, progress: simNum(a.progress, 0, 100, 0), goal: normalizeSimGoal(a.goal), done: !!a.done})).slice(0, 12),
    npcs,
    mood: Math.round(simNum(r.mood, 0, 100, SIM_BASE)), before: Math.round(simNum(r.before, 0, 100, SIM_BASE)),
    effects: Array.isArray(r.effects) ? list(r.effects).map(normalizeSimEffect).slice(-40) : convertSimCauses(list(r.causes), needs, list(r.things)),
    rules: normalizeSimRules(list(r.rules)), fixes: normalizeSimFixes(r.fixes), ...normalizeSimBudget(r),
    habits: r.habits && typeof r.habits === "object" ? r.habits : {},
    eventAt: Number(r.eventAt) || 0,
    struggles: list(r.struggles).filter(s => simTrait(s.from)).map(s => ({from: s.from, stage: Math.round(simNum(s.stage, 0, SIM_FADES.length - 2, 0)), points: Math.round(simNum(s.points, -3, 3, 0)), t: Number(s.t) || 0})),
    pending: r.pending && typeof r.pending === "object" ? {price: simNum(r.pending.price, 0, 100, 0), hours: simNum(r.pending.hours, 0, 200, 0), what: simText(r.pending.what, 60), talk: normalizeSimTalk(r.pending.talk)} : null,
  };
}

function simSnapshot(sim) {
  let s = Object.fromEntries(SIM_LIVE.map(k => [k, simClone(sim[k])]));
  s.bonds = sim.bonds.map(b => ({need: b.need, kind: b.kind, state: b.state, clues: simClone(b.clues)}));
  s.skills = simClone(sim.skills);
  s.marks = simClone(sim.marks);
  s.body = simClone(sim.body);
  s.projects = sim.projects.map(p => ({id: p.id, done: p.done, last: p.last, ...(p.place ? {applied: p.applied} : {})}));
  s.places = simClone(sim.places);
  s.threads = simClone(sim.threads);
  for(let k of ["dues", "jobs", "asks"]) s[k] = simClone(sim[k]);
  return s;
}

// Puts the live part back. What the player decided since (settings, stance on a trait) stays.
function simRestore(sim, snap) {
  if(!snap || typeof snap !== "object") return;
  let people = sim.npcs, goals = sim.aims.filter(a => a.goal), stances = sim.hero.traits.filter(t => t.stance), drawn = sim.hero.traits.filter(t => t.hand), struggles = sim.struggles, gender = sim.hero.gender;
  for(let k of SIM_LIVE) if(snap[k] !== undefined) sim[k] = simClone(snap[k]);
  if(gender) sim.hero.gender = gender;
  for(let a of goals) { let now = sim.aims.find(x => x.id === a.id); if(now) now.goal = a.goal; }
  dropSimUnknownTraits(sim); // deleted since by the player
  keepSimCrewByHand(sim, people);
  for(let x of drawn) if(!sim.hero.traits.some(t => t.id === x.id || simTraitsClash(t.id, x.id))) sim.hero.traits.push({id: x.id, state: "hidden", clues: [], hand: true});
  for(let old of stances) {
    let t = sim.hero.traits.find(x => x.id === old.id && ["known", "found"].includes(x.state));
    if(!t) continue;
    t.stance = old.stance;
    let s = struggles.find(x => x.from === t.id);
    if(old.stance === "fight" && s && !sim.struggles.some(x => x.from === t.id)) sim.struggles.push({...s, stage: 0, points: 0});
  }
  for(let b of sim.bonds) { let o = (snap.bonds || []).find(x => x.need === b.need && x.kind === b.kind); if(o) { b.state = o.state; b.clues = simClone(o.clues) || []; } }
  sim.skills = simRestoreList(sim.skills, snap.skills);
  sim.marks = simRestoreList(sim.marks, snap.marks);
  if(snap.body !== undefined && (sim.body?.rev || 0) === (snap.body?.rev || 0)) sim.body = simClone(snap.body);
  for(let p of sim.projects) { let o = (snap.projects || []).find(x => x.id === p.id); if(o) { p.done = o.done; p.last = o.last; if(p.place) p.applied = !!o.applied; } }
  sim.places = simRestoreList(sim.places, snap.places).filter(p => !sim.noPlaces.includes(p.name));
  sim.threads = simRestoreList(sim.threads, snap.threads);
  restoreSimBudget(sim, snap);
}

// ── Drawing people ──
// A trait that fits: accepted family, not already there, not incompatible with one already there.
function simDrawTrait(have, families, allowed) {
  let ok = getSimTraits().filter(t => families.includes(t.family) && (!allowed || allowed.includes(t.id)) && !have.some(id => id === t.id || simTraitsClash(id, t.id)));
  return ok.length ? simPick(ok).id : "";
}

function getSimHiddenPool(sim) { return sim.pool && sim.pool.length >= SIM_MIN_POOL ? sim.pool : getSimTraits().map(t => t.id); }

// not: traits that contradict their own words. Traits already written by the player on the page (they are never replaced).
function simDrawHero(sim, hasOwnWords, not = []) {
  if(sim.started) return;
  let have = () => sim.hero.traits.map(t => t.id);
  let add = (id, state) => { if(id && !have().includes(id) && !not.includes(id)) sim.hero.traits.push({id, state, clues: []}); };
  for(let id of sim.heroPick) if(!have().some(x => simTraitsClash(x, id))) add(id, "known");
  if(!hasOwnWords) while(have().length < 3) add(simDrawTrait(have(), ["temper", "social", "value"]), "known");
  let pool = getSimHiddenPool(sim).filter(id => !not.includes(id));
  let all = getSimHeroFamilies();
  add(simDrawTrait(have(), ["flaw"], pool) || simDrawTrait(have(), all, pool), "hidden");
  add(simDrawTrait(have(), all, pool), "hidden");
  let aims = [...sim.aimsPick];
  while(aims.length < 2) { let a = simPick(SIM_AIMS).id; if(!aims.includes(a)) aims.push(a); }
  sim.aims = aims.map((id, i) => ({id, state: i ? "hidden" : "known", progress: 0, clues: [], goal: null, done: false}));
  let maybe = sim.bonds.filter(b => b.maybe);
  for(let b of maybe) b.active = false;
  if(maybe.length && sim.bonds.filter(b => b.active).length < 2) { let b = simPick(maybe); b.active = true; b.state = "hidden"; }
  sim.started = true;
}

function simNpcKey(name) { return normalizeForMatch(name); }

// hint: what the first scene shows {shown:[id], not:[id], close:0-3, quote}
function simDrawNpc(sim, name, hint, t) {
  let key = simNpcKey(name);
  if(!key || sim.npcs[key]) return sim.npcs[key] || null;
  hint = hint || {};
  let ids = v => (Array.isArray(v) ? v : []).filter(simTrait);
  let shown = simCompatibleTraits(ids(hint.shown).filter(id => !ids(hint.not).includes(id))).slice(0, 2);
  let not = [...ids(hint.not), ...shown.flatMap(simClashesOf)];
  let npc = {name: simText(name, 60), gender: simOneOf(hint.gender, ["f", "m", "x"], ""), trust: [22, 38, 58, 74][Math.round(simNum(hint.close, 0, 3, 0))], traits: [], ...normalizeSimWill({}), ...normalizeSimCrew({})};
  for(let family of ["temper", "social", "value", "drive", "flaw", ...getSimCustomScope().customFamilies?.filter(f => f.all).map(f => f.id) || []]) {
    let seen = shown.find(id => simTrait(id).family === family);
    let allowed = getSimTraits().map(x => x.id).filter(id => !not.includes(id));
    let id = seen || simDrawTrait(npc.traits.map(x => x.id), [family], allowed);
    if(id) npc.traits.push({id, state: seen ? "suspected" : "hidden", clues: seen ? [{q: simText(hint.quote, 160), t}] : []});
  }
  // Clearly shown, from a category that does not concern everyone.
  for(let id of shown) if(!npc.traits.some(x => x.id === id) && (getSimCustomScope().customFamilies || []).some(f => f.id === simTrait(id).family) && !npc.traits.some(x => simTraitsClash(x.id, id))) npc.traits.push({id, state: "suspected", clues: [{q: simText(hint.quote, 160), t}]});
  // A front: the person seems the opposite of what they are, until someone gets close.
  let real = npc.traits.find(x => ["social", "value"].includes(simTrait(x.id).family) && x.state === "hidden" && simTrait(x.id).opposite);
  if(real && simRandom() < 0.3) npc.traits.push({id: simTrait(real.id).opposite, state: "hidden", clues: [], frontOf: real.id});
  sim.npcs[key] = npc;
  return npc;
}

// ── Discovery ──
// hidden -> suspected -> found. deep: too early for certainty (someone's flaw, seen by a stranger).
// Returns the new state when it changed, else "".
function simAddClue(entry, quote, t, strong, deep) {
  if(!["hidden", "suspected"].includes(entry.state)) return "";
  let last = entry.clues.at(-1);
  if(last && !strong && t - last.t < SIM_CLUE_GAP_H * 3600000) return "";
  if(entry.clues.some(c => normalizeForMatch(c.q) === normalizeForMatch(quote))) return "";
  entry.clues.push({q: simText(quote, 160), t});
  entry.clues = entry.clues.slice(-4);
  let before = entry.state;
  entry.state = !deep && (entry.clues.length >= 3 || (strong && entry.clues.length >= 2)) ? "found" : "suspected";
  return entry.state === before ? "" : entry.state;
}

function simIsDeep(npc, id) {
  let family = simTrait(id)?.family;
  return (family === "drive" && npc.trust < 45) || (family === "flaw" && npc.trust < 58);
}

// ── Needs ──
function findSimNeed(sim, name) { let w = normalizeForMatch(name); return w ? sim.needs.find(n => normalizeForMatch(n.name) === w) || null : null; }

// Points of % per hour.
function simNeedRate(need, asleep) {
  if(asleep && need.refill === "sleep") return 100 / need.full;
  return -100 / need.hours * (asleep ? {same: 1, slow: 0.5, stop: 0}[need.asleep] : 1);
}

// "Faim 60% ; Sang 40%" after some hours. Names that are not needs of the story are left as they are.
function tickSimNeedsLine(sim, value, hours, asleep, endMs) {
  return (value || "").split(";").map(s => s.trim()).filter(Boolean).map(seg => {
    let m = seg.match(/^([^%]*?)[\s:]*(\d{1,3})\s*%(.*)$/), need = m && findSimNeed(sim, m[1]);
    if(!need) return seg;
    let rate = simNeedRate(need, asleep), end = endMs / 3600000;
    // Rounded from a fixed origin: many short turns lose exactly as much as a long one.
    let v = simClamp(Number(m[2]) + Math.round(rate * end) - Math.round(rate * (end - hours)), 0, 100);
    return `${m[1].trim()} ${v}%${m[3]}`;
  }).join(" ; ");
}

function getSimNeedValues(sim, line) {
  let out = {};
  for(let seg of (line || "").split(";")) {
    let m = seg.match(/^([^%]*?)[\s:]*(\d{1,3})\s*%/), need = m && findSimNeed(sim, m[1]);
    if(need) out[need.id] = simClamp(Number(m[2]), 0, 100);
  }
  return out;
}

function writeSimNeedValues(sim, values) { return sim.needs.map(n => `${n.name} ${Math.round(values[n.id] ?? n.start)}%`).join(" ; "); }

// One act that fills a need. Returns the new value.
function simFillNeed(sim, need, dose, minutes, value, t) {
  let scale = {small: 0.5, normal: 1, big: 1.5}[dose] ?? 1;
  let gain = need.refill === "dose" ? need.dose * scale : 100 / need.full * simClamp(minutes || 0, 0, 1440) / 60;
  if(need.refill === "sleep") return value; // sleep is counted by the clock
  let over = value + gain - 100, name = need.act || need.name;
  let feel = (key, d, h, w, later = 0) => addSimEffect(sim, {key: key + ":" + need.id, cat: "rules", d: simRound(d), h, w, t: t + later * 3600000});
  if(need.refill === "dose" && over > 25) feel("over", -3, 4, simT("Trop : ", "Too much: ") + name.toLowerCase());
  for(let b of sim.bonds.filter(b => b.active && b.need === need.id)) {
    let seen = b.state === "known" || b.state === "found", label = `${name} (${simT(simBondInfo(b.kind).fr, simBondInfo(b.kind).en).toLowerCase()})`;
    let say = (d, h, later) => { let e = feel("bond" + (later ? "2" : ""), d, h, seen ? label : simSomethingElse(d), later); if(e) e.secret = !seen; }, habit = () => simHabit(sim, "b:" + need.id, t);
    if(b.kind === "comfort") say(7 * habit(), 6);
    if(b.kind === "control") say(-6, 12);
    if(b.kind === "pride" && (dose === "big" || over > 0)) say(7 * habit(), 8);
    if(b.kind === "guilt") { say(3, 3); say(-6, 12, 3); }
    if(b.kind === "aversion") say(-4, 4);
  }
  return simClamp(value + gain, 0, 100);
}

// Time passes: needs empty or fill, places wear out, sleep clears efforts twice as fast.
// values: need id -> % at the start. Returns those at the end. Mood is computed afterwards (updateSimMood).
function simAdvance(sim, startMs, awakeMin, asleepMin, values) {
  let v = {...values}, end = startMs + (awakeMin + asleepMin) * 60000;
  for(let n of sim.needs) if(v[n.id] !== undefined) for(let [asleep, min] of [[false, awakeMin], [true, asleepMin]]) v[n.id] = simClamp(v[n.id] + simNeedRate(n, asleep) * min / 60, 0, 100);
  if(asleepMin) for(let e of sim.effects) if(e.cat === "effort") e.t -= asleepMin * 60000;
  sim.effects = sim.effects.filter(e => end - e.t < e.h * 3600000);
  simAdvancePlaces(sim, startMs, awakeMin + asleepMin);
  return v;
}

// ── Long projects ──
// A session of a long project: nothing now, everything at its stages. At most one per half day.
function simProjectSession(sim, id, t) {
  let p = sim.projects.find(x => x.id === id);
  if(!p || p.end || p.done >= p.sessions || (p.last && t - p.last < 6 * 3600000)) return "";
  let stage = n => Math.floor(n / p.sessions * 4 + 1e-9);
  let before = stage(p.done);
  p.done++;
  p.last = t;
  if(p.place && p.done >= p.sessions) applySimWork(sim, p);
  let now = stage(p.done);
  if(now === before) return "";
  simFeel(sim, "achievement", now === 4 ? 3 : 2, p.name, t);
  if(p.aim) simAimStep(sim, p.aim, now === 4 ? 3 : 2, p.name, t);
  return now === 4 ? "done" : "stage";
}

// ── Verdict on an action ──
// judged: {effort 0-3, nature, label, target, ask, size 1-3, skill} from the fate judge. The app sets price and odds.
// sim.mood must be up to date. ok: false = too hard today.
function simVerdict(sim, judged, t, opts) {
  let j = judged && typeof judged === "object" ? judged : {};
  let nature = simOneOf(j.nature, SIM_NATURES, "none"), effort = Math.round(simNum(j.effort, 0, 3, 0));
  let open = 0, secret = 0;
  for(let tr of sim.hero.traits) {
    let b = simTrait(tr.id).bent[nature] || 0;
    if(b > 0 && tr.stance === "accept") b /= 2;
    if(tr.state === "hidden" || tr.state === "suspected") secret += b; else open += b;
  }
  let cost = getSimEffort(sim, effort, simClamp(1 + 0.25 * (open + secret), 0.4, 2.2)), price = cost.price;
  let dice = getSimMoodDice(sim.mood), reasons = [];
  if(dice) reasons.push(dice < 0 ? simT("moral bas (plus dur)", "low mood (harder)") : simT("bon moral (plus facile)", "good mood (easier)"));
  let help = getSimSkillHelp(sim, j.skill, t);
  if(help) { dice += help.bonus; reasons.unshift(help.reason); }
  let foe = getSimFoe(sim, j, t || 0);
  if(foe) { dice += foe.bonus; reasons.splice(help ? 1 : 0, 0, foe.reason); }
  let side = simClamp(-Math.round((open + secret) / 1.5), -2, 2);
  if(side) reasons.push(secret && Math.sign(secret) === -Math.sign(side) ? (side < 0 ? simT("quelque chose en toi résiste", "something in you resists") : simT("quelque chose en toi s'y prête", "something in you takes to it")) : side < 0 ? simT("contre ta nature (plus dur)", "against your nature (harder)") : simT("dans ta nature (plus facile)", "in your nature (easier)"));
  // Someone may refuse, whatever the dice say (src/sim-people.js).
  let asks = SIM_ASKS.includes(j.ask) && j.ask !== "none";
  let talk = asks ? simNegotiate(sim, findSimNpc(sim, j.target) || simPasser(sim, j.target, t || 0), j, t || 0, opts) : null;
  if(talk && !talk.refused) { dice += talk.dice; reasons.unshift(...talk.reasons); }
  let tier = price < 3 ? 0 : price < 8 ? 1 : price < 16 ? 2 : 3;
  let feeling = ["", simT("Cela te demande un petit effort.", "This takes a little effort."), simT("Rien que d'y penser, tu es fatigué.", "Just thinking about it tires you."), simT("Tout en toi freine.", "Everything in you holds back.")][tier];
  if(tier && secret >= 1) feeling += simT(" Sans que tu saches bien pourquoi.", " And you are not sure why.");
  return {...cost, what: simText(j.label, 60), tier, feeling, modifier: dice + side, reasons: reasons.slice(0, 3), refused: talk?.refused ? talk.who : "", talk, nature};
}

// The price is only paid once the scene has really happened (at the next reading).
function simPayPending(sim, t) {
  let p = sim.pending;
  sim.pending = null;
  if(!p) return;
  if(p.price) addSimEffect(sim, {key: "effort:" + simNewId("e"), cat: "effort", w: simT("Effort : ", "Effort: ") + (p.what || simT("te forcer", "pushing yourself")), d: -p.price, t, h: p.hours || 24});
  if(p.talk?.grant) simRecordTalk(sim, p.talk, t);
}

// ── People ──
function simTrustChange(sim, name, change, t) {
  let npc = findSimNpc(sim, name);
  if(!npc) return false;
  let d = Math.round(simNum(change, -3, 3, 0)) * 4;
  let has = id => npc.traits.some(x => x.id === id && !x.frontOf);
  if(d > 0) d *= has("distrust") ? 0.5 : has("trusting") ? 1.5 : 1;
  if(d < 0) d *= has("grudge") ? 1.7 : has("lenience") ? 0.6 : 1.2;
  if(d > 0) d *= simHabit(sim, "t:" + simNpcKey(npc.name), t);
  npc.trust = simClamp(npc.trust + d, 0, 100);
  return true;
}

// ── Accepting or fighting a trait that was discovered ──
function simSetStance(sim, id, stance) {
  let tr = sim.hero.traits.find(x => x.id === id && ["known", "found"].includes(x.state));
  if(!tr) return false;
  tr.stance = simOneOf(stance, ["accept", "fight"], "");
  sim.struggles = sim.struggles.filter(s => s.from !== id);
  if(tr.stance === "fight") sim.struggles.push({from: id, stage: 0, points: 0, t: 0});
  return true;
}

// Going against the trait (+1) or giving in (-1). Two steps move one stage; never more, never the same day.
function simStruggleStep(sim, from, dir, t) {
  let s = sim.struggles.find(x => x.from === from);
  if(!s || (s.t && t - s.t < 10 * 3600000)) return "";
  s.t = t;
  s.points += dir > 0 ? 1 : -1;
  if(Math.abs(s.points) < 2) return "";
  s.stage += Math.sign(s.points);
  s.points = 0;
  if(s.stage < 0) { s.stage = 0; return ""; }
  if(s.stage < SIM_FADES.length - 1) return "stage";
  // Overcome: the trait is gone. The player may draw another one (drawSimGain).
  sim.struggles = sim.struggles.filter(x => x !== s);
  sim.hero.traits = sim.hero.traits.filter(x => x.id !== s.from);
  simFeel(sim, "achievement", 3, simT("surmonté : ", "overcome: ") + simTraitName(s.from, sim.hero.gender).toLowerCase(), t);
  return "done";
}

// ── In words ──
function getSimTrustWord(x) {
  let w = simT("Hostile,Distant,Prudent,Confiant,Proche,Intime", "Hostile,Distant,Careful,Trusting,Close,Intimate").split(",");
  return w[[12, 30, 45, 60, 78].filter(n => x >= n).length];
}
