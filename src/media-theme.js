// Music, backgrounds, colours and fonts, settings window.
// Plain script loaded by index.html; its functions are global. Prompt texts are in main.pjs.

function normalizeCustomMediaList(list) {
  if(!Array.isArray(list)) return [];
  return list.map(item => {
    let url = (item?.url ?? "").toString().trim();
    let title = (item?.title ?? "").toString().trim();
    let emoji = (item?.emoji ?? "").toString().trim();
    return { url, title, emoji };
  }).filter(item => item.url);
}

function getThemeDefaults() {
  if(typeof themeSettingsDefault !== "undefined" && themeSettingsDefault) {
    return {...themeSettingsDefault, advancedRules:(themeSettingsDefault.advancedRules || []).slice()};
  }
  return {
    storyTextColor:"",
    storyBackgroundColor:"",
    storyFontFamily:"",
    userBackgroundColor:"",
    userTextColor:"",
    userItalic:true,
    userBold:false,
    asteriskColor:"",
    asteriskItalic:true,
    asteriskBold:false,
    quoteColor:"",
    quoteItalic:false,
    quoteBold:false,
    advancedRules:[],
  };
}

function getThemeDefaultsByScheme() {
  return {
    light: {...getThemeDefaults()},
    dark: {...getThemeDefaults()},
  };
}

function normalizeThemeSettings(settings, opts) {
  if(!opts) opts = {};
  if(!settings || typeof settings !== "object") return opts.allowNull ? null : {...getThemeDefaults()};
  let s = {...getThemeDefaults(), ...settings};
  if(s.userBackgroundColor === undefined || s.userBackgroundColor === "") {
    let legacy = s.userStyle || "";
    let colorMatch = legacy.match(/color\s*:\s*([^;]+)/i);
    if(colorMatch) s.userBackgroundColor = colorMatch[1].trim();
  }
  if(s.userTextColor === undefined || s.userTextColor === "") {
    let legacy = s.userStyle || "";
    let colorMatch = legacy.match(/color\s*:\s*([^;]+)/i);
    if(colorMatch) s.userTextColor = colorMatch[1].trim();
  }
  if(s.asteriskColor === undefined || s.asteriskColor === "") {
    let legacy = s.asteriskStyle || "";
    let colorMatch = legacy.match(/color\s*:\s*([^;]+)/i);
    if(colorMatch) s.asteriskColor = colorMatch[1].trim();
  }
  if(s.quoteColor === undefined || s.quoteColor === "") {
    let legacy = s.quoteStyle || "";
    let colorMatch = legacy.match(/color\s*:\s*([^;]+)/i);
    if(colorMatch) s.quoteColor = colorMatch[1].trim();
  }
  if(s.userStyle) {
    s.userItalic = /font-style\s*:\s*italic/i.test(s.userItalic || "");
  }
  if(s.asteriskStyle) {
    s.asteriskItalic = /font-style\s*:\s*italic/i.test(s.asteriskStyle || "");
  }
  if(s.quoteStyle) {
    s.quoteItalic = /font-style\s*:\s*italic/i.test(s.quoteStyle || "");
  }
  if(!Array.isArray(s.advancedRules)) s.advancedRules = [];
  return s;
}

function normalizeThemeSettingsByScheme(settingsByScheme, opts) {
  if(!opts) opts = {};
  if(!settingsByScheme || typeof settingsByScheme !== "object") return opts.allowNull ? null : getThemeDefaultsByScheme();
  return {
    light: normalizeThemeSettings(settingsByScheme.light, {allowNull:false}),
    dark: normalizeThemeSettings(settingsByScheme.dark, {allowNull:false}),
  };
}

function normalizeMusicRepeatMode(val) {
  return val === "next" ? "next" : "repeat";
}

function getCombinedMusicTracks() {
  let list = (window.currentCustomMusic || []).slice(0).concat(window.appCustomMusic || []);
  if(!window.hideDefaultMusic) list = list.concat(defaultMusicTracks);
  return list;
}

function getCombinedBackgroundVisuals() {
  let list = (window.currentCustomBackgrounds || []).slice(0).concat(window.appCustomBackgrounds || []);
  if(!window.hideDefaultBackgrounds) list = list.concat(defaultBackgroundVisuals);
  return list;
}

