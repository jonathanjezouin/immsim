// Simulation: the body. Height, weight, build, endurance, parts of the body, marks.
// Plain script loaded by index.html; its functions are global. Other rules: src/sim.js.
//
// sim.body = {height, fat, muscle, endurance...}: weight is computed (lean + fat). Food moves
// fat, training moves muscle and endurance, both go back to the usual level without training.
// Nothing ticks: see getSimBody(sim, t). Height and weight are shown in numbers, the rest in
// words. "plain" bodies (not human, or a minor) only have a height, a weight and their training.

const SIM_BUILD = {f: {fat: 28, lo: 13.5, hi: 20, min: 0.12}, m: {fat: 20, lo: 16, hi: 24, min: 0.05}, x: {fat: 24, lo: 14.7, hi: 22, min: 0.08}};
const SIM_MUSCLE = [[0, "faible", "weak"], [20, "légère", "light"], [40, "ferme", "firm"], [60, "développée", "developed"], [80, "impressionnante", "impressive"]];
const SIM_ENDURANCE = [[0, "à bout de souffle", "out of breath"], [20, "faible", "weak"], [40, "correcte", "fair"], [60, "bonne", "good"], [80, "excellente", "excellent"]];
// zone | fr | en | where fat shows: [belly, hips, even] | muscle that shows
const SIM_BODY_ZONES = [
  ["arms", "bras", "arms", [0, 0, 0.1], 1], ["belly", "ventre", "belly", [0.7, -0.3, 0.1], 0.7], ["back", "dos", "back", [0.1, -0.2, 0], 0.9],
  ["hips", "hanches", "hips", [-0.4, 0.7, 0.1], 0.6], ["legs", "jambes", "legs", [-0.5, 0.4, 0], 1],
].map(r => ({id: r[0], fr: r[1], en: r[2], stores: {belly: r[3][0], hips: r[3][1], even: r[3][2]}, muscle: r[4]}));

function simBandOf(list, v) { return list.filter(b => v >= b[0]).length - 1; }
function simBandWord(list, v) { let b = list[Math.max(0, simBandOf(list, v))]; return simT(b[1], b[2]); }

// Does this text (age, look) describe someone under 18?
function isSimMinorText(text) {
  let s = normalizeForMatch(text), m = s.match(/\b(\d{1,3}) (?:ans|an|years?|yo|yr)\b/);
  if(m) return Number(m[1]) < 18;
  return /\b(enfant|bebe|ado|adolescente?|collegien(ne)?|lyceen(ne)?|ecolier|ecoliere|fillette|garconnet|mineure?|child|kid|baby|teen|teenager|teenage|preteen|schoolgirl|schoolboy|toddler|underage)\b/.test(s);
}
function isSimHeroMinor(data) {
  let hero = getSimTab(data || getNotebookDataForScope("bible"), "<Hero>")?.content || "";
  return isSimMinorText(lifeLineValue(hero, "Age / look")) || (!/\d/.test(lifeLineValue(hero, "Age / look")) && isSimMinorText((window.storyOverviewEl?.value || "").slice(0, 600)));
}

function normalizeSimBody(b) {
  if(!b || typeof b !== "object" || !(Number(b.height) > 0)) return null;
  let muscle = simNum(b.muscle, 0, 100, 35), endurance = simNum(b.endurance, 0, 100, 35);
  return {
    height: simNum(b.height, 5, 1000, 170), fat: simNum(b.fat, 0, 5000, 15), lean: simNum(b.lean, 0.05, 20000, 50), plain: !!b.plain, build: simOneOf(b.build, ["f", "m", "x"], "x"),
    muscle, usualMuscle: simNum(b.usualMuscle, 0, 100, muscle), trainedAt: Number(b.trainedAt) || 0,
    endurance, usualEndurance: simNum(b.usualEndurance, 0, 100, endurance), ranAt: Number(b.ranAt) || 0,
    stores: simOneOf(b.stores, ["belly", "hips", "even"], "even"), day: Number(b.day) || 0, today: simNum(b.today, 0, 24, 0),
    shown: simText(b.shown, 40), rev: Math.round(simNum(b.rev, 0, 1e9, 0)),
  };
}

