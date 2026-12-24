// Simulation: mood, the only gauge. Mood = 50 + every bonus and malus of the moment.
// Plain script loaded by index.html; its functions are global. Other rules: src/sim.js.
//
// Three kinds of lines:
// - as long as it is true: needs, clothes, home, money, close ones. Computed again each time, never saved.
// - fading (sim.effects): events, efforts, rules. Strong at first, then less and less, gone after h hours.
// - permanent: an aspiration whose criterion is met.
// The app decides the values. The AI only names a cause and picks a strength and a length in closed lists.
// A new rule ("coffee calms you") is proposed, then accepted by the player (sim.rules).
// sim.mood is the last result, for the other files: call updateSimMood() after any change.

const SIM_BASE = 50;                     // nothing good, nothing bad
const SIM_FLOOR = 20;                    // an effort never brings the hero below this
const SIM_CAP = 20;                      // most a category may add or remove
const SIM_CAPPED = ["body", "looks", "home", "money", "duties", "people", "events"]; // needs, efforts, rules and aspirations have no cap
const SIM_SIZES = [3, 6, 10, 15];        // slight, medium, strong, major
const SIM_LASTS = {hours: 6, day: 24, days: 72, weeks: 336};
const SIM_AIM_BONUS = 10;
const SIM_EFFORTS = [{price: 0, hours: 0}, {price: 6, hours: 5}, {price: 10, hours: 24}, {price: 25, hours: 48}];
const SIM_CATS = {body: ["Corps", "Body"], looks: ["Allure", "Looks"], needs: ["Besoins", "Needs"], home: ["Logement", "Home"], money: ["Argent", "Money"], duties: ["Tâches", "Duties"], people: ["Proches", "Close ones"], events: ["Événements", "Events"], rules: ["Règles", "Rules"], effort: ["Efforts", "Efforts"], aims: ["Aspirations", "Aspirations"]};

function simRound(d) { return Math.sign(d) * Math.round(Math.abs(d)) || 0; }
function simSomethingElse(d) { return d < 0 ? simT("Quelque chose te pèse", "Something weighs on you") : simT("Quelque chose te touche plus que prévu", "Something moves you more than expected"); }

// ── Fading effects ──
function normalizeSimEffect(e) {
  return {id: simId(e.id) || simNewId("e"), key: simText(e.key, 120), cat: simOneOf(e.cat, Object.keys(SIM_CATS), "events"), kind: simText(e.kind, 20), w: simText(e.w, 90), d: simNum(e.d, -40, 40, 0), t: Number(e.t) || 0, h: simNum(e.h, 0.25, 8760, 24), secret: !!e.secret};
}
// Stories from before v2.23.0: what weighed lately goes on fading. What is now computed is left out.
function convertSimCauses(causes, needs, things) {
  let known = [...needs.map(n => n.name), ...things.map(x => x.brand).filter(Boolean)].map(normalizeForMatch);
  return causes.filter(c => c && Math.abs(Number(c.d)) >= 2 && c.w && !/ ?: /.test(c.w) && !known.includes(normalizeForMatch(c.w)) && !/bien habillé|well dressed|tenue|outfit|marque|brand|couvert|dressed|exposé|exposed/i.test(c.w))
    .slice(-6).map(c => normalizeSimEffect({cat: "events", key: "old:" + normalizeForMatch(c.w), w: c.w, d: simClamp(Math.round(c.d), -10, 10), t: c.t, h: 48}));
}
// What is left of it now. It may start later (e.t in the future).
function getSimEffectNow(e, t) {
  if(!t) return e.d;
  let part = (t - e.t) / (e.h * 3600000);
  return part < 0 || part >= 1 ? 0 : e.d * (1 - part);
}
function getSimEffectLeft(e, t) { return t ? Math.max(0, e.h - (t - e.t) / 3600000) : e.h; }

// The same cause twice does not add up: the stronger one counts, from now.
function addSimEffect(sim, e) {
  e = normalizeSimEffect({...e, key: e.key || (e.cat || "events") + ":" + normalizeForMatch(e.w)});
  if(!Math.round(e.d) || !e.w) return null;
  let same = sim.effects.find(x => x.key === e.key && x.t <= e.t);
  if(same) {
    if(Math.sign(same.d) === Math.sign(e.d) && Math.abs(getSimEffectNow(same, e.t)) > Math.abs(e.d)) return same;
    return Object.assign(same, e, {id: same.id});
  }
  sim.effects = [...sim.effects, e].slice(-40);
  return e;
}

// How much the hero's traits change a feeling: what is known, and what comes from a hidden trait.
function getSimTraitForce(sim, d, of) {
  let open = 1, secret = 1, by = [];
  for(let tr of sim.hero.traits) {
    let k = of(tr.id);
    if(k === undefined || k === null) continue;
    if(d < 0 && k > 1 && tr.stance === "accept") k = 1 + (k - 1) / 2;
    if(tr.state === "hidden" || tr.state === "suspected") secret *= k; else { open *= k; by.push(tr.id); }
  }
  return {open: d * open, secret: d * open * (secret - 1), by};
}

