"use strict";
FILES.filtres = "4.0.1";
// ───── Les filtres : ce qui arrive ne pèse que selon qui je suis, qui est là et dans quel état je suis ─────
// Tout trait, connu ou non, est un filtre : même calcul, seul le nom peut manquer. On ne cherche aucun fait en particulier : à chaque tour, l'IA prend chaque filtre et dit si ce qui vient de se passer le touche ; l'app calcule.
// g.self[nom] : ce que l'app sait d'un trait visible ; un trait caché porte les mêmes champs. force : 1 peu marqué, 2, 3 très marqué ; sense : ce que ce trait veut dire ; on : thèmes qui pèsent plus (1) ou moins (-1) ;
// stance : ignore, assume ou fight ; steps : pas faits vers le cran d'en dessous (négatif) ou d'au-dessus (positif) ; stepDay : un pas par jour ; day, seen : combien de fois aujourd'hui, en bien et en mal.
// g.like[nom] : ce que le héros, lui, éprouve pour quelqu'un, de -3 à 3. g.ills : ce qui passe avec le temps ou des soins. g.traces : ce qui deviendra un trait si cela se répète.
var AMOUNTS = [["un peu", /^(un )?peu\b/], ["nettement", /^(nettement|net|moyen|assez)\b/], ["beaucoup", /^(beaucoup|tres|fort)/]], DOWN = {1: 5, 2: 10, 3: 20}, UP = {1: 10, 2: 20}, BIRTH = 5, MAXSELF = 8, LIKESTEP = 3,
  THEMES = {tenue: "clothes", temps: "weather", lieux: "place", argent: "money", travail: "work", corps: "body"};
var MEANS = {
  loyal: "cacher quelque chose ou mentir à ceux qui lui font confiance lui pèse, même si personne ne le sait ; avouer le soulage", fier: "être aidé, assisté ou redevable lui pèse ; rendre, offrir ou se débrouiller seul lui fait du bien",
  utile: "ne servir à rien ou refuser son aide lui pèse ; rendre service lui fait du bien", quitte: "la distance ou la froideur de quelqu'un qui compte lui pèse beaucoup ; une marque d'affection le rassure", juste: "se taire devant une injustice lui pèse ; prendre la défense de quelqu'un lui fait du bien",
  seul: "rester longtemps entouré, des heures durant, l'use ; un moment seul et au calme lui fait du bien", jaloux: "voir admirer quelqu'un d'autre lui pèse ; être admiré lui fait du bien", finir: "laisser une chose à moitié lui pèse ; la finir lui fait du bien"};

// ── Qui je suis ──
function newSelf(name) { return {name: name, force: 2, sense: "", on: {}, stance: "ignore", steps: 0, stepDay: null, day: null, seen: {up: 0, down: 0}, hits: [], goods: 0}; }
function wholeSelf(r) { var d = newSelf(r.name || ""); Object.keys(d).forEach(function(k) { if(r[k] === undefined || r[k] === null && k !== "stepDay" && k !== "day") r[k] = d[k]; }); return r; }
function seenNames(g) { var shed = g.shed || []; return L(g).traits.filter(function(x) { return shed.indexOf(bareTrait(x)) < 0; }).concat(g.traits || []).filter(function(x, i, all) { return all.findIndex(function(y) { return bareTrait(y) === bareTrait(x); }) === i; }); }
function selfOf(g, name) { g.self = g.self || {}; var k = bareTrait(name); return g.self[k] = wholeSelf(g.self[k] || newSelf(name)); }
// Tous les traits, visibles puis cachés : {key, name, known, rec}.
function selfRows(g) {
  return seenNames(g).slice(0, MAXSELF).map(function(n) { return {key: "self:" + bareTrait(n), name: n, known: true, rec: selfOf(g, n)}; })
    .concat(traitsOf(g).map(function(t) { return {key: traitKey(t), name: traitName(g, t), known: !!t.known, rec: wholeSelf(t), dark: t}; }));
}
// « Sa pudeur » et « pudique », « jalousie » et « jaloux » : le même trait.
function sameTrait(a, b) { var stems = function(x) { return (norm(x).replace(/\bpud(eur|ibond\w*)\b/g, "pudique").match(/[a-z]{5,}/g) || []).map(function(w) { return w.slice(0, 5); }); }, v = stems(b); return sameMatter(a, b) || stems(a).some(function(w) { return v.indexOf(w) >= 0; }); }
function selfAt(g, key) { return selfRows(g).find(function(x) { return x.key === key; }); }
function forceWord(n) { return ["", "peu marqué", "", "très marqué"][n] || ""; }
function withForce(name, rec) { return name + (forceWord(rec.force) ? " (" + forceWord(rec.force) + ")" : ""); }
// Les traits que le héros se connaît, avec leur force quand elle sort de l'ordinaire.
function selfSaid(g) { return selfRows(g).filter(function(x) { return x.known; }).map(function(x) { return withForce(x.name, x.rec); }); }
function senseOf(g, x) {
  if(x.rec.sense) return x.rec.sense; if(!x.dark) return "";
  if(MEANS[x.dark.id]) return fill(L(g), MEANS[x.dark.id]);
  var d = traitOf(g, x.dark), bit = function(q) { return ((q || "").match(/ce genre : (.*?)(?:, de quoi lui faire sentir ceci.*| \?)$/) || ["", q])[1]; };
  return fill(L(g), "« " + d.cause.replace(/\.$/, "") + " » ; lui pèse, par exemple : " + bit(d.hit.q) + " ; lui fait du bien, par exemple : " + bit(d.ease.q));
}

