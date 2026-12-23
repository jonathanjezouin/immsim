// Fate d20: judging an action, rolling, difficulty.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

// Transparent fate rolls (auto): AI judges risk from story + bible, then a physical d20 decides.
// Regen always re-judges + re-rolls. No "always roll" mode: trivial / non-action turns skip the dice.
function isFateEnabled() {
  return true; // Fate rolls are always on (toggle removed in v1.9.0).
}

// reason: a key of i18n.js, so that the words follow the language.
function clearFateStatus(reason) {
  window.lastFate = { enabled: isFateEnabled(), needsRoll: false, autoOutcome: "none", dc: 12, modifier: 0, roll: null, total: null, outcome: "no-roll", reasons: [], reason: (reason || ""), action: "" };
  try { updateFateUI(); } catch(e) { console.error(e); }
  return window.lastFate;
}

function sanitizeFateText(s, maxLen) {
  let t = (s ?? "").toString();
  t = t.replace(/[\[\]\{\}]/g, (m) => (m === "[" || m === "{") ? "(" : ")");
  t = t.replace(/\s+/g, " ").trim();
  if(maxLen && t.length > maxLen) t = t.slice(0, maxLen).trim();
  return t;
}

function formatFateModifier(m) {
  m = Number(m) || 0;
  return (m >= 0 ? "+" + m : String(m));
}

function resolveFateOutcome(roll, modifier, dc) {
  roll = Number(roll);
  modifier = Number(modifier) || 0;
  dc = Number(dc) || 12;
  if(roll === 20) return { key: "crit-success", label: "Critical Success", total: roll + modifier };
  if(roll === 1) return { key: "crit-fail", label: "Critical Fail", total: roll + modifier };
  let total = roll + modifier;
  if(total >= dc) return { key: "success", label: "Success", total };
  if(total >= dc - 3) return { key: "partial", label: "Partial Success (at a cost)", total };
  return { key: "fail", label: "Fail", total };
}

function rollFateDice() {
  let r = null;
  try { r = roll("1d20"); } catch(e) { logIgnoredError(e, "rollFateDice"); r = 1 + Math.floor(Math.random() * 20); }
  r = Number(r);
  if(!Number.isFinite(r) || r < 1 || r > 20) r = 1 + Math.floor(Math.random() * 20);
  try { localStorage.dieRoll = String(r); } catch(e) { logIgnoredError(e, "rollFateDice"); }
  let fate = null;
  try { fate = window.lastFate; } catch(e) { logIgnoredError(e, "rollFateDice"); }
  if(fate && fate.needsRoll) {
    let resolved = resolveFateOutcome(r, fate.modifier, fate.dc);
    fate.roll = r;
    fate.total = resolved.total;
    fate.outcome = resolved.key;
    fate.outcomeLabel = resolved.label;
    window.lastFate = fate;
    settleSimTalk(fate);
  }
  try { updateFateUI(r); } catch(e) { console.error(e); }
  if(codeDebug) { console.log("fate dice: natural=" + r + (fate && fate.needsRoll ? (" mod=" + fate.modifier + " total=" + fate.total + " vs DC" + fate.dc + " => " + fate.outcome) : " (manual, no active fate)")); }
  return r;
}

function updateFateUIEvaluating(actionText) {
  try {
    if(typeof diceRollBtn !== "undefined" && diceRollBtn) diceRollBtn.disabled = true;
    if(typeof fateStatusEl !== "undefined" && fateStatusEl) {
      if(!isFateEnabled()) { fateStatusEl.hidden = true; return; }
      let short = sanitizeFateText(actionText, 90);
      fateStatusEl.textContent = short ? uiT("fate.judgingFor", {action: short}) : uiT("fate.judging");
      fateStatusEl.hidden = false;
    }
    if(typeof generateBtn !== "undefined" && generateBtn && window.currentlyGenerating) {
      try { generateBtn.innerHTML = `${icon("spinner spin-pulse")} ${uiT("gen.judgingFate")}`; } catch(e) { logIgnoredError(e, "updateFateUIEvaluating"); }
    }
  } catch(e) { console.error(e); }
}

