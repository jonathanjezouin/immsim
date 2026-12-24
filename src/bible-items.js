// Objects of the Story Bible: clothes, equipment, inventory.
// Plain script loaded by index.html; its functions are global.
//
// One line per object under its title:   Cape de brume : usée ; Discrétion +2
//                                         Manteau : mouillé ; convenable au travail
// The text part is free. "Name +2" is a numeric effect: the app adds it to the d20 when
// the fate judge says it applies. A tracker's "bonus" option lets the AI write such
// effects; without it only the player can.

const BIBLE_EFFECT_MAX = 5;
const BIBLE_EFFECT = /([\p{L}][\p{L}'’ ]{1,30}?) ([+\-−])(\d{1,2})(?![\d:]|\s*[%€$£])/gu;

function getItemEffects(text) {
  return [...(text || "").matchAll(BIBLE_EFFECT)].map(m => ({name: m[1].trim(), value: Math.min(BIBLE_EFFECT_MAX, Number(m[3])) * (m[2] === "+" ? 1 : -1)})).filter(e => e.value);
}

function itemEffectsKey(text) { return getItemEffects(text).map(e => normalizeForMatch(e.name) + e.value).sort().join("|"); }

// Text proposed by the AI: effects bounded, or removed when this tracker does not allow them.
function cleanItemText(tracker, text) {
  if(tracker?.type !== "item") return text;
  if(tracker.bonus) return text.replace(BIBLE_EFFECT, (m, name, sign, n) => `${name} ${sign}${Math.min(BIBLE_EFFECT_MAX, Number(n))}`);
  let indent = text.match(/^\s*/)[0];
  return indent + text.trim().replace(BIBLE_EFFECT, "").replace(/\(\s*\)/g, "").replace(/([;,])(\s*[;,])+/g, "$1").replace(/:\s*[;,]/, ":").replace(/[\s;,:]+$/, "").replace(/ {2,}/g, " ");
}

// Every object of the pages: {name, detail, effects, place: "worn" | "carried" | "stored", title}
// The same pages are asked for a dozen times per prompt or card: the last answers are kept.
const bibleItemsCache = new Map();
function getBibleItems(data) {
  let tabs = (data || getNotebookDataForScope("bible")).tabs;
  let key = JSON.stringify([getUiLanguage(), simOn(), getBibleTrackers(), tabs.map(t => [t.title, t.content])]), items = bibleItemsCache.get(key);
  if(!items) {
    if(bibleItemsCache.size >= 4) bibleItemsCache.clear();
    bibleItemsCache.set(key, items = findBibleItems(tabs));
  }
  return items.map(i => ({...i, effects: i.effects.map(e => ({...e}))}));
}
function findBibleItems(tabs) {
  let items = [];
  for(let tab of tabs) {
    if(!BIBLE_BASE_TRACKERS[tab.title] || !(tab.content || "").trim()) continue;
    let texts = tab.content.split("\n");
    texts.forEach((text, i) => {
      if(!text.trim()) return;
      let {tracker, item} = getLineTracker(tab.title, texts, i);
      if(tracker?.type !== "item") return;
      let {label, value} = splitBibleLine(text);
      let own = !item && findBibleTracker(tab.title, label) === tracker;
      let place = !tracker.base || tracker.name === "Inventory" ? "carried" : tracker.name === "Wearing now" ? "worn" : "stored";
      let push = (name, detail) => { if(name) items.push({name, detail, effects: getItemEffects(detail), place, title: getTrackerLabel(tracker)}); };
      if(!own && label) return push(label, value);
      if(!value || window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value)) return;
      // Written on one line ("robe ; manteau"), or an object without a colon.
      for(let part of own ? value.split(";") : [value]) {
        let name = part.split(/ [—–] |[;(,]/)[0].replace(/ [+\-−]\d+$/, "").trim();
        push(name.slice(0, 60), part.trim());
      }
    });
  }
  return items;
}

// ── Reading: put on, take off, pick up, lose ──
// Turns "Tenue portée : robe" into a title with the object on the next line. "none" is dropped.
function openBibleTitle(recs, rec) {
  let {head, value} = splitBibleLine(rec.text);
  if(!value) return null;
  rec.text = head.trimEnd();
  if(window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value)) return null;
  let child = {text: " ".repeat(bibleIndent(rec.text) + 2) + value, sent: ""};
  recs.splice(recs.indexOf(rec) + 1, 0, child);
  return child;
}

// Moves an object, with everything written about it, under another title; no destination = it is gone.
// Returns "" when applied, else the reason of the refusal.
function applyBibleItemMove(pages, byId, move, unread) {
  let find = id => byId[(id ?? "").toString().trim().toUpperCase()];
  let ownerOf = (title, rec) => {
    let live = pages[title].filter(r => !r.deleted);
    return getLineTracker(title, live.map(r => r.text), live.indexOf(rec));
  };
  let hit = find(move.id);
  if(!hit || hit.rec.deleted) return "unknown line";
  let from = ownerOf(hit.title, hit.rec);
  if(from.tracker?.type !== "item") return "not an object";
  if(!from.tracker.on) return "paused";
  if(!isQuoteInPassage(move.quote, unread(hit.title))) return "quote";

  let target = null, title = null, isStored = t => t?.base && t.name === "Stored", hasPlace = t => isStored(t) || (t?.base && t.name === "Inventory");
  if((move.to ?? "").toString().trim()) {
    target = find(move.to);
    if(!target || target.rec.deleted || target.rec === hit.rec) return "unknown destination";
    let to = ownerOf(target.title, target.rec);
    if(to.tracker?.type !== "item") return "unknown destination";
    if(!to.tracker.on) return "paused";
    if(to.tracker === from.tracker) {
      // Stored elsewhere, or from a pocket to a bag: only the place changes.
      if(!hasPlace(to.tracker) || !from.item || !(move.place || "").trim()) return "already there";
      hit.rec.text = setSimPlace(hit.rec.text, move.place);
      return "";
    }
    title = pages[target.title].find(r => !r.deleted && findBibleTracker(target.title, splitBibleLine(r.text).label) === to.tracker);
    if(!title) return "unknown destination";
  }

  let recs = pages[hit.title], rec = hit.rec;
  if(findBibleTracker(hit.title, splitBibleLine(rec.text).label) === from.tracker) {
    // The title itself: only when it holds a single object on its line.
    let {value} = splitBibleLine(rec.text);
    if(!value || value.includes(";") || window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value)) return "not an object";
    rec = openBibleTitle(recs, rec);
  }
  let start = recs.indexOf(rec), end = start + 1, level = bibleIndent(rec.text);
  while(end < recs.length && (recs[end].deleted || (recs[end].text.trim() && bibleIndent(recs[end].text) > level))) end++;
  let block = recs.splice(start, end - start).filter(r => !r.deleted);
  if(!title) { for(let r of block) r.deleted = true; return ""; }

  // "(bedroom closet)" or "(coat pocket)" is no longer true once the object has moved.
  let into = findBibleTracker(target.title, splitBibleLine(title.text).label);
  if(hasPlace(into) || hasPlace(from.tracker)) block[0].text = setSimPlace(block[0].text, hasPlace(into) ? move.place : "");
  let dest = pages[target.title];
  openBibleTitle(dest, title);
  let at = dest.indexOf(title) + 1, indent = bibleIndent(title.text) + 2;
  let texts = () => dest.map(r => r.deleted ? "" : r.text);
  for(let i = at; i < dest.length; i++) {
    if(dest[i].deleted || !dest[i].text.trim()) continue;
    let owner = getLineTracker(target.title, texts(), i);
    if(!owner.item || owner.tracker !== findBibleTracker(target.title, splitBibleLine(title.text).label)) break;
    if(i === dest.indexOf(title) + 1) indent = bibleIndent(dest[i].text);
    at = i + 1;
  }
  for(let r of block) r.text = " ".repeat(Math.max(0, bibleIndent(r.text) - level + indent)) + r.text.trim();
  dest.splice(at, 0, ...block);
  return "";
}

