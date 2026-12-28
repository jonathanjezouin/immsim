"use strict";
FILES.affaires = "3.20.2";
// ───── Ce que le héros porte, montre et transporte ─────
// L'app ne connaît aucun vêtement : elle ne connaît que des propriétés, écrites par l'IA ou par le joueur, une chose par ligne.
// g.things reste la liste des choses ; g.kit dit de chacune (label) où elle est et ce qu'elle fait.
// at : worn, hand, pocket, bag, home (spot : le meuble, ou par terre), away (spot : le lieu). layer : 0 accessoire, 1 dessous, 2 dessus, 3 manteau. feel : -2 pénible à 2 très confortable.
var ZONES = {"tête": /\b(tete|crane|cheveux|oreilles?|front)\b/, visage: /\b(visage|joues?|nez|levres?|bouche|yeux|menton|sourcils?)\b/, cou: /\b(cou|gorge|nuque)\b/, bras: /\b(bras|epaules?|poignets?|coudes?|avant-bras)\b/, mains: /\b(mains?|doigts?)\b/, torse: /\b(torse|poitrine|buste|ventre|taille|corps|tronc)\b/, dos: /\b(dos|corps|tronc)\b/, bassin: /\b(bassin|hanches?|fesses|entrejambe|corps)\b/, jambes: /\b(jambes?|cuisses?|genoux?|mollets?|tibias?)\b/, pieds: /\b(pieds?|talons?)\b/};
var ALLURES = ["soigné", "négligé", "sobre", "voyant", "chic", "décontracté", "sage", "provocant", "rude", "doux", "sportif", "rebelle"];
var GESTURES = ["courir", "marcher longtemps", "grimper", "se pencher", "lever les bras", "s'asseoir", "nager", "se battre", "porter lourd", "travailler finement"];
var FEELS = ["pénible", "gênant", "neutre", "confortable", "très confortable"], PLACES = {worn: "sur moi", hand: "en main", pocket: "en poche", bag: "dans le sac"}, LOADS = {faible: 8, ordinaire: 14, grande: 25};
var FLOOR = /\b(terre|sol|plancher|traine)\b/;
function zonesIn(text) { var n = norm(text); return Object.keys(ZONES).filter(function(z) { return ZONES[z].test(n); }); }
function gestureIn(text) { var n = norm(text); return GESTURES.find(function(x) { var w = norm(x).split(" "); return n.indexOf(norm(x)) >= 0 || (x === "se pencher" && /\b(pench|accroupi|baiss)/.test(n)) || x === "s'asseoir" && /\bassi|assoi|asseoi/.test(n) || x === "courir" && /\bcour(s|t|ir|ez|ant)\b/.test(n) || x === "lever les bras" && /\bbras (leve|en l'air)|\bleve\w* (les|le) bras/.test(n) || w.length === 1 && n.indexOf(w[0].slice(0, 5)) >= 0; }) || ""; }
function allureIn(text) { var n = norm(text); return ALLURES.filter(function(a) { return new RegExp("\\b" + norm(a) + "e?s?\\b").test(n); }); }
function feelIn(n) { return /\btres confortable\b/.test(n) ? 2 : /\b(inconfortable|genante?|desagreable)\b/.test(n) ? -1 : /\bpenible|douloureu/.test(n) ? -2 : /\bconfortable\b/.test(n) ? 1 : /^neutre\b/.test(n) ? 0 : null; }
function placeIn(text, spots) {
  var n = norm(text).replace(/^(?:range|pose|mis|laisse|remis)e?s? ?:? ?/, "").replace(/^(?:il|elle|c') ?est /, "");
  if(/^(en |a la |dans (la |ses |les )?|tenue? (en|a la) )mains?\b|^main$/.test(n)) return {at: "hand"};
  if(/^(porte|enfile|mis sur|sur (moi|lui|elle|soi)|au (poignet|cou|doigt)|aux pieds)/.test(n)) return {at: "worn"};
  if(/^((a|sur) (l'|son |mon |les )?epaules?|sur le dos|au dos)\b/.test(n)) return {at: "pocket"};
  if(/^(en |dans (la |sa |une |ma )?)?poche/.test(n)) return {at: "pocket"};
  if(/^(dans )?(le |son |mon |un |au )?(fond du )?sac\b/.test(n)) return {at: "bag"};
  if(FLOOR.test(n) && n.length < 30) return {at: "home", spot: "par terre"};
  // Des mots entiers : « confortable » n'est pas une table.
  var said = n.split(/[^a-z]+/), like = function(s) { return norm(s).split(/[^a-z]+/).filter(function(w) { return w.length > 3 && said.some(function(y) { return y === w || y === w + "s" || y + "s" === w; }); }).length; }, spot = (spots || []).slice().sort(function(a, b) { return like(b) - like(a); })[0];
  return spot && like(spot) ? {at: "home", spot: spot} : null;
}
function kgIn(text) { var m = norm(text).match(/(\d+(?:[.,]\d+)?)\s*(kg|kilos?|g|grammes?)\b/); return m ? Math.min(200, Number(m[1].replace(",", ".")) / (m[2][0] === "g" ? 1000 : 1)) : null; }

// Une fiche, une chose par ligne. Les cases se reconnaissent à leur contenu ou à leur étiquette : l'IA en saute.
function readKit(text) {
  var out = {items: [], cards: [], marks: [], cares: [], spots: [], tastes: {}, body: {size: "", force: "ordinaire", sign: "", presence: "ordinaire"}, home: true}, none = function(x) { return !x || /^(rien|aucune?|non|neant)\b/.test(norm(x)); };
  var rows = dropOwn(text || "").replace(/\b(nothing|none)\b/gi, "rien").replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/); return m && {k: norm(m[1]), c: m[2].split("|").map(function(x) { return x.trim().replace(/\s*\.$/, ""); }).filter(Boolean)}; }).filter(Boolean);
  rows.forEach(function(r) { if(r.k === "meubles") { r.c.forEach(function(x) { if(/^(ou commence|commence|depart|chez|ailleurs|oui|non)/.test(norm(x))) out.home = !/ailleurs|non/.test(norm(x)); else x.split(/[,;]/).forEach(function(y) { if(y.trim() && out.spots.length < 8) out.spots.push(short(y.trim().toLowerCase(), 30)); }); }); } });
  if(!out.spots.length) out.spots = ["rangé chez moi"];
  rows.forEach(function(r) {
    var c = r.c.slice(1), tag = function(re) { var i = c.findIndex(function(x) { return re.test(norm(x)); }); return i < 0 ? "" : c.splice(i, 1)[0].replace(/^[^:]{0,24}:\s*/, ""); };
    if(none(r.c[0])) return;
    if(r.k === "fiche") { out.cards.push(r.c); return; }
    if(r.k === "silhouette") {
      out.body.cm = cmIn(r.c.join(" | ")); out.body.kg = kiloIn(r.c.join(" | ")); out.body.size = short(r.c[0].replace(/^[^:]{0,24}:\s*/, ""), 80); c = c.filter(function(x) { return !(x.length < 40 && kiloIn(x) || x.length < 24 && cmIn(x)); }); var f = norm(tag(/^force/) || c.find(function(x) { return /^(faible|ordinaire|grande)$/.test(norm(x)); })), p = norm(tag(/^presence/) || (c.length > 1 && /^(effacee?|ordinaire|forte)$/.test(norm(c[c.length - 1])) ? c.pop() : ""));
      out.body.force = /faible/.test(f) ? "faible" : /grande|forte/.test(f) ? "grande" : "ordinaire"; out.body.presence = /effac/.test(p) ? "effacée" : /forte/.test(p) ? "forte" : "ordinaire";
      out.body.sign = short(c.find(function(x) { return !/^(faible|ordinaire|grande|forte|effacee)$/.test(norm(x)); }) || "", 90);
    } else if(r.k === "marque") {
      var part = c.map(fineIn).find(function(z) { return z.length; }) || fineIn(r.c[0]), zone = c.map(zonesIn).find(function(z) { return z.length; }) || zonesIn(r.c[0]); if(!zone.length) zone = part.map(function(k) { return FINE[k][0]; }); var n = norm(c.join(" | "));
      if(zone.length) out.marks.push({what: short(r.c[0], 80), zones: zone.slice(0, 2), feel: /hont|cache/.test(n) ? -1 : /fier/.test(n) ? 1 : 0}); if(zone.length && part.length && part.length < 3 && !(part.length === 1 && part[0] === zone[0])) out.marks[out.marks.length - 1].part = part;
    } else if(r.k === "soin") {
      var hours = c.join(" | ").match(/(\d+)\s*(h|heures?|j|jours?)\b/i), mins = c.join(" | ").match(/(\d+)\s*(min|minutes?)\b/i), off = /enlever|demaquill|retirer/.test(norm(c.join(" "))), bare = c.filter(function(x) { return /^\d+$/.test(x); });
      if(!hours && bare.length) hours = [0, bare.shift(), "h"]; if(!mins && bare.length) mins = [0, bare.shift()];
      var say = c.filter(function(x) { return !/\d+\s*(h|heures?|j|jours?|min|minutes?)\b/i.test(x) && !/^(a enlever|a retirer|oui|non|rien|\d+$)/.test(norm(x)); });
      out.cares.push({name: short(r.c[0].toLowerCase(), 40), done: short((say[0] || "fait").replace(/^[^:]{0,20}:\s*/, ""), 60), undone: short((say[1] || "à refaire").replace(/^[^:]{0,20}:\s*/, ""), 60), hours: hours ? Math.max(1, Math.min(720, Number(hours[1]) * (/^j/i.test(hours[2]) ? 24 : 1))) : 12, min: mins ? Math.max(1, Math.min(120, Number(mins[1]))) : 10, off: off});
    } else if(r.k === "gout") {
      var likes = allureIn(c.filter(function(x) { return !/^(deplai|rebut|n'aime)/.test(norm(x)); })[0] || ""), no = allureIn(c.slice(1).join(" "));
      if(likes.length) out.tastes[r.c[0]] = {likes: likes.slice(0, 2), no: no.filter(function(x) { return likes.indexOf(x) < 0; }).slice(0, 1)};
    } else if(r.k === "vetement" || r.k === "objet" || r.k === "range") {
      var x = {label: short(r.c[0], 90), at: "home", spot: out.spots[0], kg: null, size: 1}, wear = r.k === "vetement", notes = []; if(wear) takeWorth(x, c, out.spots);
      var slip = tag(/^(glisse|decouvre|bouge)/), stop = tag(/^(empeche|gene pour|interdit)/), min = c.findIndex(function(y) { return /^\d+\s*min/i.test(y); });
      var cut = wear ? tag(/^coupe\b/) || tag(/^(?!.*:)(?=.*\b(opaque|transparente?|moulante?|laisse deviner|manches (courtes|longues)|sans manches)\b)(?!(tres |in)?confortable|neutre|penible)/) : ""; if(!none(cut) && !/\bou (longues?|transparente|moulante)\b/.test(norm(cut))) x.cut = short(cut, 90); min = c.findIndex(function(y) { return /^\d+\s*min/i.test(y); });
      if(min >= 0) x.min = Math.min(60, Number(c.splice(min, 1)[0].match(/\d+/)[0]));
      if(!none(stop)) x.stops = stop.split(/[,;]| et /).map(gestureIn).filter(Boolean).slice(0, 3);
      if(!none(slip) && gestureIn(slip) && !none(slip.replace(/^[^,:]{0,30}[,:]\s*/, ""))) x.slip = {on: gestureIn(slip), what: short(slip.replace(/^[^,:]{0,30}[,:]\s*/, ""), 90)};
      c.forEach(function(cell) {
        var bare = cell.replace(/^(?:couvre|parties?|couche|confort|allure|style|ou|lieu|place|poids|taille|etat|état|où)\s*:\s*/i, ""), n = norm(bare), kg = /^\d+(?:[.,]\d+)?$/.test(bare) ? Math.min(200, Number(bare.replace(",", "."))) : kgIn(bare), labelled = /^(couvre|parties?)\s*:/i.test(cell), act = wear && bare.length < 90 && !labelled ? gestureIn(bare) : "", feel = wear ? feelIn(n) : null, place = labelled || feel !== null ? null : placeIn(bare, out.spots), zones = zonesIn(bare), looks = allureIn(bare);
        if(/^(un |dans un )?(des |de ses |de ces )?meubles?$/.test(n)) { x.placed = x.vague = true; x.at = "home"; return; } // le modèle recopié
        if(kg !== null && x.kg === null) x.kg = kg;
        else if(wear && x.layer === undefined && /^(dessous|dessus|manteau|accessoire)\b/.test(n)) x.layer = {de: /^dessous/.test(n) ? 1 : 2, ma: 3, ac: 0}[n.slice(0, 2)];
        else if(labelled) x.zones = zones;
        else if(act && norm(bare).indexOf(norm(act)) === 0) { if(norm(bare) === norm(act)) x.stops = (x.stops || []).concat(act); else if(!x.slip && /[,:]/.test(bare) && !none(bare.replace(/^[^,:]*[,:]\s*/, ""))) x.slip = {on: act, what: short(bare.replace(/^[^,:]*[,:]\s*/, ""), 90)}; }
        else if(place && !x.placed) { x.placed = true; x.at = place.at; x.spot = place.spot || ""; }
        else if(wear && feel !== null && x.feel === undefined) { x.feel = feel; x.says = short(bare.replace(/^[^,:;(]*[,:;(]?\s*/, "").replace(/\)$/, ""), 80); }
        else if(/^(petite?|moyenne?|encombrante?)$/.test(n)) x.size = /^p/.test(n) ? 0 : /^m/.test(n) ? 1 : 2;
        else if(wear && looks.length && !x.style) { x.looks = looks.slice(0, 3); x.style = short(bare, 50); }
        else if(wear && zones.length && !x.zones) x.zones = zones;
        else if(wear && !x.style && bare.length < 30 && !none(bare)) x.style = short(bare, 50);
        else if(!none(bare)) notes.push(bare);
      });
      delete x.placed;
      if(notes.length) x.note = short(notes.join(", ").replace(/[()]/g, ""), 90);
      if(wear) { x.wear = true; if(x.layer === undefined && /^(chemis|t-shirt|pull|jean|jupe|robe|pantalon)/.test(norm(x.label))) x.layer = 2; if(x.layer === undefined) x.layer = x.zones && x.zones.length > 1 ? 2 : 0; x.zones = wholeZones(x); x.feel = x.feel || 0; x.says = x.says || ""; x.looks = x.looks || []; x.style = x.style || ""; x.stops = x.stops || []; x.min = x.min || (x.layer ? 2 : 1); if(x.kg === null) x.kg = x.layer === 3 ? 1.5 : x.layer ? 0.4 : 0.1; }
      else if(x.at === "worn") x.at = "pocket";
      if(x.kg === null) x.kg = [0.2, 1, 5][x.size];
      if(r.k === "objet" && /\bsac|besace|musette|cartable|hotte|panier\b/.test(norm(x.label)) || /\b(contient|on y met|sert a porter)\b/.test(norm(x.note || ""))) x.holds = true;
      if(x.vague) x.spot = (x.wear && out.spots.find(function(y) { return /armoire|commode|penderie|placard|garde-robe|dressing|coffre|malle|portant/.test(norm(y)); })) || out.spots[x.wear ? 0 : out.items.length % out.spots.length]; delete x.vague;
      x.row = r.k; splitWear(x).forEach(function(y) { out.items.push(y); });
    }
  });
  applyCards(out.items, out.cards);
  // Le même vêtement, redit parmi les objets, n'est pas un deuxième vêtement.
  out.items = out.items.filter(function(x) { return x.wear || !out.items.some(function(y, j) { return norm(y.label) === norm(x.label) && (y.wear || j < out.items.indexOf(x)); }); }).slice(0, 60); out.marks = out.marks.slice(0, 4); out.cares = out.cares.slice(0, 5);
  return out;
}
function kitText(g) {
  var w = g.look, line = function(k, c) { return k + " : " + c.filter(function(x) { return x !== "" && x !== null && x !== undefined; }).join(" | "); }, spot = function(x) { return x.at === "home" ? x.spot : x.at === "worn" ? "porté" : x.at === "pocket" && x.holds ? "à l'épaule" : x.at === "away" ? "laissé : " + x.spot : PLACES[x.at]; };
  return [line("SILHOUETTE", (w.body.cm && w.body.kg ? [cmText(w.body.cm), kgNow(g) + " kg"] : [w.body.size]).concat(["force : " + w.body.force, w.body.sign, "présence : " + w.body.presence])), line("MEUBLES", [w.spots.join(", ")])]
    .concat(w.marks.map(function(m) { return line("MARQUE", [m.what, (m.part || m.zones).join(", "), m.feel < 0 ? "honte" : m.feel ? "fierté" : "neutre"]); }), w.cares.map(function(c) { return line("SOIN", [c.name, c.done, c.undone, c.hours + " heures", c.min + " minutes", c.off ? "à enlever avant de dormir" : ""]); }),
      g.kit.map(function(x) { return line(x.wear ? "VÊTEMENT" : "OBJET", x.wear ? [x.label, "couvre : " + (x.zones.join(", ") || "rien"), x.cut ? "coupe : " + x.cut : "", ["accessoire", "dessous", "dessus", "manteau"][x.layer], FEELS[x.feel + 2] + (x.says ? ", " + x.says : ""), x.style ? "allure : " + x.style : "", spot(x), x.kg + " kg", x.min + " min", x.stops.length ? "empêche : " + x.stops.join(", ") : "", x.slip ? "glisse : " + x.slip.on + ", " + x.slip.what : ""].concat(worthCells(x)) : [x.label, spot(x), ["petit", "moyen", "encombrant"][x.size], x.kg + " kg", x.holds ? "sert à porter des choses" : ""]); })).join("\n");
}
// Les noms sont la clé : jamais deux choses au même nom.
// ── Taille et poids : deux nombres ; le mot qui décrit la silhouette en découle, il ne peut pas les contredire.
function cmIn(text) {
  var m = norm(text).match(/\b([12]) ?m(?:etres?)? ?(\d{1,2})\b(?! ?(?:kg|kilo))|\b([12])[.,](\d{1,2}) ?m(?:etres?)?\b|\b(\d{2,3}) ?(?:cm|centimetres?)\b/); if(!m) return null;
  var n = m[5] ? Number(m[5]) : Number(m[1] || m[3]) * 100 + Number((m[2] || m[4]).length < 2 ? (m[2] || m[4]) + "0" : m[2] || m[4]); return n >= 40 && n <= 260 ? n : null;
}
function kiloIn(text) { var m = norm(text).match(/\b(\d{1,3})(?:[.,]\d+)? ?(?:kg|kilos?|kilogrammes?)\b/); return m && Number(m[1]) > 1 ? Number(m[1]) : null; }
function cmText(cm) { return Math.floor(cm / 100) + " m " + ("0" + cm % 100).slice(-2); }
function ageIn(about) { var m = norm(about || "").match(/\b(\d{1,3}) ans\b/); return m ? Number(m[1]) : null; }
var KIDCM = [50, 75, 87, 96, 103, 110, 116, 122, 128, 133, 138, 144, 150, 157, 164, 169, 172, 174];
// Des nombres crédibles ensemble et pour l'âge ; ce qui manque est tiré. free : dit par le joueur, on ne corrige que l'impossible.
function saneBody(cm, kg, age, free) {
  var kid = age !== null && age < 18, mid = kid ? KIDCM[age] : 0, by = function(b) { return b * cm * cm / 10000; }, clip = function(x, a, b) { return Math.round(Math.max(a, Math.min(b, x))); };
  if(!cm) cm = kid ? mid : 158 + die(11) + die(11); if(!free) cm = kid ? clip(cm, mid * 0.86, mid * 1.14) : clip(cm, 140, 212);
  if(!kg) kg = by(kid ? 15.5 + Math.max(0, age - 8) * 0.55 : 18 + die(6) + die(5) * 0.8); return {cm: cm, kg: clip(kg, by(kid ? 12.5 : free ? 13 : 15), by(kid ? 28 : free ? 65 : 45))};
}
function buildWord(cm, kg, force) { var b = kg * 10000 / cm / cm; return b < 17 ? "maigre" : b < 20.5 ? "mince" : b < 25 ? "corpulence moyenne" : force === "grande" && b < 32 ? "carrure solide" : b < 29 ? "un peu fort de corps" : b < 35 ? "forte corpulence" : "très forte corpulence"; }
// Ce que le joueur dit de son propre corps dans sa phrase, et pas de quelqu'un d'autre ni d'une valise.
function bodySaid(phrase) {
  var out = {cm: null, kg: null};
  (phrase || "").split(/[!?;]|\.(?!\d)/).forEach(function(s) {
    var n = norm(s).replace(/’/g, "'"), cut = n.search(/\b(?:mon|ma|mes|son|sa|ses|notre|un|une|le|la) (?!taille|poids|homme|femme|fille|garcon)[a-z'-]+(?: [a-z'-]+)? (?:qui )?(?:fait|mesure|pese)\b/), mine = cut < 0 ? n : n.slice(0, cut), cm = cmIn(mine), kg = kiloIn(mine);
    if(cm && !/\b(?:de haut|table|mur|falaise|plafond)\b/.test(mine) && /\b(?:je|j'|mesure|moi|homme|femme|fille|garcon|ma taille)/.test(mine)) out.cm = out.cm || cm;
    if(kg && (/\b(?:pese|mon poids|(?:homme|femme|fille|garcon)[a-z ]* de \d+ ?k)/.test(mine) || cm || /\bje fais \d+ ?k/.test(mine)) && !/\b(?:porte|souleve|transporte|sac|valise|colis|perdre|perdu)\b[^,]*\d+ ?k/.test(mine)) out.kg = out.kg || kg;
  });
  return out;
}
// À la création : les nombres du joueur d'abord, sinon ceux de l'IA, rendus cohérents.
function fixBody(raw, life) {
  var lines = raw.split("\n"), i = lines.findIndex(function(l) { return /^SILHOUETTE\s*:/.test(l); }), b = readKit(i < 0 ? "" : lines[i]).body, said = bodySaid(life.phrase), x = saneBody(said.cm || b.cm, said.kg || (said.cm && b.cm && b.kg ? b.kg * Math.pow(said.cm / b.cm, 2) : b.kg), ageIn(life.about), !!(said.cm || said.kg));
  var line = "SILHOUETTE : " + [cmText(x.cm), x.kg + " kg", "force : " + b.force, b.sign, "présence : " + b.presence].filter(Boolean).join(" | "); if(i < 0) lines.push(line); else lines[i] = line; return lines.join("\n");
}
// Le poids suit le corps qui change : un cran de corpulence en vaut 5 %.
function bodyDrift(g) { return g.form && adult(g) ? 1 + 0.05 * (g.form.level.corps + (g.form.sum.corps || 0) / 6) : 1; }
function kgNow(g) { return g.look.body.kg ? Math.round(g.look.body.kg * bodyDrift(g)) : null; }
function bodySize(g) { var b = g.look.body, age = ageIn(L(g).about); return b.cm && b.kg ? cmText(b.cm) + (age !== null && age < 18 ? "" : ", " + fill(L(g), buildWord(b.cm, kgNow(g), b.force).replace("fort de", L(g).she ? "forte de" : "fort de"))) : b.size; }
// Une taille sans poids, dans une partie plus ancienne : le poids se déduit du mot qui l'accompagnait.
function guessKg(b) { if(!b.cm) b.cm = cmIn(b.size || ""); if(b.cm && !b.kg) { var n = norm(b.size || ""), k = /maigr/.test(n) ? 17 : /minc|fin|elanc|svelt|menu|sec\b/.test(n) ? 19.5 : /rond|fort|massi|corpulen|trapu|lourd/.test(n) ? 28 : 22.5; b.kg = Math.round(k * b.cm * b.cm / 10000); } }
function setKit(g, made) {
  var had = g.look && g.look.body; guessKg(made.body); if(had && had.kg && made.body.kg) made.body.kg = made.body.kg === kgNow(g) ? had.kg : made.body.kg / bodyDrift(g);
  var used = {}, old = g.kit || [], items = [];
  if(!old.length) made.items = made.items.filter(function(x, i, all) { return !x.wear || all.findIndex(function(y) { return y.wear && norm(y.label) === norm(x.label); }) === i; }); // à la création, l'IA redit parfois le même vêtement
  // « un sweat à capuche oversize », dans les affaires, est le sweat gris de la garde-robe.
  if(!old.length) made.items = made.items.filter(function(x, i, all) { var w = placeWords(x.label).filter(function(y) { return y.length > 3; }); return x.wear || x.holds || w.length < 2 || !all.some(function(y) { return y.wear && w.every(function(z) { return placeWords(y.label).indexOf(z) >= 0; }); }); });
  made.items.forEach(function(x) { var n = x.label, i = 2; while(used[norm(n)]) n = x.label + " " + i++; used[norm(n)] = true; x.label = n; items.push(x); });
  // Une chose déjà possédée garde son nom ; ce que la fiche a oublié reste là.
  g.things.forEach(function(t) {
    var plain = norm(t.replace(/ \([^()]*\)$/, "")), x = items.find(function(y) { return !y.own && (norm(y.label) === norm(t) || norm(y.label) === plain) || !y.own && !old.length && y.row !== "vetement" && alike(y.label, plain); }) || items.find(function(y) { if(y.own || old.length) return false; var a = placeWords(y.label), b = placeWords(plain), few = a.length < b.length ? a : b, all = few === a ? b : a; return few.length > 1 && a[0] === b[0] && few.every(function(w) { return all.indexOf(w) >= 0; }); }) || items.find(function(y) { return !y.own && !old.length && norm(y.label).length > 5 && (plain.indexOf(norm(y.label)) >= 0 || norm(y.label).indexOf(plain) >= 0); });
    if(x) { x.own = true; x.label = t; } else if(!old.length) items.push(made.home ? {label: t, own: true, at: "home", spot: made.spots[0], kg: 0.5, size: 1} : {label: t, own: true, at: "pocket", spot: "", kg: 0.2, size: 0});
  });
  items.forEach(function(x) { var was = old.find(function(y) { return y.label === x.label; }); delete x.own; delete x.row; x.since = was && was.at === "worn" && x.at === "worn" ? was.since : g.t; x.days = was && !(dirty(was) && !x.soil) ? was.days || 0 : 0; if(was) ["worn", "dry", "up", "ajar", "used"].forEach(function(k) { if(was[k] !== undefined) x[k] = was[k]; }); });
  var cares = made.cares.map(function(c) { var was = g.look && g.look.cares.find(function(y) { return y.name === c.name; }); c.t = was ? was.t : g.t; return c; });
  g.kit = items; g.things = items.map(function(x) { return x.label; });
  var kinds = g.look && g.look.kinds; g.look = {body: made.body, marks: made.marks, cares: cares, spots: made.spots}; if(kinds) { g.look.kinds = {}; Object.keys(kinds).forEach(function(k) { if(made.spots.indexOf(kinds[k]) >= 0) g.look.kinds[k] = kinds[k]; }); } g.tastes = Object.assign({}, g.tastes, made.tastes); g.outfits = g.outfits || []; g.please = g.please || []; g.clues = g.clues || {};
  // Au départ, si la fiche n'habille pas le héros, il met ce qu'il a de plus simple.
  if(!old.length && undressed(g)) g.kit.filter(function(x) { return x.wear && x.layer >= 2 && x.at === "home"; }).sort(function(a, b) { return b.feel - a.feel; }).forEach(function(x) { if(x.zones.some(function(z) { return /^(torse|bassin|jambes|pieds)$/.test(z) && !covered(g, z, 1); })) { x.at = "worn"; x.spot = ""; } });
  if(g.atHome === undefined) g.atHome = made.home;
  if(!old.length && g.atHome) shed(g); // on ne garde pas son manteau chez soi
  if(!g.atHome) g.kit.forEach(function(x) { if(x.at === "home" && FLOOR.test(norm(x.spot))) { x.at = "away"; x.spot = spotName(g); } });
  feelKit(g, function() {});
}
// La liste des choses change aussi ailleurs (reçu, parti, abîmé) : le sac suit.
function syncKit(g) { if(!g.kit) return; g.kit = g.things.map(function(t) { return g.kit.find(function(x) { return x.label === t; }) || {label: t, at: "pocket", spot: "", kg: 0.2, size: 0, since: g.t, days: 0}; }); }
function adult(g) { var m = (L(g).about || "").match(/(\d{1,3}) ans/); return !!m && Number(m[1]) >= 18; }
function wornNow(g) { return (g.kit || []).filter(function(x) { return x.at === "worn"; }); }
function bagOf(g) { return (g.kit || []).find(function(x) { return x.holds; }); }
function withMe(g, x) { var bag = bagOf(g); return x.at === "worn" || x.at === "hand" || x.at === "pocket" || x.at === "bag" && (!bag || bag !== x && withMe(g, bag)); }
function reach(g, x) { return withMe(g, x) || (x.at === "home" || x.at === "bag") && g.atHome || x.at === "away" && (norm(x.spot) === norm(g.place) || norm(x.spot) === norm(spotName(g))); }
function covered(g, zone, above) { return wornNow(g).some(function(x) { return x.layer > above && x.zones.indexOf(zone) >= 0; }); }
// Pas habillé : le bassin n'est pas couvert, alors qu'il a de quoi. Dans un monde où l'on vit ainsi, rien ne le relève.
function undressed(g) { return !!g.kit && !covered(g, "bassin", 1) && g.kit.some(function(x) { return x.wear && x.layer >= 2 && x.zones.indexOf("bassin") >= 0; }); }
function fresh(g, c) { return c.t !== null && g.t - c.t < c.hours * H; }
function dirty(x) { return x.wear && (!!x.soil || x.layer === 1 && x.days >= 2 || x.layer === 2 && x.days >= 4); }
// Le corps qui change, lentement, par ce qu'on vit. Trois choses : la force, le souffle, la corpulence. Des mots, et un poids qui suit ; rien pour un héros mineur ou d'âge inconnu.
// usual : ce dont le corps a l'habitude. Au-delà, il a mal puis se renforce ; en deçà, il s'affaiblit. À sum = 6, un cran.
var FORM = {
  force: {up: ["Je me sens plus fort~e : ce qui pesait pèse moins", 7, "les bras et le dos plus solides"], down: ["Mes bras se fatiguent plus vite qu'avant", -3, "les bras et le dos moins solides"]},
  souffle: {up: ["Mon souffle tient plus longtemps qu'avant", 7, "le souffle plus long"], down: ["Je m'essouffle pour peu", -3, "le souffle plus court"]},
  corps: {up: ["Mes vêtements me serrent plus qu'avant", -3, "le corps un peu plus rond"], down: ["Mes vêtements flottent sur moi, et je me sens faible", -3, "le corps amaigri"]}
}, HEAVY = /^(porter lourd|se battre|grimper)$/, RUN = /^(courir|nager|se battre|grimper|danser)$/;
function newForm(g) { var f = g.look ? g.look.body.force : "ordinaire", u = f === "grande" ? 3 : f === "faible" ? 0.5 : 1.5; return {at: g.t, days: 0, now: [0, 0], ate: 0, usual: [u, u], sum: {force: 0, souffle: 0, corps: 0}, level: {force: 0, souffle: 0, corps: 0}, news: ""}; }
function formNotes(g) { return !g.form || !adult(g) ? [] : Object.keys(FORM).filter(function(k) { return g.form.level[k]; }).map(function(k) { return (Math.abs(g.form.level[k]) > 1 ? "nettement, " : "") + FORM[k][g.form.level[k] > 0 ? "up" : "down"][2] + " qu'avant"; }).map(function(x) { return x.replace(/amaigri qu'avant/, "amaigri"); }); }
function formShift(g, k, way, say) {
  var f = g.form, x = FORM[k][way > 0 ? "up" : "down"], was = f.level[k]; f.sum[k] = 0; f.level[k] = Math.max(-2, Math.min(2, was + way)); if(f.level[k] === was) return;
  addLine(g, {key: "form:" + k, what: x[0], w: x[1], life: "fade"}); f.news = x[2]; say("le corps change : " + x[0].replace(/~e/g, ""));
}
function liveBody(g, p, ate, say) {
  if(!adult(g) || p.wait) return;
  var f = g.form = g.form || newForm(g), h = Math.min(5, (p.to - p.start) / H), way = p.trip && !p.trip.cut && onFoot(p.trip.way || "") ? p.trip.min / 60 : 0;
  if(p.news) f.news = "";
  if(!p.sleep) { if(HEAVY.test(p.gesture)) f.now[0] += h; f.now[1] += RUN.test(p.gesture) ? 2 * h : p.gesture === "marcher longtemps" && !p.trip ? h : 0; }
  f.now[1] += way; if(ate) f.ate++;
  if(!p.sleep || p.to - p.from < 3 * H || g.t - f.at < 14 * H) return;
  f.days++;
  ["force", "souffle"].forEach(function(k, i) {
    var x = Math.min(5, f.now[i]), u = f.usual[i], over = x - u;
    if(f.days > 1 && x >= 1.5 && over >= Math.max(1.5, u * 0.6)) { addLine(g, {key: "sore", what: i ? "Mes jambes sont lourdes des efforts d'hier" : "J'ai mal aux bras et au dos des efforts d'hier", w: -3, life: "fade"}); say("courbatures"); }
    var d = Math.max(-1, Math.min(1, over / Math.max(1.5, u))); f.sum[k] += d > 0 ? d : d / 2; f.usual[i] = u + over * 0.12;
  });
  f.sum.corps += f.ate === 0 ? -1 : f.ate === 1 ? -0.1 : f.ate >= 5 ? 0.5 : f.ate >= 3 && f.now[0] + f.now[1] < 0.3 ? 0.2 : 0;
  Object.keys(FORM).forEach(function(k) { if(Math.abs(f.sum[k]) >= 6) formShift(g, k, f.sum[k] > 0 ? 1 : -1, say); });
  f.at = g.t; f.now = [0, 0]; f.ate = 0;
}
// Les savoir-faire : ils naissent de ce qu'on fait, progressent par la pratique, surtout quand c'est difficile, et rouillent. L'app ne sait pas de quoi il s'agit : l'IA ou le joueur les nomme.
var SKILLWORDS = ["débutant~e", "je me débrouille", "à l'aise", "la main sûre", "un vrai talent"], SKILLSTEPS = [0, 4, 12, 30, 60], MAXS = 10;
function skillLevel(x) { var i = 0; while(i < 4 && x.xp >= SKILLSTEPS[i + 1]) i++; return i; }
function newSkill(g, name, xp, id) { if(!id) { g.ids = (g.ids || 0) + 1; id = "k" + g.ids; } return {id: id, name: short(name, 40), xp: xp || 0, last: g.t, day: 0, today: 0, born: xp > 0}; }
function skillOf(g, name) { return !name ? null : (g.skills || []).find(function(x) { return norm(x.name) === norm(name); }) || (g.skills || []).find(function(x) { return sameHabit(x.name, name); }) || null; }
function skillText(g, x) { return x.name + " (" + fill(L(g), SKILLWORDS[skillLevel(x)]) + ")"; }
function skillNote(g) { var all = (g.skills || []).filter(function(x) { return x.born; }); return all.length ? "\nSAVOIR-FAIRE DU HÉROS : " + all.map(skillText.bind(null, g)).join(" ; ") + "." : ""; }
function trainSkill(g, x, xp, say) {
  var was = skillLevel(x); x.xp = Math.max(0, Math.min(80, x.xp + xp)); var now = skillLevel(x);
  if(!x.born && x.xp >= 2) { x.born = true; addLine(g, {key: "skill:" + x.id, what: "J'apprends quelque chose : " + x.name, w: 3, life: "fade"}); say("savoir-faire né : " + x.name); }
  else if(now > was) { addLine(g, {key: "skill:" + x.id, what: "Je progresse, " + SKILLWORDS[now] + " : " + x.name, w: 7, life: "fade"}); say("progrès : " + skillText(g, x)); }
  else if(now < was) { addLine(g, {key: "skill:" + x.id, what: "J'ai perdu la main : " + x.name, w: -3, life: "fade"}); say("rouillé : " + skillText(g, x)); }
}
function applySkills(g, p, say) {
  if(p.look) g.looked = [p.look, g.n]; if(p.ache) g.ached = g.n;
  if(p.craft) g.craftAt = g.n;
  g.skills = g.skills || [];
  if(p.skill && !p.wait && !p.sleep && !p.later && p.result !== "impossible" && !(p.trip && p.trip.cut)) {
    var x = skillOf(g, p.skill), day = Math.floor(g.t / DAY);
    if(!x) { if(g.skills.length >= MAXS) { var weak = g.skills.filter(function(y) { return !y.born; }).sort(function(a, b) { return a.xp - b.xp || a.last - b.last; })[0]; if(weak) g.skills = g.skills.filter(function(y) { return y !== weak; }); } if(g.skills.length < MAXS) g.skills.push(x = newSkill(g, p.skill, 0)); }
    if(x) { if(x.day !== day) { x.day = day; x.today = 0; }
      var h = Math.max(0.1, Math.min(8, (p.to - p.start) / H)), gain = Math.min(2 - x.today, Math.min(1.2, 0.4 * Math.sqrt(h)) * (p.roll ? 1.3 : 1)); // on apprend mieux quand rien n'est acquis, même en ratant
      x.last = g.t; delete x.rust; if(gain > 0) { x.today += gain; trainSkill(g, x, gain, say); } }
  }
  g.skills.forEach(function(y) { var from = Math.max(y.last + 10 * DAY, y.rust || 0); while(g.t - from >= DAY) { from += DAY; y.rust = from; if(y.xp > 0) trainSkill(g, y, -Math.min(y.xp, 0.2 + y.xp * 0.02), say); } });
}
function weight(g) { return g.kit.filter(function(x) { return withMe(g, x); }).reduce(function(s, x) { return s + x.kg; }, 0); }
function room(g) { return Math.round((LOADS[g.look.body.force] || 14) * (1 + 0.2 * (g.form && adult(g) ? g.form.level.force : 0))); }
function held(g) { return g.kit.filter(function(x) { return x.at === "hand"; }).reduce(function(s, x) { return s + (x.size === 2 ? 2 : 1); }, 0); }
// L'allure : les mots qui dominent dans ce qu'on voit vraiment.
function allure(g) {
  var n = {}, add = function(w, k) { n[w] = (n[w] || 0) + k; };
  wornNow(g).filter(function(x) { return seenItem(g, x); }).forEach(function(x) { x.looks.forEach(function(w) { add(w, x.layer > 1 ? 2 : 1); }); if(dirty(x) || shapeOf(x) >= 3) add("négligé", 2); });
  g.look.cares.forEach(function(c) { add(fresh(g, c) ? "soigné" : "négligé", fresh(g, c) ? 0.5 : 1); });
  if(n["soigné"] && n["négligé"]) { var less = n["soigné"] < n["négligé"] ? "soigné" : "négligé"; delete n[less]; }
  return Object.keys(n).sort(function(a, b) { return n[b] - n[a]; }).slice(0, 3);
}
// 1 : il a de quoi plaire à cette personne ; -1 : de quoi lui déplaire.
function charm(g, name) { var t = (g.tastes || {})[name], now = g.kit ? allure(g) : []; if(!t || !g.kit) return 0; return t.no.some(function(w) { return now.indexOf(w) >= 0; }) ? -1 : t.likes.some(function(w) { return now.indexOf(w) >= 0; }) ? 1 : 0; }
function itemNote(g, x) { return x.label + (dirty(x) ? ", à laver" : "") + lookNote(x); }
function lookText(g) {
  var w = g.look, on = wornNow(g), see = on.filter(function(x) { return seenItem(g, x) && (x.layer !== 1 || adult(g)); }), marks = w.marks.filter(function(m) { return seenMark(g, m); }), away = w.marks.filter(function(m) { return viewMark(g, m).state === "hidden"; }), hid = on.filter(function(x) { return viewItem(g, x).state === "hidden"; });
  return {seen: [bodySize(g), w.body.sign, w.body.presence === "ordinaire" ? "" : "présence " + w.body.presence, undressed(g) && adult(g) ? fill(L(g), "pas habillé~e") : ""].concat(formNotes(g).filter(function(x) { return !/souffle/.test(x); }), see.map(function(x) { var v = viewItem(g, x); return itemNote(g, x) + (x.layer === 1 && v.state === "part" ? " (" + viewText(v) + ")" : "") + (x.ajar ? " (ouvert)" : "") + (x.up ? " (manches remontées)" : ""); }), w.cares.map(function(c) { return c.name + " : " + (fresh(g, c) ? c.done : c.undone); }), marks.map(function(m) { return m.what; })).filter(Boolean), guessed: guessed(g), hidden: hid.map(function(x) { return x.label; }).concat(away.map(function(m) { return m.what; })), marks: marks, words: allure(g)};
}
function kitPrompt(g) {
  var by = function(at) { return g.kit.filter(function(x) { return x.at === at; }).map(function(x) { return x.label; }); }, look = lookText(g), bag = bagOf(g), inBag = by("bag"), far = g.kit.filter(function(x) { return !withMe(g, x); }), near = far.filter(function(x) { return reach(g, x); }), rest = far.filter(function(x) { return !reach(g, x); }), list = function(k, x) { return x.length ? "\n" + k + " : " + x.join(" ; ") + "." : ""; };
  return list("CE QU'ON VOIT DU HÉROS", look.seen) + (look.words.length ? " Allure : " + look.words.join(", ") + "." : "") + list("ON LE DEVINE seulement, à dire au plus une fois, avec pudeur", look.guessed) + list("CACHÉ SOUS SES VÊTEMENTS, personne ne le voit", look.hidden) + fill(L(g), "\nPOSITION DU HÉROS : " + poseNote(g) + ".") + list("EN MAIN", by("hand")) + list("DANS SES POCHES", g.kit.filter(function(x) { return x.at === "pocket" && !x.holds; }).map(function(x) { return x.label; })) + list("À L'ÉPAULE", g.kit.filter(function(x) { return x.at === "pocket" && x.holds; }).map(function(x) { return x.label; }))
    + (bag && withMe(g, bag) || !bag ? list("DANS SON SAC", inBag) : "") + list("À PORTÉE, PAS SUR SOI", near.map(function(x) { return x.label + (x.spot ? ", " + x.spot : ""); })) + list("RESTÉ AILLEURS, inutilisable ici", rest.filter(function(x) { return !x.wear || rest.length <= 8; }).map(function(x) { return x.label; }).concat(rest.length > 8 ? rest.filter(function(x) { return x.wear; }).length + " vêtements" : []));
}

// La préparation : le joueur choisit dans le panneau, l'app compte les minutes et connaît le résultat.
function prepSteps(g, prep) {
  var out = [], off = [], on = [], put = [];
  Object.keys(prep.moves || {}).forEach(function(k) {
    var x = g.kit.find(function(y) { return y.label === k; }), to = prep.moves[k];
    if(!x || !reach(g, x) || to.at === x.at && (to.spot || "") === (x.spot || "")) return;
    var step = {label: k, at: to.at, spot: to.spot || "", min: (to.at === "worn" || x.at === "worn" ? x.min || 1 : 0.5) + (x.at === "home" && to.at !== "home" && jumble(g, x.spot) ? 1 : 0), layer: x.layer || 0};
    if(x.at === "worn") off.push(step); else if(to.at === "worn") on.push(step); else put.push(step);
  });
  off.sort(function(a, b) { return b.layer - a.layer; }); on.sort(function(a, b) { return (a.layer || 9) - (b.layer || 9); });
  (prep.cares || []).forEach(function(n) { var c = g.look.cares.find(function(y) { return y.name === n; }); if(c) out.push({care: n, min: fresh(g, c) && c.off ? Math.ceil(c.min / 3) : c.min, off: fresh(g, c) && c.off}); });
  return off.concat(on, out, put);
}
function prepMinutes(steps) { return Math.ceil(steps.reduce(function(s, x) { return s + x.min; }, 0)); }
function prepSentence(steps, g) {
  var of = function(f) { return steps.filter(f).map(function(x) { return (x.label || x.care).replace(/ \([^()]*\)$/, "").replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(c) { return c.toLowerCase(); }); }); }, was = function(s) { return (g.kit.find(function(y) { return y.label === s.label; }) || {}).at; }, out = [], add = function(verb, list) { if(list.length) out.push(verb + " " + list.join(", ")); };
  add("j'enlève :", of(function(s) { return s.label && was(s) === "worn"; })); add("j'enfile :", of(function(s) { return s.at === "worn"; })); add("je m'occupe de :", of(function(s) { return s.care && !s.off; })); add("j'enlève :", of(function(s) { return s.care && s.off; }));
  add("je mets dans mon sac :", of(function(s) { return s.at === "bag"; })); add("je prends en main :", of(function(s) { return s.at === "hand"; })); add("je mets en poche :", of(function(s) { return s.at === "pocket"; })); var put = of(function(s) { return s.at === "home" && was(s) !== "worn" && !FLOOR.test(norm(s.spot)); }); if(put.length > 5) out.push("je range mes affaires, chaque chose à sa place"); else add("je range :", put); add("je laisse par terre :", of(function(s) { return s.at === "home" && was(s) !== "worn" && FLOOR.test(norm(s.spot)); }));
  var s = out.join(" ; "); return s ? s.charAt(0).toUpperCase() + s.slice(1) + "." : "";
}
function moveThing(g, label, at, spot) {
  var x = g.kit.find(function(y) { return y.label === label; });
  if(!x || at === "worn" && !x.wear || at === "bag" && x.holds) return false;
  if(at === "away" && g.atHome && g.map && (placeNamed(g, spot) || {}).home) { at = "home"; spot = homeFor(g, x); }
  if(at === "home" && !g.atHome) { at = "away"; spot = spotName(g); }
  if(x.at === at && (x.spot || "") === (spot || "")) return false;
  var was = x.at; x.at = at; x.spot = at === "home" || at === "away" ? spot || homeFor(g, x) : "";
  if(at === "worn") x.since = g.t; else { delete x.up; delete x.ajar; }
  // Enlever ce qui serrait ou pesait soulage, d'autant plus qu'on l'a gardé longtemps.
  if(was === "worn" && x.feel < 0 && g.t - x.since >= H) addLine(g, {key: "wear:relief", what: "Enfin enlevé : " + bareName(x), w: x.feel < -1 && g.t - x.since >= 3 * H ? 7 : 3, life: "fade"});
  return true;
}
function bareName(x) { return x.label.replace(/ \([^()]*\)$/, "").replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(c) { return c.toLowerCase(); }); }
// Ce que le corps sent de ce qu'il porte. Une seule gêne et un seul confort à la fois : les plus forts.
function feelKit(g, say) {
  // Assis, les pieds se reposent et ce qui serre la taille mord.
  var on = wornNow(g), pain = function(x) { var h = (g.t - x.since) / H, f = dirty(x) ? Math.min(-1, x.feel) : x.feel, pose = poseOf(g); if(pose !== "debout" && x.zones.indexOf("pieds") >= 0 && f < 0) f++; if(pose === "assis" && x.stops.indexOf("s'asseoir") >= 0) { f = Math.min(-1, f); h++; } return f <= -2 ? h >= 3 ? 7 : 3 : f === -1 && h >= 1 ? 3 : 0; }, worst = on.filter(pain).sort(function(a, b) { return pain(b) - pain(a) || a.since - b.since; })[0], best = on.filter(function(x) { return x.feel === 2; })[0];
  var hold = function(key, what, w) { var l = getLine(g, key); if(!what) return dropLine(g, key); what = fill(L(g), what); if(l && l.what === what && l.w === w) return; addLine(g, {key: key, what: what, w: w, life: "hold", fixed: true}); say(what); };
  hold("wear:bad", worst && (dirty(worst) && worst.feel >= 0 ? "À laver : " : "") + (worst ? bareName(worst) + (worst.says && worst.feel < 0 ? " : " + worst.says : dirty(worst) ? "" : " : ça gêne") : ""), worst ? -pain(worst) : 0);
  hold("wear:good", best && bareName(best) + " : " + (best.says || "je suis bien dedans"), 3);
  var kg = burden(g), max = room(g); hold("load", kg > max && "Je suis trop chargé~e", kg > 1.6 * max ? -7 : -3);
  var mess = g.kit.filter(function(x) { return x.at === "home" && FLOOR.test(norm(x.spot)); }).length, was = getLine(g, "mess");
  hold("mess", g.atHome && mess >= 4 && "Tout traîne chez moi", mess >= 8 ? -7 : -3);
  if(was && g.atHome && mess < 4) addLine(g, {key: "tidy", what: "C'est rangé chez moi", w: 3, life: "fade"});
}
// Après le récit : la préparation choisie est sûre, le reste est relevé dans la scène.
function herWord(w) { return w === "doux" ? "douce" : /if$/.test(w) ? w.replace(/f$/, "ve") : /e$/.test(w) ? w : w + "e"; }
function applyKit(g, p, moves, say, scene) {
  if(!g.kit) return;
  syncKit(g);
  var others = !!present(g, scene || "").length || /[«"“]|^\s*[—–]/m.test(scene || "");
  if(p.home !== undefined && !p.wait) g.atHome = p.home;
  if(!p.wait) adjust(g, p.whole || p.said, say);
  if(p.prep) {
    var time = (p.to - p.start) / M, spent = 0, late = [], home = g.atHome; g.atHome = p.wasHome;
    p.prep.forEach(function(s) { spent += s.min; if(spent > time + 1) return late.push(s.label || s.care); if(s.care) { var c = g.look.cares.find(function(y) { return y.name === s.care; }); if(c) { c.t = s.off ? null : p.start + spent * M; if(s.off) dropLine(g, "care:" + c.name); } } else moveThing(g, s.label, s.at, s.spot); });
    g.atHome = home; say("préparé : " + (p.prep.length - late.length) + " sur " + p.prep.length + (late.length ? ", pas eu le temps : " + late.join(", ") : ""));
  }
  // Un meuble ou un comptoir n'est pas un endroit de la carte : la chose reste là où l'on était en la posant.
  (moves || []).forEach(function(m) {
    if(m.at !== "away" || !g.map) return; var site = placeNamed(g, m.spot), told = norm(scene || ""), word = (norm(m.label).match(/[a-z]{4,}/) || [""])[0], early = p.trip && !p.trip.cut && placeNamed(g, p.trip.from) && told.indexOf(word) < told.length * 0.4;
    m.spot = site ? site.name : early ? p.trip.from : spotName(g); if(g.atHome && m.spot === g.map.here) { m.at = "home"; m.spot = ""; }
  });
  // Le conteur seul a ôté le haut ou le bas, sans rien mettre à la place : par habitude, le héros l'a gardé.
  var own = p.whole || p.said || "", strip = /\b(deshabill\w*|devet\w*|nue?s?|torse|douche\w*|bain|baign\w*|couche\w*|lit|dor[st]|dormir|pyjama|lave\w*|lessive)\b/.test(norm(own));
  if(!strip && !p.sleep) moves = (moves || []).filter(function(m) {
    var x = m.at !== "worn" && !m.clean && g.kit.find(function(y) { return y.label === m.label; }); if(!x || x.at !== "worn" || x.layer !== 2 || takesOff(x.label, own, x)) return true;
    return ["torse", "bassin"].every(function(z) { return x.zones.indexOf(z) < 0 || g.kit.some(function(y) { if(y === x || !y.wear || y.layer !== 2 || y.zones.indexOf(z) < 0) return false; var to = moves.filter(function(q) { return q.label === y.label && !q.clean; }).pop(); return to ? to.at === "worn" : y.at === "worn"; }); });
  });
  (moves || []).forEach(function(m) { if(p.prep && p.prep.some(function(s) { return s.label === m.label; })) return; if(m.clean) { var x = g.kit.find(function(y) { return y.label === m.label; }); if(x) { washed(g, x, false); say("lavé : " + x.label); } } else if(moveThing(g, m.label, m.at, m.spot)) {
    // Un sac posé au pied de la chaise repart avec le héros, sauf si le joueur veut le laisser là.
    var on = g.kit.find(function(y) { return y.label === m.label; }); if(m.at === "away" && !(mentioned([on], norm(own)).length && /\b(laiss|cach|planqu|depos|confi|donn|abandonn|oubli|jet|gliss)\w*/.test(norm(own)))) on.down = true; else delete on.down;
    var whole = on.zones && on.zones.indexOf("torse") >= 0 && on.zones.indexOf("jambes") >= 0; // un habit d'une pièce remplace aussi le haut
    if(m.at === "worn" && on.layer === 1) wornNow(g).forEach(function(y) { if(y !== on && sameRank(y, on) && y.zones[0] === on.zones[0]) moveThing(g, y.label, "home"); });
    if(m.at === "worn" && on.layer >= 2) wornNow(g).forEach(function(y) { if(y !== on && sameRank(y, on) && y.zones.some(function(z) { return (whole ? /^(torse|bassin|jambes|pieds)$/ : /^(bassin|jambes|pieds)$/).test(z) && on.zones.indexOf(z) >= 0; })) moveThing(g, y.label, "home"); });
    say("déplacé : " + m.label + " → " + (m.at === "home" || m.at === "away" ? m.spot || "rangé" : PLACES[m.at])); } });
  g.prep = null;
  // Un sous-vêtement propre remplace celui qu'on portait.
  if(p.freshen && g.atHome) wornNow(g).filter(function(x) { return x.layer === 1; }).forEach(function(x) { var z = x.zones[0], twin = wornNow(g).find(function(y) { return y !== x && y.layer === 1 && y.zones.indexOf(z) >= 0 && y.since === g.t; }), alt = twin || g.kit.find(function(y) { return y.wear && y.layer === 1 && y.at === "home" && y.zones.indexOf(z) >= 0 && !dirty(y) && !(y.dry > g.t); }); if(!alt || x.since === g.t) return; if(!twin) moveThing(g, alt.label, "worn"); moveThing(g, x.label, "home"); x.soil = true; say("changé pour du propre : " + alt.label); });
  // Ce qu'on tenait et dont on ne parle plus se range tout seul.
  g.kit.forEach(function(x) { if(x.at !== "hand" || p.don && p.don.indexOf(x.label) >= 0 || !(x.since < p.from) || inScene(x.label, scene || "")) return; var bag = bagOf(g); if(g.atHome) { x.at = "home"; x.spot = homeFor(g, x); } else if(bag && bag !== x && withMe(g, bag) && x.size < 2) { x.at = "bag"; x.spot = ""; } else if(x.size === 0) { x.at = "pocket"; x.spot = ""; } });
  if(p.sleep && p.to - p.from >= 3 * H) {
    wearOut(g, say);
    wornNow(g).forEach(function(x) { x.days = (x.days || 0) + 1; x.since = g.t; }); // au matin, faute de mieux, on remet la même chose
    g.look.cares.forEach(function(c) { if(c.off && fresh(g, c)) addLine(g, {key: "care:" + c.name, what: "J'ai dormi sans l'enlever : " + c.name, w: -3, life: "fade"}); if(c.hours < 24 || c.off) c.t = null; });
  }
  feelSeen(g, p, others, say);
  if(!p.sleep) feelWorth(g, others, say);
  if(p.slip && others) { addLine(g, {key: "wear:slip", what: "On a vu : " + p.slip, w: -3, life: "fade"}); say("glissé : " + p.slip); }
  if(p.fit && others && !(g.fitAt && g.t - g.fitAt < 4 * H && g.fit === p.fit)) { g.fit = p.fit; g.fitAt = g.t; addLine(g, {key: "wear:fit", what: (p.fit > 0 ? "Ma tenue est la bonne, ici" : "Ma tenue détonne, ici") + (p.fitWhy ? " : " + p.fitWhy : ""), w: p.fit > 0 ? 3 : p.duty ? -7 : -3, life: "fade"}); say(p.fit > 0 ? "tenue idéale" : "tenue déplacée"); }
  var bareNow = undressed(g);
  if(bareNow && others && adult(g) && !p.sleep) { addLine(g, {key: "wear:bare", what: "On m'a vu~e à moitié habillé~e", w: -3, life: "fade"}); say("vu sans être habillé"); }
  if(!bareNow) present(g, scene || "").filter(function(x) { return (g.afar || []).indexOf(x.name) < 0; }).forEach(function(x) {
    var c = charm(g, x.name), t = g.tastes[x.name], want = g.please.indexOf(x.name) >= 0;
    if(c && want) { var had = getLine(g, "please:" + x.name); if(!had || Math.sign(had.w) !== c) { addLine(g, {key: "please:" + x.name, what: (c > 0 ? "Je crois faire bonne impression à " : "Je crois déplaire, comme je suis, à ") + x.name, w: c > 0 ? 7 : -7, life: "fade"}); say("impression sur " + x.name + " : " + (c > 0 ? "bonne" : "mauvaise")); } }
    if(c && p.look === x.name) { var clue = c > 0 ? "sensible à une allure " + herWord(t.likes.find(function(w) { return allure(g).indexOf(w) >= 0; })) : "n'aime pas une allure " + herWord(t.no[0]), known = g.clues[x.name] = g.clues[x.name] || []; if(known.indexOf(clue) < 0) { known.push(clue); say("remarqué, " + x.name + " : " + clue); } }
  });
  applyPose(g, p, scene, say); feelOrder(g, say);
  if(p.sleep && g.atHome) dropLine(g, "wear:bad"); else feelKit(g, say); // on ne dort pas dans ses chaussures
}
// Les gestes, les mains et la tenue, tels que Comprendre les a lus, deviennent des empêchements.
function decideKit(g, p) {
  p.slip = p.hinder = p.full = p.look = ""; p.prep = null; p.wasHome = g.atHome;
  if(!g.kit || p.wait) return 0;
  if(g.prep) { var steps = prepSteps(g, g.prep); if(steps.length) { p.prep = steps; p.min = Math.max(p.min, prepMinutes(steps)); if(p.hard === "limite" && !p.duty) p.hard = "facile"; } }
  var on = wornNow(g), bar = p.gesture && on.find(function(x) { return x.stops.indexOf(p.gesture) >= 0; }), heavy = weight(g) > room(g) && /^(courir|grimper|nager|se battre|marcher longtemps)$/.test(p.gesture), slip = adult(g) && p.gesture && on.find(function(x) { return x.slip && x.slip.on === p.gesture && !(g.purse && isCash(x.slip.what, g.purse.unit)); });
  if(bar) p.hinder = bareName(bar); else if(heavy) p.hinder = "tout ce qu'~il porte";
  if(slip && rnd() < 0.6) p.slip = slip.slip.what;
  if(p.hands && held(g) + p.hands > 2) p.full = g.kit.filter(function(x) { return x.at === "hand"; }).map(bareName).join(", ");
  if((p.hinder || p.full) && p.hard === "facile" && /^(courir|grimper|nager|se battre)$/.test(p.gesture)) p.hard = "limite";
  return (p.hinder || p.full ? 2 : 0);
}
function kitFacts(g, p, text) {
  if(!g.kit) return [];
  var said = folkOf(g).filter(function(x) { return named(x.name, text) || called(g, x, text) || p.facing === x.name; }).filter(function(x) { return !leaves(x, text); });
  if(g.spots) { var gone = castOf(g, p, text).away; said = said.filter(function(x) { return gone.indexOf(x.name) < 0; }); }
  if(!said.length && !p.trip) said = around(g);
  if(!said.length) said = folkOf(g).filter(function(x) { return g.please.indexOf(x.name) >= 0 && !(gone && gone.indexOf(x.name) >= 0); });
  var out = [], who = undressed(g) ? null : said.filter(function(x) { return charm(g, x.name); })[0], bad = getLine(g, "wear:bad");
  if(p.prep) out.push("@ se prépare pendant " + Math.min(prepMinutes(p.prep), Math.round((p.to - p.start) / M)) + " minutes : choisis un seul moment précis de cette préparation, sans énumérer.");
  out = out.concat(riseFacts(g, p));
  if(p.hinder) out.push("Ceci gêne @ pour " + p.gesture + ", montre-le : " + p.hinder + ".");
  if(p.full) out.push("@ a les mains prises par ceci : " + p.full + ". ~il doit d'abord le poser, le coincer ou s'en débrouiller mal, montre-le.");
  if(p.slip) out.push("Pendant ce geste, sans que @ le veuille : " + p.slip + ". Dis-le simplement, avec pudeur" + ".");
  if(undressed(g) && adult(g) && !p.prep && !p.sleep) out.push("@ n'est pas habillé~e : si quelqu'un est là, cela se remarque. Dis-le simplement, avec pudeur.");
  if(p.fit) out.push(p.fit > 0 ? "La tenue de @ convient parfaitement ici : un détail dans l'accueil le montre." : "La tenue de @ détonne ici" + (p.fitWhy ? " (" + p.fitWhy + ")" : "") + " : quelqu'un le montre, sans forcément le dire.");
  if(who && !p.sleep && !(g.looked && g.looked[0] === who.name && g.n - g.looked[1] < 4)) { p.look = who.name; out.push("Si " + who.name + " est là, l'allure de @ " + (charm(g, who.name) > 0 ? "lui fait bonne impression" : "lui déplaît") + " : un détail de son attitude le laisse deviner, sans l'expliquer."); }
  if(bad && Math.abs(bad.w) > 3 && !p.sleep && !p.prep && !(g.n - g.ached < 4)) p.ache = true, out.push("Son corps se plaint de ceci, une demi-phrase au plus : " + bad.what + ".");
  return out;
}
// Une chose ne bouge que si la scène en parle, par son nom ou d'un mot qui vaut pour toutes.
function inScene(label, scene) {
  var n = norm(scene).replace(/œ/g, "oe"), w = norm(label.replace(/ \([^()]*\)$/, "")).replace(/œ/g, "oe").match(/[a-z]{3,}/g) || [];
  return /\b(m'habill|me (re)?change\b|me rhabill|me deshabill|(ma|mes|la) (tenue|uniforme|vetements|affaires|habits))/.test(n) || w.filter(function(x, i) { return i === 0 || x.length > 3 && !/^(avec|sans|pour|dans|vieux|vieille|petite?|grande?|noire?|blanc|blanche|bleue?|verte?|rouge|grise?|brune?)$/.test(x); }).some(function(x) { return new RegExp("\\b" + x.replace(/[sx]$/, "")).test(n); });
}
// Ce qu'on porte ne quitte le corps que si la scène le montre : une montre en vitrine n'est pas celle du poignet.
var OFFMINE = "(?:pos|laiss|oubli|depos|jet|rang|chang|troqu|donn|tend|rend|pret|gliss|sor|arrach|debarrass|quitt)[a-z]*", OFFANY = "(?:enlev|retir|ot|defai|defais|accroch|suspend)[a-z]*", MINE = "(?:mon|ma|mes)";
function takesOff(label, text, item) {
  var n = norm(text).replace(/’/g, "'"), w = (norm(label).match(/[a-z]{4,}/) || [""])[0]; if(!w) return false;
  w = "(?:" + [w].concat(item && item.layer > 1 && item.zones.indexOf("pieds") >= 0 ? ["chaussures", "souliers"] : [], item && item.layer === 3 ? ["manteau", "veste", "blouson"] : []).join("|") + ")"; // « mes chaussures » dit aussi des baskets
  if(/\bme (deshabill|chang|devet)[a-z]*|\bm'(en )?(deshabill|debarrass)[a-z]*|\bmes (vetements|habits|affaires)\b/.test(n) && !/\bme change les idees\b/.test(n)) return true;
  var chain = "(?:" + MINE + " [a-z' -]{1,25}(?:, | et |, puis ))*", soft = "(?:[a-z]+ment |enfin |aussi )?";
  return new RegExp("\\b(?:" + OFFMINE + "|" + OFFANY + ") " + soft + "(?:de )?" + chain + MINE + " (?:[a-z]+ )?" + w).test(n)
    || new RegExp("\\b" + OFFANY + " " + soft + "(?:le |la |les |l')(?:[a-z]+ )?" + w).test(n)
    || new RegExp("\\b" + w + "[^.]{0,60}\\b(?:je |j'|et )(?:la |le |les |l')(?:" + OFFMINE + "|" + OFFANY + ")").test(n);
}
// « Je sors mon portefeuille » : il l'avait déjà.
function wholeZones(x) { // « jean : bassin » couvre aussi les jambes
  var z = (x.zones || []).slice(), n = norm(x.label), put = function() { Array.prototype.forEach.call(arguments, function(y) { if(z.indexOf(y) < 0) z.push(y); }); }, p = pieceOf(x.label);
  if(x.layer === 2) { if(/\b(jean|pantalon|jogging|leggings?|jupe|chausses)\b/.test(n)) put("bassin", "jambes"); else if(/\b(robe|pyjama|combinaison|salopette|tunique longue)\b/.test(n)) put("torse", "dos", "bassin", "jambes"); else if(p === "torse" || z.indexOf("torse") >= 0) { put("torse", "dos"); if(/\b(pull|cardigan|chemisi?er?|sweat\w*|veste)\b/.test(n)) put("bras"); } }
  return z.length === (x.zones || []).length ? z : Object.keys(ZONES).filter(function(k) { return z.indexOf(k) >= 0; });
}
function hadIt(label, scene) { var w = (norm(label).match(/[a-z]{4,}/) || [""])[0], n = norm(scene), i = w ? n.indexOf(w) : -1; return i > 0 && /\b(mon|ma|mes) ([a-z]+ )?$/.test(n.slice(0, i)); }
// « contre le plan de travail » dit où la chose est posée, pas dans quel état elle est.
function justPut(text, scene) {
  var n = norm(text); if(!n || zonesIn(text).length) return false;
  return new RegExp("\\b(contre|sur|sous|dans|derriere|devant|pres d[eu]|a cote d[eu]|au pied d[eu]) (l[ea]s? |l'|une? |des? |du )?" + n.replace(/^(le |la |les |l'|un |une )/, "").replace(/[^a-z0-9' -]/g, ".") + "\\b").test(norm(scene));
}
function movesFrom(g, raw) {
  if(!g.kit) return [];
  return (raw || "").split("\n").map(function(line) {
    var m = line.replace(/\*/g, "").trim().match(/^(\d{1,2})\s*[|.)]\s*(.+)$/), label = m && g.things[Number(m[1]) - 1], cell = m && m[2].split("|")[0].trim(), n = norm(cell);
    if(!label) return null;
    if(/^(lave|propre)e?s?\b/.test(n)) return {label: label, clean: true};
    if(/^(enleve|retire|ote)e?s?\b/.test(n)) { var where = placeIn(cell.replace(/^[^,;:]*[,;:]?\s*/, ""), g.look.spots); return Object.assign({label: label}, where && where.at !== "worn" ? where : {at: "home", spot: "par terre"}); }
    var left = cell.match(/^laissée?s?\s*:?\s*(.*)$/i), place = placeIn(cell, g.look.spots);
    return place ? Object.assign({label: label}, place) : left ? {label: label, at: "away", spot: short(left[1] || g.place, 40)} : /^(range|pose|glisse|mis|laisse)?e?s? ?:? ?(sous|sur|derriere|contre|pres d|au pied|a cote)\b/.test(n) || FURNISH.test(n) ? Object.assign({label: label}, g.atHome ? {at: "home", spot: short(cell.replace(/^(?:rangé|posé|glissé|mis)e?s?\s*:?\s*/i, ""), 40)} : {at: "away", spot: short(cell, 40)}) : null;
  }).filter(Boolean).slice(0, 8);
}

function kitAsk(life, things, about) {
  var said = bodySaid(life.phrase), looks = ALLURES.join(", "), young = /\b(?:[1-9]|1[0-7]) ans\b/.test(life.about), wear = function(role, layer, at) { return "VÊTEMENT : " + role + " | couvre : parties du corps couvertes, parmi tête, visage, cou, bras, mains, torse, dos, bassin, jambes, pieds | " + (young ? "coupe : la longueur (très courte, courte, au genou ou longue), les manches (sans, courtes ou longues)" : "coupe : la longueur (très courte, courte, au genou ou longue), les manches (sans, courtes ou longues), ample ou moulante, opaque, laisse deviner ou transparente") + " | " + layer + " | " + FEELS.slice().reverse().join(", ").replace(/, ([^,]*)$/, " ou $1") + ", et ce qu'on sent en le portant | allure : un ou deux mots de cette liste : " + looks + " | " + at + " | poids en kg | empêche : un geste de la liste GESTES, ou rien | glisse : un geste de la liste GESTES, puis ce que ce geste découvre ou déplace, ou rien"; };
  return "Tu prépares un récit de vie. Décris le corps, les vêtements et les affaires du héros, tels qu'ils comptent dans une journée : ce qui serre, ce qui pèse, ce qu'on montre, ce qu'on cache.\n\n" + (about || life.source || "").split("\n").filter(function(l) { return !/^(ATTENTE|ÉVÈNEMENT|CONSTATS?|GÊNE|PLAISIR|EXCLURE)/.test(l); }).join("\n")
    + "\n\nGESTES : " + GESTURES.join(", ") + ".\n\nRespecte l'époque, le métier, l'argent et la phrase de cette vie. Sois concret : chaque chose a un nom court et précis, avec sa couleur ou sa matière. Une ligne VÊTEMENT décrit une seule pièce, jamais deux ensemble. Ce qu'il porte convient à la saison. Décris sans sensualité. Si rien ne convient à une ligne, écris rien après la clé.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n"
    + ["MEUBLES : trois endroits où le héros range ses affaires chez lui, séparés par des virgules | commence : chez lui ou ailleurs", "SILHOUETTE : " + (said.cm ? cmText(said.cm) : "taille en mètres, " + pick(["plutôt petite", "moyenne", "moyenne", "plutôt grande"]) + " si rien ne la précise") + " | " + (said.kg ? said.kg + " kg" : "poids en kg, crédible pour cette taille, corpulence " + pick(["mince", "moyenne", "moyenne", "un peu ronde", "forte"]) + " si rien ne la précise") + " | force : faible, ordinaire ou grande | un trait du visage ou du corps qu'on remarque, beau ou non | présence : effacée, ordinaire ou forte",
      "MARQUE : un tatouage, une cicatrice, un piercing ou une autre marque, seulement si cela va avec cette vie | la partie du corps, précise, comme avant-bras, omoplate, mollet ou bas du dos | honte, fierté ou neutre", "SOIN : sa coiffure | son aspect quand c'est fait | son aspect quand c'est négligé | heures que cela tient | minutes que cela prend", "SOIN : un autre soin de son apparence (barbe, maquillage, ongles, toilette) | son aspect quand c'est fait | quand c'est négligé | heures | minutes | à enlever avant de dormir, si c'est le cas",
      wear("son sous-vêtement du bas, une seule pièce", "dessous", "porté"), wear("son sous-vêtement du haut, une seule pièce, sinon rien", "dessous", "porté"), wear("ses chaussettes ou ses collants, sinon rien", "dessous", "porté"), wear("ce qu'il porte en haut aujourd'hui", "dessus", "porté"), wear("ce qu'il porte en bas aujourd'hui", "dessus", "porté"), wear("ses chaussures d'aujourd'hui", "dessus", "porté"), wear("un bijou, une montre ou un accessoire", "accessoire", "porté"), wear("de quoi affronter le froid", "manteau", "un de ces MEUBLES, par son nom, ou porté si le récit commence dehors"), wear("ce qui le protège de la pluie ou du grand froid (imperméable, écharpe, bonnet, ce qui existe dans ce monde)", "accessoire ou manteau", "un de ces MEUBLES, par son nom"),
      wear("ce qu'il met chez lui pour être bien", "dessus", "un de ces MEUBLES, par son nom"), wear("sa tenue pour les grandes occasions, belle mais contraignante", "dessus", "un de ces MEUBLES, par son nom"), wear("les chaussures qui vont avec, qui font payer leur allure", "dessus", "un de ces MEUBLES, par son nom"), "OBJET : son sac, ou ce qui en tient lieu | poids en kg | sert à porter des choses | un de ces MEUBLES, par son nom, en main ou porté"].join("\n") + "\n"
    + things.map(function(t) { return "RANGÉ : " + t.replace(/ \([^()]*\)$/, "") + " | où c'est maintenant : en poche, dans le sac, en main, un de ces MEUBLES, par son nom ou par terre | poids en kg | petit, moyen ou encombrant"; }).join("\n") + (things.length ? "\nSi une de ces choses RANGÉ se porte sur le corps, écris pour elle une ligne VÊTEMENT complète, avec le même nom, à la place de la ligne RANGÉ." : "") + "\n"
    + life.people.slice(0, 6).map(function(p) { return "GOÛT : " + p.name + " | ce qui lui fait bonne impression chez quelqu'un, deux mots de cette liste : " + looks + " | ce qui lui déplaît, un mot de la même liste"; }).join("\n") + (/\b(?:[1-9]|1[0-7]) ans\b/.test(life.about) ? "\n\nLe héros est mineur : écris rien pour ses sous-vêtements et pour les cases « glisse »." : "");
}
async function makeKit(life, things, about) {
  for(var i = 0; i < 2; i++) { var raw = await ask(kitAsk(life, things, about)), made = readKit(raw); if(made.items.filter(function(x) { return x.wear; }).length >= 3) return fixBody(keepKit(raw), life); }
  throw new Error("aucun vêtement lisible");
}
var KITKEYS = /^(meubles|silhouette|marque|soin|vetement|range|gout|fiche)$/;
function keepKit(raw) { return raw.replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/), k = m && norm(m[1]); return m && (KITKEYS.test(k) || k === "objet") ? (k === "objet" ? "RANGÉ" : m[1].toUpperCase()) + " : " + m[2].trim() + (k === "objet" && !/sert à porter/i.test(m[2]) ? " | sert à porter des choses" : "") : ""; }).filter(Boolean).join("\n"); }