function simBuild(sim) { return SIM_BUILD[sim.body?.build] || SIM_BUILD.x; }
// The gender is often learnt after the body: same weight, another share of muscle and fat.
function syncSimBuild(sim) {
  let b = sim.body, g = sim.hero.gender;
  if(!b || b.build === g || !["f", "m"].includes(g)) return;
  let weight = simLean(sim, b, b.muscle) + b.fat;
  b.build = g;
  if(!b.plain) b.fat = Math.max(weight * simBuild(sim).min, weight - simLean(sim, b, b.muscle));
}
function simLean(sim, b, muscle) {
  let g = simBuild(sim);
  return b.plain ? b.lean * (1 + (muscle - b.usualMuscle) / 400) : (g.lo + (g.hi - g.lo) * muscle / 100) * Math.pow(b.height / 100, 2);
}

// The body at time t: {height, weight, muscle, endurance, bmi, fatness (-1 lean, 0 average, 1 round, 2+), zones}
function getSimBody(sim, t) {
  let b = sim.body;
  if(!b) return null;
  let fade = (v, usual, at, grace, half) => usual + (v - usual) * Math.pow(0.5, at && t ? Math.max(0, (t - at) / 86400000 - grace) / half : 0);
  let muscle = fade(b.muscle, b.usualMuscle, b.trainedAt, 14, 90), endurance = fade(b.endurance, b.usualEndurance, b.ranAt, 7, 35);
  let weight = simLean(sim, b, muscle) + b.fat;
  let out = {height: b.height, weight, muscle, endurance, plain: b.plain, fatness: 0, zones: [], bmi: weight / Math.pow(b.height / 100, 2)};
  if(b.plain) return out;
  out.fatness = (b.fat / weight * 100 - simBuild(sim).fat) / 8;
  // look: above 0.5 toned, below -0.8 soft
  out.zones = SIM_BODY_ZONES.map(z => { let soft = out.fatness + z.stores[b.stores]; return {...z, soft, look: (muscle - 40) / 30 * z.muscle - Math.max(-0.5, soft)}; });
  return out;
}

function getSimBuildWord(s) {
  if(s.bmi < 16.5) return simT("très maigre", "very thin");
  if(s.bmi < 18.5) return simT("mince", "thin");
  if(s.fatness < -0.8) return s.muscle >= 55 ? simT("athlétique", "athletic") : simT("svelte", "slender");
  if(s.fatness < 0.7) return s.muscle >= 55 ? simT("solide", "sturdy") : simT("moyenne", "average");
  return s.fatness < 1.4 ? simT("ronde", "round") : s.fatness < 2.4 ? simT("forte", "heavy") : simT("très forte", "very heavy");
}
function getSimZoneWord(z) {
  if(z.look > 1.1) return simT("dessiné par le muscle", "sculpted by muscle");
  if(z.look > 0.5) return simT("tonique", "toned");
  if(z.soft > 1.5) return simT("très enveloppé", "very full");
  if(z.soft > 0.8) return simT("rond", "round");
  if(z.soft < -0.9 && z.look < 0.7) return simT("fin", "slim");
  return simT("sans rien de marquant", "nothing striking");
}

function formatSimHeight(cm) { return getUiLanguage() === "fr" && cm >= 100 ? `${Math.floor(Math.round(cm) / 100)} m ${String(Math.round(cm) % 100).padStart(2, "0")}` : `${Math.round(cm)} cm`; }
function formatSimWeight(kg) { let s = kg.toFixed(1); return (getUiLanguage() === "fr" ? s.replace(".", ",") : s) + " kg"; }

