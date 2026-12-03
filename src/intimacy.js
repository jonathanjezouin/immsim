// Intimate scenes (milestone C10). The app keeps the facts (who, what is worn in which order, what is bare, which marks show,
// how the hero feels about their body); the AI writes the scene. Adults only: the gate is the hero's `adult` flag, which the AI
// cannot change after the first turn, plus the AI's own statement that the partner is an adult. No number reaches the prompt.
"use strict";

const Intimacy = (() => {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const layerOf = (t) => Math.max(...t.occupies.map((s) => CLOTHING_SLOTS[s]));
  const cleanTone = (t) => (typeof t === "string" && INTIMACY_TONES[t] ? t : INTIMACY_DEFAULT_TONE);

  const create = (tone) => ({ tone: cleanTone(tone), scene: null });

  // The `intimacy` field of the footer -> { action: "begin"|"end"|null, partner, refused: reason|null }. Nothing happens for a hero who is not an adult.
  function parse(raw, ctx) {
    const out = { action: null, partner: null, refused: null };
    if (!ctx || !ctx.adult || !raw || typeof raw !== "object" || Array.isArray(raw)) return out;
    const action = String(raw.scene || "none").trim().toLowerCase();
    if (!INTIMACY_SCENE_ACTIONS.includes(action) || action === "none") return out;
    if (action === "end") { out.action = ctx.active ? "end" : null; return out; }
    if (ctx.active) return out; // already in a scene
    if (raw.partner_adult !== true) { out.refused = "partner_not_adult"; return out; }
    out.action = "begin";
    out.partner = typeof raw.partner === "string" && raw.partner.trim() ? raw.partner.trim().replace(/[\[\]{}]/g, "").slice(0, INTIMACY_PARTNER_MAX) : "the partner";
    return out;
  }

  // Applies the parsed action to the state: returns { state, notes }.
  function apply(state, parsed, clockMs, adult) {
    const s0 = state || create();
    if (!adult && s0.scene) return { state: Object.assign(clone(s0), { scene: null }), notes: [] };
    if (parsed.refused) {
      const who = parsed.partner || "That person";
      const text = {
        partner_not_adult: "No intimate scene was started: the app needs the other person to be stated as an adult.",
        partner_unknown: `No intimate scene was started: ${who} is not in the list of people. Introduce them first (npcs meet) and let the story build the relationship.`,
        partner_absent: `No intimate scene was started: ${who} is not here (npcs arrive first).`,
        partner_minor: `No intimate scene was started: ${who} is under 18 according to the app. This never happens.`,
        partner_unwilling: `No intimate scene was started: ${who} is not willing (not enough closeness, attraction or trust, or not interested). Show them declining in the story.`,
      };
      return { state: s0, notes: [text[parsed.refused] || text.partner_not_adult] };
    }
    if (parsed.action === "begin") return { state: Object.assign(clone(s0), { scene: { sinceMs: clockMs, partner: parsed.partner } }), notes: [] };
    if (parsed.action === "end") return { state: Object.assign(clone(s0), { scene: null }), notes: [] };
    return { state: s0, notes: [] };
  }

  // The worn items, outermost first: [{ id, label, covers }].
  function undressOrder(wardrobe) {
    const ids = [...new Set(Object.values(wardrobe.worn))];
    return ids
      .map((id) => ({ id, item: wardrobe.items[id], t: CLOTHING_TYPE_BY_ID[wardrobe.items[id].type] }))
      .filter((x) => x.t.family !== "jewellery" && x.t.family !== "bag")
      .sort((a, b) => layerOf(b.t) - layerOf(a.t))
      .map((x) => ({ id: x.id, label: Clothing.label(x.item), covers: x.t.covers.slice() }));
  }

  // How the hero feels about their body: { shy: [zones], easy: [zones], modest: bool, free: bool }.
  function feelings(sheet) {
    if (!sheet) return { shy: [], easy: [], modest: false, free: false };
    const zones = APPEARANCE_SHAME.zones;
    return {
      shy: zones.filter((z) => (sheet.bodyShame[z] ?? 15) >= INTIMACY_FEELING.shy),
      easy: zones.filter((z) => (sheet.bodyShame[z] ?? 15) <= INTIMACY_FEELING.easy),
      modest: sheet.modesty >= INTIMACY_FEELING.modest,
      free: sheet.modesty <= INTIMACY_FEELING.free,
    };
  }
  const zoneWord = (z) => (typeof MARK_ZONE_NAMES !== "undefined" && MARK_ZONE_NAMES[z]) || z;
  const list = (zs) => zs.map(zoneWord).join(", ");

  // The facts block, or "" when there is no scene or the hero is not an adult. ctx = { state, adult, wardrobe, sheet, body, marks }.
  function block(ctx) {
    const st = ctx && ctx.state;
    if (!st || !st.scene || !ctx.adult || !ctx.wardrobe) return "";
    const lines = ["# Intimate scene (adults only; facts from the app)"];
    lines.push(ctx.partner ? `With: ${ctx.partner.text}. The app judges them ${ctx.partner.level} (willing); if either stops being willing the scene stops. Never write anyone under 18.` : `With: ${st.scene.partner} (stated as an adult). Both are willing in the fiction; if either stops being willing the scene stops. Never write anyone under 18.`);
    lines.push("Tone: " + INTIMACY_TONES[cleanTone(st.tone)]);
    const order = undressOrder(ctx.wardrobe);
    if (order.length) lines.push("Worn now, outermost first: " + order.map((o) => `[${o.id}] ${o.label}`).join("; ") + ". A garment cannot come off while another over it still covers the same place.");
    else lines.push("The hero wears no clothes.");
    const ex = ClothingWear.describeExposure(ctx.wardrobe);
    if (ex.bare.length) lines.push("Bare now: " + list(ex.bare) + ".");
    if (ex.sheer.length) lines.push("Seen through the fabric: " + list(ex.sheer) + ".");
    if (ctx.marks) {
      const vis = Marks.visibility(ctx.marks, ctx.wardrobe);
      const shown = vis.filter((v) => v.showing !== "hidden").map((v) => Marks.label(v.mark));
      const hidden = vis.filter((v) => v.showing === "hidden").map((v) => Marks.label(v.mark));
      if (shown.length) lines.push("Marks in view: " + shown.join("; ") + ".");
      if (hidden.length) lines.push("Marks the clothes hide, to be seen once undressed: " + hidden.join("; ") + ".");
    }
    const f = feelings(ctx.sheet);
    const feel = [];
    if (f.shy.length) feel.push("self-conscious about their " + list(f.shy));
    if (f.easy.length) feel.push("at ease with their " + list(f.easy));
    if (f.modest) feel.push("modest by nature"); else if (f.free) feel.push("uninhibited by nature");
    if (feel.length) lines.push("How the hero feels about their body: " + feel.join("; ") + ".");
    if (ctx.body && ctx.body.bands && Number.isInteger(ctx.body.bands.desire)) {
      const band = BODY_TRACKER_BY_ID.desire.bands[ctx.body.bands.desire];
      lines.push("Desire now: " + (band && band.label ? band.label : "calm") + ".");
    }
    lines.push('Report the garments that come off or go on with the usual clothing actions so the app keeps the clothes true. Report time passing in the footer. When the scene is over, set intimacy {"scene": "end"}.');
    return lines.join("\n");
  }

  const jsonFields = ', "intimacy": {"scene": "none"}';
  const formatLines = [
    '- intimacy: {"scene": "begin" | "end" | "none", "partner_adult": true, "partner": "<name of a person from the People list>"}. Use "begin" only when an intimate scene between the hero and another ADULT starts: partner_adult true and the partner must be a listed person (introduce them with npcs meet first); the app decides whether they are willing, and refuses otherwise. Use "end" when it is over. Otherwise "none".',
  ];

  function sanitize(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const out = { tone: cleanTone(raw.tone), scene: null };
    const sc = raw.scene;
    if (sc !== null && sc !== undefined) {
      if (typeof sc !== "object" || !Number.isFinite(sc.sinceMs) || Math.abs(sc.sinceMs) > 1e15 || typeof sc.partner !== "string") return null;
      out.scene = { sinceMs: Math.round(sc.sinceMs), partner: sc.partner.replace(/[\[\]{}]/g, "").slice(0, INTIMACY_PARTNER_MAX) || "the partner" };
    }
    return out;
  }

  const debugText = (st) => "INTIMACY\n" + (st ? `tone ${st.tone}  scene ${st.scene ? "with " + st.scene.partner : "none"}` : "none");

  return { create, cleanTone, parse, apply, undressOrder, feelings, block, jsonFields, formatLines, sanitize, debugText };
})();
