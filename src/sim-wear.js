// Simulation: clothes and objects. Sheets, purchase and resale, how the outfit suits the scene.
// Plain script loaded by index.html; its functions are global. Page lines: src/bible-items.js.
//
// The pages say WHAT is owned and where; sim.things holds a sheet per object name (zones hidden,
// fit, occasions, quality, price...), written once by the reading, corrected by the player.
// Nothing enters the pages without a source told by the story (sim "trades"), nor without money.

const SIM_REGISTERS = [
  // id | fr | en | bare skin accepted | registers close to it
  ["home", "chez soi", "at home", 4.5, ["night", "casual", "sport"]], ["casual", "quotidien", "everyday", 2.5, ["outdoor", "work", "party", "sport"]],
  ["work", "travail", "work", 0.6, ["formal", "casual"]], ["formal", "cérémonie", "formal", 1.5, ["party", "work"]],
  ["party", "fête", "party", 3, ["formal", "casual"]], ["sport", "sport", "sport", 4, ["outdoor", "casual"]],
  ["beach", "plage, piscine", "beach, pool", 5, ["sport"]], ["outdoor", "plein air", "outdoors", 2.5, ["casual", "sport"]],
  ["night", "nuit", "night", 4.5, ["home"]], ["intimate", "intimité, bain", "intimacy, bath", 99, ["home", "night", "beach"]],
].map(r => ({id: r[0], fr: r[1], en: r[2], bare: r[3], near: r[4]}));
const SIM_ZONES = [["head", "tête", "head", 0], ["face", "visage", "face", 0], ["neck", "cou", "neck", 0], ["chest", "poitrine", "chest", 3], ["belly", "ventre", "belly", 1.5], ["back", "dos", "back", 1], ["arms", "bras", "arms", 0.5], ["hands", "mains", "hands", 0], ["hips", "bassin", "hips", 5], ["legs", "jambes", "legs", 1.5], ["feet", "pieds", "feet", 0]];
const SIM_KINDS = [["clothes", "vêtement", "clothes"], ["shoes", "chaussures", "shoes"], ["jewel", "bijou", "jewel"], ["accessory", "accessoire", "accessory"], ["bag", "sac", "bag"], ["object", "objet", "object"]];
const SIM_FITS = [["loose", "ample", "loose"], ["fitted", "ajusté", "fitted"], ["tight", "moulant", "tight"]];
const SIM_QUALITY = [["0", "médiocre", "poor"], ["1", "ordinaire", "ordinary"], ["2", "correcte", "decent"], ["3", "belle", "fine"], ["4", "luxe", "luxury"]];
const SIM_SOURCES = ["buy", "sell", "gift", "found", "made", "stolen", "borrowed", "own"];
// What each kind of look-related feeling weighs for whom.
const SIM_LOOK_TRAITS = {
  proud: {stylish: 1.8, pride: 1.3, recognition: 1.3, careless_looks: 0.2, effacement: 0.6},
  odd: {stylish: 1.4, fear_ridicule: 1.7, recognition: 1.3, careless_looks: 0.3, rebellion: 0.3, casualness: 0.6, composure: 0.7},
  bare: {modest: 1.9, unashamed: 0.2, fear_ridicule: 1.3, body_shame: 1.5, audacity: 0.6},
  body: {body_shame: 2.2, unashamed: 0.3, stylish: 1.2, careless_looks: 0.4},
  shown: {unashamed: 1.6, stylish: 1.3, modest: 0, body_shame: 0.2},
  brand: {brands: 1, sober: 0},
};

function simWord(list, id) { let r = list.find(x => String(x[0]) === String(id)); return r ? simT(r[1], r[2]) : ""; }
function simRegister(id) { return SIM_REGISTERS.find(r => r.id === id) || null; }

// ── Sheets ──
function normalizeSimThing(d) {
  let ids = (v, all) => (Array.isArray(v) ? v : []).filter(x => all.includes(x)).filter((x, i, l) => l.indexOf(x) === i), num = (v, a, b, f) => Math.round(simNum(v ?? NaN, a, b, f));
  let kind = simOneOf(d.kind, SIM_KINDS.map(k => k[0]), "object");
  return {
    key: normalizeForMatch(d.key || d.name).slice(0, 60), kind, zones: ids(d.zones, SIM_ZONES.map(z => z[0])), fit: simOneOf(d.fit, ["loose", "fitted", "tight"], "fitted"),
    registers: ids(d.registers, SIM_REGISTERS.map(r => r.id)), warmth: num(d.warmth, 0, 4, 1), comfort: num(d.comfort, -2, 2, 0), hinder: num(d.hinder, 0, 3, 0),
    layer: num(d.layer === "" ? null : d.layer, 0, 3, guessSimLayer(kind, d.key || d.name)), sheer: num(d.sheer === "" ? null : d.sheer, 0, 2, guessSimSheer(kind, d.key || d.name)), seen: simOneOf(d.seen, SIM_SIGHTS.map(s => s[0]), ""), // src/sim-visible.js
    bulk: num(d.bulk, 0, 3, 0), quality: num(d.quality, 0, 4, 1), brand: simText(d.brand, 30), pockets: d.noPockets === true ? false : kind === "clothes" && SIM_ALWAYS_POCKETS.test(normalizeForMatch(d.key || d.name)) ? true : typeof d.pockets === "boolean" ? d.pockets : guessSimPockets(kind, d.key || d.name), ...(d.noPockets === true ? {noPockets: true} : {}), price: Math.round(simNum(d.price, 0, 1e9, 0) * 100) / 100,
  };
}
function normalizeSimThings(list) { let out = []; for(let d of list.map(normalizeSimThing).reverse()) if(d.key && !out.some(x => x.key === d.key)) out.push(d); return out.slice(0, 150).reverse(); }
function getSimThing(sim, name) { let k = normalizeForMatch(name).slice(0, 60); return sim.things.find(x => x.key === k) || null; }

