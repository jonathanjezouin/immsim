// Story Bible: pages, cursors, change notices, AI updates and their prompts.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function regenerateBibleSection() {
  let bibleSection = getActiveBibleTitle();
  if(!bibleSection) return;
  const lastData = window.lastBibleGenerationData && (window.lastBibleGenerationData[bibleSection] ?? window.lastBibleGenerationData[bibleSection.replace(/[<>\s\/]/g,'')]);
  if (lastData) {
    const targetTextarea = window.notepadEditorEl;
    targetTextarea.value = lastData.existingContent;
    generateBibleSection({ isRegeneration: true, previousNewEvents: lastData.newEvents });
  } else {
    generateBibleSection();
  }
}

function capNewEventsForBible(text) {
  // Keep update deltas small: last ~40 paragraphs / 9000 chars. Prior state
  // already lives in EXISTING CONTENT + OVERVIEW, so old events add noise, not signal.
  // Tolerate being handed the cached {newEvents, existingContent} object (or anything else).
  if(text && typeof text === "object") text = text.newEvents ?? text.text ?? "";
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
// length then. The delta for an updater is storySoFar.slice(resolvedOffset).
// Because the anchor travels with the cursor, edits/summary splices/regen
// elsewhere in the text are resolved by finding the anchor (or its tail, or
// as a last resort its head) near the expected offset; if it is gone entirely we fall back to offset 0, i.e.
// re-read the (capped) recent story — always safe, just costs tokens. The
// story text itself is never mutated by this bookkeeping again (the old
// markers rendered as hidden empty lines that errored when clicked, leaked
// into exports, and broke whenever the text around them changed).

function getBibleSectionTitles() {
  return ["<Hero>", "<Cast>", "<Outfit>", "<World>", "<Plot>", "<Life>"];
}

function getSortedBibleTabs(data) {
  const order = getBibleSectionTitles();
  return (data.tabs || []).filter(t => order.includes(t.title)).sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title));
}

// "Auto-update" checkbox of each page: live state in localStorage, saved in each
// story as storyBibleAuto_Hero, storyBibleAuto_Cast, ...
function getBibleAutoKey(title) {
  return "storyBibleAutoCheckbox_" + (title || "").replace(/[<>\s\/]/g, "");
}

function onBibleAutoCheckboxChange(checked) {
  localStorage[getBibleAutoKey(getActiveBibleTitle())] = checked ? "1" : "";
}

