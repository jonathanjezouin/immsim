// Life clock, HUD, and the prompts derived from Hero / Cast / Life.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

// <Life> helpers: the clock/schedule/duties/money bible page (canonical lines).
// Clock line format: "Clock: Tue 3 Jun 2026, 14:00" — parsed for the HUD and
// advanced deterministically by the +1h/+4h/morning buttons (weekday recomputed).
function getLifeTabContent() {
  try {
    let data = getNotebookDataForScope("bible");
    let tab = (data?.tabs || []).find(t => t.title === "<Life>");
    return (tab?.content || "").toString();
  } catch(e) { logIgnoredError(e, "getLifeTabContent"); return ""; }
}

function getHeroTabContent() {
  try {
    let data = getNotebookDataForScope("bible");
    let tab = (data?.tabs || []).find(t => t.title === "<Hero>");
    return (tab?.content || "").toString();
  } catch(e) { logIgnoredError(e, "getHeroTabContent"); return ""; }
}

function getCastTabContent() {
  try {
    let data = getNotebookDataForScope("bible");
    let tab = (data?.tabs || []).find(t => t.title === "<Cast>");
    return (tab?.content || "").toString();
  } catch(e) { logIgnoredError(e, "getCastTabContent"); return ""; }
}

function lifeLineValue(content, label) {
  return window.BibleLang.lineValue(content, label);
}

function parseLifeClock(content) {
  let date = window.BibleLang.parseClock(content ?? getLifeTabContent());
  return date ? { date } : null;
}

// ─── Clock tick: Needs / Status / Today / Duties ───
// Separation: <Life> owns the clock, <Hero> owns Needs + Status, <Outfit> owns its
// Condition snapshot. This code tick only touches STRUCTURED values it can parse
// safely (numeric % needs, status until-times/durations, duty due-datetimes, the
// Today date rollover). Prose needs, outfit condition, weather and money are never
// guessed here — the AI tick rules (bibleTimeTickInstruction) refresh those from
// the story events, using the current clock as context.

// endMs: clock time reached. Rounding on the absolute time makes ten 6-minute steps equal one hour.
function tickNeedsValue(value, elapsedH, sleeping, endMs) {
  try {
    if(simOn()) {
      let next = tickSimNeedsLine(getLifeSim(), value, elapsedH, sleeping, endMs);
      return {value: next, changed: next !== value};
    }
    let segs = (value || "").toString().split(";").map(s => s.trim()).filter(Boolean);
    let changed = false;
    let out = segs.map(seg => {
      let m = seg.match(/^([^%]*?)(\d{1,3})\s*%(.*)$/);
      if(!m) return seg;
      let label = m[1].trim().replace(/[:\-–—]\s*$/, "").trim();
      let labelLow = label.toLowerCase();
      let rate = 0;
      // Label keywords accept both the English canonical names (Energy/Food/Hygiene)
      // and French equivalents (Énergie/Nourriture/Hygiène…), so a French bible
      // value ticks exactly like an English one. (v2.2.0, additive only.)
      if(/energ|énerg|energie|rested|stamina|vitalit|sleep|repos|dormi|fatigue/.test(labelLow) && !/food|faim|nourriture|hygien|hygièn/.test(labelLow)) rate = sleeping ? 12 : -4;
      else if(/food|hunger|hungry|fed|satiety|nourish|meal|thirst|faim|nourriture|manger|repas|soif|affam|satiét|satiete/.test(labelLow)) rate = sleeping ? -3 : -6;
      else if(/hygien|hygièn|clean|groom|comfort|washed|propreté|proprete|lavé|nettoy|sale|malpropre/.test(labelLow)) rate = sleeping ? -1 : -2;
      else return seg;
      let endH = (endMs || 0) / 3600000;
      let next = Math.max(0, Math.min(100, Number(m[2]) + Math.round(rate * endH) - Math.round(rate * (endH - elapsedH))));
      if(next === Number(m[2])) return seg;
      changed = true;
      let rest = (m[3] || "").trim();
      return label + " " + next + "%" + (rest ? " " + rest : "");
    });
    return { value: changed ? out.join("; ") : (value || "").toString(), changed };
  } catch(e) { logIgnoredError(e, "tickNeedsValue"); return { value: (value || "").toString(), changed: false }; }
}

function applyLifeClockTick(data, fromDate, toDate, sleeping) {
  let notes = [];
  // v2.2.0: notes are injected into story/bible prompts — French when UI is French.
  let _frTick = getUiLanguage() === "fr";
  let changedTitles = [];
  let elapsedH = Math.max(0, (toDate.getTime() - fromDate.getTime()) / 3600000);
  let elapsedTxt = String(Math.round(elapsedH * 10) / 10);
  let dateChanged = fromDate.getDate() !== toDate.getDate() || fromDate.getMonth() !== toDate.getMonth() || fromDate.getFullYear() !== toDate.getFullYear();
  let lifeTab = (data?.tabs || []).find(t => t.title === "<Life>");
  if(lifeTab) {
    let content = (lifeTab.content || "").toString();
    let orig = content;
    if(dateChanged && isBibleTracked("<Life>", "Today") && lifeLineValue(content, "Today") && !window.BibleLang.isNone(lifeLineValue(content, "Today"))) {
      let beforeToday = content;
      content = window.BibleLang.setLineValue(content, "Today", window.BibleLang.isFrenchLine(content, "Today") ? "aucun" : "none");
      if(content !== beforeToday) notes.push(_frTick ? "La ligne Aujourd'hui de la veille a été effacée (nouvelle date — elle est reconstruite depuis Emploi du temps à la prochaine mise à jour de <Vie>)" : "Yesterday's Today was cleared (new date — Today is rebuilt from Schedule on the next <Life> update)");
    }
    let duties = isBibleTracked("<Life>", "Duties") && lifeLineValue(content, "Duties");
    if(duties) {
      let ticked = window.BibleLang.tickDuties(duties, toDate, window.BibleLang.isFrenchLine(content, "Duties"));
      if(ticked.changed) {
        let beforeDuties = content;
        content = window.BibleLang.setLineValue(content, "Duties", ticked.value);
        if(content !== beforeDuties && ticked.overdueCount) notes.push(_frTick ? (ticked.overdueCount + (ticked.overdueCount === 1 ? " tâche marquée" : " tâches marquées") + " en retard") : (ticked.overdueCount + (ticked.overdueCount === 1 ? " duty" : " duties") + " marked overdue"));
      }
    }
    if(content !== orig) {
      lifeTab.content = content;
      lifeTab.lastEditedTime = Date.now();
      changedTitles.push("<Life>");
    }
  }
  let heroTab = (data?.tabs || []).find(t => t.title === "<Hero>");
  if(heroTab) {
    let content = (heroTab.content || "").toString();
    let orig = content;
    let needs = (simOn() || isBibleTracked("<Hero>", "Needs")) && lifeLineValue(content, "Needs");
    if(needs) {
      let tickedNeeds = tickNeedsValue(needs, elapsedH, sleeping, toDate.getTime());
      if(tickedNeeds.changed) {
        let beforeNeeds = content;
        content = window.BibleLang.setLineValue(content, "Needs", tickedNeeds.value);
        if(content !== beforeNeeds && !simOn()) notes.push(_frTick ? (sleeping ? ("Besoins ajustés pour " + elapsedTxt + "h de sommeil (Énergie restaurée, Satiété/Hygiène en baisse)") : ("Besoins en décroissance pour " + elapsedTxt + "h éveillé (Énergie/Satiété/Hygiène en baisse)")) : (sleeping ? ("Needs ticked for " + elapsedTxt + "h of sleep (Energy restored, Food/Hygiene eased down)") : ("Needs decayed for " + elapsedTxt + "h awake (Energy/Food/Hygiene down)")));
      }
    }
    let status = isBibleTracked("<Hero>", "Status") && lifeLineValue(content, "Status");
    if(status) {
      let tickedStatus = window.BibleLang.tickStatus(status, toDate, elapsedH, window.BibleLang.isFrenchLine(content, "Status"));
      if(tickedStatus.changed) {
        let beforeStatus = content;
        content = window.BibleLang.setLineValue(content, "Status", tickedStatus.value);
        if(content !== beforeStatus && tickedStatus.expired) notes.push(_frTick ? (tickedStatus.expired + (tickedStatus.expired === 1 ? " statut expiré retiré" : " statuts expirés retirés")) : (tickedStatus.expired + (tickedStatus.expired === 1 ? " expired status was removed" : " expired statuses were removed")));
      }
    }
    if(content !== orig) {
      heroTab.content = content;
      heroTab.lastEditedTime = Date.now();
      changedTitles.push("<Hero>");
    }
  }
  for(let title of tickBibleGauges(data, fromDate, toDate)) if(!changedTitles.includes(title)) changedTitles.push(title);
  return { changedTitles, notes };
}

