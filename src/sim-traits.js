// Simulation: the screen of the trait catalogue. See, search, create (AI or by hand), reword, give, delete.
// Plain script loaded by index.html; its functions are global. Data and changes: src/sim-custom.js.
//
// The catalogue belongs to the story and is saved with it (file and JSON). "Clear all" keeps it; only the
// button of this screen empties it. The reserve (localStorage simTraitLibrary) remembers every trait the
// player created, whatever the story: nothing enters another story unless the player adds it.

const SIM_TRAIT_LIBRARY_MAX = 200;

function openSimTraits() { getSimUi().trait = ""; simTraitsModalEl.hidden = false; renderSimTraitsScreen(true); }
function closeSimTraits() { simTraitsModalEl.hidden = true; }
function refreshSimTraits() { renderSimCards(true); renderSimTraitsScreen(true); }

// ── Reserve ──
function getSimTraitLibrary() {
  try { let l = JSON.parse(localStorage.getItem("simTraitLibrary") || "{}"); return l && typeof l === "object" && !Array.isArray(l) ? l : {}; }
  catch(e) { logIgnoredError(e, "getSimTraitLibrary"); return {}; }
}
function saveSimTraitLibrary(lib) {
  try { localStorage.setItem("simTraitLibrary", JSON.stringify(Object.fromEntries(Object.entries(lib).slice(-SIM_TRAIT_LIBRARY_MAX)))); }
  catch(e) { logIgnoredError(e, "saveSimTraitLibrary"); }
}
// Written with names instead of ids, in the shape of an AI answer: addSimCustomTraits() puts them back.
function rememberSimTraits(sim) {
  if(!sim.customTraits.length) return;
  let lib = getSimTraitLibrary(), word = id => SIM_TRAITS.some(t => t.id === id) ? id : sim.customTraits.find(t => t.id === id)?.m || "";
  for(let t of sim.customTraits) {
    let family = sim.customFamilies.find(f => f.id === t.family), key = normalizeForMatch(t.m);
    delete lib[key];
    lib[key] = {m: t.m, f: t.f, def: t.def, category: family ? family.name : t.family, about: family?.about || "", all: !!family?.all, opposite: word(t.opposite), against: t.against.map(word).filter(Boolean), bent: t.bent, open: t.open, feel: t.feel};
  }
  saveSimTraitLibrary(lib);
}
function forgetSimTrait(name) { let lib = getSimTraitLibrary(); delete lib[normalizeForMatch(name)]; saveSimTraitLibrary(lib); }
// Those this story does not have: [[key, trait]]
function getSimTraitReserve() { return Object.entries(getSimTraitLibrary()).filter(([, t]) => t && typeof t === "object" && cleanSimTraitName(t.m) && !simTraitByName(t.m)); }
function takeSimTraits(rank) {
  let all = getSimTraitReserve(), sim = getLifeSim(), some = (rank === "all" ? all : all.slice(rank, rank + 1)).map(x => x[1]);
  let done = addSimCustomTraits(sim, {categories: some.filter((t, i) => some.findIndex(x => x.category === t.category) === i).map(t => ({name: t.category, about: t.about, all: t.all})), traits: some});
  if(done.traits.length < some.length) showStoryDriveNotice(simT(`${done.traits.length} trait(s) ajouté(s) sur ${some.length} : ${SIM_CUSTOM_MAX} au plus par histoire.`, `${done.traits.length} trait(s) added out of ${some.length}: ${SIM_CUSTOM_MAX} at most per story.`));
  saveSimTraits(sim);
}
function dropSimTraitFromReserve(rank) {
  let hit = getSimTraitReserve()[rank];
  if(!hit || !confirm(simT(`Supprimer définitivement « ${hit[1].m} » ?`, `Delete "${hit[1].m}" for good?`))) return;
  forgetSimTrait(hit[1].m);
  renderSimTraitsScreen(true);
}

