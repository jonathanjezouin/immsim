// Simulation: skills and needs of the other people, for those the player chose to follow.
// Plain script loaded by index.html; its functions are global. The hero's own: src/sim-skills.js, src/sim.js.
//
// Followed: sim.npcSkills [{id, name}] and the needs marked "npc".
// Skill of someone: a fixed level (npc.skills[id] = {b: band, -1 none}), estimated once by the reading from
// who they are, or by the fate judge when they are faced before that; corrected by the player.
// Need of someone: never asked to the AI at each turn. getSimNpcNeed() replays their ordinary days (sleep at
// night, act when it becomes uncomfortable, a bad night now and then), from the last known level. A fact told
// by the story ("states") replaces the guess, then ordinary life goes on from there.

const SIM_NPC_SKILL_MAX = 8;
const SIM_NPC_LEVELS = [[5, "au plus bas", "at its lowest"], [25, "faible", "low"], [50, "moyen", "medium"], [75, "bon", "good"], [95, "plein", "full"]];
const SIM_NPC_FACT_H = 6; // after a fact, nobody refills by themselves before that

// ── Saved data ──
function normalizeSimCrew(n) {
  let obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {}, ids = v => [...new Set((Array.isArray(v) ? v : []).map(simId))].filter(Boolean).slice(0, 20);
  return {
    skills: Object.fromEntries(Object.entries(obj(n.skills)).filter(([k, s]) => simId(k) === k && s && typeof s === "object").slice(0, 20).map(([k, s]) => [k, {b: Math.round(simNum(s.b, -1, 5, 0)), hand: !!s.hand}])),
    needs: Object.fromEntries(Object.entries(obj(n.needs)).filter(([k, s]) => simId(k) === k && s && typeof s === "object").slice(0, 20).map(([k, s]) => [k, {v: simNum(s.v, 0, 100, 70), t: Number(s.t) || 0, f: Number(s.f) || 0, hand: !!s.hand}])),
    night: !!n.night, without: ids(n.without), known: ids(n.known), setByHand: !!n.setByHand,
  };
}
function normalizeSimNpcSkills(list) {
  let out = [];
  for(let s of list) { let name = cleanSimSkillName(s.name); if(name && out.length < SIM_NPC_SKILL_MAX && !out.some(x => normalizeForMatch(x.name) === normalizeForMatch(name))) out.push({id: simId(s.id) || simNewId("w"), name}); }
  return out;
}
// A cancelled reading takes back what it said of people, not what the player wrote.
function keepSimCrewByHand(sim, before) {
  for(let [key, old] of Object.entries(before)) {
    let n = sim.npcs[key];
    if(!n || !old.skills) continue;
    for(let k of ["skills", "needs"]) for(let [id, s] of Object.entries(old[k])) if(s.hand) n[k][id] = simClone(s);
    if(old.setByHand) Object.assign(n, {night: old.night, without: [...old.without], setByHand: true});
  }
}

function getSimNpcNeeds(sim, npc) { return sim.needs.filter(n => n.npc && !(npc.without || []).includes(n.id)); }
function findSimNpcSkill(sim, name) { let w = normalizeForMatch(name); return sim.npcSkills.find(s => s.id === name || (w && normalizeForMatch(s.name) === w)) || null; }

// ── Ordinary days ──
// Always the same number for the same text, 0 to 1.
function simSeed(text) { let n = 2166136261; for(let c of text) n = Math.imul(n ^ c.codePointAt(0), 16777619) >>> 0; n = Math.imul(n ^ (n >>> 15), 2246822507) >>> 0; return ((n ^ (n >>> 13)) >>> 0) / 4294967296; }

