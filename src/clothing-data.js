// Pure data of the clothing module (docs/DESIGN-clothing.md, milestone C1): zones, slots, garment types, fabrics, colours,
// brand tiers, means, defects, origins. All tuning lives here; numbers are placeholders to adjust in play.
// Scales 0..1 unless stated. Not loaded by the app until the clothing module is wired into the game (milestone C6).

const CLOTHING_ZONES = [
  "hair", "face", "neck", "shoulders", "chest", "back", "upperArms", "forearms", "hands",
  "belly", "hips", "buttocks", "groin", "thighs", "knees", "calves", "ankles", "feet",
];

// Slots a garment occupies, with their layer (0 closest to the skin). Two worn items cannot occupy the same slot.
const CLOTHING_SLOTS = {
  underTop: 0, underBottom: 0, socks: 0,
  baseTop: 1, baseBottom: 1, shoes: 1,
  midTop: 2, head: 2, neck: 2, hands: 2, waist: 2, wrist: 2, wristJewel: 2, finger: 2, ear: 2, neckJewel: 2, noseJewel: 2, lipJewel: 2, browJewel: 2, navelJewel: 2, nippleJewel: 2,
  outer: 3, bag: 4,
};

const CLOTHING_REGISTERS = ["sport", "casual", "smart_casual", "formal", "evening", "party", "work_office", "work_manual", "uniform", "beach", "home", "sleep"];

// Families, with the number of items a starting wardrobe has (before the means and the pool weights are applied).
const CLOTHING_FAMILIES = {
  top: { count: [5, 9], sizeKind: "top" },
  knit: { count: [1, 3], sizeKind: "top" },
  bottom: { count: [3, 6], sizeKind: "bottom" },
  dress: { count: [0, 3], sizeKind: "top" },
  jacket: { count: [0, 1], sizeKind: "top" },
  outer: { count: [1, 3], sizeKind: "top" },
  underTop: { count: [5, 8], sizeKind: "underwear" },
  underBottom: { count: [7, 10], sizeKind: "underwear" },
  socks: { count: [6, 10], sizeKind: "underwear" },
  shoes: { count: [3, 5], sizeKind: "shoe" },
  nightwear: { count: [1, 2], sizeKind: "top" },
  gown: { count: [0, 1], sizeKind: "top" },
  accessory: { count: [1, 4], sizeKind: "one" },
  jewellery: { count: [0, 3], sizeKind: "one" },
};

const TORSO = ["shoulders", "chest", "back", "belly"];
const ARMS = ["upperArms", "forearms"];
const PELVIS = ["hips", "buttocks", "groin"];
const LEGS = ["thighs", "knees", "calves"];

// type(id, name, family, occupies, covers, props)
//   reg registers · f formality 0..5 · warm / breath / stiff / tight (0..1) · heel (cm) · dress (minutes to put on)
//   care machine|hand|dry|wipe · iron (creases easily) · hours (typical life, in hours worn) · price (mid tier, arbitrary units)
//   from / to (years of availability) · pool [feminine, masculine, mixed] (weight in a wardrobe) · fabrics · colours (group weights)
//   breakIn (hours to break in) · sheer (zones seen through)
function type(id, name, family, occupies, covers, props) {
  return Object.assign({ id, name, family, occupies, covers, reg: [], f: 1, warm: 0.3, breath: 0.5, stiff: 0.3, tight: 0.2, heel: 0, dress: 1,
    care: "machine", iron: false, hours: 600, price: 30, from: 1900, to: 2100, pool: [1, 1, 1], fabrics: ["cotton"], colours: { neutral: 0.5, earth: 0.2, bright: 0.2, pastel: 0.1 }, breakIn: 0, avoid: [] }, props);
}

