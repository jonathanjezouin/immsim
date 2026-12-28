"use strict";
FILES.trouble = "3.20.1";
// ───── Les états qui changent le héros : ce qu'il prend, le manque de sommeil ─────
// L'IA dit ce qu'une chose fait, avec les mots de EFFECTS ; l'app en tire les conséquences. Aucune substance n'est connue d'avance.
// g.hazes = [{name, force 0,5 à 4, fx: [effets], on, end, after, peak}]
var EFFECTS = {
  "désinhibe": ["la langue plus libre", "des mots et des gestes que d'habitude on retient", "plus rien ne retient les mots ni les gestes"],
  "ralentit": ["les gestes un peu flous", "les gestes et les idées en retard, l'équilibre incertain", "à peine capable de tenir debout, les mots s'emmêlent"],
  "endort": ["les paupières lourdes", "une lutte pour rester éveillé~e, des bouts de scène échappent", "le sommeil qui gagne sur place"],
  "excite": ["le cœur plus vite", "impossible de tenir en place, trop de paroles, de l'impatience", "impossible de s'arrêter ou de se taire"],
  "déforme": ["les sens un peu décalés", "les sons, les distances ou les visages faussés", "des choses perçues qui ne sont pas là"],
  "angoisse": ["une inquiétude sans raison", "l'impression que tout observe et menace", "la panique"],
  "euphorise": ["une chaleur agréable", "tout paraît simple et drôle", "l'impression de pouvoir tout faire"],
  "soulage": ["les douleurs plus loin", "le corps presque absent", "plus rien ne se sent, même ce qui devrait alerter"],
  "éveille": ["l'esprit plus net", "bien éveillé~e, les mains un peu nerveuses", "trop éveillé~e pour dormir"]};