// The same pleasure again and again brings less and less; the effect fades in some days.
function simHabit(sim, key, t, add) {
  let h = sim.habits[key] || {n: 0, t};
  let n = (Number(h.n) || 0) * Math.pow(0.5, Math.max(0, t - (Number(h.t) || t)) / 86400000 / 5);
  sim.habits[key] = {n: Math.min(30, n + (add ?? 1)), t};
  return 1 / (1 + 0.3 * n);
}

// A moment of the story: joy, humiliation... size 1 to 4, lasts = an id of SIM_LASTS (else from the size).
function simFeel(sim, kind, size, why, t, lasts) {
  let f = SIM_FEELINGS.find(x => x.id === kind);
  if(!f) return false;
  let i = Math.round(simNum(size, 1, 4, 1)) - 1, h = SIM_LASTS[lasts] || [6, 24, 72, 168][i], cat = f.cat || "events", w = simText(why, 60) || simT(f.fr, f.en);
  let key = kind === "pain" ? "pain" : `${kind}:${normalizeForMatch(w)}`;
  // Several blows of the same kind: each new one counts less.
  let others = sim.effects.filter(e => e.kind === kind && e.key !== key && getSimEffectNow(e, t)).length;
  let d = f.sign * SIM_SIZES[i] * (f.sign > 0 ? simHabit(sim, "f:" + kind, t) : SIM_LEVELS[sim.level] / (1 + 0.5 * others));
  let force = getSimTraitForce(sim, d, id => f.traits[id] ?? simTrait(id).feel?.[kind]);
  addSimEffect(sim, {key, cat, kind, w: w[0].toUpperCase() + w.slice(1), d: simClamp(simRound(force.open), -20, 20), t, h});
  if(Math.round(force.secret)) addSimEffect(sim, {key: key + "?", cat, kind: "", w: simSomethingElse(force.secret), d: simClamp(simRound(force.secret), -10, 10), t, h, secret: true});
  return true;
}

// Pain weighs as long as the scene shows it, then fades.
function holdSimPain(sim, t) {
  let p = sim.scene?.pain || 0;
  if(p) addSimEffect(sim, {key: "pain", cat: "body", kind: "pain", w: sim.effects.find(e => e.key === "pain")?.w || simT("Douleur", "Pain"), d: -[0, 4, 8, 12][p], t, h: [0, 12, 24, 48][p]});
}

// ── Rules accepted by the player: "after X, mood ±n, fading in h hours" ──
function normalizeSimRule(r) {
  return {id: simId(r.id) || simNewId("r"), name: simText(r.name, 60), act: simText(r.act, 80), d: Math.round(simNum(r.d, -SIM_CAP, SIM_CAP, 3)), h: simNum(r.h, 0.5, 8760, 6)};
}
function normalizeSimRules(list) { return list.map(normalizeSimRule).filter(r => r.name && r.d).slice(0, 12); }
function applySimRule(sim, id, t) {
  let r = sim.rules.find(x => x.id === id);
  return r ? addSimEffect(sim, {key: "rule:" + r.id, cat: "rules", w: r.name, d: r.d, t, h: r.h}) : null;
}

// ── Money ──
// Kept apart: a real budget will replace it. sim.living = what a month of ordinary life costs this hero (0 = unknown).
function getSimMoneyLine(sim, money) {
  if(!money) return null;
  if(money.amount < 0) return {key: "debt", d: sim.living && -money.amount > 3 * sim.living ? -15 : -10, w: simT("Dettes", "Debts"), when: simT("tant qu'elles ne sont pas payées", "until they are paid")};
  if(!sim.living) return null;
  let n = money.amount / sim.living, when = simT(`environ ${n < 1 ? "moins d'un" : Math.round(n)} mois de vie d'avance`, `about ${n < 1 ? "less than one" : Math.round(n)} month(s) of living ahead`);
  if(n >= 12) return {key: "rich", d: 8, w: simT("Très à l'aise financièrement", "Very comfortable financially"), when};
  if(n >= 3) return {key: "easy", d: 5, w: simT("À l'aise financièrement", "Comfortable financially"), when};
  return n < 0.5 ? {key: "short", d: -4, w: simT("Presque plus d'argent", "Almost out of money"), when: simT("tant que c'est vrai", "as long as it is true")} : null;
}

// ── Lines ──
// env: {t, values: need id -> %, looks, eyes, money, overdue}. Everything the bible says; the rest is in sim.
function getSimMoodEnv(sim, data) {
  let t = getSimNow(data);
  return {t, values: getSimHeroValues(getSimTab(data, "<Hero>")?.content), looks: getSimLooks(sim, data, t), eyes: sim.scene?.eyes || 0, money: getSimMoney(data), overdue: getSimContext(data).overdue};
}