const CLOTHING_TYPES = [
  // Tops
  type("tshirt", "t-shirt", "top", ["baseTop"], [...TORSO, "upperArms"], { reg: ["casual", "sport", "home"], f: 1, warm: 0.2, breath: 0.7, stiff: 0.1, hours: 500, price: 12, fabrics: ["cotton", "polyester", "blend"], colours: { neutral: 0.35, bright: 0.3, earth: 0.15, pastel: 0.2 } }),
  type("tank", "tank top", "top", ["baseTop"], TORSO, { reg: ["casual", "sport", "beach", "home"], f: 0.5, warm: 0.1, breath: 0.8, stiff: 0.1, tight: 0.2, hours: 400, price: 10, from: 1960, pool: [0.5, 0.35, 0.45], fabrics: ["cotton", "polyester", "blend"] }),
  type("polo", "polo shirt", "top", ["baseTop"], [...TORSO, "upperArms"], { reg: ["casual", "smart_casual", "sport", "work_manual"], f: 2.5, warm: 0.25, breath: 0.6, stiff: 0.3, hours: 600, price: 30, from: 1950, pool: [0.4, 0.8, 0.6], fabrics: ["cotton", "blend", "polyester"] }),
  type("shirt", "shirt", "top", ["baseTop"], [...TORSO, ...ARMS], { reg: ["smart_casual", "formal", "work_office"], f: 3.5, warm: 0.3, breath: 0.6, stiff: 0.4, tight: 0.25, dress: 3, iron: true, hours: 450, price: 35, pool: [0.5, 1, 0.8], fabrics: ["cotton", "linen", "blend", "silk"], colours: { neutral: 0.55, pastel: 0.25, bright: 0.1, earth: 0.1 } }),
  type("blouse", "blouse", "top", ["baseTop"], [...TORSO, ...ARMS], { reg: ["smart_casual", "formal", "work_office", "evening"], f: 3, warm: 0.25, breath: 0.6, stiff: 0.25, dress: 3, iron: true, hours: 350, price: 40, pool: [0.9, 0.05, 0.4], fabrics: ["cotton", "silk", "polyester", "linen"], colours: { neutral: 0.35, pastel: 0.25, bright: 0.25, earth: 0.15 } }),
  type("work_shirt", "work shirt", "top", ["baseTop"], [...TORSO, ...ARMS], { avoid: ["white", "cream", "pale blue", "peach", "lilac", "mint", "powder pink", "lemon", "sage"], reg: ["work_manual", "uniform", "casual"], f: 1.5, warm: 0.4, breath: 0.5, stiff: 0.4, hours: 1200, price: 28, pool: [0.15, 0.4, 0.3], fabrics: ["cotton", "blend", "polyester"], colours: { neutral: 0.4, earth: 0.3, bright: 0.3 } }),
  // Knitwear and sweatshirts (mid layer)
  type("jumper", "jumper", "knit", ["midTop"], [...TORSO, ...ARMS], { reg: ["casual", "smart_casual", "home"], f: 2.5, warm: 0.7, breath: 0.4, stiff: 0.3, hours: 700, price: 45, fabrics: ["wool", "knit", "cotton"] }),
  type("cardigan", "cardigan", "knit", ["midTop"], [...TORSO, ...ARMS], { reg: ["casual", "smart_casual", "home", "work_office"], f: 2.5, warm: 0.6, breath: 0.4, hours: 700, price: 45, pool: [0.8, 0.35, 0.5], fabrics: ["wool", "knit", "cotton"] }),
  type("hoodie", "hoodie", "knit", ["midTop"], [...TORSO, ...ARMS], { reg: ["casual", "sport", "home"], f: 1, warm: 0.6, breath: 0.4, hours: 800, price: 40, from: 1975, pool: [0.7, 0.8, 0.8], fabrics: ["cotton", "blend", "fleece"] }),
  type("sweatshirt", "sweatshirt", "knit", ["midTop"], [...TORSO, ...ARMS], { reg: ["casual", "sport", "home"], f: 0.8, warm: 0.55, breath: 0.45, hours: 800, price: 30, from: 1960, pool: [0.5, 0.6, 0.55], fabrics: ["cotton", "blend", "fleece"] }),
  // Bottoms
  type("jeans", "jeans", "bottom", ["baseBottom"], [...PELVIS, ...LEGS], { reg: ["casual", "smart_casual"], f: 1.5, warm: 0.4, breath: 0.3, stiff: 0.6, tight: 0.35, hours: 900, price: 45, from: 1950, breakIn: 30, fabrics: ["denim"], colours: { neutral: 0.7, earth: 0.1, bright: 0.05, pastel: 0.15 } }),
  type("chinos", "chinos", "bottom", ["baseBottom"], [...PELVIS, ...LEGS], { reg: ["smart_casual", "work_office", "casual"], f: 3, warm: 0.4, breath: 0.5, stiff: 0.4, tight: 0.25, iron: true, hours: 700, price: 50, from: 1950, pool: [0.5, 0.8, 0.65], fabrics: ["cotton", "blend"], colours: { neutral: 0.4, earth: 0.4, bright: 0.1, pastel: 0.1 } }),
  type("suit_trousers", "suit trousers", "bottom", ["baseBottom"], [...PELVIS, ...LEGS], { reg: ["formal", "work_office", "evening"], f: 4.5, warm: 0.45, breath: 0.4, stiff: 0.5, tight: 0.25, dress: 2, iron: true, care: "dry", hours: 500, price: 65, pool: [0.3, 0.7, 0.5], fabrics: ["wool", "polyester", "blend"], colours: { neutral: 0.9, earth: 0.1 } }),
  type("shorts", "shorts", "bottom", ["baseBottom"], [...PELVIS, "thighs"], { reg: ["casual", "sport", "beach", "home"], f: 0.5, warm: 0.15, breath: 0.7, hours: 500, price: 22, pool: [0.6, 0.7, 0.65], fabrics: ["cotton", "denim", "polyester", "blend"] }),
  type("skirt", "skirt", "bottom", ["baseBottom"], [...PELVIS, "thighs", "knees"], { reg: ["smart_casual", "formal", "work_office", "casual", "evening"], f: 3, warm: 0.25, breath: 0.6, stiff: 0.3, iron: true, hours: 450, price: 40, pool: [0.6, 0.02, 0.25], fabrics: ["cotton", "polyester", "wool", "denim", "linen"], colours: { neutral: 0.4, bright: 0.25, pastel: 0.15, earth: 0.2 } }),
  type("leggings", "leggings", "bottom", ["baseBottom"], [...PELVIS, ...LEGS, "ankles"], { reg: ["sport", "casual", "home"], f: 1, warm: 0.3, breath: 0.4, tight: 0.65, hours: 500, price: 25, from: 1985, pool: [0.6, 0.05, 0.3], fabrics: ["nylon", "polyester", "blend"], colours: { neutral: 0.7, bright: 0.2, earth: 0.05, pastel: 0.05 } }),
  type("sweatpants", "sweatpants", "bottom", ["baseBottom"], [...PELVIS, ...LEGS, "ankles"], { reg: ["casual", "sport", "home"], f: 0.3, warm: 0.5, breath: 0.5, tight: 0.1, hours: 800, price: 28, from: 1975, pool: [0.6, 0.7, 0.65], fabrics: ["cotton", "blend", "fleece"], colours: { neutral: 0.7, earth: 0.1, bright: 0.1, pastel: 0.1 } }),
  type("work_trousers", "work trousers", "bottom", ["baseBottom"], [...PELVIS, ...LEGS, "ankles"], { avoid: ["white", "cream", "pale blue", "peach", "lilac", "mint", "powder pink", "lemon", "sage"], reg: ["work_manual", "uniform", "casual"], f: 1.5, warm: 0.5, breath: 0.4, stiff: 0.5, hours: 1200, price: 40, pool: [0.2, 0.4, 0.3], fabrics: ["cotton", "denim", "blend"], colours: { neutral: 0.5, earth: 0.4, bright: 0.1 } }),
  // Dresses (top and bottom in one)
  type("sundress", "sundress", "dress", ["baseTop", "baseBottom"], [...TORSO, "upperArms", ...PELVIS, "thighs", "knees"], { reg: ["casual", "beach", "party"], f: 2, warm: 0.15, breath: 0.7, stiff: 0.15, dress: 2, iron: true, hours: 300, price: 40, from: 1950, pool: [0.6, 0.02, 0.25], fabrics: ["cotton", "linen", "polyester"], colours: { bright: 0.4, pastel: 0.3, neutral: 0.2, earth: 0.1 } }),
  type("smart_dress", "dress", "dress", ["baseTop", "baseBottom"], [...TORSO, ...ARMS, ...PELVIS, "thighs", "knees"], { reg: ["formal", "evening", "work_office", "party"], f: 4, warm: 0.3, breath: 0.4, stiff: 0.35, dress: 4, iron: true, care: "dry", hours: 250, price: 80, pool: [0.5, 0.02, 0.2], fabrics: ["polyester", "silk", "wool", "blend"], colours: { neutral: 0.5, bright: 0.25, pastel: 0.1, earth: 0.15 } }),
  // Jackets and outerwear
  type("blazer", "blazer", "jacket", ["midTop"], [...TORSO, ...ARMS], { reg: ["smart_casual", "formal", "work_office", "evening"], f: 4, warm: 0.4, breath: 0.35, stiff: 0.6, tight: 0.3, dress: 1, iron: true, care: "dry", hours: 600, price: 90, pool: [0.4, 0.6, 0.5], fabrics: ["wool", "polyester", "blend", "linen"], colours: { neutral: 0.8, earth: 0.15, bright: 0.05 } }),
  type("coat", "coat", "outer", ["outer"], [...TORSO, ...ARMS, ...PELVIS, "thighs"], { reg: ["smart_casual", "formal", "casual", "work_office"], f: 3.5, warm: 0.9, breath: 0.2, stiff: 0.5, care: "dry", hours: 1500, price: 120, pool: [0.8, 0.8, 0.8], fabrics: ["wool", "blend"], colours: { neutral: 0.7, earth: 0.2, bright: 0.1 } }),
  type("raincoat", "raincoat", "outer", ["outer"], [...TORSO, ...ARMS, ...PELVIS, "thighs"], { reg: ["casual", "smart_casual", "work_manual"], f: 2, warm: 0.3, breath: 0.1, stiff: 0.4, hours: 1200, price: 70, fabrics: ["nylon", "polyester", "cotton"], colours: { neutral: 0.4, bright: 0.3, earth: 0.2, pastel: 0.1 } }),
  type("parka", "parka", "outer", ["outer"], [...TORSO, ...ARMS, ...PELVIS], { reg: ["casual", "work_manual"], f: 1.5, warm: 0.95, breath: 0.15, stiff: 0.5, hours: 2000, price: 110, from: 1965, fabrics: ["nylon", "polyester", "cotton"], colours: { neutral: 0.4, earth: 0.4, bright: 0.2 } }),
  type("leather_jacket", "leather jacket", "outer", ["outer"], [...TORSO, ...ARMS], { reg: ["casual", "evening", "party"], f: 2, warm: 0.5, breath: 0.1, stiff: 0.7, tight: 0.3, hours: 2500, price: 180, from: 1955, breakIn: 40, pool: [0.4, 0.5, 0.45], fabrics: ["leather"], colours: { neutral: 0.8, earth: 0.2 } }),
  type("puffer", "puffer jacket", "outer", ["outer"], [...TORSO, ...ARMS, ...PELVIS], { reg: ["casual", "sport"], f: 1.5, warm: 1, breath: 0.1, stiff: 0.3, hours: 1500, price: 100, from: 1985, fabrics: ["nylon", "polyester"], colours: { neutral: 0.45, bright: 0.4, earth: 0.1, pastel: 0.05 } }),
  // Underwear, socks
  type("bra", "bra", "underTop", ["underTop"], ["chest"], { reg: ["home"], f: 0, warm: 0.1, breath: 0.5, stiff: 0.3, tight: 0.45, hours: 600, price: 25, pool: [0.9, 0.02, 0.45], fabrics: ["cotton", "nylon", "blend"], colours: { neutral: 0.6, pastel: 0.2, bright: 0.1, earth: 0.1 } }),
  type("undershirt", "undershirt", "underTop", ["underTop"], ["chest", "belly", "back"], { reg: ["home"], f: 0, warm: 0.25, breath: 0.6, hours: 500, price: 10, pool: [0.15, 0.5, 0.35], fabrics: ["cotton", "blend"], colours: { neutral: 0.9, pastel: 0.1 } }),
  type("briefs", "briefs", "underBottom", ["underBottom"], ["groin", "buttocks"], { reg: ["home"], f: 0, warm: 0.1, breath: 0.6, tight: 0.3, hours: 500, price: 8, pool: [0.5, 0.4, 0.5], fabrics: ["cotton", "blend", "nylon"], colours: { neutral: 0.5, bright: 0.2, pastel: 0.15, earth: 0.15 } }),
  type("boxers", "boxer shorts", "underBottom", ["underBottom"], ["groin", "buttocks", "hips"], { reg: ["home"], f: 0, warm: 0.1, breath: 0.7, tight: 0.1, hours: 500, price: 8, pool: [0.03, 0.75, 0.4], fabrics: ["cotton", "blend"], colours: { neutral: 0.4, bright: 0.3, pastel: 0.15, earth: 0.15 } }),
  type("panties", "knickers", "underBottom", ["underBottom"], ["groin", "buttocks"], { reg: ["home"], f: 0, warm: 0.1, breath: 0.6, tight: 0.3, hours: 500, price: 8, pool: [0.85, 0.01, 0.3], fabrics: ["cotton", "blend", "nylon"], colours: { neutral: 0.5, pastel: 0.2, bright: 0.2, earth: 0.1 } }),
  type("socks", "socks", "socks", ["socks"], ["feet", "ankles"], { reg: ["home"], f: 0, warm: 0.3, breath: 0.5, hours: 400, price: 5, fabrics: ["cotton", "wool", "blend"], colours: { neutral: 0.6, bright: 0.2, earth: 0.1, pastel: 0.1 } }),
  type("tights", "tights", "socks", ["socks"], ["feet", "ankles", "calves", "knees", "thighs", "hips"], { reg: ["formal", "work_office", "evening"], f: 3, warm: 0.3, breath: 0.3, tight: 0.55, dress: 3, hours: 80, price: 10, from: 1960, pool: [0.3, 0.01, 0.1], fabrics: ["nylon", "blend"], colours: { neutral: 0.85, bright: 0.1, pastel: 0.05 } }),
  // Shoes
  type("sneakers", "sneakers", "shoes", ["shoes"], ["feet", "ankles"], { reg: ["casual", "sport", "smart_casual"], f: 1, warm: 0.3, breath: 0.4, stiff: 0.35, tight: 0.2, heel: 2, dress: 2, hours: 700, price: 60, from: 1970, breakIn: 10, fabrics: ["cotton", "nylon", "leather", "blend"], colours: { neutral: 0.5, bright: 0.3, earth: 0.1, pastel: 0.1 } }),
  type("dress_shoes", "dress shoes", "shoes", ["shoes"], ["feet", "ankles"], { avoid: ["white", "cream", "grey", "navy", "beige", "charcoal"], reg: ["formal", "work_office", "evening", "smart_casual"], f: 4.5, warm: 0.3, breath: 0.2, stiff: 0.75, tight: 0.35, heel: 3, dress: 3, care: "wipe", hours: 1200, price: 90, breakIn: 40, pool: [0.3, 0.8, 0.55], fabrics: ["leather"], colours: { neutral: 0.7, earth: 0.3 } }),
  type("boots", "boots", "shoes", ["shoes"], ["feet", "ankles", "calves"], { avoid: ["white", "cream"], reg: ["casual", "work_manual", "smart_casual"], f: 2, warm: 0.55, breath: 0.2, stiff: 0.7, tight: 0.3, heel: 3, dress: 3, care: "wipe", hours: 1800, price: 110, breakIn: 30, fabrics: ["leather", "nylon"], colours: { neutral: 0.5, earth: 0.5 } }),
  type("heels", "heels", "shoes", ["shoes"], ["feet", "ankles"], { reg: ["formal", "evening", "party", "work_office"], f: 4, warm: 0.2, breath: 0.3, stiff: 0.6, tight: 0.5, heel: 7, dress: 2, care: "wipe", hours: 500, price: 85, breakIn: 25, pool: [0.5, 0.01, 0.15], fabrics: ["leather", "polyester"], colours: { neutral: 0.7, bright: 0.2, earth: 0.1 } }),
  type("sandals", "sandals", "shoes", ["shoes"], ["feet"], { reg: ["casual", "beach"], f: 1, warm: 0.05, breath: 0.9, stiff: 0.3, tight: 0.2, heel: 1, dress: 1, hours: 600, price: 35, pool: [0.7, 0.5, 0.6], fabrics: ["leather", "nylon", "blend"], colours: { neutral: 0.5, earth: 0.3, bright: 0.2 } }),
  type("slippers", "slippers", "shoes", ["shoes"], ["feet"], { reg: ["home"], f: 0, warm: 0.5, breath: 0.4, stiff: 0.1, heel: 0, dress: 0.5, hours: 800, price: 15, fabrics: ["fleece", "wool", "cotton"], colours: { neutral: 0.5, earth: 0.2, bright: 0.2, pastel: 0.1 } }),
  // Nightwear
  type("pyjamas", "pyjamas", "nightwear", ["baseTop", "baseBottom"], [...TORSO, ...ARMS, ...PELVIS, ...LEGS], { reg: ["sleep", "home"], f: 0, warm: 0.4, breath: 0.5, stiff: 0.1, dress: 2, hours: 900, price: 30, pool: [0.7, 0.7, 0.7], fabrics: ["cotton", "blend", "silk", "fleece"] }),
  type("nightdress", "nightdress", "nightwear", ["baseTop", "baseBottom"], [...TORSO, "upperArms", ...PELVIS, "thighs", "knees"], { reg: ["sleep", "home"], f: 0, warm: 0.25, breath: 0.6, stiff: 0.1, dress: 1, hours: 700, price: 30, pool: [0.4, 0.01, 0.12], fabrics: ["cotton", "silk", "polyester"] }),
  type("dressing_gown", "dressing gown", "gown", ["outer"], [...TORSO, ...ARMS, ...PELVIS, ...LEGS], { reg: ["home", "sleep"], f: 0, warm: 0.6, breath: 0.4, stiff: 0.2, dress: 1, hours: 1500, price: 40, pool: [0.4, 0.3, 0.35], fabrics: ["cotton", "fleece", "silk", "wool"] }),
  // Accessories
  type("belt", "belt", "accessory", ["waist"], ["belly", "hips"], { reg: ["smart_casual", "formal", "casual"], f: 3, warm: 0, breath: 0.3, stiff: 0.7, tight: 0.3, dress: 0.5, hours: 3000, price: 25, pool: [0.5, 0.8, 0.65], fabrics: ["leather", "cotton"], colours: { neutral: 0.7, earth: 0.3 } }),
  type("tie", "tie", "accessory", ["neck"], ["neck"], { reg: ["formal", "work_office"], f: 4.5, warm: 0.05, breath: 0.3, stiff: 0.4, tight: 0.3, dress: 2, hours: 2500, price: 25, pool: [0.04, 0.5, 0.25], fabrics: ["silk", "polyester"], colours: { neutral: 0.4, bright: 0.3, earth: 0.1, pastel: 0.2 } }),
  type("scarf", "scarf", "accessory", ["neck"], ["neck"], { reg: ["casual", "smart_casual"], f: 2, warm: 0.5, breath: 0.4, stiff: 0.1, dress: 0.5, hours: 2500, price: 20, pool: [0.7, 0.4, 0.55], fabrics: ["wool", "cotton", "silk", "knit"], colours: { neutral: 0.3, bright: 0.3, earth: 0.2, pastel: 0.2 } }),
  type("hat", "hat", "accessory", ["head"], ["hair"], { reg: ["casual", "sport", "beach"], f: 1, warm: 0.4, breath: 0.4, stiff: 0.3, dress: 0.2, hours: 2000, price: 20, pool: [0.4, 0.5, 0.5], fabrics: ["cotton", "wool", "knit", "polyester"] }),
  type("gloves", "gloves", "accessory", ["hands"], ["hands"], { reg: ["casual", "smart_casual"], f: 2, warm: 0.6, breath: 0.2, stiff: 0.3, tight: 0.3, dress: 0.5, hours: 1500, price: 22, pool: [0.5, 0.4, 0.45], fabrics: ["wool", "leather", "knit", "fleece"] }),
  type("bag", "bag", "accessory", ["bag"], [], { reg: ["casual", "smart_casual", "work_office"], f: 2, warm: 0, breath: 0, stiff: 0.5, dress: 0, hours: 5000, price: 50, pool: [0.8, 0.6, 0.7], fabrics: ["leather", "nylon", "cotton", "polyester"] }),
  // Jewellery
  type("watch", "watch", "jewellery", ["wrist"], [], { reg: ["casual", "smart_casual", "formal"], f: 3, warm: 0, breath: 0, stiff: 0.8, dress: 0.3, hours: 20000, price: 70, pool: [0.4, 0.6, 0.5], fabrics: ["metal", "leather"], colours: { neutral: 0.7, earth: 0.3 } }),
  type("ring", "ring", "jewellery", ["finger"], [], { reg: ["casual", "smart_casual", "formal", "evening"], f: 3, warm: 0, breath: 0, stiff: 0.9, dress: 0.2, hours: 50000, price: 60, pool: [0.5, 0.3, 0.4], fabrics: ["metal"], colours: { neutral: 0.7, earth: 0.3 } }),
  type("necklace", "necklace", "jewellery", ["neckJewel"], ["neck"], { reg: ["smart_casual", "formal", "evening", "casual"], f: 3, warm: 0, breath: 0, stiff: 0.8, dress: 0.3, hours: 50000, price: 55, pool: [0.6, 0.1, 0.35], fabrics: ["metal"], colours: { neutral: 0.7, earth: 0.3 } }),
  // Piercing jewellery: worn only where the hero is pierced (`pierce` = the spot of marks-data.js; the app checks it).
  type("nose_stud", "nose stud", "jewellery", ["noseJewel"], [], { pierce: "nose", from: 1985, reg: ["casual", "smart_casual", "evening", "party"], f: 2, warm: 0, breath: 0, stiff: 0.9, dress: 0.2, hours: 50000, price: 18, pool: [0.12, 0.08, 0.12], fabrics: ["metal"], colours: { neutral: 0.8, earth: 0.2 } }),
  type("lip_ring", "lip ring", "jewellery", ["lipJewel"], [], { pierce: "lip", from: 1990, reg: ["casual", "party"], f: 1, warm: 0, breath: 0, stiff: 0.9, dress: 0.2, hours: 50000, price: 16, pool: [0.06, 0.08, 0.08], fabrics: ["metal"], colours: { neutral: 0.8, earth: 0.2 } }),
  type("brow_bar", "eyebrow bar", "jewellery", ["browJewel"], [], { pierce: "eyebrow", from: 1990, reg: ["casual", "party"], f: 1, warm: 0, breath: 0, stiff: 0.9, dress: 0.2, hours: 50000, price: 16, pool: [0.06, 0.08, 0.08], fabrics: ["metal"], colours: { neutral: 0.8, earth: 0.2 } }),
  type("navel_bar", "belly bar", "jewellery", ["navelJewel"], [], { pierce: "navel", from: 1990, reg: ["casual", "beach", "party", "evening"], f: 1, warm: 0, breath: 0, stiff: 0.9, dress: 0.2, hours: 50000, price: 22, pool: [0.12, 0.02, 0.08], fabrics: ["metal"], colours: { neutral: 0.8, earth: 0.2 } }),
  type("nipple_bar", "nipple bar", "jewellery", ["nippleJewel"], [], { pierce: "nipple", from: 1990, reg: ["party"], f: 0, warm: 0, breath: 0, stiff: 0.9, dress: 0.2, hours: 50000, price: 20, pool: [0, 0, 0], fabrics: ["metal"], colours: { neutral: 1 } }),
  type("earrings", "earrings", "jewellery", ["ear"], [], { pierce: "ears", reg: ["smart_casual", "formal", "evening", "casual"], f: 3, warm: 0, breath: 0, stiff: 0.9, dress: 0.3, hours: 50000, price: 35, pool: [0.6, 0.08, 0.35], fabrics: ["metal"], colours: { neutral: 0.7, earth: 0.3 } }),
  type("bracelet", "bracelet", "jewellery", ["wristJewel"], [], { reg: ["casual", "smart_casual", "evening"], f: 2.5, warm: 0, breath: 0, stiff: 0.8, dress: 0.2, hours: 50000, price: 30, pool: [0.5, 0.2, 0.35], fabrics: ["metal", "leather", "cotton"] }),
];
const CLOTHING_TYPE_BY_ID = Object.fromEntries(CLOTHING_TYPES.map((t) => [t.id, t]));