// Asleep between about 23:00 and 7:00, each with their own hours; one night in eight is short.
function isSimNpcAsleep(npc, t) {
  let hour = 3600000, x = (t - new Date(t).getTimezoneOffset() * 60000) / hour - (npc.night ? 22 : 12); // from noon to noon; night workers go to bed in the morning
  let night = Math.floor(x / 24), at = x - night * 24, key = simNpcKey(npc.name), bed = 10.5 + 1.5 * simSeed(key + "bed");
  return at >= bed && at < bed + (simSeed(key + night) < 0.125 ? 4.5 : 8);
}

// Level at time "to", from level v at "from". awake: seen awake all along (they were in the scene).
function simNpcNeedAfter(npc, need, v, from, to, fact, awake) {
  let hour = 3600000, step = Math.max(0.5, (to - from) / hour / 600), limit = need.low + 5 + 15 * simSeed(simNpcKey(npc.name) + need.id);
  for(let t = from; t < to - 1000;) {
    let h = Math.min(step, (to - t) / hour), asleep = !awake && isSimNpcAsleep(npc, t);
    v = simClamp(v + simNeedRate(need, asleep, 50) * h, 0, 100);
    t += h * hour;
    if(need.refill === "sleep" || asleep || awake || v > limit || (fact && t - fact < SIM_NPC_FACT_H * hour)) continue;
    v = need.refill === "dose" ? Math.min(100, v + Math.ceil((limit + 1 - v) / need.dose) * need.dose) : 90;
  }
  return v;
}
function getSimNpcNeed(npc, need, t) {
  let s = npc.needs?.[need.id];
  if(!t) return s ? s.v : need.start;
  if(s && s.t && t <= s.t) return s.v;
  if(s && s.t && t - s.t < 30 * 86400000) return simNpcNeedAfter(npc, need, s.v, s.t, t, s.f);
  // Nothing known: three ordinary days before now, from a fixed hour so that the answer does not jump.
  let day = 86400000, from = Math.floor(t / day) * day - 3 * day;
  return simNpcNeedAfter(npc, need, need.refill === "sleep" ? 75 : 45 + 50 * simSeed(simNpcKey(npc.name) + need.id + "start"), from, t, 0);
}

