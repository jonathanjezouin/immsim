// Where the hero is (prerequisite P1 of the clothing plan, docs/PLAN-clothing.md): a coarse place, declared by the AI in
// the footer of every turn and kept by the app. Containers (wardrobe, laundry basket, locker...), shops and the climate
// hang on it. Pure logic: no DOM, no AI call.
//
// A place is { kind, name }: `kind` is one of PLACE_KINDS, `name` a short free text ("the kitchen of the flat").

const PLACE_KINDS = ["home", "work", "street", "transit", "shop", "venue", "outdoors", "other"];
const PLACE_NAME_MAX = 60;

// Words the AI may use for a kind (or inside a name when it gives no kind).
const PLACE_ALIASES = {
  home: ["home", "house", "flat", "apartment", "bedroom", "kitchen", "bathroom", "living room", "studio", "dorm", "room"],
  work: ["work", "office", "workplace", "factory", "school", "university", "classroom", "workshop", "warehouse", "hospital", "site"],
  street: ["street", "road", "pavement", "sidewalk", "square", "alley", "crossing"],
  transit: ["transit", "metro", "subway", "bus", "train", "tram", "car", "taxi", "station", "platform", "plane", "ferry"],
  shop: ["shop", "store", "market", "supermarket", "boutique", "mall", "pharmacy", "bakery"],
  venue: ["venue", "restaurant", "cafe", "bar", "pub", "club", "cinema", "theatre", "gym", "church", "museum", "library", "party", "hotel"],
  outdoors: ["outdoors", "park", "beach", "forest", "mountain", "garden", "field", "river", "lake", "trail"],
};

const Place = (() => {
  const kindOf = (word) => {
    const w = String(word || "").trim().toLowerCase();
    if (PLACE_KINDS.includes(w)) return w;
    for (const kind of Object.keys(PLACE_ALIASES)) if (PLACE_ALIASES[kind].includes(w)) return kind;
    return null;
  };

  // Looks for an alias as a whole word inside a free text.
  const kindInText = (text) => {
    const t = " " + String(text || "").toLowerCase().replace(/[^a-z ]/g, " ") + " ";
    for (const kind of Object.keys(PLACE_ALIASES)) for (const alias of PLACE_ALIASES[kind]) if (t.includes(" " + alias + " ")) return kind;
    return null;
  };

  const cleanName = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, PLACE_NAME_MAX) : "");

  // Any value from the AI -> { kind, name }, or null when it says nothing usable. Never throws.
  //   "home"                  -> { kind: "home", name: "home" }
  //   "the office on 5th"     -> { kind: "work", name: "the office on 5th" }
  //   { kind: "bar", name: "" } -> { kind: "venue", name: "bar" }
  function normalize(raw) {
    if (typeof raw === "string") {
      const name = cleanName(raw);
      if (!name) return null;
      return { kind: kindOf(name) || kindInText(name) || "other", name };
    }
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const name = cleanName(raw.name);
    const given = typeof raw.kind === "string" ? raw.kind : "";
    const kind = kindOf(given) || kindInText(name) || (given ? "other" : null);
    if (!kind) return name ? { kind: "other", name } : null;
    return { kind, name: name || cleanName(given) || kind };
  }

  const same = (a, b) => !!a && !!b && a.kind === b.kind && a.name === b.name;

  // One line for the prompts. Empty when the place is unknown.
  function toPrompt(place) {
    if (!place) return "";
    const detail = place.name && place.name.toLowerCase() !== place.kind ? ` (${place.name})` : "";
    return `Hero is at: ${place.kind}${detail}.`;
  }

  // The block inserted in the narration prompt.
  function block(place) {
    return [
      "# Where the hero is (kept by the app)",
      place ? toPrompt(place) : "Not known yet: say where the hero is at the end of your paragraph.",
      "Keep this place unless the story moves the hero.",
    ].join("\n");
  }

  const jsonFields = ', "place": {"kind": <kind>, "name": <short text>}';
  const formatLines = [
    "- place: where the hero is at the END of your paragraph. kind is one of " + PLACE_KINDS.join(", ") + "; name is a short text such as \"the kitchen of the flat\". Repeat the current place if the hero did not move.",
  ];

  return { normalize, same, toPrompt, block, jsonFields, formatLines, kindOf };
})();