// Fabrics: multipliers on the type's values. itch 0..1 (discomfort against the skin), wrinkle 0..1 (creasing), price mult.
const CLOTHING_FABRICS = {
  cotton: { name: "cotton", warm: 1, breath: 1, durability: 1, wrinkle: 0.7, itch: 0.05, price: 1 },
  wool: { name: "wool", warm: 1.35, breath: 0.9, durability: 1.15, wrinkle: 0.3, itch: 0.35, price: 1.8 },
  linen: { name: "linen", warm: 0.7, breath: 1.3, durability: 0.9, wrinkle: 1, itch: 0.1, price: 1.4 },
  polyester: { name: "polyester", warm: 0.95, breath: 0.6, durability: 1.2, wrinkle: 0.2, itch: 0.15, price: 0.8 },
  denim: { name: "denim", warm: 1, breath: 0.7, durability: 1.5, wrinkle: 0.2, itch: 0.1, price: 1.2 },
  leather: { name: "leather", warm: 1.1, breath: 0.4, durability: 2, wrinkle: 0, itch: 0, price: 2.5 },
  silk: { name: "silk", warm: 0.8, breath: 1.1, durability: 0.7, wrinkle: 0.8, itch: 0, price: 3 },
  nylon: { name: "nylon", warm: 0.9, breath: 0.6, durability: 1.3, wrinkle: 0.1, itch: 0.1, price: 0.9 },
  fleece: { name: "fleece", warm: 1.4, breath: 0.7, durability: 0.9, wrinkle: 0, itch: 0.05, price: 0.9 },
  blend: { name: "cotton-blend", warm: 0.95, breath: 0.85, durability: 1.1, wrinkle: 0.4, itch: 0.08, price: 0.9 },
  knit: { name: "knit", warm: 1.2, breath: 0.8, durability: 0.9, wrinkle: 0, itch: 0.2, price: 1 },
  metal: { name: "metal", warm: 1, breath: 1, durability: 3, wrinkle: 0, itch: 0.05, price: 1 },
};

