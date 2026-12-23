// Simulation: what people want, remember, grant or refuse.
// Plain script loaded by index.html; its functions are global. Other rules: src/sim.js.
//
// The AI judge only says what is asked, how big it is, what it brings to the person and whether it
// is a new argument. The app decides: trust, traits, interest, memory, annoyance. Insisting never
// pays; a real reason, a counterpart or time does. goal, limit and lever are secret (src/sim-world.js
// writes them); mem = what the person remembers of the hero; asks = requests not granted yet.

const SIM_ASK_NEED = [20, 46, 70];  // what a small, real or huge request needs
const SIM_ASK_FAR = 26;             // further than this from yes: no dice, it is no
const SIM_ASK_DAYS = 10;            // a refused request is forgotten after that
const SIM_UPSET_DAYS = 1.5;         // half of the annoyance is gone after that
const SIM_ASK_WORDS = {favor: ["service", "favour"], money: ["argent", "money"], secret: ["secret", "secret"], intimacy: ["intimité", "intimacy"], forgive: ["pardon", "forgiveness"], follow: ["suivre le héros", "following the hero"], bribe: ["corruption", "bribe"], convince: ["changer d'avis", "changing their mind"], threat: ["menace", "threat"]};

// ── Saved data ──
function normalizeSimWill(n) {
  let list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object");
  return {
    goal: simText(n.goal, 160), limit: simText(n.limit, 140), lever: simText(n.lever, 140),
    mem: list(n.mem).map(m => ({w: simText(m.w, 90), d: Math.round(simNum(m.d, -3, 3, 0)), t: Number(m.t) || 0})).filter(m => m.w).slice(-8),
    asks: list(n.asks).map(a => ({id: simId(a.id) || simNewId("r"), ask: simOneOf(a.ask, SIM_ASKS, "favor"), about: simText(a.about, 60), no: Math.round(simNum(a.no, 0, 99, 0)), step: Math.round(simNum(a.step, 0, 9, 0)), t: Number(a.t) || 0})).slice(-6),
    upset: {n: simNum(n.upset?.n, 0, 4, 0), t: Number(n.upset?.t) || 0},
    seen: {n: Math.round(simNum(n.seen?.n, 0, 1e9, 0)), t: Number(n.seen?.t) || 0},
    owed: simText(n.owed, 80), report: !!n.report, passer: !!n.passer,
  };
}
function normalizeSimTalk(k) {
  if(!k || typeof k !== "object" || !SIM_ASKS.includes(k.ask) || k.ask === "none") return null;
  return {who: simText(k.who, 60), ask: k.ask, about: simText(k.about, 60), size: Math.round(simNum(k.size, 1, 3, 1)), refused: simText(k.refused, 12), big: !!k.big, grant: simOneOf(k.grant, ["yes", "step", "terms", "no", "offended"], "")};
}
function simNewId(letter) { return letter + Math.floor(Math.random() * 1e9).toString(36); }

