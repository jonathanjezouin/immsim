// Simulation and the story: bible pages, readings, prompts, verdict before an action.
// Plain script loaded by index.html; its functions are global. Rules: src/sim.js.
//
// Hidden traits never go into the bible pages: a page shows "?" and the truth stays in
// lifeSim. They are only sent to the story AI (to play them) and to the reading (to spot clues).

function getLifeSim() {
  if(!window.currentLifeSim) window.currentLifeSim = normalizeLifeSim({on: false}, true);
  return window.currentLifeSim;
}
function simOn() { return !!getLifeSim().on; }

function setCurrentLifeSim(data) {
  window.currentLifeSim = data;
  window.simRevealed = false;
  window.simTextMode = false;
  window.simGainPicks = null;
  rememberSimNeeds();
  rememberSimTraits(getLifeSim());
}

// ── Bible pages ──
function getSimTab(data, title) { return (data.tabs || []).find(t => t.title === title); }
function getSimNow(data) { return parseLifeClock(getSimTab(data, "<Life>")?.content || "")?.date.getTime() || 0; }
function getSimHeroValues(content) { return getSimNeedValues(getLifeSim(), lifeLineValue(content || "", "Needs")); }

// Lines [from, to[ of a block: replaces the value of a label, adds the line, or drops it (value null).
function setSimBlockLine(lines, from, to, label, value) {
  let i = -1, after = from;
  for(let k = from; k < to; k++) {
    let known = canonicalBibleLabel(splitBibleLine(lines[k]).label);
    if(known === label) { i = k; break; }
    if(["Name", "Age / look", "Look", "Status"].includes(known) && label === "Traits") after = k;
    if({Body: ["Name", "Age / look", "Traits"], Marks: ["Name", "Age / look", "Traits", "Body"], Skills: ["Traits", "Body", "Marks"]}[label]?.includes(known)) after = k;
    if(label === "Needs" && lines[k].trim()) after = k;
  }
  if(value === null) { if(i >= 0) lines.splice(i, 1); return i >= 0 ? to - 1 : to; }
  if(i >= 0) { lines[i] = splitBibleLine(lines[i]).head + value; return to; }
  lines.splice(after + 1, 0, "  " + (getUiLanguage() === "fr" ? window.BibleLang.LABELS_FR[label] + " : " : label + ": ") + value);
  return to + 1;
}

const SIM_SUSPECTED = /\s*\((?:soupçonnée?|suspected)\)\s*$/i;

// What is written on a Traits line -> {own: words outside the catalogue, sure: trait ids, order: both, as written}
function readSimTraitsLine(value) {
  let own = [], sure = [], order = [];
  if(window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value)) value = "";
  for(let seg of (value || "").split(";").map(s => s.trim()).filter(Boolean)) {
    if(/^\?+$/.test(seg) || SIM_SUSPECTED.test(seg)) continue;
    let t = simTraitByName(seg);
    if(t) sure.push(t.id); else own.push(seg);
    order.push(t ? t.id : seg);
  }
  return {own, sure, order};
}

// ── Traits in the player's own words ──
// The AI finds once which traits of the list they contradict; the player may correct it on the card.
function findSimOwnTrait(sim, word) { let key = normalizeForMatch(word); return sim.own.find(o => o.key === key) || null; }
function getSimOwnAgainst(sim, words) { return [...new Set(words.flatMap(w => findSimOwnTrait(sim, w)?.against || []))]; }

// Words of the Hero and Cast pages whose contradictions are still unknown.
function getSimUnknownOwnTraits(sim, data) {
  let words = ["<Hero>", "<Cast>"].flatMap(t => (getSimTab(data, t)?.content || "").split("\n")).filter(l => canonicalBibleLabel(splitBibleLine(l).label) === "Traits").flatMap(l => readSimTraitsLine(splitBibleLine(l).value).own);
  return words.filter((w, i) => normalizeForMatch(w) && !findSimOwnTrait(sim, w) && words.findIndex(x => normalizeForMatch(x) === normalizeForMatch(w)) === i).slice(0, 8);
}

function applySimOwnTraits(sim, answer, data) {
  let asked = getSimUnknownOwnTraits(sim, data);
  for(let o of (Array.isArray(answer) ? answer : []).filter(o => o && Array.isArray(o.against))) {
    let word = asked.find(w => normalizeForMatch(w) === normalizeForMatch(o.name));
    if(word && !findSimOwnTrait(sim, word)) sim.own.push({key: normalizeForMatch(word), against: [...new Set(o.against)].filter(simTrait).slice(0, 6), hand: false});
  }
}

// Own words against the traits of the list. The word wins, except against a trait written after it.
// Changes read and entries; a hidden trait that goes is replaced by another. tell(removed, kept): for the player.
function settleSimOwnTraits(sim, read, entries, pool, tell) {
  for(let word of [...read.own]) {
    let against = getSimOwnAgainst(sim, [word]), at = read.order.indexOf(word);
    let winner = read.sure.find(id => against.includes(id) && read.order.indexOf(id) > at && !entries.some(x => x.id === id && ["known", "found"].includes(x.state)));
    if(!winner) continue;
    read.own.splice(read.own.indexOf(word), 1);
    tell(word, winner);
  }
  let not = getSimOwnAgainst(sim, read.own), by = id => read.own.find(w => getSimOwnAgainst(sim, [w]).includes(id));
  for(let x of entries.filter(x => !x.frontOf && not.includes(x.id))) {
    entries.splice(0, entries.length, ...entries.filter(e => e !== x && e.frontOf !== x.id));
    if(["known", "found"].includes(x.state)) { tell(x.id, by(x.id)); continue; }
    let allowed = pool.filter(id => id !== x.id && !not.includes(id)), have = [...entries.map(e => e.id), ...read.sure];
    let id = simDrawTrait(have, [simTrait(x.id).family], allowed) || simDrawTrait(have, getSimHeroFamilies(), allowed);
    if(id) entries.push({id, state: "hidden", clues: []});
  }
  for(let id of read.sure.filter(id => not.includes(id) && !entries.some(x => x.id === id))) tell(id, by(id));
  read.sure = read.sure.filter(id => !not.includes(id));
  return not;
}

// A trait written by the player is a fact: it takes the place of those it contradicts, else of a hidden one.
// Returns the names of the pairs [removed, kept] the player could see.
function adoptSimTraits(entries, ids) {
  let lost = [];
  let drop = (out, by) => {
    if(by && ["known", "found"].includes(out.state)) lost.push([out.id, by]);
    entries.splice(0, entries.length, ...entries.filter(x => x !== out && x.frontOf !== out.id));
  };
  for(let id of simCompatibleTraits([...ids].reverse()).reverse()) { // of two that clash, the last written wins
    let e = entries.find(x => x.id === id);
    if(e && !["hidden", "suspected"].includes(e.state)) continue;
    if(e) { e.state = "known"; delete e.frontOf; } // written by the player: not a front any more
    let out = entries.filter(x => simTraitsClash(x.id, id));
    for(let x of out) drop(x, id);
    if(e) continue;
    let hidden = entries.filter(x => x.state === "hidden" && !x.frontOf);
    if(!out.length && hidden.length) drop(hidden.find(x => simTrait(x.id).family === simTrait(id).family) || hidden[0]);
    entries.push({id, state: "known", clues: []});
  }
  // Stories begun before this rule. The best established stays; the front of someone is an opposite on purpose.
  let rank = x => ["known", "found", "suspected", "hidden"].indexOf(x.state), kept = [];
  for(let x of entries.filter(x => !x.frontOf).sort((a, b) => rank(a) - rank(b))) {
    let by = kept.find(k => simTraitsClash(k.id, x.id));
    if(by) drop(x, by.id); else kept.push(x);
  }
  return lost;
}

function writeSimTraitsLine(own, entries, gender) {
  let of = states => entries.filter(x => states.includes(x.state));
  return [...own, ...of(["known", "found"]).map(x => simTraitName(x.id, gender)), ...of(["suspected"]).map(x => simTraitName(x.id, gender) + simT(" (soupçonné)", " (suspected)")),
    ...of(["hidden"]).filter(x => !x.frontOf).map(() => "?")].join(" ; ");
}

// People of the Cast page: [{name, from, to}] = their lines.
function getSimCastBlocks(lines) {
  let starts = [];
  lines.forEach((l, i) => {
    if(!l.trim() || bibleIndent(l)) return;
    let {label, value} = splitBibleLine(l);
    let known = canonicalBibleLabel(label);
    if(known && known !== "Name") return;
    let name = simText(known === "Name" ? value : label || value.split(/\s+[—–-]\s+/)[0], 60);
    if(name && !window.BibleLang.isNone(name) && !window.BibleLang.isUnknown(name)) starts.push({name, from: i});
  });
  return starts.map((s, k) => ({...s, to: starts[k + 1]?.from ?? lines.length}));
}

