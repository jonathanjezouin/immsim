// Simulation on screen: money, dated sums, jobs and classes (Life page).
// Plain script loaded by index.html; its functions are global. Rules: src/sim-budget.js.
// window.simUi.budget = the open line; window.simUi.job = the open commitment; window.simBudgetDraft = the form being filled.

function openSimBudget(id) {
  let ui = getSimUi(), sim = getLifeSim();
  ui.budget = ui.budget === id ? "" : id;
  let due = sim.dues.find(d => d.id === ui.budget), job = sim.jobs.find(j => "edit:" + j.id === ui.budget), pay = job && sim.dues.find(d => d.job === job.id && d.change > 0);
  window.simBudgetDraft = !ui.budget ? null
    : due ? {type: "due", name: due.name, change: due.change, date: formatSimIso(due.date), every: due.every, auto: due.auto, to: due.to}
    : job ? {type: "job", kind: job.kind, name: job.name, boss: job.boss, place: job.place, days: [...job.days], from: job.from, to_: job.to, pay: pay?.change || 0, date: formatSimIso(pay?.date), every: pay?.every || "month", to: pay?.to || "bank"}
    : ui.budget === "new:job" ? {type: "job", kind: "job", name: "", boss: "", place: "", days: [1, 2, 3, 4, 5], from: "09:00", to_: "17:00", pay: 0, date: "", every: "month", to: sim.banks === false ? "cash" : "bank"}
    : ui.budget === "new:due" ? {type: "due", name: "", change: "", date: "", every: "month", auto: true, to: "bank"} : null;
  renderSimCards(true);
}
function openSimJob(id) { Object.assign(getSimUi(), {job: id, budget: ""}); renderSimCards(true); }

// ── Forms ──
// id: "draft", or the id of a line to accept. A redraw only when the form itself changes.
function getSimBudgetForm(id) { return id === "draft" ? window.simBudgetDraft : getLifeSim().asks.find(a => a.id === id); }
function setSimBudgetField(id, key, value, redraw) {
  let d = getSimBudgetForm(id);
  if(!d) return;
  if(key === "day") d.days = normalizeSimDays(d.days.includes(value) ? d.days.filter(x => x !== value) : [...d.days, value]);
  else if(key === "side") d.change = Math.abs(Number(d.change) || 0) * value || value;
  else if(key === "sum") d.change = Math.abs(simNum(value, -1e9, 1e9, 0)) * (d.change > 0 ? 1 : -1);
  else if(key === "pay") d.pay = simNum(value, 0, 1e9, 0);
  else d[key] = value;
  if(id !== "draft") requestSaveCurrentStory({debounceMs: 400});
  if(redraw) renderSimCards(true);
}
function renderSimBudgetForm(d, id) {
  let sim = getLifeSim(), unit = escapeHtml(getSimMoney(getNotebookDataForScope("bible"))?.unit || ""), field = (label, input) => `<label class="simField"><span>${label}</span><span>${input}</span></label>`, set = (key, value = "this.value", redraw) => `setSimBudgetField('${id}','${key}',${value}${redraw ? ",true" : ""})`;
  let text = (label, key) => field(label, `<input class="simText" type="text" maxlength="60" value="${escapeHtml(d[key])}" oninput="${set(key)}">`);
  let pick = (label, key, options, value = d[key], js, redraw) => field(label, `<select onchange="${set(key, js, redraw)}">${simOptions(options, value)}</select>`);
  let every = keys => keys.map(k => [k, simT(...SIM_EVERY[k])]), where = sim.banks === false ? "" : [["bank", simT("compte courant", "account")], ["cash", simT("argent liquide", "cash")]];
  let html = text(simT("Nom", "Name"), "name");
  if(d.type === "due") {
    let side = d.change > 0 ? 1 : -1;
    return html + pick(simT("Nature", "Nature"), "side", [["-1", simT("dépense", "expense")], ["1", simT("rentrée", "income")]], String(side), "Number(this.value)", true)
      + field(simT("Montant", "Amount"), `<input class="simNumber" type="number" min="0" step="any" value="${Math.abs(Number(d.change) || 0) || ""}" oninput="${set("sum")}"> ${unit}`)
      + field(d.every || side > 0 ? simT("Prochaine date", "Next date") : simT("Avant le", "Before"), `<input type="date" value="${escapeHtml(d.date)}" onchange="${set("date")}">`)
      + pick(simT("Rythme", "Rhythm"), "every", every(["", "week", "month", "year"]), d.every, "this.value", true)
      + (side > 0 ? (where ? pick(simT("Versé sur", "Paid into"), "to", where) : "") : pick(simT("Paiement", "Payment"), "auto", [["1", simT("se paie tout seul à la date", "paid by itself on the date")], ["0", simT("à remettre dans l'histoire", "to be handed over in the story")]], d.auto === false ? "0" : "1", "this.value==='1'"));
  }
  html += pick(simT("Type", "Type"), "kind", [["job", simT("emploi", "job")], ["class", simT("cours ou formation", "class or training")]], d.kind, "this.value", true) + text(simT("Responsable", "In charge"), "boss") + text(simT("Lieu", "Place"), "place")
    + `<div class="simNote">${simT("Jours", "Days")}</div><div class="simDays">${[1, 2, 3, 4, 5, 6, 0].map(x => `<button class="simChip${d.days.includes(x) ? " isOpen" : ""}" aria-pressed="${d.days.includes(x)}" onclick="${set("day", x, true)}">${simDayName(x)}</button>`).join("")}</div>`
    + field(simT("De", "From"), `<input type="time" value="${escapeHtml(d.from)}" onchange="${set("from")}">`) + field(simT("À", "To"), `<input type="time" value="${escapeHtml(d.to_)}" onchange="${set("to_")}">`);
  if(d.kind === "job") html += field(simT("Salaire", "Salary"), `<input class="simNumber" type="number" min="0" step="any" value="${d.pay || ""}" oninput="${set("pay")}"> ${unit}`)
    + field(simT("Prochaine paie", "Next pay"), `<input type="date" value="${escapeHtml(d.date)}" onchange="${set("date")}">`) + pick(simT("Rythme", "Rhythm"), "every", every(["week", "month"])) + (where ? pick(simT("Versé sur", "Paid into"), "to", where) : "");
  return html;
}