// ── Whom the reading must describe ──
// New categories of traits (src/sim-custom.js) are asked here too: does this person belong to them?
function getSimProfileGaps(sim, npc) {
  return {skills: sim.npcSkills.filter(s => !npc.skills[s.id]), needs: sim.needs.filter(n => n.npc && !npc.known.includes(n.id)), groups: sim.customFamilies.filter(f => !f.all && !npc.known.includes(f.id) && sim.customTraits.some(t => t.family === f.id))};
}
function getSimCrewReadingPart(passage) {
  let sim = getLifeSim(), out = [], shape = [], needs = sim.needs.filter(n => n.npc), groups = sim.customFamilies.filter(f => !f.all && sim.customTraits.some(t => t.family === f.id));
  if(!sim.npcSkills.length && !needs.length && !groups.length) return null;
  let who = getSimPeopleIn(passage).filter(n => { let g = getSimProfileGaps(sim, n); return g.skills.length || g.needs.length || g.groups.length; }).slice(0, 6).map(n => literal(n.name));
  if(who.length || mayBringSomeoneNew(passage)) {
    out.push(simT(`- "profiles" : pour ${who.length ? who.join(", ") + " et " : ""}chaque personne NOUVELLE des Personnages, ce qui découle de son âge, son métier, son passé (sans "quote" ; la plupart des gens sont ordinaires).`, `- "profiles": for ${who.length ? who.join(", ") + " and " : ""}each NEW person of the Cast, what follows from their age, job and past (no "quote"; most people are ordinary).`)
      + (sim.npcSkills.length ? simT(` "levels" : niveau dans chaque compétence, -1 aucune, 0 découverte, 1 bases, 2 correct, 3 solide, 4 maîtrise, 5 excellence : `, ` "levels": level in each skill, -1 none, 0 discovery, 1 basics, 2 fair, 3 solid, 4 mastery, 5 excellence: `) + sim.npcSkills.map(s => `${s.id} = ${literal(s.name)}`).join(" ; ") + "." : "")
      + (needs.length ? simT(` "night" : true si cette personne dort le jour et vit la nuit. "without" : besoins que sa nature exclut, parmi `, ` "night": true if they sleep by day and live by night. "without": needs their nature excludes, among `) + needs.map(n => `${n.id} = ${literal(n.name)}`).join(" ; ") + "." : "")
      + (groups.length ? simT(` "groups" : les catégories auxquelles elle appartient, sinon [] : `, ` "groups": the categories they belong to, else []: `) + groups.map(f => `${f.id} = ${literal(f.about || f.name)}`).join(" ; ") + "." : ""));
    shape.push(`"profiles":[{"who":"…"${sim.npcSkills.length ? `,"levels":{"${sim.npcSkills[0].id}":1}` : ""}${needs.length ? `,"night":false,"without":[]` : ""}${groups.length ? `,"groups":[]` : ""}}]`);
  }
  if(needs.length) {
    out.push(simT(`- "states" : seulement si le passage MONTRE l'état d'une autre personne que le héros, ou qu'elle vient de combler ou d'épuiser un besoin : "need" parmi ${needs.map(n => `${n.id} (${literal(n.name)})`).join(", ")} ; "level" 0 au plus bas (épuisée, affamée…), 1 faible, 2 moyen, 3 bon, 4 comblé.`, `- "states": only if the passage SHOWS the state of someone other than the hero, or they have just filled or drained a need: "need" among ${needs.map(n => `${n.id} (${literal(n.name)})`).join(", ")}; "level" 0 at its lowest (exhausted, starving…), 1 low, 2 medium, 3 good, 4 filled.`));
    shape.push(`"states":[{"who":"…","need":"${needs[0].id}","level":1,"quote":"…"}]`);
  }
  return out.length ? {text: out.join("\n"), shape: shape.join(",")} : null;
}

// After the pages are up to date, so that new people have their sheet. Returns true when a trait was drawn.
function applySimProfiles(sim, profiles) {
  let drawn = false;
  for(let p of (Array.isArray(profiles) ? profiles : []).filter(p => p && typeof p === "object").slice(0, 10)) {
    let npc = findSimNpc(sim, p.who);
    if(!npc) continue;
    let gaps = getSimProfileGaps(sim, npc), levels = p.levels && typeof p.levels === "object" ? p.levels : {};
    for(let s of gaps.skills) if(Number.isFinite(Number(levels[s.id] ?? NaN))) npc.skills[s.id] = {b: Math.round(simClamp(Number(levels[s.id]), -1, 5)), hand: false};
    if(gaps.needs.length) {
      if(!npc.setByHand) { npc.night = p.night === true; npc.without = [...new Set([...npc.without, ...(Array.isArray(p.without) ? p.without : []).filter(id => gaps.needs.some(n => n.id === id))])]; }
      npc.known.push(...gaps.needs.map(n => n.id));
    }
    if(Array.isArray(p.groups)) for(let f of gaps.groups) {
      npc.known.push(f.id);
      let id = p.groups.includes(f.id) && simDrawTrait(npc.traits.map(x => x.id), [f.id]);
      if(id) { npc.traits.push({id, state: "hidden", clues: []}); drawn = true; }
    }
  }
  return drawn;
}

// The people of the passage lived it with the hero; what the story shows of them is a fact.
function applySimStates(sim, facts, seen, time, t) {
  for(let n of seen) for(let need of getSimNpcNeeds(sim, n)) {
    let v = getSimNpcNeed(n, need, time.start), awake = time.asleep < time.minutes / 2 && time.minutes <= 960;
    n.needs[need.id] = {v: awake ? simNpcNeedAfter(n, need, v, time.start, t, 0, true) : getSimNpcNeed(n, need, t), t, f: n.needs[need.id]?.f || 0, hand: false};
  }
  for(let s of facts.slice(0, 6)) {
    let npc = findSimNpc(sim, s.who), need = npc && getSimNpcNeeds(sim, npc).find(n => n.id === s.need), level = Number(s.level);
    if(need && s.level !== null && s.level !== "" && Number.isFinite(level)) npc.needs[need.id] = {v: SIM_NPC_LEVELS[Math.round(simClamp(level, 0, 4))][0], t, f: t, hand: false};
  }
}