function formatFateStatusLine(fate) {
  if(!fate) return "";
  if(fate.needsRoll) {
    let action = sanitizeFateText(fate.action, 90);
    let reasons = (fate.reasons || []).map(r => sanitizeFateText(r, 80)).filter(Boolean).slice(0, 3);
    let reasonPart = reasons.length ? uiT("fate.reasonSep", {reasons: reasons.join("; ")}) : "";
    if(fate.roll === null || fate.roll === undefined) return uiT("fate.needRollRolling", {action: action, dc: fate.dc, mod: formatFateModifier(fate.modifier), reasons: reasonPart});
    let outcomeLabelKeys = {"crit-success": "fate.outcomeCritSuccess", "crit-fail": "fate.outcomeCritFail", "success": "fate.outcomeSuccess", "partial": "fate.outcomePartial", "fail": "fate.outcomeFail", "pending": "fate.outcomePending", "auto-fail": "fate.outcomeAutoFail", "auto-success": "fate.outcomeAutoSuccess", "no-roll": "fate.outcomeNoRoll"};
    let label = outcomeLabelKeys[fate.outcome] ? uiT(outcomeLabelKeys[fate.outcome]) : (fate.outcomeLabel || fate.outcome || "");
    return uiT("fate.needRollRolled", {action: action, dc: fate.dc, mod: formatFateModifier(fate.modifier), reasons: reasonPart, roll: fate.roll, total: fate.total, label: label});
  }
  let reason = sanitizeFateText(/^fate\.why/.test(fate.reason) ? uiT(fate.reason) : fate.reason || (fate.reasons || []).join("; "), 140);
  if(fate.outcome === "auto-fail") return uiT("fate.autoFail", {reason: reason ? `: ${reason}` : ""});
  if(fate.outcome === "auto-success") return uiT("fate.autoSuccess", {reason: reason ? `: ${reason}` : ""});
  return uiT("fate.noRollReason", {reason: reason ? ` — ${reason}` : ""});
}

function updateFateUI(manualRoll) {
  try {
    if(typeof diceRollBtn !== "undefined" && diceRollBtn) {
      let fate = null;
      try { fate = window.lastFate; } catch(e) { logIgnoredError(e, "updateFateUI"); }
      if(fate && fate.needsRoll && Number.isFinite(+fate.roll)) {
        try { diceRollBtn.innerHTML = `${icon("dice-d20")} ` + fate.roll; } catch(e) { logIgnoredError(e, "updateFateUI"); diceRollBtn.textContent = "🎲 " + fate.roll; }
      } else if(manualRoll !== undefined && manualRoll !== null && !Number.isNaN(+manualRoll)) {
        try { diceRollBtn.innerHTML = `${icon("dice-d20")} ` + manualRoll; } catch(e) { logIgnoredError(e, "updateFateUI"); diceRollBtn.textContent = "🎲 " + manualRoll; }
      } else if(!isFateEnabled()) {
        try { diceRollBtn.innerHTML = `${icon("dice-d20")}`; } catch(e) { logIgnoredError(e, "updateFateUI"); }
      } else {
        let saved = "";
        try { saved = localStorage.dieRoll || ""; } catch(e) { logIgnoredError(e, "updateFateUI"); }
        try {
          diceRollBtn.innerHTML = saved ? (`${icon("dice-d20")} ` + saved) : `${icon("dice-d20")}`;
        } catch(e) { logIgnoredError(e, "updateFateUI"); }
      }
      if(!window.currentlyGenerating) diceRollBtn.disabled = false;
    }
  } catch(e) { console.error(e); }
  try {
    if(typeof fateStatusEl !== "undefined" && fateStatusEl) {
      if(!isFateEnabled()) { fateStatusEl.hidden = true; return; }
      let fate = null;
      try { fate = window.lastFate; } catch(e) { logIgnoredError(e, "updateFateUI"); }
      if(!fate) { fateStatusEl.hidden = true; return; }
      if(manualRoll !== undefined && manualRoll !== null && !(fate && fate.needsRoll)) {
        fateStatusEl.textContent = uiT("fate.manual", {roll: manualRoll});
        fateStatusEl.hidden = false;
        return;
      }
      let line = formatFateStatusLine(fate);
      if(!line) { fateStatusEl.hidden = true; return; }
      fateStatusEl.textContent = line;
      fateStatusEl.hidden = false;
    }
  } catch(e) { console.error(e); }
}

