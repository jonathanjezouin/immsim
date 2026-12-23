// Simulation: the world that moves by itself. Rules of the story (charter), initiatives of people,
// small events, hidden threads, and the "world turn", an occasional AI call.
// Plain script loaded by index.html; its functions are global. People: src/sim-people.js.
//
// The app decides WHEN something happens, who acts, why and how; the AI only writes it.
// Only small events are random: the rest comes from a goal, a memory or a thread. An event opens a
// door, the hero may ignore it; ignored, its kind becomes rarer. Nothing here is shown on a page.
//   move = what must happen in the next passage; hook = what just happened and waits for an answer
//   plans = initiatives prepared by the world turn; taste = what the player takes up or ignores

const SIM_PACES = {calm: {hours: 48, turns: 22, gap: 9, threads: 1}, normal: {hours: 30, turns: 13, gap: 5, threads: 2}, lively: {hours: 18, turns: 7, gap: 3, threads: 3}};
const SIM_HOWS = ["visit", "message", "call", "letter", "messenger", "here"];
const SIM_THREAD_KINDS = {person: ["Une personne", "A person", "👤"], threat: ["Une menace", "A threat", "⚠️"], promise: ["Une promesse", "A promise", "🤝"], player: ["Ton idée", "Your idea", "✍️"]};
const SIM_THREAD_OVER = ["won", "lost", "dropped", "cut"];
// What must not appear by itself in a story without magic.
const SIM_MAGIC_WORDS = /\b(fantomes?|spectres?|magie|magiques?|sortileges?|sorcier(e)?s?|sorcellerie|demons?|vampires?|loups? garous?|zombies?|extraterrestres?|aliens?|malediction|possede(e)? par|surnaturel(le)?s?|paranormal(e)?|ghosts?|magic(al)?|spells?|witch(es)?|sorcery|werewol(f|ves)|curses?|supernatural|undead)\b/;

// ── Saved data ──
function normalizeSimCharter(c) {
  c = c && typeof c === "object" ? c : {};
  return {
    done: !!c.done, set: [...new Set(Array.isArray(c.set) ? c.set : [])].filter(k => ["magic", "violence", "scale", "contact"].includes(k)), magic: simOneOf(c.magic, ["no", "subtle", "yes"], "no"), violence: simOneOf(c.violence, ["none", "real", "dark"], "real"),
    scale: simOneOf(c.scale, ["daily", "notable", "epic"], "daily"), contact: simOneOf(c.contact, ["phone", "letter", "none"], ""), pace: simOneOf(c.pace, Object.keys(SIM_PACES), "normal"), not: simText(c.not, 200),
  };
}
function normalizeSimMove(m) {
  if(!m || typeof m !== "object" || !simText(m.what, 300)) return null;
  return {type: simOneOf(m.type, ["person", "chance", "thread"], "chance"), id: simId(m.id), who: simText(m.who, 60), how: simOneOf(m.how, SIM_HOWS, ""), why: simText(m.why, 200), what: simText(m.what, 300), n: Math.round(simNum(m.n, 0, 1e9, 0)), tries: Math.round(simNum(m.tries, 0, 9, 0))};
}
function normalizeSimThread(h) {
  return {
    id: simId(h.id) || simNewId("h"), kind: simOneOf(h.kind, Object.keys(SIM_THREAD_KINDS), "promise"), by: simOneOf(h.by, ["app", "player"], "app"), who: simText(h.who, 60),
    title: simText(h.title, 80), aim: simText(h.aim, 400), next: simText(h.next, 260), sign: simText(h.sign, 200), alone: h.alone !== false,
    done: (Array.isArray(h.done) ? h.done : []).filter(d => d && typeof d === "object").map(d => ({w: simText(d.w, 200), off: !!d.off, t: Number(d.t) || 0})).filter(d => d.w).slice(-12),
    state: simOneOf(h.state, ["on", ...SIM_THREAD_OVER], "on"), end: simText(h.end, 200), due: Number(h.due) || 0, n: Math.round(simNum(h.n, 0, 1e9, 0)), miss: Math.round(simNum(h.miss, 0, 9, 0)), rev: Math.round(simNum(h.rev, 0, 1e9, 0)),
  };
}
function normalizeSimWorld(r) {
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object"), threads = [];
  for(let h of list(r.threads).map(normalizeSimThread)) if((h.title || h.aim) && !threads.some(x => x.id === h.id)) threads.push(h);
  let over = threads.filter(h => h.state !== "on").slice(-8);
  let taste = {};
  for(let [k, v] of Object.entries(r.taste && typeof r.taste === "object" ? r.taste : {}).slice(-60)) taste[simText(k, 70)] = simNum(v, 0.2, 1.6, 1);
  return {
    charter: normalizeSimCharter(r.charter), turn: Math.round(simNum(r.turn, 0, 1e9, 0)), eventTurn: Math.round(simNum(r.eventTurn, 0, 1e9, 0)), born: Math.round(simNum(r.born, 0, 1e9, 0)),
    tour: {n: Math.round(simNum(r.tour?.n, 0, 1e9, 0)), t: Number(r.tour?.t) || 0, ok: !!r.tour?.ok},
    plans: list(r.plans).map(p => ({who: simText(p.who, 60), how: simOneOf(p.how, SIM_HOWS, ""), why: simText(p.why, 200), what: simText(p.what, 300), t: Number(p.t) || 0, n: Math.round(simNum(p.n, 0, 1e9, 0))})).filter(p => p.who && p.what).slice(-6),
    move: normalizeSimMove(r.move), hook: normalizeSimMove(r.hook), taste,
    threads: threads.filter(h => h.state === "on" || over.includes(h)).slice(-14), threadsOff: !!r.threadsOff,
  };
}

