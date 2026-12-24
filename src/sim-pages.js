// Life simulation: the first pages of a story, written together by the AI.
// Plain script loaded by index.html; its functions are global.
//
// One call writes Life, Hero, World, Plot and Cast: each page is written knowing the others.
// Then the wardrobe (src/sim-wardrobe.js), which depends on the hero, their money and their world.
// Hero and Life must exist (without a clock nothing ever changes): asked a second time if
// missing, then a minimal page is used. The other ones, if missing, are filled by the reading.

const SIM_FIRST_PAGES = ["<Life>", "<Hero>", "<World>", "<Plot>", "<Cast>"];

function getSimFirstPagesPrompt(titles, storyText, extra) {
  let fr = getUiLanguage() === "fr", name = t => window.BibleLang.sectionName(t, fr).slice(1, -1).toUpperCase(), has = t => titles.includes(t);
  let written = getNotebookDataForScope("bible").tabs.filter(t => getBibleSectionTitles().includes(t.title) && !has(t.title) && (t.content || "").trim());
  let page = t => `=== ${name(t)} ===\n${bibleSectionFormat(t)}${t === "<Cast>" ? simT("\n  Fiche : (f, m ou x ; puis 0 inconnu du héros, 1 connaissance, 2 ami, 3 intime)", "\n  Sheet: (f, m or x; then 0 stranger to the hero, 1 acquaintance, 2 friend, 3 intimate)") : ""}`;
  let story = literal(capNewEventsForBible(stripBibleUpdateMarkers(storyText))), overview = literal((window.storyOverviewEl?.value || "").trim());
  let out = [];
  out.push(fr ? "Tu écris les premières pages de la bible d'une histoire interactive, en une seule fois : elles se complètent et ne se contredisent pas." : "You write the first pages of the bible of an interactive story, all at once: they complete each other and never contradict each other.");
  out.push((fr ? "PRÉSENTATION DE L'HISTOIRE :" : "STORY OVERVIEW:") + `\n"""${overview || "—"}"""`);
  out.push((fr ? "TEXTE DE L'HISTOIRE :" : "STORY TEXT:") + `\n"""${story}"""`);
  if(written.length) out.push((fr ? "PAGES DÉJÀ ÉCRITES (à respecter, ne les réécris pas) :" : "PAGES ALREADY WRITTEN (to be respected, do not write them again):") + "\n" + written.map(t => `${window.BibleLang.sectionName(t.title, fr)}\n${literal(hideSimGuesses(t.content))}`).join("\n"));
  out.push((fr ? "PAGES À ÉCRIRE, avec leur modèle (les parenthèses expliquent, ne les recopie pas) :" : "PAGES TO WRITE, with their model (brackets explain, do not copy them):") + "\n" + titles.map(page).join("\n\n"));
  let rules = fr ? [
    "- Garde les titres « === … === » et les libellés exacts, chaque ligne à la bonne page. Deux espaces par niveau.",
    "- Une ligne par fait, court, en français ; des points-virgules entre les éléments. Rien que la présentation ou le texte n'établisse, sauf ce qui est dit plausible.",
    "- Une ligne sans information ne s'écrit pas ; une page sans information : « aucun » sous son titre.",
  ] : [
    "- Keep the titles \"=== … ===\" and the exact labels, each line on the right page. Two spaces per level.",
    "- One short line per fact; semicolons between items. Nothing that the overview or text does not establish, except what is said plausible.",
    "- A line without information is not written; a page without information: \"none\" under its title.",
  ];
  if(has("<Life>")) rules.push(simT("- L'Horloge est obligatoire, en première ligne : la date et l'heure à la FIN du texte, plausibles si rien ne les donne, année comprise. La Météo est toujours plausible. L'Argent est une somme plausible pour ce héros si rien ne la donne.", "- The Clock is required, as the first line: date and time at the END of the text, plausible if nothing gives them, year included. The Weather is always plausible. The Money is a plausible sum for this hero if nothing gives it."));
  if(has("<Hero>")) rules.push(simT("- Héros : le protagoniste seulement, ni ses vêtements ni ses objets.", "- Hero: the protagonist only, neither their clothes nor their belongings."));
  if(has("<Cast>")) rules.push(simT("- Personnages : toutes les autres personnes qui ont un nom ou un rôle durable, jamais le héros ni un figurant. Un bloc par personne, avec sa Fiche.", "- Cast: every other person with a name or a lasting role, never the hero nor an extra. One block per person, with their Sheet."));
  out.push((fr ? "RÈGLES :" : "RULES:") + "\n" + rules.join("\n"));
  if(has("<Hero>")) out.push(getSimBecomingRules("<Hero>", true));
  if(has("<Cast>")) out.push(has("<Hero>") ? simT("PERSONNES :\n- Traits : 1 par personne au plus, seulement si le texte le montre clairement, avec les mêmes noms que pour le héros. Sinon, omets la ligne.", "PEOPLE:\n- Traits: 1 per person at most, only if the text clearly shows it, with the same names as for the hero. Else omit the line.") : getSimBecomingRules("<Cast>", true));
  if((extra || "").trim()) out.push((fr ? "DEMANDE DU JOUEUR : " : "PLAYER'S REQUEST: ") + literal(extra.trim()));
  out.push(fr ? "Réponds uniquement par ces pages, dans cet ordre, puis termine par « === FIN === »." : "Answer only with these pages, in this order, then finish with \"=== END ===\".");
  return out.join("\n\n");
}

