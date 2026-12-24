// Simulation: closed lists (traits, aspirations, feelings, events...).
// Plain script loaded by index.html; its functions are global. Rules: src/sim.js.
//
// The AI only ever answers with the ids below: anything else is refused by the app.
// A trait belongs here only if it can change an important decision in many situations.

function simT(fr, en) { return getUiLanguage() === "fr" ? fr : en; }

// What an action asks of the hero. "bent" of a trait: + costs more mood, - costs less.
const SIM_NATURES = ["none", "social", "conflict", "routine", "risk", "body", "study", "intimacy", "restraint"];
// What an action asks of someone. "open" of a trait: trust points added (or removed) for that request.
const SIM_ASKS = ["none", "favor", "money", "secret", "intimacy", "forgive", "follow", "bribe", "convince", "threat"];
// Same thing for buying someone, changing their mind, threatening them.
const SIM_OPEN_MORE = {
  greed: {bribe: 20}, opportunism: {bribe: 24, convince: 5}, brands: {bribe: 10}, power: {bribe: 6, threat: -8}, security: {bribe: 6, threat: 6}, rebellion: {bribe: 5, threat: -18}, recognition: {convince: 5}, indifference: {bribe: 6},
  order: {bribe: -36, threat: -8}, loyalty: {bribe: -24, threat: -8}, generosity: {bribe: -8}, sober: {bribe: -12}, anxiety: {bribe: -8, threat: 14}, distrust: {bribe: -8, convince: -14}, redemption: {bribe: -20}, truth: {convince: 4, bribe: -8}, frankness: {bribe: -8},
  trusting: {convince: 12}, curiosity: {convince: 8}, habit: {convince: -9}, control: {convince: -12, threat: -10}, pride: {convince: -8, bribe: -6, threat: -16}, dominance: {convince: -9, threat: -20}, effacement: {convince: 10, threat: 16}, empathy: {convince: 5}, patience: {convince: 3},
  composure: {threat: -15}, audacity: {threat: -10}, prudence: {threat: 10, bribe: -8}, grudge: {threat: -8}, dependence: {convince: 6, threat: 8}, independence: {threat: -8},
};

function simBothGenders(m, f) {
  let a = m.split(" "), b = f.split(" ");
  return a.length !== b.length ? m : a.map((w, i) => { let g = b[i]; return g === w ? w : g === w + "e" ? w + "(e)" : w + "/" + g; }).join(" ");
}

