// Story generation: continue, regenerate, stop, suggestions, ratings.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function getSelectedWritingStyleInstruction() {
  let style = storyWritingStyleSelectEl.value;
  if (style === "none") return ""; // Writing Style "None": no style instruction is injected anywhere.
  let styleData = "";
  if (style === "custom") {
    styleData = storyWritingStyleCustomInputEl.value.trim();
  } else {
    // v2.2.0: French stories get the dedicated French style instructions
    // (styleInstructionsFr) instead of English style text inside a French prompt.
    if (getUiLanguage() === "fr") {
      styleData = styleInstructionsFr[style] || styleInstructionsFr[String(style).toLowerCase()] || styleInstructionsFr.default;
    } else {
      styleData = styleInstructions[style] || styleInstructions[String(style).toLowerCase()] || styleInstructions.default;
    }
  }
  if (!styleData || !String(styleData).trim()) return "";
  if (getUiLanguage() === "fr") return `N'utilise pas un style d'écriture local ou appris d'après « L'HISTOIRE JUSQU'ICI » ; suis plutôt ce style : ${styleData}.`;
  return `Do not use a local/learned writing style based on the 'STORY SO FAR', instead, follow this style: ${styleData}.`;
}

// Who speaks: said last, just before the text to write, with the exact pronouns. An older passage
// written differently, or the words "player" and "hero" of the other instructions, must not win.
function getPerspectiveRule() {
  let p = storyPerspectiveSelectEl.value || "first";
  if(getUiLanguage() === "fr") {
    let who = {first: "PREMIÈRE personne : le héros raconte et dit « je, me, mon ». Jamais « tu » ni « il/elle » pour parler de lui dans la narration", second: "DEUXIÈME personne : la narration s'adresse au héros, « tu, te, ton ». Jamais « je » ni « il/elle » pour parler de lui dans la narration", third: "TROISIÈME personne : le héros est désigné par son nom ou « il/elle ». Jamais « je » ni « tu » pour parler de lui dans la narration"}[p];
    return `POINT DE VUE OBLIGATOIRE : ${who}. Seuls les dialogues entre guillemets y échappent. Cela vaut même si le texte précédent, l'action du joueur ou les consignes emploient une autre personne.`;
  }
  let who = {first: "FIRST person: the hero narrates, \"I, me, my\". Never \"you\" or \"he/she/they\" for the hero in the narration", second: "SECOND person: the narration addresses the hero, \"you, your\". Never \"I\" or \"he/she/they\" for the hero in the narration", third: "THIRD person: the hero is named or \"he/she/they\". Never \"I\" or \"you\" for the hero in the narration"}[p];
  return `MANDATORY POINT OF VIEW: ${who}. Only quoted dialogue is exempt. This holds even if the earlier text, the player's action or the instructions use another person.`;
}

function getStoryPrefixData(source) {
  if (codeDebug) console.log("getStoryPrefixData : START : " + source);
  if (codeDebug) console.log("getStoryPrefixData : START : " + (source === "inline"));           
  let lines = [];
  let style = storyWritingStyleSelectEl.value;
  let paragraphs = storyWritingLengthEl.value || "1";

  let selectedStyleInstruction = getSelectedWritingStyleInstruction();
  if (selectedStyleInstruction) lines.push(selectedStyleInstruction);

  if(style !== "custom") {
    if (source !== "inline" && source !== "inlineCompletionText") {
      lines.push(getUiLanguage() === "fr" ? `# Conséquences directes de NEXT_ACTION (${paragraphs} paragraphe(s) maximum) :` : `# Direct Consequences of NEXT_ACTION (${paragraphs} Paragraph(s) Maximum):`);
    } else {
      lines.push(getUiLanguage() === "fr" ? `# Conséquences directes de NEXT_ACTION (1 paragraphe) :` : `# Direct Consequences of NEXT_ACTION (1 paragraph):`);
    };
  } else {
    lines.push(getUiLanguage() === "fr" ? `# Conséquences directes de NEXT_ACTION (${storyWritingStyleResponseInputEl.value})) :` : `# Direct Consequences of NEXT_ACTION (${storyWritingStyleResponseInputEl.value})):`)
  }

  if (codeDebug) console.log("getStoryPrefixData:\n"+lines.join("\n").trim());
  return lines.join("\n").trim() || "";
}

function getExtraInstructionsForConsequencesOfAction() {
  if(codeDebug){ console.log("getExtraInstructionsForConsequencesOfAction");}
  let lines = [];
  lines.push(getDifficultyModifiers());
  lines = lines.filter(l => l); // filter out `null` lines
  let text = lines.join("\n").trim();
  return text;
}
  
function getExtraInstructionsForContinueWithoutTask() {
  let lines = [];
  lines = lines.filter(l => l);
  let text = lines.join("\n").trim();
  return text;  
}

function getExtraSharedInstructionPrefixStuff() {
  let lines = [];
  lines.push(!storyArcInstructionEl.hidden && storyArcInstructionEl.value.trim() !== "" ? (getUiLanguage() === "fr" ? `PROCHAIN ÉVÉNEMENT CLÉ (guide naturellement l'histoire vers ceci) : ${literal(storyArcInstructionEl.value.replace(/\n/g, " "))}` : `NEXT_KEY_EVENT (*naturally* guide the story towards this): ${literal(storyArcInstructionEl.value.replace(/\n/g, " "))}`) : null);
  lines.push(buildStoryDrivePrompt());
  lines.push(getSimPrompt());
  lines = lines.filter(l => l); // filter out `null` lines
  let text = lines.join("\n").trim();
  text = "\n\n<instructions>\n"+text;
  return text;
}

