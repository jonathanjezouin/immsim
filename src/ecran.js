"use strict";
FILES.ecran = "4.0.0";
// ───── L'écran ─────
function el(id) { return document.getElementById(id); }
function note(s, bad) { ["pNote", "pSay"].forEach(function(id) { el(id).textContent = s; el(id).className = "note" + (bad ? " bad" : ""); }); }
// Un seul panneau à la fois à côté du récit ; sur téléphone, le récit est un panneau comme un autre.
function showTab(id) {
  document.querySelectorAll(".jeu .pane, .jeu .tabs button").forEach(function(x) {
    var me = (x.dataset.tab || x.id) === id; x.classList.toggle("on", me); if(id !== "pTale") x.classList.toggle("side", me); if(x.dataset.tab) x.setAttribute("aria-pressed", String(me));
  });
  el("pPlay").classList.toggle("away", id !== "pTale"); el("pSay").textContent = "";
}
function small() { return !!window.matchMedia && matchMedia("(max-width: 860px)").matches; }
// Le même choix à la création et en jeu : combien de traits cachés, tirés parmi quoi. La dernière liste est gardée.
var WISH = SAVE + "traits";
function drawPick(id, n) {
  var list = ""; try { list = localStorage.getItem(WISH) || ""; } catch(e) { console.error(e); }
  el(id).innerHTML = "<label>" + (id === "pHidePick" ? "Traits cachés : " : "En ajouter : ") + "<select>" + (id === "pHidePick" ? [0, 1, 2, 3] : [1, 2, 3]).map(function(x) { return "<option" + (x === n ? " selected" : "") + ">" + x + "</option>"; }).join("") + "</select></label>" + (id === "pHidePick" ? "<small>Un trait caché agit sur toi sans dire son nom : à toi de le découvrir en jouant.</small>" : "")
    + "<div class='from'><div class='mylists'>" + listChips() + "</div><textarea rows='2' aria-label='La liste des traits possibles, facultative' placeholder='Tirés parmi (facultatif) : jalousie, peur du vide, goût du risque… Vide : l&#39;IA décide.'></textarea><details><summary>Des idées de traits</summary><div class='chips'>" + (list ? "<button type='button' data-last='" + esc(list) + "'>Ma dernière liste</button>" : "") + ideaChips() + "</div></details></div>";
}
function picked(id) {
  var text = el(id).querySelector("textarea").value; if(text.trim()) try { localStorage.setItem(WISH, text.slice(0, 1000)); } catch(e) { console.error(e); }
  return {n: Number(el(id).querySelector("select").value), names: few(traitList(text, 999), 12)};
}
// ───── L'accueil : reprendre, créer, ou essayer une vie prête ─────
// Sans partie en cours, l'écran repose sur une partie vide, jamais gardée ni montrée.
function blankGame() { return Object.assign(newGame(), {blank: true}); }
function showHome(on) { el("pHome").hidden = !on; el("pPlay").hidden = on; el(on ? "pHome" : "pGame").append(el("pLists"), el("pTry"), el("pVersion")); if(on) { renderHome(); drawPick("pHidePick", 1); } window.scrollTo(0, 0); }
function renderHome() {
  var off = auto || busy ? " disabled" : "", was = {};
  var all = LIVES.filter(function(x) { return x.id !== "essai"; }); all.forEach(function(x) { var g = !game.blank && x.id === game.life ? game : load(x.id); if(g && g.n) was[x.id] = g; });
  var card = function(x) { var g = was[x.id]; return "<div class='life'><div><strong>" + esc(x.full) + "</strong><small>" + esc(x.about) + "</small>" + (g ? "<small>" + esc(when(g.t) + ", " + g.place + ". Moral " + mood(g) + ", " + g.n + (g.n > 1 ? " tours joués" : " tour joué")) + "</small>" : "") + "</div><div class='row'><button data-life='" + esc(x.id) + "'" + (g ? " class='main'" : "") + off + ">" + (g ? "Reprendre" : "Vivre") + "</button><button data-kill='" + esc(x.id) + "' aria-label='Supprimer " + esc(x.full) + "'" + off + ">Supprimer</button></div></div>"; };
  // Les vies écrites à la main ne sont plus proposées : elles ne se montrent que si une partie y est en cours.
  var on = all.filter(function(x) { return was[x.id]; }).sort(function(a, b) { return (b.id === game.life) - (a.id === game.life); }), rest = all.filter(function(x) { return !was[x.id] && x.source; });
  el("pResume").innerHTML = on.length ? "<h2>Reprendre</h2>" + on.map(card).join("") : ""; el("pReady").innerHTML = rest.length ? "<h2>Créées, pas encore commencées</h2>" + rest.map(card).join("") : "";
  el("pCancel").hidden = el("pMine").hidden = !!game.blank; el("pCancel").disabled = el("pCreate").disabled = !!(auto || busy);
}
function departText(g, d) { var to = g.map && d.at && d.at - g.t < 12 * H && d.where && placeNamed(g, d.where), out = to && to !== herePlace(g) ? leaveAt(g, d) : null; return dutyText(d) + (out ? ", partir à " + hour(out) : ""); }
function dutyText(d) { return d.what + (d.goal ? " (vers mon but)" : "") + (d.at ? ", " + when(d.at) + (d.soft ? " (heure souple)" : "") : d.body ? "" : ", avant " + when(d.due)) + (d.where ? ", à cet endroit : " + d.where : ""); }
// Ce que le tour a changé, dit au joueur. Ce qui trahirait un trait caché, un lien ou un évènement secret reste tu.
var SECRETS = /^(traits? |lien,|à venir|mémoire :|noté :|geste :|glissé :|suite de la vie)/;
var SAYS = [[/^s'use : /, "Cela s'use : ", -1], [/^habits abîmés, vus$/, "On a vu que mes habits sont abîmés", -1], [/^bien habillé$/, "Je me sens bien dans ce que je porte", 1], [/^plus rien de propre$/, "Je n'ai plus rien de propre", -1], [/^linge encore humide$/, "Je porte du linge encore humide", -1], [/^trempé/, "Je suis trempé", -1], [/^sec$/, "Mes vêtements ont séché", 1], [/^a froid$/, "Je prends froid", -1], [/^n'a plus froid$/, "Je n'ai plus froid", 1], [/^a trop chaud$/, "J'ai trop chaud", -1], [/^n'a plus trop chaud$/, "Je respire mieux, je n'ai plus trop chaud", 1], [/^froid en chemin$/, "J'ai eu froid en chemin", -1], [/^rendez-vous : /, "C'est convenu : ", 1], [/^rendez-vous précisé : /, "C'est précisé : "], [/^rendez-vous déplacé : /, "C'est déplacé : "], [/^rendez-vous annulé : /, "C'est annulé : "], [/^a mangé$/, "J'ai mangé"], [/^a dormi$/, "J'ai dormi"], [/^a tenu bon : /, "J'ai tenu bon : ", 1], [/^cédé : /, "J'ai cédé : ", -1], [/^le corps a lâché$/, "Mon corps a lâché", -1], [/^réaction du corps$/, "Mon corps a réagi sans moi"], [/^honte$/, "J'ai honte", -1], [/^promesse$/, "J'ai fait une promesse"],
  [/^manque sans nom$/, "Quelque chose me manque, sans que je sache quoi", -1], [/^pas vers le but.*$/, "Un pas de plus vers mon but", 1], [/^BUT ACCOMPLI$/, "Mon but est atteint", 1], [/^A PERDU SA PLACE$/, "J'ai perdu ma place", -1], [/^A QUITTÉ SA PLACE$/, "J'ai quitté ma place"], [/^NOUVELLE PLACE : /, "Une nouvelle place : ", 1],
  [/^souvenir, (.+?) : \+\d+, /, "$1 m'en sait gré : ", 1], [/^souvenir, (.+?) : -\d+, /, "$1 m'en veut : ", -1], [/^impression sur (.+) : bonne$/, "J'ai fait bonne impression à $1", 1], [/^impression sur (.+) : mauvaise$/, "J'ai fait mauvaise impression à $1", -1], [/^(?:indice|remarqué), (.+?) : /, "J'ai remarqué chez $1 : "], [/^compris, (.+?) : /, "J'ai compris $1 : ", 1],
  [/^rencontre : /, "J'ai fait connaissance : ", 1], [/^blessé : /, "J'ai blessé : ", -1], [/^excuses à /, "J'ai présenté mes excuses à "], [/^au travail : \+\d+, /, "Au travail, on a apprécié : ", 1], [/^au travail : -\d+, /, "Au travail, on n'a pas aimé : ", -1], [/^argent : \+/, "Argent : +", 1], [/^aggravé : (sa|son|ses) /, "Cela s'aggrave, de ce côté : $1 ", -1], [/^examiné : /, "Examiné : "],
  [/^fini : /, "Derrière moi : ", 1], [/^un peu moins : /, "Un peu moins lourd : ", 1], [/^manqué : /, "Manqué : ", -1], [/^en retard de /, "En retard de ", -1], [/^savoir-faire né : /, "J'apprends quelque chose : ", 1], [/^progrès : /, "Je progresse : ", 1], [/^place menacée$/, "Ma place est menacée", -1], [/^meilleure place en vue$/, "Une meilleure place est en vue", 1], [/^tient depuis /, "Je tiens depuis ", 1], [/^dit : /, "Je l'ai dit : "]];
function mineOf(s) { return (s || "").replace(/(^| : )(sa|son|ses) /, function(_, a, b) { return a + {sa: "ma", son: "mon", ses: "mes"}[b] + " "; }); }
function sayChange(g, c) {
  if(!c || SECRETS.test(c)) return null;
  var x = SAYS.find(function(y) { return y[0].test(c); }), t = mineOf(x ? c.replace(x[0], x[1]) : c); t = fill(L(g), t);
  return {text: t.charAt(0).toUpperCase() + t.slice(1), w: x ? x[2] || 0 : 0};
}
var HARDS = {facile: "facile", limite: "à ma limite", difficile: "difficile", impossible: "impossible"};
function traceHtml(g, x, was, open) {
  var p = x.plan || {}, diff = x.mood - was, list = (x.changes || []).map(sayChange.bind(null, g)).filter(Boolean).filter(function(c, i, all) { return all.findIndex(function(d) { return d.text === c.text; }) === i; }), tried = p.result && p.result !== "facile";
  return "<details class='trace'" + (open ? " open" : "") + "><summary>" + esc([p.to ? hour(p.from) + " à " + hour(p.to) : hour(x.at), tried ? p.result : "", "moral " + x.mood + (diff ? " (" + (diff > 0 ? "+" : "−") + Math.abs(diff) + ")" : "")].filter(Boolean).join(" · ")) + "</summary>"
    + (p.stake ? "<p>Ce que je tentais : " + esc(p.stake) + ", " + esc(HARDS[p.hard] || p.hard) + (p.roll ? ". Il fallait " + p.goal + " ou plus sur 20, le dé a donné " + p.roll : "") + ".</p>" : "") + (p.will ? "<p>Résister demandait " + p.will.goal + " ou plus sur 20, le dé a donné " + p.will.roll + ".</p>" : "") + (p.hinder ? "<p>Ce qui me gênait : " + esc(fill(L(g), p.hinder)) + ".</p>" : "")
    + (list.length ? "<ul>" + list.map(function(c) { return "<li" + (c.w ? " class='" + (c.w > 0 ? "up" : "down") + "'" : "") + ">" + esc(c.text) + "</li>"; }).join("") + "</ul>" : "<p>Rien d'autre n'a changé.</p>") + (x.error ? "<p class='down'>Ce tour a été mal lu : le suivant le rattrapera.</p>" : "") + "</details>";
}
var PAGE = 10, shownTurns = PAGE;
function paras(t) { return (t || "").split(/\n\n+/).map(function(x) { return "<p>" + esc(x) + "</p>"; }).join(""); }
function renderStory() {
  var g = game, s = g.story, all = Math.ceil((s.length - 1) / 2), first = Math.max(0, all - shownTurns), day = "", html = first ? "<button data-older>Relire plus haut (" + first + (first > 1 ? " tours" : " tour") + ")</button>" : "";
  var asked = function(n) { return (g.asides || []).filter(function(a) { return a.after === n; }).map(function(a) { return "<div class='aside'><p>Je me demande : " + esc(a.text) + "</p><p>" + esc(a.answer === "pas compris" ? "Je n'ai pas compris ce que je voulais. Rien ne s'est passé." : a.answer) + "</p></div>"; }).join(""); };
  var dated = function(t) { var d = dayOf(t); if(d === day) return ""; day = d; return "<div class='day'>" + esc(d.charAt(0).toUpperCase() + d.slice(1)) + "</div>"; };
  if(!first) html += dated(clock(L(g), L(g).start)) + paras(s[0].text) + asked(0);
  for(var i = first; i < all; i++) {
    var me = s[1 + 2 * i], told = s[2 + 2 * i], x = g.turns[i] && g.turns[i].text === me.text ? g.turns[i] : null, last = i === all - 1;
    html += (last ? "<div class='last'>" : "") + dated(x ? x.at : g.t) + "<p class='me'>" + esc(me.text) + "</p>" + (me.off ? "<p class='off'>Cela n'a pas pu se faire.</p>" : "") + "<div" + (last ? " id='pLive'" : "") + ">" + paras(told && told.text) + "</div>" + (x ? traceHtml(g, x, i ? g.turns[i - 1].mood : mood(newGame(g.life)), last) + asked(i + 1) : "") + (last ? "</div>" : "");
  }
  el("pStory").innerHTML = html;
}
// Le récit seul, d'un bout à l'autre : ni phrases du joueur, ni chiffres.
function taleText(g) {
  var day = ""; return g.story.map(function(s, i) { if(s.me || !s.text) return ""; var x = i ? g.turns[i / 2 - 1] : null, d = dayOf(x ? x.at : clock(L(g), L(g).start)), head = d === day ? "" : d.charAt(0).toUpperCase() + d.slice(1) + "\n\n"; day = d; return head + s.text; }).filter(Boolean).join("\n\n");
}
function showLive(t) { var x = document.getElementById("pLive"); if(x) x.innerHTML = paras(t); }
// Le début du dernier tour vient en haut de l'écran, sous l'en-tête.
function toLast() { if(el("pPlay").hidden) return; var me = el("pStory").querySelectorAll(".me"), x = me[me.length - 1]; if(x) window.scrollTo(0, x.getBoundingClientRect().top + window.pageYOffset - document.querySelector(".jeu .top").offsetHeight - 14); }
function g0(t) { return Math.floor(t / DAY) === Math.floor(game.t / DAY); }
var openWho = "", openTopic = "", openFx = "";
// Le moral, sujet par sujet : la somme des chiffres est ce qui sépare le moral de 50.
function moodRows(g) {
  var rows = []; g.lines.filter(function(l) { return Math.round(lineValue(l, g.t)); }).forEach(function(l) { var t = topicOf(g, l), r = rows.find(function(x) { return x.id === t.id; }); if(!r) rows.push(r = {id: t.id, name: t.name, lines: [], v: 0}); r.lines.push(l); r.v += lineValue(l, g.t); });
  rows.forEach(function(r) { r.v = Math.round(r.v); r.lines.sort(function(a, b) { return Math.abs(lineValue(b, g.t)) - Math.abs(lineValue(a, g.t)); }); r.unnamed = !!r.lines[0].unnamed; });
  return rows.sort(function(a, b) { return b.unnamed - a.unnamed || Math.abs(b.v) - Math.abs(a.v); });
}
function signed(v) { return v ? (v > 0 ? "+" : "−") + Math.abs(v) : "0"; }
// Ce qui suit l'état réel du héros ne se retire pas à la main : cela reviendrait aussitôt.
function lineStuck(l) { return /^(f|hide):/.test(l.key) ? "Se règle plus bas, dans « Ce qui me travaille »." : l.fixed && l.key !== "won" && !(L(game).lines || []).some(function(x) { return x.key === l.key; }) || /^(eat|sleep|body)$/.test(l.key) ? "Partira de lui-même quand la situation changera." : ""; }
function lineAge(l) {
  var from = l.t > clock(L(game), L(game).start) ? "depuis " + (g0(l.t) ? hour(l.t) : dayOf(l.t)) : "";
  return [from, {fade: "s'efface peu à peu", grow: "pèse de plus en plus", hold: from ? "tient tant que rien ne change" : ""}[l.life]].filter(Boolean).join(", ");
}
function rowHtml(r) {
  var l = r.lines[0], tr = traitAt(game, l.key) || game.trait, name, more = "", num = "<b class='" + (r.v < 0 ? "down" : "up") + "'>" + signed(r.v) + "</b>";
  if(r.unnamed) name = "<button class='ask' data-guess='" + esc(l.key) + "'>" + esc(l.what) + "</button><small>depuis " + hour(l.t) + (l.key === "crave" ? (game.crave && game.crave.locked ? ". Ce n'était pas ça." : "") + "</small>" : (traitHint(game, tr) ? ", " + esc(traitHint(game, tr)) : "") + (tr.locked ? ". Ce n'était pas ça." : "") + "</small>") + (whyLine(game, l) ? "<small class='why'>" + esc(whyLine(game, l)) + "</small>" : "");
  else {
    var many = r.lines.length > 1, on = openTopic === r.id;
    name = "<button class='ask' data-topic='" + esc(r.id) + "' aria-expanded='" + on + "'>" + esc(many ? r.name.charAt(0).toUpperCase() + r.name.slice(1) : l.what) + "</button><small>" + esc(many ? r.lines.map(function(x) { return x.what.replace(" : " + r.name, "").replace(r.name + " : ", ""); }).join(" ; ") : [lineAge(l), whyLine(game, l)].filter(Boolean).join(". ")) + "</small>";
    if(on) more = "<div class='guess'><ul>" + r.lines.map(function(x) { var why = lineStuck(x); return "<li>" + esc(x.what) + " <b class='" + (x.w < 0 ? "down" : "up") + "'>" + signed(Math.round(lineValue(x, game.t))) + "</b><small>" + esc([lineAge(x), whyLine(game, x), why].filter(Boolean).join(". ")) + "</small>" + (why ? "" : "<button data-flag='" + esc(x.key) + "'" + (auto || busy ? " disabled" : "") + ">C'est faux, retirer</button>") + "</li>"; }).join("") + "</ul></div>";
  }
  return "<div class='line'><div>" + name + "</div>" + num + "</div>" + more;
}
// Le panneau des affaires : chaque chose a sa place, qu'on change ; rien ne bouge avant d'avoir pris le temps de le faire.
function renderKit(g) {
  var off = auto || busy ? " disabled" : "";
  el("pWearEdit").hidden = !g.kit; el("pKitOk").disabled = auto || busy;
  if(!g.kit) { el("pWearIn").innerHTML = "<p class='note'>Cette vie n'a pas encore de garde-robe.</p><button id='pKitMake'" + off + ">Décrire mes vêtements et mes affaires</button>"; return; }
  var prep = g.prep || {moves: {}, cares: []}, steps = prepSteps(g, prep), groups = [["Sur moi", function(x) { return x.at === "worn"; }], ["En main et en poche", function(x) { return x.at === "hand" || x.at === "pocket"; }], ["Dans le sac", function(x) { return x.at === "bag"; }], [g.atHome ? "Chez moi" : "Ici", function(x) { return x.at !== "bag" && !withMe(g, x) && reach(g, x); }], ["Resté ailleurs", function(x) { return x.at !== "bag" && !reach(g, x); }]];
  var row = function(x) {
    var now = prep.moves[x.label] || x, val = function(a) { return a.at + "|" + (a.spot || ""); }, bag = bagOf(g), opts = [];
    if(x.wear) opts.push(["worn|", "sur moi"]); opts.push(["hand|", "en main"], ["pocket|", x.holds ? "à l'épaule" : "en poche"]); if(bag && bag !== x && reach(g, bag)) opts.push(["bag|", "dans le sac"]);
    if(g.atHome) g.look.spots.concat("par terre").forEach(function(s) { opts.push(["home|" + s, s]); }); else opts.push(["away|" + spotName(g), "posé ici"]);
    if(x.size > 0 && !x.holds && now.at !== "pocket") opts = opts.filter(function(o) { return o[0] !== "pocket|"; });
    if(!opts.some(function(o) { return o[0] === val(now); })) opts.push([val(now), now.spot || PLACES[now.at]]);
    var says = [dirty(x) ? "à laver" : "", worthNote(g, x), wearNote(x), x.wear && x.feel ? FEELS[x.feel + 2] : "", x.style, x.cut || "", x.up ? "manches remontées" : "", x.ajar ? "ouvert" : "", x.wear && x.at === "worn" && (x.layer !== 1 || adult(g)) && viewItem(g, x).state !== "seen" ? viewText(viewItem(g, x)) : "", x.stops && x.stops.length ? "gêne pour " + x.stops.join(", ") : "", x.kg >= 2 ? x.kg + " kg" : "", x.note].filter(Boolean).join(" · ");
    return "<div class='piece" + (prep.moves[x.label] ? " new" : "") + "'><div>" + (x.wear && reach(g, x) ? "<button class='name' data-deed='open' data-piece='" + esc(x.label) + "' aria-expanded='" + (openPiece === x.label) + "'" + off + ">" + esc(x.label) + "</button>" : esc(x.label)) + (says ? "<small>" + esc(says) + "</small>" : "") + "</div>" + (reach(g, x) ? "<select data-move='" + esc(x.label) + "' aria-label='Place : " + esc(x.label) + "'" + off + ">" + opts.map(function(o) { return "<option value='" + esc(o[0]) + "'" + (o[0] === val(now) ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>" : "<small>" + esc(x.spot || "") + "</small>") + pieceHtml(g, x, off) + "</div>";
  };
  var open = Array.prototype.map.call(el("pWearIn").querySelectorAll("details[open]"), function(d) { return d.dataset.g; });
  el("pWearIn").innerHTML = climHtml(g) + lookHtml(g, off) + (formNotes(g).length ? "<p><strong>Mon corps a changé</strong> : " + esc(formNotes(g).join(" ; ")) + "</p>" : "")
    + (steps.length ? "<div class='prep'>" + esc(prepSentence(steps, g)) + "<div class='row'><button class='main' data-prep='go'" + off + ">Me préparer (" + prepMinutes(steps) + " min)</button><button data-prep='no'" + off + ">Annuler</button></div></div>" : "")
    + "<div class='row'>" + g.outfits.map(function(o, i) { return "<button data-fit='" + i + "'" + off + ">" + esc(o.name) + "</button><button data-unfit='" + i + "' aria-label='Oublier la tenue " + esc(o.name) + "'" + off + ">✕</button>"; }).join("") + "<button data-prep='keep'" + off + ">Garder cette tenue</button></div>" + closetHtml(g, off)
    + g.look.cares.map(function(c) { return "<div class='piece'><div>" + esc(c.name) + "<small>" + esc(fresh(g, c) ? c.done : c.undone) + "</small></div><label><input type='checkbox' data-care='" + esc(c.name) + "'" + ((prep.cares || []).indexOf(c.name) >= 0 ? " checked" : "") + off + "> " + (fresh(g, c) && c.off ? "enlever" : "faire") + ", " + (fresh(g, c) && c.off ? Math.ceil(c.min / 3) : c.min) + " min</label></div>"; }).join("")
    + groups.map(function(q, i) { var list = g.kit.filter(q[1]); if(!list.length) return ""; var head = function(t, n) { return "<h3 class='sub'>" + esc(t) + (n ? " (" + n + ")" : "") + "</h3>"; }, inner = i === 0 ? "<div class='row'><button data-by='" + (g.wornBy === "corps" ? "couche" : "corps") + "'" + off + ">" + (g.wornBy === "corps" ? "Trier de l'extérieur vers la peau" : "Trier de la tête aux pieds") + "</button></div>" + wornGroups(g).map(function(w) { return head(w[0]) + w[1].map(row).join(""); }).join("") : i === 3 && g.atHome ? orderHtml(g, off) + list.map(function(x) { return x.spot || ""; }).filter(function(x, k, all) { return all.indexOf(x) === k; }).map(function(p) { var here = list.filter(function(x) { return (x.spot || "") === p; }).sort(byKind); return "<details data-g='s:" + esc(p) + "'><summary>" + esc(p || "ici") + " (" + here.length + ")" + (jumble(g, p) ? " · tout s'y mélange" : "") + "</summary>" + here.map(function(x, k) { return (!k || kindOf(here[k - 1]) !== kindOf(x) ? head(kindOf(x)) : "") + row(x); }).join("") + "</details>"; }).join("") : list.sort(byKind).map(row).join("");
      return list.length ? "<details data-g='" + i + "'" + (open.indexOf(String(i)) >= 0 || !open.length && i === 0 ? " open" : "") + "><summary>" + q[0] + " (" + list.length + ")</summary>" + inner + "</details>" : ""; }).join("") + shopHtml(g, off);
  el("pWearIn").querySelectorAll("details").forEach(function(d) { if(open.indexOf(d.dataset.g) >= 0) d.open = true; });
  if(!el("pWearEdit").open) el("pKitText").value = kitText(g);
}
// Enfiler une chose fait enlever celle qu'elle remplace.
function planMove(g, label, to) {
  var x = g.kit.find(function(y) { return y.label === label; }), prep = g.prep = g.prep || {moves: {}, cares: []};
  if(!x) return;
  prep.moves[label] = to;
  if(to.at === "worn" && x.layer) wornNow(g).forEach(function(y) { if(y !== x && sameRank(y, x) && !prep.moves[y.label] && y.zones.some(function(z) { return x.zones.indexOf(z) >= 0; })) prep.moves[y.label] = g.atHome ? {at: "home", spot: homeFor(g, y)} : {at: "bag", spot: ""}; });
  if(to.at === x.at && (to.spot || "") === (x.spot || "")) delete prep.moves[label];
}
function planOutfit(g, labels) {
  wornNow(g).forEach(function(y) { if(labels.indexOf(y.label) < 0) planMove(g, y.label, g.atHome ? {at: "home", spot: homeFor(g, y)} : {at: "bag", spot: ""}); });
  labels.forEach(function(l) { var x = g.kit.find(function(y) { return y.label === l; }); if(x && reach(g, x)) { g.prep = g.prep || {moves: {}, cares: []}; if(x.at !== "worn") g.prep.moves[l] = {at: "worn", spot: ""}; } });
}
// L'emploi du temps : ce qui a une heure, jour par jour, avec l'heure où partir ; puis ce qui a seulement une limite.
function dayName(g, t) { var a = Math.floor(g.t / DAY), b = Math.floor(t / DAY); return b === a ? "Aujourd'hui" : b === a + 1 ? "Demain" : when(t).replace(/, [^,]*$/, "").replace(/^./, function(c) { return c.toUpperCase(); }); }
function agenda(g) {
  // On part d'ici pour le premier, puis de l'endroit d'avant ; un autre jour, de chez soi.
  var from = herePlace(g), free = g.t, day = Math.floor(g.t / DAY), first = true;
  return g.duties.filter(function(d) { return !d.body && d.at; }).sort(function(a, b) { return a.at - b.at; }).map(function(d) {
    var today = Math.floor(d.at / DAY); if(today !== day) { if(!first || today > day + 1) from = g.map && g.map.places.find(function(p) { return p.home; }); day = today; }
    var to = g.map && d.where && placeNamed(g, d.where), far = to ? travel(g, from, to, d.at) : 0, late = Math.round((free + far * M - d.at) / M) - (d.soft ? 45 : 0), x = {d: d, to: to, far: far, out: d.at - far * M, late: !d.spent && late > 0 && (far || first) ? late : 0, tight: !first};
    if(d.at >= g.t) { if(to) from = to; free = d.at + (d.long || 0) * M; first = false; }
    return x;
  });
}
function nextText(g) {
  var x = agenda(g).find(function(y) { return y.d.at > g.t - 20 * M && !y.d.spent && y.d.id !== g.lateFor; }); if(!x || x.out - g.t > 4 * H) return "";
  return x.late ? "En retard d'au moins " + x.late + " min : " + x.d.what : x.far ? "Partir à " + hour(x.out) + " : " + x.d.what : hour(x.d.at) + " : " + x.d.what;
}
function renderTime(g) {
  var off = auto || busy ? " disabled" : "", html = "", due = g.duties.filter(function(d) { return !d.body && !d.at; }).sort(function(a, b) { return a.due - b.due; });
  var site = function(d) { return g.map ? "<select data-where='" + esc(d.id) + "' aria-label='Endroit : " + esc(d.what) + "'" + off + "><option value=''>sans endroit</option>" + g.map.places.map(function(p) { return "<option" + (d.where === p.name ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select>" : "<span></span>"; };
  html += weekHtml(g, off);
  if(due.length) html += "<h3>À faire, à n'importe quelle heure</h3>" + due.map(function(d) { return "<div class='piece'><div>" + esc(d.what) + (d.goal ? " (vers mon but)" : "") + "<small>avant " + esc(when(d.due)) + "</small></div>" + site(d) + "</div>"; }).join("");
  if(!el("pPlan").open) {
    var opt = function(v, t) { return "<option value='" + esc(String(v)) + "'>" + esc(t) + "</option>"; }, days = []; for(var k = 0; k < 14; k++) days.push(opt(k, dayName(g, g.t + k * DAY)));
    el("pPlanDay").innerHTML = days.join(""); el("pPlanWho").innerHTML = opt("", "personne, juste moi") + folkOf(g).map(function(x) { return opt(x.name, x.name); }).join(""); el("pPlanWhere").innerHTML = opt("", "sans endroit") + (g.map ? g.map.places.map(function(p) { return opt(p.name, p.name); }).join("") : "");
  }
  el("pPlanOk").disabled = auto || busy;
  el("pMapEdit").hidden = !g.map; el("pMapOk").disabled = auto || busy;
  if(!g.map) html += "<p class='note'>Cette vie n'a pas encore de carte : les trajets ne comptent pas.</p><button id='pMapMake'" + off + ">Décrire mes lieux et mes habitudes</button>";
  else html += "<h3>Où je vais</h3>" + g.map.places.slice().sort(function(a, b) { return travel(g, herePlace(g), a, g.t) - travel(g, herePlace(g), b, g.t); }).map(function(p) {
    var here = p.name === g.map.here, far = travel(g, herePlace(g), p, g.t), way = wayTo(herePlace(g), p), side = p.home ? herePlace(g) : p;
    return "<div class='piece'><div>" + esc(p.name) + "<small>" + esc([here ? "je suis ici" : far + " min" + (way ? " " + way : ""), here || !side.trip || !side.ease ? "" : side.trip, p.open ? (openAt(p, g.t) ? "ouvert jusqu'à " + clockSay(p.open[1]) : "fermé, ouvre à " + clockSay(p.open[0])) : "", siteShort(g, p.name)].filter(Boolean).join(" · ")) + "</small></div>" + (here ? "<span></span>" : "<button data-go='" + esc(p.name) + "'" + off + ">Y aller</button>") + "</div>";
  }).join("") + (g.map.rush ? "<p class='note'>Tout le monde se déplace de " + esc(g.map.rush.spans.map(function(s) { return clockSay(s[0]) + " à " + clockSay(s[1]); }).join(" et de ")) + " : " + esc(g.map.rush.what) + ".</p>" : "");
  el("pSiteEdit").hidden = !g.sites; el("pSiteOk").disabled = auto || busy; if(g.sites && !el("pSiteEdit").open) el("pSiteText").value = siteText(g);
  el("pTimeIn").innerHTML = html + sitesHtml(g, off);
  if(g.map && !el("pMapEdit").open) el("pMapText").value = mapText(g);
}
function renderMoney(g) {
  var u = g.purse, j = g.job, n = function(x) { return coins(g, x); }, row = function(a, b, small) { return "<div class='piece'><div>" + esc(a) + (small ? "<small>" + esc(small) + "</small>" : "") + "</div><strong class='sum'>" + esc(b) + "</strong></div>"; }, html = "";
  el("pMoneyEdit").hidden = !u && !j; el("pMoneyOk").disabled = auto || busy;
  if(!u && !j) { el("pMoneyIn").innerHTML = "<p class='note'>Cette vie ne compte pas encore son argent.</p><button id='pMoneyMake'" + (auto || busy ? " disabled" : "") + ">Décrire mon argent et mon métier</button>"; return; }
  if(u) {
    var by = function(a, b) { return (a.next || a.due || Infinity) - (b.next || b.due || Infinity); }, mine = u.debts.filter(function(x) { return x.mine; }), owed = u.debts.filter(function(x) { return !x.mine; });
    html += row("Sur moi", n(u.cash)) + row("De côté", n(u.saved), u.where)
      + (u.gains.length ? "<h3>Ce qui rentre</h3>" + u.gains.slice().sort(by).map(function(x) { return row(x.what, n(x.sum), (x.next ? dayOf(x.next) : everyText(x.every)) + (x.who && giversOf(g, x).length ? ", de " + x.who : "")); }).join("") : "") + (u.costs.length ? "<h3>Ce qui sort</h3>" + u.costs.slice().sort(by).map(function(x) { return row(x.what, n(x.sum), dayOf(x.next) + (x.auto ? ", prélevé" : ", à payer moi-même")); }).join("") : "")
      + (mine.length ? "<h3>Ce que je dois</h3>" + mine.map(function(x) { return row(x.who, n(x.sum), [x.why, x.due ? "avant " + dayOf(x.due) : ""].filter(Boolean).join(", ")); }).join("") : "") + (owed.length ? "<h3>Ce qu'on me doit</h3>" + owed.map(function(x) { return row(x.who, n(x.sum), [x.why, x.due ? "avant " + dayOf(x.due) : ""].filter(Boolean).join(", ")); }).join("") : "")
      + ((u.due || []).length ? "<h3>Ce qu'on m'a promis</h3>" + u.due.map(function(x) { return row(x.who, n(x.sum), when(x.t) + (x.hand ? ", à aller chercher" : "")); }).join("") : "")
      + (asksOf(g).length ? "<h3>Ce que j'ai demandé</h3>" + asksOf(g).slice(-4).reverse().map(function(x) { return row(x.who, x.sum ? n(x.sum) : "", dayOf(x.t) + ", " + (x.out || "pas de réponse nette") + (x.got && x.got !== x.sum ? " : " + n(x.got) : "")); }).join("") : "")
      + (u.log.length ? "<h3>Derniers mouvements</h3>" + u.log.slice(-12).reverse().map(function(x) { return row(x.what, (x.sum > 0 ? "+" : "−") + n(Math.abs(x.sum)), dayOf(x.t)); }).join("") : "");
  }
  if(j) html += "<h3>Mon métier</h3>" + (j.out ? "<p>Je n'ai plus de travail.</p>" : "<p>" + esc(j.what) + (j.boss ? ". Qui décide de ma place : " + esc(j.boss) : "") + ".</p><p><strong>Je le sens</strong> : " + esc(jobWord(j)) + ".</p>" + (j.next ? "<p>Je pourrais devenir : " + esc(j.next) + ".</p>" : "") + (j.log.length ? "<ul>" + j.log.slice(-8).reverse().map(function(x) { return "<li>" + esc(dayOf(x.t) + " : " + x.what) + "</li>"; }).join("") + "</ul>" : ""));
  html += tradeHtml(g, auto || busy ? " disabled" : "");
  el("pMoneyIn").innerHTML = html; if(!el("pMoneyEdit").open) el("pMoneyText").value = purseText(g);
}
function secretHtml(g) {
  var dark = traitsOf(g).filter(function(t) { return !t.known; }).length;
  return (dark ? "<li>" + (dark > 1 ? dark + " traits cachés, à découvrir" : "Un trait caché, à découvrir") + "</li>" : "") + g.more.filter(function(t) { return t.added; }).map(function(t) { return "<li>Ajouté : " + esc(t.known ? traitName(g, t) : "un trait tiré parmi " + t.added) + " <button class='mini' data-unsecret='" + traitKey(t) + "' aria-label='Retirer ce trait'" + (auto || busy ? " disabled" : "") + ">✕</button></li>"; }).join("");
}
function goTo(name) { return "Je me rends ici : " + name + "."; }
// Mon corps, tel que je le connais : ce que je ne sais pas est dit comme tel.
function bodyHtml(g) {
  var life = L(g), b = life.body, out = [], need = function(id, now, next) { var d = g.duties.find(function(x) { return x.id === id; }); if(d) out.push(d.due <= g.t || getLine(g, id) ? now : next + " " + (g0(d.due) ? "vers " + hour(d.due) : when(d.due))); };
  need("eat", "Il faut que je mange", "Sans manger, j'aurai faim"); need("sleep", fill(life, "Je suis fatigué~e : il faut que je dorme"), "Sans dormir, la fatigue viendra");
  if(b && g.body && !getLine(g, "healed")) out.push("Ce qui ne va pas : " + mineOf(b.of) + ". " + (g.body.known ? fill(life, b.levels[g.body.g].exam) : "Je ne sais pas si c'est grave. Pour le savoir, me faire examiner : " + fill(life, b.expert) + "."));
  if(g.look) { out.push("Ma silhouette : " + [bodySize(g), kgNow(g) ? kgNow(g) + " kg" : "", "force " + g.look.body.force, g.look.body.sign, "présence " + g.look.body.presence].filter(Boolean).join(", ") + "."); out.push("Je porte " + weight(g).toFixed(1).replace(".", ",") + " kg, à l'aise jusqu'à " + room(g) + " kg."); }
  formNotes(g).forEach(function(x) { out.push("Mon corps a changé : " + x + "."); });
  return stateHtml(g) + "<ul>" + out.map(function(x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
}
var autoSay = "";
function render() {
  var g = game, m = mood(g), rows = moodRows(g);
  var tops = rows.filter(function(r) { return !r.unnamed; }).slice(0, small() ? 2 : 4);
  el("pWhen").textContent = when(g.t) + (g.clim ? " · " + climShort(g) : ""); el("pPlace").textContent = L(g).name + ", " + g.place + (g.purse ? " · " + coins(g, g.purse.cash) : "");
  el("pMood").textContent = "Moral : " + m + " sur 100, " + fill(L(g), moodWord(m)); el("pBar").style.width = m + "%"; el("pTopMood").textContent = "Moral " + m;
  el("pNow").innerHTML = (autoSay ? "<span>" + esc(autoSay) + "</span>" : "") + (stateOf(g, g.t).top > 1 ? "<span class='down'>" + esc(stateOf(g, g.t).names.join(", ") + " : " + stateWords(g, stateOf(g, g.t))[0]) + "</span>" : "") + tops.map(function(r) { return "<span class='tops " + (r.v < 0 ? "down" : "up") + "'>" + esc(r.lines[0].what) + "</span>"; }).join("");
  el("pBody").innerHTML = bodyHtml(g);
  var html = (rows.length ? "<p class='note'>Mon moral part de 50. Touche une ligne pour savoir d'où elle vient.</p>" : "") + rows.map(rowHtml).join("") || "<p class='note'>Rien ne pèse, rien ne porte.</p>";
  if(openGuess === "crave" && g.crave) html = "<div class='guess'>" + (g.crave.locked ? "Ce n'était pas ça. Attends que cela revienne." : "Qu'est-ce qui te manque ?" + g.crave.choices.map(function(x) { return "<button data-crave='" + esc(x) + "'>" + esc(fill(L(g), x)) + "</button>"; }).join("")) + "</div>" + html;
  var asked = openGuess && traitAt(g, openGuess), askedLine = asked && getLine(g, openGuess);
  if(askedLine && !asked.known) html = "<div class='guess'>" + (traitLacks(g, asked) ? esc(traitLacks(g, asked)) : asked.locked ? "Tu t'es trompé de cause. Attends que cela revienne." : (askedLine.w > 0 ? "Qu'est-ce que cela dit de toi ?" : "Qu'est-ce qui te pèse ?") + guessChoices(g, asked).map(function(id) { return "<button data-cause='" + esc(id) + "'>" + esc(guessText(g, asked, id)) + "</button>"; }).join("")) + "</div>" + html;
  el("pLines").innerHTML = html;
  el("pFollows").innerHTML = (g.follows.length ? "" : "<p class='note'>Rien pour l'instant.</p>") + g.follows.map(function(f) {
    var effects = function(to) { return "<ul>" + stanceEffects(g, f, to).map(function(x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; }, held = f.act && f.stance === "fight" ? days(g.t - f.last) : "", off = auto || busy ? " disabled" : "";
    return "<div class='follow'><div class='line' style='border:0;padding:0'><div><strong>" + esc(f.name) + "</strong> : " + esc(f.levels[f.level]) + (held ? "<small>je tiens depuis " + held + "</small>" : "") + "</div></div>"
      + (f.act ? "<p class='note'>Quand cela me dépasse : " + esc(f.act) + ".</p>" : "") + (f.up || f.down ? "<p class='note'>" + (f.up ? "Cela monte avec : " + esc(f.up) + ". " : "") + (f.down ? "Cela retombe avec : " + esc(f.down) + "." : "") + "</p>" : "")
      + "<label class='wide'>Ce que j'en fais <select data-stance='" + f.id + "' aria-label='Ma position : " + esc(f.name) + "'" + off + ">" + Object.keys(STANCES).map(function(k) { return "<option value='" + k + "'" + (k === f.stance ? " selected" : "") + ">" + STANCES[k] + "</option>"; }).join("") + "</select></label><div class='fx'>" + effects(f.stance) + "</div><details class='fx' data-fx='" + f.id + "'" + (openFx === f.id ? " open" : "") + "><summary>Et si je changeais de position ?</summary>" + Object.keys(STANCES).filter(function(k) { return k !== f.stance; }).map(function(k) { return "<p><strong>" + STANCES[k].charAt(0).toUpperCase() + STANCES[k].slice(1) + "</strong></p>" + effects(k); }).join("") + "</details>"
      + "<div class='row'><label><input type='checkbox' data-hide='" + f.id + "'" + (f.hidden ? " checked" : "") + off + "> je le cache aux autres</label><button data-edit='" + f.id + "'" + off + ">Modifier</button><button data-stop='" + f.id + "'" + off + ">Retirer</button></div><p class='note'>" + HIDING + "</p></div>";
  }).join("");
  el("pMoreNew").disabled = el("pMoreOk").disabled = el("pFollowNew").disabled = el("pPropose").disabled = el("pFollowOk").disabled = el("pSkillOk").disabled = el("pAimOk").disabled = el("pWhoOk").disabled = el("pOpen").disabled = auto || busy;
  var ul = function(list) { return "<ul>" + list.map(function(x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>"; };
  var life = L(g);
  var dark = secretHtml(g), kept = Object.keys(g.hidden).map(function(k) { return fill(life, g.hidden[k]); }), born = (g.skills || []).filter(function(x) { return x.born; });
  el("pLifeIn").innerHTML = "<h3>Mon but</h3><p>" + esc(aimOf(g)) + (g.won ? ". C'est fait." : ".") + "</p>" + (g.goal && !g.won ? "<p>Les pas déjà faits :</p>" + ul(g.steps) : "") + (g.won ? "" : "<p class='note'>Je ne sais pas combien de pas il reste.</p>")
    + "<h3>Ce que je sais faire</h3>" + (born.length ? "<ul>" + born.map(function(x) { return "<li>" + esc(x.name) + " : " + esc(fill(life, SKILLWORDS[skillLevel(x)])) + " <button class='mini' data-unskill='" + x.id + "' aria-label='Retirer " + esc(x.name) + "'>✕</button></li>"; }).join("") + "</ul>" : "<p>Rien encore : cela vient en pratiquant.</p>")
    + "<h3>Qui je suis</h3><ul><li>" + esc(life.full + ", " + life.about) + "</li>" + (life.odd ? "<li>" + esc(life.odd) + "</li>" : "") + dark + "</ul><p class='note'>Chaque trait règle ce que je ressens : un même fait pèse plus, moins ou autrement selon qui je suis, qui est là et mon état. Ce que je choisis, jour après jour, le change.</p>" + selfHtml(g, auto || busy ? " disabled" : "") + (traitsOf(g).some(function(t) { return !t.known; }) ? "<p class='note'>Un trait caché agit comme les autres, sans dire son nom : en haut, une ligne dit « quelque chose en moi rend cela plus fort ». Quand cela est revenu trois fois, sur plus d'un jour, touche-la pour deviner.</p>" : "")
    + (kept.length ? "<h3>Ce que les autres ignorent</h3>" + ul(kept.map(function(x) { return x.charAt(0).toUpperCase() + x.slice(1) + "."; })) : "")
    + (g.memory ? "<h3>Ce que j'ai vécu</h3><p>" + esc(g.memory).split("\n").join("</p><p>") + "</p>" : "") + (g.kit ? "" : "<h3>Ce que j'ai</h3>" + ul(g.things))
    + (lawsOf(life).length ? "<h3>Les règles ici</h3>" + ul(lawsOf(life)) : "");
  renderKit(g); renderTime(g); renderMoney(g); el("pNext").textContent = nextText(g);
  el("pFolkIn").innerHTML = folkOf(g).slice().sort(function(a, b) { var at = function(x) { var y = (g.ties[x.name] || {log: []}).log; return y.length ? y[y.length - 1].t : x.met === undefined ? -Infinity : x.met; }, d = at(b) - at(a); return d > 0 ? 1 : d < 0 ? -1 : 0; }).map(function(x) {
    var y = g.ties[x.name] || {w: 0, log: []}, word = tieWord(g, x.name);
    return "<div class='who'><button class='ask' data-who='" + esc(x.name) + "' aria-expanded='" + (openWho === x.name) + "'><strong>" + esc(x.name) + "</strong></button>" + (x.met === undefined ? "" : " <button class='mini' data-forget='" + esc(x.name) + "' aria-label='Retirer " + esc(x.name) + "'>✕</button>") + (word ? " <span class='" + (y.w < 0 ? "down" : "up") + "'>" + word + "</span>" : "") + (openWho === x.name ? "<div class='guess'><label>Son nom <input data-name maxlength='30' value='" + esc(x.name) + "'></label> <button data-rename='" + esc(x.name) + "'" + (auto || busy ? " disabled" : "") + ">Changer</button><small> Il change partout, même dans ce qui est déjà raconté.</small><div>" + hiddenHtml(g, x.name, auto || busy) + "</div></div>" : "") + "<div>" + esc(x.about) + "</div>" + (feelWords(g, x.name, true).length ? "<div>Je sens que cette personne " + esc(feelWords(g, x.name, true).join(", ")) + ".</div>" : "") + (likeText(g, x.name) ? "<div>Et moi : " + esc(likeText(g, x.name)) + ".</div>" : "") + (spotNote(g, x.name, true) ? "<div>" + esc(spotNote(g, x.name, true).replace(/^./, function(c) { return c.toUpperCase(); }) + ".") + "</div>" : "") + soulHtml(g, x.name) + pastHtml(g, x.name)
      + (y.log.length ? "<ul>" + y.log.slice(-8).reverse().map(function(z) { return "<li>" + esc(dayOf(z.t) + " : " + z.what) + "</li>"; }).join("") + "</ul>" : "")
      + (g.kit ? ((g.clues[x.name] || []).length ? "<div>Semble " + esc(g.clues[x.name].join(" ; ")) + "</div>" : "") + "<label><input type='checkbox' data-please='" + esc(x.name) + "'" + (g.please.indexOf(x.name) >= 0 ? " checked" : "") + (auto || busy ? " disabled" : "") + "> je veux lui faire bonne impression</label>" : "") + "</div>";
  }).join("");
  var bare = folkOf(g).some(function(x) { return !g.souls[x.name]; }); el("pSoulMake").hidden = !bare; el("pSoulMake").disabled = el("pSoulOk").disabled = auto || busy; el("pSoulEdit").hidden = !Object.keys(g.souls).length; if(!el("pSoulEdit").open) el("pSoulText").value = [soulText(g), pastText(g)].filter(Boolean).join("\n");
  el("pGameIs").textContent = life.full + ". " + g.n + (g.n > 1 ? " tours joués" : " tour joué") + ", jusqu'au " + when(g.t) + "."; if(!el("pHome").hidden) renderHome();
  renderStory();
  el("pGo").disabled = auto || busy && !reading; el("pRedo").disabled = auto || busy || !g.last; el("pNew").disabled = el("pLives").disabled = auto || busy;
  el("pInput").readOnly = !!auto; el("pAutoRun").disabled = el("pAutoNew").disabled = el("pAutoWeek").disabled = el("pAutoKin").disabled = el("pAutoSelf").disabled = auto || busy; el("pAutoStop").hidden = !auto; el("pAutoCopy").hidden = !!auto || !autoText; el("pSheet").hidden = !life.source;
  el("pReport").hidden = !el("pDebug").checked;
  if(el("pDebug").checked) el("pReport").textContent = "LIGNES\n" + JSON.stringify(g.lines, null, 1) + "\n\nTRAITS CACHÉS\n" + JSON.stringify(traitsOf(g), null, 1) + "\n\n" + report(g, true);
}

window.Partie = {touchRead: touchRead, strength: strength, selfRows: selfRows, selfOf: selfOf, selfSaid: selfSaid, filtersFor: filtersFor, readPull: readPull, readTouch: readTouch, touchPrompt: touchPrompt, pullPrompt: pullPrompt, whyLine: whyLine, likeOf: likeOf, likeMove: likeMove, setMind: setMind, selfAt: selfAt, readSelf: readSelf, statesNow: statesNow, selfHtml: selfHtml, lineValue: lineValue, feelOf: feelOf, readFeel: readFeel, feelNotes: feelNotes, feelMove: feelMove, feelWords: feelWords, favour: favour, digits: digits, askOf: askOf, askFacts: askFacts, opensWith: opensWith, openOnly: openOnly, openFacts: openFacts, askTask: askTask, shortfall: shortfall, KINSHIP: KINSHIP, FILTERS: FILTERS, BENCH: BENCH, benchGame: benchGame, benchRows: benchRows, decideJolt: decideJolt, leaveOpen: leaveOpen, makeMap: makeMap, plainMap: plainMap, plainWeek: plainWeek, addWeek: addWeek, learnMap: learnMap, chancy: chancy, plainTask: plainTask, keepMap: keepMap, plainOffer: plainOffer, dropPhrase: dropPhrase, fillJob: fillJob, findOffers: findOffers, examDuty: examDuty, lawsOf: lawsOf, runs: runs, midnight: midnight, trades: trades, tradeDay: tradeDay, isStudy: isStudy, weekAsk: weekAsk, weekHours: weekHours, makeWeek: makeWeek, saidHours: saidHours, holdHours: holdHours, fixDuty: fixDuty, justGoing: justGoing, settleDuties: settleDuties, settleEvent: settleEvent, weekView: weekView, weekNote: weekNote, dayNote: dayNote, planExams: planExams, offAsk: offAsk, callOff: callOff, readOffers: readOffers, findOffers: findOffers, slotFor: slotFor, settleIn: settleIn, fillJob: fillJob, tradeFacts: tradeFacts, weekDeed: weekDeed, addPlan: addPlan, weekHtml: weekHtml, tradeHtml: tradeHtml, renewPrompt: renewPrompt, lifePrompts: lifePrompts, PARTS: PARTS, onLine: onLine, kinNames: kinNames, tiredTics: tiredTics, varySay: varySay, withPal: withPal, aimedAt: aimedAt, eventWaits: eventWaits, undated: undated, sameTask: sameTask, hungHere: hungHere, address: address, get LISTS() { return LISTS; }, cleanLists: cleanLists, putList: putList, mergeLists: mergeLists, addHidden: addHidden, toAll: toAll, fromAll: fromAll, clashes: clashes, restoreAll: restoreAll, namesFrom: namesFrom, VERSION: VERSION, cmIn: cmIn, kiloIn: kiloIn, saneBody: saneBody, buildWord: buildWord, bodySaid: bodySaid, fixBody: fixBody, bodySize: bodySize, kgNow: kgNow, soulLines: soulLines, markSouls: markSouls, soulLook: soulLook, nameSwap: nameSwap, renameFolk: renameFolk, sitesHtml: sitesHtml, topicOf: topicOf, onceOnly: onceOnly, moodRows: moodRows, lineStuck: lineStuck, stanceEffects: stanceEffects, traitLacks: traitLacks, soulLacks: soulLacks, soulFacts: soulFacts, plainAbout: plainAbout, markOf: markOf, ticsOf: ticsOf, openClue: openClue, workRound: workRound, hourSaid: hourSaid, untilIn: untilIn, siteHere: siteHere, saidAct: saidAct, aboutHero: aboutHero, swallowed: swallowed, readDose: readDose, stateOf: stateOf, stateNow: stateNow, stateFacts: stateFacts, stateHtml: stateHtml, hazeNote: hazeNote, applyState: applyState, hazeGoal: hazeGoal, upgrade: upgrade, mended: mended, readSites: readSites, setSites: setSites, siteText: siteText, siteAsk: siteAsk, siteNow: siteNow, siteCodes: siteCodes, siteFit: siteFit, siteFacts: siteFacts, siteQuestions: siteQuestions, decideSite: decideSite, applySites: applySites, feelSites: feelSites, dirtOf: dirtOf, houseFollow: houseFollow, sitesHtml: sitesHtml,  cutOf: cutOf, partsOf: partsOf, viewItem: viewItem, viewMark: viewMark, viewText: viewText, hiders: hiders, adjust: adjust, poseIn: poseIn, poseOf: poseOf, burden: burden, riseRatio: riseRatio, wornGroups: wornGroups, kindOf: kindOf, homeFor: homeFor, astray: astray, jumble: jumble, wornNow: wornNow, planMove: planMove, homeTo: homeTo, outing: outing, moreFollows: moreFollows, twins: twins, tugged: tugged, decideLeave: decideLeave, worth: worth, shapeOf: shapeOf, dirty: dirty, closetAsk: closetAsk, makeCloset: makeCloset, addCloset: addCloset, guessWear: guessWear, deedsOf: deedsOf, openShop: openShop, readShop: readShop, shopAsk: shopAsk, shopNow: shopNow, thingsText: thingsText, wearOut: wearOut, readClim: readClim, setClim: setClim, weather: weather, degAt: degAt, feltAt: feltAt, easeDeg: easeDeg, exposure: exposure, climFacts: climFacts, feelClim: feelClim, climNow: climNow, splitWear: splitWear, splitKit: splitKit, inviteOf: inviteOf, absentOf: absentOf, readSpots: readSpots, setSpots: setSpots, presenceAt: presenceAt, castOf: castOf, presenceFacts: presenceFacts, suspects: suspects, parsePresence: parsePresence, pullOf: pullOf, whoWhere: whoWhere, spotNote: spotNote, openingRules: openingRules, tellOpening: tellOpening, finish: finish, othersTask: othersTask, vow: vow, handed: handed, isCash: isCash, dropEnglish: dropEnglish, FILES: FILES, sayChange: sayChange, agendaText: departText, around: around, newDoor: newDoor, looped: looped, present: present, skillLevel: skillLevel, newSkill: newSkill, trainSkill: trainSkill, applySkills: applySkills, paysFor: paysFor, promised: promised, liveBody: liveBody, formShift: formShift, formNotes: formNotes, newForm: newForm, room: room, hadIt: hadIt, takesOff: takesOff, dropOwn: dropOwn, justPut: justPut, readDest: readDest, pays: pays, starts: starts, traitsOf: traitsOf, traitList: traitList, askedTraits: askedTraits, describeTraits: describeTraits, addSecrets: addSecrets, dropSecret: dropSecret, readPurse: readPurse, setPurse: setPurse, purseText: purseText, purseNote: purseNote, purseAsk: purseAsk, moneyPrompt: moneyPrompt, parseMoney: parseMoney, sumIn: sumIn, feelPurse: feelPurse, jobWord: jobWord, called: called, pickShow: pickShow, nextFact: nextFact, inScene: inScene, readMap: readMap, setMap: setMap, mapText: mapText, mapAsk: mapAsk, placeNamed: placeNamed, travel: travel, agenda: agenda, nextText: nextText, keepRounds: keepRounds, spansIn: spansIn, minsIn: minsIn, toFile: toFile, readKit: readKit, setKit: setKit, kitText: kitText, lookText: lookText, allure: allure, charm: charm, movesFrom: movesFrom, moveThing: moveThing, prepSteps: prepSteps, prepSentence: prepSentence, prepMinutes: prepMinutes, weight: weight, kitAsk: kitAsk, keepKit: keepKit, thingsPrompt: thingsPrompt, dropRepeat: dropRepeat, kitPrompt: kitPrompt,  fromFile: fromFile, tie: tie, tieWord: tieWord, meet: meet, newName: newName, readWho: readWho, peopleQuestions: peopleQuestions, folkOf: folkOf, LIVES: LIVES, TRAITS: TRAITS, fill: fill, sheet: sheet, newGame: newGame, mood: mood, lineValue: lineValue, getLine: getLine, addLine: addLine, parseUnderstanding: parseUnderstanding, understandPrompt: understandPrompt, decide: decide, tellPrompt: tellPrompt, cleanStory: cleanStory, questionsFor: questionsFor, worn: worn, parseReading: parseReading, judge: judge, apply: apply, guess: guess, guessChoices: guessChoices, traitHint: traitHint, readFollow: readFollow, followText: followText, startFollow: startFollow, setStance: setStance, followQuestions: followQuestions, followPrompt: followPrompt, parseProposal: parseProposal, guessCrave: guessCrave, openingPrompt: openingPrompt, autoRun: autoRun, readSouls: readSouls, setSouls: setSouls, soulText: soulText, soulChoices: soulChoices, soulGuess: soulGuess, soulAsk: soulAsk, openClue: openClue, goesOnly: goesOnly, sameWords: sameWords, chatting: chatting, readPasts: readPasts, setPasts: setPasts, pastText: pastText, pastNotes: pastNotes, keepShared: keepShared, talked: talked, meetAsk: meetAsk, parseMeets: parseMeets, applyMeets: applyMeets, softRound: softRound, taleText: taleText, stay: stay, hoursIn: hoursIn, gapsIn: gapsIn, fillGaps: fillGaps, miscast: miscast, recast: recast, refrains: refrains, speaks: speaks, kinIn: kinIn, withKin: withKin, knownOf: knownOf, learnPasts: learnPasts, whoPrompt: whoPrompt, LATEST: LATEST, birthLook: birthLook, spoken: spoken, nowOnly: nowOnly, renewPrompt: renewPrompt, readRenewal: readRenewal, applyRenewal: applyRenewal, needsMore: needsMore, playerPrompt: playerPrompt, readLife: readLife, lifePrompts: lifePrompts, PARTS: PARTS, wholeStory: wholeStory, when: when, parseThings: parseThings, thingsPrompt: thingsPrompt, tally: tally, report: report, game: function() { return game; }};
