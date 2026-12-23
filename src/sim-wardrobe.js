// Simulation: the wardrobe the hero starts with, and where things are.
// Plain script loaded by index.html; its functions are global. Sheets and looks: src/sim-wear.js.
//
// After that every new object must be bought, received or found, so the hero gets a believable
// set of clothes once: 15 to 30 pieces with their sheets, and a few important objects.
// A stored object is written "Manteau : neuf (placard de la chambre)": the place is between
// brackets at the end. The reading says which places are at hand (scene.near); what is
// elsewhere cannot be worn or used. An object without a known place is never blocked.

const SIM_WARDROBE_MIN = 15, SIM_WARDROBE_MAX = 30, SIM_WARDROBE_OBJECTS = 6;

// ── Places ──
function getSimPlace(text) {
  let place = (text || "").match(/\(([^()]{2,60})\)\s*$/)?.[1].trim() || "";
  let isState = getSimCondition(place) < 0 || /^(presque |tres |almost |very )?(neuf|neuve|neufs|neuves|new|propres?|clean|impeccables?)$/.test(normalizeForMatch(place));
  return isState ? "" : place; // "(tachée)" is not a place
}
function setSimPlace(text, place) {
  text = (text || "").trimEnd();
  if(getSimPlace(text)) text = text.replace(/\s*\([^()]*\)\s*$/, "").replace(/\s*:$/, "");
  place = simText(place, 50).replace(/[();:|]/g, " ").replace(/\s+/g, " ").trim();
  return !place ? text : text + (splitBibleLine(text).label ? " " : " : ") + `(${place})`;
}
function getSimPlaces(data) {
  let out = [], items = getBibleItems(data);
  for(let i of items) if(i.place === "stored") { let p = getSimStoredPlace(i, items); if(p && !out.some(x => isSamePlace(x, p))) out.push(p); }
  return out.slice(0, 15);
}
function isSamePlace(a, b) { return normalizeForMatch(a) === normalizeForMatch(b); }
// near: places at hand, null = unknown
function isSimReachable(item, near, items) {
  let place = item.place === "stored" && getSimStoredPlace(item, items);
  return !place || !near || near.some(p => { let a = normalizeForMatch(p), b = normalizeForMatch(place); return !!a && (` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `)); });
}
function getSimFarItems(sim, data) { let items = getBibleItems(data); return items.filter(i => !isSimReachable(i, sim.scene?.near, items)); }

function getSimPlacesReadingPart(data) {
  let places = getSimPlaces(data);
  return {
    text: simT(`- "place" dans "moves" : quand un objet est rangé ou posé quelque part, le lieu en 2 à 5 mots (placard de la chambre, panier à linge, casier du travail) ; un objet rangé ailleurs garde sa ligne : "to" = le titre Rangé et "place" = le nouveau lieu. Un objet nouveau rangé s'écrit « Nom : état (lieu) ». Ne crée pas une deuxième ligne pour un objet qui existe déjà.`,
      `- "place" in "moves": when an object is stored or put down somewhere, the place in 2 to 5 words (bedroom closet, laundry basket, work locker); an object stored elsewhere: "to" = the Stored title and "place" = the new place. A new stored object is written "Name: state (place)". Do not create a second line for an object that already exists.`)
      + (places.length ? simT(`\n- "near" : les lieux de rangement que le héros peut toucher à la FIN du passage ; "reached" : ceux qu'il a pu atteindre PENDANT le passage. Noms exacts, parmi : ${places.join(" ; ")}. [] si aucun.`, `\n- "near": the storage places the hero can touch at the END of the passage; "reached": those they could reach DURING the passage. Exact names, among: ${places.join("; ")}. [] if none.`) : "") + "\n" + getSimCarryReadingText(getLifeSim(), data),
    shape: places.length ? `"near":[],"reached":[]` : "",
  };
}

// For the story: what is at hand here.
function getSimPlacesPrompt(sim, data) {
  let near = sim.scene?.near, far = getSimFarItems(sim, data);
  if(!near || !far.length) return "";
  return simT("- Rangements à portée ici : ", "- Storage at hand here: ") + (near.map(p => literal(p)).join(" ; ") || simT("aucun", "none"))
    + simT(". Tout ce qui est rangé ailleurs y reste : impossible à mettre, montrer ou utiliser sans aller le chercher.", ". Everything stored elsewhere stays there: impossible to wear, show or use without going to fetch it.");
}

