// Tracking list: WHAT the Story Bible follows, chosen per story.
// Plain script loaded by index.html; its functions are global.
//
// A tracker is a label on a bible page ("Courses", "Mana", "Cuisine") with a type.
// The value itself stays a normal line of the page. The usual fields (Money, Needs…)
// are trackers too and can be paused. The reading (src/bible-reading.js) refuses any
// change to something that is paused or not in the list.

// Fields every story starts with. "Name" and "Clock" are not here: they are always kept.
const BIBLE_BASE_TRACKERS = {
  "<Hero>": {"Age / look": "text", "Traits": "text", "Becoming": "text", "Pull / friction": "text", "Tastes": "text", "Where": "text", "Needs": "gauge", "Status": "text", "Now": "text"},
  "<Cast>": {"Status": "text", "Look": "text", "Traits": "text", "Relation / want": "text"},
  "<Outfit>": {"Wearing now": "item", "Condition": "text", "Inventory": "item", "Stored": "item"},
  "<World>": {"Place": "list", "Groups / factions / rules": "list"},
  "<Plot>": {"Done": "list", "Open": "list"},
  "<Life>": {"Weather": "text", "Schedule": "text", "Today": "list", "Duties": "list", "Money": "amount"},
};
// No longer followed: each garment has its own state (v2.22.0). Still known, to read older pages.
function isRetiredTracker(t) { return !!t.base && t.page === "<Outfit>" && t.name === "Condition"; }
const BIBLE_TRACKER_TYPES = ["text", "list", "item", "gauge", "level", "amount"];
const BIBLE_LABEL_ALIASES = {"Wearing": "Wearing now", "Places": "Place"};

function cleanTrackerName(name) {
  return (name ?? "").toString().replace(/[:;|<>{}\[\]\n]/g, " ").replace(/\s+/g, " ").replace(/^[^\p{L}]+/u, "").trim().slice(0, 40);
}

// Always returns the complete list: usual fields first, then the story's own trackers.
function normalizeBibleTrackers(raw) {
  let saved = (Array.isArray(raw) ? raw : []).filter(t => t && typeof t === "object" && BIBLE_BASE_TRACKERS[t.page]);
  let rule = t => (t?.rule ?? "").toString().replace(/\s+/g, " ").trim().slice(0, 200);
  let out = [];
  for(let [page, fields] of Object.entries(BIBLE_BASE_TRACKERS)) for(let [name, type] of Object.entries(fields)) {
    let old = saved.find(t => t.base && t.page === page && t.name === name);
    out.push({base: true, page, name, type, on: isRetiredTracker({base: true, page, name}) ? false : old ? old.on !== false : true, rule: rule(old), bonus: type === "item" && !!old?.bonus});
  }
  for(let t of saved) {
    let name = cleanTrackerName(t.name);
    if(t.base || !name || findBibleTracker(t.page, name, out)) continue;
    out.push({
      base: false, page: t.page, name, type: BIBLE_TRACKER_TYPES.includes(t.type) ? t.type : "text", on: t.on !== false, rule: rule(t),
      start: (t.start ?? "").toString().replace(/\s+/g, " ").trim().slice(0, 80),
      perDay: t.type === "gauge" ? Math.max(-2400, Math.min(2400, Number(t.perDay) || 0)) : 0,
      bonus: t.type === "item" && !!t.bonus,
      auto: !!t.auto,
    });
  }
  return out;
}

function getBibleTrackers() {
  if(!Array.isArray(window.currentBibleTrackers)) window.currentBibleTrackers = normalizeBibleTrackers(null);
  return window.currentBibleTrackers;
}

function findBibleTracker(page, label, list) {
  let wanted = normalizeForMatch(label);
  if(!wanted) return null;
  let names = window.BibleLang.LABELS_FR;
  let is = name => normalizeForMatch(name) === wanted || normalizeForMatch(names[name]) === wanted;
  return (list || getBibleTrackers()).find(t => t.page === page && (t.base
    ? is(t.name) || Object.keys(BIBLE_LABEL_ALIASES).some(a => BIBLE_LABEL_ALIASES[a] === t.name && is(a))
    : normalizeForMatch(t.name) === wanted)) || null;
}

function isBibleTracked(page, label) { return findBibleTracker(page, label)?.on !== false; }

function getTrackerLabel(tracker) {
  return tracker.base && getUiLanguage() === "fr" ? window.BibleLang.LABELS_FR[tracker.name] : tracker.name;
}

// The tracker a line belongs to: its own label, else the title it is listed under.
// texts = the lines of the page, i = index of the line. {tracker, item}: item = listed under a title.
function getLineTracker(page, texts, i) {
  let own = findBibleTracker(page, splitBibleLine(texts[i]).label);
  if(own) return {tracker: own, item: false};
  let indent = bibleIndent(texts[i]);
  let closed = false; // another followed field at the same level ended any list written without indentation
  for(let k = i - 1; k >= 0; k--) {
    if(!texts[k].trim()) continue;
    let line = splitBibleLine(texts[k]), level = bibleIndent(texts[k]);
    let isTitle = !!line.label && !line.value;
    if(level > indent) continue;
    let tracker = findBibleTracker(page, line.label);
    if(level === indent) {
      let below = texts.slice(k + 1).find(l => l.trim());
      if(closed || !isTitle || bibleIndent(below) > level) { closed = closed || !!tracker; continue; }
    }
    // Under a title that also has fields (Outfit), what comes after a field is not an object.
    if(tracker) return isTitle && closed && level < indent ? {tracker: null, item: false} : {tracker, item: isTitle};
    if(level < indent) closed = false;
    indent = level;
  }
  return {tracker: null, item: false};
}

