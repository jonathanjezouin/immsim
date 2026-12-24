// Simulation: what the hero lives in, owns or runs (house, ship, shop, garden, mount...), and the works
// that improve it. Plain script loaded by index.html; its functions are global. Other rules: src/sim.js.
//
// comfort, storage, safety, size go from 0 to 5; upkeep from 0 to 100 and wears down with time.
// Effects: sleep and mood (comfort), visits (comfort), break-ins (safety), breakdowns and daily balance
// (upkeep), dice and practice (equipment tied to a skill). A mobile place carries its owner: route = the
// journey under way. Works are long projects (sim.projects) with a place: paid first, then done in
// sessions told by the story, or by someone else after some days.
// rev = changes made by the player's hand: cancelling a reading never undoes them.

const SIM_PLACE_MAX = 8;
const SIM_PLACE_KINDS = {home: ["Logement", "Home", "🏠", 0.6], vehicle: ["Bateau ou véhicule", "Ship or vehicle", "⛵", 1.2], shop: ["Commerce ou atelier", "Shop or workshop", "🏪", 0.9], land: ["Terrain ou jardin", "Land or garden", "🌱", 1.2], animal: ["Animal", "Animal", "🐎", 3], other: ["Autre", "Other", "📦", 0.6]}; // last: upkeep lost per day
const SIM_PLACE_SIDES = {comfort: ["Confort", "Comfort"], storage: ["Rangement", "Storage"], safety: ["Sécurité", "Security"], size: ["Espace", "Space"]};
const SIM_WORK_KINDS = {comfort: ["Rendre plus confortable", "Make it more comfortable"], storage: ["Mieux ranger", "Improve storage"], safety: ["Mieux protéger", "Make it safer"], size: ["Agrandir", "Enlarge"], repair: ["Remettre en état", "Repair and restore"], gear: ["Équiper", "Equip"]};
const SIM_PLACE_LEVELS = [["nul", "none"], ["faible", "poor"], ["correct", "fair"], ["bon", "good"], ["très bon", "very good"], ["remarquable", "remarkable"]];

// ── Saved data ──
function normalizeSimPlace(p) {
  let side = (v, d) => simClamp(Math.round(simNum(v, 0, 5, d)), 0, 5), r = p.route && typeof p.route === "object" ? p.route : null, end = r ? Number(r.end) || 0 : 0;
  return {
    id: simId(p.id) || simNewId("m"), name: simText(p.name, 60), kind: simOneOf(p.kind, Object.keys(SIM_PLACE_KINDS), "home"), home: !!p.home, mobile: !!p.mobile,
    comfort: side(p.comfort, 2), storage: side(p.storage, 2), safety: side(p.safety, 2), size: side(p.size, 2), upkeep: simNum(p.upkeep, 0, 100, 60), cared: Number(p.cared) || 0,
    gear: (Array.isArray(p.gear) ? p.gear : []).filter(g => g && typeof g === "object").map(g => ({name: simText(g.name, 60), skill: simText(g.skill, 30)})).filter(g => g.name).slice(0, 8),
    at: simText(p.at, 80), crew: simText(p.crew, 160), route: r && simText(r.to, 80) && end ? {from: simText(r.from, 80), to: simText(r.to, 80), start: Number(r.start) || 0, end} : null,
    rev: Math.round(simNum(p.rev, 0, 1e9, 0)),
  };
}
function normalizeSimPlaces(list) {
  let out = [];
  for(let p of list.map(normalizeSimPlace)) if(p.name && out.length < SIM_PLACE_MAX && !out.some(x => x.id === p.id || normalizeForMatch(x.name) === normalizeForMatch(p.name))) out.push(p);
  return out;
}
// What a project needs to know when it improves a place.
function normalizeSimWork(p) {
  if(!p.place) return {};
  return {place: simId(p.place), gives: simOneOf(p.gives, Object.keys(SIM_WORK_KINDS), "comfort"), skill: simText(p.skill, 30), needs: simText(p.needs, 120), cost: simNum(p.cost, 0, 1e9, 0), end: Number(p.end) || 0, applied: !!p.applied};
}