function renderMediaSelectOptions() {
  if(typeof backgroundMusicSelectEl === "undefined" || typeof backgroundVisualSelectEl === "undefined") return;
  let musicOptions = getCombinedMusicTracks();
  let bgOptions = getCombinedBackgroundVisuals();
  backgroundMusicSelectEl.innerHTML = `<option value="">${uiT("common.none")}</option>` + musicOptions.map(t => `<option value="${escapeHtml(t.url)}">${escapeHtml((t.emoji||"🎵") + " " + (t.title || t.url))}</option>`).join("");
  backgroundVisualSelectEl.innerHTML = `<option value="">${uiT("common.none")}</option>` + bgOptions.map(t => `<option value="${escapeHtml(t.url)}">${escapeHtml((t.emoji||"🖼️") + " " + (t.title || t.url))}</option>`).join("");
  backgroundMusicSelectEl.value = window.currentBackgroundMusic || "";
  backgroundVisualSelectEl.value = window.currentBackgroundVisual || "";
  if(backgroundMusicSelectEl.value !== (window.currentBackgroundMusic || "")) {
    window.currentBackgroundMusic = backgroundMusicSelectEl.value || "";
    updateMusicPlayback(false);
  }
  if(backgroundVisualSelectEl.value !== (window.currentBackgroundVisual || "")) {
    window.currentBackgroundVisual = backgroundVisualSelectEl.value || "";
    updateBackgroundVisual(false);
  }
  if(typeof hideDefaultMusicCheckboxEl !== "undefined") hideDefaultMusicCheckboxEl.checked = !!window.hideDefaultMusic;
  if(typeof hideDefaultBackgroundsCheckboxEl !== "undefined") hideDefaultBackgroundsCheckboxEl.checked = !!window.hideDefaultBackgrounds;
}

function applyMediaSettingsFromStoryData(data) {
  data = normalizeStoryData(data);
  window.currentCustomMusic = normalizeCustomMediaList(data.customMusic);
  window.currentCustomBackgrounds = normalizeCustomMediaList(data.customBackgrounds);
  window.hideDefaultMusic = !!data.hideDefaultMusic;
  window.hideDefaultBackgrounds = !!data.hideDefaultBackgrounds;
  window.currentBackgroundMusic = data.backgroundMusic || "";
  window.currentBackgroundVisual = data.backgroundVisual || "";
  window.musicRepeatMode = normalizeMusicRepeatMode(data.musicRepeatMode);
  renderMediaSelectOptions();
  updateBackgroundVisual(false);
  updateMusicPlayback(false);
}

function applyThemeSettingsFromStoryData(data) {
  if (codeDebug) console.log("applyThemeSettingsFromStoryData");
  data = normalizeStoryData(data);
  window.currentStoryThemeSettingsByScheme = normalizeThemeSettingsByScheme(data.themeSettingsByScheme, {allowNull:true});
  if(window.currentStoryThemeSettingsByScheme) {
    for(let scheme of ["light","dark"]) {
      let entry = window.currentStoryThemeSettingsByScheme[scheme];
      if(entry?.storyFontFamily) entry.storyFontFamily = parseFontFamilyInput(entry.storyFontFamily);
    }
  }
  applyThemeSettings();
}

function onMusicSelectChange(userInitiated) {
  window.currentBackgroundMusic = backgroundMusicSelectEl.value || "";
  requestSaveCurrentStory({debounceMs:300});
  try { if(typeof storyDataChangedHandler === "function") storyDataChangedHandler(); } catch(e) { logIgnoredError(e, "onMusicSelectChange"); }
  updateMusicPlayback(!!userInitiated);
}

function openMediaModal(section) {
  if(section === "music") openMusicModal();
  else if(section === "background") openBackgroundModal();
}

function openMusicModal() {
  if(typeof musicModalEl === "undefined") return;
  musicModalEl.style.zIndex = "9999999";
  musicModalEl.hidden = false;
  renderMediaSelectOptions();
  renderCustomMediaLists();
}

function openBackgroundModal() {
  if(typeof backgroundModalEl === "undefined") return;
  backgroundModalEl.style.zIndex = "9999999";
  backgroundModalEl.hidden = false;
  renderMediaSelectOptions();
  renderCustomMediaLists();
}

