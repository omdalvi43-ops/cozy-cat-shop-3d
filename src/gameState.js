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
    id: 'white',
    name: 'White Fluffy',
    emoji: '☁️',
    swatch: '#f2f4f8',
    baseHex: '#f6f5f2',
    stripeHex: '#e2dfe6',
    lightHex: '#ffffff',
    eyeHex: '#2f6ea8',
    eyeRimHex: '#505660',
    noseHex: '#f2a5b0',
    earInnerHex: '#f7c2cc',
    hasTabby: false,
    hasSocks: false,
  },
];

export const CUSTOMER_ARCHETYPES = [
  {
    id: 'granny',
    name: 'Granny',
    skin: 0xf4d2bc,
    outfit: 0xb89ad6,
    accent: 0xf6e6b4,
    hair: 0xe8e8f0,
    scale: 0.96,
  },
  {
    id: 'kid',
    name: 'Kid',
    skin: 0xf2c8a5,
    outfit: 0xffc857,
    accent: 0x6ec1e4,
    hair: 0x6e4736,
    scale: 0.82,
  },
  {
    id: 'office',
    name: 'Office',
    skin: 0xdba988,
    outfit: 0x5c80bc,
    accent: 0xf26c6c,
    hair: 0x2f2624,
    scale: 1.03,
  },
  {
    id: 'chef',
    name: 'Chef',
    skin: 0xf5cfb6,
    outfit: 0xfcfaf6,
    accent: 0x73c2a6,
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