function getSimLooksLines(sim, l, eyes, add) {
  let k = eyes === 2 ? 1.3 : 1, worn = simT("tant que tu portes cette tenue", "as long as you wear this outfit"), here = simT("tant que tu es ici, habillé ainsi", "as long as you are here, dressed like this");
  // A trait of the table strengthens, softens or cancels the line. A hidden one stays unnamed.
  let feel = (key, d, kind, w, when) => {
    let f = getSimTraitForce(sim, d, id => SIM_LOOK_TRAITS[kind][id]);
    add(key, "looks", f.open, w, when);
    if(f.secret) add(key + "?", "looks", f.secret, simSomethingElse(f.secret), when, {secret: true});
  };
  if(l.suits < -0.2) { if(eyes) feel("odd", 7 * k * l.suits, "odd", simT("Tenue déplacée ici", "Outfit out of place here"), here); }
  else if(l.style >= 58) feel("proud", l.style >= 74 ? 10 : 6, "proud", l.style >= 74 ? simT("Allure remarquable", "Striking looks") : simT("Allure élégante", "Elegant looks"), worn);
  else if(l.style < 25) feel("sloppy", -4, "odd", simT("Allure négligée", "Sloppy looks"), worn);
  if(l.reg.id !== "intimate" && eyes) {
    // Modesty also suffers from what is accepted by all: a swimsuit at the beach.
    let modest = sim.hero.traits.some(x => ["modest", "body_shame"].includes(x.id)), felt = l.excess + (modest && l.reg.bare >= 4 && l.reg.id !== "home" && l.reg.id !== "night" ? 1.2 : 0);
    if(felt > 0.8) feel("bare", -Math.min(10, 2.5 * felt) * k, "bare", simT("Te sentir exposé", "Feeling exposed"), here);
  }
  if(eyes && l.bad.length) feel("body", -2 * Math.min(2, l.bad.length), "body", simT("Ce que ta tenue souligne", "What your outfit underlines"), worn);
  if(eyes && l.good.length && !l.excess && l.suits > 0) feel("shown", 2 * Math.min(2, l.good.length), "shown", simT("Ton corps mis en valeur", "Your body shown to advantage"), worn);
  let fan = sim.hero.traits.find(x => x.id === "brands"), secret = fan && !["known", "found"].includes(fan.state);
  let thanks = simT("grâce au trait ", "thanks to the trait ") + (fan ? simTraitName("brands", sim.hero.gender) : "");
  if(fan && l.brand) add("brand:" + normalizeForMatch(l.brand), "looks", 4, secret ? simSomethingElse(1) : simT("Porter du ", "Wearing ") + l.brand, secret ? worn : thanks, {secret});
  else if(fan && eyes) add("nobrand", "looks", -2, secret ? simSomethingElse(-1) : simT("Rien de marque sur toi", "No fine brand on you"), secret ? worn : simT("à cause du trait ", "because of the trait ") + simTraitName("brands", sim.hero.gender), {secret});
}