// ── Qui est là : ce que j'éprouve, moi, pour les autres ──
var FONDS = [[-3, /\b(detest|hai|deteste)\w*/], [-2, /\b(n'aime pas|aime pas|antipath)/], [-1, /\b(agace|supporte mal|mefi)/], [3, /\b(ador|aime profond|tient enorm)/], [2, /\b(tient|aime)\b(?! bien)/], [1, /\b(aime bien|appreci|sympath)/]];
function fondOf(text) { var n = norm(text).replace(/’/g, "'"), hit = /aime bien/.test(n) && !/pas/.test(n) ? [1] : FONDS.find(function(x) { return x[1].test(n); }); return hit ? hit[0] : 0; }
function likeOf(g, name) {
  if(g.like && g.like[name]) return g.like[name].w;
  var x = folkOf(g).find(function(y) { return y.name === name; }), n = x ? norm(x.about) : ""; if(!x) return 0;
  return /\b(ennemi|rival|deteste|persecut|harcel)/.test(n) ? -2 : kinOf(g, x) || /\b(ami|amie|confidente?|compagn(?:on|e))\b/.test(n) ? 2 : 0;
}
function likeWord(w) { return w <= -3 ? "que je déteste" : w === -2 ? "que je n'aime pas" : w === -1 ? "qui m'agace" : w === 0 ? "" : w === 1 ? "que j'aime bien" : w === 2 ? "à qui je tiens" : "que j'aime profondément"; }
function likeText(g, name) { var w = likeOf(g, name); return w ? (w < 0 ? ["je n'arrive pas à supporter cette personne", "je n'aime pas cette personne", "cette personne m'agace"][w + 3] : ["", "j'aime bien cette personne", "je tiens à cette personne", "j'aime profondément cette personne"][w]) : ""; }
function likeMove(g, name, by, say) {
  g.like = g.like || {}; var x = g.like[name] = g.like[name] || {w: likeOf(g, name), steps: 0, day: null}, day = midnight(g.t); if(x.day === day && Math.sign(by) === Math.sign(x.last || 0) || !by) return;
  x.day = day; x.last = by; x.steps += by; if(Math.abs(x.steps) < LIKESTEP) return;
  var way = Math.sign(x.steps), was = x.w; x.w = Math.max(-3, Math.min(3, x.w + way)); x.steps = 0; if(x.w === was) return;
  addLine(g, {key: "like:" + name, what: (way > 0 ? (x.w <= 0 ? name + " m'est moins pénible qu'avant" : "Je tiens davantage à " + name) : x.w >= 0 ? name + " compte un peu moins pour moi" : "Je supporte de moins en moins " + name), w: 3 * way, life: "fade"}); say("mon lien, " + name + " : " + (likeWord(x.w) || "indifférence"));
}

// ── Dans quel état je suis ──
function illsNow(g) { return (g.ills || []).filter(function(x) { return x.until > g.t; }); }
function statesNow(g) {
  var out = illsNow(g).map(function(x) { return {key: "ill:" + x.name, name: x.name, ill: x}; }), st = stateOf(g, g.t); if(st.top) out.push({key: "haze", name: st.names.join(", ")});
  [["eat", "a faim"], ["sleep", "épuisé~e"], ["body", "a mal quelque part"], ["cold", "a froid"]].forEach(function(x) { var l = getLine(g, x[0]); if(l && l.w <= -7) out.push({key: x[0], name: fill(L(g), x[1])}); });
  g.follows.filter(function(f) { return f.level > 1; }).slice(0, 2).forEach(function(f) { out.push({key: "f:" + f.id, name: f.name + ", " + f.levels[f.level]}); });
  return out.slice(0, 5); // le moral n'en est pas un : bas, il rendrait tout plus lourd, et on ne remonterait plus
}

// ── Avant : ce qui le tente ou le freine ──
function filterText(g, x) { return withForce(x.name, x.rec) + (senseOf(g, x) ? " : " + senseOf(g, x) : ""); }
function filtersFor(g, near) {
  return selfRows(g).map(function(x) { return Object.assign({kind: "self"}, x); }).concat((near || []).slice(0, 3).map(function(n) { return {kind: "who", key: "who:" + n, name: n, w: likeOf(g, n)}; }), statesNow(g).map(function(s) { return Object.assign({kind: "state"}, s); }));
}
function filterList(g, list) { return list.map(function(x, i) { return (i + 1) + ". " + (x.kind === "self" ? "TRAIT, " + filterText(g, x) : x.kind === "who" ? "PERSONNE, " + x.name + " : " + (x.w ? "le héros pense : « " + likeText(g, x.name) + " »" : "indifférence, ou pas encore d'avis") : "ÉTAT, " + x.name); }).join("\n"); }
function pullPrompt(g, text, list) {
  return "Dans un récit de vie, le héros s'apprête à faire quelque chose. Dis ce qui, en lui, le tente ou le freine à cet instant, avant d'agir.\n\nHÉROS : " + L(g).full + ", " + whoNow(g) + ".\nMAINTENANT : " + when(g.t) + ", " + g.place + (around(g).length ? ", avec " + around(g).map(function(x) { return x.name; }).join(", ") : "") + ".\n\nFIN DU RÉCIT :\n" + storyTail(g, 1200)
    + "\n\nCE QU'IL VEUT FAIRE :\n" + text + "\n\nCE QU'IL EST :\n" + filterList(g, list)
    + "\n\nPrends chaque numéro l'un après l'autre. Compte seulement ce que cette action-là lui ferait, ici et devant ces gens, à cause de ce numéro : par son sens, pas par un mot qui se ressemble. Juge l'action telle qu'elle est écrite, sans rien y ajouter : ni mensonge, ni témoin, ni suite que ces mots ne disent pas. Le plus souvent, une action ordinaire ne tente ni ne freine : écris alors rien. Beaucoup est rare.\n\nÉcris une ligne par numéro, sans rien d'autre :\nnuméro | rien\nou\nnuméro | tente, ou freine | un peu, nettement ou beaucoup | les mots de l'action qui le montrent, copiés | pourquoi, en moins de huit mots";
}
function amountOf(s) { var n = norm(s).trim(), i = AMOUNTS.findIndex(function(x) { return x[1].test(n); }); return i < 0 ? 0 : i + 1; }
function filterLines(raw) { return dropOwn(raw || "").replace(/[*#~{}[\]]/g, "").split("\n").map(function(l) { var m = l.trim().match(/^[-•|\s]*(\d{1,2}|autre|[ée]tat|soigne|tendance)\b\s*[.):|-]*\s*(.*)$/i); return m && {id: norm(m[1]), c: m[2].split("|").map(function(x) { return x.trim(); }).filter(function(x, i) { return i || x; })}; }).filter(Boolean); }
function readPull(raw, list, text) {
  var seen = {}; return filterLines(raw).map(function(r) { var x = list[r.id - 1], n = norm(r.c[0]), much = amountOf(r.c[1]); if(!x || seen[r.id] || !/^(tente|freine)/.test(n) || !much || !r.c[2] || !quoteFound(r.c[2], text)) return null; seen[r.id] = true; return {key: x.key, kind: x.kind, brake: /^freine/.test(n), much: much, why: short((r.c[3] || "").replace(/[|.]+$/, ""), 60)}; }).filter(Boolean);
}
async function foresee(g, text) { var list = filtersFor(g, present(g, text).concat(around(g)).map(function(x) { return x.name; }).filter(function(n, i, all) { return all.indexOf(n) === i; })); if(!list.length) return []; try { return readPull(await ask(pullPrompt(g, text, list)), list, text); } catch(e) { console.error(e); return []; } }
// La force d'un effet : ce que cela ferait à quelqu'un, réglé par la force du filtre.
function strength(much, force) { return Math.max(1, Math.min(3, Math.floor((much + force) / 2))); }
// Un frein très fort devant un geste simple demande un dé : on peut ne pas y arriver. Il ne décide jamais à la place du joueur.
function decidePull(g, p) {
  p.brake = p.lean = null; p.balk = false; if(p.vow || p.wait || p.sleep || p.later || p.hard === "impossible") return;
  (p.pull || []).forEach(function(x) {
    var s = x.kind === "self" && selfAt(g, x.key), who = x.kind === "who" && x.key.slice(4), v = strength(x.much, s ? s.rec.force : who ? Math.max(1, Math.abs(likeOf(g, who))) : 1); if(s && s.rec.stance === "assume") v = Math.max(1, v - 1);
    var way = x.brake ? "brake" : "lean"; if(!p[way] || v > p[way].v) p[way] = {key: x.key, v: v, name: s && s.known ? s.name : who || "", why: x.why};
  });
  if(p.brake && p.lean) { if(p.brake.v > p.lean.v) p.brake.v--; else if(p.brake.v < p.lean.v) p.lean.v--; }
  if(p.brake && p.brake.v === 3 && p.hard === "facile" && !(p.trip && !p.talk)) { p.hard = "limite"; p.balk = true; }
}
function pullGoal(p) { return p.balk || !p.brake ? 0 : p.brake.v - 1; }
function pullFacts(g, p) {
  var out = []; if(p.balk && /^(raté|désastre)$/.test(p.result)) return out;
  if(p.brake && p.brake.v > 1) out.push("Avant d'agir, quelque chose retient @" + (p.brake.v > 2 ? " très fort" : "") + (p.brake.name ? " (" + p.brake.name + ")" : "") + " : montre-le une seule fois, par le corps ou un temps d'arrêt, sans l'expliquer. ~il le fait quand même, et cela lui coûte.");
  if(p.lean && p.lean.v > 1) out.push("Quelque chose dans cette scène attire @" + (p.lean.v > 2 ? " très fort" : "") + (p.lean.name ? " (" + p.lean.name + ")" : "") + " : montre-le une seule fois, par le corps ou le regard, sans l'expliquer et sans que cela décide à sa place.");
  return out;
}
var BALK = "@ n'y arrive pas : au moment de le faire, quelque chose l'arrête net, malgré sa volonté. L'acte n'a pas lieu. Montre le geste commencé qui ne va pas au bout, et la sortie que son corps trouve, sans expliquer pourquoi.";

// ── Après : ce que cela lui a fait ──
function touchPrompt(g, scene, list, p) {
  var ills = illsNow(g), traces = (g.traces || []).map(function(x) { return x.name; });
  return "Tu tiens l'état d'un récit de vie. Lis la scène, puis dis ce qu'elle a fait au héros, sachant qui il est. Peu importe que cela vienne de lui ou des autres.\n\nHÉROS : " + L(g).full + ", « je » dans la scène, sauf dans une réplique dite par quelqu'un d'autre. Une ligne qui commence par > est ce qu'il voulait faire ; la suite montre ce qui est vraiment arrivé." + (p && p.next ? " Pas encore arrivé, seulement annoncé : " + p.next + "." : "") + "\n\nSCÈNE :\n" + scene + "\n\nCE QU'IL EST :\n" + (filterList(g, list) || "(rien de particulier)") + ((g.lately || []).length ? "\n\nDÉJÀ COMPTÉ, les jours d'avant ou plus tôt : " + g.lately.map(function(x) { return "« " + x + " »"; }).join(", ") + ". Si la scène ne fait qu'y repenser, en garder le goût ou l'oublier, écris rien." : "")
    + "\n\nCOMMENT RÉPONDRE :\n- Prends chaque numéro l'un après l'autre et demande-toi : à cause de ce trait, de cette personne ou de cet état, quelque chose de cette scène lui a-t-il fait plaisir ou de la peine, plus ou autrement qu'à n'importe qui ? Juge par le sens du trait : un gourmand peut être touché par un repas, une odeur de cuisine, un frigo vide ou un régime.\n- La réponse normale est rien. Une scène ordinaire ne touche qu'un ou deux numéros, souvent aucun.\n- Chaque effet s'appuie sur une citation courte, copiée mot à mot de la scène, qui montre ce qui l'a causé : un fait, un acte, une parole ou une chose perçue, jamais une réaction de son corps ni un effort qu'il fait.\n- La citation doit parler du numéro lui-même : un paysage vide ou un silence ne touchent pas quelqu'un qui craint d'être jugé.\n- Un peu : il n'y pensera plus dans une heure. Nettement : il y repensera ce soir. Beaucoup : il s'en souviendra encore dans un mois ; c'est rare. Un repas, un regard, un compliment ou une petite critique ne vont pas plus loin que nettement.\n- Un acte du héros le touche aussi : mentir peut peser sans témoin.\n- Ce qui dit pourquoi est écrit à la première personne, au passé composé, en moins de huit mots, sans nommer le trait, écrit par " + (fill(L(g), "vu~e") === "vue" ? "une femme" : "un homme") + " : « on m'a " + fill(L(g), "vu~e") + " me changer »."
    + "\n\nÉcris une ligne par numéro, sans rien d'autre.\nTRAIT :\nnuméro | rien\nou\nnuméro | plaisir ou peine | un peu, nettement ou beaucoup | selon (il a choisi d'agir comme ce trait l'y pousse), contre (il a choisi d'agir contre ce trait, ou lui a résisté) ou subi (il n'a rien choisi) | citation | ce qui l'a touché\nPERSONNE : ce qu'elle fait ou dit dans la scène, pas un message encore fermé ni une pensée pour elle, reçu selon ce qu'il éprouve pour elle ; un compliment de quelqu'un qu'on n'aime pas peut gêner :\nnuméro | rien\nou\nnuméro | plaisir ou peine | un peu, nettement ou beaucoup | subi | citation | ce qui l'a touché\nÉTAT : ne s'écrit pas comme un effet, il change ceux des autres lignes :\nnuméro | rien\nou\nnuméro | renforce, affaiblit ou retourne (le plaisir devient peine, ou l'inverse) | les numéros des lignes changées, ou AUTRE"
    + "\n\nPuis, seulement si la scène le montre, une ligne au plus de chaque :\nAUTRE | plaisir ou peine | un peu, nettement ou beaucoup | subi | citation | ce qui l'a touché : une chose marquante qui toucherait n'importe qui et qu'aucun numéro ne dit. Ni le décor, le silence, la lumière ou l'ambiance, ni la fatigue, la faim, le froid, l'argent, un retard ou une humeur : ils sont déjà comptés\nTENDANCE | un trait qu'il n'a pas, en 1 à 3 mots | habitude ou choc | citation : habitude s'il a choisi d'agir d'une façon qui, répétée, ferait de lui quelqu'un de tel (mentir sans gêne, se méfier) ; choc seulement si un drame (un deuil, un accident, une trahison) vient de le marquer ; jamais le contraire d'un trait contre lequel il agit exprès" + (traces.length ? ". Déjà notées, à reprendre mot pour mot si c'est la même : " + traces.join(", ") : "")
    + "\nÉTAT | ce qu'il vient d'attraper ou de se faire et qui passera (une fièvre, une entorse, une gueule de bois) | un peu, nettement ou beaucoup | heures avant que cela passe | citation" + (ills.length ? "\nSOIGNE | " + ills.map(function(x) { return x.name; }).join(", ou ") + " | citation : seulement s'il a reçu ou pris de vrais soins, ou un remède" : "");
}
// Deux citations qui parlent du même moment : le gâteau tiède et le gâteau qu'on me tend.
function sameQuote(a, b) { var x = norm(a), y = norm(b); if(!x || !y) return false; if(x.indexOf(y) >= 0 || y.indexOf(x) >= 0) return true; var w = x.match(/[a-z]{4,}/g) || [], v = y.match(/[a-z]{4,}/g) || [], n = w.filter(function(z) { return v.indexOf(z) >= 0; }).length; return n > 1 && n >= Math.min(w.length, v.length) * 0.6; }
var DULL = /\b(fatigu|epuis|faim|soif|froid|chaud|ivre|ivress|alcool|triste|stress|anxi|angoiss|peur|colere|honte|sommeil|humeur|gene)\w*/, NOFACT = /^(rien|aucune?|non|neant)\b/;
var INNER = /^(?:le|mon|ma|mes|les|avec le|avec un|un) (?:corps|bras|jambes|visage|regard|noeud)\b(?! de )|^(?:mais )?je (?:me )?(?:force|fige|raidis|crispe|tremble|ronge)\b/, AMBIENT = /^(?:le|la|l'|un|une|dans le|dans la)? ?(?:long |grand |lourd |douce? )?(?:silence|obscurite|lumiere|penombre|vide|calme|ciel|nuit|air|odeur|bruit de fond|pluie)\b/;
function readTouch(g, raw, list, scene, next) {
  var out = {felt: [], states: [], trend: null, ill: null, heal: "", off: []}, seen = {}, hero = scene;
  var judge0 = function(quote) { return !quote || NOFACT.test(norm(quote)) || !quoteFound(quote, hero) ? "citation introuvable" : next && quoteFound(quote, next) ? "seulement annoncé" : OWNBODY.test(norm(quote)) || INNER.test(norm(quote)) ? "son propre corps" : ""; };
  filterLines(raw).forEach(function(r) {
    var x = list[r.id - 1], c = r.c, first = norm(c[0]); if(seen[r.id] || !c.length || NOFACT.test(first)) return;
    if(r.id === "tendance") { seen[r.id] = true; var t = traitList((c[0] || "").replace(/[,;]/g, " "))[0], bad = judge0(c[2]); if(t && t.length < 35 && !bad) out.trend = {name: t, shock: /^choc/.test(norm(c[1])), quote: c[2]}; else if(t) out.off.push("tendance, " + t + " : " + bad); return; }
    // « ÉTAT | renforce | 1 » : l'IA a écrit le mot à la place du numéro.
    var lone = list.filter(function(y) { return y.kind === "state"; }); if(r.id === "etat" && /^(renforc|affaibl|retourn)/.test(first)) { if(lone.length === 1 && !seen[list.indexOf(lone[0]) + 1]) { x = lone[0]; r.id = list.indexOf(x) + 1; } else return; }
    if(r.id === "etat") { seen[r.id] = true; var h = Number((norm(c[2]).match(/\d+/) || [0])[0]) * (/jour/.test(norm(c[2])) ? 24 : 1), why = judge0(c[3]); if(!h || !amountOf(c[1]) || DULL.test(first)) why = why || "pas un état qui passe"; if(!why) out.ill = {name: short(c[0].toLowerCase(), 40), force: amountOf(c[1]), hours: Math.max(3, Math.min(240, h)), quote: c[3]}; else out.off.push("état, " + short(c[0], 40) + " : " + why); return; }
    if(r.id === "soigne") { seen[r.id] = true; if(!judge0(c[1])) out.heal = c[0]; return; }
    if(r.id !== "autre" && !x) return;
    if(x && x.kind === "state") { var how = /^renforc/.test(first) ? "more" : /^affaibl/.test(first) ? "less" : /^retourn/.test(first) ? "flip" : ""; if(how) { seen[r.id] = true; out.states.push({key: x.key, name: x.name, how: how, on: (norm(c[1]).match(/\d+|autre/g) || [])}); } return; }
    var sign = /^plaisir/.test(first) ? 1 : /^peine/.test(first) ? -1 : 0, much = amountOf(c[1]); if(!sign || !much) return; seen[r.id] = true;
    var act = /^selon/.test(norm(c[2])) ? "selon" : /^contre/.test(norm(c[2])) ? "contre" : "subi", name = x ? x.name : "autre", off = judge0(c[3]) || (r.id === "autre" && AMBIENT.test(norm(c[3])) ? "une ambiance" : "");
    if(!off && x && x.kind === "who" && isHero(g, x.name)) off = "c'est le héros"; if(off) { out.off.push((x && x.kind === "self" && !x.known ? "trait caché" : name) + " : " + off); return; }
    out.felt.push({id: r.id, key: x ? x.key : "other", kind: x ? x.kind : "other", name: x ? x.name : "", sign: sign, much: much, act: act, quote: short(c[3].replace(/^[«"\s]+|[»"\s]+$/g, ""), 140), cause: sayCause(g, x, c[4])});
  });
  return out;
}
// Ce qui se lit sur la ligne ne doit pas donner le nom d'un trait encore caché.
function sayCause(g, x, s) {
  s = short(fill(L(g), (s || "").replace(/[|@]/g, " ")).replace(/^[«"\s]+|[»".\s]+$/g, ""), 70); if(!s || NOFACT.test(norm(s))) return "";
  var dark = selfRows(g).filter(function(y) { return !y.known; }), n = rootsOf(s); if(dark.some(function(y) { return rootsOf(y.name).some(function(w) { return n.indexOf(w) >= 0; }); })) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}
async function touchRead(g, scene, p) {
  var told = scene.replace(/^>.*$/gm, ""), list = filtersFor(g, present(g, told).filter(function(x) { return x.name !== p.absent && (g.afar || []).indexOf(x.name) < 0; }).map(function(x) { return x.name; }));
  var raw = await ask(touchPrompt(g, scene, list, p)), failed = /^(raté|désastre)$/.test(p.result);
  return readTouch(g, raw, list, failed ? told : scene, p.next); // ce qu'il voulait faire et n'a pas fait ne prouve rien
}
// La troisième pâtisserie de la journée ne fait plus grand-chose.
function habitOf(rec, g, sign) { var day = midnight(g.t); if(rec.day !== day) { rec.day = day; rec.seen = {up: 0, down: 0}; } return rec.seen[sign > 0 ? "up" : "down"]++; }
function applyTouch(g, p, got, say) {
  if(p.mind) { var aim = selfAt(g, p.mind.key); if(aim && aim.known) { setMind(g, aim, p.mind.to); say("position, " + aim.name + " : " + STANCES[aim.rec.stance]); } }
  passIlls(g, p, say); traitsOf(g).forEach(function(t) { var last = t.act || t.shown; t.shown = last; t.act = ""; });
  if(!got) return;
  var rows = got.felt.map(function(f) {
    if(p.balk && /^(raté|désastre)$/.test(p.result) && f.act === "contre") f = Object.assign({}, f, {act: "subi"}); // il n'y est pas arrivé : le trait a tenu
    var x = f.kind === "self" ? selfAt(g, f.key) : null, r = Object.assign({by: []}, f); if(f.kind === "self" && !x) return null;
    var w = f.kind === "who" ? likeOf(g, f.name) : 0; r.v = x ? strength(f.much, x.rec.force) : f.kind === "who" ? strength(f.much, Math.max(1, Math.abs(w))) : f.much === 3 ? 3 : f.much; if(f.kind === "other" && f.much < 2) r.v = 1;
    var deep = x ? x.rec.force : 0; r.by.push({k: f.key, s: x ? (deep > 2 ? 1 : deep < 2 ? -1 : 0) : f.kind === "who" ? Math.sign(r.v - f.much) : 0});
    if(x && x.rec.stance === "assume" && r.sign < 0) { if(r.v > 1) r.v--; r.by.push({k: "assume", s: -1}); }
    got.states.filter(function(s) { return s.on.indexOf(f.id) >= 0; }).slice(0, 2).forEach(function(s) { if(s.how === "flip") r.sign = -r.sign; else r.v = Math.min(3, r.v + (s.how === "more" ? 1 : -1)); r.by.push({k: s.key, n: s.name, s: s.how === "more" ? 1 : s.how === "less" ? -1 : 0, flip: s.how === "flip"}); });
    if(x) { var n = habitOf(x.rec, g, r.sign); if(n > 1) { r.v -= n > 2 ? 3 : 1; r.by.push({k: "again", s: -1}); } }
    r.v = Math.max(0, r.v); return r;
  }).filter(Boolean);
  // Un même fait ne fait qu'une ligne : qui touche à deux endroits dans le même sens touche plus fort ; dans deux sens, il reste deux lignes.
  var heads = []; rows.filter(function(r) { return r.v > 0; }).sort(function(a, b) { return b.v - a.v || (a.kind === "self" ? 0 : 1) - (b.kind === "self" ? 0 : 1); }).forEach(function(r) { var h = heads.find(function(y) { return y.sign === r.sign && sameQuote(y.quote, r.quote); }); if(!h) return heads.push(Object.assign(r, {all: [r]})); h.all.push(r); if(h.all.length === 2) h.v = Math.min(3, h.v + 1); h.by = h.by.concat(r.by); });
  heads.slice(3).forEach(function(h) { h.all.forEach(function(r) { r.cut = true; }); }); heads = heads.slice(0, 3);
  // Plusieurs choses à la fois ne s'additionnent pas tout à fait : la deuxième dans le même sens pèse un cran de moins, la troisième deux.
  heads.forEach(function(h, i) { var n = heads.slice(0, i).filter(function(y) { return y.sign === h.sign; }).length, was = h.v; h.v = Math.max(1, h.v - n); if(h.v < was) h.by.push({k: "crowd", s: -1}); });
  g.lately = (g.lately || []).concat(heads.map(function(h) { return h.cause || short(h.quote, 60); })).filter(function(x, i, all) { return x && all.lastIndexOf(x) === i; }).slice(-6);
  heads.forEach(function(h) {
    var x = h.kind === "self" && selfAt(g, h.key), dark = x && !x.known, key = h.kind === "self" ? h.key : h.kind === "who" ? "felt:" + h.name : "felt:" + g.n, there = getLine(g, key), last = there && there.w < 0 && h.sign > 0; if(last) h.by.push({k: "eased", s: 1});
    var w = STEPS[h.v - 1] * h.sign; if(last && Math.abs(w) < 7) w = 7;
    addLine(g, {key: key, unnamed: !!dark, what: h.cause || (h.sign < 0 ? "Quelque chose me pèse" : "Quelque chose me fait du bien"), w: w, life: "fade", by: h.by});
  });
  rows.filter(function(r) { return !r.cut; }).forEach(function(r) {
    var x = r.kind === "self" && selfAt(g, r.key); if(r.kind === "who") { likeMove(g, r.name, r.sign * (r.much > 2 ? 2 : 1), say); say("ressenti, " + r.name + " : " + saySign(r)); return; }
    if(!x) { say("ressenti, autre : " + saySign(r)); return; }
    var t = x.dark; say((x.known ? "ressenti, " + x.name : "trait " + (r.sign < 0 ? "touché" : "nourri") + ", " + x.name) + " : " + saySign(r) + ", " + r.act);
    if(t) { if(t.first === undefined) t.first = g.t; t.locked = false; t.choices = null; }
    if(r.sign < 0) { var prev = x.rec.hits[x.rec.hits.length - 1]; if(!prev || g.t - prev.t >= H) x.rec.hits = x.rec.hits.concat({t: g.t, who: (present(g, r.quote)[0] || {name: ""}).name, place: g.place}).slice(-12); if(t) { var acts = traitOf(g, t).acts; t.act = acts[t.hits.length % acts.length]; if(t.act === t.shown) t.act = acts.find(function(y) { return y !== t.shown; }) || ""; } }
    else if(!(x.rec.good && g.t - x.rec.good < 20 * H)) { x.rec.good = g.t; x.rec.goods = (x.rec.goods || 0) + 1; }
    stepSelf(g, x, r, say);
  });
  bornSelf(g, p, got, say); catchIll(g, got, say); got.off.forEach(function(x) { say((/^trait/.test(x) ? "trait écarté, " : "écarté, ") + x); });
}
function saySign(r) { return (r.sign < 0 ? "peine " : "plaisir ") + ["aucun", "légère", "nette", "forte"][r.v].replace(/^(.*)$/, function(s) { return r.sign > 0 ? {aucun: "émoussé", "légère": "léger", nette: "net", forte: "fort"}[s] : s === "aucun" ? "émoussée" : s; }) + " (« " + short(r.quote, 60) + " »)"; }

// ── Mes choix répétés changent qui je suis ──
function setMind(g, x, to) { if(!STANCES[to] || x.rec.stance === to) return; x.rec.stance = to; if(to !== "ignore") x.rec.steps = Math.min(0, x.rec.steps); }
// Ce qu'on fait contre un trait l'use, ce qu'on fait selon lui l'installe ; lutter va deux fois plus vite ; assumé, il ne bouge plus. Un pas par jour, et seulement ce qu'on a choisi.
function stepSelf(g, x, r, say) {
  var rec = x.rec, day = midnight(g.t); if(rec.stance === "assume" || rec.stepDay === day) return;
  var by = r.act === "contre" ? (rec.stance === "fight" ? -1 : -0.5) : r.act === "selon" ? (rec.stance === "fight" ? 1 : 0.5) : r.sign < 0 && r.much > 2 ? 1 : 0; if(!by) return;
  rec.stepDay = day; rec.steps += by; if(rec.stance === "fight" && r.act !== "subi") { rec.steps = Math.min(0, rec.steps); if(x.known) addLine(g, by < 0 ? {key: "held:" + x.key, what: "J'ai tenu tête à ceci : " + x.name, w: 3, life: "fade"} : {key: "gave:" + x.key, what: "J'y ai cédé, alors que je lutte contre : " + x.name, w: -3, life: "fade"}); }
  if(rec.steps <= -DOWN[rec.force]) return shiftSelf(g, x, -1, say); if(rec.force < 3 && rec.steps >= UP[rec.force]) return shiftSelf(g, x, 1, say); rec.steps = Math.min(UP[rec.force] || 0, rec.steps);
}
function shiftSelf(g, x, way, say) {
  var rec = x.rec; rec.force += way; rec.steps = 0; var gone = rec.force < 1; if(gone) shedSelf(g, x);
  addLine(g, {key: "change", what: !x.known ? "Quelque chose change en moi" : gone ? "Ce n'est plus moi : " + x.name : way < 0 ? "C'est moins fort qu'avant : " + x.name : "C'est plus fort qu'avant : " + x.name, w: way < 0 ? 7 : 3, life: "fade"});
  say((x.known ? "je change, " : "trait qui change, ") + x.name + " : " + (gone ? "n'est plus un trait" : way < 0 ? "moins marqué" : "plus marqué"));
}
function shedSelf(g, x) {
  if(x.dark) { if(g.trait === x.dark) g.trait = null; else g.more = g.more.filter(function(t) { return t !== x.dark; }); dropLine(g, x.key); return; }
  var k = bareTrait(x.name); g.traits = g.traits.filter(function(n) { return bareTrait(n) !== k; }); g.shed = (g.shed || []).concat(k).slice(-20); delete g.self[k]; dropLine(g, x.key);
}
// Un trait naît de ce qu'on refait, cinq jours différents ; ou, rarement, d'un choc.
function bornSelf(g, p, got, say) {
  g.traces = (g.traces || []).filter(function(x) { return g.t - x.t < 12 * DAY; }); var x = got.trend; if(!x) return;
  if(selfRows(g).some(function(y) { return bareTrait(y.name) === bareTrait(x.name) || sameTrait(y.name, x.name); }) || g.follows.some(function(f) { return sameTrait(x.name, f.name + " " + f.act); })) return;
  var day = midnight(g.t), was = g.traces.find(function(y) { return bareTrait(y.name) === bareTrait(x.name) || sameTrait(y.name, x.name); }), shock = x.shock && got.felt.some(function(f) { return f.kind === "other" && f.sign < 0 && f.much > 2; }) && !(g.shockAt && g.t - g.shockAt < 30 * DAY);
  if(!was) g.traces = g.traces.concat(was = {name: x.name, n: 0, day: null, t: g.t}).slice(-6); if(was.day !== day) { was.day = day; was.n++; was.t = g.t; } if(!shock && was.n < BIRTH) return void say("tendance, " + was.name + " : " + was.n + " sur " + BIRTH);
  if(seenNames(g).length >= MAXSELF) return; if(shock) g.shockAt = g.t; g.traces = g.traces.filter(function(y) { return y !== was; }); g.shed = (g.shed || []).filter(function(n) { return n !== bareTrait(was.name); });
  g.traits = g.traits.concat(was.name); selfOf(g, was.name).force = 1; addLine(g, {key: "change", what: (shock ? "Cela m'a changé~e : " : "C'est devenu moi : ") + was.name, w: shock ? -7 : 3, life: "fade"}); say("nouveau trait, " + was.name + (shock ? " : après un choc" : " : à force de le faire"));
}

// ── Un état passe avec le temps, le repos et les soins ; lutter ne le chasse pas ──
function showIll(g, x) { addLine(g, {key: "ill:" + x.name, what: x.name.charAt(0).toUpperCase() + x.name.slice(1), w: -STEPS[x.force - 1], life: "hold", until: x.until, fixed: true}); }
function catchIll(g, got, say) {
  g.ills = g.ills || []; if(got.heal) { var y = illsNow(g).find(function(x) { return sameTrait(x.name, got.heal) || norm(got.heal).indexOf(norm(x.name)) >= 0; }) || illsNow(g).length === 1 && illsNow(g)[0]; if(y && !(y.cared && g.t - y.cared < 12 * H)) { y.cared = g.t; y.until = g.t + (y.until - g.t) / 2; if(y.force > 1) y.force--; showIll(g, y); say("soigné : " + y.name + ", jusqu'à " + when(y.until)); } }
  var x = got.ill; if(!x || illsNow(g).length >= 2 || illsNow(g).some(function(z) { return sameTrait(z.name, x.name) || norm(z.name) === norm(x.name); }) || g.illAt && g.t - g.illAt < 3 * DAY || L(g).body && sameTrait(x.name, L(g).body.of)) return;
  g.illAt = g.t; var z = {name: x.name, force: x.force, t: g.t, until: g.t + x.hours * H, cared: 0}; g.ills.push(z); showIll(g, z); say("état : " + z.name + ", jusqu'à " + when(z.until));
}
function passIlls(g, p, say) {
  if(!(g.ills || []).length) return; var rest = p.sleep && p.to - p.from >= 5 * H, push = p.effort >= 2 || p.part && (p.to - p.start) / M >= 90;
  g.ills = g.ills.filter(function(x) { if(rest) x.until -= 6 * H; else if(push) x.until = Math.min(x.until + 3 * H, x.t + 20 * DAY); if(x.until > g.t) { if(rest || push) showIll(g, x); return true; } dropLine(g, "ill:" + x.name); addLine(g, {key: "well", what: "C'est passé : " + x.name, w: 3, life: "fade"}); say("fini : " + x.name); return false; });
}

// ── Ce que d'autres systèmes comptent déjà pèse aussi selon qui je suis : la tache, le froid, une dette ──
function tuneOf(g, l) {
  var by = [], n = 0, t = TOPICS.find(function(x) { return x[1].test(l.key); });
  if(t) selfRows(g).forEach(function(x) { var s = x.rec.on[t[0]]; if(s) { n += s; by.push({k: x.key, s: s}); } });
  var m = l.key.match(/^(?:kind|please):(.+)$/); if(m && l.w > 0 && likeOf(g, m[1]) < 0) { n--; by.push({k: "who:" + m[1], s: -1}); }
  return n ? {f: Math.sign(n), by: by.filter(function(x) { return Math.sign(x.s) === Math.sign(n); }).slice(0, 2)} : null;
}
// Pourquoi ce poids : chaque filtre est dit, sauf le nom d'un trait encore caché.
function whyLine(g, l) {
  return (l.by || []).map(function(b) {
    var how = b.flip ? "l'inverse" : b.s > 0 ? "plus fort" : b.s < 0 ? "moins fort" : ""; if(b.k === "assume") return "je l'assume : moins fort"; if(b.k === "again") return "déjà senti aujourd'hui : moins fort"; if(b.k === "crowd") return "beaucoup de choses à la fois : moins fort"; if(b.k === "eased") return "efface ce qui me pesait"; if(b.k === "other") return "";
    if(/^who:/.test(b.k)) { var n = b.k.slice(4), w = likeWord(likeOf(g, n)); return n + (w ? ", " + w : "") + (how ? " : " + how : ""); }
    var x = selfAt(g, b.k); if(x && !x.known) { var c = Math.min(3, x.rec.hits.length + (x.rec.goods || 0)); return "quelque chose en moi" + (b.s > 0 ? " rend cela plus fort" : b.s < 0 ? " atténue cela" : " y est sensible") + (c ? " (" + c + (c === 1 ? "re" : "e") + " fois sur 3)" : ""); }
    if(x) return withForce(x.name, x.rec) + (how ? " : " + how : ""); return b.n ? b.n + (how ? " : " + how : "") : "";
  }).filter(function(x, i, all) { return x && all.indexOf(x) === i; }).join(" · ");
}

// ── Ce que chaque trait veut dire : l'IA le décrit une fois, au premier tour ou quand un trait arrive ──
function selfAsk(g, rows, people) {
  return "Tu prépares un récit de vie. Dis ce que chaque trait du héros change dans ce qu'il ressent, pour que le jeu sache quand il est touché.\n\nHÉROS : " + L(g).full + ", " + whoNow(g) + ". " + L(g).about + (L(g).phrase ? " Posé par le joueur : « " + L(g).phrase + " »." : "") + "\n\nTRAITS :\n" + rows.map(function(x, i) { return (i + 1) + ". " + filterText(g, x); }).join("\n") + (people.length ? "\n\nPERSONNES :\n" + people.map(function(x) { return "- " + x.name + " : " + x.about + "."; }).join("\n") : "")
    + "\n\nÉcris une ligne par trait, en français, sans rien d'autre :\nnuméro | ce que ce trait veut dire : ce qui lui fait plaisir et ce qui lui pèse à cause de lui, en général et sans exemple précis, en moins de vingt-cinq mots | peu, moyen ou très : sa force d'après la fiche, moyen si rien ne le dit | parmi " + Object.keys(THEMES).join(", ") + " : ce qui le touche nettement plus que les autres gens, ou rien | parmi les mêmes : ce qui le touche nettement moins, ou rien\n" + (people.length ? "Puis une ligne par personne, ce que LE HÉROS éprouve pour elle d'après la fiche, sans rien inventer :\nLIEN : nom | déteste, n'aime pas, supporte mal, indifférent, aime bien, tient à elle, ou adore\n" : "") + "La plupart des traits ne changent aucun thème. Garde le sens exact des mots de la fiche.";
}
function readSelf(g, raw, rows) {
  var theme = function(s) { return Object.keys(THEMES).filter(function(k) { return new RegExp("\\b" + k + "\\b").test(norm(s)); }).map(function(k) { return THEMES[k]; }); };
  dropOwn(raw || "").replace(/[*#@~{}[\]]/g, "").split("\n").forEach(function(l) {
    var who = l.match(/^\W*lien\s*:\s*([^|]+)\|\s*(.+)$/i); if(who) { var x = folkOf(g).find(function(y) { return named(y.name, who[1]); }); g.like = g.like || {}; if(x && !g.like[x.name]) g.like[x.name] = {w: fondOf(who[2]), steps: 0, day: null}; return; }
    var m = l.trim().match(/^(\d{1,2})\s*[|.)]\s*(.+)$/), c = m && m[2].split("|").map(function(y) { return y.trim(); }), r = m && rows[m[1] - 1]; if(!r || c.length < 2 || r.rec.sense) return;
    r.rec.sense = short(c[0].replace(/\.$/, ""), 220); if(!r.rec.set) r.rec.force = /^peu/.test(norm(c[1])) ? 1 : /^tres/.test(norm(c[1])) ? 3 : 2; r.rec.set = true;
    r.rec.on = {}; theme(c[3]).forEach(function(k) { r.rec.on[k] = -1; }); theme(c[2]).forEach(function(k) { r.rec.on[k] = 1; });
  });
}
async function learnSelf(g) {
  if(!L(g).source) return; var rows = selfRows(g).filter(function(x) { return !x.rec.sense && !x.rec.tried; }), people = g.likeTry ? [] : folkOf(g).filter(function(x) { return !(g.like || {})[x.name]; }).slice(0, 8); if(!rows.length) return;
  rows.forEach(function(x) { x.rec.tried = true; }); g.likeTry = true; try { readSelf(g, await ask(selfAsk(g, rows, people)), rows); } catch(e) { console.error(e); }
}
// « Je décide de vaincre ma pudeur » : une décision durable, sur un trait que le héros se connaît.
function readMind(g, said, text) {
  var c = (said || "").split("|"), n = norm(c[1]), to = /lutt/.test(n) ? "fight" : /assum/.test(n) ? "assume" : /renonc/.test(n) ? "ignore" : "", x = selfRows(g).find(function(y) { return y.known && (bareTrait(y.name) === bareTrait(c[0]) || c[0] && sameTrait(y.name, c[0])); });
  return x && to && x.rec.stance !== to && quoteFound(c.slice(2).join(" "), text) ? {key: x.key, to: to} : null;
}
function mindAsk(g) { var known = selfRows(g).filter(function(x) { return x.known; }); return known.length ? "TRAIT : seulement si le joueur prend ici une décision durable sur un de ces traits (" + known.map(function(x) { return x.name; }).join(", ") + ") : ce trait | lutte (veut s'en défaire), assume (l'accepte) ou renonce (cesse de lutter) | les mots du joueur, copiés, qui le disent ; sinon rien\n" : ""; }

// ── L'écran ──
var openMind = "";
function selfEffects(x, to) {
  var f = x.rec.force; return to === "assume" ? ["Ce qu'il me coûte pèse un cran de moins, mais jamais rien.", "Il ne bouge plus : je reste ainsi."]
    : to === "fight" ? ["Il pèse toujours autant, et agir contre lui rend fier (+3) ; y céder fait honte (−3).", "Chaque jour où j'agis contre lui fait un pas entier : il en faut " + DOWN[f] + " pour " + (f === 1 ? "ne plus être ainsi" : "descendre d'un cran") + ". Y céder fait reculer d'un pas."]
    : ["Il pèse selon sa force, sans fierté ni honte.", "Il bouge tout seul, deux fois plus lentement : ce que je fais selon lui l'installe, ce que je fais contre lui l'use."];
}
function selfHtml(g, off) {
  var rows = selfRows(g).filter(function(x) { return x.known; }), cap = function(s) { return s.charAt(0).toUpperCase() + s.slice(1); }, list = function(a) { return "<ul>" + a.map(function(y) { return "<li>" + esc(y) + "</li>"; }).join("") + "</ul>"; };
  return rows.map(function(x) {
    var r = x.rec, down = r.steps <= 0, need = down ? DOWN[r.force] : UP[r.force] || 0, n = Math.min(need, Math.abs(r.steps)), added = g.traits.findIndex(function(y) { return bareTrait(y) === bareTrait(x.name); }), last = r.hits.slice(-1)[0];
    return "<div class='follow self'><div><strong>" + esc(cap(x.name)) + "</strong> : " + ["", "peu marqué", "marqué", "très marqué"][r.force] + (!x.dark && added >= 0 ? " <button class='mini' data-untrait='" + added + "' aria-label='Retirer le trait " + esc(x.name) + "'>✕</button>" : "") + "</div>" + (senseOf(g, x) ? "<p class='note'>" + esc(cap(senseOf(g, x))) + ".</p>" : "")
      + (n && r.stance !== "assume" ? "<div class='path'><div class='bar'><i style='width:" + Math.round(100 * n / need) + "%'></i></div><small>" + (down ? r.force === 1 ? "Vers ne plus être ainsi" : "Vers moins marqué" : "Vers plus marqué") + " : " + String(n).replace(".", ",") + " pas sur " + need + "</small></div>" : "") + (last ? "<small>M'a pesé pour la dernière fois " + esc(dayOf(last.t)) + (last.place ? ", " + esc(last.place) : "") + ".</small>" : "")
      + "<label class='wide'>Ce que j'en fais <select data-mind='" + esc(x.key) + "' aria-label='Ma position : " + esc(x.name) + "'" + off + ">" + Object.keys(STANCES).map(function(k) { return "<option value='" + k + "'" + (k === r.stance ? " selected" : "") + ">" + STANCES[k] + "</option>"; }).join("") + "</select></label><details class='fx' data-mindfx='" + esc(x.key) + "'" + (openMind === x.key ? " open" : "") + "><summary>Ce que change chaque position</summary>" + Object.keys(STANCES).map(function(k) { return "<p><strong>" + cap(STANCES[k]) + (k === r.stance ? " (en ce moment)" : "") + "</strong></p>" + list(selfEffects(x, k)); }).join("") + "</details></div>";
  }).join("") + ((g.traces || []).filter(function(x) { return x.n > 1; }).length ? "<p class='note'>Quelque chose se dessine :</p>" + list(g.traces.filter(function(x) { return x.n > 1; }).map(function(x) { return cap(x.name) + " : " + x.n + " jours sur " + BIRTH + " avant que cela devienne un trait"; })) : "");
}
function selfReport(g, all) {
  return selfRows(g).filter(function(x) { return all || x.known; }).map(function(x) { var r = x.rec, on = Object.keys(r.on).map(function(k) { return (r.on[k] > 0 ? "+" : "−") + k; }).join(" "); return x.name + (x.known ? "" : " (caché)") + ", force " + r.force + ", " + STANCES[r.stance] + ", pas " + r.steps + ", pesé " + r.hits.length + " fois, nourri " + (r.goods || 0) + (on ? ", thèmes " + on : "") + (all && senseOf(g, x) ? " [" + senseOf(g, x) + "]" : ""); }).join(" ;; ")
    + (Object.keys(g.like || {}).length ? "\nCe que j'éprouve : " + Object.keys(g.like).map(function(n) { return n + " " + g.like[n].w + (g.like[n].steps ? " (" + g.like[n].steps + ")" : ""); }).join(", ") + "." : "") + ((g.traces || []).length ? "\nEn germe : " + g.traces.map(function(x) { return x.name + " " + x.n + " sur " + BIRTH; }).join(", ") + "." : "") + (illsNow(g).length ? "\nÉtats : " + illsNow(g).map(function(x) { return x.name + " jusqu'à " + when(x.until); }).join(", ") + "." : "");
}
// Ce qui vient d'un fichier est relu.
function cleanSelf(g) {
  var num = function(x, a, b, or) { return typeof x === "number" && isFinite(x) ? Math.max(a, Math.min(b, x)) : or; }, obj = function(x) { return x && typeof x === "object" && !Array.isArray(x) ? x : {}; };
  g.lately = (Array.isArray(g.lately) ? g.lately : []).filter(function(x) { return typeof x === "string"; }).slice(-6);
  var fix = function(r) { r.force = Math.round(num(r.force, 1, 3, 2)); r.steps = num(r.steps, -20, 20, 0); r.sense = typeof r.sense === "string" ? short(r.sense, 220) : ""; if(!STANCES[r.stance]) r.stance = "ignore"; r.hits = (Array.isArray(r.hits) ? r.hits : []).filter(function(h) { return h && ok0(h.t); }); r.goods = num(r.goods, 0, 999, 0); var on = obj(r.on); r.on = {}; Object.keys(THEMES).forEach(function(k) { var v = on[THEMES[k]]; if(v === 1 || v === -1) r.on[THEMES[k]] = v; }); var s = obj(r.seen); r.seen = {up: num(s.up, 0, 99, 0), down: num(s.down, 0, 99, 0)}; return r; };
  var self = obj(g.self); g.self = {}; Object.keys(self).slice(0, 30).forEach(function(k) { var r = self[k]; if(r && typeof r.name === "string" && r.name) g.self[k] = fix(wholeSelf(r)); }); if(Array.isArray(g.more)) traitsOf(g).forEach(function(t) { if(t && typeof t === "object" && Array.isArray(t.hits)) fix(wholeSelf(t)); });
  var like = obj(g.like); g.like = {}; Object.keys(like).forEach(function(n) { var x = obj(like[n]); g.like[n] = {w: Math.round(num(x.w, -3, 3, 0)), steps: num(x.steps, -9, 9, 0), day: ok0(x.day) ? x.day : null, last: num(x.last, -2, 2, 0)}; });
  g.ills = (Array.isArray(g.ills) ? g.ills : []).filter(function(x) { return x && typeof x.name === "string" && ok0(x.t) && ok0(x.until); }).map(function(x) { x.force = Math.round(num(x.force, 1, 3, 1)); return x; }).slice(0, 4);
  g.traces = (Array.isArray(g.traces) ? g.traces : []).filter(function(x) { return x && typeof x.name === "string" && ok0(x.n) && ok0(x.t); }).slice(-6); g.shed = (Array.isArray(g.shed) ? g.shed : []).filter(function(x) { return typeof x === "string"; });
  (Array.isArray(g.lines) ? g.lines : []).forEach(function(l) { if(l && l.by && !(Array.isArray(l.by) && l.by.every(function(b) { return b && typeof b.k === "string"; }))) delete l.by; if(l && l.f && Math.abs(l.f) !== 1) delete l.f; });
}