function getLowestLifeNeed(value) {
  try {
    let best = null;
    for(let seg of (value || "").toString().split(";")) {
      let m = seg.match(/^([^%]*?)(\d{1,3})\s*%/);
      if(!m) continue;
      let n = Number(m[2]);
      let label = m[1].trim().replace(/[:\-–—]\s*$/, "").trim() || "need";
      if(!best || n < best.n) best = { n, label };
    }
    return best && best.n < 35 ? (best.label + " " + best.n + "%") : "";
  } catch(e) { logIgnoredError(e, "getLowestLifeNeed"); return ""; }
}

function bibleTimeTickInstruction() {
  try {
    let section = window.generatingBibleSectionName || "";
    if(section !== "<Hero>" && section !== "<Life>" && section !== "<Outfit>") return "";
    let frMode = getUiLanguage() === "fr";
    let lines = [];
    lines.push(frMode ? "TEMPS QUI PASSE (l'horloge de <Vie> pilote cette section — garde les pages séparées, une seule maison par fait) :" : "TIME TICK (the <Life> clock drives this section — keep the tabs separated, one home per fact):");
    let parsed = null;
    try { parsed = parseLifeClock(); } catch(e) { logIgnoredError(e, "bibleTimeTickInstruction"); }
    if(parsed) lines.push(frMode ? "- Horloge actuelle dans <Vie> : " + window.BibleLang.formatDate(parsed.date, frMode) + ". Juge chaque heure limite, échéance et décroissance ci-dessous par rapport à cette horloge, jamais en arrière." : "- Current clock in <Life>: " + window.BibleLang.formatDate(parsed.date, frMode) + ". Judge every until-time, due-time and decay below against this clock, never backwards.");
    if(parsed && section === "<Life>") lines.push((frMode ? "- Le jour de la semaine de chaque date doit être le bon : " : "- The weekday of every date must be right: ") + getLifeCalendar(parsed.date) + ".");
    if(window.lifeClockNote) lines.push(frMode ? "- Avance manuelle de l'horloge à l'instant : " + window.lifeClockNote : "- Manual clock advance just happened: " + window.lifeClockNote);
    if(section === "<Hero>") {
      lines.push(frMode ? "- Besoins (dans cette section uniquement) : fais-les décroître selon le temps réellement écoulé dans les nouveaux événements — des minutes changent à peine les mots, des heures éveillé affament, fatiguent et salissent le héros, le sommeil ou le repos restaurent Énergie sauf si l'histoire montre un mauvais sommeil, et des jours sans nourriture, boisson ou repos deviennent sévères. Garde les chiffres en % si la ligne Besoins existante les utilise (environ Énergie −4/h éveillé et +12/h en dormant, Satiété −6/h éveillé et −3/h en dormant, Hygiène −2/h éveillé), sinon garde les mots simples ; ne change jamais de format. Ne restaure un besoin QUE si l'histoire montre manger, boire, dormir, se laver ou se reposer — ne guéris jamais par la seule horloge." : "- Needs (this section only): decay them by the time the new events actually took — minutes barely change wording, hours awake make the hero hungrier, tireder and dirtier, sleep or rest raises Energy unless the story shows bad sleep, and days without food, drink or rest become severe. Keep % numbers if the existing Needs line uses them (roughly Energy -4/h awake and +12/h sleeping, Food -6/h awake and -3/h sleeping, Hygiene -2/h awake), otherwise keep plain words; never switch formats. Restore a need ONLY when the story shows eating, drinking, sleeping, washing or resting — never heal by the clock alone.");
      lines.push(frMode ? "- Statut (dans cette section uniquement) : retire toute condition temporaire dont l'heure limite est à l'horloge actuelle ou avant (elle a expiré, elle n'a pas été soignée en avance ; ne la retire en avance que si l'histoire montre un traitement ou une guérison). Raccourcis ou prolonge une durée seulement comme l'histoire le montre (repos, traitement, rechute). N'ajoute un Statut que pour des événements de l'histoire — blessure, maladie, ivresse, empoisonnement, malédiction, entrave, dissimulation — chacun avec une heure limite liée à l'horloge, par exemple (jusqu'au mercredi 3 juin 2026, 20:00). Les cicatrices permanentes et les traits appartiennent à Traits, pas à Statut. Migre tout vocabulaire corporel d'une ancienne ligne Humeur (affamé, blessé, épuisé…) vers Besoins/Statut et laisse Humeur comme humeur uniquement." : "- Status (this section only): remove every temporary condition whose until-time is at or before the current clock (it has expired, not been cured early; only drop it early if the story shows treatment or recovery). Shorten or extend a duration only as the story shows (rest, treatment, relapse). Add a Status only for story events — injury, illness, drunkenness, poisoning, curse, restraint, concealment — each with an until-time tied to the clock, e.g. (until Tue 3 Jun 2026, 20:00). Permanent scars and traits belong in Traits, not Status. Migrate any body wording from an old Now line (hungry, wounded, exhausted) into Needs/Status and leave Now as mood only.");
    } else if(section === "<Life>") {
      lines.push(frMode ? "- Cette section possède l'horloge, jamais le corps : aucune ligne Besoins, Statut ou état de tenue ici, même comme rappel. Écris les échéances des Tâches en format complet (par exemple échéance mercredi 3 juin 2026, 14:00) pour que le mécanisme de retard puisse les lire, reporte les tâches inachevées comme (en retard) au lieu de les supprimer, et reconstruis Aujourd'hui depuis Emploi du temps dès que la date a changé." : "- This section owns the clock, never the body: no Needs, Status or outfit-condition lines here, even as reminders. Write Duties due-times as full Weekday day Mon year, HH:MM so the overdue tick can parse them, carry unfinished duties over as overdue instead of deleting them, and rebuild Today from Schedule whenever the date has changed.");
    } else if(section === "<Outfit>") {
      lines.push(frMode ? "- L'état de chaque vêtement (écrit sur sa propre ligne, jamais une ligne État pour l'ensemble) est un instantané à l'horloge actuelle : le port prolongé, le voyage, le travail, le combat, la pluie, la boue ou le sommeil avec les vêtements l'aggravent progressivement (propres, puis portés, froissés ou sales, puis mouillés, boueux ou déchirés) exactement autant que les nouveaux événements le justifient. Le lavage, le changement ou la réparation ne réinitialisent ou n'améliorent que si l'histoire les montre. N'invente jamais un lavage ou un changement qui n'a pas eu lieu, et n'ajoute ni ne retire jamais de vêtement au-delà de ce que l'histoire montre." : "- The state of each garment (on its own line, never one Condition line for the whole outfit) is a snapshot as of the current clock: long wear, travel, work, fighting, rain, mud or sleeping in the clothes gradually worsens it (clean, then worn, rumpled or dirty, then wet, muddy or torn) exactly as far as the new events support. Washing, changing or repair resets or improves it ONLY when the story shows it. Never invent washing or changing that did not happen, and never add or remove garments beyond what the story shows.");
    }
    return lines.join("\n");
  } catch(e) { logIgnoredError(e, "bibleTimeTickInstruction"); return ""; }
}