function addSimPlace(sim, p, t) {
  let name = normalizeForMatch(p.name);
  if(!name || sim.places.length >= SIM_PLACE_MAX || sim.noPlaces.some(x => normalizeForMatch(x) === name) || sim.places.some(x => { let o = normalizeForMatch(x.name); return ` ${o} `.includes(` ${name} `) || ` ${name} `.includes(` ${o} `); })) return null;
  let place = normalizeSimPlace({...p, id: "", cared: t, route: null, rev: p.rev || 0});
  if(sim.places.some(x => x.home)) place.home = false;
  sim.places.push(place);
  return place;
}

// ── State ──
function getSimPlaceHere(sim) { return sim.places.find(p => p.id === sim.at) || null; }
function isSimTravelling(sim) { return !!getSimPlaceHere(sim)?.route; }
function getSimComfort(p) { return simClamp(p.comfort - (p.upkeep < 25 ? 2 : p.upkeep < 45 ? 1 : 0), 0, 5); }
function getSimUpkeepWord(p) { return p.kind === "animal" ? (p.upkeep < 25 ? simT("négligé", "neglected") : p.upkeep < 45 ? simT("mal soigné", "poorly cared for") : p.upkeep < 70 ? simT("en forme", "in shape") : simT("choyé", "well cared for")) : p.upkeep < 25 ? simT("délabré", "run-down") : p.upkeep < 45 ? simT("fatigué", "worn") : p.upkeep < 70 ? simT("en état", "in order") : simT("bien tenu", "well kept"); }

// Time passes: things wear out, ships arrive, workers finish. Called by simAdvance.
function simAdvancePlaces(sim, startMs, minutes, asleepMin) {
  let t = startMs + minutes * 60000, days = minutes / 1440, here = getSimPlaceHere(sim);
  for(let p of sim.places) {
    p.upkeep = simClamp(p.upkeep - SIM_PLACE_KINDS[p.kind][3] * days * (p.route ? 1.8 : 1), 0, 100);
    if(p.route && t >= p.route.end) { p.at = p.route.to; p.route = null; }
  }
  for(let w of sim.projects) if(w.place && w.end && !w.applied && t >= w.end) { w.done = w.sessions; applySimWork(sim, w); }
  // A badly kept home weighs while one is awake there: a little below 45, more and more toward 0.
  let awake = Math.min(8, (minutes - asleepMin) / 60);
  if(here?.home && here.upkeep < 45 && awake > 0) simFeelMood(sim, t, -awake * (0.1 + 0.4 * (45 - here.upkeep) / 45), simT("mal entretenu : ", "badly kept: ") + here.name);
  if(here && asleepMin >= 180) {
    let good = getSimComfort(here) - 2;
    if(good) simFeelMood(sim, t, good * (good > 0 ? 1.3 * simHabit(sim, "home:" + here.id, t) : 1.6), good > 0 ? simT("bien dormi : ", "slept well: ") + here.name : simT("mal dormi : ", "slept badly: ") + here.name);
    sim.will = simClamp(sim.will + good * 3, 0, 100);
  }
}

// For the daily balance and the events (see getSimContext).
function addSimPlaceContext(sim, ctx) {
  for(let p of sim.places.filter(p => p.home || p.kind === "animal")) { if(p.upkeep < 25) ctx.neglected++; else if(p.upkeep >= 60 && (p.kind === "animal" || getSimComfort(p) >= 3)) ctx.kept++; }
  let home = sim.places.find(p => p.home);
  ctx.worn = sim.places.some(p => p.upkeep < 40 && p.kind !== "animal");
  ctx.unsafe = home && home.id !== sim.at ? 5 - home.safety : 0;
  ctx.travel = isSimTravelling(sim);
  ctx.land = sim.places.some(p => ["land", "animal"].includes(p.kind));
  ctx.shop = sim.places.some(p => p.kind === "shop");
  return ctx;
}

// The equipment of the place where the hero is.
function getSimGear(sim, skillName) {
  let here = getSimPlaceHere(sim), wanted = normalizeForMatch(skillName);
  return here && wanted ? here.gear.find(g => normalizeForMatch(g.skill) === wanted) || null : null;
}

