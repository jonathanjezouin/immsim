// Story Bible reading: how the bible follows the story.
// Plain script loaded by index.html; its functions are global.
//
// The AI never rewrites a page. It reads each new passage ONCE and reports changes
// (elapsed time, small line edits, new lines), each with a quote from the passage.
// The app checks every change, applies the valid ones and does the clock arithmetic;
// everything else stays exactly as it was.
//
// The last reading is remembered (pages before/after, cursors), so that "Refresh",
// regenerating or deleting a paragraph first cancel it: nothing is counted twice.

const BIBLE_PASSAGE_MAX = 9000;   // chars read per AI call; a longer backlog is read in several calls
const BIBLE_CALLS_PER_READING = 4; // the rest of a longer backlog is read next time, never dropped
const BIBLE_SILENCE_MAX = 90000;  // ms without a word from the AI
const BIBLE_LINE_PREFIX = {"<Hero>":"H", "<Cast>":"C", "<Outfit>":"O", "<World>":"W", "<Plot>":"P", "<Life>":"L"};

// ── Small text helpers ──
const matchCache = new Map(); // the same short texts (names, labels) come back thousands of times
function normalizeForMatch(text) {
  text = (text ?? "").toString();
  if(text.length > 200) return simplifyForMatch(text);
  let known = matchCache.get(text);
  if(known === undefined) {
    if(matchCache.size > 5000) matchCache.clear();
    matchCache.set(text, known = simplifyForMatch(text));
  }
  return known;
}
function simplifyForMatch(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/œ/g, "oe").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

// Does the quote really come from the passage? Tolerates punctuation and a few words changed.
function isQuoteInPassage(quote, passage) {
  let q = normalizeForMatch(quote);
  let p = normalizeForMatch(passage);
  if(q.length < 3) return false;
  if((" " + p + " ").includes(" " + q + " ")) return true;
  let words = q.split(" ").filter(w => w.length > 2);
  if(words.length < 3) return false;
  let known = new Set(p.split(" "));
  return words.filter(w => known.has(w)).length / words.length >= 0.75;
}

// "  Argent : 50 €" -> {head:"  Argent : ", label:"Argent", value:"50 €"}. A colon inside a time (14:00) is not a label.
function splitBibleLine(line) {
  let m = (line || "").match(/^(\s*(?:[-*•]\s+)?)([\p{L}][^:\n]{0,45}?)(\s*:)(?=\s|$)(\s*)(.*)$/u);
  if(m) return {head: m[1] + m[2] + m[3] + (m[4] || " "), label: m[2].trim(), value: m[5].trim()};
  m = (line || "").match(/^(\s*(?:[-*•]\s+)?)(.*)$/);
  return {head: m[1], label: "", value: m[2].trim()};
}

// Canonical English label ("Argent" -> "Money"), or "" when the app does not know it.
function canonicalBibleLabel(label) {
  let wanted = normalizeForMatch(label);
  if(!wanted) return "";
  let labels = window.BibleLang.LABELS_FR;
  return Object.keys(labels).find(k => normalizeForMatch(k) === wanted || normalizeForMatch(labels[k]) === wanted) || "";
}

function bibleIndent(line) { return (line || "").match(/^\s*/)[0].length; }

// ── Passage selection ──
// A page without a cursor (old save) starts from the recent story only.
function getBibleReadOffset(title, text) {
  let cursor = getBibleCursor(title);
  if(cursor) return resolveBibleCursor(cursor, text);
  if(text.length <= BIBLE_PASSAGE_MAX) return 0;
  let cut = text.indexOf("\n\n", text.length - BIBLE_PASSAGE_MAX);
  return cut < 0 ? text.length - BIBLE_PASSAGE_MAX : cut + 2;
}

// Pages the reading follows. In the life simulation an empty one is filled by the reading.
function isBiblePageFollowed(title, content) { return !!(content || "").trim() || (simOn() && ["<Cast>", "<World>", "<Plot>"].includes(title)); }

// Next passage to read, for all the pages in as few calls as possible. Pages may be at different
// points of the story: the Life page never reads a passage twice (its time would count twice), so
// the late pages first catch up with it, then all read together. A page already further on is
// told so ("ahead"), and only a quote from what it has not read is accepted for it.
function getNextBiblePassage(titles, text) {
  let pages = titles.map(title => ({title, offset: getBibleReadOffset(title, text)})).filter(p => text.slice(p.offset).trim());
  if(!pages.length) return null;
  let start = Math.min(...pages.map(p => p.offset)), life = pages.find(p => p.title === "<Life>");
  let end = life && life.offset > start ? life.offset : text.length;
  if(end - start > BIBLE_PASSAGE_MAX) {
    let cut = text.lastIndexOf("\n\n", start + BIBLE_PASSAGE_MAX);
    end = cut > start ? cut + 2 : start + BIBLE_PASSAGE_MAX;
  }
  // Automatic summaries are inserted in the story text: they repeat what was already read.
  let clean = from => stripBibleUpdateMarkers(text.slice(from, end)).split(/\n{2,}/).filter(p => !/^\s*SUMMARY\^\d+:/.test(p)).join("\n\n").trim();
  pages = pages.filter(p => p.offset < end);
  let ahead = Object.fromEntries(pages.filter(p => p.offset > start).map(p => [p.title, clean(p.offset)]));
  return {titles: pages.map(p => p.title), start, end, passage: clean(start), ahead, context: text.slice(Math.max(0, start - 600), start).trim()};
}

// ── Prompt ──
// scene: text telling who is there; the lines of the others are not all sent (src/prompt-size.js).
function numberBibleLines(title, content, scene) {
  let prefix = BIBLE_LINE_PREFIX[title];
  return getBriefBibleLines(title, content, scene, true).map((line, i) => line?.trim() ? `${prefix}${i + 1}| ${line}` : "").filter(Boolean).join("\n");
}