// id | family | opposite | fr (masculine|feminine) | en | names before v2.9.1 (still read on pages) | behaviour fr | behaviour en | bent | open
const SIM_TRAITS = [
  ["prudence", "temper", "audacity", "Prudent|Prudente", "Cautious", "Prudence|Caution", "pèse les risques, vérifie, renonce plutôt que parier", "weighs risks, checks, gives up rather than gamble", {risk: 2, routine: -1}, {follow: -10}],
  ["audacity", "temper", "prudence", "Audacieux|Audacieuse", "Bold", "Audace|Boldness", "tente sa chance vite, s'ennuie quand rien n'est en jeu", "takes chances early, is bored when nothing is at stake", {risk: -2, routine: 1}, {follow: 10}],
  ["patience", "temper", "impulsiveness", "Patient|Patiente", "Patient", "Patience|Patience", "attend le bon moment, supporte les lenteurs", "waits for the right moment, bears slowness", {restraint: -2, study: -1}, {forgive: 5}],
  ["impulsiveness", "temper", "patience", "Impulsif|Impulsive", "Impulsive", "Impulsivité|Impulsiveness", "agit ou répond avant de réfléchir, regrette ensuite", "acts or answers before thinking, regrets later", {restraint: 2, risk: -1}, {secret: 5}],
  ["composure", "temper", "anxiety", "Garde son sang-froid", "Cool-headed", "Sang-froid|Composure", "reste lucide sous pression, montre peu ses émotions", "stays clear-headed under pressure, shows little emotion", {conflict: -1, risk: -1}, {}],
  ["anxiety", "temper", "composure", "Anxieux|Anxieuse", "Anxious", "Anxiété|Anxiety", "imagine le pire, prépare trop, évite l'imprévu", "imagines the worst, over-prepares, avoids surprises", {social: 1, conflict: 1, risk: 1}, {follow: -10}],
  ["discipline", "temper", "casualness", "Discipliné|Disciplinée", "Disciplined", "Discipline|Discipline", "tient ses engagements même sans envie", "keeps commitments even without wanting to", {routine: -2, study: -1}, {}],
  ["casualness", "temper", "discipline", "Désinvolte", "Careless", "Désinvolture|Casualness", "remet à plus tard, prend les obligations à la légère", "puts things off, takes obligations lightly", {routine: 2, study: 1}, {favor: 5}],
  ["curiosity", "temper", "habit", "Curieux|Curieuse", "Curious", "Curiosité|Curiosity", "pose des questions, s'écarte du chemin prévu", "asks questions, strays from the planned path", {study: -2, routine: 1}, {follow: 10}],
  ["habit", "temper", "curiosity", "Attaché à ses habitudes|Attachée à ses habitudes", "Set in their ways", "Attachement aux habitudes|Attachment to habits", "protège ses rituels, résiste au changement", "protects rituals, resists change", {routine: -1, risk: 1, study: 1}, {follow: -10}],
  ["optimism", "temper", "pessimism", "Optimiste", "Optimistic", "Optimisme|Optimism", "s'attend au mieux, se relève vite, néglige les signaux d'alerte", "expects the best, recovers fast, overlooks warnings", {risk: -1}, {forgive: 10}],
  ["pessimism", "temper", "optimism", "Pessimiste", "Pessimistic", "Pessimisme|Pessimism", "s'attend à l'échec, prévoit les ennuis, décourage les élans", "expects failure, foresees trouble, dampens enthusiasm", {risk: 1, social: 1}, {follow: -10}],

  ["modest", "temper", "unashamed", "Pudique", "Modest about their body", "Pudeur|Modesty", "cache son corps, supporte mal d'être vu peu vêtu", "hides their body, hates being seen lightly dressed", {intimacy: 1, body: 1}, {intimacy: -10}],
  ["unashamed", "temper", "modest", "À l'aise avec son corps", "At ease with their body", "Aisance corporelle|Body ease", "se montre sans gêne, bouge librement devant les autres", "shows their body without unease, moves freely before others", {intimacy: -1, body: -1}, {intimacy: 5}],
  ["stylish", "temper", "careless_looks", "Coquet|Coquette", "Stylish", "Coquetterie|Stylishness", "soigne sa tenue, vérifie son reflet, remarque celle des autres", "cares about clothes, checks their reflection, notices what others wear", {}, {}],
  ["careless_looks", "temper", "stylish", "Se moque de son apparence", "Careless about looks", "Négligence vestimentaire|Carelessness about looks", "enfile ce qui vient, oublie de se coiffer, ne voit pas le problème", "wears whatever comes, forgets to comb their hair, sees no problem", {}, {}],

  ["warmth", "social", "coldness", "Chaleureux|Chaleureuse", "Warm", "Chaleur|Warmth", "va vers les autres, met à l'aise, touche et complimente", "goes toward others, puts them at ease, touches and praises", {social: -1, intimacy: -1}, {favor: 10, intimacy: 5}],
  ["coldness", "social", "warmth", "Froid|Froide", "Cold", "Froideur|Coldness", "garde ses distances, répond court, décourage les confidences", "keeps a distance, answers briefly, discourages confidences", {social: 1, intimacy: 1}, {favor: -5, intimacy: -15}],
  ["distrust", "social", "trusting", "Méfiant|Méfiante", "Distrustful", "Méfiance|Distrust", "cherche l'intention cachée, teste les gens, révèle peu", "looks for hidden motives, tests people, reveals little", {intimacy: 2, social: 1}, {secret: -20, money: -10, follow: -10}],
  ["trusting", "social", "distrust", "Fait vite confiance", "Quick to trust", "Confiance facile|Easy trust", "croit sur parole, se confie tôt, se fait parfois avoir", "takes people at their word, confides early, is sometimes fooled", {intimacy: -1, social: -1}, {secret: 20, money: 10, follow: 10}],
  ["dominance", "social", "effacement", "Dominateur|Dominatrice", "Domineering", "Domination|Dominance", "décide pour les autres, coupe la parole, supporte mal un refus", "decides for others, interrupts, takes refusal badly", {conflict: -2}, {follow: -20}],
  ["effacement", "social", "dominance", "Effacé|Effacée", "Self-effacing", "Effacement|Self-effacement", "cède, minimise ses besoins, laisse les autres choisir", "yields, plays down own needs, lets others choose", {conflict: 2, social: 1}, {favor: 15, follow: 15}],
  ["frankness", "social", "secrecy", "Franc|Franche", "Frank", "Franchise|Frankness", "dit ce qui fâche, déteste les faux-semblants", "says what displeases, hates pretence", {conflict: -1, intimacy: -1}, {secret: 10}],
  ["secrecy", "social", "frankness", "Dissimulateur|Dissimulatrice", "Secretive", "Dissimulation|Concealment", "esquive, omet, ment par confort ou par calcul", "dodges, omits, lies for comfort or gain", {intimacy: 1, conflict: 1}, {secret: -20}],
  ["empathy", "social", "indifference", "Empathique", "Empathetic", "Empathie|Empathy", "sent le malaise des autres et change ses plans pour eux", "senses others' unease and changes plans for them", {conflict: 1, social: -1}, {favor: 15, forgive: 10}],
  ["indifference", "social", "empathy", "Indifférent aux autres|Indifférente aux autres", "Indifferent to others", "Indifférence|Indifference", "ne remarque pas ou ne relève pas la peine des autres", "does not notice or address other people's pain", {conflict: -1}, {favor: -15}],
  ["independence", "social", "dependence", "Indépendant|Indépendante", "Independent", "Indépendance|Independence", "refuse l'aide, protège son espace, décide sans prévenir", "refuses help, protects own space, decides without telling", {intimacy: 1, study: -1}, {follow: -15, intimacy: -5}],
  ["dependence", "social", "independence", "Dépendant des autres|Dépendante des autres", "Emotionally dependent", "Dépendance affective|Emotional dependence", "a besoin d'être rassuré, s'accroche, craint le silence", "needs reassurance, clings, fears silence", {conflict: 1, intimacy: -1}, {intimacy: 15, favor: 10}],

  ["loyalty", "value", "opportunism", "Loyal|Loyale", "Loyal", "Loyauté|Loyalty", "protège les siens et tient parole, même à perte", "protects own people and keeps their word, even at a loss", {conflict: -1}, {favor: 5, secret: 5}],
  ["opportunism", "value", "loyalty", "Opportuniste", "Opportunistic", "Opportunisme|Opportunism", "change de camp quand l'intérêt change", "changes sides when interests change", {}, {favor: -10, money: -5}],
  ["generosity", "value", "greed", "Généreux|Généreuse", "Generous", "Générosité|Generosity", "donne son temps et son argent sans compter", "gives time and money freely", {social: -1}, {money: 20, favor: 15}],
  ["greed", "value", "generosity", "Avare", "Stingy", "Avarice|Stinginess", "compte tout, rappelle ce qu'on lui doit, cache ce qu'il a", "counts everything, recalls what is owed, hides what they have", {social: 1}, {money: -30, favor: -10}],
  ["lenience", "value", "grudge", "Indulgent|Indulgente", "Lenient", "Indulgence|Lenience", "trouve des excuses aux autres, tourne la page", "finds excuses for others, moves on", {conflict: 1}, {forgive: 25}],
  ["grudge", "value", "lenience", "Rancunier|Rancunière", "Resentful", "Rancune|Resentment", "n'oublie aucune offense, la ressort au pire moment", "forgets no offence, brings it back at the worst time", {conflict: -1, intimacy: 1}, {forgive: -30}],
  ["order", "value", "rebellion", "Respectueux des règles|Respectueuse des règles", "Rule-abiding", "Respect des règles|Rule-following", "suit la règle même absurde, juge ceux qui trichent", "follows even absurd rules, judges cheaters", {risk: 1, routine: -1}, {follow: 5}],
  ["rebellion", "value", "order", "Rebelle", "Rebellious", "Rébellion|Rebellion", "fait l'inverse de ce qu'on lui impose", "does the opposite of what is imposed", {routine: 1, conflict: -1}, {follow: -20}],

  ["brands", "value", "sober", "Amateur de grandes marques|Amatrice de grandes marques", "Loves fine brands", "Goût du luxe|Taste for luxury", "juge à l'étiquette, dépense trop pour ce qui se voit", "judges by the label, overspends on what shows", {}, {money: -5}],
  ["sober", "value", "brands", "Goûts simples", "Simple tastes", "Sobriété|Sobriety", "préfère l'utile et le durable, trouve le luxe gênant", "prefers the useful and lasting, finds luxury embarrassing", {}, {money: 5}],

  ["recognition", "drive", "", "En quête de reconnaissance", "Seeks recognition", "Besoin de reconnaissance|Need for recognition", "veut être vu, cité, félicité ; souffre d'être ignoré", "wants to be seen, quoted, praised; suffers when ignored", {}, {favor: 5}],
  ["power", "drive", "", "Assoiffé de pouvoir|Assoiffée de pouvoir", "Power-hungry", "Soif de pouvoir|Thirst for power", "cherche à contrôler les décisions et les gens", "seeks control over decisions and people", {}, {follow: -15}],
  ["security", "drive", "", "En quête de sécurité", "Seeks security", "Besoin de sécurité|Need for security", "protège son toit, son argent, sa place avant tout", "protects home, money and position first", {}, {money: -10}],
  ["freedom", "drive", "", "Épris de liberté|Éprise de liberté", "Freedom-loving", "Soif de liberté|Thirst for freedom", "fuit ce qui l'attache, garde une porte de sortie", "flees ties, keeps a way out", {}, {follow: -10, intimacy: -5}],
  ["belonging", "drive", "", "Cherche sa place", "Longs to belong", "Besoin d'appartenance|Need to belong", "veut un groupe à soi, s'adapte pour être accepté", "wants a group of their own, adapts to be accepted", {}, {follow: 10}],
  ["truth", "drive", "", "En quête de vérité", "Seeks the truth", "Quête de vérité|Quest for truth", "creuse, vérifie, ne lâche pas une incohérence", "digs, checks, never drops an inconsistency", {}, {secret: 5}],
  ["revenge", "drive", "", "Cherche une revanche", "Seeks revenge", "Désir de revanche|Desire for revenge", "veut réparer une humiliation passée", "wants to make up for a past humiliation", {}, {forgive: -15}],
  ["redemption", "drive", "", "Cherche à se racheter", "Seeks redemption", "Besoin de se racheter|Need for redemption", "cherche à compenser une faute dont il parle peu", "tries to make up for a fault rarely mentioned", {}, {favor: 15}],

  ["fear_abandonment", "flaw", "", "Craint l'abandon", "Fears abandonment", "Peur de l'abandon|Fear of abandonment", "teste l'attachement des autres, panique au moindre éloignement", "tests others' attachment, panics at any distance", {conflict: 1, intimacy: 1}, {intimacy: 10}],
  ["fear_ridicule", "flaw", "", "Craint le ridicule", "Fears ridicule", "Peur du ridicule|Fear of ridicule", "évite d'être observé, refuse d'essayer devant témoins", "avoids being watched, refuses to try in front of others", {social: 2, body: 1}, {follow: -5}],
  ["fear_failure", "flaw", "", "Craint l'échec", "Fears failure", "Peur de l'échec|Fear of failure", "repousse, sabote ou n'essaie pas ce qui compte le plus", "postpones, sabotages or avoids what matters most", {study: 2, risk: 1}, {}],
  ["jealousy", "flaw", "", "Jaloux|Jalouse", "Jealous", "Jalousie|Jealousy", "compare, surveille, se vexe du bonheur des autres", "compares, watches, resents others' happiness", {social: 1, restraint: 1}, {favor: -5}],
  ["guilt", "flaw", "", "Rongé par la culpabilité|Rongée par la culpabilité", "Guilt-ridden", "Culpabilité|Guilt", "s'excuse trop, se punit, n'ose pas profiter", "apologises too much, self-punishes, dares not enjoy", {conflict: 1, restraint: -1}, {favor: 15, money: 10}],
  ["pride", "flaw", "", "Orgueilleux|Orgueilleuse", "Proud", "Orgueil|Pride", "refuse l'aide et les excuses, ment plutôt que d'admettre une faiblesse", "refuses help and apologies, lies rather than admit weakness", {intimacy: 2, routine: 1}, {forgive: -15}],
  ["control", "flaw", "", "Veut tout contrôler", "Needs control", "Besoin de contrôle|Need for control", "ne délègue rien, s'effondre quand le plan change", "delegates nothing, falls apart when the plan changes", {risk: 2, restraint: -1}, {follow: -15}],
  ["body_shame", "flaw", "", "Complexé par son corps|Complexée par son corps", "Self-conscious about their body", "Complexe physique|Body shame", "évite les miroirs et les photos, se croit jugé sur son physique", "avoids mirrors and photos, feels judged on their body", {intimacy: 1, body: 1}, {intimacy: -10}],
  ["fear_intimacy", "flaw", "", "Craint l'intimité", "Fears intimacy", "Peur de l'intimité|Fear of intimacy", "plaisante ou s'enfuit quand on devient proche", "jokes or runs away when someone gets close", {intimacy: 2}, {intimacy: -25, secret: -10}],
].map(r => {
  let [m, f = m] = r[3].split("|");
  // Gender unknown: "Prudent(e)", "Curieux/Curieuse"
  let both = simBothGenders(m, f);
  return {id: r[0], family: r[1], opposite: r[2], fr: both, frM: m, frF: f, en: r[4], names: [both, m, f, r[4], ...r[5].split("|")], defFr: r[6], defEn: r[7], bent: r[8], open: {...r[9], ...SIM_OPEN_MORE[r[0]]}};
});