// Stories saved before threads existed had a "Story Drive", ten steps written in advance: it becomes one
// thread, that keeps the destination, what is done and the next step.
function convertOldStoryDrive(sim, drive) {
  if(!drive || typeof drive !== "object" || !Array.isArray(drive.steps) || !drive.steps.length || sim.threads.some(h => h.id === "drive")) return sim;
  let index = Math.round(simNum(drive.currentIndex, 0, 10, 0)), now = drive.steps[index];
  if(drive.enabled === false) sim.threadsOff = true;
  sim.threads.push(normalizeSimThread({id: "drive", kind: "player", by: "player", title: drive.goal, aim: drive.goal || drive.seed || drive.steps.at(-1)?.title, next: now ? [now.title, now.trigger].filter(Boolean).join(" : ") : "", sign: now?.hint,
    done: drive.steps.slice(0, index).map(s => ({w: s?.title || s?.evidence, t: 0})), state: index >= 10 || !now ? "won" : "on", rev: 1}));
  return sim;
}

// ── Charter ──
// Deduced by the first world turn (done), except what the player has chosen (set).
function knowsSimCharter(c, key) { return c.done || c.set.includes(key); }
function describeSimCharter(c) {
  return [
    !c.done && simT("garde le genre, le réalisme et l'ampleur que montrent la présentation et l'histoire", "keep the genre, realism and scale shown by the overview and the story"),
    knowsSimCharter(c, "magic") && {no: simT("aucun élément surnaturel ni magique : tout a une cause ordinaire", "nothing supernatural or magical: everything has an ordinary cause"), subtle: simT("le surnaturel existe mais reste rare, discret et ambigu", "the supernatural exists but stays rare, discreet and ambiguous"), yes: simT("le surnaturel fait partie du monde", "the supernatural is part of the world")}[c.magic],
    knowsSimCharter(c, "violence") && {none: simT("pas de violence physique ni de mort", "no physical violence or death"), real: simT("violence rare, avec de vraies conséquences", "violence is rare and has real consequences"), dark: simT("monde dur, violence possible", "harsh world, violence is possible")}[c.violence],
    knowsSimCharter(c, "scale") && {daily: simT("enjeux du quotidien : relations, travail, argent, santé", "everyday stakes: relations, work, money, health"), notable: simT("enjeux qui peuvent changer une vie, pas le monde", "stakes that can change a life, not the world"), epic: simT("grands enjeux possibles", "great stakes are possible")}[c.scale],
    c.not && simT("à ne jamais amener : ", "never bring in: ") + literal(c.not),
  ].filter(Boolean).join(" ; ");
}

// Something invented by the AI that the player does not want in this story.
function breaksSimCharter(sim, text) {
  let c = sim.charter, words = normalizeForMatch(text);
  let known = normalizeForMatch((window.storyOverviewEl?.value || "") + " " + (getSimTab(getNotebookDataForScope("bible"), "<World>")?.content || ""));
  if(c.magic === "no" && knowsSimCharter(c, "magic") && SIM_MAGIC_WORDS.test(words) && !SIM_MAGIC_WORDS.test(known)) return true;
  return c.not.split(/[,;]/).map(normalizeForMatch).some(theme => theme.length > 2 && ` ${words} `.includes(` ${theme.replace(/^(les?|la|des?|du|the|any|no|pas de) /, "")}`));
}

// ── Who may act, why and how ──
function getSimProactivity(npc) {
  let k = {impulsiveness: 1.3, dominance: 1.3, audacity: 1.3, empathy: 1.2, warmth: 1.2, dependence: 1.4, jealousy: 1.3, power: 1.2, effacement: 0.6, secrecy: 0.7, coldness: 0.7, independence: 0.8, indifference: 0.5, prudence: 0.8};
  return npc.traits.filter(x => !x.frontOf).reduce((n, x) => n * (k[x.id] || 1), 1);
}

