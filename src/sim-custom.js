// Simulation: traits and categories of traits created for one story, by the AI from the player's words.
// Plain script loaded by index.html; its functions are global. The usual list: src/sim-catalog.js.
//
// They are saved with the story (sim.customTraits, sim.customFamilies) and answer everywhere like the
// usual ones: simTrait(id), getSimTraits(). The AI proposes, normalizeSimCustomTrait() bounds the effects.
// A category concerns everyone, or only some people ("about"): the reading then says whom it fits
// (src/sim-crew.js) and the app draws one hidden trait of the category for them.

const SIM_CUSTOM_MAX = 60, SIM_CUSTOM_FAMILY_MAX = 8;
const simCustomCache = new WeakMap(); // saved trait -> trait with the shape of the catalogue

// While a story is being loaded, its own traits count, not those of the story on screen.
function getSimCustomScope() { return window.simCustomScope || window.currentLifeSim || {}; }
function getSimCustomTraits() {
  return (getSimCustomScope().customTraits || []).map(t => {
    if(!simCustomCache.has(t)) {
      let both = simBothGenders(t.m, t.f);
      simCustomCache.set(t, {id: t.id, family: t.family, opposite: t.opposite, against: t.against, custom: true, fr: both, frM: t.m, frF: t.f, en: both, names: [...new Set([both, t.m, t.f])], defFr: t.def, defEn: t.def, bent: t.bent, open: t.open, feel: t.feel});
    }
    return simCustomCache.get(t);
  });
}
function getSimTraits() { let own = getSimCustomTraits(); return own.length ? [...SIM_TRAITS, ...own] : SIM_TRAITS; }
function getSimFamilies() { return {...SIM_FAMILIES, ...Object.fromEntries((getSimCustomScope().customFamilies || []).map(f => [f.id, [f.name, f.name]]))}; }
// Families a hidden trait of the hero may come from.
function getSimHeroFamilies() { return Object.keys(getSimFamilies()).filter(f => f !== "drive"); }

