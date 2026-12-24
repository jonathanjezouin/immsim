// Simulation on screen: bar under the story, Mind (Hero page) / Cast / Life cards, needs form.
// Plain script loaded by index.html; its functions are global. Rules: src/sim.js.
//
// The cards sit in the bible panel, in place of the page text; "Edit the text" shows it again.
// Mood lines, their correction and the rules: src/sim-mood.js. window.simUi = what is open {hud, item, need, line}.

function getSimUi() { return window.simUi || (window.simUi = {hud: "", item: "", need: "", project: false, setup: false}); }

function renderSimUi() {
  try { renderSimHud(); renderSimCards(); renderSimSettings(); renderSimTraitsScreen(false); } catch(e) { console.error(e); }
}

// ── Changes made by the player ──
// change() edits the sim; the pages follow. Need levels are kept even if a need is renamed.
function changeSimByHand(change) {
  syncOpenBiblePage();
  let sim = getLifeSim(), data = getNotebookDataForScope("bible"), hero = getSimTab(data, "<Hero>");
  let values = getSimHeroValues(hero?.content);
  change(sim, values);
  if((hero?.content || "").trim() && sim.needs.length) {
    let lines = hero.content.split("\n");
    setSimBlockLine(lines, 0, lines.length, "Needs", writeSimNeedValues(sim, values));
    hero.content = lines.join("\n");
  }
  if((storySoFarEl.value || "").trim() || sim.started) {
    let lost = syncSimPages(data);
    if(lost.length) showStoryDriveNotice(lost.slice(0, 3).join("\n"));
  }
  setNotebookDataForScope("bible", data);
  rememberSimNeeds();
  showBiblePagesAfterChange();
  requestSaveCurrentStory({debounceMs: 400});
  renderSimCards(true);
}

function openSimItem(id) { let ui = getSimUi(); ui.item = ui.item === id ? "" : id; renderSimCards(true); }
function toggleSimHud(id) { let ui = getSimUi(); ui.hud = ui.hud === id ? "" : id; renderSimHud(); }
function toggleSimReveal() { window.simRevealed = !window.simRevealed; renderSimCards(true); }

function toggleSimText() {
  if(window.simTextMode) {
    // Back to the cards: what was written on the page counts, what was erased too.
    saveNotepadEditorToActiveTab();
    dropSimErasedTraits(getNotebookDataForScope("bible"));
    window.simTextMode = false;
    if(getLifeSim().started) syncSimPagesByHand();
  } else window.simTextMode = true;
  renderSimCards(true);
}

// Known traits erased from a Traits line by the player are forgotten.
function dropSimErasedTraits(data) {
  let keep = (entries, line) => {
    if(!line) return entries;
    let {sure} = readSimTraitsLine(splitBibleLine(line).value);
    return entries.filter(x => !["known", "found"].includes(x.state) || sure.includes(x.id));
  };
  let sim = getLifeSim(), isTraits = l => canonicalBibleLabel(splitBibleLine(l).label) === "Traits";
  sim.hero.traits = keep(sim.hero.traits, (getSimTab(data, "<Hero>")?.content || "").split("\n").find(isTraits));
  sim.struggles = sim.struggles.filter(s => sim.hero.traits.some(t => t.id === s.from));
  let skills = (getSimTab(data, "<Hero>")?.content || "").split("\n").find(l => canonicalBibleLabel(splitBibleLine(l).label) === "Skills");
  if(skills && simSkillsOn()) {
    let kept = readSimSkillsLine(splitBibleLine(skills).value).map(s => normalizeForMatch(s.name));
    forgetSimSkills(sim, sim.skills.filter(s => !kept.includes(normalizeForMatch(s.name))).map(s => s.id));
  }
  let marks = (getSimTab(data, "<Hero>")?.content || "").split("\n").find(l => canonicalBibleLabel(splitBibleLine(l).label) === "Marks");
  if(marks) {
    let kept = readSimMarksLine(splitBibleLine(marks).value).map(m => findSimMark(sim, m.name, m.zone)?.id);
    forgetSimMarks(sim, sim.marks.filter(m => !kept.includes(m.id)).map(m => m.id));
  }
  let lines = (getSimTab(data, "<Cast>")?.content || "").split("\n");
  for(let b of getSimCastBlocks(lines)) {
    let npc = sim.npcs[simNpcKey(b.name)];
    if(npc) npc.traits = keep(npc.traits, lines.slice(b.from, b.to).find(isTraits));
  }
}

function pickSimStart(list, index, id) {
  changeSimByHand(sim => {
    let picks = [...(sim[list] || [])];
    if(id) picks[index] = id; else picks.splice(index, 1);
    sim[list] = [...new Set(picks.filter(Boolean))];
  });
}

function setSimPool(id, on) {
  let all = getSimTraits().filter(t => t.family !== "drive").map(t => t.id), sim = getLifeSim();
  let pool = new Set(sim.pool || all);
  if(id === "all") pool = new Set(on ? all : []);
  else if(on) pool.add(id); else pool.delete(id);
  sim.pool = pool.size === all.length ? null : [...pool];
  requestSaveCurrentStory({debounceMs: 400});
  refreshSimTraits();
}

function chooseSimStance(id, stance) {
  let old = getLifeSim().hero.traits.find(t => t.id === id)?.stance;
  changeSimByHand(sim => simSetStance(sim, id, old === stance ? "" : stance));
}

function setSimHeroGender(g) { changeSimByHand(sim => { sim.hero.gender = simOneOf(g, ["f", "m", "x"], ""); }); }

// Another known aspiration. If it was the hidden one, another is drawn in secret: nothing is given away.
function changeSimAim(from, to) {
  changeSimByHand(sim => {
    let i = sim.aims.findIndex(a => a.id === from && a.state === "known"), old = sim.aims[i];
    if(!old || !simAimInfo(to) || sim.aims.some(a => a.id === to && a.state !== "hidden")) return;
    sim.aims[i] = {id: to, state: "known", progress: 0, clues: [], goal: null, done: false};
    let secret = sim.aims.find(a => a.state === "hidden" && a.id === to);
    if(secret) Object.assign(secret, {id: simPick(SIM_AIMS.filter(x => x.id !== from && !sim.aims.some(a => a.id === x.id))).id, progress: 0, clues: [], goal: null, done: false});
  });
}

// ── Needs form ──
// "new" = the need being written. Nothing is filled in for the player.
function getSimNeedDraft(id) { return id === "new" ? window.simNeedDraft || (window.simNeedDraft = {}) : getLifeSim().needs.find(n => n.id === id); }

function openSimNeed(id) { let ui = getSimUi(); ui.need = ui.need === id ? "" : id; renderSimCards(true); }

function setSimNeed(id, field, value) {
  if(id === "new") {
    getSimNeedDraft(id)[field] = value;
    if(field !== "name" && field !== "act") renderSimCards(true);
    return;
  }
  changeSimByHand((sim, values) => {
    let i = sim.needs.findIndex(n => n.id === id), need = sim.needs[i];
    if(!need) return;
    if(field === "level") { values[id] = simNum(value, 0, 100, values[id] ?? 100); need.start = values[id]; return; }
    let next = normalizeSimNeed({...need, ...readSimNeedForm({[field]: value}, need)});
    if(value === "" && !["act", "zero"].includes(field)) return;
    if(!next.name || sim.needs.some(n => n !== need && normalizeForMatch(n.name) === normalizeForMatch(next.name))) return;
    sim.needs[i] = next;
  });
}

