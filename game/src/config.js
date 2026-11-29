// Sproutbound — tuning constants, block ids and the spring palette.
// Everything the game balances lives here so the other modules stay about behaviour.

export const WORLD = {
  sx: 48,
  sy: 56,
  sz: 48,
  centerX: 23.5,
  centerZ: 23.5,
  groundY: 16,
  islandRadius: 18,
  gardenRadius: 9,
  beaconY: 36,
};

export const B = {
  AIR: 0,
  TURF: 1,
  DIRT: 2,
  STONE: 3,
  SOIL: 4,
  TIMBER: 5,
  FROND: 6,
  PETAL: 7,
  CRYSTAL: 8,
  MOONBLOOM: 9,
  BLIGHT: 10,
  HEART: 11,
};

// One colour per block; faces get their own shading so cubes read clearly.
export const BLOCK_COLORS = {
  [B.TURF]: 0x6ac94a,
  [B.DIRT]: 0x8d5c36,
  [B.STONE]: 0xaeb9a9,
  [B.SOIL]: 0x6d4426,
  [B.TIMBER]: 0xb0803f,
  [B.FROND]: 0x58c53c,
  [B.PETAL]: 0xff8ec4,
  [B.CRYSTAL]: 0x83e6ff,
  [B.MOONBLOOM]: 0xc9a2ff,
  [B.BLIGHT]: 0x4a2b5c,
  [B.HEART]: 0xffd6ee,
};

// Blocks the player can grow, place and harvest, in hotbar order (keys 1-5).
export const MATERIALS = [
  { key: 'timber', block: B.TIMBER, label: 'Timber', grow: 5.0, tint: 0xc08a4e, start: 10 },
  { key: 'frond', block: B.FROND, label: 'Frond', grow: 4.2, tint: 0x58c53c, start: 8 },
  { key: 'petal', block: B.PETAL, label: 'Petal', grow: 6.0, tint: 0xff8ec4, start: 6 },
  { key: 'crystal', block: B.CRYSTAL, label: 'Crystal', grow: 10.0, tint: 0x83e6ff, start: 3 },
  { key: 'moonbloom', block: B.MOONBLOOM, label: 'Moonbloom', grow: 13.0, tint: 0xc9a2ff, start: 1 },
];

export const RULES = {
  bloomGoal: 5,
  seedWitherLimit: 3,
  waterStart: 24,
  waterMax: 40,
  waterRegen: 1 / 1.6,
  waterRadius: 3.4,
  waterCost: 2,
  cleanseCost: 3,
  moistureDrain: 1 / 13,
  dryLimit: 7.5,
  wateredBoost: 2.0,
  dryPenalty: 0.5,
  blightStart: 18,
  blightCreep: 0.052,
  blightAccel: 0.00075,
  blightLoseAt: 4.0,
  blightCleansePush: 0.9,
  reach: 7.0,
  jump: 8.4,
  gravity: 26,
  walk: 5.4,
  sprint: 8.2,
};