// New, worn, dirty, torn... from the words written on the page. -2 to 1.
function getSimCondition(text) {
  let s = normalizeForMatch(text), has = re => re.test(s);
  if(has(/dechir|troue|en lambeaux|ruine|casse|\btorn\b|ripped|ruined|broken/)) return -2;
  if(has(/\bsales?\b|tache|boue|trempe|mouille|\busee?s?\b|\bused\b|froiss|sueur|dirty|stain|mud|soaked|\bwet\b|worn out|worn|rumpled|sweat/)) return -1;
  return has(/neuf|neuve|impeccable|repasse|\bnew\b|spotless|pristine/) ? 1 : 0;
}
// What a buyer would really give.
function getSimResale(thing, detail) {
  if(!thing?.price) return 0;
  let v = thing.price * (thing.quality >= 4 ? 0.75 : thing.brand || thing.kind === "jewel" ? 0.6 : 0.4) * {"-2": 0.2, "-1": 0.6, "0": 1, "1": 1.25}[getSimCondition(detail)];
  return v >= 20 ? Math.round(v) : Math.round(v * 10) / 10;
}

function getSimMoney(data) {
  let life = getSimTab(data, "<Life>")?.content || "", value = lifeLineValue(life, "Money");
  if(!value || window.BibleLang.isUnknown(value) || !isBibleTracked("<Life>", "Money")) return null; // not followed: nothing to check
  let piece = getNumberPieces("amount", value)[0];
  return piece ? {amount: piece.num, unit: piece.after.split(/[\s,(]/)[0]} : window.BibleLang.isNone(value) ? {amount: 0, unit: ""} : null;
}

// ── Purchase, resale, other sources ──
// Runs before the changes of a reading are applied: takes out of the answer what the hero cannot
// have, and turns purchases and sales into money. Returns {refused: [text for the player], names, bags: their content}.
function prepareSimTrades(data, sent, answer, passage) {
  let sim = getLifeSim(), told = getSimNarrated(passage), refused = [], names = [];
  let trades = (Array.isArray(answer.sim?.trades) ? answer.sim.trades : []).filter(x => x && SIM_SOURCES.includes(x.how) && simText(x.what, 60) && isQuoteInPassage(x.quote, told)).slice(0, 10);
  let life = sent.find(p => p.title === "<Life>");
  let owned = getBibleItems(data), plain = normalizeForMatch, bags = getSimBagContents(sim, data);
  let same = (a, b) => { a = plain(a); b = plain(b); if(!a || !b) return false; return a === b || ` ${a} `.includes(` ${b} `) || ` ${b} `.includes(` ${a} `) || a.split(" ").some(w => w.length > 4 && b.split(" ").includes(w)); };
  let isOwned = name => owned.some(o => plain(o.name) === plain(name));
  // Lines of the pages by id, with their list.
  let owner = id => {
    let page = sent.find(p => BIBLE_LINE_PREFIX[p.title] === (id ?? "").toString().trim().toUpperCase()[0]), i = parseInt((id ?? "").toString().trim().slice(1)) - 1;
    if(!page) return null;
    let texts = page.content.split("\n");
    return texts[i] === undefined ? null : {title: page.title, text: texts[i], ...getLineTracker(page.title, texts, i)};
  };
  let nameOf = l => { let {label, value} = splitBibleLine(l); return label || value.split(/ [—–] |[;(,]/)[0].trim(); };
  let namesIn = v => window.BibleLang.isNone(v) || window.BibleLang.isUnknown(v) ? [] : v.split(";").map(s => s.split(/ [—–] |[(,]/)[0].trim()).filter(Boolean);

  // What is stored out of reach stays there.
  let before = getLifeSim().scene?.near, now = answer.sim?.scene?.near ?? answer.sim?.near, some = v => Array.isArray(v) ? v : [];
  // Without a full answer, nobody knows where the hero went: nothing is refused.
  let near = Array.isArray(now) && Array.isArray(answer.sim?.reached) ? [...some(before), ...now, ...answer.sim.reached].map(String) : null;
  let isStored = o => o?.tracker?.type === "item" && o.tracker.base && o.tracker.name === "Stored";
  let far = name => { let i = owned.find(x => plain(x.name) === plain(name)); return i && !isSimReachable(i, near, owned) ? getSimPlace(i.detail) : ""; };
  let leftThere = name => { let place = far(name); if(!place) return false; names.push(`${name} (${place})`); refused.push(simT(`${name} : resté ailleurs (${place}).`, `${name}: left elsewhere (${place}).`)); return true; };
  let storedLine = name => {
    let page = sent.find(p => p.title === "<Outfit>"), texts = page ? page.content.split("\n") : [];
    let i = texts.findIndex((l, k) => { if(!l.trim() || plain(nameOf(l)) !== plain(name)) return false; let o = getLineTracker("<Outfit>", texts, k); return o.item && isStored(o); });
    return i < 0 ? "" : "O" + (i + 1);
  };
  answer.moves = answer.moves.filter(m => {
    let from = owner(m.id), to = (m.to ?? "").toString().trim() && owner(m.to);
    if(!to || !isStored(from)) return true;
    return !leftThere(nameOf(from.text));
  });
  // An object that is already owned is not a new one: "adds" becomes a move.
  answer.adds = answer.adds.filter(add => {
    let o = owner(add.after), lines = (add.text ?? "").toString().split("\n").filter(l => l.trim());
    if(o?.tracker?.type !== "item" || isStored(o) || lines.length !== 1) return true;
    let name = nameOf(lines[0]), id = storedLine(name);
    if(!id) return true;
    if(!leftThere(name) && !answer.moves.some(m => (m.id ?? "").toString().trim().toUpperCase() === id)) answer.moves.push({id, to: add.after, quote: add.quote});
    return false;
  });
  if(!life) return {refused, names, bags}; // a page read alone: no money, nothing more to check
  let money = getSimMoney(data), left = money ? money.amount : Infinity, moneyId = "";
  life.content.split("\n").forEach((l, i) => { if(!moneyId && canonicalBibleLabel(splitBibleLine(l).label) === "Money") moneyId = "L" + (i + 1); });
  let paid = [], dead = [], price = x => simNum(x.price, 0, 1e9, 0), sum = n => (Math.round(n * 100) / 100).toString().replace(".", simT(",", ".")) + (money?.unit ? " " + money.unit : "");
  let refuse = (name, why) => { names.push(name); refused.push(`${name} : ${why}`); };
  let verdicts = new Map();
  let judge = tr => {
    if(verdicts.has(tr)) return verdicts.get(tr);
    let ok = true;
    if(tr.how === "buy") {
      if(price(tr) > left) { ok = false; dead.push(-price(tr)); refuse(simText(tr.what, 60), simT(`pas assez d'argent (${sum(price(tr))} demandés, ${sum(left)} en poche).`, `not enough money (${sum(price(tr))} asked, ${sum(left)} left).`)); }
      else { left -= price(tr); if(price(tr)) paid.push({change: -price(tr), quote: tr.quote}); }
    } else if(tr.how === "own" && simNum(tr.value, 0, 4, 2) > 1) { ok = false; refuse(simText(tr.what, 60), simT("rien ne dit d'où vient cet objet de valeur.", "nothing tells where this valuable object comes from.")); }
    verdicts.set(tr, ok);
    return ok;
  };
  // Sales first: they bring the money of a purchase made in the same scene.
  for(let tr of trades.filter(x => x.how === "sell")) {
    let item = owned.find(o => plain(o.name) === plain(tr.what)) || owned.find(o => same(o.name, tr.what));
    if(!item) { dead.push(price(tr)); refuse(simText(tr.what, 60), simT("tu ne le possèdes pas, rien n'est vendu.", "you do not own it, nothing is sold.")); continue; }
    left += price(tr);
    if(price(tr)) paid.push({change: price(tr), quote: tr.quote});
    // The object leaves the pages even if the reading forgot to say so.
    for(let p of sent) p.content.split("\n").forEach((l, i, texts) => {
      let id = BIBLE_LINE_PREFIX[p.title] + (i + 1), o = l.trim() && getLineTracker(p.title, texts, i);
      if(o?.item && o.tracker?.type === "item" && plain(nameOf(l)) === plain(item.name) && !answer.moves.some(m => (m.id ?? "").toString().toUpperCase() === id && !m.to)) answer.moves.push({id, to: "", quote: tr.quote});
    });
  }
  let sources = trades.filter(x => x.how !== "sell"), used = new Set();
  let allowed = name => {
    if(!name || isOwned(name)) return true;
    let tr = sources.find(x => plain(x.what) === plain(name)) || sources.find(x => same(x.what, name));
    if(!tr) { refuse(name, simT("l'histoire ne dit pas comment tu l'as obtenu.", "the story does not tell how you got it.")); return false; }
    used.add(tr);
    return judge(tr);
  };
  answer.adds = answer.adds.filter(add => {
    let o = owner(add.after), lines = (add.text ?? "").toString().split("\n").filter(l => l.trim());
    let first = lines.length && findBibleTracker(o?.title || `<${add.page}>`, splitBibleLine(lines[0]).label);
    if(first && first.type !== "item") return true;
    if(!first && (o?.tracker?.type !== "item" || (o.title === "<Outfit>" && !o.item && canonicalBibleLabel(splitBibleLine(o.text).label) === "Condition"))) return true;
    let top = Math.min(...lines.map(bibleIndent));
    let wanted = first ? [...namesIn(splitBibleLine(lines[0]).value), ...lines.slice(1).map(nameOf)] : lines.filter(l => bibleIndent(l) === top).map(nameOf);
    return wanted.map(allowed).every(Boolean);
  });
  answer.edits = answer.edits.filter(e => {
    let o = owner(e.id);
    if(o?.tracker?.type !== "item" || o.item) return true;
    let value = splitBibleLine(o.text).value, had = namesIn(value).map(plain);
    let line = splitBibleLine(o.text), taken = isStored(o) ? [] : namesIn(e.new || "").filter(n => !had.includes(plain(n)) && storedLine(n));
    if(line.label && taken.some(leftThere)) return false;
    for(let n of taken) if(!answer.moves.some(m => (m.id ?? "").toString().trim().toUpperCase() === storedLine(n))) answer.moves.push({id: storedLine(n), to: "", quote: e.quote});
    let next = e.old ? value.replace(e.old.toString(), (e.new ?? "").toString()) : value + "; " + (e.new ?? "");
    return namesIn(next).filter(n => !had.some(h => h === plain(n) || h.includes(plain(n)) || plain(n).includes(h))).map(allowed).every(Boolean);
  });
  for(let tr of sources) if(!used.has(tr) && tr.how === "buy") judge(tr); // paid, even if the object was not written
  // One movement of money each: the reading may have reported them too.
  let done = [...paid.map(p => p.change), ...dead], all = [paid.reduce((n, p) => n + p.change, 0), dead.reduce((n, p) => n + p, 0)].filter(Boolean);
  if(done.length) {
    let isMoney = x => (x.id ?? "").toString().trim().toUpperCase() === moneyId;
    answer.changes = answer.changes.filter(c => !isMoney(c) || ![...done, ...all].some(d => Math.abs(d - Number(c.change)) < 0.005));
    answer.edits = answer.edits.filter(e => !isMoney(e));
    if(money && moneyId) answer.changes.push(...paid.map(p => ({id: moneyId, name: "", ...p})));
  }
  for(let tr of trades) if(tr.how === "buy" && verdicts.get(tr)) { let thing = getSimThing(sim, tr.what); if(thing && price(tr)) thing.price = price(tr); }
  return {refused, names, bags};
}

// The sheets are long to describe: asked only when an object has none, or may be new.
function getSimWearReadingPart(data, passage) {
  let sim = getLifeSim(), missing = [...new Set(getBibleItems(data).map(i => i.name))].filter(n => !getSimThing(sim, n)).slice(0, 8), money = getSimMoney(data);
  let sheets = missing.length || mayBringNewThing(passage);
  return {
    text: simT(`- "trades" : OBLIGATOIRE pour tout objet qui entre dans les pages ou en sort par une vente, sinon il est refusé. "what" le nom écrit sur la page ; "how" : buy, sell, gift, found, made, stolen, borrowed, ou own (affaire banale qu'il avait forcément déjà) ; "price" la somme payée ou reçue (si elle n'est pas dite, le prix courant dans ce monde${money?.unit ? `, en ${money.unit}` : ""}) ; "value" de 0 (babiole) à 4 (luxe). Ne répète pas cette somme dans "changes".${sheets ? `
- "sheets" : la fiche de chaque objet nouveau${missing.length ? ` et de : ${missing.join(" ; ")}` : ""}. "name" exact ; "kind" ${SIM_KINDS.map(k => k[0]).join(", ")} ; "zones" couvertes (bijou, accessoire : où il se porte) parmi ${SIM_ZONES.map(z => z[0]).join(", ")} ; "fit" loose, fitted, tight ; "layer" 0 sur la peau (sous-vêtement, bijou), 1 tenue, 2 par-dessus (pull, veste), 3 manteau ; "sheer" 0 opaque, 1 laisse deviner, 2 transparent ; "registers" où cela convient : ${SIM_REGISTERS.map(r => `${r.id} (${r.fr})`).join(", ")} ; "warmth" 0 à 4 ; "comfort" -2 à 2 ; "hinder" gêne pour bouger 0 à 3 ; "bulk" encombrement 0 à 3 ; "quality" 0 à 4 ; "pockets" true si ce vêtement a des poches ; "brand" si l'histoire la donne ; "price" neuf. Sans "quote".` : ""}
- L'état écrit d'un vêtement porté dit aussi ce qui change ce qu'on voit, tant que cela dure : ouvert, déboutonné, manches relevées, trempé.`,
      `- "trades": REQUIRED for any object entering the pages, or leaving them by a sale, else it is refused. "what" the name written on the page; "how": buy, sell, gift, found, made, stolen, borrowed, or own (a trifle they surely had already); "price" the sum paid or received (if not told, the usual price in this world${money?.unit ? `, in ${money.unit}` : ""}); "value" from 0 (trinket) to 4 (luxury). Do not repeat this sum in "changes".${sheets ? `
- "sheets": the sheet of each new object${missing.length ? ` and of: ${missing.join("; ")}` : ""}. Exact "name"; "kind" ${SIM_KINDS.map(k => k[0]).join(", ")}; covered "zones" (jewel, accessory: where it is worn) among ${SIM_ZONES.map(z => z[0]).join(", ")}; "fit" loose, fitted, tight; "layer" 0 on the skin (underwear, jewel), 1 main, 2 over it (jumper, jacket), 3 coat; "sheer" 0 opaque, 1 lets one guess, 2 see-through; "registers" where it is suitable: ${SIM_REGISTERS.map(r => r.id).join(", ")}; "warmth" 0 to 4; "comfort" -2 to 2; "hinder" to movement 0 to 3; "bulk" 0 to 3; "quality" 0 to 4; "pockets" true if this garment has pockets; "brand" if the story gives it; "price" when new. No "quote".` : ""}
- The written state of a worn garment also says what changes what can be seen, as long as it lasts: open, unbuttoned, sleeves rolled up, soaked.`),
    shape: `"trades":[{"what":"…","how":"buy","price":20,"value":1,"quote":"…"}]${sheets ? `,"sheets":[{"name":"…","kind":"clothes","zones":["chest","belly","back"],"fit":"fitted","layer":1,"sheer":0,"registers":["casual"],"warmth":1,"comfort":0,"hinder":0,"bulk":0,"quality":1,"pockets":false,"brand":"","price":20}]` : ""}`,
  };
}
function applySimSheets(sim, sheets, data) {
  let here = getBibleItems(data).map(i => normalizeForMatch(i.name).slice(0, 60));
  for(let d of (Array.isArray(sheets) ? sheets : []).filter(x => x && typeof x === "object").slice(0, 16)) {
    let thing = normalizeSimThing({...d, key: ""});
    if(here.includes(thing.key) && !getSimThing(sim, thing.key)) sim.things.push(thing);
  }
  if(sim.things.length > 150) sim.things = [...sim.things.filter(x => !here.includes(x.key)).slice(-60), ...sim.things.filter(x => here.includes(x.key))].slice(-150);
}

// ── How the outfit suits the scene ──
// null when unknown (no scene yet, or a worn piece without a sheet).
// {suits -1..1, excess (bare skin beyond what is accepted), style 0..100, cold -1|0|1, good, bad: zones, ...}
function getSimLooks(sim, data, t) {
  let scene = sim.scene, reg = simRegister(scene?.register);
  if(!reg) return null;
  let items = getBibleItems(data).filter(i => i.place === "worn"), worn = items.map(i => ({...i, sheet: getSimThing(sim, i.name)}));
  let none = window.BibleLang.isNone(lifeLineValue(getSimTab(data, "<Outfit>")?.content || "", "Wearing now"));
  if((!worn.length && !none) || worn.some(w => !w.sheet)) return null;
  let minor = isSimHeroMinor(data), main = worn.filter(w => ["clothes", "shoes"].includes(w.sheet.kind)), avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0;
  // Lace or underwear alone does not dress like a plain garment.
  let covers = w => w.sheet.sheer === 2 ? 0.3 : w.sheet.sheer === 1 ? 0.8 : w.sheet.layer === 0 ? 0.7 : 1, cover = z => Math.max(0, ...main.filter(w => w.sheet.zones.includes(z)).map(covers));
  let hidden = new Set(main.filter(w => w.sheet.sheer < 2).flatMap(w => w.sheet.zones)), sights = getSimSights(sim, data, t), isSeen = w => { let s = sights.find(x => x.type === "item" && x.id === w.sheet.key); return !s || ["visible", "partly"].includes(s.state); };
  let bare = SIM_ZONES.reduce((n, z) => n + (z[0] === "chest" && sim.hero.gender === "m" ? 0.5 : z[3]) * (1 - cover(z[0])), 0);
  let excess = Math.max(0, bare - reg.bare);
  let suits = avg(main.map(w => !w.sheet.registers.length || w.sheet.registers.includes(reg.id) ? 1 : w.sheet.registers.some(r => reg.near.includes(r)) ? 0.3 : -1));
  suits = simClamp(suits - excess * 0.3, -1, 1);
  let pairs = [], dressed = worn.filter(w => w.sheet.registers.length);
  dressed.forEach((a, i) => dressed.slice(i + 1).forEach(b => pairs.push(a.sheet.registers.some(r => b.sheet.registers.includes(r)) ? 1 : -1)));
  let condition = !main.length ? 0 : Math.min(...main.filter(isSeen).map(w => getSimCondition(w.detail)), 1);
  let good = [], bad = [], body = !minor && getSimBody(sim, t), tight = new Set(main.filter(w => w.sheet.fit === "tight").flatMap(w => w.sheet.zones));
  if(body && !body.plain) for(let z of body.zones) {
    if(hidden.has(z.id) && !tight.has(z.id)) continue;
    if(z.look > 0.5) good.push(z); else if(z.soft > 0.9 && tight.has(z.id)) bad.push(z);
  }
  let extras = worn.filter(w => ["jewel", "accessory"].includes(w.sheet.kind) && w.sheet.quality >= 2 && isSeen(w)).length + (getSimMarks(sim, t).some(m => m.kind === "makeup" && !m.state) ? 1 : 0);
  let style = main.length ? simClamp(45 + 12 * avg(pairs) + 14 * suits + 6 * (avg(main.map(w => w.sheet.quality)) - 1.5) + 9 * condition + 4 * Math.min(2, good.length) - 5 * Math.min(2, bad.length) + 3 * Math.min(2, extras), 0, 100) : 20;
  let warmth = main.length ? Math.max(...main.map(w => w.sheet.warmth)) : 0, need = 2 - (scene.temp || 0);
  return {
    reg, worn, minor, suits, excess, style, condition, spoiled: main.filter(w => isSeen(w) && getSimCondition(w.detail) < 0), good, bad, cold: warmth - need <= -2 ? -1 : warmth - need >= 2 && scene.temp > 0 ? 1 : 0,
    comfort: worn.reduce((n, w) => n + w.sheet.comfort, 0), hinder: Math.min(4, worn.reduce((n, w) => n + w.sheet.hinder, 0)), brand: worn.find(w => w.sheet.brand && w.sheet.quality >= 3 && isSeen(w))?.sheet.brand || "",
    painful: worn.filter(w => w.sheet.comfort < 0).sort((a, b) => a.sheet.comfort - b.sheet.comfort)[0]?.name || "",
  };
}
function getSimStyleWord(v) { return getSimBand(v, [25, 42, 58, 74], simT("négligé|quelconque|soigné|élégant|remarquable", "sloppy|unremarkable|neat|elegant|striking").split("|")); }
function getSimSuitWord(l) { return l.excess > 1.5 ? simT("trop dévêtu pour l'endroit", "too bare for this place") : l.suits > 0.5 ? simT("adapté", "suitable") : l.suits > -0.2 ? simT("un peu décalé", "slightly off") : simT("déplacé", "out of place"); }

// A feeling about one's looks: traits change its strength, a hidden trait stays unnamed.
function simFeelLooks(sim, t, base, kind, why) {
  let open = 1, secret = 1, table = SIM_LOOK_TRAITS[kind];
  for(let tr of sim.hero.traits) {
    let k = table[tr.id];
    if(k === undefined) continue;
    if(base < 0 && k > 1 && tr.stance === "accept") k = 1 + (k - 1) / 2;
    if(tr.state === "hidden" || tr.state === "suspected") secret *= k; else open *= k;
  }
  simFeelMood(sim, t, base * open, why);
  if(secret !== 1) { let d = base * open * (secret - 1); simFeelMood(sim, t, d, simSomethingElse(d)); }
}

// Once per scene: same place, same eyes, same clothes bring nothing new.
function applySimLooks(sim, data, minutes, t) {
  let l = getSimLooks(sim, data, t);
  if(!l) return;
  let hours = Math.min(6, minutes / 60);
  if(l.comfort < -1) simFeelMood(sim, t, -Math.min(3, hours * 0.5 * -l.comfort), simT("mal à l'aise dans : ", "uncomfortable in: ") + l.painful.toLowerCase());
  if(l.cold) simFeelMood(sim, t, -Math.min(3, hours * 1.5), l.cold < 0 ? simT("trop peu couvert", "not dressed warmly enough") : simT("trop couvert", "dressed too warmly"));
  let eyes = sim.scene.eyes, key = [l.reg.id, eyes, l.excess.toFixed(1), l.condition, ...l.worn.map(w => w.sheet.key)].join("|").slice(0, 400);
  if(key === sim.lookKey) return;
  sim.lookKey = key;
  if(!eyes) return;
  let k = eyes === 2 ? 1.5 : 1, habit = () => simHabit(sim, "looks", t);
  if(l.suits < -0.2) simFeelLooks(sim, t, 3.5 * k * l.suits, "odd", simT("ta tenue déplacée", "your out-of-place outfit"));
  else if(l.style >= 62) simFeelLooks(sim, t, (l.style - 50) / 9 * k * habit(), "proud", simT("bien habillé", "well dressed"));
  if(l.reg.id !== "intimate") {
    // Modesty also suffers from what is accepted by all: a swimsuit at the beach.
    let modest = sim.hero.traits.some(x => ["modest", "body_shame"].includes(x.id)), felt = l.excess + (modest && l.reg.bare >= 4 && l.reg.id !== "home" && l.reg.id !== "night" ? 1.2 : 0);
    if(felt > 0.8) simFeelLooks(sim, t, -Math.min(9, 1.8 * felt) * k, "bare", simT("te sentir exposé", "feeling exposed"));
  }
  if(l.bad.length) simFeelLooks(sim, t, -1.2 * l.bad.length, "body", simT("ce que ta tenue souligne", "what your outfit underlines"));
  if(l.good.length && !l.excess && l.suits > 0) simFeelLooks(sim, t, 1.2 * Math.min(2, l.good.length) * habit(), "shown", simT("ton corps mis en valeur", "your body shown to advantage"));
  if(sim.hero.traits.some(x => x.id === "brands")) {
    if(l.brand) simFeelLooks(sim, t, 3 * k * simHabit(sim, "brand:" + l.brand, t), "brand", l.brand);
    else simFeelLooks(sim, t, -1, "brand", simT("rien de marque sur toi", "no fine brand on you"));
  }
}

// ── People's taste: light version, always the same for one name ──
const SIM_TASTES = [
  ["sober", "sobre", "sober", l => l.brand || l.excess > 0.5 ? -1 : l.suits > 0.3 ? 1 : 0], ["elegant", "élégant", "elegant", l => l.style >= 62 ? 1 : l.style < 42 ? -1 : 0],
  ["relaxed", "décontracté", "relaxed", l => l.reg.id !== "formal" && l.style >= 74 ? -1 : l.suits > 0 ? 1 : 0], ["bold", "audacieux", "bold", l => l.excess > 0.3 || l.style >= 70 ? 1 : l.style < 50 ? -1 : 0],
  ["sporty", "sportif", "sporty", l => l.worn.some(w => w.sheet.registers.includes("sport")) ? 1 : 0], ["indifferent", "indifférent à l'allure", "indifferent to looks", () => 0],
];
function simNpcTaste(name) { let n = 7; for(let c of simNpcKey(name)) n = (n * 31 + c.charCodeAt(0)) % 100003; return SIM_TASTES[n % SIM_TASTES.length]; }

// ── Prompts ──
function getSimWearPrompt(people) {
  let sim = getLifeSim(), data = getNotebookDataForScope("bible"), t = getSimNow(data), l = getSimLooks(sim, data, t), money = getSimMoney(data), out = [];
  if(l) {
    let parts = [getSimSuitWord(l), simT("allure ", "looks ") + getSimStyleWord(l.style)];
    if(l.condition < 0) parts.push(l.condition < -1 ? simT("abîmée", "damaged") : simT("défraîchie", "worn or dirty"));
    if(l.good.length) parts.push(simT("met en valeur : ", "flatters: ") + l.good.map(z => simT(z.fr, z.en)).join(", "));
    if(l.bad.length) parts.push(simT("souligne sans flatter : ", "underlines without flattering: ") + l.bad.map(z => simT(z.fr, z.en)).join(", "));
    if(l.cold) parts.push(l.cold < 0 ? simT("il a froid", "they are cold") : simT("il a trop chaud", "they are too hot"));
    if(l.painful) parts.push(simT("gêné par : ", "bothered by: ") + literal(l.painful));
    out.push(simT(`- Tenue du héros dans ce lieu (${l.reg.fr}) : `, `- The hero's outfit in this place (${l.reg.en}): `) + parts.join(" ; ") + (sim.scene.eyes ? simT(". Les témoins peuvent réagir, chacun à sa façon ; la beauté dépend de qui regarde.", ". Witnesses may react, each in their way; beauty depends on who looks.") : simT(". Personne ne regarde.", ". Nobody is watching.")));
    let views = people.map(n => { let k = simNpcTaste(n.name), v = k[3](l); return v ? `${literal(n.name)} (${simT(k[1], k[2])}) : ${v > 0 ? simT("apprécie", "likes it") : simT("n'aime pas", "dislikes it")}` : ""; }).filter(Boolean);
    if(views.length && sim.scene.eyes) out.push(simT("- Avis sur sa tenue, à laisser deviner : ", "- Opinion of the outfit, to be hinted at: ") + views.join(" ; ") + ".");
  }
  let sights = getSimSightPrompt(sim, data, t);
  if(sights) out.push(sights);
  out.push(simT("- Séduction et regards sur le corps : uniquement entre adultes.", "- Attraction and looks at the body: only between adults.") + (isSimHeroMinor(data) ? simT(" Le héros est mineur : aucune remarque sur son attrait ou sa peau nue.", " The hero is a minor: no remark on their attractiveness or bare skin.") : ""));
  out.push((money ? simT(`- Argent disponible : ${money.amount} ${money.unit}. `, `- Money available: ${money.amount} ${money.unit}. `) : "- ") + simT("Tout se paie : annonce les prix, le vendeur refuse s'il manque un sou, aucun crédit ni cadeau de complaisance. Le héros n'a QUE les objets de la bible ; un objet nouveau doit être acheté, reçu, trouvé, fabriqué ou volé dans la scène, de façon crédible.", "Everything is paid for: state prices, the seller refuses if a penny is missing, no credit nor convenient gift. The hero has ONLY the objects of the bible; a new object must be bought, received, found, made or stolen in the scene, credibly."));
  let carry = getSimCarryPrompt(sim, data);
  if(carry) out.push(carry);
  let action = normalizeForMatch((window.lastFate?.action || "") + " " + (window.storySoFarEl?.value || "").slice(-600));
  if(/\b(vend\w*|revend\w*|vente|troque\w*|gage|sell\w*|sold|pawn\w*|resell\w*)\b/.test(action)) {
    let values = getBibleItems(data).map(i => ({i, v: getSimResale(getSimThing(sim, i.name), i.detail)})).filter(x => x.v).slice(0, 12).map(x => `${literal(x.i.name)} ≈ ${x.v}`);
    if(values.length) out.push(simT("- Ce qu'un acheteur donnerait vraiment (il commence plus bas) : ", "- What a buyer would really give (they start lower): ") + values.join(" ; ") + ".");
  }
  let places = getSimPlacesPrompt(sim, data);
  if(places) out.push(places);
  if(sim.denied.length) out.push(simT("- À CORRIGER avec naturel : finalement, le héros n'a PAS ", "- TO CORRECT naturally: in the end, the hero does NOT have ") + sim.denied.map(n => literal(n)).join(", ") + simT(" (trop cher, sans origine crédible ou resté ailleurs).", " (too expensive, no credible origin, or left elsewhere)."));
  return out.join("\n");
}

// ── Body card (Outfit page) ──
function completeSimWardrobe() {
  let extra = prompt(uiT("misc.bibleOptionalPrompt"));
  if(extra !== null) return makeSimWardrobe(extra.trim());
}
function openSimThing(key) { let ui = getSimUi(); ui.thing = ui.thing === key ? "" : key; renderSimCards(true); }
function setSimThing(key, field, value, on) {
  let sim = getLifeSim(), i = sim.things.findIndex(x => x.key === key), old = sim.things[i] || normalizeSimThing({key, kind: "clothes"});
  let next = {...old, [field]: Array.isArray(old[field]) ? (on ? [...old[field], value] : old[field].filter(x => x !== value)) : value};
  if(field === "pockets") next.noPockets = !value;
  if(field === "kind") { delete next.layer; delete next.sheer; } // guessed again
  if(i >= 0) sim.things[i] = normalizeSimThing(next); else sim.things.push(normalizeSimThing(next));
  requestSaveCurrentStory({debounceMs: 400});
  if(!Array.isArray(old[field])) renderSimCards(true);
}

function renderSimThing(item, sim) {
  let key = normalizeForMatch(item.name).slice(0, 60), s = getSimThing(sim, key), open = getSimUi().thing === key;
  let row = (label, html) => `<label class="simField"><span>${label}</span><span>${html}</span></label>`;
  let pick = (f, list) => `<select onchange="setSimThing('${key}','${f}',this.value)">${simOptions(list, s?.[f])}</select>`;
  let scale = (from, words) => words.map((w, i) => [from + i, w]);
  let ticks = (f, list) => `<div class="simPool">${list.map(([id, label]) => `<label><input type="checkbox"${s?.[f].includes(id) ? " checked" : ""} onchange="setSimThing('${key}','${f}','${id}',this.checked)"> ${label}</label>`).join("")}</div>`;
  let resale = getSimResale(s, item.detail), about = s ? [simWord(SIM_KINDS, s.kind), s.brand, simT("qualité ", "quality ") + simWord(SIM_QUALITY, s.quality), resale ? simT(`revente ≈ ${resale}`, `resale ≈ ${resale}`) : ""].filter(Boolean).join(" · ") : simT("fiche à la prochaine lecture", "sheet at the next reading");
  let html = `<button class="simNeed simMark" aria-expanded="${open}" onclick="openSimThing('${key}')"><span>${escapeHtml(item.name)}${item.detail && item.detail !== item.name ? ` <i>${escapeHtml(item.detail)}</i>` : ""}<span class="simNote" style="display:block">${escapeHtml(about)}</span>${item.sight ? `<span class="simNote" style="display:block">👁 ${escapeHtml(describeSimSight(item.sight))}</span>` : ""}</span><span>${open ? "▾" : "▸"}</span></button>`;
  if(!open || !key) return html;
  let clothes = !s || ["clothes", "shoes"].includes(s.kind), onBody = clothes || ["jewel", "accessory"].includes(s.kind);
  return html + `<div class="simForm">${item.where ? row(simT("Où", "Where"), renderSimCarryChoice(item, key, sim, getNotebookDataForScope("bible"))) : ""}${row(simT("Sorte", "Kind"), pick("kind", SIM_KINDS.map(k => [k[0], simT(k[1], k[2])])))}
    ${onBody ? `<b>${clothes ? simT("Couvre", "Covers") : simT("Se porte sur", "Worn on")}</b>${ticks("zones", SIM_ZONES.map(z => [z[0], simT(z[1], z[2])]))}` + row(simT("Couche", "Layer"), pick("layer", SIM_LAYERS.map(l => [l[0], simT(l[1], l[2])]))) + row(simT("Se voit", "Can be seen"), pick("seen", [["", simT("selon ce qui le couvre", "depending on what covers it")], ...SIM_SIGHTS.map(l => [l[0], simT(l[1], l[2])])])) : ""}${clothes ? row(simT("Tissu", "Fabric"), pick("sheer", SIM_SHEERS.map(l => [l[0], simT(l[1], l[2])]))) + row(simT("Coupe", "Fit"), pick("fit", SIM_FITS.map(f => [f[0], simT(f[1], f[2])]))) + row(simT("Chaleur", "Warmth"), pick("warmth", scale(0, simT("aucune|légère|moyenne|chaude|très chaude", "none|light|medium|warm|very warm").split("|")))) + row(simT("Poches", "Pockets"), `<input type="checkbox"${s?.pockets ? " checked" : ""} onchange="setSimThing('${key}','pockets',this.checked)">`) : ""}
    <b>${simT("Convient pour", "Suitable for")}</b>${ticks("registers", SIM_REGISTERS.map(r => [r.id, simT(r.fr, r.en)]))}
    ${row(simT("Confort", "Comfort"), pick("comfort", scale(-2, simT("douloureux|inconfortable|neutre|confortable|très confortable", "painful|uncomfortable|neutral|comfortable|very comfortable").split("|"))))}${row(simT("Gêne pour bouger", "Hinders movement"), pick("hinder", scale(0, simT("aucune|légère|nette|forte", "none|slight|clear|strong").split("|"))))}
    ${row(simT("Encombrement", "Bulk"), pick("bulk", scale(0, simT("tient en poche|léger|encombrant|très lourd", "fits a pocket|light|bulky|very heavy").split("|"))))}${row(simT("Qualité", "Quality"), pick("quality", SIM_QUALITY.map(q => [q[0], simT(q[1], q[2])])))}
    ${row(simT("Marque", "Brand"), `<input class="simText" type="text" maxlength="30" value="${escapeHtml(s?.brand || "")}" onchange="setSimThing('${key}','brand',this.value)">`)}${row(simT("Prix neuf", "Price new"), `<input class="simNumber" type="number" min="0" step="any" value="${s?.price || ""}" onchange="setSimThing('${key}','price',this.value)">`)}</div>`;
}

// What the hero feels in these clothes; below -1, or too hot or cold, the mood goes down (applySimLooks).
function renderSimComfort(l) {
  let bad = l.worn.filter(w => w.sheet.comfort < 0), nice = l.worn.filter(w => w.sheet.comfort > 0), names = list => escapeHtml(list.map(w => w.name).join(", "));
  let temp = l.cold < 0 ? simT("tu as froid : trop peu couvert", "you are cold: not dressed warmly enough") : l.cold ? simT("tu as trop chaud : trop couvert", "you are too hot: dressed too warmly") : simT("bonne", "fine");
  let word = l.comfort < -1 || l.cold ? simT("Inconfortable", "Uncomfortable") + simT(" : pèse sur ton moral", ": weighs on your mood") : l.comfort < 0 ? simT("Un peu gênant", "Slightly uncomfortable") : l.comfort > 1 ? simT("Agréable", "Pleasant") : simT("Correct", "Fine");
  let line = (label, value) => value ? `<div class="simLine"><span>${label}</span> ${value}</div>` : "";
  return `<div class="simLine"><b>${word}</b></div>` + line(simT("Température", "Temperature"), temp) + line(simT("Désagréable", "Unpleasant"), names(bad)) + line(simT("Agréable à porter", "Pleasant to wear"), names(nice));
}

function renderSimOutfitCard(content) {
  let sim = getLifeSim(), data = getNotebookDataForScope("bible"), l = getSimLooks(sim, data, getSimNow(data)), items = getBibleItems(data), now = getSimNow(data), sights = getSimSights(sim, data, now), hero = getSimTab(data, "<Hero>")?.content || "", html = [renderSimIdentity(getSimIdentity(hero))];
  html.push(renderSimPosition(sim, data, now), renderSimNeeds(sim, getSimHeroValues(hero)), renderSimBody(sim, now, isSimHeroMinor(data), sights));
  let line = (label, value) => value ? `<div class="simLine"><span>${label}</span> ${escapeHtml(value)}</div>` : "";
  html.push(`<section><h4>${simT("Allure", "Looks")}</h4>${l ? line(simT("Ici", "Here"), simT(l.reg.fr, l.reg.en) + ", " + simT("personne ne regarde|quelques regards|en public", "nobody is watching|a few eyes|in public").split("|")[sim.scene.eyes]) + line(simT("Tenue", "Outfit"), getSimSuitWord(l)) + line(simT("Style", "Style"), getSimStyleWord(l.style))
      + line(simT("Met en valeur", "Flatters"), l.good.map(z => simT(z.fr, z.en)).join(", ")) + line(simT("Souligne", "Underlines"), l.bad.map(z => simT(z.fr, z.en)).join(", ")) + line(simT("Moins soigné", "Spoiled by"), l.spoiled.map(w => `${w.name}${w.detail ? ` (${w.detail})` : ""}`).join(", "))
    : `<div class="simNote">${simT("Évaluée dès que le lieu et les fiches des vêtements portés sont connus.", "Judged once the place and the sheets of the clothes worn are known.")}</div>`}</section>`);
  if(l) html.push(`<section><h4>${simT("Confort", "Comfort")}</h4>${renderSimComfort(l)}</section>`);
  let away = [];
  for(let [place, title] of [["worn", simT("Porté", "Worn")], ["stored", simT("Rangé", "Stored")]]) {
    let list = items.filter(i => i.place === place);
    if(place === "stored" && list.length) {
      for(let p of [...getSimPlaces(data), ""]) {
        let here = list.filter(i => isSamePlace(getSimStoredPlace(i, items), p));
        if(!here.length) continue;
        let known = p && sim.scene?.near, near = known && isSimReachable(here[0], sim.scene.near, items);
        away.push(`<section><h4>${escapeHtml(p ? p[0].toUpperCase() + p.slice(1) : title)}${known ? ` <span class="simNote">${near ? simT("à portée", "at hand") : simT("ailleurs", "elsewhere")}</span>` : ""}</h4>${here.map(i => renderSimThing({...i, detail: p && isSamePlace(getSimPlace(i.detail), p) ? i.detail.replace(/\s*\([^()]*\)\s*$/, "") : i.detail}, sim)).join("")}</section>`);
      }
      let count = list.length, near = sim.scene?.near ? list.filter(i => isSimReachable(i, sim.scene.near, items)).length : 0;
      html.push(`<section><details${getSimUi().away ? " open" : ""} ontoggle="getSimUi().away=this.open"><summary><b class="simBlock">${simT("Ailleurs", "Elsewhere")}</b> <span class="simNote">${count} ${simT(count > 1 ? "objets" : "objet", count > 1 ? "things" : "thing")}${near ? simT(`, dont ${near} à portée`, `, ${near} at hand`) : ""}</span></summary>${away.join("")}</details></section>`);
      continue;
    }
    if(place === "worn") html.push(`<h3>${simT("Sur toi", "On you")}</h3>`);
    if(list.length || place === "worn") html.push(`<section><h4>${title}</h4>${list.map(i => renderSimThing({...i, sight: sights.find(s => s.type === "item" && s.id === normalizeForMatch(i.name).slice(0, 60))}, sim)).join("") || `<div class="simNote">${simT("Rien.", "Nothing.")}</div>`}</section>`);
    if(place === "worn") html.push(renderSimCarried(sim, data));
  }
  if(!sim.wardrobe) html.push(`<section><h4>${simT("Garde-robe", "Wardrobe")}</h4><div class="simNote">${simT("Cette histoire a commencé sans garde-robe complète. L'IA peut en ajouter une, une seule fois : 15 à 30 pièces et quelques objets, selon ton héros.", "This story began without a full wardrobe. The AI can add one, only once: 15 to 30 pieces and a few objects, to suit your hero.")}</div><div class="simButtons"><button class="btn" onclick="completeSimWardrobe()">${simT("Compléter la garde-robe", "Complete the wardrobe")}</button></div></section>`);
  let texts = content.split("\n"), rest = renderSimLines(texts.filter((x, i) => x.trim() && getLineTracker("<Outfit>", texts, i).tracker?.type !== "item"), ["Condition"]);
  if(rest) html.push(`<section>${rest}</section>`);
  html.push(`<div class="simNote">${simT("Un objet nouveau doit avoir une origine dans l'histoire, et l'argent s'il est acheté. Pour corriger, passe par « Modifier le texte ».", "A new object needs an origin in the story, and money if bought. To correct, use \"Edit the text\".")}</div>`);
  return html.join("");
}
