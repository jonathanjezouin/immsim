// Simulation: what can be seen of what the hero wears, and of the marks on their body.
// Plain script loaded by index.html; its functions are global. Sheets: src/sim-wear.js.
//
// Each piece has zones, a layer (0 on the skin ... 3 coat) and an opacity ("sheer"). Whatever is on a
// higher layer covers it, zone by zone. Nothing is stored: getSimSights() computes it from the sheets
// and the words of the page ("open", "soaked", "rolled-up sleeves"). The player may force a state ("seen").

const SIM_LAYERS = [["0", "sur la peau (sous-vêtement, bijou)", "on the skin (underwear, jewel)"], ["1", "tenue (haut, bas, robe)", "main (top, trousers, dress)"], ["2", "par-dessus (pull, veste, chaussures)", "over it (jumper, jacket, shoes)"], ["3", "extérieur (manteau)", "outer (coat)"]];
const SIM_SHEERS = [["0", "opaque", "opaque"], ["1", "fin, laisse deviner", "thin, lets one guess"], ["2", "transparent, ajouré", "see-through, openwork"]];
// From the least to the most visible. "partly": some zones are visible, others covered.
const SIM_SIGHTS = [["hidden", "caché", "hidden"], ["outline", "contours visibles", "outline showing"], ["guess", "devinable", "can be guessed"], ["almost", "presque visible, par transparence", "almost visible, through the fabric"], ["partly", "visible en partie", "partly visible"], ["visible", "visible", "visible"]];
const SIM_ZONE_WORDS = [
  ["face", /\b(visages?|faciale?|joues?|nez|narines?|septum|levres?|sourcils?|langue|menton|front|oreilles?|lobes?|cartilage|yeux|oeil|lunettes|monocle|masques?|face|facial|cheeks?|nose|nostrils?|lips?|eyebrows?|tongue|chin|forehead|ears?|earlobes?|earrings?|eyes?|glasses|masks?)\b/],
  ["neck", /\b(cou|nuque|(?<!soutien |soutiens )gorge|colliers?|pendentifs?|cravates?|echarpes?|foulards?|necks?|throat|necklaces?|pendants?|chokers?|ties?|scar(?:f|ves))\b/],
  ["hands", /\b(mains?|doigts?|poignets?|bagues?|alliances?|bracelets?|montres?|gants?|mitaines?|hands?|fingers?|wrists?|rings?|watch(?:es)?|gloves?|mittens?)\b/],
  ["arms", /\b(bras|avant bras|epaules?|coudes?|biceps|arms?|forearms?|shoulders?|elbows?)\b/],
  ["back", /\b(dos|omoplates?|colonne|reins|spine|back|shoulder blades?)\b/],
  ["chest", /\b(poitrine|seins?|torse|buste|tetons?|mamelons?|sternum|clavicules?|pectoraux|pectoral|soutiens? gorges?|brassieres?|bra|chest|breasts?|nipples?|collarbones?|bralettes?|broches?|brooch(?:es)?)\b/],
  ["belly", /\b(ventre|nombril|abdomen|flancs?|cotes|belly|navel|stomach|ribs?|midriff)\b/],
  ["hips", /\b(hanches?|fesses?|bassin|pubis|aine|sexe|intime|culottes?|slips?|strings?|boxers?|calecons?|ceintures?|hips?|buttocks?|groin|genitals?|pant(?:y|ies)|thongs?|belts?)\b/],
  ["legs", /\b(jambes?|cuisses?|mollets?|genoux?|collants?|bas (?:resille|nylon|de soie|noirs?)|jarretieres?|legs?|thighs?|calf|calves|knees?|tights|stockings?|garters?)\b/],
  ["feet", /\b(pieds?|chevilles?|orteils?|chaussettes?|foot|feet|ankles?|toes?|socks?)\b/],
  ["head", /\b(tete|crane|cheveux|bonnets?|chapeaux?|casquettes?|diademes?|barrettes?|head|scalp|hair|hats?|caps?|beanies?|tiaras?|hairpins?)\b/],
];
const SIM_UNDERWEAR = /\b(sous vetements?|culottes?|slips?|strings?|boxers?|calecons?|soutiens? gorges?|brassieres?|collants?|bas (?:resille|nylon|de soie|noirs?)|chaussettes?|lingerie|porte jarretelles|corsets?|bodys?|maillot de corps|underwear|undershirts?|pant(?:y|ies)|bra|bralettes?|briefs|thongs?|socks?|tights|stockings?|garters?)\b/;
const SIM_SEE_THROUGH = /\b(transparente?s?|dentelles?|voile|tulle|resille|mousseline|organza|ajouree?s?|crochet|see through|sheer|lace|mesh|fishnets?|chiffon|openwork)\b/;
const SIM_THIN = /\b(lin blanc|coton fin|tissu fin|soie fine|fine|leger blanc|semi transparente?|semi opaque|thin|flimsy)\b/;
const SIM_OUTERWEAR = /\b(manteaux?|parkas?|impermeables?|capes?|trenchs?|anoraks?|doudounes?|coats?|raincoats?|overcoats?|cloaks?)\b/;
const SIM_OVERWEAR = /\b(vestes?|vestons?|pulls?|gilets?|sweats?|blousons?|cardigans?|hoodies?|chandails?|jackets?|sweaters?|jumpers?|blazers?|waistcoats?|tabliers?|aprons?|armures?|armou?r)\b/;
const SIM_COVERING_ACCESSORY = /\b(gants?|mitaines?|chapeaux?|bonnets?|casquettes?|echarpes?|foulards?|cagoules?|masques?|voiles?|casques?|turbans?|capuches?|gloves?|mittens?|hats?|caps?|beanies?|scar(?:f|ves)|masks?|veils?|helmets?|hoods?|balaclavas?)\b/;
const SIM_OPEN = /\b(ouverte?s?|deboutonnee?s?|degrafee?s?|entrouverte?s?|open|unbuttoned|unzipped|undone)\b/;
const SIM_ROLLED = /\b(relevee?s?|retroussee?s?|remontee?s?|rolled up|pushed up|hitched up)\b/;
const SIM_SOAKED = /\b(trempee?s?|mouillee?s?|detrempee?s?|soaked|wet|drenched)\b/;