function getBibleAutoFields(readFlag) {
  return Object.fromEntries(getBibleSectionTitles().map(title => ["storyBibleAuto_" + title.slice(1, -1), readFlag(title)]));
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
  // Last resort: the edit may sit inside the anchor's tail (breaking every
  // suffix). Fall back to the anchor's HEAD: resume the delta right after it,
  // re-reading at most the remaining anchor chars (harmless duplication).
  let prefixLens = [60, 30];
  for(let prefixLen of prefixLens) {
    if(prefixLen <= 0 || prefixLen >= anchor.length) continue;
    let needle = anchor.slice(0, prefixLen);
    let expectedPrefixEnd = expected - (anchor.length - prefixLen);
    let best = -1;
    let bestDist = Infinity;
    let idx = text.indexOf(needle);
    let guard = 0;
    while(idx !== -1 && guard < 10000) {
      guard++;
      let cand = idx + needle.length;
      let dist = Math.abs(cand - expectedPrefixEnd);
      if(dist < bestDist) { bestDist = dist; best = cand; }
      idx = text.indexOf(needle, idx + 1);
    }
    if(best >= 0) return best;
  }
  return 0;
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

function getBibleDeltaText(title, storyText) {
  let text = (storyText ?? "").toString();
  let offset = resolveBibleCursor(getBibleCursor(title), text);
  return capNewEventsForBible(stripBibleUpdateMarkers(text.slice(offset)));
}

function rewindBibleCursorBeforeLastParagraph(title, storyText) {
  let text = (storyText ?? "").toString();
  let trimmed = text.trimEnd();
  let lastBreak = trimmed.lastIndexOf("\n\n");
  let start = lastBreak >= 0 ? lastBreak + 2 : 0;
  let current = resolveBibleCursor(getBibleCursor(title), text);
  if(current > start) setBibleCursorAt(title, start, text);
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

// ─── Bible change tracking (v2.1.0): update only when needed + unseen notices ───
// After a generation, ONE triage judge reads the just-generated prose and
// decides which auto-checked bible sections truly changed; only those run
// their full updater (skipped sections keep their cursor, so their unconsumed
// delta is retained — v2.3.0 replaced the in-text <update_marker_*> with
// per-section bibleCursors in the story data). A section write whose text is
// identical to what was already there is dropped in code (no write, no
// timestamp).
// A real change records its changed lines on the tab (unseenLines): the
// quick-bar icon shows a pulsing count badge until that page is opened.
// Opening clears the badge and highlights the changed lines for that
// viewing; the highlights clear on panel close / tab switch / first edit.

function getJustGeneratedStoryText() {
  let full = (storySoFarEl?.value || "").toString();
  let base = (window.currentGenerationBaseText || "").toString();
  let tail = (base && full.startsWith(base)) ? full.slice(base.length) : full;
  return capNewEventsForBible(stripBibleUpdateMarkers(tail));
}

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

function applyBibleTabContent(tab, newContent) {
  // The single write path for AI bible updates: identical text is dropped
  // (no write, no timestamp bump, no notice); a real change records its
  // changed lines as unseen — or highlights them live when being viewed.
  if(!tab) return {changed:false, lines:[]};
  let before = (tab.content || "").toString();
  let after = (newContent ?? "").toString();
  if(before.trim() === after.trim()) return {changed:false, lines:[]};
  tab.content = after;
  tab.lastEditedTime = Date.now();
  let lines = noteBibleTabChanged(tab, before) || [];
  return {changed:true, lines};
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

function getBibleAutoUpdateCandidates() {
  let data = getNotebookDataForScope("bible");
  let out = [];
  for(let title of getBibleSectionTitles()) {
    let tab = (data.tabs || []).find(t => t.title === title);
    if(!tab || !(tab.content || "").trim()) continue;
    if(!localStorage[getBibleAutoKey(title)]) continue;
    if(window.generatingBibleSection && window.generatingBibleSection[title]) continue;
    out.push({title, content: (tab.content || "").toString()});
  }
  return out;
}

function getBibleSectionDigest(content) {
  let lines = (content || "").toString().split("\n").map(l => l.trim()).filter(Boolean);
  let shown = lines.slice(0, 14).map(l => l.length > 140 ? l.slice(0, 140).trim() + "…" : l);
  let extra = lines.length > shown.length ? `\n(+${lines.length - shown.length} more lines)` : "";
  return shown.join("\n") + extra;
}

function buildBibleTriageInstruction(candidates, newText) {
  let ownership = {
    "<Hero>": "the protagonist only — core traits, becoming/pull-friction/tastes if changing, inventory, where, body needs, temporary status, mood now",
    "<Cast>": "everyone else, one short entry per person — relation to the hero + what they want, optional core traits if shown, optional group link + stance toward the hero's change, active/inactive",
    "<Outfit>": "what the hero wears now, its condition snapshot now, and stored clothes/items",
    "<World>": "places (name — vibe/note) and groups/factions/world rules",
    "<Plot>": "what already happened (Done) and open threads with clues (Open)",
    "<Life>": "Clock (always first line), weather, weekly schedule, today's timed events, duties/deadlines, money",
  };
  let lines = [];
  lines.push("You are the Story Bible triage judge for an open-world text RPG. A new story passage was just generated. Decide which Story Bible sections genuinely need an update FROM THAT PASSAGE ALONE. Be strict: most passages touch only 0-2 sections. Updating a section that did not change wastes effort and risks rewriting settled facts, so omit every section not listed below as needed.");
  lines.push(`NEW STORY PASSAGE (judge only what happens or is established HERE, not earlier story): """${(newText || "").toString().trim()}"""`);
  lines.push("CANDIDATE SECTIONS (only these may be updated; each digest shows what is already recorded):");
  for(let c of (candidates || [])) {
    lines.push(`- ${c.title} — owns: ${ownership[c.title] || "this section"}. Already recorded:\n${getBibleSectionDigest(c.content) || "(empty)"}`);
  }
  lines.push("RULES:");
  lines.push("- Include a section ONLY if the passage establishes a NEW fact, changes an existing fact, or opens/resolves a thread in that section's ownership. A mere mention of an existing person, place or item, ordinary dialogue that reveals nothing new, or scenery already recorded is NOT a reason to update.");
  lines.push("- <Hero>: inventory gained/lost/used up, hero moved to a new where, body needs/status/mood materially changed (injured, ate, drank, slept, washed, got drunk…), becoming stage/pull/tastes genuinely shifted. Core traits change only on repeated/identity-shattering evidence.");
  lines.push("- <Cast>: a person first appears, a relation or want is revealed or changes, a core trait is established or genuinely changes (repeated evidence or an identity-shattering event only — a one-off mood or act is not enough), someone leaves or becomes inactive, a group link or stance toward the hero is shown.");
  lines.push("- <Outfit>: garments put on/removed/changed/stored, or the condition visibly worsens/improves (mud, rain, tearing, washing, repair).");
  lines.push("- <World>: a new place is established, or a new group/faction or world rule is revealed or changed.");
  lines.push("- <Plot>: a consequential event completes or opens a thread/clue, a goal succeeds or fails, a revelation lands. Pure travel, chat or mood with no consequence is not enough.");
  lines.push("- <Life>: include ONLY when the passage crosses a real time boundary (hours pass, a scene break, sleep/waking, travel taking hours, a new time of day or day) or when weather/schedule/today/duties/money change. Minutes passing inside one continuous scene do NOT need <Life> by themselves — a skipped <Life> keeps its cursor, so those minutes stay unconsumed and accumulate until the next <Life> update.");
  lines.push("- When in doubt, omit. A skipped section keeps its cursor, so nothing is lost: a later passage that truly touches it will still see this passage in its delta.");
  lines.push(`Output ONLY strict JSON, no markdown, no commentary: {"updates":[{"title":"<Hero>","reason":"<short, max 12 words>"}]}. Use an empty array if nothing needs updating. Titles must exactly match candidate titles.`);
  return lines.join("\n");
}

function parseBibleTriageJson(raw, candidates) {
  try {
    let text = (raw ?? "").toString().trim();
    if(!text) return null;
    let m = text.match(/\{[\s\S]*\}/);
    if(!m) return null;
    let o = JSON.parse(m[0]);
    if(!o || typeof o !== "object" || !Array.isArray(o.updates)) return null;
    let allowed = new Set((candidates || []).map(c => c.title));
    let wanted = new Set();
    for(let u of o.updates) {
      let title = (u?.title ?? "").toString().trim();
      if(allowed.has(title)) wanted.add(title);
    }
    // Keep canonical candidate order; reasons stay internal (log only).
    return (candidates || []).filter(c => wanted.has(c.title)).map(c => {
      let hit = o.updates.find(u => (u?.title ?? "").toString().trim() === c.title);
      return {title: c.title, reason: sanitizeFateText(hit?.reason, 120)};
    });
  } catch(e) { logIgnoredError(e, "parseBibleTriageJson"); return null; }
}

async function planBibleAutoUpdates(candidates, newText) {
  candidates = candidates || [];
  if(!candidates.length) return [];
  newText = (newText ?? "").toString().trim();
  if(!newText) return [];
  let instruction = "";
  try { instruction = buildBibleTriageInstruction(candidates, newText); } catch(e) { console.error(e); }
  let raw = "";
  try {
    let buf = "";
    let res = await ai({ instruction: instruction, onChunk: (d) => { if(d && !d.isFromStartWith && d.textChunk) buf += d.textChunk; } });
    raw = (buf || "").trim();
    if(!raw) {
      try { raw = ((res && (res.text ?? res.generatedText)) ?? String(res ?? "")).toString().trim(); } catch(e2) { logIgnoredError(e2, "planBibleAutoUpdates"); }
    }
  } catch(e) { console.error("bible triage call failed:", e); raw = ""; }
  let planned = parseBibleTriageJson(raw, candidates);
  if(!planned) {
    // Judge unreadable/failed: keep the bible fresh the old way (update every
    // auto-checked section) — the identical-text write gate still prevents
    // spurious notices for sections that did not actually change.
    if(aiDebug) console.log("bible triage: unreadable answer — falling back to all auto-checked sections");
    return candidates.map(c => c.title);
  }
  if(codeDebug || aiDebug) console.log("bible triage planned:", JSON.stringify(planned));
  return planned.map(p => p.title);
}

function revertLastAutoBibleUpdates() {
  try {
    let updates = window.lastAutoBibleUpdates;
    if(!updates || typeof updates !== "object") return 0;
    let keys = Object.keys(updates);
    if(!keys.length) return 0;
    let liveStoryId = window.currentStoryId ?? window.storyManager?.currentId;
    let freshData = getNotebookDataForScope("bible");
    let changed = false;
    let reverted = 0;
    for(let title of keys) {
      let rec = updates[title];
      if(!rec || rec.storyId !== liveStoryId) continue;
      let tab = freshData.tabs.find(t => t.title === title);
      if(!tab) continue;
      let current = (tab.content || "").trim();
      let after = (rec.after || "").trim();
      if(current === after) {
        tab.content = rec.before || "";
        tab.unseenLines = [];
        tab.unseenAt = 0;
        tab.lastEditedTime = Date.now();
        changed = true;
        reverted++;
      }
    }
    if(changed) {
      setNotebookDataForScope("bible", freshData);
      requestSaveCurrentStory({debounceMs: 400});
    }
    window.lastAutoBibleUpdates = {};
    return reverted;
  } catch(e) { console.error(e); return 0; }
}

// Shared end of a manual or automatic bible generation.
function saveGeneratedBibleTab(data, tab, content) {
  let applied = applyBibleTabContent(tab, content);
  if(applied.changed) {
    setNotebookDataForScope("bible", data);
    requestSaveCurrentStory({debounceMs: 400});
  }
  return applied;
}

function finishBibleGeneration(title) {
  window.generatingBibleSection[title] = false;
  window.generatingBibleSectionName = null;
  window.newEventsForPrompt = null;
  window.existingSectionContentForPrompt = null;
  try { updateLifeHud(); } catch(e) { logIgnoredError(e, "finishBibleGeneration"); }
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "finishBibleGeneration"); }
}

async function autoUpdateBibleSection(options) {
  if (!options || !options.title) return; // Needs to have something to run this.
  if (codeDebug) console.log("autoUpdateBibleSection");
  if (codeDebug) console.log("autoUpdateBibleSection : window :");
  if (codeDebug) console.log(window.appNotebookDate);
  const capturedStoryId = window.currentStoryId ?? window.storyManager?.currentId;
  const capturedEpoch = (window.bibleUpdateEpoch ?? 0);
  window.generatingBibleSection[options.title] = true;
  if (!getBibleSectionTitles().includes(options.title)) { window.generatingBibleSection[options.title] = false; return; }
  if (codeDebug) console.log("autoUpdateBibleSection : options.title : " + options.title);
  let data = getNotebookDataForScope("bible");
  if (codeDebug) console.log("autoUpdateBibleSection : data");
  if (codeDebug) console.log(data);
  let tab = data.tabs.find(t => t.title === options.title);
  if(!tab) { window.generatingBibleSection[options.title] = false; return; }
  if (codeDebug) console.log("autoUpdateBibleSection : tab");
  if (codeDebug) console.log(tab);

  // Auto-update always consumes fresh story text since this section's cursor
  // (v2.3.0; formerly since its in-text marker).
  // Never reuse window.lastBibleGenerationData here: that cache holds the delta
  // from the last manual generate, so reusing it would re-send stale events and
  // miss the latest changes (and it used to be stored as an object, which threw
  // inside capNewEventsForBible).
  let storyText = storySoFarEl.value;
  // Snapshot the exact text this delta was read from: on success the cursor
  // advances to ITS end, never consuming text written after the read.
  let consumedTextSnapshot = storyText;
  window.newEventsForPrompt = getBibleDeltaText(options.title, storyText);
  if (codeDebug) console.log("autoUpdateBibleSection : newEventsForPrompt : " + window.newEventsForPrompt);

  window.generatingBibleSectionName = options.title;
  let buffer = "";
  window.existingSectionContentForPrompt = localizeBibleText(tab.content).trim();

  // Refresh the regenerate cache with this fresh delta. The section's cursor
  // advances to end-of-that-snapshot only after a successful generation
  // (below) — on error/stop the delta stays unconsumed for the next turn.
  window.lastBibleGenerationData[options.title] = {
    newEvents: window.newEventsForPrompt,
    existingContent: window.existingSectionContentForPrompt
  };

  closeNotepadPanel();
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "autoUpdateBibleSection"); }

  let originalText = tab.content;

  window.currentAutoBibleGeneration[options.title] = ai({
    instruction: getBibleAutoUpdatePrompt(),
    onChunk: (data) => {
      if (!data.isFromStartWith) {
        buffer += data.textChunk;
      }
    }
  });

  let bibleData;
  let generatedContent = null;
  try {
    window.generatingBibleSection[options.title] = true;
    if (codeDebug) console.log("autoUpdateBibleSection : try : " + window.generatingBibleSection[options.title]);
    if (codeDebug) console.log("autoUpdateBibleSection : try2 : " + window.generatingBibleSection);
    bibleData = await window.currentAutoBibleGeneration[options.title]; 
    
    if (bibleData.stopReason === 'error' || bibleData.stopReason === 'user') {
      if (codeDebug) console.log("autoUpdateBibleSection : generateBibleSection : ifstop");
      generatedContent = null; // keep existing content on error / user stop
    } else {
      if (codeDebug) console.log("autoUpdateBibleSection : try : ifstop : else");
      generatedContent = localizeBibleText((buffer || "").trim() || originalText);
    }
  } catch (e) {
    console.error("AI call failed:", e);
  } finally {    
    if (codeDebug) console.log("autoUpdateBibleSection : finally");
    let liveStoryId = window.currentStoryId ?? window.storyManager?.currentId;
    let liveEpoch = (window.bibleUpdateEpoch ?? 0);
    if (generatedContent != null && liveStoryId === capturedStoryId && liveEpoch === capturedEpoch) {
      let freshData = getNotebookDataForScope("bible");
      let freshTab = freshData.tabs.find(t => t.title === options.title);
      if (freshTab) {
        let beforeContent = (freshTab.content || "").toString();
        let applied = saveGeneratedBibleTab(freshData, freshTab, generatedContent);
        if(applied.changed) {
          try {
            if(!window.lastAutoBibleUpdates || typeof window.lastAutoBibleUpdates !== "object") window.lastAutoBibleUpdates = {};
            window.lastAutoBibleUpdates[options.title] = {before: beforeContent, after: (generatedContent || "").toString(), storyId: capturedStoryId, at: Date.now()};
          } catch(e) { console.error(e); }
          if(codeDebug) console.log("autoUpdateBibleSection : updated " + options.title + " (" + applied.lines.length + " changed lines)");
        } else if(codeDebug) console.log("autoUpdateBibleSection : " + options.title + " unchanged — no write, no notice");
        // Successful generation consumes the delta (even when the identical-
        // text gate dropped the write): advance this section's cursor to the
        // end of the snapshot it was read from, and persist it.
        try { advanceBibleCursorToEnd(options.title, consumedTextSnapshot); requestSaveCurrentStory({debounceMs: 400}); } catch(e) { console.error(e); }
      }
    }
    try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "autoUpdateBibleSection"); } // generating flag is cleared just below; the update after that refreshes the icon
    
    if (bibleData && bibleData.stopReason !== 'error' && bibleData.stopReason !== 'user') {
      try { if(typeof storyBibleRegenBtn !== "undefined" && storyBibleRegenBtn) storyBibleRegenBtn.style.display = 'inline-block'; } catch(e) { logIgnoredError(e, "autoUpdateBibleSection"); }
    }
    
    window.currentAutoBibleGeneration[options.title] = null;
    finishBibleGeneration(options.title);
  }
}
  