// The reasons someone has to act now, each with a weight. Always a goal or a memory, never chance.
function getSimReasons(npc, t) {
  let out = [], add = (w, why, what, once) => out.push({w, why, what, once}), upset = getSimUpset(npc, t), about = a => a.about || simT(...SIM_ASK_WORDS[a.ask]);
  let last = d => npc.mem.filter(m => Math.sign(m.d) === d).at(-1), bad = last(-1), good = last(1), half = getSimOpenAsks(npc, t).find(a => a.step && t - a.t > 3 * 3600000);
  if(npc.report) add(6, simT("n'a pas accepté que le héros essaie de l'acheter", "did not accept that the hero tried to buy them"), simT("en a parlé à qui de droit : une conséquence concrète et mesurée arrive", "told the proper person: a concrete, measured consequence arrives"), "report");
  if(npc.owed) add(1.5, simT("a rendu un service au héros : ", "did the hero a favour: ") + npc.owed, simT("demande quelque chose en retour, à la mesure du service rendu", "asks for something in return, in proportion to the favour"), "owed");
  if(half) add(3, simT("a réfléchi à la demande du héros : ", "has thought about the hero's request: ") + about(half), simT("apporte sa réponse ou ses conditions", "brings an answer or conditions"));
  if(upset >= 1.4 && bad) add(3, simT("en veut au héros, qui ", "resents the hero, who ") + bad.w, simT("dit ce qu'elle ou il a sur le cœur, ou le fait sentir", "says what weighs on them, or makes it felt"));
  if(npc.trust < 22 && bad) add(2, simT("n'aime pas le héros, qui ", "dislikes the hero, who ") + bad.w, simT("lui complique la vie, à sa mesure et avec ses moyens", "makes their life harder, within their own means"));
  if(good && good.d >= 2) add(1.5, simT("n'a pas oublié que le héros ", "has not forgotten that the hero ") + good.w, simT("rend la pareille ou veut rester en contact", "returns the favour or wants to keep in touch"));
  if(npc.goal) add(2.5, simT("poursuit son but : ", "pursues their goal: ") + npc.goal, simT("fait un pas concret vers ce but, qui touche le héros ou passe par lui", "takes a concrete step toward this goal, which affects or involves the hero"));
  if(npc.trust >= 58 && npc.seen.t && t - npc.seen.t > 3 * 86400000) add(2, simT("n'a pas vu le héros depuis plusieurs jours", "has not seen the hero for several days"), simT("prend des nouvelles ou propose quelque chose de simple", "asks for news or suggests something simple"));
  return out;
}

// here: this person is in the scene. The world decides the means; at night, nobody rings the bell.
function pickSimHow(sim, t, here, wanted) {
  if(here) return "here";
  let hour = new Date(t).getHours(), night = hour >= 22 || hour < 7, away = isSimTravelling(sim), home = getSimPlaceHere(sim);
  let ways = {phone: [["message", 5], ["call", night ? 0.7 : 3], ["visit", 3]], letter: [["visit", 4], ["letter", 3], ["messenger", 2]], none: [["visit", 1]]}[sim.charter.contact] || [["visit", 1]];
  ways = ways.map(([how, w]) => [how, how !== "visit" ? w : w * (night ? 0.1 : 1) * (away ? 0.05 : 1) * (home && home.comfort >= 3 ? 1.4 : 1)]);
  if(ways.some(x => x[0] === wanted) && !(wanted === "visit" && (night || away))) return wanted;
  return pickSimWeighted(ways);
}
function pickSimWeighted(list) {
  let r = simRandom() * list.reduce((n, x) => n + x[1], 0);
  return (list.find(x => (r -= x[1]) < 0) || list.at(-1))[0];
}

function getSimTasteKey(m) { return m.type === "person" ? "p:" + simNpcKey(m.who) : m.type === "thread" ? "h:" + m.id : "e:" + m.id; }