function cleanSimPersonName(name) { return simText(name, 60).replace(/^(?:l['’]\s*|(?:le|la|les|un|une|the|an?)\s+)/i, ""); }
// "Léa" also finds "Léa Martin".
function findSimNpc(sim, name) {
  let key = simNpcKey(name);
  if(key && !sim.npcs[key]) key = simNpcKey(cleanSimPersonName(name));
  if(!key) return null;
  if(sim.npcs[key]) return sim.npcs[key];
  let near = Object.entries(sim.npcs).filter(([k, n]) => !n.passer && (` ${k} `.includes(` ${key} `) || ` ${key} `.includes(` ${k} `)));
  return near.length === 1 ? near[0][1] : null;
}

// Someone who is not on the Cast page (a guard, a clerk) has a character too, for a few hours.
function simPasser(sim, name, t) {
  name = cleanSimPersonName(name);
  let key = simNpcKey(name), old = sim.npcs[key];
  if(!key || /^(none|aucune?|personne|nobody|hero|heros|le heros|the hero|joueur|player)$/.test(key)) return null;
  if(old && old.passer && Math.abs(t - old.seen.t) > 3 * 86400000) delete sim.npcs[key];
  let npc = findSimNpc(sim, name);
  if(npc) return npc;
  npc = simDrawNpc(sim, name, {}, t);
  if(!npc) return null;
  Object.assign(npc, {passer: true, away: true, seen: {n: 0, t}});
  let passers = Object.entries(sim.npcs).filter(([, n]) => n.passer).sort((a, b) => a[1].seen.t - b[1].seen.t);
  for(let [k] of passers.slice(0, -15)) delete sim.npcs[k];
  return npc;
}

// ── Memory and annoyance ──
function simRemember(npc, what, d, t) {
  let w = simText(what, 90);
  if(!w) return;
  npc.mem = npc.mem.filter(m => normalizeForMatch(m.w) !== normalizeForMatch(w));
  npc.mem.push({w, d: Math.round(simNum(d, -3, 3, 0)), t});
  // The slightest and oldest goes first.
  if(npc.mem.length > 8) { let worst = npc.mem.slice(0, -1).reduce((a, b) => Math.abs(b.d) < Math.abs(a.d) ? b : a); npc.mem = npc.mem.filter(m => m !== worst); }
}
function getSimUpset(npc, t) { return (npc.upset?.n || 0) * Math.pow(0.5, Math.max(0, t - (npc.upset?.t || t)) / 86400000 / SIM_UPSET_DAYS); }
function simUpset(npc, add, t) { npc.upset = {n: simClamp(getSimUpset(npc, t) + add, 0, 4), t}; }
function getSimUpsetWord(npc, t) { let u = getSimUpset(npc, t); return u >= 2.5 ? simT("fâché, ne veut plus en parler", "angry, will not discuss it any more") : u >= 1.4 ? simT("froissé", "offended") : u >= 0.6 ? simT("agacé", "annoyed") : ""; }

// ── A request ──
function getSimOpenAsks(npc, t) { return (npc.asks || []).filter(a => t - a.t < SIM_ASK_DAYS * 86400000); }

// The same request as one refused before? By the id the judge gives, else by its words.
function findSimAsk(npc, j, t) {
  let open = getSimOpenAsks(npc, t), words = s => normalizeForMatch(s).split(" ").filter(w => w.length > 3);
  return open.find(a => a.id === j.again) || open.find(a => a.ask === j.ask && (!words(a.about).length || !words(j.about).length ? t - a.t < 2 * 3600000 : words(a.about).some(w => words(j.about).includes(w)))) || null;
}

// opts: {ease: points given by the difficulty, minor: true when a minor is concerned}
// Returns null when nothing is asked, else {who, ask, about, size, refused: "" | why, big, dice, reasons}.
function simNegotiate(sim, npc, j, t, opts) {
  if(!npc || !SIM_ASKS.includes(j.ask) || j.ask === "none") return null;
  let o = opts || {}, free = o.ease >= 30, size = Math.round(simNum(j.size, 1, 3, 1)), gain = simNum(j.gain, -2, 2, 0), fresh = j.fresh === true || j.fresh === "true", line = j.line === true || j.line === "true";
  let old = findSimAsk(npc, j, t), upset = getSimUpset(npc, t);
  let talk = {who: npc.name, ask: j.ask, about: simText(j.about, 60) || old?.about || "", size, refused: "", big: false, dice: 0, reasons: []};
  if(j.ask === "intimacy" && o.minor) return {...talk, refused: "limit"};
  let base = {bribe: 26 + npc.trust * 0.15, convince: 16 + npc.trust * 0.5, threat: 30}[j.ask] ?? npc.trust;
  let given = base + npc.traits.filter(x => !x.frontOf).reduce((n, x) => n + (simTrait(x.id).open[j.ask] || 0), 0)
    + gain * 9 - (old ? Math.min(old.no, 3) * 3 : 0) - (j.ask === "forgive" ? upset * 4 : upset * 11) + (old ? old.step * 13 : 0) + (o.ease || 0);
  let gap = SIM_ASK_NEED[size - 1] + (j.ask === "intimacy" ? 8 : 0) + (line ? 34 : 0) - given;
  // The same thing again, with nothing new: no dice, and they take it badly.
  if(old && old.no && !fresh && !free) return {...talk, refused: "again"};
  if(upset >= 2.5 && !free && j.ask !== "forgive" && j.ask !== "threat") return {...talk, refused: "upset"};
  if(gap > SIM_ASK_FAR) return {...talk, refused: line ? "limit" : gain < 0 ? "interest" : "far"};
  talk.big = (size === 3 || gap > 14) && !(old?.step);
  talk.dice = simClamp(Math.round(-gap / 7), -4, 3);
  if(free) talk.big = false;
  let say = (n, fr, en) => { if(n) talk.reasons.push(npc.name + simT(fr, en)); };
  if(upset >= 0.6) say(1, " t'en veut encore", " is still cross with you");
  else if(gain <= -1) say(1, " n'y a pas intérêt", " has nothing to gain");
  else if(talk.dice < 0) say(1, " est sur la réserve", " is guarded");
  else if(gain >= 1 && talk.dice > 0) say(1, " y trouve son compte", " finds it worthwhile");
  else if(talk.dice > 0) say(1, " est bien disposé envers toi", " is well disposed toward you");
  if(talk.big) talk.reasons.push(simT("c'est beaucoup demander d'un seul coup", "that is a lot to ask at once"));
  return talk;
}

function getSimRefusalText(talk) {
  let w = talk.who;
  return {
    again: simT(`${w} t'a déjà répondu : sans rien de nouveau, insister ne fait que l'agacer`, `${w} has already answered: with nothing new, insisting only annoys them`),
    upset: simT(`${w} ne veut plus en discuter pour le moment`, `${w} will not discuss it for now`),
    limit: simT(`${w} ne franchira pas cette limite`, `${w} will not cross that line`),
    interest: simT(`cela va contre les intérêts de ${w}`, `it goes against ${w}'s interests`),
  }[talk.refused] || simT(`${w} n'est pas prêt à te l'accorder`, `${w} is not ready to grant you that`);
}

// What the dice give: yes | step (a part, or time) | terms (on their conditions) | no | offended.
function getSimGrant(talk, outcome) {
  if(talk.refused) return talk.refused === "again" ? "offended" : "no";
  if(outcome === "crit-success") return "yes";
  if(outcome === "success" || outcome === "auto-success") return talk.big ? "step" : "yes";
  return outcome === "partial" ? "terms" : outcome === "crit-fail" ? "offended" : "no";
}

// The dice are known: what the person will answer goes with the price of the action.
function settleSimTalk(fate) {
  let talk = fate?.sim?.pending?.talk, sim = getLifeSim();
  if(!talk || fate.outcome === "pending") return;
  talk.grant = getSimGrant(talk, fate.outcome);
  if(sim.pending) sim.pending.talk = simClone(talk);
}

// The scene has happened: the person remembers. Called with the price of the action.
function simRecordTalk(sim, talk, t) {
  let npc = findSimNpc(sim, talk.who);
  if(!npc) return;
  let {ask, about, size, grant} = talk, what = about || simT(...SIM_ASK_WORDS[ask]), no = grant === "no" || grant === "offended";
  let entry = findSimAsk(npc, {ask, about}, t);
  npc.asks = getSimOpenAsks(npc, t).filter(a => a !== entry);
  if(grant !== "yes") npc.asks.push({id: entry?.id || simNewId("r"), ask, about, no: grant === "step" ? 0 : (entry?.no || 0) + 1, step: (entry?.step || 0) + (grant === "step" ? 1 : 0), t});
  npc.asks = npc.asks.slice(-6);
  if(grant === "offended") {
    simUpset(npc, 1.1, t);
    simTrustChange(sim, npc.name, -1, t);
    if(talk.refused) simRemember(npc, simT("insiste sans écouter : ", "insists without listening: ") + what, -1, t);
  } else if(no && size > 1) simUpset(npc, 0.4, t);
  if(ask === "threat") { simRemember(npc, simT("l'a menacé : ", "threatened them: ") + what, -3, t); npc.trust = simClamp(npc.trust - 15, 0, 100); simUpset(npc, 1.5, t); }
  if(ask === "bribe" && no) {
    simRemember(npc, simT("a voulu l'acheter : ", "tried to buy them: ") + what, -2, t);
    simTrustChange(sim, npc.name, -1, t);
    if(npc.traits.some(x => ["order", "loyalty"].includes(x.id) && !x.frontOf)) npc.report = true;
  }
  if(grant === "yes" && size > 1 && ["favor", "money", "secret", "follow"].includes(ask)) npc.owed = what; // it will be recalled one day
}

// ── Prompts ──
function getSimTalkGuidance(talk) {
  let who = literal(talk.who), more = {
    yes: simT(`${who} accepte, à sa manière et pour ses propres raisons.`, `${who} agrees, in their own way and for their own reasons.`),
    step: simT(`${who} ne dit pas oui : n'accorde qu'une petite partie, un délai de réflexion ou une première preuve à donner. La demande entière reste à gagner.`, `${who} does not say yes: grants only a small part, time to think, or asks for a first proof. The whole request is still to be won.`),
    terms: simT(`${who} pose ses conditions : une contrepartie précise, qui sert son propre intérêt et coûte vraiment au héros. Rien n'est accordé avant.`, `${who} sets conditions: a precise counterpart that serves their own interest and really costs the hero. Nothing is granted before.`),
    no: simT(`REFUS certain : ${who} n'accorde pas ce qui est demandé, à sa manière et pour ses raisons.`, `Certain REFUSAL: ${who} does not grant what is asked, in their own way and for their own reasons.`),
    offended: simT(`REFUS certain : ${who} refuse et se vexe pour de bon : ton qui change, distance, fin de la discussion ou départ.`, `Certain REFUSAL: ${who} refuses and is truly offended: change of tone, distance, end of the discussion or leaving.`),
  }[talk.grant || getSimGrant(talk, "")];
  let why = {again: simT(" La demande avait déjà reçu une réponse et rien de nouveau n'est apporté.", " The request had already been answered and nothing new is brought."), upset: simT(" La colère d'avant n'est pas retombée.", " The earlier anger has not faded."), limit: simT(" C'est une limite que cette personne ne franchit pas.", " This is a line this person does not cross."), interest: simT(" Y consentir irait contre son intérêt.", " Agreeing would go against their interest.")}[talk.refused] || "";
  return more + why + simT(" Pas de revirement dans ce passage.", " No change of heart in this passage.");
}

// The rule given to the judge. The secrets of a person help it; it must never repeat them.
function getSimAskFateRule(people, t) {
  let clean = (s, n) => sanitizeFateText(s, n);
  let asked = people.flatMap(n => getSimOpenAsks(n, t).filter(a => a.no).map(a => `${a.id} = ${clean(n.name, 40)}, ${clean(a.about || simT(...SIM_ASK_WORDS[a.ask]), 60)}`)).slice(0, 10).join(" ; ");
  let secrets = people.filter(n => n.goal || n.limit).slice(0, 6).map(n => `${clean(n.name, 40)} ${simT("veut", "wants")} ${clean(n.goal, 120) || "?"}${n.limit ? simT(", ne fera jamais : ", ", will never: ") + clean(n.limit, 100) : ""}${n.lever ? simT(", sensible à : ", ", swayed by: ") + clean(n.lever, 100) : ""}`).join(" ; ");
  return simT(` DEMANDES À QUELQU'UN (service, argent, secret, séduction, pardon, suivre ; bribe = acheter la personne, convince = la faire changer d'avis, threat = la menacer) : ajoute "about" (ce qui est demandé, 2 à 6 mots), "gain" (-2 à 2 : ce que CETTE personne y perd ou y gagne vraiment selon ses intérêts ; 0 par défaut, une flatterie ou une promesse vague vaut 0), "line" (true si cela heurte ses principes ou ce qu'elle ne fera jamais), "again" (identifiant de la demande déjà refusée si c'est la même, même reformulée, sinon ""), "fresh" (true UNIQUEMENT si l'action apporte un élément réellement nouveau : preuve, contrepartie concrète, service rendu, situation changée ; redire, supplier, flatter ou hausser le ton = false). "reasons" ne parle alors que des circonstances, jamais du caractère de la personne.${asked ? ` Déjà refusé : ${asked}.` : ""}${secrets ? ` SECRET, pour juger "gain" et "line" sans jamais l'écrire dans reasons ni reason : ${secrets}.` : ""}`,
    ` REQUESTS TO SOMEONE (favour, money, secret, seduction, forgiveness, following; bribe = buying the person, convince = changing their mind, threat = threatening them): add "about" (what is asked, 2 to 6 words), "gain" (-2 to 2: what THIS person really loses or gains according to their interests; 0 by default, flattery or a vague promise is 0), "line" (true if it goes against their principles or what they will never do), "again" (id of the request already refused if it is the same, even reworded, else ""), "fresh" (true ONLY if the action brings something truly new: proof, concrete counterpart, service rendered, changed situation; repeating, begging, flattering or raising one's voice = false). "reasons" then only speaks of circumstances, never of the person's character.${asked ? ` Already refused: ${asked}.` : ""}${secrets ? ` SECRET, to judge "gain" and "line", never to be written in reasons or reason: ${secrets}.` : ""}`);
}

// What the story AI must know of the will of someone.
function getSimWillPrompt(n, t) {
  let mem = n.mem.slice(-4).map(m => literal(m.w)).join(", "), upset = getSimUpsetWord(n, t), asks = getSimOpenAsks(n, t).filter(a => a.no).map(a => literal(a.about || simT(...SIM_ASK_WORDS[a.ask]))).join(", ");
  return [n.goal && simT("veut en secret : ", "secretly wants: ") + literal(n.goal), n.limit && simT("ne fera jamais : ", "will never: ") + literal(n.limit), mem && simT("se souvient que le héros : ", "remembers that the hero: ") + mem, asks && simT("a déjà refusé : ", "has already refused: ") + asks, upset && simT("en ce moment : ", "right now: ") + upset].filter(Boolean).map(x => " ; " + x).join("");
}
function getSimWillRules() {
  return simT("- NÉGOCIER : personne ne cède parce que le joueur insiste, flatte ou parle bien. Chacun défend d'abord son intérêt, peut dire non, marchander, mentir ou reporter ; ce qui va contre lui est refusé. Insister vexe. Corrompre ou séduire dépend de la personne, prend du temps et laisse des traces. Rien n'est impossible avec une vraie raison, une contrepartie ou une confiance gagnée.\n- INITIATIVE : les personnes présentes agissent aussi pour leur propre compte, posent des questions, proposent, s'impatientent ou s'en vont, sans attendre le héros.",
    "- NEGOTIATING: nobody gives in because the player insists, flatters or speaks well. Each defends their own interest first, may say no, bargain, lie or postpone; what goes against them is refused. Insisting offends. Bribing or seducing depends on the person, takes time and leaves traces. Nothing is impossible with a real reason, a counterpart or earned trust.\n- INITIATIVE: the people present also act for themselves, ask, propose, lose patience or leave, without waiting for the hero.");
}

// ── Cast card ──
function renderSimWill(n, t) {
  let line = (label, text) => `<div class="simLine"><span>${label}</span> ${text}</div>`, knows = window.simRevealed || n.trust >= 62, upset = getSimUpsetWord(n, t);
  let mem = n.mem.slice(-5).map(m => `${m.d > 0 ? "＋" : m.d < 0 ? "−" : "·"} ${escapeHtml(m.w)}`).join("<br>");
  let asks = getSimOpenAsks(n, t).filter(a => a.no || a.step).map(a => escapeHtml(a.about || simT(...SIM_ASK_WORDS[a.ask])) + (a.step ? simT(" (en partie accordé)", " (partly granted)") : simT(" (refusé)", " (refused)"))).join(", ");
  return [upset && line(simT("En ce moment", "Right now"), escapeHtml(upset)), n.goal && line(simT("Veut", "Wants"), knows ? escapeHtml(n.goal) : `? <span class="simNote">${simT("Il faudra gagner sa confiance pour le savoir.", "You must earn their trust to know.")}</span>`),
    window.simRevealed && n.limit && line(simT("Ne fera jamais", "Will never"), escapeHtml(n.limit)), window.simRevealed && n.lever && line(simT("Sensible à", "Swayed by"), escapeHtml(n.lever)),
    asks && line(simT("Demandes", "Requests"), asks), n.owed && line(simT("Tu lui dois", "You owe them"), escapeHtml(n.owed)), mem && line(simT("Se souvient que tu", "Remembers that you"), "<br>" + mem)].filter(Boolean).join("");
}
