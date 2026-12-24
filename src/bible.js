// Story Bible: pages, cursors, change notices, AI updates and their prompts.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function capNewEventsForBible(text) {
  // Creating a page reads the recent story only: last ~40 paragraphs / 9000 chars.
  if(typeof text !== "string") text = String(text ?? "");
  let t = text.trim();
  if(!t) return t;
  let paras = t.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  if(paras.length > 40) paras = paras.slice(-40);
  let out = paras.join("\n\n").trim();
  if(out.length > 9000) out = out.slice(-9000).trim();
  return out;
}

function stripBibleUpdateMarkers(text) {
  // Legacy (pre-v2.3.0) helper: <update_marker_*> used to live INSIDE the
  // story text. They are now migrated to per-section cursors on load
  // (migrateLegacyBibleMarkers) and never written into the text anymore;
  // this strip remains only as a safety net for any stray literal marker
  // (e.g. pasted into the editor) reaching a prompt.
  let t = (text ?? "").toString();
  t = t.replace(/<update_marker_[a-z]+>/g, "");
  return t;
}

// ─── Bible update cursors (v2.3.0; replaces the in-text <update_marker_*> system) ───
// Each bible section remembers how much of the story it has already consumed
// as a cursor in the SAVED STORY DATA (bibleCursors), never in the story text:
//   { "<Hero>": {offset, anchor, len}, ... }
// offset = chars of storySoFar already consumed; anchor = the last <=120
// chars ending at offset (exact slice) at consumption time; len = story
// length then. The unread text of a page is storySoFar.slice(resolvedOffset).
// Because the anchor travels with the cursor, edits/summary splices/regen
// elsewhere in the text are resolved by finding the anchor (or its tail, or
// as a last resort its head) near the expected offset; if it is gone entirely
// the expected offset is kept: reading old text again would count it twice. The
// story text itself is never mutated by this bookkeeping again (the old
// markers rendered as hidden empty lines that errored when clicked, leaked
// into exports, and broke whenever the text around them changed).

function getBibleSectionTitles() {
  return ["<Hero>", "<Cast>", "<Outfit>", "<World>", "<Plot>", "<Life>"];
}

function getSortedBibleTabs(data) {
  const order = getBibleQuickPages().map(p => p.title); // as the icons
  return (data.tabs || []).filter(t => order.includes(t.title)).sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title));
}

// Saved flags storyBibleAuto_Hero, storyBibleAuto_Cast...: since v2.12.0 all pages are always
// read, so new saves have them all on. One that is off tells a story saved before that.
function getBibleAutoFields(readFlag) {
  return Object.fromEntries(getBibleSectionTitles().map(title => ["storyBibleAuto_" + title.slice(1, -1), readFlag(title)]));
}

// Pages that were not read automatically: after a long delay only the recent
// story is read (BIBLE_PASSAGE_MAX), not everything since the last reading.
function startReadingOldBiblePages(data) {
  let simPagesRead = data.lifeSim?.on && !data.lifeSim.legacy && data.bibleEnabled !== false;
  let text = storySoFarEl.value;
  for(let tab of getNotebookDataForScope("bible").tabs) {
    let title = tab.title;
    if(!getBibleSectionTitles().includes(title) || !(tab.content || "").trim() || data["storyBibleAuto_" + title.slice(1, -1)] || (simPagesRead && SIM_PAGES.includes(title))) continue;
    if(text.length - getBibleReadOffset(title, text) > BIBLE_PASSAGE_MAX) delete window.currentBibleCursors[title]; // see getBibleReadOffset
  }
}