async function generateBibleSection(options) {
  if (codeDebug) console.log("generateBibleSection");  
  saveNotepadEditorToActiveTab();
  const scope = getNotebookScope();
  const targetTabId = getNotebookDataForScope(scope).activeTabId;
  let extraDetails = prompt(uiT("misc.bibleOptionalPrompt"));
  if(extraDetails === null) return; // they clicked cancel
  window.bibleOptionalPrompt = extraDetails;
  if (options === undefined) options = {};
  
  let bibleSection = getActiveBibleTitle();
  if(!bibleSection) return;
  if (!getBibleSectionTitles().includes(bibleSection)) return;
  if (codeDebug) console.log("generateBibleSection : bibleSection : " + bibleSection);

  const { isRegeneration, previousNewEvents } = options;

  let storyText = storySoFarEl.value;
  // Snapshot for the cursor advance on success (v2.3.0; formerly the in-text
  // marker was moved to the end before the AI call).
  let consumedTextSnapshot = storyText;

  if (isRegeneration && previousNewEvents !== undefined && previousNewEvents !== null) {
    window.newEventsForPrompt = capNewEventsForBible(stripBibleUpdateMarkers(previousNewEvents));
  } else {
    window.newEventsForPrompt = getBibleDeltaText(bibleSection, storyText);
  }

  window.generatingBibleSectionName = bibleSection;
  let targetTextarea = window.notepadEditorEl;
  window.existingSectionContentForPrompt = localizeBibleText(window.notepadEditorEl.value).trim();
  if (!isRegeneration) {
    window.lastBibleGenerationData[bibleSection] = {
      newEvents: window.newEventsForPrompt,
      existingContent: window.existingSectionContentForPrompt
    };
  }

  storyBibleGenerateBtn.hidden = true;
  storyBibleRegenBtn.hidden = true;
  storyBibleDeleteBtn.disabled = true;
  storyBibleStopBtn.hidden = false;
  storyBibleLoader.hidden = false;
  closeNotepadBtn.disabled = true;
  notepadTabsSelectEl.disabled = true;

  let originalText = targetTextarea.value;
  let originalPlaceholder = targetTextarea.placeholder;
  targetTextarea.value = "";
  targetTextarea.placeholder = uiT("misc.loadingSec");

  window.currentBibleGeneration = ai({
    instruction: getBibleAutoUpdatePrompt(),
    // startWith: window.existingSectionContentForPrompt,
    onChunk: (data) => {
      if (!data.isFromStartWith) {
        targetTextarea.value += data.textChunk;
      }
    }
  });
    
  let bibleData;
  try {
    
    window.generatingBibleSection[bibleSection] = true;
    if (codeDebug) console.log("generateBibleSection : try : " + window.generatingBibleSection[bibleSection]);
    
    bibleData = await window.currentBibleGeneration; 
    
    if (bibleData.stopReason === 'error' || bibleData.stopReason === 'user') {
      targetTextarea.placeholder = originalPlaceholder;
      targetTextarea.value = originalText;
    } else {
      let finalValue = localizeBibleText(targetTextarea.value).trim();
      targetTextarea.value = finalValue;
      targetTextarea.placeholder = originalPlaceholder;
      window.notepadEditorEl.value = finalValue;
    }
  } catch (e) {
    console.error("AI call failed:", e);
    targetTextarea.value = originalText;
    targetTextarea.placeholder = originalPlaceholder;
  } finally {
    targetTextarea.placeholder = originalPlaceholder;
    if (bibleData && bibleData.stopReason !== 'error' && bibleData.stopReason !== 'user') {
      let freshData = getNotebookDataForScope(scope);
      let targetTab = freshData.tabs.find(t => t.id === targetTabId);
      if (targetTab) {
        saveGeneratedBibleTab(freshData, targetTab, window.notepadEditorEl.value.trim());
      }
      // Successful manual generation consumes the delta (a regeneration
      // reuses the cached delta and must not advance anything).
      if(!isRegeneration) {
        try { advanceBibleCursorToEnd(bibleSection, consumedTextSnapshot); requestSaveCurrentStory({debounceMs: 400}); } catch(e) { console.error(e); }
      }
    }
    storyBibleRegenBtn.hidden = (window.notepadEditorEl.value.trim() === "");
    storyBibleRegenBtn.disabled = false;
    storyBibleDeleteBtn.hidden = (window.notepadEditorEl.value.trim() === "");
    storyBibleDeleteBtn.disabled = false;
    storyBibleGenerateBtn.hidden = (window.notepadEditorEl.value.trim() !== "");
    storyBibleGenerateBtn.disabled = false;
    storyBibleStopBtn.hidden = true;
    storyBibleLoader.hidden = true;
    closeNotepadBtn.disabled = false;
    notepadTabsSelectEl.disabled = false;
    window.currentBibleGeneration = null;
    finishBibleGeneration(bibleSection);
  }
}

