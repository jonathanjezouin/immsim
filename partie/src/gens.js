"use strict";
FILES.gens = "3.12.0";
// ───── Les gens ─────
// g.folk : ceux rencontrés en jeu ; g.ties : ce que chacun garde du héros. w va de -4 à 4 ; log : ce qui s'est passé, daté. Le héros sent où il en est, jamais un chiffre.
function folkOf(g) { return L(g).people.concat(g.folk); }
function dayOf(t) { return when(t).replace(/, [^,]*$/, ""); }
function tieWord(g, name, hero) {
  var w = (g.ties[name] || {w: 0}).w, me = hero || "", soft = /^[aeiouyh]/.test(norm(me)), of = me && (soft ? "d'" : "de ") + me, to = me && "à " + me;
  return !w ? "" : w <= -3 ? (me ? "ne pardonne pas " + to : "ne me pardonne pas") : w === -2 ? (me ? "en veut " + to : "m'en veut") : w === -1 ? (me ? "est sur ses gardes avec " + me : "est sur ses gardes avec moi") : w === 1 ? (me ? "voit " + me + " d'un meilleur œil" : "me voit d'un meilleur œil") : w === 2 ? (me ? "apprécie " + me : "m'apprécie") : (me ? "peut compter sur " + me + " et le sait" : "sait pouvoir compter sur moi");
}
// Un bien ne compte qu'une fois par demi-journée, un tort une fois toutes les deux heures : on ne gagne pas quelqu'un en répétant un geste.
function tie(g, name, w, what, always) {
  var x = g.ties[name] = g.ties[name] || {w: 0, log: []}, last = x.log.filter(function(y) { return Math.sign(y.w) === Math.sign(w); }).pop();
  if(last && !always && g.t - last.t < (w < 0 ? 2 : 10) * H) return false;
  x.w = Math.max(-4, Math.min(4, x.w + w)); x.log.push({t: g.t, w: w, what: short(what.replace(/[.\s]+$/, ""), 100)});
  while(x.log.length > 6) { var i = x.log.findIndex(function(y) { return !y.w; }); x.log.splice(Math.max(0, i), 1); }
  return true;
}
function named(name, text) { return new RegExp("(^|[^a-z0-9])" + norm(name).replace(/[^a-z0-9]+/g, "[^a-z0-9]+") + "($|[^a-z0-9])").test(norm(text)); }
// « Bruno » suffit pour « Bruno Valli », s'il est le seul à s'appeler ainsi.
var TITLES = /^(madame|monsieur|mademoiselle|docteur|professeur|maitre|mere|pere|frere|soeur|oncle|tante|dame|vieux|vieille|petite?|grande?|capitaine|sergent|patron|patronne)$/;
function byFirst(g, x, text) {
  var w = x.name.split(/\s+/), f = w[0]; if(w.length < 2 || f.length < 3 || !/^[A-ZÀ-Ý]/.test(f) || TITLES.test(norm(f)) || norm(L(g).name) === norm(f)) return false;
  return folkOf(g).filter(function(y) { return norm(y.name).split(" ")[0] === norm(f); }).length === 1 && new RegExp("(^|[^A-Za-zÀ-ÿ])" + f.replace(/[^A-Za-zÀ-ÿ-]/g, "") + "(?![A-Za-zÀ-ÿ])").test(text || "");
}
function present(g, text) { return folkOf(g).filter(function(x) { return named(x.name, text) || byFirst(g, x, text) || called(g, x, text); }).slice(0, 3); }
// « maman », « mon frère » : quelqu'un qu'on appelle par son lien, s'il est le seul à l'avoir.
var SAYKIN = {maman: "mere", papa: "pere", mamie: "grand-mere", papi: "grand-pere", tata: "tante", tonton: "oncle"}, KINWORD = /(?<![a-z-])(?:(?:grand|belle|beau|demi)-)?(?:mere|pere|soeur|frere|fils|fille|tante|oncle|mari|femme)(?![a-z-])/;
function kinOf(g, x) {
  var m = norm([x.name].concat(x.about.split(/[,;]/).slice(0, 3)).join(", ")).replace(/œ/g, "oe").replace(/\b(maman|papa|mamie|papi|tata|tonton)\b/, function(w) { return SAYKIN[w]; }).match(new RegExp("(" + KINWORD.source + ")(?: (?:de |d'|du )([a-z-]+))?"));
  return m && (!m[2] || /^(heros|heroine)$/.test(m[2]) || norm(L(g).full).split(" ").indexOf(m[2]) >= 0) ? m[1] : "";
}
function called(g, x, text) {
  var kin = kinOf(g, x); if(!kin || folkOf(g).some(function(y) { return y !== x && kinOf(g, y) === kin; })) return false;
  var said = norm(text).replace(/œ/g, "oe"), pet = Object.keys(SAYKIN).find(function(k) { return SAYKIN[k] === kin; });
  return !!pet && new RegExp("\\b" + pet + "\\b").test(said) || new RegExp("\\b(?:ma|mon|petite?|grande?) " + kin + "(?![a-z-])").test(said);
}
function peopleQuestions(g, scene, p) {
  if(p.sleep || p.wait) return [];
  var out = [], here = present(g, scene);
  here.forEach(function(x) {
    var soul = g.souls[x.name] || {};
    if(!p.only) out.push({key: "good:" + x.name, mine: true, q: "@ a-t-~il fait quelque chose de bon pour " + x.name + ", au-delà d'une politesse, d'une présence ou de son travail habituel" + (soul.ease ? ", ou ceci, qui touche beaucoup cette personne : " + soul.ease : "") + " ?"});
    if(!p.only) out.push({key: "bad:" + x.name, mine: true, q: "@ a-t-~il fait du tort à " + x.name + " (l'insulter, lui mentir et être découvert~e, le trahir, abîmer ce qui est à lui ; un refus poli ou une maladresse sans suite ne compte pas)" + (soul.hurt ? ", ou ceci, qui blesse beaucoup cette personne : " + soul.hurt : "") + " ?"});
    if(soul.hurt && p.harsh === x.name) out.push({key: "sore:" + x.name, mine: true, q: "@ a-t-~il fait ou dit à " + x.name + " une chose de ce genre : " + soul.hurt + " ?"});
    if(p.show && p.show.name === x.name) out.push({key: "shown:" + x.name, other: true, secret: true, q: "La scène laisse-t-elle voir ceci du caractère de " + x.name + ", par un de ses gestes ou une de ses paroles : " + p.show.trait + " ?"});
  });
  if(here.length || p.meet || /[«"“]|^\s*[—–-]\s/m.test(scene)) out.push({key: "new", other: true, q: "Quelqu'un dont la scène donne le prénom ou le nom, et qui n'est pas dans cette liste (" + folkOf(g).map(function(x) { return x.name; }).join(", ") + "), parle-t-il ou agit-il avec @ ?"});
  return out.map(function(x) { x.q = fill(L(g), x.q); return x; });
}
// g.souls : ce qu'est chacun. traits : {name, shame, known} ; hurt, ease : ce qui le blesse, ce qui le touche ; clues : ce que le héros a remarqué, daté.
// D'un proche, le héros connaît tout sauf le trait dont il a honte. Des autres, il ne sait que ce qu'il a vu ou deviné.
var SOULKEYS = /^(caractere|apparence)$/, NATURES = ["patience", "orgueil", "humour", "jalousie", "franchise", "avarice", "timidité", "générosité", "rancune", "curiosité", "lâcheté", "tendresse"];
var SHAMES = ["peur de ne pas suffire", "jalousie d'un proche", "peur d'être seul", "besoin d'être admiré", "honte de ses origines", "peur de vieillir", "envie de tout quitter", "peur du conflit"];
var KIN = /\b(s(oe|œ)ur|frere|jum(eau|elle)|mere|pere|parents?|fils|fille|enfant|grand|tante|oncle|cousine?|epou(x|se)|mari|femme|compagn(on|e)|conjointe?|fiancee?|ami|amie|confidente?|colocataire)\b/;
function readSouls(text) {
  var out = {};
  dropOwn(text || "").replace(/[*#@~{}[\]<>]/g, "").split("\n").forEach(function(l) {
    var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:\s*(.+)$/), k = m && norm(m[1]); if(!m || !SOULKEYS.test(k)) return;
    var c = m[2].split("|").map(function(x) { return x.trim().replace(/\s*\.$/, ""); }).filter(Boolean), none = function(x) { return !x || /^(rien|aucune?|neant|non)\b/.test(norm(x)); }, name = c.shift(); if(!name || !c.length) return;
    var x = out[name] = out[name] || {}, take = function(re) { var i = c.findIndex(function(y) { return re.test(norm(y)); }); return i < 0 ? "" : short(c.splice(i, 1)[0].replace(/^[^:]{0,25}:\s*/, ""), 110); };
    if(k === "apparence") {
      var poise = norm(take(/^presence\b|^(effacee?|forte)$/) || take(/^ordinaire$/)), looks = norm(take(/^(beaute|charme)\b|^(ingrate?|ordinaire|agreable|frappante?|belle?|beau)$/));
      x.poise = /effac/.test(poise) ? "effacée" : /fort/.test(poise) ? "forte" : "ordinaire"; x.beauty = /ingrat/.test(looks) ? "ingrate" : /frappant|^belle?$|^beau$/.test(looks) ? "frappante" : /agreabl/.test(looks) ? "agréable" : "ordinaire";
      x.look = short(c[0] || "", 90); x.style = short((c[1] || "").replace(/^(s'habille|tenue)[^:]{0,20}:\s*/i, ""), 90);
    } else {
      var hid = c.some(function(y) { return /^(cache|honte|trait honteux)\b[^:]*:/.test(norm(y)); }), labels = {hurt: c.some(function(y) { return /^blesse\w*\b[^:]*:/.test(norm(y)); }), ease: c.some(function(y) { return /^touche\w*\b[^:]*:/.test(norm(y)); })}; x.shame = take(/^(cache|honte|trait honteux)\b[^:]*:/).toLowerCase(); x.hurt = take(/^blesse\w*\b[^:]*:/); x.ease = take(/^touche\w*\b[^:]*:/); ["shame", "hurt", "ease"].forEach(function(y) { if(none(x[y])) x[y] = ""; });
      var tie = c.findIndex(function(y) { return /^(proche|connaissance|peu connue?)\b/.test(norm(y)); }); if(tie >= 0) x.close = /^proche/.test(norm(c.splice(tie, 1)[0]));
      x.traits = (c[0] || "").replace(/^traits?\s*:\s*/i, "").split(/[,;\/]| et /).map(function(y) { return short(y.trim().toLowerCase(), 40); }).filter(function(y) { return y && !none(y); }).slice(0, 4);
      // L'IA oublie parfois les étiquettes : après les traits viennent ce qui blesse, puis ce qui touche.
      var bare = c.slice(1); if(!hid && !labels.hurt && !labels.ease && bare.length >= 3) { var sh = bare.shift(); x.shame = none(sh) ? "" : short(sh.toLowerCase(), 110); } ["hurt", "ease"].forEach(function(y) { if(!labels[y] && bare.length) { var z = bare.shift(); x[y] = none(z) ? "" : short(z, 110); } });
    }
  });
  return out;
}
// manual : écrit par le joueur, donc connu de lui ; « ? » garde ce que l'on ignore encore.
function setSouls(g, made, manual) {
  var n = 0;
  Object.keys(made).forEach(function(k) {
    var p = folkOf(g).find(function(x) { return norm(x.name) === norm(k); }) || folkOf(g).find(function(x) { return named(x.name, k) || named(k, x.name); }), x = made[k]; if(!p) return;
    var old = g.souls[p.name] || {look: "", style: "", poise: "ordinaire", beauty: "ordinaire", close: false, traits: [], hurt: "", ease: "", clues: [], locked: false}, s = g.souls[p.name] = Object.assign({}, old); n++;
    if(x.poise) { s.look = x.look; s.style = x.style; s.poise = x.poise; s.beauty = /\b(\d|1[0-7]) ans\b/.test(p.about) ? "ordinaire" : x.beauty; }
    if(!x.traits) return;
    s.close = (p.met === undefined || !!p.mine) && (!!x.close || (x.close === false ? /(^|, ?)(sa |son )?(petite? |grande? |demi-)?(s(oe|œ)ur|frere|mere|pere|epouse|epoux|mari|femme|compagn(on|e))( d[eu'][^,]*)?(,|$)/ : KIN).test(norm(p.about).split(" ; ")[0].split(",").slice(0, 3).join(",")));
    var dark = old.traits.filter(function(t) { return !t.known && !t.shame; }), veil = old.traits.find(function(t) { return t.shame; });
    s.traits = x.traits.map(function(t) { if(t === "?") return dark.shift(); var was = old.traits.find(function(y) { return !y.shame && norm(y.name) === norm(t); }); return was ? Object.assign({}, was, {known: was.known || !!manual || s.close}) : {name: t, shame: false, known: !!manual || s.close}; }).filter(Boolean);
    if(x.shame === "?") { if(veil) s.traits.push(veil); } else if(x.shame && !s.traits.some(function(t) { return norm(t.name) === norm(x.shame); })) s.traits.push(veil && norm(veil.name) === norm(x.shame) ? veil : {name: x.shame, shame: true, known: !!manual});
    s.hurt = x.hurt === "?" ? old.hurt : x.hurt; s.ease = x.ease === "?" ? old.ease : x.ease;
    s.clues = old.clues.filter(function(y) { return s.traits.some(function(t) { return t.name === y.trait; }); }); delete s.choices;
  });
  return n;
}
function readable(s) { return s.close || s.traits.some(function(t) { return t.known; }); } // assez connu pour savoir ce qui le blesse ou le touche
function soulText(g, all) {
  return folkOf(g).filter(function(p) { return g.souls[p.name]; }).map(function(p) {
    var s = g.souls[p.name], open = s.traits.filter(function(t) { return !t.shame; }), veil = s.traits.find(function(t) { return t.shame; }), see = all || readable(s);
    return "APPARENCE : " + [p.name, s.look || "rien", s.style || "rien", "présence " + s.poise, "beauté " + s.beauty].join(" | ") + "\nCARACTÈRE : " + [p.name, s.close ? "proche" : "connaissance", open.map(function(t) { return all || t.known ? t.name : "?"; }).join(", ") || "rien", "cache : " + (all ? (veil ? veil.name : "rien") : veil && veil.known ? veil.name : "?"), "blessé par : " + (see ? s.hurt || "rien" : "?"), "touché par : " + (see ? s.ease || "rien" : "?")].join(" | ");
  }).join("\n");
}
function soulLook(s) { return [s.look, s.style, s.poise === "ordinaire" ? "" : "présence " + s.poise, s.beauty === "ordinaire" ? "" : "beauté " + s.beauty].filter(Boolean).join(" ; "); }
// Ce qu'en lit l'IA. Le conteur sait tout ; les autres lectures n'ont que ce que le héros sait.
function soulNote(g, name, teller) {
  var s = g.souls[name]; if(!s) return "";
  var known = s.traits.filter(function(t) { return t.known; }), dark = s.traits.filter(function(t) { return !t.known; }), tell = function(k, v) { return v ? " " + k + " : " + v + "." : ""; };
  return tell("Apparence", soulLook(s)) + tell("Caractère", known.map(function(t) { return t.name + (t.shame ? " (en a honte)" : ""); }).join(", ")) + (teller || readable(s) ? tell("Blessé par ceci", s.hurt) + tell("Touché par ceci", s.ease) : "")
    + (teller && dark.length ? tell("Caractère que le héros n'a pas compris, à jouer sans jamais le nommer", dark.map(function(t) { return t.name + (t.shame ? " (en a honte et le cache)" : ""); }).join(", ")) : "");
}
function soulAsk(life, people, about) {
  return "Tu prépares un récit de vie. Décris le caractère et l'apparence de chaque personne qui entoure le héros : des gens ordinaires, tous différents, ni parfaits ni méchants.\n\n" + (about || life.source || "").split("\n").filter(function(l) { return !/^(CONSTATS?|GÊNE|PLAISIR|EXCLURE|ÉVÈNEMENT|VÊTEMENT|RANGÉ|SOIN|GOÛT|MARQUE|MEUBLES|OBJET|ENDROIT|HABITUEL|FOULE)/.test(l); }).join("\n")
    + "\n\nReste fidèle à ce qui est déjà dit de chacun. Les traits sont des noms, comme patience, orgueil ou humour, jamais des adjectifs. Personne n'a les mêmes traits qu'un autre. Pour une personne de moins de dix-huit ans, la beauté est ordinaire.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n" + soulLines(people.map(function(p) { return p.name; }));
}
function soulLines(names) {
  return names.map(function(n, i) { return "CARACTÈRE : " + n + " | proche (le héros connaît bien cette personne) ou connaissance | trois traits de caractère, dont un défaut, séparés par des virgules | cache : " + (i % 3 !== 1 ? "un trait dont cette personne a honte et que le héros ignore, ordinaire et crédible, en 1 à 3 mots" : "rien") + " | blessé par : ce que le héros pourrait lui faire ou lui dire, et qui blesse cette personne plus qu'une autre, à l'infinitif | touché par : ce que le héros pourrait faire, et qui touche cette personne plus qu'une autre, à l'infinitif\nAPPARENCE : " + n + " | silhouette et un détail du visage, en peu de mots | sa façon de s'habiller, en peu de mots | présence effacée, ordinaire ou forte | beauté ingrate, ordinaire, agréable ou frappante"; }).join("\n");
}
async function makeSouls(life, people, about) {
  for(var i = 0; i < 2; i++) { var raw = (await ask(soulAsk(life, people.slice(0, 8), about))).replace(/[*#@~{}[\]<>]/g, "").split("\n").filter(function(l) { var m = l.match(/^[\s\-•\d.)]*([A-Za-zÀ-ÿ]+)\s*:/); return m && SOULKEYS.test(norm(m[1])); }).map(function(l) { return l.replace(/^[\s\-•\d.)]*/, "").trim(); }).join("\n"), made = readSouls(raw); if(Object.keys(made).filter(function(k) { return made[k].traits && made[k].traits.length; }).length >= Math.min(2, people.length)) return raw; }
  throw new Error("aucune ligne lisible");
}
// Un trait inconnu se laisse voir de temps en temps ; celui dont on a honte, plus rarement, sauf si le héros cherche à savoir.
var PRYING = /\b(cach\w*|secrets?|avou\w*|la verite|mens|mentir|qu'est-ce (que tu as|qui ne va pas|qui se passe)|dis-moi tout)\b/;
// Qui était là à la fin de la dernière scène : pas ceux dont on parle, ni ceux qu'on a quittés.
function around(g) {
  var last = g.story.filter(function(x) { return !x.me; }).slice(-1)[0], t = last ? norm(last.text) : ""; if(!t || /\bje (reste|suis|me retrouve) (de nouveau |enfin )?seule?\b|\bme voila seule?\b/.test(t.slice(-500))) return [];
  return present(g, last.text).filter(function(x) {
    if((g.afar || []).indexOf(x.name) >= 0) return false;
    var all = t.split(new RegExp("(?<![a-z0-9])" + norm(x.name).split(" ")[0].replace(/[^a-z0-9-]/g, "") + "(?![a-z0-9])")); if(all.length < 2) return true; // « mon frère », sans son prénom
    return all.slice(0, -1).some(function(y) { return !/(?:\b(?:a|de|chez|pour|par|sans|vers|quitte|laisse|contre|envers|avec|que|comme) |\bd'|\bqu')$/.test(y); });
  });
}
// « Je sors de chez Samuel » : il n'est plus là.
function leaves(x, text) { return new RegExp("\\b(?:sors|pars|quitte|reviens|viens|laisse|m'eloigne)\\b (?:de )?(?:chez )?" + norm(x.name).split(" ")[0].replace(/[^a-z0-9-]/g, "") + "(?![a-z0-9])").test(norm(text)); }
function pickShow(g, p) {
  if(p.wait || p.sleep || p.only || p.harsh) return null; // blessé, on ne montre pas son meilleur côté
  var duty = g.duties.find(function(d) { return d.id === p.duty; }), last = g.story.filter(function(x) { return !x.me; }).slice(-1)[0], near = present(g, [p.said, p.stake].join(" ")).filter(function(x) { return !leaves(x, p.said || ""); }), pry = PRYING.test(norm(p.said));
  if(!near.length && duty) near = present(g, duty.what);
  // Personne n'est nommé : on continue avec la dernière personne de la scène d'avant.
  if(!near.length && !p.trip && last) near = around(g).sort(function(a, b) { return norm(last.text).lastIndexOf(norm(b.name)) - norm(last.text).lastIndexOf(norm(a.name)); }).slice(0, 1);
  for(var x of near) {
    var dark = ((g.souls[x.name] || {}).traits || []).filter(function(t) { return !t.known; }); if(!dark.length) continue;
    var last2 = (g.souls[x.name].clues.slice(-1)[0] || {}).trait, veil = dark.find(function(y) { return y.shame; }), t = pry && veil || dark.find(function(y) { return y.name === last2; }) || dark.find(function(y) { return !y.shame; }) || dark[0]; // on creuse d'abord ce qu'on a commencé à voir
    if(rnd() < (t.shame ? (pry ? 0.75 : 0.25) : 0.65)) return {name: x.name, trait: t.name, shame: t.shame};
  }
  return null;
}
function openClue(g, name) { var s = g.souls[name], c = s && s.clues.slice(-1)[0], t = c && s.traits.find(function(y) { return y.name === c.trait; }); return t && !t.known ? c : null; }
function soulChoices(g, name) {
  var s = g.souls[name], c = openClue(g, name); if(!c) return [];
  if(!s.choices || s.choices.indexOf(c.trait) < 0) {
    // Les fausses réponses sont du même genre que la vraie : une honte parmi des hontes.
    var veil = s.traits.some(function(t) { return t.shame && t.name === c.trait; }), mine = s.traits.map(function(t) { return norm(t.name); }), pool = (veil ? SHAMES : Object.keys(g.souls).reduce(function(all, k) { return all.concat(g.souls[k].traits.filter(function(t) { return !t.shame; }).map(function(t) { return t.name; })); }, []).concat(NATURES)).filter(function(t, i, all) { return mine.indexOf(norm(t)) < 0 && all.findIndex(function(y) { return norm(y) === norm(t); }) === i; });
    s.choices = few(pool, 3); s.choices.splice(die(4) - 1, 0, c.trait);
  }
  return s.choices;
}
function learn(g, name, trait) { var s = g.souls[name], t = s.traits.find(function(y) { return y.name === trait; }); t.known = true; s.locked = false; delete s.choices; addLine(g, {key: "learn:" + name, what: (t.shame ? "Je sais ce que cache " : "Je comprends mieux ") + name, w: 3, life: "fade"}); }
function soulGuess(g, name, pick) {
  var s = g.souls[name], c = openClue(g, name); if(!c || s.locked) return false;
  if(pick !== c.trait) { s.locked = true; return false; }
  learn(g, name, c.trait); return true;
}
// Le nom d'une personne nouvelle : il est dans la scène, avec une majuscule, et ce n'est ni un proche déjà connu ni « Papa ».
function newName(g, who, scene) {
  var n = (who || "").replace(/\(.*$|[*"«»]/g, "").split(/[,;/]/)[0].trim();
  if(!/^[A-ZÀ-ÝŒ]/.test(n) || n.length > 30 || scene.indexOf(n) < 0 || isHero(g, n)) return "";
  if(/^(le|la|un|une|mon|ma|son|sa) [a-zà-ÿœ]/.test(n.charAt(0).toLowerCase() + n.slice(1)) || /^(papa|maman|pere|mere|grand|mamie|papi|tonton|tata|oncle|tante|monsieur|madame|mademoiselle|docteur|personne|aucune?|un|une|le|la|les|l'|il|elle|on|quelqu)( ?$|'| (homme|femme|inconnue?|voix|enfant|mere|pere)\b|-(pere|mere)$)/.test(norm(n))) return "";
  var words = norm(n).split(/[^a-z0-9]+/).filter(function(w) { return w.length > 2; });
  return !words.length || folkOf(g).some(function(x) { return norm(x.name).split(/[^a-z0-9]+/).some(function(w) { return w.length > 2 && words.indexOf(w) >= 0; }); }) ? "" : n;
}
function whoPrompt(g, scene, name) {
  return "Lis la scène, puis présente " + name + ", que " + L(g).name + " vient de rencontrer (« je » dans la scène).\n\nLIEU ET MONDE : " + g.place + ". " + L(g).talk + "\n\nSCÈNE :\n" + scene + "\n\nÉcris seulement ces trois lignes, en français, sans rien d'autre :\nQUI : âge approximatif, ce que cette personne fait dans la vie, ce qu'elle veut, en moins de trente mots, sans dire son caractère\n" + soulLines([name]) + "\nLes traits sont des noms, comme patience ou orgueil. Reste fidèle à la scène ; ce qu'elle ne dit pas, choisis-le ordinaire et crédible.";
}
function readWho(raw, name) {
  var lines = dropEnglish(raw || "").replace(/[*#@~{}[\]|]/g, "").split("\n").map(function(x) { return x.trim(); }).filter(Boolean), m = lines.find(function(x) { return /^qui\s*:/i.test(x); }) || lines[0] || "";
  return short(m.replace(/^qui\s*:\s*/i, "").replace(new RegExp("^" + name.replace(/[^A-Za-zÀ-ÿ ]/g, ".") + "\\s*[,:]?\\s*"), "").replace(/^est (un |une )?/, "").replace(/\.$/, ""), 220);
}
function meet(g, name, about) {
  if(!name || folkOf(g).some(function(x) { return norm(x.name) === norm(name); })) return false;
  // Au-delà de douze, on perd de vue la rencontre qui a le moins compté.
  if(g.folk.length >= 12) { var worth = function(x) { var y = g.ties[x.name]; return y ? Math.abs(y.w) * 10 + y.log.length : 0; }; dropFolk(g, g.folk.slice().sort(function(a, b) { return worth(a) - worth(b); })[0].name); }
  g.folk.push({name: name, about: about || "rencontre récente", met: g.t}); g.metAt = g.t; if(g.spots && g.map && !g.map.road) g.spots[name] = {live: "", home: "", at: herePlace(g).home ? [] : [{where: g.map.here, days: null, span: null}]}; return true;
}
function dropFolk(g, name) { g.folk = g.folk.filter(function(x) { return x.name !== name; }); delete g.ties[name]; delete g.bonds[name]; delete g.souls[name]; if(g.spots) delete g.spots[name]; }
// kept, lost : les attentes tenues ou manquées pendant ce tour. Ce qui porte le nom de quelqu'un le concerne.
function applyPeople(g, p, got, say, kept, lost, born, met) {
  var yes = function(k) { return got[k] && got[k].ok === "oui"; }, note = function(name, w, what, always) { if(tie(g, name, w, what, always) && w) say("souvenir, " + name + " : " + (w > 0 ? "+" : "") + w + ", " + what); };
  if(met && meet(g, met.name, met.about) && (setSouls(g, readSouls(met.raw)), true)) say("rencontre : " + met.name + ", " + met.about);
  var failed = /^(raté|désastre|impossible)$/.test(p.result), act = p.stake + (failed ? " (raté)" : "");
  folkOf(g).forEach(function(x) {
    if(p.absent === x.name) return; // un geste dans le vide ne touche personne
    var n = x.name, about = function(k) { return named(n, p.stake || "") ? act : "« " + got[k].quote + " »"; };
    // Ce qui touche au plus sensible, ou veut faire mal, compte à chaque fois.
    var sore = yes("sore:" + n), struck = p.harsh === n && !p.wait && !p.cut; if(struck || sore) { var from = ["sore:" + n, "bad:" + n, "hurt"].find(yes); return note(n, sore || born === n ? -2 : -1, from ? about(from) : act, true); }
    if(born === n) return note(n, p.roll && failed ? -1 : -2, about("hurt"));
    if(yes("line:hurt:" + n) && !p.harsh) return;
    if(yes("bad:" + n) || yes("hurt") && personName(g, got.hurt.who) === n) return note(n, -1, about(yes("bad:" + n) ? "bad:" + n : "hurt"));
    var gone = lost.find(function(d) { return named(n, d.what) || byFirst(g, x, d.what); }), done = kept.find(function(d) { return named(n, d.what) || byFirst(g, x, d.what); });
    if(gone) return note(n, -1, "manqué : " + gone.what);
    if(done) return note(n, 1, done.what);
    if(!failed && yes("good:" + n)) return note(n, 1, about("good:" + n));
    if(yes("kind") && personName(g, got.kind.who) === n) note(n, 0, "« " + got.kind.quote + " »");
  });
  var seen = p.show && yes("shown:" + p.show.name) && g.souls[p.show.name], trait = seen && seen.traits.find(function(t) { return t.name === p.show.trait && !t.known; });
  if(trait) {
    seen.clues = seen.clues.concat({trait: trait.name, text: short(got["shown:" + p.show.name].quote, 140), t: g.t}).slice(-8); seen.locked = false; say("indice, " + p.show.name + " : " + seen.clues.slice(-1)[0].text);
    if(seen.clues.filter(function(c) { return c.trait === trait.name; }).length >= 3) { learn(g, p.show.name, trait.name); say("compris, " + p.show.name + " : " + trait.name); } // à force de fréquenter quelqu'un
  }
  // Une petite froideur passe avec les jours ; une vraie rancune, non.
  if(p.sleep) Object.keys(g.ties).forEach(function(n) { var x = g.ties[n], last = x.log.length ? x.log[x.log.length - 1].t : g.t; if(x.w < 0 && x.w > -3 && g.t - Math.max(last, x.eased || -Infinity) >= 3 * DAY) { x.w++; x.eased = g.t; } });
}