const CLOTHING_COLOURS = {
  neutral: ["black", "white", "grey", "navy", "beige", "charcoal", "cream"],
  earth: ["brown", "olive", "rust", "khaki", "tan", "mustard", "burgundy"],
  bright: ["red", "royal blue", "green", "yellow", "orange", "purple", "teal", "pink"],
  pastel: ["pale blue", "mint", "lilac", "peach", "powder pink", "lemon", "sage"],
};
const CLOTHING_COLOUR_WEIGHTS_FORMAL = { neutral: 0.8, earth: 0.12, pastel: 0.06, bright: 0.02 }; // used when the type is formal and has no own palette

// Brand tiers: price multiplier, quality (durability multiplier), share among the means.
const CLOTHING_TIERS = {
  unbranded: { price: 0.5, quality: 0.75 },
  budget: { price: 0.75, quality: 0.85 },
  mid: { price: 1, quality: 1 },
  premium: { price: 2.2, quality: 1.2 },
  luxury: { price: 6, quality: 1.4 },
};

// Means of the hero: how many items, which tiers, how often second-hand, how worn.
const CLOTHING_MEANS = {
  tight: { count: 0.7, tiers: { unbranded: 0.4, budget: 0.45, mid: 0.13, premium: 0.02 }, secondHand: 0.35, wear: 1.4 },
  modest: { count: 0.9, tiers: { unbranded: 0.15, budget: 0.5, mid: 0.3, premium: 0.05 }, secondHand: 0.18, wear: 1.15 },
  comfortable: { count: 1.1, tiers: { unbranded: 0.05, budget: 0.25, mid: 0.5, premium: 0.18, luxury: 0.02 }, secondHand: 0.08, wear: 1 },
  wealthy: { count: 1.5, tiers: { budget: 0.08, mid: 0.3, premium: 0.45, luxury: 0.17 }, secondHand: 0.03, wear: 0.75 },
};