// Sets height and weight; the build follows (fat first, then muscle for a light weight).
function simSetBody(sim, d, t, minor) {
  let old = getSimBody(sim, t), b = sim.body;
  let height = Number(d.height) || old?.height, weight = Number(d.weight) || old?.weight;
  if(!(height > 0) || !(weight > 0)) return false;
  let level = (v, was) => v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? was ?? 35 : 10 + simNum(v, 0, 4, 1) * 20;
  let muscle = level(d.muscle, old?.muscle), endurance = level(d.endurance, old?.endurance), bmi = weight / Math.pow(height / 100, 2);
  let plain = !!minor || d.human === false || (d.human === undefined && !!b?.plain) || height < 120 || height > 230 || bmi < 12 || bmi > 80;
  let next = normalizeSimBody({...(b || {}), height, plain, muscle, endurance, usualMuscle: muscle, usualEndurance: endurance, trainedAt: t, ranAt: t, stores: d.stores || b?.stores});
  next.build = SIM_BUILD[sim.hero.gender] ? sim.hero.gender : "x";
  sim.body = next;
  if(plain) { next.fat = weight * 0.15; next.lean = weight * 0.85; }
  else {
    let g = simBuild(sim), least = weight * g.min;
    next.fat = weight - simLean(sim, next, next.muscle);
    if(next.fat < least) { // too light for this muscle
      next.fat = least;
      next.muscle = next.usualMuscle = simClamp(((weight - least) / Math.pow(height / 100, 2) - g.lo) / (g.hi - g.lo) * 100, 0, 100);
      next.fat = Math.max(1, weight - simLean(sim, next, next.muscle));
    }
  }
  return true;
}

// ── Hero page: "Corps : 1 m 68, 62,4 kg ; corpulence moyenne ; ..." written by the app ──
function readSimBodyLine(value) {
  let m = (value || "").match(/(\d)\s*m\s*(\d{2})\b/i), cm = (value || "").match(/(\d{1,3})\s*cm\b/i), kg = (value || "").match(/(\d+(?:[.,]\d+)?)\s*kg\b/i);
  return {height: m ? m[1] * 100 + +m[2] : cm ? +cm[1] : 0, weight: kg ? Number(kg[1].replace(",", ".")) : 0};
}
function adoptSimBody(sim, value, t, minor) {
  let d = readSimBodyLine(value);
  if(!d.height && !d.weight) return;
  if(sim.body && sim.body.shown === `${d.height}/${d.weight}`) return;
  if(!sim.body && (!d.height || !d.weight)) return;
  if(simSetBody(sim, d, t, minor)) sim.body.rev++;
}
function writeSimBodyLine(sim, t) {
  syncSimBuild(sim);
  let s = getSimBody(sim, t);
  if(!s) return "";
  if(!sim.body.trainedAt && t) sim.body.trainedAt = sim.body.ranAt = t; // set before the clock existed
  let size = `${formatSimHeight(s.height)}, ${formatSimWeight(s.weight)}`, d = readSimBodyLine(size);
  sim.body.shown = `${d.height}/${d.weight}`;
  return s.plain ? size : `${size} ; ${simT("corpulence", "build")} ${getSimBuildWord(s)} ; ${simT("musculature", "muscles")} ${simBandWord(SIM_MUSCLE, s.muscle)} ; ${simT("endurance", "endurance")} ${simBandWord(SIM_ENDURANCE, s.endurance)}`;
}

// ── Food and training ──
// amount: -2 almost nothing ... 0 as usual ... 2 far too much. Over days, the body adapts.
function simEat(sim, amount, days) {
  let b = sim.body;
  if(!b || !amount) return;
  let span = days <= 1 ? 1 : 200 * (1 - Math.exp(-days / 200)), size = simClamp((simLean(sim, b, b.muscle) + b.fat) / 65, 0.01, 5);
  let kg = simNum(amount, -2, 2, 0) * 350 * span / 7700 * size, least = simLean(sim, b, b.muscle) * (b.plain ? 0.08 : simBuild(sim).min);
  b.fat = Math.max(least, b.fat + kg);
}
function simTrain(sim, kind, minutes, days, t) {
  let b = sim.body, now = getSimBody(sim, t);
  if(!b) return;
  days = Math.max(1, days);
  let day = Math.floor(t / 86400000), done = days === 1 && b.day === day ? b.today : 0, per = Math.max(0, minutes) / 60 / days;
  let useful = x => Math.min(1.5, x), h = days * (useful(done + per) - useful(done));
  let strength = {strength: 1, mixed: 0.5}[kind] || 0, cardio = {cardio: 1, mixed: 0.6}[kind] || 0;
  let grow = (v, k) => 100 - (100 - v) * Math.exp(-k * h / 100);
  if(strength) { b.muscle = grow(now.muscle, 0.5 * strength); b.trainedAt = t; }
  if(cardio) { b.endurance = grow(now.endurance, 0.9 * cardio); b.ranAt = t; }
  // A body used to effort for a long time keeps part of it.
  b.usualMuscle += (b.muscle - b.usualMuscle) * Math.min(0.5, h * 0.004);
  b.usualEndurance += (b.endurance - b.usualEndurance) * Math.min(0.5, h * 0.004);
  b.day = day; b.today = Math.min(24, done + per);
  simEat(sim, -Math.min(2, per * 0.5), days);
}

