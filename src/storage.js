// Stories: data format, saving, switching, creating.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function ensureStoryManager() {
  if(!window.storyManager) {
    window.storyManager = {
      isReady:false,
      isLoading:false,
      meta:[], // [{id,title,createdTime,lastEditTime}]
      folderMeta:[], // [{path, emoji}]
      currentId:null,
      currentData:null,
      currentFolderPath:"",
      searchQuery:"",
      searchResults:null,
      searchToken:0,
      saveDebounceTimeout:null,
      metaSaveDebounceTimeout:null,
      folderMetaSaveDebounceTimeout:null,
      appMediaSaveDebounceTimeout:null,
      appNotebookSaveDebounceTimeout:null,
      saveChain:Promise.resolve(),
      metaSaveChain:Promise.resolve(),
      folderMetaSaveChain:Promise.resolve(),
      appMediaSaveChain:Promise.resolve(),
      appNotebookSaveChain:Promise.resolve(),
    };
  }
  if(window.currentStoryId === undefined) window.currentStoryId = null;
}

function normalizeNotebookData(data) {
  if(!data || typeof data !== "object") data = {};
  let tabs = Array.isArray(data.tabs) ? data.tabs : [];
  tabs = tabs.map((t, i) => {
    let id = (t?.id ?? `tab_${Date.now()}_${i}_${Math.random().toString(36).slice(2,6)}`).toString();
    let title = (t?.title ?? "Page 1").toString();
    if(title.trim().toLowerCase() === "default") title = "Page 1";
    let content = (t?.content ?? "").toString();
    let lastEditedTime = Number(t?.lastEditedTime || 0);
    // v2.1.0: pending unseen-change notice for this tab (changed lines since
    // the page was last opened). Persisted with the tab; cleared on open.
    let unseenLines = Array.isArray(t?.unseenLines) ? t.unseenLines.map(x => (x ?? "").toString()).filter(l => l.trim()).slice(0, 200) : [];
    let unseenAt = Number(t?.unseenAt || 0);
    return {id, title, content, lastEditedTime, unseenLines, unseenAt};
  });
  if(tabs.length === 0) {
    let id = `tab_${Date.now()}_${Math.random().toString(36).slice(2,6)}`;
    tabs = [{id, title:"Page 1", content:"", lastEditedTime:Date.now(), unseenLines:[], unseenAt:0}];
  }
  const storyBible = getBibleSectionTitles();
  // Drop legacy bible tabs from older versions (no migration — old sections were duplicates).
  tabs = tabs.filter(t => !t.title?.startsWith("<") || storyBible.includes(t.title));
  storyBible.forEach(title => {
    // Check if a tab with this title already exists
    const exists = tabs.some(t => t.title === title);
  
    if (!exists) {
      if (codeDebug) console.log("Missing Bible book: " + title);
      const id = `tab_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      tabs.push({
        id,
        title,
        content: "",
        lastEditedTime: Date.now(),
        unseenLines: [],
        unseenAt: 0
      });
    }
  });
  let activeTabId = (data.activeTabId ?? tabs[0].id).toString();
  if(!tabs.some(t => t.id === activeTabId)) activeTabId = tabs[0].id;
  return {tabs, activeTabId};
}

function getGlobalParagraphLimitDefault() {
  let raw = "";
  try { raw = localStorage.getItem("globalParagraphLimitDefault") || ""; } catch(e) { logIgnoredError(e, "getGlobalParagraphLimitDefault"); raw = ""; }
  let val = parseInt(raw);
  if(!Number.isFinite(val)) val = 2;
  if(val !== -1) val = Math.max(1, Math.min(5, val));
  return val;
}

function setGlobalParagraphLimitDefault(val) {
  let num = parseInt(val);
  if(!Number.isFinite(num)) num = 2;
  if(num !== -1) num = Math.max(1, Math.min(5, num));
  try { localStorage.setItem("globalParagraphLimitDefault", String(num)); } catch(e) { logIgnoredError(e, "setGlobalParagraphLimitDefault"); }
}

function normalizeStoryData(data) {
  if (codeDebug) console.log("normalizeStoryData : START");
  if (codeDebug) console.log("normalizeStoryData : data : ");
  if (codeDebug) console.log(data);
  if(!data || typeof data !== "object") data = {};
  let paragraphLimit = data.paragraphLimit;
  if(paragraphLimit === undefined || paragraphLimit === null || paragraphLimit === "") {
    if(data.oneParagraphAtATime !== undefined) paragraphLimit = data.oneParagraphAtATime ? 1 : -1;
  }
  paragraphLimit = parseInt(paragraphLimit);
  if(!Number.isFinite(paragraphLimit)) paragraphLimit = getGlobalParagraphLimitDefault();
  if(paragraphLimit !== -1) paragraphLimit = Math.max(1, Math.min(5, paragraphLimit));
  // v2.3.0: strip any legacy <update_marker_*> from the story text and convert
  // them to bibleCursors (idempotent; a no-op for current-format data).
  let migratedBible = migrateLegacyBibleMarkers(data.storySoFar ?? "", data.bibleCursors);
  return {
    format: data.format || "perchance-ai-story-v1",
    storyOverview: (data.storyOverview ?? ""),
    storySoFar: migratedBible.text,
    bibleCursors: migratedBible.cursors,
    whatHappensNext: (data.whatHappensNext ?? ""),
    paragraphLimit,
    backgroundVisual: (data.backgroundVisual ?? ""),
    backgroundMusic: (data.backgroundMusic ?? ""),
    customBackgrounds: normalizeCustomMediaList(data.customBackgrounds),
    customMusic: normalizeCustomMediaList(data.customMusic),
    hideDefaultBackgrounds: !!data.hideDefaultBackgrounds,
    hideDefaultMusic: !!data.hideDefaultMusic,
    musicRepeatMode: normalizeMusicRepeatMode(data.musicRepeatMode),
    themeSettingsByScheme: normalizeThemeSettingsByScheme(data.themeSettingsByScheme, {allowNull:true}),
    notebook: normalizeNotebookData(data.notebook),
    appNotebook: normalizeNotebookData(data.appNotebook),
    sharedIntroMessage: (data.sharedIntroMessage ?? ""),
    doNotSendStoryInputEnabled: !!data.doNotSendStoryInputEnabled,
    bibleEnabled: data.bibleEnabled === undefined ? true : !!data.bibleEnabled,
    storyDashesEnabled: false,
    ...getBibleAutoFields(t => !!data["storyBibleAuto_" + t.slice(1, -1)]),
    storyDiceEnabled: true, // fate rolls always on (toggle removed in v1.9.0)
    toggleSendStoryInput: false,
    storyWritingStyleResponseInput: (data.storyWritingStyleResponseInput ?? ""),
    storyWritingStyleCustomInput: (data.storyWritingStyleCustomInput ?? ""),
    storyPerspective: (data.storyPerspective ?? ""),
    gameMode: "", // removed in v1.9.0 (Story/Game had no mechanics; see README)
    storyNamingConventionSelect: "", // removed in v1.9.0
    difficultyMode: (data.difficultyMode ?? ""),
    storyWritingStyle: (data.storyWritingStyle ?? ""),
    storyWritingLength: (data.storyWritingLength ?? ""),
    storyGenreSelect: "", // genre settings removed in v1.9.0
    storySubGenreSelect: "",
    storyGenreInput: "",
    storySubGenreInput: "",
    storyArcInstruction: (data.storyArcInstruction ?? ""),
    storyDrive: normalizeStoryDrive(data.storyDrive),
    emDashesComfirmation: (data.emDashesComfirmation ?? ""),
    shortcutButtons: (data.shortcutButtons ?? ""),
    welcomeComplete: data.welcomeComplete,
  };
}

function getParagraphLimitFromSelect() {
  // The select is currently disabled in index.html: use the default then.
  let val = parseInt(typeof paragraphLimitSelect !== "undefined" ? paragraphLimitSelect.value : "");
  if(!Number.isFinite(val)) val = getGlobalParagraphLimitDefault();
  if(val !== -1) val = Math.max(1, Math.min(5, val));
  return val;
}

function setParagraphLimitSelectValue(val) {
  let num = parseInt(val);
  if(!Number.isFinite(num)) num = 1;
  if(num !== -1) num = Math.max(1, Math.min(5, num));
  if(typeof paragraphLimitSelect !== "undefined") paragraphLimitSelect.value = String(num);
}

function extractAndStripTitleFromImportedStoryData(data, fallback) {
  let title = "";
  try { title = (data?.title ?? data?.sharedStoryTitle ?? "").toString().trim(); } catch(e) { logIgnoredError(e, "extractAndStripTitleFromImportedStoryData"); title = ""; }
  if(!title) title = fallback || "Imported story";
  if(data && typeof data === "object") {
    try { delete data.title; } catch(e) { logIgnoredError(e, "extractAndStripTitleFromImportedStoryData"); }
    try { delete data.sharedStoryTitle; } catch(e) { logIgnoredError(e, "extractAndStripTitleFromImportedStoryData"); }
  }
  return title;
}

function getBlankStoryData() {
  return normalizeStoryData({
    storyOverview:"",
    storySoFar:"",
    whatHappensNext:"",
    notebook: normalizeNotebookData(null),
  });
}

function getCurrentStoryDataForStorage() {
  return normalizeStoryData({
    format:"perchance-ai-story-v1",
    storyOverview: storyOverviewEl?.value ?? "",
    storySoFar: storySoFarEl?.value ?? "",
    whatHappensNext: whatHappensNextEl?.value ?? "",
    storyPerspective: storyPerspectiveSelectEl.value,
    storyWritingStyleResponseInput: storyWritingStyleResponseInputEl.value,
    storyWritingStyleCustomInput: storyWritingStyleCustomInputEl.value,
    paragraphLimit: getParagraphLimitFromSelect(),
    backgroundVisual: window.currentBackgroundVisual || "",
    backgroundMusic: window.currentBackgroundMusic || "",
    customBackgrounds: window.currentCustomBackgrounds || [],
    customMusic: window.currentCustomMusic || [],
    hideDefaultBackgrounds: !!window.hideDefaultBackgrounds,
    hideDefaultMusic: !!window.hideDefaultMusic,
    musicRepeatMode: normalizeMusicRepeatMode(window.musicRepeatMode),
    themeSettingsByScheme: window.currentStoryThemeSettingsByScheme ? normalizeThemeSettingsByScheme(window.currentStoryThemeSettingsByScheme, {allowNull:false}) : null,
    notebook: normalizeNotebookData(window.currentStoryNotebookData),
    appNotebook: normalizeNotebookData(window.appNotebookData),
    sharedIntroMessage: window.currentSharedIntroMessage || "",
    doNotSendStoryInputEnabled: false,
    bibleEnabled: window.bibleEnabled !== false,
    ...getBibleAutoFields(t => localStorage[getBibleAutoKey(t)]),
    storyDashesEnabled: false,
    storyDiceEnabled: true,
    toggleSendStoryInput: false,
    gameMode: "",
    storyNamingConventionSelect: "",
    difficultyMode: difficultyModeEl.value,
    storyWritingStyle: storyWritingStyleSelectEl.value,
    storyWritingLength: storyWritingLengthEl.value,
    storyGenreSelect: "",
    storySubGenreSelect: "",
    storyGenreInput: "",
    storySubGenreInput: "",
    storyArcInstruction: storyArcInstructionEl.value,
    storyDrive: window.currentStoryDrive || null,
    bibleCursors: window.currentBibleCursors || {},
    welcomeComplete: localStorage.welcomeComplete,
    shortcutButtons: JSON.parse(localStorage.shortcutButtons || "[]"),
  });
}

function getSuggestedTitleFromStoryData(data) {
  data = normalizeStoryData(data);
  let t = (data.storyOverview || "").trim().split("\n")[0].trim();
  if(!t) t = (data.storySoFar || "").trim().split("\n")[0].trim();
  if(!t) t = "Untitled story";
  // keep it shortish
  if(t.length > 40) t = t.slice(0, 37).trim() + "...";
  return t;
}

function generateNewStoryId() {
  ensureStoryManager();
  let id = Date.now();
  // avoid collisions
  while(window.storyManager.meta.some(m => m && m.id === id)) id++;
  return id;
}

function getMetaEntryById(id) {
  ensureStoryManager();
  return window.storyManager.meta.find(m => m && m.id === id);
}

function sortMetaByLastEdit(metaArr) {
  return (metaArr || []).slice(0).sort((a,b) => (b.lastEditTime||0)-(a.lastEditTime||0));
}

function updateCurrentStoryTitleDisplay() {
  try {
    if(typeof currentStoryTitleEl !== "undefined") {
      let entry = getMetaEntryById(window.storyManager?.currentId);
      let title = entry?.title || "Untitled story";
      let displayTitle = isUntitledTitle(title) ? uiT("story.untitled") : title;
      currentStoryTitleEl.textContent = displayTitle;
      currentStoryTitleEl.title = displayTitle;
    }
  } catch(e) { console.error(e); }
}

function updateStoryHeaderVisibility() {
  try {
    if(typeof storyHeaderBar === "undefined") return;
    let isFresh = !!window.storyManager?.hadNoStoriesOnLoad;
    let hasContent = ((storyOverviewEl?.value || "") + (storySoFarEl?.value || "") + (whatHappensNextEl?.value || "")).trim().length > 0;
    let editorVisible = (typeof storyGenerationAreaEl !== "undefined" && !storyGenerationAreaEl.hidden);
    if(isFresh && (hasContent || editorVisible)) {
      window.storyManager.hadNoStoriesOnLoad = false;
      isFresh = false;
    }
    let hideHeaderButtons = (isFresh && !hasContent && !editorVisible);
    if(typeof storyTitleCtn !== "undefined") storyTitleCtn.hidden = hideHeaderButtons;
    if(typeof bibleQuickBarEl !== "undefined") bibleQuickBarEl.hidden = hideHeaderButtons;
    storyHeaderBar.hidden = hideHeaderButtons;
  } catch(e) { console.error(e); }
}

function updateOverviewToggleText() {
  if(codeDebug){console.log("updateOverviewToggleText")}
  try {
    if(typeof toggleOverviewVisibilityBtn === "undefined") return;
    let hidden = !!storyOverviewEl?.hidden;
    toggleOverviewVisibilityBtn.textContent = hidden ? uiT("story.showOverview") : uiT("story.hideOverview");
  } catch(e) { console.error(e); }
}

function toggleOverviewVisibility() {
  if(codeDebug){console.log("toggleOverviewVisibility")}
  storyOverviewEl.hidden = !storyOverviewEl.hidden;
  updateOverviewToggleText();
}

function normalizeFolderPath(path) {
  path = (path || "").toString().trim().replace(/\\+/g, "/");
  path = path.replace(/\/+/g, "/").replace(/^\/+|\/+$/g, "");
  return path;
}

async function saveMetaToKvNow() {
  ensureStoryManager();
  let metaSnapshot = (window.storyManager.meta || []).map(m => ({...m}));
  let activeId = window.storyManager.currentId;

  window.storyManager.metaSaveChain = window.storyManager.metaSaveChain.then(async () => {
    await kv.storiesMeta.set(STORIES_META_KEY, metaSnapshot);
    await kv.storiesMeta.set(ACTIVE_STORY_ID_KEY, activeId);
  }).catch(console.error);

  return window.storyManager.metaSaveChain;
}

function requestMetaSaveDebounced(opts) {
  if(!opts) opts = {};
  if(window.isDeletingAllData) return;
  ensureStoryManager();
  clearTimeout(window.storyManager.metaSaveDebounceTimeout);
  let ms = opts.debounceMs ?? 600;
  window.storyManager.metaSaveDebounceTimeout = setTimeout(() => {
    saveMetaToKvNow();
  }, ms);
}

async function saveFolderMetaToKvNow() {
  ensureStoryManager();
  let folderSnapshot = (window.storyManager.folderMeta || []).map(f => ({...f}));
  window.storyManager.folderMetaSaveChain = window.storyManager.folderMetaSaveChain.then(async () => {
    await kv.storiesMeta.set(FOLDERS_META_KEY, folderSnapshot);
  }).catch(console.error);
  return window.storyManager.folderMetaSaveChain;
}

function requestFolderMetaSaveDebounced(opts) {
  if(!opts) opts = {};
  if(window.isDeletingAllData) return;
  ensureStoryManager();
  clearTimeout(window.storyManager.folderMetaSaveDebounceTimeout);
  let ms = opts.debounceMs ?? 600;
  window.storyManager.folderMetaSaveDebounceTimeout = setTimeout(() => {
    saveFolderMetaToKvNow();
  }, ms);
}

async function saveAppMediaToKvNow() {
  ensureStoryManager();
  let musicSnapshot = normalizeCustomMediaList(window.appCustomMusic || []);
  let backgroundSnapshot = normalizeCustomMediaList(window.appCustomBackgrounds || []);
  window.storyManager.appMediaSaveChain = (window.storyManager.appMediaSaveChain || Promise.resolve()).then(async () => {
    await kv.storiesMeta.set(APP_CUSTOM_MUSIC_KEY, musicSnapshot);
    await kv.storiesMeta.set(APP_CUSTOM_BACKGROUNDS_KEY, backgroundSnapshot);
  }).catch(console.error);
  return window.storyManager.appMediaSaveChain;
}

function requestAppMediaSaveDebounced(opts) {
  if(!opts) opts = {};
  if(window.isDeletingAllData) return;
  ensureStoryManager();
  clearTimeout(window.storyManager.appMediaSaveDebounceTimeout);
  let ms = opts.debounceMs ?? 600;
  window.storyManager.appMediaSaveDebounceTimeout = setTimeout(() => {
    saveAppMediaToKvNow();
  }, ms);
}

async function saveAppNotebookToKvNow() {
  ensureStoryManager();
  let snapshot = normalizeNotebookData(window.appNotebookData);
  window.storyManager.appNotebookSaveChain = (window.storyManager.appNotebookSaveChain || Promise.resolve()).then(async () => {
    await kv.storiesMeta.set(APP_NOTEBOOK_KEY, snapshot);
  }).catch(console.error);
  return window.storyManager.appNotebookSaveChain;
}

function requestAppNotebookSaveDebounced(opts) {
  if(!opts) opts = {};
  if(window.isDeletingAllData) return;
  ensureStoryManager();
  clearTimeout(window.storyManager.appNotebookSaveDebounceTimeout);
  let ms = opts.debounceMs ?? 600;
  window.storyManager.appNotebookSaveDebounceTimeout = setTimeout(() => {
    saveAppNotebookToKvNow();
  }, ms);
}

async function saveCurrentStoryToKvNow() {
  ensureStoryManager();
  if(window.isDeletingAllData) return;
  if(!window.storyManager.isReady) return;
  let id = window.storyManager.currentId;
  if(id === null || id === undefined) return;

  // capture latest from UI
  let data = getCurrentStoryDataForStorage();
  if (codeDebug) console.log("saveCurrentStoryToKvNow : data");
  if (codeDebug) console.log(data);
  window.storyManager.currentData = data;

  // update meta timestamps in-memory
  let entry = getMetaEntryById(id);
  if(entry) entry.lastEditTime = Date.now();

  let metaSnapshot = (window.storyManager.meta || []).map(m => ({...m}));
  let activeId = id;

  // serialize saves to avoid races
  window.storyManager.saveChain = window.storyManager.saveChain.then(async () => {
    await kv.stories.set(id, data);
    await kv.storiesMeta.set(STORIES_META_KEY, metaSnapshot);
    await kv.storiesMeta.set(ACTIVE_STORY_ID_KEY, activeId);
  }).catch(console.error);

  return window.storyManager.saveChain;
}

function requestSaveCurrentStory(opts) {
  if(!opts) opts = {};
  if(window.isDeletingAllData) return;
  ensureStoryManager();
  if(window.storyManager.isLoading) return;
  if(!window.storyManager.isReady) return;

  if(opts.immediate) {
    saveCurrentStoryToKvNow();
    return;
  }

  clearTimeout(window.storyManager.saveDebounceTimeout);
  let ms = opts.debounceMs ?? 1200;
  window.storyManager.saveDebounceTimeout = setTimeout(() => {
    saveCurrentStoryToKvNow();
  }, ms);
}

async function checkForExternalStoryUpdate() {
  try {
    ensureStoryManager();
    if(!window.storyManager.isReady || window.storyManager.isLoading) return;
    if(window.externalUpdatePromptOpen) return;
    if(window.currentlyGenerating) return;
    let id = window.storyManager.currentId;
    if(id === null || id === undefined) return;
    let metaArr = await kv.storiesMeta.get(STORIES_META_KEY) || [];
    let remoteEntry = metaArr.find(m => m && m.id == id);
    let localEntry = getMetaEntryById(id);
    if(!remoteEntry || !localEntry) return;
    let remoteTime = remoteEntry.lastEditTime || 0;
    let localTime = localEntry.lastEditTime || 0;
    if(remoteTime <= localTime) return;
    if(window.lastExternalUpdateSeenByStoryId[id] === remoteTime) return;
    window.lastExternalUpdateSeenByStoryId[id] = remoteTime;
    window.externalUpdatePromptOpen = true;
    if(typeof window.forceAutoBackupNow === "function") await window.forceAutoBackupNow();
    let confirmed = await confirmAsync(
      uiT("misc.externalUpdateConfirm")
    );
    if(confirmed) {
      let data = await kv.stories.get(id);
      if(data && window.storyManager.currentId === id) {
        loadChatDataIntoInputAreas(data);
        localEntry.lastEditTime = remoteTime;
        requestSaveCurrentStory({immediate:true});
      }
    } else {
      requestSaveCurrentStory({immediate:true});
    }
  } catch(e) {
    console.error(e);
  } finally {
    window.externalUpdatePromptOpen = false;
  }
}

function startExternalUpdateWatcher() {
  if(window.externalUpdateWatcherStarted) return;
  window.externalUpdateWatcherStarted = true;
  setInterval(() => {
    checkForExternalStoryUpdate();
  }, 1000*60*2);
}

async function flushAllStorySaves() {
  ensureStoryManager();
  try { await window.storyManager.saveChain; } catch(e) { logIgnoredError(e, "flushAllStorySaves"); }
  try { await window.storyManager.metaSaveChain; } catch(e) { logIgnoredError(e, "flushAllStorySaves"); }
  try { await window.storyManager.folderMetaSaveChain; } catch(e) { logIgnoredError(e, "flushAllStorySaves"); }
}

function resetPerStoryEphemeralState() {
  // Avoid cross-story oddities from global variables.
  window.storyTextBeforeLastGeneration = null;
  window.storyTextBeforeLastParagraphDelete = null;
  window.storyTextBeforeLastGeneration_beforeParagraphDelete = null;
  window.bibleCursorsBeforeLastGeneration = null;
  window.bibleCursorsBeforeParagraphDelete = null;
  window.currentStoryDrive = null;
  window.storyDriveRevealed = false;
  window.lastStoryDriveJudgedKey = "";
  window.withheldTrailingNewlines = "";
  window.gotFirstChunk = false;
  window.whatShouldHappenNextInsertionPointText = null;
  try { clearTimeout(window.whatHappensNextCaptureTimeout); } catch(e) { logIgnoredError(e, "resetPerStoryEphemeralState"); }
  // stop any pending "undo" UI
  try { undoDeleteLastParagraphCtn.style.display = "none"; } catch(e) { logIgnoredError(e, "resetPerStoryEphemeralState"); }
  try {
    if(typeof storyToolsDeleteBtn !== "undefined") {
      storyToolsDeleteBtn.dataset.mode = "delete";
      storyToolsDeleteBtn.textContent = uiT("misc.deleteStoryText");
    }
  } catch(e) { logIgnoredError(e, "resetPerStoryEphemeralState"); }
  // reset summarization per story buffers are handled in injectSummaries... using story id
  // hide suggestions popover
  try { whatHappensNextSuggestionsCtn.style.display = "none"; } catch(e) { logIgnoredError(e, "resetPerStoryEphemeralState"); }
}

async function createNewStory(opts) {
  let newStory = false
  if(!opts) { opts = {}; newStory = true; }
  ensureStoryManager();
  if(window.currentlyGenerating && window.lastGenerationStreamObj) {
    let ok = await confirmAsync(uiT("misc.generatingStopCreatePara"), {});
    if(!ok) return null;
    try { window.userClickedStop = true; window.lastGenerationStreamObj.stop(); } catch(e) { /* expected: nothing is being generated */ }
  }

  if (Object.values(window.generatingBibleSection).some(v => v === true)) {
    let ok = await confirmAsync(uiT("misc.generatingStopCreate"), {});
    if(!ok) return null;
    
    try {
      window.userClickedStop = true;
      Object.entries(window.currentAutoBibleGeneration).forEach(([key, aiObj]) => {aiObj.stop?.();});
      window.currentBibleGeneration?.stop();
    } catch(e) {console.error(e);}
  }

  // flush current saves before switching
  await saveCurrentStoryToKvNow();
  await flushAllStorySaves();

  let id = generateNewStoryId();
  let now = Date.now();
  let data = normalizeStoryData(opts.data || getBlankStoryData());
  
  
  let title = (opts.title || "").trim();
  if(!title) title = getSuggestedTitleFromStoryData(data);
  if(!title) title = "Untitled story";

  let folderPath = normalizeFolderPath(opts.folderPath || "");
  if(!folderPath && !(window.storyManager.searchQuery || "").trim()) {
    folderPath = normalizeFolderPath(window.storyManager.currentFolderPath || "");
  }
  window.storyManager.meta.unshift({
    id,
    title,
    createdTime: now,
    lastEditTime: now,
    pinned: !!opts.pinned,
    folderPath,
    autoNameAttempted: false,
  });
  if(!newStory && data.appNotebook) {
    if (codeDebug) console.log("Found Notebook Data, importing")
    let snapshot = normalizeNotebookData(data.appNotebook);
    window.appNotebookData = snapshot
  }
  
  // persist new story + meta
  await kv.stories.set(id, data);
  await kv.storiesMeta.set(STORIES_META_KEY, window.storyManager.meta);
  await kv.storiesMeta.set(ACTIVE_STORY_ID_KEY, id);
  
  // switch to it
  await switchToStory(id, {skipSaveCurrent:true, closePanel:true});
  return id;
}

async function downloadStory(id) {
  ensureStoryManager();
  let storyId = id ?? window.storyManager?.currentId ?? null;
  let entry = getMetaEntryById(storyId);
  if(!entry) return;
  let data = await kv.stories.get(storyId);
  data = normalizeStoryData(data);
  let filename = prompt(uiT("misc.chooseFilename"), (entry.title || "story").trim().slice(0, 60) || "story");
  if(filename === null) return;
  filename = filename.trim() || "story";
  const suffix = "pfstory"; // save-file settings removed in v1.9.0: always pfstory + timestamp
  const now = new Date();
  const timestamp = `${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}_${String(now.getHours()).padStart(2,'0')}${String(now.getMinutes()).padStart(2,'0')}${String(now.getSeconds()).padStart(2,'0')}`;
  filename += `_${timestamp}`;
  filename += `.${suffix}.json`;
  let blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  let url = URL.createObjectURL(blob);
  let a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function isUntitledTitle(title) {
  if(!title) return true;
  let t = title.trim().toLowerCase();
  return t === "untitled story" || t.startsWith("untitled story ");
}

function scheduleAutoNameCheck() {
  clearTimeout(window.autoNameCheckDebounce);
  window.autoNameCheckDebounce = setTimeout(() => {
    autoNameCurrentStoryIfNeeded();
  }, 1200);
}

async function autoNameCurrentStoryIfNeeded() {
  try {
    ensureStoryManager();
    let entry = getMetaEntryById(window.storyManager.currentId);
    if(!entry) return;
    if(!isUntitledTitle(entry.title)) return;
    if(entry.autoNameAttempted) return;
    let storyText = storySoFarEl?.value || "";
    if(storyText.length < 3000) return;
    entry.autoNameAttempted = true;
    requestMetaSaveDebounced({debounceMs:200});
    let overview = (storyOverviewEl?.value || "").trim();
    let snippet = storyText.slice(0, 3000);
    // v2.2.0: dedicated French title prompt. The "Story Name:" startWith/strip
    // stays exactly as-is (internal protocol, stripped before display).
    let instruction = (getUiLanguage() === "fr") ? [
      "Choisis un nom d'histoire court et mémorable (6 mots maximum), en français.",
      "Commence ta réponse par \"Story Name:\" et n'ajoute aucun autre texte.",
      "",
      `<overview>\n${overview}\n</overview>`,
      "",
      `<story_so_far>\n${snippet}\n</story_so_far>`,
    ].join("\n") : [
      "Choose a short, memorable story name (max 6 words).",
      "Start your response with \"Story Name:\" and do not add any other text.",
      uiT("story.titleLangLine"),
      "",
      `<overview>\n${overview}\n</overview>`,
      "",
      `<story_so_far>\n${snippet}\n</story_so_far>`,
    ].join("\n");
    let result = await ai({
      instruction,
      startWith: "Story Name:",
      stopSequences: ["\n"],
    });
    let raw = ("Story Name:" + (result?.generatedText || "")).trim();
    let name = raw.replace(/^Story Name:\s*/i, "").trim();
    if(!name) return;
    entry.title = name;
    entry.lastEditTime = Date.now();
    updateCurrentStoryTitleDisplay();
    requestMetaSaveDebounced({debounceMs:200});
  } catch(e) { console.error(e); }
}

async function switchToStory(id, opts) {
  if(!opts) opts = {};
  ensureStoryManager();
  if(!window.storyManager.isReady) return;

  if(id === window.storyManager.currentId && !opts.force) {
    return;
  }

  if(window.currentlyGenerating && window.lastGenerationStreamObj) {
    let ok = await confirmAsync(uiT("misc.generatingStopSwitch"), {});
    if(!ok) return null;
    try { window.userClickedStop = true; window.lastGenerationStreamObj.stop(); } catch(e) { /* expected: nothing is being generated */ }
  }

  if (Object.values(window.generatingBibleSection).some(v => v === true)) {
    let ok = await confirmAsync(uiT("misc.generatingStopCreate"), {});
    if(!ok) return null;
    
    try {
      window.userClickedStop = true;
      Object.entries(window.currentAutoBibleGeneration).forEach(([key, aiObj]) => {aiObj.stop?.();});
      window.currentBibleGeneration?.stop();
    } catch(e) {console.error(e);}
  }

  if(!opts.skipSaveCurrent) {
    await saveCurrentStoryToKvNow();
    await flushAllStorySaves();
  }

  window.storyManager.isLoading = true;
  window.currentStoryId = id;

  // load data
  let data = await kv.stories.get(id);
  if(!data) data = getBlankStoryData();
  data = normalizeStoryData(data);

  window.storyManager.currentId = id;
  window.storyManager.currentData = data;

  // persist active id (cheap)
  kv.storiesMeta.set(ACTIVE_STORY_ID_KEY, id).catch(console.error);

  // reset per-story ephemeral UI/state BEFORE loading new content
  resetPerStoryEphemeralState();

  // load into UI
  window.loadingStoryInProgress = true;
  loadChatDataIntoInputAreas(data);
  window.loadingStoryInProgress = false;

  updateCurrentStoryTitleDisplay();

  // Update backups UI for the newly-selected story, if that subsystem is ready:
  try { if(window.renderAutoBackupsList) window.renderAutoBackupsList(); } catch(e) { console.error(e); }

  // close panel (esp on mobile)

  // scroll to top (nice when switching stories)
  try { document.scrollingElement.scrollTop = 0; } catch(e) { logIgnoredError(e, "switchToStory"); }

  window.storyManager.isLoading = false;
}

async function initStoriesSystem() {
  ensureStoryManager();
  window.storyManager.isLoading = true;
  window.storyManager.isReady = false;

  let meta = await kv.storiesMeta.get(STORIES_META_KEY);
  if(!Array.isArray(meta)) meta = [];
  // sanitize
  meta = meta.filter(m => m && m.id !== undefined && m.id !== null).map(m => {
    return {
      id: m.id,
      title: (m.title || "Untitled story"),
      createdTime: m.createdTime || Date.now(),
      lastEditTime: m.lastEditTime || m.createdTime || Date.now(),
      pinned: !!m.pinned,
      folderPath: normalizeFolderPath(m.folderPath || ""),
      autoNameAttempted: !!m.autoNameAttempted,
    };
  });
  
  let folderMeta = await kv.storiesMeta.get(FOLDERS_META_KEY);
  if(!Array.isArray(folderMeta)) folderMeta = [];
  folderMeta = folderMeta.filter(f => f && f.path).map(f => ({path: normalizeFolderPath(f.path || ""), emoji: (f.emoji || "")}));
  window.storyManager.folderMeta = folderMeta;
  window.storyManager.hadNoStoriesOnLoad = false;
  
  let appMusic = await kv.storiesMeta.get(APP_CUSTOM_MUSIC_KEY);
  let appBackgrounds = await kv.storiesMeta.get(APP_CUSTOM_BACKGROUNDS_KEY);
  window.appCustomMusic = normalizeCustomMediaList(appMusic);
  window.appCustomBackgrounds = normalizeCustomMediaList(appBackgrounds);
  let appNotebook = await kv.storiesMeta.get(APP_NOTEBOOK_KEY);
  window.appNotebookData = normalizeNotebookData(appNotebook);

  // If no stories exist yet, create a first one
  if(meta.length === 0) {
    window.storyManager.hadNoStoriesOnLoad = true;
    let id = generateNewStoryId();
    let now = Date.now();
    meta.unshift({id, title:"Untitled story", createdTime:now, lastEditTime:now, pinned:false, folderPath:"", autoNameAttempted:false});
    await kv.stories.set(id, getBlankStoryData());
    await kv.storiesMeta.set(STORIES_META_KEY, meta);
    await kv.storiesMeta.set(ACTIVE_STORY_ID_KEY, id);
  }

  window.storyManager.meta = meta;

  // Choose active story
  let activeId = await kv.storiesMeta.get(ACTIVE_STORY_ID_KEY);
  if(activeId === undefined || activeId === null || !meta.some(m => m.id === activeId)) {
    activeId = sortMetaByLastEdit(meta)[0]?.id ?? meta[0].id;
    await kv.storiesMeta.set(ACTIVE_STORY_ID_KEY, activeId);
  }

  window.storyManager.currentId = activeId;
  window.currentStoryId = activeId;

  let data = await kv.stories.get(activeId);
  if(!data) {
    data = getBlankStoryData();
    await kv.stories.set(activeId, data);
  }
  data = normalizeStoryData(data);
  window.storyManager.currentData = data;

  // Load into UI
  window.loadingStoryInProgress = true;
  loadChatDataIntoInputAreas(data);
  window.loadingStoryInProgress = false;

  updateCurrentStoryTitleDisplay();
  updateStoryHeaderVisibility();

  window.storyManager.isReady = true;
  window.storyManager.isLoading = false;
  setTimeout(() => initStoryObserver(), 1000)
}
