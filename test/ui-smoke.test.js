// M7: smoke test of the real interface in a headless browser (Chromium + Playwright), with the mock AI.
// Skipped when Playwright or a browser is not available (it is a development convenience, not a requirement).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

let playwright = null;
try { playwright = require("playwright"); } catch (e) { /* not installed */ }

const ROOT = path.join(__dirname, "..");
const SHOT_DIR = process.env.SMOKE_SCREENSHOT_DIR || null;

test("interface smoke: play, chips follow the state, debug view, export and import, mobile layout", { skip: playwright ? false : "playwright is not installed", timeout: 90000 }, async (t) => {
  let browser;
  try { browser = await playwright.chromium.launch(); } catch (e) { t.skip("no browser available: " + e.message); return; }
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.addInitScript({ path: path.join(ROOT, "dev", "mock-ai.js") });
    await page.goto("file://" + path.join(ROOT, "app.html"));

    const idle = () => page.waitForFunction(() => !game.busy && !document.querySelector("#statusBar .spinner"), null, { timeout: 15000 });
    const play = async (text) => { await page.fill("#input", text); await page.click("#sendBtn"); await idle(); };
    const chipIds = () => page.$$eval("#trackers .bchip:not(.t-ok)", (nodes) => nodes.map((n) => n.dataset.tracker).filter((id) => !["cold", "heat", "wet", "garment", "skin"].includes(id)));
    const clothesChipIds = () => page.$$eval("#trackers .bchip", (nodes) => nodes.map((n) => n.dataset.tracker).filter((id) => ["cold", "heat", "wet", "garment", "skin"].includes(id)));
    const shot = async (name) => { if (SHOT_DIR) { fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.screenshot({ path: path.join(SHOT_DIR, name + ".png") }); } };

    // A fixed seed: the hero (and so the whole run) is the same every time.
    await page.evaluate(() => Game.setSeed(12345));

    // Begin and play three turns.
    await play("A tired detective in a harbour town in 1962.");
    await play("I walk along the pier.");
    await play("I eat a sandwich and laugh at a joke.");
    await play("I look around.");
    assert.equal(await page.evaluate(() => game.turns.length), 4);
    assert.equal(await page.$$eval(".turn", (n) => n.length), 4);
    assert.equal(await page.evaluate(() => !!game.body && game.body.hero.adult), true); // the mock says the hero is an adult
    assert.match(await page.textContent("#clockPlace"), /harbour front/); // the place declared by the first turn is shown under the clock

    // Chips follow the state: calm = none, then hunger and stress appear, with the phrase on tap, then disappear.
    await page.evaluate(() => { game.body.circadian = 0; /* the body clock would add tiredness at night */ for (const t of BODY_TRACKERS) Body.set(game.body, t.id, t.id === "willpower" ? 100 : 0); Game.hooks.onChange(); });
    assert.deepEqual(await chipIds(), []);
    await page.evaluate(() => { Body.set(game.body, "hunger", 65); Body.set(game.body, "stress", 90); Game.hooks.onChange(); });
    assert.deepEqual(await chipIds(), ["hunger", "stress"]);
    assert.match(await page.textContent("#trackers .bchip"), /Hunger/);
    assert.equal(await page.$eval("#trackers .bchip", (n) => n.classList.contains("t-strong")), true);
    assert.doesNotMatch(await page.textContent("#trackers"), /\d/); // signifiers, never numbers
    await page.click('#trackers .bchip[data-tracker="hunger"]');
    assert.equal(await page.isVisible("#trackerDetail"), true);
    assert.match(await page.textContent("#trackerDetail"), /^Hunger: a hunger that occupies the mind/);
    await shot("chips");
    await page.click('#trackers .bchip[data-tracker="hunger"]');
    assert.equal(await page.isVisible("#trackerDetail"), false);
    await page.evaluate(() => { Body.set(game.body, "hunger", 0); Body.set(game.body, "stress", 0); Game.hooks.onChange(); });
    assert.deepEqual(await chipIds(), []);

    // Needs display: all the needs by default (neutral ones quiet), only what matters on request, the grid can be folded.
    assert.ok((await page.$$eval("#trackers .bchip.t-ok", (n) => n.length)) >= 8);
    await page.click("#needsFold");
    assert.equal(await page.$$eval("#trackers .ngroup", (n) => n.length), 0);
    await page.click("#needsFold");
    await page.evaluate(() => Game.setPref("needsDisplay", "relevant"));
    assert.equal(await page.$$eval("#trackers .bchip.t-ok", (n) => n.length), 0);
    await page.evaluate(() => Game.setPref("needsDisplay", "always"));
    assert.ok((await page.$$eval("#trackers .bchip.t-ok", (n) => n.length)) >= 8);

    // Debug view: numbers, hero sheet, journal; the numbers on the chips are an option.
    await page.evaluate(() => { Body.set(game.body, "hunger", 63.7); Game.hooks.onChange(); });
    await page.click("#menuBtn");
    await page.click("#debugBtn");
    assert.equal(await page.isVisible("#debugPanel"), true);
    const debug = await page.textContent("#debugText");
    assert.match(debug, /seed \d+/);
    assert.match(debug, /hunger +63\.7/);
    assert.match(debug, /appetites: craving/);
    assert.match(debug, /LAST TURN\n +segment:/);
    await shot("debug");
    await page.check("#debugNumbers");
    await page.click("#debugCloseBtn");
    assert.match(await page.textContent("#trackers"), /Hunger 64/);
    await page.uncheck("#debugNumbers").catch(() => {});
    await page.evaluate(() => { document.getElementById("debugNumbers").checked = false; document.getElementById("debugNumbers").dispatchEvent(new Event("change")); });
    assert.doesNotMatch(await page.textContent("#trackers"), /\d/);

    // Clothes panel: what is worn, how it feels, the other clothes; no numbers.
    // The world buttons are on the top row, outside the options menu.
    assert.equal(await page.$eval("#clothesBtn", (b) => !b.closest("#menu") && !!b.closest("#topRow")), true);
    assert.equal(await page.$eval("#moneyBtn", (b) => !b.closest("#menu") && !!b.closest("#topRow")), true);
    assert.equal(await page.$eval("#bibleBtn", (b) => !b.closest("#menu") && !!b.closest("#topRow")), true);
    assert.equal(await page.$eval("#menuBtn", (b) => !b.closest("#worldBtns")), true);
    await page.click("#clothesBtn");
    assert.equal(await page.isVisible("#clothesPanel"), true);
    const clothes = await page.textContent("#clothesBody");
    assert.match(clothes, /Torso/);
    assert.match(clothes, /State/);
    assert.doesNotMatch(clothes, /\d\.\d/);
    // Tap a garment: its card opens (details only), tap again closes it; the game is not touched.
    const turnsBefore = await page.evaluate(() => game.turns.length);
    await page.click("#clothesBody li.item");
    assert.match(await page.textContent("#clothesBody li.itemCard"), /Condition:/);
    assert.equal(await page.evaluate(() => game.turns.length), turnsBefore);
    assert.equal(await page.inputValue("#input"), "");
    await page.click("#clothesBody li.item.open");
    assert.equal(await page.$$eval("#clothesBody li.itemCard", (n) => n.length), 0);
    await page.click('#clothesBody .tab[data-tab="wardrobe"]');
    assert.match(await page.textContent("#clothesBody"), /Within reach/);
    await page.click('#clothesBody .tab[data-tab="body"]');
    assert.equal(await page.isVisible("#clothesBody"), true);
    await page.click('#clothesBody .tab[data-tab="worn"]');
    assert.match(await page.textContent("#debugText"), /CLOTHES/);
    await shot("clothes");
    await page.click("#clothesCloseBtn");
    assert.equal(await page.isVisible("#clothesPanel"), false);
    // Money panel: the balance, what is coming, the latest entries; a purchase shows up.
    await page.click("#moneyBtn");
    assert.equal(await page.isVisible("#moneyPanel"), true);
    assert.match(await page.textContent("#moneyBody"), /£\d/);
    const moneyText = await page.textContent("#moneyBody");
    for (const heading of ["Job and income", "Coming up", "Fixed costs", "Left over", "This week"]) assert.match(moneyText, new RegExp(heading));
    assert.doesNotMatch(moneyText, /NaN|undefined|\[object/);
    assert.match(await page.textContent("#debugText"), /MONEY/);
    await shot("money");
    await page.click("#moneyCloseBtn");
    assert.equal(await page.isVisible("#moneyPanel"), false);
    const balance = await page.evaluate(() => game.money.balance);
    await play("I buy a coffee at the kiosk.");
    assert.ok((await page.evaluate(() => game.money.balance)) < balance);
    assert.match(await page.evaluate(() => game.money.ledger.map((e) => e.w).join("|")), /a coffee/);

    // Export, new game, import: the chips come back (the debug state is not part of the export).
    const json = await page.evaluate(() => Game.exportJson());
    assert.equal(JSON.parse(json).version, 6);
    assert.doesNotMatch(json, /debugNumbers/);
    await page.evaluate(() => Game.newGame());
    assert.deepEqual(await chipIds(), []);
    await page.evaluate((text) => Game.importJson(text), json);
    assert.deepEqual(await chipIds(), ["hunger"]);
    assert.equal(await page.$$eval(".turn", (n) => n.length), 5);

    // A cut sleep shows a short info notice in the status bar.
    await page.evaluate(() => {
      game.body.hero.bladder = 1.2;
      Body.set(game.body, "bladder", 79.9); // the mock turns "go to sleep" into ~20 minutes of sleep: cut at the first sub-step
      Body.set(game.body, "sleepiness", 95);
    });
    await play("I lie down and sleep until the morning light.");
    assert.match(await page.textContent("#statusBar"), /Woke up after \d+ min instead of/);
    assert.equal(await page.$eval("#statusBar", (n) => n.classList.contains("info")), true);
    await shot("notice");

    // Mobile layout: no horizontal scroll, text inputs of at least 16 px.
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      bodyOverflow: document.body.scrollWidth - window.innerWidth,
      inputFont: parseFloat(getComputedStyle(document.getElementById("input")).fontSize),
    }));
    assert.ok(layout.overflow <= 0 && layout.bodyOverflow <= 0, "horizontal overflow " + JSON.stringify(layout));
    assert.ok(layout.inputFont >= 16, "input font " + layout.inputFont);
    await page.click("#bibleBtn");
    const bibleOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(bibleOverflow <= 0);

    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
