// Simulation: skills. Learning, practising, forgetting, over days or years.
// Plain script loaded by index.html; its functions are global. Other rules: src/sim.js.
//
// A skill = hours really learned (they fade very little) + form (it rusts fast, returns fast).
// Nothing ticks: the state at a given time is computed from the last practice, so the clock
// can move by any means. Only words are shown. rev = changes made by the player's hand:
// cancelling a reading never undoes them.

const SIM_SKILL_MAX = 20;
const SIM_SKILL_GRACE_D = 3; // days without practice that cost nothing
// id | fr | en | learning speed | days for half of the form to go, for a beginner
const SIM_SKILL_FAMILIES = [
  ["body", "physique", "physical", 1, 14],
  ["hand", "manuelle", "manual", 1.1, 40],
  ["mind", "intellectuelle", "intellectual", 0.9, 30],
  ["social", "sociale", "social", 0.9, 60],
  ["art", "artistique", "artistic", 0.8, 21],
].map(r => ({id: r[0], fr: r[1], en: r[2], speed: r[3], half: r[4]}));
// from = level 0-100 where the word starts; hours = given when the player or the story sets this level
const SIM_SKILL_BANDS = [
  [0, "découverte", "discovery", 1], [8, "bases", "basics", 15], [22, "correct", "fair", 75],
  [42, "solide", "solid", 300], [62, "maîtrise", "mastery", 1200], [80, "excellence", "excellence", 4000],
].map(r => ({from: r[0], fr: r[1], en: r[2], hours: r[3]}));
const SIM_SKILL_BEFORE = [-1, 1, 3, 4]; // "before" of the reading -> band (-1: never done)
const SIM_SKILL_HOW = {alone: 1, test: 1.3, taught: 1.6};
const SIM_SKILL_TRAITS = {discipline: 1.15, patience: 1.1, curiosity: 1.1, casualness: 0.85, impulsiveness: 0.9, fear_failure: 0.85};

function simSkillFamily(id) { return SIM_SKILL_FAMILIES.find(f => f.id === id) || SIM_SKILL_FAMILIES[1]; }
function simSkillWord(band) { let b = SIM_SKILL_BANDS[band]; return simT(b.fr, b.en); }
function cleanSimSkillName(name) { return cleanTrackerName((name ?? "").toString().replace(/[()%,\d]/g, " ")).slice(0, 30).trim(); }
function findSimSkill(sim, name) { let w = normalizeForMatch(name); return w ? sim.skills.find(s => s.id === name || normalizeForMatch(s.name) === w) || null : null; }

function normalizeSimSkill(s) {
  let hours = simNum(s.hours, 0, 20000, 0);
  return {
    id: simId(s.id) || "k" + Math.floor(Math.random() * 1e9).toString(36), name: cleanSimSkillName(s.name),
    family: SIM_SKILL_FAMILIES.some(f => f.id === s.family) ? s.family : "", // "" = not known yet: the reading will tell
    hours, best: Math.max(hours, simNum(s.best, 0, 20000, 0)),
    form: simNum(s.form, 0, 100, 100), last: Number(s.last) || 0, today: simNum(s.today, 0, 24, 0),
    shown: Math.round(simNum(s.shown, -1, 5, -1)), rev: Math.round(simNum(s.rev, 0, 1e9, 0)),
  };
}
function normalizeSimSkills(list) {
  let out = [];
  for(let s of list.map(normalizeSimSkill)) if(s.name && out.length < SIM_SKILL_MAX && !out.some(x => x.id === s.id || normalizeForMatch(x.name) === normalizeForMatch(s.name))) out.push(s);
  return out;
}

// ── Rules ──
// Each hour teaches less than the one before: 6 h, 30 h, 150 h, 650 h, 2400 h for each new word.
function simSkillLevel(hours) { return simClamp(100 * Math.log(1 + hours / 8) / Math.log(1251), 0, 100); }
function simSkillBand(level) { return SIM_SKILL_BANDS.filter(b => level >= b.from - 1e-9).length - 1; }

