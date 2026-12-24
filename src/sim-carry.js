// Simulation: where the things on the hero are. Hands, pockets, bags, elsewhere on the body.
// Plain script loaded by index.html; its functions are global. Stored objects: src/sim-wardrobe.js.
//
// The Inventory of the Outfit page holds what the hero has on them, each object with its place
// between brackets at the end: "Couteau : rouillé (sac à dos)". When the place is missing or no longer
// possible (no pocket, bag left behind), getSimCarried() finds a plausible one without writing it.
// A bag that is put down keeps its content: moveSimBagContents() moves the lines with it.

const SIM_BAG_WORD = /\b(sacs?|sacoches?|besaces?|cartables?|valises?|valisettes?|pochettes?|mallettes?|cabas|musettes?|gibecieres?|bananes?|bags?|backpacks?|rucksacks?|satchels?|purses?|handbags?|suitcases?|briefcases?|pouch(?:es)?|totes?|knapsacks?)\b/;
const SIM_POCKET_WORD = /\b(poches?|pockets?)\b/;
const SIM_HAND_PLACE = /^(?:(?:en|a|dans|in|the|la|les|sa|ses|une|deux|both|their|one) )*(?:mains?|hands?)(?: (?:gauche|droite))?$|^(?:left|right) hand$/;
const SIM_BODY_PLACE = /\b(ceinture|ceinturon|cou|dos|epaules?|taille|poignets?|chevilles?|bottes?|cuisses?|bandouliere|fourreau|etui|holster|belt|neck|back|shoulders?|waist|wrists?|ankles?|boots?|thighs?|sling|sheath|scabbard)\b/;
const SIM_POCKETED = /\b(jeans?|pantalons?|shorts?|bermudas?|jogging|manteaux?|vestes?|vestons?|blousons?|parkas?|impermeables?|salopettes?|treillis|sweats?|hoodies?|gilets?|tabliers?|coats?|jackets?|trousers|pants|overalls|dungarees|raincoats?|blazers?|cargos?|aprons?)\b/;
const SIM_POCKET_MAX = 4;

function guessSimPockets(kind, name) { return kind === "clothes" && SIM_POCKETED.test(normalizeForMatch(name)); }
// Jeans and trousers have pockets whatever the AI says, unless the player unticks them (noPockets).
const SIM_ALWAYS_POCKETS = /\b(jeans?|pantalons?|trousers)\b/;
function hasSimPockets(sim, item) {
  let s = getSimThing(sim, item.name);
  return s ? s.pockets : guessSimPockets("clothes", item.name);
}
function simPlaceWords(text) { return normalizeForMatch(text).split(" ").filter(w => w.length > 2 && !["des", "les", "une", "the", "poche", "poches", "pocket", "pockets"].includes(w)); }

// The object of the list that a place speaks of ("sac à dos" -> "Sac à dos noir"), or null.
function findSimHolder(place, holders, needsWord) {
  let p = normalizeForMatch(place), words = simPlaceWords(place);
  if(!p) return null;
  let whole = holders.find(h => ` ${p} `.includes(` ${normalizeForMatch(h.name)} `));
  if(whole || (needsWord && !needsWord.test(p))) return whole || null;
  let best = null, score = 0;
  for(let h of holders) { let n = simPlaceWords(h.name).filter(w => words.includes(w)).length; if(n > score) { best = h; score = n; } }
  return best;
}

function isSimBag(sim, item) { let s = getSimThing(sim, item.name); return s ? s.kind === "bag" : SIM_BAG_WORD.test(normalizeForMatch(item.name)); }

// Does "holding" ("un couteau de cuisine") name this object?
function isSimHeld(name, holding) {
  let h = " " + normalizeForMatch(holding) + " ", n = normalizeForMatch(name), main = simPlaceWords(name)[0];
  return !!n && h.trim() !== "" && (h.includes(` ${n} `) || (!!main && h.includes(` ${main} `)));
}

