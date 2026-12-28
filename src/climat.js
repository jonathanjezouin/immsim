"use strict";
FILES.climat = "3.20.2";
// ───── Le temps qu'il fait, et ce que le corps en sent ─────
// g.clim = {lo, hi, skies: du plus au moins fréquent, inside: {endroit: degrés, ou null si c'est dehors}, month}
// Le temps se calcule depuis la date : le même jour a toujours le même ciel, même si on refait le tour.
var CLIMKEYS = /^(climat|dedans)$/, SKIES = ["ciel clair", "nuages", "brouillard", "vent", "averses", "pluie", "orage", "neige", "canicule"], RAINY = /^(averses|pluie|orage|neige)$/;
var USUAL = [[2, 7], [2, 8], [4, 12], [7, 16], [10, 20], [14, 24], [16, 26], [15, 26], [12, 22], [9, 16], [5, 11], [3, 8]];
var OPENAIR = /\b(parc|jardins?|rue|ruelle|plage|marche|foret|bois|champs?|quais?|port|pont|montagne|cimetiere|terrain|stade|square|sentier|route|lac|riviere|cour|berge|falaise|chantier|vigne|pre|potager)\b/;
function climAsk(life, places) {
  return "Tu prépares un récit de vie. Dis quel temps il fait en cette saison là où vit le héros, et s'il fait chaud ou froid dans chaque endroit, selon l'époque, le monde et ses moyens.\n\n" + (life.source || "").split("\n").filter(function(l) { return /^(MÉTIER|ÉPOQUE|LIEU|HISTOIRE|PHRASE|RÈGLE|ARGENT|OBJET)/.test(l); }).join("\n") + "\nLe récit commence : " + when(clock(life, life.start)) + "."
    + "\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre. Les températures sont en degrés Celsius, un seul nombre :\nCLIMAT : la nuit, en degrés | l'après-midi, en degrés | trois temps fréquents en cette saison, du plus au moins fréquent, parmi : " + SKIES.join(", ")
    + "\n" + places.map(function(p) { return "DEDANS : " + p.name + " | " + (p.home ? "la température chez lui, vu ses moyens" : "la température à l'intérieur, ou le mot dehors si l'endroit est en plein air"); }).join("\n");
}
function keepClim(raw) { return dropOwn(raw || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/); return m && CLIMKEYS.test(norm(m[1])) && m[2].indexOf("|") > 0 ? m[1].toUpperCase() + " : " + m[2].trim() : ""; }).filter(Boolean).join("\n"); }
async function makeClim(life, places) {
  for(var i = 0; i < 2; i++) { var raw = keepClim(await ask(climAsk(life, places))); if(readClim(raw)) return raw; }
  throw new Error("aucune ligne de climat lisible");
}
function degIn(s) { var m = (s || "").replace(/[−–]/g, "-").match(/(-|moins )?\s*(\d{1,2})/); return m ? (m[1] ? -1 : 1) * Number(m[2]) : null; }
function readClim(raw) {
  var out = null, inside = {};
  keepClim(raw).split("\n").filter(Boolean).forEach(function(l) {
    var c = l.replace(/^[^:]*:\s*/, "").split("|").map(function(x) { return x.trim(); });
    if(/^CLIMAT/.test(l)) {
      var a = degIn(c[0]), b = degIn(c[1]), said = norm(c.slice(2).join(", ")), seen = SKIES.map(function(s) { return {s: s, i: said.search(new RegExp("\\b" + norm(s).replace(/s$/, "") + "s?\\b"))}; }).filter(function(x) { return x.i >= 0; }).sort(function(x, y) { return x.i - y.i; }).map(function(x) { return x.s; }).slice(0, 3);
      if(a !== null && b !== null && Math.abs(a) <= 50 && Math.abs(b) <= 55) out = {lo: Math.min(a, b), hi: Math.max(a, b), skies: seen.length ? seen : ["nuages", "ciel clair", "pluie"]};
    } else if(c[1]) { var t = degIn(c[1]); if(/\b(dehors|plein air|exterieur)\b/.test(norm(c[1]))) inside[c[0]] = null; else if(t !== null) inside[c[0]] = Math.max(-20, Math.min(45, t)); }
  });
  return out && Object.assign(out, {inside: inside});
}
function setClim(g, made) {
  var month = new Date(g.t).getUTCMonth(), base = made || {lo: USUAL[month][0], hi: USUAL[month][1], skies: ["nuages", "ciel clair", "pluie"], inside: {}}, inside = {};
  Object.keys(base.inside).forEach(function(n) { var p = g.map && placeNamed(g, n); if(p) inside[p.name] = base.inside[n]; });
  g.clim = {lo: base.lo, hi: base.hi, skies: base.skies, inside: inside, month: month}; feelClim(g, null, function() {});
}
// Un nombre entre 0 et 1, toujours le même pour la même vie et le même moment.
function seeded(g, n) { var s = g.life + ":" + n, h = 2166136261; for(var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ h >>> 15) >>> 0) / 4294967296; }
function weather(g, t) {
  var c = g.clim, day = Math.floor(t / DAY), h = (t - day * DAY) / H, choose = function(r) { return c.skies[r < 0.5 || c.skies.length < 2 ? 0 : r < 0.8 || c.skies.length < 3 ? 1 : 2]; };
  var part = Math.floor(h / 6), sky = seeded(g, "p" + day + part) < 0.55 ? choose(seeded(g, "d" + day)) : choose(seeded(g, "s" + day + part));
  var off = function(d) { return seeded(g, "o" + d) * 8 - 4; }, k = (h + 12) % 24 / 24, d0 = h < 12 ? day - 1 : day, shift = off(d0) * (1 - k) + off(d0 + 1) * k;
  var month = new Date(t).getUTCMonth(), drift = (USUAL[month][0] + USUAL[month][1] - USUAL[c.month][0] - USUAL[c.month][1]) / 2;
  var far = Math.cos((h - 15) / 24 * 2 * Math.PI), out = (c.lo + c.hi) / 2 + drift + far * (c.hi - c.lo) / 2 + shift + ({pluie: -2, averses: -1, neige: -2, brouillard: -1, orage: -1, canicule: 5}[sky] || 0);
  if(sky === "neige" && out > 3) sky = "pluie"; else if(/^(pluie|averses)$/.test(sky) && out < 0) sky = "neige";
  if(sky === "canicule" && out < 25) sky = "ciel clair";
  return {sky: sky, deg: Math.round(out)};
}
function outside(g, name, still) { if(g.out && !still && g.map && name === g.map.here) return true; var p = name && placeNamed(g, name), v = p && (g.clim.inside || {})[p.name]; return !p || v === null || v === undefined && !p.home && OPENAIR.test(norm(p.name)); }
var HEATER = /\b(radiateurs?|chauffage|chaudiere|poele|cheminee|brasero|foyer|convecteur|thermostat)\b/;
function degAt(g, name, t) { // la température d'un endroit ; un toit garde un peu du dehors
  var out = weather(g, t).deg; if(outside(g, name)) return out;
  var p = placeNamed(g, name), v = g.clim.inside[p.name], warm = Math.max(v === undefined ? (p.home ? 19 : 20) : v, out - 4);
  // Sans feu ni chauffage, le froid du dehors entre peu à peu.
  if(warm > out && gearAt(g, name).some(function(x) { return x.state === 3 && HEATER.test(norm(x.what)); })) warm -= (warm - out) * 0.35; return Math.round(warm);
}
function degWord(d) { return d < -5 ? "glacial" : d < 3 ? "très froid" : d < 9 ? "froid" : d < 15 ? "frais" : d < 21 ? "doux" : d < 27 ? "chaud" : "très chaud"; }
// ───── Les vêtements contre le temps ─────
var WARM = /\b(laine|laineux|polaire|doudoune|fourrure|fourree?s?|epaisse?s?|epais|flanelle|velours|cachemire|tweed|duvet|matelasse\w*|mouton|chaude?s?|pull|sweat|gilet|parka|bottes|bonnet|echarpe|thermique|mohair|peau)\b/, THIN = /\b(lin|leger|legere|fine?|soie|ete|short|debardeur|sandales?|tongs|voile|dentelle|crepe|tulle)\b/, DRY = /\b(parapluie|impermeable|cire|capuche|k-way|poncho|pelerine|cape|ombrelle|parka|toile ciree)\b/;
function heatOf(x) { // ce qu'une pièce garde de chaleur
  if(!x.wear) return 0; var n = norm(x.label + " " + (x.says || "")), base = x.layer === 3 ? 3 : x.layer === 2 ? 1 : x.layer === 1 ? 0.3 : 0.5;
  return Math.max(0.1, base + (WARM.test(n) ? x.layer === 3 ? 1 : 0.8 : 0) - (THIN.test(n) ? base * 0.4 : 0));
}
// La température où l'on est bien, habillé ainsi. À l'intérieur, on ouvre son manteau.
function easeDeg(g, indoor) {
  var on = wornNow(g).filter(function(x) { return !(indoor && x.layer === 3); }), sum = function(z) { return on.reduce(function(s, x) { return s + (x.zones.indexOf(z) >= 0 ? heatOf(x) * (z === "jambes" ? [0.2, 0.45, 0.7, 1][cutOf(x).long] : z === "torse" && x.ajar ? 0.6 : 1) : 0); }, 0); };
  var ends = ["cou", "mains", "tête"].reduce(function(s, z) { return s + Math.min(1, sum(z)); }, 0), clo = 0.55 * sum("torse") + 0.3 * Math.max(sum("jambes"), sum("bassin") * 0.4) + 0.1 * sum("pieds") + 0.25 * ends;
  return 26 - 4.5 * clo * (g.wet ? 0.6 : 1);
}
// De -3 (transi) à 2 (étouffant). warm : ce que l'effort ajoute.
function feltAt(g, deg, indoor, warm) { if(!g.kit) return 0; var d = deg + (warm || 0) - easeDeg(g, indoor && deg >= 15); return d < -19 ? -3 : d < -12 ? -2 : d < -8 ? -1 : d > 13 ? 2 : d > 8 ? 1 : 0; }
function dryNow(g) { return (g.kit || []).some(function(x) { return withMe(g, x) && DRY.test(norm(x.label)); }); }
// ───── Dehors, et ce qu'on prend en sortant ─────
var OUTING = /\b(dehors|trottoir|ruelle|prendre l'air|en plein air|dans la (rue|neige|cour)|sous la (pluie|neige)|dans le froid|(?:marche\w*|cour[st]|courir|promen\w*|balad\w*|tour) [^.!?;]{0,30}(?:dans le|autour du) (?:quartier|village|bourg|pate de maisons)|(?:quitte|m'enfuis|m'echappe|file) (?:[a-z]+ment )?(?:de )?(?:l'appartement|la maison|l'immeuble|chez moi))\b|\bje (sors|m'eclipse)\b(?! (mon|ma|mes|un|une|des|les?|la|deux|trois|quelques|ce|cette|son|sa|ses|tout|du|avec)\b| l'| (de|d'|a) ?(la |l'|ma |mon |mes |une? )?(douche|salle|chambre|cuisine|lit|bain|couette|poche|sac|armoire|tiroir|placard|toilettes|reunion|torpeur|reve)\w*)/, INSIDE = /\b(rentre|rentrer|retourne|reviens|remonte|a l'interieur|au chaud)\b|\bj'entre\b/;
// Se demander quel temps il fait dehors, ce n'est pas sortir.
var WONDER = /\b(?:me demande|voudrais savoir|me renseigne)\b.*?(?=[.!?;]|,? (?:et |puis )?j(?:e |')(?!suis\b|vais\b|ai\b)|$)/g;
function outing(text) { var n = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")).replace(/’/g, "'").replace(/\s+/g, " ").replace(WONDER, " "); return {out: OUTING.test(n) && !INSIDE.test(n) && !/\b(regarde|vois|voir|entends|temps (?:qu'il |il )?fait)[a-z' ]{0,20}dehors\b/.test(n), back: INSIDE.test(n)}; }
function cosy(x) { return x.wear && (x.layer === 3 || x.layer === 0 && x.zones.some(function(z) { return /^(cou|mains|tête)$/.test(z); }) && WARM.test(norm(x.label + " " + x.says))); }
// Nul ne sort en chemise dans la neige sans le vouloir : par habitude, on prend son manteau et son sac. Le joueur peut dire « sans ».
function decideLeave(g, p, text) {
  p.don = []; p.doff = []; if(!g.kit) return;
  // En partant d'ailleurs que de chez soi, on reprend le manteau et les affaires qu'on y avait posés.
  if(g.map && !g.map.road && !g.atHome && !p.sleep && !p.wait && (p.trip ? !p.trip.after : p.out && !g.out)) p.don = hungHere(g).filter(function(x) { return !new RegExp("\\bsans [^.!?]*\\b" + (norm(x.label).match(/[a-z]{4,}/) || ["¤"])[0]).test(norm(text)); }).map(function(x) { return x.label; }); var here = g.map && !g.map.road && (placeNamed(g, g.map.here) || {}).home, leaving = p.trip ? !p.trip.home && !p.trip.after : p.out && !g.out; if(p.sleep || p.wait || !leaving || !(here && g.atHome)) return;
  var bare = norm(text).match(/\bsans (?!un mot|bruit|attendre)[^.!?]*/g) || [], n = bare.join(" "), all = /\brien (de chaud|d'autre|sur (moi|le dos))\b/.test(n), on = wornNow(g);
  p.doff = on.filter(function(x) { return cosy(x) && (all || mentioned([x], n).length || x.layer === 3 && /\b(manteau|veste|blouson|cape)\b/.test(n)); }).map(function(x) { return x.label; });
  var bag = bagOf(g); if(bag && bag.at === "home" && !/\bsac\b/.test(n) && p.trip) p.don.push(bag.label);
  var near = g.kit.filter(function(x) { return x.at === "home" && !dirty(x) && !(x.dry > g.t); }), told = mentioned(g.kit, norm(text));
  // Personne ne sort sans haut ni bas sans le vouloir.
  if(!all) ["torse", "bassin", "pieds"].forEach(function(z) {
    var has = function(x) { return x.wear && x.layer === 2 && x.zones.indexOf(z) >= 0; }; if(on.some(has) || told.some(has) || (z === "torse" ? /\b(haut|chemis\w*|pull|torse)\b/ : z === "pieds" ? /\b(pieds nus|chauss\w*|bott\w*)\b/ : /\b(bas|pantalon|jupe)\b/).test(n + (z === "pieds" ? " " + norm(text) : ""))) return;
    var it = near.filter(function(x) { return has(x) && !/\b(pyjama|nuit|peignoir)\b/.test(norm(x.label)) && (z !== "torse" || x.zones.indexOf("bassin") < 0) && !(z === "pieds" && x.feel < 0); }).sort(function(a, b) { return g.clim ? heatOf(b) - heatOf(a) : 0; })[0]; if(it) p.don.push(it.label);
  });
  if(!g.clim || all || /\b(manteau|veste|blouson|cape)\b/.test(n)) return;
  var deg = weather(g, g.t).deg, rain = RAINY.test(weather(g, g.t).sky), cold = function() { return feltAt(dressedFor(g, p, true), deg, false, 6); };
  if(!on.some(function(x) { return x.layer === 3; }) && cold() < 0) { var coat = near.filter(function(x) { return x.wear && x.layer === 3; }).sort(function(a, b) { return heatOf(b) - heatOf(a); })[0]; if(coat) p.don.push(coat.label); }
  near.filter(function(x) { return cosy(x) && x.layer === 0; }).forEach(function(x) { if(cold() < 0 && !on.some(function(y) { return y.layer === 0 && y.zones.some(function(z) { return x.zones.indexOf(z) >= 0 && /^(cou|mains|tête)$/.test(z); }); })) p.don.push(x.label); });
  if(rain && !dryNow(dressedFor(g, p, true))) { var dry = near.find(function(x) { return !x.wear && DRY.test(norm(x.label)); }); if(dry) p.don.push(dry.label); }
}
function dressedFor(g, p, out) {
  if(!out || !(p.don || []).length && !(p.doff || []).length) return g;
  return Object.assign({}, g, {kit: g.kit.map(function(x) { return p.don.indexOf(x.label) >= 0 ? Object.assign({}, x, {at: x.wear ? "worn" : x.holds ? "pocket" : "hand"}) : p.doff.indexOf(x.label) >= 0 ? Object.assign({}, x, {at: "home"}) : x; })});
}
function hungHere(g) { return g.kit.filter(function(x) { return (x.hung || x.down) && x.at === "away" && x.spot === g.map.here; }); }
function applyLeave(g, p, say) {
  if(!g.kit) return; var get = function(l) { return g.kit.find(function(x) { return x.label === l; }); };
  (p.doff || []).forEach(function(l) { var x = get(l); if(x) { x.at = "home"; x.spot = homeFor(g, x); } });
  if((p.don || []).length) { p.don.forEach(function(l) { var x = get(l), bag = x && x.down && !x.wear && !x.holds && bagOf(g); if(x) { x.at = x.wear ? "worn" : x.holds ? "pocket" : bag && (withMe(g, bag) || p.don.indexOf(bag.label) >= 0) ? "bag" : "hand"; x.spot = ""; delete x.hung; delete x.down; x.since = g.t; } }); say("pris en sortant : " + p.don.join(", ")); }
  if(p.wait || p.trip && p.trip.cut) return;
  g.out = !!p.out && !p.trip;
  if(p.trip && p.trip.after && g.map) hungHere(g).filter(function(x) { return x.hung; }).forEach(function(x) { x.at = "worn"; x.spot = ""; delete x.hung; });
  // Une demi-heure à l'intérieur, ailleurs que chez soi : on a posé son manteau.
  var spot = g.map && !p.shut && !p.out && !(p.trip && p.trip.after) && !(g.map.road && !p.trip) && (p.trip ? p.trip.to : g.map.here); if(spot && !(placeNamed(g, spot) || {home: true}).home && g.clim && !outside(g, spot, true) && p.to - p.start >= 30 * M) g.kit.forEach(function(x) { if(x.at === "worn" && x.layer === 3) { x.at = "away"; x.spot = spot; x.hung = true; } });
  if(p.trip ? p.trip.home : p.home && (p.sleep || p.back || !g.atHome)) shed(g);
}
function shed(g) { g.kit.forEach(function(x) { if(x.at === "away" && (g.map && (placeNamed(g, x.spot) || {}).home)) { x.at = "home"; x.spot = homeFor(g, x); } if(x.at === "worn" && cosy(x) || x.holds && x.at !== "home" && x.at !== "away") { x.at = "home"; x.spot = homeFor(g, x); } }); }
// Ce que ce tour fait subir : le chemin d'abord, puis l'endroit.
function exposure(g, p) {
  var t = p.trip, foot = t && onFoot(t.way), road = t ? foot ? t.min : Math.min(10, t.min) : 0, here = t ? t.cut ? "" : t.to : g.map && g.map.road ? "" : g.map ? g.map.here : "", w = weather(g, p.from), end = weather(g, p.to), out = !!p.out && !t || !!p.shut && !!t && !t.after, open = out || outside(g, here, true), stay = t && t.after ? 0 : Math.max(0, (p.to - p.start) / M); g = dressedFor(g, p, !!t || out);
  var moving = /^(courir|grimper|se battre|porter lourd|nager)$/.test(p.gesture || "") || p.effort >= 2 ? 6 : 0, soft = function(v, min) { return min < 10 && Math.abs(v) > 0 ? v - Math.sign(v) : v; };
  var way = road ? soft(feltAt(g, w.deg - (w.sky === "vent" ? 3 : 0), false, foot ? p.hurry ? 8 : 6 : 0), road) : 0, inner = open ? end.deg : degAt(g.out ? Object.assign({}, g, {out: false}) : g, here, p.to), at = feltAt(g, inner - (open && end.sky === "vent" ? 3 : 0), !open, out && /\b(march|cour|promen|balad)/.test(norm(p.said)) ? 6 : stay >= 10 ? moving : 0); if(open) at = soft(at, stay + road);
  var wetRoad = road >= 5 && foot && RAINY.test(w.sky) || open && stay >= 5 && RAINY.test(end.sky);
  return {sky: w.sky, deg: w.deg, here: inner, open: open, way: way, at: at, rain: wetRoad, wet: wetRoad && !!g.kit && !dryNow(g), end: end};
}
function climNow(g) { if(!g.clim) return ""; var w = weather(g, g.t), here = g.map && !g.map.road ? g.map.here : "", open = outside(g, here); return "Dehors : " + w.sky + ", " + degWord(w.deg) + " (" + w.deg + " degrés)" + (open ? "" : ". Ici, à l'intérieur : " + degAt(g, here, g.t) + " degrés") + ". "; }
function climFacts(g, p) {
  if(!g.clim) return [];
  var x = p.clime || exposure(g, p), out = ["Le temps qu'il fait, à respecter sans donner de chiffre : dehors, " + x.end.sky + ", " + degWord(x.end.deg) + (x.open ? "" : " ; à l'intérieur, " + degWord(x.here)) + ". " + (!p.trip && /\b(vent|pluie|pleut|froid|fraicheur|glacial|neige|soleil|chaleur|brise)\b/.test(norm(g.story.filter(function(y) { return !y.me; }).slice(-3).map(function(y) { return y.text; }).join(" "))) ? "Le lecteur le sait déjà : n'en reparle pas." : "N'en parle que si quelqu'un le sent ou le voit.")];
  if(p.sleep || p.wait || p.prep) return out;
  if((p.don || []).length) out.push("En sortant, @ a pris ceci par habitude, un mot suffit : " + p.don.join(", ") + ".");
  if((p.doff || []).length) out.push("@ est sorti~e sans ceci, resté chez ~lui : ".replace("~lui", L(g).she ? "elle" : "lui") + p.doff.join(", ") + ".");
  if(p.out) out.push("Cela se passe dehors, tout près d'ici, en plein air.");
  var v = Math.abs(x.way) > Math.abs(x.at) ? x.way : x.at, why = x.way && Math.abs(x.way) > Math.abs(x.at) ? "en chemin" : "ici";
  if(x.wet) out.push("@ prend la " + (x.sky === "neige" ? "neige" : "pluie") + " sans rien pour s'abriter : ses vêtements sont mouillés, il le sent sur sa peau.".replace("il le", "~il le"));
  else if(x.rain) out.push("Il " + (x.sky === "neige" ? "neige" : "pleut") + ", mais @ a de quoi s'en protéger.");
  if(v <= -1) out.push("@ n'est pas assez couvert~e pour ce temps, " + why + " : " + (v <= -3 ? "~il est transi~e, ses mains ne répondent plus bien" : v === -2 ? "~il a vraiment froid" : "le froid passe sous ses vêtements") + ". Montre-le une fois, dans son corps.");
  if(v >= 1) out.push("@ est trop couvert~e, " + why + " : " + (v >= 2 ? "~il étouffe, la sueur colle" : "~il a chaud") + ". Montre-le une fois, dans son corps.");
  return out;
}
function feelClim(g, p, say) {
  if(!g.clim || !g.kit || p && p.wait) return;
  if(p && p.sleep) { ["cold", "hot", "wet"].forEach(dropLine.bind(null, g)); delete g.wet; return; }
  var x = p ? p.clime || exposure(g, p) : null, here = g.map && !g.map.road ? g.map.here : "", open = outside(g, here), deg = degAt(g, here, g.t);
  if(x && x.wet) { if(!g.wet) say(x.sky === "neige" ? "trempé par la neige" : "trempé"); g.wet = g.t; }
  else if(wornNow(g).some(function(y) { return y.dry > g.t; })) { if(!g.wet) say("linge encore humide"); g.wet = g.t; }
  else if(g.wet && (!open && g.t - g.wet >= 3 * H || !wornNow(g).some(function(y) { return y.layer >= 2 && y.since <= g.wet; }))) { delete g.wet; say("sec"); }
  if(g.wet) { if(!getLine(g, "wet")) addLine(g, {key: "wet", what: "Mes vêtements sont mouillés", w: -3, life: "hold", fixed: true}); } else dropLine(g, "wet");
  var v = x ? x.at : feltAt(g, deg, !open, 0), past = getLine(g, "cold"), hot = getLine(g, "hot");
  if(x && x.way <= -2 && v > -1) { v = 0; if(!past) addLine(g, {key: "chill", what: "J'ai eu froid en chemin", w: -3, life: "fade"}); say("froid en chemin"); }
  var cold = v < 0 ? "J'ai froid" + (open ? " : " + (weather(g, g.t).sky === "neige" ? "il neige" : "il fait " + degWord(weather(g, g.t).deg)) : " : c'est mal chauffé ici") + (wornNow(g).some(function(y) { return y.layer === 3; }) ? "" : ", et je n'ai rien de chaud sur moi") : "";
  if(v < 0) { if(!past || past.what !== cold || past.w !== [-3, -7, -12][-v - 1]) { addLine(g, {key: "cold", what: cold, w: [-3, -7, -12][-v - 1], life: "hold", fixed: true}); if(!past) say("a froid"); } }
  else if(past) { dropLine(g, "cold"); if(past.w <= -7) addLine(g, {key: "chill", what: "Je me réchauffe enfin", w: 3, life: "fade"}); say("n'a plus froid"); }
  if(v > 0) { if(!hot || hot.w !== (v > 1 ? -7 : -3)) { addLine(g, {key: "hot", what: "J'ai trop chaud, habillé~e comme ça", w: v > 1 ? -7 : -3, life: "hold", fixed: true}); if(!hot) say("a trop chaud"); } } else if(hot) { dropLine(g, "hot"); say("n'a plus trop chaud"); }
}
// Pour l'écran : le temps en deux mots, et ce qu'on sentirait dehors habillé ainsi.
function climShort(g) { if(!g.clim) return ""; var w = weather(g, g.t); return w.sky + ", " + w.deg + " °C"; }
function climHtml(g) {
  if(!g.clim) return ""; var now = weather(g, g.t), later = weather(g, g.t + 6 * H), v = feltAt(g, now.deg - (now.sky === "vent" ? 3 : 0), false, 0), here = g.map && !g.map.road ? g.map.here : "", open = outside(g, here);
  return "<p><strong>Dehors</strong> : " + esc(now.sky + ", " + now.deg + " °C") + (open ? "" : " ; <strong>ici</strong> : " + degAt(g, here, g.t) + " °C") + ". Dans six heures : " + esc(later.sky + ", " + later.deg + " °C") + ".</p><p><strong>Habillé~e comme ça, dehors</strong> : ".replace("~e", L(g).she ? "e" : "") + ["je serais transi~e", "j'aurais froid", "j'aurais un peu froid", "je serais bien", "j'aurais un peu chaud", "j'étoufferais"][v + 3].replace("~e", L(g).she ? "e" : "") + (RAINY.test(now.sky) ? dryNow(g) ? ", à l'abri de la pluie" : ", et mouillé~e".replace("~e", L(g).she ? "e" : "") : "") + ".</p>";
}
function wearNote(x) { var h = heatOf(x); return !x.wear ? DRY.test(norm(x.label)) ? "protège de la pluie" : "" : [x.layer >= 2 && h >= (x.layer === 3 ? 3.8 : 1.7) ? "tient chaud" : x.layer >= 2 && h < 0.8 ? "léger" : "", DRY.test(norm(x.label)) ? "protège de la pluie" : ""].filter(Boolean).join(" · "); }
// ───── « Culotte et soutien-gorge » : deux pièces, pas une ─────
var PIECES = {bassin: /^(culottes?|slips?|strings?|boxers?|calecons?|shorty|tanga|bas de (bikini|pyjama|maillot))\b/, torse: /^(soutien-?gorges?|soutif|brassieres?|bandeau|bustier|corset|caraco|debardeur|maillot de corps|tee-shirt|t-shirt|chemis\w+|pull|veste|veston|blouse|gilet|haut)\b/, jambes: /^(collants?|bas|pantalon|jean|jupe|short|leggings?|jogging)\b/, pieds: /^(chaussettes?|chaussures|baskets|bottes|bottines|escarpins|mocassins|souliers|sandales)\b/, mains: /^(gants|moufles|mitaines)\b/, "tête": /^(bonnet|chapeau|casquette|foulard)\b/, cou: /^(echarpe|cravate|cache-nez)\b/};
function pieceOf(s) { var n = norm(s).replace(/^(un |une |des |son |sa |ses |le |la |les |l'|paire de |ensemble )+/, ""); return Object.keys(PIECES).find(function(z) { return PIECES[z].test(n); }) || ""; }
function splitWear(x) {
  if(!x.wear) return [x];
  var m = x.label.replace(/^(?:un |son )?ensemble\s*(?:de |d'|:)?\s*/i, "").replace(/[()]/g, " ").replace(/\s+/g, " ").trim().match(/^(.+?)\s*(?:,|\/|\+|&| et | avec )\s*((?:une? |des |son |sa |ses )?.+)$/i); if(!m) return [x];
  var a = pieceOf(m[1]), b = pieceOf(m[2]); if(!a || !b || a === b) return [x];
  var first = m[1].trim(), rest = m[2].trim().split(/\s+/), tail = first.split(/\s+/).length === 1 ? rest.slice(1).join(" ") : "";
  if(tail && !/^(en|de|a|à|d')\b/i.test(tail)) tail = /\b(assorti\w*|ensemble)\b/i.test(tail) ? "" : tail;
  if(tail) first += " " + tail;
  var cut = function(label, z) { return Object.assign({}, x, x.price ? {price: Math.round(x.price / 2)} : {}, {label: label, zones: z === "torse" ? x.layer === 1 ? ["torse"] : x.zones.filter(function(y) { return /^(torse|dos|bras|cou)$/.test(y); }).concat(x.zones.indexOf("torse") < 0 ? "torse" : []) : z === "jambes" ? ["bassin", "jambes"] : [z], kg: Math.round(x.kg * 50) / 100 || 0.05, min: Math.max(1, Math.round((x.min || 2) / 2)), looks: (x.looks || []).slice(), stops: (x.stops || []).slice()}); };
  var one = cut(first, a), two = cut(m[2].trim(), b); if(one.slip && a !== "torse") delete one.slip; if(two.slip && b !== "torse") delete two.slip;
  return [one, two];
}
function splitKit(g) { // les parties déjà commencées
  if(!g.kit) return; var hit = false;
  g.kit = g.kit.reduce(function(all, x) { var s = splitWear(x); if(s.length > 1 && !g.kit.some(function(y) { return y !== x && s.some(function(z) { return z.label === y.label; }); })) { hit = true; return all.concat(s); } return all.concat(x); }, []);
  if(hit) g.things = g.kit.map(function(x) { return x.label; });
}
