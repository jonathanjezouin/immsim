// Hidden threads of the story: the window where the player sees that they exist, proposes one, reveals or
// cuts them, and sets the rules of the story. Also the small notices shown at the bottom of the screen.
// Plain script loaded by index.html; its functions are global. How threads live: src/sim-world.js.

function showStoryDriveNotice(text) {
  try {
    if(typeof storyDriveNoticeEl === "undefined" || !storyDriveNoticeEl) return;
    storyDriveNoticeEl.textContent = text;
    storyDriveNoticeEl.hidden = false;
    clearTimeout(window.storyDriveNoticeTimeout);
    window.storyDriveNoticeTimeout = setTimeout(() => { try { storyDriveNoticeEl.hidden = true; } catch(e) { logIgnoredError(e, "showStoryDriveNotice"); } }, 6000);
  } catch(e) { console.error(e); }
}

// Quick button: how many threads, never what they are.
function updateStoryDriveUI() {
  try {
    let sim = getLifeSim(), live = sim.threadsOff ? [] : getSimActiveThreads(sim), el = id => document.getElementById(id);
    el("storyDriveQuickBtn")?.classList.toggle("hasContent", live.length > 0);
    if(el("storyDriveQuickBadgeEl")) el("storyDriveQuickBadgeEl").textContent = live.length || "";
    if(el("storyDriveQuickDotEl")) el("storyDriveQuickDotEl").hidden = !live.length;
  } catch(e) { console.error(e); }
}

function openStoryDriveModal() {
  renderStoryDriveModal();
  if(typeof storyDriveModalEl !== "undefined" && storyDriveModalEl) storyDriveModalEl.hidden = false;
}
function closeStoryDriveModal() {
  if(typeof storyDriveModalEl !== "undefined" && storyDriveModalEl) storyDriveModalEl.hidden = true;
  window.storyDriveRevealed = false;
}
function toggleStoryDriveReveal() {
  window.storyDriveRevealed = !window.storyDriveRevealed;
  renderStoryDriveModal();
}

// ── Changes made by the player: they survive a cancelled passage (rev). ──
function saveSimThreads(statusText) {
  requestSaveCurrentStory({debounceMs: 400});
  updateStoryDriveUI();
  renderStoryDriveModal(statusText);
}
function setSimThreadsOff(off) { getLifeSim().threadsOff = !!off; saveSimThreads(); }

function proposeSimThread() {
  let sim = getLifeSim(), text = simText(document.getElementById("simThreadIdeaEl")?.value, 400);
  if(!text) return renderStoryDriveModal(simT("Écris d'abord ton idée.", "Write your idea first."));
  if(getSimActiveThreads(sim).length >= 3) return renderStoryDriveModal(simT("Trois fils au plus : coupes-en un d'abord.", "Three threads at most: cut one first."));
  document.getElementById("simThreadIdeaEl").value = "";
  sim.threads.push(normalizeSimThread({kind: "player", by: "player", aim: text, n: sim.turn, rev: 1}));
  sim.threadsOff = false;
  saveSimThreads(simT("C'est noté. Le fil se nouera de lui-même, dès le prochain passage.", "Noted. The thread will tie itself, from the next passage on."));
}
function cutSimThread(id) {
  let h = getLifeSim().threads.find(h => h.id === id);
  if(!h) return;
  Object.assign(h, {state: "cut", next: "", rev: h.rev + 1});
  let sim = getLifeSim();
  if(sim.move?.id === id) sim.move = null;
  if(sim.hook?.id === id) sim.hook = null;
  saveSimThreads(simT("Fil coupé : l'histoire n'y reviendra plus d'elle-même.", "Thread cut: the story will not return to it by itself."));
}
function hastenSimThread(id) {
  let h = getLifeSim().threads.find(h => h.id === id);
  if(!h) return;
  h.due = getSimNow(getNotebookDataForScope("bible")) || 1; // now, not long ago: it must happen with the hero
  h.rev++;
  saveSimThreads(simT("Il se manifestera bientôt.", "It will show itself soon."));
}
function forgetSimThreads() {
  let sim = getLifeSim();
  sim.threads = sim.threads.filter(h => h.state === "on");
  saveSimThreads();
}
function setSimCharter(key, value) {
  let c = getLifeSim().charter, set = value ? [...c.set, key] : c.set.filter(k => k !== key); // normalizing keeps only the keys that can be deduced
  Object.assign(c, normalizeSimCharter({...c, [key]: value, set}));
  saveSimThreads();
}