// [{...item, where: "hand" | "pocket" | "bag" | "body" | "near", inside: name of the holder or place}]
function getSimCarried(sim, data) {
  let items = getBibleItems(data), worn = items.filter(i => i.place === "worn"), carried = items.filter(i => i.place === "carried");
  let pockets = worn.filter(i => hasSimPockets(sim, i)).map(i => ({name: i.name, n: 0}));
  let bags = [...worn, ...carried].filter(i => isSimBag(sim, i)), scene = sim.scene, hands = 0;
  let out = carried.map(item => ({...item, sheet: getSimThing(sim, item.name), written: getSimPlace(item.detail), where: "", inside: ""}));
  let put = (i, where, inside = "") => { i.where = where; i.inside = inside; return true; };
  // The scene knows what is in hand; the page only when the scene does not say.
  for(let i of out) if(scene?.hands && hands < 2 && isSimHeld(i.name, scene.holding)) { put(i, "hand"); hands++; }
  for(let i of out) if(!i.where && SIM_HAND_PLACE.test(normalizeForMatch(i.written)) && hands < (scene ? scene.hands : 2)) { put(i, "hand"); hands++; }
  let pocket = (i, p) => p && (i.sheet?.bulk || 0) === 0 && p.n < SIM_POCKET_MAX ? (p.n++, put(i, "pocket", p.name)) : false;
  let bagsFor = i => bags.filter(b => b.name !== i.name), bag = (i, b) => b && (i.sheet?.bulk || 0) < 3 ? put(i, "bag", b.name) : false;
  let rest = out.filter(i => !i.where && !(() => {
    let p = normalizeForMatch(i.written);
    if(!p) return false;
    if(SIM_POCKET_WORD.test(p) && !SIM_BAG_WORD.test(p)) return pocket(i, findSimHolder(p, pockets) || pockets.find(x => x.n < SIM_POCKET_MAX));
    if(bag(i, findSimHolder(p, bagsFor(i), SIM_BAG_WORD))) return true;
    return !SIM_BAG_WORD.test(p) && SIM_BODY_PLACE.test(p) && put(i, "body", i.written);
  })());
  for(let i of rest) {
    if(isSimBag(sim, i)) put(i, "body", simT("à l'épaule ou à la main", "on the shoulder or in hand"));
    // Pocket, else bag, else in hand. Too heavy, still without a sheet, or both hands full: beside them.
    else if(i.sheet && (pocket(i, pockets.find(x => x.n < SIM_POCKET_MAX)) || bag(i, bagsFor(i).find(b => b.place === "worn") || bagsFor(i)[0]))) continue;
    else if(i.sheet && i.sheet.bulk < 3 && hands < 2) { put(i, "hand"); i.fallback = true; hands++; }
    else put(i, "near");
  }
  return out;
}

function getSimCarryWord(i) {
  if(i.where === "hand") return simT("en main", "in hand");
  if(i.where === "pocket") return simT("poche : ", "pocket: ") + i.inside;
  if(i.where === "bag") return simT("dans : ", "inside: ") + i.inside;
  return i.where === "body" ? i.inside : simT("à côté de soi", "beside them");
}

// Where a stored object really is: the content of a bag is where the bag is.
// The same list is searched for every object stored: its bags are kept with it.
const simBagsCache = new WeakMap();
function getSimBags(sim, items) {
  let known = simBagsCache.get(items);
  if(!known || known.things !== sim.things || known.n !== sim.things.length) simBagsCache.set(items, known = {things: sim.things, n: sim.things.length, bags: items.filter(i => isSimBag(sim, i))});
  return known.bags;
}
function getSimStoredPlace(item, items, depth = 0) {
  let place = getSimPlace(item.detail), sim = getLifeSim();
  if(!place || depth > 3) return place;
  let bag = findSimHolder(place, getSimBags(sim, items).filter(i => i.name !== item.name), SIM_BAG_WORD);
  return !bag ? place : bag.place === "stored" ? getSimStoredPlace(bag, items, depth + 1) : "";
}