// The coming days with their weekday: the AI often gets them wrong.
function getLifeCalendar(date) {
  return Array.from({length: 8}, (_, i) => { let d = new Date(date); d.setDate(d.getDate() + i); return window.BibleLang.formatDate(d, getUiLanguage() === "fr").replace(/ \d+, .*$/, ""); }).join(", ");
}

function lifeWeatherEmoji(weather) {
  let w = (weather || "").toLowerCase();
  // English canonical words plus French equivalents (v2.2.0, additive only).
  if(/thunder|storm|orage|tonnerre/.test(w)) return "⛈️";
  if(/snow|sleet|blizzard|neige|grêle|grele/.test(w)) return "❄️";
  if(/rain|drizzle|shower|pluie|bruine|averses|pleut/.test(w)) return "🌧️";
  if(/fog|mist|brouillard|brume/.test(w)) return "🌫️";
  if(/wind|gale|vent|rafale/.test(w)) return "💨";
  if(/sun|clear|soleil|dégagé|degage|ensoleillé|ensoleille/.test(w)) return "☀️";
  if(/cloud|overcast|nuage|couvert|grisaille/.test(w)) return "☁️";
  return "";
}

// Where the hero is, told by the last reading; else what the Weather line says.
const LIFE_DEGREES = /[,;(]?\s*(?:\d{1,3}\s*(?:[-–−]|à|to)\s*)?([-−]?\d{1,3})(?:[.,]\d)?\s*°\s*([CF])?(?![a-z])\)?/i;
function getLifeTemperature(weather) {
  let here = simOn() ? getLifeSim().scene?.degrees : null, said = (weather || "").match(LIFE_DEGREES);
  if(Number.isFinite(here)) return `${here} °C`;
  return said ? `${said[1].replace("−", "-")} °${(said[2] || "C").toUpperCase()}` : "";
}

function truncateLifeText(s, n) {
  s = (s || "").toString().replace(/\s+/g, " ").trim();
  let first = s.split(";")[0].trim();
  if(first.length > n) first = first.slice(0, n - 1).trim() + "…";
  return first;
}

function getNextLifeTodayItem(content, parsed) {
  try {
    let today = lifeLineValue(content, "Today");
    if(!today) return "";
    let nowMin = parsed.date.getHours() * 60 + parsed.date.getMinutes();
    let best = null;
    for(let seg of today.split(";")) {
      let tm = seg.match(/(\d{1,2}):(\d{2})/);
      if(!tm) continue;
      let mins = Number(tm[1]) * 60 + Number(tm[2]);
      if(mins <= nowMin) continue;
      let label = seg.replace(/(\d{1,2}):(\d{2})/, "").replace(/^[\s\-–—]+/, "").trim();
      let item = `${String(tm[1]).padStart(2, "0")}:${tm[2]}${label ? " " + label : ""}`;
      if(!best || mins < best.mins) best = { mins, item };
    }
    return best ? best.item : "";
  } catch(e) { logIgnoredError(e, "getNextLifeTodayItem"); return ""; }
}

// A line of the page, or "" when it says nothing ("aucun", "Inconnu").
function lifeKnownValue(content, label) {
  let v = lifeLineValue(content, label) || "";
  return window.BibleLang.isNone(v) || window.BibleLang.isUnknown(v) ? "" : v;
}

function updateLifeHud() {
  try {
    renderSimUi();
    if(typeof lifeHudEl === "undefined" || !lifeHudEl) return;
    let content = getLifeTabContent();
    let parsed = parseLifeClock(content);
    if(!content.trim() || !parsed) { lifeHudEl.hidden = true; return; }
    const weekdays = uiT("life.weekdays").split(",");
    const months = uiT("life.months").split(",");
    let d = parsed.date;
    let hh = String(d.getHours()).padStart(2, "0");
    let mm = String(d.getMinutes()).padStart(2, "0");
    let parts = [`${weekdays[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} · ${hh}:${mm}`];
    let weather = lifeKnownValue(content, "Weather");
    let degrees = getLifeTemperature(weather);
    if(degrees) parts.push(`🌡️ ${degrees}`);
    if(weather) {
      let wTxt = truncateLifeText(weather.replace(LIFE_DEGREES, "").replace(/^[\s,;]+/, ""), 30);
      parts.push(wTxt ? `${lifeWeatherEmoji(weather)} ${wTxt}`.trim() : "");
    }
    let next = getNextLifeTodayItem(content, parsed);
    if(next) parts.push(`⏰ ${next}`);
    else {
      let duties = lifeKnownValue(content, "Duties");
      if(duties) parts.push(`📌 ${uiT("life.dutiesPrefix", {text: truncateLifeText(duties, 38)})}`);
    }
    let money = lifeKnownValue(content, "Money");
    if(money) parts.push(`💰 ${truncateLifeText(money, 34)}`);
    try {
      let heroContent = getHeroTabContent();
      let status = lifeKnownValue(heroContent, "Status");
      if(status) {
        let firstStatus = window.BibleLang.stripUntil(status.split(";")[0]);
        if(firstStatus) parts.push(uiT("life.statusPrefix", {text: truncateLifeText(firstStatus, 30)}));
      }
      let lowNeed = getLowestLifeNeed(lifeLineValue(heroContent, "Needs"));
      if(lowNeed && !simOn()) parts.push(uiT("life.needsPrefix", {text: lowNeed}));
    } catch(e) { logIgnoredError(e, "updateLifeHud"); }
    if(typeof lifeHudTextEl !== "undefined" && lifeHudTextEl) lifeHudTextEl.textContent = parts.filter(Boolean).join(" · ");
    lifeHudEl.hidden = false;
    lifeHudEl.style.display = "flex";
  } catch(e) { console.error(e); }
}

function openLifeTab() {
  try {
    openBiblePanel();
    setActiveNotepadTabByName("<Life>");
  } catch(e) { console.error(e); }
}