// ── People taken off the page by the player ──
// "Léa" also stands for "Léa Martin".
function isSimRemovedPerson(name) {
  if(!simOn()) return false;
  let a = ` ${simNpcKey(name)} `;
  return !!a.trim() && getLifeSim().removed.some(p => { let b = ` ${simNpcKey(p.name)} `; return !!b.trim() && (a.includes(b) || b.includes(a)); });
}

// Older pages: the state of the whole outfit goes (each garment has its own), a wrong weekday is corrected.
function tidySimPages(data) {
  let outfit = getSimTab(data, "<Outfit>"), life = getSimTab(data, "<Life>");
  if(outfit?.content) {
    let lines = outfit.content.split("\n");
    outfit.content = lines.filter((l, i) => { let o = l.trim() && getLineTracker("<Outfit>", lines, i); return !(o && !o.item && o.tracker && isRetiredTracker(o.tracker)); }).join("\n");
  }
  if(life?.content) life.content = window.BibleLang.fixWeekdays(life.content);
}

// Pages and sheets agree: draws the hero and the new people, writes the Traits and Needs lines.
// hints: person key -> what the scene showed of them. Returns what to tell the player.
function syncSimPages(data, hints) {
  if(!simOn()) return [];
  tidySimPages(data);
  let sim = getLifeSim(), now = getSimNow(data);
  let hero = getSimTab(data, "<Hero>"), cast = getSimTab(data, "<Cast>");
  let lost = [], note = (entries, ids, who, gender) => { for(let [out, by] of adoptSimTraits(entries, ids)) lost.push(simT(`${who}${simTraitName(out, gender)} : retiré, incompatible avec ${simTraitName(by, gender)}.`, `${who}${simTraitName(out, gender)}: removed, incompatible with ${simTraitName(by, gender)}.`)); };
  // Own words are settled first: what they contradict is neither drawn nor kept.
  let settle = (read, entries, pool, who, gender) => {
    let name = x => simTrait(x) ? simTraitName(x, gender) : x, seen = [];
    return settleSimOwnTraits(sim, read, entries, pool, (out, by) => {
      if(seen.includes(out)) return;
      seen.push(out);
      lost.push(simT(`${who}${name(out)} : retiré, incompatible avec ${name(by)}.`, `${who}${name(out)}: removed, incompatible with ${name(by)}.`));
    });
  };
  let read = readSimTraitsLine(lifeLineValue(hero?.content || "", "Traits"));
  let not = settle(read, sim.hero.traits, getSimHiddenPool(sim), "", sim.hero.gender), {own, sure} = read;
  if(!sim.started) {
    if(!(hero?.content || "").trim()) return []; // the hero is drawn once the story says who they are
    note(sim.hero.traits, sure, "", sim.hero.gender);
    simDrawHero(sim, own.length > 0, not);
  } else note(sim.hero.traits, sure, "", sim.hero.gender);
  sim.struggles = sim.struggles.filter(s => sim.hero.traits.some(x => x.id === s.from));
  if((hero?.content || "").trim()) {
    let lines = hero.content.split("\n");
    let values = getSimHeroValues(hero.content);
    let to = setSimBlockLine(lines, 0, lines.length, "Traits", writeSimTraitsLine(own, sim.hero.traits, sim.hero.gender));
    adoptSimBody(sim, lifeLineValue(hero.content, "Body"), now, isSimHeroMinor(data));
    to = setSimBlockLine(lines, 0, lines.length, "Body", writeSimBodyLine(sim, now) || null);
    adoptSimMarks(sim, lifeLineValue(hero.content, "Marks"), now);
    to = setSimBlockLine(lines, 0, lines.length, "Marks", writeSimMarksLine(sim, now) || null);
    to = lines.length;
    if(simSkillsOn()) {
      adoptSimSkills(sim, lifeLineValue(hero.content, "Skills"), now);
      to = setSimBlockLine(lines, 0, to, "Skills", writeSimSkillsLine(sim, now) || null);
    }
    to = lines.length;
    setSimBlockLine(lines, 0, to, "Needs", sim.needs.length ? writeSimNeedValues(sim, values) : null);
    hero.content = lines.join("\n");
  }
  if(!(cast?.content || "").trim()) return lost;
  let lines = cast.content.split("\n"), blocks = getSimCastBlocks(lines);
  sim.removed = sim.removed.filter(p => !blocks.some(b => simNpcKey(b.name) === simNpcKey(p.name))); // written again by the player
  // Same number of people, one name gone and one new: someone was renamed.
  let keys = blocks.map(b => simNpcKey(b.name)), here = Object.keys(sim.npcs).filter(k => !sim.npcs[k].away);
  let gone = here.filter(k => !keys.includes(k)), fresh = keys.filter(k => !sim.npcs[k]);
  if(gone.length === 1 && fresh.length === 1 && blocks.length === here.length) { sim.npcs[fresh[0]] = sim.npcs[gone[0]]; delete sim.npcs[gone[0]]; }
  // Someone removed from the page keeps their sheet, in case they come back, but plays no part.
  for(let k of Object.keys(sim.npcs)) sim.npcs[k].away = !keys.includes(k);
  for(let b of blocks.reverse()) {
    let key = simNpcKey(b.name), line = lines.slice(b.from, b.to).find(l => canonicalBibleLabel(splitBibleLine(l).label) === "Traits");
    let read = readSimTraitsLine(line ? splitBibleLine(line).value : "");
    if(sim.npcs[key]) sim.npcs[key].passer = false;
    let npc = sim.npcs[key] || simDrawNpc(sim, b.name, {...(hints || {})[key], not: [...((hints || {})[key]?.not || []), ...getSimOwnAgainst(sim, read.own), ...read.sure.flatMap(simClashesOf)]}, now);
    if(!npc) continue;
    npc.name = b.name;
    settle(read, npc.traits, getSimTraits().map(t => t.id), b.name + simT(" : ", ": "), npc.gender);
    note(npc.traits, read.sure, b.name + simT(" : ", ": "), npc.gender);
    let end = b.to;
    while(end > b.from + 1 && !lines[end - 1].trim()) end--;
    setSimBlockLine(lines, b.from, end, "Traits", writeSimTraitsLine(read.own, npc.traits, npc.gender));
  }
  cast.content = lines.join("\n");
  return lost;
}

// After a change made in the cards.
function syncSimPagesByHand() {
  syncOpenBiblePage();
  let data = getNotebookDataForScope("bible");
  let lost = syncSimPages(data);
  setNotebookDataForScope("bible", data);
  showBiblePagesAfterChange();
  if(lost.length) showStoryDriveNotice(lost.slice(0, 3).join("\n"));
  requestSaveCurrentStory({debounceMs: 400});
}

// Missing pages are written by the AI from the overview and the recent story, all at the same time,
// then the wardrobe (src/sim-wardrobe.js). Hero and Life must exist (without a clock nothing ever changes): if the AI fails, a minimal page
// is used. The Cast page is filled by the reading. Returns null if the work was dropped, else what
// was written, in the shape of a reading: cancelling that reading also takes these pages back.
async function ensureSimPages(storyText, isStale, extra) {
  let made = {end: null, pages: {}, sim: null};
  if(!storyText.trim()) return made;
  // Older stories: the clothes are read from the same point as the rest, not from further back.
  if(!getBibleCursor("<Outfit>") && getBibleCursor("<Life>")) window.currentBibleCursors["<Outfit>"] = simClone(getBibleCursor("<Life>"));
  syncOpenBiblePage();
  let jobs = [];
  for(let title of ["<Life>", "<Hero>", "<World>", "<Plot>"]) {
    let tab = getSimTab(getNotebookDataForScope("bible"), title), content = tab?.content || "";
    if(!tab || (title === "<Life>" ? parseLifeClock(content) : content.trim())) continue;
    jobs.push({title, created: !content.trim(), result: content});
  }
  let writing = jobs.filter(j => j.created);
  setBibleReadingBusy(writing.map(j => j.title), true);
  try {
    let replies = await Promise.all(writing.map(async job => {
      try { return await askBibleReader(getBibleCreationPrompt(job.title, storyText, extra), "create" + job.title); }
      catch(e) { logIgnoredError(e, "ensureSimPages"); return {stopped: "error"}; }
    }));
    if(isStale() || replies.some(r => r.stopped === "user")) return null;
    writing.forEach((job, i) => { job.result = localizeBibleText((replies[i].text || "").replace(/\*\*/g, "")).trim(); });
  } finally { setBibleReadingBusy(writing.map(j => j.title), false); }
  let write = ({title, created, result, rows}) => {
    syncOpenBiblePage();
    let data = getNotebookDataForScope("bible"), tab = getSimTab(data, title);
    if(created && (tab.content || "").trim()) return; // written by the player meanwhile
    if(title === "<Life>" && !parseLifeClock(result)) {
      let day = new Date();
      day.setHours(8, 0, 0, 0);
      result = (getUiLanguage() === "fr" ? "Horloge : " : "Clock: ") + window.BibleLang.formatDate(day, getUiLanguage() === "fr") + (result ? "\n" + result : "");
    }
    if(!result && ["<World>", "<Plot>"].includes(title)) return; // tried again after the next passage
    if(!result) result = title === "<Outfit>" ? simT("Tenue portée : Inconnu\n  Rangé : aucun", "Wearing now: Unknown\n  Stored: none") : simT("Nom : Inconnu", "Name: Unknown");
    let before = Object.fromEntries(data.tabs.map(t => [t.title, t.content || ""])), cursor = getBibleCursor(title);
    if(!made.sim) made.sim = simSnapshot(getLifeSim());
    tab.content = result;
    if(rows?.length) writeSimWardrobe(data, rows);
    tab.content = placeTrackerLines(tab.content, title, getBibleTrackers());
    tab.lastEditedTime = Date.now();
    if(created) { made.end = advanceBibleCursorToEnd(title, storyText); addSimCreatedPage(data, title); }
    for(let t of data.tabs) if((t.content || "") !== before[t.title]) made.pages = mergeBibleReadings(made.pages, {[t.title]: {before: before[t.title], after: t.content, cursor: t === tab ? cursor : getBibleCursor(t.title), created: created && t === tab}});
    setNotebookDataForScope("bible", data);
    showBiblePagesAfterChange();
    if(made.end) window.lastBibleReading = {...made};
  };
  jobs.forEach(write);
  // The clothes come last: they depend on the hero, their money and their world.
  let data = getNotebookDataForScope("bible"), outfit = getSimTab(data, "<Outfit>");
  if(outfit && !(outfit.content || "").trim()) {
    setBibleReadingBusy(["<Outfit>"], true);
    try {
      let rows = await askSimWardrobe(data, storyText, {extra}, isStale);
      if(!rows) return null;
      write({title: "<Outfit>", created: true, result: "", rows});
    } finally { setBibleReadingBusy(["<Outfit>"], false); }
  }
  return made;
}

