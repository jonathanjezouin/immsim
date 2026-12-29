"use strict";
FILES.suivis = "4.0.0";
// ───── Les suivis : une habitude, un besoin, une humeur, un regard sur soi ─────
// Un suivi n'est que des données, écrites par le joueur ou proposées par l'IA : les règles ne savent pas de quoi il s'agit.
// name ; levels : quatre degrés ; act : ce que fait le héros quand il cède, ou rien ; up, down : ce qui aggrave, ce qui apaise ; pace : heures pour monter seul d'un degré, 0 jamais.
// stance : ignore, assume ou fight ; hidden : le héros le cache. En jeu : level, t (dernier degré), last (dernier acte), since (début de la lutte), told (qui le sait).
var STANCES = {ignore: "je laisse faire", assume: "je l'assume", fight: "je lutte contre"}, MAXF = 5,
  WEIGHS = {ignore: [0, 3, 7, 12], assume: [0, 3, 3, 7], fight: [0, 3, 7, 12]}, // ce que chaque degré pèse, selon la position
  HIDING = "Le cacher : −3 tant que cela dure. Si quelqu'un le découvre : −7. Si je le dis moi-même : +3, et je n'ai plus à le cacher.";
var FOLLOW = ["DEGRÉS : quatre mots ou groupes de mots séparés par des virgules, du plus calme au plus fort ; le premier est tranquille, sans gêne", "CÈDE : ce que fait le héros quand il cède, à l'infinitif, ou rien ; ajoute « malgré soi » si c'est le corps qui le fait sans qu'on le décide, comme pleurer, rougir ou trembler", "AGGRAVE : une ou deux choses courantes qui l'aggravent", "APAISE : une ou deux choses courantes qui l'apaisent, sans céder",
  "RYTHME : nombre d'heures pour monter seul d'un degré si c'est un besoin qui revient, sinon jamais", "POSITION : ignore, assume ou lutte ; ajoute cache si le héros le cache"];