function buildBibleReadingInstruction(pages, next, extra) {
  let fr = getUiLanguage() === "fr";
  let name = title => window.BibleLang.sectionName(title, fr);
  let life = pages.find(p => p.title === "<Life>");
  let clock = life && parseLifeClock(life.content);
  let hero = pages.find(p => p.title === "<Hero>");
  let noWeather = !!clock && isBibleTracked("<Life>", "Weather") && window.BibleLang.isUnknown(lifeLineValue(life.content, "Weather") || "");
  let gauges = !simOn() && hero && isBibleTracked("<Hero>", "Needs") && /%/.test(lifeLineValue(hero.content, "Needs"));
  let items = getBibleTrackers().some(t => t.on && t.type === "item" && pages.some(p => p.title === t.page));
  let levels = getBibleTrackers().some(t => t.on && t.type === "level" && pages.some(p => p.title === t.page) && !isSimOwnedLine(t.page, t.name + ":"));
  let paused = getPausedTrackersText(pages.map(p => p.title));
  let sim = getSimReadingPart(pages.map(p => p.title), next.passage);
  let scene = [next.context, next.start ? (window.storySoFarEl?.value || "").slice(Math.max(0, next.start - 2500), next.start) : "", next.passage, extra].filter(Boolean).join("\n");
  let owns = fr ? {
    "<Hero>": "le protagoniste : traits, évolution, lieu, besoins, statuts temporaires, humeur",
    "<Cast>": "les autres personnes : statut, apparence, traits, relation et envie",
    "<Outfit>": "les vêtements portés, leur état, ce que le héros a sur lui, ce qui est rangé",
    "<World>": "les lieux, groupes et règles du monde",
    "<Plot>": "ce qui est terminé et les fils en cours",
    "<Life>": "l'horloge, la météo, l'emploi du temps, la journée, les tâches, l'argent",
  } : {
    "<Hero>": "the protagonist: traits, becoming, where, needs, temporary status, mood",
    "<Cast>": "other people: status, look, traits, relation and want",
    "<Outfit>": "clothes worn, their condition, what the hero has on them, what is stored",
    "<World>": "places, groups and world rules",
    "<Plot>": "what is done and the open threads",
    "<Life>": "clock, weather, schedule, today, duties, money",
  };
  let listed = pages.map(p => `${name(p.title)} — ${owns[p.title]}\n${numberBibleLines(p.title, p.content, scene) || (fr ? "(page vide : \"adds\" avec \"after\" vide)" : "(empty page: \"adds\" with an empty \"after\")")}`).join("\n\n");
  let ahead = pages.filter(p => next.ahead?.[p.title]).map(p => simT(`${name(p.title)} a déjà lu le début du passage : n'y reporte que ce qui arrive à partir de « ${shortBriefValue(next.ahead[p.title].replace(/\s+/g, " "), 80)} ».`, `${name(p.title)} has already read the start of the passage: report on it only what happens from "${shortBriefValue(next.ahead[p.title].replace(/\s+/g, " "), 80)}".`));
  let out = [];
  if(fr) {
    out.push("Tu tiens à jour la bible d'une histoire interactive. Tu lis UN nouveau passage et tu signales uniquement ce qu'il change, ligne par ligne ; l'application vérifie et applique, le reste ne bouge pas.");
    if(next.context) out.push(`CONTEXTE DÉJÀ LU (pour comprendre qui parle, ne signale RIEN venant d'ici) :\n"""${next.context}"""`);
    out.push(`NOUVEAU PASSAGE (ta seule source ; une ligne qui commence par « > » est l'action voulue par le joueur, la suite montre ce qui arrive vraiment) :\n"""${next.passage}"""`);
    out.push("PAGES ACTUELLES (chaque ligne a un identifiant) :\n" + listed);
    if(pages.some(p => p.title === "<Cast>" && getBriefBibleLines(p.title, p.content, scene, true).includes(null))) out.push("Des personnes absentes de la scène, tu ne vois que le nom et le statut : leurs autres lignes existent, ne les recrée pas.");
    if(ahead.length) out.push(ahead.join("\n"));
    if(clock) out.push(`TEMPS : il est ${window.BibleLang.formatDate(clock.date, true)}. Estime la durée du passage, l'application calcule l'heure (ne touche pas à la ligne Horloge).
- "minutes" : durée réelle (échange 1 à 10 ; repas 30 à 60 ; trajet, travail : durée plausible ; 0 si rien ne dure). "asleep" : la part de sommeil, sinon 0.
- Si le passage dit l'heure d'arrivée (« il est 18 h »), donne plutôt "end_time":"18:00", et "days":1 pour le lendemain, 2 le surlendemain.`);
    out.push(`RÈGLES :
- Signale tout ce que le passage change ou établit pour ces pages, rien d'autre : souvent 0 à 3 lignes, des listes vides conviennent.
- Suis TOUTES les lignes numérotées, même celles choisies par le joueur. Aucun libellé hors de la liste plus bas.
- Une intention, une hypothèse, un rêve ou un souvenir n'est pas un fait.${simOn() ? "" : " Un seul geste ne change pas les Traits."}
- "quote" partout : quelques mots recopiés tels quels du NOUVEAU PASSAGE, sinon le changement est refusé. Pas de guillemets doubles dans les valeurs.
- "edits" : le plus petit morceau possible, "old" recopié exactement de la ligne, "new" son remplacement. "old" vide = ajouter à la fin ; "new" vide = retirer.
- "adds" : une ligne nouvelle, placée après la ligne "after". Vérifie d'abord que cette personne, ce lieu ou ce fil n'existe pas.
- Un fil résolu : retire-le d'En cours, ajoute-le à Terminé. Une personne partie devient « inactif », jamais supprimée.
- Un statut temporaire porte sa fin : (jusqu'au mercredi 3 juin 2026, 20:00). Une tâche à échéance : Rendre le livre — échéance mercredi 3 juin 2026, 14:00. L'application gère les fins et les retards.
- "changes" : pour tout nombre (quantité, jauge en %, niveau), l'écart montré par le passage ; "name" = l'élément visé si la ligne en contient plusieurs, sinon "". Total exact donné par le passage : "edits".
- Argent : ${simOn() ? "par \"money\" (voir SIMULATION), jamais par \"changes\"" : "seulement pour un gain ou une dépense du passage"}.${levels ? " Niveau : +1 seulement pour un progrès net et montré, jamais pour une simple pratique. Une compétence nouvelle s'ajoute par \"changes\" sur la ligne des niveaux, avec son nom et \"change\":1." : ""}${clock ? `
- Jours exacts : ${getLifeCalendar(clock.date)}. Si la date change, réécris Aujourd'hui depuis l'Emploi du temps, et la Météo si besoin.` : ""}
- Écris court, en français, avec les libellés existants.`);
    if(noWeather) out.push("MÉTÉO MANQUANTE : remplis cette ligne par \"edits\" (\"old\" vide, sans citation), avec un temps plausible pour le lieu et la saison.");
    if(gauges) out.push("BESOINS EN % : la baisse avec le temps et le sommeil sont calculés par l'application. Utilise \"changes\" sur cette ligne seulement pour un effet montré (manger, se laver, se reposer sans dormir, épuisement) : par ex. 40 pour un vrai repas, -15 pour un gros effort.");
    else if(hero && !simOn()) out.push("BESOINS EN MOTS : fais-les évoluer si des heures passent ou si le passage montre un repas, du sommeil ou une toilette ; cite alors les mots qui montrent le temps ou l'action.");
    if(items) out.push("OBJETS (vêtements, inventaire, équipement) : un par ligne, Nom : état ; détail utile. \"moves\" le déplace avec tout ce qui est écrit sur lui (mettre, enlever, ranger, ramasser) : \"id\" = sa ligne, \"to\" = la ligne du titre d'arrivée, vide s'il est perdu, donné ou détruit. Nouvel objet : \"adds\", sous son titre. État : \"edits\", seulement si le passage le justifie (pluie, boue, lavage, réparation). Un effet chiffré ne change que si le passage le dit.");
    if(paused) out.push(`EN PAUSE, ne signale rien pour : ${paused}.`);
    if(extra) out.push(`DEMANDE DU JOUEUR pour cette lecture : ${extra}`);
  } else {
    out.push("You keep the bible of an interactive story up to date. You read ONE new passage and report only what it changes, line by line; the app checks and applies, the rest stays as it is.");
    if(next.context) out.push(`CONTEXT ALREADY READ (to understand who is who; report NOTHING from here):\n"""${next.context}"""`);
    out.push(`NEW PASSAGE (your only source; a line starting with ">" is the action the player wants, what follows shows what really happens):\n"""${next.passage}"""`);
    out.push("CURRENT PAGES (each line has an id):\n" + listed);
    if(pages.some(p => p.title === "<Cast>" && getBriefBibleLines(p.title, p.content, scene, true).includes(null))) out.push("For people out of the scene you only see the name and status: their other lines exist, do not create them again.");
    if(ahead.length) out.push(ahead.join("\n"));
    if(clock) out.push(`TIME: it is ${window.BibleLang.formatDate(clock.date, false)}. Estimate how long the passage takes; the app computes the time (never touch the Clock line).
- "minutes": real duration (an exchange 1 to 10; a meal 30 to 60; travel, work: plausible; 0 if nothing takes time). "asleep": the part spent sleeping, else 0.
- If the passage tells the time of arrival ("it is 6 pm"), give "end_time":"18:00" instead, with "days":1 for the next day, 2 the day after.`);
    out.push(`RULES:
- Report everything the passage changes or establishes for these pages, nothing else: often 0 to 3 lines, empty lists are fine.
- Follow ALL numbered lines, even those chosen by the player. No label outside the list below.
- An intention, guess, dream or memory is not a fact.${simOn() ? "" : " A single act does not change Traits."}
- "quote" everywhere: a few words copied as they are from the NEW PASSAGE, else the change is refused. No double quotes inside values.
- "edits": the smallest possible piece, "old" copied exactly from the line, "new" its replacement. Empty "old" = append; empty "new" = remove.
- "adds": a new line, placed after the line "after". First check that this person, place or thread does not exist.
- A resolved thread: remove it from Open, add it to Done. A person who left becomes "inactive", never deleted.
- A temporary status carries its end: (until Tue 3 Jun 2026, 20:00). A duty with a deadline: Return the book — due Tue 3 Jun 2026, 14:00. The app handles ends and overdue marks.
- "changes": for any number (amount, gauge in %, level), the difference shown by the passage; "name" = the item meant if the line holds several, else "". Exact total given by the passage: "edits".
- Money: ${simOn() ? "through \"money\" (see SIMULATION), never through \"changes\"" : "only for earning or spending in the passage"}.${levels ? " Level: +1 only for clear, shown progress, never for mere practice. A newly learned skill is added with \"changes\" on the levels line, with its name and \"change\":1." : ""}${clock ? `
- Exact days: ${getLifeCalendar(clock.date)}. If the date changes, rewrite Today from Schedule, and Weather if needed.` : ""}
- Write short values, with the existing labels.`);
    if(noWeather) out.push("MISSING WEATHER: fill that line with \"edits\" (empty \"old\", no quote), plausible for the place and season.");
    if(gauges) out.push("NEEDS IN %: decay over time and sleep are computed by the app. Use \"changes\" on that line only for a shown effect (eating, washing, resting without sleep, exhaustion): e.g. 40 for a real meal, -15 for a big effort.");
    else if(hero && !simOn()) out.push("NEEDS IN WORDS: update them if hours pass or if the passage shows a meal, sleep or washing; quote the words showing that time or action.");
    if(items) out.push("OBJECTS (clothes, inventory, equipment): one per line, Name: state; useful detail. \"moves\" takes it elsewhere with everything written about it (put on, take off, store, pick up): \"id\" = its line, \"to\" = the line of the destination title, empty if lost, given away or destroyed. New object: \"adds\", under its title. State: \"edits\", only if the passage supports it (rain, mud, washing, repair). A numeric effect changes only if the passage says so.");
    if(paused) out.push(`PAUSED, report nothing for: ${paused}.`);
    if(extra) out.push(`PLAYER'S REQUEST for this reading: ${extra}`);
  }
  out.push((fr ? "LIBELLÉS PRÉVUS si une ligne manque (n'ajoute que ce que le passage montre) :\n" : "EXPECTED LABELS if a line is missing (add only what the passage shows):\n")
    + pages.map(p => [p, getMissingBibleFormat(p.title, p.content)]).filter(([p, format]) => format.trim()).map(([p, format]) => `${name(p.title)}\n${format}`).join("\n"));
  // The rules of an identity change: whole once the hero is changing; before, only how to begin the line.
  let changing = !!hero && !!lifeLineValue(hero.content, "Becoming"), becoming = pages.filter(p => p.title === "<Hero>" ? isBibleTracked("<Hero>", "Becoming") : !simOn() || (changing && p.title !== "<World>")).map(p => bibleBecomingInstruction(p.title)).filter(Boolean);
  if(sim.text) out.push(sim.text);
  if(becoming.length) out.push(becoming.map((t, i) => i ? t.split("\n").slice(1).join("\n") : t).join("\n"));
  let first = BIBLE_LINE_PREFIX[pages[0].title];
  let shape = [];
  if(clock) shape.push(`"time":{"minutes":10,"asleep":0,"quote":"…"}`);
  shape.push(`"changes":[{"id":"${BIBLE_LINE_PREFIX[pages.at(-1).title]}5","name":"","change":-15,"quote":"…"}]`);
  shape.push(`"edits":[{"id":"${first}2","old":"…","new":"…","quote":"…"}]`, `"adds":[{"page":"${pages[0].title.slice(1, -1)}","after":"${first}3","text":"…","quote":"…"}]`);
  if(items) shape.push(`"moves":[{"id":"${first}3","to":"${first}6","quote":"…"}]`);
  if(sim.shape) shape.push(sim.shape);
  out.push((fr ? "Réponds UNIQUEMENT par ce JSON, sans commentaire (les noms de champs restent en anglais ; les pages s'écrivent Hero, Cast, Outfit, World, Plot, Life) :\n" : "Answer ONLY with this JSON, no comment:\n") + `{${shape.join(",")}}`);
  return out.join("\n\n");
}

