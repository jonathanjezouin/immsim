"use strict";
FILES.argent = "4.0.1";
// ───── L'argent et le métier : ce qu'on a, ce qui rentre, ce qui sort, ce qu'on doit, et une place qu'on peut perdre ─────
// g.purse = {unit, cash, saved, where, gains: [{what, sum, every, next, hand}], costs: [{what, sum, every, next, auto, who}], debts: [{who, sum, due, why, mine}], log}. every : mois, semaine, an, travail (à chaque journée faite) ou un nombre de jours.
// g.job = {what, boss, next, w, run, missed, log, warned, out}. w va de -6 à 5 ; le héros sent où il en est, jamais un chiffre.
var PURSEKEYS = /^(argent|revenu|charge|dette|creance|emploi)$/;
function sumIn(t) { var m = (t || "").replace(/J\s*\+\s*\d+/gi, " ").replace(/(\d)[ \u00a0\u202f.](?=\d{3}(?!\d))/g, "$1").match(/\d+(?:[.,]\d{1,2}(?!\d))?/); return m ? Math.round(Number(m[0].replace(",", ".")) * 100) / 100 : null; }
function coins(g, n) { n = Math.round(n * 100) / 100; var s = (n % 1 ? n.toFixed(2).replace(".", ",") : String(n)).replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1 "); return s + " " + g.purse.unit; }
function everyIn(text) { var n = norm(text), m = n.match(/tous les (\d+) jours|un jour sur (\d+)/); return /jours? (travaille|de travail)|par (service|tache|course)|chaque (service|tache|course)/.test(n) ? "travail" : m ? String(m[1] || m[2]) : /quinzaine|deux semaines/.test(n) ? "14" : /semaine|hebdo/.test(n) ? "semaine" : /mois|mensuel/.test(n) ? "mois" : /\ban\b|annee|annuel/.test(n) ? "an" : /tous les jours|chaque jour|quotidien/.test(n) ? "1" : ""; }
function everyText(e) { return {mois: "tous les mois", semaine: "toutes les semaines", an: "tous les ans", travail: "chaque jour travaillé", "1": "tous les jours"}[e] || "tous les " + e + " jours"; }
function nextTime(t, e) { var d = new Date(t); return e === "mois" ? d.setUTCMonth(d.getUTCMonth() + 1) : e === "an" ? d.setUTCFullYear(d.getUTCFullYear() + 1) : t + (e === "semaine" ? 7 : Math.max(1, Number(e) || 1)) * DAY; }
// « J+3 », « le 28 », « vendredi », « demain » : un matin à venir.
function dateIn(g, text) {
  var n = norm(text), m = n.match(/j\s*\+\s*(\d+)/), zero = g.t - ((g.t % DAY) + DAY) % DAY + 9 * H, k;
  if(m) return zero + Math.min(400, Number(m[1])) * DAY;
  if(/\bdemain\b/.test(n)) return zero + DAY; if(/aujourd'hui|ce soir/.test(n)) return zero;
  if((m = n.match(/\ble (\d{1,2})(?!\d)/)) && Number(m[1]) <= 31) for(k = 1; k <= 62; k++) if(new Date(zero + k * DAY).getUTCDate() === Number(m[1])) return zero + k * DAY;
  var w = WEEKDAYS.findIndex(function(d, i) { return dayIn(i, n); });
  if(w >= 0 && !/\bmar(s|che|chand)/.test(n)) for(k = 1; k <= 7; k++) if(new Date(zero + k * DAY).getUTCDay() === w) return zero + k * DAY;
  return null;
}
function readPurse(text) {
  var out = {unit: "", cash: 0, saved: 0, where: "", gains: [], costs: [], debts: [], job: null, seen: 0};
  dropOwn(text || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").forEach(function(l) {
    var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/), k = m && norm(m[1]); if(!m || !PURSEKEYS.test(k)) return;
    var none = function(x) { return !x || /^(rien|aucune?|neant|nothing|none)\b/.test(norm(x)); }, c = m[2].split("|").map(function(x) { return x.trim().replace(/\s*\.$/, ""); }).filter(Boolean);
    if(k === "argent") {
      if(c.length < 2 && none(c[0])) return;
      var sign = m[2].match(/[€$£]|\beuros?\b/i), first = !/\d/.test(c[0]) && !none(c[0]) ? c[0].replace(/^[^:]*:\s*/, "").replace(/^(le |la |les |l'|des |du )/i, "") : "", bare = 0;
      out.unit = sign ? (/euro/i.test(sign[0]) ? "€" : sign[0]) : short(first || (m[2].match(/\d+(?:[ .,]\d+)*\s*([A-Za-zÀ-ÿ]{3,})/) || [])[1] || "pièces", 20); out.seen++;
      c.forEach(function(x) { var s = sumIn(x), n = norm(x); if(s === null) return; var side = /de cote|compte|banque|livret|coffre|epargne|economies/.test(n) || !/sur (lui|elle|soi|moi)|liquide|poche|en main/.test(n) && bare > 0; bare++; if(side) { out.saved = s; out.where = short(x.replace(/^[^:]{0,20}:\s*/, "").replace(/\d+(?:[ \u00a0\u202f.,]\d+)*/, "").replace(/[€$£]|\beuros?\b/gi, "").replace(out.unit, "").replace(/^[\s,;:()]+(?:et )?|[\s,;:()]+$/g, "").replace(/^(où|sur|dans|en) (?=(son|sa|un|une|mon|ma) )/i, "$1 "), 50); } else out.cash = s; });
      return;
    }
    if(none(c[0])) return;
    if(k === "emploi") {
      var j = {what: short(c[0].replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(x) { return x.toLowerCase(); }), 80), boss: "", next: "", w: 0}, rest = [];
      c.slice(1).forEach(function(x) { var n = norm(x); if(/^((plutot |tres |assez )?(bien|mal) vue?|ordinaire|apprecie|en danger|menacee?)\b/.test(n)) j.w = /^(plutot |tres |assez )?bien|^apprecie/.test(n) ? 2 : /^ordinaire/.test(n) ? 0 : -2; else rest.push(x); });
      if(!none(rest[0])) j.boss = short(rest[0], 40);
      // « Marc (oncle) / patron de l'agence » : deux personnes, et le patron n'a pas de nom
      if(/^[^/]*\)\s*\/\s*[^/]*\b(patron|chef|direct|respons|gerant)/.test(norm(rest[0] || ""))) j.boss = ""; if(!none(rest[1])) j.next = short(rest[1].replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(x) { return x.toLowerCase(); }), 80);
      out.job = j; out.seen++; return;
    }
    var x = {what: short(c[0].replace(/^[A-ZÀ-Ý](?=[a-zà-ÿ])/, function(y) { return k === "revenu" || k === "charge" ? y.toLowerCase() : y; }), 70), sum: null, every: "", when: "", auto: false, hand: false, who: ""};
    c.slice(1).forEach(function(y) {
      var n = norm(y), e = everyIn(y), dated = /j\s*\+\s*\d|\ble \d{1,2}\b|^avant\b|^sans (date|limite)|\bdemain\b/.test(n) || new RegExp("\\b(" + DAYS.join("|") + ")\\b").test(n);
      if(e && !x.every) { x.every = e; if(dated) x.when = x.when || y; return; }
      if(dated) { x.when = y; return; }
      if(/preleve|tout seul|automati/.test(n)) { x.auto = true; return; } if(/^(a payer|paye |payee? |de sa main)/.test(n)) return;
      if(/^(en main|en liquide|liquide|especes|de la main)/.test(n)) { x.hand = true; return; } if(/^(verse|sur (le|son|un) compte)/.test(n)) return;
      if(x.sum === null && sumIn(y) !== null) { x.sum = sumIn(y); return; }
      if(!x.who && !none(y)) x.who = short(y.replace(/^à (?=[A-ZÀ-Ý])/, ""), 80);
    });
    if(!x.sum) return; out.seen++;
    if(k === "revenu") out.gains.push(x); else if(k === "charge") out.costs.push(x); else out.debts.push(Object.assign(x, {mine: k === "dette"}));
  });
  out.gains = out.gains.slice(0, 4); out.costs = out.costs.slice(0, 5); out.debts = out.debts.slice(0, 6);
  return out;
}
function isCash(label, unit) { var m = label.match(SUM); var alias = {"€": "euro", "£": "livr", "$": "doll", eur: "euro", gbp: "livr", usd: "doll", frf: "fran", chf: "fran", bef: "fran", itl: "lire"}, stem = function(x) { return alias[norm(x)] || norm(x).slice(0, 4); }; return !!m && (stem(m[2]) === stem(unit) && !/^\s*(de|d'|du|sur)\b/.test(norm(label.slice(m.index + m[0].length))) || /\b(argent|economies|bourse|billets|monnaie|liasse|pieces)\b/.test(norm(label))); }
// Une cliente ou un élève ne décide pas de la place du héros.
function bossLike(g, n) { var x = folkOf(g).find(function(y) { return y.name === n; }), a = x ? norm(x.about) : ""; return !/\b(cliente?|patiente?|eleve|neveu|niece|locataire)\b/.test(a.split(/[,;]/).slice(0, 3).join(",")) || /\b(patronn?e?|responsable|gerante?|cheff?e?|employeu\w+|direct\w+|proprietaire)\b/.test(a); }
function setPurse(g, made) {
  if(!made.seen) return false;
  var old = g.purse, was = g.job, who = function(n) { return (present(g, n)[0] || {name: n}).name; };
  if(made.unit) {
    g.purse = {unit: made.unit, cash: made.cash, saved: made.saved, where: made.where, log: old ? old.log : [],
      gains: made.gains.map(function(x) { var e = x.every || "mois"; return {what: x.what.replace(/^(sa|son|ses) /, function(w) { return {"sa ": "ma ", "son ": "mon ", "ses ": "mes "}[w]; }), sum: x.sum, every: e, next: e === "travail" ? null : dateIn(g, x.when) || g.t - g.t % DAY + (e === "semaine" ? 5 : 12) * DAY + 9 * H, hand: x.hand, who: x.who || ""}; }),
      costs: made.costs.map(function(x) { var e = x.every && x.every !== "travail" ? x.every : "mois"; return {what: x.what.replace(/^(sa|son|ses) /, function(w) { return {"sa ": "ma ", "son ": "mon ", "ses ": "mes "}[w]; }), sum: x.sum, every: e, next: dateIn(g, x.when) || g.t - g.t % DAY + (e === "semaine" ? 4 : 9) * DAY + 9 * H, auto: x.auto, who: x.who}; }),
      debts: made.debts.map(function(x) { return {who: who(x.what), sum: x.sum, due: dateIn(g, x.when), why: x.who, mine: x.mine}; })};
    g.purse.gains.forEach(function(x) { var y = old && old.gains.find(function(z) { return z.what === x.what; }); if(y && y.less) x.less = y.less; if(y && y.last) x.last = y.last; }); g.purse.asks = old && old.asks || [];
      // Le loyer écrit deux fois, comme charge et comme dette, n'est dû qu'une fois.
    g.purse.debts = g.purse.debts.filter(function(x) { return !(x.mine && g.purse.costs.some(function(c) { return c.sum === x.sum && c.who && norm(c.who) === norm(x.who); })); });
    g.purse.costs.forEach(function(x) { var y = old && old.costs.find(function(z) { return z.what === x.what; }); if(y && y.got) x.got = y.got; });
    g.purse.due = old && old.due || [];
    // L'argent n'est plus un objet parmi les autres.
    g.things = g.things.filter(function(t) { return !isCash(t, g.purse.unit); }); if(g.kit) syncKit(g);
    g.duties = g.duties.filter(function(d) { return !(d.cost && d.own); }); g.duties.forEach(function(d) { delete d.cost; });
  }
  g.job = made.job ? Object.assign({run: 0, missed: 0, log: [], warned: 0}, was && !was.out ? was : {}, made.job, {boss: made.job.boss && bossLike(g, who(made.job.boss)) ? who(made.job.boss) : ""}, was && !was.out ? {w: was.w} : {}) : made.unit && was && was.out ? was : null;
  if(g.job && !g.job.out) dropLine(g, "jobless");
  markWork(g); billDuties(g); feelPurse(g, function() {});
  return true;
}
function purseText(g) {
  var u = g.purse, day = function(t) { return "J+" + Math.max(0, Math.floor(t / DAY) - Math.floor(g.t / DAY)); }, line = function(k, c) { return k + " : " + c.filter(Boolean).join(" | "); }, n = function(x) { return coins(g, x); };
  return (u ? [line("ARGENT", [u.unit, "sur moi : " + n(u.cash), "de côté : " + n(u.saved) + (u.where ? ", " + u.where : "")])]
    .concat(u.gains.map(function(x) { return line("REVENU", [x.what, n(x.sum), everyText(x.every), x.next ? day(x.next) : "", x.hand ? "en main" : "versé", x.who]); }), u.costs.map(function(x) { return line("CHARGE", [x.what, n(x.sum), everyText(x.every), day(x.next), x.auto ? "prélevé tout seul" : "à payer moi-même", x.who]); }),
      u.debts.map(function(x) { return line(x.mine ? "DETTE" : "CRÉANCE", [x.who, n(x.sum), x.due ? "avant " + day(x.due) : "sans date", x.why]); })) : [])
    .concat(g.job && !g.job.out ? line("EMPLOI", [g.job.what, g.job.boss || "personne", g.job.next || "rien", g.job.w > 1 ? "bien vu" : g.job.w < 0 ? "mal vu" : "ordinaire"]).replace("| personne |", "| rien |") : []).join("\n");
}
function jobWord(j) { return j.w <= -3 ? "on songe à se passer de moi" : j.w < 0 ? "on m'a à l'œil" : j.w === 0 ? "on me traite comme les autres" : j.w < 3 ? "on est content de moi" : "on compte sur moi"; }
// Ce qu'en lit l'IA.
function purseNote(g) {
  var u = g.purse, j = g.job, n = function(x) { return coins(g, x); }, mine = u ? u.debts.filter(function(x) { return x.mine; }) : [], owed = u ? u.debts.filter(function(x) { return !x.mine; }) : [], list = function(k, x) { return x.length ? " " + k + " : " + x.join(" ; ") + "." : ""; };
  return (u ? "\nARGENT DU HÉROS : " + n(u.cash) + " en poche" + (u.saved || u.where ? ", " + n(u.saved) + " de côté" + (u.where ? " (" + u.where + ")" : "") : "") + "." + list("On lui a promis", (u.due || []).map(function(x) { return n(x.sum) + ", " + x.who + ", " + when(x.t) + (x.hand ? " ; à aller chercher, pas encore reçu" : " ; pas encore reçu"); })) + list("Va recevoir", u.gains.map(function(x) { return x.what + ", " + n(x.sum) + (x.next ? ", " + dayOf(x.next) : ", " + everyText(x.every)); })) + list("Devra payer", u.costs.map(function(x) { return x.what + ", " + n(x.sum) + ", " + dayOf(x.next); })) + familyNote(g)
      + list("Doit", mine.map(function(x) { return n(x.sum) + " à " + x.who + (x.due ? ", avant " + dayOf(x.due) : "") + (x.why ? " (" + x.why + ")" : ""); })) + list("On doit au héros", owed.map(function(x) { return x.who + ", " + n(x.sum) + (x.due ? ", avant " + dayOf(x.due) : ""); })) : "")
    + (j ? "\nMÉTIER DU HÉROS : " + (j.out ? "a perdu ou quitté sa place, n'a plus de travail." : j.what + (j.boss ? " ; " + j.boss + " décide de sa place" : "") + ". Le héros sent ceci : " + jobWord(j) + ".") : "");
}
function purseAsk(life, about) {
  return "Tu prépares un récit de vie. Décris l'argent du héros et sa place dans son métier : des sommes ordinaires et crédibles pour cette époque, ce monde et ce métier, assez justes pour que l'argent compte dans ses journées.\n\n" + (about || life.source || "").split("\n").filter(function(l) { return !/^(CONSTATS?|GÊNE|PLAISIR|EXCLURE|VÊTEMENT|RANGÉ|SOIN|GOÛT|MARQUE|MEUBLES|FOULE|APPARENCE)/.test(l); }).join("\n")
    + "\n\nSi la fiche donne déjà une somme, une dette ou une facture, reprends-la telle quelle, une seule fois. Ce que quelqu'un d'autre paie pour lui, d'après la fiche, n'est pas une charge du héros. Si sa famille l'aide régulièrement, cette aide tient en une seule ligne REVENU, à part de sa paie, avec le nom du proche qui la verse. Sauf si la fiche parle de misère, de dettes ou de retard, ce qu'il a de côté suffit à payer le prochain loyer, ou sa paie tombe avant. J+0 est aujourd'hui.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n"
    + ["ARGENT : la monnaie de ce monde, en un mot ou un signe | sur lui : la somme en chiffres | de côté : la somme en chiffres, puis où elle est gardée",
      "REVENU : ce qui lui rapporte de l'argent (sa paie, ses ventes, une aide), sinon rien | la somme à chaque fois | tous les mois, toutes les semaines ou chaque jour travaillé | la prochaine fois, comme J+6 | versé ou en main | qui le verse, si c'est un proche, sinon rien",
      "CHARGE : ce qu'il paie pour se loger, sinon rien | la somme | tous les mois ou toutes les semaines | la prochaine fois, entre J+2 et J+9 | prélevé tout seul ou à payer soi-même | à qui", "CHARGE : une autre dépense qui revient, propre à cette vie, sinon rien | la somme | tous les mois ou toutes les semaines | la prochaine fois, comme J+12 | prélevé tout seul ou à payer soi-même | à qui",
      "DETTE : la personne ou l'endroit à qui le héros doit de l'argent, sinon rien | la somme | avant J+5, ou sans date | pourquoi, en peu de mots", "CRÉANCE : une personne qui doit de l'argent au héros, sinon rien | la somme | avant J+5, ou sans date | pourquoi",
      "EMPLOI : sa place exacte dans son métier ou ses études, en peu de mots, sinon rien | le nom de la personne qui décide de sa place, de préférence une des personnes de la fiche, sinon rien | la place un peu meilleure qu'il pourrait obtenir, sinon rien | bien vu, ordinaire ou mal vu"].join("\n");
}
async function makePurse(life, about) {
  for(var i = 0; i < 2; i++) { var raw = (await ask(purseAsk(life, about))).replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/); return m && PURSEKEYS.test(norm(m[1])) ? m[1].toUpperCase() + " : " + m[2].trim() : ""; }).filter(Boolean).join("\n"); if(readPurse(raw).seen) return raw; }
  throw new Error("aucune ligne d'argent lisible");
}
// Le travail : ce qui revient, dure et compte le plus. Tout rendez-vous au même endroit en fait partie.
function markWork(g) {
  if(!g.map) return;
  var size = function(r) { return (r.to - r.from + 1440) % 1440; }, j = g.job && !g.job.out ? g.job : null, told = g.map.rounds.filter(function(r) { return r.trade; }), own = j ? told.filter(function(r) { return r.trade === tradeOf(j); }) : [], best = j && !own.length && !told.length && !j.changed ? g.map.rounds.filter(function(r) { return size(r) >= 120 && !r.trade; }).sort(function(a, b) { return size(b) - size(a) || a.w - b.w; })[0] : null;
  var works = own.length ? own : best ? [best] : j ? told : [];
  g.map.rounds.forEach(function(r) { r.work = works.indexOf(r) >= 0; });
  g.duties.forEach(function(d) { if(d.at) d.work = !d.job && !d.goal && works.some(function(r) { return d.round ? (d.base || d.what) === r.what : !!d.where && d.where === r.where && !(placeNamed(g, d.where) || {}).home; }); });
}
// Ce qu'il faut payer soi-même devient une attente quelques jours avant.
function billDuties(g) {
  if(!g.purse) return;
  g.purse.costs.forEach(function(c) {
    if(c.auto && g.duties.some(function(d) { return !d.body && /^(payer|regler|verser)/.test(norm(d.what)) && (names(d, c.what) || !!c.who && named(c.who, d.what)); })) c.auto = false; // la fiche dit les deux : le joueur paie lui-même
    if(c.auto || c.next - g.t > 4 * DAY || g.duties.some(function(d) { return d.cost === c.what; })) return;
    var due = Math.max(c.next + 11 * H, g.t + 3 * H), twin = g.duties.find(function(d) { return !d.body && /^(payer|regler|verser)/.test(norm(d.what)) && (names(d, c.what) || !!c.who && named(c.who, d.what)); });
    if(twin) { twin.cost = c.what; return; }
    g.ids = (g.ids || 0) + 1; g.duties.push({id: "c" + g.ids, cost: c.what, own: true, what: "payer ceci : " + c.what + " (" + coins(g, c.sum) + ")", at: null, due: due, q: "@ a-t-~il payé ceci : " + c.what + " ?", miss: ["Je n'ai pas payé ceci : " + c.what, -7]});
  });
}
// Le joueur parle-t-il de payer cette dette ou cette facture ? Acheter des bonbons chez sa propriétaire n'est pas payer son loyer.
function paysFor(g, p, what, who) {
  var n = norm((p.said || "") + " " + (p.stake || "")), about = !!who && named(who, n) || !!what && names({what: what}, n) || !!who && present(g, n).some(function(x) { return x.name === who; });
  if(/\b(achet\w*|achat|command\w*)\b/.test(n)) return about && /\b(loyer|factures?|dettes?|rembours\w*|solder|dois|pa(ie|ye|yer))\b/.test(n);
  return p.price > 0 && about || /\b(pa(ie|ies|ye|yes|yer|iement)|regle\w*|rembours\w*|(?<!\b(?:me|te|se|y) )(?:rends?|rendre)|donne\w*|tends?|tendre|vers(e|er|ement)|solder|loyer|factures?|dettes?|je (te|lui|vous|leur) dois)\b/.test(n);
}
// Le premier paiement à venir que rien ne couvrira.
function shortfall(g) {
  var u = g.purse, left = u.cash + u.saved, all = [], end = g.t + 12 * DAY;
  u.gains.forEach(function(x) { if(x.every !== "travail") all.push({t: x.next, sum: x.sum - (x.less || 0)}); });
  u.costs.forEach(function(x) { all.push({t: x.next + 1, sum: -x.sum, what: x.what}); }); (u.due || []).forEach(function(x) { if(!x.hand) all.push({t: x.t, sum: x.sum}); }); u.debts.forEach(function(x) { if(x.due) all.push({t: x.due + 1, sum: x.mine ? -x.sum : 0, what: "ce que je dois à " + x.who}); });
  var daily = u.gains.filter(function(x) { return x.every === "travail"; }).reduce(function(s, x) { return s + x.sum; }, 0) * 5 / 7;
  all.sort(function(a, b) { return a.t - b.t; });
  for(var x of all) { if(x.t > end) break; left += x.sum; if(left + daily * Math.max(0, x.t - g.t) / DAY < 0) return x; }
  return null;
}
// Le joueur a-t-il voulu payer ?
function pays(p) { return p.price > 0 || /\b(pa(ie|ies|ye|yes|yer|iement)|regle\w*|rembours\w*|(?<!\b(?:me|te|se|y) )(?:rends?|rendre)|donne\w*|tends?|tendre|vers(e|er|ement)|achet\w*|achat|loyer|factures?|dettes?|je (te|lui|vous|leur) dois|avance)\b/.test(norm((p.said || "") + " " + (p.stake || ""))); }
function feelPurse(g, say) {
  if(!g.purse) return;
  var x = shortfall(g), l = getLine(g, "purse"), left = g.purse.cash + g.purse.saved, bills = g.purse.costs.reduce(function(s, c) { return s + c.sum; }, 0), what = x ? "Je ne sais pas comment payer ceci : " + x.what + ", " + dayOf(x.t) : bills && left < bills * 0.05 ? "Il ne me reste presque rien" : "", w = x && x.t - g.t < 4 * DAY ? -7 : -3;
  if(!what) { if(l) { dropLine(g, "purse"); if(l.w < -3) { addLine(g, {key: "relief", what: "Je vais pouvoir payer ce que je dois", w: 7, life: "fade"}); say("soulagé pour l'argent"); } } return; }
  if(!l || l.what !== what || l.w !== w) { addLine(g, {key: "purse", what: what, w: w, life: "hold", fixed: true}); say(what); }
}
function moneyPrompt(g, scene, p) {
  var u = g.purse, bills = u ? u.costs.map(function(x) { return x.what + " (" + coins(g, x.sum) + ")"; }).concat(u.debts.map(function(x) { return (x.mine ? "dette envers " : "dû par ") + x.who + " (" + coins(g, x.sum) + ")"; })) : [];
  return "Lis la scène, puis note ce qui a vraiment changé pour l'argent" + (g.job ? " ou le métier" : "") + fill(L(g), " de @") + " (« je » dans la scène).\n\nSCÈNE :\n" + scene + (bills.length ? "\n\nÀ RECONNAÎTRE, avec les mêmes mots : " + bills.join(" ; ") + "." : "") + (p && p.price ? "\nPRIX PRÉVU, si la scène n'en dit pas d'autre : " + coins(g, p.price) + "." : "")
    + "\n\nÉcris une ligne par changement montré par la scène, quatre au plus, la somme toujours en chiffres (si la scène montre un paiement sans dire combien, « une pièce » par exemple, estime-la au prix courant de cet endroit et de cette époque), sans rien d'autre :\n" + (u ? "dépensé | somme | pour quoi, et à qui | en main ou compte\nreçu | somme | de qui, et pourquoi | en main ou compte\nemprunté | somme | à qui\ncrédit | somme due en tout | ce qui est acheté sans payer maintenant, et à qui\nprêté | somme | à qui\nremboursé | somme | à qui le héros rend ce qu'il doit\nrécupéré | somme | qui rend au héros ce qu'il lui doit\ndéposé | somme\nretiré | somme\n" : "")
    + "place | la nouvelle place du héros dans un métier, ou aucune s'il vient de la perdre ou de la quitter | sa nouvelle paie en chiffres, si elle est dite\nUne somme promise, annoncée, demandée, refusée ou seulement montrée ne compte pas. S'il n'y a aucun changement, écris : rien";
}
var FLOWS = {credit: "credit", depense: "out", paye: "out", recu: "in", gagne: "in", emprunte: "borrow", prete: "lend", rembourse: "repay", recupere: "back", depose: "store", retire: "draw", place: "post"};
function parseMoney(raw, p) {
  return (raw || "").replace(/\*/g, "").split("\n").map(function(line) {
    var c = line.replace(/^[\s\-•\d.)]*(?=[A-Za-zÀ-ÿ])/, "").split("|").map(function(x) { return x.trim().replace(/\.$/, ""); }), k = FLOWS[(norm(c[0]).match(/^[a-z]+/) || [""])[0].replace(/e?s$/, function(e) { return e === "es" ? "e" : ""; }).replace(/ee$/, "e")];
    if(!k || c.length < 2) return null;
    if(k === "post") return /^(la nouvelle place|sa nouvelle)/.test(norm(c[1])) ? null : {kind: k, what: /^(aucune?|rien|perdue?|sans)\b/.test(norm(c[1])) ? "" : short(c[1], 80), sum: sumIn(c[2])};
    c = c.map(function(x) { return x.replace(/,? et (?:pourquoi|à qui)$/i, ""); }); var sum = sumIn(c[1]); if(sum === null && (k === "out" || k === "credit") && p && p.price) sum = p.price;
    return sum ? {kind: k, sum: sum, what: short(c[2] || "", 80), bank: /compte|banque|carte|virement|cheque/.test(norm(c[3]))} : null;
  }).filter(Boolean).filter(function(x, i, all) { return all.findIndex(function(y) { return y.kind === x.kind && y.sum === x.sum && y.what === x.what; }) === i; }).slice(0, 4);
}
// On ne dépense jamais plus que ce qu'on a.
function pay(g, sum, bank) { var u = g.purse, a = bank ? "saved" : "cash", b = bank ? "cash" : "saved", x = Math.min(u[a], sum), y = Math.min(u[b], sum - x); u[a] = Math.round((u[a] - x) * 100) / 100; u[b] = Math.round((u[b] - y) * 100) / 100; return Math.round((x + y) * 100) / 100; }
function noteMoney(g, sum, what, say) { g.purse.log = g.purse.log.concat({t: g.t, sum: sum, what: short(what, 80)}).slice(-10); say("argent : " + (sum > 0 ? "+" : "−") + coins(g, Math.abs(sum)) + ", " + what); }
function owe(g, who, sum, why, due, mine) { var x = g.purse.debts.find(function(y) { return y.mine === mine && norm(y.who) === norm(who); }); if(x) { x.sum += sum; if(!x.due) x.due = due; } else g.purse.debts.push({who: who, sum: sum, due: due, why: why, mine: mine}); }
function settle(g, c, paid) { paid += c.got || 0; delete c.got; c.next = nextTime(c.next, c.every); g.duties = g.duties.filter(function(d) { return d.cost !== c.what; }); if(c.sum - paid > 0.5) owe(g, c.who || c.what, c.sum - paid, c.what, g.t + 10 * DAY, true); else addLine(g, {key: "paid", what: "C'est payé : " + c.what, w: 3, life: "fade"}); }
var WAGE = /\b(paie|paye|salaire|solde|gages|traitement|cachet)/;
// « Je te fais un virement de 150 € demain matin » : l'argent arrive au jour dit.
function promised(g, p, told, came) {
  if(!g.purse || came || p.short || /^(raté|désastre|impossible)$/.test(p.result)) return null;
  told = digits(told); var unit = g.purse.unit.replace(/[^A-Za-zÀ-ÿ0-9]/g, "\\$&"), out = null;
  ((told || "").match(/(^|\n)\s*[—–-][^\n]+|«[^»]+»/g) || []).join("\n").split("\n").forEach(function(line) { line.split(/(?<=[.!?…»])\s+/).forEach(function(x, i, all) {
    if(!dateIn(g, norm(x)) && !/\bce soir\b/.test(norm(x))) x = all.slice(i, i + 3).join(" ");
    var n = norm(x), m = x.match(new RegExp("\\d[\\d \u00a0\u202f.,]*\\s*(?:" + unit + "|euros?)(?![A-Za-zÀ-ÿ])", "i")); if(out || !m || p.said && quoteFound(x.replace(/[«»—]/g, "").trim(), p.said)) return;
    if(!/\b(virement|vire|vers\w*|donne\w*|avance\w*|envoie|envoy\w*|prete\w*|rembours\w*|rends?|rendrai|paie|paierai|auras|depose\w*|aurez|accorde\w*|recuperer|toucher\w*)\b/.test(n) || /\b(tu me (dois|donnes|rends|dois|paies|verses|rembourses)|vous me|rends-moi|donne-moi|si tu|si vous|pas d'|jamais|peux pas|pourrai pas|tous les mois|chaque mois|par mois|deja|t'ai|vous ai)\b/.test(n.replace(/’/g, "'"))) return;
    var early = ((g.t % DAY) + DAY) % DAY < 5 * H, t = /\bdemain\b/.test(n) && early ? dateIn(g, "aujourd'hui") : /\bce soir\b/.test(n) ? dateIn(g, "ce soir") + 11 * H : dateIn(g, n); if(!t || t <= g.t) return;
    var by = p.asked && {name: p.asked.who} || present(g, (p.stake || "") + " " + (p.said || ""))[0] || p.line && {name: p.line} || present(g, told)[0]; out = {who: by ? by.name : "quelqu'un", sum: sumIn(m[0]), t: t, wage: /\b(avance|acompte)\b/.test(n + " " + norm(p.stake + " " + p.said)) && !!g.job && !!by && by.name === g.job.boss};
    if(/\b(passe|passez|viens|venez|recuperer|chercher)\b/.test(n)) out.hand = true; // il faut aller le chercher
  }); });
  return out && out.sum > 0 ? out : null;
}
// ───── L'argent de la famille : l'aide de tous les mois, le coup de main demandé, et qui a demandé quoi ─────
// g.purse.asks : [{t, who, sum, why, out: "" | "accordé" | "refusé" | "arrivé", got, n}]. Un revenu peut avoir who (qui le verse), last (dernière fois), base (date habituelle quand il vient plus tôt).
var NUMS = {un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70, nonante: 90}, ABOUT = {dizaine: 10, quinzaine: 15, vingtaine: 20, trentaine: 30, quarantaine: 40, cinquantaine: 50, centaine: 100};
// « quatre cents euros » devient « 400 euros » : le conteur écrit souvent les sommes en lettres.
function digits(text) {
  var w = "(?:" + Object.keys(NUMS).sort(function(a, b) { return b.length - a.length; }).join("|") + "|cents?|mille)";
  return (text || "").replace(new RegExp("(?<![A-Za-zÀ-ÿ])(?:une )?(" + Object.keys(ABOUT).join("|") + ") (?=d['’])", "gi"), function(_, x) { return ABOUT[x.toLowerCase()] + " "; }).replace(/(\d) d['’](?=euros?)/gi, "$1 ")
    .replace(new RegExp("(?<![A-Za-zÀ-ÿ-])" + w + "(?:(?:-| et |\\s)" + w + ")*(?=\\s+(?:euros?|balles|francs?|livres?|dollars?|crédits?|pièces?)(?![A-Za-zÀ-ÿ]))", "gi"), function(x) {
      var all = 0, cur = 0, last = 0; x.toLowerCase().split(/-| et |\s+/).forEach(function(y) { if(/^cents?$/.test(y)) cur = (cur || 1) * 100; else if(y === "mille") { all += (cur || 1) * 1000; cur = 0; } else if(/^vingts?$/.test(y) && last === 4) cur += 76; else cur += NUMS[y] || 0; last = NUMS[y] || 0; }); return String(all + cur); });
}
var CASHWORD = /\b(argent|euros?|sous|thunes?|fric|pognon|balles|virement|loyer|decouvert|rallonge|fins? de mois|finir le mois|financ\w*|depann\w*|avance|avancer|coup de pouce|a sec|fauchee?)\b|\d ?[€$£]/;
function parentsOf(g) { return folkOf(g).filter(function(x) { return /^(pere|mere)$/.test(kinOf(g, x)); }).map(function(x) { return x.name; }); }
// Qui verse ce revenu, parmi les gens que l'on connaît ?
function giversOf(g, x) { var t = (x.who || "") + " " + x.what.replace(/\b[sS](on|a|es) /g, "m$1 "), out = present(g, t).map(function(y) { return y.name; }); return /\b(parents?|famille|familiale?s?)\b/.test(norm(t)) && !out.length ? parentsOf(g) : out; }
function helpFrom(g, name) { return g.purse && g.purse.gains.find(function(x) { return x.every !== "travail" && !(g.job && !g.job.out && name === g.job.boss) && giversOf(g, x).indexOf(name) >= 0; }) || null; }
function asksOf(g) { return g.purse && g.purse.asks || []; }
function lastAsk(g, who, within) { return asksOf(g).filter(function(x) { return x.who === who && g.t - x.t < within; }).slice(-1)[0] || null; }
// Le héros demande-t-il de l'argent, à qui, et est-ce nouveau ? kind : extra (en plus), ahead (sur la prochaine aide), late (il parle de ce qui est déjà convenu).
function askOf(g, text) {
  if(!g.purse || !text) return null;
  var n = norm(digits(text)).replace(/’/g, "'"), line = onLine(g), near = around(g), found = present(g, text)[0] || line[0] || (near.length === 1 ? near[0] : null), who = found ? found.name : /\bmes parents\b/.test(n) ? parentsOf(g)[0] : ""; if(!who || g.job && !g.job.out && who === g.job.boss) return null;
  var m = n.match(/(\d[\d .,]*) ?(?:€|\$|£|euros?|balles|francs?|livres?|dollars?|credits?|pieces?)/), sum = m ? sumIn(m[1]) : null, was = lastAsk(g, who, 21 * DAY), open = was && !was.out && g.t - was.t < 3 * H;
  var asks = n.split(/(?<=[.!?\n])\s+/).some(function(x, i, all) { var y = (i ? all[i - 1] + " " : "") + x; return CASHWORD.test(y) && !/\b(?:il|elle|on) (?:me|m')\s?(?:demande|reclame)|\bje (?:te|lui|vous|leur) (?:rends|rembourse|donne|prete)\b/.test(y) && (/\b(?:je |j'|pour |et |vais )(?:lui |leur |vous |te )?(?:re)?(?:demande\w*|reclame\w*|emprunte\w*|supplie\w*|sollicite\w*)\b/.test(x) || /\b(?:tu|vous) (?:peux|pourrais|pouvez|pourriez|veux bien|voudrais)\b[^.!]{0,30}\b(?:m'|me |aider|preter|avancer|envoyer|donner|depanner|faire un virement)|\b(?:peux-tu|pourrais-tu|pouvez-vous|tu (?:m'aides|m'avances|me pretes|m'envoies|me donnes|me depannes))\b|\b(?:prete|avance|envoie|donne|depanne|aide)-moi\b|\b(?:j'ai|j'aurais) besoin\b|\bil me (?:faut|faudrait|manque)\b/.test(x)); });
  if(!asks && !(open && sum)) return null;
  var help = helpFrom(g, who), due = (g.purse.due || []).find(function(x) { return x.who === who; }), known = due || was && was.out === "accordé" && was;
  var more = /\b(encore|en plus|de plus|supplement\w*|autres?|rallonge)\b/.test(n), late = !more && (!!help && (!sum || Math.abs(sum - help.sum) < 1) && /\b(du mois|de ce mois|mensuel\w*|habituel\w*|comme d'habitude|en retard|pas (?:encore )?(?:recue?|arrivee?))\b/.test(n) || !!known && (!sum || sum <= (known.got || known.sum || 0)) || /\btu m'envoies (?:bien|toujours)\b/.test(n) && !!known);
  return {who: who, sum: sum, kind: late ? "late" : help && /\b(avance\w*)\b/.test(n) && /\b(prochaine?|sur (?:l'aide|le virement|mon aide|le mois)|mois prochain)\b/.test(n) ? "ahead" : "extra", again: !late && !open && !!was, remote: line.some(function(x) { return x.name === who; }) || /\b(appel\w*|telephon\w*|ecri[st]\w*|message|sms|mail)\b/.test(n), loan: /\b(prete[rsz]?|pretes|preter\w*|emprunt\w*|je (?:te|vous|lui) (?:rembourse\w*|rendrai\w*|rends))\b/.test(n), open: !!open};
}
// Obtenir une rallonge ne va jamais de soi, et la deuxième fois encore moins.
function decideAsk(g, p, text) {
  p.asked = p.sleep || p.later || p.absent || p.opens ? null : askOf(g, text); var a = p.asked; if(!a) return; p.price = 0; if(p.hard === "impossible") return;
  if(a.kind === "late" || a.open) p.hard = "facile"; else if(g.purse.sure) { p.hard = "facile"; p.sure = true; delete g.purse.sure; } else if(a.again) p.hard = "dur"; else if(p.hard === "facile") p.hard = "limite";
  a.t = midnight(g.t) + DAY + 9 * H;
}
function askGives(p) { var a = p.asked; return !a.sum ? null : p.result === "réussi de justesse" ? Math.max(1, Math.round(a.sum / 10) * 5) : a.sum; }
function helpNote(g, x) { return x.what + ", " + coins(g, x.sum) + " " + everyText(x.every) + ", convenu une fois pour toutes, sans que personne ait à le demander" + (x.last ? " ; reçu pour la dernière fois " + dayOf(x.last) : "") + " ; prochaine fois : " + dayOf(x.next); }
function askNote(g, x) { return dayOf(x.t) + ", c'est le héros qui a demandé " + (x.sum ? coins(g, x.sum) : "de l'argent") + " à " + x.who + (x.n > 1 ? " (" + x.n + " fois)" : "") + " : " + (x.out === "accordé" ? "accordé" + (x.got ? ", " + coins(g, x.got) : "") + ", pas encore arrivé" : x.out === "arrivé" ? "accordé, " + (x.got ? coins(g, x.got) + " " : "") + "déjà reçu" : x.out || "pas de réponse nette"); }
function familyNote(g) {
  var help = g.purse.gains.filter(function(x) { return x.next && giversOf(g, x).length && !WAGE.test(norm(x.what)); }), asks = asksOf(g).filter(function(x) { return g.t - x.t < 30 * DAY; }).slice(-4);
  return (help.length ? " Aide régulière : " + help.map(function(x) { return helpNote(g, x); }).join(" ; ") + "." : "") + (asks.length ? " Demandes d'argent déjà faites, en plus de toute aide régulière : " + asks.map(function(x) { return askNote(g, x); }).join(" ; ") + ". On n'y revient pas sans raison nouvelle." : "");
}
function askFacts(g, p, text) {
  if(!g.purse || p.sleep || p.wait || p.opens) return []; var a = p.asked, out = [];
  if(!a) {
    var last = g.story.filter(function(x) { return !x.me; }).slice(-1)[0], who = present(g, text).concat(onLine(g)).map(function(x) { return x.name; }).find(function(n) { return helpFrom(g, n); });
    return who && !CASHWORD.test(norm(digits(text))) && !(last && CASHWORD.test(norm(digits(last.text)).slice(-500))) ? ["@ ne demande pas d'argent dans cette scène, et " + who + " n'en propose pas."] : [];
  }
  var help = helpFrom(g, a.who), due = (g.purse.due || []).find(function(x) { return x.who === a.who; }), was = lastAsk(g, a.who, 21 * DAY), aid = help ? "l'aide régulière (" + coins(g, help.sum) + " " + everyText(help.every) + ", prochaine fois " + dayOf(help.next) + ")" : "";
  if(a.kind === "late") return ["@ parle d'argent déjà convenu avec " + a.who + ", ce n'est pas une nouvelle demande : " + (due ? coins(g, due.sum) + ", " + when(due.t) : aid || "ce qui a été accordé") + ". " + a.who + " confirme cela, avec cette somme et ce jour, et n'accorde rien de plus."];
  out.push("C'est @ qui demande de l'argent à " + a.who + ", et non l'inverse" + (a.sum ? " : " + coins(g, a.sum) : "") + ". " + a.who + " ne l'avait pas proposé.");
  if(a.again && was) out.push("@ a déjà demandé de l'argent à " + a.who + " " + dayOf(was.t) + (was.out ? " (" + was.out + ")" : "") + " : " + a.who + " s'en souvient et le dit une seule fois.");
  if(/^(facile|réussi)/.test(p.result)) {
    var give = askGives(p); out.push(a.who + " accepte" + (give ? " de donner " + coins(g, give) + (give < a.sum ? ", pas plus" : "") : ", et dit une somme précise, en chiffres") + (a.loan ? ", à rendre" : "") + ". L'argent arrive " + (a.remote ? "demain, par virement : " + a.who + " le dit, rien n'est reçu maintenant" : "tout de suite, en main, ou demain par virement : " + a.who + " dit lequel") + "." + (aid ? a.kind === "ahead" ? " C'est pris sur " + aid + ", qui sera diminuée d'autant." : " Cela s'ajoute à " + aid + ", qui ne change pas : ne confonds pas les deux." : ""));
  } else out.push(a.who + " refuse, avec sa raison, et ne promet ni somme ni date." + (aid ? " " + aid.charAt(0).toUpperCase() + aid.slice(1) + " n'est pas remise en cause." : ""));
  return out;
}
// « Demander à papa de m'aider pour le loyer » : une tâche déjà faite, dès qu'on a demandé.
function askTask(g, what) { var n = norm(what); if(!/\b(demander|redemander|reclamer|solliciter|emprunter|appeler|rappeler|parler|negocier|convaincre)\b/.test(n) || !/\baide\w*\b/.test(n) && !CASHWORD.test(n) || /\brembours/.test(n)) return []; var who = present(g, what).map(function(x) { return x.name; }); return who.length ? who : /\b(parents|famille)\b/.test(n) ? parentsOf(g) : []; }
function askedAlready(g, what) { return askTask(g, what).some(function(n) { return !!lastAsk(g, n, 10 * DAY) || g.purse && (g.purse.due || []).some(function(x) { return x.who === n; }); }); }
// L'aide du mois versée plus tôt ou plus tard reste l'aide du mois.
function moveHelp(x, t) { if(!x.base) x.base = x.next; x.next = t; }
function sameHelp(g, x, sum, t) { return !!x && Math.abs(x.sum - sum) < 1 && Math.abs((x.base || x.next) - t) <= 10 * DAY; }
function settleAsk(g, p, word, came, told, say) {
  var a = p.asked, u = g.purse, good = /^(facile|réussi)/.test(p.result), extra = /\b(en plus|de plus|supplement\w*|exceptionnel\w*|a cote)\b/.test(norm((p.said || "") + " " + (told || ""))), who = a ? a.who : word && word.who, help = who && helpFrom(g, who), due = who && u.due.find(function(x) { return x.who === who; });
  if(a && a.kind === "late") { if(word && due && Math.abs(due.sum - word.sum) < 1) due.t = word.t; else if(word && sameHelp(g, help, word.sum, word.t)) moveHelp(help, word.t); return null; }
  if(!a) {
    if(!word) return null; if(!extra && sameHelp(g, help, word.sum, word.t)) { if(help.next !== word.t) { moveHelp(help, word.t); say("aide régulière : " + coins(g, help.sum) + ", " + dayOf(word.t)); } return null; }
    if(due && !word.wage) { if(due.sum !== word.sum || due.t !== word.t) { due.sum = word.sum; due.t = word.t; say("argent promis, corrigé : " + coins(g, word.sum) + ", " + who + ", " + when(word.t)); } return null; }
    return u.log.some(function(x) { return x.what === "promis par " + who && Math.abs(x.sum - word.sum) < 1 && g.t - x.t < 5 * DAY; }) ? null : word;
  }
  u.asks = asksOf(g); var row = u.asks.slice(-1)[0]; if(!row || row.who !== a.who || g.t - row.t > 3 * H || /^(accordé|arrivé)$/.test(row.out)) { row = {t: g.t, who: a.who, sum: a.sum, why: "", out: "", n: 0}; u.asks = u.asks.concat(row).slice(-8); } row.n++; if(a.again) feelMove(g, a.who, {trust: -0.25}); if(a.sum) row.sum = a.sum;
  g.duties = g.duties.filter(function(d) { if(d.body || d.promise || d.id === p.duty || askTask(g, d.what).indexOf(a.who) < 0) return true; say("fait : " + d.what); g.done = (g.done || []).concat(d.what).slice(-10); return false; });
  if(!good) { if(row.out !== "accordé") row.out = "refusé"; say("demande d'argent : " + a.who + " refuse"); return null; }
  if(came) { row.out = "arrivé"; row.got = came.sum; say("demande d'argent : " + a.who + " donne " + coins(g, came.sum)); return null; }
  // Accordé, mais dit sans somme ou sans jour : l'app connaît l'un et l'autre.
  var give = askGives(p); if(!word && give && !/\b(non|hors de question|pas question|je (?:ne )?(?:peux|pourrai) pas|pas possible|debrouille-toi)\b/.test(norm(told || ""))) word = {who: a.who, sum: give, t: a.t};
  if(!word) return null; word.who = a.who; row.out = "accordé"; row.got = word.sum; say("demande d'argent : " + a.who + " accepte");
  if(a.kind === "ahead" && help) { if(word.sum >= help.sum - 1) { moveHelp(help, word.t); say("aide régulière avancée : " + dayOf(word.t)); return null; } word.ahead = help.what; }
  if(a.loan) word.loan = true;
  // Un nouvel accord du même ne remplace l'ancien que dans la même conversation.
  if(due && row.n > 1) { due.sum = word.sum; due.t = word.t; return null; }
  return word;
}
// Ce que paie un client pendant le service va au commerce, sauf un pourboire, ou si l'affaire est à soi.
function tillMoney(g, r, quote) {
  if(!g.job || g.job.out || !g.map || g.map.road || g.purse.gains.some(function(x) { return x.every === "travail"; }) || /\b(independant\w*|proprietaire|patronn?e?|a son compte|artisane?|gerante?)\b/.test(norm(g.job.what + " " + L(g).who))) return false;
  var n = norm(r.what + " " + quote), here = g.map.here, work = g.map.rounds.some(function(x) { return x.work && x.where === here; }) || placeWords(here).some(function(w) { return w.length > 4 && norm(g.job.what).indexOf(w.slice(0, 6)) >= 0; });
  return work && /\b(cliente?s?|vends|vendu\w*|vente|encaisse\w*|caisse)\b/.test(n) && !/\b(pourboires?|paie|salaire|prime|avance|pour (toi|vous|moi))\b/.test(n);
}
function applyMoney(g, p, got, rows, kept, lost, say, told) {
  var u = g.purse, yes = function(k) { return got[k] && got[k].ok && got[k].ok !== "non"; }, done = []; if(!u) return;
  var like = function(list, text, sum) { return list.find(function(x) { return x.who && named(x.who, text); }) || list.find(function(x) { return (norm((x.what || "") + " " + (x.why || "")).match(/[a-z]{5,}/g) || []).some(function(w) { return norm(text).indexOf(w) >= 0; }); }) || null; };
  var give = function(debt, sum, bank) {
    var paid = pay(g, Math.min(sum, debt.sum), bank); if(!paid) return; debt.sum = Math.round((debt.sum - paid) * 100) / 100; noteMoney(g, -paid, "rendu à " + debt.who, say);
    var friend = folkOf(g).some(function(x) { return x.name === debt.who; });
    if(debt.sum < 0.5) { u.debts = u.debts.filter(function(x) { return x !== debt; }); addLine(g, {key: "owe:" + debt.who, what: "Je ne dois plus rien à " + debt.who, w: 7, life: "fade"}); if(friend) { tie(g, debt.who, 1, "remboursé", true); feelMove(g, debt.who, {trust: 0.5}); } }
    else addLine(g, {key: "owe:" + debt.who, what: "J'ai rendu une partie à " + debt.who, w: 3, life: "fade"});
  };
  (yes("paid") ? rows || [] : []).forEach(function(r) {
    if(r.kind === "post") return; var mine = u.debts.filter(function(x) { return x.mine; }), owed = u.debts.filter(function(x) { return !x.mine; }), who = (present(g, r.what)[0] || {name: r.what || "quelqu'un"}).name, debt;
    if(r.kind === "repay" || r.kind === "out" && (debt = mine.find(function(x) { return named(x.who, r.what) && /\b(dette|rend|rembours|dois|devai)/.test(norm(r.what)); }))) { debt = debt || like(mine, r.what) || (mine.length === 1 ? mine[0] : null); if(debt) return paysFor(g, p, debt.why, debt.who) || kept.some(function(d) { return named(debt.who, d.what); }) ? give(debt, r.sum, r.bank) : undefined; r.kind = "out"; }
    if(r.kind === "out") {
      var auto = like(u.costs, r.what); if(auto && !kept.some(function(d) { return d.cost; }) && !paysFor(g, p, auto.what, auto.who)) return; // le conteur a payé une facture tout seul
      var had = u.cash + u.saved, cost = like(u.costs, r.what), paid = pay(g, r.sum, r.bank); if(!paid) return; noteMoney(g, -paid, r.what || "une dépense", say);
      if(cost && r.sum < (cost.sum - (cost.got || 0)) * 0.9) { cost.got = (cost.got || 0) + paid; addLine(g, {key: "part", what: "J'ai payé une partie de ceci : " + cost.what, w: 3, life: "fade"}); }
      else if(cost && done.indexOf(cost) < 0) { done.push(cost); settle(g, cost, Math.max(paid, r.sum - paid < 0.5 ? cost.sum : paid)); } else if(paid >= had * 0.3 && paid > 0) addLine(g, {key: "spent", what: "J'ai beaucoup dépensé : " + (r.what || "trop"), w: -3, life: "fade"});
    } else if(r.kind === "in" || r.kind === "back") {
      // Ranger dans sa poche le billet reçu au tour d'avant n'est pas en recevoir un autre.
      if(/\b(range|glisse|mets|garde|compte|fourre|empoche)\b/.test(norm(got.paid.quote)) && u.log.some(function(x) { return x.sum > 0 && g.t - x.t <= 90 * M && x.t < g.t && Math.abs(x.sum - r.sum) <= x.sum * 0.15; })) return;
      if(tillMoney(g, r, got.paid.quote)) return void say("en caisse, pas à moi : " + coins(g, r.sum));
      if(/\b(cheque|virement)\b/.test(norm(got.paid.quote))) r.bank = true;
      var due = (u.due || []).find(function(x) { return Math.abs(x.sum - r.sum) < 1; }); if(due) { u.due = u.due.filter(function(x) { return x !== due; }); r.what = r.what || due.who; }
      else if(u.log.some(function(x) { return /^promis par /.test(x.what) && Math.abs(x.sum - r.sum) < 1 && g.t - x.t < 36 * H; })) return; // déjà arrivé
      var help = r.kind === "in" && (present(g, r.what).map(function(x) { return helpFrom(g, x.name); }).find(Boolean) || u.gains.find(function(x) { return /\b(parents|famille)\b/.test(norm(r.what)) && giversOf(g, x).length; }));
      if(help && !due && Math.abs(help.sum - r.sum) < 1) { if(u.log.some(function(x) { return x.what.indexOf(help.what) === 0 && g.t - x.t < 3 * DAY; })) return; if(!p.asked && help.next > g.t && help.next - g.t <= 10 * DAY) { help.next = nextTime(help.base || help.next, help.every); help.last = g.t; delete help.base; r.what = help.what; } } // l'aide du mois, montrée par le récit : une seule fois
      debt = (r.kind === "back" || owed.some(function(x) { return named(x.who, r.what); })) && like(owed, r.what); u[r.bank ? "saved" : "cash"] += r.sum; noteMoney(g, r.sum, r.what || "reçu", say); var wages = (due && due.wage || /\b(avance|acompte)\b/.test(norm(r.what + (g.job && g.job.boss && named(g.job.boss, r.what) ? " " + p.said + " " + p.stake : "")))) && u.gains.find(function(x) { return x.every !== "travail" && WAGE.test(norm(x.what)); }); if(wages) { wages.less = (wages.less || 0) + r.sum; say("à retenir sur la prochaine paie : " + coins(g, r.sum)); } addLine(g, {key: "got", what: "De l'argent est rentré : " + (r.what || coins(g, r.sum)), w: 3, life: "fade"});
      if(debt) { debt.sum -= r.sum; if(debt.sum < 0.5) u.debts = u.debts.filter(function(x) { return x !== debt; }); }
    } else if(r.kind === "credit") { owe(g, who, r.sum, r.what || "un achat à crédit", g.t + 30 * DAY, true); addLine(g, {key: "owe:" + who, what: "J'ai acheté à crédit : " + (r.what || coins(g, r.sum)), w: -3, life: "fade"}); say("à crédit : " + coins(g, r.sum) + ", " + r.what); }
    else if(r.kind === "borrow") { u.cash += r.sum; owe(g, who, r.sum, "un prêt", g.t + 14 * DAY, true); noteMoney(g, r.sum, "emprunté à " + who, say); addLine(g, {key: "owe:" + who, what: "Je dois de l'argent à " + who, w: -3, life: "fade"}); }
    else if(r.kind === "lend") { var lent = pay(g, r.sum, r.bank); if(lent) { owe(g, who, lent, "un prêt", g.t + 14 * DAY, false); noteMoney(g, -lent, "prêté à " + who, say); } }
    else { var from = r.kind === "store" ? "cash" : "saved", to = r.kind === "store" ? "saved" : "cash", moved = Math.min(u[from], r.sum); u[from] -= moved; u[to] += moved; if(moved) say((r.kind === "store" ? "mis de côté : " : "retiré : ") + coins(g, moved)); }
  });
  // Une facture payée sans que la scène dise le prix : l'app le connaît.
  kept.forEach(function(d) { var c = d.cost && u.costs.find(function(x) { return x.what === d.cost; }); if(!c || done.indexOf(c) >= 0) return; done.push(c); var paid = pay(g, c.sum - (c.got || 0), !!c.who && u.saved >= c.sum); if(paid) noteMoney(g, -paid, c.what, say); settle(g, c, paid); });
  lost.forEach(function(d) { var c = d.cost && u.costs.find(function(x) { return x.what === d.cost; }); if(!c || done.indexOf(c) >= 0) return; done.push(c); c.next = nextTime(c.next, c.every); owe(g, c.who || c.what, c.sum - (c.got || 0), c.what, g.t + 10 * DAY, true); delete c.got; say("impayé, devenu une dette : " + c.what); });
  var came = yes("paid") && (rows || []).find(function(r) { return /^(in|back|borrow)$/.test(r.kind); }), word = promised(g, p, told, came);
  u.due = u.due || []; word = settleAsk(g, p, word, came, told, say); if(word && u.due.length < 5 && !u.due.some(function(x) { return x.who === word.who && x.sum === word.sum; })) { u.due.push(word); say("argent promis : " + coins(g, word.sum) + ", " + word.who + ", " + when(word.t)); }
  u.due = u.due.filter(function(x) { if(x.t > g.t) return true; if(x.hand) return x.t + 7 * DAY > g.t; u.saved += x.sum; noteMoney(g, x.sum, "promis par " + x.who, say); asksOf(g).forEach(function(y) { if(y.who === x.who && y.out === "accordé") y.out = "arrivé"; }); if(x.loan) owe(g, x.who, x.sum, "un prêt", g.t + 30 * DAY, true); addLine(g, {key: "pay", what: "L'argent promis est arrivé : " + x.who, w: 7, life: "fade"}); var w = x.ahead && u.gains.find(function(y) { return y.what === x.ahead; }) || x.wage && u.gains.find(function(y) { return y.every !== "travail" && WAGE.test(norm(y.what)); }); if(w) w.less = (w.less || 0) + x.sum; return false; });
  // Ce qui rentre et sort tout seul, au jour dit.
  u.gains.forEach(function(x) {
    var wage = g.job && WAGE.test(norm(x.what));
    if(x.every === "travail") { kept.filter(function(d) { return d.work && d.long && Math.floor(d.at / DAY) !== x.day; }).slice(0, 1).forEach(function(d) { x.day = Math.floor(d.at / DAY); u[x.hand ? "cash" : "saved"] += x.sum; noteMoney(g, x.sum, x.what, say); }); return; }
    for(var k = 0; x.next <= g.t && k < 40; k++) {
      x.last = x.next; x.next = nextTime(x.base || x.next, x.every); delete x.base; if(wage && g.job.out && !g.job.last) { x.over = true; continue; }
      var cut = wage && g.job.missed ? Math.min(1, g.job.missed / (x.every === "mois" ? 21 : 5)) : 0, less = k ? 0 : Math.min(x.less || 0, Math.round(x.sum * (1 - cut))), sum = Math.round(x.sum * (1 - cut)) - less; if(less) x.less = x.less - less || undefined; u[x.hand ? "cash" : "saved"] += sum; noteMoney(g, sum, x.what + (cut ? ", moins les absences" : "") + (less ? ", moins l'avance" : ""), say);
      addLine(g, {key: "pay", what: cut ? "Ma paie est tombée, amputée de mes absences" : "L'argent est rentré : " + x.what, w: cut ? -3 : 7, life: "fade"}); if(wage) { g.job.missed = 0; if(g.job.out) { delete g.job.last; x.over = true; } }
    }
  });
  u.gains = u.gains.filter(function(x) { return !x.over; });
  u.costs.forEach(function(c) { for(var k = 0; c.auto && c.next <= g.t && k < 40; k++) { var paid = Math.min(u.saved, c.sum); if(paid < c.sum) { owe(g, c.who || c.what, c.sum, c.what, g.t + 7 * DAY, true); c.next = nextTime(c.next, c.every); addLine(g, {key: "unpaid", what: "Le paiement a été refusé : " + c.what, w: -7, life: "fade"}); say("refusé, pas assez de côté : " + c.what); } else { u.saved -= c.sum; noteMoney(g, -c.sum, c.what, say); c.next = nextTime(c.next, c.every); } } });
  u.debts.forEach(function(x) {
    if(!x.due || x.due + 12 * H > g.t) return;
    if(!x.mine) { x.due = null; addLine(g, {key: "owe:" + x.who, what: x.who + " ne m'a pas rendu mon argent", w: -3, life: "fade"}); return; }
    x.due += 7 * DAY; addLine(g, {key: "owe:" + x.who, what: "Je n'ai pas rendu à temps ce que je dois à " + x.who, w: -7, life: "fade"}); say("dette en retard : " + x.who); if(folkOf(g).some(function(y) { return y.name === x.who; })) tie(g, x.who, -1, "une dette pas rendue à temps", true);
  });
  billDuties(g); feelPurse(g, say);
}
function moveJob(g, by, why, say) {
  var j = g.job, was = jobWord(j); j.w = Math.max(-6, Math.min(5, j.w + by)); j.log = j.log.concat({t: g.t, w: by, what: short(why, 90)}).slice(-6); say("au travail : " + (by > 0 ? "+" : "") + by + ", " + why);
  if(jobWord(j) !== was) addLine(g, {key: "job", what: "Au travail, " + jobWord(j), w: by > 0 ? 3 : -3, life: "fade"});
}
function loseJob(g, chosen, say) {
  var j = g.job; j.out = true; j.last = !chosen || undefined;
  g.duties = g.duties.filter(function(d) { return !d.work && !(d.job && d.job !== "hire"); }); if(g.map) g.map.rounds = g.map.rounds.filter(function(r) { return !r.work; });
  if(g.purse) g.purse.gains = g.purse.gains.filter(function(x) { return x.every !== "travail" || !/\b(paie|paye|salaire|gages|cachet|journee)/.test(norm(x.what)); });
  j.exam = null; var study = tradeOf(j) === "study"; addLine(g, {key: "lostjob", what: study ? chosen ? "J'ai arrêté mes études" : "On m'a renvoyé~e de mes études" : chosen ? "J'ai quitté mon travail" : "J'ai perdu ma place", w: chosen ? -3 : -12, life: "fade"}); addLine(g, {key: "jobless", what: study ? "Je n'étudie plus, et je n'ai pas de travail" : "Je n'ai plus de travail", w: -3, life: "hold", fixed: true});
  g.ids = (g.ids || 0) + 1; g.duties.push({id: "j" + g.ids, what: "chercher de quoi gagner ma vie", at: null, due: g.t + 5 * DAY, q: "@ a-t-~il cherché du travail ou de quoi gagner sa vie ?", miss: ["Je n'ai rien cherché", -3]});
  say(chosen ? "A QUITTÉ SA PLACE" : "A PERDU SA PLACE");
}
// Une meilleure place, ou une première : la paie suit.
function takeJob(g, what, sum, say) {
  var fresh = !g.job || g.job.out, j = g.job = Object.assign({boss: "", next: "", log: []}, fresh ? {} : g.job, {what: what, w: 1, run: 0, missed: 0, warned: 0, out: false, changed: true}); if(!fresh) j.next = ""; delete j.last;
  var wage = g.purse && g.purse.gains.find(function(x) { return /\b(paie|paye|salaire|solde|gages|cachet)/.test(norm(x.what)); });
  if(wage) wage.sum = sum || (fresh ? wage.sum : Math.round(wage.sum * 1.12)); else if(g.purse && sum) g.purse.gains.push({what: "ma paie", sum: sum, every: "mois", next: g.t - g.t % DAY + 30 * DAY + 9 * H, hand: false});
  ["jobless", "lostjob", "job"].forEach(function(k) { dropLine(g, k); }); addLine(g, {key: "newjob", what: (fresh ? "J'ai trouvé une place : " : "J'ai obtenu une meilleure place : ") + what, w: 12, life: "fade"}); say("NOUVELLE PLACE : " + what); markWork(g);
}
function applyJob(g, p, got, rows, kept, lost, part, bossWas, say) {
  var j = g.job || {out: true}, ok = got.post && got.post.ok === "oui", post = ok && !p.hire && (rows || []).find(function(r) { return r.kind === "post"; }), bad = /^(raté|désastre|impossible)$/.test(p.result), duty = kept.concat(g.duties).find(function(d) { return d.id === p.duty; });
  if(post && !bad) { if(post.what) { if(norm(post.what) !== norm(j.what) || j.out) { var up = !j.out && (alike(post.what, j.what) || !!j.next && alike(post.what, j.next) || /\bpromo/.test(norm(p.said + " " + p.stake + " " + got.post.quote))); if(!up && !j.out && g.map) g.map.rounds = g.map.rounds.filter(function(r) { return !r.work || r.trade === "study"; }); takeJob(g, post.what, post.sum, say); if(!up) { g.job.blank = true; g.job.asked = post.sum; g.job.boss = ""; var on = daysIn(g, norm(got.post.quote || ""))[0]; if(on > g.t) g.job.begins = on; } } } else if(!j.out) loseJob(g, true, say); return; }
  if(!g.job || j.out) return;
  var bump = function(by, why) { moveJob(g, by, why, say); }, full = kept.filter(function(d) { return d.work && d.long >= 60; });
  if(p.tardy && p.tardy.min > 10) { var d0 = kept.concat(g.duties, part).find(function(d) { return d.id === p.tardy.id; }); if(d0 && d0.work) bump(-1, "en retard de " + p.tardy.min + " min"); }
  lost.filter(function(d) { return d.work; }).slice(0, 1).forEach(function(d) { j.run = 0; var day = Math.floor((d.at || g.t) / DAY); if(j.gone === day) return; j.gone = day; j.missed++; bump(-2, "absent : " + d.what); }); // une journée manquée ne se paie qu'une fois
  part.filter(function(d) { return d.work; }).slice(0, 1).forEach(function(d) { j.run = 0; bump(-1, d.left ? "parti avant la fin" : "pas resté assez longtemps"); });
  full.forEach(function(d) { if(d.gone > 45) { j.run = 0; bump(-1, "absent " + Math.round(d.gone / 60 * 10) / 10 + " h en plein travail"); return; } if(j.good === Math.floor(d.at / DAY)) return; j.good = Math.floor(d.at / DAY); j.run++; if(j.w < 0 || j.run % 3 === 0 && j.w < 4) bump(1, "du travail bien fait, jour après jour"); });
  if(duty && duty.work && p.roll && !(j.shone && g.t - j.shone < 12 * H)) { if(/^réussi$/.test(p.result) && j.w < 5) { j.shone = g.t; bump(1, "réussi : " + p.stake); } else if(p.result === "désastre") { j.shone = g.t; bump(-1, "raté : " + p.stake); } }
  if(j.boss && g.ties[j.boss] && g.ties[j.boss].w < bossWas) bump(-1, j.boss + " m'en veut");
  // Les entretiens
  var talk = kept.find(function(d) { return d.job && d.job !== "hire"; });
  if(talk && talk.job === "rise") { if(bad) { j.w = 2; bump(-1, "l'entretien s'est mal passé"); } else takeJob(g, j.next, 0, say); }
  else if(talk) bump(bad ? -1 : 1, bad ? "mal expliqué" : "je me suis expliqué");
  var ask = function(kind, what, miss) { g.ids = (g.ids || 0) + 1; g.duties.push({id: "j" + g.ids, job: kind, what: what, at: null, due: g.t + 3 * DAY, q: "@ a-t-~il fait ceci : " + what + " ?", miss: miss}); }, boss = j.boss || "la personne qui décide";
  if(j.w <= -5 && j.warned && g.t - j.warned >= 12 * H) return loseJob(g, false, say);
  if(j.w <= -3 && (!j.warned || g.t - j.warned > 15 * DAY)) { j.warned = g.t; addLine(g, {key: "warned", what: "Ma place est menacée", w: -7, life: "fade"}); say("place menacée"); ask("talk", "m'expliquer avec " + boss + " sur mon travail", ["Je ne me suis pas expliqué~e avec " + boss, -3]); }
  if(j.w >= 4 && j.next && !(j.offered && g.t - j.offered < 6 * DAY)) { j.offered = g.t; addLine(g, {key: "offer", what: "On me voit plus haut : " + j.next, w: 7, life: "fade"}); say("meilleure place en vue"); ask("rise", "demander à " + boss + " cette place : " + j.next, ["J'ai laissé passer cette place : " + j.next, -7]); }
}
