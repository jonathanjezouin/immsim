// Background summaries of long stories.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function getMessagesWithSummaryReplacements(text, opts) {
  if(!opts) opts = {};
  const minimumMessageLevel = opts.minimumMessageLevel || 0; // used by the summarization process.
  
  let messages = text.split("\n\n").map(m => m.trim()).filter(m => m);
  let messagesWithSummaryReplacements = [];
  let highestLevelSeen = 0;
  
  // it's we go backwards through the messages, and only 'collect' a message if its level is not below the highest level we've seen so far. it makes sense if you think about it for a bit.
  // said another way, we go from the end of the messages to the start while 'monotonically climbing' up a level whenever we hit a 'higher' message.
  while(messages.length > 0) {
    let m = messages.pop();
    let level = Number((m.match(/SUMMARY\^([0-9]+):/)||[])[1] || 0);
    if(level < minimumMessageLevel) continue;
    if(level >= highestLevelSeen) {
      messagesWithSummaryReplacements.unshift(m);
      highestLevelSeen = level;
    }
  }
  return messagesWithSummaryReplacements;
}
  
function injectSummariesAndComputeNextSummariesInBackgroundIfNeeded() {
  if (codeDebug) console.log("injectSummariesAndComputeNextSummariesInBackgroundIfNeeded : START");
  // Make summaries per-story so they don't leak across story switching:
  let storyId = window.currentStoryId ?? (window.storyManager?.currentId ?? 0);
  if(!window.summariesReadyToInjectByStoryId) window.summariesReadyToInjectByStoryId = {};
  if(!window.summariesReadyToInjectByStoryId[storyId]) window.summariesReadyToInjectByStoryId[storyId] = [];
  if(!window.alreadyDoingSummaryByStoryId) window.alreadyDoingSummaryByStoryId = {};
  
  let summariesReadyToInject = window.summariesReadyToInjectByStoryId[storyId];
  
  // inject summaries if we have any:
  if(summariesReadyToInject.length > 0) {
    if (codeDebug) console.log("injectSummariesAndComputeNextSummariesInBackgroundIfNeeded : summariesReadyToInject > 0");
    // ensure logs are normalized so our message comparison checks work:
    let allMessagesOriginal = storySoFarEl.value.split(/\n{2,}/g).map(m => m.trim()).filter(m => m);
    let allMessagesNew = allMessagesOriginal.slice(0);
    for(let {summarizedMessages, lastMessageSummarizedIndex, summary, level} of summariesReadyToInject) {
      let lastSummarizedMessage = summarizedMessages[summarizedMessages.length-1];
      if(allMessagesOriginal[lastMessageSummarizedIndex] === lastSummarizedMessage) {
        allMessagesNew.splice(lastMessageSummarizedIndex + 1, 0, `SUMMARY^${level}: ${summary}`);
      } else {
        console.warn("Content of last-summmarized-message doesn't match content of message at lastMessageSummarizedIndex. Safe to ignore this warning if logs have been edited since last 'send' button click. This summary will simply be discarded and we'll compute a new one with the up-to-date story text.");
      }
    }
    if (codeDebug) console.log("injectSummariesAndComputeNextSummariesInBackgroundIfNeeded : Join");
    storySoFarEl.value = allMessagesNew.join("\n\n");
    window.summariesReadyToInjectByStoryId[storyId] = [];
    summariesReadyToInject = window.summariesReadyToInjectByStoryId[storyId];
  }
  
  const { countTokens, idealMaxContextTokens } = ai({getMetaObject:true});
  
  const contextLengthToIdeallyStayUnder = getStoryTokenRoom(idealMaxContextTokens, countTokens); // the rest of the prompt counts too
  const numCharsToSummarizeAtATime = 1500; // don't make this bigger without testing
  
  // must get text synchronously, since storySoFarEl can be temporarily ablated during streaming for rendering performance.
  const storySoFarElText = storySoFarEl.value;
  const messagesWithSummaryReplacements = getMessagesWithSummaryReplacements(storySoFarElText);
  
  let currentlyUsedContextLength = countTokens(messagesWithSummaryReplacements.join("\n\n"));
  if(currentlyUsedContextLength < contextLengthToIdeallyStayUnder) {
    if (codeDebug) console.log(`Summarization not needed. currentlyUsedContextLength=${currentlyUsedContextLength} which is less than ${contextLengthToIdeallyStayUnder}`);
    return;
  }
      
  // compute next summary in background if needed:
  (async function() {
    let thisStoryId = storyId;
    if(window.alreadyDoingSummaryByStoryId[thisStoryId]) return;
    try {
      window.alreadyDoingSummaryByStoryId[thisStoryId] = true;
      
      const allMessageObjs = storySoFarElText.split(/\n{2,}/).map(m => m.trim()).filter(m => m).map((text, i) => {
        return {
          text,
          index: i,
          level: Number((text.match(/SUMMARY\^([0-9]+):/)||[])[1] || 0)
        };
      });
      
      let summaryLevelToMessageBlocks = new Map();
      let summaryLevelBeingProcessed = 1;
      while(1) {
        const thisLevelAndPreviousLevelMessageObjs = allMessageObjs.filter(m => m.level === summaryLevelBeingProcessed || m.level === summaryLevelBeingProcessed-1);
        
        if(thisLevelAndPreviousLevelMessageObjs.length === 0) {
          if (codeDebug) console.log("Finished creating summaryLevelToMessageBlocks.");
          break;
        }
        
        // The latest paragraphs are never summarized: the AI writes from them.
        if(summaryLevelBeingProcessed === 1) while(thisLevelAndPreviousLevelMessageObjs.at(-1)?.level === 0 && thisLevelAndPreviousLevelMessageObjs.at(-1).index >= allMessageObjs.length - 10) thisLevelAndPreviousLevelMessageObjs.pop();

        const blocks = [];
        let currentBlock = [];
        currentBlock.globalMessageIndices = [];
        for(let m of thisLevelAndPreviousLevelMessageObjs) {
          currentBlock.push(m.text);
          currentBlock.globalMessageIndices.push(m.index);
          if(m.level === summaryLevelBeingProcessed) {
            blocks.push(currentBlock);
            currentBlock = [];
            currentBlock.globalMessageIndices = [];
          }
        }
        if(summaryLevelBeingProcessed === 1 && currentBlock.length === 0) {
          console.warn("final block for summaryLevel==1 should have messages? if it doesn't, then we're maybe summarizing too close to the end of the story text?");
        }
        blocks.push(currentBlock);
        summaryLevelToMessageBlocks.set(summaryLevelBeingProcessed, blocks);
        
        summaryLevelBeingProcessed++;
      }
      
      const summaryLevelBlockEntries = [...summaryLevelToMessageBlocks.entries()].sort((a,b) => a[0]-b[0]);
      for(let [summaryLevel, blocks] of summaryLevelBlockEntries) {
        // discard if story switched
        if((window.currentStoryId ?? window.storyManager?.currentId) !== thisStoryId) {
          if (codeDebug) console.log("Discarding summary work because story changed.");
          return;
        }
  
        let messagesToSummarizeFromFinalBlock = blocks[blocks.length-1];
        
        let numCharsInFinalBlock = messagesToSummarizeFromFinalBlock.reduce((a,v) => a+v.length, 0);
        if(numCharsInFinalBlock < numCharsToSummarizeAtATime) { 
          if (codeDebug) console.log(`summaryLevel=${summaryLevel} doesn't need summarizing yet. numCharsInFinalBlock=${numCharsInFinalBlock}`);
          continue;
        }
      
        while(1) {
          if(messagesToSummarizeFromFinalBlock.length <= 2) break;
          let numChars = messagesToSummarizeFromFinalBlock.reduce((a,v) => a+v.length, 0);
          if(numChars < numCharsToSummarizeAtATime) break;
          
          if(numChars > numCharsToSummarizeAtATime*10) {
            let halfOfMessagesCount = Math.floor(messagesToSummarizeFromFinalBlock.length/2);
            for(let j = 0; j < halfOfMessagesCount; j++) {
              messagesToSummarizeFromFinalBlock.pop();
              messagesToSummarizeFromFinalBlock.globalMessageIndices.pop();
            }
          } else {
            messagesToSummarizeFromFinalBlock.pop();
            messagesToSummarizeFromFinalBlock.globalMessageIndices.pop();
          }
        }
  
        if(messagesToSummarizeFromFinalBlock.length === 0) {
          console.error("No messages to summarize??");
          continue;
        }
  
        // ensure per-story summariesReadyToInject exists
        if(!window.summariesReadyToInjectByStoryId[thisStoryId]) window.summariesReadyToInjectByStoryId[thisStoryId] = [];
  
        let existingSummary = window.summariesReadyToInjectByStoryId[thisStoryId].filter(s => s.summarizedMessages.join("\n\n") === messagesToSummarizeFromFinalBlock.join("\n\n"))[0];
        if(existingSummary) {
          console.error("Existing summary hasn't been injected yet?? Should have happened before this code ran.");
          return;
        }
        
        let lastMessageSummarizedIndex = messagesToSummarizeFromFinalBlock.globalMessageIndices[messagesToSummarizeFromFinalBlock.length-1];
        if(messagesToSummarizeFromFinalBlock.globalMessageIndices.length !== messagesToSummarizeFromFinalBlock.length) { console.error("should be one index per message"); return; }
        
        let exampleBlocksForStartWith = blocks.slice(-3, -1);
        let exampleBlockSummaries = exampleBlocksForStartWith.map(b => b[b.length-1]);
        
        let instructionSummaries = getMessagesWithSummaryReplacements(storySoFarElText, {minimumMessageLevel:summaryLevel});
        while(1) {
          if(instructionSummaries.length === 0) break;
          if(exampleBlockSummaries.includes(instructionSummaries[instructionSummaries.length-1])) {
            instructionSummaries.pop();
            continue;
          }
          break;
        }
        instructionSummaries = instructionSummaries.map(m => m.replace(/SUMMARY\^[0-9]+:/, "").trim());
        
        let startWithBlocks = exampleBlocksForStartWith.map((block) => ({messages:block.slice(0, -1), summary:block.slice(-1)[0]}));
        startWithBlocks.push({messages:messagesToSummarizeFromFinalBlock, summary:""});
        
        if(messagesToSummarizeFromFinalBlock.join("\n").replaceAll(`SUMMARY^${summaryLevel-1}:`, "").includes("SUMMARY^")) {
          console.error("Should have only been summaryLevel-1 summaries in messagesToSummarizeText. messagesToSummarizeFromFinalBlock:", messagesToSummarizeFromFinalBlock);
        }
        
        let startWith = startWithBlocks.map(({messages, summary}, blockI) => {
          let letterLabel = "";
          if(blockI===0) letterLabel = "[A]";
          if(blockI===1) letterLabel = "[B]";
          if(blockI===2) letterLabel = "[C]";
  
          let messagesText = messages.map((message, mi) => {
            message = message.replace(`SUMMARY\^${summaryLevel-1}:`, "").replace(`SUMMARY\^${summaryLevel}:`, "").replace(/\n/g, " ").trim();
            return `${summaryLevel === 1 ? `(${mi+1}) ` : ""}${message}`;
          }).join(" ");
          
          summary = summary.replace(`SUMMARY\^${summaryLevel-1}:`, "").replace(`SUMMARY\^${summaryLevel}:`, "").replace(/\n/g, " ").trim();
  
          return `>>> FULL TEXT of ${letterLabel}: ${messagesText}\n>>> SUMMARY of ${letterLabel}: ${summary}`;
        }).join("\n---\n");
        
        startWith = startWith.trim();
        startWith = startWith.trim().slice(0, -1) + (getUiLanguage() === "fr" ? " (phrases complètes, naturelles et lisibles, avec une grammaire correcte) :" : " (full, natural, readable sentences with correct grammar):");
  
        window.summaryMessagesForInstruction = instructionSummaries.length > 0 ? instructionSummaries : ["(None.)"];
        let instruction = (getUiLanguage() === "fr" ? summaryPromptInstructionFr : summaryPromptInstruction).evaluateItem;
        window.summaryMessagesForInstruction = null;
  
        let promptOptions = {
          instruction,
          startWith,
          stopSequences: ["\n\n", "\n---", ">>> FULL TEXT", "FULL TEXT"],
        };
  
        // discard if story switched just before LLM call
        if((window.currentStoryId ?? window.storyManager?.currentId) !== thisStoryId) return;
  
        let data = await ai(promptOptions);
        if(data.stopReason === "error") continue;
        
        let summary = data.generatedText.trim().replace(/\n+/g, " ").trim().replace(/---$/, "").replace(">>> FULL TEXT", "").replace("FULL TEXT", "").trim();
        if(!summary.trim() || (instructionSummaries[instructionSummaries.length-1] || "").trim() === summary.trim()) {
          console.warn("AI copied previous summary or gave blank summary. Skipping this summary level for this 'round'. Summary:", summary);
          continue;
        }
  
        if(summary.split(summary.slice(-30)).length > 5) {
          console.warn("Repeition detected within summary. Fixing...");
          let result = await ai({
            instruction: [
              getUiLanguage() === "fr" ? `L'extrait de résumé d'histoire suivant, montré dans <story_summary_snippet>...</story_summary_snippet>, contient-il une répétition erronée ou inutile ? Si oui, réponds avec le texte corrigé, sans répétition, dans <fixed_story_summary_snippet>...</fixed_story_summary_snippet>. Si le texte est correct, réponds simplement par exactement 'no_repetition', et rien d'autre.` : `Does the following story summary snippet shown within <story_summary_snippet>...</story_summary_snippet> include erroneous/unnecessary repetition? If so, respond with fixed, repetition-free text within <fixed_story_summary_snippet>...</fixed_story_summary_snippet>. If the text is fine, then just respond with exactly 'no_repetition', and nothing more.`,
              ``,
              `<story_summary_snippet>`,
              `${summary}`,
              `</story_summary_snippet>`,
              ``,
              getUiLanguage() === "fr" ? `Ta réponse doit être soit 'no_repetition', soit commencer par <fixed_story_summary_snippet> et donner le résumé corrigé, sans répétition, en français, puis se terminer par </fixed_story_summary_snippet>. N'hésite pas à répondre simplement 'no_repetition' s'il n'y a pas de répétition. N'ajoute aucun commentaire supplémentaire.` : `Your response should either be 'no_repetition' or start with <fixed_story_summary_snippet> and give the repetition-free summary, and then end with </fixed_story_summary_snippet>. Feel free to just respond with 'no_repetition' if there's no repetition. Don't add any extra commentary.`,
            ].join("\n"),
            stopSequences: ["</fixed_story_summary_snippet>"],
          });
          if(result.stopReason === "error") continue;
          let fixedSummary = result.generatedText.match(/<fixed_story_summary_snippet>(.+)<\/fixed_story_summary_snippet>/s)?.[1].trim();
          if(fixedSummary) summary = fixedSummary;
        }
        
        // discard if story switched before committing summary
        if((window.currentStoryId ?? window.storyManager?.currentId) !== thisStoryId) {
          if (codeDebug) console.log("Discarding computed summary because story changed.");
          return;
        }
        
        window.summariesReadyToInjectByStoryId[thisStoryId].push({summarizedMessages:messagesToSummarizeFromFinalBlock, lastMessageSummarizedIndex, summary, level:summaryLevel});
      }
    } catch(e) {
      console.error(e);
    } finally {
      window.alreadyDoingSummaryByStoryId[thisStoryId] = false;
    }
  })();
}