function advanceLifeClock(step) {
  try {
    if(window.currentlyGenerating || window.bibleReadingsPending) return;
    let data = getNotebookDataForScope("bible");
    // Sync any unsaved editor edits for the open tab first, so the tick never overwrites them.
    try {
      let activeBefore = (data.tabs || []).find(t => t.id === data.activeTabId);
      if(window.notepadEditorEl && !window.notepadLoadingContent && activeBefore) activeBefore.content = window.notepadEditorEl.value || "";
    } catch(e) { logIgnoredError(e, "advanceLifeClock"); }
    let tickBeforeContents = {};
    try { for(let t of (data.tabs || [])) tickBeforeContents[t.title] = (t.content || "").toString(); } catch(e) { logIgnoredError(e, "advanceLifeClock"); }
    let tab = (data.tabs || []).find(t => t.title === "<Life>");
    if(!tab) return;
    let content = (tab.content || "").toString();
    let parsed = parseLifeClock(content);
    if(!parsed) { openLifeTab(); return; }
    let from = new Date(parsed.date);
    let d = new Date(parsed.date);
    if(step === "morning") {
      d.setHours(7, 0, 0, 0);
      if(d.getTime() <= from.getTime()) { d.setDate(d.getDate() + 1); d.setHours(7, 0, 0, 0); }
    } else {
      d.setMinutes(d.getMinutes() + (Number(step) || 1) * 60);
    }
    // Clock, structured Needs/Status in <Hero>, Today rollover + duty due-dates in <Life>.
    // (Prose needs, outfit condition, weather and money change only when the story shows it.)
    let minutes = wallMinutesBetween(from, d);
    let tick = moveBibleClock(data, minutes, step === "morning");
    tab.lastEditedTime = Date.now();
    shiftLastBibleReading(minutes, step === "morning");
    advanceSimByHand(tickBeforeContents["<Hero>"], from.getTime(), minutes, step === "morning", data);
    // v2.1.0: the deterministic tick (clock line, Needs/Status, Today/Duties)
    // is a bible change too — record changed lines as unseen / highlighted.
    try {
      for(let t of (data.tabs || [])) {
        if(t.title in tickBeforeContents) noteBibleTabChanged(t, tickBeforeContents[t.title]);
      }
    } catch(e) { console.error(e); }
    setNotebookDataForScope("bible", data);
    try {
      let active = data.tabs.find(t => t.id === data.activeTabId);
      if(window.notepadEditorEl && active && (active.title === "<Life>" || active.title === "<Hero>")) {
        window.notepadLoadingContent = true;
        window.notepadEditorEl.value = active.content || "";
        window.notepadLoadingContent = false;
      }
    } catch(e) { logIgnoredError(e, "advanceLifeClock"); }
    window.lifeClockNote = (getUiLanguage() === "fr") ? `L'horloge vient d'avancer jusqu'à ${window.BibleLang.formatDate(d, getUiLanguage() === "fr")}.` : `The clock was just advanced to ${window.BibleLang.formatDate(d, getUiLanguage() === "fr")}.`;
    if(tick && tick.notes && tick.notes.length) window.lifeClockNote += " " + tick.notes.join("; ") + ".";
    if(d.getDate() !== from.getDate() || d.getMonth() !== from.getMonth() || d.getFullYear() !== from.getFullYear()) {
      window.lifeClockNote += (getUiLanguage() === "fr") ? " Un nouveau jour a commencé : reconstruis Aujourd'hui depuis Emploi du temps, reporte les Tâches inachevées (marque (en retard) celles manquées), et rafraîchis Météo pour le nouveau jour." : " A new day has begun: rebuild Today from Schedule, carry unfinished Duties over (mark missed ones overdue), and refresh Weather for the new day.";
    }
    requestSaveCurrentStory({debounceMs: 400});
    updateLifeHud();
    try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "advanceLifeClock"); }
  } catch(e) { console.error(e); }
}

