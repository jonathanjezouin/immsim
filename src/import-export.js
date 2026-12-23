// Loading a story into the page, import, export, shared links.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function loadChatDataIntoInputAreas(data) {
  if (codeDebug) console.log("loadChatDataIntoInputAreas : START");
  if (codeDebug) console.log(data);
  try { clearBibleViewHighlight(); } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }
  window.bibleUpdateEpoch = (window.bibleUpdateEpoch ?? 0) + 1;
  // this function accepts a data object, or if it's not specified then it loads from storyManager.currentData (if present)
  if(!data) {
    try {
      if(window.storyManager && window.storyManager.currentData) data = window.storyManager.currentData;
    } catch(e) { console.error(e); }
  }
  if(!data) data = getBlankStoryData();
  data = normalizeStoryData(data);
  
  window.loadingStoryInProgress = true;
  storyOverviewEl.value = data.storyOverview || "";
  storySoFarEl.value = data.storySoFar || "";
  whatHappensNextEl.value = data.whatHappensNext || "";  
  storyArcInstructionEl.value = data.storyArcInstruction || "";
  // // RESPONSE STYLE:
  storyWritingStyleSelectEl.value = data.storyWritingStyle || "default";
  storyCustomWritingStyleCtn.hidden = data.storyWritingStyle !== "custom";
  storyWritingStyleResponseInputEl.value = data.storyWritingStyleResponseInput || "";
  storyWritingStyleCustomInputEl.value = data.storyWritingStyleCustomInput || "";
  storyPerspectiveSelectEl.value = data.storyPerspective || "first"; // v1.9.0 default: first person
  difficultyModeEl.value = data.difficultyMode || "realistic"; // v1.9.0 default: realistic
  storyWritingLengthEl.value = data.storyWritingLength || "1";
  setParagraphLimitSelectValue(data.paragraphLimit);
  localStorage.shortcutButtons = JSON.stringify(data.shortcutButtons || []);
  localStorage.welcomeComplete = data.welcomeComplete || "";
  try { applyMediaSettingsFromStoryData(data); } catch(e) { console.error(e); }
  try { applyThemeSettingsFromStoryData(data); } catch(e) { console.error(e); }
  try { applyNotebookSettingsFromStoryData(data); } catch(e) { console.error(e); }
  window.loadingStoryInProgress = false;

  try { deleteWhatHappensNextBtn.hidden = !whatHappensNextEl.value.trim(); } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }
  
  topStuffEl.style.display = localStorage.welcomeComplete ? "none" : "";
  
  if(storySoFarEl.value.trim() || Number(localStorage.generateCount||0) > 1) {
    storyBeginBtn.hidden = true;
    storyGenerationAreaEl.hidden = false;
    storyBeginOptionsCtn.hidden = true;
    toggleOverviewVisibilityEl.hidden = false;
    updateBackgroundVisual(false);
  } else {
    // if truly empty, allow begin button
    // (no-op: existing layout already shows it by default)
  }

  {
    // For long stories, this can take a while, so we time it:
    let t = performance.now();
    storySoFarEl.scrollTop = storySoFarEl.scrollHeight; // scroll to the bottom of the current story
    window.storySoFarElInitialRenderTime = performance.now()-t;
    if (codeDebug) console.log("storySoFarElInitialRenderTime:", window.storySoFarElInitialRenderTime);
  }
  
  window.bibleEnabled = data.bibleEnabled !== false;
  try { if(typeof storyBibleSendToAiCheckBox !== "undefined") storyBibleSendToAiCheckBox.checked = window.bibleEnabled !== false; } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }
  try { window.currentStoryDrive = data.storyDrive || null; window.storyDriveRevealed = false; window.lastStoryDriveJudgedKey = ""; } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }
  try { window.currentBibleCursors = normalizeBibleCursors(data.bibleCursors || {}, data.storySoFar || ""); } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); window.currentBibleCursors = {}; }
  window.lastBibleReading = normalizeBibleReading(data.bibleLastReading);
  window.currentBibleTrackers = normalizeBibleTrackers(data.bibleTrackers);
  window.currentTrackerSuggestions = normalizeTrackerSuggestions(data.trackerSuggestions);
  setCurrentLifeSim(data.lifeSim);
  window.trackersStoryEpoch = (window.trackersStoryEpoch || 0) + 1;
  window.bibleTrackersDraft = "";
  updateTrackersBadge();
  for(let title of getBibleSectionTitles()) localStorage[getBibleAutoKey(title)] = data["storyBibleAuto_" + title.slice(1, -1)] || "";
  // v2.8.1: was `${icon(...)}` + localStorage.dieRoll || ... — with nothing stored
  // that evaluated to "<icon>undefined" (string concatenation wins over ||).
  let savedDieRoll = "";
  try { savedDieRoll = localStorage.dieRoll || ""; } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }
  diceRollBtn.innerHTML = `${icon("dice-d20")}` + (savedDieRoll ? " " + savedDieRoll : "");
  diceRollBtn.hidden = false; // fate rolls are always on
  
  updateButtonsDisplay();
  updateStoryHeaderVisibility();
  updateOverviewToggleText();
  checkOverlyLongFixedTokens();
  renderNotepadTabs();
  try { convertOldSimStory(); } catch(e) { console.error(e); }
  try { updateLifeHud(); } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }
  try { updateBibleQuickBar(); } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }
  try { updateStoryDriveUI(); } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }

  try { applySharedPresentation(data); } catch(e) { console.error(e); }
  try { if(window.updateUiLanguageGate) window.updateUiLanguageGate(); } catch(e) { logIgnoredError(e, "loadChatDataIntoInputAreas"); }
}
  