function getSimHours(h) { return h >= 48 && h % 24 === 0 ? {n: h / 24, unit: "d"} : {n: h, unit: "h"}; }

// Form fields (hoursN + hoursUnit...) -> need fields
function readSimNeedForm(form, need) {
  let out = {...form};
  for(let k of ["hours", "full"]) {
    let now = need && need[k] !== undefined ? getSimHours(need[k]) : {n: "", unit: "h"};
    if(form[k + "N"] === undefined && form[k + "Unit"] === undefined) continue;
    let n = form[k + "N"] ?? now.n, unit = form[k + "Unit"] ?? now.unit;
    if(n !== "") out[k] = Number(n) * (unit === "d" ? 24 : 1);
  }
  return out;
}

// What the player wrote so far, completed with the usual values.
function readSimNewNeed() { let d = {...SIM_NEED_DEFAULTS, ...getSimNeedDraft("new")}; return normalizeSimNeed({...d, ...readSimNeedForm(d, d)}); }

function createSimNeed() {
  let need = readSimNewNeed(), sim = getLifeSim();
  if(!need.name || findSimNeed(sim, need.name)) return showStoryDriveNotice(simT("Ce nom est vide ou déjà pris.", "This name is empty or already used."));
  window.simNeedDraft = null;
  getSimUi().need = "";
  changeSimByHand(s => s.needs.push(need));
}

function deleteSimNeed(id) {
  changeSimByHand(sim => { sim.needs = sim.needs.filter(n => n.id !== id); sim.bonds = sim.bonds.filter(b => b.need !== id); });
}

function copySimNeeds(storyId) {
  let from = getSimNeedsLibrary()[storyId];
  if(!from) return;
  changeSimByHand(sim => { for(let n of from.needs.map(n => normalizeSimNeed({...n, id: ""}))) if(n.name && !findSimNeed(sim, n.name) && sim.needs.length < 12) sim.needs.push(n); });
}

// how: "" none | "known" | "maybe" (the app decides in secret)
function setSimBond(needId, kind, how) {
  changeSimByHand(sim => {
    sim.bonds = sim.bonds.filter(b => b.need !== needId);
    if(!simBondInfo(kind) || !how) return;
    if(sim.bonds.filter(b => !b.maybe).length >= 2 && how === "known") return showStoryDriveNotice(simT("Deux rapports particuliers au plus.", "Two special relations at most."));
    let maybe = how === "maybe";
    sim.bonds.push({need: needId, kind, state: maybe ? "hidden" : "known", clues: [], maybe, active: !maybe || (sim.started && sim.bonds.filter(b => b.active).length < 2 && simRandom() < 0.5)});
  });
}

function addSimProject() {
  let d = window.simProjectDraft || {}, name = simText(d.name, 60), sessions = Number(d.sessions);
  if(!name || !(sessions > 0)) return showStoryDriveNotice(simT("Il manque : nom et nombre de séances.", "Missing: name and number of sessions."));
  if(getLifeSim().projects.filter(p => p.done < p.sessions).length >= 6) return showStoryDriveNotice(simT("Six projets au plus.", "Six projects at most."));
  window.simProjectDraft = null;
  changeSimByHand(sim => sim.projects.push({id: "p" + Math.floor(Math.random() * 1e9).toString(36), name, sessions: Math.round(simNum(sessions, 1, 1000, 20)), done: 0, last: 0, aim: simAimInfo(d.aim) ? d.aim : ""}));
}
function deleteSimProject(id) { changeSimByHand(sim => { sim.projects = sim.projects.filter(p => p.id !== id); }); }

function openSimSetup() {
  openBiblePanel();
  setActiveNotepadTabByName("<Hero>");
  window.simTextMode = false;
  renderSimCards(true);
}

function beginSimStory() {
  closeNotepadPanel();
  continueStory({storyBegin: true});
}

// ── Pieces of HTML ──
function simOptions(list, selected, empty) {
  return (empty !== undefined ? `<option value="">${escapeHtml(empty)}</option>` : "") + list.map(([v, l]) => `<option value="${v}"${String(v) === String(selected ?? "") ? " selected" : ""}>${escapeHtml(l)}</option>`).join("");
}
function simTraitChoices(filter) {
  return Object.keys(getSimFamilies()).flatMap(f => getSimTraits().filter(t => t.family === f && filter(t))).map(t => [t.id, simTraitName(t.id, getLifeSim().hero.gender)]);
}

// A gauge with its level in words, what it is, and what moves it.
function renderSimGauge(label, value, word, note, crit = 26, low = 48) {
  return `<div class="simGauge"><div><span>${label}</span>${renderSimBar(value, crit, low)}<b>${word}</b></div><div class="simNote">${note}</div></div>`;
}
function renderSimBar(value, crit, low) {
  return `<span class="simBar ${value < crit ? "isCritical" : value < low ? "isLow" : ""}"><span style="width:${Math.max(3, Math.round(value))}%"></span></span>`;
}

function renderSimNeedBar(need, value) {
  let v = value ?? need.start, state = v <= need.crit ? "isCritical" : v < need.low ? "isLow" : "";
  return `<span class="simBar ${state}" role="img" aria-label="${Math.round(v)} %"><span style="width:${Math.round(v)}%"></span></span>`;
}

function sortSimTraits(list) { let rank = {known: 0, found: 0, suspected: 1, hidden: 2}; return [...list].sort((a, b) => rank[a.state] - rank[b.state]); }

// A trait, aspiration or special relation as a small button, with its detail below when open.
function renderSimChips(list, prefix) {
  let open = getSimUi().item;
  let chips = list.map((x, i) => {
    let key = prefix + i, seen = x.state === "known" || x.state === "found", label = seen ? x.name : x.state === "suspected" ? x.name + " ?" : window.simRevealed ? x.name : "?";
    return `<button class="simChip ${{suspected: "isSuspected", hidden: "isHiddenTrait"}[x.state] || ""}${open === key ? " isOpen" : ""}" aria-expanded="${open === key}" title="${escapeHtml(label === "?" ? simT("Encore inconnu", "Still unknown") : x.def)}" onclick="openSimItem('${key}')">${escapeHtml(label)}${x.mark ? " " + x.mark : ""}</button>`;
  }).join("");
  let i = list.findIndex((x, k) => prefix + k === open), x = list[i], detail = "";
  if(x) {
    let visible = x.state !== "hidden" || window.simRevealed;
    let quotes = visible ? x.clues.map(c => `<blockquote>« ${escapeHtml(c.q)} »</blockquote>`).join("") : "";
    detail = `<div class="simDetail">${visible ? `<b>${escapeHtml(x.name)}</b> — ${escapeHtml(x.def)}${x.state === "suspected" ? `<div class="simNote">${simT("Ce n'est qu'une impression. Indices :", "Only an impression. Clues:")}</div>` : ""}${quotes}` : simT("Encore inconnu. Les actes, les malaises et les remarques des autres finiront par le trahir.", "Still unknown. Acts, unease and other people's remarks will end up betraying it.")}${x.extra || ""}</div>`;
  }
  return `<div class="simChips">${chips}</div>${detail}`;
}