// ── Works ──
function applySimWork(sim, w) {
  let p = sim.places.find(x => x.id === w.place);
  if(!p || w.applied) return;
  w.applied = true;
  if(w.gives === "repair") p.upkeep = simClamp(p.upkeep + 45, 0, 100);
  else if(w.gives === "gear") p.gear = [...p.gear, {name: w.name, skill: w.skill}].slice(-8);
  else p[w.gives] = simClamp(p[w.gives] + 1, 0, 5);
  if(w.gives !== "gear") p.upkeep = simClamp(p.upkeep + 10, 0, 100);
}

// ── Reading and prompt ──
function getSimHomesReadingPart() {
  let sim = getLifeSim();
  if(!sim.places.length) return null;
  let list = sim.places.map(p => `${p.id} = ${literal(p.name)}`).join(" ; "), moving = sim.places.filter(p => p.mobile);
  return {text: simT(`- "place" : les lieux et biens du héros : ${list}. "here" : l'identifiant de celui où il se trouve à la FIN du passage, sinon "". "care" : ceux qu'il a vraiment entretenus, nettoyés, réparés ou soignés.`, `- "place": the hero's places and belongings: ${list}. "here": the id of the one where they are at the END of the passage, else "". "care": those they really maintained, cleaned, repaired or looked after.`)
    + (moving.length ? simT(` "trips" : ${moving.map(p => p.id).join(", ")} se met vraiment en route ("to" la destination, "days" la durée plausible du trajet entier) ou arrive ("days":0).`, ` "trips": ${moving.map(p => p.id).join(", ")} really sets off ("to" the destination, "days" the plausible length of the whole journey) or arrives ("days":0).`) : ""),
    shape: `"place":{"here":"","care":[{"id":"${sim.places[0].id}","quote":"…"}]${moving.length ? `,"trips":[{"id":"${moving[0].id}","to":"…","days":3,"quote":"…"}]` : ""}}`};
}

function applySimPlaceReading(sim, a, list, t) {
  if(!a || typeof a !== "object") return;
  if(typeof a.here === "string") sim.at = sim.places.some(p => p.id === a.here) ? a.here : "";
  for(let c of list(a.care)) {
    let p = sim.places.find(p => p.id === c.id);
    if(!p || t - p.cared < 5 * 3600000) continue;
    p.upkeep = simClamp(p.upkeep + (p.kind === "animal" ? 25 : 14), 0, 100);
    p.cared = t;
  }
  for(let c of list(a.trips)) {
    let p = sim.places.find(p => p.id === c.id && p.mobile);
    if(!p) continue;
    if(Number(c.days) > 0) { if(!p.route) startSimTrip(p, c.to, c.days, t); }
    else if(simText(c.to, 80) || p.route) { p.at = simText(c.to, 80) || p.route.to; p.route = null; }
  }
}
function startSimTrip(p, to, days, t) {
  if(!simText(to, 80)) return;
  p.route = {from: p.at, to: simText(to, 80), start: t, end: t + simClamp(Number(days) || 1, 0.02, 400) * (p.upkeep < 30 ? 1.4 : 1) * 86400000};
}

function getSimHomesPrompt() {
  let sim = getLifeSim(), t = getSimNow(getNotebookDataForScope("bible"));
  if(!sim.places.length) return "";
  let level = v => simT(...SIM_PLACE_LEVELS[v]);
  let rows = sim.places.map(p => `  - ${literal(p.name)}${p.id === sim.at ? simT(" (le héros y est)", " (the hero is there)") : ""} : ${p.kind === "animal" ? getSimUpkeepWord(p) : `${simT("confort", "comfort")} ${level(getSimComfort(p))}, ${simT("rangement", "storage")} ${level(p.storage)}, ${simT("sécurité", "security")} ${level(p.safety)}, ${simT("espace", "space")} ${level(p.size)}, ${getSimUpkeepWord(p)}`}`
    + (p.route ? simT(` ; EN ROUTE de ${literal(p.route.from) || "?"} vers ${literal(p.route.to)}, encore ${describeSimDays((p.route.end - t) / 86400000)}`, `; UNDER WAY from ${literal(p.route.from) || "?"} to ${literal(p.route.to)}, ${describeSimDays((p.route.end - t) / 86400000)} left`) : p.at ? ` ; ${simT("se trouve", "located")} : ${literal(p.at)}` : "")
    + (p.gear.length ? ` ; ${simT("équipement", "equipment")} : ${p.gear.map(g => literal(g.name)).join(", ")}` : "") + (p.crew ? ` ; ${simT("à bord ou sur place", "on board or on site")} : ${literal(p.crew)}` : ""));
  let works = sim.projects.filter(w => w.place && !w.applied).map(w => `${literal(w.name)} (${Math.round(w.done / w.sessions * 100)} %)`);
  return simT("- LIEUX ET BIENS DU HÉROS (cet état est exact : montre-le par des détails, n'ajoute ni équipement ni amélioration) :\n", "- THE HERO'S PLACES AND BELONGINGS (this state is exact: show it through details, add no equipment or improvement):\n") + rows.join("\n")
    + (works.length ? simT("\n  - Travaux en cours, pas encore finis : ", "\n  - Works under way, not finished: ") + works.join(" ; ") + "." : "") + (sim.places.some(p => p.route) ? simT("\n  - Un trajet dure le temps indiqué : personne n'arrive plus tôt parce que le joueur l'écrit.", "\n  - A journey takes the time given: nobody arrives sooner because the player says so.") : "");
}
function describeSimDays(d) { return d < 1 ? Math.max(1, Math.round(d * 24)) + " h" : Math.round(d) + (Math.round(d) > 1 ? simT(" jours", " days") : simT(" jour", " day")); }

