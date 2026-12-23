// Story Drive: the hidden 10-step thread.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function normalizeStoryDrive(data) {
  if(!data || typeof data !== "object") return null;
  let stepsRaw = Array.isArray(data.steps) ? data.steps : [];
  let steps = stepsRaw.slice(0, 10).map((s, i) => ({
    title: sanitizeFateText(s?.title, 140) || ("Step " + (i + 1)),
    trigger: sanitizeFateText(s?.trigger, 220),
    hint: sanitizeFateText(s?.hint, 220),
    doneWhen: sanitizeFateText(s?.doneWhen, 220),
    status: "pending",
    completedAt: Number(s?.completedAt || 0) || 0,
    evidence: sanitizeFateText(s?.evidence, 160),
    at: s?.at && typeof s.at === "object" ? {offset: Number(s.at.offset) || 0, anchor: (s.at.anchor ?? "").toString().slice(0, 200)} : null, // end of the story when the AI judged it done
  }));
  if(!steps.length) return null;
  while(steps.length < 10) steps.push({ title: "Step " + (steps.length + 1), trigger: "", hint: "", doneWhen: "", status: "pending", completedAt: 0, evidence: "" });
  let idx = parseInt(data.currentIndex);
  if(!Number.isFinite(idx)) idx = steps.findIndex(s => s.completedAt > 0);
  if(idx < 0) idx = 0;
  idx = Math.max(0, Math.min(steps.length, idx));
  steps.forEach((s, i) => { s.status = i < idx ? "done" : (i === idx ? "current" : "pending"); });
  return {
    enabled: data.enabled !== false,
    autoAdvance: data.autoAdvance !== false,
    goal: sanitizeFateText(data.goal, 300),
    shape: sanitizeFateText(data.shape, 40) || "auto",
    seed: (data.seed ?? "").toString().slice(0, 500),
    currentIndex: idx,
    steps,
    createdAt: Number(data.createdAt || 0) || Date.now(),
    updatedAt: Number(data.updatedAt || 0) || Date.now(),
  };
}

function getStoryDrive() {
  try { return window.currentStoryDrive || null; } catch(e) { logIgnoredError(e, "getStoryDrive"); return null; }
}

function storyDriveShapeGuidance(shape) {
  const shapes = {
    adventure: "an adventure/quest: journey, obstacles, discovery, earned triumph",
    mystery: "a mystery/investigation: clues, suspects, revelations, deductions that reframe earlier hints",
    romance: "a romance: encounters, misunderstandings, vulnerability, growing closeness (steps are relationship beats, not battles)",
    intrigue: "intrigue/politics: alliances, secrets traded, social traps, favour and betrayal",
    survival: "survival: scarce resources, shelter, weather, hard choices with lasting costs",
    horror: "horror/dread: omens, isolation, something subtly wrong growing — dread first, answers late",
    "slice-of-life": "slice-of-life: everyday milestones, small promises, seasons passing, relationships quietly changing",
  };
  return shapes[shape] || "infer ONE coherent shape from the genre, overview and bible (quest, mystery, romance, intrigue, survival, horror, slice-of-life…) and follow it throughout";
}

function buildStoryDrivePrompt() {
  let drive = getStoryDrive();
  if(!drive || drive.enabled === false) return "";
  let idx = drive.currentIndex;
  let step = drive.steps[idx] || null;
  let lines = [];
  let frMode = getUiLanguage() === "fr";
  lines.push(frMode ? "# FIL NARRATIF SECRET (caché au joueur — ne mentionne jamais les étapes, les fils, les drives ni cette section dans l'histoire) :" : "# SECRET STORY DRIVE (hidden from the player — never mention steps, threads, drives or this section in the story):");
  if(step) {
    lines.push(frMode ? `- Le voyage du héros se dirige actuellement vers cette étape proche : « ${step.title} ».${step.trigger ? ` Sa condition de déclenchement est : ${step.trigger}.` : ""}` : `- The hero's journey is currently heading toward this near step: "${step.title}".${step.trigger ? ` Its trigger/condition is: ${step.trigger}.` : ""}`);
    if(step.hint) lines.push(frMode ? `- Plante bientôt ce subtil indice perceptible par le joueur (une vue, un son, une conversation surprise, un objet, un rendez-vous, un changement de météo — selon ce qui convient) : ${step.hint} N'explique pas ce que cela signifie.` : `- Plant this subtle, player-perceivable hint naturally soon (a sight, sound, overheard line, object, appointment, change in weather — whatever fits): ${step.hint} Do not explain what it means.`);
    lines.push(frMode ? "- Guide l'histoire vers cette étape progressivement et de façon causale. Ne téléporte jamais le héros, ne force jamais le personnage du joueur à agir et n'invente pas de coïncidence qui le traîne jusque-là. Si le joueur choisit délibérément un autre chemin, respecte-le : plante l'indice, laisse les conséquences se dérouler et laisse le fil attendre." : "- Guide the story toward it gradually and causally. Never teleport the hero, force the player character to act, or invent a coincidence that drags them there. If the player deliberately goes another way, respect it: plant the hint, let consequences unfold, and let the thread wait.");
    if(idx < 2) lines.push(frMode ? "- Rythme : étapes initiales (1-2 sur 10) — établis et plante, ne précipite rien et ne résous rien de majeur." : "- Pacing: early steps (1-2 of 10) — establish and plant, do not rush or resolve anything big.");
    else if(idx < 7) lines.push(frMode ? "- Rythme : étapes intermédiaires — fais monter les enjeux, ajoute une complication, un coût ou un choix." : "- Pacing: middle steps — raise the stakes, add a complication, cost or choice.");
    else lines.push(frMode ? "- Rythme : étapes finales — resserre vers le climax ; les conséquences des étapes précédentes arrivent à échéance." : "- Pacing: late steps — tighten toward the climax; consequences of earlier steps come due.");
    if(idx >= 8 && drive.goal) lines.push(frMode ? `- La destination vers laquelle mène tout ce voyage : « ${drive.goal} ». Laisse-la apparaître clairement, mais ne la résous pas en un seul paragraphe sauf si l'action du joueur l'a méritée.` : `- The destination this whole journey is heading toward: "${drive.goal}". Let it come into clear view now, but do not resolve it in a single paragraph unless the player's action has earned it.`);
    else if(idx >= 5 && drive.goal) lines.push(frMode ? `- Direction générale vague (ne la révèle jamais) : le voyage se dirige vers « ${drive.goal} ». Garde cette destination distante et non résolue.` : `- Vague overall direction (never reveal it): the journey is heading toward "${drive.goal}". Keep that distant and unresolved.`);
    if(step.doneWhen) lines.push(frMode ? `- Cette étape est terminée quand, dans l'histoire même : ${step.doneWhen}` : `- This step is complete when, in the story itself: ${step.doneWhen}`);
  } else {
    lines.push(frMode ? `- Le héros a terminé tout le voyage${drive.goal ? ` vers « ${drive.goal} »` : ""}. Laisse l'histoire s'installer dans les retombées et les conséquences méritées ; n'invente pas une nouvelle quête.` : `- The hero has completed the whole journey${drive.goal ? ` toward "${drive.goal}"` : ""}. Let the story settle into aftermath and earned consequences; do not invent a new quest.`);
  }
  let doneTitles = drive.steps.slice(0, idx).map(s => s.title).filter(Boolean);
  if(doneTitles.length) lines.push(frMode ? `- Déjà accomplis (passé — tu peux y faire référence comme à une expérience vécue) : ${doneTitles.join("; ")}.` : `- Already completed (past — safe to reference as lived experience): ${doneTitles.join("; ")}.`);
  return lines.join("\n");
}