// The prompt writing an empty page. It reads these globals (main.pjs), at once.
function getBibleCreationPrompt(title, storyText, extra) {
  window.newEventsForPrompt = capNewEventsForBible(stripBibleUpdateMarkers(storyText));
  window.existingSectionContentForPrompt = "";
  window.bibleOptionalPrompt = extra || "";
  window.generatingBibleSectionName = title;
  try { return getBibleAutoUpdatePrompt(); }
  finally { window.generatingBibleSectionName = null; window.newEventsForPrompt = null; window.existingSectionContentForPrompt = null; window.bibleOptionalPrompt = ""; }
}

// A page just written by the AI: its traits become entries of the sheets, its needs are dropped
// (only the player defines needs). Returns the page as it must be shown.
function addSimCreatedPage(data, title) {
  let tab = getSimTab(data, title), sim = getLifeSim(), hints = {};
  if(title === "<Hero>") {
    let ids = sim.started || sim.heroPick.length ? [] : readSimTraitsLine(lifeLineValue(tab.content, "Traits")).sure;
    ids = simCompatibleTraits(ids).slice(0, 3);
    let skills = readSimSkillsLine(lifeLineValue(tab.content, "Skills")).filter(s => s.band >= 0).slice(0, 5);
    let size = readSimBodyLine(lifeLineValue(tab.content, "Body")), marks = lifeLineValue(tab.content, "Marks");
    let lines = tab.content.split("\n").filter(l => !isSimOwnedLine(title, l));
    // The name must have its line, else nothing could fill it later.
    if(!lines.some(l => canonicalBibleLabel(splitBibleLine(l).label) === "Name")) {
      let i = lines.findIndex(l => l.trim()), bare = i >= 0 ? splitBibleLine(lines[i]) : {}, isName = !bare.label && bare.value && bare.value.length <= 60;
      if(!isName && i >= 0) lines[i] = "  " + lines[i].trim();
      lines.splice(Math.max(0, i), isName ? 1 : 0, simT("Nom : ", "Name: ") + (isName ? bare.value : simT("Inconnu", "Unknown")));
    }
    if(size.height && size.weight) setSimBlockLine(lines, 0, lines.length, "Body", `${formatSimHeight(size.height)}, ${formatSimWeight(size.weight)}`);
    if(readSimMarksLine(marks).length) setSimBlockLine(lines, 0, lines.length, "Marks", marks);
    if(skills.length) setSimBlockLine(lines, 0, lines.length, "Skills", skills.map(s => `${s.name} (${simSkillWord(s.band)})`).join(" ; "));
    if(ids.length) setSimBlockLine(lines, 0, lines.length, "Traits", ids.map(id => simTraitName(id)).join(" ; "));
    tab.content = lines.join("\n");
  }
  if(title === "<Cast>") {
    let lines = tab.content.split("\n");
    for(let b of getSimCastBlocks(lines).reverse()) if(isSimRemovedPerson(b.name)) lines.splice(b.from, b.to - b.from);
    for(let b of getSimCastBlocks(lines)) {
      let line = lines.slice(b.from, b.to).find(l => isSimOwnedLine(title, l));
      if(line) hints[simNpcKey(b.name)] = {shown: readSimTraitsLine(splitBibleLine(line).value).sure.slice(0, 1), quote: simT("Établi au début de l'histoire", "Established at the start of the story")};
    }
    tab.content = lines.filter(l => !isSimOwnedLine(title, l)).join("\n");
  }
  syncSimPages(data, hints);
  return tab.content;
}

// Pages with a card of the simulation.
const SIM_PAGES = ["<Hero>", "<Cast>", "<Outfit>", "<Life>"];

// ── Reading ──
// Time never freezes: each kind of activity takes at least a few minutes.
function getSimElapsed(elapsed, answer) {
  let floor = SIM_MINUTES[answer?.activity] ?? SIM_MINUTES.other;
  if(!elapsed) return {minutes: floor, asleep: 0};
  return elapsed.minutes >= floor ? elapsed : {minutes: floor, asleep: elapsed.asleep};
}

// The text really narrated: what the player only wanted (lines starting with ">") proves nothing.
function getSimNarrated(passage) { return passage.split(/\n+/).filter(l => !/^\s*>/.test(l)).join("\n"); }

function getSimPeopleIn(text) {
  let words = " " + normalizeForMatch(text) + " ";
  let now = getSimNow(getNotebookDataForScope("bible")), says = w => words.includes(" " + w + " ");
  let passer = n => n.passer && Math.abs(now - n.seen.t) < 12 * 3600000 && says(normalizeForMatch(n.name).split(" ").reduce((a, b) => b.length > a.length ? b : a));
  return Object.values(getLifeSim().npcs).filter(n => passer(n) || !n.away && normalizeForMatch(n.name).split(" ").some((w, i) => (i === 0 || w.length > 3) && w.length > 1 && words.includes(" " + w + " ")));
}

function getSimSignTargets(passage) {
  let sim = getLifeSim(), out = [];
  let open = t => t.state === "hidden" || t.state === "suspected";
  for(let t of sim.hero.traits) if(open(t)) out.push({who: "hero", id: t.id});
  for(let n of getSimPeopleIn(passage).slice(0, 6)) for(let t of n.traits) if(open(t)) out.push({who: n.name, id: t.id});
  return out;
}