// The world turn asked for by the player.
async function searchSimThread() {
  if(window.currentlyGenerating || isBibleBusy()) return renderStoryDriveModal(uiT("bible.busy"));
  let sim = getLifeSim(), before = sim.threads.length, storyId = window.currentStoryId, epoch = window.bibleUpdateEpoch;
  if(!storySoFarEl.value.trim() || !getSimNow(getNotebookDataForScope("bible"))) return renderStoryDriveModal(simT("Commence d'abord l'histoire : les fils naissent de ce qui s'y passe.", "Begin the story first: threads are born from what happens in it."));
  renderStoryDriveModal(simT("Le monde réfléchit…", "The world is thinking…"));
  sim.born = 0;
  let ok = await queueBibleReading(() => runSimWorldTurn(storySoFarEl.value, () => window.currentStoryId !== storyId || window.bibleUpdateEpoch !== epoch, true));
  renderStoryDriveModal(ok !== true ? simT("Pas de réponse : réessaie plus tard.", "No answer: try again later.") : getLifeSim().threads.length > before ? simT("Un nouveau fil s'est noué, en secret.", "A new thread has been tied, in secret.") : simT("Le monde a avancé, sans nouveau fil : l'histoire n'en contenait pas le germe.", "The world has moved, without a new thread: the story did not hold its seed."));
}