// Where an item came from (label and weight by means: tight, modest, comfortable, wealthy). `fresh`: little worn.
const CLOTHING_ORIGINS = {
  bought: { label: "bought new", w: [0.35, 0.5, 0.6, 0.65], fresh: false },
  sale: { label: "bought in a sale", w: [0.2, 0.2, 0.12, 0.05], fresh: false },
  second_hand: { label: "second-hand", w: [0.25, 0.1, 0.05, 0.01], fresh: false },
  gift: { label: "a gift", w: [0.1, 0.1, 0.1, 0.12], fresh: false },
  hand_me_down: { label: "handed down", w: [0.08, 0.05, 0.03, 0.02], fresh: false },
  occasion: { label: "bought for an occasion", w: [0.02, 0.05, 0.08, 0.1], fresh: true },
  unworn_gift: { label: "a gift never worn", w: [0.0, 0.0, 0.02, 0.05], fresh: true },
  shop_new: { label: "bought new", w: [0, 0, 0, 0], fresh: true }, // only from the shops (C8), never drawn for a starting wardrobe
};

// Defects (condition faults). `families`: where they can happen. `from`: wear fraction from which they become likely.
const CLOTHING_DEFECTS = [
  { id: "faded", label: "faded", families: ["top", "knit", "bottom", "dress", "outer", "jacket", "nightwear"], from: 0.3 },
  { id: "pilled", label: "pilled", families: ["knit", "socks", "gown", "outer"], from: 0.3 },
  { id: "small_stain", label: "a small stain", families: ["top", "knit", "bottom", "dress", "jacket", "outer", "nightwear"], from: 0.1 },
  { id: "loose_thread", label: "a loose thread", families: ["top", "knit", "bottom", "dress", "jacket", "outer", "underTop", "underBottom"], from: 0.2 },
  { id: "missing_button", label: "a missing button", families: ["top", "bottom", "jacket", "outer", "dress"], from: 0.4 },
  { id: "scuffed", label: "scuffed", families: ["shoes"], from: 0.2 },
  { id: "worn_heel", label: "a worn heel", families: ["shoes"], from: 0.5 },
  { id: "small_hole", label: "a small hole", families: ["socks", "top", "knit", "bottom", "underBottom"], from: 0.6 },
  { id: "stretched", label: "stretched", families: ["top", "knit", "bottom", "socks", "underTop", "underBottom", "nightwear"], from: 0.5 },
  { id: "broken_zip", label: "a stiff zip", families: ["bottom", "outer", "knit", "dress"], from: 0.5 },
  // Only come from wear and tear during play (C7), never drawn at the start.
  { id: "split_seam", label: "a split seam", families: ["top", "bottom", "dress", "knit"], from: 0.3, damageOnly: true },
  { id: "torn_sole", label: "a torn sole", families: ["shoes"], from: 0.8, damageOnly: true },
];