// Extra part of the reading prompt: {text, shape}. Empty when this passage is not for the simulation.
function getSimReadingPart(titles, passage) {
  if(!simOn()) return {text: "", shape: ""};
  let sim = getLifeSim(), fr = getUiLanguage() === "fr", out = [], shape = [];
  let c = fr ? " : " : ": ";
  out.push(fr ? "SIMULATION (champ \"sim\" ; l'application calcule, toi tu repères des faits RACONTÉS dans le nouveau passage, chacun avec \"quote\" ; ce que le joueur veut seulement faire ne compte pas) :" : "SIMULATION (field \"sim\"; the app computes, you spot facts NARRATED in the new passage, each with a \"quote\"; what the player only wants does not count):");
  if(titles.includes("<Life>")) {
    out.push((fr ? `- "activity" : l'activité principale, une de ` : `- "activity": the main activity, one of `) + Object.keys(SIM_MINUTES).join(", ") + ".");
    shape.push(`"activity":"talk"`);
    out.push((fr ? `- "feelings" : 0 à 2 moments qui touchent vraiment LE HÉROS. "kind" parmi : ` : `- "feelings": 0 to 2 moments that really affect THE HERO. "kind" among: `) + SIM_FEELINGS.map(f => f.id).join(", ") + (fr ? `. "size" 1 léger, 2 net, 3 bouleversant. "why" : la cause en 2 à 6 mots, sans jugement.` : `. "size" 1 slight, 2 clear, 3 overwhelming. "why": the cause in 2 to 6 words, no judgement.`));
    shape.push(`"feelings":[{"kind":"joy","size":1,"why":"…","quote":"…"}]`);
    let acts = sim.needs.filter(n => n.refill !== "sleep");
    if(acts.length) {
      out.push((fr ? `- "acts" : le héros a réellement comblé un besoin. ` : `- "acts": the hero really filled a need. `) + acts.map(n => `${n.id} = ${n.name}${n.act ? ` (${n.act})` : ""}`).join(" ; ") + (fr ? `. "dose" small, normal ou big ; "minutes" si l'activité dure. Un acte peut remplir ou vider ("dose":"drain") plusieurs besoins (un effort intense vide le sommeil).` : `. "dose" small, normal or big; "minutes" if it lasts. One act may fill or drain ("dose":"drain") several needs (hard exercise drains sleep).`));
      shape.push(`"acts":[{"id":"${acts[0].id}","dose":"normal","minutes":0,"quote":"…"}]`);
    }
    if(sim.aims.length) {
      out.push((fr ? `- "aims" : un pas CONCRET du héros vers l'une de ces aspirations (rarement ; "size" 1 petit, 2 net, 3 majeur) : ` : `- "aims": a CONCRETE step of the hero toward one of these (rarely; "size" 1 small, 2 clear, 3 major): `) + sim.aims.map(a => `${a.id} = ${simT(simAimInfo(a.id).defFr, simAimInfo(a.id).defEn)}`).join(" ; "));
      shape.push(`"aims":[{"id":"${sim.aims[0].id}","size":1,"quote":"…"}]`);
    }
    for(let part of [getSimWorldReadingPart(), getSimHomesReadingPart()]) if(part) { out.push(part.text); shape.push(part.shape); }
    let projects = sim.projects.filter(p => p.done < p.sessions && !p.end);
    if(projects.length) {
      out.push((fr ? `- "projects" : une vraie séance de travail a eu lieu sur : ` : `- "projects": a real work session took place on: `) + projects.map(p => `${p.id} = ${p.name}`).join(" ; "));
      shape.push(`"projects":[{"id":"${projects[0].id}","quote":"…"}]`);
    }
    let skills = getSimSkillsReadingPart();
    for(let part of [skills, getSimBodyReadingPart(), getSimWearReadingPart(getNotebookDataForScope("bible"), passage), getSimPlacesReadingPart(getNotebookDataForScope("bible")), getSimSceneReadingPart()]) if(part) { out.push(part.text); if(part.shape) shape.push(part.shape); }
    if(sim.struggles.length) {
      out.push((fr ? `- "struggles" : le héros agit contre son penchant ("dir":1) ou y cède ("dir":-1) : ` : `- "struggles": the hero acts against the tendency ("dir":1) or gives in to it ("dir":-1): `) + sim.struggles.map(s => `${s.from} = ${simTraitName(s.from)} (${simTraitDef(s.from)})`).join(" ; "));
      shape.push(`"struggles":[{"id":"${sim.struggles[0].from}","dir":1,"quote":"…"}]`);
    }
    let unknown = [...(sim.hero.gender ? [] : ["hero"]), ...getSimPeopleIn(passage).filter(n => !n.gender).map(n => n.name)];
    if(unknown.length) {
      out.push((fr ? `- "genders" : si le texte ou les pages l'indiquent (accords, pronoms), "is" f, m ou x pour : ` : `- "genders": if the text or pages tell (pronouns), "is" f, m or x for: `) + unknown.join(", "));
      shape.push(`"genders":[{"who":"${unknown[0]}","is":"f"}]`);
    }
    let signs = getSimSignTargets(passage), bonds = sim.bonds.filter(b => b.active && (b.state === "hidden" || b.state === "suspected"));
    if(signs.length || bonds.length) {
      out.push((fr ? `- "signs" : un comportement VISIBLE qui trahit l'un de ces traits SECRETS ("strong":true seulement s'il le révèle sans doute possible). N'écris jamais ces noms ailleurs dans ta réponse. ` : `- "signs": a VISIBLE behaviour that betrays one of these SECRET traits ("strong":true only if it reveals it beyond doubt). Never write these names anywhere else in your answer. `)
        + [...signs.map(s => `${s.who}/${s.id} = ${simTraitDef(s.id)}`), ...bonds.map(b => `hero/bond_${b.need}_${b.kind} = ${sim.needs.find(n => n.id === b.need).name}${c}${simT(simBondInfo(b.kind).defFr, simBondInfo(b.kind).defEn)}`)].join(" ; "));
      shape.push(`"signs":[{"who":"hero","trait":"${signs[0]?.id || "id"}","strong":false,"quote":"…"}]`);
    }
    if(Object.keys(sim.npcs).length) {
      out.push(fr ? `- "trust" : la confiance d'une personne envers le héros change ("change" de -3 à 3 ; une politesse ne change rien).` : `- "trust": someone's trust in the hero changes ("change" from -3 to 3; mere politeness changes nothing).`);
      shape.push(`"trust":[{"who":"…","change":1,"quote":"…"}]`);
      out.push(fr ? `- "memory" : rarement, un acte du héros que cette personne n'oubliera pas (aide, mensonge, promesse, cadeau, trahison, humiliation). "what" : 3 à 8 mots qui complètent « se souvient que le héros… » ; "weight" de -3 (grave) à 3 (précieux).` : `- "memory": rarely, an act of the hero this person will not forget (help, lie, promise, gift, betrayal, humiliation). "what": 3 to 8 words completing "remembers that the hero…"; "weight" from -3 (grave) to 3 (precious).`);
      shape.push(`"memory":[{"who":"…","what":"…","weight":1,"quote":"…"}]`);
    }
  }
  let crew = titles.includes("<Life>") && getSimCrewReadingPart(passage);
  if(crew) { out.push(crew.text); shape.push(crew.shape); }
  if(titles.includes("<Cast>")) {
    // The long list of traits is only useful when someone may appear.
    let ids = mayBringSomeoneNew(passage) && getSimTraits().map(t => t.custom ? `${t.id} (${literal(t.frM)})` : t.id).join(", ");
    out.push((fr ? `- "people" : pour chaque personne NOUVELLE ajoutée aux Personnages : "gender" f, m ou x ; "close" 0 inconnue, 1 connaissance, 2 amie, 3 intime` : `- "people": for each NEW person added to Cast: "gender" f, m or x; "close" 0 stranger, 1 acquaintance, 2 friend, 3 intimate`)
      + (ids ? (fr ? ` ; "shown" : au plus 1 trait clairement montré ; "not" : traits que la scène contredit. Identifiants : ` : `; "shown": at most 1 trait clearly shown; "not": traits the scene contradicts. Ids: `) + ids : "")
      + (fr ? ". Ajoute une personne seulement si elle a un nom ou un rôle durable, pas un figurant." : ". Add a person only if they have a name or a lasting role, not an extra."));
    shape.push(`"people":[{"name":"…","gender":"f","close":0,${ids ? `"shown":[],"not":[],` : ""}"quote":"…"}]`);
  }
  let words = getSimUnknownOwnTraits(sim, getNotebookDataForScope("bible"));
  if(words.length) {
    out.push((fr ? `- "opposites" : pour chacun de ces traits de caractère écrits par le joueur (${words.map(w => literal(w)).join(" ; ")}), les identifiants qui le CONTREDISENT vraiment (0 à 6 ; une simple tension ne compte pas ; [] si aucun). Sans "quote". Identifiants : ` : `- "opposites": for each of these character traits written by the player (${words.map(w => literal(w)).join("; ")}), the ids that truly CONTRADICT it (0 to 6; mere tension does not count; [] if none). No "quote". Ids: `) + getSimTraits().map(t => t.custom ? `${t.id} (${literal(t.frM)})` : t.id).join(", "));
    shape.push(`"opposites":[{"name":${JSON.stringify(literal(words[0]))},"against":["${SIM_TRAITS[0].id}"]}]`);
  }
  out.push(fr ? "- Les lignes Traits, Corps, Marques, Compétences et Besoins sont écrites par l'application : n'y touche pas. Dans Attirance / freins, note le symptôme (évite la salle quand il y a du monde), jamais la cause supposée." : "- The Traits, Body, Marks, Skills and Needs lines are written by the app: never touch them. In Pull / friction, note the symptom (avoids the gym when it is crowded), never the supposed cause.");
  return {text: out.join("\n"), shape: `"sim":{${shape.join(",")}}`};
}

// The app owns these lines in simulation mode.
function isSimOwnedLine(title, text) {
  return simOn() && ["<Hero>", "<Cast>"].includes(title) && ["Traits", "Needs", ...(title === "<Hero>" ? ["Skills", "Body", "Marks"] : [])].includes(canonicalBibleLabel(splitBibleLine(text).label));
}

// Identity change: one stage at a time. Returns true when the edit jumps further.
function isSimStageJump(before, after) {
  let stage = v => { let n = " " + normalizeForMatch(v) + " "; return SIM_STAGES.findIndex(s => s.some(w => n.includes(" " + normalizeForMatch(w) + " "))); };
  let a = stage(before), b = stage(after);
  return b >= 0 && (a >= 0 ? Math.abs(b - a) > 1 : b > 1);
}