const SIM_FAMILIES = {temper: ["Tempérament", "Temperament"], social: ["Rapport aux autres", "With others"], value: ["Valeurs", "Values"], drive: ["Moteur", "Drive"], flaw: ["Faille", "Flaw"]};

// What can make the hero deeply happy. Known or hidden: see simDrawHero(). Criterion and bonus: src/sim-mood.js.
const SIM_AIMS = [
  ["wealth", "Richesse", "Wealth", "accumuler de l'argent et de beaux biens", "gather money and fine things"],
  ["glory", "Gloire", "Glory", "être admiré et reconnu publiquement", "be admired and publicly known"],
  ["power", "Pouvoir", "Power", "décider pour beaucoup de gens", "decide for many people"],
  ["home", "Foyer", "Home", "avoir un chez-soi et une famille, de sang ou choisie", "have a home and a family, by blood or by choice"],
  ["love", "Amour", "Love", "aimer et être aimé profondément", "love and be loved deeply"],
  ["friendship", "Amitié", "Friendship", "compter pour quelques proches fidèles", "matter to a few loyal friends"],
  ["freedom", "Liberté", "Freedom", "ne dépendre de personne et choisir ses journées", "depend on no one and choose one's days"],
  ["mastery", "Excellence", "Mastery", "devenir vraiment bon dans un art ou un métier", "become truly good at an art or trade"],
  ["helping", "Utilité", "Helping", "améliorer concrètement la vie des autres", "really improve other people's lives"],
  ["knowledge", "Savoir", "Knowledge", "comprendre le monde, percer ses secrets", "understand the world and its secrets"],
  ["adventure", "Aventure", "Adventure", "vivre l'inconnu et le danger", "live the unknown and danger"],
  ["peace", "Sérénité", "Peace", "vivre simplement, sans lutte ni bruit", "live simply, without struggle or noise"],
].map(r => ({id: r[0], fr: r[1], en: r[2], defFr: r[3], defEn: r[4]}));

