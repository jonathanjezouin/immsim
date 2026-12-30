"use strict";
var FILES = {}; // chaque fichier s'annonce avec sa version : index.html signale un fichier absent ou trop vieux
FILES.base = "4.0.1";
// À changer à chaque livraison, avec une entrée en tête de docs/VERSIONS.md (un test le vérifie).
var VERSION = "4.0.1";
var M = 60000, H = 60 * M, DAY = 24 * H, SAVE = "partie3", WAIT = 90000;
var DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
var MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// ───── Les vies : des données seules. Les règles, plus bas, ne nomment personne. ─────
// @ est le prénom du héros, ~il et ~e s'accordent. « 14 9:30 » est le 14 du mois à 9 h 30.
// Ligne : key, what, w (3, 7 ou 12, signé), life (fade s'efface, grow monte, hold tient), q (question qui la ferme), then (ce que cela entraîne).
// then : drop (lignes ôtées), add (lignes ajoutées), hide (ce que les autres ignorent ; vide = plus un secret).
// Attente : due (dernier moment), ou at (rendez-vous) avec lead (minutes à garder avant) ; big = l'effort mérite de dire comment on s'y prend ; mark = compte pour plus tard.
// body : ce qui glisse dans le corps, selon l'épreuve de 0 à 3 ; expert : qui peut juger de la gravité ; needs : minutes sans lesquelles une épreuve ne compte pas. events : ce que le monde fait à son heure. truth : ce que seul le conteur sait.
var LIVES = [
{
  id: "eric", name: "Éric", full: "Éric Vasseur", who: "footballeur français à Manchester", year: 2025, month: 0, start: "14 8:10", place: "centre d'entraînement",
  about: "23 ans, ailier gauche, né à Boulogne-sur-Mer. Il a signé à Manchester United il y a douze jours, venant de Lens.",
  aim: "devenir titulaire, puis être appelé en équipe de France",
  odd: "Il répare de vieilles radios pour se calmer les mains. Il comprend la moitié de l'anglais, moins quand ça va vite.",
  talk: "À Manchester, ils parlent anglais simplement ; Inès, Kévin et la famille parlent français.",
  traits: ["perfectionniste", "susceptible", "superstitieux"], never: ["finir"],
  things: ["un téléphone fêlé, dans la poche", "des crampons neufs, raides, qui serrent les orteils mais tiennent la cheville", "d'anciens crampons recollés, souples, qui portent chance", "un manteau trop fin pour Manchester", "60 livres", "ses clés", "chez lui : une radio de 1958 démontée, neuf cartons fermés"],
  laws: ["Cacher une blessure au club est une faute.", "Manquer un entraînement ou un cours coûte une amende et se remarque."],
  people: [
    {name: "Priya", about: "kiné du club, douce et directe ; elle veut que les joueurs lui disent la vérité ; elle l'aime bien"},
    {name: "Hale", about: "entraîneur, sec, observe beaucoup ; il veut quelqu'un de fiable ; il ne sait pas encore quoi penser de lui"},
    {name: "Moore", about: "capitaine, blague vite avec un accent terrible ; il veut un vestiaire soudé ; il est curieux de lui"},
    {name: "Zielny", about: "31 ans, joue au même poste ; il veut garder sa place sans tricher ; il est poli et réservé"},
    {name: "Inès", about: "sa compagne, restée à Lille, arrive jeudi à 19 h 10 ; elle veut du temps à deux ; elle l'aime"},
    {name: "Kévin", about: "son frère aîné ; il veut 40 000 euros pour ouvrir un bar, réponse avant vendredi ; il l'aime et l'épuise"},
    {name: "Mrs Doyle", about: "74 ans, voisine de palier ; elle veut un peu de compagnie ; elle le trouve trop maigre"},
  ],
  lengths: "Un entraînement : 90. Un cours : 60.",
  nuisances: ["un vêtement encore humide colle à la peau", "le téléphone fêlé accroche le doigt", "une phrase en anglais part trop vite et il n'en attrape que la fin", "quelqu'un prononce mal son prénom", "un distributeur garde sa pièce", "une porte s'ouvre dans l'autre sens que d'habitude", "la pluie reprend"],
  pleasures: ["un rayon de soleil", "une odeur de pain grillé", "une chanson qu'il connaît passe à la radio", "un mot d'anglais compris du premier coup", "une boisson chaude entre les mains", "un vêtement sec sur la peau", "le bruit de la pluie, de l'autre côté de la vitre"],
  lines: [
    {key: "club", what: "Je joue à Manchester", w: 7, life: "hold", fixed: true},
    {key: "coat", what: "Mon manteau est trempé", w: -3, life: "fade", q: "@ a-t-il enlevé son manteau ?"},
    {key: "body", what: "Ma cheville tire", w: -3, life: "hold"},
    {key: "secret", what: "Je cache ma cheville au club", w: -3, life: "hold", sure: true, mine: true, q: "@ a-t-il dit à quelqu'un du club qu'il avait mal à la cheville ?", then: {add: [
      {key: "since", what: "Personne ne sait que j'ai attendu deux jours", w: -3, life: "hold", sure: true, mine: true, q: "@ a-t-il dit depuis quand il a mal à la cheville ?", then: {hide: {since: ""}}},
      {key: "told", what: "Je l'ai dit, pour ma cheville", w: 3, life: "fade"}]}},
  ],
  hidden: {since: "personne ne sait que @ a mal à la cheville depuis dimanche"},
  duties: [
    {id: "opp", what: "l'opposition", at: "14 9:30", lead: 10, big: true, mark: "effort", q: "@ a-t-il participé à l'opposition sur le terrain ?", miss: ["J'ai manqué l'opposition", -12]},
    {id: "kev", what: "rappeler Kévin", due: "14 12:00", q: "@ a-t-il parlé à Kévin au téléphone, ou lui a-t-il écrit ?", miss: ["Kévin attend toujours", -3]},
    {id: "ang1", what: "le cours d'anglais", at: "14 17:00", q: "@ a-t-il assisté au cours d'anglais ?", miss: ["J'ai manqué le cours d'anglais", -7]},
    {id: "e15", what: "l'entraînement", at: "15 9:30", lead: 120, big: true, mark: "effort", q: "@ a-t-il participé à l'entraînement ?", miss: ["J'ai manqué l'entraînement", -12]},
    {id: "e16", what: "l'entraînement", at: "16 9:30", lead: 120, big: true, mark: "effort", q: "@ a-t-il participé à l'entraînement ?", miss: ["J'ai manqué l'entraînement", -12]},
    {id: "ang2", what: "le cours d'anglais", at: "16 17:00", q: "@ a-t-il assisté au cours d'anglais ?", miss: ["J'ai manqué le cours d'anglais", -7]},
    {id: "ines", what: "accueillir Inès", at: "16 19:10", due: "16 19:50", lead: 30, q: "@ a-t-il retrouvé Inès à son arrivée ?", miss: ["Inès est arrivée sans moi", -12]},
    {id: "e17", what: "l'entraînement", at: "17 9:30", lead: 120, big: true, mark: "effort", q: "@ a-t-il participé à l'entraînement ?", miss: ["J'ai manqué l'entraînement", -12]},
    {id: "arg", what: "répondre à Kévin pour les 40 000 euros", due: "17 12:00", q: "@ a-t-il donné à Kévin une réponse claire pour les 40 000 euros ?", miss: ["Je n'ai pas répondu à Kévin", -7]},
    {id: "match", what: "le match", at: "18 15:00", lead: 180, big: true, mark: "effort", q: "@ a-t-il participé au match, sur le terrain ou sur le banc ?", miss: ["J'ai manqué le match", -12]},
    {id: "pere", what: "appeler mon père", due: "19 21:00", q: "@ a-t-il parlé à son père au téléphone ?", miss: ["Mon père a attendu mon appel", -7]},
  ],
  eat: "14 13:00", sleep: "14 23:30", marks: [],
  body: {
    of: "sa cheville", expert: "Priya ou un médecin", scale: "0 rien pour les jambes, 1 marche rapide ou exercice léger, 2 jeu normal, 3 jeu à fond",
    levels: [
      {p: 45, exam: "Rien d'abîmé : une raideur. Il peut jouer après un bon échauffement."},
      {p: 30, exam: "Une petite entorse. Bande serrée, il peut jouer mais sans tacle, et glace ce soir.", care: {what: "mettre de la glace ce soir", q: "@ a-t-il mis de la glace sur sa cheville ?", miss: ["J'ai oublié la glace", -3]}},
      {p: 20, exam: "Un ligament est touché. Pas de jeu pendant quatre jours, repos.", rest: 4},
      {p: 5, exam: "C'est sérieux. Il ne doit plus poser le pied, plusieurs semaines d'arrêt.", rest: 21},
    ],
    risk: [[0, 2, 5], [5, 15, 35], [15, 35, 60], [40, 70, 90]],
    calm: "Ma cheville tire", bad: "Ma cheville lance", worse: "sa cheville le trahit : une douleur vive l'oblige à ralentir", warm: "À chaud, sa cheville se fait oublier.",
    healed: {drop: ["body", "secret", "since"], hide: {since: ""}, add: [{key: "healed", what: "Ma cheville ne tire plus", w: 7, life: "fade"}]},
  },
  events: [
    {id: "team", at: "17 11:00", need: 10, plus: {effort: 2}, unless: "rest",
      yes: {text: "Hale affiche l'équipe de samedi : @ est titulaire.", add: [{key: "team", what: "Je suis titulaire samedi", w: 12, life: "fade"}]},
      no: {text: "Hale affiche l'équipe de samedi : @ est remplaçant, Zielny commence.", add: [{key: "team", what: "Je ne suis pas titulaire samedi", w: -7, life: "fade"}]},
      out: {text: "Hale affiche l'équipe de samedi : @ n'y est pas, il est blessé.", add: [{key: "team", what: "Je ne suis pas dans l'équipe de samedi", w: -7, life: "fade"}]}},
  ],
  opening: "Pluie fine, presque froide exprès. Je me gare de travers : le volant à droite, encore. En descendant, ma cheville gauche met une seconde de trop à répondre. Elle tire depuis dimanche, et je n'en ai parlé à personne. Le manteau est déjà trempé aux épaules.\n\nDans le couloir du centre d'entraînement, le tableau du jour : opposition, onze contre onze, 9 h 30. Mon prénom est écrit à gauche, côté titulaires. Celui de Zielny est en face.\n\nPriya, la kiné, sort de la salle de soins avec un café. Elle regarde mon visage, puis mes pieds.\n\n« Morning, Éric. »\n\nAu fond de ma poche, mon téléphone affiche un message de Kévin : « Rappelle avant midi. »",
},
{
  id: "anselme", name: "Anselme", full: "Anselme Vuillemin", who: "soldat français en fuite, dans le Doubs, en janvier 1917", year: 1917, month: 0, start: "16 7:10", place: "grange de Jeanne",
  about: "22 ans, sabotier avant la guerre, soldat au 152e. Il a quitté le front il y a neuf jours, à pied, et dort depuis hier dans la grange d'une ferme isolée.",
  aim: "passer en Suisse, à soixante kilomètres",
  odd: "Il taille de petites figures de bois sans s'en rendre compte. Quand il a peur, il parle trop.",
  talk: "On parle français, simplement, comme à la campagne. Aucun téléphone à la ferme, aucune voiture : on marche, on écrit, on attend.",
  traits: ["doux", "superstitieux", "bavard quand il a peur"], never: [],
  things: ["une capote de soldat au numéro arraché, chaude, mais qui le dénonce", "un pantalon de civil volé, trop court", "deux bottes, la gauche ouverte au bout", "un demi-pain", "11 francs", "un couteau", "une feuille et un crayon"],
  laws: ["Un déserteur risque le conseil de guerre, et peut être fusillé. Qui le cache risque la prison.", "Les gendarmes demandent ses papiers à tout homme jeune qu'ils ne connaissent pas.", "Tout le monde se connaît : un inconnu fait parler."],
  people: [
    {name: "Jeanne", about: "54 ans, la fermière, sèche et juste ; elle le croit en permission ; elle veut finir l'hiver et n'a plus d'homme pour le bois", truth: "elle n'a rien reçu de son fils depuis novembre et n'ose le dire à personne"},
    {name: "Paul", about: "le fils de Jeanne, au front ; ses vêtements sont encore dans l'armoire"},
    {name: "Lucie", about: "20 ans, fiancée de Paul, vient chercher des œufs le mercredi ; elle veut des nouvelles de lui"},
    {name: "Firmin", about: "oncle de Lucie, passe du tabac en Suisse avec sa charrette ; méfiant ; il demande 20 francs par homme"},
    {name: "Marchal", about: "brigadier de gendarmerie, patient, poli ; il veut faire son travail sans histoires"},
    {name: "Étienne", about: "son frère aîné, menuisier à Pontarlier ; Anselme compte sur lui", truth: "il a peur pour sa femme et ses enfants, et ne lui ouvrira pas volontiers"},
    {name: "Sa mère", about: "restée au village ; elle attend une lettre, il la lui a promise"},
  ],
  lengths: "Scier du bois : 90. Cinq kilomètres dans la neige : 120.",
  nuisances: ["la paille pique à travers la chemise", "une écharde entre dans le pouce", "le pantalon trop court laisse passer l'air aux chevilles", "une goutte tombe du toit dans le cou", "l'eau du seau a gelé", "la fumée du poêle pique les yeux", "un bouton se découd"],
  pleasures: ["une odeur de soupe", "un rayon de soleil sur la neige", "du pain encore tiède", "la chaleur du poêle dans le dos", "le bois sec qui se fend du premier coup", "un vêtement sec sur la peau", "un silence sans canon"],
  lines: [
    {key: "away", what: "Je ne suis plus au front", w: 7, life: "hold", fixed: true},
    {key: "body", what: "Mon orteil est engourdi", w: -3, life: "hold"},
    {key: "secret", what: "Jeanne me croit en permission", w: -3, life: "hold", sure: true, q: "Jeanne a-t-elle appris que @ a déserté ?", then: {hide: {flight: "seule Jeanne sait que @ a déserté"}, add: [{key: "told", what: "Je ne mens plus à Jeanne", w: 3, life: "fade"}]}},
    {key: "coat", what: "Ma capote peut me trahir", w: -3, life: "hold", mine: true, q: "@ s'est-il débarrassé de sa capote de soldat ?"},
  ],
  hidden: {flight: "personne ne sait que @ a déserté ; il a dit être en permission"},
  duties: [
    {id: "wood", what: "scier le bois de Jeanne, contre le lit et la soupe", due: "16 17:00", q: "@ a-t-il scié du bois pour Jeanne ?", miss: ["Jeanne a scié son bois sans moi", -7]},
    {id: "letter", what: "écrire à ma mère, je l'ai promis", due: "18 20:00", q: "@ a-t-il écrit à sa mère ?", miss: ["Ma mère attend toujours ma lettre", -7]},
    {id: "cart", what: "la charrette de Firmin pour la Suisse, au lavoir d'en bas, à douze kilomètres", at: "19 4:00", due: "19 4:30", lead: 360, big: true, q: "@ est-il monté dans la charrette de Firmin ?", miss: ["La charrette est partie sans moi", -7], then: {add: [{key: "cart", what: "Je roule vers la Suisse", w: 12, life: "fade"}]}},
  ],
  eat: "16 12:00", sleep: "16 22:00",
  marks: [{key: "seen", q: "Quelqu'un d'autre que Jeanne a-t-il vu @ ?", but: ["Jeanne"]}],
  body: {
    of: "son pied", expert: "Jeanne, qui a vu des pieds gelés, ou un médecin", scale: "0 au chaud ou à l'abri, 1 un moment dehors, 2 des heures dehors, 3 une nuit dehors ou les pieds mouillés",
    levels: [
      {p: 35, exam: "L'orteil est blanc et dur, mais il rougit à la chaleur. Il guérira au sec."},
      {p: 40, exam: "L'orteil commence à geler. Il faut le sécher et l'envelopper ce soir, sans le frotter.", care: {what: "sécher et envelopper mon pied ce soir", q: "@ a-t-il séché ou enveloppé son pied ?", miss: ["J'ai négligé mon pied", -3]}},
      {p: 20, exam: "L'orteil est gelé et des cloques se forment. Pas de longue marche pendant trois jours.", rest: 3},
      {p: 5, exam: "L'orteil noircit. Il faut un médecin, et vite.", rest: 14},
    ],
    needs: [0, 15, 60, 240],
    risk: [[0, 5, 20], [0, 15, 40], [5, 30, 60], [10, 50, 80]],
    calm: "Mon orteil est engourdi", bad: "Mon pied brûle à chaque pas", worse: "le froid prend son pied : chaque pas devient une brûlure",
    healed: {drop: ["body"], add: [{key: "healed", what: "Je sens de nouveau mes orteils", w: 7, life: "fade"}]},
  },
  events: [
    {id: "lucie", at: "17 9:00", yes: {text: "Lucie arrive à la ferme pour les œufs. Si @ s'y trouve sans se cacher, elle le voit."}},
    {id: "patrol", at: "17 15:00", need: 9, plus: {seen: -3},
      yes: {text: "Deux gendarmes, dont le brigadier Marchal, passent au loin sur la route, sans s'arrêter."},
      no: {text: "Le brigadier Marchal et un autre gendarme arrivent là où se trouve @. Le brigadier salue poliment et demande qui il est.", add: [{key: "patrol", what: "Les gendarmes tournent par ici", w: -7, life: "fade"}]}},
  ],
  opening: "Un coq, puis plus rien. J'écoute : pas de canon. Cela fait neuf jours, et j'écoute encore.\n\nMon haleine a gelé sur le col de la capote. La paille m'a tenu chaud partout, sauf au pied gauche, là où la botte bâille. L'orteil ne fait pas mal. Il ne fait rien du tout.\n\nLa porte de la grange racle la neige. Jeanne entre avec un bol qui fume et une scie sous le bras. Elle pose le bol sur une caisse, la scie juste à côté.\n\n« Le tas est derrière. Pour la soupe et le lit, ça ira. »\n\nElle ne repart pas tout de suite. Elle regarde ma manche, là où le numéro du régiment devrait être.\n\n« Et ta permission, elle finit quand ? »",
},
];
// Communs à toutes les vies. hit : ce qui pèse ; ease : ce qui apaise ; mine : la question porte sur un acte du héros ; total : minutes à cumuler.
var TRAITS = [
  {id: "loyal", name: "loyauté", cause: "Je ne supporte pas de cacher quelque chose aux miens.", hit: {q: "@ a-t-~il menti ou caché quelque chose à un proche ou à quelqu'un qui lui fait confiance ?", mine: true}, ease: {q: "@ a-t-~il avoué à quelqu'un une chose qu'~il lui cachait ?", mine: true},
    occasion: "quelqu'un demande simplement à @ si tout va bien", acts: ["ses yeux vont au mur plutôt qu'à la personne", "sa réponse sort plus vite que d'habitude"]},
  {id: "fier", name: "fierté", cause: "Je ne supporte pas de devoir quelque chose.", hit: {q: "Quelqu'un a-t-il aidé @ ou lui a-t-il offert quelque chose sans qu'~il le demande ?"}, ease: {q: "@ a-t-~il rendu un service ou un cadeau à quelqu'un ?", mine: true},
    occasion: "quelqu'un rend à @ un petit service qu'~il n'a pas demandé", acts: ["ses épaules se raidissent un instant", "l'objet reçu reste au bout de ses doigts"]},
  {id: "utile", name: "besoin d'être utile", cause: "Je me sens de trop quand je ne sers à rien.", hit: {q: "@ a-t-~il refusé ou évité de rendre un service ?", mine: true}, ease: {q: "@ a-t-~il aidé quelqu'un ?", mine: true},
    occasion: "quelqu'un demande un petit service à @", acts: ["ses mains cherchent quelque chose à ranger", "sa tête se tourne une fois vers la personne"]},
  {id: "quitte", name: "peur d'être quitté~e", cause: "J'ai peur qu'on s'éloigne de moi.", hit: {q: "Une personne qui compte pour @ s'est-elle montrée distante ou froide avec @, plus que d'habitude (partir à l'école, au travail ou à une tâche ne compte pas) ?"}, ease: {q: "Une personne qui compte pour @ lui a-t-elle montré de l'affection ?"},
    occasion: "quelqu'un que @ apprécie répond plus sèchement que d'habitude", acts: ["ses yeux suivent la personne qui s'éloigne", "son oreille guette un pas qui reviendrait"]},
  {id: "juste", name: "sens de la justice", cause: "Je m'en veux de me taire devant une injustice.", hit: {q: "@ a-t-~il assisté à une injustice sans rien dire ?", mine: true}, ease: {q: "@ a-t-~il pris la défense de quelqu'un ?", mine: true},
    occasion: "devant @, quelqu'un se fait reprocher une petite faute commise par un autre", acts: ["sa mâchoire reste serrée", "ses doigts refont deux fois le même nœud"]},
  {id: "seul", name: "besoin de solitude", cause: "J'ai besoin d'être seul~e, et je ne l'ai pas été.", hit: {q: "@ est-~il resté~e entouré~e de monde pendant toute la scène ?", total: 120}, ease: {q: "@ s'est-~il retrouvé~e seul~e, au calme ?", mine: true},
    occasion: "plusieurs personnes parlent à @ en même temps", acts: ["les voix lui paraissent plus fortes", "son pas ralentit là où il n'y a personne"]},
  {id: "jaloux", name: "jalousie", cause: "Je supporte mal qu'on admire quelqu'un d'autre.", hit: {q: "Quelqu'un a-t-il fait l'éloge d'une autre personne devant @ ?"}, ease: {q: "Quelqu'un a-t-il félicité @ ?"},
    occasion: "quelqu'un fait l'éloge d'une autre personne devant @", acts: ["son sourire arrive avec un temps de retard", "ses yeux restent sur la personne admirée"]},
  {id: "finir", name: "besoin de finir", cause: "Je ne supporte pas de laisser les choses à moitié.", hit: {q: "@ a-t-~il laissé une tâche à moitié, sans intention de la finir (un geste interrompu ou un accident ne compte pas) ?", mine: true}, ease: {q: "@ a-t-~il fini une tâche qu'~il avait laissée à moitié plus tôt ?", mine: true},
    occasion: "quelqu'un interrompt @ dans ce qu'~il fait", acts: ["sa main refait le geste interrompu", "ses yeux reviennent à la chose laissée là"]},
];