// What the bible says of daily life: late duties, debts, homes kept or neglected.
function getSimContext(data) {
  let life = getSimTab(data, "<Life>")?.content || "", ctx = {overdue: 0, debt: false, kept: 0, neglected: 0, people: Object.values(getLifeSim().npcs).some(n => !n.away)};
  let on = label => isBibleTracked("<Life>", label);
  if(on("Duties")) ctx.overdue = (lifeLineValue(life, "Duties").match(/\((?:en retard|overdue)\)/gi) || []).length;
  if(on("Money")) ctx.debt = (getNumberPieces("amount", lifeLineValue(life, "Money"))[0]?.num ?? 0) < 0;
  for(let t of getBibleTrackers()) {
    if(!t.on || t.base || t.page !== "<Life>" || t.type !== "gauge" || t.perDay >= 0) continue;
    let line = life.split("\n").find(l => findBibleTracker("<Life>", splitBibleLine(l).label) === t);
    let p = line && getNumberPieces("gauge", splitBibleLine(line).value)[0];
    if(p) { if(p.num < 25) ctx.neglected++; else if(p.num > 60) ctx.kept++; }
  }
  return addSimPlaceContext(getLifeSim(), ctx);
}

// data: pages after applyBibleReading. heroBefore: Hero page before it. time: {minutes, asleep, start}
function applySimReading(data, heroBefore, answer, time, passage, titles) {
  let sim = getLifeSim(), a = answer && typeof answer === "object" ? answer : {}, news = [];
  let told = getSimNarrated(passage);
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object" && isQuoteInPassage(x.quote, told)).slice(0, 8);
  let hints = {};
  applySimOwnTraits(sim, a.opposites, data);
  for(let g of (Array.isArray(a.genders) ? a.genders : []).filter(g => ["f", "m", "x"].includes(g?.is))) {
    let who = normalizeForMatch(g.who) === "hero" ? sim.hero : sim.npcs[simNpcKey(g.who)];
    if(who && !who.gender) who.gender = g.is;
  }
  if(titles.includes("<Cast>")) for(let p of list(a.people)) hints[simNpcKey(p.name)] = p;
  if(titles.includes("<Life>") && time.start) {
    let t = time.start + time.minutes * 60000;
    sim.before = sim.mood;
    sim.turn++;
    settleSimMove(sim, simText(a.event?.is, 10), time.start);
    simPayPending(sim, time.start);
    let onTheWay = sim.places.filter(p => p.route).map(p => p.id), works = sim.projects.filter(p => p.place && !p.applied);
    simAdvance(sim, time.start, time.minutes - time.asleep, time.asleep, getSimHeroValues(heroBefore), getSimContext(data));
    let hero = getSimTab(data, "<Hero>"), values = getSimHeroValues(hero?.content);
    for(let act of list(a.acts)) {
      let need = sim.needs.find(n => n.id === act.id);
      if(!need || values[need.id] === undefined) continue;
      if(act.dose === "drain") values[need.id] = simClamp(values[need.id] - 15, 0, 100);
      else values[need.id] = simFillNeed(sim, need, act.dose, Number(act.minutes) || time.minutes, values[need.id], t);
    }
    if(sim.needs.length && (hero?.content || "").trim()) hero.content = window.BibleLang.setLineValue(hero.content, "Needs", writeSimNeedValues(sim, values));
    for(let f of list(a.feelings).slice(0, 2)) simFeel(sim, f.kind, f.size, f.why, t);
    for(let s of list(a.aims).slice(0, 2)) news.push(["aim", s.id, simAimStep(sim, s.id, s.size, s.quote, t)]);
    for(let p of list(a.projects)) news.push(["project", p.id, simProjectSession(sim, p.id, t)]);
    news.push(...applySimPractice(sim, list(a.practice), time, t));
    news.push(...applySimBody(sim, a, list, time, t, isSimHeroMinor(data)));
    applySimMarks(sim, list(a.marks), t);
    if(a.scene) sim.scene = normalizeSimScene({...a.scene, near: a.scene.near ?? a.near});
    applySimSheets(sim, a.sheets, data);
    moveSimBagContents(sim, data, time.trades?.bags);
    applySimLooks(sim, data, time.minutes - time.asleep, t);
    sim.denied = (time.trades?.names || []).slice(0, 5);
    for(let s of list(a.struggles)) { let step = simStruggleStep(sim, s.id, Number(s.dir) || 0, t);
      news.push(["struggle", s.id, step]);
      if(step !== "done") continue;
      // The page still shows the old trait: read again, it would come back.
      let tab = getSimTab(data, "<Hero>"), lines = (tab?.content || "").split("\n"), {own} = readSimTraitsLine(lifeLineValue(tab?.content || "", "Traits"));
      if(!tab?.content) continue;
      setSimBlockLine(lines, 0, lines.length, "Traits", writeSimTraitsLine(own, sim.hero.traits, sim.hero.gender));
      tab.content = lines.join("\n");
    }
    for(let c of list(a.trust)) simTrustChange(sim, c.who, c.change, t);
    applySimPlaceReading(sim, a.place, list, t);
    for(let p of sim.places) if(onTheWay.includes(p.id) && !p.route) news.push(["arrival", p, "found"]);
    for(let w of works) if(w.applied) news.push(["work", w, "found"]);
    for(let n of getSimPeopleIn(told)) n.seen = {n: sim.turn, t};
    for(let m of list(a.memory).slice(0, 3)) { let npc = findSimNpc(sim, m.who); if(npc) simRemember(npc, m.what, Number(m.weight) || 0, t); }
    for(let s of list(a.signs)) {
      let isHero = normalizeForMatch(s.who) === "hero" || normalizeForMatch(s.who) === "heros";
      if(isHero && (s.trait ?? "").toString().startsWith("bond_")) {
        let b = sim.bonds.find(b => b.active && `bond_${b.need}_${b.kind}` === s.trait);
        if(b) news.push(["bond", b, simAddClue(b, s.quote, t, s.strong === true, false)]);
        continue;
      }
      let npc = isHero ? null : sim.npcs[simNpcKey(s.who)] || getSimPeopleIn(s.who)[0];
      let entry = (isHero ? sim.hero.traits : npc?.traits || []).find(x => x.id === s.trait);
      if(entry) news.push([isHero ? "hero" : "npc", entry.id, simAddClue(entry, s.quote, t, s.strong === true, !isHero && simIsDeep(npc, entry.id)), npc?.name]);
    }
    for(let k of Object.keys(sim.taste)) sim.taste[k] += (1 - sim.taste[k]) * 0.015;
    advanceSimThreadsAlone(sim, t);
    simDrawMove(sim, time.minutes / 60, t, getSimContext(data), getSimPeopleIn(told));
  }
  let lost = syncSimPages(data, hints);
  if(titles.includes("<Life>") && time.start) {
    if(applySimProfiles(sim, a.profiles)) lost.push(...syncSimPages(data)); // a hidden trait more: a "?" more on the page
    if(sim.needs.some(n => n.npc)) applySimStates(sim, list(a.states), getSimPeopleIn(told), time, time.start + time.minutes * 60000);
  }
  let said = [...describeSimNews(news.filter(n => n[2])), ...lost.slice(0, 3)], moved = sim.mood - sim.before;
  if(titles.includes("<Life>") && time.start && Math.abs(moved) >= 12) {
    let why = getSimTopCauses(sim, time.start + time.minutes * 60000).find(c => Math.sign(c.d) === Math.sign(moved))?.w;
    said.push((moved < 0 ? simT("Ton moral chute", "Your mood drops") : simT("Ton moral remonte", "Your mood lifts")) + (why ? simT(" : ", ": ") + why : "") + ".");
  }
  said.push(...(time.trades?.refused || []).slice(0, 3));
  if(said.length) showStoryDriveNotice(said.join("\n"));
}

function describeSimNews(news) {
  let say = ([kind, what, state, who]) => {
    let sure = state === "found", name = simTraitName(what, (kind === "npc" ? getLifeSim().npcs[simNpcKey(who)] : getLifeSim().hero)?.gender);
    if(kind === "hero") return sure ? simT(`Tu le sais maintenant : ${name}. L'assumer ou lutter ? Vois ta carte.`, `Now you know: ${name}. Accept it or fight it? See your card.`) : simT(`Tu te découvres peut-être : ${name} ?`, `You may be discovering in yourself: ${name}?`);
    if(kind === "npc") return sure ? simT(`${who} : tu en es sûr, ${name}.`, `${who}: you are sure, ${name}.`) : simT(`${who} : ${name} ?`, `${who}: ${name}?`);
    if(kind === "bond") return simT(`Un rapport particulier avec ${getLifeSim().needs.find(n => n.id === what.need)?.name} ${sure ? "est clair" : "se dessine"}.`, `A special relation with ${getLifeSim().needs.find(n => n.id === what.need)?.name} ${sure ? "is clear" : "is showing"}.`);
    if(kind === "arrival") return simT(`${what.name} : arrivée à ${what.at}.`, `${what.name}: arrived at ${what.at}.`);
    if(kind === "work") return simT(`Travaux finis : ${what.name}.`, `Works finished: ${what.name}.`);
    if(kind === "body") return simT(`Ton corps change : ${what}.`, `Your body changes: ${what}.`);
    if(kind === "skill") return state === "new" ? simT(`Nouvelle compétence : ${what}.`, `New skill: ${what}.`) : simT(`${what} : tu progresses (${state}).`, `${what}: you are improving (${state}).`);
    if(kind === "project") return simT(`Projet : ${state === "done" ? "accompli !" : "un palier est franchi."}`, `Project: ${state === "done" ? "accomplished!" : "a stage is reached."}`);
    if(kind === "struggle") return state === "done" ? simT(`Trait surmonté : ${name}. Il disparaît.`, `Trait overcome: ${name}. It is gone.`) : simT("Ton combat contre toi-même avance ou recule d'un cran.", "Your struggle with yourself moves one step.");
    if(state === "doubt") return simT(`${simAimName(what)} : tu espérais ressentir davantage.`, `${simAimName(what)}: you hoped to feel more.`);
    if(state === "illusion") return simT(`${simAimName(what)} : ce n'est pas ce qui te rend heureux.`, `${simAimName(what)}: this is not what makes you happy.`);
    return sure ? simT(`Voilà ce qui te rend heureux : ${simAimName(what)}.`, `This is what makes you happy: ${simAimName(what)}.`) : simT(`Et si ${simAimName(what)} comptait plus que tu ne crois ?`, `What if ${simAimName(what)} mattered more than you think?`);
  };
  return news.slice(0, 3).map(say);
}