function getLifeRhythmPrompt() {
  try {
    let content = getLifeTabContent();
    if(!content.trim()) return "";
    let parsed = parseLifeClock(content);
    let lines = [];
    let frMode = getUiLanguage() === "fr";
    lines.push(frMode ? "# TEMPS, EMPLOI DU TEMPS, TÂCHES ET ARGENT (depuis <Vie> — obéis silencieusement, ne déverse jamais en chiffres ni en informations) :" : "# TIME, SCHEDULE, DUTIES & MONEY (from <Life> — obey silently, never dump as numbers or info):");
    if(parsed) {
      const weekdaysFull = frMode ? ["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"] : ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
      const monthsFull = frMode ? ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"] : ["January","February","March","April","May","June","July","August","September","October","November","December"];
      let d = parsed.date;
      let hh = String(d.getHours()).padStart(2, "0");
      let mm = String(d.getMinutes()).padStart(2, "0");
      lines.push(frMode ? `- Maintenant : ${weekdaysFull[d.getDay()]} ${d.getDate()} ${monthsFull[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm} — fais confiance à ce jour de semaine et à cette date plutôt qu'à tout jour de semaine contradictoire écrit dans <Vie>.` : `- Now: ${weekdaysFull[d.getDay()]} ${d.getDate()} ${monthsFull[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm} — trust this weekday and date over any conflicting weekday written in <Life>.`);
    }
    if(simOn()) {
      // The pages are already in the prompt, needs and hardship are in getSimPrompt(): only the rules that remain.
      if(window.lifeClockNote) lines.push(`- ${literal(window.lifeClockNote)}`);
      lines.push(frMode ? "- Le temps avance selon la durée de l'action, jamais en arrière ; aucun saut de plusieurs jours que l'histoire ne montre pas. Lieux et gens suivent leurs horaires. Un retard ou une tâche oubliée a une suite crédible. L'argent ne bouge que si l'histoire le montre."
        : "- Time moves with the length of the action, never backwards; no jump of several days the story does not show. Places and people follow their hours. A delay or forgotten duty has a credible outcome. Money only moves if the story shows it.");
      return lines.join("\n");
    }
    if(frMode) content = localizeBibleText(content);
    for(let label of ["Weather", "Schedule", "Today", "Duties", "Money"]) {
      let v = lifeLineValue(content, label);
      if(v) lines.push(frMode ? `- ${window.BibleLang.LABELS_FR[label]} : ${literal(v)}` : `- ${label}: ${literal(v)}`);
    }
    try {
      let heroContent = localizeBibleText(getHeroTabContent());
      let needs = lifeLineValue(heroContent, "Needs");
      let status = lifeLineValue(heroContent, "Status");
      if(needs || status) {
        let condParts = [];
        if(needs) condParts.push((frMode ? "Besoins : " : "Needs: ") + needs);
        if(status && !window.BibleLang.isNone(status)) condParts.push((frMode ? "Statut : " : "Status: ") + status);
        if(condParts.length) lines.push(frMode ? `- État du héros (depuis <Héros> — les Besoins/Statut y vivent, lecture seule ici) : ${literal(condParts.join("; "))}` : `- Hero condition (from <Hero> — Needs/Status live there, read only here): ${literal(condParts.join("; "))}`);
      }
    } catch(e) { logIgnoredError(e, "getLifeRhythmPrompt"); }
    if(window.lifeClockNote) lines.push(`- ${literal(window.lifeClockNote)}`);
    lines.push(frMode ? `- Laisse le temps passer de façon plausible selon la durée de l'action (une conversation : des minutes ; un voyage ou un quart de travail : des heures ; dormir ou un changement de scène : jusqu'au lendemain matin). Ne recule jamais dans le temps, ne saute jamais de jours sans que l'histoire montre du repos, un voyage ou une pause, et garde le jour de semaine, la date et la météo cohérents avec le dernier paragraphe.` : `- Let time pass plausibly for what the action takes (a chat: minutes; travel or a work shift: hours; sleeping or a scene break: to the next morning). Never move time backwards, never jump days without the story showing rest, travel or a break, and keep weekday, date and weather continuous with the last paragraph.`);
    lines.push(frMode ? `- L'emploi du temps est le rythme de cette vie : horaires de travail, cours, jours de marché ou de repos, rendez-vous réguliers. Les gens sont là où leur emploi du temps les place, et les lieux ouvrent ou ferment selon l'heure. Être en retard, manquer un quart ou un cours, ou rater un rendez-vous peut avoir plus tard une petite conséquence réaliste — mais sans forcer l'histoire : les tâches sont une pression de fond que le joueur peut honorer ou négliger, surgissant brièvement à travers une cloche, un rappel, une porte fermée, la faim ou la fatigue, sans jamais harceler à chaque paragraphe et sans jamais retirer le choix au joueur.` : `- Schedule is the rhythm of this life: working hours, classes, market or rest days, regular rendezvous. People are where their schedule puts them, and places open or close by the hour. Being late, skipping a shift or class, or missing a rendezvous can have a small realistic consequence later — but do not railroad: duties are background pressure the player may honour or neglect, surfacing briefly through a bell, a reminder, a closed door, hunger or tiredness, never nagging every paragraph and never taking the choice away from the player.`);
    lines.push(frMode ? `- « Aujourd'hui » ne liste que les événements et rendez-vous du jour courant : les heures déjà passées sont faites ou manquées, celles à venir approchent. Quand un jour passe dans l'histoire, « Aujourd'hui » est reconstruit à partir de l'emploi du temps et les tâches inachevées deviennent en retard.` : `- Today lists timed events and rendezvous for the current date only: times already past are done or missed, upcoming ones are approaching. When a day passes in the story, Today is rebuilt from Schedule and unfinished Duties carry over as overdue.`);
    lines.push(frMode ? `- L'argent ne change que lorsque l'histoire montre qu'on gagne, dépense, paie ou perd de l'argent (un jour de paie tombant pendant un sommeil ou un saut dans le temps compte, une fois). Garde des montants cohérents avec le salaire indiqué dans <Vie> ; la rareté ou une rentrée inespérée doivent influencer les choix par le comportement, pas être annoncées comme une statistique.` : `- Money changes only when the story shows earning, spending, paying or losing it (a payday falling inside a sleep or time-skip counts, once). Keep amounts sane next to the wage in <Life>; scarcity or a windfall should shape choices through behaviour, not be announced as a stat.`);
    lines.push(frMode ? `- Les besoins et statuts du héros (depuis <Héros>) façonnent silencieusement le corps : la faim, la fatigue, la douleur, l'ivresse ou la maladie ralentissent le héros, causent de petites erreurs et une envie de nourriture, de repos ou de soins. N'annonce jamais tout cela comme des statistiques ou une liste à cocher à chaque paragraphe, et ne restaure jamais rien (manger, dormir, soigner, laver) ni ne laisse expirer un statut sauf si l'histoire le montre ou si son heure limite sur l'horloge est passée — à mesure que les heures passent, ils empirent d'eux-mêmes. L'état des vêtements dans <Tenue> ne change de même que lorsque l'usure, la météo, le lavage ou le changement sont montrés.` : `- Hero Needs/Status (from <Hero>) shape the body silently: hunger, tiredness, pain, drunkenness or sickness slow the hero down, cause small mistakes and a craving for food, rest or treatment. Never announce them as stats or a checklist every paragraph, and never restore them (eat, sleep, heal, wash) or expire a status unless the story shows it or its until-time has passed on the clock — as hours pass they creep worse on their own. The clothing Condition in <Outfit> likewise only changes when wear, weather, washing or changing is shown.`);
    return lines.join("\n");
  } catch(e) { logIgnoredError(e, "getLifeRhythmPrompt"); return ""; }
}

function isEmptyBecomingLine(value) {
  let v = (value ?? "").toString().trim();
  return !v || window.BibleLang.isNone(v) || window.BibleLang.isUnknown(v);
}