function getSimBodyReadingPart() {
  let sim = getLifeSim(), out = [], shape = [];
  if(!sim.body) {
    out.push(simT(`- "body" : estime le corps du héros d'après tout ce que tu sais de lui : "height" en cm, "weight" en kg, "human" true ou false, "muscle" et "endurance" de 0 (très faible) à 4 (athlète), "stores" (où il prend du poids) belly, hips ou even.`,
      `- "body": estimate the hero's body from all you know: "height" in cm, "weight" in kg, "human" true or false, "muscle" and "endurance" from 0 (very weak) to 4 (athlete), "stores" (where weight goes) belly, hips or even.`));
    shape.push(`"body":{"height":170,"weight":65,"human":true,"muscle":1,"endurance":1,"stores":"even"}`);
  }
  out.push(simT(`- "food" : le héros a mangé nettement plus ou moins que d'habitude : "amount" -2 presque rien, -1 peu, 1 beaucoup, 2 énormément. Un repas ordinaire ne se signale pas.\n- "training" : un effort physique soutenu a eu lieu : "kind" strength (force), cardio (souffle) ou mixed ; "minutes" au total. L'endurance et la musculation vont ici, pas dans "practice".\n- "marks" : ce qui marque le corps du héros. "kind" parmi ${Object.keys(SIM_MARKS).join(", ")} ; "name" court (tatouage de serpent, piercing, coupe courte, maquillage léger) ; "zone" l'endroit du corps, en français (yeux, bras gauche, bas du dos) ; "gone":true si c'est enlevé, lavé ou effacé.`,
    `- "food": the hero ate clearly more or less than usual: "amount" -2 almost nothing, -1 little, 1 a lot, 2 hugely. An ordinary meal is not reported.\n- "training": sustained physical effort took place: "kind" strength, cardio or mixed; "minutes" in total. Endurance and body building go here, not in "practice".\n- "marks": what marks the hero's body. "kind" among ${Object.keys(SIM_MARKS).join(", ")}; short "name" (snake tattoo, piercing, short haircut, light makeup); "zone" the place on the body, in English (eyes, left arm, lower back); "gone":true if removed, washed off or erased.`));
  shape.push(`"food":[{"amount":1,"quote":"…"}]`, `"training":[{"kind":"mixed","minutes":30,"quote":"…"}]`, `"marks":[{"kind":"tattoo","name":"…","zone":"…","gone":false,"quote":"…"}]`);
  return {text: out.join("\n"), shape: shape.join(",")};
}