// ── By hand ──
function addSimTraitByHand() {
  let d = window.simTraitDraft || {}, sim = getLifeSim(), fresh = d.family === "new";
  if(!cleanSimTraitName(d.m) || !simText(d.def, 160) || (fresh && !cleanSimTraitName(d.category))) return showStoryDriveNotice(simT("Il manque : nom, comportement ou catégorie.", "Missing: name, behaviour or category."));
  let category = fresh ? d.category : d.family || "temper";
  let done = addSimCustomTraits(sim, {categories: fresh ? [{name: d.category, about: d.about}] : [], traits: [{m: d.m, f: d.f, def: d.def, category}]});
  if(!done.traits.length) return showStoryDriveNotice(simT("Ce trait existe déjà, ou la liste est pleine.", "This trait already exists, or the list is full."));
  window.simTraitDraft = {family: d.family === "new" ? sim.customTraits.at(-1).family : d.family};
  getSimUi().traitsSay = simT("Trait ajouté : ", "Trait added: ") + done.traits[0] + ".";
  saveSimTraits(sim);
}

// ── Screen ──
// Only hides rows: the text being typed is never lost.
function filterSimTraits() {
  let wanted = normalizeForMatch(window.simTraitSearch);
  for(let family of simTraitsBodyEl.querySelectorAll(".traitFamily")) {
    let rows = [...family.querySelectorAll(".traitRow")];
    for(let row of rows) row.hidden = !!wanted && !row.dataset.words.includes(wanted);
    family.hidden = !!wanted && rows.every(r => r.hidden);
    if(wanted && !family.hidden) family.open = true;
  }
}