// ── Changes made by the player ──
function changeSimPlace(id, change) {
  changeSimByHand(sim => { let p = sim.places.find(p => p.id === id); if(p) { change(p, sim); p.rev++; Object.assign(p, normalizeSimPlace(p)); } });
}
function setSimPlaceValue(id, key, value) {
  if(!["name", "kind", "at", "crew", "comfort", "storage", "safety", "size", "mobile", "home"].includes(key) || (key === "name" && !simText(value, 60))) return;
  changeSimPlace(id, (p, sim) => { if(key === "home" && value) for(let x of sim.places) x.home = false; p[key] = value; });
}
function createSimPlace() {
  let d = window.simPlaceDraft || {}, sim = getLifeSim(), t = getSimNow(getNotebookDataForScope("bible"));
  if(!simText(d.name, 60)) return showStoryDriveNotice(simT("Donne-lui un nom.", "Give it a name."));
  let kind = d.kind || "home", place = null;
  changeSimByHand(sim => { sim.noPlaces = sim.noPlaces.filter(n => normalizeForMatch(n) !== normalizeForMatch(d.name)); place = addSimPlace(sim, {name: d.name, kind, home: kind === "home" || (kind === "vehicle" && !sim.places.length), mobile: kind === "vehicle" || kind === "animal", at: d.at, rev: 1}, t); });
  if(!place) return showStoryDriveNotice(sim.places.length >= SIM_PLACE_MAX ? simT(`${SIM_PLACE_MAX} lieux au plus.`, `${SIM_PLACE_MAX} places at most.`) : simT("Ce lieu est déjà dans la liste.", "This place is already listed."));
  window.simPlaceDraft = null;
  renderSimCards(true);
}
function deleteSimPlace(id) {
  let p = getLifeSim().places.find(p => p.id === id);
  if(!p || !confirm(simT(`Retirer « ${p.name} » de tes lieux ? Ses travaux en cours sont abandonnés.`, `Remove "${p.name}" from your places? Its unfinished works are abandoned.`))) return;
  changeSimByHand(sim => { sim.places = sim.places.filter(x => x.id !== id); sim.projects = sim.projects.filter(w => w.place !== id); sim.noPlaces = [...sim.noPlaces, p.name].slice(-20); if(sim.at === id) sim.at = ""; });
}
function startSimTripByHand(id) {
  let to = document.getElementById("simTripTo_" + id)?.value, days = Number(document.getElementById("simTripDays_" + id)?.value);
  if(!simText(to, 80) || !(days > 0)) return showStoryDriveNotice(simT("Il manque : destination et durée.", "Missing: destination and length."));
  changeSimPlace(id, p => startSimTrip(p, to, days, getSimNow(getNotebookDataForScope("bible"))));
}
function stopSimTrip(id) { changeSimPlace(id, p => { if(p.route) p.at = simT("en route vers ", "on the way to ") + p.route.to; p.route = null; }); }