function applySimBody(sim, a, list, time, t, minor) {
  let news = [];
  if(!sim.body && a.body && typeof a.body === "object") simSetBody(sim, a.body, t, minor);
  if(!sim.body) return news;
  let words = s => s.plain ? [] : [getSimBuildWord(s), simBandOf(SIM_MUSCLE, s.muscle), simBandOf(SIM_ENDURANCE, s.endurance)];
  let before = getSimBody(sim, t), days = Math.max(1, Math.ceil(time.minutes / 1440)), awake = Math.max(5, time.minutes - time.asleep);
  for(let f of list(a.food).slice(0, days > 1 ? 1 : 2)) simEat(sim, f.amount, days);
  for(let tr of list(a.training).slice(0, 2)) if(["strength", "cardio", "mixed"].includes(tr.kind)) simTrain(sim, tr.kind, Math.min(Number(tr.minutes) || 30, days > 1 ? awake * 0.3 : awake), days, t);
  let after = getSimBody(sim, t), [b0, m0, e0] = words(before), [b1, m1, e1] = words(after);
  if(b0 !== b1) {
    news.push(["body", simT("corpulence ", "build: ") + b1, "change"]);
    if(after.fatness > before.fatness) addSimEffect(sim, {cat: "body", w: simT("Ton corps qui change", "Your changing body"), d: simRound(getSimTraitForce(sim, -4, id => SIM_LOOK_TRAITS.body[id]).open), t, h: 168});
  }
  if(m1 > m0) { news.push(["body", simT("musculature ", "muscles: ") + simBandWord(SIM_MUSCLE, after.muscle), "change"]); simFeel(sim, "achievement", 1, simT("tes muscles", "your muscles"), t); }
  if(e1 > e0) { news.push(["body", simT("endurance ", "endurance: ") + simBandWord(SIM_ENDURANCE, after.endurance), "change"]); simFeel(sim, "achievement", 1, simT("ton endurance", "your endurance"), t); }
  return news;
}

// ── Marks: tattoos, piercings, wounds, hair, makeup. They heal, grow or fade with time ──
// steps: [from hours, fr, en]; "gone" = disappears by itself, "scar" = becomes a scar
const SIM_MARKS = {
  tattoo: [[0, "frais, à protéger", "fresh, to be protected"], [336, "", ""]],
  piercing: [[0, "cicatrise", "healing"], [1008, "", ""]],
  wound: [[0, "à vif", "raw"], [48, "cicatrise", "healing"], [504, "cicatrice", "scar"]],
  bruise: [[0, "douloureux", "sore"], [96, "s'efface", "fading"], [240, "gone", "gone"]],
  scar: [[0, "", ""]],
  hair: [[0, "", ""], [1440, "a repoussé", "grown out"]],
  shaving: [[0, "", ""], [72, "repousse", "growing back"], [336, "gone", "gone"]],
  nails: [[0, "", ""], [168, "s'écaille", "chipping"], [504, "gone", "gone"]],
  makeup: [[0, "", ""], [9, "défait", "smudged"], [20, "gone", "gone"]],
  other: [[0, "", ""]],
};
const SIM_MARK_WORDS = [["tattoo", /tatou|tattoo/], ["piercing", /piercing|boucle d oreille perc/], ["scar", /cicatri|\bscar/], ["wound", /blessure|plaie|coupure|brulure|wound|\bcut\b|\bburn/], ["bruise", /\bbleu|ecchymose|hematome|bruise/], ["makeup", /maquill|rouge a levres|fard|mascara|makeup|lipstick/], ["nails", /ongle|vernis|\bnail/], ["shaving", /epil|\brase|shav|\bwax/], ["hair", /cheve|coupe|coiff|tresse|barbe|moustache|hair|beard|braid/]];