// Clock buttons: the time that passes counts too.
function advanceSimByHand(heroBefore, startMs, minutes, sleeping) {
  if(!simOn()) return;
  let sim = getLifeSim();
  sim.before = sim.mood;
  simAdvance(sim, startMs, sleeping ? 0 : minutes, sleeping ? minutes : 0, getSimHeroValues(heroBefore), getSimContext(getNotebookDataForScope("bible")));
}

// ── Prompts ──
function getSimBand(n, cuts, words) { return words[cuts.filter(c => n >= c).length]; }

function getSimPrompt() {
  if(!simOn()) return "";
  let sim = getLifeSim(), fr = getUiLanguage() === "fr", out = [], fate = window.lastFate?.sim || null;
  let data = getNotebookDataForScope("bible"), values = getSimHeroValues(getSimTab(data, "<Hero>")?.content);
  let join = l => l.map(x => literal(x)).join(" ; ");
  out.push(fr ? "# SIMULATION — ces règles priment sur les conseils précédents. Tout ce qui suit est SECRET : montre-le par des actes et des sensations, ne le nomme jamais, ne cite aucun chiffre, sauf un prix." : "# SIMULATION — these rules override the advice above. All of this is SECRET: show it through acts and sensations, never name it, never quote a number, except a price.");
  out.push(fr ? "- Le monde ne cherche pas à plaire au joueur. Ce qu'il écrit est une INTENTION : si son action contient aussi le résultat ou la réaction de quelqu'un, ignore cette partie et raconte ce qui arrive vraiment. Rien ne s'obtient sans effort, délai ou contrepartie ; aucun sauvetage, compliment ou hasard heureux gratuit. Reste juste : la dureté vient du quotidien crédible, pas d'une avalanche de malheurs."
    : "- The world does not try to please the player. What they write is an INTENTION: if the action also contains its result or someone's reaction, ignore that part and tell what really happens. Nothing comes without effort, delay or trade-off; no free rescue, praise or lucky chance. Stay fair: hardship comes from credible daily life, not from an avalanche of misfortunes.");
  let length = typeof storyWritingLengthEl !== "undefined" ? storyWritingLengthEl.value : "";
  out.push((!length || length === "1" ? (fr ? "- Écris court : 60 à 120 mots. " : "- Write short: 60 to 120 words. ") : "- ") + (fr ? "Arrête-toi sur une situation qui appelle un choix, sans suggérer la réponse ni résumer. N'écris jamais une décision, une parole ou une pensée volontaire du héros que le joueur n'a pas écrite." : "Stop on a situation that calls for a choice, without hinting at the answer or summing up. Never write a decision, a line or a deliberate thought of the hero that the player did not write."));
  let mood = getSimBand(sim.mood, [15, 35, 50, 68], fr ? ["au plus bas : tout paraît lourd et inutile", "bas : irritable, peu d'élan, voit surtout ce qui manque", "fragile : un rien le touche", "stable", "bon : énergie, humour, curiosité"] : ["rock bottom: everything feels heavy and pointless", "low: irritable, little drive, mostly sees what is missing", "fragile: easily hurt", "steady", "good: energy, humour, curiosity"]);
  out.push((fr ? "- Le héros (le personnage du joueur) : moral " : "- The hero: mood ") + mood + (sim.will < 30 ? (fr ? " ; volonté presque épuisée" : "; willpower nearly spent") : "") + ".");
  let why = getSimTopCauses(sim, getSimNow(data)).filter(c => c.w !== simSomethingElse(-1) && c.w !== simSomethingElse(1));
  if(why.length) out.push((fr ? "- En ce moment, cela pèse ou porte : " : "- Right now, this weighs or lifts: ") + join(why.map(c => c.w + (c.d < 0 ? " (−)" : " (+)"))) + ".");
  let low = sim.needs.filter(n => values[n.id] < n.low && values[n.id] > 0);
  if(low.length) out.push((fr ? "- Besoins qui se font sentir : " : "- Needs making themselves felt: ") + join(low.map(n => n.name + (values[n.id] <= n.crit ? simT(" (grave)", " (severe)") : ""))) + (fr ? ". Le corps le montre dans la scène." : ". The body shows it in the scene."));
  for(let n of sim.needs.filter(n => values[n.id] <= 0)) out.push((fr ? "- LE CORPS DÉCIDE maintenant, même contre la volonté du joueur — " : "- THE BODY DECIDES now, even against the player's will — ") + literal(n.name) + (fr ? " à zéro : " : " at zero: ") + literal(n.zero || simT("le héros ne peut plus rien faire d'autre que subir ou combler ce besoin", "the hero can do nothing but suffer or fill this need")) + ".");
  let secret = sim.hero.traits.filter(t => t.state === "hidden" || t.state === "suspected"), open = sim.hero.traits.filter(t => t.state === "known" || t.state === "found");
  if(open.length) out.push((fr ? "- Caractère connu du héros : " : "- Known character of the hero: ") + open.map(t => `${simTraitName(t.id, sim.hero.gender)} (${simTraitDef(t.id)})${t.stance === "accept" ? simT(", assumé", ", accepted") : t.stance === "fight" ? simT(", qu'il combat", ", which they fight") : ""}`).join(" ; ") + ".");
  if(secret.length) out.push((fr ? "- Ce que le héros IGNORE de lui-même : " : "- What the hero does NOT know about themselves: ") + secret.map(t => simTraitDef(t.id)).join(" ; ") + (fr ? ". Quand la scène s'y prête, laisse-le affleurer une fois : une gêne, un élan, une facilité inattendue, la remarque d'un proche. N'explique jamais, et n'agis jamais à la place du joueur." : ". When the scene lends itself to it, let it surface once: unease, an impulse, unexpected ease, a remark from someone close. Never explain, and never act in the player's place."));
  for(let b of sim.bonds.filter(b => b.active)) out.push((fr ? "- Rapport particulier du héros avec " : "- The hero's special relation with ") + literal(sim.needs.find(n => n.id === b.need)?.name || "") + (fr ? " : " : ": ") + simT(simBondInfo(b.kind).defFr, simBondInfo(b.kind).defEn) + (fr ? ". Montre le vécu et ce que cela coûte ; sans le glorifier, sans méthode ni chiffres." : ". Show the lived experience and what it costs; without glorifying it, no method or figures."));
  for(let s of sim.struggles) out.push((fr ? "- Le héros lutte contre un trait pour s'en défaire : " : "- The hero fights a trait to be rid of it: ") + `${simTraitName(s.from, sim.hero.gender)} (${simT(...SIM_FADES[s.stage])})` + (fr ? ". Rechutes et maladresses sont normales, surtout sous stress." : ". Relapses and clumsiness are normal, above all under stress."));
  let skills = getSimSkillsPrompt();
  if(skills) out.push(skills);
  for(let part of [getSimBodyPrompt(isSimHeroMinor(data)), getSimFreePrompt()]) if(part) out.push(part);
  let tail = (window.storySoFarEl?.value || "").slice(-2500);
  let people = getSimPeopleIn(tail).slice(0, 5);
  if(people.length) {
    out.push(fr ? "- PERSONNES PRÉSENTES : elles ont leur vie et leur intérêt propre, peuvent refuser, mentir, partir, se tromper. Joue leur caractère par leurs choix ; ne l'explique jamais." : "- PEOPLE PRESENT: they have their own life and interests, may refuse, lie, leave, be wrong. Play their character through their choices; never explain it.");
    for(let n of people) {
      let front = n.traits.find(x => x.frontOf), hides = front && n.trust < 60 ? front.frontOf : "";
      let shown = n.traits.filter(x => !x.frontOf && x.id !== hides).map(x => simTraitDef(x.id)).join(" ; ");
      out.push(`  - ${literal(n.name)} (${simT("envers le héros", "toward the hero")} : ${getSimTrustWord(n.trust).toLowerCase()}) : ${shown}` + (hides ? simT(`. FAÇADE : paraît l'inverse de sa vraie nature (${simTraitDef(hides)}) — il ou elle affiche : ${simTraitDef(front.id)} ; de rares détails sonnent faux`, `. FRONT: seems the opposite of their true nature (${simTraitDef(hides)}) — displays: ${simTraitDef(front.id)}; rare details ring false`) : "") + getSimCrewPrompt(sim, n, getSimNow(data)) + getSimWillPrompt(n, getSimNow(data)) + ".");
    }
  }
  out.push(getSimWillRules());
  out.push(getSimWearPrompt(people));
  for(let part of [getSimHomesPrompt(), getSimWorldPrompt()]) if(part) out.push(part);
  if(fate) {
    if(fate.choice === "force") out.push(fr ? "- Le héros se FORCE à agir alors qu'il n'en a plus la force : montre ce que cela lui coûte." : "- The hero FORCES themselves though they have no strength left: show what it costs.");
    else if(fate.choice === "half") out.push(fr ? "- Le héros agit sans conviction, à moitié : gestes bâclés, attention qui fuit." : "- The hero acts half-heartedly: sloppy gestures, wandering attention.");
    else if(fate.tier >= 2) out.push(fr ? "- Cette action coûte vraiment au héros : montre-le brièvement." : "- This action really costs the hero: show it briefly.");
    if(fate.blocked) out.push((fr ? "- IMPOSSIBLE, à montrer comme un obstacle concret, sans solution offerte : " : "- IMPOSSIBLE, to be shown as a concrete obstacle, with no solution offered: ") + literal(fate.blocked));
    if(fate.pending?.talk) out.push("- " + getSimTalkGuidance(fate.pending.talk));
  }
  out.push(fr ? "- Respecte strictement le verdict des dés et les coûts ci-dessus : ne les adoucis pas." : "- Strictly respect the dice verdict and the costs above: do not soften them.");
  return out.join("\n");
}

