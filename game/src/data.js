// Dawnlight Angler — static tables: the lake's fish, the tackle shelf, the sky's moods.
// Everything here is plain data; the simulation in main.js reads it and the painter in
// render.js borrows the colours. Prices are festival coins, paid the moment a fish lands.

export const DAY_START = 6 * 60;          // 06:00, first light on the water
export const DAY_END = 20 * 60;           // 20:00, lanterns come on and the festival judges
export const FESTIVAL_GOAL = 400;         // coins of catch to win the day
export const CLOCK_RATE = 2;              // in-game minutes per real second (a day ≈ 7 minutes)

// zone: where in the lake the species feeds — 0 shallows, 1 middle water, 2 the deep drop-off.
// behaviour drives the reel fight: 'calm' steady, 'dasher' sudden surges, 'stubborn' long
// heavy pulls, 'zigzag' darts side to side and spikes the line in short bursts.
// weight is the base bite weight before bait, weather, hour and cast quality bend it.
export const SPECIES = [
  { id: 'sun-minnow',    name: 'Sun Minnow',       rarity: 'Common',    price: 6,   zone: 0, weight: 100, strength: 0.25, behaviour: 'calm',     size: 0.55, body: '#f2c14e', fin: '#d98e2b', belly: '#fbe8b0' },
  { id: 'pebble-perch',  name: 'Pebble Perch',     rarity: 'Common',    price: 9,   zone: 0, weight: 86,  strength: 0.32, behaviour: 'calm',     size: 0.65, body: '#8fae6b', fin: '#5d7d43', belly: '#e4ecc8' },
  { id: 'reed-darter',   name: 'Reed Darter',      rarity: 'Common',    price: 12,  zone: 0, weight: 72,  strength: 0.38, behaviour: 'zigzag',   size: 0.6,  body: '#4fae9b', fin: '#2c7a68', belly: '#cdeedd' },
  { id: 'mist-trout',    name: 'Mist Trout',       rarity: 'Uncommon',  price: 18,  zone: 1, weight: 54,  strength: 0.48, behaviour: 'dasher',   size: 0.85, body: '#9db8c9', fin: '#5f8299', belly: '#eef4f6' },
  { id: 'copper-carp',   name: 'Copper Carp',      rarity: 'Uncommon',  price: 22,  zone: 1, weight: 48,  strength: 0.55, behaviour: 'stubborn', size: 1.0,  body: '#c97b3f', fin: '#96531f', belly: '#f3d3a4' },
  { id: 'lily-bass',     name: 'Lily Bass',        rarity: 'Uncommon',  price: 28,  zone: 0, weight: 40,  strength: 0.58, behaviour: 'dasher',   size: 0.95, body: '#5e8f4e', fin: '#3c6331', belly: '#e8f0c9' },
  { id: 'dusk-catfish',  name: 'Dusk Catfish',     rarity: 'Uncommon',  price: 35,  zone: 2, weight: 34,  strength: 0.66, behaviour: 'stubborn', size: 1.15, body: '#5a5f8a', fin: '#3b3f63', belly: '#c9cbe0' },
  { id: 'silver-pike',   name: 'Silver Pike',      rarity: 'Rare',      price: 44,  zone: 1, weight: 24,  strength: 0.74, behaviour: 'dasher',   size: 1.2,  body: '#cfd8dc', fin: '#8fa5ad', belly: '#ffffff' },
  { id: 'ember-koi',     name: 'Ember Koi',        rarity: 'Rare',      price: 58,  zone: 1, weight: 18,  strength: 0.78, behaviour: 'zigzag',   size: 1.1,  body: '#e4572e', fin: '#b03a17', belly: '#ffd9b0' },
  { id: 'storm-eel',     name: 'Storm Eel',        rarity: 'Rare',      price: 72,  zone: 2, weight: 14,  strength: 0.85, behaviour: 'zigzag',   size: 1.35, body: '#3d6e8f', fin: '#274a63', belly: '#b9d6e4' },
  { id: 'moon-sturgeon', name: 'Moonlit Sturgeon', rarity: 'Epic',      price: 95,  zone: 2, weight: 9,   strength: 0.95, behaviour: 'stubborn', size: 1.5,  body: '#7d8aa5', fin: '#525f78', belly: '#e6ebf2' },
  { id: 'crystal-gar',   name: 'Crystal Gar',      rarity: 'Epic',      price: 130, zone: 2, weight: 6,   strength: 1.02, behaviour: 'dasher',   size: 1.45, body: '#a8e0e8', fin: '#5fb3c4', belly: '#f2feff' },
  { id: 'gilded-arowana',name: 'Gilded Arowana',   rarity: 'Legendary', price: 180, zone: 1, weight: 3.2, strength: 1.1,  behaviour: 'zigzag',   size: 1.55, body: '#e8b93b', fin: '#b8860b', belly: '#fff3c4' },
  { id: 'aurora-serpent',name: 'Aurora Serpent',   rarity: 'Legendary', price: 320, zone: 2, weight: 1.4, strength: 1.25, behaviour: 'dasher',   size: 1.9,  body: '#6fe3b5', fin: '#8a6fe8', belly: '#eafff3' },
];