function describeSimTrait(x, hero, gender) {
  gender = hero ? hero.hero.gender : gender;
  let fight = hero && ["known", "found"].includes(x.state) && hero.struggles.find(s => s.from === x.id);
  let extra = "", moods = hero && x.state !== "hidden" && describeSimTraitMood(x.id);
  if(moods) extra = `<div class="simLine"><span>${simT("Moral", "Mood")}</span> ${escapeHtml(moods)}</div>`;
  if(hero && ["known", "found"].includes(x.state)) {
    extra += `<div class="simButtons"><button class="btn${x.stance === "accept" ? " isOn" : ""}" onclick="chooseSimStance('${x.id}','accept')">${simT("L'assumer", "Accept it")}</button><button class="btn${x.stance === "fight" ? " isOn" : ""}" onclick="chooseSimStance('${x.id}','fight')">${simT("Lutter contre", "Fight it")}</button></div>
      <div class="simNote">${fight ? `${simT("Combat en cours", "Under way")} (${fight.stage + 1}/${SIM_FADES.length - 1}) : ${simT(...SIM_FADES[fight.stage])}` : simT("Assumer en réduit le poids. Lutter, par ses actes et avec des rechutes, finit par le faire disparaître.", "Accepting lightens it. Fighting it, through acts and with relapses, ends up removing it.")}</div>`;
  }
  return {...x, name: simTraitName(x.id, gender), def: simTraitDef(x.id), extra, mark: x.stance === "accept" ? "✓" : fight ? "⚔" : ""};
}

// A trait in the player's own words, with what it contradicts. The key holds only letters, digits and spaces.
function describeSimOwnTrait(word, sim) {
  let key = normalizeForMatch(word), own = findSimOwnTrait(sim, word), against = own?.against || [];
  let extra = !key ? "" : `<div class="simNote">${own ? simT("Contredit (touche pour enlever) :", "Contradicts (tap to remove):") + (against.length ? "" : simT(" rien", " nothing")) : simT("Ce qu'il contredit sera trouvé à la prochaine lecture, ou choisis-le ici.", "What it contradicts will be found at the next reading, or choose it here.")}</div>
    <div class="simButtons">${against.map(id => `<button class="btn" onclick="setSimOpposite('${key}','${id}',false)">${escapeHtml(simTraitName(id))} ✕</button>`).join("")}<select aria-label="${simT("Ajouter un trait contraire", "Add an opposite trait")}" onchange="setSimOpposite('${key}',this.value,true)">${simOptions(simTraitChoices(t => !against.includes(t.id)), "", simT("+ trait contraire…", "+ opposite trait…"))}</select></div>`;
  return {name: word, state: "known", clues: [], def: simT("trait écrit avec tes mots", "trait in your own words"), extra, mark: ""};
}
function setSimOpposite(key, id, on) {
  if(!simTrait(id)) return;
  if(isBibleBusy()) { alert(uiT("bible.busy")); renderSimCards(true); return; }
  changeSimByHand(sim => {
    let own = sim.own.find(o => o.key === key);
    if(!own) sim.own.push(own = {key, against: [], hand: true});
    own.hand = true;
    own.against = on ? [...new Set([...own.against, id])] : own.against.filter(x => x !== id);
  });
}

// Remaining lines of a page: the card shows the bible, it does not replace it.
function renderSimLines(lines, skip) {
  let out = [];
  for(let l of lines) {
    if(!l.trim()) continue;
    let {label, value} = splitBibleLine(l);
    if(skip.includes(canonicalBibleLabel(label))) continue;
    if(label && (window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value))) continue;
    out.push(label ? `<div class="simLine"><span>${escapeHtml(label)}</span> ${escapeHtml(value)}</div>` : `<div class="simLine isItem">${escapeHtml(value)}</div>`);
  }
  return out.join("");
}

// What a new need starts from; everything can be changed.
const SIM_NEED_DEFAULTS = {hours: 16, refill: "dose", dose: 50, full: 8, asleep: "slow", bad: 5, worse: 12};
const SIM_NEED_SPEEDS = [[6, "6 heures", "6 hours"], [16, "16 heures", "16 hours"], [72, "3 jours", "3 days"], [168, "1 semaine", "1 week"]];
// Buttons to pick one value. onPick: code with $ for the value.
function renderSimPicks(list, selected, onPick) {
  return `<span class="simPicks">${list.map(([v, label]) => `<button type="button" class="btn${String(v) === String(selected) ? " isOn" : ""}" aria-pressed="${String(v) === String(selected)}" onclick="${onPick.replace("$", `'${v}'`)}">${escapeHtml(label)}</button>`).join("")}</span>`;
}
function describeSimNeedFill(n) {
  return n.refill === "sleep" ? simT(`Plein après ${describeSimHours(n.full)} de sommeil.`, `Full after ${describeSimHours(n.full)} of sleep.`)
    : n.refill === "hours" ? simT(`Plein après ${describeSimHours(n.full)} d'activité.`, `Full after ${describeSimHours(n.full)} of activity.`) : simT(`Chaque fois rend ${n.dose} %.`, `Each time gives ${n.dose}%.`);
}