// Shorter version of the identity-change rules (life.js) for the simulation.
function getSimBecomingPrompt(parts) {
  return simT(`# ÉVOLUTION DU HÉROS (montre-la, ne l'annonce jamais) :\n- En cours : ${parts}\n- Vouloir, savoir faire, se montrer et être accepté avancent séparément. Un débutant est maladroit ; dire ou acheter ne suffit pas. Les autres ne réagissent qu'à ce qu'ils voient. Les vieilles habitudes reviennent sous stress ; renoncer est une fin possible.`,
    `# THE HERO'S CHANGE (show it, never announce it):\n- Under way: ${parts}\n- Wanting, being able, showing and being accepted move separately. A beginner is clumsy; saying or buying is not enough. Others only react to what they see. Old habits return under stress; giving up is a possible end.`);
}
function getSimBecomingRules(section, created) {
  let known = simT("Traits : seulement si l'histoire ou la présentation l'établit clairement, ", "Traits: only if the story or overview clearly establishes it, ");
  let names = simT(" parmi exactement : ", " among exactly: ") + getSimTraits().filter(t => t.family !== "drive").map(t => simTraitName(t.id, "m")).join(", ") + simT(". Sinon, omets la ligne Traits.", ". Else omit the Traits line.");
  if(section === "<Cast>") return created ? simT("PERSONNES : ", "PEOPLE: ") + "\n- " + known + simT("1 trait par personne au plus,", "1 trait per person at most,") + names : "";
  return simT(`ÉVOLUTION DU HÉROS :\n- Format court « direction — étape ; qui le sait ». Étapes, dans l'ordre, une seule à la fois : ${SIM_STAGES.map(s => s[0]).join(" / ")} (ou en partance / abandonné). Ajoute cette ligne seulement pour un changement répété et montré ; une intention reste « curieux ».` + (created ? "\n- " + known + "3 au plus," + names + `\n- Compétences : 5 au plus, seulement ce que la présentation ou l'histoire établit, sur une ligne : « Compétences : Piano (solide) ; Cuisine (bases) ». Niveaux : ${SIM_SKILL_BANDS.map(b => b.fr).join(", ")}. Sinon, omets la ligne.\n- Corps : « Corps : 1 m 70, 65 kg », estimation plausible selon la présentation (héros non humain compris). Marques (tatouage, piercing, cicatrice, coiffure) : « Marques : tatouage de serpent (bras gauche) », seulement si c'est établi.` : ""),
    `THE HERO'S CHANGE:\n- Short format "direction — stage; who knows". Stages, in order, one at a time: ${SIM_STAGES.map(s => s[1]).join(" / ")} (or leaving / given up). Add this line only for a repeated, shown change; an intention remains "curious".` + (created ? "\n- " + known + "3 at most," + names + `\n- Skills: 5 at most, only what the overview or story establishes, on one line: "Skills: Piano (solid); Cooking (basics)". Levels: ${SIM_SKILL_BANDS.map(b => b.en).join(", ")}. Else omit the line.\n- Body: "Body: 170 cm, 65 kg", a plausible estimate from the overview (also for a hero who is not human). Marks (tattoo, piercing, scar, hair): "Marks: snake tattoo (left arm)", only if established.` : ""));
}

// "?" and guesses are the player's view: the other prompts do not need them.
function hideSimGuesses(text) {
  if(!simOn()) return text;
  return text.split("\n").map(l => canonicalBibleLabel(splitBibleLine(l).label) !== "Traits" ? l
    : splitBibleLine(l).head + splitBibleLine(l).value.split(";").map(s => s.trim()).filter(s => s && !/^\?+$/.test(s) && !SIM_SUSPECTED.test(s)).join(" ; ")).filter(l => !/^\s*Traits\s*:\s*$/.test(l)).join("\n");
}

// ── Before an action ──
function getSimFateRule() {
  if(!simOn()) return "";
  let known = Object.values(getLifeSim().npcs).filter(n => !n.away), near = getSimPeopleIn((window.storySoFarEl?.value || "").slice(-2500));
  let fr = getUiLanguage() === "fr", people = known.map(n => sanitizeFateText(n.name, 40)).slice(0, 20).join(", ");
  return (fr ? `- SIMULATION : l'action est une INTENTION. Si le joueur écrit aussi son résultat (« et elle accepte »), ignore ce résultat et juge la tentative. Ne compte pas la faim, la fatigue, le moral ni les relations dans modifier : l'application s'en charge. Ajoute TOUJOURS au JSON : "effort" (0 agréable ou anodin, 1 petite corvée, 2 pénible, 3 très dur), "nature" (${SIM_NATURES.join(", ")} ; restraint = se retenir d'une envie), "target" (personne à qui le héros demande quelque chose, parmi : ${people || "aucune"} ; ou son rôle en 1 à 3 mots si elle n'y est pas, par exemple « garde du port » ; sinon ""), "ask" (${SIM_ASKS.join(", ")}), "size" (1 petite demande, 2 vraie faveur, 3 énorme ou risqué pour la personne).`
    : `- SIMULATION: the action is an INTENTION. If the player also writes its result ("and she accepts"), ignore that result and judge the attempt. Do not count hunger, tiredness, mood or relations in modifier: the app does. ALWAYS add to the JSON: "effort" (0 pleasant or trivial, 1 small chore, 2 hard, 3 very hard), "nature" (${SIM_NATURES.join(", ")}; restraint = holding back an urge), "target" (person the hero asks something of, among: ${people || "none"}; or their role in 1 to 3 words if not listed, for example "harbour guard"; else ""), "ask" (${SIM_ASKS.join(", ")}), "size" (1 small request, 2 real favour, 3 huge or risky for the person).`) + getSimAskFateRule(near, getSimNow(getNotebookDataForScope("bible"))) + getSimSkillsFateRule() + getSimCrewFateRule() + getSimFreeFateRule(getNotebookDataForScope("bible"));
}

// Difficulty and age, for a request. Attraction is only between adults.
function getSimAskOptions(sim, j, data) {
  let mode = typeof difficultyModeEl !== "undefined" ? difficultyModeEl?.value : "", ease = mode === "free" ? 60 : {soft: 8, normal: 0, hard: -6}[sim.level];
  if(j?.ask !== "intimacy") return {ease};
  let lines = (getSimTab(data, "<Cast>")?.content || "").split("\n"), who = findSimNpc(sim, j.target);
  let block = who && getSimCastBlocks(lines).find(b => simNpcKey(b.name) === simNpcKey(who.name));
  return {ease, minor: isSimHeroMinor(data) || !!block && isSimMinorText(lines.slice(block.from, block.to).join("\n"))};
}