// ── In the story prompt ──
function getItemsPrompt() {
  let items = getBibleItems();
  let worn = items.filter(i => i.place === "worn");
  let effects = items.filter(i => i.place !== "stored" && i.effects.length);
  if(!worn.length && !effects.length) return "";
  let fr = getUiLanguage() === "fr";
  let colon = fr ? " : " : ": ";
  let show = i => literal(i.detail && i.detail !== i.name ? `${i.name} (${i.detail})` : i.name);
  let rules = getBibleTrackers().filter(t => t.on && t.type === "item" && t.rule).map(t => literal(getTrackerLabel(t) + colon + t.rule));
  let lines = [fr ? "# VÊTEMENTS ET OBJETS (depuis la bible — obéis silencieusement, ne récite jamais cette liste ni ses chiffres) :" : "# CLOTHES AND OBJECTS (from the bible — obey silently, never recite this list or its numbers):"];
  if(worn.length) {
    lines.push((fr ? "- Porté maintenant : " : "- Worn now: ") + worn.map(show).join(" ; "));
    lines.push(fr ? "- La tenue compte selon le lieu, la météo et l'occasion de cette histoire : inadaptée, sale ou étrange, elle peut gêner le héros ou faire réagir quelqu'un ; adaptée, elle passe inaperçue. Montre-le seulement quand cela pèse sur la scène." : "- The outfit matters for the place, weather and occasion of this story: unsuitable, dirty or strange, it may bother the hero or make someone react; suitable, it goes unnoticed. Show it only when it weighs on the scene.");
  }
  if(effects.length) lines.push((fr ? "- Effets : " : "- Effects: ") + effects.map(i => literal(i.name + colon + i.effects.map(e => `${e.name} ${formatFateModifier(e.value)}`).join(", "))).join(" ; ") + (fr ? ". Ils n'agissent que si l'objet est porté ou utilisé." : ". They only act when the object is worn or used."));
  if(rules.length) lines.push("- " + rules.join(" ; "));
  lines.push(fr ? "- Un objet rangé ailleurs n'est pas sous la main. N'invente ni objet possédé ni pouvoir absent de la bible." : "- An object stored elsewhere is not at hand. Do not invent an owned object or a power missing from the bible.");
  return lines.join("\n");
}

