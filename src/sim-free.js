// Simulation: how available the body and the mind are, now. Scene, position, hands, load.
// Plain script loaded by index.html; its functions are global. Other rules: src/sim.js.
//
// The reading describes the end of each passage (sim.scene). The app turns it, with clothes,
// needs, mood and body, into two levels shown under the story, and into obstacles: full hands,
// bonds, heels... An impossible action is refused before it is played.

const SIM_POSTURES = [["standing", "debout", "standing"], ["sitting", "assis", "sitting"], ["lying", "allongé", "lying down"], ["crouching", "accroupi", "crouching"], ["walking", "en marche", "walking"], ["running", "en course", "running"], ["swimming", "dans l'eau", "in water"], ["riding", "en véhicule ou en selle", "riding or driving"]];
const SIM_BONDS_NOW = [["none", "", ""], ["hands", "mains attachées", "hands tied"], ["legs", "jambes entravées", "legs bound"], ["whole", "immobilisé", "immobilised"]];

function normalizeSimScene(s) {
  if(!s || typeof s !== "object") return null;
  let n = (v, a, b) => Math.round(simNum(v, a, b, 0));
  return {
    register: simOneOf(s.register, SIM_REGISTERS.map(r => r.id), "casual"), eyes: n(s.eyes, 0, 2), temp: n(s.temp, -2, 2), degrees: s.degrees === null || s.degrees === "" || !Number.isFinite(Number(s.degrees)) ? null : n(s.degrees, -90, 200), posture: simOneOf(s.posture, SIM_POSTURES.map(p => p[0]), "standing"),
    hands: n(s.hands, 0, 2), holding: simText(s.holding, 60), load: n(s.load, 0, 3), bound: simOneOf(s.bound, SIM_BONDS_NOW.map(b => b[0]), "none"), drunk: n(s.drunk, 0, 3), pain: n(s.pain, 0, 3), busy: simText(s.busy, 60),
    near: Array.isArray(s.near) ? s.near.map(p => simText(p, 60)).filter(Boolean).slice(0, 15) : null,
  };
}

function getSimSceneReadingPart() {
  return {
    text: simT(`- "scene" : TOUJOURS, l'état du héros à la FIN du passage : "register" ce que le lieu attend comme tenue (${SIM_REGISTERS.map(r => r.id).join(", ")}) ; "eyes" 0 seul ou avec un intime, 1 quelques personnes, 2 en public ; "temp" ressentie de -2 glacial à 2 brûlant ; "degrees" température réelle de l'air en °C là où il est, plausible selon la saison, l'heure, la météo, dedans ou dehors ; "posture" ${SIM_POSTURES.map(p => p[0]).join(", ")} ; "hands" mains occupées 0 à 2 et "holding" par quoi ; "load" charge portée 0 à 3 ; "bound" none, hands, legs ou whole (attaché, coincé) ; "drunk" ivresse ou drogue 0 à 3 ; "pain" douleur 0 à 3 ; "busy" ce qui accapare son esprit, en 2 à 6 mots, sinon "".`,
      `- "scene": ALWAYS, the hero's state at the END of the passage: "register" what clothes the place expects (${SIM_REGISTERS.map(r => r.id).join(", ")}); "eyes" 0 alone or with an intimate, 1 a few people, 2 in public; felt "temp" from -2 freezing to 2 burning; "degrees" real air temperature in °C where they are, plausible for the season, hour, weather, indoors or outdoors; "posture" ${SIM_POSTURES.map(p => p[0]).join(", ")}; "hands" busy 0 to 2 and "holding" what; "load" carried 0 to 3; "bound" none, hands, legs or whole (tied, stuck); "drunk" or drugged 0 to 3; "pain" 0 to 3; "busy" what occupies their mind, in 2 to 6 words, else "".`),
    shape: `"scene":{"register":"casual","eyes":1,"temp":0,"degrees":19,"posture":"standing","hands":0,"holding":"","load":0,"bound":"none","drunk":0,"pain":0,"busy":""}`,
  };
}