function captureDefaultTitleAndSubtitle() {
  if(typeof topStuffEl === "undefined") return;
  if(window.defaultPageTitleText === undefined) {
    let h1 = topStuffEl.querySelector("h1");
    let subtitle = document.getElementById("subtitleEl");
    window.defaultPageTitleText = h1 ? h1.textContent : "";
    window.defaultSubtitleText = subtitle ? subtitle.textContent : "";
    window.defaultSubtitleDisplay = subtitle ? subtitle.style.display : "";
  }
}

function applySharedPresentation(data) {
  captureDefaultTitleAndSubtitle();
  let h1 = topStuffEl?.querySelector("h1");
  let subtitle = document.getElementById("subtitleEl");
  let shareIntroCtn = document.getElementById("shareIntroCtn");
  let intro = (data?.sharedIntroMessage || "").toString().trim();
  window.currentSharedIntroMessage = intro;
  let shareTitle = "";
  try {
    let entry = getMetaEntryById(window.storyManager?.currentId ?? window.currentStoryId);
    shareTitle = (entry?.title || "").toString().trim();
  } catch(e) { logIgnoredError(e, "applySharedPresentation"); }
  if(intro) {
    if(h1) h1.textContent = shareTitle || window.defaultPageTitleText || h1.textContent;
    if(shareIntroCtn) {
      shareIntroCtn.textContent = intro;
      shareIntroCtn.hidden = !intro;
    }
  } else {
    if(h1 && window.defaultPageTitleText !== undefined) h1.textContent = window.defaultPageTitleText;
    if(subtitle && window.defaultSubtitleText !== undefined) {
      subtitle.textContent = uiT("app.subtitle");
      subtitle.style.display = window.defaultSubtitleDisplay || "";
    }
    if(shareIntroCtn) {
      shareIntroCtn.textContent = "";
      shareIntroCtn.hidden = true;
    }
  }
}

