// Mope.io September 2017 - Configuration
// XP Tier system from spec

const TIERS = [
  { min: 0, max: 50, name: 'Tier 1' },
  { min: 50, max: 200, name: 'Tier 2' },
  { min: 200, max: 450, name: 'Tier 3' },
  { min: 450, max: 1000, name: 'Tier 4' },
  { min: 1000, max: 2100, name: 'Tier 5' },
  { min: 2100, max: 4200, name: 'Tier 6' },
  { min: 4200, max: 7900, name: 'Tier 7' },
  { min: 7900, max: 15000, name: 'Tier 8' },
  { min: 15000, max: 28500, name: 'Tier 9' },
  { min: 28500, max: 54000, name: 'Tier 10' },
  { min: 54000, max: 105000, name: 'Tier 11' },
  { min: 105000, max: 200000, name: 'Tier 12' },
  { min: 200000, max: 500000, name: 'Tier 13' },
  { min: 500000, max: 1000000, name: 'Tier 14' },
  { min: 1000000, max: 10000000, name: 'Tier 15' },
  { min: 10000000, max: Infinity, name: 'Tier 16' }
];

// Land animals with tier and upgrade options
const LAND_ANIMALS = {
  mouse: { tier: 1, xp: 0, speed: 1, color: '#8B4513', size: 12, ability: null },
  rabbit: { tier: 2, xp: 50, speed: 1.1, color: '#DEB887', size: 14, ability: 'burrow' },
  pig: { tier: 3, xp: 200, speed: 1.2, color: '#FFB6C1', size: 18, ability: 'stink' },
  mole: { tier: 4, xp: 450, speed: 1.3, color: '#696969', size: 20, ability: 'dig' },
  deer: { tier: 5, xp: 1000, speed: 1.25, color: '#D2691E', size: 24, ability: 'dig_food' },
  fox: { tier: 6, xp: 2100, speed: 1.4, color: '#FF4500', size: 22, ability: 'pull_hole' },
  zebra: { tier: 7, xp: 4200, speed: 1.35, color: '#F5F5F5', size: 28, ability: 'kick' },
  donkey: { tier: 7, xp: 4200, speed: 1.3, color: '#A0522D', size: 26, ability: 'back_kick' },
  cheetah: { tier: 8, xp: 7900, speed: 1.5, color: '#F4A460', size: 30, ability: 'boost' },
  lion: { tier: 9, xp: 15000, speed: 1.45, color: '#CD853F', size: 36, ability: 'roar' },
  gorilla: { tier: 9, xp: 15000, speed: 1.35, color: '#2F4F4F', size: 34, ability: 'throw' },
  bear: { tier: 10, xp: 28500, speed: 1.4, color: '#8B4513', size: 42, ability: 'claw' },
  crocodile: { tier: 11, xp: 54000, speed: 1.35, color: '#228B22', size: 46, ability: 'bite_pull' },
  rhino: { tier: 12, xp: 105000, speed: 1.4, color: '#708090', size: 50, ability: 'charge' },
  cobra: { tier: 12, xp: 105000, speed: 1.35, color: '#2E8B57', size: 44, ability: 'venom' },
  hippo: { tier: 13, xp: 200000, speed: 1.3, color: '#808080', size: 54, ability: 'groan' },
  boa: { tier: 13, xp: 200000, speed: 1.35, color: '#556B2F', size: 48, ability: 'coil' },
  elephant: { tier: 14, xp: 500000, speed: 1.25, color: '#A9A9A9', size: 60, ability: 'trunk' },
  spider: { tier: 14, xp: 500000, speed: 1.4, color: '#2F4F4F', size: 40, ability: 'web' },
  dragon: { tier: 15, xp: 1000000, speed: 1.5, color: '#DC143C', size: 70, ability: 'fire' }
};