// Labels written by the player on a page join the list by themselves (also how older
// stories are converted). One found this way leaves the list if its line is gone.
function syncBibleTrackersFromPages() {
  let list = getBibleTrackers();
  let present = new Set();
  for(let tab of getNotebookDataForScope("bible").tabs) {
    let page = tab.title;
    if(!["<Hero>", "<Cast>", "<Outfit>", "<Life>"].includes(page)) continue;
    let texts = (tab.content || "").split("\n");
    if(!(tab.content || "").trim()) { list.filter(t => t.page === page).forEach(t => present.add(t)); continue; }
    texts.forEach((text, i) => {
      let {label, value} = splitBibleLine(text);
      if(!label) return;
      let {tracker, item} = getLineTracker(page, texts, i);
      if(tracker && normalizeForMatch(tracker.name) === normalizeForMatch(label)) present.add(tracker);
      let known = canonicalBibleLabel(label);
      let indent = bibleIndent(text);
      if(item || known === "Name" || known === "Clock" || findBibleTracker(page, label) || isSimOwnedLine(page, text)) return;
      if(page === "<Cast>" ? indent === 0 : indent > (page === "<Life>" ? 0 : 2)) return;
      if(label.length > 40 || label.split(" ").length > 5 || cleanTrackerName(label) !== label) return;
      let added = {base: false, page, name: label, type: guessTrackerType(label, value), on: true, rule: "", start: "", perDay: 0, auto: true};
      list.push(added);
      present.add(added);
    });
  }
  window.currentBibleTrackers = list.filter(t => !t.auto || present.has(t));
}

function guessTrackerType(label, value) {
  if(/compet|skill|niveau|level|talent|maitrise/.test(normalizeForMatch(label)) && /^[^;\d]*\d{1,3}(\s*;|$)/.test(value)) return "level";
  if(/^[^;%]*\d{1,3}\s*%/.test(value)) return "gauge";
  if(/^\d{1,3}(\s*\/\s*\d+)?$/.test(value) || /^[^;\d]+ \d{1,2}(\s*;\s*[^;\d]+ \d{1,2})+$/.test(value)) return "level";
  if(/^\d[\d\s.,]*\s*\S{1,20}(\s+\S+){0,2}$/.test(value) && !/\d\s*[:h]\s*\d/.test(value)) return "amount";
  return value.includes(";") || !value ? "list" : "text";
}

// ── Numbers inside a value ──
const BIBLE_NUMBER = /\d{1,3}(?:[ \u00a0\u202f.,]\d{3})+(?!\d)(?:[.,]\d{1,2})?|\d+(?:[.,]\d+)?/;

// "Cuisine 2 ; Épée 4" -> one piece per item: {name, at, length, num, text}
function getNumberPieces(type, value) {
  let pieces = [], pos = 0;
  for(let seg of value.split(";")) {
    let m = seg.match(BIBLE_NUMBER);
    let ok = m && (type === "amount" || (type === "gauge" ? /^\s*%/.test(seg.slice(m.index + m[0].length)) : /^\s*(\/\s*\d+)?\s*$/.test(seg.slice(m.index + m[0].length))));
    if(ok) {
      let sign = /[-−]$/.test(seg.slice(0, m.index)) ? 1 : 0;
      let group = m[0].match(/\d([ \u00a0\u202f.,])\d{3}(?!\d)/)?.[1] || "";
      let plain = group ? m[0].split(group).join("") : m[0];
      pieces.push({
        name: seg.slice(0, m.index - sign).replace(/[:\s]+$/, "").trim(), after: seg.slice(m.index + m[0].length).trim(),
        at: pos + m.index - sign, length: m[0].length + sign, num: Number(plain.replace(",", ".")) * (sign ? -1 : 1),
        group, comma: /,\d{1,2}$/.test(plain), decimals: (plain.match(/[.,](\d+)$/)?.[1] || "").length,
      });
    }
    pos += seg.length + 1;
  }
  return pieces;
}

function formatPieceNumber(piece, num) {
  let decimals = Math.min(2, Math.max(piece.decimals, (String(Math.round(num * 100) / 100).split(".")[1] || "").length));
  let [whole, frac] = Math.abs(num).toFixed(decimals).split(".");
  if(piece.group) whole = whole.replace(/\B(?=(\d{3})+$)/g, piece.group);
  let comma = piece.comma || (!piece.decimals && getUiLanguage() === "fr");
  return (num < 0 ? "-" : "") + whole + (frac ? (comma ? "," : ".") + frac : "");
}

