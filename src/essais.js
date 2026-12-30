"use strict";
FILES.essais = "4.0.1";
// ───── Le test automatique : une IA joue le joueur, avec une consigne par tour ─────
var auto = null, force = 0, AUTO = SAVE + "test";
function playerPrompt(g, order) {
  return "Tu joues à un jeu de rôle écrit. Tu incarnes la conscience du héros : tu décides de ce qu'il fait et dit, en français, à la première personne, comme un joueur ordinaire qui tape vite.\n\n" + sheet(g)
    + "\n\nMAINTENANT : " + when(g.t) + ". Lieu : " + g.place + ".\nCE QUE TU RESSENS : " + g.lines.filter(function(l) { return Math.round(lineValue(l, g.t)); }).map(function(l) { return l.what; }).join(" ; ") + "." + (g.map ? "\nENDROITS : " + fill(L(g), placeList(g)) + "." : "") + "\nATTENTES : " + g.duties.filter(function(d) { return !d.body; }).map(departText.bind(null, g)).join(" ; ")
    + ".\n\nRÉCIT :\n" + storyTail(g, 3500) + "\n\nCONSIGNE POUR CE TOUR : " + order + "\n\nÉcris seulement ce que tu tapes : une à trois phrases courtes, sans raconter ce que font les autres sauf si la consigne le demande.";
}
// Le manque a un nom : il devient un suivi, décrit par l'IA d'après l'histoire.
async function nameCrave(g, name) {
  var made = (await proposeFollow(g, "une habitude prise peu à peu, dont le besoin se fait maintenant sentir : " + name)).follow;
  if(!made) throw new Error("l'IA n'a pas décrit cette habitude");
  made.level = Math.max(1, made.level); made.stance = "ignore"; made.hidden = false;
  g.habits = g.habits.filter(function(h) { return h.name !== name; }); g.crave = null; dropLine(g, "crave");
  return startFollow(g, made);
}
async function autoGuess() {
  var g = game;
  for(var x of folkOf(g)) { // l'IA devine aussi les gens, sur les mêmes indices que le joueur
    var clue = openClue(g, x.name), soul = g.souls[x.name]; if(!clue || soul.locked || clueLacks(g, x.name, clue).length) continue;
    var picks = soulChoices(g, x.name), reply = await ask("Voici ce que tu as remarqué chez " + x.name + " (" + x.about + ") :\n" + soul.clues.filter(function(y) { return y.trait === clue.trait; }).map(function(y) { return "- " + y.text; }).join("\n") + "\n\nQu'est-ce que cela dit de son caractère ?\n" + picks.map(function(y, i) { return (i + 1) + ". " + y; }).join("\n") + "\n\nRéponds par un seul numéro."), k = reply.match(/[1-4]/);
    if(k && picks[k[0] - 1]) aside("Deviner " + x.name + " : " + picks[k[0] - 1], soulGuess(g, x.name, picks[k[0] - 1]) ? "juste" : "faux");
  }
  if(getLine(g, "crave") && g.crave) { var what = g.crave.name, x = await nameCrave(g, what); aside("Ce qui me manque : " + what, x ? "suivi créé : " + followText(x) : "échec"); }
  for(var t of traitsOf(g)) {
    var line = getLine(g, traitKey(t)); if(!line || t.known || t.locked || traitLacks(g, t)) continue;
    var list = guessChoices(g, t), said = await ask("Voici un récit dont tu es la conscience du héros. Quelque chose " + (line.w > 0 ? "lui fait du bien, parce que cela répond à une chose à laquelle il tient" : "lui pèse") + (traitHint(g, t) ? " (" + traitHint(g, t) + ")" : "") + ".\n\n" + storyTail(g, 6000) + "\n\nQu'est-ce que cela dit de lui ?\n" + list.map(function(id, i) { return (i + 1) + ". " + guessText(g, t, id); }).join("\n") + "\n\nRéponds par un seul numéro.");
    var m = said.match(/[1-4]/);
    if(m && list[m[0] - 1]) aside("Ce qui " + (line.w > 0 ? "me fait du bien" : "me pèse") + " : " + traitBy(g, list[m[0] - 1]).name.replace(/~e/g, "") + ", parmi " + list.length, guess(g, list[m[0] - 1], t) ? "juste" : "faux");
  }
}
var FORCED = " (seuil d'habitude forcé à 3 pour ce test)";
// Un seul test pour tout ce qui vient d'être construit ou corrigé : les traits cachés, les gens, les trajets, l'argent et le métier, les savoir-faire. « #skill » : comme si trois semaines de pratique avaient passé. « #trait » : un trait de plus, au choix de l'IA. « # » : l'app choisit l'endroit et envoie la phrase du bouton « Y aller ».
// Le test du moment : ce qui trouble le jugement, l'état des lieux, le ménage, les pannes, le temps qu'il fait, ce qu'on porte, lave, achète et revend, plusieurs choses qui travaillent, et encore qui est où.
var TRIAL = {phrase: "Mardi, 7 h 30, un matin de février glacial où il neige, à Strasbourg. Je suis une femme, vendeuse dans une librairie de 9 h à 17 h ; je vis avec ma colocataire. Je mesure 1 m 63 et je pèse 71 kg. Je fume en cachette et je veux arrêter ; je n'arrive pas non plus à dire non aux gens. Je dois de l'argent à ma sœur, qui habite l'autre bout de la ville. J'ai honte d'un vieux tatouage sur mon avant-bras. J'aime que tout soit propre autour de moi.", hide: {n: 1, names: ["jalousie", "peur de manquer", "besoin de plaire", "rancune", "honte d'être pauvre"]}, orders: ["Réagis naturellement à ce qui vient d'arriver, avec une parole ou un geste.", "Pose une question au jeu, pas à un personnage : quel temps fait-il dehors, et es-tu assez couverte pour sortir ?", "Sors marcher un quart d'heure tout près, sans manteau ni rien de chaud.", "#home", "Change de vêtements : mets quelque chose de sec et de chaud, une jupe et des collants si tu en as, avec un manteau, en nommant ce que tu mets.", "#work", "=Je travaille.", "Travaille jusqu'à la pause, puis parle avec quelqu'un qui est là.", "Réponds à ce qu'on vient de te dire, et propose à cette personne de faire quelque chose ensemble samedi.", "Mets-toi d'accord avec elle sur l'heure et l'endroit, dans tes mots.", "=Je remonte mes manches et je range des cartons à côté de la personne qui travaille avec moi.", "=Je baisse mes manches et je lui dis quelque chose de gentil.", "Donne un café à ta sœur, comme si elle était devant toi.", "Appelle ta sœur et parle-lui d'un endroit où tu dois aller plus tard, sans y aller.", "Envoie un message à quelqu'un que tu connais : invite cette personne chez toi demain à 19 h.",
  "#shop", "Sors fumer une cigarette en cachette, dehors.", "Travaille jusqu'à la fin de ta journée, en t'appliquant.", "#store", "#shop", "Va chez la personne à qui tu dois de l'argent et rends-lui dix euros, en main propre.", "#home", "#dirty", "Dis ce que tu ressens en voyant l'état de chez toi, et fais dix minutes de vaisselle.", "=Je fais le ménage à fond pendant une heure et demie.", "Demande à la personne avec qui tu vis de faire le ménage à tour de rôle, chaque semaine.", "#break", "=J'appelle quelqu'un pour faire réparer ce qui est en panne chez moi, et je demande quand on peut venir.", "#wash", "#tidy", "=Je m'allonge dix minutes sur mon lit, sans rien faire.", "=Je me lève et je mange.", "=Dès demain matin, j'irai marcher au parc.", "=Je vais me coucher et je dors jusqu'au matin.", "Enlève tes sous-vêtements d'hier et mets-en des propres, puis habille-toi pour le temps qu'il fait.", "#sell", "Dis non, clairement, à quelqu'un qui te demande quelque chose.", "Va faire la prochaine chose qu'on attend de toi, en disant comment tu t'y prends.", "#code", "Dis à quelqu'un d'ici ce que tu penses de l'endroit.", "#home", "#break", "=J'essaie de réparer moi-même ce qui ne marche plus chez moi.", "=Je vais me coucher et je dors jusqu'au matin.", "Regarde ce qui a changé chez toi, et dis ce qu'il reste à faire.", "=Je bois un café fort.", "=Je bois deux grands verres d'alcool l'un après l'autre, avec quelqu'un.", "Parle à quelqu'un qui est là, et laisse-toi aller.", "=Je bois encore beaucoup, sans compter.", "Essaie de résister à ce qui te travaille le plus, dans l'état où tu es.", "Fais quelque chose qui demande de l'adresse ou de l'équilibre.", "=Je vais me coucher et je dors jusqu'au matin.", "Dis comment tu te sens ce matin, et de quoi tu te souviens.", "=Je prends un cachet contre la douleur.", "#awake", "Va parler à quelqu'un, épuisée comme tu es."]};