// The skill at time t: {hours, form, level, band, use}. use = what the hero can really do now.
function getSimSkillState(skill, t) {
  let days = skill.last && t ? Math.max(0, (t - skill.last) / 86400000 - SIM_SKILL_GRACE_D) : 0;
  let half = simSkillFamily(skill.family).half * (1 + simSkillLevel(skill.hours) / 50); // well learned: rusts slower
  let form = skill.form * Math.pow(0.5, days / half);
  let floor = skill.best / 2; // never wholly forgotten
  let hours = skill.hours <= floor ? skill.hours : floor + (skill.hours - floor) * Math.pow(0.5, days / (half * 8));
  let level = simSkillLevel(hours);
  return {hours, form, level, band: simSkillBand(level), use: level * (0.65 + 0.35 * form / 100)};
}

// minutes = total practised, spread over some days. Returns the new band when a record is reached, else -1.
function simPracticeSkill(sim, skill, minutes, days, how, t) {
  let now = getSimSkillState(skill, t), h = Math.max(0, minutes) / 60;
  days = Math.max(1, days);
  let done = days === 1 && skill.last && new Date(skill.last).toDateString() === new Date(t).toDateString() ? skill.today : 0;
  let useful = x => x <= 2 ? x : Math.min(4, 2 + (x - 2) / 2); // a whole day of practice is not worth four days
  let gain = days * Math.max(0, useful(done + h / days) - useful(done));
  gain *= simSkillFamily(skill.family).speed * (SIM_SKILL_HOW[how] || 1) * (getSimGear(sim, skill.name) ? 1.25 : 1) * (sim.mood < 25 ? 0.6 : sim.mood < 40 ? 0.8 : 1);
  for(let tr of sim.hero.traits) gain *= SIM_SKILL_TRAITS[tr.id] || 1;
  // What was once known comes back three times faster.
  let back = Math.min(gain * 3, Math.max(0, skill.best - now.hours));
  let record = simSkillBand(simSkillLevel(skill.best));
  skill.hours = Math.min(20000, now.hours + back + (gain - back / 3));
  skill.best = Math.max(skill.best, skill.hours);
  skill.form = 100 - (100 - now.form) * Math.exp(-h / 3);
  skill.today = Math.min(24, done + h / days);
  skill.last = t;
  let band = simSkillBand(simSkillLevel(skill.best));
  return band > record ? band : -1;
}

function simSetSkillBand(skill, band, t) {
  skill.hours = skill.best = band < 0 ? 0 : SIM_SKILL_BANDS[band].hours;
  skill.form = 100;
  skill.last = t || 0;
  skill.today = 0;
}

function simAddSkill(sim, name, family, band, t, rev) {
  if(sim.skills.length >= SIM_SKILL_MAX || findSimSkill(sim, name)) return null;
  let skill = normalizeSimSkill({name, family, rev});
  if(!skill.name) return null;
  simSetSkillBand(skill, band, t);
  sim.skills.push(skill);
  return skill;
}

// Help or hindrance on the d20: -1 for a complete beginner, +5 for an expert in good form.
function simSkillBonus(state) { return simClamp(Math.round(state.use / 14) - 1, -1, 5); }

// A cancelled reading: skills and marks go back, except those the player has changed since.
function simRestoreList(now, saved) {
  if(!Array.isArray(saved)) return now;
  let out = saved.map(o => { let n = now.find(s => s.id === o.id); return n && n.rev !== o.rev ? n : simClone(o); });
  return [...out, ...now.filter(s => s.rev && !out.some(o => o.id === s.id))];
}

// ── Hero page ──
// One line written by the app: "Compétences : Cuisine (correct) ; Piano (solide, rouillé)".
// The player can pause it in the tracking list, like anything else.
function simSkillsOn() { return getBibleTrackers().find(t => t.page === "<Hero>" && canonicalBibleLabel(t.name) === "Skills")?.on !== false; }

function simRustWord(form) { return form < 40 ? simT("rouillé", "rusty") : form < 70 ? simT("un peu rouillé", "slightly rusty") : ""; }
function describeSimSkill(state) { return simSkillWord(state.band) + (simRustWord(state.form) ? ", " + simRustWord(state.form) : ""); }

// -> [{name, band}]; band -1 when no known level is written. Older pages have numbers: "Cuisine 2".
function readSimSkillsLine(value) {
  if(window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value)) return [];
  return (value || "").split(";").map(seg => {
    let m = seg.trim().match(/^([^(]*?)\s*(?:\(([^)]*)\)|(\d{1,3}))?\s*$/);
    if(!m) return null;
    let word = normalizeForMatch((m[2] || "").split(",")[0]);
    let band = m[3] !== undefined ? Math.min(5, Number(m[3])) : SIM_SKILL_BANDS.findIndex(b => [b.fr, b.en].some(w => normalizeForMatch(w) === word));
    return {name: cleanSimSkillName(m[1]), band};
  }).filter(s => s && s.name);
}

