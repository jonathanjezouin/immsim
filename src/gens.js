"use strict";
FILES.gens = "4.0.0";
// ───── Les gens ─────
// g.folk : ceux rencontrés en jeu ; g.ties : ce que chacun garde du héros. w va de -4 à 4 ; log : ce qui s'est passé, daté. Le héros sent où il en est, jamais un chiffre.
function folkOf(g) { return L(g).people.concat(g.folk); }
function dayOf(t) { return when(t).replace(/, [^,]*$/, ""); }
function tieWord(g, name, hero) {
  var w = (g.ties[name] || {w: 0}).w, me = hero || "", soft = /^[aeiouyh]/.test(norm(me)), of = me && (soft ? "d'" : "de ") + me, to = me && "à " + me;
  return !w ? "" : w <= -3 ? (me ? "ne pardonne pas " + to : "ne me pardonne pas") : w === -2 ? (me ? "en veut " + to : "m'en veut") : w === -1 ? (me ? "est sur ses gardes avec " + me : "est sur ses gardes avec moi") : w === 1 ? (me ? "voit " + me + " d'un meilleur œil" : "me voit d'un meilleur œil") : w === 2 ? (me ? "apprécie " + me : "m'apprécie") : (me ? "peut compter sur " + me + " et le sait" : "sait pouvoir compter sur moi");
}
// Un bien ne compte qu'une fois par demi-journée, un tort une fois toutes les deux heures : on ne gagne pas quelqu'un en répétant un geste.
function tie(g, name, w, what, always) {
  var x = g.ties[name] = g.ties[name] || {w: 0, log: []}, last = x.log.filter(function(y) { return Math.sign(y.w) === Math.sign(w); }).pop();
  if(last && !always && g.t - last.t < (w < 0 ? 2 : 10) * H) return false;
  x.w = Math.max(-4, Math.min(4, x.w + w)); x.log.push({t: g.t, w: w, what: short(what.replace(/[.\s]+$/, ""), 100)});
  while(x.log.length > 6) { var i = x.log.findIndex(function(y) { return !y.w; }); x.log.splice(Math.max(0, i), 1); }
  return true;
}
function named(name, text) { return new RegExp("(^|[^a-z0-9])" + norm(name).replace(/[^a-z0-9]+/g, "[^a-z0-9]+") + "($|[^a-z0-9])").test(norm(text)); }
// « Bruno » suffit pour « Bruno Valli », s'il est le seul à s'appeler ainsi.
var TITLES = /^(madame|monsieur|mademoiselle|docteur|professeur|maitre|mere|pere|frere|soeur|oncle|tante|dame|vieux|vieille|petite?|grande?|capitaine|sergent|patron|patronne)$/;
function byFirst(g, x, text) {
  var w = x.name.split(/\s+/), f = w[0]; if(w.length < 2 || f.length < 3 || !/^[A-ZÀ-Ý]/.test(f) || TITLES.test(norm(f)) || norm(L(g).name) === norm(f)) return false;
  return folkOf(g).filter(function(y) { return norm(y.name).split(" ")[0] === norm(f); }).length === 1 && new RegExp("(^|[^A-Za-zÀ-ÿ])" + f.replace(/[^A-Za-zÀ-ÿ-]/g, "") + "(?![A-Za-zÀ-ÿ])").test(text || "");
}
function present(g, text) { return folkOf(g).filter(function(x) { return named(x.name, text) || byFirst(g, x, text) || called(g, x, text); }).slice(0, 3); }
// « maman », « mon frère » : quelqu'un qu'on appelle par son lien, s'il est le seul à l'avoir.
var SAYKIN = {maman: "mere", papa: "pere", mamie: "grand-mere", papi: "grand-pere", tata: "tante", tonton: "oncle"}, KINWORD = /(?<![a-z-])(?:(?:grand|belle|beau|demi)-)?(?:mere|pere|soeur|frere|fils|fille|tante|oncle|mari|femme)(?![a-z-])/;
function kinOf(g, x) {
  var m = norm([x.name].concat(x.about.split(/[,;]/).slice(0, 3)).join(", ")).replace(/œ/g, "oe").replace(/\b(maman|papa|mamie|papi|tata|tonton)\b/, function(w) { return SAYKIN[w]; }).match(new RegExp("(" + KINWORD.source + ")(?: (?:de |d'|du )([a-z-]+))?"));
  return m && (!m[2] || /^(heros|heroine)$/.test(m[2]) || norm(L(g).full).split(" ").indexOf(m[2]) >= 0) ? m[1] : "";
}
function called(g, x, text) {
  var kin = kinOf(g, x); if(!kin || folkOf(g).some(function(y) { return y !== x && kinOf(g, y) === kin; })) return false;
  var said = norm(text).replace(/œ/g, "oe"), pet = Object.keys(SAYKIN).find(function(k) { return SAYKIN[k] === kin; });
  return !!pet && new RegExp("\\b" + pet + "\\b").test(said) || new RegExp("\\b(?:ma|mon|petite?|grande?) " + kin + "(?![a-z-])").test(said);
}
// ───── Le passé commun ─────
// g.pasts[nom] = {you: "tu" | "vous", call: surnom, voice: façon de parler, how: depuis quand, shared: [ce qu'ils ont vécu], open: ce qui n'est pas réglé, seen: dernière conversation}
// Sans lui, chacun parle au héros comme à un inconnu poli. Le conteur ne le reçoit que pour ceux de la scène.
var PASTCELLS = {surnom: "call", parle: "voice", connus: "how", suspens: "open"};
function pastLine(name, fresh) {
  return "PASSÉ : " + name + " | tu ou vous : comment cette personne s'adresse au héros | surnom : comment elle l'appelle, si ce n'est pas par son prénom, sinon rien | parle : sa façon de parler au héros dans la vie de tous les jours, reconnaissable mais jamais caricaturale, en moins de quinze mots : longueur des phrases, tournures, un mot à elle" + (fresh ? " | connus : par cette rencontre" : " | connus : depuis quand et comment | souvenir : un moment précis vécu à deux, avec un détail concret | souvenir : un autre moment, drôle, gênant ou raté | suspens : une chose jamais réglée ou jamais dite clairement entre eux, sinon rien");
}
function readPasts(text) {
  var out = {}, none = function(x) { return !x || /^(rien|aucune?|neant|non)\b/.test(norm(x)); };
  dropOwn(text || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").forEach(function(l) {
    var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/); if(!m || norm(m[1]) !== "passe") return;
    var c = m[2].split("|").map(function(x) { return x.trim().replace(/\s*\.$/, ""); }), name = c.shift(), x = {you: "", call: "", voice: "", how: "", shared: [], open: ""}, bare = []; if(!name || !c.length) return;
    c.forEach(function(y) {
      var k = y.match(/^([A-Za-zÀ-ÿ ]{4,14}?)\s*:\s*(.+)$/), key = k ? norm(k[1]) : "", say = k ? k[2] : y;
      if(PASTCELLS[key]) { if(!none(say)) x[PASTCELLS[key]] = short(say, key === "surnom" ? 30 : 150); }
      else if(/^souvenir/.test(key)) { if(!none(say) && x.shared.length < 8) x.shared.push(short(say, 180)); }
      else if(!x.you && /\b(tu|tutoie\w*|vous|vouvoie\w*)\b/.test(norm(y))) x.you = /\b(vous|vouvoie\w*)\b/.test(norm(k && /^tu ou vous$/.test(key) ? say : y)) ? "vous" : "tu";
      else bare.push(y);
    });
    // L'IA oublie souvent les mots « parle », « connus », « souvenir » : l'ordre des cases suffit alors.
    if(!x.voice && !x.how && !x.shared.length && bare.length) {
      if(bare[0].split(/\s+/).length <= 3) { var pet = bare.shift(); if(!none(pet)) x.call = short(pet, 30); }
      [["voice", 150], ["how", 150]].forEach(function(k) { var y = bare.shift(); if(!none(y)) x[k[0]] = short(y, k[1]); });
      if(bare.length > 2 || bare.length === 2 && none(bare[1])) { var last = bare.pop(); if(!none(last)) x.open = short(last, 150); }
      bare.forEach(function(y) { if(!none(y) && x.shared.length < 8) x.shared.push(short(y, 180)); });
    }
    if(x.you || x.voice || x.how || x.shared.length) out[name] = x;
  });
  return out;
}
function setPasts(g, made) {
  var n = 0; g.pasts = g.pasts || {};
  Object.keys(made).forEach(function(k) { var p = folkOf(g).find(function(x) { return norm(x.name) === norm(k); }) || folkOf(g).find(function(x) { return named(x.name, k) || named(k, x.name); }); if(!p) return; n++; g.pasts[p.name] = Object.assign({}, made[k], {seen: (g.pasts[p.name] || {}).seen}); });
  return n;
}
function cleanPasts(all) {
  var out = {}, s = function(x) { return typeof x === "string" ? x : ""; }; if(!all || typeof all !== "object" || Array.isArray(all)) return out;
  Object.keys(all).forEach(function(k) { var x = all[k]; if(!x || typeof x !== "object") return; out[k] = {you: s(x.you), call: s(x.call), voice: s(x.voice), how: s(x.how), shared: (Array.isArray(x.shared) ? x.shared : []).filter(function(y) { return typeof y === "string"; }), open: s(x.open)}; if(typeof x.seen === "number") out[k].seen = x.seen; });
  return out;
}
function pastText(g) { return folkOf(g).filter(function(p) { return g.pasts[p.name]; }).map(function(p) { var x = g.pasts[p.name]; return "PASSÉ : " + [p.name, x.you, x.call && "surnom : " + x.call, x.voice && "parle : " + x.voice, x.how && "connus : " + x.how].concat(x.shared.map(function(y) { return "souvenir : " + y; }), x.open && "suspens : " + x.open).filter(Boolean).join(" | "); }).join("\n"); }
function pastHtml(g, name) {
  var x = (g.pasts || {})[name]; if(!x || !(x.how || x.shared.length || x.open)) return "";
  return "<details><summary>Notre histoire</summary>" + (x.how ? "<p>On se connaît : " + esc(x.how) + ".</p>" : "") + (x.shared.length ? "<ul>" + x.shared.map(function(y) { return "<li>" + esc(y) + "</li>"; }).join("") + "</ul>" : "") + (x.open ? "<p>Entre nous, jamais réglé : " + esc(x.open) + ".</p>" : "") + "</details>";
}
function pastsAsk(life, people, more) {
  return "Tu prépares un récit de vie. Écris ce que le héros a déjà vécu avec chacune de ces personnes, et comment elle lui parle : leur histoire doit s'entendre dès la première conversation.\n\nHÉROS : " + life.full + ", " + life.who + ". " + life.about + " Traits : " + life.traits.join(", ") + ".\nCOMMENT ON PARLE ICI : " + life.talk + "\nPERSONNES :\n" + people.map(function(p) { return "- " + p.name + " : " + p.about + "."; }).join("\n") + (more ? "\nDEPUIS LE DÉBUT DU RÉCIT :\n" + more : "")
    + "\n\nReste fidèle à ce qui est dit. Des faits ordinaires et précis, qu'ils se rappellent tous les deux : un lieu, un objet, une phrase, jamais « de bons moments ». Rien de spectaculaire, aucun secret que le héros ignore. Quelqu'un qu'il connaît à peine a peu de souvenirs avec lui : écris alors rien. Les façons de parler sont toutes différentes, selon l'âge, le milieu et l'époque.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n" + people.map(function(p) { return pastLine(p.name); }).join("\n");
}
async function makePasts(life, people, more) {
  for(var i = 0; i < 2; i++) { var raw = (await ask(pastsAsk(life, people.slice(0, 8), more))).replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) { return l.replace(/^[\s\-•\d.)]*/, "").trim(); }).filter(function(l) { return /^pass[ée]\s*:/i.test(l); }).join("\n"); if(Object.keys(readPasts(raw)).length) return raw; }
  throw new Error("aucun passé lisible");
}
// Une partie d'avant la 3.19, ou un proche ajouté par le joueur, reçoit son histoire une fois.
async function learnPasts(g) {
  // Une fiche de la 3.19.0 ou 3.19.1, écrite mais mal lue, se relit sans rien redemander.
  var hollow = function(n) { var y = g.pasts[n]; return !y || !(y.voice || y.how || y.shared.length); }, told = readPasts(L(g).pasts || ""); Object.keys(told).forEach(function(n) { if(folkOf(g).some(function(x) { return named(x.name, n) && hollow(x.name); })) { var one = {}; one[n] = told[n]; setPasts(g, one); } });
  if(!L(g).source) return; var tried = g.pastTry = g.pastTry || {}, left = folkOf(g).filter(function(x) { return hollow(x.name) && !tried[x.name] && (x.met === undefined || x.mine); }).slice(0, 8); if(!left.length) return;
  left.forEach(function(x) { tried[x.name] = true; });
  try { setPasts(g, readPasts(await makePasts(L(g), left, g.memory))); } catch(e) { console.error(e); }
}
// Ce qu'ils viennent de vivre rejoint ce qu'ils avaient déjà : les deux premiers souvenirs restent, puis les derniers.
// L'IA date elle-même, et se trompe de jour : la date vient du jeu.
function undated(s) { return s.replace(/,?\s*(?:le |ce |hier )?(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?: \d{1,2}(?:er)?(?: (?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre))?(?: \d{4})?)?(?:,? (?:à|vers) \d{1,2} ?h(?:eures?)? ?\d{0,2})?(?=[\s.,;]|$)/gi, "").replace(/,? (?:à|vers) \d{1,2} ?h ?(?!00|15|30|45)\d{2}(?!\d)/g, "").replace(/\s*,? (?:à|vers) \d{1,2} ?h(?:eures?)? ?\d{0,2}(?=[.,;]|$)/g, "").trim(); }
function keepShared(g, name, text) {
  text = undated(text) || text;
  var x = g.pasts[name] = g.pasts[name] || {you: "", call: "", voice: "", how: "", shared: [], open: ""}; if(x.shared.some(function(y) { return alike(y, text); })) return;
  x.shared.push(dayOf(x.seen || g.t) + " : " + short(text, 160)); if(x.shared.length > 8) x.shared.splice(2, 1);
}
function talked(g) { return Object.keys(g.pasts).filter(function(n) { return g.pasts[n].seen > g.renewed; }).sort(function(a, b) { return g.pasts[b].seen - g.pasts[a].seen; }).slice(0, 3); }
// Les autres, croisés en passant : qui tutoie, qui vouvoie.
function address(g, close) { var by = function(w) { return folkOf(g).filter(function(x) { return close.indexOf(x.name) < 0 && ((g.pasts || {})[x.name] || {}).you === w; }).map(function(x) { return x.name; }).slice(0, 8).join(", "); }, tu = by("tu"), vous = by("vous"); return tu || vous ? "\nS'ils parlent au héros :" + (tu ? " lui disent « tu » : " + tu + "." : "") + (vous ? " lui disent « vous » : " + vous + "." : "") : ""; }
function pastNotes(g, names) {
  var rows = (names || []).filter(function(n) { return (g.pasts || {})[n]; }).slice(0, 3).map(function(n) {
    var x = g.pasts[n]; return "- " + n + " : " + [x.you ? "dit « " + x.you + " » à " + L(g).name : "", x.call ? "l'appelle « " + x.call + " »" : "", x.voice ? "parle ainsi : " + x.voice : "", x.how ? "se connaissent : " + x.how : "", x.shared.length ? "ont vécu ensemble : " + x.shared.join(" / ") : "", x.open ? "jamais réglé entre eux : " + x.open : ""].filter(Boolean).join(" ; ") + ".";
  });
  return rows.length ? "\n\nLEUR HISTOIRE, que tous deux connaissent :\n" + rows.join("\n") + "\nElle s'entend dans le ton, les sous-entendus, ce qu'on n'a plus besoin d'expliquer. De temps en temps, si le sujet s'y prête, un mot y fait allusion ; jamais un résumé, jamais deux fois la même allusion." : "";
}
// ───── Ce que chacun ressent au fond : on peut tenir à quelqu'un sans lui faire confiance ─────
// g.feel[nom] = {warm: affection, trust: confiance, esteem: estime, way: comment son affection se montre}, de −3 à 3. Cela bouge lentement ; g.ties garde ce qui s'est passé ces jours-ci.
var HEARTS = {warm: [[/hostil|hai|detest/, -3], [/froid|distant/, -1], [/profond|tres fort/, 3], [/reel|vrai|sincere/, 2], [/neutre|ordinaire/, 0]], trust: [[/aucun|nulle/, -3], [/fragile|faible|limite/, -1], [/enti|total/, 3], [/solide|bonne/, 2], [/ordinaire|neutre/, 0]], esteem: [[/mepris|aucun/, -3], [/faible|peu|basse/, -1], [/grand|haute/, 3], [/bonne|vrai/, 2], [/ordinaire|neutre/, 0]]}, FEELCELLS = {affection: "warm", confiance: "trust", estime: "esteem"};
function feelOf(g, name) {
  if(g.feel && g.feel[name]) return g.feel[name];
  var x = folkOf(g).find(function(y) { return y.name === name; }), kin = x && kinOf(g, x), n = x ? norm(x.about) : ""; return {warm: kin ? 2 : /\b(ami|amie|confidente?|compagn(?:on|e))\b/.test(n) ? 2 : 0, trust: kin || /\b(ami|amie|confidente?)\b/.test(n) ? 1 : 0, esteem: kin ? 1 : 0, way: ""};
}
// Un parent sévère reste un parent, sauf si la fiche dit la haine.
function readFeel(g, raw) {
  var out = {}; dropOwn(raw || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").forEach(function(l) {
    var m = l.match(/^[\s\-•\d.)]*attache\s*:\s*(.+)$/i); if(!m) return; var c = m[1].split("|").map(function(x) { return x.trim().replace(/\s*\.$/, ""); }), who = folkOf(g).find(function(x) { return named(x.name, c[0]) || named(c[0], x.name); }), x = {warm: null, trust: null, esteem: null, way: ""}; if(!who || c.length < 3) return;
    c.slice(1).forEach(function(y, i) {
      var k = y.match(/^([A-Za-zÀ-ÿ ]+?)\s*:\s*(.+)$/), key = k && FEELCELLS[norm(k[1])] || !k && ["warm", "trust", "esteem"][i], n = norm(k ? k[2] : y);
      if(key) { var hit = HEARTS[key].find(function(z) { return z[0].test(n); }); if(hit) x[key] = hit[1]; } else if(!/^(rien|aucune?)\b/.test(n)) x.way = short(k ? k[2] : y, 140);
    });
    if(x.warm === null) return; x.trust = x.trust || 0; x.esteem = x.esteem || 0;
    if(/^(pere|mere|grand-pere|grand-mere|frere|soeur|fils|fille)$/.test(kinOf(g, who)) && x.warm < 1 && !/\b(hait|deteste|renie|ne se parlent plus|brouille\w*|violent\w*|rejet\w*)\b/.test(norm(who.about + " " + ((g.pasts || {})[who.name] || {open: ""}).open))) x.warm = 1;
    out[who.name] = x;
  }); return out;
}
function feelAsk(g, people) {
  return "Tu prépares un récit de vie. Dis ce que chacune de ces personnes ressent au fond pour le héros, " + L(g).name + ".\n\nHÉROS : " + L(g).full + ", " + L(g).who + ". " + L(g).about + "\nPERSONNES :\n" + people.map(function(p) { var x = (g.pasts || {})[p.name] || {}; return "- " + p.name + " : " + p.about + (x.how ? ". Se connaissent : " + x.how : "") + (x.open ? ". Jamais réglé : " + x.open : "") + (x.voice ? ". Parle ainsi : " + x.voice : "") + "."; }).join("\n")
    + "\n\nCe sont trois choses différentes, qui vont rarement ensemble : un père peut tenir énormément à son enfant et douter de ses choix ; un collègue peut estimer quelqu'un sans l'aimer. Une façon de parler sèche ne dit rien de l'affection. Sauf si la fiche dit le contraire, un proche tient au héros.\n\nÉcris une ligne par personne, en français, sur ce modèle, sans rien d'autre :\nATTACHE : le nom | affection : hostile, froide, neutre, réelle ou profonde | confiance : aucune, fragile, ordinaire, solide ou entière | estime : mépris, faible, ordinaire, bonne ou grande | montre : à quoi le héros voit que cette personne tient à lui, un geste ou une habitude à elle, en moins de quinze mots, sinon rien";
}
async function learnFeel(g) {
  g.feel = g.feel || {}; if(!L(g).source) return; var tried = g.feelTry = g.feelTry || {}, left = folkOf(g).filter(function(x) { return !g.feel[x.name] && !tried[x.name] && (x.met === undefined || x.mine); }).slice(0, 8); if(!left.length) return;
  left.forEach(function(x) { tried[x.name] = true; });
  try { Object.assign(g.feel, readFeel(g, await ask(feelAsk(g, left)))); } catch(e) { console.error(e); }
}
function cleanFeel(all) { var out = {}, n = function(x) { return typeof x === "number" && isFinite(x) ? Math.max(-3, Math.min(3, x)) : 0; }; if(all && typeof all === "object" && !Array.isArray(all)) Object.keys(all).forEach(function(k) { var x = all[k]; if(x && typeof x === "object") out[k] = {warm: n(x.warm), trust: n(x.trust), esteem: n(x.esteem), way: typeof x.way === "string" ? x.way : ""}; }); return out; }
function feelMove(g, name, by) { g.feel = g.feel || {}; var x = g.feel[name] = Object.assign({}, feelOf(g, name)); Object.keys(by).forEach(function(k) { x[k] = Math.max(-3, Math.min(3, Math.round((x[k] + by[k]) * 100) / 100)); }); }
// Ce que quelqu'un est prêt à faire pour le héros : ce qui vient de se passer, et ce qu'il ressent au fond.
function favour(g, name, money) { var x = feelOf(g, name); return (g.ties[name] || {w: 0}).w + x.warm / 2 + (money ? x.trust : x.esteem) / 2; }
function feelStep(v) { return v <= -2 ? 0 : v <= -0.75 ? 1 : v < 0.75 ? 2 : v < 2.5 ? 3 : 4; }
function feelWords(g, name, me) {
  var x = feelOf(g, name); return [me ? ["ne m'aime pas", "garde ses distances", "", "tient à moi", "tient énormément à moi"][feelStep(x.warm)] : ["n'aime pas @", "garde ses distances avec @", "", "tient à @", "tient énormément à @"][feelStep(x.warm)],
    me ? ["ne me croit pas", "me fait peu confiance", "", "me fait confiance", "me confierait tout"][feelStep(x.trust)] : ["ne croit pas @", "fait peu confiance à @", "", "fait confiance à @", "confierait tout à @"][feelStep(x.trust)],
    me ? ["me méprise", "doute de ce que je vaux", "", "me respecte", "m'admire"][feelStep(x.esteem)] : ["méprise @", "doute de ce que vaut @", "", "respecte @", "admire @"][feelStep(x.esteem)]].filter(Boolean);
}
// Le ton vient de là, pas d'une étiquette : quelqu'un de bourru s'adoucit avec qui il aime.
function toneOf(g, name) {
  var x = feelOf(g, name), w = (g.ties[name] || {w: 0}).w, out = [];
  if(x.warm >= 0.75) out.push(w <= -2 ? "lui en veut en ce moment, comme on en veut à quelqu'un qu'on aime : c'est blessé, pas cruel" : x.warm >= 2.5 || w >= 2 ? "si sa façon de parler est rude ou réservée, elle s'adoucit nettement avec @ : on entend l'affection même quand cette personne gronde ou refuse" : "même bourrue ou pressée, cette personne laisse voir qu'elle tient à @, par une question, une taquinerie ou un détail pratique");
  else if(x.warm <= -0.75) out.push("reste polie et brève, sans chaleur ni méchanceté gratuite");
  if(x.warm >= 0.75 && x.trust <= -0.75) out.push("s'inquiète plus qu'elle ne reproche, et vérifie"); if(x.warm < 0.75 && x.esteem >= 0.75) out.push("lui parle avec respect, sans intimité");
  return out;
}
function feelNotes(g, names) {
  var rows = (names || []).slice(0, 3).map(function(n) { var words = feelWords(g, n), tone = toneOf(g, n), x = feelOf(g, n); return words.length || tone.length ? "- " + n + " " + (words.join(", ") || "connaît peu @") + (tone.length ? " ; " + tone.join(" ; ") : "") + (x.way && x.warm > 0 ? ". Le montre parfois ainsi : " + x.way : "") + "." : ""; }).filter(Boolean);
  return rows.length ? fill(L(g), "\n\nCE QU'ILS RESSENTENT AU FOND, à faire entendre dans le ton, jamais à dire ni à expliquer :\n" + rows.join("\n") + "\nPersonne n'est d'un seul bloc : ni sermon, ni sentence, ni formule cassante, sauf si ce qui se passe le justifie vraiment. Un reproche tient en une phrase, dite avec des mots de tous les jours, et la conversation passe à autre chose.") : "";
}
// Comment les gens parlent : une règle commune au début et à la suite.
var SPEECH = "- Les répliques sonnent comme à l'oral, dans ce milieu et à cette époque : on se coupe, on laisse en suspens, on dit « on » pour « nous », le « ne » saute souvent, les mots sont simples. On ne dit pas ses sentiments en phrases bien faites, on n'explique pas ce que l'autre sait déjà. Seul parle avec soin quelqu'un que son rang, son métier ou la situation y oblige. Deux personnes ne parlent pas pareil.\n";
// Est-on en pleine conversation ? Le héros parle, et quelqu'un est là ou au bout du fil.
var TALKS = /\b(dis|disons|reponds?|demande|raconte|parle|discute|explique|insiste|plaisante|avoue|ajoute|propose|annonce|salue|remercie|rassure|questionne|interroge|bavarde|appelle|telephone|accepte|refuse|acquiesce|taquine|confie|m'excuse)\b/;
// « Je m'isole pour appeler papa » : le joueur ouvre la conversation, il n'a encore rien dit. Le récit s'arrête au premier mot de l'autre.
var CALLS = /(?<![ms]')\br?appel(?:le|er)\b|\btelephoner? (?:a|au)\b|\b(?:passer?|donner?) un (?:coup de (?:fil|telephone)|appel) (?:a|au)\b|\b(?:compose|fais) (?:le|son) numero\b/, GOESTO = /\b(?:aborder?|m'approche de|m'approcher de|(?:vais|viens|aller|pars|file) (?:voir|trouver|retrouver|rejoindre)|rejoins|rejoindre|retrouver?|(?:frappe|toque|sonne)r? (?:chez|a la porte de))\b/;
function opensWith(g, text) {
  if(!text || /[«"“]|^\s*[—–-]\s/m.test(text)) return null;
  var bits = text.replace(/’/g, "'").split(/[.!?;\n]+| puis | ensuite | et (?=je |j'|lui |leur |on |nous |[a-zà-ÿ]+ avec )|, (?=je |j'|on |nous )/i).filter(function(x) { return x.trim(); }), last = bits[bits.length - 1] || "", n = norm(last), m = n.match(CALLS), call = !!m; m = m || n.match(GOESTO); if(!m) return null;
  var rest = n.slice(m.index + m[0].length), who = present(g, last)[0]; if(!who || /\b(pour|afin|sujet|propos|que|et|boire|manger|diner|dejeuner|voir un|pendant|toute?)\b|\bqu'/.test(rest) || /\b(?:ne|n') ?\S* ?(?:pas|plus)\b|\b(sans|avant de?|avant d') ?(?:r?appel|retrouv|rejoin)/.test(n) || WHOLE.test(n)) return null;
  var h = call && n.match(/\b(?:a|vers) (\d{1,2}) ?(?:h|heures?|:)(?: ?(\d{2}))?(?![a-z\d])/);
  return {who: who.name, call: call, at: h && Number(h[1]) < 24 ? Number(h[1]) * 60 + Number(h[2] || 0) : null};
}
function onlyOpened(p, d) { return !!p.opens && !d.long && /\b(pour|demand\w*|parler|annonc\w*|expliqu\w*|negoci\w*|discut\w*)\b/.test(norm(d.what)); }
function openFacts(g, p, text) {
  var x = p.opens; if(!x) return p.calling ? ["C'est @ qui appelle " + p.calling + ", et non l'inverse."] : [];
  return [(x.call ? "C'est @ qui appelle " + x.who + " : @ fait le numéro, cela sonne à l'autre bout, " + x.who + " décroche. Personne ne sonne chez @." : "@ va trouver " + x.who + " et se fait voir.") + " Le joueur n'a encore rien dit de ce que @ veut lui dire. La scène s'arrête dès que " + x.who + " a parlé pour la première fois : une ou deux phrases courtes, un salut ou une question. Le sujet n'est pas encore abordé : ni demande, ni réponse, ni somme, ni reproche, ni accord. @ dit au plus un bonjour."];
}
// Le conteur va souvent plus loin : on coupe après le premier mot de l'autre.
function saidByMe(x) { return /(?:^|[^a-z])(?:je|j')\s?(?:lui |leur )?(?:dis|demande|reponds|lance|souffle|murmure|glisse|ajoute|fais|lache|propose|bredouille|commence)\b[^?]*$/.test(norm(x).replace(/’/g, "'")); }
function openOnly(g, told, p) {
  if(!p.opens) return told; var x = p.opens, parts = told.split(/\n\n+/), one = folkOf(g).find(function(y) { return y.name === x.who; }), i = parts.findIndex(function(y) { return /^\s*[—–-]\s/.test(y) && !saidByMe(y) && !(one && present(g, y.replace(/,[^,]*$/, "")).some(function(z) { return z.name === x.who; }) && !/\b(?:dit|repond|fait|lance|demande|souffle|grogne)\b/.test(norm(y))); }); if(i < 0) return told;
  var said = parts[i].split(/(?<=[.!?…])\s+(?=[A-ZÀ-Ý—«])/), stop = said.findIndex(function(y, k) { return k > 0 && (/\d ?[€$£]|\b\d+ (?:euros?|balles)/.test(norm(digits(y))) || CASHWORD.test(norm(y))); }), ask = said.findIndex(function(y) { return /\?/.test(y); });
  return parts.slice(0, i).concat(said.slice(0, Math.min(3, stop > 0 ? stop : 3, ask >= 0 ? ask + 1 : 3)).join(" ")).join("\n\n");
}
function chatting(g, p, text) {
  if(p.sleep || p.wait || p.only || p.absent || p.later || p.opens || p.trip && !p.trip.after && !p.calling || p.min > 60) return false;
  var bare = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")); if(!p.aimed && !/[«"“]|^\s*[—–-]\s/m.test(text || "") && !TALKS.test(bare)) return false;
  return around(g).length > 0 || present(g, text).length > 0 || onLine(g).length > 0 && /[«"“]|^\s*[—–-]\s/m.test(text || "");
}
// Au bout du fil, tant que personne n'a raccroché.
function onLine(g) {
  var last = g.story.filter(function(x) { return !x.me; }).slice(-1)[0], t = last ? norm(last.text) : ""; if(!/\b(appel\w*|telephone|smartphone|decroche|combine|fil|ecouteur)\b/.test(t) || /\b(raccroch\w*|coupe l'appel|coupe la communication|met fin a l'appel)\b/.test(t.slice(-300).replace(/’/g, "'"))) return [];
  return folkOf(g).filter(function(x) { return (g.afar || []).indexOf(x.name) >= 0; });
}
// Un parent n'est pas « Nadia » dans la bouche de son enfant.
var MYKIN = {mere: "ma mère", pere: "mon père", "grand-mere": "ma grand-mère", "grand-pere": "mon grand-père"};
function kinNames(g) { var x = folkOf(g).map(function(y) { return {n: y.name, k: MYKIN[kinOf(g, y)]}; }).filter(function(y, i, all) { return y.k && all.filter(function(z) { return z.k === y.k; }).length < 2; }); return x.length ? "- Hors des répliques, @ dit " + x.map(function(y) { return "« " + y.k + " » et non « " + y.n + " »"; }).join(", ") + ".\n" : ""; }
// Les mots fétiches de chacun lassent s'ils reviennent à chaque réplique : on met de côté ceux des dernières scènes.
function tiredTics(g, names) {
  var last = g.story.slice(1).filter(function(x) { return !x.me; }).slice(-3).map(function(x) { return " " + norm(spoken(x.text).join(" ")).replace(/[^a-z0-9]+/g, " ") + " "; }), out = [];
  (names || []).forEach(function(n) { ((g.pasts[n] || {}).voice || "").split(".")[0].split(/[,;]/).forEach(function(w) { w = w.replace(/["«»]/g, "").trim(); var k = norm(w).replace(/[^a-z0-9]+/g, " ").trim(); if(k.length > 2 && k.split(" ").length < 4 && out.indexOf(w) < 0 && last.filter(function(t) { return t.indexOf(" " + k + " ") >= 0; }).length > 1) out.push(w); }); });
  return out;
}
// « je lui lance » à chaque scène s'entend : on change de verbe.
function varySay(told, g) {
  if(!g.story.filter(function(x) { return !x.me; }).slice(-2).some(function(x) { return /je lui lance/.test(x.text); })) return told; var i = g.n;
  return told.replace(/([?]?)(,? )je lui lance(?=[.,:\s])/g, function(m, q, s) { return q + s + (q ? "je demande" : ["je lui dis", "je dis"][i++ % 2]); });
}
// Le héros a-t-il ouvert la bouche ? Un hochement de tête inventé par le conteur n'engage à rien.
function speaks(text) { return /[«"“]|^\s*[—–-]\s/m.test(text || "") || TALKS.test(norm(text || "")) || REMOTE.test(norm(text || "")); }
// En pleine conversation, le conteur aime finir en faisant partir tout le monde. On s'arrête à la dernière réplique, sauf si le joueur prend congé.
var PARTS_WAYS = /\b(eloign\w*|disparait|s'en va|remets en (marche|route)|repren(ds|d) (ma|sa|la|mon|son) (route|marche|direction|chemin)|rentre chez|raccroche|(reste|suis) (de nouveau )?seule?|tourne les talons|se separe|repars?|pars|part vers|range (mon|le) telephone)\b/, BYES = /\b(au revoir|a plus|a tout a l'heure|a demain|a bientot|a tout'|salut|bye|ciao|bonne (soiree|nuit|journee)|(quitte|laisse|raccroche|pars|rentre|file|m'en vais|eloigne)|j'y vais)\b/;
function stay(told, p, text) {
  if(!p.talk || BYES.test(norm(text || "").replace(/’/g, "'"))) return told;
  var parts = told.split(/\n\n+/), last = -1; parts.forEach(function(x, i) { if(spoken(x).length) last = i; }); if(last < 0) return told;
  for(var i = last + 1; i < parts.length; i++) {
    var said = parts[i].split(/(?<=[.!?…])\s+/), k = said.findIndex(function(s) { return PARTS_WAYS.test(norm(s).replace(/’/g, "'")); }); if(k < 0) continue;
    var left = parts.slice(0, i).concat(k ? said.slice(0, k).join(" ") : []).join("\n\n"); return left.length < 40 ? told : left;
  }
  return told;
}
function peopleQuestions(g, scene, p) {
  if(p.sleep || p.wait) return [];
  var out = [], here = present(g, scene);
  here.forEach(function(x) {
    var soul = g.souls[x.name] || {};
    if(!p.only) out.push({key: "good:" + x.name, mine: true, q: "@ a-t-~il fait quelque chose de bon pour " + x.name + ", au-delà d'une politesse, d'une présence ou de son travail habituel" + (soul.ease ? ", ou ceci, qui touche beaucoup cette personne : " + soul.ease : "") + " ?"});
    if(!p.only) out.push({key: "bad:" + x.name, mine: true, q: "@ a-t-~il fait du tort à " + x.name + " (l'insulter, lui mentir et être découvert~e, le trahir, abîmer ce qui est à lui ; un refus poli ou une maladresse sans suite ne compte pas)" + (soul.hurt ? ", ou ceci, qui blesse beaucoup cette personne : " + soul.hurt : "") + " ?"});
    if(soul.hurt && p.harsh === x.name) out.push({key: "sore:" + x.name, mine: true, q: "@ a-t-~il fait ou dit à " + x.name + " une chose de ce genre : " + soul.hurt + " ?"});
    if(p.show && p.show.name === x.name) out.push({key: "shown:" + x.name, other: true, secret: true, q: "La scène laisse-t-elle voir, même discrètement, ceci du caractère de " + x.name + ", par un de ses gestes ou une de ses paroles : " + p.show.trait + " ?"});
  });
  if(here.length || p.meet || /[«"“]|^\s*[—–-]\s/m.test(scene)) out.push({key: "new", other: true, q: "Quelqu'un dont la scène donne le prénom ou le nom, et qui n'est pas dans cette liste (" + folkOf(g).map(function(x) { return x.name; }).join(", ") + "), parle-t-il ou agit-il avec @ ?"});
  if(/[«"“]|^\s*[—–-]\s/m.test(scene) || REMOTE.test(norm(scene))) out.push({key: "meet", q: MEETQ});
  return out.map(function(x) { x.q = fill(L(g), x.q); return x; });
}
// g.souls : ce qu'est chacun. traits : {name, shame, known} ; hurt, ease : ce qui le blesse, ce qui le touche ; clues : ce que le héros a remarqué, daté.
// D'un proche, le héros connaît tout sauf le trait dont il a honte. Des autres, il ne sait que ce qu'il a vu ou deviné.
var SOULKEYS = /^(caractere|apparence)$/, NATURES = ["patience", "orgueil", "humour", "jalousie", "franchise", "avarice", "timidité", "générosité", "rancune", "curiosité", "lâcheté", "tendresse"];
var MAXSOUL = 6; // traits par personne, sans compter ce qu'elle cache
var SHAMES = ["peur de ne pas suffire", "jalousie d'un proche", "peur d'être seul", "besoin d'être admiré", "honte de ses origines", "peur de vieillir", "envie de tout quitter", "peur du conflit"];
var KIN = /\b(s(oe|œ)ur|frere|jum(eau|elle)|mere|pere|parents?|fils|fille|enfant|grand|tante|oncle|cousine?|epou(x|se)|mari|femme|compagn(on|e)|conjointe?|fiancee?|ami|amie|confidente?|colocataire)\b/;
function readSouls(text) {
  var out = {};
  dropOwn(text || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").forEach(function(l) {
    var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/), k = m && norm(m[1]); if(!m || !SOULKEYS.test(k)) return;
    var c = m[2].split("|").map(function(x) { return x.trim().replace(/\s*\.$/, ""); }).filter(Boolean).map(function(x, i, all) { return k !== "apparence" ? x : /^[12][.,]\d{2}$/.test(x) ? x.replace(/[.,]/, " m ") : i && /^\d{2,3}([.,]\d+)?$/.test(x) && (cmIn(all[i - 1]) || /^[12][.,]\d{2}$/.test(all[i - 1])) ? x + " kg" : x; }), none = function(x) { return !x || /^(rien|aucune?|neant|non)\b/.test(norm(x)); }, name = c.shift(); if(!name || !c.length) return;
    var x = out[name] = out[name] || {}, take = function(re) { var i = c.findIndex(function(y) { return re.test(norm(y)); }); return i < 0 ? "" : short(c.splice(i, 1)[0].replace(/^[^:]{0,25}:\s*/, ""), 110); };
    if(k === "apparence") {
      var poise = norm(take(/^presence\b|^(effacee?|forte)$/) || take(/^ordinaire$/)), looks = norm(take(/^(beaute|charme)\b|^(ingrate?|ordinaire|agreable|frappante?|belle?|beau)$/));
      x.poise = /effac/.test(poise) ? "effacée" : /fort/.test(poise) ? "forte" : "ordinaire"; x.beauty = /ingrat/.test(looks) ? "ingrate" : /frappant|^belle?$|^beau$/.test(looks) ? "frappante" : /agreabl/.test(looks) ? "agréable" : "ordinaire";
      var bare = function(y) { return y.replace(/(?:taille|poids)\s*:\s*/gi, "").replace(/\b[12]\s?m(?:ètres?)?\s?\d{0,2}\b|\b[12][.,]\d{1,2}\s?m\b|\b\d{2,3}\s?cm\b|\b\d{1,3}(?:[.,]\d+)?\s?(?:kg|kilos?)\b/gi, "").replace(/^[\s,;]+|[\s,;]+$/g, "").replace(/\s*,(?:\s*,)+/g, ","); };
      x.cm = cmIn(c.join(" | ")); x.kg = kiloIn(c.join(" | ")); c = c.map(function(y) { return cmIn(y) || kiloIn(y) ? (bare(y).length > 14 ? bare(y) : "") : y; }).filter(Boolean); x.look = short(c[0] || "", 90); x.style = short((c[1] || "").replace(/^(s'habille|tenue)[^:]{0,20}:\s*/i, ""), 90);
    } else {
      var hid = c.some(function(y) { return /^(cache|honte|trait honteux)\b[^:]*:/.test(norm(y)); }), labels = {hurt: c.some(function(y) { return /^blesse\w*\b[^:]*:/.test(norm(y)); }), ease: c.some(function(y) { return /^touche\w*\b[^:]*:/.test(norm(y)); })}; x.shame = take(/^(cache|honte|trait honteux)\b[^:]*:/).toLowerCase(); x.hurt = take(/^blesse\w*\b[^:]*:/); x.ease = take(/^touche\w*\b[^:]*:/); ["shame", "hurt", "ease"].forEach(function(y) { x[y] = x[y].replace(/,?\s*(?:et qui (?:blesse|touche) cette personne.*|(?:plus qu'une autre, )?à l'infinitif.*|propre à cette personne.*)$/i, "").trim(); if(none(x[y])) x[y] = ""; });
      var tie = c.findIndex(function(y) { return /^(proche|connaissance|peu connue?)\b/.test(norm(y)); }); if(tie >= 0) x.close = /^proche/.test(norm(c.splice(tie, 1)[0]));
      x.traits = (c[0] || "").replace(/^traits?\s*:\s*/i, "").split(/[,;\/]| et /).map(function(y) { return short(y.trim().toLowerCase(), 40); }).filter(function(y) { return y && !none(y); }).slice(0, MAXSOUL);
      // L'IA oublie parfois les étiquettes : après les traits viennent ce qui blesse, puis ce qui touche.
      var bare = c.slice(1); if(!hid && !labels.hurt && !labels.ease && bare.length >= 3) { var sh = bare.shift(); x.shame = none(sh) ? "" : short(sh.toLowerCase(), 110); } ["hurt", "ease"].forEach(function(y) { if(!labels[y] && bare.length) { var z = bare.shift(); x[y] = none(z) ? "" : short(z, 110); } });
    }
  });
  return out;
}
// manual : écrit par le joueur, donc connu de lui ; « ? » garde ce que l'on ignore encore.
function setSouls(g, made, manual) {
  var n = 0;
  Object.keys(made).forEach(function(k) {
    var p = folkOf(g).find(function(x) { return norm(x.name) === norm(k); }) || folkOf(g).find(function(x) { return named(x.name, k) || named(k, x.name); }), x = made[k]; if(!p) return;
    var old = g.souls[p.name] || {look: "", style: "", poise: "ordinaire", beauty: "ordinaire", close: false, traits: [], hurt: "", ease: "", clues: [], locked: false}, s = g.souls[p.name] = Object.assign({}, old); n++;
    if(x.cm || x.kg) { var size = saneBody(x.cm || s.cm, x.kg || s.kg, ageIn(p.about), !!manual); s.cm = size.cm; s.kg = size.kg; }
    if(x.poise) { s.look = x.look; s.style = x.style; s.poise = x.poise; s.beauty = /\b(\d|1[0-7]) ans\b/.test(p.about) ? "ordinaire" : x.beauty; }
    if(!x.traits) return;
    s.close = (p.met === undefined || !!p.mine) && (!!x.close || (x.close === false ? /(^|, ?)(sa |son )?(petite? |grande? |demi-)?(s(oe|œ)ur|frere|mere|pere|epouse|epoux|mari|femme|compagn(on|e))( d[eu'][^,]*)?(,|$)/ : KIN).test(norm(p.about).split(" ; ")[0].split(",").slice(0, 3).join(",")));
    var dark = old.traits.filter(function(t) { return !t.known && !t.shame; }), veil = old.traits.find(function(t) { return t.shame; });
    s.traits = x.traits.map(function(t) { if(t === "?") return dark.shift(); var said = t.match(/^(.*?)\s*\((discret|net|marqu)[a-zà-ÿ]*\)$/), mark = said ? {discret: 1, net: 2, marqu: 3}[said[2]] : 0; if(said) t = said[1]; var was = old.traits.find(function(y) { return !y.shame && norm(y.name) === norm(t); }); var y = was ? Object.assign({}, was, {known: was.known || !!manual || s.close}) : {name: t, shame: false, known: !!manual || s.close}; if(mark) y.mark = mark; return y; }).filter(Boolean);
    if(x.shame === "?") { if(veil) s.traits.push(veil); } else if(x.shame && !s.traits.some(function(t) { return norm(t.name) === norm(x.shame); })) s.traits.push(veil && norm(veil.name) === norm(x.shame) ? veil : {name: x.shame, shame: true, known: !!manual});
    s.hurt = x.hurt === "?" ? old.hurt : x.hurt; s.ease = x.ease === "?" ? old.ease : x.ease;
    s.clues = old.clues.filter(function(y) { return s.traits.some(function(t) { return t.name === y.trait; }); }); delete s.choices;
  });
  return n;
}
function readable(s) { return s.close || s.traits.some(function(t) { return t.known; }); } // assez connu pour savoir ce qui le blesse ou le touche
function soulText(g, all) {
  return folkOf(g).filter(function(p) { return g.souls[p.name]; }).map(function(p) {
    var s = g.souls[p.name], open = s.traits.filter(function(t) { return !t.shame; }), veil = s.traits.find(function(t) { return t.shame; }), see = all || readable(s);
    return "APPARENCE : " + [p.name].concat(s.cm ? [cmText(s.cm), s.kg + " kg"] : [], [s.look || "rien", s.style || "rien", "présence " + s.poise, "beauté " + s.beauty]).join(" | ") + "\nCARACTÈRE : " + [p.name, s.close ? "proche" : "connaissance", open.map(function(t) { return all || t.known ? t.name + (t.mark ? " (" + MARKS[t.mark] + ")" : "") : "?"; }).join(", ") || "rien", "cache : " + (all ? (veil ? veil.name : "rien") : veil && veil.known ? veil.name : "?"), "blessé par : " + (see ? s.hurt || "rien" : "?"), "touché par : " + (see ? s.ease || "rien" : "?")].join(" | ");
  }).join("\n");
}
// kilos : pour l'écran ; le conteur n'a que la silhouette.
function soulLook(s, kilos, about) { var age = ageIn(about); return [s.cm ? cmText(s.cm) + (kilos ? ", " + s.kg + " kg" : "") + (age !== null && age < 18 ? "" : ", " + buildWord(s.cm, s.kg).replace("un peu fort de corps", "un peu d'embonpoint")) : "", s.look, s.style, s.poise === "ordinaire" ? "" : "présence " + s.poise, {ingrate: "un visage peu avantageux", "agréable": "un visage agréable", frappante: "une vraie beauté"}[s.beauty] || ""].filter(Boolean).join(" ; "); }
// Ce qu'en lit l'IA : ce que le héros sait, pour les lectures ; presque rien, pour le conteur.
function soulNote(g, name, teller) {
  var s = g.souls[name]; if(!s) return "";
  // Le conteur ne reçoit pas la liste des traits, voir soulFacts ; ni l'apparence de qui il vient déjà de montrer.
  if(teller) return g.story.filter(function(x) { return !x.me; }).slice(-3).some(function(x) { return named(name, x.text); }) ? "" : " Apparence : " + (soulLook(s, false, (folkOf(g).find(function(x) { return x.name === name; }) || {}).about) || "ordinaire") + ".";
  var known = s.traits.filter(function(t) { return t.known; }), tell = function(k, v) { return v ? " " + k + " : " + v + "." : ""; };
  return tell("Apparence", soulLook(s, false, (folkOf(g).find(function(x) { return x.name === name; }) || {}).about)) + tell("Caractère", known.map(function(t) { return t.name + (t.shame ? " (en a honte)" : ""); }).join(", ")) + (readable(s) ? tell("Blessé par ceci", s.hurt) + tell("Touché par ceci", s.ease) : "");
}
function soulAsk(life, people, about) {
  return "Tu prépares un récit de vie. Décris le caractère et l'apparence de chaque personne qui entoure le héros : des gens ordinaires, tous différents, ni parfaits ni méchants, sans rien d'extrême.\n\n" + (about || life.source || "").split("\n").filter(function(l) { return !/^(CONSTATS?|GÊNE|PLAISIR|EXCLURE|ÉVÈNEMENT|VÊTEMENT|RANGÉ|SOIN|GOÛT|MARQUE|MEUBLES|OBJET|ENDROIT|HABITUEL|FOULE)/.test(l); }).join("\n")
    + "\n\nReste fidèle à ce qui est déjà dit de chacun. Les traits, la taille, la corpulence, la présence et la beauté de chacun ont été tirés au sort : garde-les tels quels, et ne change que ce qui contredit la fiche. Un trait est un nom, comme patience ou humour, jamais un adjectif. Décris l'apparence sans flatter ni enlaidir.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n" + soulLines(people.map(function(p) { return p.name; }), people);
}
// Laissée libre, l'IA donne à tous les mêmes visages et le caractère de leur rôle. Le sort décide donc, l'IA habille.
var GIFTS = ["patience", "humour", "franchise", "générosité", "curiosité", "tendresse", "calme", "ténacité", "discrétion", "loyauté", "prudence", "gaieté", "bon sens", "indulgence", "minutie", "débrouillardise", "enthousiasme", "politesse", "rêverie", "sens pratique", "écoute", "pudeur", "fidélité", "légèreté", "sérieux", "modestie", "goût de l'ordre", "sociabilité", "réserve", "spontanéité", "douceur", "esprit d'équipe", "indépendance", "ponctualité"],
  FLAWS = ["impatience", "étourderie", "bouderie", "orgueil", "bavardage", "entêtement", "avarice", "désordre", "susceptibilité", "paresse", "indécision", "jalousie", "méfiance", "rancune", "manque de tact", "pessimisme", "curiosité mal placée", "maladresse", "timidité", "autorité", "mauvaise foi", "retard chronique", "vanité", "crédulité", "brusquerie", "distraction", "inquiétude", "nostalgie"],
  FACES = ["les cheveux", "les yeux", "le nez", "la bouche", "les mains", "le front", "la peau", "les sourcils", "le menton", "les oreilles", "la démarche", "la voix"];
function odds(table) { var r = rnd() * 100, k; for(k in table) if((r -= table[k]) < 0) return k; return k; }
function soulLines(names, people) {
  var gifts = few(GIFTS, GIFTS.length), flaws = few(FLAWS, FLAWS.length), faces = few(FACES, FACES.length);
  return names.map(function(n, i) {
    var age = ageIn(((people || [])[i] || {}).about), kid = age !== null && age < 18, three = few([gifts.pop(), gifts.pop(), flaws.pop()], 3);
    return "CARACTÈRE : " + n + " | proche (le héros connaît bien cette personne) ou connaissance | " + three.join(", ") + " | cache : " + (rnd() < 0.6 ? "un trait dont cette personne a honte et que le héros ignore, ordinaire et crédible, en 1 à 3 mots" : "rien") + " | blessé par : un acte ou une parole précise du héros, propre à cette personne | touché par : un acte précis du héros, propre à cette personne\nAPPARENCE : " + n
      + " | taille en mètres, " + odds({"plutôt petite": 25, moyenne: 50, "plutôt grande": 25}) + " pour son âge | poids en kg, " + (kid ? "normal pour son âge" : "corpulence " + odds({maigre: 5, mince: 25, moyenne: 38, "un peu ronde": 22, forte: 10})) + " | " + faces[i % faces.length] + ", en 2 à 5 mots neutres | sa façon de s'habiller, en peu de mots | présence " + odds({"effacée": 20, ordinaire: 62, forte: 18}) + " | beauté " + (kid ? "ordinaire" : odds({ingrate: 8, ordinaire: 60, "agréable": 25, frappante: 7}));
  }).join("\n");
}
// La force de chaque trait est tirée aussi : tout le monde n'a pas un trait qui saute aux yeux.
function markSouls(raw) {
  return (raw || "").split("\n").map(function(l) {
    if(!/^[\s\-•\d.)]*caract[eè]re\s*:/i.test(l)) return l; var c = l.split("|"), i = c.findIndex(function(x, k) { return k && !/^(proche|connaissance|peu connue?)\b/.test(norm(x).trim()); }); if(i < 0 || /:/.test(c[i].replace(/^\s*traits?\s*:/i, ""))) return l;
    c[i] = " " + c[i].split(/[,;\/]| et /).map(function(t) { t = t.trim(); return !t || /\)$/.test(t) ? t : t + " (" + MARKS[Number(odds({1: 45, 2: 37, 3: 18}))] + ")"; }).filter(Boolean).join(", ") + " "; return c.join("|");
  }).join("\n");
}
async function makeSouls(life, people, about) {
  for(var i = 0; i < 2; i++) { var raw = (await ask(soulAsk(life, people.slice(0, 8), about))).replace(/[*#@~{}[\]<>]/g, "").split("\n").filter(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:/); return m && SOULKEYS.test(norm(m[1])); }).map(function(l) { return l.replace(/^[\s\-•\d.)]*/, "").trim(); }).join("\n"), made = readSouls(raw); if(Object.keys(made).filter(function(k) { return made[k].traits && made[k].traits.length; }).length >= Math.min(2, people.length)) return markSouls(raw); }
  throw new Error("aucune ligne lisible");
}
// Un trait inconnu se laisse voir de temps en temps ; celui dont on a honte, plus rarement, sauf si le héros cherche à savoir.
var PRYING = /\b(cach\w*|secrets?|avou\w*|la verite|mens|mentir|qu'est-ce (que tu as|qui ne va pas|qui se passe)|dis-moi tout)\b/;
// Qui était là à la fin de la dernière scène : pas ceux dont on parle, ni ceux qu'on a quittés.
function around(g) {
  var last = g.story.filter(function(x) { return !x.me; }).slice(-1)[0], t = last ? norm(last.text) : ""; if(!t || /\bje (reste|suis|me retrouve) (de nouveau |enfin )?seule?\b|\bme voila seule?\b/.test(t.slice(-500))) return [];
  return present(g, last.text).filter(function(x) {
    if((g.afar || []).indexOf(x.name) >= 0) return false;
    var all = t.split(new RegExp("(?<![a-z0-9])" + norm(x.name).split(" ")[0].replace(/[^a-z0-9-]/g, "") + "(?![a-z0-9])")); if(all.length < 2) return true; // « mon frère », sans son prénom
    return all.slice(0, -1).some(function(y) { return !/(?:\b(?:a|de|chez|pour|par|sans|vers|quitte|laisse|contre|envers|avec|que|comme) |\bd'|\bqu')$/.test(y); });
  });
}
// « Je sors de chez Samuel » : il n'est plus là.
function leaves(x, text) { return new RegExp("\\b(?:sors|pars|quitte|reviens|viens|laisse|m'eloigne)\\b (?:de )?(?:chez )?" + norm(x.name).split(" ")[0].replace(/[^a-z0-9-]/g, "") + "(?![a-z0-9])").test(norm(text)); }
// Un trait n'a pas la même force chez chacun : 3, il se remarque ; 2, il se devine ; 1, il est discret. Sans précision, le premier de la fiche est le plus visible ; une honte se cache toujours.
var MARKS = ["", "discret", "net", "marqué"];
function markOf(s, t) { return t.shame ? 1 : t.mark || [3, 2][s.traits.filter(function(y) { return !y.shame; }).indexOf(t)] || 1; }
// Connaître quelqu'un prend du temps. n : signes vus ; h : heures passées ensemble ; d : jours depuis le premier signe ; gap : heures entre deux signes ; odds : chance qu'un signe passe.
var PACES = {3: {n: 2, h: 3, d: 0, gap: 0.75, odds: 0.3}, 2: {n: 3, h: 8, d: 1, gap: 5, odds: 0.15}, 1: {n: 4, h: 12, d: 4, gap: 16, odds: 0.08}};
function signs(s, trait) { return s.clues.filter(function(c) { return c.trait === trait; }); }
// Ce qui manque encore pour se prononcer sur un trait ; sure : pour le comprendre sans deviner, il en faut nettement plus.
function soulLacks(g, s, t, sure) {
  var need = PACES[markOf(s, t)], seen = signs(s, t.name), first = seen.length ? seen[0].t : g.t, more = sure ? 2 : 0, out = [], n = need.n + more - seen.length, h = Math.ceil(need.h * (sure ? 1.6 : 1) - (s.time || 0) / 60), d = Math.ceil(need.d * (sure ? 2 : 1) - (g.t - first) / DAY);
  if(n > 0) out.push(n === 1 ? "un autre signe" : n + " autres signes"); if(h > 0) out.push((h === 1 ? "une heure" : h + " heures") + " de plus ensemble"); if(d > 0) out.push(d === 1 ? "un jour de recul" : d + " jours de recul");
  return out;
}
function pickShow(g, p) {
  if(p.wait || p.sleep || p.only || p.harsh) return null; // blessé, on ne montre pas son meilleur côté
  var pry = PRYING.test(norm(p.said)), near = facedBy(g, p);
  for(var x of near) {
    var s = g.souls[x.name], dark = s ? s.traits.filter(function(t) { return !t.known; }) : [], veil = dark.find(function(y) { return y.shame; });
    if(pry && veil && rnd() < 0.75 && rested(g, s, veil, 3)) return {name: x.name, trait: veil.name, shame: true, mark: 1};
    dark = dark.sort(function(a, b) { return markOf(s, b) - markOf(s, a); });
    for(var t of dark) { var k = markOf(s, t); if(rested(g, s, t, PACES[k].gap) && rnd() < PACES[k].odds * (p.min >= 120 ? 1.5 : 1)) return {name: x.name, trait: t.name, shame: t.shame, mark: k}; }
  }
  return null;
}
function rested(g, s, t, gap) { var last = signs(s, t.name).pop(); return !last || g.t - last.t >= gap * H; }
// « 45 ans, cliente, hautaine, méprise la timidité du héros » : l'âge, le lien et les buts d'un côté ; de l'autre, l'adjectif et l'avis, que le conteur jouerait à chaque geste.
var OPINION = /^(?:(?:il|elle) )?(?:l'|le |la )?(?:admire|meprise|adore|aime|deteste|envie|jalouse|voit|trouve|considere|juge|craint|respecte|s'inquiete|s'agace|pense|croit|doute|se mefie|apprecie|prend)\b/;
function plainAbout(about) {
  var out = {fact: [], view: []}; (about || "").split(/\s*[,;]\s*/).filter(Boolean).forEach(function(c, i) { var n = norm(c); if(OPINION.test(n)) out.view.push(c); else if(KIN.test(n) || !(i && /^[a-z-]+ et [a-z-]+$/.test(n)) && (i < 2 || /[\s'’-]/.test(c))) out.fact.push(c); });
  return {fact: out.fact.join(", "), view: out.view.join(", ")};
}
// Avec qui le héros est aux prises : nommé par le joueur, sinon par l'attente, sinon la dernière personne de la scène d'avant.
function facedBy(g, p) {
  var duty = g.duties.find(function(d) { return d.id === p.duty; }), last = g.story.filter(function(x) { return !x.me; }).slice(-1)[0], near = present(g, [p.said, p.stake].join(" ")).filter(function(x) { return !leaves(x, p.said || ""); });
  if(!near.length && duty) near = present(g, duty.what);
  if(!near.length && !p.trip && last) near = around(g).sort(function(a, b) { return norm(last.text).lastIndexOf(norm(b.name)) - norm(last.text).lastIndexOf(norm(a.name)); }).slice(0, 1);
  if(!near.length && !p.trip) near = onLine(g).slice(0, 1);
  return near;
}
// Le caractère oriente ce que quelqu'un choisit, et seulement quand il y a quelque chose à choisir. Le reste du temps, le conteur n'en sait rien : il le jouerait à chaque geste.
function soulFacts(g, p) {
  if(p.sleep || p.wait) return [];
  var out = [], near = facedBy(g, p).filter(function(x) { return g.souls[x.name] && p.absent !== x.name; }), x = near[0], s = x && g.souls[x.name], said = (p.said || "") + " " + (p.stake || "");
  if(s && (p.roll || p.harsh === x.name)) {
    var deep = s.traits.filter(function(t) { return !t.shame; }).sort(function(a, b) { return markOf(s, b) - markOf(s, a); }).slice(0, 2).map(function(t) { return t.name; });
    if(deep.length) out.push("Fond de " + x.name + " : " + deep.join(", ") + ". Cela joue un peu sur ce que cette personne accepte, refuse ou préfère ici, jamais sur ses gestes, son ton ou sa façon de parler. Ne le nomme pas.");
    var view = plainAbout(x.about).view; if(view) out.push("Ce que " + x.name + " pense du héros au fond, sans le dire : " + view + ".");
  }
  if(s && s.hurt && (p.harsh === x.name || sameMatter(said, s.hurt))) out.push("Point sensible de " + x.name + ", seulement si le joueur y touche vraiment : " + s.hurt + ".");
  if(s && s.ease && !p.harsh && sameMatter(said, s.ease)) out.push("Ceci touche " + x.name + ", si le joueur le fait vraiment : " + s.ease + ". Un mot ou un silence suffit à le montrer.");
  if(p.show) out.push("Si " + p.show.name + " est là et si la situation s'y prête, une seule chose que cette personne choisit, dit ou laisse de côté peut venir de ceci : " + p.show.trait + ". " + (p.show.shame ? "Elle en a honte : à peine une réponse à côté ou un sujet changé, sans trouble visible. " : p.show.mark < 3 ? "C'est presque invisible. " : "") + "Comme dans la vie, cela passe vite et pourrait s'expliquer autrement : ni nommé, ni souligné, ni accompagné d'un geste nerveux.");
  else if(x || present(g, said).length) out.push("Rien dans cette scène ne fait remarquer le caractère de quelqu'un : des réactions simples, à la mesure de ce qui se passe.");
  return out;
}
// L'indice dont on parle : celui sur lequel on peut déjà se prononcer, sinon le dernier.
function openClue(g, name) {
  var s = g.souls[name]; if(!s) return null; var dark = s.clues.filter(function(c) { return s.traits.some(function(t) { return t.name === c.trait && !t.known; }); }).reverse();
  return dark.find(function(c) { return !clueLacks(g, name, c).length; }) || dark[0] || null;
}
function clueLacks(g, name, c) { var s = g.souls[name]; return soulLacks(g, s, s.traits.find(function(t) { return t.name === c.trait; })); }
function soulChoices(g, name) {
  var s = g.souls[name], c = openClue(g, name); if(!c) return [];
  if(!s.choices || s.choices.indexOf(c.trait) < 0) {
    // Les fausses réponses sont du même genre que la vraie : une honte parmi des hontes.
    var veil = s.traits.some(function(t) { return t.shame && t.name === c.trait; }), mine = s.traits.map(function(t) { return norm(t.name); }), pool = (veil ? SHAMES : Object.keys(g.souls).reduce(function(all, k) { return all.concat(g.souls[k].traits.filter(function(t) { return !t.shame; }).map(function(t) { return t.name; })); }, []).concat(NATURES)).filter(function(t, i, all) { return mine.indexOf(norm(t)) < 0 && all.findIndex(function(y) { return norm(y) === norm(t); }) === i; });
    // Un trait tiré d'une liste du joueur se cache parmi ceux de cette liste, sinon il se reconnaîtrait.
    var from = few(((s.traits.find(function(t) { return t.name === c.trait; }) || {}).pool || []).filter(function(t) { return mine.indexOf(norm(t)) < 0; }), 3), near = from.map(norm);
    s.choices = from.concat(few(pool.filter(function(t) { return near.indexOf(norm(t)) < 0; }), 3 - from.length)); s.choices.splice(die(4) - 1, 0, c.trait);
  }
  return s.choices;
}
function learn(g, name, trait) { var s = g.souls[name], t = s.traits.find(function(y) { return y.name === trait; }); t.known = true; s.locked = false; delete s.choices; addLine(g, {key: "learn:" + name, what: (t.shame ? "Je sais ce que cache " : "Je comprends mieux ") + name, w: 3, life: "fade"}); }
function soulGuess(g, name, pick) {
  var s = g.souls[name], c = openClue(g, name); if(!c || s.locked) return false;
  if(clueLacks(g, name, c).length) return false;
  if(pick !== c.trait) { s.locked = true; return false; }
  learn(g, name, c.trait); return true;
}
// Le nom d'une personne nouvelle : il est dans la scène, avec une majuscule, et ce n'est ni un proche déjà connu ni « Papa ».
function newName(g, who, scene) {
  var n = (who || "").replace(/\(.*$|[*"«»]/g, "").split(/[,;/]/)[0].trim();
  if(!/^[A-ZÀ-ÝŒ]/.test(n) || n.length > 30 || scene.indexOf(n) < 0 || /^\s*[[\]{}<>|_\\]/.test(scene.slice(scene.indexOf(n) + n.length)) || isHero(g, n)) return ""; // « Pallie[]m'exécute » : un raté de l'IA, pas une personne
  if(/^(le|la|un|une|mon|ma|son|sa) [a-zà-ÿœ]/.test(n.charAt(0).toLowerCase() + n.slice(1)) || /^(papa|maman|pere|mere|grand|mamie|papi|tonton|tata|oncle|tante|monsieur|madame|mademoiselle|docteur|personne|aucune?|un|une|le|la|les|l'|il|elle|on|quelqu)( ?$|'| (homme|femme|inconnue?|voix|enfant|mere|pere)\b|-(pere|mere)$)/.test(norm(n))) return "";
  var words = norm(n).split(/[^a-z0-9]+/).filter(function(w) { return w.length > 2; });
  return !words.length || folkOf(g).some(function(x) { return norm(x.name).split(/[^a-z0-9]+/).some(function(w) { return w.length > 2 && words.indexOf(w) >= 0; }); }) ? "" : n;
}
// Ce que la fiche dit déjà de quelqu'un qui n'est pas dans la liste des proches : ce n'est pas un inconnu.
function knownOf(g, name) { return ((L(g).about || "") + " " + (L(g).phrase || "")).split(/(?<=[.!?])\s+/).filter(function(x) { return named(name, x); }).join(" "); }
function whoPrompt(g, scene, name) {
  var known = knownOf(g, name);
  return "Lis la scène, puis présente " + name + ", que " + L(g).name + (known ? " connaît déjà" : " vient de rencontrer") + " (« je » dans la scène)." + (known ? "\n\nDÉJÀ SU, à respecter à la lettre, lien et âge compris : " + known : "") + "\n\nLIEU ET MONDE : " + g.place + ". " + L(g).talk + "\n\nSCÈNE :\n" + scene + "\n\nÉcris seulement ces quatre lignes, en français, sans rien d'autre :\nQUI : âge approximatif, " + (known ? "son lien avec le héros, " : "") + "ce que cette personne fait dans la vie, ce qu'elle veut, en moins de trente mots, sans dire son caractère\n" + soulLines([name]) + "\n" + pastLine(name, !known) + "\nLes traits, la corpulence, la présence et la beauté ont été tirés au sort : garde-les, sauf si la scène les contredit. Reste fidèle à la scène ; ce qu'elle ne dit pas, choisis-le ordinaire et crédible.";
}
function readWho(raw, name) {
  var lines = dropEnglish(raw || "").replace(/[*#@~{}[\]|]/g, "").split("\n").map(function(x) { return x.trim(); }).filter(Boolean), m = lines.find(function(x) { return /^qui\s*:/i.test(x); }) || lines[0] || "";
  return short(m.replace(/^qui\s*:\s*/i, "").replace(new RegExp("^" + name.replace(/[^A-Za-zÀ-ÿ ]/g, ".") + "\\s*[,:]?\\s*"), "").replace(/^est (un |une )?/, "").replace(/\.$/, ""), 220);
}
function meet(g, name, about) {
  if(!name || folkOf(g).some(function(x) { return norm(x.name) === norm(name); })) return false;
  // Au-delà de douze, on perd de vue la rencontre qui a le moins compté.
  if(g.folk.length >= 12) { var worth = function(x) { var y = g.ties[x.name]; return y ? Math.abs(y.w) * 10 + y.log.length : 0; }; dropFolk(g, g.folk.slice().sort(function(a, b) { return worth(a) - worth(b); })[0].name); }
  g.folk.push({name: name, about: about || "rencontre récente", met: g.t}); g.metAt = g.t; if(g.spots && g.map && !g.map.road) g.spots[name] = {live: "", home: "", at: herePlace(g).home ? [] : [{where: g.map.here, days: null, span: null}]}; return true;
}
function dropFolk(g, name) { g.folk = g.folk.filter(function(x) { return x.name !== name; }); delete g.ties[name]; delete g.bonds[name]; delete g.souls[name]; if(g.feel) delete g.feel[name]; if(g.like) delete g.like[name]; if(g.pasts) delete g.pasts[name]; if(g.spots) delete g.spots[name]; }
// kept, lost : les attentes tenues ou manquées pendant ce tour. Ce qui porte le nom de quelqu'un le concerne.
function applyPeople(g, p, got, say, kept, lost, born, met, told) {
  // Le temps passé avec quelqu'un, éveillé et au même endroit.
  if(!p.sleep) present(g, told || "").forEach(function(x) { var s = g.souls[x.name]; if(s && p.absent !== x.name && (g.afar || []).indexOf(x.name) < 0) s.time = (s.time || 0) + Math.max(0, Math.min(240, (p.to - p.from) / M)); });
  if(p.talk) present(g, told || "").forEach(function(x) { if(p.absent !== x.name) (g.pasts[x.name] = g.pasts[x.name] || {you: "", call: "", voice: "", how: "", shared: [], open: ""}).seen = g.t; });
  // Une vraie conversation sans heurt, une fois par jour, rapproche un peu : c'est ainsi qu'un grincheux s'adoucit.
  if(p.talk && !p.harsh) present(g, told || "").forEach(function(x) { var day = midnight(g.t); g.talkDay = g.talkDay || {}; if(p.absent === x.name || g.talkDay[x.name] === day || ["bad:", "sore:", "line:hurt:"].some(function(k) { return got[k + x.name] && got[k + x.name].ok === "oui"; })) return; g.talkDay[x.name] = day; if(feelOf(g, x.name).warm < 2.5) feelMove(g, x.name, {warm: 0.1}); });
  var yes = function(k) { return got[k] && got[k].ok === "oui"; }, note = function(name, w, what, always) { if(tie(g, name, w, what, always) && w) { if(w < 0) feelMove(g, name, /^manqué/.test(what) ? {trust: -0.5} : {warm: 0.25 * w, trust: w < -1 ? -0.5 : 0}); say("souvenir, " + name + " : " + (w > 0 ? "+" : "") + w + ", " + what); } };
  if(met && meet(g, met.name, met.about) && (setSouls(g, readSouls(met.raw)), setPasts(g, readPasts(met.raw)), true)) say("rencontre : " + met.name + ", " + met.about);
  var failed = /^(raté|désastre|impossible)$/.test(p.result), act = p.stake + (failed ? " (raté)" : "");
  folkOf(g).forEach(function(x) {
    if(p.absent === x.name) return; // un geste dans le vide ne touche personne
    var n = x.name, about = function(k) { return named(n, p.stake || "") ? act : "« " + got[k].quote + " »"; };
    // Ce qui touche au plus sensible, ou veut faire mal, compte à chaque fois.
    var sore = yes("sore:" + n), struck = p.harsh === n && !p.wait && !p.cut; if(struck || sore) { var from = ["sore:" + n, "bad:" + n, "hurt"].find(yes); return note(n, sore || born === n ? -2 : -1, from ? about(from) : act, true); }
    if(born === n) return note(n, p.roll && failed ? -1 : -2, about("hurt"));
    if(yes("line:hurt:" + n) && !p.harsh) return;
    if(yes("bad:" + n) || yes("hurt") && personName(g, got.hurt.who) === n) return note(n, -1, about(yes("bad:" + n) ? "bad:" + n : "hurt"));
    var gone = lost.find(function(d) { return named(n, d.what) || byFirst(g, x, d.what); }), done = kept.find(function(d) { return named(n, d.what) || byFirst(g, x, d.what); });
    if(gone) return note(n, -1, "manqué : " + gone.what);
    if(done) { feelMove(g, n, {trust: 0.25}); return note(n, 1, done.what); }
    if(p.roll && p.result === "réussi" && named(n, p.stake || "")) feelMove(g, n, {esteem: 0.25});
    if(!failed && yes("good:" + n)) return feelMove(g, n, {warm: 0.25}), note(n, 1, about("good:" + n));
    if(yes("kind") && personName(g, got.kind.who) === n) note(n, 0, "« " + got.kind.quote + " »");
  });
  var seen = p.show && yes("shown:" + p.show.name) && g.souls[p.show.name], trait = seen && seen.traits.find(function(t) { return t.name === p.show.trait && !t.known; });
  if(trait) {
    seen.clues = seen.clues.concat({trait: trait.name, text: short(got["shown:" + p.show.name].quote, 140), t: g.t}).slice(-24); seen.locked = false; say("indice, " + p.show.name + " : " + seen.clues.slice(-1)[0].text);
    if(!soulLacks(g, seen, trait, true).length) { learn(g, p.show.name, trait.name); say("compris, " + p.show.name + " : " + trait.name); } // à force de fréquenter quelqu'un
  }
  // Une petite froideur passe avec les jours ; une vraie rancune, non.
  if(p.sleep) Object.keys(g.ties).forEach(function(n) { var x = g.ties[n], last = x.log.length ? x.log[x.log.length - 1].t : g.t; if(x.w < 0 && x.w > -3 && g.t - Math.max(last, x.eased || -Infinity) >= 3 * DAY) { x.w++; x.eased = g.t; } });
}

// ── Changer le nom de quelqu'un : partout, dans la fiche comme dans ce qui a été vécu.
function nameSwap(from, to, keep) {
  var a = from.split(/\s+/), b = to.split(/\s+/), map = {}, titled = TITLES.test(norm(a[0])), vow = function(x) { return /^([aeiouh]|y[^aeiou])/.test(norm(x)); }; map[from] = to;
  if(a.length > 1) { if(!titled && /^[A-ZÀ-Ý]/.test(a[0]) && a[0].length > 2) map[a[0]] = b[0]; var z = a[a.length - 1]; if(/^[A-ZÀ-Ý]/.test(z) && z.length > 2 && !keep.some(function(k) { return norm(k).split(/\s+/).indexOf(norm(z)) >= 0; }) && (titled || b.length > 1)) map[z] = b[b.length - 1]; }
  var list = Object.keys(map).sort(function(x, y) { return y.length - x.length; }).map(function(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); });
  var re = new RegExp("(?:(?<![A-Za-zÀ-ÿ])([Dd]e |[Dd]['’]|[Qq]ue |[Qq]u['’])|(?<![A-Za-zÀ-ÿ-]))(" + list.join("|") + ")(?![A-Za-zÀ-ÿ]|-[A-ZÀ-Ý])", "g");
  return function(s) { return s.replace(re, function(_, pre, n) { var x = map[n]; if(!pre || vow(n) === vow(x)) return (pre || "") + x; var head = pre.replace(/(e |['’])$/, ""); return head + (vow(x) ? "'" : "e ") + x; }); };
}
function renameFolk(g, from, to) {
  to = short((to || "").replace(/[^A-Za-zÀ-ÿœŒ' ’-]/g, "").replace(/\s+/g, " ").trim(), 30); if(to.length < 2) return "Écris un nom.";
  to = to.charAt(0).toUpperCase() + to.slice(1); if(to === from) return "C'est déjà son nom.";
  var life = L(g), first = function(n) { return norm(n).split(" ")[0]; }, others = folkOf(g).filter(function(x) { return x.name !== from; }).map(function(x) { return x.name; }), base = life.people.some(function(x) { return x.name === from; });
  if(isHero(g, to) || first(to) === first(life.full)) return "C'est ton propre prénom."; if(others.some(function(n) { return norm(n) === norm(to) || first(n) === first(to) && !TITLES.test(first(n)); })) return "Quelqu'un porte déjà ce prénom.";
  if(base && !life.source) return "Le nom de cette personne fait partie de l'histoire de départ.";
  var swap = nameSwap(from, to, others.concat(life.full)), deep = function(x) { if(typeof x === "string") return swap(x); if(Array.isArray(x)) return x.map(deep); if(!x || typeof x !== "object") return x; var o = {}; Object.keys(x).forEach(function(k) { o[swap(k)] = deep(x[k]); }); return o; };
  if(life.source) { var made = readLife(life.id, swap(life.source), swap(life.opening || "")); if(made.missing.length || base && !made.life.people.some(function(x) { return x.name === to; })) return "Ce nom ne passe pas dans la fiche."; LIVES[LIVES.indexOf(life)] = made.life; }
  g.last = null; var next = deep(g); Object.keys(g).forEach(function(k) { delete g[k]; }); Object.assign(g, next); return "";
}