// ── Something happens? ──
// Called after each reading. Counts the turns as well as the hours: a slow story lives too.
function simDrawMove(sim, hours, t, ctx, people) {
  if(sim.move || sim.eventAt > t + 365 * 86400000) return null; // still to tell / switched off (tests)
  let pace = SIM_PACES[sim.charter.pace], turns = sim.turn - sim.eventTurn, low = sim.mood < 28;
  if(sim.turn < 4 || (turns < pace.gap && !(hours >= 20 && turns >= 2))) return null;
  let mine = sim.threadsOff ? [] : sim.threads.filter(h => h.state === "on" && h.next && ((h.due && t >= h.due) || sim.turn - h.n >= pace.turns * 0.7));
  let force = {soft: 0.75, normal: 1, hard: 1.25}[sim.level] * (low ? 1.3 : 1);
  let chance = 1 - Math.exp(-(Math.min(hours, 24) / pace.hours + 1 / pace.turns) * force);
  if(simRandom() >= (mine.length ? Math.max(chance, 0.4) : chance)) return null;
  let list = [], taste = m => sim.taste[getSimTasteKey(m)] ?? 1, here = n => people.includes(n);
  for(let h of mine) { let m = {type: "thread", id: h.id, who: h.who, how: "", why: h.title, what: h.next}; list.push([m, 7 * taste(m)]); }
  sim.plans = sim.plans.filter(p => sim.turn - p.n < 30 && t - p.t < 8 * 86400000);
  for(let p of sim.plans.filter(p => p.t <= t)) {
    let npc = findSimNpc(sim, p.who), m = npc && {type: "person", id: "plan", who: npc.name, how: p.how, why: p.why, what: p.what, plan: p};
    if(m && !npc.away) list.push([m, 5 * getSimProactivity(npc) * taste(m)]);
  }
  for(let npc of Object.values(sim.npcs).filter(n => !n.away || n.report)) for(let r of getSimReasons(npc, t)) {
    let m = {type: "person", id: r.once || "own", who: npc.name, how: "", why: r.why, what: r.what, once: r.once};
    list.push([m, r.w * getSimProactivity(npc) * taste(m) * (here(npc) ? 0.6 : 1)]);
  }
  for(let e of SIM_EVENTS) {
    let m = {type: "chance", id: e.id, who: "", how: "", why: "", what: simT(e.fr, e.en)};
    let w = e.dark && sim.charter.violence === "none" ? 0 : e.weight(sim, ctx || {});
    if(w > 0) list.push([m, w * 0.2 * taste(m)]);
  }
  if(!list.length) return null;
  let m = pickSimWeighted(list), npc = m.who && findSimNpc(sim, m.who);
  if(m.type === "person" && m.id !== "report") m.how = pickSimHow(sim, t, npc && here(npc), m.how);
  if(m.once && npc) npc[m.once] = m.once === "owed" ? "" : false;
  if(m.plan) sim.plans = sim.plans.filter(p => p !== m.plan);
  sim.move = normalizeSimMove({...m, n: sim.turn, tries: 0});
  sim.eventAt = t;
  sim.eventTurn = sim.turn;
  return sim.move;
}

// is: what the reading saw. absent: not told yet; told: happened, no answer; taken / refused: the hero answered.
function settleSimMove(sim, is, t) {
  let m = sim.move;
  if(m) {
    if(is === "absent") {
      if(++m.tries < 3) return;
      sim.move = null; // the scene never had room for it
      let h = sim.threads.find(x => x.id === m.id);
      if(m.type === "thread" && h) { h.due = t + 12 * 3600000; h.n = sim.turn; }
      return;
    }
    if(sim.hook) closeSimHook(sim, "ignored", t);
    if(m.type === "thread") { let h = sim.threads.find(x => x.id === m.id); if(h) passSimThreadStep(sim, h, t, false); }
    sim.hook = {...m, n: sim.turn, tries: 0};
    sim.move = null;
  }
  if(!sim.hook) return;
  if(is === "taken" || is === "refused") closeSimHook(sim, is, t);
  else if(sim.turn - sim.hook.n >= 4) closeSimHook(sim, "ignored", t);
}

// What the player takes up comes back more often; what they leave aside fades.
function closeSimHook(sim, how, t) {
  let m = sim.hook, key = getSimTasteKey(m), npc = m.who && findSimNpc(sim, m.who), h = m.type === "thread" && sim.threads.find(x => x.id === m.id);
  sim.hook = null;
  sim.taste[key] = simClamp((sim.taste[key] ?? 1) * {taken: 1.2, refused: 0.75, ignored: 0.6}[how], 0.2, 1.6);
  if(npc && m.type === "person" && how !== "taken") {
    if(how === "ignored" && ["message", "call", "letter"].includes(m.how)) simRemember(npc, simT("n'a pas répondu quand on l'a contacté", "did not answer when contacted"), -1, t);
    if(how === "refused") simUpset(npc, 0.3, t);
  }
  if(!h) return;
  if(how === "taken") h.miss = 0;
  else if(++h.miss >= 3 && h.state === "on") { h.state = "dropped"; h.end = simT("s'est éteint faute d'intérêt", "died out for lack of interest"); }
}

// ── Threads ──
// The next step has happened, in the story or without the hero (off). What follows is written later.
function passSimThreadStep(sim, h, t, off) {
  if(h.next) h.done = [...h.done, {w: h.next, off, t}].slice(-12);
  Object.assign(h, {next: "", sign: "", due: 0, n: sim.turn});
}
function getSimActiveThreads(sim) { return sim.threads.filter(h => h.state === "on"); }