// Where a mark is, when the AI wrote it in English: "left arm" -> "bras gauche". Unknown words stay.
const SIM_ZONE_FR = {head: "tête", scalp: "crâne", hair: "cheveux", face: "visage", eye: "œil", eyes: "yeux", eyelid: "paupière", eyelids: "paupières", eyebrow: "sourcil", eyebrows: "sourcils", lip: "lèvre", lips: "lèvres", mouth: "bouche", nose: "nez", ear: "oreille", ears: "oreilles", cheek: "joue", cheeks: "joues", chin: "menton", jaw: "mâchoire", forehead: "front", temple: "tempe", neck: "cou", nape: "nuque", throat: "gorge", shoulder: "épaule", shoulders: "épaules", arm: "bras", arms: "bras", "upper arm": "haut du bras", forearm: "avant-bras", forearms: "avant-bras", elbow: "coude", elbows: "coudes", wrist: "poignet", wrists: "poignets", hand: "main", hands: "mains", palm: "paume", finger: "doigt", fingers: "doigts", fingernails: "ongles", nails: "ongles", collarbone: "clavicule", chest: "poitrine", breast: "sein", breasts: "seins", nipple: "téton", nipples: "tétons", back: "dos", "upper back": "haut du dos", "lower back": "bas du dos", "shoulder blade": "omoplate", side: "flanc", ribs: "côtes", belly: "ventre", stomach: "ventre", abdomen: "ventre", navel: "nombril", waist: "taille", hip: "hanche", hips: "hanches", buttock: "fesse", buttocks: "fesses", groin: "aine", leg: "jambe", legs: "jambes", thigh: "cuisse", thighs: "cuisses", "inner thigh": "intérieur de la cuisse", knee: "genou", knees: "genoux", calf: "mollet", calves: "mollets", shin: "tibia", ankle: "cheville", ankles: "chevilles", foot: "pied", feet: "pieds", toe: "orteil", toes: "orteils", toenails: "ongles des pieds", skin: "peau", body: "corps", "whole body": "tout le corps"};
const SIM_ZONE_FEMININE = /^(tête|paupière|lèvre|oreille|joue|tempe|épaule|main|paume|clavicule|omoplate|hanche|fesse|jambe|cuisse|cheville|intérieur de la cuisse)$/;
function simZoneText(zone) {
  if(getUiLanguage() !== "fr") return zone;
  return zone.split(/(\s*[,\/&]\s*|\s+and\s+)/i).map(part => {
    if(/^\s+and\s+$/i.test(part)) return " et ";
    let [, side, , name] = part.trim().toLowerCase().match(/^((left|right)\s+)?(.*)$/), fr = SIM_ZONE_FR[name.replace(/^the /, "")];
    if(!fr) return part;
    return fr + (!side ? "" : side.trim() === "left" ? " gauche" : SIM_ZONE_FEMININE.test(fr) ? " droite" : " droit");
  }).join("");
}

function guessSimMark(name) { let n = normalizeForMatch(name); return SIM_MARK_WORDS.find(([, re]) => re.test(n))?.[0] || "other"; }
function normalizeSimMark(m) {
  let name = simText(m.name, 50).replace(/[();:]/g, " ").replace(/\s+/g, " ").trim();
  return {id: simId(m.id) || "m" + Math.floor(Math.random() * 1e9).toString(36), kind: SIM_MARKS[m.kind] ? m.kind : guessSimMark(name), name, zone: simZoneText(simText(m.zone, 30).replace(/[();:]/g, " ").trim()), at: Number(m.at) || 0, rev: Math.round(simNum(m.rev, 0, 1e9, 0))};
}
function normalizeSimMarks(list) { return list.map(normalizeSimMark).filter(m => m.name).slice(0, 30); }

