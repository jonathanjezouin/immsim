"use strict";
FILES.vies = "4.0.1";
// ───── Une vie tirée d'une phrase ─────
// L'IA remplit une fiche en lignes « CLÉ : valeur », en trois fois ; l'app en fait une vie. Le joueur peut relire et corriger la même fiche.
// Chaque ligne attendue est écrite : l'IA suit le modèle, elle oublie « deux lignes RÈGLE ». {A} : une initiale tirée au sort, sinon les mêmes prénoms reviennent toujours.
var PARTS = [
  {name: "qui tu es", need: ["prenom", "metier", "but", "traits"], ask: "Invente le héros.",
    lines: ["PRÉNOM : son prénom, celui de la phrase s'il y en a un, sinon un prénom de ce monde commençant par {A}", "NOM : prénom et nom", "GENRE : féminin ou masculin", "MÉTIER : ce qu'est cette personne et où, en moins de douze mots",
      "ÉPOQUE : la date de départ, comme 1998-03-12, ou « aucune » si ce monde n'a pas notre calendrier", "HEURE : l'heure de départ, comme 7:40", "COUCHER : l'heure où cette personne se couche d'habitude, vu son métier, comme 22:30", "LIEU : où cela commence, en 1 à 5 mots",
      "HISTOIRE : âge et passé utile, deux phrases courtes à la troisième personne", "BUT : ce que cette personne veut, à l'infinitif, lointain mais concret", "TRAITS : trois adjectifs, dont un défaut qui gêne au quotidien",
      "SAVOIR : une chose que cette personne sait faire et qu'on améliore en pratiquant, en 1 à 3 mots, tirée de son métier | débutant, correct, bon ou très bon", "SAVOIR : une autre, sans rapport avec son métier | débutant, correct, bon ou très bon", "MANIE : une habitude inutile et attachante, une phrase", "LANGAGE : comment les gens d'ici se parlent dans la vie de tous les jours, avec deux ou trois mots ou tournures de leur milieu, puis, seulement si ce monde n'est pas le nôtre aujourd'hui, ce qui n'y existe pas ; deux phrases courtes", "RÈGLE : seulement si ce monde n'est pas le nôtre aujourd'hui, une loi d'ici qui change ses journées, et ce qu'il en coûte de l'ignorer ; sinon rien", "RÈGLE : de même, une coutume d'ici, et ce qu'il en coûte de l'ignorer ; sinon rien",
      "EXCLURE : les numéros de cette liste qui ressemblent à ses trois traits, ou en sont le contraire, sinon 0 : {traits}"]},
  {name: "tes proches et tes affaires", need: ["personne", "personne", "objet", "objet"], ask: "Invente l'entourage et les affaires du héros. Une personne nommée dans la phrase garde son nom, et une personne dont elle parle est dans la liste. Aucun proche ne porte le prénom du héros.",
    lines: ["quelqu'un qui l'aide", "quelqu'un qui le gêne sans être méchant", "quelqu'un qui compte beaucoup pour lui", "quelqu'un qui dépend de lui", "quelqu'un qu'il préfère éviter"].map(function(who, i) {
        return "PERSONNE : nom court commençant par {A} | âge, lien avec le héros, ce que cette personne fait de ses journées, ce qu'elle veut, ce qu'elle pense du héros, avec nuance ; ici, " + who + " | " + (i === 1 || i === 2 ? "un fait précis que cette personne lui cache" : "rien"); })
      .concat(["OBJET : son argent, avec le montant exact | où il le garde", "OBJET : un vêtement | ce qui gêne quand on le porte", "OBJET : un objet abîmé | son défaut", "OBJET : un outil de son métier | son état", "OBJET : un souvenir | son état"],
        Array(6).fill("GÊNE : un petit désagrément du quotidien dans ce monde, sans suite"), Array(6).fill("PLAISIR : une petite chose agréable dans ce monde, sans suite"), ["DURÉES : deux activités habituelles et leurs minutes, comme « Laver le linge : 60. Aller en ville : 40. »"])},
  {name: "ce qui t'attend", days: true, need: ["attente", "attente", "joie"], ask: "Invente ce qui attend le héros dans les cinq jours qui viennent. Des ennuis ordinaires, qui se gênent entre eux ; aucun drame spectaculaire. Ce que la phrase du joueur annonce est une de ces attentes, à son heure et avec la bonne personne : adapte la ligne la plus proche. Chacun agit de là où il vit : qui habite ailleurs appelle, écrit, ou vient à une heure normale. " + FOLLOWRULES + " J+0 est le jour de départ. Chaque attente commence par un verbe à l'infinitif et tient en quelques mots." + TASKRULE + " Remplace HH:MM par une heure qui convient à ses journées.",
    lines: [["son travail, ou sa tâche du jour, à l'heure où elle commence", "à J+0 HH:MM exactement", "nettement"], ["une chose précise à faire pour un proche, avec un résultat qu'on peut voir", "avant J+0 HH:MM", "un peu"], ["un long effort où on l'attend à cette heure, dont la manière compte : une épreuve, un service, une présentation, une séance", "à J+1 HH:MM exactement, effort", "beaucoup"],
        ["une corvée qui tombe mal", "avant J+2 HH:MM", "un peu"], ["un premier petit pas vers son but", "avant J+3 HH:MM, vers le but", "nettement"], ["un moment qu'il redoute, convenu à l'avance avec une de ces personnes", "à J+4 HH:MM exactement si l'heure est stricte, ou vers J+4 HH:MM si elle est souple", "beaucoup"]].map(function(x) {
        return "ATTENTE : " + x[0] + " | " + x[1] + " | ce que le héros se dira s'il le manque, à la première personne, comme « J'ai oublié sa lettre » | " + x[2]; })
      .concat(["CORPS : ce qui, dans son corps, est douloureux ou usé aux yeux d'un soignant, comme « son dos » ; jamais son apparence, son regard ni sa peur | quelqu'un qui sait soigner, dans ce monde | ce qui l'aggrave", "CONSTATS : ce que ce soignant dit au héros si c'est léger | sa phrase si c'est net | sa phrase si c'est grave et qu'il impose trois jours de repos | sa phrase si c'est très grave et qu'il impose deux semaines de repos",
        "DOULEUR : ce que le héros sent à cet endroit, à la première personne | la même chose en pire | la même chose guérie", "SECRET : ce que le héros cache, à la première personne, en peu de mots | le même fait à la troisième personne, avec son prénom | le nom de la personne à qui il le cache",
        "JOIE : une bonne chose qui vient de lui arriver, précise et passagère, à la première personne, en peu de mots", "SOUCI : ce qui le gêne en ce moment, à la première personne, en peu de mots",
        "SUIVI : la chose à suivre, en 1 à 5 mots (une envie, une humeur, un regard sur soi ; jamais le nom du héros), seulement si la phrase du joueur ou un trait du héros contient une habitude, un besoin, une lutte ou un regard sur soi qui pèse au quotidien ; sinon rien, et passe les six lignes suivantes"].concat(FOLLOW, [
        "ÉVÈNEMENT : {E1} | ce que quelqu'un d'autre fait à cette heure, si la chance sourit au héros | ce que cette personne fait sinon | ce qui pèsera alors au héros, à la première personne", "ÉVÈNEMENT : {E2} | ce qu'une autre personne fait à cette heure, si la chance sourit au héros | ce qu'elle fait sinon | ce qui pèsera alors au héros, à la première personne"]))},
];
var INFOLLOW = FOLLOW.map(function(l) { return norm(l.split(" :")[0]); }).concat("depart");
var ASKED = {}; PARTS.forEach(function(part) { part.lines.forEach(function(l) { var k = norm(l.split(" :")[0]); ASKED[k] = (ASKED[k] || 0) + 1; }); }); delete ASKED.suivi;
function looped(text) { var n = {}; return (text || "").split("\n").some(function(l) { var k = norm(l.replace(/[*#]/g, "").split(":")[0]); n[k] = (n[k] || 0) + 1; return ASKED[k] && n[k] > ASKED[k] + 6; }); }
var KEYS = ["constat", "cache", "tirage", "depart", "meubles", "silhouette", "marque", "soin", "vetement", "range", "gout", "fiche", "endroit", "foule", "habituel", "caractere", "apparence", "passe", "argent", "revenu", "charge", "dette", "creance", "emploi", "habite", "passage", "climat", "dedans", "exigence", "etat", "code", "equipement", "phrase"].concat(PARTS.reduce(function(all, part) { return all.concat(part.lines.map(function(l) { return norm(l.split(" :")[0]); })); }, []));

// Les gens que la phrase nomme, avec leur lien : « Karim est mon meilleur ami », « ma mère, Nadia ». L'IA en oublie parfois un, et il devient un inconnu.
var KINDRED = /^(ami|amie|copain|copine|pote|mari|femme|epoux|epouse|fiancee?|compagnon|compagne|amoureux|amoureuse|ex|coloc|colocataire|voisine?|patronn?e?|cheffe?|collegue|associee?|prof|professeure?|maitre|maitresse|eleve|rivale?|mere|pere|maman|papa|soeur|frere|fils|fille|tante|oncle|cousine?|niece|neveu|grand-mere|grand-pere|belle-mere|beau-pere|belle-soeur|beau-frere|demi-soeur|demi-frere|parrain|marraine)$/;
function kinIn(phrase, hero) {
  var out = [], add = function(name, rel) {
    var words = rel.trim().split(/\s+/), k = words.findIndex(function(w) { return KINDRED.test(norm(w).replace(/œ/g, "oe")); });
    if(k < 0 || k > 3 || hero && norm(name) === norm(hero) || out.some(function(x) { return norm(x.name) === norm(name); })) return;
    words[k] = ({maman: "mère", papa: "père"}[norm(words[k])] || words[k]) + " du héros"; out.push({name: name, rel: short(words.join(" "), 80)});
  }, m, a = /(?<![\wÀ-ÿ])([A-ZÀ-Ý][a-zà-ÿœ'-]+(?: [A-ZÀ-Ý][a-zà-ÿœ'-]+)?),? (?:est|c'est|était) (?:mon|ma) ([^.;,!?]+?)(?=[.;,!?]| et | qui | mais |$)/g, b = /(?<![\wÀ-ÿ])(?:[Mm]on|[Mm]a) ((?:[a-zà-ÿœ'-]+ ){0,3}?[a-zà-ÿœ'-]+),? (?:s'appelle |c'est )?([A-ZÀ-Ý][a-zà-ÿœ'-]+)/g,
    c = /(?<![\wÀ-ÿ])([A-ZÀ-Ý][a-zà-ÿœ'-]+), ((?:mon|ma|une?) [^.;,!?]+?)(?=[.;,!?]| et | qui | que | mais |$)/g; // « je ne supporte pas Karim, un collègue »
  while((m = a.exec(phrase || ""))) add(m[1], m[2]);
  while((m = b.exec(phrase || ""))) { var w = m[1].split(" "); if(KINDRED.test(norm(w[w.length - 1]).replace(/œ/g, "oe")) || /enfance$/.test(m[1])) add(m[2], m[1]); }
  while((m = c.exec(phrase || ""))) add(m[1], m[2]);
  return out.slice(0, 5);
}
// Leurs lignes portent d'avance leur nom et leur lien.
function withKin(part, kin) {
  if(part.need.indexOf("personne") < 0 || !kin.length) return part; var i = 0;
  return Object.assign({}, part, {lines: part.lines.map(function(l) { var x = /^PERSONNE/.test(l) && kin[i++]; return x ? l.replace("nom court commençant par {A} | âge, lien avec le héros", x.name + " | âge, " + x.rel).replace(/ ; ici, [^|]*\|/, " |") : l; })});
}
// Sans le nom des jours, l'IA fait rendre un travail le dimanche.
function firstDays(source) {
  var m = (source || "").match(/ÉPOQUE\s*:[^\n]*?(\d{1,4})-(\d{1,2})-(\d{1,2})/); if(!m) return ""; var d = new Date(0); d.setUTCFullYear(Number(m[1]), m[2] - 1, Number(m[3]));
  return "\n" + daysAhead(d.getTime(), 6) + PRORULE + " Ses heures ordinaires de travail ou de cours s'écrivent ailleurs : ne les redis pas, sauf la première ligne.";
}
function lifePrompts(phrase, source, part) {
  var letters = few("ABCDEFGHIJLMNOPRSTV".split(""), 12), list = TRAITS.map(function(t, i) { return (i + 1) + " " + t.name.replace(/~e/g, ""); }).join(", ");
  return "Tu prépares un récit de vie dont le joueur sera la conscience du héros. Il partage ses journées, ses soucis de corps et d'esprit, ses proches.\n\nPHRASE DU JOUEUR : " + phrase + (source ? "\n\nDÉJÀ DÉCIDÉ :\n" + source : "")
    + "\n\n" + part.ask + (part.days ? firstDays(source) : "") + "\nRespecte la phrase à la lettre, complète le reste. Sois concret et précis, jamais général. Toutes les personnes sont inventées : aucun nom de personne connue. Le héros est quelqu'un, jamais un animal. N'emploie que ce qui existe à cette époque et dans ce monde.\n\n"
    + "Écris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n" + part.lines.join("\n").replace("{traits}", list).replace(/\{A\}/g, function() { return letters.pop(); }).replace(/\{E(\d)\}/g, function(_, n) { return "J+" + n + " " + (9 + die(10)) + ":00"; }).replace("POSITION : ignore, assume ou lutte ; ajoute cache si le héros le cache", "POSITION : un seul mot, lutte s'il veut arrêter ou changer, assume s'il l'accepte, sinon " + pick(["ignore", "assume", "lutte"]) + " ; ajoute cache s'il le cache aux autres");
}
function openingPrompt(life) {
  LIVES.push(life);
  try { return openingText(life, newGame(life.id)); } finally { LIVES.splice(LIVES.indexOf(life), 1); }
}
function openingText(life, g) {
  return "Écris le début d'un récit dont le joueur est la conscience du héros, " + life.name + ". En français, au présent, à la première personne : c'est " + life.name + " qui raconte, « je » est toujours " + life.name + ", " + (life.she ? "au féminin" : "au masculin") + ".\n\n" + sheet(g)
    + "\n\nMAINTENANT : " + when(g.t) + ", " + daypart(g.t) + ". Lieu : " + g.place + ". " + climNow(g) + siteNow(g) + stateNow(g) + "\nCE QUI PÈSE OU PORTE : " + g.lines.map(function(l) { return l.what; }).join(" ; ") + ".\nBIENTÔT : " + g.duties.filter(function(d) { return !d.body; }).slice(0, 2).map(dutyText).join(" ; ")
    + "." + pastNotes(g, (openingCast(g) || {here: []}).here) + "\n\nRÈGLES :\n- 90 à 150 mots, en courts paragraphes.\n- C'est la première page d'un roman : qui la lit sans rien savoir comprend vite qui parle, où, et avec qui.\n" + SPEECH + "- Commence par une sensation précise du corps, dans un moment banal.\n- Glisse ce qui le gêne, ce qui est caché et ce qui l'attend bientôt, sans les expliquer.\n- Sur lui, seulement ce que dit CE QU'ON VOIT DU HÉROS : un vêtement rangé reste rangé.\n" + openingRules(g) + "\nÉcris seulement le récit.";
}
// « J+1 15:00 », « J + 1, 15 h » → [1, 15, 0]
function readMoment(text) { var m = norm(text).match(/(?:j\s*\+?\s*)?(\d{1,2})\s*[,a]*\s+(\d{1,2})\s*[h:]\s*(\d{2})?/); return m && Number(m[1]) < 30 && Number(m[2]) < 24 ? [Number(m[1]), Number(m[2]), Math.min(59, Number(m[3] || 0))] : null; }

// CACHÉ : nom | la cause, dite par le héros | ce qui le touche | ce qui l'apaise | deux gestes ; ou le nom seul d'un trait du jeu. Une ligne par trait de la liste du joueur ; TIRAGE dit combien en tirer. Sans ligne CACHÉ, on tire parmi TRAITS.
function ownTrait(c, id) {
  c = c.map(function(x) { return x.replace(/\bdu héros\b/gi, "de @").replace(/\bau héros\b/gi, "à @").replace(/\ble héros\b/gi, "@"); });
  if(c[0] && !c[1]) return stockTrait(c[0]) || null; // un trait du jeu, par son nom
  // Une barre oblique à la place d'une barre verticale : les gestes suivent ce qui apaise.
  if(c[3] && !c[4] && /\//.test(c[3])) { var bits = c[3].split(/\s*\/\s*/).filter(Boolean); c[3] = bits.shift(); c[4] = bits.join(" / "); }
  if(c.length < 4 || !c[0] || !c[3]) return null;
  var acts = (c[4] || "").split(/\s*\/\s*|\s*,\s*(?=(?:il|elle|on|son|sa|ses|je|mon|ma|mes) )/).filter(Boolean); if(acts.length === 1) acts = acts[0].split(/\s*,\s*(?:et |puis )?/).filter(Boolean); var q = function(x, why) { return "S'est-il passé, pour @, quelque chose de ce genre : " + x + (why ? ", de quoi lui faire sentir ceci : « " + why.replace(/[.\s]+$/, "") + " »" : "") + " ?"; };
  return {id: id, name: c[0].toLowerCase(), cause: c[1].replace(/([^.!?…])$/, "$1."), hit: {q: q(c[2], c[1])}, ease: {q: q(c[3])}, occasion: "il arrive à @ quelque chose de ce genre : " + c[2], acts: acts.length > 1 ? acts.slice(0, 4) : ["son geste s'arrête un instant", "sa respiration se fait plus courte"]};
}
// La fiche devient une vie. missing dit ce qui manque pour jouer ; le reste a une valeur de repli.
function readLife(id, source, opening) {
  var v = {}, kept = [], follows = [];
  dropOwn(source || "").replace(/[\u2E80-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]+/g, "").replace(/ ?(?<![A-Za-zÀ-ÿ])(?:own[a-zà-ÿ]+|[a-z]{4,}ly|[a-z]{4,}(?<!pi)ed)(?![A-Za-zÀ-ÿ])/g, "").replace(/\|\s*(?:nothing|none)\s*(?=\||$)/gim, "| rien ").split("\n").forEach(function(line) {
    var m = line.replace(/[*#@~{}[\]]/g, "").match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/), key = m && norm(m[1]);
    if(!m || KEYS.indexOf(key) < 0) return;
    if(key === "suivi") follows.push(m[2]); else if(follows.length && INFOLLOW.indexOf(key) >= 0) follows[follows.length - 1] += "\n" + m[1] + " : " + m[2];
    m[2] = m[2].replace(/(?:\s*\|)+\s*$/, "").replace(/(?<![A-Za-zÀ-ÿ])([a-zà-ÿ]{4,})ity(?![A-Za-zÀ-ÿ])/g, "$1ité"); if(!m[2].trim()) return;
    m[2] = m[2].replace(/\s*[,|]\s*(?:sans suite|à la première personne|en peu de mots)(?=\s*(?:\.?$|\|))/gi, "");
    // L'IA se met parfois à répéter la même clé sans fin.
    if((v[key] || []).length >= (ASKED[key] ? ASKED[key] + 3 : 40)) return;
    (v[key] = v[key] || []).push(m[2].trim()); kept.push(m[1].toUpperCase() + " : " + m[2].trim());
  });
  // L'IA oublie parfois le nom du suivi : il se tire du geste auquel on cède.
  if(!v.suivi && v.degres && v.cede && !/^(rien|aucun|non)/.test(norm(v.cede[0]))) { var urge = v.cede[0].replace(SELF, "").replace(/^[A-ZÀ-Ý]/, function(x) { return x.toLowerCase(); }).trim(); follows.push("l'envie " + (/^[aeiouyhéèêà]/i.test(urge) ? "d'" : "de ") + urge + "\n" + INFOLLOW.filter(function(k) { return v[k]; }).map(function(k) { return k + " : " + v[k][0]; }).join("\n")); }
  var one = function(k, or) { return ((v[k] || [])[0] || or || "").trim(); }, all = function(k) { return v[k] || []; }, dot = function(x) { return x.replace(/\s*\.\s*$/, ""); }, none = function(x) { return !x || /^(rien|aucune?|non|0)\b/.test(norm(x)); };
  var cells = function(x) { return x.split("|").map(function(c) { return dot(c.trim()); }); }, you = function(x) { x = dot(x || ""); return x.charAt(0).toUpperCase() + x.slice(1); };
  var name = dot(one("prenom")).split(/[\s,|]+/)[0], full = dot(one("nom", name)), she = /^f/.test(norm(one("genre")));
  if(name && norm(full).indexOf(norm(name)) < 0) full = name + " " + full;
  var date = one("epoque").match(/(-?\d{1,4})-(\d{1,2})-(\d{1,2})/), year = date ? Number(date[1]) : one("epoque").match(/\d{3,4}/) ? Number(one("epoque").match(/\d{3,4}/)[0]) : NOWHERE;
  if(year > NOWHERE) year = NOWHERE;
  var hourOf = one("heure").match(/(\d{1,2})\s*[h:]\s*(\d{2})?/), h0 = hourOf ? Math.min(23, Number(hourOf[1])) : 8, m0 = hourOf ? Math.min(59, Number(hourOf[2] || 0)) : 0;
  var known = date && year !== NOWHERE, month = known ? Math.max(0, Math.min(11, date[2] - 1)) : 0, day = known ? Math.max(1, Math.min(31, Number(date[3]))) : 1;
  var stamp = function(d, h, m) { return d + " " + h + ":" + String(m).padStart(2, "0"); };
  // Un moment déjà passé au départ est remis au lendemain.
  var moment = function(text) { var x = readMoment(text); if(!x) return ""; if(x[0] === 0 && x[1] * 60 + x[2] < h0 * 60 + m0 + 5) { if(x[1] * 60 + x[2] >= h0 * 60 + m0 - 5 && h0 < 23) { var soon = h0 * 60 + m0 + 15; x = [0, Math.floor(soon / 60), soon % 60]; } else x[0] = 1; } return stamp(day + x[0], x[1], x[2]); };
  var weight = function(x) { return /beaucoup/.test(norm(x)) ? 12 : /nettement/.test(norm(x)) ? 7 : 3; };

  // Les cases se reconnaissent à leur contenu : l'IA en saute ou en ajoute.
  var TAIL = /,?\s*(?:vers (?:le|son|mon) but|effort|exactement)\s*$/i, mixed = all("attente").some(function(x) { return /\|\s*avant J/i.test(x); });
  var duties = all("attente").map(function(x, i) {
    x = x.replace(/,? (?:en peu de mots|à l'infinitif)(?=[,|\s])/g, "").replace(/^([^|]*?),?\s+((?:à |avant |vers )?J ?\+ ?\d)/, "$1 | $2");
    var c = cells(x), site = c.findIndex(function(y, i) { return i && /^(?:où|ou|endroit)\s*:/i.test(y); }), where = site > 0 ? c.splice(site, 1)[0].replace(/^[^:]*:\s*/, "") : "", rest = c.slice(1), tail = ""; var HOUR = /,\s*(?:à )?\d{1,2}\s*[:h]\s*\d{0,2}\s*$/i; while(TAIL.test(c[0]) || HOUR.test(c[0])) c[0] = c[0].replace(HOUR, "").replace(TAIL, function(w) { tail += " |" + w.replace(/^,/, ""); return ""; });
    var day = rest.find(readMoment), t = day && moment(day), kinds = norm(rest.filter(function(y) { return y === day || y.length < 45; }).join(" | ") + tail);
    if(!c[0] || !t) return null;
    c[0] = c[0].replace(/,? (?:car(?![a-zà-ÿ])|parce qu(?:e |')|pour éviter|afin d(?:e |')).*$/i, "");
    var says = rest.filter(function(y) { return y !== day && !/^(un peu|nettement|beaucoup|avant|rendez|simple|effort|(heure )?(souple|stricte)|\d|$)/.test(norm(y)) && !none(y); });
    var miss = says.find(function(y) { return /^(je|me|mon|ma|mes|tu|te|ton|ta|tes|[jmt]'\w+)\b/.test(norm(y)); }) || says[says.length - 1], fixed = !/avant/.test(norm(day)) && (/rendez|exactement|\bvers j\b|\bsouple\b/.test(kinds) || mixed && !/avant/.test(kinds)); // une heure nue, parmi des « avant », est un rendez-vous
    var d = {id: "d" + i, what: c[0], q: "@ a-t-~il " + (fixed ? "pris part à ceci : " : "fait ceci en entier, pas seulement un petit morceau : ") + c[0] + " ?", miss: [miss ? you(miss) : "Manqué : " + c[0], -weight(rest.filter(function(y) { return /^(un peu|nettement|beaucoup)/.test(norm(y)); })[0])]};
    if(where && !none(where)) d.where = where;
    if(/vers (?:le|son|mon) but/.test(kinds)) d.goal = true;
    if(fixed) { d.at = t; d.lead = 30; if(softIn(kinds)) d.soft = true; if(/(^|[|,] ?)effort/.test(kinds)) { d.big = true; d.mark = "effort"; } } else d.due = t;
    return d;
  }).filter(Boolean).slice(0, 8);

  var lines = all("joie").slice(0, 1).map(function(x) { return {key: "joy", what: you(x), w: 7, life: "hold", fixed: true}; })
    .concat(all("souci").slice(0, 2).map(function(x, i) { return {key: "worry" + i, what: you(x), w: -3, life: "fade"}; })), hidden = {};
  var secret = cells(one("secret")); if(secret[2]) secret[2] = secret[2].replace(/^(?:à la |à l'|aux |au |à )/i, "");
  if(secret.length >= 3 && !none(secret[0])) {
    hidden.secret = secret[2] + " ignore ceci : " + secret[1];
    lines.push({key: "secret", what: you(secret[0]), w: -3, life: "hold", sure: true, q: "Dans la scène, ceci est-il appris par " + secret[2] + " : " + secret[1] + " ?", then: {hide: {secret: ""}, add: [{key: "told", what: "Mon secret n'en est plus un", w: 3, life: "fade"}]}});
  }

  var part = cells(one("corps")), says = (v.constats ? cells(one("constats")) : all("constat").map(dot)).filter(Boolean).slice(0, 4), pain = cells(one("douleur")), body = null;
  if(!none(part[0]) && pain[0]) {
    says = says.concat(["Rien de grave.", "Il faut y faire attention.", "C'est sérieux : trois jours de repos.", "C'est grave : deux semaines de repos."].slice(says.length));
    body = {of: part[0], expert: none(part[1]) ? "quelqu'un qui s'y connaît" : part[1], scale: "0 pas du tout, 1 un peu, 2 nettement, 3 à l'extrême" + (none(part[2]) ? "" : " (ce qui l'aggrave : " + part[2] + ")"),
      levels: [{p: 45, exam: says[0]}, {p: 30, exam: says[1], care: {what: "prendre soin de moi : " + part[0].replace(/^(son|sa|ses) /, function(x) { return {"son ": "mon ", "sa ": "ma ", "ses ": "mes "}[x]; }), q: "@ a-t-~il pris soin de " + part[0] + " ?", miss: ["Je ne me suis pas soigné~e", -3]}}, {p: 20, exam: says[2], rest: 3}, {p: 5, exam: says[3], rest: 14}],
      risk: [[0, 2, 8], [2, 15, 35], [5, 30, 60], [10, 50, 80]], calm: you(pain[0]), bad: you(pain[1] || pain[0]), worse: "cela s'aggrave nettement, pour " + part[0],
      healed: {drop: ["body"], add: [{key: "healed", what: you(pain[2] || "Je vais mieux"), w: 7, life: "fade"}]}};
    lines.push({key: "body", what: body.calm, w: -3, life: "hold"});
  }
  var events = all("evenement").map(function(x, i) {
    var c = cells(x), t = moment(c[0]);
    if(!t || !c[1]) return null;
    var e = {id: "e" + i, at: t, yes: {text: c[1] + "."}};
    if(!none(c[2])) { e.need = 10; e.no = {text: c[2] + "."}; if(!none(c[3])) e.no.add = [{key: "e" + i, what: you(c[3]), w: -7, life: "fade"}]; }
    return e;
  }).filter(Boolean).slice(0, 3);

  var skip = (one("exclure").match(/\d+/g) || []).map(function(n) { return (TRAITS[n - 1] || {}).id; }).filter(Boolean).slice(0, 4);
  var meal = [8, 13, 20].find(function(h) { return h * 60 > h0 * 60 + m0 + 60; }), bedAt = one("coucher").match(/(\d{1,2})\s*[h:]\s*(\d{2})?/), bed = bedAt && Number(bedAt[1]) < 24 ? [Number(bedAt[1]), Math.min(59, Number(bedAt[2] || 0))] : null, late = h0 >= 21 || h0 < 5;
  var life = {id: id, name: name, full: full, she: she, who: dot(one("metier")).replace(/^[A-ZÉÈÀ](?=[a-zé])/, function(x) { return x.toLowerCase(); }), year: year, month: month, start: stamp(day, h0, m0), place: dot(one("lieu", "chez moi")), about: one("histoire"), aim: dot(one("but")), odd: one("manie"), talk: one("langage"),
    traits: one("traits").split(/[,;|]| et /).map(function(x) { return dot(x.trim()).toLowerCase(); }).filter(Boolean).slice(0, 4), never: skip, laws: all("regle").slice(0, 4), things: all("objet").map(function(x) { var c = cells(x), state = c.slice(1).filter(function(y) { return !none(y); }).join(", ").replace(/[()]/g, ""); return c[0] + (state ? " (" + state.charAt(0).toLowerCase() + state.slice(1) + ")" : ""); }).slice(0, 8),
    people: all("personne").map(function(x) { var c = cells(x), m = c[0].match(/^([^,(]+)[,(]\s*(.+)$/), rest = (m ? [m[2].replace(/\)$/, "")] : []).concat(c.slice(1));
      if(rest.length === 1 && /;/.test(rest[0])) { var cut = rest[0].lastIndexOf(";"); rest = [rest[0].slice(0, cut).trim(), rest[0].slice(cut + 1).trim()]; }
      if(m && norm(m[1]) === norm(name) && rest.length > 1) { var kin = m[2].replace(/\)$/, "").trim(); m = [0, kin.charAt(0).toUpperCase() + kin.slice(1)]; rest = rest.slice(1); }
      var p = {name: (m ? m[1] : c[0]).trim(), about: rest[0] || "une connaissance"}; if(!none(rest[1]) && !/^(ce que le heros ignore|un fait precis que)/.test(norm(rest[1]))) p.truth = rest[1];
      // L'IA range parfois le secret avec le reste, que le joueur lit.
      p.about = p.about.replace(/\s*;\s*rien\s*$/i, "");
      var own = p.about.split(/\s*;\s*/), left = /^(ce que le heros ignore|un fait precis que)/.test(norm(rest[1])), dark = own.filter(function(y, i) { return i > 0 && /^(?:qu')?(?:il|elle|et)? ?(?:lui|leur) cache (?:que?\b|qu'|son |sa |ses |un |une |le |la |l')/.test(norm(y)) || i > 0 && left && i === own.length - 1 && !/\b(pense|voit|veut|trouve|admire|aime|prete|donne|depend|menace)\b/.test(norm(y)) || i > 0 && !/(?<!sans )\blui\b/.test(norm(y)) && /\b(secrete?ment|en secret|en cachette|cache|sans (le |lui |l')\w+)\b/.test(norm(y)); });
      if(dark.length) { p.about = own.filter(function(y) { return dark.indexOf(y) < 0; }).join(" ; "); p.truth = [p.truth].concat(dark.filter(function(y) { return !p.truth || norm(y).indexOf(norm(p.truth)) < 0; })).filter(Boolean).join(" ; "); }
      // « ma mère, Nadia » : le lien dit par le joueur reste écrit, sinon personne ne la reconnaît quand il écrit « ma mère ».
      var tie = kinIn(one("phrase"), name).find(function(y) { return named(y.name, p.name); }), word = tie && norm(tie.rel).replace(/œ/g, "oe").split(" du heros")[0].split(" ").pop();
      if(tie && norm(p.about).replace(/œ/g, "oe").split(/[,;]/).slice(0, 3).join(",").indexOf(word) < 0) p.about = /^\d+ ans/.test(p.about) ? p.about.replace(/^(\d+ ans),?\s*/, "$1, " + tie.rel + ", ").replace(/, $/, "") : tie.rel + ", " + p.about;
      return p; }).filter(function(p) { return p.name && norm(p.name) !== norm(name); }).slice(0, 7),
    skills: all("savoir").map(function(x) { var c = cells(x), n = norm(c.slice(1).join(" ")); return none(c[0]) ? null : {name: short(c[0].replace(/^(?:le |la |les |l'|un |une )/i, "").toLowerCase(), 40), xp: /tres bon|excellen|expert/.test(n) ? 36 : /\bbon/.test(n) ? 16 : /debut/.test(n) ? 2 : 6}; }).filter(function(x, i, a) { return x && a.findIndex(function(y) { return y && norm(y.name) === norm(x.name); }) === i; }).slice(0, 4),
    lengths: one("durees"), nuisances: all("gene").map(function(x) { return dot(x.replace(/[\s|]+$/, "")); }).slice(0, 10), pleasures: all("plaisir").map(function(x) { return dot(x.replace(/[\s|]+$/, "")); }).slice(0, 10), lines: lines, hidden: hidden, duties: duties,
    eat: meal ? stamp(day, meal, 0) : stamp(day + 1, 8, 0), sleep: bed ? stamp(day + (bed[0] * 60 + bed[1] > h0 * 60 + m0 + 60 ? 0 : 1), bed[0], bed[1]) : late ? stamp(day + 1, 9, 0) : stamp(day, 23, 0), bed: bed, marks: [], body: body, events: events, follows: follows.map(function(x) { return readFollow(x, full); }).filter(Boolean).slice(0, MAXF), own: all("cache").map(function(x, i) { return ownTrait(cells(x), "own" + (i || "")); }).filter(Boolean).slice(0, 12), draw: Math.max(0, Math.min(MAXT, Number((one("tirage").match(/\d/) || [1])[0]))), kit: kept.filter(function(l) { return KITKEYS.test(norm(l.split(" :")[0])); }).join("\n"), map: kept.filter(function(l) { return MAPKEYS.test(norm(l.split(" :")[0])); }).join("\n"), souls: kept.filter(function(l) { return SOULKEYS.test(norm(l.split(" :")[0])); }).join("\n"), pasts: kept.filter(function(l) { return norm(l.split(" :")[0]) === "passe"; }).join("\n"), purse: kept.filter(function(l) { return PURSEKEYS.test(norm(l.split(" :")[0])); }).join("\n"), spots: kept.filter(function(l) { return SPOTKEYS.test(norm(l.split(" :")[0])); }).join("\n"), clim: kept.filter(function(l) { return CLIMKEYS.test(norm(l.split(" :")[0])); }).join("\n"), sites: kept.filter(function(l) { return SITEKEYS.test(norm(l.split(" :")[0])); }).join("\n"), phrase: one("phrase") || "", opening: opening || "", source: kept.join("\n")};
  if(!life.nuisances.length) life.nuisances = ["un petit bruit agaçant"];
  if(!life.pleasures.length) life.pleasures = ["un moment de silence"];
  var missing = [];
  if(!name) missing.push("PRÉNOM"); if(!life.who) missing.push("MÉTIER"); if(!life.aim) missing.push("BUT"); if(!life.traits.length) missing.push("TRAITS");
  if(life.people.length < 2) missing.push("deux PERSONNE"); if(life.things.length < 2) missing.push("deux OBJET"); if(duties.length < 2) missing.push("deux ATTENTE avec leur moment"); if(!opening) missing.push("le début du récit");
  return {life: life, missing: missing};
}
// hide : {n, names}, les traits cachés demandés.
async function makeLife(phrase, id, say, hide) {
  var source = "", made, inside = askedTraits(phrase); hide = hide || {n: 1, names: []};
  if(inside) { hide = inside; phrase = inside.rest || "Une vie ordinaire"; }
  for(var i = 0; i < PARTS.length; i++) {
    var kin = kinIn(phrase, ((source.match(/^PRÉNOM : (.+)$/m) || [])[1] || "").trim()), part = withKin(PARTS[i], kin), text = "", good = false, spare = "";
    for(var go = 0; go < 2 && !good; go++) {
      say("J'imagine " + part.name + (go ? ", encore une fois" : "") + "… (" + (i + 1) + " sur 5)");
      var raw = await ask(lifePrompts(phrase, source, part)); text = readLife(id, raw, "").life.source;
      // L'IA recopie parfois ce qui est déjà décidé : seules comptent les lignes de cette partie.
      var mine = part.lines.map(function(l) { return norm(l.split(" :")[0]); });
      text = text.split("\n").filter(function(l) { return mine.indexOf(norm(l.split(" :")[0]).replace(/^constat$/, "constats")) >= 0; }).join("\n");
      var keys = text.split("\n").map(function(l) { return norm(l.split(" :")[0]); });
      good = part.need.every(function(k) { var at = keys.indexOf(k); if(at < 0) return false; keys.splice(at, 1); return true; });
      if(i === 2 && good) { var seen = readLife(id, text, "").life; good = seen.duties.length >= 2 && (go > 0 || seen.follows.every(function(f) { return f.whole; })); }
      if(good && !go && looped(raw)) { spare = text; good = false; } // une fiche qui boucle a perdu ses dernières lignes : on redemande
    }
    if(!good && spare) { text = spare; good = true; }
    if(part.need.indexOf("personne") >= 0) text = kin.filter(function(x) { return !(text.match(/^PERSONNE.*$/gm) || []).some(function(l) { return named(x.name, l.split("|")[0]); }); }).map(function(x) { return "PERSONNE : " + x.name + " | " + x.rel + " | rien\n"; }).join("") + text;
    source += (source ? "\n" : "") + text;
    if(!good) { var e = new Error("l'IA n'a pas rempli la partie « " + part.name + " »"); e.source = source; throw e; }
  }
  source += "\nPHRASE : " + short(phrase.replace(/[|{}[\]<>*#@~]/g, " ").replace(/\s+/g, " ").trim(), 400);
  made = readLife(id, source, "").life;
  say("J'imagine tes journées, ton argent et le caractère de chacun… (4 sur 5)");
  // Sans garde-robe, la vie se joue quand même : un bouton permet de la demander plus tard. Sans carte lisible, l'app en écrit une ordinaire.
  var numbered = []; made.duties.forEach(function(d) { numbered[d.id.slice(1)] = d; }); numbered = Array.from(numbered, function(d) { return d || {what: "rien"}; });
  var about = "HÉROS : " + made.full + ", " + made.who + ". " + made.about + " Traits visibles : " + made.traits.join(", ") + ". PERSONNES : " + made.people.map(function(x) { return x.name + ", " + x.about; }).join(" ; ");
  var secret = hide.n ? describeTraits(hide.names, about, made.people, made.traits).catch(function(e) { console.error(e); return hide.names.map(function(x) { return "CACHÉ : " + (stockTrait(x) ? x : plainTrait(x)); }); }) : Promise.resolve([]);
  var others = moreFollows(phrase, made.follows.map(function(f) { return f.name; })).catch(function(e) { console.error(e); return ""; });
  var extra = await Promise.all([makeKit(made, made.things), makeMap(made, numbered).catch(function(e) { console.error(e); return plainMap(made, made.place); }), makeSouls(made, made.people), makePurse(made), makePasts(made, made.people)].map(function(x) { return x.catch(function(e) { console.error(e); return ""; }); }));
  if(extra[1]) {
    var spots = readMap(extra[1]).places; extra[1] = await addWeek(made, extra[1]); var week = extra[1].split("\n").filter(function(l) { return /^HABITUEL/.test(l); }).join("\n");
    extra = extra.concat(await Promise.all([makePresence(made, spots, source + (week ? "\n" + week : "")), makeClim(made, spots), makeSites(made, spots)].map(function(x) { return x.catch(function(e) { console.error(e); return ""; }); })));
  }
  say("Je remplis ton armoire… (4 sur 5)"); // après l'argent : une armoire coûte ce que ses moyens permettent
  if(extra[0]) extra.push(await closetFor(made, extra[0], extra[3]).catch(function(e) { console.error(e); return ""; }));
  if(made.follows.length < MAXF) extra.push(await others);
  extra.push(["TIRAGE : " + hide.n].concat(await secret).join("\n"));
  if(extra.some(Boolean)) { source += "\n" + extra.filter(Boolean).join("\n"); made = readLife(id, source, "").life; }
  say("J'écris le début… (5 sur 5)");
  made = readLife(id, source, await tellOpening(made));
  if(made.missing.length) { var err = new Error("il manque " + made.missing.join(", ")); err.source = source; throw err; }
  return made.life;
}

// ───── Sauvegarde et rapport ─────
function save() { if(auto || game.blank) return; try { localStorage.setItem(SAVE + game.life, JSON.stringify(game)); localStorage.setItem(SAVE, game.life); } catch(e) { console.error(e); } }
function ok0(x) { return typeof x === "number" && isFinite(x); }
// Une partie commencée avant une nouveauté reçoit ce qui lui manque.
function upgrade(g) {
  if(g.look && g.look.body) { var bd = g.look.body; ["cm", "kg"].forEach(function(k) { if(!(ok0(bd[k]) && bd[k] > 0)) delete bd[k]; }); guessKg(bd); }
  if(!g.bonds) Object.assign(g, {goal: 0, need: 5 + die(4), steps: [], won: false, aim: "", memory: "", bonds: {}, news: [], renewed: g.t - DAY, late: false});
  if(Array.isArray(g.kit)) splitKit(g);
  ["follows", "habits", "traits", "folk", "more", "own"].forEach(function(k) { g[k] = g[k] || []; }); g.ties = g.ties || {}; g.souls = g.souls || {}; g.pasts = cleanPasts(g.pasts); g.feel = cleanFeel(g.feel); cleanSelf(g); if(g.metAt === undefined) g.metAt = g.t - DAY; if(g.map === undefined) g.map = null; if(!g.purse) g.purse = null; if(!g.job) g.job = null; if(!g.sites || !g.sites.by || !Array.isArray(g.sites.gear)) g.sites = null; g.hazes = (Array.isArray(g.hazes) ? g.hazes : []).filter(function(h) { return h && typeof h.name === "string" && Array.isArray(h.fx) && h.fx.every(function(k) { return EFFECTS[k]; }) && [h.on, h.end, h.force].every(ok0); });
  var f = g.form, ok = function(x) { return typeof x === "number" && isFinite(x); }; if(!f || !ok(f.at) || !ok(f.days) || !ok(f.ate) || ![f.now, f.usual].every(function(a) { return Array.isArray(a) && a.length === 2 && a.every(ok); }) || ![f.sum, f.level].every(function(o) { return o && Object.keys(FORM).every(function(k) { return ok(o[k]); }); })) g.form = null; else f.news = short(String(f.news || ""), 60);
  g.skills = (Array.isArray(g.skills) ? g.skills : []).filter(function(x) { return x && typeof x.name === "string" && x.name && /^[a-z]+\d+$/.test(x.id) && ok(x.xp) && ok(x.last) && ok(x.day) && ok(x.today); }).slice(0, MAXS); if(g.purse) g.purse.asks = (Array.isArray(g.purse.asks) ? g.purse.asks : []).filter(function(x) { return x && typeof x.who === "string" && ok(x.t); }).slice(-8); if(g.purse) g.purse.due = (Array.isArray(g.purse.due) ? g.purse.due : []).filter(function(x) { return x && typeof x.who === "string" && ok(x.sum) && ok(x.t); });
  return g;
}
function load(id) {
  try {
    var g = JSON.parse(localStorage.getItem(SAVE + (id || localStorage.getItem(SAVE))));
    if(!g || g.v !== 6 || !L(g) || g.trait === undefined || !Array.isArray(g.lines)) return null;
    if(L(g).body && !g.body) g.body = {g: 0, known: false, cared: false};
    return upgrade(g);
  } catch(e) { console.error(e); return null; }
}
// Une partie dans un fichier : la fiche de la vie et tout ce qui a été vécu.
function toFile(g, bare) { var life = L(g); return JSON.stringify({jeu: "partie", version: VERSION, vie: life.source ? {id: life.id, source: life.source, opening: life.opening} : {id: life.id}, partie: Object.assign({}, g, {last: null}), listes: bare ? undefined : LISTS}); }
// Un fichier vient d'ailleurs : tout est vérifié avant de toucher à quoi que ce soit.
function fromFile(text) {
  var x, no = function(why) { throw new Error(why); };
  try { x = JSON.parse(text); } catch(e) { no("ce n'est pas un fichier de partie"); }
  if(!x || x.jeu !== "partie" || !x.vie || !x.partie) no("ce n'est pas un fichier de partie");
  var g = upgrade(x.partie), id = String(x.vie.id), life;
  if(!/^[a-z0-9]{1,30}$/i.test(id)) no("la vie du fichier est abîmée");
  if(x.vie.source) { var made = readLife(id, String(x.vie.source), String(x.vie.opening || "")); if(made.missing.length) no("la fiche est incomplète : " + made.missing.join(", ")); life = made.life; }
  else life = LIVES.find(function(y) { return y.id === id && !y.source; }) || no("cette vie n'existe pas ici");
  if(g.v !== 6) no("cette partie vient d'une version trop différente");
  var list = function(k) { return Array.isArray(g[k]); }, num = function(n) { return typeof n === "number" && isFinite(n); };
  if(g.life !== id || !num(g.t) || !["lines", "duties", "story", "turns", "things", "follows", "events", "folk", "habits", "traits", "steps", "news", "past"].every(list) || g.trait === undefined || !list("own") || !list("more") || traitsOf(g).length > MAXT
    || !g.own.every(function(x) { return x && /^a\d+$/.test(x.id) && [x.name, x.cause, x.occasion].concat(x.acts).every(function(y) { return typeof y === "string"; }) && Array.isArray(x.acts) && x.hit && typeof x.hit.q === "string" && x.ease && typeof x.ease.q === "string"; })
    || !traitsOf(g).every(function(t) { var is = function(id) { return TRAITS.concat(life.own || [], g.own).some(function(x) { return x.id === id; }); }; return t && is(t.id) && /^trait\d*$/.test(traitKey(t)) && Array.isArray(t.hits) && (!t.pool || Array.isArray(t.pool) && t.pool.every(is)); })
    || !g.lines.every(function(l) { return l && typeof l.key === "string" && typeof l.what === "string" && num(l.w) && num(l.t); }) || !g.follows.every(function(f) { return /^s\d+$/.test(f.id) && num(f.level) && Array.isArray(f.levels); })
    || !g.story.every(function(y) { return y && typeof y.text === "string"; }) || !g.duties.every(function(d) { return d && typeof d.what === "string"; }) || !g.folk.every(function(y) { return y && typeof y.name === "string" && typeof y.about === "string"; })
    || !Object.keys(g.souls).every(function(n) { var y = g.souls[n]; return y && Array.isArray(y.traits) && y.traits.every(function(t) { return t && typeof t.name === "string" && (!t.pool || Array.isArray(t.pool) && t.pool.every(function(z) { return typeof z === "string"; })); }) && Array.isArray(y.clues) && y.clues.every(function(c) { return c && typeof c.trait === "string" && typeof c.text === "string"; }); })
    || !Object.keys(g.ties).every(function(n) { return num(g.ties[n].w) && Array.isArray(g.ties[n].log); })) no("la partie du fichier est abîmée");
  traitsOf(g).forEach(function(t) { t.choices = null; }); g.last = null;
  if(g.kit && !(Array.isArray(g.kit) && g.look && Array.isArray(g.look.spots) && Array.isArray(g.look.marks) && Array.isArray(g.look.cares) && g.look.body && Array.isArray(g.outfits) && Array.isArray(g.please) && g.tastes && g.clues && g.kit.every(function(x) { return x && typeof x.label === "string" && /^(worn|hand|pocket|bag|home|away)$/.test(x.at) && num(x.kg) && (!x.wear || num(x.layer) && num(x.feel) && num(x.since) && [x.zones, x.looks, x.stops].every(Array.isArray)); }))) no("les affaires du fichier sont abîmées");
  if(g.map && !(Array.isArray(g.map.places) && g.map.places.length && Array.isArray(g.map.rounds) && typeof g.map.here === "string" && g.map.places.every(function(y) { return y && typeof y.name === "string" && num(y.min) && (!y.open || Array.isArray(y.open) && y.open.every(num)); }) && g.map.rounds.every(function(y) { return y && typeof y.what === "string" && num(y.from) && num(y.to) && (!y.days || Array.isArray(y.days)); }) && (!g.map.rush || Array.isArray(g.map.rush.spans) && g.map.rush.spans.every(Array.isArray)))) no("la carte du fichier est abîmée");
  if(g.purse && !(typeof g.purse.unit === "string" && num(g.purse.cash) && num(g.purse.saved) && ["gains", "costs", "debts", "log"].every(function(k) { return Array.isArray(g.purse[k]); }) && g.purse.gains.concat(g.purse.costs).every(function(y) { return y && typeof y.what === "string" && num(y.sum) && typeof y.every === "string" && (y.next === null && y.every === "travail" || num(y.next)); }) && g.purse.debts.every(function(y) { return y && typeof y.who === "string" && num(y.sum) && (!y.due || num(y.due)); }) && g.purse.log.every(function(y) { return y && num(y.t) && num(y.sum) && typeof y.what === "string"; }))
    || g.job && !(typeof g.job.what === "string" && num(g.job.w) && Array.isArray(g.job.log))) no("l'argent ou le métier du fichier est abîmé");
  return {life: life, game: g, lists: cleanLists(x.listes)};
}
// Les chiffres d'une partie, d'un coup d'œil.
function tally(g) {
  var count = function(f) { var c = {}; g.turns.forEach(function(x) { [].concat(f(x)).forEach(function(k) { if(k) c[k] = (c[k] || 0) + 1; }); }); return Object.keys(c).map(function(k) { return k + " " + c[k]; }).join(", ") || "aucun"; };
  var time = g.turns.map(function(x) { return x.seconds.reduce(function(a, b) { return a + b; }, 0); });
  return "BILAN. Difficulté : " + count(function(x) { return x.plan.hard; }) + ". Dés : " + count(function(x) { return x.plan.roll ? x.plan.result : ""; }) + ". Air : " + count(function(x) { return x.plan.air; })
    + ". Réponses écartées : " + count(function(x) { return (x.answers || []).map(function(a) { return a.why; }); }) + ". Relevés manqués : " + g.turns.filter(function(x) { return x.error; }).length + ". Lectures ratées : " + g.turns.filter(function(x) { return !x.plan.read; }).length
    + ". Secondes par tour : " + (time.length ? Math.round(time.reduce(function(a, b) { return a + b; }, 0) / time.length) + " en moyenne, " + Math.max.apply(null, time) + " au plus" : "aucune") + ".";
}
function customs() { return LIVES.filter(function(x) { return x.source; }); }
function saveLives() { try { localStorage.setItem(SAVE + "vies", JSON.stringify(customs().map(function(x) { return {id: x.id, source: x.source, opening: x.opening}; }))); } catch(e) { console.error(e); } }
function loadLives() { try { (JSON.parse(localStorage.getItem(SAVE + "vies")) || []).forEach(function(x) { var made = readLife(x.id, x.source, x.opening); if(!made.missing.length) LIVES.push(made.life); }); } catch(e) { console.error(e); } }
function report(g, all) {
  var out = ["VERSION : " + VERSION + (g.app === VERSION ? "" : ", partie commencée en " + (g.app || "version sans numéro")) + ".", "PARTIE : " + L(g).full + ", " + g.turns.length + " tours, jusqu'au " + when(g.t) + ". Moral " + mood(g) + ".",
    traitsOf(g).map(function(t) { return "Trait caché : " + (t.known ? "trouvé, " + traitName(g, t) : all ? traitName(g, t) : "pas encore trouvé") + ". Fois touché : " + t.hits.length + ", fois nourri : " + (t.goods || 0) + ", occasions tentées : " + (t.asked || 0) + (t.added ? ". Ajouté en jeu, parmi : " + t.added : "") + "."; }).concat(traitsOf(g).length ? [] : "Aucun trait caché.").join("\n") + " Essais : " + ((g.guesses || []).join(", ") || "aucun") + "."];
  if(all && L(g).source) out.push("FICHE", L(g).source, "DÉBUT", L(g).opening);
  if(g.turns.length) out.push(tally(g));
  var said = function(n) { (g.asides || []).forEach(function(a) { if(a.after === n) out.push("", "(sans tour) > " + a.text, "Le jeu répond : " + a.answer); }); };
  if(all && g.body) out.push("Gravité réelle, " + L(g).body.of + " : " + g.body.g + " sur " + (L(g).body.levels.length - 1) + ".");
  if((g.skills || []).length) out.push("Savoir-faire : " + g.skills.map(function(x) { return (x.born ? skillText(g, x) : x.name + " (en germe)") + " " + x.xp.toFixed(1); }).join(" ; ") + ".");
  if(asksOf(g).length) out.push("Demandes d'argent : " + asksOf(g).map(askNote.bind(null, g)).join(" ; ") + ".");
  if(g.purse && (g.purse.due || []).length) out.push("Argent promis : " + g.purse.due.map(function(x) { return coins(g, x.sum) + ", " + x.who + ", " + when(x.t); }).join(" ; ") + ".");
  if(g.form) out.push("Corps : " + Object.keys(FORM).map(function(k) { return k + " cran " + g.form.level[k] + " (" + g.form.sum[k].toFixed(1) + " sur 6)"; }).join(", ") + ". Nuits comptées : " + g.form.days + ". Heures d'effort d'habitude : " + g.form.usual.map(function(x) { return x.toFixed(1); }).join(" et ") + ".");
  if(g.follows.length) out.push("Suivis : " + g.follows.map(function(f) { return followText(f) + " | degré " + f.level + (f.told ? " | su" : ""); }).join(" ;; "));
  if(trades(g).length) out.push("Semaine : " + weekNote(g).trim(), "Sept jours : " + weekView(g, 7).map(function(x) { return dayOf(x.day + H) + " : " + (x.rows.map(function(y) { return hour(y.at) + " " + y.what; }).join(", ") || "rien"); }).join(" ; ") + ".");
  if(g.map && posts(g).length) out.push("Métier : " + posts(g).map(function(j) { return j.what + ", " + j.w + (j.exam ? ", évaluation " + dayOf(j.exam.day + H) : "") + (j.marks || []).map(function(m) { return ", " + m.what + " " + m.level + " sur 3"; }).join(""); }).join(" ; ") + "." + ((g.offers || []).length ? " Places repérées : " + g.offers.map(offerText.bind(null, g)).join(" ; ") + "." : ""));
  out.push("But : " + aimOf(g) + ". Pas faits : " + g.goal + (all ? " sur " + g.need + ", puis le dernier" : "") + (g.won ? ". ACCOMPLI" : "") + ".");
  if(g.kit) { var see = lookText(g); out.push("On voit : " + see.seen.join(" ; ") + ". Allure : " + (see.words.join(", ") || "neutre") + ".", "Deviné : " + (see.guessed.join(" ; ") || "rien") + ".", "Caché : " + (see.hidden.join(" ; ") || "rien") + ".", "Position : " + fill(L(g), poseNote(g)) + ".", "Charge : " + weight(g).toFixed(1) + " kg sur " + room(g) + ". " + (g.atHome ? "Chez soi." : "Dehors.")); if(all) out.push("GARDE-ROBE", kitText(g), "GOÛTS : " + Object.keys(g.tastes).map(function(n) { return n + " " + g.tastes[n].likes.join("+") + " / pas " + g.tastes[n].no.join(); }).join(" ; ")); }
  if(g.map) { out.push("Ici : " + g.map.here + ". Trajets : " + (g.map.trips || 0) + ". À venir : " + (g.duties.filter(function(d) { return !d.body; }).map(departText.bind(null, g)).join(" ; ") || "rien") + "."); if(all) out.push("LIEUX ET EMPLOI DU TEMPS", mapText(g)); }
  if(g.purse || g.job) out.push("ARGENT ET MÉTIER", purseText(g) || "rien", "Mouvements : " + ((g.purse || {log: []}).log.map(function(x) { return dayOf(x.t) + " " + (x.sum > 0 ? "+" : "−") + coins(g, Math.abs(x.sum)) + " " + x.what; }).join(" ; ") || "aucun") + "." + (g.job ? " Au travail : " + (g.job.out ? "sans place" : jobWord(g.job) + (all ? " (" + g.job.w + ")" : "")) + " ; " + (g.job.log.map(function(x) { return (x.w > 0 ? "+" : "") + x.w + " " + x.what; }).join(" ; ") || "rien à signaler") + "." : ""));
  if(g.clim) out.push("TEMPS : " + climNow(g) + "En cette saison, de " + g.clim.lo + " à " + g.clim.hi + " degrés ; souvent " + g.clim.skies.join(", ") + ". Dedans : " + Object.keys(g.clim.inside).map(function(n) { return n + " " + (g.clim.inside[n] === null ? "dehors" : g.clim.inside[n]); }).join(" ; ") + "." + (g.kit ? " Bien à " + Math.round(easeDeg(g)) + " degrés, habillé ainsi." : ""));
  var st = stateNow(g); if(st || (g.hazes || []).length) out.push((st || "État normal. ") + "Pris : " + ((g.hazes || []).map(function(h) { return h.name + " " + h.force.toFixed(1) + " (" + h.fx.join(", ") + "), jusqu'à " + when(h.end); }).join(" ; ") || "rien") + ".");
  if(g.sites) out.push("ÉTAT DES LIEUX", siteText(g));
  if(g.spots) out.push("QUI EST OÙ : " + folkOf(g).map(function(x) { return x.name + " : " + (spotNote(g, x.name) || "inconnu"); }).join(" ;; ") + ".");
  if(all && Object.keys(g.souls).length) out.push("LES GENS", soulText(g, true), pastText(g), "Le héros a compris : " + (Object.keys(g.souls).map(function(n) { return n + " (" + (g.souls[n].traits.filter(function(t) { return t.known; }).map(function(t) { return t.name; }).join(", ") || "rien") + ")"; }).join(" ; ")) + ".");
  if(g.folk.length) out.push("Rencontres : " + g.folk.map(function(x) { return x.name + ", " + x.about; }).join(" ;; ") + ".");
  if(all && Object.keys(g.feel || {}).length) out.push("Au fond : " + Object.keys(g.feel).map(function(n) { var x = g.feel[n]; return n + " affection " + x.warm + ", confiance " + x.trust + ", estime " + x.esteem + (x.way ? " (" + x.way + ")" : ""); }).join(" ;; ") + ".");
  if(Object.keys(g.ties).length) out.push("Liens : " + Object.keys(g.ties).map(function(n) { var x = g.ties[n]; return n + " " + x.w + " (" + x.log.map(function(y) { return y.what; }).join(" ; ") + ")"; }).join(" ;; ") + ".");
  out.push("Mes filtres : " + selfReport(g, all));
  if(g.traits.length) out.push("Traits ajoutés : " + g.traits.join(", ") + ".");
  if(all && g.habits.length) out.push("Habitudes en germe : " + g.habits.map(function(h) { return h.name + " " + h.n + " fois, seuil " + h.need; }).join(" ; ") + ".");
  if((g.flags || []).length) out.push("Lignes signalées fausses : " + g.flags.join(" ; "));
  var bare = traitsOf(g).every(function(t) { return t.known; });
  said(0);
  g.turns.forEach(function(x) {
    var p = x.plan;
    if(p.air === "nuisance" || p.air === "pleasant") p.shown = p.small.join(" / ");
    out.push("", "## " + x.n + ". " + when(x.at) + (x.redone ? " (refait)" : ""), "> " + x.text,
      "Compris : " + p.stake + " | " + p.hard + " | " + p.min + " min, arrivée " + hour(p.to) + (p.opens ? " | ouvre " + (p.opens.call ? "un appel à " : "la conversation avec ") + p.opens.who : "") + (p.asked ? " | argent demandé à " + p.asked.who + " : " + ({late: "déjà convenu", ahead: "avance", extra: "en plus"}[p.asked.kind]) + (p.asked.sum ? ", " + p.asked.sum : "") : "") + (p.jolt ? " | interrompu " + p.jolt + " min avant la fin" : "") + " | effort " + p.effort + (p.manner ? " | manière : " + p.manner : "") + (p.next ? " | ensuite : " + p.next : "") + (p.skill ? " | savoir-faire : " + p.skill + (p.craft ? p.craft === "sure" ? ", geste sûr" : ", geste hésitant" : "") : "") + (p.part ? " | morceau" : "") + (p.talk ? " | conversation" : "") + (p.miscast ? " | paroles rendues au héros" : "") + (p.later ? " | pour demain" : "") + (p.wait ? " | arrêt au seuil" : "") + (p.will ? " | volonté " + p.will.roll + " contre " + p.will.goal : p.resist ? " | résiste" : "") + (p.burst ? " | LE CORPS LÂCHE" : p.yields ? " | CÈDE" : "") + (p.body ? " | réaction du corps" : "") + (p.habit ? " | habitude : " + p.habit : "") + (p.gesture ? " | geste : " + p.gesture : "") + (p.hinder ? " | gêné par " + fill(L(g), p.hinder) : "") + (p.full ? " | mains prises : " + p.full : "") + (p.slip ? " | glisse : " + p.slip : "") + (p.fit ? " | tenue " + (p.fit > 0 ? "idéale" : "déplacée") + (p.fitWhy ? " (" + p.fitWhy + ")" : "") : "") + (p.look ? " | regard de " + p.look : "") + (p.show && (all || !p.show.shame) ? " | se montre : " + p.show.name + (all ? ", " + p.show.trait : "") : "") + (p.prep ? " | préparation : " + prepMinutes(p.prep) + " min" : "") + (p.trip ? " | trajet : " + p.trip.to + ", " + p.trip.min + " min" + (p.trip.way ? " " + p.trip.way : "") + (p.trip.crowd ? ", foule" : "") + (p.trip.cut ? ", interrompu" : "") : "") + (p.clime ? " | dehors " + p.clime.sky + " " + p.clime.deg + "°, ici " + p.clime.here + "°" + (p.clime.way || p.clime.at ? ", ressenti " + (p.clime.way || 0) + "/" + p.clime.at : "") + (p.clime.wet ? ", mouillé" : "") : "") + (p.rise ? " | se relever : " + p.rise.roll + " pour " + p.rise.goal + (p.rise.ok ? "" : ", n'y arrive pas") : "") + (p.out ? " | en plein air" : "") + (p.don && p.don.length ? " | prend en sortant : " + p.don.join(", ") : "") + (p.doff && p.doff.length ? " | sort sans : " + p.doff.join(", ") : "") + (p.trip && p.trip.after ? " | part à la fin" : "") + (p.absent ? " | absent : " + p.absent : "") + (p.deeds ? " | linge : " + Object.keys(p.deeds).filter(function(k) { return p.deeds[k].length; }).map(function(k) { return k + " " + p.deeds[k].join(", "); }).join(" ; ") + (p.sale ? ", offre " + p.sale : "") : "") + (p.invite ? " | invite " + p.invite.who + (p.invite.no ? ", refus" : ", " + when(p.invite.at)) : "") + (p.ghosts ? " | présence impossible : " + p.ghosts.names.join(", ") + (p.ghosts.fixed ? ", récit corrigé" : ", non corrigé") : "") + (p.shut ? " | fermé" : "") + (p.price && g.purse ? " | prix " + coins(g, p.price) + (p.short ? ", trop cher" : "") : "") + (p.harsh ? " | veut blesser " + p.harsh : "") + (p.tardy ? " | retard " + p.tardy.min + " min" : "") + (p.home === undefined ? "" : p.home ? " | chez soi" : " | dehors") + (p.read ? "" : " | LECTURE RATÉE") + (p.roll ? " | dé " + p.roll + " contre " + p.goal : "") + " | " + p.result + " | air : " + (p.shown || p.air),
      x.told);
    if(x.error) out.push("Relevé manqué : " + x.error);
    (x.answers || []).forEach(function(a) {
      var hide = a.secret && !all && !bare;
      if(a.said !== "non" || a.why) out.push("- " + (hide ? "question secrète" : a.q) + " " + (a.said || "?") + (hide ? "" : " | " + a.who + " | " + a.quote) + (a.why ? " [" + a.why + "]" : ""));
    });
    var shown = x.changes.filter(function(c) { return all || !/^(lien,|à venir)/.test(c) && (bare || !/^trait/.test(c)); });
    out.push("Changé : " + (shown.join(" ; ") || "rien") + ". Moral " + x.mood + ". Secondes : " + x.seconds.join(" + ") + ".");
    said(x.n);
  });
  return out.join("\n");
}
