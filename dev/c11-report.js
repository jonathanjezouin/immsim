#!/usr/bin/env node
// C11 helper (development only): the report of a validation run, from the file exported by the validation page of the app
// (menu, "Validation") or from a plain game export. See docs/C11-validation.md. The scoring is src/validation.js.
//
//   node dev/c11-report.js <file.json> [--out report.md]

"use strict";
const fs = require("node:fs");
const { loadApp } = require("../test/helpers/load");

const app = loadApp();
const { Validation, VALIDATION_SCRIPT } = app;

function report(file) {
  const game = Validation.gameOf(file);
  const result = Validation.analyze(game, VALIDATION_SCRIPT);
  return { result, markdown: Validation.toMarkdown(result, VALIDATION_SCRIPT, file.manual) };
}

module.exports = { report };

if (require.main === module) {
  const args = process.argv.slice(2);
  const input = args.find((a) => !a.startsWith("--"));
  const i = args.indexOf("--out");
  if (!input) { console.error("usage: node dev/c11-report.js <file.json> [--out report.md]"); process.exit(2); }
  const { result, markdown } = report(JSON.parse(fs.readFileSync(input, "utf8")));
  if (i >= 0) fs.writeFileSync(args[i + 1], markdown); else process.stdout.write(markdown);
  process.exit(result.ok ? 0 : 1);
}
