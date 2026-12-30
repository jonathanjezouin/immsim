"use strict";
FILES.lieux = "4.0.1";
// ───── Le temps et les lieux : des endroits à quelques minutes de chez soi, des trajets qui se sentent, des obligations qui reviennent ─────
// g.map.places : {name, min (de chez soi), way, ease −1..1, trip (ce qu'on sent en route), open [début, fin] en minutes, home}. here : le nom de l'endroit où l'on est.
// g.map.rush : {spans, what}, l'heure où tout le monde se déplace. g.map.rounds : {what, days, every, from, to, where, miss, w}. L'app ne connaît aucun endroit ni aucun métier.
var MOVES = /\b(vais|vas|va|aller|allons|rends|rendre|rentre|rentrer|retourne|reviens|pars|partir|sors|sortir|quitte|rejoins|marche|marcher|cours|courir|file|fonce|avance|monte|descends|traverse|direction|vers|jusqu\w*|en route|prends le|prends la|prends un)\b/;
var MAPKEYS = /^(endroit|foule|habituel)$/, WEEKDAYS = DAYS.map(function(d) { return d.slice(0, 3); }), FULL = 14;
// Un mot entier : « Merde » n'est pas mercredi.
function dayIn(i, n) { return new RegExp("\\b" + WEEKDAYS[i] + "(?:" + DAYS[i].slice(3) + "s?)?(?![a-z])").test(n); }
function minsIn(text) {
  var n = norm(text), m = n.match(/(\d+)\s*(?:h|heures?)\b\s*(\d{1,2})?/), d = n.match(/(\d+)\s*jours?\b/), x = n.match(/(\d+)\s*(?:min|minutes?|mn)\b/);
  return d ? Number(d[1]) * 1440 : m ? Number(m[1]) * 60 + Number(m[2] || (x && x[1]) || 0) : x ? Number(x[1]) : /^\d{1,3}$/.test(n) ? Number(n) : null;
}
function spansIn(text) {
  var out = [], re = /(\d{1,2})\s*(?:[h:]\s*(\d{2})?)?\s*(?:a|-|–|et|jusqu'a)\s*(\d{1,2})\s*[h:]\s*(\d{2})?/g, n = norm(text), m;
  while((m = re.exec(n))) if(Number(m[1]) <= 24 && Number(m[3]) <= 24) out.push([Number(m[1]) * 60 + Number(m[2] || 0), Number(m[3]) * 60 + Number(m[4] || 0)]);
  return out;
}
function inSpan(s, t) { var d = new Date(t), x = d.getUTCHours() * 60 + d.getUTCMinutes(); return s[0] <= s[1] ? x >= s[0] && x < s[1] : x >= s[0] || x < s[1]; }
function clockText(m) { m = m % 1440; return Math.floor(m / 60) + ":" + String(m % 60).padStart(2, "0"); }
function clockSay(m) { return clockText(m).replace(":", " h "); }
function placeWords(s) { return (norm(s).match(/[a-z0-9]+/g) || []).filter(function(w) { return !/^(le|la|les|l|un|une|des|de|du|d|a|au|aux|en|dans|chez|sur|son|sa|ses|mon|ma|mes|et)$/.test(w); }); }
function placeNamed(g, text) {
  var list = g.map ? g.map.places : [], w = placeWords(text), has = function(a, b) { return a.length && a.every(function(x) { return b.indexOf(x) >= 0; }); };
  if(/^(chez (moi|lui|elle|soi)|(a )?(la |ma |sa )?maison)$/.test(norm(text).replace(/\.$/, ""))) return list.find(function(p) { return p.home; }) || null;
  return list.find(function(p) { return norm(p.name) === norm(text); }) || list.find(function(p) { var v = placeWords(p.name); return has(w, v) && has(v, w); }) || list.find(function(p) { return has(w, placeWords(p.name)); }) || list.find(function(p) { return !p.home && has(placeWords(p.name), w); }) || null;
}
function herePlace(g) { return g.map ? g.map.places.find(function(p) { return p.name === g.map.here; }) || g.map.places[0] : null; }
function spotName(g) { return g.map ? g.map.here : g.place; }
function onFoot(way) { return /\bpied|march|cour(s|ant|ir)/.test(norm(way)); }
function crowdAt(g, t, way) { return !!(g.map && g.map.rush && !onFoot(way) && g.map.rush.spans.some(function(s) { return inSpan(s, t); })); }
// Sans vraie carte : deux endroits sont en général dans deux directions différentes.
function apart(a, b) { if(!a || !b || a === b || a.name === b.name) return 0; if(a.home || b.home) return Math.max(1, a.home ? b.min : a.min); var x = Math.sqrt(a.min * a.min + b.min * b.min); return Math.max(2, x < 10 ? Math.round(x) : 5 * Math.round(x / 5)); }
function wayTo(a, b) { return b.home ? a.way : b.way; }
function travel(g, a, b, t) { var m = apart(a, b); return m && crowdAt(g, t, wayTo(a, b)) ? Math.ceil(m * 1.25) : m; }
function openAt(p, t) { return !p.open || inSpan(p.open, t); }
function leaveAt(g, d, from) { var to = d.where && placeNamed(g, d.where); return to ? d.at - travel(g, from || herePlace(g), to, d.at) * M : d.at; }

function readMap(text) {
  var out = {places: [], rush: null, rounds: [], start: "", serves: {}};
  dropOwn(text || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").forEach(function(l) {
    var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/), k = m && norm(m[1]); if(!m || !MAPKEYS.test(k)) return;
    var c = m[2].split("|").map(function(x) { return x.trim().replace(/\s*\.$/, ""); }).filter(Boolean), none = function(x) { return !x || /^(rien|aucune?|neant)\b/.test(norm(x)); };
    if(!c.length || none(c[0])) return;
    if(k === "foule") { var spans = spansIn(c[0]); if(!spans.length) spans = spansIn(c.join(" ")); if(spans.length) out.rush = {spans: spans.slice(0, 3), what: short(c.slice(1).filter(function(x) { return !none(x) && !spansIn(x).length; })[0] || "tout le monde se déplace en même temps", 90)}; return; }
    if(k === "habituel") {
      if(c.slice(1).some(function(x) { return /\bdu mois\b|\b(tous les|par|chaque) mois\b|\bmensuel/.test(norm(x)); })) return; // une fois par mois : les échéances s'en chargent
      var r = {what: short(c[0].replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(x) { return x.toLowerCase(); }), 80), days: null, every: 1, from: null, to: null, where: "", miss: "", w: -3};
      c.slice(1).forEach(function(x) {
        var n = norm(x), s = spansIn(x)[0], days = WEEKDAYS.map(function(d, i) { return dayIn(i, n) ? i : -1; }).filter(function(i) { return i >= 0; }), every = n.match(/(?:un jour sur|tous les) (\d+|deux|trois|quatre|cinq)/);
        if(s && r.from === null) { r.from = s[0]; r.to = s[1]; if(!days.length && !every) return; }
        if(/^(heures? )?(strictes?|souples?|fixes?)$/.test(n)) r.soft = /souple/.test(n);
        else if(/^(metier|etudes?|perso\w*)$/.test(n)) { if(!/^perso/.test(n)) r.trade = /^m/.test(n) ? "work" : "study"; }
        else if(/^(un peu|nettement|beaucoup)$/.test(n)) r.w = /beaucoup/.test(n) ? -12 : /nettement/.test(n) ? -7 : -3;
        else if(/^du .+ au /.test(n) && days.length === 2) { var a = n.indexOf(WEEKDAYS[days[0]]) < n.indexOf(WEEKDAYS[days[1]]) ? days : days.reverse(); r.days = []; for(var i = a[0]; ; i = (i + 1) % 7) { r.days.push(i); if(i === a[1]) break; } }
        else if(days.length && !r.days) r.days = days;
        else if(every) r.every = Math.max(1, Number(every[1]) || {deux: 2, trois: 3, quatre: 4, cinq: 5}[every[1]]);
        else if(/en semaine|jours ouvr/.test(n)) r.days = [1, 2, 3, 4, 5]; else if(/week-?end|fin de semaine/.test(n)) r.days = [6, 0];
        else if(/^(tous les (jours|soirs|matins|midis|apres-midis?)|toutes les nuits|chaque )/.test(n)) r.days = null;
        else if(/^(je|j'|me|mon|ma|on)\b/.test(n) && !r.miss) r.miss = short(x, 90);
        else if(!r.where && none(x)) r.nowhere = true; // « rien » : la case suivante est ce qu'il se dira, pas un endroit
        else if(!r.where && !r.nowhere && x.length < 60) r.where = x.replace(/^(?:où|endroit|lieu)\s*:\s*/i, "");
        else if((r.where || r.nowhere) && !r.miss && !none(x)) r.miss = short(x, 90);
      }); delete r.nowhere;
      if(/^(perso\w*|temps perso\w*|etudes?|loisirs?|metier|autre|obligation)$/.test(norm(r.what))) { var own = /^(metier|etude)/.test(norm(r.what)) ? "" : r.trade === "study" ? "avancer dans mes cours" : "un moment à moi"; r.what = own || (r.trade === "work" ? "travail" : "avancer dans mes cours"); if(own) { delete r.trade; r.soft = true; r.w = Math.max(r.w, -3); } }
      if(r.from !== null && out.rounds.length < 20 && !/^(une obligation|obligation) qui revient/.test(norm(r.what))) out.rounds.push(r);
      return;
    }
    var home = c.some(function(x, i) { return i && /^chez (lui|elle|moi|soi)$/.test(norm(x)); }) || /^chez (lui|elle|moi|soi)$/.test(norm(c[0])), p = {name: short(c[0].replace(/\s*\([^()]*\)/g, ""), 45), min: null, way: "", ease: 0, trip: "", open: null, home: home}, serves = [], start = false;
    if(/^(l'endroit|le lieu|un endroit|son chez-soi|l'endroit ou)\b/.test(norm(p.name))) { if(!home) return; p.name = "chez moi"; }
    if(/^chez (lui|elle|soi)$/.test(norm(p.name))) p.name = "chez moi";
    c.slice(1).forEach(function(x) {
      var n = norm(x), bare = x.replace(/^(?:trajet|moyen|en route|on y va)\s*:\s*/i, ""), b = norm(bare);
      if(/^chez (lui|elle|moi|soi)$/.test(n) || none(x)) return;
      if(/^depart\b|^c'est la que/.test(n)) { start = !/\bsi\b/.test(n); return; }
      if(/^(pour|attentes?)\b/.test(n) || p.min !== null && /^\d( ?[,;] ?\d)*$/.test(n)) { serves = (n.match(/\d+/g) || []).map(Number); return; }
      if(/^(ouvert|toujours|ferme|horaires?)/.test(n) || spansIn(x).length) { p.open = spansIn(x)[0] || null; if(p.open && (p.open[1] - p.open[0] + 1440) % 1440 >= 1430 || p.open && p.open[0] === p.open[1] % 1440) p.open = null; return; }
      if(p.min === null && minsIn(x) !== null) { p.min = minsIn(x); var by = x.replace(/^.*?\d+\s*(?:min\w*|h\w*|jours?)?\s*(?:de chez (?:lui|elle|moi|soi))?[\s,]*/i, ""); if(by.length > 3 && !p.way) p.way = short(by, 40); return; }
      if(/^(penible|neutre|agreable|oppress|desagreable|fatigant|eprouvant|angoiss)/.test(b)) { p.ease = /^(p|o|d|f|e|ang)/.test(b) ? -1 : /^a/.test(b) ? 1 : 0; p.trip = short(bare.replace(/^[^,:;]*[,:;]?\s*/, ""), 90); return; }
      if(!p.way && bare.length < 45) p.way = short(bare, 40); else if(!p.trip) p.trip = short(bare, 90);
    });
    var same = out.places.find(function(q) { return norm(q.name) === norm(p.name) || p.home && q.home; });
    if(same) p = same; else { p.min = p.home ? 0 : Math.max(1, Math.min(4320, p.min === null ? 15 : p.min)); if(!p.way && !p.home) p.way = p.min <= 30 ? "à pied" : ""; if(out.places.length < FULL) out.places.push(p); }
    if(start) out.start = p.name; serves.forEach(function(i) { var had = out.places.find(function(q) { return q.name === out.serves[i]; }); if(!had || had.home && !p.home) out.serves[i] = p.name; }); // un endroit précis passe avant « chez lui »
  });
  if(out.places.length && !out.places.some(function(p) { return p.home; })) out.places.unshift({name: "chez moi", min: 0, way: "", ease: 0, trip: "", open: null, home: true});
  return out;
}
function daysText(r) { return r.days ? r.days.map(function(i) { return DAYS[i]; }).join(", ") : r.every > 1 ? "un jour sur " + r.every : "tous les jours"; }
function mapText(g) {
  return g.map.places.map(function(p) { return "ENDROIT : " + (p.home ? [p.name, "chez moi"] : [p.name, p.min + " min", p.way, (p.ease < 0 ? "pénible" : p.ease ? "agréable" : "neutre") + (p.trip ? ", " + p.trip : ""), p.open ? "ouvert de " + clockText(p.open[0]) + " à " + clockText(p.open[1]) : "toujours ouvert"]).filter(Boolean).join(" | "); })
    .concat(g.map.rush ? "FOULE : " + g.map.rush.spans.map(function(s) { return clockText(s[0]) + " à " + clockText(s[1]); }).join(", ") + " | " + g.map.rush.what : [], g.map.rounds.map(function(r) { return "HABITUEL : " + [r.what, daysText(r), clockText(r.from) + " à " + clockText(r.to), r.where || "rien", r.miss, r.w <= -12 ? "beaucoup" : r.w <= -7 ? "nettement" : "un peu", softRound(r) ? "souple" : "stricte", r.trade ? r.trade === "study" ? "études" : "métier" : ""].filter(Boolean).join(" | "); })).join("\n");
}
// list : les attentes, dans l'ordre où l'IA les a numérotées.
// Un endroit est ouvert quand le héros y a ses habitudes : le restaurant du dîner ne ferme pas à 14 h 30.
function keepOpen(g) {
  var wide = function(where, from, to) { var p = where && placeNamed(g, where); if(!p || !p.open || p.open[0] >= p.open[1] || to > 1440 || to <= from) return; p.open = [Math.min(p.open[0], from), Math.max(p.open[1], to)]; };
  g.map.rounds.forEach(function(r) { wide(r.where, r.from, r.from + lasts(r)); }); g.duties.forEach(function(d) { if(d.at && !d.body) { var m = (d.at - midnight(d.at)) / M; wide(d.where, m, Math.min(1440, m + 90)); } });
}
function setMap(g, made, list) {
  var old = g.map; if(!made.places.length) return false;
  g.map = {places: made.places, rush: made.rush, rounds: made.rounds, here: "", road: undefined, trips: old ? old.trips : 0};
  var here = old ? placeNamed(g, old.here) : made.start ? placeNamed(g, made.start) : placeNamed(g, g.place), home = made.places.find(function(p) { return p.home; });
  if(!here && !old && g.kit && g.atHome) here = home;
  if(!here && !old && g.place && made.places.length < FULL + 1) g.map.places.push(here = {name: short(g.place, 45), min: 15, way: "à pied", ease: 0, trip: "", open: null, home: false});
  g.map.here = (here || home).name; if(g.kit) g.atHome = !!(here || home).home;
  Object.keys(made.serves).forEach(function(i) { var d = (list || [])[i - 1]; if(d) g.duties.concat(d).forEach(function(x) { if(x === d || !x.where && x.what === d.what) x.where = made.serves[i]; }); });
  // « payer Valérie » se fait chez Valérie : le nom passe avant le numéro que donne l'IA.
  g.duties.forEach(function(d) {
    if(d.body || !Object.keys(made.serves).length || !d.where) return; var hit = function(p) { return placeWords(p.name).some(function(w) { return w.length > 3 && new RegExp("\\b" + w + "\\b").test(norm(d.what)); }); }, all = g.map.places.filter(hit);
    if(all.length === 1) d.where = all[0].name;
  });
  g.duties.forEach(function(d) { if(d.where && !placeNamed(g, d.where)) delete d.where; });
  g.map.rounds.forEach(function(r) { if(r.where && !placeNamed(g, r.where) && r.where.length < 40 && !/^(je|j'|on|tu|rien)\b/.test(norm(r.where))) g.map.places.push({name: r.where, min: 20, way: "à pied", ease: 0, trip: "", open: null, home: false}); var p = r.where && placeNamed(g, r.where); r.where = p ? p.name : ""; });
  // Apprendre seul chez soi n'est pas un cours, sauf pour qui étudie.
  if(!isStudy(g.job ? g.job.what : L(g).who) && !g.study) g.map.rounds.forEach(function(r) { if(r.trade === "study" && ((placeNamed(g, r.where) || {home: true}).home || !/\b(cours|classe|formation|lecons?|td|tp|diplome|examen|certificat|ecole|lycee|faculte|universite)\b/.test(norm(r.what + " " + r.where)))) delete r.trade; });
  // Réviser à la bibliothèque n'est pas un cours non plus : personne n'y fait l'appel.
  g.map.rounds.forEach(function(r) { if(r.trade === "study" && !/\b(cours|td|tp|classe|amphi|seminaire)\b/.test(norm(r.what)) && /\b(revis\w*|travail personnel|devoirs|avancer|biblio\w*)\b/.test(norm(r.what + " " + r.where))) { delete r.trade; r.soft = true; r.w = Math.max(r.w, -3); } });
  // Deux lignes pour la même chose aux mêmes heures : une seule, tous ses jours.
  g.map.rounds = g.map.rounds.filter(function(r, i, all) { var twin = all.slice(0, i).find(function(q) { return q.days && r.days && norm(q.what) === norm(r.what) && q.from === r.from && q.to === r.to && q.where === r.where && q.trade === r.trade; }); if(twin) twin.days = twin.days.concat(r.days.filter(function(d) { return twin.days.indexOf(d) < 0; })).sort(); return !twin; });
  // On n'est pas à deux endroits à la fois : la première habitude écrite, l'obligation, garde ses heures.
  g.map.rounds = clearClashes(old ? g.map.rounds : holdHours(g.map.rounds, L(g).phrase));
  if(old) g.map.rounds.forEach(function(r) { var was = old.rounds.find(function(x) { return x.what === r.what && x.from === r.from; }); if(was) { if(was.off) r.off = was.off; if(was.since) r.since = was.since; } });
  else g.duties = settleDuties(g, g.duties);
  if(!old) keepOpen(g);
  g.duties = g.duties.filter(function(d) { return !(d.round && d.at > g.t); });
  keepRounds(g, !old && !g.n); return true;
}
// Une obligation qui revient devient une attente la veille ; elle ne se met pas en travers d'un rendez-vous déjà pris.
function keepRounds(g, begun) {
  if(!g.map) return;
  var midnight = g.t - ((g.t % DAY) + DAY) % DAY;
  g.map.rounds.forEach(function(r, i) {
    for(var k = 0; k < 2; k++) {
      var day = midnight + k * DAY, at = day + r.from * M;
      var long = (r.to - r.from + 1440) % 1440 || 60, on = at <= g.t && begun && long >= 60 && r.where && r.where === g.map.here && at + long * M > g.t + 20 * M; // la partie commence en plein service
      if(at <= g.t && !on || at > g.t + 30 * H || r.last !== undefined && at <= r.last || !runs(r, day)) continue;
      r.last = at; if(g.duties.some(function(d) { return d.round && d.at === at && d.base === r.what; })) continue; // déjà écrit
      var twin = g.duties.find(function(d) { return d.at && !(r.trade && (d.round || d.where !== r.where && !(d.where === undefined && alike(d.what, r.what)))) && (Math.abs(d.at - at) < H || on && d.where === r.where && d.at < at + long * M); });
      // « Gérer les stocks » à 9 h à l'entrepôt, c'est la journée de travail elle-même ; « rendre le dossier » s'y ajoute sans la remplacer.
      if(twin && r.trade) { if(!twin.guest && !twin.goal && !twin.job && !twin.promise && !twin.spent && !twin.cost && !/\b(rendre|remettre|reunion|presenter|passer|oral|expose|rendez-vous|entretien|signer|livrer)\b/.test(norm(twin.what)) && !folkOf(g).some(function(x) { return named(x.name, twin.what); })) g.duties = g.duties.filter(function(d) { return d !== twin; }); twin = null; }
      // « Se rendre au lycée à 8 h 35 » puis « cours à 9 h » : une seule obligation, la vraie.
      if(twin && !twin.guest && !twin.goal && !twin.long && twin.at <= at && (!twin.where || twin.where === r.where) && /^(se rendre|aller|arriver|partir|rejoindre|etre) (?:a |a l'|au |en |pour |vers |a la |le |la )/.test(norm(twin.what))) { g.duties = g.duties.filter(function(d) { return d !== twin; }); twin = null; }
      if(twin) { if(!twin.long && twin.where && twin.where === r.where) twin.long = Math.max(30, Math.round((at + long * M - twin.at) / M)); continue; } g.ids = (g.ids || 0) + 1;
      var exam = examOn(g, r, day);
      g.duties.push({id: "r" + g.ids, round: true, base: r.what, trade: r.trade, exam: exam ? exam.kind : undefined, what: roundName(g, r, day), at: at, soft: softRound(r) || undefined, due: on ? at + long * M : at + slack({soft: softRound(r)}) * M, lead: 20, long: long, spent: on ? Math.max(1, Math.round((g.t - at) / M)) : undefined, where: r.where, q: "@ a-t-~il pris part à ceci : " + r.what + " ?", miss: [r.miss || "J'ai manqué ceci : " + r.what, r.w]});
    }
  });
  markWork(g);
}
// Sans précision, une petite habitude courte (appeler sa mère) est souple ; le travail, les cours et le reste ont leur heure.
function softRound(r) { return r.soft === undefined ? Math.abs(r.w) <= 3 && !r.work && r.to !== null && (r.to - r.from + 1440) % 1440 < 45 : !!r.soft; }
function softIn(text) { var n = norm(text); return !/\b(exactement|stricte?)\b/.test(n) && /\bvers j\b|\bsouple\b/.test(n); }
// « le marché, 15 min » : un endroit connu, ou un nouveau si l'on sait à combien il est ; « chez Lise » se place d'après où elle habite.
function siteFor(g, text, guess) {
  if(!g.map || !text || /^\W*(rien|aucun)/i.test(text)) return "";
  var name = text.replace(/,.*$/, "").replace(/^(?:devant|dans|à|au|aux) (?:(?:le|la|les) |l')?/i, "").trim(), spot = placeNamed(g, name), far = minsIn((text.match(/,\s*(.+)$/) || [])[1] || ""), host = !spot && !far && homeTo(g, "je vais " + name); if(host) return host.name;
  if(!far && guess && /^(?:l[ea] |les |l')?[A-ZÀ-Ýa-zà-ÿ]/.test(name) && !/\b(definir|decider|preciser|quelque part|dehors|telephone|la-bas|ici|endroit|sortie|inconnue?)\b/.test(norm(name))) far = guess;
  if(!spot && far) spot = addPlace(g, {name: short(name, 45), min: Math.max(1, Math.min(600, far)), way: far <= 30 ? "à pied" : "", ease: 0, trip: "", open: null, home: false, found: true});
  return spot ? spot.name : "";
}
// ───── Ce qui se convient en parlant : un rendez-vous pris, déplacé ou annulé dans la scène ─────
var MEETQ = "À la fin de la scène, un moment à venir est-il convenu entre @ et quelqu'un, avec l'accord des deux : un nouveau rendez-vous, ou un rendez-vous déjà prévu qu'on déplace ou qu'on annule (une proposition sans réponse, un refus ou un vague « à bientôt » ne compte pas ; une annulation compte même si l'autre le prend mal) ?";
function movable(g, p) { return g.duties.filter(function(d) { return !d.body && d.at && d.at > p.to && !d.spent && !(d.round && d.trade); }).sort(function(a, b) { return a.at - b.at; }).slice(0, 10); }
// Les heures dites, en minutes : « 17 h », « 18 heures 30 », « vers trois heures », « à midi ». Une durée (« une heure plus tard ») n'en est pas une.
var HOURWORDS = ["zero", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf", "vingt"];
function hoursIn(text) {
  var out = [], n = norm(text).replace(/’/g, "'"), m, r = new RegExp("(\\b(?:a|vers|pour|des|dit|dans|pendant|durant|de|d'|encore) ?)?(?<![a-z0-9-])(\\d{1,2}|" + HOURWORDS.slice().reverse().join("|") + ") ?(?:heures?|h|:)(?![a-z])(?: ?(\\d{2})(?!\\d)| (et demie|trente|et quart|quinze))?(?! ?(?:plus (?:tard|tot)|de |apres|avant|d'))", "g");
  while((m = r.exec(n))) {
    var w = (m[1] || "").trim(), h = /^\d/.test(m[2]) ? Number(m[2]) : HOURWORDS.indexOf(m[2]); if(/^(dans|pendant|durant|encore|d')$/.test(w) || h === 1 && !/^(a|vers|pour|des)$/.test(w) || h > 23) continue;
    out.push(h * 60 + (m[3] ? Math.min(59, Number(m[3])) : /demie|trente/.test(m[4] || "") ? 30 : m[4] ? 15 : 0));
  }
  if(/\b(a|vers|pour|avant) midi\b/.test(n)) out.push(720); return out.filter(function(x, i) { return out.indexOf(x) === i; });
}
// Ce qui s'est dit, sans la narration : les paroles du joueur et les répliques.
function voiced(list) { return list.map(function(x) { return x.me ? x.text : spoken(x.text).join("\n"); }).join("\n"); }
var CANCELS = /\b(annul\w*|decommand\w*|(?:peux|pourrai|vais) (?:plus|pas|pas pouvoir) (?:venir|etre la|y aller)|viendrai pas|viens (?:plus|pas))\b/;
// L'IA se trompe d'heure, ou prend une proposition pour un accord. Une heure ne compte que si le joueur l'a écrite, ou si elle était déjà sur la table quand il a répondu.
// c : {text: ce que le joueur écrit, told: la scène, before: les échanges d'avant}
function soundMeet(g, x, c) {
  if(!c || x.kind === "annule") return x;
  var same = function(a, b) { return Math.abs(a - b) % 720 === 0; }, mins = Math.round((x.at % DAY) / M), old = x.id && g.duties.find(function(d) { return d.id === x.id; }), known = hoursIn(voiced([{me: true, text: c.text}].concat(c.before))), now = hoursIn(spoken(c.told).join("\n")), was = old && old.at ? Math.round((old.at % DAY) / M) : null, set = function(m) { if(m < 480 && mins >= 720) m += 720; x.at = Math.floor(x.at / DAY) * DAY + m * M; return x.at > g.t ? x : null; };
  var shift = /plus t(ard|ot)|decal|avanc|repouss|recul|retard/.test(norm(c.text)), heard = norm(c.text + "\n" + spoken(c.told).join("\n") + "\n" + voiced(c.before));
  if(x.where && !placeWords(x.where).some(function(w) { return w.length > 2 && heard.indexOf(w) >= 0; })) x.where = "";
  if(x.kind === "deplace" && shift) { var fresh = now.filter(function(m) { return was === null || !same(m, was); }); return fresh.some(function(m) { return same(m, mins); }) || !fresh.length ? x : fresh.length === 1 ? set(fresh[0]) : null; }
  if(known.some(function(m) { return same(m, mins); })) return x;
  if(known.length === 1) return set(known[0]);
  if(known.length || now.length) return null; // proposée à l'instant : on attend la réponse du joueur
  if(x.kind === "pris") { x.loose = true; return x; } return null;
}
function meetAsk(g, scene, p) {
  var days = []; for(var i = 0; i < 8; i++) days.push("J+" + i + " " + dayOf(p.to + i * DAY));
  return "Lis la scène, puis note les rendez-vous qui y sont convenus entre " + L(g).name + " (« je » dans la scène) et quelqu'un d'autre.\n\nMAINTENANT : " + when(p.to) + ".\nJOURS : " + days.join(" ; ") + ".\nDÉJÀ PRÉVU :\n" + (movable(g, p).map(function(d, i) { return (i + 1) + ". " + dutyText(d); }).join("\n") || "rien") + (g.map ? "\nENDROITS : " + fill(L(g), placeList(g)) + "." : "") + (g.story.length > 4 ? "\n\nJUSTE AVANT, pour comprendre de quoi et avec qui l'on parle :\n" + g.story.slice(-6, -2).map(function(x) { return (x.me ? "> " : "") + x.text; }).join("\n\n").slice(-1800) : "") + weekNote(g) + "\n\nSCÈNE :\n" + scene
    + "\n\nÉcris une ligne par rendez-vous, trois au plus, sans rien d'autre :\nPRIS | ce que " + L(g).name + " fera, à l'infinitif, en peu de mots | avec qui | J+1 HH:MM | stricte ou souple | l'endroit s'il est dit : un des ENDROITS, ou un nouveau avec ses minutes de trajet ; sinon, ou si l'on se parle seulement à distance, rien\nDÉPLACÉ | numéro de ce qui était prévu | J+1 HH:MM | stricte ou souple\nANNULÉ | numéro de ce qui était prévu\n\nStricte : on attend à l'heure dite (soin, travail, cours, train, réservation). Souple : on se retrouve à peu près vers cette heure (un café, une visite, un coup de main). L'heure est celle qui a été dite, jamais une autre. Se revoir là où l'on se voit d'habitude, comme « on se capte en cours demain », n'est pas un rendez-vous. Sans jour ni moment dits, ou si l'un des deux n'est pas d'accord, n'écris pas la ligne. S'il n'y a rien, écris : rien";
}
function parseMeets(g, raw, p, c) {
  var list = movable(g, p), day0 = Math.floor(p.to / DAY) * DAY, none = function(x) { return !x || /^(rien|aucune?|personne|inconnue?|un inconnu|quelqu'un|non precise)\b/.test(norm(x)); }, facing = c ? (facedBy(g, p)[0] || {name: ""}).name : "";
  var rows = dropOwn(raw || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) {
    var c = l.replace(/^[\s\-•\d.)]*/, "").replace(/^([A-Za-zÀ-ÿ]+)\s*:\s*/, "$1 | ").split("|").map(function(x) { return x.trim().replace(/\.$/, ""); }), kind = (norm(c[0]).match(/^(pris|deplace|annule)/) || [])[1], x = c.slice(1).map(function(y) { return /\d\s*[h:]/.test(y) && readMoment(y); }).find(Boolean), t = x ? day0 + x[0] * DAY + x[1] * H + x[2] * M : null, soft = c.some(function(y) { return /^souple/.test(norm(y)); });
    if(!kind || kind !== "annule" && (t === null || t <= p.to + 5 * M)) return null;
    if(kind !== "pris") { var d = list[Number((norm(c[1]).match(/\d+/) || [0])[0]) - 1]; return d ? {kind: kind, id: d.id, at: t, soft: soft} : null; }
    var who = none(c[2]) ? facing : (present(g, c[2])[0] || {name: ""}).name; // PRIS | quoi | qui | quand | sorte | où
    return none(c[1]) ? null : {kind: kind, what: short(c[1].replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(y) { return y.toLowerCase(); }), 80), with: none(c[2]) ? facing : short(c[2], 30), who: who, at: t, soft: soft, where: none(c[5]) ? "" : c[5]};
  }).filter(Boolean).map(function(x) { return soundMeet(g, x, c); }).filter(Boolean).slice(0, 3);
  // « Je peux plus venir, on annule » : cela se dit, l'accord de l'autre n'y change rien.
  if(c && CANCELS.test(norm(c.text)) && !rows.some(function(x) { return x.kind !== "pris"; })) { var mine = list.filter(function(d) { return facing && (d.guest === facing || named(facing, d.what)); }); rows = mine.length === 1 ? [{kind: "annule", id: mine[0].id}] : []; }
  // Se revoir en cours ou au travail, c'est l'ordinaire. Et décaler un rendez-vous n'en crée pas un second avec la même personne.
  var moved = rows.filter(function(x) { return x.kind === "deplace"; }).map(function(x) { return (list.find(function(d) { return d.id === x.id; }) || {}); });
  return rows.filter(function(x) { return x.kind !== "pris" || !(g.map && g.map.rounds.length && /\b(en (cours|classe)|au (lycee|college|travail|boulot|bureau)|a (la fac|l'ecole))\b/.test(norm(x.what)) && !x.where) && !(x.who && c && /decal|plus t(ard|ot)|repouss|avanc/.test(norm(c.text)) && moved.some(function(d) { return d.what && (d.guest === x.who || named(x.who, d.what)); })); });
}
// Rend vrai si quelque chose a été convenu : ce n'est alors pas, en plus, une promesse.
function applyMeets(g, p, rows, say) {
  (rows || []).forEach(function(x, i) {
    if(x.kind === "annule" && p.off) return; // prévenir d'une absence n'annule que les cours ou le travail de ce jour-là
    if(x.kind === "annule") { var gone = g.duties.find(function(d) { return d.id === x.id; }); if(!gone) return; g.duties = g.duties.filter(function(d) { return d !== gone; }); return say("rendez-vous annulé : " + gone.what); }
    var where = x.where ? siteFor(g, x.where, 10) : "", site = where && placeNamed(g, where); if(site && site.open && !x.loose && !openAt(site, x.at)) where = "";
    var sameDay = function(d) { return x.who && (d.guest === x.who || named(x.who, d.what)) && Math.floor((d.at || d.due - H) / DAY) === Math.floor(x.at / DAY); }, old = x.kind === "deplace" ? g.duties.find(function(d) { return d.id === x.id; }) : g.duties.find(function(d) { return !d.body && !d.round && d.guest && sameDay(d) || !d.body && !d.round && d.at && (x.who && (d.guest === x.who || named(x.who, d.what)) && Math.abs(d.at - x.at) < 2 * H || alike(d.what, x.what) && Math.abs(d.at - x.at) < DAY); });
    if(x.kind === "deplace" && !old) return;
    if(old && x.loose) return;
    var same = old && Math.abs(old.at - x.at) < 5 * M; if(old) { old.at = x.at; old.soft = x.soft || undefined; old.due = x.at + slack(old) * M; var moved = where && old.where !== where; if(where) old.where = where; if(same && moved) say("rendez-vous précisé : " + old.what + ", " + where); if(!same) say("rendez-vous déplacé : " + old.what + ", " + when(x.at)); return; }
    var name = x.with && !named(x.with, x.what) && !(x.who && named(x.who, x.what)) ? x.what + " avec " + x.with : x.what, d = {id: "v" + g.n + "_" + i, guest: x.who || undefined, what: name, at: x.at, lead: 20, soft: x.soft || undefined, q: "@ a-t-~il pris part à ceci : " + name + " ?", miss: [x.with ? "J'ai fait faux bond à " + x.with : "J'ai manqué ceci : " + name, x.soft ? -3 : -7]};
    if(x.loose) { d.at = null; d.due = Math.floor(x.at / DAY) * DAY + 24 * H - M; if(where) d.where = where; g.duties.push(d); return say("rendez-vous : " + name + ", " + dayOf(x.at) + ", sans heure dite"); }
    d.due = d.at + slack(d) * M; if(where) d.where = where; g.duties.push(d); say("rendez-vous : " + name + ", " + when(x.at));
  });
  return !!(rows || []).length;
}
function addPlace(g, p) {
  if(g.map.places.length >= FULL + 4) { var i = g.map.places.findIndex(function(x) { return x.found && x.name !== g.map.here && !g.duties.some(function(d) { return d.where === x.name; }); }); if(i >= 0) g.map.places.splice(i, 1); }
  g.map.places.push(p); return p;
}
// La fiche dit parfois où le héros passe ses journées sans en faire une habitude : son métier a quand même des heures.
function workRound(g, rows) {
  if(!g.map || !g.job || g.job.out || g.map.rounds.some(function(r) { return r.from !== null && ((r.to - r.from + 1440) % 1440) >= 120; })) return;
  var away = function(p) { return p && !p.home ? p : null; }, row = (rows || []).find(function(r) { return !r.live && r.span && isHero(g, r.who) && away(placeNamed(g, r.where)); }), at = row && placeNamed(g, row.where), span = row && row.span;
  if(!at) { at = g.map.places.find(function(p) { return away(p) && p.open && (norm(g.job.what).match(/[a-z]{5,}/g) || []).some(function(w) { return placeWords(p.name).some(function(v) { return v.slice(0, 6) === w.slice(0, 6); }); }); }); if(!at) return; span = [at.open[0], Math.min(at.open[1] <= at.open[0] ? at.open[1] + 1440 : at.open[1], at.open[0] + 480) % 1440]; }
  var r0 = {what: "travailler", days: row && row.days || [1, 2, 3, 4, 5], every: 1, from: span[0], to: span[1], where: at.name, miss: "J'ai manqué une journée de travail", w: -7}; g.map.rounds.push(r0); r0.trade = "work"; markWork(g); keepRounds(g, true);
}
function placeList(g) { return (g.map.road ? "en chemin vers " + g.map.road.to + ", encore " + g.map.road.left + " min ; " : "") + g.map.places.map(function(p, i) { return (i + 1) + ". " + p.name + (p.name === g.map.here ? (g.map.road ? " (d'où ~il vient)" : " (ici)") : ", à " + travel(g, herePlace(g), p, g.t) + " min" + (wayTo(herePlace(g), p) ? " " + wayTo(herePlace(g), p) : "") + (openAt(p, g.t) ? "" : ", fermé")); }).join(" ; "); }
// Entrer dans une boutique, c'est changer d'endroit, même si l'IA répond « ici ».
var SHOP = /\b(boutique|magasin|agence|banque|mairie|cabinet|librairie|bijouterie|galerie|musee|bibliotheque|pharmacie|antiquaire|coiffeur|notaire|garage)s?\b/, VENUE = new RegExp(SHOP.source + "|\\b(cafe|restaurant|hotel|gare|hopital|eglise|temple|taverne|auberge|marche|epicerie|boulangerie|cinema|theatre|casino|commissariat)s?\\b");
function newDoor(g, place, text) {
  // Le joueur nomme la porte qu'il pousse, même si l'IA croit qu'il n'a pas bougé.
  var push = norm(text).match(new RegExp("\\b(?:r?entre|pousse la porte|vais|file|fonce|cours|me rends|franchis|passe)\\b (?:vite |aussitot |vers |a |au |dans |de |chez )*(?:l'|le |la |les |un |une )?((?:[a-z-]+ )?" + VENUE.source.split("|\\b(")[0] + "(?: (?:de |d')[a-z]+)?)"));
  if(push && !norm(place).match(VENUE)) { place = push[1]; }
  var name = short((place || "").replace(/\.$/, "").replace(/^(?:à |a |dans )?(?:le |la |les |l'|un |une )/i, ""), 45), told = norm(text), kind = norm(name).match(VENUE), here = norm(g.place + " " + g.map.here);
  if(!kind || told.indexOf(kind[0]) < 0 || here.indexOf(kind[0]) >= 0 || !/\b(r?entre|pousse|passe|franchis|file|fonce|cours|vais|traverse|me rends|rejoins)\b/.test(told)) return null;
  var to = placeNamed(g, name); return to ? (to.name === g.map.here ? null : {name: to.name}) : {name: name, fresh: true, min: 3, way: ""};
}
// Où l'action se termine, d'après Comprendre. Rien n'est inventé : dans le doute, on ne bouge pas.
function readDest(g, said, place, text) {
  if(!g.map) return null;
  var go = text.match(/je me rends ici : ([^.\n]+)/i), sure = go && placeNamed(g, go[1]), c = (said || "").split("|").map(function(x) { return x.trim().replace(/\.$/, ""); }), n = norm(c[0]), i = n.match(/^\D{0,12}(\d+)/), to = null, rest = c.slice(1).join(" ");
  var mins = minsIn((c.slice(1).filter(function(x) { return /\d/.test(x); })[0] || "")), way = (rest.match(/\b(?:en|à|au|par)\s+[A-Za-zÀ-ÿ]+/i) || [""])[0], chosen = way && placeWords(way).length && placeWords(way).every(function(w) { return norm(text).indexOf(w.slice(0, 5)) >= 0; });
  if(sure) return {name: sure.name};
  if(i && Number(i[1]) === 0 || /^(meme|rien|ici)\b/.test(n)) return newDoor(g, place, text);
  // L'IA se trompe parfois de numéro : le nom qu'elle écrit, ou celui que dit le joueur, passe avant.
  if(i) {
    to = g.map.places[i[1] - 1]; var says = c[1] && !/^(en|a|à|au|par)\s/i.test(c[1]) && !/\d/.test(c[1]) && !/^(rien|nom|meme|le nom)\b/.test(norm(c[1])) ? c[1] : "", by = says && placeNamed(g, says), told = norm(text).replace(/\bde chez [a-z-]+/g, " "), all = function(p) { var w = placeWords(p.name); return w.length && w.every(function(x) { return told.indexOf(x) >= 0; }); };
    if(by) to = by;
    else if(says && to && !placeWords(says).some(function(w) { return placeWords(to.name).indexOf(w) >= 0; }) && placeWords(says).some(function(w) { return w.length > 3 && told.indexOf(w) >= 0; })) return {name: short(says.replace(/^(?:le |la |les |l'|un |une )/i, ""), 45), fresh: true, min: mins, way: chosen ? way : ""};
    if(!by && !says && to && !to.home && !all(to) || !by && !says && to && to.home && !/\b(chez moi|maison|rentre\w*|appartement|studio|chambre|lit)\b/.test(told)) { var other = g.map.places.filter(function(p) { return p !== to && p.name !== g.map.here && all(p); }); if(other.length === 1) to = other[0]; }
  }
  else if(n) to = placeNamed(g, /^nouveau/.test(n) ? c[1] || "" : c[0]);
  else to = placeNamed(g, place || "");
  if(to) return to.name === g.map.here ? null : Object.assign({name: to.name}, chosen ? {way: way, min: mins} : {});
  var name = short((/^nouveau/.test(n) ? c[1] || "" : "").replace(/^(?:le |la |les |l'|un |une )/i, ""), 45);
  return name && !/^\d+$/.test(name) && !/^(nom|rien|si nouveau)\b/.test(norm(name)) ? {name: name, fresh: true, min: mins, way: chosen ? way : ""} : null;
}
// Le trajet de ce tour : combien de temps, comment, et ce qu'il fait subir.
function planTrip(g, p) {
  p.trip = p.shut = null; if(!g.map) return;
  var d = g.duties.find(function(x) { return x.id === p.duty; }), from = herePlace(g), want = d && d.where && !p.went ? {name: d.where} : p.dest;
  if(d && d.where && p.dest && p.dest.name === d.where) want = p.dest;
  var road = g.map.road;
  if(road && want && want.name === from.name) { p.trip = {from: "la route", to: from.name, min: Math.max(1, road.done), way: road.way, crowd: "", ease: 0, note: "", home: from.home, add: null, cut: false}; if(p.only) p.min = 1; return; }
  if(!want || want.name === from.name) return;
  var to = placeNamed(g, want.name), min;
  if(!to || want.fresh && norm(to.name) !== norm(want.name)) { min = Math.max(1, Math.min(600, want.min || 10)); to = {name: want.name, min: from.home ? min : Math.max(1, Math.round(Math.sqrt(from.min * from.min + min * min))), way: want.way || (min <= 30 ? "à pied" : ""), ease: 0, trip: "", open: SHOP.test(norm(want.name)) ? [540, 1140] : null, home: false, found: true}; }
  if(to.name === from.name) return;
  var way = want.way || wayTo(from, to), usual = min || apart(from, to), crowd = crowdAt(g, g.t, way);
  min = want.way && want.min ? Math.max(1, Math.min(3 * usual, Math.max(0.2 * usual, want.min))) : crowd ? usual * 1.25 : usual;
  if(p.hurry && onFoot(way)) min *= 0.65;
  var side = to.home ? from : to;
  p.trip = {after: !!p.after, from: from.name, to: to.name, min: Math.max(1, Math.ceil(min)), way: way, crowd: crowd ? g.map.rush.what : "", ease: want.way ? 0 : side.ease, note: want.way ? "" : side.trip, home: to.home, add: g.map.places.indexOf(to) < 0 ? to : null, cut: false};
  if(road && road.to === to.name) p.trip.min = Math.max(1, road.left);
  if(onFoot(way) && !p.gesture && g.kit) p.gesture = p.hurry ? "courir" : p.trip.min >= 20 ? "marcher longtemps" : "";
  var there = g.t + (p.trip.min + (p.after ? p.min : 0)) * M;
  if(p.only || p.timed && onFoot(way) && p.min <= p.trip.min + 5 && p.min >= p.trip.min - 10 && /\b(march|trajet|route|promen)/.test(norm(p.stake + " " + (p.said || "")))) p.min = 1; // « je marche dix minutes jusqu'au parc » : c'est le trajet
  if(!openAt(to, there) && !g.duties.some(function(x) { return x.at && x.where === to.name && Math.abs(x.at - there) < 2 * H; })) { p.shut = {name: to.name, opens: clockSay(to.open[0])}; if(!p.only) { p.hard = "impossible"; p.min = Math.min(p.min, 5); } }
}
function longDay(g, p) { var d = g.duties.find(function(x) { return x.id === p.duty; }); return !!d && d.long >= 300 && !p.wait && !p.sleep && p.to - p.start >= 5 * H; }
function starts(g, p, d) { return !!(d.round && (d.long >= 60 || d.trade && d.long >= 30) && !d.spent && d.id !== p.duty && !p.sleep && !p.trip && g.map && !g.map.road && d.where === g.map.here && d.at > p.from && d.at <= p.to); }
function tripFacts(g, p) {
  var t = p.trip, out = []; if(!t) return out; var from = t.from === "la route" || g.map.road ? "" : "@ part d'ici : " + t.from + ", et de nulle part ailleurs.";
  if(t.after) return ["Tout se passe d'abord ici : " + t.from + ", jusqu'à " + hour(p.to - t.min * M) + ". Puis @ s'en va jusqu'ici : " + t.to + ", " + t.min + " minutes" + (t.way ? ", " + t.way : "") + " : une ou deux phrases, et la scène finit à l'arrivée."];
  if(t.cut) return (from ? [from] : []).concat(["@ est encore en chemin vers ceci : " + t.to + ". ~il n'est pas arrivé~e : arrête-toi en route."]);
  if(from) out.push(from); out.push("@ va d'abord jusqu'ici : " + t.to + ". Le trajet dure " + t.min + " minutes" + (t.way ? ", " + t.way : "") + (p.hurry ? ", en se pressant" : "") + " : une ou deux phrases, puis la suite se passe là-bas.");
  if(t.home) out.push("@ est arrivé~e chez ~lui, à l'intérieur, la porte refermée.".replace("~lui", L(g).she ? "elle" : "lui"));
  if(t.crowd) out.push("C'est l'heure où tout le monde se déplace : " + t.crowd + ". Montre ce que son corps en subit" + (g.kit && (held(g) || weight(g) > room(g) / 2) ? ", encombré~e par ce qu'~il porte" : "") + ".");
  else if(t.note && t.ease) out.push("En route, son corps sent ceci : " + t.note + ".");
  if(p.only) out.push("@ ne fait que venir jusqu'ici : arrête-toi à l'arrivée. ~il n'y commence rien, ne signe rien, ne règle rien.");
  var back = g.duties.find(function(d) { return d.left && d.where === t.to; }); if(back) out.push("@ revient après être parti~e en plein milieu, à " + hour(back.left) + ", de ceci : " + back.what + ". Quelqu'un sur place l'a remarqué, et le montre.");
  if(p.shut) out.push("C'est fermé à cette heure, montre-le : " + p.shut.name + ", qui ouvre à " + p.shut.opens + ". Personne n'est là pour lui ouvrir.");
  return out;
}
function applyTrip(g, p, say) {
  var t = p.trip; if(!g.map || !t) return;
  if(t.cut) { var gone = Math.round((p.to - p.from) / M), was = g.map.road && g.map.road.to === t.to ? g.map.road.done : 0; g.map.road = {to: t.to, way: t.way, done: was + gone, left: Math.max(1, t.min - gone)}; if(g.kit) g.atHome = false; g.place = "en chemin, " + t.to; say("en chemin vers " + t.to); return; }
  delete g.map.road;
  if(t.add && !placeNamed(g, t.add.name)) { addPlace(g, t.add); say("endroit découvert : " + t.add.name); }
  g.map.here = (placeNamed(g, t.to) || herePlace(g)).name; g.map.trips = (g.map.trips || 0) + 1; if(!p.place) g.place = g.map.here; if(p.shut && !t.after) { g.out = true; g.place = "devant la porte fermée, " + g.map.here; say("resté dehors, c'est fermé"); }
  say("trajet : " + t.from + " → " + t.to + ", " + t.min + " min" + (t.crowd ? ", dans la foule" : ""));
  if(t.crowd) addLine(g, {key: "trip", what: "En route : " + t.crowd, w: -3, life: "fade"});
  else if(t.ease < 0 && t.min >= 15) addLine(g, {key: "trip", what: "En route : " + (t.note || "le chemin est pénible"), w: -3, life: "fade"});
  else if(t.ease > 0 && t.min >= 5 && !(g.map.calm && g.t - g.map.calm < 12 * H)) { g.map.calm = g.t; addLine(g, {key: "trip", what: "En route : " + (t.note || "le chemin me fait du bien"), w: 3, life: "fade"}); }
}
function mapAsk(life, duties, about) {
  var trip = " | minutes depuis chez lui, comme 20 min | comment il y va d'habitude, comme à pied | pénible, neutre ou agréable, et ce que son corps sent pendant ce trajet | ouvert de HH:MM à HH:MM, ou toujours ouvert", named = life.year < NOWHERE;
  return "Tu prépares un récit de vie. Décris les endroits où va le héros, et ce qui revient dans ses journées : les distances et les trajets comptent, ils prennent du temps et fatiguent.\n\n" + (about || life.source || "").split("\n").filter(function(l) { return !/^(CONSTATS?|GÊNE|PLAISIR|EXCLURE|ÉVÈNEMENT|VÊTEMENT|RANGÉ|SOIN|GOÛT|MARQUE|MEUBLES)/.test(l); }).join("\n")
    + "\n\nATTENTES, avec leur numéro :\n" + duties.map(function(d, i) { return (i + 1) + ". " + d.what; }).join("\n")
    + "\n\nRespecte l'époque, le monde et l'argent de cette vie : les distances et les moyens de se déplacer en dépendent. Chaque endroit a un nom court et précis, en 1 à 4 mots. Les distances varient : certains endroits sont tout près, un ou deux sont loin. Si deux attentes ont lieu au même endroit, écris une seule ligne pour les deux, avec leurs numéros. Si une attente a lieu chez le héros, mets son numéro sur la ligne de chez lui. Une attente sans endroit n'a pas de ligne. Les heures que donne la phrase du joueur passent avant tout, et deux choses HABITUEL ne tombent jamais aux mêmes heures.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n"
    + ["ENDROIT : là où il vit, en 1 à 4 mots | chez lui | départ, seulement si le récit commence là | pour : numéros, ou rien", "ENDROIT : là où le récit commence, seulement si ce n'est pas chez lui, sinon rien | départ" + trip + " | pour : numéros, ou rien"]
      .concat(duties.map(function(d, i) { return duties.findIndex(function(x) { return x.what === d.what; }) === i && d.what !== "rien" ? "ENDROIT : là où se passe ceci : " + d.what + trip + " | pour : " + (i + 1) : ""; }).filter(Boolean).slice(0, 6), ["ENDROIT : là où il travaille ou suit ses cours pour de bon, comme son atelier, son école ou sa faculté, sauf si c'est déjà écrit, sinon rien" + trip, "ENDROIT : là où il trouve de quoi manger ou ce qui lui manque" + trip, "ENDROIT : un endroit où il se sent bien" + trip, "ENDROIT : là où l'on achète, revend ou fait réparer des vêtements dans ce monde, à sa portée, sinon rien" + trip,
        "FOULE : les heures où tout le monde se déplace dans ce monde, comme 7:30 à 9:00, 17:00 à 19:00 | ce qu'on subit alors en route, en peu de mots. Si cela n'existe pas dans ce monde, rien",
        "HABITUEL : une obligation qui revient (travail, cours, soin, service), si cette vie en a une, sinon rien | " + (named ? "les jours, comme lundi, mardi, jeudi" : "tous les jours, ou un jour sur 2") + " | de HH:MM à HH:MM | le nom de l'endroit, pris plus haut | ce que le héros se dira s'il la manque, à la première personne | un peu, nettement ou beaucoup | stricte (on l'attend à l'heure) ou souple (il peut arriver plus tard)",
        "HABITUEL : une autre chose qui revient, avec un proche ou pour lui-même, sinon rien | " + (named ? "les jours" : "tous les jours, ou un jour sur 3") + " | de HH:MM à HH:MM | le nom de l'endroit | ce que le héros se dira s'il la manque, à la première personne | un peu, nettement ou beaucoup | stricte ou souple"]).join("\n");
}
async function makeMap(life, duties, about) {
  var best = "", most = 0;
  for(var i = 0; i < 2; i++) { var raw = keepMap(await ask(mapAsk(life, duties, about))), n = readMap(raw).places.length; if(n >= 3) return raw; if(n > most) { best = raw; most = n; } }
  if(!most) throw new Error("aucun endroit lisible");
  // Un ou deux endroits seulement : l'app ajoute le chez-soi, le travail et le marché qui manquent.
  var seen = readMap(best), spare = plainMap(life, life.place).split("\n").filter(function(l) { return !/chez lui/.test(l) || !seen.places.some(function(p) { return p.home; }); }); return best + "\n" + spare.join("\n");
}
// Sans réponse lisible de l'IA, une carte ordinaire : sans carte, il n'y a ni trajets, ni cours, ni semaine.
var HOMEY = /\b(chez|maison|appart\w*|studio|chambre|logement|domicile|ferme|cabane|lit|cuisine|salon)\b/, IDLE = /\b(retraitee?|chomage|chomeu\w*|sans (emploi|travail|profession)|au foyer|rentiere?)\b/;
function plainMap(life, place) {
  var n = norm(life.who || ""), at = HOMEY.test(norm(place || "")), name = at ? place.split(",")[0].replace(/^\s*(?:dans |à )?(?:son |sa |mon |ma |le |la |un |une )/i, "").trim() : "", study = isStudy(n);
  if(!name || name.length > 30 || /chez/i.test(name)) name = "Chez moi"; name = name.charAt(0).toUpperCase() + name.slice(1);
  var work = study ? (/lyceen|terminale/.test(n) ? "Lycée" : /collegien/.test(n) ? "Collège" : /ecolier|eleve/.test(n) ? "École" : "Faculté") : !n || IDLE.test(n) ? "" : "Lieu de travail";
  return ["ENDROIT : " + name + " | chez lui" + (at ? " | départ" : ""), work && "ENDROIT : " + work + " | 20 min | neutre", "ENDROIT : Magasins | 10 min | à pied | neutre", "ENDROIT : Coin tranquille | 15 min | à pied | agréable"].filter(Boolean).join("\n");
}
// La semaine se demande à part, une fois les endroits connus ; la carte seule n'en donne que deux lignes.
async function addWeek(life, raw) {
  var seen = readMap(raw), week = await makeWeek(life, seen.places).catch(function(e) { console.error(e); return ""; }); if(!week && !seen.rounds.some(function(r) { return r.trade || r.from !== null && lasts(r) >= 120; })) week = plainWeek(life, seen.places);
  return week ? raw.split("\n").filter(function(l) { return !/^HABITUEL/.test(l); }).join("\n") + "\n" + week : raw;
}
// Une vie restée sans carte en reçoit une au tour suivant, avec sa semaine et sa première évaluation.
async function mapNow(g, strict) {
  var life = L(g), list = g.duties.filter(function(d) { return !d.body; }), raw = await makeMap(life, list, sheet(g) + "\nLIEU : " + g.place).catch(function(e) { if(strict && e.message !== "aucun endroit lisible") throw e; console.error(e); return plainMap(life, g.place); });
  setMap(g, readMap(await addWeek(life, raw)), list); workRound(g, []); openWeek(g);
}
async function learnMap(g) {
  if(g.map || g.mapTry || !L(g).source) return; g.mapTry = true;
  try { await mapNow(g, true); save(); } catch(e) { console.error(e); }
}
// « Faculté ;’je vais perdre le fil’ » : deux cases que l'IA a collées.
function keepMap(raw) { return raw.replace(/[*#@~{}[\]<>]/g, "").replace(/[ \t]*;[ \t]*[’'"“«][ \t]*([^|\n]*?)[ \t]*[’'"”»]*[ \t]*(?=\||\n|$)/g, function(_, x) { return /^(je|j['’]|on|me|mon|ma|mes)(?![a-z])/i.test(x) ? " | " + x + " " : " "; }).split("\n").map(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/); return m && MAPKEYS.test(norm(m[1])) ? m[1].toUpperCase() + " : " + m[2].trim() : ""; }).filter(Boolean).join("\n"); }
