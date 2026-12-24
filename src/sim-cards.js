// Simulation on screen: bar under the story, Mind (Hero page) / Cast / Life cards, needs form.
// Plain script loaded by index.html; its functions are global. Rules: src/sim.js.
//
// The cards sit in the bible panel, in place of the page text; "Edit the text" shows it again.
// No numbers for feelings: words and arrows. window.simUi = what is open {hud, item, need}.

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
    sim.aims[i] = {id: to, state: "known", real: old.doubt ? true : old.real, progress: 0, clues: []};
    let secret = sim.aims.find(a => a.state === "hidden" && a.id === to);
    if(secret) Object.assign(secret, {id: simPick(SIM_AIMS.filter(x => x.id !== from && !sim.aims.some(a => a.id === x.id))).id, progress: 0, clues: []});
  });
}

// ── Needs form ──
// "new" = the need being written. Nothing is filled in for the player.
function getSimNeedDraft(id) { return id === "new" ? window.simNeedDraft || (window.simNeedDraft = {}) : getLifeSim().needs.find(n => n.id === id); }

function openSimNeed(id) { let ui = getSimUi(); ui.need = ui.need === id ? "" : id; renderSimCards(true); }

function setSimNeed(id, field, value) {
  if(id === "new") {
    getSimNeedDraft(id)[field] = value;
    if(field === "refill") renderSimCards(true);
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

function createSimNeed() {
  let d = readSimNeedForm(getSimNeedDraft("new")), sim = getLifeSim(), missing = [];
  let filled = v => v !== undefined && v !== "" && !Number.isNaN(v);
  let ask = (k, label) => { if(!filled(d[k])) missing.push(label); };
  ask("name", simT("nom", "name"));
  ask("hours", simT("se vide en", "empties in"));
  ask("refill", simT("se remplit par", "refilled by"));
  if(d.refill === "dose") ask("dose", simT("un acte rend", "one act gives"));
  if(d.refill === "hours" || d.refill === "sleep") ask("full", simT("plein en", "full in"));
  if(d.refill && d.refill !== "sleep") ask("asleep", simT("pendant le sommeil", "during sleep"));
  ask("low", simT("gênant sous", "uncomfortable below"));
  ask("crit", simT("grave sous", "serious below"));
  for(let k of ["mood", "will", "dice"]) ask(k, {mood: simT("moral", "mood"), will: simT("volonté", "willpower"), dice: simT("dés", "dice")}[k]);
  if(missing.length) return showStoryDriveNotice(simT("Il manque : ", "Missing: ") + missing.join(", "));
  let need = normalizeSimNeed(d);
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

function renderSimCauses(sim, now) {
  let list = getSimTopCauses(sim, now);
  if(!list.length) return `<div class="simNote">${simT("Rien ne pèse ni ne porte particulièrement en ce moment.", "Nothing weighs or lifts in particular right now.")}</div>`;
  let row = (label, causes) => causes.length ? `<div class="simLine"><span>${label}</span> ${causes.map(c => escapeHtml(c.w)).join(", ")}</div>` : "";
  return row(simT("Ce qui pèse :", "What weighs:"), list.filter(c => c.d < 0)) + row(simT("Ce qui te porte :", "What lifts you:"), list.filter(c => c.d > 0));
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
  let extra = "";
  if(hero && ["known", "found"].includes(x.state)) {
    extra = `<div class="simButtons"><button class="btn${x.stance === "accept" ? " isOn" : ""}" onclick="chooseSimStance('${x.id}','accept')">${simT("L'assumer", "Accept it")}</button><button class="btn${x.stance === "fight" ? " isOn" : ""}" onclick="chooseSimStance('${x.id}','fight')">${simT("Lutter contre", "Fight it")}</button></div>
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

function renderSimNeedForm(id) {
  let isNew = id === "new", n = isNew ? getSimNeedDraft(id) : getSimNeedDraft(id), sim = getLifeSim();
  if(!n) return "";
  let set = field => `onchange="setSimNeed('${id}','${field}',this.value)"`;
  let hours = k => isNew ? {n: n[k + "N"] ?? "", unit: n[k + "Unit"] || "h"} : getSimHours(n[k]);
  let row = (label, html) => `<label class="simField"><span>${label}</span><span>${html}</span></label>`;
  let time = k => { let h = hours(k); return `<input class="simNumber" type="number" min="0.25" step="any" value="${h.n}" ${set(k + "N")}><select ${set(k + "Unit")}>${simOptions([["h", simT("heures", "hours")], ["d", simT("jours", "days")]], h.unit)}</select>`; };
  let percent = k => `<input class="simNumber" type="number" min="0" max="100" value="${n[k] ?? ""}" ${set(k)}> %`;
  let empty = isNew ? simT("— choisir —", "— choose —") : undefined;
  let force = [[0, simT("aucun", "none")], [1, simT("léger", "slight")], [2, simT("moyen", "medium")], [3, simT("fort", "strong")]];
  let choice = (k, list) => `<select ${set(k)}>${simOptions(list, n[k], empty)}</select>`;
  let bond = !isNew && sim.bonds.find(b => b.need === id), how = bond ? (bond.maybe ? "maybe" : "known") : "";
  let html = [
    row(simT("Nom", "Name"), `<input class="simText" type="text" maxlength="30" value="${escapeHtml(n.name ?? "")}" ${set("name")}>`),
    row(simT("Se vide en", "Empties in"), time("hours")),
    row(simT("Se remplit par", "Refilled by"), choice("refill", [["dose", simT("un acte", "one act")], ["hours", simT("une activité qui dure", "a lasting activity")], ["sleep", simT("le sommeil", "sleep")]])),
    n.refill === "dose" ? row(simT("Un acte normal rend", "One normal act gives"), percent("dose")) : n.refill ? row(simT("Plein en", "Full in"), time("full")) : "",
    n.refill !== "sleep" ? row(simT("Quel acte", "Which act"), `<input class="simText" type="text" maxlength="60" value="${escapeHtml(n.act ?? "")}" placeholder="${simT("ex. boire du sang", "e.g. drinking blood")}" ${set("act")}>`) + row(simT("Pendant le sommeil", "During sleep"), choice("asleep", [["same", simT("se vide pareil", "empties the same")], ["slow", simT("se vide deux fois moins vite", "empties half as fast")], ["stop", simT("ne se vide pas", "does not empty")]])) : "",
    row(simT("Gênant sous", "Uncomfortable below"), percent("low")),
    row(simT("Grave sous", "Serious below"), percent("crit")),
    row(simT("Quand il manque, moral", "When lacking, mood"), choice("mood", force)),
    row(simT("Volonté", "Willpower"), choice("will", force)),
    row(simT("Dés", "Dice"), choice("dice", force)),
    isNew ? "" : row(simT("Aussi pour les personnages", "Also for the cast"), `<input type="checkbox"${n.npc ? " checked" : ""} onchange="followSimNpcNeed('${id}',this.checked)">`),
    row(simT("À zéro", "At zero"), `<input class="simText" type="text" maxlength="160" value="${escapeHtml(n.zero ?? "")}" placeholder="${simT("ce que le corps impose (facultatif)", "what the body imposes (optional)")}" ${set("zero")}>`),
    `<details${n.stress > 1 || n.relief || n.cost || how ? " open" : ""}><summary>${simT("Lien avec le moral", "Link with mood")}</summary>`,
    row(simT("Quand le moral est bas", "When mood is low"), `<select ${set("stress")}>${simOptions([[1, simT("se vide normalement", "empties normally")], [1.5, simT("se vide plus vite", "empties faster")], [2, simT("se vide beaucoup plus vite", "empties much faster")]], n.stress ?? 1)}</select>`),
    row(simT("L'acte soulage sur le coup", "The act soothes now"), `<select ${set("relief")}>${simOptions(force, n.relief ?? 0)}</select>`),
    row(simT("Et se paie plus tard", "And is paid later"), `<select ${set("cost")}>${simOptions(force, n.cost ?? 0)}</select>`),
    isNew ? "" : row(simT("Rapport particulier", "Special relation"), `<select onchange="setSimBond('${id}',this.value,'${how || "known"}')">${simOptions(SIM_BONDS.map(b => [b.id, `${simT(b.fr, b.en)} : ${simT(b.defFr, b.defEn)}`]), bond?.kind, simT("aucun", "none"))}</select>`)
      + (bond ? row(simT("Il est", "It is"), `<select onchange="setSimBond('${id}','${bond.kind}',this.value)">${simOptions([["known", simT("connu", "known")], ["maybe", simT("peut-être là, en secret (l'application tire au sort)", "maybe there, in secret (the app draws)")]], how)}</select>`) : ""),
    "</details>",
    isNew ? `<div class="simButtons"><button class="btn" onclick="createSimNeed()">${simT("Créer ce besoin", "Create this need")}</button></div>`
      : row(simT("Niveau actuel", "Current level"), `<input class="simNumber" type="number" min="0" max="100" value="${Math.round(getSimHeroValues(getSimTab(getNotebookDataForScope("bible"), "<Hero>")?.content)[id] ?? n.start)}" ${set("level")}> %`) + `<div class="simButtons"><button class="btn-danger" onclick="deleteSimNeed('${id}')">${simT("Supprimer", "Delete")}</button></div>`,
  ];
  return `<div class="simForm">${html.join("")}</div>`;
}

// ── Hero ──
function renderSimSetup(sim) {
  let pick = (list, count, choices, label, def) => `<b>${label}</b>${Array.from({length: count}, (_, i) => `<select class="simWide" aria-label="${label} ${i + 1}" onchange="pickSimStart('${list}',${i},this.value)">${simOptions(list === "heroPick" ? choices.filter(([id]) => !sim[list].some((x, k) => k !== i && (x === id || simTraitsClash(x, id)))) : choices, sim[list][i], simT("🎲 au hasard", "🎲 random"))}</select>${sim[list][i] ? `<div class="simNote">${escapeHtml(def(sim[list][i]))}</div>` : ""}`).join("")}`;
  let fresh = !(storySoFarEl.value || "").trim();
  return `<section><h4>${simT("Préparer mon héros (facultatif)", "Prepare my hero (optional)")}</h4>
    <div class="simNote">${simT("L'histoire s'écrit sur la page principale ; ici, tu peux préciser qui est ton héros. Tout ce que tu laisses est tiré au sort, ou déduit de ta présentation. Deux traits et une aspiration de plus resteront cachés, à découvrir en jouant. Les besoins et la silhouette se règlent sur la page Corps, quand tu veux.", "The story is written on the main page; here you may specify who your hero is. Whatever you leave is drawn at random, or taken from your overview. Two more traits and one aspiration stay hidden, to be discovered by playing. Needs and build are set on the Body page, at any time.")}</div>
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

function getSimMindWord(sim, free) { return getSimMoodWord(sim.mood) + (sim.scene && free.mind.v < 78 ? ", " + getSimMindFreeWord(free) : ""); }

function renderSimHeroCard(content) {
  let sim = getLifeSim(), data = getNotebookDataForScope("bible"), now = getSimNow(data), id = getSimIdentity(content), html = [renderSimIdentity(id)];
  if(!sim.started) html.push(renderSimSetup(sim));
  else {
    let free = getSimFree(sim, data, now), feels = lifeLineValue(content, "Now");
    html.push(`<section><h4>${simT("État d'esprit", "State of mind")} <span class="simTag">${escapeHtml(getSimMindWord(sim, free))}</span></h4>
      ${feels && !window.BibleLang.isNone(feels) && !window.BibleLang.isUnknown(feels) ? `<div class="simLine"><span>${simT("Humeur", "Feeling")}</span> ${escapeHtml(feels)}</div>` : ""}
      ${renderSimGauge(simT("Moral", "Mood"), sim.mood, getSimMoodWord(sim.mood) + (getSimMoodMove(sim) ? ", " + getSimMoodMove(sim) : ""), getSimMoodOutlook(sim))}${renderSimCauses(sim, now)}
      ${renderSimGauge(simT("Disponible", "Available"), free.mind.v, getSimMindFreeWord(free), getSimWhyFree(free.mind.why), 25, 50)}
      ${renderSimGauge(simT("Volonté", "Willpower"), sim.will, getSimWillWord(sim.will), simT("Ta réserve pour faire ce qui te coûte. Le sommeil la remplit.", "Your reserve for doing what is hard. Sleep refills it."))}</section>`);
    html.push(`<section><h4>${simT("Ta vie", "Your life")}</h4>
      ${renderSimGauge(simT("Équilibre", "Balance"), sim.balance, getSimBalanceWord(sim.balance), simT("Ta vie en général. Bouge sur des semaines : besoins, tâches, dettes, proches. Le moral y revient toujours.", "Your life in general. Moves over weeks: needs, duties, debts, close ones. Mood always returns to it."))}
      ${renderSimGauge(simT("Plénitude", "Fulfilment"), getSimFulfilment(sim), getSimFulfilmentWord(getSimFulfilment(sim)), simT("Ton but à long terme. Bouge sur des mois, quand tu avances vers tes vraies aspirations.", "Your long-term goal. Moves over months, as you advance toward your true aspirations."), 0, 0)}</section>`);
    let own = readSimTraitsLine(lifeLineValue(content, "Traits")).own;
    html.push(`<section><h4>${simT("Traits", "Traits")} <button class="simEye${window.simRevealed ? " isOn" : ""}" aria-pressed="${!!window.simRevealed}" title="${simT("Tout révéler (gâche la découverte)", "Reveal all (spoils the discovery)")}" onclick="toggleSimReveal()">👁</button><select class="simSmall" aria-label="${simT("Accord des mots", "Gender")}" onchange="setSimHeroGender(this.value)">${simOptions([["f", simT("au féminin", "she")], ["m", simT("au masculin", "he")], ["x", simT("neutre", "they")]], sim.hero.gender, simT("accord ?", "gender?"))}</select></h4><div class="simNote">${simT("Touche un trait pour son explication. Les « ? » se découvrent en jouant.", "Tap a trait for its explanation. Each \"?\" is discovered by playing.")}</div>${own.length ? renderSimChips(own.map(w => describeSimOwnTrait(w, sim)), "o") : ""}${renderSimChips(sortSimTraits(sim.hero.traits).map(t => describeSimTrait(t, sim)), "h")}${renderSimGain(sim)}</section>`);
    html.push(`<section><h4>${simT("Aspirations", "Aspirations")}</h4><div class="simNote">${simT("Ce que ton héros veut faire de sa vie. S'en approcher remplit la plénitude. Touche une aspiration connue pour en changer : elle peut se révéler décevante. Celle qui est marquée « ? » reste à découvrir en jouant.", "What your hero wants from life. Getting closer fills fulfilment. Tap a known one to change it: it may prove disappointing. The one marked \"?\" is to be discovered by playing.")}</div>${renderSimChips(sim.aims.map(a => {
      let felt = a.doubt === 2 || (window.simRevealed && !a.real) ? simT("Ce n'est pas ce qui te rend heureux.", "This is not what makes you happy.") : a.doubt ? simT("Tu espérais ressentir davantage.", "You hoped to feel more.") : getSimBand(a.progress, [3, 20, 50, 80], simT("Pas encore commencé.|Les premiers pas.|Cela prend forme.|Tu y es presque.|Accompli.", "Not started.|First steps.|Taking shape.|Almost there.|Accomplished.").split("|"));
      let visible = a.state !== "hidden" || window.simRevealed;
      return {...a, name: simAimName(a.id), def: simT(simAimInfo(a.id).defFr, simAimInfo(a.id).defEn), extra: visible ? `<div class="simNote">${felt}</div>${a.state === "known" ? `<select aria-label="${simT("Changer d'aspiration", "Change aspiration")}" onchange="changeSimAim('${a.id}',this.value)">${simOptions(SIM_AIMS.filter(x => !sim.aims.some(y => y.id === x.id && y.state !== "hidden")).map(x => [x.id, simT(x.fr, x.en) + " : " + simT(x.defFr, x.defEn)]), "", simT("Changer (repart de zéro)…", "Change (starts from zero)…"))}</select>` : ""}` : "", mark: a.doubt === 2 ? "✕" : ""};
    }), "a")}</section>`);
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

// Shown on the Body card.
function renderSimNeeds(sim, values) {
  let ui = getSimUi();
  let library = Object.entries(getSimNeedsLibrary()).filter(([id]) => id !== String(window.currentStoryId ?? window.storyManager?.currentId));
  return `<section><h4>${simT("Besoins", "Needs")}</h4>${sim.needs.length ? "" : `<div class="simNote">${simT("Aucun. C'est toi qui décides de quoi ce héros a besoin, et à quel rythme.", "None. You decide what this hero needs, and at what pace.")}</div>`}
    ${sim.needs.map(n => {
      let bond = sim.bonds.find(b => b.need === n.id && (["suspected", "found", "known"].includes(b.state) || (window.simRevealed && b.active)));
      return `<button class="simNeed" aria-expanded="${ui.need === n.id}" onclick="openSimNeed('${n.id}')"><span>${escapeHtml(n.name)}${bond ? ` <i>${escapeHtml(simT(simBondInfo(bond.kind).fr, simBondInfo(bond.kind).en))}${bond.state === "suspected" ? " ?" : ""}</i>` : ""}</span>${renderSimNeedBar(n, values[n.id])}<span>${Math.round(values[n.id] ?? n.start)} %</span></button>${ui.need === n.id ? renderSimNeedForm(n.id) : ""}`;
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
    let c = getSimContext(getNotebookDataForScope("bible"));
    let why = [c.overdue && simT(`${c.overdue} tâche(s) en retard`, `${c.overdue} overdue duty(ies)`), c.debt && simT("des dettes", "debts"), c.neglected && simT("un suivi négligé", "something neglected"), c.kept && simT("un quotidien bien tenu", "a well-kept daily life")].filter(Boolean);
    html.push(`<section><h4>${getSimBalanceWord(sim.balance)}</h4>${why.length ? `<div class="simNote">${why.join(" · ")}</div>` : ""}</section>`);
  }
  let list = label => lifeKnownValue(content, label).split(";").map(s => s.trim()).filter(s => s && !window.BibleLang.isNone(s));
  let today = list("Today"), duties = list("Duties"), minutes = clock.date.getHours() * 60 + clock.date.getMinutes();
  if(today.length || isBibleTracked("<Life>", "Today")) html.push(`<section><h4>${simT("Aujourd'hui", "Today")}</h4>${today.length ? "" : `<div class="simNote">${simT("Rien de prévu.", "Nothing planned.")}</div>`}${today.map(s => { let m = s.match(/(\d{1,2}):(\d{2})/); return `<div class="simLine isItem${m && m[1] * 60 + +m[2] < minutes ? " isPast" : ""}">${escapeHtml(s)}</div>`; }).join("")}</section>`);
  if(duties.length) html.push(`<section><h4>${simT("Tâches", "Duties")}</h4>${duties.map(s => `<div class="simLine isItem${/\((?:en retard|overdue)\)/i.test(s) ? " isLate" : ""}">${escapeHtml(s)}</div>`).join("")}</section>`);
  let rest = renderSimLines(content.split("\n"), ["Clock", "Weather", "Today", "Duties"]);
  if(rest) html.push(`<section>${rest}</section>`);
  return html.join("");
}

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
  let free = getSimFree(sim, data, now), chip = (id, html) => `<button class="simHudBtn${open === id ? " isOpen" : ""}" aria-expanded="${open === id}" onclick="toggleSimHud('${id}')">${html}</button>`;
  let html = chip("mind", `${simT("Moral", "Mood")} ${renderSimBar(sim.mood, 26, 48)} <span><b>${getSimMoodWord(sim.mood)}</b></span>`)
    + (sim.scene ? chip("free", `${simT("Disponibilité", "Availability")} ${renderSimBar(free.mind.v, 25, 50)} <span><b>${getSimMindFreeWord(free)}</b></span>`) : "")
    + chip("will", `${simT("Volonté", "Willpower")} ${renderSimBar(sim.will, 26, 48)} <span><b>${getSimWillWord(sim.will)}</b></span>`)
    + (sim.scene ? chip("body", `${simT("Corps", "Body")} ${renderSimBar(free.body.v, 25, 50)} <span><b>${escapeHtml(simWord(SIM_POSTURES, sim.scene.posture))}, ${getSimBodyFreeWord(free)}</b></span>`) : "")
    + sim.needs.map(n => chip(n.id, `${escapeHtml(n.name)} ${renderSimNeedBar(n, values[n.id])}`)).join("");
  let need = sim.needs.find(n => n.id === open), detail = "";
  if(open === "mind") detail = `<div class="simNote">${getSimMoodOutlook(sim)}</div>${renderSimCauses(sim, now)}`;
  if(open === "free" && sim.scene) detail = `<div class="simNote">${simT("Ce qui occupe l'esprit : ", "What occupies the mind: ")}${free.mind.why.length ? getSimWhyFree(free.mind.why) : simT("rien.", "nothing.")}</div>`;
  if(open === "will") detail = `<div class="simNote">${simT("Ta réserve pour faire ce qui te coûte. Le sommeil la remplit.", "Your reserve for doing what is hard. Sleep refills it.")}</div>`;
  if(sim.scene && open === "body") {
    let on = listSimCarried(sim, data, x => escapeHtml(x));
    detail = `<div class="simNote">${getSimWhyFree(free.body.why)}</div>${on ? `<div class="simLine"><span>${simT("Sur toi :", "On you:")}</span> ${on}</div>` : ""}`;
  }
  if(need) {
    let v = values[need.id] ?? need.start, h = v / (100 / need.hours), at = Math.max(0, (v - need.low) / (100 / need.hours));
    let say = x => x >= 48 ? Math.round(x / 24) + simT(" jours", " days") : Math.max(1, Math.round(x)) + " h";
    let fill = need.refill === "sleep" ? simT("dormir", "sleeping") : need.act || need.name;
    detail = `<div class="simNote">${v <= 0 ? escapeHtml(need.zero || simT("À zéro : le corps décide.", "At zero: the body decides.")) : v < need.low ? simT(`Il manque. À zéro dans ${say(h)}.`, `It is lacking. At zero in ${say(h)}.`) : simT(`Gênant dans ${say(at)}.`, `Uncomfortable in ${say(at)}.`)} ${simT("Se remplit par : ", "Refilled by: ")}${escapeHtml(fill.toLowerCase())}.</div>`;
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
    <div style="font-size:78%; opacity:0.75; margin-top:0.25rem;">${simT("Exigence du monde pour cette histoire. L'horloge, l'esprit et le corps du héros, les personnages et la vie sont toujours suivis.", "How demanding the world is in this story. The clock, the hero's mind and body, the cast and life are always followed.")}</div>`;
}