// ── To accept ──
function renderSimAsks(sim) {
  if(!sim.asks.length) return "";
  return `<section><h4>${simT("À valider", "To accept")}</h4><div class="simNote">${simT("Rien ne s'ajoute sans ton accord. Tu peux corriger avant d'accepter.", "Nothing is added without your agreement. You may correct before accepting.")}</div>${sim.asks.map(a => `<div class="simForm">
    ${renderSimBudgetForm(a, a.id)}<div class="simButtons"><button class="btn" onclick="answerSimAsk('${a.id}',true)">${simT("Accepter", "Accept")}</button><button class="btn" onclick="answerSimAsk('${a.id}',false)">${simT("Refuser", "Refuse")}</button></div></div>`).join("")}</section>`;
}
function answerSimAsk(id, yes) {
  let sim = getLifeSim(), a = sim.asks.find(a => a.id === id), why = "";
  if(!a) return;
  changeSimByHand(sim => {
    if(yes && (why = acceptSimLine(sim, a, getSimNow(getNotebookDataForScope("bible"))))) return;
    sim.asks = sim.asks.filter(x => x.id !== id);
    if(!yes) sim.noLines = [...sim.noLines, a.name].slice(-40);
  });
  if(why) showStoryDriveNotice(why);
}

// ── The two sums ──
function renderSimPurse(sim) {
  let money = getSimMoney(getNotebookDataForScope("bible")), ui = getSimUi();
  if(!isBibleTracked("<Life>", "Money")) return "";
  let tile = (side, name, n) => `<button class="${ui.budget === "sum:" + side ? "isOpen" : ""}" aria-expanded="${ui.budget === "sum:" + side}" onclick="openSimBudget('sum:${side}')"><small>${name}</small><b class="${n < 0 ? "isDown" : ""}">${escapeHtml(formatSimSum(n, money?.unit))}</b></button>`;
  let tiles = money?.split ? tile("bank", simT("Compte courant", "Account"), money.bank) + tile("cash", simT("Argent liquide", "Cash"), money.cash) : tile("one", simT("Argent", "Money"), money?.amount || 0);
  let side = ["bank", "cash", "one"].find(s => ui.budget === "sum:" + s), late = getSimMoneyLines(sim, money);
  return `<section><h4>${simT("Argent", "Money")}</h4><div class="simPurse">${tiles}</div>
    ${side ? `<div class="simForm"><label class="simField"><span>${simT("Somme exacte", "Exact sum")}</span><span><input class="simNumber" type="number" step="any" value="${side === "one" ? money?.amount || 0 : money[side]}" onchange="setSimSumByHand('${side}',this.value)"> ${escapeHtml(money?.unit || "")}</span></label></div>` : `<div class="simNote">${simT("Touche une somme pour la corriger.", "Tap a sum to correct it.")}</div>`}
    ${money && !money.split && sim.banks !== false ? `<div class="simButtons"><button class="btn" onclick="setSimBanks()">${simT("Séparer compte et liquide", "Split account and cash")}</button></div>` : ""}
    ${late.map(l => `<div class="simNote">${escapeHtml(l.w)} : ${simT("moral", "mood")} ${formatSimChange(sim.fixes[l.key] ?? l.d)} (${escapeHtml(l.when)})</div>`).join("")}</section>`;
}
function setSimSumByHand(side, value) {
  if(value === "" || !Number.isFinite(Number(value))) return;
  getSimUi().budget = "";
  changeSimByHand((sim, values, data) => {
    let money = getSimMoney(data);
    setSimSum(data, side === "one" ? (money?.at.cash ? "cash" : "bank") : side, Math.round(simNum(value, -1e9, 1e9, 0) * 100) / 100);
    retrySimUnpaid(sim, data, getSimNow(data), []);
  });
}
function setSimBanks() { changeSimByHand((sim, values, data) => { sim.banks = true; splitSimMoney(data); }); }