function renderSimNeedForm(id) {
  let isNew = id === "new", saved = getSimNeedDraft(id), sim = getLifeSim();
  if(!saved) return "";
  let n = isNew ? {...readSimNewNeed(), name: saved.name} : saved, ui = getSimUi();
  let set = field => `onchange="setSimNeed('${id}','${field}',this.value)"`, pick = (k, list) => renderSimPicks(list, n[k], `setSimNeed('${id}','${k}',$)`);
  let row = (label, html) => `<label class="simField"><span>${label}</span><span>${html}</span></label>`, block = (label, html) => `<div class="simBlockField"><span>${label}</span>${html}</div>`;
  let time = k => { let h = getSimHours(n[k]); return `<input class="simNumber" type="number" min="0.25" step="any" value="${h.n}" ${set(k + "N")}><select ${set(k + "Unit")}>${simOptions([["h", simT("heures", "hours")], ["d", simT("jours", "days")]], h.unit)}</select>`; };
  let malus = (k, list) => pick(k, [...new Set([...list, n[k]])].sort((a, b) => a - b).map(v => [v, formatSimSigned(-v)]));
  let other = !SIM_NEED_SPEEDS.some(x => x[0] === n.hours) || ui.needHours === id;
  let bond = !isNew && sim.bonds.find(b => b.need === id), how = bond ? (bond.maybe ? "maybe" : "known") : "";
  let toLow = describeSimHours(n.hours * (100 - SIM_NEED_LOW) / 100), toCrit = describeSimHours(n.hours * (SIM_NEED_LOW - SIM_NEED_CRIT) / 100);
  let html = [
    row(simT("Nom", "Name"), `<input class="simText" type="text" maxlength="30" value="${escapeHtml(n.name ?? "")}" placeholder="${simT("ex. Énergie, Nicotine", "e.g. Energy, Nicotine")}" ${set("name")}>`),
    block(simT("Se vide en", "Empties in"), renderSimPicks([...SIM_NEED_SPEEDS.map(x => [x[0], simT(x[1], x[2])]), ["other", simT("Autre…", "Other…")]], other ? "other" : n.hours, `pickSimNeedSpeed('${id}',$)`) + (other ? `<div class="simField"><span></span><span>${time("hours")}</span></div>` : "")),
    block(simT("Se remplit par", "Refilled by"), pick("refill", [["dose", simT("Un acte", "One act")], ["hours", simT("Une activité", "An activity")], ["sleep", simT("Le sommeil", "Sleep")]])),
    n.refill !== "sleep" ? row(n.refill === "dose" ? simT("Quel acte", "Which act") : simT("Quelle activité", "Which activity"), `<input class="simText" type="text" maxlength="60" value="${escapeHtml(n.act ?? "")}" placeholder="${simT("ex. manger, fumer une cigarette", "e.g. eating, smoking a cigarette")}" ${set("act")}>`) : "",
    block(simT("Quand il est bas, moral", "When low, mood"), malus("bad", SIM_BADS)),
    block(simT("Quand il est très bas, moral", "When very low, mood"), malus("worse", SIM_WORSES)),
    `<div class="simDetail"><b>${simT("Ce que ça donne", "What it gives")}</b><div>${simT(`Plein, il devient bas après ${toLow} : moral ${formatSimSigned(-n.bad)}.`, `Once full, it gets low after ${toLow}: mood ${formatSimSigned(-n.bad)}.`)}</div><div>${simT(`Encore ${toCrit} sans rien faire : moral ${formatSimSigned(-n.worse)}.`, `Another ${toCrit} without doing anything: mood ${formatSimSigned(-n.worse)}.`)}</div><div>${describeSimNeedFill(n)}</div></div>`,
    `<details${ui.needMore ? " open" : ""} ontoggle="getSimUi().needMore=this.open"><summary>${simT("Réglages fins (facultatif)", "Fine settings (optional)")}</summary>`,
    n.refill === "dose" ? row(simT("Chaque fois rend", "Each time gives"), `<input class="simNumber" type="number" min="1" max="100" value="${n.dose}" ${set("dose")}> %`) : row(simT("Plein en", "Full in"), time("full")),
    n.refill !== "sleep" ? row(simT("Pendant le sommeil", "During sleep"), `<select ${set("asleep")}>${simOptions([["same", simT("se vide pareil", "empties the same")], ["slow", simT("se vide deux fois moins vite", "empties half as fast")], ["stop", simT("ne se vide pas", "does not empty")]], n.asleep)}</select>`) : "",
    row(simT("À zéro", "At zero"), `<input class="simText" type="text" maxlength="160" value="${escapeHtml(n.zero ?? "")}" placeholder="${simT("ce que le corps impose", "what the body imposes")}" ${set("zero")}>`),
    isNew ? "" : row(simT("Aussi pour les personnages", "Also for the cast"), `<input type="checkbox"${n.npc ? " checked" : ""} onchange="followSimNpcNeed('${id}',this.checked)">`)
      + row(simT("Rapport particulier", "Special relation"), `<select onchange="setSimBond('${id}',this.value,'${how || "known"}')">${simOptions(SIM_BONDS.map(b => [b.id, `${simT(b.fr, b.en)} : ${simT(b.defFr, b.defEn)}`]), bond?.kind, simT("aucun", "none"))}</select>`)
      + (bond ? row(simT("Il est", "It is"), `<select onchange="setSimBond('${id}','${bond.kind}',this.value)">${simOptions([["known", simT("connu", "known")], ["maybe", simT("peut-être là, en secret (l'application tire au sort)", "maybe there, in secret (the app draws)")]], how)}</select>`) : ""),
    "</details>",
    isNew ? `<div class="simButtons"><button class="btn" onclick="createSimNeed()">${simT("Créer ce besoin", "Create this need")}</button><button class="btn" onclick="window.simNeedDraft=null;openSimNeed('new')">${simT("Annuler", "Cancel")}</button></div>`
      : row(simT("Niveau actuel", "Current level"), `<input class="simNumber" type="number" min="0" max="100" value="${Math.round(getSimHeroValues(getSimTab(getNotebookDataForScope("bible"), "<Hero>")?.content)[id] ?? n.start)}" ${set("level")}> %`) + `<div class="simButtons"><button class="btn-danger" onclick="deleteSimNeed('${id}')">${simT("Supprimer", "Delete")}</button></div>`,
  ];
  return `<div class="simForm">${html.join("")}</div>`;
}
const SIM_BADS = [3, 5, 8], SIM_WORSES = [8, 12, 20];
function pickSimNeedSpeed(id, value) {
  getSimUi().needHours = value === "other" ? id : "";
  if(value === "other") { renderSimCards(true); return; }
  if(id === "new") { let d = getSimNeedDraft("new"); delete d.hoursN; delete d.hoursUnit; }
  setSimNeed(id, "hours", value);
}

// "Low in 7 h", "Very low in 3 h: −12".
function describeSimNeed(n, v) {
  let rate = 100 / n.hours, change = d => simT("moral ", "mood ") + formatSimChange(-d);
  if(v <= 0) return escapeHtml(n.zero || simT("À zéro : le corps décide.", "At zero: the body decides."));
  if(v <= n.crit) return simT(`Très bas : ${change(n.worse)}. À zéro dans ${describeSimHours(v / rate)}.`, `Very low: ${change(n.worse)}. At zero in ${describeSimHours(v / rate)}.`);
  if(v < n.low) return simT(`Bas : ${change(n.bad)}. Très bas dans ${describeSimHours((v - n.crit) / rate)} : ${change(n.worse)}.`, `Low: ${change(n.bad)}. Very low in ${describeSimHours((v - n.crit) / rate)}: ${change(n.worse)}.`);
  return simT(`Bas dans ${describeSimHours((v - n.low) / rate)}.`, `Low in ${describeSimHours((v - n.low) / rate)}.`);
}

// ── Hero ──
function renderSimSetup(sim) {
  let pick = (list, count, choices, label, def) => `<b>${label}</b>${Array.from({length: count}, (_, i) => `<select class="simWide" aria-label="${label} ${i + 1}" onchange="pickSimStart('${list}',${i},this.value)">${simOptions(list === "heroPick" ? choices.filter(([id]) => !sim[list].some((x, k) => k !== i && (x === id || simTraitsClash(x, id)))) : choices, sim[list][i], simT("🎲 au hasard", "🎲 random"))}</select>${sim[list][i] ? `<div class="simNote">${escapeHtml(def(sim[list][i]))}</div>` : ""}`).join("")}`;
  let fresh = !(storySoFarEl.value || "").trim();
  return `<section><h4>${simT("Préparer mon héros (facultatif)", "Prepare my hero (optional)")}</h4>
    <div class="simNote">${simT("L'histoire s'écrit sur la page principale ; ici, tu peux préciser qui est ton héros. Tout ce que tu laisses est tiré au sort, ou déduit de ta présentation. Deux traits et une aspiration de plus resteront cachés, à découvrir en jouant. Les besoins se règlent plus bas et la silhouette sur la page Corps, quand tu veux.", "The story is written on the main page; here you may specify who your hero is. Whatever you leave is drawn at random, or taken from your overview. Two more traits and one aspiration stay hidden, to be discovered by playing. Needs are set below and build on the Body page, at any time.")}</div>
    ${fresh ? `<div class="simButtons"><button class="btn" onclick="beginSimStory()">${simT("▶ Commencer l'histoire", "▶ Begin the story")}</button></div>` : ""}
    ${pick("heroPick", 3, simTraitChoices(t => t.family !== "drive" && t.family !== "flaw"), simT("Traits connus (compatibles entre eux)", "Known traits (compatible with each other)"), simTraitDef)}
    ${pick("aimsPick", 1, SIM_AIMS.map(a => [a.id, simT(a.fr, a.en)]), simT("Aspiration", "Aspiration"), id => simT(simAimInfo(id).defFr, simAimInfo(id).defEn))}
    <details${getSimUi().setup ? " open" : ""} ontoggle="getSimUi().setup=this.open"><summary>${simT("🎲 Traits cachés acceptés", "🎲 Accepted hidden traits")} (${sim.pool ? sim.pool.length : getSimTraits().filter(t => t.family !== "drive").length})</summary>
      ${sim.pool && sim.pool.length < SIM_MIN_POOL ? `<div class="simNote isWarning">${simT(`Coche au moins ${SIM_MIN_POOL} traits, sinon tous sont possibles.`, `Tick at least ${SIM_MIN_POOL} traits, else all are possible.`)}</div>` : ""}
      <div class="simButtons"><button class="btn" onclick="setSimPool('all',true)">${simT("Tous", "All")}</button><button class="btn" onclick="setSimPool('all',false)">${simT("Aucun", "None")}</button></div>
      ${getSimHeroFamilies().filter(f => getSimTraits().some(t => t.family === f)).map(f => `<b>${escapeHtml(simT(...getSimFamilies()[f]))}</b><div class="simPool">${getSimTraits().filter(t => t.family === f).map(t => `<label title="${escapeHtml(simT(t.defFr, t.defEn))}"><input type="checkbox"${!sim.pool || sim.pool.includes(t.id) ? " checked" : ""} onchange="setSimPool('${t.id}',this.checked)"> ${escapeHtml(simTraitName(t.id, sim.hero.gender))}</label>`).join("")}</div>`).join("")}
    </details></section>`;
}

