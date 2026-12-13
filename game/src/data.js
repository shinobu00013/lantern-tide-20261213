// Lantern Tide field guide: every species, price and upgrade in one place.
// `window` is the slice of the evening (0 = first dusk, 1 = deep night) in
// which the species feeds near the lanterns; `depth` is 0 shallow, 1 deep.

const SPECIES = [
  {
    id: "ember-minnow", name: "Ember Minnow", rarity: "Common",
    window: [0.0, 0.55], depth: 0.16, weight: [0.1, 0.5], rate: 14,
    fight: 0.25, size: 0.55, pattern: "stripe",
    body: "#e8843c", belly: "#f7c873", fin: "#b8541e", accent: "#ffe3a3",
    note: "Glows faintly where the last sun touches the water.",
  },
  {
    id: "glass-perch", name: "Glass Perch", rarity: "Common",
    window: [0.0, 0.7], depth: 0.28, weight: [0.3, 1.1], rate: 18,
    fight: 0.35, size: 0.75, pattern: "bands",
    body: "#7fc9bd", belly: "#dff5ec", fin: "#3f8f83", accent: "#ffffff",
    note: "Nearly transparent; you spot it by its shadow.",
  },
  {
    id: "honey-drum", name: "Honey Drum", rarity: "Common",
    window: [0.05, 0.8], depth: 0.5, weight: [0.8, 2.6], rate: 16,
    fight: 0.5, size: 1.0, pattern: "spots",
    body: "#c98f2e", belly: "#f2d492", fin: "#8a5d17", accent: "#6e4710",
    note: "Hums a low note against the hull when it rains.",
  },
  {
    id: "mist-carp", name: "Mist Carp", rarity: "Common",
    window: [0.1, 0.9], depth: 0.55, weight: [1.2, 4.2], rate: 15,
    fight: 0.55, size: 1.15, pattern: "scales",
    body: "#8fa8c8", belly: "#e6edf7", fin: "#5a7196", accent: "#d9e6f5",
    note: "Rises with the fog and vanishes with it.",
  },
  {
    id: "lantern-koi", name: "Lantern Koi", rarity: "Uncommon",
    window: [0.0, 0.5], depth: 0.22, weight: [0.6, 2.0], rate: 42,
    fight: 0.45, size: 0.95, pattern: "koi",
    body: "#f3e3c2", belly: "#fff6e0", fin: "#e0a458", accent: "#d6492f",
    note: "Said to follow lit boats home for luck.",
  },
  {
    id: "cinder-pike", name: "Cinder Pike", rarity: "Uncommon",
    window: [0.15, 0.75], depth: 0.45, weight: [1.5, 5.0], rate: 38,
    fight: 0.85, size: 1.3, pattern: "stripe",
    body: "#9c4a2d", belly: "#e8b083", fin: "#5f2a16", accent: "#ffd9a0",
    note: "Strikes hard, then sulks. Reel with patience.",
  },
  {
    id: "velvet-eel", name: "Velvet Eel", rarity: "Uncommon",
    window: [0.45, 1.0], depth: 0.85, weight: [0.7, 2.4], rate: 55,
    fight: 0.7, size: 1.25, pattern: "eel",
    body: "#5b3a7a", belly: "#a583c4", fin: "#38224f", accent: "#d9c2f2",
    note: "A ribbon of dusk that only swims after dark.",
  },
  {
    id: "moonfin-trout", name: "Moonfin Trout", rarity: "Rare",
    window: [0.5, 1.0], depth: 0.4, weight: [1.0, 3.4], rate: 85,
    fight: 0.8, size: 1.1, pattern: "spots",
    body: "#a8d8e8", belly: "#f2fbff", fin: "#5d97ad", accent: "#2e6b84",
    note: "Its fins catch moonlight like small sails.",
  },
  {
    id: "starback-catfish", name: "Starback Catfish", rarity: "Rare",
    window: [0.6, 1.0], depth: 0.92, weight: [3.0, 9.0], rate: 78,
    fight: 1.0, size: 1.55, pattern: "stars",
    body: "#2c3566", belly: "#7d89b8", fin: "#1a2044", accent: "#ffe9a8",
    note: "Whiskers long as mooring ropes; back dusted with stars.",
  },
  {
    id: "aurora-salmon", name: "Aurora Salmon", rarity: "Legendary",
    window: [0.72, 1.0], depth: 0.62, weight: [2.5, 7.5], rate: 160,
    fight: 1.2, size: 1.45, pattern: "aurora",
    body: "#3fae8a", belly: "#d8f7e8", fin: "#1f6e57", accent: "#b48ce8",
    note: "Runs only when the sky itself starts to shimmer.",
  },
];

const RARITY_RANK = { Common: 0, Uncommon: 1, Rare: 2, Legendary: 3 };

const RARITY_COLOR = {
  Common: "#cfe3d8",
  Uncommon: "#8fd8ff",
  Rare: "#c9a2ff",
  Legendary: "#ffd166",
};

// Three upgrade ladders sold at the market stall. Each tier is bought once,
// in order; `effect` is read by the game logic.
const UPGRADES = [
  {
    id: "rod", name: "Rod", icon: "rod",
    blurb: "Longer casts, gentler tension.",
    tiers: [
      { name: "Willow Rod", cost: 60, effect: { cast: 1.12, tension: 0.88 } },
      { name: "Bamboo Rod", cost: 150, effect: { cast: 1.24, tension: 0.76 } },
      { name: "Moonwood Rod", cost: 340, effect: { cast: 1.4, tension: 0.62 } },
    ],
  },
  {
    id: "bait", name: "Bait", icon: "bait",
    blurb: "Fish bite sooner; rarer fish take notice.",
    tiers: [
      { name: "Honey Dough", cost: 50, effect: { bite: 0.8, luck: 1.25 } },
      { name: "Firefly Paste", cost: 140, effect: { bite: 0.62, luck: 1.6 } },
      { name: "Star Anise Lure", cost: 320, effect: { bite: 0.45, luck: 2.2 } },
    ],
  },
  {
    id: "lantern", name: "Lantern", icon: "lantern",
    blurb: "Brighter water; the evening lasts longer.",
    tiers: [
      { name: "Paper Lantern", cost: 55, effect: { glow: 1.3, evening: 1.15 } },
      { name: "Brass Lantern", cost: 145, effect: { glow: 1.65, evening: 1.32 } },
      { name: "Aurora Lantern", cost: 330, effect: { glow: 2.1, evening: 1.55 } },
    ],
  },
];

function speciesById(id) {
  return SPECIES.find((s) => s.id === id) || SPECIES[0];
}

function priceOf(catchEntry) {
  const sp = speciesById(catchEntry.speciesId);
  return Math.max(1, Math.round(catchEntry.weight * sp.rate));
}
