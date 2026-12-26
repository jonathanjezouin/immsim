"use strict";
FILES.regard = "3.16.1";
// ───── Ce qu'on voit, ce qu'on devine, ce qui reste caché ; la position du corps ; l'ordre des affaires ─────
// Le corps est découpé plus finement que les zones de la fiche : une jupe couvre les cuisses, pas forcément les mollets.
var FINE = {
  "tête": ["tête", /\b(tete|crane|cheveux|oreilles?|front)\b/], visage: ["visage", /\b(visage|joues?|nez|levres?|bouche|yeux|paupieres?|menton|sourcils?|tempes?)\b/], cou: ["cou", /\b(cou|gorge|nuque)\b/],
  "décolleté": ["torse", /\b(decollete|clavicules?|haut de la poitrine)\b/], poitrine: ["torse", /\b(poitrine|seins?|pectora\w+|coeur|buste)\b/], ventre: ["torse", /\b(ventre|nombril|cotes|flancs?|taille)\b/],
  "haut du dos": ["dos", /\b(omoplates?|haut du dos)\b/], "bas du dos": ["dos", /\b(bas du dos|reins|chute des reins)\b/],
  "épaules": ["bras", /\bepaules?\b/], "haut des bras": ["bras", /\b(biceps|triceps|haut (du|des) bras)\b/], "avant-bras": ["bras", /\b(avant-bras|poignets?|coudes?)\b/], mains: ["mains", /\b(mains?|doigts?|paumes?)\b/],
  bassin: ["bassin", /\b(bassin|hanches?|fesses?|aine|pubis)\b/], cuisses: ["jambes", /\bcuisses?\b/], genoux: ["jambes", /\bgenoux?\b/], mollets: ["jambes", /\b(mollets?|tibias?|bas de la jambe)\b/], pieds: ["pieds", /\b(pieds?|talons?|malleoles?|chevi[l]les?)\b/]
};
function fineIn(text) { var n = norm(text); if(/\bbas du dos\b/.test(n)) return ["bas du dos"]; if(/\bavant-bras\b/.test(n)) return ["avant-bras"]; return Object.keys(FINE).filter(function(k) { return FINE[k][1].test(n); }); }
function fineOfZone(z) { return Object.keys(FINE).filter(function(k) { return FINE[k][0] === z; }); }
// La coupe : ce que dit la fiche, sinon ce que dit le nom. long : 0 très court à 3 long. arms : 0 sans manches, 1 courtes, 2 longues, 0.5 les épaules seulement. sheer : 1 laisse deviner, 2 transparent.
function cutOf(x) {
  var said = norm(x.cut || ""), n = norm(x.label) + " ; " + said, z = x.zones || [], sleeve = n.match(/\b(sans manches?|manches? (?:tres )?(?:courtes?|longues?|trois-quarts|3\/4|mi-longues?))\b/), rest = n.replace(/manches? (?:tres )?(?:courtes?|longues?|trois-quarts|3\/4|mi-longues?)/g, " ");
  var skirt = /\b(jupes?|robes?|tuniques?|kilt|toges?|kimonos?|peignoirs?|manteaux?|impermeables?|capes?|chemise de nuit)\b/.test(n), legs = /\b(mini\w*|micro\w*|tres courte?s?|ras des fesses|haut des cuisses)\b/.test(rest) ? 0 : /\b(genoux?|mi-longue?s?|midi|mi-mollets?)\b/.test(rest) ? 2 : /\b(shorts?|bermudas?|courte?s?|mi-cuisses?|boxers?|calecons?)\b/.test(rest) ? 1 : /\b(longue?s?|maxi|jusqu'aux pieds)\b/.test(rest) || !skirt ? 3 : 2;
  var arms = sleeve ? /sans/.test(sleeve[0]) ? 0 : /longues?$/.test(sleeve[0]) && !/mi-/.test(sleeve[0]) ? 2 : 1 : /\b(debardeurs?|bretelles|bustiers?|bandeau|dos nu|epaules (nues|denudees))\b/.test(n) ? 0 : /\b(t-shirts?|tee-shirts?|polos?)\b/.test(n) ? 1 : z.indexOf("bras") >= 0 ? 2 : 0.5;
  return {long: legs, arms: arms, skirt: skirt,
    low: /\b(decollete\w*|col en v|echancre\w*|bustiers?|bandeau|bretelles|debardeurs?)\b/.test(n), crop: /\b(crop\w*|nombril|ventre nu|brassieres?)\b/.test(n), back: /\bdos nu\b/.test(n), high: /\bcol (roule|montant)\b/.test(n),
    sheer: /\b(opaques?|(pas|non) transparente?s?)\b/.test(n) ? 0 : /\b(semi-transparent\w*|translucides?|laisse\w* deviner|peu transparent\w*|tres fine?s?|organza)\b/.test(n) ? 1 : /\b(transparent\w*|resille|tulle|filet|mousseline|en voile|voile de|dentelle)\b/.test(n) ? 2 : 0,
    tight: /\b(moulante?s?|seconde peau|leggings?|justaucorps)\b/.test(n) || /\bbody\b/.test(n)};
}
function isHose(x) { return x.layer === 1 && /\b(collants?|bas (de|en|noirs?|nylon|blancs?)|bas$|chaussettes?|mi-bas|jambieres?)\b/.test(norm(x.label)); }
function isBra(x) { return x.layer === 1 && /\b(soutien-?gorges?|soutif|brassieres?|bandeau)\b/.test(norm(x.label)); }
function openable(x) { return x.wear && (x.layer === 3 || x.layer === 2 && /\b(chemis\w+|gilets?|cardigans?|vestes?|vestons?|blazers?|blouses?|peignoirs?)\b/.test(norm(x.label))) && !/\b(pull|poncho|cape)\b/.test(norm(x.label)); }
function sleeved(x) { return x.wear && x.layer >= 2 && cutOf(x).arms === 2; }
// Les parties du corps que cette pièce couvre vraiment, là, maintenant.
function partsOf(g, x) {
  var c = cutOf(x), z = x.zones || [], out = [], n = norm(x.label), put = function(l) { l.forEach(function(k) { if(out.indexOf(k) < 0) out.push(k); }); };
  if(isBra(x)) return ["poitrine"].concat(/\b(sans bretelles|bandeau)\b/.test(n) ? [] : ["épaules"]);
  if(isHose(x)) return /\b(collants?|bas)\b/.test(n) && !/\bmi-bas\b/.test(n) ? ["cuisses", "genoux", "mollets", "pieds"] : /\b(jambieres?)\b/.test(n) ? ["mollets"] : ["mollets", "pieds"];
  if(!x.layer && z.indexOf("bras") >= 0) put(["avant-bras"]);
  z.forEach(function(k) {
    if(k === "torse") put([c.low || x.ajar ? "" : "décolleté", x.ajar ? "" : "poitrine", c.crop || x.ajar ? "" : "ventre"].filter(Boolean));
    else if(k === "dos") { if(!c.back) put(["haut du dos"].concat(c.crop ? [] : ["bas du dos"])); }
    else if(k === "bras") { if(x.layer) put(x.up || c.arms === 1 ? ["épaules", "haut des bras"] : c.arms === 2 ? ["épaules", "haut des bras", "avant-bras"] : c.arms ? ["épaules"] : []); }
    else if(k === "jambes") put(["cuisses", "genoux", "mollets"].slice(0, Math.max(0, c.long - (c.skirt && x.layer < 3 && /^(assis|accroupi)$/.test(poseOf(g)) ? 1 : 0)))); // une jupe remonte quand on s'assoit
    else put(fineOfZone(k));
  });
  if(z.indexOf("torse") >= 0 && z.indexOf("bras") < 0 && x.layer > 1) put(c.arms === 1 ? ["épaules", "haut des bras"] : c.arms ? ["épaules"] : []);
  if(z.indexOf("jambes") >= 0 && z.indexOf("torse") >= 0) put(["bassin"]);
  if(c.high) put(["cou"]); if(x.layer === 2 && /\bbottes\b/.test(n)) put(["mollets"]);
  return out;
}
// Qui est par-dessus qui : du plus près de la peau au plus loin.
function depth(x) {
  var n = norm(x.label);
  return x.layer === 3 ? 30 : x.layer === 1 ? isHose(x) ? 14 : 10 : x.layer !== 2 ? 15 : (x.zones || []).indexOf("pieds") >= 0 && x.zones.length < 3 ? 28 : /\b(armures?|cuirasses?|plastrons?|cottes?|harnois|gilet pare-balles|haubert)\b/.test(n) ? 27 : /\b(pulls?|gilets?|cardigans?|sweats?|sweat-shirts?|vestes?|vestons?|blazers?|chandails?|tabliers?)\b/.test(n) ? 25 : /\b(robes?|combinaisons?|salopettes?|costumes?|tailleurs?)\b/.test(n) ? 22 : /\bchemis\w+\b/.test(n) ? 21 : 20;
}
function sameRank(a, b) { return a.layer === b.layer && Math.abs(depth(a) - depth(b)) < 4; }
var SCREEN = /\b(echarpes?|foulards?|chales?|gants|mitaines|moufles|bonnets?|chapeaux?|cagoules?|bandages?|bandeaux?|voiles?|guetres|manchettes?|masques?)\b/;
function sheerOf(g, y) { var s = cutOf(y).sheer; return !s && g.wet && y.layer === 2 && /\b(blanc|blanche|clairs?|claire|pale|creme|ecru|beige)\b/.test(norm(y.label)) && !WARM.test(norm(y.label)) ? 1 : s; } // le tissu clair, trempé, laisse deviner
// 3 : on le voit. 2 : par transparence. 1 : on le devine, au tissu ou à la forme. 0 : caché.
function sightAt(g, part, deep, x) {
  var over = wornNow(g).filter(function(y) { return y !== x && depth(y) > deep && (y.layer || SCREEN.test(norm(y.label))) && partsOf(g, y).indexOf(part) >= 0; }).sort(function(a, b) { return depth(b) - depth(a); }); if(!over.length) return {see: 3};
  var solid = over.filter(function(y) { return !sheerOf(g, y); }), by = bareName((solid.length ? solid : over)[0]);
  if(!adult(g)) return {see: 0, by: by};
  if(!solid.length) return {see: over.length === 1 && sheerOf(g, over[0]) === 2 ? 2 : 1, by: by};
  return {see: x && x.layer === 1 && !isHose(x) && over.every(function(y) { return cutOf(y).tight || sheerOf(g, y); }) ? 1 : 0, by: by, shape: true};
}
// state : seen, part (parts : où on le voit), sheer, hint ou hidden ; by : ce qui le couvre.
function viewFrom(all) {
  var on = all.filter(function(v) { return v.see === 3; }), best = all.slice().sort(function(a, b) { return b.see - a.see; })[0];
  if(!best || on.length === all.length) return {state: "seen", parts: []};
  return on.length ? {state: "part", parts: on.map(function(v) { return v.part; })} : {state: ["hidden", "hint", "sheer"][best.see], parts: [], by: best.by, shape: best.shape};
}
function viewItem(g, x) { return viewFrom(partsOf(g, x).map(function(k) { return Object.assign({part: k}, sightAt(g, k, depth(x), x)); })); }
function markParts(m) { if(m.part && m.part.length) return m.part; var told = fineIn(m.what).filter(function(k) { return m.zones.indexOf(FINE[k][0]) >= 0; }); return told.length ? told : [].concat.apply([], m.zones.map(fineOfZone)); }
function viewMark(g, m) { return viewFrom(markParts(m).map(function(k) { return Object.assign({part: k}, sightAt(g, k, -1, null)); })); }
function seenItem(g, x) { return /^(seen|part)$/.test(viewItem(g, x).state); }
function seenMark(g, m) { return /^(seen|part)$/.test(viewMark(g, m).state); }
function atParts(list) { return list.map(function(k) { return {"tête": "à la tête", visage: "au visage", cou: "au cou", "décolleté": "au décolleté", poitrine: "à la poitrine", ventre: "au ventre", "haut du dos": "en haut du dos", "bas du dos": "en bas du dos", "épaules": "aux épaules", "haut des bras": "en haut des bras", "avant-bras": "aux avant-bras", mains: "aux mains", bassin: "aux hanches", cuisses: "aux cuisses", genoux: "aux genoux", mollets: "aux mollets", pieds: "aux pieds"}[k]; }).join(", "); }
function viewText(v) { return v.state === "seen" ? "visible" : v.state === "part" ? "visible " + atParts(v.parts) : v.state === "sheer" ? "se voit à travers : " + v.by : v.state === "hint" ? "se devine sous : " + v.by : "caché" + (v.by ? " par : " + v.by : ""); }
// Une poche pleine fait une bosse, sauf sous un manteau.
function bumps(g) { return wornNow(g).some(function(x) { return x.layer === 3 && !x.ajar; }) ? [] : g.kit.filter(function(x) { return x.at === "pocket" && !x.holds && x.size > 0; }); }
function guessed(g) {
  return (adult(g) ? wornNow(g).filter(function(x) { return /^(sheer|hint)$/.test(viewItem(g, x).state); }).map(function(x) { return bareName(x) + " (" + viewText(viewItem(g, x)) + ")"; }).concat(g.look.marks.filter(function(m) { return /^(sheer|hint)$/.test(viewMark(g, m).state); }).map(function(m) { return m.what + " (" + viewText(viewMark(g, m)) + ")"; })) : [])
    .concat(bumps(g).map(function(x) { return bareName(x) + " (fait une bosse dans la poche)"; }));
}
// Ce qui, à portée de main, cacherait cette marque.
function hiders(g, m) {
  return g.kit.filter(function(x) { return x.wear && x.at !== "worn" && x.layer !== 1 && reach(g, x); }).filter(function(x) { var was = x.at; x.at = "worn"; var ok = viewMark(g, m).state === "hidden"; x.at = was; return ok; }).sort(function(a, b) { return a.layer - b.layer; }).slice(0, 3);
}
// Remonter ses manches, ouvrir ou fermer : on montre ou l'on cache sans se changer.
function adjust(g, text, say) {
  norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")).replace(/’/g, "'").split(/[.!?\n;,]+| puis | et (?=je |j'|(?:re)?mont|(?:re)?descen|ouvr|ferm)/).forEach(function(s) {
    if(/\b(ne|sans|demain)\b|\bn'/.test(s)) return; var on = wornNow(g);
    if(/\bmanches?\b/.test(s)) { var up = /\b(remont|retrouss|relev|roul)\w*/.test(s), down = /\b(baiss|descend|redescend|rabat|rabaiss|deroul|tir)\w*/.test(s); if(up || down) on.filter(sleeved).forEach(function(x) { if(!!x.up === up) return; if(up) x.up = true; else delete x.up; say((up ? "manches remontées : " : "manches baissées : ") + bareName(x)); }); return; }
    var shut = /\b(ferme|fermer|referme|refermer|boutonne|reboutonne|zippe|boutonner)\b/.test(s), open = /\b(ouvre|ouvrir|entrouvre|deboutonne|deboutonner|degrafe|dezippe)\b/.test(s); if(shut || open) mentioned(on.filter(openable), s).forEach(function(x) { if(!!x.ajar === open) return; if(open) x.ajar = true; else delete x.ajar; say((open ? "ouvert : " : "fermé : ") + bareName(x)); });
  });
}
// Être vu : ce qu'on cache et qui se voit pèse, selon qu'on le voit vraiment ou qu'on le devine.
function feelSeen(g, p, others, say) {
  var marks = p.sleep ? [] : g.look.marks.map(function(m) { return {m: m, see: {seen: 2, part: 2, sheer: 1, hint: 1, hidden: 0}[viewMark(g, m).state]}; }), was = getLine(g, "wear:mark");
  var shame = marks.filter(function(x) { return x.m.feel < 0 && x.see; }).sort(function(a, b) { return b.see - a.see; })[0], proud = marks.find(function(x) { return x.m.feel > 0 && x.see === 2; });
  if(others && shame) { var w = shame.see === 2 ? -7 : -3; if(!was || was.w > w) { addLine(g, {key: "wear:mark", what: (w === -7 ? "On peut voir ceci : " : "On peut deviner ceci : ") + shame.m.what, w: w, life: "fade"}); say((w === -7 ? "visible : " : "deviné : ") + shame.m.what); } }
  else if(was && was.w < 0) dropLine(g, "wear:mark");
  if(others && proud && !shame) addLine(g, {key: "wear:mark", what: "On remarque ceci, et j'en suis content~e : " + proud.m.what, w: 3, life: "fade"});
  if(!others || p.sleep || !adult(g) || undressed(g) || allure(g).indexOf("provocant") >= 0 || getLine(g, "wear:peek")) return;
  var peek = wornNow(g).find(function(x) { var v = viewItem(g, x); return x.layer === 1 && !isHose(x) && (v.state === "sheer" || v.state === "hint" && !v.shape || v.state === "part" && v.parts.some(function(k) { return k !== "épaules"; })); });
  if(peek) { addLine(g, {key: "wear:peek", what: "On devine ce que je porte dessous : " + bareName(peek), w: -3, life: "fade"}); say("deviné : " + bareName(peek)); }
}