// Name, age, place and status, shown on top of both pages of the hero. A page written without the usual
// labels still gives what it says. rest = the lines not used here.
function getSimIdentity(content) {
  let out = {name: "", look: [], where: "", status: "", rest: []}, lines = (content || "").split("\n").filter(l => l.trim());
  lines.forEach((line, i) => {
    let {label, value} = splitBibleLine(line.replace(/\*\*/g, "")), known = canonicalBibleLabel(label), empty = !value || window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value);
    let set = (key, v) => { if(!empty && !out[key]) out[key] = v; };
    if(known === "Name") set("name", value);
    else if(["Age / look", "Look"].includes(known) || normalizeForMatch(label) === "age") { if(!empty) out.look.push(value); }
    else if(known === "Where") set("where", value);
    else if(known === "Status") set("status", value);
    else if(!label && i === 0 && value.length <= 60) set("name", value);
    else out.rest.push(line);
  });
  return out;
}
function renderSimIdentity(id) {
  let line = (label, value) => value ? `<div class="simLine"><span>${label}</span> ${escapeHtml(value)}</div>` : "";
  if(!id.name && !id.look.length && !id.where && !id.status) return "";
  return `<h3>${escapeHtml(id.name || simT("Nom encore inconnu", "Name still unknown"))}</h3>${id.look.length ? `<div class="simNote">${escapeHtml(id.look.join(" ; "))}</div>` : ""}${line(simT("Lieu", "Where"), id.where)}${line(simT("Statut", "Status"), id.status)}`;
}

// ── Aspirations ──
function setSimGoal(id, field, value) {
  changeSimByHand(sim => {
    let a = sim.aims.find(x => x.id === id);
    if(!a || a.done) return;
    let next = normalizeSimGoal({...(a.goal || {}), [field]: field === "money" ? Number(value) || 0 : value});
    a.goal = next && {...next, ok: field === "ok" ? true : next.ok || field === "text"};
    if(next) checkSimMoneyAims(sim, getSimMoney(getNotebookDataForScope("bible")));
  });
}
function endSimAim(id) { changeSimByHand(sim => { finishSimAim(sim, id); }); }
function renderSimAims(sim, money) {
  let ui = getSimUi(), html = sim.aims.map((a, i) => {
    let seen = a.state === "known" || a.state === "found", guess = a.state === "suspected", key = "a" + i, open = ui.item === key;
    if(!seen && !guess && !window.simRevealed) return `<div class="simMoodLine isBase"><span>?<small>${simT("à découvrir en jouant", "to be discovered by playing")}</small></span></div>`;
    let g = a.goal, sum = money && g?.money ? simT(` · tu as ${formatSimAmount(money.amount)} ${money.unit}`, ` · you have ${formatSimAmount(money.amount)} ${money.unit}`) : "";
    let state = a.done ? simT("accompli : bonus acquis pour toujours", "accomplished: bonus kept for ever") : guess ? simT("ce n'est qu'une impression", "only an impression") : !g ? simT("critère proposé au prochain passage, ou écris-le", "criterion proposed at the next passage, or write it") : !g.ok ? simT("critère proposé, à valider", "criterion proposed, to accept") : escapeHtml(g.text) + escapeHtml(sum);
    let detail = "", field = (label, input) => `<label class="simField"><span>${label}</span><span>${input}</span></label>`;
    if(open || (seen && g && !g.ok && !a.done)) detail = `<div class="simDetail">${escapeHtml(simT(simAimInfo(a.id).defFr, simAimInfo(a.id).defEn))}${a.clues.map(c => `<blockquote>« ${escapeHtml(c.q)} »</blockquote>`).join("")}
      ${seen && !a.done ? `${field(simT("Accompli quand", "Accomplished when"), `<input class="simText" type="text" maxlength="100" value="${escapeHtml(g?.text || "")}" placeholder="${simT("ex. plus de 50 000 €", "e.g. more than $50,000")}" onchange="setSimGoal('${a.id}','text',this.value)">`)}
      ${g ? field(simT("Somme à avoir (0 = autre critère)", "Sum to own (0 = other criterion)"), `<input class="simNumber" type="number" min="0" value="${g.money}" onchange="setSimGoal('${a.id}','money',this.value)">`) : ""}
      <div class="simButtons">${g && !g.ok ? `<button class="btn" onclick="setSimGoal('${a.id}','ok',true)">${simT("Accepter ce critère", "Accept this criterion")}</button>` : ""}${g?.ok ? `<button class="btn" onclick="endSimAim('${a.id}')">${simT("C'est accompli", "It is accomplished")}</button>` : ""}${a.state === "known" ? `<select aria-label="${simT("Changer d'aspiration", "Change aspiration")}" onchange="changeSimAim('${a.id}',this.value)">${simOptions(SIM_AIMS.filter(x => !sim.aims.some(y => y.id === x.id && y.state !== "hidden")).map(x => [x.id, simT(x.fr, x.en) + " : " + simT(x.defFr, x.defEn)]), "", simT("Changer (repart de zéro)…", "Change (starts from zero)…"))}</select>` : ""}</div>` : ""}</div>`;
    return `<button class="simMoodLine" aria-expanded="${open}" onclick="openSimItem('${key}')"><span>${escapeHtml(simAimName(a.id))}${guess ? " ?" : ""}<small>${state}</small>${seen && !a.done ? renderSimBar(getSimAimProgress(a, money), 0, 0) : ""}</span><b class="${a.done ? "isUp" : "isDim"}">${formatSimChange(SIM_AIM_BONUS)}${a.done ? " ✓" : ""}</b></button>${detail}`;
  }).join("");
  return `<section><h4>${simT("Aspirations", "Aspirations")}</h4><div class="simNote">${simT("Un but de vie avec un critère clair. Une fois rempli, le bonus est définitif.", "A goal in life with a clear criterion. Once met, the bonus is permanent.")}</div>${html}</section>`;
}
function formatSimAmount(n) { return Math.round(n).toLocaleString(getUiLanguage() === "fr" ? "fr-FR" : "en-US"); }