// {body: {v 0-100, why: [text]}, mind: {v, why}, hinder, load} — why, the heaviest first.
function getSimFree(sim, data, t) {
  let s = sim.scene || normalizeSimScene({}), values = getSimHeroValues(getSimTab(data, "<Hero>")?.content), ctx = getSimContext(data);
  let items = getBibleItems(data).filter(i => i.place !== "stored").map(i => ({...i, sheet: getSimThing(sim, i.name)})).filter(i => i.sheet);
  let carried = items.filter(i => i.place === "carried").reduce((n, i) => n + [0, 0.15, 1, 2.5][i.sheet.bulk], 0);
  let load = Math.max(s.load, Math.min(3, Math.floor(carried))), hinder = Math.min(4, items.filter(i => i.place === "worn").reduce((n, i) => n + i.sheet.hinder, 0));
  let hindering = items.filter(i => i.place === "worn" && i.sheet.hinder).sort((a, b) => b.sheet.hinder - a.sheet.hinder)[0]?.name || "", shape = getSimBody(sim, t);
  let sum = (list) => { list = list.filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]); return {v: simClamp(100 - list.reduce((n, x) => n + x[0], 0), 0, 100), why: list.map(x => x[1]).filter(Boolean)}; };
  let lack = k => sim.needs.filter(n => values[n.id] !== undefined && values[n.id] < n.low && n[k]).map(n => [(values[n.id] <= n.crit ? 9 : 5) * n[k], n.name.toLowerCase() + simT(" : manque", ": lacking")]);
  let body = sum([
    [{none: 0, hands: 55, legs: 60, whole: 95}[s.bound], simWord(SIM_BONDS_NOW, s.bound)], [s.hands * 14, s.hands ? (s.hands === 2 ? simT("deux mains prises", "both hands busy") : simT("une main prise", "one hand busy")) + (s.holding ? ` (${s.holding})` : "") : ""],
    [load * 12, simT("|chargé|lourdement chargé|écrasé par la charge", "|loaded|heavily loaded|crushed by the load").split("|")[load]], [hinder * 8, simT("gêné par : ", "hindered by: ") + hindering.toLowerCase()], [s.pain * 13, simT("douleur", "pain")], [s.drunk * 11, simT("ivresse", "drunkenness")],
    [{lying: 12, sitting: 4, crouching: 5}[s.posture] || 0, simWord(SIM_POSTURES, s.posture)], [shape && !shape.plain && shape.endurance < 20 ? 6 : 0, simT("peu de souffle", "short of breath")], ...lack("dice"),
  ]);
  let cause = getSimTopCauses(sim, t).find(c => c.d < 0)?.w || "";
  let mind = sum([
    [Math.max(0, 50 - sim.mood), simT("moral bas", "low mood") + (cause ? ` (${cause})` : "")], [Math.max(0, 40 - sim.will) * 0.6, simT("volonté usée", "worn willpower")], [s.drunk * 17, simT("ivresse", "drunkenness")], [s.pain * 9, simT("douleur", "pain")],
    [s.busy ? 14 : 0, s.busy], [Math.min(24, ctx.overdue * 8), simT("tâches en retard", "overdue duties")], [ctx.debt ? 8 : 0, simT("dettes", "debts")], ...lack("will"),
  ]);
  return {body, mind, hinder, load, hindering, shape, scene: s};
}
function getSimBodyFreeWord(f) { return f.scene.bound === "whole" ? simT("immobilisé", "immobilised") : getSimBand(f.body.v, [25, 50, 78], simT("très entravé|entravé|un peu gêné|libre", "very hampered|hampered|slightly hampered|free").split("|")); }
function getSimMindFreeWord(f) { return getSimBand(f.mind.v, [25, 50, 78], simT("saturé|préoccupé|un peu distrait|disponible", "overwhelmed|preoccupied|slightly distracted|clear").split("|")); }