// Changes the judged action by what the hero is and feels. May ask the player. Returns null if they give up.
async function applySimToFate(parsed) {
  let sim = getLifeSim(), data = getNotebookDataForScope("bible"), now = getSimNow(data);
  simPayPending(sim, now); // an earlier action whose scene was never read
  let v = simVerdict(sim, parsed.sim, getSimHeroValues(getSimTab(data, "<Hero>")?.content), now, getSimAskOptions(sim, parsed.sim, data));
  let free = getSimFreeVerdict(sim, parsed.sim, data, now), choice = "", mood = 0;
  if(free.blocked) { // the body or the purse decides: nothing is spent
    sim.pending = null;
    return {...parsed, needsRoll: false, autoOutcome: "fail", modifier: 0, reasons: [], reason: free.blocked, sim: {feeling: "", tier: 0, choice: "", refused: "", blocked: free.blocked, pending: null}};
  }
  v.modifier += free.bonus;
  v.reasons = [...v.reasons, ...free.reasons].slice(0, 4);
  if(parsed.autoOutcome !== "fail" && !v.refused && (v.short || v.tier === 3)) {
    choice = await askSimChoice(v);
    if(choice === "drop") return null;
    if(v.short && choice === "force") mood = -4 - Math.min(6, Math.round((v.price - sim.will) / 4));
    if(!v.short) choice = "";
  }
  let out = {...parsed, reasons: [...(parsed.reasons || [])]};
  // The judge found it too easy to roll: what someone may refuse is never automatic.
  let talk = parsed.autoOutcome === "fail" && !v.refused ? null : v.talk;
  if(talk && !v.refused && !out.needsRoll && (talk.size > 1 || talk.big || talk.dice < 0)) Object.assign(out, {needsRoll: true, dc: 12, modifier: 0, reasons: [], autoOutcome: "none"});
  if(v.refused) Object.assign(out, {needsRoll: false, autoOutcome: "fail", modifier: 0, reasons: [], reason: getSimRefusalText(v.talk)});
  else if(choice === "half" && !out.needsRoll && out.autoOutcome !== "fail") Object.assign(out, {needsRoll: true, dc: 10, modifier: 0, reasons: [], autoOutcome: "none", reason: simT("sans conviction", "half-hearted")});
  if(out.needsRoll) {
    out.modifier += v.modifier + (choice === "half" ? -3 : 0);
    out.reasons = [...v.reasons, ...(choice === "half" ? [simT("à moitié (plus dur)", "half-hearted (harder)")] : []), ...out.reasons].slice(0, 4);
  }
  sim.pending = {price: Math.min(v.price, sim.will), mood, why: simT("tu t'es forcé", "you forced yourself"), talk: normalizeSimTalk(talk)};
  out.sim = {feeling: v.feeling, tier: v.tier, choice, refused: v.refused, pending: sim.pending};
  return out;
}

// Regenerating a scene writes it again: the same action keeps its verdict, its dice and its cost.
function keepSimFate(action) {
  let fate = window.lastFate;
  if(!simOn() || !fate?.sim || fate.action !== sanitizeFateText(action, 200)) return false;
  getLifeSim().pending = simClone(fate.sim.pending);
  updateFateUI();
  return true;
}

// "force" | "half" | "drop". With enough willpower the question is only: go or give up.
function askSimChoice(v) {
  return new Promise(resolve => {
    let box = Object.assign(document.createElement("div"), {tabIndex: 0, className: "simChoice"});
    let options = v.short ? [["drop", simT("Renoncer", "Give up")], ["half", simT("Y aller sans conviction", "Go half-heartedly")], ["force", simT("Me forcer", "Force myself")]] : [["drop", simT("Renoncer", "Give up")], ["force", simT("Y aller", "Go")]];
    let note = v.short ? simT("Il te reste trop peu de volonté. Te forcer pèsera sur ton moral ; y aller sans conviction, c'est risquer de bâcler.", "You have too little willpower left. Forcing yourself will weigh on your mood; going half-heartedly may spoil it.") : "";
    box.innerHTML = `<div role="dialog" aria-modal="true"><p class="simChoiceFeeling">${escapeHtml(v.feeling || simT("Tu n'as plus la force.", "You have no strength left."))}</p>${note ? `<p>${escapeHtml(note)}</p>` : ""}<div class="simChoiceButtons">${options.map(o => `<button data-choice="${o[0]}">${escapeHtml(o[1])}</button>`).join("")}</div></div>`;
    let finish = c => { box.remove(); resolve(c); };
    box.addEventListener("click", e => { let c = e.target?.dataset?.choice; if(c) finish(c); });
    box.addEventListener("keydown", e => { if(e.key === "Escape") finish("drop"); });
    document.body.append(box);
    box.querySelector("button:last-child").focus({preventScroll: true});
  });
}

// The player gives up: their sentence goes back to the input, as if it had not been sent.
function cancelSimAction() {
  let paragraphs = storySoFarEl.value.trim().split("\n\n");
  let action = paragraphs.pop().replace(/^>\s*/, "");
  window.currentlyGenerating = false;
  window.lastFate = null;
  storySoFarEl.value = paragraphs.join("\n\n");
  whatHappensNextEl.value = action;
  deleteWhatHappensNextBtn.hidden = !action;
  generateBtn.disabled = false;
  diceRollBtn.disabled = false;
  continueTextBtn.disabled = false;
  continueTextBtn.hidden = false;
  continueTextBtn.style.visibility = "visible";
  storySoFarEl.spellcheck = true;
  fateStatusEl.hidden = true;
  updateButtonsDisplay();
  requestSaveCurrentStory({immediate: true});
}

// ── Older stories ──
// "Énergie 80% ; fatigué" on an older page -> needs with the speeds they had.
function convertOldSimNeeds(sim, content) {
  if(sim.needs.length) return;
  let line = lifeLineValue(content || "", "Needs");
  if(!line || window.BibleLang.isNone(line)) return;
  let words = simT("Énergie,Satiété,Hygiène", "Energy,Food,Hygiene").split(","), fr = getUiLanguage() === "fr";
  let base = [
    {name: words[0], hours: 25, refill: "sleep", full: 8.5, low: 35, crit: 12, mood: 2, will: 2, dice: 2},
    {name: words[1], hours: 17, act: fr ? "Manger" : "Eating", dose: 40, low: 35, crit: 15, mood: 2, will: 1, dice: 1},
    {name: words[2], hours: 50, act: fr ? "Se laver" : "Washing", dose: 70, low: 30, crit: 10, mood: 1, will: 0, dice: 0},
  ];
  let kind = s => /energ|sleep|sommeil|repos|fatig|tired|epuis|exhaust|rested|vitalit/.test(s) ? 0 : /satiet|food|faim|hung|nourri|repas|affam|soif|thirst/.test(s) ? 1 : /hygien|clean|propre|sale|dirty|lave/.test(s) ? 2 : -1;
  let values = {};
  for(let seg of line.split(";").map(s => s.trim()).filter(Boolean)) {
    let m = seg.match(/^([^%]*?)[\s:]*(\d{1,3})\s*%/), k = kind(normalizeForMatch(seg));
    if(k < 0 && !m) continue;
    let need = normalizeSimNeed(k < 0 ? {name: m[1]} : {...base[k], name: m ? m[1] : words[k]});
    if(!need.name || findSimNeed(sim, need.name)) continue;
    sim.needs.push(need);
    values[need.id] = m ? Number(m[2]) : 45; // written in words: a middling start
  }
  return values;
}

// A story from before the simulation, or that had turned it off: its pages become sheets, once.
function convertOldSimStory() {
  let sim = getLifeSim();
  if(!sim.legacy) return;
  sim.legacy = false;
  sim.on = true;
  let data = getNotebookDataForScope("bible"), hero = getSimTab(data, "<Hero>");
  let values = convertOldSimNeeds(sim, hero?.content);
  if(values && sim.needs.length) hero.content = window.BibleLang.setLineValue(hero.content, "Needs", writeSimNeedValues(sim, values));
  // Without automatic reading so far: start from here, do not read everything again.
  for(let title of SIM_PAGES) if(!getBibleCursor(title) && (getSimTab(data, title)?.content || "").trim()) advanceBibleCursorToEnd(title, storySoFarEl.value);
  setNotebookDataForScope("bible", data);
  if((storySoFarEl.value || "").trim()) syncSimPagesByHand();
  rememberSimNeeds();
  updateLifeHud();
}

// The player's own needs, story by story, so that another story can copy them.
function getSimNeedsLibrary() {
  try { let l = JSON.parse(localStorage.getItem("simNeedsLibrary") || "{}"); return l && typeof l === "object" && !Array.isArray(l) ? l : {}; }
  catch(e) { logIgnoredError(e, "getSimNeedsLibrary"); return {}; }
}
function rememberSimNeeds() {
  let sim = getLifeSim(), id = window.currentStoryId ?? window.storyManager?.currentId;
  if(!sim.needs.length || !id) return;
  try {
    let lib = getSimNeedsLibrary();
    delete lib[id]; // the latest goes last
    lib[id] = {title: getMetaEntryById(id)?.title || "", needs: sim.needs};
    localStorage.setItem("simNeedsLibrary", JSON.stringify(Object.fromEntries(Object.entries(lib).slice(-15))));
  } catch(e) { logIgnoredError(e, "rememberSimNeeds"); }
}