// ── The AI writes the wardrobe: one short line per piece, so that a cut answer is still usable ──
const SIM_WARDROBE_COLUMNS = ["name", "kind", "state", "where", "zones", "fit", "registers", "warmth", "comfort", "hinder", "bulk", "quality", "brand", "price", "layer", "sheer"], SIM_WARDROBE_NEEDED = 14; // the last two may be missing: guessed from the name

// more: names already written by a first answer that was cut. add: for a story already begun.
function getSimWardrobePrompt(data, storyText, {extra = "", more = [], add = false} = {}) {
  let page = t => hideSimGuesses(getSimTab(data, t)?.content || "").trim(), money = getSimMoney(data), minor = isSimHeroMinor(data);
  let ids = l => l.map(x => x[0]).join(", "), owned = [...getBibleItems(data).map(i => i.name), ...more];
  let registers = SIM_REGISTERS.map(r => `${r.id} (${simT(r.fr, r.en)})`).join(", ");
  let sources = `${simT("PRÉSENTATION", "OVERVIEW")} :\n${literal((storyOverviewEl.value || "").trim())}\n\n${simT("HÉROS", "HERO")} :\n${literal(page("<Hero>"))}\n\n${simT("VIE", "LIFE")} :\n${literal(page("<Life>"))}\n\n${simT("MONDE", "WORLD")} :\n${literal(page("<World>"))}\n\n${simT("HISTOIRE RÉCENTE", "RECENT STORY")} :\n${literal(capNewEventsForBible(stripBibleUpdateMarkers(storyText)))}`;
  return simT(`Tu établis ce que possède le héros d'une histoire interactive${add ? ", déjà commencée" : " au moment où elle commence"}. Ensuite il devra acheter ou trouver chaque chose nouvelle : la liste doit donc être crédible et complète.

${sources}

RÈGLES
- De ${SIM_WARDROBE_MIN} à ${SIM_WARDROBE_MAX} pièces à porter en tout : vêtements du quotidien, travail ou études, sport, nuit, sortie, froid ou pluie, chaussures, sous-vêtements (une seule ligne), sac, accessoires, bijoux. Puis 3 à ${SIM_WARDROBE_OBJECTS} objets importants dans sa vie (téléphone, clés, outil de travail, vélo… selon l'époque et le monde).
- Tout découle du héros : âge, corps, traits, métier, revenus, habitudes, climat, époque, monde. Quelqu'un de coquet a plus de choix, quelqu'un de pauvre des pièces usées et bon marché. La plupart des pièces sont ordinaires ; une ou deux ont une histoire (jamais portée, trop serrée, héritée). Rien de magique ni de luxueux sans raison.
- Si sa situation l'en prive (prisonnier, naufragé, fugitif…), écris seulement les quelques choses qu'il a vraiment.${minor ? "\n- Le héros est mineur : uniquement des tenues ordinaires de son âge." : ""}
- ${add ? "N'écris PAS ce qu'il a déjà. Tout est rangé quelque part : jamais worn ni carried." : "Respecte à la lettre ce que l'histoire dit qu'il porte ou transporte ; sinon choisis une tenue adaptée à la scène."}
- Lieux de rangement réalistes et peu nombreux (2 à 6), toujours écrits de la même façon : placard de la chambre, panier à linge, entrée, casier du travail…
${owned.length ? `- Déjà écrit, à ne pas répéter : ${owned.map(n => literal(n)).join(" ; ")}\n` : ""}${extra ? `- Demande du joueur : ${literal(extra)}\n` : ""}
FORMAT : une ligne par chose, 16 colonnes séparées par |, sans titre ni commentaire. Les mots anglais ci-dessous sont des codes à garder tels quels ; écris le reste en français. Termine par une ligne FIN.
nom précis et court (coupe, matière, couleur) | sorte : ${ids(SIM_KINDS)} | état (neuf, propre, usé…) | où : worn, carried ou le lieu de rangement | zones couvertes (bijou, accessoire : où il se porte) : ${ids(SIM_ZONES)} ou - | coupe : ${ids(SIM_FITS)} | convient pour : ${registers} ou - | chaleur 0-4 | confort -2 à 2 | gêne pour bouger 0-3 | encombrement 0-3 | qualité 0-4 | marque ou - | prix neuf${money?.unit ? ` en ${literal(money.unit)}` : ""} | couche : 0 sur la peau, 1 tenue, 2 par-dessus, 3 manteau | tissu : 0 opaque, 1 laisse deviner, 2 transparent
Exemple :
Jean droit bleu | clothes | usé | placard de la chambre | hips,legs | fitted | casual,outdoor | 2 | 1 | 0 | 0 | 2 | - | 45 | 1 | 0`,
  `You list what the hero of an interactive story owns${add ? ", the story having already begun" : " as it begins"}. Afterwards they will have to buy or find anything new: the list must be believable and complete.

${sources}

RULES
- From ${SIM_WARDROBE_MIN} to ${SIM_WARDROBE_MAX} wearable pieces in all: everyday clothes, work or school, sport, night, going out, cold or rain, shoes, underwear (one line), bag, accessories, jewels. Then 3 to ${SIM_WARDROBE_OBJECTS} objects that matter in their life (phone, keys, work tool, bike… depending on the era and world).
- Everything follows from the hero: age, body, traits, job, income, habits, climate, era, world. Someone stylish has more choice, someone poor has worn, cheap pieces. Most pieces are ordinary; one or two have a story (never worn, too tight, inherited). Nothing magical or luxurious without a reason.
- If their situation deprives them (prisoner, castaway, fugitive…), write only the few things they really have.${minor ? "\n- The hero is a minor: only ordinary clothes for their age." : ""}
- ${add ? "Do NOT write what they already have. Everything is stored somewhere: never worn nor carried." : "Respect to the letter what the story says they wear or carry; else choose clothes suited to the scene."}
- Realistic storage places, few of them (2 to 6), always written the same way: bedroom closet, laundry basket, hallway, work locker…
${owned.length ? `- Already written, not to be repeated: ${owned.map(n => literal(n)).join("; ")}\n` : ""}${extra ? `- The player asks: ${literal(extra)}\n` : ""}
FORMAT: one line per thing, 16 columns separated by |, no title, no comment. End with a line END.
precise, short name (cut, material, colour) | kind: ${ids(SIM_KINDS)} | state (new, clean, worn…) | where: worn, carried or the storage place | covered zones (jewel, accessory: where worn): ${ids(SIM_ZONES)} or - | fit: ${ids(SIM_FITS)} | suitable for: ${registers} or - | warmth 0-4 | comfort -2 to 2 | hinders movement 0-3 | bulk 0-3 | quality 0-4 | brand or - | price new${money?.unit ? ` in ${literal(money.unit)}` : ""} | layer: 0 on the skin, 1 main, 2 over it, 3 coat | fabric: 0 opaque, 1 lets one guess, 2 see-through
Example:
Straight blue jeans | clothes | worn | bedroom closet | hips,legs | fitted | casual,outdoor | 2 | 1 | 0 | 0 | 2 | - | 45 | 1 | 0`);
}