// The AI gives a price that fits the world; the app keeps it within reason.
async function askSimWorkQuote(id) {
  let d = window.simWorkDraft || {}, sim = getLifeSim(), p = sim.places.find(p => p.id === id), wish = simText(d.wish, 60);
  if(!p || window.simQuoting) return;
  if(!wish) return showStoryDriveNotice(simT("Dis ce que tu veux faire.", "Say what you want to do."));
  if(window.currentlyGenerating || isBibleBusy()) return showStoryDriveNotice(uiT("bible.busy"));
  let data = getNotebookDataForScope("bible"), money = getSimMoney(data), gives = simOneOf(d.gives, Object.keys(SIM_WORK_KINDS), "comfort"), storyId = window.currentStoryId;
  window.simQuoting = id;
  renderSimCards(true);
  let quote = null;
  try {
    let reply = await askBibleReader([
      simT("Tu estimes le prix et la durée d'une amélioration dans un jeu de rôle, de façon réaliste pour ce monde et cette époque.", "You estimate the price and time of an improvement in a role-playing game, realistically for this world and time."),
      simT("Univers : ", "World: ") + `"""${(window.storyOverviewEl?.value || "").slice(0, 1200)}\n${(getSimTab(data, "<World>")?.content || "").slice(0, 1200)}"""`,
      simT("Argent du héros : ", "The hero's money: ") + (lifeLineValue(getSimTab(data, "<Life>")?.content || "", "Money") || "—"),
      `${simT("Bien", "Belonging")} : ${literal(p.name)} (${simT(...SIM_PLACE_KINDS[p.kind])}). ${simT("Souhait", "Wish")} : ${literal(wish)} (${simT(...SIM_WORK_KINDS[gives])}).`,
      simT(`Réponds uniquement en JSON : {"cost":120,"hired":300,"sessions":6,"days":4,"needs":"…","skill":"…"}. "cost" : matériaux seuls, en ${money?.unit || "monnaie du monde"} (nombre) ; "hired" : prix total si d'autres font le travail ; "sessions" : séances de travail d'une à trois heures s'il le fait lui-même (1 à 60) ; "days" : jours si d'autres le font ; "needs" : matériaux en 8 mots au plus ; "skill" : la compétence utile, un ou deux mots, ou "".`,
        `Answer only in JSON: {"cost":120,"hired":300,"sessions":6,"days":4,"needs":"…","skill":"…"}. "cost": materials only, in ${money?.unit || "the world's currency"} (number); "hired": total price if others do the work; "sessions": work sessions of one to three hours if they do it themselves (1 to 60); "days": days if others do it; "needs": materials in at most 8 words; "skill": the useful skill, one or two words, or "".`),
    ].join("\n\n"), "quote");
    quote = reply.text ? parseLooseJson(reply.text) : null;
  } catch(e) { logIgnoredError(e, "askSimWorkQuote"); }
  window.simQuoting = "";
  if(window.currentStoryId !== storyId) return;
  if(!quote || !(Number(quote.sessions) > 0) || !Number.isFinite(Number(quote.cost))) showStoryDriveNotice(simT("Pas de devis pour l'instant : réessaie.", "No quote for now: try again."));
  else {
    let cost = Math.round(simNum(quote.cost, 0, 1e9, 0)), skill = simText(quote.skill, 30), known = findSimSkill(sim, skill), t = getSimNow(data);
    let bonus = known ? simSkillBonus(getSimSkillState(known, t)) : skill ? -2 : 0;
    window.simWorkDraft = {...d, place: id, wish, gives, quote: {cost, hired: Math.max(cost, Math.round(simNum(quote.hired, 0, 1e9, cost * 2))), sessions: Math.round(simClamp(simNum(quote.sessions, 1, 60, 6) * (1 - 0.1 * bonus), 1, 80)), days: Math.max(1, Math.round(simNum(quote.days, 1, 400, 5))), needs: simText(quote.needs, 120), skill, unit: money?.unit || "", bonus}};
  }
  renderSimCards(true);
}