// The world does not wait: a step long overdue happens elsewhere, the hero will see its effects.
function advanceSimThreadsAlone(sim, t) {
  if(sim.threadsOff) return;
  for(let h of getSimActiveThreads(sim)) if(h.next && h.alone && h.due && t - h.due > 3 * 86400000 && sim.move?.id !== h.id) passSimThreadStep(sim, h, t, true);
}

// ── World turn ──
// Seldom: at the start, after a jump in time, when a thread waits for its next step, when someone has no goal yet.
function needsSimWorldTurn(sim, t) {
  if(!sim.on || sim.eventAt > t + 365 * 86400000) return false;
  let turns = sim.turn - sim.tour.n, threads = sim.threadsOff ? [] : getSimActiveThreads(sim);
  if(sim.threads.some(h => h.by === "player" && h.state === "on" && !h.next && !h.done.length) && !sim.threadsOff && sim.turn >= 1 && turns >= 1) return true;
  if(sim.turn < 3) return false;
  if(!sim.tour.ok) return !sim.tour.n || turns >= 3;
  if(threads.some(h => !h.next) && turns >= 2) return true;
  if(turns >= 4 && t - sim.tour.t >= 10 * 3600000) return true;
  return turns >= 15 || (turns >= 6 && Object.values(sim.npcs).some(n => !n.away && !n.goal));
}
function canSimThreadBeBorn(sim) { return !sim.threadsOff && getSimActiveThreads(sim).length < SIM_PACES[sim.charter.pace].threads && (!sim.born || sim.turn - sim.born >= 10); }