// force: after a change of the player. Else (a reading has ended...) what is being typed is left alone.
function renderSimTraitsScreen(force) {
  if(typeof simTraitsModalEl === "undefined" || simTraitsModalEl.hidden) return;
  if(!force && simTraitsBodyEl.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  let sim = getLifeSim(), ui = getSimUi(), busy = ui.traitsBusy ? " disabled" : "", d = window.simTraitDraft || (window.simTraitDraft = {family: "temper"}), fr = getUiLanguage() === "fr";
  let families = Object.entries(getSimFamilies()).map(([id, name]) => ({id, name: simT(...name), own: sim.customFamilies.find(f => f.id === id), traits: getSimTraits().filter(t => t.family === id)}));
  let row = (label, html) => `<label class="simField"><span>${label}</span><span>${html}</span></label>`, choices = families.map(f => [f.id, f.name]);
  let field = (key, max, hint = "") => `<input class="simText" type="text" maxlength="${max}" placeholder="${escapeHtml(hint)}" value="${escapeHtml(d[key] || "")}" oninput="window.simTraitDraft.${key}=this.value">`;
  let reserve = getSimTraitReserve(), opened = (ui.traitFamilies ||= {}), note = t => `<div class="simNote">${t}</div>`;
  let details = (key, title, html, open) => `<details class="trackerRow"${opened[key] ?? open ? " open" : ""} ontoggle="getSimUi().traitFamilies['${key}']=this.open"><summary><b>${title}</b></summary>${html}</details>`;
  let top = simTraitsBodyEl.parentElement?.scrollTop || 0;
  simTraitsBodyEl.innerHTML = `
    ${note(simT("Ce catalogue est enregistré avec l'histoire, dans la sauvegarde et le fichier JSON. « Tout effacer » ne le touche pas.", "This catalogue is saved with the story, in the save and the JSON file. \"Clear all\" does not touch it."))}
    ${details("ai", simT("✨ Créer avec l'IA", "✨ Create with the AI"), `${note(simT("Décris un ou plusieurs traits, ou toute une catégorie.", "Describe one or more traits, or a whole category."))}
      <textarea rows="3" maxlength="1500" style="width:100%;" placeholder="${escapeHtml(simT("ex. 8 caractéristiques de boxeurs ; un trait « superstitieux » et son contraire", "e.g. 8 characteristics of boxers; a \"superstitious\" trait and its opposite"))}" oninput="window.simTraitRequest=this.value"${busy}>${escapeHtml(window.simTraitRequest || "")}</textarea>
      <div class="simButtons"><button class="btn" onclick="createSimTraits()"${busy}>${busy ? simT("Création…", "Creating…") : simT("Créer", "Create")}</button></div>`, true)}
    ${details("hand", simT("✍️ Ajouter à la main", "✍️ Add by hand"), `${row(simT("Nom", "Name"), field("m", 40, simT("Superstitieux", "Superstitious")))}${fr ? row("Au féminin", field("f", 40, "Superstitieuse")) : ""}
      ${row(simT("Comportement", "Behaviour"), field("def", 160, simT("respecte ses rituels avant chaque décision", "follows rituals before every decision")))}
      ${row(simT("Catégorie", "Category"), `<select onchange="window.simTraitDraft.family=this.value;renderSimTraitsScreen(true)">${simOptions([...choices, ["new", simT("+ nouvelle catégorie", "+ new category")]], d.family)}</select>`)}
      ${d.family === "new" ? row(simT("Son nom", "Its name"), field("category", 40, simT("Boxeurs", "Boxers"))) + row(simT("Qui elle concerne", "Whom it concerns"), field("about", 120, simT("les boxeurs", "boxers"))) : ""}
      <div class="simButtons"><button class="btn" onclick="addSimTraitByHand()">${simT("Ajouter", "Add")}</button></div>`)}
    ${ui.traitsSay ? `<div class="simNote" role="status">${escapeHtml(ui.traitsSay)}</div>` : ""}
    <input class="simText" type="search" style="width:100%;margin:0.6rem 0 0.2rem;box-sizing:border-box;" aria-label="${simT("Chercher un trait", "Search a trait")}" placeholder="${simT("🔍 Chercher parmi", "🔍 Search among")} ${getSimTraits().length} ${simT("traits", "traits")}" value="${escapeHtml(window.simTraitSearch || "")}" oninput="window.simTraitSearch=this.value;filterSimTraits()">
    ${note(simT("Case cochée : ce trait peut être tiré au sort pour le héros.", "Ticked box: this trait may be drawn at random for the hero."))}
    ${families.map(f => `<details class="trackerRow traitFamily"${opened[f.id] ?? !!f.own ? " open" : ""} ontoggle="if(!window.simTraitSearch) getSimUi().traitFamilies['${f.id}']=this.open"><summary><b>${escapeHtml(f.name)}</b> <span class="simNote">${f.traits.length}${f.own ? simT(" · à toi", " · yours") : ""}</span></summary>
      ${f.own ? renderSimTraitFamily(f, sim) : ""}${f.traits.map(t => renderSimTraitRow(t, sim, ui, choices)).join("")}</details>`).join("")}
    ${reserve.length ? details("reserve", simT(`📦 Ma réserve (${reserve.length})`, `📦 My reserve (${reserve.length})`), `${note(simT("Tes traits créés ailleurs, ou retirés d'ici. Gardés dans ce navigateur, ils ne servent que si tu les ajoutes à cette histoire.", "Traits you created elsewhere, or removed from here. Kept in this browser, they are only used if you add them to this story."))}
      <div class="simButtons"><button class="btn" onclick="takeSimTraits('all')">${simT("Tout ajouter", "Add all")}</button></div>
      ${reserve.map(([, t], i) => `<div class="simNeed simMark"><span><b>${escapeHtml(t.m)}</b><span class="simNote" style="display:block">${escapeHtml(SIM_FAMILIES[t.category] ? simT(...SIM_FAMILIES[t.category]) : t.category)} · ${escapeHtml(t.def)}</span></span><span><button class="btn" onclick="takeSimTraits(${i})">${simT("Ajouter", "Add")}</button><button class="simEye" title="${simT("Supprimer définitivement", "Delete for good")}" aria-label="${simT("Supprimer définitivement", "Delete for good")}" onclick="dropSimTraitFromReserve(${i})">🗑</button></span></div>`).join("")}`) : ""}
    ${sim.customTraits.length || sim.traitEdits.length ? `<div class="simButtons" style="margin-top:0.8rem;"><button class="btn-danger" onclick="clearSimCustom()">${simT("Revenir au catalogue d'origine", "Back to the original catalogue")}</button></div>` : ""}`;
  filterSimTraits();
  if(simTraitsBodyEl.parentElement) simTraitsBodyEl.parentElement.scrollTop = top;
}