// Money leaves at once; the result comes with the work.
function startSimWork(hired) {
  let d = window.simWorkDraft, q = d?.quote, sim = getLifeSim(), data = getNotebookDataForScope("bible"), money = getSimMoney(data), t = getSimNow(data);
  if(!q || !sim.places.some(p => p.id === d.place)) return;
  if(window.currentlyGenerating || isBibleBusy()) return showStoryDriveNotice(uiT("bible.busy"));
  if(sim.projects.filter(p => p.done < p.sessions).length >= 6) return showStoryDriveNotice(simT("Six projets au plus à la fois.", "Six projects at most at a time."));
  let price = hired ? q.hired : q.cost;
  if(money && price > money.amount) return showStoryDriveNotice(simT(`Pas assez d'argent : il faut ${price} ${q.unit}.`, `Not enough money: ${price} ${q.unit} needed.`));
  if(money && price) changeBiblePagesByHand((title, content) => {
    if(title !== "<Life>") return content;
    let value = changeTrackedNumber(findBibleTracker("<Life>", "Money"), "Money", lifeLineValue(content, "Money"), "", -price);
    return value === null ? content : window.BibleLang.setLineValue(content, "Money", value);
  });
  window.simWorkDraft = null;
  changeSimByHand(sim => {
    sim.projects = sim.projects.filter(p => !p.applied || sim.projects.length < 12);
    sim.projects.push({id: simNewId("p"), name: d.wish, sessions: hired ? 1 : q.sessions, done: 0, last: 0, aim: "", ...normalizeSimWork({place: d.place, gives: d.gives, skill: q.skill, needs: q.needs, cost: price, end: hired ? t + q.days * 86400000 : 0})});
  });
  showStoryDriveNotice(hired ? simT(`C'est commandé : fini dans ${describeSimDays(q.days)}.`, `Ordered: done in ${describeSimDays(q.days)}.`) : simT("Les matériaux sont là. À toi de travailler : raconte tes séances dans l'histoire.", "The materials are here. Now work: tell your sessions in the story."));
}

