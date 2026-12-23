// Simulation: traits and categories of traits created for one story, by the AI from the player's words.
// Plain script loaded by index.html; its functions are global. The usual list: src/sim-catalog.js.
//
// They are saved with the story (sim.customTraits, sim.customFamilies) and answer everywhere like the
// usual ones: simTrait(id), getSimTraits(). The AI proposes, normalizeSimCustomTrait() bounds the effects.
// A category concerns everyone, or only some people ("about"): the reading then says whom it fits
// (src/sim-crew.js) and the app draws one hidden trait of the category for them.
// The usual traits can be reworded for a story: sim.traitEdits [{id, m, f, def}]. Screen: src/sim-traits.js.

const SIM_CUSTOM_MAX = 60, SIM_CUSTOM_FAMILY_MAX = 8;
const simCustomCache = new WeakMap(); // saved trait -> trait with the shape of the catalogue

// While a story is being loaded, its own traits count, not those of the story on screen.
function getSimCustomScope() { return window.simCustomScope || window.currentLifeSim || {}; }
function getSimCustomTraits() {
  return (getSimCustomScope().customTraits || []).map(t => {
    if(!simCustomCache.has(t)) {
      let both = simBothGenders(t.m, t.f);
      simCustomCache.set(t, {id: t.id, family: t.family, opposite: t.opposite, against: t.against, custom: true, fr: both, frM: t.m, frF: t.f, en: both, names: [...new Set([both, t.m, t.f, ...t.was])], defFr: t.def, defEn: t.def, bent: t.bent, open: t.open, feel: t.feel});
    }
    return simCustomCache.get(t);
  });
}
// A usual trait as the player reworded it. Its old names are still understood on the pages.
function getSimUsualTrait(t) {
  let e = t && (getSimCustomScope().traitEdits || []).find(x => x.id === t.id);
  if(!e) return t;
  if(!simCustomCache.has(e)) { let both = simBothGenders(e.m, e.f); simCustomCache.set(e, {...t, fr: both, frM: e.m, frF: e.f, en: both, names: [...new Set([both, e.m, e.f, ...e.was, ...t.names])], defFr: e.def, defEn: e.def}); }
  return simCustomCache.get(e);
}
function getSimTraits() { let own = getSimCustomTraits(), usual = getSimCustomScope().traitEdits?.length ? SIM_TRAITS.map(getSimUsualTrait) : SIM_TRAITS; return own.length ? [...usual, ...own] : usual; }
function getSimFamilies() { return {...SIM_FAMILIES, ...Object.fromEntries((getSimCustomScope().customFamilies || []).map(f => [f.id, [f.name, f.name]]))}; }
// Families a hidden trait of the hero may come from.
function getSimHeroFamilies() { return Object.keys(getSimFamilies()).filter(f => f !== "drive"); }

