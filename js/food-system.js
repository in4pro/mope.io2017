// Land food system: cached layouts, lazy image load/unload, spatial queries, unified pulse.

const LAND_FOOD_LAYOUT_CACHE_KEY = 'mope2017.landFood.layout.v1';
const LAND_FOOD_LAYOUT_VERSION = 23;
/** Set true to push food / mushroom bushes off hills, rocks, and spawner mains. */
const FOOD_HILL_COLLISION_ENABLED = true;
const FOOD_HILL_MAX_PASSES = 6;
const FOOD_HILL_VIEW_MARGIN_PX = TILE_SIZE * 3;
const FOOD_HILL_OBSTACLE_CACHE_CELL_PX = 800;
/** Min ocean depth (0=shore, 1=deep) for biased scatter / POV respawn in ocean. */
const FOOD_OCEAN_SCATTER_MIN_DEPTH = 0.12;
const FOOD_OCEAN_DEEP_CLUSTER_MIN_DEPTH = 0.48;
const FOOD_OCEAN_PLACEMENT_DEPTH_BIAS = 1.28;
const RIVER_OCEAN_MUSHROOM_DESPAWN_AT = 10;
const RIVER_OCEAN_MUSHROOM_DESPAWN_MS = 900;
const FOOD_POV_SPAWN_MARGIN_TILES = 4;
const FRUIT_TREE_BUSH_COVER_SCALE = 1.22;
const FOOD_SPATIAL_CELL_PX = 500;
const FOOD_VIEW_MARGIN_PX =
  typeof WATER_PELLET_VIEW_MARGIN_PX !== 'undefined' ? WATER_PELLET_VIEW_MARGIN_PX : TILE_SIZE * 8;
const FOOD_LOAD_MARGIN_PX = FOOD_VIEW_MARGIN_PX + TILE_SIZE * 2;
/** Food pulse speed and diameter swing (min → max radius). */
const FOOD_PULSE_HZ = 0.5;
const FOOD_PULSE_MAX_OVER_MIN = 1.17;
/** Random POV respawn for consumed static food (not spawner ring food). */
const FOOD_POV_RESPAWN_MIN_MS = 4800;
const FOOD_POV_RESPAWN_MAX_MS = 7800;
const FOOD_ISLAND_RESPAWN_MIN_MS = 4800;
const FOOD_ISLAND_RESPAWN_MAX_MS = 8800;
const FOOD_MUD_CARROT_RESPAWN_MIN_MS = 1100;
const FOOD_MUD_CARROT_RESPAWN_MAX_MS = 2600;
const FOOD_MUD_CARROT_MIN_SEP_PX = TILE_SIZE * 1.35;
const FOOD_POV_MIN_SEP_PX = TILE_SIZE * 0.55;
const FOOD_REGEN_OUT_OF_VIEW_RETRY_MS = 500;
const FOOD_DYNAMIC_SPAWN_POLL_MS = 1000;
/** Max dynamic ring spawns processed per frame (spreads poll work across frames). */
const FOOD_DYNAMIC_SPAWN_PER_FRAME = 1;
/** Max source-attached food regens processed per frame. */
const FOOD_SOURCE_REGEN_PER_FRAME = 1;
/** Volcano lava-lake watermelons: respawn delay after eaten (ms). */
const LAVA_LAKE_FOOD_REGEN_MIN_MS = 7000;
const LAVA_LAKE_FOOD_REGEN_MAX_MS = 10000;
const LAVA_LAKE_FOOD_KIND_WEIGHTS = [
  { kind: 'watermelon', w: 0.72 },
  { kind: 'watermelon_slice', w: 0.28 }
];
/** Min center-to-center spacing between food in the same lava lake (tiles). */
const LAVA_LAKE_FOOD_MIN_SEP_TILES = 1.35;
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
/** Slide when hit: ram uses move speed, dash uses higher impulse. */
const MUSHROOM_BUSH_PUSH_RAM_MULT = 0.42;
const MUSHROOM_BUSH_PUSH_DASH_MULT = 0.52;
const MUSHROOM_BUSH_PUSH_RAM_MIN_SPEED = TILE_SIZE * 0.85;
const MUSHROOM_BUSH_PUSH_DASH_MIN_SPEED = TILE_SIZE * 2.4;
const MUSHROOM_BUSH_SLIDE_DRAG = 3.2;
const MUSHROOM_BUSH_MAX_SLIDE_SPEED = TILE_SIZE * 3.8;
const MUSHROOM_BUSH_PLAYER_KNOCKBACK_RAM = TILE_SIZE * 0.45;
const MUSHROOM_BUSH_PLAYER_KNOCKBACK_DASH = TILE_SIZE * 0.95;
/** Non-edible food: circle collider separation + velocity coupling while in contact. */
const FOOD_SLIDE_DRAG = 9;
const FOOD_MAX_SLIDE_SPEED = TILE_SIZE * 4;
const FOOD_DRAG_COUPLING_RAM = 0.54;
const FOOD_PLAYER_SLOW_RAM = 0.24;
const FOOD_F_MIN_DRIVE = TILE_SIZE * 0.45;
const FOOD_GRAZE_CONTACT_MIN = 0.12;
const FOOD_IMPACT_DIRECTNESS_POWER = 1.35;
const FOOD_PLAYER_COLLISION_EPS = 0.2;
const FOOD_PLAYER_COLLISION_SMOOTH = 0.38;
const FOOD_PLAYER_COLLISION_DRAG_SMOOTH = 1;
const FOOD_PLAYER_COLLISION_MAX_PASSES = 18;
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
  banana: 9,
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
    minSize: 1.9,
    respawnMs: 8000,
    noRotate: true
  },
  clam: {
    img: 'ocean/clam.png',
    xpKey: 'berry',
    unit: 'tiles',
    minSize: 1.8,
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
    respawnMs: 8000,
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
  if (f.kind === 'banana' || f.kind === 'coconut') return null;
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

/** One obstacle list per view cell — reused for all food / bushes in that view. */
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
  const spawnerLists = [map.berrySpawners, map.planktonSpawners];
  for (let li = 0; li < spawnerLists.length; li++) {
    const list = spawnerLists[li];
    if (!list) continue;
    for (let si = 0; si < list.length; si++) {
      const sp = list[si];
      if (!foodSpawnerInBounds(sp, vb)) continue;
      obs.push({ x: sp.cx, y: sp.cy, r: sp.mainRadiusPx });
    }
  }
  map._foodHillObstacles = obs;
  map._foodHillObstaclesKey = key;
  return obs;
}

