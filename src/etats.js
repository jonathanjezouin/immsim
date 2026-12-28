"use strict";
FILES.etats = "3.20.2";
// ───── L'état des lieux : propreté, ambiance, tenue attendue, choses qui s'usent, et qui s'en occupe ─────
// L'état appartient au lieu ; ce qu'il fait ressentir dépend du héros, partout où il va.
// g.sites = {care: 0 à 2, by: {endroit: {clean: 0 impeccable à 4 crasseux, base, keep, who, every, price, last, mood, feel, code}}, gear: [{id, what, where, state 0 neuf à 3 en panne, pain, w, fix, swap, payer, coming}]}
var SITEKEYS = /^(exigence|etat|code|equipement)$/, DIRT = ["impeccable", "propre", "négligé", "sale", "crasseux"], CARES = ["indifférent", "ordinaire", "exigeant"], GEAR = ["neuf", "marche", "fatigué", "en panne"], MAXGEAR = 12;
// Ce que le héros sent selon son exigence, de l'impeccable au crasseux.
var DIRTFEEL = [[0, 0, 0, 0, -3], [0, 0, 0, -3, -7], [7, 3, -3, -7, -12]];
function siteAsk(life, places) {
  var names = places.map(function(p) { return p.name; }), home = (places.find(function(p) { return p.home; }) || places[0]).name, unit = "un prix ordinaire en chiffres, dans la monnaie de ce monde, ou 0";
  return "Tu prépares un récit de vie. Dis dans quel état sont les endroits où va le héros, selon l'époque, le monde, ses moyens et les gens qui y vivent. Les endroits diffèrent : tous ne sont ni propres ni sales.\n\n" + (life.source || "").split("\n").filter(function(l) { return /^(NOM|HÉROS|MÉTIER|ÉPOQUE|LIEU|HISTOIRE|PHRASE|RÈGLE|TRAITS?|ARGENT|SUIVI|PERSONNE)/.test(l); }).join("\n")
    + "\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\nEXIGENCE : ce que la propreté d'un lieu compte pour le héros, un seul mot, indifférent, ordinaire ou exigeant ; presque toujours ordinaire, sauf si sa phrase ou ses traits disent autre chose\n"
    + names.map(function(n) { return "ÉTAT : " + n + " | impeccable, propre, négligé, sale ou crasseux | qui l'entretient : moi, moi et un prénom, un prénom ou un métier avec son rythme et son prix comme « Untel, tous les 7 jours, 40 », le personnel, ou personne | son ambiance, en 2 à 6 mots | pesante, neutre ou apaisante"; }).join("\n")
    + "\nCODE : seulement pour un endroit de cette liste qui attend vraiment une certaine tenue, sinon aucune ligne : son nom | attendue, ou exigée si on peut refuser l'entrée | les allures qu'il attend, parmi : " + ALLURES.join(", ") + ", ou rien | les allures mal vues, parmi les mêmes, ou rien | les parties du corps à couvrir, comme épaules, genoux, ou rien | la règle, en moins de dix mots\n"
    + [0, 1, 2, 3].map(function(i) { return "ÉQUIPEMENT : " + (i < 3 ? "une chose utile chaque jour à cet endroit : " + home + ", qui peut casser ou s'user dans ce monde (de quoi se chauffer, se laver, cuisiner, dormir, fermer), différente des autres" : "une chose dont il a la charge ailleurs, avec le nom de cet endroit, sinon rien") + " | " + (i < 3 ? home : "le nom de l'endroit") + " | neuf, marche, fatigué ou en panne | ce que son corps ou sa journée subit quand elle ne marche plus, à la première personne, en moins de dix mots | un peu, nettement ou beaucoup | réparer : " + unit + " | remplacer : " + unit + " | qui paie : moi, ou qui d'autre"; }).join("\n");
}
function keepSite(raw) { return dropOwn(raw || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").map(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/); return m && SITEKEYS.test(norm(m[1])) ? m[1].toUpperCase() + " : " + m[2].trim() : ""; }).filter(Boolean).join("\n"); }
async function makeSites(life, places) {
  for(var i = 0; i < 2; i++) { var raw = keepSite(await ask(siteAsk(life, places))); if(readSites(raw).states.length) return raw; }
  throw new Error("aucun état des lieux lisible");
}
function oneOf(list, s, or) { var n = norm(s), i = list.findIndex(function(w) { return new RegExp("\\b" + norm(w) + "(e|x|s|es)?\\b").test(n); }); return i < 0 ? or : i; }
function readSites(raw) {
  var out = {care: 1, states: [], codes: [], gear: []}, none = function(s) { return !s || /^(rien|aucune?|personne)\b/.test(norm(s)); };
  keepSite(raw).split("\n").filter(Boolean).forEach(function(l) {
    var key = norm(l.split(" :")[0]), c = l.replace(/^[^:]*:\s*/, "").split("|").map(function(x) { return x.trim().replace(/\.$/, ""); });
    if(key === "exigence") out.care = oneOf(CARES, c[0], 1);
    else if(key === "etat") {
      if(!c[1]) return; var k = norm(c[2]), x = {name: c[0], clean: oneOf(DIRT, c[1], 1), keep: "none", who: "", every: 7, price: 0, mood: none(c[3]) ? "" : short(c[3], 60), feel: /pesant/.test(norm(c[4])) ? -1 : /apais/.test(norm(c[4])) ? 1 : 0};
      var rest = (c[2] || "").replace(/^moi\s*(,|et|avec)\s*/i, ""), num = rest.match(/tous les (\d+) jours/i), cost = rest.replace(/tous les \d+ jours/i, "").match(/\d+(?:[.,]\d+)?/), who = short(rest.split(",")[0].replace(/\s*\d.*$/, "").trim(), 40);
      if(/^moi\b/.test(k)) { x.keep = "me"; if(k !== "moi" && !/^(seule?|toute?)\b/.test(norm(rest)) && who) { x.keep = "both"; x.who = who; } }
      else if(/^(le |du |un |son )?personnel|^employe|^equipe|^service/.test(k)) x.keep = "staff"; else if(!none(c[2])) { x.keep = "other"; x.who = who; x.every = num ? Math.max(1, Math.min(60, Number(num[1]))) : /jours?\b/.test(k) && !/semaine/.test(k) ? 1 : 7; x.price = cost ? Number(cost[0].replace(",", ".")) : 0; }
      out.states.push(x);
    } else if(key === "code") {
      if(none(c[0]) || c.length < 4) return; var cover = none(c[4]) ? [] : fineIn(c[4]), want = none(c[2]) ? [] : allureIn(c[2]), ban = none(c[3]) ? [] : allureIn(c[3]).filter(function(w) { return want.indexOf(w) < 0; });
      if(want.length > 5) want = []; if(want.length || ban.length || cover.length || !none(c[5])) out.codes.push({name: c[0], must: /^exig/.test(norm(c[1])), want: want, ban: ban, cover: cover, text: none(c[5]) ? "" : short(c[5], 80)});
    } else if(!none(c[0]) && c[1]) out.gear.push({what: short(c[0], 50), where: c[1], state: oneOf(GEAR, c[2], 1), pain: none(c[3]) ? "" : short(c[3], 80), w: /beaucoup/.test(norm(c[4])) ? -7 : /nettement/.test(norm(c[4])) ? -7 : -3, fix: sumIn(c[5]) || 0, swap: sumIn(c[6]) || 0, payer: !c[7] || /\b(moi|heros|heroine|lui|elle)\b/.test(norm(c[7])) ? "" : short(c[7].replace(/^qui paie\s*:\s*/i, ""), 40)});
  });
  return out;
}
function setSites(g, made) {
  if(!g.map || !made.states.length && !made.gear.length) return false;
  var old = g.sites, by = {}, ids = old ? old.ids : 0;
  made.states.forEach(function(x) { var p = placeNamed(g, x.name); if(!p || by[p.name]) return; var was = old && old.by[p.name]; x.base = x.clean; x.last = was ? was.last : g.t - Math.floor(rnd() * x.every) * DAY; if(was && Math.round(was.clean) === x.clean) { x.clean = was.clean; x.base = was.base; } delete x.name; by[p.name] = x; });
  made.codes.forEach(function(x) { var p = placeNamed(g, x.name); if(!p || p.home) return; delete x.name; by[p.name] = by[p.name] || {clean: 1, base: 1, keep: "none", who: "", every: 7, price: 0, mood: "", feel: 0, last: g.t}; by[p.name].code = x; });
  var gear = made.gear.map(function(x) { var p = placeNamed(g, x.where); if(!p || !old && norm(x.what).length > 4 && g.things.some(function(t) { return new RegExp("\\b" + norm(x.what).replace(/[^a-z0-9 ]/g, ".") + "\\b").test(norm(t.replace(/ \([^()]*\)$/, ""))); })) return null; x.where = p.name; var was = old && old.gear.find(function(y) { return y.where === x.where && norm(y.what) === norm(x.what); }); if(was && was.coming && x.state > 1) x.coming = was.coming; x.id = was ? was.id : "o" + (++ids); return x; }).filter(Boolean).slice(0, MAXGEAR);
  g.sites = {care: made.care, by: by, gear: gear, ids: ids};
  // L'entretien d'un lieu n'est plus une envie : c'est le lieu qui porte son état.
  g.follows.filter(houseFollow).forEach(function(f) { stopFollow(g, f); });
  feelSites(g, function() {}); return true;
}
function siteText(g) {
  var s = g.sites; if(!s) return "";
  return ["EXIGENCE : " + CARES[s.care]].concat(Object.keys(s.by).map(function(n) { var x = s.by[n]; return "ÉTAT : " + [n, DIRT[dirtOf(x)], keeperText(x), x.mood || "rien", x.feel < 0 ? "pesante" : x.feel ? "apaisante" : "neutre"].join(" | "); }),
    Object.keys(s.by).filter(function(n) { return s.by[n].code; }).map(function(n) { var c = s.by[n].code, l = function(a) { return a.join(", ") || "rien"; }; return "CODE : " + [n, c.must ? "exigée" : "attendue", l(c.want), l(c.ban), l(c.cover), c.text || "rien"].join(" | "); }),
    s.gear.map(function(x) { return "ÉQUIPEMENT : " + [x.what, x.where, GEAR[x.state], x.pain || "rien", x.w < -3 ? "nettement" : "un peu", "réparer : " + x.fix, "remplacer : " + x.swap, "qui paie : " + (x.payer || "moi")].join(" | "); })).join("\n");
}
function keeperText(x) { return x.keep === "me" ? "moi" : x.keep === "both" ? "moi et " + x.who : x.keep === "staff" ? "le personnel" : x.keep === "other" ? x.who + ", tous les " + x.every + " jours" + (x.price ? ", " + x.price : "") : "personne"; }
function dirtOf(x) { return Math.max(0, Math.min(4, Math.round(x.clean))); }
function siteHere(g) { return g.sites && g.map && !g.map.road && !g.out ? g.sites.by[g.map.here] || null : null; }
function gearAt(g, name) { return g.sites ? g.sites.gear.filter(function(x) { return x.where === name; }) : []; }
function gearHere(g) { return g.map && !g.map.road ? gearAt(g, g.map.here) : []; }
function mine(x) { return !!x && /^(me|both)$/.test(x.keep); }
var HOUSEWORK = /\b(entretien|entretenir|menage|proprete|proprete|rangement|desordre|tenir|etat|nettoyage)\b.*\b(maison|appartement|studio|logement|domicile|chez[- ](moi|soi|lui|elle)|foyer|interieur|logis|chambre|cuisine)\b|^(le |mon |faire le )?menage$/, CLEANLY = /\b(propre\w*|menage|rangement|desordre|salete|hygiene|maniaqu\w*|microbes?|poussiere)\b/;
function houseFollow(f) { return HOUSEWORK.test(norm(f.name)) && !f.reflex; }

// ───── Ce que le joueur entreprend pour un lieu ─────
var CHORE = /\b(?:fai[st]|faire|passe|passer|donne|prends|attaque|commence|continue|finis|termine|reprends|m'occupe)\b(?: [a-z'-]+){0,4}? (?:l'|d')?(?:menage|vaisselle|aspirateur|serpilliere|balai|poussieres?|carreaux|lit|coup de propre|grand nettoyage)\b|\b(?:balaie|balaye|depoussiere|astique|recure|brique|serpille)\b|\b(?:nettoie|nettoyer|lave|laver|frotte|frotter|range|ranger|aere|remets en ordre|remettre en ordre|debarrasse)\b (?:(?:le|la|les|toute?|un peu|mon|ma|mes|notre|nos|son|sa|vite|enfin|a fond|bien) ){0,3}(?:l')?(?:maison|appartement|studio|logement|chambre|cuisine|salon|sejour|salles?|pieces?|sol|sols|vitres?|carreaux|table|evier|toilettes|douche|baignoire|bureau|atelier|boutique|comptoir|tente|cabane|case|foyer|cour|chez moi|escalier|entree|couloir|frigo|four|plan de travail)\b/;
var OTHERS = /\b(?:demande|dis|propose|ordonne|supplie|convaincs?|persuade|paie|engage|embauche|appelle|contacte|cherche|charge)\b/, HELP = /\b(?:menage|entretien|nettoy\w*|proprete|taches|corvees|vaisselle)\b/;
var MENDS = /\b(?:repar\w*|depann\w*|bricol\w*|debouch\w*|rafistol\w*|remets? en (?:marche|etat)|remettre en (?:marche|etat)|rachet\w*|achet\w*|remplac\w*|chang(?:e|er) (?:le|la|les|l'|mon|ma|mes)|fais venir|faire venir)\b/;
function bareSaid(text) { return norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")).replace(/’/g, "'"); }
function will(s) { return !/\b(ne|n')\s?[a-z' ]{0,14}\b(pas|plus|jamais)\b|\b(veut|demain|devrais|faudra\w*|voudrais|pourrais|aurais)\b|\bsans (faire|nettoyer|passer|reparer)\b/.test(s); }
function gearNamed(g, list, text) {
  var n = norm(text), hit = list.filter(function(x) { return (norm(x.what).match(/[a-z]{4,}/g) || []).some(function(w) { return !/^(petite?|grande?|vieux|vieille|avec|pour|dans)$/.test(w) && new RegExp("\\b" + w.replace(/[sx]$/, "") + "[sx]?\\b").test(n); }); }); return hit.sort(function(a, b) { return b.state - a.state; })[0] || null;
}
// À appeler une fois le trajet connu : on nettoie là où l'on est à la fin.
function decideSite(g, p) {
  p.chore = p.gear = p.keeper = ""; p.selfmade = p.barred = false; if(!g.sites || !g.map || p.type === "question" || p.wait || p.later || p.sleep) return;
  var at = p.trip ? p.trip.cut ? "" : p.trip.after ? p.trip.from : p.trip.to : g.map.road ? "" : g.map.here, site = g.sites.by[at], said = p.said || "", parts = bareSaid(said).split(/[.!?\n;]+/).filter(will), whole = parts.join(". ");
  var asks = parts.some(function(s) { return OTHERS.test(s) && HELP.test(s); }) || /«[^»]*\b(ménage|nettoy|entretien|vaisselle)/i.test(said);
  if(site && !asks && parts.some(function(s) { return CHORE.test(s); })) { p.chore = at; if(!p.timed) p.min = Math.max(p.min, Math.min(120, 15 + 25 * dirtOf(site))); if(p.hard === "limite") p.hard = "facile"; }
  if(asks) { var one = g.map.places.find(function(x) { return g.sites.by[x.name] && mine(g.sites.by[x.name]) && (x.home || x.name === at); }); if(one) p.keeper = one.name; }
  var broken = g.sites.gear.filter(function(x) { return x.state > 1; }), fixing = MENDS.test(whole) || /\b(repar|depann|remplac)/i.test(norm(said));
  if(fixing) {
    var it = gearNamed(g, broken, said), dead = broken.filter(function(x) { return x.state === 3; });
    if(!it && dead.length && !(p.deeds && p.deeds.mend.length) && /\b(panne|casse\w*|(marche|fonctionne)(nt)? (plus|pas)|chez moi|ca|depann\w*)\b/.test(norm(said))) it = dead.sort(function(a, b) { return a.w - b.w; })[0]; // « je fais réparer ce qui est en panne »
    if(it) { p.gear = it.id; p.selfmade = /\b(je|j')\s?(?:(?:me mets a|essaie de|tente de|vais|commence a) )?(?:repare|reparer|bricole|bricoler|rafistole|rafistoler|debouche|deboucher|depanne|remets en marche|remets en etat)\b/.test(whole) && !OTHERS.test(whole); if(p.selfmade) { if(it.where !== at) p.hard = "impossible"; else if(p.hard === "facile") p.hard = it.state === 3 ? "limite" : "facile"; if(!p.timed) p.min = Math.max(p.min, 40); } } }
  // La tenue qu'attend l'endroit : l'app la vérifie sur ce qui se voit.
  if(g.kit && !p.prep && site && site.code && !p.absent && !/\b(enfile|mets|change|enleve|habille|retire|ote)\b/.test(whole)) {
    var v = siteFit(g, site.code); if(v.fit) { p.fit = v.fit; p.fitWhy = v.why; } if(v.fit < 0 && site.code.must && p.trip && !p.trip.after) { p.barred = true; if(p.hard === "facile") p.hard = "limite"; }
  }
}
function siteFit(g, code) {
  var on = wornNow(g).filter(function(x) { return x.wear && x.layer !== 0; }), seen = on.filter(function(x) { return seenItem(g, x); });
  var naked = code.cover.find(function(k) { return !on.some(function(x) { return sheerOf(g, x) < 2 && partsOf(g, x).indexOf(k) >= 0; }); }); if(naked) return {fit: -1, why: "à couvrir ici : " + naked};
  var foul = seen.find(function(x) { return dirty(x) || shapeOf(x) >= 3; }); if(foul) return {fit: -1, why: bareName(foul) + (dirty(foul) ? ", sale" : ", en mauvais état")};
  var wrong = seen.find(function(x) { return x.looks.some(function(w) { return code.ban.indexOf(w) >= 0; }); }); if(wrong) return {fit: -1, why: bareName(wrong) + ", " + wrong.looks.find(function(w) { return code.ban.indexOf(w) >= 0; })};
  if(!code.want.length) return {fit: 0, why: ""}; var got = allure(g).filter(function(w) { return code.want.indexOf(w) >= 0; });
  return got.length ? {fit: 1, why: got.join(", ")} : {fit: code.must ? -1 : 0, why: "on attend ici : " + code.want.join(", ")};
}
// ───── Ce que l'IA doit en savoir ─────
function codeWords(c) { return c.text || [c.want.length ? "allure " + c.want.join(" ou ") : "", c.cover.length ? "couvrir : " + c.cover.join(", ") : "", c.ban.length ? "mal vu : " + c.ban.join(", ") : ""].filter(Boolean).join(" ; "); }
function siteNow(g) {
  var x = siteHere(g), bad = gearHere(g).filter(function(y) { return y.state === 3; }); if(!x && !bad.length) return "";
  return "L'endroit : " + [x ? DIRT[dirtOf(x)] : "", x && x.mood, bad.length ? "ne marche plus : " + bad.map(function(y) { return y.what; }).join(", ") : ""].filter(Boolean).join(" ; ") + ". ";
}
function siteCodes(g) { if(!g.sites) return ""; var l = Object.keys(g.sites.by).filter(function(n) { return g.sites.by[n].code; }); return l.length ? "\nTENUE QU'ATTEND L'ENDROIT : " + l.map(function(n) { return n + ", " + (g.sites.by[n].code.must ? "exigée" : "attendue") + " : " + codeWords(g.sites.by[n].code); }).join(" ;; ") + "." : ""; }
function siteFacts(g, p) {
  var out = []; if(!g.sites || !g.map || p.trip && p.trip.cut) return out;
  var to = p.trip ? p.trip.to : g.map.road ? "" : g.map.here, x = g.sites.by[to], ok = !/^(raté|désastre|impossible)$/.test(p.result), it = g.sites.gear.find(function(y) { return y.id === p.gear; });
  if(p.trip && x) out.push("Cet endroit est " + DIRT[dirtOf(x)] + (x.mood ? ", ambiance : " + x.mood : "") + ". Fais-le sentir en une demi-phrase, par les sens" + (g.sites.care === 2 ? " ; la propreté d'un lieu compte beaucoup pour @" : "") + ".");
  if(p.chore && g.sites.by[p.chore]) { var c = g.sites.by[p.chore], left = Math.max(0, c.clean - choreGain(p)); out.push("@ nettoie ici ; avant, c'était " + DIRT[dirtOf(c)] + ", à la fin c'est " + DIRT[Math.max(0, Math.round(left))] + ". Montre l'effort et le résultat, sans énumérer."); }
  if(p.barred) out.push("La tenue de @ ne respecte pas la règle de cet endroit (" + codeWords(x.code) + ") : on le lui dit dès l'entrée" + (ok ? ", mais on finit par laisser passer." : ", et on ne laisse pas entrer."));
  if(it) { var cost = (it.payer ? "À la charge de : " + it.payer + ". " : "") + (g.purse && (it.fix || it.swap) ? "Prix ordinaires : réparer " + coins(g, it.fix) + ", remplacer " + coins(g, it.swap) + ". " : ""); out.push(p.selfmade ? (ok ? "La réparation tient, montre-le : " : "La réparation ne tient pas : ") + it.what + "." : cost + "Quelqu'un ne vient réparer que si l'heure et ce monde le permettent ; sinon on convient d'un moment plus tard. Il s'agit de ceci : " + it.what + "."); }
  if(p.keeper) out.push("Personne n'accepte de s'occuper du ménage par simple gentillesse : la réponse dépend du lien, du caractère et de ce que @ propose en échange.");
  var useless = p.shut ? [] : g.sites.gear.filter(function(y) { return y.where === to && y.state === 3 && !y.fresh && y !== it && !(y.coming && y.coming.t <= p.to); }); if(useless.length) out.push("Ne marche plus ici, et personne ne peut s'en servir tant que ce n'est pas réparé : " + useless.map(function(y) { return y.what + (y.pain ? " (" + y.pain.replace(/\.$/, "") + ")" : ""); }).join(" ; ") + ". N'en parle que si l'action en dépend.");
  g.sites.gear.forEach(function(y) {
    if(y.where !== to) return; if(y.coming && y.coming.t > p.start && y.coming.t <= p.to) return out.push("Pendant cette scène, " + y.coming.who + " vient s'occuper de ceci, et cela remarche : " + y.what + ".");
    if(y.fresh && y !== it) out.push("Ceci vient de lâcher, @ s'en aperçoit : " + y.what + (y.pain ? " (" + y.pain + ")" : "") + ".");
  });
  return out;
}
// Deux questions au plus, et seulement quand le joueur a tenté quelque chose.
function siteQuestions(g, p) {
  var out = [], it = g.sites && g.sites.gear.find(function(y) { return y.id === p.gear; });
  if(it && !p.selfmade) out.push({key: "gear", q: "Ceci est-il réparé ou remplacé pour de bon à la fin de la scène, et remarche-t-il : " + it.what + " (une promesse ou un rendez-vous ne compte pas) ?"}, {key: "coming", q: "Quelqu'un a-t-il accepté de venir ou de faire venir plus tard quelqu'un pour réparer ou remplacer ceci : " + it.what + " ?"});
  if(p.keeper) out.push({key: "keeper", other: true, q: "Quelqu'un a-t-il vraiment accepté de faire le ménage ou l'entretien, à la place de @ ou avec ~lui ?"});
  return out;
}
// ───── Le temps qui passe sur les lieux ─────
function choreGain(p) { var min = (p.to - p.start) / M; return min / 40 * (/^(raté|désastre|impossible)$/.test(p.result) ? 0.3 : 1); }
// « Demain dès huit heures » : l'heure dite dans la scène passe avant celle de l'app.
var HOURS = ["zero", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze"];
function hourSaid(g, scene) {
  var out = 0; phrases(scene).forEach(function(f) {
    var n = norm(f), m = n.match(new RegExp("\\b(\\d{1,2}|" + HOURS.slice(1).join("|") + ") ?(?:h\\b|heures?\\b)(?: ?(\\d{2}))?")), day = /\bapres-demain\b/.test(n) ? 2 : /\bdemain\b/.test(n) ? 1 : /\b(aujourd'hui|ce soir|cet apres-midi|tout a l'heure)\b/.test(n) ? 0 : -1; if(!m) return;
    if(day < 0) { var w = WEEKDAYS.findIndex(function(d, i) { return dayIn(i, n); }); if(w < 0) return; day = (w - new Date(g.t).getUTCDay() + 7) % 7 || 7; }
    var h = /\d/.test(m[1]) ? Number(m[1]) : HOURS.indexOf(m[1]); if(h < 12 && /\b(soir|apres-midi)\b/.test(n.replace("apres-demain", "")) ) h += 12; var t = (Math.floor(g.t / DAY) + day) * DAY + h * H + Number(m[2] || 0) * M; if(h < 24 && t > g.t + 10 * M) out = t;
  }); return out;
}
function mendGear(g, x, state) { x.state = state; delete x.coming; delete x.fresh; }
function applySites(g, p, got, say, scene) {
  if(!g.sites || !g.map) return; if(p.wait) p.chore = p.gear = p.keeper = ""; var s = g.sites, yes = function(k) { return !!got[k] && got[k].ok === "oui"; }, days = (p.to - p.from) / DAY, here = g.map.road ? "" : g.map.here, said = bareSaid(p.said), it = s.gear.find(function(x) { return x.id === p.gear; });
  s.gear.forEach(function(x) { if(x.where === here) delete x.fresh; });
  Object.keys(s.by).forEach(function(n) {
    var x = s.by[n], was = dirtOf(x), home = (placeNamed(g, n) || {}).home;
    if(x.keep === "staff") x.clean += (x.base - x.clean) * Math.min(1, days);
    else if(x.keep !== "none") x.clean = Math.min(4, x.clean + days * (n === here ? 0.3 : 0.1) * (x.keep === "both" ? 0.5 : 1));
    if(x.keep === "other") while(g.t - x.last >= x.every * DAY) {
      x.last += x.every * DAY; var kin = folkOf(g).find(function(y) { return named(y.name, x.who); }), cross = kin && g.ties[kin.name] && g.ties[kin.name].w <= -3, broke = x.price && home && g.purse && g.purse.cash + g.purse.saved < x.price;
      if(cross || broke) { say("ménage pas fait par " + x.who); if(home) addLine(g, {key: "site:left", what: x.who + (broke ? " ne vient plus : je n'ai pas de quoi payer" : " ne fait plus le ménage, à cause de nous deux"), w: -3, life: "fade"}); continue; }
      if(x.price && home && g.purse) noteMoney(g, -pay(g, x.price, false), x.who + ", " + n, say); x.clean = Math.min(x.clean, 0.6); say("ménage fait par " + x.who + " : " + n);
    }
    if(x.help && g.t >= x.help.t) { x.clean = Math.min(x.clean, 0.6); say("ménage fait par " + x.help.who + " : " + n); addLine(g, {key: "site:help", what: x.help.who + " a fait le ménage pour moi", w: 3, life: "fade"}); delete x.help; }
    if(n === here && p.trip && g.wet && x.keep !== "staff") x.clean = Math.min(4, x.clean + 0.08);
    if(home && n === here && /\b(fete|soiree|cuisine|cuisiner|prepare a manger|prepare le repas)\b/.test(said)) x.clean = Math.min(4, x.clean + (/\b(fete|soiree)\b/.test(said) ? 0.6 : 0.15));
    if(p.chore === n) {
      var before = x.clean; x.clean = Math.max(0, x.clean - choreGain(p));
      if(before - x.clean >= 0.2) { say("nettoyé : " + n + ", " + DIRT[dirtOf(x)]); if(before >= 1.5 && x.clean < 1.5 && s.care) addLine(g, {key: "site:done", what: (home ? "C'est propre chez moi" : "C'est propre ici") + (s.care === 2 ? ", et c'est moi qui l'ai fait" : ", une chose de moins à faire"), w: s.care === 2 ? 7 : 3, life: "fade"}); } // qui s'en moque n'en tire aucune fierté
    } else if(dirtOf(x) !== was && home) say("chez moi, c'est devenu " + DIRT[dirtOf(x)]);
  });
  if(p.keeper && yes("keeper") && s.by[p.keeper]) {
    var k = s.by[p.keeper], who = personName(g, got.keeper.who) || "quelqu'un", often = /\b(chaque|tous les|toutes les|desormais|regulierement|a tour de role|partag\w*|une fois par)\b/.test(norm(p.said)), lives = g.spots && g.spots[who] && g.spots[who].live === "avec";
    if(often && lives) { k.keep = "both"; k.who = who; } else if(often) { k.keep = "other"; k.who = who; k.every = 7; k.price = p.price || 0; k.last = g.t - 6 * DAY; } else k.help = {who: who, t: g.t + 3 * H};
    say("ménage : " + who + (often ? ", désormais" : ", une fois"));
  }
  if(it) {
    var good = !/^(raté|désastre|impossible)$/.test(p.result), anew = /\b(rachet|achet|remplac|chang|neu(f|ve))/.test(norm(p.said));
    if(p.selfmade ? good && !p.cut : yes("gear")) { mendGear(g, it, anew && !p.selfmade ? 0 : p.selfmade && p.result !== "réussi" ? 2 : 1); say((anew && !p.selfmade ? "remplacé : " : "réparé : ") + it.what); mended(g, it); }
    else if(p.selfmade && p.result === "désastre") { it.state = 3; say("en panne : " + it.what); }
    else if(yes("coming")) { var t = hourSaid(g, scene); if(!t) { t = nextAt(g.t + 2 * H, 10); if(new Date(t).getUTCDay() === 0) t += DAY; } it.coming = {t: t, who: personName(g, got.coming.who) || "quelqu'un", swap: anew}; say("rendez-vous pour réparer : " + it.what + ", " + when(t)); }
  }
  s.gear.forEach(function(x) {
    if(x.coming && g.t >= x.coming.t) {
      var c = x.coming, sum = x.payer ? 0 : c.swap ? x.swap : x.fix; mendGear(g, x, c.swap ? 0 : 1); say("réparé : " + x.what);
      if(sum && g.purse) { var paid = pay(g, sum, false); if(paid) noteMoney(g, -paid, "réparer : " + x.what, say); if(sum - paid > 0.5) { owe(g, c.who, sum - paid, x.what, g.t + 10 * DAY, true); say("dette : " + c.who); } } mended(g, x); return;
    }
    if(x === it || x.state === 3) return; var shabby = x.state === 2, risk = 1 - Math.pow(1 - (shabby ? 0.07 : x.state === 1 ? 0.015 : 0.002), days);
    if(rnd() < risk && s.gear.filter(function(y) { return y.state === 3 && y.where === x.where; }).length < 2) { x.state = 3; x.fresh = true; say("en panne : " + x.what); } else if(!shabby && rnd() < 0.015 * days) x.state = 2;
  });
  // Ce qu'on installe chez soi quitte les mains et devient une chose de la maison.
  if(g.kit && here && (herePlace(g) || {}).home && /\b(installe|accroche|suspends)\b/.test(said)) mentioned(g.kit.filter(function(x) { return !x.wear && x.size > 0 && x !== bagOf(g) && reach(g, x); }), said).slice(0, 1).forEach(function(x) {
    if(s.gear.length >= MAXGEAR) return; drop(g, x); s.gear.push({id: "o" + (++s.ids), what: bareName(x), where: here, state: 0, pain: "", w: -3, fix: 0, swap: x.price || 0, payer: ""}); addLine(g, {key: "site:new", what: "Il y a du nouveau chez moi : " + bareName(x), w: 3, life: "fade"}); say("installé : " + bareName(x)); });
  // Un besoin de propreté se nourrit de l'endroit, où que l'on soit.
  var x = siteHere(g); if(x) g.follows.filter(function(f) { return CLEANLY.test(norm(f.name)); }).forEach(function(f) { var d = dirtOf(x), key = "f:" + f.id + ":" + (d >= 2 ? "up" : "down"); if((d >= 2 && (p.trip || p.to - p.from >= 2 * H) || d <= 1) && !yes(key)) got[key] = {key: key, ok: "oui", who: L(g).name, quote: ""}; });
  // Recevoir dans un lieu sale se sent dans le regard des autres.
  if(x && mine(x) && dirtOf(x) >= 3 && (herePlace(g) || {}).home && !p.sleep && !getLine(g, "site:shame")) { var guest = present(g, scene || "").find(function(y) { return (g.afar || []).indexOf(y.name) < 0 && !(g.spots && g.spots[y.name] && g.spots[y.name].live === "avec"); }); if(guest) { addLine(g, {key: "site:shame", what: guest.name + " a vu dans quel état est chez moi", w: s.care ? -7 : -3, life: "fade"}); say("chez soi vu sale"); } }
  feelSites(g, say, p);
}
function mended(g, x) { addLine(g, {key: "gear:ok", what: "Cela remarche : " + x.what, w: x.w < -3 ? 7 : 3, life: "fade"}); }
function feelSites(g, say, p) {
  if(!g.sites) return; var x = siteHere(g), home = (herePlace(g) || {}).home, d = x ? dirtOf(x) : 0, w = x && !(x.keep === "none" && outside(g, g.map.here)) ? DIRTFEEL[g.sites.care][d] : 0, bad = gearHere(g).filter(function(y) { return y.state === 3 && y.pain; });
  var hold = function(key, what, w) { var l = getLine(g, key); if(!what || !w) return dropLine(g, key); if(l && l.what === what && l.w === w) return; addLine(g, {key: key, what: what, w: w, life: "hold", fixed: true}); say(what); };
  hold("site:dirt", w > 0 ? (home ? "C'est " + DIRT[d] + " chez moi" : "C'est " + DIRT[d] + " ici") + ", et je respire" : w < 0 ? "C'est " + DIRT[d] + (home ? " chez moi" : " ici") + (g.sites.care === 2 ? ", et je ne vois que ça" : "") : "", w);
  hold("gear:bad", bad.length ? "Ne marche plus : " + bad.map(function(y) { return y.what + " (" + y.pain.replace(/\.$/, "") + ")"; }).slice(0, 2).join(" ; ") : "", bad.length ? Math.min.apply(null, bad.map(function(y) { return y.w; })) : 0);
  // L'ambiance se sent en arrivant, une fois par jour.
  if(x && x.feel && x.mood && p && p.trip && !p.trip.cut && !(x.felt && g.t - x.felt < 20 * H)) { x.felt = g.t; addLine(g, {key: "site:mood", what: "Ici : " + x.mood, w: 3 * x.feel, life: "fade"}); say("ambiance : " + x.mood); }
}
// ───── À l'écran ─────
function siteShort(g, name) { var x = g.sites && g.sites.by[name]; return x ? [DIRT[dirtOf(x)], x.mood, x.code ? "tenue " + (x.code.must ? "exigée" : "attendue") + " : " + codeWords(x.code) : ""].filter(Boolean).join(" · ") : ""; }
function sitesHtml(g, off) {
  if(!g.map) return ""; if(!g.sites) return "<h3>L'état des lieux</h3><p class='note'>La propreté, l'ambiance et les choses qui s'usent ne comptent pas encore dans cette vie.</p><button id='pSiteMake'" + off + ">Décrire l'état de mes lieux</button>";
  var say = function(line, text) { return "<button data-chore='" + esc(line) + "'" + off + ">" + esc(text) + "</button>"; }, html = "<h3>Ce dont j'ai la charge</h3><p class='note'>Pour moi, la propreté d'un lieu compte : " + ["peu", "comme pour tout le monde", "beaucoup"][g.sites.care] + ".</p>", list = g.map.places.filter(function(p) { return p.home || mine(g.sites.by[p.name]) || gearAt(g, p.name).length; });
  list.forEach(function(p) {
    var x = g.sites.by[p.name];
    // Un lieu public ou celui d'un autre : le ménage n'est pas pour moi, seules mes affaires y figurent.
    var own = p.home || mine(x); if(x && own) html += "<div class='piece'><div>" + esc(p.name) + "<small" + (dirtOf(x) > 2 ? " class='down'" : "") + ">" + esc(DIRT[dirtOf(x)] + " · entretien : " + keeperText(x) + (x.help ? " · " + x.help.who + " s'en occupe bientôt" : "")) + "</small></div>" + (dirtOf(x) || x.clean > 0.3 ? say(p.name === g.map.here ? "Je fais le ménage." : goTo(p.name) + " Je fais le ménage.", "Nettoyer") : "<span></span>") + "</div>";
    gearAt(g, p.name).forEach(function(y) {
      html += "<div class='piece'><div>" + esc(y.what) + "<small" + (y.state === 3 ? " class='down'" : "") + ">" + esc([GEAR[y.state], own ? "" : "là-bas : " + p.name, y.state === 3 ? y.pain : "", y.coming ? y.coming.who + " vient " + when(y.coming.t) : "", y.state > 1 && g.purse ? [y.fix ? "réparer " + coins(g, y.fix) : "", y.swap ? "remplacer " + coins(g, y.swap) : ""].filter(Boolean).join(", ") : "", y.state > 1 && y.payer ? "payé par : " + y.payer : ""].filter(Boolean).join(" · ")) + "</small></div>" + (y.state > 1 && !y.coming ? "<div class='row'>" + (p.name === g.map.here ? say("Je répare ceci moi-même : " + y.what + ".", "Réparer") : "") + say("J'appelle quelqu'un pour faire réparer ceci : " + y.what + ".", "Faire réparer") + "</div>" : "<span></span>") + "</div>";
    });
  });
  return html;
}