// ── Prompts, dice ──
function getSimNpcLow(sim, npc, t) { return getSimNpcNeeds(sim, npc).map(need => ({need, v: getSimNpcNeed(npc, need, t)})).filter(x => x.v < x.need.low); }
function getSimCrewPrompt(sim, npc, t) {
  let skills = sim.npcSkills.filter(s => npc.skills[s.id]).map(s => `${literal(s.name)} (${npc.skills[s.id].b < 0 ? simT("aucune", "none") : simSkillWord(npc.skills[s.id].b)})`).join(", ");
  let low = getSimNpcLow(sim, npc, t).map(x => literal(x.need.name) + (x.v <= x.need.crit ? simT(" (grave)", " (severe)") : "")).join(", ");
  return (skills ? simT(" ; niveau réel : ", "; real level: ") + skills : "") + (low ? simT(" ; lui manque en ce moment : ", "; lacks right now: ") + low : "");
}
function getSimCrewFateRule() {
  let sim = getLifeSim();
  if(!sim.npcSkills.length) return "";
  let list = sim.npcSkills.map(s => `${s.id} = ${sanitizeFateText(s.name, 30)}`).join(" ; ");
  return simT(` ADVERSAIRE : si quelqu'un s'oppose directement au héros par l'une de ces compétences : ${list}, ajoute "versus" (son nom, ou son rôle en 1 à 3 mots), "versusSkill" (l'identifiant) et "versusLevel" (ton estimation selon qui il est : -1 aucune, 0 découverte, 1 bases, 2 correct, 3 solide, 4 maîtrise, 5 excellence). Sinon "versus":"". L'application compte son niveau et sa forme : ni dc ni modifier n'en tiennent compte.`,
    ` OPPONENT: if someone directly opposes the hero with one of these skills: ${list}, add "versus" (their name, or their role in 1 to 3 words), "versusSkill" (the id) and "versusLevel" (your estimate from who they are: -1 none, 0 discovery, 1 basics, 2 fair, 3 solid, 4 mastery, 5 excellence). Else "versus":"". The app counts their level and condition: neither dc nor modifier takes it into account.`);
}
// {bonus, reason} or null. At equal level, the opponent cancels exactly what the hero's own skill gives.
function getSimFoe(sim, j, t) {
  let skill = j.versus && j.versusSkill && sim.npcSkills?.find(s => s.id === j.versusSkill);
  let npc = skill && (findSimNpc(sim, j.versus) || simPasser(sim, j.versus, t));
  if(!npc) return null;
  // Faced before any reading described them: the judge's estimate becomes their level.
  if(!npc.skills[skill.id]) { let n = Number(j.versusLevel ?? NaN); npc.skills[skill.id] = {b: Number.isFinite(n) ? Math.round(simClamp(n, -1, 5)) : 1, hand: false}; }
  let band = npc.skills[skill.id].b, bonus = band < 0 ? 1 : -simSkillBonus({use: simSkillLevel(SIM_SKILL_BANDS[band].hours)}), low = getSimNpcLow(sim, npc, t).filter(x => x.need.dice);
  bonus = simClamp(bonus + Math.round(low.reduce((n, x) => n + x.need.dice * (x.v <= x.need.crit ? 1.5 : 1), 0)), -5, 4);
  return {bonus, reason: `${npc.name} : ${skill.name}, ${band < 0 ? simT("aucune notion", "no idea") : simSkillWord(band)}${low.length ? simT(" ; lui manque : ", "; lacks: ") + low.map(x => x.need.name.toLowerCase()).join(", ") : ""}${bonus > 0 ? simT(" (plus facile)", " (easier)") : bonus < 0 ? simT(" (plus dur)", " (harder)") : ""}`};
}

