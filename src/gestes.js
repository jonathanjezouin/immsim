"use strict";
FILES.gestes = "4.0.0";
// ───── Les gestes du joueur : chaque bouton, et le démarrage ─────
(function() {
if(!document.getElementById("pGo")) return; // tests sans page

el("pVersion").textContent = "Version " + VERSION;
el("pGo").addEventListener("click", play);
el("pAutoStop").addEventListener("click", function() { if(auto) { auto.stop = true; el("pAutoNote").textContent = "Arrêt après ce tour…"; } });
el("pAutoSelf").addEventListener("click", function() { if(!auto && !busy) autoRun(FILTERS); });
el("pAutoKin").addEventListener("click", function() { if(!auto && !busy) autoRun(KINSHIP); });
el("pAutoWeek").addEventListener("click", function() { if(!auto && !busy) autoRun(WEEKS); });
el("pAutoNew").addEventListener("click", function() { if(!auto && !busy) autoRun([LATEST]); });
el("pAutoRun").addEventListener("click", function() { if(!auto && !busy) autoRun([TRIAL]); });
el("pInput").addEventListener("keydown", function(e) { if(e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if(!auto) play(); } });
el("pRedo").addEventListener("click", redo);
el("pDebug").addEventListener("change", render);
el("pNew").addEventListener("click", function() { if(!confirm("Recommencer ? La partie en cours sera perdue.")) return; game = newGame(game.life); save(); note(""); render(); });
function choose(id) {
  game = load(id) || newGame(id); save(); openGuess = false; shownTurns = PAGE; followBox(false); el("pMoreBox").hidden = true; el("pInput").value = ""; note("");
  el("pSource").value = L(game).source || ""; el("pOpening").value = L(game).source ? L(game).opening : ""; el("pSheetNote").textContent = "";
  showHome(false); showTab("pTale"); render(); toLast();
}
document.querySelector(".jeu").addEventListener("click", function(e) {
  var x = e.target.closest ? e.target.closest("button") : null, d = x && x.dataset; if(!d) return;
  if(d.tab) { showTab(d.tab); if(small()) d.tab === "pTale" ? toLast() : window.scrollTo(0, 0); }
  else if(d.life && !busy && !auto) { save(); choose(d.life); }
  else if(d.kill && !busy && !auto) dropGame(d.kill);
  else if("openfile" in d && !busy && !auto) el("pPick").click();
  else if("older" in d) { var end = document.documentElement.scrollHeight - window.pageYOffset; shownTurns += PAGE; renderStory(); window.scrollTo(0, document.documentElement.scrollHeight - end); }
});
// Supprimer une partie, et la vie créée avec elle. Les autres ne bougent pas.
function dropGame(id) {
  var x = LIVES.find(function(y) { return y.id === id; }); if(!x || !confirm("Supprimer définitivement " + x.full + " et sa partie ?")) return;
  if(x.source) { LIVES = LIVES.filter(function(y) { return y.id !== id; }); saveLives(); } forget(id);
  if(game.life === id) { game = blankGame(); try { localStorage.removeItem(SAVE); } catch(e) { console.error(e); } }
  showHome(true); render();
}
el("pLives").addEventListener("click", function() { if(busy || auto) return; save(); showHome(true); });
el("pCancel").addEventListener("click", function() { if(!busy && !auto) choose(game.life); });
["pHidePick", "pMorePick"].forEach(function(id) {
  el(id).addEventListener("change", function() { el(id).querySelector(".from").hidden = el(id).querySelector("select").value === "0"; });
  el(id).addEventListener("click", function(e) {
    var d = e.target.dataset || {}, w = d.chip, box = el(id).querySelector("textarea"); if(d.last) box.value = d.last; if(d.list) addNames(box, namesFrom(d.list)); if(!w) return;
    addNames(box, [w]);
  });
});
el("pMoreNew").addEventListener("click", function() { if(busy || auto) return; drawPick("pMorePick", 1); el("pMoreNote").textContent = ""; el("pMoreBox").hidden = false; });
el("pMoreNo").addEventListener("click", function() { el("pMoreBox").hidden = true; });
el("pMoreOk").addEventListener("click", async function() {
  if(busy || auto) return;
  var want = picked("pMorePick"), say = function(x) { el("pMoreNote").textContent = x; };
  busy = true; render(); say("Quelque chose change en toi…");
  try { var n = await addSecrets(game, want.n, want.names); save(); say(n > 1 ? "C'est fait : " + n + " traits de plus. À toi de les découvrir en jouant." : "C'est fait. À toi de le découvrir en jouant."); }
  catch(e) { console.error(e); say("Rien n'a été ajouté : " + (e.message || e) + "."); }
  busy = false; render();
});
el("pLifeIn").addEventListener("click", function(e) { var k = (e.target.dataset || {}).unskill; if(!k || busy || auto || !confirm("Retirer ce savoir-faire ?")) return; game.skills = game.skills.filter(function(x) { return x.id !== k; }); dropLine(game, "skill:" + k); touched(); });
el("pSkillOk").addEventListener("click", function() {
  var name = el("pSkill").value.replace(/[|*#@~{}[\]<>\n]/g, " ").trim().toLowerCase(); if(!name || busy || auto) return;
  var x = (game.skills || []).find(function(y) { return norm(y.name) === norm(name); }), xp = Number(el("pSkillAt").value);
  if(x) { x.xp = xp; x.born = true; x.last = game.t; delete x.rust; } else if(game.skills.length >= MAXS) { note("Dix savoir-faire au plus. Retire-en un d'abord."); return; } else game.skills.push(newSkill(game, name, xp));
  el("pSkill").value = ""; touched();
});
el("pLifeIn").addEventListener("click", function(e) { var k = (e.target.dataset || {}).unsecret; if(!k || busy || auto || !confirm("Retirer ce trait caché ?")) return; dropSecret(game, k); touched(); });
el("pCreate").addEventListener("click", async function() {
  var phrase = el("pSeed").value.trim(), say = function(x, bad) { var k = (x.match(/\((\d) sur 5\)/) || [])[1]; el("pMakeNote").textContent = x; el("pMakeNote").className = "note" + (bad ? " bad" : ""); if(k) el("pMakeBar").style.width = (k - 0.5) * 20 + "%"; };
  if(busy || auto) return;
  if(!phrase) { say("Écris d'abord une phrase : qui tu es, où, et ce que tu veux.", true); el("pSeed").focus(); return; }
  var want = picked("pHidePick"), made = null; busy = true; el("pMakeBar").style.width = "4%"; el("pMaking").hidden = false; render();
  try { made = await makeLife(phrase, "v" + Date.now(), say, want); say(""); }
  catch(e) { console.error(e); say("La vie n'a pas pu être créée : " + (e.message || e) + ". Ta phrase est gardée, réessaie.", true); }
  busy = false; el("pMaking").hidden = true;
  if(!made) { render(); return; }
  save(); LIVES.push(made); saveLives(); el("pSeed").value = ""; choose(made.id);
});
el("pApply").addEventListener("click", function() {
  if(busy || auto || !L(game).source) return;
  var id = game.life, made = readLife(id, el("pSource").value, el("pOpening").value.trim());
  if(made.missing.length) { el("pSheetNote").textContent = "Il manque : " + made.missing.join(", ") + "."; return; }
  if(game.n && !confirm("Appliquer la fiche recommence cette partie. Continuer ?")) return;
  LIVES = LIVES.map(function(x) { return x.id === id ? made.life : x; }); saveLives(); forget(id); choose(id);
});
el("pDelete").addEventListener("click", function() { if(!busy && !auto && L(game).source) dropGame(game.life); });
function forget(id) { try { localStorage.removeItem(SAVE + id); } catch(e) { console.error(e); } }
el("pLines").addEventListener("click", function(e) {
  var d = e.target.dataset || {};
  if(busy || auto) return;
  if(d.topic) openTopic = openTopic === d.topic ? "" : d.topic;
  else if(d.guess) openGuess = openGuess === d.guess ? false : d.guess;
  else if(d.crave) {
    if(!guessCrave(game, d.crave)) { openGuess = false; save(); note("Non. Ce n'est pas ça qui te manque."); render(); return; }
    return run(async function() { note("Tu commences à comprendre…"); var f = await nameCrave(game, d.crave); game.last = null; save(); note("Oui. C'est devenu un besoin : " + f.name + ". À toi de choisir ta position."); }, function() {});
  }
  else if(d.cause) { var ok = guess(game, d.cause, traitAt(game, openGuess)); note(ok ? "Oui. C'est ça. Tu te connais un peu mieux." : "Non. Ce n'est pas ça : le poids reste."); openGuess = false; save(); }
  else if(d.flag) { var l = getLine(game, d.flag); game.flags = (game.flags || []).concat(l.what); dropSelf(d.flag); save(); note("Ligne retirée : « " + l.what + " »."); }
  else return;
  render();
});
// Ce que le joueur change ici ne doit pas être défait par « Refaire le texte ».
function touched() { game.last = null; save(); render(); }
var editing = "";
function followBox(on, f) {
  el("pFollowBox").hidden = !on; el("pFollowNote").textContent = ""; editing = f ? f.id : "";
  el("pWant").hidden = el("pPropose").hidden = !!f; el("pFollowLine").hidden = el("pFollowOk").hidden = !f; el("pFollowOk").textContent = f ? "Changer" : "Suivre";
  el("pWant").value = ""; el("pFollowLine").value = f ? onLines(followText(f)) : "";
  if(on) el(f ? "pFollowLine" : "pWant").focus();
}
function onLines(s) { return s.split(" | ").join("\n"); }
function followOf(id) { return game.follows.find(function(f) { return f.id === id; }); }
el("pFollows").addEventListener("toggle", function(e) { var id = (e.target.dataset || {}).fx; if(!id) return; if(e.target.open) openFx = id; else if(openFx === id) openFx = ""; }, true);
el("pFollows").addEventListener("change", function(e) {
  var d = e.target.dataset || {}, f = followOf(d.stance || d.hide);
  if(busy || auto || !f) return;
  setStance(game, f, d.stance ? e.target.value : f.stance, d.hide ? e.target.checked : f.hidden); touched();
});
el("pFollows").addEventListener("click", function(e) {
  var d = e.target.dataset || {}, f = followOf(d.edit || d.stop);
  if(busy || auto || !f) return;
  if(d.edit) return followBox(true, f);
  if(!confirm("Ne plus suivre « " + f.name + " » ?")) return;
  stopFollow(game, f); followBox(false); touched();
});
el("pLifeIn").addEventListener("toggle", function(e) { var k = (e.target.dataset || {}).mindfx; if(!k) return; if(e.target.open) openMind = k; else if(openMind === k) openMind = ""; }, true);
el("pLifeIn").addEventListener("change", function(e) { var k = (e.target.dataset || {}).mind, x = k && selfAt(game, k); if(!x || busy || auto) return; setMind(game, x, e.target.value); touched(); });
el("pFollowNew").addEventListener("click", function() { if(busy || auto) return; if(game.follows.length >= MAXF) { note("Cinq choses au plus à la fois. Retires-en une d'abord."); return; } followBox(true); });
el("pFollowNo").addEventListener("click", function() { followBox(false); });
el("pPropose").addEventListener("click", async function() {
  var want = el("pWant").value.trim(), say = function(x) { el("pFollowNote").textContent = x; };
  if(!want || busy || auto) return;
  busy = true; render(); say("Je cherche comment le suivre…");
  try {
    var x = await proposeFollow(game, want);
    if(x.follow && game.sites && houseFollow(x.follow)) say("C'est déjà compté : l'état de tes lieux se trouve dans Temps, avec qui s'en occupe.");
    else if(x.follow) { el("pFollowLine").value = onLines(followText(x.follow) + " | départ : " + x.follow.level); el("pFollowLine").hidden = el("pFollowOk").hidden = false; say("Corrige ce que tu veux, puis « Suivre »."); }
    else if(x.trait) { if(game.traits.indexOf(x.trait) < 0) game.traits = game.traits.concat(x.trait).slice(-4); game.last = null; save(); say("Trait ajouté : " + x.trait + ". Il règle maintenant ce que tu ressens : voir « Qui je suis »."); }
    else say(x.question);
  } catch(e) { console.error(e); say("Rien n'a été ajouté : " + (e.message || e) + "."); }
  busy = false; render();
});
el("pFollowOk").addEventListener("click", function() {
  var f = readFollow(el("pFollowLine").value), old = followOf(editing);
  if(busy || auto) return;
  if(!f) { el("pFollowNote").textContent = "Il manque le nom, au début de la ligne."; return; }
  if(old) changeFollow(game, old, f); else startFollow(game, f);
  followBox(false); touched();
});
el("pAimOk").addEventListener("click", function() {
  var aim = el("pAim").value.trim().replace(/\.$/, "");
  if(!aim || busy || auto) return;
  Object.assign(game, {aim: aim, goal: 0, steps: [], won: false, need: 5 + die(4), renewed: game.t - DAY, late: true}); // la suite s'écrit au prochain tour
  game.duties = game.duties.filter(function(d) { return !d.goal; }); el("pAim").value = ""; note("Ton but a changé. Le premier pas viendra bientôt."); touched();
});
el("pWear").addEventListener("change", function(e) {
  var d = e.target.dataset || {}, v = (e.target.value || "").split("|");
  if(busy || auto || !game.kit) return;
  if(d.kind) { game.look.kinds = game.look.kinds || {}; if(e.target.value) game.look.kinds[d.kind] = e.target.value; else delete game.look.kinds[d.kind]; game.last = null; }
  else if(d.move) planMove(game, d.move, {at: v[0], spot: v.slice(1).join("|")});
  else if(d.care) { var q = game.prep = game.prep || {moves: {}, cares: []}; q.cares = q.cares.filter(function(n) { return n !== d.care; }).concat(e.target.checked ? d.care : []); }
  else return;
  save(); render();
});
el("pWearIn").addEventListener("click", function(e) {
  var d = e.target.dataset || {}, g = game;
  if(busy || auto) return;
  if(e.target.id === "pKitMake") return addKit();
  if(!g.kit) return;
  if(d.deed === "open") { openPiece = openPiece === d.piece ? "" : d.piece; return render(); }
  if(d.deed) return doDeed(d);
  if(d.say) { el("pInput").value = (el("pInput").value.trim() + " " + d.say).trim(); showTab(small() ? "pTale" : "pWear"); el("pInput").focus(); return note("Ajoute ce que tu veux, ou envoie tel quel."); }
  if(d.prep === "go") return play();
  if(d.prep === "no") g.prep = null;
  else if(d.prep === "keep") { var name = (prompt("Un nom pour cette tenue :") || "").trim(); if(!name) return; g.outfits = g.outfits.filter(function(o) { return o.name !== name; }).concat({name: short(name, 30), labels: wornNow(g).map(function(x) { return x.label; })}).slice(-8); g.last = null; }
  else if(d.by) g.wornBy = d.by;
  else if(d.spot) { spotDeed(g, d); g.last = null; }
  else if(d.fit) planOutfit(g, g.outfits[d.fit].labels);
  else if(d.unfit) { g.outfits.splice(Number(d.unfit), 1); g.last = null; }
  else return;
  save(); render();
});
el("pTimeIn").addEventListener("click", function(e) {
  var id = (e.target.dataset || {}).strict, d = id && game.duties.find(function(x) { return x.id === id; }); if(!d || busy || auto) return;
  d.soft = d.soft ? undefined : true; d.due = d.at + slack(d) * M; var r = d.round && game.map && game.map.rounds.find(function(x) { return x.what === (d.base || d.what); }); if(r) r.soft = !!d.soft; touched();
});
// Une phrase toute prête : le joueur la relit, la change ou l'envoie.
function offerSay(text, tab) { el("pInput").value = (el("pInput").value.trim() + " " + text).trim(); showTab(small() ? "pTale" : tab); el("pInput").focus(); note("Change ce que tu veux, ou envoie tel quel."); }
el("pTimeIn").addEventListener("click", function(e) {
  var x = e.target.dataset || {}; if(!x.week || busy || auto) return;
  var out = weekDeed(game, x.week, x.id); if(out.say) return offerSay(out.say, "pTime"); if(out.done) touched();
});
el("pPlanOk").addEventListener("click", function() {
  if(busy || auto) return; var v = function(k) { return el("pPlan" + k).value; }, out = addPlan(game, {what: v("What"), who: v("Who"), day: v("Day"), hour: v("Hour"), where: v("Where")}), say = el("pTimeNote");
  say.className = "note" + (out.bad ? " bad" : ""); say.textContent = out.bad || (out.done ? "C'est noté." : ""); if(out.bad) return; el("pPlan").open = false; el("pPlanWhat").value = ""; if(out.say) return offerSay(out.say, "pTime"); touched();
});
el("pMoneyIn").addEventListener("click", function(e) {
  var x = e.target.dataset || {}; if(busy || auto) return; var o = x.offer && (game.offers || []).find(function(y) { return y.id === x.offer; });
  if(o) offerSay("Je postule à cette place : " + o.what + ", " + o.where + ".", "pMoney"); else if(x.hunt) offerSay("Je cherche un autre travail : je regarde les annonces pendant une heure.", "pMoney");
});
el("pTimeIn").addEventListener("change", function(e) { var id = (e.target.dataset || {}).where, d = game.duties.find(function(x) { return x.id === id; }); if(!d || busy || auto) return; if(e.target.value) d.where = e.target.value; else delete d.where; touched(); });
el("pTimeIn").addEventListener("click", async function(e) {
  if(busy || auto) return;
  var to = (e.target.dataset || {}).go;
  if(to) { el("pInput").value = (goTo(to) + " " + el("pInput").value.replace(/Je me rends ici : [^.\n]+\.\s*/g, "")).trim(); showTab(small() ? "pTale" : "pTime"); el("pInput").focus(); note("Ajoute ce que tu veux y faire, ou envoie tel quel."); return; }
  var chore = (e.target.dataset || {}).chore;
  if(chore) { el("pInput").value = (el("pInput").value.trim() + " " + chore).trim(); showTab(small() ? "pTale" : "pTime"); el("pInput").focus(); return note("Ajoute ce que tu veux, ou envoie tel quel."); }
  if(e.target.id === "pSiteMake") return addSites();
  if(e.target.id !== "pMapMake") return;
  var g = game, say = function(x, bad) { el("pTimeNote").textContent = x; el("pTimeNote").className = "note" + (bad ? " bad" : ""); };
  busy = true; render(); say("Je dessine ta carte…");
  try { await mapNow(g, true); g.last = null; save(); say("Ta carte est prête. Corrige ce que tu veux."); }
  catch(err) { console.error(err); say("La carte n'a pas pu être écrite : " + (err.message || err) + ". Tu peux réessayer.", true); }
  busy = false; render();
});
el("pMoneyIn").addEventListener("click", async function(e) {
  if(busy || auto || e.target.id !== "pMoneyMake") return;
  var g = game, say = function(x, bad) { el("pMoneyNote").textContent = x; el("pMoneyNote").className = "note" + (bad ? " bad" : ""); };
  busy = true; render(); say("Je fais tes comptes…");
  try { if(!setPurse(g, readPurse(await makePurse(L(g), sheet(g, true) + "\nATTENTES : " + g.duties.filter(function(d) { return !d.body; }).map(dutyText).join(" ; "))))) throw new Error("aucune ligne lisible"); g.last = null; save(); say("Tes comptes sont prêts. Corrige ce que tu veux."); }
  catch(err) { console.error(err); say("Tes comptes n'ont pas pu être écrits : " + (err.message || err) + ". Tu peux réessayer.", true); }
  busy = false; render();
});
el("pMoneyOk").addEventListener("click", function() {
  if(busy || auto) return;
  if(!setPurse(game, readPurse(el("pMoneyText").value))) { el("pMoneyNote").textContent = "Aucune ligne lisible : rien n'a changé."; return; }
  el("pMoneyEdit").open = false; el("pMoneyNote").textContent = "C'est à jour."; touched();
});
el("pMapOk").addEventListener("click", function() {
  if(busy || auto || !game.map) return;
  if(!setMap(game, readMap(el("pMapText").value))) { el("pTimeNote").textContent = "Aucune ligne lisible : rien n'a changé."; return; }
  el("pMapEdit").open = false; el("pTimeNote").textContent = "C'est à jour."; touched();
});
async function addSites() {
  var g = game, life = L(g), say = function(x, bad) { el("pTimeNote").textContent = x; el("pTimeNote").className = "note" + (bad ? " bad" : ""); };
  busy = true; render(); say("Je fais le tour de tes lieux…");
  try { var raw = await makeSites(life.source ? life : {source: "HÉROS : " + sheet(g)}, g.map.places); if(!setSites(g, readSites(raw))) throw new Error("aucune ligne lisible"); g.last = null; save(); say("C'est fait. Corrige ce que tu veux."); }
  catch(err) { console.error(err); say("L'état des lieux n'a pas pu être écrit : " + (err.message || err) + ". Tu peux réessayer.", true); }
  busy = false; render();
}
el("pSiteOk").addEventListener("click", function() {
  if(busy || auto || !game.map) return;
  if(!setSites(game, readSites(el("pSiteText").value))) { el("pTimeNote").textContent = "Aucune ligne lisible : rien n'a changé."; return; }
  el("pSiteEdit").open = false; el("pTimeNote").textContent = "C'est à jour."; touched();
});
async function addKit() {
  var g = game, life = L(g), say = function(x, bad) { el("pWearNote").textContent = x; el("pWearNote").className = "note" + (bad ? " bad" : ""); };
  busy = true; render(); say("J'ouvre ton armoire…");
  try { var raw = await makeKit(life, g.things, sheet(g)); setKit(g, readKit(raw)); if(life.source) { life.source += "\n" + raw; life.kit = raw; saveLives(); } g.last = null; save(); say("Ta garde-robe est prête. Corrige ce que tu veux dans la fiche."); }
  catch(e) { console.error(e); say("La garde-robe n'a pas pu être écrite : " + (e.message || e) + ". Tu peux réessayer.", true); }
  busy = false; render();
}
el("pKitOk").addEventListener("click", function() {
  if(busy || auto || !game.kit) return;
  var made = readKit(el("pKitText").value);
  if(!made.items.length) { el("pWearNote").textContent = "Aucune ligne lisible : rien n'a changé."; return; }
  game.prep = null; setKit(game, made); el("pWearEdit").open = false; el("pWearNote").textContent = "C'est à jour."; touched();
});
el("pFolkIn").addEventListener("change", function(e) { var n = (e.target.dataset || {}).please; if(!n || busy || auto) return; game.please = game.please.filter(function(x) { return x !== n; }).concat(e.target.checked ? n : []); touched(); });
el("pFolkIn").addEventListener("click", function(e) {
  var d = e.target.dataset || {}; if(!d.soul || busy || auto) return;
  if(!d.pick) { openSoul = d.soul; render(); return; }
  note(soulGuess(game, d.soul, d.pick) ? "Oui. Tu comprends mieux " + d.soul + "." : "Non. Ce n'est pas ça : attends un autre signe."); openSoul = ""; touched();
});
el("pSoulMake").addEventListener("click", async function() {
  if(busy || auto) return;
  var g = game, say = function(x, bad) { el("pSoulNote").textContent = x; el("pSoulNote").className = "note" + (bad ? " bad" : ""); };
  busy = true; render(); say("J'imagine chacun…");
  try { var left = folkOf(g).filter(function(x) { return !g.souls[x.name]; }), made = readSouls(await makeSouls(L(g), left, sheet(g, true))); if(!setSouls(g, made)) throw new Error("aucun nom reconnu"); g.last = null; save(); say("C'est prêt. Les proches sont connus, les autres se devinent."); }
  catch(err) { console.error(err); say("Les gens n'ont pas pu être décrits : " + (err.message || err) + ". Tu peux réessayer.", true); }
  busy = false; render();
});
el("pSoulOk").addEventListener("click", function() {
  if(busy || auto) return;
  var told = setPasts(game, readPasts(el("pSoulText").value)); if(!setSouls(game, readSouls(el("pSoulText").value), true) && !told) { el("pSoulNote").textContent = "Aucune ligne lisible : rien n'a changé."; return; }
  el("pSoulEdit").open = false; el("pSoulNote").textContent = "C'est à jour."; touched();
});
el("pFolkIn").addEventListener("click", function(e) {
  var b = e.target.closest("[data-who], [data-rename]"), d = b ? b.dataset : {}; if(d.who) { openWho = openWho === d.who ? "" : d.who; return render(); }
  if(!d.rename || busy || auto) return;
  var to = b.parentElement.querySelector("[data-name]").value, bad = renameFolk(game, d.rename, to); if(bad) return note(bad, true);
  openWho = ""; saveLives(); touched(); note("C'est fait : le nom a changé partout.");
});
el("pFolkIn").addEventListener("click", function(e) { var n = (e.target.dataset || {}).forget; if(!n || busy || auto || !confirm("Retirer " + n + " de ta vie ?")) return; dropFolk(game, n); touched(); });
el("pWhoOk").addEventListener("click", function() {
  var m = el("pWho").value.replace(/[@~{}[\]]/g, "").trim().match(/^([^,:]{2,30})\s*[,:]\s*(.{3,})$/);
  if(busy || auto) return;
  if(!m) { note("Écris un prénom, une virgule, puis qui c'est : « Marek, 40 ans, forgeron, mon voisin »."); return; }
  if(!meet(game, m[1].trim(), short(m[2].replace(/\.$/, ""), 220))) { note(m[1].trim() + " est déjà parmi les gens que tu connais."); return; } game.folk[game.folk.length - 1].mine = true;
  el("pWho").value = ""; note(m[1].trim() + " fait maintenant partie de ta vie."); touched();
});
el("pLifeIn").addEventListener("click", function(e) { var i = (e.target.dataset || {}).untrait; if(i === undefined || busy || auto) return; game.traits.splice(Number(i), 1); touched(); });
function dropSelf(key) { game.lines = game.lines.filter(function(l) { return l.key !== key; }); }
async function copy(b, text) {
  var done = false, label = b.textContent;
  try { await navigator.clipboard.writeText(text); done = true; }
  catch(e) { var a = document.createElement("textarea"); a.value = text; document.body.append(a); a.select(); done = document.execCommand("copy"); a.remove(); }
  b.textContent = done ? "Copié" : "Copie impossible";
  setTimeout(function() { b.textContent = label; }, 2500);
}
var keepNote = function(x, bad) { ["pKeepNote", "pHomeNote"].forEach(function(id) { el(id).textContent = x; el(id).className = "note" + (bad ? " bad" : ""); }); if(!bad) note(x); };
function giveFile(name, text) {
  var a = document.createElement("a"), d = new Date(), url = URL.createObjectURL(new Blob([text], {type: "application/json"}));
  a.href = url; a.download = norm(name).replace(/[^a-z0-9]+/g, "-") + "-" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + ".json";
  document.body.append(a); a.click(); a.remove(); setTimeout(function() { URL.revokeObjectURL(url); }, 10000);
  keepNote("Le fichier " + a.download + " devrait être dans tes téléchargements.");
}
el("pFile").addEventListener("click", function() { giveFile(L(game).name, toFile(game)); });
document.querySelectorAll("[data-saveall]").forEach(function(b) { b.addEventListener("click", function() { if(busy || auto) return; save(); giveFile("toutes mes parties", toAll()); }); });
// Le fichier de toutes les parties : rien d'ici n'est remplacé sans l'accord du joueur.
function openAll(text) {
  save(); var all = fromAll(text), hit = clashes(all), what = [hit.games.length ? "ces parties : " + hit.games.map(function(r) { return r.life.full; }).join(", ") : "", hit.lists.length ? "ces listes : " + hit.lists.map(function(l) { return l.name; }).join(", ") : ""].filter(Boolean).join(" ; ");
  var done = restoreAll(all, !!what && confirm("Tu as déjà ici, dans une autre version, " + what + ". OK : prendre celles du fichier. Annuler : garder les tiennes et ajouter seulement le reste."));
  listOpen = null; drawLists(); if(game.blank) render(); else choose(game.life); showHome(true);
  keepNote("Fichier ouvert. Vies reprises : " + done.games + ". Listes reprises : " + done.lists + "." + (all.bad ? " Vies illisibles, laissées de côté : " + all.bad + "." : "") + (done.failed ? " La mémoire du navigateur est pleine : tout n'a pas pu être gardé." : ""), !!done.failed);
}
el("pPick").addEventListener("change", async function() {
  var file = el("pPick").files[0], x;
  if(!file || busy || auto) return;
  try { var text = await file.text(); if(/^\s*\{\s*"jeu"\s*:\s*"parties"/.test(text)) { el("pPick").value = ""; return openAll(text); } x = fromFile(text); } catch(e) { console.error(e); keepNote("Rien n'a changé : " + (e.message || e) + ".", true); el("pPick").value = ""; return; }
  el("pPick").value = "";
  var id = x.life.id, here = LIVES.some(function(y) { return y.id === id; }) && (load(id) || (game.life === id ? game : null));
  if(here && here.n && !confirm("Tu as déjà une partie de " + x.life.full + ", jusqu'au " + when(here.t) + ". La remplacer par celle du fichier ?")) return;
  save(); if(mergeLists(x.lists)) { saveLists(); drawLists(); }
  if(x.life.source) { LIVES = LIVES.filter(function(y) { return y.id !== id; }).concat(x.life); saveLives(); }
  game = x.game; save(); choose(id); keepNote("La partie de " + x.life.full + " est ouverte.");
});
// Mes listes de traits.
el("pLists").addEventListener("click", function(e) {
  var d = e.target.dataset || {}; if(d.listedit) editList(d.listedit); else if(d.chip) addNames(el("pListText"), [d.chip]);
  else if(d.listdrop && confirm("Supprimer la liste « " + d.listdrop + " » ? Les traits déjà donnés restent.")) { LISTS.splice(listAt(d.listdrop), 1); if(listOpen === d.listdrop) listOpen = null; saveLists(); drawLists(); render(); }
});
el("pListNew").addEventListener("click", function() { editList(""); el("pListName").focus(); });
el("pListNo").addEventListener("click", function() { listOpen = null; drawLists(); });
el("pListOk").addEventListener("click", function() {
  var bad = putList(el("pListName").value, el("pListText").value, listOpen); if(bad) { el("pListNote").textContent = bad; return; }
  listOpen = null; el("pListNote").textContent = saveLists() ? "La liste est gardée." : "La mémoire du navigateur est pleine : enregistre tes parties dans un fichier."; drawLists(); render();
});
el("pFolkIn").addEventListener("click", function(e) {
  var who = (e.target.dataset || {}).hide; if(!who || busy || auto) return;
  try { addHidden(game, who, namesFrom(e.target.parentElement.querySelector("[data-from]").value)); } catch(x) { return note("Rien n'a été ajouté : " + x.message + ".", true); }
  touched(); note("C'est fait. À toi de découvrir ce que " + who + " a de plus.");
});
el("pTaleCopy").addEventListener("click", function() { copy(el("pTaleCopy"), taleText(game)); });
el("pAlone").addEventListener("change", function() { el("pStory").classList.toggle("alone", el("pAlone").checked); });
el("pCopy").addEventListener("click", function() { copy(el("pCopy"), report(game, el("pDebug").checked)); });
el("pAutoCopy").addEventListener("click", function() { copy(el("pAutoCopy"), autoText); });
loadLives(); loadLists(); drawLists();
showTab("pMe"); // le panneau ouvert à côté du récit, sur grand écran
var kept = load();
if(kept && (kept.n || L(kept).source)) choose(kept.life); else { game = blankGame(); showHome(true); render(); }
})();