function renderCustomMediaLists() {
  if(typeof customMusicListEl !== "undefined") {
    let storyMusic = window.currentCustomMusic || [];
    let appMusic = window.appCustomMusic || [];
    let rows = [];
    rows = rows.concat(storyMusic.map((t,i) => ({...t, scope:"story", index:i})));
    rows = rows.concat(appMusic.map((t,i) => ({...t, scope:"app", index:i})));
    if(typeof customMusicListSection !== "undefined") customMusicListSection.hidden = rows.length === 0;
    customMusicListEl.innerHTML = rows.map(t => `
      <div class="mediaListRow" data-scope="${t.scope}" data-index="${t.index}">
        <input class="mediaEmojiEdit" value="${escapeHtml(t.emoji || "🎵")}" title="${uiT("media.emojiTitle")}">
        <input class="mediaTitleEdit" value="${escapeHtml(t.title || t.url)}" title="${escapeHtml(t.url || "")}">
        <select class="mediaScopeSelect">
          <option value="story" ${t.scope === "story" ? "selected" : ""}>${uiT("media.thisStory")}</option>
          <option value="app" ${t.scope === "app" ? "selected" : ""}>${uiT("media.allStories")}</option>
        </select>
        <button class="mediaRemoveBtn" title="${uiT("media.removeTitle")}">🗑️</button>
      </div>
    `).join("");
  }
  if(typeof customBackgroundListEl !== "undefined") {
    let storyBackgrounds = window.currentCustomBackgrounds || [];
    let appBackgrounds = window.appCustomBackgrounds || [];
    let rows = [];
    rows = rows.concat(storyBackgrounds.map((t,i) => ({...t, scope:"story", index:i})));
    rows = rows.concat(appBackgrounds.map((t,i) => ({...t, scope:"app", index:i})));
    if(typeof customBackgroundListSection !== "undefined") customBackgroundListSection.hidden = rows.length === 0;
    customBackgroundListEl.innerHTML = rows.map(t => `
      <div class="mediaListRow" data-scope="${t.scope}" data-index="${t.index}">
        <input class="mediaEmojiEdit" value="${escapeHtml(t.emoji || "🖼️")}" title="${uiT("media.emojiTitle")}">
        <input class="mediaTitleEdit" value="${escapeHtml(t.title || t.url)}" title="${escapeHtml(t.url || "")}">
        <select class="mediaScopeSelect">
          <option value="story" ${t.scope === "story" ? "selected" : ""}>${uiT("media.thisStory")}</option>
          <option value="app" ${t.scope === "app" ? "selected" : ""}>${uiT("media.allStories")}</option>
        </select>
        <button class="mediaRemoveBtn" title="${uiT("media.removeTitle")}">🗑️</button>
      </div>
    `).join("");
  }
  let hasCustomMusic = (window.currentCustomMusic || []).length > 0 || (window.appCustomMusic || []).length > 0;
  let hasCustomBackgrounds = (window.currentCustomBackgrounds || []).length > 0 || (window.appCustomBackgrounds || []).length > 0;
  if(typeof hideDefaultMusicRow !== "undefined") hideDefaultMusicRow.hidden = !hasCustomMusic;
  if(typeof hideDefaultBackgroundsRow !== "undefined") hideDefaultBackgroundsRow.hidden = !hasCustomBackgrounds;
}

function updateCustomMediaField(scope, listType, index, field, value) {
  let list = (scope === "app")
    ? (listType === "music" ? (window.appCustomMusic || []) : (window.appCustomBackgrounds || []))
    : (listType === "music" ? (window.currentCustomMusic || []) : (window.currentCustomBackgrounds || []));
  if(!list[index]) return;
  list[index][field] = value;
  if(scope === "app") requestAppMediaSaveDebounced({debounceMs:300});
  else requestSaveCurrentStory({debounceMs:300});
  try { if(typeof storyDataChangedHandler === "function") storyDataChangedHandler(); } catch(e) { logIgnoredError(e, "updateCustomMediaField"); }
  renderMediaSelectOptions();
}