// ── Dated sums ──
function renderSimDues(sim, t) {
  let ui = getSimUi(), unit = getSimMoney(getNotebookDataForScope("bible"))?.unit;
  if(!isBibleTracked("<Life>", "Money")) return "";
  let when = d => d.owed ? simT("Impayé", "Unpaid") + (d.since ? simT(" depuis le ", " since ") + formatSimDay(d.since) : "") : (!d.every && d.change < 0 ? simT("avant le ", "before ") : simT("le ", "on ")) + formatSimDay(d.date) + (d.every ? ", " + simT(...SIM_EVERY[d.every]) : "");
  let rows = [...sim.dues].sort((a, b) => !!b.owed - !!a.owed || a.date - b.date).map(d => `<button class="simMoodLine" aria-expanded="${ui.budget === d.id}" onclick="openSimBudget('${d.id}')"><span>${escapeHtml(d.name)}<small class="${d.owed ? "isDown" : ""}">${escapeHtml(when(d))}</small></span><b class="${d.change < 0 ? "isDown" : "isUp"}">${escapeHtml(formatSimMove(d.owed ? -d.owed : d.change, unit))}</b></button>
    ${ui.budget === d.id ? `<div class="simForm">${renderSimBudgetForm(window.simBudgetDraft, "draft")}<div class="simButtons"><button class="btn" onclick="saveSimDue('${d.id}')">${simT("Enregistrer", "Save")}</button><button class="btn" onclick="settleSimDueByHand('${d.id}')">${d.change < 0 ? simT("Payer maintenant", "Pay now") : simT("Recevoir maintenant", "Receive now")}</button><button class="btn" onclick="deleteSimDue('${d.id}')">${simT("Supprimer", "Delete")}</button></div></div>` : ""}`).join("");
  return `<section><h4>${simT("Prochaines échéances", "Next dated sums")}</h4>${rows || `<div class="simNote">${simT("Aucune. Loyer, salaire, abonnement ou dette : l'horloge les applique à leur date.", "None. Rent, salary, subscription or debt: the clock applies them on their date.")}</div>`}
    ${ui.budget === "new:due" ? `<div class="simForm">${renderSimBudgetForm(window.simBudgetDraft, "draft")}<div class="simButtons"><button class="btn" onclick="addSimBudgetLine()">${simT("Ajouter", "Add")}</button></div></div>` : ""}
    <div class="simButtons"><button class="btn" onclick="openSimBudget('new:due')">${ui.budget === "new:due" ? simT("Annuler", "Cancel") : simT("+ Rentrée ou dépense", "+ Income or expense")}</button></div></section>`;
}
function addSimBudgetLine() {
  let why = "", d = window.simBudgetDraft;
  if(!d) return;
  changeSimByHand(sim => { why = acceptSimLine(sim, normalizeSimAsk(d), getSimNow(getNotebookDataForScope("bible"))); if(!why) getSimUi().budget = ""; });
  if(why) showStoryDriveNotice(why);
}
function saveSimDue(id) {
  let d = normalizeSimAsk({...window.simBudgetDraft, type: "due"}), had = getLifeSim().dues.find(x => x.id === id), iso = getSimIsoDate(d.date);
  if(!had) return;
  if(!d.name || !d.change || (!iso && !had.owed)) return showStoryDriveNotice(simT("Il faut un nom, un montant et une date.", "It needs a name, an amount and a date."));
  changeSimByHand(sim => {
    let x = sim.dues.find(x => x.id === id);
    if(!x) return;
    if(iso && d.date !== formatSimIso(x.date)) { x.date = getSimDueTime(d.date, d.change, d.auto); x.day = new Date(x.date).getDate(); }
    Object.assign(x, {name: d.name, change: d.change, every: d.every, auto: d.auto, to: d.to, rev: x.rev + 1});
    getSimUi().budget = "";
  });
}
function settleSimDueByHand(id) {
  let data = getNotebookDataForScope("bible"), d = getLifeSim().dues.find(x => x.id === id), money = getSimMoney(data), n = d && (d.owed || -d.change);
  if(!d) return;
  if(d.change < 0 && (!money || money.amount < n)) return showStoryDriveNotice(simT("Pas assez d'argent.", "Not enough money."));
  changeSimByHand((sim, values, data) => { let x = sim.dues.find(x => x.id === id); x.rev++; paySimDue(sim, data, id, 0, "", getSimNow(data)); getSimUi().budget = ""; });
}
function deleteSimDue(id) { changeSimByHand(sim => { dropSimLine(sim, id); getSimUi().budget = ""; }); }