function buildSimWorldPrompt(sim, storyText, t) {
  let fr = getUiLanguage() === "fr", out = [], data = getNotebookDataForScope("bible"), people = Object.values(sim.npcs).filter(n => !n.away);
  let ask = people.filter(n => !n.goal).slice(0, 6), threads = sim.threadsOff ? [] : getSimActiveThreads(sim), birth = canSimThreadBeBorn(sim), pages = hideSimGuesses(getCombinedStoryBibleText(false, {max: 7500}) || "");
  out.push(fr ? "Tu prépares EN COULISSES la suite d'un jeu de rôle textuel : ce que les autres personnages veulent et font, jamais ce que fait le héros. Le joueur ne lira pas ta réponse. Tu ne racontes pas : tu notes des intentions courtes et concrètes." : "You prepare BACKSTAGE what comes next in a text role-playing game: what the other characters want and do, never what the hero does. The player will not read your answer. You do not narrate: you note short, concrete intentions.");
  out.push((fr ? "PRÉSENTATION (ce que le joueur veut vivre) : " : "OVERVIEW (what the player wants to live): ") + `"""${(window.storyOverviewEl?.value || "").trim().slice(0, 2500) || "—"}"""`);
  out.push((fr ? "PAGES DE L'HISTOIRE : " : "STORY PAGES: ") + `"""${pages}"""`);
  out.push((fr ? "DERNIERS PASSAGES : " : "LATEST PASSAGES: ") + `"""${storyText.slice(-5000)}"""`);
  out.push((fr ? "RÈGLES DE CETTE HISTOIRE (absolues) : " : "RULES OF THIS STORY (absolute): ") + describeSimCharter(sim.charter) + ".");
  if(people.length) out.push((fr ? "PERSONNES : " : "PEOPLE: ") + "\n" + people.slice(0, 14).map(n => `- ${literal(n.name)} (${simT("envers le héros", "toward the hero")} : ${getSimTrustWord(n.trust).toLowerCase()}) : ${n.traits.filter(x => !x.frontOf).map(x => simTraitDef(x.id)).join(" ; ")}${getSimWillPrompt(n, t)}`).join("\n"));
  if(threads.length) out.push((fr ? "FILS CACHÉS EN COURS : " : "HIDDEN THREADS UNDER WAY: ") + "\n" + threads.map(h => `- ${h.id} : ${literal(h.title || h.aim)}${h.who ? ` (${literal(h.who)})` : ""} ; ${simT("vers", "toward")} : ${literal(h.aim)} ; ${simT("déjà arrivé", "already happened")} : ${h.done.slice(-4).map(d => literal(d.w) + (d.off ? simT(" (sans le héros, il l'ignore)", " (without the hero, who does not know)") : "")).join(", ") || "—"} ; ${simT("prochaine étape", "next step")} : ${literal(h.next) || simT("à écrire", "to be written")}`).join("\n"));
  out.push((fr ? "RÈGLES :\n" : "RULES:\n") + (fr ? [
    "- Tout naît de ce qui existe déjà : un but, une dette, une promesse, une rancune, une affaire en cours. Jamais de coup de théâtre sans cause, d'élu, de complot soudain ou de catastrophe gratuite.",
    "- Reste à l'échelle et dans le genre de l'histoire. Une vie calme peut rester calme.",
    "- Rien ne force le héros : chaque chose ouvre une porte qu'il peut ignorer. N'écris jamais sa réaction.",
    "- Tiens compte de ce que le joueur a vraiment fait, même si cela ruine un fil.",
    "- Séduction ou attirance : uniquement entre adultes.",
  ] : [
    "- Everything comes from what already exists: a goal, a debt, a promise, a grudge, a matter under way. Never a twist without a cause, a chosen one, a sudden conspiracy or a gratuitous disaster.",
    "- Stay at the scale and in the genre of the story. A quiet life may stay quiet.",
    "- Nothing forces the hero: each thing opens a door they may ignore. Never write their reaction.",
    "- Take into account what the player really did, even if it ruins a thread.",
    "- Seduction or attraction: only between adults.",
  ]).join("\n"));
  let shape = [];
  out.push(fr ? "RÉPONSE : uniquement du JSON strict, clés en anglais, textes en français, chaque texte sous 25 mots." : "ANSWER: only strict JSON, texts in English, each text under 25 words.");
  if(!sim.charter.done) {
    out.push(fr ? `- "charter" : le cadre, déduit de la présentation et des passages. "magic" no, subtle ou yes ; "violence" none, real ou dark ; "scale" daily, notable ou epic ; "contact" phone (téléphones), letter (lettres, messagers) ou none. Dans le doute, le plus calme et le plus réaliste.` : `- "charter": the frame, deduced from the overview and passages. "magic" no, subtle or yes; "violence" none, real or dark; "scale" daily, notable or epic; "contact" phone (telephones), letter (letters, messengers) or none. When in doubt, the calmest and most realistic.`);
    shape.push(`"charter":{"magic":"no","violence":"real","scale":"daily","contact":"phone"}`);
  }
  if(ask.length) {
    out.push((fr ? `- "people" : pour ${ask.map(n => literal(n.name)).join(", ")} : "goal" ce que la personne veut en ce moment pour elle-même (précis, pas toujours lié au héros), "limit" ce qu'elle ne fera jamais, "lever" ce qui peut vraiment la faire bouger (ni flatterie ni insistance).` : `- "people": for ${ask.map(n => literal(n.name)).join(", ")}: "goal" what they want now for themselves (precise, not always about the hero), "limit" what they will never do, "lever" what can really move them (neither flattery nor insistence).`));
    shape.push(`"people":[{"name":"…","goal":"…","limit":"…","lever":"…"}]`);
  }
  if(people.length) {
    out.push(fr ? `- "plans" : 0 à 3 initiatives que ces personnes prendront bientôt d'elles-mêmes envers le héros. "how" visit, message, call ou letter ; "why" leur raison ; "what" ce qu'elles disent ou font ; "hours" dans combien d'heures au plus tôt.` : `- "plans": 0 to 3 initiatives these people will soon take by themselves toward the hero. "how" visit, message, call or letter; "why" their reason; "what" they say or do; "hours" in how many hours at the earliest.`);
    shape.push(`"plans":[{"who":"…","how":"message","why":"…","what":"…","hours":5}]`);
  }
  if(threads.length) {
    out.push(fr ? `- "threads" : pour chaque fil, UNIQUEMENT sa prochaine étape, tirée de ce qui s'est vraiment passé. "state" on, won (abouti), lost (échoué) ou dropped (n'a plus de sens : n'hésite pas) ; "end" si fini ; "title" et "aim" seulement s'ils manquent ; "next" ce qui arrive ensuite, "sign" le premier signe visible du héros, "days" dans combien de jours, "alone" true si cela peut arriver sans lui. Rapproche-toi d'une fin après 3 à 7 étapes.` : `- "threads": for each thread, ONLY its next step, drawn from what really happened. "state" on, won (reached), lost (failed) or dropped (makes no sense any more: do not hesitate); "end" if over; "title" and "aim" only if missing; "next" what happens next, "sign" the first sign visible to the hero, "days" in how many days, "alone" true if it can happen without them. Get close to an end after 3 to 7 steps.`);
    shape.push(`"threads":[{"id":"${threads[0].id}","state":"on","title":"…","aim":"…","next":"…","sign":"…","days":2,"alone":true,"end":""}]`);
  }
  if(birth) {
    out.push(fr ? `- "born" : un nouveau fil SEULEMENT si l'histoire en contient déjà le germe, sinon null. "kind" person, threat ou promise ; "who" la personne qui le porte ou "" ; "title" ; "aim" où cela pourrait mener ; "next", "sign", "days", "alone" comme ci-dessus.` : `- "born": a new thread ONLY if the story already holds its seed, else null. "kind" person, threat or promise; "who" the person carrying it or ""; "title"; "aim" where it could lead; "next", "sign", "days", "alone" as above.`);
    shape.push(`"born":{"kind":"promise","who":"","title":"…","aim":"…","next":"…","sign":"…","days":2,"alone":true}`);
  }
  if(sim.places.length < SIM_PLACE_MAX) {
    out.push((fr ? `- "places" : seulement ce que le héros habite, possède ou dirige déjà vraiment (maison, bateau, boutique, atelier, jardin, monture…) et qui n'est pas dans cette liste : ${[...sim.places.map(p => p.name), ...sim.noPlaces].map(literal).join(", ") || "vide"}. [] si rien. "kind" home, vehicle, shop, land, animal ou other ; "home" true s'il y vit ; "mobile" true si cela se déplace ; "comfort", "storage", "safety" de 0 à 5 ; "upkeep" 0 à 100 ; "at" où cela se trouve.` : `- "places": only what the hero already truly lives in, owns or runs (house, ship, shop, workshop, garden, mount…) and is not in this list: ${[...sim.places.map(p => p.name), ...sim.noPlaces].map(literal).join(", ") || "empty"}. [] if none. "kind" home, vehicle, shop, land, animal or other; "home" true if they live there; "mobile" true if it moves; "comfort", "storage", "safety" from 0 to 5; "upkeep" 0 to 100; "at" where it is.`));
    shape.push(`"places":[{"name":"…","kind":"home","home":true,"mobile":false,"comfort":2,"storage":2,"safety":2,"upkeep":60,"at":"…"}]`);
  }
  out.push(`{${shape.join(",")}}`);
  return out.join("\n\n");
}