// What the player (or the first page) wrote: new skills join the sheet, a changed level is obeyed.
function adoptSimSkills(sim, value, t) {
  for(let {name, band} of readSimSkillsLine(value)) {
    let skill = findSimSkill(sim, name);
    if(!skill) { skill = simAddSkill(sim, name, "", band < 0 ? 2 : band, t, 1); if(skill) skill.shown = band; }
    else if(band >= 0 && skill.shown >= 0 && band !== skill.shown) { simSetSkillBand(skill, band, t); skill.shown = band; skill.rev++; }
  }
}

function writeSimSkillsLine(sim, t) {
  return sim.skills.map(s => {
    if(!s.last && t) s.last = t; // added before the clock existed
    let state = getSimSkillState(s, t);
    s.shown = state.band;
    return `${s.name} (${describeSimSkill(state)})`;
  }).join(" ; ");
}

// ── Reading, prompts ──
function getSimSkillsReadingPart() {
  if(!simSkillsOn()) return null;
  let sim = getLifeSim(), known = sim.skills.map(s => `${s.id} = ${s.name}`).join(" ; ");
  let families = SIM_SKILL_FAMILIES.map(f => simT(`${f.id} (${f.fr})`, f.id)).join(", ");
  return {
    text: simT(`- "practice" : le héros a réellement pratiqué ou étudié quelque chose qui s'apprend (jardiner, jouer au foot, philosopher…), pas un geste banal. "skill" : l'identifiant parmi : ${known || "aucun encore"} ; sinon un nom général de 1 à 3 mots (Football, pas Tirer au but). "minutes" : temps total de pratique dans ce passage. "how" : alone, taught (quelqu'un lui apprend) ou test (épreuve réelle : match, examen, travail). "family" parmi ${families}. Pour une compétence nouvelle seulement : "before" 0 jamais fait, 1 quelques bases, 2 bon, 3 professionnel, selon ce que le texte établit (0 dans le doute).`,
      `- "practice": the hero really practised or studied something that is learned (gardening, football, philosophy…), not an ordinary gesture. "skill": the id among: ${known || "none yet"}; else a general name of 1 to 3 words (Football, not Shooting at goal). "minutes": total practice time in this passage. "how": alone, taught (someone teaches them) or test (the real thing: match, exam, work). "family" among ${families}. For a new skill only: "before" 0 never done, 1 some basics, 2 good, 3 professional, as the text establishes (0 when in doubt).`),
    shape: `"practice":[{"skill":"${sim.skills[0]?.id || "…"}","minutes":30,"how":"alone","family":"hand","before":0,"quote":"…"}]`,
  };
}

// entries: quoted facts of the reading. Returns news for describeSimNews.
function applySimPractice(sim, entries, time, t) {
  let news = [], seen = new Set();
  if(!simSkillsOn()) return news;
  let awake = Math.max(5, time.minutes - time.asleep), days = Math.max(1, Math.ceil(time.minutes / 1440));
  for(let p of entries.slice(0, 3)) {
    let skill = findSimSkill(sim, (p.skill ?? "").toString()), fresh = !skill;
    if(sim.body && /^(endurance|musculation|muscles?|body ?building|fitness)$/.test(normalizeForMatch(p.skill))) continue; // the body: src/sim-body.js
    if(fresh) skill = simAddSkill(sim, p.skill, p.family, SIM_SKILL_BEFORE[Math.round(simNum(p.before, 0, 3, 0))], t, 0);
    if(!skill || seen.has(skill.id)) continue;
    seen.add(skill.id);
    if(!skill.family) skill.family = normalizeSimSkill({family: p.family}).family;
    let minutes = Math.min(Number(p.minutes) > 0 ? Number(p.minutes) : Math.min(60, awake), days > 1 ? awake * 0.6 : awake);
    let band = simPracticeSkill(sim, skill, minutes, days, p.how, t);
    if(fresh) news.push(["skill", skill.name, "new"]);
    else if(band > 0) news.push(["skill", skill.name, simSkillWord(band)]);
    if(band <= 0) continue;
    simFeel(sim, "achievement", band >= 3 ? 2 : 1, skill.name, t);
    if(band >= 3) for(let aim of ["mastery", ...(skill.family === "mind" ? ["knowledge"] : [])]) news.push(["aim", aim, simAimStep(sim, aim, band >= 5 ? 3 : 2, p.quote, t)]);
  }
  return news;
}

