// Story Bible vocabulary: the ONE place that knows how field labels, dates and
// keywords are written in English and in French.
//
// - Reading is always bilingual: lineValue / parseDate / tick* accept both
//   languages whatever the UI language is, so any saved story keeps working.
// - Writing a clock tick keeps the language of the line being rewritten.
// - toFrench() rewrites labels/dates/keywords left in English (older stories, or
//   an AI slip). It never touches the descriptive text itself.
//
// Plain JS, no DOM: covered by tests/bible-lang.test.js (node --test tests/*.test.js).
(function(global){
  "use strict";

  // Canonical (English) label -> French label written by the app and the prompts.
  var LABELS_FR = {
    "Name": "Nom",
    "Age / look": "Âge / apparence",
    "Look": "Apparence",
    "Traits": "Traits",
    "Becoming": "Évolution",
    "Pull / friction": "Attirance / freins",
    "Tastes": "Goûts",
    "Inventory": "Inventaire",
    "Where": "Lieu",
    "Body": "Corps",
    "Marks": "Marques",
    "Skills": "Compétences",
    "Needs": "Besoins",
    "Status": "Statut",
    "Now": "Humeur",
    "Relation / want": "Relation / envie",
    "Wearing now": "Tenue portée",
    "Wearing": "Tenue portée",
    "Condition": "État",
    "Stored": "Rangé",
    "Place": "Lieu",
    "Places": "Lieux",
    "Groups / factions / rules": "Groupes / factions / règles",
    "Done": "Terminé",
    "Open": "En cours",
    "Clock": "Horloge",
    "Weather": "Météo",
    "Schedule": "Emploi du temps",
    "Today": "Aujourd'hui",
    "Duties": "Tâches",
    "Money": "Argent"
  };
  var SECTIONS_FR = {
    "<Hero>": "<Héros>", "<Cast>": "<Personnages>", "<Outfit>": "<Tenue>",
    "<World>": "<Monde>", "<Plot>": "<Intrigue>", "<Life>": "<Vie>"
  };
  var WEEKDAYS_EN = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  var WEEKDAYS_LONG = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
  var WEEKDAYS_FR = ["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];
  var MONTHS_EN = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  var MONTHS_FR = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];

  // One pattern per month, both languages, abbreviated or not.
  var MONTH_PATTERNS = ["jan[a-z]*", "f[eé][bv][a-z]*", "mar(?:ch|s)?", "a[pv]r[a-z]*", "ma[iy]", "jui?ne?", "jui?l[a-z]*",
    "a(?:ug[a-z]*|o[uû]t)", "sep[a-z]*", "oct[a-z]*", "nov[a-z]*", "d[eé]c[a-zé]*"];
  var TIME = "(\\d{1,2})\\s?(?:[:h]\\s?(\\d{2})|h(?![a-zà-ÿ]))";
  var DATE_RE = new RegExp("(\\d{1,2})(?:er|st|nd|rd|th)?\\s+(" + MONTH_PATTERNS.join("|") + ")\\.?\\s*(\\d{3,4}(?!\\d|\\s?[:h]))?,?\\s*(?:(?:à|at)\\s+)?" + TIME, "i");
  var TIME_RE = new RegExp(TIME, "i");

  function str(v){ return (v === undefined || v === null) ? "" : String(v); }
  function pad(n){ return String(n).padStart(2, "0"); }
  function labelPattern(text){
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s*\/\s*/g, "\\s*/\\s*").replace(/'/g, "['’]").replace(/É/g, "[ÉéEe]").replace(/ /g, "\\s+");
  }
  function lineRegex(label){
    var fr = LABELS_FR[label];
    var alternatives = labelPattern(label) + (fr && fr !== label ? "|" + labelPattern(fr) : "");
    // [^\S\n] = any space but a line break: an empty field must not swallow the next line.
    return new RegExp("^([^\\S\\n]*(" + alternatives + ")[^\\S\\n]*:[^\\S\\n]*)(.*)$", "im");
  }

  // ── Lines ──
  function lineValue(content, label){
    var m = str(content).match(lineRegex(label));
    return m ? m[3].trim() : "";
  }
  function setLineValue(content, label, value){
    return str(content).replace(lineRegex(label), function(all, head){ return head.replace(/:$/, ": ") + value; });
  }
  function isFrenchLine(content, label){
    var m = str(content).match(lineRegex(label));
    return !!m && m[2].toLowerCase() !== label.toLowerCase();
  }
  function isNone(value){ return /^(none|aucune?|néant)\.?$/i.test(str(value).trim()); }
  function isUnknown(value){ return /^(not discovered|unknown|inconnue?s?|non découverte?|n\/?a)\.?$/i.test(str(value).trim()); }
  function sectionName(title, french){ return (french && SECTIONS_FR[title]) || title; }

  // ── Dates ──
  function monthIndex(name){
    for(var i = 0; i < 12; i++) if(new RegExp("^(?:" + MONTH_PATTERNS[i] + ")$", "i").test(name)) return i;
    return -1;
  }
  function buildDate(year, month, day, hh, mm){
    if(month < 0 || hh > 23 || mm > 59) return null;
    var d = new Date(year, month, day, hh, mm);
    return (d.getFullYear() === year && d.getMonth() === month && d.getDate() === day) ? d : null;
  }
  function parseFullDate(text, refDate){
    var s = str(text);
    var m = s.match(DATE_RE);
    if(m) return buildDate(m[3] ? Number(m[3]) : (refDate || new Date()).getFullYear(), monthIndex(m[2]), Number(m[1]), Number(m[4]), Number(m[5] || 0));
    var iso = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})[T\s]+(\d{1,2}):(\d{2})/);
    return iso ? buildDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), Number(iso[4]), Number(iso[5])) : null;
  }
  // Full date, or a bare time taken as "that time on refDate's day".
  function parseDate(text, refDate){
    var s = str(text);
    if(DATE_RE.test(s)) return parseFullDate(s, refDate);
    var full = parseFullDate(s, refDate);
    if(full) return full;
    var t = refDate && s.match(TIME_RE);
    return t ? buildDate(refDate.getFullYear(), refDate.getMonth(), refDate.getDate(), Number(t[1]), Number(t[2] || 0)) : null;
  }
  function parseClock(content){
    var m = str(content).match(/(?:Clock|Horloge)\s*:([^\n]*)/i);
    return m ? parseFullDate(m[1]) : null;
  }
  function formatDate(date, french){
    var wd = (french ? WEEKDAYS_FR : WEEKDAYS_EN)[date.getDay()];
    var mo = (french ? MONTHS_FR : MONTHS_EN)[date.getMonth()];
    var day = french && date.getDate() === 1 ? "1er" : date.getDate();
    return wd + " " + day + " " + mo + " " + date.getFullYear() + ", " + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  // "lundi 12 mai 2024" when the 12th is a Sunday: the date wins, the weekday is corrected.
  function fixWeekdays(text){
    return str(text).replace(/(^|[^\p{L}])(\p{L}{3,9})(\.?,?\s+)(\d{1,2})(er)?(\s+)(\p{L}{3,9})(\.?\s+)(\d{4})(?!\d)/gu, function(m, before, wd, s1, day, er, s2, mo, s3, year){
      var w = wd.toLowerCase(), month = monthIndex(mo);
      var fr = WEEKDAYS_FR.indexOf(w), en = WEEKDAYS_EN.findIndex(function(d){ return d.toLowerCase() === w; }), full = WEEKDAYS_LONG.indexOf(w);
      if(month < 0 || (fr < 0 && en < 0 && full < 0)) return m;
      var d = buildDate(Number(year), month, Number(day), 0, 0);
      if(!d) return m;
      var right = (fr >= 0 ? WEEKDAYS_FR : en >= 0 ? WEEKDAYS_EN : WEEKDAYS_LONG)[d.getDay()];
      if(right.toLowerCase() === w) return m;
      if(/^\p{Lu}/u.test(wd)) right = right.charAt(0).toUpperCase() + right.slice(1);
      return before + right + s1 + day + (er || "") + s2 + mo + s3 + year;
    });
  }

  // ── Clock ticks (structured values only, prose is left to the AI) ──
  function tickStatus(value, nowDate, elapsedH, french){
    var raw = str(value).trim();
    if(!raw || isNone(raw)) return { value: raw, changed: false, expired: 0 };
    var expired = 0;
    var kept = [];
    raw.split(";").map(function(s){ return s.trim(); }).filter(Boolean).forEach(function(seg){
      var dur = seg.match(/\((\d+(?:\.\d+)?)\s*(h|hrs?|hours?|d|days?)\s+(?:left|remaining)\)/i)
        || seg.match(/\((?:il\s+)?(?:reste|encore)\s+(\d+(?:[.,]\d+)?)\s*(h|heures?|j|jours?)\)/i);
      if(dur) {
        var left = Number(dur[1].replace(",", ".")) * (/^[dj]/i.test(dur[2]) ? 24 : 1) - elapsedH;
        if(left <= 0) { expired++; return; }
        var inDays = left >= 48;
        var n = Math.max(1, Math.round(inDays ? left / 24 : left));
        kept.push(seg.replace(dur[0], french ? "(reste " + n + (inDays ? " j)" : " h)") : "(" + n + (inDays ? "d" : "h") + " left)"));
        return;
      }
      var until = seg.match(/(?:until|jusqu['’](?:au|à))\s+([^;)]+)/i);
      var end = until && parseDate(until[1], nowDate);
      if(end && end.getTime() <= nowDate.getTime()) { expired++; return; }
      kept.push(seg);
    });
    var out = kept.length ? kept.join("; ") : (french ? "aucun" : "none");
    return { value: out, changed: out !== raw, expired: expired };
  }
  function tickDuties(value, nowDate, french){
    var raw = str(value);
    var overdueCount = 0;
    var out = raw.split(";").map(function(s){ return s.trim(); }).filter(Boolean).map(function(seg){
      if(/overdue/i.test(seg) || /(?:\(\s*|[—–-]\s*)en retard/i.test(seg)) return seg;
      var due = seg.match(/(?:\bdue|échéance|echeance|pour le|avant le)\s*:?\s+(.+)$/i);
      var date = due && parseDate(due[1], nowDate);
      if(!date || date.getTime() > nowDate.getTime()) return seg;
      overdueCount++;
      return seg + (french ? " (en retard)" : " (overdue)");
    });
    return { value: overdueCount ? out.join("; ") : raw, changed: overdueCount > 0, overdueCount: overdueCount };
  }
  // Status text without its end time, for the compact HUD.
  function stripUntil(text){
    return str(text).replace(/\s*\((?:until|jusqu['’](?:au|à))\s[^)]*\)\s*/i, "").replace(/\s*\([^)]*(?:left|remaining)\)\s*/i, "").replace(/\s*\((?:il\s+)?(?:reste|encore)\s[^)]*\)\s*/i, "").trim();
  }

  // ── English protocol -> French ──
  var EN_BY_LOWER = {};
  Object.keys(LABELS_FR).forEach(function(k){ EN_BY_LOWER[k.toLowerCase().replace(/\s*\/\s*/g, " / ")] = k; });
  var EN_DATE_RE = /\b(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?,?\s+)?\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{3,4},?\s+\d{1,2}:\d{2}/g;

  function valueToFrench(label, value){
    var v = value.replace(EN_DATE_RE, function(m){ var d = parseFullDate(m); return d ? formatDate(d, true) : m; });
    if(/^none\.?$/i.test(v.trim())) return "aucun";
    if(/^not discovered\.?$/i.test(v.trim())) return "Inconnu";
    if(label === "Status") {
      v = v.replace(/\binactive\b/gi, "inactif").replace(/^active\b/i, "actif")
        .replace(/\buntil\s+(?=\d{1,2}:\d{2})/gi, "jusqu'à ").replace(/\buntil\s+/gi, "jusqu'au ")
        .replace(/\((\d+(?:\.\d+)?)\s*(h|d)[a-z]*\s+(?:left|remaining)\)/gi, function(m, n, u){ return "(reste " + n + (/d/i.test(u) ? " j)" : " h)"); });
    } else if(label === "Duties") {
      v = v.replace(/([—–-]\s*)due\s+/gi, "$1échéance ").replace(/\boverdue\b/gi, "en retard");
    } else if(label === "Needs") {
      v = v.replace(/\bEnergy\b/gi, "Énergie").replace(/\bFood\b/gi, "Satiété").replace(/\bHygiene\b/gi, "Hygiène");
    } else if(label === "Schedule") {
      // Only next to another day or an hour: "Mon" alone is also a French word.
      v = v.replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b(?=\s*[-–\/]\s*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b|\s+\d)/g, "\u0001$1")
        .replace(/(\u0001(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s*[-–\/]\s*)\u0001?(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/g, "$1\u0001$2")
        .replace(/\u0001(\w{3})/g, function(m, d){ return WEEKDAYS_FR[WEEKDAYS_EN.indexOf(d)]; });
    }
    return v;
  }
  function toFrench(text){
    return str(text).split("\n").map(function(line){
      var m = line.match(/^(\s*(?:[-*•]\s+)?)([A-Za-z][A-Za-z \/]{1,28}?)\s*:\s*(.*)$/);
      var label = m && EN_BY_LOWER[m[2].trim().toLowerCase().replace(/\s*\/\s*/g, " / ")];
      if(!label) return line;
      return (m[1] + LABELS_FR[label] + " : " + valueToFrench(label, m[3])).replace(/\s+$/, "");
    }).join("\n");
  }
  // Is this saved text written in French (whatever its labels)? Lets an English
  // story be opened with the French interface without being altered.
  function looksFrench(text){
    var s = " " + str(text).toLowerCase() + " ";
    var fr = (s.match(/[éèêàçùœ]|[ '’](?:le|la|les|une?|des|du|est|et|dans|avec|pour|sur)(?= )/g) || []).length;
    var en = (s.match(/ (?:the|an|of|and|is|with|to|his|her|in|for|from)(?= )/g) || []).length;
    return fr > en;
  }

  var api = {
    LABELS_FR: LABELS_FR, lineValue: lineValue, setLineValue: setLineValue, isFrenchLine: isFrenchLine,
    fixWeekdays: fixWeekdays, isNone: isNone, isUnknown: isUnknown, sectionName: sectionName, parseDate: parseDate, parseClock: parseClock,
    formatDate: formatDate, tickStatus: tickStatus, tickDuties: tickDuties, stripUntil: stripUntil,
    toFrench: toFrench, looksFrench: looksFrench
  };
  global.BibleLang = api;
  if(typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