// ── Card (World page) ──
function renderSimPlacesCard(content) {
  let sim = getLifeSim(), t = getSimNow(getNotebookDataForScope("bible")), ui = getSimUi(), html = [];
  html.push(`<h3>${simT("Tes lieux et tes biens", "Your places and belongings")}</h3>`);
  if(!sim.places.length) html.push(`<div class="simNote">${simT("Maison, bateau, boutique, jardin, monture… Ce que l'histoire te donne apparaîtra ici ; tu peux aussi l'ajouter toi-même.", "House, ship, shop, garden, mount… What the story gives you will appear here; you can also add it yourself.")}</div>`);
  for(let p of sim.places) {
    let k = SIM_PLACE_KINDS[p.kind], works = sim.projects.filter(w => w.place === p.id && !w.applied), open = ui.place === p.id;
    html.push(`<section><h4>${k[2]} ${escapeHtml(p.name)}${p.home ? ` <span class="simTag">${simT("chez toi", "your home")}</span>` : ""}${p.id === sim.at ? ` <span class="simTag">${simT("tu y es", "you are here")}</span>` : ""}<button class="simEye" title="${simT("Modifier", "Edit")}" aria-expanded="${open}" onclick="openSimPlace('${p.id}')">✏️</button></h4>`);
    html.push(`<div class="simLine"><span>${p.kind === "animal" ? simT("État", "Condition") : simT("Entretien", "Upkeep")}</span> ${escapeHtml(getSimUpkeepWord(p))} ${renderSimBar(p.upkeep, 25, 45)}</div>`);
    if(p.kind !== "animal") html.push(Object.entries(SIM_PLACE_SIDES).map(([key, label]) => `<div class="simLine"><span>${simT(...label)}</span> ${escapeHtml(simT(...SIM_PLACE_LEVELS[key === "comfort" ? getSimComfort(p) : p[key]]))}${key === "comfort" && getSimComfort(p) < p.comfort ? ` <i>(${simT(...SIM_PLACE_LEVELS[p.comfort])}, −${p.comfort - getSimComfort(p)} ${simT("à cause de l'entretien", "because of upkeep")})</i>` : ""}</div>`).join(""));
    if(p.kind !== "animal" && p.upkeep < 45) html.push(`<div class="simNote">${p.home ? simT("Mal entretenu, ce lieu pèse sur ton moral quand tu y es. ", "Badly kept, this place weighs on your mood while you are there. ") : ""}${simT("Pour y remédier : fais le ménage ou une réparation dans l'histoire, ou choisis « Améliorer », effet « Remettre en état ».", "To fix it: clean or repair in the story, or choose \"Improve\", effect \"Repair and restore\".")}</div>`);
    if(p.gear.length) html.push(`<div class="simLine"><span>${simT("Équipement", "Equipment")}</span> ${p.gear.map(g => escapeHtml(g.name) + (g.skill ? ` <i>(${escapeHtml(g.skill)})</i>` : "")).join(", ")}</div>`);
    if(p.route) {
      let part = simClamp((t - p.route.start) / Math.max(1, p.route.end - p.route.start) * 100, 0, 100);
      html.push(`<div class="simLine"><span>🧭</span> ${escapeHtml(p.route.from || "?")} → <b>${escapeHtml(p.route.to)}</b>, ${simT("encore", "left:")} ${describeSimDays((p.route.end - t) / 86400000)} <span class="simBar"><span style="width:${Math.round(part)}%"></span></span></div><div class="simButtons"><button class="btn" onclick="stopSimTrip('${p.id}')">${simT("Interrompre le trajet", "Stop the journey")}</button></div>`);
    } else if(p.at) html.push(`<div class="simLine"><span>${simT("Se trouve", "Located")}</span> ${escapeHtml(p.at)}</div>`);
    if(p.crew) html.push(`<div class="simLine"><span>${simT("Sur place", "On site")}</span> ${escapeHtml(p.crew)}</div>`);
    for(let w of works) html.push(`<div class="simNeed"><span>🔨 ${escapeHtml(w.name)} <i>${w.end ? simT("fini dans ", "done in ") + describeSimDays((w.end - t) / 86400000) : `${w.done}/${w.sessions} ${simT("séances", "sessions")}`}</i></span><span class="simBar"><span style="width:${Math.round(w.done / w.sessions * 100)}%"></span></span><button class="simEye" title="${simT("Abandonner", "Give up")}" onclick="deleteSimProject('${w.id}')">✕</button></div>`);
    if(open) html.push(renderSimPlaceForm(p));
    if(p.mobile && !p.route) html.push(`<details><summary>${simT("🧭 Partir ailleurs", "🧭 Go elsewhere")}</summary><div class="simForm"><label class="simField"><span>${simT("Destination", "Destination")}</span><span><input class="simText" id="simTripTo_${p.id}" type="text" maxlength="80"></span></label><label class="simField"><span>${simT("Jours de trajet", "Days of travel")}</span><span><input class="simNumber" id="simTripDays_${p.id}" type="number" min="0.1" step="0.1" value="1"></span></label><div class="simButtons"><button class="btn" onclick="startSimTripByHand('${p.id}')">${simT("Se mettre en route", "Set off")}</button></div></div></details>`);
    html.push(renderSimWorkForm(p) + "</section>");
  }
  let d = window.simPlaceDraft || (window.simPlaceDraft = {kind: "home"});
  html.push(`<section><details${d.name ? " open" : ""}><summary>${simT("+ Ajouter un lieu ou un bien", "+ Add a place or belonging")}</summary><div class="simForm">
    <label class="simField"><span>${simT("Nom", "Name")}</span><span><input class="simText" type="text" maxlength="60" value="${escapeHtml(d.name || "")}" oninput="window.simPlaceDraft.name=this.value"></span></label>
    <label class="simField"><span>${simT("Genre", "Kind")}</span><span><select onchange="window.simPlaceDraft.kind=this.value">${simOptions(Object.entries(SIM_PLACE_KINDS).map(([id, x]) => [id, simT(x[0], x[1])]), d.kind)}</select></span></label>
    <label class="simField"><span>${simT("Où", "Where")}</span><span><input class="simText" type="text" maxlength="80" value="${escapeHtml(d.at || "")}" oninput="window.simPlaceDraft.at=this.value"></span></label>
    <div class="simButtons"><button class="btn" onclick="createSimPlace()">${simT("Ajouter", "Add")}</button></div></div></details></section>`);
  let rest = renderSimLines(content.split("\n"), []);
  if(rest) html.push(`<section><h4>${simT("Le monde", "The world")}</h4>${rest}</section>`);
  return html.join("");
}
function openSimPlace(id) { let ui = getSimUi(); ui.place = ui.place === id ? "" : id; renderSimCards(true); }

