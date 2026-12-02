#!/usr/bin/env node
// Development helper: prints a generated starting wardrobe (clothing module, C1).
//   node dev/show-wardrobe.js [--seed N] [--means tight|modest|comfortable|wealthy] [--job office|manual|student|retail|none]
//                             [--presentation feminine|masculine|mixed] [--year 1962] [--hour 8] [--age 30] [--build heavy]
"use strict";
const { loadApp } = require("../test/helpers/load");
const app = loadApp({ files: ["rng.js", "place.js", "clothing-data.js", "clothing.js"] });
const { Rng, Clothing, CLOTHING_SIZE_LETTERS } = app;
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i === -1 ? d : args[i + 1]; };
const declared = {};
if (opt("age")) declared.age = Number(opt("age"));
if (opt("build")) declared.build = opt("build");
const w = Clothing.startingWardrobe(Rng.create(Number(opt("seed", 1))), {
  year: Number(opt("year", 2024)), means: opt("means", "modest"), job: opt("job", "none"), presentation: opt("presentation", "mixed"),
  hour: Number(opt("hour", 9)), place: opt("place", "home"), declared,
});
const p = w.physique;
console.log(`physique: ${p.age} y, ${p.build}, ${p.heightCm} cm, ${p.presentation}; sizes top ${CLOTHING_SIZE_LETTERS[p.sizes.top]}, bottom ${CLOTHING_SIZE_LETTERS[p.sizes.bottom]}, shoes ${p.sizes.shoe}`);
const line = (id) => { const it = w.items[id]; const f = Clothing.fit(it, p); return `  ${id.padEnd(4)} ${Clothing.label(it).padEnd(58)} ${(it.origin).padEnd(13)} fit ${f.label.padEnd(9)} price ${String(it.price).padStart(4)}`; };
console.log("\nWORN");
for (const id of [...new Set(Object.values(w.worn))]) console.log(line(id));
for (const c of Object.values(w.containers)) {
  if (!c.items.length) continue;
  console.log(`\n${c.name.toUpperCase()} (${c.items.length}/${c.capacity})`);
  for (const id of c.items) console.log(line(id));
}
console.log(`\n${Object.keys(w.items).length} items, problems: ${Clothing.check(w).join("; ") || "none"}`);