function foodResolveCircleWithObstacles(x, y, radiusPx, obstacles) {
  if (!obstacles || !obstacles.length) return { x, y };
  const eps = 0.2;
  const SMOOTH = 0.38;
  let px = x;
  let py = y;
  for (let pass = 0; pass < FOOD_HILL_MAX_PASSES; pass++) {
    let totalDx = 0;
    let totalDy = 0;
    for (let oi = 0; oi < obstacles.length; oi++) {
      const body = obstacles[oi];
      const dx = px - body.x;
      const dy = py - body.y;
      const d = Math.hypot(dx, dy);
      const minSep = body.r + radiusPx + eps;
      if (d >= minSep - 1e-9) continue;
      const pen = minSep - d;
      if (d < 1e-6) {
        totalDx += pen;
        continue;
      }
      const inv = pen / d;
      totalDx += dx * inv;
      totalDy += dy * inv;
    }
    if (totalDx === 0 && totalDy === 0) break;
    px += totalDx * SMOOTH;
    py += totalDy * SMOOTH;
  }
  return { x: px, y: py };
}

function foodApplyHillResolveToItem(f, resolved) {
  if (resolved.x === f.x && resolved.y === f.y) return false;
  f.x = resolved.x;
  f.y = resolved.y;
  if (f.homeX != null) {
    f.homeX = resolved.x;
    f.homeY = resolved.y;
  }
  if (f.targetX != null && f.landed) {
    f.targetX = resolved.x;
    f.targetY = resolved.y;
  }
  return true;
}

function foodResolveItemHillCollision(f, ts, timeSec, obstacles) {
  const spec = FOOD_KINDS[f.kind];
  if (!spec) return false;
  const r = foodHillCollisionRadiusPx(ts, timeSec, f, spec);
  if (r == null) return false;
  const resolved = foodResolveCircleWithObstacles(f.x, f.y, r, obstacles);
  return foodApplyHillResolveToItem(f, resolved);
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
      const resolved = foodResolveCircleWithObstacles(mb.x, mb.y, body.r, obstacles);
      if (resolved.x === mb.x && resolved.y === mb.y) continue;
      moveMushroomBushBy(mb, resolved.x - mb.x, resolved.y - mb.y);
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
    const resolved = foodResolveCircleWithObstacles(mb.x, mb.y, body.r, obstacles);
    if (resolved.x === mb.x && resolved.y === mb.y) continue;
    moveMushroomBushBy(mb, resolved.x - mb.x, resolved.y - mb.y);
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
}

function foodGridRemoveItem(map, itemIdx) {
  const f = map.foodItems[itemIdx];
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
  const grid = map._foodGrid;
  const cell = map._foodGridCell;
  const cols = map._foodGridCols;
  const rows = map._foodGridRows;
  if (!grid || !cell) return null;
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
  _foodQueryOut.length = outN;
  return _foodQueryOut;
}

