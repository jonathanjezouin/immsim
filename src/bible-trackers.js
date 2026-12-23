// Tracking list: WHAT the Story Bible follows, chosen per story.
// Plain script loaded by index.html; its functions are global.
//
// A tracker is a label on a bible page ("Courses", "Mana", "Cuisine") with a type.
// The value itself stays a normal line of the page. The usual fields (Money, Needs…)
// are trackers too and can be paused. The reading (src/bible-reading.js) refuses any
// change to something that is paused or not in the list.

// Fields every story starts with. "Name" and "Clock" are not here: they are always kept.
const BIBLE_BASE_TRACKERS = {
  "<Hero>": {"Age / look": "text", "Traits": "text", "Becoming": "text", "Pull / friction": "text", "Tastes": "text", "Inventory": "list", "Where": "text", "Needs": "gauge", "Status": "text", "Now": "text"},
  "<Cast>": {"Status": "text", "Look": "text", "Traits": "text", "Relation / want": "text"},
  "<Outfit>": {"Wearing now": "text", "Condition": "text", "Stored": "list"},
  "<World>": {"Place": "list", "Groups / factions / rules": "list"},
  "<Plot>": {"Done": "list", "Open": "list"},
  "<Life>": {"Weather": "text", "Schedule": "text", "Today": "list", "Duties": "list", "Money": "amount"},
};
const BIBLE_TRACKER_TYPES = ["text", "list", "gauge", "level", "amount"];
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
    out.push({base: true, page, name, type, on: old ? old.on !== false : true, rule: rule(old)});
  }
  for(let t of saved) {
    let name = cleanTrackerName(t.name);
    if(t.base || !name || findBibleTracker(t.page, name, out)) continue;
    out.push({
      base: false, page: t.page, name, type: BIBLE_TRACKER_TYPES.includes(t.type) ? t.type : "text", on: t.on !== false, rule: rule(t),
      start: (t.start ?? "").toString().replace(/\s+/g, " ").trim().slice(0, 80),
      perDay: t.type === "gauge" ? Math.max(-2400, Math.min(2400, Number(t.perDay) || 0)) : 0,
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
    if(tracker) return {tracker, item: isTitle};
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
      if(item || known === "Name" || known === "Clock" || findBibleTracker(page, label)) return;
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
  let type = (fr ? {text: "texte court", list: "liste séparée par des points-virgules", gauge: "jauge en %", level: "niveau : nombre entier, ou plusieurs sous la forme Nom 2 ; Nom 1", amount: "quantité avec son unité"}
    : {text: "short text", list: "list separated by semicolons", gauge: "gauge in %", level: "level: whole number, or several written Name 2; Name 1", amount: "amount with its unit"})[t.type];
  return t.rule ? `${type} — ${t.rule}` : type;
}

// Expected labels of a page: the usual ones that are followed, then the story's own.
function bibleSectionFormat(section) {
  let fr = getUiLanguage() === "fr";
  let indent = section === "<Hero>" || section === "<Cast>" || section === "<Outfit>" ? "  " : "";
  let lines = bibleSectionBaseFormat(section).split("\n").filter(Boolean).map(line => {
    let t = findBibleTracker(section, splitBibleLine(line).label);
    if(t && !t.on) return "";
    return t && t.rule ? `${line} — ${fr ? "règle du joueur" : "player's rule"} : ${t.rule}` : line;
  });
  for(let t of getBibleTrackers()) if(!t.base && t.on && t.page === section) lines.push(`${indent}${t.name}${fr ? " " : ""}: (${describeTracker(t)})`);
  return lines.filter(Boolean).join("\n");
}

function getPausedTrackersText(titles) {
  return getBibleTrackers().filter(t => !t.on && titles.includes(t.page)).map(t => `${getTrackerLabel(t)} (${getBiblePageLabel(t.page)})`).join(", ");
}

// ── Lines of the story's own trackers ──
function getTrackerStart(t) {
  if(t.start) return t.type === "gauge" && /^\d+$/.test(t.start) ? t.start + "%" : t.start;
  return {gauge: "50%", level: "0", amount: "0"}[t.type] || (getUiLanguage() === "fr" ? "aucun" : "none");
}

function trackerLine(t) { return t.name + (getUiLanguage() === "fr" ? " : " : ": ") + getTrackerStart(t); }

// Writes the missing line(s) of these trackers. An empty page is left empty: its lines come when it is created.
function placeTrackerLines(content, page, trackers) {
  if(!(content || "").trim()) return content;
  let lines = content.trimEnd().split("\n");
  for(let t of trackers) {
    if(t.base || !t.on || t.page !== page) continue;
    let has = (from, to) => lines.slice(from, to).some(l => findBibleTracker(page, splitBibleLine(l).label) === t);
    if(page !== "<Cast>") {
      if(!has(0, lines.length)) lines.push((page === "<Hero>" || page === "<Outfit>" ? "  " : "") + trackerLine(t));
      continue;
    }
    // One line per person.
    let starts = lines.map((l, i) => l.trim() && bibleIndent(l) === 0 && splitBibleLine(l).label ? i : -1).filter(i => i >= 0);
    for(let k = starts.length - 1; k >= 0; k--) {
      let end = starts[k + 1] ?? lines.length;
      if(has(starts[k], end)) continue;
      while(end > starts[k] + 1 && !lines[end - 1].trim()) end--;
      lines.splice(end, 0, "  " + trackerLine(t));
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
  } else list.push(tracker = {...def, base: false, page, name, on: true, auto: false});
  window.currentBibleTrackers = normalizeBibleTrackers(list);
  tracker = findBibleTracker(tracker.page, tracker.name);
  localStorage[getBibleAutoKey(tracker.page)] = "1"; // following something means reading its page
  if(getActiveBibleTitle() === tracker.page && typeof storyBibleAutoUpdateCheckBox !== "undefined") storyBibleAutoUpdateCheckBox.checked = true;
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

// ── A request in plain words -> changes to the list ──
function buildTrackersInstruction(request) {
  let fr = getUiLanguage() === "fr";
  let pages = Object.keys(BIBLE_BASE_TRACKERS).map(p => p.slice(1, -1)).join(", ");
  let current = getBibleTrackers().map(t => `- ${getTrackerLabel(t)} (${t.page.slice(1, -1)}, ${t.type}${t.on ? "" : fr ? ", en pause" : ", paused"})`).join("\n");
  let overview = (storyOverviewEl?.value || "").trim().slice(0, 1200);
  let shape = `{"add":[{"name":"…","page":"Life","type":"list","start":"","per_day":0,"rule":"…"}],"pause":["…"],"resume":["…"]}`;
  return fr ? `Tu règles la liste de ce que suit une histoire interactive, d'après la demande du joueur. Fais exactement ce qu'il demande, rien de plus.

DEMANDE DU JOUEUR : """${request}"""

LISTE ACTUELLE :
${current}

HISTOIRE (contexte) : """${overview || "(non précisée)"}"""

RÈGLES :
- "add" : nouveaux éléments. Si un élément existant convient déjà, ne le recrée pas ; s'il est en pause, mets son nom dans "resume".
- "pause" : ce que le joueur ne veut plus suivre, avec le nom exact de la liste.
- "name" : libellé court en français (Courses, Ménage, Mana, Compétences).
- "page" : ${pages}. Hero = le corps, les compétences et l'esprit du héros ; Cast = une valeur pour CHAQUE personnage ; Outfit = vêtements ; World = lieux et groupes ; Plot = quêtes et intrigue ; Life = quotidien, logement, argent.
- "type" : text ; list (choses à faire, à acheter, à collecter) ; gauge (0 à 100 %, monte et descend souvent) ; level (rang ou compétence, progresse lentement) ; amount (nombre avec unité).
- Plusieurs compétences ou monnaies de même nature : un seul élément (Compétences, type level).
- "start" : valeur de départ si la demande ou l'histoire la donne (Cuisine 2 ; Épée 1), sinon "".
- "per_day" : seulement pour une gauge qui change d'elle-même, points par jour (propreté du logement : -10 ; mana qui remonte : 100). Sinon 0.
- "rule" : une phrase courte qui dit ce qui la fait changer, ou "".

Réponds UNIQUEMENT par ce JSON (noms de champs, pages et types en anglais) :
${shape}` : `You set up the list of what an interactive story follows, from the player's request. Do exactly what is asked, nothing more.

PLAYER'S REQUEST: """${request}"""

CURRENT LIST:
${current}

STORY (context): """${overview || "(not given)"}"""

RULES:
- "add": new items. If an existing item already fits, do not create it again; if it is paused, put its name in "resume".
- "pause": what the player no longer wants followed, with its exact name from the list.
- "name": short label (Shopping, Chores, Mana, Skills).
- "page": ${pages}. Hero = the hero's body, skills and mind; Cast = one value for EACH character; Outfit = clothes; World = places and groups; Plot = quests and plot; Life = daily life, home, money.
- "type": text; list (things to do, buy, collect); gauge (0 to 100%, often up and down); level (rank or skill, slow progress); amount (number with a unit).
- Several skills or currencies of the same kind: one item (Skills, type level).
- "start": starting value if the request or the story gives it (Cooking 2; Sword 1), else "".
- "per_day": only for a gauge that changes by itself, points per day (home cleanliness: -10; mana coming back: 100). Else 0.
- "rule": one short sentence saying what makes it change, or "".

Answer ONLY with this JSON:
${shape}`;
}

// Applies the AI's answer. Returns the names, or null when the answer is unusable.
function applyTrackersAnswer(raw) {
  let answer = parseLooseJson(raw);
  if(!answer || !["add", "pause", "resume"].some(k => Array.isArray(answer[k]))) return null;
  let done = {added: [], paused: []};
  let strings = v => (Array.isArray(v) ? v : []).filter(x => typeof x === "string").slice(0, 30);
  for(let name of strings(answer.pause)) {
    let bare = normalizeForMatch(name.replace(/\(.*$/, ""));
    for(let t of getBibleTrackers()) if(t.on && (normalizeForMatch(getTrackerLabel(t)) === bare || normalizeForMatch(t.name) === bare)) { t.on = false; done.paused.push(getTrackerLabel(t)); }
  }
  for(let name of strings(answer.resume)) {
    let bare = normalizeForMatch(name.replace(/\(.*$/, ""));
    let t = getBibleTrackers().find(t => !t.on && (normalizeForMatch(getTrackerLabel(t)) === bare || normalizeForMatch(t.name) === bare));
    if(t && addBibleTracker({name: t.name, page: t.page})) done.added.push(getTrackerLabel(t));
  }
  for(let def of (Array.isArray(answer.add) ? answer.add : []).filter(d => d && typeof d === "object").slice(0, 12)) {
    let t = addBibleTracker({name: def.name, page: `<${(def.page ?? "").toString().replace(/[<>]/g, "")}>`, type: def.type, start: def.start, perDay: def.per_day, rule: def.rule});
    if(t) done.added.push(getTrackerLabel(t));
  }
  return done;
}

async function requestTrackersFromModal() {
  let request = (window.bibleTrackersDraft || "").trim();
  if(!request || window.bibleTrackersBusy) return;
  let storyId = window.currentStoryId;
  window.bibleTrackersBusy = true;
  renderTrackersModal("");
  let status = uiT("track.failed");
  try {
    let done = null;
    for(let attempt = 0; attempt < 2 && !done; attempt++) {
      let reply = await askBibleReader(buildTrackersInstruction(request));
      if(window.currentStoryId !== storyId) return;
      done = applyTrackersAnswer(reply.text);
    }
    if(done) {
      window.bibleTrackersDraft = "";
      status = [done.added.length ? uiT("track.added", {names: done.added.join(", ")}) : "", done.paused.length ? uiT("track.paused", {names: done.paused.join(", ")}) : ""].filter(Boolean).join(" ") || uiT("track.nothing");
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
    <button onclick="requestTrackersFromModal()" style="margin-top:0.4rem;"${busy}>${uiT(busy ? "track.working" : "track.request")}</button>
    ${status ? `<div role="status" style="margin-top:0.4rem;color:var(--accent);">${escapeHtml(status)}</div>` : ""}
    <details style="margin-top:0.6rem;"><summary>${uiT("track.manual")}</summary>
      <div class="trackerFields">
        <input id="trackerNameInput" type="text" maxlength="40" placeholder="${escapeHtml(uiT("track.name"))}">
        <select id="trackerPageInput">${Object.keys(BIBLE_BASE_TRACKERS).map(p => `<option value="${p.slice(1, -1)}"${p === "<Life>" ? " selected" : ""}>${escapeHtml(getBiblePageLabel(p))}</option>`).join("")}</select>
        <select id="trackerTypeInput">${types("list")}</select>
        <input id="trackerStartInput" type="text" maxlength="80" placeholder="${escapeHtml(uiT("track.start"))}">
        <button onclick="addTrackerFromModal()">${uiT("track.add")}</button>
      </div></details></div>`];
  for(let page of Object.keys(BIBLE_BASE_TRACKERS)) {
    html.push(`<div class="modalSection" style="text-align:left;font-size:88%;"><div class="modalSectionTitle">${escapeHtml(getBiblePageLabel(page))}</div>`);
    list.forEach((t, i) => {
      if(t.page !== page) return;
      html.push(`<details class="trackerRow"><summary>
          <input type="checkbox" aria-label="${escapeHtml(uiT("track.follow", {name: getTrackerLabel(t)}))}" onclick="event.stopPropagation()" onchange="setTracker(${i},'on',this.checked)"${t.on ? " checked" : ""}>
          <span style="flex:1;${t.on ? "" : "opacity:0.55;"}">${escapeHtml(getTrackerLabel(t))}</span><span style="opacity:0.65;">${uiT(t.on ? "track.type." + t.type : "track.isPaused")}</span></summary>
        <div class="trackerFields">
          ${t.base ? "" : `<select aria-label="${escapeHtml(uiT("track.type"))}" onchange="setTracker(${i},'type',this.value)">${types(t.type)}</select>`}
          ${!t.base && t.type === "gauge" ? `<label>${uiT("track.perDay")} <input type="number" step="1" style="width:5rem;" value="${t.perDay}" onchange="setTracker(${i},'perDay',this.value)"></label>` : ""}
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
  if(!t || !["on", "type", "perDay", "rule"].includes(key)) return;
  t[key] = value;
  if(key !== "on") t.auto = false;
  window.currentBibleTrackers = normalizeBibleTrackers(getBibleTrackers());
  if(key === "on" && value) addBibleTracker({name: t.name, page: t.page});
  requestSaveCurrentStory({debounceMs: 400});
  if(key !== "rule") renderTrackersModal("");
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