// ── Changes by the player ──
function followSimNpcSkill(name, on) {
  let sim = getLifeSim(), old = findSimNpcSkill(sim, name);
  name = cleanSimSkillName(name);
  if(on && !old) {
    if(!name) return showStoryDriveNotice(simT("Il manque : nom.", "Missing: name."));
    if(sim.npcSkills.length >= SIM_NPC_SKILL_MAX) { showStoryDriveNotice(simT(`${SIM_NPC_SKILL_MAX} compétences au plus.`, `${SIM_NPC_SKILL_MAX} skills at most.`)); return renderSimCards(true); }
    sim.npcSkills.push({id: simNewId("w"), name});
  }
  if(!on && old) { sim.npcSkills = sim.npcSkills.filter(s => s !== old); for(let n of Object.values(sim.npcs)) delete n.skills[old.id]; }
  requestSaveCurrentStory({debounceMs: 400});
  renderSimCards(true);
}
function followSimNpcNeed(id, on) {
  let sim = getLifeSim(), need = sim.needs.find(n => n.id === id);
  if(!need) return;
  need.npc = !!on;
  rememberSimNeeds();
  requestSaveCurrentStory({debounceMs: 400});
  renderSimCards(true);
}
// Skill level, need level, "night" or "without" of one person. i = their rank on the Cast page.
function setSimCrew(i, field, id, value) {
  let sim = getLifeSim(), data = getNotebookDataForScope("bible"), block = getSimCastBlocks((getSimTab(data, "<Cast>")?.content || "").split("\n"))[i], npc = block && sim.npcs[simNpcKey(block.name)], now = getSimNow(data);
  if(!npc) return;
  if(field === "skill") { if(value === "") delete npc.skills[id]; else npc.skills[id] = {b: Math.round(simNum(value, -1, 5, 0)), hand: true}; }
  if(field === "need" && value !== "") npc.needs[id] = {v: simNum(value, 0, 100, 70), t: now, f: now, hand: true};
  if(field === "night") { npc.night = !!value; npc.setByHand = true; }
  if(field === "without") { npc.without = value ? npc.without.filter(x => x !== id) : [...npc.without, id]; npc.setByHand = true; }
  requestSaveCurrentStory({debounceMs: 400});
  renderSimCards(true);
}