function getSimSkillsPrompt() {
  let sim = getLifeSim();
  if(!sim.skills.length || !simSkillsOn()) return "";
  let scale = SIM_SKILL_BANDS.map(b => simT(b.fr, b.en)).join(" < "), now = getSimNow(getNotebookDataForScope("bible"));
  return simT("- Ce que le héros sait faire : ", "- What the hero can do: ") + sim.skills.map(s => literal(`${s.name} (${describeSimSkill(getSimSkillState(s, now))})`)).join(" ; ")
    + simT(`. Échelle : ${scale}. Montre ce niveau exact par les gestes et leur résultat ; rouillé = hésitations, puis cela revient. Un savoir-faire technique absent de cette liste et de son passé est maladroit. Une séance ne transforme personne : n'annonce jamais un progrès de niveau.`,
      `. Scale: ${scale}. Show this exact level through gestures and results; rusty = hesitation, then it comes back. A technical skill missing from this list and from their past is clumsy. One session transforms no one: never announce a new level.`);
}

function getSimSkillsFateRule() {
  let sim = getLifeSim();
  if(!sim.skills.length || !simSkillsOn()) return "";
  let list = sim.skills.map(s => `${s.id} = ${sanitizeFateText(s.name, 30)}`).join(" ; ");
  return simT(` COMPÉTENCES : ajoute "skill", l'identifiant de celle qui sert vraiment à CETTE action, sinon "" : ${list}. L'application ajoute son effet : ne le compte pas dans modifier.`,
    ` SKILLS: add "skill", the id of the one that really serves THIS action, else "": ${list}. The app adds its effect: do not count it in modifier.`);
}

// For simVerdict: {bonus, reason} or null.
function getSimSkillHelp(sim, id, t) {
  let skill = simSkillsOn() && id && sim.skills.find(s => s.id === id);
  if(!skill) return null;
  let state = getSimSkillState(skill, t), bonus = simSkillBonus(state);
  let gear = getSimGear(sim, skill.name);
  if(gear) bonus++;
  return {bonus, reason: `${skill.name}, ${describeSimSkill(state)}` + (gear ? ", " + gear.name : "") + (bonus > 0 ? simT(" (plus facile)", " (easier)") : bonus < 0 ? simT(" (plus dur)", " (harder)") : "")};
}

// ── Card ──
function openSimSkill(id) { let ui = getSimUi(); ui.skill = ui.skill === id ? "" : id; renderSimCards(true); }

function createSimSkill() {
  let d = window.simSkillDraft || {}, sim = getLifeSim(), name = cleanSimSkillName(d.name);
  if(!name || findSimSkill(sim, name)) return showStoryDriveNotice(simT("Ce nom est vide ou déjà pris.", "This name is empty or already used."));
  if(sim.skills.length >= SIM_SKILL_MAX) return showStoryDriveNotice(simT(`${SIM_SKILL_MAX} compétences au plus.`, `${SIM_SKILL_MAX} skills at most.`));
  window.simSkillDraft = null;
  getSimUi().skill = "";
  let now = getSimNow(getNotebookDataForScope("bible"));
  changeSimByHand(s => simAddSkill(s, name, d.family, Math.round(simNum(d.band, 0, 5, 1)), now, 1));
}

function setSimSkill(id, field, value) {
  let now = getSimNow(getNotebookDataForScope("bible"));
  changeSimByHand(sim => {
    let skill = sim.skills.find(s => s.id === id);
    if(!skill) return;
    if(field === "band") simSetSkillBand(skill, Math.round(simNum(value, 0, 5, 1)), now);
    else if(field === "family") skill.family = simSkillFamily(value).id;
    skill.rev++;
    skill.shown = -1; // the page still has the old word
  });
}

function forgetSimSkills(sim, ids) {
  sim.skills = sim.skills.filter(s => !ids.includes(s.id));
  // Also in the state kept for a cancellation: it must not bring them back.
  let last = window.lastBibleReading?.sim;
  if(Array.isArray(last?.skills)) last.skills = last.skills.filter(s => !ids.includes(s.id));
}
function deleteSimSkill(id) { deleteSimHeroEntry("Skills", sim => forgetSimSkills(sim, [id]), writeSimSkillsLine); }

