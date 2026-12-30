"use strict";
FILES.emploi = "4.0.1";
// ───── L'emploi du temps complet, et la vie du métier ou des études ─────
// Une habitude (g.map.rounds) porte aussi trade (« work » le métier, « study » les études), off (les jours où elle n'a pas lieu) et since (son premier jour).
// g.job.exam : {day, what, from, kind, prep}, la prochaine évaluation. g.job.marks : les résultats. g.study : les études de qui a aussi un emploi. g.offers : les places trouvées en cherchant.
function midnight(t) { return t - ((t % DAY) + DAY) % DAY; }
function lasts(r) { return r.to === null || r.to === undefined ? 60 : (r.to - r.from + 1440) % 1440 || 60; }
// Cette habitude a-t-elle lieu ce jour-là ?
function runs(r, day) { return !(r.days && r.days.indexOf(new Date(day).getUTCDay()) < 0) && !(r.every > 1 && Math.round(day / DAY) % r.every) && (r.off || []).indexOf(day) < 0 && !(r.since && day < r.since); }
function trades(g) { return g.map ? g.map.rounds.filter(function(r) { return r.trade || r.work; }) : []; }
function tradeDay(g, day, kind) { return trades(g).filter(function(r) { return (!kind || (r.trade || "work") === kind) && runs(r, day); }).sort(function(a, b) { return a.from - b.from; }); }
function nextTradeDay(g, day, kind) { for(var k = 0; k < 15; k++) if(tradeDay(g, day + k * DAY, kind).length) return day + k * DAY; return null; }
var STUDENT = /\b(etudi\w*|eleves?|lyceen\w*|collegien\w*|ecolier\w*|apprentie?|licence|master|bts|bachelor|doctorat|doctorante?|en (premiere|deuxieme|seconde|troisieme|derniere|terminale) (annee|generale)?)\b/;
function isStudy(what) { var n = norm(what || ""); return STUDENT.test(n) && !/\b(prof\w*|enseign\w*|maitre|maitresse|institut\w*|(aux|des|les|ses) eleves)\b/.test(n); }
function tradeOf(j) { return j && isStudy(j.what) ? "study" : "work"; }
function posts(g) { return [g.job, g.study].filter(function(j) { return j && !j.out; }); }
// La fiche dit le métier du départ : s'il a changé, l'IA doit le savoir.
function whoNow(g) { var j = g.job; return L(g).who + (!j || !j.changed && !j.out ? "" : " au départ ; depuis, " + (j.out ? "sans travail" : j.what) + ", et ce que la fiche dit de ses anciens horaires ou de son ancienne paie ne vaut plus"); }
function tradeName(kind) { return kind === "study" ? "cours" : "travail"; }

// ───── Les règles du lieu ─────
// Dans notre monde, aujourd'hui, « saluer ses professeurs » n'est pas une règle : seules restent celles dont parle la phrase du joueur.
function lawsOf(life) {
  var laws = (life.laws || []).filter(function(x) { return !/^\W*(rien|aucune?|neant)\b/.test(norm(x)); });
  return life.source && life.year >= 1960 && life.year <= 2060 && !/\b(regle\w*|lois?|interdi\w*|couvre-feu|dictature|prison\w*|detenue?|incarcere\w*|couvent|monastere|caserne|secte)\b/.test(norm(life.phrase || "")) ? [] : laws;
}

// ───── Demander une semaine entière ─────
function weekAsk(life, places) {
  return "Tu prépares un récit de vie. Écris la semaine ordinaire du héros, complète, comme elle se répète toute l'année.\n\n" + (life.source || "").split("\n").filter(function(l) { return /^(PRÉNOM|MÉTIER|ÉPOQUE|COUCHER|HISTOIRE|BUT|PERSONNE|PHRASE)/.test(l); }).join("\n")
    + "\n\nENDROITS : " + places.map(function(p) { return p.name; }).join(" ; ")
    + "\n\nD'abord ce qui occupe ses journées, avec de vrais horaires pour ce métier ou ce niveau d'études, à cette époque :\n- S'il étudie : une ligne par cours, 6 à 10 lignes, des matières différentes, d'une à quatre heures chacune, avec des trous et des jours plus légers ; chaque ligne commence par « cours de » ou « cours d' ».\n- S'il travaille : une à quatre lignes, tous ses jours de travail ; les heures peuvent changer selon les jours.\n- S'il fait les deux, les deux. S'il ne fait ni l'un ni l'autre : trois obligations qui reviennent.\nPuis trois à cinq choses à lui, le soir ou les jours libres : un loisir, la famille ou les amis, les courses, une corvée.\n\nAu moins un jour sans travail ni cours. Rien n'est en même temps que le reste. Chaque nom dit de quoi il s'agit et avec qui, jamais un mot seul : « dîner chez sa mère », pas « visite », et jamais « perso » ni « études » dans la première case. Réviser ou lire à la bibliothèque, c'est « perso », et souple. Les cours ont lieu dans leur école ou leur faculté, pas à la bibliothèque. « études » ne sert qu'à de vrais cours, avec un professeur : lire ou apprendre seul, c'est « perso ». Si PHRASE donne des jours ou des heures, ils sont respectés à la lettre et rien ne s'y ajoute.\n\nÉcris seulement ces lignes, en français, sans rien d'autre, sur ce modèle :\n"
    + "HABITUEL : ce que c'est, en 1 à 6 mots | les jours, comme lundi, jeudi | de HH:MM à HH:MM | l'endroit, un des ENDROITS ; s'il y manque, le vrai lieu de ce travail ou de ces cours, avec un nom court | ce que le héros se dira s'il le manque, à la première personne | un peu, nettement ou beaucoup | stricte ou souple | métier, études ou perso";
}
function weekHours(rounds) { return rounds.reduce(function(n, r) { return n + (r.trade ? lasts(r) / 60 * (r.days ? r.days.length : 7 / (r.every || 1)) : 0); }, 0); }
async function makeWeek(life, places) {
  var best = "", most = -1;
  for(var i = 0; i < 2; i++) {
    var raw = keepMap(await ask(weekAsk(life, places))).split("\n").filter(function(l) { return /^HABITUEL/.test(l); }).join("\n"), seen = readMap(raw).rounds, n = weekHours(seen);
    if(seen.length >= 3 && n > most) { best = raw; most = n; } if(seen.length >= 4 && n >= 8) return raw;
  }
  if(!best) throw new Error("aucune semaine lisible"); return best;
}
// L'IA n'a rien donné de lisible : une semaine ordinaire de cours ou de travail, plutôt que rien.
function plainWeek(life, places) {
  var n = norm(life.who || ""), study = isStudy(n), known = life.year < NOWHERE, row = function(what, days, from, to, where, kind) { return "HABITUEL : " + what + " | " + days + " | de " + from + " à " + to + " | " + (where || "rien") + " | J'ai manqué ceci : " + what + " | " + (kind === "perso" ? "un peu | souple" : "nettement | stricte") + " | " + kind; };
  var away = places.filter(function(p) { return !p.home; }), at = (away.find(function(p) { return (study ? /\b(fac\w*|universite|ecole|lycee|college|campus|institut|iut)\b/ : /\b(travail|bureau|atelier|entrepot|usine|hopital|chantier|agence)\b/).test(norm(p.name)); }) || {}).name || (study ? "École" : "Lieu de travail"), shop = (away.find(function(p) { return /magasin|marche|epicerie|courses/.test(norm(p.name)); }) || {}).name;
  if(!n || IDLE.test(n)) return ""; if(!known) return row(study ? "cours" : "travail", "un jour sur 2", "9:00", "16:00", at, study ? "études" : "métier");
  var young = /lyceen|collegien|ecolier|eleve|terminale/.test(n), rows = !study ? [row("travail", "du lundi au vendredi", "9:00", "17:00", at, "métier")] : young ? [row("cours de français", "lundi, jeudi", "8:30", "10:30", at, "études"), row("cours de mathématiques", "lundi, mardi, vendredi", "10:30", "12:00", at, "études"), row("cours d'histoire", "mardi, vendredi", "8:30", "10:30", at, "études"), row("cours d'anglais", "mercredi, jeudi", "10:30", "12:00", at, "études"), row("cours de sciences", "lundi, jeudi", "14:00", "16:00", at, "études"), row("cours de sport", "mardi", "14:00", "16:00", at, "études")]
    : [row("cours magistral", "lundi, jeudi", "8:30", "10:30", at, "études"), row("cours de méthode", "lundi", "14:00", "16:00", at, "études"), row("cours en petit groupe", "mardi, vendredi", "10:00", "12:00", at, "études"), row("cours d'anglais", "mercredi", "10:00", "12:00", at, "études"), row("cours d'option", "jeudi", "14:00", "17:00", at, "études")];
  return rows.concat([row("faire les courses", "samedi", "10:30", "11:30", shop, "perso"), row("appeler un proche", "dimanche", "18:00", "18:30", "", "perso")]).join("\n");
}
// « J'ai cours du lundi au vendredi de 9 h à midi » : ces heures-là, et pas d'autres.
function saidHours(phrase) {
  var out = {};
  (phrase || "").split(/[.;!?\n]+/).forEach(function(s) {
    var n = norm(s).replace(/\bmidi\b/g, "12 h").replace(/\bminuit\b/g, "0 h").replace(/heures?/g, "h"), span = spansIn(n)[0]; if(!span) return;
    var kind = /\b(ai|en|les|mes|des) cours\b|\bcours (du|de|le|tous)\b|\b(en|la) classe\b/.test(n) ? "study" : /\b(travaille?\w*|bosse|service|poste|metier|embauche|boulot)\b|\bje suis\b(?! (chez|a la maison|deja))/.test(n) ? "work" : ""; if(!kind || out[kind]) return;
    var r = readMap("HABITUEL : x | " + ((n.match(/\bdu [a-z]+di au [a-z]+|\ben semaine\b/) || [])[0] || DAYS.filter(function(d, i) { return dayIn(i, n); }).join(", ") || "-") + " | de " + clockText(span[0]) + " à " + clockText(span[1])).rounds[0];
    out[kind] = {days: r && r.days, from: span[0], to: span[1]};
  });
  return out;
}
function holdHours(rounds, phrase) {
  var said = saidHours(phrase);
  Object.keys(said).forEach(function(kind) {
    var s = said[kind], mine = rounds.filter(function(r) { return r.trade === kind; }); if(!mine.length || s.to <= s.from) return;
    var days = s.days || [0, 1, 2, 3, 4, 5, 6].filter(function(d) { return mine.some(function(r) { return !r.days || r.days.indexOf(d) >= 0; }); });
    mine.forEach(function(r) { r.from = Math.max(r.from, s.from); r.to = Math.min(r.to <= r.from ? 1440 : r.to, s.to); r.days = (r.days || [0, 1, 2, 3, 4, 5, 6]).filter(function(d) { return days.indexOf(d) >= 0; }); });
    rounds = rounds.filter(function(r) { return r.trade !== kind || r.days.length && r.to - r.from >= 30; });
    // Une journée de travail d'un seul tenant dure exactement ce que dit la phrase.
    if(kind === "work") rounds.forEach(function(r) { if(r.trade === kind && !rounds.some(function(q) { return q !== r && q.trade === kind && q.days.some(function(d) { return r.days.indexOf(d) >= 0; }); })) { r.from = s.from; r.to = s.to; } });
    // Un jour annoncé et resté presque vide se remplit d'un bloc.
    var bare = days.filter(function(d) { return rounds.reduce(function(n, r) { return n + (r.trade === kind && r.days.indexOf(d) >= 0 ? r.to - r.from : 0); }, 0) < (s.to - s.from) * 0.4; });
    rounds.forEach(function(r) { if(r.trade === kind) r.days = r.days.filter(function(d) { return bare.indexOf(d) < 0; }); }); rounds = rounds.filter(function(r) { return r.trade !== kind || r.days.length; });
    if(bare.length) rounds.unshift(Object.assign({}, mine[0], {what: kind === "study" ? "cours" : "travailler", days: bare, from: s.from, to: s.to, soft: false}));
  });
  return rounds;
}
// On n'est pas à deux endroits à la fois : la première habitude écrite garde ses heures.
function clearClashes(rounds) {
  return rounds.filter(function(r, i, all) {
    if(r.from === null || r.to === null || r.every > 1) return true;
    var mine = r.days || [0, 1, 2, 3, 4, 5, 6], ends = function(x) { return x.to <= x.from ? x.to + 1440 : x.to; };
    all.slice(0, i).forEach(function(q) { if(q.from === null || q.to === null || q.every > 1 || q.where === r.where && !(q.trade && r.trade) || q.from >= ends(r) || r.from >= ends(q)) return; mine = mine.filter(function(d) { return q.days && q.days.indexOf(d) < 0; }); });
    if(mine.length < (r.days || [0, 1, 2, 3, 4, 5, 6]).length) r.days = mine;
    return mine.length > 0;
  });
}