// Everything the AI proposes is checked here. Returns false when the answer is unusable.
function applySimWorldTurn(sim, answer, t) {
  let a = answer && typeof answer === "object" ? answer : null;
  if(!a) return false;
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object"), ok = (...texts) => !texts.some(x => x && breaksSimCharter(sim, x));
  let due = days => t + simClamp(Number(days) || 2, 0.1, 30) * 86400000;
  if(a.charter && typeof a.charter === "object" && !sim.charter.done) {
    let mine = Object.fromEntries([...sim.charter.set, "pace", "not", "set"].map(k => [k, sim.charter[k]]));
    sim.charter = normalizeSimCharter({...a.charter, ...mine, done: true});
  }
  for(let p of list(a.people)) {
    let npc = findSimNpc(sim, p.name);
    if(!npc || npc.goal || !ok(p.goal, p.limit, p.lever)) continue;
    Object.assign(npc, {goal: simText(p.goal, 160), limit: simText(p.limit, 140), lever: simText(p.lever, 140)});
  }
  let fresh = list(a.plans).filter(p => findSimNpc(sim, p.who) && ok(p.what, p.why)).slice(0, 3).map(p => ({who: findSimNpc(sim, p.who).name, how: p.how, why: p.why, what: p.what, t: t + simNum(p.hours, 0, 240, 4) * 3600000, n: sim.turn}));
  sim.plans = [...sim.plans.filter(p => !fresh.some(f => simNpcKey(f.who) === simNpcKey(p.who))), ...fresh];
  for(let x of list(a.threads)) {
    let h = getSimActiveThreads(sim).find(h => h.id === x.id);
    if(!h) continue;
    if(["won", "lost", "dropped"].includes(x.state) && (h.done.length || x.state === "dropped") && h.by !== "player" || (["won", "lost"].includes(x.state) && h.done.length)) { Object.assign(h, {state: x.state, end: simText(x.end, 200), next: ""}); continue; }
    if(!h.title) h.title = simText(x.title, 80);
    if(!h.aim) h.aim = simText(x.aim, 400);
    if(h.next || !simText(x.next, 260) || (h.by !== "player" && !ok(x.next, x.sign))) continue;
    Object.assign(h, {next: x.next, sign: x.sign, alone: x.alone !== false, due: due(x.days), n: sim.turn});
  }
  let b = a.born;
  if(b && typeof b === "object" && canSimThreadBeBorn(sim) && simText(b.title, 80) && simText(b.next, 260) && ok(b.title, b.aim, b.next, b.sign)) {
    sim.threads.push(normalizeSimThread({kind: b.kind === "player" ? "promise" : b.kind, who: findSimNpc(sim, b.who)?.name || "", title: b.title, aim: b.aim, next: b.next, sign: b.sign, alone: b.alone, due: due(b.days), n: sim.turn}));
    sim.born = sim.turn;
  }
  for(let p of list(a.places).slice(0, 3)) if(ok(p.name)) addSimPlace(sim, p, t);
  Object.assign(sim, normalizeSimWorld(sim));
  return true;
}