async function loadDataFromUrlHash() {
  let success = false;
  if(!window.DecompressionStream) {
    alert(uiT("misc.shareLinksUnsupported"));
    return {success, error:"browser_compat"};
  }
  let proceed = await confirmAsync(uiT("misc.shareConfirm"));
  if(!proceed) {
    try { window.location.hash = ""; } catch(e) { logIgnoredError(e, "loadDataFromUrlHash"); }
    return {success:false, error:"loading_cancelled_by_user"};
  }
  
  let loadingModal = document.createElement('div');
  loadingModal.innerHTML = `<div style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background-color: rgba(0, 0, 0, 0.5); z-index: 9999; display: flex; justify-content: center; align-items: center;">
    <div style="padding: 20px; background-color: var(--box-color); border-radius: 8px;">
      ${uiT("misc.loadingStoryData")}
    </div>
  </div>`;
  loadingModal = loadingModal.firstElementChild;
  document.body.append(loadingModal);
  
  try {
    let hashText = window.location.hash.slice(1);
    if(!hashText.startsWith("data=")) {
      throw new Error("Invalid share URL.");
    }
    let fileUrl = hashText.replace(/^data=/, "");
    if(/^uup1(:|%3A)/.test(fileUrl)) {
      fileUrl = fileUrl.replace(/^uup1(:|%3A)/, "https://user.uploads.dev/file/");
    }
    let fetchOptions = {};
    if(window.AbortSignal && AbortSignal.timeout) fetchOptions.signal = AbortSignal.timeout(10000);
    let blob = await fetch(fileUrl, fetchOptions).then(res => res.ok ? res.blob() : null).catch(console.error);
    if(!blob) {
      loadingModal.remove();
      await confirmAsync(`It seems you've tried to load a share URL, but the file specified by the URL does not exist. If you believe it should exist, you can ask for help on the community forum, or check if the file has been quarantined:\n\nperchance.org/quarantined-files`, {hideCancel:true});
      return {success:false, error:"loading_cancelled_by_user"};
    }
    let text;
    if(fileUrl.endsWith(".gz")) {
      let decompressedBlob = await decompressBlobWithGzip(blob);
      text = await decompressedBlob.text();
    } else {
      text = await blob.text();
    }
    let data = JSON.parse(text);
    if(data.format === "perchance-ai-story-v1") {
      try {
        // Import as new story (safer than overwriting current story in multi-story world)
        let title = extractAndStripTitleFromImportedStoryData(data, "Imported story");
        await createNewStory({title, data:normalizeStoryData(data)});
        
        if (codeDebug) console.log("reqeusted urlhash? story")
      } catch(e) {
        alert(uiT("misc.importStorageFailed"));
        console.error(e);
      }
      success = true;
    } else {
      alert(uiT("misc.unknownFormat"));
    }
  } catch(e) {
    alert(uiT("misc.loadDataFailed", {msg: e.message}));
    console.error(e);
  }
  
  loadingModal.remove();
  return {success};
}
  
async function decompressBlobWithGzip(blob) {
  const ds = new DecompressionStream("gzip");
  const decompressedStream = blob.stream().pipeThrough(ds);
  return await new Response(decompressedStream).blob();
}

function mergeCustomMediaLists(listA, listB) {
  let map = new Map();
  for(let item of (listA || [])) {
    if(item && item.url) map.set(item.url, {url:item.url, title:item.title || "", emoji:item.emoji || ""});
  }
  for(let item of (listB || [])) {
    if(item && item.url && !map.has(item.url)) map.set(item.url, {url:item.url, title:item.title || "", emoji:item.emoji || ""});
  }
  return [...map.values()];
}

function getCurrentStoryData() {
  if (codeDebug) console.log("getCurrentStoryData : START");
  let combinedCustomBackgrounds = mergeCustomMediaLists(window.currentCustomBackgrounds || [], window.appCustomBackgrounds || []);
  let entry = getMetaEntryById(window.storyManager?.currentId);
  return {
    format: "perchance-ai-story-v1",
    title: (entry?.title || "").toString(),
    storyOverview: storyOverviewEl.value.trim(),
    storySoFar: storySoFarEl.value.trim(),
    whatHappensNext: whatHappensNextEl.value.trim(),
    paragraphLimit: getParagraphLimitFromSelect(),
    backgroundVisual: window.currentBackgroundVisual || "",
    customBackgrounds: combinedCustomBackgrounds,
    hideDefaultBackgrounds: !!window.hideDefaultBackgrounds,
    themeSettingsByScheme: normalizeThemeSettingsByScheme(getEffectiveThemeSettingsByScheme(), {allowNull:false}),
    notebook: normalizeNotebookData(window.currentStoryNotebookData),
    appNotebook: normalizeNotebookData(window.appNotebookData),
    sharedIntroMessage: window.currentSharedIntroMessage || "",
    storyWritingStyleResponseInput: storyWritingStyleResponseInputEl.value,
    storyWritingStyleCustomInput: storyWritingStyleCustomInputEl.value,
    bibleEnabled: window.bibleEnabled !== false,
    gameMode: "",
    storyNamingConventionSelect: "",
    storyDashesEnabled: false,
    ...getBibleAutoFields(t => localStorage[getBibleAutoKey(t)]),
    storyDiceEnabled: true,
    doNotSendStoryInputEnabled: false,
    toggleSendStoryInput: false,
    storyPerspective: storyPerspectiveSelectEl.value,
    difficultyMode: difficultyModeEl.value,
    storyWritingStyle: storyWritingStyleSelectEl.value,
    storyWritingLength: storyWritingLengthEl.value,
    storyGenreSelect: "",
    storySubGenreSelect: "",
    storyGenreInput: "",
    storySubGenreInput: "",
    welcomeComplete: localStorage.welcomeComplete,
    storyArcInstruction: storyArcInstructionEl.value,
    storyDrive: window.currentStoryDrive || null,
    bibleCursors: normalizeBibleCursors(window.currentBibleCursors, storySoFarEl.value.trim()),
    bibleLastReading: window.lastBibleReading || null,
    bibleTrackers: getBibleTrackers(),
    trackerSuggestions: getTrackerSuggestions(),
    lifeSim: getLifeSim(),
    shortcutButtons: JSON.parse(localStorage.shortcutButtons || "[]"),
  };
}
  
