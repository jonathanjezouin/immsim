"use strict";
FILES.presence = "3.21.1";
// ───── Qui est où ─────
// Une ligne HABITE par personne, et des lignes PASSAGE pour les endroits où on la trouve d'habitude. Sans cela, l'IA fait entrer n'importe qui n'importe quand.
// g.spots[nom] = {live: "avec" | "pres" | "ville" | "loin" | "", home: où, at: [{where, days, span}]}
var SPOTKEYS = /^(habite|passage)$/;
function presenceAsk(life, places, about) {
  return "Tu prépares un récit de vie. Dis où habite chaque personne et où elle passe ses journées, pour que personne n'apparaisse là où il n'a rien à faire.\n\n" + (about || life.source || "").split("\n").filter(function(l) { return !/^(CONSTATS?|GÊNE|PLAISIR|EXCLURE|VÊTEMENT|RANGÉ|SOIN|GOÛT|MARQUE|MEUBLES|FOULE|APPARENCE|CARACTÈRE|PASSÉ|OBJET|SAVOIR|CACHE|TIRAGE)/.test(l); }).join("\n")
    + "\n\nENDROITS : " + places.map(function(p) { return p.name + (p.home ? " (chez le héros)" : ""); }).join(" ; ")
    + ".\n\nRespecte la fiche à la lettre. « Avec le héros » veut dire sous le même toit, toutes les nuits : quelqu'un qui paie son loyer, l'aide ou vient le voir n'habite pas avec lui. Quelqu'un qui travaille pour une autre personne travaille chez elle, pas chez le héros. En cas de doute, la personne habite ailleurs.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n"
    + life.people.map(function(x) { return "HABITE : " + x.name + " | avec le héros, tout près, même ville ou loin | où, en 1 à 5 mots"; }).join("\n")
    + "\nPuis, seulement pour les personnes qu'on trouve d'habitude dans un des ENDROITS, une ligne chacune :\nPASSAGE : le nom de la personne | le nom d'un des ENDROITS, recopié | les jours, comme lundi, mardi, ou tous les jours | de HH:MM à HH:MM";
}
function keepSpots(raw) { return dropOwn(raw || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/); return m && SPOTKEYS.test(norm(m[1])) && m[2].indexOf("|") > 0 ? m[1].toUpperCase() + " : " + m[2].trim() : ""; }).filter(Boolean).join("\n"); }
async function makePresence(life, places, about) {
  for(var i = 0; i < 2; i++) { var raw = keepSpots(await ask(presenceAsk(life, places, about))); if(/^HABITE/m.test(raw)) return raw; }
  throw new Error("aucune ligne de présence lisible");
}
function readSpots(raw) {
  return keepSpots(raw).split("\n").filter(Boolean).map(function(l) {
    var c = l.replace(/^[^:]*:\s*/, "").split("|").map(function(x) { return x.trim().replace(/\.$/, ""); }), n = norm(c[1]), out = {who: c[0]};
    if(/^HABITE/.test(l)) {
      out.live = /^(non|pas|n'habite pas)\b/.test(n) ? "ville" : /^(avec|chez) (le heros|l'heroine|lui|elle|moi)\b|meme (toit|appartement|maison|logement)/.test(n) ? "avec" : /\bloin\b|autre ville|etranger/.test(n) ? /\b(ville|quartier|arrondissement)\b/.test(norm(c[2])) && !/autre (ville|pays|region)/.test(norm(c[2])) ? "ville" : "loin" : /pres|voisin|meme (immeuble|rue|quartier)/.test(n) ? "pres" : "ville";
      out.home = out.live === "avec" || !c[2] || /^(rien|ou|inconnue?)\b/.test(norm(c[2])) ? "" : short(c[2], 45); return out;
    }
    if(!c[1] || /^(rien|aucun)/.test(n)) return null;
    var rest = c.slice(2).join(" | "), m = norm(rest), days = WEEKDAYS.map(function(d, i) { return dayIn(i, m) ? i : -1; }).filter(function(i) { return i >= 0; });
    if(/\bdu [a-z]+ au [a-z]+/.test(m) && days.length === 2) { var a = m.indexOf(WEEKDAYS[days[0]]) < m.indexOf(WEEKDAYS[days[1]]) ? days : days.reverse(); days = []; for(var i = a[0]; ; i = (i + 1) % 7) { days.push(i); if(i === a[1]) break; } }
    else if(!days.length && /en semaine|jours ouvr/.test(m)) days = [1, 2, 3, 4, 5]; else if(!days.length && /week-?end/.test(m)) days = [6, 0];
    out.where = c[1]; out.days = days.length ? days : null; out.span = spansIn(rest)[0] || null; return out;
  }).filter(Boolean);
}
// more : une suite de vie ne change que les personnes dont elle parle.
function setSpots(g, rows, more) {
  if(!g.map || !rows.length) return false;
  var out = more && g.spots || {}, fresh = {};
  rows.forEach(function(r) {
    var x = folkOf(g).find(function(y) { return norm(y.name) === norm(r.who); }) || present(g, r.who)[0]; if(!x) return;
    var s = out[x.name] = out[x.name] || {live: "", home: "", at: []};
    if(r.live) { s.live = r.live; s.home = r.home; return; }
    var to = placeNamed(g, r.where); if(!to) return;
    if(more && !fresh[x.name]) { fresh[x.name] = true; s.at = []; }
    if(s.at.length < 4) s.at.push({where: to.name, days: r.days, span: r.span});
  });
  // Un enfant « loin, chez sa mère » vit là où vit sa mère.
  Object.keys(out).forEach(function(n) { var s = out[n]; if(s.live === "loin" && s.home && Object.keys(out).some(function(m) { return m !== n && /^(ville|pres)$/.test(out[m].live) && named(m, s.home); })) s.live = "ville"; });
  g.spots = out; return true;
}
function passes(at, t, slack) {
  return [0, -(slack || 0), slack || 0].some(function(d) { var x = t + d * M, day = new Date(x).getUTCDay(), late = at.span && at.span[0] > at.span[1] && inSpan([0, at.span[1]], x); return (!at.days || at.days.indexOf(late ? (day + 6) % 7 : day) >= 0) && (!at.span || inSpan(at.span, x)); });
}
// Le travail du héros : la personne qui décide de sa place y est pendant ses heures.
function shiftAt(g, name, t, slack) { return g.map.rounds.some(function(r) { return r.work && r.where === name && r.from !== null && passes({days: r.days, span: r.to === null ? [r.from, (r.from + 480) % 1440] : [r.from, r.to]}, t, slack); }); }
function bossOf(g, x) { return !!(g.job && !g.job.out && g.job.boss === x.name); }
function ownsPlace(g, x, name) { return named(x.name, name) || byFirst(g, x, name) || called(g, x, "mon " + name.replace(/^chez\s+/i, "").replace(/^(mon|ma|mes)\s+/i, "")) || /\bparents\b/.test(norm(name)) && /^(pere|mere)$/.test(kinOf(g, x)); }
// « here », « away », ou rien quand on n'en sait pas assez pour trancher.
function presenceAt(g, x, name, t, slack) {
  if(!g.map) return "";
  var to = placeNamed(g, name), s = (g.spots || {})[x.name]; if(!to) return ""; if(slack === undefined) slack = 30;
  if(bossOf(g, x) && shiftAt(g, to.name, t, slack)) return "here";
  if(!s) return "";
  if(s.at.some(function(a) { return a.where === to.name && !(to.home && /^(pres|ville|loin)$/.test(s.live) && (!a.span || ((a.span[1] - a.span[0] + 1440) % 1440 || 1440) > 16 * 60) && !a.days) && passes(a, t, slack); })) return "here"; // un voisin de palier n'habite pas chez le héros
  if(!to.home && ownsPlace(g, x, to.name)) return "here";
  if(s.live === "avec" && to.home) return s.at.some(function(a) { return a.where !== to.name && a.span && passes(a, t, 0); }) ? "away" : "here";
  return s.live || to.home || s.at.some(function(a) { return a.where === to.name; }) ? "away" : "";
}
// Où l'on peut trouver quelqu'un en ce moment, si on le sait.
function whereNow(g, x, t) { var p = g.map && g.map.places.find(function(y) { return presenceAt(g, x, y.name, t) === "here"; }); return p ? p.name : ""; }
function spotNote(g, name, mine) {
  var s = (g.spots || {})[name], me = mine ? "moi" : "le héros"; if(!s) return "";
  var live = {avec: "habite avec " + me, pres: "habite tout près", ville: "habite dans la même ville", loin: "habite loin d'ici"}[s.live] || "", out = live ? [live + (s.home ? " (" + s.home + ")" : "")] : [];
  if(s.at.length) out.push("passe à cet endroit : " + s.at.map(function(a) { return a.where + (a.days || a.span ? ", " + [a.days ? a.days.map(function(i) { return DAYS[i]; }).join(", ") : "", a.span ? "de " + clockText(a.span[0]) + " à " + clockText(a.span[1]) : ""].filter(Boolean).join(" ") : ""); }).join(" ; "));
  return out.join(" ; ");
}
// Les gens de la scène qui vient : sûrs d'être là, absents, ou venus d'ailleurs pour l'évènement.
function castOf(g, p, text) {
  var out = {here: [], away: [], comes: [], left: []}; if(!g.map) return out;
  var leave = p.trip && !p.trip.after, place = p.trip && !p.trip.cut ? p.trip.after ? p.trip.from : p.trip.to : g.map.road ? "" : g.map.here, near = around(g).map(function(x) { return x.name; }), duty = g.duties.find(function(d) { return d.id === p.duty; }), event = p.event ? eventOf(g, p).text : "";
  var asks = g.duties.filter(function(d) { return !d.body && (d === duty || d.at && d.at > p.from - H && d.at < p.to + 30 * M) && (!d.where || d.where === place); });
  folkOf(g).forEach(function(x) {
    var n = x.name, said = function(s) { return named(n, s) || byFirst(g, x, s) || called(g, x, s); }, states = [p.start, (p.start + p.to) / 2, p.to].map(function(t) { return place ? presenceAt(g, x, place, t) : (g.spots || {})[n] ? "away" : ""; }); if(p.trip && p.trip.after) states.push(presenceAt(g, x, p.trip.to, p.to)); // on part à la fin : ceux d'ici, puis ceux de là-bas
    if(asks.some(function(d) { return said(d.what); }) || states.indexOf("here") >= 0) return out.here.push(n);
    if(near.indexOf(n) >= 0) {
      if(!leave && !p.sleep) return out.here.push(n);
      if(p.trip && new RegExp("\\b(avec|emmene|accompagne|ensemble)\\b").test(norm(text || "")) && said(text || "")) return out.here.push(n);
      if(p.trip) return out.left.push(n);
      return;
    }
    if(states.indexOf("away") < 0) return;
    var h = new Date(p.to).getUTCHours(), live = ((g.spots || {})[n] || {}).live;
    if(event && said(event) && live !== "loin" && h >= 8 && h < 22) return out.comes.push(n);
    out.away.push(n);
  });
  return out;
}
function presenceFacts(g, p, text) {
  if(!g.map || !g.spots) return [];
  var c = castOf(g, p, text), out = p.trip || g.map.road ? [] : ["Toute la scène se passe ici, nulle part ailleurs : " + (p.place || g.place) + "."], home = p.trip && !p.trip.cut ? p.trip.home : !g.map.road && !!(herePlace(g) || {}).home, why = function(n) { var x = folkOf(g).find(function(y) { return y.name === n; }), s = g.spots[n] || {}, now = whereNow(g, x, p.to); return n + (now ? " (en ce moment : " + now + ")" : s.home ? " (" + s.home + ")" : ""); };
  if(c.here.length) out.push("Peuvent être là, si la scène en a besoin : " + c.here.join(", ") + ".");
  else if(home && !c.comes.length) out.push("@ est seul~e chez ~lui : personne d'autre dans la pièce, ni famille, ni employé, ni voisin.");
  if(c.left.length && p.trip) out.push("Ne font pas le trajet avec @ et restent derrière, sauf si le joueur les emmène : " + c.left.join(", ") + ".");
  if(p.absent) out.push("Le joueur agit comme si " + p.absent + " était devant lui, mais il n'y a personne : le geste tombe dans le vide, @ s'en aperçoit et reste là où ~il est.");
  if(c.away.length) out.push("Ne sont PAS là, et n'entrent pas : " + c.away.map(why).join(", ") + ". On ne les voit pas, on ne les entend pas dans la pièce ; on ne peut les joindre que de loin, par ce qui existe dans ce monde. Seule exception : leur venue à cette heure était déjà convenue dans le récit. Si le joueur fait comme si l'une de ces personnes était devant lui, montre simplement qu'elle n'y est pas.");
  if(c.comes.length) out.push("N'est pas là au début : " + c.comes.map(why).join(", ") + ". Si l'évènement l'exige, montre son arrivée depuis dehors ; sinon cela passe par un message ou un appel.");
  return out.map(function(x) { return x.replace(/~lui/g, L(g).she ? "elle" : "lui"); });
}
// Pour comprendre le joueur : servir quelqu'un, c'est aller là où il est.
function whoWhere(g) {
  if(!g.map || !g.spots) return "";
  var c = castOf(g, {from: g.t, start: g.t, to: g.t + M}, "");
  return "\nQUI EST OÙ EN CE MOMENT : ici : " + (c.here.join(", ") || "personne") + folkOf(g).filter(function(x) { return c.here.indexOf(x.name) < 0 && g.spots[x.name]; }).map(function(x) { var now = whereNow(g, x, g.t), s = g.spots[x.name]; return " ; " + x.name + " : " + (now || (s.live === "avec" ? "pas ici" : "chez soi, " + (s.home || (s.live === "loin" ? "loin" : "ailleurs")))); }).join("") + ".";
}
// Le joueur agit sur quelqu'un qui n'est pas là : si on sait où il est, le héros y va ; sinon le récit montrera l'absence.
var BYHAND = /\b(?:je|j'|me|m')\s*(?:lui |leur |le |la |l')?(?:souris|fais entrer|sers|apporte|tends|donne|rends|aide|embrasse|serre|rejoins|retrouve|montre|remets|accueille|debarrasse|prends la commande)\b/, SPEAKS = /\b(?:je|j')\s*(?:lui |leur |l')?(?:dis|parle|demande|explique|reponds|salue|annonce|avoue|previens)\b/, REMOTE = /\b(appel\w*|telephon\w*|ecri[stv]\w*|message|messages|sms|texto|lettre|mail|mel|courrier|telegramme|visio|repondeur|imagin\w*|souvien\w*|pense|reve)\b/;
function pullOf(g, text) {
  if(!g.map || g.map.road) return null;
  var bare = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")), hand = BYHAND.test(bare); if(REMOTE.test(bare) || !hand && !SPEAKS.test(bare)) return null;
  var near = around(g).map(function(x) { return x.name; }), who = folkOf(g).find(function(x) { return (named(x.name, bare) || byFirst(g, x, (text || "").replace(/«[^»]*»/g, " ")) || called(g, x, bare)) && near.indexOf(x.name) < 0 && presenceAt(g, x, g.map.here, g.t) !== "here"; }); if(!who) return null;
  var to = g.map.places.find(function(p) { if(p.home || p.name === g.map.here) return false; var t = g.t + travel(g, herePlace(g), p, g.t) * M; return bossOf(g, who) && shiftAt(g, p.name, t, 60) || hand && openAt(p, t) && presenceAt(g, who, p.name, t, 30) === "here" && !ownsPlace(g, who, p.name); });
  return to ? {name: to.name} : null;
}
// « Je marche jusqu'à chez Elsa » : chacun habite quelque part, même si la carte ne le dit pas encore.
function homeTo(g, text) {
  var m = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")).match(/(?<!\bde )\bchez (?!moi|nous|lui|elle|soi)(.{2,40})/); if(!g.map || !m || !MOVES.test(norm(text))) return null;
  var said = m[1].split(/[.,;:!?]| et | pour | puis /)[0], x = folkOf(g).find(function(y) { return named(y.name, said) || byFirst(g, y, said) || called(g, y, said) || placeWords(y.name).some(function(w) { return w.length > 2 && placeWords(said).indexOf(w) >= 0; }); }), s = x && (g.spots || {})[x.name]; if(!s || s.live === "avec") return null;
  var had = g.map.places.find(function(p) { return !p.home && /^chez /.test(norm(p.name)) && ownsPlace(g, x, p.name); }) || addPlace(g, {name: "Chez " + x.name, min: {pres: 4, loin: 180}[s.live] || 35, way: s.live === "loin" ? "" : "à pied", ease: 0, trip: "", open: null, home: false, found: true});
  return had.name === g.map.here ? null : {name: had.name};
}
// Agir de ses mains sur quelqu'un qui n'est pas là : ni dé, ni souvenir, un geste dans le vide.
function absentOf(g, p, text) {
  if(!g.map || !g.spots || p.wait || p.sleep || p.later || p.type === "question") return "";
  var bare = (text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " "), n = norm(bare); if(REMOTE.test(n) || !BYHAND.test(n)) return "";
  var t = g.t + (p.trip ? p.trip.min : 0) * M, c = castOf(g, {from: g.t, start: t, to: t + M, trip: p.trip, duty: p.duty}, text), meant = norm(bare + " " + (p.stake || ""));
  if(c.here.length && !folkOf(g).some(function(x) { return c.away.indexOf(x.name) >= 0 && named(x.name, n); })) return "";
  var x = folkOf(g).find(function(y) { return c.away.indexOf(y.name) >= 0 && (named(y.name, meant) || byFirst(g, y, bare) || called(g, y, meant)); }); return x ? x.name : "";
}
// « Passe chez moi demain à 19 h » : une invitation devient un rendez-vous, et la personne viendra.
function inviteOf(g, text) {
  if(!g.map) return null;
  var n = norm(text), hourly = n.match(/\b(?:a|vers|pour|des) (\d{1,2}) ?(?:h|heures?|:)(?: ?(\d{2}))?\b/); if(!hourly || !/\b(passe[rsz]?|viens|venez|venir|invit\w*|retrouve[rz]?|retrouvons|rejoin\w*|rendez-vous|on se voit|(t'|vous )attends)\b/.test(n) || /\b(hier|la derniere fois)\b/.test(n)) return null;
  var near = around(g), x = folkOf(g).find(function(y) { return named(y.name, n) || byFirst(g, y, text) || called(g, y, text); }) || (near.length === 1 && /[«"“]|^\s*[—–]/m.test(text) ? near[0] : null); if(!x) return null;
  var h = Number(hourly[1]), m = Number(hourly[2] || 0); if(h > 23 || m > 59) return null; if(h < 12 && h > 0 && /\bsoir\b/.test(n)) h += 12;
  var today = Math.floor(g.t / DAY), wd = DAYS.findIndex(function(d) { return new RegExp("\\b" + norm(d) + "\\b").test(n); }), add = /apres-demain/.test(n) ? 2 : /\bdemain\b/.test(n) ? 1 : wd >= 0 ? (wd - new Date(g.t).getUTCDay() + 7) % 7 || 7 : 0, at = (today + add) * DAY + h * H + m * M; if(at <= g.t + 5 * M) { if(add) return null; at += DAY; }
  var s = (g.spots || {})[x.name] || {}; if(s.live === "avec" && !g.map.places.some(function(p) { return !p.home && placeWords(p.name).length && placeWords(p.name).every(function(w) { return new RegExp("\\b" + w + "\\b").test(n); }); })) return null; // on n'invite pas chez soi quelqu'un qui y vit
  var tie = (g.ties[x.name] || {w: 0}).w; if(tie <= -2 || s.live === "loin" && at - g.t < 12 * H) return {who: x.name, no: true};
  var home = g.map.places.find(function(p) { return p.home; }), spot = g.map.places.find(function(p) { return !p.home && placeWords(p.name).length && placeWords(p.name).every(function(w) { return new RegExp("\\b" + w + "\\b").test(n); }); }), mine = /\bchez (moi|nous)\b/.test(n) || home && placeWords(home.name).length && placeWords(home.name).every(function(w) { return new RegExp("\\b" + w + "\\b").test(n); });
  if(!mine && !spot && /\b(la-bas|devant|on se (voit|retrouve|capte|rejoint)) \b/.test(n + " ")) return {who: x.name, at: at, where: "", home: false}; // un endroit que la carte ne connaît pas
  var to = mine || !spot ? home : spot; return to ? {who: x.name, at: at, where: to.name, home: !!to.home} : null;
}
function keepInvite(g, p, say) {
  var v = p.invite; if(!v || v.no || p.absent || p.result === "impossible" || /^(raté|désastre)$/.test(p.result) || g.duties.some(function(d) { return d.guest === v.who && Math.abs(d.at - v.at) < 2 * H; })) return;
  var what = (v.home ? "recevoir " : "retrouver ") + v.who;
  g.duties.push({id: "v" + g.n, guest: v.who, what: what, at: v.at, soft: /\bvers \d/.test(norm(p.said)) || undefined, due: v.at + (/\bvers \d/.test(norm(p.said)) ? 90 : 30) * M, lead: 20, where: v.where || undefined, q: "@ a-t-~il pris part à ceci : " + what + " ?", miss: ["J'ai fait faux bond à " + v.who, -7]}); say("rendez-vous : " + what + ", " + when(v.at));
}
// ───── Relire : quelqu'un est-il là sans raison ? ─────
var AFAR = /\b(appel\w*|telephon\w*|messages?|sms|texto|ecran|lettre|mail|photo|voix|repondeur|souvenir|souviens|pense|penser|pensee|hier|absen\w*|chez|sans|numero|combine|fil|ligne|visio)\b/;
function phrases(s) { return (s || "").match(/[^.!?…\n]+[.!?…]*/g) || []; }
function suspects(g, p, text, scene) {
  if(!g.map || !g.spots) return {near: [], far: []};
  var c = castOf(g, p, text), said = c.away.filter(function(n) { var x = folkOf(g).find(function(y) { return y.name === n; }); return named(n, scene) || byFirst(g, x, scene) || called(g, x, scene); });
  var near = said.filter(function(n) { var x = folkOf(g).find(function(y) { return y.name === n; }); return phrases(scene).some(function(f) { return (named(n, f) || byFirst(g, x, f) || called(g, x, f)) && !AFAR.test(norm(f)); }); });
  var home = p.trip && !p.trip.cut ? p.trip.home : !g.map.road && !!(herePlace(g) || {}).home;
  // Seul chez soi, et pourtant quelqu'un parle.
  if(!near.length && home && !c.here.length && !c.left.length && !c.comes.length && !p.event && /«|“|^\s*[—–]/m.test(scene) && !AFAR.test(norm(scene))) near = ["quelqu'un d'autre"];
  return {near: near, far: said};
}
function presencePrompt(g, place, t, names, text, scene) {
  return "Vérifie qui est là dans cette scène, racontée par @ (« je »).\n\n".replace("@", L(g).name) + "FIN DU RÉCIT D'AVANT :\n" + storyTail(g, 2500) + "\n\nLE JOUEUR A ÉCRIT : " + text + "\n\nLA SCÈNE, " + when(t) + ", " + place + " :\n" + scene
    + "\n\nPour chaque nom, écris une ligne, le nom, deux points, puis un seul de ces mots :\nprésent : cette personne est dans la scène en chair et en os, et rien, ni dans le récit d'avant ni dans les gestes de " + L(g).name + ", n'explique qu'elle soit là\nconvenu : elle est là en chair et en os, et le récit d'avant annonçait sa venue, ou " + L(g).name + " est allé" + (L(g).she ? "e" : "") + " la trouver\ndistance : elle appelle, écrit, ou l'on parle seulement d'elle\nabsent : elle n'apparaît pas\n\nNOMS :\n" + names.join("\n");
}
function parsePresence(raw, names) {
  var rows = (raw || "").replace(/\*/g, "").split("\n").map(function(l) { return l.match(/^[\s\-•\d.)]*(.+?)\s*[:|]\s*(présente?|convenue?|distance|absente?)\b/i); }).filter(Boolean);
  return names.filter(function(n) { return rows.some(function(m) { return /^pres/.test(norm(m[2])) && (named(n, m[1]) || norm(m[1]).split(" ")[0] === norm(n).split(" ")[0]); }); });
}
async function intruders(g, p, text, scene) {
  var s = suspects(g, p, text, scene); if(!s.near.length) return {bad: [], far: s.far};
  try { var raw = await ask(presencePrompt(g, p.trip && !p.trip.cut ? p.trip.to : g.place, p.to, s.near, text, scene)); return {bad: parsePresence(raw, s.near), far: s.far.filter(function(n) { return !new RegExp("^\\W*" + norm(n).replace(/[^a-z0-9]+/g, "[^a-z0-9]+") + "\\s*:\\s*(present|convenu)", "m").test((raw || "").split("\n").map(norm).join("\n")); })}; }
  catch(e) { console.error(e); return {bad: [], far: []}; }
}
function retellNote(names, she) {
  return "\n\nATTENTION : une première version de cette scène montrait là, en chair et en os, " + names.join(", ") + ". C'est impossible à cet endroit et à cette heure. Récris toute la scène sans aucune présence de ce genre : " + (she ? "l'héroïne" : "le héros") + " agit seul" + (she ? "e" : "") + ", ou avec ceux qui peuvent être là, et sans changer d'endroit.";
}
// Le début : on n'impose plus une visite à quelqu'un qui est seul chez lui.
function openingCast(g) {
  if(!g.map || !g.spots) return null;
  var t = g.t, all = folkOf(g), home = !!(herePlace(g) || {}).home, here = all.filter(function(x) { return presenceAt(g, x, g.map.here, t) === "here"; }), away = all.filter(function(x) { return presenceAt(g, x, g.map.here, t) === "away"; });
  return {home: home, here: here.map(function(x) { return x.name; }), away: away.map(function(x) { return x.name; })};
}
function openingRules(g) {
  var c = openingCast(g), she = L(g).she;
  if(!c) return "- Une seule autre personne, qui a une raison d'être là et dit une phrase courte.\n- Aucune décision, parole ou pensée du héros.\n- Finis sur la phrase ou le geste de cette personne, qui attend une réaction. Pas de question au joueur.";
  return (c.here.length ? "- Une seule autre personne, prise parmi celles qui peuvent être là à cette heure (" + c.here.join(", ") + ") ; elle dit une phrase courte.\n" : c.home ? "- " + (she ? "L'héroïne est seule chez elle" : "Le héros est seul chez lui") + " : personne d'autre dans la pièce, personne n'entre. Le monde lui parvient par un seul signe : un message, un bruit derrière le mur, une enveloppe, une chose laissée là, selon ce monde.\n" : "- Une seule autre personne au plus, que ce lieu et cette heure expliquent (quelqu'un qui y travaille ou y passe), et qui n'est aucune des PERSONNES.\n")
    + (c.away.length ? "- Ne sont PAS là : " + c.away.join(", ") + ". Aucune de ces personnes n'est vue ni entendue dans la pièce.\n" : "")
    + "- Aucune décision, parole ou pensée du héros.\n- Finis sur " + (c.here.length || !c.home ? "la phrase ou le geste de cette personne, qui attend" : "ce signe, qui attend") + " une réaction. Pas de question au joueur.";
}
// L'IA recopie parfois la phrase du joueur au milieu du début.
function dropPhrase(told, phrase) {
  var plain = function(x) { return norm(x).replace(/[^a-z0-9]+/g, " ").trim(); }, base = " " + plain(phrase || "") + " ";
  var left = told.split(/\n\n+/).map(function(x) { return x.split(/(?<=[.!?…])\s+/).filter(function(y, i, all) { var n = plain(y); return !(n.split(" ").length > 3 && base.indexOf(" " + n + " ") >= 0) && !(all.length > 2 && n && base.indexOf(" " + n + " ") >= 0); }).join(" "); }).filter(Boolean).join("\n\n");
  return left.length < 200 ? told : left;
}
async function tellOpening(life) {
  var write = async function(more) { return dropPhrase(wholeStory(cleanStory(await ask(openingPrompt(life) + (more || "")))), life.phrase); }, told = await write();
  LIVES.push(life); var g = null; try { g = newGame(life.id); var p = {from: g.t, start: g.t, to: g.t + M}; g.story = []; var bad = g.spots ? (await intruders(g, p, "rien, c'est le début", told)).bad : []; } finally { LIVES.splice(LIVES.indexOf(life), 1); }
  if(!bad.length) return told;
  try { return await write(retellNote(bad, life.she)) || told; } catch(e) { console.error(e); return told; }
}
// Une partie d'avant la 3.11 apprend une fois où sont les gens.
async function learnSpots(g) {
  if(g.spots || g.spotTry || !g.map || !L(g).source) return;
  g.spotTry = true;
  try { setSpots(g, readSpots(await makePresence({people: folkOf(g), source: L(g).source}, g.map.places, L(g).source + (g.memory ? "\nDEPUIS : " + g.memory : "")))); } catch(e) { console.error(e); }
}