function renderSimHeroCard(content) {
  let sim = getLifeSim(), data = getNotebookDataForScope("bible"), now = getSimNow(data), id = getSimIdentity(content), html = [renderSimIdentity(id)];
  if(!sim.started) html.push(renderSimSetup(sim), renderSimNeeds(sim, getSimHeroValues(content)));
  else {
    let r = updateSimMood(sim, data), feels = lifeLineValue(content, "Now");
    html.push(`<section><h4>${simT("Moral", "Mood")} <span class="simTag">${escapeHtml(formatSimMood(sim.mood))}</span></h4>${renderSimBar(sim.mood, 20, 40)}
      ${feels && !window.BibleLang.isNone(feels) && !window.BibleLang.isUnknown(feels) ? `<div class="simLine"><span>${simT("Humeur", "Feeling")}</span> ${escapeHtml(feels)}</div>` : ""}
      ${renderSimMoodLines(r, true)}${r.lines.length ? `<div class="simNote">${simT("Touche une ligne pour corriger sa valeur ou sa durée.", "Tap a line to correct its value or length.")}</div>` : ""}${describeSimMargin(sim)}${renderSimMoodHelp()}${renderSimRules(sim)}</section>`, renderSimNeeds(sim, getSimHeroValues(content)), renderSimAims(sim, getSimMoney(data)));
    let own = readSimTraitsLine(lifeLineValue(content, "Traits")).own;
    html.push(`<section><h4>${simT("Traits", "Traits")} <button class="simEye${window.simRevealed ? " isOn" : ""}" aria-pressed="${!!window.simRevealed}" title="${simT("Tout révéler (gâche la découverte)", "Reveal all (spoils the discovery)")}" onclick="toggleSimReveal()">👁</button><select class="simSmall" aria-label="${simT("Accord des mots", "Gender")}" onchange="setSimHeroGender(this.value)">${simOptions([["f", simT("au féminin", "she")], ["m", simT("au masculin", "he")], ["x", simT("neutre", "they")]], sim.hero.gender, simT("accord ?", "gender?"))}</select></h4><div class="simNote">${simT("Touche un trait pour voir ce qu'il change. Les « ? » se découvrent en jouant ; quand l'un d'eux agit, tu lis « Quelque chose te pèse ».", "Tap a trait to see what it changes. Each \"?\" is discovered by playing; when one acts, you read \"Something weighs on you\".")}</div>${own.length ? renderSimChips(own.map(w => describeSimOwnTrait(w, sim)), "o") : ""}${renderSimChips(sortSimTraits(sim.hero.traits).map(t => describeSimTrait(t, sim)), "h")}${renderSimGain(sim)}</section>`);
  }
  html.push(`<div class="simButtons"><button class="btn" onclick="openSimTraits()">${simT("🎭 Catalogue des traits", "🎭 Trait catalogue")}${sim.customTraits.length ? ` (${simT("dont", "incl.")} ${sim.customTraits.length} ${simT("à toi", "of yours")})` : ""}</button></div>`, renderSimSkills(sim, now));
  // Projects
  let d = window.simProjectDraft || (window.simProjectDraft = {});
  html.push(`<section><h4>${simT("Projets longs", "Long projects")}</h4>${sim.projects.filter(p => !p.place).map(p => `<div class="simNeed"><span>${escapeHtml(p.name)}${p.aim ? ` <i>${escapeHtml(simAimName(p.aim))}</i>` : ""}</span><span class="simBar"><span style="width:${Math.round(p.done / p.sessions * 100)}%"></span></span><button class="simEye" title="${simT("Supprimer", "Delete")}" onclick="deleteSimProject('${p.id}')">✕</button></div>`).join("")}
    <details><summary>${simT("+ Nouveau projet", "+ New project")}</summary><div class="simForm"><div class="simNote">${simT("Un diplôme, un roman, une maison… Chaque séance coûte ; seuls les quatre paliers récompensent.", "A degree, a novel, a house… Each session costs; only the four stages reward.")}</div>
      <label class="simField"><span>${simT("Nom", "Name")}</span><span><input class="simText" type="text" maxlength="60" value="${escapeHtml(d.name || "")}" oninput="window.simProjectDraft.name=this.value"></span></label>
      <label class="simField"><span>${simT("Séances", "Sessions")}</span><span><input class="simNumber" type="number" min="1" max="1000" value="${escapeHtml(d.sessions || "")}" oninput="window.simProjectDraft.sessions=this.value"></span></label>
      <label class="simField"><span>${simT("Sert", "Serves")}</span><span><select onchange="window.simProjectDraft.aim=this.value">${simOptions((sim.started ? sim.aims.filter(a => ["known", "found"].includes(a.state)).map(a => simAimInfo(a.id)) : SIM_AIMS).map(a => [a.id, simT(a.fr, a.en)]), d.aim, simT("aucune aspiration", "no aspiration"))}</select></span></label>
      <div class="simButtons"><button class="btn" onclick="addSimProject()">${simT("Ajouter", "Add")}</button></div></div></details></section>`);
  let texts = content.split("\n"), objects = texts.filter((l, i) => l.trim() && getLineTracker("<Hero>", texts, i).tracker?.type === "item"); // on the Body card
  let rest = renderSimLines(id.rest.filter(l => !objects.includes(l)), ["Traits", "Body", "Marks", "Skills", "Needs", "Now"]);
  if(rest) html.push(`<section>${rest}</section>`);
  return html.join("");
}