function buildStoryDriveInstruction(opts) {
  if(!opts) opts = {};
  let mode = opts.mode || "new";
  let drive = getStoryDrive();
  let idx = drive ? drive.currentIndex : 0;
  let count = mode === "new" ? 10 : Math.max(1, 10 - idx);
  let bible = "";
  try { bible = (getCombinedStoryBibleText() || ""); } catch(e) { logIgnoredError(e, "buildStoryDriveInstruction"); }
  bible = bible.replace(/[\[\]{}]/g, (m) => (m === "[" || m === "{") ? "(" : ")");
  let tail = "";
  try { tail = (storySoFarEl?.value || "").slice(-2500); } catch(e) { logIgnoredError(e, "buildStoryDriveInstruction"); }
  let clockLine = "";
  try { let c = getLifeTabContent(); let v = lifeLineValue(c, "Clock"); if(v) clockLine = v; } catch(e) { logIgnoredError(e, "buildStoryDriveInstruction"); }
  // v2.2.0 dedicated French Drive-generation prompt (JSON keys/format identical;
  // goal/shape/step VALUES in French).
  let frMode = getUiLanguage() === "fr";
  if(frMode) {
    let frOverview = "";
    try { frOverview = (storyOverviewEl?.value || "").trim().slice(0, 1200); } catch(e) { logIgnoredError(e, "buildStoryDriveInstruction"); }
    let frShape = (opts.shape || drive?.shape || "auto");
    const frShapes = {
      adventure: "une aventure/quête : voyage, obstacles, découverte, triomphe mérité",
      mystery: "un mystère/enquête : indices, suspects, révélations, déductions qui recadrent les indices précédents",
      romance: "une romance : rencontres, malentendus, vulnérabilité, proximité croissante (les étapes sont des moments de relation, pas des combats)",
      intrigue: "intrigue/politique : alliances, secrets échangés, pièges sociaux, faveur et trahisons",
      survival: "survie : ressources rares, abri, météo, choix difficiles aux coûts durables",
      horror: "horreur/effroi : présages, isolement, quelque chose de subtilement faux qui grandit — la peur d'abord, les réponses tard",
      "slice-of-life": "tranche de vie : jalons du quotidien, petites promesses, saisons qui passent, relations qui changent discrètement",
    };
    let frLines = [];
    frLines.push(`Tu conçois le fil narratif caché (« Story Drive ») d'un jeu de rôle textuel en monde ouvert : exactement ${count} étapes qui guideront discrètement l'histoire sur de nombreuses sessions. Le joueur ne doit JAMAIS voir les étapes comme un plan — chaque étape ne devient visible que par des événements de l'histoire.`);
    frLines.push(`FORME DE L'HISTOIRE : ${frShapes[frShape] || "déduis UNE forme cohérente du genre, de la présentation et de la bible (quête, mystère, romance, intrigue, survie, horreur, tranche de vie…) et suis-la tout du long"}.`);
    frLines.push(`PRÉSENTATION (ce que le joueur veut que soit cette aventure) : ${frOverview || "(incertain — invente quelque chose qui convient)"}`);
    if(bible.trim()) frLines.push(`BIBLE DE L'HISTOIRE (vérité du monde — héros, personnages, monde, intrigue jusqu'ici, vie/horloge) : """${bible.slice(0, 2500)}"""`);
    if(clockLine) frLines.push(`HORLOGE DU MONDE MAINTENANT : ${clockLine}. Un déclencheur d'étape peut légitimement être une date ou une heure proche par rapport à cette horloge.`);
    frLines.push(tail.trim() ? `HISTOIRE JUSQU'ICI (fin — le fil part d'ICI, pas d'une histoire neuve) : """${tail}"""` : `HISTOIRE JUSQU'ICI : (L'histoire n'a pas encore commencé — l'étape 1 doit être atteignable dans les scènes d'ouverture.)`);
    let frSeed = ((opts.seed ?? "").toString().trim() || drive?.seed || "");
    if(frSeed) { let seedSafeFr = frSeed.replace(/["\[\]{}]/g, "'"); frLines.push(`IDÉE PROPRE DU JOUEUR pour ce que ce voyage doit être : "${seedSafeFr}" — honore-la avant tes propres inventions.`); }
    if(mode !== "new" && drive) {
      frLines.push(`FIL EXISTANT : objectif "${drive.goal}", étapes déjà terminées : ${drive.steps.slice(0, idx).map(s => s.title).join("; ") || "(aucune pour le moment)"}.`);
      if(mode === "realign") frLines.push(`TÂCHE : RÉALIGNER. Les choix réels du joueur ont détourné l'histoire des étapes restantes d'origine${idx ? ` (les étapes 1-${idx} sont terminées et le restent)` : ""}. Réécris UNIQUEMENT les ${count} étapes restantes pour qu'elles correspondent à ce qui s'est réellement passé, en gardant l'esprit de la destination. Ne punis pas le joueur pour avoir divergé ; fais compter ses choix.`);
      else frLines.push(`TÂCHE : REDESSINER les ${count} étapes restantes à partir de l'étape ${idx + 1}, en gardant les étapes terminées et l'esprit de la destination.`);
    } else {
      frLines.push(`TÂCHE : Concevoir un voyage caché complet de ${count} étapes vers UNE destination claire (l'objectif).`);
    }
    frLines.push(`RÈGLES pour chaque étape :`);
    frLines.push(`- title : un court nom de code caché pour l'étape (ce qui va se passer, en quelques mots). C'est un spoiler — sois précis, le joueur ne le verra pas avant de choisir de le révéler. Écris-le en français.`);
    frLines.push(`- trigger : la condition concrète qui amène cette étape en jeu. Varie les types d'étapes et reste fidèle à la forme : une date ou une heure proche, un lieu à atteindre, une personne à rencontrer, un objet à trouver, une révélation, une décision forcée pour le héros, un danger qui arrive, un moment de relation… Écris-le en français.`);
    frLines.push(`- hint : UNE subtile piste dans le monde que le joueur peut percevoir quand l'étape devient actuelle (une vue, un son, une conversation surprise, un changement de météo, un rendez-vous mentionné). N'explique jamais ce qu'elle signifie. Écris-la en français.`);
    frLines.push(`- doneWhen : l'événement observable dans la prose qui signifie que cette étape est terminée (pour qu'un juge puisse le reconnaître plus tard). Écris-le en français.`);
    frLines.push(`- Fais monter les enjeux : les étapes précoces plantent et compliquent, celles du milieu tordent et coûtent, la dernière étape est le climax et la résolution de l'objectif. Aucune étape ne peut être un remplissage (« marcher quelque part et regarder autour »), et aucune ne peut exiger une magie, des objets ou des personnes que la bible dit inexistants.`);
    frLines.push(`- Garde chaque étape atteignable par les choix propres du joueur dans ce monde — ne téléporte jamais le héros jusqu'au déclencheur.`);
    frLines.push(`- Écris goal, shape et chaque valeur title/trigger/hint/doneWhen en français (le nom court de la forme, par exemple « aventure » ou « mystère »).`);
    frLines.push(`Sors UNIQUEMENT du JSON strict, sans clôtures markdown ni commentaire : {"goal":"<la destination, une phrase>","shape":"<nom court de la forme>","steps":[{"title":"","trigger":"","hint":"","doneWhen":""}]} avec exactement ${count} étapes. Les clés JSON restent en anglais exactement comme ci-dessus.`);
    return frLines.join("\n");
  }
  let lines = [];
  lines.push(`You design the hidden plot spine ("Story Drive") for an open-world text RPG: exactly ${count} steps that will quietly steer the story over many sessions. The player must NEVER see the steps as a plan — each step only becomes visible through story events.`);
  lines.push(`STORY SHAPE: ${storyDriveShapeGuidance(opts.shape || drive?.shape || "auto")}.`);
  let overview = "";
  try { overview = (storyOverviewEl?.value || "").trim().slice(0, 1200); } catch(e) { logIgnoredError(e, "buildStoryDriveInstruction"); }
  lines.push(`OVERVIEW (what the player wants this adventure to be): ${overview || "(unsure — invent something fitting)"}`);
  if(bible.trim()) lines.push(`STORY BIBLE (world truth — hero, cast, world, plot so far, life/clock): """${bible.slice(0, 2500)}"""`);
  if(clockLine) lines.push(`IN-WORLD CLOCK NOW: ${clockLine}. A step trigger may legitimately be a near date or hour relative to this clock.`);
  lines.push(tail.trim() ? `STORY SO FAR (tail — the drive starts from HERE, not from a fresh story): """${tail}"""` : `STORY SO FAR: (The story has not started yet — step 1 should be reachable in the opening scenes.)`);
  let seed = ((opts.seed ?? "").toString().trim() || drive?.seed || "");
  if(seed) { let seedSafe = seed.replace(/["\[\]{}]/g, "'"); lines.push(`PLAYER'S OWN IDEA for what this journey should be about: "${seedSafe}" — honour this above your own inventions.`); }
  if(mode !== "new" && drive) {
    lines.push(`EXISTING DRIVE: goal "${drive.goal}", already completed steps: ${drive.steps.slice(0, idx).map(s => s.title).join("; ") || "(none yet)"}.`);
    if(mode === "realign") lines.push(`TASK: RE-ALIGN. The player's actual choices have bent the story away from the original remaining steps${idx ? ` (steps 1-${idx} are done and stay done)` : ""}. Rewrite ONLY the remaining ${count} steps so they fit what has actually happened, keeping the spirit of the destination. Do not punish the player for diverging; make their choices matter.`);
    else lines.push(`TASK: REDESIGN the remaining ${count} steps from step ${idx + 1} onward, keeping the completed steps and the destination's spirit.`);
  } else {
    lines.push(`TASK: Design a complete hidden journey of ${count} steps toward ONE clear destination (the goal).`);
  }
  lines.push(`RULES for every step:`);
  lines.push(`- title: a short hidden codename for the step (what will happen, in a few words). This is a spoiler — be specific, the player will not see it until they choose to reveal it.`);
  lines.push(`- trigger: the concrete condition that brings this step into play. Vary the kinds across steps and stay true to the shape: a near date or hour, a place to reach, a person to meet, an object to find, a revelation, a decision forced on the hero, a danger arriving, a relationship moment…`);
  lines.push(`- hint: ONE subtle in-world breadcrumb the player can perceive when the step becomes current (a sight, sound, overheard line, weather shift, an appointment mentioned). Never explain what it means.`);
  lines.push(`- doneWhen: the observable event in prose that means this step is complete (so a judge can recognise it later).`);
  lines.push(`- Escalate: early steps plant and complicate, middle steps twist and cost, the final step is the climax and resolution of the goal. No step may be filler ("walk somewhere and look around"), and no step may require magic, items or people the bible says don't exist.`);
  lines.push(`- Keep every step reachable through the player's own choices inside this world — no teleporting the hero to the trigger.`);
  lines.push(`Output ONLY strict JSON, no markdown fences, no commentary: {"goal":"<the destination, one sentence>","shape":"<short shape name>","steps":[{"title":"","trigger":"","hint":"","doneWhen":""}]} with exactly ${count} steps.`);
  try { let driveLangLine = uiT("drive.langLine"); if(driveLangLine) lines.push(driveLangLine); } catch(e) { logIgnoredError(e, "buildStoryDriveInstruction"); }
  return lines.join("\n");
}

function parseStoryDriveJson(raw, count) {
  try {
    let text = (raw ?? "").toString().trim();
    if(!text) return null;
    let m = text.match(/\{[\s\S]*\}/);
    if(!m) return null;
    let o = JSON.parse(m[0]);
    if(!o || typeof o !== "object" || !Array.isArray(o.steps)) return null;
    let steps = o.steps.slice(0, count).map((s, i) => ({
      title: sanitizeFateText(s?.title, 140) || ("Step " + (i + 1)),
      trigger: sanitizeFateText(s?.trigger, 220),
      hint: sanitizeFateText(s?.hint, 220),
      doneWhen: sanitizeFateText(s?.doneWhen, 220),
      status: "pending", completedAt: 0, evidence: "",
    }));
    if(!steps.length) return null;
    while(steps.length < count) steps.push({ title: "Step " + (steps.length + 1), trigger: "", hint: "", doneWhen: "", status: "pending", completedAt: 0, evidence: "" });
    return { goal: sanitizeFateText(o.goal, 300), shape: sanitizeFateText(o.shape, 40) || "auto", steps };
  } catch(e) { logIgnoredError(e, "parseStoryDriveJson"); return null; }
}

async function generateStoryDrive(opts) {
  if(!opts) opts = {};
  if(window.storyDriveGenerating) return null;
  let mode = opts.mode || "new";
  let existing = getStoryDrive();
  let idx = existing ? existing.currentIndex : 0;
  if(mode !== "new" && existing && idx >= 10) { showStoryDriveNotice(uiT("drive.noticeAlreadyComplete")); return null; }
  let count = mode === "new" ? 10 : 10 - idx;
  window.storyDriveGenerating = true;
  try { renderStoryDriveModal(uiT("drive.statusDesigning")); } catch(e) { logIgnoredError(e, "generateStoryDrive"); }
  let instruction = "";
  try { instruction = buildStoryDriveInstruction({ mode, seed: opts.seed, shape: opts.shape }); } catch(e) { console.error(e); }
  let raw = "";
  try {
    let buf = "";
    let res = await ai({ instruction: instruction, onChunk: (d) => { if(d && !d.isFromStartWith && d.textChunk) buf += d.textChunk; } });
    raw = (buf || "").trim();
    if(!raw) { try { raw = ((res && (res.text ?? res.generatedText)) ?? String(res ?? "")).toString().trim(); } catch(e2) { logIgnoredError(e2, "generateStoryDrive"); } }
  } catch(e) { console.error("story drive generation failed:", e); }
  let parsed = parseStoryDriveJson(raw, count);
  window.storyDriveGenerating = false;
  if(!parsed) {
    try { renderStoryDriveModal(uiT("drive.statusUnreadable")); } catch(e) { logIgnoredError(e, "generateStoryDrive"); }
    return null;
  }
  let now = Date.now();
  let drive;
  if(mode === "new" || !existing) {
    drive = { enabled: true, autoAdvance: opts.autoAdvance !== false, goal: parsed.goal, shape: parsed.shape, seed: (opts.seed || "").toString().slice(0, 500), currentIndex: 0, steps: parsed.steps, createdAt: now, updatedAt: now };
  } else {
    drive = { ...existing, goal: parsed.goal || existing.goal, shape: parsed.shape || existing.shape, steps: [...existing.steps.slice(0, idx), ...parsed.steps], currentIndex: idx, updatedAt: now };
    if(opts.autoAdvance !== undefined) drive.autoAdvance = !!opts.autoAdvance;
  }
  drive = normalizeStoryDrive(drive);
  window.currentStoryDrive = drive;
  if(mode === "new") window.storyDriveRevealed = false;
  try { requestSaveCurrentStory({ immediate: true }); } catch(e) { logIgnoredError(e, "generateStoryDrive"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "generateStoryDrive"); }
  try { renderStoryDriveModal(mode === "new" ? uiT("drive.statusSealed") : uiT("drive.statusRedesigned")); } catch(e) { logIgnoredError(e, "generateStoryDrive"); }
  showStoryDriveNotice(uiT("drive.noticeSealed"));
  return drive;
}

function parseStoryDriveJudgeJson(raw) {
  try {
    let text = (raw ?? "").toString().trim();
    let m = text.match(/\{[\s\S]*\}/);
    if(!m) return null;
    let o = JSON.parse(m[0]);
    return { done: o.done === true || o.done === "true", evidence: sanitizeFateText(o.evidence, 160) };
  } catch(e) { logIgnoredError(e, "parseStoryDriveJudgeJson"); return null; }
}

function storyDriveJudgeKey() {
  let drive = getStoryDrive();
  if(!drive) return "";
  let tail = "";
  try { tail = (storySoFarEl?.value || "").slice(-300); } catch(e) { logIgnoredError(e, "storyDriveJudgeKey"); }
  return (window.currentStoryId ?? "") + "|" + drive.currentIndex + "|" + tail;
}

async function checkStoryDriveCompletion(opts) {
  if(!opts) opts = {};
  let drive = getStoryDrive();
  if(!drive || drive.enabled === false) return false;
  if(drive.autoAdvance === false && !opts.force) return false;
  if(drive.currentIndex >= 10) return false;
  if(window.storyDriveJudging) return false;
  let key = storyDriveJudgeKey();
  if(!opts.force && window.lastStoryDriveJudgedKey === key) return false;
  let step = drive.steps[drive.currentIndex];
  if(!step) return false;
  window.storyDriveJudging = true;
  let parsed = null, tail = "", at = null;
  try {
    try { tail = storySoFarEl.value.slice(-2500); at = {offset: storySoFarEl.value.length, anchor: storySoFarEl.value.slice(-120)}; } catch(e) { logIgnoredError(e, "checkStoryDriveCompletion"); }
    let lines = [];
    // v2.2.0 dedicated French judge prompt (JSON keys identical; evidence in French).
    let _frJudge = false;
    try { _frJudge = getUiLanguage() === "fr"; } catch(e) { logIgnoredError(e, "checkStoryDriveCompletion"); }
    if(_frJudge) {
      lines.push(`Tu juges si UNE étape cachée de l'histoire s'est clairement produite dans le texte récent de l'histoire.`);
      lines.push(`ÉTAPE (cachée) : "${step.title}"`);
      if(step.trigger) lines.push(`Déclencheur : ${step.trigger}`);
      if(step.doneWhen) lines.push(`Cette étape compte comme terminée UNIQUEMENT quand ceci se produit dans la prose : ${step.doneWhen}`);
      lines.push(`HISTOIRE RÉCENTE : """${tail || "(vide)"}"""`);
      lines.push(`RÈGLES : done=true UNIQUEMENT si l'événement de fin ci-dessus s'est clairement produit. Un indice, une tentative, un progrès partiel, un voyage vers elle, ou le simple fait que le joueur l'aie voulu n'est PAS une fin. En cas de doute, done=false.`);
      lines.push(`Sors UNIQUEMENT du JSON strict : {"done":true,"evidence":"<moins de 12 mots nommant ce qui s'est passé, en français>"} ou {"done":false,"evidence":""}. La clé JSON evidence reste en anglais ; sa valeur est en français.`);
    } else {
      lines.push(`You judge whether ONE hidden story step has clearly happened in the recent story text.`);
      lines.push(`STEP (hidden): "${step.title}"`);
      if(step.trigger) lines.push(`Trigger: ${step.trigger}`);
      if(step.doneWhen) lines.push(`This step counts as complete ONLY when this happens in the prose: ${step.doneWhen}`);
      lines.push(`RECENT STORY: """${tail || "(empty)"}"""`);
      lines.push(`RULES: done=true ONLY if the completion event above clearly occurred. A hint, an attempt, partial progress, travel toward it, or the player merely intending it is NOT completion. When in doubt, done=false.`);
      lines.push(`Output ONLY strict JSON: {"done":true,"evidence":"<under 12 words naming what happened>"} or {"done":false,"evidence":""}.`);
      try { let judgeLangLine2 = uiT("drive.judgeLangLine"); if(judgeLangLine2) lines.push(judgeLangLine2); } catch(e) { logIgnoredError(e, "checkStoryDriveCompletion"); }
    }
    let buf = "";
    let res = await ai({ instruction: lines.join("\n"), onChunk: (d) => { if(d && !d.isFromStartWith && d.textChunk) buf += d.textChunk; } });
    let raw = (buf || "").trim();
    if(!raw) { try { raw = ((res && (res.text ?? res.generatedText)) ?? String(res ?? "")).toString().trim(); } catch(e2) { logIgnoredError(e2, "checkStoryDriveCompletion"); } }
    parsed = parseStoryDriveJudgeJson(raw);
  } catch(e) { console.error("story drive judge failed:", e); }
  window.storyDriveJudging = false;
  if(!storySoFarEl.value.includes(tail)) return false; // regenerated or deleted meanwhile
  window.lastStoryDriveJudgedKey = key;
  if(parsed && parsed.done) {
    advanceStoryDrive({ at, evidence: parsed.evidence || (getUiLanguage() === "fr" ? "Terminé dans l'histoire." : "Completed in the story.") });
    return true;
  }
  return false;
}

function advanceStoryDrive(opts) {
  if(!opts) opts = {};
  let drive = getStoryDrive();
  if(!drive || drive.currentIndex >= 10) return null;
  let idx = drive.currentIndex;
  drive.steps[idx].status = "done";
  drive.steps[idx].completedAt = Date.now();
  drive.steps[idx].evidence = sanitizeFateText(opts.evidence, 160);
  drive.steps[idx].at = opts.at || null;
  drive.currentIndex = idx + 1;
  if(drive.currentIndex < 10) drive.steps[drive.currentIndex].status = "current";
  drive.updatedAt = Date.now();
  drive = normalizeStoryDrive(drive);
  window.currentStoryDrive = drive;
  window.lastStoryDriveJudgedKey = "";
  try { requestSaveCurrentStory({ immediate: true }); } catch(e) { logIgnoredError(e, "advanceStoryDrive"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "advanceStoryDrive"); }
  try { renderStoryDriveModal(); } catch(e) { logIgnoredError(e, "advanceStoryDrive"); }
  if(drive.currentIndex >= 10) showStoryDriveNotice(uiT("drive.noticeThreadComplete", {n: idx + 1}));
  else showStoryDriveNotice(uiT("drive.noticeThreadAdvances", {n: idx + 1}));
  return drive;
}

// The end of the story is about to be removed: the step it had completed is to be done again.
function undoStoryDriveBeyond(storyText, keptLength) {
  let drive = getStoryDrive();
  while(drive?.currentIndex > 0) {
    let at = drive.steps[drive.currentIndex - 1].at;
    if(!at || resolveBibleCursor(at, storyText) <= keptLength) return;
    drive = stepBackStoryDrive();
  }
}

function stepBackStoryDrive() {
  let drive = getStoryDrive();
  if(!drive || drive.currentIndex <= 0) return null;
  drive.currentIndex = drive.currentIndex - 1;
  let s = drive.steps[drive.currentIndex];
  s.completedAt = 0;
  s.evidence = "";
  s.at = null;
  drive.updatedAt = Date.now();
  drive = normalizeStoryDrive(drive);
  window.currentStoryDrive = drive;
  window.lastStoryDriveJudgedKey = "";
  try { requestSaveCurrentStory({ immediate: true }); } catch(e) { logIgnoredError(e, "stepBackStoryDrive"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "stepBackStoryDrive"); }
  try { renderStoryDriveModal(uiT("drive.statusSteppedBack", {n: drive.currentIndex + 1})); } catch(e) { logIgnoredError(e, "stepBackStoryDrive"); }
  return drive;
}

function showStoryDriveNotice(text) {
  try {
    if(typeof storyDriveNoticeEl === "undefined" || !storyDriveNoticeEl) return;
    storyDriveNoticeEl.textContent = text;
    storyDriveNoticeEl.hidden = false;
    clearTimeout(window.storyDriveNoticeTimeout);
    window.storyDriveNoticeTimeout = setTimeout(() => { try { storyDriveNoticeEl.hidden = true; } catch(e) { logIgnoredError(e, "showStoryDriveNotice"); } }, 6000);
  } catch(e) { console.error(e); }
}

function updateStoryDriveUI() {
  try {
    let drive = getStoryDrive();
    let badge = null, dot = null, btn = null, hud = null, hudText = null;
    try { badge = document.getElementById("storyDriveQuickBadgeEl"); } catch(e) { logIgnoredError(e, "updateStoryDriveUI"); }
    try { dot = document.getElementById("storyDriveQuickDotEl"); } catch(e) { logIgnoredError(e, "updateStoryDriveUI"); }
    try { btn = document.getElementById("storyDriveQuickBtn"); } catch(e) { logIgnoredError(e, "updateStoryDriveUI"); }
    try { hud = document.getElementById("storyDriveHudEl"); hudText = document.getElementById("storyDriveHudTextEl"); } catch(e) { logIgnoredError(e, "updateStoryDriveUI"); }
    if(btn) btn.classList.toggle("hasContent", !!drive);
    if(badge) badge.textContent = drive ? (drive.currentIndex >= 10 ? "✓" : (drive.currentIndex + 1) + "/10") : "";
    if(dot) dot.hidden = !drive;
    if(hud) {
      if(!drive) hud.hidden = true;
      else if(drive.currentIndex >= 10) { if(hudText) hudText.textContent = uiT("drive.hudComplete", {goal: drive.goal ? " — " + drive.goal : ""}); hud.hidden = false; }
      else {
        let step = drive.steps[drive.currentIndex];
        let hint = step?.hint || uiT("drive.defaultHint");
        if(hudText) hudText.textContent = uiT(drive.enabled === false ? "drive.hudPausedStep" : "drive.hudStep", {n: drive.currentIndex + 1, hint: hint});
        hud.hidden = false;
      }
    }
  } catch(e) { console.error(e); }
}

function openStoryDriveModal() {
  try { renderStoryDriveModal(); } catch(e) { console.error(e); }
  try { if(typeof storyDriveModalEl !== "undefined" && storyDriveModalEl) storyDriveModalEl.hidden = false; } catch(e) { logIgnoredError(e, "openStoryDriveModal"); }
}

function closeStoryDriveModal() {
  try { if(typeof storyDriveModalEl !== "undefined" && storyDriveModalEl) storyDriveModalEl.hidden = true; } catch(e) { logIgnoredError(e, "closeStoryDriveModal"); }
  window.storyDriveRevealed = false;
}

function toggleStoryDriveReveal() {
  window.storyDriveRevealed = !window.storyDriveRevealed;
  try { renderStoryDriveModal(window.storyDriveRevealed ? uiT("drive.statusRevealed") : uiT("drive.statusSealedAgain")); } catch(e) { logIgnoredError(e, "toggleStoryDriveReveal"); }
}

function setStoryDrivePref(key, val) {
  let drive = getStoryDrive();
  if(!drive) return;
  drive[key] = !!val;
  drive.updatedAt = Date.now();
  drive = normalizeStoryDrive(drive);
  window.currentStoryDrive = drive;
  try { requestSaveCurrentStory({ debounceMs: 400 }); } catch(e) { logIgnoredError(e, "setStoryDrivePref"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "setStoryDrivePref"); }
  try { renderStoryDriveModal(); } catch(e) { logIgnoredError(e, "setStoryDrivePref"); }
}

async function clearStoryDrive() {
  let ok = false;
  try { ok = await confirmAsync(uiT("drive.confirmClear"), {}); } catch(e) { logIgnoredError(e, "clearStoryDrive"); ok = false; }
  if(!ok) return;
  window.currentStoryDrive = null;
  window.storyDriveRevealed = false;
  window.lastStoryDriveJudgedKey = "";
  try { requestSaveCurrentStory({ immediate: true }); } catch(e) { logIgnoredError(e, "clearStoryDrive"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "clearStoryDrive"); }
  try { renderStoryDriveModal(uiT("drive.statusRemoved")); } catch(e) { logIgnoredError(e, "clearStoryDrive"); }
}

function saveStoryDriveEdits() {
  let drive = getStoryDrive();
  if(!drive) return;
  try {
    if(typeof storyDriveGoalInputEl !== "undefined" && storyDriveGoalInputEl) drive.goal = sanitizeFateText(storyDriveGoalInputEl.value, 300);
    drive.steps.forEach((s, i) => {
      let t = document.getElementById("storyDriveStep" + i + "Title");
      let tr = document.getElementById("storyDriveStep" + i + "Trigger");
      let h = document.getElementById("storyDriveStep" + i + "Hint");
      let d = document.getElementById("storyDriveStep" + i + "Done");
      if(t) s.title = sanitizeFateText(t.value, 140) || s.title;
      if(tr) s.trigger = sanitizeFateText(tr.value, 220);
      if(h) s.hint = sanitizeFateText(h.value, 220);
      if(d) s.doneWhen = sanitizeFateText(d.value, 220);
    });
  } catch(e) { console.error(e); }
  drive.updatedAt = Date.now();
  drive = normalizeStoryDrive(drive);
  window.currentStoryDrive = drive;
  try { requestSaveCurrentStory({ immediate: true }); } catch(e) { logIgnoredError(e, "saveStoryDriveEdits"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "saveStoryDriveEdits"); }
  try { renderStoryDriveModal(uiT("drive.statusSaved")); } catch(e) { logIgnoredError(e, "saveStoryDriveEdits"); }
}

function generateStoryDriveFromModal(mode) {
  let seedEl = null, shapeEl = null, autoEl = null;
  try { seedEl = document.getElementById("storyDriveSeedEl"); shapeEl = document.getElementById("storyDriveShapeEl"); autoEl = document.getElementById("storyDriveAutoAdvanceEl"); } catch(e) { logIgnoredError(e, "generateStoryDriveFromModal"); }
  generateStoryDrive({ mode: mode || "new", seed: seedEl?.value || "", shape: shapeEl?.value || getStoryDrive()?.shape || "auto", autoAdvance: autoEl ? autoEl.checked : true });
}

async function checkStoryDriveFromModal() {
  try { renderStoryDriveModal(uiT("drive.statusJudging")); } catch(e) { logIgnoredError(e, "checkStoryDriveFromModal"); }
  let done = false;
  try { done = await checkStoryDriveCompletion({ force: true }); } catch(e) { console.error(e); }
  if(done) return;
  try { renderStoryDriveModal(uiT("drive.statusNotYet")); } catch(e) { logIgnoredError(e, "checkStoryDriveFromModal"); }
}

function renderStoryDriveModal(statusText) {
  try {
    if(typeof storyDriveBodyEl === "undefined" || !storyDriveBodyEl) return;
    let drive = getStoryDrive();
    let revealed = !!window.storyDriveRevealed;
    let generating = !!window.storyDriveGenerating;
    let parts = [];
    let dis = generating ? " disabled" : "";
    if(!drive) {
      parts.push(`<div class="modalSection" style="text-align:left;line-height:1.5;font-size:88%;">`);
      parts.push(`<p style="margin-top:0;">${uiT("drive.modalIntro")}</p>`);
      parts.push(`<label style="display:block;margin-bottom:0.3rem;">${uiT("drive.yourIdea")}</label>`);
      parts.push(`<textarea id="storyDriveSeedEl" rows="2" oninput="window.storyDriveSeedDraft=this.value" style="width:100%;box-sizing:border-box;" placeholder="${uiT("drive.seedPh")}">${escapeHtml(window.storyDriveSeedDraft || "")}</textarea>`);
      parts.push(`<div style="display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap;margin-top:0.45rem;">`);
      parts.push(`<select id="storyDriveShapeEl" style="flex:1;min-width:9rem;"><option value="auto">${uiT("drive.shapeAuto")}</option><option value="adventure">${uiT("drive.shapeAdventure")}</option><option value="mystery">${uiT("drive.shapeMystery")}</option><option value="romance">${uiT("drive.shapeRomance")}</option><option value="intrigue">${uiT("drive.shapeIntrigue")}</option><option value="survival">${uiT("drive.shapeSurvival")}</option><option value="horror">${uiT("drive.shapeHorror")}</option><option value="slice-of-life">${uiT("drive.shapeSlice")}</option></select>`);
      parts.push(`<label style="white-space:nowrap;"><input id="storyDriveAutoAdvanceEl" type="checkbox" checked> ${uiT("drive.autoAdvance")}</label>`);
      parts.push(`</div>`);
      parts.push(`<div style="margin-top:0.6rem;display:flex;gap:0.5rem;flex-wrap:wrap;"><button onclick="generateStoryDriveFromModal('new')"${dis}>${generating ? uiT("drive.designingBtn") : uiT("drive.sealBtn")}</button></div>`);
      parts.push(`<div style="font-size:78%;opacity:0.7;margin-top:0.45rem;">${uiT("drive.modalNote")}</div>`);
      parts.push(`</div>`);
    } else {
      let idx = drive.currentIndex;
      let complete = idx >= 10;
      let dots = drive.steps.map((s, i) => i < idx ? "●" : (i === idx ? "◉" : "○")).join(" ");
      parts.push(`<div class="modalSection" style="text-align:left;font-size:88%;">`);
      parts.push(`<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem;"><span style="letter-spacing:0.15em;color:var(--accent);">${dots}</span><span style="opacity:0.8;">${complete ? uiT("drive.completeLabel") : uiT("drive.stepOf", {n: idx + 1})} · ${uiT("drive.shapeLabel", {shape: escapeHtml(drive.shape || "auto")})}</span></div>`);
      if(revealed) parts.push(`<label style="display:block;margin-top:0.5rem;">${uiT("drive.goalSpoilerLabel")}<input id="storyDriveGoalInputEl" type="text" style="width:100%;box-sizing:border-box;margin-top:0.2rem;" value="${escapeHtml(drive.goal || "")}"></label>`);
      else parts.push(`<div style="margin-top:0.5rem;">${uiT("drive.goalLabel")} <span class="storyDriveBlurred" style="user-select:none;">${escapeHtml(drive.goal || "…")}</span></div>`);
      parts.push(`<div style="display:flex;gap:0.9rem;flex-wrap:wrap;margin-top:0.45rem;">`);
      parts.push(`<label><input type="checkbox" ${drive.enabled !== false ? "checked" : ""} onchange="setStoryDrivePref('enabled', this.checked)"> ${uiT("drive.enabledLabel")}</label>`);
      parts.push(`<label><input type="checkbox" ${drive.autoAdvance !== false ? "checked" : ""} onchange="setStoryDrivePref('autoAdvance', this.checked)"> ${uiT("drive.autoAdvanceLabel")}</label>`);
      parts.push(`</div>`);
      if(!complete) {
        let cur = drive.steps[idx];
        parts.push(`<div style="border:1px dashed var(--border);border-radius:6px;padding:0.45rem 0.6rem;margin-top:0.55rem;">${uiT("drive.currentHint")}<div style="margin-top:0.15rem;">${escapeHtml(cur?.hint || uiT("drive.defaultHintEllipsis"))}</div></div>`);
      }
      parts.push(`<div style="margin-top:0.55rem;">`);
      drive.steps.forEach((s, i) => {
        let isDone = i < idx;
        let isCur = i === idx;
        let iconMark = isDone ? "✓" : (isCur ? "▶" : "🔒");
        let rowStyle = isDone ? "opacity:0.75;" : (isCur ? "border-color:var(--accent);" : "opacity:0.85;");
        parts.push(`<div class="storyDriveStepRow" style="${rowStyle}">`);
        if(revealed) {
          parts.push(`<div style="font-weight:bold;margin-bottom:0.25rem;">${iconMark} ${uiT("drive.stepLabel", {n: i + 1})}</div>`);
          parts.push(`<label style="display:block;font-size:80%;opacity:0.85;">${uiT("drive.fieldTitle")}<input id="storyDriveStep${i}Title" type="text" style="width:100%;box-sizing:border-box;" value="${escapeHtml(s.title || "")}"></label>`);
          parts.push(`<label style="display:block;font-size:80%;opacity:0.85;margin-top:0.2rem;">${uiT("drive.fieldTrigger")}<input id="storyDriveStep${i}Trigger" type="text" style="width:100%;box-sizing:border-box;" value="${escapeHtml(s.trigger || "")}"></label>`);
          parts.push(`<label style="display:block;font-size:80%;opacity:0.85;margin-top:0.2rem;">${uiT("drive.fieldHint")}<input id="storyDriveStep${i}Hint" type="text" style="width:100%;box-sizing:border-box;" value="${escapeHtml(s.hint || "")}"></label>`);
          parts.push(`<label style="display:block;font-size:80%;opacity:0.85;margin-top:0.2rem;">${uiT("drive.fieldDone")}<input id="storyDriveStep${i}Done" type="text" style="width:100%;box-sizing:border-box;" value="${escapeHtml(s.doneWhen || "")}"></label>`);
          if(s.evidence) parts.push(`<div style="font-size:75%;opacity:0.7;margin-top:0.2rem;">${uiT("drive.completedPrefix", {evidence: escapeHtml(s.evidence)})}</div>`);
        } else if(isDone) {
          parts.push(`<div><span>${iconMark}</span> <span style="text-decoration:line-through;">${escapeHtml(s.title)}</span></div>`);
          if(s.hint) parts.push(`<div style="font-size:80%;opacity:0.8;">${escapeHtml(s.hint)}</div>`);
        } else if(isCur) {
          parts.push(`<div><span>${iconMark}</span> <span class="storyDriveBlurred" style="user-select:none;">${escapeHtml(s.title)}</span> <span style="font-size:75%;opacity:0.7;">${uiT("drive.currentSealed")}</span></div>`);
          if(s.hint) parts.push(`<div style="font-size:80%;">${uiT("drive.hintPrefix", {hint: escapeHtml(s.hint)})}</div>`);
        } else {
          parts.push(`<div><span>${iconMark}</span> <span class="storyDriveBlurred" style="user-select:none;">${escapeHtml(s.title)}</span></div>`);
        }
        parts.push(`</div>`);
      });
      parts.push(`</div>`);
      parts.push(`<label style="display:block;margin-top:0.5rem;font-size:85%;">${uiT("drive.remainingIdea")}<textarea id="storyDriveSeedEl" rows="2" style="width:100%;box-sizing:border-box;margin-top:0.2rem;" placeholder="${uiT("drive.seedPh2")}"></textarea></label>`);
      parts.push(`<div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.6rem;">`);
      parts.push(`<button onclick="toggleStoryDriveReveal()">${revealed ? uiT("drive.sealNowBtn") : uiT("drive.revealBtn")}</button>`);
      if(revealed) parts.push(`<button onclick="saveStoryDriveEdits()"${dis}>${uiT("drive.saveEditsBtn")}</button>`);
      if(!complete) parts.push(`<button onclick="advanceStoryDrive()"${dis} title="${uiT("drive.advanceTitle")}">${uiT("drive.advanceBtn")}</button>`);
      if(idx > 0) parts.push(`<button onclick="stepBackStoryDrive()"${dis} title="${uiT("drive.stepBackTitle")}">${uiT("drive.stepBackBtn")}</button>`);
      if(!complete) parts.push(`<button onclick="checkStoryDriveFromModal()"${dis} title="${uiT("drive.checkTitle")}">${uiT("drive.checkBtn")}</button>`);
      if(!complete) parts.push(`<button onclick="generateStoryDriveFromModal('remaining')"${dis}>${uiT("drive.regenRemainingBtn")}</button>`);
      if(!complete) parts.push(`<button onclick="generateStoryDriveFromModal('realign')"${dis} title="${uiT("drive.realignTitle")}">${uiT("drive.realignBtn")}</button>`);
      parts.push(`<button class="btn-danger" onclick="clearStoryDrive()"${dis}>${uiT("drive.clearBtn")}</button>`);
      parts.push(`</div>`);
      parts.push(`<div style="font-size:78%;opacity:0.7;margin-top:0.45rem;">${uiT("drive.reSealNote")}</div>`);
      parts.push(`</div>`);
    }
    parts.push(`<div id="storyDriveStatusEl" style="min-height:1.1rem;font-size:82%;margin-top:0.5rem;text-align:left;">${escapeHtml(statusText || (generating ? uiT("drive.statusDesigning") : ""))}</div>`);
    storyDriveBodyEl.innerHTML = parts.join("\n");
  } catch(e) { console.error(e); }
}