function resolveBibleCursor(cursor, text) {
  text = (text ?? "").toString();
  if(!cursor || typeof cursor !== "object") return 0;
  let offset = parseInt(cursor.offset);
  if(!Number.isFinite(offset) || offset <= 0) return 0;
  let anchor = (cursor.anchor ?? "").toString();
  if(!anchor) return Math.min(offset, text.length);
  if(offset <= text.length && text.slice(offset - anchor.length, offset) === anchor) return offset;
  let expected = Math.min(offset, text.length);
  let suffixLens = [anchor.length, 90, 60, 30, 12];
  for(let suffixLen of suffixLens) {
    if(suffixLen <= 0 || suffixLen > anchor.length) continue;
    let needle = anchor.slice(-suffixLen);
    let best = -1;
    let bestDist = Infinity;
    let idx = text.indexOf(needle);
    let guard = 0;
    while(idx !== -1 && guard < 10000) {
      guard++;
      let cand = idx + needle.length;
      let dist = Math.abs(cand - expected);
      if(dist < bestDist) { bestDist = dist; best = cand; }
      if(dist === 0) break;
      idx = text.indexOf(needle, idx + 1);
    }
    if(best >= 0) return best;
  }
  // Last resort: the end of the anchor was edited. Find its head and resume after
  // that paragraph, which was already read.
  for(let prefixLen of [60, 30]) {
    if(prefixLen >= anchor.length) continue;
    let needle = anchor.slice(0, prefixLen);
    let expectedStart = expected - anchor.length;
    let best = -1;
    for(let idx = text.indexOf(needle); idx !== -1; idx = text.indexOf(needle, idx + 1)) {
      if(best < 0 || Math.abs(idx - expectedStart) < Math.abs(best - expectedStart)) best = idx;
    }
    if(best < 0) continue;
    let paragraphEnd = text.indexOf("\n\n", Math.min(text.length, best + anchor.length - 1));
    return paragraphEnd < 0 ? text.length : paragraphEnd;
  }
  return expected;
}