// Removes something from the sheet and from its line of the Hero page, else the line would bring it back.
function deleteSimHeroEntry(label, forget, write) {
  syncOpenBiblePage();
  let data = getNotebookDataForScope("bible"), hero = getSimTab(data, "<Hero>");
  forget(getLifeSim());
  if((hero?.content || "").trim()) {
    let lines = hero.content.split("\n");
    setSimBlockLine(lines, 0, lines.length, label, write(getLifeSim(), getSimNow(data)) || null);
    hero.content = lines.join("\n");
    setNotebookDataForScope("bible", data);
    showBiblePagesAfterChange();
  }
  requestSaveCurrentStory({debounceMs: 400});
  renderSimCards(true);
}

function renderSimSkills(sim, now) {
  let ui = getSimUi(), d = window.simSkillDraft || (window.simSkillDraft = {});
  let families = SIM_SKILL_FAMILIES.map(f => [f.id, simT(f.fr, f.en)]), bands = SIM_SKILL_BANDS.map((b, i) => [i, simT(b.fr, b.en)]);
  let row = (label, html) => `<label class="simField"><span>${label}</span><span>${html}</span></label>`;
  let list = sim.skills.map(s => {
    let state = getSimSkillState(s, now), idle = s.last && now ? Math.floor((now - s.last) / 86400000) : 0;
    let since = idle < 1 ? "" : simT(` Dernière pratique il y a ${idle} jour${idle > 1 ? "s" : ""}.`, ` Last practised ${idle} day${idle > 1 ? "s" : ""} ago.`);
    return `<button class="simNeed simSkill" aria-expanded="${ui.skill === s.id}" onclick="openSimSkill('${s.id}')"><span>${escapeHtml(s.name)}</span><span class="simBar"><span style="width:${Math.max(2, Math.round(state.level))}%"></span></span><span>${describeSimSkill(state)}</span></button>` + (ui.skill !== s.id ? "" : `<div class="simForm">
      <div class="simNote">${simRustWord(state.form) ? simT("Cela se perd, mais revient vite en pratiquant.", "It is fading, but returns fast with practice.") : simT("En forme.", "In good form.")}${since}</div>
      ${row(simT("Niveau", "Level"), `<select onchange="setSimSkill('${s.id}','band',this.value)">${simOptions(bands, state.band)}</select>`)}
      ${row(simT("Famille", "Family"), `<select onchange="setSimSkill('${s.id}','family',this.value)">${simOptions(families, s.family, s.family ? undefined : simT("— à préciser —", "— to specify —"))}</select>`)}
      ${row(simT("Aussi pour les personnages", "Also for the cast"), `<input type="checkbox"${findSimNpcSkill(sim, s.name) ? " checked" : ""} onchange="followSimHeroSkill('${s.id}',this.checked)">`)}
      <div class="simButtons"><button class="btn-danger" onclick="deleteSimSkill('${s.id}')">${simT("Supprimer", "Delete")}</button></div></div>`);
  }).join("");
  return `<section><h4>${simT("Compétences", "Skills")}</h4><div class="simNote">${simSkillsOn() ? simT("Elles s'ajoutent en pratiquant dans l'histoire, progressent sur des semaines et rouillent sans pratique.", "They are added by practising in the story, progress over weeks and rust without practice.") : simT("En pause dans la liste de suivi.", "Paused in the tracking list.")}</div>${list}
    <details><summary>${simT("+ Compétence déjà acquise", "+ Skill already learned")}</summary><div class="simForm">
      ${row(simT("Nom", "Name"), `<input class="simText" type="text" maxlength="30" value="${escapeHtml(d.name || "")}" oninput="window.simSkillDraft.name=this.value">`)}
      ${row(simT("Niveau", "Level"), `<select onchange="window.simSkillDraft.band=this.value">${simOptions(bands, d.band ?? 1)}</select>`)}
      ${row(simT("Famille", "Family"), `<select onchange="window.simSkillDraft.family=this.value">${simOptions(families, d.family || "hand")}</select>`)}
      <div class="simButtons"><button class="btn" onclick="createSimSkill()">${simT("Ajouter", "Add")}</button></div></div></details></section>`;
}
