// Land food system: cached layouts, lazy image load/unload, spatial queries, unified pulse.

const LAND_FOOD_LAYOUT_CACHE_KEY = 'mope2017.landFood.layout.v1';
const LAND_FOOD_LAYOUT_VERSION = 29;
/** Set true to push food / mushroom bushes off hills, rocks, and spawner mains. */
const FOOD_HILL_COLLISION_ENABLED = true;
const FOOD_HILL_MAX_PASSES = 6;
const FOOD_HILL_VIEW_MARGIN_PX = TILE_SIZE * 3;
const FOOD_HILL_OBSTACLE_CACHE_CELL_PX = 800;
const FOOD_HILL_OBSTACLE_SPATIAL_CELL_PX = 500;
const FOOD_HILL_OBSTACLE_QUERY_PAD_PX = 220;
/** Min ocean depth (0=shore, 1=deep) for biased scatter / POV respawn in ocean. */
const FOOD_OCEAN_SCATTER_MIN_DEPTH = 0.12;
const FOOD_OCEAN_DEEP_CLUSTER_MIN_DEPTH = 0.48;
const FOOD_OCEAN_PLACEMENT_DEPTH_BIAS = 1.28;
const RIVER_OCEAN_MUSHROOM_DESPAWN_AT = 10;
const RIVER_OCEAN_MUSHROOM_DESPAWN_MS = 900;
/** River-stream food that reaches the mouth stays visible this long before removal. */
const RIVER_MOUTH_BEACH_DESPAWN_MS = 30000;
/** Continuous river food stream — spawns at head, drifts downstream, respawns at head when eaten or at the mouth. */
const FOOD_RIVER_TY_SHIFT = 12;
const RIVER_STREAM_MAX_PER_RIVER = 90;
const RIVER_STREAM_HEAD_INSET_PX = TILE_SIZE * 0.85;
const RIVER_STREAM_KIND_WEIGHTS = [
  { kind: 'mushroom_brown', w: 72 },
  { kind: 'mushroom_red', w: 20 },
  { kind: 'seaweed', w: 4 },
  { kind: 'starfish', w: 2 },
  { kind: 'clam', w: 2 }
];
/** Dynamic mushroom bushes: max per biome zone, respawn interval. */
const MUSHROOM_BUSH_REGEN_INTERVAL_MS = 30000;
const MUSHROOM_BUSH_MAX_LAND = 20;
const MUSHROOM_BUSH_MAX_ARCTIC = 10;
const FOOD_POV_SPAWN_MARGIN_TILES = 4;
const FRUIT_TREE_BUSH_COVER_SCALE = 1.22;
const FOOD_SPATIAL_CELL_PX = 500;
const FOOD_VIEW_MARGIN_PX =
  typeof WATER_PELLET_VIEW_MARGIN_PX !== 'undefined' ? WATER_PELLET_VIEW_MARGIN_PX : TILE_SIZE * 8;
const FOOD_LOAD_MARGIN_PX = FOOD_VIEW_MARGIN_PX + TILE_SIZE * 2;
/** Food pulse speed and diameter swing (min → max radius). */
const FOOD_PULSE_HZ = 0.5;
const FOOD_PULSE_MAX_OVER_MIN = 1.17;
/** Mushroom / watermelon burst drops: grow from small to full size (ms). */
const FOOD_BURST_SPAWN_GROW_MS = 280;
/** Random POV respawn for consumed static food (not spawner ring food). */
const FOOD_POV_RESPAWN_MIN_MS = 4800;
const FOOD_POV_RESPAWN_MAX_MS = 7800;
const FOOD_ISLAND_RESPAWN_MIN_MS = 4800;
const FOOD_ISLAND_RESPAWN_MAX_MS = 8800;
const FOOD_MUD_CARROT_RESPAWN_MIN_MS = 6000;
const FOOD_MUD_CARROT_RESPAWN_MAX_MS = 10000;
const FOOD_MUD_CARROT_MIN_SEP_PX = TILE_SIZE * 1.35;
const FOOD_POV_MIN_SEP_PX = TILE_SIZE * 0.55;
const FOOD_REGEN_OUT_OF_VIEW_RETRY_MS = 500;
const FOOD_DYNAMIC_SPAWN_POLL_MS = 1000;
/** Max dynamic ring spawns processed per frame (spreads poll work across frames). */
const FOOD_DYNAMIC_SPAWN_PER_FRAME = 1;
/** Max source-attached food regens processed per frame. */
const FOOD_SOURCE_REGEN_PER_FRAME = 1;
/** Dynamic spawner / lava-lake groups — kept in `map._dynamicGroupActiveCounts`. */
const FOOD_DYNAMIC_GROUP_TYPES = new Set([
  'water_spot',
  'berry_spawner',
  'plankton_spawner',
  'lava_lake'
]);
/** Fruit-tree regen queue top-up — does not need to run every animation frame. */
const FRUIT_TREE_TOP_UP_INTERVAL_MS = 200;
const FRUIT_TREE_TOP_UP_VIEW_MARGIN_PX = 1600;
/** Volcano lava-lake watermelons: respawn delay after eaten (ms). */
const LAVA_LAKE_FOOD_REGEN_MIN_MS = 16000;
const LAVA_LAKE_FOOD_REGEN_MAX_MS = 24000;
const LAVA_LAKE_FOOD_KIND_WEIGHTS = [
  { kind: 'watermelon', w: 0.45 },
  { kind: 'watermelon_slice', w: 0.55 }
];
/** Min center-to-center spacing between food in the same lava lake (tiles). */
const LAVA_LAKE_FOOD_MIN_SEP_TILES = 1.35;
/** Water-drop feeding: mushrooms / watermelons grow and burst into berries or slices. */
const FOOD_WATER_DROP_GROWTH_FRAC = 0.14;
const FOOD_WATER_GROW_ANIM_MS = 420;
const FOOD_WATER_BURST_GROWTHS = 3;
const MUSHROOM_WATER_DROP_MAX = 5;
const WATERMELON_WATER_DROP_MAX = 6;
const MUSHROOM_WATER_DROP_GROWTH_CHANCE = FOOD_WATER_BURST_GROWTHS / MUSHROOM_WATER_DROP_MAX;
const WATERMELON_WATER_DROP_GROWTH_CHANCE = FOOD_WATER_BURST_GROWTHS / WATERMELON_WATER_DROP_MAX;
const BROWN_MUSHROOM_BURST_BERRY_MIN = 5;
const BROWN_MUSHROOM_BURST_BERRY_MAX = 10;
const RED_MUSHROOM_BURST_BERRY_MIN = 4;
const RED_MUSHROOM_BURST_BERRY_MAX = 6;
const WATERMELON_BURST_SLICE_MIN = 3;
const WATERMELON_BURST_SLICE_MAX = 6;
const RED_MUSHROOM_BURST_BROWN_MIN = 5;
const RED_MUSHROOM_BURST_BROWN_MAX = 6;
const FOOD_WATER_FEED_KINDS = new Set(['mushroom_brown', 'mushroom_red', 'watermelon']);
/** Landed map scatter water drops feeding mushrooms — POV grid query, not every frame. */
const FOOD_NATURAL_WATER_FEED_POLL_MS = 140;
/** Spawn ring radius = water spot radius + this offset (world px). */
const FOOD_WATER_RING_OUTSET_PX = 30;
const FOOD_WATER_RADIAL_JITTER_PX = 6;
/** Berry/plankton ring: closer to spawner contour, fewer pellets than legacy water-spot caps. */
const FOOD_SPAWNER_RING_INSET_PX = 20;
const FOOD_SPAWNER_RADIAL_JITTER_MAX_PX = 3;
const FOOD_SPAWNER_MAX_MIN = 7;
const FOOD_SPAWNER_MAX_MAX = 10;
/** Mushroom bush: four green circles + centered red mushroom PNG. */
const MUSHROOM_BUSH_FOOTPRINT_TILES = 2.55;
const MUSHROOM_BUSH_ICON_DIAM_TILES = 1.62;
/** Red mushroom width / height (height is base tile size). */
const MUSHROOM_BUSH_ICON_WIDTH_TO_HEIGHT = 0.96;
/** Collision disk around the red mushroom, slightly larger than its visual diameter. */
const MUSHROOM_BUSH_COLLISION_RADIUS_MULT = 1.1;
const MUSHROOM_BUSH_CIRCLE_RGBA = '#45cf58';
/** Non-edible (tier < 7): same radial physics as food, but slightly heavier when walking. */
const MUSHROOM_BUSH_DRAG_COUPLING = 0.38;
const MUSHROOM_BUSH_PLAYER_SLOW = 0.32;
/** Tier ≥7 walk-in: bush/conch yield more easily than sub-tier push. */
const MUSHROOM_BUSH_EDIBLE_DRAG_COUPLING = 0.48;
const MUSHROOM_BUSH_EDIBLE_PLAYER_SLOW = 0.26;
const MUSHROOM_BUSH_SLIDE_DRAG = 3.2;
const MUSHROOM_BUSH_MAX_SLIDE_SPEED = TILE_SIZE * 3.4;
/** Dash into non-edible bush: extra yield + partial separation to match food feel on large collider. */
const MUSHROOM_BUSH_DASH_COUPLING = 0.62;
const MUSHROOM_BUSH_DASH_PLAYER_SLOW = 0.24;
const MUSHROOM_BUSH_DASH_PEN_YIELD = 0.82;
/** Edible (tier ≥ 7): same player slowdown as non-edible; bush gets velocity impulse (stronger on dash). */
/** Impulse bounce — slightly softer than legacy 0.86 / 1.22. */
const MUSHROOM_BUSH_EDIBLE_BUSH_BOUNCE_RAM = 0.76;
const MUSHROOM_BUSH_EDIBLE_BUSH_BOUNCE_DASH = 0.52;
const MUSHROOM_BUSH_EDIBLE_BUSH_PEN_YIELD_RAM = 0.78;
const MUSHROOM_BUSH_EDIBLE_BUSH_PEN_YIELD_DASH = 1.05;
const MUSHROOM_BUSH_EDIBLE_BUSH_MAX_SLIDE_RAM = TILE_SIZE * 5.5;
const MUSHROOM_BUSH_EDIBLE_BUSH_MAX_SLIDE_DASH = TILE_SIZE * 4.2;
const MUSHROOM_BUSH_EDIBLE_BUSH_COAST_DRAG = 4.6;
const MUSHROOM_BUSH_EDIBLE_HEAVY_VEL_BLEND = 14;
const MUSHROOM_BUSH_MAX_HEALTH = 100;
const MUSHROOM_BUSH_HITS_TO_DESTROY = 10;
const MUSHROOM_BUSH_HEALTH_BAR_DISPLAY_SEC = 0.1;
/** After a damaging hit, no further HP loss; walk-in uses heavy drag until this elapses. */
const DESTRUCTIBLE_HIT_COOLDOWN_MS = 500;
const DESTRUCTIBLE_FOOD_KINDS = { conch: true };
/** Healing stones: rare static pickups — heavier than pellets, lighter than mushroom bushes. */
const HEALING_STONE_SIZE_TILES = 1.25;
const HEALING_STONE_VOLCANO_SIZE_TILES = 2.5;
const HEALING_STONE_COLLISION_RADIUS_MULT = 0.82;
const HEALING_STONE_REGEN_INTERVAL_MS = 36000;
const HEALING_STONE_MAX_LAND = 20;
const HEALING_STONE_MAX_ARCTIC = 7;
const HEALING_STONE_MAX_OCEAN = 15;
const HEALING_STONE_XP_INTERVAL_MS = 500;
const HEALING_STONE_VOLCANO_XP_INTERVAL_MS = 250;
/** Volcano stone: heal faster than burn (~10/9 HP/s, up to ~2.6/s during drain). Regular = half. */
const HEALING_STONE_VOLCANO_HEAL_MULT = 8;
const HEALING_STONE_HEAL_MULT = HEALING_STONE_VOLCANO_HEAL_MULT / 2;
const HEALING_STONE_VOLCANO_WEIGHT_MULT = 2;
const HEALING_STONE_CONTACT_REACH_PX = 10;
/** Non-edible food: circle collider separation + velocity coupling while in contact. */
const FOOD_SLIDE_DRAG = 9;
const FOOD_MAX_SLIDE_SPEED = TILE_SIZE * 4;
const FOOD_DRAG_COUPLING_RAM = 0.54;
const FOOD_PLAYER_SLOW_RAM = 0.24;
/** Same collision as non-edible food, but less of the player's shove transfers to the stone. */
const HEALING_STONE_MASS_MULT = 0.46;
const HEALING_STONE_DRAG_COUPLING = FOOD_DRAG_COUPLING_RAM * HEALING_STONE_MASS_MULT;
const HEALING_STONE_PLAYER_SLOW = FOOD_PLAYER_SLOW_RAM;
const HEALING_STONE_SLIDE_DRAG = FOOD_SLIDE_DRAG;
const HEALING_STONE_MAX_SLIDE_SPEED = FOOD_MAX_SLIDE_SPEED * HEALING_STONE_MASS_MULT;
const FOOD_F_MIN_DRIVE = TILE_SIZE * 0.45;
const FOOD_GRAZE_CONTACT_MIN = 0.12;
const FOOD_IMPACT_DIRECTNESS_POWER = 1.35;
const FOOD_PLAYER_COLLISION_EPS = 0.2;
const FOOD_PLAYER_COLLISION_SMOOTH = 0.38;
const FOOD_PLAYER_COLLISION_DRAG_SMOOTH = 0.42;
const FOOD_PLAYER_COLLISION_MAX_PASSES = 12;
/** Stop separation early when remaining push is below this (world px). */
const FOOD_PLAYER_COLLISION_MIN_PASS_PUSH = 0.04;
/** Cap how far non-edible food may shove the player in one frame (prevents teleport on spawn/upgrade). */
const FOOD_PLAYER_MAX_SEP_PER_FRAME = TILE_SIZE * 0.18;
/** Penetration beyond this with little player motion is treated as food-spawned-on-player. */
const FOOD_STATIC_OVERLAP_PEN_PX = TILE_SIZE * 0.12;
const FOOD_NEAR_BERRY_BUSH_TILES = 2.8;
const FOOD_NEAR_FRUIT_TREE_TILES = 3.5;
const FRUIT_TREE_INNER_FILL = '#1aae31';
/** Inset from hill screen diameter for the inner fill disk (px). */
const FRUIT_TREE_INNER_DIAMETER_INSET_PX = 6;
const FRUIT_TREE_BUSH_FILL_RGBA = 'rgba(68, 206, 87, 0.62)';
/** Scale for the two largest bush circles on fruit trees (indices 2 and 3). */
const FRUIT_TREE_LARGE_CIRCLE_RADIUS_MULT = 0.88;
const FOOD_IMAGE_BASE = 'map_features/food/';
function foodEdibleImagePathForKind(basePath) {
  return basePath.replace(/\.png$/i, '_edible.png');
}
/** Minimum tier to consume each food (see animals.md). Kept in food-system so draw/load never depends on config.js load order. */
const FOOD_MIN_TIER_BY_KEY = {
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
const FOOD_KIND_CONSUMPTION_KEY = {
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
  return FOOD_KIND_CONSUMPTION_KEY[kind] || kind;
}
function foodCanConsumeByTier(kind, tier) {
  const key = foodConsumptionKeyForKind(kind);
  const minTier = FOOD_MIN_TIER_BY_KEY[key];
  if (minTier == null) return true;
  return tier >= minTier && tier <= 16;
}
/** Match player: only sprite pixels outside the mouse contour disk collide with hills. */
function foodPlayerContourFracForHills() {
  const maxDiam = getPlayerContourMaxDiameterSpritePx('mouse', MOUSE_SPRITE_REF_HEIGHT);
  return maxDiam / MOUSE_SPRITE_REF_HEIGHT;
}
const FOOD_COLLISION_ALPHA_THRESHOLD = 28;
const FOOD_COLLISION_PIXEL_STEP = 8;
const FOOD_COLLISION_SAMPLES_MAX = 320;
const FOOD_MIN_OVERLAP_FRAC =
  typeof WATER_PELLET_MIN_OVERLAP_FRAC_OF_PELLET !== 'undefined'
    ? WATER_PELLET_MIN_OVERLAP_FRAC_OF_PELLET
    : 0.25;
const FOOD_OBB_GRID_N =
  typeof WATER_PELLET_PLAYER_OBB_OVERLAP_GRID_N !== 'undefined'
    ? WATER_PELLET_PLAYER_OBB_OVERLAP_GRID_N
    : 19;

/** @typedef {'px'|'tiles'} FoodSizeUnit */

/**
 * Food kind registry. `minSize` is the minimum (resting) diameter during pulse.
 */
const FOOD_KINDS = {
  water_drop: {
    img: 'land/water_drop.png',
    xpKey: 'water_pellet',
    unit: 'tiles',
    minSize: 0.72,
    maxSize: 0.86,
    useObbPickup: true,
    dynamic: 'water_spot'
  },
  berry: {
    img: 'land/berry.png',
    xpKey: 'berry',
    unit: 'tiles',
    minSize: 0.5,
    maxSize: 0.75,
    useObbPickup: true,
    dynamic: 'berry_spawner'
  },
  plankton: {
    img: 'ocean/plankton.png',
    xpKey: 'plankton',
    unit: 'tiles',
    minSize: 0.5,
    maxSize: 0.75,
    useObbPickup: true,
    dynamic: 'plankton_spawner'
  },
  seaweed: {
    img: 'ocean/seaweed.png',
    xpKey: 'mushroom',
    unit: 'tiles',
    minSize: 1.2,
    respawnMs: 7000,
    noRotate: true
  },
  kelp: {
    img: 'ocean/kelp.png',
    xpKey: 'redmushroom',
    unit: 'tiles',
    minSize: 2.5,
    respawnMs: 9000,
    noRotate: true
  },
  starfish: {
    img: 'ocean/starfish.png',
    xpKey: 'berry',
    unit: 'tiles',
    minSize: 1.35,
    respawnMs: 8000,
    noRotate: true
  },
  clam: {
    img: 'ocean/clam.png',
    xpKey: 'berry',
    unit: 'tiles',
    minSize: 1.35,
    respawnMs: 8000,
    noRotate: true
  },
  conch: {
    img: 'ocean/conch.png',
    xpKey: 'redmushroom',
    unit: 'tiles',
    minSize: 2,
    respawnMs: 9000,
    noRotate: true
  },
  blackberry: { img: 'land/blackberry.png', xpKey: 'berry', unit: 'tiles', minSize: 1.35, respawnMs: 8000 },
  pear: { img: 'land/pear.png', xpKey: 'berry', unit: 'tiles', minSize: 1.25, respawnMs: 10000 },
  lilypad: { img: 'land/lilypad.png', xpKey: 'lilypad', unit: 'tiles', minSize: 1.75, maxSize: 1.9 },
  island_blackberry: { img: 'land/blackberry.png', xpKey: 'berry', unit: 'tiles', minSize: 1.35, respawnMs: 8000 },
  island_pear: { img: 'land/pear.png', xpKey: 'berry', unit: 'tiles', minSize: 1.35, respawnMs: 10000 },
  carrot: { img: 'land/carrot.png', xpKey: 'carrot', unit: 'px', minSize: 100, respawnMs: 14000 },
  mushroom_brown: {
    img: 'land/mushroom_brown.png',
    xpKey: 'mushroom',
    unit: 'px',
    minSize: 90,
    respawnMs: 7000,
    noRotate: true
  },
  mushroom_red: {
    img: 'land/mushroom_red.png',
    xpKey: 'redmushroom',
    unit: 'px',
    minSize: 110,
    respawnMs: 9000,
    noRotate: true
  },
  land_berry: { img: 'land/berry.png', xpKey: 'berry', unit: 'tiles', minSize: 0.5, maxSize: 0.75, respawnMs: 8000 },
  banana: { img: 'land/banana.png', xpKey: 'berry', unit: 'tiles', minSize: 1.25, respawnMs: 9000 },
  coconut: { img: 'land/coconut.png', xpKey: 'berry', unit: 'tiles', minSize: 1.25, respawnMs: 9000 },
  arctic_nut: { img: 'arctic/arctic_nut.png', xpKey: 'berry', unit: 'tiles', minSize: 1.25, respawnMs: 10000 },
  arctic_cloudberry: {
    img: 'arctic/cloudberry.png',
    xpKey: 'berry',
    unit: 'tiles',
    minWidthTiles: 1,
    minHeightTiles: 0.85,
    respawnMs: 8000
  },
  arctic_blackberry: { img: 'arctic/blackberry.png', xpKey: 'berry', unit: 'tiles', minSize: 1.35, respawnMs: 8000 },
  arctic_pear: { img: 'arctic/pear.png', xpKey: 'berry', unit: 'tiles', minSize: 1.25, respawnMs: 10000 },
  arctic_mushroom_brown: {
    img: 'arctic/mushroom_brown.png',
    xpKey: 'mushroom',
    unit: 'px',
    minSize: 90,
    respawnMs: 7000,
    noRotate: true
  },
  arctic_mushroom_red: {
    img: 'arctic/mushroom_red.png',
    xpKey: 'redmushroom',
    unit: 'px',
    minSize: 110,
    respawnMs: 9000,
    noRotate: true
  },
  watermelon: {
    img: 'volcano/watermelon.png',
    xpKey: 'mushroom',
    unit: 'tiles',
    minWidthTiles: 1,
    minHeightTiles: 1,
    respawnMs: 8000,
    noRotate: true
  },
  watermelon_slice: {
    img: 'volcano/watermelon_slice.png',
    xpKey: 'berry',
    unit: 'tiles',
    minWidthTiles: 1,
    minHeightTiles: 1,
    respawnMs: 8000
  },
  healing_stone: {
    img: 'land/healing_stone.png',
    xpKey: 'berry',
    unit: 'tiles',
    minSize: HEALING_STONE_SIZE_TILES,
    noRotate: true
  },
  ocean_healing_stone: {
    img: 'ocean/healing_stone.png',
    xpKey: 'berry',
    unit: 'tiles',
    minSize: HEALING_STONE_SIZE_TILES,
    noRotate: true
  },
  arctic_healing_stone: {
    img: 'arctic/healing_stone.png',
    xpKey: 'berry',
    unit: 'tiles',
    minSize: HEALING_STONE_SIZE_TILES,
    noRotate: true
  }
};

const FoodImages = {
  _imgs: {},
  _edibleImgs: {},
  _loading: {},
  _edibleLoading: {},
  _wanted: new Set(),
  _collision: Object.create(null),
  request(kind) {
    if (!FOOD_KINDS[kind]) return;
    this._wanted.add(kind);
    if (this._imgs[kind] || this._loading[kind]) return;
    const spec = FOOD_KINDS[kind];
    const img = new Image();
    this._loading[kind] = true;
    img.onload = () => {
      this._imgs[kind] = img;
      delete this._loading[kind];
      foodBuildCollisionCacheForKind(kind, img, spec);
    };
    img.onerror = () => {
      delete this._loading[kind];
    };
    img.src = FOOD_IMAGE_BASE + spec.img;
  },
  requestEdible(kind) {
    if (!FOOD_KINDS[kind]) return;
    if (this._edibleImgs[kind] || this._edibleLoading[kind]) return;
    const spec = FOOD_KINDS[kind];
    const img = new Image();
    this._edibleLoading[kind] = true;
    img.onload = () => {
      this._edibleImgs[kind] = img;
      delete this._edibleLoading[kind];
    };
    img.onerror = () => {
      delete this._edibleLoading[kind];
    };
    img.src = FOOD_IMAGE_BASE + foodEdibleImagePathForKind(spec.img);
  },
  get(kind) {
    return this._imgs[kind] || null;
  },
  getForTier(kind, tier) {
    if (tier != null && foodCanConsumeByTier(kind, tier)) {
      this.requestEdible(kind);
      return this._edibleImgs[kind] || this._imgs[kind] || null;
    }
    return this._imgs[kind] || null;
  },
  getCollision(kind) {
    return this._collision[kind] || null;
  },
  syncLoadedKinds(activeKinds, playerTier) {
    for (const k of activeKinds) {
      this.request(k);
      if (playerTier != null && foodCanConsumeByTier(k, playerTier)) this.requestEdible(k);
    }
  },
  /** Load every food kind at init so biome changes never trigger mid-game image/collision bakes. */
  prewarmAll() {
    for (const k in FOOD_KINDS) {
      this.request(k);
      this.requestEdible(k);
    }
  }
};

function foodSpecMaxRadiusWorld(ts, spec, item) {
  const mm = foodPulseMinMaxRadiusPx(ts, spec, item || {});
  return mm.maxR;
}

function foodOuterRingFallbackSamples(refMaxR) {
  const n = 12;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    samples.push({ lx: Math.cos(a) * refMaxR, ly: Math.sin(a) * refMaxR });
  }
  return samples;
}

function foodBuildCollisionCacheForKind(kind, img, spec) {
  const ts = TILE_SIZE;
  const refMaxR = foodSpecMaxRadiusWorld(ts, spec, null);
  const contourR = refMaxR * foodPlayerContourFracForHills();
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) {
    FoodImages._collision[kind] = {
      refMaxR,
      samples: foodOuterRingFallbackSamples(refMaxR)
    };
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    FoodImages._collision[kind] = {
      refMaxR,
      samples: foodOuterRingFallbackSamples(refMaxR)
    };
    return;
  }
  ctx.drawImage(img, 0, 0);
  let id;
  try {
    id = ctx.getImageData(0, 0, w, h);
  } catch (e) {
    FoodImages._collision[kind] = {
      refMaxR,
      samples: foodOuterRingFallbackSamples(refMaxR)
    };
    return;
  }
  const pix = id.data;
  const half = Math.max(w, h) / 2;
  const scale = refMaxR / half;
  const samples = [];
  for (let v = 0; v < h; v += FOOD_COLLISION_PIXEL_STEP) {
    for (let u = 0; u < w; u += FOOD_COLLISION_PIXEL_STEP) {
      const a = pix[(v * w + u) * 4 + 3];
      if (a < FOOD_COLLISION_ALPHA_THRESHOLD) continue;
      const lx = (u + 0.5 - w / 2) * scale;
      const ly = (v + 0.5 - h / 2) * scale;
      if (Math.hypot(lx, ly) <= contourR) continue;
      samples.push({ lx, ly });
    }
  }
  let finalSamples = samples;
  if (samples.length > FOOD_COLLISION_SAMPLES_MAX) {
    const stride = Math.ceil(samples.length / FOOD_COLLISION_SAMPLES_MAX);
    finalSamples = [];
    for (let i = 0; i < samples.length; i += stride) finalSamples.push(samples[i]);
  }
  if (!finalSamples.length) finalSamples = foodOuterRingFallbackSamples(refMaxR);
  FoodImages._collision[kind] = { refMaxR, samples: finalSamples };
}

function foodHillCollisionRadiusPx(ts, timeSec, f, spec) {
  return getFoodWorldMaxRadiusPx(ts, timeSec, f, spec);
}

function foodExpandHillViewBounds(vb) {
  if (!vb) return vb;
  const m = FOOD_HILL_VIEW_MARGIN_PX;
  return {
    left: vb.left - m,
    right: vb.right + m,
    top: vb.top - m,
    bottom: vb.bottom + m
  };
}

function foodSpawnerInBounds(sp, vb) {
  if (!vb || !sp) return false;
  const r = sp.mainRadiusPx + 40;
  return (
    sp.cx + r >= vb.left &&
    sp.cx - r <= vb.right &&
    sp.cy + r >= vb.top &&
    sp.cy - r <= vb.bottom
  );
}

function foodBuildObstacleSpatialGrid(obs, mapW, mapH) {
  if (!obs || !obs.length) return null;
  const CELL = FOOD_HILL_OBSTACLE_SPATIAL_CELL_PX;
  const cols = Math.max(1, Math.ceil(mapW / CELL));
  const rows = Math.max(1, Math.ceil(mapH / CELL));
  const grid = new Array(cols * rows);
  for (let i = 0; i < grid.length; i++) grid[i] = [];
  for (let oi = 0; oi < obs.length; oi++) {
    const b = obs[oi];
    const br = b.r || 0;
    const ix0 = Math.max(0, Math.floor((b.x - br) / CELL));
    const ix1 = Math.min(cols - 1, Math.floor((b.x + br) / CELL));
    const iy0 = Math.max(0, Math.floor((b.y - br) / CELL));
    const iy1 = Math.min(rows - 1, Math.floor((b.y + br) / CELL));
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        grid[ix + iy * cols].push(oi);
      }
    }
  }
  return { CELL, cols, rows, grid };
}

function foodCollectObstaclesNear(map, obs, grid, x, y, radiusPx, out) {
  out.length = 0;
  if (!obs || !obs.length) return out;
  if (!grid) {
    for (let i = 0; i < obs.length; i++) out.push(obs[i]);
    return out;
  }
  const reach = radiusPx + 0.2;
  const q = reach + FOOD_HILL_OBSTACLE_QUERY_PAD_PX;
  const CELL = grid.CELL;
  const cols = grid.cols;
  const rows = grid.rows;
  const g = grid.grid;
  const ix0 = Math.max(0, Math.floor((x - q) / CELL));
  const ix1 = Math.min(cols - 1, Math.floor((x + q) / CELL));
  const iy0 = Math.max(0, Math.floor((y - q) / CELL));
  const iy1 = Math.min(rows - 1, Math.floor((y + q) / CELL));
  const seen = map._foodHillObstacleNearSeen || (map._foodHillObstacleNearSeen = new Set());
  seen.clear();
  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const bucket = g[ix + iy * cols];
      for (let k = 0; k < bucket.length; k++) {
        const oi = bucket[k];
        if (seen.has(oi)) continue;
        seen.add(oi);
        const b = obs[oi];
        const maxSep = b.r + reach;
        if (Math.abs(x - b.x) > maxSep || Math.abs(y - b.y) > maxSep) continue;
        out.push(b);
      }
    }
  }
  return out;
}

/** One obstacle list per view cell — reused for all food / bushes in that view. */
function mapObstacleUnderCobweb(map, ox, oy, or) {
  const list = map && map.cobwebs;
  if (!list || !list.length) return false;
  for (let i = 0; i < list.length; i++) {
    const cw = list[i];
    const cr = cw.r || 0;
    if (Math.hypot(ox - cw.x, oy - cw.y) + (or || 0) <= cr + 2) return true;
  }
  return false;
}

function foodObstaclesForHealingStoneSlide(map, obstacles) {
  if (!obstacles || !obstacles.length) return obstacles;
  const out = [];
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (o.cobweb) continue;
    if (o.spawner && mapObstacleUnderCobweb(map, o.x, o.y, o.r)) continue;
    out.push(o);
  }
  return out;
}

function foodGetHillObstaclesForView(map, vb) {
  if (!vb || typeof map._getHillsNearPoint !== 'function') return null;
  const cx = (vb.left + vb.right) * 0.5;
  const cy = (vb.top + vb.bottom) * 0.5;
  const halfW = (vb.right - vb.left) * 0.5 + FOOD_HILL_VIEW_MARGIN_PX;
  const halfH = (vb.bottom - vb.top) * 0.5 + FOOD_HILL_VIEW_MARGIN_PX;
  const nearR = Math.max(halfW, halfH) + TILE_SIZE * 2;
  const ck = FOOD_HILL_OBSTACLE_CACHE_CELL_PX;
  const key =
    Math.floor(cx / ck) +
    ',' +
    Math.floor(cy / ck) +
    ',' +
    Math.floor(nearR / ck);
  if (map._foodHillObstaclesKey === key && map._foodHillObstacles) {
    return map._foodHillObstacles;
  }
  const obs = [];
  const near = map._getHillsNearPoint(cx, cy, nearR);
  for (let hi = 0; hi < near.length; hi++) {
    const hill = near[hi];
    obs.push({ x: hill.x, y: hill.y, r: hill.radius });
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      obs.push({ x: b.x, y: b.y, r: b.radius });
    }
  }
  const spawnerCullR = (sp) => sp.mainRadiusPx + 40;
  const spawnerLists = [map.berrySpawners, map.planktonSpawners];
  for (let li = 0; li < spawnerLists.length; li++) {
    const list = spawnerLists[li];
    if (!list || !list.length) continue;
    const inView =
      typeof map._getCircleListForViewport === 'function'
        ? map._getCircleListForViewport(list, vb.left, vb.top, vb.right, vb.bottom, spawnerCullR)
        : list;
    for (let si = 0; si < inView.length; si++) {
      const sp = inView[si];
      obs.push({ x: sp.cx, y: sp.cy, r: sp.mainRadiusPx, spawner: true });
    }
  }
  const cobList = map.cobwebs;
  if (cobList && cobList.length) {
    for (let ci = 0; ci < cobList.length; ci++) {
      const cw = cobList[ci];
      const cr = cw.r || 0;
      if (cw.x + cr < vb.left || cw.x - cr > vb.right || cw.y + cr < vb.top || cw.y - cr > vb.bottom) {
        continue;
      }
      obs.push({ x: cw.x, y: cw.y, r: cr, cobweb: true });
    }
  }
  map._foodHillObstacles = obs;
  map._foodHillObstacleGrid = foodBuildObstacleSpatialGrid(obs, map.width, map.height);
  map._foodHillObstaclesKey = key;
  return obs;
}

function foodResolveCircleWithObstacles(x, y, radiusPx, obstacles) {
  if (!obstacles || !obstacles.length) return { x, y };
  if (typeof clipDisplacementAgainstBodies === 'function') {
    const clip = clipDisplacementAgainstBodies(x, y, 0, 0, radiusPx, obstacles);
    let px = x + clip.dx;
    let py = y + clip.dy;
    const reach = radiusPx + 0.2;
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      const dx = px - b.x;
      const dy = py - b.y;
      const maxSep = b.r + reach;
      if (Math.abs(dx) > maxSep || Math.abs(dy) > maxSep) continue;
      const d = Math.hypot(dx, dy);
      const minSep = maxSep;
      if (d >= minSep - 1e-8) continue;
      if (d < 1e-6) {
        px = b.x + minSep;
        py = b.y;
      } else {
        const s = minSep / d;
        px = b.x + dx * s;
        py = b.y + dy * s;
      }
    }
    return { x: px, y: py };
  }
  return { x, y };
}

function foodSlideItemOnHills(map, f, oldX, oldY, foodR) {
  if (!map || typeof clipDisplacementAgainstBodies !== 'function') return false;
  const bodies =
    typeof map.collectHillBodiesNear === 'function'
      ? map.collectHillBodiesNear(oldX, oldY, foodR + 80, null)
      : null;
  if (!bodies || !bodies.length) return false;
  const clip = clipDisplacementAgainstBodies(oldX, oldY, f.x - oldX, f.y - oldY, foodR, bodies);
  f.x = oldX + clip.dx;
  f.y = oldY + clip.dy;
  const keepCoast = !!f._mushroomBushEdibleCoast;
  if (!keepCoast) {
    f.vx = 0;
    f.vy = 0;
    if (map && f) {
      const idx = foodGridIndexOf(map, f);
      if (idx >= 0) foodUnregisterSliding(map, idx);
    }
  }
  return !!clip.pinched;
}

function foodItemAgainstHill(map, f, foodR) {
  if (!map || !f || typeof map.collectHillBodiesNear !== 'function') return false;
  const bodies = map.collectHillBodiesNear(f.x, f.y, foodR + 40, null);
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (Math.hypot(f.x - b.x, f.y - b.y) < b.r + foodR + 2.5) return true;
  }
  return false;
}

function foodPlayerSpitWaterDropStillMoving(f) {
  if (!f || !f.playerSpit || f.landed) return false;
  return !f._spitStopped;
}

function foodRemoveItemIfInsideHill(map, idx, f, ts, timeSec) {
  if (!map || !f || !f.active) return false;
  if (f.gorillaThrow && !f.landed) return false;
  if (foodPlayerSpitWaterDropStillMoving(f)) return false;
  const spec = FOOD_KINDS[f.kind];
  const foodR = spec
    ? getFoodWorldMaxRadiusPx(ts, timeSec != null ? timeSec : 0, f, spec)
    : foodKindRadiusPx(map, f.kind);
  if (!foodItemAgainstHill(map, f, foodR)) return false;
  foodDecrementDynamicGroupActive(map, map.foodItems, f);
  if (!f.landed) foodUnregisterInFlight(map, idx);
  f.active = false;
  foodGridRemoveItem(map, idx);
  return true;
}

function foodResolveHillPinnedContacts(map, px, py, prevX, prevY, contourR, eps, hits, ts) {
  const hills =
    typeof map.collectHillBodiesNear === 'function'
      ? map.collectHillBodiesNear(px, py, contourR + 140, null)
      : [];
  const clipOk = typeof clipDisplacementAgainstBodies === 'function';

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < hits.length; i++) {
      const f = hits[i].f;
      const body = foodGetCollisionCircle(map, f, ts);
      const minSep = body.r + contourR + eps;
      const dx = px - f.x;
      const dy = py - f.y;
      const d = Math.hypot(dx, dy);
      if (d >= minSep - 1e-8) continue;
      const nx = d < 1e-6 ? 1 : dx / d;
      const ny = d < 1e-6 ? 0 : dy / d;
      const pen = d < 1e-6 ? minSep : minSep - d;
      const oldX = f.x;
      const oldY = f.y;
      if (clipOk && hills.length) {
        const foodMove = clipDisplacementAgainstBodies(oldX, oldY, -nx * pen, -ny * pen, body.r, hills);
        f.x = oldX + foodMove.dx;
        f.y = oldY + foodMove.dy;
      }
      f.vx = 0;
      f.vy = 0;
      f._foodDraggedThisFrame = true;
      if (hits[i].idx != null) foodGridUpdateItemPosition(map, hits[i].idx, oldX, oldY);

      const dx2 = px - f.x;
      const dy2 = py - f.y;
      const d2 = Math.hypot(dx2, dy2);
      if (d2 >= minSep - 1e-8) continue;
      const pnx = d2 < 1e-6 ? nx : dx2 / d2;
      const pny = d2 < 1e-6 ? ny : dy2 / d2;
      const need = d2 < 1e-6 ? minSep : minSep - d2;
      if (clipOk && hills.length) {
        const pMove = clipDisplacementAgainstBodies(px, py, pnx * need, pny * need, contourR, hills);
        px += pMove.dx;
        py += pMove.dy;
      } else {
        px += pnx * need;
        py += pny * need;
      }
    }
  }

  if (prevX != null && clipOk && hills.length) {
    const followX = px - prevX;
    const followY = py - prevY;
    const followMag = Math.hypot(followX, followY);
    if (followMag > 0.05) {
      for (let i = 0; i < hits.length; i++) {
        const f = hits[i].f;
        const body = foodGetCollisionCircle(map, f, ts);
        const oldX = f.x;
        const oldY = f.y;
        const foodMove = clipDisplacementAgainstBodies(oldX, oldY, followX, followY, body.r, hills);
        f.x = oldX + foodMove.dx;
        f.y = oldY + foodMove.dy;
        f.vx = 0;
        f.vy = 0;
        f._foodDraggedThisFrame = true;
        if (hits[i].idx != null) foodGridUpdateItemPosition(map, hits[i].idx, oldX, oldY);
      }
    }
  }

  return { x: px, y: py };
}

function foodApplyHillResolveToItem(f, resolved) {
  if (resolved.x === f.x && resolved.y === f.y) return false;
  f.x = resolved.x;
  f.y = resolved.y;
  const keepTreeSlot = foodIsFruitTreeItem(f);
  if (f.homeX != null && !keepTreeSlot) {
    f.homeX = resolved.x;
    f.homeY = resolved.y;
  }
  if (f.targetX != null && f.landed && !keepTreeSlot) {
    f.targetX = resolved.x;
    f.targetY = resolved.y;
  }
  return true;
}

function foodResolveItemHillCollision(f, ts, timeSec, obstacles, map, obstacleGrid, nearScratch, spawnerOnly) {
  const spec = FOOD_KINDS[f.kind];
  if (!spec) return false;
  const r = foodHillCollisionRadiusPx(ts, timeSec, f, spec);
  if (r == null) return false;
  let local = obstacles;
  if (obstacleGrid && map && nearScratch) {
    foodCollectObstaclesNear(map, obstacles, obstacleGrid, f.x, f.y, r, nearScratch);
    if (!nearScratch.length) return false;
    local = nearScratch;
  }
  if (spawnerOnly) {
    const spawners = [];
    for (let i = 0; i < local.length; i++) {
      if (local[i].spawner) spawners.push(local[i]);
    }
    if (!spawners.length) return false;
    local = spawners;
  }
  const resolved = foodResolveCircleWithObstacles(f.x, f.y, r, local);
  return foodApplyHillResolveToItem(f, resolved);
}

function foodResolveBodyWithViewObstacles(map, x, y, radiusPx, obstacles) {
  const grid = map._foodHillObstacleGrid;
  const scratch =
    map._foodHillObstacleNearScratch || (map._foodHillObstacleNearScratch = []);
  if (grid) {
    foodCollectObstaclesNear(map, obstacles, grid, x, y, radiusPx, scratch);
    if (!scratch.length) return { x, y };
    return foodResolveCircleWithObstacles(x, y, radiusPx, scratch);
  }
  return foodResolveCircleWithObstacles(x, y, radiusPx, obstacles);
}

function foodResolveMushroomBushHillCollision(map, viewBounds, obstacles) {
  const list = map.mushroomBushes;
  if (!list || !list.length || !obstacles || !obstacles.length) return false;
  const ts = map.tileSize || TILE_SIZE;
  const hvb = foodExpandHillViewBounds(viewBounds);
  let moved = false;
  if (hvb && map._mushroomBushSpatial) {
    const nearIdx = foodQueryMushroomBushIndices(
      map,
      hvb.left,
      hvb.top,
      hvb.right,
      hvb.bottom
    );
    for (let ni = 0; ni < nearIdx.length; ni++) {
      const mb = list[nearIdx[ni]];
      const body = mushroomBushCollisionCircle(mb, ts);
      const resolved = foodResolveBodyWithViewObstacles(map, mb.x, mb.y, body.r, obstacles);
      if (resolved.x === mb.x && resolved.y === mb.y) continue;
      moveMushroomBushBy(mb, resolved.x - mb.x, resolved.y - mb.y, map);
      moved = true;
    }
    return moved;
  }
  for (let i = 0; i < list.length; i++) {
    const mb = list[i];
    const body = mushroomBushCollisionCircle(mb, ts);
    if (hvb) {
      if (
        mb.x + body.r < hvb.left ||
        mb.x - body.r > hvb.right ||
        mb.y + body.r < hvb.top ||
        mb.y - body.r > hvb.bottom
      ) {
        continue;
      }
    }
    const resolved = foodResolveBodyWithViewObstacles(map, mb.x, mb.y, body.r, obstacles);
    if (resolved.x === mb.x && resolved.y === mb.y) continue;
    moveMushroomBushBy(mb, resolved.x - mb.x, resolved.y - mb.y, map);
    moved = true;
  }
  return moved;
}

function foodHasTileAspect(spec) {
  return spec && spec.unit === 'tiles' && spec.minWidthTiles != null && spec.minHeightTiles != null;
}

function foodPulseMinMaxHalfExtentsPx(ts, spec, item) {
  if (foodHasTileAspect(spec)) {
    const minHalfW = ((item.minWidthTiles != null ? item.minWidthTiles : spec.minWidthTiles) * ts) / 2;
    const minHalfH = ((item.minHeightTiles != null ? item.minHeightTiles : spec.minHeightTiles) * ts) / 2;
    const maxHalfW =
      ((item.maxWidthTiles != null ? item.maxWidthTiles : spec.minWidthTiles * FOOD_PULSE_MAX_OVER_MIN) * ts) / 2;
    const maxHalfH =
      ((item.maxHeightTiles != null ? item.maxHeightTiles : spec.minHeightTiles * FOOD_PULSE_MAX_OVER_MIN) * ts) / 2;
    return { minHalfW, minHalfH, maxHalfW, maxHalfH };
  }
  const mm = foodPulseMinMaxRadiusPx(ts, spec, item);
  return { minHalfW: mm.minR, minHalfH: mm.minR, maxHalfW: mm.maxR, maxHalfH: mm.maxR };
}

function foodPulseMinMaxRadiusPx(ts, spec, item) {
  let minD;
  let maxD;
  if (item.pulseMinRadPx != null) {
    return { minR: item.pulseMinRadPx, maxR: item.pulseMaxRadPx };
  }
  if (foodHasTileAspect(spec)) {
    const ex = foodPulseMinMaxHalfExtentsPx(ts, spec, item);
    const minR = Math.max(ex.minHalfW, ex.minHalfH);
    const maxR = Math.max(ex.maxHalfW, ex.maxHalfH);
    return { minR, maxR };
  }
  if (spec.unit === 'px') {
    minD = spec.minSize;
    maxD = spec.maxSize != null ? spec.maxSize : spec.minSize * FOOD_PULSE_MAX_OVER_MIN;
  } else {
    minD = item.minDiamTiles != null ? item.minDiamTiles : spec.minSize;
    maxD = item.maxDiamTiles != null ? item.maxDiamTiles : spec.maxSize != null ? spec.maxSize : minD * FOOD_PULSE_MAX_OVER_MIN;
    minD *= ts;
    maxD *= ts;
  }
  return { minR: minD / 2, maxR: maxD / 2 };
}

function getFoodWorldHalfExtentsPx(ts, timeSec, item, spec) {
  const ex = foodPulseMinMaxHalfExtentsPx(ts, spec, item);
  const phase = item.pulsePhaseRad != null ? item.pulsePhaseRad : 0;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * Math.PI * 2 * FOOD_PULSE_HZ + phase - Math.PI / 2);
  return {
    halfW: ex.minHalfW + (ex.maxHalfW - ex.minHalfW) * pulse,
    halfH: ex.minHalfH + (ex.maxHalfH - ex.minHalfH) * pulse
  };
}

function getFoodWorldMaxRadiusPx(ts, timeSec, item, spec) {
  const ex = getFoodWorldHalfExtentsPx(ts, timeSec, item, spec);
  return Math.max(ex.halfW, ex.halfH);
}

function assignFoodPulseParams(item, spec, ts, rng) {
  const r = rng || Math.random;
  if (item.pulsePhaseRad == null) item.pulsePhaseRad = r() * Math.PI * 2;
  if (foodHasTileAspect(spec)) {
    item.minWidthTiles = spec.minWidthTiles;
    item.minHeightTiles = spec.minHeightTiles;
    item.maxWidthTiles = spec.minWidthTiles * FOOD_PULSE_MAX_OVER_MIN;
    item.maxHeightTiles = spec.minHeightTiles * FOOD_PULSE_MAX_OVER_MIN;
    return;
  }
  if (item.minDiamTiles != null || item.pulseMinRadPx != null || item.pulseMinDiamTiles != null) return;
  if (spec.unit === 'tiles' && spec.dynamic) {
    if (item.kind === 'berry' || item.kind === 'plankton') {
      item.minDiamTiles = 0.5 + r() * 0.25;
      item.maxDiamTiles = item.minDiamTiles * FOOD_PULSE_MAX_OVER_MIN;
    } else {
      item.pulseMinDiamTiles = 0.72 + r() * 0.06;
      item.pulseMaxDiamTiles = item.pulseMinDiamTiles * FOOD_PULSE_MAX_OVER_MIN;
    }
  } else if (spec.unit === 'tiles' && spec.maxSize != null && spec.minSize !== spec.maxSize) {
    item.minDiamTiles = spec.minSize + r() * (spec.maxSize - spec.minSize);
    item.maxDiamTiles = item.minDiamTiles * FOOD_PULSE_MAX_OVER_MIN;
  } else if (spec.unit === 'tiles') {
    item.minDiamTiles = spec.minSize;
    item.maxDiamTiles = spec.maxSize != null ? spec.maxSize : spec.minSize * FOOD_PULSE_MAX_OVER_MIN;
  } else {
    item.pulseMinRadPx = spec.minSize / 2;
    item.pulseMaxRadPx = (spec.maxSize != null ? spec.maxSize : spec.minSize * FOOD_PULSE_MAX_OVER_MIN) / 2;
  }
}

function getFoodWorldRadiusPx(ts, timeSec, item, spec) {
  const mm = foodPulseMinMaxRadiusPx(ts, spec, item);
  let minR = mm.minR;
  let maxR = mm.maxR;
  if (item.pulseMinDiamTiles != null) {
    minR = (item.pulseMinDiamTiles / 2) * ts;
    maxR = (item.pulseMaxDiamTiles / 2) * ts;
  }
  const phase = item.pulsePhaseRad != null ? item.pulsePhaseRad : 0;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * Math.PI * 2 * FOOD_PULSE_HZ + phase - Math.PI / 2);
  return minR + (maxR - minR) * pulse;
}

function foodGridKey(ix, iy) {
  return ix + ',' + iy;
}

function foodGridBucketRemove(grid, cellKey, itemIdx) {
  const bucket = grid[cellKey];
  if (!bucket) return;
  const pos = bucket.indexOf(itemIdx);
  if (pos < 0) return;
  const last = bucket.length - 1;
  if (pos !== last) bucket[pos] = bucket[last];
  bucket.pop();
  if (!bucket.length) delete grid[cellKey];
}

function foodGridEnsure(map) {
  if (!map._foodGrid) foodRebuildSpatialGrid(map);
}

function foodGridIndexOf(map, item) {
  const items = map.foodItems;
  for (let i = 0; i < items.length; i++) {
    if (items[i] === item) return i;
  }
  return -1;
}

function foodGridAddItem(map, itemIdx) {
  const items = map.foodItems;
  const f = items[itemIdx];
  if (!f || !f.active || !f.landed) return;
  foodGridEnsure(map);
  if (f._cellKey) foodGridBucketRemove(map._foodGrid, f._cellKey, itemIdx);
  const cell = map._foodGridCell;
  const cols = map._foodGridCols;
  const rows = map._foodGridRows;
  const ix = Math.min(cols - 1, Math.max(0, Math.floor(f.x / cell)));
  const iy = Math.min(rows - 1, Math.max(0, Math.floor(f.y / cell)));
  const k = foodGridKey(ix, iy);
  if (!map._foodGrid[k]) map._foodGrid[k] = [];
  map._foodGrid[k].push(itemIdx);
  f._cellKey = k;
  if (f.riverDrift && !f.riverStream) foodRegisterRiverDrift(map, itemIdx);
}

function foodGridRemoveItem(map, itemIdx) {
  const f = map.foodItems[itemIdx];
  foodUnregisterRiverDrift(map, itemIdx);
  if (!map._foodGrid || !f || !f._cellKey) return;
  foodGridBucketRemove(map._foodGrid, f._cellKey, itemIdx);
  delete f._cellKey;
}

function foodGridUpdateItemPosition(map, itemIdx, oldX, oldY) {
  const items = map.foodItems;
  const f = items[itemIdx];
  if (!f || !f.active || !f.landed || !map._foodGrid) return;
  const cell = map._foodGridCell;
  const cols = map._foodGridCols;
  const rows = map._foodGridRows;
  const oldIx = Math.min(cols - 1, Math.max(0, Math.floor(oldX / cell)));
  const oldIy = Math.min(rows - 1, Math.max(0, Math.floor(oldY / cell)));
  const newIx = Math.min(cols - 1, Math.max(0, Math.floor(f.x / cell)));
  const newIy = Math.min(rows - 1, Math.max(0, Math.floor(f.y / cell)));
  if (oldIx === newIx && oldIy === newIy) return;
  const oldKey = f._cellKey || foodGridKey(oldIx, oldIy);
  foodGridBucketRemove(map._foodGrid, oldKey, itemIdx);
  const newKey = foodGridKey(newIx, newIy);
  if (!map._foodGrid[newKey]) map._foodGrid[newKey] = [];
  map._foodGrid[newKey].push(itemIdx);
  f._cellKey = newKey;
}

function foodGridSyncItem(map, item) {
  const idx = foodGridIndexOf(map, item);
  if (idx < 0) return;
  foodGridRemoveItem(map, idx);
  if (item.active && item.landed) foodGridAddItem(map, idx);
}

function foodRebuildSpatialGrid(map) {
  const cell = FOOD_SPATIAL_CELL_PX;
  const cols = Math.max(1, Math.ceil(map.width / cell));
  const rows = Math.max(1, Math.ceil(map.height / cell));
  const grid = Object.create(null);
  const items = map.foodItems;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !f.landed) {
      delete f._cellKey;
      continue;
    }
    const ix = Math.min(cols - 1, Math.max(0, Math.floor(f.x / cell)));
    const iy = Math.min(rows - 1, Math.max(0, Math.floor(f.y / cell)));
    const k = foodGridKey(ix, iy);
    if (!grid[k]) grid[k] = [];
    grid[k].push(i);
    f._cellKey = k;
  }
  map._foodGrid = grid;
  map._foodGridCell = cell;
  map._foodGridCols = cols;
  map._foodGridRows = rows;
}

const _foodQueryOut = [];
let _foodQueryStamp = [];
let _foodQueryGen = 1;

function foodEnsureQueryStamp(map) {
  const n = map.foodItems ? map.foodItems.length : 0;
  if (_foodQueryStamp.length < n) _foodQueryStamp.length = n;
}

function foodQueryIndices(map, left, top, right, bottom) {
  foodGridEnsure(map);
  const grid = map._foodGrid;
  const cell = map._foodGridCell;
  const cols = map._foodGridCols;
  const rows = map._foodGridRows;
  if (!grid || !cell) return [];
  foodEnsureQueryStamp(map);
  const gen = ++_foodQueryGen;
  if (_foodQueryGen > 1e9) {
    _foodQueryGen = 1;
    _foodQueryStamp.fill(0);
  }
  const ix0 = Math.max(0, Math.floor(left / cell) - 1);
  const ix1 = Math.min(cols - 1, Math.floor(right / cell) + 1);
  const iy0 = Math.max(0, Math.floor(top / cell) - 1);
  const iy1 = Math.min(rows - 1, Math.floor(bottom / cell) + 1);
  let outN = 0;
  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const bucket = grid[foodGridKey(ix, iy)];
      if (!bucket) continue;
      for (let b = 0; b < bucket.length; b++) {
        const idx = bucket[b];
        if (_foodQueryStamp[idx] === gen) continue;
        _foodQueryStamp[idx] = gen;
        _foodQueryOut[outN++] = idx;
      }
    }
  }
  return outN ? _foodQueryOut.slice(0, outN) : [];
}

function foodRebuildMushroomBushGrid(map) {
  const list = map.mushroomBushes;
  if (!list || !list.length) {
    map._mushroomBushSpatial = null;
    map._mushroomBushCellKeys = null;
    return;
  }
  map._mushroomBushSpatial = MapPerf.buildPointSpatialIndex(
    list,
    MapPerf.MUSHROOM_BUSH_CELL_PX,
    (mb) => mb.x,
    (mb) => mb.y,
    map.width,
    map.height
  );
  const cell = MapPerf.MUSHROOM_BUSH_CELL_PX;
  const cols = map._mushroomBushSpatial.cols;
  const rows = map._mushroomBushSpatial.rows;
  const keys = new Array(list.length);
  for (let i = 0; i < list.length; i++) {
    const mb = list[i];
    mushroomBushEnsureHealth(mb);
    mb._spatialIdx = i;
    const ix = Math.min(cols - 1, Math.max(0, Math.floor(mb.x / cell)));
    const iy = Math.min(rows - 1, Math.max(0, Math.floor(mb.y / cell)));
    keys[i] = ix + ',' + iy;
  }
  map._mushroomBushCellKeys = keys;
}

function foodMushroomBushNoteMoved(map, idx, mb) {
  if (!map._mushroomBushSpatial || !map._mushroomBushCellKeys) return;
  MapPerf.updatePointSpatialIndex(
    map._mushroomBushSpatial,
    idx,
    mb.x,
    mb.y,
    map._mushroomBushCellKeys
  );
}

const _mushroomBushQueryOut = [];
let _mushroomBushQueryStamp = [];
let _mushroomBushQueryGen = 1;

function foodQueryMushroomBushIndices(map, left, top, right, bottom) {
  const list = map.mushroomBushes;
  const index = map._mushroomBushSpatial;
  if (!list || !list.length) return [];
  if (!index) {
    const out = new Array(list.length);
    for (let i = 0; i < list.length; i++) out[i] = i;
    return out;
  }
  if (_mushroomBushQueryStamp.length < list.length) _mushroomBushQueryStamp.length = list.length;
  const gen = ++_mushroomBushQueryGen;
  if (_mushroomBushQueryGen > 1e9) {
    _mushroomBushQueryGen = 1;
    _mushroomBushQueryStamp.fill(0);
  }
  const n = MapPerf.queryPointSpatialIndex(
    index,
    left,
    top,
    right,
    bottom,
    _mushroomBushQueryOut,
    _mushroomBushQueryStamp,
    gen
  );
  return n ? _mushroomBushQueryOut.slice(0, n) : [];
}

const FOOD_SLIDE_LIST_SPEED_EPS = 0.25;

function foodListEnsure(map, prop) {
  let list = map[prop];
  if (!list) list = map[prop] = [];
  return list;
}

function foodListAdd(map, prop, idx) {
  const list = foodListEnsure(map, prop);
  if (list.indexOf(idx) >= 0) return;
  list.push(idx);
}

function foodListRemove(map, prop, idx) {
  const list = map[prop];
  if (!list || !list.length) return;
  const at = list.indexOf(idx);
  if (at < 0) return;
  const last = list.length - 1;
  if (at !== last) list[at] = list[last];
  list.pop();
}

function foodListSwapRemoveAt(list, li) {
  const last = list.length - 1;
  if (li !== last) list[li] = list[last];
  list.pop();
}

function foodRegisterInFlight(map, idx) {
  foodListAdd(map, '_foodListInFlight', idx);
}

function foodUnregisterInFlight(map, idx) {
  foodListRemove(map, '_foodListInFlight', idx);
}

function foodRegisterSliding(map, idx) {
  foodListAdd(map, '_foodListSliding', idx);
}

function foodUnregisterSliding(map, idx) {
  foodListRemove(map, '_foodListSliding', idx);
}

function foodRegisterGrowing(map, idx) {
  foodListAdd(map, '_foodListGrowing', idx);
}

function foodUnregisterGrowing(map, idx) {
  foodListRemove(map, '_foodListGrowing', idx);
}

function foodRegisterRiverStream(map, idx) {
  foodListAdd(map, '_foodListRiverStream', idx);
  const f = map.foodItems[idx];
  if (f && f.riverDrift && f.landed) foodListAdd(map, '_foodListRiverDrift', idx);
}

function foodUnregisterRiverStream(map, idx) {
  foodListRemove(map, '_foodListRiverStream', idx);
  foodListRemove(map, '_foodListRiverDrift', idx);
}

function foodRegisterRiverDrift(map, idx) {
  foodListAdd(map, '_foodListRiverDrift', idx);
}

function foodUnregisterRiverDrift(map, idx) {
  foodListRemove(map, '_foodListRiverDrift', idx);
}

function foodRebuildActiveItemLists(map, items) {
  const inFlight = foodListEnsure(map, '_foodListInFlight');
  const sliding = foodListEnsure(map, '_foodListSliding');
  const growing = foodListEnsure(map, '_foodListGrowing');
  const riverStream = foodListEnsure(map, '_foodListRiverStream');
  const riverDrift = foodListEnsure(map, '_foodListRiverDrift');
  inFlight.length = 0;
  sliding.length = 0;
  growing.length = 0;
  riverStream.length = 0;
  riverDrift.length = 0;
  if (!items || !items.length) return;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f || !f.active) continue;
    if (!f.landed) inFlight.push(i);
    if (
      f.landed &&
      (Math.abs(f.vx || 0) >= FOOD_SLIDE_LIST_SPEED_EPS ||
        Math.abs(f.vy || 0) >= FOOD_SLIDE_LIST_SPEED_EPS)
    ) {
      sliding.push(i);
    }
    if (f._growStartMs != null) growing.push(i);
    if (f.riverStream) riverStream.push(i);
    if (f.landed && f.riverDrift) riverDrift.push(i);
  }
}

function foodPlayerInflateCollisionScale(player) {
  if (typeof getPlayerInflateScale !== 'function') return 1;
  return getPlayerInflateScale(player, performance.now());
}

function foodPlayerBodyRadiusWorld(player, ts) {
  return (
    getPlayerBodyRadiusWorld(
      player.animal,
      getPlayerVisualTileScale(player),
      getPlayerSpriteImageHeight(player.animal)
    ) * foodPlayerInflateCollisionScale(player)
  );
}

function foodPlayerContourRadiusWorld(player, ts) {
  return (
    computePlayerContourRadiusWorld(
      player.animal,
      player.xp,
      ts,
      undefined,
      getPlayerVisualTileScale(player)
    ) * foodPlayerInflateCollisionScale(player)
  );
}

function foodPelletsAdapter(items, groupType, groupIndex) {
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const p = items[i];
    if (!p.active || !p.landed) continue;
    if (p.groupType !== groupType || p.groupIndex !== groupIndex) continue;
    out.push({
      active: true,
      landed: true,
      spotIndex: groupIndex,
      spawnerIndex: groupIndex,
      targetX: p.x,
      targetY: p.y
    });
  }
  return out;
}

function foodPickWaterRingTarget(map, ws, spotIndex, items) {
  const ts = map.tileSize;
  const R = ws.radius;
  const minSepPx = WATER_PELLET_MIN_ARC_SEP_TILES * ts;
  const existing = foodPelletsAdapter(items, 'water_spot', spotIndex);
  function tooCloseCandidate(c) {
    const tx = c.targetX;
    const ty = c.targetY;
    const ang = c.angle;
    const rd = c.ringDist;
    for (let i = 0; i < existing.length; i++) {
      const p = existing[i];
      const a = Math.atan2(p.targetY - ws.y, p.targetX - ws.x);
      let d = Math.abs(ang - a);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d * rd < minSepPx) return true;
    }
    return false;
  }
  function generateOnce() {
    const angle = Math.random() * Math.PI * 2;
    const radialExtra = Math.random() * FOOD_WATER_RADIAL_JITTER_PX;
    const ringDist = R + FOOD_WATER_RING_OUTSET_PX + radialExtra;
    const targetX = ws.x + Math.cos(angle) * ringDist;
    const targetY = ws.y + Math.sin(angle) * ringDist;
    return { targetX, targetY, angle, ringDist };
  }
  let last = null;
  for (let attempt = 0; attempt < WATER_PELLET_MIN_DIST_RETRY_MAX; attempt++) {
    const c = generateOnce();
    if (!tooCloseCandidate(c)) return { targetX: c.targetX, targetY: c.targetY };
    last = c;
  }
  if (last != null) return { targetX: last.targetX, targetY: last.targetY };
  const g = generateOnce();
  return { targetX: g.targetX, targetY: g.targetY };
}

function buildStandardBushAt(cx, cy, rng) {
  const ts = TILE_SIZE;
  const d0 =
    BUSH_DIAMETER_SMALLEST_MIN_TILES +
    rng() * (BUSH_DIAMETER_SMALLEST_MAX_TILES - BUSH_DIAMETER_SMALLEST_MIN_TILES);
  const diamTiles = [0, 1, 2, 3].map((k) => d0 + k * BUSH_DIAMETER_STEP_TILES);
  const radiiPx = diamTiles.map((dt) => (dt * ts) / 2);
  const R0 = radiiPx[0];
  const R1 = radiiPx[1];
  const R2 = radiiPx[2];
  const hx = (R0 + R1) * BUSH_CLUSTER_TIGHTNESS;
  const vy = (R0 + R2) * BUSH_CLUSTER_TIGHTNESS;
  const shearFrac = BUSH_SHEAR_MIN_FRAC + rng() * (BUSH_SHEAR_MAX_FRAC - BUSH_SHEAR_MIN_FRAC);
  const shearPx = (rng() < 0.5 ? -1 : 1) * shearFrac * hx;
  return { cx, cy, hx, vy, radiiPx, shearPx, pulsePhase: rng() * Math.PI * 2 };
}

function bushLayoutExtent(bush) {
  const centers = bushCornerCentersFromCluster(bush.cx, bush.cy, bush.hx, bush.vy, bush.shearPx);
  let maxD = 0;
  for (let i = 0; i < 4; i++) {
    const c = centers[i];
    const d = Math.hypot(c.x - bush.cx, c.y - bush.cy) + bush.radiiPx[i];
    if (d > maxD) maxD = d;
  }
  return maxD;
}

function scaleBushLayout(bush, scale) {
  return {
    cx: bush.cx,
    cy: bush.cy,
    hx: bush.hx * scale,
    vy: bush.vy * scale,
    radiiPx: bush.radiiPx.map((r) => r * scale),
    shearPx: bush.shearPx * scale,
    pulsePhase: bush.pulsePhase
  };
}

function berryBushMaxExtentPx(bush) {
  const centers = bushCircleCentersDrawnWorld(bush);
  let maxD = 0;
  for (let i = 0; i < 4; i++) {
    const c = centers[i];
    const d = Math.hypot(c.x - bush.cx, c.y - bush.cy) + bush.radiiPx[i];
    if (d > maxD) maxD = d;
  }
  return maxD;
}

function mushroomBushOverlapsRegularBush(mx, my, mushroomExtentPx, berryBushes) {
  if (!berryBushes || !berryBushes.length) return false;
  for (let i = 0; i < berryBushes.length; i++) {
    const b = berryBushes[i];
    const ext = berryBushMaxExtentPx(b);
    if (Math.hypot(mx - b.cx, my - b.cy) < mushroomExtentPx + ext - TILE_SIZE * 0.15) return true;
  }
  return false;
}

function mushroomBushFootprintRadiusPx(ts) {
  return (MUSHROOM_BUSH_FOOTPRINT_TILES * ts) / 2;
}

function mushroomBushCircleScalePx(ts, template) {
  const pulseMax = 1 + BUSH_PULSE_DIAMETER_EXTRA;
  const targetExtent = mushroomBushFootprintRadiusPx(ts) / pulseMax;
  return targetExtent / bushLayoutExtent(template);
}

function mushroomBushIconWorldSizePx(ts) {
  const h = MUSHROOM_BUSH_ICON_DIAM_TILES * ts;
  const w = h * MUSHROOM_BUSH_ICON_WIDTH_TO_HEIGHT;
  return { w, h };
}

function mushroomBushEatPullVisualScale(mb, nowMs) {
  if (!mb || !mb._eatPull || mb._eatPullStartMs == null) return 1;
  const duration = Math.max(1, foodMouthPullFlightMs());
  const t = Math.min(1, (nowMs - mb._eatPullStartMs) / duration);
  const u = foodEaseOutCubic(t);
  return Math.max(0.1, 1 - u * 0.88);
}

function drawMushroomBushIcon(ctx, sx, sy, ts, camScale, img, mb, nowMs) {
  const pullScale = mb && mb._eatPull ? mushroomBushEatPullVisualScale(mb, nowMs != null ? nowMs : performance.now()) : 1;
  const world = mushroomBushIconWorldSizePx(ts);
  const w = world.w * camScale * pullScale;
  const h = world.h * camScale * pullScale;
  const halfW = w / 2;
  const halfH = h / 2;
  if (img && img.width > 0) {
    ctx.drawImage(img, sx - halfW, sy - halfH, w, h);
  } else {
    ctx.fillStyle = '#DC143C';
    ctx.beginPath();
    ctx.ellipse(sx, sy, halfW, halfH, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (mb && typeof getEntityDamageFlashAlpha === 'function' && typeof drawEntityDamageFlashRing === 'function') {
    const flash = getEntityDamageFlashAlpha(mb, performance.now());
    const collR = mushroomBushCollisionRadiusWorld(ts) * camScale;
    if (flash > 0.001) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      drawEntityDamageFlashRing(ctx, sx, sy, collR, flash);
      ctx.restore();
    }
  }
}

function mushroomBushEnsureHealth(mb) {
  if (!mb) return;
  if (mb.maxHealth == null) mb.maxHealth = MUSHROOM_BUSH_MAX_HEALTH;
  if (mb.health == null) mb.health = mb.maxHealth;
}

function attachMushroomBushMeta(mb, map) {
  const bush = mb.bush;
  const ext = bush ? bushLayoutExtent(bush) : mushroomBushFootprintRadiusPx(TILE_SIZE);
  mb.underBerryBush = mushroomBushOverlapsRegularBush(mb.x, mb.y, ext, map.berryBushes);
  mb.riverDrift = !!mb.riverDrift || (typeof map.isInRiver === 'function' && map.isInRiver(mb.x, mb.y));
  if (mb.vx == null) mb.vx = 0;
  if (mb.vy == null) mb.vy = 0;
  mushroomBushEnsureHealth(mb);
  return mb;
}

function destructibleDamageChunk(maxHealth) {
  return maxHealth / MUSHROOM_BUSH_HITS_TO_DESTROY;
}

function foodIsDestructibleFoodKind(kind) {
  return !!DESTRUCTIBLE_FOOD_KINDS[kind];
}

function foodEnsureDestructibleHealth(entity) {
  if (!entity) return entity;
  if (entity.maxHealth == null) entity.maxHealth = MUSHROOM_BUSH_MAX_HEALTH;
  if (entity.health == null) entity.health = entity.maxHealth;
  return entity;
}

function foodIsDestructibleFoodWithHealth(f) {
  return !!(f && f.active && foodIsDestructibleFoodKind(f.kind) && foodEnsureDestructibleHealth(f).health > 0);
}

function foodUpdateDestructibleHealthBarDisplay(entity, dt) {
  foodEnsureDestructibleHealth(entity);
  const target = entity.maxHealth > 0 ? entity.health / entity.maxHealth : 0;
  if (entity._healthBarDisplay == null) entity._healthBarDisplay = target;
  const drainSec =
    entity._healthBarDrainSec != null ? entity._healthBarDrainSec : MUSHROOM_BUSH_HEALTH_BAR_DISPLAY_SEC;
  const blend = Math.min(1, dt / Math.max(0.03, drainSec));
  entity._healthBarDisplay += (target - entity._healthBarDisplay) * blend;
}

function foodPlayerIsBlackDragon(player) {
  return !!(player && player.animal === 'black_dragon');
}

const BLACK_DRAGON_MUSHROOM_BUSH_DRAIN_SEC = 0.035;
const BLACK_DRAGON_MUSHROOM_EAT_PULL_MS = 90;
const BLACK_DRAGON_MUSHROOM_PLAYER_SEP_MULT = 0.08;

function blackDragonInstantDestructibleConsume(entity, player, nowMs, opts) {
  if (!entity || !player) return false;
  if (entity._eatPull || entity.mouthPull || entity._blackDragonConsumePending) return false;
  foodEnsureDestructibleHealth(entity);
  if (!(entity.health > 0)) return false;
  const t = nowMs != null ? nowMs : performance.now();
  const skipCooldown = opts && opts.skipCooldown;
  if (!skipCooldown && destructibleObstacleHitOnCooldown(entity, t)) return false;
  entity._blackDragonConsumePending = true;
  entity._healthBarShown = true;
  entity._healthBarDrainSec =
    opts && opts.drainSec != null ? opts.drainSec : 0.14;
  const ratio = entity.maxHealth > 0 ? entity.health / entity.maxHealth : 1;
  entity._healthBarDisplay =
    entity._healthBarDisplay != null ? Math.max(entity._healthBarDisplay, ratio) : ratio;
  entity.health = 0;
  entity._lastHitPlayer = player;
  if (typeof startEntityDamageFlash === 'function') startEntityDamageFlash(entity, t);
  destructibleObstacleMarkHitCooldown(entity, t);
  return true;
}

function foodFinishBlackDragonInstantConsume(entity, map, idx, dt, isMushroomBush) {
  if (!entity || !entity._blackDragonConsumePending) return false;
  if (entity._eatPull || entity.mouthPull) return false;
  foodUpdateDestructibleHealthBarDisplay(entity, dt > 0 ? dt : 1 / 60);
  const finishThresh = isMushroomBush ? 0.018 : 0.045;
  if (entity._healthBarDisplay > finishThresh) return true;
  entity._blackDragonConsumePending = false;
  const player = entity._lastHitPlayer;
  if (!player) return true;
  const nowMs = performance.now();
  if (isMushroomBush) mushroomBushBeginEatPull(map, idx, entity, player, nowMs);
  else foodBeginDestructibleEatPull(map, idx, player, nowMs);
  return true;
}

function destructibleObstacleHitOnCooldown(ob, nowMs) {
  const t = nowMs != null ? nowMs : performance.now();
  return ob._destructibleHitCooldownUntilMs != null && t < ob._destructibleHitCooldownUntilMs;
}

function destructibleObstacleMarkHitCooldown(ob, nowMs) {
  const t = nowMs != null ? nowMs : performance.now();
  ob._destructibleHitCooldownUntilMs = t + DESTRUCTIBLE_HIT_COOLDOWN_MS;
}

function mushroomBushTryHit(mb, player, nowMs, map, bushIdx) {
  if (!mb || !player || mb._eatPull) return false;
  mushroomBushEnsureHealth(mb);
  const tier = foodPlayerFeatureTier(player);
  if (tier < 7 || !foodCanConsumeByTier('mushroom_bush', tier)) return false;
  const t = nowMs != null ? nowMs : performance.now();
  if (destructibleObstacleHitOnCooldown(mb, t)) return false;
  if (!(mb.health > 0)) {
    if (!mb._eatPull && map != null && bushIdx != null) {
      mushroomBushBeginEatPull(map, bushIdx, mb, mb._lastHitPlayer || player, t);
    }
    return false;
  }
  const chunk = Math.min(mb.health, destructibleDamageChunk(mb.maxHealth));
  mb.health = Math.max(0, mb.health - chunk);
  mb._lastHitPlayer = player;
  mb._healthBarShown = true;
  if (typeof startEntityDamageFlash === 'function') startEntityDamageFlash(mb, t);
  destructibleObstacleMarkHitCooldown(mb, t);
  if (mb.health <= 0 && map != null && bushIdx != null) {
    mushroomBushBeginEatPull(map, bushIdx, mb, player, t);
  }
  return true;
}

function mushroomBushBeginEatPull(map, bushIdx, mb, player, nowMs) {
  if (!mb || mb._eatPull) return false;
  mb._eatPull = true;
  mb._eatPullStartMs = nowMs != null ? nowMs : performance.now();
  mb._eatPullFromX = mb.x;
  mb._eatPullFromY = mb.y;
  mb._eatPullPlayer = player;
  mb._eatPullBushIdx = bushIdx;
  if (foodPlayerIsBlackDragon(player)) {
    mb._eatPullDurationMs = BLACK_DRAGON_MUSHROOM_EAT_PULL_MS;
  } else {
    mb._eatPullDurationMs = null;
  }
  return true;
}

function mushroomBushUpdateEatPulls(map, nowMs) {
  const list = map.mushroomBushes;
  if (!list || !list.length) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const mb = list[i];
      if (!mb || !mb._eatPull) continue;
      const duration = Math.max(
        1,
        mb._eatPullDurationMs != null ? mb._eatPullDurationMs : foodMouthPullFlightMs()
      );
    const player = mb._eatPullPlayer;
    if (!player) continue;
    const elapsed = nowMs - (mb._eatPullStartMs || nowMs);
    const t = Math.min(1, elapsed / duration);
    const e = 1 - Math.pow(1 - t, 3);
    const target =
      typeof playerEatCenterWorldPos === 'function'
        ? playerEatCenterWorldPos(player)
        : { x: player.x, y: player.y };
    const nx = mb._eatPullFromX + (target.x - mb._eatPullFromX) * e;
    const ny = mb._eatPullFromY + (target.y - mb._eatPullFromY) * e;
    moveMushroomBushBy(mb, nx - mb.x, ny - mb.y, map);
    if (t >= 1) {
      const idx = list.indexOf(mb);
      if (idx >= 0) foodDestroyMushroomBush(map, idx, player);
    }
  }
}

function mushroomBushUpdateHealth(map, mb, idx, dt) {
  mushroomBushEnsureHealth(mb);
  const step = dt > 0 ? dt : 1 / 60;
  if (foodFinishBlackDragonInstantConsume(mb, map, idx, step, true)) return true;
  foodUpdateDestructibleHealthBarDisplay(mb, step);
  if (mb.health <= 0 && !mb._eatPull && !mb._blackDragonConsumePending) {
    mushroomBushBeginEatPull(map, idx, mb, mb._lastHitPlayer, performance.now());
    return true;
  }
  return false;
}

function foodDestroyDestructibleFood(map, idx, player, f) {
  if (!f || !f.active) return;
  if (player && typeof grantFoodXp === 'function') grantFoodXp(player, f.kind);
  foodDecrementDynamicGroupActive(map, map.foodItems, f);
  if (!f.landed) foodUnregisterInFlight(map, idx);
  f.active = false;
  foodGridRemoveItem(map, idx);
  const spec = FOOD_KINDS[f.kind];
  const nowMs = performance.now();
  if (foodIsSourceAttachedItem(f)) {
    foodScheduleSourceRegen(map, f, nowMs, spec);
  } else {
    map._foodPovPendingSlots.push(f);
    foodSchedulePovRespawnDelay(map, nowMs);
  }
}

function foodDestructibleFoodTryHit(map, idx, f, player, nowMs) {
  if (!f || !player || !foodIsDestructibleFoodKind(f.kind) || f.mouthPull) return false;
  foodEnsureDestructibleHealth(f);
  const tier = foodPlayerFeatureTier(player);
  if (tier < 11 || !foodCanConsumeByTier(f.kind, tier)) return false;
  const t = nowMs != null ? nowMs : performance.now();
  if (destructibleObstacleHitOnCooldown(f, t)) return false;
  if (!(f.health > 0)) {
    if (!f.mouthPull) foodBeginDestructibleEatPull(map, idx, player, t);
    return false;
  }
  const chunk = Math.min(f.health, destructibleDamageChunk(f.maxHealth));
  f.health = Math.max(0, f.health - chunk);
  f._lastHitPlayer = player;
  if (typeof startEntityDamageFlash === 'function') startEntityDamageFlash(f, t);
  destructibleObstacleMarkHitCooldown(f, t);
  if (f.health <= 0) foodBeginDestructibleEatPull(map, idx, player, t);
  return true;
}

function foodUpdateDestructibleFoodItems(map, dt) {
  const items = map.foodItems;
  if (!items) return;
  const step = dt > 0 ? dt : 1 / 60;
  for (let i = items.length - 1; i >= 0; i--) {
    const f = items[i];
    if (!f || !f.active || !foodIsDestructibleFoodKind(f.kind)) continue;
    foodEnsureDestructibleHealth(f);
    if (foodFinishBlackDragonInstantConsume(f, map, i, step, false)) continue;
    foodUpdateDestructibleHealthBarDisplay(f, step);
  }
}

function foodDestroyMushroomBush(map, idx, player) {
  const list = map.mushroomBushes;
  if (!list || idx < 0 || idx >= list.length) return;
  if (player && typeof grantFoodXp === 'function') grantFoodXp(player, 'mushroom_bush');
  const last = list.length - 1;
  if (idx !== last) list[idx] = list[last];
  list.pop();
  foodRebuildMushroomBushGrid(map);
}

function mushroomBushCollisionRadiusWorld(ts) {
  return mushroomBushFootprintRadiusPx(ts) * 0.92;
}

function drawMushroomBushHealthBar(ctx, sx, sy, ts, camScale, mb) {
  mushroomBushEnsureHealth(mb);
  if (mb.maxHealth <= 0 || mb.health >= mb.maxHealth - 0.02) return;
  const track =
    typeof HEALTH_BAR_TRACK_RGBA !== 'undefined' ? HEALTH_BAR_TRACK_RGBA : 'rgba(0, 0, 0, 0.38)';
  const fill =
    typeof HEALTH_BAR_FILL_RGBA !== 'undefined' ? HEALTH_BAR_FILL_RGBA : 'rgb(22, 215, 41)';
  const iconH = mushroomBushIconWorldSizePx(ts).h * camScale;
  const barW = Math.max(12, iconH * 0.52);
  const barH = Math.max(5, barW * 0.28);
  const barX = sx - barW / 2;
  const barY = sy - iconH * 0.55 - barH - 6;
  const fillRatio = Math.max(
    0,
    Math.min(1, mb._healthBarDisplay != null ? mb._healthBarDisplay : mb.health / mb.maxHealth)
  );
  ctx.save();
  ctx.fillStyle = track;
  ctx.fillRect(barX, barY, barW, barH);
  if (fillRatio > 0) {
    ctx.fillStyle = fill;
    ctx.fillRect(barX, barY, barW * fillRatio, barH);
  }
  ctx.restore();
}

function foodWaterGainForKind(kind) {
  const drop = typeof WATER_DROP_DELTA !== 'undefined' ? WATER_DROP_DELTA : 5;
  switch (kind) {
    case 'blackberry':
    case 'island_blackberry':
    case 'arctic_blackberry':
      return drop;
    case 'carrot':
      return drop + 2;
    case 'pear':
    case 'island_pear':
    case 'arctic_pear':
      return drop + 3;
    case 'watermelon_slice':
      return drop + 5;
    case 'watermelon':
      return drop + 7;
    default:
      return 0;
  }
}

function foodInFlightItemDrawn(f) {
  if (!f || !f.active || f.landed) return false;
  if (f.mouthPull || f.playerSpit || f.gorillaThrow) return true;
  return f.spawnStartMs != null;
}

function drawDestructibleFoodHealthBar(ctx, sx, sy, halfW, halfH, entity) {
  foodEnsureDestructibleHealth(entity);
  if (entity.maxHealth <= 0 || entity.health >= entity.maxHealth - 0.02) return;
  const barW = Math.max(10, halfW * 1.05);
  const barH = Math.max(4, barW * 0.28);
  const barX = sx - barW / 2;
  const barY = sy - halfH - barH - 5;
  const fillRatio = Math.max(
    0,
    Math.min(
      1,
      entity._healthBarDisplay != null ? entity._healthBarDisplay : entity.health / entity.maxHealth
    )
  );
  const track =
    typeof HEALTH_BAR_TRACK_RGBA !== 'undefined' ? HEALTH_BAR_TRACK_RGBA : 'rgba(0, 0, 0, 0.38)';
  const fill =
    typeof HEALTH_BAR_FILL_RGBA !== 'undefined' ? HEALTH_BAR_FILL_RGBA : 'rgb(22, 215, 41)';
  ctx.save();
  ctx.fillStyle = track;
  ctx.fillRect(barX, barY, barW, barH);
  if (fillRatio > 0) {
    ctx.fillStyle = fill;
    ctx.fillRect(barX, barY, barW * fillRatio, barH);
  }
  ctx.restore();
}

function mushroomBushZoneAt(map, mb) {
  if (map.getBaseBiome(mb.x, mb.y) === BIOMES.ARCTIC) return 'arctic';
  return 'land';
}

function countMushroomBushesInZone(map, zone) {
  const list = map.mushroomBushes;
  if (!list) return 0;
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    if (mushroomBushZoneAt(map, list[i]) === zone) n++;
  }
  return n;
}

function foodTryPlaceMushroomBush(map, zone) {
  const ts = map.tileSize;
  const landLeft = map.landLeft != null ? map.landLeft : MAP_CONFIG.landStart * ts;
  const landRight = map.landRight != null ? map.landRight : MAP_CONFIG.landEnd * ts;
  const rng = Math.random;
  for (let att = 0; att < 70; att++) {
    const x = landLeft + rng() * (landRight - landLeft);
    let y;
    if (zone === 'arctic') {
      y = rng() * map.arcticHeight;
      if (map.getBaseBiome(x, y) !== BIOMES.ARCTIC) continue;
    } else {
      y = map.arcticHeight + rng() * (map.height - map.arcticHeight);
      const base = map.getBaseBiome(x, y);
      const onIsland = map.isOnLakeIsland(x, y);
      const inRiver = map.isInRiver(x, y);
      if (base === BIOMES.ARCTIC) continue;
      if (base !== BIOMES.LAND && !onIsland && !inRiver) continue;
    }
    const blockOpts = map.isOnLakeIsland(x, y)
      ? { allowLakeIsland: true }
      : map.isInRiver(x, y)
        ? { allowRiver: true }
        : null;
    if (foodPointBlocked(map, x, y, ts * 1.2, blockOpts)) continue;
    const template = buildStandardBushAt(x, y, rng);
    const bushScale = mushroomBushCircleScalePx(ts, template);
    const mb = attachMushroomBushMeta(
      {
        x,
        y,
        groupId: 'dyn_mb_' + zone + '_' + Math.floor(rng() * 1e9),
        riverDrift: map.isInRiver(x, y),
        bush: scaleBushLayout(template, bushScale)
      },
      map
    );
    if (!map.mushroomBushes) map.mushroomBushes = [];
    map.mushroomBushes.push(mb);
    mb._spatialIdx = map.mushroomBushes.length - 1;
    return true;
  }
  return false;
}

function foodTopUpMushroomBushes(map) {
  let land = countMushroomBushesInZone(map, 'land');
  let arctic = countMushroomBushesInZone(map, 'arctic');
  let guard = 0;
  while (land < MUSHROOM_BUSH_MAX_LAND && guard++ < 250) {
    if (foodTryPlaceMushroomBush(map, 'land')) land++;
  }
  guard = 0;
  while (arctic < MUSHROOM_BUSH_MAX_ARCTIC && guard++ < 150) {
    if (foodTryPlaceMushroomBush(map, 'arctic')) arctic++;
  }
}

function foodInitMushroomBushes(map) {
  map.mushroomBushes = map.mushroomBushes || [];
  foodTopUpMushroomBushes(map);
  foodRebuildMushroomBushGrid(map);
  map._mushroomBushNextRegenMs = performance.now() + MUSHROOM_BUSH_REGEN_INTERVAL_MS;
}

function foodProcessMushroomBushRegen(map, nowMs) {
  if (map._mushroomBushNextRegenMs == null) {
    map._mushroomBushNextRegenMs = nowMs + MUSHROOM_BUSH_REGEN_INTERVAL_MS;
    return false;
  }
  if (nowMs < map._mushroomBushNextRegenMs) return false;
  map._mushroomBushNextRegenMs = nowMs + MUSHROOM_BUSH_REGEN_INTERVAL_MS;
  const land = countMushroomBushesInZone(map, 'land');
  const arctic = countMushroomBushesInZone(map, 'arctic');
  let placed = false;
  if (land < MUSHROOM_BUSH_MAX_LAND && foodTryPlaceMushroomBush(map, 'land')) placed = true;
  if (arctic < MUSHROOM_BUSH_MAX_ARCTIC && foodTryPlaceMushroomBush(map, 'arctic')) placed = true;
  if (placed) foodRebuildMushroomBushGrid(map);
  return placed;
}

function healingStoneSizeTiles(hs) {
  return hs && hs.isVolcano ? HEALING_STONE_VOLCANO_SIZE_TILES : HEALING_STONE_SIZE_TILES;
}

function healingStoneKindForZone(zone, isVolcano) {
  if (isVolcano) return 'healing_stone';
  if (zone === 'ocean') return 'ocean_healing_stone';
  if (zone === 'arctic') return 'arctic_healing_stone';
  return 'healing_stone';
}

function healingStoneWorldHalfSizePx(ts, hs) {
  return (healingStoneSizeTiles(hs) * ts) / 2;
}

function healingStoneCollisionCircle(hs, ts) {
  const half = healingStoneWorldHalfSizePx(ts, hs);
  const r = half * HEALING_STONE_COLLISION_RADIUS_MULT;
  return { x: hs.x, y: hs.y, r };
}

function healingStoneNearSpawner(map, x, y, r) {
  const lists = [map.berrySpawners, map.planktonSpawners];
  for (let li = 0; li < lists.length; li++) {
    const list = lists[li];
    if (!list) continue;
    for (let si = 0; si < list.length; si++) {
      const sp = list[si];
      const cov = resourceSpawnerCoverageRadiusPx(sp) + r;
      if (Math.hypot(x - sp.cx, y - sp.cy) < cov) return true;
    }
  }
  return false;
}

function foodPointInHealingStone(map, x, y, r) {
  const list = map.healingStones;
  if (!list || !list.length) return false;
  const ts = map.tileSize || TILE_SIZE;
  for (let i = 0; i < list.length; i++) {
    const body = healingStoneCollisionCircle(list[i], ts);
    if (Math.hypot(x - body.x, y - body.y) < body.r + r) return true;
  }
  return false;
}

function healingStonePointBlocked(map, x, y, r, zone, opts) {
  if (x - r < 0 || x + r > map.width || y - r < 0 || y + r > map.height) return true;
  if (map.isInWaterSpot(x, y)) return true;
  if (healingStoneNearSpawner(map, x, y, r)) return true;
  if (foodPointInHealingStone(map, x, y, r)) return true;
  if (foodPointInMushroomBush(map, x, y, r)) return true;
  if (opts && opts.volcano) {
    if (!map.isInVolcanoTile1(x, y)) return true;
    if (map.isInVolcanoCircle(x, y)) return true;
    const lakes = map.lavaLakes || [];
    for (let li = 0; li < lakes.length; li++) {
      if (foodPointInLavaLake(lakes[li], x, y, r + map.tileSize * 0.12)) return true;
    }
    const fires = map.fires || [];
    for (let fi = 0; fi < fires.length; fi++) {
      const fire = fires[fi];
      if (Math.hypot(x - fire.x, y - fire.y) < fire.r + r + map.tileSize * 0.15) return true;
    }
    const near = map._getHillsNearPoint(x, y, r + 20);
    for (let i = 0; i < near.length; i++) {
      const hill = near[i];
      if (Math.hypot(x - hill.x, y - hill.y) < hill.radius + r) return true;
    }
    return false;
  }
  if (zone === 'ocean') return foodPointBlockedOcean(map, x, y, r);
  return foodPointBlocked(map, x, y, r, null);
}

function healingStoneZoneAt(map, hs) {
  if (hs.isVolcano) return 'volcano';
  if (map.getBaseBiome(hs.x, hs.y) === BIOMES.OCEAN) return 'ocean';
  if (map.getBaseBiome(hs.x, hs.y) === BIOMES.ARCTIC) return 'arctic';
  return 'land';
}

function countHealingStonesInZone(map, zone) {
  const list = map.healingStones;
  if (!list) return 0;
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    if (healingStoneZoneAt(map, list[i]) === zone) n++;
  }
  return n;
}

function moveHealingStoneBy(hs, dx, dy, map) {
  hs.x += dx;
  hs.y += dy;
  if (map && hs._spatialIdx != null) {
    foodHealingStoneNoteMoved(map, hs._spatialIdx, hs);
  }
}

function foodTryPlaceHealingStone(map, zone) {
  const ts = map.tileSize;
  const landLeft = map.landLeft != null ? map.landLeft : MAP_CONFIG.landStart * ts;
  const landRight = map.landRight != null ? map.landRight : MAP_CONFIG.landEnd * ts;
  const rng = Math.random;
  const r = healingStoneWorldHalfSizePx(ts, null);
  for (let att = 0; att < 80; att++) {
    let x;
    let y;
    if (zone === 'ocean') {
      const bounds = {
        left: 0,
        right: map.width,
        top: map.arcticHeight,
        bottom: map.height
      };
      const pt = foodPickOceanPointInRect(map, rng, bounds, FOOD_OCEAN_SCATTER_MIN_DEPTH, FOOD_OCEAN_PLACEMENT_DEPTH_BIAS);
      if (!pt) continue;
      x = pt.x;
      y = pt.y;
    } else if (zone === 'arctic') {
      x = landLeft + rng() * (landRight - landLeft);
      y = rng() * map.arcticHeight;
      if (map.getBaseBiome(x, y) !== BIOMES.ARCTIC) continue;
    } else {
      x = landLeft + rng() * (landRight - landLeft);
      y = map.arcticHeight + rng() * (map.height - map.arcticHeight);
      const base = map.getBaseBiome(x, y);
      const onIsland = map.isOnLakeIsland(x, y);
      const inRiver = map.isInRiver(x, y);
      if (base === BIOMES.ARCTIC) continue;
      if (base !== BIOMES.LAND && !onIsland && !inRiver) continue;
    }
    if (healingStonePointBlocked(map, x, y, r, zone, null)) continue;
    const hs = {
      x,
      y,
      zone,
      vx: 0,
      vy: 0,
      groupId: 'hs_' + zone + '_' + Math.floor(rng() * 1e9)
    };
    if (!map.healingStones) map.healingStones = [];
    map.healingStones.push(hs);
    hs._spatialIdx = map.healingStones.length - 1;
    return true;
  }
  return false;
}

function foodTryPlaceVolcanoHealingStone(map) {
  if (countHealingStonesInZone(map, 'volcano') > 0) return false;
  const ts = map.tileSize;
  const rng = Math.random;
  const hsRef = { isVolcano: true };
  const r = healingStoneWorldHalfSizePx(ts, hsRef);
  const cx = map.volcanoCenterX;
  const cy = map.volcanoCenterY;
  const maxDist = map.volcanoRadiusPx * 0.72;
  for (let att = 0; att < 120; att++) {
    const ang = rng() * Math.PI * 2;
    const dist = rng() * maxDist;
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist;
    if (healingStonePointBlocked(map, x, y, r, 'volcano', { volcano: true })) continue;
    const hs = {
      x,
      y,
      zone: 'volcano',
      isVolcano: true,
      vx: 0,
      vy: 0,
      groupId: 'hs_volcano'
    };
    if (!map.healingStones) map.healingStones = [];
    map.healingStones.push(hs);
    hs._spatialIdx = map.healingStones.length - 1;
    return true;
  }
  return false;
}

function foodTopUpHealingStones(map) {
  let land = countHealingStonesInZone(map, 'land');
  let arctic = countHealingStonesInZone(map, 'arctic');
  let ocean = countHealingStonesInZone(map, 'ocean');
  let guard = 0;
  while (land < HEALING_STONE_MAX_LAND && guard++ < 300) {
    if (foodTryPlaceHealingStone(map, 'land')) land++;
  }
  guard = 0;
  while (arctic < HEALING_STONE_MAX_ARCTIC && guard++ < 200) {
    if (foodTryPlaceHealingStone(map, 'arctic')) arctic++;
  }
  guard = 0;
  while (ocean < HEALING_STONE_MAX_OCEAN && guard++ < 250) {
    if (foodTryPlaceHealingStone(map, 'ocean')) ocean++;
  }
  foodTryPlaceVolcanoHealingStone(map);
}

function foodRebuildHealingStoneGrid(map) {
  const list = map.healingStones;
  if (!list || !list.length) {
    map._healingStoneSpatial = null;
    map._healingStoneCellKeys = null;
    return;
  }
  map._healingStoneSpatial = MapPerf.buildPointSpatialIndex(
    list,
    MapPerf.MUSHROOM_BUSH_CELL_PX,
    (hs) => hs.x,
    (hs) => hs.y,
    map.width,
    map.height
  );
  const cell = MapPerf.MUSHROOM_BUSH_CELL_PX;
  const cols = map._healingStoneSpatial.cols;
  const rows = map._healingStoneSpatial.rows;
  const keys = new Array(list.length);
  for (let i = 0; i < list.length; i++) {
    const hs = list[i];
    hs._spatialIdx = i;
    const ix = Math.min(cols - 1, Math.max(0, Math.floor(hs.x / cell)));
    const iy = Math.min(rows - 1, Math.max(0, Math.floor(hs.y / cell)));
    keys[i] = ix + ',' + iy;
  }
  map._healingStoneCellKeys = keys;
}

function foodHealingStoneNoteMoved(map, idx, hs) {
  if (!map._healingStoneSpatial || !map._healingStoneCellKeys) return;
  MapPerf.updatePointSpatialIndex(
    map._healingStoneSpatial,
    idx,
    hs.x,
    hs.y,
    map._healingStoneCellKeys
  );
}

const _healingStoneQueryOut = [];
let _healingStoneQueryStamp = [];
let _healingStoneQueryGen = 1;

function foodQueryHealingStoneIndices(map, left, top, right, bottom) {
  const list = map.healingStones;
  const index = map._healingStoneSpatial;
  if (!list || !list.length) return _healingStoneQueryOut;
  if (!index) {
    _healingStoneQueryOut.length = list.length;
    for (let i = 0; i < list.length; i++) _healingStoneQueryOut[i] = i;
    return _healingStoneQueryOut;
  }
  if (_healingStoneQueryStamp.length < list.length) _healingStoneQueryStamp.length = list.length;
  const gen = ++_healingStoneQueryGen;
  if (_healingStoneQueryGen > 1e9) {
    _healingStoneQueryGen = 1;
    _healingStoneQueryStamp.fill(0);
  }
  const n = MapPerf.queryPointSpatialIndex(
    index,
    left,
    top,
    right,
    bottom,
    _healingStoneQueryOut,
    _healingStoneQueryStamp,
    gen
  );
  _healingStoneQueryOut.length = n;
  return _healingStoneQueryOut;
}

function foodInitHealingStones(map) {
  map.healingStones = map.healingStones || [];
  foodTopUpHealingStones(map);
  foodRebuildHealingStoneGrid(map);
  map._healingStoneNextRegenMs = performance.now() + HEALING_STONE_REGEN_INTERVAL_MS;
}

function foodProcessHealingStoneRegen(map, nowMs) {
  if (map._healingStoneNextRegenMs == null) {
    map._healingStoneNextRegenMs = nowMs + HEALING_STONE_REGEN_INTERVAL_MS;
    return false;
  }
  if (nowMs < map._healingStoneNextRegenMs) return false;
  map._healingStoneNextRegenMs = nowMs + HEALING_STONE_REGEN_INTERVAL_MS;
  let placed = false;
  if (countHealingStonesInZone(map, 'land') < HEALING_STONE_MAX_LAND && foodTryPlaceHealingStone(map, 'land')) {
    placed = true;
  }
  if (countHealingStonesInZone(map, 'arctic') < HEALING_STONE_MAX_ARCTIC && foodTryPlaceHealingStone(map, 'arctic')) {
    placed = true;
  }
  if (countHealingStonesInZone(map, 'ocean') < HEALING_STONE_MAX_OCEAN && foodTryPlaceHealingStone(map, 'ocean')) {
    placed = true;
  }
  if (countHealingStonesInZone(map, 'volcano') < 1 && foodTryPlaceVolcanoHealingStone(map)) {
    placed = true;
  }
  if (placed) foodRebuildHealingStoneGrid(map);
  return placed;
}

function healingStonePushFromCircle(cwx, cwy, contourRadiusWorld, eps, hs, ts, prevX, prevY) {
  const body = healingStoneCollisionCircle(hs, ts);
  const minSep = body.r + contourRadiusWorld + eps;
  const reach = minSep + 8;
  const endDist = Math.hypot(cwx - body.x, cwy - body.y);
  if (endDist > reach) {
    if (prevX == null || prevY == null) return { totalDx: 0, totalDy: 0, hit: false };
    const closest = foodSegmentPointClosest(body.x, body.y, prevX, prevY, cwx, cwy);
    const segDist = Math.hypot(closest.x - body.x, closest.y - body.y);
    if (segDist > reach) return { totalDx: 0, totalDy: 0, hit: false };
    const push = circleCircleSeparationPush(closest.x, closest.y, contourRadiusWorld, eps, body);
    if (!push) return { totalDx: 0, totalDy: 0, hit: false };
    return { totalDx: push.dx, totalDy: push.dy, hit: true };
  }
  const push = circleCircleSeparationPush(cwx, cwy, contourRadiusWorld, eps, body);
  if (!push) return { totalDx: 0, totalDy: 0, hit: false };
  return { totalDx: push.dx, totalDy: push.dy, hit: true };
}

function healingStoneFrictionParams(hs) {
  const weight = hs && hs.isVolcano ? HEALING_STONE_VOLCANO_WEIGHT_MULT : 1;
  return {
    coupling: HEALING_STONE_DRAG_COUPLING / weight,
    slow: Math.min(0.72, HEALING_STONE_PLAYER_SLOW * weight),
    maxSlide: HEALING_STONE_MAX_SLIDE_SPEED / weight
  };
}

/**
 * Yield like food (radially away from the player), but if the player has tunneled
 * past the stone center, keep shoving in the player's movement direction.
 */
function healingStoneSlideDirection(hs, px, py, push, frameDx, frameDy) {
  const radial = foodSlideDirectionFromContact(hs, px, py, push);
  const frameMag = Math.hypot(frameDx || 0, frameDy || 0);
  if (radial && frameMag > 0.5) {
    const agree = radial.nx * frameDx + radial.ny * frameDy;
    if (agree > 0) return radial;
    return { nx: frameDx / frameMag, ny: frameDy / frameMag };
  }
  if (radial) return radial;
  if (push) {
    const pm = Math.hypot(push.dx, push.dy);
    if (pm > 1e-6) return { nx: -push.dx / pm, ny: -push.dy / pm };
  }
  return null;
}

/** Same slide/yield model as foodApplyFrictionPhysics; heavier via lower coupling & max slide. */
function healingStoneApplyFrictionPhysics(hs, player, px, py, push, iceSliding, dt, frameDx, frameDy, map) {
  const step = dt > 0 ? dt : 1 / 60;
  const contact = foodContactStrength(player, iceSliding, push);
  if (contact < 1e-6) return { slowRate: 0, moved: false };

  const slideDir = healingStoneSlideDirection(hs, px, py, push, frameDx, frameDy);
  if (!slideDir) return { slowRate: 0, moved: false };

  const { speed: pspeed } = foodPlayerVelocity(player, iceSliding);
  const frameMag = Math.hypot(frameDx || 0, frameDy || 0);
  const pen = push ? Math.hypot(push.dx, push.dy) : 0;
  const staticOverlap = pen >= FOOD_STATIC_OVERLAP_PEN_PX && frameMag < 1.5 && pspeed < 12;
  if (pspeed < 1e-6 && frameMag < 0.5 && !staticOverlap) return { slowRate: 0, moved: false };

  const phys = healingStoneFrictionParams(hs);
  const coupling = phys.coupling * contact;
  let drive = pspeed * coupling * step;
  if (frameMag > 0.5) {
    const frameRadial = Math.max(0, frameDx * slideDir.nx + frameDy * slideDir.ny);
    drive = Math.max(drive, frameRadial * coupling);
  }
  if (staticOverlap) {
    drive = Math.max(drive, pen * 0.85 * HEALING_STONE_MASS_MULT);
  }
  let moveDx = slideDir.nx * drive;
  let moveDy = slideDir.ny * drive;
  let giveVx = moveDx / step;
  let giveVy = moveDy / step;
  const gmag = Math.hypot(giveVx, giveVy);
  if (gmag > phys.maxSlide) {
    const s = phys.maxSlide / gmag;
    giveVx *= s;
    giveVy *= s;
    moveDx *= s;
    moveDy *= s;
  }

  if (hs.vx == null) hs.vx = 0;
  if (hs.vy == null) hs.vy = 0;
  hs.vx = giveVx;
  hs.vy = giveVy;
  moveHealingStoneBy(hs, moveDx, moveDy, map);
  hs._healingStoneDraggedThisFrame = true;

  const slowRate = staticOverlap
    ? phys.slow * Math.min(1, contact)
    : phys.slow * contact;
  return { slowRate, moved: true };
}

/** Move a healing stone out of the player when it spawned/upgraded under them. */
function healingStoneYieldFromPlayerOverlap(map, hs, px, py, contourRadiusWorld, eps) {
  if (!hs) return false;
  const ts = map.tileSize || TILE_SIZE;
  const body = healingStoneCollisionCircle(hs, ts);
  const minSep = body.r + contourRadiusWorld + eps;
  let dx = body.x - px;
  let dy = body.y - py;
  let dist = Math.hypot(dx, dy);
  if (dist >= minSep - 1e-9) return false;
  if (dist < 1e-6) {
    const ang = Math.random() * Math.PI * 2;
    dx = Math.cos(ang);
    dy = Math.sin(ang);
    dist = 1;
  }
  const need = minSep - dist + 0.5;
  const phys = healingStoneFrictionParams(hs);
  moveHealingStoneBy(hs, (dx / dist) * need, (dy / dist) * need, map);
  const launch = Math.min(phys.maxSlide, need * 18 * HEALING_STONE_MASS_MULT);
  hs.vx = (dx / dist) * launch;
  hs.vy = (dy / dist) * launch;
  hs._healingStoneDraggedThisFrame = true;
  return true;
}

function foodUpdateHealingStoneSlide(map, dt) {
  const list = map.healingStones;
  if (!list || !list.length || dt <= 0) return false;
  const drag = Math.exp(-HEALING_STONE_SLIDE_DRAG * dt);
  let moved = false;
  for (let i = 0; i < list.length; i++) {
    const hs = list[i];
    if (hs._healingStoneDraggedThisFrame) {
      hs._healingStoneDraggedThisFrame = false;
      continue;
    }
    let vx = hs.vx || 0;
    let vy = hs.vy || 0;
    if (Math.abs(vx) < 0.25 && Math.abs(vy) < 0.25) {
      hs.vx = 0;
      hs.vy = 0;
      continue;
    }
    const smag = Math.hypot(vx, vy);
    if (smag > HEALING_STONE_MAX_SLIDE_SPEED) {
      const s = HEALING_STONE_MAX_SLIDE_SPEED / smag;
      vx *= s;
      vy *= s;
    }
    moveHealingStoneBy(hs, vx * dt, vy * dt, map);
    hs.vx = vx * drag;
    hs.vy = vy * drag;
    moved = true;
  }
  return moved;
}

function foodResolveHealingStoneHillCollision(map, viewBounds, obstacles) {
  const list = map.healingStones;
  if (!list || !list.length || !obstacles || !obstacles.length) return false;
  const stoneObstacles = foodObstaclesForHealingStoneSlide(map, obstacles);
  if (!stoneObstacles.length) return false;
  const ts = map.tileSize;
  const hvb = foodExpandHillViewBounds(viewBounds);
  let moved = false;
  if (hvb && map._healingStoneSpatial) {
    const nearIdx = foodQueryHealingStoneIndices(map, hvb.left, hvb.top, hvb.right, hvb.bottom);
    for (let ni = 0; ni < nearIdx.length; ni++) {
      const hs = list[nearIdx[ni]];
      const body = healingStoneCollisionCircle(hs, ts);
      const resolved = foodResolveBodyWithViewObstacles(map, body.x, body.y, body.r, stoneObstacles);
      if (resolved.x !== hs.x || resolved.y !== hs.y) {
        moveHealingStoneBy(hs, resolved.x - hs.x, resolved.y - hs.y, map);
        moved = true;
      }
    }
    return moved;
  }
  for (let i = 0; i < list.length; i++) {
    const hs = list[i];
    const body = healingStoneCollisionCircle(hs, ts);
    const resolved = foodResolveBodyWithViewObstacles(map, body.x, body.y, body.r, stoneObstacles);
    if (resolved.x !== hs.x || resolved.y !== hs.y) {
      moveHealingStoneBy(hs, resolved.x - hs.x, resolved.y - hs.y, map);
      moved = true;
    }
  }
  return moved;
}

function healingStoneXpBaseForTier(tier) {
  const t = Math.max(1, Math.min(16, tier));
  if (t >= 15) return 200;
  if (t <= 3) {
    const u = (t - 1) / 2;
    return 3 + u * 7;
  }
  if (t <= 6) {
    const u = (t - 4) / 2;
    return 12 + u * 13;
  }
  if (t <= 11) {
    const u = (t - 7) / 4;
    return 25 + u * 50;
  }
  const u = (t - 12) / 2;
  return 75 + u * 75;
}

function healingStoneRollIntervalXp(tier) {
  const t = Math.max(1, Math.min(16, tier));
  const base = healingStoneXpBaseForTier(t);
  const spread = t >= 15 ? 8 : Math.max(0.35, base * 0.06);
  const jitter = (Math.random() * 2 - 1) * spread;
  return Math.max(0.1, base + jitter);
}

function healingStoneResetContactProgress(player) {
  if (!player) return;
  player._healingStoneXpIntervalEndMs = null;
  player._healingStoneXpIntervalAmount = null;
  player._healingStoneXpActive = false;
  player._healingStoneWaterRefillActive = false;
}

function foodProcessHealingStoneContact(map, player, nowMs, dt) {
  if (!player || player._died) return;
  const step = dt != null && dt > 0 ? dt : 1 / 60;
  const contact = healingStonePlayerContactState(map, player);
  player._healingStoneHealMult = contact.touching ? contact.healMult : 1;
  if (typeof updateHealingStoneAuraAlpha === 'function') {
    updateHealingStoneAuraAlpha(player, contact.touching, dt);
  }
  if (!contact.touching) {
    healingStoneResetContactProgress(player);
    return;
  }

  player._healingStoneXpActive = true;

  const intervalMs = contact.isVolcano
    ? HEALING_STONE_VOLCANO_XP_INTERVAL_MS
    : HEALING_STONE_XP_INTERVAL_MS;
  const intervalSec = intervalMs / 1000;
  if (
    player._healingStoneXpIntervalEndMs == null ||
    nowMs >= player._healingStoneXpIntervalEndMs ||
    player._healingStoneXpIntervalAmount == null
  ) {
    player._healingStoneXpIntervalAmount = healingStoneRollIntervalXp(foodPlayerFeatureTier(player));
    player._healingStoneXpIntervalEndMs = nowMs + intervalMs;
  }

  const xpDelta = (player._healingStoneXpIntervalAmount / intervalSec) * step;
  if (xpDelta > 0) {
    if (typeof grantPlayerXpContinuous === 'function') {
      grantPlayerXpContinuous(player, xpDelta);
    } else {
      player.xp += xpDelta;
      if (typeof player.updateFromAnimal === 'function') player.updateFromAnimal();
    }
  }
}

function healingStonePlayerContactState(map, player) {
  const list = map.healingStones;
  if (!list || !list.length || !player) {
    return { touching: false, healMult: 1, isVolcano: false };
  }
  const ts = map.tileSize || TILE_SIZE;
  const px = player.x;
  const py = player.y;
  const contourR = foodPlayerContourRadiusWorld(player, ts);
  const reach = HEALING_STONE_CONTACT_REACH_PX;
  const margin = contourR + HEALING_STONE_VOLCANO_SIZE_TILES * ts + reach;
  const nearIdx = foodQueryHealingStoneIndices(
    map,
    px - margin,
    py - margin,
    px + margin,
    py + margin
  );
  let bestMult = 1;
  let touching = false;
  let isVolcano = false;
  for (let ni = 0; ni < nearIdx.length; ni++) {
    const hs = list[nearIdx[ni]];
    const body = healingStoneCollisionCircle(hs, ts);
    const dist = Math.hypot(px - body.x, py - body.y);
    const minSep = body.r + contourR + FOOD_PLAYER_COLLISION_EPS;
    if (dist > minSep + reach) continue;
    touching = true;
    const mult = hs.isVolcano ? HEALING_STONE_VOLCANO_HEAL_MULT : HEALING_STONE_HEAL_MULT;
    if (mult > bestMult) {
      bestMult = mult;
      isVolcano = !!hs.isVolcano;
    }
  }
  return { touching, healMult: bestMult, isVolcano };
}

function drawHealingStoneIcon(ctx, sx, sy, ts, camScale, img, hs) {
  const half = healingStoneWorldHalfSizePx(ts, hs);
  const w = half * 2 * camScale;
  const h = w;
  if (img && img.width > 0) {
    ctx.drawImage(img, sx - w / 2, sy - h / 2, w, h);
  } else {
    ctx.fillStyle = '#9a8cff';
    ctx.beginPath();
    ctx.arc(sx, sy, w / 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function mushroomBushSlideDirection(mb, px, py, push) {
  const toBx = mb.x - px;
  const toBy = mb.y - py;
  const toBmag = Math.hypot(toBx, toBy);
  if (toBmag > 1e-6) return { nx: toBx / toBmag, ny: toBy / toBmag };
  if (push) {
    const pm = Math.hypot(push.dx, push.dy);
    if (pm > 1e-6) return { nx: -push.dx / pm, ny: -push.dy / pm };
  }
  return null;
}

/** Tier ≥7 edible bushes use the same ram disk as conch destructible food. */
function mushroomBushPlayerCollisionCircle(map, mb, ts, useConchRam) {
  if (useConchRam && map) {
    return destructibleEdibleRamCollisionCircle(map, { kind: 'conch', x: mb.x, y: mb.y }, ts);
  }
  return mushroomBushCollisionCircle(mb, ts);
}

function mushroomBushPushFromCircle(cwx, cwy, contourRadiusWorld, eps, mb, ts, prevX, prevY, map, useConchRam) {
  const body = mushroomBushPlayerCollisionCircle(map, mb, ts, useConchRam);
  const minSep = body.r + contourRadiusWorld + eps;
  const reach = minSep + 8;
  const endDist = Math.hypot(cwx - body.x, cwy - body.y);
  if (endDist > reach) {
    if (prevX == null || prevY == null) return { totalDx: 0, totalDy: 0, hit: false };
    const closest = foodSegmentPointClosest(body.x, body.y, prevX, prevY, cwx, cwy);
    const segDist = Math.hypot(closest.x - body.x, closest.y - body.y);
    if (segDist > reach) return { totalDx: 0, totalDy: 0, hit: false };
    const push = circleCircleSeparationPush(closest.x, closest.y, contourRadiusWorld, eps, body);
    if (!push) return { totalDx: 0, totalDy: 0, hit: false };
    return { totalDx: push.dx, totalDy: push.dy, hit: true };
  }
  const push = circleCircleSeparationPush(cwx, cwy, contourRadiusWorld, eps, body);
  if (!push) return { totalDx: 0, totalDy: 0, hit: false };
  return { totalDx: push.dx, totalDy: push.dy, hit: true };
}

function mushroomBushHeavyPhysicsParams(player, edibleTierPush) {
  if (player && player._dashPeakSpeed > 0) {
    return {
      coupling: MUSHROOM_BUSH_DASH_COUPLING,
      slow: MUSHROOM_BUSH_DASH_PLAYER_SLOW,
      maxSlide: FOOD_MAX_SLIDE_SPEED,
      penYield: MUSHROOM_BUSH_DASH_PEN_YIELD
    };
  }
  if (edibleTierPush) {
    return {
      coupling: MUSHROOM_BUSH_EDIBLE_DRAG_COUPLING,
      slow: MUSHROOM_BUSH_EDIBLE_PLAYER_SLOW,
      maxSlide: MUSHROOM_BUSH_MAX_SLIDE_SPEED,
      penYield: 0.72
    };
  }
  return {
    coupling: MUSHROOM_BUSH_DRAG_COUPLING,
    slow: MUSHROOM_BUSH_PLAYER_SLOW,
    maxSlide: MUSHROOM_BUSH_MAX_SLIDE_SPEED,
    penYield: 0.65
  };
}

function mushroomBushApplyHeavyPhysics(mb, player, px, py, push, iceSliding, dt, frameDx, frameDy, map, edibleTierPush) {
  return destructibleFoodApplyHeavyPhysics(
    mb,
    map,
    null,
    player,
    px,
    py,
    push,
    iceSliding,
    dt,
    frameDx,
    frameDy,
    edibleTierPush,
    function (ob, dx, dy) {
      moveMushroomBushBy(ob, dx, dy, map);
    }
  );
}

function destructibleEdibleClearDashBounceSnap(player) {
  if (player) player._destructibleEdibleDashSnapApproach = null;
}

function destructibleEdibleDashSnapApproach(player, approach) {
  if (!player || approach <= 0) return approach;
  if (player._destructibleEdibleDashSnapApproach == null) {
    player._destructibleEdibleDashSnapApproach = approach;
  }
  return Math.max(approach, player._destructibleEdibleDashSnapApproach);
}

function edibleDestructibleObstacleApplyBounce(ob, player, px, py, push, iceSliding, dt, frameDx, frameDy, isDashing, applyMove) {
  const step = dt > 0 ? dt : 1 / 60;
  const contact = foodContactStrength(player, iceSliding, push);
  if (contact < 1e-6) return { moved: false };

  const slideDir = mushroomBushSlideDirection(ob, px, py, push);
  if (!slideDir) return { moved: false };

  const { speed: pspeed } = foodPlayerVelocity(player, iceSliding);
  const frameMag = Math.hypot(frameDx || 0, frameDy || 0);
  if (pspeed < 1e-6 && frameMag < 0.5) return { moved: false };

  const bounceFactor = isDashing
    ? MUSHROOM_BUSH_EDIBLE_BUSH_BOUNCE_DASH
    : MUSHROOM_BUSH_EDIBLE_BUSH_BOUNCE_RAM;
  const bushPenYield = isDashing
    ? MUSHROOM_BUSH_EDIBLE_BUSH_PEN_YIELD_DASH
    : MUSHROOM_BUSH_EDIBLE_BUSH_PEN_YIELD_RAM;
  const maxSlide = isDashing
    ? MUSHROOM_BUSH_EDIBLE_BUSH_MAX_SLIDE_DASH
    : MUSHROOM_BUSH_EDIBLE_BUSH_MAX_SLIDE_RAM;

  if (ob.vx == null) ob.vx = 0;
  if (ob.vy == null) ob.vy = 0;

  const nx = slideDir.nx;
  const ny = slideDir.ny;
  const bushOutward = ob.vx * nx + ob.vy * ny;
  if (bushOutward < 0) {
    ob.vx -= nx * bushOutward;
    ob.vy -= ny * bushOutward;
  }

  let approach = Math.max(0, pspeed * contact);
  if (frameMag > 0.5) {
    const frameClose = Math.max(0, frameDx * nx + frameDy * ny);
    approach = Math.max(approach, frameClose / step);
  }
  const pen = push ? Math.hypot(push.dx, push.dy) : 0;
  if (pen > 0.5) approach = Math.max(approach, (pen / step) * bushPenYield, pen * bushPenYield);

  const outwardAfter = ob.vx * nx + ob.vy * ny;
  if (!isDashing && approach <= outwardAfter * 0.72 && pen < 1.2) return { moved: false };

  if (isDashing) {
    approach = destructibleEdibleDashSnapApproach(player, approach);
  }

  const velBoost = isDashing
    ? 1 + Math.min(1.1, pspeed / Math.max(TILE_SIZE * 2.8, 1)) * 0.32
    : 1 + Math.min(2.8, pspeed / Math.max(TILE_SIZE * 2.2, 1));
  const impulse = isDashing
    ? approach * bounceFactor * velBoost
    : Math.max(0, approach - outwardAfter * 0.35) * bounceFactor * velBoost;
  if (impulse < FOOD_F_MIN_DRIVE * 0.08) return { moved: false };

  ob.vx += nx * impulse;
  ob.vy += ny * impulse;
  let smag = Math.hypot(ob.vx, ob.vy);
  if (smag > maxSlide) {
    const s = maxSlide / smag;
    ob.vx *= s;
    ob.vy *= s;
  }

  applyMove(ob, ob.vx * step, ob.vy * step);
  ob._mushroomBushBouncedThisFrame = true;
  ob._mushroomBushEdibleCoast = true;
  ob._mushroomBushEdibleCoastMax = maxSlide;

  return { moved: true };
}

function mushroomBushApplyEdibleBounce(mb, player, px, py, push, iceSliding, dt, frameDx, frameDy, isDashing, map) {
  return edibleDestructibleObstacleApplyBounce(
    mb,
    player,
    px,
    py,
    push,
    iceSliding,
    dt,
    frameDx,
    frameDy,
    isDashing,
    function (ob, dx, dy) {
      moveMushroomBushBy(ob, dx, dy, map);
    }
  );
}

function moveDestructibleEdibleFoodBy(f, dx, dy, map, idx) {
  const oldX = f.x;
  const oldY = f.y;
  f.x += dx;
  f.y += dy;
  if (map && idx != null && idx >= 0 && f.landed) foodGridUpdateItemPosition(map, idx, oldX, oldY);
}

function destructibleFoodApplyHeavyPhysics(
  f,
  map,
  idx,
  player,
  px,
  py,
  push,
  iceSliding,
  dt,
  frameDx,
  frameDy,
  edibleTierPush,
  applyMoveFn
) {
  const step = dt > 0 ? dt : 1 / 60;
  const contact = foodContactStrength(player, iceSliding, push);
  if (contact < 1e-6) return { slowRate: 0, moved: false };

  const slideDir = mushroomBushSlideDirection(f, px, py, push);
  if (!slideDir) return { slowRate: 0, moved: false };

  const { speed: pspeed } = foodPlayerVelocity(player, iceSliding);
  const frameMag = Math.hypot(frameDx || 0, frameDy || 0);
  if (pspeed < 1e-6 && frameMag < 0.5) return { slowRate: 0, moved: false };

  const phys = mushroomBushHeavyPhysicsParams(player, edibleTierPush);
  const coupling = phys.coupling * contact;
  let drive = pspeed * coupling * step;
  if (frameMag > 0.5) {
    const frameRadial = Math.max(0, frameDx * slideDir.nx + frameDy * slideDir.ny);
    drive = Math.max(drive, frameRadial * coupling);
  }
  if (push) {
    const pen = Math.hypot(push.dx, push.dy);
    if (pen > 0.5) drive = Math.max(drive, pen * coupling * phys.penYield);
  }
  let moveDx = slideDir.nx * drive;
  let moveDy = slideDir.ny * drive;
  let giveVx = moveDx / step;
  let giveVy = moveDy / step;
  const gmag = Math.hypot(giveVx, giveVy);
  if (gmag > phys.maxSlide) {
    const s = phys.maxSlide / gmag;
    giveVx *= s;
    giveVy *= s;
    moveDx *= s;
    moveDy *= s;
  }

  const nx = slideDir.nx;
  const ny = slideDir.ny;
  if (f.vx == null) f.vx = 0;
  if (f.vy == null) f.vy = 0;
  if (edibleTierPush) {
    const targetOut = giveVx * nx + giveVy * ny;
    const out = f.vx * nx + f.vy * ny;
    const blend = 1 - Math.exp(-MUSHROOM_BUSH_EDIBLE_HEAVY_VEL_BLEND * step);
    const newOut = out + (targetOut - out) * blend;
    f.vx += nx * (newOut - out);
    f.vy += ny * (newOut - out);
    moveDx = f.vx * step;
    moveDy = f.vy * step;
    const smag = Math.hypot(f.vx, f.vy);
    if (smag > 10) {
      f._mushroomBushEdibleCoast = true;
      if (!f._mushroomBushEdibleCoastMax || smag > f._mushroomBushEdibleCoastMax) {
        f._mushroomBushEdibleCoastMax = smag;
      }
    }
  } else {
    f.vx = giveVx;
    f.vy = giveVy;
    f._mushroomBushEdibleCoast = false;
    f._mushroomBushEdibleCoastMax = 0;
  }

  const oldX = f.x;
  const oldY = f.y;
  if (applyMoveFn) applyMoveFn(f, moveDx, moveDy);
  else moveDestructibleEdibleFoodBy(f, moveDx, moveDy, map, idx);
  f._foodDraggedThisFrame = true;
  if (map && idx != null && idx >= 0 && Math.hypot(f.vx, f.vy) > FOOD_SLIDE_LIST_SPEED_EPS) {
    foodRegisterSliding(map, idx);
  }

  return { slowRate: phys.slow * contact, moved: true, oldX, oldY };
}

function destructibleFoodApplyEdibleBounce(
  f,
  map,
  idx,
  player,
  px,
  py,
  push,
  iceSliding,
  dt,
  frameDx,
  frameDy,
  isDashing,
  applyMoveFn
) {
  const moveFn =
    applyMoveFn ||
    function (ob, dx, dy) {
      moveDestructibleEdibleFoodBy(ob, dx, dy, map, idx);
    };
  const bounced = edibleDestructibleObstacleApplyBounce(
    f,
    player,
    px,
    py,
    push,
    iceSliding,
    dt,
    frameDx,
    frameDy,
    isDashing,
    moveFn
  );
  if (bounced.moved && map && idx != null && idx >= 0) {
    foodRegisterSliding(map, idx);
  }
  return bounced;
}

function foodIsDestructibleEdibleForPlayer(f, playerTier) {
  return foodIsDestructibleFoodWithHealth(f) && foodCanConsumeByTier(f.kind, playerTier);
}

function foodBurstSpawnVisualScale(f, nowMs) {
  if (!f || !f.burstSpawn || f.spawnStartMs == null) return 1;
  const growMs = f._burstGrowMs != null ? f._burstGrowMs : FOOD_BURST_SPAWN_GROW_MS;
  if (nowMs < f.spawnStartMs) return 0.12;
  const t = Math.min(1, (nowMs - f.spawnStartMs) / growMs);
  const e = 1 - Math.pow(1 - t, 3);
  return 0.12 + 0.88 * e;
}

function foodSpawnFlightMs() {
  return typeof WATER_PELLET_SPAWN_FLIGHT_MS !== 'undefined' ? WATER_PELLET_SPAWN_FLIGHT_MS : 380;
}

/** Land orphaned in-flight food and re-register grid hits (fixes visible food with no collision). */
function foodRepairFlightAndGridState(map, items, nowMs) {
  if (!items || !items.length) return;
  const flight = foodSpawnFlightMs();
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f || !f.active) continue;
    if (f.mouthPull) {
      if (f.landed || foodMouthPullProgress(f, nowMs) >= 1) {
        const pullPlayer =
          typeof game !== 'undefined' && game.player && !game.player._died ? game.player : null;
        foodFinalizeMouthPull(map, f, i, pullPlayer, nowMs);
      }
      continue;
    }
    if (f.landed) {
      if (f.burstSpawn && f.spawnStartMs != null && nowMs - f.spawnStartMs >= FOOD_BURST_SPAWN_GROW_MS) {
        delete f.burstSpawn;
        f.spawnStartMs = null;
      }
      if (!f._cellKey) foodGridAddItem(map, i);
      continue;
    }
    if (f.playerSpit || f.gorillaThrow) continue;
    if (f.spawnStartMs != null) {
      const t = (nowMs - f.spawnStartMs) / flight;
      if (t >= 1) {
        if (f.targetX != null) f.x = f.targetX;
        if (f.targetY != null) f.y = f.targetY;
        f.landed = true;
        f.spawnStartMs = null;
        foodGridAddItem(map, i);
        foodUnregisterInFlight(map, i);
      }
    } else {
      if (f.targetX != null) f.x = f.targetX;
      if (f.targetY != null) f.y = f.targetY;
      f.landed = true;
      foodGridAddItem(map, i);
      foodUnregisterInFlight(map, i);
    }
  }
}

function foodPlayerFeatureTier(player) {
  if (typeof getPlayerFeatureTier === 'function') return getPlayerFeatureTier(player);
  if (player && typeof player.getTier === 'function') return player.getTier();
  if (player && player.animal && typeof getAnimalConfigTier === 'function') {
    return getAnimalConfigTier(player.animal);
  }
  return player ? getTier(player.xp || 0) : 1;
}

function foodGetCollisionCircle(map, f, ts) {
  const spec = FOOD_KINDS[f.kind];
  if (!spec) {
    const r = foodKindRadiusPx(map, f.kind);
    return { x: f.x, y: f.y, r };
  }
  const ex = foodPulseMinMaxHalfExtentsPx(ts, spec, f);
  return { x: f.x, y: f.y, r: Math.max(ex.minHalfW, ex.minHalfH) };
}

/** Ram collision disk for destructible food (conch): match mushroom-bush coupling radius. */
function destructibleEdibleRamCollisionCircle(map, f, ts) {
  const body = foodGetCollisionCircle(map, f, ts);
  const kindR = foodKindRadiusPx(map, f.kind);
  const ramR = kindR * MUSHROOM_BUSH_COLLISION_RADIUS_MULT;
  return { x: f.x, y: f.y, r: Math.max(body.r, ramR) };
}

function foodPushPlayerFromBodyCircle(cwx, cwy, contourRadiusWorld, eps, body, prevX, prevY) {
  const minSep = body.r + contourRadiusWorld + eps;
  const reach = minSep + 8;
  const endDist = Math.hypot(cwx - body.x, cwy - body.y);
  if (endDist > reach) {
    if (prevX == null || prevY == null) return { totalDx: 0, totalDy: 0, hit: false };
    const closest = foodSegmentPointClosest(body.x, body.y, prevX, prevY, cwx, cwy);
    const segDist = Math.hypot(closest.x - body.x, closest.y - body.y);
    if (segDist > reach) return { totalDx: 0, totalDy: 0, hit: false };
    const push = circleCircleSeparationPush(closest.x, closest.y, contourRadiusWorld, eps, body);
    if (!push) return { totalDx: 0, totalDy: 0, hit: false };
    return { totalDx: push.dx, totalDy: push.dy, hit: true };
  }
  const push = circleCircleSeparationPush(cwx, cwy, contourRadiusWorld, eps, body);
  if (!push) return { totalDx: 0, totalDy: 0, hit: false };
  return { totalDx: push.dx, totalDy: push.dy, hit: true };
}

function foodPushPlayerFromDestructibleRamCircle(cwx, cwy, contourRadiusWorld, eps, map, f, ts, prevX, prevY) {
  const body = destructibleEdibleRamCollisionCircle(map, f, ts);
  return foodPushPlayerFromBodyCircle(cwx, cwy, contourRadiusWorld, eps, body, prevX, prevY);
}

function foodSegmentPointClosest(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return { x: x0, y: y0 };
  let t = ((px - x0) * dx + (py - y0) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return { x: x0 + dx * t, y: y0 + dy * t };
}

function foodPushPlayerFromFoodCircle(cwx, cwy, contourRadiusWorld, eps, map, f, ts, prevX, prevY) {
  const body = foodGetCollisionCircle(map, f, ts);
  return foodPushPlayerFromBodyCircle(cwx, cwy, contourRadiusWorld, eps, body, prevX, prevY);
}

function foodPlayerVelocity(player, iceSliding) {
  const phi1 = player.angle + Math.PI / 2;
  let vx = iceSliding ? player.iceVx || 0 : player.vx || 0;
  let vy = iceSliding ? player.iceVy || 0 : player.vy || 0;
  let speed = Math.hypot(vx, vy);
  if (speed < 8 && player.currentMoveSpeed > 1) {
    vx = Math.cos(phi1) * player.currentMoveSpeed;
    vy = Math.sin(phi1) * player.currentMoveSpeed;
    speed = player.currentMoveSpeed;
  }
  return { vx, vy, speed };
}

/** 0 = grazing side hit, 1 = straight into the surface (separation normal). */
function foodHitDirectness(vx, vy, speed, push) {
  if (speed < 1e-6 || !push) return 1;
  const pm = Math.hypot(push.dx, push.dy);
  if (pm < 1e-6) return 1;
  const nx = push.dx / pm;
  const ny = push.dy / pm;
  const vnx = vx / speed;
  const vny = vy / speed;
  return Math.max(0, Math.min(1, Math.abs(vnx * nx + vny * ny)));
}

function foodContactStrength(player, iceSliding, push) {
  let { vx, vy, speed } = foodPlayerVelocity(player, iceSliding);
  if (speed < FOOD_F_MIN_DRIVE && push) {
    const pm = Math.hypot(push.dx, push.dy);
    if (pm > 1e-6) {
      speed = Math.max(player.currentMoveSpeed || 0, FOOD_F_MIN_DRIVE);
      vx = (-push.dx / pm) * speed;
      vy = (-push.dy / pm) * speed;
    }
  }
  const directness = Math.pow(foodHitDirectness(vx, vy, speed, push), FOOD_IMPACT_DIRECTNESS_POWER);
  let contact = FOOD_GRAZE_CONTACT_MIN + (1 - FOOD_GRAZE_CONTACT_MIN) * directness;
  if (push) {
    const pen = Math.hypot(push.dx, push.dy);
    if (pen > 0.5) {
      contact = Math.max(contact, Math.min(1, pen / (TILE_SIZE * 0.14)));
    }
  }
  return contact;
}

/** Direction food yields: radially away from the player (not along player velocity). */
function foodSlideDirectionFromContact(f, px, py, push) {
  const toFx = f.x - px;
  const toFy = f.y - py;
  const toFmag = Math.hypot(toFx, toFy);
  if (toFmag > 1e-6) return { nx: toFx / toFmag, ny: toFy / toFmag };
  if (push) {
    const pm = Math.hypot(push.dx, push.dy);
    if (pm > 1e-6) return { nx: -push.dx / pm, ny: -push.dy / pm };
  }
  return null;
}

function foodApplyFrictionPhysics(f, player, px, py, push, iceSliding, dt, frameDx, frameDy, map, idx) {
  const step = dt > 0 ? dt : 1 / 60;
  const contact = foodContactStrength(player, iceSliding, push);
  if (contact < 1e-6) return { slowRate: 0, moved: false };

  const slideDir = foodSlideDirectionFromContact(f, px, py, push);
  if (!slideDir) return { slowRate: 0, moved: false };

  const { vx: pvx, vy: pvy, speed: pspeed } = foodPlayerVelocity(player, iceSliding);
  const frameMag = Math.hypot(frameDx || 0, frameDy || 0);
  const pen = push ? Math.hypot(push.dx, push.dy) : 0;
  const staticOverlap = pen >= FOOD_STATIC_OVERLAP_PEN_PX && frameMag < 1.5 && pspeed < 12;
  if (pspeed < 1e-6 && frameMag < 0.5 && !staticOverlap) return { slowRate: 0, moved: false };

  const coupling = FOOD_DRAG_COUPLING_RAM * contact;
  let drive = pspeed * coupling * step;
  if (frameMag > 0.5) {
    const frameRadial = Math.max(0, frameDx * slideDir.nx + frameDy * slideDir.ny);
    drive = Math.max(drive, frameRadial * coupling);
  }
  /** Stationary / spawn overlap: shove food out as if the player walked into it. */
  if (staticOverlap) {
    drive = Math.max(drive, pen * 0.85);
  }
  let moveDx = slideDir.nx * drive;
  let moveDy = slideDir.ny * drive;
  let giveVx = moveDx / step;
  let giveVy = moveDy / step;
  const gmag = Math.hypot(giveVx, giveVy);
  if (gmag > FOOD_MAX_SLIDE_SPEED) {
    const s = FOOD_MAX_SLIDE_SPEED / gmag;
    giveVx *= s;
    giveVy *= s;
    moveDx *= s;
    moveDy *= s;
  }

  f.vx = giveVx;
  f.vy = giveVy;
  if (map && idx != null && idx >= 0 && gmag > FOOD_SLIDE_LIST_SPEED_EPS) {
    foodRegisterSliding(map, idx);
  }
  if (gmag > 0.5) f.foodVelPhiPrev = Math.atan2(giveVy, giveVx);

  const oldX = f.x;
  const oldY = f.y;
  f.x += moveDx;
  f.y += moveDy;
  f._foodDraggedThisFrame = true;
  if (map) foodDetachFruitFromTree(map, f);

  const slowRate = staticOverlap ? FOOD_PLAYER_SLOW_RAM * Math.min(1, contact) : FOOD_PLAYER_SLOW_RAM * contact;

  return { slowRate, moved: true, oldX, oldY, staticOverlap };
}

/** Move non-edible food out of the player when it spawned/upgraded under them. */
function foodYieldFromPlayerOverlap(map, f, idx, px, py, contourRadiusWorld, eps) {
  if (!f || !f.active) return false;
  const ts = map.tileSize || TILE_SIZE;
  const body = foodGetCollisionCircle(map, f, ts);
  const minSep = body.r + contourRadiusWorld + eps;
  let dx = body.x - px;
  let dy = body.y - py;
  let dist = Math.hypot(dx, dy);
  if (dist >= minSep - 1e-9) return false;
  if (dist < 1e-6) {
    const ang = Math.random() * Math.PI * 2;
    dx = Math.cos(ang);
    dy = Math.sin(ang);
    dist = 1;
  }
  const need = minSep - dist + 0.5;
  const oldX = f.x;
  const oldY = f.y;
  f.x += (dx / dist) * need;
  f.y += (dy / dist) * need;
  f.vx = (dx / dist) * Math.min(FOOD_MAX_SLIDE_SPEED, need * 18);
  f.vy = (dy / dist) * Math.min(FOOD_MAX_SLIDE_SPEED, need * 18);
  f._foodDraggedThisFrame = true;
  foodDetachFruitFromTree(map, f);
  foodRegisterSliding(map, idx);
  foodGridUpdateItemPosition(map, idx, oldX, oldY);
  return true;
}

/** After upgrade: push non-edible overlapping food / stones off the player without moving them. */
function foodResolveUpgradeNonEdibleOverlaps(map, player) {
  if (!map || !player) return;
  const ts = map.tileSize || TILE_SIZE;
  const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
  const eps = FOOD_PLAYER_COLLISION_EPS;
  const margin = contourRadiusWorld + eps + TILE_SIZE * 2.5;
  const px = player.x;
  const py = player.y;
  const items = map.foodItems;
  if (items && items.length) {
    const playerTier = foodPlayerFeatureTier(player);
    foodGridEnsure(map);
    const indices = foodQueryIndices(map, px - margin, py - margin, px + margin, py + margin);
    if (indices) {
      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i];
        const f = items[idx];
        if (!f || !f.active || !f.landed) continue;
        if (foodCanConsumeByTier(f.kind, playerTier)) continue;
        foodYieldFromPlayerOverlap(map, f, idx, px, py, contourRadiusWorld, eps);
      }
    }
  }
  const stones = map.healingStones;
  if (stones && stones.length) {
    const stoneIdx = foodQueryHealingStoneIndices(
      map,
      px - margin,
      py - margin,
      px + margin,
      py + margin
    );
    for (let i = 0; i < stoneIdx.length; i++) {
      healingStoneYieldFromPlayerOverlap(map, stones[stoneIdx[i]], px, py, contourRadiusWorld, eps);
    }
  }
  player._foodUpgradeOverlapGraceUntil = performance.now() + 450;
}

function foodApplyPlayerDragSlowdown(player, iceSliding, slowRate) {
  if (!slowRate || slowRate <= 0) return;
  const keep = 1 - slowRate;
  player.currentMoveSpeed = Math.max(0, (player.currentMoveSpeed || 0) * keep);
  if (iceSliding) {
    player.iceVx = (player.iceVx || 0) * keep;
    player.iceVy = (player.iceVy || 0) * keep;
  } else {
    player.vx = (player.vx || 0) * keep;
    player.vy = (player.vy || 0) * keep;
  }
}

function foodItemCollisionCircle(map, f, timeSec) {
  const ts = map.tileSize || TILE_SIZE;
  return { x: f.x, y: f.y, r: foodItemCollisionRadiusPx(map, f, timeSec) };
}

function foodItemCollisionRadiusPx(map, f, timeSec) {
  const spec = FOOD_KINDS[f.kind];
  if (!spec) return foodKindRadiusPx(map, f.kind);
  const ts = map.tileSize || TILE_SIZE;
  return timeSec != null ? getFoodWorldMaxRadiusPx(ts, timeSec, f, spec) : foodKindRadiusPx(map, f.kind);
}

function foodUpdateItemSlide(map, dt, timeSec) {
  const items = map.foodItems;
  const list = map._foodListSliding;
  if (!items || !items.length || dt <= 0 || !list || !list.length) return false;
  let moved = false;
  for (let li = 0; li < list.length; li++) {
    const i = list[li];
    const f = items[i];
    if (!f || !f.active || !f.landed) {
      foodListSwapRemoveAt(list, li);
      li--;
      continue;
    }
    if (f._foodDraggedThisFrame) {
      f._foodDraggedThisFrame = false;
      continue;
    }
    if (f._mushroomBushBouncedThisFrame) {
      f._mushroomBushBouncedThisFrame = false;
      continue;
    }
    let vx = f.vx || 0;
    let vy = f.vy || 0;
    if (Math.abs(vx) < FOOD_SLIDE_LIST_SPEED_EPS && Math.abs(vy) < FOOD_SLIDE_LIST_SPEED_EPS) {
      f.vx = 0;
      f.vy = 0;
      f._mushroomBushEdibleCoast = false;
      f._mushroomBushEdibleCoastMax = 0;
      foodListSwapRemoveAt(list, li);
      li--;
      continue;
    }
    const edibleCoast = !!f._mushroomBushEdibleCoast;
    const slideDrag = edibleCoast ? MUSHROOM_BUSH_EDIBLE_BUSH_COAST_DRAG : FOOD_SLIDE_DRAG;
    const drag = Math.exp(-slideDrag * dt);
    const maxSlide =
      edibleCoast && f._mushroomBushEdibleCoastMax
        ? f._mushroomBushEdibleCoastMax
        : FOOD_MAX_SLIDE_SPEED;
    const smag = Math.hypot(vx, vy);
    if (smag > maxSlide) {
      const s = maxSlide / smag;
      vx *= s;
      vy *= s;
    }
    const oldX = f.x;
    const oldY = f.y;
    f.x += vx * dt;
    f.y += vy * dt;
    const slideR = foodGetCollisionCircle(map, f, map.tileSize || TILE_SIZE).r;
    // On-tree fruit must be able to leave the hill canopy when knocked off.
    if (!foodFruitDrawsOnTreeLayer(f)) {
      foodSlideItemOnHills(map, f, oldX, oldY, slideR);
    }
    foodDetachFruitFromTree(map, f);
    foodGridUpdateItemPosition(map, i, oldX, oldY);
    if (dt > 1e-6) {
      f.vx = ((f.x - oldX) / dt) * drag;
      f.vy = ((f.y - oldY) / dt) * drag;
    } else {
      f.vx = vx * drag;
      f.vy = vy * drag;
    }
    if (edibleCoast && Math.hypot(f.vx, f.vy) < 8) {
      f._mushroomBushEdibleCoast = false;
      f._mushroomBushEdibleCoastMax = 0;
    }
    moved = true;
  }
  return moved;
}

/** Same coast slide as mushroom bushes (not gated on _foodListSliding). */
function foodUpdateDestructibleEdibleCoastSlide(map, dt) {
  const items = map.foodItems;
  if (!items || !items.length || dt <= 0) return false;
  let moved = false;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f || !f.active || !f.landed || !foodIsDestructibleFoodKind(f.kind)) continue;
    if (f._foodDraggedThisFrame) {
      f._foodDraggedThisFrame = false;
      continue;
    }
    if (f._mushroomBushBouncedThisFrame) {
      f._mushroomBushBouncedThisFrame = false;
      continue;
    }
    let vx = f.vx || 0;
    let vy = f.vy || 0;
    if (Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5) {
      f.vx = 0;
      f.vy = 0;
      f._mushroomBushEdibleCoast = false;
      f._mushroomBushEdibleCoastMax = 0;
      continue;
    }
    const edibleCoast = !!f._mushroomBushEdibleCoast;
    const slideDrag = edibleCoast ? MUSHROOM_BUSH_EDIBLE_BUSH_COAST_DRAG : MUSHROOM_BUSH_SLIDE_DRAG;
    const drag = Math.exp(-slideDrag * dt);
    const maxSlide =
      edibleCoast && f._mushroomBushEdibleCoastMax
        ? f._mushroomBushEdibleCoastMax
        : MUSHROOM_BUSH_MAX_SLIDE_SPEED;
    const smag = Math.hypot(vx, vy);
    if (smag > maxSlide) {
      const s = maxSlide / smag;
      vx *= s;
      vy *= s;
    }
    const oldX = f.x;
    const oldY = f.y;
    moveDestructibleEdibleFoodBy(f, vx * dt, vy * dt, map, i);
    const slideR = foodGetCollisionCircle(map, f, map.tileSize || TILE_SIZE).r;
    foodSlideItemOnHills(map, f, oldX, oldY, slideR);
    if (dt > 1e-6) {
      f.vx = ((f.x - oldX) / dt) * drag;
      f.vy = ((f.y - oldY) / dt) * drag;
    } else {
      f.vx = vx * drag;
      f.vy = vy * drag;
    }
    if (edibleCoast && Math.hypot(f.vx, f.vy) < 8) {
      f._mushroomBushEdibleCoast = false;
      f._mushroomBushEdibleCoastMax = 0;
    }
    moved = true;
  }
  return moved;
}

function foodUpdateMushroomBushSlide(map, dt) {
  const list = map.mushroomBushes;
  if (!list || !list.length || dt <= 0) return false;
  const ts = map.tileSize || TILE_SIZE;
  let moved = false;
  for (let i = 0; i < list.length; i++) {
    const mb = list[i];
    if (mb._foodDraggedThisFrame) {
      mb._foodDraggedThisFrame = false;
      continue;
    }
    if (mb._mushroomBushBouncedThisFrame) {
      mb._mushroomBushBouncedThisFrame = false;
      continue;
    }
    let vx = mb.vx || 0;
    let vy = mb.vy || 0;
    if (Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5) {
      mb.vx = 0;
      mb.vy = 0;
      mb._mushroomBushEdibleCoast = false;
      mb._mushroomBushEdibleCoastMax = 0;
      continue;
    }
    const edibleCoast = !!mb._mushroomBushEdibleCoast;
    const slideDrag = edibleCoast ? MUSHROOM_BUSH_EDIBLE_BUSH_COAST_DRAG : MUSHROOM_BUSH_SLIDE_DRAG;
    const drag = Math.exp(-slideDrag * dt);
    const maxSlide =
      edibleCoast && mb._mushroomBushEdibleCoastMax
        ? mb._mushroomBushEdibleCoastMax
        : MUSHROOM_BUSH_MAX_SLIDE_SPEED;
    const smag = Math.hypot(vx, vy);
    if (smag > maxSlide) {
      const s = maxSlide / smag;
      vx *= s;
      vy *= s;
    }
    const oldX = mb.x;
    const oldY = mb.y;
    mb.x += vx * dt;
    mb.y += vy * dt;
    const slideR = mushroomBushPlayerCollisionCircle(map, mb, ts, true).r;
    foodSlideItemOnHills(map, mb, oldX, oldY, slideR);
    const dx = mb.x - oldX;
    const dy = mb.y - oldY;
    if (mb.bush) {
      mb.bush.cx += dx;
      mb.bush.cy += dy;
    }
    if (map && mb._spatialIdx != null) {
      foodMushroomBushNoteMoved(map, mb._spatialIdx, mb);
    }
    if (dt > 1e-6) {
      mb.vx = ((mb.x - oldX) / dt) * drag;
      mb.vy = ((mb.y - oldY) / dt) * drag;
    } else {
      mb.vx = vx * drag;
      mb.vy = vy * drag;
    }
    if (edibleCoast && Math.hypot(mb.vx, mb.vy) < 8) {
      mb._mushroomBushEdibleCoast = false;
      mb._mushroomBushEdibleCoastMax = 0;
    }
    moved = true;
  }
  return moved;
}

function mushroomBushCollisionCircle(mb, ts) {
  const world = mushroomBushIconWorldSizePx(ts);
  const r = (Math.max(world.w, world.h) / 2) * MUSHROOM_BUSH_COLLISION_RADIUS_MULT;
  return { x: mb.x, y: mb.y, r };
}

function foodItemInViewBounds(f, radiusPx, vb) {
  if (!vb) return true;
  return (
    f.x + radiusPx >= vb.left &&
    f.x - radiusPx <= vb.right &&
    f.y + radiusPx >= vb.top &&
    f.y - radiusPx <= vb.bottom
  );
}

function foodItemNeedsHillCollisionResolve(map, idx, f) {
  if (f && f.playerSpit && f.kind === 'water_drop') return false;
  if (f._foodDraggedThisFrame) return true;
  const vx = f.vx || 0;
  const vy = f.vy || 0;
  if (Math.abs(vx) > 0.05 || Math.abs(vy) > 0.05) return true;
  const sliding = map._foodListSliding;
  if (sliding && sliding.length) {
    for (let s = 0; s < sliding.length; s++) {
      if (sliding[s] === idx) return true;
    }
    return false;
  }
  return true;
}

function foodResolveItemsHillCollision(map, items, timeSec, viewBounds, obstaclesIn) {
  const hvb = foodExpandHillViewBounds(viewBounds);
  if (!hvb) return false;
  const obstacles = obstaclesIn || foodGetHillObstaclesForView(map, hvb);
  if (!obstacles || !obstacles.length) return false;
  const obstacleGrid = map._foodHillObstacleGrid;
  const nearScratch =
    map._foodHillObstacleNearScratch || (map._foodHillObstacleNearScratch = []);
  const indices = foodQueryIndices(map, hvb.left, hvb.top, hvb.right, hvb.bottom);
  if (!indices || !indices.length) return false;
  const ts = map.tileSize;
  let moved = false;
  for (let qi = 0; qi < indices.length; qi++) {
    const idx = indices[qi];
    const f = items[idx];
    if (!f || !f.active || !f.landed) continue;
    if (
      f.playerSpit &&
      f.kind === 'water_drop' &&
      foodRemoveItemIfInsideHill(map, idx, f, ts, timeSec)
    ) {
      continue;
    }
    if (!foodItemNeedsHillCollisionResolve(map, idx, f)) continue;
    // On-tree fruit skip hills (so they can be knocked off) but still collide with spawners.
    const spawnerOnly = foodFruitDrawsOnTreeLayer(f);
    const oldX = f.x;
    const oldY = f.y;
    if (
      foodResolveItemHillCollision(
        f,
        ts,
        timeSec,
        obstacles,
        map,
        obstacleGrid,
        nearScratch,
        spawnerOnly
      )
    ) {
      foodGridUpdateItemPosition(map, idx, oldX, oldY);
      moved = true;
    }
  }
  return moved;
}

function circleCircleSeparationPush(cwx, cwy, contourR, eps, body) {
  const dx = cwx - body.x;
  const dy = cwy - body.y;
  const d = Math.hypot(dx, dy);
  const minSep = body.r + contourR + eps;
  if (d >= minSep - 1e-9) return null;
  const pen = minSep - d;
  if (d < 1e-6) return { dx: pen, dy: 0 };
  const inv = pen / d;
  return { dx: dx * inv, dy: dy * inv };
}

function foodPointInMushroomBush(map, x, y, r) {
  const list = map.mushroomBushes;
  if (!list || !list.length) return false;
  const ts = map.tileSize || TILE_SIZE;
  const maxBushR =
    (Math.max(MUSHROOM_BUSH_ICON_DIAM_TILES * ts, ts) / 2) * MUSHROOM_BUSH_COLLISION_RADIUS_MULT;
  const margin = r + maxBushR;
  const indices = foodQueryMushroomBushIndices(map, x - margin, y - margin, x + margin, y + margin);
  for (let i = 0; i < indices.length; i++) {
    const body = mushroomBushCollisionCircle(list[indices[i]], ts);
    if (Math.hypot(x - body.x, y - body.y) < body.r + r) return true;
  }
  return false;
}

function drawScaledBushLayout(ctx, bush, camera, timeSec, left, top, right, bottom, fillStyle) {
  const scale = camera.scale;
  const camX = Math.round(camera.x * 1e4) / 1e4;
  const camY = Math.round(camera.y * 1e4) / 1e4;
  const screenW = ctx.canvas.width;
  const screenH = ctx.canvas.height;
  const centers = bushCircleCentersDrawnWorld(bush);
  const pulseMax = 1 + BUSH_PULSE_DIAMETER_EXTRA;
  let maxExtent = 0;
  for (let ei = 0; ei < 4; ei++) {
    const cc = centers[ei];
    const d = Math.hypot(cc.x - bush.cx, cc.y - bush.cy) + bush.radiiPx[ei] * pulseMax;
    if (d > maxExtent) maxExtent = d;
  }
  if (
    bush.cx + maxExtent < left ||
    bush.cx - maxExtent > right ||
    bush.cy + maxExtent < top ||
    bush.cy - maxExtent > bottom
  ) {
    return;
  }
  const tSpots = timeSec * BUSH_PULSE_TSPOTS;
  ctx.save();
  ctx.fillStyle = fillStyle || BUSH_FILL_RGBA;
  for (let ci = 0; ci < 4; ci++) {
    const c = centers[ci];
    const ph = BUSH_PULSE_PHASE_BY_CORNER[ci];
    const pulse =
      1 +
      BUSH_PULSE_DIAMETER_EXTRA *
        (0.5 + 0.5 * Math.sin(tSpots * BUSH_PULSE_SIN_SCALE + ph + bush.pulsePhase));
    const rPx = bush.radiiPx[ci] * pulse;
    const sx = (c.x - camX) * scale + screenW / 2;
    const sy = (c.y - camY) * scale + screenH / 2;
    const sr = rPx * scale;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function foodPickSpawnerRingTarget(map, sp, spawnerIndex, groupType, items) {
  const ts = map.tileSize;
  const R = resourceSpawnerCoverageRadiusPx(sp);
  const rLayout = (PLANKTON_PELLET_LAYOUT_DIAM_TILES / 2) * ts;
  const baseRing = R + rLayout - FOOD_SPAWNER_RING_INSET_PX;
  const minSepPx = PLANKTON_PELLET_MIN_ARC_SEP_TILES * ts;
  const cx = sp.cx;
  const cy = sp.cy;
  const existing = foodPelletsAdapter(items, groupType, spawnerIndex);

  function tooCloseCandidate(c) {
    const tx = c.targetX;
    const ty = c.targetY;
    const ang = c.angle;
    const rd = c.ringDist;
    for (let i = 0; i < existing.length; i++) {
      const p = existing[i];
      const a = Math.atan2(p.targetY - cy, p.targetX - cx);
      let d = Math.abs(ang - a);
      if (d > Math.PI) d = Math.PI * 2 - d;
      if (d * rd < minSepPx) return true;
      if (Math.hypot(tx - p.targetX, ty - p.targetY) < minSepPx) return true;
    }
    return false;
  }
  function generateOnce() {
    const angle = Math.random() * Math.PI * 2;
    const radialExtra = Math.random() * FOOD_SPAWNER_RADIAL_JITTER_MAX_PX;
    const ringDist = Math.max(R * 0.92, baseRing + radialExtra);
    const targetX = cx + Math.cos(angle) * ringDist;
    const targetY = cy + Math.sin(angle) * ringDist;
    return { targetX, targetY, angle, ringDist };
  }
  let last = null;
  for (let attempt = 0; attempt < PLANKTON_PELLET_MIN_DIST_RETRY_MAX; attempt++) {
    const c = generateOnce();
    if (!tooCloseCandidate(c)) return { targetX: c.targetX, targetY: c.targetY };
    last = c;
  }
  if (last != null) return { targetX: last.targetX, targetY: last.targetY };
  const g = generateOnce();
  return { targetX: g.targetX, targetY: g.targetY };
}

/** 0 at land/ocean shore strips, 1 deep in left/right ocean columns. */
function foodOceanDepth01(map, x, y) {
  const ts = map.tileSize;
  const tx = x / ts;
  const ty = y / ts;
  if (map.getBaseBiome(x, y) !== BIOMES.OCEAN) return 0;
  let horiz = 0;
  const leftEnd = MAP_CONFIG.oceanLeftEnd;
  const rightStart = MAP_CONFIG.oceanRightStart;
  const maxTx = MAP_CONFIG.tileMax.x;
  if (tx < leftEnd) {
    horiz = tx / Math.max(1, leftEnd - 0.5);
  } else if (tx >= rightStart) {
    horiz = (maxTx - tx) / Math.max(1, maxTx - rightStart + 0.5);
  }
  const ar = MAP_CONFIG.arcticRows;
  const vertDenom = Math.max(24, MAP_CONFIG.tilesH - ar - 28);
  const vert = Math.min(1, Math.max(0, (ty - ar - 6) / vertDenom));
  return Math.min(1, horiz * 0.86 + vert * 0.14);
}

function foodPickOceanPointInChunk(map, rng, ch, minDepth, biasPower) {
  const ts = map.tileSize;
  const bp = biasPower != null ? biasPower : FOOD_OCEAN_PLACEMENT_DEPTH_BIAS;
  const md = minDepth != null ? minDepth : FOOD_OCEAN_SCATTER_MIN_DEPTH;
  const wTiles = ch.tx1 - ch.tx0 + 1;
  const hTiles = ch.ty1 - ch.ty0 + 1;
  const jitter = ts * 0.44;
  for (let att = 0; att < 72; att++) {
    const tx = ch.tx0 + Math.floor(rng() * wTiles);
    const ty = ch.ty0 + Math.floor(rng() * hTiles);
    if (map.getTileBiome(tx, ty) !== BIOMES.OCEAN) continue;
    const x = (tx + 0.5) * ts + (rng() - 0.5) * jitter;
    const y = (ty + 0.5) * ts + (rng() - 0.5) * jitter;
    const d = foodOceanDepth01(map, x, y);
    if (d < md) continue;
    if (rng() > Math.pow(d, bp)) continue;
    return { x, y };
  }
  for (let att = 0; att < 36; att++) {
    const x = ch.bounds.minX + rng() * (ch.bounds.maxX - ch.bounds.minX);
    const y = ch.bounds.minY + rng() * (ch.bounds.maxY - ch.bounds.minY);
    if (foodOceanDepth01(map, x, y) < md * 0.55) continue;
    return { x, y };
  }
  return null;
}

function foodPickOceanPointInRect(map, rng, bounds, minDepth, biasPower) {
  const bp = biasPower != null ? biasPower : FOOD_OCEAN_PLACEMENT_DEPTH_BIAS;
  const md = minDepth != null ? minDepth : FOOD_OCEAN_SCATTER_MIN_DEPTH;
  for (let att = 0; att < 56; att++) {
    const x = bounds.left + rng() * (bounds.right - bounds.left);
    const y = bounds.top + rng() * (bounds.bottom - bounds.top);
    const d = foodOceanDepth01(map, x, y);
    if (d < md) continue;
    if (rng() > Math.pow(d, bp)) continue;
    return { x, y };
  }
  return null;
}

function foodPointBlockedOcean(map, x, y, r) {
  if (x - r < 0 || x + r > map.width || y - r < 0 || y + r > map.height) return true;
  if (map.isInVolcanoTile1(x, y) || map.isInVolcanoCircle(x, y)) return true;
  if (map.getBaseBiome(x, y) !== BIOMES.OCEAN) return true;
  const biome = map.getBiome(x, y);
  if (biome === BIOMES.BEACH || biome === BIOMES.LAKE || biome === BIOMES.LAVA || biome === BIOMES.MUD) return true;
  if (typeof map.mudPointInRiverWaterZone === 'function' && map.mudPointInRiverWaterZone(x, y)) return true;
  if (typeof pointInArcticBorderForResourceSpawner === 'function' && pointInArcticBorderForResourceSpawner(map, x, y)) {
    return true;
  }
  if (map.isInLakeTileRectWorld(x, y) || map.isInOceanInnerCircleLakeTile(x, y)) return true;
  const near = map._getHillsNearPoint(x, y, r + 20);
  for (let i = 0; i < near.length; i++) {
    const hill = near[i];
    if (Math.hypot(x - hill.x, y - hill.y) < hill.radius + r) return true;
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      if (Math.hypot(x - b.x, y - b.y) < b.radius + r) return true;
    }
  }
  return false;
}

function foodPointBlocked(map, x, y, r, opts) {
  if (x - r < 0 || x + r > map.width || y - r < 0 || y + r > map.height) return true;
  if (!(opts && opts.allowLavaLake)) {
    if (map.isInVolcanoTile1(x, y) || map.isInVolcanoCircle(x, y)) return true;
  }
  if (opts && opts.allowLakeIsland) {
    if (!map.isOnLakeIsland(x, y)) return true;
  } else if (opts && opts.allowMudCarrot) {
    let inMud = false;
    for (const mud of map.mudPatches) {
      if (Math.hypot(x - mud.x, y - mud.y) < mud.radius) {
        inMud = true;
        break;
      }
    }
    if (!inMud) return true;
  } else if (opts && opts.allowMudBiome) {
    if (map.getBiome(x, y) !== BIOMES.MUD) return true;
  } else if (opts && opts.allowRiver) {
    if (!map.isInRiver(x, y)) return true;
  } else if (opts && opts.allowLavaLake) {
    let inLake = false;
    const inset = r + map.tileSize * 0.12;
    const lakes = map.lavaLakes || [];
    if (opts.lavaLakeIndex != null) {
      const lake = lakes[opts.lavaLakeIndex];
      inLake = !!(lake && foodPointInLavaLake(lake, x, y, inset));
    } else {
      for (let li = 0; li < lakes.length; li++) {
        if (foodPointInLavaLake(lakes[li], x, y, inset)) {
          inLake = true;
          break;
        }
      }
    }
    if (!inLake) return true;
  } else {
    const base = map.getBaseBiome(x, y);
    if (base !== BIOMES.LAND && base !== BIOMES.ARCTIC) return true;
    const biome = map.getBiome(x, y);
    if (biome === BIOMES.LAVA) return true;
    if (biome === BIOMES.LAKE && !map.isOnLakeIsland(x, y)) return true;
    if (pointInTerrainFeatureForHillCoverage(map, x, y)) return true;
  }
  if (!opts || !opts.allowHill) {
    const near = map._getHillsNearPoint(x, y, r + 20);
    for (let i = 0; i < near.length; i++) {
      const hill = near[i];
      if (Math.hypot(x - hill.x, y - hill.y) < hill.radius + r) return true;
      const bumps = getHillBumps(hill);
      for (let bi = 0; bi < bumps.length; bi++) {
        const b = bumps[bi];
        if (Math.hypot(x - b.x, y - b.y) < b.radius + r) return true;
      }
    }
  }
  if (foodPointInMushroomBush(map, x, y, r)) return true;
  if (foodPointInHealingStone(map, x, y, r)) return true;
  return false;
}

/** Scattered land water drops — not on ponds, rivers, lakes, lava, or other water bodies. */
function foodPointBlockedForScatteredWaterDrop(map, x, y, r) {
  if (foodPointBlocked(map, x, y, r, null)) return true;
  if (map.isInWaterSpot(x, y)) return true;
  if (map.isInRiver(x, y)) return true;
  if (map.isInWaterOrLavaMainArea(x, y)) return true;
  return false;
}

function foodMakeItem(kind, x, y, extra) {
  const spec = FOOD_KINDS[kind];
  const base = {
    kind,
    x,
    y,
    homeX: x,
    homeY: y,
    active: true,
    landed: true
  };
  if (!spec || !spec.noRotate) base.drawAngleRad = Math.random() * Math.PI * 2;
  const item = Object.assign(base, extra || {});
  if (item.homeX == null) item.homeX = item.x;
  if (item.homeY == null) item.homeY = item.y;
  assignFoodPulseParams(item, spec, null);
  foodEnsureWaterFeedState(item);
  return item;
}

function foodEnsureWaterFeedState(item) {
  if (!item) return;
  if (
    (item.kind === 'mushroom_brown' || item.kind === 'mushroom_red') &&
    item._mushroomBaseRadPx == null
  ) {
    const spec = FOOD_KINDS[item.kind];
    item._mushroomBaseRadPx = item.pulseMinRadPx ?? (spec ? spec.minSize / 2 : 45);
  }
}

function foodWaterFeedGrowthChance(kind) {
  return kind === 'watermelon' ? WATERMELON_WATER_DROP_GROWTH_CHANCE : MUSHROOM_WATER_DROP_GROWTH_CHANCE;
}

function foodWaterFeedMaxDrops(kind) {
  return kind === 'watermelon' ? WATERMELON_WATER_DROP_MAX : MUSHROOM_WATER_DROP_MAX;
}

function foodWaterFeedReadyToBurst(host) {
  const growths = host._waterDropGrowths || 0;
  const feeds = host._waterDropFeeds || 0;
  return growths >= FOOD_WATER_BURST_GROWTHS || feeds >= foodWaterFeedMaxDrops(host.kind);
}

function foodCirclesOverlap(x1, y1, r1, x2, y2, r2) {
  const reach = 0.88 * (r1 + r2);
  const dx = x1 - x2;
  const dy = y1 - y2;
  return dx * dx + dy * dy <= reach * reach;
}

function foodIsPlayerSpitLandedWaterDrop(f) {
  return !!(f && f.kind === 'water_drop' && f.landed && f.active && f.playerSpit);
}

function foodIsWaterFeedLandedDrop(f) {
  if (!f || f.kind !== 'water_drop' || !f.landed || !f.active) return false;
  if (f.playerSpit) return true;
  return foodIsNaturalLandedWaterDrop(f);
}

function foodIsNaturalLandedWaterDrop(f) {
  if (!f || f.kind !== 'water_drop' || !f.landed || !f.active || f.playerSpit) return false;
  if (
    f.groupType === 'water_spot' ||
    f.groupType === 'berry_spawner' ||
    f.groupType === 'plankton_spawner'
  ) {
    return false;
  }
  const gid = f.groupId;
  return gid != null && String(gid).indexOf('scatter_water_') === 0;
}

function foodItemOverlapsViewBounds(f, radiusPx, vb) {
  if (!vb || !f) return false;
  const r = radiusPx != null ? radiusPx : 0;
  return (
    f.x + r >= vb.left &&
    f.x - r <= vb.right &&
    f.y + r >= vb.top &&
    f.y - r <= vb.bottom
  );
}

function foodApplyWaterDropFeedToHost(map, items, dropIdx, hostIdx, ts, timeSec, nowMs, player) {
  const drop = items[dropIdx];
  const host = items[hostIdx];
  if (!drop || !host || !drop.active || !host.active || !host.landed) return false;
  const hostSpec = FOOD_KINDS[host.kind];
  if (!hostSpec || !FOOD_WATER_FEED_KINDS.has(host.kind)) return false;
  foodEnsureWaterFeedState(host);
  foodDeactivateEatenItem(map, drop, dropIdx, nowMs);
  host._waterDropFeeds = (host._waterDropFeeds || 0) + 1;
  if (Math.random() < foodWaterFeedGrowthChance(host.kind)) {
    host._waterDropGrowths = (host._waterDropGrowths || 0) + 1;
    foodGrowFromWaterDrop(map, hostIdx, host, hostSpec);
  }
  if (foodWaterFeedReadyToBurst(host)) {
    if (host.kind === 'watermelon') {
      foodBurstWatermelonIntoSlices(map, items, hostIdx, nowMs, player, timeSec);
    } else {
      foodBurstMushroomIntoBerries(map, items, hostIdx, nowMs, player, timeSec);
    }
  }
  return true;
}

function foodEaseInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function foodEaseOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function foodSpitFlightTiming() {
  const travelTiles =
    typeof SPIT_WATER_TRAVEL_TILES !== 'undefined' ? SPIT_WATER_TRAVEL_TILES : 4;
  const flightMs =
    typeof SPIT_WATER_FLIGHT_MS !== 'undefined' ? SPIT_WATER_FLIGHT_MS : 560;
  const decelMs =
    typeof SPIT_WATER_DECEL_MS !== 'undefined' ? SPIT_WATER_DECEL_MS : 160;
  return { travelTiles, flightMs, decelMs, totalMs: flightMs + decelMs };
}

function foodGorillaThrowFlightTiming() {
  const base = foodSpitFlightTiming();
  const travelMult =
    typeof GORILLA_THROW_TRAVEL_MULT !== 'undefined' ? GORILLA_THROW_TRAVEL_MULT : 1.6;
  const speedMult =
    typeof GORILLA_THROW_SPEED_MULT !== 'undefined' ? GORILLA_THROW_SPEED_MULT : 1.22;
  const flightMs = base.flightMs / speedMult;
  const decelMs = base.decelMs / speedMult;
  return {
    travelTiles: base.travelTiles * travelMult,
    flightMs,
    decelMs,
    totalMs: flightMs + decelMs
  };
}

/** Smooth spit: quick accel, then a long exponential coast that eases to a stop. */
function foodUpdateSpitWaterFlight(map, f, idx, dt, nowMs, timeSec) {
  if (!f || !f.active || f.landed || !f.playerSpit) return;
  const ts = map.tileSize || TILE_SIZE;
  const timing = foodSpitFlightTiming();
  const travelPx =
    f._spitTravelPx != null ? f._spitTravelPx : timing.travelTiles * ts;
  const cruiseSpeed = travelPx / Math.max(0.05, timing.flightMs / 1000);
  const accel = cruiseSpeed / 0.05;

  if (f._spitSpeed == null) f._spitSpeed = cruiseSpeed * 0.42;
  if (f._spitDist == null) f._spitDist = 0;
  if (f._spitDirX == null || f._spitDirY == null) {
    const dx = (f.targetX != null ? f.targetX : f.x) - (f.fromX != null ? f.fromX : f.x);
    const dy = (f.targetY != null ? f.targetY : f.y) - (f.fromY != null ? f.fromY : f.y);
    const mag = Math.hypot(dx, dy) || 1;
    f._spitDirX = dx / mag;
    f._spitDirY = dy / mag;
  }

  if (f._spitDist < travelPx * 0.52) {
    f._spitSpeed = Math.min(cruiseSpeed, f._spitSpeed + accel * dt);
  } else {
    f._spitPhase = 'decel';
    f._spitSpeed *= Math.exp(-dt / 0.22);
  }

  const step = f._spitSpeed * dt;
  if (step > 0) {
    f._spitDist += step;
    f.x += f._spitDirX * step;
    f.y += f._spitDirY * step;
  }

  const shouldLand =
    f._spitPhase === 'decel' &&
    f._spitSpeed <= 11 &&
    f._spitDist >= travelPx * 0.5;
  if (shouldLand) {
    f._spitSpeed = 0;
    f._spitStopped = true;
    if (foodRemoveItemIfInsideHill(map, idx, f, ts, timeSec)) return;
    f.landed = true;
    f.targetX = f.x;
    f.targetY = f.y;
    foodGridAddItem(map, idx);
  }
}

function foodSpitVisualScale(f, nowMs) {
  if (!f.playerSpit || f.landed) return 1;
  if (f._spitDist != null && f._spitTravelPx > 0) {
    const travel = f._spitTravelPx;
    const coast = travel * 0.22;
    const u = Math.min(1, f._spitDist / (travel + coast));
    return 0.12 + 0.88 * foodEaseOutCubic(u);
  }
  if (f.spawnStartMs == null) return 0.12;
  const timing = foodSpitFlightTiming();
  const t = Math.min(1, (nowMs - f.spawnStartMs) / Math.max(1, timing.totalMs));
  return 0.12 + 0.88 * foodEaseOutCubic(t);
}

function foodGorillaThrowVisualScale(f, nowMs) {
  if (!f.gorillaThrow || f.landed) return 1;
  if (f._spitDist != null && f._spitTravelPx > 0) {
    const travel = f._spitTravelPx;
    const coast = travel * 0.22;
    const u = Math.min(1, f._spitDist / (travel + coast));
    return 0.12 + 0.88 * foodEaseOutCubic(u);
  }
  if (f.spawnStartMs == null) return 0.12;
  const timing = foodGorillaThrowFlightTiming();
  const t = Math.min(1, (nowMs - f.spawnStartMs) / Math.max(1, timing.totalMs));
  return 0.12 + 0.88 * foodEaseOutCubic(t);
}

/** Gorilla throw: spit velocity, shorter range, spin while in flight. */
function foodUpdateGorillaThrowFlight(map, f, idx, dt, nowMs, timeSec) {
  if (!f || !f.active || f.landed || !f.gorillaThrow) return;
  const ts = map.tileSize || TILE_SIZE;
  const spitTiming = foodSpitFlightTiming();
  const throwTiming = foodGorillaThrowFlightTiming();
  const travelPx =
    f._spitTravelPx != null ? f._spitTravelPx : throwTiming.travelTiles * ts;
  const spitTravelPx = spitTiming.travelTiles * ts;
  const speedMult =
    typeof GORILLA_THROW_SPEED_MULT !== 'undefined' ? GORILLA_THROW_SPEED_MULT : 1.22;
  const cruiseSpeed =
    (spitTravelPx / Math.max(0.05, spitTiming.flightMs / 1000)) * speedMult;
  const accel = cruiseSpeed / 0.035;

  if (f._spitSpeed == null) f._spitSpeed = cruiseSpeed * 0.55;
  if (f._spitDist == null) f._spitDist = 0;
  if (f._spitDirX == null || f._spitDirY == null) {
    const dx = (f.targetX != null ? f.targetX : f.x) - (f.fromX != null ? f.fromX : f.x);
    const dy = (f.targetY != null ? f.targetY : f.y) - (f.fromY != null ? f.fromY : f.y);
    const mag = Math.hypot(dx, dy) || 1;
    f._spitDirX = dx / mag;
    f._spitDirY = dy / mag;
  }

  if (f._spitDist < travelPx * 0.88) {
    f._spitSpeed = Math.min(cruiseSpeed, f._spitSpeed + accel * dt);
  } else {
    f._spitPhase = 'decel';
    const coastLeft = Math.max(travelPx * 0.35, travelPx - f._spitDist + travelPx * 0.08);
    const targetSpeed = Math.max(12, coastLeft * 2.4);
    const blend = 1 - Math.exp(-dt / 0.14);
    f._spitSpeed += (targetSpeed - f._spitSpeed) * blend;
    f._spitSpeed *= Math.exp(-dt / 0.55);
  }

  const step = f._spitSpeed * dt;
  if (step > 0) {
    f._spitDist += step;
    f.x += f._spitDirX * step;
    f.y += f._spitDirY * step;
  }

  if (foodRemoveItemIfInsideHill(map, idx, f, ts, timeSec)) return;

  const shouldLand =
    f._spitDist >= travelPx * 1.02 ||
    (f._spitPhase === 'decel' && f._spitSpeed <= 14 && f._spitDist >= travelPx * 0.9);
  if (shouldLand) {
    if (foodRemoveItemIfInsideHill(map, idx, f, ts, timeSec)) return;
    f._spitSpeed = 0;
    f.landed = true;
    f.offTree = true;
    f.targetX = f.x;
    f.targetY = f.y;
    foodGridAddItem(map, idx);
  }
}

function foodMouthPullFlightMs() {
  return typeof MOUTH_PULL_FLIGHT_MS !== 'undefined' ? MOUTH_PULL_FLIGHT_MS : 320;
}

function foodTreeFruitMouthPullInsidePlayerContour(f, player, map, timeSec) {
  if (!f || !f.mouthPull || !player || !map) return false;
  const ts = map.tileSize || TILE_SIZE;
  const spec = FOOD_KINDS[f.kind];
  if (!spec) return false;
  const contourR = foodPlayerContourRadiusWorld(player, ts);
  const foodR = getFoodWorldMaxRadiusPx(ts, timeSec, f, spec) * foodMouthPullVisualScale(f, performance.now());
  const target =
    typeof playerEatCenterWorldPos === 'function'
      ? playerEatCenterWorldPos(player)
      : { x: player.x, y: player.y };
  const dx = f.x - target.x;
  const dy = f.y - target.y;
  const reach = contourR + foodR * 0.55;
  return dx * dx + dy * dy <= reach * reach;
}

function foodMouthPullProgress(f, nowMs) {
  if (!f || !f.mouthPull) return 1;
  const duration = Math.max(1, foodMouthPullFlightMs());
  return Math.min(1, (nowMs - (f._mouthPullStartMs || nowMs)) / duration);
}

function foodMouthPullVisualScale(f, nowMs) {
  if (!f.mouthPull || f.landed) return 1;
  const t = foodMouthPullProgress(f, nowMs);
  const u = foodEaseOutCubic(t);
  return Math.max(0.1, 1 - u * 0.88);
}

/** End mouth-pull eat (tree fruit layering must not leave active+mouthPull stuck). */
function foodFinalizeMouthPull(map, f, idx, player, nowMs) {
  if (!f || !f.mouthPull || !f.active) return;
  let pullPlayer = f._mouthPullPlayer || player;
  if ((!pullPlayer || pullPlayer._died) && typeof game !== 'undefined' && game.player && !game.player._died) {
    pullPlayer = game.player;
  }
  if (f._destructibleEatFinalize) {
    if (pullPlayer) foodDestroyDestructibleFood(map, idx, pullPlayer, f);
    else {
      f.active = false;
      f.mouthPull = false;
    }
    foodUnregisterInFlight(map, idx);
    return;
  }
  if (pullPlayer) foodConsumeItemForPlayer(map, pullPlayer, f, idx, nowMs);
  if (!f.active) return;
  if (!f.landed) foodUnregisterInFlight(map, idx);
  f.active = false;
  f.mouthPull = false;
  f.landed = false;
  delete f._elephantVacuumPull;
  delete f._mouthPullPlayer;
  foodGridRemoveItem(map, idx);
  const spec = FOOD_KINDS[f.kind];
  if (spec && foodIsSourceAttachedItem(f)) {
    foodScheduleSourceRegen(map, f, nowMs, spec);
  }
}

function foodBeginMouthPull(map, idx, nowMs) {
  const f = map.foodItems[idx];
  if (!f || !f.active || f.mouthPull) return false;
  f.landed = false;
  f.mouthPull = true;
  f._mouthPullStartMs = nowMs;
  f._mouthPullFromX = f.x;
  f._mouthPullFromY = f.y;
  foodGridRemoveItem(map, idx);
  foodUnregisterSliding(map, idx);
  foodRegisterInFlight(map, idx);
  return true;
}

function foodBeginDestructibleEatPull(map, idx, player, nowMs) {
  if (!foodBeginMouthPull(map, idx, nowMs)) return false;
  const f = map.foodItems[idx];
  f._mouthPullPlayer = player;
  f._destructibleEatFinalize = true;
  return true;
}

function foodUpdateMouthPull(map, f, idx, player, nowMs) {
  if (!f || !f.mouthPull) return;
  if (foodMouthPullProgress(f, nowMs) >= 1) {
    foodFinalizeMouthPull(map, f, idx, player, nowMs);
    return;
  }
  let pullPlayer = f._mouthPullPlayer || player;
  if ((!pullPlayer || pullPlayer._died) && typeof game !== 'undefined' && game.player && !game.player._died) {
    pullPlayer = game.player;
  }
  if (!pullPlayer || pullPlayer._died) return;
  const t = foodMouthPullProgress(f, nowMs);
  const e = 1 - Math.pow(1 - t, 3);
  const target =
    typeof playerEatCenterWorldPos === 'function'
      ? playerEatCenterWorldPos(pullPlayer)
      : { x: pullPlayer.x, y: pullPlayer.y };
  f.x = f._mouthPullFromX + (target.x - f._mouthPullFromX) * e;
  f.y = f._mouthPullFromY + (target.y - f._mouthPullFromY) * e;
}

function foodConsumeItemForPlayer(map, player, f, itemIdx, nowMs) {
  if (!f || !f.active || !player) return 0;
  const spec = FOOD_KINDS[f.kind];
  if (!spec) return 0;
  const playerTier = foodPlayerFeatureTier(player);
  if (!foodCanConsumeByTier(f.kind, playerTier)) return 0;

  if (typeof grantFoodXp === 'function') grantFoodXp(player, f.kind);
  else {
    const def = FOOD_TYPES[spec.xpKey];
    const xpGain = def ? def.xp : 3;
    if (typeof applyPlayerXp === 'function') applyPlayerXp(player, player.xp + xpGain);
    else if (typeof grantPlayerXp === 'function') grantPlayerXp(player, xpGain);
    else {
      player.xp += xpGain;
      if (typeof player.updateFromAnimal === 'function') player.updateFromAnimal();
      if (typeof checkPendingUpgrade === 'function') checkPendingUpgrade();
    }
  }

  let waterDropGain = foodWaterGainForKind(f.kind);
  if (f.kind === 'water_drop' && waterDropGain <= 0) {
    waterDropGain = typeof WATER_DROP_DELTA !== 'undefined' ? WATER_DROP_DELTA : 10;
  }

  if (f.riverStream) {
    const band = foodRiverStreamBandById(map, f.riverStream);
    if (band) foodRespawnRiverStreamItemAtHead(map, f, band, itemIdx);
    return waterDropGain;
  }

  foodDecrementDynamicGroupActive(map, map.foodItems, f);
  if (!f.landed) foodUnregisterInFlight(map, itemIdx);
  f.active = false;
  f.mouthPull = false;
  delete f._elephantVacuumPull;
  delete f._mouthPullPlayer;
  foodGridRemoveItem(map, itemIdx);

  if (foodIsSourceAttachedItem(f)) {
    foodScheduleSourceRegen(map, f, nowMs, spec);
  } else if (foodIsMudCarrotItem(f)) {
    map._foodMudCarrotPending.push(f);
    foodScheduleMudCarrotRespawnDelay(map, nowMs);
  } else if (foodIsMudMushroomItem(f)) {
    f._mudIndex = foodParseMudMushGroupId(f.groupId);
    f._mudMushKind = f.kind;
    map._foodMudCarrotPending.push(f);
    foodScheduleMudCarrotRespawnDelay(map, nowMs);
  } else if (foodIsIslandItem(f)) {
    const ref = foodParseIslandGroupId(f.groupId);
    if (ref) {
      f._islandLakeIndex = ref.lakeIndex;
      f._islandIslandIndex = ref.islandIndex;
    }
    map._foodIslandPending.push(f);
    foodScheduleIslandRespawnDelay(map, nowMs);
  } else {
    map._foodPovPendingSlots.push(f);
    foodSchedulePovRespawnDelay(map, nowMs);
  }

  if (waterDropGain > 0 && typeof playerApplyWaterDropGain === 'function') {
    playerApplyWaterDropGain(player, waterDropGain);
  }
  if (
    f.kind === 'water_drop' &&
    f.playerSpit &&
    typeof playerNotifyBurnWaterDropConsumed === 'function'
  ) {
    playerNotifyBurnWaterDropConsumed(player);
  }
  return waterDropGain;
}

function foodElephantCircleOverlapsPoint(circle, x, y, extraR) {
  const dx = x - circle.cx;
  const dy = y - circle.cy;
  const reach = circle.r + (extraR || 0);
  return dx * dx + dy * dy <= reach * reach;
}

function foodProcessBearClawSlashHits(map, player, nowMs) {
  if (typeof getBearClawSlashCircleWorld !== 'function') return;
  const circle = getBearClawSlashCircleWorld(player, nowMs, map.tileSize);
  if (!circle) return;
  const ts = map.tileSize || TILE_SIZE;
  const playerTier = foodPlayerFeatureTier(player);
  const margin = circle.r + TILE_SIZE * 4;
  const mbList = map.mushroomBushes;
  if (mbList && mbList.length && playerTier >= 7 && foodCanConsumeByTier('mushroom_bush', playerTier)) {
    const mbNear = foodQueryMushroomBushIndices(
      map,
      circle.cx - margin,
      circle.cy - margin,
      circle.cx + margin,
      circle.cy + margin
    );
    const bushR = mushroomBushCollisionRadiusWorld(ts);
    for (let mi = 0; mi < mbNear.length; mi++) {
      const mb = mbList[mbNear[mi]];
      if (!mb) continue;
      if (!foodElephantCircleOverlapsPoint(circle, mb.x, mb.y, bushR)) continue;
      mushroomBushTryHit(mb, player, nowMs, map, mbNear[mi]);
    }
  }
  const indices = foodQueryIndices(
    map,
    circle.cx - margin,
    circle.cy - margin,
    circle.cx + margin,
    circle.cy + margin
  );
  if (!indices) return;
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    const f = map.foodItems[idx];
    if (!f || !f.active || !f.landed || f.mouthPull || f.playerSpit || f.riverStream) continue;
    if (!foodCanConsumeByTier(f.kind, playerTier)) continue;
    if (!foodIsDestructibleFoodWithHealth(f)) continue;
    const foodR = foodKindRadiusPx(map, f.kind);
    if (!foodElephantCircleOverlapsPoint(circle, f.x, f.y, foodR)) continue;
    foodDestructibleFoodTryHit(map, idx, f, player, nowMs);
  }
}

function foodProcessElephantAbilityVacuum(map, player, nowMs) {
  if (typeof getElephantAbilityFeastCircleWorld !== 'function') return;
  const circle = getElephantAbilityFeastCircleWorld(player, nowMs, map.tileSize);
  if (!circle) {
    foodFinishElephantVacuumMouthPulls(map, player, nowMs);
    return;
  }
  const ts = map.tileSize || TILE_SIZE;
  const playerTier = foodPlayerFeatureTier(player);
  const margin = circle.r + TILE_SIZE * 4;
  const mbList = map.mushroomBushes;
  if (mbList && mbList.length && playerTier >= 7 && foodCanConsumeByTier('mushroom_bush', playerTier)) {
    const mbNear = foodQueryMushroomBushIndices(
      map,
      circle.cx - margin,
      circle.cy - margin,
      circle.cx + margin,
      circle.cy + margin
    );
    const bushR = mushroomBushCollisionRadiusWorld(ts);
    for (let mi = 0; mi < mbNear.length; mi++) {
      const mb = mbList[mbNear[mi]];
      if (!mb) continue;
      if (!foodElephantCircleOverlapsPoint(circle, mb.x, mb.y, bushR)) continue;
      mushroomBushTryHit(mb, player, nowMs, map, mbNear[mi]);
    }
  }
  const indices = foodQueryIndices(
    map,
    circle.cx - margin,
    circle.cy - margin,
    circle.cx + margin,
    circle.cy + margin
  );
  if (!indices) return;
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i];
    const f = map.foodItems[idx];
    if (!f || !f.active || !f.landed || f.mouthPull || f.playerSpit || f.riverStream) continue;
    if (!foodCanConsumeByTier(f.kind, playerTier)) continue;
    const foodR = foodKindRadiusPx(map, f.kind);
    if (!foodElephantCircleOverlapsPoint(circle, f.x, f.y, foodR)) continue;
    if (foodIsDestructibleFoodWithHealth(f)) {
      foodDestructibleFoodTryHit(map, idx, f, player, nowMs);
      continue;
    }
    if (foodBeginMouthPull(map, idx, nowMs)) {
      const pulled = map.foodItems[idx];
      pulled._mouthPullPlayer = player;
      pulled._elephantVacuumPull = true;
    }
  }
}

function foodBeginWaterGrowAnim(map, idx, item, spec) {
  const mult = 1 + FOOD_WATER_DROP_GROWTH_FRAC;
  if (spec.unit === 'px' && item.pulseMinRadPx != null) {
    const fromMin = item.pulseMinRadPx;
    const fromMax = item.pulseMaxRadPx;
    item._growFromMinRad = fromMin;
    item._growFromMaxRad = fromMax;
    item._growToMinRad = fromMin * mult;
    item._growToMaxRad = fromMax * mult;
    item._growStartMs = performance.now();
    if (map != null && idx != null && idx >= 0) foodRegisterGrowing(map, idx);
    return;
  }
  if (foodHasTileAspect(spec)) {
    const fromW = item.minWidthTiles;
    const fromH = item.minHeightTiles;
    const fromMaxW = item.maxWidthTiles;
    const fromMaxH = item.maxHeightTiles;
    item._growFromWidthTiles = fromW;
    item._growFromHeightTiles = fromH;
    item._growFromMaxWidthTiles = fromMaxW;
    item._growFromMaxHeightTiles = fromMaxH;
    item._growToWidthTiles = fromW * mult;
    item._growToHeightTiles = fromH * mult;
    item._growToMaxWidthTiles = fromMaxW * mult;
    item._growToMaxHeightTiles = fromMaxH * mult;
    item._growStartMs = performance.now();
    if (map != null && idx != null && idx >= 0) foodRegisterGrowing(map, idx);
  }
}

function foodUpdateWaterGrowAnims(map, items, nowMs) {
  const list = map && map._foodListGrowing;
  if (!items || !items.length || !list || !list.length) return;
  for (let li = 0; li < list.length; li++) {
    const i = list[li];
    const item = items[i];
    if (!item || !item.active || item._growStartMs == null) {
      foodListSwapRemoveAt(list, li);
      li--;
      continue;
    }
    const t = Math.min(1, (nowMs - item._growStartMs) / FOOD_WATER_GROW_ANIM_MS);
    const e = foodEaseInOutCubic(t);
    if (item._growToMinRad != null) {
      item.pulseMinRadPx = item._growFromMinRad + (item._growToMinRad - item._growFromMinRad) * e;
      item.pulseMaxRadPx = item._growFromMaxRad + (item._growToMaxRad - item._growFromMaxRad) * e;
    } else if (item._growToWidthTiles != null) {
      item.minWidthTiles =
        item._growFromWidthTiles + (item._growToWidthTiles - item._growFromWidthTiles) * e;
      item.minHeightTiles =
        item._growFromHeightTiles + (item._growToHeightTiles - item._growFromHeightTiles) * e;
      item.maxWidthTiles =
        item._growFromMaxWidthTiles + (item._growToMaxWidthTiles - item._growFromMaxWidthTiles) * e;
      item.maxHeightTiles =
        item._growFromMaxHeightTiles + (item._growToMaxHeightTiles - item._growFromMaxHeightTiles) * e;
    }
    if (t >= 1) {
      if (item._growToMinRad != null) {
        item.pulseMinRadPx = item._growToMinRad;
        item.pulseMaxRadPx = item._growToMaxRad;
      } else if (item._growToWidthTiles != null) {
        item.minWidthTiles = item._growToWidthTiles;
        item.minHeightTiles = item._growToHeightTiles;
        item.maxWidthTiles = item._growToMaxWidthTiles;
        item.maxHeightTiles = item._growToMaxHeightTiles;
      }
      delete item._growStartMs;
      delete item._growFromMinRad;
      delete item._growFromMaxRad;
      delete item._growToMinRad;
      delete item._growToMaxRad;
      delete item._growFromWidthTiles;
      delete item._growFromHeightTiles;
      delete item._growFromMaxWidthTiles;
      delete item._growFromMaxHeightTiles;
      delete item._growToWidthTiles;
      delete item._growToHeightTiles;
      delete item._growToMaxWidthTiles;
      delete item._growToMaxHeightTiles;
      foodListSwapRemoveAt(list, li);
      li--;
    }
  }
}

function foodGrowFromWaterDrop(map, idx, item, spec) {
  foodBeginWaterGrowAnim(map, idx, item, spec);
}

function foodDeactivateEatenItem(map, f, idx, nowMs) {
  if (!f || !f.active) return;
  foodDecrementDynamicGroupActive(map, map.foodItems, f);
  if (!f.landed) foodUnregisterInFlight(map, idx);
  f.active = false;
  foodGridRemoveItem(map, idx);
  const spec = FOOD_KINDS[f.kind];
  if (f.playerSpit) return;
  if (foodIsSourceAttachedItem(f)) {
    foodScheduleSourceRegen(map, f, nowMs, spec);
  } else if (foodIsMudCarrotItem(f)) {
    map._foodMudCarrotPending.push(f);
    foodScheduleMudCarrotRespawnDelay(map, nowMs);
  } else if (foodIsMudMushroomItem(f)) {
    f._mudIndex = foodParseMudMushGroupId(f.groupId);
    f._mudMushKind = f.kind;
    map._foodMudCarrotPending.push(f);
    foodScheduleMudCarrotRespawnDelay(map, nowMs);
  } else if (foodIsIslandItem(f)) {
    const ref = foodParseIslandGroupId(f.groupId);
    if (ref) {
      f._islandLakeIndex = ref.lakeIndex;
      f._islandIslandIndex = ref.islandIndex;
    }
    map._foodIslandPending.push(f);
    foodScheduleIslandRespawnDelay(map, nowMs);
  } else {
    map._foodPovPendingSlots.push(f);
    foodSchedulePovRespawnDelay(map, nowMs);
  }
}

function foodHostScatterSpan(hostR, itemR, opts) {
  if (opts && opts.insideContourRadius != null) {
    const inner = opts.insideContourRadius - itemR * 0.2;
    return Math.max(itemR * 0.35, Math.min(inner, hostR * 0.92));
  }
  return Math.max(itemR * 0.7, hostR * 1.18);
}

function foodPointInsideHostScatter(cx, cy, span, x, y) {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= span * span;
}

function foodBurstPlaceOk(map, x, y, itemR, opts) {
  if (opts && opts.lavaLakeIndex != null) {
    const lake = map.lavaLakes[opts.lavaLakeIndex];
    if (!lake || !foodPointInLavaLake(lake, x, y, itemR)) return false;
    if (
      foodPointBlocked(map, x, y, itemR, {
        allowLavaLake: true,
        lavaLakeIndex: opts.lavaLakeIndex
      })
    ) {
      return false;
    }
    return true;
  }
  return !foodPointBlocked(map, x, y, itemR, null);
}

function foodSpawnBurstItemAt(map, kind, x, y, groupPrefix, i, att, nowMs, opts) {
  const itemStagger =
    opts && opts.itemStaggerMs != null && opts.itemSpawnIndex != null
      ? opts.itemSpawnIndex * opts.itemStaggerMs
      : 0;
  const spawnMs = nowMs + itemStagger;
  const extra = {
    groupId: groupPrefix + '_' + i + '_' + att,
    landed: true,
    burstSpawn: true,
    spawnStartMs: spawnMs,
    fromX: x,
    fromY: y,
    targetX: x,
    targetY: y
  };
  if (opts && opts.burstGrowMs != null) extra._burstGrowMs = opts.burstGrowMs;
  if (opts && opts.lavaLakeIndex != null) {
    extra.groupType = 'lava_lake';
    extra.groupIndex = opts.lavaLakeIndex;
  }
  const item = foodMakeItem(kind, x, y, extra);
  map.foodItems.push(item);
  foodGridAddItem(map, map.foodItems.length - 1);
}

function foodSpawnBurstRing(map, cx, cy, kind, count, groupPrefix, nowMs, opts) {
  const ts = map.tileSize;
  const hostR = opts && opts.hostRadius != null ? opts.hostRadius : ts * 0.5;
  const itemR = foodKindRadiusPx(map, kind);
  const span = foodHostScatterSpan(hostR, itemR, opts);
  const spreadMult = opts && opts.spreadMult != null ? opts.spreadMult : 1;
  /** Soft pack spacing; shrinks if the host circle is too small for the full count. */
  let minSep = Math.min(
    Math.max(itemR * 0.72 * spreadMult, ts * 0.07),
    (span * 1.85) / Math.sqrt(Math.max(1, count))
  );
  const placed = [];
  let spawned = 0;

  const tryPlace = (requireSep, requireClear) => {
    for (let i = spawned; i < count; i++) {
      let placedOne = false;
      for (let att = 0; att < 28; att++) {
        const x = cx + (Math.random() * 2 - 1) * span;
        const y = cy + (Math.random() * 2 - 1) * span;
        if (!foodPointInsideHostScatter(cx, cy, span, x, y)) continue;
        if (requireSep) {
          let tooClose = false;
          const minSepSq = minSep * minSep;
          for (let p = 0; p < placed.length; p++) {
            const dx = x - placed[p].x;
            const dy = y - placed[p].y;
            if (dx * dx + dy * dy < minSepSq) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;
        }
        if (requireClear && !foodBurstPlaceOk(map, x, y, itemR, opts)) continue;
        placed.push({ x, y });
        const spawnOpts = opts ? Object.assign({}, opts, { itemSpawnIndex: spawned }) : { itemSpawnIndex: spawned };
        foodSpawnBurstItemAt(map, kind, x, y, groupPrefix, i, att, nowMs, spawnOpts);
        spawned++;
        placedOne = true;
        break;
      }
      if (!placedOne) return false;
    }
    return true;
  };

  if (!tryPlace(true, true)) {
    minSep *= 0.55;
    tryPlace(true, true);
  }
  if (spawned < count) tryPlace(false, true);
  if (spawned < count) {
    for (let i = spawned; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = span * Math.sqrt(Math.random());
      const x = cx + Math.cos(ang) * dist;
      const y = cy + Math.sin(ang) * dist;
      placed.push({ x, y });
      const spawnOpts = opts ? Object.assign({}, opts, { itemSpawnIndex: spawned }) : { itemSpawnIndex: spawned };
      foodSpawnBurstItemAt(map, kind, x, y, groupPrefix, i, 0, nowMs, spawnOpts);
      spawned++;
    }
  }
  return spawned;
}

const WHALE_DIVE_BURST_RED_MIN = 1;
const WHALE_DIVE_BURST_RED_MAX = 6;
const WHALE_DIVE_BURST_BROWN_MIN = 1;
const WHALE_DIVE_BURST_BROWN_MAX = 6;
const WHALE_DIVE_BURST_DROP_MIN = 1;
const WHALE_DIVE_BURST_DROP_MAX = 7;
/** Delay between red → brown → water-drop phases when a whale dives. */
const WHALE_DIVE_BURST_PHASE_DELAY_MS = 260;
/** Stagger each piece within a phase (ms). */
const WHALE_DIVE_BURST_ITEM_STAGGER_MS = 95;
const WHALE_DIVE_BURST_GROW_MS = 420;

function foodRandomWhaleDiveBurstCount(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function foodEnqueueWhaleDiveBurstFood(map, player, nowMs) {
  if (!map || !player) return;
  const ts = map.tileSize || TILE_SIZE;
  const center =
    typeof player.getCenter === 'function'
      ? player.getCenter()
      : { x: player.x, y: player.y };
  const contourR = foodPlayerContourRadiusWorld(player, ts);
  const burstOpts = {
    hostRadius: contourR,
    insideContourRadius: contourR,
    spreadMult: 1,
    itemStaggerMs: WHALE_DIVE_BURST_ITEM_STAGGER_MS,
    burstGrowMs: WHALE_DIVE_BURST_GROW_MS
  };
  const tag = 'whale_dive_' + Math.floor(nowMs);
  if (!map._whaleDiveBurstQueue) map._whaleDiveBurstQueue = [];
  const q = map._whaleDiveBurstQueue;
  q.push({
    runAtMs: nowMs,
    cx: center.x,
    cy: center.y,
    kind: 'mushroom_red',
    count: foodRandomWhaleDiveBurstCount(WHALE_DIVE_BURST_RED_MIN, WHALE_DIVE_BURST_RED_MAX),
    groupPrefix: tag + '_red',
    burstOpts
  });
  q.push({
    runAtMs: nowMs + WHALE_DIVE_BURST_PHASE_DELAY_MS,
    cx: center.x,
    cy: center.y,
    kind: 'mushroom_brown',
    count: foodRandomWhaleDiveBurstCount(WHALE_DIVE_BURST_BROWN_MIN, WHALE_DIVE_BURST_BROWN_MAX),
    groupPrefix: tag + '_brown',
    burstOpts
  });
  q.push({
    runAtMs: nowMs + WHALE_DIVE_BURST_PHASE_DELAY_MS * 2,
    cx: center.x,
    cy: center.y,
    kind: 'water_drop',
    count: foodRandomWhaleDiveBurstCount(WHALE_DIVE_BURST_DROP_MIN, WHALE_DIVE_BURST_DROP_MAX),
    groupPrefix: tag + '_drop',
    burstOpts
  });
}

function foodProcessWhaleDiveBurstQueue(map, nowMs) {
  const q = map && map._whaleDiveBurstQueue;
  if (!q || !q.length) return;
  let write = 0;
  for (let i = 0; i < q.length; i++) {
    const job = q[i];
    if (nowMs < job.runAtMs) {
      q[write++] = job;
      continue;
    }
    foodSpawnBurstRing(
      map,
      job.cx,
      job.cy,
      job.kind,
      job.count,
      job.groupPrefix,
      nowMs,
      job.burstOpts
    );
  }
  q.length = write;
}

function foodSpawnWhaleDiveBurstFood(map, player, nowMs) {
  foodEnqueueWhaleDiveBurstFood(map, player, nowMs);
}

function foodForceClearElephantVacuumFood(map, player, f, idx, nowMs) {
  foodFinalizeMouthPull(map, f, idx, player, nowMs);
}

/** Instantly remove trunk-vacuum mouth pulls when the feast circle / swing ends. */
function foodFinishElephantVacuumMouthPulls(map, player, nowMs) {
  if (!map || !player || player.animal !== 'elephant' || !map.foodItems) return;
  const items = map.foodItems;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f || !f.active || !f.mouthPull) continue;
    if (!f._elephantVacuumPull) continue;
    foodForceClearElephantVacuumFood(map, player, f, i, nowMs);
  }
}

function foodBurstMushroomIntoBerries(map, items, idx, nowMs, player, timeSec) {
  const mushroom = items[idx];
  if (!mushroom || !mushroom.active) return;
  const hostSpec = FOOD_KINDS[mushroom.kind];
  const hostR = hostSpec
    ? getFoodWorldMaxRadiusPx(map.tileSize, timeSec, mushroom, hostSpec)
    : foodKindRadiusPx(map, mushroom.kind);
  const burstOpts = { hostRadius: hostR, spreadMult: 1.35 };
  const berryMin =
    mushroom.kind === 'mushroom_red'
      ? RED_MUSHROOM_BURST_BERRY_MIN
      : BROWN_MUSHROOM_BURST_BERRY_MIN;
  const berryMax =
    mushroom.kind === 'mushroom_red'
      ? RED_MUSHROOM_BURST_BERRY_MAX
      : BROWN_MUSHROOM_BURST_BERRY_MAX;
  const berryCount = berryMin + Math.floor(Math.random() * (berryMax - berryMin + 1));
  foodSpawnBurstRing(
    map,
    mushroom.x,
    mushroom.y,
    'land_berry',
    berryCount,
    'mushroom_burst_' + idx,
    nowMs,
    burstOpts
  );
  if (mushroom.kind === 'mushroom_red') {
    const brownCount =
      RED_MUSHROOM_BURST_BROWN_MIN +
      Math.floor(Math.random() * (RED_MUSHROOM_BURST_BROWN_MAX - RED_MUSHROOM_BURST_BROWN_MIN + 1));
    foodSpawnBurstRing(
      map,
      mushroom.x,
      mushroom.y,
      'mushroom_brown',
      brownCount,
      'mushroom_burst_brown_' + idx,
      nowMs,
      burstOpts
    );
  }
  foodDeactivateEatenItem(map, mushroom, idx, nowMs);
}

function foodBurstWatermelonIntoSlices(map, items, idx, nowMs, player, timeSec) {
  const melon = items[idx];
  if (!melon || !melon.active) return;
  const hostSpec = FOOD_KINDS[melon.kind];
  const hostR = hostSpec
    ? getFoodWorldMaxRadiusPx(map.tileSize, timeSec, melon, hostSpec)
    : foodKindRadiusPx(map, melon.kind);
  const sliceCount =
    WATERMELON_BURST_SLICE_MIN +
    Math.floor(Math.random() * (WATERMELON_BURST_SLICE_MAX - WATERMELON_BURST_SLICE_MIN + 1));
  const burstOpts = { hostRadius: hostR, spreadMult: 1.35 };
  if (melon.groupType === 'lava_lake' && melon.groupIndex != null) {
    burstOpts.lavaLakeIndex = melon.groupIndex;
  }
  foodSpawnBurstRing(
    map,
    melon.x,
    melon.y,
    'watermelon_slice',
    sliceCount,
    'melon_burst_' + idx,
    nowMs,
    burstOpts
  );
  foodDeactivateEatenItem(map, melon, idx, nowMs);
}

function foodWaterFeedDropRadiusPx(ts, timeSec, drop, dropSpec, nowMs) {
  let dropR = getFoodWorldMaxRadiusPx(ts, timeSec, drop, dropSpec);
  if (drop && drop.playerSpit && !drop.landed) {
    dropR *= foodSpitVisualScale(drop, nowMs != null ? nowMs : performance.now());
  }
  return dropR;
}

function foodProcessInFlightWaterDropFeeding(map, items, timeSec, nowMs, player, povBounds) {
  const inFlight = map._foodListInFlight;
  if (!inFlight || !inFlight.length) return;
  const ts = map.tileSize;
  const dropSpec = FOOD_KINDS.water_drop;
  if (!dropSpec) return;
  const pov =
    povBounds != null ? foodExpandViewBounds(povBounds, ts, FOOD_POV_SPAWN_MARGIN_TILES) : null;
  foodGridEnsure(map);
  for (let fi = 0; fi < inFlight.length; fi++) {
    const di = inFlight[fi];
    const drop = items[di];
    if (!drop || !drop.active || drop.kind !== 'water_drop' || drop.landed) continue;
    const dropR = foodWaterFeedDropRadiusPx(ts, timeSec, drop, dropSpec, nowMs);
    if (pov && !foodItemOverlapsViewBounds(drop, dropR, pov)) continue;
    const margin = dropR + ts * 2.5;
    const gridIndices = foodQueryIndices(
      map,
      drop.x - margin,
      drop.y - margin,
      drop.x + margin,
      drop.y + margin
    );
    if (!gridIndices || !gridIndices.length) continue;
    for (let gi = 0; gi < gridIndices.length; gi++) {
      const hi = gridIndices[gi];
      if (hi === di) continue;
      const host = items[hi];
      if (!host || !host.active || !host.landed || !FOOD_WATER_FEED_KINDS.has(host.kind)) continue;
      const hostSpec = FOOD_KINDS[host.kind];
      if (!hostSpec) continue;
      const hostR = getFoodWorldMaxRadiusPx(ts, timeSec, host, hostSpec);
      if (pov && !foodItemOverlapsViewBounds(host, hostR, pov)) continue;
      if (!foodCirclesOverlap(drop.x, drop.y, dropR, host.x, host.y, hostR)) continue;
      if (foodApplyWaterDropFeedToHost(map, items, di, hi, ts, timeSec, nowMs, player)) break;
    }
  }
}

function foodProcessNaturalLandedWaterDropFeedingInPov(map, items, timeSec, nowMs, player, povBounds) {
  if (!items || !items.length || povBounds == null) return;
  if (map._foodNaturalWaterFeedNextMs != null && nowMs < map._foodNaturalWaterFeedNextMs) return;
  map._foodNaturalWaterFeedNextMs = nowMs + FOOD_NATURAL_WATER_FEED_POLL_MS;
  const ts = map.tileSize;
  const dropSpec = FOOD_KINDS.water_drop;
  if (!dropSpec) return;
  const pov = foodExpandViewBounds(povBounds, ts, FOOD_POV_SPAWN_MARGIN_TILES);
  foodGridEnsure(map);
  const indices = foodQueryIndices(map, pov.left, pov.top, pov.right, pov.bottom);
  if (!indices || !indices.length) return;
  const drops = [];
  const hosts = [];
  for (let gi = 0; gi < indices.length; gi++) {
    const idx = indices[gi];
    const f = items[idx];
    if (!f || !f.active || !f.landed) continue;
    if (f.kind === 'water_drop' && foodIsWaterFeedLandedDrop(f)) {
      drops.push(idx);
    } else if (FOOD_WATER_FEED_KINDS.has(f.kind)) {
      hosts.push(idx);
    }
  }
  if (!drops.length || !hosts.length) return;
  for (let di = 0; di < drops.length; di++) {
    const dropIdx = drops[di];
    const drop = items[dropIdx];
    if (!drop || !drop.active || !foodIsWaterFeedLandedDrop(drop)) continue;
    const dropR = foodWaterFeedDropRadiusPx(ts, timeSec, drop, dropSpec, nowMs);
    for (let hi = 0; hi < hosts.length; hi++) {
      const hostIdx = hosts[hi];
      const host = items[hostIdx];
      if (!host || !host.active || !host.landed || !FOOD_WATER_FEED_KINDS.has(host.kind)) continue;
      const hostSpec = FOOD_KINDS[host.kind];
      if (!hostSpec) continue;
      const hostR = getFoodWorldMaxRadiusPx(ts, timeSec, host, hostSpec);
      if (!foodCirclesOverlap(drop.x, drop.y, dropR, host.x, host.y, hostR)) continue;
      if (foodApplyWaterDropFeedToHost(map, items, dropIdx, hostIdx, ts, timeSec, nowMs, player)) {
        break;
      }
    }
  }
}

function foodProcessWaterDropFeeding(map, items, timeSec, nowMs, player, povBounds) {
  if (!items || !items.length) return;
  foodProcessInFlightWaterDropFeeding(map, items, timeSec, nowMs, player, povBounds);
  foodProcessNaturalLandedWaterDropFeedingInPov(map, items, timeSec, nowMs, player, povBounds);
}

function foodItemRespawnDelayMs(f, spec) {
  if (f.respawnMs != null) return f.respawnMs;
  if (
    f.groupType === 'water_spot' ||
    f.groupType === 'berry_spawner' ||
    f.groupType === 'plankton_spawner'
  ) {
    return WATER_PELLET_REGEN_DELAY_MS;
  }
  return spec && spec.respawnMs != null ? spec.respawnMs : 8000;
}

function foodIsSpawnerItem(f) {
  return (
    f.groupType === 'water_spot' || f.groupType === 'berry_spawner' || f.groupType === 'plankton_spawner'
  );
}

function foodLandBerryBushes(map) {
  return (map.berryBushes || []).filter((b) => map.getBaseBiome(b.cx, b.cy) === BIOMES.LAND);
}

function foodArcticBerryBushes(map) {
  return (map.berryBushes || []).filter((b) => map.getBaseBiome(b.cx, b.cy) === BIOMES.ARCTIC);
}

const FOOD_ARCTIC_BUSH_KIND_WEIGHTS = [
  { kind: 'arctic_nut', w: 0.35 },
  { kind: 'arctic_pear', w: 0.3 },
  { kind: 'arctic_cloudberry', w: 0.175 },
  { kind: 'arctic_blackberry', w: 0.175 }
];

function foodPickArcticBushKind(rng) {
  return foodPickWeightedKind(FOOD_ARCTIC_BUSH_KIND_WEIGHTS.map((p) => ({ kind: p.kind, w: p.w })));
}

function foodPearBushCount(rng) {
  return pickCountWeighted(rng, [
    { n: 6, w: 0.12 },
    { n: 7, w: 0.28 },
    { n: 8, w: 0.3 },
    { n: 9, w: 0.22 },
    { n: 10, w: 0.08 }
  ]);
}

function foodArcticBushFoodCount(kind, rng) {
  if (kind === 'arctic_cloudberry') {
    return pickCountWeighted(rng, [
      { n: 9, w: 0.25 },
      { n: 10, w: 0.28 },
      { n: 11, w: 0.24 },
      { n: 12, w: 0.14 },
      { n: 13, w: 0.09 }
    ]);
  }
  if (kind === 'arctic_blackberry') {
    return pickCountWeighted(rng, [
      { n: 5, w: 0.28 },
      { n: 6, w: 0.26 },
      { n: 7, w: 0.24 },
      { n: 8, w: 0.12 },
      { n: 9, w: 0.1 }
    ]);
  }
  return foodPearBushCount(rng);
}

function foodPickLavaLakeKind(rng) {
  const pairs = LAVA_LAKE_FOOD_KIND_WEIGHTS.map((p) => ({ kind: p.kind, w: p.w }));
  const rngFn = rng || Math.random;
  let t = 0;
  for (let i = 0; i < pairs.length; i++) t += pairs[i].w;
  let roll = rngFn() * t;
  for (let i = 0; i < pairs.length; i++) {
    roll -= pairs[i].w;
    if (roll <= 0) return pairs[i].kind;
  }
  return pairs[pairs.length - 1].kind;
}

function foodLavaLakeFoodRespawnMs(rng) {
  const rngFn = rng || Math.random;
  return (
    LAVA_LAKE_FOOD_REGEN_MIN_MS +
    Math.floor(rngFn() * (LAVA_LAKE_FOOD_REGEN_MAX_MS - LAVA_LAKE_FOOD_REGEN_MIN_MS))
  );
}

function foodPointInLavaLake(lake, x, y, insetPx) {
  const ts = TILE_SIZE;
  const inset = insetPx || 0;
  const mainR = (lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2)) - inset;
  if (mainR > 0 && Math.hypot(x - lake.x, y - lake.y) < mainR) return true;
  if (lake.innerCircles) {
    for (let i = 0; i < lake.innerCircles.length; i++) {
      const c = lake.innerCircles[i];
      if (Math.hypot(x - c.x, y - c.y) < c.w / 2 - inset) return true;
    }
  }
  return false;
}

function foodTooCloseToLavaLakeFood(items, x, y, lakeIndex, minSepPx) {
  const minD2 = minSepPx * minSepPx;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !f.landed) continue;
    if (f.groupType !== 'lava_lake' || f.groupIndex !== lakeIndex) continue;
    const dx = f.x - x;
    const dy = f.y - y;
    if (dx * dx + dy * dy < minD2) return true;
  }
  return false;
}

function foodPickLavaLakeScatterPoint(map, lake, lakeIndex, items, excludeItem, rng) {
  if (!lake) return null;
  const ts = map.tileSize;
  const kind = excludeItem && excludeItem.kind ? excludeItem.kind : 'watermelon';
  const foodR = foodKindRadiusPx(map, kind);
  const inset = foodR + ts * 0.12;
  const mainR = (lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2)) - inset;
  const minSepPx = LAVA_LAKE_FOOD_MIN_SEP_TILES * ts;
  const rngFn = rng || Math.random;
  for (let att = 0; att < 96; att++) {
    let x;
    let y;
    const useInner = lake.innerCircles && lake.innerCircles.length && rngFn() < 0.12;
    if (useInner) {
      const c = lake.innerCircles[Math.floor(rngFn() * lake.innerCircles.length)];
      const cr = c.w / 2 - inset;
      if (cr <= minSepPx * 0.5) continue;
      const a = rngFn() * Math.PI * 2;
      const d = cr * (0.55 + 0.45 * rngFn());
      x = c.x + Math.cos(a) * d;
      y = c.y + Math.sin(a) * d;
    } else {
      if (mainR <= minSepPx * 0.5) continue;
      const a = rngFn() * Math.PI * 2;
      const d = mainR * (0.45 + 0.55 * Math.sqrt(rngFn()));
      x = lake.x + Math.cos(a) * d;
      y = lake.y + Math.sin(a) * d;
    }
    if (!foodPointInLavaLake(lake, x, y, inset)) continue;
    if (foodPointBlocked(map, x, y, foodR, { allowLavaLake: true, lavaLakeIndex: lakeIndex })) continue;
    if (foodTooCloseToLavaLakeFood(items, x, y, lakeIndex, minSepPx)) continue;
    return { x, y };
  }
  return null;
}

function foodLavaLakeVisible(map, vb, li) {
  if (vb == null) return true;
  const lake = map.lavaLakes[li];
  if (!lake) return false;
  const ts = map.tileSize;
  const r = lake.boundaryRadius ?? lake.w / 2 + ts * 0.2;
  return (
    lake.x + r >= vb.left && lake.x - r <= vb.right && lake.y + r >= vb.top && lake.y - r <= vb.bottom
  );
}

function foodLavaLakeDiameterTiles(lake, ts) {
  const w = lake.w || lake.h || ts * 7;
  return w / ts;
}

/** Smaller lava lakes hold fewer watermelons than large ones (lakes are ~5–9 tiles wide). */
function foodLavaLakeFoodCap(lake, ts, rng) {
  const diam = foodLavaLakeDiameterTiles(lake, ts);
  if (diam <= 6) return 2 + Math.floor(rng() * 2);
  if (diam <= 7) return 3 + Math.floor(rng() * 2);
  return 5 + Math.floor(rng() * 4);
}

function placeLavaLakeFood(map, items, rng) {
  const lavaLakeFoodMax = [];
  const lakes = map.lavaLakes || [];
  const ts = map.tileSize;
  for (let li = 0; li < lakes.length; li++) {
    const lake = lakes[li];
    const max = foodLavaLakeFoodCap(lake, ts, rng);
    lavaLakeFoodMax.push(max);
    for (let k = 0; k < max; k++) {
      const kind = foodPickLavaLakeKind(rng);
      for (let att = 0; att < 96; att++) {
        const pt = foodPickLavaLakeScatterPoint(map, lake, li, items, { kind }, rng);
        if (!pt) continue;
        items.push(
          foodMakeItem(kind, pt.x, pt.y, {
            groupType: 'lava_lake',
            groupIndex: li,
            groupId: 'lava_' + li + '_' + k,
            respawnMs: foodLavaLakeFoodRespawnMs(rng)
          })
        );
        break;
      }
    }
  }
  return lavaLakeFoodMax;
}

/** Place lava-lake food at init when a cached layout has none (volcano ring sits inside volcano_tile1). */
function foodEnsureLavaLakeFoodAtInit(map) {
  const lakes = map.lavaLakes || [];
  if (!lakes.length) return;
  const items = map.foodItems || [];
  for (let i = 0; i < items.length; i++) {
    if (foodIsLavaLakeItem(items[i])) return;
  }
  const rng = seededRandom(99107);
  const maxArr = placeLavaLakeFood(map, items, rng);
  map._foodLavaLakeMax = maxArr;
}

function foodIsBushFoodItem(f) {
  const gid = String(f.groupId || '');
  if (gid.indexOf('abush_') === 0) {
    return (
      f.kind === 'arctic_nut' ||
      f.kind === 'arctic_pear' ||
      f.kind === 'arctic_cloudberry' ||
      f.kind === 'arctic_blackberry'
    );
  }
  return (f.kind === 'blackberry' || f.kind === 'pear') && gid.indexOf('bush_') === 0;
}

function foodIsFruitTreeItem(f) {
  return (
    f &&
    (f.kind === 'banana' || f.kind === 'coconut') &&
    f.groupId &&
    String(f.groupId).indexOf('ftree_') === 0
  );
}

/** Still on the fruit-tree hill disk (not the transparent bush): tree draw layer + no hill eject. */
function foodFruitDrawsOnTreeLayer(f) {
  return !!(f && !f.offTree && foodIsFruitTreeItem(f));
}

/** Thrown / ground fruit — always drawn in the main food pass (not the tree layer only). */
function foodDrawsInMainFoodPass(f) {
  if (!f || !f.active) return false;
  if (f.playerSpit) return true;
  if (f.gorillaThrow) return false;
  if ((f.kind === 'banana' || f.kind === 'coconut') && f.offTree) return true;
  return !foodFruitDrawsOnTreeLayer(f);
}

function foodFruitTreeHill(map, f) {
  if (!map || !foodIsFruitTreeItem(f) || !map.hills) return null;
  const m = /^ftree_(\d+)$/.exec(String(f.groupId || ''));
  if (!m) return null;
  return map.hills[+m[1]] || null;
}

/**
 * Still on the tree while any of the fruit collider overlaps the hill disk.
 * Bush overlay does not count; fully clear of the hill → off-tree.
 */
function foodFruitColliderOverlapsFruitTreeHill(map, f) {
  const hill = foodFruitTreeHill(map, f);
  if (!hill) return false;
  const ts = map.tileSize || TILE_SIZE;
  const foodR = foodGetCollisionCircle(map, f, ts).r;
  return Math.hypot(f.x - hill.x, f.y - hill.y) < hill.radius + foodR;
}

/** Fully clear of the hill collider: keep the tree slot for respawn, but behave as loose food. */
function foodDetachFruitFromTree(map, f) {
  if (!f || f.offTree || !f.active || !f.landed || f.mouthPull) return false;
  if (!foodFruitDrawsOnTreeLayer(f)) return false;
  if (foodFruitColliderOverlapsFruitTreeHill(map, f)) return false;
  f.offTree = true;
  return true;
}

function foodDetachFruitOffTreeInView(map, items, viewBounds) {
  if (!map || !items || !items.length) return;
  if (viewBounds) {
    const indices = foodQueryIndices(
      map,
      viewBounds.left,
      viewBounds.top,
      viewBounds.right,
      viewBounds.bottom
    );
    if (!indices) return;
    for (let i = 0; i < indices.length; i++) foodDetachFruitFromTree(map, items[indices[i]]);
    return;
  }
  for (let i = 0; i < items.length; i++) foodDetachFruitFromTree(map, items[i]);
}

function foodIsLavaLakeItem(f) {
  return f && f.groupType === 'lava_lake';
}

function foodIsSourceAttachedItem(f) {
  return (
    foodIsSpawnerItem(f) || foodIsBushFoodItem(f) || foodIsFruitTreeItem(f) || foodIsLavaLakeItem(f)
  );
}

function foodSourceRegenKey(f) {
  if (foodIsSpawnerItem(f) || foodIsLavaLakeItem(f)) return f.groupType + ':' + f.groupIndex;
  if (foodIsFruitTreeItem(f) || foodIsBushFoodItem(f)) return String(f.groupId);
  return null;
}

function foodSourceRegenPendingCount(map, key) {
  const slot = map._foodSourceRegenQueues && map._foodSourceRegenQueues[key];
  return slot && slot.queue ? slot.queue.length : 0;
}

function foodDynamicGroupCapacityUsed(map, items, groupType, groupIndex) {
  return (
    countFoodForDynamicGroup(items, groupType, groupIndex, map) +
    foodSourceRegenPendingCount(map, foodDynamicGroupCacheKey(groupType, groupIndex))
  );
}

function foodSourceCenter(map, f) {
  if (f.groupType === 'water_spot') {
    const ws = map.waterSpots[f.groupIndex];
    if (!ws) return null;
    return { x: ws.x, y: ws.y };
  }
  if (f.groupType === 'berry_spawner') {
    const sp = map.berrySpawners[f.groupIndex];
    if (!sp) return null;
    return { x: sp.cx, y: sp.cy };
  }
  if (f.groupType === 'plankton_spawner') {
    const sp = map.planktonSpawners[f.groupIndex];
    if (!sp) return null;
    return { x: sp.cx, y: sp.cy };
  }
  if (f.groupType === 'lava_lake') {
    const lake = map.lavaLakes[f.groupIndex];
    if (!lake) return null;
    return { x: lake.x, y: lake.y };
  }
  if (foodIsFruitTreeItem(f)) {
    const m = /^ftree_(\d+)$/.exec(String(f.groupId || ''));
    const hill = m ? map.hills[+m[1]] : null;
    if (!hill) return null;
    return { x: hill.x, y: hill.y };
  }
  if (foodIsBushFoodItem(f)) {
    const gid = String(f.groupId || '');
    const mLand = /^bush_(\d+)$/.exec(gid);
    if (mLand) {
      const bush = foodLandBerryBushes(map)[+mLand[1]];
      if (!bush) return null;
      return { x: bush.cx, y: bush.cy };
    }
    const mAr = /^abush_(\d+)$/.exec(gid);
    if (mAr) {
      const bush = foodArcticBerryBushes(map)[+mAr[1]];
      if (!bush) return null;
      return { x: bush.cx, y: bush.cy };
    }
    return null;
  }
  return null;
}

function foodRespawnRingTarget(map, f) {
  const homeX = f.homeX != null ? f.homeX : f.x;
  const homeY = f.homeY != null ? f.homeY : f.y;
  if (f.groupType === 'water_spot') {
    const ws = map.waterSpots[f.groupIndex];
    if (!ws) return null;
    return { targetX: homeX, targetY: homeY, fromX: ws.x, fromY: ws.y };
  }
  if (f.groupType === 'berry_spawner' || f.groupType === 'plankton_spawner') {
    const sp =
      f.groupType === 'berry_spawner'
        ? map.berrySpawners[f.groupIndex]
        : map.planktonSpawners[f.groupIndex];
    if (!sp) return null;
    return { targetX: homeX, targetY: homeY, fromX: sp.cx, fromY: sp.cy };
  }
  if (foodIsFruitTreeItem(f)) {
    const center = foodSourceCenter(map, f);
    if (!center) return null;
    let targetX = homeX;
    let targetY = homeY;
    const ts = map.tileSize || TILE_SIZE;
    if (Math.hypot(homeX - center.x, homeY - center.y) < ts * 0.45) {
      const m = /^ftree_(\d+)$/.exec(String(f.groupId || ''));
      const hill = m ? map.hills[+m[1]] : null;
      if (hill) {
        const ringR = hill.radius - TILE_SIZE * 0.5;
        const foodR = foodKindRadiusPx(map, f.kind);
        for (let att = 0; att < 24; att++) {
          const a = Math.random() * Math.PI * 2;
          const rr = ringR + (Math.random() - 0.5) * TILE_SIZE * 0.15;
          const x = center.x + Math.cos(a) * rr;
          const y = center.y + Math.sin(a) * rr;
          if (fruitRingPointOnRock(map, hill, x, y, foodR)) continue;
          targetX = x;
          targetY = y;
          break;
        }
      }
    }
    return { targetX, targetY, fromX: center.x, fromY: center.y };
  }
  if (foodIsBushFoodItem(f)) {
    const center = foodSourceCenter(map, f);
    if (!center) return null;
    return { targetX: homeX, targetY: homeY, fromX: center.x, fromY: center.y };
  }
  if (foodIsLavaLakeItem(f)) {
    const pos = foodPickLavaLakeScatterPoint(map, map.lavaLakes[f.groupIndex], f.groupIndex, map.foodItems, f);
    if (!pos) return null;
    return { targetX: pos.x, targetY: pos.y, fromX: pos.x, fromY: pos.y };
  }
  return null;
}

function foodSourceRegenVisible(map, f, viewBounds) {
  if (foodIsFruitTreeItem(f)) return true;
  if (viewBounds == null) return true;
  if (foodIsLavaLakeItem(f)) return foodLavaLakeVisible(map, viewBounds, f.groupIndex);
  if (foodIsSpawnerItem(f)) {
    if (f.groupType === 'water_spot') {
      const ws = map.waterSpots[f.groupIndex];
      return ws && waterSpotCenterInViewBounds(ws, viewBounds);
    }
    const sp =
      f.groupType === 'berry_spawner'
        ? map.berrySpawners[f.groupIndex]
        : map.planktonSpawners[f.groupIndex];
    return sp && planktonSpawnerCenterInViewBounds(sp, viewBounds);
  }
  const center = foodSourceCenter(map, f);
  if (!center) return false;
  const x = center.x;
  const y = center.y;
  return x >= viewBounds.left && x <= viewBounds.right && y >= viewBounds.top && y <= viewBounds.bottom;
}

function foodKindRadiusPx(map, kind) {
  const spec = FOOD_KINDS[kind];
  if (!spec) return TILE_SIZE * 0.25;
  const ts = map.tileSize;
  if (spec.unit === 'px') return spec.minSize / 2;
  if (foodHasTileAspect(spec)) {
    return (Math.max(spec.minWidthTiles, spec.minHeightTiles) / 2) * ts;
  }
  const d = spec.maxSize != null ? spec.maxSize : spec.minSize;
  return (d / 2) * ts;
}

function foodIsIslandItem(f) {
  return !!(f.islandFood || (f.groupId && String(f.groupId).indexOf('isl_') === 0));
}

function foodIsMudCarrotItem(f) {
  return f.kind === 'carrot' && f.mudIndex != null;
}

function foodIsMudMushroomItem(f) {
  const gid = String(f.groupId || '');
  return gid.indexOf('mud_mush_') === 0;
}

function foodParseMudMushGroupId(groupId) {
  const m = /^mud_mush_(\d+)_/.exec(String(groupId || ''));
  return m ? +m[1] : null;
}

function foodParseIslandGroupId(groupId) {
  const m = /^isl_(\d+)_(\d+)$/.exec(String(groupId || ''));
  if (!m) return null;
  return { lakeIndex: +m[1], islandIndex: +m[2] };
}

function countActiveMudCarrots(items, mudIndex) {
  let n = 0;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (f.active && f.landed && f.kind === 'carrot' && f.mudIndex === mudIndex) n++;
  }
  return n;
}

function foodCarrotTooCloseInMud(items, mudIndex, x, y, minSepPx) {
  const minD2 = minSepPx * minSepPx;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !f.landed || f.kind !== 'carrot' || f.mudIndex !== mudIndex) continue;
    const dx = f.x - x;
    const dy = f.y - y;
    if (dx * dx + dy * dy < minD2) return true;
  }
  return false;
}

function foodTooCloseToActiveFood(items, x, y, minSepPx) {
  const minD2 = minSepPx * minSepPx;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !f.landed) continue;
    const dx = f.x - x;
    const dy = f.y - y;
    if (dx * dx + dy * dy < minD2) return true;
  }
  return false;
}

function foodExpandViewBounds(vb, ts, marginTiles) {
  if (vb == null) return vb;
  const m = marginTiles * ts;
  return {
    left: vb.left - m,
    right: vb.right + m,
    top: vb.top - m,
    bottom: vb.bottom + m
  };
}

/** Upper / lower river strip Y ranges (world px) — cheap reject before isInRiver / getBiome. */
function foodRiverBandYRanges(map) {
  const ts = map.tileSize;
  const h = MAP_CONFIG.riverImgH;
  const upperTy = map.tilesH - 1 - MAP_CONFIG.upperRiverOffset - FOOD_RIVER_TY_SHIFT;
  const lowerTy = map.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + FOOD_RIVER_TY_SHIFT;
  const upperY = upperTy * ts;
  const lowerY = lowerTy * ts;
  const pad = ts * 0.5;
  return [
    { top: upperY - pad, bottom: upperY + h + pad },
    { top: lowerY - pad, bottom: lowerY + h + pad }
  ];
}

function foodRiverBandsOverlapView(map, vb) {
  if (!vb) return true;
  const bands = foodRiverBandYRanges(map);
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    if (b.bottom >= vb.top && b.top <= vb.bottom) return true;
  }
  return false;
}

function foodPointInRiverBandY(map, y) {
  const bands = foodRiverBandYRanges(map);
  for (let i = 0; i < bands.length; i++) {
    if (y >= bands[i].top && y <= bands[i].bottom) return true;
  }
  return false;
}

function foodRiverDriftSimBounds(vb, ts) {
  if (!vb) return null;
  return foodExpandViewBounds(vb, ts, 10);
}

function moveMushroomBushBy(mb, dx, dy, map) {
  mb.x += dx;
  mb.y += dy;
  if (mb.bush) {
    mb.bush.cx += dx;
    mb.bush.cy += dy;
  }
  if (map && mb._spatialIdx != null) {
    foodMushroomBushNoteMoved(map, mb._spatialIdx, mb);
  }
}

function foodIsRiverStreamItem(f) {
  return !!(f && f.riverStream);
}

function foodGetRiverStreamBands(map) {
  const ts = map.tileSize;
  if (typeof riverClipBoundsPx !== 'function') return [];
  const rc = riverClipBoundsPx(ts);
  const RIVER_IMG_H = MAP_CONFIG.riverImgH;
  const UPPER_TY = map.tilesH - 1 - MAP_CONFIG.upperRiverOffset - FOOD_RIVER_TY_SHIFT;
  const LOWER_TY = map.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + FOOD_RIVER_TY_SHIFT;
  const riverYUpper = UPPER_TY * ts;
  const riverYLower = LOWER_TY * ts;
  const channelTop = RIVER_IMG_H * 0.1;
  const channelBot = RIVER_IMG_H * 0.9;
  return [
    {
      id: 'upper',
      spawnX: rc.upperLeft + RIVER_STREAM_HEAD_INSET_PX,
      endX: rc.upperRight - RIVER_STREAM_HEAD_INSET_PX,
      minY: riverYUpper + channelTop,
      maxY: riverYUpper + channelBot
    },
    {
      id: 'lower',
      spawnX: rc.lowerRight - RIVER_STREAM_HEAD_INSET_PX,
      endX: rc.lowerLeft + RIVER_STREAM_HEAD_INSET_PX,
      minY: riverYLower + channelTop,
      maxY: riverYLower + channelBot
    }
  ];
}

function foodRiverPointIsWater(map, x, y) {
  if (map.isInRiver(x, y)) return true;
  if (typeof map.mudPointInRiverWaterZone === 'function') return map.mudPointInRiverWaterZone(x, y);
  return false;
}

function foodPickRiverStreamSpawnPoint(map, band) {
  const minX = Math.min(band.spawnX, band.endX);
  const maxX = Math.max(band.spawnX, band.endX);
  for (let att = 0; att < 48; att++) {
    const x = minX + Math.random() * (maxX - minX);
    const y = band.minY + Math.random() * (band.maxY - band.minY);
    if (foodRiverPointIsWater(map, x, y)) return { x, y };
  }
  return { x: band.spawnX, y: (band.minY + band.maxY) / 2 };
}

function foodRespawnRiverStreamItemAtHead(map, f, band, idx) {
  const oldX = f.x;
  const oldY = f.y;
  const kind = foodPickWeightedKind(RIVER_STREAM_KIND_WEIGHTS);
  const pt = foodPickRiverStreamSpawnPoint(map, band);
  foodReconfigureItem(f, kind, pt.x, pt.y);
  f.riverDrift = true;
  f.riverStream = band.id;
  f.groupId = 'river_stream_' + band.id;
  f.active = true;
  f.landed = true;
  f.spawnStartMs = null;
  if (idx != null && map._foodSpatial) foodGridUpdateItemPosition(map, idx, oldX, oldY);
}

function foodRiverStreamBandById(map, streamId) {
  const bands = foodGetRiverStreamBands(map);
  for (let bi = 0; bi < bands.length; bi++) {
    if (bands[bi].id === streamId) return bands[bi];
  }
  return null;
}

function foodSpawnRiverStreamItem(map, items, band) {
  const kind = foodPickWeightedKind(RIVER_STREAM_KIND_WEIGHTS);
  const pt = foodPickRiverStreamSpawnPoint(map, band);
  const item = foodMakeItem(kind, pt.x, pt.y, {
    riverDrift: true,
    riverStream: band.id,
    groupId: 'river_stream_' + band.id
  });
  items.push(item);
  const idx = items.length - 1;
  foodRegisterRiverStream(map, idx);
  if (item.landed) foodGridAddItem(map, idx);
  return item;
}

function foodRiverStreamNeedsReset(map, f, band) {
  if (band.id === 'upper' && f.x >= band.endX) return true;
  if (band.id === 'lower' && f.x <= band.endX) return true;
  return false;
}

function foodBeachRiverStreamItem(map, items, f, band, itemIdx) {
  if (itemIdx != null && itemIdx >= 0) foodUnregisterRiverStream(map, itemIdx);
  f.riverStream = null;
  f.riverDrift = false;
  if (f.groupId && String(f.groupId).indexOf('river_stream_') === 0) f.groupId = null;
  f.vx = 0;
  f.vy = 0;
  if (band) foodSpawnRiverStreamItem(map, items, band);
}

function foodBeginRiverMouthBeach(map, items, f, band, itemIdx, nowMs) {
  if (itemIdx != null && itemIdx >= 0) foodUnregisterRiverStream(map, itemIdx);
  f.riverStream = null;
  f.riverDrift = false;
  f.vx = 0;
  f.vy = 0;
  f._riverMouthPendingDespawn = true;
  f._riverMouthDespawnAtMs = nowMs + RIVER_MOUTH_BEACH_DESPAWN_MS;
  if (band) foodSpawnRiverStreamItem(map, items, band);
}

function foodProcessRiverMouthDespawns(map, items, nowMs) {
  if (!items || !items.length) return;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f || !f.active || !f._riverMouthPendingDespawn) continue;
    if (nowMs < f._riverMouthDespawnAtMs) continue;
    f.active = false;
    foodGridRemoveItem(map, i);
  }
}

function foodProcessRiverStreamLoop(map, items, nowMs) {
  const streamList = map._foodListRiverStream;
  if (!streamList || !streamList.length) return;
  const t = nowMs != null ? nowMs : performance.now();
  const bands = foodGetRiverStreamBands(map);
  if (!bands.length) return;
  const bandById = Object.create(null);
  for (let bi = 0; bi < bands.length; bi++) bandById[bands[bi].id] = bands[bi];
  for (let si = 0; si < streamList.length; si++) {
    const i = streamList[si];
    const f = items[i];
    if (!f || !f.active || !f.riverStream) continue;
    const band = bandById[f.riverStream];
    if (!band) continue;
    if (!foodRiverPointIsWater(map, f.x, f.y)) {
      foodBeachRiverStreamItem(map, items, f, band, i);
      continue;
    }
    if (foodRiverStreamNeedsReset(map, f, band)) {
      foodBeginRiverMouthBeach(map, items, f, band, i, t);
    }
  }
}

function foodInitRiverStreams(map, items) {
  const bands = foodGetRiverStreamBands(map);
  for (let bi = 0; bi < bands.length; bi++) {
    const band = bands[bi];
    const target = RIVER_STREAM_MAX_PER_RIVER;
    for (let n = 0; n < target; n++) {
      const pt = foodPickRiverStreamSpawnPoint(map, band);
      const kind = foodPickWeightedKind(RIVER_STREAM_KIND_WEIGHTS);
      const idx = items.length;
      items.push(
        foodMakeItem(kind, pt.x, pt.y, {
          riverDrift: true,
          riverStream: band.id,
          groupId: 'river_stream_' + band.id
        })
      );
      foodRegisterRiverStream(map, idx);
    }
  }
}

const RIVER_DRIFT_FOOD_KINDS = new Set([
  'mushroom_brown',
  'mushroom_red',
  'seaweed',
  'kelp',
  'starfish',
  'clam'
]);

function foodIsRiverDriftItem(f) {
  return f && f.riverDrift && RIVER_DRIFT_FOOD_KINDS.has(f.kind) && !f.riverStream;
}

function foodIsRiverMushroomItem(f) {
  return foodIsRiverDriftItem(f);
}

function foodIsRiverMushroomInOcean(map, x, y) {
  return typeof map.getBaseBiome === 'function' && map.getBaseBiome(x, y) === BIOMES.OCEAN;
}

function countRiverMushroomsInOcean(map, items) {
  let n = 0;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !foodIsRiverMushroomItem(f)) continue;
    if (!foodIsRiverMushroomInOcean(map, f.x, f.y)) continue;
    n++;
  }
  const bushes = map.mushroomBushes;
  if (bushes) {
    for (let bi = 0; bi < bushes.length; bi++) {
      const mb = bushes[bi];
      if (!mb.riverDrift) continue;
      if (!foodIsRiverMushroomInOcean(map, mb.x, mb.y)) continue;
      n++;
    }
  }
  return n;
}

function foodDespawnOneOceanRiverMushroom(map, items) {
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !foodIsRiverMushroomItem(f)) continue;
    if (!foodIsRiverMushroomInOcean(map, f.x, f.y)) continue;
    f.active = false;
    foodGridRemoveItem(map, i);
    return true;
  }
  const bushes = map.mushroomBushes;
  if (bushes) {
    for (let bi = 0; bi < bushes.length; bi++) {
      const mb = bushes[bi];
      if (!mb.riverDrift) continue;
      if (!foodIsRiverMushroomInOcean(map, mb.x, mb.y)) continue;
      bushes.splice(bi, 1);
      return true;
    }
  }
  return false;
}

function foodProcessOceanRiverMushroomDespawn(map, items, nowMs) {
  if (countRiverMushroomsInOcean(map, items) < RIVER_OCEAN_MUSHROOM_DESPAWN_AT) return false;
  if (map._foodNextOceanMushroomDespawnMs != null && nowMs < map._foodNextOceanMushroomDespawnMs) {
    return false;
  }
  if (!foodDespawnOneOceanRiverMushroom(map, items)) return false;
  map._foodNextOceanMushroomDespawnMs = nowMs + RIVER_OCEAN_MUSHROOM_DESPAWN_MS;
  return true;
}

function foodFrameMotionWithoutRiver(map, player, frameDx, frameDy, dt) {
  const dx0 = frameDx || 0;
  const dy0 = frameDy || 0;
  if (!map || !player || typeof map.getRiverCurrent !== 'function') {
    return { dx: dx0, dy: dy0, mag: Math.hypot(dx0, dy0) };
  }
  const cur = map.getRiverCurrent(player.x, player.y, false);
  const step = dt > 0 ? dt : 0;
  const dx = dx0 - (cur.vx || 0) * step;
  const dy = dy0 - (cur.vy || 0) * step;
  return { dx, dy, mag: Math.hypot(dx, dy) };
}

function foodApplyRiverDriftOnce(map, dt) {
  foodApplyRiverDrift(map, map.foodItems, map.mushroomBushes, dt, null);
}

function foodApplyCauseWaveDrift(map, waves, dt, viewBounds, hitTestFn, velocityFn) {
  if (!map || !waves || !waves.length || dt <= 0 || !hitTestFn || !velocityFn) return;
  const items = map.foodItems;
  if (!items || !items.length) return;
  const ts = map.tileSize || TILE_SIZE;
  const simVb = viewBounds ? foodRiverDriftSimBounds(viewBounds, ts) : null;

  for (let wi = 0; wi < waves.length; wi++) {
    const wave = waves[wi];
    if (!wave || wave.alpha <= 0.001) continue;
    const vel = velocityFn(wave);
    if (!vel || (!(Math.abs(vel.vx) > 0) && !(Math.abs(vel.vy) > 0))) continue;

    const driftOne = function (idx) {
      const f = items[idx];
      if (!f || !f.active || !f.landed) return;
      if (foodFruitDrawsOnTreeLayer(f)) return;
      if (simVb && !foodItemInViewBounds(f, 0, simVb)) return;
      const driftR = foodGetCollisionCircle(map, f, ts).r;
      if (!hitTestFn(wave, f.x, f.y, driftR)) return;
      const oldX = f.x;
      const oldY = f.y;
      f.x += vel.vx * dt;
      f.y += vel.vy * dt;
      foodSlideItemOnHills(map, f, oldX, oldY, driftR);
      if (!foodIsFruitTreeItem(f)) {
        if (f.homeX != null) {
          f.homeX += vel.vx * dt;
          f.homeY += vel.vy * dt;
        }
        if (f.targetX != null) {
          f.targetX += vel.vx * dt;
          f.targetY += vel.vy * dt;
        }
        if (f.fromX != null) {
          f.fromX += vel.vx * dt;
          f.fromY += vel.vy * dt;
        }
      }
      foodGridUpdateItemPosition(map, idx, oldX, oldY);
    };

    if (simVb) {
      const near = foodQueryIndices(map, simVb.left, simVb.top, simVb.right, simVb.bottom);
      if (near) {
        for (let qi = 0; qi < near.length; qi++) driftOne(near[qi]);
      }
    } else {
      for (let i = 0; i < items.length; i++) driftOne(i);
    }
  }
}

function foodApplyRiverDrift(map, items, mushroomBushes, dt, viewBounds) {
  if (dt <= 0 || typeof map.getRiverCurrent !== 'function') return;
  if (!map._foodRiverDriftListsInit) {
    foodRebuildActiveItemLists(map, items);
    map._foodRiverDriftListsInit = true;
  }
  const simVb = viewBounds ? foodRiverDriftSimBounds(viewBounds, map.tileSize) : null;
  if (simVb && !foodRiverBandsOverlapView(map, simVb)) return;

  const ts = map.tileSize || TILE_SIZE;
  const driftList = map._foodListRiverDrift;
  if (driftList && driftList.length) {
    for (let di = 0; di < driftList.length; di++) {
      const i = driftList[di];
      const f = items[i];
      if (!f || !f.active || !f.landed) continue;
      if (foodFruitDrawsOnTreeLayer(f)) continue;
      if (simVb && !foodItemInViewBounds(f, 0, simVb)) continue;
      if (!foodPointInRiverBandY(map, f.y) && !map.isInRiver(f.x, f.y)) continue;
      const cur = map.getRiverCurrent(f.x, f.y, false);
      if (cur.vx === 0 && cur.vy === 0) continue;
      const oldX = f.x;
      const oldY = f.y;
      f.x += cur.vx * dt;
      f.y += cur.vy * dt;
      const driftR = foodGetCollisionCircle(map, f, ts).r;
      foodSlideItemOnHills(map, f, oldX, oldY, driftR);
      if (!foodIsFruitTreeItem(f)) {
        if (f.homeX != null) {
          f.homeX += cur.vx * dt;
          f.homeY += cur.vy * dt;
        }
        if (f.targetX != null) {
          f.targetX += cur.vx * dt;
          f.targetY += cur.vy * dt;
        }
        if (f.fromX != null) {
          f.fromX += cur.vx * dt;
          f.fromY += cur.vy * dt;
        }
      }
      foodGridUpdateItemPosition(map, i, oldX, oldY);
    }
  }

  const bushes = mushroomBushes || map.mushroomBushes;
  if (bushes && bushes.length) {
    if (simVb) {
      const bushIdx = foodQueryMushroomBushIndices(map, simVb.left, simVb.top, simVb.right, simVb.bottom);
      for (let bi = 0; bi < bushIdx.length; bi++) {
        const mb = bushes[bushIdx[bi]];
        if (!mb) continue;
        if (!mb.riverDrift && !foodPointInRiverBandY(map, mb.y)) continue;
        if (!mb.riverDrift && !map.isInRiver(mb.x, mb.y)) continue;
        const cur = map.getRiverCurrent(mb.x, mb.y, false);
        if (cur.vx === 0 && cur.vy === 0) continue;
        moveMushroomBushBy(mb, cur.vx * dt, cur.vy * dt, map);
      }
    } else {
      for (let bi = 0; bi < bushes.length; bi++) {
        const mb = bushes[bi];
        if (!mb.riverDrift && !foodPointInRiverBandY(map, mb.y)) continue;
        if (!mb.riverDrift && !map.isInRiver(mb.x, mb.y)) continue;
        const cur = map.getRiverCurrent(mb.x, mb.y, false);
        if (cur.vx === 0 && cur.vy === 0) continue;
        moveMushroomBushBy(mb, cur.vx * dt, cur.vy * dt, map);
      }
    }
  }

  if (items && items.length) {
    const driftDestructible = function (idx) {
      const f = items[idx];
      if (!f || !f.active || !f.landed || !foodIsDestructibleFoodKind(f.kind)) return;
      if (simVb && !foodItemInViewBounds(f, 0, simVb)) return;
      if (!foodPointInRiverBandY(map, f.y)) return;
      if (!map.isInRiver(f.x, f.y)) return;
      const cur = map.getRiverCurrent(f.x, f.y, false);
      if (cur.vx === 0 && cur.vy === 0) return;
      const oldX = f.x;
      const oldY = f.y;
      f.x += cur.vx * dt;
      f.y += cur.vy * dt;
      const driftR = foodGetCollisionCircle(map, f, ts).r;
      foodSlideItemOnHills(map, f, oldX, oldY, driftR);
      foodGridUpdateItemPosition(map, idx, oldX, oldY);
    };
    if (simVb) {
      const near = foodQueryIndices(map, simVb.left, simVb.top, simVb.right, simVb.bottom);
      if (near) {
        for (let qi = 0; qi < near.length; qi++) driftDestructible(near[qi]);
      }
    } else {
      for (let i = 0; i < items.length; i++) driftDestructible(i);
    }

    const driftLooseFruit = function (idx) {
      const f = items[idx];
      if (!f || !f.active || !f.landed) return;
      if (f.kind !== 'banana' && f.kind !== 'coconut') return;
      if (foodFruitDrawsOnTreeLayer(f)) return;
      if (simVb && !foodItemInViewBounds(f, 0, simVb)) return;
      if (!foodPointInRiverBandY(map, f.y)) return;
      if (!map.isInRiver(f.x, f.y)) return;
      const cur = map.getRiverCurrent(f.x, f.y, false);
      if (cur.vx === 0 && cur.vy === 0) return;
      const oldX = f.x;
      const oldY = f.y;
      f.x += cur.vx * dt;
      f.y += cur.vy * dt;
      const driftR = foodGetCollisionCircle(map, f, ts).r;
      foodSlideItemOnHills(map, f, oldX, oldY, driftR);
      foodGridUpdateItemPosition(map, idx, oldX, oldY);
    };
    if (simVb) {
      const fruitNear = foodQueryIndices(map, simVb.left, simVb.top, simVb.right, simVb.bottom);
      if (fruitNear) {
        for (let qi = 0; qi < fruitNear.length; qi++) driftLooseFruit(fruitNear[qi]);
      }
    } else {
      for (let i = 0; i < items.length; i++) driftLooseFruit(i);
    }
  }
}

function foodPickWeightedKind(pairs) {
  let t = 0;
  for (let i = 0; i < pairs.length; i++) t += pairs[i].w;
  let roll = Math.random() * t;
  for (let i = 0; i < pairs.length; i++) {
    roll -= pairs[i].w;
    if (roll <= 0) return pairs[i].kind;
  }
  return pairs[pairs.length - 1].kind;
}

function foodNearBerryBush(map, x, y) {
  const ts = map.tileSize;
  const extra = FOOD_NEAR_BERRY_BUSH_TILES * ts;
  const bushes = map.berryBushes || [];
  for (let i = 0; i < bushes.length; i++) {
    const b = bushes[i];
    const ext = berryBushMaxExtentPx(b);
    if (Math.hypot(x - b.cx, y - b.cy) <= ext + extra) return true;
  }
  return false;
}

function foodNearFruitTree(map, x, y, fruitKind) {
  const ts = map.tileSize;
  const extra = FOOD_NEAR_FRUIT_TREE_TILES * ts;
  const trees = map.fruitTrees || [];
  for (let i = 0; i < trees.length; i++) {
    const tree = trees[i];
    if (fruitKind && tree.fruitKind !== fruitKind) continue;
    const hill = map.hills[tree.hillIndex];
    if (!hill) continue;
    const reach = hill.radius + ts * 0.75 + extra;
    if (Math.hypot(x - hill.x, y - hill.y) <= reach) return true;
  }
  return false;
}

function foodPickPovSpawnPoint(vb, playerX, playerY, ts, map) {
  const spawnVb = foodExpandViewBounds(vb, ts, FOOD_POV_SPAWN_MARGIN_TILES) || vb;
  const inOcean =
    map && playerX != null && playerY != null && map.getBaseBiome(playerX, playerY) === BIOMES.OCEAN;
  if (inOcean) {
    if (Math.random() < 0.38) {
      const spread = ts * 4.5;
      let x = playerX + (Math.random() - 0.5) * spread * 2;
      let y = playerY + (Math.random() - 0.5) * spread * 2;
      x = Math.max(spawnVb.left, Math.min(spawnVb.right, x));
      y = Math.max(spawnVb.top, Math.min(spawnVb.bottom, y));
      return { x, y };
    }
    const biased = foodPickOceanPointInRect(map, Math.random, spawnVb, FOOD_OCEAN_SCATTER_MIN_DEPTH, 1.05);
    if (biased) return biased;
  } else if (playerX != null && playerY != null && Math.random() < 0.7) {
    const spread = ts * 5;
    let x = playerX + (Math.random() - 0.5) * spread * 2;
    let y = playerY + (Math.random() - 0.5) * spread * 2;
    x = Math.max(spawnVb.left, Math.min(spawnVb.right, x));
    y = Math.max(spawnVb.top, Math.min(spawnVb.bottom, y));
    return { x, y };
  }
  return {
    x: spawnVb.left + Math.random() * (spawnVb.right - spawnVb.left),
    y: spawnVb.top + Math.random() * (spawnVb.bottom - spawnVb.top)
  };
}

function foodPickPovKindWeighted(map, x, y) {
  if (map.isOnLakeIsland(x, y)) {
    return foodPickWeightedKind([
      { kind: 'mushroom_red', w: 4 },
      { kind: 'island_blackberry', w: 5 },
      { kind: 'island_pear', w: 4 },
      { kind: 'land_berry', w: 2 }
    ]);
  }
  const biome = map.getBiome(x, y);
  if (biome === BIOMES.LAKE) return 'lilypad';
  if (biome === BIOMES.OCEAN) {
    return foodPickWeightedKind([
      { kind: 'seaweed', w: 7 },
      { kind: 'kelp', w: 4 },
      { kind: 'starfish', w: 3 },
      { kind: 'clam', w: 3 },
      { kind: 'conch', w: 2 }
    ]);
  }
  if (biome === BIOMES.MUD) {
    return foodPickWeightedKind([
      { kind: 'mushroom_brown', w: 14 },
      { kind: 'mushroom_red', w: 3 },
      { kind: 'land_berry', w: 2 },
      { kind: 'water_drop', w: 1 }
    ]);
  }
  const base = map.getBaseBiome(x, y);
  const pairs =
    base === BIOMES.ARCTIC
      ? [
          { kind: 'arctic_mushroom_brown', w: 7 },
          { kind: 'arctic_mushroom_red', w: 4 },
          { kind: 'land_berry', w: 4 },
          { kind: 'water_drop', w: 1 }
        ]
      : [
          { kind: 'mushroom_brown', w: 7 },
          { kind: 'mushroom_red', w: 4 },
          { kind: 'land_berry', w: 6 },
          { kind: 'water_drop', w: 2 }
        ];
  if (foodNearBerryBush(map, x, y)) {
    if (base === BIOMES.ARCTIC) {
      pairs.push(
        { kind: 'arctic_blackberry', w: 4 },
        { kind: 'arctic_pear', w: 4 },
        { kind: 'arctic_cloudberry', w: 3 },
        { kind: 'arctic_nut', w: 3 }
      );
    } else {
      pairs.push({ kind: 'blackberry', w: 5 }, { kind: 'pear', w: 4 });
    }
  }
  if (foodNearFruitTree(map, x, y, 'banana')) pairs.push({ kind: 'banana', w: 5 });
  if (foodNearFruitTree(map, x, y, 'coconut')) pairs.push({ kind: 'coconut', w: 5 });
  return foodPickWeightedKind(pairs);
}

function foodKindAllowedAtPoint(map, x, y, kind) {
  const r = foodKindRadiusPx(map, kind);
  if (kind === 'carrot') return !foodPointBlocked(map, x, y, r, { allowMudCarrot: true });
  if (kind === 'island_blackberry' || kind === 'island_pear') {
    return map.isOnLakeIsland(x, y) && !foodPointBlocked(map, x, y, r, { allowLakeIsland: true });
  }
  if (kind === 'lilypad') {
    if (map.getBiome(x, y) !== BIOMES.LAKE || map.isOnLakeIsland(x, y)) return false;
    for (let li = 0; li < map.lakes.length; li++) {
      const lake = map.lakes[li];
      if (Math.hypot(x - lake.x, y - lake.y) < lake.radius - r) return true;
    }
    return false;
  }
  if (kind === 'plankton') return map.getBiome(x, y) === BIOMES.OCEAN;
  if (kind === 'seaweed' || kind === 'kelp' || kind === 'starfish' || kind === 'clam' || kind === 'conch') {
    if (map.isInRiver(x, y)) return !foodPointBlocked(map, x, y, r, { allowRiver: true });
    return !foodPointBlockedOcean(map, x, y, r);
  }
  if (kind === 'water_drop') return !foodPointBlockedForScatteredWaterDrop(map, x, y, r);
  if (kind === 'watermelon' || kind === 'watermelon_slice') {
    return (
      map.isLava(x, y) && !foodPointBlocked(map, x, y, r, { allowLavaLake: true })
    );
  }
  if (
    kind === 'blackberry' ||
    kind === 'pear' ||
    kind === 'arctic_blackberry' ||
    kind === 'arctic_pear' ||
    kind === 'arctic_cloudberry' ||
    kind === 'arctic_nut'
  ) {
    if (!foodNearBerryBush(map, x, y)) return false;
    if (
      kind === 'arctic_blackberry' ||
      kind === 'arctic_pear' ||
      kind === 'arctic_cloudberry' ||
      kind === 'arctic_nut'
    ) {
      return map.getBaseBiome(x, y) === BIOMES.ARCTIC && !foodPointBlocked(map, x, y, r, null);
    }
    return !foodPointBlocked(map, x, y, r, null);
  }
  if (kind === 'arctic_mushroom_brown' || kind === 'arctic_mushroom_red') {
    return map.getBaseBiome(x, y) === BIOMES.ARCTIC && !foodPointBlocked(map, x, y, r, null);
  }
  if (kind === 'banana') {
    if (!foodNearFruitTree(map, x, y, 'banana')) return false;
    return !foodPointBlocked(map, x, y, r, { allowHill: true });
  }
  if (kind === 'coconut') {
    if (!foodNearFruitTree(map, x, y, 'coconut')) return false;
    return !foodPointBlocked(map, x, y, r, { allowHill: true });
  }
  if (kind === 'mushroom_brown' && map.isInRiver(x, y)) {
    return !foodPointBlocked(map, x, y, r, { allowRiver: true });
  }
  if (kind === 'mushroom_red' && map.isInRiver(x, y)) {
    return !foodPointBlocked(map, x, y, r, { allowRiver: true });
  }
  if (kind === 'mushroom_brown' && map.getBiome(x, y) === BIOMES.MUD) {
    return !foodPointBlocked(map, x, y, r, { allowMudBiome: true });
  }
  if (kind === 'mushroom_red' && map.isOnLakeIsland(x, y)) {
    return !foodPointBlocked(map, x, y, r, { allowLakeIsland: true });
  }
  return !foodPointBlocked(map, x, y, r, null);
}

function foodSchedulePovRespawnDelay(map, nowMs) {
  map._foodNextPovRespawnMs =
    nowMs + FOOD_POV_RESPAWN_MIN_MS + Math.random() * (FOOD_POV_RESPAWN_MAX_MS - FOOD_POV_RESPAWN_MIN_MS);
}

function foodScheduleIslandRespawnDelay(map, nowMs) {
  map._foodNextIslandRespawnMs =
    nowMs + FOOD_ISLAND_RESPAWN_MIN_MS + Math.random() * (FOOD_ISLAND_RESPAWN_MAX_MS - FOOD_ISLAND_RESPAWN_MIN_MS);
}

function foodScheduleMudCarrotRespawnDelay(map, nowMs) {
  map._foodNextMudCarrotRegenMs =
    nowMs + FOOD_MUD_CARROT_RESPAWN_MIN_MS + Math.random() * (FOOD_MUD_CARROT_RESPAWN_MAX_MS - FOOD_MUD_CARROT_RESPAWN_MIN_MS);
}

function foodTryPlaceMudCarrot(map, item, mudIndex, items) {
  const mud = map.mudPatches[mudIndex];
  if (!mud) return false;
  const r = FOOD_KINDS.carrot.minSize / 2;
  for (let att = 0; att < 55; att++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * mud.radius * 0.72;
    const x = mud.x + Math.cos(a) * d;
    const y = mud.y + Math.sin(a) * d;
    if (foodPointBlocked(map, x, y, r, { allowMudCarrot: true })) continue;
    if (foodCarrotTooCloseInMud(items, mudIndex, x, y, FOOD_MUD_CARROT_MIN_SEP_PX)) continue;
    foodReconfigureItem(item, 'carrot', x, y);
    item.mudIndex = mudIndex;
    item.groupId = 'mud_' + mudIndex;
    return true;
  }
  return false;
}

function foodTryPlaceMudMushroom(map, item, mudIndex, items, kind) {
  const mud = map.mudPatches[mudIndex];
  if (!mud || !FOOD_KINDS[kind]) return false;
  const r = FOOD_KINDS[kind].minSize / 2;
  for (let att = 0; att < 55; att++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * mud.radius * 0.75;
    const x = mud.x + Math.cos(a) * d;
    const y = mud.y + Math.sin(a) * d;
    if (foodPointBlocked(map, x, y, r, { allowMudBiome: true })) continue;
    foodReconfigureItem(item, kind, x, y);
    item.groupId = 'mud_mush_' + mudIndex + '_' + (kind === 'mushroom_red' ? 'r' : 'b') + '_' + Math.floor(Math.random() * 1000);
    return true;
  }
  return false;
}

function foodTryRespawnIslandPending(map, items, nowMs) {
  const pending = map._foodIslandPending;
  if (!pending || !pending.length) return false;
  if (map._foodNextIslandRespawnMs != null && nowMs < map._foodNextIslandRespawnMs) return false;

  const item = pending.shift();
  const ref = foodParseIslandGroupId(item.groupId) || {
    lakeIndex: item._islandLakeIndex,
    islandIndex: item._islandIslandIndex
  };
  if (ref == null || ref.lakeIndex == null) {
    pending.unshift(item);
    map._foodNextIslandRespawnMs = nowMs + 400;
    return false;
  }
  const lake = map.lakes[ref.lakeIndex];
  const isl = lake && lake.islands ? lake.islands[ref.islandIndex] : null;
  if (!isl) {
    pending.unshift(item);
    map._foodNextIslandRespawnMs = nowMs + 400;
    return false;
  }

  const ts = map.tileSize;
  const islandR = 3 * ts + 10;
  for (let att = 0; att < 40; att++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * islandR * 0.55;
    const x = isl.x + Math.cos(a) * d;
    const y = isl.y + Math.sin(a) * d;
    const kind = foodPickWeightedKind([
      { kind: 'mushroom_red', w: 4 },
      { kind: 'island_blackberry', w: 5 },
      { kind: 'island_pear', w: 4 },
      { kind: 'land_berry', w: 2 }
    ]);
    if (!foodKindAllowedAtPoint(map, x, y, kind)) continue;
    foodReconfigureItem(item, kind, x, y);
    item.groupId = 'isl_' + ref.lakeIndex + '_' + ref.islandIndex;
    item.islandFood = true;
    foodGridSyncItem(map, item);
    foodScheduleIslandRespawnDelay(map, nowMs);
    return true;
  }

  pending.unshift(item);
  map._foodNextIslandRespawnMs = nowMs + 400;
  return false;
}

function foodTryRespawnMudCarrotPending(map, items, nowMs) {
  const pending = map._foodMudCarrotPending;
  if (!pending || !pending.length) return false;
  if (map._foodNextMudCarrotRegenMs != null && nowMs < map._foodNextMudCarrotRegenMs) return false;

  const item = pending[0];
  if (foodIsMudMushroomItem(item) || item._mudMushKind) {
    const mi = item._mudIndex ?? foodParseMudMushGroupId(item.groupId);
    const kind = item._mudMushKind || item.kind;
    if (mi == null || !FOOD_KINDS[kind]) {
      pending.shift();
      return true;
    }
    if (foodTryPlaceMudMushroom(map, item, mi, items, kind)) {
      pending.shift();
      foodGridSyncItem(map, item);
      foodScheduleMudCarrotRespawnDelay(map, nowMs);
      return true;
    }
    map._foodNextMudCarrotRegenMs = nowMs + 400;
    return false;
  }

  const mi = item.mudIndex;
  if (mi == null || map._foodMudCarrotMax[mi] == null) {
    pending.shift();
    return true;
  }
  if (countActiveMudCarrots(items, mi) >= map._foodMudCarrotMax[mi]) {
    map._foodNextMudCarrotRegenMs = nowMs + 400;
    return false;
  }
  if (foodTryPlaceMudCarrot(map, item, mi, items)) {
    pending.shift();
    foodGridSyncItem(map, item);
    foodScheduleMudCarrotRespawnDelay(map, nowMs);
    return true;
  }
  map._foodNextMudCarrotRegenMs = nowMs + 400;
  return false;
}

function foodTryRespawnPendingInPov(map, vb, items, nowMs, playerX, playerY) {
  const pending = map._foodPovPendingSlots;
  if (!pending || !pending.length || vb == null) return false;
  if (map._foodNextPovRespawnMs != null && nowMs < map._foodNextPovRespawnMs) return false;

  const item = pending.shift();
  const ts = map.tileSize;
  for (let att = 0; att < 96; att++) {
    const pt = foodPickPovSpawnPoint(vb, playerX, playerY, ts, map);
    const kind = foodPickPovKindWeighted(map, pt.x, pt.y);
    if (!foodKindAllowedAtPoint(map, pt.x, pt.y, kind)) continue;
    if (foodTooCloseToActiveFood(items, pt.x, pt.y, FOOD_POV_MIN_SEP_PX)) continue;
    foodReconfigureItem(item, kind, pt.x, pt.y);
    foodGridSyncItem(map, item);
    foodSchedulePovRespawnDelay(map, nowMs);
    return true;
  }

  pending.unshift(item);
  map._foodNextPovRespawnMs = nowMs + 350;
  return false;
}

function foodReconfigureItem(item, kind, x, y) {
  const spec = FOOD_KINDS[kind];
  item.kind = kind;
  item.x = x;
  item.y = y;
  item.homeX = x;
  item.homeY = y;
  item.active = true;
  item.landed = true;
  item.spawnStartMs = null;
  item.respawnAtMs = null;
  delete item.groupType;
  delete item.groupIndex;
  delete item.targetX;
  delete item.targetY;
  delete item.fromX;
  delete item.fromY;
  delete item.groupId;
  delete item.islandFood;
  delete item.mudIndex;
  delete item.minDiamTiles;
  delete item.maxDiamTiles;
  delete item.pulseMinDiamTiles;
  delete item.pulseMaxDiamTiles;
  delete item.pulseMinRadPx;
  delete item.pulseMaxRadPx;
  item.offTree = false;
  if (!spec || !spec.noRotate) item.drawAngleRad = Math.random() * Math.PI * 2;
  assignFoodPulseParams(item, spec, null);
  if (kind === 'banana' || kind === 'coconut') {
    item.minDiamTiles = spec.minSize;
    item.maxDiamTiles = spec.minSize * FOOD_PULSE_MAX_OVER_MIN;
  }
}

function foodScheduleSourceRegen(map, f, nowMs, spec) {
  const key = foodSourceRegenKey(f);
  if (!key) return;
  if (!map._foodSourceRegenQueues) map._foodSourceRegenQueues = {};
  let slot = map._foodSourceRegenQueues[key];
  if (!slot) {
    slot = { queue: [], nextRegenMs: null };
    map._foodSourceRegenQueues[key] = slot;
  }
  const wasEmpty = slot.queue.length === 0;
  slot.queue.push(f);
  if (wasEmpty) {
    slot.regenDelayMs = foodItemRespawnDelayMs(f, spec);
    slot.nextRegenMs = nowMs + slot.regenDelayMs;
  }
}

function foodRespawnAtRingInstant(f, flight) {
  f.x = flight.targetX;
  f.y = flight.targetY;
  f.homeX = flight.targetX;
  f.homeY = flight.targetY;
  f.targetX = flight.targetX;
  f.targetY = flight.targetY;
  f.fromX = flight.fromX;
  f.fromY = flight.fromY;
  f.landed = true;
  f.active = true;
  f.spawnStartMs = null;
  f.respawnAtMs = null;
  f.offTree = false;
}

function foodRespawnDynamicItem(f, nowMs, fromX, fromY, targetX, targetY) {
  f.targetX = targetX;
  f.targetY = targetY;
  f.fromX = fromX;
  f.fromY = fromY;
  f.x = fromX;
  f.y = fromY;
  f.homeX = targetX;
  f.homeY = targetY;
  f.spawnStartMs = nowMs;
  f.landed = false;
  f.active = true;
  f.respawnAtMs = null;
}

function foodRespawnSourceItem(map, f, nowMs) {
  if (foodIsLavaLakeItem(f)) {
    const flight = foodRespawnRingTarget(map, f);
    if (!flight) return false;
    foodRespawnAtRingInstant(f, flight);
    return true;
  }
  const flight = foodRespawnRingTarget(map, f);
  if (!flight) return false;
  if (foodIsBushFoodItem(f) || foodIsFruitTreeItem(f)) {
    foodRespawnAtRingInstant(f, flight);
    return true;
  }
  foodRespawnDynamicItem(f, nowMs, flight.fromX, flight.fromY, flight.targetX, flight.targetY);
  return true;
}

function foodProcessSourceRegenQueues(map, items, nowMs, viewBounds, maxPerFrame) {
  const queues = map._foodSourceRegenQueues;
  if (!queues) return false;
  const limit = maxPerFrame != null ? maxPerFrame : FOOD_SOURCE_REGEN_PER_FRAME;
  let regenCount = 0;
  for (const key in queues) {
    if (regenCount >= limit) break;
    if (!Object.prototype.hasOwnProperty.call(queues, key)) continue;
    const slot = queues[key];
    if (!slot || !slot.queue.length || slot.nextRegenMs == null || nowMs < slot.nextRegenMs) continue;

    const head = slot.queue[0];
    if (!foodSourceRegenVisible(map, head, viewBounds)) {
      slot.nextRegenMs = nowMs + FOOD_REGEN_OUT_OF_VIEW_RETRY_MS;
      continue;
    }

    const f = slot.queue.shift();
    if (!foodRespawnSourceItem(map, f, nowMs)) {
      slot.queue.unshift(f);
      slot.nextRegenMs = nowMs + 400;
      continue;
    }

    if (slot.queue.length > 0) {
      const delay = slot.regenDelayMs || foodItemRespawnDelayMs(slot.queue[0], FOOD_KINDS[slot.queue[0].kind]);
      slot.nextRegenMs = nowMs + delay;
    } else {
      slot.nextRegenMs = null;
      slot.regenDelayMs = null;
    }
    foodGridSyncItem(map, f);
    foodIncrementDynamicGroupActive(map, items, f);
    if (!f.landed) {
      const regenIdx = foodGridIndexOf(map, f);
      if (regenIdx >= 0) foodRegisterInFlight(map, regenIdx);
    }
    regenCount++;
  }
  return regenCount > 0;
}

function fruitTreeBiomeZone(map, hill) {
  if (isLowerLandBiomeWorldY(map, hill.y)) return 'lower';
  const ty = Math.floor(hill.y / map.tileSize);
  if (ty < MAP_CONFIG.arcticRows || map.getBaseBiome(hill.x, hill.y) === BIOMES.ARCTIC) return 'top';
  return 'middle';
}

function convertRandomBananaTreesToCoconut(fruitTrees, items, map, rng, zone, count) {
  const idxs = [];
  for (let i = 0; i < fruitTrees.length; i++) {
    const tree = fruitTrees[i];
    if (tree.fruitKind !== 'banana') continue;
    const hill = map.hills[tree.hillIndex];
    if (!hill || fruitTreeBiomeZone(map, hill) !== zone) continue;
    idxs.push(i);
  }
  const picked = shufflePick(rng, idxs, count);
  for (let pi = 0; pi < picked.length; pi++) {
    const tree = fruitTrees[picked[pi]];
    tree.fruitKind = 'coconut';
    const gid = 'ftree_' + tree.hillIndex;
    for (let ii = 0; ii < items.length; ii++) {
      const item = items[ii];
      if (item.groupId !== gid || item.kind !== 'banana') continue;
      item.kind = 'coconut';
      item.minDiamTiles = FOOD_KINDS.coconut.minSize;
      item.maxDiamTiles = FOOD_KINDS.coconut.minSize * FOOD_PULSE_MAX_OVER_MIN;
    }
  }
}

function convertRandomCoconutTreesToBanana(fruitTrees, items, map, rng, zone, count) {
  const idxs = [];
  for (let i = 0; i < fruitTrees.length; i++) {
    const tree = fruitTrees[i];
    if (tree.fruitKind !== 'coconut') continue;
    const hill = map.hills[tree.hillIndex];
    if (!hill || fruitTreeBiomeZone(map, hill) !== zone) continue;
    idxs.push(i);
  }
  const picked = shufflePick(rng, idxs, count);
  for (let pi = 0; pi < picked.length; pi++) {
    const tree = fruitTrees[picked[pi]];
    tree.fruitKind = 'banana';
    const gid = 'ftree_' + tree.hillIndex;
    for (let ii = 0; ii < items.length; ii++) {
      const item = items[ii];
      if (item.groupId !== gid || item.kind !== 'coconut') continue;
      item.kind = 'banana';
      item.minDiamTiles = FOOD_KINDS.banana.minSize;
      item.maxDiamTiles = FOOD_KINDS.banana.minSize * FOOD_PULSE_MAX_OVER_MIN;
    }
  }
}

function bushFoodAnchorPoints(bush) {
  // Use drawn (90° CCW) circle centers so fruit sits on the visible bush, not the pre-rotate layout.
  const centers = bushCircleCentersDrawnWorld(bush);
  const pts = centers.slice();
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      pts.push({ x: (centers[i].x + centers[j].x) / 2, y: (centers[i].y + centers[j].y) / 2 });
    }
  }
  return pts;
}

function pickCountWeighted(rng, pairs) {
  let t = 0;
  for (let i = 0; i < pairs.length; i++) t += pairs[i].w;
  let roll = rng() * t;
  for (let i = 0; i < pairs.length; i++) {
    roll -= pairs[i].w;
    if (roll <= 0) return pairs[i].n;
  }
  return pairs[pairs.length - 1].n;
}

function shufflePick(rng, arr, count) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = copy[i];
    copy[i] = copy[j];
    copy[j] = t;
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function isLowerLandBiomeWorldY(map, y) {
  const ty = Math.floor(y / map.tileSize);
  return !landBerrySpawnerTileRowAllowed(ty);
}

/** Standard decorative bush layout scaled to cover the fruit-tree hill disk. */
function fruitTreeBushFitScale(hill, template) {
  const targetR = hill.radius * (1 + BUSH_PULSE_DIAMETER_EXTRA) * FRUIT_TREE_BUSH_COVER_SCALE;
  return targetR / bushLayoutExtent(template);
}

function buildFruitTreeBushAt(hill, rng) {
  const template = buildStandardBushAt(hill.x, hill.y, rng);
  const bush = scaleBushLayout(template, fruitTreeBushFitScale(hill, template));
  const radiiPx = bush.radiiPx.slice();
  radiiPx[2] *= FRUIT_TREE_LARGE_CIRCLE_RADIUS_MULT;
  radiiPx[3] *= FRUIT_TREE_LARGE_CIRCLE_RADIUS_MULT;
  bush.radiiPx = radiiPx;
  return bush;
}

function foodBuildFruitTreeActiveCounts(map, items) {
  let counts = map._fruitTreeActiveCounts;
  if (!counts) counts = map._fruitTreeActiveCounts = Object.create(null);
  else {
    for (const k in counts) delete counts[k];
  }
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !foodIsFruitTreeItem(f)) continue;
    const gid = f.groupId;
    counts[gid] = (counts[gid] || 0) + 1;
  }
  return counts;
}

function countFruitTreeActive(items, groupId, activeCounts) {
  if (activeCounts) return activeCounts[groupId] | 0;
  let n = 0;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (f.groupId === groupId && f.active) n++;
  }
  return n;
}

function countFruitTreeCapacityUsed(map, items, hillIndex, activeCounts) {
  const key = 'ftree_' + hillIndex;
  return countFruitTreeActive(items, key, activeCounts) + foodSourceRegenPendingCount(map, key);
}

function fruitTreeHillInTopUpView(map, tree, viewBounds) {
  if (!viewBounds || !tree) return true;
  const hill = map.hills[tree.hillIndex];
  if (!hill) return false;
  const m = FRUIT_TREE_TOP_UP_VIEW_MARGIN_PX;
  const r = hill.radius + m;
  return (
    hill.x + r >= viewBounds.left &&
    hill.x - r <= viewBounds.right &&
    hill.y + r >= viewBounds.top &&
    hill.y - r <= viewBounds.bottom
  );
}

function foodBootstrapFruitTreeRegen(map, items) {
  const nowMs = performance.now();
  const trees = map.fruitTrees || [];
  if (!trees.length) return;
  const activeCounts = foodBuildFruitTreeActiveCounts(map, items);
  for (let ti = 0; ti < trees.length; ti++) {
    const tree = trees[ti];
    const gid = 'ftree_' + tree.hillIndex;
    const fruitMax = tree.fruitMax || 20;
    let used = countFruitTreeCapacityUsed(map, items, tree.hillIndex, activeCounts);
    if (used >= fruitMax) continue;
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (f.groupId !== gid || f.active) continue;
      if (used >= fruitMax) break;
      foodScheduleSourceRegen(map, f, nowMs, FOOD_KINDS[f.kind]);
      used++;
    }
  }
}

function foodProcessFruitTreeTopUp(map, items, nowMs, viewBounds) {
  if (map._fruitTreeTopUpNextMs == null) map._fruitTreeTopUpNextMs = 0;
  if (nowMs < map._fruitTreeTopUpNextMs) return;
  map._fruitTreeTopUpNextMs = nowMs + FRUIT_TREE_TOP_UP_INTERVAL_MS;

  const trees = map.fruitTrees || [];
  if (!trees.length) return;

  const hvb = viewBounds ? foodExpandHillViewBounds(viewBounds) : null;
  const activeCounts = foodBuildFruitTreeActiveCounts(map, items);

  for (let ti = 0; ti < trees.length; ti++) {
    const tree = trees[ti];
    const fruitMax = tree.fruitMax;
    if (fruitMax == null) continue;
    if (hvb && !fruitTreeHillInTopUpView(map, tree, hvb)) continue;
    const gid = 'ftree_' + tree.hillIndex;
    let used = (activeCounts[gid] | 0) + foodSourceRegenPendingCount(map, gid);
    while (used < fruitMax) {
      let found = false;
      for (let i = 0; i < items.length; i++) {
        const f = items[i];
        if (f.groupId !== gid || f.active) continue;
        foodScheduleSourceRegen(map, f, nowMs, FOOD_KINDS[f.kind]);
        used++;
        found = true;
        break;
      }
      if (!found) break;
    }
  }
}

function fruitRingPointOnRock(map, hill, x, y, foodR) {
  const bumps = getHillBumps(hill);
  for (let bi = 0; bi < bumps.length; bi++) {
    const b = bumps[bi];
    if (b.isRock && Math.hypot(x - b.x, y - b.y) < b.radius + foodR) return true;
  }
  const near = map._getHillsNearPoint(x, y, foodR + TILE_SIZE * 2);
  for (let i = 0; i < near.length; i++) {
    const h = near[i];
    if (h.isRock && Math.hypot(x - h.x, y - h.y) < h.radius + foodR) return true;
    const hbumps = getHillBumps(h);
    for (let bi = 0; bi < hbumps.length; bi++) {
      const b = hbumps[bi];
      if (b.isRock && Math.hypot(x - b.x, y - b.y) < b.radius + foodR) return true;
    }
  }
  return false;
}

function resizeHillForFruitTree(hill, rng) {
  const ts = TILE_SIZE;
  const targetD = 6 + rng() * 1;
  hill.diameterTiles = targetD;
  hill.radius = (targetD * ts) / 2;
  return targetD;
}

function tryAddLowerBiomeHill(map, rng) {
  const ts = map.tileSize;
  const chunks =
    map.worldChunks && map.worldChunks.length ? map.worldChunks : buildWorldChunks(map);
  const lowerChunks = [];
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    if (ch.dominantBiome !== 'land') continue;
    const midY = (ch.bounds.minY + ch.bounds.maxY) / 2;
    if (!isLowerLandBiomeWorldY(map, midY)) continue;
    lowerChunks.push(ch);
  }
  if (!lowerChunks.length) return null;
  for (let att = 0; att < 100; att++) {
    const ch = lowerChunks[Math.floor(rng() * lowerChunks.length)];
    const x = ch.bounds.minX + rng() * (ch.bounds.maxX - ch.bounds.minX);
    const y = ch.bounds.minY + rng() * (ch.bounds.maxY - ch.bounds.minY);
    if (!isLowerLandBiomeWorldY(map, y)) continue;
    if (map.getBaseBiome(x, y) !== BIOMES.LAND) continue;
    const targetD = 6 + rng() * 1;
    const radius = (targetD * ts) / 2;
    if (foodPointBlocked(map, x, y, radius, { allowHill: true })) continue;
    const near = map._getHillsNearPoint(x, y, radius + ts);
    let overlap = false;
    for (let i = 0; i < near.length; i++) {
      const h = near[i];
      if (Math.hypot(x - h.x, y - h.y) < h.radius + radius - ts * 0.35) {
        overlap = true;
        break;
      }
    }
    if (overlap) continue;
    const hill = {
      x,
      y,
      diameterTiles: targetD,
      radius,
      biome: BIOMES.LAND,
      chunkBiome: 'land'
    };
    if (typeof assignHillBump === 'function' && rng() < 0.55) {
      assignHillBump(hill, rng, targetD, { force: true });
    }
    map.hills.push(hill);
    return map.hills.length - 1;
  }
  return null;
}

function collectLowerBiomeHillIndices(map, rng, needCount, usedHi) {
  const ts = map.tileSize;
  const out = [];
  for (let hi = 0; hi < map.hills.length; hi++) {
    if (usedHi.has(hi)) continue;
    const hill = map.hills[hi];
    if (hill.isRock) continue;
    if (hill.biome !== BIOMES.LAND && hill.chunkBiome !== 'land') continue;
    if (!isLowerLandBiomeWorldY(map, hill.y)) continue;
    out.push(hi);
  }
  while (out.length < needCount) {
    const hi = tryAddLowerBiomeHill(map, rng);
    if (hi == null) break;
    if (!usedHi.has(hi)) out.push(hi);
  }
  for (let i = 0; i < out.length; i++) {
    const hill = map.hills[out[i]];
    const dt = hill.diameterTiles || (hill.radius * 2) / ts;
    if (dt < 6 || dt > 7.5) resizeHillForFruitTree(hill, rng);
  }
  return shufflePick(rng, out, needCount);
}

function placeRiverMushroomsAndBushes(map, items, mushroomBushes, rng) {
  /* River food uses the continuous stream system (foodInitRiverStreams / foodProcessRiverStreamSpawns). */
}

function placeFruitTreeOnHill(map, hi, fruitKind, rng, items, fruitTrees) {
  const hill = map.hills[hi];
  if (!hill) return;
  const ts = map.tileSize;
  const ringR = hill.radius - TILE_SIZE * 0.5;
  const fruitMax = 14 + Math.floor(rng() * 14);
  const foodR = (FOOD_KINDS[fruitKind].minSize / 2) * ts;
  const positions = generateRingBatchFoodPositions(hill.x, hill.y, ringR, fruitMax, rng, {
    map,
    hill,
    foodRadiusPx: foodR
  });
  fruitTrees.push({
    hillIndex: hi,
    fruitKind,
    fruitMax,
    bush: buildFruitTreeBushAt(hill, rng)
  });
  for (let fi = 0; fi < fruitMax; fi++) {
    const p = positions[fi] || { x: hill.x, y: hill.y };
    const item = foodMakeItem(fruitKind, p.x, p.y, {
      groupId: 'ftree_' + hi,
      respawnMs: FOOD_KINDS[fruitKind].respawnMs,
      drawAngleRad: rng() * Math.PI * 2
    });
    if (!positions[fi]) item.active = false;
    items.push(item);
  }
}

function generateRingBatchFoodPositions(cx, cy, ringR, count, rng, opts) {
  const out = [];
  const map = opts && opts.map;
  const hill = opts && opts.hill;
  const foodR = (opts && opts.foodRadiusPx) || TILE_SIZE * 0.5;
  const segCount = 2 + Math.floor(rng() * 3);
  const arcs = [];
  let cursor = rng() * Math.PI * 2;
  for (let s = 0; s < segCount; s++) {
    cursor += (0.22 + rng() * 0.5) * Math.PI;
    const arcLen = (0.07 + rng() * 0.2) * Math.PI * 2;
    arcs.push({ start: cursor, len: arcLen });
    cursor += arcLen;
  }
  const perSeg = Math.floor(count / segCount);
  let rem = count % segCount;
  for (let s = 0; s < segCount; s++) {
    const n = perSeg + (rem > 0 ? 1 : 0);
    if (rem > 0) rem--;
    const arc = arcs[s];
    for (let k = 0; k < n; k++) {
      let placed = false;
      for (let att = 0; att < 14 && !placed; att++) {
        const t = n <= 1 ? 0.5 : k / (n - 1);
        const a = arc.start + arc.len * t + (rng() - 0.5) * arc.len * 0.28;
        const rr = ringR + (rng() - 0.5) * TILE_SIZE * 0.15;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (map && hill && fruitRingPointOnRock(map, hill, x, y, foodR)) continue;
        out.push({ x, y });
        placed = true;
      }
    }
  }
  return out;
}

function generateLandFoodStaticLayout(map) {
  const ts = map.tileSize;
  const rng = seededRandom(44107);
  const items = [];
  const mushroomBushes = [];
  const fruitTrees = [];

  // Decorative land bushes → blackberry (55%) / pear (35%)
  const landBushes = foodLandBerryBushes(map);
  const landBushFoodKinds = [];
  for (let bi = 0; bi < landBushes.length; bi++) {
    const bush = landBushes[bi];
    const roll = rng();
    let kind = null;
    if (roll < 0.55) kind = 'blackberry';
    else if (roll < 0.9) kind = 'pear';
    landBushFoodKinds.push(kind);
    if (!kind) continue;
    const count =
      kind === 'blackberry'
        ? pickCountWeighted(rng, [
            { n: 5, w: 0.28 },
            { n: 6, w: 0.26 },
            { n: 7, w: 0.24 },
            { n: 8, w: 0.12 },
            { n: 9, w: 0.1 }
          ])
        : foodPearBushCount(rng);
    const anchors = shufflePick(rng, bushFoodAnchorPoints(bush), count);
    for (let ai = 0; ai < anchors.length; ai++) {
      const p = anchors[ai];
      const r = (FOOD_KINDS[kind].minSize / 2) * ts;
      if (foodPointBlocked(map, p.x, p.y, r * 0.5)) continue;
      items.push(
        foodMakeItem(kind, p.x, p.y, {
          groupId: 'bush_' + bi,
          respawnMs: FOOD_KINDS[kind].respawnMs
        })
      );
    }
  }

  // Decorative arctic bushes → nut (35%) / pear (30%) / cloudberry (17.5%) / blackberry (17.5%)
  const arcticBushes = foodArcticBerryBushes(map);
  const arcticBushFoodKinds = [];
  for (let bi = 0; bi < arcticBushes.length; bi++) {
    const bush = arcticBushes[bi];
    const kind = foodPickArcticBushKind(rng);
    arcticBushFoodKinds.push(kind);
    const count = foodArcticBushFoodCount(kind, rng);
    const anchors = shufflePick(rng, bushFoodAnchorPoints(bush), count);
    for (let ai = 0; ai < anchors.length; ai++) {
      const p = anchors[ai];
      const r = foodKindRadiusPx(map, kind);
      if (foodPointBlocked(map, p.x, p.y, r * 0.5)) continue;
      items.push(
        foodMakeItem(kind, p.x, p.y, {
          groupId: 'abush_' + bi,
          respawnMs: FOOD_KINDS[kind].respawnMs
        })
      );
    }
  }

  // Lilypads in lakes
  for (let li = 0; li < map.lakes.length; li++) {
    const lake = map.lakes[li];
    const lakeR = lake.radius * 0.55;
    const n = 3 + Math.floor(rng() * 5);
    for (let k = 0; k < n; k++) {
      let placed = false;
      for (let att = 0; att < 40 && !placed; att++) {
        const a = rng() * Math.PI * 2;
        const d = rng() * lakeR;
        const x = lake.x + Math.cos(a) * d;
        const y = lake.y + Math.sin(a) * d;
        const diam = 1.75 + rng() * 0.15;
        const r = (diam / 2) * ts;
        if (Math.hypot(x - lake.x, y - lake.y) > lake.radius - r) continue;
        items.push(
          foodMakeItem('lilypad', x, y, {
            groupId: 'lake_' + li,
            minDiamTiles: diam,
            maxDiamTiles: diam * FOOD_PULSE_MAX_OVER_MIN,
            respawnMs: 8000 + Math.floor(rng() * 12000)
          })
        );
        placed = true;
      }
    }
  }

  // Island blackberries and pears on every lake island (mushroom bushes are dynamic)
  for (let li = 0; li < map.lakes.length; li++) {
    const lake = map.lakes[li];
    const islands = lake.islands || [];
    for (let ii = 0; ii < islands.length; ii++) {
      const isl = islands[ii];
      const islandR = 3 * ts + 10;
      const irng = seededRandom(66101 + li * 503 + ii * 911);
      const berryN = 3 + Math.floor(irng() * 3);
      const pearN = 2 + Math.floor(irng() * 3);
      for (let k = 0; k < berryN; k++) {
        let placed = false;
        for (let att = 0; att < 40 && !placed; att++) {
          const a = irng() * Math.PI * 2;
          const d = irng() * islandR * 0.55;
          const x = isl.x + Math.cos(a) * d;
          const y = isl.y + Math.sin(a) * d;
          if (!map.isOnLakeIsland(x, y)) continue;
          items.push(
            foodMakeItem('island_blackberry', x, y, {
              groupId: 'isl_' + li + '_' + ii,
              islandFood: true,
              respawnMs: FOOD_KINDS.island_blackberry.respawnMs
            })
          );
          placed = true;
        }
      }
      for (let k = 0; k < pearN; k++) {
        let placed = false;
        for (let att = 0; att < 40 && !placed; att++) {
          const a = irng() * Math.PI * 2;
          const d = irng() * islandR * 0.55;
          const x = isl.x + Math.cos(a) * d;
          const y = isl.y + Math.sin(a) * d;
          if (!map.isOnLakeIsland(x, y)) continue;
          items.push(
            foodMakeItem('island_pear', x, y, {
              groupId: 'isl_' + li + '_' + ii,
              islandFood: true,
              respawnMs: FOOD_KINDS.island_pear.respawnMs
            })
          );
          placed = true;
        }
      }
    }
  }

  // Carrots in mud patches — 3–5 per patch, spaced apart
  const mudCarrotCaps = [];
  for (let mi = 0; mi < map.mudPatches.length; mi++) {
    const mud = map.mudPatches[mi];
    const mudMax = 3 + Math.floor(rng() * 3);
    mudCarrotCaps.push(mudMax);
    const minSep = FOOD_MUD_CARROT_MIN_SEP_PX;
    const placedPts = [];
    for (let k = 0; k < mudMax; k++) {
      let ok = false;
      for (let att = 0; att < 60 && !ok; att++) {
        const a = rng() * Math.PI * 2;
        const d = rng() * mud.radius * 0.72;
        const x = mud.x + Math.cos(a) * d;
        const y = mud.y + Math.sin(a) * d;
        const r = 50;
        if (foodPointBlocked(map, x, y, r, { allowMudCarrot: true })) continue;
        let crowded = false;
        for (let pi = 0; pi < placedPts.length; pi++) {
          if (Math.hypot(x - placedPts[pi].x, y - placedPts[pi].y) < minSep) {
            crowded = true;
            break;
          }
        }
        if (crowded) continue;
        placedPts.push({ x, y });
        items.push(
          foodMakeItem('carrot', x, y, {
            groupId: 'mud_' + mi,
            mudIndex: mi
          })
        );
        ok = true;
      }
    }
    const mudBrownN = 3 + Math.floor(rng() * 5);
    const mudRedN = 1 + Math.floor(rng() * 2);
    for (let k = 0; k < mudBrownN; k++) {
      for (let att = 0; att < 40; att++) {
        const a = rng() * Math.PI * 2;
        const d = rng() * mud.radius * 0.75;
        const x = mud.x + Math.cos(a) * d;
        const y = mud.y + Math.sin(a) * d;
        const r = FOOD_KINDS.mushroom_brown.minSize / 2;
        if (foodPointBlocked(map, x, y, r, { allowMudBiome: true })) continue;
        items.push(
          foodMakeItem('mushroom_brown', x, y, {
            groupId: 'mud_mush_' + mi + '_b_' + k,
            respawnMs: FOOD_KINDS.mushroom_brown.respawnMs
          })
        );
        break;
      }
    }
    for (let k = 0; k < mudRedN; k++) {
      for (let att = 0; att < 40; att++) {
        const a = rng() * Math.PI * 2;
        const d = rng() * mud.radius * 0.75;
        const x = mud.x + Math.cos(a) * d;
        const y = mud.y + Math.sin(a) * d;
        const r = FOOD_KINDS.mushroom_red.minSize / 2;
        if (foodPointBlocked(map, x, y, r, { allowMudBiome: true })) continue;
        items.push(
          foodMakeItem('mushroom_red', x, y, {
            groupId: 'mud_mush_' + mi + '_r_' + k,
            respawnMs: FOOD_KINDS.mushroom_red.respawnMs
          })
        );
        break;
      }
    }
  }

  // Scattered land food by chunk
  const chunks = map.worldChunks && map.worldChunks.length ? map.worldChunks : buildWorldChunks(map);
  for (const ch of chunks) {
    if (ch.dominantBiome !== 'land') continue;
    if (chunkFullyCoveredByVolcano(map, ch)) continue;
    const crng = seededRandom(55123 + ch.ci * 991 + ch.cj * 1777);
    const brownN = 8 + Math.floor(crng() * 12);
    const redN = 2 + Math.floor(crng() * 5);
    const berryN = 4 + Math.floor(crng() * 9);
    const waterDropN = 1 + Math.floor(crng() * 2);
    const tryPlace = (kind, count, opts) => {
      for (let k = 0; k < count; k++) {
        for (let att = 0; att < 30; att++) {
          const x = ch.bounds.minX + crng() * (ch.bounds.maxX - ch.bounds.minX);
          const y = ch.bounds.minY + crng() * (ch.bounds.maxY - ch.bounds.minY);
          const spec = FOOD_KINDS[kind];
          let r;
          if (spec.unit === 'px') r = spec.minSize / 2;
          else {
            const d = spec.maxSize != null ? spec.minSize + crng() * (spec.maxSize - spec.minSize) : spec.minSize;
            r = (d / 2) * ts;
          }
          const inRiver = map.isInRiver(x, y);
          const inMud = map.getBiome(x, y) === BIOMES.MUD;
          const inLake = map.getBiome(x, y) === BIOMES.LAKE;
          if (inRiver && (kind === 'mushroom_brown' || kind === 'mushroom_red')) continue;
          if (kind === 'mushroom_brown' && !(inRiver || inMud) && crng() > 0.2) continue;
          if (kind === 'mushroom_red' && !(inLake || inMud || inRiver) && crng() > 0.35) continue;
          const placeOpts =
            inRiver && (kind === 'mushroom_brown' || kind === 'mushroom_red')
              ? { allowRiver: true }
              : opts;
          if (foodPointBlocked(map, x, y, r, placeOpts)) continue;
          const extra = {
            groupId: 'scatter_' + ch.ci + '_' + ch.cj + '_' + kind + '_' + k,
            respawnMs: 5500 + Math.floor(crng() * 18000)
          };
          if (kind === 'land_berry') {
            extra.minDiamTiles = 0.5 + crng() * 0.25;
            extra.maxDiamTiles = extra.minDiamTiles * FOOD_PULSE_MAX_OVER_MIN;
          }
          items.push(foodMakeItem(kind, x, y, extra));
          break;
        }
      }
    };
    tryPlace('mushroom_brown', brownN, null);
    tryPlace('mushroom_red', redN, null);
    tryPlace('land_berry', berryN, null);
    for (let k = 0; k < waterDropN; k++) {
      for (let att = 0; att < 36; att++) {
        const x = ch.bounds.minX + crng() * (ch.bounds.maxX - ch.bounds.minX);
        const y = ch.bounds.minY + crng() * (ch.bounds.maxY - ch.bounds.minY);
        const d = 0.72 + crng() * 0.14;
        const r = (d / 2) * ts;
        if (foodPointBlockedForScatteredWaterDrop(map, x, y, r)) continue;
        items.push(
          foodMakeItem('water_drop', x, y, {
            groupId: 'scatter_water_' + ch.ci + '_' + ch.cj + '_' + k,
            pulseMinDiamTiles: d,
            pulseMaxDiamTiles: d * FOOD_PULSE_MAX_OVER_MIN,
            respawnMs: 12000 + Math.floor(crng() * 10000)
          })
        );
        break;
      }
    }
  }

  // Scattered arctic food by chunk
  for (const ch of chunks) {
    if (ch.dominantBiome !== 'arctic') continue;
    if (chunkFullyCoveredByVolcano(map, ch)) continue;
    const crng = seededRandom(58123 + ch.ci * 991 + ch.cj * 1877);
    const brownN = 8 + Math.floor(crng() * 12);
    const redN = 2 + Math.floor(crng() * 5);
    const tryPlaceArctic = (kind, count) => {
      for (let k = 0; k < count; k++) {
        for (let att = 0; att < 30; att++) {
          const x = ch.bounds.minX + crng() * (ch.bounds.maxX - ch.bounds.minX);
          const y = ch.bounds.minY + crng() * (ch.bounds.maxY - ch.bounds.minY);
          if (map.getBaseBiome(x, y) !== BIOMES.ARCTIC) continue;
          const spec = FOOD_KINDS[kind];
          const r = spec.minSize / 2;
          if (foodPointBlocked(map, x, y, r, null)) continue;
          items.push(
            foodMakeItem(kind, x, y, {
              groupId: 'arctic_scatter_' + ch.ci + '_' + ch.cj + '_' + kind + '_' + k,
              respawnMs: spec.respawnMs
            })
          );
          break;
        }
      }
    };
    tryPlaceArctic('arctic_mushroom_brown', brownN);
    tryPlaceArctic('arctic_mushroom_red', redN);
  }

  // Scattered ocean food by chunk (density matched to land analogs vs ocean area)
  let landDomTiles = 0;
  let oceanDomTiles = 0;
  for (let ci = 0; ci < chunks.length; ci++) {
    const ch = chunks[ci];
    if (ch.dominantBiome === 'land') {
      landDomTiles += (ch.landTileCount || 0) + (ch.arcticTileCount || 0);
    } else if (ch.dominantBiome === 'ocean') {
      oceanDomTiles += ch.oceanTileCount || 0;
    }
  }
  const oceanFoodMult =
    oceanDomTiles > 0 && landDomTiles > 0 ? landDomTiles / oceanDomTiles : 1;
  const oceanScatterCount = (base) => Math.max(1, Math.round(base * oceanFoodMult));

  for (const ch of chunks) {
    if (ch.dominantBiome !== 'ocean') continue;
    if (chunkFullyCoveredByVolcano(map, ch)) continue;
    const crng = seededRandom(66223 + ch.ci * 997 + ch.cj * 1789);
    const seaweedN = oceanScatterCount(4 + Math.floor(crng() * 10));
    const kelpN = oceanScatterCount(2 + Math.floor(crng() * 6));
    const conchN = oceanScatterCount(1 + Math.floor(crng() * 3));
    const starfishN = oceanScatterCount(1 + Math.floor(crng() * 4));
    const clamN = oceanScatterCount(1 + Math.floor(crng() * 4));
    const tryPlaceOcean = (kind, count, minDepth) => {
      const spec = FOOD_KINDS[kind];
      const r = (spec.minSize / 2) * ts;
      const md = minDepth != null ? minDepth : FOOD_OCEAN_SCATTER_MIN_DEPTH;
      for (let k = 0; k < count; k++) {
        for (let att = 0; att < 40; att++) {
          const pt = foodPickOceanPointInChunk(map, crng, ch, md, FOOD_OCEAN_PLACEMENT_DEPTH_BIAS);
          if (!pt) continue;
          const x = pt.x;
          const y = pt.y;
          if (foodPointBlockedOcean(map, x, y, r)) continue;
          items.push(
            foodMakeItem(kind, x, y, {
              groupId: 'ocean_' + ch.ci + '_' + ch.cj + '_' + kind + '_' + k,
              respawnMs: spec.respawnMs
            })
          );
          break;
        }
      }
    };
    tryPlaceOcean('seaweed', seaweedN, FOOD_OCEAN_SCATTER_MIN_DEPTH);
    tryPlaceOcean('kelp', kelpN, FOOD_OCEAN_SCATTER_MIN_DEPTH);
    tryPlaceOcean('conch', conchN, FOOD_OCEAN_DEEP_CLUSTER_MIN_DEPTH);
    tryPlaceOcean('starfish', starfishN, FOOD_OCEAN_SCATTER_MIN_DEPTH * 1.2);
    tryPlaceOcean('clam', clamN, FOOD_OCEAN_SCATTER_MIN_DEPTH * 1.2);

    const clusterN = crng() < 0.62 ? 1 + Math.floor(crng() * 2) : 0;
    for (let cl = 0; cl < clusterN; cl++) {
      let center = null;
      for (let att = 0; att < 48 && !center; att++) {
        center = foodPickOceanPointInChunk(map, crng, ch, FOOD_OCEAN_DEEP_CLUSTER_MIN_DEPTH, 0.95);
      }
      if (!center) continue;
      const clusterSize = 3 + Math.floor(crng() * 4);
      const clusterSep = ts * 1.15;
      const placed = [];
      for (let ki = 0; ki < clusterSize; ki++) {
        const kind = foodPickWeightedKind([
          { kind: 'seaweed', w: 6 },
          { kind: 'starfish', w: 3 },
          { kind: 'clam', w: 3 },
          { kind: 'kelp', w: 1 },
          { kind: 'conch', w: 1 }
        ]);
        const spec = FOOD_KINDS[kind];
        const r = (spec.minSize / 2) * ts;
        for (let att = 0; att < 28; att++) {
          const a = crng() * Math.PI * 2;
          const d = crng() * clusterSep * 1.65;
          const x = center.x + Math.cos(a) * d;
          const y = center.y + Math.sin(a) * d;
          if (foodOceanDepth01(map, x, y) < FOOD_OCEAN_DEEP_CLUSTER_MIN_DEPTH * 0.85) continue;
          if (foodPointBlockedOcean(map, x, y, r)) continue;
          let crowded = false;
          for (let pi = 0; pi < placed.length; pi++) {
            if (Math.hypot(x - placed[pi].x, y - placed[pi].y) < clusterSep * 0.72) {
              crowded = true;
              break;
            }
          }
          if (crowded) continue;
          placed.push({ x, y });
          items.push(
            foodMakeItem(kind, x, y, {
              groupId: 'ocean_cluster_' + ch.ci + '_' + ch.cj + '_' + cl,
              respawnMs: spec.respawnMs
            })
          );
          break;
        }
      }
    }
  }

  // Fruit trees on large land hills with bumps preferred
  const hillCandidates = [];
  const usedTreeHills = new Set();
  for (let hi = 0; hi < map.hills.length; hi++) {
    const hill = map.hills[hi];
    if (hill.isRock) continue;
    if (hill.biome !== BIOMES.LAND && hill.chunkBiome !== 'land') continue;
    if (isLowerLandBiomeWorldY(map, hill.y)) continue;
    const bumps = getHillBumps(hill);
    const hasBump = bumps.length > 0;
    const dt = hill.diameterTiles || (hill.radius * 2) / ts;
    let score = 0;
    if (dt >= 6 && dt <= 7.5) score += 10;
    else if (dt >= 5) score += 4;
    if (hasBump) score += 8;
    if (score <= 0) continue;
    hillCandidates.push({ hi, score, hasBump, dt });
  }
  hillCandidates.sort((a, b) => b.score - a.score);
  const treeCount = Math.min(12, Math.max(10, hillCandidates.length >= 10 ? 10 + Math.floor(rng() * 3) : hillCandidates.length));
  const picked = hillCandidates.slice(0, treeCount);
  if (picked.length < 10) {
    const extra = map.hills
      .map((h, hi) => ({ h, hi }))
      .filter(({ h }) => !h.isRock && (h.biome === BIOMES.LAND || h.chunkBiome === 'land'))
      .filter(({ h }) => !isLowerLandBiomeWorldY(map, h.y))
      .filter(({ hi }) => !picked.some((p) => p.hi === hi));
    for (let i = 0; picked.length < 10 && i < extra.length; i++) {
      const { h, hi } = extra[Math.floor(rng() * extra.length)];
      if (picked.some((p) => p.hi === hi)) continue;
      const targetD = 6 + rng() * 1;
      h.diameterTiles = targetD;
      h.radius = (targetD * ts) / 2;
      picked.push({ hi, score: 1, hasBump: getHillBumps(h).length > 0, dt: targetD });
    }
  }
  for (let ti = 0; ti < picked.length; ti++) {
    usedTreeHills.add(picked[ti].hi);
    const fruitKind = rng() < 0.6 ? 'banana' : 'coconut';
    placeFruitTreeOnHill(map, picked[ti].hi, fruitKind, rng, items, fruitTrees);
  }

  const lowerBanana = collectLowerBiomeHillIndices(map, rng, 2, usedTreeHills);
  for (let i = 0; i < lowerBanana.length; i++) {
    usedTreeHills.add(lowerBanana[i]);
    placeFruitTreeOnHill(map, lowerBanana[i], 'banana', rng, items, fruitTrees);
  }
  const lowerCoconut = collectLowerBiomeHillIndices(map, rng, 1, usedTreeHills);
  for (let i = 0; i < lowerCoconut.length; i++) {
    usedTreeHills.add(lowerCoconut[i]);
    placeFruitTreeOnHill(map, lowerCoconut[i], 'coconut', rng, items, fruitTrees);
  }

  convertRandomBananaTreesToCoconut(fruitTrees, items, map, rng, 'middle', 2);
  convertRandomBananaTreesToCoconut(fruitTrees, items, map, rng, 'top', 2);
  convertRandomCoconutTreesToBanana(fruitTrees, items, map, rng, 'top', 2);
  convertRandomCoconutTreesToBanana(fruitTrees, items, map, rng, 'middle', 1);

  placeRiverMushroomsAndBushes(map, items, mushroomBushes, rng);

  const lavaLakeFoodMax = placeLavaLakeFood(map, items, rng);

  return {
    items,
    mushroomBushes,
    fruitTrees,
    mudCarrotCaps,
    landBushFoodKinds,
    arcticBushFoodKinds,
    lavaLakeFoodMax
  };
}

function foodRebuildBushKindIndexFromItems(items, prefix) {
  const kinds = [];
  if (!items) return kinds;
  const re = new RegExp('^' + prefix + '(\\d+)$');
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    const m = re.exec(String(f.groupId || ''));
    if (!m) continue;
    const idx = +m[1];
    if (kinds[idx] == null) kinds[idx] = f.kind;
  }
  return kinds;
}

function foodBushKindFromItems(items, prefix, bi) {
  const gid = prefix + bi;
  if (!items) return null;
  for (let i = 0; i < items.length; i++) {
    if (items[i].groupId === gid) return items[i].kind;
  }
  return null;
}

function foodStampBushFoodKinds(map, bushes, layoutKinds, itemPrefix, cacheKey) {
  const fromLayout = layoutKinds || [];
  const fromItems = foodRebuildBushKindIndexFromItems(map.foodItems, itemPrefix);
  const kinds = [];
  let labeled = 0;
  for (let bi = 0; bi < bushes.length; bi++) {
    const kind =
      fromLayout[bi] ||
      fromItems[bi] ||
      foodBushKindFromItems(map.foodItems, itemPrefix, bi) ||
      null;
    kinds[bi] = kind;
    bushes[bi].bushFoodKind = kind;
    if (kind) labeled++;
  }
  map[cacheKey] = kinds;
  return labeled;
}

/** Resolve land + arctic bush → food kind for minimap dots (/sbush). */
function foodEnsureBushFoodKinds(map) {
  const landLabeled = foodStampBushFoodKinds(
    map,
    foodLandBerryBushes(map),
    map._landBushFoodKinds,
    'bush_',
    '_landBushFoodKinds'
  );
  const arcticLabeled = foodStampBushFoodKinds(
    map,
    foodArcticBerryBushes(map),
    map._arcticBushFoodKinds,
    'abush_',
    '_arcticBushFoodKinds'
  );
  return landLabeled + arcticLabeled;
}

/** Minimap dot colors for decorative berry bushes (/sbush). */
function foodBushLabelStyle(kind) {
  switch (kind) {
    case 'blackberry':
    case 'arctic_blackberry':
      return { fill: '#111111' };
    case 'pear':
    case 'arctic_pear':
      return { fill: '#09992f' };
    case 'arctic_nut':
      return { fill: '#8B4513' };
    case 'arctic_cloudberry':
      return { fill: '#9b59b6' };
    default:
      return null;
  }
}

function tryLoadLandFoodLayout(map) {
  try {
    const raw = localStorage.getItem(LAND_FOOD_LAYOUT_CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== LAND_FOOD_LAYOUT_VERSION) return null;
    return data;
  } catch (e) {
    return null;
  }
}

function trySaveLandFoodLayout(map, layout) {
  try {
    localStorage.setItem(
      LAND_FOOD_LAYOUT_CACHE_KEY,
      JSON.stringify(Object.assign({ v: LAND_FOOD_LAYOUT_VERSION }, layout))
    );
  } catch (e) {
    /* ignore */
  }
}

function initDynamicFoodGroups(map) {
  map._dynamicGroupActiveCounts = null;
  map._foodListInFlight = null;
  map._foodListSliding = null;
  map._foodListGrowing = null;
  map._foodListRiverStream = null;
  map._foodListRiverDrift = null;
  map._foodWaterSpotMax = [];
  for (let i = 0; i < map.waterSpots.length; i++) {
    map._foodWaterSpotMax[i] =
      WATER_PELLET_MAX_PER_SPOT_MIN +
      Math.floor(Math.random() * (WATER_PELLET_MAX_PER_SPOT_MAX - WATER_PELLET_MAX_PER_SPOT_MIN + 1));
  }
  map._foodBerrySpawnerMax = [];
  for (let i = 0; i < map.berrySpawners.length; i++) {
    map._foodBerrySpawnerMax[i] =
      FOOD_SPAWNER_MAX_MIN +
      Math.floor(Math.random() * (FOOD_SPAWNER_MAX_MAX - FOOD_SPAWNER_MAX_MIN + 1));
  }
  map._foodPlanktonSpawnerMax = [];
  for (let i = 0; i < map.planktonSpawners.length; i++) {
    map._foodPlanktonSpawnerMax[i] =
      FOOD_SPAWNER_MAX_MIN +
      Math.floor(Math.random() * (FOOD_SPAWNER_MAX_MAX - FOOD_SPAWNER_MAX_MIN + 1));
  }
  map._foodNextSpawnMs = performance.now() + FOOD_DYNAMIC_SPAWN_POLL_MS;
  map._foodNextPovRespawnMs = null;
  map._foodNextIslandRespawnMs = null;
  map._foodNextMudCarrotRegenMs = null;
  map._foodPovPendingSlots = [];
  map._foodIslandPending = [];
  map._foodMudCarrotPending = [];
  map._foodSourceRegenQueues = {};
  map._foodNextOceanMushroomDespawnMs = null;
  map._foodSpawnQueue = [];
  map._foodLavaLakeMax = [];
  const ts = map.tileSize;
  for (let li = 0; li < map.lavaLakes.length; li++) {
    map._foodLavaLakeMax[li] = foodLavaLakeFoodCap(map.lavaLakes[li], ts, Math.random);
  }
}

function foodDynamicGroupCacheKey(groupType, groupIndex) {
  return groupType + ':' + groupIndex;
}

function foodCountsTowardDynamicGroup(f) {
  return (
    f &&
    f.active &&
    FOOD_DYNAMIC_GROUP_TYPES.has(f.groupType) &&
    f.groupIndex != null
  );
}

function foodEnsureDynamicGroupActiveCounts(map, items) {
  if (!map._dynamicGroupActiveCounts) foodRebuildDynamicGroupActiveCounts(map, items);
  return map._dynamicGroupActiveCounts;
}

function foodRebuildDynamicGroupActiveCounts(map, items) {
  const counts = Object.create(null);
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!foodCountsTowardDynamicGroup(f)) continue;
    const key = foodDynamicGroupCacheKey(f.groupType, f.groupIndex);
    counts[key] = (counts[key] | 0) + 1;
  }
  map._dynamicGroupActiveCounts = counts;
  return counts;
}

function foodBumpDynamicGroupActiveCount(map, items, groupType, groupIndex, delta) {
  if (!delta || groupIndex == null || !FOOD_DYNAMIC_GROUP_TYPES.has(groupType)) return;
  const counts = foodEnsureDynamicGroupActiveCounts(map, items);
  const key = foodDynamicGroupCacheKey(groupType, groupIndex);
  const next = (counts[key] | 0) + delta;
  if (next <= 0) delete counts[key];
  else counts[key] = next;
}

function foodIncrementDynamicGroupActive(map, items, f) {
  if (!foodCountsTowardDynamicGroup(f)) return;
  foodBumpDynamicGroupActiveCount(map, items, f.groupType, f.groupIndex, 1);
}

function foodDecrementDynamicGroupActive(map, items, f) {
  if (!f || !f.active || !FOOD_DYNAMIC_GROUP_TYPES.has(f.groupType) || f.groupIndex == null) return;
  foodBumpDynamicGroupActiveCount(map, items, f.groupType, f.groupIndex, -1);
}

function countFoodForDynamicGroup(items, groupType, groupIndex, map) {
  if (map) {
    foodEnsureDynamicGroupActiveCounts(map, items);
    return map._dynamicGroupActiveCounts[foodDynamicGroupCacheKey(groupType, groupIndex)] | 0;
  }
  let n = 0;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active) continue;
    if (f.groupType === groupType && f.groupIndex === groupIndex) n++;
  }
  return n;
}

function foodSpotVisible(map, vb, wi) {
  if (vb == null) return true;
  const ws = map.waterSpots[wi];
  return ws && waterSpotCenterInViewBounds(ws, vb);
}

function foodSpawnerVisible(map, vb, sp) {
  if (vb == null) return true;
  return sp && planktonSpawnerCenterInViewBounds(sp, vb);
}

function foodEnqueueDynamicSpawnJobs(map, items, vb) {
  const queue = [];
  for (let wi = 0; wi < map.waterSpots.length; wi++) {
    if (!foodSpotVisible(map, vb, wi)) continue;
    if (foodSourceRegenPendingCount(map, 'water_spot:' + wi) > 0) continue;
    if (foodDynamicGroupCapacityUsed(map, items, 'water_spot', wi) < map._foodWaterSpotMax[wi]) {
      queue.push({ type: 'water_spot', index: wi });
    }
  }
  for (let si = 0; si < map.berrySpawners.length; si++) {
    if (!foodSpawnerVisible(map, vb, map.berrySpawners[si])) continue;
    if (foodSourceRegenPendingCount(map, 'berry_spawner:' + si) > 0) continue;
    if (foodDynamicGroupCapacityUsed(map, items, 'berry_spawner', si) < map._foodBerrySpawnerMax[si]) {
      queue.push({ type: 'berry_spawner', index: si });
    }
  }
  for (let si = 0; si < map.planktonSpawners.length; si++) {
    if (!foodSpawnerVisible(map, vb, map.planktonSpawners[si])) continue;
    if (foodSourceRegenPendingCount(map, 'plankton_spawner:' + si) > 0) continue;
    if (foodDynamicGroupCapacityUsed(map, items, 'plankton_spawner', si) < map._foodPlanktonSpawnerMax[si]) {
      queue.push({ type: 'plankton_spawner', index: si });
    }
  }
  for (let li = 0; li < map.lavaLakes.length; li++) {
    if (!foodLavaLakeVisible(map, vb, li)) continue;
    if (foodSourceRegenPendingCount(map, 'lava_lake:' + li) > 0) continue;
    const cap = map._foodLavaLakeMax[li];
    if (cap == null) continue;
    if (foodDynamicGroupCapacityUsed(map, items, 'lava_lake', li) < cap) {
      queue.push({ type: 'lava_lake', index: li });
    }
  }
  map._foodSpawnQueue = queue;
}

function foodExecuteDynamicSpawnJob(map, items, nowMs, job) {
  if (!job) return false;
  if (job.type === 'water_spot') {
    const wi = job.index;
    const ws = map.waterSpots[wi];
    if (!ws) return false;
    if (foodDynamicGroupCapacityUsed(map, items, 'water_spot', wi) >= map._foodWaterSpotMax[wi]) return false;
    const pos = foodPickWaterRingTarget(map, ws, wi, items);
    const spawned = foodMakeItem('water_drop', ws.x, ws.y, {
      groupType: 'water_spot',
      groupIndex: wi,
      targetX: pos.targetX,
      targetY: pos.targetY,
      fromX: ws.x,
      fromY: ws.y,
      landed: false,
      spawnStartMs: nowMs
    });
    items.push(spawned);
    foodIncrementDynamicGroupActive(map, items, spawned);
    foodRegisterInFlight(map, items.length - 1);
    return true;
  }
  if (job.type === 'berry_spawner') {
    const si = job.index;
    const sp = map.berrySpawners[si];
    if (!sp) return false;
    if (foodDynamicGroupCapacityUsed(map, items, 'berry_spawner', si) >= map._foodBerrySpawnerMax[si]) return false;
    const pos = foodPickSpawnerRingTarget(map, sp, si, 'berry_spawner', items);
    const spawned = foodMakeItem('berry', sp.cx, sp.cy, {
      groupType: 'berry_spawner',
      groupIndex: si,
      targetX: pos.targetX,
      targetY: pos.targetY,
      fromX: sp.cx,
      fromY: sp.cy,
      landed: false,
      spawnStartMs: nowMs
    });
    items.push(spawned);
    foodIncrementDynamicGroupActive(map, items, spawned);
    foodRegisterInFlight(map, items.length - 1);
    return true;
  }
  if (job.type === 'plankton_spawner') {
    const si = job.index;
    const sp = map.planktonSpawners[si];
    if (!sp) return false;
    if (foodDynamicGroupCapacityUsed(map, items, 'plankton_spawner', si) >= map._foodPlanktonSpawnerMax[si]) return false;
    const pos = foodPickSpawnerRingTarget(map, sp, si, 'plankton_spawner', items);
    const spawned = foodMakeItem('plankton', sp.cx, sp.cy, {
      groupType: 'plankton_spawner',
      groupIndex: si,
      targetX: pos.targetX,
      targetY: pos.targetY,
      fromX: sp.cx,
      fromY: sp.cy,
      landed: false,
      spawnStartMs: nowMs
    });
    items.push(spawned);
    foodIncrementDynamicGroupActive(map, items, spawned);
    foodRegisterInFlight(map, items.length - 1);
    return true;
  }
  if (job.type === 'lava_lake') {
    const li = job.index;
    const lake = map.lavaLakes[li];
    if (!lake) return false;
    const cap = map._foodLavaLakeMax[li];
    if (cap == null || foodDynamicGroupCapacityUsed(map, items, 'lava_lake', li) >= cap) return false;
    const kind = foodPickLavaLakeKind();
    const pos = foodPickLavaLakeScatterPoint(map, lake, li, items, { kind });
    if (!pos) return false;
    let slot = 0;
    const prefix = 'lava_' + li + '_';
    for (let i = 0; i < items.length; i++) {
      const gid = String(items[i].groupId || '');
      if (gid.indexOf(prefix) === 0) slot++;
    }
    const spawned = foodMakeItem(kind, pos.x, pos.y, {
      groupType: 'lava_lake',
      groupIndex: li,
      groupId: prefix + slot,
      respawnMs: foodLavaLakeFoodRespawnMs()
    });
    items.push(spawned);
    foodIncrementDynamicGroupActive(map, items, spawned);
    return true;
  }
  return false;
}

function foodProcessSpawnQueue(map, items, nowMs, maxPerFrame) {
  const queue = map._foodSpawnQueue;
  if (!queue || !queue.length) return;
  const limit = maxPerFrame != null ? maxPerFrame : FOOD_DYNAMIC_SPAWN_PER_FRAME;
  let n = 0;
  while (queue.length > 0 && n < limit) {
    const job = queue.shift();
    if (foodExecuteDynamicSpawnJob(map, items, nowMs, job)) n++;
  }
}

function seedDynamicFoodItems(map) {
  const items = map.foodItems;
  for (let wi = 0; wi < map.waterSpots.length; wi++) {
    const cap = map._foodWaterSpotMax[wi];
    const ws = map.waterSpots[wi];
    for (let k = 0; k < cap; k++) {
      const pos = foodPickWaterRingTarget(map, ws, wi, items);
      items.push(
        foodMakeItem('water_drop', pos.targetX, pos.targetY, {
          groupType: 'water_spot',
          groupIndex: wi,
          targetX: pos.targetX,
          targetY: pos.targetY,
          fromX: ws.x,
          fromY: ws.y,
          x: pos.targetX,
          y: pos.targetY,
          landed: true,
          spawnStartMs: null
        })
      );
      const seedIdx = items.length - 1;
      foodRemoveItemIfInsideHill(map, seedIdx, items[seedIdx], map.tileSize || TILE_SIZE, 0);
    }
  }
  for (let si = 0; si < map.berrySpawners.length; si++) {
    const cap = map._foodBerrySpawnerMax[si];
    const sp = map.berrySpawners[si];
    for (let k = 0; k < cap; k++) {
      const pos = foodPickSpawnerRingTarget(map, sp, si, 'berry_spawner', items);
      items.push(
        foodMakeItem('berry', pos.targetX, pos.targetY, {
          groupType: 'berry_spawner',
          groupIndex: si,
          targetX: pos.targetX,
          targetY: pos.targetY,
          fromX: sp.cx,
          fromY: sp.cy,
          x: pos.targetX,
          y: pos.targetY,
          landed: true,
          spawnStartMs: null
        })
      );
    }
  }
  for (let si = 0; si < map.planktonSpawners.length; si++) {
    const cap = map._foodPlanktonSpawnerMax[si];
    const sp = map.planktonSpawners[si];
    for (let k = 0; k < cap; k++) {
      const pos = foodPickSpawnerRingTarget(map, sp, si, 'plankton_spawner', items);
      items.push(
        foodMakeItem('plankton', pos.targetX, pos.targetY, {
          groupType: 'plankton_spawner',
          groupIndex: si,
          targetX: pos.targetX,
          targetY: pos.targetY,
          fromX: sp.cx,
          fromY: sp.cy,
          x: pos.targetX,
          y: pos.targetY,
          landed: true,
          spawnStartMs: null
        })
      );
    }
  }
  foodRebuildDynamicGroupActiveCounts(map, items);
  for (let li = 0; li < map.lavaLakes.length; li++) {
    const cap = map._foodLavaLakeMax[li];
    if (cap == null) continue;
    const lake = map.lavaLakes[li];
    while (foodDynamicGroupCapacityUsed(map, items, 'lava_lake', li) < cap) {
      const kind = foodPickLavaLakeKind();
      const pos = foodPickLavaLakeScatterPoint(map, lake, li, items, { kind });
      if (!pos) break;
      let slot = 0;
      const prefix = 'lava_' + li + '_';
      for (let i = 0; i < items.length; i++) {
        const gid = String(items[i].groupId || '');
        if (gid.indexOf(prefix) === 0) slot++;
      }
      const spawned = foodMakeItem(kind, pos.x, pos.y, {
        groupType: 'lava_lake',
        groupIndex: li,
        groupId: prefix + slot,
        respawnMs: foodLavaLakeFoodRespawnMs()
      });
      items.push(spawned);
      foodIncrementDynamicGroupActive(map, items, spawned);
    }
  }
}

function foodInFlightSpawnScale(f, nowMs) {
  if (f.mouthPull) return foodMouthPullVisualScale(f, nowMs);
  if (f.burstSpawn && f.spawnStartMs != null) return foodBurstSpawnVisualScale(f, nowMs);
  if (f.spawnStartMs == null || f.landed) return 1;
  if (f.gorillaThrow) return foodGorillaThrowVisualScale(f, nowMs);
  if (f.playerSpit) return foodSpitVisualScale(f, nowMs);
  const flight =
    typeof WATER_PELLET_SPAWN_FLIGHT_MS !== 'undefined' ? WATER_PELLET_SPAWN_FLIGHT_MS : 380;
  const t = Math.min(1, (nowMs - f.spawnStartMs) / flight);
  const e = 1 - Math.pow(1 - t, 3);
  return 0.08 + 0.92 * e;
}

function foodSpitDropSpawnScale(f, nowMs) {
  if (!f.playerSpit || f.spawnStartMs == null || f.landed) return 1;
  return foodInFlightSpawnScale(f, nowMs);
}

function foodDrawOneItem(ctx, f, map, camera, timeSec, playerTier, camX, camY, scale, screenW, screenH) {
  const spec = FOOD_KINDS[f.kind];
  if (!spec) return;
  const ts = map.tileSize;
  const ext = getFoodWorldHalfExtentsPx(ts, timeSec, f, spec);
  const nowMs = performance.now();
  const spawnScale =
    f.mouthPull ||
    f.playerSpit ||
    f.gorillaThrow ||
    f.burstSpawn ||
    (f.spawnStartMs != null && !f.landed)
      ? foodInFlightSpawnScale(f, nowMs)
      : 1;
  const sx = (f.x - camX) * scale + screenW / 2;
  const sy = (f.y - camY) * scale + screenH / 2;
  const sw = ext.halfW * scale * spawnScale;
  const sh = ext.halfH * scale * spawnScale;
  const img = FoodImages.getForTier(f.kind, playerTier);
  if (img && img.width > 0) {
    const ang = f.drawAngleRad != null ? f.drawAngleRad : 0;
    if (spec.noRotate || f.gorillaThrow || Math.abs(ang) < 1e-6) {
      ctx.drawImage(img, sx - sw, sy - sh, sw * 2, sh * 2);
    } else {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      ctx.drawImage(img, -sw, -sh, sw * 2, sh * 2);
      ctx.restore();
    }
  } else {
    const def = FOOD_TYPES[spec.xpKey];
    ctx.fillStyle = def ? def.color : '#fff';
    ctx.beginPath();
    ctx.ellipse(sx, sy, sw, sh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (foodIsDestructibleFoodKind(f.kind) && !f.mouthPull) {
    drawDestructibleFoodHealthBar(ctx, sx, sy, sw, sh, f);
  }
  if (typeof getEntityDamageFlashAlpha === 'function' && typeof drawEntityDamageFlashRing === 'function') {
    const flash = getEntityDamageFlashAlpha(f, nowMs);
    const collR = foodKindRadiusPx(map, f.kind) * scale;
    if (flash > 0.001) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      drawEntityDamageFlashRing(ctx, sx, sy, collR, flash);
      ctx.restore();
    }
  }
}

/** Accumulated separation from bushes, stones, and inedible food (does not move the player). */
function foodSolidObstaclePush(map, player) {
  if (!map || !player) return { dx: 0, dy: 0 };
  const ts = map.tileSize || TILE_SIZE;
  const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
  const eps = FOOD_PLAYER_COLLISION_EPS;
  const margin = contourRadiusWorld + eps + TILE_SIZE * 3;
  const playerTier = foodPlayerFeatureTier(player);
  const px = player.x;
  const py = player.y;
  let dx = 0;
  let dy = 0;

  const bushes = map.mushroomBushes;
  if (bushes && bushes.length) {
    const near = foodQueryMushroomBushIndices(map, px - margin, py - margin, px + margin, py + margin);
    for (let i = 0; i < near.length; i++) {
      const mb = bushes[near[i]];
      if (mb._eatPull) continue;
      if (foodCanConsumeByTier('mushroom_bush', playerTier)) continue;
      const pushed = mushroomBushPushFromCircle(px, py, contourRadiusWorld, eps, mb, ts, null, null, map, false);
      if (pushed.hit) {
        dx += pushed.totalDx;
        dy += pushed.totalDy;
      }
    }
  }

  const stones = map.healingStones;
  if (stones && stones.length) {
    const near = foodQueryHealingStoneIndices(map, px - margin, py - margin, px + margin, py + margin);
    for (let i = 0; i < near.length; i++) {
      const hs = stones[near[i]];
      const pushed = healingStonePushFromCircle(px, py, contourRadiusWorld, eps, hs, ts, null, null);
      if (pushed.hit) {
        dx += pushed.totalDx;
        dy += pushed.totalDy;
      }
    }
  }

  const items = map.foodItems;
  if (items && items.length) {
    const near = foodQueryIndices(map, px - margin, py - margin, px + margin, py + margin);
    if (near) {
      for (let i = 0; i < near.length; i++) {
        const f = items[near[i]];
        if (!f || !f.active || !f.landed) continue;
        if (foodCanConsumeByTier(f.kind, playerTier)) continue;
        const pushed = foodPushPlayerFromFoodCircle(px, py, contourRadiusWorld, eps, map, f, ts, null, null);
        if (pushed.hit) {
          dx += pushed.totalDx;
          dy += pushed.totalDy;
        }
      }
    }
  }

  return { dx, dy };
}

/** Move the player to the rim of overlapping bushes, stones, and inedible food. */
function foodEjectPlayerFromSolidObstacles(map, player) {
  if (!map || !player) return;
  const ts = map.tileSize || TILE_SIZE;
  const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
  const eps = FOOD_PLAYER_COLLISION_EPS;
  const margin = contourRadiusWorld + eps + TILE_SIZE * 3;
  const playerTier = foodPlayerFeatureTier(player);
  let px = player.x;
  let py = player.y;

  const bushes = map.mushroomBushes;
  if (bushes && bushes.length) {
    const near = foodQueryMushroomBushIndices(map, px - margin, py - margin, px + margin, py + margin);
    for (let i = 0; i < near.length; i++) {
      const mb = bushes[near[i]];
      if (foodCanConsumeByTier('mushroom_bush', playerTier)) continue;
      const pushed = mushroomBushPushFromCircle(px, py, contourRadiusWorld, eps, mb, ts, null, null, map, false);
      if (pushed.hit) {
        px += pushed.totalDx;
        py += pushed.totalDy;
      }
    }
  }

  const stones = map.healingStones;
  if (stones && stones.length) {
    const near = foodQueryHealingStoneIndices(map, px - margin, py - margin, px + margin, py + margin);
    for (let i = 0; i < near.length; i++) {
      const hs = stones[near[i]];
      const pushed = healingStonePushFromCircle(px, py, contourRadiusWorld, eps, hs, ts, null, null);
      if (pushed.hit) {
        px += pushed.totalDx;
        py += pushed.totalDy;
      }
    }
  }

  const items = map.foodItems;
  if (items && items.length) {
    const near = foodQueryIndices(map, px - margin, py - margin, px + margin, py + margin);
    if (near) {
      for (let i = 0; i < near.length; i++) {
        const f = items[near[i]];
        if (!f || !f.active || !f.landed) continue;
        if (foodCanConsumeByTier(f.kind, playerTier)) continue;
        const pushed = foodPushPlayerFromFoodCircle(px, py, contourRadiusWorld, eps, map, f, ts, null, null);
        if (pushed.hit) {
          px += pushed.totalDx;
          py += pushed.totalDy;
        }
      }
    }
  }

  player.x = px;
  player.y = py;
}

const FoodSystem = {
  init(map) {
    let layout = tryLoadLandFoodLayout(map);
    if (!layout) {
      const generated = generateLandFoodStaticLayout(map);
      layout = {
        staticItems: generated.items,
        mushroomBushes: generated.mushroomBushes,
        fruitTrees: generated.fruitTrees,
        mudCarrotCaps: generated.mudCarrotCaps,
        landBushFoodKinds: generated.landBushFoodKinds,
        arcticBushFoodKinds: generated.arcticBushFoodKinds,
        lavaLakeFoodMax: generated.lavaLakeFoodMax
      };
      trySaveLandFoodLayout(map, layout);
    }
    map.mushroomBushes = [];
    foodInitMushroomBushes(map);
    map.healingStones = [];
    foodInitHealingStones(map);
    map.fruitTrees = (layout.fruitTrees || []).map((tree) => {
      const hill = map.hills[tree.hillIndex];
      if (!hill) return tree;
      const trng = seededRandom(88301 + tree.hillIndex * 173);
      const fruitMax =
        tree.fruitMax != null
          ? tree.fruitMax
          : (() => {
              let n = 0;
              const gid = 'ftree_' + tree.hillIndex;
              for (let i = 0; i < (layout.staticItems || []).length; i++) {
                if (layout.staticItems[i].groupId === gid) n++;
              }
              return n > 0 ? n : 20;
            })();
      return {
        hillIndex: tree.hillIndex,
        fruitKind: tree.fruitKind,
        fruitMax,
        bush: buildFruitTreeBushAt(hill, trng)
      };
    });
    map._foodMudCarrotMax = (layout.mudCarrotCaps || []).slice();
    if (!map._foodMudCarrotMax.length && map.mudPatches.length) {
      map._foodMudCarrotMax = map.mudPatches.map(() => 3 + Math.floor(Math.random() * 3));
    }
    map.foodItems = (layout.staticItems || []).map((s) => {
      const item = Object.assign({}, s);
      const spec = FOOD_KINDS[item.kind];
      if (item.homeX == null) item.homeX = item.x;
      if (item.homeY == null) item.homeY = item.y;
      if (item.kind === 'carrot' && item.groupId && String(item.groupId).indexOf('mud_') === 0) {
        item.mudIndex = parseInt(String(item.groupId).slice(4), 10);
      }
      if (spec && item.pulsePhaseRad == null) assignFoodPulseParams(item, spec, map.tileSize);
      if (item.kind === 'banana' || item.kind === 'coconut') {
        item.minDiamTiles = spec.minSize;
        item.maxDiamTiles = spec.minSize * FOOD_PULSE_MAX_OVER_MIN;
      }
      if (item.kind === 'watermelon' || item.kind === 'watermelon_slice') {
        delete item.minDiamTiles;
        delete item.maxDiamTiles;
        delete item.pulseMinDiamTiles;
        delete item.pulseMaxDiamTiles;
        assignFoodPulseParams(item, spec, map.tileSize);
      }
      foodEnsureWaterFeedState(item);
      return item;
    });
    initDynamicFoodGroups(map);
    if (layout.lavaLakeFoodMax && layout.lavaLakeFoodMax.length) {
      map._foodLavaLakeMax = layout.lavaLakeFoodMax.slice();
    }
    foodEnsureLavaLakeFoodAtInit(map);
    foodInitRiverStreams(map, map.foodItems);
    seedDynamicFoodItems(map);
    foodBootstrapFruitTreeRegen(map, map.foodItems);
    foodRebuildSpatialGrid(map);
    foodRebuildActiveItemLists(map, map.foodItems);
    foodRebuildMushroomBushGrid(map);
    foodRebuildHealingStoneGrid(map);
    FoodImages.prewarmAll();
    map._foodSpawnQueue = [];
    map._foodLastUpdateMs = performance.now();
    map._landBushFoodKinds =
      layout.landBushFoodKinds && layout.landBushFoodKinds.length
        ? layout.landBushFoodKinds.slice()
        : null;
    map._arcticBushFoodKinds =
      layout.arcticBushFoodKinds && layout.arcticBushFoodKinds.length
        ? layout.arcticBushFoodKinds.slice()
        : null;
    foodEnsureBushFoodKinds(map);
  },

  ensureBushFoodKinds(map) {
    return foodEnsureBushFoodKinds(map);
  },

  drawMinimapBushLabels(ctx, map, scaleX, scaleY) {
    const bushes = foodLandBerryBushes(map).concat(foodArcticBerryBushes(map));
    if (!bushes.length) return;
    ctx.save();
    for (let i = 0; i < bushes.length; i++) {
      const bush = bushes[i];
      const style = foodBushLabelStyle(bush.bushFoodKind);
      if (!style) continue;
      const mx = bush.cx * scaleX;
      const my = bush.cy * scaleY;
      ctx.fillStyle = style.fill;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  },

  getCameraViewBounds(camera, screenW, screenH) {
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    return {
      left: camX - screenW / 2 / scale,
      right: camX + screenW / 2 / scale,
      top: camY - screenH / 2 / scale,
      bottom: camY + screenH / 2 / scale
    };
  },

  getViewBounds(camera, screenW, screenH, marginPx) {
    return getWaterPelletViewBounds(camera, screenW, screenH, marginPx != null ? marginPx : FOOD_VIEW_MARGIN_PX);
  },

  getLoadBounds(camera, screenW, screenH) {
    return this.getViewBounds(camera, screenW, screenH, FOOD_LOAD_MARGIN_PX);
  },

  applyRiverDriftOnce(map, dt) {
    foodApplyRiverDriftOnce(map, dt);
  },

  applyCauseWaveDrift(map, waves, dt, viewBounds, hitTestFn, velocityFn) {
    foodApplyCauseWaveDrift(map, waves, dt, viewBounds, hitTestFn, velocityFn);
  },

  collectHillPinnedFoodBodies(map, player, x, y) {
    const items = map && map.foodItems;
    if (!items || !items.length || !player) return [];
    const ts = map.tileSize || TILE_SIZE;
    const contourR = foodPlayerContourRadiusWorld(player, ts);
    const playerTier = foodPlayerFeatureTier(player);
    const margin = contourR + TILE_SIZE * 2;
    const indices = foodQueryIndices(map, x - margin, y - margin, x + margin, y + margin);
    if (!indices) return [];
    const bodies = [];
    for (let i = 0; i < indices.length; i++) {
      const idx = indices[i];
      const f = items[idx];
      if (!f || !f.active || !f.landed) continue;
      if (foodCanConsumeByTier(f.kind, playerTier)) continue;
      const body = foodGetCollisionCircle(map, f, ts);
      if (Math.hypot(x - body.x, y - body.y) > body.r + contourR + 10) continue;
      if (!foodItemAgainstHill(map, f, body.r)) continue;
      if (f.kind === 'banana' || f.kind === 'coconut') continue;
      bodies.push({ x: body.x, y: body.y, r: body.r });
    }
    return bodies;
  },

  resolvePlayerMushroomBushCollision(map, x, y, angle, spriteMeta, player, iceSliding, dt, prevX, prevY) {
    const list = map.mushroomBushes;
    if (!list || !list.length || !player) return { x, y };
    const step = dt != null && dt > 0 ? dt : 1 / 60;
    const ts = map.tileSize || TILE_SIZE;
    const playerTier = foodPlayerFeatureTier(player);
    const canConsume = foodCanConsumeByTier('mushroom_bush', playerTier);
    const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
    const eps = FOOD_PLAYER_COLLISION_EPS;
    const margin = contourRadiusWorld + eps + TILE_SIZE * 2;
    let px = x;
    let py = y;
    const frameDx = prevX != null ? px - prevX : 0;
    const frameDy = prevY != null ? py - prevY : 0;
    const isDashing = player._dashPeakSpeed > 0;
    const isBlackDragon = foodPlayerIsBlackDragon(player);
    if (!isDashing) destructibleEdibleClearDashBounceSnap(player);
    const contactByIdx = new Map();

    const nearIdx = foodQueryMushroomBushIndices(map, px - margin, py - margin, px + margin, py + margin);
    if (!nearIdx.length) return { x, y };

    for (let ni = 0; ni < nearIdx.length; ni++) {
      const idx = nearIdx[ni];
      const mb = list[idx];
      if (mb._eatPull) continue;
      const pushed = mushroomBushPushFromCircle(
        px,
        py,
        contourRadiusWorld,
        eps,
        mb,
        ts,
        prevX,
        prevY,
        map,
        canConsume
      );
      if (!pushed.hit) continue;
      contactByIdx.set(idx, {
        mb,
        push: { dx: pushed.totalDx, dy: pushed.totalDy }
      });
    }

    let maxSlowRate = 0;
    let dragged = false;
    let edibleHitTriggered = false;
    const collisionNowMs = performance.now();
    contactByIdx.forEach(function (hit, bushIdx) {
      if (isBlackDragon) {
        if (hit.push.dx !== 0 || hit.push.dy !== 0) {
          blackDragonInstantDestructibleConsume(hit.mb, player, collisionNowMs, {
            drainSec: BLACK_DRAGON_MUSHROOM_BUSH_DRAIN_SEC,
            skipCooldown: true
          });
        }
        return;
      }
      if (canConsume) {
        const pen = Math.hypot(hit.push.dx, hit.push.dy);
        const onCooldown = destructibleObstacleHitOnCooldown(hit.mb, collisionNowMs);
        if (isDashing && !onCooldown) {
          const bounced = destructibleFoodApplyEdibleBounce(
            hit.mb,
            map,
            null,
            player,
            px,
            py,
            hit.push,
            !!iceSliding,
            step,
            frameDx,
            frameDy,
            true,
            function (ob, mdx, mdy) {
              moveMushroomBushBy(ob, mdx, mdy, map);
            }
          );
          if (bounced.moved || pen > 0.25) {
            mushroomBushTryHit(hit.mb, player, collisionNowMs, map, bushIdx);
          }
          if (!edibleHitTriggered && (bounced.moved || pen > 0.25)) {
            if (typeof player.triggerMushroomBushSpeedEnvelope === 'function') {
              player.triggerMushroomBushSpeedEnvelope(true);
            }
            edibleHitTriggered = true;
          }
          if (bounced.moved) dragged = true;
        } else {
          const friction = destructibleFoodApplyHeavyPhysics(
            hit.mb,
            map,
            null,
            player,
            px,
            py,
            hit.push,
            !!iceSliding,
            step,
            frameDx,
            frameDy,
            true,
            function (ob, mdx, mdy) {
              moveMushroomBushBy(ob, mdx, mdy, map);
            }
          );
          if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
          if (friction.moved) dragged = true;
          if (!onCooldown && (pen > 0.25 || friction.moved)) {
            mushroomBushTryHit(hit.mb, player, collisionNowMs, map, bushIdx);
          }
        }
      } else {
        const friction = mushroomBushApplyHeavyPhysics(
          hit.mb,
          player,
          px,
          py,
          hit.push,
          !!iceSliding,
          step,
          frameDx,
          frameDy,
          map
        );
        if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
        if (friction.moved) dragged = true;
      }
    });

    if (!contactByIdx.size) return { x, y };

    let sepSmooth = isDashing
      ? FOOD_PLAYER_COLLISION_SMOOTH
      : dragged
        ? FOOD_PLAYER_COLLISION_DRAG_SMOOTH
        : FOOD_PLAYER_COLLISION_SMOOTH;
    if (isBlackDragon) sepSmooth *= BLACK_DRAGON_MUSHROOM_PLAYER_SEP_MULT;
    for (let pass = 0; pass < FOOD_PLAYER_COLLISION_MAX_PASSES; pass++) {
      const cwx = px;
      const cwy = py;
      let totalDx = 0;
      let totalDy = 0;
      const indices = foodQueryMushroomBushIndices(
        map,
        cwx - margin,
        cwy - margin,
        cwx + margin,
        cwy + margin
      );
      for (let ni = 0; ni < indices.length; ni++) {
        const mb = list[indices[ni]];
        if (mb._eatPull || (isBlackDragon && mb._blackDragonConsumePending)) continue;
        const pushed = mushroomBushPushFromCircle(
          cwx,
          cwy,
          contourRadiusWorld,
          eps,
          mb,
          ts,
          prevX,
          prevY,
          map,
          canConsume
        );
        if (!pushed.hit) continue;
        totalDx += pushed.totalDx;
        totalDy += pushed.totalDy;
      }
      if (totalDx === 0 && totalDy === 0) break;
      const pushMag = Math.hypot(totalDx, totalDy);
      if (pass > 0 && pushMag < FOOD_PLAYER_COLLISION_MIN_PASS_PUSH) break;
      px += totalDx * sepSmooth;
      py += totalDy * sepSmooth;
    }

    if (maxSlowRate > 0 && !foodPlayerIsBlackDragon(player)) {
      foodApplyPlayerDragSlowdown(player, !!iceSliding, maxSlowRate);
      const keep = 1 - maxSlowRate;
      player._foodDragMult =
        player._foodDragMult != null && player._foodDragMult < 1
          ? Math.min(player._foodDragMult, keep)
          : keep;
    }

    return { x: px, y: py };
  },

  /** Destructible food the player can eat (e.g. conch): same physics as mushroom bushes. */
  resolvePlayerDestructibleEdibleFoodCollision(map, x, y, player, iceSliding, dt, prevX, prevY) {
    const items = map.foodItems;
    if (!items || !items.length || !player) return { x, y };
    const step = dt != null && dt > 0 ? dt : 1 / 60;
    const ts = map.tileSize || TILE_SIZE;
    const playerTier = foodPlayerFeatureTier(player);
    const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
    const eps = FOOD_PLAYER_COLLISION_EPS;
    const margin = contourRadiusWorld + eps + TILE_SIZE * 2;
    let px = x;
    let py = y;
    const frameDx = prevX != null ? px - prevX : 0;
    const frameDy = prevY != null ? py - prevY : 0;
    const isDashing = player._dashPeakSpeed > 0;
    if (!isDashing) destructibleEdibleClearDashBounceSnap(player);
    const contactByIdx = new Map();

    const probeIndices = foodQueryIndices(map, px - margin, py - margin, px + margin, py + margin);
    if (probeIndices) {
      for (let i = 0; i < probeIndices.length; i++) {
        const idx = probeIndices[i];
        const f = items[idx];
        if (!f || !f.active || !f.landed || f.mouthPull) continue;
        if (!foodIsDestructibleEdibleForPlayer(f, playerTier)) continue;

        const pushed = foodPushPlayerFromDestructibleRamCircle(
          px,
          py,
          contourRadiusWorld,
          eps,
          map,
          f,
          ts,
          prevX,
          prevY
        );
        if (!pushed.hit) continue;
        contactByIdx.set(idx, {
          f,
          push: { dx: pushed.totalDx, dy: pushed.totalDy }
        });
      }
    }

    if (!contactByIdx.size) return { x, y };

    let maxSlowRate = 0;
    let dragged = false;
    let edibleHitTriggered = false;
    const collisionNowMs = performance.now();
    contactByIdx.forEach(function (hit, foodIdx) {
      if (hit.f.mouthPull) return;
      const pen = Math.hypot(hit.push.dx, hit.push.dy);
      if (foodPlayerIsBlackDragon(player)) {
        if (pen > 0.02) blackDragonInstantDestructibleConsume(hit.f, player, collisionNowMs);
        return;
      }
      const onCooldown = destructibleObstacleHitOnCooldown(hit.f, collisionNowMs);
      if (isDashing && !onCooldown) {
        const bounced = destructibleFoodApplyEdibleBounce(
          hit.f,
          map,
          foodIdx,
          player,
          px,
          py,
          hit.push,
          !!iceSliding,
          step,
          frameDx,
          frameDy,
          true
        );
        if (bounced.moved || pen > 0.25) {
          foodDestructibleFoodTryHit(map, foodIdx, hit.f, player, collisionNowMs);
        }
        if (!edibleHitTriggered && (bounced.moved || pen > 0.25)) {
          if (typeof player.triggerMushroomBushSpeedEnvelope === 'function') {
            player.triggerMushroomBushSpeedEnvelope(true);
          }
          edibleHitTriggered = true;
        }
        if (bounced.moved) dragged = true;
      } else {
        const friction = destructibleFoodApplyHeavyPhysics(
          hit.f,
          map,
          foodIdx,
          player,
          px,
          py,
          hit.push,
          !!iceSliding,
          step,
          frameDx,
          frameDy,
          true
        );
        if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
        if (friction.moved) dragged = true;
        if (!onCooldown && (pen > 0.25 || friction.moved)) {
          foodDestructibleFoodTryHit(map, foodIdx, hit.f, player, collisionNowMs);
        }
      }
    });

    const sepSmooth = isDashing
      ? FOOD_PLAYER_COLLISION_SMOOTH
      : dragged
        ? FOOD_PLAYER_COLLISION_DRAG_SMOOTH
        : FOOD_PLAYER_COLLISION_SMOOTH;
    for (let pass = 0; pass < FOOD_PLAYER_COLLISION_MAX_PASSES; pass++) {
      const cwx = px;
      const cwy = py;
      let totalDx = 0;
      let totalDy = 0;
      const indices = foodQueryIndices(map, cwx - margin, cwy - margin, cwx + margin, cwy + margin);
      if (!indices) break;
      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i];
        const f = items[idx];
        if (!f || !f.active || !f.landed) continue;
        if (!foodIsDestructibleEdibleForPlayer(f, playerTier)) continue;
        const pushed = foodPushPlayerFromDestructibleRamCircle(
          cwx,
          cwy,
          contourRadiusWorld,
          eps,
          map,
          f,
          ts,
          prevX,
          prevY
        );
        if (!pushed.hit) continue;
        totalDx += pushed.totalDx;
        totalDy += pushed.totalDy;
      }
      if (totalDx === 0 && totalDy === 0) break;
      const pushMag = Math.hypot(totalDx, totalDy);
      if (pass > 0 && pushMag < FOOD_PLAYER_COLLISION_MIN_PASS_PUSH) break;
      px += totalDx * sepSmooth;
      py += totalDy * sepSmooth;
    }

    if (maxSlowRate > 0) {
      foodApplyPlayerDragSlowdown(player, !!iceSliding, maxSlowRate);
      const keep = 1 - maxSlowRate;
      player._foodDragMult =
        player._foodDragMult != null && player._foodDragMult < 1
          ? Math.min(player._foodDragMult, keep)
          : keep;
    }

    return { x: px, y: py };
  },

  /**
   * Healing stones: same circle collision as non-edible food, then separate the player.
   * Stones take a weaker shove than pellets (lower coupling / max slide).
   */
  resolvePlayerHealingStoneCollision(map, x, y, player, iceSliding, dt, prevX, prevY) {
    const list = map.healingStones;
    if (!list || !list.length || !player) return { x, y };
    const step = dt != null && dt > 0 ? dt : 1 / 60;
    const ts = map.tileSize || TILE_SIZE;
    const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
    const eps = FOOD_PLAYER_COLLISION_EPS;
    const margin = contourRadiusWorld + eps + TILE_SIZE * 3;
    let px = x;
    let py = y;
    const frameDx = prevX != null ? px - prevX : 0;
    const frameDy = prevY != null ? py - prevY : 0;
    const frameMag = Math.hypot(frameDx, frameDy);
    const forceYield =
      player._foodUpgradeOverlapGraceUntil != null &&
      performance.now() < player._foodUpgradeOverlapGraceUntil;
    const contactByIdx = new Map();

    const nearIdx = foodQueryHealingStoneIndices(map, px - margin, py - margin, px + margin, py + margin);
    if (!nearIdx.length) return { x, y };

    for (let ni = 0; ni < nearIdx.length; ni++) {
      const idx = nearIdx[ni];
      const hs = list[idx];
      const pushed = healingStonePushFromCircle(
        px,
        py,
        contourRadiusWorld,
        eps,
        hs,
        ts,
        forceYield ? null : prevX,
        forceYield ? null : prevY
      );
      if (!pushed.hit) continue;
      const pen = Math.hypot(pushed.totalDx, pushed.totalDy);
      const staticOverlap =
        forceYield ||
        (pen >= FOOD_STATIC_OVERLAP_PEN_PX &&
          (frameMag < 1.5 || pen >= frameMag * 1.35 + FOOD_STATIC_OVERLAP_PEN_PX * 0.35));
      contactByIdx.set(idx, {
        hs,
        push: { dx: pushed.totalDx, dy: pushed.totalDy },
        staticOverlap
      });
    }

    if (!contactByIdx.size) return { x, y };

    let maxSlowRate = 0;
    let dragged = false;
    let anyStatic = false;
    contactByIdx.forEach(function (hit) {
      if (forceYield && hit.staticOverlap) {
        anyStatic = true;
        if (healingStoneYieldFromPlayerOverlap(map, hit.hs, px, py, contourRadiusWorld, eps)) {
          dragged = true;
        }
      }
      const friction = healingStoneApplyFrictionPhysics(
        hit.hs,
        player,
        px,
        py,
        hit.push,
        !!iceSliding,
        step,
        frameDx,
        frameDy,
        map
      );
      if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
      if (friction.moved) dragged = true;
    });

    if (anyStatic) {
      if (maxSlowRate > 0) {
        foodApplyPlayerDragSlowdown(player, !!iceSliding, maxSlowRate);
        const keep = 1 - maxSlowRate;
        player._foodDragMult =
          player._foodDragMult != null && player._foodDragMult < 1
            ? Math.min(player._foodDragMult, keep)
            : keep;
      }
      return { x: px, y: py };
    }

    const smooth = dragged ? FOOD_PLAYER_COLLISION_DRAG_SMOOTH : FOOD_PLAYER_COLLISION_SMOOTH;
    let sepBudget = Math.max(FOOD_PLAYER_MAX_SEP_PER_FRAME, frameMag + 2);
    for (let pass = 0; pass < FOOD_PLAYER_COLLISION_MAX_PASSES; pass++) {
      if (sepBudget <= 0) break;
      const cwx = px;
      const cwy = py;
      let totalDx = 0;
      let totalDy = 0;
      const indices = foodQueryHealingStoneIndices(
        map,
        cwx - margin,
        cwy - margin,
        cwx + margin,
        cwy + margin
      );
      for (let ni = 0; ni < indices.length; ni++) {
        const hs = list[indices[ni]];
        const pushed = healingStonePushFromCircle(
          cwx,
          cwy,
          contourRadiusWorld,
          eps,
          hs,
          ts,
          frameMag < 1.5 ? null : prevX,
          frameMag < 1.5 ? null : prevY
        );
        if (!pushed.hit) continue;
        totalDx += pushed.totalDx;
        totalDy += pushed.totalDy;
      }
      if (totalDx === 0 && totalDy === 0) break;
      const pushMag = Math.hypot(totalDx, totalDy);
      if (pass > 0 && pushMag < FOOD_PLAYER_COLLISION_MIN_PASS_PUSH) break;
      let applyDx = totalDx * smooth;
      let applyDy = totalDy * smooth;
      const applyMag = Math.hypot(applyDx, applyDy);
      if (applyMag > sepBudget && applyMag > 1e-6) {
        const s = sepBudget / applyMag;
        applyDx *= s;
        applyDy *= s;
      }
      px += applyDx;
      py += applyDy;
      sepBudget -= Math.hypot(applyDx, applyDy);
    }

    if (maxSlowRate > 0) {
      foodApplyPlayerDragSlowdown(player, !!iceSliding, maxSlowRate);
      const keep = 1 - maxSlowRate;
      player._foodDragMult =
        player._foodDragMult != null && player._foodDragMult < 1
          ? Math.min(player._foodDragMult, keep)
          : keep;
    }

    return { x: px, y: py };
  },

  /**
   * Non-edible food: circle collision, move food with player velocity, then separate player.
   * Spawn/upgrade overlaps move the food (not the player) to avoid teleports.
   */
  resolvePlayerNonEdibleFoodCollision(map, x, y, player, timeSec, iceSliding, dt, prevX, prevY) {
    const items = map.foodItems;
    if (!items || !items.length || !player) return { x, y };
    const step = dt != null && dt > 0 ? dt : 1 / 60;
    const ts = map.tileSize || TILE_SIZE;
    const playerTier = foodPlayerFeatureTier(player);
    const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
    const eps = FOOD_PLAYER_COLLISION_EPS;
    const margin = contourRadiusWorld + eps + TILE_SIZE * 2;
    let px = x;
    let py = y;
    const frameDx = prevX != null ? px - prevX : 0;
    const frameDy = prevY != null ? py - prevY : 0;
    const riverMotion = foodFrameMotionWithoutRiver(map, player, frameDx, frameDy, step);
    const frameMag = riverMotion.mag;
    const sweepPrevX = prevX != null ? px - riverMotion.dx : prevX;
    const sweepPrevY = prevY != null ? py - riverMotion.dy : prevY;
    const forceYield =
      player._foodUpgradeOverlapGraceUntil != null &&
      performance.now() < player._foodUpgradeOverlapGraceUntil;
    const contactByIdx = new Map();

    const probeIndices = foodQueryIndices(map, px - margin, py - margin, px + margin, py + margin);
    if (probeIndices) {
      for (let i = 0; i < probeIndices.length; i++) {
        const idx = probeIndices[i];
        const f = items[idx];
        if (!f || !f.active || !f.landed) continue;
        if (foodCanConsumeByTier(f.kind, playerTier) && !foodIsDestructibleFoodKind(f.kind)) continue;
        if (foodIsDestructibleEdibleForPlayer(f, playerTier)) continue;

        const pushed = foodPushPlayerFromFoodCircle(
          px,
          py,
          contourRadiusWorld,
          eps,
          map,
          f,
          ts,
          forceYield ? null : sweepPrevX,
          forceYield ? null : sweepPrevY
        );
        if (!pushed.hit) continue;
        const pen = Math.hypot(pushed.totalDx, pushed.totalDy);
        /** Deep overlap vs little approach, or post-upgrade grace: food yields, player stays. */
        const staticOverlap =
          forceYield ||
          (pen >= FOOD_STATIC_OVERLAP_PEN_PX &&
            (frameMag < 1.5 || pen >= frameMag * 1.35 + FOOD_STATIC_OVERLAP_PEN_PX * 0.35));
        contactByIdx.set(idx, {
          f,
          push: { dx: pushed.totalDx, dy: pushed.totalDy },
          staticOverlap,
          pen
        });
      }
    }

    if (!contactByIdx.size) return { x, y };

    let maxSlowRate = 0;
    let dragged = false;
    let anyStatic = false;
    const hillPinnedHits = [];
    contactByIdx.forEach(function (hit, idx) {
      const body = foodGetCollisionCircle(map, hit.f, ts);
      // Tree fruit must never use hill-pin resolve — it fights the climber and shakes the camera.
      if (
        foodItemAgainstHill(map, hit.f, body.r) &&
        hit.f.kind !== 'banana' &&
        hit.f.kind !== 'coconut'
      ) {
        hillPinnedHits.push({ f: hit.f, idx });
        return;
      }
      if (foodIsDestructibleFoodWithHealth(hit.f)) {
        const heavy = destructibleFoodApplyHeavyPhysics(
          hit.f,
          map,
          idx,
          player,
          px,
          py,
          hit.push,
          !!iceSliding,
          step,
          frameDx,
          frameDy
        );
        if (heavy.slowRate > maxSlowRate) maxSlowRate = heavy.slowRate;
        if (heavy.moved) dragged = true;
        return;
      }
      if (hit.staticOverlap) {
        anyStatic = true;
        if (foodYieldFromPlayerOverlap(map, hit.f, idx, px, py, contourRadiusWorld, eps)) {
          dragged = true;
        }
      }
      const friction = foodApplyFrictionPhysics(
        hit.f,
        player,
        px,
        py,
        hit.push,
        !!iceSliding,
        step,
        frameDx,
        frameDy,
        map,
        idx
      );
      if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
      if (friction.moved) {
        dragged = true;
        foodGridUpdateItemPosition(map, idx, friction.oldX, friction.oldY);
      }
    });

    if (hillPinnedHits.length) {
      const resolved = foodResolveHillPinnedContacts(
        map,
        px,
        py,
        prevX,
        prevY,
        contourRadiusWorld,
        eps,
        hillPinnedHits,
        ts
      );
      px = resolved.x;
      py = resolved.y;
      if (maxSlowRate > 0) {
        foodApplyPlayerDragSlowdown(player, !!iceSliding, maxSlowRate);
        const keep = 1 - maxSlowRate;
        player._foodDragMult =
          player._foodDragMult != null && player._foodDragMult < 1
            ? Math.min(player._foodDragMult, keep)
            : keep;
      }
      if (hillPinnedHits.length === contactByIdx.size) return { x: px, y: py };
    }

    /** Keep the player still for spawn/upgrade/deep overlaps; food takes the separation. */
    if (anyStatic) {
      if (maxSlowRate > 0) {
        foodApplyPlayerDragSlowdown(player, !!iceSliding, maxSlowRate);
        const keep = 1 - maxSlowRate;
        player._foodDragMult =
          player._foodDragMult != null && player._foodDragMult < 1
            ? Math.min(player._foodDragMult, keep)
            : keep;
      }
      return { x: px, y: py };
    }

    const smooth = dragged ? FOOD_PLAYER_COLLISION_DRAG_SMOOTH : FOOD_PLAYER_COLLISION_SMOOTH;
    let sepBudget = Math.max(FOOD_PLAYER_MAX_SEP_PER_FRAME, frameMag + 2);
    for (let pass = 0; pass < FOOD_PLAYER_COLLISION_MAX_PASSES; pass++) {
      if (sepBudget <= 0) break;
      const cwx = px;
      const cwy = py;
      let totalDx = 0;
      let totalDy = 0;
      const indices = foodQueryIndices(map, cwx - margin, cwy - margin, cwx + margin, cwy + margin);
      if (!indices) break;

      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i];
        const f = items[idx];
        if (!f || !f.active || !f.landed) continue;
        if (foodCanConsumeByTier(f.kind, playerTier) && !foodIsDestructibleFoodKind(f.kind)) continue;
        if (foodIsDestructibleEdibleForPlayer(f, playerTier)) continue;

        const pushed = foodPushPlayerFromFoodCircle(
          cwx,
          cwy,
          contourRadiusWorld,
          eps,
          map,
          f,
          ts,
          /** Ignore segment sweeps for deep static overlaps — they cause teleports. */
          frameMag < 1.5 ? null : sweepPrevX,
          frameMag < 1.5 ? null : sweepPrevY
        );
        if (!pushed.hit) continue;
        totalDx += pushed.totalDx;
        totalDy += pushed.totalDy;
      }

      if (totalDx === 0 && totalDy === 0) break;
      const pushMag = Math.hypot(totalDx, totalDy);
      if (pass > 0 && pushMag < FOOD_PLAYER_COLLISION_MIN_PASS_PUSH) break;
      let applyDx = totalDx * smooth;
      let applyDy = totalDy * smooth;
      const applyMag = Math.hypot(applyDx, applyDy);
      if (applyMag > sepBudget && applyMag > 1e-6) {
        const s = sepBudget / applyMag;
        applyDx *= s;
        applyDy *= s;
      }
      px += applyDx;
      py += applyDy;
      sepBudget -= Math.hypot(applyDx, applyDy);
    }

    if (maxSlowRate > 0) {
      foodApplyPlayerDragSlowdown(player, !!iceSliding, maxSlowRate);
      const keep = 1 - maxSlowRate;
      player._foodDragMult =
        player._foodDragMult != null && player._foodDragMult < 1
          ? Math.min(player._foodDragMult, keep)
          : keep;
    }

    return { x: px, y: py };
  },

  update(map, nowMs, viewBounds, timeSec, povBounds, player) {
    const items = map.foodItems;
    const ts = map.tileSize || TILE_SIZE;
    const flight = WATER_PELLET_SPAWN_FLIGHT_MS;
    const dt =
      map._foodLastUpdateMs != null ? Math.min(0.05, (nowMs - map._foodLastUpdateMs) / 1000) : 0;
    map._foodLastUpdateMs = nowMs;
    const vb = viewBounds;
    foodGridEnsure(map);
    foodRepairFlightAndGridState(map, items, nowMs);
    foodProcessWhaleDiveBurstQueue(map, nowMs);
    const inFlightList = foodListEnsure(map, '_foodListInFlight');

    if (player) foodProcessElephantAbilityVacuum(map, player, nowMs);
    if (player) foodProcessBearClawSlashHits(map, player, nowMs);

    foodUpdateDestructibleFoodItems(map, dt > 0 ? dt : 1 / 60);

    const mbList = map.mushroomBushes;
    if (mbList && mbList.length) {
      for (let mi = mbList.length - 1; mi >= 0; mi--) {
        mushroomBushUpdateHealth(map, mbList[mi], mi, dt > 0 ? dt : 1 / 60);
      }
    }

    if (inFlightList.length) {
      for (let fi = 0; fi < inFlightList.length; fi++) {
        const i = inFlightList[fi];
        const f = items[i];
        if (!f || !f.active) {
          foodListSwapRemoveAt(inFlightList, fi);
          fi--;
          continue;
        }
        if (f.mouthPull) {
          if (f.landed || foodMouthPullProgress(f, nowMs) >= 1) {
            foodFinalizeMouthPull(map, f, i, player, nowMs);
          } else {
            foodUpdateMouthPull(map, f, i, player, nowMs);
          }
          if (!f.active || f.landed) {
            foodListSwapRemoveAt(inFlightList, fi);
            fi--;
          }
          continue;
        }
        if (f.landed) {
          foodListSwapRemoveAt(inFlightList, fi);
          fi--;
          continue;
        }
        if (f.playerSpit) {
          foodUpdateSpitWaterFlight(map, f, i, dt > 0 ? dt : 1 / 60, nowMs, timeSec);
          if (!f.active || f.landed) {
            foodListSwapRemoveAt(inFlightList, fi);
            fi--;
          }
          continue;
        }
        if (f.gorillaThrow) {
          foodUpdateGorillaThrowFlight(map, f, i, dt > 0 ? dt : 1 / 60, nowMs, timeSec);
          if (!f.active || f.landed) {
            foodListSwapRemoveAt(inFlightList, fi);
            fi--;
          }
          continue;
        }
        if (f.spawnStartMs != null) {
          const t = Math.min(1, (nowMs - f.spawnStartMs) / flight);
          const e = 1 - Math.pow(1 - t, 3);
          f.x = f.fromX + (f.targetX - f.fromX) * e;
          f.y = f.fromY + (f.targetY - f.fromY) * e;
          if (t >= 1) {
            f.x = f.targetX;
            f.y = f.targetY;
            if (
              f.kind === 'water_drop' &&
              f.groupType === 'water_spot' &&
              foodRemoveItemIfInsideHill(map, i, f, ts, timeSec)
            ) {
              foodListSwapRemoveAt(inFlightList, fi);
              fi--;
              continue;
            }
            f.landed = true;
            foodGridAddItem(map, i);
            foodListSwapRemoveAt(inFlightList, fi);
            fi--;
          }
        }
      }
    }

    foodProcessSourceRegenQueues(map, items, nowMs, vb, FOOD_SOURCE_REGEN_PER_FRAME);
    foodProcessFruitTreeTopUp(map, items, nowMs, vb);
    foodUpdateWaterGrowAnims(map, items, nowMs);
    foodUpdateItemSlide(map, dt, timeSec);
    foodUpdateDestructibleEdibleCoastSlide(map, dt > 0 ? dt : 1 / 60);
    foodUpdateMushroomBushSlide(map, dt);
    mushroomBushUpdateEatPulls(map, nowMs);
    foodUpdateHealingStoneSlide(map, dt);
    foodDetachFruitOffTreeInView(map, items, vb);
    foodApplyRiverDrift(map, items, map.mushroomBushes, dt, vb);
    foodProcessRiverStreamLoop(map, items, nowMs);
    foodProcessRiverMouthDespawns(map, items, nowMs);
    if (FOOD_HILL_COLLISION_ENABLED && vb) {
      const hvb = foodExpandHillViewBounds(vb);
      const obstacles = foodGetHillObstaclesForView(map, hvb);
      if (obstacles) {
        foodResolveItemsHillCollision(map, items, timeSec, vb, obstacles);
        foodResolveMushroomBushHillCollision(map, vb, obstacles);
        foodResolveHealingStoneHillCollision(map, vb, obstacles);
      }
    }
    foodProcessOceanRiverMushroomDespawn(map, items, nowMs);
    foodProcessWaterDropFeeding(map, items, timeSec, nowMs, player, povBounds);
    foodProcessMushroomBushRegen(map, nowMs);
    foodProcessHealingStoneRegen(map, nowMs);

    foodTryRespawnMudCarrotPending(map, items, nowMs);
    foodTryRespawnIslandPending(map, items, nowMs);
    foodTryRespawnPendingInPov(map, povBounds || viewBounds, items, nowMs, player ? player.x : null, player ? player.y : null);

    if (map._foodNextSpawnMs != null && nowMs >= map._foodNextSpawnMs) {
      map._foodNextSpawnMs = nowMs + FOOD_DYNAMIC_SPAWN_POLL_MS;
      foodEnqueueDynamicSpawnJobs(map, items, vb);
    }
    foodProcessSpawnQueue(map, items, nowMs, FOOD_DYNAMIC_SPAWN_PER_FRAME);
  },

  draw(ctx, map, camera, timeSec, left, top, right, bottom, itemFilter, playerTier) {
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const loadBounds = {
      left: camX - screenW / 2 / scale - FOOD_LOAD_MARGIN_PX,
      right: camX + screenW / 2 / scale + FOOD_LOAD_MARGIN_PX,
      top: camY - screenH / 2 / scale - FOOD_LOAD_MARGIN_PX,
      bottom: camY + screenH / 2 / scale + FOOD_LOAD_MARGIN_PX
    };
    const indices = foodQueryIndices(map, left, top, right, bottom);
    const loadIndices = foodQueryIndices(map, loadBounds.left, loadBounds.top, loadBounds.right, loadBounds.bottom);
    const kindsNeeded = new Set();
    if (loadIndices) {
      for (let i = 0; i < loadIndices.length; i++) {
        const f = map.foodItems[loadIndices[i]];
        if (!f || !f.active) continue;
        if (itemFilter && !itemFilter(f)) continue;
        kindsNeeded.add(f.kind);
      }
    }
    const inFlightDraw = map._foodListInFlight;
    if (inFlightDraw && inFlightDraw.length && map.foodItems) {
      for (let fi = 0; fi < inFlightDraw.length; fi++) {
        const f = map.foodItems[inFlightDraw[fi]];
        if (!foodInFlightItemDrawn(f)) continue;
        if (itemFilter && !itemFilter(f)) continue;
        if (!foodDrawsInMainFoodPass(f)) continue;
        kindsNeeded.add(f.kind);
      }
    }
    FoodImages.syncLoadedKinds(kindsNeeded, playerTier);

    const drawList = indices;
    const buckets = Object.create(null);
    if (drawList) {
      for (let di = 0; di < drawList.length; di++) {
        const f = map.foodItems[drawList[di]];
        if (!f || !f.active) continue;
        if (itemFilter && !itemFilter(f)) continue;
        if (!foodDrawsInMainFoodPass(f)) continue;
        const spec = FOOD_KINDS[f.kind];
        if (!spec) continue;
        const pr = getFoodWorldMaxRadiusPx(ts, timeSec, f, spec);
        if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
        const k = f.kind;
        if (!buckets[k]) buckets[k] = [];
        buckets[k].push(f);
      }
    }
    for (const kind in buckets) {
      const list = buckets[kind];
      for (let i = 0; i < list.length; i++) {
        foodDrawOneItem(ctx, list[i], map, camera, timeSec, playerTier, camX, camY, scale, screenW, screenH);
      }
    }
    if (inFlightDraw && inFlightDraw.length && map.foodItems) {
      for (let fi = 0; fi < inFlightDraw.length; fi++) {
        const f = map.foodItems[inFlightDraw[fi]];
        if (!foodInFlightItemDrawn(f)) continue;
        if (itemFilter && !itemFilter(f)) continue;
        if (!foodDrawsInMainFoodPass(f)) continue;
        const spec = FOOD_KINDS[f.kind];
        if (!spec) continue;
        const pr = getFoodWorldMaxRadiusPx(ts, timeSec, f, spec);
        if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
        foodDrawOneItem(ctx, f, map, camera, timeSec, playerTier, camX, camY, scale, screenW, screenH);
      }
    }
  },

  drawInFlightFoodItems(ctx, map, camera, timeSec, left, top, right, bottom, playerTier, itemFilter) {
    const items = map.foodItems;
    if (!items || !items.length) return;
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const kindsNeeded = new Set();
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!foodInFlightItemDrawn(f)) continue;
      if (itemFilter && !itemFilter(f)) continue;
      if (!foodDrawsInMainFoodPass(f)) continue;
      kindsNeeded.add(f.kind);
    }
    FoodImages.syncLoadedKinds(kindsNeeded, playerTier);
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!foodInFlightItemDrawn(f)) continue;
      if (itemFilter && !itemFilter(f)) continue;
      if (!foodDrawsInMainFoodPass(f)) continue;
      const spec = FOOD_KINDS[f.kind];
      if (!spec) continue;
      const pr = getFoodWorldMaxRadiusPx(ts, timeSec, f, spec);
      if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
      foodDrawOneItem(ctx, f, map, camera, timeSec, playerTier, camX, camY, scale, screenW, screenH);
    }
  },

  /** Player spit drops — main food layer (below hills), same pass as map FoodSystem.draw. */
  drawPlayerSpitWaterDrops(ctx, map, camera, timeSec, left, top, right, bottom, playerTier) {
    this.drawInFlightFoodItems(
      ctx,
      map,
      camera,
      timeSec,
      left,
      top,
      right,
      bottom,
      playerTier,
      function (f) {
        return !!(f && f.active && f.playerSpit);
      }
    );
  },

  /** @deprecated Use FoodSystem.draw — all food now draws after lava/volcano layers in map.draw. */
  drawLavaLakeFood(ctx, map, camera, timeSec, left, top, right, bottom, playerTier) {
    this.draw(ctx, map, camera, timeSec, left, top, right, bottom, null, playerTier);
  },

  drawGorillaThrows(ctx, map, camera, timeSec, left, top, right, bottom, playerTier) {
    const items = map.foodItems;
    if (!items || !items.length) return;
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const kindsNeeded = new Set();
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!f || !f.active || !f.gorillaThrow) continue;
      kindsNeeded.add(f.kind);
    }
    if (!kindsNeeded.size) return;
    FoodImages.syncLoadedKinds(kindsNeeded, playerTier);
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!f || !f.active || !f.gorillaThrow) continue;
      const spec = FOOD_KINDS[f.kind];
      if (!spec) continue;
      const pr = getFoodWorldMaxRadiusPx(ts, timeSec, f, spec);
      if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
      foodDrawOneItem(ctx, f, map, camera, timeSec, playerTier, camX, camY, scale, screenW, screenH);
    }
  },

  drawTreeFruit(ctx, map, camera, timeSec, playerTier) {
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const left = camX - screenW / 2 / scale;
    const top = camY - screenH / 2 / scale;
    const right = camX + screenW / 2 / scale;
    const bottom = camY + screenH / 2 / scale;
    const indices = foodQueryIndices(map, left, top, right, bottom);
    FoodImages.request('banana');
    FoodImages.request('coconut');

    if (indices) {
      for (let di = 0; di < indices.length; di++) {
        const f = map.foodItems[indices[di]];
        if (!f || !f.active || f.mouthPull) continue;
        if (!foodFruitDrawsOnTreeLayer(f)) continue;
        const spec = FOOD_KINDS[f.kind];
        if (!spec) continue;
        const pr = getFoodWorldRadiusPx(ts, timeSec, f, spec);
        if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
        foodDrawOneItem(ctx, f, map, camera, timeSec, playerTier, camX, camY, scale, screenW, screenH);
      }
    }
  },

  drawTreeFruitMouthPullOverlays(ctx, map, camera, timeSec, playerTier, opts) {
    const items = map.foodItems;
    if (!items || !items.length) return;
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const left = camX - screenW / 2 / scale;
    const top = camY - screenH / 2 / scale;
    const right = camX + screenW / 2 / scale;
    const bottom = camY + screenH / 2 / scale;
    const pullPlayer =
      typeof game !== 'undefined' && game.player && !game.player._died ? game.player : null;
    const belowPlayerOnly = opts && opts.belowPlayerOnly;
    const abovePlayerOnly = opts && opts.abovePlayerOnly;
    const kindsNeeded = new Set();
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!f || !f.active || !f.mouthPull) continue;
      if (!foodFruitDrawsOnTreeLayer(f)) continue;
      if (foodMouthPullProgress(f, performance.now()) >= 1) continue;
      const inside = foodTreeFruitMouthPullInsidePlayerContour(f, pullPlayer, map, timeSec);
      if (belowPlayerOnly && !inside) continue;
      if (abovePlayerOnly && inside) continue;
      kindsNeeded.add(f.kind);
    }
    if (!kindsNeeded.size) return;
    FoodImages.syncLoadedKinds(kindsNeeded, playerTier);
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!f || !f.active || !f.mouthPull) continue;
      if (!foodFruitDrawsOnTreeLayer(f)) continue;
      const nowMs = performance.now();
      if (foodMouthPullProgress(f, nowMs) >= 1) continue;
      const inside = foodTreeFruitMouthPullInsidePlayerContour(f, pullPlayer, map, timeSec);
      if (belowPlayerOnly && !inside) continue;
      if (abovePlayerOnly && inside) continue;
      const spec = FOOD_KINDS[f.kind];
      if (!spec) continue;
      const pr = getFoodWorldMaxRadiusPx(ts, timeSec, f, spec);
      if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
      foodDrawOneItem(ctx, f, map, camera, timeSec, playerTier, camX, camY, scale, screenW, screenH);
    }
  },

  spawnWhaleDiveBurstFood(map, player, nowMs) {
    foodSpawnWhaleDiveBurstFood(map, player, nowMs);
  },

  drawMushroomBushes(ctx, map, camera, timeSec, left, top, right, bottom, opts, playerTier) {
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const list = map.mushroomBushes || [];
    const underOnly = opts && opts.underBerryBushOnly;
    const aboveOnly = opts && opts.aboveBerryBushesOnly;
    const mbIndices = foodQueryMushroomBushIndices(map, left, top, right, bottom);
    for (let ii = 0; ii < mbIndices.length; ii++) {
      const mb = list[mbIndices[ii]];
      if (underOnly && !mb.underBerryBush) continue;
      if (aboveOnly && mb.underBerryBush) continue;
      const bush = mb.bush;
      const extent = mushroomBushFootprintRadiusPx(ts) * (1 + BUSH_PULSE_DIAMETER_EXTRA);
      if (mb.x + extent < left || mb.x - extent > right || mb.y + extent < top || mb.y - extent > bottom) {
        continue;
      }
      if (bush && !mb._eatPull) {
        drawScaledBushLayout(ctx, bush, camera, timeSec, left, top, right, bottom, MUSHROOM_BUSH_CIRCLE_RGBA);
      }
      const mushKind =
        map.getBaseBiome(mb.x, mb.y) === BIOMES.ARCTIC ? 'arctic_mushroom_red' : 'mushroom_red';
      FoodImages.request(mushKind);
      if (playerTier != null && foodCanConsumeByTier('mushroom_bush', playerTier)) FoodImages.requestEdible(mushKind);
      const mushImg =
        playerTier != null && foodCanConsumeByTier('mushroom_bush', playerTier)
          ? FoodImages.getForTier(mushKind, playerTier)
          : FoodImages.get(mushKind) || FoodImages.get('mushroom_red');
      const sx = (mb.x - camX) * scale + screenW / 2;
      const sy = (mb.y - camY) * scale + screenH / 2;
      const drawNowMs = performance.now();
      drawMushroomBushIcon(ctx, sx, sy, ts, scale, mushImg, mb, drawNowMs);
      if (!mb._eatPull) drawMushroomBushHealthBar(ctx, sx, sy, ts, scale, mb);
    }
  },

  drawMushroomBushesAboveBerryLayer(ctx, map, camera, timeSec, playerTier) {
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const left = camX - screenW / 2 / scale;
    const top = camY - screenH / 2 / scale;
    const right = camX + screenW / 2 / scale;
    const bottom = camY + screenH / 2 / scale;
    this.drawMushroomBushes(ctx, map, camera, timeSec, left, top, right, bottom, {
      aboveBerryBushesOnly: true
    }, playerTier);
  },

  drawHealingStones(ctx, map, camera, timeSec, left, top, right, bottom) {
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const list = map.healingStones || [];
    const hsIndices = foodQueryHealingStoneIndices(map, left, top, right, bottom);
    for (let ii = 0; ii < hsIndices.length; ii++) {
      const hs = list[hsIndices[ii]];
      const half = healingStoneWorldHalfSizePx(ts, hs);
      if (hs.x + half < left || hs.x - half > right || hs.y + half < top || hs.y - half > bottom) {
        continue;
      }
      const zone = healingStoneZoneAt(map, hs);
      const kind = healingStoneKindForZone(zone, hs.isVolcano);
      FoodImages.request(kind);
      const img = FoodImages.get(kind);
      const sx = (hs.x - camX) * scale + screenW / 2;
      const sy = (hs.y - camY) * scale + screenH / 2;
      drawHealingStoneIcon(ctx, sx, sy, ts, scale, img, hs);
    }
  },

  drawFruitTrees(ctx, map, camera, timeSec, left, top, right, bottom) {
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const trees = map.fruitTrees || [];
    const hills = map.hills || [];
    for (let ti = 0; ti < trees.length; ti++) {
      const tree = trees[ti];
      const hill = hills[tree.hillIndex];
      if (hill) {
        const hr = hill.radius;
        if (hill.x + hr >= left && hill.x - hr <= right && hill.y + hr >= top && hill.y - hr <= bottom) {
          const sx = (hill.x - camX) * scale + screenW / 2;
          const sy = (hill.y - camY) * scale + screenH / 2;
          const hillSr = hr * scale;
          const innerSr = Math.max(1, hillSr - FRUIT_TREE_INNER_DIAMETER_INSET_PX / 2);
          ctx.beginPath();
          ctx.arc(sx, sy, innerSr, 0, Math.PI * 2);
          ctx.fillStyle = FRUIT_TREE_INNER_FILL;
          ctx.fill();
        }
      }
      if (!tree.bush) continue;
      drawScaledBushLayout(
        ctx,
        tree.bush,
        camera,
        timeSec,
        left,
        top,
        right,
        bottom,
        FRUIT_TREE_BUSH_FILL_RGBA
      );
    }
  },

  playerNearAnyFruitTree(map, x, y) {
    return foodNearFruitTree(map, x, y, null);
  },

  spawnPlayerGorillaThrow(map, player, nowMs) {
    if (!map || !player) return false;
    const mouth = typeof playerMouthWorldPos === 'function' ? playerMouthWorldPos(player) : null;
    if (!mouth) return false;
    const kind = Math.random() < 0.8 ? 'banana' : 'coconut';
    FoodImages.request(kind);
    const ts = map.tileSize;
    const timing = foodGorillaThrowFlightTiming();
    const travelPx = timing.travelTiles * ts;
    const spawnMs = nowMs != null ? nowMs : performance.now();
    const pickupDelay =
      typeof SPIT_WATER_PICKUP_DELAY_MS !== 'undefined' ? SPIT_WATER_PICKUP_DELAY_MS : 450;
    const dirMag = Math.hypot(mouth.dirX, mouth.dirY) || 1;
    const dirX = mouth.dirX / dirMag;
    const dirY = mouth.dirY / dirMag;
    const spawnPad = ts * 0.5;
    const fromX = mouth.x + dirX * spawnPad;
    const fromY = mouth.y + dirY * spawnPad;
    const targetX = fromX + dirX * travelPx;
    const targetY = fromY + dirY * travelPx;
    const item = foodMakeItem(kind, fromX, fromY, {
      groupId: 'gorilla_throw_' + spawnMs,
      gorillaThrow: true,
      offTree: true,
      landed: false,
      fromX,
      fromY,
      targetX,
      targetY,
      spawnStartMs: spawnMs,
      _spitDirX: dirX,
      _spitDirY: dirY,
      _spitTravelPx: travelPx,
      _spitDist: 0,
      _spitSpeed: 0,
      _spitPhase: 'accel'
    });
    item._noPickupUntil = spawnMs + timing.totalMs + pickupDelay;
    map.foodItems.push(item);
    const idx = map.foodItems.length - 1;
    foodRegisterInFlight(map, idx);
    return true;
  },

  spawnPlayerSpitWaterDrop(map, player, nowMs) {
    if (!map || !player) return false;
    const mouth = typeof playerMouthWorldPos === 'function' ? playerMouthWorldPos(player) : null;
    if (!mouth) return false;
    const ts = map.tileSize;
    const timing = foodSpitFlightTiming();
    const travelPx = timing.travelTiles * ts;
    const spawnMs = nowMs != null ? nowMs : performance.now();
    const pickupDelay =
      typeof SPIT_WATER_PICKUP_DELAY_MS !== 'undefined' ? SPIT_WATER_PICKUP_DELAY_MS : 450;
    const fromX = mouth.x;
    const fromY = mouth.y;
    const dirMag = Math.hypot(mouth.dirX, mouth.dirY) || 1;
    const dirX = mouth.dirX / dirMag;
    const dirY = mouth.dirY / dirMag;
    const targetX = fromX + dirX * travelPx;
    const targetY = fromY + dirY * travelPx;
    const item = foodMakeItem('water_drop', fromX, fromY, {
      groupId: 'player_spit_' + spawnMs,
      playerSpit: true,
      landed: false,
      fromX,
      fromY,
      targetX,
      targetY,
      spawnStartMs: spawnMs,
      _spitDirX: dirX,
      _spitDirY: dirY,
      _spitTravelPx: travelPx,
      _spitDist: 0,
      _spitSpeed: 0,
      _spitPhase: 'accel'
    });
    item._noPickupUntil = spawnMs + timing.totalMs + pickupDelay;
    map.foodItems.push(item);
    const idx = map.foodItems.length - 1;
    foodRegisterInFlight(map, idx);
    if (foodRemoveItemIfInsideHill(map, idx, item, ts, 0)) return true;
    return true;
  },

  ejectPlayerFromSolidObstacles(map, player) {
    foodEjectPlayerFromSolidObstacles(map, player);
  },

  getSolidObstaclePush(map, player) {
    return foodSolidObstaclePush(map, player);
  },

  consumeOverlapping(map, player, timeSec, spriteMeta, nowMs) {
    if (typeof playerIsDiving === 'function' && playerIsDiving(player)) return;
    foodGridEnsure(map);
    const ts = map.tileSize;
    const px = player.x;
    const py = player.y;
    const playerContourR = foodPlayerContourRadiusWorld(player, ts);
    const margin = playerContourR + TILE_SIZE * 2;
    const left = px - margin;
    const right = px + margin;
    const top = py - margin;
    const bottom = py + margin;
    const indices = foodQueryIndices(map, left, top, right, bottom);
    if (!indices || !indices.length) return;
    const nowEat = nowMs != null ? nowMs : performance.now();

    const playerTier = foodPlayerFeatureTier(player);

    for (let i = 0; i < indices.length; i++) {
      const f = map.foodItems[indices[i]];
      if (!f || !f.active || !f.landed || f.mouthPull) continue;
      if ((f.playerSpit || f.gorillaThrow) && f._noPickupUntil != null && nowEat < f._noPickupUntil) {
        continue;
      }
      if (!foodCanConsumeByTier(f.kind, playerTier)) continue;
      if (foodIsDestructibleFoodWithHealth(f)) continue;
      const foodR = foodKindRadiusPx(map, f.kind);
      const eatDist = foodR + playerContourR;
      const eatDistSq = eatDist * eatDist;
      const dx = f.x - px;
      const dy = f.y - py;
      if (dx * dx + dy * dy > eatDistSq) continue;

      if (foodBeginMouthPull(map, indices[i], nowEat)) {
        map.foodItems[indices[i]]._mouthPullPlayer = player;
      }
    }
  },

  resolveUpgradeNonEdibleOverlaps(map, player) {
    foodResolveUpgradeNonEdibleOverlaps(map, player);
  },

  processHealingStoneContactForPlayer(map, player, nowMs, dt) {
    if (typeof playerIsDiving === 'function' && playerIsDiving(player)) return;
    foodProcessHealingStoneContact(map, player, nowMs, dt);
  }
};

if (typeof window !== 'undefined') {
  window.__foodGpu = {
    foodQueryIndices,
    FoodImages,
    FOOD_KINDS,
    getFoodWorldMaxRadiusPx,
    getFoodWorldHalfExtentsPx,
    foodCanConsumeByTier
  };
}