function getSimMarkState(m, t) {
  let hours = m.at && t ? (t - m.at) / 3600000 : 0, step = SIM_MARKS[m.kind].filter(s => hours >= s[0]).at(-1) || SIM_MARKS[m.kind][0];
  return simT(step[1], step[2]);
}
function getSimMarks(sim, t) { return sim.marks.map(m => ({...m, state: getSimMarkState(m, t)})).filter(m => m.state !== "gone"); }
function findSimMark(sim, name, zone) {
  let n = normalizeForMatch(name), z = normalizeForMatch(simZoneText(zone || ""));
  return sim.marks.find(m => normalizeForMatch(m.name) === n && (!z || !m.zone || normalizeForMatch(m.zone) === z)) || null;
}
function simAddMark(sim, d, t, rev) {
  let mark = normalizeSimMark({...d, id: "", at: t, rev});
  if(!mark.name || sim.marks.length >= 30) return null;
  // A new haircut or make-up takes the place of the former one.
  if(["hair", "makeup", "nails"].includes(mark.kind)) sim.marks = sim.marks.filter(m => m.kind !== mark.kind);
  sim.marks.push(mark);
  return mark;
}
function applySimMarks(sim, entries, t) {
  sim.marks = sim.marks.filter(m => getSimMarkState(m, t) !== "gone");
  for(let d of entries.slice(0, 5)) {
    let old = findSimMark(sim, d.name, d.zone);
    if(d.gone === true) { old = old || (["makeup", "nails", "bruise"].includes(d.kind) && sim.marks.find(m => m.kind === d.kind)); if(old) sim.marks = sim.marks.filter(m => m !== old); }
    else if(old) { if(["makeup", "hair", "shaving", "nails", "wound"].includes(old.kind)) old.at = t; }
    else simAddMark(sim, d, t, 0);
  }
}
function writeSimMarksLine(sim, t) {
  for(let m of sim.marks) if(!m.at && t) m.at = t;
  return getSimMarks(sim, t).map(m => m.name + (m.zone || m.state ? ` (${[m.zone, m.state].filter(Boolean).join(", ")})` : "")).join(" ; ");
}
function readSimMarksLine(value) {
  if(window.BibleLang.isNone(value) || window.BibleLang.isUnknown(value)) return [];
  let states = Object.values(SIM_MARKS).flat().flatMap(s => [s[1], s[2]]).filter(Boolean);
  return (value || "").split(";").map(seg => { let m = seg.trim().match(/^([^(]*)(?:\(([^)]*)\))?/); return {name: normalizeSimMark({name: m[1]}).name, zone: simZoneText((m[2] || "").split(",").map(s => s.trim()).filter(s => !states.includes(s))[0] || "")}; }).filter(m => m.name);
}
// An old mark written on the page is healed already.
function adoptSimMarks(sim, value, t) { for(let d of readSimMarksLine(value)) if(!findSimMark(sim, d.name, d.zone)) simAddMark(sim, d, guessSimMark(d.name) === "makeup" ? t : Math.max(1, t - 1200 * 3600000), 1); }

// ── Prompt ──
function getSimBodyPrompt(minor) {
  let sim = getLifeSim(), s = getSimBody(sim, getSimNow(getNotebookDataForScope("bible")));
  if(!s || s.plain || minor) return "";
  let zones = s.zones.map(z => ({z, w: getSimZoneWord(z)})).filter(x => x.w !== simT("sans rien de marquant", "nothing striking")).map(x => `${simT(x.z.fr, x.z.en)} : ${x.w}`);
  return simT("- Corps du héros : corpulence ", "- The hero's body: build ") + getSimBuildWord(s) + (zones.length ? ` (${zones.join(" ; ")})` : "") + simT(". Reste cohérent avec lui dans les gestes, l'effort et le regard des autres ; ni flatterie, ni jugement du narrateur, et aucun changement visible en quelques jours.", ". Stay consistent with it in gestures, effort and how others look; no flattery, no judgement from the narrator, and no visible change within days.");
}

// ── Card ──
function setSimBodyField(field, value) {
  let data = getNotebookDataForScope("bible"), now = getSimNow(data), minor = isSimHeroMinor(data), draft = window.simBodyDraft || (window.simBodyDraft = {});
  if(value === "") return;
  if(!getLifeSim().body) {
    draft[field] = value;
    if(!draft.height || !draft.weight) return;
  }
  changeSimByHand(sim => {
    if(field === "stores" && sim.body) sim.body.stores = simOneOf(value, ["belly", "hips", "even"], "even");
    else if(!simSetBody(sim, sim.body ? {[field]: value} : draft, now, minor)) return;
    sim.body.rev++;
    window.simBodyDraft = null;
  });
}
function addSimMarkByHand() {
  let d = window.simMarkDraft || {}, now = getSimNow(getNotebookDataForScope("bible"));
  if(!simText(d.name, 50)) return showStoryDriveNotice(simT("Il manque : nom.", "Missing: name."));
  window.simMarkDraft = null;
  changeSimByHand(sim => simAddMark(sim, d, now, 1));
}
function forgetSimMarks(sim, ids) {
  sim.marks = sim.marks.filter(m => !ids.includes(m.id));
  let last = window.lastBibleReading?.sim;
  if(Array.isArray(last?.marks)) last.marks = last.marks.filter(m => !ids.includes(m.id));
}
function deleteSimMark(id) { deleteSimHeroEntry("Marks", sim => forgetSimMarks(sim, [id]), writeSimMarksLine); }