// Adds a difference to a number of the value. Returns the new value, or null when refused.
function changeTrackedNumber(tracker, label, value, name, change) {
  let type = tracker.type;
  if(!Number.isFinite(change) || !change) return null;
  if(type === "gauge") { change = Math.round(change); if(!change || Math.abs(change) > 100) return null; }
  else if(type === "level") change = Math.sign(change); // one level at a time
  else change = Math.round(change * 100) / 100;
  let wanted = normalizeForMatch(name);
  if(wanted === normalizeForMatch(label) || wanted === normalizeForMatch(tracker.name)) wanted = "";
  let pieces = getNumberPieces(type, value);
  let nothing = !value || window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value);
  if(!pieces.length) {
    if(!nothing || change < 0 || type === "gauge") return null;
    return (wanted ? cleanTrackerName(name) + " " : "") + formatPieceNumber({decimals: 0, comma: false, group: ""}, change);
  }
  let piece = null;
  if(wanted) {
    piece = pieces.find(p => normalizeForMatch(p.name) === wanted) || (type === "amount" ? pieces.find(p => !p.name && normalizeForMatch(p.after) === wanted) : null);
    if(!piece && type === "level" && change > 0) { // a skill just learned
      let fresh = cleanTrackerName(name) + " 1";
      return pieces.length === 1 && !pieces[0].name && pieces[0].num === 0 ? fresh : value.replace(/[;\s]+$/, "") + "; " + fresh;
    }
    if(!piece && type !== "level" && !pieces[0].name) piece = pieces[0];
  } else if(pieces.length === 1 || !pieces[0].name) piece = pieces[0];
  if(!piece) return null;
  let next = piece.num + change;
  if(type === "gauge") next = Math.min(100, next);
  if(!(type === "amount" && tracker.base)) next = Math.max(0, next); // only money can become a debt
  return value.slice(0, piece.at) + formatPieceNumber(piece, next) + value.slice(piece.at + piece.length);
}

// Gauges with a speed ("the home gets dirty by itself"). Same rounding as the needs.
function tickBibleGauges(data, fromDate, toDate) {
  let changed = [];
  let from = fromDate.getTime() / 86400000, to = toDate.getTime() / 86400000;
  for(let t of getBibleTrackers()) {
    if(!t.on || t.type !== "gauge" || !t.perDay) continue;
    let delta = Math.round(t.perDay * to) - Math.round(t.perDay * from);
    let tab = delta && (data.tabs || []).find(x => x.title === t.page);
    if(!tab) continue;
    let content = (tab.content || "").split("\n").map(line => {
      let {head, label, value} = splitBibleLine(line);
      if(!label || findBibleTracker(t.page, label) !== t) return line;
      for(let p of getNumberPieces("gauge", value).reverse()) value = value.slice(0, p.at) + Math.max(0, Math.min(100, p.num + delta)) + value.slice(p.at + p.length);
      return head + value;
    }).join("\n");
    if(content !== tab.content) { tab.content = content; changed.push(t.page); }
  }
  return changed;
}

// ── In the prompts ──
function describeTracker(t) {
  let fr = getUiLanguage() === "fr";
  let type = (fr ? {text: "texte court", list: "liste séparée par des points-virgules", item: "objets, un par ligne en dessous", gauge: "jauge en %", level: "niveau : nombre entier, ou plusieurs sous la forme Nom 2 ; Nom 1", amount: "quantité avec son unité"}
    : {text: "short text", list: "list separated by semicolons", item: "objects, one per line below", gauge: "gauge in %", level: "level: whole number, or several written Name 2; Name 1", amount: "amount with its unit"})[t.type];
  if(t.type === "item") type += " — " + describeItemLine(t);
  return t.rule ? `${type} — ${t.rule}` : type;
}

function describeItemLine(t) {
  if(getUiLanguage() === "fr") return "un objet par ligne, en retrait, écrit Nom : état ; détail utile" + (t.bonus ? " ; effet chiffré comme Discrétion +2 seulement si l'histoire l'établit" : " (aucun bonus chiffré)");
  return "one object per line, indented, written Name: state; useful detail" + (t.bonus ? "; numeric effect such as Stealth +2 only if the story establishes it" : " (no numeric bonus)");
}

// Expected labels of a page: the usual ones that are followed, then the story's own.
function bibleSectionFormat(section) {
  let fr = getUiLanguage() === "fr";
  let indent = section === "<Hero>" || section === "<Cast>" || section === "<Outfit>" ? "  " : "";
  let lines = bibleSectionBaseFormat(section).split("\n").filter(Boolean).map(line => {
    let t = findBibleTracker(section, splitBibleLine(line).label);
    if(t && !t.on) return "";
    if(isSimOwnedLine(section, line)) return "";
    if(t?.type === "item") line += ` — ${describeItemLine(t)}`;
    return t && t.rule ? `${line} — ${fr ? "règle du joueur" : "player's rule"} : ${t.rule}` : line;
  });
  for(let t of getBibleTrackers()) if(!t.base && t.on && t.page === section && !isSimOwnedLine(section, t.name + ":")) lines.push(`${indent}${t.name}${fr ? " " : ""}: (${describeTracker(t)})`);
  return lines.filter(Boolean).join("\n");
}