// ── Moving a line of the pages ──
function getSimItemName(text) { let {label, value} = splitBibleLine(text); return label || value.split(/ [—–] |[;(,]/)[0].replace(/ [+\-−]\d+$/, "").trim(); }

// label: "Inventory" or "Stored" to change title, "" to change only the place. Returns true when done.
function placeSimItem(data, name, label, place) {
  for(let tab of data.tabs) {
    if(!BIBLE_BASE_TRACKERS[tab.title] || !(tab.content || "").trim()) continue;
    let lines = tab.content.split("\n");
    // "Inventaire : clé ; couteau" becomes a list first.
    for(let i = lines.length - 1; i >= 0; i--) {
      let owner = lines[i].trim() && getLineTracker(tab.title, lines, i);
      if(owner && owner.tracker?.type === "item" && !owner.item && splitBibleLine(lines[i]).value.split(";").some(v => isSamePlace(getSimItemName(v), name))) openSimItemTitle(lines, i);
    }
    let at = lines.findIndex((l, i) => { let o = l.trim() && getLineTracker(tab.title, lines, i); return o && o.item && o.tracker?.type === "item" && isSamePlace(getSimItemName(l), name); });
    if(at < 0) continue;
    if(!label) { lines[at] = setSimPlace(lines[at], place); tab.content = lines.join("\n"); return true; }
    let end = at + 1;
    while(end < lines.length && lines[end].trim() && bibleIndent(lines[end]) > bibleIndent(lines[at])) end++;
    let block = lines.splice(at, end - at), level = bibleIndent(block[0]);
    tab.content = lines.join("\n");
    let outfit = getSimTab(data, "<Outfit>");
    outfit.content = addSimItemLines(outfit.content, "<Outfit>", label, [setSimPlace(block[0].trim(), place), ...block.slice(1).map(l => l.slice(level))]);
    return true;
  }
  return false;
}

// What each bag on the hero holds, before a reading is applied.
function getSimBagContents(sim, data) {
  let out = {};
  for(let i of getSimCarried(sim, data)) if(i.where === "bag") (out[normalizeForMatch(i.inside)] = out[normalizeForMatch(i.inside)] || []).push(i.name);
  return out;
}
// After it: a bag put down keeps its content, a bag taken back brings it along.
function moveSimBagContents(sim, data, before) {
  let items = getBibleItems(data), find = name => items.find(i => normalizeForMatch(i.name) === name);
  for(let [bagName, names] of Object.entries(before || {})) {
    let bag = find(bagName);
    if(bag?.place !== "stored") continue;
    let inHand = getSimCarried(sim, data).filter(i => i.where === "hand" && !i.fallback).map(i => i.name); // really held, not "in hand for want of a bag"
    for(let name of names) if(items.some(i => i.name === name && i.place === "carried") && !inHand.includes(name)) placeSimItem(data, name, "Stored", bag.name);
  }
  items = getBibleItems(data);
  let bags = items.filter(i => isSimBag(sim, i));
  for(let i of items.filter(i => i.place === "stored")) {
    let bag = findSimHolder(getSimPlace(i.detail), bags.filter(b => b.name !== i.name), SIM_BAG_WORD);
    if(bag && bag.place !== "stored") placeSimItem(data, i.name, "Inventory", bag.name);
  }
}

// ── Prompts ──
function listSimCarried(sim, data, clean) {
  let groups = {};
  for(let i of getSimCarried(sim, data)) (groups[getSimCarryWord(i)] = groups[getSimCarryWord(i)] || []).push(clean(i.name));
  return Object.entries(groups).map(([where, names]) => `${clean(where)} → ${names.join(", ")}`).join(" ; ");
}
function getSimCarryPrompt(sim, data) {
  let list = listSimCarried(sim, data, x => literal(x));
  if(!list) return "";
  return simT("- Sur le héros : ", "- On the hero: ") + list + simT(". Ce qui est en main sert aussitôt, une poche prend une seconde, fouiller un sac prend un instant et une main libre. Un sac posé ou perdu emporte son contenu. Ce qui est en poche ou dans un sac ne se voit pas.", ". What is in hand is ready, a pocket takes a second, searching a bag takes a moment and a free hand. A bag put down or lost takes its content with it. What is in a pocket or bag cannot be seen.");
}
function getSimCarryReadingText(sim, data) {
  let list = listSimCarried(sim, data, x => x);
  return simT(`- INVENTAIRE = ce que le héros a sur lui, hors vêtements portés. La place de chaque objet s'écrit entre parenthèses à la fin de sa ligne, et dans "place" de "moves" : (main), (poche du manteau), (nom du sac), (ceinture)… Le changer de place sur lui : "moves" vers le titre Inventaire avec la nouvelle "place". Un sac porté est un vêtement porté. Sac posé ou rangé : signale seulement le sac. Sac perdu, volé ou donné : signale aussi chaque objet parti avec lui.`,
    `- INVENTORY = what the hero has on them, apart from clothes worn. The place of each object is written between brackets at the end of its line, and in "place" of "moves": (hand), (coat pocket), (name of the bag), (belt)… To change its place on them: "moves" to the Inventory title with the new "place". A bag on the back or shoulder is worn. Bag put down or stored: report only the bag. Bag lost, stolen or given: also report each object gone with it.`)
    + (list ? simT(` En ce moment : ${list}.`, ` At the moment: ${list}.`) : "");
}

// ── Card ──
// value: "" (the app chooses) | "hand" | "pocket:Jean" | "bag:Sac à dos"
function moveSimCarried(key, value) {
  let same = i => normalizeForMatch(i.name).slice(0, 60) === key, [where, holder] = value.split(/:(.*)/s);
  if(isBibleBusy()) { alert(uiT("bible.busy")); renderSimCards(true); return; }
  let data = getNotebookDataForScope("bible"), sim = getLifeSim(), item = getSimCarried(sim, data).find(same);
  if(!item) return;
  if(where === "hand" && item.where !== "hand" && (sim.scene?.hands || 0) >= 2) { showStoryDriveNotice(simT("Tes deux mains sont prises.", "Both your hands are busy.")); renderSimCards(true); return; }
  changeBiblePagesByHand((title, text) => {
    let copy = {tabs: [{title, content: text}]};
    return placeSimItem(copy, item.name, "", {hand: simT("main", "hand"), pocket: simT("poche, ", "pocket, ") + holder, bag: holder}[where] || "") ? copy.tabs[0].content : text;
  });
  let s = sim.scene, held = item.where === "hand";
  if(s && held !== (where === "hand")) {
    if(held) { s.hands = Math.max(0, s.hands - 1); s.holding = s.holding.split(/ et | and |, /).filter(h => !isSimHeld(item.name, h)).join(", "); }
    else { s.hands++; s.holding = simText([s.holding, item.name].filter(Boolean).join(", "), 60); }
  }
  renderSimCards(true);
  requestSaveCurrentStory({debounceMs: 400});
}
function renderSimCarryChoice(item, key, sim, data) {
  let worn = getBibleItems(data).filter(i => i.place === "worn"), bags = getBibleItems(data).filter(i => i.place !== "stored" && i.name !== item.name && isSimBag(sim, i));
  let list = [["hand", simT("en main", "in hand")], ...worn.filter(i => hasSimPockets(sim, i)).map(i => ["pocket:" + i.name, simT("poche : ", "pocket: ") + i.name]), ...bags.map(b => ["bag:" + b.name, simT("dans : ", "inside: ") + b.name])];
  if((item.sheet?.bulk || 0) > 0) list = list.filter(([v]) => !v.startsWith("pocket"));
  if((item.sheet?.bulk || 0) > 2) list = list.filter(([v]) => !v.startsWith("bag"));
  let now = item.where === "hand" ? "hand" : ["pocket", "bag"].includes(item.where) ? item.where + ":" + item.inside : "";
  return `<select onchange="moveSimCarried('${key}',this.value)">${simOptions(list.map(([v, l]) => [escapeHtml(v), l]), escapeHtml(now), simT("au mieux", "wherever fits"))}</select>`;
}

function renderSimCarried(sim, data) {
  let list = getSimCarried(sim, data), items = getBibleItems(data), html = [], s = sim.scene;
  let group = (title, own, empty) => { if(own.length || empty) html.push(`<section><h4>${escapeHtml(title)}</h4>${own.map(i => renderSimThing(i.written && ["hand", "pocket", "bag", "body"].includes(i.where) ? {...i, detail: i.detail.replace(/\s*\([^()]*\)\s*$/, "")} : i, sim)).join("") || `<div class="simNote">${escapeHtml(empty)}</div>`}</section>`); };
  let held = list.filter(i => i.where === "hand");
  group(simT("En main", "In hand"), held, !s ? "" : s.hands ? s.holding || simT("Mains prises.", "Hands busy.") : simT("Mains libres.", "Hands free."));
  for(let p of [...new Set(list.filter(i => i.where === "pocket").map(i => i.inside))]) group(simT("Poche", "Pocket") + " · " + p, list.filter(i => i.where === "pocket" && i.inside === p));
  for(let b of items.filter(i => i.place !== "stored" && isSimBag(sim, i))) group(b.name, list.filter(i => i.where === "bag" && i.inside === b.name), simT("Vide.", "Empty."));
  for(let p of [...new Set(list.filter(i => i.where === "body").map(i => i.inside))]) group(p[0].toUpperCase() + p.slice(1), list.filter(i => i.where === "body" && i.inside === p));
  group(simT("À côté de toi", "Beside you"), list.filter(i => i.where === "near"));
  return html.join("");
}