function moveCustomMediaScope(listType, fromScope, index, toScope) {
  if(fromScope === toScope) return;
  let fromList = (fromScope === "app")
    ? (listType === "music" ? (window.appCustomMusic || []) : (window.appCustomBackgrounds || []))
    : (listType === "music" ? (window.currentCustomMusic || []) : (window.currentCustomBackgrounds || []));
  let toList = (toScope === "app")
    ? (listType === "music" ? (window.appCustomMusic || []) : (window.appCustomBackgrounds || []))
    : (listType === "music" ? (window.currentCustomMusic || []) : (window.currentCustomBackgrounds || []));
  let item = fromList[index];
  if(!item) return;
  fromList.splice(index, 1);
  toList.push(item);
  requestSaveCurrentStory({debounceMs:300});
  requestAppMediaSaveDebounced({debounceMs:300});
  try { if(typeof storyDataChangedHandler === "function") storyDataChangedHandler(); } catch(e) { logIgnoredError(e, "moveCustomMediaScope"); }
  renderMediaSelectOptions();
  renderCustomMediaLists();
}

function removeCustomMusic(i, scope) {
  if(!confirm(uiT("media.confirmRemoveMusic"))) return;
  if(scope === "app") {
    window.appCustomMusic.splice(i,1);
    requestAppMediaSaveDebounced({debounceMs:300});
  } else {
    window.currentCustomMusic.splice(i,1);
    requestSaveCurrentStory({debounceMs:300});
  }
  try { if(typeof storyDataChangedHandler === "function") storyDataChangedHandler(); } catch(e) { logIgnoredError(e, "removeCustomMusic"); }
  renderMediaSelectOptions();
  renderCustomMediaLists();
}

function removeCustomBackground(i, scope) {
  if(!confirm(uiT("media.confirmRemoveBackground"))) return;
  if(scope === "app") {
    window.appCustomBackgrounds.splice(i,1);
    requestAppMediaSaveDebounced({debounceMs:300});
  } else {
    window.currentCustomBackgrounds.splice(i,1);
    requestSaveCurrentStory({debounceMs:300});
  }
  try { if(typeof storyDataChangedHandler === "function") storyDataChangedHandler(); } catch(e) { logIgnoredError(e, "removeCustomBackground"); }
  renderMediaSelectOptions();
  renderCustomMediaLists();
}

async function updateBackgroundVisual(userInitiated) {
  if(codeDebug){console.log("updateBackgroundVisual")};
  if(typeof backgroundImageCtn === "undefined") return;
  let url = (window.currentBackgroundVisual || "").trim();
  if(url) {
    let isVideo = /\.(mp4|webm|mkv|mov)$/i.test(url.split("?")[0]);
    let sameMedia = (window.lastBackgroundVisualUrl === url && !!window.lastBackgroundIsVideo === !!isVideo);
    if(isVideo) {
      backgroundImageCtn.style.backgroundImage = "";
      backgroundVideoEl.hidden = false;
      if(!sameMedia) {
        backgroundVideoEl.src = url;
        backgroundVideoEl.currentTime = 0;
      }
      try { backgroundVideoEl.play().catch(() => {}); } catch(e) { logIgnoredError(e, "updateBackgroundVisual"); }
      userActivationPromise.then(() => backgroundVideoEl.play().catch(console.error));
    } else {
      if(!sameMedia) {
        backgroundImageCtn.style.backgroundImage = `url(${url})`;
        backgroundImageCtn.style.imageRendering = url.endsWith(".gif") ? "pixelated" : "";
      }
      backgroundVideoEl.hidden = true;
      backgroundVideoEl.src = "";
      backgroundVideoEl.pause();
    }
    document.body.classList.add("backgroundImageIsActive");
    let editorVisible = (typeof storyGenerationAreaEl !== "undefined" && !storyGenerationAreaEl.hidden);    
    if(codeDebug){console.log("updateBackgroundVisual : editorVisible : "+editorVisible)};
    if(editorVisible) {
      if(codeDebug){console.log("updateBackgroundVisual : if")};
      topStuffEl.hidden = true;
      toggleOverviewVisibilityEl.hidden = false;
      storyOverviewEl.hidden = true;
    } else {
      if(codeDebug){console.log("updateBackgroundVisual : else")};
      topStuffEl.hidden = false;
      toggleOverviewVisibilityEl.hidden = true;
      storyOverviewEl.hidden = false;
    }
    window.lastBackgroundVisualUrl = url;
    window.lastBackgroundIsVideo = isVideo;
  } else {
    backgroundImageCtn.style.backgroundImage = "";
    backgroundVideoEl.hidden = true;
    backgroundVideoEl.src = "";
    backgroundVideoEl.pause();
    document.body.classList.remove("backgroundImageIsActive");
    topStuffEl.hidden = false;
    storyOverviewEl.hidden = !!storyOverviewEl?.hidden || false;
    window.lastBackgroundVisualUrl = "";
    window.lastBackgroundIsVideo = false;
  }
  updateOverviewToggleText();
}