// Sizes: index 0..6 for tops, bottoms and underwear (XS..3XL), EU numbers for shoes. Letters for labels.
const CLOTHING_SIZE_LETTERS = ["XS", "S", "M", "L", "XL", "XXL", "3XL"];

// Physique: how a build and a height give sizes, and the weights of a drawn build.
const CLOTHING_BUILDS = {
  slim: { weight: 0.22, top: 1, bottom: 1 },
  average: { weight: 0.4, top: 2, bottom: 2 },
  athletic: { weight: 0.1, top: 2.6, bottom: 2.2 },
  stocky: { weight: 0.15, top: 3, bottom: 3.2 },
  heavy: { weight: 0.13, top: 4, bottom: 4.3 },
};
const CLOTHING_PRESENTATIONS = ["feminine", "masculine", "mixed"]; // the wardrobe pools; "mixed" when the setup does not say
const CLOTHING_HEIGHT = { feminine: [164, 7], masculine: [177, 8], mixed: [171, 9] }; // mean and spread of a drawn height (cm)

// Jobs and the pieces they ask for. `guarantee`: at least one item of these types is in the wardrobe (any of the list).
const CLOTHING_JOBS = {
  office: { guarantee: [["shirt", "blouse", "smart_dress"], ["suit_trousers", "skirt", "chinos", "smart_dress"], ["dress_shoes", "heels"]], boost: { shirt: 1.5, blouse: 1.5, suit_trousers: 2, chinos: 1.5, blazer: 2, dress_shoes: 2, tie: 1.5 } },
  manual: { guarantee: [["work_trousers"], ["work_shirt", "polo"], ["boots"]], boost: { work_trousers: 3, work_shirt: 3, boots: 3, polo: 1.5 } },
  student: { guarantee: [], boost: { hoodie: 1.6, sweatshirt: 1.4, sneakers: 1.6, jeans: 1.4, tshirt: 1.3 } },
  retail: { guarantee: [["polo", "shirt", "blouse", "tshirt"], ["chinos", "jeans", "skirt", "work_trousers"]], boost: { polo: 1.5, chinos: 1.3, sneakers: 1.3 } },
  none: { guarantee: [], boost: {} },
};

