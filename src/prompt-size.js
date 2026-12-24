// What is sent to the AI, kept short: pages reduced to what the scene needs, room left for the story.
// Plain script loaded by index.html; its functions are global.
//
// Nothing is removed from the pages themselves, only from the copy written in a prompt:
//   Cast    people out of the scene: one line each (their name always stays)
//   Plot    only the latest finished events (older ones are in the summaries)
//   Outfit  stored things: names, place by place (not for the reading, which needs their line)

const BRIEF_CAST_MIN = 4;     // a small cast is always written in full
const BRIEF_DONE_MAX = 10;
const BRIEF_STORED_MIN = 6;
const BRIEF_SCENE = 4000;     // chars of recent story that tell who is there

// Recent story, what the player is doing, and who is about to arrive.
function getBriefScene(extra = "") {
  let story = (window.storySoFarEl?.value || "").trim();
  if(!story && !extra) return "";
  let sim = simOn() ? getLifeSim() : null;
  return [story.slice(-BRIEF_SCENE), extra, sim?.move?.who, sim?.hook?.who].filter(Boolean).join("\n");
}

function shortBriefValue(text, max) { text = (text || "").trim(); return text.length <= max ? text : text.slice(0, max).replace(/\s+\S*$/, "") + "…"; }

// Lines of a page for a prompt; null = not written. Same order and count, so that the ids of the reading stay right.
// ids: for the reading, which must find each line as it is on the page.
function getBriefBibleLines(title, content, scene, ids) {
  let lines = (content || "").split("\n");
  if(!scene) return lines;
  if(title === "<Cast>") return briefCastLines(lines, scene, ids);
  if(title === "<Plot>") return briefDoneLines(lines);
  if(title === "<Outfit>" && !ids) return briefStoredLines(lines);
  return lines;
}
function getBriefBiblePage(title, content, scene) { return getBriefBibleLines(title, content, scene, false).filter(l => l !== null).join("\n"); }

function briefCastLines(lines, scene, ids) {
  let blocks = getSimCastBlocks(lines);
  if(blocks.length <= BRIEF_CAST_MIN) return lines;
  let said = new Set(normalizeForMatch(scene).split(" "));
  let value = (b, label) => { for(let i = b.from; i < b.to; i++) { let s = splitBibleLine(lines[i]); if(canonicalBibleLabel(s.label) === label) return s.value; } return ""; };
  // "her brother", "the nurse": a role also tells who is there, unless many people share the word.
  let roles = blocks.map(b => new Set(normalizeForMatch(value(b, "Status") + " " + value(b, "Relation / want")).split(" ").filter(w => w.length > 4)));
  let shared = w => roles.filter(r => r.has(w)).length > 2;
  blocks.forEach((b, k) => {
    let here = normalizeForMatch(b.name).split(" ").some((w, i) => (i === 0 || w.length > 3) && said.has(w)) || [...roles[k]].some(w => said.has(w) && !shared(w));
    if(here || b.to - b.from < 3) return;
    let kept = lines[b.from], status = value(b, "Status"), relation = value(b, "Relation / want");
    for(let i = b.from + 1; i < b.to; i++) if(!ids || canonicalBibleLabel(splitBibleLine(lines[i]).label) !== "Status") lines[i] = null;
    if(!ids) lines[b.from] = kept + " — " + [shortBriefValue(status, 70), shortBriefValue(relation, 90)].filter(Boolean).join(" ; ");
  });
  return lines;
}

function briefDoneLines(lines) {
  let at = lines.findIndex(l => canonicalBibleLabel(splitBibleLine(l).label) === "Done");
  if(at < 0) return lines;
  let older = n => simT(`(… ${n} plus anciens)`, `(… ${n} older)`), {head, value} = splitBibleLine(lines[at]), parts = value.split(/\s*;\s*/).filter(Boolean);
  if(parts.length > BRIEF_DONE_MAX) lines[at] = head + older(parts.length - BRIEF_DONE_MAX) + " ; " + parts.slice(-BRIEF_DONE_MAX).join(" ; ");
  let below = [];
  for(let i = at + 1; i < lines.length && !canonicalBibleLabel(splitBibleLine(lines[i]).label); i++) if(lines[i].trim()) below.push(i);
  // Only whole events: a deeper line belongs to the one above.
  let level = Math.min(...below.map(i => bibleIndent(lines[i]))), events = below.filter(i => bibleIndent(lines[i]) === level);
  if(events.length > BRIEF_DONE_MAX) {
    let first = events.at(-BRIEF_DONE_MAX);
    for(let i of below) if(i < first) lines[i] = null;
    lines[at] = lines[at].trimEnd() + " " + older(events.length - BRIEF_DONE_MAX);
  }
  return lines;
}

