// Story Bible: the world state that is not (yet) managed by dedicated app modules.
// Each section is a free-text sheet, updated by the AI after the turns that touch it.
// Trackers get migrated out of here into app-managed JS objects over time (see docs/SPEC.md).

const BIBLE_SECTIONS = [
  { id: "hero", title: "Hero", hint: "The hero: name, appearance, physical and mental condition, inventory." },
  { id: "characters", title: "Characters", hint: "Other characters: who they are, attitude toward the hero, current whereabouts." },
  { id: "locations", title: "Locations", hint: "Known places and how they connect." },
  { id: "plot", title: "Plot", hint: "Key events, open threads, goals." },
];

const BIBLE_SECTION_IDS = BIBLE_SECTIONS.map((s) => s.id);

function emptyBible() {
  const bible = {};
  for (const id of BIBLE_SECTION_IDS) bible[id] = "";
  return bible;
}

// Only keeps known sections, as strings. Used when importing a file.
function sanitizeBible(raw) {
  const bible = emptyBible();
  if (raw && typeof raw === "object") {
    for (const id of BIBLE_SECTION_IDS) if (typeof raw[id] === "string") bible[id] = raw[id];
  }
  return bible;
}

// The bible as text for the narration prompt.
function bibleToPrompt(bible) {
  const blocks = [];
  for (const s of BIBLE_SECTIONS) {
    const text = (bible[s.id] || "").trim();
    if (text) blocks.push(`## ${s.title}\n${text}`);
  }
  return blocks.join("\n\n") || "(Empty: nothing is established yet.)";
}
