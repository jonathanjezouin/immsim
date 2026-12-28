"use strict";
FILES.listes = "3.20.0";
// ───── Les listes de traits du joueur, et le fichier qui garde tout ─────
// Une liste a un nom et des traits. Le jeu y tire au sort un trait caché, pour le héros ou pour quelqu'un de sa vie.
var LISTS = [], LISTKEY = SAVE + "listes", MAXL = 30, LONG = 60;
// Ce qui vient de la mémoire du navigateur ou d'un fichier est relu comme une saisie.
function cleanLists(x) {
  var seen = {};
  return (Array.isArray(x) ? x : []).map(function(l) { return l && typeof l.name === "string" && Array.isArray(l.traits) ? {name: short(l.name.replace(/[|*#@~{}[\]<>]/g, " "), 40), traits: traitList(l.traits.filter(function(t) { return typeof t === "string"; }).join("\n"), LONG)} : null; })
    .filter(function(l) { var k = l && norm(l.name); if(!k || !l.traits.length || seen["_" + k]) return false; return seen["_" + k] = true; }).slice(0, MAXL);
}
function loadLists() { try { LISTS = cleanLists(JSON.parse(localStorage.getItem(LISTKEY) || "[]")); } catch(e) { console.error(e); } }
function saveLists() { try { localStorage.setItem(LISTKEY, JSON.stringify(LISTS)); return true; } catch(e) { console.error(e); return false; } }
function listAt(name) { return LISTS.findIndex(function(l) { return norm(l.name) === norm(name); }); }
// old : le nom de la liste qu'on corrige ; vide pour une nouvelle. Rend ce qui empêche, ou rien.
function putList(name, text, old) {
  var made = cleanLists([{name: name || "", traits: [text || ""]}])[0], at = old ? listAt(old) : -1, twin = listAt(name);
  if(!norm(name)) return "Donne un nom à cette liste.";
  if(!made) return "Écris au moins un trait.";
  if(twin >= 0 && twin !== at) return "Une liste porte déjà ce nom.";
  if(at < 0 && LISTS.length >= MAXL) return MAXL + " listes au plus. Supprimes-en une d'abord.";
  if(at < 0) LISTS.push(made); else LISTS[at] = made; return "";
}
function sameList(a, b) { return a.traits.map(bareTrait).sort().join("|") === b.traits.map(bareTrait).sort().join("|"); }
// Les listes d'un fichier s'ajoutent aux tiennes. Une liste du même nom reste celle d'ici, sauf si tu acceptes de la remplacer.
function mergeLists(more, replace) { var n = 0; more.forEach(function(l) { var i = listAt(l.name); if(i < 0) { if(LISTS.length < MAXL) { LISTS.push(l); n++; } } else if(replace && !sameList(LISTS[i], l)) { LISTS[i] = l; n++; } }); return n; }
// Un trait tiré de la liste pour quelqu'un : personne ne dit lequel, le héros le découvrira à des signes.
function addHidden(g, name, names) {
  var s = g.souls[name]; if(!s) throw new Error("le caractère de " + name + " n'est pas encore décrit");
  if(!names.length) throw new Error("cette liste est vide");
  if(s.traits.filter(function(t) { return !t.shame; }).length >= MAXSOUL) throw new Error(name + " a déjà assez de traits");
  var had = s.traits.map(function(t) { return bareTrait(t.name); }), free = names.filter(function(x) { return had.indexOf(bareTrait(x)) < 0; }); if(!free.length) throw new Error(name + " a déjà tout ce qui est dans cette liste");
  var t = {name: few(free, 1)[0], shame: false, known: false, mark: Number(odds({1: 45, 2: 37, 3: 18}))}; t.pool = few(names.filter(function(x) { return x !== t.name; }), 8);
  s.traits.push(t); delete s.choices; g.last = null; return t;
}
// Toutes les vies, toutes les parties et toutes les listes, dans un seul fichier.
function toAll() {
  return JSON.stringify({jeu: "parties", version: VERSION, listes: LISTS, parties: LIVES.filter(function(x) { return x.id !== "essai"; }).map(function(x) {
    var g = game && !game.blank && game.life === x.id ? game : load(x.id); if(g) return JSON.parse(toFile(g, true)); return x.source ? {vie: {id: x.id, source: x.source, opening: x.opening}, partie: null} : null;
  }).filter(Boolean)});
}
// Rend ce que le fichier contient, vérifié, sans rien changer : {lists, rows: [{life, game}], bad}
function fromAll(text) {
  var x, bad = 0, seen = {}; try { x = JSON.parse(text); } catch(e) { x = null; } if(!x || x.jeu !== "parties" || !Array.isArray(x.parties)) throw new Error("ce n'est pas un fichier de parties");
  var rows = x.parties.map(function(y) {
    try {
      var row; if(y.partie) row = fromFile(JSON.stringify({jeu: "partie", vie: y.vie, partie: y.partie}));
      else { var id = String(y.vie.id), made = readLife(id, String(y.vie.source), String(y.vie.opening || "")); if(!/^[a-z0-9]{1,30}$/i.test(id) || made.missing.length) throw new Error("fiche incomplète"); row = {life: made.life, game: null}; }
      if(seen[row.life.id]) return null; seen[row.life.id] = true; return row;
    } catch(e) { console.error(e); bad++; return null; }
  }).filter(Boolean);
  return {lists: cleanLists(x.listes), rows: rows, bad: bad};
}
// Ce qui est déjà ici sous une autre forme, et que le fichier remplacerait.
function clashes(all) {
  return {games: all.rows.filter(function(r) { var g = r.game && (game && !game.blank && game.life === r.life.id ? game : load(r.life.id)); return g && g.n && JSON.stringify(Object.assign({}, g, {last: null})) !== JSON.stringify(r.game); }), lists: all.lists.filter(function(l) { var i = listAt(l.name); return i >= 0 && !sameList(LISTS[i], l); })};
}
function restoreAll(all, replace) {
  var hit = clashes(all), keep = replace ? [] : hit.games, n = 0, failed = 0;
  all.rows.forEach(function(r) {
    var id = r.life.id; if(keep.indexOf(r) >= 0) return;
    if(!r.game && LIVES.some(function(y) { return y.id === id; })) return; // une vie pas commencée n'efface rien
    try { if(r.game) localStorage.setItem(SAVE + id, JSON.stringify(r.game)); } catch(e) { console.error(e); failed++; return; }
    if(r.life.source) LIVES = LIVES.filter(function(y) { return y.id !== id; }).concat(r.life);
    if(r.game && game && !game.blank && game.life === id) game = r.game; n++;
  });
  saveLives(); var lists = mergeLists(all.lists, replace); if(!saveLists()) failed++; return {games: n, lists: lists, failed: failed};
}
// ───── À l'écran ─────
var listOpen = null; // le nom de la liste ouverte ; "" pour une nouvelle ; null : aucune
function listsHtml() { return LISTS.map(function(l) { return "<div class='life'><div><strong>" + esc(l.name) + "</strong><small>" + esc(l.traits.join(", ")) + "</small></div><div class='row'><button type='button' data-listedit='" + esc(l.name) + "'>Modifier</button><button type='button' data-listdrop='" + esc(l.name) + "' aria-label='Supprimer la liste " + esc(l.name) + "'>Supprimer</button></div></div>"; }).join("") || "<p class='note'>Aucune liste pour l'instant.</p>"; }
function ideaChips() { return TRAITS.map(function(x) { var w = esc(x.name.replace(/~e/g, "")); return "<button type='button' data-chip='" + w + "'>+ " + w + "</button>"; }).join(""); }
function listChips() { return LISTS.length ? "<small>Tirer parmi mes listes :</small><div class='chips'>" + LISTS.map(function(l) { return "<button type='button' data-list='" + esc(l.name) + "'>" + esc(l.name) + " (" + l.traits.length + ")</button>"; }).join("") + "</div>" : ""; }
function addNames(box, names) { var had = traitList(box.value, LONG).map(bareTrait), more = names.filter(function(x) { return had.indexOf(bareTrait(x)) < 0; }); if(more.length) box.value = box.value.replace(/[\s,;]+$/, "") + (box.value.trim() ? ", " : "") + more.join(", "); }
function drawLists() {
  el("pListsIn").innerHTML = listsHtml(); el("pListBox").hidden = listOpen === null; el("pListNew").hidden = listOpen !== null;
  document.querySelectorAll(".mylists").forEach(function(x) { x.innerHTML = listChips(); });
}
function editList(name) { listOpen = name; var l = LISTS[name ? listAt(name) : -1]; el("pListName").value = l ? l.name : ""; el("pListText").value = l ? l.traits.join(", ") : ""; el("pListNote").textContent = ""; if(!el("pListIdeas").innerHTML) el("pListIdeas").innerHTML = ideaChips(); drawLists(); }
function hiddenHtml(g, name, off) {
  if(!g.souls[name]) return "<small>Pour lui donner un trait à découvrir, décris d'abord les gens avec le bouton en haut.</small>";
  if(!LISTS.length) return "<small>Pour lui donner un trait à découvrir, prépare une liste : Partie, « Mes listes de traits ».</small>";
  return "<label>Un trait à découvrir, tiré de <select data-from>" + LISTS.map(function(l) { return "<option value='" + esc(l.name) + "'>" + esc(l.name) + "</option>"; }).join("") + (LISTS.length > 1 ? "<option value=''>toutes mes listes</option>" : "") + "</select></label> <button data-hide='" + esc(name) + "'" + (off ? " disabled" : "") + ">Ajouter en secret</button>";
}
function namesFrom(name) { return name ? (LISTS[listAt(name)] || {traits: []}).traits : traitList(LISTS.map(function(l) { return l.traits.join("\n"); }).join("\n"), 999); }