function applyMusicRepeatMode() {
  musicRepeatMode = normalizeMusicRepeatMode(musicRepeatMode);
  if(typeof backgroundAudioPlayerEl !== "undefined") {
    backgroundAudioPlayerEl.loop = (musicRepeatMode === "repeat");
  }
  if(typeof musicRepeatBtn !== "undefined") {
    musicRepeatBtn.textContent = (musicRepeatMode === "repeat") ? "🔁" : "➡️";
  }
}

function updateMusicPlayback(userInitiated) {
  if(typeof backgroundAudioPlayerEl === "undefined") return;
  let wasPlaying = !backgroundAudioPlayerEl.paused;
  let url = (window.currentBackgroundMusic || "").trim();
  let shouldAutoPlay = !!window.musicAutoPlayNext || (!!userInitiated && !!url);
  window.musicAutoPlayNext = false;
  applyMusicRepeatMode();
  backgroundAudioPlayerEl.autoplay = false;
  backgroundAudioPlayerEl.onended = () => {
    if(musicRepeatMode === "next") {
      window.musicAutoPlayNext = true;
      playNextTrack();
    }
    else if(musicRepeatMode === "repeat") backgroundAudioPlayerEl.currentTime = 0;
  };
  backgroundAudioPlayerEl.onplay = updatePageMusicToggleBtn;
  backgroundAudioPlayerEl.onpause = updatePageMusicToggleBtn;
  backgroundAudioPlayerEl.volume = 0.6;
  if(!url) {
    backgroundAudioPlayerEl.pause();
    backgroundAudioPlayerEl.removeAttribute("src");
    backgroundAudioPlayerEl.hidden = true;
    updatePageMusicToggleBtn();
    return;
  }
  backgroundAudioPlayerEl.hidden = false;
  if(backgroundAudioPlayerEl.src !== url) {
    backgroundAudioPlayerEl.src = url;
    backgroundAudioPlayerEl.currentTime = 0;
  }
  if(shouldAutoPlay) {
    backgroundAudioPlayerEl.play().catch(console.error);
  } else {
    backgroundAudioPlayerEl.pause();
  }
  updatePageMusicToggleBtn();
}

function updatePageMusicToggleBtn() {
  if(typeof pageMusicToggleBtn === "undefined" || typeof backgroundAudioPlayerEl === "undefined") return;
  let hasSong = !!(window.currentBackgroundMusic || "").trim();
  pageMusicToggleBtn.hidden = !hasSong;
  if(!hasSong) return;
  pageMusicToggleBtn.textContent = backgroundAudioPlayerEl.paused ? "🎵" : "⏸️";
}

function togglePageMusicPlayback() {
  if(typeof backgroundAudioPlayerEl === "undefined") return;
  if(backgroundAudioPlayerEl.paused) {
    backgroundAudioPlayerEl.play().then(updatePageMusicToggleBtn).catch(console.error);
  } else {
    backgroundAudioPlayerEl.pause();
    updatePageMusicToggleBtn();
  }
}

function playNextTrack() {
  let list = getCombinedMusicTracks().map(t => t.url).filter(Boolean);
  if(list.length === 0) return;
  let current = window.currentBackgroundMusic || "";
  let idx = list.indexOf(current);
  let next = list[(idx + 1) % list.length];
  if(typeof backgroundAudioPlayerEl !== "undefined" && !backgroundAudioPlayerEl.paused) {
    window.musicAutoPlayNext = true;
  }
  backgroundMusicSelectEl.value = next;
  onMusicSelectChange(true);
}