// kind | good or bad | category (src/sim-mood.js) | fr | en | traits that amplify it (above 1) or soften it (below 1)
const SIM_FEELINGS = [
  ["pleasure", 1, "events", "plaisir", "pleasure", {guilt: 0.5}],
  ["joy", 1, "events", "joie", "joy", {pessimism: 0.7, optimism: 1.2}],
  ["calm", 1, "events", "calme", "calm", {anxiety: 1.3, audacity: 0.6, habit: 1.3}],
  ["relief", 1, "events", "soulagement", "relief", {anxiety: 1.3}],
  ["closeness", 1, "people", "proximité", "closeness", {fear_intimacy: 0.4, dependence: 1.5, warmth: 1.2, fear_abandonment: 1.4}],
  ["recognition", 1, "events", "reconnaissance", "recognition", {pride: 1.5, fear_ridicule: 1.3, effacement: 0.7}],
  ["achievement", 1, "events", "réussite", "achievement", {discipline: 1.2, fear_failure: 1.4}],
  ["meaning", 1, "events", "sens", "meaning", {empathy: 1.2, loyalty: 1.2}],
  ["boredom", -1, "events", "ennui", "boredom", {curiosity: 1.5, audacity: 1.5, patience: 0.5, habit: 0.5}],
  ["frustration", -1, "events", "frustration", "frustration", {impulsiveness: 1.4, control: 1.5, patience: 0.6}],
  ["conflict", -1, "people", "conflit", "conflict", {effacement: 1.4, dominance: 0.5, grudge: 1.3, empathy: 1.3}],
  ["humiliation", -1, "events", "humiliation", "humiliation", {fear_ridicule: 1.7, pride: 1.5, composure: 0.7}],
  ["rejection", -1, "people", "rejet", "rejection", {fear_abandonment: 1.7, dependence: 2, independence: 0.5}],
  ["failure", -1, "events", "échec", "failure", {fear_failure: 1.7, optimism: 0.6, pessimism: 1.2}],
  ["fear", -1, "events", "peur", "fear", {anxiety: 1.5, audacity: 0.6, composure: 0.6}],
  ["guilt", -1, "events", "culpabilité", "guilt", {guilt: 1.7, indifference: 0.4, empathy: 1.3}],
  ["envy", -1, "events", "envie", "envy", {jealousy: 1.8, generosity: 0.6}],
  ["pain", -1, "body", "douleur", "pain", {}],
  ["loneliness", -1, "people", "solitude", "loneliness", {independence: 0.4, dependence: 2, fear_abandonment: 1.4}],
  ["loss", -1, "events", "perte", "loss", {composure: 0.8}],
].map(r => ({id: r[0], sign: r[1], cat: r[2], fr: r[3], en: r[4], traits: r[5]}));

