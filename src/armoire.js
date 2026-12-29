"use strict";
FILES.armoire = "3.21.0";
// ───── Ce que vaut un vêtement : d'où il vient, comment il est fait, dans quel état il est ─────
// x.from : marque, artisan, région ou histoire. x.grade : qualité, de -1 à 2. x.fame : renom, de 0 à 2. x.shape : état, de 0 à 4. x.price : ce qu'il coûte neuf.
var GRADES = ["qualité médiocre", "qualité ordinaire", "bonne qualité", "excellente qualité"], FAMES = ["sans nom", "connu", "prestigieux"], SHAPES = ["état neuf", "bon état", "usure visible", "mauvais état", "hors d'usage"], WEARS = [6, 15, 30, 60];
var WEARABLE = /\b(manteaux?|vestes?|vestons?|blousons?|parkas?|impermeables?|capes?|robes?|tuniques?|toges?|kimonos?|salopettes?|combinaisons?|costumes?|tailleurs?|uniformes?|pyjamas?|peignoirs?|tabliers?|ceintures?|montres?|bagues?|colliers?|bracelets?|boucles d'oreilles?|lunettes|foulards?|chales?|cardigans?|sweats?|sweat-shirts?|polos?|tops?|chandails?|bodys?|jupons?|braies|chausses|sabots|sous-vetements?|echarpes?|bonnets?|chapeaux?|casquettes?|gants|moufles)\b/;
function shapeIn(s) { var n = norm(s); return /hors d'usage|fichu|en loques|en lambeaux|irrecuperable/.test(n) ? 4 : /mauvais|abime|dechir|troue|casse|decous|brule|tres use/.test(n) ? 3 : /use|usure|delave|rape|fatigue|occasion|raccommod|elime/.test(n) ? 2 : /neuf|neuve|jamais porte/.test(n) ? 0 : /bon|correct|entreten|propre/.test(n) ? 1 : null; }
function gradeIn(s) { var n = norm(s); return /excellen|tres bonne|superieur|luxe|sur mesure/.test(n) ? 2 : /mauvais|mediocre|bas de gamme|basse|faible/.test(n) ? -1 : /ordinaire|moyen|correct|standard/.test(n) ? 0 : /bonne|solide|haut/.test(n) ? 1 : null; }
function fameIn(s) { var n = norm(s); return /sans nom|inconnu|aucun|^rien|anonyme/.test(n) ? 0 : /prestig|luxe|recherche|tres connu|reput|renomm|celebre/.test(n) ? 2 : /connu|courant/.test(n) ? 1 : null; }
function setWorth(x, k, s) { // une case de la fiche
  s = (s || "").trim(); if(!s) return; var v;
  if(k === "from") { if(!/^(rien|aucune?|inconnue?|sans nom)\b/.test(norm(s))) x.from = short(s, 50); }
  else if(k === "soil") x.soil = /laver|sale|tache|crasseu/.test(norm(s));
  else if(k === "price") { v = sumIn(s); if(v !== null && v >= 0) x.price = v; }
  else { v = {grade: gradeIn, fame: fameIn, shape: shapeIn}[k](s); if(v !== null) x[k] = v; }
}
var WORTHTAGS = [["from", /^(origine|provenance|marque|artisan|fait par)\s*:/], ["grade", /^qualite\s*:/], ["fame", /^(renom|prestige)\s*:/], ["shape", /^etat\s*:/], ["soil", /^proprete\s*:/], ["price", /^(valeur|prix|prix neuf)\s*:/]];
function tagWorth(cells) { // « ordinaire | sans nom | bon état | 5 » : les cases sans étiquette se reconnaissent à leurs mots
  var seen = 0; cells.forEach(function(c, i) {
    var n = norm(c), k = /^(mediocre|ordinaire|bonne|excellente)$/.test(n) ? "qualité" : /^(sans nom|connu|prestigieux)$/.test(n) ? "renom" : /^(neuf|bon etat|usure visible|mauvais etat)$/.test(n) ? "état" : seen && /^\d+(?:[.,]\d+)?(?: ?(?:€|euros?))?$/.test(n) ? "valeur" : "";
    if(/^(qualite|renom|etat)\s*:/.test(n)) seen++; if(!k || cells.some(function(y) { return norm(y).indexOf(norm(k) + " :") === 0 || norm(y).indexOf(norm(k) + ":") === 0 || k === "valeur" && /^prix/.test(norm(y)); })) return; seen++; cells[i] = k + " : " + c;
  });
}
function takeWorth(x, cells, spots) { // l'origine arrive souvent sans son étiquette, juste avant la qualité
  tagWorth(cells);
  var q = cells.findIndex(function(c) { return /^qualite\s*:/.test(norm(c)); }), o = q > 0 && cells[q - 1] || ""; if(q === 0 || !o || /:/.test(o) || /\d/.test(o) && kgIn(o) !== null || /^[\d.,]+$/.test(o) || o.length > 50 || cells.some(function(c) { return /^origine\s*:/.test(norm(c)); }) || spots && placeIn(o, spots) || feelIn(norm(o)) !== null || /^(dessous|dessus|manteau|accessoire|rien)$/.test(norm(o)) || allureIn(o).length || zonesIn(o).length) o = ""; if(o) cells[q - 1] = "origine : " + o; WORTHTAGS.forEach(function(w) { var i = cells.findIndex(function(c) { return w[1].test(norm(c)); }); if(i >= 0) setWorth(x, w[0], cells.splice(i, 1)[0].replace(/^[^:]*:\s*/, "")); }); }
function worthCells(x) { return [x.from ? "origine : " + x.from : "", x.grade !== undefined ? "qualité : " + ["médiocre", "ordinaire", "bonne", "excellente"][x.grade + 1] : "", x.fame !== undefined ? "renom : " + FAMES[x.fame] : "", x.shape !== undefined ? "état : " + SHAPES[x.shape] : "", dirty(x) ? "propreté : à laver" : "", x.price !== undefined ? "valeur : " + x.price : ""]; }
// Les lignes FICHE complètent un vêtement déjà décrit.
function applyCards(items, cards) {
  cards.forEach(function(c) {
    var n = norm(c[0]), w = placeWords(c[0]), like = function(y) { var a = placeWords(y.label); return a[0] === w[0] ? a.filter(function(z) { return w.indexOf(z) >= 0; }).length : 0; };
    var x = items.find(function(y) { return norm(y.label) === n; }) || items.filter(function(y) { return y.wear && like(y) >= Math.min(2, w.length); }).sort(function(a, b) { return like(b) - like(a); })[0];
    if(x && x.wear) takeWorth(x, c.slice(1));
  });
}
function shapeOf(x) { return x.shape === undefined ? 1 : x.shape; }
function worth(x) { // ce qu'on en tirerait en le revendant
  if(!x.price) return 0; var v = x.price * [0.6, 0.4, 0.2, 0.07, 0][shapeOf(x)] * (x.fame === 2 ? 1.4 : 1) * (dirty(x) ? 0.7 : 1); return v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
}
function worthNote(g, x) { return !x.wear ? "" : [x.from || "", x.fame ? FAMES[x.fame] : "", x.grade ? GRADES[x.grade + 1] : "", x.shape !== undefined && x.shape !== 1 ? SHAPES[x.shape] : "", x.dry > g.t ? "encore humide" : "", x.price && g.purse ? "se revendrait environ " + coins(g, worth(x)) : ""].filter(Boolean).join(" · "); }
function lookNote(x) { var n = (x.fame && x.from ? [x.from].concat(x.fame === 2 ? "prestigieux" : []) : []).concat(shapeOf(x) >= 2 ? SHAPES[x.shape] : []); return n.length ? " (" + n.join(", ") + ")" : ""; }
// ───── Une armoire entière, pas une seule tenue ─────
function garmentLine(role, layer, spot, young) { return "VÊTEMENT : " + role + " | couvre : parties du corps, parmi tête, cou, bras, mains, torse, dos, bassin, jambes, pieds | " + (young ? "coupe : la longueur (très courte, courte, au genou ou longue), les manches (sans, courtes ou longues)" : "coupe : la longueur (très courte, courte, au genou ou longue), les manches (sans, courtes ou longues), ample ou moulante, opaque, laisse deviner ou transparente") + " | " + layer + " | très confortable, confortable, neutre, inconfortable ou pénible, et ce qu'on sent en le portant | allure : un ou deux mots parmi " + ALLURES.join(", ") + (spot ? " | " + spot : "") + " | poids en kg | origine : la marque, l'artisan, la région ou la personne qui l'a fait ou donné | qualité : médiocre, ordinaire, bonne ou excellente | renom : sans nom, connu ou prestigieux | état : neuf, bon état, usure visible ou mauvais état | " + (spot ? "valeur" : "prix") + " : " + (spot ? "ce qu'il coûte neuf" : "ce qu'on en demande") + ", en chiffres"; }
function closetAsk(about, items, spots, money, young, part) { // part : 0 les fiches, 1 le linge et les hauts, 2 le reste ; trois réponses courtes ne sont pas coupées en route
  var at = "un de ces MEUBLES, par son nom", have = items.filter(function(x) { return x.wear; });
  return "Tu prépares un récit de vie. Complète la garde-robe du héros : ce qu'il a pour se changer, et d'où vient chaque chose.\n\n" + about.split("\n").filter(function(l) { return !/^(ATTENTE|ÉVÈNEMENT|CONSTATS?|GÊNE|PLAISIR|EXCLURE|VÊTEMENT|RANGÉ|SOIN|GOÛT|FOULE|CARACTÈRE|APPARENCE|PASSAGE|HABITE)/.test(l); }).join("\n")
    + "\n\nMEUBLES : " + spots.join(", ") + (money ? "\nMONNAIE : " + money : "") + "\nIL A DÉJÀ :\n" + have.map(function(x) { return "- " + x.label; }).join("\n")
    + "\n\nLe nombre de vêtements dépend de l'époque, du monde et de ses moyens. Une personne qui a un logement dans une société d'abondance a de quoi se changer toute une semaine : remplis alors toutes les lignes. Quelqu'un de très pauvre, d'enfermé ou en voyage a peu de chose : écris alors rien après la clé des lignes qui ne conviennent pas. Une ligne décrit une seule pièce, au nom court et précis, avec sa couleur ou sa matière, différente de ce qu'il a déjà. Les origines existent dans ce monde et varient : l'une vient d'un proche, une autre d'une occasion, une autre a coûté trop cher. Les états varient aussi. Décris sans sensualité.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n"
    + (part ? "" : have.map(function(x) { return "FICHE : " + x.label + " | origine : la marque, l'artisan, la région ou la personne | qualité : médiocre, ordinaire, bonne ou excellente | renom : sans nom, connu ou prestigieux | état : neuf, bon état, usure visible ou mauvais état | valeur : ce qu'il coûte neuf, en chiffres"; }).join("\n"))
    + (part === 0 ? "" : (young ? [] : [["un sous-vêtement du bas de rechange", "dessous"], ["un autre sous-vêtement du bas", "dessous"], ["un troisième sous-vêtement du bas", "dessous"], ["un sous-vêtement du haut de rechange", "dessous"]]).concat([["des chaussettes, des bas ou ce qui en tient lieu, de rechange", "dessous"], ["une autre paire", "dessous"], ["un haut de tous les jours", "dessus"], ["un deuxième haut, d'une autre couleur", "dessus"], ["un troisième haut", "dessus"], ["un haut chaud", "dessus"], ["un bas de tous les jours", "dessus"], ["un autre bas", "dessus"], ["ce qu'il met pour dormir", "dessus"], ["d'autres chaussures", "dessus"], ["une veste ou un habit léger de mi-saison", "manteau"], ["la chose à laquelle il tient le plus dans son armoire", "dessus"]]).filter(function(r, i, all) { return !part || part === (i < all.length / 2 ? 1 : 2); }).map(function(r) { return garmentLine(r[0], r[1], at, young); }).join("\n"));
}
function moneyWords(u) { return u ? u.unit + " ; il a " + Math.round(u.cash + u.saved) + " en tout" + (u.gains.length ? ", et gagne " + u.gains.map(function(x) { return x.sum + " " + everyText(x.every); }).join(", ") : "") : ""; }
async function makeCloset(about, items, spots, money, young) {
  var one = async function(part) { for(var i = 0; i < 2; i++) { var raw = keepKit(await ask(closetAsk(about, items, spots, money, young, part))).split("\n").filter(function(l) { return (part ? /^VÊTEMENT/ : /^FICHE/).test(l) && l.split("|").length > 4; }).join("\n"); if(raw) return raw; } return ""; };
  var parts = await Promise.all([0, 1, 2].map(function(k) { return one(k).catch(function(e) { console.error(e); return ""; }); })), raw = twins(items, parts.filter(Boolean).join("\n"));
  if(!raw) throw new Error("aucune ligne d'armoire lisible"); return raw;
}
// Trois culottes blanches sont bien trois culottes ; trois fois la même robe, une erreur.
function twins(items, raw) {
  var used = {}; items.forEach(function(x) { used[norm(x.label)] = 1; });
  return raw.split("\n").map(function(l) { var m = l.match(/^VÊTEMENT : ([^|]+?)\s*(\|.*)$/), n = m && norm(m[1]); if(!m) return l; if(!used[n]) { used[n] = 1; return l; } return /\|\s*dessous\b/i.test(m[2]) ? "VÊTEMENT : " + m[1] + " " + ++used[n] + " " + m[2] : ""; }).filter(Boolean).join("\n");
}
function closetFor(life, kit, purse) { var made = readKit(kit), money = purse && readPurse(purse); return makeCloset(life.source || "", made.items, made.spots, money && money.unit ? moneyWords({unit: money.unit, cash: money.cash || 0, saved: money.saved || 0, gains: (money.gains || []).map(function(x) { return {sum: x.sum, every: x.every}; })}) : "", /\b(?:[1-9]|1[0-7]) ans\b/.test(life.about)); }
// Une partie déjà commencée reçoit le reste de son armoire ; rien de ce qu'elle a ne bouge.
function addCloset(g, raw) {
  var made = readKit("MEUBLES : " + g.look.spots.join(", ") + "\n" + raw), n = 0; applyCards(g.kit, made.cards);
  made.items.forEach(function(x) { if(!x.wear || g.kit.length >= 60 || g.kit.some(function(y) { return norm(y.label) === norm(x.label); })) return; if(x.at !== "home") { x.at = "home"; x.spot = homeFor(g, x); } gain(g, x); n++; });
  return n + made.cards.length;
}
function gain(g, x) { var base = x.label, i = 2; while(g.things.indexOf(x.label) >= 0) x.label = base + " " + i++; delete x.row; delete x.ask; g.kit.push(Object.assign({since: g.t, days: 0}, x)); g.things.push(x.label); return g.kit[g.kit.length - 1]; }
function drop(g, x) { g.kit = g.kit.filter(function(y) { return y !== x; }); g.things = g.things.filter(function(t) { return t !== x.label; }); }
// Un vêtement reçu ou acheté se porte : si l'IA n'a pas su le décrire, son nom suffit.
function wearable(label) { return !!pieceOf(label) || WEARABLE.test(norm(label)); }
function guessWear(label) {
  var n = norm(label), z = pieceOf(label), under = /\b(culottes?|slips?|strings?|boxers?|calecons?|soutien-?gorges?|brassieres?|chaussettes?|collants?|sous-vetements?|braies)\b/.test(n), coat = /\b(manteaux?|parkas?|blousons?|impermeables?|capes?|vestes?|doudounes?|cires?)\b/.test(n), whole = /\b(robes?|tuniques?|toges?|kimonos?|salopettes?|combinaisons?|costumes?|tailleurs?|uniformes?|pyjamas?|peignoirs?)\b/.test(n);
  var zones = whole ? ["torse", "dos", "bassin", "jambes"] : coat ? ["torse", "dos", "bras"] : z === "torse" ? under ? ["torse"] : ["torse", "dos"] : z === "jambes" ? ["bassin", "jambes"] : z ? [z] : /\b(sweats?|sweat-shirts?|polos?|tops?|chandails?|cardigans?|bodys?)\b/.test(n) ? ["torse", "dos", "bras"] : /\b(foulards?|chales?|echarpes?|colliers?)\b/.test(n) ? ["cou"] : /\b(sabots)\b/.test(n) ? ["pieds"] : /\bchausses\b/.test(n) ? ["bassin", "jambes"] : [];
  return {label: label, wear: true, layer: under ? 1 : coat ? 3 : /^(mains|tête|cou)$/.test(z) || !zones.length || zones[0] === "cou" ? 0 : 2, zones: zones, feel: 0, says: "", looks: [], style: "", stops: [], min: 2, kg: coat ? 1.5 : under ? 0.1 : 0.4, size: 1};
}
function wearAsk(g, label, scene) { return "Décris un vêtement qui vient d'entrer dans une vie.\n\nMONDE : " + short(L(g).about + " " + when(g.t), 300) + (g.purse ? "\nMONNAIE : " + g.purse.unit : "") + "\n\nSCÈNE :\n" + scene.slice(-2500) + "\n\nÉcris cette seule ligne, en français, d'après la scène, sans rien d'autre :\n" + garmentLine(label, "accessoire, dessous, dessus ou manteau", "", !adult(g)); }
async function describeWear(g, label, scene) {
  try { var x = readKit(keepKit(await ask(wearAsk(g, label, scene)))).items[0]; if(x && x.wear && x.zones.length) { x.label = label; delete x.row; return x; } } catch(e) { console.error(e); }
  return guessWear(label);
}
// ───── Laver, réparer, jeter, vendre, acheter : ce que le joueur écrit, sans le deviner ─────
var DEEDS = {wash: /\b(lav(e|er|ons)|nettoi?y?(e|er)|frott(e|er)|detach(e|er)|lessive)\b/, mend: /\b(repar(e|er)|recou(d|ds|dre)|raccommod(e|er)|repris(e|er)|rapiec(e|er)|ressemel(le|er)|cir(e|er))\b/, sell: /\b(re)?vend(s|re)\b|\bmet(s|tre)? en vente\b/, toss: /\b(jet(te|er)|debarrass(e|er))\b/, buy: /\b(achet(e|er)|paie|payer)\b/}, DRIER = /\b(laverie|seche-linge|pressing|blanchisserie|teinturier)\b/;
function mentioned(list, s) {
  var full = list.filter(function(x) { return s.indexOf(norm(bareName(x))) >= 0; }); if(full.length) return full;
  var by = {}; list.forEach(function(x) { var w = (norm(x.label).match(/[a-z-]{4,}/) || [""])[0]; if(w && new RegExp("\\b" + w.replace(/[sx]$/, "") + "[sx]?\\b").test(s)) (by[w] = by[w] || []).push(x); });
  return [].concat.apply([], Object.keys(by).map(function(w) { if(by[w].length < 2) return by[w]; var fit = by[w].filter(function(x) { return (norm(x.label).match(/[a-z]{4,}/g) || []).slice(1).some(function(y) { return s.indexOf(y) >= 0; }); }); return fit.length === 1 ? fit : []; }));
}
function deedsOf(g, text) {
  if(!g.kit) return null;
  var out = {wash: [], mend: [], sell: [], toss: [], buy: []}, near = g.kit.filter(function(x) { return x.wear && reach(g, x); }), put = function(k, l) { if(out[k].indexOf(l) < 0) out[k].push(l); };
  var bare = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")).replace(/’/g, "'");
  bare.split(/[.!?\n;]+|, puis | puis |,? et (?=je |j')/).forEach(function(s) {
    var hit = function(k) { return DEEDS[k].test(s) && !/\b(ne|n') ?[a-z' ]{0,12}(lav|nettoi|repar|vend|jet|achet|prends)|\bveut|\bdemain\b/.test(s); }, named = null, those = function() { return named = named || mentioned(near, s); };
    if(hit("wash")) { var some = those(); if(!some.length && /\b(lessive|linge|mes (vetements|habits|affaires)|tout ce qui est sale|ce que j'ai porte)\b/.test(s)) { some = near.filter(function(x) { return dirty(x) && x.at !== "worn"; }); if(!some.length) some = near.filter(function(x) { return x.at !== "worn" && x.used && (x.layer === 1 || x.layer === 2) && x.zones.indexOf("pieds") < 0; }); } some.forEach(function(x) { put("wash", x.label); }); }
    if(hit("mend")) those().forEach(function(x) { if(shapeOf(x) > 1) put("mend", x.label); });
    if(hit("sell")) those().forEach(function(x) { put("sell", x.label); });
    if(hit("toss") && (/\b(poubelle|ordures|debarrass|je jette ?:|au feu|bonnes? oeuvres?)/.test(s) || !/\b(sur|dans|par terre|contre|vers|a|au|aux|sous)\b/.test(s))) those().forEach(function(x) { put("toss", x.label); });
    if(hit("buy") && shopNow(g)) mentioned(g.shop.items, s).forEach(function(x) { put("buy", x.label); });
  });
  return Object.keys(out).some(function(k) { return out[k].length; }) ? out : null;
}
function pieces(g, list) { return (list || []).map(function(l) { return g.kit.find(function(x) { return x.label === l; }); }).filter(Boolean); }
function decideDeeds(g, p) {
  p.sale = p.bill = 0; if(p.type === "question" || p.later || p.wait) p.deeds = null; var d = p.deeds; if(!d) return;
  if(d.wash.length) p.min = Math.max(p.min, Math.min(60, 10 + 5 * d.wash.length));
  if(d.mend.length) { p.min = Math.max(p.min, p.price ? 10 : 20 * d.mend.length); if(!p.price && p.hard === "facile") p.hard = pieces(g, d.mend).some(function(x) { return shapeOf(x) > 3; }) ? "dur" : "limite"; }
  if(d.buy.length && g.purse && shopNow(g)) { p.bill = d.buy.reduce(function(n, l) { return n + (g.shop.items.find(function(x) { return x.label === l; }) || {ask: 0}).ask; }, 0); if(!p.price || p.hard === "facile") p.price = p.bill; }
  if(d.sell.length && g.purse) { p.sale = Math.round(pieces(g, d.sell).reduce(function(n, x) { return n + worth(x); }, 0) * 10) / 10; if(!d.buy.length) p.price = 0; if(!p.sale && pieces(g, d.sell).every(function(x) { return x.price !== undefined; })) p.hard = "impossible"; }
}
function deedDone(p) { return !p.wait && !/^(raté|désastre|impossible)$/.test(p.result); }
function deedFacts(g, p) {
  var d = p.deeds, out = [], ok = deedDone(p); if(!d || !g.kit) return out;
  if(d.wash.length && ok) out.push("Ces vêtements sont lavés dans cette scène, dis-le en peu de mots, sans les énumérer tous : " + d.wash.join(", ") + ".");
  if(d.mend.length) out.push(ok ? "La réparation tient, montre-le : " + d.mend.join(", ") + "." : "La réparation ne tient pas : " + d.mend.join(", ") + ".");
  if(d.toss.length && ok) out.push("@ se débarrasse pour de bon de ceci : " + d.toss.join(", ") + ".");
  if(d.buy.length && ok) out.push("@ achète ceci et repart avec : " + d.buy.join(", ") + ".");
  if(d.sell.length) out.push(!ok ? "Personne ne veut de ceci, ou l'offre est si basse que l'affaire ne se fait pas ; @ le garde : " + d.sell.join(", ") + "." : "@ veut vendre ceci : " + d.sell.join(", ") + (p.sale ? ". Une offre honnête est de " + coins(g, p.sale) + (pieces(g, d.sell).some(function(x) { return shapeOf(x) > 1 || dirty(x); }) ? ", car l'acheteur voit l'état des choses" : "") : "") + ". S'il y a ici quelqu'un pour acheter, ou un moyen d'en trouver un qui existe dans ce monde, l'affaire se fait et l'argent est remis dans la scène ; sinon @ garde tout, montre-le.");
  return out;
}
// Ce que l'app fait elle-même n'est pas fait une seconde fois par la lecture de la scène.
function settleThings(g, p, things) {
  var d = p.deeds; if(!d || !things) return things;
  var mine = d.sell.concat(d.toss), out = things.filter(function(x) { if(x.from) { if(mine.indexOf(x.from) >= 0 && !x.to) { x.sold = true; (p.seen = p.seen || []).push(x.from); return false; } return d.mend.indexOf(x.from) < 0; } var w = placeWords(x.to), same = d.buy.some(function(l) { var b = placeWords(l); return b[0] === w[0]; }); return !same; });
  return Object.assign(out, {moves: (things.moves || []).filter(function(m) { return !(m.clean && d.wash.indexOf(m.label) >= 0) && mine.indexOf(m.label) < 0; }), money: things.money});
}
function washed(g, x, wet) { x.days = 0; delete x.used; delete x.soil; if(wet) { x.dry = g.t + (x.layer === 3 || WARM.test(norm(x.label)) ? 12 : 7) * H; if(x.at === "worn") { x.at = g.atHome ? "home" : "hand"; x.spot = g.atHome ? homeFor(g, x) : ""; } } if(/ \([^()]*(tach|sal|boue)[^()]*\)$/.test(x.label)) rename(g, x, x.label.replace(/ \([^()]*\)$/, "")); }
function rename(g, x, to) { if(!to || g.things.indexOf(to) >= 0) return; var i = g.things.indexOf(x.label), was = x.label; if(i >= 0) g.things[i] = to; (g.outfits || []).forEach(function(o) { o.labels = o.labels.map(function(l) { return l === was ? to : l; }); }); x.label = to; }
function applyDeeds(g, p, got, rows, say, scene) {
  if(!g.kit) return; var d = p.deeds; syncKit(g);
  if(d && deedDone(p)) {
    var paid = got.paid && got.paid.ok && got.paid.ok !== "non", flow = function(re) { return paid && (rows || []).some(function(r) { return re.test(r.kind); }); };
    pieces(g, d.wash).forEach(function(x) { washed(g, x, !DRIER.test(norm(scene))); say("lavé : " + x.label); });
    pieces(g, d.mend).forEach(function(x) { x.shape = p.price || p.result === "réussi" ? 1 : 2; x.worn = 0; rename(g, x, x.label.replace(/ \([^()]*\)$/, "")); say("réparé : " + x.label); });
    pieces(g, d.toss).forEach(function(x) { drop(g, x); say("jeté : " + x.label); });
    if(d.sell.length && (paid || (p.seen || []).length)) { var gone = pieces(g, d.sell); gone.forEach(function(x) { drop(g, x); say("vendu : " + x.label); if(x.feel === 2 || x.fame === 2) addLine(g, {key: "wear:gone", what: "Je me suis séparé~e de ceci : " + bareName(x), w: -3, life: "fade"}); }); if(p.sale && g.purse && !flow(/^(in|back)$/)) { g.purse.cash = Math.round((g.purse.cash + p.sale) * 100) / 100; noteMoney(g, p.sale, "vente", say); addLine(g, {key: "got", what: "De l'argent est rentré : la vente", w: 3, life: "fade"}); } }
    if(d.buy.length && shopNow(g)) { // l'article et le prix sont connus : une lecture manquée ne défait pas l'achat
      if(g.purse && !flow(/^(out|credit)$/) && !p.credit) { var cost = pay(g, p.price || p.bill, false); if(cost) noteMoney(g, -cost, d.buy.join(", "), say); }
      d.buy.forEach(function(l) { var i = g.shop.items.findIndex(function(x) { return x.label === l; }), x = i >= 0 && g.shop.items.splice(i, 1)[0], bag = bagOf(g); if(!x) return; if(shapeOf(x) >= 2) x.price = Math.round(x.price * 2.5); say("acheté : " + gain(g, Object.assign(x, bag && withMe(g, bag) ? {at: "bag", spot: ""} : {at: "hand", spot: ""})).label); addLine(g, {key: "wear:new", what: "Je me suis offert ceci : " + bareName(x), w: 3, life: "fade"}); });
    }
  }
  wornNow(g).forEach(function(x) { x.used = true; });
  if(g.shop && !shopNow(g)) delete g.shop;
  // Une chute, une lutte : le tissu cède avant l'homme.
  if(p.result === "désastre" && /^(se battre|grimper|courir|porter lourd)$/.test(p.gesture || "") && !p.wait) { var torn = pick(wornNow(g).filter(function(x) { return x.layer >= 2 && shapeOf(x) < 4; })); if(torn) { torn.shape = Math.max(3, shapeOf(torn)); say("abîmé : " + torn.label); } }
  if(p.effort >= 2 && !p.wait) wornNow(g).forEach(function(x) { if(x.layer === 1 || x.layer === 2 && x.zones.indexOf("torse") >= 0) x.days = (x.days || 0) + 1; }); // la sueur
}
// Ce que la scène a fait à un vêtement compte aussi pour son état.
function markState(x, state) { var n = norm(state); if(!x || !x.wear) return; if(/\b(repare|recousu|raccommode|ressemele)/.test(n)) x.shape = 2; else if(/\b(dechir|troue|brule|abime|casse|decous|craque|en loques)/.test(n)) x.shape = Math.max(3, shapeOf(x)); if(/\b(tach|sali|sale|boue|crotte|couverte?s? de|imbibe)/.test(n)) x.soil = true; }
// Chaque jour porté use, d'autant plus vite que c'est mal fait.
function wearOut(g, say) {
  wornNow(g).forEach(function(x) {
    if(!x.wear || !x.layer || shapeOf(x) >= 4) return; x.worn = (x.worn || 0) + 1;
    if(x.worn < WEARS[(x.grade || 0) + 1]) return; x.worn = 0; x.shape = shapeOf(x) + 1; say("s'use : " + x.label + ", " + SHAPES[x.shape]);
    if(x.shape >= 3) addLine(g, {key: "wear:end", what: "L'usure a eu raison de ceci : " + bareName(x), w: x.feel === 2 || x.fame === 2 ? -7 : -3, life: "fade"});
  });
}
// Ce que cela fait d'être vu dans du beau, du neuf ou de l'abîmé, et de n'avoir plus rien de propre.
function feelWorth(g, others, say) {
  var see = wornNow(g).filter(function(x) { return x.wear && x.layer !== 1 && seenItem(g, x); }), poor = see.find(function(x) { return shapeOf(x) >= 3; }), fine = see.find(function(x) { return (x.fame === 2 || x.grade === 2 || x.shape === 0) && shapeOf(x) < 2 && !dirty(x); });
  if(others && poor && !getLine(g, "wear:poor")) { addLine(g, {key: "wear:poor", what: "Mes habits sont abîmés, et cela se voit : " + bareName(poor), w: -3, life: "fade"}); say("habits abîmés, vus"); }
  else if(others && fine && !poor && !(g.fineAt && g.t - g.fineAt < 20 * H)) { g.fineAt = g.t; addLine(g, {key: "wear:fine", what: "Je me sens bien, vu~e dans ceci : " + bareName(fine), w: 3, life: "fade"}); say("bien habillé"); }
  var base = g.kit.filter(function(x) { return x.wear && x.layer === 1 && x.zones.indexOf("bassin") >= 0; }), none = g.atHome && base.length > 1 && base.every(function(x) { return dirty(x) || x.dry > g.t; }), was = getLine(g, "wear:none");
  if(none && !was) { addLine(g, {key: "wear:none", what: "Je n'ai plus rien de propre à me mettre", w: -3, life: "hold", fixed: true}); say("plus rien de propre"); } else if(!none && was) dropLine(g, "wear:none");
}
// ───── Ce qui se vend ici ─────
function shopNow(g) { return !!g.shop && !!g.map && !g.map.road && g.shop.where === g.map.here && g.t - g.shop.t < 12 * H; }
function shopAsk(g) {
  return "Tu prépares un récit de vie. Dis quels vêtements le héros peut acheter exactement là où il est.\n\n" + short(L(g).full + ", " + L(g).who + ". " + L(g).about, 400) + (lawsOf(L(g)).length ? "\nRÈGLES DU LIEU : " + lawsOf(L(g)).join(" ") : "") + "\nMAINTENANT : " + when(g.t) + ". ENDROIT : " + g.map.here + (g.place && norm(g.place) !== norm(g.map.here) ? ", " + g.place : "") + ". " + climNow(g) + "\nMONNAIE : " + moneyWords(g.purse) + (SELLS.test(norm(g.map.here)) ? "\n\nCet endroit est ouvert et vend des vêtements. Écris cinq lignes" : "\n\nSi personne ne vend de vêtements dans cet endroit, écris seulement : rien. Sinon, écris cinq lignes")
    + ", cinq pièces différentes, neuves ou d'occasion selon l'endroit, à des prix ordinaires et variés, dont une utile par ce temps, une bon marché et une qui fait envie, trop chère pour lui. En français, avec la clé en majuscules et les barres verticales, sans rien d'autre :\n"
    + garmentLine("un nom court et précis, avec sa couleur ou sa matière", "accessoire, dessous, dessus ou manteau", "", !adult(g));
}
function readShop(g, raw) {
  raw = (raw || "").split("\n").map(function(l) { // le prix ou la clé manquent parfois
    var c = l.replace(/^[\s\-•*\d.)]*(v[êe]tement\s*:?)?\s*/i, "").split("|").map(function(x) { return x.trim(); }).filter(Boolean); if(c.length < 4) return ""; c[0] = c[0].replace(/^([A-ZÀ-Ý]{3,}) *: *(?=\S)/, function(m, w) { return w.toLowerCase() + ", "; });
    if(!c.some(function(x) { return /^(prix|valeur)\s*:/i.test(x); })) for(var i = c.length - 1; i > 3; i--) if(/\d/.test(c[i]) && kgIn(c[i]) === null) { c[i] = "prix : " + c[i]; break; }
    return "VÊTEMENT : " + c.join(" | "); }).filter(Boolean).join("\n");
  return readKit(keepKit(raw)).items.filter(function(x) { return x.wear && x.price > 0; }).slice(0, 6).map(function(x) { delete x.row; x.ask = x.price; x.at = "hand"; x.spot = ""; return x; });
}
var SELLS = /\b(vetements?|frip\w*|boutique|mode|couture|taill\w*|marche|magasin|depot|occasion|mercerie|souk|bazar|echoppe|tisserand|chausse\w*|cordonn\w*)\b/;
async function openShop(g) {
  if(!g.kit || !g.purse || !g.map || g.map.road) return []; var here = g.map.here, p = placeNamed(g, here);
  g.shop = {where: here, t: g.t, items: []}; if(p && (p.home || !openAt(p, g.t))) return [];
  for(var i = 0; i < 2 && !g.shop.items.length; i++) { var raw = await ask(shopAsk(g)); g.shop.items = readShop(g, raw); g.shop.raw = short(raw, 200); if(!SELLS.test(norm(here))) break; } return g.shop.items;
}
// ───── À l'écran ─────
var openPiece = "";
function deedSay(kind, labels) { return {wash: "Je lave : ", mend: "Je répare : ", sell: "Je vends : ", toss: "Je jette : ", buy: "J'achète : "}[kind] + labels.join(", ") + "."; }
function pieceHtml(g, x, off) {
  if(!x.wear || !reach(g, x)) return ""; var b = function(k, t) { return "<button data-deed='" + k + "' data-piece='" + esc(x.label) + "'" + off + ">" + t + "</button>"; };
  return openPiece !== x.label ? "" : "<div class='row deeds'>" + adjustHtml(g, x, off) + b("wash", "Laver") + (shapeOf(x) > 1 ? b("mend", "Réparer") : "") + (g.purse ? b("sell", "Vendre") : "") + b("toss", "Jeter") + "</div>";
}
function closetHtml(g, off) { // en tête : ce qui est sale, et l'armoire à compléter
  var foul = g.kit.filter(function(x) { return dirty(x) && reach(g, x) && x.at !== "worn"; });
  return "<div class='row'>" + (foul.length ? "<button data-deed='all'" + off + ">Laver ce qui est sale (" + foul.length + ")</button>" : "") + (g.kit.some(function(x) { return x.price !== undefined; }) ? "" : "<button data-deed='closet'" + off + ">Compléter ma garde-robe</button>") + "</div>";
}
function shopHtml(g, off) {
  if(!g.purse || !g.map) return ""; var here = shopNow(g), head = "<h3>Acheter</h3>";
  if(g.map.road || (placeNamed(g, g.map.here) || {}).home) return head + "<p class='note'>Va dans un endroit où l'on vend des vêtements, neufs ou d'occasion : ce qui s'y vend se verra ici.</p>";
  if(!here) return head + "<div class='row'><button data-deed='shop'" + off + ">Voir les vêtements à vendre ici</button></div>";
  if(!g.shop.items.length) return head + "<p class='note'>Aucun vêtement à vendre ici, ou pas à cette heure.</p>";
  return head + g.shop.items.map(function(x) { return "<div class='piece'><div>" + esc(x.label) + "<small>" + esc([x.from, x.fame ? FAMES[x.fame] : "", x.grade !== undefined ? GRADES[x.grade + 1] : "", SHAPES[shapeOf(x)], wearNote(x), x.feel ? FEELS[x.feel + 2] : "", x.style].filter(Boolean).join(" · ")) + "</small></div><button data-deed='buy' data-piece='" + esc(x.label) + "'" + off + ">" + esc(coins(g, x.ask)) + "</button></div>"; }).join("") + "<p class='note'>Toucher un prix écrit l'achat dans ta phrase. Tu peux y ajouter de quoi négocier.</p>";
}
async function doDeed(d) {
  var g = game, say = function(x, bad) { el("pWearNote").textContent = x; el("pWearNote").className = "note" + (bad ? " bad" : ""); }, slow = async function(wait, work) { busy = true; render(); say(wait); try { say(await work()); g.last = null; save(); } catch(e) { console.error(e); say("Cela n'a pas pu être écrit : " + (e.message || e) + ". Tu peux réessayer.", true); } busy = false; render(); };
  if(d.deed === "shop") return slow("Je regarde ce qui se vend ici…", async function() { var n = (await openShop(g)).length; return n ? "" : "Rien à vendre ici."; });
  if(d.deed === "closet") return slow("J'ouvre le reste de ton armoire…", async function() {
    var life = L(g), raw = await makeCloset(life.source || sheet(g), g.kit, g.look.spots, moneyWords(g.purse), !adult(g) && /\b\d{1,2} ans/.test(life.about)); addCloset(g, raw); if(life.source && life.kit) { life.source += "\n" + raw; life.kit += "\n" + raw; saveLives(); } return "Ta garde-robe est complète."; });
  var line = deedSay(d.deed === "all" ? "wash" : d.deed, d.deed === "all" ? g.kit.filter(function(x) { return dirty(x) && reach(g, x) && x.at !== "worn"; }).map(bareName) : [d.piece.replace(/ \([^()]*\)$/, "")]);
  el("pInput").value = (el("pInput").value.trim() + " " + line).trim(); openPiece = ""; render(); showTab(small() ? "pTale" : "pWear"); el("pInput").focus(); note("Ajoute ce que tu veux, ou envoie tel quel.");
}