async function ensureCBOR() {
  if(window.CBOR) return window.CBOR;
  try {
    window.CBOR = await import("https://user.uploads.dev/file/4cc84b2c503aad595e5c6e9fffe24602.js").then(r => r.default);
  } catch(e) {
    console.error(e);
  }
  return window.CBOR;
}

async function ensureZipJs() {
  if(window.zipJs) return window.zipJs;
  window.zipJs = await import('https://esm.sh/@zip.js/zip.js@2.7.60');
  return window.zipJs;
}

function openImportModal() {
  if(typeof importModalEl === "undefined") return;
  importModalEl.hidden = false;
  if(typeof importUrlInputEl !== "undefined") importUrlInputEl.value = "";
  if(typeof importDropZone !== "undefined") importDropZone.classList.remove("dragOver");
}

function closeImportModal() {
  if(typeof importModalEl === "undefined") return;
  importModalEl.hidden = true;
}

function triggerImportFilePicker() {
  let input = document.createElement('input');
  input.type = 'file';
  input.accept = '.zip,.cbor,.gz,.json,application/zip,application/gzip,application/cbor,application/octet-stream,text/plain,application/json';
  input.onchange = async (event) => {
    let file = event.target.files[0];
    if(file) {
      try {
        await importStoriesFromBlob(file);
        closeImportModal();
      } catch(e) {
        console.error(e);
        alert(uiT("import.failed", {msg: e?.message || e}));
      }
    }
  };
  input.click();
}

async function importStoriesFromUrl() {
  if(typeof importUrlInputEl === "undefined") return;
  let raw = (importUrlInputEl.value || "").trim();
  if(!raw) { alert(uiT("misc.pasteUrl")); return; }
  let fileUrl = raw;
  if(fileUrl.includes("#data=")) fileUrl = fileUrl.split("#data=")[1];
  if(/^uup1(:|%3A)/.test(fileUrl)) {
    fileUrl = fileUrl.replace(/^uup1(:|%3A)/, "https://user.uploads.dev/file/");
  }
  try {
    let fetchOptions = {};
    if(window.AbortSignal && AbortSignal.timeout) fetchOptions.signal = AbortSignal.timeout(15000);
    let res = await fetch(fileUrl, fetchOptions);
    if(!res.ok) {
      alert(uiT("misc.loadUrlFailed", {status: res.status}));
      return;
    }
    let blob = await res.blob();
    await importStoriesFromBlob(blob);
    closeImportModal();
  } catch(e) {
    console.error(e);
    alert(uiT("import.failed", {msg: e?.message || e}));
  }
}

async function importStoriesFromBlob(blob, opts) {
  if(!opts) opts={};
  if(blob.name?.toLowerCase().endsWith(".json") || blob.type === "application/json" || blob.type === "text/json" || blob.type === "text/plain") {
    try {
      let text = await blob.text();
      let data = JSON.parse(text);
      if(data && data.format === "perchance-ai-story-v1") {
        let title = extractAndStripTitleFromImportedStoryData(data, "Imported story");
        return createNewStory({title, data:normalizeStoryData(data)});
      }
      if(data && data.format === "perchance-ai-stories-bundle-v1") {
        let bundles = Object.keys(data.stories || {}).map(id => ({meta: (data.storiesMeta || []).find(m => m.id == id) || {}, storyData: data.stories[id]}));
        if(Array.isArray(data.folderMeta)) {
          mergeFolderMeta(data.folderMeta);
        }
        return importStoryBundles(bundles);
      }
      if(data && data.storyData) {
        return importStoryBundles([{meta: data.meta || {}, storyData: data.storyData}]);
      }
    } catch(e) {
      console.error(e);
    }
  }
  if(blob.name?.toLowerCase().endsWith(".zip") || blob.type === "application/zip") {
    let zip = await ensureZipJs();
    let entries = null;
    try {
      let reader = new zip.ZipReader(new zip.BlobReader(blob));
      entries = await reader.getEntries();
      let needsPassword = entries.some(e => e.encrypted);
      await reader.close();
      if(needsPassword) {
        let password = prompt(uiT("misc.zipPassword"));
        if(password === null) return;
        reader = new zip.ZipReader(new zip.BlobReader(blob), { password });
        entries = await reader.getEntries();
        await reader.close();
      }
    } catch(e) {
      let password = prompt(uiT("misc.zipPasswordMay"));
      if(password === null) return;
      let reader = new zip.ZipReader(new zip.BlobReader(blob), { password });
      entries = await reader.getEntries();
      await reader.close();
    }
    if(entries && entries.length === 1 && entries[0].filename.toLowerCase().endsWith(".zip")) {
      let innerBlob = await entries[0].getData(new zip.BlobWriter());
      return importStoriesFromBlob(innerBlob);
    }
    if(entries) {
      return importStoriesFromZipEntries(entries);
    }
  }
  return importStoriesFromNativeBlob(blob);
}