function playPreviousTrack() {
  let list = getCombinedMusicTracks().map(t => t.url).filter(Boolean);
  if(list.length === 0) return;
  let current = window.currentBackgroundMusic || "";
  let idx = list.indexOf(current);
  let prev = list[(idx - 1 + list.length) % list.length];
  if(typeof backgroundAudioPlayerEl !== "undefined" && !backgroundAudioPlayerEl.paused) {
    window.musicAutoPlayNext = true;
  }
  backgroundMusicSelectEl.value = prev;
  onMusicSelectChange(true);
}

function toggleMusicRepeatMode() {
  musicRepeatMode = (musicRepeatMode === "repeat") ? "next" : "repeat";
  applyMusicRepeatMode();
  requestSaveCurrentStory({debounceMs:300});
  updateMusicPlayback(false);
}

function openStorySettingsModal() {
  if(typeof storySettingsModalEl === "undefined") return;
  storySettingsModalEl.hidden = false;
  try { if(window.updateUiLanguageGate) window.updateUiLanguageGate(); } catch(e) { logIgnoredError(e, "openStorySettingsModal"); }
}

function closeStorySettingsModal(opts) {
  if(typeof storySettingsModalEl === "undefined") return;
  storySettingsModalEl.hidden = true;
}

function normalizeColorScheme(scheme) {
  return (scheme === "dark") ? "dark" : "light";
}

function getActiveColorScheme() {
  let scheme = document.documentElement.style.colorScheme;
  if(scheme !== "dark" && scheme !== "light") {
    scheme = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? "dark" : "light";
  }
  return normalizeColorScheme(scheme);
}

function loadAppThemeSettingsByScheme() {
  if (codeDebug) console.log("loadAppThemeSettingsByScheme");
  let raw = localStorage.themeSettingsByScheme || "";
  let settings = getThemeDefaultsByScheme();
  if(raw) {
    try { settings = normalizeThemeSettingsByScheme(JSON.parse(raw), {allowNull:false}); } catch(e) { console.error(e); }
  }
  for(let scheme of ["light","dark"]) {
    let entry = settings[scheme];
    if(entry?.storyFontFamily) entry.storyFontFamily = parseFontFamilyInput(entry.storyFontFamily);
  }
  window.themeSettingsByScheme = settings;
  return settings;
}

function getEffectiveThemeSettingsByScheme() {
  if(window.currentStoryThemeSettingsByScheme) {
    let storySettings = normalizeThemeSettingsByScheme(window.currentStoryThemeSettingsByScheme, {allowNull:false});
    return storySettings;
  }
  return loadAppThemeSettingsByScheme();
}

function getEffectiveThemeSettings(scheme) {
  scheme = normalizeColorScheme(scheme || getActiveColorScheme());
  let settingsByScheme = getEffectiveThemeSettingsByScheme();
  return settingsByScheme[scheme] || {...getThemeDefaults()};
}