// ── Saved data ──
function cleanSimTraitName(v) { return simText(v, 60).replace(/[;:()?|"“”«»]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40).trim(); }
function normalizeSimCustomTrait(t, families) {
  let m = cleanSimTraitName(t.m || t.f), f = cleanSimTraitName(t.f) || m;
  let weights = (v, keys, min, max, round) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([k, n]) => keys.includes(k) && Number.isFinite(Number(n))).map(([k, n]) => [k, round(simClamp(Number(n), min, max))]));
  let ids = v => [...new Set((Array.isArray(v) ? v : []).map(simId))].filter(Boolean);
  return {
    id: simId(t.id), family: families.includes(t.family) ? t.family : "temper", m, f, def: simText(t.def, 160), opposite: simId(t.opposite), against: ids(t.against).slice(0, 8),
    bent: weights(t.bent, SIM_NATURES.slice(1), -2, 2, Math.round), open: weights(t.open, SIM_ASKS.slice(1), -30, 30, Math.round), feel: weights(t.feel, SIM_FEELINGS.map(x => x.id), 0.3, 2, n => Math.round(n * 10) / 10),
  };
}
function normalizeSimCustom(r) {
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object");
  let families = list(r.customFamilies).map(f => ({id: simId(f.id), name: cleanSimTraitName(f.name), about: simText(f.about, 120), all: !!f.all})).filter((f, i, l) => f.id && f.name && !SIM_FAMILIES[f.id] && l.findIndex(x => x.id === f.id) === i).slice(0, SIM_CUSTOM_FAMILY_MAX);
  let ids = [...Object.keys(SIM_FAMILIES), ...families.map(f => f.id)];
  let traits = list(r.customTraits).map(t => normalizeSimCustomTrait(t, ids)).filter((t, i, l) => t.id && t.m && t.def && !SIM_TRAITS.some(x => x.id === t.id) && l.findIndex(x => x.id === t.id) === i).slice(0, SIM_CUSTOM_MAX);
  let known = id => SIM_TRAITS.some(t => t.id === id) || traits.some(t => t.id === id);
  for(let t of traits) { t.against = t.against.filter(id => known(id) && id !== t.id); if(!known(t.opposite) || t.opposite === t.id) t.opposite = ""; }
  return {customTraits: traits, customFamilies: families};
}
// A trait that no longer exists plays no part anywhere.
function dropSimUnknownTraits(sim) {
  let ok = x => simTrait(x.id) && (!x.frontOf || simTrait(x.frontOf));
  sim.hero.traits = sim.hero.traits.filter(ok);
  for(let n of [...Object.values(sim.npcs), ...sim.removed.map(p => p.npc).filter(Boolean)]) n.traits = n.traits.filter(ok);
  sim.struggles = sim.struggles.filter(s => simTrait(s.from) && simTrait(s.to));
  sim.heroPick = sim.heroPick.filter(simTrait);
  if(sim.pool) sim.pool = sim.pool.filter(simTrait);
  for(let o of sim.own) o.against = o.against.filter(simTrait);
}

// ── Creation ──
function getSimTraitMakerPrompt(request) {
  let families = Object.entries(getSimFamilies()).map(([id, n]) => `${id} = ${simT(...n)}`).join(" ; "), own = getSimCustomTraits().map(t => `${t.id} = ${t.frM}`).join(" ; ");
  let list = SIM_TRAITS.map(t => `${t.id} (${simT(t.frM, t.en)})`).join(", "), overview = simText(window.storyOverviewEl?.value, 1200), hero = simText(getSimTab(getNotebookDataForScope("bible"), "<Hero>")?.content, 600);
  let shape = `{"categories":[{"name":"…","about":"…","all":false}],"traits":[{"m":"…","f":"…","category":"…","def":"…","opposite":"","against":[],"bent":{"conflict":-1},"open":{"favor":-5},"feel":{"fear":0.7}}]}`;
  return simT(`Tu crées des traits de caractère pour les personnages d'une histoire interactive.

DEMANDE DU JOUEUR : """${literal(request)}"""

Suis cette demande : le nombre de traits et de catégories qu'elle donne, ou à défaut ce qu'elle suggère (un seul trait décrit = un seul trait ; un thème large = 6 à 10 traits variés). ${SIM_CUSTOM_MAX} au plus.

HISTOIRE (contexte) : """${literal(overview) || "(non précisée)"}"""
HÉROS (contexte) : """${literal(hero) || "(pas encore écrit)"}"""
CATÉGORIES EXISTANTES : ${families}
TRAITS EXISTANTS, à ne pas recréer : ${list}${own ? ` ; ${own}` : ""}

RÈGLES
- Un trait est une tendance durable qui change les décisions ou les réactions dans beaucoup de scènes ; ni une compétence, ni un métier, ni un physique. Mêle qualités, défauts et traits ambigus, sauf demande contraire.
- "m" et "f" : le nom qui décrit la personne, au masculin et au féminin, 1 à 4 mots, sans ponctuation (« Encaisse sans broncher », « Provocateur » / « Provocatrice »).
- "def" : ce qu'on voit la personne faire, 8 à 18 mots, au présent, sans sujet (« provoque l'adversaire avant le combat, supporte mal qu'on l'ignore »).
- "category" : l'identifiant d'une catégorie existante si le trait est général, sinon le nom exact d'une catégorie de "categories". Ne crée une catégorie que si la demande vise un groupe ou un thème particulier. "about" : qui elle concerne, en peu de mots (« les boxeurs »). "all" : true seulement si elle vaut pour tout le monde.
- "opposite" : le trait exactement contraire (identifiant existant ou "m" d'un trait créé ici), sinon "". "against" : les autres traits incompatibles, 0 à 4.
- "bent" : ce qui coûte (+1, +2) ou vient facilement (-1, -2), parmi ${SIM_NATURES.slice(1).join(", ")} (restraint = se retenir). "open" : si on lui demande quelque chose, plus accessible (+5 à +25) ou moins (-5 à -30), parmi ${SIM_ASKS.slice(1).join(", ")}. "feel" : moments ressentis plus fort (1.2 à 2) ou moins (0.4 à 0.8), parmi ${SIM_FEELINGS.map(f => f.id).join(", ")}. Seulement ce qui découle vraiment du trait, 0 à 3 de chaque.

Réponds UNIQUEMENT par ce JSON (noms de champs et codes en anglais, textes en français) :
${shape}`, `You create character traits for the people of an interactive story.

THE PLAYER ASKS: """${literal(request)}"""

Follow this request: the number of traits and categories it gives, else what it suggests (one trait described = one trait; a broad theme = 6 to 10 varied traits). ${SIM_CUSTOM_MAX} at most.

STORY (context): """${literal(overview) || "(not given)"}"""
HERO (context): """${literal(hero) || "(not written yet)"}"""
EXISTING CATEGORIES: ${families}
EXISTING TRAITS, not to be created again: ${list}${own ? `; ${own}` : ""}

RULES
- A trait is a lasting tendency that changes decisions or reactions in many scenes; not a skill, a job or a physical feature. Mix qualities, flaws and ambiguous traits, unless asked otherwise.
- "m" and "f": the name describing the person, 1 to 4 words, no punctuation ("Takes hits without flinching", "Provocative"). The same in both.
- "def": what one sees the person do, 8 to 18 words, present tense, no subject ("taunts the opponent before a fight, hates being ignored").
- "category": the id of an existing category if the trait is general, else the exact name of one in "categories". Create a category only if the request is about a particular group or theme. "about": whom it concerns, in a few words ("boxers"). "all": true only if it applies to everyone.
- "opposite": the exactly contrary trait (existing id, or "m" of a trait created here), else "". "against": other incompatible traits, 0 to 4.
- "bent": what is hard (+1, +2) or easy (-1, -2), among ${SIM_NATURES.slice(1).join(", ")} (restraint = holding back). "open": when asked for something, more willing (+5 to +25) or less (-5 to -30), among ${SIM_ASKS.slice(1).join(", ")}. "feel": moments felt more (1.2 to 2) or less (0.4 to 0.8), among ${SIM_FEELINGS.map(f => f.id).join(", ")}. Only what truly follows from the trait, 0 to 3 of each.

Answer ONLY with this JSON:
${shape}`);
}

// Adds what the AI proposes. Returns {traits: [names], families: [names]}.
function addSimCustomTraits(sim, answer) {
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object"), done = {traits: [], families: []}, plain = normalizeForMatch;
  let newId = (name, taken) => { let base = "c_" + (plain(name).replace(/[^a-z0-9]+/g, "_").slice(0, 15).replace(/^_+|_+$/g, "") || "trait"), id = base; for(let n = 2; taken(id); n++) id = base + n; return id; };
  let families = [...sim.customFamilies], traits = [...sim.customTraits], fresh = [];
  let findFamily = v => { let w = plain(v); return SIM_FAMILIES[v] ? v : families.find(f => f.id === v || plain(f.name) === w)?.id || Object.keys(SIM_FAMILIES).find(k => SIM_FAMILIES[k].some(n => plain(n) === w)) || ""; };
  for(let c of list(answer?.categories)) {
    let name = cleanSimTraitName(c.name);
    if(!name || findFamily(name) || families.length >= SIM_CUSTOM_FAMILY_MAX || !list(answer?.traits).some(t => plain(t.category) === plain(c.name))) continue;
    families.push({id: newId(name, id => families.some(f => f.id === id)), name, about: simText(c.about, 120), all: c.all === true});
    done.families.push(name);
  }
  for(let t of list(answer?.traits)) {
    let m = cleanSimTraitName(t.m || t.name || t.f), f = cleanSimTraitName(t.f) || m;
    if(!m || !simText(t.def, 160) || traits.length >= SIM_CUSTOM_MAX) continue;
    // Known under this name already, in the usual list or here.
    if([m, f].some(n => simTraitByName(n) || traits.some(x => [x.m, x.f].some(y => plain(y) === plain(n))))) continue;
    let made = {...t, m, f, id: newId(m, id => traits.some(x => x.id === id)), family: findFamily(t.category) || "temper"};
    traits.push(made); fresh.push(made); done.traits.push(m);
  }
  // Contraries are given by id or by name, sometimes of a trait made in the same answer.
  let idOf = v => { let w = plain(v); return !w ? "" : SIM_TRAITS.some(t => t.id === v) ? v : traits.find(x => x.id === v || plain(x.m) === w || plain(x.f) === w)?.id || simTraitByName(v)?.id || ""; };
  for(let t of fresh) { t.opposite = idOf(t.opposite); t.against = (Array.isArray(t.against) ? t.against : []).map(idOf).filter(Boolean); }
  for(let t of fresh) { let o = fresh.find(x => x.id === t.opposite); if(o && !o.opposite) o.opposite = t.id; }
  Object.assign(sim, normalizeSimCustom({customTraits: traits, customFamilies: families}));
  if(sim.pool) sim.pool.push(...fresh.map(t => t.id).filter(id => simTrait(id) && simTrait(id).family !== "drive"));
  return done;
}

async function createSimTraits() {
  let ui = getSimUi(), request = simText(window.simTraitRequest, 1500), sim = getLifeSim(), say = "";
  if(!request || ui.traitsBusy) return;
  ui.traitsBusy = true; ui.maker = true; ui.traitsSay = "";
  renderSimCards(true);
  try {
    for(let n = 0; n < 2; n++) {
      let reply = await askBibleReader(getSimTraitMakerPrompt(request), "traits");
      if(getLifeSim() !== sim) return; // another story was opened meanwhile
      let answer = parseLooseJson(reply.text);
      if(!Array.isArray(answer?.traits)) { if(["user", "silent"].includes(reply.stopped)) break; continue; }
      let done = addSimCustomTraits(sim, answer);
      if(done.traits.length) { window.simTraitRequest = ""; requestSaveCurrentStory({debounceMs: 400}); }
      say = done.traits.length ? simT(`${done.traits.length} trait(s) créé(s) : `, `${done.traits.length} trait(s) created: `) + done.traits.join(", ") + "." : simT("Rien de nouveau : ces traits existent déjà, ou la liste est pleine.", "Nothing new: these traits already exist, or the list is full.");
      break;
    }
  } catch(e) { logIgnoredError(e, "createSimTraits"); }
  finally {
    ui.traitsBusy = false;
    if(getLifeSim() === sim) ui.traitsSay = say || simT("L'IA n'a pas donné de réponse exploitable. Réessaie.", "The AI did not give a usable answer. Try again.");
    renderSimCards(true);
  }
}

// ── Changes by the player ──
function setSimCustomFamily(id, all) { let f = getLifeSim().customFamilies.find(x => x.id === id); if(f) f.all = !!all; requestSaveCurrentStory({debounceMs: 400}); }
function setSimCustomDef(id, def) {
  let sim = getLifeSim();
  if(!simText(def, 160)) return renderSimCards(true);
  sim.customTraits = sim.customTraits.map(t => t.id === id ? {...t, def: simText(def, 160)} : t);
  requestSaveCurrentStory({debounceMs: 400});
  renderSimCards(true);
}
// who: "hero" or the key of a person. The trait is then known, as if it had been written on the page.
function giveSimTrait(id, who) {
  let t = simTrait(id), sim = getLifeSim();
  if(!t || !who) return;
  if(isBibleBusy()) { alert(uiT("bible.busy")); renderSimCards(true); return; }
  if(who === "hero" && !sim.started) {
    let clash = sim.heroPick.some(x => x === id || simTraitsClash(x, id));
    if(clash || sim.heroPick.length >= 3) showStoryDriveNotice(simT("Trois traits connus au plus, compatibles entre eux.", "Three known traits at most, compatible with each other."));
    else pickSimStart("heroPick", sim.heroPick.length, id);
    return renderSimCards(true);
  }
  let npc = who === "hero" ? null : sim.npcs[who], entries = who === "hero" ? sim.hero.traits : npc?.traits;
  if(!entries) return;
  let lost = adoptSimTraits(entries, [id]), gender = npc ? npc.gender : sim.hero.gender;
  // The page is written again without what the new trait replaces: read as it was, it would bring it back.
  if(lost.length) dropSimTraitsFromPages(lost.map(l => l[0]), who);
  syncSimPagesByHand();
  showStoryDriveNotice([`${npc ? npc.name : simT("Héros", "Hero")} : ${simTraitName(id, gender)}.`, ...lost.map(([out]) => simT(`${simTraitName(out, gender)} : retiré, incompatible.`, `${simTraitName(out, gender)}: removed, incompatible.`))].join("\n"));
  renderSimCards(true);
}
// A surprise: one hidden trait of this category for the hero, in the place of another hidden one.
function drawSimHeroTrait(family) {
  let sim = getLifeSim(), have = sim.hero.traits.map(t => t.id), id = simDrawTrait(have, [family]);
  if(isBibleBusy()) return alert(uiT("bible.busy"));
  if(!sim.started || !id) return showStoryDriveNotice(simT("Aucun trait compatible à tirer dans cette catégorie.", "No compatible trait to draw in this category."));
  let out = sim.hero.traits.find(t => t.state === "hidden");
  if(out) sim.hero.traits = sim.hero.traits.filter(t => t !== out);
  sim.hero.traits.push({id, state: "hidden", clues: []});
  syncSimPagesByHand();
  showStoryDriveNotice(simT("Un trait caché a été tiré. À toi de le découvrir.", "A hidden trait was drawn. Yours to discover."));
}
// Takes these traits off the Traits lines. who: "hero", a person key, or nothing for everyone.
function dropSimTraitsFromPages(ids, who) {
  let clean = l => canonicalBibleLabel(splitBibleLine(l).label) !== "Traits" ? l : splitBibleLine(l).head + splitBibleLine(l).value.split(";").map(s => s.trim()).filter(s => s && !ids.includes(simTraitByName(s.replace(SIM_SUSPECTED, ""))?.id)).join(" ; ");
  changeBiblePagesByHand((title, text) => {
    let lines = text.split("\n");
    if(title === "<Hero>" && (!who || who === "hero")) return lines.map(clean).join("\n");
    if(title !== "<Cast>" || who === "hero") return text;
    for(let b of getSimCastBlocks(lines)) if(!who || simNpcKey(b.name) === who) for(let i = b.from; i < b.to; i++) lines[i] = clean(lines[i]);
    return lines.join("\n");
  });
}
function deleteSimCustom(id) {
  if(isBibleBusy()) return alert(uiT("bible.busy"));
  let sim = getLifeSim(), family = sim.customFamilies.find(f => f.id === id), gone = sim.customTraits.filter(t => t.id === id || (family && t.family === id)).map(t => t.id);
  if(family && gone.length && !confirm(simT(`Supprimer la catégorie ${family.name} et ses ${gone.length} trait(s) ?`, `Delete the category ${family.name} and its ${gone.length} trait(s)?`))) return;
  dropSimTraitsFromPages(gone);
  sim.customTraits = sim.customTraits.filter(t => !gone.includes(t.id)).map(t => ({...t, opposite: gone.includes(t.opposite) ? "" : t.opposite, against: t.against.filter(x => !gone.includes(x))}));
  sim.customFamilies = sim.customFamilies.filter(f => f !== family);
  dropSimUnknownTraits(sim);
  syncSimPagesByHand();
  renderSimCards(true);
}

// ── Card ──
function renderSimTraitMaker(sim) {
  let ui = getSimUi(), busy = ui.traitsBusy ? " disabled" : "", people = Object.entries(sim.npcs).filter(([, n]) => !n.away && !n.passer);
  let give = id => `<select aria-label="${simT("Donner ce trait", "Give this trait")}" onchange="giveSimTrait('${id}',this.value)">${simOptions([["hero", simT("au héros", "to the hero")], ...people.map(([k, n]) => [escapeHtml(k), n.name])], "", simT("Donner à…", "Give to…"))}</select>`;
  let families = Object.entries(getSimFamilies()).map(([id, name]) => ({id, name: simT(...name), own: sim.customFamilies.find(f => f.id === id), traits: sim.customTraits.filter(t => t.family === id)})).filter(f => f.own || f.traits.length);
  return `<section><details${ui.maker ? " open" : ""} ontoggle="getSimUi().maker=this.open"><summary>${simT("✨ Créer des traits avec l'IA", "✨ Create traits with the AI")}${sim.customTraits.length ? ` (${sim.customTraits.length})` : ""}</summary>
    <div class="simNote">${simT("Décris un ou plusieurs traits, ou toute une catégorie. Ils servent ensuite comme les autres : tirages, actions, humeur, personnages.", "Describe one or more traits, or a whole category. They are then used like the others: draws, actions, mood, people.")}</div>
    <textarea rows="3" maxlength="1500" style="width:100%;box-sizing:border-box;" placeholder="${escapeHtml(simT("ex. 8 caractéristiques de boxeurs ; un trait « superstitieux » et son contraire", "e.g. 8 characteristics of boxers; a \"superstitious\" trait and its opposite"))}" oninput="window.simTraitRequest=this.value"${busy}>${escapeHtml(window.simTraitRequest || "")}</textarea>
    <div class="simButtons"><button class="btn" onclick="createSimTraits()"${busy}>${busy ? simT("Création…", "Creating…") : simT("Créer", "Create")}</button></div>
    ${ui.traitsSay ? `<div class="simNote" role="status">${escapeHtml(ui.traitsSay)}</div>` : ""}
    ${families.map(f => `<h4>${escapeHtml(f.name)}${f.own ? ` <button class="simEye" title="${simT("Supprimer la catégorie", "Delete the category")}" onclick="deleteSimCustom('${f.id}')">🗑</button>` : ""}</h4>
      ${f.own ? `<div class="simNote">${f.own.about ? simT("Concerne : ", "Concerns: ") + escapeHtml(f.own.about) : ""}</div><label class="simNote"><input type="checkbox"${f.own.all ? " checked" : ""} onchange="setSimCustomFamily('${f.id}',this.checked)"> ${simT("vaut pour tous les personnages (sinon l'IA repère qui est concerné)", "applies to everyone (else the AI spots who is concerned)")}</label>${sim.started ? `<div class="simButtons"><button class="btn" onclick="drawSimHeroTrait('${f.id}')">${simT("🎲 Un trait caché pour le héros", "🎲 A hidden trait for the hero")}</button></div>` : ""}` : ""}
      ${f.traits.map(t => `<div class="simForm"><div class="simNeed simMark"><b>${escapeHtml(simTraitName(t.id, ""))}</b><button class="simEye" title="${simT("Supprimer", "Delete")}" onclick="deleteSimCustom('${t.id}')">✕</button></div>
        <input class="simText" style="width:100%;box-sizing:border-box;" type="text" maxlength="160" aria-label="${simT("Comportement", "Behaviour")}" value="${escapeHtml(t.def)}" onchange="setSimCustomDef('${t.id}',this.value)">
        ${t.opposite || t.against.length ? `<div class="simNote">${simT("Incompatible avec : ", "Incompatible with: ")}${[...new Set([t.opposite, ...t.against])].filter(Boolean).map(x => escapeHtml(simTraitName(x))).join(", ")}</div>` : ""}${give(t.id)}</div>`).join("")}`).join("")}
  </details></section>`;
}