var FIELDS = {degre: "degres", cede: "acte", aggrave: "monte", apaise: "baisse"};
var FOLLOWRULES = "L'entretien, le ménage ou les réparations d'un lieu ne sont jamais un suivi : le jeu tient déjà l'état des lieux ; un besoin de propreté, lui, peut en être un. Un suivi change d'un jour à l'autre et se voit dans une scène. S'il touche à l'apparence ou au corps, les degrés disent le regard du héros sur lui-même, la ligne CÈDE dit rien, et rien ne parle de chiffres, de poids à perdre ou de nourriture. Ce que le joueur dit aimer ou apprécier, il l'assume et ne le cache pas.";
var SELF = /[\s,;(«"]*malgr[ée] (?:soi|lui|elle|moi)(?:-même)?[\s»")]*/i;
// Un mot, ou la phrase du joueur recopiée : « je veux arrêter » dit qu'on lutte, « en cachette » qu'on le cache.
function stanceSaid(s) {
  var n = norm(s); if(/^(ignore|assume|lutte|cache)/.test(n) && n.length < 60) return n;
  return (/\b(arreter|lutt\w*|resist\w*|combat\w*|m'en sortir|me debarrasser|en finir|n'arrive pas|ne plus)\b/.test(n) ? "lutte" : /\bassum/.test(n) ? "assume" : "ignore") + (/\b(cachette|cache\w*|secret|en douce|personne ne sait)\b/.test(n) ? ", cache" : "");
}
// Une phrase dit souvent plusieurs choses qui travaillent : la première est dans la fiche, on demande les autres à part.
async function moreFollows(phrase, have) {
  if(!phrase) return "";
  var raw = await ask("Un joueur décrit sa vie en une phrase. Trouve ce qui le travaille au quotidien et qu'il dit lui-même : une habitude, un besoin, une difficulté avec les autres, une humeur, un regard sur soi. N'invente rien qui ne soit pas dans la phrase. " + FOLLOWRULES + "\n\nPHRASE : " + phrase + "\nDÉJÀ NOTÉ, à ne pas reprendre : " + (have.join(" ; ") || "rien") + "\n\nÉcris une ligne par autre chose trouvée, deux au plus, en français, sur ce modèle, sans rien d'autre. S'il n'y en a pas, écris : rien\nSUIVI : la chose, en 1 à 5 mots | degrés : quatre mots séparés par des virgules, du plus calme au plus fort | acte : ce qu'il fait quand cela le dépasse, à l'infinitif, ou rien | monte : une ou deux choses courantes | baisse : une ou deux choses courantes | rythme : jamais, ou un nombre d'heures | position : un seul mot, ignore, assume ou lutte, puis cache s'il le cache");
  return raw.split("\n").filter(function(l) { return /^[\s\-•*]*suivi\s*:/i.test(l); }).map(function(l) { return readFollow(l.replace(/^[\s\-•*]+/, "")); }).filter(function(f) { return f && f.whole && !have.some(function(h) { return placeWords(h).some(function(w) { return w.length > 3 && placeWords(f.name).indexOf(w) >= 0; }); }); }).slice(0, 2).map(function(f) { return "SUIVI : " + followText(f); }).join("\n");
}
function readFollow(text, hero) {
  var f = {}, none = function(x) { return !x || /^(rien|aucune?|jamais|non)\b/.test(norm(x)); };
  var loose = [];
  (text || "").replace(/^\s*suivi\s*:\s*/i, "").replace(/[*#@~{}[\]]/g, "").split(/[|\n]/).map(function(c) { return c.trim().replace(/\s*\.$/, ""); }).filter(Boolean).forEach(function(c, i) {
    var m = c.match(/^([A-Za-zÀ-ÿ]+)\s*:\s*(.*)$/), k = m ? norm(m[1]) : "", n = norm(c);
    k = FIELDS[k] || k;
    if(/^(degres|acte|monte|baisse|rythme|position|depart)$/.test(k)) f[k] = m[2].trim();
    else if(i === 0) f.name = c.replace(/^nom\s*:\s*/i, "");
    // Sans étiquette, une case se reconnaît à son contenu.
    else if(!f.degres && c.split(/[,;/]/).length === 4) f.degres = c;
    else if(/^(\d+ ?(h|heures?|jours?)|jamais)$/.test(n)) f.rythme = c;
    else if(/^(ignore|assume|lutte|cache)\b/.test(n)) f.position = c;
    else if(/^[0-3]$/.test(n)) f.depart = c;
    else loose.push(c);
  });
  if(hero && loose.length && f.acte) f.name = norm(f.name) && norm(f.name).split(" ").every(function(w) { return norm(hero).split(" ").indexOf(w) >= 0; }) ? loose.shift() : f.name;
  ["acte", loose.length === 2 ? "baisse" : "monte", "baisse"].forEach(function(k, i) { if(!f[k] && loose[i]) f[k] = loose[i]; });
  // L'IA met parfois le nom du héros à la place de la chose suivie.
  var isName = hero && norm(f.name).split(" ").every(function(w) { return norm(hero).split(" ").indexOf(w) >= 0; });
  if(isName) f.name = "ce que je ressens";
  if(none(f.name)) return null;
  var levels = (f.degres || "").split(/\s*[,;/]\s*/).filter(Boolean), n = Number(((f.rythme || "").match(/\d+/) || [0])[0]), where = stanceSaid(f.position);
  if(/jour/.test(norm(f.rythme))) n *= 24;
  return {name: short(f.name.charAt(0).toLowerCase() + f.name.slice(1), 50), levels: levels.length === 4 ? levels.map(function(x) { return short(x, 40); }) : ["tranquille", "présent", "pressant", "envahissant"],
    act: none(f.acte) ? "" : short(f.acte.replace(SELF, ""), 80), reflex: !none(f.acte) && SELF.test(f.acte) && !WILLED.test(norm(f.acte)), up: none(f.monte) ? "" : short(f.monte, 140), down: none(f.baisse) ? "" : short(f.baisse, 140), pace: n ? Math.max(1, Math.min(240, n)) : 0,
    stance: /lutt/.test(where) ? "fight" : /assum/.test(where) ? "assume" : "ignore", hidden: /cach/.test(where), level: Math.min(3, Number(((f.depart || "").match(/\d/) || [1])[0])),
    whole: !(isName && f.name === "ce que je ressens") && levels.length === 4 && !(none(f.acte) && none(f.monte))};
}
function followText(f) {
  return f.name + " | degrés : " + f.levels.join(", ") + " | acte : " + (f.act ? f.act + (f.reflex ? ", malgré soi" : "") : "rien") + " | monte : " + (f.up || "rien") + " | baisse : " + (f.down || "rien") + " | rythme : " + (f.pace ? f.pace + " heures" : "jamais") + " | position : " + {ignore: "ignore", assume: "assume", fight: "lutte"}[f.stance] + (f.hidden ? ", cache" : "");
}
function startFollow(g, f) {
  if(g.follows.length >= MAXF) return null;
  g.ids = (g.ids || 0) + 1;
  f = Object.assign({}, f, {id: "s" + g.ids, t: g.t, last: g.t, since: g.t, proud: 0, told: ""});
  g.follows.push(f); showFollow(g, f);
  return f;
}
function stopFollow(g, f) { ["f:", "hide:", "shame:", "proud:", "relief:", "will:"].forEach(function(k) { dropLine(g, k + f.id); }); delete g.hidden["f:" + f.id]; g.follows = g.follows.filter(function(x) { return x.id !== f.id; }); }
// Les mots changent, le vécu reste.
function changeFollow(g, f, next) { ["name", "levels", "act", "reflex", "up", "down", "pace"].forEach(function(k) { f[k] = next[k]; }); setStance(g, f, next.stance, next.hidden); }
function showFollow(g, f) {
  var w = WEIGHS[f.stance][f.level];
  if(w) addLine(g, {key: "f:" + f.id, what: f.name + " : " + f.levels[f.level], w: -w, life: "hold"}); else dropLine(g, "f:" + f.id);
  if(f.hidden) { g.hidden["f:" + f.id] = "personne ne sait ceci de " + L(g).name + " : " + f.name; if(!getLine(g, "hide:" + f.id)) addLine(g, {key: "hide:" + f.id, what: "Je le cache : " + f.name, w: -3, life: "hold", fixed: true}); }
  else { delete g.hidden["f:" + f.id]; dropLine(g, "hide:" + f.id); }
}
function setStance(g, f, to, hidden) {
  if(to === "fight" && f.stance !== "fight") { f.since = f.last = g.t; f.proud = 0; f.told = ""; }
  if(to === "assume" && f.stance === "fight") {
    // S'accepter soulage, mais pas au plus fort de la crise, et pas à répétition.
    var shame = getLine(g, "shame:" + f.id);
    if(f.level < 2 && !(f.peace && g.t - f.peace < 7 * DAY)) { f.peace = g.t; dropLine(g, "shame:" + f.id); addLine(g, {key: "relief:" + f.id, what: "Je cesse de lutter contre moi : " + f.name, w: 7, life: "fade"}); }
    else if(shame) shame.w = notch(shame.w, -1);
  }
  f.stance = to; if(hidden !== undefined) f.hidden = hidden;
  showFollow(g, f);
}
// Ce que chaque position change vraiment, avec les chiffres du jeu.
function stanceEffects(g, f, to) {
  var w = WEIGHS[to], out = ["Pèse " + (to === "assume" ? "moins" : "") + " sur mon moral : " + [1, 2, 3].map(function(i) { return f.levels[i] + " −" + w[i]; }).join(", ") + "."], each = function(k) { return Math.max(1, Math.round(f.pace * k)) + " h"; };
  out[0] = out[0].replace("  ", " ");
  if(f.pace) out.push(to === "fight" ? "L'envie monte plus vite au début, toutes les " + each(0.7) + " pendant trois jours, puis toutes les " + each(1.5) + ", puis toutes les " + each(3) + " après une semaine." : "L'envie monte d'un degré toutes les " + each(1) + ".");
  if(to === "assume" && f.up) out.push("Une fois sur deux, ce qui le fait monter me laisse tranquille.");
  if(f.act) out.push(to === "fight" ? "Céder soulage (+3), mais fait honte : −3 le premier jour, −7 ensuite, −12 après trois jours tenus." : "Céder soulage (+3) et ne fait pas honte" + (f.hidden ? ", sauf si mon corps lâche sans prévenir (−3)" : "") + ".");
  else if(f.up) out.push(to === "fight" ? "Quand cela monte, j'ai honte : " + (f.hidden ? "−7" : "−3") + "." : f.hidden ? "Quand cela monte, j'ai honte (−3), parce que je le cache." : "Quand cela monte, je n'ai pas honte.");
  if(to === "fight" && f.act) out.push("Chaque jour tenu rend fier : +3, puis +7 à partir du troisième.", "Au plus haut (" + f.levels[3] + "), je peux craquer sans le vouloir.", "Après " + fightDays(f) + " jours de lutte, c'est fini : cela disparaît (+7). Une rechute efface la moitié du chemin." + (f.stance === "fight" ? " Il me reste " + Math.max(1, Math.ceil(fightDays(f) - (g.t - f.since) / DAY)) + " jours." : ""));
  else out.push("Cela ne disparaît pas tout seul.");
  if(to === "assume" && f.stance === "fight" && f.level < 2) out.push("Cesser de lutter soulage tout de suite (+7), une fois par semaine au plus.");
  return out;
}
// Un besoin qui revient vite est une dépendance plus forte : il faut plus de jours tenus pour en sortir.
function fightDays(f) { return !f.pace ? 14 : f.pace <= 4 ? 28 : f.pace <= 24 ? 14 : 7; }
// La lutte est plus dure les trois premiers jours, puis l'envie revient de moins en moins vite.
function paceOf(f, t) { var d = (t - f.since) / DAY; return f.pace * H * (f.stance !== "fight" ? 1 : d < 3 ? 0.7 : d < 7 ? 1.5 : 3); }
function followNote(f) { return f.name + " (" + f.levels[f.level] + (f.stance === "fight" ? " ; lutte contre" : f.stance === "assume" ? " ; l'assume" : "") + (f.hidden ? " ; le cache" : "") + ")"; }
function followQuestions(g) {
  var out = [];
  g.follows.forEach(function(f) {
    var k = "f:" + f.id + ":";
    if(f.act) out.push({key: k + "act", q: "@ a-t-~il vraiment fait ceci : " + f.act + " ?", mine: true});
    if(f.up && f.level < 3) out.push({key: k + "up", q: "S'est-il passé, pour @, quelque chose de ce genre : " + f.up + " ? Il faut que ~il le vive vraiment ; un détail du décor, une image ou le même mot dans un autre sens ne suffit pas."});
    if(f.down && f.level > 0) out.push({key: k + "down", q: "S'est-il passé, pour @, quelque chose de ce genre : " + f.down + " ? Il faut que ~il le vive vraiment ; un détail du décor, une image ou le même mot dans un autre sens ne suffit pas."});
    if(f.hidden) out.push({key: k + "seen", sure: true, q: "Quelqu'un d'autre que @ a-t-il dit ou montré clairement qu'il sait maintenant ceci de @ : " + f.name + " (un regard, un doute ou une question ne suffit pas) ?"});
    else if(f.stance === "fight" && !f.told) out.push({key: k + "told", mine: true, q: "@ a-t-~il dit à quelqu'un qu'~il lutte contre ceci : " + f.name + " ?"});
  });
  return out.map(function(x) { x.q = fill(L(g), x.q); return x; });
}
function days(ms) { var d = Math.floor(ms / DAY); return d < 1 ? "" : d === 1 ? "un jour" : d + " jours"; }
// Deux lignes parlent-elles de la même chose ? « Je fume en cachette » et « l'envie de fumer ».
function rootsOf(s) { return (norm(s).match(/[a-z]{4,}/g) || []).map(function(w) { return w.slice(0, 4); }).filter(function(w) { return !/^(envi|beso|cach|secr|pour|avec|dans|plus|quan|ceci|cela|pers|sait|tout|chez|sans|etre|avoi|fair|fait|peur|prob|igno)$/.test(w); }); }
function sameMatter(a, b) { var w = rootsOf(b); return rootsOf(a).some(function(x) { return w.indexOf(x) >= 0; }); }
// Un secret appris ne reste pas caché dans un suivi, et l'inverse.
function unveil(g, line, who, say) { g.follows.forEach(function(f) { if(!f.hidden || !sameMatter(line.what, f.name + " " + f.act)) return; f.hidden = false; f.told = who || "quelqu'un"; showFollow(g, f); say("ne se cache plus : " + f.name); }); }
function unveilLine(g, f, who, say) { var l = getLine(g, "secret"); if(l && who && named(who, (g.hidden.secret || "") + " " + (l.q || "")) && sameMatter(l.what, f.name + " " + f.act)) { dropLine(g, "secret"); say("fini : " + l.what); effect(g, l.then); } }
// Le joueur écrit lui-même l'acte : inutile que la lecture cite ses mots.
function saidAct(f, text) { var a = rootsOf(f.act).slice(0, 2); return a.length > 0 && bareSaid(text).split(/[.!?;\n]+/).some(function(s) { var w = rootsOf(s); return will(s) && !/\b(envie|resiste|retiens|refuse|evite)\b/.test(s) && a.every(function(x) { return w.indexOf(x) >= 0; }); }); }
// L'acte se fait sous les yeux de quelqu'un : la même phrase du récit, ou les deux suivantes, montre cette personne.
function witness(g, f, p, text, told) {
  var a = rootsOf(f.act), list = phrases(told || ""), i = list.findIndex(function(s) { var w = rootsOf(s); return a.slice(-1).every(function(x) { return w.indexOf(x) >= 0; }); }); if(!a.length || i < 0) return "";
  var x = folkOf(g).find(function(y) { return (g.afar || []).indexOf(y.name) < 0 && list.slice(i, i + 3).some(function(s) { return !AFAR.test(norm(s)) && (named(y.name, s) || byFirst(g, y, s)) && /\b(regard\w*|fix\w*|fige\w*|vo(it|ient)|yeux|dit|demande|s'arrete|recule|observe\w*|sursaute|sourcils?|exclame|murmure|sourire|bouche)\b/.test(norm(s)); }); }); return x ? x.name : "";
}
// Ce qui réveille un suivi doit toucher le héros, pas les murs ; et sa propre demande n'est pas une demande qu'on lui fait.
function touches(g, a, scene) {
  if(!a) return true; var q = norm(a.quote).replace(/^[\s.,;:!?«»"—–-]+|[\s.,;:!?«»"]+$/g, ""), f = q.length > 5 && phrases(scene).find(function(x) { return norm(x).indexOf(q) >= 0; }); if(!f) return true;
  if(isHero(g, a.who) && /\?\s*$/.test(f)) return false;
  return /\b(je|me|moi|mon|ma|mes)\b|\b[jm]'/.test(norm(f).replace(/’/g, "'")) || /[«»"“”]|^\s*[—–]/.test(f) || present(g, f).length > 0;
}
function applyFollows(g, text, p, got, say, told) {
  var yes = function(k) { return !!got[k] && got[k].ok === "oui"; };
  if(p.stance) { var aim = g.follows.find(function(f) { return f.id === p.stance.id; }); if(aim) { setStance(g, aim, p.stance.to || aim.stance, p.stance.hide === undefined ? aim.hidden : p.stance.hide); say("position : " + followNote(aim)); } }
  g.follows.slice().forEach(function(f) {
    var k = "f:" + f.id + ":", was = f.level, fell = p.yields === f.id && !(p.burst && (got[k + "act"] ? got[k + "act"].ok === "non" : !!told && rootsOf(f.act).length > 0 && !rootsOf(f.act).some(function(x) { return rootsOf(told).indexOf(x) >= 0; }))), acted = !!f.act && (fell || yes(k + "act") && (quoteFound(got[k + "act"].quote, text) || p.resist !== f.id && saidAct(f, text)) && !(g.t - f.last < 30 * M && f.level === 0));
    if(p.resist === f.id && p.will && !fell && !acted) { addLine(g, {key: "will:" + f.id, what: "J'ai tenu bon : " + f.name, w: f.level === 3 ? 7 : 3, life: "fade"}); say("a tenu bon : " + f.name); f.level--; f.t = g.t; } // une envie à qui l'on résiste finit par passer
    if(acted) {
      var held = g.t - f.last;
      if(f.level > 0) addLine(g, {key: "relief:" + f.id, what: "Un soulagement : " + f.act, w: 3, life: "fade"});
      if(p.burst && fell) { f.burst = g.t; if(f.stance === "fight" || f.hidden) addLine(g, {key: "shame:" + f.id, what: "Mon corps m'a trahi~e : " + f.act, w: -3, life: "fade"}); say("le corps a lâché"); }
      else if(f.stance === "fight" && held >= H) {
        var w = held < DAY ? -3 : held < 3 * DAY ? -7 : -12;
        addLine(g, {key: "shame:" + f.id, what: "J'ai honte d'avoir cédé" + (days(held) ? " après " + days(held) : "") + " : " + f.act, w: f.told ? notch(w, 1) : w, life: "fade"}); say("honte");
        f.since = g.t - (g.t - f.since) / 2; // une rechute n'efface que la moitié du chemin
      }
      var eye = f.hidden && !yes(k + "seen") && witness(g, f, p, text, told); if(eye) { f.hidden = false; f.told = eye; addLine(g, {key: "seen:" + f.id, what: eye + " l'a vu : " + f.name, w: -7, life: "fade"}); say("découvert par " + eye + " : " + f.name); unveilLine(g, f, eye, say); }
      dropLine(g, "proud:" + f.id); f.proud = 0; f.level = 0; f.t = f.last = g.t; say("cédé : " + f.act);
    } else {
      var up = yes(k + "up") && touches(g, got[k + "up"], text + "\n" + (told || "")) && !(f.upAt && g.t - f.upAt < H) && !(f.stance === "assume" && p.shrug), move = (up || fell ? 1 : 0) - (yes(k + "down") ? 1 : 0);
      if(up) f.upAt = g.t;
      // Sans acte où céder, c'est le regard des autres ou le sien qui fait honte, et seulement à qui lutte ou se cache.
      if(up && !f.act && (f.stance === "fight" || f.hidden)) addLine(g, {key: "shame:" + f.id, what: "J'ai honte : " + f.name, w: f.stance === "fight" && f.hidden ? -7 : -3, life: "fade"});
      if(f.pace) {
        var pace = paceOf(f, g.t), top = p.sleep ? Math.max(2, f.level) : 3;
        while(g.t - f.t >= pace) { f.t += pace; if(f.level < top) f.level++; }
        if(move < 0) f.t = g.t;
      } else if(p.sleep && p.to - p.from >= 3 * H && p.shrug) move--;
      f.level = Math.max(0, Math.min(3, f.level + move));
      var n = Math.floor((g.t - f.last) / DAY);
      if(f.act && f.stance === "fight" && n > f.proud) { f.proud = n; addLine(g, {key: "proud:" + f.id, what: "Je tiens depuis " + days(n * DAY) + " : " + f.name, w: n < 3 ? 3 : 7, life: "fade"}); say("tient depuis " + days(n * DAY)); }
    }
    if(yes(k + "seen")) {
      var a = got[k + "seen"], own = quoteFound(a.quote, text); f.hidden = false; f.told = personName(g, a.who) || "quelqu'un";
      unveilLine(g, f, f.told, say); addLine(g, {key: "seen:" + f.id, what: (own ? "Je l'ai dit : " : "On l'a découvert : ") + f.name, w: own ? 3 : -7, life: "fade"}); say((own ? "avoué : " : "découvert : ") + f.name);
    }
    if(yes(k + "told")) { f.told = "quelqu'un"; addLine(g, {key: "seen:" + f.id, what: "J'ai dit que je luttais : " + f.name, w: 3, life: "fade"}); say("dit : lutte contre " + f.name); }
    if(f.act && f.stance === "fight" && g.t - f.since >= fightDays(f) * DAY) { stopFollow(g, f); addLine(g, {key: "free:" + f.id, what: "Je n'y pense plus : " + f.name, w: 7, life: "fade"}); say("passé : " + f.name); return; }
    if(f.level !== was) say(f.name + " : " + f.levels[f.level]);
    showFollow(g, f);
  });
}

// Une habitude naît sans prévenir : le jeu compte en silence, puis quelque chose manque, sans nom.
function sameHabit(a, b) { var w = norm(b).match(/[a-z]{4,}/g) || []; return norm(a) === norm(b) || (norm(a).match(/[a-z]{4,}/g) || []).some(function(x) { return w.indexOf(x) >= 0; }); }
var DECOYS = ["voir quelqu'un", "dormir", "bouger", "être seul~e", "manger", "qu'on te remarque"];
function applyHabits(g, p, say) {
  var c = g.crave;
  if(p.habit && !p.sleep && !/\b(mang|dorm|repas|somm|sieste|repos)/.test(norm(p.habit)) && !/^(raté|désastre|impossible)$/.test(p.result) && !g.follows.some(function(f) { return sameHabit(p.habit, f.name + " " + f.act); })) {
    var h = g.habits.find(function(x) { return sameHabit(x.name, p.habit); });
    if(!h) g.habits.push(h = {name: p.habit, n: 0, last: g.t - DAY, need: p.need});
    if(g.t - h.last >= 3 * H) h.n++;
    h.last = g.t;
    if(c && c.name === h.name) { dropLine(g, "crave"); c.locked = false; }
  }
  g.habits.forEach(function(h) { while(g.t - h.last >= 3 * DAY && h.n > 0) { h.n--; h.last += 3 * DAY; } });
  g.habits = g.habits.filter(function(h) { return h.n > 0; });
  if(c && !g.habits.some(function(h) { return h.name === c.name; })) { g.crave = null; dropLine(g, "crave"); }
  var ripe = !getLine(g, "crave") && g.follows.length < MAXF && g.habits.find(function(h) { return h.n >= h.need && g.t - h.last >= 8 * H; });
  if(!ripe) return;
  if(!g.crave || g.crave.name !== ripe.name) { var list = few(DECOYS, 3); list.splice(Math.floor(rnd() * 4), 0, ripe.name); g.crave = {name: ripe.name, choices: list, locked: false}; }
  addLine(g, {key: "crave", unnamed: true, what: "Quelque chose me manque", w: -3, life: "hold"}); say("manque sans nom");
}
function guessCrave(g, name) {
  if(!g.crave || g.crave.locked) return false;
  if(name !== g.crave.name) { g.crave.locked = true; return false; }
  return true;
}
function followPrompt(g, want) {
  return "Dans un récit de vie, le joueur est la conscience du héros. Il veut que le jeu tienne compte de ceci, chez le héros : « " + want + " ».\n\n" + sheet(g) + "\n\nFIN DU RÉCIT :\n" + storyTail(g, 3000)
    + "\n\nRéponds en français, sans rien d'autre, sous une de ces trois formes.\n\nSi cela monte ou baisse d'un jour à l'autre, ces huit lignes :\nSUIVI : la chose à suivre, en 1 à 5 mots, vue par le héros ; jamais son nom à lui\n" + FOLLOW.join("\n") + "\nDÉPART : degré actuel d'après le récit, de 0 à 3\n\nSi c'est seulement une façon d'être, une seule ligne :\nTRAIT : un ou deux mots\n\nSeulement si c'est trop vague pour se voir dans une scène, une seule ligne :\nPRÉCISER : une question courte au joueur\n\n"
    + FOLLOWRULES + " Garde les mots du joueur et ce qu'il précise. Un trait qui entraîne un besoin est un suivi.";
}
function parseProposal(raw) {
  var m = dropOwn(raw || "").replace(/\*/g, "").match(/^\s*(SUIVI|TRAIT|PR[ÉE]CISER)\s*:\s*(.+)$/im), after = m ? dropOwn(raw).replace(/\*/g, "").slice(m.index + m[0].length).split(/\n\s*(?=(?:SUIVI|TRAIT|PR[ÉE]CISER)\s*:)/i)[0] : "", kind = m ? norm(m[1]) : "";
  if(kind === "suivi") { var f = readFollow(m[2] + "\n" + after); return f ? {follow: f} : {}; }
  return kind === "trait" ? {trait: short(m[2].replace(/\.$/, "").toLowerCase(), 40)} : kind === "preciser" ? {question: short(m[2], 200)} : {};
}
async function proposeFollow(g, want) { for(var i = 0; i < 2; i++) { var x = parseProposal(await ask(followPrompt(g, want))); if(x.follow ? x.follow.whole || i : x.trait || x.question) return x; } throw new Error("l'IA n'a pas su le décrire"); }

// ───── La vie qui continue ─────
// Un geste qui demande des mains et une décision ne se fait pas « tout seul ».
var WILLED = /^(re)?(allum|fum|boi|mang|achet|prendr|appel|ecri|jou|aval|vol|devor|grignot|vapot|envoy|command)/;
var ANGLES = ["une personne à qui le héros a fait du bien ou du mal, et qui en attend quelque chose", "une chose manquée, ratée ou laissée en plan, qui se rappelle à lui", "un geste reçu, auquel il faudrait répondre", "un objet reçu, donné, abîmé ou de l'argent dépensé, qui crée une petite gêne", "sa place dans son métier, ou de l'argent dû ou attendu", "sa tenue, ses affaires ou l'état de son chez-soi, qui pose un petit problème pratique", "ce que quelqu'un a vu ou entendu, et dont il parle maintenant", "une chose dite ou cachée, qui oblige à s'expliquer", "une rancune ou une confiance entre le héros et une de ces personnes, qui se montre dans une demande"];
// Au réveil, ou quand plus rien n'attend le héros, l'IA lit ce qu'il a vécu et écrit la suite : des ennuis qui en découlent, un pas de plus vers le but.
// g.goal : les pas faits ; g.need : combien il en faut, le joueur ne le sait pas ; g.memory : ce qui a changé depuis le début ; g.bonds : ce que chacun pense maintenant.
function aimOf(g) { return g.aim || L(g).aim; }
function pending(g) { return g.duties.filter(function(d) { return !d.body && !d.promise && d.id !== "care"; }); }
function needsMore(g, p) {
  if(g.t - g.renewed < 10 * H) return false;
  return g.late || p.sleep && p.to - p.from >= 3 * H || pending(g).filter(function(d) { return !d.round; }).length < 2;
}
function goalReady(g) { return !g.won && g.goal >= g.need; }
function renewPrompt(g) {
  var body = L(g).body, hurt = body && g.body.g > 1 && !g.body.known;
  var wants = [hurt ? ["une occasion de montrer " + body.of + " à quelqu'un qui sait soigner (" + body.expert + "), parce qu'un proche a remarqué que cela empire", "avant J+1 HH:MM", "nettement"] : ["une conséquence de ce qui vient d'être vécu, partie de ceci : " + pick(ANGLES), "avant J+1 HH:MM", "nettement"], [!trades(g).length ? "une obligation ordinaire de son métier ou de son foyer, qui tombe mal" : tradeDay(g, midnight(g.t) + DAY).length && rnd() < 0.5 ? "une obligation précise de son " + (tradeOf(g.job) === "study" ? "année d'études" : "métier") + ", autre que ses heures ordinaires, qui tombe mal" : "une obligation de son foyer ou envers un proche, rien de professionnel ni de scolaire, qui tombe mal", "à J+1 HH:MM exactement si l'heure est stricte, ou vers J+1 HH:MM si elle est souple", "nettement"]];
  // Rien de prévu au-delà de deux jours : la vie s'annonce aussi de plus loin.
  if(!g.duties.some(function(d) { return !d.body && !d.round && d.at && d.at > g.t + 60 * H; })) { var later = 3 + die(3); wants.push([pick(["une invitation ou une sortie avec une de ces personnes", "une démarche ou un soin ordinaire, pris à l'avance", "un évènement attendu, dans sa famille ou parmi ses amis", "une chose à lui, prévue depuis longtemps, qui fait envie"]), "vers J+" + later + " HH:MM", "un peu"]); }
  if(!g.won && !g.duties.some(function(d) { return d.goal; })) wants.push(goalReady(g) ? ["le dernier pas, celui qui accomplit son but", "à J+2 HH:MM exactement, effort, vers le but", "beaucoup"] : ["un petit pas concret vers son but, qui suit les précédents sans l'accomplir", "avant J+3 HH:MM, vers le but", "nettement"]);
  // L'app choisit de qui parler : ceux avec qui il vient de se passer quelque chose.
  var moved = Object.keys(g.ties).map(function(n) { return {n: n, k: g.ties[n].log.filter(function(x) { return x.t > g.renewed; }).reduce(function(a, x) { return a + 1 + 2 * Math.abs(x.w); }, 0)}; }).filter(function(x) { return x.k; }).sort(function(a, b) { return b.k - a.k; }).slice(0, 2);
  var links = moved.length ? moved.map(function(x) { return "LIEN : " + x.n + " | ce que " + x.n + " pense maintenant du héros, et pourquoi, en une phrase"; }) : ["LIEN : le nom d'une de ces personnes, celle dont l'avis a le plus changé" + (g.bonded ? ", mais pas " + g.bonded : "") + " | ce qu'elle pense maintenant du héros, et pourquoi"];
  var someone = g.t - g.metAt > 40 * H && rnd() < 0.5 ? "quelqu'un que le héros ne connaît pas encore, avec son prénom et ce qu'il est," : "quelqu'un d'autre";
  return "Tu prépares la suite d'un récit de vie dont le joueur est la conscience du héros. Lis ce qui a été vécu, puis écris ce qui l'attend maintenant.\n\n" + sheet(g, true)
    + weekNote(g) + "\n\nMAINTENANT : " + when(g.t) + ", " + g.place + ". J+0 est aujourd'hui. " + daysAhead(g.t, 7) + "\nCE QUI PÈSE OU PORTE : " + openLines(g).join(" ; ") + ".\nDERNIERS ÉVÈNEMENTS : " + g.past.join(" ; ") + ".\nDÉJÀ PRÉVU, à ne pas répéter : " + (pending(g).map(dutyText).concat(g.sites ? g.sites.gear.filter(function(y) { return y.coming; }).map(function(y) { return "quelqu'un vient réparer ou remplacer ceci, " + when(y.coming.t) + " : " + y.what; }) : []).join(" ; ") || "rien")
    + (g.map ? ".\nENDROITS : " + fill(L(g), placeList(g)) : "") + ".\nDÉJÀ FAIT, à ne pas redemander : " + ((g.done || []).join(" ; ") || "rien") + ".\nPAS DÉJÀ FAITS VERS LE BUT : " + (g.steps.join(" ; ") || "aucun") + ".\n\nFIN DU RÉCIT :\n" + storyTail(g, 6000)
    + "\n\nPars toujours de ce qui a vraiment été vécu : quelqu'un de blessé, une promesse, de l'argent dépensé, une chose manquée, une bonté reçue. Des ennuis ordinaires ; aucun drame spectaculaire. N'invente aucun objet perdu ni aucun passage du héros que le récit ne montre pas. Ne décide rien à la place du héros. Chacun agit de là où il vit : qui habite loin appelle ou écrit, qui habite ailleurs ne vient qu'à une heure normale. " + (mood(g) < 35 ? "Le héros est à bout : une de ces attentes est une main tendue ou un moment qui peut le relever, et rien ne l'accable davantage. " : "") + "Chaque attente commence par un verbe à l'infinitif et tient en quelques mots." + TASKRULE + (trades(g).length ? PRORULE + " Ne redis pas ses heures ordinaires de travail ou de cours." : "") + " Remplace HH:MM par une heure qui convient à ses journées, quand le héros est libre.\n\nÉcris seulement ces lignes, en français, avec leur clé en majuscules et leurs barres verticales, sans rien d'autre :\n"
    + wants.map(function(x) { return "ATTENTE : " + x[0] + " | " + x[1] + " | ce que le héros se dira s'il le manque, à la première personne, comme « J'ai oublié sa lettre » | " + x[2] + (g.map ? " | où : le nom d'un de ces endroits, ou un nouveau avec ses minutes de chez lui, comme marché, 15 min ; rien si l'endroit ne compte pas" : ""); }).join("\n")
    + "\nÉVÈNEMENT : J+" + (rnd() < 0.5 ? 0 : 1) + " " + (10 + die(9)) + ":00 | ce que " + someone + " fait à cette heure, à cause de ce qui a été vécu, si la chance sourit au héros | ce que cette personne fait sinon | ce qui pèsera alors au héros, à la première personne\n" + links.concat(talked(g).map(function(n) { return "SOUVENIR : " + n + " | le fait le plus précis vécu ou dit entre " + n + " et le héros depuis " + when(g.renewed) + ", en une phrase, sans dire ce que chacun en pense"; })).join("\n") + "\nMÉMOIRE : ce qui s'est passé d'important depuis " + when(g.renewed) + ", en deux ou trois phrases courtes, à la première personne et au passé : qui a fait quoi à qui, ce qui a changé. Rien qui soit déjà dit dans DEPUIS LE DÉBUT ou dans la fiche"
    + (g.spots ? "\nHABITE : le nom d'une de ces personnes | avec le héros, tout près, même ville ou loin | où. Seulement si le récit montre qu'elle a changé de logement, sinon aucune ligne HABITE" : "");
}
// Une fiche provisoire, datée d'aujourd'hui, lit les mêmes lignes que la création d'une vie.
// « Madame Morel parle au voisinage » : ce que fait quelqu'un d'autre n'est pas une tâche du héros.
function othersTask(g, what) {
  var n = norm(what); if(/^(madame|monsieur|mademoiselle|mme|m\.|il|elle|ils|elles|quelqu'un|on) /.test(n)) return true;
  return folkOf(g).some(function(x) { var f = norm(x.name); return n.indexOf(f + " ") === 0 || x.name.indexOf(" ") > 0 && f.split(" ")[0].length > 2 && !TITLES.test(f.split(" ")[0]) && n.indexOf(f.split(" ")[0] + " ") === 0; });
}
function readRenewal(g, raw) {
  var now = new Date(g.t), temp = readLife("temp", "PRÉNOM : " + L(g).name + "\nÉPOQUE : 2001-01-10\nHEURE : " + now.getUTCHours() + ":" + String(now.getUTCMinutes()).padStart(2, "0") + "\n" + raw, "").life;
  var zero = clock(temp, temp.start.split(" ")[0] + " 0:00"), move = function(x) { return clock(temp, x) - zero + (g.t - now.getUTCHours() * H - now.getUTCMinutes() * M - (now.getUTCSeconds() * 1000 + now.getUTCMilliseconds())); };
  var line = function(k) { var m = dropOwn(raw).replace(/\*/g, "").match(new RegExp("^\\s*" + k + "\\s*:\\s*(.+)$", "im")); return m ? m[1].trim() : ""; };
  var bonds = (dropOwn(raw).replace(/\*/g, "").match(/^\s*LIEN\s*:.+$/gim) || []).map(function(l) { var c = l.replace(/^[^:]*:\s*/, "").split("|"), who = c[1] && folkOf(g).find(function(x) { return named(x.name, c[0]); }); return who && {name: who.name, text: short(c.slice(1).join(" ").trim(), 160)}; }).filter(Boolean).slice(0, 2);
  var shared = (dropOwn(raw).replace(/\*/g, "").match(/^\s*SOUVENIR\s*:.+$/gim) || []).map(function(l) { var c = l.replace(/^[^:]*:\s*/, "").split("|"), who = c[1] && folkOf(g).find(function(x) { return named(x.name, c[0]); }); return who && !/^\s*(rien|aucun)/i.test(c[1]) && {name: who.name, text: short(c.slice(1).join(" ").trim(), 160)}; }).filter(Boolean).slice(0, 3);
  return {shared: shared, spots: readSpots(raw), duties: temp.duties.filter(function(d) { return !othersTask(g, d.what) && !chancy(d.what); }).map(function(d) { d.at = d.at ? move(d.at) : null; d.due = d.due ? move(d.due) : d.at + slack(d) * M; return d; }), events: temp.events.map(function(e) { e.at = move(e.at); return e; }), bonds: bonds, memory: short(line("M[ÉE]MOIRE").split("|")[0], 500)};
}
function alike(a, b) { var w = norm(b).match(/[a-z]{5,}/g) || [], v = norm(a).match(/[a-z]{5,}/g) || [], n = v.filter(function(y) { return w.indexOf(y) >= 0; }).length; return norm(a) === norm(b) || n > 1 && v[0] === w[0] || n > 1 && n >= Math.min(v.length, w.length) - 1; }
function applyRenewal(g, x) {
  var out = [], last = goalReady(g); x.duties = settleDuties(g, x.duties); x.events.forEach(function(e) { settleEvent(g, e); });
  x.duties.forEach(function(d) {
    if(askedAlready(g, d.what)) return void out.push("écarté, déjà demandé : " + d.what);
    // Le rendez-vous de quelqu'un qui vient réparer existe déjà : on ne garde que l'heure.
    var fixer = g.sites && g.sites.gear.find(function(y) { return y.coming && named(y.coming.who, d.what); }); if(!fixer && g.sites && g.sites.gear.some(function(y) { return y.coming && placeWords(y.what).some(function(w) { return w.length > 4 && norm(d.what).indexOf(w) >= 0; }); })) return; if(fixer) { if(d.at && d.at > g.t) fixer.coming.t = d.at; return; }
    if(!d.goal && g.duties.filter(function(y) { return !y.body && !y.round; }).length >= 9 || g.duties.some(function(y) { return alike(y.what, d.what) || y.round && y.at && d.at && Math.abs(y.at - d.at) < 30 * M; }) || !!d.at && !!g.map && g.map.rounds.some(function(y) { return y.work && (!y.days || y.days.indexOf(new Date(d.at).getUTCDay()) >= 0) && Math.abs((((d.at % DAY) + DAY) % DAY) / M - y.from) < 30; }) || !d.goal && (g.done || []).slice(-3).some(function(y) { return alike(y, d.what); }) || d.goal && g.duties.some(function(y) { return y.goal; })) return;
    g.ids = (g.ids || 0) + 1; d.id = "n" + g.ids; d.last = !!d.goal && last;
    if(d.where) { d.where = siteFor(g, d.where); if(!d.where) delete d.where; }
    g.duties.push(d); out.push("nouvelle attente : " + dutyText(d));
  });
  x.events.slice(0, 1).forEach(function(e) { if(e.at <= g.t) return; g.ids = (g.ids || 0) + 1; e.id = "n" + g.ids; if(e.no && e.no.add) e.no.add[0].key = e.id; g.news = g.news.filter(function(y) { return g.events.indexOf(y.id) < 0; }).concat(e); out.push("à venir, caché : " + e.yes.text); });
  x.bonds.forEach(function(b) { g.bonds[b.name] = b.text; g.bonded = b.name; out.push("lien, " + b.name + " : " + b.text); });
  (x.shared || []).forEach(function(b) { keepShared(g, b.name, b.text); out.push("mémoire : " + b.name + ", " + b.text); });
  if(g.spots && (x.spots || []).length && setSpots(g, x.spots, true)) out.push("présence : " + x.spots.map(function(r) { return r.who; }).filter(function(n, i, a) { return a.indexOf(n) === i; }).join(", "));
  if(x.memory) {
    var days = (g.memory ? g.memory.split("\n") : []).concat(when(g.woke === g.t && g.bedAt || g.t).replace(/, [^,]*$/, "") + " : " + x.memory);
    while(days.length > 1 && days.join("\n").length > 3500) days.shift();
    g.memory = days.join("\n"); out.push("mémoire : " + x.memory); }
  g.renewed = g.t; g.late = false;
  return out;
}
async function renew(g) {
  for(var i = 0; i < 2; i++) { var raw = await ask(renewPrompt(g)), x = readRenewal(g, raw); if(x.duties.length) return applyRenewal(g, x); }
  throw new Error("aucune attente lisible dans « " + short(raw, 300) + " »");
}
function eventsOf(g) { return L(g).events.concat(g.news); }