function renderSimBody(sim, now, minor, sights = []) {
  let s = getSimBody(sim, now), d = window.simBodyDraft || {}, m = window.simMarkDraft || (window.simMarkDraft = {});
  let row = (label, html) => `<label class="simField"><span>${label}</span><span>${html}</span></label>`;
  let num = (field, v, unit) => `<input class="simNumber" type="number" min="1" step="any" value="${v}" onchange="setSimBodyField('${field}',this.value)"> ${unit}`;
  let level = (list, v) => simOptions(list.map((b, i) => [i, simT(b[1], b[2])]), Math.max(0, simBandOf(list, v)));
  let marks = getSimMarks(sim, now);
  let zones = s && !s.plain && !minor ? `<div class="simNote">${s.zones.map(z => `${simT(z.fr, z.en)} : ${getSimZoneWord(z)}`).join(" · ")}</div>` : "";
  return `<section><h4>${simT("Silhouette et apparence", "Build and appearance")}</h4>
    ${s ? `<div class="simLine"><b>${formatSimHeight(s.height)}, ${formatSimWeight(s.weight)}</b></div>${s.plain ? "" : `<div class="simLine"><span>${simT("Corpulence", "Build")}</span> ${getSimBuildWord(s)}</div>`}<div class="simLine"><span>${simT("Musculature", "Muscles")}</span> ${simBandWord(SIM_MUSCLE, s.muscle)}</div><div class="simLine"><span>${simT("Endurance", "Endurance")}</span> ${simBandWord(SIM_ENDURANCE, s.endurance)}</div>${zones}`
      : `<div class="simNote">${simT("Sera estimé d'après l'histoire, ou écris-le ici.", "Will be estimated from the story, or write it here.")}</div>`}
    <details><summary>${simT("Modifier", "Edit")}</summary><div class="simForm">
      ${row(simT("Taille", "Height"), num("height", s ? Math.round(s.height) : escapeHtml(d.height || ""), "cm"))}${row(simT("Poids", "Weight"), num("weight", s ? s.weight.toFixed(1) : escapeHtml(d.weight || ""), "kg"))}
      ${s ? row(simT("Musculature", "Muscles"), `<select onchange="setSimBodyField('muscle',this.value)">${level(SIM_MUSCLE, s.muscle)}</select>`) + row(simT("Endurance", "Endurance"), `<select onchange="setSimBodyField('endurance',this.value)">${level(SIM_ENDURANCE, s.endurance)}</select>`)
        + (s.plain ? "" : row(simT("Prend du poids", "Gains weight"), `<select onchange="setSimBodyField('stores',this.value)">${simOptions([["even", simT("partout", "evenly")], ["belly", simT("surtout au ventre", "mostly belly")], ["hips", simT("surtout aux hanches", "mostly hips")]], sim.body.stores)}</select>`)) : ""}</div></details>
    ${marks.map(x => `<div class="simNeed simMark"><span>${escapeHtml(x.name)} <i>${escapeHtml([x.kind === "hair" ? "" : x.zone, x.state].filter(Boolean).join(", "))}</i>${(s => s ? `<span class="simNote" style="display:block">${escapeHtml(describeSimSight(s))}</span>` : "")(sights.find(s => s.type === "mark" && s.id === x.id))}</span><button class="simEye" title="${simT("Supprimer", "Delete")}" onclick="deleteSimMark('${x.id}')">✕</button></div>`).join("")}
    <details><summary>${simT("+ Tatouage, piercing, coiffure, cicatrice…", "+ Tattoo, piercing, hair, scar…")}</summary><div class="simForm">
      ${row(simT("Nom", "Name"), `<input class="simText" type="text" maxlength="50" value="${escapeHtml(m.name || "")}" oninput="window.simMarkDraft.name=this.value">`)}${row(simT("Où", "Where"), `<input class="simText" type="text" maxlength="30" value="${escapeHtml(m.zone || "")}" oninput="window.simMarkDraft.zone=this.value">`)}
      <div class="simButtons"><button class="btn" onclick="addSimMarkByHand()">${simT("Ajouter", "Add")}</button></div></div></details></section>`;
}