// Shown on the Mind card, under mood.
function renderSimNeeds(sim, values) {
  let ui = getSimUi();
  let library = Object.entries(getSimNeedsLibrary()).filter(([id]) => id !== String(window.currentStoryId ?? window.storyManager?.currentId));
  return `<section><h4>${simT("Besoins", "Needs")}</h4>${sim.needs.length ? "" : `<div class="simNote">${simT("Aucun. C'est toi qui décides de quoi ce héros a besoin, et à quel rythme.", "None. You decide what this hero needs, and at what pace.")}</div>`}
    ${sim.needs.map(n => {
      let bond = sim.bonds.find(b => b.need === n.id && (["suspected", "found", "known"].includes(b.state) || (window.simRevealed && b.active)));
      return `<button class="simNeed" aria-expanded="${ui.need === n.id}" onclick="openSimNeed('${n.id}')"><span>${escapeHtml(n.name)}${bond ? ` <i>${escapeHtml(simT(simBondInfo(bond.kind).fr, simBondInfo(bond.kind).en))}${bond.state === "suspected" ? " ?" : ""}</i>` : ""}<small>${describeSimNeed(n, values[n.id] ?? n.start)}</small></span>${renderSimNeedBar(n, values[n.id])}<span>${areSimArrowsOn() ? "" : Math.round(values[n.id] ?? n.start) + " %"}</span></button>${ui.need === n.id ? renderSimNeedForm(n.id) : ""}`;
    }).join("")}
    <div class="simButtons">${sim.needs.length < 12 ? `<button class="btn" aria-expanded="${ui.need === "new"}" onclick="openSimNeed('new')">${simT("+ Nouveau besoin", "+ New need")}</button>` : ""}${library.length ? `<select aria-label="${simT("Copier les besoins d'une autre histoire", "Copy the needs of another story")}" onchange="copySimNeeds(this.value)">${simOptions(library.map(([id, l]) => [escapeHtml(id), (l.title || "?") + " : " + l.needs.map(n => n.name).join(", ")]).reverse(), "", simT("Copier d'une autre histoire…", "Copy from another story…"))}</select>` : ""}</div>
    ${ui.need === "new" ? renderSimNeedForm("new") : ""}</section>`;
}

// ── Cast, Life ──
function removeSimPerson(i) {
  if(window.currentlyGenerating || isBibleBusy()) { alert(uiT("bible.busy")); return; }
  syncOpenBiblePage();
  let find = text => getSimCastBlocks((text || "").split("\n"))[i];
  let person = find(getSimTab(getNotebookDataForScope("bible"), "<Cast>")?.content);
  if(!person || !confirm(simT(`Retirer ${person.name} des personnages ? L'IA ne l'ajoutera plus. Tu pourras annuler en bas de cette page.`, `Remove ${person.name} from the cast? The AI will not add them again. You can undo this at the bottom of this page.`))) return;
  let sim = getLifeSim(), key = simNpcKey(person.name);
  changeBiblePagesByHand((title, text) => {
    if(title !== "<Cast>") return text;
    let lines = text.split("\n"), gone = lines.splice(person.from, person.to - person.from);
    sim.removed = [...sim.removed.filter(p => simNpcKey(p.name) !== key), {name: person.name, text: gone.join("\n").trimEnd(), npc: sim.npcs[key] || null}].slice(-40);
    return lines.join("\n").trimEnd();
  });
  delete sim.npcs[key];
  getSimUi().item = "";
  syncSimPagesByHand();
  renderSimCards(true);
}

function restoreSimPerson(i) {
  if(window.currentlyGenerating || isBibleBusy()) { alert(uiT("bible.busy")); return; }
  let sim = getLifeSim(), person = sim.removed[i];
  if(!person) return;
  sim.removed.splice(i, 1);
  if(person.npc) sim.npcs[simNpcKey(person.name)] = person.npc;
  changeBiblePagesByHand((title, text) => title === "<Cast>" ? (text.trim() ? text.trimEnd() + "\n" : "") + person.text : text);
  syncSimPagesByHand();
  renderSimCards(true);
}

function renderSimCastCard(content) {
  let sim = getLifeSim(), lines = content.split("\n"), blocks = getSimCastBlocks(lines), now = getSimNow(getNotebookDataForScope("bible"));
  let back = sim.removed.length ? `<section><details><summary>${simT("Personnages retirés", "Removed people")} (${sim.removed.length})</summary><div class="simNote">${simT("L'IA ne les ajoutera plus à cette page.", "The AI will not add them to this page again.")}</div><div class="simButtons">${sim.removed.map((p, i) => `<button class="btn" onclick="restoreSimPerson(${i})">↩ ${escapeHtml(p.name)}</button>`).join("")}</div></details></section>` : "";
  if(!blocks.length) return `<div class="simNote">${simT("Les personnes qui comptent apparaîtront ici.", "People who matter will appear here.")}</div>` + renderSimCrewChoice(sim) + back;
  return blocks.map((b, i) => {
    let npc = sim.npcs[simNpcKey(b.name)], own = lines.slice(b.from, b.to), traits = own.find(l => canonicalBibleLabel(splitBibleLine(l).label) === "Traits");
    let first = splitBibleLine(own[0]), rest = canonicalBibleLabel(first.label) === "Name" ? own.slice(1) : first.label && first.value ? [first.value, ...own.slice(1)] : first.label ? own.slice(1) : own;
    let free = readSimTraitsLine(traits ? splitBibleLine(traits).value : "").own;
    let shown = npc ? sortSimTraits(npc.traits).filter(t => !t.frontOf || t.state !== "hidden" || window.simRevealed).map(t => { let d = describeSimTrait(t, null, npc.gender); return t.frontOf && (window.simRevealed || npc.traits.some(x => x.id === t.frontOf && x.state === "found")) ? {...d, mark: "🎭"} : d; }) : [];
    return `<section><h4>${escapeHtml(b.name)}${npc ? ` <span class="simTag">${getSimTrustWord(npc.trust)}</span>` : ""}${i === 0 ? ` <button class="simEye${window.simRevealed ? " isOn" : ""}" aria-pressed="${!!window.simRevealed}" title="${simT("Tout révéler (gâche la découverte)", "Reveal all (spoils the discovery)")}" onclick="toggleSimReveal()">👁</button>` : ""} <button class="simEye" title="${simT("Retirer ce personnage", "Remove this person")}" aria-label="${escapeHtml(simT("Retirer ", "Remove ") + b.name)}" onclick="removeSimPerson(${i})">🗑</button></h4>
      ${renderSimLines(rest, ["Traits"])}${npc && npc.trust >= 45 ? `<div class="simLine"><span>${simT("Goût vestimentaire", "Taste in clothes")}</span> ${simT(simNpcTaste(npc.name)[1], simNpcTaste(npc.name)[2])}</div>` : ""}${free.length ? renderSimChips(free.map(w => describeSimOwnTrait(w, sim)), "p" + i + "_") : ""}${renderSimChips(shown, "n" + i + "_")}${npc ? renderSimWill(npc, now) + renderSimCrew(sim, npc, i, now) : ""}</section>`;
  }).join("") + renderSimCrewChoice(sim) + back;
}

function renderSimLifeCard(content) {
  let sim = getLifeSim(), clock = parseLifeClock(content), html = [];
  if(!clock) return `<div class="simNote">${simT("L'horloge se crée toute seule après le premier texte.", "The clock is created by itself after the first text.")}</div>` + renderSimLines(content.split("\n"), []);
  html.push(`<h3>${escapeHtml(window.BibleLang.formatDate(clock.date, getUiLanguage() === "fr"))}</h3>`);
  let weather = lifeKnownValue(content, "Weather");
  if(weather) html.push(`<div class="simNote">${lifeWeatherEmoji(weather)} ${escapeHtml(weather)}</div>`);
  if(sim.started) {
    let money = getSimMoney(getNotebookDataForScope("bible")), line = getSimMoneyLine(sim, money);
    if(money) html.push(`<section><h4>${simT("Argent et moral", "Money and mood")}</h4><label class="simField"><span>${simT("Un mois de vie coûte environ", "A month of living costs about")}</span><span><input class="simNumber" type="number" min="0" value="${sim.living || ""}" placeholder="?" onchange="setSimLiving(this.value)"> ${escapeHtml(money.unit)}</span></label>
      <div class="simNote">${line ? `${escapeHtml(line.w)} : ${simT("moral", "mood")} ${formatSimChange(sim.fixes[line.key] ?? line.d)} (${escapeHtml(line.when)})` : sim.living ? simT("Aucun effet sur le moral en ce moment.", "No effect on mood right now.") : simT("Estimé au prochain passage. Sert à savoir si tu es à l'aise ou à court.", "Estimated at the next passage. It tells whether you are comfortable or short.")}</div></section>`);
  }
  let list = label => lifeKnownValue(content, label).split(";").map(s => s.trim()).filter(s => s && !window.BibleLang.isNone(s));
  let today = list("Today"), duties = list("Duties"), minutes = clock.date.getHours() * 60 + clock.date.getMinutes();
  if(today.length || isBibleTracked("<Life>", "Today")) html.push(`<section><h4>${simT("Aujourd'hui", "Today")}</h4>${today.length ? "" : `<div class="simNote">${simT("Rien de prévu.", "Nothing planned.")}</div>`}${today.map(s => { let m = s.match(/(\d{1,2}):(\d{2})/); return `<div class="simLine isItem${m && m[1] * 60 + +m[2] < minutes ? " isPast" : ""}">${escapeHtml(s)}</div>`; }).join("")}</section>`);
  if(duties.length) html.push(`<section><h4>${simT("Tâches", "Duties")}</h4>${duties.map(s => `<div class="simLine isItem${/\((?:en retard|overdue)\)/i.test(s) ? " isLate" : ""}">${escapeHtml(s)}</div>`).join("")}</section>`);
  let rest = renderSimLines(content.split("\n"), ["Clock", "Weather", "Today", "Duties"]);
  if(rest) html.push(`<section>${rest}</section>`);
  return html.join("");
}

function setSimLiving(value) { changeSimByHand(sim => { sim.living = simNum(value === "" ? NaN : value, 0, 1e9, 0); }); }

// force: also when the player is typing in the card.
function renderSimCards(force) {
  if(typeof simCardsEl === "undefined") return;
  let title = getActiveBibleTitle(), here = simOn() && [...SIM_PAGES, "<World>"].includes(title) && !window.currentBibleGeneration;
  let cards = here && !window.simTextMode;
  simCardsEl.hidden = !cards;
  notepadEditorCtn.style.display = cards ? "none" : "flex";
  simTextBtn.hidden = !here;
  simTextBtn.textContent = window.simTextMode ? simT("🪪 Voir la fiche", "🪪 Show the card") : simT("✏️ Modifier le texte", "✏️ Edit the text");
  if(!cards) return;
  if(typeof bibleChangedNoticeEl !== "undefined") bibleChangedNoticeEl.hidden = true; // it speaks of highlighted text
  let typing = document.activeElement;
  if(!force && typing && simCardsEl.contains(typing) && ["INPUT", "SELECT", "TEXTAREA"].includes(typing.tagName)) return;
  let content = getSimTab(getNotebookDataForScope("bible"), title)?.content || "";
  let same = window.simCardsTitle === title, top = simCardsEl.scrollTop;
  window.simCardsTitle = title;
  simCardsEl.innerHTML = title === "<Hero>" ? renderSimHeroCard(content) : title === "<Cast>" ? renderSimCastCard(content) : title === "<Outfit>" ? renderSimOutfitCard(content) : title === "<World>" ? renderSimPlacesCard(content) : renderSimLifeCard(content);
  simCardsEl.scrollTop = same ? top : 0;
}

// ── Bar under the story ──
function renderSimHud() {
  if(typeof simHudEl === "undefined") return;
  let sim = getLifeSim(), data = getNotebookDataForScope("bible");
  if(!simOn() || !sim.started) { simHudEl.hidden = true; return; }
  let values = getSimHeroValues(getSimTab(data, "<Hero>")?.content), open = getSimUi().hud, now = getSimNow(data);
  let r = updateSimMood(sim, data), free = getSimFree(sim, data, now), chip = (id, html) => `<button class="simHudBtn${open === id ? " isOpen" : ""}" aria-expanded="${open === id}" onclick="toggleSimHud('${id}')">${html}</button>`;
  // Only what lacks is shown; the other needs are on the Mind card.
  let lacking = sim.needs.filter(n => (values[n.id] ?? n.start) < n.low);
  let html = chip("mind", `${simT("Moral", "Mood")} ${renderSimBar(sim.mood, 20, 40)} <span><b>${formatSimMood(sim.mood)}</b></span>`)
    + lacking.map(n => chip(n.id, `${escapeHtml(n.name)} ${renderSimNeedBar(n, values[n.id])} <span><b>${areSimArrowsOn() ? (values[n.id] <= n.crit ? simT("très bas", "very low") : simT("bas", "low")) : Math.round(values[n.id] ?? n.start) + " %"}</b></span>`)).join("")
    + (sim.scene ? chip("body", `${escapeHtml(simWord(SIM_POSTURES, sim.scene.posture))}, ${getSimBodyFreeWord(free)}`) : "");
  let need = lacking.find(n => n.id === open), detail = "";
  if(open === "mind") detail = `${renderSimMoodLines(r)}<div class="simMoodLine isTotal"><span>${simT("Moral", "Mood")}</span><b>${formatSimMood(sim.mood)}</b></div>${describeSimMargin(sim)}<div class="simButtons"><button class="btn" onclick="openSimSetup()">${simT("Voir la page Esprit", "See the Mind page")}</button></div>`;
  if(sim.scene && open === "body") {
    let on = listSimCarried(sim, data, x => escapeHtml(x));
    detail = `<div class="simNote">${getSimWhyFree(free.body.why)}</div>${on ? `<div class="simLine"><span>${simT("Sur toi :", "On you:")}</span> ${on}</div>` : ""}`;
  }
  if(need) {
    detail = `<div class="simNote">${describeSimNeed(need, values[need.id] ?? need.start)}</div><div class="simNote">${simT("Pour le remplir : ", "To refill it: ")}${escapeHtml((need.refill === "sleep" ? simT("dormir", "sleeping") : need.act || need.name).toLowerCase())}.</div>`;
  }
  simHudEl.innerHTML = `<div class="simHudRow">${html}</div>${detail ? `<div class="simHudDetail">${detail}</div>` : ""}`;
  simHudEl.hidden = false;
}

// ── Story settings, start screen ──
function setSimLevel(level) { getLifeSim().level = simOneOf(level, Object.keys(SIM_LEVELS), "normal"); requestSaveCurrentStory({debounceMs: 400}); }

function renderSimSettings() {
  if(typeof simSettingsEl === "undefined") return;
  let sim = getLifeSim();
  simSetupBtn.hidden = !simOn() || sim.started;
  simSetupBtn.textContent = simT("🎭 Préparer mon héros (facultatif)", "🎭 Prepare my hero (optional)");
  simSetupHintEl.hidden = simSetupBtn.hidden;
  simSetupHintEl.textContent = simT("Écris ton idée ci-dessus et commence : le héros et sa vie se créent tout seuls.", "Write your idea above and begin: the hero and their life are created by themselves.");
  if(simSettingsEl.contains(document.activeElement) && document.activeElement.tagName === "SELECT") return;
  simSettingsEl.innerHTML = `<div class="modalSectionTitle">${simT("Simulation de vie", "Life simulation")}</div>
    ${sim.on ? `<div class="modalRow" style="margin-top:0.35rem;"><select aria-label="${simT("Exigence", "Demand")}" onchange="setSimLevel(this.value)">${simOptions([["soft", simT("Douce", "Gentle")], ["normal", simT("Normale", "Normal")], ["hard", simT("Dure", "Harsh")]], sim.level)}</select></div>` : ""}
    <div style="font-size:78%; opacity:0.75; margin-top:0.25rem;">${simT("Exigence du monde pour cette histoire. L'horloge, l'esprit et le corps du héros, les personnages et la vie sont toujours suivis.", "How demanding the world is in this story. The clock, the hero's mind and body, the cast and life are always followed.")}</div>
    <label class="modalRow" style="margin-top:0.5rem;"><span>${simT("Affichage des jauges", "Gauge display")}</span> <select onchange="setSimGaugeMode(this.value)">${simOptions([["numbers", simT("Chiffres", "Numbers")], ["arrows", simT("Flèches", "Arrows")]], areSimArrowsOn() ? "arrows" : "numbers")}</select></label>`;
}