// First {...} of an AI answer, tolerating code fences and trailing commas. null = unusable.
function parseLooseJson(raw) {
  let text = (raw ?? "").toString();
  let start = text.indexOf("{"), end = text.lastIndexOf("}");
  if(start < 0 || end <= start) return null;
  text = text.slice(start, end + 1);
  try { return JSON.parse(text); }
  catch(e) {
    try { return JSON.parse(text.replace(/,\s*([}\]])/g, "$1")); }
    catch(e2) { return null; } // expected: the AI did not answer with JSON, the caller asks again
  }
}

function parseBibleReading(raw) {
  let answer = parseLooseJson(raw);
  if(!answer || typeof answer !== "object" || !(answer.time || Array.isArray(answer.edits) || Array.isArray(answer.adds) || Array.isArray(answer.changes) || Array.isArray(answer.moves) || answer.sim)) return null;
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object").slice(0, 40);
  return {time: answer.time && typeof answer.time === "object" ? answer.time : null, changes: list(answer.changes), edits: list(answer.edits), adds: list(answer.adds), moves: list(answer.moves), sim: answer.sim && typeof answer.sim === "object" ? answer.sim : null};
}

// ── Time ──
// Whole minutes between two dates as read on a wall clock (no daylight-saving surprise).
function wallMinutesBetween(from, to) {
  let utc = d => Date.UTC(2000 + d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()); // +2000: Date.UTC misreads years 0-99
  return Math.round((utc(to) - utc(from)) / 60000);
}

