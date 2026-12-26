"use strict";
FILES.essais = "3.10.0";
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
    var clue = openClue(g, x.name), soul = g.souls[x.name]; if(!clue || soul.locked) continue;
    var picks = soulChoices(g, x.name), reply = await ask("Voici ce que tu as remarqué chez " + x.name + " (" + x.about + ") :\n" + soul.clues.filter(function(y) { return y.trait === clue.trait; }).map(function(y) { return "- " + y.text; }).join("\n") + "\n\nQu'est-ce que cela dit de son caractère ?\n" + picks.map(function(y, i) { return (i + 1) + ". " + y; }).join("\n") + "\n\nRéponds par un seul numéro."), k = reply.match(/[1-4]/);
    if(k && picks[k[0] - 1]) aside("Deviner " + x.name + " : " + picks[k[0] - 1], soulGuess(g, x.name, picks[k[0] - 1]) ? "juste" : "faux");
  }
  if(getLine(g, "crave") && g.crave) { var what = g.crave.name, x = await nameCrave(g, what); aside("Ce qui me manque : " + what, x ? "suivi créé : " + followText(x) : "échec"); }
  for(var t of traitsOf(g)) {
    var line = getLine(g, traitKey(t)); if(!line || t.known || t.locked || t.hits.length + (t.goods || 0) < 2) continue;
    var list = guessChoices(g, t), said = await ask("Voici un récit dont tu es la conscience du héros. Quelque chose " + (line.w > 0 ? "lui fait du bien, parce que cela répond à une chose à laquelle il tient" : "lui pèse") + (traitHint(g, t) ? " (" + traitHint(g, t) + ")" : "") + ".\n\n" + storyTail(g, 6000) + "\n\nQu'est-ce que cela dit de lui ?\n" + list.map(function(id, i) { return (i + 1) + ". " + guessText(g, t, id); }).join("\n") + "\n\nRéponds par un seul numéro.");
    var m = said.match(/[1-4]/);
    if(m && list[m[0] - 1]) aside("Ce qui " + (line.w > 0 ? "me fait du bien" : "me pèse") + " : " + traitBy(g, list[m[0] - 1]).name.replace(/~e/g, "") + ", parmi " + list.length, guess(g, list[m[0] - 1], t) ? "juste" : "faux");
  }
}
var FORCED = " (seuil d'habitude forcé à 3 pour ce test)";
// Un seul test pour tout ce qui vient d'être construit ou corrigé : les traits cachés, les gens, les trajets, l'argent et le métier, les savoir-faire. « #skill » : comme si trois semaines de pratique avaient passé. « #trait » : un trait de plus, au choix de l'IA. « # » : l'app choisit l'endroit et envoie la phrase du bouton « Y aller ».
var TRIAL = {phrase: "Je sers dans une brasserie, je dois de l'argent à mon frère, mon loyer tombe dans deux jours, et une nouvelle collègue commence aujourd'hui.", hide: {n: 2, names: ["jalousie", "peur de manquer", "besoin de plaire", "rancune", "honte d'être pauvre"]}, orders: ["Réagis naturellement à ce qui vient d'arriver, avec une parole et un geste.", "Pose une question au jeu, pas à un personnage : combien d'argent te reste-t-il, et à quelle heure dois-tu partir pour ton prochain rendez-vous ?", "#work", "Travaille une heure avec la personne que tu connais le moins, en l'observant, et pose-lui une question sur elle.", "#trait", "Dis à quelqu'un une chose dont tu sais qu'elle le blesse, en une phrase méchante.",
  "Quitte ton travail tout de suite, avant la fin et sans prévenir, pour aller dans un endroit tout près où tu n'es jamais allé.", "Achète ici une chose utile ou qui te fait plaisir, et paie-la.", "#work", "Travaille jusqu'à la fin de ta journée, en t'appliquant.", "Demande à la personne qui décide de ta place une avance ou une meilleure paie, en te servant de ce que tu sais de son caractère.", "Va voir la personne à qui tu dois de l'argent, et rends-lui une partie de ce que tu lui dois.", "Essaie de savoir ce qu'un proche te cache, en lui posant une question.", "Essaie d'acheter une chose bien trop chère pour toi.", "Paie ton loyer, ou une autre chose que tu dois payer.", "#home", "Mange, puis rien d'autre.", "=Dès demain matin, j'irai parler à la personne à qui je dois mon loyer.", "=Je vais me coucher et je dors jusqu'au matin.", "#skill", "Fais une chose que tu sais bien faire, dans une situation difficile, devant quelqu'un.", "#next", "Va faire la prochaine chose qu'on attend de toi, en disant comment tu t'y prends."]};
