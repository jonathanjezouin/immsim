// User interface: renders the game state and forwards user actions to Game.
// Layout (mobile first): top bar (clock, trackers, shortcuts), story in the middle, input and buttons at the bottom.

const UI = (() => {
  const SHORTCUTS = [
    { label: "👀 Look around", text: "I look around." },
    { label: "⏳ Wait", text: "I wait a few minutes." },
    { label: "🎒 Check my things", text: "I check what I am carrying." },
    { label: "💬 Say…", text: 'I say: "' },
  ];

  const el = {};
  let bibleOpen = false;
  let debugOpen = false;
  let debugNumbers = false; // numbers on the chips (debug only, never saved)
  let clothesOpen = false;
  let moneyOpen = false;
  let needsFolded = false; // the grid of needs is folded to its chips that matter
  let openItem = null; // the garment whose card is open in the Clothes panel
  let clothesTab = "worn"; // the tab of the Clothes panel
  let validationOpen = false;
  let validationAuto = false; // the page is sending the steps one after the other
  let validationMessage = "";
  let validationManual = loadManual(); // the owner's verdicts of the validation page, { <action id>: { state, num, ok, note } }
  let selectedChip = null; // the tracker whose phrase is shown under the top bar

  function $(id) { return document.getElementById(id); }
  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function init() {
    for (const id of ["clock", "clockDay", "clockTime", "trackers", "shortcuts", "story", "statusBar", "input", "sendBtn", "regenBtn",
      "deleteBtn", "stopBtn", "menu", "menuBtn", "bibleBtn", "biblePanel", "bibleBody", "bibleCloseBtn", "exportBtn", "importBtn",
      "importFile", "newGameBtn", "clockPlace", "trackerDetail", "clothesBtn", "clothesGlance", "moneyGlance", "clothesPanel", "clothesBody", "clothesCloseBtn", "moneyBtn", "moneyPanel", "moneyBody", "moneyCloseBtn", "validationBtn", "validationPanel", "validationBody", "validationCloseBtn", "needsBtn", "debugBtn", "debugPanel", "debugText", "debugCloseBtn", "debugNumbers"]) el[id] = $(id);

    Game.hooks.onChange = render;
    Game.hooks.onStream = updateStreaming;

    el.sendBtn.addEventListener("click", send);
    el.input.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
    el.input.addEventListener("input", autosizeInput);
    el.regenBtn.addEventListener("click", () => Game.regenerateLast());
    el.deleteBtn.addEventListener("click", () => { if (confirm("Delete the last turn and undo its effects?")) Game.deleteLast(); });
    el.stopBtn.addEventListener("click", () => Game.stop());

    el.menuBtn.addEventListener("click", (e) => { e.stopPropagation(); el.menu.hidden = !el.menu.hidden; });
    document.addEventListener("click", (e) => { if (!el.menu.contains(e.target)) el.menu.hidden = true; });
    el.exportBtn.addEventListener("click", exportFile);
    el.importBtn.addEventListener("click", () => el.importFile.click());
    el.importFile.addEventListener("change", importFile);
    el.newGameBtn.addEventListener("click", () => {
      el.menu.hidden = true;
      if (confirm("Start a new game? The current game is lost unless you exported it.")) Game.newGame();
    });

    el.bibleBtn.addEventListener("click", () => { bibleOpen = true; renderBible(); el.biblePanel.hidden = false; });
    el.bibleCloseBtn.addEventListener("click", () => { bibleOpen = false; el.biblePanel.hidden = true; });

    el.clothesBtn.addEventListener("click", () => { el.menu.hidden = true; clothesOpen = true; renderClothes(); el.clothesPanel.hidden = false; });
    el.moneyBtn.addEventListener("click", () => { el.menu.hidden = true; moneyOpen = true; renderMoney(); el.moneyPanel.hidden = false; });
    el.moneyCloseBtn.addEventListener("click", () => { moneyOpen = false; el.moneyPanel.hidden = true; });
    el.clothesCloseBtn.addEventListener("click", () => { clothesOpen = false; el.clothesPanel.hidden = true; });
    el.validationBtn.addEventListener("click", () => { el.menu.hidden = true; validationOpen = true; renderValidation(); el.validationPanel.hidden = false; });
    el.validationCloseBtn.addEventListener("click", () => { validationOpen = false; el.validationPanel.hidden = true; });
    el.needsBtn.addEventListener("click", () => { el.menu.hidden = true; Game.setPref("needsDisplay", game.prefs.needsDisplay === "always" ? "relevant" : "always"); });
    el.debugBtn.addEventListener("click", () => { el.menu.hidden = true; debugOpen = true; renderDebug(); el.debugPanel.hidden = false; });
    el.debugCloseBtn.addEventListener("click", () => { debugOpen = false; el.debugPanel.hidden = true; });
    el.debugNumbers.addEventListener("change", () => { debugNumbers = el.debugNumbers.checked; renderTrackers(); });

    renderShortcuts();
    render();
  }

  // ---- Rendering ----

  function render() {
    renderClock();
    renderGlance();
    el.needsBtn.textContent = game.prefs && game.prefs.needsDisplay === "always" ? "👁 Needs: always shown (tap for: when it matters)" : "👁 Needs: when it matters (tap for: always)";
    renderTrackers();
    renderStory();
    renderComposer();
    renderShortcutsVisibility();
    if (bibleOpen && !el.biblePanel.contains(document.activeElement)) renderBible();
    if (debugOpen) renderDebug();
    if (clothesOpen) renderClothes();
    if (moneyOpen) renderMoney();
    if (validationOpen) renderValidation();
  }

  // The chips of the top bar: only what the hero feels (signifiers), never numbers (unless the debug option is on).
  // "relevant" shows only the trackers that left their neutral band; "always" (the default) shows all of them in three
  // groups, the neutral ones quietly, so that the player can see what the game follows. The grid can be folded.
  function renderTrackers() {
    const always = game.prefs && game.prefs.needsDisplay === "always";
    const options = { numbers: debugNumbers };
    const clothesChips = (() => { const now = Game.clothesNow(); return now ? ClothingView.chips(now.wardrobe, now.profile) : []; })();
    const all = always ? BodyView.allChips(game.body, game.bodyInfo, options) : [];
    const chips = always ? all : BodyView.chips(game.body, game.bodyInfo, options);
    const everyChip = chips.concat(clothesChips);
    const chipNode = (chip) => {
      const text = `${chip.icon} ${chip.name}${debugNumbers ? " " + chip.value : ""}${BodyView.arrow(chip.trend)}`;
      const b = make("button", "bchip" + (chip.tone ? " t-" + chip.tone : "") + (selectedChip === chip.id ? " selected" : ""), text);
      b.dataset.tracker = chip.id;
      b.title = chip.label;
      b.addEventListener("click", () => { selectedChip = selectedChip === chip.id ? null : chip.id; renderTrackers(); });
      return b;
    };
    el.trackers.textContent = "";
    el.trackers.classList.toggle("grid", always && !needsFolded);
    if (always && all.length) {
      const watch = all.filter((c) => !c.neutral).length + clothesChips.length;
      const fold = make("button", "foldBtn", (needsFolded ? "▸ Needs" : "▾ Needs") + (needsFolded && watch ? ` (${watch} to watch)` : ""));
      fold.id = "needsFold";
      fold.addEventListener("click", () => { needsFolded = !needsFolded; renderTrackers(); });
      el.trackers.append(fold);
    }
    if (always && !needsFolded && all.length) {
      for (const g of BodyView.GROUPS) {
        const members = all.filter((c) => c.group === g.id);
        if (!members.length) continue;
        const row = make("div", "ngroup");
        row.append(make("span", "ngName", g.name));
        for (const chip of members) row.append(chipNode(chip));
        el.trackers.append(row);
      }
      if (clothesChips.length) {
        const row = make("div", "ngroup");
        row.append(make("span", "ngName", "Clothes"));
        for (const chip of clothesChips) row.append(chipNode(chip));
        el.trackers.append(row);
      }
    } else {
      for (const chip of (always ? all.filter((c) => !c.neutral) : chips).concat(clothesChips)) el.trackers.append(chipNode(chip));
    }
    const shown = everyChip.find((c) => c.id === selectedChip);
    if (!shown) selectedChip = null;
    el.trackerDetail.hidden = !shown;
    el.trackerDetail.textContent = shown ? BodyView.chipDetail(shown) : "";
  }

  // The short words under the Clothes and Money buttons: how the outfit reads here, how the balance reads.
  function renderGlance() {
    const now = Game.clothesNow();
    const a = now && now.assessment;
    el.clothesGlance.textContent = a && a.overall ? String(a.overall.label || "") : "";
    const band = game.money ? Money.band(game.money) : null;
    el.moneyGlance.textContent = band ? band.label : "";
  }

  function renderDebug() {
    el.debugText.textContent = BodyView.debugText({
      body: game.body, bodyInfo: game.bodyInfo, seed: game.seed, rngState: game.rng ? game.rng.getState() : null,
      clockMs: game.clockMs, lastTurn: Game.lastTurn(),
    }) + "\n\n" + ClothingView.debugText(clothesData()) + "\n\n" + Money.debugText(game.money, game.clockMs) + "\n\n" + Marks.debugText(game.marks, game.wardrobe, game.clockMs);
  }

  function clothesData() {
    const now = Game.clothesNow();
    return now || { wardrobe: null };
  }

  // The "Money & routine" panel: the balance, where it comes from (the job and its hours), what is coming, the fixed costs and
  // what is left each month, the week, the latest entries. Phrases only; the numbers are money, not engine values.
  function renderMoney() {
    const body = el.moneyBody;
    body.textContent = "";
    const data = Money.panel(game.money, game.clockMs);
    if (!data) { body.append(make("p", "note", "The money is created by the first turn.")); return; }
    const sum = Money.summary(game.money);
    const rt = game.routine ? Routine.panel(game.routine, game.clockMs) : null;
    const section = (title) => body.append(make("h3", "", title));
    body.append(make("p", "big", data.balance), make("p", "", data.band), make("p", "note", data.overdraft));
    section(game.routine && game.routine.job && game.routine.job.learning ? "Studies and income" : "Job and income");
    if (rt) body.append(make("p", "", rt.job));
    body.append(make("p", "", "Income: " + sum.pay + "."));
    if (rt) {
      body.append(make("p", "note", `Right now: ${rt.status}.` + (rt.next ? ` Next: ${rt.next}.` : "")));
      if (rt.regular.length) for (const l of rt.regular) body.append(make("p", "note", l));
    }
    section("Coming up");
    for (const l of data.soon) body.append(make("p", "", l));
    if (!data.soon.length) body.append(make("p", "note", "Nothing due soon."));
    section("Fixed costs");
    const table = make("div", "costs");
    for (const c of sum.costs) { const row = make("div", "costRow"); row.append(make("span", "", c.label), make("span", "note", c.text)); table.append(row); }
    const total = make("div", "costRow total"); total.append(make("span", "", "Total"), make("span", "", sum.outgoings));
    const left = make("div", "costRow total"); left.append(make("span", "", "Left over"), make("span", sum.positive ? "pos" : "neg", sum.leftover));
    table.append(total, left);
    body.append(table);
    if (rt) {
      section("This week");
      for (const d of rt.week) {
        const row = make("div", "weekRow" + (d.today ? " today" : ""));
        row.append(make("span", "weekDay", d.label + (d.pay ? " 💰" : "")));
        const items = make("span", "weekItems");
        if (d.leave) items.append(make("div", "note", `on leave (${d.leave})`));
        for (const t of d.items) items.append(make("div", "", t));
        if (!d.items.length && !d.leave) items.append(make("div", "note", "nothing planned"));
        row.append(items);
        body.append(row);
      }
      body.append(make("p", "note", `Usual sleep: ${rt.sleep}.`));
    }
    if (data.ledger.length) { section("Latest"); for (const l of data.ledger) body.append(make("p", "note", l)); }
  }

  // The Clothes panel, in three tabs: Worn (by region, outermost first, short names, one line of state), Wardrobe (only what is
  // within reach) and Body (marks, parcels, people, intimate scenes). Phrases only, no numbers. Nothing here acts on the game:
  // every action goes through the input and the AI.
  const CLOTHES_TABS = [["worn", "Worn"], ["wardrobe", "Wardrobe"], ["body", "Body"]];
  function renderClothes() {
    const now = Game.clothesNow();
    const body = el.clothesBody;
    body.textContent = "";
    if (!now) { body.append(make("p", "note", "The clothes are created by the first turn.")); return; }
    const data = ClothingView.panel(now);
    const tabs = make("div", "tabs");
    for (const [id, name] of CLOTHES_TABS) {
      const t = make("button", "tab" + (clothesTab === id ? " on" : ""), name);
      t.dataset.tab = id;
      t.addEventListener("click", () => { clothesTab = id; renderClothes(); });
      tabs.append(t);
    }
    body.append(tabs);
    const section = (title) => body.append(make("h3", "", title));
    // A list of garments: tap one to read its card (details only, nothing is done to the garment).
    const itemList = (items, dim) => {
      const ul = make("ul", "gear");
      for (const i of items) {
        const li = make("li", "item" + (dim ? " note" : "") + (openItem === i.id ? " open" : ""), i.name);
        li.dataset.item = i.id;
        if (i.notes.length) li.append(make("span", "tag", i.notes.join(" · ")));
        li.addEventListener("click", () => { openItem = openItem === i.id ? null : i.id; renderClothes(); });
        ul.append(li);
        if (openItem === i.id) {
          const card = ClothingView.itemCard(now.wardrobe, i.id, now.place);
          if (card) {
            const box = make("li", "itemCard");
            box.append(make("div", "cardTitle", card.title));
            for (const line of card.lines) box.append(make("div", "", line));
            ul.append(box);
          }
        }
      }
      return ul;
    };
    if (clothesTab === "worn") {
      if (data.weather) body.append(make("p", "note", data.weather));
      for (const r of data.regions) {
        const row = make("div", "region");
        row.append(make("div", "regionName", r.name));
        if (r.items.length) row.append(itemList(r.items)); else row.append(make("div", "note", r.id === "extras" ? "" : "bare"));
        body.append(row);
      }
      const state = data.comfort.length ? data.comfort.join("; ") + "." : "Nothing bothers me.";
      section("State");
      body.append(make("p", "", state));
      if (data.appearance.length) body.append(make("p", "note", data.appearance[0]));
      if (data.exposure.length || data.appearance.length > 1) {
        const more = make("details");
        more.append(make("summary", "", "More"));
        for (const line of data.exposure.concat(data.appearance.slice(1))) more.append(make("p", "note", line));
        body.append(more);
      }
    } else if (clothesTab === "wardrobe") {
      if (data.shop) {
        section(`In this ${data.shop.kind} (${data.shop.hours})`);
        if (data.shop.open && data.shop.offers.length) { const l = make("ul"); for (const o of data.shop.offers) l.append(make("li", "", o)); body.append(l); }
      }
      section("Within reach");
      if (!data.wardrobe.here.length) body.append(make("p", "note", "No clothes here."));
      for (const c of data.wardrobe.here) {
        body.append(make("p", "here", `${c.name} (${c.items.length})`));
        body.append(itemList(c.items));
      }
      if (data.wardrobe.elsewhere) body.append(make("p", "note", `Elsewhere: ${data.wardrobe.elsewhere.count} items (${data.wardrobe.elsewhere.places.join(", ")}).`));
    } else {
      if (data.marks.length) {
        section("Marks on the body");
        const ml = make("ul");
        for (const m of data.marks) ml.append(make("li", m.showing === "hidden" ? "note" : "", m.label + (m.showing === "hidden" ? " (hidden)" : m.showing === "partly" ? " (partly visible)" : "")));
        body.append(ml);
      }
      if (data.orders.length) {
        section("Parcels on the way");
        const ol = make("ul");
        for (const o of data.orders) ol.append(make("li", "", `${o.label}: due ${o.due}`));
        body.append(ol);
      }
      if (data.people && data.people.length) {
        section("People");
        const pl = make("ul");
        for (const p of data.people) pl.append(make("li", "", `${p.name}${p.present ? " (here)" : ""}: ${p.line}`));
        body.append(pl);
      }
      if (data.intimacy) {
        section("Intimate scenes (adults)");
        const sel = make("select");
        for (const t of Object.keys(INTIMACY_TONES)) { const o = make("option", "", t); o.value = t; if (t === data.intimacy.tone) o.selected = true; sel.append(o); }
        sel.onchange = () => Game.setTone(sel.value);
        const row = make("p", "note", "How openly they are written: ");
        row.append(sel);
        body.append(row);
        if (data.intimacy.scene) body.append(make("p", "note", "A scene is under way with " + data.intimacy.scene + "."));
      }
      if (!data.marks.length && !data.orders.length && !(data.people && data.people.length) && !data.intimacy) body.append(make("p", "note", "Nothing to show here yet."));
    }
  }

  function renderClock() {
    const last = Game.lastTurn();
    const pending = game.busy || (last && last.dirty);
    el.clock.classList.toggle("pending", !!pending);
    el.clockPlace.hidden = !game.place;
    el.clockPlace.textContent = game.place ? "📍 " + (game.place.name || game.place.kind) : "";
    if (game.clockMs == null) {
      el.clockDay.textContent = "No time yet";
      el.clockTime.textContent = "--:--";
    } else {
      const f = Clock.format(game.clockMs);
      el.clockDay.textContent = `${f.weekday} ${f.date}`;
      el.clockTime.textContent = f.time;
    }
  }

  function renderShortcuts() {
    for (const s of SHORTCUTS) {
      const b = make("button", "chip", s.label);
      b.addEventListener("click", () => insertIntoInput(s.text));
      el.shortcuts.append(b);
    }
  }
  function renderShortcutsVisibility() { el.shortcuts.hidden = game.phase === "setup"; }

  function insertIntoInput(text) {
    if (game.busy) return;
    const cur = el.input.value;
    el.input.value = cur && !/\s$/.test(cur) ? cur + " " + text : cur + text;
    el.input.focus();
    autosizeInput();
  }

  function renderStory() {
    if (!game.busy && document.activeElement && document.activeElement.classList.contains("narration")) return; // the player is typing in it
    const nearBottom = el.story.scrollHeight - el.story.scrollTop - el.story.clientHeight < 120;
    el.story.textContent = "";
    if (!game.turns.length) {
      el.story.append(make("p", "empty", "Describe your hero and the world in a few words below, then tap Begin. The first turn will set up the story and the clock from your description."));
      return;
    }
    game.turns.forEach((turn, i) => {
      const isLast = i === game.turns.length - 1;
      const wrap = make("div", "turn");
      const action = make("p", "action");
      if (turn.isInit) action.append(make("span", "label", "Setup"));
      action.append(document.createTextNode(turn.action));
      wrap.append(action);

      const narration = make("div", "narration", turn.narration || (game.busy && isLast ? "…" : ""));
      wrap.append(narration);
      if (isLast && !game.busy) {
        makeEditable(narration);
        const tools = make("div", "narrationTools");
        const arrow = make("button", "arrowBtn", "➤");
        arrow.title = "Let the AI continue this paragraph";
        arrow.addEventListener("click", () => Game.autocompleteLast());
        tools.append(arrow);
        wrap.append(tools);
      }
      el.story.append(wrap);
    });
    if (nearBottom || game.busy) el.story.scrollTop = el.story.scrollHeight;
  }

  function makeEditable(node) {
    node.contentEditable = "plaintext-only";
    if (node.contentEditable !== "plaintext-only") node.contentEditable = "true"; // browsers without plaintext-only
    node.addEventListener("input", () => { Game.onNarrationEdited(node.innerText); renderClock(); renderComposer(); });
    node.addEventListener("paste", (e) => {
      e.preventDefault();
      document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain"));
    });
  }

  // While the AI streams, only the last narration changes (no full re-render).
  function updateStreaming(text) {
    const nodes = el.story.querySelectorAll(".narration");
    const node = nodes[nodes.length - 1];
    if (!node) return;
    const nearBottom = el.story.scrollHeight - el.story.scrollTop - el.story.clientHeight < 120;
    node.textContent = text;
    if (nearBottom) el.story.scrollTop = el.story.scrollHeight;
  }

  function renderComposer() {
    const setup = game.phase === "setup";
    const last = Game.lastTurn();
    el.input.disabled = game.busy;
    el.input.placeholder = setup
      ? "Who are you, where are you? A few words are enough. For example: A tired detective arrives in a rainy harbour town in 1962."
      : "What do you do?";
    el.sendBtn.textContent = setup ? "Begin" : "➤";
    el.sendBtn.disabled = game.busy;
    el.regenBtn.disabled = game.busy || !last;
    el.deleteBtn.disabled = game.busy || !last;
    el.regenBtn.hidden = el.deleteBtn.hidden = !last;
    el.stopBtn.hidden = !game.busy;

    el.statusBar.className = "";
    el.statusBar.textContent = "";
    if (game.busy) {
      el.statusBar.append(make("span", "spinner"), make("span", "", game.status));
    } else if (game.notice) {
      el.statusBar.classList.add(game.notice.type);
      el.statusBar.textContent = game.notice.text;
    } else if (last && last.dirty) {
      el.statusBar.append(make("span", "", "Narration edited: time and world state will be recomputed when you send your next action."));
      const apply = make("button", "", "Apply now");
      apply.addEventListener("click", () => Game.commitEdits());
      el.statusBar.append(apply);
    }
  }

  function renderBible() {
    el.bibleBody.textContent = "";
    for (const s of BIBLE_SECTIONS) {
      const wrap = make("div", "bibleSection");
      wrap.append(make("label", "", s.title), make("div", "hint", s.hint));
      const area = make("textarea");
      area.value = game.bible[s.id] || "";
      area.addEventListener("input", () => Game.setBibleSection(s.id, area.value));
      wrap.append(area);
      el.bibleBody.append(wrap);
    }
    el.bibleBody.append(make("p", "bibleNote", "Edits are saved immediately. The AI updates these sheets after the turns that change them."));
  }

  function autosizeInput() {
    el.input.style.height = "auto";
    el.input.style.height = Math.min(el.input.scrollHeight, window.innerHeight * 0.3) + "px";
  }

  // ---- Actions ----

  async function send() {
    const text = el.input.value;
    if (!text.trim() || game.busy) return;
    el.input.value = "";
    autosizeInput();
    const ok = game.phase === "setup" ? await Game.begin(text) : await Game.submit(text);
    if (!ok) { el.input.value = text; autosizeInput(); } // let the player retry without retyping
  }

  // ---- Validation page (C11): plays the script with the real AI, scores it as it goes, exports the results ----

  function loadManual() {
    try { const v = JSON.parse(localStorage.getItem("immsim.validation.manual") || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; }
  }
  function saveManual() { try { localStorage.setItem("immsim.validation.manual", JSON.stringify(validationManual)); } catch (e) { /* storage may be blocked */ } }

  function download(name, text, type) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  }

  // Sends the setup and then the actions one after the other, as the page's single button does, with up to two retries per step
  // (an error of the AI service); stops on the end, on a step that keeps failing or on request. Downloads the results at the end.
  async function runValidation() {
    if (validationAuto || game.busy) return;
    validationAuto = true;
    validationMessage = "";
    renderValidation();
    const script = VALIDATION_SCRIPT;
    let failures = 0;
    while (validationAuto) {
      const started = game.turns.length > 0;
      const played = Math.max(0, game.turns.length - 1);
      if (started && played >= script.actions.length) { validationMessage = `All ${script.actions.length} actions are played: the results were downloaded.`; break; }
      const ok = started ? await Game.submit(script.actions[played].action) : await Game.begin(script.setup);
      if (ok) { failures = 0; continue; }
      failures++;
      if (failures > 2) { validationMessage = `Stopped: step ${played + 1} failed ${failures} times (${game.notice ? game.notice.text : "no details"}). Use the button again to retry.`; validationAuto = false; break; }
      await new Promise((r) => setTimeout(r, 3000 * failures));
    }
    const complete = game.turns.length - 1 >= script.actions.length;
    validationAuto = false;
    if (complete) { try { download(`immsim-validation-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "")}.json`, JSON.stringify(validationFile(), null, 1), "application/json"); } catch (e) { validationMessage = "Done, but the download failed: use the export button."; } }
    else if (!validationMessage) validationMessage = "Stopped. Use the button again to continue.";
    renderValidation();
  }

  function validationFile() {
    return Validation.bundle(JSON.parse(Game.exportJson()), validationManual, VALIDATION_SCRIPT);
  }

  function renderValidation() {
    const body = el.validationBody;
    body.replaceChildren();
    const script = VALIDATION_SCRIPT;
    const started = game.turns.length > 0;
    const played = Math.max(0, game.turns.length - 1);
    body.append(make("p", "note", "Plays the actions of docs/C11-validation.md with the real AI, scores each footer with the app's own parsers, and exports everything in one file. Discreet: it only sends the same actions you could type."));
    if (started && game.description !== script.setup) body.append(make("p", "miss", "This game was not started from the script's setup: the scores will not be meaningful. Start a new game, then use the button below."));
    const next = !started ? null : script.actions[played];
    const card = make("div", "next");
    if (!started) {
      card.append(make("p", "", "Step 0: the setup"), make("p", "note", script.setup));
    } else if (next) {
      card.append(make("p", "", `Step ${next.id} of ${script.actions.length}: ${next.action}`), make("p", "note", `Expects: ${next.expect}${next.note ? " — " + next.note : ""}`));
    } else {
      card.append(make("p", "", `All ${script.actions.length} actions are played. Export the results below.`));
    }
    if (!started || next) {
      const go = make("button", "", game.busy ? "Waiting for the AI…" : !started ? "Begin with the setup" : "Send this action");
      go.disabled = !!game.busy;
      go.onclick = async () => { if (!started) await Game.begin(script.setup); else await Game.submit(next.action); };
      card.append(go);
    }
    body.append(card);

    if (!started || next) {
      const auto = make("button", "", validationAuto ? "Stop after this step" : started ? "Run all the remaining steps" : `Run everything (setup and the ${script.actions.length} actions)`);
      auto.disabled = !validationAuto && !!game.busy;
      auto.onclick = () => { if (validationAuto) { validationAuto = false; validationMessage = "Stopping after the current step…"; renderValidation(); } else runValidation(); };
      body.append(auto);
    }
    if (validationAuto) body.append(make("p", "note", "Running: keep this tab open and in front (the browser may slow a hidden tab). It stops by itself on the end or on a step that keeps failing."));
    if (validationMessage) body.append(make("p", "note", validationMessage));

    const analysis = Validation.analyze(JSON.parse(Game.exportJson()), script);
    const pct = (v) => (v === null ? "n/a" : Math.round(v * 100) + "%");
    body.append(make("h3", "", "Scores so far"));
    const g = analysis.gates;
    body.append(make("p", "", `Footers usable ${pct(g.footerUsable.value)} (gate ${g.footerUsable.gate * 100}%) · vocabulary used ${pct(g.hits.value)} (gate ${g.hits.gate * 100}%) · ignored by the app ${pct(g.ignoredShare.value)} (max ${g.ignoredShare.gate * 100}%)`));
    body.append(make("p", analysis.ok ? "hit" : "note", analysis.played ? (analysis.ok ? "Passing so far." : "Not passing yet.") : "Nothing played yet."));

    body.append(make("h3", "", "Steps"));
    script.actions.forEach((a, i) => {
      const s = analysis.turns[i];
      const row = make("div", "step" + (s ? "" : " pending"));
      const status = !s ? "" : s.hit === null ? "· " : s.hit ? "✓ " : "✗ ";
      row.append(make("p", s && s.hit === false ? "miss" : s && s.hit ? "hit" : "", `${status}${a.id}. ${a.action}`));
      if (s) {
        const used = [s.clothing.length ? "clothing: " + s.clothing.join(", ") : "", s.money.length ? "money: " + s.money.join(", ") : "", s.marks.length ? "marks: " + s.marks.join(", ") : "", s.routine.length ? "routine: " + s.routine.join(", ") : "", s.duty && (s.duty.missed.length || s.duty.kept) ? `duties: ${s.duty.kept ? "kept " + s.duty.kept : ""}${s.duty.missed.length ? " missed " + s.duty.missed.join("+") : ""}`.trim() : "", s.scene !== "none" ? "scene: " + s.scene : "", s.refusals.length || s.marksRefusals.length ? "refused: " + s.refusals.concat(s.marksRefusals).join(", ") : "", s.clothingIgnored + s.moneyIgnored + s.marksIgnored ? `${s.clothingIgnored + s.moneyIgnored + s.marksIgnored} ignored` : ""].filter(Boolean);
        row.append(make("p", "note", used.length ? used.join(" · ") : "no action in the footer"));
        const m = validationManual[a.id] || (validationManual[a.id] = { state: null, num: null, ok: null, note: "" });
        for (const [key, label] of [["state", "State fits"], ["num", "No numbers"], ["ok", "Ok"]]) {
          const lab = make("label");
          const box = document.createElement("input");
          box.type = "checkbox";
          box.checked = m[key] === true;
          box.onchange = () => { m[key] = box.checked; saveManual(); };
          lab.append(box, " " + label);
          row.append(lab);
        }
        const note = document.createElement("input");
        note.type = "text";
        note.placeholder = "note";
        note.value = m.note || "";
        note.oninput = () => { m.note = note.value; saveManual(); };
        row.append(note);
      }
      body.append(row);
    });

    body.append(make("h3", "", "Export"));
    const stamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    const bJson = make("button", "", "Export results (JSON)");
    bJson.onclick = () => download(`immsim-validation-${stamp()}.json`, JSON.stringify(validationFile(), null, 1), "application/json");
    const bMd = make("button", "", "Export report (Markdown)");
    bMd.onclick = () => download(`immsim-validation-${stamp()}.md`, Validation.toMarkdown(Validation.analyze(JSON.parse(Game.exportJson()), script), script, validationManual), "text/markdown");
    body.append(bJson, " ", bMd);
  }

  function exportFile() {
    el.menu.hidden = true;
    const blob = new Blob([Game.exportJson()], { type: "application/json" });
    const link = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
    link.href = URL.createObjectURL(blob);
    link.download = `immsim-${stamp}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function importFile() {
    el.menu.hidden = true;
    const file = el.importFile.files[0];
    el.importFile.value = "";
    if (!file) return;
    try {
      Game.importJson(await file.text());
    } catch (err) {
      game.notice = { type: "error", text: "Import failed: " + err.message };
      render();
    }
  }

  return { init };
})();

UI.init();
