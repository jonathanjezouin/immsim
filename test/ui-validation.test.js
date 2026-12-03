// C11: the validation page of the real interface, with the mock AI (skipped without Playwright and a browser).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

let playwright = null;
try { playwright = require("playwright"); } catch (e) { /* not installed */ }
const ROOT = path.join(__dirname, "..");

test("validation page: begins with the setup, sends the actions, scores them, exports a bundle", { skip: playwright ? false : "playwright is not installed" }, async (t) => {
  let browser;
  try { browser = await playwright.chromium.launch(); } catch (e) { t.skip("no browser available: " + e.message); return; }
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.addInitScript({ path: path.join(ROOT, "dev", "mock-ai.js") });
    await page.goto("file://" + path.join(ROOT, "app.html"));
    const idle = () => page.waitForFunction(() => !game.busy && !document.querySelector("#statusBar .spinner"), null, { timeout: 15000 });
    await page.evaluate(() => Game.setSeed(5));
    await page.click("#menuBtn");
    await page.click("#validationBtn");
    assert.equal(await page.isVisible("#validationPanel"), true);
    assert.match(await page.textContent("#validationBody"), /Step 0: the setup/);
    await page.click("#validationBody .next button");
    await idle();
    assert.equal(await page.evaluate(() => game.turns.length), 1);
    assert.match(await page.textContent("#validationBody"), /Step 1 of 34: I get out of bed/);
    await page.click("#validationBody .next button");
    await idle();
    await page.click("#validationBody .next button");
    await idle();
    assert.equal(await page.evaluate(() => game.turns.length), 3);
    assert.match(await page.textContent("#validationBody"), /Step 3 of 34/);
    assert.equal(await page.$$eval("#validationBody .step:not(.pending)", (n) => n.length), 2);
    // A manual verdict is kept and lands in the export.
    await page.check("#validationBody .step:not(.pending) input[type=checkbox]");
    await page.fill("#validationBody .step:not(.pending) input[type=text]", "looks right");
    const bundle = await page.evaluate(() => JSON.parse(JSON.stringify(Validation.bundle(JSON.parse(Game.exportJson()), JSON.parse(localStorage.getItem('immsim.validation.manual')), VALIDATION_SCRIPT))));
    assert.equal(bundle.kind, "immsim-validation");
    assert.equal(bundle.analysis.played, 2);
    assert.equal(bundle.manual[1].state, true);
    assert.equal(bundle.manual[1].note, "looks right");
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#validationBody button:has-text('Export results')")]);
    assert.match(download.suggestedFilename(), /^immsim-validation-\d+\.json$/);
    // The automatic run plays what is left, downloads the results by itself, and can be started again harmlessly.
    const [auto] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.click("#validationBody button:has-text('Run all')")]);
    assert.match(auto.suggestedFilename(), /^immsim-validation-\d+\.json$/);
    await page.waitForFunction(() => !document.querySelector("#validationBody button")?.textContent.includes("Stop"), null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => game.turns.length), 35);
    assert.match(await page.textContent("#validationBody"), /All 34 actions are played/);
    assert.equal(await page.$$eval("#validationBody .step:not(.pending)", (n) => n.length), 34);
    await page.click("#validationCloseBtn");
    assert.equal(await page.isVisible("#validationPanel"), false);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