async function importStoriesFromZipEntries(entries) {
  let zip = await ensureZipJs();
  let metaEntries = entries.filter(e => e.filename.toLowerCase().endsWith("meta.json"));
  let cborEntry = entries.find(e => /\.cbor(\.gz)?$/i.test(e.filename));
  if(cborEntry) {
    let cborBlob = await cborEntry.getData(new zip.BlobWriter());
    return importStoriesFromNativeBlob(cborBlob);
  }
  if(metaEntries.length > 0) {
    let storyBundles = [];
    for(let metaEntry of metaEntries) {
      let metaBlob = await metaEntry.getData(new zip.BlobWriter());
      let metaText = await metaBlob.text();
      let parsed = JSON.parse(metaText);
      let storyData = parsed.storyData || parsed;
      storyBundles.push({meta: parsed.meta || {}, storyData});
    }
    return importStoryBundles(storyBundles);
  }
  alert(uiT("misc.noZipData"));
}

async function importStoriesFromNativeBlob(blob) {
  let CBOR = await ensureCBOR();
  if(!CBOR) { alert(uiT("misc.cborFailed")); return; }
  let bytes = new Uint8Array(await blob.arrayBuffer());
  let isGzip = blob.name?.toLowerCase().endsWith(".gz") || blob.type === "application/gzip";
  if(bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) isGzip = true;
  if(isGzip) {
    const ds = new DecompressionStream("gzip");
    const decompressedStream = new Blob([bytes]).stream().pipeThrough(ds);
    bytes = new Uint8Array(await new Response(decompressedStream).arrayBuffer());
  }
  let data = CBOR.decode(bytes);
  if(data && data.format === "perchance-ai-stories-bundle-v1") {
    let bundles = Object.keys(data.stories || {}).map(id => ({meta: (data.storiesMeta || []).find(m => m.id == id) || {}, storyData: data.stories[id]}));
    if(Array.isArray(data.folderMeta)) {
      mergeFolderMeta(data.folderMeta);
    }
    return importStoryBundles(bundles);
  }
  if(data && data.format === "perchance-ai-story-v1") {
    let title = extractAndStripTitleFromImportedStoryData(data, "Imported story");
    return createNewStory({title, data:normalizeStoryData(data)});
  }
  alert(uiT("misc.unknownImportFormat"));
}

function mergeFolderMeta(folderMeta) {
  ensureStoryManager();
  let existing = window.storyManager.folderMeta || [];
  let map = new Map(existing.map(f => [normalizeFolderPath(f.path || ""), f]));
  for(let f of folderMeta) {
    let path = normalizeFolderPath(f.path || "");
    if(!path) continue;
    map.set(path, {path, emoji: f.emoji || ""});
  }
  window.storyManager.folderMeta = [...map.values()];
  requestFolderMetaSaveDebounced({debounceMs:200});
}

async function importStoryBundles(bundles) {
  ensureStoryManager();
  if(!Array.isArray(bundles) || bundles.length === 0) return;
  let confirmed = await confirmAsync(uiT("misc.importStoriesConfirm", {n: bundles.length, stories: bundles.length===1 ? uiT("misc.storiesOne") : uiT("misc.storiesMany")}));
  if(!confirmed) return;
  bundles.sort((a, b) => a.meta?.lastEditTime - b.meta?.lastEditTime);
  for(let b of bundles) {
    let data = normalizeStoryData(b.storyData || {});
    let title = (b.meta?.title || "Imported story");
    let folderPath = normalizeFolderPath(b.meta?.folderPath || "");
    let pinned = !!b.meta?.pinned;
    await createNewStory({title, data, folderPath, pinned});
    if (codeDebug) console.log("reqeusted importbundle story")
  }
}