// ── Before an action ──
function getSimFreeFateRule(data) {
  let sim = getLifeSim(), money = getSimMoney(data), f = getSimFree(sim, data, getSimNow(data));
  let far = getSimFarItems(sim, data).slice(0, 36).map(i => sanitizeFateText(i.name, 50)).join(", ");
  let state = [getSimBodyFreeWord(f), ...f.body.why].map(x => sanitizeFateText(x, 60)).join(", ");
  let deep = getSimCarried(sim, data).filter(i => i.where === "bag").slice(0, 20).map(i => sanitizeFateText(i.name, 50)).join(", ");
  return simT(` CORPS : le héros est ${simWord(SIM_POSTURES, f.scene.posture)}, ${state}. Ajoute ce que l'action exige : "hands" mains libres nécessaires (0, 1 ou 2 ; 0 s'il se sert de ce qu'il tient déjà, ou s'il commence par poser ce qu'il tient ou par se libérer), "move" (0 sur place, 1 marcher, 2 courir, grimper, se battre), "force" (true si elle demande de la force), "mind" (true si elle demande de la concentration), "cost" (somme à payer tout de suite, sinon 0), "missing" (objet indispensable et notable que le héros ne possède pas et ne trouverait pas ici, sinon "").${far ? ` Restés ailleurs, donc à écrire dans "missing" (nom exact) si l'action s'en sert ici, sauf si elle consiste d'abord à aller les chercher : ${far}.` : ""} ${deep ? ` Au fond d'un sac : ${deep}. Ajoute "dig" : true si l'action exige d'en sortir un alors que chaque seconde compte.` : ""} Ne compte rien de cela, ni l'allure, dans modifier.${money ? ` Argent : ${money.amount} ${money.unit}.` : ""}`,
    ` BODY: the hero is ${simWord(SIM_POSTURES, f.scene.posture)}, ${state}. Add what the action requires: "hands" free hands needed (0, 1 or 2; 0 if they use what they already hold, or first put down what they hold or free themselves), "move" (0 on the spot, 1 walk, 2 run, climb, fight), "force" (true if it needs strength), "mind" (true if it needs concentration), "cost" (sum to pay at once, else 0), "missing" (indispensable, notable object the hero does not own and would not find here, else "").${far ? ` Left elsewhere, so to be written in "missing" (exact name) if the action uses them here, unless it first goes to fetch them: ${far}.` : ""} ${deep ? ` Inside a bag: ${deep}. Add "dig": true if the action requires taking one out while every second counts.` : ""} Count none of this, nor looks, in modifier.${money ? ` Money: ${money.amount} ${money.unit}.` : ""}`);
}

// {blocked: reason or "", bonus, reasons}
function getSimFreeVerdict(sim, judged, data, t) {
  let j = judged || {}, f = getSimFree(sim, data, t), s = f.scene, money = getSimMoney(data), hands = Math.round(simNum(j.hands, 0, 2, 0)), move = Math.round(simNum(j.move, 0, 2, 0)), yes = v => v === true || v === "true";
  let no = blocked => ({blocked, bonus: 0, reasons: []}), cost = simNum(j.cost, 0, 1e9, 0), missing = simText(j.missing, 50);
  if(/^(none|aucune?|rien|non?|false|null|0)$/i.test(missing)) missing = "";
  if((s.bound === "whole" && (hands || move)) || (s.bound === "legs" && move)) return no(simT("Impossible : tu ne peux pas bouger.", "Impossible: you cannot move."));
  if(s.bound === "hands" && hands) return no(simT("Impossible : tes mains sont attachées.", "Impossible: your hands are tied."));
  if(hands > 2 - s.hands) return no(simT("Tes mains sont prises", "Your hands are busy") + (s.holding ? ` (${s.holding})` : "") + simT(" : pose d'abord ce que tu tiens.", ": first put down what you hold."));
  if(money && cost > money.amount) return no(simT(`Pas assez d'argent : ${cost} demandés, ${money.amount} ${money.unit} en poche.`, `Not enough money: ${cost} asked, ${money.amount} ${money.unit} left.`));
  let far = missing && getSimFarItems(sim, data).find(i => normalizeForMatch(i.name) === normalizeForMatch(missing));
  if(far) return no(simT(`Pas ici : ${far.name} est resté ailleurs (${getSimPlace(far.detail)}).`, `Not here: ${far.name} was left elsewhere (${getSimPlace(far.detail)}).`));
  if(missing && !getBibleItems(data).some(i => normalizeForMatch(i.name) === normalizeForMatch(missing))) return no(simT(`Tu n'as pas : ${missing}.`, `You do not have: ${missing}.`));
  let bonus = 0, reasons = [], add = (n, why) => { n = Math.round(n); if(n) { bonus += n; reasons.push(why + (n < 0 ? simT(" (plus dur)", " (harder)") : simT(" (plus facile)", " (easier)"))); } };
  let level = v => v < 20 ? -1 : v < 45 ? 0 : v < 70 ? 1 : 2;
  if(move === 2) {
    if(f.hinder) add(-Math.min(3, f.hinder), f.hindering.toLowerCase());
    if(f.load) add(-f.load, simT("chargé", "loaded"));
    if(f.shape) add(level(f.shape.endurance), simT("endurance", "endurance"));
    if(f.shape && !f.shape.plain && (f.shape.bmi < 16.5 || f.shape.fatness > 2.4)) add(-1, simT("corpulence", "build"));
  }
  if(yes(j.force) && f.shape) add(level(f.shape.muscle), simT("musculature", "muscles"));
  if(yes(j.dig) && getSimCarried(sim, data).some(i => i.where === "bag")) add(-2, simT("fouiller dans ton sac", "searching your bag"));
  if(move || hands || yes(j.force)) add(-s.pain, simT("douleur", "pain"));
  if(move || hands || yes(j.mind)) add(-s.drunk, simT("ivresse", "drunkenness"));
  if(yes(j.mind)) { let v = f.mind.v; if(v < 50) add(v < 25 ? -2 : -1, simT("esprit préoccupé", "preoccupied mind")); else if(v >= 90) add(1, simT("esprit clair", "clear mind")); }
  if(j.nature === "social" || (j.ask && j.ask !== "none")) {
    let l = getSimLooks(sim, data, t);
    if(l) {
      let npc = sim.npcs[simNpcKey(j.target)], taste = npc ? simNpcTaste(npc.name)[3](l) : 0;
      add(simClamp((l.style >= 66 ? 1 : l.style < 30 ? -1 : 0) + (l.suits < -0.2 ? -1 : 0) + taste, -2, 2), simT("ta tenue", "your outfit"));
    }
  }
  return {blocked: "", bonus: simClamp(bonus, -5, 4), reasons};
}