function getFateDifficultyShift() {
  let v = "";
  try { v = difficultyModeEl?.value || ""; } catch(e) { logIgnoredError(e, "getFateDifficultyShift"); }
  let frMode = getUiLanguage() === "fr";
  if(v === "hard") return { amount: 3, label: frMode ? "Mode difficile (+3 DC)" : "Hard mode (+3 DC)" };
  if(v === "realistic") return { amount: 1, label: frMode ? "Mode réaliste (+1 DC)" : "Realistic mode (+1 DC)" };
  if(v === "free") return { amount: -4, label: frMode ? "Mode libre (−4 DC)" : "Free-form mode (−4 DC)" };
  if(v === "impossible") return { amount: 6, label: frMode ? "Mode ultra-difficile (+6 DC)" : "Ultra-hard mode (+6 DC)" };
  return { amount: 0, label: "" };
}

function buildFateJudgeInstruction(actionText, storyTail, bibleText, diffVal, effects) {
  let a = (actionText || "").toString().trim().slice(0, 500);
  let tail = (storyTail || "").toString().slice(-1500);
  let bible = (bibleText || "").toString();
  if(!bible.trim()) bible = "(No story bible set.)";
  if(!tail.trim()) tail = "(Story just started.)";
  // v2.2.0 dedicated French judge prompt (JSON keys/format identical; only the
  // instruction prose and the reasons/reason VALUES are French).
  let frMode = getUiLanguage() === "fr";
  if(frMode) {
    if(bible === "(No story bible set.)") bible = "(Aucune bible de l'histoire définie.)";
    if(tail === "(Story just started.)") tail = "(L'histoire vient de commencer.)";
    let frLines = [];
    frLines.push(`Tu es le Juge du Destin impartial d'un jeu de rôle textuel en monde ouvert. Juge UNE seule action du joueur.`);
    frLines.push(`ACTION DU JOUEUR : "${a}"`);
    frLines.push(`HISTOIRE RÉCENTE (fin) : """${tail}"""`);
    frLines.push(`BIBLE DE L'HISTOIRE (vérité du monde — traits centraux (héros et PNJ), étape de devenir/compétence et pull/friction, blessures, inventaire, alliés, obscurité, règles de magie) : """${bible}"""`);
    frLines.push(`RÉGLAGE DE DIFFICULTÉ GLOBAL (contexte uniquement, tu juges le DC de BASE) : "${diffVal || "default"}". Ignore-le dans tes chiffres ; un ajustement du code sera appliqué ensuite.`);
    frLines.push(`RÈGLES :`);
    frLines.push(`- needsRoll=true UNIQUEMENT si le résultat est vraiment incertain ET risqué : il pourrait plausiblement réussir ET plausiblement échouer, et l'échec a un coût. Combat, discrétion, persuasion, poursuites, artisanat, magie risquée, concours.`);
    frLines.push(`- needsRoll=false pour : les actes triviaux/sûrs (marcher, saluer, regarder, demander une information simple), la narration pure/les questions, les échanges émotionnels sans enjeu, OU les actes impossibles/interdits (pas de magie dans ce monde, un personnage mort qui agit, rupture de la physique). Pour les actes impossibles, mets autoOutcome="fail". Pour les actes triviaux, mets autoOutcome="success". Pour la narration sans enjeu, mets autoOutcome="none".`);
    frLines.push(`- Si needsRoll=true : dc 5-20 en base (8 facile, 12 standard, 14 difficile, 16 très difficile, 18 presque impossible). modifier −5..+5, le bonus NET ajouté au lancer de d20, déterminé par la bible + l'histoire UNIQUEMENT (positif aide le héros : outils, aide, préparation, talent, vraie pratique ; négatif nuit : blessures, fatigue, obscurité, chaos, débutant complet en ceci, jamais essayé en public). reasons : 1 à 3 fragments très courts et simples nommant le facteur et sa direction, par exemple « serrure rouillée (plus dur) », « possède des outils de crochetage (plus facile) », « obscurité (plus dur) » — n'écris jamais de nombres de DC ni de +/−N dans reasons, le nombre du modificateur porte déjà le net. Garde chacun sous 12 mots. Préfère moins de facteurs, mais plus forts. Écris chaque fragment de reasons et le résumé reason en français.`);
    frLines.push(`- Sois malin et juste : un héros compétent, préparé, en bonne santé avec les bons outils dans une scène calme obtient DC8-10 et/ou +2..+4. Un héros blessé, épuisé, sans compétence qui tente l'absurde dans le chaos obtient DC16-18 et/ou −3..−5. Une action que la bible/l'histoire rend impossible ne doit PAS être lancée — échec automatique avec une raison en une ligne.`);
    let frEffects = getFateEffectsRule(effects || []);
    if(frEffects) frLines.push(frEffects);
    if(getSimFateRule()) frLines.push(getSimFateRule());
    frLines.push(`- Sors UNIQUEMENT du JSON strict, sans markdown ni commentaire : {"needsRoll":true,"dc":12,"modifier":0,"reasons":["..."],"autoOutcome":"none","reason":"..."}. Quand needsRoll=true, autoOutcome doit être "none" et reason un résumé de 5 à 12 mots. Quand needsRoll=false, dc=12 modifier=0 reasons=[] autoOutcome success/fail/none + reason de moins de 20 mots. Les clés JSON restent en anglais exactement comme ci-dessus ; seules les valeurs reasons/reason sont en français.`);
    return frLines.join("\n");
  }
  let lines = [];
  lines.push(`You are the impartial Fate Judge for an open-world text RPG. Judge ONE player action.`);
  lines.push(`PLAYER ACTION: "${a}"`);
  lines.push(`RECENT STORY (tail): """${tail}"""`);
  lines.push(`STORY BIBLE (world truth — core traits (hero and NPCs), becoming stage/competence and pull/friction, injuries, inventory, allies, darkness, magic rules): """${bible}"""`);
  lines.push(`GLOBAL DIFFICULTY SETTING (for context only, you judge BASE DC): "${diffVal || "default"}". Ignore it in your numbers; a code shift is applied afterwards.`);
  lines.push(`RULES:`);
  lines.push(`- needsRoll=true ONLY if the outcome is genuinely uncertain AND risky: it could plausibly succeed AND plausibly fail, and failure has a cost. Combat, stealth, persuasion, chases, crafts, risky magic, contests.`);
  lines.push(`- needsRoll=false for: trivial/safe acts (walk, greet, look, ask simple info), pure narration/questions, emotional talk with no stakes, OR impossible/banned acts (no magic in this world, dead character acting, physics-breaking). For impossible acts set autoOutcome="fail". For trivial acts set autoOutcome="success". For no-stakes narration set autoOutcome="none".`);
  lines.push(`- If needsRoll=true: dc 5-20 base (8 easy, 12 standard, 14 hard, 16 very hard, 18 near-impossible). modifier -5..+5 NET bonus added to the d20 roll from bible+story ONLY (positive helps the hero: tools, help, prep, talent, real practice; negative hinders: wounds, fatigue, darkness, chaos, complete beginner at this, untried in public). reasons: 1-3 very short plain fragments naming the factor and direction, e.g. "rusted lock (harder)", "has thieves tools (easier)", "darkness (harder)" — never write DC numbers or +/-N in reasons, the modifier number already carries the net. Keep each under 12 words. Prefer fewer, stronger factors.`);
  lines.push(`- Be clever and fair: a skilled, prepared, healthy hero with the right tools in a calm scene gets DC8-10 and/or +2..+4. A wounded, exhausted, unskilled hero attempting the absurd in chaos gets DC16-18 and/or -3..-5. An action the bible/story makes impossible must NOT roll — auto-fail with a one-line reason.`);
  let effectsRule = getFateEffectsRule(effects || []);
  if(effectsRule) lines.push(effectsRule);
  if(getSimFateRule()) lines.push(getSimFateRule());
  lines.push(`- Output ONLY strict JSON, no markdown, no commentary: {"needsRoll":true,"dc":12,"modifier":0,"reasons":["..."],"autoOutcome":"none","reason":"..."}. When needsRoll=true, autoOutcome must be "none" and reason a 5-12 word summary. When needsRoll=false, dc=12 modifier=0 reasons=[] autoOutcome success/fail/none + reason under 20 words.`);
  try { let judgeLangLine = uiT("fate.judgeLangLine"); if(judgeLangLine) lines.push(judgeLangLine); } catch(e) { logIgnoredError(e, "buildFateJudgeInstruction"); }
  return lines.join("\n");
}