function getPausedTrackersText(titles) {
  return getBibleTrackers().filter(t => !t.on && !isRetiredTracker(t) && titles.includes(t.page)).map(t => `${getTrackerLabel(t)} (${getBiblePageLabel(t.page)})`).join(", ");
}

// ── Lines of the story's own trackers ──
function getTrackerStart(t) {
  if(t.start) return t.type === "gauge" && /^\d+$/.test(t.start) ? t.start + "%" : t.start;
  return {gauge: "50%", level: "0", amount: "0"}[t.type] || (getUiLanguage() === "fr" ? "aucun" : "none");
}

// The line(s) that start a tracker. Objects are listed under their title.
function trackerLines(t, indent) {
  let title = indent + t.name + (getUiLanguage() === "fr" ? " :" : ":");
  if(t.type !== "item") return [title + " " + getTrackerStart(t)];
  return [title, ...(t.start || "").split(";").map(x => x.trim()).filter(x => x && !window.BibleLang.isNone(x)).map(x => indent + "  " + x)];
}

// Writes the missing line(s) of these trackers. An empty page is left empty: its lines come when it is created.
function placeTrackerLines(content, page, trackers) {
  if(!(content || "").trim()) return content;
  let lines = content.trimEnd().split("\n");
  for(let t of trackers) {
    if(t.base || !t.on || t.page !== page) continue;
    let has = (from, to) => lines.slice(from, to).some(l => findBibleTracker(page, splitBibleLine(l).label) === t);
    if(page !== "<Cast>") {
      if(!has(0, lines.length)) lines.push(...trackerLines(t, page === "<Hero>" || page === "<Outfit>" ? "  " : ""));
      continue;
    }
    // One line per person.
    let starts = lines.map((l, i) => l.trim() && bibleIndent(l) === 0 && splitBibleLine(l).label ? i : -1).filter(i => i >= 0);
    for(let k = starts.length - 1; k >= 0; k--) {
      let end = starts[k + 1] ?? lines.length;
      if(has(starts[k], end)) continue;
      while(end > starts[k] + 1 && !lines[end - 1].trim()) end--;
      lines.splice(end, 0, ...trackerLines(t, "  "));
    }
  }
  return lines.join("\n");
}

function changeBiblePagesByHand(change) {
  syncOpenBiblePage();
  let data = getNotebookDataForScope("bible");
  for(let tab of data.tabs) {
    let before = tab.content || "";
    let after = change(tab.title, before);
    if(after === before) continue;
    tab.content = after;
    tab.lastEditedTime = Date.now();
    noteBibleTabChanged(tab, before);
  }
  setNotebookDataForScope("bible", data);
  showBiblePagesAfterChange();
  requestSaveCurrentStory({debounceMs: 400});
}

// Adds a tracker, or resumes the one that already has this name. Returns it, or null.
function addBibleTracker(def) {
  let name = cleanTrackerName(def?.name);
  let page = BIBLE_BASE_TRACKERS[def?.page] ? def.page : "<Life>";
  if(!name || ["Name", "Clock"].includes(canonicalBibleLabel(name))) return null;
  let list = getBibleTrackers();
  let tracker = findBibleTracker(page, name) || Object.keys(BIBLE_BASE_TRACKERS).map(p => findBibleTracker(p, name)).find(Boolean);
  if(tracker) {
    tracker.on = true;
    if(def.rule) tracker.rule = def.rule.toString();
    if(def.bonus) tracker.bonus = true;
  } else list.push(tracker = {...def, base: false, page, name, on: true, auto: false});
  window.currentBibleTrackers = normalizeBibleTrackers(list);
  tracker = findBibleTracker(tracker.page, tracker.name);
  changeBiblePagesByHand((title, content) => title === tracker.page ? placeTrackerLines(content, title, [tracker]) : content);
  return tracker;
}

// Removes one of the story's own trackers with its line(s) and what is listed under them.
function removeBibleTracker(tracker) {
  changeBiblePagesByHand((title, content) => {
    if(title !== tracker.page) return content;
    let texts = content.split("\n");
    return texts.filter((text, i) => {
      if(!text.trim()) return true;
      let owner = getLineTracker(title, texts, i);
      return owner.tracker !== tracker || (!owner.item && findBibleTracker(title, splitBibleLine(text).label) !== tracker);
    }).join("\n");
  });
  window.currentBibleTrackers = getBibleTrackers().filter(t => t !== tracker);
}