// {title: text}. A page answered as empty is "", a page forgotten is absent.
function parseSimFirstPages(text, titles) {
  let pages = {}, current = null;
  for(let line of (text || "").replace(/\*\*/g, "").split("\n")) {
    let m = line.match(/^\s*[=#<\[]+\s*([\p{L}]+)\s*[=#>\]:\s]*$/u), word = m && normalizeForMatch(m[1]);
    if(word) {
      current = titles.find(t => [t, window.BibleLang.sectionName(t, true)].some(n => normalizeForMatch(n) === word)) || null;
      if(current) pages[current] = [];
    } else if(current && !/^\s*```/.test(line)) pages[current].push(line);
  }
  if(titles.length === 1 && !Object.keys(pages).length && (text || "").trim()) pages[titles[0]] = text.replace(/\*\*/g, "").split("\n"); // one page asked, its title left out
  for(let t of Object.keys(pages)) {
    let page = localizeBibleText(pages[t].join("\n")).replace(/^(\s*\n)+/, "").trimEnd();
    pages[t] = window.BibleLang.isNone(page.trim()) || window.BibleLang.isUnknown(page.trim()) ? "" : page;
  }
  return pages;
}

// Returns null if the work was dropped, else what was written, in the shape of a reading:
// cancelling that reading also takes these pages back.
async function ensureSimPages(storyText, isStale, extra) {
  let made = {end: null, pages: {}, sim: null};
  if(!storyText.trim()) return made;
  // Older stories: the clothes are read from the same point as the rest, not from further back.
  if(!getBibleCursor("<Outfit>") && getBibleCursor("<Life>")) window.currentBibleCursors["<Outfit>"] = simClone(getBibleCursor("<Life>"));
  syncOpenBiblePage();
  let start = getNotebookDataForScope("bible"), contentOf = t => getSimTab(start, t)?.content || "", here = t => !!getSimTab(start, t);
  let empty = SIM_FIRST_PAGES.filter(t => here(t) && !contentOf(t).trim()), clockless = here("<Life>") && !parseLifeClock(contentOf("<Life>"));
  let must = empty.filter(t => ["<Life>", "<Hero>"].includes(t));
  // World and Plot are asked once: an empty page is then filled by the reading, like the Cast.
  let asked = must.length ? empty : empty.some(t => t !== "<Cast>" && !getBibleCursor(t)) ? empty.filter(t => !getBibleCursor(t)) : [], answers = {};
  for(let n = 0; n < 2; n++) {
    let left = asked.filter(t => !(t in answers));
    if(!left.length || (n && !left.some(t => must.includes(t)))) break;
    let reply;
    try { reply = await askBibleReader(getSimFirstPagesPrompt(left, storyText, extra), "create"); }
    catch(e) { logIgnoredError(e, "ensureSimPages"); reply = {stopped: "error"}; }
    if(isStale() || reply.stopped === "user") return null;
    if(reply.stopped === "silent") break;
    let pages = parseSimFirstPages(reply.text, left);
    for(let t of left) if(t in pages && (pages[t] || !must.includes(t))) answers[t] = pages[t];
  }
  let write = ({title, created, result, rows}) => {
    syncOpenBiblePage();
    let data = getNotebookDataForScope("bible"), tab = getSimTab(data, title), cursor = getBibleCursor(title);
    if(created && (tab.content || "").trim()) return; // written by the player meanwhile
    if(title === "<Life>" && !parseLifeClock(result)) {
      let day = new Date();
      day.setHours(8, 0, 0, 0);
      result = (getUiLanguage() === "fr" ? "Horloge : " : "Clock: ") + window.BibleLang.formatDate(day, getUiLanguage() === "fr") + (result ? "\n" + result : "");
    }
    if(!result && title === "<Hero>") result = simT("Nom : Inconnu", "Name: Unknown");
    if(!result && title === "<Outfit>") result = simT("Tenue portée : Inconnu\n  Rangé : aucun", "Wearing now: Unknown\n  Stored: none");
    if(!made.sim) made.sim = simSnapshot(getLifeSim());
    let before = Object.fromEntries(data.tabs.map(t => [t.title, t.content || ""]));
    if(created) made.end = advanceBibleCursorToEnd(title, storyText);
    if(result) {
      tab.content = result;
      if(rows?.length) writeSimWardrobe(data, rows);
      tab.content = placeTrackerLines(tab.content, title, getBibleTrackers());
      tab.lastEditedTime = Date.now();
      if(created) addSimCreatedPage(data, title);
    }
    for(let t of data.tabs) if(t === tab || (t.content || "") !== before[t.title]) made.pages = mergeBibleReadings(made.pages, {[t.title]: {before: before[t.title], after: t.content || "", cursor: t === tab ? cursor : getBibleCursor(t.title), created: created && t === tab}});
    setNotebookDataForScope("bible", data);
    showBiblePagesAfterChange();
    if(made.end) window.lastBibleReading = {...made};
  };
  for(let title of SIM_FIRST_PAGES) {
    if(title in answers || must.includes(title)) write({title, created: true, result: answers[title] || ""});
    else if(title === "<Life>" && clockless) write({title, created: false, result: contentOf(title)});
  }
  let data = getNotebookDataForScope("bible"), outfit = getSimTab(data, "<Outfit>");
  if(outfit && !(outfit.content || "").trim()) {
    let rows = await askSimWardrobe(data, storyText, {extra}, isStale);
    if(!rows) return null;
    write({title: "<Outfit>", created: true, result: "", rows});
  }
  return made;
}