function parseFateJudgeJson(raw) {
  try {
    let text = (raw ?? "").toString().trim();
    if(!text) return null;
    let m = text.match(/\{[\s\S]*\}/);
    if(!m) return null;
    let o = JSON.parse(m[0]);
    if(!o || typeof o !== "object") return null;
    let needsRoll = o.needsRoll;
    if(typeof needsRoll === "string") needsRoll = needsRoll.toLowerCase() === "true";
    needsRoll = !!needsRoll;
    let dc = parseInt(o.dc);
    if(!Number.isFinite(dc)) dc = 12;
    dc = Math.max(5, Math.min(20, dc));
    let modifier = parseInt(o.modifier);
    if(!Number.isFinite(modifier)) modifier = 0;
    modifier = Math.max(-5, Math.min(5, modifier));
    let reasons = Array.isArray(o.reasons) ? o.reasons.map(r => sanitizeFateText(r, 90)).filter(Boolean).slice(0, 3) : [];
    let autoOutcome = (o.autoOutcome ?? "none").toString().toLowerCase().trim();
    if(!["success", "fail", "none"].includes(autoOutcome)) autoOutcome = "none";
    let reason = sanitizeFateText(o.reason, 200);
    if(needsRoll) { autoOutcome = "none"; if(!reason) { let _fr = false; try { _fr = getUiLanguage() === "fr"; } catch(e2) { logIgnoredError(e2, "parseFateJudgeJson"); } reason = _fr ? "Action risquée — les dés décident." : "Risky action — dice decides."; } }
    else { dc = 12; modifier = 0; if(autoOutcome !== "success" && autoOutcome !== "fail") autoOutcome = "none"; }
    let effects = Array.isArray(o.effects) ? o.effects.map(e => String(e).trim().toUpperCase()) : [];
    return { needsRoll, dc, modifier, reasons, autoOutcome, reason, effects, sim: { effort: o.effort, nature: o.nature, target: o.target, ask: o.ask, size: o.size, skill: o.skill, versus: o.versus, versusSkill: o.versusSkill, versusLevel: o.versusLevel, hands: o.hands, move: o.move, force: o.force, mind: o.mind, cost: o.cost, missing: o.missing, dig: o.dig, about: o.about, gain: o.gain, line: o.line, again: o.again, fresh: o.fresh } };
  } catch(e) { logIgnoredError(e, "parseFateJudgeJson"); return null; }
}