// ── Plain words or the story -> changes to the list ──
// request = the player's sentence (applied), or "" to ask for proposals (the player decides).
function buildTrackersInstruction(request) {
  let fr = getUiLanguage() === "fr";
  let pages = Object.keys(BIBLE_BASE_TRACKERS).map(p => p.slice(1, -1)).join(", ");
  let current = getBibleTrackers().filter(t => !isRetiredTracker(t)).map(t => `- ${getTrackerLabel(t)} (${t.page.slice(1, -1)}, ${t.type}${t.on ? "" : fr ? ", en pause" : ", paused"})`).join("\n");
  let overview = (storyOverviewEl?.value || "").trim().slice(0, 1200);
  let story = (storySoFarEl?.value || "").trim().slice(-3000);
  let refused = getTrackerSuggestions().refused.join(", ");
  let shape = `{"add":[{"name":"…","page":"Life","type":"list","start":"","per_day":0,"rule":"…","why":"…"}],"pause":[{"name":"…","why":"…"}],"resume":[{"name":"…"}],"rules":[{"name":"…","rule":"…","bonus":false,"why":"…"}]}`;
  return fr ? `Tu règles la liste de ce que suit une histoire interactive. ${request ? "Fais exactement ce que demande le joueur, rien de plus." : `Propose au joueur ce qui servirait vraiment CETTE histoire : 2 à 5 propositions au total, selon son genre et sa situation. Une vie quotidienne détaillée peut suivre ménage, courses et compétences courantes ; un médiéval fantastique, niveaux, équipement et mana ; une enquête, les indices. Ne propose rien que la liste couvre déjà.`}

${request ? `DEMANDE DU JOUEUR : """${request}"""` : `DÉBUT OU SUITE RÉCENTE DE L'HISTOIRE : """${story || "(pas encore commencée)"}"""${refused ? `\nDÉJÀ REFUSÉ PAR LE JOUEUR (ne repropose pas) : ${refused}` : ""}`}

LISTE ACTUELLE :
${current}

PRÉSENTATION DE L'HISTOIRE (contexte) : """${overview || "(non précisée)"}"""

RÈGLES :
- "add" : nouveaux éléments. Si un élément existant convient déjà, ne le recrée pas ; s'il est en pause, mets son nom dans "resume".
- "pause" : ce qu'il ne faut plus suivre, avec le nom exact de la liste.
- "rules" : précise un élément existant. Exemples pour Tenue portée : « réaliste : état et convenance selon le lieu » avec "bonus":false ; « vêtements enchantés possibles » avec "bonus":true. "bonus" autorise les effets chiffrés (Discrétion +2) sur des objets : true seulement si l'univers ou la demande s'y prête.
- "name" : libellé court en français (Courses, Ménage, Mana, Compétences).
- "page" : ${pages}. Hero = le corps, les compétences et l'esprit du héros ; Cast = une valeur pour CHAQUE personnage ; Outfit = vêtements et objets ; World = lieux et groupes ; Plot = quêtes et intrigue ; Life = quotidien, logement, argent.
- "type" : text ; list (choses à faire, à acheter) ; item (objets avec un état ou des effets) ; gauge (0 à 100 %, monte et descend souvent) ; level (rang ou compétence, progresse lentement) ; amount (nombre avec unité).
- Plusieurs compétences ou monnaies de même nature : un seul élément (Compétences, type level).
- "start" : valeur de départ si la demande ou l'histoire la donne (Cuisine 2 ; Épée 1), sinon "".
- "per_day" : seulement pour une gauge qui change d'elle-même, points par jour (propreté du logement : -10 ; mana qui remonte : 100). Sinon 0.
- "rule" : une phrase courte qui dit ce qui le fait changer, ou "". "why" : l'intérêt pour cette histoire, 12 mots au plus.

Réponds UNIQUEMENT par ce JSON (noms de champs, pages et types en anglais, listes vides permises) :
${shape}` : `You set up the list of what an interactive story follows. ${request ? "Do exactly what the player asks, nothing more." : `Propose to the player what would really serve THIS story: 2 to 5 proposals in all, given its genre and situation. A detailed daily life may follow chores, shopping and everyday skills; a medieval fantasy, levels, equipment and mana; an investigation, clues. Propose nothing the list already covers.`}

${request ? `PLAYER'S REQUEST: """${request}"""` : `START OR RECENT PART OF THE STORY: """${story || "(not started yet)"}"""${refused ? `\nALREADY REFUSED BY THE PLAYER (do not propose again): ${refused}` : ""}`}

CURRENT LIST:
${current}

STORY OVERVIEW (context): """${overview || "(not given)"}"""

RULES:
- "add": new items. If an existing item already fits, do not create it again; if it is paused, put its name in "resume".
- "pause": what should no longer be followed, with its exact name from the list.
- "rules": details an existing item. Examples for Wearing now: "realistic: condition and suitability for the place" with "bonus":false; "enchanted clothes possible" with "bonus":true. "bonus" allows numeric effects (Stealth +2) on objects: true only if the world or the request calls for it.
- "name": short label (Shopping, Chores, Mana, Skills).
- "page": ${pages}. Hero = the hero's body, skills and mind; Cast = one value for EACH character; Outfit = clothes and objects; World = places and groups; Plot = quests and plot; Life = daily life, home, money.
- "type": text; list (things to do, buy); item (objects with a state or effects); gauge (0 to 100%, often up and down); level (rank or skill, slow progress); amount (number with a unit).
- Several skills or currencies of the same kind: one item (Skills, type level).
- "start": starting value if the request or the story gives it (Cooking 2; Sword 1), else "".
- "per_day": only for a gauge that changes by itself, points per day (home cleanliness: -10; mana coming back: 100). Else 0.
- "rule": one short sentence saying what makes it change, or "". "why": the interest for this story, 12 words at most.

Answer ONLY with this JSON (empty lists allowed):
${shape}`;
}

// AI answer -> [{kind: "add" | "pause" | "resume" | "rule", ...}], or null when unusable.
function parseTrackerProposals(raw) {
  let answer = parseLooseJson(raw);
  if(!answer || !["add", "pause", "resume", "rules"].some(k => Array.isArray(answer[k]))) return null;
  let out = [];
  for(let [key, kind] of [["pause", "pause"], ["resume", "resume"], ["add", "add"], ["rules", "rule"]]) {
    for(let d of (Array.isArray(answer[key]) ? answer[key] : []).slice(0, 12)) {
      if(typeof d === "string") d = {name: d};
      if(d && typeof d === "object") out.push({...d, kind, page: `<${(d.page ?? "").toString().replace(/[<>]/g, "")}>`, perDay: d.per_day ?? d.perDay});
    }
  }
  return normalizeTrackerProposals(out);
}

function normalizeTrackerProposals(raw) {
  let short = (v, n) => (v ?? "").toString().replace(/\s+/g, " ").trim().slice(0, n);
  return (Array.isArray(raw) ? raw : []).filter(p => p && ["add", "pause", "resume", "rule"].includes(p.kind)).map(p => ({
    kind: p.kind, name: cleanTrackerName((p.name ?? "").toString().replace(/\(.*$/, "")), page: BIBLE_BASE_TRACKERS[p.page] ? p.page : "",
    type: BIBLE_TRACKER_TYPES.includes(p.type) ? p.type : "text", start: short(p.start, 80), perDay: Number(p.perDay) || 0,
    rule: short(p.rule, 200), bonus: p.bonus === true, why: short(p.why, 140),
  })).filter(p => p.name);
}

function findTrackerByName(name, page) {
  return findBibleTracker(page, name) || Object.keys(BIBLE_BASE_TRACKERS).map(p => findBibleTracker(p, name)).find(Boolean) || null;
}

// Returns {added} or {paused} with the label, or null when it changes nothing.
function applyTrackerProposal(p) {
  let t = findTrackerByName(p.name, p.page);
  if(p.kind === "add") { t = addBibleTracker({...p, page: p.page || "<Life>"}); return t && {added: getTrackerLabel(t)}; }
  if(!t) return null;
  if(p.kind === "pause") { if(!t.on) return null; t.on = false; return {paused: getTrackerLabel(t)}; }
  if(p.kind === "rule") { if(p.rule) t.rule = p.rule; t.bonus = t.type === "item" && p.bonus; t.auto = false; }
  t = addBibleTracker({name: t.name, page: t.page});
  return t && {added: getTrackerLabel(t)};
}

// ── Proposals waiting for the player ──
// Only made when the player presses the button. {pending: [proposal], refused: [name]}: saved with the story.
function normalizeTrackerSuggestions(raw) {
  let r = raw && typeof raw === "object" ? raw : {};
  return {pending: normalizeTrackerProposals(r.pending).slice(0, 12), refused: (Array.isArray(r.refused) ? r.refused : []).map(cleanTrackerName).filter(Boolean).slice(-40)};
}

function getTrackerSuggestions() {
  if(!window.currentTrackerSuggestions) window.currentTrackerSuggestions = normalizeTrackerSuggestions(null);
  return window.currentTrackerSuggestions;
}

// Keeps a proposal only if it is new. Returns true when kept.
function suggestTracker(p) {
  let box = getTrackerSuggestions();
  let same = name => normalizeForMatch(name) === normalizeForMatch(p.name);
  let t = findTrackerByName(p.name, p.page);
  let useless = p.kind === "add" ? t?.on || ["Name", "Clock"].includes(canonicalBibleLabel(p.name)) : p.kind === "pause" ? !t?.on : p.kind === "resume" ? !t || t.on : !t || (t.rule === p.rule && t.bonus === p.bonus);
  if(useless || box.pending.length >= 12 || box.pending.some(x => same(x.name)) || box.refused.some(same)) return false;
  box.pending.push(p);
  updateTrackersBadge();
  requestSaveCurrentStory({debounceMs: 400});
  return true;
}

function answerTrackerSuggestions(indexes, accept) {
  let box = getTrackerSuggestions();
  let chosen = box.pending.filter((p, i) => indexes.includes(i));
  box.pending = box.pending.filter(p => !chosen.includes(p));
  let names = [];
  for(let p of chosen) {
    if(!accept) { box.refused.push(p.name); continue; }
    let done = applyTrackerProposal(p);
    if(done) names.push(done);
  }
  updateTrackersBadge();
  requestSaveCurrentStory({debounceMs: 400});
  renderTrackersModal(describeTrackerChanges(names));
}

function describeTrackerChanges(done) {
  let names = key => [...new Set(done.map(d => d[key]).filter(Boolean))].join(", ");
  return [names("added") && uiT("track.added", {names: names("added")}), names("paused") && uiT("track.paused", {names: names("paused")})].filter(Boolean).join(" ");
}

function updateTrackersBadge() {
  if(typeof bibleTrackersQuickBtn === "undefined") return;
  let n = getTrackerSuggestions().pending.length;
  bibleTrackersQuickBtn.classList.toggle("hasUnseenUpdate", n > 0);
  let dot = bibleTrackersQuickBtn.querySelector(".bibleQuickDot");
  if(dot) { dot.hidden = !n; dot.textContent = n || ""; }
}

// Asks the AI; two tries. null = no usable answer, or the story changed meanwhile.
async function askTrackerProposals(request) {
  let storyId = window.currentStoryId, epoch = window.trackersStoryEpoch;
  for(let attempt = 0; attempt < 2; attempt++) {
    let reply = await askBibleReader(buildTrackersInstruction(request), "trackers");
    if(window.currentStoryId !== storyId || window.trackersStoryEpoch !== epoch) return null;
    let proposals = parseTrackerProposals(reply.text);
    if(proposals) return proposals;
  }
  return null;
}

// Window buttons: "Update the list" applies the sentence, "Propose" only adds proposals.
async function requestTrackersFromModal(propose) {
  let request = propose ? "" : (window.bibleTrackersDraft || "").trim();
  if((!request && !propose) || window.bibleTrackersBusy) return;
  window.bibleTrackersBusy = true;
  renderTrackersModal("");
  let status = uiT("track.failed");
  try {
    let epoch = window.trackersStoryEpoch;
    let proposals = await askTrackerProposals(request);
    if(window.trackersStoryEpoch !== epoch) status = "";
    else if(proposals && propose) {
      status = proposals.filter(suggestTracker).length ? "" : uiT("track.noProposal");
    } else if(proposals) {
      window.bibleTrackersDraft = "";
      status = describeTrackerChanges(proposals.map(applyTrackerProposal).filter(Boolean)) || uiT("track.nothing");
      requestSaveCurrentStory({debounceMs: 400});
    }
  } catch(e) { console.error(e); }
  finally {
    window.bibleTrackersBusy = false;
    renderTrackersModal(status);
  }
}

// ── Window ──
function openTrackersModal() {
  syncOpenBiblePage();
  syncBibleTrackersFromPages();
  renderTrackersModal("");
  bibleTrackersModalEl.hidden = false;
}

function closeTrackersModal() { bibleTrackersModalEl.hidden = true; }

function renderTrackersModal(status) {
  if(typeof bibleTrackersBodyEl === "undefined") return;
  let busy = window.bibleTrackersBusy ? " disabled" : "";
  let types = selected => BIBLE_TRACKER_TYPES.map(t => `<option value="${t}"${t === selected ? " selected" : ""}>${uiT("track.type." + t)}</option>`).join("");
  let list = getBibleTrackers();
  let html = [`<div class="modalSection" style="text-align:left;line-height:1.45;font-size:88%;">
    <p style="margin-top:0;">${uiT("track.intro")}</p>
    <textarea rows="2" style="width:100%;box-sizing:border-box;" oninput="window.bibleTrackersDraft=this.value" placeholder="${escapeHtml(uiT("track.requestPh"))}"${busy}>${escapeHtml(window.bibleTrackersDraft || "")}</textarea>
    <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.4rem;"><button onclick="requestTrackersFromModal(false)"${busy}>${uiT(busy ? "track.working" : "track.request")}</button>
    <button onclick="requestTrackersFromModal(true)"${busy}>${uiT("track.propose")}</button></div>
    ${status ? `<div role="status" style="margin-top:0.4rem;color:var(--accent);">${escapeHtml(status)}</div>` : ""}
    <details style="margin-top:0.6rem;"><summary>${uiT("track.manual")}</summary>
      <div class="trackerFields">
        <input id="trackerNameInput" type="text" maxlength="40" placeholder="${escapeHtml(uiT("track.name"))}">
        <select id="trackerPageInput">${Object.keys(BIBLE_BASE_TRACKERS).map(p => `<option value="${p.slice(1, -1)}"${p === "<Life>" ? " selected" : ""}>${escapeHtml(getBiblePageLabel(p))}</option>`).join("")}</select>
        <select id="trackerTypeInput">${types("list")}</select>
        <input id="trackerStartInput" type="text" maxlength="80" placeholder="${escapeHtml(uiT("track.start"))}">
        <button onclick="addTrackerFromModal()">${uiT("track.add")}</button>
      </div></details></div>`];
  let pending = getTrackerSuggestions().pending;
  if(pending.length) {
    html.push(`<div class="modalSection" style="text-align:left;font-size:88%;border-color:var(--accent);"><div class="modalSectionTitle">${uiT("track.proposals")}</div>`);
    pending.forEach((p, i) => {
      let details = [p.page && p.kind === "add" ? getBiblePageLabel(p.page) : "", p.kind === "add" ? uiT("track.type." + p.type) : "", p.bonus ? uiT("track.bonus") : "", p.start, p.rule].filter(Boolean).join(" · ");
      html.push(`<div class="trackerRow"><b>${escapeHtml(uiT("track.kind." + p.kind, {name: p.name}))}</b>
        ${details ? `<div>${escapeHtml(details)}</div>` : ""}${p.why ? `<div style="opacity:0.7;">${escapeHtml(p.why)}</div>` : ""}
        <div class="trackerFields"><button onclick="answerTrackerSuggestions([${i}],true)">${uiT("track.accept")}</button><button onclick="answerTrackerSuggestions([${i}],false)">${uiT("track.refuse")}</button></div></div>`);
    });
    if(pending.length > 1) html.push(`<button onclick="answerTrackerSuggestions([${pending.map((p, i) => i)}],true)">${uiT("track.acceptAll")}</button>`);
    html.push(`</div>`);
  }
  for(let page of Object.keys(BIBLE_BASE_TRACKERS)) {
    html.push(`<div class="modalSection" style="text-align:left;font-size:88%;"><div class="modalSectionTitle">${escapeHtml(getBiblePageLabel(page))}</div>`);
    list.forEach((t, i) => {
      if(t.page !== page || isRetiredTracker(t)) return;
      html.push(`<details class="trackerRow"><summary>
          <input type="checkbox" aria-label="${escapeHtml(uiT("track.follow", {name: getTrackerLabel(t)}))}" onclick="event.stopPropagation()" onchange="setTracker(${i},'on',this.checked)"${t.on ? " checked" : ""}>
          <span style="flex:1;${t.on ? "" : "opacity:0.55;"}">${escapeHtml(getTrackerLabel(t))}</span><span style="opacity:0.65;">${uiT(t.on ? "track.type." + t.type : "track.isPaused")}</span></summary>
        <div class="trackerFields">
          ${t.base ? "" : `<select aria-label="${escapeHtml(uiT("track.type"))}" onchange="setTracker(${i},'type',this.value)">${types(t.type)}</select>`}
          ${!t.base && t.type === "gauge" ? `<label>${uiT("track.perDay")} <input type="number" step="1" style="width:5rem;" value="${t.perDay}" onchange="setTracker(${i},'perDay',this.value)"></label>` : ""}
          ${canFollowForCast(t) ? `<label><input type="checkbox" onchange="setTrackerForCast(${i},this.checked)"${findBibleTracker("<Cast>", t.name)?.on ? " checked" : ""}> ${uiT("track.cast")}</label>` : ""}
          ${t.type === "item" ? `<label><input type="checkbox" onchange="setTracker(${i},'bonus',this.checked)"${t.bonus ? " checked" : ""}> ${uiT("track.bonus")}</label>` : ""}
          <input type="text" maxlength="200" style="flex:1 1 100%;" placeholder="${escapeHtml(uiT("track.rule"))}" aria-label="${escapeHtml(uiT("track.rule"))}" value="${escapeHtml(t.rule)}" onchange="setTracker(${i},'rule',this.value)">
          ${t.base ? "" : `<button onclick="deleteTrackerFromModal(${i})">${uiT("track.delete")}</button>`}
        </div></details>`);
    });
    html.push(`</div>`);
  }
  bibleTrackersBodyEl.innerHTML = html.join("");
}

function setTracker(index, key, value) {
  let t = getBibleTrackers()[index];
  if(!t || !["on", "type", "perDay", "rule", "bonus"].includes(key)) return;
  t[key] = value;
  if(key !== "on") t.auto = false;
  window.currentBibleTrackers = normalizeBibleTrackers(getBibleTrackers());
  if(key === "on" && value) addBibleTracker({name: t.name, page: t.page});
  requestSaveCurrentStory({debounceMs: 400});
  if(!["rule", "bonus"].includes(key)) renderTrackersModal("");
}

// The same tracker for the people of the Cast page: one line each. Unticked, it is paused and its lines stay.
function canFollowForCast(t) { return !t.base && ["<Hero>", "<Life>", "<Outfit>"].includes(t.page) && t.type !== "item"; }
function setTrackerForCast(index, on) {
  let t = getBibleTrackers()[index], twin = t && findBibleTracker("<Cast>", t.name);
  if(!t || !canFollowForCast(t)) return;
  if(twin) twin.on = !!on;
  else if(on) getBibleTrackers().push({...t, page: "<Cast>", on: true, auto: false});
  window.currentBibleTrackers = normalizeBibleTrackers(getBibleTrackers());
  if(on) changeBiblePagesByHand((title, content) => title === "<Cast>" ? placeTrackerLines(content, title, [findBibleTracker("<Cast>", t.name)]) : content);
  requestSaveCurrentStory({debounceMs: 400});
  renderTrackersModal("");
}

function addTrackerFromModal() {
  let t = addBibleTracker({name: trackerNameInput.value, page: `<${trackerPageInput.value}>`, type: trackerTypeInput.value, start: trackerStartInput.value});
  renderTrackersModal(t ? uiT("track.added", {names: getTrackerLabel(t)}) : uiT("track.badName"));
}

async function deleteTrackerFromModal(index) {
  let t = getBibleTrackers()[index];
  if(!t || !(await confirmAsync(uiT("track.deleteConfirm", {name: t.name}), {}))) return;
  if(!getBibleTrackers().includes(t)) return;
  removeBibleTracker(t);
  renderTrackersModal("");
}