// Home containers: the places where a wardrobe is kept (milestone C2 will move items between them).
const CLOTHING_HOME_CONTAINERS = [
  { id: "c_wardrobe", name: "wardrobe", type: "hanger", capacity: 22, access: 1 },
  { id: "c_drawers", name: "chest of drawers", type: "drawer", capacity: 40, access: 1 },
  { id: "c_shoes", name: "shoe rack", type: "rack", capacity: 8, access: 1 },
  { id: "c_basket", name: "laundry basket", type: "pile", capacity: 40, access: 2 },
  { id: "c_chair", name: "chair", type: "pile", capacity: 8, access: 0 },
  { id: "c_floor", name: "floor", type: "floor", capacity: 99, access: 1 },
  { id: "c_machine", name: "washing machine", type: "machine", capacity: 10, access: 1 },
  { id: "c_rack", name: "drying rack", type: "rack", capacity: 12, access: 1 },
  // Parcels delivered at home (C8b), until they are put away.
  { id: "c_parcel", name: "parcels by the door", type: "floor", capacity: 12, access: 1 },
  // What the hero buys and carries home: reachable everywhere, until it is put away.
  { id: "c_shopping", name: "shopping bag", type: "bag", capacity: 8, access: 1, place: "carried_always" },
  // Carried with the hero (usable only while a bag is worn): reachable in every place.
  { id: "c_bag", name: "bag", type: "bag", capacity: 5, access: 1, place: "carried" },
];
const CLOTHING_HANG_FAMILIES = ["jacket", "outer", "dress", "gown"]; // hung when clean (plus shirts, blouses and suit trousers by type)
const CLOTHING_HANG_TYPES = ["shirt", "blouse", "suit_trousers", "skirt"];
const CLOTHING_DIRTY_SHARE = [0.08, 0.22]; // share of washable items that start in the laundry basket
const CLOTHING_CHAIR_ITEMS = [0, 3]; // items left on the chair (worn yesterday)
const CLOTHING_MISFIT_CHANCE = 0.1; // an item whose size is not the hero's

// Basics are bought in numbers: a second item of the same type is less likely, by this factor (default 0.6).
const CLOTHING_REPEAT_DECAY = { underTop: 0.95, underBottom: 0.9, socks: 0.95, top: 0.8, nightwear: 0.5 };
// Basic families never come in the top tier (nobody buys luxury socks): a drawn tier above the cap is lowered to it.
const CLOTHING_TIER_CAP = { underTop: "premium", underBottom: "premium", socks: "premium", nightwear: "premium" };
const CLOTHING_TIER_ORDER = ["unbranded", "budget", "mid", "premium", "luxury"];

// ---- Wearing, moving and exposure (C2) ----

// Adjustments of a worn garment: { type: { key: [default, other value] } }.
const CLOTHING_ADJUSTS = {
  shirt: { tucked: [true, false], buttons: ["closed", "open"], sleeves: ["down", "rolled"] },
  blouse: { tucked: [false, true], buttons: ["closed", "open"], sleeves: ["down", "rolled"] },
  work_shirt: { tucked: [true, false], buttons: ["closed", "open"], sleeves: ["down", "rolled"] },
  tshirt: { tucked: [false, true] },
  polo: { tucked: [false, true], buttons: ["closed", "open"] },
  jumper: { sleeves: ["down", "rolled"] },
  cardigan: { buttons: ["closed", "open"], sleeves: ["down", "rolled"] },
  hoodie: { sleeves: ["down", "rolled"] },
  sweatshirt: { sleeves: ["down", "rolled"] },
  blazer: { buttons: ["closed", "open"] },
  coat: { buttons: ["closed", "open"] },
  raincoat: { buttons: ["closed", "open"] },
  parka: { buttons: ["closed", "open"] },
};
// What an adjustment does to the zones covered by the garment: `partly` = the zone is only partly covered,
// `bare` = the garment no longer covers it.
const CLOTHING_ADJUST_EFFECTS = {
  buttons: { open: { partly: ["chest", "belly"] } },
  sleeves: { rolled: { bare: ["forearms"] } },
};
// Zones seen through (light fabric) by type.
const CLOTHING_SHEER = { tights: ["feet", "ankles", "calves", "knees", "thighs", "hips"] };

// Time (minutes) to move things: base + per access cost of both containers + per item lying on top in a pile or drawer.
const CLOTHING_MOVE = { base: 0.1, perAccess: 0.15, perItemOnTop: 0.1, max: 4, fitFactor: { snug: 1.25, "too small": 1.8 }, removeShare: 0.5, removeMin: 0.3, adjust: 0.2 };
const CLOTHING_STACK_TYPES = ["pile", "drawer"]; // containers where things lie on top of each other
const CLOTHING_CLOTHES_FAMILIES_EXCLUDED = ["jewellery"]; // not taken off by "undress clothes": jewellery and the bag stay (a belt, a tie, a scarf do come off)
const CLOTHING_KEY_ZONES = { torso: ["chest", "belly", "back"], pelvis: ["hips", "buttocks", "groin"], legs: ["thighs"] };

