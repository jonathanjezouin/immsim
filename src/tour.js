"use strict";
FILES.tour = "3.23.0";
// ───── 1. Comprendre ─────
// near : le texte où chercher qui compte en ce moment ; des autres, on ne donne que le lien.
function sheet(g, teller, near) {
  var life = L(g), full = near === undefined ? null : present(g, near).map(function(p) { return p.name; });
  return "HÉROS : " + life.full + ", " + whoNow(g) + ". " + life.about + (life.phrase ? " Posé au départ par le joueur, et toujours respecté : « " + life.phrase + " »." : "") + " But : " + aimOf(g) + (g.won ? " (accompli)" : "") + ". Traits : " + life.traits.concat(g.traits, knownTraits(g)).join(", ") + ". " + life.odd
    + (g.follows.length ? "\nCE QUI TRAVAILLE LE HÉROS : " + g.follows.map(function(f, i) { return (i + 1) + ". " + followNote(f); }).join(" ; ") + "." : "")
    + (g.memory ? "\nDEPUIS LE DÉBUT : " + g.memory : "") + (formNotes(g).length ? "\nSON CORPS A CHANGÉ : " + formNotes(g).join(" ; ") + "." : "") + (g.kit ? kitPrompt(g) : "\nOBJETS : " + g.things.join(" ; ") + ".") + purseNote(g) + skillNote(g) + (lawsOf(life).length ? "\nRÈGLES DU LIEU : " + lawsOf(life).join(" ") : "")
    + "\nPERSONNES :\n" + folkOf(g).map(function(p) {
      if(full && full.indexOf(p.name) < 0) return "- " + p.name + " : " + short(p.about, 60) + "." + (spotNote(g, p.name) ? " Présence : " + spotNote(g, p.name) + "." : "");
      var tie = g.ties[p.name], log = tie ? tie.log.slice(-3) : [];
      return "- " + p.name + " : " + (teller ? plainAbout(p.about).fact : p.about) + "." + (spotNote(g, p.name) ? " Présence : " + spotNote(g, p.name) + "." : "") + soulNote(g, p.name, teller) + (tieWord(g, p.name) ? " En ce moment, " + p.name + " " + tieWord(g, p.name, life.name) + "." : "") + (teller && g.bonds[p.name] ? " Pense maintenant : " + g.bonds[p.name].replace(/\.$/, "") + "." : "")
        + (teller && log.length ? " Ce qu'il y a eu entre eux : " + log.map(function(x) { return x.what + " (" + dayOf(x.t) + ")"; }).join(" ; ") + "." : "") + (teller && p.truth ? " Le héros l'ignore, ne le dis pas à sa place : " + p.truth + "." : ""); }).join("\n");
}
function traitName(g, t) { return fill(L(g), traitOf(g, t).name); }
function openLines(g) { return g.lines.filter(function(l) { return !l.unnamed && Math.abs(lineValue(l, g.t)) >= 1; }).map(function(l) { return l.what; }); }
function storyTail(g, n) {
  var all = g.story.map(function(s) { return s.me ? "> " + s.text + (s.off ? " (cela n'a pas pu se faire)" : "") : s.text; }).join("\n\n");
  return all.length > n ? "…" + all.slice(-n) : all;
}
function soon(g) { return g.duties.filter(function(d) { return !d.body && (d.goal || (d.at || d.due) < g.t + (d.at ? 20 : 72) * H); }).sort(function(a, b) { return !!b.goal - !!a.goal; }).slice(0, 8); }