// {lines: [{key, cat, d, w, when, effect, secret, fixed}], v: the mood}. The heaviest first; they always add up.
function getSimMoodLines(sim, env) {
  let t = env.t, lines = [];
  let add = (key, cat, d, w, when, more) => {
    if(!simRound(d)) return;
    let own = sim.fixes[key]; // corrected by the player
    lines.push({key, cat, d: own ?? simRound(d), w, when, fixed: own !== undefined, ...more});
  };
  for(let n of sim.needs) {
    let x = env.values?.[n.id];
    if(x === undefined || x >= n.low) continue;
    let held = sim.bonds.find(b => b.active && b.need === n.id && b.kind === "control"), seen = held && ["known", "found"].includes(held.state);
    if(held) add("need:" + n.id, "needs", 4, seen ? simT("Tenir bon : ", "Holding out: ") + n.name : simSomethingElse(1), simT("tant que tu t'en prives", "as long as you go without"), {secret: !seen});
    else add("need:" + n.id + (x <= n.crit ? "!" : ""), "needs", x <= n.crit ? -n.worse : -n.bad, n.name + (x <= n.crit ? simT(" : au plus bas", ": at its lowest") : simT(" : manque", ": lacking")), n.refill === "sleep" ? simT("jusqu'à ce que tu dormes", "until you sleep") : simT("jusqu'à : ", "until: ") + (n.act || n.name).toLowerCase());
  }
  let l = env.looks;
  if(l) {
    if(l.comfort < 0) add("comfort:" + normalizeForMatch(l.painful), "body", l.comfort <= -3 ? -8 : l.comfort <= -2 ? -5 : -3, simT("Inconfortable : ", "Uncomfortable: ") + l.painful, simT("tant que tu le portes", "as long as you wear it"));
    else if(l.comfort >= 2) add("cosy", "body", 3, simT("À l'aise dans ta tenue", "At ease in your outfit"), simT("tant que tu la portes", "as long as you wear it"));
    if(l.cold) add(l.cold < 0 ? "cold" : "hot", "body", l.cold < 0 ? -6 : -4, l.cold < 0 ? simT("Tu as froid", "You are cold") : simT("Tu as trop chaud", "You are too hot"), simT("tant que tu es ici, habillé ainsi", "as long as you are here, dressed like this"));
    getSimLooksLines(sim, l, env.eyes, add);
  }
  let home = sim.places.find(p => p.home);
  if(home) {
    let q = home.comfort + home.size, live = simT("tant que tu y habites", "as long as you live there");
    add("home:" + home.id, "home", q <= 2 ? -5 : q <= 5 ? 0 : q <= 7 ? 5 : 8, (q <= 2 ? simT("Logement médiocre : ", "Poor home: ") : q <= 7 ? simT("Beau logement : ", "Fine home: ") : simT("Logement remarquable : ", "Remarkable home: ")) + home.name, live);
    add("upkeep:" + home.id, "home", home.upkeep < 25 ? -6 : home.upkeep < 45 ? -3 : 0, simT("Mal entretenu : ", "Badly kept: ") + home.name, simT("tant que rien n'est fait", "until something is done"));
  }
  for(let p of sim.places.filter(p => p.kind === "animal" && p.upkeep < 25)) add("upkeep:" + p.id, "home", -3, simT("Négligé : ", "Neglected: ") + p.name, simT("tant que rien n'est fait", "until something is done"));
  let m = getSimMoneyLine(sim, env.money);
  if(m) add(m.key, "money", m.d, m.w, m.when);
  if(env.overdue) add("overdue", "duties", -Math.min(12, 4 * env.overdue), simT(`Tâches en retard : ${env.overdue}`, `Overdue duties: ${env.overdue}`), simT("tant qu'elles ne sont pas faites", "until they are done"));
  let friend = Object.values(sim.npcs).filter(n => !n.away).sort((a, b) => b.trust - a.trust)[0];
  if(friend?.trust > 60) add("friend", "people", friend.trust >= 78 ? 6 : 4, simT("Pouvoir compter sur ", "Being able to rely on ") + friend.name, simT("tant que ce lien tient", "as long as this bond holds"));
  for(let e of sim.effects) {
    let d = simRound(getSimEffectNow(e, t));
    if(d) lines.push({key: e.id, cat: e.cat, d, w: e.w, when: simT("s'efface dans ", "fades in ") + describeSimHours(getSimEffectLeft(e, t)) + (d !== simRound(e.d) && !areSimArrowsOn() ? simT(` (${formatSimSigned(e.d)} au départ)`, ` (${formatSimSigned(e.d)} at first)`) : ""), effect: true, secret: e.secret});
  }
  for(let a of sim.aims) if(a.done) add("aim:" + a.id, "aims", SIM_AIM_BONUS, simT("Accompli : ", "Accomplished: ") + (a.goal?.text || simAimName(a.id)), simT("pour toujours", "for ever"));
  lines.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  for(let cat of SIM_CAPPED) {
    let sum = lines.filter(x => x.cat === cat).reduce((n, x) => n + x.d, 0), over = sum - simClamp(sum, -SIM_CAP, SIM_CAP);
    if(over) lines.push({key: "cap:" + cat, cat, d: -over, w: simT("Plafond : ", "Limit: ") + simT(...SIM_CATS[cat]), when: simT(`une catégorie ne dépasse jamais ${SIM_CAP}`, `a category never goes beyond ${SIM_CAP}`), cap: true});
  }
  return {lines, v: simClamp(SIM_BASE + lines.reduce((n, x) => n + x.d, 0), 0, 100)};
}

function updateSimMood(sim, data) {
  let r = getSimMoodLines(sim, getSimMoodEnv(sim, data));
  sim.mood = r.v;
  return r;
}

// What weighs or lifts most, without what the player must not know.
function getSimTopLines(lines, count = 3) { return lines.filter(x => !x.secret && !x.cap && Math.abs(x.d) >= 3).slice(0, count); }

// ── What mood gives ──
function getSimMoodDice(mood) { return mood < 20 ? -2 : mood < 40 ? -1 : mood < 65 ? 0 : mood < 85 ? 1 : 2; }
function getSimMargin(sim) { return Math.max(0, sim.mood - SIM_FLOOR); }
function getSimMoodWord(mood) {
  let w = simT("Au plus bas,Sombre,Morose,Fragile,Stable,En forme,Rayonne", "Rock bottom,Gloomy,Down,Fragile,Steady,In good spirits,Radiant").split(",");
  return w[[10, 20, 40, 50, 65, 85].filter(x => mood >= x).length];
}

// ── Aspirations: a clear criterion, a permanent bonus ──
// goal: {text, money: sum to own (0 = seen by the reading), ok: accepted by the player}
function normalizeSimGoal(g) {
  let text = simText(g?.text, 100);
  return text ? {text, money: simNum(g.money, 0, 1e12, 0), ok: !!g.ok} : null;
}
function finishSimAim(sim, id) {
  let a = sim.aims.find(x => x.id === id);
  if(!a || a.done || !a.goal?.ok) return "";
  a.done = true;
  a.progress = 100;
  if(["hidden", "suspected"].includes(a.state)) a.state = "found";
  return "reached";
}
// Money is checked by the app. Returns the ids just reached.
function checkSimMoneyAims(sim, money) {
  return money ? sim.aims.filter(a => a.goal?.money && money.amount >= a.goal.money && finishSimAim(sim, a.id)).map(a => a.id) : [];
}
function getSimAimProgress(a, money) { return a.done ? 100 : a.goal?.money && money ? simClamp(money.amount / a.goal.money * 100, 0, 100) : a.progress; }