// ── Commitments ──
function getSimJobTone(j) { return j.state === "fine" ? "isUp" : ["fired", "quit"].includes(j.state) ? "isDown" : "isWarn"; }
function renderSimJobs(sim, t) {
  let ui = getSimUi();
  return `<section><h4>${simT("Engagements", "Commitments")}</h4>${sim.jobs.map(j => {
    let now = getSimSessionNow(j, t), rec = now && j.log.find(x => x.t === now.t), missing = now && !rec?.at && rec?.is !== "excused";
    return `<button class="simMoodLine" onclick="openSimJob('${j.id}')"><span>${escapeHtml(j.name)}<small>${escapeHtml(describeSimJobDays(j))}, ${j.from}–${j.to}${j.place ? ", " + escapeHtml(j.place) : ""}</small>${missing ? `<small class="isDown">${simT("En cours maintenant, tu n'y es pas.", "Going on now, you are not there.")}</small>` : ""}</span><b class="${getSimJobTone(j)}">${simT(...SIM_JOB_STATES[j.state])}</b></button>`;
  }).join("") || `<div class="simNote">${simT("Aucun. Un emploi ou des cours demandent ta présence à des heures précises.", "None. A job or classes require you at precise hours.")}</div>`}
    ${ui.budget === "new:job" ? `<div class="simForm">${renderSimBudgetForm(window.simBudgetDraft, "draft")}<div class="simButtons"><button class="btn" onclick="addSimBudgetLine()">${simT("Ajouter", "Add")}</button></div></div>` : ""}
    <div class="simButtons"><button class="btn" onclick="openSimBudget('new:job')">${ui.budget === "new:job" ? simT("Annuler", "Cancel") : simT("+ Engagement", "+ Commitment")}</button></div></section>`;
}
function renderSimJobPage(sim, j, t) {
  let ui = getSimUi(), unit = getSimMoney(getNotebookDataForScope("bible"))?.unit, pay = sim.dues.find(d => d.job === j.id && d.change > 0), open = isSimJobOpen(j), row = (name, note, value = "", cls = "") => `<div class="simMoodLine"><span>${name}<small>${note}</small></span><b class="${cls}">${value}</b></div>`;
  let hour = x => new Date(x).toTimeString().slice(0, 5), tone = {present: "isUp", excused: "isUp", late: "isWarn", todo: "isWarn", absent: "isDown", "?": ""};
  let form = ui.budget === "edit:" + j.id, days = [...j.log].reverse().slice(0, 14).map(x => `<button class="simMoodLine" aria-expanded="${ui.budget === "day:" + x.t}" onclick="openSimBudget('day:${x.t}')"><span>${escapeHtml(formatSimDay(x.t))}<small>${[x.is === "late" && x.at ? simT("arrivée à ", "arrived at ") + hour(x.at) : "", escapeHtml(x.note), x.hand ? simT("corrigé par toi", "corrected by you") : ""].filter(Boolean).join(" · ")}</small></span><b class="${tone[x.is]}">${simT(...SIM_DAY_STATES[x.is])}</b></button>
    ${ui.budget === "day:" + x.t ? `<div class="simForm"><label class="simField"><span>${simT("Ce jour-là", "That day")}</span><select onchange="setSimJobDay('${j.id}',${x.t},this.value)">${simOptions(["present", "late", "absent", "excused"].map(k => [k, simT(...SIM_DAY_STATES[k])]).concat(["todo", "?"].includes(x.is) ? [[x.is, simT(...SIM_DAY_STATES[x.is])]] : []), x.is)}</select></label></div>` : ""}`).join("");
  return `<div class="simButtons"><button class="btn" onclick="openSimJob('')">${simT("← Page Vie", "← Life page")}</button></div><h3>${escapeHtml(j.name)}</h3>${j.boss ? `<div class="simNote">${simT("Responsable : ", "In charge: ")}${escapeHtml(j.boss)}</div>` : ""}
    <section><h4>${j.kind === "job" ? simT("Le contrat", "The contract") : simT("Les cours", "The classes")}</h4>${form ? `<div class="simForm">${renderSimBudgetForm(window.simBudgetDraft, "draft")}<div class="simButtons"><button class="btn" onclick="saveSimJob('${j.id}')">${simT("Enregistrer", "Save")}</button><button class="btn" onclick="openSimBudget('${ui.budget}')">${simT("Annuler", "Cancel")}</button></div></div>` : row(simT("Horaires", "Hours"), `${escapeHtml(describeSimJobDays(j))}, ${j.from}–${j.to}`) + (j.place ? row(simT("Lieu", "Place"), escapeHtml(j.place)) : "")
      + (pay ? row(open ? simT("Salaire", "Salary") : simT("Dernière paie", "Final pay"), `${simT("le ", "on ")}${escapeHtml(formatSimDay(pay.date))}${pay.every ? ", " + simT(...SIM_EVERY[pay.every]) : ""}`, escapeHtml(formatSimMove(pay.change, unit)), "isUp") : "")
      + j.tasks.filter(x => !x.done).map(x => row(simT("À rendre", "To hand in"), escapeHtml(x.what) + (x.t ? ", " + escapeHtml(formatSimDay(x.t)) + ", " + hour(x.t) : ""), !x.t ? "" : x.t < t ? simT("en retard", "late") : x.t - t < SIM_DAY_MS ? simT("moins d'un jour", "less than a day") : simT(`dans ${Math.floor((x.t - t) / SIM_DAY_MS)} j`, `in ${Math.floor((x.t - t) / SIM_DAY_MS)} d`), x.t && x.t < t ? "isDown" : "")).join("")}</section>
    <section><h4>${simT("Ce que l'application a noté", "What the app noted")}</h4>${days ? days + `<div class="simNote">${simT("Touche un jour pour le corriger.", "Tap a day to correct it.")}</div>` : `<div class="simNote">${simT("Rien encore : tes présences, retards et absences apparaîtront ici.", "Nothing yet: your presence, delays and absences will show here.")}</div>`}</section>
    <section><h4>${simT("Ta situation", "Your position")}</h4><div class="simLine"><b class="${getSimJobTone(j)}">${simT(...SIM_JOB_STATES[j.state])}</b></div>${j.said ? `<div class="simDetail"><blockquote>« ${escapeHtml(j.said)} »</blockquote>${j.saidT ? `<div class="simNote">${escapeHtml(formatSimDay(j.saidT))}</div>` : ""}</div>` : ""}
      <div class="simNote">${open ? simT("C'est l'IA qui décide, dans l'histoire, selon les faits notés et le caractère du responsable. En cas de renvoi, le salaire s'arrête et les jours travaillés sont payés.", "The AI decides, in the story, from the facts noted and the character of the person in charge. If dismissed, the salary stops and the days worked are paid.") : simT("C'est terminé.", "It is over.")}</div>
      <div class="simButtons">${open && !form ? `<button class="btn" onclick="openSimBudget('edit:${j.id}')">${simT("Modifier", "Edit")}</button>` : ""}${open ? `<button class="btn" onclick="quitSimJob('${j.id}')">${j.kind === "job" ? simT("Démissionner", "Resign") : simT("Arrêter", "Stop")}</button>` : ""}<button class="btn" onclick="deleteSimJob('${j.id}')">${simT("Supprimer", "Delete")}</button></div></section>`;
}
function setSimJobDay(id, t, is) {
  changeSimByHand(sim => { let j = sim.jobs.find(j => j.id === id), x = j?.log.find(x => x.t === t); if(!x || !SIM_DAY_STATES[is]) return; Object.assign(x, {is, at: is === "present" ? x.t : is === "late" ? Math.max(x.at, x.t) : 0, hand: true}); j.rev++; getSimUi().budget = ""; });
}
function saveSimJob(id) {
  let d = normalizeSimAsk({...window.simBudgetDraft, type: "job"}), pays = d.kind === "job" && d.pay > 0;
  if(!d.name || !d.days.length || (pays && !d.date)) return showStoryDriveNotice(simT("Il faut un nom, un jour au moins et, avec un salaire, la date de la prochaine paie.", "It needs a name, one day at least and, with a salary, the date of the next pay."));
  changeSimByHand(sim => {
    let j = sim.jobs.find(j => j.id === id), due = sim.dues.find(x => x.job === id && x.change > 0);
    if(!j) return;
    // New hours: the past is not judged with them.
    if(j.from !== d.from || j.to !== d.to_ || j.days.join() !== d.days.join()) j.since = getSimNow(getNotebookDataForScope("bible"));
    Object.assign(j, {kind: d.kind, name: d.name, boss: d.boss, place: d.place, days: d.days, from: d.from, to: d.to_, rev: j.rev + 1});
    let date = getSimDueTime(d.date, 1, true), name = simT("Salaire : ", "Salary: ") + d.name;
    if(!pays) { if(due) dropSimLine(sim, due.id); }
    else if(due) Object.assign(due, {name, change: d.pay, every: d.every, to: d.to, rev: due.rev + 1, ...(formatSimIso(due.date) === d.date ? {} : {date, day: new Date(date).getDate()})});
    else sim.dues.push(normalizeSimDue({name, change: d.pay, every: d.every, date, to: d.to, job: id, rev: 1}));
    getSimUi().budget = "";
  });
}
function quitSimJob(id) {
  if(!confirm(simT("Quitter cet engagement ? Le salaire s'arrête et les jours travaillés sont payés.", "Leave this commitment? The salary stops and the days worked are paid."))) return;
  changeSimByHand(sim => { let j = sim.jobs.find(j => j.id === id); if(j) { endSimJob(sim, j, "quit", getSimNow(getNotebookDataForScope("bible"))); j.rev++; for(let d of sim.dues) if(d.job === id) d.rev++; } });
}
function deleteSimJob(id) {
  if(!confirm(simT("Supprimer cet engagement et sa paie ?", "Delete this commitment and its pay?"))) return;
  changeSimByHand(sim => { for(let d of sim.dues.filter(d => d.job === id)) dropSimLine(sim, d.id); sim.jobs = sim.jobs.filter(j => j.id !== id); sim.dropped = [...sim.dropped, id].slice(-60); getSimUi().job = ""; });
}

