// Land food system: cached layouts, lazy image load/unload, spatial queries, unified pulse.

const LAND_FOOD_LAYOUT_CACHE_KEY = 'mope2017.landFood.layout.v1';
const LAND_FOOD_LAYOUT_VERSION = 14;
const RIVER_OCEAN_MUSHROOM_DESPAWN_AT = 10;
const RIVER_OCEAN_MUSHROOM_DESPAWN_MS = 900;
const FOOD_POV_SPAWN_MARGIN_TILES = 4;
const FRUIT_TREE_BUSH_COVER_SCALE = 1.22;
const FOOD_SPATIAL_CELL_PX = 500;
const FOOD_VIEW_MARGIN_PX =
  typeof WATER_PELLET_VIEW_MARGIN_PX !== 'undefined' ? WATER_PELLET_VIEW_MARGIN_PX : TILE_SIZE * 8;
const FOOD_LOAD_MARGIN_PX = FOOD_VIEW_MARGIN_PX + TILE_SIZE * 2;
/** Slower pulse and smaller diameter swing than legacy water pellets. */
const FOOD_PULSE_HZ = 0.35;
const FOOD_PULSE_MAX_OVER_MIN = 1.12;
/** Random POV respawn for consumed static food (not spawner ring food). */
const FOOD_POV_RESPAWN_MIN_MS = 3800;
const FOOD_POV_RESPAWN_MAX_MS = 6500;
const FOOD_ISLAND_RESPAWN_MIN_MS = 4800;
const FOOD_ISLAND_RESPAWN_MAX_MS = 8800;
const FOOD_MUD_CARROT_RESPAWN_MIN_MS = 1100;
const FOOD_MUD_CARROT_RESPAWN_MAX_MS = 2600;
const FOOD_MUD_CARROT_MIN_SEP_PX = TILE_SIZE * 1.35;
const FOOD_POV_MIN_SEP_PX = TILE_SIZE * 0.55;
const FOOD_REGEN_OUT_OF_VIEW_RETRY_MS = 500;
const FOOD_DYNAMIC_SPAWN_POLL_MS = 1000;
const FOOD_WATER_RING_INSET_PX = 20;
const FOOD_WATER_RADIAL_JITTER_PX = 6;
/** Berry/plankton ring: closer to spawner contour, fewer pellets than legacy water-spot caps. */
const FOOD_SPAWNER_RING_INSET_PX = 20;
const FOOD_SPAWNER_RADIAL_JITTER_MAX_PX = 3;
const FOOD_SPAWNER_MAX_MIN = 7;
const FOOD_SPAWNER_MAX_MAX = 10;
/** Mushroom bush: four green circles + centered red mushroom PNG. */
const MUSHROOM_BUSH_FOOTPRINT_TILES = 2.55;
const MUSHROOM_BUSH_ICON_DIAM_TILES = 1.38;
const MUSHROOM_BUSH_CIRCLE_RGBA = '#52dc66';
const FOOD_NEAR_BERRY_BUSH_TILES = 2.8;
const FOOD_NEAR_FRUIT_TREE_TILES = 3.5;
const FOOD_IMAGE_BASE = 'map_features/food/';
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
 * `drawZoomNorm`: on-screen size uses CAMERA_MAX_SCALE like legacy plankton pellets.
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
    drawZoomNorm: true,
    useObbPickup: true,
    dynamic: 'plankton_spawner'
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
  banana: { img: 'land/banana.png', xpKey: 'berry', unit: 'tiles', minSize: 1.25, respawnMs: 12000 },
  coconut: { img: 'land/coconut.png', xpKey: 'berry', unit: 'tiles', minSize: 1.25, respawnMs: 12000 }
};

const FoodImages = {
  _imgs: {},
  _loading: {},
  _wanted: new Set(),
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
    };
    img.onerror = () => {
      delete this._loading[kind];
    };
    img.src = FOOD_IMAGE_BASE + spec.img;
  },
  get(kind) {
    return this._imgs[kind] || null;
  },
  syncLoadedKinds(activeKinds) {
    for (const k of activeKinds) this.request(k);
    for (const k of Object.keys(this._imgs)) {
      if (!activeKinds.has(k)) delete this._imgs[k];
    }
  }
};