function guessSimZones(text) { let s = normalizeForMatch(text); return SIM_ZONE_WORDS.filter(([, re]) => re.test(s)).map(([id]) => id).slice(0, 3); }
function guessSimLayer(kind, name) {
  let s = normalizeForMatch(name);
  if(kind === "jewel") return 0;
  if(kind === "accessory" || kind === "bag") return 3;
  if(kind === "shoes") return 2;
  return SIM_UNDERWEAR.test(s) ? 0 : SIM_OUTERWEAR.test(s) ? 3 : SIM_OVERWEAR.test(s) ? 2 : 1;
}
function guessSimSheer(kind, name) { let s = normalizeForMatch(name); return kind !== "clothes" ? 0 : SIM_SEE_THROUGH.test(s) ? 2 : SIM_THIN.test(s) ? 1 : 0; }

// How much a covering piece takes away from what is under it: 0 nothing ... 4 all. "tight" = outlines only.
function getSimCoverLoss(cover, zone) {
  let text = normalizeForMatch(cover.detail);
  if(SIM_OPEN.test(text) && ["neck", "chest", "belly"].includes(zone)) return 0;
  if(SIM_ROLLED.test(text) && ["arms", "legs"].includes(zone)) return 0;
  let sheer = cover.sheet.sheer + (SIM_SOAKED.test(text) && cover.sheet.warmth <= 1 ? 1 : 0);
  return sheer >= 2 ? 1 : sheer === 1 ? 2 : cover.sheet.fit === "tight" ? 3 : 4;
}
function isSimCovering(w) { return ["clothes", "shoes"].includes(w.sheet.kind) || (w.sheet.kind === "accessory" && SIM_COVERING_ACCESSORY.test(normalizeForMatch(w.name))); }