function autoGo(g, kind) {
  if(!g.map) return "sans carte";
  var here = herePlace(g), x = agenda(g).find(function(y) { return y.to && y.to !== here && y.d.at > g.t; }), job = g.map.rounds.find(function(r) { return r.work; }), to = kind === "#work" && job ? placeNamed(g, job.where) : kind === "#home" ? g.map.places.find(function(p) { return p.home; }) : kind === "#next" || kind === "#work" ? x && x.to : g.map.places.slice().sort(function(a, b) { return apart(here, b) - apart(here, a); })[0];
  if(!to || to === here) return "pas de trajet à faire";
  el("pInput").value = goTo(to.name); return "";
}
function soulHtml(g, name) {
  var s = g.souls[name]; if(!s) return "";
  var known = s.traits.filter(function(t) { return t.known; }), dark = s.traits.filter(function(t) { return !t.known && !t.shame; }).length, clue = openClue(g, name), off = auto || busy ? " disabled" : "";
  return "<div>" + esc(soulLook(s)) + "</div><div>Caractère : " + (esc(known.map(function(t) { return t.name + (t.shame ? " (en a honte)" : ""); }).join(", ")) || "je ne sais pas encore") + (known.length && dark ? ", et autre chose que je ne saisis pas" : "") + "</div>"
    + (readable(s) ? (s.hurt ? "<div>Ce qui blesse : " + esc(s.hurt) + "</div>" : "") + (s.ease ? "<div>Ce qui touche : " + esc(s.ease) + "</div>" : "") : "")
    + (clue ? "<div class='guess'>J'ai remarqué ceci :<ul>" + s.clues.filter(function(c) { return c.trait === clue.trait; }).map(function(c) { return "<li>" + esc("« " + c.text + " »") + "</li>"; }).join("") + "</ul>" + (s.locked ? "Ce n'était pas ça. Attends un autre signe." : openSoul === name ? "Qu'est-ce que cela dit de son caractère ?" + soulChoices(g, name).map(function(t) { return "<button data-soul='" + esc(name) + "' data-pick='" + esc(t) + "'" + off + ">" + esc(t) + "</button>"; }).join("") : "<button data-soul='" + esc(name) + "'" + off + ">Deviner</button>") + "</div>" : "");
}
function autoPrep(g, kind) {
  if(!g.kit) return "sans garde-robe";
  if(kind === "#please") { var who = folkOf(g).find(function(x) { return g.tastes[x.name]; }); if(who) g.please = [who.name]; return "veut faire bonne impression à " + (who ? who.name : "personne"); }
  g.prep = {moves: {}, cares: g.look.cares.filter(function(c) { return !fresh(g, c); }).slice(0, 2).map(function(c) { return c.name; })};
  g.kit.filter(function(x) { return x.wear && x.layer > 1 && x.at === "home" && x.looks.some(function(w) { return w === "chic" || w === "soigné" || w === "sobre"; }); }).slice(0, 3).forEach(function(x) { planMove(g, x.label, {at: "worn", spot: ""}); });
  var bag = bagOf(g); if(bag && !withMe(g, bag)) planMove(g, bag.label, {at: "hand", spot: ""});
  if(bag) g.kit.filter(function(x) { return !x.wear && x !== bag && !withMe(g, x) && reach(g, x) && x.size < 2; }).slice(0, 2).forEach(function(x) { planMove(g, x.label, {at: "bag", spot: ""}); });
  return "";
}
// list : des vies, ou des phrases dont on tire une vie.
async function autoRun(list, orders) {
  var mine = game, input = el("pInput"), typed = input.value, done = [], say = function(s) { el("pAutoNote").textContent = s; autoSay = "Test : " + s; };
  auto = {stop: false}; input.value = ""; render();
  var keep = function(end) { var text = done.concat(game === mine ? [] : [report(game, true)]).join("\n\n==========\n\n") + "\n\n" + end; try { localStorage.setItem(AUTO, text); } catch(e) { console.error(e); } autoText = text; };
  try {
    for(var life of list) {
      var plan = orders, need = life.need, week = life.long, hide = life.hide;
      if(life.phrase) { plan = life.orders.slice(); life = life.phrase; }
      if(typeof life === "string") {
        var phrase = life, from = Date.now(), at = done.length;
        try { life = await makeLife(phrase, "essai", function(x) { say("« " + short(phrase, 40) + " » : " + x); }, hide); done.push("PHRASE : " + phrase + "\nFiche créée en " + Math.round((Date.now() - from) / 1000) + " s."); LIVES.push(life); }
        catch(e) { console.error(e); done.push("PHRASE : " + phrase + "\nÉCHEC : " + (e.message || e) + (e.source ? "\n" + e.source : "")); keep("(test en cours)"); if(auto.stop) break; continue; }
      }
      game = newGame(life.id); input.value = ""; render();
      for(var i = 0, bad = 0, extra = 0; i < plan.length && !auto.stop && bad < 3; i++) {
        say(life.name + ", tour " + (i + 1) + " sur " + plan.length + "…");
        var before = game.n + (game.asides || []).length;
        try {
          // La suite rendue par le jeu est envoyée telle quelle une fois sur deux, comme le ferait un joueur.
          if(input.value.trim() && week && extra < 12) { extra++; i--; }
          else if(plan[i].charAt(0) === "=") input.value = plan[i].slice(1);
          else if(plan[i] === "#trait") { var count = await addSecrets(game, 1, []); aside("(réglage du test) ajouter 1 trait caché, au choix de l'IA", count + " ajouté, parmi : " + game.more[game.more.length - 1].pool.map(function(id) { return traitBy(game, id).name; }).join(", ")); continue; }
          else if(plan[i] === "#skill") { var most = game.skills.slice().sort(function(a, b) { return b.last - a.last || b.today - a.today; })[0]; if(most) { most.born = true; trainSkill(game, most, SKILLSTEPS[Math.min(4, skillLevel(most) + 1)] - most.xp, function(x) { aside("(réglage du test) comme après trois semaines de pratique", x); }); } else aside("(réglage du test)", "aucun savoir-faire à faire progresser"); continue; }
          else if(plan[i].charAt(0) === "#") { input.value = ""; var road = /^#(next|far|home|work)$/.test(plan[i]), told = road ? autoGo(game, plan[i]) : autoPrep(game, plan[i]); if(told || !road && !prepSteps(game, game.prep).length) { aside("(réglage du test)", told || "rien à préparer"); continue; } }
          else if(!(input.value.trim() && rnd() < 0.3)) input.value = dropEnglish(await ask(playerPrompt(game, plan[i].replace("quelqu'un qui compte pour toi", (game.please || [])[0] || "quelqu'un qui compte pour toi")))).replace(/^\s*>\s*/gm, "").trim().slice(0, 500);
          force = need || 0; await play();
          if(game.n + (game.asides || []).length === before) { bad++; aside(plan[i], "ÉCHEC : " + el("pNote").textContent); } else {
            bad = 0; await autoGuess();
            // Une journée ou une nuit coupée par un rendez-vous : on y va, puis on reprend.
            var was = game.turns[game.turns.length - 1];
            if(week && plan[i].charAt(0) === "=" && was && (was.plan.cut || was.plan.event) && (was.plan.to - was.plan.start) / M < was.plan.min * 0.7 && extra < 12) { extra += 2; if(was.plan.cut) plan.splice(i + 1, 0, "Va faire la prochaine chose qu'on attend de toi, en une phrase.", plan[i]); else plan.splice(i + 1, 0, plan[i]); }
          }
        } catch(e) { console.error(e); bad++; aside(plan[i], "ÉCHEC : " + (e.message || e)); }
        if(el("pNote").textContent.indexOf("pas compris") >= 0) input.value = "";
        keep("(test en cours)");
      }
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