// A special relation between the hero and one need: the body keeps the same need, the feeling changes.
const SIM_BONDS = [
  ["comfort", "Réconfort", "Comfort", "le remplir soulage, surtout quand le moral est bas", "filling it soothes, above all when mood is low"],
  ["control", "Contrôle", "Control", "s'en priver apaise, y céder angoisse", "going without soothes, giving in brings anguish"],
  ["pride", "Fierté", "Pride", "en faire trop exalte", "overdoing it exalts"],
  ["guilt", "Culpabilité", "Guilt", "le remplir fait du bien, puis pèse", "filling it feels good, then weighs"],
  ["aversion", "Aversion", "Aversion", "l'acte lui-même coûte", "the act itself is hard"],
].map(r => ({id: r[0], fr: r[1], en: r[2], defFr: r[3], defEn: r[4]}));

// Unplanned events drawn by the app. weight(sim, ctx) = how likely now (0 = impossible).
const SIM_EVENTS = [
  {id: "breakdown", fr: "un objet, un outil ou un lieu dont le héros dépend tombe en panne ou s'abîme", en: "an object, tool or place the hero depends on breaks or gets damaged", weight: () => 3},
  {id: "expense", fr: "une dépense imprévue ou une dette réclamée, à la mesure de ses moyens", en: "an unexpected expense or a claimed debt, in proportion to their means", weight: (s, c) => c.debt ? 1 : 3},
  {id: "illness", fr: "un malaise ou une petite maladie qui gêne un jour ou deux", en: "a minor illness or ailment that hampers for a day or two", weight: s => s.mood < 40 ? 3 : 0.7},
  {id: "delay", fr: "un contretemps qui fait perdre du temps ou manquer un rendez-vous", en: "a setback that wastes time or makes them miss an appointment", weight: () => 3},
  {id: "duty", fr: "quelqu'un rappelle ou ajoute une obligation avec une échéance", en: "someone recalls or adds an obligation with a deadline", weight: () => 2},
  {id: "request", fr: "une connaissance demande un service au mauvais moment", en: "an acquaintance asks for a favour at a bad time", weight: (s, c) => c.people ? 3 : 0},
  {id: "tension", fr: "un proche est de mauvaise humeur ou reproche quelque chose de précis", en: "someone close is in a bad mood or blames them for something specific", weight: (s, c) => c.people ? 2 : 0},
  {id: "temptation", fr: "une tentation facile se présente, agréable maintenant et coûteuse demain", en: "an easy temptation appears, pleasant now and costly tomorrow", weight: s => s.mood < 50 ? 4 : 2},
  {id: "opportunity", fr: "une vraie occasion se présente, qui demande un effort ou un sacrifice rapide", en: "a real opportunity appears, asking for effort or sacrifice soon", weight: () => 2.5},
  {id: "encounter", fr: "une rencontre avec une personne nouvelle, qui a ses propres soucis", en: "an encounter with someone new, who has their own worries", weight: () => 2},
  {id: "small_joy", fr: "une petite joie simple et gratuite passe à portée, à saisir ou non", en: "a small, free joy comes within reach, to take or not", weight: s => s.mood < 45 ? 5 : 1},
  {id: "help", fr: "quelqu'un remarque que le héros va mal et tend la main, maladroitement", en: "someone notices the hero is doing badly and reaches out, clumsily", weight: (s, c) => s.mood < 28 ? (c.people ? 9 : 4) : 0},
  {id: "weather", fr: "le temps change et gêne, ou embellit, ce que le héros comptait faire", en: "the weather changes and hampers, or brightens, what the hero planned", weight: () => 2},
  {id: "news", fr: "une nouvelle locale, un bruit ou une affiche apprend quelque chose qui change un peu les habitudes du coin", en: "a local piece of news, a rumour or a notice tells something that slightly changes habits around", weight: () => 2},
  {id: "gathering", fr: "une fête, un marché ou une animation ordinaire a lieu tout près", en: "a party, a market or some ordinary gathering takes place nearby", weight: () => 1.5},
  {id: "find", fr: "un objet égaré, sans grande valeur mais intrigant, se trouve sur le chemin du héros ; il appartient à quelqu'un", en: "a lost object, of little value but intriguing, lies in the hero's way; it belongs to someone", weight: () => 1.2},
  {id: "mixup", fr: "une erreur banale : livraison, message ou rendez-vous destiné à quelqu'un d'autre", en: "an ordinary mix-up: a delivery, message or appointment meant for someone else", weight: () => 1.5},
  {id: "animal", fr: "un animal ordinaire de ce monde s'invite ou a besoin d'aide", en: "an ordinary animal of this world turns up or needs help", weight: () => 1},
  {id: "shortage", fr: "une chose banale manque, est fermée ou coupée pour quelques heures", en: "something ordinary is missing, closed or cut off for a few hours", weight: () => 1.5},
  {id: "memory", fr: "une odeur, une musique ou un lieu ravive un souvenir du passé déjà établi du héros", en: "a smell, a tune or a place revives a memory from the hero's established past", weight: () => 1},
  {id: "witness", dark: true, fr: "le héros est témoin d'une dispute, d'un petit vol ou d'un accident sans gravité", en: "the hero witnesses an argument, a petty theft or a minor accident", weight: () => 1.2},
  // Tied to the places of the hero (src/sim-places.js).
  {id: "worn", fr: "un lieu ou un véhicule du héros, mal entretenu, lâche : fuite, panne, casse", en: "a poorly kept place or vehicle of the hero gives way: leak, breakdown, damage", weight: (s, c) => c.worn ? 4 : 0},
  {id: "intrusion", dark: true, fr: "en son absence, quelqu'un est entré chez le héros : trace, petit vol ou désordre", en: "in their absence, someone entered the hero's home: a trace, petty theft or mess", weight: (s, c) => (c.unsafe || 0) >= 4 ? 2 : (c.unsafe || 0) === 3 ? 0.6 : 0},
  {id: "journey", fr: "un aléa du trajet : météo, avarie légère, rencontre en route, détour", en: "a hazard of the journey: weather, minor damage, an encounter on the way, a detour", weight: (s, c) => c.travel ? 6 : 0},
  {id: "season", fr: "la terre ou l'animal du héros demande un soin rapide, ou donne une bonne surprise", en: "the hero's land or animal needs quick care, or brings a good surprise", weight: (s, c) => c.land ? 2.5 : 0},
  {id: "customer", fr: "un client, un fournisseur ou un concurrent du commerce du héros crée une situation inattendue", en: "a customer, supplier or competitor of the hero's shop creates an unexpected situation", weight: (s, c) => c.shop ? 3 : 0},
];