// Elapsed time reported by the AI -> {minutes, asleep}, never negative. null = nothing usable.
function resolveBibleElapsed(time, now, passage) {
  if(!time) return null;
  let minutes = NaN;
  let days = Math.max(0, Math.round(Number(time.days) || 0));
  let hm = (time.end_time ?? "").toString().match(/^\s*(\d{1,2})\s*[:h]\s*(\d{2})?/i);
  if(hm && Number(hm[1]) < 24 && Number(hm[2] || 0) < 60) {
    let end = new Date(now);
    end.setDate(end.getDate() + days);
    end.setHours(Number(hm[1]), Number(hm[2] || 0), 0, 0);
    minutes = wallMinutesBetween(now, end);
    // "It is 2 pm" when the clock says 14:10: already there, not tomorrow.
    if(minutes < 0) minutes = minutes >= -360 ? 0 : minutes + 1440;
  } else if(time.minutes !== undefined && time.minutes !== null && time.minutes !== "") minutes = Math.round(Number(time.minutes));
  if(!Number.isFinite(minutes) || minutes < 0) return null;
  // Jumping more than a day must be written in the passage.
  if(minutes > 1440 && !isQuoteInPassage(time.quote, passage)) return null;
  let asleep = Math.round(Number(time.asleep) || 0);
  return {minutes, asleep: Math.max(0, Math.min(minutes, asleep))};
}

// Moves the clock and everything that depends on it. Used by the AI reading and by the clock buttons.
function moveBibleClock(data, minutes, sleeping) {
  let tab = (data.tabs || []).find(t => t.title === "<Life>");
  let parsed = tab && parseLifeClock(tab.content || "");
  if(!parsed || !minutes) return {changedTitles: [], notes: []};
  let to = new Date(parsed.date);
  to.setMinutes(to.getMinutes() + minutes);
  tab.content = window.BibleLang.setLineValue(tab.content, "Clock", window.BibleLang.formatDate(to, window.BibleLang.isFrenchLine(tab.content, "Clock")));
  return applyLifeClockTick(data, parsed.date, to, sleeping);
}

// ── Applying the reported changes ──
// Changes data.tabs and returns {minutes, asleep, start, applied, refused:[reason]}.
// sent = the pages as shown to the AI (the player may have typed since); passage: see "ahead" in getNextBiblePassage.
function applyBibleReading(data, sent, answer, passage) {
  let refused = [], applied = 0, unread = title => sent.find(p => p.title === title)?.passage ?? passage;
  let refuse = (what, why) => refused.push(why + ": " + JSON.stringify(what).slice(0, 200));
  let tabs = sent.map(p => (data.tabs || []).find(t => t.title === p.title)).filter(Boolean);
  // With the simulation, the body always follows the clock, even if the Hero page is not read now.
  let extra = simOn() && tabs.some(t => t.title === "<Life>") ? (data.tabs || []).filter(t => t.title === "<Hero>" && !tabs.includes(t)) : [];
  let scope = {tabs: [...tabs, ...extra]};

  // 1. Give each line its id back.
  let pages = {}, byId = {};
  for(let tab of tabs) {
    let sentLines = sent.find(p => p.title === tab.title).content.split("\n");
    let recs = (tab.content || "").split("\n").map(text => ({text, sent: text}));
    let same = recs.length === sentLines.length && recs.every((r, i) => r.text === sentLines[i]);
    let free = new Set(recs);
    sentLines.forEach((line, i) => {
      if(!line.trim()) return;
      let rec = same ? recs[i] : [...free].find(r => r.text === line);
      if(!rec) return; // edited by the player meanwhile: their text wins
      free.delete(rec);
      byId[BIBLE_LINE_PREFIX[tab.title] + (i + 1)] = {rec, title: tab.title};
    });
    pages[tab.title] = recs;
  }

  // 2. Time first: clock, needs, ended statuses, overdue duties. Lines keep their place.
  let life = tabs.find(t => t.title === "<Life>");
  let before = life && parseLifeClock(life.content || "");
  let minutes = 0, asleep = 0;
  if(before) {
    let elapsed = resolveBibleElapsed(answer.time, before.date, passage);
    if(simOn()) elapsed = getSimElapsed(elapsed, answer.sim);
    if(elapsed) {
      minutes = elapsed.minutes;
      asleep = elapsed.asleep;
      moveBibleClock(scope, elapsed.minutes - elapsed.asleep, false);
      moveBibleClock(scope, elapsed.asleep, true);
    } else refuse(answer.time, "time");
  }
  let after = life && parseLifeClock(life.content || "");
  let newDay = !!before && !!after && before.date.toDateString() !== after.date.toDateString();
  for(let tab of tabs) (tab.content || "").split("\n").forEach((text, i) => { if(pages[tab.title][i]) pages[tab.title][i].text = text; });

  // The tracking list decides what may change.
  let isFollowed = (title, rec) => {
    let live = pages[title].filter(r => !r.deleted);
    let tracker = getLineTracker(title, live.map(r => r.text), live.indexOf(rec)).tracker;
    let item = !!tracker && getLineTracker(title, live.map(r => r.text), live.indexOf(rec)).item;
    return {tracker, item, on: tracker ? tracker.on : getBibleTrackers().some(t => t.page === title && t.on)};
  };

  // 3. Numbers: the AI gives a difference, the app computes.
  for(let ch of answer.changes) {
    let hit = byId[(ch.id ?? "").toString().trim().toUpperCase()];
    let owner = hit && !hit.rec.deleted && isFollowed(hit.title, hit.rec);
    if(!owner || !owner.tracker) { refuse(ch, "unknown line"); continue; }
    if(isSimOwnedLine(hit.title, hit.rec.text)) { refuse(ch, "written by the app"); continue; }
    if(!owner.on) { refuse(ch, "paused"); continue; }
    if(!["gauge", "level", "amount"].includes(owner.tracker.type)) { refuse(ch, "not a number"); continue; }
    if(!isQuoteInPassage(ch.quote, unread(hit.title))) { refuse(ch, "quote"); continue; }
    let {head, label, value} = splitBibleLine(hit.rec.text);
    let next = changeTrackedNumber(owner.tracker, label, value, ch.name, Number(ch.change));
    if(next === null || next === value) { refuse(ch, "change"); continue; }
    hit.rec.text = head + next;
    applied++;
  }

  // 4. Edits of existing lines.
  for(let edit of answer.edits) {
    let hit = byId[(edit.id ?? "").toString().trim().toUpperCase()];
    let owner = hit && !hit.rec.deleted && isFollowed(hit.title, hit.rec);
    let why = !owner ? "unknown line" : !owner.on ? "paused" : applyBibleLineEdit(pages[hit.title], hit, edit, unread(hit.title), newDay, owner.tracker, owner.item);
    if(why) refuse(edit, why); else applied++;
  }

  // Objects put on, taken off, picked up, lost.
  for(let move of answer.moves) {
    let why = applyBibleItemMove(pages, byId, move, unread);
    if(why) refuse(move, why); else applied++;
  }

  // 5. New lines.
  for(let add of answer.adds) {
    let why = applyBibleLineAdd(pages, byId, add, unread);
    if(why) refuse(add, why); else applied++;
  }

  for(let tab of tabs) tab.content = pages[tab.title].filter(r => !r.deleted).map(r => r.text).join("\n");
  // The AI may have written a status already over or a duty already late.
  if(after) applyLifeClockTick(scope, after.date, after.date, false);
  return {minutes, asleep, start: before ? before.date.getTime() : 0, applied, refused};
}