function renderSimTraitFamily(f, sim) {
  let set = (key, max, value, label) => `<label class="simField"><span>${label}</span><span><input class="simText" type="text" maxlength="${max}" value="${escapeHtml(value)}" onchange="setSimCustomFamily('${f.id}','${key}',this.value)"></span></label>`;
  return `<div class="simForm">${set("name", 40, f.own.name, simT("Nom", "Name"))}${set("about", 120, f.own.about, simT("Qui elle concerne", "Whom it concerns"))}
    <label class="simNote"><input type="checkbox"${f.own.all ? " checked" : ""} onchange="setSimCustomFamily('${f.id}','all',this.checked)"> ${simT("Donner un trait de cette catégorie à chaque nouveau personnage", "Give a trait of this category to every new character")}</label>
    <div class="simNote">${simT("Décoché : seulement à ceux que l'IA juge concernés.", "Unticked: only to those the AI finds concerned.")}</div>
    <div class="simButtons">${sim.started ? `<button class="btn" onclick="drawSimHeroTrait('${f.id}')">${simT("🎲 Un trait caché pour le héros", "🎲 A hidden trait for the hero")}</button>` : ""}<button class="btn-danger" onclick="deleteSimCustom('${f.id}')">${simT("Supprimer la catégorie", "Delete the category")}</button></div></div>`;
}

function renderSimTraitRow(t, sim, ui, choices) {
  let open = ui.trait === t.id, edited = sim.traitEdits.some(e => e.id === t.id), fr = getUiLanguage() === "fr", drawn = !sim.pool || sim.pool.includes(t.id);
  let set = (key, max, value, label) => `<label class="simField"><span>${label}</span><span><input class="simText" type="text" maxlength="${max}" value="${escapeHtml(value)}" onchange="setSimTraitWords('${t.id}','${key}',this.value)"></span></label>`;
  let people = Object.entries(sim.npcs).filter(([, n]) => !n.away && !n.passer), against = open ? simClashesOf(t.id).map(x => simTraitName(x)) : [];
  return `<details class="trackerRow traitRow"${open ? " open" : ""} data-words="${escapeHtml(normalizeForMatch([...t.names, simT(t.defFr, t.defEn)].join(" ")))}"><summary onclick="event.preventDefault();openSimTraitRow('${t.id}')">
      ${t.family === "drive" ? "" : `<input type="checkbox" aria-label="${escapeHtml(simT("Peut être tiré : ", "May be drawn: ") + simTraitName(t.id))}"${drawn ? " checked" : ""} onclick="event.stopPropagation()" onchange="setSimPool('${t.id}',this.checked)">`}<b>${escapeHtml(simTraitName(t.id))}</b>${t.custom || edited ? `<span class="simTag">${t.custom ? simT("à toi", "yours") : simT("modifié", "changed")}</span>` : ""}<span class="simNote" style="flex-basis:100%">${escapeHtml(simT(t.defFr, t.defEn))}</span></summary>
    ${open ? `${set("m", 40, simT(t.frM, t.en), simT("Nom", "Name"))}${fr ? set("f", 40, t.frF, "Au féminin") : ""}<label class="simNote">${simT("Comportement", "Behaviour")}<textarea rows="2" maxlength="160" style="width:100%;" onchange="setSimTraitWords('${t.id}','def',this.value)">${escapeHtml(simT(t.defFr, t.defEn))}</textarea></label>
      ${t.custom ? `<label class="simField"><span>${simT("Catégorie", "Category")}</span><span><select onchange="setSimTraitWords('${t.id}','family',this.value)">${simOptions(choices, t.family)}</select></span></label>` : ""}
      ${against.length ? `<div class="simNote">${simT("Incompatible avec : ", "Incompatible with: ")}${escapeHtml(against.join(", "))}</div>` : ""}
      <div class="simButtons"><select aria-label="${simT("Donner ce trait", "Give this trait")}" onchange="giveSimTrait('${t.id}',this.value)">${simOptions([["hero", simT("au héros", "to the hero")], ...people.map(([k, n]) => [escapeHtml(k), n.name])], "", simT("Donner à…", "Give to…"))}</select>
      ${t.custom ? `<button class="btn-danger" onclick="deleteSimCustom('${t.id}')">${simT("Retirer", "Remove")}</button>` : edited ? `<button class="btn" onclick="resetSimTraitWords('${t.id}')">${simT("Texte d'origine", "Original text")}</button>` : ""}</div>` : ""}</details>`;
}
function openSimTraitRow(id) { let ui = getSimUi(); ui.trait = ui.trait === id ? "" : id; renderSimTraitsScreen(true); }