// ── Fate d20 ──
// Effects offered to the fate judge, which only says which ones apply.
function getFateEffects() {
  return getBibleItems().filter(i => i.place !== "stored").flatMap(i => i.effects.map(e => ({item: i.name, name: e.name, value: e.value, place: i.place})))
    .slice(0, 20).map((e, i) => ({...e, id: "E" + (i + 1)}));
}

function getFateEffectsRule(effects) {
  if(!effects.length) return "";
  let fr = getUiLanguage() === "fr";
  let list = effects.map(e => `${e.id} = ${sanitizeFateText(`${e.item}${fr ? " : " : ": "}${e.name}`, 90)} (${e.place === "worn" ? (fr ? "porté" : "worn") : (fr ? "transporté" : "carried")})`).join(" ; ");
  return fr ? `- EFFETS D'OBJETS : ${list}. Ajoute au JSON "effects":["E1"] avec ceux qui servent vraiment à CETTE action (un objet transporté ne compte que si l'action l'utilise), sinon "effects":[]. L'application ajoute leur bonus : ne les compte pas dans modifier.`
    : `- OBJECT EFFECTS: ${list}. Add to the JSON "effects":["E1"] with those that really serve THIS action (a carried object counts only if the action uses it), else "effects":[]. The app adds their bonus: do not count them in modifier.`;
}

// Adds the bonuses of the chosen effects. Same effect on several objects: they add up, within the maximum.
function applyFateEffects(parsed, effects) {
  let used = parsed.needsRoll ? effects.filter(e => (parsed.effects || []).includes(e.id)) : [];
  let sum = Math.max(-BIBLE_EFFECT_MAX, Math.min(BIBLE_EFFECT_MAX, used.reduce((n, e) => n + e.value, 0)));
  if(!used.length) return parsed;
  let reason = used.slice(0, 3).map(e => `${e.item} (${e.name} ${formatFateModifier(e.value)})`).join(", ");
  return {...parsed, modifier: parsed.modifier + sum, reasons: [reason, ...(parsed.reasons || [])].slice(0, 3)};
}