// Phrases du test de création : des vies aussi différentes que possible.

// ───── Outils ─────
// Heure stricte (un cours, un train) : vingt minutes de grâce. Heure souple (un café, le sport) : on peut y arriver bien plus tard sans que cela compte.
function slack(d) { return d.soft ? 90 : 20; }
function norm(s) { return (s || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’‘]/g, "'").replace(/…/g, "...").replace(/[«»“”"*_]/g, " ").replace(/\s+/g, " ").trim(); }
function esc(s) { return (s || "").toString().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function short(s, n) { s = (s || "").toString().replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trim() + "…" : s; }
function hour(t) { var d = new Date(t); return d.getUTCHours() + " h " + String(d.getUTCMinutes()).padStart(2, "0"); }
// Un monde sans notre calendrier vit en l'an NOWHERE, et compte ses jours.
var NOWHERE = 4001;
function when(t) { var d = new Date(t); if(d.getUTCFullYear() >= NOWHERE) return "jour " + Math.round((t - t % DAY - Date.UTC(NOWHERE, 0, 1)) / DAY + 1) + ", " + hour(t); return DAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + ", " + hour(t); }
function rnd() { return Math.random(); }
function die(n) { return 1 + Math.floor(rnd() * n); }
function few(list, n) { list = list.slice(); var out = []; while(out.length < n && list.length) out.push(list.splice(Math.floor(rnd() * list.length), 1)[0]); return out; }
function pick(list) { return list[Math.floor(rnd() * list.length)]; }
function L(g) { return LIVES.find(function(x) { return x.id === g.life; }); }
function clock(life, text) { var m = text.match(/^(\d+) (\d+):(\d+)$/); var d = new Date(0); d.setUTCFullYear(life.year, life.month, Number(m[1])); return d.setUTCHours(Number(m[2]), Number(m[3])); } // Date.UTC prend l'an 79 pour 1979
// Met le prénom et les accords : « de @ » devient « d'Éric » ou « de Jeanne ».
function fill(life, text) {
  var n = life.name, soft = /^[aeiouyh]/.test(norm(n));
  return (text || "").replace(/\b([dD])e (?=[AEIOUÉÈÊ][a-zà-ÿ])/g, "$1'").replace(/\b([dD]|[qQ]u)e @/g, function(_, a) { return a + (soft ? "'" : "e ") + n; }).replace(/@/g, n).replace(/~il/g, life.she ? "elle" : "il").replace(/~e/g, life.she ? "e" : "");
}
function drawLevel(body) { var r = rnd() * 100; for(var i = 0; i < body.levels.length; i++) if((r -= body.levels[i].p) < 0) return i; return 0; }

// ───── L'état ─────
var game = null, busy = false, reading = false, queued = false, openGuess = false, openSoul = "";

function newGame(id) {
  var life = LIVES.find(function(x) { return x.id === id; }) || LIVES[0], T = function(x) { return clock(life, x); };
  var g = {v: 6, app: VERSION, life: life.id, t: T(life.start), place: life.place, story: [{text: life.opening}], n: 0, turns: [], past: [], unread: "", asked: {}, intent: null, airAt: T(life.start) - DAY, marks: {}, met: [], events: [],
    body: life.body ? {g: drawLevel(life.body), known: false, cared: false} : null, things: life.things.slice(), hidden: Object.assign({}, life.hidden), lines: [], last: null, follows: [], habits: [], crave: null, traits: [], goal: 0, need: 5 + die(4), steps: [], won: false, aim: "", memory: "", bonds: {}, folk: [], ties: {}, souls: {}, pasts: {}, metAt: T(life.start) - DAY, news: [], kit: null, map: null, purse: null, job: null, prep: null, renewed: T(life.start), woke: T(life.start), late: false,
    trait: null, more: [], own: [], form: null, skills: [],
    duties: life.duties.map(function(d) { var at = d.at ? T(d.at) : null; // null, pas 0 : avant 1970, les heures sont des nombres négatifs
      return Object.assign({}, d, {at: at, due: d.due ? T(d.due) : at + slack(d) * M, lead: d.lead || 20}); }).concat([
      {id: "eat", what: "manger", body: true, due: T(life.eat), q: "@ a-t-~il mangé de la nourriture ?", miss: ["J'ai faim", -3]},
      {id: "sleep", what: "dormir", body: true, due: T(life.sleep), q: "@ a-t-~il dormi ?", miss: ["Je suis fatigué~e", -3]}])};
  var hand = life.own && life.own.length ? life.own : TRAITS.filter(function(x) { return life.never.indexOf(x.id) < 0; }), pool = hand === life.own ? hand.map(function(x) { return x.id; }) : null;
  few(hand, life.draw === undefined ? 1 : life.draw).forEach(function(x, i) { var t = newTrait(x.id, i, pool); if(i) g.more.push(t); else g.trait = t; });
  // Ce qui porte au départ n'est ni toujours là, ni toujours fort, et s'use : aux jours suivants d'apporter autre chose.
  var glad = rnd(); effect(g, {add: life.lines.filter(function(l) { return !/^(joy|worry0)$/.test(l.key) || life.source === undefined || glad >= 0.15; }).map(function(l) { return l.key === "joy" && life.source !== undefined ? Object.assign({}, l, {w: glad < 0.6 ? 3 : 7, life: "fade"}) : l; })});
  (life.follows || []).forEach(function(f) {
    // Un suivi sans rythme qui redit un trait compterait deux fois : le trait suffit, avec la position dite.
    var same = life.source !== undefined && !f.pace && selfRows(g).find(function(x) { return x.known && sameTrait(x.name, f.name); }); if(same) setMind(g, same, f.stance); else startFollow(g, f);
  });
  if(life.kit) setKit(g, readKit(life.kit));
  if(life.souls) setSouls(g, readSouls(life.souls));
  if(life.pasts) setPasts(g, readPasts(life.pasts));
  if(life.map) { var made = readMap(life.map), byId = []; g.duties.forEach(function(d) { var i = d.id.match(/^d(\d+)$/); if(i) byId[i[1]] = d; }); setMap(g, made, byId); }
  // « vestiaire » : ce qui est resté là où la partie commence n'est pas rangé chez soi.
  if(g.kit && g.map && !(herePlace(g) || {}).home) g.kit.forEach(function(x) { if(x.at === "home" && x.note && (norm(g.place).match(/[a-z]{6,}/g) || []).indexOf(norm(x.note)) >= 0) { x.at = "away"; x.spot = g.map.here; delete x.note; } });
  if(life.clim) setClim(g, readClim(life.clim));
  if(life.sites) setSites(g, readSites(life.sites));
  if(life.spots) setSpots(g, readSpots(life.spots));
  if(life.purse) setPurse(g, readPurse(life.purse));
  workRound(g, life.spots ? readSpots(life.spots) : []); openWeek(g);
  g.skills = (life.skills || []).map(function(x, i) { return newSkill(g, x.name, x.xp, "s" + i); });
  return g;
}
// Ce qu'un fait entraîne, tel que la vie le décrit.
function effect(g, then) {
  if(!then) return;
  (then.drop || []).forEach(function(k) { dropLine(g, k); });
  Object.keys(then.hide || {}).forEach(function(k) { if(then.hide[k]) g.hidden[k] = then.hide[k]; else delete g.hidden[k]; });
  (then.add || []).forEach(function(l) { addLine(g, Object.assign({}, l)); });
}

// En jeu, une ligne porte aussi t (naissance), quiet (se tait jusque-là) et until (finit à cette heure).
var STEPS = [3, 7, 12];
function notch(w, by) { var i = STEPS.indexOf(Math.abs(w)); i = Math.max(0, Math.min(2, (i < 0 ? 0 : i) + by)); return Math.sign(w) * STEPS[i]; }
function lineValue(l, t) {
  if(l.quiet && t < l.quiet) return 0;
  var by = l.f > 0 ? 1.6 : l.f < 0 ? 0.5 : 1; // réglé par qui je suis, voir filtres.js
  if(l.life !== "fade") return l.w * by;
  var half = {3: 6, 7: 24, 12: 72}[Math.abs(l.w)] || 6;
  return l.w * by * Math.pow(0.5, Math.max(0, t - l.t) / (half * H));
}
function mood(g) { return Math.max(0, Math.min(100, Math.round(50 + g.lines.reduce(function(s, l) { return s + lineValue(l, g.t); }, 0)))); }
function moodWord(m) { return m < 20 ? "au plus bas" : m < 35 ? "abattu~e" : m < 48 ? "maussade" : m < 60 ? "ça va" : m < 75 ? "bien" : "porté~e"; }
function getLine(g, key) { return g.lines.find(function(l) { return l.key === key; }); }
function dropLine(g, key) { g.lines = g.lines.filter(function(l) { return l.key !== key; }); }
// Ce qui parle de la même chose se lit ensemble : un sujet, un seul chiffre.
var TOPICS = [["clothes", /^wear:/, "Ce que je porte"], ["weather", /^(wet|cold|chill|hot)$/, "Le temps qu'il fait"], ["place", /^(site:|gear:|tidy$)/, "L'état des lieux"], ["money", /^(purse|owe:|paid|part|spent|got|pay|unpaid|relief)/, "Mon argent"], ["work", /^(job|lostjob|jobless|newjob|warned|offer|left)$/, "Mon travail"], ["haze", /^haze/, "Ce qui me trouble"], ["body", /^(eat|sleep|night|sore|rest|body|healed|form:|load:)/, "Mon corps"]];
function topicOf(g, l) {
  var m = l.key.match(/^(?:f|hide|shame|proud|relief|will|seen):(.+)$/), f = m && g.follows.find(function(x) { return x.id === m[1]; }); if(f) return {id: "f:" + f.id, name: f.name};
  if((m = l.key.match(/^(?:kind|learn|please|hurt):(.+)$/))) return {id: "who:" + m[1], name: m[1]};
  var t = !l.unnamed && TOPICS.find(function(x) { return x[1].test(l.key); }); return t ? {id: t[0], name: t[2]} : {id: l.key, name: ""};
}
// Un même moment ne compte pas deux fois : sur un même sujet, dans un même tour, seul le plus fort reste ; et une réussite se dit par ce qu'elle a donné.
function onceOnly(g) {
  var now = g.lines.filter(function(l) { return l.t === g.t && l.life === "fade" && !l.unnamed; }), gone = [];
  now.forEach(function(l, i) { var a = topicOf(g, l); if(!a.name || /^(f|who):/.test(a.id)) return; now.forEach(function(k, j) { if(k !== l && gone.indexOf(k) < 0 && gone.indexOf(l) < 0 && topicOf(g, k).id === a.id && k.w * l.w > 0 && (Math.abs(k.w) > Math.abs(l.w) || k.w === l.w && j > i)) gone.push(l); }); });
  var act = now.find(function(l) { return l.key === "act" + g.n && l.w > 0; }), fruit = act && now.find(function(l) { return l.w > 0 && gone.indexOf(l) < 0 && /^(goal|won|owe:|paid|part|kept|newjob|gear:ok|site:done)/.test(l.key); }); if(fruit) { fruit.w = Math.max(fruit.w, act.w); gone.push(act); }
  g.lines = g.lines.filter(function(l) { return gone.indexOf(l) < 0; });
}
function addLine(g, l) {
  l.what = fill(L(g), l.what);
  dropLine(g, l.key);
  l.t = g.t;
  var tune = tuneOf(g, l); if(tune) { l.f = tune.f; l.by = tune.by; } else delete l.f;
  g.lines.push(l);
  return l;
}
// Les traits cachés : g.trait, puis ceux de g.more. pool : la liste parmi laquelle le joueur a demandé de tirer, d'où viennent aussi les fausses réponses.
var MAXT = 4;
function newTrait(id, n, pool) { return {id: id, key: "trait" + (n || ""), known: false, hits: [], sum: 0, locked: false, choices: null, act: "", pool: pool || null}; }
function traitBy(g, id) { return TRAITS.concat(L(g).own || [], g.own || []).find(function(x) { return x.id === id; }); }
function traitOf(g, t) { return traitBy(g, (t || g.trait).id); }
function traitsOf(g) { return (g.trait ? [g.trait] : []).concat(g.more || []); }
function traitKey(t) { return t.key || "trait"; }
function traitAt(g, key) { return traitsOf(g).find(function(t) { return traitKey(t) === key; }); }
function knownTraits(g) { return traitsOf(g).filter(function(t) { return t.known; }).map(function(t) { return traitName(g, t); }); }
function bareTrait(s) { return norm(s).replace(/~e/g, "").replace(/\b(quitte|seul)e\b/g, "$1"); }
function stockTrait(name) { return TRAITS.find(function(x) { return bareTrait(x.name) === bareTrait(name); }); }
// « jalousie, peur du vide ou goût du risque » → une liste de noms.
function traitList(text, most) {
  var seen = {};
  return (text || "").replace(/[|*#@~{}[\]<>]/g, " ").split(/[\n,;]|\s+ou\s+/).map(function(x) { return short(x.replace(/^[\s\-•\d.)]+/, "").replace(/^(?:et |ou )/i, "").replace(/^(?:la |le |les |l'|un |une )/i, "").replace(/[\s.]+$/, "").toLowerCase(), 50); })
    .filter(function(x) { var k = bareTrait(x); if(k.length < 3 || seen[k]) return false; return seen[k] = true; }).slice(0, most || 12);
}
// « … deux traits cachés parmi : jalousie, rancune et peur du noir. » : la demande peut aussi être dans la phrase.
function askedTraits(text) {
  var m = (text || "").match(/(?:[,;]\s*)?(?:\b(?:et|avec|je veux|j'aimerais|je voudrais|donne[- ](?:moi|lui)|ajoute[rz]?|avoir)\s+)*\b(\d|une?|deux|trois|quatre)\s+(?:de ces\s+)?(?:(?:traits?|défauts?|caractères?)\s*)(?:de caractère\s*)?(?:cachés?\s*)?(?:au hasard\s*)?parmi\s*(?:ceux-ci|cette liste|la liste(?: suivante)?|les suivants)?\s*:?\s*([^.]+)\.?/i);
  if(!m) {
    m = (text || "").match(/(?:[,;]\s*)?(?:\b(?:et|avec|je veux|j'aimerais|je voudrais|donne[- ](?:moi|lui)|avoir)\s+)*(?<![A-Za-zÀ-ÿ])(\d|sans|aucun|une?|deux|trois)\s+(?:traits?|défauts?)\s+cachés?(?![A-Za-zÀ-ÿ])/i);
    return m ? {n: {sans: 0, aucun: 0, un: 1, une: 1, deux: 2, trois: 3}[norm(m[1])] === undefined ? Math.min(3, Number(m[1])) : {sans: 0, aucun: 0, un: 1, une: 1, deux: 2, trois: 3}[norm(m[1])], names: [], rest: (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)).replace(/\s+/g, " ").replace(/ ([.,])/g, "$1").trim()} : null;
  }
  var names = traitList(m[2].replace(/,([^,\n]*?) et ([^,\n]*)$/, ",$1,$2").replace(/^([^,\n]+?) et ([^,\n]+)$/, "$1,$2"));
  return names.length ? {n: {un: 1, une: 1, deux: 2, trois: 3, quatre: 4}[norm(m[1])] || Number(m[1]) || 1, names: names, rest: (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim()} : null;
}
// Ce que chaque trait change dans une scène, l'IA le décrit une fois pour toutes ; l'app tire ensuite, et ne dit pas lequel. Rend des lignes CACHÉ de la fiche.
function traitAsk(names, about, avoid) {
  return "Un joueur veut donner en secret des traits de caractère au héros d'un récit de vie. " + (names.length ? "Pour chacun, dis" : "Imagine six traits possibles, très différents entre eux, qui iraient bien à cette vie sans se voir : un besoin, une peur, un défaut, une qualité qui coûte… Pour chacun, dis") + " ce qui le réveille et ce qui l'apaise dans une journée ordinaire.\n\n" + about
    + (names.length ? "\n\nTRAITS :\n" + names.map(function(x, i) { return (i + 1) + ". " + x; }).join("\n") : avoid && avoid.length ? "\n\nDÉJÀ PRIS, à ne pas reprendre : " + avoid.join(", ") + "." : "")
    + "\n\nÉcris une ligne par trait, " + (names.length || 6) + " en tout, en français, avec des barres verticales, sans rien d'autre :\nnuméro | " + (names.length ? "" : "le trait, en 1 à 4 mots | ") + "ce que le héros sent quand cela lui pèse, à la première personne, en une phrase courte, comme « J'ai peur qu'on s'éloigne de moi » | le genre de petit fait qui réveille ce trait, comme « quelqu'un répond sèchement au héros, l'ignore ou s'en va » | le genre de petit fait qui l'apaise ou le satisfait | un petit geste involontaire qui le trahit sans l'expliquer, comme « ses yeux suivent la personne » | un autre petit geste\n"
    + "Ces faits doivent pouvoir arriver plusieurs fois par jour, n'importe où et avec n'importe qui : n'y nomme personne, aucun lieu et aucun objet précis, et donne deux ou trois exemples séparés par des virgules. Deux traits n'ont jamais le même fait. Chaque fait doit toucher ce trait-là et pas un autre : en le lisant seul, on devine le trait. « un oubli » ou « un silence » ne suffit pas, dis ce qui manque ou qui se tait, et envers qui. Aucun drame, rien de médical." + (names.length ? " Garde le sens exact des mots du joueur." : "") + " Si le héros a moins de dix-huit ans, rien qui touche à la séduction ou à son corps.";
}
// names vide : l'IA invente la liste. people : des prénoms ; un fait qui en nomme un n'arriverait presque jamais.
async function describeTraits(names, about, people, avoid) {
  var rows = {}, free = !names.length, left = names.filter(function(x) { return !stockTrait(x); }), who = (people || []).map(function(x) { return x.name; }), taken = (avoid || []).map(bareTrait);
  for(var i = 0; i < 2 && (free ? Object.keys(rows).length < 3 : left.length); i++) {
    dropOwn(await ask(traitAsk(left, about, avoid))).replace(/ ?(?<![A-Za-zÀ-ÿ])own[a-zà-ÿ]*/gi, "").replace(/[*#@~{}[\]<>«»"]/g, "").split("\n").forEach(function(l) {
      var m = l.trim().match(/^(\d{1,2})\s*[|.)]\s*(.+)$/), c = m && m[2].split("|").map(function(x) { return x.trim().replace(/\s*\.$/, ""); }).filter(Boolean), name = m && (free ? traitList((c.shift() || "").replace(/^[^:]{0,30}:\s*/, "").replace(/[,;]/g, " "))[0] : left[m[1] - 1]); if(!name || rows[name] || free && taken.indexOf(bareTrait(name)) >= 0) return;
      if(!c.length) return; if(bareTrait(c[0]) === bareTrait(name)) c.shift(); // l'IA redit parfois le trait
      if(c.length < 3 || !i && who.some(function(w) { return named(w, c[1] + " " + c[2]); })) return;
      rows[name] = [name, c[0], c[1], c[2], c.slice(3).join(" / ")].map(function(x) { return short(x, 160); }).join(" | ").replace(/[\s|]+$/, "");
    });
    left = left.filter(function(x) { return !rows[x]; });
  }
  return (free ? Object.keys(rows).filter(function(x) { return !stockTrait(x); }).slice(0, 8) : names).map(function(x) { return "CACHÉ : " + (stockTrait(x) ? x : rows[x] || plainTrait(x)); });
}
function plainTrait(x) { return x + " | C'est plus fort que moi : " + x + " | il arrive au héros une chose qui réveille ceci : " + x + " | le héros fait ou obtient une chose qui apaise ceci : " + x; }
// En jeu : un ou plusieurs traits de plus, tirés parmi une liste, ou parmi ceux qu'invente l'IA si elle est vide.
async function addSecrets(g, n, names) {
  var had = traitsOf(g).map(function(t) { return bareTrait(traitOf(g, t).name); }).concat(g.traits.concat(L(g).traits).map(bareTrait)), room = MAXT - traitsOf(g).length;
  if(room < 1) throw new Error("quatre traits cachés au plus");
  var free = function(x) { return had.indexOf(bareTrait(x)) < 0; }, list = names.filter(free);
  if(names.length && !list.length) throw new Error("le héros a déjà tout ce qui est dans cette liste");
  var lines = await describeTraits(list, sheet(g), folkOf(g), traitsOf(g).map(function(t) { return traitName(g, t); }));
  if(!lines.length) lines = TRAITS.map(function(x) { return x.name; }).filter(free).map(function(x) { return "CACHÉ : " + x; }); // l'IA n'a rien trouvé : ceux du jeu
  var defs = lines.map(function(l) { g.ids = (g.ids || 0) + 1; return ownTrait(l.replace(/^CACHÉ : /, "").split("|").map(function(x) { return x.trim(); }), "a" + g.ids); });
  g.own = (g.own || []).concat(defs.filter(function(x) { return !stockTrait(x.name); }));
  // Ni la liste affichée ni les réponses ne disent ce que le héros avait déjà.
  var held = names.filter(function(x) { return list.indexOf(x) < 0; }).map(function(x) { var t = traitsOf(g).find(function(y) { return bareTrait(traitOf(g, y).name) === bareTrait(x); }); return t && t.id; }).filter(Boolean);
  var pool = defs.map(function(x) { return x.id; }).concat(held), drawn = few(defs, Math.min(n, room));
  drawn.forEach(function(x) { g.ids = (g.ids || 0) + 1; var t = newTrait(x.id, g.ids, pool); t.added = names.length ? short(names.join(", "), 160) : "ceux que l'IA a imaginés"; g.more = (g.more || []).concat(t); });
  g.last = null; return drawn.length;
}
function dropSecret(g, key) { g.more = g.more.filter(function(t) { return traitKey(t) !== key; }); dropLine(g, key); dropLine(g, "eased" + key); }