// Ocean animals
const OCEAN_ANIMALS = {
  shrimp: { tier: 1, xp: 0, speed: 1, color: '#FF7F50', size: 10, ability: 'sprint_injured' },
  trout: { tier: 2, xp: 50, speed: 1.15, color: '#4682B4', size: 14, ability: 'sprint' },
  crab: { tier: 3, xp: 200, speed: 1.1, color: '#DC143C', size: 16, ability: 'shell' },
  seahorse: { tier: 4, xp: 450, speed: 1.25, color: '#FF69B4', size: 18, ability: 'boost' },
  squid: { tier: 5, xp: 1000, speed: 1.2, color: '#4B0082', size: 22, ability: 'ink' },
  jellyfish: { tier: 6, xp: 2100, speed: 1.1, color: '#E6E6FA', size: 24, ability: 'sting' },
  turtle: { tier: 7, xp: 4200, speed: 1.1, color: '#228B22', size: 28, ability: 'shell' },
  stingray: { tier: 8, xp: 7900, speed: 1.3, color: '#2F4F4F', size: 32, ability: 'shock' },
  pufferfish: { tier: 9, xp: 15000, speed: 1.2, color: '#FFD700', size: 30, ability: 'puff' },
  swordfish: { tier: 10, xp: 28500, speed: 1.45, color: '#87CEEB', size: 38, ability: 'charge' },
  octopus: { tier: 11, xp: 54000, speed: 1.35, color: '#8B4513', size: 42, ability: 'disguise' },
  shark: { tier: 12, xp: 105000, speed: 1.5, color: '#708090', size: 48, ability: 'dive' },
  killerwhale: { tier: 13, xp: 200000, speed: 1.4, color: '#000000', size: 52, ability: 'wave' },
  bluewhale: { tier: 14, xp: 500000, speed: 1.3, color: '#4169E1', size: 62, ability: 'tail_slap' },
  kraken: { tier: 15, xp: 1000000, speed: 1.45, color: '#2F4F4F', size: 68, ability: 'whirlpool' }
};

// Arctic animals
const ARCTIC_ANIMALS = {
  chipmunk: { tier: 1, xp: 0, speed: 1, color: '#8B4513', size: 12, ability: 'climb' },
  arctichare: { tier: 2, xp: 50, speed: 1.1, color: '#F5F5F5', size: 14, ability: 'burrow' },
  penguin: { tier: 3, xp: 200, speed: 1.2, color: '#2F4F4F', size: 18, ability: 'slide' },
  seal: { tier: 4, xp: 450, speed: 1.25, color: '#A9A9A9', size: 22, ability: 'slide' },
  reindeer: { tier: 5, xp: 1000, speed: 1.3, color: '#8B4513', size: 26, ability: 'snow' },
  arcticfox: { tier: 6, xp: 2100, speed: 1.35, color: '#E6E6FA', size: 24, ability: 'pull_hole' },
  muskox: { tier: 7, xp: 4200, speed: 1.4, color: '#4A4A4A', size: 30, ability: 'dash' },
  walrus: { tier: 8, xp: 7900, speed: 1.3, color: '#808080', size: 36, ability: 'slide' },
  snowleopard: { tier: 9, xp: 15000, speed: 1.45, color: '#E6E6FA', size: 34, ability: 'boost' },
  wolf: { tier: 10, xp: 28500, speed: 1.4, color: '#C0C0C0', size: 40, ability: 'roar' },
  polarbear: { tier: 11, xp: 54000, speed: 1.35, color: '#F5F5F5', size: 46, ability: 'claw' },
  wolverine: { tier: 12, xp: 105000, speed: 1.4, color: '#2F4F4F', size: 42, ability: 'roar' },
  sabertooth: { tier: 13, xp: 200000, speed: 1.45, color: '#D2691E', size: 48, ability: 'double_claw' },
  mammoth: { tier: 14, xp: 500000, speed: 1.3, color: '#8B7355', size: 58, ability: 'snowball' },
  yeti: { tier: 15, xp: 1000000, speed: 1.5, color: '#F0F8FF', size: 66, ability: 'freeze' }
};