// <Hero> Becoming/Pull-friction/Tastes: identity change, hero only (no new tab).
// Empty when the hero lines are absent/none, so stories without an identity
// change get no extra prompt text and no behaviour change.
function getBecomingPrompt() {
  try {
    let heroContent = getHeroTabContent();
    if(!heroContent.trim()) return "";
    let frMode = getUiLanguage() === "fr";
    let parts = [];
    let becoming = lifeLineValue(heroContent, "Becoming");
    let pull = lifeLineValue(heroContent, "Pull / friction");
    let tastes = lifeLineValue(heroContent, "Tastes");
    if(!isEmptyBecomingLine(becoming)) parts.push((frMode ? "Évolution : " : "Becoming: ") + literal(becoming.trim()));
    if(!isEmptyBecomingLine(pull)) parts.push((frMode ? "Attirance/freins : " : "Pull/friction: ") + literal(pull.trim()));
    if(!isEmptyBecomingLine(tastes)) parts.push((frMode ? "Goûts : " : "Tastes: ") + literal(tastes.trim()));
    if(!parts.length) return "";
    if(simOn()) return getSimBecomingPrompt(parts.join("; "));
    let lines = [];
    lines.push(frMode ? "# DEVENIR — CHANGEMENT D'IDENTITÉ (depuis <Héros> — obéis silencieusement ; montre par le comportement, les sentiments et les petits choix, n'annonce jamais les étapes, les pistes ni les pourcentages) :" : "# BECOMING — IDENTITY CHANGE (from <Hero> — obey silently; show through behaviour, feelings and small choices, never announce stages, tracks or percentages):");
    lines.push(frMode ? `- Changement actuel : ${parts.join("; ")}` : `- Current change: ${parts.join("; ")}`);
    lines.push(frMode ? `- Quatre horloges avancent à des vitesses différentes : vouloir/goût (de la curiosité à l'appréciation sincère), faire (pratique, compétence, habitude), montrer (vêtements, argot, présentation, paroles) et appartenir (être accepté et nommé par un groupe). Affirmer un changement, acheter l'équipement ou dire les mots ne crée PAS instantanément de la compétence, du goût, de la confiance ou de l'appartenance. Un débutant est visiblement un débutant : maladroit, lent, qui réfléchit trop, qui craint d'être vu en train d'essayer, qui cache les preuves, qui s'entraîne seul, ou à l'aise avec les personnes sûres mais figé devant les autres.` : `- Four clocks move at different speeds: want/taste (curiosity to genuine liking), do (practice, competence, habit), show (clothes, slang, presentation, words) and belong (being accepted and named by a group). Claiming a change, buying the gear or saying the words does NOT instantly create skill, taste, confidence or belonging. A beginner is visibly a beginner: awkward, slow, overthinking, afraid of being seen trying, hiding evidence, practising alone, or fluent with safe people and frozen with everyone else.`);
    lines.push(frMode ? `- Le public compte : respecte ce qui est privé/public et qui sait. Le héros peut changer de code entre son groupe d'origine, son nouveau groupe et seul. Les PNJ ne doivent réagir qu'à un changement qu'ils connaissent ou peuvent voir ; personne n'est télépathe pour des essais secrets. Une personne-pont (enseignant, autre débutant, un témoin bienveillant) peut réduire le coût ; les moqueries, le rejet et les tests de loyauté venant des deux groupes peuvent faire grimper la honte.` : `- Audience matters: respect private/public and who knows. The hero may code-switch between origin group, new group and alone. NPCs must only react to a change they know about or can see; nobody is telepathic about secret trials. A bridge person (teacher, fellow beginner, one kind witness) can lower the cost; mockery, gatekeeping and loyalty tests from either group can spike shame.`);
    lines.push(frMode ? `- Le coût psychologique est réel et cumulatif : honte d'être vu en train d'essayer ou d'être mauvais, appréhension avant de se présenter, cacher les achats, les vêtements ou l'histoire, éviter les gens ou les endroits, s'entraîner en secret, rationaliser, irritabilité, soulagement quand c'est fini — et envie, fierté ou tendresse après une petite victoire privée. Fais-le apparaître brièvement aux moments importants par le comportement ; ne harcèle jamais à chaque paragraphe et ne déverse jamais d'informations comme un diagnostic.` : `- Psychological cost is real and cumulative: shame at being seen trying or being bad at it, dread before showing up, hiding purchases/clothes/history, avoiding people or places, skipping practice, rationalising, irritability, relief when it is over — and craving, pride or tenderness after a small private win. Surface this briefly at meaningful moments through behaviour; never nag it every paragraph and never info-dump it as a diagnosis.`);
    lines.push(frMode ? `- Abandonner est un résultat réel, pas un échec que l'histoire doit secourir : quand les coûts s'accumulent et que le héros continue d'éviter, de reporter, de cacher ou de renoncer, laisse la dérive, la rechute ou l'abandon émerger honnêtement, avec un mélange de deuil, de soulagement et de honte, et des résidus (les anciens goûts, loyautés, habitudes et compétences restent). Mais n'abandonne pas définitivement un changement que le joueur poursuit activement à sa place au sein d'une seule scène : dramatise la tentation, l'hésitation ou l'étape manquée et laisse le point de décision ouvert. Si le joueur pousse à plusieurs reprises, honore l'effort — la compétence, le goût et l'appartenance grandissent alors progressivement, jamais d'un bond.` : `- Giving up is a real outcome, not a failure the story must rescue the hero from: when costs pile up and the hero keeps avoiding, skipping, hiding or cancelling, let drift, relapse or quitting emerge honestly, with mixed grief/relief/shame and residue (old tastes, loyalties, skills and habits remain). But do not permanently surrender a change the player is actively pursuing on the player's behalf within one scene: dramatise the temptation, hesitation or a missed step and leave the decision point open. If the player pushes through repeatedly, honour the effort — competence, taste and belonging then grow gradually, never in one leap.`);
    lines.push(frMode ? `- Résidus et rechute : sous stress, fatigue ou devant l'ancien groupe/la famille, les anciens goûts, l'argot, les habitudes et les loyautés peuvent refaire surface. L'intégration signifie que la nouvelle manière devient la norme inconsciente ; partir signifie que l'ancien chemin subsiste en partie. Ni l'un ni l'autre n'est instantané ni total.` : `- Residue and relapse: under stress, tiredness or in front of the old group/family, earlier tastes, slang, habits and loyalties can resurface. Integration means the new way becomes the unthinking default; leaving means the old way partly remains. Neither is instant or total.`);
    lines.push(frMode ? `- Les coûts pratiques restent cohérents avec le reste de la bible : une pratique ou un rendez-vous récurrent appartient à l'emploi du temps dans <Vie> et peut entrer en collision avec les tâches, l'argent et le sommeil ; les douleurs/blessures appartiennent au statut du héros, la fatigue/la faim aux besoins, les vêtements à <Tenue>. Ce bloc ne concerne que le sens identitaire, l'attirance et les freins.` : `- Practical costs stay consistent with the rest of the bible: a recurring practice/meeting belongs in <Life> Schedule and can collide with duties, money and sleep; soreness/injury belongs in Hero Status, tiredness/hunger in Needs, clothes in <Outfit>. This block owns only the identity meaning, the pull and the friction.`);
    return lines.join("\n");
  } catch(e) { logIgnoredError(e, "getBecomingPrompt"); return ""; }
}

// <Cast> NPC traits: optional core `Traits:` lines (v2.4.0), mirroring the
// Hero's slow core. Parsed best-effort from the Cast tab so story generation
// can play them silently; no traits recorded anywhere => "" (no prompt change).
function parseCastTraits(content) {
  try {
    let entries = [];
    let seen = new Set();
    let currentName = "";
    let knownLabels = ["name", "status", "look", "traits", "relation / want", "age / look", "nom", "statut", "apparence", "relation / envie", "âge / apparence"];
    for(let rawLine of (content ?? "").toString().split("\n")) {
      let line = rawLine.trim();
      if(!line) continue;
      let nameMatch = line.match(/^(?:Name|Nom)\s*:\s*(.*)$/i);
      if(nameMatch) { currentName = sanitizeFateText(nameMatch[1], 60); continue; }
      let traitsValue = "";
      let lineTraits = line.match(/^Traits\s*:\s*(.+)$/i);
      if(lineTraits) {
        traitsValue = lineTraits[1];
      } else {
        // One-line entry form: "Maya — friend; wants...; Traits: Brave; stubborn"
        let inline = line.match(/^(.{1,60}?)\s*(?:—|--|–|-)\s+.*?\bTraits\s*:\s*(.+)$/i);
        if(inline && !/^relation\s*\//i.test(line)) {
          currentName = sanitizeFateText(inline[1], 60);
          traitsValue = inline[2];
        }
      }
      if(traitsValue) {
        traitsValue = sanitizeFateText(traitsValue, 140);
        if(!isEmptyBecomingLine(traitsValue)) {
          let key = (currentName + "|" + traitsValue).toLowerCase();
          if(!seen.has(key)) {
            seen.add(key);
            entries.push({ name: currentName, traits: traitsValue });
          }
        }
        continue;
      }
      // Bare block heading form: "Coach Ray:" on its own line.
      let heading = line.match(/^([A-Za-zÀ-ÖØ-öø-ÿ][^:{}]{0,58}):\s*$/);
      if(heading && !knownLabels.includes(heading[1].trim().toLowerCase())) {
        currentName = sanitizeFateText(heading[1], 60);
      }
    }
    return entries.slice(0, 12);
  } catch(e) { logIgnoredError(e, "parseCastTraits"); return []; }
}

function getNpcTraitsPrompt() {
  try {
    if(simOn()) return ""; // the simulation has its own sheet: getSimPrompt()
    let entries = parseCastTraits(getCastTabContent());
    if(!entries.length) return "";
    let frMode = getUiLanguage() === "fr";
    let lines = [];
    lines.push(frMode ? "# TRAITS DES PNJ (depuis <Personnages> — joue-les silencieusement par le comportement, les paroles et les choix ; n'annonce jamais les traits comme des étiquettes ou un diagnostic) :" : "# NPC TRAITS (from <Cast> — play them silently through behaviour, word choice and choices; never announce traits as labels or a diagnosis):");
    for(let e of entries) lines.push(`- ${e.name ? literal(e.name) + ": " : ""}${literal(e.traits)}`);
    lines.push(frMode ? "- Ce sont des dispositions centrales, pas des costumes : un PNJ agit selon elles quand la scène s'y prête (un courageux hésite encore, un gentil sait refuser) ; elles colorent sa façon de poursuivre son envie et de réagir au héros, sans écraser sa relation, son envie, ses liens de groupe ni la situation. Deux traits peuvent tirer en sens opposés : montre la friction dans un petit choix plutôt que de rendre la personne plate. Ne force pas chaque trait de chaque PNJ dans chaque paragraphe — seulement les PNJ présents, et seulement là où ça ressort naturellement." : "- These are core dispositions, not costumes: an NPC acts from them when the scene calls for it (a brave NPC still hesitates, a kind NPC still refuses); they colour how the NPC pursues their want and reacts to the hero, without overriding their relation, want, group links or the situation. Two traits can pull in opposite ways — show the friction in a small choice rather than flattening the person. Don't force every trait of every NPC into every paragraph: only present NPCs, only where it naturally surfaces.");
    return lines.join("\n");
  } catch(e) { logIgnoredError(e, "getNpcTraitsPrompt"); return ""; }
}