// A real step toward an aspiration. Returns the new state when something was learnt.
function simAimStep(sim, id, size, quote, t) {
  let a = sim.aims.find(x => x.id === id);
  if(!a || a.done) return "";
  let i = Math.round(simNum(size, 1, 3, 1)) - 1, hidden = a.state === "hidden" || a.state === "suspected";
  a.progress = simClamp(a.progress + [1.5, 4, 9][i] * (1 - a.progress / 125), 0, 99);
  addSimEffect(sim, {key: "aim:" + id, cat: "aims", w: hidden ? simSomethingElse(1) : simT("Un pas vers : ", "A step toward: ") + simAimName(id), d: SIM_SIZES[i], t, h: 48, secret: hidden});
  return hidden ? simAddClue(a, quote, t, size >= 3, false) : "";
}

// ── Reading ──
function getSimMoodReadingPart(sim, t) {
  let out = [], shape = [], fr = getUiLanguage() === "fr";
  let active = sim.effects.filter(e => ["events", "people"].includes(e.cat) && !e.secret && getSimEffectNow(e, t)).map(e => literal(e.w)).slice(-8);
  out.push((fr ? `- "feelings" : 0 à 2 moments NOUVEAUX qui touchent vraiment LE HÉROS. "kind" parmi : ` : `- "feelings": 0 to 2 NEW moments that really affect THE HERO. "kind" among: `) + SIM_FEELINGS.map(f => f.id).join(", ")
    + (fr ? `. "size" 1 léger, 2 moyen, 3 fort, 4 majeur (rare : deuil, triomphe d'une vie). "lasts" hours, day, days ou weeks. "why" : la cause concrète en 2 à 6 mots, adressée au héros (« pas de réponse de ton père »). Ne compte pas la faim, la fatigue, les vêtements, le logement ni l'argent : l'application s'en charge.` : `. "size" 1 slight, 2 medium, 3 strong, 4 major (rare: a death, the triumph of a life). "lasts" hours, day, days or weeks. "why": the concrete cause in 2 to 6 words, addressed to the hero ("no answer from your father"). Do not count hunger, tiredness, clothes, home or money: the app does.`)
    + (active.length ? (fr ? " Déjà comptés, à ne reprendre (mêmes mots) que si cela recommence : " : " Already counted, to be given again (same words) only if it happens again: ") + active.join(" ; ") + "." : ""));
  shape.push(`"feelings":[{"kind":"joy","size":1,"lasts":"day","why":"…","quote":"…"}]`);
  if(sim.rules.length) {
    out.push((fr ? `- "rules" : l'un de ces actes du héros a vraiment eu lieu : ` : `- "rules": one of these acts of the hero really took place: `) + sim.rules.map(r => `${r.id} = ${literal(r.act || r.name)}`).join(" ; "));
    shape.push(`"rules":[{"id":"${sim.rules[0].id}","quote":"…"}]`);
  }
  let aims = sim.aims.filter(a => !a.done), def = a => simT(simAimInfo(a.id).defFr, simAimInfo(a.id).defEn), vague = aims.filter(a => !a.goal), clear = aims.filter(a => a.goal?.ok && !a.goal.money);
  if(aims.length) {
    out.push((fr ? `- "aims" : un pas CONCRET du héros vers l'une de ces aspirations (rarement ; "size" 1 petit, 2 net, 3 majeur) : ` : `- "aims": a CONCRETE step of the hero toward one of these (rarely; "size" 1 small, 2 clear, 3 major): `) + aims.map(a => `${a.id} = ${def(a)}`).join(" ; "));
    shape.push(`"aims":[{"id":"${aims[0].id}","size":1,"quote":"…"}]`);
  }
  if(vague.length) {
    out.push((fr ? `- "goals" : TOUJOURS, pour chacune de ces aspirations, un critère clair et vérifiable qui dira qu'elle est accomplie, ambitieux mais possible pour CE héros, en 3 à 10 mots ; "money" : la somme à posséder si le critère est l'argent, sinon 0. Sans "quote" : ` : `- "goals": ALWAYS, for each of these aspirations, a clear, checkable criterion telling it is accomplished, ambitious but possible for THIS hero, in 3 to 10 words; "money": the sum to own if the criterion is money, else 0. No "quote": `) + vague.map(a => `${a.id} = ${def(a)}`).join(" ; "));
    shape.push(`"goals":[{"id":"${vague[0].id}","text":"…","money":0}]`);
  }
  if(clear.length) {
    out.push((fr ? `- "reached" : seulement si le passage montre que ce critère est PLEINEMENT rempli : ` : `- "reached": only if the passage shows this criterion FULLY met: `) + clear.map(a => `${a.id} = ${literal(a.goal.text)}`).join(" ; "));
    shape.push(`"reached":[{"id":"${clear[0].id}","quote":"…"}]`);
  }
  if(!sim.living && isBibleTracked("<Life>", "Money")) {
    out.push(fr ? `- "living" : TOUJOURS, ce que coûte à ce héros un mois de vie ordinaire (toit, repas, déplacements), en nombre, dans la monnaie de la page Vie.` : `- "living": ALWAYS, what a month of ordinary life (roof, meals, travel) costs this hero, as a number, in the currency of the Life page.`);
    shape.push(`"living":900`);
  }
  return {text: out.join("\n"), shape: shape.join(",")};
}