// relief: a flat tattoo leaves no outline under a tight top, a ring or a seam does.
// Two pieces of the main layer on the same zone: the looser one is over the other.
function getSimSightOf(zones, layer, relief, covers, fit) {
  let loose = f => ["tight", "fitted", "loose"].indexOf(f), isOver = c => c.sheet.layer > layer || (layer === 1 && c.sheet.layer === 1 && !!fit && loose(c.sheet.fit) > loose(fit));
  let by = new Set(), ranks = zones.map(zone => {
    let over = covers.filter(c => isOver(c) && c.sheet.zones.includes(zone)), loss = over.reduce((n, c) => { let l = getSimCoverLoss(c, zone); if(l) by.add(c.name); return n + l; }, 0);
    let rank = Math.max(0, 4 - loss);
    return rank === 1 && !relief ? 0 : rank;
  });
  let best = Math.max(...ranks), worst = Math.min(...ranks);
  return {state: best === 4 ? (worst < 4 ? "partly" : "visible") : ["hidden", "outline", "guess", "almost"][best], by: [...by]};
}

// [{name, type: "item" | "mark", id, zones, state, by: names of what covers it}]; what has no known zone is left out.
// A minor hero: only what is plainly visible or hidden, and nothing about underwear or intimate zones.
function getSimSights(sim, data, t) {
  let minor = isSimHeroMinor(data), out = [];
  let worn = getBibleItems(data).filter(i => i.place === "worn").map(i => ({...i, sheet: getSimThing(sim, i.name)})).filter(w => w.sheet), covers = worn.filter(isSimCovering);
  let add = (o, zones, layer, relief, forced) => {
    if(!zones.length || (minor && (layer === 0 && o.kind === "clothes" || zones.some(z => ["chest", "hips"].includes(z)) && o.kind !== "clothes"))) return;
    let sight = forced ? {state: forced, by: []} : getSimSightOf(zones, layer, relief, covers.filter(c => c.name !== o.name), o.fit);
    if(minor && !["visible", "partly"].includes(sight.state)) sight.state = "hidden";
    out.push({...o, zones, ...sight});
  };
  for(let w of worn) if(w.sheet.kind !== "bag") add({name: w.name, type: "item", kind: w.sheet.kind, id: w.sheet.key, fit: w.sheet.kind === "clothes" ? w.sheet.fit : ""}, w.sheet.zones.length ? w.sheet.zones : guessSimZones(w.name), w.sheet.layer, true, w.sheet.seen);
  // On the belt, round the neck: carried on the body, under a coat or not.
  for(let i of getSimCarried(sim, data)) if(i.where === "body" && !isSimBag(sim, i)) add({name: i.name, type: "item", kind: "object", id: normalizeForMatch(i.name).slice(0, 60)}, guessSimZones(i.inside), 1, true, i.sheet?.seen);
  for(let m of getSimMarks(sim, t)) if(!["hair", "makeup", "shaving"].includes(m.kind)) add({name: m.name + (m.zone ? ` (${m.zone})` : ""), type: "mark", kind: m.kind, id: m.id}, guessSimZones(m.zone || m.name), -1, m.kind === "piercing", "");
  return out;
}
function describeSimSight(s) { return simWord(SIM_SIGHTS, s.state) + (s.by.length && s.state !== "visible" ? simT(" sous : ", " under: ") + s.by.join(", ") : ""); }

function getSimSightPrompt(sim, data, t) {
  let sights = getSimSights(sim, data, t), group = state => sights.filter(s => s.state === state).map(s => literal(s.name + (s.by.length && state !== "hidden" ? simT(" sous ", " under ") + s.by.join(", ") : ""))).join(" ; ");
  let parts = [["partly", "en partie visible : ", "partly visible: "], ["almost", "presque visible par transparence : ", "almost visible through the fabric: "], ["guess", "se devine seulement : ", "can only be guessed: "], ["outline", "contours sous le tissu : ", "outline under the fabric: "], ["hidden", "CACHÉ : ", "HIDDEN: "]]
    .map(([state, fr, en]) => { let list = group(state); return list && simT(fr, en) + list; }).filter(Boolean);
  if(!parts.length) return "";
  return simT("- Ce qui se voit du héros : ", "- What can be seen of the hero: ") + parts.join(" — ") + simT(". Le reste de ce qu'il porte est visible. Personne ne voit, ne remarque ni ne commente ce qui est caché, sauf si la scène le découvre (se déshabiller, se pencher, être fouillé) ou si la personne le sait déjà ; ce qui se devine reste incertain pour les autres.", ". The rest of what they wear is visible. Nobody sees, notices or comments on what is hidden, unless the scene uncovers it (undressing, bending, being searched) or the person already knows; what is only guessed stays uncertain to others.");
}