// ───── La position : debout, assis, accroupi, allongé ─────
var POSES = {debout: "debout", assis: "assis~e", accroupi: "accroupi~e", allonge: "allongé~e"};
var POSEWORDS = [["allonge", /\b(?:m'(?:allong|etend|etal)\w*|me (?:re)?couch\w*|je (?:suis|reste) (?:encore |toujours )?(?:allonge|etendu|couche)e?)\b/g], ["assis", /\b(?:m'(?:assois|assoit|assoie|assieds|asseoir|assoir|affale\w*)|m'installer? (?:a|au|sur|dans)|me (?:rassois|rassieds|rasseoir)|je (?:suis|reste) (?:encore |toujours )?assise?)\b/g], ["accroupi", /\b(?:m'(?:accroupi\w*|agenouill\w*)|je (?:suis|reste) (?:accroupie?|a genoux))\b/g], ["debout", /\b(?:me (?:re)?lev\w*|me mets debout|me mettre debout|me remets (?:debout|sur (?:mes )?pieds)|je (?:suis|reste) debout|je (?:marche|cours|danse|sors|pars|bondis|titube|m'avance|me dirige|me releve)|traine (?:mes|les) pieds|d'un pied sur l'autre)\b/g]];
function poseIn(text) { // la dernière dite l'emporte ; « sans me lever » ne lève personne
  var n = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ").replace(/^\s*[—–].*$/gm, " ")).replace(/’/g, "'"), last = {i: -1, pose: ""};
  POSEWORDS.forEach(function(w) { var m; w[1].lastIndex = 0; while((m = w[1].exec(n))) { var before = n.slice(Math.max(0, m.index - 28), m.index), after = n.slice(m.index + m[0].length, m.index + m[0].length + 6); if(/\b(?:ne|sans|avant de|au lieu de|pas a|manque de|risque de|empecher de|evite de|failli|voudrais|demain)(?: [a-z]+)? $/.test(before) || /^ pas\b/.test(after)) continue; if(m.index > last.i) last = {i: m.index, pose: w[0]}; } });
  return last.pose;
}
function poseOf(g) { return POSES[g.pose] ? g.pose : "debout"; }
// Le poids que le corps soutient vraiment : le siège en prend la moitié, le sol presque tout, et l'on pose son sac.
function burden(g, pose) {
  if(!g.kit) return 0; pose = pose || poseOf(g); var bag = bagOf(g), share = {debout: [1, 1, 1], accroupi: [1, 1, 1], assis: [0.5, 0.5, 0], allonge: [0.2, 0, 0]}[pose];
  return g.kit.filter(function(x) { return withMe(g, x); }).reduce(function(s, x) { return s + x.kg * share[bag && x === bag || x.at === "bag" ? 2 : x.at === "hand" ? 1 : 0]; }, 0);
}
// Se relever sous une charge. Allongé, c'est bien plus dur qu'assis ; chaque essai apprend un peu comment s'y prendre.
function riseRatio(g, p, text) {
  var pose = poseOf(g); if(pose === "debout" || !g.kit) return 0;
  var off = function(x) { return (p.prep || g.prep && prepSteps(g, g.prep) || []).some(function(s) { return s.label === x.label && !/^(worn|pocket|bag)$/.test(s.at); }) || takesOff(x.label, text, x); };
  var bag = bagOf(g), drop = bag && off(bag), kg = g.kit.filter(function(x) { return withMe(g, x) && x.at !== "hand" && !off(x) && !(drop && x.at === "bag"); }).reduce(function(s, x) { return s + x.kg; }, 0);
  if(["eat", "sleep", "body"].some(function(k) { var l = getLine(g, k); return l && lineValue(l, g.t) <= -7; })) kg *= 1.15;
  return kg / room(g) / (pose === "allonge" ? 1 : 1.5) + (pose === "allonge" && kg > 8 && wornNow(g).some(function(x) { return x.stops.indexOf("se pencher") >= 0 && !off(x); }) ? 0.15 : 0);
}
function wantsUp(g, p, text) { var to = poseIn(text); return poseOf(g) !== "debout" && !p.sleep && !p.wait && !p.later && (p.trip || p.out && !g.out || to === "debout" || !to && /^(courir|marcher longtemps|grimper|se battre|nager)$/.test(p.gesture || "")); }
function decideRise(g, p) {
  p.rise = null; if(!g.kit || p.type === "question") return; var text = p.whole || p.said || ""; if(!wantsUp(g, p, text)) return;
  var r = riseRatio(g, p, text), level = r >= 2.4 ? 4 : r >= 1.7 ? 3 : r >= 1.2 ? 2 : r >= 0.8 ? 1 : 0; if(!level) return;
  if(p.help > 0 && level === 4) level = 3; // à deux, l'impossible devient très dur
  var goal = [0, 8, 12, 16, 99][level] - 4 * Math.max(0, p.help || 0) - 2 * Math.min(4, g.tries || 0), roll = die(20); p.rise = {ok: level < 4 && roll >= goal, goal: goal, roll: roll};
  if(p.rise.ok) return;
  p.trip = p.shut = p.dest = p.deeds = null; p.duty = p.ahead = p.place = p.gesture = p.skill = ""; p.only = p.out = false; p.price = 0; p.effort = 0; p.hard = "impossible"; p.min = Math.min(p.min, 5);
}
function riseFacts(g, p) {
  if(!p.rise) return []; var heavy = wornNow(g).concat(bagOf(g) && withMe(g, bagOf(g)) ? bagOf(g) : []).filter(function(x) { return x.at !== "hand"; }).sort(function(a, b) { return b.kg - a.kg; })[0], what = heavy ? bareName(heavy) : "ce qu'~il porte";
  return [p.rise.ok ? "@ était " + POSES[poseOf(g)] + " et se relève sous le poids de ceci : " + what + ". Cela lui coûte, montre-le en une phrase, puis continue." : "@ est " + POSES[poseOf(g)] + " et essaie de se relever, mais n'y arrive pas : ceci pèse trop : " + what + ". ~il reste au même endroit, dans la même position, et rien d'autre n'a lieu. Laisse voir, sans le conseiller, ce qui aiderait : enlever une pièce, prendre appui, une main tendue."];
}
function applyPose(g, p, scene, say) {
  if(p.wait) return; var was = poseOf(g), before = burden(g, was);
  if(p.rise && !p.rise.ok) { g.tries = (g.tries || 0) + 1; addLine(g, {key: "load:down", what: "Je n'arrive pas à me relever, tout ce que je porte me retient", w: g.tries > 1 ? -7 : -3, life: "fade"}); say("resté " + POSES[was].replace(/~e/, "")); return; }
  var now = p.sleep ? "allonge" : poseIn(scene) || poseIn(p.whole || p.said) || (p.trip || p.rise ? "debout" : was);
  if(was !== "debout" && now === "debout" && riseRatio(g, p, scene) >= 1.2 && !p.rise) now = was; // la scène ne relève pas quelqu'un que son poids cloue au sol
  if(now === "debout") delete g.pose; else g.pose = now; if(now !== was) say("position : " + POSES[now].replace(/~e/, ""));
  if(now === "debout") { g.tries = 0; dropLine(g, "load:down"); }
  var max = room(g); if(was === "debout" && now !== "debout" && before > max * 0.8 && burden(g, now) < before * 0.7) addLine(g, {key: "load:rest", what: "Le poids me lâche enfin, " + POSES[now], w: 3, life: "fade"});
  if(was === "debout" && now === "debout" && !p.sleep && p.to - p.start >= H && before > max * 0.6 && before <= max) addLine(g, {key: "load:long", what: "À la longue, ce que je porte me tire sur le dos", w: -3, life: "fade"});
}
function poseNote(g) {
  var pose = poseOf(g), r = weight(g) / room(g); return POSES[pose] + (r < 0.7 ? "" : pose === "allonge" ? ", le poids de ses affaires repose sur le sol, mais se relever sera difficile" : pose === "assis" ? ", ce qu'~il porte pèse moins ainsi" : r > 1 ? ", écrasé~e par ce qu'~il porte" : ", ce qu'~il porte pèse");
}

// ───── Mettre de l'ordre ─────
var KINDS = ["Manteaux", "Hauts", "Bas", "D'une pièce", "Dessous", "Chaussures", "Accessoires", "Objets"];
function kindOf(x) { var z = x.zones || [], has = function(k) { return z.indexOf(k) >= 0; }; return !x.wear ? "Objets" : x.layer === 3 ? "Manteaux" : x.layer === 1 ? "Dessous" : !x.layer ? "Accessoires" : has("torse") && has("jambes") ? "D'une pièce" : has("torse") || has("bras") ? "Hauts" : has("bassin") || has("jambes") ? "Bas" : has("pieds") ? "Chaussures" : "Accessoires"; }
function homeFor(g, x) { var s = (g.look.kinds || {})[kindOf(x)]; return s && g.look.spots.indexOf(s) >= 0 ? s : g.look.spots[0]; }
function atHomeNow(g) { return g.kit.filter(function(x) { return x.at === "home"; }); }
function astray(g) { var k = g.look.kinds || {}; return atHomeNow(g).filter(function(x) { return FLOOR.test(norm(x.spot || "")) || k[kindOf(x)] && x.spot !== homeFor(g, x); }); }
// Un meuble où tout se mélange : il faut fouiller.
function jumble(g, spot) { var all = atHomeNow(g).filter(function(x) { return x.spot === spot && x.wear; }), kinds = all.map(kindOf).filter(function(k, i, a) { return a.indexOf(k) === i; }); return all.length >= 12 && kinds.length >= 4; }
function inOrder(g) { var all = atHomeNow(g), k = g.look.kinds || {}; return all.length >= 8 && Object.keys(k).length >= 2 && !astray(g).length && !g.look.spots.some(function(s) { return jumble(g, s); }); }
function feelOrder(g, say) {
  var now = inOrder(g); if(now && !g.neat && g.atHome) { addLine(g, {key: "tidy", what: "Chaque chose est à sa place", w: 3, life: "fade"}); say("tout est à sa place"); }
  g.neat = now;
}
function byKind(a, b) { return KINDS.indexOf(kindOf(a)) - KINDS.indexOf(kindOf(b)) || (a.label < b.label ? -1 : 1); }
// Ce qu'on porte, de l'extérieur vers la peau, ou de la tête aux pieds.
var LEVELS = [["Par-dessus", 3], ["Vêtements", 2], ["Dessous", 1], ["Accessoires", 0]], HEIGHTS = [["Tête et cou", /^(tête|visage|cou)$/], ["Haut du corps", /^(torse|dos|bras|mains)$/], ["Bas du corps", /^(bassin|jambes)$/], ["Pieds", /^pieds$/]];
function wornGroups(g) {
  var on = wornNow(g).slice().sort(function(a, b) { return depth(b) - depth(a); }), low = function(x) { return isHose(x) ? 2 : Math.max(0, HEIGHTS.findIndex(function(h) { return (x.zones || []).some(function(z) { return h[1].test(z); }) && (h[0] !== "Tête et cou" || !(x.zones || []).some(function(z) { return z === "torse"; })); })); };
  return (g.wornBy === "corps" ? HEIGHTS.map(function(h, i) { return [h[0], on.filter(function(x) { return low(x) === i; })]; }) : LEVELS.map(function(l) { return [l[0], on.filter(function(x) { return (x.layer || 0) === l[1]; })]; })).filter(function(q) { return q[1].length; });
}
function orderHtml(g, off) {
  if(!g.atHome) return ""; var kinds = KINDS.filter(function(k) { return g.kit.some(function(x) { return kindOf(x) === k; }); }), set = g.look.kinds || {}, lost = astray(g).filter(function(x) { return !(g.prep && g.prep.moves[x.label]); });
  return "<details data-g='order'><summary>Organiser mon rangement</summary><p class='note'>Choisis où va chaque genre de chose. Le linge propre, les achats et ce que tu enlèves iront là d'eux-mêmes. Un meuble où tout se mélange fait perdre du temps.</p>"
    + kinds.map(function(k) { return "<div class='piece'><div>" + esc(k) + "</div><select data-kind='" + esc(k) + "' aria-label='Où ranger : " + esc(k) + "'" + off + "><option value=''>n'importe où</option>" + g.look.spots.map(function(s) { return "<option" + (set[k] === s ? " selected" : "") + ">" + esc(s) + "</option>"; }).join("") + "</select></div>"; }).join("")
    + "<div class='row'><button data-spot='add'" + off + ">Ajouter un rangement</button>" + g.look.spots.filter(function(s) { return g.look.spots.length > 1 && !g.kit.some(function(x) { return x.at === "home" && x.spot === s; }); }).map(function(s) { return "<button data-spot='drop' data-name='" + esc(s) + "'" + off + ">Retirer : " + esc(s) + "</button>"; }).join("") + (lost.length ? "<button data-spot='tidy'" + off + ">Tout remettre à sa place (" + lost.length + ")</button>" : "") + "</div></details>";
}
function spotDeed(g, d) {
  if(d.spot === "add") { var name = short((prompt("Un nom pour ce rangement, comme « tiroir du haut » :") || "").replace(/[|,;:*#@~{}[\]<>]/g, " ").trim().toLowerCase(), 30); if(!name || g.look.spots.length >= 8 || g.look.spots.some(function(s) { return norm(s) === norm(name); }) || FLOOR.test(norm(name))) return; g.look.spots.push(name); }
  else if(d.spot === "drop") { g.look.spots = g.look.spots.filter(function(s) { return s !== d.name; }); Object.keys(g.look.kinds || {}).forEach(function(k) { if(g.look.kinds[k] === d.name) delete g.look.kinds[k]; }); }
  else if(d.spot === "tidy") astray(g).forEach(function(x) { planMove(g, x.label, {at: "home", spot: homeFor(g, x)}); });
}
function sayHtml(line, text, off) { return "<button data-say='" + esc(line) + "'" + off + ">" + esc(text) + "</button>"; }
function adjustHtml(g, x, off) { return x.at !== "worn" ? "" : (sleeved(x) ? sayHtml(x.up ? "Je baisse mes manches." : "Je remonte mes manches.", x.up ? "Baisser les manches" : "Remonter les manches", off) : "") + (openable(x) ? sayHtml((x.ajar ? "Je ferme " : "J'ouvre ") + "ceci : " + bareName(x) + ".", x.ajar ? "Fermer" : "Ouvrir", off) : ""); }
function lookHtml(g, off) {
  var look = lookText(g), pose = poseOf(g), kg = function(n) { return n.toFixed(1).replace(".", ","); }, me = function(s) { return fill(L(g), s); }, line = function(k, x) { return x.length ? "<p><strong>" + k + "</strong> : " + esc(x.join(", ")) + ".</p>" : ""; };
  return line("On voit", look.seen) + line("On devine", look.guessed) + line("Caché", look.hidden) + line("Allure", look.words)
    + g.look.marks.map(function(m) { var v = viewMark(g, m), h = m.feel < 0 && v.state !== "hidden" ? hiders(g, m) : []; return "<div class='piece'><div>" + esc(m.what) + "<small>" + esc([m.feel < 0 ? "j'en ai honte" : m.feel ? L(g).she ? "j'en suis fière" : "j'en suis fier" : "", viewText(v), h.length ? "le cacherait : " + h.map(bareName).join(", ") : ""].filter(Boolean).join(" · ")) + "</small></div></div>"; }).join("")
    + "<p><strong>Position</strong> : " + esc(me(POSES[pose])) + ". <strong>Je porte</strong> " + kg(weight(g)) + " kg" + (pose === "debout" ? "" : ", et j'en soutiens " + kg(burden(g))) + " ; à l'aise jusqu'à " + room(g) + " kg.</p>"
    + "<div class='row'>" + (pose === "debout" ? "" : sayHtml("Je me lève.", "Me lever", off)) + (pose === "assis" ? "" : sayHtml("Je m'assois.", "M'asseoir", off)) + (pose === "allonge" ? "" : sayHtml("Je m'allonge.", "M'allonger", off)) + "</div>" + (pose !== "debout" && riseRatio(g, {}, "") >= 0.8 ? "<p class='note'>Avec tout ce poids, me relever ne sera pas facile.</p>" : "");
}