// Returns window.lastFate, or null when the player gives the action up (simulation).
async function evaluateFateForAction(actionText) {
  actionText = (actionText || "").toString().trim().slice(0, 500);
  if(!actionText) { clearFateStatus("fate.whyEmpty"); return window.lastFate; }
  try { updateFateUIEvaluating(actionText); } catch(e) { logIgnoredError(e, "evaluateFateForAction"); }
  try { if(typeof diceRollBtn !== "undefined" && diceRollBtn) diceRollBtn.disabled = true; } catch(e) { logIgnoredError(e, "evaluateFateForAction"); }
  let storyTail = "";
  try { storyTail = (storySoFarEl?.value || "").slice(-1500); } catch(e) { logIgnoredError(e, "evaluateFateForAction"); }
  let bibleText = "";
  try { bibleText = getCombinedStoryBibleText(false, {action: actionText, max: 9000}) || ""; } catch(e) { logIgnoredError(e, "evaluateFateForAction"); }
  let diffVal = "";
  try { diffVal = difficultyModeEl?.value || ""; } catch(e) { logIgnoredError(e, "evaluateFateForAction"); }
  let effects = [];
  try { effects = getFateEffects(); } catch(e) { logIgnoredError(e, "evaluateFateForAction"); }
  let instruction = "";
  try { instruction = buildFateJudgeInstruction(actionText, storyTail, bibleText, diffVal, effects); } catch(e) { console.error(e); }
  let raw = "";
  try {
    let buf = "";
    let res = await ai({ instruction: instruction, onChunk: (d) => { if(d && !d.isFromStartWith && d.textChunk) buf += d.textChunk; } });
    raw = (buf || "").trim();
    if(!raw) {
      try { raw = ((res && (res.text ?? res.generatedText)) ?? String(res ?? "")).toString().trim(); } catch(e2) { logIgnoredError(e2, "evaluateFateForAction"); }
    }
  } catch(e) { console.error("fate judge call failed:", e); raw = ""; }
  let parsed = null;
  try { parsed = parseFateJudgeJson(raw); } catch(e) { logIgnoredError(e, "evaluateFateForAction"); parsed = null; }
  if(!parsed) {
    parsed = (getUiLanguage() === "fr") ? { needsRoll: true, dc: 12, modifier: 0, reasons: ["juge incertain — DC12 par défaut"], autoOutcome: "none", reason: "Juge incertain, utilisation d'un lancer standard." } : { needsRoll: true, dc: 12, modifier: 0, reasons: ["judge unclear — default DC12"], autoOutcome: "none", reason: "Judge unclear, using a standard roll." };
  }
  parsed = applyFateEffects(parsed, effects);
  try {
    let shift = getFateDifficultyShift();
    if(parsed.needsRoll && shift && shift.amount) {
      parsed.dc = Math.max(5, Math.min(20, parsed.dc + shift.amount));
      if(shift.label) parsed.reasons = [...(parsed.reasons || []), shift.label].slice(0, 4);
    }
  } catch(e) { console.error(e); }
  if(simOn()) {
    parsed = await applySimToFate(parsed);
    if(!parsed) return null; // the player gave up
  }
  window.lastFate = {
    enabled: true,
    sim: parsed.sim || null,
    action: sanitizeFateText(actionText, 200),
    needsRoll: !!parsed.needsRoll,
    dc: parsed.dc,
    modifier: parsed.modifier,
    reasons: parsed.reasons || [],
    autoOutcome: parsed.autoOutcome || "none",
    reason: parsed.reason || "",
    roll: null,
    total: null,
    outcome: parsed.needsRoll ? "pending" : (parsed.autoOutcome === "fail" ? "auto-fail" : (parsed.autoOutcome === "success" ? "auto-success" : "no-roll")),
    outcomeLabel: parsed.needsRoll ? "Pending" : (parsed.autoOutcome === "fail" ? "Auto-fail" : (parsed.autoOutcome === "success" ? "Auto-success" : "No roll")),
    evaluatedAt: Date.now(),
  };
  if(window.lastFate.needsRoll) {
    try { rollFateDice(); } catch(e) { console.error(e); }
  } else {
    try { localStorage.dieRoll = ""; } catch(e) { logIgnoredError(e, "evaluateFateForAction"); }
    settleSimTalk(window.lastFate);
    try { updateFateUI(); } catch(e) { logIgnoredError(e, "evaluateFateForAction"); }
  }
  if(codeDebug) { console.log("fate judged:", JSON.stringify(window.lastFate)); }
  return window.lastFate;
}