// list(x) = the facts proven by a quote. Returns the news for describeSimNews.
function applySimMoodReading(sim, a, list, t, money) {
  let news = [];
  for(let f of list(a.feelings).slice(0, 2)) simFeel(sim, f.kind, f.size, f.why, t, f.lasts);
  for(let r of list(a.rules)) applySimRule(sim, r.id, t);
  for(let s of list(a.aims).slice(0, 2)) news.push(["aim", s.id, simAimStep(sim, s.id, s.size, s.quote, t)]);
  for(let g of (Array.isArray(a.goals) ? a.goals : []).filter(g => g && typeof g === "object")) {
    let aim = sim.aims.find(x => x.id === g.id && !x.goal && !x.done);
    if(aim) aim.goal = normalizeSimGoal({...g, ok: aim.state === "hidden" || aim.state === "suspected"}); // nobody can accept what is still secret
  }
  for(let r of list(a.reached)) if(sim.aims.some(x => x.id === r.id && !x.goal?.money)) news.push(["aim", r.id, finishSimAim(sim, r.id)]);
  if(!sim.living && Number(a.living) > 0) sim.living = simNum(a.living, 0, 1e9, 0);
  for(let id of checkSimMoneyAims(sim, money)) news.push(["aim", id, "reached"]);
  holdSimPain(sim, t);
  return news;
}

// ── Before an effort ──
// What the action costs and leaves. Always possible when it asks for no effort.
function getSimEffort(sim, effort, force) {
  let e = SIM_EFFORTS[effort] || SIM_EFFORTS[0], price = Math.round(e.price * force * SIM_LEVELS[sim.level]), after = sim.mood - price;
  return {price, hours: e.hours, after, ok: !price || after >= SIM_FLOOR};
}

// ── In words ──
function formatSimSigned(d) { return (d < 0 ? "−" : "+") + Math.abs(Math.round(d)); }
function describeSimHours(h) { return h >= 36 ? Math.round(h / 24) + simT(" jours", " days") : h >= 24 ? simT("1 jour", "1 day") : Math.max(1, Math.round(h)) + " h"; }
// Setting of this device: numbers, or arrows without any number.
function areSimArrowsOn() { return localStorage.simGaugeMode === "arrows"; }
function setSimGaugeMode(mode) { localStorage.simGaugeMode = mode === "arrows" ? "arrows" : "numbers"; renderSimUi(); }
function formatSimChange(d) { return areSimArrowsOn() ? (d < 0 ? "▼" : "▲").repeat(Math.abs(d) >= 9 ? 3 : Math.abs(d) >= 5 ? 2 : 1) : formatSimSigned(d); }
function formatSimMood(mood) { return areSimArrowsOn() ? getSimMoodWord(mood) : `${mood}/100 · ${getSimMoodWord(mood)}`; }
// What a trait does to mood, for the player.
function describeSimTraitMood(id) {
  let say = (names, k) => `${names.join(", ")} ${k === 0 ? simT("sans effet", "without effect") : "×" + k.toLocaleString(getUiLanguage() === "fr" ? "fr" : "en")}`, by = new Map(), put = (name, k) => { if(k !== undefined && k !== 1) by.set(k, [...(by.get(k) || []), name]); };
  let looks = {proud: ["belle allure", "fine looks"], odd: ["tenue déplacée", "outfit out of place"], bare: ["se sentir exposé", "feeling exposed"], body: ["tenue peu flatteuse", "unflattering outfit"], shown: ["corps mis en valeur", "body shown to advantage"]};
  for(let f of SIM_FEELINGS) put(simT(f.fr, f.en), f.traits[id] ?? simTrait(id)?.feel?.[f.id]);
  for(let [k, name] of Object.entries(looks)) put(simT(...name), SIM_LOOK_TRAITS[k][id]);
  let out = [...by].sort((a, b) => b[0] - a[0]).map(([k, names]) => say(names, k));
  if(id === "brands") out.unshift(simT("porter une grande marque : +4", "wearing a fine brand: +4"));
  return out.join(" ; ");
}