// ── Saved data ──
function cleanSimTraitName(v) { return simText(v, 60).replace(/[;:()?|"“”«»]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40).trim(); }
function normalizeSimTraitWords(t) {
  let m = cleanSimTraitName(t.m || t.f);
  return {m, f: cleanSimTraitName(t.f) || m, def: simText(t.def, 160), was: [...new Set((Array.isArray(t.was) ? t.was : []).map(v => simText(v, 90).replace(/[;:|]/g, " ")))].filter(Boolean).slice(-12)}; // was: earlier names, as pages may have them
}
function normalizeSimCustomTrait(t, families) {
  let weights = (v, keys, min, max, round) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([k, n]) => keys.includes(k) && Number.isFinite(Number(n))).map(([k, n]) => [k, round(simClamp(Number(n), min, max))]));
  let ids = v => [...new Set((Array.isArray(v) ? v : []).map(simId))].filter(Boolean);
  return {
    id: simId(t.id), family: families.includes(t.family) ? t.family : "temper", ...normalizeSimTraitWords(t), opposite: simId(t.opposite), against: ids(t.against).slice(0, 8),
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
  let edits = list(r.traitEdits).map(t => ({id: simId(t.id), ...normalizeSimTraitWords(t)})).filter((t, i, l) => t.m && t.def && SIM_TRAITS.some(x => x.id === t.id) && l.findIndex(x => x.id === t.id) === i);
  return {customTraits: traits, customFamilies: families, traitEdits: edits};
}
// A trait that no longer exists plays no part anywhere.
function dropSimUnknownTraits(sim) {
  let ok = x => simTrait(x.id) && (!x.frontOf || simTrait(x.frontOf));
  sim.hero.traits = sim.hero.traits.filter(ok);
  for(let n of [...Object.values(sim.npcs), ...sim.removed.map(p => p.npc).filter(Boolean)]) n.traits = n.traits.filter(ok);
  sim.struggles = sim.struggles.filter(s => simTrait(s.from));
  sim.heroPick = sim.heroPick.filter(simTrait);
  if(sim.pool) sim.pool = sim.pool.filter(simTrait);
  for(let o of sim.own) o.against = o.against.filter(simTrait);
}

// ── Creation ──
function getSimTraitMakerPrompt(request) {
  let families = Object.entries(getSimFamilies()).map(([id, n]) => `${id} = ${simT(...n)}`).join(" ; "), own = getSimCustomTraits().map(t => `${t.id} = ${t.frM}`).join(" ; ");
  let list = SIM_TRAITS.map(getSimUsualTrait).map(t => `${t.id} (${simT(t.frM, t.en)})`).join(", "), overview = simText(window.storyOverviewEl?.value, 1200), hero = simText(getSimTab(getNotebookDataForScope("bible"), "<Hero>")?.content, 600);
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
  Object.assign(sim, normalizeSimCustom({...sim, customTraits: traits, customFamilies: families}));
  if(sim.pool) sim.pool.push(...fresh.map(t => t.id).filter(id => simTrait(id) && simTrait(id).family !== "drive"));
  rememberSimTraits(sim);
  return done;
}

async function createSimTraits() {
  let ui = getSimUi(), request = simText(window.simTraitRequest, 1500), sim = getLifeSim(), say = "";
  if(!request || ui.traitsBusy) return;
  ui.traitsBusy = true; ui.traitsSay = "";
  refreshSimTraits();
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
    refreshSimTraits();
  }
}

// ── Changes by the player ──
function setSimCustomFamily(id, field, value) {
  let sim = getLifeSim(), f = sim.customFamilies.find(x => x.id === id);
  if(!f) return;
  if(field === "all") f.all = !!value;
  if(field === "about") f.about = simText(value, 120);
  if(field === "name" && cleanSimTraitName(value) && !Object.entries(getSimFamilies()).some(([k, n]) => k !== id && n.some(x => normalizeForMatch(x) === normalizeForMatch(value)))) f.name = cleanSimTraitName(value);
  saveSimTraits(sim);
}
// field: m, f, def, or family (own traits only). The pages follow, whatever the name they were written with.
function setSimTraitWords(id, field, value) {
  let sim = getLifeSim(), own = sim.customTraits.find(t => t.id === id), t = simTrait(id);
  if(!t) return;
  if(isBibleBusy()) { alert(uiT("bible.busy")); return refreshSimTraits(); }
  if(field === "family") { if(own && getSimFamilies()[value]) own.family = value; return saveSimTraits(sim); }
  let old = own || sim.traitEdits.find(e => e.id === id) || {id, m: simT(t.frM, t.en), f: simT(t.frF, t.en), def: simTraitDef(id), was: []};
  let next = field === "def" ? {...old, def: simText(value, 160)} : {...old, [field]: cleanSimTraitName(value), was: [...old.was, old.m, old.f, simBothGenders(old.m, old.f)]};
  if(field === "m" && (old.f === old.m || getUiLanguage() !== "fr")) next.f = next.m; // one word for both
  let taken = field !== "def" && simTraitByName(value);
  if(!next[field] || (taken && taken.id !== id)) {
    showStoryDriveNotice(next[field] ? simT(`« ${value} » existe déjà.`, `"${value}" already exists.`) : simT("Ce champ ne peut pas être vide.", "This field cannot be empty."));
    return refreshSimTraits();
  }
  if(own) { if(field !== "def") forgetSimTrait(old.m); sim.customTraits = sim.customTraits.map(x => x === own ? next : x); }
  else sim.traitEdits = [...sim.traitEdits.filter(e => e.id !== id), next];
  if(field !== "def") syncSimPagesByHand();
  saveSimTraits(sim);
}
function resetSimTraitWords(id) {
  if(isBibleBusy()) return alert(uiT("bible.busy"));
  let sim = getLifeSim(), e = sim.traitEdits.find(x => x.id === id);
  if(!e) return;
  // The pages still hold the player's word: they are written again before it is forgotten.
  let usual = SIM_TRAITS.find(t => t.id === id);
  sim.traitEdits = [...sim.traitEdits.filter(x => x !== e), {id, m: simT(usual.frM, usual.en), f: simT(usual.frF, usual.en), def: e.def, was: [...e.was, e.m, e.f, simBothGenders(e.m, e.f)]}];
  syncSimPagesByHand();
  sim.traitEdits = sim.traitEdits.filter(x => x.id !== id);
  saveSimTraits(sim);
}
function saveSimTraits(sim) { rememberSimTraits(sim); requestSaveCurrentStory({debounceMs: 400}); refreshSimTraits(); }
// who: "hero" or the key of a person. The trait is then known, as if it had been written on the page.
function giveSimTrait(id, who) {
  let t = simTrait(id), sim = getLifeSim();
  if(!t || !who) return;
  if(isBibleBusy()) { alert(uiT("bible.busy")); refreshSimTraits(); return; }
  if(who === "hero" && !sim.started) {
    let clash = sim.heroPick.some(x => x === id || simTraitsClash(x, id));
    if(clash || sim.heroPick.length >= 3) showStoryDriveNotice(simT("Trois traits connus au plus, compatibles entre eux.", "Three known traits at most, compatible with each other."));
    else pickSimStart("heroPick", sim.heroPick.length, id);
    return refreshSimTraits();
  }
  let npc = who === "hero" ? null : sim.npcs[who], entries = who === "hero" ? sim.hero.traits : npc?.traits;
  if(!entries) return;
  let lost = adoptSimTraits(entries, [id]), gender = npc ? npc.gender : sim.hero.gender;
  // The page is written again without what the new trait replaces: read as it was, it would bring it back.
  if(lost.length) dropSimTraitsFromPages(lost.map(l => l[0]), who);
  syncSimPagesByHand();
  showStoryDriveNotice([`${npc ? npc.name : simT("Héros", "Hero")} : ${simTraitName(id, gender)}.`, ...lost.map(([out]) => simT(`${simTraitName(out, gender)} : retiré, incompatible.`, `${simTraitName(out, gender)}: removed, incompatible.`))].join("\n"));
  refreshSimTraits();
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
// ── A new hidden trait, drawn among those the player ticked ──
// Those that clash with a trait the player can see cannot be ticked. A clash with a hidden one is not shown
// (it would betray it): that trait is just not drawn.
function getSimGainBlock(sim, id) {
  let seen = sim.hero.traits.filter(t => t.state !== "hidden"), own = readSimTraitsLine(lifeLineValue(getSimTab(getNotebookDataForScope("bible"), "<Hero>")?.content || "", "Traits")).own;
  if(seen.some(t => t.id === id)) return simT("déjà là", "already there");
  let by = seen.find(t => simTraitsClash(t.id, id));
  return by ? simTraitName(by.id, sim.hero.gender) : own.find(w => getSimOwnAgainst(sim, [w]).includes(id)) || "";
}
function tickSimGain(id, on) {
  let picks = window.simGainPicks || (window.simGainPicks = new Set());
  if(on) picks.add(id); else picks.delete(id);
}
function drawSimGain() {
  let sim = getLifeSim(), picks = [...(window.simGainPicks || [])].filter(id => simTrait(id) && !getSimGainBlock(sim, id));
  if(isBibleBusy()) return alert(uiT("bible.busy"));
  if(!sim.started) return;
  if(picks.length < 2) return showStoryDriveNotice(simT("Coche au moins deux traits : avec un seul, il n'y aurait pas de surprise.", "Tick at least two traits: with only one there would be no surprise."));
  let id = simDrawTrait(sim.hero.traits.map(t => t.id), Object.keys(getSimFamilies()), picks);
  if(!id) return showStoryDriveNotice(simT("Aucun des traits cochés ne convient à ce héros. Choisis-en d'autres.", "None of the ticked traits suits this hero. Tick others."));
  sim.hero.traits.push({id, state: "hidden", clues: [], hand: true});
  window.simGainPicks = new Set();
  getSimUi().gain = false;
  syncSimPagesByHand();
  renderSimCards(true);
  showStoryDriveNotice(simT("Ton héros a un nouveau trait caché. À toi de le découvrir.", "Your hero has a new hidden trait. Yours to discover."));
}
function renderSimGain(sim) {
  let picks = window.simGainPicks || new Set();
  let box = t => {
    let block = getSimGainBlock(sim, t.id), name = escapeHtml(simTraitName(t.id, sim.hero.gender));
    return `<label${block ? ` style="opacity:0.45"` : ""} title="${escapeHtml(block ? simT("Impossible : ", "Not possible: ") + block : simT(t.defFr, t.defEn))}"><input type="checkbox"${block ? " disabled" : picks.has(t.id) ? " checked" : ""} onchange="tickSimGain('${t.id}',this.checked)"> ${name}</label>`;
  };
  return `<details${getSimUi().gain ? " open" : ""} ontoggle="getSimUi().gain=this.open"><summary>${simT("🎲 Gagner un trait caché", "🎲 Gain a hidden trait")}</summary>
    <div class="simNote">${simT("Coche les traits possibles : l'un d'eux est tiré au sort et reste caché. Ceux en gris sont déjà là ou s'opposent à un trait actuel.", "Tick the possible traits: one is drawn at random and stays hidden. Those in grey are already there or oppose a current trait.")}</div>
    ${Object.entries(getSimFamilies()).map(([f, n]) => { let list = getSimTraits().filter(t => t.family === f); return list.length ? `<b>${escapeHtml(simT(...n))}</b><div class="simPool">${list.map(box).join("")}</div>` : ""; }).join("")}
    <div class="simButtons"><button class="btn" onclick="drawSimGain()">${simT("🎲 Tirer au sort", "🎲 Draw")}</button></div></details>`;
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
  removeSimCustom(sim, gone, family ? [family.id] : []);
  refreshSimTraits();
}
function clearSimCustom() {
  if(isBibleBusy()) return alert(uiT("bible.busy"));
  let sim = getLifeSim();
  if(!confirm(simT(`Retirer de cette histoire tes ${sim.customTraits.length} trait(s) et tes modifications des traits d'origine ?`, `Remove your ${sim.customTraits.length} trait(s) and your changes to the usual traits from this story?`))) return;
  for(let e of [...sim.traitEdits]) resetSimTraitWords(e.id);
  removeSimCustom(sim, sim.customTraits.map(t => t.id), sim.customFamilies.map(f => f.id));
  refreshSimTraits();
}
function removeSimCustom(sim, gone, families) {
  rememberSimTraits(sim); // they stay in the reserve
  dropSimTraitsFromPages(gone);
  sim.customTraits = sim.customTraits.filter(t => !gone.includes(t.id)).map(t => ({...t, opposite: gone.includes(t.opposite) ? "" : t.opposite, against: t.against.filter(x => !gone.includes(x))}));
  sim.customFamilies = sim.customFamilies.filter(f => !families.includes(f.id));
  dropSimUnknownTraits(sim);
  syncSimPagesByHand();
}