//  Helper function to build the combined story bible text
function getCombinedStoryBibleText(prompt) {
  if(window.bibleEnabled === false) return "";

  const order = getBibleSectionTitles();
  let sortedTabs = getSortedBibleTabs(getNotebookDataForScope("bible"));

  // Map content by title (not position), so missing tabs can't mislabel other sections.
  const contentByTitle = {};
  for (let t of (sortedTabs || [])) contentByTitle[t.title] = localizeBibleText(t.content).trim();
  const sectionContents = order.map(title => contentByTitle[title] || "");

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

function bibleSectionFormat(section) {
  if (codeDebug) console.log("bibleSectionFormat");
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
        "  Inventaire : (1 objet par ligne, utiles à l'intrigue uniquement)",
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
        "Tenue portée : (1-4 lignes, description simple)",
        "  État : (1 ligne, en ce moment, par ex. propre / froissé / mouillé / manche déchirée — s'aggrave avec le port prolongé, le voyage et la météo ; ne s'améliore que quand un lavage, un changement ou une réparation est montré)",
        "  Rangé : (Lieu — objet, 1 par ligne)",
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
        "Météo : (maintenant, plus une tendance si elle existe)",
        "Emploi du temps : (rythme hebdomadaire, par ex. lundi-vendredi 09:00-17:00 travail à la boulangerie ; mardi et jeudi 18:00 cours ; samedi marché le matin ; dimanche repos ; une nouvelle pratique ou réunion n'entre que lorsqu'elle est récurrente, pas au premier essai secret)",
        "Aujourd'hui : (événements et rendez-vous du jour courant avec HH:MM uniquement, ou aucun)",
        "Tâches : (corvées/obligations/échéances, par ex. Rendre le livre — échéance mercredi 3 juin 2026, 14:00 ; Payer le loyer (en retard) ; ou aucun — les besoins, statuts et l'état des vêtements ne vivent jamais ici)",
        "Argent : (solde + devise ; rythme du salaire et du loyer ; dernier mouvement uniquement)",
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
      ## Inventory: (1 item per line, plot-relevant only)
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
  `# Wearing now: (1-4 lines, plain description)
  ## Condition: (1 line snapshot as of now, e.g. clean / rumpled / wet / torn sleeve — worsens with long wear, travel and weather; resets only when washing, changing or repair is shown)
  ## Stored: (Place — item, 1 per line)`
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
      `Clock: (Weekday day Mon year, HH:MM 24h — always first line, never backwards)\nWeather: (now, plus turning trend if any)\nSchedule: (weekly pattern, e.g. Mon-Fri 09:00-17:00 work at bakery; Tue/Thu 18:00 class; Sat market morning; Sun rest; a new practice/meeting enters only once recurring/established, not on a first secret trial)\nToday: (HH:MM timed events/rendezvous for the current date only, or none)\nDuties: (chores/obligations/deadlines as "thing — due Weekday day Mon year, HH:MM" or "thing (overdue)", or none — needs, status and outfit condition never live here)\nMoney: (balance + currency; wage/rent pattern; last: latest movement)`
    );
  }
  
  lines = lines.filter(l => l); // filter out `null` lines
  let text = lines.join("\n")
    .replace(/^### /gm, "    ") // 4 spaces
    .replace(/^## /gm, "  ")    // 2 spaces
    .replace(/^# /gm, "");      // 0 spaces (parent);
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