function briefStoredLines(lines) {
  let at = lines.findIndex(l => canonicalBibleLabel(splitBibleLine(l).label) === "Stored"), level = at < 0 ? 0 : bibleIndent(lines[at]);
  if(at < 0 || splitBibleLine(lines[at]).value) return lines;
  let end = at + 1, places = new Map(), n = 0;
  while(end < lines.length && (!lines[end].trim() || bibleIndent(lines[end]) > level)) end++;
  for(let i = at + 1; i < end; i++) {
    if(!lines[i].trim()) continue;
    let {label, value} = splitBibleLine(lines[i]), place = getSimPlace(value || label);
    if(!label || getItemEffects(value).length || bibleIndent(lines[i]) > bibleIndent(lines[at + 1])) return lines; // a richer list than expected: left as it is
    n++;
    places.set(place, [...(places.get(place) || []), label + (getSimCondition(value) < 0 ? ` (${shortBriefValue(value.replace(/\s*\([^()]*\)\s*$/, ""), 30)})` : "")]);
  }
  if(n <= BRIEF_STORED_MIN) return lines;
  for(let i = at + 1; i < end; i++) lines[i] = null;
  lines[at] = lines[at].trimEnd() + " " + [...places].map(([p, names]) => (p ? `[${p}] ` : "") + names.join(", ")).join(" ; ");
  return lines;
}

// Too long all the same: the longest pages are cut first, none disappears.
function fitBriefPages(texts, max) {
  let total = l => texts.reduce((n, t) => n + Math.min(t.length, l), 0), limit = Math.max(0, ...texts.map(t => t.length));
  if(!max || total(limit) <= max) return texts;
  let low = 0;
  while(limit - low > 1) { let mid = Math.floor((low + limit) / 2); if(total(mid) > max) limit = mid; else low = mid; }
  return texts.map(t => t.length <= low ? t : t.slice(0, Math.max(0, low - 2)).replace(/\n[^\n]*$/, "") + "\n…");
}

// ── Reading ──
// Labels already on the page need no model; the player's own rules always stay.
function getMissingBibleFormat(title, content) {
  let format = bibleSectionFormat(title);
  if(title === "<Cast>" || !(content || "").trim()) return format;
  let key = l => { let {label} = splitBibleLine(l); return canonicalBibleLabel(label) || normalizeForMatch(label); }, known = new Set(content.split("\n").map(key).filter(Boolean));
  // The usual labels need few words here; a page being created has the long version.
  let brief = simOn() ? {
    "Age / look": simT("(sans les vêtements)", "(no clothes)"),
    "Becoming": simT("(seulement si un changement d'identité est montré)", "(only if a change of identity is shown)"),
    "Pull / friction": simT("(seulement avec Évolution : ce qui attire ; ce qui retient)", "(only with Becoming: what attracts; what holds back)"),
    "Tastes": simT("(seulement si les goûts changent)", "(only if tastes change)"),
    "Status": simT("(états temporaires, chacun avec sa fin)", "(temporary conditions, each with its end)"),
    "Now": simT("(sentiments du moment)", "(feelings of the moment)"),
    "Groups / factions / rules": simT("(Nom — ce que le groupe admire, exige, rejette ; ou une règle du monde)", "(Name — what the group admires, demands, rejects; or a rule of the world)"),
    "Done": simT("(ce qui s'est passé, avec son résultat)", "(what happened, with its outcome)"),
    "Schedule": simT("(rythme hebdomadaire établi, par ex. lundi-vendredi 09:00-17:00 travail ; pas un premier essai)", "(established weekly pattern, e.g. Mon-Fri 09:00-17:00 work; not a first try)"),
    "Today": simT("(rendez-vous du jour, avec HH:MM)", "(today's appointments, with HH:MM)"),
  } : {};
  return format.split("\n").filter(l => {
    let t = findBibleTracker(title, splitBibleLine(l).label);
    return !known.has(key(l)) || !!t && (!t.base || !!t.rule);
  }).map(l => brief[key(l)] && !findBibleTracker(title, splitBibleLine(l).label)?.rule ? splitBibleLine(l).head + brief[key(l)] : l).join("\n");
}