function foodRebuildMushroomBushGrid(map) {
  const list = map.mushroomBushes;
  if (!list || !list.length) {
    map._mushroomBushSpatial = null;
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
}

const _mushroomBushQueryOut = [];
let _mushroomBushQueryStamp = [];
let _mushroomBushQueryGen = 1;

function foodQueryMushroomBushIndices(map, left, top, right, bottom) {
  const list = map.mushroomBushes;
  const index = map._mushroomBushSpatial;
  if (!list || !list.length) return _mushroomBushQueryOut;
  if (!index) {
    _mushroomBushQueryOut.length = list.length;
    for (let i = 0; i < list.length; i++) _mushroomBushQueryOut[i] = i;
    return _mushroomBushQueryOut;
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
  _mushroomBushQueryOut.length = n;
  return _mushroomBushQueryOut;
}

function foodPlayerBodyRadiusWorld(player, ts) {
  return getPlayerBodyRadiusWorld(
    player.animal,
    getPlayerVisualTileScale(player),
    getPlayerSpriteImageHeight(player.animal)
  );
}

function foodPlayerContourRadiusWorld(player, ts) {
  return computePlayerContourRadiusWorld(
    player.animal,
    player.xp,
    ts,
    undefined,
    getPlayerVisualTileScale(player)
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
  const centers = bushCircleCentersWorld(bush);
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

function drawMushroomBushIcon(ctx, sx, sy, ts, camScale, img) {
  const world = mushroomBushIconWorldSizePx(ts);
  const w = world.w * camScale;
  const h = world.h * camScale;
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
}

function attachMushroomBushMeta(mb, map) {
  const bush = mb.bush;
  const ext = bush ? bushLayoutExtent(bush) : mushroomBushFootprintRadiusPx(TILE_SIZE);
  mb.underBerryBush = mushroomBushOverlapsRegularBush(mb.x, mb.y, ext, map.berryBushes);
  mb.riverDrift = !!mb.riverDrift || (typeof map.isInRiver === 'function' && map.isInRiver(mb.x, mb.y));
  if (mb.vx == null) mb.vx = 0;
  if (mb.vy == null) mb.vy = 0;
  return mb;
}

function mushroomBushImpulseSpeedFromPlayer(player) {
  const isDashing = player && player._dashPeakSpeed > 0;
  const vmag = player ? Math.hypot(player.vx, player.vy) : 0;
  const moveSpeed = player && player.currentMoveSpeed ? player.currentMoveSpeed : 0;
  if (isDashing) {
    return Math.max(vmag * MUSHROOM_BUSH_PUSH_DASH_MULT, MUSHROOM_BUSH_PUSH_DASH_MIN_SPEED);
  }
  return Math.max(Math.max(vmag, moveSpeed) * MUSHROOM_BUSH_PUSH_RAM_MULT, MUSHROOM_BUSH_PUSH_RAM_MIN_SPEED);
}

function mushroomBushApplyPlayerHit(mb, push, player) {
  if (!push) return;
  let dirX = player ? player.vx : 0;
  let dirY = player ? player.vy : 0;
  let vmag = Math.hypot(dirX, dirY);
  if (vmag < 8) {
    dirX = -push.dx;
    dirY = -push.dy;
    vmag = Math.hypot(dirX, dirY);
  }
  if (vmag < 1e-6) return;
  const speed = mushroomBushImpulseSpeedFromPlayer(player);
  if (mb.vx == null) mb.vx = 0;
  if (mb.vy == null) mb.vy = 0;
  mb.vx += (dirX / vmag) * speed;
  mb.vy += (dirY / vmag) * speed;
  const smag = Math.hypot(mb.vx, mb.vy);
  if (smag > MUSHROOM_BUSH_MAX_SLIDE_SPEED) {
    const s = MUSHROOM_BUSH_MAX_SLIDE_SPEED / smag;
    mb.vx *= s;
    mb.vy *= s;
  }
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
  return FOOD_GRAZE_CONTACT_MIN + (1 - FOOD_GRAZE_CONTACT_MIN) * directness;
}

function foodApplyFrictionPhysics(f, player, px, py, push, iceSliding, dt, frameDx, frameDy) {
  const step = dt > 0 ? dt : 1 / 60;
  const contact = foodContactStrength(player, iceSliding, push);
  if (contact < 1e-6) return { slowRate: 0, moved: false };

  const { vx: pvx, vy: pvy, speed: pspeed } = foodPlayerVelocity(player, iceSliding);
  const frameMag = Math.hypot(frameDx || 0, frameDy || 0);
  if (pspeed < 1e-6 && frameMag < 0.5) return { slowRate: 0, moved: false };

  const coupling = FOOD_DRAG_COUPLING_RAM * contact;
  let moveDx;
  let moveDy;
  if (frameMag > 0.5) {
    moveDx = frameDx * coupling;
    moveDy = frameDy * coupling;
  } else {
    moveDx = pvx * coupling * step;
    moveDy = pvy * coupling * step;
  }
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
  if (gmag > 0.5) f.foodVelPhiPrev = Math.atan2(giveVy, giveVx);

  const oldX = f.x;
  const oldY = f.y;
  f.x += moveDx;
  f.y += moveDy;
  f._foodDraggedThisFrame = true;

  const slowRate = FOOD_PLAYER_SLOW_RAM * contact;

  return { slowRate, moved: true, oldX, oldY };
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
  if (!items || !items.length || dt <= 0) return false;
  const drag = Math.exp(-FOOD_SLIDE_DRAG * dt);
  let moved = false;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !f.landed) continue;
    if (f._foodDraggedThisFrame) {
      f._foodDraggedThisFrame = false;
      continue;
    }
    let vx = f.vx || 0;
    let vy = f.vy || 0;
    if (Math.abs(vx) < 0.25 && Math.abs(vy) < 0.25) {
      f.vx = 0;
      f.vy = 0;
      continue;
    }
    const smag = Math.hypot(vx, vy);
    if (smag > FOOD_MAX_SLIDE_SPEED) {
      const s = FOOD_MAX_SLIDE_SPEED / smag;
      vx *= s;
      vy *= s;
    }
    const oldX = f.x;
    const oldY = f.y;
    f.x += vx * dt;
    f.y += vy * dt;
    foodGridUpdateItemPosition(map, i, oldX, oldY);
    f.vx = vx * drag;
    f.vy = vy * drag;
    moved = true;
  }
  return moved;
}

function foodUpdateMushroomBushSlide(map, dt) {
  const list = map.mushroomBushes;
  if (!list || !list.length || dt <= 0) return false;
  const drag = Math.exp(-MUSHROOM_BUSH_SLIDE_DRAG * dt);
  let moved = false;
  for (let i = 0; i < list.length; i++) {
    const mb = list[i];
    let vx = mb.vx || 0;
    let vy = mb.vy || 0;
    if (Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5) {
      mb.vx = 0;
      mb.vy = 0;
      continue;
    }
    moveMushroomBushBy(mb, vx * dt, vy * dt);
    mb.vx = vx * drag;
    mb.vy = vy * drag;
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

function foodResolveItemsHillCollision(map, items, timeSec, viewBounds, obstaclesIn) {
  const hvb = foodExpandHillViewBounds(viewBounds);
  if (!hvb) return false;
  const obstacles = obstaclesIn || foodGetHillObstaclesForView(map, hvb);
  if (!obstacles) return false;
  const indices = foodQueryIndices(map, hvb.left, hvb.top, hvb.right, hvb.bottom);
  if (!indices || !indices.length) return false;
  const ts = map.tileSize;
  let moved = false;
  for (let qi = 0; qi < indices.length; qi++) {
    const idx = indices[qi];
    const f = items[idx];
    if (!f || !f.active || !f.landed) continue;
    if (f.kind === 'banana' || f.kind === 'coconut') continue;
    const oldX = f.x;
    const oldY = f.y;
    if (foodResolveItemHillCollision(f, ts, timeSec, obstacles)) {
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
  for (let i = 0; i < list.length; i++) {
    const body = mushroomBushCollisionCircle(list[i], ts);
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
  const centers = bushCornerCentersFromCluster(bush.cx, bush.cy, bush.hx, bush.vy, bush.shearPx);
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
    const cr = bushRotateWorld90CCW(bush.cx, bush.cy, c.x, c.y);
    const ph = BUSH_PULSE_PHASE_BY_CORNER[ci];
    const pulse =
      1 +
      BUSH_PULSE_DIAMETER_EXTRA *
        (0.5 + 0.5 * Math.sin(tSpots * BUSH_PULSE_SIN_SCALE + ph + bush.pulsePhase));
    const rPx = bush.radiiPx[ci] * pulse;
    const sx = (cr.x - camX) * scale + screenW / 2;
    const sy = (cr.y - camY) * scale + screenH / 2;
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
  return item;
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

function placeLavaLakeFood(map, items, rng) {
  const lavaLakeFoodMax = [];
  const lakes = map.lavaLakes || [];
  for (let li = 0; li < lakes.length; li++) {
    const lake = lakes[li];
    const max = 5 + Math.floor(rng() * 4);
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
    (f.kind === 'banana' || f.kind === 'coconut') &&
    f.groupId &&
    String(f.groupId).indexOf('ftree_') === 0
  );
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
  return countFoodForDynamicGroup(items, groupType, groupIndex) + foodSourceRegenPendingCount(map, groupType + ':' + groupIndex);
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

function moveMushroomBushBy(mb, dx, dy) {
  mb.x += dx;
  mb.y += dy;
  if (mb.bush) {
    mb.bush.cx += dx;
    mb.bush.cy += dy;
  }
}

function foodIsRiverMushroomItem(f) {
  return (
    f &&
    f.riverDrift &&
    (f.kind === 'mushroom_brown' || f.kind === 'mushroom_red')
  );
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

function foodApplyRiverDrift(map, items, mushroomBushes, dt) {
  if (dt <= 0 || typeof map.getRiverCurrent !== 'function') return;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (!f.active || !f.landed) continue;
    if (!f.riverDrift && !map.isInRiver(f.x, f.y)) continue;
    const cur = map.getRiverCurrent(f.x, f.y, false);
    if (cur.vx === 0 && cur.vy === 0) continue;
    const oldX = f.x;
    const oldY = f.y;
    f.x += cur.vx * dt;
    f.y += cur.vy * dt;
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
    foodGridUpdateItemPosition(map, i, oldX, oldY);
  }
  const bushes = mushroomBushes || map.mushroomBushes;
  if (!bushes) return;
  let mushMoved = false;
  for (let bi = 0; bi < bushes.length; bi++) {
    const mb = bushes[bi];
    if (!mb.riverDrift && !map.isInRiver(mb.x, mb.y)) continue;
    const cur = map.getRiverCurrent(mb.x, mb.y, false);
    if (cur.vx === 0 && cur.vy === 0) continue;
    moveMushroomBushBy(mb, cur.vx * dt, cur.vy * dt);
    mushMoved = true;
  }
  if (mushMoved) foodRebuildMushroomBushGrid(map);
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
      { kind: 'mushroom_brown', w: 10 },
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
  const centers = bushCircleCentersWorld(bush);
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

function countFruitTreeActive(items, groupId) {
  let n = 0;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
    if (f.groupId === groupId && f.active) n++;
  }
  return n;
}

function countFruitTreeCapacityUsed(map, items, hillIndex) {
  const key = 'ftree_' + hillIndex;
  return countFruitTreeActive(items, key) + foodSourceRegenPendingCount(map, key);
}

function foodBootstrapFruitTreeRegen(map, items) {
  const nowMs = performance.now();
  const trees = map.fruitTrees || [];
  for (let ti = 0; ti < trees.length; ti++) {
    const tree = trees[ti];
    const gid = 'ftree_' + tree.hillIndex;
    const fruitMax = tree.fruitMax || 20;
    if (countFruitTreeCapacityUsed(map, items, tree.hillIndex) >= fruitMax) continue;
    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (f.groupId !== gid || f.active) continue;
      if (countFruitTreeCapacityUsed(map, items, tree.hillIndex) >= fruitMax) break;
      foodScheduleSourceRegen(map, f, nowMs, FOOD_KINDS[f.kind]);
    }
  }
}

function foodProcessFruitTreeTopUp(map, items, nowMs) {
  const trees = map.fruitTrees || [];
  for (let ti = 0; ti < trees.length; ti++) {
    const tree = trees[ti];
    const fruitMax = tree.fruitMax;
    if (fruitMax == null) continue;
    const gid = 'ftree_' + tree.hillIndex;
    while (countFruitTreeCapacityUsed(map, items, tree.hillIndex) < fruitMax) {
      let found = false;
      for (let i = 0; i < items.length; i++) {
        const f = items[i];
        if (f.groupId !== gid || f.active) continue;
        foodScheduleSourceRegen(map, f, nowMs, FOOD_KINDS[f.kind]);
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
  const ts = map.tileSize;
  const landLeft = map.landLeft != null ? map.landLeft : MAP_CONFIG.landStart * ts;
  const landRight = map.landRight != null ? map.landRight : MAP_CONFIG.landEnd * ts;
  const brownTarget = 95;
  const redTarget = 52;
  const bushTarget = 38;
  let brown = 0;
  let red = 0;
  let bushN = 0;
  for (let att = 0; att < 4200 && (brown < brownTarget || red < redTarget || bushN < bushTarget); att++) {
    const x = landLeft + rng() * (landRight - landLeft);
    const y = rng() * map.height;
    if (!map.isInRiver(x, y)) continue;
    const roll = rng();
    if (brown < brownTarget && roll < 0.42) {
      const r = FOOD_KINDS.mushroom_brown.minSize / 2;
      if (foodPointBlocked(map, x, y, r, { allowRiver: true })) continue;
      items.push(
        foodMakeItem('mushroom_brown', x, y, {
          groupId: 'river_mb_' + Math.floor(x) + '_' + Math.floor(y),
          respawnMs: FOOD_KINDS.mushroom_brown.respawnMs,
          riverDrift: true
        })
      );
      brown++;
    } else if (red < redTarget && roll < 0.58) {
      const r = FOOD_KINDS.mushroom_red.minSize / 2;
      if (foodPointBlocked(map, x, y, r, { allowRiver: true })) continue;
      items.push(
        foodMakeItem('mushroom_red', x, y, {
          groupId: 'river_mr_' + Math.floor(x) + '_' + Math.floor(y),
          respawnMs: FOOD_KINDS.mushroom_red.respawnMs,
          riverDrift: true
        })
      );
      red++;
    } else if (bushN < bushTarget && roll < 0.74) {
      if (foodPointBlocked(map, x, y, ts * 1.1, { allowRiver: true })) continue;
      const template = buildStandardBushAt(x, y, rng);
      const bushScale = mushroomBushCircleScalePx(ts, template);
      mushroomBushes.push(
        attachMushroomBushMeta(
          {
            x,
            y,
            groupId: 'river_mushbush_' + bushN,
            riverDrift: true,
            bush: scaleBushLayout(template, bushScale)
          },
          map
        )
      );
      bushN++;
    }
  }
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

  // Island mushroom bushes, blackberries, and pears on every lake island
  for (let li = 0; li < map.lakes.length; li++) {
    const lake = map.lakes[li];
    const islands = lake.islands || [];
    for (let ii = 0; ii < islands.length; ii++) {
      const isl = islands[ii];
      const islandR = 3 * ts + 10;
      const irng = seededRandom(66101 + li * 503 + ii * 911);
      const template = buildStandardBushAt(isl.x, isl.y, irng);
      const bushScale = mushroomBushCircleScalePx(ts, template);
      mushroomBushes.push(
        attachMushroomBushMeta(
          {
            x: isl.x,
            y: isl.y,
            groupId: 'isl_mb_' + li + '_' + ii,
            islandFood: true,
            bush: scaleBushLayout(template, bushScale)
          },
          map
        )
      );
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
  }

  // Scattered land food by chunk
  const chunks = map.worldChunks && map.worldChunks.length ? map.worldChunks : buildWorldChunks(map);
  for (const ch of chunks) {
    if (ch.dominantBiome !== 'land') continue;
    if (chunkFullyCoveredByVolcano(map, ch)) continue;
    const crng = seededRandom(55123 + ch.ci * 991 + ch.cj * 1777);
    const brownN = 4 + Math.floor(crng() * 10);
    const redN = 2 + Math.floor(crng() * 6);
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
          if (kind === 'mushroom_brown' && inRiver) {
            /* always try in rivers */
          } else if (kind === 'mushroom_brown' && !(inRiver || inMud) && crng() > 0.35) continue;
          if (kind === 'mushroom_red' && inRiver) {
            /* always try in rivers */
          } else if (kind === 'mushroom_red' && !(inLake || inMud || inRiver) && crng() > 0.3) continue;
          const placeOpts =
            inRiver && (kind === 'mushroom_brown' || kind === 'mushroom_red')
              ? { allowRiver: true }
              : opts;
          if (foodPointBlocked(map, x, y, r, placeOpts)) continue;
          const extra = {
            groupId: 'scatter_' + ch.ci + '_' + ch.cj + '_' + kind + '_' + k,
            respawnMs: 5500 + Math.floor(crng() * 18000)
          };
          if (inRiver && (kind === 'mushroom_brown' || kind === 'mushroom_red')) extra.riverDrift = true;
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
    if (crng() < 0.18) {
      for (let att = 0; att < 40; att++) {
        const x = ch.bounds.minX + crng() * (ch.bounds.maxX - ch.bounds.minX);
        const y = ch.bounds.minY + crng() * (ch.bounds.maxY - ch.bounds.minY);
        const onIsland = map.isOnLakeIsland(x, y);
        const inRiver = map.isInRiver(x, y);
        if (!onIsland && !inRiver && crng() > 0.25) continue;
        const blockOpts = onIsland ? { allowLakeIsland: true } : inRiver ? { allowRiver: true } : null;
        if (foodPointBlocked(map, x, y, ts * 1.2, blockOpts)) continue;
        const template = buildStandardBushAt(x, y, crng);
        const bushScale = mushroomBushCircleScalePx(ts, template);
        mushroomBushes.push(
          attachMushroomBushMeta(
            {
              x,
              y,
              groupId: 'mb_' + ch.ci + '_' + ch.cj,
              riverDrift: inRiver,
              bush: scaleBushLayout(template, bushScale)
            },
            map
          )
        );
        break;
      }
    }
  }

  // Scattered arctic food by chunk — mushrooms & mushroom bushes nearly as frequent as land
  for (const ch of chunks) {
    if (ch.dominantBiome !== 'arctic') continue;
    if (chunkFullyCoveredByVolcano(map, ch)) continue;
    const crng = seededRandom(58123 + ch.ci * 991 + ch.cj * 1877);
    const brownN = 4 + Math.floor(crng() * 10);
    const redN = 2 + Math.floor(crng() * 6);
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
    if (crng() < 0.18) {
      for (let att = 0; att < 40; att++) {
        const x = ch.bounds.minX + crng() * (ch.bounds.maxX - ch.bounds.minX);
        const y = ch.bounds.minY + crng() * (ch.bounds.maxY - ch.bounds.minY);
        if (map.getBaseBiome(x, y) !== BIOMES.ARCTIC) continue;
        if (foodPointBlocked(map, x, y, ts * 1.2, null)) continue;
        const template = buildStandardBushAt(x, y, crng);
        const bushScale = mushroomBushCircleScalePx(ts, template);
        mushroomBushes.push(
          attachMushroomBushMeta(
            {
              x,
              y,
              groupId: 'arctic_mb_' + ch.ci + '_' + ch.cj,
              bush: scaleBushLayout(template, bushScale)
            },
            map
          )
        );
        break;
      }
    }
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
  for (let li = 0; li < map.lavaLakes.length; li++) {
    map._foodLavaLakeMax[li] = 5 + Math.floor(Math.random() * 4);
  }
}

function countFoodForDynamicGroup(items, groupType, groupIndex) {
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
    items.push(
      foodMakeItem('water_drop', ws.x, ws.y, {
        groupType: 'water_spot',
        groupIndex: wi,
        targetX: pos.targetX,
        targetY: pos.targetY,
        fromX: ws.x,
        fromY: ws.y,
        landed: false,
        spawnStartMs: nowMs
      })
    );
    return true;
  }
  if (job.type === 'berry_spawner') {
    const si = job.index;
    const sp = map.berrySpawners[si];
    if (!sp) return false;
    if (foodDynamicGroupCapacityUsed(map, items, 'berry_spawner', si) >= map._foodBerrySpawnerMax[si]) return false;
    const pos = foodPickSpawnerRingTarget(map, sp, si, 'berry_spawner', items);
    items.push(
      foodMakeItem('berry', sp.cx, sp.cy, {
        groupType: 'berry_spawner',
        groupIndex: si,
        targetX: pos.targetX,
        targetY: pos.targetY,
        fromX: sp.cx,
        fromY: sp.cy,
        landed: false,
        spawnStartMs: nowMs
      })
    );
    return true;
  }
  if (job.type === 'plankton_spawner') {
    const si = job.index;
    const sp = map.planktonSpawners[si];
    if (!sp) return false;
    if (foodDynamicGroupCapacityUsed(map, items, 'plankton_spawner', si) >= map._foodPlanktonSpawnerMax[si]) return false;
    const pos = foodPickSpawnerRingTarget(map, sp, si, 'plankton_spawner', items);
    items.push(
      foodMakeItem('plankton', sp.cx, sp.cy, {
        groupType: 'plankton_spawner',
        groupIndex: si,
        targetX: pos.targetX,
        targetY: pos.targetY,
        fromX: sp.cx,
        fromY: sp.cy,
        landed: false,
        spawnStartMs: nowMs
      })
    );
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
    items.push(
      foodMakeItem(kind, pos.x, pos.y, {
        groupType: 'lava_lake',
        groupIndex: li,
        groupId: prefix + slot,
        respawnMs: foodLavaLakeFoodRespawnMs()
      })
    );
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
      items.push(
        foodMakeItem(kind, pos.x, pos.y, {
          groupType: 'lava_lake',
          groupIndex: li,
          groupId: prefix + slot,
          respawnMs: foodLavaLakeFoodRespawnMs()
        })
      );
    }
  }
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
    map.mushroomBushes = (layout.mushroomBushes || []).map((mb, i) => {
      if (mb.bush) return attachMushroomBushMeta(mb, map);
      const mrng = seededRandom(77201 + i * 131);
      const template = buildStandardBushAt(mb.x, mb.y, mrng);
      const bushScale = mushroomBushCircleScalePx(TILE_SIZE, template);
      return attachMushroomBushMeta(
        { x: mb.x, y: mb.y, groupId: mb.groupId, bush: scaleBushLayout(template, bushScale) },
        map
      );
    });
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
      return item;
    });
    initDynamicFoodGroups(map);
    if (layout.lavaLakeFoodMax && layout.lavaLakeFoodMax.length) {
      map._foodLavaLakeMax = layout.lavaLakeFoodMax.slice();
    }
    foodEnsureLavaLakeFoodAtInit(map);
    seedDynamicFoodItems(map);
    foodBootstrapFruitTreeRegen(map, map.foodItems);
    foodRebuildSpatialGrid(map);
    foodRebuildMushroomBushGrid(map);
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

  resolvePlayerMushroomBushCollision(map, x, y, angle, spriteMeta, player) {
    const list = map.mushroomBushes;
    if (!list || !list.length) return { x, y };
    const ts = map.tileSize || TILE_SIZE;
    const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
    const eps = 0.2;
    const SMOOTH = 0.38;
    const MAX_PASSES = 18;
    const margin = contourRadiusWorld + eps + TILE_SIZE * 2;
    let px = x;
    let py = y;
    let knockDx = 0;
    let knockDy = 0;
    const isDashing = player && player._dashPeakSpeed > 0;
    const knockback = isDashing ? MUSHROOM_BUSH_PLAYER_KNOCKBACK_DASH : MUSHROOM_BUSH_PLAYER_KNOCKBACK_RAM;
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      const cwx = px;
      const cwy = py;
      let totalDx = 0;
      let totalDy = 0;
      const nearIdx = foodQueryMushroomBushIndices(
        map,
        cwx - margin,
        cwy - margin,
        cwx + margin,
        cwy + margin
      );
      for (let ni = 0; ni < nearIdx.length; ni++) {
        const mb = list[nearIdx[ni]];
        const body = mushroomBushCollisionCircle(mb, ts);
        if (Math.hypot(cwx - body.x, cwy - body.y) > body.r + contourRadiusWorld + eps + 8) continue;
        const push = circleCircleSeparationPush(cwx, cwy, contourRadiusWorld, eps, body);
        if (!push) continue;
        totalDx += push.dx;
        totalDy += push.dy;
        mushroomBushApplyPlayerHit(mb, push, player);
        const pm = Math.hypot(push.dx, push.dy);
        if (pm > 1e-6) {
          knockDx += (push.dx / pm) * knockback;
          knockDy += (push.dy / pm) * knockback;
        }
      }
      if (totalDx === 0 && totalDy === 0) break;
      px += totalDx * SMOOTH;
      py += totalDy * SMOOTH;
    }
    return { x: px, y: py, knockDx, knockDy };
  },

  /**
   * Non-edible food: circle collision, move food with player velocity, then separate player.
   */
  resolvePlayerNonEdibleFoodCollision(map, x, y, player, timeSec, iceSliding, dt, prevX, prevY) {
    const items = map.foodItems;
    if (!items || !items.length || !player) return { x, y };
    const step = dt != null && dt > 0 ? dt : 1 / 60;
    const ts = map.tileSize || TILE_SIZE;
    const playerTier = typeof player.getTier === 'function' ? player.getTier() : getTier(player.xp);
    const contourRadiusWorld = foodPlayerContourRadiusWorld(player, ts);
    const eps = FOOD_PLAYER_COLLISION_EPS;
    const margin = contourRadiusWorld + eps + TILE_SIZE * 2;
    let px = x;
    let py = y;
    const frameDx = prevX != null ? px - prevX : 0;
    const frameDy = prevY != null ? py - prevY : 0;
    const contactByIdx = new Map();

    const probeIndices = foodQueryIndices(map, px - margin, py - margin, px + margin, py + margin);
    if (probeIndices) {
      for (let i = 0; i < probeIndices.length; i++) {
        const idx = probeIndices[i];
        const f = items[idx];
        if (!f || !f.active || !f.landed) continue;
        if (foodCanConsumeByTier(f.kind, playerTier)) continue;

        const pushed = foodPushPlayerFromFoodCircle(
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

    let maxSlowRate = 0;
    let dragged = false;
    contactByIdx.forEach(function (hit, idx) {
      const friction = foodApplyFrictionPhysics(
        hit.f,
        player,
        px,
        py,
        hit.push,
        !!iceSliding,
        step,
        frameDx,
        frameDy
      );
      if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
      if (friction.moved) {
        dragged = true;
        foodGridUpdateItemPosition(map, idx, friction.oldX, friction.oldY);
      }
    });

    const smooth = dragged ? FOOD_PLAYER_COLLISION_DRAG_SMOOTH : FOOD_PLAYER_COLLISION_SMOOTH;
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
        if (foodCanConsumeByTier(f.kind, playerTier)) continue;

        const pushed = foodPushPlayerFromFoodCircle(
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
      px += totalDx * smooth;
      py += totalDy * smooth;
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

  update(map, nowMs, viewBounds, timeSec, povBounds, playerX, playerY) {
    const items = map.foodItems;
    const flight = WATER_PELLET_SPAWN_FLIGHT_MS;
    const dt =
      map._foodLastUpdateMs != null ? Math.min(0.05, (nowMs - map._foodLastUpdateMs) / 1000) : 0;
    map._foodLastUpdateMs = nowMs;
    const vb = viewBounds;

    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!f.active || f.landed) continue;
      if (f.spawnStartMs != null) {
        const t = Math.min(1, (nowMs - f.spawnStartMs) / flight);
        const e = 1 - Math.pow(1 - t, 3);
        f.x = f.fromX + (f.targetX - f.fromX) * e;
        f.y = f.fromY + (f.targetY - f.fromY) * e;
        if (t >= 1) {
          f.landed = true;
          f.x = f.targetX;
          f.y = f.targetY;
          foodGridAddItem(map, i);
        }
      }
    }

    foodProcessSourceRegenQueues(map, items, nowMs, vb, FOOD_SOURCE_REGEN_PER_FRAME);
    foodProcessFruitTreeTopUp(map, items, nowMs);
    foodUpdateItemSlide(map, dt, timeSec);
    if (foodUpdateMushroomBushSlide(map, dt)) foodRebuildMushroomBushGrid(map);
    foodApplyRiverDrift(map, items, map.mushroomBushes, dt);
    if (FOOD_HILL_COLLISION_ENABLED && vb) {
      const hvb = foodExpandHillViewBounds(vb);
      const obstacles = foodGetHillObstaclesForView(map, hvb);
      if (obstacles) {
        foodResolveItemsHillCollision(map, items, timeSec, vb, obstacles);
        if (foodResolveMushroomBushHillCollision(map, vb, obstacles)) {
          foodRebuildMushroomBushGrid(map);
        }
      }
    }
    foodProcessOceanRiverMushroomDespawn(map, items, nowMs);

    foodTryRespawnMudCarrotPending(map, items, nowMs);
    foodTryRespawnIslandPending(map, items, nowMs);
    foodTryRespawnPendingInPov(map, povBounds || viewBounds, items, nowMs, playerX, playerY);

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
    FoodImages.syncLoadedKinds(kindsNeeded, playerTier);

    const drawList = indices;
    if (!drawList) return;
    const buckets = Object.create(null);
    for (let di = 0; di < drawList.length; di++) {
      const f = map.foodItems[drawList[di]];
      if (!f || !f.active) continue;
      if (itemFilter && !itemFilter(f)) continue;
      if (f.kind === 'banana' || f.kind === 'coconut') continue;
      const spec = FOOD_KINDS[f.kind];
      if (!spec) continue;
      const pr = getFoodWorldMaxRadiusPx(ts, timeSec, f, spec);
      if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
      const k = f.kind;
      if (!buckets[k]) buckets[k] = [];
      buckets[k].push(f);
    }
    for (const kind in buckets) {
      const spec = FOOD_KINDS[kind];
      const img = FoodImages.getForTier(kind, playerTier);
      const list = buckets[kind];
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        const ext = getFoodWorldHalfExtentsPx(ts, timeSec, f, spec);
        const sx = (f.x - camX) * scale + screenW / 2;
        const sy = (f.y - camY) * scale + screenH / 2;
        const sw = ext.halfW * scale;
        const sh = ext.halfH * scale;
        if (img && img.width > 0) {
          const ang = f.drawAngleRad != null ? f.drawAngleRad : 0;
          if (spec.noRotate || Math.abs(ang) < 1e-6) {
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
      }
    }
  },

  /** @deprecated Use FoodSystem.draw — all food now draws after lava/volcano layers in map.draw. */
  drawLavaLakeFood(ctx, map, camera, timeSec, left, top, right, bottom, playerTier) {
    this.draw(ctx, map, camera, timeSec, left, top, right, bottom, null, playerTier);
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

    if (!indices) return;
    for (let di = 0; di < indices.length; di++) {
      const f = map.foodItems[indices[di]];
      if (!f || !f.active) continue;
      if (f.kind !== 'banana' && f.kind !== 'coconut') continue;
      const spec = FOOD_KINDS[f.kind];
      const pr = getFoodWorldRadiusPx(ts, timeSec, f, spec);
      if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
      const sx = (f.x - camX) * scale + screenW / 2;
      const sy = (f.y - camY) * scale + screenH / 2;
      const sr = pr * scale;
      const img = FoodImages.getForTier(f.kind, playerTier);
      if (img && img.width > 0) {
        const ang = f.drawAngleRad != null ? f.drawAngleRad : 0;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.drawImage(img, -sr, -sr, sr * 2, sr * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = '#FFD700';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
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
      if (bush) {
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
      drawMushroomBushIcon(ctx, sx, sy, ts, scale, mushImg);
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

  consumeOverlapping(map, player, timeSec, spriteMeta, nowMs) {
    const ts = map.tileSize;
    const px = player.x;
    const py = player.y;
    const playerInnerR = foodPlayerBodyRadiusWorld(player, ts);
    const margin = playerInnerR + TILE_SIZE * 2;
    const left = px - margin;
    const right = px + margin;
    const top = py - margin;
    const bottom = py + margin;
    const indices = foodQueryIndices(map, left, top, right, bottom);
    if (!indices) return;
    const nowEat = nowMs != null ? nowMs : performance.now();

    const playerTier = typeof player.getTier === 'function' ? player.getTier() : getTier(player.xp);

    for (let i = 0; i < indices.length; i++) {
      const f = map.foodItems[indices[i]];
      if (!f || !f.active || !f.landed) continue;
      const spec = FOOD_KINDS[f.kind];
      if (!spec) continue;
      if (!foodCanConsumeByTier(f.kind, playerTier)) continue;
      const foodR = foodKindRadiusPx(map, f.kind);
      const eatDist = 0.9 * (foodR + playerInnerR);
      const eatDistSq = eatDist * eatDist;
      const dx = f.x - px;
      const dy = f.y - py;
      if (dx * dx + dy * dy > eatDistSq) continue;

      const def = FOOD_TYPES[spec.xpKey];
      const xpGain = def ? def.xp : 3;
      if (typeof applyPlayerXp === 'function') applyPlayerXp(player, player.xp + xpGain);
      else if (typeof grantPlayerXp === 'function') grantPlayerXp(player, xpGain);
      else {
        player.xp += xpGain;
        if (typeof player.updateFromAnimal === 'function') player.updateFromAnimal();
        if (typeof checkPendingUpgrade === 'function') checkPendingUpgrade();
      }
      f.active = false;
      foodGridRemoveItem(map, indices[i]);
      if (foodIsSourceAttachedItem(f)) {
        foodScheduleSourceRegen(map, f, nowEat, spec);
      } else if (foodIsMudCarrotItem(f)) {
        map._foodMudCarrotPending.push(f);
        foodScheduleMudCarrotRespawnDelay(map, nowEat);
      } else if (foodIsIslandItem(f)) {
        const ref = foodParseIslandGroupId(f.groupId);
        if (ref) {
          f._islandLakeIndex = ref.lakeIndex;
          f._islandIslandIndex = ref.islandIndex;
        }
        map._foodIslandPending.push(f);
        foodScheduleIslandRespawnDelay(map, nowEat);
      } else {
        map._foodPovPendingSlots.push(f);
        foodSchedulePovRespawnDelay(map, nowEat);
      }
    }
  }
};