// La même tâche : le même verbe ou la même chose, deux mots forts en commun.
function sameTask(what, stake) { var w = norm(what).match(/[a-z]{5,}/g) || [], s = norm(stake || "").match(/[a-z]{5,}/g) || []; return w.filter(function(x) { return s.indexOf(x) >= 0; }).length >= Math.min(2, w.length) && w.length > 0; }
function names(d, text) { var said = norm(text); return (norm(d.what).match(/[a-z]{5,}/g) || []).some(function(w) { return said.indexOf(w) >= 0; }); }
function understandPrompt(g, text) {
  var life = L(g), body = life.body;
  var list = soon(g).concat(g.duties.filter(function(d) { return d.body; }));
  return fill(life, "Tu prépares un tour de jeu de rôle, sans rien raconter. Le joueur est la conscience de @ : il écrit ce que @ veut faire ou dire.\n\n") + sheet(g, false, text + "\n" + storyTail(g, 1200))
    + "\n\nMAINTENANT : " + when(g.t) + ". Lieu : " + g.place + ". " + climNow(g) + siteNow(g) + stateNow(g) + "\nEN COURS : " + openLines(g).join(" ; ") + ".\nATTENTES :\n" + list.map(function(d, i) { return (i + 1) + ". " + d.what + (d.at ? ", " + when(d.at) + (d.long ? " à " + hour(d.at + d.long * M) : "") + (d.soft ? " (heure souple)" : "") : "") + (d.where && g.map ? ", ici : " + d.where : ""); }).join("\n")
    + (g.map ? "\nENDROITS : " + fill(L(g), placeList(g)) + "." : "") + siteCodes(g) + whoWhere(g) + "\n\nFIN DU RÉCIT :\n" + storyTail(g, 1800) + (g.intent ? "\n\nDÉJÀ ANNONCÉ PAR LE JOUEUR : " + g.intent.text : "") + "\n\nLE JOUEUR ÉCRIT :\n" + text
    + fill(life, "\n\nRéponds par ces lignes, sans rien d'autre :\n"
    + "TYPE : action, question (le joueur demande un renseignement au jeu, pas à un personnage) ou incompréhensible (seulement si rien dans le texte ne peut être tenté). Un geste absurde mais faisable est une action : retiens ce qui est faisable, ignore les objets que @ n'a pas\n"
    + "DEMANDE : si le texte contient aussi une question posée au jeu lui-même, recopie-la, sinon rien\n"
    + "ENJEU : ce que @ tente, en 3 à 10 mots, à l'infinitif, sans le résultat. Un résultat écrit par le joueur n'est qu'un espoir\n"
    + "DIFFICULTÉ : facile (geste courant, dire quelque chose, avouer, s'excuser, marcher, porter, s'habiller, se soigner, manger, dormir, attendre, se retenir ou résister à une envie, même quand le corps souffre), limite (il faut de l'adresse, ou obtenir quelque chose de quelqu'un : convaincre, plaire, faire rire, cacher, mentir à qui se méfie, ou quand le joueur écrit d'avance la réaction de quelqu'un), dur (un adversaire résiste, ou il y a danger), très dur, ou impossible (le corps, le lieu ou le monde l'interdit)\n"
    + "DURÉE : minutes que cela prend dans l'histoire. Une phrase : 2. Une conversation : 15. " + life.lengths + " Une nuit : 480. Si le joueur donne une durée, la suivre" + (g.map ? ". Ne compte pas le trajet vers un autre endroit, le jeu l'ajoute : s'il ne fait que s'y rendre, 0" : "") + "\n"
    + "MANIÈRE : les mots du joueur qui disent comment @ s'y prend (à fond, prudemment, pour se montrer…), sinon rien\n"
    + "SUITE : ce que le joueur veut faire ensuite, une fois cette action finie, dans ses mots, sinon rien. Les autres lignes ne parlent que de la première action. Mais une parole ou un geste bref suivi d'une occupation ne font qu'une action : ENJEU et DURÉE parlent de l'occupation, SUITE dit rien\n"
    + (body ? "ÉPREUVE : ce que l'action fait subir à " + body.of + " : " + body.scale + "\n"
    + "EXAMEN : oui seulement si " + body.expert + " va sans doute examiner " + body.of + ", sinon non\n" : "")
    + "BLESSE : le nom de la personne que le joueur veut ici humilier, insulter, menacer ou rabaisser, sinon rien. Un désaccord, un refus ou des excuses ne blessent personne\n"
    + (g.purse ? "PRIX : seulement si c'est @ qui paie, prête, rembourse ou achète dans cette action, même à crédit : la somme en chiffres, celle déjà connue ou un prix ordinaire dans ce monde ; sinon 0\n" : "")
    + hazeAsk()
    + "AIDE : aide, gêne ou rien, selon qu'un trait, un objet, ce qui travaille @ ou ce que l'on sait du caractère de la personne en face sert ou dessert cette action\n"
    + "ATTENTE : numéro de l'attente à laquelle @ prend vraiment part dans cette action, même si elle commence plus tard. S'y préparer, s'y rendre, en parler, la confirmer ou la déplacer ne compte pas : 0\n"
    + (g.follows.length ? "RÉSISTE : numéro de ce qui travaille @, puis une barre verticale et les mots du joueur, copiés, où il dit s'en retenir ou y résister ; sinon 0\n"
    + "CÈDE : numéro de ce qui travaille @ si le joueur choisit d'y céder dans cette action, puis une barre verticale et ses mots, copiés ; sinon 0\n"
    + "POSITION : seulement si le joueur prend une décision durable : numéro de ce qui travaille @ | lutte (décide d'arrêter ou de changer), assume (l'accepte), renonce (cesse de lutter) ou cache | les mots du joueur, copiés, qui le disent ; sinon rien. Résister ou ne pas y penser un moment n'est pas une décision\n" : "")
    + "HABITUDE : si cette action est un plaisir ou un soulagement immédiat dont on peut prendre l'habitude jusqu'à en avoir besoin, son nom en 1 à 3 mots, sinon rien. Une parole, un aveu ou un travail n'en est pas une" + (g.habits.length ? ". Déjà vus, à reprendre mot pour mot : " + g.habits.map(function(h) { return h.name; }).join(", ") : "") + "\n"
    + "SAVOIR : le savoir-faire que cette action exerce vraiment et qu'on améliore en pratiquant (un métier, un art, un sport, une langue, une façon de s'y prendre avec les gens), en 1 à 3 mots, sinon rien. Ce que chacun fait sans l'apprendre, marcher, manger, attendre, dire bonjour, n'en est pas un" + ((g.skills || []).length ? ". Déjà connus, à reprendre mot pour mot si l'un convient : " + g.skills.map(function(x) { return x.name; }).join(", ") : "") + "\n"
    + (g.kit ? "GESTE : le geste qui demande le plus au corps dans cette action, un seul de cette liste : " + GESTURES.join(", ") + ", ou rien\n"
    + "MAINS : combien de mains libres il faut pour cette action, sans compter ce que @ tient déjà : 0, 1 ou 2\n"
    + "TENUE : ce que les gens d'ici penseraient de sa tenue et de son allure, à l'endroit, au moment et par le temps de cette action : déplacée, correcte ou idéale. Presque toujours correcte ; idéale ou déplacée seulement si le lieu ou l'occasion exige quelque chose | si ce n'est pas correcte, pourquoi, en moins de huit mots\n"
    + (g.map ? "" : "MAISON : oui si @ est chez ~lui à la fin, sinon non. Une chose RESTÉE AILLEURS ne peut pas servir\n") : "")
    + (g.map ? "ENDROIT : où est @ à la fin : 0 si c'est le même endroit que maintenant (une autre pièce, la rue devant, un couloir ; pousser la porte d'une boutique ou d'un autre bâtiment, même en face, c'est un nouvel endroit), sinon le numéro d'un des ENDROITS si c'est vraiment celui-là, ou le mot nouveau. Si l'action ne peut se faire que dans un autre des ENDROITS (son travail, servir ou toucher quelqu'un qui s'y trouve), c'est cet endroit, même si le joueur ne le dit pas ; appeler, écrire ou penser à quelqu'un ne déplace pas @ | dans les deux cas, le nom de l'endroit où va @, en 1 à 4 mots | si c'est nouveau, ou si le joueur choisit un autre moyen que d'habitude, le moyen et les minutes\n" : "")
    + "LIEU : où est @ à la fin, en 1 à 5 mots").replace(/~lui/g, life.she ? "elle" : "lui");
}
// « avant de fermer la boutique à 17 h », « jusqu'à 17 h » : le joueur dit quand la scène finit, en minutes depuis minuit.
function untilIn(text) {
  var m = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")).replace(/’/g, "'").match(/\b(?:jusqu'a|(?:avant de|puis je|et je) (?:ferme|fermer|partir|pars|rentrer|rentre|finir|finis|quitter|quitte|m'arreter|m'arrete)\b[^.!?;,]{0,35}? (?:a|vers)) (\d{1,2}) ?(?:h|heures?|:)(?: ?(\d{2}))?(?![a-z])/);
  return m && Number(m[1]) < 24 ? Number(m[1]) * 60 + Number(m[2] || 0) : null;
}
// « Je vais en cours », « je prends mon sac et je file au travail » : le joueur part, il n'a encore rien dit de ce qu'il fera là-bas.
function goesOnly(text) {
  var bits = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ").replace(/’/g, "'")).split(/[.!?;,\n]+| et | puis | ensuite | alors /).map(function(x) { return x.replace(/^(?:bon|allez|ok|maintenant|enfin|donc|hop|vite) /, "").trim(); }).filter(Boolean), gone = false;
  return bits.every(function(x) {
    if(/^(bon|allez|ok|maintenant|enfin|voila|hop|vite|(a|vers) \d.*)$/.test(x)) return true;
    var go = x.match(/^(?:je |j')(?:m'en |me |y )?(?:vais|pars|file|fonce|rends|dirige|cours|marche|retourne|mets en route|prends (?:le |la |l'|un |mon |ma )?(?:bus|metro|tram|train|velo|voiture|route|chemin))\b(.*)$/);
    if(go) { gone = true; return !/^ (?:(?:me|te|se|le|la|les|y|en|lui|leur) |[mtsl]')*[a-z]+(?:er|ir|re|oir)\b|^ (?:bien|mal|mieux)\b| pour [a-z' ]*[a-z]+(?:er|ir|re|oir)\b| [a-z]+(?:er|ir|dre|ire|oir) (?:du|des|un|une|le|la|les|mon|ma|mes|l'.*)\b|(?<!\b(?:au|le|la|du|un|une|mon|ma|de|en|chez) )(?<!')\b[a-z]+(?:er|ir)$/.test(go[1]) && !WHOLE.test(x); }
    return /^(?:je |j')?(?:(?:prends|attrape|mets|enfile) (?:mon|ma|mes)|sors|quitte|ferme|descends|monte|traverse|salue)\b/.test(x);
  }) && gone;
}
// Le joueur dit jusqu'où aller : on ne s'arrête pas en chemin.
var WHOLE = /\btoute? (?:la|le|ma|mon|l')\s?(?:matinee|matin|journee|apres-midi|soiree|soir|nuit|cours|seance|service|lecon|duree|reste)\b|\ben entier\b|\bjusqu(?!'a (?:la |ma )?(?:prochaine )?(?:pause|recre))|d'une traite|du debut a la fin|d'un bout a l'autre|\b(?:pendant|durant|encore) (?:\d|une? |deux|trois|quatre|cinq)|(?<!\b(?:a|vers|des|de|pour) )\b\d+ ?(?:h|heures?|min|minutes?)\b/;
function readStance(g, said, text) {
  var c = (said || "").split("|"), n = norm(c[1]), f = g.follows[Number((norm(c[0]).match(/\d/) || [0])[0]) - 1], to = /lutt/.test(n) ? "fight" : /assum/.test(n) ? "assume" : /renonc/.test(n) ? "ignore" : "", hide = /cach/.test(n);
  if(/\b(dor[st]|dormir|couche|coucher)\b/.test(norm(c.slice(2).join(" "))) || to === "ignore" && !/arret|abandon|renonc|laiss|tant pis|cess|fini|\bplus\b|m'en fi|m'en fo/.test(norm(c.slice(2).join(" ")))) return null;
  if(!f || !quoteFound(c.slice(2).join(" "), text) || !(to && to !== f.stance || hide && !f.hidden)) return null;
  return Object.assign({id: f.id, to: to}, hide ? {hide: true} : {});
}
// « Tiens Clara, je t'ai pris un café. » : des mots dits à quelqu'un, même sans guillemets ni tiret.
function aimedAt(g, text) {
  if(/[«"“]|^\s*[—–-]\s/m.test(text) || /^\s*\(/.test(text)) return false; var n = norm(text).replace(/’/g, "'").trim(); if(/^(je|j'|quel\w*|combien|est-ce que je|ou suis|ou est)\b/.test(n) || /^j'/.test(n)) return false;
  var you = /\b(vous|tu|te|toi|ton|ta|tes|votre|vos)\b|\bt'/.test(n), call = folkOf(g).some(function(x) { var f = norm(x.name).split(" ")[0]; return f.length > 2 && new RegExp("^(?:(?:salut|tiens|bonjour|bonsoir|hey|he|dis|dis donc|merci|pardon|non|oui|ok|coucou|allo)[ ,!]+)?" + f.replace(/[^a-z0-9-]/g, ".") + " ?[,!.?]").test(n); });
  return call || you && (present(g, text).length > 0 || around(g).length > 0 && !/\b(peux-tu|tu peux|pouvez-vous|dis-moi|dites-moi|explique|le jeu)\b/.test(n));
}
function parseUnderstanding(g, raw, text) {
  var v = {}, list = soon(g).concat(g.duties.filter(function(d) { return d.body; }));
  dropOwn(raw || "").split("\n").forEach(function(line) {
    var m = line.replace(/\*/g, "").match(/^[-\s]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/);
    if(m && !v[norm(m[1])]) v[norm(m[1])] = m[2].replace(/,? (?:à l'infinitif|en \d+ mots?(?: au plus)?)\s*\.?$/i, "").trim();
  });
  var type = norm(v.type), hard = norm(v.difficulte), num = function(s, min, max, or) { var m = (s || "").match(/\d+/); return m ? Math.max(min, Math.min(max, Number(m[0]))) : or; };
  var duty = list[num(v.attente, 0, 99, 0) - 1], none = function(s) { return !s || /^(rien|aucun|non|0)\b/.test(norm(s)); }, effort = num(v.epreuve, 0, 3, 0);
  // L'IA oublie parfois l'attente : un gros effort dont le joueur emploie le nom, peu avant l'heure, c'est y prendre part.
  // De même pour un pas vers le but, dont l'enjeu reprend les mots.
  if(!duty && num(v.duree, 1, 4320, 10) >= 15) duty = g.duties.find(function(d) { return d.goal && names(d, v.enjeu); });
  // Parler d'un rendez-vous à venir, le confirmer ou le déplacer n'est pas s'y rendre.
  var aloud = (text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ").replace(/^\s*[—–].*$/gm, " "), onlySaid = /[«"“]|^\s*[—–]/m.test(text || "") && (!/[a-zà-ÿ]/i.test(aloud) || TALKS.test(norm(aloud)) || REMOTE.test(norm(aloud)));
  if(duty && duty.at && duty.at > g.t + 5 * M && onlySaid && !REMOTE.test(norm(duty.what)) && !/\b(parl|demand|annonc|dire|discut)/.test(norm(duty.what))) duty = null;
  if(!duty && effort >= 2) duty = g.duties.find(function(d) { return d.big && d.at - g.t < 3 * H && names(d, text); });
  var dest = readDest(g, v.endroit, v.lieu, text || ""), stake = norm(v.enjeu), pure = /^je me rends ici : [^.]+\.?$/i.test((text || "").trim()), lasts = num(v.duree, 0, 4320, 10);
  // Un endroit dont on parle au téléphone, ou cité dans une réplique, n'est pas un départ.
  var spoken = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ").replace(/^\s*[—–].*$/gm, " "));
  if(dest && !pure && !MOVES.test(spoken) && (REMOTE.test(spoken) || placeWords(dest.name).some(function(w) { return w.length > 3 && norm(text).indexOf(w) >= 0; }) && !placeWords(dest.name).some(function(w) { return w.length > 3 && spoken.indexOf(w) >= 0; }))) dest = null;
  // Servir quelqu'un, c'est être là où il est.
  // « Je vais chez Margaux » : chez elle, même si l'IA a donné le numéro de chez soi.
  var ownDoor = dest && (placeNamed(g, dest.name) || {}).home && !/\b(chez (moi|nous)|maison)\b|\brentre\w*\b(?! chez)/.test(spoken);
  if((!dest || ownDoor) && !pure && !/^(question|incomp)/.test(type)) dest = homeTo(g, text) || dest;
  var pull = pure || /^(question|incomp)/.test(type) ? null : pullOf(g, text); if(pull && !dest && !(duty && duty.where)) dest = pull;
  // Une réplique ou un geste bref n'emmène nulle part, sauf si le joueur le dit.
  var far = dest || duty && duty.where && g.map && duty.where !== g.map.here;
  if(far && !(pull && dest && dest.name === pull.name) && !pure && lasts > 0 && lasts <= 5 && !MOVES.test(norm(text)) && !(dest && placeWords(dest.name).some(function(w) { return w.length > 3 && norm(text).indexOf(w) >= 0; })) && !(duty && names(duty, text))) { dest = null; if(duty && duty.where && duty.where !== g.map.here) duty = null; }
  var going = !pure && !/^(question|incomp)/.test(type) && goesOnly(nowOnly(text || "", none(v.suite) ? "" : v.suite));
  if(going && duty && duty.where && g.map && duty.where !== g.map.here && !(dest && (dest.name === duty.where || placeWords(dest.name).some(function(w) { return w.length > 3 && norm(text).indexOf(w) >= 0; })))) dest = {name: duty.where};
  var only = !!dest && !(pull && dest.name === pull.name) && (pure || going || lasts <= 0 || !duty && /^(se rendre|s'y rendre|rentrer|retourner|revenir|partir|marcher|courir|aller (a|au|aux|chez|vers|en|jusqu)\b)/.test(stake) && !/\b(et|pour|puis)\b/.test(stake));
  // L'endroit nommé par le joueur passe avant celui de l'attente.
  var went = !!dest && placeWords(dest.name).some(function(w) { return w.length > 3 && norm(text).indexOf(w) >= 0; });
  if(only) duty = null; // arriver n'est pas encore faire
  var harsh = none(v.blesse) ? "" : (present(g, v.blesse)[0] || {name: ""}).name;
  if(harsh && /^limite/.test(hard) && !/\b(convain|obten|persuad|cach|vol|plai)/.test(stake)) hard = "facile"; // une parole qui blesse sort toute seule
  // Un texte qui agit et qui interroge le jeu : l'action a lieu, la question reçoit sa réponse ensuite.
  var bits = (text || "").match(/[^.!?\n]+[.!?]*/g) || [], asks = bits.filter(function(x) { return /\?/.test(x); }), acts = bits.filter(function(x) { return !/\?/.test(x) && /\b(je|j')/.test(norm(x)) && !/\bje (me demande|voudrais savoir|veux savoir|ne sais (pas|plus))\b/.test(norm(x)); });
  var aimed = aimedAt(g, text || ""); if(aimed && /^(question|incomp)/.test(type)) { type = "action"; v.demande = ""; if(none(v.enjeu)) v.enjeu = short(text, 70); }
  // Une phrase entre guillemets, ou adressée à quelqu'un par son nom, est dite par le héros : ce n'est pas une question au jeu.
  if(/^question/.test(type) && (/^\s*(?:[—–]|[«“"][^»”"]+[»”"]\s*$)/.test(text || "") || folkOf(g).some(function(x) { return norm(text).indexOf(norm(x.name).split(" ")[0] + ",") === 0; }) || TALKS.test(spoken) && /[«“"][^»”"]+[»”"]/.test(text || "") || /\bje (?:lui|leur) demande\b/.test(spoken) || /\bje demande a\b/.test(spoken) && present(g, spoken).length)) { type = "action"; v.demande = ""; if(none(v.enjeu)) v.enjeu = short(text, 70); }
  if(/^question/.test(type) && asks.length && acts.length && !/^(demander|savoir|connaitre|se renseigner|rien)/.test(stake || "rien")) { type = "action"; if(none(v.demande)) v.demande = asks.join(" ").trim(); }
  // « Demain matin, je file chez Solange » : rien de cela n'a lieu maintenant.
  var bare = norm((text || "").replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")), first = bare.trim().split(/[.!?;:,]| et | puis | si | s'| que | qu'| pour | avant /)[0], later = /(?<!\b(?:a|jusqu'a|de) )\b(demain|apres-demain)\b/.test(first) && !/\b(dor[st]|dormir|couche|coucher|jusqu)\b/.test(first) && !/^question/.test(type) && (!!dest || !!far || /\bj(e |')([a-z']+ )?[a-z]+rai\b/.test(bare) || !none(v.prix) && Number(sumIn(v.prix)) > 0);
  // « Je travaille. À 17 h, je pars. » : on part à la fin, pas au début.
  var steps = spoken.split(/[.!?\n]+/).filter(function(x) { return x.trim(); }), lastGo = steps.length - 1; while(lastGo > 0 && !/\b(pars|rentre|quitte|m'en vais|retourne|file|rends|vais|sors)\b/.test(steps[lastGo])) lastGo--;
  var after = !!dest && !only && lasts >= 45 && lastGo > 0 && !steps.slice(0, lastGo).some(function(x) { return placeWords(dest.name).some(function(w) { return w.length > 3 && x.indexOf(w) >= 0; }) || /\bchez moi\b|\bla maison\b/.test(x); });
  var air = later || /^(question|incomp)/.test(type) ? {} : outing(text);
  if(later) { after = false; dest = null; duty = null; only = went = false; hard = "facile"; harsh = ""; v.prix = "0"; v.duree = "2"; v.lieu = ""; v.epreuve = "0"; v.geste = ""; v.savoir = ""; }
  return {
    aimed: aimed, later: later, after: after, out: !dest && !(duty && duty.where && g.map && duty.where !== g.map.here) && (!!air.out || !!g.out && !air.back && num(v.duree, 1, 4320, 10) <= 20 && !duty), back: !!air.back, freshen: /\b(sous-vetements?|culotte|calecon|slip)\b/.test(spoken) && /\b(propres?|change|changer|rechange)\b/.test(spoken), invite: later ? null : inviteOf(g, text || ""), deeds: later ? null : deedsOf(g, nowOnly(text || "", none(v.suite) ? "" : v.suite)), dest: dest, whole: (text || "").length > 200 ? short(text, 700) : "", went: went, only: only, harsh: harsh, price: g.purse && !only && !none(v.prix) ? sumIn(v.prix) || 0 : 0, said: short(text, 200), hurry: /\b((?<=\bje )cours|courir|en courant|sprint\w*|a toute vitesse|me depeche|je file|fonce)\b/.test(norm(text)),
    manner: !none(v.maniere) ? short(v.maniere, 80) : "", ask: none(v.demande) ? "" : short(v.demande, 200), next: none(v.suite) ? "" : short(v.suite, 160),
    type: /^question/.test(type) ? "question" : /^incomp/.test(type) ? "unclear" : "action", read: !!v.difficulte,
    stake: short(v.enjeu, 80), hard: only ? "facile" : /^imposs/.test(hard) ? "impossible" : /^tres/.test(hard) ? "très dur" : /^dur/.test(hard) ? "dur" : /^limite/.test(hard) ? "limite" : "facile",
    min: num(v.duree, 1, 4320, 10), morning: /jusqu[^.!?]{0,25}(matin|demain)|lendemain|toute la nuit/.test(norm(text)), evening: /reste de la journee|toute la journee|jusqu[^.!?]{0,12}soir/.test(norm(nowOnly(text, none(v.suite) ? "" : v.suite))), closing: /jusqu[^.!?]{0,12}(fermeture|fin (du|de mon|de la|de ma) (service|poste|garde|journee))/.test(norm(nowOnly(text, none(v.suite) ? "" : v.suite))), until: later ? null : untilIn(nowOnly(text || "", none(v.suite) ? "" : v.suite)), through: WHOLE.test(norm(nowOnly(text || "", none(v.suite) ? "" : v.suite))), sleep: (duty && duty.id === "sleep") || /\b(dormir|endormir|coucher)\b/.test(norm(v.enjeu)), timed: /\d|heure|minute|sieste|matin|midi|soir/.test(norm(text)), effort: effort, exam: /^oui/.test(norm(v.examen)),
    help: /^aide/.test(norm(v.aide)) ? 1 : /^gene/.test(norm(v.aide)) ? -1 : 0, duty: duty ? duty.id : "", resist: quoteFound((v.resiste || "").split("|").slice(1).join(" "), text) && (g.follows[num(v.resiste, 0, 9, 0) - 1] || {}).id || "", givenSaid: short((v.cede || "").split("|").slice(1).join(" "), 200), given: quoteFound((v.cede || "").split("|").slice(1).join(" "), text) && (g.follows[num(v.cede, 0, 9, 0) - 1] || {}).id || "", stance: readStance(g, v.position, text), habit: none(v.habitude) ? "" : short(norm(v.habitude).replace(/\.$/, ""), 30), place: short((v.lieu || "").replace(/\.$/, ""), 50),
    dose: readDose(v.trouble, text),
    skill: none(v.savoir) || only ? "" : short(v.savoir.split(/[|(,;]/)[0].replace(/^(?:le |la |les |l'|un |une )/i, "").replace(/[.\s]+$/, "").toLowerCase(), 40),
    gesture: g.kit && !none(v.geste) ? gestureIn(v.geste) : "", hands: num(v.mains, 0, 2, 0), fit: /^ideal/.test(norm(v.tenue)) ? 1 : /^deplac/.test(norm(v.tenue)) ? -1 : 0, fitWhy: short((v.tenue || "").split("|").slice(1).join(" ").replace(/\.$/, ""), 70).trim(), home: /^(oui|non)/.test(norm(v.maison)) ? /^oui/.test(norm(v.maison)) : undefined,
  };
}

// ───── 2. Trancher : tout le hasard du tour est tiré ici, « Refaire le texte » le garde ─────
var SENSES = ["un bruit", "une lumière ou une couleur", "le toucher", "la chaleur ou le froid", "un poids ou une tension du corps", "un goût ou une odeur"];
function decide(g, p) {
  decideOff(g, p); var far = g.duties.find(function(d) { return d.id === p.duty; });
  p.ahead = "";
  if(far && far.at !== null && far.at - g.t > 6 * H) { p.ahead = p.min >= 30 && !far.round ? far.id : ""; p.duty = ""; } // relire ses fiches n'emmène pas au rendez-vous du lendemain
  // Une tâche à faire ici, que personne n'attend, se fait maintenant : pas trois heures d'attente devant les verres à polir.
  else if(far && far.at !== null && far.at - g.t > 45 * M && !far.long && !far.round && g.map && far.where === g.map.here && !folkOf(g).some(function(x) { return named(x.name, far.what); }) && !/\battend/.test(norm(p.said || ""))) { p.ahead = far.id; p.duty = ""; }
  planTrip(g, p); decideRise(g, p);
  var duty = g.duties.find(function(d) { return d.id === p.duty; }), arrive = g.t + (p.trip && !p.trip.after ? p.trip.min * M : 0), start = Math.max(arrive, duty && duty.at !== null && duty.at > g.t && !(duty.soft && duty.at - arrive <= 45 * M) ? duty.at : g.t);
  // On ne sert personne dans le vide.
  p.absent = absentOf(g, p, p.said); if(p.absent) { p.hard = "impossible"; p.min = Math.min(p.min, 3); p.price = 0; p.facing = ""; }
  if(p.absent) p.deeds = null;
  // Ouvrir une conversation n'est pas la tenir ; demander de l'argent n'est pas le recevoir.
  var typed = p.whole || p.said || "", mainDuty = g.duties.find(function(d) { return d.id === p.duty; }); p.line = (onLine(g)[0] || {name: ""}).name;
  p.opens = p.sleep || p.later || p.absent || p.type && p.type !== "action" || p.trip && p.trip.after || mainDuty && (mainDuty.job || mainDuty.exam || mainDuty.big) ? null : opensWith(g, typed); if(p.opens && p.line === p.opens.who) p.opens = null;
  p.calling = p.opens || !CALLS.test(norm(typed.replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " ")).replace(/’/g, "'")) ? "" : (present(g, typed.replace(/«[^»]*»|"[^"]*"|“[^”]*”/g, " "))[0] || {name: ""}).name; if(p.calling === p.line) p.calling = "";
  if(p.opens) { if(p.hard !== "impossible") p.hard = "facile"; p.sure = true; p.price = 0; p.harsh = ""; if(p.opens.at !== null) { var ring = nextAt(g.t - H, Math.floor(p.opens.at / 60), p.opens.at % 60); if(ring > start && ring - start < 3 * H) start = ring; } }
  p.door = !!p.trip && !p.trip.after && /\bavant d(?:'y|e) (?:r?entrer|passer la porte|pousser la porte)\b/.test(norm(typed).replace(/’/g, "'"));
  decideAsk(g, p, typed);
  decideDeeds(g, p);
  // On ne paie pas avec ce qu'on n'a pas.
  // Rendre ce qu'on doit, quand on l'a sur soi, ne demande la permission de personne.
  if(/^(facile|limite|dur|très dur)$/.test(p.hard) && p.price && g.purse && p.price <= g.purse.cash + g.purse.saved && /\b(rembours\w*|rend(s|re)|verse\w*|pa(ie|ye|yer))\b/.test(norm(p.stake)) && !/\b(negoci\w*|convain\w*|persuad\w*|delai|obten\w*|demand\w*|report\w*|baiss\w*)\b/.test(norm(p.stake)) && (g.purse.costs.some(function(x) { return paysFor(g, p, x.what, x.who) && (names({what: x.what}, p.stake) || x.who && named(x.who, p.stake)); }) || g.purse.debts.some(function(x) { return x.mine && (named(x.who, p.stake) || present(g, p.stake + " " + (p.said || "")).some(function(y) { return y.name === x.who; })); }))) { p.hard = "facile"; p.sure = true; }
  p.credit = !!(p.price && g.purse && /\b(a credit|credit|ardoise|en \w+ (fois|mensualites)|paierai|payer plus tard)\b/.test(norm(p.said)));
  p.short = p.price && g.purse && !p.credit && p.price > g.purse.cash + g.purse.saved ? p.price : 0; if(p.short) p.hard = "impossible";
  if(p.credit && p.hard !== "impossible") { var worth = Math.max(1, g.purse.cash + g.purse.saved + g.purse.gains.reduce(function(n, x) { return n + (x.every === "mois" ? x.sum : 4 * x.sum); }, 0)); p.hard = p.price > worth * 2 ? "très dur" : p.price > worth / 2 ? "dur" : p.hard === "facile" ? "limite" : p.hard; } // on ne fait pas crédit à n'importe qui
  // Un service ou un cours dure ce qu'il dure, sauf si le joueur dit autre chose.
  if(duty && duty.long && p.min >= 30 && !p.timed && start < duty.at + duty.long * M) p.min = Math.max(p.min, Math.round((duty.at + duty.long * M - start) / M));
  // Une longue obligation se vit par morceaux, chacun fini sur un moment où le joueur peut agir, sauf s'il a dit jusqu'où aller.
  p.part = ""; var spell = duty || ongoing(g, p, start);
  if(spell && spell.long >= 120 && !spell.big && !(spell.exam === "study" && !spell.seen) && p.min >= 30 && !(p.through || p.closing || p.evening || p.morning || p.after || p.sleep || p.until !== null && p.until !== undefined)) {
    var bite = Math.max(45, Math.min(110, Math.round(spell.long / 15) * 5)), rest = Math.round((spell.at + spell.long * M - start) / M);
    if(rest > bite + 30 && p.min > bite) { p.min = bite; p.part = spell.id; } else if(rest > 0 && p.min > rest) p.min = rest;
  }
  // Déjà commencée, il n'en reste qu'un bout : l'IA redonne souvent la durée entière.
  if(spell && spell === duty && spell.long >= 120 && !p.sleep && (p.until === null || p.until === undefined) && p.min <= spell.long + 15) { var end = Math.round((spell.at + spell.long * M - start) / M); if(end > 0 && p.min > end) p.min = end; }
  // On ne s'arrête au seuil qu'une fois par rendez-vous, et seulement si le joueur n'a jamais dit comment il s'y prend.
  if(!p.manner && g.intent && g.intent.duty === p.duty) p.manner = g.intent.text;
  if(!L(g).body) p.exam = false;
  if(!L(g).body || p.sleep) p.effort = 0;
  var needs = L(g).body && L(g).body.needs;
  while(needs && p.effort > 0 && p.min < needs[p.effort]) p.effort--;
  var hinder = decideKit(g, p); decideSite(g, p); decideState(g, p);
  // Vouloir ne suffit pas : résister à ce qui te tient demande un dé, d'autant plus dur que c'est fort.
  var tug = g.follows.find(function(f) { return f.id === p.resist; });
  p.yields = ""; p.shrug = rnd() < 0.5; p.need = force || (rnd() < 0.4 ? 99 : 2 + die(4)); // quatre personnes sur dix ne prennent pas cette habitude
  if(duty && (duty.goal || duty.job) && !p.sure && p.hard === "facile") p.hard = "limite"; // avancer vers son but n'est jamais acquis
  p.wait = !!(duty && duty.big && !p.manner && !g.asked[duty.id]);
  if(p.wait) { p.part = ""; tug = null; p.hard = "facile"; p.min = 1; p.effort = 0; p.next = ""; }
  var m = mood(g), base = {limite: 8, dur: 12, "très dur": 16}[p.hard];
  var bedtime = L(g).bed, wake = bedtime ? [(bedtime[0] + 8) % 24, bedtime[1]] : [7, 0], startsAt = new Date(start).getUTCHours();
  if((startsAt >= 14 || startsAt < 3) && (wake[0] < 3 || wake[0] > 12)) wake = [7, 0]; // qui vit la nuit et se couche un soir se lève au matin
  // La nuit va jusqu'au matin ; en plein jour, sans fatigue, on ne fait qu'une sieste.
  if(p.sleep && p.morning) p.min = Math.round((nextAt(start - H / 2, wake[0], wake[1]) - start) / M); // le prochain matin, même s'il est tout proche
  p.rested = false;
  if(p.sleep && p.morning && p.min > 11 * 60) {
    var night0 = bedtime || [23, 30], day0 = new Date(start), toBed = ((night0[0] * 60 + night0[1] - day0.getUTCHours() * 60 - day0.getUTCMinutes()) % 1440 + 1440) % 1440, up = g.woke === undefined ? 24 : (start - g.woke) / H;
    if(toBed > 8 * 60 || up < 6) { p.min = up < 8 ? 120 : 480; p.rested = true; }
  }
  if(p.sleep && !p.morning && !p.timed) {
    var h = new Date(start).getUTCHours(), bed = L(g).bed;
    if(h >= 18 || h < 3 || bed && bed[0] >= 18 && h >= bed[0] - 4) p.min = Math.max(p.min, Math.round((nextAt(start + 2 * H, wake[0], wake[1]) - start) / M)); else if(bed && bed[0] > 3 && bed[0] < 18 && Math.abs(h - bed[0]) <= 3) p.min = Math.max(p.min, 450); else if(!getLine(g, "sleep")) p.min = Math.min(p.min, 120);
  }
  // « le reste de la journée » va jusqu'au soir, deux heures avant de se coucher.
  if(p.evening && !p.sleep && !p.wait) { var e0 = bedtime && bedtime[0] >= 18 ? bedtime[0] - 2 : 20, left = Math.round((nextAt(start - H, e0) - start) / M); if(left > p.min && left < 16 * 60) p.min = left; }
  // « jusqu'à la fermeture », « jusqu'à la fin du service » : l'heure où finit le travail ici, sinon celle où l'endroit ferme.
  if(p.closing && !p.sleep && !p.wait && g.map) {
    var spot = p.trip && !p.trip.after && placeNamed(g, p.trip.to) || herePlace(g), shift = g.duties.find(function(d) { return d.long >= 60 && d.at && d.where === spot.name && d.at <= start + H && d.at + d.long * M > start; }), over = shift ? g.duties.reduce(function(m, d) { return shift.trade && d.trade && d.at && d.where === shift.where && midnight(d.at) === midnight(shift.at) ? Math.max(m, d.at + d.long * M) : m; }, shift.at + shift.long * M) : spot.open && openAt(spot, start) ? nextAt(start, Math.floor(spot.open[1] / 60) % 24, spot.open[1] % 60) : 0, till = Math.round((over - start) / M);
    if(over && till > 0 && till < 16 * 60) p.min = till;
  }
  if(p.until !== null && p.until !== undefined && !p.sleep && !p.wait) { var stop = ((p.until - (start / M % 1440 + 1440) % 1440) % 1440 + 1440) % 1440; if(stop >= 5 && stop < 14 * 60) p.min = Math.round(stop); }
  if(p.trip) p.out = false;
  if(p.wait && p.trip && p.trip.after) p.trip = null;
  if(p.wait) p.opens = null; if(p.opens) { p.min = 2; p.effort = 0; p.part = duty && duty.long >= 30 ? duty.id : ""; }
  p.from = g.t; p.start = start; p.to = p.wait ? Math.max(start, g.t + M) : start + (p.min + (p.trip && p.trip.after ? p.trip.min : 0)) * M; p.result = p.hard === "impossible" ? "impossible" : "facile"; p.event = null; p.cut = "";
  if(base) {
    var extra = (m < 30 ? 2 : m > 70 ? -2 : 0) - 2 * p.help;
    if(p.effort > 0 && g.lines.some(function(l) { return /^(body|eat|sleep|rest)$/.test(l.key) && lineValue(l, g.t) <= -7; })) extra += 2;
    // Obtenir quelque chose de quelqu'un dépend de ce qu'il garde du héros.
    var facing = p.hard === "limite" && present(g, p.stake || "")[0], bound = facing ? favour(g, facing.name, !!p.asked) : 0;
    if(Math.abs(bound) > 1) { extra += bound > 0 ? -2 : 2; p.facing = facing.name; }
    if(p.hard === "limite" && g.kit) extra -= 2 * (p.fit || 0) + (facing ? 2 * charm(g, facing.name) : 0); // la bonne tenue ouvre des portes
    var aura = facing && (g.souls[facing.name] || {}).poise; if(aura) extra += aura === "forte" ? 1 : aura === "effacée" ? -1 : 0; // quelqu'un qui en impose se laisse moins convaincre
    extra += hinder;
    var able = skillOf(g, p.skill); if(able && able.born) extra -= skillLevel(able);
    if(g.form && adult(g)) extra -= HEAVY.test(p.gesture) ? g.form.level.force : RUN.test(p.gesture) || p.gesture === "marcher longtemps" ? g.form.level.souffle : 0; // le corps qu'on s'est fait
    p.goal = base + Math.max(-4, Math.min(2, extra)) + hazeGoal(g, p); // les gênes ne s'empilent pas : sinon un mauvais jour devient sans issue
    p.roll = die(20);
    p.result = p.roll === 1 ? "désastre" : p.roll < p.goal ? "raté" : p.roll < p.goal + 3 ? "réussi de justesse" : "réussi";
  }
  var craft = !p.wait && !p.sleep && !p.later && skillOf(g, p.skill), level = craft && craft.born ? skillLevel(craft) : 1; p.craft = !(g.n - g.craftAt < 4) && rnd() < 0.5 ? level >= 2 ? "sure" : level === 0 && p.roll ? "new" : "" : ""; p.craftName = p.craft ? craft.name : "";
  p.show = pickShow(g, p);
  p.will = null;
  if(tug && tug.level > 1) { p.will = {goal: (tug.level === 2 ? 8 : 12) + (m < 30 ? 2 : m > 70 ? -2 : 0) - (tug.told ? 2 : 0) + hazePull(p), roll: die(20)}; if(p.will.roll < p.will.goal) p.yields = tug.id; }
  // Au plus fort, de longues heures sans y penser peuvent finir par céder toutes seules.
  if(!p.wait && !p.sleep && !p.resist && p.min >= 120) { var worst = g.follows.find(function(f) { return f.stance === "fight" && f.act && f.level === 3; }); if(worst && rnd() < 0.35) p.yields = worst.id; }
  // Le corps n'attend pas la permission : plus c'est fort, plus il lâche tout seul. C'est le dé qui le dit, jamais une phrase mal lue.
  p.burst = false; p.body = false;
  if(!p.wait && !p.sleep && !p.yields && !p.given) {
    var own = g.follows.find(function(f) { return f.reflex && !WILLED.test(norm(f.act)) && f.act && f.level > 0 && f.id !== p.resist && !(f.burst && g.t - f.burst < 4 * H); });
    if(own && rnd() < [0, 0.08, 0.2, 0.4][own.level] + (m < 30 ? 0.1 : 0)) { p.yields = own.id; p.burst = true; }
    else if(!(g.bodyAt && g.t - g.bodyAt < 6 * H) && rnd() < (m < 25 ? 0.3 : g.lines.some(function(l) { return Math.abs(l.w) >= 7 && l.life === "fade" && g.t - l.t < H; }) ? 0.2 : 0)) p.body = true;
  }
  var loud = g.follows.filter(function(f) { return f.level > 1; }); p.sign = !p.yields && loud.length && rnd() < 0.4 ? pick(loud).id : "";
  if(p.given && !p.wait) { p.yields = p.given; p.will = null; p.sign = ""; }
  if(p.body) p.sign = "";
  // Le temps s'arrête avant un rendez-vous que l'action ne concerne pas, ou quand le monde agit.
  // S'y rendre trop tard se sait : la suite annoncée nomme un rendez-vous que le trajet dépasse.
  var lateBy = function(d) { return d.id === p.duty || p.trip && !p.trip.after && d.where === p.trip.to ? p.start - d.at : p.next && names(d, p.next) ? p.to - d.at : 0; };
  var due = g.duties.find(function(d) { return d.at && d.id !== g.lateFor && d.at > g.t - 25 * M && lateBy(d) > (d.soft ? 45 : 5) * M && lateBy(d) < 4 * H; });
  if(due && due.spent) due = null; // il était déjà là
  p.tardy = due ? {id: due.id, what: due.what, min: Math.round(lateBy(due) / M)} : null;
  // Une heure souple n'interrompt que si l'on allait vraiment la manquer.
  var life = L(g), stops = g.duties.filter(function(d) { return d.at && d.id !== p.duty && !minor(g, d) && !starts(g, p, d) && !(p.sleep && d.soft) && !((d.warn || 0) >= (p.trip && !p.trip.after && p.trip.to !== d.where ? 1 : 2)); }).map(function(d) { return d.soft ? Object.assign({}, d, {at: d.at + 45 * M}) : d; }).map(function(d) {
    var after = p.trip && !p.trip.after ? placeNamed(g, p.trip.to) || p.trip.add : herePlace(g), far = g.map && d.where && after ? travel(g, after, placeNamed(g, d.where) || after, d.at) : 0, lead = d.at - Math.max(d.lead, far ? far + 10 : 0) * M;
    if(p.trip && !p.trip.after && d.where === p.trip.to) return {t: Math.max(arrive + M, d.at - 5 * M), id: d.id, why: d.at > arrive ? "c'est l'heure pour " + d.what : ""};
    if(far) return {t: [lead, d.at - far * M, d.at - 5 * M].find(function(t, i) { return t > g.t + (i ? M : 5 * M); }) || 0, id: d.id, why: "il faut bientôt partir pour " + d.what + ", à " + hour(d.at) + " (" + far + " min de trajet)"};
    return {t: lead > g.t + 5 * M ? lead : d.at - 10 * M, id: d.id, why: "l'heure approche pour " + d.what + ", à " + hour(d.at)};
  }).filter(function(x) { return x.t > g.t && x.t < p.to; });
  var quiz = examDuty(g, p); if(quiz && quiz.exam !== "study") quiz = null; // on ne vient pas parler à quelqu'un qui compose : cela attend la copie rendue
  eventsOf(g).forEach(function(e) { var t = typeof e.at === "number" ? e.at : clock(life, e.at); if(g.events.indexOf(e.id) < 0 && t <= p.to && !eventWaits(g, p, e, t)) stops.push({t: p.sleep || quiz || t <= g.t ? p.to : t, event: e, why: ""}); });
  stops.sort(function(a, b) { return a.t - b.t; });
  if(stops[0]) {
    var e = stops[0].event;
    p.to = Math.max(stops[0].t, g.t + M); p.cut = stops[0].why; p.cutId = p.cut ? stops[0].id : "";
    if(p.trip && p.trip.after) { if(p.to <= start + p.min * M) p.trip = null; else { p.to = start + (p.min + p.trip.min) * M; p.cut = ""; } }
    if(p.trip && p.to < arrive) { p.trip.cut = true; p.tardy = p.shut = null; p.duty = ""; p.start = p.from; }
    if(e) {
      var luck = die(20) + Object.keys(e.plus || {}).reduce(function(n, k) { return n + e.plus[k] * (g.marks[k] || 0); }, 0);
      p.event = {id: e.id, out: e.unless && getLine(g, e.unless) ? "out" : e.no && e.yes && g.job && !g.job.out && g.job.boss && g.job.w <= -2 && named(g.job.boss, e.yes.text) ? "no" : e.no && e.yes && Object.keys(g.ties).some(function(n) { return g.ties[n].w <= -2 && (named(n, e.yes.text) || byFirst(g, {name: n}, e.yes.text)); }) ? "no" : !e.need || luck >= e.need ? "yes" : "no"}; // qui m'en veut n'arrive pas en souriant
    }
  }
  if(p.cut || p.event || p.tardy && !p.trip || p.absent) p.part = "";
  p.talk = chatting(g, p, p.whole || p.said || "");
  decideLeave(g, p, p.whole || p.said || "");
  if(g.clim) p.clime = exposure(g, p);
  if(g.map && g.kit) p.home = p.trip && !p.trip.cut ? !!p.trip.home && !p.trip.cut : !p.out && !g.map.road && !!herePlace(g).home;
  if(life.body && p.effort > 0 && p.result !== "impossible") p.worse = rnd() * 100 < life.body.risk[g.body.g][p.effort - 1];
  // L'air du temps : le plus souvent rien. L'occasion ne vise le trait caché qu'une fois sur deux, l'IA ne sait jamais laquelle.
  var r = rnd() * 100, free = !p.wait && !p.event && p.to - g.airAt >= 30 * M;
  // Laissée libre, l'IA finit chaque scène sur une odeur.
  p.sense = pick(SENSES.filter(function(x) { return x !== g.sense; }));
  p.small = few(r < 57 ? life.nuisances : life.pleasures, 3);
  p.air = !free || r < 45 ? "calm" : r < 57 ? "nuisance" : r < 70 ? "pleasant" : "occasion";
  if(p.air === "occasion") p.occasion = (rnd() < 0.5 && traitsOf(g).length ? traitOf(g, pick(traitsOf(g))) : pick(TRAITS)).occasion;
  // Un trait qui ne se montre jamais n'existe pas : après quelques tours sans rien, une occasion le vise. Rien ne dit à l'IA que c'en est un.
  var shy = !p.wait && !p.sleep && !p.event && !p.harsh && p.air !== "occasion" && g.n > 0 && g.n - (g.lured || -9) >= 3 ? traitsOf(g).filter(function(t) { return !t.known && g.n - (t.tried === undefined ? 0 : t.tried) >= (t.tried === undefined ? 1 : 4); }) : [];
  p.lure = "";
  if(shy.length && rnd() < 0.6) { shy = shy.sort(function(a, b) { return a.hits.length + (a.goods || 0) - b.hits.length - (b.goods || 0); })[0]; p.lure = traitKey(shy); p.air = "occasion"; p.occasion = traitOf(g, shy).occasion; }
  if(p.opens) { p.air = "calm"; p.lure = ""; }
  if(p.talk && !p.lure) p.air = "calm"; // on ne coupe pas une conversation
  // De temps en temps, l'occasion est quelqu'un de nouveau.
  p.meet = p.air === "occasion" && !p.lure && !p.sleep && g.t - g.metAt > 20 * H && rnd() < 0.4;
  if(p.meet) p.occasion = "quelqu'un que @ ne connaît pas encore a une raison ordinaire de lui adresser la parole ; son prénom vient naturellement, dans la bouche de quelqu'un ou parce que cela sert, jamais comme une présentation plaquée";
  decideJolt(g, p, spell);
  decideSlips(g, p, (p.whole || p.said || "") + " " + (p.stake || ""));
  decideTrade(g, p); return p;
}

// Le monde n'attend pas toujours la fin : un quart d'heure avant, le professeur se tourne vers le héros. L'horloge s'arrête là, et ce qui était en cours le reste.
function decideJolt(g, p, spell) {
  p.jolt = 0; var duty = g.duties.find(function(d) { return d.id === p.duty; }), span = Math.round((p.to - p.start) / M), busy = spell && spell.long >= 60 && p.start >= spell.at - M && p.start < spell.at + spell.long * M;
  if(p.air !== "occasion" || span < 45 || p.wait || p.sleep || p.talk || p.trip && (p.trip.after || p.trip.cut) || p.cut || p.event || p.part || p.absent || p.later || p.roll || p.result === "impossible" || p.price || p.chore || p.gear || p.deeds && (p.deeds.buy.length || p.deeds.sell.length || p.deeds.mend.length) || duty && (!busy || duty.job || duty.goal) || busy && (spell.big || spell.exam === "study" && !spell.seen) || rnd() >= 0.6) return;
  p.jolt = Math.max(10, Math.min(60, Math.round(span * (0.1 + 0.25 * rnd()) / 5) * 5)); p.to -= p.jolt * M;
  if(!busy) return; p.part = spell.id;
  if((spell.trade || spell.work) && !p.lure && rnd() < 0.5) { p.meet = false; p.occasion = (spell.trade === "study" ? "le professeur, ou quelqu'un assis à côté," : "quelqu'un avec qui @ travaille, ou pour qui @ travaille,") + " s'adresse soudain à @ sur ce qui se fait à ce moment-là : une question, une remarque ou une demande précise"; }
}

// ───── 3. Raconter : l'IA ne reçoit ni le trait caché ni sa cause ─────
// Le patron n'offre pas un café à quelqu'un resté chez soi : ce que fait une personne attend que le héros soit là où elle peut être.
function eventWaits(g, p, e, t) {
  if(t < g.t - 36 * H) return true; // trop tard, cela n'a plus de sens
  var text = e.yes ? e.yes.text : ""; if(!g.map || !g.spots || !text || REMOTE.test(norm(text)) || /\b(sms|message|lettre|appel\w*|telephon\w*|ecri\w*|envoie|virement|courrier|mail)\b/.test(norm(text))) return false;
  var x = folkOf(g).find(function(y) { return named(y.name, text) || byFirst(g, y, text); }); if(!x) return false;
  var place = p.trip ? p.trip.cut || p.trip.after ? "" : p.trip.to : g.map.road ? "" : g.map.here, s = g.spots[x.name] || {at: []}, when0 = Math.max(p.start, Math.min(t, p.to)); if(!place) return true;
  if(presenceAt(g, x, place, when0) === "here" || around(g).some(function(y) { return y.name === x.name; }) && !p.trip) return false;
  return bossOf(g, x) || s.live === "loin" || (s.at || []).some(function(a) { return a.where !== place && a.span && passes(a, when0, 0); });
}
function eventOf(g, p) { return eventsOf(g).find(function(e) { return e.id === p.event.id; })[p.event.out]; }
// Ce que l'IA ressert d'une scène à l'autre : mots et personnages des derniers récits.
// Les mimiques que le conteur ressort sans cesse, relevées dans les quatre dernières scènes.
var TICS = /(?<![A-Za-zÀ-ÿ])(?:nerveu(?:x|ses?|sement)|(?:tritur|tripot|tortill|mordill|froiss)[a-zà-ÿ]+|se mord[a-z]* la lèvre|(?:baiss|détourn)[a-zà-ÿ]+ (?:brusquement |vite |soudain )?(?:les yeux|le regard)|regard fuyant|brusquement|s'anim[a-zà-ÿ]+|sursaut[a-zà-ÿ]*|(?:petit )?sourire (?:tendre|gêné|timide|en coin)|fronc[a-zà-ÿ]+ les sourcils|hauss[a-zà-ÿ]+ les épaules|s'exclam[a-zà-ÿ]+|soupir[a-zà-ÿ]*|yeux [a-zà-ÿ]+(?:ants|eurs|lés))(?![A-Za-zÀ-ÿ])/gi;
function ticsOf(g) { var all = g.story.slice(1).filter(function(x) { return !x.me && x.text; }).slice(-4).map(function(x) { return x.text; }).join(" ").replace(/’/g, "'").match(TICS) || []; return all.map(function(x) { return x.toLowerCase(); }).filter(function(x, i, l) { return l.indexOf(x) === i; }).slice(-12); }
// Les couples de mots qui reviennent d'une scène à l'autre : « vent frais », « col pull ». Les mots courts échappaient à la liste des mots usés.
var SMALLWORDS = /^(?:[a-z]|le|la|les|un|une|des?|du|mon|ma|mes|son|sa|ses|ton|ta|tes|ce|cet|cette|ces|au|aux|et|ou|en|dans|sur|sous|avec|pour|par|sans|vers|je|me|il|ils|elle|elles|on|nous|vous|lui|leur|se|que|qui|est|ai|as|suis|sont|pas|ne|plus|tout|toute|tous|tres|mais|comme|puis|alors|encore|dont|entre|deja|fait|peu|ici|la-bas)$/;
function refrains(g) {
  var told = g.story.slice(1).filter(function(x) { return !x.me && x.text; }).slice(-4), seen = {}, names = folkOf(g).map(function(x) { return norm(x.name).split(" ")[0]; });
  told.forEach(function(t) {
    var mine = {}; t.text.replace(/«[^»]*»/g, ". ").replace(/^\s*[—–-]\s.*$/gm, ".").replace(/['’]/g, " ").split(/[^A-Za-zÀ-ÿœ -]+/).forEach(function(s) { var w = s.split(/\s+/).filter(function(x) { return x && !SMALLWORDS.test(norm(x)) && names.indexOf(norm(x)) < 0; }); for(var i = 1; i < w.length; i++) mine[w[i - 1].toLowerCase() + " " + w[i].toLowerCase()] = true; });
    Object.keys(mine).forEach(function(k) { seen[k] = (seen[k] || 0) + 1; });
  });
  return Object.keys(seen).filter(function(k) { return seen[k] > 1; }).slice(0, 10);
}
function worn(g) {
  var told = g.story.slice(1).filter(function(x) { return !x.me && x.text; }).slice(-3).map(function(x) { return x.text; }), count = {}, plain = {}, life = L(g), people = folkOf(g), usual = norm([life.who, life.place, life.things, life.body ? life.body.of : ""].join(" ")), names = people.map(function(x) { return norm(x.name); });
  told.forEach(function(t) { new Set(norm(t.replace(/«[^»]*»/g, " ").replace(/^\s*[—–-]\s.*$/gm, " ")).match(/[a-z]{6,}/g) || []).forEach(function(w) { count[w] = (count[w] || 0) + 1; }); });
  told.join(" ").split(/[^A-Za-zÀ-ÿœ]+/).forEach(function(w) { plain[norm(w)] = w.toLowerCase(); });
  var last = told.slice(-2);
  return {words: Object.keys(count).filter(function(w) { return count[w] > 1 && names.indexOf(w) < 0 && usual.indexOf(w) < 0 && !/^(tandis|pendant|encore|jusqu|lorsque|quelqu)/.test(w); }).map(function(w) { return plain[w] || w; }).slice(0, 25),
    people: last.length < 2 ? [] : people.filter(function(x) { return last.every(function(t) { return t.indexOf(x.name) >= 0; }); }).map(function(x) { return x.name; })};
}
// Une longue tâche à laquelle on est en train de prendre part, même quand Comprendre ne l'a pas nommée.
function ongoing(g, p, t) {
  var here = p.trip ? p.trip.after ? "" : p.trip.to : g.map && !g.map.road ? g.map.here : ""; if(!here || p.wait || p.sleep) return null;
  return g.duties.find(function(d) { return d.long >= 120 && d.at && !d.left && d.where === here && t >= d.at - 20 * M && t < d.at + d.long * M; });
}
function daypart(t) { var h = new Date(t).getUTCHours(); return h < 6 || h >= 22 ? "en pleine nuit, presque tout le monde dort chez soi" : h < 9 ? "tôt le matin" : h < 12 ? "le matin" : h < 14 ? "vers midi" : h < 18 ? "l'après-midi" : "le soir, chacun rentre chez soi"; }
// Le conteur ne voit pas ce qui est annoncé pour après : il le raconterait.
function nowOnly(text, next) {
  var plain = function(x) { return " " + norm(x).replace(/[^a-z0-9]+/g, " ").trim() + " "; }, w = plain(next).trim().split(" "), bits = [];
  if(!next || w.length < 3) return text;
  for(var i = 0; i + 3 <= w.length; i++) bits.push(" " + w.slice(i, i + 3).join(" ") + " ");
  var parts = text.split(/((?<=[.!?…])\s+|,?\s+(?=(?:(?:et|puis|ensuite) )*(?:je |j'))|\s*\n+\s*)/), at = parts.findIndex(function(x, i) { return i > 0 && i % 2 === 0 && bits.some(function(b) { return plain(x).indexOf(b) >= 0; }); });
  return at < 0 ? text : parts.slice(0, at - 1).join("").replace(/[\s,]+(?:et|puis|ensuite)$/i, "").replace(/(^|[.!?…]\s+)(?:dès que|quand|lorsque|une fois|après)\s[^.!?…]*$/i, "$1").trim() || text;
}
function soonList(g, p) { return g.duties.filter(function(d) { return !d.body && d.at > p.to && !d.spent && d.at - p.to < 72 * H; }).sort(function(a, b) { return a.at - b.at; }).slice(0, 4).map(dutyText).join(" ; "); }
function tellPrompt(g, text, p) {
  var life = L(g), body = life.body;
  var how = {facile: "@ fait ce qu'~il voulait, sans difficulté. La réaction des autres reste libre.", "réussi": "@ réussit, pleinement. Si cela visait quelqu'un, cela marche sur cette personne, et on le comprend à ce qu'elle fait ou répond.", "réussi de justesse": "@ réussit de justesse, ou avec un petit prix.",
    "raté": "@ échoue, malgré un effort réel. L'échec change la situation. Ce n'est pas un renoncement.", "désastre": "@ échoue nettement, avec une conséquence fâcheuse mais crédible. Ce n'est pas un renoncement.", impossible: "C'est impossible. @ essaie peut-être, mais le corps ou le monde l'en empêche, avec une suite crédible."}[p.result];
  var facts = [], secrets = Object.keys(g.hidden).map(function(k) { return g.hidden[k]; });
  var tics = ticsOf(g), old = worn(g), near = p.trip || p.sleep ? [] : around(g).map(function(x) { return x.name; }), tired = old.people.filter(function(n) { return norm(text).indexOf(norm(n)) < 0 && near.indexOf(n) < 0; }), span = (p.to - p.start) / M;
  if(p.wait) facts.push("Arrête-toi à l'instant où cela va commencer : l'effort lui-même n'a pas commencé.");
  else if(p.manner) facts.push("Comment @ s'y prend : " + p.manner + ".");
  facts = facts.concat(tripFacts(g, p));
  if(p.start > p.from + (p.trip ? p.trip.min + 3 : 0) * M) facts.push("Passe vite sur l'attente : l'action commence à " + hour(p.start) + ".");
  var task = p.duty && !p.wait && !p.cut && g.duties.find(function(d) { return d.id === p.duty && !d.body; });
  var brief = task && task.long >= 60 && (p.to - p.start) / M + (task.spent || 0) < task.long * 0.6;
  var bit = p.part && !p.opens && g.duties.find(function(d) { return d.id === p.part; });
  if(bit) { brief = true; facts.push("Ceci dure jusqu'à " + hour(bit.at + bit.long * M) + " et n'est pas terminé : " + bit.what + ". Raconte ce morceau par un ou deux moments vécus de près, puis arrête-toi en plein milieu, à " + hour(p.to) + ", sur quelque chose qui appelle une réaction de @ : une question qu'on lui pose, un mot glissé par quelqu'un, une consigne, une tâche qui coince, un temps mort. Ne raconte ni la fin, ni la sortie, ni ce qui suit."); }
  else if(brief) facts.push("Ceci dure de " + hour(task.at) + " à " + hour(task.at + task.long * M) + " et n'est pas terminé à la fin de la scène : " + task.what + ".");
  if(!brief && task && !p.opens && /^(facile|réussi)/.test(p.result)) facts.push("Sauf si le joueur n'en fait volontairement qu'un morceau ou s'y prépare seulement, ceci est fait et terminé à la fin de la scène, montre-le : " + task.what + ".");
  if(!brief && task && span >= 30) facts.push("Raconte l'action jusqu'au bout, avec un ou deux moments précis et ce qu'elle a donné.");
  if(p.short) facts.push("Il faudrait " + coins(g, p.short) + " et @ n'a en tout que " + coins(g, g.purse.cash + g.purse.saved) + " : ~il ne peut pas payer. Montre le moment où cela se voit, et ce que son corps en ressent.");
  else if(p.credit && !p.wait) facts.push(/^réussi/.test(p.result) ? "@ obtient de payer plus tard : " + coins(g, p.price) + " en tout. Rien n'est versé maintenant." : "On ne lui fait pas crédit : @ repart sans la chose.");
  else if(p.price && g.purse && !p.wait && p.price > g.purse.cash + 0.005) facts.push("Le prix est " + coins(g, p.price) + ". Sur ~lui, @ n'a que ".replace("~lui", life.she ? "elle" : "lui") + coins(g, g.purse.cash) + " : ~il ne peut pas sortir toute la somme de sa poche. Le reste est mis de côté" + (g.purse.where ? " (" + g.purse.where + ")" : "") + " : si l'affaire se fait, @ paie la somme entière d'une façon qui existe dans ce monde, carte, virement ou ce qui en tient lieu.");
  else if(p.price && g.purse && !p.wait) facts.push("Si @ paie, c'est environ " + coins(g, p.price) + ". ~il a cette somme sur ~lui, montre-le en un geste".replace("~lui", life.she ? "elle" : "lui") + (p.price > (g.purse.cash + g.purse.saved) * 0.3 ? " ; pour ~lui c'est beaucoup, cela se sent".replace("~lui", life.she ? "elle" : "lui") : "") + ".");
  if(task && task.job) facts.push(/^réussi/.test(p.result) ? (task.job === "rise" ? "La réponse est oui, et elle est claire." : "L'explication est entendue.") : "La réponse est non, ou l'explication passe mal.");
  else if(g.job && !g.job.out && (task && task.work || present(g, text).some(function(x) { return x.name === g.job.boss; }))) facts.push("Personne ne renvoie @ et personne ne change sa place dans son métier, sauf si le joueur s'en va de lui-même ou l'obtient par ce qu'il tente ici.");
  facts = facts.concat(openFacts(g, p, text), askFacts(g, p, text)); if(p.door) facts.push("@ s'arrête devant et n'entre pas : la scène finit dehors.");
  if(p.ask) facts.push("Ne réponds pas à cette question, elle ne fait pas partie du récit : " + p.ask);
  if(p.harsh && !p.wait) facts.push("Ces mots visent " + p.harsh + " et lui font mal, même dits sur le ton de la plaisanterie : montre-le tout de suite, dans son visage, sa voix ou ce que cette personne fait ensuite, à la mesure des mots, sans éclat de théâtre. Elle n'en rit pas de bon cœur.");
  // Une facture ne se règle pas parce que le conteur y pense.
  var bills = g.duties.filter(function(d) { return d.cost && d.id !== p.duty && !paysFor(g, p, d.cost, ((g.purse || {costs: []}).costs.find(function(c) { return c.what === d.cost; }) || {}).who); }); if(bills.length && !p.sleep) facts.push((p.price ? "En dehors de cet achat, rien n'est payé ni remis" : "Rien n'est payé ni remis dans cette scène") + " ; ceci reste à payer, plus tard : " + bills.map(function(d) { return d.cost; }).join(", ") + ".");
  if(p.sleep && !p.wait) facts.push("@ se couche et s'endort vraiment, puis se réveille à " + hour(p.to) + " : le sommeil est au centre de la scène, dis-le clairement, et rien d'autre ne l'occupe.");
  if(p.sleep && !p.rested && !p.event) facts.push("La scène s'arrête au réveil, là où @ a dormi : ~il ne sort pas, ne va nulle part et ne commence pas sa journée.");
  var night = new Date(p.to).getUTCHours(); if((night >= 22 || night < 6) && !p.sleep && !p.home && (p.price || p.trip && !(placeNamed(g, p.trip.to) || {}).open && !folkOf(g).some(function(x) { return named(x.name, p.trip.to); }))) facts.push("À cette heure de la nuit, un commerce ou un bureau est fermé, sauf s'il est de ceux qui vivent la nuit dans ce monde : si la porte est close, montre-le.");
  if(longDay(g, p)) facts.push("Au milieu de ces heures, @ a mangé un morceau pendant une courte pause : un mot suffit.");
  if((p.to - p.start) / M <= 10 && !p.sleep && !p.wait) facts.push("Tout tient en quelques minutes : un seul moment, sans saut dans le temps, et aucune heure plus tardive.");
  var before = norm(g.story.filter(function(x) { return !x.me; }).slice(-1).map(function(x) { return x.text; }).join(" ")), gone = p.trip || p.sleep || !g.n || /\b(appel\w*|telephon\w*|ecri\w*|message|sms|lettre|chez)\b/.test(norm(text)) ? [] : present(g, text).filter(function(x) { return !named(x.name, before) && !called(g, x, before) && !(task && named(x.name, task.what)); });
  var cast = castOf(g, p, text), alone = !!g.spots && !!p.home && !cast.here.length && !cast.comes.length; gone = gone.filter(function(x) { return !g.spots || cast.here.concat(cast.away, cast.comes).indexOf(x.name) < 0; });
  facts = facts.concat(presenceFacts(g, p, text), climFacts(g, p), siteFacts(g, p), stateFacts(g, p), deedFacts(g, p), tradeFacts(g, p));
  if(p.invite && !p.absent) facts.push(p.invite.no ? p.invite.who + " refuse ou ne peut pas venir : montre-le simplement, par le moyen que le joueur emploie." : p.invite.who + " accepte ce rendez-vous (" + when(p.invite.at) + "), à sa façon et en peu de mots, par le moyen que le joueur emploie.");
  if(gone.length) facts.push("N'était pas là juste avant : " + gone.map(function(x) { return x.name; }).join(", ") + ". Cette personne n'est là que si l'heure et le lieu le rendent naturel ; sinon @ se tourne vers une absence, ou doit la joindre autrement. Montre-le simplement.");
  if(p.next) facts.push("Pas encore, n'en raconte rien : " + p.next + ".");
  if(body) {
    if(p.exam) facts.push("Si " + body.expert + " examine " + body.of + ", voici le constat : " + body.levels[g.body.g].exam + " Personne d'autre ne peut le dire");
    else if(!g.body.known) facts.push("Personne ne sait si c'est grave, pour " + body.of + " : ne le révèle pas.");
    if(p.worse) facts.push("Pendant ce temps, " + body.worse + ". Montre-le.");
    else if(p.effort >= 2 && body.warm) facts.push(body.warm);
    else if(getLine(g, "body") && !p.exam) facts.push("On connaît déjà sa douleur, pour " + body.of + " : une demi-phrase au plus, et seulement si l'action en dépend.");
  }
  var tug = g.follows.find(function(f) { return f.id === (p.yields || p.resist); }), sign = g.follows.find(function(f) { return f.id === p.sign; });
  if(tug) facts.push(p.yields && p.yields === p.given ? "Le joueur choisit de céder, montre-le : " + (tug.act || tug.name) + "." : p.burst ? "Le corps de @ le fait tout seul, sans prévenir et sans décision, à un moment qui tombe mal ou qui surprend : " + tug.act + ". Montre-le, et ce que cela change pour ceux qui le voient." : p.yields ? "C'est plus fort que @ : " + (tug.act ? "~il finit par céder, malgré sa volonté, et on le voit faire ceci : " + tug.act : "ceci prend le dessus : " + tug.name) + "." : tug.level > 1 ? "@ résiste vraiment à ceci : " + tug.name + ". Montre ce que cela lui coûte." : "Ceci est faible pour l'instant, n'en fais pas un évènement : " + tug.name + ".");
  var not = g.follows.filter(function(f) { return f.act && f.id !== p.yields; }).map(function(f) { return f.act; });
  if(not.length) facts.push("Ceci n'arrive pas dans cette scène, même en passant, sauf si le joueur l'a écrit : " + not.join(" ; ") + ".");
  if(p.body) facts.push("Le corps de @ réagit de lui-même à ce qui pèse ou porte en ce moment, d'une seule façon brève et crédible (larmes, fou rire, rougeur, tremblement, voix qui lâche, ventre noué…), sans que ce soit une décision et sans l'expliquer" + (not.length ? ". Pas ceci : " + not.join(" ; ") : "") + ".");
  if(sign) facts.push("Un signe discret, du corps ou des gestes, montre que ceci travaille @, sans le nommer : " + sign.name + ".");
  if(p.rested) facts.push("Le corps n'a plus sommeil : @ se réveille à " + hour(p.to) + ", bien avant le lendemain, sans pouvoir se rendormir.");
  else if((p.cut || p.event) && (p.to - p.start) / M < p.min * 0.7) facts.push("Le temps a manqué : seulement " + Math.max(1, Math.round((p.to - p.start) / M)) + " minutes ont passé, sur ce que le joueur voulait. N'en raconte pas plus" + (p.sleep ? ", le sommeil a été interrompu, ce n'est pas le lendemain" : ", la journée n'est pas finie") + ".");
  if(p.craft) facts.push(p.craft === "sure" ? "@ a l'habitude de ceci : " + p.craftName + ". Un geste sûr, précis, le montre sans le dire." : "@ débute dans ceci : " + p.craftName + ". Un geste qui cherche ou hésite le montre, sans changer le résultat.");
  if(p.later) facts.push("Le joueur parle de demain : rien de cela n'a lieu maintenant. @ y pense ou s'y résout, là où ~il est, et le temps ne saute pas.");
  p.news = !!(g.form && g.form.news && !p.wait && !p.sleep);
  if(p.news) facts.push("Le corps de @ a changé ces derniers temps, montre-le par un geste ordinaire qui n'est plus tout à fait le même : " + g.form.news + ". Si un proche est là, il peut le remarquer d'un mot, sans juger ni conseiller.");
  facts = facts.concat(kitFacts(g, p, text));
  facts = facts.concat(soulFacts(g, p));
  g.duties.filter(function(d) { return starts(g, p, d); }).forEach(function(d) { facts.push("À " + hour(d.at) + ", sans quitter les lieux, @ commence ceci : " + d.what + ". Dis-le en passant."); });
  if(p.tardy) facts.push("@ arrive avec " + p.tardy.min + " minutes de retard pour ceci : " + p.tardy.what + ". On le lui fait sentir.");
  if(p.event) facts.push("À " + hour(p.to) + ", à la fin de la scène : " + eventOf(g, p).text + " Si cette personne ne peut pas se trouver là, @ en voit seulement la trace ou l'apprend. Arrête-toi là.");
  if(p.cut) facts.push("Arrête le récit à " + hour(p.to) + " : " + p.cut + ".");
  if(!p.event) facts.push(p.air === "nuisance" || p.air === "pleasant" ? "Un détail au choix, en une demi-phrase, sans suite, seulement s'il est crédible dans ce lieu et à ce moment, sinon aucun : " + p.small.join(" / ") + "." : p.jolt ? "L'action de @ est interrompue avant sa fin, à " + hour(p.to) + " : il restait encore environ " + p.jolt + " minutes. Raconte d'abord ce qui précède, puis, sous une forme crédible ici : " + p.occasion + ". Montre-le par un acte ou une parole, sans reprendre ces mots-là, et arrête-toi là : ni la fin de l'action, ni la réaction de @, qui appartient au joueur." + (p.home && (alone || night >= 22 || night < 7) ? " Personne ne vient frapper : ce ne peut être qu'un message, un appel ou quelqu'un qui vit ici." : "") : p.air === "occasion" ? (p.sleep ? "Au cours de la scène" : "Tout à la fin de la scène, une fois l'action racontée") + ", si c'est crédible : " + p.occasion + ". Montre-le par un acte ou une parole, sans reprendre ces mots-là." + (p.sleep ? "" : " Arrête-toi là, sur cet acte ou cette parole : la réaction de @ appartient au joueur.") + (p.home && (alone || night >= 22 || night < 7) ? " Ici et maintenant, personne ne vient frapper : ce ne peut être qu'un message, un souvenir, un objet, ou quelqu'un qui vit ici." : "") : bit ? "Aucun incident grave, aucune mauvaise nouvelle." : p.talk ? "Rien n'interrompt la conversation : ni visite, ni bruit, ni incident." : "Rien d'autre n'arrive : aucun incident, aucune mauvaise nouvelle, aucune visite. Laisse le moment tranquille.");
  var tell = traitsOf(g).find(function(t) { return t.act; }); if(tell) facts.push("Détail à montrer en passant, avec tes propres mots, sans jamais l'expliquer : " + fill(life, tell.act) + ".");
  var again = refrains(g), quoted = (text.match(/«[^»]*»|"[^"]*"|“[^”]*”/g) || []).join(" ");
  if(quoted) facts.push("C'est @ qui dit ceci, à voix haute, et personne d'autre ne le dit à sa place : " + quoted);
  var fetish = tiredTics(g, folkOf(g).map(function(x) { return x.name; })); if(fetish.length) facts.push("Déjà trop entendu : dans cette scène, personne ne dit " + fetish.map(function(x) { return "« " + x + " »"; }).join(", ") + ". Sa façon de parler passe par le rythme et les idées.");
  // Une chose qu'on laisse passer se sait dans le récit, pas seulement dans les comptes.
  var gone2 = p.sleep || p.wait ? [] : g.duties.filter(function(d) { return !d.body && !d.at && !d.promise && !d.cost && d.id !== p.duty && d.due > p.from && d.due <= p.to && !names(d, text); }).slice(0, 1); if(gone2.length && p.to - p.from >= 45 * M) facts.push("@ laisse passer l'heure de ceci sans le faire, et s'en rend compte vers la fin, en une phrase : " + gone2[0].what + ".");
  if(p.aimed && !quoted) facts.push("Tout ce que le joueur écrit ici est dit à voix haute par @, à la personne à qui cela s'adresse.");
  var close = facedBy(g, p).map(function(x) { return x.name; }).concat(near, present(g, text + (p.event ? " " + eventOf(g, p).text : "")).map(function(x) { return x.name; })).filter(function(n, i, all) { return all.indexOf(n) === i && n !== p.absent; });
  return fill(life, "Tu racontes un récit dont le joueur est la conscience du héros, @. C'est un roman qui s'écrit page après page : mis bout à bout, tes textes se lisent seuls, sans l'application et sans les phrases du joueur. Écris en français, au présent, à la première personne : c'est @ qui raconte, « je » est toujours @, " + (life.she ? "au féminin" : "au masculin") + ", même si le récit plus bas dit « tu ». Entre guillemets ou après un tiret, « je » est la personne qui parle.\n\n" + sheet(g, true) + pastNotes(g, close) + feelNotes(g, close) + address(g, close)
    + (p.talk && soonList(g, p) ? "\n\nCE QUE @ A DE PRÉVU, seulement si la conversation y vient : " + soonList(g, p) + "." : "") + "\n\nAVANT CETTE SCÈNE : " + when(g.t) + ". Lieu : " + g.place + ". Humeur : " + moodWord(mood(g)) + ".\nCE QUI PÈSE OU PORTE : " + openLines(g).join(" ; ") + "."
    + (g.past.length ? "\nDÉJÀ ARRIVÉ : " + g.past.slice(-20).join(" ; ") + "." : "") + (secrets.length ? "\nCE QUE LES AUTRES IGNORENT, sauf si @ le dit dans cette scène : " + secrets.join(" ; ") + "." : "")
    + "\n\nRÉCIT JUSQU'ICI (une ligne qui commence par > est la demande du joueur, pas le récit) :\n" + storyTail(g, 9000)
    + "\n\nCE QUE LE HÉROS TENTE MAINTENANT :\n" + nowOnly(text, p.next)
    + "\n\nCE QUI EST DÉCIDÉ (à respecter, sans parler de dé ni de jeu) :\n- " + how + "\n- La scène va de " + hour(p.from) + " à " + hour(p.to) + ", " + daypart(p.to) + (p.to - p.from > 12 * H ? ", " + when(p.to) : "") + ". N'écris pas l'heure en chiffres ; si du temps a passé, dis-le en quelques mots.\n" + facts.map(function(f) { return "- " + f; }).join("\n")
    + "\n\nRÈGLES :\n"
    + "- Enchaîne avec la dernière phrase du récit, comme si la page n'avait pas été tournée : même moment, mêmes gens, même sujet. Si l'on change d'heure ou de lieu, passe de l'un à l'autre en quelques mots. Chaque phrase découle de la précédente ; pas de constats posés côte à côte.\n"
    + "- Le lecteur ne verra pas la phrase du joueur : ce que @ fait et dit doit être dans ton récit. Raconte l'acte avec tes mots. Ses paroles, écris-les en réplique, à leur place dans l'échange : même sens, mêmes mots forts, rien d'ajouté ni d'adouci, tournées comme @ les dirait à voix haute. Si le joueur résume (« je lui raconte ma journée »), une réplique ou deux suffisent, sans inventer de fait. Puis raconte ce qui en découle. Si le joueur a écrit ce que fait quelqu'un d'autre, ce n'est qu'un espoir : cette personne réagit comme quelqu'un d'ordinaire, selon ses raisons et le résultat décidé.\n"
    + "- N'ajoute à @ aucune décision, aucun accord, aucun aveu, aucune promesse, aucune tâche que le joueur n'a pas écrits, aucune pensée en mots : « je » dit ce qu'~il fait, perçoit et sent, sans s'analyser ni commenter sa vie. Si quelqu'un lui demande, lui propose ou lui offre quelque chose et que le joueur n'y a pas répondu, @ ne répond ni par un mot, ni par un signe de tête, ni par un geste : la scène s'arrête sur la demande. « Je » ne sait pas ce que les autres pensent ou cachent : montre leurs gestes, leurs paroles, rien de plus. Son corps et son humeur peuvent réagir d'eux-mêmes : montre-le sans l'expliquer.\n"
    + (p.talk ? "- La conversation porte la scène : deux à cinq répliques en tout, en paragraphes commençant par un tiret. On répond d'abord à ce qui vient d'être dit, puis on relance, on demande, on taquine, on n'est pas d'accord : chacun a son avis et sa raison d'être là. Peu de gestes entre les répliques, aucune sensation obligée. Finis sur une réplique ou un silence auquel @ peut répondre.\n- Si cela vient naturellement, quelqu'un peut proposer de se revoir, ou de déplacer ce qui était prévu, en disant quand. @ ne dit oui que si le joueur l'a écrit.\n" : "- Une seule sensation, précise et nouvelle" + (p.sense ? ", plutôt par " + p.sense : "") + ", liée à ce qui change dans cette scène. Pas de décor d'ambiance.\n")
    + (again.length ? "- Images déjà employées, interdites ici : " + again.join(", ") + ".\n" : "")
    + SPEECH
    + "- Une ou deux personnes agissent, pas plus, et seulement si elles sont là ; si @ est seul~e, ~il reste seul~e. Quelqu'un d'inconnu ne porte pas le nom de famille de @ et ne connaît pas son prénom. Ne passe pas le groupe en revue : ceux qui n'ont rien à faire ne sont pas cités.\n"
    + (tired.length ? "- Déjà vus dans les deux dernières scènes, laisse-les de côté sauf s'ils sont indispensables : " + tired.join(", ") + ".\n" : "")
    + (old.words.length ? p.talk ? "- Décor et objets déjà montrés, n'en reparle plus : " + old.words.filter(function(w) { return norm(text).indexOf(norm(w)) < 0; }).slice(0, 15).join(", ") + ".\n" : "- Mots usés, à éviter : " + old.words.join(", ") + ".\n" : "")
    + "- Quelqu'un vu plus tôt n'est là que s'il a une raison d'y être à cette heure. S'il est tard, ou si du temps a passé, il est parti.\n"
    + "- Il se passe quelque chose de concret : un geste, une phrase, un résultat. Ne répète pas ce qui a déjà été montré.\n"
    + kinNames(g)
    + "- On sait toujours qui parle : à la première réplique de chacun, dis-le (« je réponds », « dit Untel »), puis plus rien tant que c'est clair, et nomme qui agit.\n"
    + (p.trip || p.sleep || p.part ? "" : "- @ ne bouge pas d'ici : ~il ne part pas, ne rentre pas, ne se met pas en route, sauf si le joueur l'a écrit. Il n'accepte rien d'un signe de tête.\n".replace("Il n'accepte", life.she ? "Elle n'accepte" : "Il n'accepte"))
    + "- Les autres sont des gens ordinaires, plutôt retenus, pris par leur propre journée. À un geste banal, une réponse banale : courte, parfois distraite. " + (p.talk ? "À une vraie question, une vraie réponse. " : "") + "Personne n'incarne un trait de caractère. Ni tic nerveux, ni objet tripoté, ni regard fuyant, ni élan soudain, ni compliment, ni émotion visible, sauf si un évènement de cette scène le justifie vraiment.\n"
    + (tics.length ? "- Réactions déjà trop vues, à ne pas reprendre : " + tics.join(", ") + ".\n" : "")
    + "- Les gens ont leurs raisons. Ils ne savent que ce qu'ils ont vu ou entendu, et ne devinent pas le reste. Ils ne pardonnent pas vite. " + life.talk + "\n"
    + (g.follows.length ? "- Ce qui travaille @ n'est ni une faute ni une leçon : montre-le sans juger. Aucun chiffre sur le corps, aucun conseil.\n" : "")
    + (Object.keys(g.ties).length ? "- Chacun se conduit selon ce qu'il pense maintenant de @ et ce qu'il y a eu entre eux : cela se sent dans ce que cette personne accepte, dit ou tait, sans être rappelé, appuyé ni résumé.\n" : "")
    + (g.purse ? "- L'argent se dit en " + g.purse.unit + ", avec des prix crédibles. @ ne paie rien et ne reçoit rien que le joueur n'ait voulu.\n" : "")
    + "- N'invente aucun drame. Une scène calme est une bonne scène.\n"
    + "- Longueur : " + (p.talk ? "90 à 180" : p.part ? "120 à 200" : p.wait || span <= 5 ? "40 à 80" : span <= 30 ? "60 à 120" : "100 à 180") + " mots.\n"
    + (g.kit ? "- Les vêtements et l'allure n'apparaissent que s'ils changent quelque chose dans cette scène. Personne ne voit ni ne commente ce qui est caché. @ n'a en main, en poche et dans son sac que ce qui est écrit.\n" : "")
    + (Object.keys(g.souls).length ? "- L'apparence de quelqu'un tient en un détail, quand il entre en scène ou si elle change quelque chose ; ne la redis pas ensuite.\n" : "")
    + "- Si @ ou une autre personne a moins de dix-huit ans : ni séduction, ni trouble, ni regard sur son corps.\n"
    + "" + (p.talk && !BYES.test(norm(text)) ? "- La conversation n'est pas finie : personne ne s'en va, personne ne raccroche. Ta dernière ligne est une réplique adressée à @, sans rien après.\n" : "") + "- Finis simplement, sans question au joueur, sans choix proposé, sans morale. Écris seulement le récit.");
}
// Le modèle glisse parfois un mot anglais dans une phrase française ; entre guillemets, il est légitime.
// « own » surgit partout, même dans un dialogue.
function dropOwn(s) { return s.replace(/((?<![A-Za-zÀ-ÿ])(?:my|your|our|his|her|its|their|on) own(?![A-Za-zÀ-ÿ]))| ?(?<![A-Za-zÀ-ÿ])own'?(?![A-Za-zÀ-ÿ])/gi, "$1"); }
function dropEnglish(s, mark) { return dropOwn(s).split(/(«[^»]*»?|"[^"]*"?|“[^”]*”?)/).map(function(x, i) { return i % 2 ? x : x.replace(/ ?(?<![A-Za-zÀ-ÿ])(?:own[a-zà-ÿ]*|leased?|mindful|remains?|still|was|were|the|and|with|while|his|her|nearby|eyes|sleepy|hands?|into|from|then|your|their|this|that|through|towards?|[a-z]{4,}ly|[a-z]{4,}(?<!pi)ed)(?![A-Za-zÀ-ÿ])/g, mark || ""); }).join(""); }
function cleanStory(s, mark) {
  return dropEnglish((s || "").replace(/ ?(?<![A-Za-zÀ-ÿ])containing(?![A-Za-zÀ-ÿ])/g, " contenant").replace(/(\S+) ?[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+ ?(?:\1(?= ) )?/g, "$1 "), mark).replace(/(?<![A-Za-zÀ-ÿ])([Nn])e (?=[aeiouyéèêà])/g, "$1'").replace(/(?<![A-Za-zÀ-ÿ])([a-zà-ÿ]{2,}e)-je(?![a-zà-ÿ])/g, "je $1").replace(/(?<![A-Za-zÀ-ÿ])répond-je(?![a-zà-ÿ])/g, "je réponds").replace(/(?<![A-Za-zÀ-ÿ])([a-zà-ÿ]{3,}[bcdfgklmnprtvz])ss(?![A-Za-zÀ-ÿ])/g, "$1s").replace(/(?<![A-Za-zÀ-ÿ])une? (?=l['’])/g, "").replace(/(?<![A-Za-zÀ-ÿ])etly(?![A-Za-zÀ-ÿ])/g, "et il").replace(/(?<![A-Za-zÀ-ÿ])([a-zà-ÿ]{4,})ity(?![A-Za-zÀ-ÿ])/g, "$1ité").replace(/,(?:\s*,)+/g, ",").replace(/,([.!?])/g, "$1").replace(/([a-zà-ÿ]),(?=[a-zà-ÿ])/gi, "$1, ").replace(/\*\*/g, "").replace(/^\s*(?:récit|scène|suite)\s*:\s*/i, "").replace(/\n+\s*(?:que fais-tu|que faites-vous|qu'est-ce que tu fais)[^\n]*$/i, "").replace(/^\s*\(\s*(?:note|réponse|question)[^\n]*$/gim, "").replace(/\n{3,}/g, "\n\n").trim();
}
// Un récit coupé en pleine phrase s'arrête à la dernière phrase entière.
function wholeStory(s) { var m = s.match(/^[\s\S]*[.!?…»](?=\s|$)/); return m && !/[.!?…»)]$/.test(s) && m[0].length > s.length * 0.3 ? m[0].trim() : s; }

// Quand le joueur refait la même chose, l'IA recopie parfois un paragraphe déjà lu.
// L'IA met parfois « own » à la place d'un mot : une fois ôté, « t'avais oublié ton. » On lui fait remplir ces trous-là, et rien d'autre.
var GAP = /(?<![A-Za-zÀ-ÿ'’-])(?:ton|ta|tes|mon|ma|mes|son|sa|ses|les|du|des|de|au|aux|dans|sans)\s*[.!?…](?:\s|$)/, BEFOREGAP = /(?:(?<![A-Za-zÀ-ÿ'’-])(?:un|une|le|la|les|ton|ta|tes|mon|ma|mes|son|sa|ses|du|des|de|au|aux|à|dans|sans|avec|pour|sur|très|plus|pas)|[ldj]['’]) ?¤|[A-Za-zÀ-ÿ] ?¤\s*[,;]|[a-zà-ÿ]{4,}er ?¤ ?[a-zà-ÿ]/i;
function gapsIn(raw, told) {
  var cut = function(x) { return x.split(/\n+|(?<=[.!?…])\s+/).map(function(y) { return y.trim(); }).filter(Boolean); }, bare = function(x) { return norm(x).replace(/[^a-z0-9]/g, ""); }, holes = cut(cleanStory(raw || "", "¤")).filter(function(x) { return BEFOREGAP.test(x); }).map(function(x) { return bare(x.replace(/¤/g, "")); });
  return cut(told).filter(function(x) { return holes.indexOf(bare(x)) >= 0 || GAP.test(x) && !/\b(le|un|d'un|du|mon|son) (ton|son)\s*[.!?…]/i.test(x); }).slice(0, 4);
}
async function fillGaps(raw, told) {
  var bad = gapsIn(raw, told); if(!bad.length) return told;
  try {
    var rows = dropOwn(await ask("Il manque un mot ou deux dans des phrases de ce récit.\n\nRÉCIT :\n" + told + "\n\nPHRASES :\n" + bad.map(function(x, i) { return (i + 1) + ". " + x; }).join("\n") + "\n\nRécris chaque phrase, avec son numéro, en ajoutant seulement ce qui manque pour qu'elle soit complète et naturelle en français. Ne change rien d'autre. Si elle est déjà complète, recopie-la.")).split("\n");
    bad.forEach(function(x, i) {
      var line = rows.map(function(y) { return y.match(/^\W*(\d+)\s*[.):|-]\s*(.+)$/); }).find(function(y) { return y && Number(y[1]) === i + 1; }), y = line && cleanStory(line[2]).trim(); if(!y) return; if(/^[—–]/.test(x) && !/^[—–]/.test(y)) y = "— " + y.replace(/^-\s*/, "");
      var a = norm(x).match(/[a-z0-9]+/g) || [], b = norm(y).match(/[a-z0-9]+/g) || []; if(b.length < a.length || b.length > a.length + 6 || a.filter(function(w) { return b.indexOf(w) >= 0; }).length < a.length * 0.8) return;
      told = told.replace(x, function() { return y; });
    });
  } catch(e) { console.error(e); }
  return told;
}
// Le conteur met parfois les paroles du joueur dans la bouche d'un autre : « T'as passé une bonne journée ? me demande-t-elle. »
var SAYV = "(?:demande|lance|dit|fait|souffle|répond|glisse|murmure|balance|lâche|propose|ajoute|crie|chuchote|reprend|insiste|s'exclame)";
function miscast(g, told, text) {
  var said = ((text || "").match(/«[^»]*»|"[^"]*"|“[^”]*”/g) || []).map(function(x) { return norm(x).match(/[a-z0-9]{2,}/g) || []; }).filter(function(w) { return w.length > 2; }), parts = told.split(/\n\n+/), names = folkOf(g).map(function(x) { return x.name.split(" ")[0].replace(/[^\wÀ-ÿ-]/g, ""); }).filter(Boolean).join("|") || "¤"; if(!said.length) return -1;
  return parts.findIndex(function(x, i) {
    if(!/^\s*[—–-]\s/.test(x)) return false; var w = norm(x).match(/[a-z0-9]{2,}/g) || []; if(!said.some(function(q) { return q.filter(function(y) { return w.indexOf(y) >= 0; }).length >= q.length * 0.75; })) return false;
    var before = i ? parts[i - 1].trim() : "", tail = before.split(/(?<=[.!?…])\s+/).pop();
    return new RegExp(SAYV + "(?:-t)?-(?:il|elle)(?![\\wÀ-ÿ])|" + SAYV + " (?:" + names + ")(?![\\wÀ-ÿ])").test(x.replace(/’/g, "'")) || /:$/.test(before) && !spoken(before).length && !/(?<![a-z])(?:je |j')/.test(norm(tail).replace(/’/g, "'"));
  });
}
function castNote(text) { return "\n\nATTENTION : une première version donnait ces paroles à quelqu'un d'autre. C'est « je », le héros, qui les dit : " + (text.match(/«[^»]*»|"[^"]*"|“[^”]*”/g) || []).join(" ") + " Récris toute la scène : le héros dit ces mots à voix haute, puis l'autre lui répond."; }
function recast(g, told, text) {
  var i = miscast(g, told, text); if(i < 0) return told; var parts = told.split(/\n\n+/), mine = parts[i], names = folkOf(g).map(function(x) { return x.name.split(" ")[0].replace(/[^\wÀ-ÿ-]/g, ""); }).filter(Boolean).join("|") || "¤";
  mine = mine.replace(new RegExp(",?\\s*(?:me |m['’])?" + SAYV + "(?:(?:-t)?-(?:il|elle)| (?:" + names + "))(?![\\wÀ-ÿ])[^.!?]*[.!?]?"), " je lui lance."); if(mine === parts[i]) mine = mine.replace(/\.\s*$/, ",").trim() + " je lui lance.";
  if(i && /:\s*$/.test(parts[i - 1])) parts[i - 1] = parts[i - 1].replace(new RegExp(",?\\s*(?:et |puis )?(?:me |m['’])?" + SAYV + "[^,.:]{0,25}:\\s*$"), ".").replace(/:\s*$/, ".");
  parts[i] = mine; return parts.join("\n\n");
}
function dropRepeat(told, story, text) {
  var plain = function(x) { return norm(x).replace(/[^a-z0-9]+/g, " ").trim(); }, old = {};
  story.filter(function(x) { return !x.me; }).slice(-8).forEach(function(x) { x.text.split(/\n\n+/).forEach(function(y) { old[plain(y)] = true; }); });
  // Phrase par phrase aussi : le conteur recommence parfois par la fin de la scène d'avant.
  story.filter(function(x) { return !x.me; }).slice(-8).forEach(function(x) { x.text.split(/\n\n+/).forEach(function(y) { if(!spoken(y).length) y.split(/(?<=[.!?…])\s+/).forEach(function(z) { old[plain(z)] = true; }); }); });
  var near = []; story.filter(function(x) { return !x.me; }).slice(-2).forEach(function(x) { x.text.split(/\n\n+|(?<=[.!?…])\s+/).forEach(function(y) { if(!spoken(y).length) near.push(plain(y).split(" ")); }); });
  // La scène rouvre parfois sur la dernière réplique de la scène d'avant, à un mot près.
  var parts = told.split(/\n\n+/), first = plain(parts[0]).split(" "), last = story.filter(function(x) { return !x.me; }).slice(-1)[0];
  if(last && parts.length > 1 && /^\s*[—–-]\s/.test(parts[0]) && first.length > 4 && plain(text || "").indexOf(first.slice(0, 3).join(" ")) < 0 && last.text.split(/\n\n+/).some(function(y, i, all) { var w = plain(y).split(" "); return /^\s*[—–-]\s/.test(y) && (i >= all.length - 2 && w.slice(0, 3).join(" ") === first.slice(0, 3).join(" ") || first.length > 7) && first.filter(function(z) { return w.indexOf(z) >= 0; }).length >= first.length * 0.8; })) parts.shift();
  var inside = near.map(function(o) { return " " + o.join(" ") + " "; });
  var left = parts.filter(function(x) { var n = plain(x); return n.length < 30 || !old[n]; }).map(function(x) { if(spoken(x).length) { var bits = x.split(/(?<=[.!?…])\s+/); while(bits.length > 1 && !/[«»“”"]|^\s*[—–-]\s/.test(bits[0]) && plain(bits[0]).length >= 30 && old[plain(bits[0])]) bits.shift(); return bits.join(" "); } return x.split(/(?<=[.!?…])\s+/).filter(function(z) { var n = plain(z), w = n.match(/[a-z]{4,}/g) || []; return n.length < 30 || !old[n] && !inside.some(function(o) { return o.indexOf(" " + n + " ") >= 0; }) && !(w.length > 4 && near.some(function(o) { return w.filter(function(y) { return o.indexOf(y) >= 0; }).length >= w.length * 0.8; })); }).join(" "); }).filter(Boolean).join("\n\n");
  return left.length < 60 ? told : left;
}

// « Je peux jeter un œil ? » Je hoche la tête et on sort ensemble : la réponse appartient au joueur. Le récit s'arrête sur la demande.
var CONSENT = /\b(j'accepte|j'acquiesce|j'approuve|je (?:lui |leur )?(?:dis|reponds|fais signe) (?:que )?(?:oui|non)|je (?:lui |leur )?(?:tends|donne|prete|promets|refuse|cede|decline)|je (?:la|le|les) suis|je secoue la tete|je (?:(?!\b(?:elle|il|on|qui)\b)[^.!?]){0,60}?\b(?:hoche|acquiesce|accepte|opine|refuse)|(?:on|nous) (?:sort|sortons|part|partons|s'eloigne|marche|marchons|descend|va|allons) (?:[a-z]+ )?ensemble)\b/, YESNO = /^\W*(oui|ouais|non|nan|ok|okay|d'accord|bien sur|volontiers|carrement|pas de (souci|probleme)|avec plaisir|vas-y|desolee?)\b/;
function leaveOpen(told, p, text) {
  if(p.sleep || p.wait || p.trip && p.trip.after) return told;
  var said = norm(text || "").replace(/’/g, "'"); if(CONSENT.test(said) || /\b(oui|ouais|non|ok|d'accord|accepte\w*|refuse\w*|propose\w*|bien sur|volontiers)\b/.test(said)) return told;
  var parts = told.split(/\n\n+/), line = function(x) { return /^\s*[—–-]\s/.test(x); }, mine = function(x) { return /(?<![a-z])(?:je |j')(?:lui |leur )?(?:dis|demande|reponds|lance|souffle|murmure|glisse|ajoute|fais|lache|propose)\b/.test(norm(x.replace(/’/g, "'")).split(/[?!.]/).pop() || norm(x)) || /,? (?:je|j')\s?(?:lui |leur )?(?:dis|demande|reponds|lance|souffle|murmure|glisse|ajoute|fais|lache|propose)\b[^?]*$/.test(norm(x).replace(/’/g, "'")); };
  for(var i = parts.length - 2; i >= Math.max(0, parts.length - 4); i--) {
    if(!line(parts[i]) || parts[i].indexOf("?") < 0 || mine(parts[i])) continue;
    var after = parts.slice(i + 1), kept = parts.slice(0, i + 1).join("\n\n");
    // Une vraie question banale au milieu d'une longue scène n'arrête rien : seulement un accord ou un refus donné à la place du joueur.
    if(kept.length >= 120 && after.some(function(x) { var n = norm(x).replace(/’/g, "'"); return line(x) ? YESNO.test(n) : CONSENT.test(n); }) && after.filter(line).length <= 1) return kept;
  }
  return told;
}

// ───── 4. Relever ─────
function questionsFor(g, p) {
  var tr = g.trait && traitOf(g), out = [
    {key: "hurt", other: true, q: "Quelqu'un s'est-il montré blessé ou vexé par @ (un soupir, une surprise ou un agacement ne suffit pas) ?"},
    {key: "kind", other: true, q: "Quelqu'un a-t-il eu pour @ un geste personnel d'amitié ou de tendresse (faire son métier, un rire, un salut, un encouragement, un regard, une présence ou un service habituel ne compte pas) ?"},
    {key: "promise", q: "@ s'est-~il engagé~e à faire plus tard quelque chose pour quelqu'un (un geste immédiat, une menace, une vantardise, une question ou une façon de rassurer ne compte pas) ?", mine: true},
    {key: "things", q: "@ a-t-~il reçu, fabriqué, donné, perdu, abîmé ou consommé un objet" + (g.purse ? "" : ", ou reçu ou dépensé de l'argent") + " (tenir, porter ou montrer ce qu'~il avait déjà ne compte pas) ?"},
    {key: "moved", q: "@ a-t-~il enfilé, enlevé, rangé, posé, pris en main, mis dans son sac ou lavé un vêtement ou un objet à ~lui ?"}];
  if(tr) out.push({key: "hit", q: tr.hit.q, mine: tr.hit.mine, other: !tr.hit.mine && !tr.hit.total, secret: true}, {key: "ease", q: tr.ease.q, mine: tr.ease.mine, other: !tr.ease.mine, secret: true});
  if(g.purse) out.push({key: "paid", q: "De l'argent a-t-il vraiment changé de mains pour @ dans la scène : payé, acheté à crédit, reçu, emprunté, prêté, remboursé ou mis de côté (un prix annoncé, une somme promise, demandée ou refusée ne compte pas) ?"});
  var post = g.duties.find(function(d) { return d.id === p.duty; });
  if((g.purse || g.job) && !p.wait && (post && (post.job && post.job !== "hire" || /chercher de quoi/.test(post.what)) || /\b(demission\w*|embauch\w*|promot\w*|promotion|licenci\w*|je quitte (mon|ma|ce|cette)|une? (place|poste|emploi|travail)|meilleure place|mon (poste|emploi|travail)|ma place)\b/.test(norm(p.said + " " + p.stake)))) out.push({key: "post", sure: true, q: "La place de @ dans un métier a-t-elle vraiment changé dans la scène : embauché~e, promu~e, renvoyé~e, ou @ a-t-~il quitté son travail pour de bon (partir avant la fin de sa journée ou en parler ne compte pas) ?"});
  if(p.exam && !g.body.known) out.push({key: "exam", q: "Quelqu'un qui s'y connaît (" + L(g).body.expert + ") a-t-il examiné " + L(g).body.of + " ?"});
  L(g).marks.forEach(function(x) { out.push({key: "mark:" + x.key, q: x.q}); });
  g.lines.forEach(function(l) { if(l.q) out.push({key: "line:" + l.key, q: l.q, mine: l.mine, sure: l.sure}); });
  g.duties.slice().sort(function(a, b) { return (b.id === p.duty) - (a.id === p.duty) || (a.at || a.due) - (b.at || b.due); }).forEach(function(d) {
    if(d.id === "sleep" && (!p.sleep || p.to - p.from < 2 * H)) return; // se mettre au lit n'est pas avoir dormi
    if(d.at && d.at > p.to || p.wait && d.id === p.duty) return;
    out.push({key: "duty:" + d.id, q: d.q, mine: true});
  });
  var early = p.ahead && g.duties.find(function(d) { return d.id === p.ahead; });
  if(early) out.splice(4, 0, {key: "ahead", mine: true, q: "@ a-t-~il déjà fait en entier, en avance, ceci : " + early.what + " (s'y préparer ne compte pas) ?"});
  if(!g.kit) out = out.filter(function(x) { return x.key !== "moved"; });
  out.splice.apply(out, [4, 0].concat(siteQuestions(g, p)));
  return out.slice(0, 15).map(function(x) { x.q = fill(L(g), x.q.replace(/~lui/g, L(g).she ? "elle" : "lui")); return x; });
}
// Les autres traits cachés se lisent à part, avec les suivis.
function secretQuestions(g) {
  return (g.more || []).reduce(function(out, t) { var d = traitOf(g, t), k = traitKey(t); return out.concat({key: "hit:" + k, q: d.hit.q, mine: d.hit.mine, other: !d.hit.mine && !d.hit.total, secret: true}, {key: "ease:" + k, q: d.ease.q, mine: d.ease.mine, other: !d.ease.mine, secret: true}); }, [])
    .map(function(x) { x.q = fill(L(g), x.q.replace(/~lui/g, L(g).she ? "elle" : "lui")); return x; });
}
function readPrompt(g, scene, qs, next) {
  return "Tu tiens l'état d'un jeu de rôle. Lis la scène, puis réponds aux questions sur ce qui s'y passe vraiment.\n\n"
    + "CONTEXTE : dans la scène, « je » désigne toujours " + L(g).name + ", " + L(g).who + " (« tu » dans les scènes anciennes), sauf dans une réplique, où « je » est la personne qui parle. Une ligne qui commence par > est ce que le héros tente ou dit ; ce qui suit montre ce qui arrive vraiment, et redit souvent ses paroles avec d'autres mots : elles restent les siennes." + (next ? " Pas encore arrivé, seulement annoncé : " + next + "." : "") + hazeNote(g) + "\n\nSCÈNE :\n" + scene + "\n\nQUESTIONS :\n"
    + qs.map(function(x, i) { return (i + 1) + ". " + x.q; }).join("\n")
    + "\n\nRÈGLES :\n- Réponds seulement d'après la scène.\n- « oui » si la scène le montre, « en partie » si c'est commencé ou incomplet, « non » si la scène ne le montre pas.\n"
    + "- La personne est celle qui fait ou dit la chose. Vérifie bien qui agit. Si la réponse est non, écris : personne.\n"
    + "- La citation est copiée mot à mot de la scène, courte. Si la réponse est non, écris : aucune.\n- Une intention, un projet ou un geste qui s'arrête avant la fin ne vaut pas oui.\n\n"
    + "FORMAT : une ligne par question, quatre parties séparées par une barre verticale, sans rien d'autre.\nnuméro | oui, en partie ou non | personne | citation\nExemple : 1 | oui | Marie | Marie ferme la porte\n"
    + "Écris exactement " + qs.length + (qs.length > 1 ? " lignes, de 1 à " + qs.length : " ligne") + ".";
}
function parseReading(text) {
  var out = {answers: {}, free: ""}, inFree = false;
  (text || "").split("\n").forEach(function(line) {
    var clean = line.replace(/\*\*/g, "").trim(), f = clean.match(/^[-\s]*libre\s*:\s*(.*)$/i);
    if(f) { out.free = f[1]; inFree = true; return; }
    if(inFree) { if(clean && !out.free) out.free = clean; return; }
    var m = clean.replace(/^\|\s*/, "").match(/^(\d{1,2})\s*[.)]?\s*[|:]?\s*(.+)$/);
    if(!m || clean.indexOf("|") < 0) return;
    var parts = m[2].replace(/\|\s*$/, "").split("|").map(function(s) { return s.trim(); }), a = norm(parts[0]);
    var said = /^en partie|^partiel/.test(a) ? "en partie" : /^oui\b/.test(a) ? "oui" : /^non\b/.test(a) ? "non" : "";
    if(said && !out.answers[m[1]]) out.answers[m[1]] = {said: said, who: parts[1] || "", quote: parts.slice(2).join(" | ")};
  });
  return out;
}
function quoteFound(quote, scene) {
  var text = norm(scene), bits = norm(quote).split(/\s*(?:\.\.\.|\/)\s*/).map(function(b) { return b.replace(/^[\s.,;:!?()>]+|[\s.,;:!?()]+$/g, ""); }).filter(function(b) { return b.length > 2; });
  return bits.length > 0 && bits.every(function(b) { return text.indexOf(b) >= 0; });
}
// Un regard, un sourire ou une main qui se retire n'est pas un geste d'affection.
function warmth(quote) {
  var n = norm(quote);
  if(/\b(retire|repousse|lache)\w* (lentement |brusquement |doucement )?(sa|ses|son|ma|mon|la|les) (mains?|bras|doigts)\b/.test(n)) return false;
  return !/\b(regard|souri|observ|yeux|hoche)/.test(n) || /\b(main|bras|epaule|joue|serr|donn|offr|pos|embrass|gliss|blott|prend|tend|accroch)/.test(n);
}
var SORRY = /\b(pardon\w*|excus\w*|desolee?|regrett\w*|oublie[sz]? (mes|ce que j))/;
// « Dis-moi ce que je peux faire » ou « tu veux que je vienne ? » n'engage à rien.
function vow(quote, text) {
  var n = norm(quote).replace(/^[\s—–-]+/, ""), t = norm(text), i = t.indexOf(n), tail = i < 0 ? "" : (t.slice(i + n.length).match(/^[^.!?]*[.!?]?/) || [""])[0];
  if(/\b(ne |n')?(t'|te |vous |l'|le |la |les )oublie(rai)? pas\b|\bt'inquiete\b|\bvous inquietez\b/.test(n)) return false; // rassurer n'est pas promettre
  return !(/\?/.test(n + tail) || /^[a-z]+-(moi|nous|lui|toi|le|la|les|leur)\b/.test(n) || /\b(est-ce que|[a-z]+-tu|[a-z]+-vous)\b/.test(n));
}
// Une réponse ne compte que si sa citation existe et si la bonne personne agit.
// Ce que le héros sent ou fait malgré lui est l'effet d'un trait, pas sa cause.
var OWNBODY = /^(mon|ma|mes) (ventre|gorge|coeur|mains?|doigts?|epaules?|machoires?|nuque|souffle|respiration|poitrine|poings?|dos)\b|^(?:je sens|sentant) (?:mon|ma|mes)\b|^(?:je sens|sentant) .*\bm'envahi|^je (me recoiffe|hoche|serre les|baisse les yeux|m'excuse sans)/;
// « Elle s'exclame que je suis la meilleure » : l'éloge parle du héros, pas d'un autre.
function aboutHero(quote, scene) { var q = norm(quote).replace(/^[\s.,;:!?«»"—–-]+|[\s.,;:!?«»"]+$/g, ""), f = phrases(scene).map(norm).find(function(x) { return x.indexOf(q) >= 0; }) || q; return /\b(je suis|j'ai|tu es|tu as|vous etes|vous avez|t'es|c'est toi)\b/.test(f); }
// Le conteur redit les paroles du joueur à sa façon : la moitié des mots qui comptent suffit à les reconnaître.
function sameWords(quote, said) { var cut = function(x) { return (norm(x).match(/[a-z]{4,}/g) || []).map(function(w) { return w.slice(0, 5); }); }, w = cut(quote), v = cut(said), n = w.filter(function(x) { return v.indexOf(x) >= 0; }).length; return n > 1 && n >= w.length / 2; }
function judge(g, qs, parsed, scene, next, said) {
  return qs.map(function(x, i) {
    var a = parsed.answers[i + 1], r = {key: x.key, q: x.q, secret: x.secret, sure: x.sure, said: a ? a.said : "", who: a ? a.who : "", quote: a ? a.quote : "", why: "", ok: ""};
    if(!a) { r.why = "illisible"; return r; }
    if(a.said === "non") { r.ok = "non"; return r; }
    // « je le pose » pour « le pose », « Nadia pose » pour « Elle pose » : seul le sujet a été rétabli.
    var core = norm(a.quote).replace(/^[\s«"]*/, ""), lead = ["je ", "j'", "il ", "elle ", "tu "].concat(folkOf(g).map(function(y) { return norm(y.name) + " "; })).find(function(y) { return core.indexOf(y) === 0; }), rest = lead ? core.slice(lead.length) : "";
    if(!quoteFound(a.quote, scene) && !(rest.split(" ").length >= 4 && quoteFound(rest, scene))) r.why = "citation introuvable";
    else if(next && quoteFound(a.quote, next)) r.why = "seulement annoncé";
    else if(x.key === "kind" && /^je\b|^j'/.test(norm(a.quote))) r.why = "geste du héros";
    else if(x.key === "kind" && !warmth(a.quote)) r.why = "un simple regard";
    else if(x.key === "promise" && said && !quoteFound(a.quote, said) && !(isHero(g, a.who) && sameWords(a.quote, said))) r.why = "pas dit par le joueur";
    else if(x.key === "promise" && !vow(a.quote, said || scene)) r.why = "une demande, pas un engagement";
    else if(/^(hurt|(bad|sore):.+)$/.test(x.key) && SORRY.test(norm(a.quote))) r.why = "des excuses";
    else if(/^(bad|good):/.test(x.key) && !/(^|[^a-z])(je|j')(?![a-z])/.test(norm(a.quote)) && !/[«»"“”—]/.test(a.quote) && !(said && quoteFound(a.quote, said))) r.why = "pas un acte du héros";
    else if(/^bad:/.test(x.key) && /^je (reste|regarde|observe|attends|ecoute|suis|sens|vois|entends)\b/.test(norm(a.quote))) r.why = "pas un tort";
    else if(x.secret && /une autre personne/.test(norm(x.q)) && aboutHero(a.quote, scene)) r.why = "il s'agit du héros";
    else if(x.secret && !x.mine && OWNBODY.test(norm(a.quote))) r.why = "son propre corps";
    else if(/^(hurt|bad:.+)$/.test(x.key) && /\b(souri[ts]?|sourire|amicale?(ment)?|chaleureu\w*|gentiment)\b/.test(norm(a.quote)) && !/\b(moqu\w*|mepris\w*|narquois\w*|ironi\w*|froid\w*|forc\w*|efface\w*|disparai\w*|fige\w*|perd\w*)/.test(norm(a.quote))) r.why = "un geste aimable";
    else if(x.other && said && quoteFound(a.quote, said)) r.why = "paroles du héros";
    else if(x.mine && !isHero(g, a.who) && !(said && quoteFound(a.quote, said))) r.why = "autre personne";
    else r.ok = a.said;
    return r;
  });
}

// ───── 5. Appliquer ─────
function isHero(g, who) { var n = norm(who); return /\b(je|moi|tu|toi|heros|heroine|joueur|joueuse)\b/.test(n) || norm(L(g).full).split(" ").some(function(w) { return w.length > 2 && n.split(/[^a-z]+/).indexOf(w) >= 0; }); }
function personName(g, who) {
  var n = norm(who), p = folkOf(g).find(function(x) { return named(x.name, n); });
  return p ? p.name : isHero(g, who) || /^(personne|aucun|aucune)?$/.test(n) ? "" : short(who, 30);
}
function apply(g, text, p, answers, things, met, told) {
  var changes = [], say = function(s) { changes.push(s); }, got = {}, startLines = g.lines.map(function(l) { return l.key; });
  (answers || []).forEach(function(a) { got[a.key] = a; });
  var yes = function(k) { return !!got[k] && got[k].ok === "oui"; }, some = function(k) { return !!got[k] && (got[k].ok === "oui" || got[k].ok === "en partie"); };
  if(p.cut && p.cutId) g.duties.forEach(function(d) { if(d.id === p.cutId) d.warn = (d.warn || 0) + 1; });
  // Un café bu n'est pas un repas.
  if(got["duty:eat"] && /\b(bois|boire|bu|avale|gorgees?|verre|tasse|cafe|the)\b/.test(norm(got["duty:eat"].quote)) && !/\b(mang\w*|croqu\w*|mord\w*|devor\w*|grignot\w*|dejeun\w*|din\w*|repas|pain|soupe|assiette|plat|bouchees?|tartines?|gateau\w*|croissant\w*|sandwich\w*)\b/.test(norm(text + " " + (told || "")))) delete got["duty:eat"];
  if(p.body) { g.bodyAt = p.to; say("réaction du corps"); }
  keepInvite(g, p, say); var agreed = applyMeets(g, p, (things || []).meets, say);
  var tardyOne = p.tardy && g.duties.find(function(d) { return d.id === p.tardy.id; });
  if(tardyOne) { g.lateFor = tardyOne.id; if(p.tardy.min <= 60) tardyOne.due = Math.max(tardyOne.due, p.to + 20 * M); } // on n'est pas encore refusé, mais cela se voit
  if(p.tardy) addLine(g, {key: "tardy", what: "Je suis arrivé~e en retard : " + p.tardy.what, w: -3, life: "fade"}) && say("en retard de " + p.tardy.min + " min : " + p.tardy.what);
  // Quitter son poste se sent en partant, pas des heures après. Revenir le reprend.
  if(p.trip && !p.wait && g.map) g.duties.forEach(function(d) { if(d.spent && !d.left && !(d.seen && d.exam === "study") && d.where === g.map.here && p.trip.to !== d.where && d.at + d.long * M > (p.trip.after ? p.to - p.trip.min * M : p.from) + 10 * M) { d.left = p.trip.after ? p.to - p.trip.min * M : p.from; addLine(g, {key: "left", what: "J'ai quitté mon poste avant la fin : " + d.what, w: -3, life: "fade"}); say("quitté avant la fin : " + d.what); } });
  applyLeave(g, p, say); g.t = p.to; if(p.place) g.place = p.place; applyTrip(g, p, say); if(p.door && g.map && !g.map.road) { g.out = true; g.place = "devant, " + g.map.here; }
  g.duties.forEach(function(d) { if(onlyOpened(p, d) && (d.id === p.duty || present(g, d.what).some(function(x) { return x.name === p.opens.who; }))) { delete got["duty:" + d.id]; d.due = Math.max(d.due, g.t + 45 * M); } });
  g.duties.forEach(function(d) { if(d.left && g.map && !g.map.road && d.where === g.map.here && g.t < d.at + d.long * M) { d.gone = (d.gone || 0) + Math.round((p.start - d.left) / M); delete d.left; dropLine(g, "left"); say("revenu à : " + d.what); } }); g.sense = p.sense; if(p.wait) g.asked[p.duty] = true; if(p.air !== "calm") g.airAt = g.t;

  things = settleThings(g, p, things);
  (things || []).forEach(function(x) {
    var i = x.from ? g.things.indexOf(x.from) : -1;
    if(x.from && i < 0) return;
    if(x.from && !x.to && told && !inScene(x.from, text + "\n" + told)) return; // le pain mangé n'est pas la boîte de tomates
    var kept = g.kit && g.kit.find(function(y) { return y.label === (x.from || ""); });
    if(kept && x.to) { markState(kept, (x.to.match(/ \(([^()]*)\)$/) || ["", x.to.replace(x.from, "")])[1]); kept.label = x.to; }
    if(g.kit && !x.from) g.kit.push(Object.assign({label: x.to, at: "hand", spot: "", kg: 0.3, size: 1, since: g.t, days: 0}, x.item || (wearable(x.to) ? guessWear(x.to) : {}), {label: x.to}, x.where || {}, x.where && x.where.at === "worn" && !wearable(x.to) && !x.item ? {wear: true, layer: 0, zones: [], feel: 0, says: "", looks: [], style: "", stops: [], min: 1} : {}));
    if(!x.from) g.things.push(x.to); else if(x.to) g.things[i] = x.to; else g.things.splice(i, 1);
    var on = !x.from && g.kit && g.kit[g.kit.length - 1]; if(on && on.at === "worn" && on.layer === 2) wornNow(g).forEach(function(y) { if(y !== on && sameRank(y, on) && y.zones.some(function(z) { return /^(bassin|jambes|pieds)$/.test(z) && on.zones.indexOf(z) >= 0; })) moveThing(g, y.label, "home"); });
    say(!x.from ? "reçu : " + x.to : x.to ? "changé : " + x.from + " → " + x.to : "parti : " + x.from);
  });

  // Le résultat de l'acte
  if(p.roll) { var good = /^réussi/.test(p.result), big = p.hard !== "limite"; addLine(g, {key: "act" + g.n, what: (good ? "Réussi : " : "Raté : ") + p.stake, w: good ? (big ? 7 : 3) : (p.result === "désastre" ? -7 : -3), life: "fade"}); }
  if(p.event) { var ev = eventOf(g, p); g.events.push(p.event.id); effect(g, ev); say(fill(L(g), ev.text)); }
  L(g).marks.forEach(function(x) { if(!yes("mark:" + x.key)) return;
    var who = x.key + ":" + norm(personName(g, got["mark:" + x.key].who)); // la même personne ne compte qu'une fois
    if((x.but || []).indexOf(personName(g, got["mark:" + x.key].who)) >= 0) return;
    if(g.met.indexOf(who) < 0) { g.met.push(who); g.marks[x.key] = (g.marks[x.key] || 0) + 1; say("noté : " + who); } });

  // Le corps
  var body = L(g).body, ache = getLine(g, "body");
  if(p.worse) { g.body.g = Math.min(body.levels.length - 1, g.body.g + 1); g.body.known = false; addLine(g, {key: "body", what: body.bad, w: -7, life: "hold"}); say("aggravé : " + body.of); }
  else if(p.effort >= 2 && ache && body.warm) ache.quiet = g.t + 2 * H;
  if(some("exam")) {
    var level = body.levels[g.body.g], care = level.care;
    g.body.known = true; say("examiné : " + body.of);
    if(care) g.duties.push(Object.assign({}, care, {id: "care", due: nextAt(g.t - H, 23)}));
    if(level.rest) {
      var back = g.t + level.rest * DAY;
      addLine(g, {key: "rest", what: "Mon corps doit se reposer", w: level.rest < 7 ? -3 : -7, life: "hold", until: back});
      g.duties = g.duties.filter(function(d) { return !(d.mark === "effort" && d.at < back); });
    }
  }

  // Une nuit que le conteur n'a pas finie de raconter est quand même une nuit.
  if(p.sleep && p.to - p.from >= 3 * H && !yes("duty:sleep")) got["duty:sleep"] = {key: "duty:sleep", ok: "oui", who: L(g).name, quote: ""};
  if(longDay(g, p) && !yes("duty:eat")) got["duty:eat"] = {key: "duty:eat", ok: "oui", who: L(g).name, quote: ""}; // une pause suffit
  // Les attentes
  var bad = /^(raté|désastre|impossible)$/.test(p.result), whole = {}, kept = [], lost = [], part = [], born = "", rows = (things || []).money, bossWas = g.job && g.job.boss && g.ties[g.job.boss] ? g.ties[g.job.boss].w : 0;
  g.duties.forEach(function(d) { if(d.body || d.at || d.id !== p.duty || p.cut || bad || yes("duty:" + d.id) || !some("duty:" + d.id)) return; d.half = (d.half || 0) + 1; if(d.half > 1) whole[d.id] = true; else say("à moitié : " + d.what); });
  g.duties = g.duties.filter(function(d) {
    if(d.cost && g.purse) {
      var bill = g.purse.costs.find(function(c) { return c.what === d.cost; }); if(d.id !== p.duty && !paysFor(g, p, d.cost, bill && bill.who)) return true;
      if(bill && yes("duty:" + d.id) && g.purse.cash + g.purse.saved < (bill.sum - (bill.got || 0)) * 0.9) { say("pas de quoi payer : " + d.cost); return true; } // la scène a payé avec un argent qui n'existe pas
    }
    // Un morceau d'une longue obligation : elle reste dans l'emploi du temps jusqu'à sa fin.
    var over = d.at + (d.long || 0) * M;
    if(d.id === p.part && p.result !== "impossible") { if(!d.spent) say("commencé : " + d.what); d.spent = (d.spent || 0) + Math.max(1, Math.round((p.to - Math.max(p.start, d.at)) / M)); d.part = true; d.due = Math.max(d.due, over); return true; }
    // Déjà sur place quand l'heure sonne : le service commence, sans couper ce qu'on faisait.
    if(starts(g, p, d)) { d.spent = 1; d.due = Math.max(d.due, d.at + d.long * M); say("commencé : " + d.what); }
    // Rester sur place pendant son service, à parler ou à autre chose, c'est encore y être.
    var stood = p.trip ? p.trip.after ? p.trip.from : "" : g.map && !g.map.road ? g.map.here : "", till = p.trip && p.trip.after ? p.to - p.trip.min * M : p.to;
    if(p.trip && p.trip.after && d.round && d.long >= 60 && !d.spent && d.where === stood && d.at < till && d.at + d.long * M > p.from) { d.spent = 1; d.due = Math.max(d.due, d.at + d.long * M); }
    if(d.spent && !(d.left && d.left < till) && d.id !== p.duty && !p.sleep && stood && d.where === stood) { d.spent += Math.max(0, Math.round((Math.min(till, d.at + d.long * M) - Math.max(p.from, d.at)) / M)); if(d.spent >= d.long * 0.6 && !(d.part && p.to < over - 10 * M)) { kept.push(d); say("fait : " + d.what); g.done = (g.done || []).concat(d.what).slice(-10); return false; } return true; }
    if(d.part && d.id !== p.duty && d.spent >= d.long * 0.6 && (d.left || p.to >= over)) { kept.push(d); say("fait : " + d.what); g.done = (g.done || []).concat(d.what).slice(-10); return false; }
    // Une séance commencée compte ; un appel commencé n'est pas un appel passé.
    // Être à son poste à l'heure où il commence, c'est y être, même si la lecture ne le dit pas.
    var onsite = d.long >= 60 && d.at && p.to > d.at && !p.sleep && !p.wait && g.map && !g.map.road && d.where === (stood || g.map.here) && p.start < d.at + d.long * M;
    // Faire à l'heure dite, sur place, ce que dit le rendez-vous, c'est y être, même si la lecture l'oublie.
    if(!onlyOpened(p, d) && !d.goal && !d.body && d.at && !bad && !p.sleep && !p.wait && !p.cut && !p.later && p.to > d.at && p.from < d.at + H && (!d.where || !g.map || !g.map.road && d.where === (stood || g.map.here)) && sameTask(d.what, p.stake)) whole[d.id] = true;
    // Ranger son bureau ne se fait pas depuis la salle de classe.
    if(!d.at && !d.body && d.where && g.map && !p.trip && d.where !== stood && /^(ranger|nettoyer|laver|balayer|repasser|arroser|reparer|trier|vider)\b/.test(norm(d.what))) return true;
    if(!onsite && !whole[d.id] && !(d.id === p.ahead && yes("ahead")) && (d.at ? !some("duty:" + d.id) : !yes("duty:" + d.id))) return true;
    // Un long service n'est fait que si l'on y passe assez de temps.
    if(d.long >= 60 && d.id !== p.ahead) { var newly = !d.spent; d.spent = (d.spent || 0) + Math.max(1, Math.round((till - Math.max(p.start, d.at)) / M)); if(d.spent < d.long * 0.6 || d.part && d.work && p.to < over - 10 * M) { d.due = Math.max(d.due, d.at + d.long * M); if(newly) say("commencé : " + d.what); return true; } }
    if(d.goal && (!whole[d.id] && !yes("duty:" + d.id) && !yes("ahead") || bad)) return true; // un pas vers le but ne se fait pas à moitié
    if(d.id === "eat") { var h = new Date(g.t).getUTCHours(); d.due = h >= 18 || h < 4 ? nextAt(g.t, 9) : g.t + 6 * H; dropLine(g, "eat"); say("a mangé"); return true; }
    if(d.id === "sleep") { if(p.to - p.from >= 3 * H) { g.bedAt = p.from; night(g); var bed = L(g).bed || [23, 30]; d.due = nextAt(g.t, bed[0], bed[1]); say("a dormi"); } return true; }
    if(d.id === "care") g.body.cared = true;
    if(d.goal) {
      g.goal++; g.steps.push(d.what);
      if(d.last) { g.won = true; addLine(g, {key: "won", what: "Je l'ai fait : " + aimOf(g), w: 12, life: "hold", fixed: true}); say("BUT ACCOMPLI"); }
      else { addLine(g, {key: "goal", what: "Un pas de plus vers mon but", w: 7, life: "fade"}); say("pas vers le but, " + g.goal); }
    }
    if(d.mark) g.marks[d.mark] = (g.marks[d.mark] || 0) + 1;
    effect(g, d.then);
    if(d.promise) addLine(g, {key: "kept" + g.n, what: "Promesse tenue", w: 3, life: "fade"});
    kept.push(d); dropLine(g, "miss:" + d.id); say("fait : " + d.what); g.done = (g.done || []).concat(d.what).slice(-10); return false;
  });

  // Les lignes qui portent une question. « En partie » réduit d'un cran.
  startLines.forEach(function(key) {
    var l = getLine(g, key), a = got["line:" + key];
    if(!l || !a || !a.ok || a.ok === "non") return;
    if(a.ok === "en partie") { if(!l.sure && Math.abs(l.w) > 3) { l.w = notch(l.w, -1); say("un peu moins : " + l.what); } return; }
    if(l.hurt) { l.w = notch(l.w, -1); l.life = "fade"; l.t = g.t; l.what = fill(L(g), "J'ai blessé " + l.hurt + ", je me suis excusé~e"); delete l.q; say("excuses à " + l.hurt); if(folkOf(g).some(function(x) { return x.name === l.hurt; })) tie(g, l.hurt, 1, "des excuses" + (bad ? ", mal reçues" : ""), true); return; } // s'excuser n'efface pas
    dropLine(g, key); say("fini : " + l.what);
    effect(g, l.then); if(l.sure) unveil(g, l, personName(g, a.who), say);
  });

  // Ce qui naît
  if(yes("hurt")) { var h = personName(g, got.hurt.who); if(h && !getLine(g, "hurt:" + h)) { addLine(g, {key: "hurt:" + h, hurt: h, what: "J'ai blessé " + h, w: -7, life: "hold", mine: true, q: "@ a-t-~il présenté des excuses à " + h + " ?"}); say("blessé : " + h); born = h; } }
  if(yes("kind") && !(yes("hurt") && personName(g, got.kind.who) === personName(g, got.hurt.who))) { var k = personName(g, got.kind.who), old = k && getLine(g, "kind:" + k); if(k && !(old && g.t - old.t < 3 * H)) { addLine(g, {key: "kind:" + k, what: "Un geste de " + k, w: 3, life: "fade"}); say("geste : " + k); } }
  // « Je te donne le reste plus tard » : la dette est déjà dans l'agenda.
  var again = yes("promise") && g.purse && /\b(rends|rendrai|rendre|donne|donnerai|rembours\w*|paie|paierai|reste|verse|verserai)\b/.test(norm(got.promise.quote)) && g.purse.debts.some(function(x) { return x.mine && named(x.who, text + " " + p.stake + " " + (told || "")); });
  // « Dès demain, j'irai parler à Untel » : une résolution, qu'on tient ou non.
  if(p.later && /\b(j'irai|je [a-z]+rai|j'[a-z]+rai|je vais)\b/.test(norm(p.said)) && p.stake && !g.duties.some(function(d) { return !d.promise && names(d, p.stake); }) && g.duties.filter(function(d) { return d.promise; }).length < 4) { g.duties.push({id: "p" + g.n, promise: true, what: "faire ce que je me suis dit : " + short(p.stake.replace(/[,\s]*(?:dès |des )?(?:après-)?demain(?: (?:matin|midi|après-midi|soir))?/i, ""), 70), due: (Math.floor(g.t / DAY) + (/apres-demain/.test(norm(p.said)) ? 2 : 1)) * DAY + (/\b(?:demain|des demain) matin\b/.test(norm(p.said)) ? 13 : 20) * H, q: "@ a-t-~il fait ceci : " + p.stake + " ?", miss: ["Je ne l'ai pas fait, et je me l'étais dit", -3]}); say("résolution"); }
  if(yes("promise") && !p.later && !p.invite && (!agreed && !yes("meet") || /\b(promis|promets|jure)\b/.test(norm(got.promise.quote)) && !hoursIn(got.promise.quote).length) && !again && !g.duties.some(function(d) { return names(d, got.promise.quote); }) && g.duties.filter(function(d) { return d.promise; }).length < 3) { var w = short(got.promise.quote.replace(/[«»"]/g, ""), 70); g.duties.push({id: "p" + g.n, promise: true, what: "tenir parole : « " + w + " »", due: g.t + 7 * DAY, q: "@ a-t-~il tenu sa promesse « " + w + " » ?", miss: ["Je n'ai pas tenu parole", -7]}); say("promesse"); }

  // Les traits ignorés
  var lured = p.lure && traitAt(g, p.lure); if(lured) { lured.tried = g.lured = g.n; lured.asked = (lured.asked || 0) + 1; }
  // Une scène ne réveille qu'un trait et n'en apaise qu'un : celui dont la scène reprend les mots, sinon le moins touché. Un même trait se repose deux tours.
  var one = function(kind) {
    var all = traitsOf(g).map(function(tr) { var end = traitKey(tr) === "trait" ? "" : ":" + traitKey(tr), a = got[kind + end]; if(!yes(kind + end) || tr[kind + "At"] !== undefined && g.n - tr[kind + "At"] < 3) return null;
      var w = norm(a.quote).match(/[a-z]{5,}/g) || [], q = norm(a.q || traitOf(g, tr)[kind].q); return {tr: tr, near: w.filter(function(x) { return q.indexOf(x) >= 0; }).length, lured: p.lure === traitKey(tr) ? 1 : 0, seen: tr.hits.length + (tr.goods || 0)}; }).filter(Boolean);
    return (all.sort(function(a, b) { return b.lured - a.lured || b.near - a.near || a.seen - b.seen; })[0] || {}).tr;
  }, stirred = one("hit"), soothed = one("ease"); if(soothed && soothed === stirred) stirred = null;
  var stung = false;
  traitsOf(g).forEach(function(tr) {
    var def = traitOf(g, tr), key = traitKey(tr), end = key === "trait" ? "" : ":" + key, hitKey = "hit" + end;
    var lastAct = tr.act || tr.shown; tr.shown = lastAct; tr.act = "";
    var hit = def.hit.total ? yes(hitKey) : tr === stirred, ease = tr === soothed; if(ease) tr.easeAt = g.n;
    if(hit && def.hit.total) { tr.sum += (p.to - p.from) / M; hit = tr.sum >= def.hit.total; if(hit) tr.sum = 0; }
    if(ease) {
      tr.sum = 0;
      var there = getLine(g, key);
      if(!there && !tr.known && !(tr.good && g.t - tr.good < 20 * H)) {
        if(tr.first === undefined) tr.first = g.t; tr.good = g.t; tr.goods = (tr.goods || 0) + 1; tr.locked = false; tr.choices = null;
        addLine(g, {key: key, unnamed: true, what: "Quelque chose me fait du bien", w: 3, life: "fade"}); say("trait nourri");
      } else if(there && there.w < 0) { dropLine(g, key); addLine(g, {key: "eased" + end.slice(1), what: tr.known ? "Un poids en moins" : "Quelque chose s'allège en moi", w: 7, life: "fade"}); say("trait apaisé"); }
    } else if(hit) {
      if(tr.first === undefined) tr.first = g.t; tr.hitAt = g.n; var prev = tr.hits[tr.hits.length - 1];
      if(!prev || g.t - prev.t >= H) { tr.hits.push({t: g.t, who: def.hit.mine ? "" : personName(g, got[hitKey].who), place: g.place}); tr.locked = false; tr.choices = null; }
      addLine(g, {key: key, unnamed: !tr.known, what: tr.known ? def.cause : "Quelque chose me pèse", w: tr.known || stung ? -3 : -7, life: "fade"}); stung = true; // une même scène n'écrase pas deux fois
      tr.act = def.acts[tr.hits.length % def.acts.length]; if(tr.act === lastAct) tr.act = def.acts.find(function(x) { return x !== lastAct; }) || ""; say("trait touché");
    }
  });

  liveBody(g, p, changes.indexOf("a mangé") >= 0, say); applySkills(g, p, say);
  applyDeeds(g, p, got, rows, say, text + "\n" + (told || ""));
  applyKit(g, p, (things || []).moves, say, "> " + text + "\n\n" + (told || ""));
  p.took = p.result === "raté" && yes("things") && /\b(gorge|gorgees?|bois|avale|bu|bouffees?|fume)\b/.test(norm(told || "")); feelClim(g, p, say); applySites(g, p, got, say, "> " + text + "\n\n" + (told || ""));
  applyFollows(g, text, p, got, say, told); applyState(g, p, say);
  applyHabits(g, p, say);

  // Le temps passe
  g.lines = g.lines.filter(function(l) {
    if(l.until && g.t >= l.until) return false;
    if(l.life === "grow") while(g.t - l.grown >= 3 * H && Math.abs(l.w) < 12) { l.w = notch(l.w, 1); l.grown += 3 * H; }
    return l.life !== "fade" || Math.abs(lineValue(l, g.t)) >= 0.5;
  });
  g.duties = g.duties.filter(function(d) {
    if(g.t <= d.due) return true;
    if(d.body) { if(!getLine(g, d.id)) { addLine(g, {key: d.id, what: d.miss[0], w: d.miss[1], life: "grow"}).grown = g.t; say(fill(L(g), d.miss[0])); } return true; }
    if(d.spent) { if(!d.left) { addLine(g, {key: "miss:" + d.id, what: "Je n'ai fait qu'une partie de ceci : " + d.what, w: -3, life: "fade"}); say("fait en partie : " + d.what); } part.push(d); return false; }
    addLine(g, {key: "miss:" + d.id, what: d.miss[0], w: d.miss[1], life: "fade"}); lost.push(d); say("manqué : " + d.what); return false;
  });
  applyPeople(g, p, got, say, kept, lost, born, met, told);
  applyMoney(g, p, got, rows, kept, lost, say, told); applyJob(g, p, got, rows, kept, lost, part, bossWas, say); applyTrade(g, p, lost, say);
  keepRounds(g);
  if(p.stake) g.past.push(hour(p.from) + " " + p.stake + (p.roll ? " (" + p.result + ")" : p.result === "impossible" ? " (impossible)" : ""));
  g.past = g.past.slice(-30);
  onceOnly(g);
  // Une manière annoncée vaut jusqu'à ce que le rendez-vous soit passé.
  var big = p.manner && !p.wait && soon(g).find(function(d) { return d.big && names(d, text); });
  if(big) g.intent = {text: p.manner, duty: big.id};
  if(g.intent && !g.duties.some(function(d) { return d.id === g.intent.duty; })) g.intent = null;
  return changes;
}
function nextAt(t, h, m) { var d = new Date(t), x = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m || 0); return x > t + H ? x : x + DAY; }

// La nuit range : fatigue, petites lignes, corps.
function night(g) {
  dropLine(g, "sleep"); g.woke = g.t;
  g.lines = g.lines.filter(function(l) { return l.life !== "fade" || Math.abs(lineValue(l, g.t)) >= 1; });
  var body = L(g).body, ache = getLine(g, "body");
  if(body && (g.body.g === 0 || rnd() < (g.body.cared ? 0.6 : 0.3))) {
    if(g.body.g > 0) g.body.g--;
    if(ache && g.body.g === 0) effect(g, body.healed);
    else if(ache) { ache.w = -3; ache.what = body.calm; }
  }
  if(body) g.body.cared = false;
  addLine(g, {key: "night", what: "Une nuit de sommeil", w: 3, life: "fade"});
}

// Nommer ce qui pèse : quatre causes, une vraie. Faux : il faut attendre que cela revienne. Tirées de la liste du joueur, si elle suffit.
function guessChoices(g, t) {
  t = t || g.trait;
  if(!t.choices) {
    var open = function(id) { var y = traitsOf(g).find(function(x) { return x.id === id; }); return id !== t.id && !(y && y.known) && (t.wrong || []).indexOf(id) < 0; };
    var rest = few((t.pool || []).filter(open), 3);
    if(rest.length < 2) rest = rest.concat(few(TRAITS.filter(function(x) { return open(x.id) && L(g).never.indexOf(x.id) < 0 && rest.indexOf(x.id) < 0; }), 3 - rest.length).map(function(x) { return x.id; }));
    t.choices = few(rest.concat(t.id), 4);
  }
  return t.choices;
}
// On ne se connaît pas en une fois : il faut l'avoir senti trois fois, et avoir dormi dessus. Dit ce qui manque, ou rien.
function traitLacks(g, t) {
  var felt = t.hits.length + (t.goods || 0), first = t.first !== undefined ? t.first : (t.hits[0] || {t: t.good || g.t}).t, n = 3 - felt, d = g.t - first < 20 * H;
  return n <= 0 && !d ? "" : "Je l'ai senti " + (felt < 2 ? "une seule fois" : felt + " fois") + ". Pour y mettre un nom, il faut " + [n > 0 ? "que cela revienne encore " + (n === 1 ? "une fois" : n + " fois") : "", d ? "un jour de recul" : ""].filter(Boolean).join(", et ") + ".";
}
function guessText(g, t, id) { var d = traitBy(g, id); return fill(L(g), (t.pool ? d.name.charAt(0).toUpperCase() + d.name.slice(1) + " : " : "") + d.cause); }
function guess(g, id, t) {
  t = t || g.trait; var l = getLine(g, traitKey(t));
  if(!l || t.known || t.locked || traitLacks(g, t)) return false;
  g.guesses = (g.guesses || []).concat(id === t.id ? "juste" : "faux");
  if(id !== t.id) { t.locked = true; t.wrong = (t.wrong || []).concat(id).slice(-20); return false; }
  t.known = true; l.unnamed = false; l.what = fill(L(g), traitOf(g, t).cause); if(l.w < 0) l.w = notch(l.w, -1);
  return true;
}
function traitHint(g, t) {
  t = t || g.trait; if((getLine(g, traitKey(t)) || {w: -1}).w > 0) return "";
  var h = t.hits;
  if(h.length < 2) return "";
  var a = h[h.length - 1], b = h[h.length - 2];
  return a.who && a.who === b.who ? "encore avec " + a.who : norm(a.place) === norm(b.place) ? "encore ici : " + a.place : "comme " + (new Date(b.t).getUTCDate() === new Date(a.t).getUTCDate() ? "" : DAYS[new Date(b.t).getUTCDay()] + " ") + "à " + hour(b.t);
}

// ───── L'IA ─────
function getAi() { return (window.root && window.root.ai) || window.ai; }
async function ask(prompt, onText) {
  var ai = getAi(), buffer = "", timer, giveUp;
  if(!ai) throw new Error("le plugin d'IA n'est pas chargé (panneau main.pjs)");
  var late = new Promise(function(_, no) { giveUp = no; }), call;
  var arm = function() { clearTimeout(timer); timer = setTimeout(function() { try { if(call && call.stop) call.stop(); } catch(e) { console.error(e); } giveUp(new Error("l'IA ne répond pas")); }, WAIT); };
  arm();
  try {
    call = ai({instruction: prompt, onChunk: function(d) { if(d && !d.isFromStartWith && d.textChunk) { buffer += d.textChunk; arm(); if(onText) onText(buffer); } }});
    var res = await Promise.race([call, late]);
    var text = (buffer || (res && (res.generatedText || res.text)) || (typeof res === "string" ? res : "")).toString();
    if(!text.trim()) throw new Error("l'IA a rendu une réponse vide");
    return text;
  } finally { clearTimeout(timer); }
}

var THINGRULES = "Ne note ni un déchet, ni un morceau de corps, ni ce qu'il a récolté ou fabriqué pour le travail d'un autre, ni un ustensile ou un vêtement seulement utilisé ou tendu un instant, ni ce qui est mangé, bu ou fumé aussitôt. Un objet simplement touché, montré ou utilisé ne change pas : n'en parle pas. Si de l'argent est reçu ou dépensé, écris le nouveau total à son numéro, sans ligne nouveau ; si la scène ne montre aucun paiement, l'argent ne change pas. Un objet posé ou jeté chez le héros lui appartient encore.";
// ───── Le tour ─────
function snapshot(g) { return JSON.stringify(Object.assign({}, g, {last: null})); }
// Ce que le héros possède : on ne demande que les changements, et seulement quand la scène en montre un.
function thingsPrompt(g, scene) {
  return thingsText(g, scene).replace(g.purse ? /Si de l'argent est reçu[^.]*\./ : /^$/, "L'argent est noté ailleurs : n'en parle pas.");
}
function thingsText(g, scene) {
  // Une armoire pleine ferait se tromper l'IA : on ne lui montre que ce qui est sur soi ou dont la scène parle.
  var shown = function(i) { var x = g.kit && g.kit[i]; return !x || g.kit.length <= 20 || withMe(g, x) || inScene(x.label, scene); };
  return "Lis la scène, puis mets à jour ce que possède " + L(g).name + " (« je » dans la scène).\n\nSCÈNE :\n" + scene + "\n\nOBJETS :\n" + g.things.map(function(x, i) { return shown(i) ? (i + 1) + ". " + x : ""; }).filter(Boolean).join("\n")
    + (g.kit ? "\n\nOÙ SONT CES OBJETS MAINTENANT : " + g.kit.map(function(x, i) { return shown(i) ? (i + 1) + " " + (x.spot || PLACES[x.at]) : ""; }).filter(Boolean).join(" ; ") + ".\n\nÉcris seulement les changements montrés par la scène, six lignes au plus, sans rien d'autre. Un objet qui change de place : écris sa place à la fin de la scène :\nnuméro | porté, en main, en poche, dans le sac, par terre, " + g.look.spots.join(", ") + ", ou laissé : le lieu\nnuméro | lavé\nnuméro | parti (seulement si le héros ne l'a plus : donné, perdu, consommé ou détruit)\nnuméro | nouvel état de l'objet, en quelques mots, s'il est abîmé, sali ou réparé\nnouveau | objet reçu, trouvé ou fabriqué, qui lui appartient encore à la fin | où il est\n" + THINGRULES + " S'il n'y a aucun changement, écris : rien"
      : "\n\nÉcris seulement les changements montrés par la scène, trois lignes au plus, sans rien d'autre :\nnuméro | parti (seulement si le héros ne l'a plus à la fin : donné à quelqu'un, perdu, consommé ou détruit)\nnuméro | nouvel état de l'objet, en quelques mots\nnouveau | objet reçu, trouvé ou fabriqué, qui lui appartient encore à la fin\nNe note ni un déchet, ni un morceau de corps, ni ce qu'il a récolté ou fabriqué pour le travail d'un autre, ni un ustensile ou un vêtement seulement utilisé ou tendu un instant, ni ce qui est mangé, bu ou fumé aussitôt. Un objet rangé, tenu, tendu au héros, porté, touché ou simplement utilisé ne change pas : n'en parle pas. Si de l'argent est reçu ou dépensé, écris le nouveau total à son numéro, sans ligne nouveau ; si la scène ne montre aucun paiement, l'argent ne change pas. Un objet posé ou jeté chez le héros lui appartient encore. S'il n'y a aucun changement, écris : rien");
}
var FURNISH = /^(?:sur |sous |dans |pres d[eu] )?(?:le |la |l'|les |un |une )?(?:lit|table|chaise|fauteuil|canape|sol|bureau|commode|armoire|tiroir|etagere|placard|penderie|porte-?manteau|crochet|panier|bac|salle de bains?|chambre|cuisine|entree|salon|baignoire|evier|valise|malle|coffre)(?: a linge| de (?:chevet|nuit))?$/;
var SUM = /(\d+(?:[ .,]\d+)*)\s*([€$£]|[A-Za-zÀ-ÿ]{4,})/;
function parseThings(g, raw) {
  var noise = /^(range|dans |en main|en poche|pose|porte|enfile|enleve|retire|ote|lave|propre|laisse|par terre|utilise|sorti|tenu|garde|sur |chez )/, gone = /\b(parti|perdu|donne|mange|bu|detruit|consomme|fini|vide|jete|brule)e?s?\b/;
  return (raw || "").split("\n").map(function(line) {
    var m = line.replace(/\*/g, "").trim().match(/^(\d{1,2}|nouveau)\s*[|.)]\s*(.+)$/i), i = m ? Number(m[1]) - 1 : 0, text = m ? short(m[2].replace(/\|/g, " ").replace(/\.$/, ""), 90) : "", n = norm(text);
    if(!m || !text || /^(rien|aucun)/.test(n)) return null;
    var bits = m[2].split("|"), where = g.kit && isNaN(i) && bits.length > 1 ? placeIn(bits[bits.length - 1], g.look.spots) : null;
    // « nouveau | plat | four » : la deuxième case est un endroit, même inconnu, jamais une partie du nom.
    if(!where && g.kit && isNaN(i) && bits.length > 1) { var bit = bits[bits.length - 1].trim().replace(/\.$/, ""); where = g.atHome && bit && bit.length < 30 ? {at: "home", spot: bit.toLowerCase()} : {at: "hand", spot: ""}; }
    if(where) { text = short(bits.slice(0, -1).join(" ").replace(/\.$/, ""), 90); n = norm(text); }
    if(g.kit && !isNaN(i) && (noise.test(n) || FURNISH.test(n) || placeIn(text, g.look.spots) || g.map && placeNamed(g, text.replace(/[()]/g, "")))) return null;
    if(isNaN(i) && /\b(peau|ongles?|sang|larmes?|sueur|croute)\b/.test(n)) return null;
    if(isNaN(i) && g.purse && isCash(text, g.purse.unit)) return null;
    if(isNaN(i)) return gone.test(n) || g.things.some(function(x) { return norm(x).indexOf(n) >= 0; }) ? null : where ? {to: text, where: where} : {to: text};
    var from = g.things[i], name = from && from.replace(/ \([^()]*\)$/, "");
    if(!from || noise.test(n) || g.kit && /^\W*(sous|sur|derriere|contre|pres d|au pied|a cote|dans)\b/.test(n.replace(norm(name), "").trim())) return null; // « sous le comptoir » est une place, pas un état
    if(new RegExp("^" + gone.source).test(n)) return {from: from, to: ""};
    text = text.replace(/^.*(?:->|=>|→)\s*/, "").replace(/[()]/g, "").trim(); n = norm(text);
    // Une somme change sur place : « 142 crédits » devient « 192 crédits », le reste du nom est gardé.
    var had = from.match(SUM), has = text.match(SUM);
    if(had && has && norm(had[2]) === norm(has[2])) return had[1] === has[1] ? null : {from: from, to: from.replace(SUM, has[0]), unit: norm(had[2])};
    // « 3 | diminué » ou « 3 | plume tordue » ne doit pas effacer le nom de l'objet : tous ses premiers mots doivent y être.
    var head = norm(name).split(/ (?:de|du|des|en|a|au|aux|dont|avec|contenant|pour|qui) | d'/)[0].match(/[a-z]{4,}/g), kept = !!head && head.every(function(w) { return n.indexOf(w) >= 0; });
    return {from: from, to: kept ? text : name + " (" + text + ")"};
  }).filter(Boolean).filter(function(x, _, all) { var sum = !x.from && x.to.match(SUM); return !sum || !all.some(function(y) { return y.unit === norm(sum[2]); }); }).slice(0, 3);
}
// Ce qui est bu, mangé ou fumé dans la scène n'est pas gardé.
function swallowed(label, scene) { var w = (norm(label).match(/[a-z]{3,}/) || [""])[0]; return !!w && phrases(scene).some(function(f) { return new RegExp("\\b(?:bois|boire|avale|avaler|mange|manger|croque|croquer|sirote|siroter|fume|fumer|goute|devore|gorgees?|bouchees?)\\b[^.!?]{0,40}\\b" + w).test(norm(f)); }); }
function handed(f, unit) { var n = norm(f); return /\b(gliss|tend|donn|remet|rend|offr|pos|compt|fourr|met)[a-z]*\b/.test(n) && ((f.match(/\d+(?:[ .,]\d+)*\s*(?:[€$£]|[A-Za-zÀ-ÿ]+)/g) || []).some(function(x) { return isCash(x, unit); }) || /\b(billets?|liasse|pieces? de monnaie)\b/.test(n)); }
// La cigarette qu'on sort de sa poche quand on cède n'est pas un cadeau du ciel.
function tugged(g, label) { var w = (norm(label).match(/[a-z]{5,}/g) || []).map(function(x) { return x.slice(0, 6); }); return g.follows.some(function(f) { var a = norm(f.act); return a && w.some(function(x) { return a.indexOf(x) >= 0; }); }); }
async function readScene(g, scene, p, said) {
  var qs = questionsFor(g, p), read = async function(list) { return judge(g, list, parseReading(await ask(readPrompt(g, scene, list, p.next))), scene, p.next, said); };
  var folk = peopleQuestions(g, scene, p).filter(function(x) { return x.key !== "meet" || p.aimed || speaks(said); }), more = followQuestions(g).concat(secretQuestions(g)), other = null;
  // Peu de questions : une seule lecture à côté. Trop : une de plus.
  if(more.length + folk.length <= 9) { more = more.concat(folk); folk = []; }
  if(folk.length) other = read(folk).catch(function(e) { console.error(e); return null; });
  var many = async function(list) { var parts = []; for(var i = 0; i < list.length; i += 10) parts.push(read(list.slice(i, i + 10))); return [].concat.apply([], await Promise.all(parts)); };
  var side = more.length ? many(more).catch(function(e) { console.error(e); return null; }) : null;
  var lost = function(a) { return a.why === "illisible"; }, answers;
  try { answers = await read(qs); } catch(e) { if(!side) throw e; await side; answers = await read(qs); }
  // L'IA s'arrête parfois en route : on ne repose que les questions restées sans réponse, une seule fois.
  if(answers.some(lost)) {
    var left = answers.filter(lost).map(function(a) { return a.key; });
    try { var rest = await read(qs.filter(function(x) { return left.indexOf(x.key) >= 0; })); answers = answers.map(function(a) { return lost(a) ? rest.find(function(b) { return b.key === a.key; }) : a; }); }
    catch(e) { console.error(e); }
  }
  if(answers.every(lost)) throw new Error("relevé illisible");
  var one = async function(key) { return (await read([qs.find(function(x) { return x.key === key; })]))[0]; };
  // L'action visait une attente et la lecture dit non : on repose cette seule question. Un secret ne tombe que si deux lectures le disent.
  var aim = answers.find(function(a) { return a.key === "duty:" + p.duty && a.ok !== "oui"; }), jobs = [];
  if(aim && !p.wait && !p.cut && !/^(raté|désastre|impossible)$/.test(p.result)) jobs.push(one(aim.key).then(function(sure) { if(sure.ok === "oui") answers[answers.indexOf(aim)] = sure; }, function(e) { console.error(e); }));
  answers.filter(function(a) { return a.sure && a.ok === "oui"; }).forEach(function(a) { jobs.push(one(a.key).then(function(again) { if(again.ok !== "oui") { a.ok = ""; a.why = "deux lectures en désaccord"; } }, function(e) { console.error(e); a.ok = ""; a.why = "seconde lecture impossible"; })); });
  var things = [], seen = function(k) { return answers.some(function(a) { return a.key === k && a.ok && a.ok !== "non"; }); };
  if(seen("things") || seen("moved")) jobs.push(ask(thingsPrompt(g, scene)).then(async function(raw) { var rows = parseThings(g, raw), state = function(x) { return (x.to.match(/ \(([^()]*)\)$/) || ["", x.to])[1]; }, put = !g.kit ? [] : rows.filter(function(x) { return x.from && x.to && justPut(state(x), scene); });
    // Au travail, un outil pris un moment n'est pas à soi.
    // Chez soi non plus : le verre ou l'assiette qu'on prend était déjà là.
    var indoors = p.trip ? !!p.trip.home && !p.trip.after : !!g.atHome, at = p.trip ? p.trip.after ? p.trip.from : p.trip.to : g.map && g.map.here, shift = g.map && !(p.trip ? p.trip.home && !p.trip.after : g.atHome) && g.map.rounds.some(function(y) { return y.work && y.where === at; }), mine = /\b(recoi\w*|recu\w*|donn\w*|offr\w*|achet\w*|trouv\w*|vol\w*|gagn\w*|garde\w*|cadeau|fabriqu\w*|pour (toi|vous))\b/;
    rows = rows.filter(function(x) { return put.indexOf(x) < 0 && !((shift || indoors) && !x.from && !p.price && !mine.test(norm(scene))) && !(!x.from && swallowed(x.to, scene)) && !(!x.from && tugged(g, x.to)) && !(!x.from && (g.purse && /^(portefeuille|porte-monnaie|bourse)\b/.test(norm(x.to)) || hadIt(x.to, scene))); });
    if(g.kit) await Promise.all(rows.map(async function(x) { if(!x.from && wearable(x.to) && !(p.deeds && p.deeds.buy.length)) x.item = await describeWear(g, x.to, scene); }));
    things = Object.assign(rows, {moves: movesFrom(g, raw).concat(put.map(function(x) { return {label: x.from, at: "away", spot: state(x)}; })).filter(function(m) { var y = g.kit && g.kit.find(function(z) { return z.label === m.label; }); var off = !!y && y.at === "worn" && m.at !== "worn" && !m.clean; if(m.clean && y && (!y.wear || !y.layer || y.layer === 3 || y.zones.indexOf("pieds") >= 0 && y.layer > 1 || /\bcuir\b/.test(norm(y.label)))) return !!y.wear && mentioned([y], norm(p.said + " " + scene)).length > 0 && /\b(lav|nettoi|frott|cir)/.test(norm(p.said)); return off ? takesOff(m.label, p.said + ". " + scene, y) : inScene(m.label, scene); })}); }).catch(function(e) { console.error(e); }));
  // Une somme glissée dans la main se voit dans la scène, même quand la lecture l'a manquée.
  var unsure = !!p.price && answers.some(function(a) { return a.key === "paid" && a.said === "oui" && !a.ok; }), slid = !!g.purse && !seen("paid") && (!p.price || unsure) && phrases(scene.replace(/^>.*$/gm, "")).some(function(f) { return handed(f, g.purse.unit); }), paidRow = answers.find(function(a) { return a.key === "paid"; });
  var cash = null; if(seen("paid") || seen("post") || slid) jobs.push(ask(moneyPrompt(g, scene, p)).then(function(raw) { cash = parseMoney(raw, p); if(slid && paidRow) { if(!unsure) cash = cash.filter(function(r) { return /^(in|back|borrow)$/.test(r.kind); }); if(cash.length) { paidRow.ok = "oui"; paidRow.why = "somme vue dans la scène"; } } }).catch(function(e) { console.error(e); }));
  // Les suivis et les gens ont leur propre lecture : trop de questions à la fois font se tromper l'IA.
  var met = null, meets = null, others = [], late = async function(list, first) { if(!list.length) return; try { others = others.concat(await first || await read(list)); } catch(e) { console.error(e); } };
  jobs.push(late(more, side)); jobs.push(late(folk, other).then(async function() {
    await side; var fresh = others.find(function(a) { return a.key === "new" && a.ok === "oui"; }) || ((await side) || []).find(function(a) { return a.key === "new" && a.ok === "oui"; }), name = fresh && newName(g, fresh.who, scene);
    if(name) { met = {name: name, about: ""}; try { met.raw = markSouls(await ask(whoPrompt(g, scene, name))); met.about = readWho(met.raw, name); } catch(e) { console.error(e); } }
  }));
  await Promise.all(jobs); answers = answers.concat(others); things.money = cash;
  if((p.aimed || speaks(said)) && (answers.some(function(a) { return a.key === "meet" && a.ok === "oui"; }) || CANCELS.test(norm(said)) && movable(g, p).length)) try { meets = parseMeets(g, await ask(meetAsk(g, scene, p)), p, {text: said, told: scene.replace(/^>.*$/gm, ""), before: g.story.slice(-5, -2)}); } catch(e) { console.error(e); }
  things.meets = meets;
  return {answers: answers, things: things, met: met};
}
async function finish(text, p, snap) {
  var g = game, from = Date.now();
  note("Le récit s'écrit…");
  g.story.push({me: true, text: text}, {text: ""});
  if(small()) showTab("pTale"); render(); toLast();
  var here = g.story[g.story.length - 1];
  // Le récit doit être écrit à partir de l'histoire d'avant : ces deux derniers morceaux n'y sont pas encore.
  var before = JSON.parse(snap), raw = "", tell = async function(more, live) { raw = await ask(tellPrompt(before, text, p) + (more || ""), live); return varySay(stay(openOnly(before, leaveOpen(dropRepeat(wholeStory(cleanStory(raw)), before.story, text), p, text), p), p, text), before); }, told = await tell("", function(s) { here.text = cleanStory(s); showLive(here.text); });
  if(!told) throw new Error("le récit est vide");
  // Quelqu'un est là sans raison, ou parle à la place du héros : on récrit une fois.
  var both = await Promise.all([intruders(before, p, text, told), fillGaps(raw, told)]), seen = both[0], cast = miscast(before, told, text) >= 0; told = both[1]; p.ghosts = null; if(cast) p.miscast = true;
  if(seen.bad.length || cast) {
    note("Le récit se corrige…");
    try { var again = await tell((seen.bad.length ? retellNote(seen.bad, L(g).she) : "") + (cast ? castNote(text) : "")), check = again ? await intruders(before, p, text, again) : seen; if(seen.bad.length) p.ghosts = {names: seen.bad, fixed: !check.bad.length}; if(again && check.bad.length <= seen.bad.length) { told = await fillGaps(raw, again); seen = check; } }
    catch(e) { console.error(e); if(seen.bad.length) p.ghosts = {names: seen.bad, fixed: false}; }
  }
  told = varySay(recast(before, told, text), before);
  g.afar = seen.far.filter(function(n) { return seen.bad.indexOf(n) < 0; });
  here.text = told; showLive(told);
  var toldIn = Date.now() - from, scene = (g.unread ? g.unread + "\n\n" : "") + "> " + text + "\n\n" + told, read = null, error = "";
  reading = true; render(); if(!queued) note("Le monde prend note… Tu peux déjà écrire la suite.");
  try { read = await readScene(g, scene, p, text); g.unread = ""; } catch(e) { console.error(e); error = e.message || String(e); g.unread = scene.slice(-6000); }
  g.n++;
  var changes = apply(g, text, p, read && read.answers, read && read.things, read && read.met, told);
  if(p.hunt || g.job && g.job.blank) changes = changes.concat(await learnTrade(g, p));
  if(needsMore(g, p)) {
    note("Ta vie continue sans attendre…");
    try { changes = changes.concat(await renew(g)); } catch(e) { console.error(e); g.late = true; g.renewed = g.t - 9 * H; changes.push("suite de la vie : échec, nouvel essai plus tard" + (auto ? " : " + (e.message || e) : "")); }
  }
  g.turns.push({n: g.n, at: p.from, text: text, plan: p, told: told, answers: read ? read.answers : null, changes: changes, error: error, mood: mood(g), seconds: [p.seconds || 0, Math.round(toldIn / 1000), Math.round((Date.now() - from - toldIn) / 1000)]});
  if(p.result === "impossible") g.story[g.story.length - 2].off = true;
  g.last = {snap: snap, text: text, plan: p};
  save();
}
async function run(work, onFail) {
  if(busy) return;
  busy = true; openGuess = false; render();
  try { await work(); }
  catch(e) { console.error(e); onFail(); note("Le tour n'a pas eu lieu : " + (e.message || e) + ". Rien n'a changé, tu peux réessayer.", true); }
  busy = reading = false; render();
  if(queued) { queued = false; play(); }
}
// Céder est une décision du joueur. Si ses mots ne nomment pas l'acte, on repose la question seule.
async function choseTo(g, p, text) {
  var f = g.follows.find(function(x) { return x.id === p.given; }), stem = function(x) { return (norm(x).match(/[a-z]{4,}/g) || []).map(function(w) { return w.slice(0, 4); }); };
  if(!f) return false;
  var said = stem(p.givenSaid), first = stem(f.act)[0];
  if(first && said.indexOf(first) >= 0 || /\b(ced|craqu)\w*/.test(norm(p.givenSaid))) return true;
  try { return /^\W*oui\b/.test(norm(await ask("Un joueur écrit ce que fait son personnage :\n« " + text + " »\n\nEst-ce que le joueur écrit clairement qu'il fait ceci maintenant : " + (f.act || f.name) + " ? Une émotion ou une envie ne suffit pas. Réponds par un seul mot : oui ou non."))); } catch(e) { console.error(e); return false; }
}
function play() {
  var input = el("pInput"), text = input.value.trim(), ready = !busy && game.kit && game.prep ? prepSentence(prepSteps(game, game.prep), game) : "";
  if(ready && text.indexOf(ready) < 0) text = (ready + " " + text).trim();
  if(!text) return;
  if(busy) { if(reading) { queued = true; note("Ton action partira dès que le monde aura pris note…"); } return; }
  var snap = snapshot(game), last = game.last;
  return run(async function() {
    note("Ton corps se met en mouvement…");
    if(game.map && !game.clim && !L(game).clim) setClim(game, null); // une partie d'avant la 3.12
    if(!game.map && !game.mapTry && L(game).source) note("Je dessine tes lieux et ta semaine…");
    await learnMap(game); await learnSpots(game); await learnPasts(game); await learnFeel(game); snap = snapshot(game);
    var from = Date.now(), p = parseUnderstanding(game, await ask(understandPrompt(game, text)), text);
    p.seconds = Math.round((Date.now() - from) / 1000);
    if(p.type === "unclear") { note("Je n'ai pas compris. Dis-le autrement : rien ne s'est passé."); aside(text, "pas compris"); return; }
    if(p.type === "question") {
      var answer = await answerPlayer(game, text);
      note(cleanStory(answer)); aside(text, cleanStory(answer)); input.value = ""; return;
    }
    if(!p.stake) p.stake = short(text, 60);
    if(p.given && !(await choseTo(game, p, text))) { p.given = ""; }
    decide(game, p);
    input.value = "";
    await finish(text, p, snap);
    if(p.ask && p.type === "action") try { var said = cleanStory(await answerPlayer(game, p.ask)); aside(p.ask, said); note(said); return; } catch(e) { console.error(e); }
    if(p.wait) note("À toi : comment t'y prends-tu ?");
    else if(p.next && !input.value.trim() && !queued) { input.value = p.next; note("Tu voulais ensuite faire ceci. Envoie, ou change d'avis."); }
    else note(remembered(game));
  }, function() { game = JSON.parse(snap); game.last = last; input.value = text; });
}
// Ce que l'app sait calculer, l'IA n'a qu'à le redire.
function minor(g, d) { return !!d.round && (Math.abs(d.miss[1]) <= 3 && !(d.long >= 45 && g.map && d.where && d.where !== g.map.here) || !!(g.map && d.where && (placeNamed(g, d.where) || {}).home)); } // une petite habitude, ou une chose qu'on fait chez soi
function nextFact(g) {
  var all = agenda(g).filter(function(y) { return y.d.at > g.t; }), x = all.find(function(y) { return !minor(g, y.d); }) || all[0]; if(!x) return dayNote(g) + nearLimit(g);
  var say = function(y) { return dutyText(y.d) + (y.far ? ". Partir à " + when(y.out) + " (" + y.far + " min de trajet)" : y.to ? ". C'est ici, pas de trajet" : ""); }, more = all.filter(function(y) { return y !== x; }).sort(function(a, b) { return !!a.d.trade - !!b.d.trade || a.d.at - b.d.at; }).slice(0, 3);
  return "\nPROCHAIN RENDEZ-VOUS, que le héros connaît : " + say(x) + "." + (more.length ? "\nLES SUIVANTS : " + more.map(say).join(" ; ") + "." : "") + dayNote(g) + nearLimit(g);
}
function nearLimit(g) { var x = g.duties.filter(function(d) { return !d.body && !d.at && d.due > g.t && d.due - g.t < 30 * H; }); return x.length ? "\nÀ FAIRE AVANT UNE LIMITE PROCHE, que le héros connaît aussi : " + x.map(dutyText).join(" ; ") + "." : ""; }
function answerPlayer(g, question) {
  return ask("Réponds en une ou deux phrases, à la première personne, à la place du héros, à la question du joueur sur sa partie. Dis seulement ce que le héros sait lui-même. Son argent, ses rendez-vous, leurs heures et ses limites, écrits plus bas, il les sait toujours : donne-les, avec les chiffres. Pour le reste, s'il ne le sait pas, réponds : je ne le sais pas encore. N'invente rien.\n\n" + sheet(g) + weekNote(g) + "\n\nMAINTENANT : " + when(g.t) + ", " + g.place + ".\nEN COURS : " + openLines(g).join(" ; ") + "." + (g.map ? "\nENDROITS : " + fill(L(g), placeList(g)) + "." : "") + "\nATTENTES : " + g.duties.map(departText.bind(null, g)).join(" ; ") + "." + nextFact(g) + (g.clim ? "\nLE TEMPS ET LES VÊTEMENTS, il les sent : " + climHtml(g).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ") : "") + "\n\nFIN DU RÉCIT :\n" + storyTail(g, 3000) + "\n\nQUESTION : " + question);
}
function aside(text, answer) { game.asides = (game.asides || []).concat({after: game.n, text: text, answer: answer}); save(); }
// Ce que le héros sent des autres après ce tour, en une phrase.
function remembered(g) {
  var said = (g.turns[g.turns.length - 1] || {changes: []}).changes, met = said.map(function(x) { return (x.match(/^rencontre : ([^,]+)/) || [])[1]; }).filter(Boolean), clue = said.map(function(x) { return (x.match(/^indice, (.+?) : /) || [])[1]; }).filter(Boolean), kept = said.map(function(x) { return (x.match(/^souvenir, (.+?) : [+-]/) || [])[1]; }).filter(Boolean);
  return (met.length ? "Tu connais maintenant " + met[0] + ". " : "") + (kept.length ? kept.slice(0, 2).join(" et ") + (kept.length > 1 ? " s'en souviendront." : " s'en souviendra.") : "") + (clue.length ? " Tu as remarqué quelque chose chez " + clue[0] + " (voir Gens)." : "");
}
// Autres mots, même dé, mêmes conséquences.
function redo() {
  var last = game.last, whole = JSON.stringify(game);
  if(!last || busy) return;
  return run(async function() {
    game = JSON.parse(last.snap);
    await finish(last.text, last.plan, last.snap);
    game.turns[game.turns.length - 1].redone = true; save();
    note("");
  }, function() { game = JSON.parse(whole); });
}