// Returns "" when applied, else the reason of the refusal.
function applyBibleLineEdit(recs, hit, edit, passage, newDay, tracker, item) {
  let rec = hit.rec, title = hit.title;
  if(rec.deleted) return "unknown line";
  let clean = v => (v ?? "").toString().replace(/\s+/g, " ").trim();
  let oldText = clean(edit.old), newText = clean(edit.new);
  let {head, label, value} = splitBibleLine(rec.text);
  let known = canonicalBibleLabel(label);
  if(known === "Clock") return "clock is computed";
  if(isSimOwnedLine(title, rec.text)) return "written by the app";
  // Gauges and levels only move through "changes"; the text around them can be edited.
  let numbers = v => ["gauge", "level"].includes(tracker?.type) ? getNumberPieces(tracker.type, v).map(p => p.name + p.num).join("|") : "";
  let numbersBefore = numbers(value), effectsBefore = itemEffectsKey(value);
  let unsaid = !value || window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value);
  // A new day, or a weather never given: the AI makes it up, no quote to ask for.
  let dayLine = title === "<Life>" && ((newDay && known === "Today") || (known === "Weather" && (newDay || unsaid)));
  if(!dayLine && !isQuoteInPassage(edit.quote, passage)) return "quote";
  // The label itself can never change: accept a piece that repeats it, keep only the value.
  let withoutLabel = t => { let s = splitBibleLine(t); return label && normalizeForMatch(s.label) === normalizeForMatch(label) ? s.value : t; };
  oldText = withoutLabel(oldText);
  newText = withoutLabel(newText);
  if(oldText === newText) return "no change";
  if(!oldText) {
    let empty = !value || window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value);
    if(!empty && (" " + normalizeForMatch(value) + " ").includes(" " + normalizeForMatch(newText) + " ")) return "already there";
    value = empty ? newText : value.replace(/[;\s]+$/, "") + "; " + newText;
  } else {
    let at = findBiblePiece(value, oldText);
    if(at < 0) {
      // The clock tick may just have changed this very line: use the text the AI saw.
      let seen = splitBibleLine(rec.sent).value;
      if(seen !== value && (at = findBiblePiece(seen, oldText)) >= 0) {
        if(known === "Today" && newDay && oldText !== seen) return "yesterday";
        value = seen;
      } else return "text not found";
    }
    value = value.slice(0, at) + newText + value.slice(at + oldText.length);
    if(!newText) value = value.replace(/;\s*;/g, ";").replace(/^[\s;,]+|[\s;,]+$/g, "").replace(/ {2,}/g, " ");
  }
  if(numbers(value) !== numbersBefore) return "use changes";
  if(known === "Becoming" && simOn() && isSimStageJump(splitBibleLine(rec.text).value, value)) return "one stage at a time";
  if(tracker?.type === "item" && value && itemEffectsKey(value) !== effectsBefore) {
    if(!tracker.bonus) return "numeric effects are off";
    value = cleanItemText(tracker, value);
    // The quote must be about this object or this effect.
    let about = [item ? label || value.split(/[;,(]/)[0] : value, ...getItemEffects(value).map(e => e.name)].flatMap(t => normalizeForMatch(t).split(" ")).filter(w => w.length > 2);
    if(!normalizeForMatch(edit.quote).split(" ").some(w => about.includes(w))) return "effect not in the quote";
  }
  if(!value && item && label) { rec.text = head.trimEnd().replace(/\s*:$/, ""); return ""; } // an object without details is still there
  if(!value) {
    let i = recs.indexOf(rec);
    let next = recs.slice(i + 1).find(r => !r.deleted && r.text.trim());
    let hasChildren = !!next && bibleIndent(next.text) > bibleIndent(rec.text);
    if(known === "Name" || (title === "<Cast>" && known === "Status")) return "cannot be emptied";
    if((title === "<Life>" && label) || known === "Status" || (tracker && !tracker.base && label && !hasChildren)) value = window.BibleLang.isFrenchLine(rec.text, known) || getUiLanguage() === "fr" ? "aucun" : "none";
    else if(hasChildren && !label) return "cannot be removed";
    else if(!hasChildren) { rec.deleted = true; return ""; }
  }
  rec.text = localizeBibleText(head + value).trimEnd();
  return "";
}

// Position of an exact piece of text, or -1 when absent, ambiguous or cutting a word ("50 €" inside "150 €").
function findBiblePiece(value, piece) {
  let found = [];
  let wordish = c => !!c && /[\p{L}\p{N}]/u.test(c);
  for(let i = value.indexOf(piece); i >= 0; i = value.indexOf(piece, i + 1)) {
    let cutsStart = wordish(value[i - 1]) && wordish(piece[0]);
    let cutsEnd = wordish(value[i + piece.length]) && wordish(piece.at(-1));
    if(!cutsStart && !cutsEnd) found.push(i);
  }
  return found.length === 1 ? found[0] : -1;
}