// Answer -> {rows: [{name, state, where, sheet}], done}. Lines that are cut or wrong are left out.
function parseSimWardrobe(text) {
  let rows = [], clean = v => (v || "").replace(/[*`();:|]/g, " ").replace(/\s+/g, " ").trim(), num = v => Number((v || "").replace(/\s/g, "").replace(",", ".").match(/-?\d+(\.\d+)?/)?.[0] ?? NaN);
  for(let line of (text || "").split("\n")) {
    let cells = line.trim().replace(/^[|\-•*]\s*/, "").replace(/^\d+[.)]\s+/, "").split("|").map(c => c.trim());
    if(cells.length < SIM_WARDROBE_NEEDED) continue;
    let d = Object.fromEntries(SIM_WARDROBE_COLUMNS.map((c, i) => [c, /^[-–—]$/.test(cells[i] ?? "-") ? "" : cells[i]]));
    let plain = v => clean(v).replace(/\s*(^|\s)[+−-]\d+\b/g, "").trim(); // no numeric effect
    let name = plain(d.name.split(/ [—–] |,/)[0]).slice(0, 60).trim();
    if(!name || !SIM_KINDS.some(k => k[0] === d.kind)) continue;
    let list = v => v.split(/[\s,;]+/).filter(Boolean);
    let sheet = normalizeSimThing({name, kind: d.kind, zones: list(d.zones), fit: d.fit, registers: list(d.registers), brand: clean(d.brand),
      ...Object.fromEntries(["warmth", "comfort", "hinder", "bulk", "quality", "layer", "sheer"].map(k => [k, Number.isFinite(num(d[k])) ? num(d[k]) : undefined])), price: num(d.price) || 0});
    if(sheet.key && !rows.some(r => r.sheet.key === sheet.key)) rows.push({name, state: plain(d.state).slice(0, 60).trim(), where: clean(d.where).slice(0, 50), sheet});
  }
  return {rows, done: /(^|\n)\W*(FIN|END)\W*$/i.test((text || "").trim())};
}

// Returns the rows, or null when stopped by the player. An empty list = no usable answer.
async function askSimWardrobe(data, storyText, options, isStale) {
  let rows = [];
  for(let n = 0; n < 2; n++) {
    let reply;
    try { reply = await askBibleReader(getSimWardrobePrompt(data, storyText, {...options, more: rows.map(r => r.name)}), "wardrobe"); }
    catch(e) { logIgnoredError(e, "askSimWardrobe"); reply = {stopped: "error"}; }
    if(isStale() || reply.stopped === "user") return null;
    if(reply.stopped === "silent") break;
    let answer = parseSimWardrobe(reply.text);
    rows.push(...answer.rows.filter(r => !rows.some(x => x.sheet.key === r.sheet.key)));
    if(rows.length && (answer.done || rows.length >= SIM_WARDROBE_MIN)) break; // else cut, or nothing usable: once more
  }
  let objects = 0, pieces = 0;
  return rows.filter(r => r.sheet.kind === "object" ? ++objects <= SIM_WARDROBE_OBJECTS : ++pieces <= SIM_WARDROBE_MAX);
}

// Writes the rows on the pages (worn, carried and stored: Outfit) and their sheets.
function writeSimWardrobe(data, rows, add) {
  let sim = getLifeSim(), outfit = getSimTab(data, "<Outfit>"), kept = getSimInventoryLines(outfit.content), owned = getBibleItems(data).map(i => normalizeForMatch(i.name));
  let is = (r, re) => re.test(normalizeForMatch(r.where)), worn = r => !add && is(r, /^(worn|wearing|porte|portee|sur lui|sur elle)$/), carried = r => is(r, /^(carried|sur soi|transporte)$/);
  let line = (r, place) => `${r.name}${r.state || place ? " : " : ""}${[r.state, place && `(${place})`].filter(Boolean).join(" ")}`;
  let fresh = rows.filter(r => !owned.includes(normalizeForMatch(r.name)));
  for(let r of rows) sim.things = [...sim.things.filter(x => x.key !== r.sheet.key), r.sheet];
  sim.things = sim.things.slice(-150);
  let pocket = [], stored = [], on = [];
  let inventory = isBibleTracked("<Outfit>", "Inventory"), carriedLines = () => [...pocket.map(r => line(r)), ...kept];
  for(let r of fresh) (worn(r) ? on : carried(r) && inventory && !add ? pocket : stored).push(r);
  let place = r => worn(r) || carried(r) || is(r, /^(worn|wearing|porte|portee)$/) ? "" : r.where;
  if(!add) {
    let state = Math.min(0, ...on.map(r => getSimCondition(r.state)));
    outfit.content = [simT("Tenue portée :", "Wearing now:") + (on.length ? "" : simT(" aucun", " none")), ...on.map(r => "  " + line(r)), "  " + simT("État : ", "Condition: ") + (state ? simT("défraîchi", "worn") : simT("propre", "clean")),
      ...(inventory || kept.length ? ["  " + simT("Inventaire :", "Inventory:") + (carriedLines().length ? "" : simT(" aucun", " none")), ...carriedLines().map(l => "    " + l)] : []),
      "  " + simT("Rangé :", "Stored:") + (stored.length ? "" : simT(" aucun", " none")), ...stored.map(r => "    " + line(r, place(r)))].join("\n");
  } else outfit.content = addSimItemLines(outfit.content, "<Outfit>", "Stored", stored.map(r => line(r, place(r))));
  sim.wardrobe = true;
}
// The objects on the hero, as written. A wardrobe made again keeps them.
function getSimInventoryLines(content) {
  let lines = (content || "").split("\n"), at = lines.findIndex(l => canonicalBibleLabel(splitBibleLine(l).label) === "Inventory");
  if(at < 0) return [];
  openSimItemTitle(lines, at);
  let end = at + 1, level = bibleIndent(lines[at]);
  while(end < lines.length && (!lines[end].trim() || bibleIndent(lines[end]) > level)) end++;
  return lines.slice(at + 1, end).filter(l => l.trim()).map(l => l.trim());
}
// "Rangé : robe ; manteau" becomes a title with one object per line. Returns their indentation.
function openSimItemTitle(lines, at) {
  let {head, value} = splitBibleLine(lines[at]), indent = bibleIndent(lines[at]) + 2;
  if(value) {
    lines[at] = head.trimEnd();
    if(!window.BibleLang.isNone(value) && !window.BibleLang.isUnknown(value)) lines.splice(at + 1, 0, ...value.split(";").map(v => v.trim()).filter(Boolean).map(v => " ".repeat(indent) + v));
  }
  return indent;
}
// Adds objects under a title of a page, which is created or opened when needed.
function addSimItemLines(content, page, label, items) {
  if(!items.length) return content;
  let lines = (content || "").trimEnd().split("\n"), at = lines.findIndex(l => canonicalBibleLabel(splitBibleLine(l).label) === label);
  if(at < 0) at = lines.push("  " + simT(window.BibleLang.LABELS_FR[label] + " :", label + ":")) - 1;
  let indent = openSimItemTitle(lines, at);
  let next = lines.slice(at + 1).find(l => l.trim());
  if(next && bibleIndent(next) > bibleIndent(lines[at])) indent = bibleIndent(next);
  lines.splice(at + 1, 0, ...items.map(i => " ".repeat(indent) + i));
  return lines.join("\n");
}

function dropSimClothes(data) {
  let outfit = getSimTab(data, "<Outfit>"), kept = getSimInventoryLines(outfit.content);
  outfit.content = kept.length ? addSimItemLines("", "<Outfit>", "Inventory", kept).trimStart() : "";
}

// By hand. An empty page is written; a story begun before the wardrobes gets one added, once.
async function makeSimWardrobe(extra, again) {
  if(window.currentlyGenerating || isBibleBusy()) { alert(uiT("bible.busy")); return; }
  saveNotepadEditorToActiveTab();
  let sim = getLifeSim(), storyId = window.currentStoryId, epoch = window.bibleUpdateEpoch, storyText = storySoFarEl.value;
  let stale = () => window.currentStoryId !== storyId || window.bibleUpdateEpoch !== epoch;
  let empty = () => again || !(getSimTab(getNotebookDataForScope("bible"), "<Outfit>")?.content || "").trim();
  if(!empty() && sim.wardrobe) return;
  setBiblePanelBusy(true);
  try {
    let rows = await queueBibleReading(async () => {
      setBibleReadingBusy(["<Outfit>"], true);
      try {
        let data = simClone(getNotebookDataForScope("bible"));
        if(again) dropSimClothes(data);
        return await askSimWardrobe(data, storyText, {extra, add: !empty()}, stale);
      } finally { if(window.currentStoryId === storyId) setBibleReadingBusy(["<Outfit>"], false); }
    });
    if(stale() || rows === null) return;
    if(!Array.isArray(rows) || !rows.length) { if(!window.userStoppedBible) alert(uiT("bible.readingFailed")); return; }
    syncOpenBiblePage();
    let data = getNotebookDataForScope("bible"), add = !empty(), before = Object.fromEntries(data.tabs.map(t => [t.title, t.content || ""]));
    if(again) dropSimClothes(data);
    writeSimWardrobe(data, rows, add);
    for(let tab of data.tabs) if(tab.content !== before[tab.title]) { tab.lastEditedTime = Date.now(); noteBibleTabChanged(tab, before[tab.title]); }
    let content = getSimTab(data, "<Outfit>").content;
    if(!add) {
      advanceBibleCursorToEnd("<Outfit>", storyText);
      if(window.lastBibleReading) delete window.lastBibleReading.pages["<Outfit>"];
      window.lastBiblePageCreation = {title: "<Outfit>", content};
    }
    setNotebookDataForScope("bible", data);
    requestSaveCurrentStory({debounceMs: 400});
  } finally {
    setBiblePanelBusy(false);
    showBiblePagesAfterChange();
    setBiblePanelBusy(false);
  }
}