// Could the passage bring someone who is not on the pages? A capitalised word nobody knows yet.
// In doubt, yes: it only makes the prompt a little longer.
const BRIEF_COMMON_WORDS = new Set("a ah alors apres au aucun aucune aujourd aussi autour aux avant avec ca car ce cela celle celui ces cet cette chaque chez comme comment dans de deja dehors demain depuis derriere des deux devant du elle elles en encore enfin ensuite entre est et hier ici il ils je la la bas le les leur leurs lui ma mais mes moi mon ne ni non nos notre nous on or ou oui par pas pendant personne plus pour pourquoi puis quand que quelle quelqu quelque quelques qui quoi sa sans se ses si silence soudain son sous sur ta tandis te tes toi ton tous tout toute tres trop tu un une vers voici voila vos votre vous y the an and as at before after but by for from he her here his how if in into it its my no not now of oh okay once one or our she so some someone still suddenly that their then there these they this those to we what when where while who why with yes you your i".split(" "));
function mayBringSomeoneNew(passage) {
  let known = new Set(normalizeForMatch(getNotebookDataForScope("bible").tabs.map(t => t.content || "").join("\n")).split(" "));
  let lower = new Set((passage || "").match(/(?<![\p{L}])\p{Ll}+/gu)?.map(normalizeForMatch) || []);
  return ((passage || "").match(/(?<![\p{L}])\p{Lu}[\p{L}-]+/gu) || []).some(w => normalizeForMatch(w).split(" ").some(x => x.length > 1 && !known.has(x) && !BRIEF_COMMON_WORDS.has(x) && !lower.has(x)));
}
// Could it bring a new object? Missed ones have their sheet asked at the next reading.
const BRIEF_THING_WORDS = /\b(achet\w*|pay\w*|paie\w*|vend\w*|offr\w*|offert\w*|cadeau\w*|recoi\w*|recu\w*|trouv\w*|ramass\w*|recuper\w*|empoch\w*|vol(e|er|ent|es|ee|a)|emprunt\w*|pret(e|er|es|ent)|donn\w*|tend\w*|remet\w*|confi\w*|fabriqu\w*|coud\w*|boutique\w*|magasin\w*|colis|enfil\w*|mets?|mis|mettre|port(e|er|es|ait)|pren\w*|pris\w*|sac|robe|chemise|manteau|veste|bague|collier|b(uy|ought)|pa(id|ys?)|s(ell|old)\w*|gift\w*|g(ave|ives?|iven)|hand(s|ed)|receiv\w*|f(ind|ound)\w*|pick\w*|st(eal|ole)\w*|borrow\w*|lends?|lent|takes?|took|made|makes?|shops?|stores?|parcel|wear\w*|puts?|dress|shirt|coat|jacket|ring|necklace)\b/;
function mayBringNewThing(passage) { return BRIEF_THING_WORDS.test(normalizeForMatch(passage)); }

// ── Room for the story ──
// Tokens of everything sent with the story: rules, pages, simulation, overview, and the answer to come.
function getStoryPromptOverhead(countTokens) {
  let before = window.processedStorySoFarText, text = "";
  try {
    window.processedStorySoFarText = "-";
    text = String((getUiLanguage() === "fr" ? sharedInstructionPrefixFr : sharedInstructionPrefix).evaluateItem || "");
  } catch(e) {
    logIgnoredError(e, "getStoryPromptOverhead");
    text = [window.storyOverviewEl?.value, getCombinedStoryBibleText(), getSimPrompt()].filter(Boolean).join("\n") + " ".repeat(6000);
  } finally { window.processedStorySoFarText = before; }
  return countTokens(text) + 900; // the task, the point of view, the answer
}
// Tokens the story may take before a summary is needed. Never under a third: a small limit must not
// turn the whole story into summaries.
function getStoryTokenRoom(limit, countTokens) { return Math.max(limit * 0.33, limit * 0.88 - getStoryPromptOverhead(countTokens)); }