// ── Card ──
function renderSimCrewChoice(sim) {
  let ui = getSimUi(), extra = sim.npcSkills.filter(s => !findSimSkill(sim, s.name)), tick = (on, change, label) => `<label><input type="checkbox"${on ? " checked" : ""} onchange="${change}"> ${escapeHtml(label)}</label>`;
  return `<section><details${ui.crew ? " open" : ""} ontoggle="getSimUi().crew=this.open"><summary>${simT("Suivre aussi chez les personnages", "Also follow for these people")} (${sim.npcSkills.length + sim.needs.filter(n => n.npc).length})</summary>
    <div class="simNote">${simT("Compétences : un niveau fixe, estimé selon la personne ; il compte dans les dés quand elle s'oppose au héros. Besoins : calculés selon l'heure et la vie ordinaire de chacun, puis corrigés par ce que l'histoire raconte.", "Skills: a fixed level, estimated from who they are; it counts in the dice when they oppose the hero. Needs: computed from the hour and each one's ordinary life, then corrected by what the story tells.")}</div>
    <b>${simT("Compétences", "Skills")}</b><div class="simPool">${sim.skills.map(s => tick(findSimNpcSkill(sim, s.name), `followSimHeroSkill('${s.id}',this.checked)`, s.name)).join("")}${extra.map(s => tick(true, `followSimNpcSkill('${s.id}',false)`, s.name)).join("")}</div>
    <div class="simField"><span><input class="simText" type="text" maxlength="30" placeholder="${simT("autre : Combat, Négociation…", "other: Fighting, Bargaining…")}" oninput="window.simCrewDraft=this.value"></span><span><button class="btn" onclick="followSimNpcSkill(window.simCrewDraft,true);window.simCrewDraft=''">${simT("Ajouter", "Add")}</button></span></div>
    ${sim.needs.length ? `<b>${simT("Besoins", "Needs")}</b><div class="simPool">${sim.needs.map(n => tick(n.npc, `followSimNpcNeed('${n.id}',this.checked)`, n.name)).join("")}</div>` : `<div class="simNote">${simT("Les besoins se créent sur la page Corps.", "Needs are created on the Body page.")}</div>`}
    <div class="simNote">${simT("Tes autres suivis (mana, réputation…) : case « aussi pour les personnages » dans la fenêtre Suivi.", "Your other trackers (mana, reputation…): \"also for the cast\" in the Track window.")}</div></details></section>`;
}
function followSimHeroSkill(id, on) { let s = getLifeSim().skills.find(x => x.id === id); if(s) followSimNpcSkill(s.name, on); }

function renderSimCrew(sim, npc, i, t) {
  let followed = sim.needs.filter(n => n.npc), ui = getSimUi(), key = "crew" + i;
  if(!sim.npcSkills.length && !followed.length) return "";
  let row = (label, html) => `<label class="simField"><span>${label}</span><span>${html}</span></label>`, levels = [[-1, simT("aucune", "none")], ...SIM_SKILL_BANDS.map((b, k) => [k, simT(b.fr, b.en)])];
  let has = getSimNpcNeeds(sim, npc);
  return (sim.npcSkills.length ? `<div class="simLine"><span>${simT("Compétences", "Skills")}</span> ${sim.npcSkills.map(s => `${escapeHtml(s.name)} (${npc.skills[s.id] ? npc.skills[s.id].b < 0 ? simT("aucune", "none") : simSkillWord(npc.skills[s.id].b) : "…"})`).join(", ")}</div>` : "")
    + has.map(n => { let v = getSimNpcNeed(npc, n, t); return `<div class="simNeed"><span>${escapeHtml(n.name)}</span>${renderSimNeedBar(n, v)}<span>${Math.round(v)} %</span></div>`; }).join("")
    + `<details${ui[key] ? " open" : ""} ontoggle="getSimUi()['${key}']=this.open"><summary>${simT("Modifier", "Edit")}</summary><div class="simForm">
      ${sim.npcSkills.map(s => row(escapeHtml(s.name), `<select onchange="setSimCrew(${i},'skill','${s.id}',this.value)">${simOptions(levels, npc.skills[s.id]?.b, simT("à estimer par l'IA", "to be estimated by the AI"))}</select>`)).join("")}
      ${followed.map(n => row(escapeHtml(n.name), (has.includes(n) ? `<select onchange="setSimCrew(${i},'need','${n.id}',this.value)">${simOptions(SIM_NPC_LEVELS.map(l => [l[0], simT(l[1], l[2])]), "", simT("corriger…", "correct…"))}</select>` : "") + `<input type="checkbox" title="${simT("A ce besoin", "Has this need")}" aria-label="${simT("A ce besoin", "Has this need")}"${has.includes(n) ? " checked" : ""} onchange="setSimCrew(${i},'without','${n.id}',this.checked)">`)).join("")}
      ${followed.length ? row(simT("Vit la nuit, dort le jour", "Lives by night, sleeps by day"), `<input type="checkbox"${npc.night ? " checked" : ""} onchange="setSimCrew(${i},'night','',this.checked)">`) : ""}</div></details>`;
}