var FORCES = ["", "un peu", "nettement", "fortement", "trop"];
function hazeAsk() {
  return "TROUBLE : seulement si, dans cette action, @ avale, respire ou reçoit vraiment une chose qui change son état (alcool, drogue, remède, café fort), son nom en 1 à 3 mots ; sinon rien. Jamais un repas ni du tabac | un peu, nettement ou beaucoup, selon la quantité pour ~lui | un à quatre effets, parmi : " + Object.keys(EFFECTS).join(", ") + " | minutes avant de le sentir | heures que cela dure | ce que @ sentira quand cela retombera, à la première personne, en moins de huit mots, ou rien\n";
}
function readDose(raw, text) {
  var c = (raw || "").split("|").map(function(x) { return x.trim().replace(/\.$/, ""); }), n = norm((text || "").replace(/«[^»]*»/g, " ")).replace(/’/g, "'"), num = function(s, or) { var m = (s || "").match(/\d+(?:[.,]\d+)?/); return m ? Number(m[0].replace(",", ".")) : or; };
  if(!c[0] || c.length < 3 || /^(rien|aucune?|non|0)\b/.test(norm(c[0]))) return null;
  if(/\b(refuse|repousse|sans (boire|prendre|toucher)|(ne|n')\s?(bois|prends|touche|avale|fume)|au lieu de (boire|prendre))\b/.test(n)) return null;
  // Servir un verre à quelqu'un n'est pas le boire.
  if(/\b(?<!me )(sers|servir|verse|verser|prepare|preparer|offre|offrir|tends|tendre|apporte|apporter)\b/.test(n) && !/\b(bois|boire|avale\w*|prends|prendre|goute\w*|sirote\w*|fume\w*|trinque\w*|vide|termine|finis|gorgees?|me (sers|verse|prepare)|m'en)\b/.test(n)) return null;
  var fx = Object.keys(EFFECTS).filter(function(k) { return norm(c[2]).indexOf(norm(k)) >= 0; }).slice(0, 4), wait = num(c[3], 15); if(!fx.length) return null;
  if(/\d\s*h(eures?)?\b/.test(norm(c[3]))) wait *= 60; var mild = fx.length === 1 && fx[0] === "éveille"; // ce qui tient seulement éveillé n'assomme pas et ne dure pas deux jours
  return {name: short(c[0], 40), force: /beaucoup|fortement|trop/.test(norm(c[1])) ? (mild ? 2 : 3) : /nettement/.test(norm(c[1])) ? 2 : 1, fx: fx, wait: Math.max(1, Math.min(240, wait)), hours: Math.max(0.5, Math.min(mild ? 8 : 24, num(c[4], 4))), after: !c[5] || /^(rien|aucun)/.test(norm(c[5])) ? "" : short(c[5], 70)};
}
function hazeForce(h, t) { return t < h.on || t >= h.end ? 0 : h.force * (1 - (t - h.on) / (h.end - h.on)); }
// Le manque de sommeil est un trouble comme un autre, tiré des heures de veille.
function awakeFor(g, t) { var from = g.woke !== undefined ? g.woke : g.turns && g.turns[0] ? g.turns[0].at : t; return (t - from) / H; }
function stateOf(g, t, dose) {
  var sum = {}, names = [], up = awakeFor(g, t), add = function(k, v) { sum[k] = (sum[k] || 0) + v; };
  (g.hazes || []).concat(dose || []).forEach(function(h) { var v = hazeForce(h, t); if(v < 0.3) return; if(names.indexOf(h.name) < 0) names.push(h.name); h.fx.forEach(function(k) { add(k, v); }); });
  var tired = up >= 34 ? 3 : up >= 26 ? 2 : up >= 20 ? 1 : 0; if(tired) { add("endort", tired); if(tired > 1) add("ralentit", tired - 1); names.push("manque de sommeil"); }
  if(sum["éveille"] && sum.endort) sum.endort = Math.max(0, sum.endort - sum["éveille"]);
  var fx = {}, top = 0; Object.keys(sum).forEach(function(k) { var v = Math.min(3, Math.round(sum[k])); if(v) { fx[k] = v; top = Math.max(top, v); } });
  return {fx: fx, top: top, names: names, tired: tired, load: Math.max.apply(null, [0].concat(Object.keys(sum).map(function(k) { return sum[k]; })))};
}
function stateWords(g, s) { return Object.keys(s.fx).sort(function(a, b) { return s.fx[b] - s.fx[a]; }).slice(0, 4).map(function(k) { return fill(L(g), EFFECTS[k][s.fx[k] - 1]); }); }
function stateNow(g) { var s = stateOf(g, g.t); return s.top ? "État de " + L(g).name + " (" + s.names.join(", ") + ") : " + stateWords(g, s).join(" ; ") + ". " : ""; }
function doseIn(g, p) { // le corps habitué sent moins, le ventre vide sent plus
  var d = p.dose; if(!d || p.wait || p.later || p.type === "question" || p.short || p.sleep && p.min < 5 || /^(désastre|impossible)$/.test(p.result) || p.result === "raté" && !p.took) return null;
  var used = (g.habits || []).some(function(h) { return h.n >= 5 && sameHabit(h.name, d.name); }) || g.follows.some(function(f) { return f.act && sameHabit(f.name + " " + f.act, d.name); }), empty = getLine(g, "eat"), on = p.start + d.wait * M;
  return {name: d.name, force: Math.max(0.5, d.force * (used ? 0.7 : 1) * (empty ? 1.3 : 1)), fx: d.fx, on: on, end: on + d.hours * H, after: d.after};
}
var STEER = /\b(voiture|auto|camion|moto|scooter|velo|cheval|barque|bateau|volant|charrette|trottinette)\b/, SKILLFUL = /^(courir|grimper|nager|se battre|porter lourd)$/;
// Vouloir passe par ce corps-là : ce qui était facile ne l'est plus, et des choses arrivent sans qu'on les décide.
function decideState(g, p) {
  p.nod = p.over = false; p.blurt = ""; p.haze = null; if(p.type === "question" || p.wait) return; var s = stateOf(g, g.t); if(!s.top) return; p.haze = s;
  var dull = Math.max(s.fx.ralentit || 0, s.fx["déforme"] || 0, s.fx.endort || 0);
  if(p.hard === "facile" && dull >= 2 && !p.sleep && (SKILLFUL.test(p.gesture || "") || p.trip && !p.trip.cut && STEER.test(norm(p.trip.way)) && !/\b(taxi|passager|conduit par|raccompagn)/.test(norm(p.said)))) p.hard = "limite";
}
function hazeGoal(g, p) { // ce que l'état ajoute à la difficulté, en plus des autres gênes
  var s = p.haze; if(!s) return 0; var f = s.fx, body = SKILLFUL.test(p.gesture || "");
  return Math.max(-2, Math.min(5, Math.max(f.ralentit || 0, f["déforme"] || 0, f.endort || 0) + (f.angoisse > 1 ? 1 : 0) - (body && f.excite ? 1 : 0) - (body && f.soulage ? 1 : 0) - (!body && f["éveille"] ? 1 : 0)));
}
function hazePull(p) { return p.haze ? 2 * Math.min(2, p.haze.fx["désinhibe"] || 0) : 0; } // ce à quoi on résiste moins bien
function decideSlips(g, p, text) {
  if(p.type === "question" || p.wait) return;
  var dose = doseIn(g, p), then = dose ? stateOf(g, Math.max(p.to, dose.on), dose) : null; if(then && then.load > 4.2) p.over = true;
  var s = p.haze; if(!s || p.sleep) return;
  if((s.fx.endort || 0) >= 2 && !p.duty && !p.trip && !p.gesture && p.min >= 45 && rnd() < 0.2 * s.fx.endort) p.nod = true;
  if((s.fx["désinhibe"] || 0) >= 2 && rnd() < 0.15 * s.fx["désinhibe"] && (p.facing || present(g, text || "").length || castOf(g, p, text || "").here.length)) p.blurt = pick(Object.keys(g.hidden).map(function(k) { return g.hidden[k]; }).concat(g.lines.filter(function(l) { return !l.unnamed && l.w <= -7 && !/^haze/.test(l.key); }).map(function(l) { return l.what; }))) || "";
}
function stateFacts(g, p) {
  var out = [], dose = doseIn(g, p), s = p.haze, soon = dose && dose.on < p.to;
  if(dose) out.push("@ prend ceci : " + dose.name + ". " + (soon ? "Avant la fin de la scène, cela commence à agir : " + dose.fx.map(function(k) { return fill(L(g), EFFECTS[k][Math.max(0, Math.min(2, Math.round(dose.force) - 1))]); }).join(" ; ") + "." : "Cela n'agit pas encore dans cette scène.") + " N'indique jamais de dose ni de façon de faire.");
  if(s) {
    out.push("L'état de @ (" + s.names.join(", ") + ") : " + stateWords(g, s).join(" ; ") + ". Le joueur décide, mais c'est ce corps-là qui exécute : montre-le dans ce que @ perçoit, dans sa façon de parler et de bouger" + (s.top > 1 ? ", et dans le regard des autres, à qui cela se voit" : ", à peine") + ".");
    if((s.fx["déforme"] || 0) > 1) out.push("Ce que @ perçoit est peu sûr : raconte-le de l'intérieur, et qu'un détail au moins montre que cela sonne faux. Rien d'important n'arrive pour de vrai seulement parce qu'~il l'a cru.");
  }
  if(p.blurt) out.push("Une phrase échappe à @, sans décision, devant quelqu'un, et touche à ceci : " + p.blurt + ". Montre-la, et la réaction.");
  if(p.nod) out.push("@ s'endort malgré ~lui au milieu de ce qu'~il fait, et se réveille à la fin de la scène, un peu perdu~e.".replace("~lui", L(g).she ? "elle" : "lui"));
  if(p.over) out.push("C'est trop pour son corps : @ est malade ou s'écroule, sans gloire. S'il y a quelqu'un, il s'inquiète ou s'agace ; personne ne trouve cela drôle.");
  return out;
}
// Une vision n'est pas un fait : la lecture de la scène doit le savoir.
function hazeNote(g) { return (stateOf(g, g.t).fx["déforme"] || 0) > 1 ? " Le héros perçoit mal en ce moment : ce qu'il croit seulement voir ou entendre n'est pas arrivé." : ""; }
var NUMB = /^(body|wear:bad|cold|hot|load|chill|eat)$/;
function applyState(g, p, say) {
  var list = g.hazes = g.hazes || [], dose = doseIn(g, p), nightly = p.sleep && p.to - p.from >= 3 * H, grown = adult(g);
  if(dose) { list.push(dose); if(list.length > 10) list.shift(); say("pris : " + dose.name + ", " + FORCES[Math.max(1, Math.min(4, Math.round(dose.force)))]); }
  var before = stateOf(g, p.from), late = stateOf(g, Math.max(p.from, p.to - H));
  if(nightly && (Math.max(before.fx.excite || 0, before.fx["éveille"] || 0) >= 2 || (late.fx.excite || 0) >= 2)) { dropLine(g, "night"); addLine(g, {key: "haze:night", what: "J'ai mal dormi, trop agité~e", w: -3, life: "fade"}); say("mauvaise nuit"); }
  if(nightly && !before.tired && before.top >= 3 && ((before.fx["désinhibe"] || 0) >= 2 || (before.fx["déforme"] || 0) >= 2)) { addLine(g, {key: "haze:gap", what: "J'ai un trou : je ne sais plus tout ce que j'ai fait", w: -3, life: "fade"}); say("trou de mémoire"); }
  if(p.over && dose) { addLine(g, {key: "haze:over", what: "J'en ai trop pris : " + dose.name, w: -7, life: "fade"}); say("trop pris"); }
  if(p.nod) { addLine(g, {key: "haze:nod", what: "Je me suis endormi~e malgré moi", w: -3, life: "fade"}); say("endormi malgré soi"); }
  if(p.blurt) say("une phrase a échappé");
  // Ce qui retombe se paie, une seule fois pour une même chose.
  list.forEach(function(h) { var all = list.filter(function(x) { return x.name === h.name && x.on < h.end && h.on < x.end; }).reduce(function(n, x) { return n + x.force; }, 0); h.peak = Math.max(h.peak || 0, all); });
  var gone = list.filter(function(h) { return h.end <= g.t; }); g.hazes = list.filter(function(h) { return h.end > g.t; });
  gone.forEach(function(h) { if(!h.after || h.peak < 1.8 || g.hazes.some(function(x) { return x.name === h.name; }) || getLine(g, "haze:after")) return; addLine(g, {key: "haze:after", what: h.after, w: h.peak >= 3 ? -7 : -3, life: "fade"}); say("retombé : " + h.name); });
  feelState(g, say, grown);
}
function feelState(g, say, grown) {
  var s = stateOf(g, g.t), f = s.fx, w = (grown ? [0, 3, 7, 7][f.euphorise || 0] : 0) - [0, 3, 7, 12][f.angoisse || 0] - ((f["déforme"] || 0) > 1 ? 3 : 0), old = getLine(g, "haze");
  w = w >= 7 ? 7 : w > 0 ? 3 : w <= -12 ? -12 : w <= -7 ? -7 : w < 0 ? -3 : 0;
  var names = s.names.filter(function(n) { return n !== "manque de sommeil"; }), what = names.length ? (w > 0 ? "Je me sens léger~e : " : "Je ne suis pas dans mon état normal : ").replace("léger~e", L(g).she ? "légère" : "léger") + names.join(", ") : "";
  if(!w || !what) { if(old) dropLine(g, "haze"); } else if(!old || old.w !== w || old.what !== what) addLine(g, {key: "haze", what: what, w: w, life: "hold", fixed: true});
  var now = s.top ? stateWords(g, s).join(" ; ") : ""; if(now !== (g.hazeSaid || "")) { say(now ? "état : " + now : "de nouveau dans son état normal"); g.hazeSaid = now; }
  // Ce qu'on ne sent plus pèse moins, sans disparaître.
  if((f.soulage || 0) >= 1) { var end = Math.min.apply(null, g.hazes.filter(function(h) { return h.fx.indexOf("soulage") >= 0; }).map(function(h) { return h.end - (h.end - h.on) * Math.min(1, 0.5 / h.force); })); g.lines.forEach(function(l) { if(NUMB.test(l.key) && end > g.t && (f.soulage > 1 || Math.abs(l.w) <= 7)) l.quiet = end; }); }
}
function stateHtml(g) { var s = stateOf(g, g.t); return s.top ? "<p><strong>Mon état</strong> (" + esc(s.names.join(", ")) + ") : " + esc(stateWords(g, s).join(" ; ")) + ".</p>" : ""; }
