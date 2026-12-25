/**
 * Persistent game state, catalog definitions, and upgrade helpers.
 * Money-only cozy endless progression (no levels or days).
 */

export const CAT_BREEDS = [
  {
    id: 'orange',
    name: 'Orange Tabby',
    emoji: '🧡',
    swatch: '#e89b52',
    baseHex: '#e39a56',
    stripeHex: '#b86227',
    lightHex: '#fff4e6',
    eyeHex: '#2b1b12',
    eyeRimHex: '#3f2414',
    noseHex: '#d98c84',
    earInnerHex: '#f2b8b5',
    hasTabby: true,
    hasSocks: true,
  },
  {
    id: 'gray',
    name: 'Silver Tabby',
    emoji: '🩶',
    swatch: '#9ca3ad',
    baseHex: '#a8afb8',
    stripeHex: '#323740',
    lightHex: '#f2f4f7',
    eyeHex: '#183a61',
    eyeRimHex: '#1b1f26',
    noseHex: '#d18e8e',
    earInnerHex: '#e8b3b8',
    hasTabby: true,
    hasSocks: true,
  },
  {
    id: 'white',
    name: 'White Fluffy',
    emoji: '☁️',
    swatch: '#f2f4f8',
    baseHex: '#f8f7f4',
    stripeHex: '#e2dfe6',
    lightHex: '#ffffff',
    eyeHex: '#2f6ea8',
    eyeRimHex: '#505660',
    noseHex: '#f2a5b0',
    earInnerHex: '#f7c2cc',
    hasTabby: false,
    hasSocks: false,
  },
  {
    id: 'tuxedo',
    name: 'Tuxedo',
    emoji: '🖤',
    swatch: '#3d405b',
    baseHex: '#343844',
    stripeHex: '#1f222b',
    lightHex: '#f8f8f6',
    eyeHex: '#3e6e44',
    eyeRimHex: '#1b1d24',
    noseHex: '#e29aa2',
    earInnerHex: '#eab4bc',
    hasTabby: false,
    hasSocks: true,
  },
  {
    id: 'calico',
    name: 'Calico',
    emoji: '🤍',
    swatch: '#f6d2a8',
    baseHex: '#f7f1e8',
    stripeHex: '#d87d3e',
    patchHex: '#3c3230',
    lightHex: '#fffdf9',
    eyeHex: '#3d7048',
    eyeRimHex: '#2b211f',
    noseHex: '#eb9ba4',
    earInnerHex: '#f5b8bf',
    hasTabby: false,
    hasCalico: true,
    hasSocks: true,
  },
  {
    id: 'siamese',
    name: 'Siamese',
    emoji: '🤎',
    swatch: '#cbb092',
    baseHex: '#efe2ce',
    stripeHex: '#593d2b',
    lightHex: '#faf2e6',
    eyeHex: '#2b77b8',
    eyeRimHex: '#3d281c',
    noseHex: '#634331',
    earInnerHex: '#cfa69c',
    hasTabby: false,
    hasPoints: true,
    hasSocks: false,
  },
  {
    id: 'gingerwhite',
    name: 'Peach Cream',
    emoji: '🍑',
    swatch: '#f5b583',
    baseHex: '#f2ac72',
    stripeHex: '#d98448',
    lightHex: '#fffbf5',
    eyeHex: '#5c8f3d',
    eyeRimHex: '#5c3c22',
    noseHex: '#f09ba5',
    earInnerHex: '#f7c1c6',
    hasTabby: true,
    hasSocks: true,
  },
  {
    id: 'black',
    name: 'Black Velvet',
    emoji: '🐈‍⬛',
    swatch: '#272933',
    baseHex: '#2a2d36',
    stripeHex: '#1c1e24',
    lightHex: '#3b3e4a',
    eyeHex: '#e3b23c',
    eyeRimHex: '#14151a',
    noseHex: '#574c52',
    earInnerHex: '#9c7880',
    hasTabby: false,
    hasSocks: false,
  },
];