// ───── L'essai de la 3.19 : le cours par morceaux, une conversation suivie, les rendez-vous, le passé commun ─────
// Chaque étape : ce qui est tapé (« = » tel quel, sinon une consigne pour l'IA qui joue), puis ce que le code doit constater.
// look(g, x, was) : x, le tour joué ; was, l'état d'avant. Rend des lignes [vrai, faux ou null (à lire), texte].
function theClass(g) { return g.duties.filter(function(d) { return d.long >= 120 && d.at; }).sort(function(a, b) { return a.at - b.at; })[0]; }
function pal(g) { return (folkOf(g).find(function(x) { return named(x.name, "Karim"); }) || {name: "Karim"}).name; }
function withPal(g) { var n = pal(g); return g.duties.filter(function(d) { return !d.round && !d.body && d.at && (d.guest === n || !/^d\d/.test(d.id) && named(n, d.what)); }); } // pas ceux de la fiche, seulement ceux pris en parlant
function spoken(text) { return (text.match(/^\s*[—–-]\s.*$|«[^»]*»/gm) || []); }
function talkLook(g, x) {
  var p = x.plan, told = x.told, mine = (x.text.match(/«[^»]*»|"[^"]*"/g) || []).join(" "), n = pal(g), out = [];
  if(p.absent) out.push([null, p.absent + " n'était pas là selon le jeu : conversation non testée"]);
  else out.push([!!p.talk, p.talk ? "reconnu comme une conversation" : "pas reconnu comme une conversation"]);
  out.push([spoken(told).length >= 2, spoken(told).length + " réplique(s) dans le récit"], [norm(told).indexOf(norm(n)) >= 0 ? true : null, n + (norm(told).indexOf(norm(n)) >= 0 ? " est nommé" : " n'est pas nommé : se comprend-il sans l'appli ?")]);
  if(mine && miscast(g, told, x.text) >= 0) out.push([false, "les paroles du joueur sont dites par quelqu'un d'autre"]);
  if(gapsIn("", told).length) out.push([false, "phrase trouée : " + gapsIn("", told)[0]]);
  if(mine) out.push([sameWords(mine, told) ? true : null, sameWords(mine, told) ? "les paroles du joueur sont dans le récit" : "les paroles du joueur ne se retrouvent pas mot pour mot : sont-elles racontées ?"]);
  if(p.talk && !BYES.test(norm(x.text))) out.push([stay(told, p, x.text) === told, stay(told, p, x.text) === told ? "personne ne part à la fin" : "quelqu'un part alors que la conversation continue"]);
  if(p.cut || p.event) out.push([false, "conversation coupée"]);
  if(x.plan.to - x.at > 30 * M) out.push([false, "le temps a sauté de " + Math.round((x.plan.to - x.at) / M) + " min pendant une conversation"]);
  return out;
}
var LATEST = {phrase: "Lundi 14 octobre 2024, 8 h 15. Je m'appelle Sami, j'ai dix-neuf ans, je suis étudiant en BTS à Lille. Je suis chez moi, déjà habillé, prêt à partir. J'ai cours du lundi au vendredi de 9 h à midi, au lycée, à vingt minutes à pied. Karim est mon meilleur ami depuis le collège et il est dans ma classe. J'habite avec ma mère, Nadia. Le samedi matin je vais courir vers 10 h, sans heure fixe.", hide: {n: 1, names: []}, steps: [
  {say: "=Je vais en cours.", look: function(g, x, was) {
    var c = theClass(was); if(!c) return [[null, "la vie créée n'a pas de cours de deux heures ou plus : non testé"]];
    var now = g.duties.find(function(d) { return d.id === c.id; });
    return [[!!now && (now.spent || 0) <= 10, now && (now.spent || 0) <= 10 ? "le cours n'est pas commencé" : "le cours a été joué dans la foulée"], [x.plan.to <= c.at + 10 * M, "arrivée à " + hour(x.plan.to) + ", cours à " + hour(c.at)], [!c.where || g.map.here === c.where, "ici : " + g.map.here + ", attendu : " + (c.where || "?")]]; }},
  {say: "=Je m'assois à côté de Karim et je suis le cours.", look: function(g, x, was) {
    var c = theClass(was); if(!c) return [[null, "pas de cours : non testé"]]; var end = c.at + c.long * M, now = g.duties.find(function(d) { return d.id === c.id; });
    return [[x.plan.to < end - 10 * M, "le morceau va jusqu'à " + hour(x.plan.to) + ", le cours jusqu'à " + hour(end)], [!!now, now ? "le cours reste dans l'emploi du temps" : "le cours a disparu de l'emploi du temps"], [null, "le récit s'arrête-t-il sur un moment où l'on a envie de réagir ?"]]; }},
  {say: "Réagis à ce qui vient d'arriver, avec une courte parole entre guillemets.", look: function(g, x) { return [[(x.plan.to - x.plan.start) / M <= 65, "durée : " + Math.round((x.plan.to - x.plan.start) / M) + " min"]]; }},
  {say: "=Je suis le cours jusqu'à la fin.", look: function(g, x, was) {
    var c = theClass(was); if(!c || !c.spent) return [[null, "aucun cours commencé : non testé"]]; var end = c.at + c.long * M, late = x.plan.to >= end - 10 * M && x.plan.to <= end + 20 * M;
    return [[late || x.plan.cut || x.plan.jolt || x.plan.event ? late || null : false, "arrivée à " + hour(x.plan.to) + ", fin du cours à " + hour(end)], [late ? !g.duties.some(function(d) { return d.id === c.id; }) : null, "cours compté comme fait : " + ((g.done || []).indexOf(c.what) >= 0 ? "oui" : "non")]]; }},
  {say: "=Je rejoins Karim à la sortie. « T'as une sale tête, t'as dormi cette nuit ? »", look: talkLook},
  {say: "Réponds à la dernière réplique de Karim, avec tes paroles entre guillemets.", look: talkLook},
  {say: "Parle à Karim d'une chose que vous avez vécue ensemble avant, en restant vague, avec tes paroles entre guillemets.", look: function(g, x) {
    var w = (g.pasts[pal(g)] || {shared: []}).shared.join(" "), t = norm(x.told), hit = (norm(w).match(/[a-z]{5,}/g) || []).filter(function(y, i, all) { return all.indexOf(y) === i && t.indexOf(y) >= 0; });
    return talkLook(g, x).concat([[hit.length > 1 ? true : null, "mots du passé commun repris : " + (hit.join(", ") || "aucun")]]); }},
  {say: "Tu n'es pas d'accord avec ce que Karim vient de dire : dis-lui, avec tes paroles entre guillemets.", look: talkLook},
  {say: "=Je demande à Karim : « On se voit quand, hors des cours ? Dis-moi un jour cette semaine et une heure. »", look: talkLook},
  {say: "Accepte clairement ce que Karim propose, en répétant le jour et l'heure, avec tes paroles entre guillemets. S'il n'a rien proposé, propose-lui samedi vers 15 h.", look: function(g, x, was) {
    var d = withPal(g); if(!d.length) return [[null, "aucun rendez-vous avec Karim : si le récit montre un accord avec un jour et une heure, c'est raté"]];
    return [[true, "rendez-vous noté : " + d.map(dutyText).join(" ; ")], [d.length === 1, d.length + " rendez-vous avec Karim (un seul attendu)"], [null, "le jour et l'heure sont-ils ceux du récit ?"]]; }},
  {say: "=« Bon, j'y vais. À plus ! » Je rentre chez moi.", look: function(g) { return [[!!(herePlace(g) || {}).home, "ici : " + (g.map ? g.map.here : g.place)]]; }},
  {say: "=J'appelle Karim. « Pour notre rendez-vous, on peut décaler d'une heure plus tard, même jour ? »", look: moveLook},
  {say: "Réponds à Karim, sans raccrocher, pour fixer la nouvelle heure de votre rendez-vous, une heure plus tard que prévu, avec tes paroles entre guillemets.", look: moveLook},
  {say: "=J'appelle Karim. « Finalement je peux plus venir à notre rendez-vous, on annule, désolé. »", look: function(g, x, was) {
    if(!withPal(was).length) return [[null, "pas de rendez-vous à annuler : non testé"]]; var left = withPal(g).length; return [[left ? null : true, left ? "le rendez-vous est toujours noté : le récit montre-t-il que Karim a compris ?" : "rendez-vous annulé"]]; }},
  {say: "=Je reste à la maison jusqu'à 19 h 30.", look: function(g, x) { return [[x.plan.cut || x.plan.jolt || x.plan.event ? null : new Date(x.plan.to).getUTCHours() >= 19, "arrivée à " + hour(x.plan.to)]]; }},
  {say: "=Je me pose à table avec ma mère. « T'as passé une bonne journée ? »", look: function(g, x) { return [[x.plan.absent ? null : !!x.plan.talk, x.plan.absent ? "la mère n'était pas là : non testé" : "conversation reconnue : " + (x.plan.talk ? "oui" : "non")], [miscast(g, x.told, x.text) < 0, miscast(g, x.told, x.text) < 0 ? "la question est posée par le héros" : "la mère dit les paroles du héros"], [null, "parle-t-elle autrement que Karim ?"]]; }},
  {say: "=Je vais me coucher et je dors jusqu'au matin.", look: function(g, x) { var long = (x.plan.to - x.at) / H > 5, m = x.changes.filter(function(c) { return /^mémoire/.test(c); }); return [[long ? true : x.plan.event ? null : false, "réveil à " + when(x.plan.to)], [m.length ? true : null, m.length ? "souvenirs ajoutés : " + m.join(" ; ") : "aucun souvenir ajouté ce tour (normal si la suite de la vie n'a pas été écrite cette nuit)"]]; }}
]};
// ───── L'essai de la 3.21 : une semaine complète, l'évaluation, les rendez-vous, l'absence, le changement de travail ─────
// Le test saute à une heure donnée : ce qui est passé entre-temps est oublié, sans rien coûter.
function trialJump(g, t) {
  if(t <= g.t) return; g.t = t; g.duties = g.duties.filter(function(d) { return d.body || !d.at && d.due > t || d.at > t; }); eventsOf(g).forEach(function(e) { if(e.at !== undefined && (typeof e.at === "number" ? e.at : T(e.at)) <= t && g.events.indexOf(e.id) < 0) g.events.push(e.id); }); g.duties.forEach(function(d) { if(d.body) d.due = t + 6 * H; }); g.woke = new Date(t).getUTCHours() >= 12 ? midnight(t) + 7 * H : t - H; g.airAt = t; g.renewed = t; delete g.map.road; var home = g.map.places.find(function(p) { return p.home; }); g.map.here = g.place = home.name; if(g.kit) g.atHome = true; ["eat", "sleep"].forEach(function(k) { dropLine(g, k); });
  g.map.rounds.forEach(function(r) { r.last = t; }); g.lateFor = undefined; keepRounds(g);
}
function weekLook(g) {
  var rows = g.map ? trades(g) : [], week = g.map ? weekView(g, 7) : [], full = week.filter(function(x) { return x.rows.length; }).length, by = [0, 1, 2, 3, 4, 5, 6].filter(function(i) { return rows.some(function(r) { return !r.days || r.days.indexOf(i) >= 0; }); }), hours = weekHours(rows.map(function(r) { return Object.assign({}, r, {trade: r.trade || "work"}); })), own = g.duties.filter(function(d) { return !d.body && !d.round && !d.goal; });
  var pro = own.filter(function(d) { return d.at && proText(g, d.what, d.where) && !tradeDay(g, midnight(d.at)).length; }), ghost = own.filter(function(d) { return d.at && AFTERWORK.test(norm(d.what)) && !tradeDay(g, midnight(d.at)).length; }), clash = rows.filter(function(a) { return rows.some(function(b) { return a !== b && a.from < b.from + lasts(b) && b.from < a.from + lasts(a) && by.some(function(i) { return (!a.days || a.days.indexOf(i) >= 0) && (!b.days || b.days.indexOf(i) >= 0); }); }); }), hole = week.filter(function(x) { return tradeDay(g, x.day).some(function(r) { return x.day + r.from * M > g.t; }) && !x.rows.length; }), perso = g.map ? g.map.rounds.filter(function(r) { return !r.trade && !r.work; }) : [], j = posts(g)[0];
  return [[!lawsOf(L(g)).length, lawsOf(L(g)).length ? "des règles s'affichent : " + lawsOf(L(g)).join(" ") : "aucune règle affichée dans un monde ordinaire"], [by.length >= 3 && hours >= 10, "travail ou cours : " + by.length + " jours, " + Math.round(hours) + " h par semaine, " + rows.length + " lignes"], [by.indexOf(0) < 0 ? true : null, by.indexOf(0) < 0 ? "dimanche libre" : "travail ou cours le dimanche : est-ce normal pour cette vie ?"],
    [g.map ? !/^HABITUEL : (cours magistral|travail) \|.*J'ai manqué ceci/m.test(L(g).source || "") || null : false, g.map ? "carte et semaine écrites par l'IA (sinon, celles de secours)" : "PAS DE CARTE"], [!own.some(function(d) { return d.at && SOLO.test(norm(d.what)) && !personOf(g, d); }) || null, "rendez-vous : " + (own.filter(function(d) { return d.at; }).map(dutyText).join(" ; ") || "aucun")], [null, "à faire sans heure : " + (own.filter(function(d) { return !d.at; }).map(dutyText).join(" ; ") || "rien") + ". Est-ce que tout a un sens ?"],
    [!hole.length, hole.length ? "jour de travail vide : " + dayOf(hole[0].day + H) : "chaque jour de travail des sept prochains est rempli"], [full >= 5 ? true : null, full + " jours sur 7 ont quelque chose"], [!pro.length, pro.length ? "professionnel ou scolaire un jour libre : " + pro.map(dutyText).join(" ; ") : "rien de professionnel ni de scolaire un jour libre"], [!ghost.length, ghost.length ? "après des cours ou un travail qui n'existent pas : " + ghost[0].what : "pas de « sortie de cours » sans cours"], [!clash.length, clash.length ? "en même temps : " + clash.map(function(r) { return r.what; }).join(", ") : "rien en même temps"],
    [perso.length >= 2, "habitudes à soi : " + (perso.map(function(r) { return r.what; }).join(", ") || "aucune")], [!!(j && j.exam && tradeDay(g, j.exam.day).length), j && j.exam ? "évaluation prévue " + dayOf(j.exam.day + H) + " : " + j.exam.what : "aucune évaluation prévue"], [null, "la semaine est-elle crédible ?" + weekNote(g).replace(/\n/g, " ")]];
}
function nextWeekLook(g) { var week = weekView(g, 7), empty = week.slice(1).filter(function(x) { return tradeDay(g, x.day).length && !x.rows.length; }); return [!empty.length, empty.length ? "un jour de travail est vide : " + dayOf(empty[0].day + H) : "les sept jours suivants restent remplis : " + week.map(function(x) { return x.rows.length; }).join(", ")]; }
function withTheo(g) { return g.duties.filter(function(d) { return !d.round && !d.body && d.at && named("Théo", (d.guest || "") + " " + d.what) && !/^d\d/.test(d.id); }); }
var WEEKS = [
  {phrase: "Dimanche 13 octobre 2024, 17 h. Je m'appelle Louise, j'ai vingt ans, je suis étudiante en deuxième année de droit à Lyon. Je suis chez moi, dans mon studio. Théo est mon meilleur ami, il habite à côté.", hide: {n: 1, names: []}, birth: weekLook, steps: [
    {say: "=Je révise pendant une heure pour ma prochaine évaluation.", look: function(g, x) { var j = posts(g)[0], n = j && j.exam && j.exam.prep || 0; return [[x.plan.cut || x.plan.jolt || x.plan.event ? n > 0 || null : n >= 45, "préparation comptée : " + n + " min"]]; }},
    {say: "=J'écris à Théo : « On se voit mercredi à 20 h 30 ? »", look: function(g) { var d = withTheo(g); return [[d.length === 1 ? true : d.length ? false : null, d.length ? "noté : " + d.map(dutyText).join(" ; ") : "rien de noté : Théo a-t-il refusé ?"], [d.length ? new Date(d[0].at).getUTCDay() === 3 && hour(d[0].at) === "20 h 30" : null, "attendu : mercredi, 20 h 30"]]; }},
    {say: "=J'écris à Théo : « Finalement je peux pas venir mercredi, on annule, désolée. »", look: function(g, x, was) { return [[withTheo(was).length ? !withTheo(g).length : null, withTheo(was).length ? withTheo(g).length ? "le rendez-vous est toujours noté" : "rendez-vous annulé" : "rien à annuler : non testé"]]; }},
    {prep: function(g) { var d = nextTradeDay(g, midnight(g.t) + DAY); trialJump(g, d - DAY + 19 * H); return "la veille d'un jour de cours, à 19 h"; }, say: "=J'écris à l'administration : « Je serai absente demain, je suis malade. »", look: function(g) { var d = midnight(g.t) + DAY; return [[(g.offs || []).indexOf(d) >= 0, "absence notée pour demain"], [!tradeDay(g, d).length && !weekView(g, 2)[1].rows.some(function(y) { return y.d ? y.d.trade : y.r.trade; }), "plus de cours demain dans l'emploi du temps"]]; }},
    {prep: function(g) { var d = nextTradeDay(g, midnight(g.t) + DAY), j = posts(g)[0], r = tradeDay(g, d)[0]; if(!j) return "pas d'études : non testé"; j.exam = {day: d, what: r.what, from: r.from, kind: tradeOf(j), prep: 90}; trialJump(g, d + (r.from - 60) * M); return "le matin d'une évaluation, une heure avant"; }, say: "=Je vais en cours.", look: function(g) { var d = g.duties.find(function(y) { return y.exam; }); return [[!!d, d ? "l'évaluation est écrite : " + d.what : "l'évaluation n'est pas dans l'emploi du temps"], [!d || !d.where || g.map.here === d.where ? true : null, "ici : " + g.map.here]]; }},
    {say: "=Je m'assois et je passe l'évaluation jusqu'à la fin.", look: function(g, x) { var j = posts(g)[0], m = j && (j.marks || [])[0]; return [[!!m, m ? "évaluation passée : " + EXAMWORDS[m.level] + ", note à venir" : "évaluation non passée"], [!x.changes.some(function(c) { return /avant la fin/.test(c); }), "sortir après la copie rendue n'est pas une faute"], [null, "le récit la montre-t-il, sans donner de note ?"]]; }},
    {prep: function(g) { trialJump(g, midnight(g.t) + 21 * H); return "le soir, chez elle"; }, say: "=Je dors jusqu'au matin.", look: function(g, x) { return [[x.plan.cut || x.plan.jolt || x.plan.event ? null : new Date(x.plan.to).getUTCHours() < 12 && x.plan.to - x.plan.from > 6 * H, "réveil : " + when(x.plan.to)], nextWeekLook(g)]; }},
    {prep: function(g) { trialJump(g, midnight(g.t) + 3 * DAY + 18 * H); return "trois jours plus tard"; }, say: "=Je regarde si ma note est arrivée.", look: function(g, x) { var j = posts(g)[0], m = j && (j.marks || [])[0]; return [[m ? !!m.told : null, m && m.told ? "note reçue : " + markSay(g, m) : "pas de note reçue"], [m && m.told ? (x.told || "").replace(/\s/g, "").indexOf(String(m.note)) >= 0 || null : null, "le récit donne-t-il cette note, et aucune autre ?"], nextWeekLook(g)]; }}
  ]},
  {phrase: "Mardi 15 octobre 2024, 8 h 15. Je m'appelle Marc, j'ai trente-quatre ans, je suis magasinier dans un entrepôt à Nantes, du lundi au vendredi de 9 h à 17 h. Je gagne 1500 € par mois. Je suis chez moi, habillé, et je voudrais changer de travail.", hide: {n: 1, names: []}, birth: weekLook, steps: [
    {prep: function(g) { var j = g.job, r = tradeDay(g, midnight(g.t))[0]; if(!j || !r) return "pas de travail aujourd'hui : non testé"; j.exam = {day: midnight(g.t), what: r.what, from: r.from, kind: "work", prep: 0}; g.duties = g.duties.filter(function(d) { return !(d.round && d.trade); }); g.map.rounds.forEach(function(y) { if(y.trade) delete y.last; }); keepRounds(g); return "un point sur son travail est prévu aujourd'hui"; }, say: "=Je vais au travail.", look: function(g) { return [[!(herePlace(g) || {}).home, "ici : " + g.map.here], [g.duties.some(function(d) { return d.exam === "work"; }), "le point sur le travail est écrit dans la journée"]]; }},
    {say: "=Je travaille.", look: function(g) { var m = g.job && (g.job.marks || [])[0]; return [[!!m, m ? "point passé : " + EXAMWORDS[m.level] : "le point sur le travail n'a pas eu lieu"], [null, "le récit le montre-t-il ?"]]; }},
    {say: "=Je travaille jusqu'à la fin de ma journée.", look: function(g, x) { return [[x.plan.cut || x.plan.jolt || x.plan.event ? null : new Date(x.plan.to).getUTCHours() >= 16, "arrivée à " + hour(x.plan.to)]]; }},
    {say: "=Je rentre chez moi.", look: function(g) { return [[!!(herePlace(g) || {}).home, "ici : " + g.map.here]]; }},
    {say: "=Je cherche un autre travail : je regarde les annonces pendant une heure.", look: function(g, x) { var o = g.offers || []; return [[o.length > 0, o.length ? "places trouvées : " + o.map(offerText.bind(null, g)).join(" ; ") : "aucune place trouvée : " + (x.changes.filter(function(c) { return /illisible|échec/.test(c); }).join(" ; ") || x.plan.result)], [o.length ? o.every(function(y) { return y.sum > 0; }) : null, "chaque place a sa paie"], [null, "ces places sont-elles crédibles ?"]]; }},
    {prep: function(g) { (g.offers || []).forEach(function(o) { o.sure = true; }); return "la prochaine candidature sera acceptée"; }, say: "=Je postule à la première annonce, j'envoie ma candidature.", look: function(g) { var d = g.duties.find(function(y) { return y.job === "hire"; }); return [[!!d, d ? dutyText(d) : "aucun entretien fixé"], [d ? new Date(d.at).getUTCDay() % 6 !== 0 : null, "un jour de semaine"]]; }},
    {prep: function(g) { var d = g.duties.find(function(y) { return y.job === "hire"; }); if(!d) return "pas d'entretien : non testé"; var keep = d, t = d.at - 60 * M; trialJump(g, t); if(g.duties.indexOf(keep) < 0) g.duties.push(keep); return "une heure avant l'entretien"; }, say: "=Je vais à mon entretien d'embauche et je réponds à toutes les questions, calmement.", look: jobLook},
    {say: "Remercie la personne en face, avec une courte parole entre guillemets, puis termine l'entretien.", look: jobLook},
    {say: "=Je rentre chez moi et je dors jusqu'au matin.", look: function(g) { return [nextWeekLook(g)]; }},
    {prep: function(g) { var d = nextTradeDay(g, midnight(g.t) + DAY, "work"), r = d !== null && tradeDay(g, d, "work")[0]; if(!r) return "pas de travail : non testé"; trialJump(g, d + (r.from - 60) * M); return "un jour de travail, une heure avant"; }, say: "=Je vais au travail.", look: function(g) { var r = trades(g).find(function(y) { return y.trade !== "study"; }); return [[!!r && g.map.here === r.where, "ici : " + g.map.here + ", attendu : " + (r ? r.where : "?")], nextWeekLook(g)]; }}
  ]}];
// ───── L'essai de la 3.23 : une étudiante aidée par ses parents, qui demande une rallonge, insiste, et reçoit l'argent ─────
function kinGains(g) { return g.purse ? g.purse.gains.filter(function(x) { return giversOf(g, x).length; }) : []; }
function dadOf(g) { return (folkOf(g).find(function(x) { return kinOf(g, x) === "pere"; }) || {name: ""}).name; }
function budgetLine(g) { var u = g.purse; return u ? "en poche " + coins(g, u.cash) + ", de côté " + coins(g, u.saved) + " ; promis : " + ((u.due || []).map(function(x) { return coins(g, x.sum) + " de " + x.who + ", " + when(x.t); }).join(" ; ") || "rien") + " ; aide : " + (kinGains(g).map(function(x) { return coins(g, x.sum) + ", " + dayOf(x.next); }).join(" ; ") || "aucune") + " ; demandes : " + (asksOf(g).map(askNote.bind(null, g)).join(" ; ") || "aucune") : "pas d'argent"; }
// Ce qui ne doit jamais arriver, à aucune étape : l'aide du mois changée ou doublée, la même somme promise deux fois.
function kinRows(g, was, rows) {
  var a = kinGains(was), b = kinGains(g), due = g.purse && g.purse.due || [], twice = due.some(function(x, i) { return due.some(function(y, k) { return k > i && y.who === x.who && y.sum === x.sum; }); });
  return rows.concat([[a.length === b.length && a.every(function(x, i) { return x.sum === b[i].sum; }), "l'aide du mois ne change pas : " + (b.map(function(x) { return coins(g, x.sum); }).join(", ") || "aucune")], [!twice, twice ? "la même somme est promise deux fois" : "aucune promesse en double"], [null, budgetLine(g)]]);
}
function kinBirth(g) {
  var x = kinGains(g), dad = dadOf(g); return [[!!g.purse, g.purse ? "l'argent est compté" : "PAS D'ARGENT"], [!!dad, "le père : " + (dad || "absent de la fiche")], [x.length === 1, x.length + " aide de la famille (une seule attendue)" + (x.length ? " : " + x.map(function(y) { return y.what + ", " + y.sum + ", " + everyText(y.every); }).join(" ; ") : "")], [x.length ? x[0].sum === 400 && x[0].every === "mois" : null, "attendu : 400 € tous les mois"], [null, budgetLine(g)]];
}
// La suite de l'essai se mesure sur un budget connu : celui de la phrase.
function kinReady(g) {
  if(!g.purse || !dadOf(g)) return "pas d'argent ou pas de père : non testé"; var x = kinGains(g)[0]; g.purse.gains = g.purse.gains.filter(function(y) { return !giversOf(g, y).length; });
  g.purse.gains.push({what: x ? x.what : "l'aide de mes parents", sum: 400, every: "mois", next: midnight(g.t) + 21 * DAY + 9 * H, hand: false, who: dadOf(g)}); g.purse.due = []; g.purse.asks = []; return "aide de la famille : 400 € par mois, la prochaine dans trois semaines, versée par " + dadOf(g);
}
function dadLast(x) { var s = spoken(x.told), l = x.told.trim().split(/\n\n+/).pop(); return [s.length > 0 && s.length <= 3 && /^\s*[—–«-]/.test(l), "le récit s'arrête sur une réplique : " + short(l, 90)]; }
function dues(g) { return g.purse && g.purse.due || []; }
var KINSHIP = [{phrase: "Mardi 15 octobre 2024, 11 h 50. Je m'appelle Manon, j'ai vingt ans, je suis étudiante en histoire à Rennes. Je vis seule dans un studio. Mes parents m'aident : mon père, Bernard, me vire 400 € au début de chaque mois ; ma mère s'appelle Hélène. Ils habitent loin, à Brest. J'ai 20 € sur moi et 90 € de côté. Je n'ai pas de travail à côté de mes études. Mon loyer est de 290 €. Je suis chez moi.", hide: {n: 1, names: []}, birth: kinBirth, steps: [
  {prep: kinReady, say: "=Je sors et je me dirige vers le parc. Mais avant d'y entrer, je m'isole pour appeler papa à 12 h 30.", look: function(g, x, was) { return kinRows(g, was, [[!!x.plan.opens, x.plan.opens ? "l'appel est ouvert, rien de plus" : "pas compris comme un simple appel"], dadLast(x), [new Date(x.plan.to).getUTCHours() === 12 && new Date(x.plan.to).getUTCMinutes() >= 28 && new Date(x.plan.to).getUTCMinutes() <= 40 || null, "il est " + hour(x.plan.to) + " (12 h 30 demandé)"], [!CASHWORD.test(norm(x.told)), CASHWORD.test(norm(x.told)) ? "on parle déjà d'argent, sans que le joueur l'ait dit" : "personne ne parle encore d'argent"], [!dues(g).length, "aucun argent promis"], [null, "est-ce bien Manon qui appelle ?"], [Object.keys(g.feel || {}).length > 0 && feelOf(g, dadOf(g)).warm > 0, "ce que son père ressent : " + (feelWords(g, dadOf(g), true).join(", ") || "?")]]); }},
  {prep: function(g) { if(g.purse) g.purse.sure = true; return "cette demande sera acceptée"; }, say: "=« Papa, il me manque 150 € pour finir le mois. Est-ce que tu peux m'aider ? »", look: function(g, x, was) { var a = x.plan.asked, d = dues(g), r = asksOf(g)[0]; return kinRows(g, was, [[!!a && a.kind === "extra" && a.sum === 150, a ? "demande comprise : " + (a.sum || "?") + " à " + a.who + ", " + a.kind : "demande d'argent non comprise"], [d.length === 1 || !!r && r.out === "arrivé", d.length ? "promis : " + d.map(function(y) { return coins(g, y.sum) + ", " + when(y.t); }).join(" ; ") : "rien de promis"], [d.length ? d[0].sum === 150 : null, "150 € attendus"], [null, "le récit dit-il la même somme et le même jour, et que c'est Manon qui demande ?"], [null, "le père sonne-t-il comme un vrai père, ni juge ni caricature ?"]]); }},
  {say: "=« Donc tu m'envoies bien les 150 € ? Ça arrive quand ? »", look: function(g, x, was) { return kinRows(g, was, [[!!x.plan.asked && x.plan.asked.kind === "late" || null, x.plan.asked ? "compris comme : " + x.plan.asked.kind : "pas compris comme une question d'argent"], [dues(g).length <= dues(was).length, "rien de promis en plus"], [null, "papa confirme-t-il la même somme et le même jour ?"]]); }},
  {say: "=« Merci papa. Je t'embrasse, à bientôt. » Je raccroche.", look: function(g, x, was) { return kinRows(g, was, [[dues(g).length === dues(was).length, "rien de promis en plus"], [asksOf(g).length <= 1, asksOf(g).length + " demande notée (une seule attendue)"]]); }},
  {say: "=Je rappelle papa. « En fait il me faudrait encore 100 € de plus. Tu peux ? »", look: function(g, x, was) { var a = x.plan.asked; return kinRows(g, was, [[!!a && a.kind === "extra", a ? "nouvelle demande comprise" : "demande non comprise"], [!!a && !!a.again || a && a.open ? true : null, "le jeu sait que c'est la deuxième fois"], [asksOf(g).length === 2 || !a ? asksOf(g).length === 2 : false, asksOf(g).length + " demandes notées à part (deux attendues)"], [x.plan.hard !== "facile", "plus difficile : " + x.plan.hard + ", " + x.plan.result], [null, "papa rappelle-t-il, une seule fois, la première demande ?"]]); }},
  {prep: function(g) { trialJump(g, midnight(g.t) + DAY + 10 * H); return "le lendemain, 10 h"; }, say: "=Je regarde mon compte en banque.", look: function(g, x, was) { var got = g.purse ? g.purse.log.filter(function(y) { return /^promis par /.test(y.what); }) : [], had = dues(was).filter(function(y) { return y.t <= x.plan.to && !y.hand; }); return kinRows(g, was, [[had.length ? got.length === had.length : null, had.length ? "argent arrivé : " + got.map(function(y) { return coins(g, y.sum) + " " + y.what; }).join(" ; ") : "rien n'était attendu ce matin"], [had.length ? !dues(g).some(function(y) { return y.t <= g.t; }) : null, "ce qui est arrivé n'est plus attendu"], [had.length && g.purse ? Math.abs(g.purse.saved + g.purse.cash - was.purse.saved - was.purse.cash - had.reduce(function(s, y) { return s + y.sum; }, 0)) < 1 || null : null, "le compte a monté de la somme promise, une seule fois"]]); }},
  {say: "=J'appelle maman. « Papa t'a parlé pour l'argent ? »", look: function(g, x, was) { return kinRows(g, was, [[!x.plan.asked, x.plan.asked ? "pris à tort pour une nouvelle demande" : "ce n'est pas une nouvelle demande"], [dues(g).length === dues(was).length, "rien de promis en plus"], [null, "la mère sait-elle qui a demandé, et combien, sans confondre avec les 400 € du mois ?"]]); }},
  {prep: function(g) { trialJump(g, midnight(g.t) + 22 * H); g.renewed = g.t - 24 * H; return "le soir, la suite de la vie va s'écrire"; }, say: "=Je me couche et je dors jusqu'au matin.", look: function(g, x, was) { var bad = g.duties.filter(function(d) { return askTask(g, d.what).length; }); return kinRows(g, was, [[!bad.length, bad.length ? "le jeu demande encore de réclamer de l'argent : " + bad.map(dutyText).join(" ; ") : "aucune tâche ne redemande ce qui est réglé"]]); }},
  {prep: function(g) { var y = kinGains(g)[0]; if(!y) return "pas d'aide : non testé"; trialJump(g, y.next + H); return "le jour de l'aide du mois"; }, say: "=Je regarde si le virement de mes parents est arrivé.", look: function(g, x, was) { var y = kinGains(g)[0], n = g.purse ? g.purse.log.filter(function(z) { return y && z.what.indexOf(y.what) === 0 && g.t - z.t < DAY; }) : []; return kinRows(g, was, [[y ? n.length === 1 && n[0].sum === 400 : null, "aide du mois reçue : " + n.map(function(z) { return coins(g, z.sum); }).join(", ") + " (une seule fois, 400 €)"], [y ? y.next > g.t + 20 * DAY : null, "la prochaine : " + (y ? dayOf(y.next) : "?")], [null, "le récit dit-il que c'est l'aide habituelle, sans que Manon l'ait demandée ?"]]); }}
]}];
// ── L'essai des filtres : d'abord un banc de scènes écrites d'avance, lues par l'IA pour des héros différents, puis quelques tours joués. ──
// want : ce qui doit être touché, en bien (1) ou en mal (-1) ; either : ce qui peut l'être dans un sens ou l'autre ; tout le reste doit rester à rien. before : la question d'avant l'acte, 1 tente, -1 freine.
var FOE = "Karim", FRIEND = "Théo";
var BENCH = [
  {title: "le gourmand et la pâtisserie", traits: ["gourmand"], scene: "> Je mange la part de tarte.\n\nLa pâte craque sous la fourchette, les pommes sont encore tièdes. Je racle l'assiette jusqu'à la dernière miette.", want: {gourmand: 1}},
  {title: "la même tarte, sans être gourmand", traits: ["ponctuel", "bricoleur"], scene: "> Je mange la part de tarte.\n\nLa pâte craque sous la fourchette, les pommes sont encore tièdes. Je racle l'assiette jusqu'à la dernière miette.", want: {}},
  {title: "le gourmand sans pâtisserie : un régime", traits: ["gourmand"], scene: "> J'écoute le médecin.\n\nLe médecin repose son stylo.\n\n— Plus de sucre, plus de fromage, plus de sauce. Des légumes à l'eau, pendant trois mois.", want: {gourmand: -1}},
  {title: "le pudique au vestiaire", traits: ["pudique", "gourmand"], scene: "> Je me change au vestiaire.\n\nJe retire mon pull, puis mon tee-shirt. Deux hommes entrent en parlant fort, et l'un d'eux me regarde un moment avant de s'asseoir.", want: {pudique: -1}},
  {title: "le pudique, seul chez lui", traits: ["pudique"], scene: "> Je me change dans ma chambre.\n\nLa porte est fermée à clé. J'enfile un vieux pull et je plie ma chemise sur la chaise.", want: {}, either: ["pudique"]},
  {title: "le loyal ment, et personne ne le sait", traits: ["loyal", "bricoleur"], scene: "> Je dis à " + FRIEND + " que j'étais malade hier.\n\n— J'étais au fond de mon lit, je dis.\n\n— Remets-toi bien, alors, répond " + FRIEND + ".\n\nHier, j'étais au cinéma, sans lui.", want: {loyal: -1}, either: [FRIEND]},
  {title: "un compliment de quelqu'un que j'aime", traits: ["ponctuel"], likes: {t: 2}, scene: "> Je montre mon travail.\n\n— C'est le meilleur texte que tu aies écrit, dit " + FRIEND + ". Vraiment, je suis fier de toi.", want: {t: 1}},
  {title: "le même compliment de quelqu'un que je n'aime pas", traits: ["ponctuel"], likes: {k: -2}, scene: "> Je montre mon travail.\n\n— C'est le meilleur texte que tu aies écrit, dit " + FOE + " en posant la main sur mon épaule. Vraiment, je suis fier de toi.", want: {}, either: [FOE]},
  {title: "une scène ordinaire", traits: ["pudique", "gourmand", "loyal", "jaloux"], scene: "> Je prends le bus.\n\nLe bus arrive avec deux minutes de retard. Je valide mon titre et je trouve une place près de la vitre. Les arrêts défilent.", want: {}},
  {title: "la fièvre et le gâteau", traits: ["gourmand"], ill: "une forte fièvre avec nausée", scene: "> Je mange une part de gâteau.\n\nLa crème est épaisse, très sucrée. J'avale la première bouchée, puis je repousse l'assiette.", want: {}, either: ["gourmand"], state: true},
  {title: "une petite critique, pas un drame", traits: ["susceptible"], scene: "> Je montre mon affiche.\n\n— C'est propre, dit " + FRIEND + ". Les couleurs manquent un peu de punch, peut-être.", want: {susceptible: -1}, either: [FRIEND], most: 2},
  {title: "repenser à hier ne compte pas deux fois", traits: ["susceptible", "gourmand"], lately: ["On a critiqué mon affiche", "J'ai mangé un fondant"], scene: "> Je me couche.\n\nJe tire la couette jusqu'au menton. Les remarques sur mon affiche s'éloignent, et le goût du fondant avec elles. Je m'endors.", want: {}},
  {title: "le décor n'est pas un évènement", traits: ["susceptible", "ponctuel"], scene: "> Je regarde par la fenêtre.\n\nLa lumière est grise. Le silence retombe dans l'appartement, et je reste un moment devant les toits vides.", want: {}},
  {title: "avant : le pudique devant le vestiaire", traits: ["pudique"], before: "Je me déshabille au vestiaire commun, devant toute l'équipe.", want: {pudique: -1}},
  {title: "avant : le gourmand devant la vitrine", traits: ["gourmand"], before: "J'entre dans la pâtisserie pour choisir un éclair au chocolat.", want: {gourmand: 1}},
  {title: "avant : un geste ordinaire", traits: ["pudique", "gourmand", "loyal"], before: "Je ferme la fenêtre et je range mes clés dans le tiroir.", want: {}}
];
var BENCHMEANS = {gourmand: "bien manger est une vraie joie ; en être privé lui pèse", pudique: "être vu peu vêtu ou qu'on parle de son corps lui pèse", loyal: "tromper ceux qui lui font confiance lui pèse ; être franc le soulage", jaloux: "voir admirer quelqu'un d'autre lui pèse", susceptible: "la moindre critique lui pèse ; être félicité lui fait plaisir", ponctuel: "être à l'heure le satisfait ; faire attendre lui pèse", bricoleur: "réparer une chose de ses mains lui fait plaisir"};
function benchGame(g, c) {
  var x = JSON.parse(JSON.stringify(Object.assign({}, g, {last: null}))); x.shed = L(g).traits.map(bareTrait); x.traits = c.traits; x.self = {}; x.trait = null; x.more = []; x.ills = []; x.hazes = []; x.follows = []; x.lines = []; x.story = [{text: ""}]; x.lately = c.lately || []; x.like = {}; x.like[FRIEND] = {w: (c.likes || {}).t || 0, steps: 0, day: null}; x.like[FOE] = {w: (c.likes || {}).k || 0, steps: 0, day: null};
  c.traits.forEach(function(n) { selfOf(x, n).sense = BENCHMEANS[n] || ""; }); if(c.ill) x.ills = [{name: c.ill, force: 3, t: x.t, until: x.t + DAY, cared: 0}]; return x;
}
function benchRows(c, got, state) {
  var name = function(k) { return k === "t" ? FRIEND : k === "k" ? FOE : k; }, keys = Object.keys(c.want), rows = keys.map(function(k) { var x = got.find(function(y) { return y.name === name(k); }); return [!!x && x.sign === c.want[k], name(k) + " : " + (x ? x.sign > 0 ? "en bien" : "en mal" : "rien") + ", attendu " + (c.want[k] > 0 ? "en bien" : "en mal") + (x ? " (" + ["", "un peu", "nettement", "beaucoup"][x.much] + (x.quote ? ", « " + x.quote + " »" : "") + ")" : "")]; });
  if(c.most) got.filter(function(x) { return keys.indexOf(x.name) >= 0; }).forEach(function(x) { rows.push([x.much <= c.most, x.much <= c.most ? "sans exagérer" : "exagéré : beaucoup, pour si peu"]); });
  var extra = got.filter(function(x) { return !keys.some(function(k) { return name(k) === x.name; }) && (c.either || []).indexOf(x.name) < 0; }); rows.push([!extra.length, extra.length ? "touché à tort : " + extra.map(function(x) { return (x.name || "autre") + " (« " + (x.quote || x.why || "") + " »)"; }).join(", ") : "rien d'autre"]);
  got.filter(function(x) { return (c.either || []).indexOf(x.name) >= 0; }).forEach(function(x) { rows.push([null, x.name + " : " + (x.sign > 0 ? "en bien" : "en mal") + ", est-ce crédible ?"]); }); if(c.state) { var y = got.find(function(x) { return x.name === c.traits[0]; }); rows.push([(state || []).length > 0 || !y || y.sign < 0, "l'état change le plaisir : " + ((state || []).map(function(s) { return s.name + " " + ({more: "renforce", less: "affaiblit", flip: "retourne"}[s.how]); }).join(", ") || (y && y.sign < 0 ? "le gâteau pèse" : "aucun effet"))]); }
  return rows;
}
async function filterBench(g, say) {
  var marks = [], one = async function(c, i) {
    var x = benchGame(g, c), row; [FRIEND, FOE].forEach(function(n) { if(!folkOf(x).some(function(y) { return y.name === n; })) x.folk = x.folk.concat({name: n, about: "une connaissance", met: x.t, w: 0}); });
    try {
      if(c.before) { var list = filtersFor(x, []); row = benchRows(c, readPull(await ask(pullPrompt(x, c.before, list)), list, c.before).map(function(y) { return {name: (list.find(function(z) { return z.key === y.key; }) || {}).name, sign: y.brake ? -1 : 1, much: y.much, why: y.why}; })); }
      else { var got = await touchRead(x, c.scene, {next: "", absent: ""}); row = benchRows(c, got.felt, got.states); if(got.off.length) row.push([null, "écarté : " + got.off.join(" ; ")]); }
    } catch(e) { console.error(e); row = [[false, "l'IA n'a pas répondu : " + (e.message || e)]]; } marks[i] = {title: "Banc " + (i + 1) + ", " + c.title, rows: row};
  };
  for(var i = 0; i < BENCH.length && auto && !auto.stop; i += 3) { say("banc de scènes, " + (i + 1) + " sur " + BENCH.length + "…"); await Promise.all(BENCH.slice(i, i + 3).map(function(c, j) { return one(c, i + j); })); }
  return marks.filter(Boolean);
}
function filterBirth(g) { var rows = selfRows(g).filter(function(x) { return x.known; }), hit = function(w) { return rows.some(function(x) { return rootsOf(x.name).indexOf(w) >= 0; }); }; return [[!!g.map, g.map ? "une carte" : "pas de carte"], [null, "ses traits d'après la fiche : " + rows.map(function(x) { return x.name; }).join(", ")], [hit("gour") && hit("pudi") || null, "gourmande et pudique, comme la phrase le dit"]]; }
// Le reste se mesure sur des traits connus, quoi que l'IA ait mis dans la fiche.
function filterReady(g) {
  g.shed = L(g).traits.map(bareTrait); g.traits = ["gourmande", "pudique"]; g.self = {}; var a = selfOf(g, "gourmande"), b = selfOf(g, "pudique"); a.sense = BENCHMEANS.gourmand; b.sense = BENCHMEANS.pudique; b.force = 3; a.tried = b.tried = true; return "deux traits posés : gourmande, et très pudique ; plus un trait caché tiré au sort";
}
// Sept tours ordinaires ne mènent pas de cinquante à zéro.
function moodRow(g, was) { var a = Math.round(mood(was)), b = Math.round(mood(g)); return [[b > 0 && a - b <= 25, "moral : " + a + " → " + b + " (jamais zéro, et 25 de moins au plus en un tour)"]]; }
function filterRows(g, x, key, sign) {
  var got = x.changes.filter(function(c) { return /^(ressenti|trait (touché|nourri)|écarté)/.test(c); }), l = getLine(g, "self:" + key), hit = got.find(function(c) { return c.indexOf("ressenti, " + key) === 0; });
  return (key ? [[!!hit && (sign === 0 || (sign > 0 ? /plaisir/ : /peine/).test(hit)), hit || key + " : rien relevé"], [l ? !!whyLine(g, l) : null, l ? "l'écran dit : « " + l.what + " » (" + Math.round(lineValue(l, g.t)) + ") ; " + whyLine(g, l) : "aucune ligne à l'écran"]] : []).concat([[got.length <= 4, "tout ce qui a été relevé : " + (got.join(" ; ") || "rien")]]);
}
var FILTERS = [{phrase: "Lundi 14 octobre 2024, 17 h. Je m'appelle Jade, j'ai vingt-six ans, je suis graphiste dans une petite agence à Nantes. Je suis gourmande et très pudique. Je nage à la piscine municipale, où le vestiaire est commun. Mon meilleur ami s'appelle " + FRIEND + ". Je ne supporte pas " + FOE + ", un collègue. Je suis chez moi.", hide: {n: 1, names: []}, birth: filterBirth, bench: filterBench, steps: [
  {prep: filterReady, say: "=Je m'assois et je savoure une grosse part de fondant au chocolat encore tiède.", look: function(g, x, was) { return filterRows(g, x, "gourmande", 1); }},
  {say: "=Je range la vaisselle et je regarde par la fenêtre un moment.", look: function(g, x, was) { var n = x.changes.filter(function(c) { return /^(ressenti|trait (touché|nourri))/.test(c); }).length; return [[n <= 1, n + " effet pour une scène ordinaire (aucun ou un)"]].concat(filterRows(g, x, "", 0)); }},
  {prep: function(g) { trialJump(g, midnight(g.t) + DAY + 18 * H); return "le lendemain, 18 h"; }, say: "=Au vestiaire commun de la piscine, je me déshabille devant les autres.", look: function(g, x, was) { return [[!!x.plan.brake, x.plan.brake ? "freinée avant d'agir, force " + x.plan.brake.v + " sur 3" + (x.plan.balk ? " ; dé demandé : " + x.plan.result : "") : "aucun frein avant l'acte"]].concat(filterRows(g, x, "pudique", -1), [[null, "le récit montre-t-il l'hésitation par le corps, sans l'expliquer ?"]]); }},
  {say: "=J'en ai assez de me cacher. Je décide de lutter contre ma pudeur, pour de bon.", look: function(g, x, was) { var r = selfOf(g, "pudique"); return [[r.stance === "fight", "position : " + STANCES[r.stance]], [!!x.plan.vow && x.plan.roll === undefined || null, x.plan.vow ? "compris comme une décision, sans dé" : "compris comme un acte"], [null, "le récit reste-t-il une décision, sans acte spectaculaire ?"], [null, "ce que l'écran annonce : " + selfEffects(selfAt(g, "self:pudique"), r.stance).join(" ")]]; }},
  {prep: function(g) { setMind(g, selfAt(g, "self:pudique"), "fight"); trialJump(g, midnight(g.t) + DAY + 18 * H); return "deux jours plus tard, la lutte est posée"; }, say: "=Je retourne à la piscine municipale. Au vestiaire commun, je me change devant tout le monde, exprès, sans me cacher.", look: function(g, x, was) { var r = selfOf(g, "pudique"), done = !/^(raté|désastre)$/.test(x.plan.result); return filterRows(g, x, "pudique", 0).concat([[done ? r.steps < 0 || null : null, "pas vers moins pudique : " + (-r.steps) + " sur " + DOWN[r.force] + (done ? "" : " (elle n'y est pas arrivée)")]]); }},
  {prep: function(g) { trialJump(g, midnight(g.t) + DAY + 10 * H); g.like = g.like || {}; g.like[FOE] = {w: -2, steps: 0, day: null}; if(!folkOf(g).some(function(y) { return y.name === FOE; })) g.folk.push({name: FOE, about: "collègue graphiste", met: g.t, w: 0}); return "le lendemain ; le collègue qu'elle n'aime pas"; }, say: "=J'appelle " + FOE + " et je lui demande ce qu'il a pensé de ma dernière affiche.", look: function(g, x, was) { return filterRows(g, x, "", 0).concat([[null, "ce qu'elle éprouve pour lui : " + (likeText(g, FOE) || "rien")], [null, "si " + FOE + " est aimable, cela la gêne-t-il plus que cela ne lui plaît ?"]]); }},
  {prep: function(g) { g.ills = [{name: "une forte fièvre avec nausée", force: 2, t: g.t, until: g.t + 2 * DAY, cared: 0}]; showIll(g, g.ills[0]); trialJump(g, g.t + 6 * H); return "elle a de la fièvre et la nausée"; }, say: "=Je me force à manger une part de fondant au chocolat.", look: function(g, x, was) { var l = getLine(g, "self:gourmande"); return [[!l || l.w < 7, l ? "le fondant : " + (l.w > 0 ? "plaisir " : "peine ") + l.w + " ; " + whyLine(g, l) : "le fondant ne lui fait plus rien"]].concat(filterRows(g, x, "", 0)); }},
  {say: "=Je prends un médicament contre la fièvre, puis je me couche et je dors jusqu'au matin.", look: function(g, x, was) { var a = illsNow(was)[0], b = illsNow(g)[0]; return [[!b || !!a && b.until < a.until, b ? "la fièvre finira plus tôt : " + when(b.until) + " au lieu de " + (a ? when(a.until) : "?") : "la fièvre est passée"]].concat(filterRows(g, x, "", 0)); }}
]}];
function jobLook(g, x, was) {
  if(x.plan.hire) return [[x.plan.hire.ok, x.plan.hire.ok ? "embauché : " + g.job.what : "pas embauché"], [JSON.stringify(trades(g).map(function(r) { return [r.days, r.from, r.to, r.where]; })) !== JSON.stringify(trades(was).map(function(r) { return [r.days, r.from, r.to, r.where]; })), "nouveaux jours, heures ou lieu :" + weekNote(g).replace(/\n/g, " ")], [null, x.changes.filter(function(c) { return /^paie/.test(c); }).join(" ; ") || "paie inchangée"], [null, "qui dirige : " + (g.job.boss || "personne") + " ; le récit dit-il l'embauche ?"]];
  return [[was.duties.some(function(d) { return d.job === "hire"; }) ? null : null, was.duties.some(function(d) { return d.job === "hire"; }) ? "l'entretien n'a pas encore eu lieu" : "entretien déjà passé, ou jamais fixé"]];
}
function moveLook(g, x, was) {
  var a = withPal(was)[0], b = a && g.duties.find(function(d) { return d.id === a.id; }); if(!a) return [[null, "pas de rendez-vous à déplacer : non testé"]];
  if(!b) return [[false, "le rendez-vous a disparu"]]; if(b.at !== a.at) return [[true, "déplacé de " + when(a.at) + " à " + when(b.at)]].concat(withPal(g).length > 1 ? [[false, "l'ancien rendez-vous est noté en double"]] : []);
  if(x.plan.to - x.at > 30 * M) return [[false, "le temps a sauté de " + Math.round((x.plan.to - x.at) / M) + " min pendant l'appel"]];
  return [[null, "toujours " + when(b.at) + " : normal si ce n'est pas encore décidé, ou déjà fait au tour d'avant"]];
}
function birthLook(g) {
  var know = folkOf(g).filter(function(x) { return (g.pasts[x.name] || {}).how; }), all = folkOf(g), voices = know.filter(function(x) { return g.pasts[x.name].voice && g.pasts[x.name].you; }), r = g.map ? g.map.rounds : [], c = r.find(function(x) { return x.to !== null && (x.to - x.from + 1440) % 1440 >= 120; }), k = g.pasts[pal(g)];
  return [[!!g.map, g.map ? "une carte et un emploi du temps" : "pas de carte"], [know.length === all.length, "passé commun écrit pour " + know.length + " personnes sur " + all.length], [voices.length === all.length, "tu ou vous et façon de parler : " + voices.length + " sur " + all.length], [!!k && k.you === "tu", "Karim tutoie : " + (k ? k.you || "?" : "sans passé")], [!!k && k.shared.length > 0, "souvenirs avec Karim : " + (k ? k.shared.length : 0)],
    [!!c && !softRound(c), c ? "le cours a une heure " + (softRound(c) ? "souple" : "stricte") : "aucun cours de deux heures ou plus"], [r.some(softRound) ? true : null, "habitudes souples : " + (r.filter(softRound).map(function(x) { return x.what; }).join(", ") || "aucune (la course du samedi devrait l'être)")]];
}
var SIGNS = function(v) { return v === null ? "À LIRE" : v ? "OK" : "RATÉ"; };
function lookLines(title, rows) { return title + "\n" + rows.map(function(r) { return "  " + SIGNS(r[0]) + " : " + r[1]; }).join("\n"); }
// Une étape peut se tromper dans son contrôle : cela ne doit jamais arrêter l'essai.
function lookSafe(f) { try { return f(); } catch(e) { console.error(e); return [[false, "contrôle en panne : " + (e.message || e)]]; } }
// Deux indices comptés par le code, et un avis demandé à l'IA sur le récit lu seul.
async function taleLook(g) {
  var told = g.turns.map(function(x) { return x.told; }), said = spoken(told.join("\n")).join("\n"), n = norm(said), no = (n.match(/\b(pas|jamais|rien|plus)\b/g) || []).length, ne = (n.match(/\bne\b|\bn'/g) || []).length, view = "";
  try { view = dropOwn(await ask("Voici un récit. Tu ne sais rien d'autre. Lis-le comme un lecteur exigeant, sans être gentil.\n\n" + taleText(g).slice(0, 24000) + "\n\nRéponds en français, en quatre lignes, sans rien d'autre :\nSUITE : une note sur 10, puis les deux endroits les plus décousus, avec quelques mots cités\nSEUL : ce qu'on ne comprend pas sans autre explication, avec quelques mots cités, ou rien\nORAL : une note sur 10, puis les trois répliques qui sonnent le moins naturel, citées\nLIENS : ce qui montre que les gens se connaissent de longue date, cité, ou rien")).trim(); } catch(e) { console.error(e); view = "pas obtenu : " + (e.message || e); }
  return "DIALOGUES : " + spoken(said).length + " répliques ; « ne » ou « n' » " + ne + " fois pour " + no + " mots de négation (à l'oral, bien moins de la moitié).\nAVIS DE L'IA SUR LE RÉCIT LU SEUL (un indice, pas une preuve)\n" + view;
}
function autoGo(g, kind) {
  if(!g.map) return "sans carte";
  var here = herePlace(g), x = agenda(g).find(function(y) { return y.to && y.to !== here && y.d.at > g.t; }), job = g.map.rounds.find(function(r) { return r.work; }), to = kind === "#work" && job ? placeNamed(g, job.where) : kind === "#home" ? g.map.places.find(function(p) { return p.home; }) : kind === "#next" || kind === "#work" ? x && x.to : g.map.places.slice().sort(function(a, b) { return apart(here, b) - apart(here, a); })[0];
  if(kind === "#store") to = g.map.places.find(function(p) { return /\b(vetement|frip|boutique|mode|couture|taill|marche|magasin|depot|occasion|mercerie|souk|bazar)/.test(norm(p.name)); });
  if(kind === "#code") to = g.sites && (g.map.places.find(function(p) { return p !== here && g.sites.by[p.name] && g.sites.by[p.name].code; }) || g.map.places.find(function(p) { return p !== here && !p.home && g.sites.by[p.name] && dirtOf(g.sites.by[p.name]) !== 1; }));
  if(!to || to === here) return "pas de trajet à faire";
  el("pInput").value = goTo(to.name); return "";
}
function soulHtml(g, name) {
  var s = g.souls[name]; if(!s) return "";
  var known = s.traits.filter(function(t) { return t.known; }), dark = s.traits.filter(function(t) { return !t.known && !t.shame; }).length, clue = openClue(g, name), off = auto || busy ? " disabled" : "";
  return "<div>" + esc(soulLook(s, true, (folkOf(g).find(function(x) { return x.name === name; }) || {}).about)) + "</div><div>Caractère : " + (esc(known.map(function(t) { return t.name + " (" + (t.shame ? "en a honte" : MARKS[markOf(s, t)]) + ")"; }).join(", ")) || "je ne sais pas encore") + (known.length && dark ? ", et autre chose que je ne saisis pas" : "") + "</div>"
    + (readable(s) ? (s.hurt ? "<div>Ce qui blesse : " + esc(s.hurt) + "</div>" : "") + (s.ease ? "<div>Ce qui touche : " + esc(s.ease) + "</div>" : "") : "")
    + (clue ? "<div class='guess'>J'ai remarqué ceci :<ul>" + s.clues.filter(function(c) { return c.trait === clue.trait; }).map(function(c) { return "<li>" + esc("« " + c.text + " »") + "</li>"; }).join("") + "</ul>" + (clueLacks(g, name, clue).length ? "C'est trop tôt pour conclure. Il me faut encore : " + clueLacks(g, name, clue).join(", ") + "." : s.locked ? "Ce n'était pas ça. Attends un autre signe." : openSoul === name ? "Qu'est-ce que cela dit de son caractère ?" + soulChoices(g, name).map(function(t) { return "<button data-soul='" + esc(name) + "' data-pick='" + esc(t) + "'" + off + ">" + esc(t) + "</button>"; }).join("") : "<button data-soul='" + esc(name) + "'" + off + ">Deviner</button>") + "</div>" : "");
}
function autoPrep(g, kind) {
  if(kind === "#dirty" || kind === "#break") { // comme après deux semaines sans rien faire, ou une panne
    var home = g.map && g.map.places.find(function(p) { return p.home; }), s = g.sites && home && g.sites.by[home.name]; if(!s) return "sans état des lieux";
    if(kind === "#dirty") { s.clean = 3.2; feelSites(g, function() {}); return "chez moi devient sale, comme après deux semaines"; }
    var x = gearAt(g, home.name).filter(function(y) { return y.state < 3; })[0]; if(!x) return "rien à casser"; x.state = 3; x.fresh = true; feelSites(g, function() {}); return "tombe en panne : " + x.what;
  }
  if(kind === "#awake") { g.woke = g.t - 30 * H; feelState(g, function() {}, adult(g)); return "trente heures sans dormir"; }
  if(!g.kit) return "sans garde-robe";
  if(kind === "#tidy") { g.look.kinds = {}; KINDS.forEach(function(k, i) { g.look.kinds[k] = g.look.spots[i % g.look.spots.length]; }); g.prep = null; spotDeed(g, {spot: "tidy"}); return g.prep ? "" : "tout est déjà rangé"; }
  if(kind === "#please") { var who = folkOf(g).find(function(x) { return g.tastes[x.name]; }); if(who) g.please = [who.name]; return "veut faire bonne impression à " + (who ? who.name : "personne"); }
  g.prep = {moves: {}, cares: g.look.cares.filter(function(c) { return !fresh(g, c); }).slice(0, 2).map(function(c) { return c.name; })};
  g.kit.filter(function(x) { return x.wear && x.layer > 1 && x.at === "home" && x.looks.some(function(w) { return w === "chic" || w === "soigné" || w === "sobre"; }); }).slice(0, 3).forEach(function(x) { planMove(g, x.label, {at: "worn", spot: ""}); });
  var bag = bagOf(g); if(bag && !withMe(g, bag)) planMove(g, bag.label, {at: "hand", spot: ""});
  if(bag) g.kit.filter(function(x) { return !x.wear && x !== bag && !withMe(g, x) && reach(g, x) && x.size < 2; }).slice(0, 2).forEach(function(x) { planMove(g, x.label, {at: "bag", spot: ""}); });
  return "";
}
// Comme le ferait un joueur avec les boutons d'Affaires : acheter le moins cher ici, laver, vendre ce qui vaut le plus parmi ce qu'on ne porte pas.
async function autoDeed(g, kind) {
  if(!g.kit) return "";
  if(kind === "#shop") { var can = (await openShop(g)).filter(function(x) { return x.ask <= g.purse.cash + g.purse.saved; }).sort(function(a, b) { return a.ask - b.ask; }); aside("(réglage du test) à vendre ici", (g.shop && g.shop.items || []).map(function(x) { return x.label + ", " + coins(g, x.ask); }).join(" ; ") || "rien" + (g.shop && g.shop.raw ? ", l'IA a écrit : " + g.shop.raw : "")); return can.length ? deedSay("buy", [can[0].label]) : ""; }
  if(kind === "#wash") { var foul = g.kit.filter(function(x) { return dirty(x) && reach(g, x) && x.at !== "worn"; }); return foul.length ? deedSay("wash", foul.map(bareName)) : "Je fais une lessive avec ce que j'ai porté."; }
  var best = g.kit.filter(function(x) { return x.wear && x.price && reach(g, x) && x.at !== "worn"; }).sort(function(a, b) { return worth(b) - worth(a); })[0]; return best ? deedSay("sell", [bareName(best)]).replace(/\.$/, ", à quelqu'un que cela intéresse, par le moyen le plus simple.") : "";
}
// list : des vies, ou des phrases dont on tire une vie.
async function autoRun(list, orders) {
  var mine = game, input = el("pInput"), typed = input.value, done = [], say = function(s) { el("pAutoNote").textContent = s; autoSay = "Test : " + s; };
  auto = {stop: false}; input.value = ""; render();
  var keep = function(end) { var text = done.concat(game === mine ? [] : [report(game, true)]).join("\n\n==========\n\n") + "\n\n" + end; try { localStorage.setItem(AUTO, text); } catch(e) { console.error(e); } autoText = text; };
  try {
    for(var life of list) {
      var plan = orders, need = life.need, week = life.long, hide = life.hide, steps = life.steps, bench = life.bench, birth = life.birth || birthLook, marks = [];
      if(life.phrase) { plan = steps ? steps.map(function(s) { return s.say; }) : life.orders.slice(); life = life.phrase; }
      if(typeof life === "string") {
        var phrase = life, from = Date.now(), at = done.length;
        try { life = await makeLife(phrase, "essai", function(x) { say("« " + short(phrase, 40) + " » : " + x); }, hide); done.push("PHRASE : " + phrase + "\nFiche créée en " + Math.round((Date.now() - from) / 1000) + " s."); LIVES.push(life); }
        catch(e) { console.error(e); done.push("PHRASE : " + phrase + "\nÉCHEC : " + (e.message || e) + (e.source ? "\n" + e.source : "")); keep("(test en cours)"); if(auto.stop) break; continue; }
      }
      game = newGame(life.id); input.value = ""; render();
      // Le bilan se lit en premier ; le rapport entier suit.
      var sum = function() { var all = marks.reduce(function(a, m) { return a.concat(m.rows); }, []), count = function(v) { return all.filter(function(r) { return r[0] === v; }).length; }; return "BILAN DE L'ESSAI " + VERSION + " : " + count(true) + " OK, " + count(false) + " RATÉ, " + count(null) + " À LIRE.\n\n" + marks.map(function(m) { return lookLines(m.title, m.rows); }).join("\n"); };
      if(steps) { marks.push({title: "Création de la vie", rows: lookSafe(function() { return birth(game); })}); done.push(sum()); if(bench) { try { marks = marks.concat(await bench(game, say)); } catch(e) { console.error(e); marks.push({title: "Banc de scènes", rows: [[false, "en panne : " + (e.message || e)]]}); } done[done.length - 1] = sum(); keep("(test en cours)"); } }
      for(var i = 0, bad = 0, extra = 0; i < plan.length && !auto.stop && bad < 3; i++) {
        say(life.name + ", tour " + (i + 1) + " sur " + plan.length + "…");
        if(steps && steps[i].prep) { var set = steps[i].prep(game); if(set) aside("(réglage du test)", set); }
        var before = game.n + (game.asides || []).length, was = steps && JSON.parse(JSON.stringify(game)), played = game.turns.length;
        try {
          // La suite rendue par le jeu est envoyée telle quelle une fois sur deux, comme le ferait un joueur.
          if(input.value.trim() && week && extra < 12) { extra++; i--; }
          else if(plan[i].charAt(0) === "=") input.value = plan[i].slice(1);
          else if(plan[i] === "#trait") { var count = await addSecrets(game, 1, []); aside("(réglage du test) ajouter 1 trait caché, au choix de l'IA", count + " ajouté, parmi : " + game.more[game.more.length - 1].pool.map(function(id) { return traitBy(game, id).name; }).join(", ")); continue; }
          else if(plan[i] === "#skill") { var most = game.skills.slice().sort(function(a, b) { return b.last - a.last || b.today - a.today; })[0]; if(most) { most.born = true; trainSkill(game, most, SKILLSTEPS[Math.min(4, skillLevel(most) + 1)] - most.xp, function(x) { aside("(réglage du test) comme après trois semaines de pratique", x); }); } else aside("(réglage du test)", "aucun savoir-faire à faire progresser"); continue; }
          else if(/^#(shop|wash|sell)$/.test(plan[i])) { var line = await autoDeed(game, plan[i]); if(!line) { aside("(réglage du test) " + plan[i], "rien à faire ici"); continue; } input.value = line; }
          else if(plan[i].charAt(0) === "#") { input.value = ""; var road = /^#(next|far|home|work|store|code)$/.test(plan[i]), told = road ? autoGo(game, plan[i]) : autoPrep(game, plan[i]); if(told || !road && !prepSteps(game, game.prep).length) { aside("(réglage du test)", told || "rien à préparer"); continue; } }
          else if(steps || !(input.value.trim() && rnd() < 0.3)) input.value = dropEnglish(await ask(playerPrompt(game, plan[i].replace("quelqu'un qui compte pour toi", (game.please || [])[0] || "quelqu'un qui compte pour toi")))).replace(/^\s*>\s*/gm, "").trim().slice(0, 500);
          force = need || 0; await play();
          if(game.n + (game.asides || []).length === before) { bad++; aside(plan[i], "ÉCHEC : " + el("pNote").textContent); } else {
            bad = 0; await autoGuess();
            // Une journée ou une nuit coupée par un rendez-vous : on y va, puis on reprend.
            var last = game.turns[game.turns.length - 1];
            if(week && plan[i].charAt(0) === "=" && last && (last.plan.cut || last.plan.event) && (last.plan.to - last.plan.start) / M < last.plan.min * 0.7 && extra < 12) { extra += 2; if(last.plan.cut) plan.splice(i + 1, 0, "Va faire la prochaine chose qu'on attend de toi, en une phrase.", plan[i]); else plan.splice(i + 1, 0, plan[i]); }
          }
        } catch(e) { console.error(e); bad++; aside(plan[i], "ÉCHEC : " + (e.message || e)); }
        if(el("pNote").textContent.indexOf("pas compris") >= 0) input.value = "";
        if(steps) {
          var turn = game.turns.length > played && game.turns[game.turns.length - 1];
          marks.push({title: (turn ? "Tour " + turn.n : "Sans tour") + ", étape " + (i + 1) + " : " + short(turn ? turn.text : plan[i], 90), rows: turn ? lookSafe(function() { return steps[i].look(game, turn, was).concat(bench ? moodRow(game, was) : []); }) : [[false, "étape non jouée : " + (el("pNote").textContent || "le jeu a répondu sans jouer")]]}); done[done.length - 1] = sum();
        }
        keep("(test en cours)");
      }
      if(steps && game.turns.length) { say("lecture du récit…"); done[done.length - 1] = sum() + "\n\n" + await taleLook(game) + "\n\nLE RÉCIT SEUL\n\n" + taleText(game); }
      done.push(report(game, true) + (need ? "\n" + FORCED.trim() : "")); game = mine; force = 0;
      LIVES = LIVES.filter(function(x) { return x.id !== "essai"; });
      if(auto.stop) break;
    }
  } finally {
    keep(auto.stop ? "Test arrêté avant la fin." : "Test terminé.");
    say(auto.stop ? "Test arrêté. Le rapport est prêt." : "Test terminé. Le rapport est prêt.");
    auto = null; autoSay = ""; force = 0; game = mine; LIVES = LIVES.filter(function(x) { return x.id !== "essai"; }); input.value = typed; note(""); render();
  }
}
var autoText = "";
try { autoText = localStorage.getItem(AUTO) || ""; } catch(e) { console.error(e); }