function renderSimPlaceForm(p) {
  let field = (label, input) => `<label class="simField"><span>${label}</span><span>${input}</span></label>`, set = key => `setSimPlaceValue('${p.id}','${key}',this.value)`;
  let text = (label, key, max) => field(label, `<input class="simText" type="text" maxlength="${max}" value="${escapeHtml(p[key])}" onchange="${set(key)}">`);
  return `<div class="simForm">${text(simT("Nom", "Name"), "name", 60)}${field(simT("Genre", "Kind"), `<select onchange="${set("kind")}">${simOptions(Object.entries(SIM_PLACE_KINDS).map(([id, x]) => [id, simT(x[0], x[1])]), p.kind)}</select>`)}${text(simT("Où", "Where"), "at", 80)}${text(simT("Équipage, habitants", "Crew, residents"), "crew", 160)}
    ${p.kind === "animal" ? "" : Object.entries(SIM_PLACE_SIDES).map(([key, label]) => field(simT(...label), `<select onchange="${set(key)}">${simOptions(SIM_PLACE_LEVELS.map((l, i) => [i, simT(...l)]), p[key])}</select>`)).join("")}
    <label class="simField"><span>${simT("J'y habite", "I live there")}</span><span><input type="checkbox"${p.home ? " checked" : ""} onchange="setSimPlaceValue('${p.id}','home',this.checked)"></span></label>
    <label class="simField"><span>${simT("Se déplace", "It moves")}</span><span><input type="checkbox"${p.mobile ? " checked" : ""} onchange="setSimPlaceValue('${p.id}','mobile',this.checked)"></span></label>
    <div class="simButtons"><button class="btn btn-danger" onclick="deleteSimPlace('${p.id}')">${simT("Retirer de la liste", "Remove from the list")}</button></div></div>`;
}

function renderSimWorkForm(p) {
  let d = window.simWorkDraft?.place === p.id ? window.simWorkDraft : {place: p.id, wish: "", gives: "comfort"}, q = d.quote, busy = window.simQuoting === p.id;
  let edit = (key, value) => `window.simWorkDraft={...(window.simWorkDraft?.place==='${p.id}'?window.simWorkDraft:{place:'${p.id}',wish:'',gives:'comfort'}),${key}:${value},quote:null}`;
  let skill = q?.skill ? ` ${simT("Compétence utile", "Useful skill")} : ${escapeHtml(q.skill)}${q.bonus > 0 ? simT(" (tu l'as : plus rapide)", " (you have it: faster)") : q.bonus < 0 ? simT(" (tu débutes : plus long)", " (you are a beginner: longer)") : ""}.` : "";
  return `<details${d.wish || q ? " open" : ""}><summary>${simT("🔨 Améliorer", "🔨 Improve")}</summary><div class="simForm">
    <label class="simField"><span>${simT("Ce que tu veux", "What you want")}</span><span><input class="simText" type="text" maxlength="60" placeholder="${simT("ex. une cuisine digne de ce nom", "e.g. a proper kitchen")}" value="${escapeHtml(d.wish || "")}" oninput="${edit("wish", "this.value")}"></span></label>
    <label class="simField"><span>${simT("Effet", "Effect")}</span><span><select onchange="${edit("gives", "this.value")}">${simOptions(Object.entries(SIM_WORK_KINDS).map(([id, x]) => [id, simT(...x)]), d.gives)}</select></span></label>
    ${q ? `<div class="simNote">${q.needs ? `${simT("Il faut", "Needed")} : ${escapeHtml(q.needs)}.` : ""}${skill}</div><div class="simButtons"><button class="btn" onclick="startSimWork(false)">${simT(`Le faire moi-même : ${q.cost} ${escapeHtml(q.unit)}, ${q.sessions} séance(s)`, `Do it myself: ${q.cost} ${escapeHtml(q.unit)}, ${q.sessions} session(s)`)}</button><button class="btn" onclick="startSimWork(true)">${simT(`Faire faire : ${q.hired} ${escapeHtml(q.unit)}, ${describeSimDays(q.days)}`, `Have it done: ${q.hired} ${escapeHtml(q.unit)}, ${describeSimDays(q.days)}`)}</button></div>`
    : `<div class="simButtons"><button class="btn" onclick="askSimWorkQuote('${p.id}')"${busy ? " disabled" : ""}>${busy ? simT("Estimation…", "Estimating…") : simT("Demander un devis", "Ask for a quote")}</button></div>`}</div></details>`;
}