function foodPulseMinMaxRadiusPx(ts, spec, item) {
  let minD;
  let maxD;
  if (item.pulseMinRadPx != null) {
    return { minR: item.pulseMinRadPx, maxR: item.pulseMaxRadPx };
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

function assignFoodPulseParams(item, spec, ts, rng) {
  const r = rng || Math.random;
  if (item.pulsePhaseRad == null) item.pulsePhaseRad = r() * Math.PI * 2;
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

function foodRebuildSpatialGrid(map) {
  const cell = FOOD_SPATIAL_CELL_PX;
  const cols = Math.max(1, Math.ceil(map.width / cell));
  const rows = Math.max(1, Math.ceil(map.height / cell));
  const grid = Object.create(null);
  const items = map.foodItems;
  for (let i = 0; i < items.length; i++) {
    const f = items[i];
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

function foodQueryIndices(map, left, top, right, bottom) {
  const grid = map._foodGrid;
  const cell = map._foodGridCell;
  const cols = map._foodGridCols;
  const rows = map._foodGridRows;
  if (!grid || !cell) return null;
  const ix0 = Math.max(0, Math.floor(left / cell) - 1);
  const ix1 = Math.min(cols - 1, Math.floor(right / cell) + 1);
  const iy0 = Math.max(0, Math.floor(top / cell) - 1);
  const iy1 = Math.min(rows - 1, Math.floor(bottom / cell) + 1);
  const out = [];
  const seen = new Set();
  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const bucket = grid[foodGridKey(ix, iy)];
      if (!bucket) continue;
      for (let b = 0; b < bucket.length; b++) {
        const idx = bucket[b];
        if (seen.has(idx)) continue;
        seen.add(idx);
        out.push(idx);
      }
    }
  }
  return out;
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
    const ringDist = Math.max(R * 0.55, R - FOOD_WATER_RING_INSET_PX - radialExtra);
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

function drawMushroomBushIcon(ctx, sx, sy, ts, camScale, img) {
  const diam = MUSHROOM_BUSH_ICON_DIAM_TILES * ts * camScale;
  const half = diam / 2;
  if (img && img.width > 0) {
    ctx.drawImage(img, sx - half, sy - half, diam, diam);
  } else {
    ctx.fillStyle = '#DC143C';
    ctx.beginPath();
    ctx.arc(sx, sy, half, 0, Math.PI * 2);
    ctx.fill();
  }
}

function attachMushroomBushMeta(mb, map) {
  const bush = mb.bush;
  const ext = bush ? bushLayoutExtent(bush) : mushroomBushFootprintRadiusPx(TILE_SIZE);
  mb.underBerryBush = mushroomBushOverlapsRegularBush(mb.x, mb.y, ext, map.berryBushes);
  mb.riverDrift = !!mb.riverDrift || (typeof map.isInRiver === 'function' && map.isInRiver(mb.x, mb.y));
  return mb;
}

function mushroomBushCollisionCircles(mb, ts) {
  const bush = mb.bush;
  if (!bush) return [];
  const pulseMax = 1 + BUSH_PULSE_DIAMETER_EXTRA;
  const centers = bushCornerCentersFromCluster(bush.cx, bush.cy, bush.hx, bush.vy, bush.shearPx);
  const circles = [];
  for (let i = 0; i < 4; i++) {
    circles.push({ x: centers[i].x, y: centers[i].y, r: bush.radiiPx[i] * pulseMax });
  }
  return circles;
}

function mushroomBushCirclesNearPoint(circles, x, y, marginPx) {
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    if (Math.hypot(x - c.x, y - c.y) <= c.r + marginPx) return true;
  }
  return false;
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
    const circles = mushroomBushCollisionCircles(list[i], ts);
    if (!mushroomBushCirclesNearPoint(circles, x, y, r)) continue;
    for (let ci = 0; ci < circles.length; ci++) {
      const c = circles[ci];
      if (Math.hypot(x - c.x, y - c.y) < c.r + r) return true;
    }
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

function foodPointBlocked(map, x, y, r, opts) {
  if (x - r < 0 || x + r > map.width || y - r < 0 || y + r > map.height) return true;
  if (map.isInVolcanoTile1(x, y) || map.isInVolcanoCircle(x, y)) return true;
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

function foodIsBushFoodItem(f) {
  return (
    (f.kind === 'blackberry' || f.kind === 'pear') &&
    f.groupId &&
    String(f.groupId).indexOf('bush_') === 0
  );
}

function foodIsFruitTreeItem(f) {
  return (
    (f.kind === 'banana' || f.kind === 'coconut') &&
    f.groupId &&
    String(f.groupId).indexOf('ftree_') === 0
  );
}

function foodIsSourceAttachedItem(f) {
  return foodIsSpawnerItem(f) || foodIsBushFoodItem(f) || foodIsFruitTreeItem(f);
}

function foodSourceRegenKey(f) {
  if (foodIsSpawnerItem(f)) return f.groupType + ':' + f.groupIndex;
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
  if (foodIsFruitTreeItem(f)) {
    const m = /^ftree_(\d+)$/.exec(String(f.groupId || ''));
    const hill = m ? map.hills[+m[1]] : null;
    if (!hill) return null;
    return { x: hill.x, y: hill.y };
  }
  if (foodIsBushFoodItem(f)) {
    const m = /^bush_(\d+)$/.exec(String(f.groupId || ''));
    const bush = m ? foodLandBerryBushes(map)[+m[1]] : null;
    if (!bush) return null;
    return { x: bush.cx, y: bush.cy };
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
  return null;
}

function foodSourceRegenVisible(map, f, viewBounds) {
  if (foodIsFruitTreeItem(f)) return true;
  if (viewBounds == null) return true;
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
    if (!f.active) continue;
    if (!f.riverDrift && !map.isInRiver(f.x, f.y)) continue;
    const cur = map.getRiverCurrent(f.x, f.y, false);
    if (cur.vx === 0 && cur.vy === 0) continue;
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
  }
  const bushes = mushroomBushes || map.mushroomBushes;
  if (!bushes) return;
  for (let bi = 0; bi < bushes.length; bi++) {
    const mb = bushes[bi];
    if (!mb.riverDrift && !map.isInRiver(mb.x, mb.y)) continue;
    const cur = map.getRiverCurrent(mb.x, mb.y, false);
    if (cur.vx === 0 && cur.vy === 0) continue;
    moveMushroomBushBy(mb, cur.vx * dt, cur.vy * dt);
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

function foodPickPovSpawnPoint(vb, playerX, playerY, ts) {
  const spawnVb = foodExpandViewBounds(vb, ts, FOOD_POV_SPAWN_MARGIN_TILES) || vb;
  if (playerX != null && playerY != null && Math.random() < 0.7) {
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
  if (biome === BIOMES.OCEAN) return 'plankton';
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
          { kind: 'land_berry', w: 7 },
          { kind: 'mushroom_brown', w: 6 },
          { kind: 'water_drop', w: 1 }
        ]
      : [
          { kind: 'mushroom_brown', w: 7 },
          { kind: 'mushroom_red', w: 4 },
          { kind: 'land_berry', w: 6 },
          { kind: 'water_drop', w: 2 }
        ];
  if (foodNearBerryBush(map, x, y)) {
    pairs.push({ kind: 'blackberry', w: 5 }, { kind: 'pear', w: 4 });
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
  if (kind === 'water_drop') return !foodPointBlockedForScatteredWaterDrop(map, x, y, r);
  if (kind === 'blackberry' || kind === 'pear') {
    if (!foodNearBerryBush(map, x, y)) return false;
    return !foodPointBlocked(map, x, y, r, null);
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
    const pt = foodPickPovSpawnPoint(vb, playerX, playerY, ts);
    const kind = foodPickPovKindWeighted(map, pt.x, pt.y);
    if (!foodKindAllowedAtPoint(map, pt.x, pt.y, kind)) continue;
    if (foodTooCloseToActiveFood(items, pt.x, pt.y, FOOD_POV_MIN_SEP_PX)) continue;
    foodReconfigureItem(item, kind, pt.x, pt.y);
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
  const flight = foodRespawnRingTarget(map, f);
  if (!flight) return false;
  if (foodIsBushFoodItem(f) || foodIsFruitTreeItem(f)) {
    foodRespawnAtRingInstant(f, flight);
    return true;
  }
  foodRespawnDynamicItem(f, nowMs, flight.fromX, flight.fromY, flight.targetX, flight.targetY);
  return true;
}

function foodProcessSourceRegenQueues(map, items, nowMs, viewBounds) {
  const queues = map._foodSourceRegenQueues;
  if (!queues) return false;
  let regenGrid = false;
  for (const key in queues) {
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
    regenGrid = true;
  }
  return regenGrid;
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

/** Scale bush layout so pulsed extent covers the hill disk (like spawner satellite coverage). */
function fruitTreeBushFitScale(hill, template) {
  const targetR = hill.radius * (1 + BUSH_PULSE_DIAMETER_EXTRA) * FRUIT_TREE_BUSH_COVER_SCALE;
  return targetR / bushLayoutExtent(template);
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
  const template = buildStandardBushAt(hill.x, hill.y, rng);
  const fitScale = fruitTreeBushFitScale(hill, template);
  fruitTrees.push({
    hillIndex: hi,
    fruitKind,
    fruitMax,
    bush: scaleBushLayout(template, fitScale)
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
  for (let bi = 0; bi < landBushes.length; bi++) {
    const bush = landBushes[bi];
    const roll = rng();
    let kind = null;
    if (roll < 0.55) kind = 'blackberry';
    else if (roll < 0.9) kind = 'pear';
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
        : pickCountWeighted(rng, [
            { n: 6, w: 0.12 },
            { n: 7, w: 0.28 },
            { n: 8, w: 0.3 },
            { n: 9, w: 0.22 },
            { n: 10, w: 0.08 }
          ]);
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

  return { items, mushroomBushes, fruitTrees, mudCarrotCaps };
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
        mudCarrotCaps: generated.mudCarrotCaps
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
      if (tree.bush && tree.fruitMax != null) return tree;
      const hill = map.hills[tree.hillIndex];
      if (!hill) return tree;
      const trng = seededRandom(88301 + tree.hillIndex * 173);
      const template = buildStandardBushAt(hill.x, hill.y, trng);
      const fitScale = fruitTreeBushFitScale(hill, template);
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
        bush: tree.bush || scaleBushLayout(template, fitScale)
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
      return item;
    });
    initDynamicFoodGroups(map);
    seedDynamicFoodItems(map);
    foodBootstrapFruitTreeRegen(map, map.foodItems);
    foodRebuildSpatialGrid(map);
    map._foodLastUpdateMs = performance.now();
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

  resolvePlayerMushroomBushCollision(map, x, y, angle, spriteMeta) {
    const list = map.mushroomBushes;
    if (!list || !list.length) return { x, y };
    const imgW = (spriteMeta && spriteMeta.imgW) || MOUSE_SPRITE_REF_WIDTH;
    const imgH = (spriteMeta && spriteMeta.imgH) || MOUSE_SPRITE_REF_HEIGHT;
    const ts = map.tileSize || TILE_SIZE;
    const contourRadiusWorld = (MOUSE_CONTOUR_DIAMETER_PX / 2) * (ts / imgH);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const eps = 0.2;
    const SMOOTH = 0.38;
    const MAX_PASSES = 18;
    let px = x;
    let py = y;
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      const cwx = px + cos * 0 - sin * 0;
      const cwy = py + sin * 0 + cos * 0;
      let totalDx = 0;
      let totalDy = 0;
      for (let i = 0; i < list.length; i++) {
        const mb = list[i];
        const circles = mushroomBushCollisionCircles(mb, ts);
        if (!mushroomBushCirclesNearPoint(circles, cwx, cwy, contourRadiusWorld + eps + 8)) continue;
        for (let ci = 0; ci < circles.length; ci++) {
          const push = circleCircleSeparationPush(cwx, cwy, contourRadiusWorld, eps, circles[ci]);
          if (!push) continue;
          totalDx += push.dx;
          totalDy += push.dy;
        }
      }
      if (totalDx === 0 && totalDy === 0) break;
      px += totalDx * SMOOTH;
      py += totalDy * SMOOTH;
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
    const spotVisible = (wi) => {
      if (vb == null) return true;
      const ws = map.waterSpots[wi];
      return ws && waterSpotCenterInViewBounds(ws, vb);
    };
    const spawnerVisible = (sp) => {
      if (vb == null) return true;
      return sp && planktonSpawnerCenterInViewBounds(sp, vb);
    };

    for (let i = 0; i < items.length; i++) {
      const f = items[i];
      if (!f.active) continue;
      if (!f.landed && f.spawnStartMs != null) {
        const t = Math.min(1, (nowMs - f.spawnStartMs) / flight);
        const e = 1 - Math.pow(1 - t, 3);
        f.x = f.fromX + (f.targetX - f.fromX) * e;
        f.y = f.fromY + (f.targetY - f.fromY) * e;
        if (t >= 1) {
          f.landed = true;
          f.x = f.targetX;
          f.y = f.targetY;
        }
      }
    }

    const regenGridFromSources = foodProcessSourceRegenQueues(map, items, nowMs, vb);
    if (regenGridFromSources) foodRebuildSpatialGrid(map);
    foodProcessFruitTreeTopUp(map, items, nowMs);
    foodApplyRiverDrift(map, items, map.mushroomBushes, dt);
    if (foodProcessOceanRiverMushroomDespawn(map, items, nowMs)) foodRebuildSpatialGrid(map);

    let regenGrid = false;
    if (foodTryRespawnMudCarrotPending(map, items, nowMs)) regenGrid = true;
    if (foodTryRespawnIslandPending(map, items, nowMs)) regenGrid = true;
    if (foodTryRespawnPendingInPov(map, povBounds || viewBounds, items, nowMs, playerX, playerY)) regenGrid = true;
    if (regenGrid) foodRebuildSpatialGrid(map);

    if (map._foodNextSpawnMs != null && nowMs >= map._foodNextSpawnMs) {
      map._foodNextSpawnMs = nowMs + FOOD_DYNAMIC_SPAWN_POLL_MS;
      let spawned = false;
      for (let wi = 0; wi < map.waterSpots.length && !spawned; wi++) {
        if (!spotVisible(wi)) continue;
        if (foodSourceRegenPendingCount(map, 'water_spot:' + wi) > 0) continue;
        if (foodDynamicGroupCapacityUsed(map, items, 'water_spot', wi) < map._foodWaterSpotMax[wi]) {
          const ws = map.waterSpots[wi];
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
          foodRebuildSpatialGrid(map);
          spawned = true;
        }
      }
      for (let si = 0; si < map.berrySpawners.length && !spawned; si++) {
        if (!spawnerVisible(map.berrySpawners[si])) continue;
        if (foodSourceRegenPendingCount(map, 'berry_spawner:' + si) > 0) continue;
        if (foodDynamicGroupCapacityUsed(map, items, 'berry_spawner', si) < map._foodBerrySpawnerMax[si]) {
          const sp = map.berrySpawners[si];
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
          foodRebuildSpatialGrid(map);
          spawned = true;
        }
      }
      for (let si = 0; si < map.planktonSpawners.length && !spawned; si++) {
        if (!spawnerVisible(map.planktonSpawners[si])) continue;
        if (foodSourceRegenPendingCount(map, 'plankton_spawner:' + si) > 0) continue;
        if (foodDynamicGroupCapacityUsed(map, items, 'plankton_spawner', si) < map._foodPlanktonSpawnerMax[si]) {
          const sp = map.planktonSpawners[si];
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
          foodRebuildSpatialGrid(map);
          spawned = true;
        }
      }
    }
  },

  draw(ctx, map, camera, timeSec, left, top, right, bottom) {
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const camMaxDraw = typeof CAMERA_MAX_SCALE !== 'undefined' ? CAMERA_MAX_SCALE : 3;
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
        if (f && f.active) kindsNeeded.add(f.kind);
      }
    }
    FoodImages.syncLoadedKinds(kindsNeeded);

    const drawList = indices || map.foodItems.map((_, i) => i);
    for (let di = 0; di < drawList.length; di++) {
      const f = map.foodItems[drawList[di]];
      if (!f || !f.active) continue;
      if (f.kind === 'banana' || f.kind === 'coconut') continue;
      const spec = FOOD_KINDS[f.kind];
      if (!spec) continue;
      const pr = getFoodWorldRadiusPx(ts, timeSec, f, spec);
      const cullR = spec.drawZoomNorm ? pr * (camMaxDraw / Math.max(scale, 0.05)) : pr;
      if (f.x + cullR < left || f.x - cullR > right || f.y + cullR < top || f.y - cullR > bottom) continue;
      const sx = (f.x - camX) * scale + screenW / 2;
      const sy = (f.y - camY) * scale + screenH / 2;
      const sr = spec.drawZoomNorm ? pr * camMaxDraw : pr * scale;
      const img = FoodImages.get(f.kind);
      if (img && img.width > 0) {
        if (spec.noRotate) {
          ctx.drawImage(img, sx - sr, sy - sr, sr * 2, sr * 2);
        } else {
          const ang = f.drawAngleRad != null ? f.drawAngleRad : 0;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang);
          ctx.drawImage(img, -sr, -sr, sr * 2, sr * 2);
          ctx.restore();
        }
      } else {
        const def = FOOD_TYPES[spec.xpKey];
        ctx.fillStyle = def ? def.color : '#fff';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },

  drawTreeFruit(ctx, map, camera, timeSec) {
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

    const drawList = indices || map.foodItems.map((_, i) => i);
    for (let di = 0; di < drawList.length; di++) {
      const f = map.foodItems[drawList[di]];
      if (!f || !f.active) continue;
      if (f.kind !== 'banana' && f.kind !== 'coconut') continue;
      const spec = FOOD_KINDS[f.kind];
      const pr = getFoodWorldRadiusPx(ts, timeSec, f, spec);
      if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
      const sx = (f.x - camX) * scale + screenW / 2;
      const sy = (f.y - camY) * scale + screenH / 2;
      const sr = pr * scale;
      const img = FoodImages.get(f.kind);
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

  drawMushroomBushes(ctx, map, camera, timeSec, left, top, right, bottom, opts) {
    const ts = map.tileSize;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const list = map.mushroomBushes || [];
    const underOnly = opts && opts.underBerryBushOnly;
    const aboveOnly = opts && opts.aboveBerryBushesOnly;
    FoodImages.request('mushroom_red');
    const mushImg = FoodImages.get('mushroom_red');
    for (let i = 0; i < list.length; i++) {
      const mb = list[i];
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
      const sx = (mb.x - camX) * scale + screenW / 2;
      const sy = (mb.y - camY) * scale + screenH / 2;
      drawMushroomBushIcon(ctx, sx, sy, ts, scale, mushImg);
    }
  },

  drawMushroomBushesAboveBerryLayer(ctx, map, camera, timeSec) {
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
    });
  },

  drawFruitTrees(ctx, map, camera, timeSec, left, top, right, bottom) {
    const trees = map.fruitTrees || [];
    for (let ti = 0; ti < trees.length; ti++) {
      const tree = trees[ti];
      if (!tree.bush) continue;
      drawScaledBushLayout(ctx, tree.bush, camera, timeSec, left, top, right, bottom, BUSH_FILL_RGBA);
    }
  },

  consumeOverlapping(map, player, timeSec, spriteMeta, nowMs) {
    const imgW = (spriteMeta && spriteMeta.imgW) || MOUSE_SPRITE_REF_WIDTH;
    const imgH = (spriteMeta && spriteMeta.imgH) || MOUSE_SPRITE_REF_HEIGHT;
    const ts = map.tileSize;
    const worldW = imgW * (ts / imgH);
    const worldH = ts;
    const halfW = worldW / 2;
    const halfH = worldH / 2;
    const px = player.x;
    const py = player.y;
    const angle = player.angle;
    const bodyR = Math.hypot(halfW, halfH);
    const margin = bodyR + TILE_SIZE * 2;
    const left = px - margin;
    const right = px + margin;
    const top = py - margin;
    const bottom = py + margin;
    const indices = foodQueryIndices(map, left, top, right, bottom);
    const list = indices || [];
    const nowEat = nowMs != null ? nowMs : performance.now();

    for (let i = 0; i < list.length; i++) {
      const f = map.foodItems[list[i]];
      if (!f || !f.active || !f.landed) continue;
      const spec = FOOD_KINDS[f.kind];
      if (!spec) continue;
      const pr = getFoodWorldRadiusPx(ts, timeSec, f, spec);
      const dx = f.x - px;
      const dy = f.y - py;
      if (dx * dx + dy * dy > (bodyR + pr) * (bodyR + pr)) continue;

      let eaten = false;
      if (spec.useObbPickup && typeof waterPelletOverlapFracWithPlayerObb === 'function') {
        const overlap = waterPelletOverlapFracWithPlayerObb(
          f.x,
          f.y,
          pr,
          px,
          py,
          angle,
          halfW,
          halfH,
          FOOD_OBB_GRID_N
        );
        eaten = overlap >= FOOD_MIN_OVERLAP_FRAC;
      } else {
        eaten = Math.hypot(dx, dy) < bodyR + pr * 0.85;
      }
      if (!eaten) continue;

      const def = FOOD_TYPES[spec.xpKey];
      player.xp += def ? def.xp : 3;
      if (typeof player.updateFromAnimal === 'function') player.updateFromAnimal();
      f.active = false;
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