// Identity change: one step at a time (fr, en).
const SIM_STAGES = [["curieux", "curious"], ["essaie en secret", "secretly trying"], ["intermittent", "intermittent"], ["à moitié assumé", "half-claimed"], ["public", "public"], ["intégré", "integrated"]];

// A trait the hero fights: how far it has faded. At the last one it is gone, and nothing takes its place.
const SIM_FADES = [["en prend conscience", "becoming aware of it"], ["résiste parfois", "resists now and then"], ["résiste une fois sur deux", "resists half the time"], ["y cède rarement", "rarely gives in"], ["presque surmonté", "nearly overcome"], ["surmonté", "overcome"]];

// What a flaw excludes: having both at once makes no sense.
const SIM_WAY_OUT = {fear_abandonment: "independence", fear_ridicule: "audacity", fear_failure: "optimism", jealousy: "generosity", guilt: "lenience", pride: "frankness", control: "trusting", fear_intimacy: "warmth", body_shame: "unashamed"};
// Other pairs whose behaviours contradict each other. Mere tensions (warm but distrustful) stay possible.
const SIM_CLASHES = [["prudence", "impulsiveness"], ["composure", "impulsiveness"], ["anxiety", "audacity"], ["anxiety", "optimism"], ["warmth", "indifference"], ["effacement", "rebellion"], ["effacement", "power"], ["effacement", "pride"], ["effacement", "control"],
  ["casualness", "control"], ["careless_looks", "brands"], ["greed", "brands"], ["lenience", "revenge"], ["indifference", "guilt"], ["distrust", "dependence"], ["fear_abandonment", "freedom"]];