function getSimFreePrompt() {
  let sim = getLifeSim(), data = getNotebookDataForScope("bible");
  if(!sim.scene) return "";
  let f = getSimFree(sim, data, getSimNow(data));
  return simT("- Corps, maintenant : ", "- Body, now: ") + [simWord(SIM_POSTURES, f.scene.posture), getSimBodyFreeWord(f), ...f.body.why.slice(0, 4)].map(x => literal(x)).join(", ") + simT(" ; esprit : ", "; mind: ") + [getSimMindFreeWord(f), ...f.mind.why.slice(0, 2)].map(x => literal(x)).join(", ")
    + simT(". Tiens-en compte à chaque geste : une main prise ne sert pas à autre chose, on ne court pas chargé ou en talons comme en baskets, se lever ou poser un objet prend un instant.", ". Respect it in every gesture: a busy hand does nothing else, one does not run loaded or in heels as in trainers, standing up or putting something down takes a moment.");
}

// ── On screen ──
function setSimPosture(id) {
  let sim = getLifeSim();
  if(!sim.scene) return;
  sim.scene.posture = simOneOf(id, SIM_POSTURES.map(p => p[0]), "standing");
  requestSaveCurrentStory({debounceMs: 400});
  renderSimUi();
}
function getSimWhyFree(list) { return list.length ? escapeHtml(list.slice(0, 5).join(" · ")) : simT("Rien ne gêne.", "Nothing in the way."); }
function renderSimPosition(sim, data, t) {
  let title = `<h4>${simT("Position", "Position")}</h4>`;
  if(!sim.scene) return `<section>${title}<div class="simNote">${simT("Connue après le prochain passage de l'histoire.", "Known after the next passage of the story.")}</div></section>`;
  let f = getSimFree(sim, data, t), s = f.scene, bound = simWord(SIM_BONDS_NOW, s.bound);
  return `<section>${title}<label class="simField"><span>${simT("Le corps est", "The body is")}</span><span><select onchange="setSimPosture(this.value)">${simOptions(SIM_POSTURES.map(p => [p[0], simT(p[1], p[2])]), s.posture)}</select></span></label>
    ${bound ? `<div class="simLine isLate">${escapeHtml(bound)}</div>` : ""}${renderSimGauge(simT("Liberté de mouvement", "Freedom of movement"), f.body.v, getSimBodyFreeWord(f), getSimWhyFree(f.body.why), 25, 50)}</section>`;
}