// unread(title): the passage, or only its end for a page that had already read the start.
function applyBibleLineAdd(pages, byId, add, unread) {
  let hit = byId[(add.after ?? "").toString().trim().toUpperCase()];
  let title = hit ? hit.title : getBibleSectionTitles().find(t => normalizeForMatch(t) === normalizeForMatch(add.page) || normalizeForMatch(window.BibleLang.sectionName(t, true)) === normalizeForMatch(add.page));
  let recs = pages[title];
  if(!recs) return "unknown page";
  if(hit && hit.rec.deleted) hit = null;
  if(!isQuoteInPassage(add.quote, unread(title))) return "quote";
  let lines = localizeBibleText((add.text ?? "").toString().replace(/\t/g, "  ")).split("\n").map(l => l.trimEnd()).filter(l => l.trim() && !isSimOwnedLine(title, l)).slice(0, 12);
  if(!lines.length) return "empty";
  let live = recs.filter(r => !r.deleted && r.text.trim());
  let labelOf = line => { let l = splitBibleLine(line).label; return canonicalBibleLabel(l) || normalizeForMatch(l); };

  // A new person goes at the end of the page, as a block.
  let first = splitBibleLine(lines[0]);
  let isPerson = title === "<Cast>" && (canonicalBibleLabel(first.label) === "Name" || (lines.length > 1 && !canonicalBibleLabel(first.label)));
  if(isPerson) {
    let nameOf = s => normalizeForMatch(canonicalBibleLabel(s.label) === "Name" ? s.value : s.label);
    let wanted = nameOf(first);
    if(!wanted) return "no name";
    if(isSimRemovedPerson(wanted)) return "removed by the player";
    if(live.some(r => { let s = splitBibleLine(r.text); return bibleIndent(r.text) === 0 && nameOf(s) === wanted; })) return "already there";
    let followed = l => { let label = splitBibleLine(l).label; return !label || findBibleTracker(title, label)?.on; };
    lines = [lines[0].trim(), ...lines.slice(1).filter(followed).map(l => "  " + l.trim())];
    lines = placeTrackerLines(lines.join("\n"), title, getBibleTrackers()).split("\n");
    hit = null;
  } else {
    if(!hit && !["<World>", "<Plot>"].includes(title)) return "unknown line";
    if(lines.some(l => labelOf(l) === "Clock")) return "clock is computed";
    // One line per label: on the page, or within the person for <Cast>.
    let scope = live;
    if(title === "<Cast>") {
      let i = live.indexOf(hit.rec), from = i, to = i + 1;
      while(from > 0 && bibleIndent(live[from].text) > 0) from--;
      while(to < live.length && bibleIndent(live[to].text) > 0) to++;
      scope = live.slice(from, to);
    }
    if(title !== "<World>" && title !== "<Plot>") {
      let used = new Set(scope.map(r => labelOf(r.text)).filter(Boolean));
      if(lines.some(l => labelOf(l) && used.has(labelOf(l)))) return "label already there";
    }
    // Only what the tracking list follows. Items of a followed list are free.
    let owner = hit ? getLineTracker(title, live.map(r => r.text), live.indexOf(hit.rec)) : {tracker: null, item: false};
    let hitLine = hit && splitBibleLine(hit.rec.text);
    let isOwnTitle = !!owner.tracker && !owner.item && findBibleTracker(title, hitLine.label) === owner.tracker;
    let opens = isOwnTitle && owner.tracker.on && (owner.tracker.type === "item" || (owner.tracker.type === "list" && window.BibleLang.isNone(hitLine.value)));
    let isItem = !!owner.tracker && (owner.item || opens || (!!hitLine.label && !hitLine.value));
    if(isItem) lines = lines.map(l => cleanItemText(owner.tracker, l)).filter(l => l.trim());
    if(!lines.length) return "empty";
    let own = lines.map(l => findBibleTracker(title, splitBibleLine(l).label));
    if(own.some(t => t && !t.on)) return "paused";
    if(!own[0]) {
      if(owner.tracker ? !owner.tracker.on : !getBibleTrackers().some(t => t.page === title && t.on)) return "paused";
      let free = isItem || title === "<World>" || title === "<Plot>";
      if(!free && (title === "<Life>" || lines.some((l, i) => splitBibleLine(l).label && !own[i]))) return "not in the tracking list";
    }
    let existing = new Set(scope.map(r => normalizeForMatch(r.text)));
    if(lines.every(l => existing.has(normalizeForMatch(l)))) return "already there";
    if(hit && !lines.some(l => /^\s/.test(l))) {
      if(opens && !own[0]) openBibleTitle(recs, hit.rec);
      let prev = splitBibleLine(hit.rec.text);
      let isList = prev.label && !prev.value && !findBibleTracker(title, splitBibleLine(lines[0]).label);
      // Same level as the line before, except right under the top line of a block or a list title.
      let block = bibleIndent(hit.rec.text) === 0 && ["<Cast>", "<Hero>", "<Outfit>"].includes(title);
      let indent = " ".repeat(bibleIndent(hit.rec.text) + (isList || block ? 2 : 0));
      lines = lines.map(l => indent + l);
    }
  }
  let newRecs = lines.map(text => ({text, sent: text}));
  if(hit) recs.splice(recs.indexOf(hit.rec) + 1, 0, ...newRecs);
  else {
    while(recs.length && !recs.at(-1).text.trim()) recs.pop();
    recs.push(...newRecs);
  }
  return "";
}

// ── Last reading: memory and cancellation ──
// {end: cursor, pages: {"<Hero>": {before, after, cursor}}}: saved with the story.
function normalizeBibleReading(raw) {
  if(!raw || typeof raw !== "object" || !raw.end || !raw.pages || typeof raw.pages !== "object") return null;
  let pages = {};
  for(let title of getBibleSectionTitles()) {
    let p = raw.pages[title];
    if(p && typeof p === "object") pages[title] = {before: (p.before ?? "").toString(), after: (p.after ?? "").toString(), cursor: p.cursor || null, created: !!p.created};
  }
  return Object.keys(pages).length ? {end: raw.end, pages, sim: raw.sim && typeof raw.sim === "object" ? raw.sim : null} : null;
}