// ───── Ce qui est professionnel tombe un jour où l'on travaille ─────
var TRADEWORDS = /\b(travail\w*|boulot|bureau|cours|classe|ecole|lycee|college|fac|faculte|universite|amphi|partiels?|examens?|controle|expose|collegues?|clients?|clientes?|reunion|projet|dossier|rapport|devoirs|copies?|profs?|professeure?s?|enseignante?|patronn?e?|responsable|cheff?e?)\b/;
var AFTERWORK = /\b(sortie|fin|apres|sortant)\b[^,;]{0,12}\b(cours|classe|travail|boulot|service|ecole|lycee|college|fac|bureau)\b/;
function proText(g, text, where) { var n = norm(text); return TRADEWORDS.test(n) || !!where && trades(g).some(function(r) { return r.where && r.where === where; }) || posts(g).some(function(j) { return j.boss && named(j.boss, text); }); }
function justGoing(g, what) {
  var n = norm(what); if(/^(un |le |son |mon )?(cours|td|journee de (travail|cours))\b/.test(n) && !/\b(rendre|remettre|examen|partiel|controle|expose|evaluation)\b/.test(n)) return true; if(!/^(aller|se rendre|retourner|suivre|assister|assurer|commencer|prendre|reprendre|faire|travailler|etre|arriver|rejoindre|partir)\b/.test(n)) return false;
  var spots = trades(g).reduce(function(a, r) { return a.concat(placeWords(r.where), placeWords(r.what)); }, []);
  return /^travailler\b/.test(n) && n.length < 14 || TRADEWORDS.test(n) && !placeWords(n.replace(new RegExp(TRADEWORDS.source, "g"), " ")).slice(1).some(function(w) { return w.length > 2 && spots.indexOf(w) < 0 && !/^(jour|journee|matin|premier|premiere|heure|poste|service|rendre)$/.test(w); });
}
function fixDuty(g, d, said) {
  if(d.body || d.round || d.guest || d.promise || d.cost || d.job || !trades(g).length) return d;
  var t = d.at || d.due, day = midnight(t), rows = tradeDay(g, day), pro = proText(g, d.what, d.where), set = function(x) { if(x <= g.t) return; if(d.at) { d.at = x; d.due = x + slack(d) * M; } else d.due = x; };
  var ends = function(at) { return tradeDay(g, at).reduce(function(m, r) { return Math.max(m, at + (r.from + lasts(r)) * M); }, 0); };
  if(AFTERWORK.test(norm(d.what))) { if(!d.at) return d; if(!rows.length) day = nextTradeDay(g, day); if(day !== null) set(ends(day) + 10 * M); return d; }
  // « Aller en cours » redit l'emploi du temps : l'emploi du temps suffit.
  if(d.at && !d.goal && justGoing(g, d.what)) return null;
  if(pro && !rows.length) {
    var next = nextTradeDay(g, day); if(next === null) return d; var row = tradeDay(g, next), at = (t - day) / M, spot = row.find(function(r) { return r.where === d.where; });
    if(spot) at = Math.max(spot.from, Math.min(at, spot.from + lasts(spot) - 30)); set(next + at * M); return d;
  }
  // Le reste ne tombe pas au beau milieu d'un cours ou du travail, sauf si le joueur a dit cette heure.
  if(d.at && !pro && !(said || []).some(function(m) { return Math.abs(m * M - (d.at - day)) < M; }) && rows.some(function(r) { return d.at > day + (r.from - 15) * M && d.at < day + (r.from + lasts(r) - 5) * M; })) { var free = Math.ceil((ends(day) / M + 45) / 15) * 15 * M; if(free <= day + 21 * H) {
      // Un déjeuner repoussé après le travail devient un dîner.
      if(free >= day + 16 * H && /\bdejeuner\b/.test(norm(d.what)) && !/petit.dejeuner/.test(norm(d.what))) { free = Math.max(free, day + 19 * H); ["what", "q"].forEach(function(k) { if(d[k]) d[k] = d[k].replace(/déjeuner/g, "dîner").replace(/Déjeuner/g, "Dîner"); }); }
      set(free);
    } }
  return d;
}
// ───── Un rendez-vous, une tâche, ou rien ─────
// Un rendez-vous : quelqu'un ou un lieu attend le héros à cette heure. Une tâche qu'il fait seul n'a qu'une limite. Ce qu'il ne peut pas prévoir n'est ni l'un ni l'autre.
var TASKRULE = " Une attente avec une heure précise est un vrai rendez-vous : quelqu'un ou un lieu attend le héros à cette heure-là, et il le sait déjà. Une tâche qu'il fait seul, comme réviser, ranger ou écrire, commence par « avant » dans la case du moment. Ce qu'il ne peut pas prévoir (un appel reçu, une visite, une surprise, une rencontre) n'est jamais une attente. Une humeur ou une bonne intention non plus : on doit pouvoir constater que c'est fait.";
var SOLO = /^(re)?(revis|redig|ecri(re|s)|rang(er|e)|tri(er|e)|nettoy|lav(er|e)|lire|relire|prepar|termin|fini(r|s)|complet|corrig|repar(er|e)|etudi(er|e)|synthetis|class(er|e)|recopi|apprend|plani|organis|chercher|consult(er|e) (un|le|la|les|son|ses|des) (livre|ouvrage|cours|notes?|site|annonces?)|faire (la|le|sa|son|du|une) (lessive|menage|vaisselle|rangement|cuisine|tri|liste|fiches?)|passer l'aspirateur|mettre (a jour|de l'ordre))/;
function chancy(what) {
  var n = norm(what); if(/\b(fete|cadeau|anniversaire|gateau|soiree|diner|faire (une|la)) surprise\b/.test(n)) return false;
  return /\b(non sollicitee?s?|inattendue?s?|imprevue?s?|inopinee?s?|surprise|a l'improviste|par hasard)\b/.test(n) || /^(croiser|tomber sur|subir|supporter|endurer|recevoir (un|l'|une|des) ?(appels?|messages?|sms|visites?|mauvaise|bonne)|gerer (un|l'|une) ?(appel|visite|message|dispute|remarque)|etre (derange|interrompu|surpris))/.test(n) && !AFTERWORK.test(n)
    || /^(se sentir|rester (calme|concentre|positi)|garder (son|le) (calme|sang-froid)|accepter (de|que|son|sa)|penser a (soi|lui|elle)|reflechir\b(?! avec)|prendre confiance|faire (preuve|face)|ne (pas|plus) |eviter de|oser\b|surmonter|affronter (sa|son|ses) (peur|angoisse|stress|anxiete))/.test(n);
}
function plainTask(g, d) {
  if(d.body || d.round || d.guest || d.promise || d.cost || d.job || d.last || !L(g).source) return d; if(chancy(d.what)) return null;
  var n = norm(d.what); if(!d.at || !SOLO.test(n) || /\b(avec|ensemble|chez|devant|reunion|rendez-vous|examen|concours|epreuve)\b/.test(n) || folkOf(g).some(function(x) { return named(x.name, d.what); }) || (hoursIn(L(g).phrase || "")).some(function(m) { return Math.abs(m * M - (d.at - midnight(d.at))) < M; })) return d;
  var day = midnight(d.at), ends = proText(g, d.what, d.where) && tradeOf(g.job) === "work" ? tradeDay(g, day).reduce(function(m, r) { return Math.max(m, day + (r.from + lasts(r)) * M); }, 0) : 0;
  d.due = Math.max(ends || day + 21 * H, d.at + H, g.t + H); d.at = null; delete d.soft; d.q = d.q.replace("pris part à ceci : ", "fait ceci en entier, pas seulement un petit morceau : "); return d;
}
function settleDuties(g, list) { var said = hoursIn(L(g).phrase || ""); list = list.map(function(d) { return plainTask(g, d); }).filter(Boolean); return trades(g).length ? list.map(function(d) { return fixDuty(g, d, said); }).filter(Boolean) : list; }
function settleEvent(g, e) { var day = midnight(e.at), next = e.yes && trades(g).length && proText(g, e.yes.text) && !tradeDay(g, day).length ? nextTradeDay(g, day) : null; if(next !== null) e.at += next - day; return e; }

// ───── La semaine qui vient, jour par jour ─────
function examOn(g, r, day) { return posts(g).map(function(j) { return j.exam; }).find(function(x) { return x && x.day === day && x.from === r.from && x.what === r.what; }) || null; }
function roundName(g, r, day) { var x = examOn(g, r, day), j = x && posts(g).find(function(y) { return y.exam === x; }); return r.what + (!x ? "" : x.kind === "study" ? ", avec une évaluation" : ", avec un point sur mon travail" + (j.boss ? ", face à " + j.boss : "")); }
function weekView(g, n) {
  var out = [], first = midnight(g.t);
  for(var k = 0; k < (n || 7); k++) {
    var day = first + k * DAY, rows = g.duties.filter(function(d) { return !d.body && d.at && midnight(d.at) === day; }).map(function(d) { return {at: d.at, long: d.long || 0, what: d.what, where: d.where || "", d: d}; });
    (g.map ? g.map.rounds : []).forEach(function(r, i) { var at = day + r.from * M; if(r.from === null || at <= g.t || !runs(r, day) || r.last !== undefined && at <= r.last) return; rows.push({at: at, long: lasts(r), what: roundName(g, r, day), where: r.where, r: r, i: i}); });
    out.push({day: day, rows: rows.sort(function(a, b) { return a.at - b.at; })});
  }
  return out;
}
// La même semaine, en peu de mots, pour l'IA : sans elle, elle invente une sortie de cours le dimanche.
function weekNote(g) {
  if(!trades(g).length) return ""; var free = [];
  var days = [1, 2, 3, 4, 5, 6, 0].map(function(i) { var rows = trades(g).filter(function(r) { return !r.days || r.days.indexOf(i) >= 0; }).sort(function(a, b) { return a.from - b.from; }); if(!rows.length) { free.push(DAYS[i]); return ""; } return DAYS[i] + ", " + rows.map(function(r) { return clockSay(r.from) + " à " + clockSay(r.from + lasts(r)) + " " + r.what; }).join(", "); }).filter(Boolean);
  return "\nSEMAINE ORDINAIRE DU HÉROS : " + days.join(" ; ") + "." + (free.length ? " Ni travail ni cours : " + free.join(", ") + "." : "");
}
function dayNote(g) {
  if(!trades(g).length) return ""; var day = midnight(g.t), rows = tradeDay(g, day), kinds = ["study", "work"].filter(function(k) { return trades(g).some(function(r) { return (r.trade || "work") === k; }); }).map(tradeName); if(rows.length) return "";
  var next = nextTradeDay(g, day + DAY); return "\nAUJOURD'HUI, " + DAYS[new Date(g.t).getUTCDay()] + " : pas de " + kinds.join(" ni de ") + " pour le héros." + (next ? " Reprise " + dayOf(next + tradeDay(g, next)[0].from * M) + "." : "");
}
function daysAhead(t, n) { var out = []; for(var i = 0; i < n; i++) out.push("J+" + i + " " + dayOf(t + i * DAY)); return "JOURS : " + out.join(" ; ") + "."; }
var PRORULE = " Un jour sans travail ni cours n'a rien de professionnel ni de scolaire : ni réunion, ni travail à rendre, ni sortie de cours.";

// ───── L'évaluation : annoncée, préparée ou non, puis son résultat ─────
function planExams(g, first) {
  posts(g).forEach(function(j) {
    if(j.exam && j.exam.day >= midnight(g.t) && (g.map.rounds.some(function(r) { return r.what === j.exam.what && r.from === j.exam.from && runs(r, j.exam.day); }) || g.duties.some(function(d) { return d.exam; }))) return;
    var kind = tradeOf(j), study = kind === "study", wait = first || !j.exams ? (study ? 3 + die(4) : 4 + die(5)) : study ? 4 + die(6) : 20 + die(12), had = !!j.exam; j.exam = null;
    var day = nextTradeDay(g, midnight(g.t) + (had ? 2 : wait) * DAY, kind), rows = day !== null && tradeDay(g, day, kind).filter(function(r) { return !g.duties.some(function(d) { return d.round && d.at === day + r.from * M; }); });
    if(!rows || !rows.length) return; var r = pick(rows); j.exam = {day: day, what: r.what, from: r.from, kind: kind, prep: 0};
  });
}
function examDuty(g, p) {
  if(p.wait || p.sleep || p.absent) return null; var stood = p.trip ? p.trip.cut || p.trip.after ? "" : p.trip.to : g.map && !g.map.road ? g.map.here : "";
  return g.duties.find(function(d) { return d.exam && !d.seen && p.to >= d.at + 10 * M && (d.where ? d.where === stood : d.id === p.duty); }) || null;
}
function decideExam(g, p) {
  var d = examDuty(g, p), j = d && posts(g).find(function(x) { return x.exam && tradeOf(x) === d.exam; }); if(!j) return;
  var n = 1 + j.w + Math.min(4, Math.floor((j.exam.prep || 0) / 30)) + die(7) - 4 + ({"réussi": 2, "réussi de justesse": 1, "raté": -2, "désastre": -4}[p.result] || 0) - (getLine(g, "sleep") ? 2 : 0) - (p.tardy && p.tardy.min > 10 ? 2 : 0);
  var wage = d.exam === "work" && g.purse && !(j.raised && g.t - j.raised < 60 * DAY) && g.purse.gains.find(function(x) { return WAGE.test(norm(x.what)); });
  p.review = {id: d.id, kind: d.exam, what: d.base || d.what, level: n >= 5 ? 3 : n >= 1 ? 2 : n >= -2 ? 1 : 0, note: Math.max(2, Math.min(19, Math.round(11 + n * 0.9))), raise: n >= 5 && wage ? Math.max(1, Math.round(wage.sum * 0.05)) : 0};
}
var EXAMWORDS = ["mal", "de travers, avec quelques passages corrects", "bien", "très bien"];
// « Je révise » : ce temps-là compte le jour venu.
function studying(g, p) {
  if(p.wait || p.sleep || p.later || /^(raté|désastre|impossible)$/.test(p.result)) return null; var n = norm((p.said || "") + " " + p.stake), m = (p.to - p.start) / M; if(m < 15 || !/\b(revis\w*|prepar\w*|potass\w*|bachot\w*|relis|relire|apprends|apprendre|etudi(e|er)|fiches?|exercices?)\b/.test(n)) return null;
  return posts(g).find(function(j) { return j.exam && j.exam.day >= midnight(g.t) && j.exam.day - g.t < 16 * DAY && (/\b(evaluations?|controle|examens?|partiels?|entretien|bilan|cours|revis\w*|fiches?)\b/.test(n) || names({what: j.exam.what}, n)); }) || null;
}

// ───── Prévenir qu'on ne viendra pas ─────
function daysIn(g, n) {
  var day = midnight(g.t), wd = DAYS.findIndex(function(d) { return new RegExp("\\b" + norm(d) + "\\b").test(n); });
  if(/\bsemaine prochaine\b/.test(n)) { var mon = day + ((8 - new Date(day).getUTCDay()) % 7 || 7) * DAY; return [0, 1, 2, 3, 4, 5, 6].map(function(k) { return mon + k * DAY; }); }
  return /\bapres-demain\b/.test(n) ? [day + 2 * DAY] : /\bdemain\b/.test(n) ? [day + DAY] : wd >= 0 ? [day + ((wd - new Date(day).getUTCDay() + 7) % 7) * DAY] : /\b(aujourd'hui|ce matin|cet apres-midi|tout a l'heure)\b/.test(n) ? [day] : [];
}
function offAsk(g, p) {
  var n = norm(p.said || ""), j = posts(g)[0]; if(!g.map || !j || p.wait || p.sleep) return null;
  if(!/\b(previen\w*|prevenir|appel\w*|telephon\w*|ecri[st]\w*|envoie|demande|pose|signale|dis|laisse)\b/.test(n) || !/\b(absente?|absence|conges?|jour de repos|arret de travail|(viendrai|serai|peux|pourrai) pas (la|venir|etre la|travailler|aller)|(?:je ne|je|j') ?(viendrai|serai|irai) (pas|absente?))\b/.test(n)) return null;
  var friend = present(g, p.said).find(function(x) { return x.name !== j.boss; }); if(friend && !/\b(travail\w*|boulot|cours|classe|bureau|ecole|lycee|fac|conges?|absente?|absence)\b/.test(n)) return null;
  var asked = daysIn(g, n), days = asked.filter(function(d) { return tradeDay(g, d).some(function(r) { return d + (r.from + lasts(r)) * M > g.t; }); }); if(asked.length && !days.length) return null;
  if(!days.length) { var next = nextTradeDay(g, midnight(g.t)); if(next !== null && !tradeDay(g, next).some(function(r) { return next + r.from * M > g.t; })) next = nextTradeDay(g, next + DAY); if(next === null) return null; days = [next]; }
  var ill = /\b(malade|fievre|grippe|souffrante?|arret|medecin|urgence|gastro|enterrement|deces|hopital)\b/.test(n), lately = (g.offs || []).filter(function(x) { return g.t - x < 30 * DAY; }).length, early = days[0] + tradeDay(g, days[0])[0].from * M - g.t >= 36 * H;
  return {days: days, ill: ill, study: tradeOf(j) === "study", grudge: lately >= 2 || !early && !ill, ok: ill || tradeOf(j) === "study" || early && lately < 3 && j.w > -3};
}
function takeOff(g, off, say) {
  off.days.forEach(function(day) {
    tradeDay(g, day).forEach(function(r) { r.off = (r.off || []).filter(function(x) { return x > g.t - 2 * DAY; }).concat(day); });
    g.duties = g.duties.filter(function(d) { return !((d.trade || d.work) && d.round && !d.spent && midnight(d.at) === day); }); g.offs = (g.offs || []).concat(day).slice(-12); if(off.ill && !off.study && g.job) g.job.missed = (g.job.missed || 0) + 1; say("absence prévenue : " + dayOf(day));
  });
}

// ───── Annuler soi-même un rendez-vous : cela ne dépend de l'accord de personne ─────
function callOff(g, p) {
  var text = p.said || "", n = norm(text), line = n.split(/(?<=[.!?…])/).find(function(s) { return !/\?/.test(s) && (CANCELS.test(s) || /\b(on|j'|je) ?annul/.test(s)); }); if(!line || p.wait || p.off) return null;
  var who = present(g, text).map(function(x) { return x.name; }), near = around(g), days = daysIn(g, n), list = g.duties.filter(function(d) { return !d.body && !d.round && !d.cost && d.at && d.at > g.t && !d.spent && !d.job; }).sort(function(a, b) { return a.at - b.at; });
  if(!who.length && near.length === 1) who = [near[0].name];
  var mine = list.filter(function(d) { return who.some(function(x) { return d.guest === x || named(x, d.what); }); }); if(!mine.length && !who.length) mine = list.filter(function(d) { return names(d, line); });
  var that = mine.filter(function(d) { return days.indexOf(midnight(d.at)) >= 0; }); if(days.length && that.length) mine = that; if(!mine.length || mine.length > 1 && !that.length) return null;
  return {id: mine[0].id, what: mine[0].what, at: mine[0].at, who: mine[0].guest || who[0] || "", late: mine[0].at - g.t < 3 * H};
}

// ───── Changer de place : chercher, postuler, l'entretien, puis d'autres jours, un autre lieu, une autre paie ─────
var HUNTS = /\b(annonces|offres? d'emploi|petites annonces|de quoi gagner|(du|un|une|autre|nouveau|nouvelle) (?:autre |nouveau |nouvelle |petit )?(travail|boulot|emploi|job|poste|stage|place(?! assise)))\b/;
function hunting(g, p) { var n = norm((p.said || "") + " " + p.stake), d = g.duties.find(function(x) { return x.id === p.duty; }); return !!g.map && !p.wait && !p.sleep && !p.apply && (!!d && /chercher de quoi/.test(d.what) || /\b(cherch\w*|regarde\w*|parcour\w*|consult\w*|epluch\w*|lis|fouill\w*|me renseigne|fais le tour)\b/.test(n) && HUNTS.test(n)) && p.result !== "impossible" && !((g.offers || []).length && g.hunted && g.t - g.hunted < 8 * H) || blindApply(g, p); }
// « Je postule à la première annonce » sans en avoir lu une seule : il faut d'abord en trouver.
function blindApply(g, p) { var n = norm(p.said || ""); return !!g.map && !p.wait && !p.sleep && !(g.offers || []).length && APPLIES.test(n) && /\b(annonces?|offres?)\b/.test(n); }
var APPLIES = /\b(postul\w*|candidat\w*|me propose|reponds? a (l'|cette |une )?(annonce|offre)|sollicit\w*|envoie (mon|un) (cv|dossier)|me presente pour)\b/, LEAVES = /\b(vais|sors|pars|file|rends|marche|entre|pousse|agence|mairie|boutiques?|commerces?|porte a porte)\b/;
// Lire des annonces ou écrire une candidature se fait là où l'on est, et ne se rate pas.
function decideHunt(g, p) {
  var n = norm(p.said || ""); if(!g.map || p.wait || p.sleep || !(hunting(g, p) || APPLIES.test(n) && (g.offers || []).length)) return;
  // La tâche rattachée doit parler de cette recherche : postuler n'est pas « envoyer un mail à Pierre ».
  var tied = g.duties.find(function(x) { return x.id === p.duty; }); if(tied && !tied.job && !/\b(annonces?|offres?|candidat\w*|postul\w*|cv|emploi|travail|poste|boulot|chercher de quoi)\b/.test(norm(tied.what))) p.duty = "";
  p.sure = true; if(/^(limite|dur|très dur)$/.test(p.hard)) p.hard = "facile"; if(LEAVES.test(n)) return;
  p.dest = null; p.only = false; var d = g.duties.find(function(x) { return x.id === p.duty; }); if(d && d.where && d.where !== g.map.here) p.duty = "";
}
// « Je vais au travail » : là où l'on travaille aujourd'hui, même si l'IA pense à l'ancienne place.
function decideWork(g, p) {
  var n = norm(p.said || ""), m = n.match(/^je (?:vais|pars|file|retourne|me rends)(?: \w+)? (travailler|(?:au|a mon|en|a la|a l') ?(?:travail|boulot|cours|fac|faculte|lycee|ecole|classe))\b/); if(!m || !g.map || p.wait || p.sleep) return;
  var kind = /travail|boulot/.test(m[1]) ? "work" : "study", rows = trades(g).filter(function(r) { return r.where && (r.trade || "work") === kind; }), day = midnight(g.t), r = tradeDay(g, day, kind).find(function(x) { return x.where && day + (x.from + lasts(x)) * M > g.t; }) || rows.length && rows.every(function(x) { return x.where === rows[0].where; }) && rows[0];
  if(!r || p.dest && p.dest.name === r.where) return; var d = g.duties.find(function(x) { return x.id === p.duty; }); if(d && d.where !== r.where) p.duty = "";
  if(r.where === g.map.here) p.dest = null; else { p.dest = {name: r.where}; p.went = true; }
}
function offerAsk(g, given) {
  var j = g.job && !g.job.out ? g.job : null, u = g.purse, wage = u && u.gains.find(function(x) { return WAGE.test(norm(x.what)); });
  return "Tu prépares la suite d'un récit de vie. " + (given ? "Le héros vient d'obtenir cette place : " + given.what + ". Décris-la." : "Le héros cherche du travail. Écris deux places qu'il peut vraiment trouver là où il vit, à cette époque, avec ce qu'il sait faire : l'une ressemble à ce qu'il connaît, l'autre non. Aucune n'est parfaite.")
    + "\n\nHÉROS : " + L(g).full + ", " + L(g).who + ". " + short(L(g).about, 300) + (g.skills.length ? " Sait faire : " + g.skills.map(function(x) { return x.name; }).join(", ") + "." : "") + (j ? " Aujourd'hui : " + j.what + "." : "") + "\nMAINTENANT : " + when(g.t) + ", " + g.place + "." + weekNote(g) + (wage ? "\nSA PAIE ACTUELLE : " + coins(g, wage.sum) + " " + everyText(wage.every) + "." : "") + (given && given.sum ? "\nSA NOUVELLE PAIE : " + given.sum + "." : "") + "\nENDROITS : " + fill(L(g), placeList(g)) + ".\nPERSONNES DÉJÀ CONNUES : " + folkOf(g).map(function(x) { return x.name; }).join(", ")
    + ".\n\n" + (g.study || j && tradeOf(j) === "study" ? "Les heures tiennent en dehors de ses cours. " : "") + "La paie est celle, ordinaire, de ce métier et de ce nombre d'heures.\n\nÉcris seulement " + (given ? "cette ligne" : "ces deux lignes") + ", sans rien d'autre :\n" + Array(given ? 1 : 2).fill("OFFRE : la place, en 1 à 5 mots | l'endroit, avec ses minutes depuis chez le héros, comme Imprimerie Vial, 25 min | prénom et nom de qui décide | les jours, comme mardi, mercredi, samedi | de HH:MM à HH:MM | la paie, en chiffres, avec la monnaie | tous les mois, toutes les semaines ou chaque jour travaillé").join("\n");
}
function readOffers(raw) {
  return dropOwn(raw || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) {
    var m = l.match(/^[\s\-•\d.)]*(?:(?:OFFRES?|PLACE|POSTE|EMPLOI)\s*\d*\s*:\s*)?(.+\|.+)$/i); if(!m) return null; var c = m[1].split("|").map(function(x) { return x.trim().replace(/\.$/, ""); }); if(c.length < 5 || /^(rien|aucune?|la place,)/.test(norm(c[0]))) return null;
    var span = c.findIndex(function(x) { return spansIn(x).length; }), days = c.findIndex(function(x, i) { return i > 1 && i !== span && (DAYS.some(function(d, k) { return dayIn(k, norm(x)); }) || /semaine$|jours ouvr/.test(norm(x)) && !/toutes/.test(norm(x))); }); if(span < 0) return null;
    var r = readMap("HABITUEL : x | " + (days >= 0 ? c[days] : "en semaine") + " | " + c[span]).rounds[0], pay = c.slice(3).filter(function(x, i) { return i + 3 !== span && i + 3 !== days; }), sum = pay.map(sumIn).find(function(x) { return x; }) || 0, n = norm(pay.join(" ")); if(!r) return null;
    var site = c[1].match(/^(.*?)(?:,\s*(\d.*))?$/), what = short(c[0].replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(x) { return x.toLowerCase(); }), 60);
    return {what: what, where: short(site[1].replace(/^(?:à |au |chez )(?:la |le |l')?/i, ""), 45), min: Math.max(1, Math.min(180, minsIn(site[2] || "") || 20)), boss: /^(rien|personne|inconnu)/.test(norm(c[2] || "")) || (c[2] || "").length > 40 ? "" : c[2] || "", days: r.days || [1, 2, 3, 4, 5], from: r.from, to: r.to, sum: sum, every: /semaine/.test(n) ? "semaine" : /jour/.test(n) ? "travail" : "mois"};
  }).filter(Boolean);
}
function offerText(g, o) { return o.what + ", " + o.where + (o.boss ? " (" + o.boss + ")" : "") + ", " + o.days.map(function(d) { return DAYS[d]; }).join(", ") + " de " + clockSay(o.from) + " à " + clockSay(o.to) + (o.sum && g.purse ? ", " + coins(g, o.sum) + " " + everyText(o.every) : ""); }
// Une réponse illisible se redemande une fois, puis le rapport en garde le début : on saura pourquoi.
async function askOffers(g, given, say) {
  var raw = "", list = [];
  for(var i = 0; i < 2 && !list.length; i++) { raw = await ask(offerAsk(g, given)); list = readOffers(raw); }
  if(!list.length) say("place illisible : « " + short((raw || "rien").replace(/\s+/g, " ").trim(), 160) + " »"); return list;
}
// Faute de mieux, une place ordinaire : l'endroit de la carte qui porte le nom du métier, à ses heures d'ouverture.
function plainOffer(g, what) {
  var at = g.map.places.find(function(p) { return !p.home && (norm(what).match(/[a-z]{5,}/g) || []).some(function(w) { return placeWords(p.name).some(function(v) { return v.slice(0, 6) === w.slice(0, 6); }); }); }), shop = !!at && SHOP.test(norm(at.name)), from = at && at.open && at.open[0] < at.open[1] ? Math.max(at.open[0], 480) : shop ? 600 : 540;
  return {what: what, where: at ? at.name : "Nouveau lieu de travail", min: at ? at.min : 20, boss: "", days: shop ? [2, 3, 4, 5, 6] : [1, 2, 3, 4, 5], from: from, to: Math.min(at && at.open && at.open[0] < at.open[1] ? at.open[1] : 1440, from + 480), sum: 0, every: "mois"};
}
async function findOffers(g, say) {
  g.hunted = g.t; var list = (await askOffers(g, null, say)).slice(0, 2);
  list.forEach(function(o) { if((g.offers || []).some(function(x) { return norm(x.what) === norm(o.what); })) return; g.ids = (g.ids || 0) + 1; o.id = "o" + g.ids; o.until = g.t + 12 * DAY; g.offers = (g.offers || []).concat(o).slice(-4); say("place trouvée : " + offerText(g, o)); });
}
function applying(g, p) {
  var list = (g.offers || []).filter(function(o) { return !o.sent; }), n = norm(p.said || ""); if(!list.length || p.wait || p.sleep || !APPLIES.test(n)) return null;
  var o = list.find(function(x) { return norm(x.what).split(" ").concat(placeWords(x.where)).some(function(w) { return w.length > 4 && n.indexOf(w) >= 0; }); }) || list[/\b(deuxieme|seconde?|derniere)\b/.test(n) ? list.length - 1 : 0], at = slotFor(g); return at ? {id: o.id, at: at, ok: !!o.sure || die(10) <= 8} : null;
}
// Un entretien : un jour de semaine, quand ni le travail ni un rendez-vous ne l'empêchent.
function slotFor(g) {
  for(var k = 1; k < 9; k++) { var day = midnight(g.t) + k * DAY, wd = new Date(day).getUTCDay(); if(wd % 6 === 0) continue;
    for(var h of [10, 14, 9, 16, 11, 17, 18, 12, 8]) { var at = day + h * H; if(at < g.t + 14 * H || g.map.rounds.some(function(r) { return runs(r, day) && at > day + (r.from - 60) * M && at < day + (r.from + lasts(r) + 30) * M; }) || g.duties.some(function(d) { return !d.body && d.at && Math.abs(d.at - at) < 90 * M; })) continue; return at; } }
  return midnight(g.t) + ((new Date(g.t).getUTCDay() === 5 ? 3 : new Date(g.t).getUTCDay() === 6 ? 2 : 1)) * DAY + 18 * H;
}
function startDay(g, o) { if(o.begins) { for(var b = 0; b < 7; b++) if(o.days.indexOf(new Date(o.begins + b * DAY).getUTCDay()) >= 0) return o.begins + b * DAY; } for(var k = 1; k < 9; k++) { var day = midnight(g.t) + k * DAY; if(o.days.indexOf(new Date(day).getUTCDay()) >= 0) return day; } return midnight(g.t) + DAY; }
// La nouvelle place remplace l'ancienne : ses jours, ses heures, son endroit, qui la dirige, et la paie.
function settleIn(g, o, say) {
  var was = g.job, study = !isStudy(o.what) && (g.study || was && !was.out && tradeOf(was) === "study" && was) || null, since = startDay(g, o);
  g.duties = g.duties.filter(function(d) { return !(d.job || /^chercher de quoi/.test(d.what) || (d.work || d.trade === "work") && d.round && !d.spent && !(study && d.trade === "study")); });
  g.duties = g.duties.filter(function(d) { return d.body || d.round || d.goal || d.cost || !/^(commencer|debuter|prendre|aller|se rendre)\b/.test(norm(d.what)) || !/\b(travail\w*|poste|boulot|service)\b/.test(norm(d.what)); }); // « commencer le travail lundi » : la semaine le dit déjà
  if(study && study === was) trades(g).forEach(function(r) { r.trade = "study"; });
  g.map.rounds = g.map.rounds.filter(function(r) { return study && r.trade === "study" || !r.trade && !r.work; });
  var where = siteFor(g, o.where + ", " + o.min + " min") || o.where, name = o.boss && (present(g, o.boss)[0] || {name: o.boss}).name;
  if(name && !folkOf(g).some(function(x) { return x.name === name; })) { meet(g, name, "décide de ma place : " + o.what); if(g.spots) g.spots[name] = {live: "", home: "", at: [{where: where, days: o.days, span: [o.from, o.to]}]}; }
  g.map.rounds = clearClashes(g.map.rounds.filter(function(r) { return r.trade; }).concat({what: "travailler, " + o.what, days: o.days.slice(), every: 1, from: o.from, to: o.to, where: where, miss: "J'ai manqué une journée de travail", w: -7, soft: false, trade: "work", since: since}, g.map.rounds.filter(function(r) { return !r.trade; })));
  g.study = study; g.job = {what: o.what, boss: name || "", next: "", w: 0, run: 0, missed: 0, log: [], warned: 0, out: false, changed: true};
  if(g.purse && o.sum) { var wage = g.purse.gains.find(function(x) { return WAGE.test(norm(x.what)); }), old = wage && wage.sum, pays = {what: "ma paie", sum: o.sum, every: o.every, next: o.every === "travail" ? null : wage && wage.next && wage.every === o.every ? wage.next : midnight(g.t) + (o.every === "semaine" ? 7 : 30) * DAY + 9 * H, hand: !!(wage && wage.hand)}; if(wage) g.purse.gains[g.purse.gains.indexOf(wage)] = pays; else g.purse.gains.push(pays); say("paie : " + (old ? coins(g, old) + " → " : "") + coins(g, o.sum) + " " + everyText(o.every)); }
  ["jobless", "lostjob", "job", "warned"].forEach(function(k) { dropLine(g, k); }); addLine(g, {key: "newjob", what: "J'ai une nouvelle place : " + o.what, w: 12, life: "fade"});
  g.offers = (g.offers || []).filter(function(x) { return x.id !== o.id; }); say("NOUVELLE PLACE : " + offerText(g, Object.assign({}, o, {where: where})) + ", à partir de " + dayOf(since)); markWork(g); planExams(g, true); keepRounds(g);
}
// Une place obtenue dans le récit n'a encore ni jours ni heures : on les demande une fois.
async function fillJob(g, say) {
  var j = g.job, wage = g.purse && g.purse.gains.find(function(x) { return WAGE.test(norm(x.what)); }), sum = j.asked, begins = j.begins; delete j.blank; delete j.asked; delete j.begins;
  var o = (await askOffers(g, {what: j.what, sum: sum ? coins(g, sum) : ""}, say).catch(function(e) { console.error(e); return []; }))[0] || plainOffer(g, j.what); o.what = j.what; if(begins > g.t) o.begins = begins; if(sum || !o.sum) { o.sum = sum || wage && wage.sum || 0; if(wage) o.every = wage.every; } settleIn(g, o, say);
}

// ───── Les points d'accroche du tour ─────
function decideOff(g, p) { decideHunt(g, p); decideWork(g, p); p.off = offAsk(g, p); p.calls = p.off ? null : callOff(g, p); if(p.off || p.calls && p.duty === p.calls.id) p.duty = ""; }
function decideTrade(g, p) {
  p.review = p.hire = p.apply = p.raise = null; p.study = p.hunt = false; p.marks = []; if(!g.map || p.absent) return;
  // Une note qui tombe pendant ce tour se décide avant le récit : il doit dire la même que le jeu.
  if(!p.wait && !p.sleep) posts(g).forEach(function(x) { if(tradeOf(x) === "study") (x.marks || []).forEach(function(m) { if(!m.told && m.show <= p.to) p.marks.push(m.what + ", " + markSay(g, m)); }); });
  p.asksMark = !p.marks.length && !p.wait && posts(g).some(function(x) { return tradeOf(x) === "study"; }) && /\b(ma|mes|la|les) (notes?|resultats?)\b/.test(norm(p.said || "")) && /\b(regard\w*|consult\w*|verifi\w*|arriv\w*|tomb\w*|affich\w*|recu\w*|connaitre|decouvr\w*)\b/.test(norm(p.said || ""));
  decideExam(g, p); p.study = !p.review && !!studying(g, p); p.apply = applying(g, p); p.hunt = hunting(g, p);
  var d = g.duties.find(function(x) { return x.id === p.duty && x.job === "hire"; }), o = d && (g.offers || []).find(function(x) { return x.id === d.offer; });
  if(o && !(p.trip && (p.trip.cut || p.trip.only)) && !p.only && !p.wait && p.to >= d.at + 5 * M) p.hire = {id: d.id, offer: o.id, ok: !!o.sure || (/^réussi/.test(p.result) || p.result === "facile" && die(10) <= 7), start: startDay(g, o)};
  var wage = g.purse && g.purse.gains.find(function(x) { return WAGE.test(norm(x.what)); }), j = g.job && !g.job.out ? g.job : null;
  if(wage && j && tradeOf(j) === "work" && /\baugmentation\b/.test(norm(p.said || "")) && /\b(demande|reclame|negocie|parle|veux|voudrais|aimerais|merite)\b/.test(norm(p.said)) && !(j.raised && g.t - j.raised < 45 * DAY)) p.raise = {ok: p.roll ? /^réussi/.test(p.result) : j.w >= 2 || j.w >= 0 && die(3) === 1, sum: Math.max(1, Math.round(wage.sum * 0.06))};
}
function tradeFacts(g, p) {
  var out = [], o = function(id) { return (g.offers || []).find(function(x) { return x.id === id; }); };
  if(p.off) out.push((p.off.ok ? "On prend note de l'absence de @ (" : "On refuse ce jour à @ (") + p.off.days.map(dayOf).join(", ") + ")" + (p.off.grudge ? ", et on lui fait sentir que cela tombe mal" : p.off.ill ? ", avec un mot de rétablissement" : ", simplement") + ". Montre-le par le moyen que le joueur emploie.");
  if(p.calls) out.push("@ annule ceci, c'est décidé : " + p.calls.what + ", " + when(p.calls.at) + ". " + (p.calls.who ? p.calls.who + " l'apprend et réagit à sa façon" + (p.calls.late ? ", déçu~e que ce soit si tard" : "") + "." : ""));
  if(p.review) out.push(p.review.kind === "study" ? "Pendant ce moment, @ passe une évaluation (" + p.review.what + ") et la rend. ~il sent que cela se passe " + EXAMWORDS[p.review.level] + ". Aucune note n'est donnée maintenant : elle viendra dans quelques jours." : "Pendant ce moment, on fait le point avec @ sur son travail" + (g.job && g.job.boss ? ", et c'est " + g.job.boss + " qui parle" : "") + " : cela se passe " + EXAMWORDS[p.review.level] + "." + (p.review.raise ? " On lui accorde " + coins(g, p.review.raise) + " de plus à chaque paie." : " Aucune somme n'est promise.") + " Appuie-toi sur des faits déjà vécus ici.");
  if(p.marks && p.marks.length) out.push("Une note vient d'arriver pour @ : " + p.marks.join(" ; ") + ". Dis-la telle quelle, et aucune autre.");
  if(p.asksMark) { var past = posts(g).reduce(function(a, x) { return a.concat(tradeOf(x) === "study" ? x.marks || [] : []); }, []), late = past.filter(function(m) { return m.told; }).slice(-1)[0]; out.push(late && !past.some(function(m) { return !m.told; }) ? "La dernière note de @ : " + late.what + ", " + markSay(g, late) + ". N'en invente aucune autre." : "Aucune nouvelle note n'est encore arrivée pour @ : n'en invente pas."); }
  if(p.study) out.push("@ prépare vraiment son évaluation à venir : une chose précise qui rentre, une autre qui résiste.");
  if(p.hunt) out.push((blindApply(g, p) ? "@ n'avait encore aucune annonce sous la main : ~il commence par chercher, et n'envoie rien. " : "") + "@ repère une ou deux places possibles et les note. N'en donne ni le nom, ni le lieu, ni la paie, et personne ne l'engage maintenant.");
  if(p.apply && o(p.apply.id)) out.push("@ se propose pour cette place : " + offerText(g, o(p.apply.id)) + ". " + (p.apply.ok ? "On lui répond vite : un entretien est fixé, " + when(p.apply.at) + "." : "On lui répond poliment que la place est déjà prise."));
  if(p.hire && o(p.hire.offer)) out.push("C'est l'entretien pour cette place : " + offerText(g, o(p.hire.offer)) + ". À la fin, " + (o(p.hire.offer).boss || "la personne qui décide") + (p.hire.ok ? " engage @, et le lui dit clairement : ~il commence " + dayOf(p.hire.start) + "." : " ne retient pas @, et le lui dit clairement."));
  if(p.raise) out.push(p.raise.ok ? "@ obtient une augmentation : " + coins(g, p.raise.sum) + " de plus à chaque paie." : "@ n'obtient pas d'augmentation cette fois : on lui dit pourquoi.");
  return out;
}
function raiseWage(g, by, say) { var x = g.purse && g.purse.gains.find(function(y) { return WAGE.test(norm(y.what)); }); if(!x) return; var was = x.sum; x.sum = Math.round(x.sum + by); g.job.raised = g.t; say("paie : " + coins(g, was) + " → " + coins(g, x.sum)); }
function applyTrade(g, p, lost, say) {
  if(!g.map) return; var fails = p.result === "impossible", j, o;
  if(p.calls && !fails) { var gone = g.duties.find(function(d) { return d.id === p.calls.id; }); if(gone) { g.duties = g.duties.filter(function(d) { return d !== gone; }); say("rendez-vous annulé : " + gone.what); } if(p.calls.late && p.calls.who && folkOf(g).some(function(x) { return x.name === p.calls.who; })) tie(g, p.calls.who, -1, "annulé au dernier moment", true); }
  if(p.off && !fails) { if(p.off.ok) takeOff(g, p.off, say); else say("absence refusée : " + p.off.days.map(dayOf).join(", ")); if(p.off.grudge && g.job && !g.job.out) moveJob(g, -1, "une absence qui tombe mal", say); }
  if(p.study) { j = studying(g, p); if(j) { j.exam.prep = (j.exam.prep || 0) + Math.round((p.to - p.start) / M); say("préparé : " + j.exam.what + ", " + j.exam.prep + " min en tout"); addLine(g, {key: "ready", what: "J'ai avancé dans mes révisions", w: 3, life: "fade"}); } }
  // La copie rendue, on peut sortir.
  var ends = function(x, kind, what, level, note) { x.exams = (x.exams || 0) + 1; x.exam = null; g.duties.forEach(function(d) { if(d.exam !== kind) return; d.seen = true; if(kind === "study" && level + note > 0 && d.at && g.t > d.at) { d.long = Math.min(d.long, Math.max(1, Math.round((g.t - d.at) / M))); d.spent = Math.max(d.spent || 0, d.long); d.part = true; } }); x.marks = (x.marks || []).concat({t: g.t, what: what, level: level, note: note, show: kind === "study" ? g.t + (1 + die(3)) * DAY : g.t}).slice(-12); };
  if(p.review) {
    j = posts(g).find(function(x) { return x.exam && tradeOf(x) === p.review.kind; });
    if(j) { ends(j, p.review.kind, p.review.what, p.review.level, p.review.note); say("évaluation passée : " + p.review.what);
      if(p.review.kind === "work") { addLine(g, {key: "review", what: ["Le point sur mon travail s'est mal passé", "On attend mieux de moi au travail", "On est content de mon travail", "On m'a félicité~e pour mon travail"][p.review.level], w: [-7, -3, 3, 7][p.review.level], life: "fade"}); if(p.review.level !== 1) moveJob(g, p.review.level ? 1 : -1, "le point sur mon travail", say); if(p.review.raise) raiseWage(g, p.review.raise, say); } }
  }
  lost.filter(function(d) { return d.exam && !d.seen; }).forEach(function(d) { j = posts(g).find(function(x) { return x.exam && tradeOf(x) === d.exam; }); if(j) ends(j, d.exam, d.base || d.what, 0, 0); say("évaluation manquée : " + (d.base || d.what)); });
  // Les notes tombent quelques jours plus tard.
  posts(g).forEach(function(x) { (x.marks || []).forEach(function(m) { if(m.show > g.t || m.told || p.sleep || p.wait) return; m.told = true; if(tradeOf(x) !== "study") return; var word = m.what + ", " + markSay(g, m); say("note reçue : " + word); addLine(g, {key: "mark", what: "J'ai eu ma note : " + word, w: [-7, -3, 3, 7][m.level], life: "fade"}); if(x === g.job && m.level !== 1) moveJob(g, m.level ? 1 : -1, "note : " + word, say); else if(x === g.study && m.level !== 1) x.w = Math.max(-6, Math.min(5, x.w + (m.level ? 1 : -1))); }); });
  if(p.apply && (o = (g.offers || []).find(function(x) { return x.id === p.apply.id; })) && !/^(raté|désastre|impossible)$/.test(p.result)) {
    if(!p.apply.ok) { g.offers = g.offers.filter(function(x) { return x !== o; }); say("candidature refusée : " + o.what); }
    else { o.sent = true; o.until = p.apply.at + 2 * DAY; g.ids = (g.ids || 0) + 1; var at = siteFor(g, o.where + ", " + o.min + " min"), what = "passer l'entretien pour cette place : " + o.what; g.duties.push({id: "j" + g.ids, job: "hire", offer: o.id, what: what, at: p.apply.at, due: p.apply.at + 20 * M, lead: 30, where: at || undefined, q: "@ a-t-~il fait ceci : " + what + " ?", miss: ["J'ai manqué cet entretien : " + o.what, -7]}); say("entretien : " + o.what + ", " + when(p.apply.at)); }
  }
  if(p.hire && (o = (g.offers || []).find(function(x) { return x.id === p.hire.offer; }))) { g.duties = g.duties.filter(function(d) { return d.id !== p.hire.id; }); if(p.hire.ok) settleIn(g, o, say); else { g.offers = g.offers.filter(function(x) { return x !== o; }); addLine(g, {key: "offer", what: "On ne m'a pas pris~e : " + o.what, w: -7, life: "fade"}); say("pas retenu : " + o.what); } }
  if(p.raise) { if(p.raise.ok) { raiseWage(g, p.raise.sum, say); addLine(g, {key: "raise", what: "J'ai obtenu une augmentation", w: 7, life: "fade"}); } else { g.job.raised = g.t - 30 * DAY; say("augmentation refusée"); } }
  g.offers = (g.offers || []).filter(function(x) { return x.until > g.t; });
  planExams(g);
}
function markSay(g, m) { return tradeOf(g.study || g.job) === "study" && new Date(m.t).getUTCFullYear() < NOWHERE && new Date(m.t).getUTCFullYear() > 1880 ? m.note + " sur 20" : ["mauvais", "passable", "bon", "très bon"][m.level]; }
// Ce qui demande une question de plus à l'IA, une fois le tour compté.
async function learnTrade(g, p) {
  var out = [], say = function(x) { out.push(x); };
  try { if(g.job && g.job.blank && !g.job.out && g.map) { note("Ta nouvelle place prend forme…"); await fillJob(g, say); } else if(p.hunt && g.map) { note("Tu cherches une place…"); await findOffers(g, say); } } catch(e) { console.error(e); out.push("place : échec de lecture"); }
  return out;
}
// À la création : ce qui manque se complète, et la première évaluation est fixée.
function openWeek(g) {
  if(!g.map) return; var kinds = g.map.rounds.map(function(r) { return r.trade; }).filter(Boolean);
  if(!g.job && kinds.length && g.purse) g.job = {what: L(g).who, boss: "", next: "", w: 0, run: 0, missed: 0, log: [], warned: 0};
  if(g.job && !g.job.out && tradeOf(g.job) === "work" && kinds.indexOf("study") >= 0 && kinds.indexOf("work") >= 0) g.study = {what: isStudy(L(g).who) ? L(g).who : "élève, cours du soir", boss: "", next: "", w: 0, log: []};
  markWork(g); planExams(g, true);
}

// ───── Le panneau : sept jours, ce qu'on peut y changer, et le métier ─────
function personOf(g, d) { return (folkOf(g).find(function(x) { return d.guest === x.name || named(x.name, d.what); }) || {}).name || ""; }
function weekHtml(g, off) {
  var plans = agenda(g), site = function(d) { return g.map ? "<select data-where='" + esc(d.id) + "' aria-label='Endroit : " + esc(d.what) + "'" + off + "><option value=''>sans endroit</option>" + g.map.places.map(function(p) { return "<option" + (d.where === p.name ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select>" : "<span></span>"; };
  var act = function(kind, id, word) { return "<button class='mini' data-week='" + kind + "' data-id='" + esc(String(id)) + "'" + off + ">" + word + "</button>"; }, draw = function(x, day) {
    var d = x.d, a = d && plans.find(function(y) { return y.d === d; }), r = d ? d.round && (g.map ? g.map.rounds : []).find(function(y) { return y.what === (d.base || d.what); }) : x.r, trade = d ? d.trade || d.work : r.trade || r.work, small = [];
    if(d && d.spent) small.push("en cours"); if(d && !d.spent && a && a.far) small.push(a.late ? a.tight ? "trop juste après ce qui précède : " + a.far + " min de trajet" : "en retard d'au moins " + a.late + " min" : "partir à " + hour(a.out) + ", " + a.far + " min de trajet"); if(!d && x.where) small.push(x.where);
    var tools = d && d.spent ? "" : trade ? act("off", x.at, "Prévenir d'une absence") : d ? (d.job ? "" : "<button class='mini' data-strict='" + esc(d.id) + "'" + off + " title='Changer'>" + (d.soft ? "heure souple" : "heure stricte") + "</button> ") + (d.round ? act("skip", d.id, "Pas cette fois") : personOf(g, d) ? act("move", d.id, "Décaler") + " " + act("call", d.id, "Annuler") : act("drop", d.id, "Y renoncer")) : act("skipr", x.i + ":" + day, "Pas cette fois");
    return "<div class='piece'><div><strong>" + ((d ? d.soft : softRound(r)) ? "vers " : "") + hour(x.at) + (x.long ? " à " + hour(x.at + x.long * M) : "") + "</strong> " + esc(x.what) + (small.length ? "<small" + (a && a.late ? " class='down'" : "") + ">" + esc(small.join(" · ")) + "</small>" : "") + (r && r.what && !trade ? "<small>revient " + esc(daysText(r)) + "</small>" : "") + (tools ? "<small>" + tools + "</small>" : "") + "</div>" + (d ? site(d) : "<span></span>") + "</div>";
  };
  var days = weekView(g, 7), html = days.map(function(x) { return "<h3>" + esc(dayName(g, x.day + H)) + "</h3>" + (x.rows.length ? x.rows.map(function(y) { return draw(y, x.day); }).join("") : "<p class='note'>Rien de prévu.</p>"); }).join(""), far = g.duties.filter(function(d) { return !d.body && d.at && midnight(d.at) > days[6].day; }).sort(function(a, b) { return a.at - b.at; });
  if(far.length) html += "<h3>Plus tard</h3>" + far.map(function(d) { return "<div class='piece'><div><strong>" + esc(when(d.at)) + "</strong> " + esc(d.what) + "</div>" + site(d) + "</div>"; }).join("");
  return html;
}
// Ce que fait un bouton de la semaine : une phrase à envoyer quand quelqu'un doit l'apprendre, sinon un simple changement.
function weekDeed(g, kind, id) {
  var d = g.duties.find(function(x) { return x.id === id; }), who = d && personOf(g, d), day = function(t) { return midnight(t) === midnight(g.t) ? "aujourd'hui" : dayOf(t); };
  if(kind === "off") { var j = g.job && !g.job.out ? g.job : null; return {say: "Je préviens " + (j && j.boss || (j && tradeOf(j) === "study" ? "l'administration" : "mon travail")) + " : « Je serai absent" + (L(g).she ? "e" : "") + " " + day(Number(id)) + ". »"}; }
  if(kind === "move" && d) return {say: "J'écris à " + who + " : « Pour " + day(d.at) + " à " + hour(d.at) + ", on peut décaler ? »"};
  if(kind === "call" && d) return {say: "J'écris à " + who + " : « Finalement je peux pas venir " + day(d.at) + ", on annule, désolé" + (L(g).she ? "e" : "") + ". »"};
  if(kind === "skipr") { var at = id.split(":"), r = g.map.rounds[Number(at[0])]; if(r) r.off = (r.off || []).concat(Number(at[1])); return {done: !!r}; }
  if(!d) return {}; if(kind === "skip") { g.duties = g.duties.filter(function(x) { return x !== d; }); return {done: true}; }
  if(kind === "drop") { g.duties = g.duties.filter(function(x) { return x !== d; }); addLine(g, {key: "miss:" + d.id, what: "J'ai renoncé à ceci : " + d.what, w: -3, life: "fade"}); return {done: true}; }
  return {};
}
// Un nouveau rendez-vous : seul, il s'écrit ; à deux, il se propose.
function addPlan(g, x) {
  var day = midnight(g.t) + Number(x.day) * DAY, m = (x.hour || "").match(/^(\d{1,2}):(\d{2})/), at = m && day + Number(m[1]) * H + Number(m[2]) * M, what = short((x.what || "").trim().replace(/[<>|]/g, "").replace(/\.$/, ""), 80);
  if(!m || at <= g.t) return {bad: "Il faut une heure à venir."};
  if(x.who) return {say: "J'écris à " + x.who + " : « On se voit " + (Number(x.day) ? dayOf(at) : "aujourd'hui") + " à " + hour(at) + (x.where ? ", ici : " + x.where : "") + (what ? ", pour " + what : "") + " ? »"};
  if(!what) return {bad: "Dis ce que tu veux faire."};
  g.ids = (g.ids || 0) + 1; var d = {id: "m" + g.ids, what: what.replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(y) { return y.toLowerCase(); }), at: at, due: at + 90 * M, soft: true, lead: 20, q: "@ a-t-~il pris part à ceci : " + what + " ?", miss: ["Je n'ai pas fait ceci : " + what, -3]}; if(x.where) d.where = x.where; g.duties.push(d); return {done: true, d: d};
}
function tradeHtml(g, off) {
  var html = ""; if(!g.map) return "";
  posts(g).forEach(function(j) {
    var kind = tradeOf(j), hours = weekHours(trades(g).filter(function(r) { return (r.trade || "work") === kind || posts(g).length < 2; }).map(function(r) { return Object.assign({}, r, {trade: kind}); })), marks = (j.marks || []).filter(function(m) { return m.told || m.show <= g.t; }).slice(-5).reverse();
    if(j === g.study) html += "<h3>Mes études</h3><p>" + esc(j.what) + ".</p>"; if(hours) html += "<p>" + Math.round(hours) + " h par semaine.</p>";
    if(j.exam) html += "<p><strong>Prochaine évaluation</strong> : " + esc(dayOf(j.exam.day + H) + ", " + (j.exam.kind === "study" ? j.exam.what : "un point sur mon travail")) + (j.exam.prep ? ", " + j.exam.prep + " min de préparation" : ", rien de préparé") + ".</p>";
    if(marks.length) html += "<ul>" + marks.map(function(m) { return "<li>" + esc(dayOf(m.t) + " : " + m.what + ", " + (kind === "study" ? markSay(g, m) : ["mal passé", "moyen", "bien passé", "très bien passé"][m.level])) + "</li>"; }).join("") + "</ul>"; });
  var list = (g.offers || []).filter(function(o) { return o.until > g.t; });
  if(list.length) html += "<h3>Places repérées</h3>" + list.map(function(o) { return "<div class='piece'><div>" + esc(o.what) + "<small>" + esc(offerText(g, o).slice(o.what.length + 2)) + "</small></div>" + (o.sent ? "<span>entretien prévu</span>" : "<button data-offer='" + esc(o.id) + "'" + off + ">Postuler</button>") + "</div>"; }).join("");
  return html + "<p><button data-hunt='1'" + off + ">" + (g.job && !g.job.out ? "Chercher une autre place" : "Chercher du travail") + "</button></p>";
}