// Never blocks the story: without an answer, it is tried again some turns later.
async function runSimWorldTurn(storyText, isStale, force) {
  let sim = getLifeSim(), t = getSimNow(getNotebookDataForScope("bible"));
  if(!t || !storyText.trim() || (!force && !needsSimWorldTurn(sim, t))) return false;
  let ok = false;
  try {
    let reply = await askBibleReader(buildSimWorldPrompt(sim, storyText, t), "world");
    if(isStale()) return false;
    sim = getLifeSim();
    let answer = reply.text ? parseLooseJson(reply.text) : null;
    ok = !!answer && applySimWorldTurn(sim, answer, t);
    if(codeDebug || aiDebug) console.log("world turn:", answer);
  } catch(e) { logIgnoredError(e, "runSimWorldTurn"); }
  sim.tour = {n: sim.turn, t, ok: ok || sim.tour.ok};
  updateStoryDriveUI();
  renderStoryDriveModal();
  renderSimUi();
  requestSaveCurrentStory({debounceMs: 400});
  return ok;
}

// ── Reading and prompt ──
function describeSimMove(m) {
  let who = literal(m.who), how = {visit: simT("vient en personne", "comes in person"), message: simT("envoie un message", "sends a message"), call: simT("appelle", "calls"), letter: simT("envoie une lettre", "sends a letter"), messenger: simT("envoie quelqu'un porter un message", "sends someone with a message"), here: simT("prend l'initiative sur place", "takes the initiative on the spot")}[m.how];
  return (m.type === "person" ? `${who}${how ? " " + how : ""} : ` : "") + literal(m.what);
}

function getSimWorldReadingPart() {
  let sim = getLifeSim(), m = sim.move || sim.hook;
  if(!m) return null;
  return {text: simT(`- "event" : cet événement : « ${describeSimMove(m)} ». "is" : absent (pas encore raconté), told (raconté, le héros n'a pas encore réagi), taken (le héros y répond ou s'y intéresse), refused (le héros le repousse ou l'écarte).`,
    `- "event": this event: "${describeSimMove(m)}". "is": absent (not told yet), told (told, the hero has not reacted yet), taken (the hero answers or takes interest), refused (the hero pushes it away).`), shape: `"event":{"is":"told"}`};
}

function getSimWorldPrompt() {
  let sim = getLifeSim(), out = [], m = sim.move, h = m?.type === "thread" && sim.threads.find(x => x.id === m.id);
  out.push(simT("- CADRE ABSOLU de cette histoire, que rien ne franchit sans que le joueur l'amène lui-même : ", "- ABSOLUTE FRAME of this story, never crossed unless the player brings it: ") + describeSimCharter(sim.charter) + ".");
  if(m) out.push(simT("- CELA ARRIVE MAINTENANT (décidé par l'application) : ", "- THIS HAPPENS NOW (decided by the app): ") + describeSimMove(m) + "."
    + (m.type === "person" && m.why ? simT(" Raison, à ne pas énoncer : ", " Reason, not to be stated: ") + literal(m.why) + "." : "") + (h?.sign ? simT(" Le héros le perçoit ainsi : ", " The hero perceives it this way: ") + literal(h.sign) + "." : "")
    + (m.how === "message" || m.how === "letter" ? simT(" Donne le texte reçu, bref et dans la voix de la personne.", " Give the text received, brief and in the person's voice.") : "")
    + simT(" Amène-le naturellement, adapté à ce monde, au lieu et à l'heure, sans le résoudre ni répondre pour le héros, libre de l'ignorer. En plein danger ou moment intime, attends : ne le raconte pas.", " Bring it naturally, fitted to this world, place and hour, without resolving it or answering for the hero, who is free to ignore it. In the middle of danger or an intimate moment, wait: do not tell it."));
  else if(sim.hook) out.push(simT("- EN SUSPENS, sans insister ni relancer plus d'une fois : ", "- LEFT OPEN, without insisting or reminding more than once: ") + describeSimMove(sim.hook) + ".");
  let threads = sim.threadsOff ? [] : getSimActiveThreads(sim), past = threads.filter(x => x.done.some(d => !d.off));
  if(past.length) out.push(simT("- EN TOILE DE FOND (à garder cohérent, sans y ramener le héros) : ", "- IN THE BACKGROUND (keep consistent, without steering the hero back to it): ") + past.map(x => x.done.filter(d => !d.off).slice(-2).map(d => literal(d.w)).join(", ")).join(" ; ") + ".");
  let off = threads.flatMap(x => x.done.filter(d => d.off && x.done.indexOf(d) === x.done.length - 1));
  if(off.length) out.push(simT("- S'EST PASSÉ SANS LE HÉROS, qui l'ignore ; seules des traces peuvent apparaître : ", "- HAPPENED WITHOUT THE HERO, who does not know; only traces may appear: ") + off.map(d => literal(d.w)).join(" ; ") + ".");
  return out.join("\n");
}