function parseFontFamilyInput(raw) {
  if (codeDebug) console.log("parseFontFamilyInput");
  let val = (raw || "").toString().trim();
  if(!val) return "";
  return val.replace(/^https?:\/\//i, "");
}

function extractFontNameFromInput(raw) {
  let val = (raw || "").toString().trim();
  if(!val) return "";
  val = val.replace(/^https?:\/\//i, "");
  let specimenMatch = val.match(/fonts\.google\.com\/specimen\/([^?#/]+)/i);
  if(specimenMatch && specimenMatch[1]) {
    let name = specimenMatch[1].replace(/\+/g, " ");
    try { name = decodeURIComponent(name); } catch(e) { /* expected: not URL-encoded */ }
    return name.trim();
  }
  let familyMatch = val.match(/[?&]family=([^&#]+)/i);
  if(familyMatch && familyMatch[1]) {
    let name = familyMatch[1].split(":")[0].replace(/\+/g, " ");
    try { name = decodeURIComponent(name); } catch(e) { /* expected: not URL-encoded */ }
    return name.trim();
  }
  return val;
}

function buildThemeAdvancedTextRules(rules) {
  let output = [];
  if(!Array.isArray(rules)) return output;
  for(let r of rules) {
    let pattern = (r?.pattern || "").toString().trim();
    let css = (r?.css || "").toString().trim();
    if(!pattern || !css) continue;
    let regex = null;
    if(/^\/.+\/[gimsuy]*$/.test(pattern)) {
      let lastSlash = pattern.lastIndexOf("/");
      let body = pattern.slice(1, lastSlash);
      let flags = pattern.slice(lastSlash+1) || "g";
      if(!flags.includes("g")) flags += "g";
      try { regex = new RegExp(body, flags); } catch(e) { /* expected: invalid pattern typed by the user */ regex = null; }
    } else {
      let escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      try { regex = new RegExp(escaped, "g"); } catch(e) { /* expected: invalid pattern typed by the user */ regex = null; }
    }
    if(!regex) continue;
    output.push({match: regex, style: css});
  }
  return output;
}

function ensureGoogleFontLoaded(fontName) {
  let name = (fontName || "").toString().trim();
  if(!name) return;
  let safeName = extractFontNameFromInput(name).split(",")[0].replace(/["'<>]/g, "").trim();
  if(!safeName) return;
  let id = "googleFont_" + btoa(safeName).replace(/=+/g, "");
  if(document.getElementById(id)) return;
  let family = encodeURIComponent(safeName).replace(/%20/g, "+");
  let link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  document.head.appendChild(link);
}

function getStoryTextStyleRules() {
  let s = getEffectiveThemeSettings(getActiveColorScheme());
  let userParts = [];
  if(s.userBackgroundColor) userParts.push(`background-color:${s.userBackgroundColor}26; border-left: 4px solid ${s.userBackgroundColor}; padding-left: 8px;`);
  if(s.userTextColor) userParts.push(`color:${s.userTextColor};`);
  if(s.userItalic !== false) userParts.push("font-style:italic;");
  if(s.userBold !== false) userParts.push("font-weight:bold;");
  let userStyle = userParts.join(" ");
  let asteriskParts = [];
  if(s.asteriskColor) asteriskParts.push(`color:${s.asteriskColor};`);
  if(s.asteriskItalic !== false) asteriskParts.push("font-style:italic;");
  if(s.asteriskBold !== false) asteriskParts.push("font-weight:bold;");
  let asteriskStyle = asteriskParts.join(" ");
  let quoteParts = [];
  if(s.quoteColor) quoteParts.push(`color:${s.quoteColor};`);
  else quoteParts.push("color:var(--text-style-rule-quote-color);");
  if(s.quoteItalic !== false) quoteParts.push("font-style:italic;");
  if(s.quoteBold !== false) quoteParts.push("font-weight:bold;");
  let quoteStyle = quoteParts.join(" ");
  let rules = [
    {match: /(\s|^|—)\*\*(.+?)\*\*(?=\s|$|—|\.|,)/g, style: "font-weight:bold;"}, // **Hello World**
    {match: /(?<=[\s(—]|^)\*"(?!\s).*?"\*(?=[\s).—]|$)/g,  style: "color:var(--text-style-rule-asterisk-color); color:light-dark(#303030, #536878); font-style:italic;"}, // *"I can't believe this!"*
    {match: /(?:(?<=\s")|(?<=[\s—]))\*[^ \*"“”][^*"“”]*\*(?![“”])(?=[\s—,."]|$)/g, style: asteriskStyle || "font-style:italic;"}, // *Quoted Text*
    {match: /["“][^"]+?["”]/g,    style: quoteStyle || "color:var(--text-style-rule-quote-color); font-style:italic;"}, // "Hello World"
    {match: /(^|\n)SUMMARY\^[0-9]+: /g, style: "font-weight:bold;"},
    {match: /^>\s?\S+:/g,           style: "font-weight:bold;"}, // : bold
    {match: /^(?!>\s?)[^:]{1,30}?:/g, style: "font-weight:bold;"}, // : bold
    {match: /(^|\n)#+ [^\n]*/g,         style: "font-weight:bold;"},
    {match: /(^|\n)>[^\n]*/g,           style: userStyle || "color:light-dark(#7c3e00, #ffc86e); font-style:italic; background-color: #ffcc8026; border-left: 4px solid #FFCC80; padding-left: 8px;"}, // > User Input
    {match: /<[^>\n]+>/g, style: "color:DimGray ;"}, // v2.3.0: <update_marker_*> no longer exist in the text (cursors in story data); any angle-bracket tag a user/AI writes is simply dimmed and stays clickable.
  ];
  let advanced = buildThemeAdvancedTextRules(s.advancedRules || []);
  if(advanced.length) rules = rules.concat(advanced);
  return rules;
}

function applyTextStyleRulesToEditor() {
  let rules = getStoryTextStyleRules();
  let applyToEditor = (el, extraRules) => {
    if(!el) return;
    let r = (extraRules && extraRules.length) ? rules.concat(extraRules) : rules;
    if(el.setTextStyleRules) el.setTextStyleRules(r);
    else if(el.updateTextStyleRules) el.updateTextStyleRules(r);
  };
  if(typeof storySoFarEl !== "undefined") applyToEditor(storySoFarEl);
  if(window.notepadEditorEl) applyToEditor(notepadEditorEl, getBibleHighlightRules());
}

function applyThemeSettings() {
  if (codeDebug) console.log("applyThemeSettings");
  let scheme = getActiveColorScheme();
  let s = getEffectiveThemeSettings(scheme);
  let defaultText = (scheme === "light") ? "black" : "#bebebe";
  let defaultStoryBg = (scheme === "light") ? "#fafafa" : "#000000";
  let defaultUserBg = (scheme === "light") ? "#fafafa00" : "#00000000";
  let textColor = s.storyTextColor || defaultText;
  let bgColor = s.storyBackgroundColor || defaultStoryBg;
  let userBgColor = s.userBackgroundColor || defaultUserBg;
  let userTextColor = s.userTextColor || defaultText;
  let fontValue = parseFontFamilyInput(s.storyFontFamily || "");
  let fontName = extractFontNameFromInput(fontValue);
  if(typeof storySoFarEl !== "undefined") {
    if(fontName) ensureGoogleFontLoaded(fontName);
    storySoFarEl.style.color = textColor;
    storySoFarEl.style.fontFamily = fontName || "";
    storySoFarEl.style.fontSize = "";
    storySoFarEl.style.lineHeight = "";
    storySoFarEl.style.border = "";
  }
  if(window.notepadEditorEl) {
    if(fontName) ensureGoogleFontLoaded(fontName);
    notepadEditorEl.style.color = textColor;
    notepadEditorEl.style.fontFamily = fontName || "";
    notepadEditorEl.style.fontSize = "";
    notepadEditorEl.style.lineHeight = "";
    notepadEditorEl.style.border = "";
  }
  if(typeof storyOverviewEl !== "undefined") {
    storyOverviewEl.style.border = "";
  }
  if(typeof whatHappensNextEl !== "undefined") {
    whatHappensNextEl.style.border = "";
  }
  document.documentElement.style.setProperty('--text-style-rule-quote-color', textColor);
  applyTextStyleRulesToEditor();
  updateThemeDependentVars(bgColor, scheme);
}

function updateThemeDependentVars(bgColor, scheme) {
  let normalBg = bgColor || (scheme === "light" ? "#fafafa" : "#000000");
  let activeBg = addAlphaToColor(normalBg, 0.78);
  document.documentElement.style.setProperty('--bg-story', normalBg);
  document.documentElement.style.setProperty('--background-image-active-textbox-background-color', activeBg);
  document.documentElement.style.setProperty('--background-image-active-box-shadow-color', scheme === "light" ? "#fafafa" : "#000000");
}

function addAlphaToColor(color, alpha) {
  let hex = color.trim();
  if(/^#([0-9a-f]{3}){1,2}$/i.test(hex)) {
    if(hex.length === 4) hex = "#" + hex[1]+hex[1]+hex[2]+hex[2]+hex[3]+hex[3];
    let r = parseInt(hex.slice(1,3),16);
    let g = parseInt(hex.slice(3,5),16);
    let b = parseInt(hex.slice(5,7),16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  if(/^rgb\(/i.test(color)) return color.replace(/^rgb\(/i, "rgba(").replace(/\)$/, `,${alpha})`);
  if(/^rgba\(/i.test(color)) return color.replace(/,[^,]+\)$/, `,${alpha})`);
  return color;
}