function isSimAgainst(a, b) { let t = simTrait(a); return !!t && (t.opposite === b || !!t.against?.includes(b)); }
function simTraitsClash(a, b) {
  return isSimAgainst(a, b) || isSimAgainst(b, a) || SIM_WAY_OUT[a] === b || SIM_WAY_OUT[b] === a || SIM_CLASHES.some(p => p.includes(a) && p.includes(b) && a !== b);
}
function simClashesOf(id) { return getSimTraits().map(t => t.id).filter(x => simTraitsClash(id, x)); }
// The first ones win.
function simCompatibleTraits(ids) { return ids.reduce((kept, id) => kept.includes(id) || kept.some(k => simTraitsClash(k, id)) ? kept : [...kept, id], []); }

// Usual traits, then those created for this story (src/sim-custom.js).
function simTrait(id) { return getSimUsualTrait(SIM_TRAITS.find(t => t.id === id)) || getSimCustomTraits().find(t => t.id === id) || null; }
// gender: "f", "m", or anything else when unknown
function simTraitName(id, gender) { let t = simTrait(id); return t ? simT(gender === "f" ? t.frF : gender === "m" ? t.frM : t.fr, t.en) : ""; }
function simTraitDef(id) { let t = simTrait(id); return t ? simT(t.defFr, t.defEn) : ""; }
function simAimInfo(id) { return SIM_AIMS.find(a => a.id === id) || null; }
function simAimName(id) { let a = simAimInfo(id); return a ? simT(a.fr, a.en) : ""; }
function simBondInfo(id) { return SIM_BONDS.find(b => b.id === id) || null; }
// The trait written this way on a page, in either language.
function simTraitByName(name) {
  let wanted = normalizeForMatch(name);
  return wanted ? getSimTraits().find(t => t.names.some(n => normalizeForMatch(n) === wanted)) || null : null;
}