// Food definitions
const FOOD_TYPES = {
  berry: { xp: 3, color: '#8B0000', size: 6 },
  redberry: { xp: 1.5, color: '#FF0000', size: 5 },
  mushroom: { xp: 25, color: '#8B4513', size: 8 },
  redmushroom: { xp: 40, color: '#DC143C', size: 9 },
  carrot: { xp: 45, color: '#FF8C00', size: 7 },
  plankton: { xp: 5, color: '#FFA500', size: 4 },
  water_pellet: { xp: 5, color: '#4e66e4', size: 12 },
  lilypad: { xp: 75, color: '#228B22', size: 12 },
  acorn: { xp: 1000, color: '#8B4513', size: 6 },
  meat_small: { xp: 15, color: '#8B0000', size: 6 },
  meat_medium: { xp: 35, color: '#A52A2A', size: 10 },
  meat_large: { xp: 80, color: '#800000', size: 14 }
};

// Map config - tile-based: 300x250 tiles, 100px each
// TILE COORDINATES: bottom-left (0,0), top-right (299,249). Center (150,125). x right, y up.
// PIXEL COORDINATES: (0,0)=bottom-left, (29999,24999)=top-right.
// Oceans: 70 tiles wide (tx 0-69 and 230-299); lake_tile vertical strips at tx 70 and 229; land tx 71-228
// Arctic: 35 rows at top; land/arctic boundary at user y = 215; horizontal lake_tile at y = 215 (internal layout matches draw)
const TILE_SIZE = 100;
/** Player mouse sprite (500×500); contour overlay diameter in sprite pixel space. */
const MOUSE_SPRITE_PATH = 'animals/land/mouse.png';
const MOUSE_SPRITE_REF_WIDTH = 500;
const MOUSE_SPRITE_REF_HEIGHT = 500;
const MOUSE_CONTOUR_DIAMETER_PX = 390;
/** Max camera zoom-in (world units per screen px); must match game zoom cap. Plankton sprite uses this for consistent on-screen size. */
const CAMERA_MAX_SCALE = 3;
const MAP_TILES_W = 300;
const MAP_TILES_H = 250;
const MAP_CONFIG = {
  tileOrigin: 'bottom-left',
  tileMin: { x: 0, y: 0 },
  tileMax: { x: 299, y: 249 },
  width: MAP_TILES_W * TILE_SIZE,
  height: MAP_TILES_H * TILE_SIZE,
  tileSize: TILE_SIZE,
  tilesW: MAP_TILES_W,
  tilesH: MAP_TILES_H,
  oceanLeftEnd: 70,
  landStart: 71,
  landEnd: 230,
  oceanRightStart: 230,
  lakeTileLeftTile: 70,
  lakeTileRightTile: 229,
  arcticRows: 35,
  landCenter: { x: 15000, y: 12500 },
  // Volcano center in user tile coords (bottom-left origin); lava ring stays on circumference around this point
  volcanoCenterUserTiles: { x: 150, y: 107.5 },
  lavaRadius: 132,
  riverWidth: 60,
  riverTxStart: 55,
  riverTxEnd: 246,
  riverTxStep: 10,
  riverOceanOverflow: 80,
  riverImgW: 1000,
  riverImgH: 744,
  // Extra tiles beyond oceanRightStart for upper-river right clip only
  upperRiverClipRightExtraTiles: 0,
  // Shift upper-river left edge in tile units (negative = left)
  upperRiverClipLeftShiftTiles: -1,
  // Shift lower-river clip window (both edges) in tile units
  lowerRiverClipShiftTiles: 0,
  // User tile y where each river band is placed (see map.js internal ty = tilesH - 1 - offset)
  upperRiverOffset: 141,
  lowerRiverOffset: 79
};

function getTier(xp) {
  for (let i = TIERS.length - 1; i >= 0; i--) {
    if (xp >= TIERS[i].min) return i + 1;
  }
  return 1;
}

function formatXP(xp) {
  if (xp >= 1000000) return (xp / 1000000).toFixed(2) + 'm';
  if (xp >= 1000) return (xp / 1000).toFixed(1) + 'K';
  return Math.floor(xp).toString();
}
