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
  { min: 10000000, max: 20000000, name: 'Tier 16' },
  { min: 20000000, max: Infinity, name: 'Tier 17' }
];

// Land animals with tier and upgrade options
const LAND_ANIMALS = {
  mouse: { tier: 1, xp: 0, speed: 1, color: '#8B4513', size: 12, ability: null },
  rabbit: { tier: 2, xp: 50, speed: 1.1, color: '#DEB887', size: 14, ability: 'dig_hole' },
  pig: { tier: 3, xp: 200, speed: 1.2, color: '#FFB6C1', size: 18, ability: 'stink' },
  mole: { tier: 4, xp: 450, speed: 1.3, color: '#696969', size: 20, ability: 'dig' },
  deer: { tier: 5, xp: 1000, speed: 1.25, color: '#D2691E', size: 24, ability: 'dig_food' },
  fox: { tier: 6, xp: 2100, speed: 1.4, color: '#FF4500', size: 22, ability: 'pull_hole' },
  zebra: { tier: 7, xp: 4200, speed: 1.35, color: '#F5F5F5', size: 28, ability: 'kick' },
  donkey: { tier: 7, xp: 4200, speed: 1.3, color: '#A0522D', size: 26, ability: 'back_kick' },
  cheetah: { tier: 8, xp: 7900, speed: 1.5, color: '#F4A460', size: 30, ability: 'extra_boost' },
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

// Ocean animals — base size / POV match land counterpart on the same tier (see animals.md)
const OCEAN_ANIMALS = {
  shrimp: { tier: 1, xp: 0, speed: 1, color: '#FF7F50', size: 12, ability: 'sprint_injured' },
  trout: { tier: 2, xp: 50, speed: 1.15, color: '#4682B4', size: 14, ability: 'extra_boost' },
  crab: { tier: 3, xp: 200, speed: 1.1, color: '#DC143C', size: 18, ability: 'shell' },
  seahorse: { tier: 4, xp: 450, speed: 1.25, color: '#FF69B4', size: 20, ability: 'extra_boost' },
  squid: { tier: 5, xp: 1000, speed: 1.2, color: '#4B0082', size: 24, ability: 'ink' },
  jellyfish: { tier: 6, xp: 2100, speed: 1.1, color: '#E6E6FA', size: 22, ability: 'sting' },
  turtle: { tier: 7, xp: 4200, speed: 1.1, color: '#228B22', size: 28, ability: 'shell' },
  stingray: { tier: 8, xp: 7900, speed: 1.3, color: '#2F4F4F', size: 30, ability: 'shock' },
  pufferfish: { tier: 9, xp: 15000, speed: 1.2, color: '#FFD700', size: 34, ability: 'puff' },
  swordfish: { tier: 10, xp: 28500, speed: 1.45, color: '#87CEEB', size: 42, ability: 'charge' },
  octopus: { tier: 11, xp: 54000, speed: 1.35, color: '#8B4513', size: 46, ability: 'disguise' },
  shark: { tier: 12, xp: 105000, speed: 1.5, color: '#708090', size: 50, ability: 'dive' },
  killer_whale: { tier: 13, xp: 200000, speed: 1.4, color: '#000000', size: 54, ability: 'wave' },
  blue_whale: { tier: 14, xp: 500000, speed: 1.3, color: '#4169E1', size: 60, ability: 'tail_slap' },
  kraken: { tier: 15, xp: 1000000, speed: 1.45, color: '#2F4F4F', size: 70, ability: 'whirlpool' }
};

// Arctic animals — base size / POV match land counterpart on the same tier (see animals.md)
const ARCTIC_ANIMALS = {
  chipmunk: { tier: 1, xp: 0, speed: 1, color: '#8B4513', size: 12, ability: 'climb' },
  arctic_hare: { tier: 2, xp: 50, speed: 1.1, color: '#F5F5F5', size: 14, ability: 'dig_hole' },
  penguin: { tier: 3, xp: 200, speed: 1.2, color: '#2F4F4F', size: 18, ability: 'slide' },
  seal: { tier: 4, xp: 450, speed: 1.25, color: '#A9A9A9', size: 20, ability: 'slide' },
  reindeer: { tier: 5, xp: 1000, speed: 1.3, color: '#8B4513', size: 24, ability: 'snow' },
  arctic_fox: { tier: 6, xp: 2100, speed: 1.35, color: '#E6E6FA', size: 22, ability: 'pull_hole' },
  muskox: { tier: 7, xp: 4200, speed: 1.4, color: '#4A4A4A', size: 28, ability: 'dash' },
  wolf: { tier: 8, xp: 7900, speed: 1.4, color: '#C0C0C0', size: 30, ability: 'howl' },
  snow_leopard: { tier: 9, xp: 15000, speed: 1.45, color: '#E6E6FA', size: 30, ability: 'extra_boost' },
  walrus: { tier: 10, xp: 28500, speed: 1.3, color: '#808080', size: 42, ability: 'slide' },
  polar_bear: { tier: 11, xp: 54000, speed: 1.35, color: '#F5F5F5', size: 42, ability: 'claw' },
  wolverine: { tier: 12, xp: 105000, speed: 1.4, color: '#2F4F4F', size: 50, ability: 'roar' },
  sabertooth_tiger: { tier: 13, xp: 200000, speed: 1.45, color: '#D2691E', size: 54, ability: 'double_claw' },
  mammoth: { tier: 14, xp: 500000, speed: 1.3, color: '#8B7355', size: 60, ability: 'snowball' },
  yeti: { tier: 15, xp: 1000000, speed: 1.5, color: '#F0F8FF', size: 70, ability: 'freeze' }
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

/** Minimum tier required to consume each food (all foods cap at tier 16). See animals.md. */
const FOOD_MIN_TIER = {
  water_drop: 1,
  berry: 1,
  plankton: 1,
  carrot: 2,
  mushroom_brown: 3,
  blackberry: 3,
  seaweed: 3,
  lilypad: 5,
  cloudberry: 5,
  mushroom_red: 6,
  kelp: 6,
  starfish: 6,
  watermelon_slice: 6,
  pear: 7,
  arctic_nut: 7,
  mushroom_bush: 7,
  banana: 8,
  coconut: 9,
  clam: 9,
  watermelon: 9,
  conch: 11
};

/** Map food item `kind` → FOOD_MIN_TIER key (arctic/island variants share land keys). */
const FOOD_KIND_TO_CONSUMPTION_KEY = {
  water_drop: 'water_drop',
  berry: 'berry',
  land_berry: 'berry',
  plankton: 'plankton',
  carrot: 'carrot',
  mushroom_brown: 'mushroom_brown',
  arctic_mushroom_brown: 'mushroom_brown',
  blackberry: 'blackberry',
  island_blackberry: 'blackberry',
  arctic_blackberry: 'blackberry',
  seaweed: 'seaweed',
  lilypad: 'lilypad',
  arctic_cloudberry: 'cloudberry',
  mushroom_red: 'mushroom_red',
  arctic_mushroom_red: 'mushroom_red',
  kelp: 'kelp',
  starfish: 'starfish',
  watermelon_slice: 'watermelon_slice',
  pear: 'pear',
  island_pear: 'pear',
  arctic_pear: 'pear',
  arctic_nut: 'arctic_nut',
  banana: 'banana',
  coconut: 'coconut',
  clam: 'clam',
  watermelon: 'watermelon',
  conch: 'conch'
};

function foodConsumptionKeyForKind(kind) {
  return FOOD_KIND_TO_CONSUMPTION_KEY[kind] || kind;
}

function foodCanConsumeByTier(kind, tier) {
  const key = foodConsumptionKeyForKind(kind);
  const minTier = FOOD_MIN_TIER[key];
  if (minTier == null) return true;
  return tier >= minTier && tier <= 16;
}

function foodEdibleImagePath(basePath) {
  return basePath.replace(/\.png$/i, '_edible.png');
}

/** XP granted by berry/plankton by player tier (tiers 15–16 share the top value). */
function getBerryPlanktonXp(tier) {
  if (tier <= 6) return 1 + Math.floor(Math.random() * 3);
  if (tier <= 10) return 10;
  if (tier <= 14) return 25;
  return 100;
}

/**
 * Min/max XP per food consumption key. `scale`:
 * - standard: min through tier 10, 30% at 11–12, 50% at 13–14, 100% at 15–16
 * - late: min through tier 11, 30% at 12–14, 100% at 15–16
 * - conch: min through tier 12, 30% at 13–14, 100% at 15–16
 */
const FOOD_XP_RANGES = {
  carrot: { min: 20, max: 300, scale: 'standard' },
  mushroom_brown: { min: 15, max: 120, scale: 'standard' },
  seaweed: { min: 12, max: 150, scale: 'standard' },
  blackberry: { min: 40, max: 250, scale: 'standard' },
  lilypad: { min: 75, max: 1000, scale: 'standard' },
  cloudberry: { min: 110, max: 330, scale: 'standard' },
  mushroom_red: { min: 150, max: 2000, scale: 'standard' },
  kelp: { min: 275, max: 2500, scale: 'standard' },
  starfish: { min: 70, max: 800, scale: 'standard' },
  watermelon_slice: { min: 400, max: 3000, scale: 'standard' },
  pear: { min: 300, max: 2500, scale: 'standard' },
  arctic_nut: { min: 370, max: 2000, scale: 'standard' },
  mushroom_bush: { min: 1200, max: 15000, scale: 'standard' },
  banana: { min: 170, max: 1800, scale: 'late', treeClimberPenalty: 0.33 },
  coconut: { min: 350, max: 3000, scale: 'late', treeClimberPenalty: 0.33 },
  clam: { min: 250, max: 1000, scale: 'late' },
  watermelon: { min: 1000, max: 10000, scale: 'late' },
  conch: { min: 6000, max: 20000, scale: 'conch' }
};

/** Hill/fruit-tree climbers receive reduced banana/coconut XP. */
const TREE_CLIMBER_ANIMALS = new Set([
  'chipmunk',
  'gorilla',
  'bear',
  'boa',
  'spider',
  'polar_bear',
  'sabertooth_tiger',
  'yeti',
  'crab',
  'turtle',
  'seal',
  'walrus'
]);

function playerCanClimbTrees(animal) {
  return TREE_CLIMBER_ANIMALS.has(animal);
}

function foodXpRangeFraction(scale, tier) {
  if (scale === 'late') {
    if (tier <= 11) return 0;
    if (tier <= 14) return 0.3;
    return 1;
  }
  if (scale === 'conch') {
    if (tier <= 12) return 0;
    if (tier <= 14) return 0.3;
    return 1;
  }
  if (tier <= 10) return 0;
  if (tier <= 12) return 0.3;
  if (tier <= 14) return 0.5;
  return 1;
}

/** XP for eating one food item (or mushroom bush hit). Tier 15 and 16 always match. */
function getFoodXpForKind(kind, tier, animal) {
  const key = foodConsumptionKeyForKind(kind);
  if (key === 'water_drop') return 0;
  if (key === 'berry' || key === 'plankton') return getBerryPlanktonXp(tier);
  const range = FOOD_XP_RANGES[key];
  if (!range) return 3;
  const frac = foodXpRangeFraction(range.scale || 'standard', tier);
  let xp = range.min + (range.max - range.min) * frac;
  if (range.treeClimberPenalty && animal && playerCanClimbTrees(animal)) {
    xp *= 1 - range.treeClimberPenalty;
  }
  return Math.round(xp);
}

function grantFoodXp(player, kind) {
  if (!player) return;
  const tier =
    typeof getPlayerFeatureTier === 'function'
      ? getPlayerFeatureTier(player)
      : typeof player.getTier === 'function'
        ? player.getTier()
        : getTier(player.xp || 0);
  const xpGain = getFoodXpForKind(kind, tier, player.animal);
  if (xpGain <= 0) return;
  if (typeof grantPlayerXp === 'function') grantPlayerXp(player, xpGain);
  else if (typeof applyPlayerXp === 'function') applyPlayerXp(player, player.xp + xpGain);
  else {
    player.xp += xpGain;
    if (typeof player.updateFromAnimal === 'function') player.updateFromAnimal();
    if (typeof checkPendingUpgrade === 'function') checkPendingUpgrade();
  }
}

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
/** Body circle diameter on 500×500 sprite; scales proportionally with image size (334 → 33.4 at 50×50). */
const PLAYER_BODY_DIAMETER_REF_PX = 334;
/** Ring lip beyond body at 500×500 ref (diameter px); thickness is half in world space. */
const PLAYER_CONTOUR_DIAMETER_OFFSET_PX = 10;
/** Pulse adds this many diameter px at peak (500×500 ref). */
const PLAYER_CONTOUR_DIAMETER_PULSE_PX = 4;
const MOUSE_CONTOUR_PULSE_HZ = 0.5;
/** Ring thickness in world px: mouse–pig (tier ≤3) vs mole and above (grows a bit with tier). */
const PLAYER_CONTOUR_RING_THICKNESS_EARLY_WORLD = 5;
const PLAYER_CONTOUR_RING_THICKNESS_AFTER_PIG_WORLD = 7;
const PLAYER_CONTOUR_RING_THICKNESS_PER_TIER = 0.32;
const PIG_ANIMAL_TIER = 3;
/** Pulse adds this much world px to ring thickness at peak (0 = fixed 5 px ring). */
const PLAYER_CONTOUR_RING_PULSE_WORLD = 0;
/** @deprecated */
const MOUSE_CONTOUR_DIAMETER_MIN_PX =
  PLAYER_BODY_DIAMETER_REF_PX + PLAYER_CONTOUR_DIAMETER_OFFSET_PX;
const MOUSE_CONTOUR_DIAMETER_MAX_PX =
  MOUSE_CONTOUR_DIAMETER_MIN_PX + PLAYER_CONTOUR_DIAMETER_PULSE_PX;
/** Deer ring nudge: 1 sprite px down-left (opposite of the original up-right shift). */
const DEER_CONTOUR_RING_OFFSET_SPRITE_PX = { x: -1, y: 1 };

function getPlayerContourRingOffsetSpritePx(animal) {
  return animal === 'deer' ? DEER_CONTOUR_RING_OFFSET_SPRITE_PX : { x: 0, y: 0 };
}

function computePlayerContourPulseT(timeSec) {
  const t = timeSec != null ? timeSec : performance.now() / 1000;
  return 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * MOUSE_CONTOUR_PULSE_HZ - Math.PI / 2);
}

function getPlayerSpriteRadiusPx(animal) {
  if (typeof PlayerSprite !== 'undefined' && PlayerSprite.getSpriteRadiusPx) {
    return PlayerSprite.getSpriteRadiusPx(animal);
  }
  return MOUSE_SPRITE_REF_HEIGHT / 2;
}

function getPlayerSpriteImageHeight(animal) {
  if (typeof PlayerSprite !== 'undefined') {
    const img = PlayerSprite.getImage(animal);
    if (img) return img.naturalHeight || img.height;
  }
  return MOUSE_SPRITE_REF_HEIGHT;
}

/** Body circle diameter in sprite pixel space; 334 px at 500×500, scales with img height. */
function getPlayerBodyDiameterSpritePx(animal, imgHeight) {
  const h =
    imgHeight > 0 ? imgHeight : getPlayerSpriteImageHeight(animal) || MOUSE_SPRITE_REF_HEIGHT;
  return (PLAYER_BODY_DIAMETER_REF_PX * h) / MOUSE_SPRITE_REF_HEIGHT;
}

function getPlayerDrawScaleWorld(visualTileScale, imgHeight) {
  const imgH = imgHeight > 0 ? imgHeight : MOUSE_SPRITE_REF_HEIGHT;
  const tiles = visualTileScale != null ? visualTileScale : 1;
  return (TILE_SIZE * tiles) / imgH;
}

function getPlayerBodyRadiusWorld(animal, visualTileScale, imgHeight) {
  const bodyDiam = getPlayerBodyDiameterSpritePx(animal, imgHeight);
  const drawScaleWorld = getPlayerDrawScaleWorld(visualTileScale, imgHeight);
  return (bodyDiam / 2) * drawScaleWorld;
}

function getPlayerContourRingThicknessBase(animal) {
  const tier = animal ? getAnimalConfigTier(animal) : 1;
  if (tier <= PIG_ANIMAL_TIER) return PLAYER_CONTOUR_RING_THICKNESS_EARLY_WORLD;
  return (
    PLAYER_CONTOUR_RING_THICKNESS_AFTER_PIG_WORLD +
    Math.max(0, tier - (PIG_ANIMAL_TIER + 1)) * PLAYER_CONTOUR_RING_THICKNESS_PER_TIER
  );
}

function getPlayerContourRingThicknessWorld(timeSec, animal) {
  return getPlayerContourRingThicknessBase(animal) + PLAYER_CONTOUR_RING_PULSE_WORLD * computePlayerContourPulseT(timeSec);
}

function getPlayerContourRingThicknessScreenPx(animal, timeSec) {
  return getPlayerContourRingThicknessBase(animal);
}

function getPlayerContourOuterRadiusWorld(animal, visualTileScale, imgHeight, timeSec) {
  return (
    getPlayerBodyRadiusWorld(animal, visualTileScale, imgHeight) +
    getPlayerContourRingThicknessWorld(timeSec, animal)
  );
}

function getPlayerContourMaxDiameterSpritePx(animal, imgHeight) {
  const imgH = imgHeight > 0 ? imgHeight : MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = computePlayerVisualTileScale(animal, 0);
  const innerR = getPlayerBodyDiameterSpritePx(animal, imgH) / 2;
  const drawScaleWorld = getPlayerDrawScaleWorld(visualTiles, imgH);
  const maxThicknessSprite =
    getPlayerContourRingThicknessWorld(0, animal) / drawScaleWorld;
  return (innerR + maxThicknessSprite) * 2;
}

function computePlayerContourRadiusWorld(
  animal,
  xp,
  tileSize,
  timeSec,
  visualTileScale
) {
  const imgH = getPlayerSpriteImageHeight(animal);
  const tiles =
    visualTileScale != null ? visualTileScale : computePlayerVisualTileScale(animal, xp);
  return getPlayerContourOuterRadiusWorld(animal, tiles, imgH, timeSec);
}

function computePlayerBodyRadiusScreenPx(animal, visualTileScale, imgHeight, cameraScale) {
  const scale = cameraScale > 0 ? cameraScale : 1;
  return getPlayerBodyRadiusWorld(animal, visualTileScale, imgHeight) * scale;
}

function computePlayerContourRingThicknessScreenPx(timeSec, cameraScale, animal) {
  const scale = cameraScale > 0 ? cameraScale : 1;
  return getPlayerContourRingThicknessWorld(timeSec, animal) * scale;
}

/** Outer contour radius in screen px (matches Player.draw ring). */
function computePlayerContourRadiusScreenPx(animal, visualTileScale, imgHeight, cameraScale, timeSec) {
  const inner = computePlayerBodyRadiusScreenPx(animal, visualTileScale, imgHeight, cameraScale);
  const thickness = computePlayerContourRingThicknessScreenPx(timeSec, cameraScale, animal);
  return inner + thickness;
}

/** Draw green body ring in screen px (upgrade brackets, etc.). */
function drawPlayerContourRingScreen(ctx, cx, cy, animal, imgDisplayPx, color) {
  const bodyDiam =
    PLAYER_BODY_DIAMETER_REF_PX * (imgDisplayPx / MOUSE_SPRITE_REF_HEIGHT);
  const innerR = bodyDiam / 2;
  const thickness = getPlayerContourRingThicknessScreenPx(animal, 0);
  const outerR = innerR + thickness;
  ctx.fillStyle = color || '#09992f';
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
}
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
  if (xp >= 1000000) return (xp / 1000000).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (xp >= 1000) return (xp / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
  return Math.floor(xp).toString();
}

/** +1 size per this much total XP, capped (see animals.md). */
const ANIMAL_SIZE_XP_DIVISOR = 30000;
const ANIMAL_SIZE_XP_BONUS_CAP = 10;

/** Baseline visual size in tiles (tier-1 reference). */
const MOUSE_VISUAL_TILES_MIN = 0.96;
const MOUSE_VISUAL_TILES_MAX = 1.6;
const MOUSE_VISUAL_TILES_GROWTH_RATIO = MOUSE_VISUAL_TILES_MAX / MOUSE_VISUAL_TILES_MIN;

/** Zebra baseline max; each tier after zebra adds +0.02 tiles to max (through hippo). */
const ZEBRA_VISUAL_TILES_MAX = 3.12;
const VISUAL_TILES_MAX_STEP_AFTER_ZEBRA = 0.02;

/** Per-animal visual tile bounds while on that tier. Others scale from base size × baseline. */
const ANIMAL_VISUAL_TILES = {
  mouse: { min: 0.96, max: 1.6 },
  rabbit: { min: 0.96, max: 1.84 },
  pig: { min: 1.44, max: 3.06 },
  mole: { min: 1.6, max: 3.02 },
  deer: { min: 2.4, max: 2.94 },
  fox: { min: 2.44, max: 3.06 },
  zebra: { min: 2.24, max: ZEBRA_VISUAL_TILES_MAX },
  cheetah: { min: 2.4, max: ZEBRA_VISUAL_TILES_MAX + VISUAL_TILES_MAX_STEP_AFTER_ZEBRA },
  gorilla: { min: 2.6, max: 3.34 },
  lion: { min: 2.6, max: 3.34 },
  bear: { min: 2.64, max: 3.5 },
  crocodile: { min: 2.8, max: 3.42 },
  rhino: { min: 2.84, max: 3.72 },
  cobra: { min: 2.7, max: 3.72 },
  hippo: { min: 2.88, max: 3.8 },
  boa: { min: 2.8, max: 3.8 },
  spider: { min: 2.08, max: 3.8 },
  elephant: { min: 4.84, max: 6.65 },
  dragon: { min: 3.96, max: 5.77 },
  black_dragon: { min: 8, max: 10 },
  shrimp: { min: 0.96, max: 1.6 },
  trout: { min: 0.96, max: 1.84 },
  crab: { min: 1.44, max: 3.06 },
  seahorse: { min: 1.6, max: 3.02 },
  squid: { min: 2.4, max: 2.94 },
  jellyfish: { min: 1.44, max: 3.14 },
  turtle: { min: 2.24, max: 3.14 },
  stingray: { min: 2.4, max: ZEBRA_VISUAL_TILES_MAX + VISUAL_TILES_MAX_STEP_AFTER_ZEBRA },
  pufferfish: { min: 1.8, max: 3.34 },
  swordfish: { min: 2.64, max: 3.38 },
  octopus: { min: 2.8, max: 3.42 },
  shark: { min: 2.6, max: 3.46 },
  killer_whale: { min: 2.72, max: 3.92 },
  blue_whale: { min: 4.84, max: 6.65 },
  kraken: { min: 3.96, max: 5.77 },
  chipmunk: { min: 0.96, max: 1.6 },
  arctic_hare: { min: 0.96, max: 1.84 },
  penguin: { min: 1.44, max: 3.06 },
  seal: { min: 1.6, max: 3.02 },
  reindeer: { min: 2.4, max: 2.94 },
  arctic_fox: { min: 2.44, max: 3.06 },
  muskox: { min: 2.24, max: 3.12 },
  wolf: { min: 2.4, max: 3.14 },
  snow_leopard: { min: 2.4, max: 3.14 },
  walrus: { min: 2.64, max: 3.5 },
  polar_bear: { min: 2.64, max: 3.5 },
  wolverine: { min: 2.6, max: 3.46 },
  sabertooth_tiger: { min: 2.72, max: 3.92 },
  mammoth: { min: 4.84, max: 6.65 },
  yeti: { min: 3.8, max: 5.61 }
};

const VISUAL_TILES_STEP_AFTER_GORILLA = 0.04;
const VISUAL_TILES_GORILLA_CHAIN = [];
const VISUAL_TILES_GORILLA_CHAIN_OFFSET = 7;

function getGorillaVisualTileBounds() {
  const scale = getAnimalBaseSize('gorilla') / MOUSE_BASE_SIZE;
  const min = scale * MOUSE_VISUAL_TILES_MIN;
  return { min, max: min * MOUSE_VISUAL_TILES_GROWTH_RATIO };
}

/** Ease-in power curve: ~40% of min→max size at tier midpoint (0.5^p = 0.40). */
const TIER_VISUAL_GROWTH_EASE_POWER = Math.log(0.4) / Math.log(0.5);

function tierVisualGrowthEase(t) {
  t = Math.max(0, Math.min(1, t));
  return Math.pow(t, TIER_VISUAL_GROWTH_EASE_POWER);
}

function computeTierVisualTileScale(xp, tierMinXp, tierMaxXp, minTiles, maxTiles) {
  const span = tierMaxXp - tierMinXp;
  if (span <= 0) return xp >= tierMinXp ? maxTiles : minTiles;
  const t = (xp - tierMinXp) / span;
  const eased = tierVisualGrowthEase(Math.max(0, Math.min(1, t)));
  return minTiles + (maxTiles - minTiles) * eased;
}

function getTierVisualXpBounds(tier) {
  const idx = Math.max(0, Math.min(TIERS.length - 1, tier - 1));
  const tierMinXp = TIERS[idx].min;
  if (tier >= TIERS.length) {
    return { tierMinXp, tierMaxXp: tierMinXp };
  }
  return { tierMinXp, tierMaxXp: TIERS[tier].min - 1 };
}

function getAnimalVisualTileBounds(animal) {
  const explicit = ANIMAL_VISUAL_TILES[animal];
  if (explicit) return explicit;
  const chainIdx = VISUAL_TILES_GORILLA_CHAIN.indexOf(animal);
  if (chainIdx >= 0) {
    const g = getGorillaVisualTileBounds();
    const d = (VISUAL_TILES_GORILLA_CHAIN_OFFSET + chainIdx) * VISUAL_TILES_STEP_AFTER_GORILLA;
    return { min: g.min + d, max: g.max + d };
  }
  const baseSize = getAnimalBaseSize(animal);
  const scale = baseSize / MOUSE_BASE_SIZE;
  const min = scale * MOUSE_VISUAL_TILES_MIN;
  const max = min * MOUSE_VISUAL_TILES_GROWTH_RATIO;
  return { min, max };
}

/** On-screen / world sprite extent in tiles (eased growth within current animal tier). */
function getAnimalConfigTier(animal) {
  if (animal === 'black_dragon') return 16;
  const def = LAND_ANIMALS[animal] || OCEAN_ANIMALS[animal] || ARCTIC_ANIMALS[animal];
  return def ? def.tier : 1;
}

/** Tier used for food, abilities, and collision — current animal only, not XP eligibility. */
function getPlayerFeatureTier(player) {
  if (!player) return 1;
  if (player.animal) return getAnimalConfigTier(player.animal);
  return getTier(player.xp || 0);
}

/** Cap XP used for size/POV growth until the player picks the next tier upgrade. */
function getEffectiveXpForAnimalTier(animal, xp) {
  if (animal === 'black_dragon') return xp;
  const animalTier = getAnimalConfigTier(animal);
  if (animalTier >= TIERS.length) return xp;
  return Math.min(xp, TIERS[animalTier].min - 1);
}

function computePlayerVisualTileScale(animal, xp) {
  const effectiveXp = getEffectiveXpForAnimalTier(animal, xp);
  const tier = getAnimalConfigTier(animal);
  const { tierMinXp, tierMaxXp } = getTierVisualXpBounds(tier);
  const bounds = getAnimalVisualTileBounds(animal);
  return computeTierVisualTileScale(effectiveXp, tierMinXp, tierMaxXp, bounds.min, bounds.max);
}

/** Exponential lerp rate for visual growth toward XP target (matches camera follow). */
const PLAYER_VISUAL_GROW_LERP = 8;

function getPlayerVisualTileScale(player) {
  const base =
    player.visualTileScale != null
      ? player.visualTileScale
      : computePlayerVisualTileScale(
          player.animal,
          getEffectiveXpForAnimalTier(player.animal, player.xp)
        );
  const mult = player._healthSizeMult != null ? player._healthSizeMult : 1;
  return base * mult;
}

function getAnimalDef(animal) {
  const key = animal === 'black_dragon' ? 'dragon' : animal;
  return LAND_ANIMALS[key] || OCEAN_ANIMALS[key] || ARCTIC_ANIMALS[key] || null;
}

function getAnimalBaseSize(animal) {
  const def = getAnimalDef(animal);
  return def ? def.size : MOUSE_BASE_SIZE;
}

/** Stat/collision size from base size and total XP. */
function computeAnimalSize(baseSize, xp) {
  return baseSize + Math.min(xp / ANIMAL_SIZE_XP_DIVISOR, ANIMAL_SIZE_XP_BONUS_CAP);
}

function computePlayerSize(animal, xp) {
  return computeAnimalSize(getAnimalBaseSize(animal), xp);
}

/** Mouse baseline stat size. */
const MOUSE_BASE_SIZE = 12;

/** Default camera POV in tiles: fast growth tiers 1–5, fox tier 6 slightly tighter, then to 30×18 at dragon. */
const POV_TILES_W_MIN = 18;
const POV_TILES_H_MIN = 10.75;
const POV_TILES_W_TIER5 = 26;
const POV_TILES_H_TIER5 = 14.625;
const POV_TILES_W_TIER6 = 25.5;
const POV_TILES_H_TIER6 = 15.75;
const POV_TILES_W_MAX = 30;
const POV_TILES_H_MAX = 18;
const POV_TILES_H_TIER16 = 24;
const POV_TILES_W_TIER16 = POV_TILES_H_TIER16 * (POV_TILES_W_MAX / POV_TILES_H_MAX);
const POV_TIER_MIN = 1;
const POV_TIER_FAST_GROWTH_MAX = 5;
const POV_TIER_FOX = 6;
const POV_TIER_MAX = 15;
const POV_TIER_BLACK_DRAGON = 16;
const POV_LERP_MS = 650;
/** Camera pan duration when teleporting across biomes on upgrade. */
const CAMERA_POS_LERP_MS = 480;

function povTierEase(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

function getTierPovTiles(tier) {
  if (tier >= POV_TIER_BLACK_DRAGON) {
    return { w: POV_TILES_W_TIER16, h: POV_TILES_H_TIER16 };
  }
  const clampedTier = Math.max(POV_TIER_MIN, Math.min(tier, POV_TIER_MAX));
  if (clampedTier <= POV_TIER_FAST_GROWTH_MAX) {
    const span = POV_TIER_FAST_GROWTH_MAX - POV_TIER_MIN;
    const t = span > 0 ? (clampedTier - POV_TIER_MIN) / span : 0;
    const e = povTierEase(t);
    return {
      w: POV_TILES_W_MIN + (POV_TILES_W_TIER5 - POV_TILES_W_MIN) * e,
      h: POV_TILES_H_MIN + (POV_TILES_H_TIER5 - POV_TILES_H_MIN) * e
    };
  }
  if (clampedTier <= POV_TIER_FOX) {
    const span = POV_TIER_FOX - POV_TIER_FAST_GROWTH_MAX;
    const t = span > 0 ? (clampedTier - POV_TIER_FAST_GROWTH_MAX) / span : 0;
    const e = povTierEase(t);
    return {
      w: POV_TILES_W_TIER5 + (POV_TILES_W_TIER6 - POV_TILES_W_TIER5) * e,
      h: POV_TILES_H_TIER5 + (POV_TILES_H_TIER6 - POV_TILES_H_TIER5) * e
    };
  }
  const span = POV_TIER_MAX - POV_TIER_FOX;
  const t = span > 0 ? (clampedTier - POV_TIER_FOX) / span : 0;
  const e = povTierEase(t);
  return {
    w: POV_TILES_W_TIER6 + (POV_TILES_W_MAX - POV_TILES_W_TIER6) * e,
    h: POV_TILES_H_TIER6 + (POV_TILES_H_MAX - POV_TILES_H_TIER6) * e
  };
}

function getTierDefaultPovTiles(tier) {
  return getTierPovTiles(tier);
}

/**
 * Contour stroke in screen px: scales with camera so thickness stays proportional to
 * the feature on screen (same approach as tile grid line width in world units × scale).
 * `nominalScreenPx` is the thickness at tier-1 default POV on this canvas width.
 */
function mapFeatureContourLineWidthScreenPx(cameraScale, nominalScreenPx, canvasWidthPx) {
  const scale = cameraScale > 0 ? cameraScale : 1;
  const w =
    canvasWidthPx > 0
      ? canvasWidthPx
      : typeof canvas !== 'undefined' && canvas && canvas.width
        ? canvas.width
        : 1024;
  const pov = getTierDefaultPovTiles(POV_TIER_MIN);
  const refScale = w / (pov.w * TILE_SIZE);
  if (!(refScale > 0)) return nominalScreenPx;
  return nominalScreenPx * (scale / refScale);
}