export const RARITY_COLOUR = {
  Common: '#b9c4c9', Uncommon: '#7fd08a', Rare: '#5fb3e8', Epic: '#c792ea', Legendary: '#ffd54f',
};

// Bait bends the bite table: `rare` multiplies the weight of Rare-and-better species,
// `speed` shortens the wait for a bite. Bread crumb is free and endless; the rest is
// bought in packs of five at the tackle shop and spent one piece per cast.
export const BAITS = [
  { id: 'crumb',   name: 'Bread Crumb',  price: 0,  pack: Infinity, rare: 1.0, speed: 1.0,  blurb: 'Free forever. The minnows approve.' },
  { id: 'worm',    name: 'Garden Worm',  price: 12, pack: 5,        rare: 1.7, speed: 1.25, blurb: 'Honest bait. Bigger mouths notice.' },
  { id: 'shimmer', name: 'Shimmer Lure', price: 30, pack: 5,        rare: 3.2, speed: 1.1,  blurb: 'Flashes like a drowning star.' },
  { id: 'aurora',  name: 'Aurora Mote',  price: 65, pack: 5,        rare: 6.0, speed: 0.95, blurb: 'Smells faintly of northern lights.' },
];

// Three tiers of hardware. Rod widens the perfect-cast band, reel hauls faster,
// line forgives a pinned tension meter for longer before it snaps.
export const UPGRADES = [
  { id: 'rod',  name: 'Rod',  tiers: ['Willow Switch', 'Split-Cane Rod', 'Dawnlight Rod'],  prices: [0, 70, 170],
    blurb: 'Wider perfect-cast band, longer casts.' },
  { id: 'reel', name: 'Reel', tiers: ['Wooden Spool', 'Brass Reel', 'Festival Reel'],        prices: [0, 60, 150],
    blurb: 'Hauls fish in faster while you hold.' },
  { id: 'line', name: 'Line', tiers: ['Twine', 'Braided Line', 'Aurora Silk'],               prices: [0, 55, 140],
    blurb: 'Tolerates red-line tension far longer.' },
];

export const WEATHERS = [
  { id: 'clear', name: 'Clear',  bite: 1.0,  rare: 1.0 },
  { id: 'windy', name: 'Windy',  bite: 1.15, rare: 1.15 },
  { id: 'rain',  name: 'Rain',   bite: 1.35, rare: 1.45 },
];

// The day in four lights. Dawn and dusk are when the lake is generous; midday is sleepy.
export function phaseAt(minutes) {
  if (minutes < 8 * 60) return { id: 'dawn',  name: 'Dawn',  bite: 1.35, rare: 1.3 };
  if (minutes < 17 * 60) return { id: 'day',  name: 'Day',   bite: 0.9,  rare: 1.0 };
  if (minutes < 19 * 60 + 15) return { id: 'dusk', name: 'Dusk', bite: 1.4, rare: 1.45 };
  return { id: 'night', name: 'Night', bite: 1.1, rare: 1.6 };
}

export const ZONE_NAMES = ['the shallows', 'the middle water', 'the deep drop-off'];
export const zoneOfX = (x) => (x < 660 ? 0 : x < 920 ? 1 : 2);
export const fmtClock = (minutes) => {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.floor(minutes)));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