export const CUSTOMER_ARCHETYPES = [
  {
    id: 'granny',
    name: 'Granny',
    skin: 0xf4c9b2,
    outfit: 0xe62e2e, // bright red cardigan like Image 1 & 2!
    accent: 0x52575e, // cozy dark gray scarf
    pants: 0x383b42,
    shoes: 0xe03232,
    hair: 0xe8ebf0,
    hasGlasses: true,
    scale: 1.0,
  },
  {
    id: 'kid',
    name: 'Kid',
    skin: 0xf2c8a5,
    outfit: 0xffc857,
    accent: 0x6ec1e4,
    pants: 0x456990,
    shoes: 0xff6b6b,
    hair: 0x6e4736,
    scale: 0.84,
  },
  {
    id: 'office',
    name: 'Office',
    skin: 0xdba988,
    outfit: 0x5c80bc,
    accent: 0xf26c6c,
    pants: 0x374151,
    shoes: 0x2f2624,
    hair: 0x2f2624,
    scale: 1.03,
  },
  {
    id: 'chef',
    name: 'Chef',
    skin: 0xf5cfb6,
    outfit: 0xfcfaf6,
    accent: 0x73c2a6,
    pants: 0x4b5563,
    shoes: 0x3d332e,
    hair: 0x8b5a3c,
    scale: 1.0,
  },
];

export const UPGRADE_DEFS = [
  {
    id: 'sprayRadius',
    name: 'Wide Spray Nozzle',
    desc: 'Bigger pest-clearing radius',
    icon: '🧴',
    baseCost: 45,
    maxLevel: 3,
    costStep: 40,
  },
  {
    id: 'brushSpeed',
    name: 'Soft Silk Brush',
    desc: 'Clears mud 40% faster',
    icon: '🪮',
    baseCost: 50,
    maxLevel: 3,
    costStep: 45,
  },
  {
    id: 'extraPen',
    name: 'Extra Shelf Spot',
    desc: 'Adds a 4th cat cushion',
    icon: '🛏️',
    baseCost: 110,
    maxLevel: 1,
    costStep: 0,
  },
  {
    id: 'decorPlant',
    name: 'Garden Flowers',
    desc: 'Sunny potted plants & blooms',
    icon: '🪴',
    baseCost: 60,
    maxLevel: 1,
    costStep: 0,
  },
  {
    id: 'decorRug',
    name: 'Cozy Patio Mat',
    desc: 'Soft woven sidewalk rug',
    icon: '🧶',
    baseCost: 70,
    maxLevel: 1,
    costStep: 0,
  },
];

export function createDefaultState() {
  return {
    coins: 40,
    totalEarned: 40,
    customersServed: 0,
    totalStars: 0,
    nextType: 'groom', // alternates 'groom' <-> 'adopt'
    upgrades: {
      sprayRadius: 0,
      brushSpeed: 0,
      extraPen: 0,
      decorPlant: 0,
      decorRug: 0,
    },
  };
}

export function mergeSavedState(saved) {
  const base = createDefaultState();
  if (!saved || typeof saved !== 'object') return base;
  return {
    ...base,
    coins: Number.isFinite(saved.coins) ? saved.coins : base.coins,
    totalEarned: Number.isFinite(saved.totalEarned) ? saved.totalEarned : base.totalEarned,
    customersServed: Number.isFinite(saved.customersServed) ? saved.customersServed : base.customersServed,
    totalStars: Number.isFinite(saved.totalStars) ? saved.totalStars : base.totalStars,
    nextType: saved.nextType === 'adopt' ? 'adopt' : 'groom',
    upgrades: {
      ...base.upgrades,
      ...(saved.upgrades || {}),
    },
  };
}

export function getUpgradeCost(def, state) {
  const level = state.upgrades[def.id] || 0;
  return def.baseCost + level * def.costStep;
}

export function getBreedById(id) {
  return CAT_BREEDS.find((b) => b.id === id) || CAT_BREEDS[0];
}