// Bible-updater rules for identity change + groups, scoped to the section being
// created (bibleAutoUpdatePrompt) or read (buildBibleReadingInstruction).
function bibleBecomingInstruction(section) {
  try {
    let created = !section;
    section = section || window.generatingBibleSectionName || "";
    if(section !== "<Hero>" && section !== "<Cast>" && section !== "<World>" && section !== "<Life>" && section !== "<Outfit>" && section !== "<Plot>") return "";
    if(simOn() && ["<Hero>", "<Cast>"].includes(section)) return getSimBecomingRules(section, created);
    let frMode = getUiLanguage() === "fr";
    let lines = [];
    lines.push(frMode ? "RÈGLES DEVENIR / GROUPES / TRAITS PNJ (changement d'identité — héros uniquement ; garde les pages séparées) :" : "BECOMING / GROUPS / NPC TRAITS RULES (identity change — hero only; keep the pages separated):");
    if(section === "<Hero>") {
      lines.push(frMode ? "- Traits est le cœur lent : ne le change que pour des preuves répétées dans le temps ou un événement explicite qui brise l'identité. De nouveaux vêtements, un nouvel argot, une première pratique ou un saut d'humeur ne réécrivent PAS Traits — ils appartiennent à Évolution/Attirance-freins/Goûts." : "- Traits is the slow core: change it only for repeated evidence over time or an explicit identity-shattering event. New clothes, slang, a first practice or a mood swing do NOT rewrite Traits — they belong in Becoming/Pull-friction/Tastes.");
      lines.push(frMode ? "- N'ajoute Évolution/Attirance-freins/Goûts que lorsque la présentation ou les nouveaux événements établissent une curiosité, une aspiration, une pression, des essais répétés, le fait de rejoindre ou quitter un groupe, ou un goût qui évolue. Si rien ne s'applique, omets complètement ces lignes (n'écris jamais aucun pour elles) et n'invente jamais une transformation à partir d'une seule action d'aventure ponctuelle. Si elles existent déjà, préserve-les sauf si les nouveaux événements les contredisent." : "- Add Becoming/Pull-friction/Tastes only when the overview or new events establish curiosity, aspiration, pressure, repeated trial, joining or leaving a group, or a taste that is shifting. If none applies, omit those lines entirely (never write none for them) and never invent a transformation from a one-off adventure action. If they already exist, preserve them unless the new events contradict them.");
      lines.push(frMode ? "- Format Évolution : direction dans les mots du héros ; étape (curieux / essaie en secret / intermittent / à moitié assumé / public / intégré / en partance / abandonné) ; privé ou public et connu de qui ; compétence (débutant complet, s'entraîne seul, maladroit en public, compétent en privé). Les pistes avancent séparément — vouloir/goût, faire (pratique/compétence/habitude), montrer (présentation), appartenir (acceptation/reconnaissance par le groupe) : note les écarts simplement, par exemple présentation en avance sur le goût/la compétence, accepté par le nouveau groupe mais secret à la maison, en a envie mais déteste pratiquer." : "- Becoming format: direction in the hero's own words; stage (curious / secretly trying / intermittent / half-claimed / public / integrated / leaving / given up); private or public and known to whom; competence (complete beginner, practising alone, awkward in public, competent privately). The tracks move separately — want/taste, do (practice/competence/habit), show (presentation), belong (group acceptance/recognition): record gaps plainly, e.g. presentation ahead of taste/skill, accepted by the new group but secret at home, wants it but hates doing it.");
      lines.push(frMode ? "- Avance l'étape d'au plus un cran par mise à jour, sauf si l'horloge de <Vie> montre un saut dans le temps de plusieurs jours/semaines dans les nouveaux événements, auquel cas l'habitude/la compétence peut se consolider — note toujours le coût et le résidu. L'intention n'est pas un fait : prévoir, regarder ou acheter l'équipement reste seulement curieux/essaie en secret ; la compétence ne monte qu'avec une pratique montrée." : "- Move the stage at most one step per update, unless the <Life> clock shows a time-skip of days/weeks in the new events, in which case habit/competence may consolidate — still record the cost and residue. Intention is not fact: planning, watching or buying gear is still only curious/secretly trying; competence rises only with shown practice.");
      lines.push(frMode ? "- Attirance/freins est le moteur psychologique : attirance (curiosité, envie, attraction pour une personne, fascination esthétique, ennui de l'ancienne vie, envie d'être vu autrement, plaisir d'une petite compétence) contre freins (honte d'être vu en train d'essayer ou d'être mauvais, appréhension, preuves cachées, peur des moqueries ou du rejet, trahir son groupe/famille/foi/travail/école d'origine, barrières du nouveau groupe, coût en temps/argent/corps). Nomme le public précis qui compte ; une gêne générique est faible." : "- Pull/friction is the psychological engine: pull (curiosity, envy, attraction to a person, aesthetic fascination, boredom with the old life, wanting to be seen differently, pleasure of small competence) against friction (shame at being seen trying or being bad at it, dread, hiding evidence, fear of mockery or rejection, betraying an origin group/family/faith/work/school, gatekeeping by the new group, cost in time/money/body). Name the specific audience that matters; generic embarrassment is weak.");
      lines.push(frMode ? "- Le coût peut y mettre fin : un moment maladroit est un faux pas (l'étape reste, les freins grandissent). Évitement répété, séances manquées, rendez-vous annulés, équipement caché ou rendu, paroles d'abandon ou soulagement visible à l'arrêt forment un motif — recule alors l'étape (intermittent / en partance / abandonné) et écris simplement que le coût est trop élevé dans Attirance/freins. Ne passe jamais directement de essaie en secret à intégré parce que le joueur l'a déclaré ; n'efface jamais Évolution parce que le héros a fait une pause d'une scène." : "- Cost can end it: one awkward moment is a slip (stage stays, friction grows). Repeated avoidance, skipped sessions, cancelled meetings, hidden/returned gear, quitting words or visible relief at stopping are a pattern — then step the stage back (intermittent / leaving / given up) and write the cost-too-high plainly in Pull/friction. Never flip straight from secretly trying to integrated because the player declared it; never erase Becoming because the hero paused for one scene.");
      lines.push(frMode ? "- Les goûts évoluent lentement et séparément du comportement : distingue aime maintenant / s'éloigne de / curieux de / aime encore en privé / fait seulement semblant pour s'intégrer. Assister, s'habiller ou pratiquer pour appartenir ne prouve pas encore un goût sincère. Quitter un groupe ou un goût laisse un résidu — anciens goûts, compétences, argot et loyautés restent disponibles et peuvent refaire surface sous stress ou devant l'ancien public." : "- Tastes move slowly and separately from behaviour: distinguish likes now / drifting from / curious about / still likes privately / only pretending to fit in. Attending, dressing or practising to belong does not prove genuine liking yet. Leaving a group or taste leaves residue — former tastes, skills, slang and loyalties remain available and can resurface under stress or with the old audience.");
      lines.push(frMode ? "- Des habitudes automatiques (court quand il est stressé, vérifie son apparence, cache ses achats, revient à l'ancienne habitude) peuvent être nommées dans Évolution quand elles sont centrales. Les engagements horaires récurrents (pratique hebdomadaire, réunions, rituels) appartiennent à Emploi du temps dans <Vie> lors d'une mise à jour de <Vie> — ne duplique pas les horaires ici. Douleurs/blessures vont dans Statut, fatigue/faim dans Besoins, vêtements dans <Tenue>, argent dans <Vie> ; Évolution/Attirance ne concernent que le sens et la psychologie." : "- Automatic habits (runs when stressed, checks appearance, hides purchases, reaches for the old habit) may be named in Becoming when central. Recurring timed commitments (weekly practice, meetings, rituals) belong in <Life> Schedule on a Life update — do not duplicate times here. Soreness/injury goes to Status, tiredness/hunger to Needs, garments to <Outfit>, money to <Life>; Becoming/Pull own meaning and psychology only.");
    } else if(section === "<Cast>") {
      lines.push(frMode ? "- Les entrées de <Personnages> restent une entrée courte par personne. N'ajoute une ligne Traits QUE lorsque la présentation ou l'histoire montre une disposition centrale (comportements, paroles ou choix répétés, ou une description explicite) : 1 ligne, mots courts séparés par des points-virgules, par ex. Traits : Courageux ; têtu. Traits est le cœur lent, comme celui du héros : préserve les traits existants sauf si des preuves répétées dans le temps ou un événement explicite qui brise l'identité les contredisent — un acte courageux isolé, une colère passagère, un geste gentil ou un moment de nervosité sont un moment, pas un trait, et ne doivent ni ajouter ni réécrire Traits. N'invente jamais de traits pour des absents, des inactifs ou des personnes simplement mentionnées, ne les déduis jamais d'un rôle, d'une faction, d'un nom, d'une apparence ou d'une attitude, et garde les Traits existants d'une personne lorsqu'elle devient inactive. Les traits ne sont ni la relation/l'envie, ni une humeur, ni l'attitude envers le changement du héros, ni le rôle dans le groupe — chacun vit dans sa propre clause." : "- Cast entries stay one short entry per person. Add a Traits line ONLY when the overview or the story shows a core disposition (repeated behaviour, words or choices, or an explicit description): 1 line, short semicolon-separated words, e.g. Traits: Brave; stubborn. Traits is the slow core, like the hero's: preserve existing traits unless repeated evidence over time or an explicit identity-shattering event contradicts them — one brave act, angry outburst, kind gesture or nervous moment is a moment, not a trait, and must not add or rewrite Traits. Never invent traits for absent, inactive or merely-mentioned people, never infer them from a role, faction, name, look or stance, and keep a person's existing Traits when they become inactive. Traits are not the relation/want, not a mood, not the stance toward the hero's change and not the group role — each lives in its own clause.");
      lines.push(frMode ? "- N'ajoute une clause de groupe QUE lorsque l'histoire la montre : nom du groupe et rôle (membre / leader / pont / portier / rejeté), et une attitude envers le changement du héros SEULEMENT quand elle est montrée (soutenante / moqueuse / ignorante / portier / menacée). N'invente jamais d'opinions pour des absents, et ne donne jamais aux PNJ de lignes Évolution/Attirance/Goûts — la transformation des PNJ n'est pas suivie ici ; seuls leurs traits centraux, leur lien aux groupes et leur attitude envers le héros comptent." : "- Add a group clause ONLY when the story shows it: group name and role (member / leader / bridge / gatekeeper / rejected), and a stance toward the hero's change ONLY when shown (supportive / mocking / unaware / gatekeeper / threatened). Never invent opinions for absent people, and never give NPCs Becoming/Pull/Tastes lines — NPC transformation is not tracked here; only their core traits, their link to groups and their stance toward the hero.");
    } else if(section === "<World>") {
      lines.push(frMode ? "- Une entrée de groupe définit le groupe lui-même, seulement quand il est nommé dans la présentation/l'histoire : ce qu'il admire et fait, ce qu'exige l'appartenance (rituel, compétence, tenue, langue, temps, loyauté, argent), et ce qu'il moque ou rejette. L'appartenance des individus vit dans leurs propres entrées (<Héros> Évolution pour le héros, <Personnages> pour les autres), jamais dupliquée ici. Garde les règles du monde simples sous le même libellé quand aucun groupe n'est en jeu." : "- A group entry defines the group itself, only when it is named in the overview/story: what it admires and does, what belonging demands (ritual, skill, dress, language, time, loyalty, money), and what it mocks or rejects. Individuals' membership lives in their own entries (<Hero> Becoming for the hero, <Cast> for others), never duplicated here. Keep plain world rules under the same label when no group is involved.");
    } else if(section === "<Life>") {
      lines.push(frMode ? "- Emploi du temps : une nouvelle pratique, réunion ou rituel n'entre dans Emploi du temps que lorsqu'il s'agit d'un motif récurrent établi (répété, prévu chaque semaine, ou engagement accepté), jamais au premier essai secret. Les séances établies manquées réapparaissent via Aujourd'hui/Tâches ; l'argent dépensé pour l'équipement/les leçons/les rituels appartient à Argent. La psychologie du début ou de l'abandon appartient à <Héros>, jamais ici." : "- Schedule: a new practice, meeting or ritual enters Schedule only once it is an established recurring pattern (repeated, planned weekly, or a commitment accepted), never on a first secret trial. Missed established sessions surface through Today/Duties; money spent on gear/lessons/rituals belongs in Money. The psychology of starting or quitting belongs in <Hero>, never here.");
    } else if(section === "<Outfit>") {
      lines.push(frMode ? "- Les vêtements qui signalent une nouvelle présentation appartiennent ici uniquement (portés maintenant/rangés, y compris les vêtements cachés). Pourquoi le héros les porte, les cache ou les évite — secret, honte, appartenance — appartient à Évolution/Attirance de <Héros>, jamais ici." : "- Garments that signal a new presentation belong here only (worn now/stored, including clothes hidden away). Why the hero wears, hides or avoids them — secret, shame, belonging — belongs in <Hero> Becoming/Pull, never here.");
    } else if(section === "<Plot>") {
      lines.push(frMode ? "- Les MOMENTS de changement d'identité appartiennent ici comme événements (premier essai public, être surpris, une confrontation, abandonner, revenir). L'état Évolution en cours vit dans <Héros> ; ne duplique pas ici l'étape, l'attirance ou les goûts." : "- Identity-changing MOMENTS belong here as events (first public attempt, being caught, a confrontation, quitting, returning). The ongoing Becoming state itself lives in <Hero>; do not duplicate the stage, pull or tastes here.");
    }
    return lines.join("\n");
  } catch(e) { logIgnoredError(e, "bibleBecomingInstruction"); return ""; }
}