// ── Movements ──
function renderSimMoves(sim) {
  let ui = getSimUi(), unit = getSimMoney(getNotebookDataForScope("bible"))?.unit;
  if(!sim.moves.length || !isBibleTracked("<Life>", "Money")) return "";
  let how = m => m.b * m.c < 0 ? (m.b < 0 ? simT("du compte vers le liquide", "from the account to cash") : simT("du liquide vers le compte", "from cash to the account")) : sim.banks !== true ? "" : m.b && m.c ? simT("compte et liquide", "account and cash") : m.c ? simT("en liquide", "in cash") : m.b < 0 ? simT("du compte", "from the account") : simT("sur le compte", "into the account");
  return `<section><h4>${simT("Derniers mouvements", "Last movements")}</h4>${[...sim.moves].reverse().slice(0, 8).map(m => {
    let n = m.b * m.c < 0 ? Math.abs(m.b) : m.b + m.c, one = m.b * m.c <= 0;
    return `<button class="simMoodLine" aria-expanded="${ui.budget === "m:" + m.id}" onclick="openSimBudget('m:${m.id}')"><span>${escapeHtml(m.w)}<small>${[m.t ? escapeHtml(formatSimDay(m.t)) + ", " + new Date(m.t).toTimeString().slice(0, 5) : "", how(m)].filter(Boolean).join(", ")}</small></span><b class="${m.b * m.c < 0 ? "" : n < 0 ? "" : "isUp"}">${escapeHtml(m.b * m.c < 0 ? formatSimSum(n, unit) : formatSimMove(n, unit))}</b></button>
    ${ui.budget === "m:" + m.id ? `<div class="simForm">${one ? `<label class="simField"><span>${simT("Montant exact", "Exact amount")}</span><span><input class="simNumber" type="number" min="0" step="any" value="${Math.abs(n)}" onchange="fixSimMove('${m.id}',this.value)"> ${escapeHtml(unit || "")}</span></label>` : ""}<div class="simButtons"><button class="btn" onclick="fixSimMove('${m.id}',0)">${simT("Annuler ce mouvement", "Undo this movement")}</button></div></div>` : ""}`;
  }).join("")}<div class="simNote">${simT("Touche un mouvement pour le corriger ou l'annuler.", "Tap a movement to correct or undo it.")}</div></section>`;
}
// The difference goes to the sums; 0 removes the movement.
function fixSimMove(id, value) {
  if(value === "" || !Number.isFinite(Number(value))) return;
  changeSimByHand((sim, values, data) => {
    let m = sim.moves.find(m => m.id === id), n = Math.abs(Number(value));
    if(!m || !getSimMoney(data)) return;
    let b = Math.sign(m.b) * (n ? n : 0), c = Math.sign(m.c) * (n ? n : 0);
    if(getSimMoney(data).split) addSimSums(data, b - m.b, c - m.c);
    else setSimSum(data, getSimMoney(data).at.cash ? "cash" : "bank", Math.round((getSimMoney(data).amount + b + c - m.b - m.c) * 100) / 100);
    if(n) Object.assign(m, {b, c}); else sim.moves = sim.moves.filter(x => x !== m);
    getSimUi().budget = "";
  });
}