// ── Window ──
function renderStoryDriveModal(statusText) {
  try {
    if(typeof storyDriveBodyEl === "undefined" || !storyDriveBodyEl) return;
    let sim = getLifeSim(), c = sim.charter, show = !!window.storyDriveRevealed, live = getSimActiveThreads(sim), over = sim.threads.filter(h => h.state !== "on"), idea = document.getElementById("simThreadIdeaEl")?.value ?? "";
    let secret = text => show ? escapeHtml(text) : `<span class="storyDriveBlurred" style="user-select:none;" aria-hidden="true">${simT("secret bien gardé", "well kept secret")}</span>`;
    let known = h => h.done.filter(d => show || !d.off), select = (key, list) => `<select onchange="setSimCharter('${key}', this.value)">${simOptions(c.done || !["magic", "violence", "scale", "contact"].includes(key) ? list : [["", simT("À déduire", "To be deduced")], ...list], knowsSimCharter(c, key) || ["pace"].includes(key) ? c[key] : "")}</select>`;
    let html = [`<div class="modalSection" style="text-align:left;line-height:1.5;font-size:88%;">
      <p style="margin-top:0;">${simT("Des affaires en cours se nouent en secret : quelqu'un poursuit un but, une menace approche, une promesse attend. Seule la prochaine étape est décidée, d'après ce que tu fais vraiment. Un fil peut aboutir, échouer ou s'éteindre ; tu peux toujours l'ignorer.", "Matters under way are tied in secret: someone pursues a goal, a threat draws near, a promise waits. Only the next step is decided, from what you really do. A thread may succeed, fail or die out; you may always ignore it.")}</p>
      <label><input type="checkbox"${sim.threadsOff ? "" : " checked"} onchange="setSimThreadsOff(!this.checked)"> ${simT("Fils cachés actifs", "Hidden threads on")}</label></div>`];
    for(let h of live) {
      let k = SIM_THREAD_KINDS[h.kind], facts = known(h);
      html.push(`<div class="storyDriveStepRow"><b>${k[2]} ${simT(k[0], k[1])}</b> <span style="opacity:0.75;">· ${!h.next && !h.done.length ? simT("se noue", "being tied") : h.done.length ? simT(`${h.done.length} étape(s) passée(s)`, `${h.done.length} step(s) passed`) : simT("rien n'a encore paru", "nothing has shown yet")}</span>
        <div>${h.by === "player" && h.kind === "player" ? escapeHtml(h.aim) : secret([h.title, h.aim].filter(Boolean).join(" → "))}</div>
        ${facts.length ? `<div style="opacity:0.8;font-size:92%;">✓ ${facts.map(d => escapeHtml(d.w) + (d.off ? simT(" (sans toi)", " (without you)") : "")).join("<br>✓ ")}</div>` : ""}
        ${show && h.next ? `<div>▶ ${escapeHtml(h.next)}</div>` : ""}
        <div class="simButtons">${h.next ? `<button onclick="hastenSimThread('${h.id}')">${simT("Hâter", "Hasten")}</button>` : ""}<button class="btn-danger" onclick="cutSimThread('${h.id}')">${simT("Couper", "Cut")}</button></div></div>`);
    }
    if(!live.length) html.push(`<div class="storyDriveStepRow">${simT("Aucun fil pour l'instant. Ils naissent d'eux-mêmes au bout de quelques passages.", "No thread for now. They are born by themselves after a few passages.")}</div>`);
    if(over.length) {
      let ends = {won: simT("abouti", "reached"), lost: simT("échoué", "failed"), dropped: simT("éteint", "died out"), cut: simT("coupé", "cut")};
      html.push(`<details class="storyDriveStepRow"><summary>${simT("Fils terminés", "Finished threads")} (${over.length})</summary>${over.map(h => `<div>${SIM_THREAD_KINDS[h.kind][2]} ${escapeHtml(h.title || h.aim)} · ${ends[h.state]}${h.end ? " : " + escapeHtml(h.end) : ""}</div>`).join("")}<div class="simButtons"><button onclick="forgetSimThreads()">${simT("Vider cette liste", "Clear this list")}</button></div></details>`);
    }
    html.push(`<div class="simButtons">${live.length ? `<button onclick="toggleStoryDriveReveal()">${show ? simT("🔒 Refermer", "🔒 Seal again") : simT("👁 Révéler (gâche la surprise)", "👁 Reveal (spoils the surprise)")}</button>` : ""}<button onclick="searchSimThread()">${simT("Faire vivre le monde maintenant", "Let the world move now")}</button></div>`);
    html.push(`<div class="modalSection" style="text-align:left;font-size:88%;"><label>${simT("Proposer un fil", "Suggest a thread")}<textarea id="simThreadIdeaEl" rows="2" style="width:100%;box-sizing:border-box;margin-top:0.2rem;" placeholder="${simT("ex. mon frère disparu a laissé une dette ; je voudrais retrouver Léa peu à peu", "e.g. my missing brother left a debt; I would like to win Lea back little by little")}">${escapeHtml(idea)}</textarea></label><div class="simButtons"><button onclick="proposeSimThread()">${simT("Proposer", "Suggest")}</button></div></div>`);
    html.push(`<div class="modalSection" style="text-align:left;font-size:88%;"><b>${simT("Règles de cette histoire", "Rules of this story")}</b><div class="simNote">${c.done ? simT("Déduites de ta présentation : corrige-les si besoin.", "Deduced from your overview: correct them if needed.") : simT("Elles seront déduites de ta présentation ; tu peux aussi les fixer.", "They will be deduced from your overview; you can also set them.")} ${simT("Aucun événement ne les franchit.", "No event crosses them.")}</div>
      <label class="simField"><span>${simT("Surnaturel", "Supernatural")}</span><span>${select("magic", [["no", simT("Jamais", "Never")], ["subtle", simT("Rare et ambigu", "Rare and ambiguous")], ["yes", simT("Fait partie du monde", "Part of the world")]])}</span></label>
      <label class="simField"><span>${simT("Violence", "Violence")}</span><span>${select("violence", [["none", simT("Aucune", "None")], ["real", simT("Rare et réaliste", "Rare and realistic")], ["dark", simT("Monde dur", "Harsh world")]])}</span></label>
      <label class="simField"><span>${simT("Ampleur", "Scale")}</span><span>${select("scale", [["daily", simT("Vie quotidienne", "Daily life")], ["notable", simT("Une vie peut basculer", "A life may change")], ["epic", simT("Grands enjeux", "Great stakes")]])}</span></label>
      <label class="simField"><span>${simT("Contact à distance", "Distant contact")}</span><span>${select("contact", [["phone", simT("Téléphone, messages", "Phone, messages")], ["letter", simT("Lettres, messagers", "Letters, messengers")], ["none", simT("Aucun", "None")]])}</span></label>
      <label class="simField"><span>${simT("Rythme des imprévus", "Pace of surprises")}</span><span>${select("pace", [["calm", simT("Calme", "Calm")], ["normal", simT("Normal", "Normal")], ["lively", simT("Animé", "Lively")]])}</span></label>
      <label class="simField"><span>${simT("À ne jamais amener", "Never bring in")}</span><span><input class="simText" type="text" maxlength="200" placeholder="${simT("ex. maladie, infidélité", "e.g. illness, infidelity")}" value="${escapeHtml(c.not)}" onchange="setSimCharter('not', this.value)"></span></label></div>`);
    html.push(`<div id="storyDriveStatusEl" role="status" style="min-height:1.1rem;font-size:82%;margin-top:0.5rem;text-align:left;">${escapeHtml(statusText || "")}</div>`);
    storyDriveBodyEl.innerHTML = html.join("\n");
  } catch(e) { console.error(e); }
}