// ── On screen ──
function renderSimMoodLines(r, editable) {
  let ui = getSimUi(), row = (left, right, cls = "") => `<div class="simMoodLine ${cls}"><span>${left}</span>${right}</div>`;
  let html = areSimArrowsOn() ? "" : row(simT("Base", "Base"), `<b>${SIM_BASE}</b>`, "isBase");
  for(let x of r.lines) {
    if(!x.d && !editable) continue;
    let text = `${escapeHtml(x.w)}<small>${escapeHtml(x.when)}${x.fixed ? simT(" · corrigé par toi", " · corrected by you") : ""}</small>`, value = `<b class="${x.d < 0 ? "isDown" : "isUp"}">${x.d ? formatSimChange(x.d) : "0"}</b>`;
    if(!editable || x.cap) { html += row(text, value); continue; }
    html += `<button class="simMoodLine" data-key="${escapeHtml(x.key)}" aria-expanded="${ui.line === x.key}" onclick="openSimLine(this.dataset.key)"><span>${text}</span>${value}</button>${ui.line === x.key ? renderSimLineForm(x) : ""}`;
  }
  return html || `<div class="simNote">${simT("Rien ne pèse ni ne porte en ce moment.", "Nothing weighs or lifts right now.")}</div>`;
}
function describeSimMargin(sim) {
  let dice = getSimMoodDice(sim.mood), margin = getSimMargin(sim), arrows = areSimArrowsOn();
  return `<div class="simLine"><span>${simT("Ta marge pour un effort", "Your room for an effort")}</span> ${arrows ? getSimBand(margin, [1, 10, 25], simT("aucune|faible|moyenne|large", "none|small|medium|large").split("|")) : margin ? simT(`${margin} (${sim.mood}, moins le plancher de ${SIM_FLOOR})`, `${margin} (${sim.mood}, minus the floor of ${SIM_FLOOR})`) : simT(`aucune : il faut plus de ${SIM_FLOOR}`, `none: more than ${SIM_FLOOR} is needed`)}</div>
    <div class="simLine"><span>${simT("Dés", "Dice")}</span> ${dice ? (arrows ? formatSimChange(dice) : formatSimSigned(dice)) : simT("aucun effet à ce niveau", "no effect at this level")}</div>`;
}
function openSimLine(key) { let ui = getSimUi(); ui.line = ui.line === key ? "" : key; renderSimCards(true); }
function renderSimLineForm(x) {
  let e = x.effect && getLifeSim().effects.find(e => e.id === x.key), left = e && getSimEffectLeft(e, getSimNow(getNotebookDataForScope("bible")));
  let field = (label, input) => `<label class="simField"><span>${label}</span><span>${input}</span></label>`;
  return `<div class="simForm">${field(simT("Effet sur le moral", "Effect on mood"), `<input class="simNumber" type="number" min="-40" max="40" value="${x.d}" data-key="${escapeHtml(x.key)}" onchange="fixSimLine(this.dataset.key,'d',this.value)">`)}
    ${e ? field(simT("S'efface dans", "Fades in"), `<input class="simNumber" type="number" min="1" max="8760" value="${Math.max(1, Math.round(left))}" data-key="${escapeHtml(x.key)}" onchange="fixSimLine(this.dataset.key,'h',this.value)"> h`) : ""}
    ${e || x.fixed ? `<div class="simButtons"><button class="btn" data-key="${escapeHtml(x.key)}" onclick="fixSimLine(this.dataset.key,'','')">${e ? simT("Retirer cette ligne", "Remove this line") : simT("Valeur normale", "Usual value")}</button></div>` : ""}</div>`;
}
// A state keeps the player's value each time it comes back; an effect starts again from it.
function fixSimLine(key, field, value) {
  let t = getSimNow(getNotebookDataForScope("bible"));
  if(field && (value === "" || !Number.isFinite(Number(value)))) return;
  changeSimByHand(sim => {
    let e = sim.effects.find(x => x.id === key);
    if(!field) { if(e) sim.effects = sim.effects.filter(x => x !== e); else delete sim.fixes[key]; getSimUi().line = ""; return; }
    if(!e) { sim.fixes[key] = Math.round(simNum(value, -40, 40, 0)); return; }
    let now = simRound(getSimEffectNow(e, t)), left = Math.max(1, getSimEffectLeft(e, t));
    Object.assign(e, {d: field === "d" ? Math.round(simNum(value, -40, 40, now)) : now, h: field === "h" ? simNum(value, 1, 8760, left) : left, t: t || e.t});
  });
}
function normalizeSimFixes(raw) {
  return Object.fromEntries(Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}).filter(([k, v]) => k && Number.isFinite(v)).slice(-60).map(([k, v]) => [k.slice(0, 120), simClamp(Math.round(v), -40, 40)]));
}