function getDifficultyModifiers() {
  if (codeDebug) console.log("getDifficultyModifiers");
  const modes = {
    normal: `DIFFICULTY_LEVEL: **NORMAL** *(Normal expected responses from NPCs based on the player's actions)*`,
    realistic: `DIFFICULTY_LEVEL: **REALISTIC** (NPCs behave realistically; authorities only intervene when the player commits crimes)`,
    hard: `DIFFICULTY_LEVEL: **VERY HARD** (permadeath; highly realistic consequences; strict adherence to reality; player CANNOT take impossible actions)`,
    free: `DIFFICULTY_LEVEL: **VERY EASY** (NPCs will accept the player's actions; no consequences; the player can do anything)`,
    impossible: `DIFFICULTY_LEVEL: **IMPOSSIBLE** (Everything the player tries will fail; horrible things will happen; the player cannot succeed)`
  };
  const modesFr = {
    normal: `DIFFICULTY_LEVEL : **NORMAL** *(réponses normales attendues des PNJ face aux actions du joueur)*`,
    realistic: `DIFFICULTY_LEVEL : **RÉALISTE** (les PNJ se comportent de façon réaliste ; les autorités n'interviennent que si le joueur commet des crimes)`,
    hard: `DIFFICULTY_LEVEL : **TRÈS DIFFICILE** (mort permanente ; conséquences très réalistes ; respect strict de la réalité ; le joueur NE PEUT PAS accomplir d'actions impossibles)`,
    free: `DIFFICULTY_LEVEL : **TRÈS FACILE** (les PNJ accepteront les actions du joueur ; aucune conséquence ; le joueur peut tout faire)`,
    impossible: `DIFFICULTY_LEVEL : **IMPOSSIBLE** (tout ce que le joueur essaie échouera ; des choses horribles se produiront ; le joueur ne peut pas réussir)`
  };
  let frMode = getUiLanguage() === "fr";
  let activeModes = frMode ? modesFr : modes;
  let difficultyText = "";
  try { difficultyText = activeModes[difficultyModeEl.value] || activeModes.normal; } catch(e) { logIgnoredError(e, "getDifficultyModifiers"); difficultyText = activeModes.normal; }
  let fate = null;
  try { fate = window.lastFate; } catch(e) { logIgnoredError(e, "getDifficultyModifiers"); }
  try { if(!isFateEnabled()) return difficultyText; } catch(e) { logIgnoredError(e, "getDifficultyModifiers"); return difficultyText; }
  if(!fate) return difficultyText;
  if(!fate.needsRoll) {
    let reason = sanitizeFateText(fate.reason || (fate.reasons || []).join("; "), 180) || "no uncertainty or stakes";
    if(fate.outcome === "auto-fail" || fate.autoOutcome === "fail") {
      return frMode ? `${difficultyText}\nFATE : Aucun lancer de dé — cette action est impossible ou interdite ici (${reason}). GUIDANCE : Raconte un échec ou un refus plausible et fondé, respectant la bible de l'histoire et l'univers. N'accorde jamais l'impossible. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire.`.trim() : `${difficultyText}\nFATE: No dice roll — this action is impossible or disallowed here (${reason}). GUIDANCE: Narrate a grounded, plausible failure or refusal that respects the story bible and lore. Never grant the impossible. Do NOT mention dice, DC, or numbers in the story.`.trim();
    }
    if(fate.outcome === "auto-success" || fate.autoOutcome === "success") {
      return frMode ? `${difficultyText}\nFATE : Aucun lancer de dé — action triviale ou sûre (${reason}). GUIDANCE : Raconte un succès naturel et fais avancer l'histoire. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire.`.trim() : `${difficultyText}\nFATE: No dice roll — trivial or safe action (${reason}). GUIDANCE: Narrate a natural success and keep the story moving. Do NOT mention dice, DC, or numbers in the story.`.trim();
    }
    return frMode ? `${difficultyText}\nFATE : Aucun lancer de dé (${reason}). GUIDANCE : Continue l'histoire naturellement. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire.`.trim() : `${difficultyText}\nFATE: No dice roll (${reason}). GUIDANCE: Continue the story naturally. Do NOT mention dice, DC, or numbers in the story.`.trim();
  }
  let rollNum = Number(fate.roll);
  if(!Number.isFinite(rollNum)) return difficultyText;
  let outcomeKey = fate.outcome || "success";
  let outcomeLabel = fate.outcomeLabel || outcomeKey;
  let actionSafe = sanitizeFateText(fate.action, 200) || "the action";
  let reasonsSafe = (fate.reasons || []).map(r => sanitizeFateText(r, 80)).filter(Boolean).slice(0, 4).join("; ") || "judged from story and bible";
  let guidance = "";
  if(outcomeKey === "crit-success") guidance = frMode ? "GUIDANCE : Succès écrasant — la meilleure version plausible de ce résultat. Reste ancré dans la bible et la scène ; aucun miracle qui brise l'univers. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire." : "GUIDANCE: Overwhelming success — the best plausible version of this outcome. Stay grounded in the bible and scene; no lore-breaking miracles. Do NOT mention dice, DC, or numbers in the story.";
  else if(outcomeKey === "crit-fail") guidance = frMode ? "GUIDANCE : Échec total — la pire version plausible, avec de vraies conséquences. Aucun sauvetage gratuit et aucune punition supplémentaire inventée au-delà de ce qui convient. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire." : "GUIDANCE: Total failure — the worst plausible version, with real consequences. No cheap rescue and no extra invented punishment beyond what fits. Do NOT mention dice, DC, or numbers in the story.";
  else if(outcomeKey === "success") guidance = frMode ? "GUIDANCE : Succès net — l'action fonctionne comme prévu. Raconte-le directement. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire." : "GUIDANCE: Clean success — the action works as intended. Narrate it directly. Do NOT mention dice, DC, or numbers in the story.";
  else if(outcomeKey === "partial") guidance = frMode ? "GUIDANCE : Succès partiel À UN COÛT — l'action fonctionne en partie MAIS avec une complication, un coût, du bruit, une blessure, un retard ou une attention indésirable. Jamais un succès net et jamais un échec complet. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire." : "GUIDANCE: Partial success AT A COST — the action partly works BUT with a complication, cost, noise, injury, delay, or unwanted attention. Never a clean success and never a full failure. Do NOT mention dice, DC, or numbers in the story.";
  else guidance = frMode ? "GUIDANCE : Échec — l'action échoue avec une conséquence crédible. N'offre pas de nouvelle tentative gratuite dans le même paragraphe. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire." : "GUIDANCE: Failure — the action fails with a believable consequence. Offer no free retry in the same paragraph. Do NOT mention dice, DC, or numbers in the story.";
  // Someone was asked for something: what they answer is decided by the simulation.
  if(fate.sim?.pending?.talk) guidance = frMode ? "GUIDANCE : la réponse de la personne sollicitée est celle qu'indique la SIMULATION, pas davantage ; le lancer dit seulement comment le héros s'y prend. Ne mentionne JAMAIS les dés, le DC ni les chiffres dans l'histoire." : "GUIDANCE: the answer of the person asked is the one given by the SIMULATION, no more; the roll only says how well the hero goes about it. Do NOT mention dice, DC, or numbers in the story.";
  return frMode ? `${difficultyText}\nFATE_JUDGE : Action « ${actionSafe} » — DC${fate.dc} avec modificateur ${formatFateModifier(fate.modifier)}. Pourquoi : ${reasonsSafe}.\nFATE_ROLL : d20 naturel ${rollNum} ${formatFateModifier(fate.modifier)} = total ${fate.total} contre DC${fate.dc} — résultat : ${outcomeLabel}.\n${guidance}`.trim() : `${difficultyText}\nFATE_JUDGE: Action "${actionSafe}" — DC${fate.dc} with modifier ${formatFateModifier(fate.modifier)}. Why: ${reasonsSafe}.\nFATE_ROLL: natural d20 ${rollNum} ${formatFateModifier(fate.modifier)} = total ${fate.total} vs DC${fate.dc} — outcome: ${outcomeLabel}.\n${guidance}`.trim();
}