function normalizeBibleCursors(raw, storyText) {
  let out = {};
  if(!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  let hasText = storyText !== undefined && storyText !== null;
  let text = hasText ? storyText.toString() : "";
  for(let title of getBibleSectionTitles()) {
    let c = raw[title];
    if(!c || typeof c !== "object") continue;
    let offset = parseInt(c.offset);
    if(!Number.isFinite(offset) || offset < 0) continue;
    if(hasText) {
      let resolved = resolveBibleCursor(c, text);
      out[title] = {offset: resolved, anchor: text.slice(Math.max(0, resolved - 120), resolved), len: text.length};
    } else {
      let len = parseInt(c.len);
      out[title] = {offset, anchor: (c.anchor ?? "").toString().slice(-120), len: Number.isFinite(len) && len >= 0 ? len : offset};
    }
  }
  return out;
}

function getBibleCursor(title) {
  try { return (window.currentBibleCursors || {})[title] || null; } catch(e) { logIgnoredError(e, "getBibleCursor"); return null; }
}

function setBibleCursorAt(title, offset, text) {
  text = (text ?? "").toString();
  offset = parseInt(offset);
  if(!Number.isFinite(offset)) offset = 0;
  offset = Math.max(0, Math.min(offset, text.length));
  if(!window.currentBibleCursors || typeof window.currentBibleCursors !== "object") window.currentBibleCursors = {};
  window.currentBibleCursors[title] = {offset, anchor: text.slice(Math.max(0, offset - 120), offset), len: text.length};
  return window.currentBibleCursors[title];
}

function advanceBibleCursorToEnd(title, textSnapshot) {
  let text = (textSnapshot ?? "").toString();
  return setBibleCursorAt(title, text.length, text);
}

function cloneBibleCursors(raw) {
  try { return JSON.parse(JSON.stringify(raw || {})); } catch(e) { logIgnoredError(e, "cloneBibleCursors"); return {}; }
}

function clampBibleCursorsAfterTruncation(beforeText, afterText) {
  let before = (beforeText ?? "").toString();
  let after = (afterText ?? "").toString();
  if(!window.currentBibleCursors || typeof window.currentBibleCursors !== "object") return;
  for(let title of Object.keys(window.currentBibleCursors)) {
    let off = resolveBibleCursor(window.currentBibleCursors[title], before);
    if(off > after.length) setBibleCursorAt(title, after.length, after);
  }
}

function migrateLegacyBibleMarkers(text, rawCursors) {
  // One-time (idempotent) conversion of pre-v2.3.0 saves: strip every
  // <update_marker_*> from the story text and turn each marker's position
  // (last occurrence per section, matching the old lastIndexOf delta) into a
  // bibleCursors entry in the cleaned text. Sections without a marker keep
  // any existing cursor, else 0 (= delta is the whole story, as before).
  let t = (text ?? "").toString();
  let markerRe = /<update_marker_(hero|cast|outfit|world|plot|life)>/g;
  if(!markerRe.test(t)) return {text: t, cursors: normalizeBibleCursors(rawCursors, t)};
  markerRe.lastIndex = 0;
  let cleaned = "";
  let lastIdx = 0;
  let posByTitle = {};
  let m = null;
  while((m = markerRe.exec(t)) !== null) {
    cleaned += t.slice(lastIdx, m.index);
    let title = "<" + m[1].charAt(0).toUpperCase() + m[1].slice(1) + ">";
    posByTitle[title] = cleaned.length;
    lastIdx = m.index + m[0].length;
  }
  cleaned += t.slice(lastIdx);
  // Collapse 3+ newline runs left behind by removed marker paragraphs,
  // tracking exactly how many chars each collapse removes before a cursor.
  let removals = [];
  let collapsed = "";
  let last2 = 0;
  let nlRe = /\n{3,}/g;
  let nm = null;
  while((nm = nlRe.exec(cleaned)) !== null) {
    collapsed += cleaned.slice(last2, nm.index) + "\n\n";
    removals.push({start: nm.index + 2, len: nm[0].length - 2});
    last2 = nm.index + nm[0].length;
  }
  collapsed += cleaned.slice(last2);
  let leadingTrim = collapsed.length - collapsed.replace(/^\s+/, "").length;
  let finalText = collapsed.trim();
  let out = normalizeBibleCursors(rawCursors, finalText);
  for(let title of Object.keys(posByTitle)) {
    let p = posByTitle[title];
    let removedBefore = 0;
    for(let r of removals) {
      if(r.start + r.len <= p) removedBefore += r.len;
      else if(p > r.start) removedBefore += p - r.start;
    }
    let adjusted = p - removedBefore - leadingTrim;
    adjusted = Math.max(0, Math.min(adjusted, finalText.length));
    out[title] = {offset: adjusted, anchor: finalText.slice(Math.max(0, adjusted - 120), adjusted), len: finalText.length};
  }
  return {text: finalText, cursors: out};
}

// ─── Bible change tracking ───
// A real change records its changed lines on the tab (unseenLines): the
// quick-bar icon shows a pulsing count badge until that page is opened.
// Opening clears the badge and highlights the changed lines for that
// viewing; the highlights clear on panel close / tab switch / first edit.
// How the bible follows the story: see src/bible-reading.js.

function getBibleChangedLines(beforeText, afterText) {
  let splitLines = (t) => (t ?? "").toString().replace(/\r\n/g, "\n").split("\n");
  let a = splitLines(beforeText);
  let b = splitLines(afterText);
  let changedIdx = new Set();
  if(a.length * b.length <= 250000) {
    let n = a.length;
    let m = b.length;
    let dp = [];
    for(let i = 0; i <= n; i++) dp.push(new Array(m + 1).fill(0));
    for(let i = n - 1; i >= 0; i--) {
      for(let j = m - 1; j >= 0; j--) dp[i][j] = (a[i] === b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
    let i = 0;
    let j = 0;
    while(i < n && j < m) {
      if(a[i] === b[j]) { i++; j++; }
      else if(dp[i + 1][j] >= dp[i][j + 1]) i++;
      else { changedIdx.add(j); j++; }
    }
    while(j < m) { changedIdx.add(j); j++; }
  } else {
    let counts = new Map();
    for(let l of a) counts.set(l, (counts.get(l) || 0) + 1);
    b.forEach((l, idx) => { let c = counts.get(l) || 0; if(c > 0) counts.set(l, c - 1); else changedIdx.add(idx); });
  }
  let out = [];
  let seen = {};
  for(let idx = 0; idx < b.length; idx++) {
    if(!changedIdx.has(idx)) continue;
    let l = b[idx];
    if(!l.trim() || seen[l]) continue;
    seen[l] = 1;
    out.push(l);
    if(out.length >= 200) break;
  }
  return out;
}

function noteBibleTabChanged(tab, beforeContent) {
  // tab.content must already hold the AFTER text; the caller persists the data.
  let after = (tab?.content || "").toString();
  let before = (beforeContent ?? "").toString();
  if(!tab || before.trim() === after.trim()) return null;
  let lines = getBibleChangedLines(before, after);
  let viewing = isBibleTabBeingViewed(tab);
  tab.unseenLines = viewing ? [] : lines;
  tab.unseenAt = viewing ? 0 : Date.now();
  if(viewing) { try { setBibleViewHighlight(tab.title, lines); } catch(e) { console.error(e); } }
  return lines;
}

function getBibleHighlightRules() {
  try {
    let lines = window.bibleViewHighlightLines || [];
    let uniq = [];
    let seen = {};
    for(let l of lines) {
      let s = (l ?? "").toString().replace(/\r$/, "");
      if(!s.trim() || seen[s]) continue;
      seen[s] = 1;
      uniq.push(s);
    }
    if(!uniq.length) return [];
    let rules = [];
    for(let i = 0; i < uniq.length; i += 40) {
      let chunk = uniq.slice(i, i + 40).map(l => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      let pat = chunk.length === 1 ? chunk[0] : "(?:" + chunk.join("|") + ")";
      rules.push({match: new RegExp("^" + pat + "$", "gm"), style: "background-color:light-dark(rgba(217,119,6,0.32),rgba(251,191,36,0.34)); font-weight:600;"});
    }
    return rules;
  } catch(e) { console.error(e); return []; }
}

function refreshBibleChangedHighlights() {
  try {
    let lines = window.bibleViewHighlightLines || [];
    try {
      if(typeof bibleChangedNoticeEl !== "undefined" && bibleChangedNoticeEl) {
        if(lines.length) { bibleChangedNoticeEl.textContent = uiT("bible.changedNotice", {n: lines.length}); bibleChangedNoticeEl.hidden = false; }
        else bibleChangedNoticeEl.hidden = true;
      }
    } catch(e) { logIgnoredError(e, "refreshBibleChangedHighlights"); }
    if(!window.notepadEditorEl) return;
    let rules = getStoryTextStyleRules();
    let hl = getBibleHighlightRules();
    if(hl.length) rules = rules.concat(hl);
    if(window.notepadEditorEl.setTextStyleRules) window.notepadEditorEl.setTextStyleRules(rules);
    else if(window.notepadEditorEl.updateTextStyleRules) window.notepadEditorEl.updateTextStyleRules(rules);
  } catch(e) { console.error(e); }
}

function setBibleViewHighlight(title, lines) {
  window.bibleViewHighlightTitle = title || null;
  window.bibleViewHighlightLines = Array.isArray(lines) ? lines.slice() : [];
  refreshBibleChangedHighlights();
}

function clearBibleViewHighlight() {
  if(!window.bibleViewHighlightTitle && !(window.bibleViewHighlightLines || []).length) return;
  window.bibleViewHighlightTitle = null;
  window.bibleViewHighlightLines = [];
  refreshBibleChangedHighlights();
}

function finishBibleGeneration(title) {
  window.generatingBibleSection[title] = false;
  window.generatingBibleSectionName = null;
  window.newEventsForPrompt = null;
  window.existingSectionContentForPrompt = null;
  window.bibleOptionalPrompt = "";
  updateLifeHud();
  updateBibleQuickBar();
  updateStorySubmitLock();
}

// Buttons of the bible panel while the AI works on a page.
function setBiblePanelBusy(busy) {
  if(busy) window.userStoppedBible = false;
  let empty = !window.notepadEditorEl.value.trim();
  storyBibleGenerateBtn.hidden = busy || !empty;
  storyBibleRegenBtn.hidden = busy || empty;
  storyBibleDeleteBtn.hidden = !busy && empty;
  storyBibleDeleteBtn.disabled = busy;
  storyBibleStopBtn.hidden = !busy;
  storyBibleLoader.hidden = !busy;
  closeNotepadBtn.disabled = busy;
  notepadTabsSelectEl.disabled = busy;
}

// "Generate" button: writes an EMPTY page from the overview and the recent story.
// A page that has content is never rewritten: see src/bible-reading.js.
// options.extra: write the page just created again, with these details.
async function generateBibleSection(options) {
  let title = getActiveBibleTitle();
  if(!getBibleSectionTitles().includes(title)) return;
  if(window.currentlyGenerating || isBibleBusy()) { alert(uiT("bible.busy")); return; }
  let extra = options?.extra ?? prompt(uiT("misc.bibleOptionalPrompt"));
  if(extra === null) return; // they clicked cancel
  if(title === "<Outfit>" && simOn()) return makeSimWardrobe(extra.trim(), !!options);
  saveNotepadEditorToActiveTab();

  let editor = window.notepadEditorEl;
  let originalText = editor.value, originalPlaceholder = editor.placeholder;
  let storyText = storySoFarEl.value;
  let storyId = window.currentStoryId;
  window.bibleOptionalPrompt = extra;
  window.newEventsForPrompt = capNewEventsForBible(stripBibleUpdateMarkers(storyText));
  window.existingSectionContentForPrompt = "";
  window.generatingBibleSectionName = title;
  window.generatingBibleSection[title] = true;
  setBiblePanelBusy(true);

  let buffer = "", result = null;
  try {
    editor.value = "";
    editor.placeholder = uiT("misc.loadingSec");
    window.currentBibleGeneration = ai({
      instruction: getBibleAutoUpdatePrompt(),
      onChunk: d => { if(!d.isFromStartWith) { buffer += d.textChunk; editor.value = buffer; } }
    });
    updateStorySubmitLock();
    let data = await window.currentBibleGeneration;
    if(data.stopReason !== "error" && data.stopReason !== "user") result = localizeBibleText(buffer).trim() || null;
  } catch(e) { console.error("AI call failed:", e); }
  finally {
    window.currentBibleGeneration = null;
    editor.placeholder = originalPlaceholder;
    if(window.currentStoryId === storyId) {
      editor.value = result ?? originalText;
      if(result !== null) {
        let data = getNotebookDataForScope("bible");
        let tab = data.tabs.find(t => t.title === title);
        result = placeTrackerLines(result, title, getBibleTrackers());
        tab.content = result;
        if(simOn()) result = addSimCreatedPage(data, title);
        editor.value = result;
        tab.lastEditedTime = Date.now();
        noteBibleTabChanged(tab, originalText);
        setNotebookDataForScope("bible", data);
        advanceBibleCursorToEnd(title, storyText);
        // This page now starts from here: an older reading no longer applies to it.
        if(window.lastBibleReading) delete window.lastBibleReading.pages[title];
        window.lastBiblePageCreation = {title, content: result};
        requestSaveCurrentStory({debounceMs: 400});
      }
    }
    setBiblePanelBusy(false);
    finishBibleGeneration(title);
  }
}

//  Helper function to build the combined story bible text
// Written for a prompt: shortened to what the scene needs (src/prompt-size.js).
// action: what the player is about to do. max: chars at most, shared between the pages.
function getCombinedStoryBibleText(prompt, {action = "", max = 0} = {}) {

  const order = getBibleSectionTitles();
  let sortedTabs = getSortedBibleTabs(getNotebookDataForScope("bible"));

  // Map content by title (not position), so missing tabs can't mislabel other sections.
  const contentByTitle = {}, scene = prompt === true ? "" : getBriefScene(action);
  for (let t of (sortedTabs || [])) contentByTitle[t.title] = hideSimGuesses(localizeBibleText(getBriefBiblePage(t.title, t.content, scene))).trim();
  const sectionContents = fitBriefPages(order.map(title => contentByTitle[title] || ""), max);

   // If prompt=true, return array of objects with boolean + data (v2.3.0: the
   // old `marker` field is gone — sections track updates via bibleCursors).
  if (prompt === true) {
    let result = order.map((title, i) => ({
      hasContent: !!sectionContents[i],
      data: sortedTabs.find(t => t.title === title)
    }));
    return result;
  }

  if (sectionContents.every(c => !c)) return "";

  // Construct bible content as before
  const [heroInfo, castInfo, outfitInfo, worldInfo, plotInfo, lifeInfo] = sectionContents;

  let sections = [];
  
  const add = (title, content) => {
    let trimmed = (content || "").trim();
    if (trimmed && trimmed !== "undefined" && trimmed !== "(Not specified.)") {
      sections.push(`### ${title}:\n${literal(trimmed)}`);
    }
  };

  let frMode = getUiLanguage() === "fr";
  add(frMode ? "HÉROS" : "HERO", heroInfo);
  add(frMode ? "PERSONNAGES" : "CAST", castInfo);
  add(frMode ? "TENUE" : "OUTFIT", outfitInfo);
  add(frMode ? "MONDE" : "WORLD", worldInfo);
  add(frMode ? "INTRIGUE" : "PLOT", plotInfo);
  add(frMode ? "VIE" : "LIFE", lifeInfo);

  if (sections.length === 0) return "";

  let result = frMode ? `
  # DONNÉES DU MONDE PERSISTANTES (RÉFÉRENCE UNIQUEMENT)
  Voici un tableau de référence pour la cohérence du monde.
  - Ne suppose PAS que des personnages sont présents sauf si l'histoire les y place.
  - Ne « téléporte » PAS le joueur ; ce sont des détails de carte, pas la scène actuelle.
  - Utilise ceci UNIQUEMENT pour garder noms, traits et lieux cohérents.

  <world_knowledge_base>
  ${sections.join("\n\n")}
  </world_knowledge_base>`.trim() : `
  # PERSISTENT WORLD DATA (REFERENCE ONLY)
  The following is a lookup table for world consistency. 
  - DO NOT assume characters are present unless the story places them there.
  - DO NOT "teleport" the player; these are map details, not the current scene.
  - Use this ONLY to ensure names, traits, and layouts remain consistent.
  
  <world_knowledge_base>
  ${sections.join("\n\n")}
  </world_knowledge_base>`.trim();

  return result;
}
  
function getBibleAutoUpdatePrompt() {
  return (getUiLanguage() === "fr" ? bibleAutoUpdatePromptFr : bibleAutoUpdatePrompt).evaluateItem;
}

// The usual labels of a page. bibleSectionFormat (src/bible-trackers.js) adapts them to the tracking list.
function bibleSectionBaseFormat(section) {
  if (codeDebug) console.log("bibleSectionBaseFormat");
  let lines = [];
  let frMode = getUiLanguage() === "fr";
  if(frMode) {
    const formats = {
      "<Hero>": [
        "Nom :",
        "  Âge / apparence : (pas de vêtements, 1 ligne)",
        "  Traits : (centraux, qui changent lentement, 1 ligne, par ex. Courageux ; têtu — un nouveau comportement ou une nouvelle présentation va dans Évolution, pas ici)",
        "  Évolution : (uniquement si la présentation/l'histoire établit un changement, sinon omettre la ligne : direction dans les mots du héros ; étape curieux/essaie en secret/intermittent/à moitié assumé/public/intégré/en partance/abandonné ; privé ou public, connu de qui ; compétence par ex. débutant complet/s'entraîne seul/présentation en avance sur le goût ou la compétence)",
        "  Attirance / freins : (uniquement avec Évolution : attirance — curiosité, envie, fascination, ennui, envie d'être vu autrement ; freins — honte d'être vu en train d'essayer ou d'être mauvais, peur des moqueries ou du rejet, trahir l'ancien groupe/la famille/la foi/le travail, barrières du groupe, coût en temps/argent/corps ; peuvent s'accumuler jusqu'à ce que le héros hésite, évite, rechute ou abandonne)",
        "  Goûts : (uniquement si les goûts évoluent : maintenant ; s'éloigne de ; curieux de ; aime encore en privé — les anciens goûts et loyautés laissent des traces)",
        "  Lieu : (1 ligne, lieu uniquement — date, heure et météo vivent dans <Vie>)",
        "  Besoins : (besoins du corps uniquement, séparés par des points-virgules : Énergie ; Satiété ; Hygiène — en % si déjà numériques (garder les %), sinon mots simples comme fatigué, affamé ; baissent avec le temps, restaurés seulement par le sommeil, la nourriture ou la toilette montrés dans l'histoire)",
        "  Statut : (conditions temporaires uniquement, chacune avec sa fin, par ex. Ivre (jusqu'au mercredi 3 juin 2026, 20:00) ; Cheville foulée (jusqu'au samedi 6 juin 2026, 09:00) — ou aucun)",
        "  Humeur : (sentiments du moment uniquement, 1 ligne — les besoins et conditions vont dans les deux lignes ci-dessus, les vêtements dans <Tenue>, la date et l'heure dans <Vie>)",
      ],
      "<Cast>": [
        "Nom :",
        "  Statut : (actif / inactif ; plus une condition importante pour l'intrigue uniquement, avec sa fin si elle existe)",
        "  Apparence : (1 ligne, sans détail vestimentaire)",
        "  Traits : (optionnel : omettre complètement la ligne si rien n'est montré, jamais aucun ; caractère profond uniquement, qui change lentement, 1 ligne, mots courts séparés par des points-virgules, par ex. Courageux ; têtu — une humeur, une action ou une réplique isolée n'est pas un trait)",
        "  Relation / envie : (1 ligne, par ex. Mentor ; veut une dernière victoire ; uniquement si montré dans l'histoire : groupe Nom (membre/leader/pont/gardien/rejeté) ; attitude envers le changement du héros (soutien/moquerie/ignorance/menace))",
      ],
      "<Outfit>": [
        "Tenue portée : (les vêtements et accessoires portés, chacun avec son propre état : propre, froissé, mouillé, manche déchirée…)",
        "  Inventaire : (ce que le héros a sur lui, hors vêtements portés, avec sa place entre parenthèses : main, poche du manteau, sac à dos…)",
        "  Rangé : (vêtements et objets laissés ailleurs, avec l'endroit où ils sont)",
      ],
      "<World>": [
        "Lieu : (Nom — ambiance + note en 1 ligne)",
        "  Groupes / factions / règles : (Nom — ce qu'ils admirent et font ; ce qu'exige l'appartenance, par ex. rituel/compétence/tenue/temps/loyauté ; ce qu'ils moquent ou rejettent ; ou une simple règle du monde)",
      ],
      "<Plot>": [
        "Terminé : (ce qui s'est passé + résultat — les moments qui changent l'identité sont des événements ici ; l'Évolution elle-même vit dans <Héros>)",
        "  En cours : (fil + indice + où ça en est)",
      ],
      "<Life>": [
        "Horloge : (toujours la première ligne, jamais en arrière, par ex. mercredi 3 juin 2026, 14:00)",
        "Météo : (toujours une météo plausible pour le lieu et la saison, jamais Inconnu ; plus une tendance si elle existe)",
        "Emploi du temps : (rythme hebdomadaire, par ex. lundi-vendredi 09:00-17:00 travail à la boulangerie ; mardi et jeudi 18:00 cours ; samedi marché le matin ; dimanche repos ; une nouvelle pratique ou réunion n'entre que lorsqu'elle est récurrente, pas au premier essai secret)",
        "Aujourd'hui : (événements et rendez-vous du jour courant avec HH:MM uniquement, ou aucun)",
        "Tâches : (corvées/obligations/échéances, par ex. Rendre le livre — échéance mercredi 3 juin 2026, 14:00 ; Payer le loyer (en retard) ; ou aucun — les besoins, statuts et l'état des vêtements ne vivent jamais ici)",
        simOn() ? "Argent : (compte 1 420 € ; liquide 80 €, dans la monnaie du monde ; une seule somme si ce monde n'a pas de banque ; rien d'autre)" : "Argent : (solde + devise ; rythme du salaire et du loyer ; dernier mouvement uniquement)",
      ],
    };
    return (formats[section] || []).join("\n");
  }
  // <Hero> (protagonist: identity + inventory + now)
  if (section === "<Hero>") {
    lines.push(
      `# Name:
      ## Age / look: (no clothes, 1 line)
      ## Traits: (core, slow-changing only, 1 line, e.g. Brave; stubborn — new behaviour/presentation goes in Becoming below, not here)
      ## Becoming: (only if overview/story establishes a change, else omit: direction in hero's own words; stage curious/secretly trying/intermittent/half-claimed/public/integrated/leaving/given up; private or public, known to whom; competence e.g. complete beginner/practising alone/presentation ahead of taste or skill)
      ## Pull / friction: (only with Becoming: pull — curiosity, envy, attraction, boredom, wanting to be seen differently; friction — shame at being seen trying or being bad at it, fear of mockery/rejection, betraying old group/family/faith/work, gatekeeping, cost in time/money/body; can accumulate until hero hesitates, avoids, relapses or gives up)
      ## Tastes: (only if tastes are shifting: now; drifting from; curious about; still likes privately — former tastes/loyalties remain as residue)
      ## Where: (1 line, place only — date/time/weather live in <Life>)
      ## Needs: (body needs only, semicolon list: Energy / Food / Hygiene — as % if already numeric (keep %), else plain words like tired, hungry; decays as the clock passes, restored only by shown sleep, eating or washing)
      ## Status: (temporary conditions only, each with an end tied to the clock, e.g. Drunk (until Tue 3 Jun 2026, 20:00); Sprained ankle (until Fri 6 Jun 2026, 09:00) — or none)
      ## Now: (mood/feelings only, 1 line — needs and conditions go in the two lines above, clothes in <Outfit>, date/time in <Life>)`
    );
  }
  // <Cast> (other people only)
  if (section === "<Cast>") {
    lines.push(
  `# Name:
  ## Status: (active / inactive; plus a plot-critical condition only, with its until-time, if any)
  ## Look: (1 line, no clothes detail)
  ## Traits: (optional: omit completely if nothing is shown, never none; core disposition only, slow-changing, 1 line, short semicolon words e.g. Brave; stubborn — only when the overview/story shows it; a one-off mood, act or line of dialogue is not a trait)
  ## Relation / want: (1 line, e.g. Mentor; wants one last win; optional only if shown in story: group: Name (member/leader/bridge/gatekeeper/rejected); stance toward hero's change: supportive/mocking/unaware/threatened)`
    );
  }
  // <Outfit> (worn now + stored, simple)
  if (section === "<Outfit>") {
    lines.push(
  `# Wearing now: (clothes and accessories worn, each with its own state: clean, rumpled, wet, torn sleeve…)
  ## Inventory: (what the hero has on them, apart from clothes worn, with its place between brackets: hand, coat pocket, backpack…)
  ## Stored: (clothes and objects left elsewhere, with where they are)`
    );
  }
  // <World> (places + factions/rules)
  if (section === "<World>") {
    lines.push(
  `# Place: (Name — vibe + 1-line note)
  ## Groups / factions / rules: (Name — what they admire/do; belonging demands e.g. ritual/skill/dress/time/loyalty; what they mock or reject; or a plain world rule)`
    );
  }
  // <Plot> (done + open)
  if (section === "<Plot>") {
    lines.push(
      `# Done: (what happened + outcome — identity-changing moments are events here; the Becoming state itself lives in <Hero>)
      ## Open: (thread + clue + status)`
    );
  }
  // <Life> (clock + weather + weekly schedule + today + duties + money, canonical lines)
  if (section === "<Life>") {
    lines.push(
      `Clock: (Weekday day Mon year, HH:MM 24h — always first line, never backwards)\nWeather: (always a plausible weather for the place and season, never Not discovered; plus turning trend if any)\nSchedule: (weekly pattern, e.g. Mon-Fri 09:00-17:00 work at bakery; Tue/Thu 18:00 class; Sat market morning; Sun rest; a new practice/meeting enters only once recurring/established, not on a first secret trial)\nToday: (HH:MM timed events/rendezvous for the current date only, or none)\nDuties: (chores/obligations/deadlines as "thing — due Weekday day Mon year, HH:MM" or "thing (overdue)", or none — needs, status and outfit condition never live here)\n${simOn() ? "Money: (account 1420 €; cash 80 €, in the currency of the world; one sum if this world has no bank; nothing else)" : "Money: (balance + currency; wage/rent pattern; last: latest movement)"}`
    );
  }
  
  lines = lines.filter(l => l); // filter out `null` lines
  let text = lines.join("\n")
    .replace(/^[ \t]*### /gm, "    ") // 4 spaces
    .replace(/^[ \t]*## /gm, "  ")    // 2 spaces
    .replace(/^[ \t]*# /gm, "");      // 0 spaces (parent);
  return text;
}

function bibleSectionAdditionaInfo() {
  if (codeDebug) console.log("Running bibleSectionAdditionaInfo");
  let lines = [];
  
  if((window.bibleOptionalPrompt || "").trim() !== "") {
    lines.push(window.bibleOptionalPrompt.trim());
  }
  lines = lines.filter(l => l); // filter out `null` lines
  let text = lines.join("\n").trim();
  return text;
}