var generationEventHandlers = {
  onStart(data) {
    if (aiDebug) console.log("generationEventHandlers : onStart");
    if (aiDebug) console.log(data);
    window.gotFirstChunk = false; // first 'used'/appended chunk of the output
    window.withheldTrailingNewlines = ""; // if a chunk ends in a newline, we don't immediately add it - instead we put it in this buffer, in case it's the end of the generated text, in which case we don't want to add it, since that cause "scroll jank" when we later remove it
    window.currentGenerationTextRaw = "";
    window.currentGenerationBaseText = storySoFarEl.value;
    window.currentGenerationCharCount = 0;
    window.lifeClockNote = "";
    window.currentGenerationParagraphLimit = storyWritingLengthEl.value || 1;
    window.currentGenerationStopTriggered = false;
    generateBtn.disabled = true;
    diceRollBtn.disabled = true;
    regenLastBtn.disabled = true;
    deleteLastBtn.disabled = true;
    generateBtn.innerHTML = `${icon("spinner spin-pulse")} ${uiT("gen.loading")}`;
    stopBtn.style.display = "block";
    if(storySoFarEl.value.trim() && window.continueMode !== "inline") storySoFarEl.value += "\n";
    storySoFarEl.scrollTop = 99999999;
    updateStoryHeaderVisibility();
    
  },
  onChunk(data) {
    if (aiDebug) console.log("generationEventHandlers : onChunk");
    if (aiDebug) console.log(data);
    if(data.isFromStartWith) {
      if (aiDebug) console.log("generationEventHandlers : isFromStartWith");
      if(window.includeStartWithInOutput) {
        if (aiDebug) console.log("generationEventHandlers : includeStartWithInOutput");
        storySoFarEl.appendText(data.textChunk); // ctrl+f for includeStartWithInOutput to see where we use this
        window.gotFirstChunk = true;
        storyGenerationAreaEl.hidden = false;
        storyBeginBtn.hidden = true;
        storyBeginOptionsCtn.hidden = true;
        toggleOverviewVisibilityEl.hidden = false;
        topStuffEl.style.display = localStorage.welcomeComplete ? "none" : "";
        updateStoryHeaderVisibility();
        toggleOverviewVisibilityEl.hidden = false;
      }
    } else {
      if (aiDebug) console.log("generationEventHandlers : isFromStartWith ELSE");
      let rawChunk = data.textChunk;
      let textChunk = data.textChunk;
      if (aiDebug) console.log(textChunk);
      // First chunk stuff:
      if(!window.gotFirstChunk) {        
        if (aiDebug) console.log("generationEventHandlers : gotFirstChunk");
        storyGenerationAreaEl.hidden = false;
        storyBeginBtn.hidden = true;
        storyBeginOptionsCtn.hidden = true;
        updateBackgroundVisual(false);
        toggleOverviewVisibilityEl.hidden = false;
        updateStoryHeaderVisibility();

        if(textChunk.startsWith("\n") && storySoFarEl.value.endsWith("\n\n")) {
          if (aiDebug) console.log("generationEventHandlers : chunk new line?");
          textChunk = textChunk.replace(/^\n+/g, "");
        }

        if(storySoFarEl.value.trim() && window.continueMode !== "inline") {
          if (aiDebug) console.log("generationEventHandlers : inline");
          if (aiDebug) console.log(textChunk);
          textChunk = "\n"+textChunk.replace(/^\s*\n+/g, "");
        }
      }
      
      // we 'move' the trailing new lines from the end of the last token to the start of this token:
      if (aiDebug) console.log("generationEventHandlers : move trailing new lines : START");
      if (aiDebug) console.log(textChunk);
      textChunk = window.withheldTrailingNewlines + textChunk;
      window.withheldTrailingNewlines = "";
      if (aiDebug) console.log("generationEventHandlers : move trailing new lines : END");
      if (aiDebug) console.log(textChunk);
      
      // remove trailing newlines - to prevent "scroll jank" in onFinish when we trim() the story
      let trailingNewlines = textChunk.match(/\n+$/)?.[0]
      if(trailingNewlines) {
        if (aiDebug) console.log("generationEventHandlers : trailingNewlines");
        window.withheldTrailingNewlines += trailingNewlines;
        textChunk = textChunk.replace(/\n+$/, "");
      }
      
      if(textChunk.length > 0) { // <-- since empty chunks are possible, and they would ruin our withheldTrailingNewlines stuff
        if (aiDebug) console.log("generationEventHandlers : textChunk > 0");
        storySoFarEl.appendText(textChunk);
      }
      
      if(storySoFarEl.value.endsWith("\n# Ambient Outro")) {
        if (aiDebug) console.log("generationEventHandlers : found Outro");
        storySoFarEl.value = storySoFarEl.value.replace(/\n# Ambient Outro$/g, "")
      }

      if(rawChunk.length > 0) {
        window.currentGenerationTextRaw += rawChunk;
        window.currentGenerationCharCount += rawChunk.length;
      }
      
        if(!window.currentGenerationStopTriggered && window.currentGenerationParagraphLimit !== -1 && window.currentGenerationCharCount >= 100 && window.continueMode !== "inline") {
          if (aiDebug) console.log("generationEventHandlers : Paragraph limit");
          let stopIndex = getParagraphStopIndex(window.currentGenerationTextRaw, window.currentGenerationParagraphLimit);
          if(stopIndex >= 0) {
            window.currentGenerationStopTriggered = true;
            if (aiDebug) console.log("generationEventHandlers : currentGenerationTextRaw : \n" + window.currentGenerationTextRaw);
            let trimmed = window.currentGenerationTextRaw.slice(0, stopIndex);
            if (aiDebug) console.log("generationEventHandlers : trimmed : \n" + trimmed);
            if (aiDebug) console.log("generationEventHandlers : currentGenerationBaseText : \n" + window.currentGenerationBaseText);
            storySoFarEl.value = (window.currentGenerationBaseText || "") + "\n\n" +trimmed;
            // storySoFarEl.value += trimmed;
            window.withheldTrailingNewlines = "";
            try { window.lastGenerationStreamObj.stop(); } catch(e) { /* expected: nothing is being generated */ }
          }
        }
      
      // Hacky purple prose fixes for opening paragraph:
      if(storySoFarEl.value.length < 800) {
        if (aiDebug) console.log("generationEventHandlers : Story < 800");
        let t = storySoFarEl.value;
        
        if(t.includes("the cacophony")) t = t.replace(/the cacophony/, "the sound");
        if(t.includes("was thick with")) t = t.replace(/was thick with/, "had");
        if(t.includes("symphony of")) t = t.replace(/symphony of/, "pattern of");
        if(t.includes("tapestry of")) t = t.replace(/tapestry of/, "pattern of");
        if(/\b(shade of emerald)\b/.test(t)) t = t.replace(/\b(shade of emerald)\b/, "shade of green");
        if(/\b(stark reminder)\b/.test(t)) t = t.replace(/\b(stark reminder)\b/, "reminder");
        if(/\b(is a stark contrast to)\b/.test(t)) t = t.replace(/\b(is a stark contrast to)\b/, "contrasts with");
        if(storySoFarEl.value !== t) storySoFarEl.value = t;
      }
      window.gotFirstChunk = true;
    }
    if(storySoFarEl.scrollTop > (storySoFarEl.scrollHeight - storySoFarEl.offsetHeight)-65) { // <-- if the text box is already scrolled near the end of the text
      storySoFarEl.scrollTop = 99999999; // scroll down to bottom of text box as story streams in
    }
  },
  onFinish(data) {
    if (aiDebug) console.log("onFinish");
    
    if(storySoFarEl.value.length < 10000 & /^\*?\*?paragraph 1\*?\*?:\s+?/i.test(storySoFarEl.value)) {
      // for some reason the ai sometimes adds this
      storySoFarEl.value = storySoFarEl.value.replace(/^\*?\*?paragraph 1\*?\*?:\s+?/i, "");
      
    }
    // Final Dash Sweep - This is intended to clean up shit em/en dashes.
    
    if (localStorage.welcomeComplete === "1") { // dash-cleaning is unconditional (setting removed in v1.9.0)
      if (aiDebug) console.log("removing Dashes");
      storySoFarEl.value = storySoFarEl.value.replace(/([\p{L}])[—–]"([^\s])/gu, '$1 "$2');
      storySoFarEl.value = storySoFarEl.value.replace(/([\p{L}])[—–]([\p{L}])/gu, '$1, $2');
      storySoFarEl.value = storySoFarEl.value.replace(/([\p{L}])[—–]" /gu, '$1" ');
      storySoFarEl.value = storySoFarEl.value.replace(/(["])[—–]([\p{L}])/gu, '$1 $2');
      storySoFarEl.value = storySoFarEl.value.replace(/(\*)[—–−-]([\p{L}])/gu, '$1 $2');
      storySoFarEl.value = storySoFarEl.value.replace(/([\p{L}])[—–−-](\*)/gu, '$1 $2');
      storySoFarEl.value = storySoFarEl.value.replace(/([\p{L}])[—–] /gu, '$1 ');    
    }

    // v2.0.0 micro-fix: even with the full French prompt, openings occasionally invent pseudo-French "owné(e)"; normalize just that family in the generated tail.
    if (getUiLanguage() === "fr") {
      try {
        let baseText = window.currentGenerationBaseText || "";
        let genStart = baseText && storySoFarEl.value.startsWith(baseText) ? baseText.length : 0;
        let genTail = storySoFarEl.value.slice(genStart);
        let cleanTail = genTail.replace(/\b(ownées|ownés|ownée|owné)(?![\p{L}])/gu, (m) => {
          const ownMap = {owné:"possédé", ownée:"possédée", ownés:"possédés", ownées:"possédées"};
          let r = ownMap[m.toLowerCase()] || m;
          return m.charAt(0) === m.charAt(0).toUpperCase() ? r.charAt(0).toUpperCase() + r.slice(1) : r;
        });
        if (cleanTail !== genTail) storySoFarEl.value = storySoFarEl.value.slice(0, genStart) + cleanTail;
      } catch(e) { console.error(e); }
    }

    generateBtn.disabled = false;
    diceRollBtn.disabled = false;
    regenLastBtn.disabled = false;
    deleteLastBtn.disabled = false;
    stopBtn.style.display = "none";
    antiAntiLayoutJank(() => storySoFarEl.value = storySoFarEl.value.trim()); // remove newlines and spaces from the end of the story
    requestSaveCurrentStory({immediate:true});
    
    if(!window.userClickedStop){
      readBibleAfterGeneration(); // see src/bible-reading.js
      // Story Drive: judge whether the current hidden step happened in the new text.
      try {
        if(!window.storyDriveCheckChain) window.storyDriveCheckChain = Promise.resolve();
        window.storyDriveCheckChain = window.storyDriveCheckChain.then(() => checkStoryDriveCompletion()).catch(e => console.error(e));
      } catch(e) { console.error(e); }
    }
    
    scheduleAutoNameCheck();
    updateButtonsDisplay();
    if(storySoFarEl.value.length > 1000) whatHappensNextEl.placeholder = uiT("whn.placeholderLong");
  },
};

function getParagraphStopIndex(text, limit) {
  if (codeDebug) console.log("getParagraphStopIndex : text");
  if (codeDebug) console.log(text);
  if (codeDebug) console.log("getParagraphStopIndex : limit");
  if (codeDebug) console.log(limit);
  
  if(limit < 1) return -1;
  let leading = text.match(/^\n+/)?.[0] || "";
  let t = text.slice(leading.length);
  if(!t) return -1;
  let regex = /\n{2,}/g;
  let count = 0;
  let match;
  while((match = regex.exec(t))) {
    count++;
    if(count >= limit) return leading.length + match.index + match[0].length;
  }
  return -1;
}

function handleWhatHappensNextInput() {
  if(typeof whatHappensNextEl === "undefined") return;
  let trimmed = (whatHappensNextEl.value || "").trim();
  try { if(typeof deleteWhatHappensNextBtn !== "undefined") deleteWhatHappensNextBtn.hidden = !trimmed; } catch(e) { logIgnoredError(e, "handleWhatHappensNextInput"); }
  requestSaveCurrentStory({debounceMs:300});
  clearTimeout(window.whatHappensNextCaptureTimeout);
  window.whatHappensNextCaptureTimeout = setTimeout(() => {
    let currentTrimmed = (whatHappensNextEl.value || "").trim();
    if(currentTrimmed.length < 5) {
      window.whatShouldHappenNextInsertionPointText = null;
      return;
    }
    let tail = (storySoFarEl?.value || "").slice(-500);
    window.whatShouldHappenNextInsertionPointText = tail.trim();
  }, 300);
}

function getPreprocessedStoryText() {
  if (codeDebug) console.log("getPreprocessedStoryText");
  let storySoFarText = storySoFarEl.value;
  let resultText = storySoFarText;
  try {
    // get a version of the message feed with hierarchical summaries swapped in:
    let messagesWithSummaryReplacements = getMessagesWithSummaryReplacements(storySoFarText);

    if(messagesWithSummaryReplacements.slice(-8).filter(m => /^SUMMARY\^[0-9]+:/.test(m)).length > 0) {
      console.error("Summarization is going too close to the end of the story. Must stay back so LLM doesn't get confused, and so messages-in-startWith trick works.");
    }

    messagesWithSummaryReplacements = messagesWithSummaryReplacements.map(m => m.replace(/SUMMARY\^[0-9]+:/, getUiLanguage() === "fr" ? "Résumé (événements précédents) :" : "Summary (previous events):").trim());

    resultText = messagesWithSummaryReplacements.join("\n\n").trim();
  } catch(e) {
    console.error("Falling back to using *all* messages because there was an error while trying to compute messagesWithSummaryReplacements:", e);
  }
  // v2.3.0: no bible markers exist in the text anymore (cursors live in story
  // data); the marker strip here is only a safety net for stray literals.
  resultText = stripBibleUpdateMarkers(resultText).split(/\n{2,}/).map(p => p.trim()).filter(Boolean).join("\n\n").trim();
  return resultText;
}

function regenerateLast() {
  if(codeDebug) {console.log("regenerateLast");}
  if(window.currentBibleGeneration) { alert(uiT("bible.busy")); return; }

  let paragraphs = storySoFarEl.value.trim().split('\n\n');
  let lastPara = paragraphs[paragraphs.length - 1];
  if(lastPara.startsWith('>')) {
    if(codeDebug) console.log("Found user action, generating paragraph instead");
    if(isBibleBusy()) { showStoryDriveNotice(uiT("bible.wait")); return; }
    storySoFarEl.value = storySoFarEl.value.trim()+"\n"
    return continueStory({regen:true});
  }
  // What the bible read from the removed text is cancelled first.
  let fullText = storySoFarEl.value;
  storySoFarEl.value = window.storyTextBeforeLastGeneration || fullText.trim().split('\n\n').slice(0, -1).join('\n\n');
  undoBibleReadingBeyond(fullText, storySoFarEl.value.length);
  getLifeSim().pending = null;
  clampBibleCursorsAfterTruncation(fullText, storySoFarEl.value);
  requestSaveCurrentStory({immediate:true}); 
  return continueStory({regen:true});
}

async function continueStory(opts) {
  if(codeDebug) {console.log("Running Continue Story")};
  if(!opts) opts = {};
  if(window.currentlyGenerating) return; // we already disable buttons below, but this is just for extra safety
  if(opts.welcomeComplete) {localStorage.welcomeComplete = "1";}
  if(localStorage.welcomeComplete !== "1") {
    welcomeModalEl.hidden = false;
    return;
  }
  
  if(!opts.regen && isBibleBusy()) { showStoryDriveNotice(uiT("bible.wait")); return; } // the player's text stays in the box
  window.currentlyGenerating = true;
  
  // Check if first story run
  if(opts.storyBegin) {
    storyBeginBtn.textContent = uiT("story.loading");
    storyBeginBtn.disabled = true;
  }

  // Fate rolls are judged after the action is known (see below). Regen always re-judges + re-rolls.
  
  try { injectSummariesAndComputeNextSummariesInBackgroundIfNeeded(); } catch(e) { console.error(e); }
  await new Promise(r => setTimeout(r, 5)); // just in case i accidentally make the above function async at some point - want to ensure it grabs a snapshot of the chat logs text before `temporarilyRemovedPrefixChatLogsForStreamingRenderPerformance` stuff
  
  window.userClickedStop = false;
  resetRatingButtons(); 
  
  continueTextBtn.style.visibility = "hidden"; // using this too because i think the continue button textarea tracking stuff is making it visible during generation via style.display
  continueTextBtn.hidden = true;
  continueTextBtn.disabled = true;
  storySoFarEl.spellcheck = false;
  
  // important for summary stuff, since we need "normalized" paragraphs so that summary replacements/injections work properly:
  antiAntiLayoutJank(() => { storySoFarEl.value = storySoFarEl.value.trim().split(/\n{2,}/).map(p => p.trim()).join("\n\n"); storySoFarEl.scrollTop=storySoFarEl.scrollHeight; })
  
  if(opts.continueInline) {
    if (codeDebug) console.log("continueStory : continueInline : START");
    antiAntiLayoutJank(() => storySoFarEl.value = storySoFarEl.value.trim());
    window.continueMode = "inline";
  } else {
    if (codeDebug) console.log("continueStory : continueInline : ELSE");
    window.continueMode = "normal";
    if(storySoFarEl.value.trim() && whatHappensNextEl.value.trim()) {
      if (codeDebug) console.log("continueStory : continueInline : ELSE : IF");
      storySoFarEl.value = storySoFarEl.value.trim() + "\n\n" + "> "+whatHappensNextEl.value.trim();
      whatHappensNextEl.value = "";
      localStorage.whatHappensNext = "";
    if (codeDebug) console.log("continueStory : continueInline : END");
    }
  }
  storySoFarEl.scrollTop = storySoFarEl.scrollHeight;
  
  let instructionStoryText = getPreprocessedStoryText();
  if (codeDebug) console.log("continueStory : instructionStoryText:\n" + instructionStoryText);
  let continueWithAction = false; // we only use the "action" task template if there was a "> " which precedes the text we're about to generate
  let instructionStoryChunks = instructionStoryText.trim().split("\n\n");

  // v2.3.0: the old code fused paragraphs following a <update_marker_*> into
  // one chunk (a supposed multi-paragraph bible block). Markers no longer
  // exist in the text, so chunks are simply the story paragraphs.

  let inlineCompletionText = ""; 
  if(window.continueMode === "inline") {
    // we kind of treat the inline-completed paragraph like that text is "generated" by the function call, rather than being part of the story.
    // so we don't have to mess around with extra if conditions in the NEXT_ACTION stuff below, for example.
    inlineCompletionText = instructionStoryChunks.pop();
    if (codeDebug) console.log("continueMode : Inline");
    if (codeDebug) console.log(inlineCompletionText);
    
  }

  if (codeDebug) console.log("continueStory : continueWithAction : BEFORE " + continueWithAction);
  // if last paragraph starts with "> " then we should use the "action" template.
  if(instructionStoryChunks.at(-1)?.trim().startsWith("> ")) continueWithAction = true;
  if (codeDebug) console.log("continueStory : continueWithAction : AFTER " + continueWithAction);
  if (codeDebug) console.log("continueStory : opts.continueInline : " + opts.continueInline);
  if(continueWithAction) { // replace last "> " with "NEXT_ACTION: "
    // NOTE: the underscore is important! as of writing, the LLM that the ai text plugin uses pays more attention to it
    let lastParagraph = instructionStoryChunks.at(-1);
    if(lastParagraph.trim().startsWith("> ")) instructionStoryChunks[instructionStoryChunks.length-1] = lastParagraph.trim().replace(/^> /, "NEXT_ACTION: "); 
  }

  // Transparent fate (auto): judge risk from story + bible, then roll a physical d20.
  // Regen re-judges, except in the simulation: the verdict on the same action stays.
  if(isFateEnabled() && continueWithAction && window.continueMode !== "inline") {
    let _fateAction = "";
    try {
      let _lp = instructionStoryChunks.at(-1) || "";
      _fateAction = _lp.replace(/^NEXT_ACTION:\s*/, "").trim().slice(0, 500);
    } catch(e) { logIgnoredError(e, "continueStory"); }
    try { updateFateUIEvaluating(_fateAction); } catch(e) { logIgnoredError(e, "continueStory"); }
    try {
      if(!(opts.regen && keepSimFate(_fateAction)) && await evaluateFateForAction(_fateAction) === null) { cancelSimAction(); return; }
    } catch(e) { console.error("fate evaluation failed:", e); }
    try { if(typeof diceRollBtn !== "undefined" && diceRollBtn) diceRollBtn.disabled = true; } catch(e) { logIgnoredError(e, "continueStory"); }
  } else {
    try {
      if(window.continueMode === "inline") clearFateStatus("Inline continuation — no roll");
      else if(!continueWithAction) clearFateStatus("No risky action — no roll");
      else clearFateStatus("");
    } catch(e) { logIgnoredError(e, "continueStory"); }
  }
  
  let startWithStoryText = "";

  if(continueWithAction) {
    if (codeDebug) console.log("continueStory : continueWithAction");
    startWithStoryText = getStoryPrefixData(window.continueMode)+"\n"+inlineCompletionText;
    if (codeDebug) console.log("continueStory : continueWithAction : startWithStoryText :\n" + startWithStoryText);
  } else {
    // the paragraph before the one being generated should be in the startWith, to help the AI see the continuation of the story properly (i.e. not get distracted by the instructions)
    if (codeDebug) console.log(":::: instructionStoryChunks:::::");
    if (codeDebug) console.log(instructionStoryChunks);
    startWithStoryText = instructionStoryChunks.pop() || "";
    if (codeDebug) console.log(":::: startWithStoryText - BEFORE:::::");
    if (codeDebug) console.log(startWithStoryText);
    if(inlineCompletionText) {
      if (codeDebug) console.log("inlineCompletionText");
      if (codeDebug) console.log(inlineCompletionText);
      startWithStoryText +=  (startWithStoryText ? "\n\n" : "") + inlineCompletionText; //getStoryPrefixData("inlineCompletionText")
      if (codeDebug) console.log(":::: startWithStoryText - AFTER::::");
      if (codeDebug) console.log(startWithStoryText);
    } else {
      if (codeDebug) console.log("inlineCompletionText - else");
      startWithStoryText += "\n\n"; // getStoryPrefixData("else")
    }
  }
  
  instructionStoryText = instructionStoryChunks.join("\n\n");
  
  window.processedStorySoFarText = instructionStoryText.trim(); // global, because it's used by sharedInstructionPrefix
  if (codeDebug) console.log("continueWithAction: " + continueWithAction);
  let isFrenchUiTask = getUiLanguage() === "fr";
  if(continueWithAction) {
    window.taskPrompt = (isFrenchUiTask ? consequencesOfActionTaskInstructionFr : consequencesOfActionTaskInstruction).evaluateItem;
  } else {
    window.taskPrompt = (isFrenchUiTask ? continueWithoutActionTaskInstructionFr : continueWithoutActionTaskInstruction).evaluateItem;
  }
  if (window.continueMode === "inline") {
    let storyEnd = storySoFarEl.value.trim().slice(-2);
    if (storyEnd === ' "') {
      if (codeDebug) console.log("found dialog");
      window.taskPrompt += isFrenchUiTask ? "\nTermine la réplique de dialogue en cours. Continue le texte à l'intérieur des guillemets et termine par un guillemet fermant. Limite la réponse à 3 phrases maximum. Un seul paragraphe. Aucun saut de ligne." : "\nFinish the current line of dialogue. Continue the text inside the quotation marks and end with a closing quote. Limit the response to a maximum of 3 sentences. Use a single paragraph only. No line breaks.";
    } else {
      window.taskPrompt += isFrenchUiTask ? "Crée de nouvelles phrases pour le paragraphe en cours. Aucun saut de ligne, un seul paragraphe, 3 phrases maximum." : "Create new sentences for the current paragraph. no linebreaks and Keep it in a single paragraph, max 3 sentences.";
      // window.taskPrompt += "\nFinish the current line of dialogue without starting a new line or adding a line break. Use a single paragraph only and ensure the text flows directly from the previous sentence.";
    }
  } 
  window.taskPrompt += "\n" + getPerspectiveRule() + "\n</instructions>"; // since sharedInstructionPrefix adds <instruction> at the start of the shared instructions to help separate all the instructions from the story text
  // v2.0.0: no English langLine append — French stories use the full French prompt set selected above.
  console.log("Finished taskPrompt");
  console.log(window.taskPrompt);
  window.storyTextBeforeLastGeneration = storySoFarEl.value;
  
  if(hasActualStoryContent()) {
    if (codeDebug) console.log("Continuing story");
    if (codeDebug) console.log("StopSequence: " + window.continueMode);    
    
    window.lastGenerationStreamObj = ai({
      instruction: () => {
        let lines = [];
        lines.push(isFrenchUiTask ? sharedInstructionPrefixFr.evaluateItem : sharedInstructionPrefix.evaluateItem);
        lines.push(window.taskPrompt);

        return lines.join("\n").trim().replace(/<instructions>\n+/, "<instructions>\n");
      },
      startWith: () => {
        if(storySoFarEl.value.trim() === "") {if (codeDebug) console.log("story empty?"); return "";}
        return startWithStoryText;
      },
      // CAUTION: note to self: if you change the stop sequence, ensure that the onChunk new-line removal stuff still makes sense
      stopSequences: window.continueMode === "inline" ? ["\n\n", "\n# Ambient Outro", "\n## Ambient Outro", "\n# Ambient outro"] : ["\n# Ambient Outro", "\n## Ambient Outro", "\n# Ambient outro"],
      onStart: generationEventHandlers.onStart,
      onChunk: generationEventHandlers.onChunk,
      onFinish: generationEventHandlers.onFinish,
    }); // we put it into a 'global' variable so that we can use it in the 'onclick' of the stop button to stop the text generation
  } else {
    if (codeDebug) console.log("Writing new story")
    let isFrenchUi = getUiLanguage() === "fr";
    let storyStartWith = isFrenchUi ? "Tu" : "You";
    storySoFarEl.value = storySoFarEl.value.trim();
    if (storySoFarEl.value.trim().endsWith(">")) {storySoFarEl.value += "\n"};
    let perspective = storyPerspectiveSelectEl.value || "first";
    if (perspective === "first") {storyStartWith = isFrenchUi ? "Je" : "I"};
    if (perspective === "third") {storyStartWith = isFrenchUi ? "" : "They"}; // fr third person: il/elle depends on the character, so let the model choose the pronoun itself
    window.includeStartWithInOutput = true;
    let openingInstruction = isFrenchUi ? `Écris le paragraphe d'ouverture d'un jeu de rôle d'aventure textuel d'après cette instruction ou idée du joueur : « ${storyOverviewEl.value.trim() || "Quelque chose d'inhabituel et de fun"} »\n${getCombinedStoryBibleText()}\nÉcris un seul paragraphe. C'est seulement le paragraphe d'ouverture — le *début* de l'histoire, alors ne progresse pas trop vite. Évite les formulations embarrassantes ou excessivement grandiloquentes. Commence dans une situation précise et concrète, éventuellement avec un dialogue de personnage. Ne révèle pas encore les détails clés de l'histoire.${Math.random() < 0.5 ? " Inclus quelques dialogues de personnages." : ""}${getSelectedWritingStyleInstruction() ? "\n" + getSelectedWritingStyleInstruction() : ""}\n${getPerspectiveRule()}\n${buildStoryDrivePrompt()}\n${getSimPrompt()}\n${getBecomingPrompt()}${getNpcTraitsPrompt() ? "\n" + getNpcTraitsPrompt() : ""}\nN'utilise aucun mot anglais ni aucun pseudo-mot français dérivé de l'anglais : écris en français idiomatique.` : `Write the opening paragraph of a text adventure RPG based on this instruction/idea by the player: "${storyOverviewEl.value.trim() || "Something unusual and fun"}"\n${getCombinedStoryBibleText()}\nWrite one paragraph only. This is just the opening paragraph - the *start* of the story, so don't progress too quickly. Avoid cringe/overly grandiose phrasing. Start in a specific/concrete situation, perhaps with some character dialogue. Don't reveal key story details yet.${Math.random() < 0.5 ? " Include some character dialogue." : ""}${getSelectedWritingStyleInstruction() ? "\n" + getSelectedWritingStyleInstruction() : ""}\n${getPerspectiveRule()}\n${buildStoryDrivePrompt()}\n${getSimPrompt()}\n${getBecomingPrompt()}${getNpcTraitsPrompt() ? "\n" + getNpcTraitsPrompt() : ""}`;
    window.lastGenerationStreamObj = ai({
      instruction: openingInstruction,
      startWith: storyStartWith,
      stopSequences: ["\n"],
      onStart: generationEventHandlers.onStart,
      onChunk: generationEventHandlers.onChunk,
      onFinish: generationEventHandlers.onFinish,
    });
    window.lastGenerationStreamObj.then(() => {
      window.includeStartWithInOutput = false;
    });
  }

  loaderEl.innerHTML = icon("cog spin");
  // loaderEl.innerHTML = window.lastGenerationStreamObj.loadingIndicatorHtml; 
  
  let data = await window.lastGenerationStreamObj;
  
  loaderEl.innerHTML = ""; 
  
  window.currentlyGenerating = false;
  
  if(localStorage.generateCount === undefined || isNaN(Number(localStorage.generateCount))) localStorage.generateCount = "0";
  localStorage.generateCount = Number(localStorage.generateCount) + 1;
  updateLastParagraphButtonsDisplayIfNeeded();
  
  if(data.stopReason !== "error" && !window.userClickedStop) {
    enableRatingButtons();
  }
  
  if(/, a stark reminder of [^.]{0, 20}\.$/.test(storySoFarEl.value.slice(-2000).trim())) {
    storySoFarEl.value = storySoFarEl.value.trim().replace(/, a stark reminder of [^.]{1,40}\.$/, ".");
  }
  
  continueTextBtn.disabled = false;
  continueTextBtn.style.visibility = "visible";
  storySoFarEl.spellcheck = true;
  
  let generateCount = Number(localStorage.generateCount);
  if(generateCount > 20 && !localStorage.haveUsedTabToContinueMessage) {
    let isTouchScreen = false;
    try { isTouchScreen = window.matchMedia("(pointer: coarse)").matches; } catch(e) { console.error(e); }
    if(window.innerWidth > window.innerHeight && !isTouchScreen) {
      continueTextBtnTabLabel.style.display = "";
    }
  }
  if(generateCount > 5) subtitleEl.style.display = "none";
  console.log("contiueStory : END")
}

function updateLastParagraphButtonsDisplayIfNeeded() {
  let generateCount = Number(localStorage.generateCount); 
  if(generateCount > 2) {
    rateLastMessageCtn.style.display = "inline-block";
    deleteLastBtn.innerHTML = `${icon("trash","color:var(--danger)")}`;
    // deleteLastBtn.style.minWidth = "3rem";
    regenLastBtn.innerHTML = `${icon("arrows-rotate","color:var(--info);")}`;
    // regenLastBtn.style.minWidth = "3rem";
  }
}

function updateButtonsDisplay() {
  if(storySoFarEl.value.trim() === "") {
    bottomButtonsCtn.style.display = "none";
  } else {
    bottomButtonsCtn.style.display = "flex";
    generateBtn.textContent = uiT("gen.continueStory"); // Game Mode removed in v1.9.0
  }
  if(isBibleBusy()) updateStorySubmitLock();
  try { updateLifeHud(); } catch(e) { console.error(e); }
}

function hasActualStoryContent() {
  let content = storySoFarEl.value.trim();
  // v2.3.0: markers no longer live in the text (they used to be the only
  // possible content of an otherwise empty story), so non-empty is enough.
  return content.length > 0;
}

function deleteLastParagraph() {
  if (codeDebug) console.log("deleteLastParagraph");
  if(window.currentlyGenerating || window.currentBibleGeneration) { alert(uiT("bible.busy")); return; }
  syncOpenBiblePage();
  let state = {...saveBibleState(), drive: simClone(getStoryDrive())}, storyId = window.currentStoryId;
  window.storyTextBeforeLastParagraphDelete = storySoFarEl.value;
  if(window.storyTextBeforeLastGeneration) window.storyTextBeforeLastGeneration_beforeParagraphDelete = window.storyTextBeforeLastGeneration;
  window.storyTextBeforeLastGeneration = null;
  let textBeforeDeleteForCursorClamp = storySoFarEl.value;
  antiAntiLayoutJank(() => { storySoFarEl.value=storySoFarEl.value.trim().split('\n\n').slice(0, -1).join('\n\n'); storySoFarEl.scrollTop=storySoFarEl.scrollHeight; });
  // If the bible had read this paragraph, that reading is cancelled. "Undo" puts everything back;
  // else the text that remains is read again, once the undo button is gone.
  let undone = undoBibleReadingBeyond(textBeforeDeleteForCursorClamp, storySoFarEl.value.length);
  window.simPendingBeforeDelete = getLifeSim().pending;
  getLifeSim().pending = null;
  window.bibleStateBeforeParagraphDelete = {...state, undone, kept: storySoFarEl.value};
  window.bibleCursorsBeforeParagraphDelete = undone ? null : cloneBibleCursors(window.currentBibleCursors);
  try { clampBibleCursorsAfterTruncation(textBeforeDeleteForCursorClamp, storySoFarEl.value); } catch(e) { console.error(e); }
  requestSaveCurrentStory({immediate:true});
  // show undo button for a few seconds:
  undoDeleteLastParagraphCtn.style.display = "";
  clearTimeout(window.undoDeleteButtonHideTimeout);
  window.undoDeleteButtonHideTimeout = setTimeout(() => {
    undoDeleteLastParagraphCtn.style.display = "none";
    if(window.currentStoryId === storyId) readRemainingStory();
  }, 1000*4);
}
  
function undoDeleteLastParagraph() {
  if(window.storyTextBeforeLastParagraphDelete) {
    clearTimeout(window.undoDeleteButtonHideTimeout);
    let state = window.bibleStateBeforeParagraphDelete;
    if(state?.kept !== storySoFarEl.value) state = null; // the story went on meanwhile
    antiAntiLayoutJank(() => storySoFarEl.value = window.storyTextBeforeLastParagraphDelete);
    if(window.storyTextBeforeLastGeneration_beforeParagraphDelete) window.storyTextBeforeLastGeneration = window.storyTextBeforeLastGeneration_beforeParagraphDelete;
    window.storyTextBeforeLastGeneration_beforeParagraphDelete = null;
    try { if(window.bibleCursorsBeforeParagraphDelete) window.currentBibleCursors = cloneBibleCursors(window.bibleCursorsBeforeParagraphDelete); } catch(e) { console.error(e); }
    window.bibleCursorsBeforeParagraphDelete = null;
    window.bibleStateBeforeParagraphDelete = null;
    if(state?.undone) {
      restoreBibleState(state);
      showBiblePagesAfterChange();
    }
    if(state?.drive) { window.currentStoryDrive = state.drive; updateStoryDriveUI(); }
    getLifeSim().pending = window.simPendingBeforeDelete || null;
    requestSaveCurrentStory({immediate:true});
    undoDeleteLastParagraphCtn.style.display = "none";
    readRemainingStory();
  } else {
    console.error("??? should not have been able to click delete button.");
  }
}
  
function antiAntiLayoutJank(fn) { // due to browser's built-in anti-scroll-jank algorithm which sometimes has bad heuristics - i.e. forcibly scrolls whole page to keep textarea text in same position, despite that not being what we want
  let prevPageScrollTop = document.scrollingElement.scrollTop; // record page scroll position
  fn();
  document.scrollingElement.scrollTop = prevPageScrollTop; // restore page scroll position
}

function generateWhatHappensNextIdeas(regen) {
  if (codeDebug) console.log("generateWhatHappensNextIdeas");
  if(whatHappensNextSuggestionsCtn.innerHTML && !regen) {
    generateWhatHappensNextIdeasBtn.innerHTML = icon("lightbulb","color:#ffe070;");
    whatHappensNextSuggestionsCtn.style.display = "";
    generateWhatHappensNextIdeasBtn.disabled = false;
    return;
  }
  whatHappensNextSuggestionsCtn.style.display = "";
  generateWhatHappensNextIdeasBtn.disabled = true;
  generateWhatHappensNextIdeasBtn.innerHTML = [icon("cog spin")];
  let textSoFar = "";
  let pendingObj = ai({
    instruction: (getUiLanguage() === "fr" ? whatHappensNextInstructionFr : whatHappensNextInstruction).evaluateItem,
    startWith: uiT("whn.ideasStartWith"),
    onChunk: (data) => {
      textSoFar += data.textChunk;
      if(!data.isFromStartWith) {
        whatHappensNextSuggestionsCtn.innerHTML = textSoFar.replace(/\n+/g, "\n\n");

      }
    },
    onFinish: () => {
      let existingInstruction = (window.whatHappensNextSuggestionsRegenInstructions || "").trim().replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      
      let html = textSoFar.trim().split("\n").filter(l => /^[0-9]+\./.test(l.trim())).map(l => l.replace(/^[0-9]+\./g, "").trim()).map(ideaText => {
        let ideaTextEscaped = ideaText.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        return `<div style="border:1px solid gray; margin:0.25rem; display:flex; padding:0.25rem; border-radius:3px;">
          <div style="padding:0.05rem;">${ideaTextEscaped}</div>
          <button data-idea="${ideaTextEscaped}" onclick="whatHappensNextEl.value=this.dataset.idea; whatHappensNextSuggestionsCtn.style.display='none';">${uiT("whn.useBtn")}</button>
        </div>`;
      }).join("");
      
      html = `<div style="max-height: min(90vh, 600px); overflow: auto ">${html}</div>`;
      html += `<div style="display:flex; margin:0.25rem;"><input value="${existingInstruction}" oninput="window.whatHappensNextSuggestionsRegenInstructions=this.value" placeholder="${uiT("whn.ideasRegenPh")}" style="flex-grow: 1;"><button style="margin-left: 0.25rem;" onclick="generateWhatHappensNextIdeas(true)">${uiT("whn.regenBtn")}</button></div>`;
      
      whatHappensNextSuggestionsCtn.innerHTML = html;
      generateWhatHappensNextIdeasBtn.disabled = false;
      generateWhatHappensNextIdeasBtn.innerHTML = icon("lightbulb","color:#ffe070;");
    },
  });
  whatHappensNextSuggestionsCtn.innerHTML = [icon("cog spin")];
}

function resetRatingButtons() {
  rateLastMessageBadBtn.disabled = true;
  rateLastMessageGoodBtn.disabled = true;
  rateLastMessageBadBtn.style.opacity = 1;
  rateLastMessageGoodBtn.style.opacity = 1;
}
  
function enableRatingButtons() {
  rateLastMessageBadBtn.disabled = false;
  rateLastMessageGoodBtn.disabled = false;
}
  
async function rateLastMessage(rating) {
  if(!window.lastGenerationStreamObj) return;
  
  if(!localStorage.knowsHowRatingsWork) {
    if(!confirm(uiT("rating.confirm"))) return;
    localStorage.knowsHowRatingsWork = "1";
  }
  
  let score = rating==="good" ? 1 : 0;
  rateLastMessageBadBtn.disabled = true;
  rateLastMessageGoodBtn.disabled = true;
  if(rating === "good") {
    rateLastMessageBadBtn.style.opacity = 0.2;
  } else {
    rateLastMessageGoodBtn.style.opacity = 0.2;
  }
  
  if(!window.recentRatingReasonCounts) window.recentRatingReasonCounts = {};
  let reasonCountEntries = Object.entries(window.recentRatingReasonCounts).sort((a,b) => b[1]-a[1]);
  if(reasonCountEntries.length > 10) reasonCountEntries = reasonCountEntries.slice(0, 10);
  window.recentRatingReasonCounts = Object.fromEntries(reasonCountEntries);
  recentRatingReasonsDataList.innerHTML =  reasonCountEntries.map(e => `<option value="${e[0].replace(/</g, "&lt;").replace(/"/g, "&quot;")}"></option>`).join("");
  
  let reasonResolver;
  let reasonFinishPromise = new Promise(r => reasonResolver=r);
  ratingReasonEl.value = "";
  ratingReasonCtn.style.display = "";
  ratingReasonEl.focus();
  await new Promise(r => setTimeout(r, 100));
  
  // if they click anywhere other than the reason input, then we resolve with the current contents of the reason box
  function windowClickHandler(event) {
    if(!ratingReasonCtn.contains(event.target)) {
      reasonResolver(ratingReasonEl.value);
    }
  }
  window.addEventListener("click", windowClickHandler);
  
  // if they press enter, then we resolve too
  function enterKeydownHandler(event) {
    if(event.key === 'Enter') {
      reasonResolver(ratingReasonEl.value);
    }
  }
  ratingReasonEl.addEventListener("keydown", enterKeydownHandler);
  
  let reason = await reasonFinishPromise;
  if(reason.length < 100) window.recentRatingReasonCounts[reason] = (window.recentRatingReasonCounts[reason] || 0) + 1;
  
  ratingReasonCtn.style.display = 'none';
  window.removeEventListener("click", windowClickHandler);
  ratingReasonEl.removeEventListener("keydown", enterKeydownHandler);
  window.lastGenerationStreamObj.submitUserRating({score, reason});
}

// Story Bible / Info Tracker

// This defines the function
function initStoryObserver() {
  if (!window.MutationObserver) return;
  
  const observer = new MutationObserver((mutations) => {
    // Logic for when the story changes
    let content = storySoFarEl.value?.trim() || "";
    if (content.length === 0) {
      generateBtn.textContent = uiT("gen.newStory");
    }
  });

  observer.observe(storySoFarEl, { 
    attributes: true, 
    childList: true, 
    characterData: true, 
    subtree: true 
  });
}