// Puts "current" back as it was before a reading, line by line: what the player changed since stays.
function undoBibleLines(before, after, current) {
  if(current === after) return before;
  let clock = t => window.BibleLang.parseClock(t);
  let b = clock(before), a = clock(after), c = clock(current);
  if(a && b && c && c.getTime() !== a.getTime()) {
    let d = new Date(c);
    d.setMinutes(d.getMinutes() - wallMinutesBetween(b, a));
    current = window.BibleLang.setLineValue(current, "Clock", window.BibleLang.formatDate(d, window.BibleLang.isFrenchLine(current, "Clock")));
  }
  let from = after.split("\n"), to = before.split("\n"), cur = current.split("\n");
  let dp = Array.from({length: from.length + 1}, () => new Array(to.length + 1).fill(0));
  for(let i = from.length - 1; i >= 0; i--) for(let j = to.length - 1; j >= 0; j--) dp[i][j] = from[i] === to[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let steps = []; // {at, old, neu, prev}: null old = put a line back, null neu = drop a line
  let i = 0, j = 0;
  while(i < from.length || j < to.length) {
    if(i < from.length && j < to.length && from[i] === to[j]) { i++; j++; continue; }
    let i0 = i, j0 = j;
    while((i < from.length || j < to.length) && !(i < from.length && j < to.length && from[i] === to[j])) {
      if(j >= to.length || (i < from.length && dp[i + 1][j] >= dp[i][j + 1])) i++; else j++;
    }
    for(let k = 0; k < Math.max(i - i0, j - j0); k++) {
      let old = i0 + k < i ? from[i0 + k] : null, neu = j0 + k < j ? to[j0 + k] : null;
      steps.push({at: Math.min(i0 + k, from.length), old, neu, prev: i0 + k > 0 ? from[Math.min(i0 + k, i) - 1] : null});
    }
  }
  let nearest = (line, at) => cur.reduce((best, l, k) => l === line && (best < 0 || Math.abs(k - at) < Math.abs(best - at)) ? k : best, -1);
  for(let s of steps.reverse()) {
    if(s.old !== null) {
      let k = nearest(s.old, s.at);
      if(k >= 0) cur.splice(k, 1, ...(s.neu === null ? [] : [s.neu]));
    } else if(s.prev === null) cur.unshift(s.neu);
    else {
      let k = nearest(s.prev, s.at - 1);
      if(k >= 0) cur.splice(k + 1, 0, s.neu);
    }
  }
  return cur.join("\n");
}

// Cancels the last reading: pages, needs and clock go back, and its passage is unread again.
function undoLastBibleReading() {
  let last = window.lastBibleReading;
  dropRunningBibleReading();
  if(!last) return false;
  syncOpenBiblePage();
  let data = getNotebookDataForScope("bible");
  for(let [title, page] of Object.entries(last.pages)) {
    let tab = data.tabs.find(t => t.title === title);
    if(!tab) continue;
    // A page written with this reading goes away, unless the player has changed it since.
    if(!page.created || tab.content === page.after) tab.content = undoBibleLines(page.before, page.after, tab.content || "");
    tab.unseenLines = [];
    tab.unseenAt = 0;
    if(page.cursor) window.currentBibleCursors[title] = page.cursor; else delete window.currentBibleCursors[title];
  }
  window.lastBibleReading = null;
  simRestore(getLifeSim(), last.sim);
  setNotebookDataForScope("bible", data);
  showBiblePagesAfterChange();
  return true;
}

// The end of the story is about to be removed: cancel the last reading if it read that part.
function undoBibleReadingBeyond(storyText, keptLength) {
  let last = window.lastBibleReading;
  if(last && resolveBibleCursor(last.end, storyText) > keptLength) return undoLastBibleReading();
  dropRunningBibleReading();
  return false;
}

// Whatever the AI is still reading or writing for the pages no longer counts.
function dropRunningBibleReading() {
  window.bibleUpdateEpoch = (window.bibleUpdateEpoch ?? 0) + 1;
  for(let call of Object.values(window.currentAutoBibleGeneration)) call?.stop?.();
}

// Everything a reading changes, to put it back exactly.
function saveBibleState() {
  return {last: window.lastBibleReading, cursors: cloneBibleCursors(window.currentBibleCursors), contents: getNotebookDataForScope("bible").tabs.map(t => [t.title, t.content]), sim: simSnapshot(getLifeSim())};
}
function restoreBibleState(saved) {
  let data = getNotebookDataForScope("bible");
  for(let tab of data.tabs) tab.content = saved.contents.find(c => c[0] === tab.title)?.[1] ?? tab.content;
  setNotebookDataForScope("bible", data);
  window.lastBibleReading = saved.last;
  simRestore(getLifeSim(), saved.sim);
  window.currentBibleCursors = saved.cursors;
}

// Clock buttons: shift the remembered pages too, so that a later cancellation keeps the shift.
function shiftLastBibleReading(minutes, sleeping) {
  let last = window.lastBibleReading;
  if(!last) return;
  let sim = getLifeSim(), life = last.pages["<Life>"]?.before;
  if(simOn() && last.sim && life && parseLifeClock(life)) {
    // The same time passes in the remembered state.
    let now = simSnapshot(sim), start = parseLifeClock(life).date.getTime();
    simRestore(sim, last.sim);
    simAdvance(sim, start, sleeping ? 0 : minutes, sleeping ? minutes : 0, getSimHeroValues(last.pages["<Hero>"]?.before));
    last.sim = simSnapshot(sim);
    simRestore(sim, now);
  }
  for(let side of ["before", "after"]) {
    let data = {tabs: Object.entries(last.pages).map(([title, p]) => ({title, content: p[side]}))};
    if(!parseLifeClock(data.tabs.find(t => t.title === "<Life>")?.content ?? "")) return;
    moveBibleClock(data, minutes, sleeping);
    for(let tab of data.tabs) last.pages[tab.title][side] = tab.content;
  }
}

// ── Panel ──
function syncOpenBiblePage() {
  if(!window.notepadEditorEl || window.notepadLoadingContent || !isNotepadPanelOpen() || window.currentBibleGeneration) return;
  let data = getNotebookDataForScope("bible");
  let active = data.tabs.find(t => t.id === data.activeTabId);
  if(!active || active.content === (window.notepadEditorEl.value || "")) return;
  active.content = window.notepadEditorEl.value || "";
  setNotebookDataForScope("bible", data);
}

function showBiblePagesAfterChange() {
  try {
    let data = getNotebookDataForScope("bible");
    let active = data.tabs.find(t => t.id === data.activeTabId);
    if(window.notepadEditorEl && active && window.notepadEditorEl.value !== active.content && !window.currentBibleGeneration) {
      window.notepadLoadingContent = true;
      window.notepadEditorEl.value = active.content || "";
      window.notepadLoadingContent = false;
    }
  } catch(e) { window.notepadLoadingContent = false; logIgnoredError(e, "showBiblePagesAfterChange"); }
  updateLifeHud();
  updateBibleQuickBar();
}

// ── Reading ──
// An AI that stays silent for BIBLE_SILENCE_MAX is given up: the player is waiting for it.
async function askBibleReader(instruction, slot = "reading") {
  let buffer = "", timer, giveUp;
  let silent = new Promise(resolve => { giveUp = () => resolve("silent"); });
  let wait = () => { clearTimeout(timer); timer = setTimeout(giveUp, BIBLE_SILENCE_MAX); };
  wait();
  let call = ai({instruction, onChunk: d => { wait(); if(d && !d.isFromStartWith && d.textChunk) buffer += d.textChunk; }});
  window.currentAutoBibleGeneration[slot] = call;
  try {
    let res = await Promise.race([call, silent]);
    if(res === "silent") { call.stop?.(); return {stopped: "silent"}; }
    if(res && (res.stopReason === "error" || res.stopReason === "user")) return {stopped: res.stopReason};
    return {text: buffer.trim() || (res?.text ?? res?.generatedText ?? "").toString()};
  } finally { clearTimeout(timer); delete window.currentAutoBibleGeneration[slot]; }
}

// Reads the unread story for these pages. Returns {ok, read}: read = at least one passage was read.
// On failure the passage stays unread and will be read next time.
// made: pages just written by ensureSimPages, cancelled together with this reading.
async function readBiblePassages(titles, storyText, extra, made) {
  let epoch = window.bibleUpdateEpoch ?? 0;
  let storyId = window.currentStoryId;
  let stale = () => (window.bibleUpdateEpoch ?? 0) !== epoch || window.currentStoryId !== storyId;
  let record = {end: null, pages: made?.pages || {}, sim: made?.sim || null};
  let read = false;
  syncOpenBiblePage();
  syncBibleTrackersFromPages();
  for(let n = 0; n < BIBLE_CALLS_PER_READING; n++) {
    syncOpenBiblePage();
    let contents = Object.fromEntries(getNotebookDataForScope("bible").tabs.map(t => [t.title, t.content || ""]));
    let next = getNextBiblePassage(titles.filter(t => isBiblePageFollowed(t, contents[t])), storyText);
    if(!next) break;
    let sent = next.titles.map(title => ({title, content: contents[title], passage: next.ahead[title]}));
    let answer = null;
    if(next.passage) {
      let instruction = buildBibleReadingInstruction(sent, next, extra);
      for(let attempt = 0; attempt < 2 && !answer; attempt++) {
        let reply = await askBibleReader(instruction);
        if(stale()) return {ok: false, read};
        if(["user", "silent"].includes(reply.stopped)) return {ok: false, read};
        answer = parseBibleReading(reply.text);
      }
      if(!answer) { console.warn("Bible reading: no usable answer, the passage will be read next time."); return {ok: false, read}; }
    }
    syncOpenBiblePage();
    let data = getNotebookDataForScope("bible");
    let before = Object.fromEntries(data.tabs.map(t => [t.title, t.content || ""]));
    if(answer) {
      if(simOn() && !record.sim) record.sim = simSnapshot(getLifeSim());
      let trades = simOn() ? prepareSimTrades(data, sent, answer, next.passage) : null;
      let result = applyBibleReading(data, sent, answer, next.passage);
      if(trades) Object.assign(result, {trades});
      if(simOn()) applySimReading(data, before["<Hero>"], answer.sim, result, next.passage, next.titles);
      if(result.refused.length) console.info("Bible reading: refused changes:\n" + result.refused.join("\n"));
      if(codeDebug || aiDebug) console.log("bible reading:", next.titles, answer, result);
    }
    // The simulation may also have written on a page that was not read.
    let touched = data.tabs.filter(t => next.titles.includes(t.title) || (t.content || "") !== before[t.title]).map(t => t.title);
    for(let title of touched) {
      let tab = data.tabs.find(t => t.title === title);
      if(!record.pages[title]) record.pages[title] = {before: before[title], after: "", cursor: getBibleCursor(title)};
      if(tab.content !== before[title]) {
        tab.lastEditedTime = Date.now();
        // Several passages in one reading: show all the changes since its start.
        noteBibleTabChanged(tab, record.pages[title].before);
      }
      record.pages[title].after = tab.content;
      if(next.titles.includes(title)) setBibleCursorAt(title, next.end, storyText);
    }
    record.end = made?.end || getBibleCursor(next.titles[0]);
    setNotebookDataForScope("bible", data);
    // Another page read separately up to the same point belongs to the same reading.
    let last = window.lastBibleReading;
    let sameEnd = last && !made?.end && resolveBibleCursor(last.end, storyText) === next.end;
    window.lastBibleReading = {end: record.end, pages: mergeBibleReadings(sameEnd ? last.pages : {}, record.pages), sim: (sameEnd && last.sim) || record.sim || null};
    read = true;
    showBiblePagesAfterChange();
    requestSaveCurrentStory({debounceMs: 400});
  }
  return {ok: true, read};
}

function mergeBibleReadings(old, now) {
  let pages = {...old};
  for(let [title, p] of Object.entries(now)) pages[title] = old[title]?.after === p.before ? {...p, before: old[title].before, cursor: old[title].cursor, created: old[title].created} : p;
  return pages;
}

// Readings run one after the other.
function queueBibleReading(task) {
  window.bibleReadingsPending = (window.bibleReadingsPending || 0) + 1;
  updateStorySubmitLock();
  let run = (window.bibleAutoUpdateChain || Promise.resolve()).then(task).catch(e => { console.error(e); return {ok: false, read: false}; });
  window.bibleAutoUpdateChain = run.finally(() => { window.bibleReadingsPending--; updateStorySubmitLock(); });
  return run;
}

function readBibleAfterGeneration() {
  let storyText = storySoFarEl.value;
  let epoch = window.bibleUpdateEpoch ?? 0;
  let titles = getBibleAutoTitles();
  let stale = () => (window.bibleUpdateEpoch ?? 0) !== epoch;
  if(titles.length) queueBibleReading(async () => {
    if(stale()) return null;
    let result = await followStory(titles, storyText, "", stale);
    if(!result.ok && !stale() && !window.userStoppedBible) showStoryDriveNotice(uiT("bible.unread"));
    if(result.ok && result.read && simOn() && !stale()) await runSimWorldTurn(storyText, stale); // seldom: src/sim-world.js
    return result;
  });
}

// Writes the missing pages, then reads what is new.
async function followStory(titles, storyText, extra, stale) {
  window.userStoppedBible = false;
  let made = simOn() ? await ensureSimPages(storyText, stale, extra) : null;
  if(simOn() && !made) return {ok: false, read: false};
  return readBiblePassages(titles, storyText, extra, made);
}

// After a deletion, the reading that was cancelled may also have covered text that remains.
function readRemainingStory() {
  if(window.currentlyGenerating || isBibleBusy()) return;
  let tabs = getNotebookDataForScope("bible").tabs, titles = getBibleAutoTitles().filter(t => isBiblePageFollowed(t, tabs.find(x => x.title === t)?.content));
  let next = getNextBiblePassage(titles, storySoFarEl.value);
  if(next && getSimNarrated(next.passage).trim()) readBibleAfterGeneration();
}

// The story only continues from an up-to-date bible: no new passage meanwhile.
function isBibleBusy() { return !!(window.bibleReadingsPending || window.currentBibleGeneration); }
function updateStorySubmitLock() {
  updateBibleQuickBar(); // its spinner turns as long as the bible is being read
  if(typeof generateBtn === "undefined") return;
  if(isBibleBusy()) {
    generateBtn.disabled = true;
    generateBtn.innerHTML = `${icon("spinner spin-pulse")} ${uiT("bible.reading")}`;
  } else if(!window.currentlyGenerating) {
    generateBtn.disabled = false;
    generateBtn.textContent = uiT(storySoFarEl.value.trim() ? "gen.continueStory" : "gen.newStory");
  }
}

// Every page is always read, in one call; a page the passage does not concern stays as it is.
function getBibleAutoTitles() {
  return getNotebookDataForScope("bible").tabs.map(t => t.title).filter(t => getBibleSectionTitles().includes(t));
}

// "Refresh" button: cancel the last reading and read the same passage again from the same state.
async function refreshBiblePage() {
  let title = getActiveBibleTitle();
  if(!getBibleSectionTitles().includes(title)) return;
  if(window.currentlyGenerating || isBibleBusy()) { alert(uiT("bible.busy")); return; }
  saveNotepadEditorToActiveTab();
  let storyText = storySoFarEl.value;
  let last = window.lastBibleReading;
  let unread = !!getNextBiblePassage([title], storyText)?.passage;
  let again = !unread && !!last?.pages[title];
  let created = window.lastBiblePageCreation;
  let recreate = !unread && !again && created?.title === title && created.content === window.notepadEditorEl.value;
  if(!unread && !again && !recreate) { alert(uiT("bible.nothingNew")); return; }
  let extra = prompt(uiT("misc.bibleOptionalPrompt"));
  if(extra === null) return;
  if(recreate) return generateBibleSection({extra});
  setBiblePanelBusy(true);
  try {
    let result = await queueBibleReading(async () => {
      if(!again) return readBiblePassages([title], storyText, extra.trim());
      let saved = saveBibleState();
      undoLastBibleReading();
      let storyId = window.currentStoryId, epoch = window.bibleUpdateEpoch;
      let same = () => window.currentStoryId === storyId && window.bibleUpdateEpoch === epoch;
      let res = await followStory(Object.keys(last.pages), storyText, extra.trim(), () => !same());
      // No answer: keep the previous result rather than a cancelled page.
      if(!res.ok && !res.read && same()) restoreBibleState(saved);
      return res;
    });
    if(!result?.ok && !window.userStoppedBible) alert(uiT("bible.readingFailed"));
  } finally {
    setBiblePanelBusy(false);
    showBiblePagesAfterChange();
    requestSaveCurrentStory({debounceMs: 400});
  }
}

function stopBibleGeneration() {
  window.userStoppedBible = true;
  window.currentBibleGeneration?.stop?.();
  for(let call of Object.values(window.currentAutoBibleGeneration)) call?.stop?.();
}