function renderSimMoodHelp() {
  let ui = getSimUi(), row = (a, b) => `<div class="simLine"><span>${a}</span> ${b}</div>`;
  return `<details${ui.help ? " open" : ""} ontoggle="getSimUi().help=this.open"><summary>${simT("Comment marche le moral", "How mood works")}</summary>
    <div class="simLine"><b>${simT(`Moral = ${SIM_BASE} + tes bonus et malus du moment`, `Mood = ${SIM_BASE} + your bonuses and maluses of the moment`)}</b></div>
    ${row(simT("Tant que c'est vrai", "As long as it is true"), simT("disparaît avec sa cause : vêtement inconfortable, dettes, besoin qui manque.", "goes with its cause: uncomfortable clothes, debts, a lacking need."))}
    ${row(simT("S'efface peu à peu", "Fades"), simT("fort au début, puis de moins en moins : événements, douleur, efforts.", "strong at first, then less and less: events, pain, efforts."))}
    ${row(simT("Permanent", "Permanent"), simT(`une aspiration accomplie : +${SIM_AIM_BONUS}.`, `an accomplished aspiration: +${SIM_AIM_BONUS}.`))}
    ${row(simT("Dés", "Dice"), simT("−2 sous 20, −1 sous 40, +1 dès 65, +2 dès 85.", "−2 below 20, −1 below 40, +1 from 65, +2 from 85."))}
    ${row(simT("Efforts", "Efforts"), simT(`petit −${SIM_EFFORTS[1].price}, pénible −${SIM_EFFORTS[2].price}, très dur −${SIM_EFFORTS[3].price}, avant l'effet de tes traits. Dormir les efface deux fois plus vite. Un effort ne peut pas te faire passer sous ${SIM_FLOOR}.`, `small −${SIM_EFFORTS[1].price}, hard −${SIM_EFFORTS[2].price}, very hard −${SIM_EFFORTS[3].price}, before the effect of your traits. Sleep clears them twice as fast. An effort cannot bring you below ${SIM_FLOOR}.`))}
    ${row(simT("Limites", "Limits"), simT(`corps, allure, logement, argent, tâches, proches et événements : jamais plus de ${SIM_CAP} chacun. Besoins, efforts, règles et aspirations n'ont pas de limite.`, `body, looks, home, money, duties, close ones and events: never more than ${SIM_CAP} each. Needs, efforts, rules and aspirations have no limit.`))}
    ${row(simT("Qui décide", "Who decides"), simT("l'application calcule ; l'IA nomme les événements et choisit leur force dans une liste (3, 6, 10, 15) ; toi, tu peux corriger chaque ligne.", "the app computes; the AI names events and picks their strength in a list (3, 6, 10, 15); you may correct each line."))}</details>`;
}

// Rules on the Mind card.
function renderSimRules(sim) {
  let ui = getSimUi(), d = window.simRuleDraft || (window.simRuleDraft = {d: 3, h: 6}), field = (label, input) => `<label class="simField"><span>${label}</span><span>${input}</span></label>`;
  return `<details${ui.rules ? " open" : ""} ontoggle="getSimUi().rules=this.open"><summary>${simT("Tes règles de moral", "Your mood rules")} (${sim.rules.length})</summary>
    <div class="simNote">${simT("Après un acte, un bonus ou un malus qui s'efface. Exemple : boire un café, +3, 3 h.", "After an act, a bonus or malus that fades. Example: drinking a coffee, +3, 3 h.")}</div>
    ${sim.rules.map(r => `<div class="simMoodLine"><span>${escapeHtml(r.name)}<small>${escapeHtml(r.act ? r.act + " · " : "")}${simT("s'efface en ", "fades in ")}${describeSimHours(r.h)}</small></span><b class="${r.d < 0 ? "isDown" : "isUp"}">${formatSimChange(r.d)}</b><button class="simEye" title="${simT("Supprimer", "Delete")}" onclick="deleteSimRule('${r.id}')">✕</button></div>`).join("")}
    ${sim.rules.length < 12 ? `<div class="simForm">${field(simT("Quand", "When"), `<input class="simText" type="text" maxlength="60" value="${escapeHtml(d.name || "")}" placeholder="${simT("ex. boire un café", "e.g. drinking a coffee")}" oninput="window.simRuleDraft.name=this.value">`)}
      ${field(simT("Moral", "Mood"), `<input class="simNumber" type="number" min="-20" max="20" value="${escapeHtml(d.d)}" oninput="window.simRuleDraft.d=this.value">`)}${field(simT("S'efface en", "Fades in"), `<input class="simNumber" type="number" min="1" max="8760" value="${escapeHtml(d.h)}" oninput="window.simRuleDraft.h=this.value"> h`)}
      <div class="simButtons"><button class="btn" onclick="createSimRule()">${simT("Ajouter cette règle", "Add this rule")}</button></div></div>` : ""}</details>`;
}
function addSimRule(sim, rule) {
  let r = normalizeSimRule({...rule, id: ""});
  if(!r.name || !r.d || sim.rules.length >= 12 || sim.rules.some(x => normalizeForMatch(x.name) === normalizeForMatch(r.name))) return null;
  sim.rules.push(r);
  return r;
}
function createSimRule() {
  let done = null;
  changeSimByHand(sim => { done = addSimRule(sim, window.simRuleDraft || {}); });
  if(!done) return showStoryDriveNotice(simT("Il faut un nom nouveau et un effet différent de 0.", "It needs a new name and an effect other than 0."));
  window.simRuleDraft = null;
  renderSimCards(true);
}
function deleteSimRule(id) { changeSimByHand(sim => { sim.rules = sim.rules.filter(r => r.id !== id); }); }