// ---- Comfort, temperature, dirt (C3) ----

// What each activity means for clothes: metabolic rate (1 = at rest), posture, dirt per hour on the clothes.
// Postures: sitting, standing, walking, active, lying.
const CLOTHING_ACTIVITY = {
  idle: { met: 1.0, posture: "sitting", dirt: 0.2 }, sleep: { met: 0.9, posture: "lying", dirt: 0.1 }, nap: { met: 0.9, posture: "lying", dirt: 0.1 },
  walk: { met: 2.8, posture: "walking", dirt: 0.4 }, transit: { met: 1.3, posture: "sitting", dirt: 0.3 }, desk_work: { met: 1.2, posture: "sitting", dirt: 0.2 },
  class_listen: { met: 1.1, posture: "sitting", dirt: 0.2 }, study: { met: 1.1, posture: "sitting", dirt: 0.2 }, chores: { met: 2.5, posture: "standing", dirt: 2 },
  cook: { met: 1.8, posture: "standing", dirt: 1.5 }, eat_meal: { met: 1.1, posture: "sitting", dirt: 1 }, eat_snack: { met: 1.2, posture: "sitting", dirt: 0.8 },
  drink: { met: 1.1, posture: "standing", dirt: 0.3 }, toilet: { met: 1.1, posture: "sitting", dirt: 0.2 }, shower: { met: 1.5, posture: "standing", dirt: 0 },
  dress: { met: 1.6, posture: "standing", dirt: 0.2 }, undress: { met: 1.6, posture: "standing", dirt: 0.2 }, shop: { met: 2.0, posture: "walking", dirt: 0.6 },
  chat_light: { met: 1.2, posture: "standing", dirt: 0.3 }, chat_tense: { met: 1.4, posture: "standing", dirt: 0.3 }, exercise_light: { met: 4.0, posture: "active", dirt: 2 },
  exercise_hard: { met: 6.5, posture: "active", dirt: 3 }, screen_leisure: { met: 1.0, posture: "sitting", dirt: 0.2 }, hobby: { met: 1.3, posture: "sitting", dirt: 0.5 },
};
// Load on the feet by posture, and on the rest of the garments.
const CLOTHING_FOOT_LOAD = { sitting: 0.2, lying: 0, standing: 0.8, walking: 1, active: 1.5 };
const CLOTHING_BODY_LOAD = { sitting: 1, lying: 0.5, standing: 1, walking: 1.1, active: 1.4 };

const CLOTHING_COMFORT = {
  k: 1.6, // points of discomfort per hour for a garment of discomfort 1 (before the hero's sensitivity)
  fitLoad: { "too small": 1.2, snug: 0.45, right: 0, loose: 0.05, "too big": 0.15 },
  tightShare: 0.5, stiffShare: 0.6, itchShare: 0.5, heelFrom: 3, heelPer: 10, heelShare: 2.5, wornOut: 0.2,
  // Temperature: neutral = base - perInsulation * insulation - perMet * (met - 1); delta = ambient - neutral.
  neutral: { base: 25.1, perInsulation: 9.2, perMet: 2 },
  bodyZones: ["shoulders", "chest", "back", "upperArms", "forearms", "belly", "hips", "buttocks", "thighs", "knees", "calves"], // the zones that count for insulation
  extremityBonus: 1.5, extremityWarm: 0.35, // each covered, warm head / neck / hands / feet warms the hero by this (°C), when it is cold
  bedding: 1.2, // insulation of the bedding when sleeping at home
  heat: { from: 2, per: 1.1, breathRelief: 0.4, max: 12 }, cold: { from: 2, per: 0.9, max: 12 }, stressShare: 0.15,
  states: [[-Infinity, "freezing"], [-8, "cold"], [-4, "cool"], [-2, "comfortable"], [2, "warm"], [5, "hot"], [9, "sweltering"]], // lower edges of delta
  dampPoints: 8, // points per hour for fully wet clothes covering the whole body
  sweat: { from: 3, per: 0.6 },
  // Wet and dry. `shield`: how much of the rain a garment keeps off what is under it. `absorb`: by fabric.
  shield: { raincoat: 1, parka: 0.7, leather_jacket: 0.6, puffer: 0.5, coat: 0.4, boots: 0.6, hat: 0.3 },
  absorb: { cotton: 1, denim: 1, wool: 1, linen: 1, blend: 0.8, knit: 1, fleece: 0.7, polyester: 0.4, nylon: 0.3, silk: 0.8, leather: 0.3, metal: 0 },
  wetPerHour: 40, shoesWet: 0.7,
  dryPerHour: 22, dryOutdoors: 10, dryFabric: { cotton: 0.9, denim: 0.5, wool: 0.6, linen: 1, blend: 1, knit: 0.7, fleece: 1.2, polyester: 1.5, nylon: 1.6, silk: 1, leather: 0.6, metal: 3 },
  dryContainer: { machine: 0.15, hanger: 1, rack: 1, pile: 0.5, floor: 0.5, drawer: 0.1, bag: 0.1 }, // when not worn (chair: pile)
  dirt: { base: 0.35, sweat: 1, mud: 2, underwearFactor: 1.6, outerFactor: 0.3 },
  wrinkle: { sitting: 2.5, walking: 1, standing: 1, active: 1, lying: 4, wet: 1.5 },
  smell: { sweat: 0.8, dirty: 0.5 },
  rub: { from: 1.2, per: 4, heal: 3, healCovered: 0.4, zones: { feet: ["feet"], hips: ["hips", "buttocks"], neck: ["neck"] }, pain: 0.03, uncoveredPain: 0.4, labels: [[85, "a raw blister"], [60, "blistered"], [30, "sore"]] },
  strainDecayLying: 0.9, // per hour lying down: what a garment strained away fades a little
  releaseShare: 0.9, // share of the strain of an item removed that is relieved at once
  reliefEvent: [[18, 3], [8, 2], [3, 1]], // [released points >= , intensity]
};
