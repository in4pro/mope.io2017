// Mope.io September 2017 - Tile-based map
// First layer: land, ocean, arctic tiles from map features folder
// Layout: 300x250 tiles @ 100px. Tile coords: bottom-left (0,0), top-right (299,249) - see MAP_CONFIG.
// Internal rendering uses y-down (ty 0 = top row).
function tileToWorldPx(tx, ty, tileSize = TILE_SIZE) {
  const internalTy = MAP_CONFIG.tilesH - 1 - ty;
  return { x: (tx + 0.5) * tileSize, y: (internalTy + 0.5) * tileSize };
}
/** Convert pixel coords (bottom-left origin) to internal world px (y-down). */
function pixelToInternal(px, py) {
  return { x: px, y: MAP_CONFIG.height - py };
}

/** River texture clip bounds (internal px), aligned with lake_tile / ocean columns. */
function riverClipBoundsPx(ts) {
  const upperRightExtra = (MAP_CONFIG.upperRiverClipRightExtraTiles ?? 0) * ts;
  const upperLeftShift = (MAP_CONFIG.upperRiverClipLeftShiftTiles ?? 0) * ts;
  const lowerShift = (MAP_CONFIG.lowerRiverClipShiftTiles ?? 0) * ts;
  return {
    upperLeft: MAP_CONFIG.lakeTileLeftTile * ts + upperLeftShift,
    upperRight: MAP_CONFIG.oceanRightStart * ts + upperRightExtra,
    lowerLeft: (MAP_CONFIG.oceanLeftEnd - 1) * ts + lowerShift,
    lowerRight: MAP_CONFIG.oceanRightStart * ts + lowerShift
  };
}

/** Volcano center (internal px) from MAP_CONFIG.volcanoCenterUserTiles. */
function volcanoCenterInternalPx(ts) {
  const vc = MAP_CONFIG.volcanoCenterUserTiles;
  return {
    x: (vc.x + 0.5) * ts,
    y: MAP_CONFIG.height - vc.y * ts
  };
}

/** Internal y: bottom of horizontal beach (top of 1-tile lake strip below it; mirrors vertical: beach starts one tile after lake). */
function beachBottomInternalPx(ts) {
  const beachTop = MAP_CONFIG.arcticRows * ts - 4 * ts;
  return beachTop + 4 * ts;
}

/** Top internal y of horizontal lake_tile strips (below horizontal beach). */
function horizontalLakeStripTopInternalPx(ts) {
  return beachBottomInternalPx(ts);
}

/** X-axis ocean inner circle row: center internal y = beach bottom + tiles + half tile − up adjustment. */
const HORIZONTAL_INNER_CIRCLE_ROW_DOWN_FROM_BEACH_BOTTOM_TILES = 5;
const HORIZONTAL_INNER_CIRCLE_ROW_UP_TILES = 0.5;

/** Bottom-left py (user px) of horizontal ocean-inner-circle row. */
function horizontalOceanRowUserPy(ts) {
  const centerInternal =
    beachBottomInternalPx(ts) +
    HORIZONTAL_INNER_CIRCLE_ROW_DOWN_FROM_BEACH_BOTTOM_TILES * ts +
    ts / 2 -
    HORIZONTAL_INNER_CIRCLE_ROW_UP_TILES * ts;
  return MAP_CONFIG.height - centerInternal;
}

function iceExcludeBeachRectsInternal() {
  const ts = TILE_SIZE;
  const beachTop = MAP_CONFIG.arcticRows * ts - 4 * ts;
  const mapH = MAP_CONFIG.height;
  const mapW = MAP_CONFIG.width;
  const lakeL = MAP_CONFIG.lakeTileLeftTile * ts;
  const lakeR = MAP_CONFIG.lakeTileRightTile * ts;
  const vertH = mapH - beachTop;
  return [
    [lakeL + ts, beachTop, 400, vertH],
    [lakeR - 400, beachTop, 400, vertH],
    [200, beachTop, lakeL + ts - 200, 400],
    [lakeR - 100, beachTop, mapW - (lakeR - 100), 400]
  ];
}

// Tile image loader - loads land, ocean, arctic, river tiles from map features folder
const TileTextures = {
  land: null,
  ocean: null,
  arctic: null,
  upperRiver: null,
  lowerRiver: null,
  upperWave: null,
  lowerWave: null,
  volcanoTile: null,
  volcanoTile1: null,
  volcanoTiles: null,
  lavaTile: null,
  lakeFloorTile: null,
  lakeTile: null,
  islandTile: null,
  beachTile: null,
  iceBaseTile: null,
  iceTopTile: null,
  mudBaseTile: null,
  mudTopTile: null,
  hillLand: null,
  hillOcean: null,
  hillArctic: null,
  hillRock: null,
  /** `map_features/food/plankton.png`; plankton spawner pickups. */
  planktonFood: null,
  /** `map_features/fire.png`; volcano fire hazards. */
  fire: null,
  loaded: false,

  load(callback) {
    const base = 'map_features/';
    const cacheBust = '?v=' + Date.now();
    const loadImg = (name) => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load ${name}`));
      img.src = base + name + cacheBust;
    });
    const tileWithoutGrid = (img) => {
      const c = document.createElement('canvas');
      c.width = c.height = 100;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, img.width || 100, img.height || 100, 0, 0, 100, 100);
      return c;
    };
    Promise.all([
      loadImg('land_tile.png'),
      loadImg('ocean_tile.png'),
      loadImg('arctic_tile.png')
    ]).then(([land, ocean, arctic]) => {
      this.land = tileWithoutGrid(land);
      this.ocean = tileWithoutGrid(ocean);
      this.oceanMinimap = this.ocean;
      this.arctic = tileWithoutGrid(arctic);
      this.loaded = true;
      // Load lake, river and wave images optionally (don't break if missing)
      Promise.allSettled([
        loadImg('lake_tile.png'),
        loadImg('upper_river.png'),
        loadImg('lower_river.png'),
        loadImg('upper_wave.png'),
        loadImg('lower_wave.png'),
        loadImg('volcano_tile1.png'),
        loadImg('volcano_tile.png'),
        loadImg('volcano_tiles.png'),
        loadImg('lava_tile.png'),
        loadImg('lake_floor_tile.png'),
        loadImg('island_tile.png'),
        loadImg('beach_tile.png'),
        loadImg('ice_base_tile.png'),
        loadImg('ice_top_tile.png'),
        loadImg('mud_base_tile.png'),
        loadImg('mud_top_tile.png'),
        loadImg('hill.png'),
        loadImg('ocean_hill.png'),
        loadImg('arctic_hill.png'),
        loadImg('rock.png'),
        loadImg('food/plankton.png'),
        loadImg('fire.png')
      ]).then(([ltRes, ur, lr, uw, lw, vb, vt, vts, ll, lft, islandTileRes, beachTileRes, iceBaseRes, iceTopRes, mudBaseRes, mudTopRes, hillLandRes, hillOceanRes, hillArcticRes, hillRockRes, planktonRes, fireRes]) => {
        this.lakeTile = ltRes.status === 'fulfilled' ? ltRes.value : null;
        this.upperRiver = ur.status === 'fulfilled' ? ur.value : null;
        this.lowerRiver = lr.status === 'fulfilled' ? lr.value : null;
        this.upperWave = uw.status === 'fulfilled' ? uw.value : null;
        this.lowerWave = lw.status === 'fulfilled' ? lw.value : null;
        this.volcanoTile1 = vb.status === 'fulfilled' ? vb.value : null;
        this.volcanoTile = vt.status === 'fulfilled' ? vt.value : null;
        this.volcanoTiles = vts.status === 'fulfilled' ? vts.value : null;
        this.lavaTile = ll.status === 'fulfilled' ? ll.value : null;
        this.lakeFloorTile = lft && lft.status === 'fulfilled' ? lft.value : null;
        this.islandTile = islandTileRes && islandTileRes.status === 'fulfilled' ? islandTileRes.value : null;
        this.beachTile = beachTileRes && beachTileRes.status === 'fulfilled' ? beachTileRes.value : null;
        this.iceBaseTile = iceBaseRes && iceBaseRes.status === 'fulfilled' ? iceBaseRes.value : null;
        this.iceTopTile = iceTopRes && iceTopRes.status === 'fulfilled' ? iceTopRes.value : null;
        this.mudBaseTile = mudBaseRes && mudBaseRes.status === 'fulfilled' ? mudBaseRes.value : null;
        this.mudTopTile = mudTopRes && mudTopRes.status === 'fulfilled' ? mudTopRes.value : null;
        this.hillLand = hillLandRes && hillLandRes.status === 'fulfilled' ? hillLandRes.value : null;
        this.hillOcean = hillOceanRes && hillOceanRes.status === 'fulfilled' ? hillOceanRes.value : null;
        this.hillArctic = hillArcticRes && hillArcticRes.status === 'fulfilled' ? hillArcticRes.value : null;
        this.hillRock = hillRockRes && hillRockRes.status === 'fulfilled' ? hillRockRes.value : null;
        this.planktonFood = planktonRes && planktonRes.status === 'fulfilled' ? planktonRes.value : null;
        this.fire = fireRes && fireRes.status === 'fulfilled' ? fireRes.value : null;
      });
      if (callback) callback();
    }).catch(err => {
      console.warn('Tile textures failed to load, using fallback:', err);
      if (callback) callback();
    });
  }
};

// River layout (tiles); must match draw / isInWaterOrLavaMainArea
const RIVER_TY_SHIFT = 12;
const RIVER_OVERLAP = 2;

/** True if upper_river / lower_river texture pixel reads as water (blue), not bank/land. */
function riverPixelIsBlue(r, g, b, a) {
  if (a < 40) return false;
  if (b >= 100 && b > r + 15 && b > g + 8) return true;
  if (b >= 85 && g >= 70 && r < 80 && b > r + 10) return true;
  return false;
}

function getRiverImagePixelData(img) {
  if (!img || !img.complete) return null;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;
  if (!img._riverPixelData) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    img._riverPixelData = ctx.getImageData(0, 0, w, h);
    img._riverPixelW = w;
    img._riverPixelH = h;
  }
  return img._riverPixelData;
}

function sampleRiverIsBlue(img, ix, iy) {
  const data = getRiverImagePixelData(img);
  if (!data) return false;
  const w = img._riverPixelW;
  const h = img._riverPixelH;
  const px = Math.floor(ix);
  const py = Math.floor(iy);
  if (px < 0 || py < 0 || px >= w || py >= h) return false;
  const i = (py * w + px) * 4;
  const d = data.data;
  return riverPixelIsBlue(d[i], d[i + 1], d[i + 2], d[i + 3]);
}

const BIOMES = {
  LAND: 0,
  OCEAN: 1,
  ARCTIC: 2,
  LAVA: 3,
  LAKE: 4,
  MUD: 5,
  RIVER: 6,
  BEACH: 7
};

const BIOME_COLORS = {
  [BIOMES.LAND]: '#3d7a2e',
  [BIOMES.OCEAN]: '#1a3a5a',
  [BIOMES.ARCTIC]: '#f0f8ff',
  [BIOMES.LAVA]: '#ff6b35',
  [BIOMES.LAKE]: '#3498db',
  [BIOMES.MUD]: '#8b7355',
  [BIOMES.RIVER]: '#2980b9',
  [BIOMES.BEACH]: '#d4a84b'
};

/** volcano_tile1 disc diameter in tiles (lava ring + decorative circles scale from this). */
const VOLCANO_TILE1_DIAMETER_TILES = 32.5;
/** Solid lava pop spots (replaces lava_pop.png): #ff8800, same pulse as former PNG draw. */
const LAVA_POP_FILL = '#ff8800';

/** Concentric solid discs at volcano center (world px); drawn largest first, smallest on top. */
/** Scaled from 6-tile base: all diameters × (7/6). */
const VOLCANO_CENTER_STACK_LAYERS = [
  { dTiles: 7, color: '#815427' },
  { dTiles: 4.15, color: '#6e4b29' },
  { dTiles: 3.44, color: '#543d28' },
  { dTiles: 3.12, color: '#3f3124' },
  { dTiles: 2.28, color: '#ff6000' }
];

// Seeded random for consistent lava lake generation (same position, radius, amount every time)
function seededRandom(seed) {
  return () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

const FIRE_WIDTH_TILES = 0.9;
const FIRE_HEIGHT_TILES = 0.75;
/** @deprecated use FIRE_HEIGHT_TILES */
const FIRE_SIZE_TILES = FIRE_HEIGHT_TILES;
const FIRE_COLLIDER_RADIUS_TILES = FIRE_WIDTH_TILES * 0.5;
const BLACK_DRAGON_FIRE_DRAW_MULT = 1.68;
const BLACK_DRAGON_FIRE_COLLIDER_MULT = 1.52;
const FIRE_FLIP_INTERVAL_SEC = 0.25;
const FIRE_MIN_SEP_TILES = 1.5;
const FIRE_LAUNCH_FLIGHT_MS = 520;
const FIRE_LAUNCH_DECEL_START = 0.52;
const FIRE_LAUNCH_STOP_SPEED = 14;
const FIRE_LAUNCH_DECEL_TAU_SEC = 0.24;
const FIRE_LAND_IDLE_MS = 2000;
const FIRE_DIE_MS = 480;
const FIRE_MAX_PER_LAKE_MIN = 2;
const FIRE_MAX_PER_LAKE_MAX = 3;
const FIRE_SPAWN_INTERVAL_MIN_MS = 2200;
const FIRE_SPAWN_INTERVAL_MAX_MS = 4000;
const FIRE_LAUNCH_SCALE_START = 0.08;
const FIRE_DIE_SCALE_END = 0.06;
const FIRE_PULSE_RAD_PER_SEC = 6.5;
const FIRE_PULSE_AMP = 0.08;
const FIRE_BASE_CIRCLE_COLOR = '#b9de68';
const FIRE_BASE_CIRCLE_DIAM_FRAC = 0.8;
const FIRE_BASE_CIRCLE_ALPHA_MIN = 0.34;
const FIRE_BASE_CIRCLE_ALPHA_MAX = 0.82;
/** Lift circle center upward vs fire foot (fraction of pulsed fire height). */
const FIRE_BASE_CIRCLE_Y_LIFT_FRAC = 0.17;
const DRAGON_FIRE_TRAVEL_TILES = 5;
const FIRE_LAND_EXTRA_MIN_TILES = 0.35;
const FIRE_LAND_EXTRA_MAX_TILES = 2.15;

function fireWorldRadiusPx(ts) {
  return FIRE_COLLIDER_RADIUS_TILES * (ts || TILE_SIZE);
}

function fireSpawnIntervalMs() {
  return (
    FIRE_SPAWN_INTERVAL_MIN_MS +
    Math.random() * (FIRE_SPAWN_INTERVAL_MAX_MS - FIRE_SPAWN_INTERVAL_MIN_MS)
  );
}

function fireCurrentSizeScale(f, nowMs) {
  if (!f) return 1;
  if (f.phase === 'flight') {
    if (f._travelPx > 0 && f._dist != null) {
      const u = Math.min(1, f._dist / (f._travelPx + f._travelPx * 0.28));
      const e = 1 - Math.pow(1 - u, 3);
      return FIRE_LAUNCH_SCALE_START + (1 - FIRE_LAUNCH_SCALE_START) * e;
    }
    const start = f.spawnStartMs != null ? f.spawnStartMs : nowMs;
    const t = Math.min(1, (nowMs - start) / FIRE_LAUNCH_FLIGHT_MS);
    const e = 1 - Math.pow(1 - t, 3);
    return FIRE_LAUNCH_SCALE_START + (1 - FIRE_LAUNCH_SCALE_START) * e;
  }
  if (f.phase === 'dying') {
    const start = f.dieStartMs != null ? f.dieStartMs : nowMs;
    const t = Math.min(1, (nowMs - start) / FIRE_DIE_MS);
    return 1 - (1 - FIRE_DIE_SCALE_END) * t;
  }
  return 1;
}

function fireDrawSizeMult(f) {
  return f && f._drawSizeMult != null && f._drawSizeMult > 0 ? f._drawSizeMult : 1;
}

function fireAspectWidthOverHeight() {
  return FIRE_WIDTH_TILES / FIRE_HEIGHT_TILES;
}

function fireCurrentRadiusPx(f, nowMs) {
  const base = f && f.r > 0 ? f.r : fireWorldRadiusPx(TILE_SIZE);
  return base * fireCurrentSizeScale(f, nowMs) * fireDrawSizeMult(f);
}

function fireSpriteFlipped(timeSec) {
  return Math.floor((timeSec || 0) / FIRE_FLIP_INTERVAL_SEC) % 2 === 1;
}

function firePulseScale(timeSec, phaseRad) {
  return 1 + FIRE_PULSE_AMP * Math.sin((timeSec || 0) * FIRE_PULSE_RAD_PER_SEC + (phaseRad || 0));
}

function firePulseBlend(timeSec, phaseRad) {
  const s = Math.sin((timeSec || 0) * FIRE_PULSE_RAD_PER_SEC + (phaseRad || 0));
  return (s + 1) * 0.5;
}

function drawFireBaseCircle(ctx, sx, sy, pw, ph, pulseBlend, alphaMult) {
  if (!ctx || !(pw > 0) || !(ph > 0)) return;
  const blend = pulseBlend != null ? pulseBlend : 0.5;
  const fillA =
    (FIRE_BASE_CIRCLE_ALPHA_MIN +
      (FIRE_BASE_CIRCLE_ALPHA_MAX - FIRE_BASE_CIRCLE_ALPHA_MIN) * blend) *
    (alphaMult != null ? alphaMult : 1);
  if (fillA <= 0.001) return;
  const r = (pw * FIRE_BASE_CIRCLE_DIAM_FRAC) / 2;
  const cx = sx;
  const cy = sy + ph / 2 - ph * FIRE_BASE_CIRCLE_Y_LIFT_FRAC;
  ctx.save();
  ctx.globalAlpha *= fillA;
  ctx.fillStyle = FIRE_BASE_CIRCLE_COLOR;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFireSprite(ctx, img, sx, sy, w, h, timeSec, alpha, pulsePhaseRad, drawBaseCircle) {
  if (!ctx || !img || !(w > 0) || !(h > 0) || !(alpha > 0.001)) return;
  const pulse = firePulseScale(timeSec, pulsePhaseRad);
  const pw = w * pulse;
  const ph = h * pulse;
  if (drawBaseCircle !== false) {
    drawFireBaseCircle(ctx, sx, sy, pw, ph, firePulseBlend(timeSec, pulsePhaseRad), alpha);
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(sx, sy);
  if (fireSpriteFlipped(timeSec)) ctx.scale(-1, 1);
  ctx.drawImage(img, -pw / 2, -ph / 2, pw, ph);
  ctx.restore();
}

function fireOverlapsLava(map, x, y, r) {
  if (typeof map.isLava === 'function' && map.isLava(x, y)) return true;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (map.isLava(x + Math.cos(a) * r, y + Math.sin(a) * r)) return true;
  }
  return false;
}

function firePointBlockedOnLand(map, x, y, r, fires) {
  if (x - r < 0 || x + r > map.width || y - r < 0 || y + r > map.height) return true;
  if (fireOverlapsLava(map, x, y, r)) return true;
  if (typeof map.isBodyOfWater === 'function' && map.isBodyOfWater(x, y)) return true;
  if (typeof map.isPointOnHillOrRock === 'function' && map.isPointOnHillOrRock(x, y, true)) {
    return true;
  }
  const list = fires || map.fires;
  if (list) {
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!o || !o.active || !o.landed) continue;
      const or = fireCurrentRadiusPx(o, performance.now());
      if (Math.hypot(x - o.x, y - o.y) < r + or + map.tileSize * 0.35) return true;
    }
  }
  return false;
}

function firePointBlocked(map, x, y, r, fires) {
  if (!map.isInVolcanoTile1(x, y)) return true;
  return firePointBlockedOnLand(map, x, y, r, fires);
}

function lavaLakeFireLaunchOrigin(lake) {
  const mainR = (lake.w || 0) * 0.5;
  const dist = mainR * (0.12 + Math.random() * 0.52);
  const ang = Math.random() * Math.PI * 2;
  return {
    x: lake.x + Math.cos(ang) * dist,
    y: lake.y + Math.sin(ang) * dist
  };
}

function pickFireLaunchTarget(map, lake, fires) {
  const ts = map.tileSize;
  const r = fireWorldRadiusPx(ts);
  const lakeR = lavaLakeDrawCoverageRadiusPx(lake, ts);
  const minDist = lakeR + r + FIRE_LAND_EXTRA_MIN_TILES * ts;
  const maxDist = lakeR + r + FIRE_LAND_EXTRA_MAX_TILES * ts;
  let last = null;
  for (let attempt = 0; attempt < 28; attempt++) {
    const ang = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * Math.max(ts * 0.2, maxDist - minDist);
    const x = lake.x + Math.cos(ang) * dist;
    const y = lake.y + Math.sin(ang) * dist;
    last = { x, y };
    if (!firePointBlocked(map, x, y, r, fires)) return last;
  }
  if (last && !fireOverlapsLava(map, last.x, last.y, r) && map.isInVolcanoTile1(last.x, last.y)) {
    return last;
  }
  return null;
}

function countFiresForLake(fires, lakeIndex) {
  let n = 0;
  if (!fires || lakeIndex == null || lakeIndex < 0) return 0;
  for (let i = 0; i < fires.length; i++) {
    const f = fires[i];
    if (!f || !f.active || f.lakeIndex !== lakeIndex) continue;
    if (f.phase === 'flight') continue;
    n++;
  }
  return n;
}

function lavaLakeVisibleForFire(map, lake, vb) {
  if (!vb) return true;
  const r = lavaLakeDrawCoverageRadiusPx(lake, map.tileSize) + TILE_SIZE * 8;
  return (
    lake.x + r >= vb.left &&
    lake.x - r <= vb.right &&
    lake.y + r >= vb.top &&
    lake.y - r <= vb.bottom
  );
}

function buildLaunchedFire(map, fromX, fromY, targetX, targetY, nowMs, lakeIndex) {
  const ts = map.tileSize;
  const dx = targetX - fromX;
  const dy = targetY - fromY;
  const travelPx = Math.hypot(dx, dy) || ts;
  const cruiseSpeed = travelPx / Math.max(0.08, FIRE_LAUNCH_FLIGHT_MS / 1000);
  if (map._nextFireId == null) map._nextFireId = 1;
  const mag = travelPx || 1;
  return {
    id: map._nextFireId++,
    lakeIndex: lakeIndex != null ? lakeIndex : -1,
    x: fromX,
    y: fromY,
    fromX,
    fromY,
    targetX,
    targetY,
    spawnStartMs: nowMs,
    landedAtMs: null,
    dieStartMs: null,
    landed: false,
    active: true,
    phase: 'flight',
    r: fireWorldRadiusPx(ts),
    sizeScale: FIRE_LAUNCH_SCALE_START,
    _dirX: dx / mag,
    _dirY: dy / mag,
    _travelPx: travelPx,
    _dist: 0,
    _speed: cruiseSpeed * 0.55,
    _cruiseSpeed: cruiseSpeed,
    _lastMs: nowMs
  };
}

function createLaunchedFire(map, lakeIndex, nowMs) {
  const lake = map.lavaLakes[lakeIndex];
  if (!lake) return null;
  const target = pickFireLaunchTarget(map, lake, map.fires);
  if (!target) return null;
  const from = lavaLakeFireLaunchOrigin(lake);
  return buildLaunchedFire(map, from.x, from.y, target.x, target.y, nowMs, lakeIndex);
}

function pickDragonFireLaunchTarget(map, fromX, fromY, dirX, dirY, travelTiles) {
  const ts = map.tileSize;
  const tiles = travelTiles > 0 ? travelTiles : DRAGON_FIRE_TRAVEL_TILES;
  const travelPx = tiles * ts;
  const dMag = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / dMag;
  const uy = dirY / dMag;
  return { x: fromX + ux * travelPx, y: fromY + uy * travelPx };
}

function fireVolleyDirOffsets(count, spreadRad) {
  if (count <= 1) return [0];
  if (count === 2) return [-spreadRad * 0.5, spreadRad * 0.5];
  if (count >= 3) return [-spreadRad, 0, spreadRad];
  return [0];
}

function fireRotateDir(dirX, dirY, angleRad) {
  const mag = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / mag;
  const ny = dirY / mag;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return { x: nx * c - ny * s, y: nx * s + ny * c };
}

function spawnDragonFireProjectile(map, player, nowMs) {
  if (!map || !player) return false;
  if (typeof playerMouthWorldPos !== 'function') return false;
  const mouth = playerMouthWorldPos(player);
  if (!mouth) return false;
  const now = nowMs != null ? nowMs : performance.now();
  const travelTiles =
    typeof playerDragonFireTravelTiles === 'function'
      ? playerDragonFireTravelTiles(player)
      : DRAGON_FIRE_TRAVEL_TILES;
  let count = 1;
  let spreadRad = 0;
  if (player.animal === 'black_dragon') {
    const xp = player.xp != null ? player.xp : 0;
    if (xp >= 20000000) {
      count = 3;
      spreadRad = (30 * Math.PI) / 180;
    } else {
      count = 2;
      spreadRad = (45 * Math.PI) / 180;
    }
  }
  const offsets = fireVolleyDirOffsets(count, spreadRad);
  if (!map.fires) map.fires = [];
  for (let i = 0; i < offsets.length; i++) {
    const dir = fireRotateDir(mouth.dirX, mouth.dirY, offsets[i]);
    const target = pickDragonFireLaunchTarget(
      map,
      mouth.x,
      mouth.y,
      dir.x,
      dir.y,
      travelTiles
    );
    const fire = buildLaunchedFire(map, mouth.x, mouth.y, target.x, target.y, now, -1);
    fire._shooterRef = player;
    if (typeof projectileApplyShooterMomentum === 'function') {
      projectileApplyShooterMomentum(fire, player, fire._dirX, fire._dirY, {
        flightSec: FIRE_LAUNCH_FLIGHT_MS / 1000,
        travelPxKey: '_travelPx',
        cruiseKey: '_cruiseSpeed',
        speedKey: '_speed',
        speedStartRatio: 0.55,
        retarget: true
      });
    }
    if (player.animal === 'black_dragon') {
      fire._drawSizeMult = BLACK_DRAGON_FIRE_DRAW_MULT;
      fire.r = fireWorldRadiusPx(map.tileSize) * BLACK_DRAGON_FIRE_COLLIDER_MULT;
    }
    map.fires.push(fire);
  }
  return true;
}

function fireWasShotByEntity(f, entity) {
  return !!(f && entity && f._shooterRef != null && f._shooterRef === entity);
}

function fireIsDragonPlayerShot(f) {
  const shooter = f && f._shooterRef;
  if (!shooter) return false;
  const animal = shooter.animal;
  return animal === 'dragon' || animal === 'black_dragon';
}

function fireEntityBodyRadiusWorld(entity, map) {
  const ts = map && map.tileSize ? map.tileSize : TILE_SIZE;
  if (entity && entity._isOceanSnail && typeof snailCollisionRadiusPx === 'function') {
    return snailCollisionRadiusPx(ts);
  }
  if (typeof foodPlayerBodyRadiusWorld === 'function') {
    return foodPlayerBodyRadiusWorld(entity, ts);
  }
  return ts * 0.45;
}

function flyingFireOverlapsEntity(f, entity, map, nowMs) {
  if (!f || !entity || entity._died) return false;
  if (!f.active || f.phase !== 'flight' || f.landed) return false;
  if (fireWasShotByEntity(f, entity)) return false;
  const entityR = fireEntityBodyRadiusWorld(entity, map);
  const fireR = fireCurrentRadiusPx(f, nowMs);
  return Math.hypot(entity.x - f.x, entity.y - f.y) <= fireR + entityR * 0.94;
}

function tryConsumeFlyingFireOnEntity(map, f, entity, nowMs) {
  if (!flyingFireOverlapsEntity(f, entity, map, nowMs)) return false;
  const sizeScale = f.sizeScale != null ? f.sizeScale : fireCurrentSizeScale(f, nowMs);
  const size = map.tileSize * FIRE_HEIGHT_TILES * sizeScale * fireDrawSizeMult(f);
  if (
    typeof playerCanBurnFromFire === 'function'
      ? playerCanBurnFromFire(entity, f)
      : typeof playerCanCatchFire === 'function' && playerCanCatchFire(entity)
  ) {
    if (typeof playerIgnite === 'function') {
      playerIgnite(entity, nowMs, { x: f.x, y: f.y, size, hideFireId: null });
    }
  }
  return true;
}

function processFlyingFireEntityCollisions(map, nowMs, entities) {
  const fires = map && map.fires;
  if (!fires || !fires.length || !entities || !entities.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i];
    if (!f || !f.active || f.phase !== 'flight') continue;
    for (let e = 0; e < entities.length; e++) {
      const entity = entities[e];
      if (!entity || entity._died) continue;
      if (tryConsumeFlyingFireOnEntity(map, f, entity, now)) {
        f.active = false;
        fires.splice(i, 1);
        break;
      }
    }
  }
}

function ensureFireSpawnSchedulers(map, resetAll) {
  const lakes = map.lavaLakes || [];
  if (!map.fires) map.fires = [];
  if (resetAll) {
    map.fires = [];
    map._nextFireId = 1;
    map._fireLakeMax = new Array(lakes.length);
    map._fireNextSpawnMs = new Array(lakes.length);
  } else {
    if (!map._fireLakeMax) map._fireLakeMax = [];
    if (!map._fireNextSpawnMs) map._fireNextSpawnMs = [];
  }
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  for (let i = 0; i < lakes.length; i++) {
    if (resetAll || map._fireNextSpawnMs[i] == null) {
      map._fireLakeMax[i] =
        FIRE_MAX_PER_LAKE_MIN +
        Math.floor(Math.random() * (FIRE_MAX_PER_LAKE_MAX - FIRE_MAX_PER_LAKE_MIN + 1));
      map._fireNextSpawnMs[i] = now + 200 + Math.random() * 3200;
    }
  }
  if (map._fireLakeMax.length > lakes.length) map._fireLakeMax.length = lakes.length;
  if (map._fireNextSpawnMs.length > lakes.length) map._fireNextSpawnMs.length = lakes.length;
}

function initFireLaunchState(map) {
  ensureFireSpawnSchedulers(map, true);
}

/** Max world radius from lake center for draw culling (boundary pulse, inners, edge blobs). */
function lavaLakeDrawCoverageRadiusPx(lake, ts) {
  const boundaryR = lake.boundaryRadius != null ? lake.boundaryRadius : lake.w / 2 + ts * 0.2;
  let m = boundaryR + 8;
  const inner = lake.innerCircles;
  if (inner && inner.length) {
    for (let i = 0; i < inner.length; i++) {
      const c = inner[i];
      const d = Math.hypot(c.x - lake.x, c.y - lake.y) + c.w / 2 * 1.05;
      if (d > m) m = d;
    }
  }
  const edges = lake.edgeCircles;
  if (edges && edges.length) {
    for (let i = 0; i < edges.length; i++) {
      const c = edges[i];
      const d = Math.hypot(c.x - lake.x, c.y - lake.y) + 25;
      if (d > m) m = d;
    }
  }
  return m;
}

function worldDiscInView(cx, cy, radiusPx, left, top, right, bottom) {
  if (radiusPx <= 0) return false;
  return (
    cx + radiusPx >= left &&
    cx - radiusPx <= right &&
    cy + radiusPx >= top &&
    cy - radiusPx <= bottom
  );
}

// Baked lake data — user tile coords (bottom-left origin); positions relative to rivers, arctic, map size as before
let BAKED_LAKE_DATA = null;

function generateLake(ts, userTileX, userTileY, diameterTiles, islands, name, lakeR) {
  const LAKE_W = diameterTiles * ts;
  const LAKE_FLOOR_RADIUS = LAKE_W / 2;
  const LAKE_TILE_RADIUS_MIN = 984 * (LAKE_W / 2000);
  const LAKE_TILE_RADIUS_MAX = 1008 * (LAKE_W / 2000);
  const LAKE_EDGE_RADIUS = LAKE_TILE_RADIUS_MIN;
  const x = (userTileX + 0.5) * ts;
  const y = MAP_CONFIG.height - (userTileY + 0.5) * ts;
  const gapOptions = [100, 110, 120, 130, 140];
  const sizeTiers = [
    { min: 0.37, max: 0.40 },
    { min: 0.48, max: 0.52 },
    { min: 0.52, max: 0.58 }
  ];
  const patterns = [
    ['small', 'small', 'medium', 'medium', 'large'],
    ['small', 'medium', 'medium', 'medium', 'large']
  ];
  const tierIdx = { small: 0, medium: 1, large: 2 };
  const innerCircles = [];
  const pattern = patterns[Math.floor(lakeR() * 2)];
  const sizes = pattern.map(t => {
    const tier = sizeTiers[tierIdx[t]];
    return LAKE_W * (tier.min + lakeR() * (tier.max - tier.min));
  });
  const gaps = [];
  for (let j = 0; j < 5; j++) gaps.push(gapOptions[Math.floor(lakeR() * 5)]);
  const gapSum = gaps.reduce((a, b) => a + b, 0);
  const scaledGaps = gaps.map(g => (g / gapSum) * Math.PI * 2);
  sizes.sort((a, b) => b - a);
  scaledGaps.sort((a, b) => b - a);
  let angle = lakeR() * Math.PI * 2;
  for (let j = 0; j < 5; j++) {
    const innerDiameter = sizes[j];
    const innerRadius = innerDiameter / 2;
    const stickOutFraction = 0.25 + lakeR() * 0.08;
    const innerDistFromCenter = LAKE_EDGE_RADIUS - innerRadius * (1 - stickOutFraction);
    const ix = x + Math.cos(angle) * innerDistFromCenter;
    const iy = y + Math.sin(angle) * innerDistFromCenter;
    innerCircles.push({ x: ix, y: iy, w: innerDiameter, h: innerDiameter });
    angle += scaledGaps[j];
  }
  return {
    name, x, y, w: LAKE_W, h: LAKE_W, radius: LAKE_FLOOR_RADIUS,
    floorRadius: LAKE_FLOOR_RADIUS,
    tileRadiusMin: LAKE_TILE_RADIUS_MIN,
    tileRadiusMax: LAKE_TILE_RADIUS_MAX,
    mainCircleMaxRadius: LAKE_TILE_RADIUS_MAX,
    smallCircleDist: LAKE_TILE_RADIUS_MAX + 25 + 7,
    isArctic: false, innerCircles, islands
  };
}

function getBakedLakeData(ts, mapWidth, arcticBottom) {
  if (BAKED_LAKE_DATA) return BAKED_LAKE_DATA;
  const lakeR = seededRandom(54321);
  const lakeR2 = seededRandom(11111);
  const lakeR3 = seededRandom(22222);
  const lakeR4 = seededRandom(33333);

  // Island centers: offset from lake center scaled by newDiameter/oldDiameter so layout matches previous
  const upperCx = 145.5;
  const upperCy = 185.5;
  const upperScale = 32.5 / 30;
  const u1x = upperCx + (141.5 - upperCx) * upperScale;
  const u1y = upperCy + (184.5 - upperCy) * upperScale;
  const upperIslands = [
    { x: u1x * ts, y: MAP_CONFIG.height - u1y * ts },
    {
      x: (150 + 0.5) * ts,
      y: MAP_CONFIG.height - (193 + 0.5) * ts
    }
  ];
  const upperLake = generateLake(ts, 145, 185, 32.5, upperIslands, 'upper_lake', lakeR);

  const leftCx = 90.5;
  const leftCy = 121.5;
  const leftScale = 27.5 / 25;
  const l2x = leftCx + (96.5 - leftCx) * leftScale;
  const l2y = leftCy + (113.5 - leftCy) * leftScale;
  const leftPull = 0.085;
  const leftIslands = [
    {
      x: (90 + 0.5) * ts,
      y: MAP_CONFIG.height - (126 + 0.5) * ts
    },
    {
      x: (l2x + (leftCx - l2x) * leftPull) * ts,
      y: MAP_CONFIG.height - (l2y + (leftCy - l2y) * leftPull) * ts
    }
  ];
  const leftLake = generateLake(ts, 90, 121, 27.5, leftIslands, 'left_lake', lakeR2);

  const rightCx = 208.5;
  const rightCy = 86.5;
  const rightScale = 27.5 / 25;
  const r2x = rightCx + (208.5 - rightCx) * rightScale;
  const r2y = rightCy + (79.5 - rightCy) * rightScale;
  const rightPull = 0.092;
  const rightIslands = [
    {
      x: (211 + 0.5) * ts,
      y: MAP_CONFIG.height - (86 + 0.5) * ts
    },
    {
      x: (r2x + (rightCx - r2x) * rightPull) * ts,
      y: MAP_CONFIG.height - (r2y + (rightCy - r2y) * rightPull) * ts
    }
  ];
  const rightLake = generateLake(ts, 208, 86, 27.5, rightIslands, 'right_lake', lakeR3);

  const bottomIslands = [
    {
      x: (127 + 0.5) * ts,
      y: MAP_CONFIG.height - (30 + 0.5) * ts
    }
  ];
  const bottomLake = generateLake(ts, 125, 28, 27.5, bottomIslands, 'bottom_lake', lakeR4);

  BAKED_LAKE_DATA = [upperLake, leftLake, rightLake, bottomLake];
  return BAKED_LAKE_DATA;
}

// Small circles: place on circumference at radius where they won't overlap main circle or inner circles
const SMALL_CIRCLE_RADIUS = 25;

function computeEdgeCircles(lake, lakeIndex) {
  const edgeCircles = [];
  const cx = lake.x;
  const cy = lake.y;
  const mainCircleMaxRadius = lake.mainCircleMaxRadius ?? 1008;
  const smallCircleDist = lake.smallCircleDist ?? mainCircleMaxRadius + 25 + 7;

  const overlapsWithMain = (sx, sy) => {
    const d = Math.hypot(sx - cx, sy - cy);
    return d - SMALL_CIRCLE_RADIUS < mainCircleMaxRadius;
  };

  const overlapsWithInner = (sx, sy) => {
    for (const inner of lake.innerCircles) {
      const ir = inner.w / 2;
      const dist = Math.hypot(sx - inner.x, sy - inner.y);
      if (dist < SMALL_CIRCLE_RADIUS + ir) return true;
    }
    return false;
  };

  const isValidPosition = (angle) => {
    const sx = cx + Math.cos(angle) * smallCircleDist;
    const sy = cy + Math.sin(angle) * smallCircleDist;
    return !overlapsWithMain(sx, sy) && !overlapsWithInner(sx, sy);
  };

  const validAngles = [];
  for (let deg = 0; deg < 360; deg += 4) {
    const angle = (deg * Math.PI) / 180;
    if (isValidPosition(angle)) validAngles.push(angle);
  }

  if (validAngles.length >= 2) {
    const r = seededRandom(77777 + lakeIndex);
    const i1 = Math.floor(r() * validAngles.length);
    const a1 = validAngles[i1];
    const angularDist = (a, b) => {
      let d = Math.abs(a - b);
      if (d > Math.PI) d = 2 * Math.PI - d;
      return d;
    };
    const remaining = validAngles.filter((_, i) => i !== i1);
    const a2 = remaining.reduce((best, a) =>
      angularDist(a, a1) > angularDist(best, a1) ? a : best
    );
    edgeCircles.push(
      { x: cx + Math.cos(a1) * smallCircleDist, y: cy + Math.sin(a1) * smallCircleDist, w: 50, h: 50 },
      { x: cx + Math.cos(a2) * smallCircleDist, y: cy + Math.sin(a2) * smallCircleDist, w: 50, h: 50 }
    );
  } else if (validAngles.length === 1) {
    const a = validAngles[0];
    edgeCircles.push({ x: cx + Math.cos(a) * smallCircleDist, y: cy + Math.sin(a) * smallCircleDist, w: 50, h: 50 });
  }

  return edgeCircles;
}

function iceCircleHitsRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  return Math.hypot(cx - nx, cy - ny) < r;
}

/** User tile center (bottom-left origin) in [UX_MIN,UX_MAX]×[UY_MIN,UY_MAX]; circle must not hit beach rects. */
function isIceCenterValidForBounds(cx, cy, R, ts, uTxMin, uTxMax, uTyMin, uTyMax) {
  const utx = cx / ts - 0.5;
  const uty = MAP_CONFIG.height / ts - cy / ts - 0.5;
  if (utx < uTxMin || utx > uTxMax || uty < uTyMin || uty > uTyMax) return false;
  for (const b of iceExcludeBeachRectsInternal()) {
    if (iceCircleHitsRect(cx, cy, R, b[0], b[1], b[2], b[3])) return false;
  }
  return true;
}

/** Added to top diameter in tiles; base and radius scale from `topW + baseExtra`. */
const ICE_PATCH_DIAMETER_EXTRA_TILES = 4;

function buildSingleIcePatch(ts, cx, cy, rIce) {
  const topDiameterTiles = 16 + Math.floor(rIce() * 3) + ICE_PATCH_DIAMETER_EXTRA_TILES;
  const topW = topDiameterTiles * ts;
  const topR = topW / 2;
  const baseExtra = 55 + Math.floor(rIce() * 12);
  const baseW = topW + baseExtra;
  const R = baseW / 2;

  const baseInner = [10, 7, 8, 6];
  const innerDiametersTiles = baseInner.map((d) => {
    const j = Math.floor(rIce() * 3) - 1;
    return Math.max(4, Math.min(12, d + j));
  });
  const angleJ = (rIce() - 0.5) * 14;
  const anglesDeg = [120 + angleJ, 210 + angleJ, 300 + angleJ, 30 + angleJ];
  const stickOut = 0.26 + rIce() * 0.06;
  const innerCircles = [];
  const edgeRadius = R;
  for (let j = 0; j < 4; j++) {
    const innerDiameter = innerDiametersTiles[j] * ts;
    const innerRadius = innerDiameter / 2;
    const angle = (anglesDeg[j] * Math.PI) / 180;
    const innerDistFromCenter = edgeRadius - innerRadius * (1 - stickOut);
    const ix = cx + Math.cos(angle) * innerDistFromCenter;
    const iy = cy + Math.sin(angle) * innerDistFromCenter;
    innerCircles.push({ x: ix, y: iy, w: innerDiameter, h: innerDiameter });
  }

  const edgeCircles = [];
  const smallAnglesDeg = [75, 165, 255, 345];
  const overlapsAnyInner = (sx, sy, smallR) => {
    for (const ic of innerCircles) {
      const ir = ic.w / 2;
      if (Math.hypot(sx - ic.x, sy - ic.y) < smallR + ir - 2) return true;
    }
    return false;
  };
  for (let i = 0; i < 4; i++) {
    let angle = (smallAnglesDeg[i] * Math.PI) / 180 + (rIce() - 0.5) * 0.06;
    const diam = 50 + Math.floor(rIce() * 51);
    const smallR = diam / 2;
    const dist = R;
    let sx = cx + Math.cos(angle) * dist;
    let sy = cy + Math.sin(angle) * dist;
    for (let att = 0; att < 12 && overlapsAnyInner(sx, sy, smallR); att++) {
      angle += Math.PI / 24;
      sx = cx + Math.cos(angle) * dist;
      sy = cy + Math.sin(angle) * dist;
    }
    edgeCircles.push({ x: sx, y: sy, w: diam, h: diam });
  }

  const topMaxDiameterPx = Math.min(baseW - 40, topW + 15 + Math.floor(rIce() * 35));

  return {
    x: cx,
    y: cy,
    baseDiameter: baseW,
    topDiameter: topW,
    radius: R,
    topRadius: topR,
    topMaxDiameterPx,
    innerCircles,
    edgeCircles
  };
}

/**
 * Ice patches in arctic (user tile bounds), then two removed at random → seven.
 */
function generateIcePatches(ts) {
  const uTxMin = 20;
  const uTxMax = 280;
  const uTyMin = 228;
  const uTyMax = 235;
  const rPos = seededRandom(84848);
  const patches = [];
  const clusterDefs = [
    { frac: 0.08, count: 2 },
    { frac: 0.5, count: 3 },
    { frac: 0.72, count: 2 },
    { frac: 0.93, count: 2 }
  ];
  let iceSeed = 90000;

  const internalFromUserTile = (utx, uty) => {
    const cx = (utx + 0.5) * ts;
    const cy = MAP_CONFIG.height - (uty + 0.5) * ts;
    return { cx, cy };
  };

  const clusterSpacingXTiles = 22;
  for (const cl of clusterDefs) {
    const baseTx = uTxMin + cl.frac * (uTxMax - uTxMin) + (rPos() - 0.5) * 1.5;
    for (let k = 0; k < cl.count; k++) {
      const kOff = k - (cl.count - 1) / 2;
      let utx = baseTx + kOff * clusterSpacingXTiles + (rPos() - 0.5) * 2;
      let uty =
        uTyMin +
        rPos() * (uTyMax - uTyMin) +
        kOff * 3.6 +
        (rPos() - 0.5) * 0.5;
      utx = Math.max(uTxMin, Math.min(uTxMax, utx));
      uty = Math.max(uTyMin, Math.min(uTyMax, uty));
      let { cx, cy } = internalFromUserTile(utx, uty);
      const rIce = seededRandom(iceSeed++);
      let probe = buildSingleIcePatch(ts, cx, cy, rIce);
      if (!isIceCenterValidForBounds(cx, cy, probe.radius, ts, uTxMin, uTxMax, uTyMin, uTyMax)) {
        uty = Math.min(uTyMax, uty + 1);
        ({ cx, cy } = internalFromUserTile(
          Math.max(uTxMin, Math.min(uTxMax, utx + (rPos() - 0.5) * 4)),
          uty
        ));
        probe = buildSingleIcePatch(ts, cx, cy, seededRandom(iceSeed++));
      }
      patches.push(probe);
    }
  }

  const rDrop = seededRandom(91919);
  if (patches.length > 2) {
    const i0 = Math.floor(rDrop() * patches.length);
    let i1 = Math.floor(rDrop() * (patches.length - 1));
    if (i1 >= i0) i1++;
    const hi = Math.max(i0, i1);
    const lo = Math.min(i0, i1);
    patches.splice(hi, 1);
    patches.splice(lo, 1);
  }

  return patches;
}

/** Mud patch diameter (tiles); spacing uses ~30×30 land “cells” between centers. */
const MUD_BASE_DIAMETER_TILES = 18;
/** Min distance between mud patch centers (px), ~30 tiles — no overlap + spread. */
const MUD_MIN_CENTER_SPACING_TILES = 30;
/** Original mud center (user tile coords, bottom-left origin). */
const MUD_ORIGINAL_TILE_TX = 182;
const MUD_ORIGINAL_TILE_TY = 125;
/** Max radius from mud center to outer décor (edge circles + ring blob); used for bounds + collision. */
function mudMaxOuterRadiusPx(ts) {
  return (MUD_BASE_DIAMETER_TILES * ts) / 2 + 140;
}

/** Distance from point to axis-aligned rectangle (0 if inside). */
function distPointToAxisRect(px, py, minX, maxX, minY, maxY) {
  const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0;
  const dy = py < minY ? minY - py : py > maxY ? py - maxY : 0;
  return Math.hypot(dx, dy);
}

/** Inner river-water rects (same fractions as `mudPointInRiverWaterZone` fallback) for distance scoring. */
function mudRiverWaterRects(map) {
  const ts = map.tileSize;
  const RIVER_IMG_H = MAP_CONFIG.riverImgH;
  const RIVER_IMG_W = MAP_CONFIG.riverImgW;
  const UPPER_TY = map.tilesH - 1 - MAP_CONFIG.upperRiverOffset - RIVER_TY_SHIFT;
  const LOWER_TY = map.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + RIVER_TY_SHIFT;
  const rc = riverClipBoundsPx(ts);
  const left = RIVER_IMG_W * 0.14;
  const right = RIVER_IMG_W * 0.86;
  const top = RIVER_IMG_H * 0.05;
  const bot = RIVER_IMG_H * 0.95;
  const riverYUpper = UPPER_TY * ts;
  const riverYLower = LOWER_TY * ts;
  const rects = [];
  const nUpper = Math.ceil((rc.upperRight - rc.upperLeft) / (RIVER_IMG_W - RIVER_OVERLAP));
  for (let i = 0; i < nUpper; i++) {
    const rx = rc.upperLeft + i * (RIVER_IMG_W - RIVER_OVERLAP);
    rects.push({ minX: rx + left, maxX: rx + right, minY: riverYUpper + top, maxY: riverYUpper + bot });
  }
  const nLower = Math.ceil((rc.lowerRight - rc.lowerLeft) / (RIVER_IMG_W - RIVER_OVERLAP));
  for (let i = 0; i < nLower; i++) {
    const lowerRiverX = rc.lowerRight - (i + 1) * RIVER_IMG_W + i * RIVER_OVERLAP;
    rects.push({ minX: lowerRiverX + left, maxX: lowerRiverX + right, minY: riverYLower + top, maxY: riverYLower + bot });
  }
  return rects;
}

/** Minimum distance from (x,y) to volcano disc + decorative volcano circles (outside = positive). */
function mudVolcanoClearance(map, x, y) {
  let d = Math.hypot(x - map.volcanoCenterX, y - map.volcanoCenterY) - map.volcanoRadiusPx;
  for (const c of map.volcanoCircles) {
    d = Math.min(d, Math.hypot(x - c.x, y - c.y) - c.w / 2);
  }
  for (const c of map.volcanoSmallCircles) {
    d = Math.min(d, Math.hypot(x - c.x, y - c.y) - c.w / 2);
  }
  return d;
}

/** Minimum distance to lake / lava-lake water (main + inner + edge circles). */
function mudLakeLavaClearance(map, x, y) {
  let minD = Infinity;
  for (const lake of map.lakes) {
    minD = Math.min(minD, Math.hypot(x - lake.x, y - lake.y) - lake.radius);
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        minD = Math.min(minD, Math.hypot(x - c.x, y - c.y) - c.w / 2);
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        minD = Math.min(minD, Math.hypot(x - c.x, y - c.y) - 25);
      }
    }
  }
  const ts = map.tileSize;
  for (const lake of map.lavaLakes) {
    const mainR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
    minD = Math.min(minD, Math.hypot(x - lake.x, y - lake.y) - mainR);
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        minD = Math.min(minD, Math.hypot(x - c.x, y - c.y) - c.w / 2);
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        minD = Math.min(minD, Math.hypot(x - c.x, y - c.y) - 25);
      }
    }
  }
  return minD === Infinity ? 1e9 : minD;
}

/** Lava lakes only (for land hill cluster scoring — water lakes allowed nearby). */
function mudLavaLakeClearanceOnly(map, x, y) {
  let minD = Infinity;
  const ts = map.tileSize;
  for (const lake of map.lavaLakes) {
    const mainR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
    minD = Math.min(minD, Math.hypot(x - lake.x, y - lake.y) - mainR);
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        minD = Math.min(minD, Math.hypot(x - c.x, y - c.y) - c.w / 2);
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        minD = Math.min(minD, Math.hypot(x - c.x, y - c.y) - 25);
      }
    }
  }
  return minD === Infinity ? 1e9 : minD;
}

/** Minimum distance to approximated river-water regions (matches mud river fallback rects). */
function mudRiverClearance(map, x, y) {
  let minD = Infinity;
  for (const r of mudRiverWaterRects(map)) {
    minD = Math.min(minD, distPointToAxisRect(x, y, r.minX, r.maxX, r.minY, r.maxY));
  }
  return minD === Infinity ? 1e9 : minD;
}

/** Signed distance to nearest mud patch edge (negative if inside a patch). */
function mudPatchClearance(map, x, y) {
  let minD = Infinity;
  for (const mud of map.mudPatches) {
    minD = Math.min(minD, Math.hypot(x - mud.x, y - mud.y) - mud.radius);
  }
  return minD === Infinity ? 1e9 : minD;
}

/** Tile size of each world chunk for hill logic (300×250 tiles → 12×10 chunks). */
const CHUNK_TILE_SIZE = 25;

/** Rivers, ice, mud, volcano, or water/lava lakes — used for per-chunk coverage and placement avoidance. */
function pointInTerrainFeatureForHillCoverage(map, x, y) {
  if (map.mudPointInRiverWaterZone(x, y)) return true;
  for (const ice of map.icePatches) {
    if (Math.hypot(x - ice.x, y - ice.y) < ice.radius) return true;
    if (ice.innerCircles) {
      for (const c of ice.innerCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
    if (ice.edgeCircles) {
      for (const c of ice.edgeCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
  }
  for (const mud of map.mudPatches) {
    if (Math.hypot(x - mud.x, y - mud.y) < mud.radius) return true;
    if (mud.innerCircles) {
      for (const c of mud.innerCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
    if (mud.edgeCircles) {
      for (const c of mud.edgeCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
  }
  if (map.isInVolcanoTile1(x, y) || map.isInVolcanoCircle(x, y)) return true;
  for (const c of map.volcanoSmallCircles) {
    if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
  }
  for (const lake of map.lakes) {
    if (Math.hypot(x - lake.x, y - lake.y) < lake.radius) return true;
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        if (Math.hypot(x - c.x, y - c.y) < 25) return true;
      }
    }
  }
  const ts = map.tileSize;
  for (const lake of map.lavaLakes) {
    const mainR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
    if (Math.hypot(x - lake.x, y - lake.y) < mainR) return true;
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        if (Math.hypot(x - c.x, y - c.y) < 25) return true;
      }
    }
  }
  return false;
}

/** Volcano tile + decorative circles — hills never placed here (hard block). */
function pointInVolcanoForHills(map, x, y) {
  if (map.isInVolcanoTile1(x, y) || map.isInVolcanoCircle(x, y)) return true;
  for (const c of map.volcanoSmallCircles) {
    if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
  }
  return false;
}

function circleHitsVolcanoForHills(map, x, y, r) {
  if (pointInVolcanoForHills(map, x, y)) return true;
  const n = 8;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    const px = x + Math.cos(ang) * r * 0.92;
    const py = y + Math.sin(ang) * r * 0.92;
    if (pointInVolcanoForHills(map, px, py)) return true;
  }
  return false;
}

/** Blue water lakes only (not lava). */
function pointInWaterLakeForHills(map, x, y) {
  for (const lake of map.lakes) {
    if (Math.hypot(x - lake.x, y - lake.y) < lake.radius) return true;
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        if (Math.hypot(x - c.x, y - c.y) < 25) return true;
      }
    }
  }
  return false;
}

function pointInLavaLakeAreaForHills(map, x, y) {
  const ts = map.tileSize;
  for (const lake of map.lavaLakes) {
    const mainR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
    if (Math.hypot(x - lake.x, y - lake.y) < mainR) return true;
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        if (Math.hypot(x - c.x, y - c.y) < 25) return true;
      }
    }
  }
  return false;
}

/**
 * Placement preference (higher = better). Volcano = invalid. Mud/ice/open = 100.
 * Slightly lower on water/lava lakes and rivers so we do not pack lakes; not so low that halos form around features.
 */
function placementPreferenceScore(map, x, y) {
  if (pointInVolcanoForHills(map, x, y)) return -Infinity;
  if (pointInWaterLakeForHills(map, x, y)) return 72;
  if (pointInLavaLakeAreaForHills(map, x, y)) return 74;
  if (chunkTileHasRiver(map, x, y)) return 88;
  return 100;
}

/**
 * Hill centers in this chunk's pixel bounds (half-open on max edge so chunks partition the map).
 */
function countHillsInChunk(hills, bounds) {
  let n = 0;
  for (const h of hills) {
    if (h.x >= bounds.minX && h.x < bounds.maxX && h.y >= bounds.minY && h.y < bounds.maxY) n++;
  }
  return n;
}

/** 0 at chunk edges, 1 at center (min distance to chunk border / max possible for this rectangle). */
function chunkInteriorPreference01(x, y, bounds) {
  const minEdge = Math.min(
    x - bounds.minX,
    bounds.maxX - x,
    y - bounds.minY,
    bounds.maxY - y
  );
  const halfW = (bounds.maxX - bounds.minX) * 0.5;
  const halfH = (bounds.maxY - bounds.minY) * 0.5;
  const maxMinEdge = Math.max(1e-6, Math.min(halfW, halfH));
  return Math.min(1, Math.max(0, minEdge / maxMinEdge));
}

/**
 * Per-chunk hill budget (main pass) — varied so maps are not perfectly even; volcano chunk skipped.
 */
function targetChunkHillBudget(ch, rng) {
  const f = ch.featureCoverage;
  if (f > 0.95) return 0;
  let base;
  if (f > 0.88) base = rng() < 0.48 ? 2 : 4;
  else if (f > 0.55) base = rng() < 0.32 ? 2 : rng() < 0.82 ? 3 : 4;
  else base = rng() < 0.2 ? 3 : rng() < 0.75 ? 4 : 5;
  const db = ch.dominantBiome;
  if (db === 'land' || db === 'arctic') base += 1;
  return base;
}

/**
 * Mild nudge when the chunk is feature-heavy; avoids huge score gaps that create rings of empty space.
 */
function weightedPlacementPreferenceScore(map, x, y, chunkFeatureCoverage) {
  const p = placementPreferenceScore(map, x, y);
  const cov = chunkFeatureCoverage == null ? 0 : chunkFeatureCoverage;
  if (p === -Infinity || cov < 0.06) return p;
  if (p >= 99) return p + cov * 5;
  const bias = Math.min(1, cov * 0.85);
  return p - (100 - p) * bias * 0.35;
}

const WATER_LAKE_HILLS_PER_CHUNK_MAX = 1;

function waterLakeHillCountInChunk(map, hills, bounds) {
  let n = 0;
  for (const h of hills) {
    if (h.x < bounds.minX || h.x >= bounds.maxX || h.y < bounds.minY || h.y >= bounds.maxY) continue;
    if (pointInWaterLakeForHills(map, h.x, h.y)) n++;
  }
  return n;
}

function chunkTileHasRiver(map, cx, cy) {
  return map.mudPointInRiverWaterZone(cx, cy);
}

function chunkTileHasIce(map, cx, cy) {
  for (const ice of map.icePatches) {
    if (Math.hypot(cx - ice.x, cy - ice.y) < ice.radius) return true;
    if (ice.innerCircles) {
      for (const c of ice.innerCircles) {
        if (Math.hypot(cx - c.x, cy - c.y) < c.w / 2) return true;
      }
    }
    if (ice.edgeCircles) {
      for (const c of ice.edgeCircles) {
        if (Math.hypot(cx - c.x, cy - c.y) < c.w / 2) return true;
      }
    }
  }
  return false;
}

function chunkTileHasMud(map, cx, cy) {
  for (const mud of map.mudPatches) {
    if (Math.hypot(cx - mud.x, cy - mud.y) < mud.radius) return true;
    if (mud.innerCircles) {
      for (const c of mud.innerCircles) {
        if (Math.hypot(cx - c.x, cy - c.y) < c.w / 2) return true;
      }
    }
    if (mud.edgeCircles) {
      for (const c of mud.edgeCircles) {
        if (Math.hypot(cx - c.x, cy - c.y) < c.w / 2) return true;
      }
    }
  }
  return false;
}

function chunkTileHasVolcano(map, cx, cy) {
  if (map.isInVolcanoTile1(cx, cy) || map.isInVolcanoCircle(cx, cy)) return true;
  for (const c of map.volcanoSmallCircles) {
    if (Math.hypot(cx - c.x, cy - c.y) < c.w / 2) return true;
  }
  return false;
}

function chunkTileHasLake(map, cx, cy) {
  for (const lake of map.lakes) {
    if (Math.hypot(cx - lake.x, cy - lake.y) < lake.radius) return true;
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        if (Math.hypot(cx - c.x, cy - c.y) < c.w / 2) return true;
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        if (Math.hypot(cx - c.x, cy - c.y) < 25) return true;
      }
    }
  }
  const ts = map.tileSize;
  for (const lake of map.lavaLakes) {
    const mainR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
    if (Math.hypot(cx - lake.x, cy - lake.y) < mainR) return true;
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        if (Math.hypot(cx - c.x, cy - c.y) < c.w / 2) return true;
      }
    }
    if (lake.edgeCircles) {
      for (const c of lake.edgeCircles) {
        if (Math.hypot(cx - c.x, cy - c.y) < 25) return true;
      }
    }
  }
  return false;
}

/**
 * World chunks for hill generation: center, dominant biome name, feature flags, and feature pixel coverage.
 * Map is 300×250 tiles with 25×25 chunks → 12×10 (not 14×10 along x; 12×25 = 300).
 */
function buildWorldChunks(map) {
  const ts = map.tileSize;
  const chunksX = Math.ceil(map.tilesW / CHUNK_TILE_SIZE);
  const chunksY = Math.ceil(map.tilesH / CHUNK_TILE_SIZE);
  const chunks = [];
  for (let cj = 0; cj < chunksY; cj++) {
    for (let ci = 0; ci < chunksX; ci++) {
      const tx0 = ci * CHUNK_TILE_SIZE;
      const tx1 = Math.min((ci + 1) * CHUNK_TILE_SIZE - 1, map.tilesW - 1);
      const ty0 = cj * CHUNK_TILE_SIZE;
      const ty1 = Math.min((cj + 1) * CHUNK_TILE_SIZE - 1, map.tilesH - 1);
      const bounds = {
        minX: tx0 * ts,
        maxX: (tx1 + 1) * ts,
        minY: ty0 * ts,
        maxY: (ty1 + 1) * ts
      };
      const centerX = ((tx0 + tx1) / 2 + 0.5) * ts;
      const centerY = ((ty0 + ty1) / 2 + 0.5) * ts;
      let featureTiles = 0;
      let arcticC = 0;
      let oceanC = 0;
      let landC = 0;
      const features = { river: false, ice: false, mud: false, volcano: false, lakes: false };
      const tileCount = (tx1 - tx0 + 1) * (ty1 - ty0 + 1);
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const cx = (tx + 0.5) * ts;
          const cy = (ty + 0.5) * ts;
          const tb = map.getTileBiome(tx, ty);
          if (tb === BIOMES.ARCTIC) arcticC++;
          else if (tb === BIOMES.OCEAN) oceanC++;
          else landC++;
          if (chunkTileHasRiver(map, cx, cy)) features.river = true;
          if (chunkTileHasIce(map, cx, cy)) features.ice = true;
          if (chunkTileHasMud(map, cx, cy)) features.mud = true;
          if (chunkTileHasVolcano(map, cx, cy)) features.volcano = true;
          if (chunkTileHasLake(map, cx, cy)) features.lakes = true;
          if (pointInTerrainFeatureForHillCoverage(map, cx, cy)) featureTiles++;
        }
      }
      let dominantBiome = 'land';
      let maxC = landC;
      if (arcticC > maxC) {
        dominantBiome = 'arctic';
        maxC = arcticC;
      }
      if (oceanC > maxC) {
        dominantBiome = 'ocean';
        maxC = oceanC;
      }
      chunks.push({
        ci,
        cj,
        tx0,
        tx1,
        ty0,
        ty1,
        centerX,
        centerY,
        bounds,
        biomeName: dominantBiome,
        dominantBiome,
        landTileCount: landC,
        arcticTileCount: arcticC,
        oceanTileCount: oceanC,
        features,
        featureCoverage: featureTiles / tileCount
      });
    }
  }
  return chunks;
}

/** Maximize this: bottleneck clearance to volcano, lakes/lava, and rivers (higher = farther from all). */
function mudMinClearanceToFeatures(map, x, y) {
  return Math.min(mudVolcanoClearance(map, x, y), mudLakeLavaClearance(map, x, y), mudRiverClearance(map, x, y));
}

/** Among valid centers, pick one with maximum mudMinClearanceToFeatures. */
function pickBestMudCenter(map, patches, candidatePoints) {
  let bestX = null;
  let bestY = null;
  let bestScore = -Infinity;
  for (let i = 0; i < candidatePoints.length; i++) {
    const [cx, cy] = candidatePoints[i];
    if (!isValidMudCenter(map, cx, cy, patches)) continue;
    const s = mudMinClearanceToFeatures(map, cx, cy);
    if (s > bestScore) {
      bestScore = s;
      bestX = cx;
      bestY = cy;
    }
  }
  if (bestX == null) return null;
  return { x: bestX, y: bestY, score: bestScore };
}

/** Ice top / ice base diameter ratio (reference: ~21 tile top + 60px base skirt, same as `buildSingleIcePatch`). */
function iceTopToBaseDiameterRatio(ts) {
  const topDiameterTiles = 21;
  const baseExtraPx = 60;
  const topW = topDiameterTiles * ts;
  return topW / (topW + baseExtraPx);
}

/** Reference ice base radius (px) for scaling mud inner/edge décor. */
function iceReferenceBaseRadiusPx(ts) {
  return (21 * ts + 60) / 2;
}

/** Angles (rad) from center to other features; pick ring angle at midpoint of largest gap. */
function mudRingAngleMaxAngularSeparation(siteAngles) {
  const twoPi = Math.PI * 2;
  if (!siteAngles.length) return Math.PI / 4;
  const a = siteAngles.map((x) => ((x % twoPi) + twoPi) % twoPi).sort((u, v) => u - v);
  const n = a.length;
  let bestGap = -1;
  let bestMid = a[0];
  for (let i = 0; i < n; i++) {
    const a0 = a[i];
    const a1 = i < n - 1 ? a[i + 1] : a[0] + twoPi;
    const gap = a1 - a0;
    if (gap > bestGap) {
      bestGap = gap;
      bestMid = (a0 + a1) / 2;
    }
  }
  return ((bestMid % twoPi) + twoPi) % twoPi;
}

function buildSingleMudPatch(ts, cx, cy, rIce) {
  const baseW = MUD_BASE_DIAMETER_TILES * ts;
  const R = baseW / 2;
  const ratio = iceTopToBaseDiameterRatio(ts);
  const topW = baseW * ratio;
  const topR = topW / 2;
  const decorScale = R / iceReferenceBaseRadiusPx(ts);

  const baseInner = [10, 7, 8, 6];
  const innerDiametersTiles = baseInner.map((d) => {
    const j = Math.floor(rIce() * 3) - 1;
    return Math.max(4, Math.min(12, d + j));
  });
  const angleJ = (rIce() - 0.5) * 14;
  const anglesDeg = [120 + angleJ, 210 + angleJ, 300 + angleJ, 30 + angleJ];
  const stickOut = 0.26 + rIce() * 0.06;
  const innerCircles = [];
  const edgeRadius = R;
  for (let j = 0; j < 4; j++) {
    const innerDiameter = innerDiametersTiles[j] * ts * decorScale;
    const innerRadius = innerDiameter / 2;
    const angle = (anglesDeg[j] * Math.PI) / 180;
    const innerDistFromCenter = edgeRadius - innerRadius * (1 - stickOut);
    const ix = cx + Math.cos(angle) * innerDistFromCenter;
    const iy = cy + Math.sin(angle) * innerDistFromCenter;
    innerCircles.push({ x: ix, y: iy, w: innerDiameter, h: innerDiameter });
  }

  const edgeCircles = [];
  const smallAnglesDeg = [75, 165, 255, 345];
  const overlapsAnyInner = (sx, sy, smallR) => {
    for (const ic of innerCircles) {
      const ir = ic.w / 2;
      if (Math.hypot(sx - ic.x, sy - ic.y) < smallR + ir - 2) return true;
    }
    return false;
  };
  /** 1 or 2 slots: smaller “big” circle near mud_base rim (mud_top); regular offset outward along same ray */
  const nBoost = 1 + Math.floor(rIce() * 2);
  const boostIdx = new Set();
  while (boostIdx.size < nBoost) boostIdx.add(Math.floor(rIce() * 4));
  const MUD_EDGE_BIG_SCALE = 1.25;
  const sortedBoostSlots = [...boostIdx].sort((a, b) => a - b);

  for (let i = 0; i < 4; i++) {
    if (nBoost === 0 && i === 3) continue;
    let angle = (smallAnglesDeg[i] * Math.PI) / 180 + (rIce() - 0.5) * 0.06;
    const diam = (50 + Math.floor(rIce() * 51)) * decorScale;
    const smallR = diam / 2;
    if (boostIdx.has(i)) {
      const bigDiam = diam * MUD_EDGE_BIG_SCALE;
      const bigR = bigDiam / 2;
      const boostOrder = sortedBoostSlots.indexOf(i);
      let theta = boostOrder === 0 ? Math.PI / 4 : (3 * Math.PI) / 4;
      const baseDist = Math.max(0, R - bigR);
      let bx = cx + Math.cos(theta) * baseDist;
      let by = cy + Math.sin(theta) * baseDist;
      for (let att = 0; att < 12 && overlapsAnyInner(bx, by, bigR); att++) {
        theta += Math.PI / 24;
        bx = cx + Math.cos(theta) * baseDist;
        by = cy + Math.sin(theta) * baseDist;
      }
      edgeCircles.push({ x: bx, y: by, w: bigDiam, h: bigDiam });
    } else {
      const dist = R + smallR * 0.18;
      let sx = cx + Math.cos(angle) * dist;
      let sy = cy + Math.sin(angle) * dist;
      for (let att = 0; att < 12 && overlapsAnyInner(sx, sy, smallR); att++) {
        angle += Math.PI / 24;
        sx = cx + Math.cos(angle) * dist;
        sy = cy + Math.sin(angle) * dist;
      }
      edgeCircles.push({ x: sx, y: sy, w: diam, h: diam });
    }
  }

  // One 25px-radius circle on ring R+30: angle = midpoint of largest angular gap vs inner + other edge centers
  const mudVolcSmallR = ts / 4;
  const mudVolcDiam = mudVolcSmallR * 2;
  const mudVolcDist = R + 30;
  const siteAngles = [];
  for (const ic of innerCircles) {
    siteAngles.push(Math.atan2(ic.y - cy, ic.x - cx));
  }
  for (const ec of edgeCircles) {
    siteAngles.push(Math.atan2(ec.y - cy, ec.x - cx));
  }
  let mvAngle = mudRingAngleMaxAngularSeparation(siteAngles);
  let mvx = cx + Math.cos(mvAngle) * mudVolcDist;
  let mvy = cy + Math.sin(mvAngle) * mudVolcDist;
  for (let att = 0; att < 24 && overlapsAnyInner(mvx, mvy, mudVolcSmallR); att++) {
    mvAngle += Math.PI / 36;
    mvx = cx + Math.cos(mvAngle) * mudVolcDist;
    mvy = cy + Math.sin(mvAngle) * mudVolcDist;
  }
  edgeCircles.push({ x: mvx, y: mvy, w: mudVolcDiam, h: mudVolcDiam });

  const topMaxDiameterPx = Math.min(baseW - 40, topW + 15 + Math.floor(rIce() * 35));

  return {
    x: cx,
    y: cy,
    baseDiameter: baseW,
    topDiameter: topW,
    radius: R,
    topRadius: topR,
    topMaxDiameterPx,
    innerCircles,
    edgeCircles
  };
}

/**
 * True if (x,y) can be a mud patch center: land only, not volcano/rivers/lakes/ocean strips/lava/arctic,
 * not inside volcano small circles or lake/lava edge circles, far from other muds, full footprint inside map/land.
 */
function isValidMudCenter(map, x, y, existingPatches) {
  const ts = map.tileSize;
  const outer = mudMaxOuterRadiusPx(ts);
  const edgePad = ts * 0.5;

  if (map.getBaseBiome(x, y) !== BIOMES.LAND) return false;
  if (y < map.arcticHeight) return false;
  if (x <= map.landLeft || x >= map.landRight) return false;

  if (x - outer < edgePad || x + outer > map.width - edgePad || y - outer < edgePad || y + outer > map.height - edgePad)
    return false;
  if (x - outer < map.landLeft + edgePad || x + outer > map.landRight - edgePad) return false;

  if (map.isInVolcanoTile1(x, y)) return false;
  if (map.isMudPlacementBlocked(x, y)) return false;
  if (map.isInVolcanoCircle(x, y)) return false;

  for (const c of map.volcanoSmallCircles) {
    const cr = c.w / 2;
    if (Math.hypot(x - c.x, y - c.y) < cr + outer) return false;
  }
  for (const lake of map.lakes) {
    if (!lake.edgeCircles) continue;
    for (const c of lake.edgeCircles) {
      if (Math.hypot(x - c.x, y - c.y) < 25 + outer) return false;
    }
  }
  for (const lake of map.lavaLakes) {
    if (!lake.edgeCircles) continue;
    for (const c of lake.edgeCircles) {
      if (Math.hypot(x - c.x, y - c.y) < 25 + outer) return false;
    }
  }

  const minD = MUD_MIN_CENTER_SPACING_TILES * ts;
  for (const p of existingPatches) {
    if (Math.hypot(x - p.x, y - p.y) < minD) return false;
  }

  const nRing = 36;
  for (let i = 0; i < nRing; i++) {
    const a = (i / nRing) * Math.PI * 2;
    const px = x + Math.cos(a) * outer;
    const py = y + Math.sin(a) * outer;
    if (map.getBaseBiome(px, py) !== BIOMES.LAND) return false;
    if (map.isInVolcanoTile1(px, py)) return false;
    if (map.isMudPlacementBlocked(px, py)) return false;
    if (map.isInVolcanoCircle(px, py)) return false;
    for (const lake of map.lakes) {
      if (!lake.edgeCircles) continue;
      for (const c of lake.edgeCircles) {
        if (Math.hypot(px - c.x, py - c.y) < 25) return false;
      }
    }
    for (const lake of map.lavaLakes) {
      if (!lake.edgeCircles) continue;
      for (const c of lake.edgeCircles) {
        if (Math.hypot(px - c.x, py - c.y) < 25) return false;
      }
    }
    for (const c of map.volcanoSmallCircles) {
      const cr = c.w / 2;
      if (Math.hypot(px - c.x, py - c.y) < cr) return false;
    }
  }
  return true;
}

/** Restore classic mud at (182,125); nudge if needed — pick nudge that maximizes clearance to lakes/rivers/volcano. */
function tryPlaceOriginalMudPatch(ts, map, patches) {
  const { x: cx0, y: cy0 } = tileToWorldPx(MUD_ORIGINAL_TILE_TX, MUD_ORIGINAL_TILE_TY, ts);
  const candidates = [[cx0, cy0]];
  const r = seededRandom(99801);
  for (let ring = 1; ring <= 20; ring++) {
    const n = 8 + ring * 2;
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2 + r() * 0.15;
      const dist = ring * 2.2 * ts;
      candidates.push([cx0 + Math.cos(ang) * dist, cy0 + Math.sin(ang) * dist]);
    }
  }
  const picked = pickBestMudCenter(map, patches, candidates);
  if (picked) {
    patches.push(buildSingleMudPatch(ts, picked.x, picked.y, seededRandom(424242)));
  }
}

/**
 * Land (non-arctic, non-ocean columns) split into three horizontal bands (internal y, top→bottom):
 * upper 3, middle 2, bottom 5 band placements plus 1 original at (182,125) = 11 total — seeded, ~30-tile spacing.
 * Each placement maximizes min distance to volcano, lakes/lava, and river water among many candidates.
 */
function generateMudPatches(map) {
  const ts = map.tileSize;
  const r = seededRandom(424242);
  const landYMin = map.arcticHeight;
  const landYMax = map.height;
  const span = landYMax - landYMin;
  const bandH = span / 3;
  const bands = [
    { y0: landYMin, y1: landYMin + bandH, count: 3 },
    { y0: landYMin + bandH, y1: landYMin + 2 * bandH, count: 2 },
    { y0: landYMin + 2 * bandH, y1: landYMax, count: 5 }
  ];
  const outer = mudMaxOuterRadiusPx(ts);
  const margin = Math.max(15 * ts, outer + ts);
  const xMin = map.landLeft + margin;
  const xMax = map.landRight - margin;
  const xRange = xMax - xMin;
  const patches = [];
  tryPlaceOriginalMudPatch(ts, map, patches);

  const placeBand = (band, bandIndex) => {
    const { y0, y1, count } = band;
    const yPad = Math.max(ts * 2, (y1 - y0) * 0.06, outer + ts);
    const yLo = y0 + yPad;
    const yHi = y1 - yPad;
    if (yHi <= yLo) return;
    for (let i = 0; i < count; i++) {
      const strip = (i + 0.5 + (r() - 0.5) * 0.85) / count;
      const xBase = xMin + strip * xRange;
      const candidates = [];
      for (let attempt = 0; attempt < 420; attempt++) {
        const xJ = (r() - 0.5) * (xRange / Math.max(count, 3)) * 0.55;
        const yJ = (r() - 0.5) * (yHi - yLo);
        const tier = (i + bandIndex * 17) % 3;
        const yBias = ((tier - 1) * (yHi - yLo)) / 9;
        const x = Math.max(xMin, Math.min(xMax, xBase + xJ));
        const y = Math.max(yLo, Math.min(yHi, (yLo + yHi) / 2 + yJ + yBias));
        candidates.push([x, y]);
      }
      const gx = 12;
      const gy = 8;
      for (let gyi = 0; gyi < gy; gyi++) {
        for (let gxi = 0; gxi < gx; gxi++) {
          const fx = xMin + ((gxi + 0.5 + (i % 3) * 0.08) / gx) * xRange;
          const fy = yLo + ((gyi + 0.5 + (i % 2) * 0.1) / gy) * (yHi - yLo);
          candidates.push([fx, fy]);
        }
      }
      let picked = pickBestMudCenter(map, patches, candidates);
      if (!picked) {
        for (let j = 0; j < candidates.length; j++) {
          const [cx, cy] = candidates[j];
          if (isValidMudCenter(map, cx, cy, patches)) {
            picked = { x: cx, y: cy, score: mudMinClearanceToFeatures(map, cx, cy) };
            break;
          }
        }
      }
      if (picked) {
        const seed = 424242 + bandIndex * 1000 + i * 31 + (Math.floor(picked.score * 0.01) % 9000);
        patches.push(buildSingleMudPatch(ts, picked.x, picked.y, seededRandom(seed)));
      }
    }
  };

  placeBand(bands[2], 2);
  placeBand(bands[0], 0);
  placeBand(bands[1], 1);

  return patches;
}

/** Hills: per-chunk placement; triangular diameter [3,7] mode 4. */
const HILL_CLUSTER_JITTER_TILES = 4;
const HILL_CLUSTER_OCEAN_JITTER_TILES = 5.5;
/** Safety cap on main hills per cluster (pieces = hills + bumps, usually 3–4). */
const HILL_CLUSTER_MAX_HILLS = 8;
const HILL_DIAMETER_TILES_MIN = 3;
const HILL_DIAMETER_TILES_MAX = 7;
const HILL_DIAMETER_MODE_TILES = 4;
/** Lower mode than default so large diameters (tail toward 7) are rarer. */
const HILL_DIAMETER_MODE_TILES_RARER = 3.35;
/** At or above this diameter (tiles), solo mains use big-hill bump rules (land/arctic). */
const HILL_BIG_DIAMETER_TILES = 5.5;
/** Land/arctic: below this sampled diameter, still often use a 2-piece cluster (main + bump). */
const HILL_LAND_ARCTIC_FORCED_PAIR_DIAMETER_TILES = 4.35;
/** Solo small-hill cluster (1 main): probability of adding one satellite bump after placement (land/arctic). */
const HILL_SMALL_SOLO_BUMP_CHANCE = 0.62;
const HILL_COLOR = '#08992f';
const HILL_ROCK_COLOR = '#8d9687';
const HILL_ROCK_CONTOUR_COLOR = '#089a2d';
/** Hiding holes: fixed screen-pixel outline (same pattern as WATER_SPOT_CONTOUR_LINE_WIDTH). */
const HOLE_CONTOUR_WIDTH_PX = 5;
const HOLE_CONTOUR_COLOR = HILL_ROCK_CONTOUR_COLOR;
const HILL_OCEAN_FILL = '#c1b142';
const HILL_OCEAN_ROCK_CONTOUR_COLOR = '#007ec0';
/** Hill/rock/spawner strokes: fixed screen px after world→screen arc (see water spots). */
const HILL_CONTOUR_WIDTH_PX = 7;
const USE_HILL_SPRITES = false;
const HILL_ARCTIC_FILL = '#21883c';
/** Minimap hill dots render slightly larger than true scale for visibility. */
const HILL_MINIMAP_RADIUS_SCALE = 1.25;
/** Added to every hill main disk and bump disk diameter (tiles) after placement. */
const HILL_ROCK_DIAMETER_BOOST_TILES = 0.5;
/** Minimap mud patch fill (solid; matches requested brown). */
const MINIMAP_MUD_COLOR = '#97803e';
/** Land tint: ability-slot darkness with a slight green shade. */
const MINIMAP_LAND_OVERLAY_RGBA = 'rgba(12, 48, 28, 0.14)';
/** Ocean, river bands, lakes — same pattern α (less than land 0.14 overlay; spots stay 1). */
const MINIMAP_OCEAN_RIVER_LAKE_ALPHA = 0.76;
const MINIMAP_ARCTIC_OVERLAY_RGBA = 'rgba(188, 196, 193, 0.28)';
const MINIMAP_LAKE_ISLAND_FALLBACK = '#ADA439';
const MINIMAP_ICE_PATCH_COLOR = '#7fb8b6';

function minimapOceanFillStyle(ctx) {
  const img = TileTextures.oceanMinimap || TileTextures.ocean;
  if (TileTextures.loaded && img) {
    return MapPerf.getCachedPattern(ctx, img);
  }
  return Textures.oceanPattern(ctx, 64);
}

function applyMinimapOceanFill(ctx, alpha) {
  ctx.globalAlpha = alpha != null ? alpha : 1;
  ctx.fillStyle = minimapOceanFillStyle(ctx);
}
/** Cluster center: mild pull toward interior (not dominant — see edge mode + rng jitter). */
const HILL_CLUSTER_CHUNK_INTERIOR_WEIGHT = 7;
/** ~30% of chunks: favor cluster centers closer to chunk edges (still valid terrain). */
const HILL_CLUSTER_CHUNK_EDGE_WEIGHT = 10;
/** Lake island circles on minimap: same base as main map (3 tiles + 10 px), scaled up for visibility. */
const ISLAND_MINIMAP_RADIUS_SCALE = 1.25;
/** Small puddles; lake_tile fill + contour; minimap uses hill radius scale. Centers baked below (always used if external layout missing). */
const WATER_SPOT_DIAMETER_TILES = 4;
const WATER_SPOT_CONTOUR_COLOR = '#08992e';
const WATER_SPOT_CONTOUR_LINE_WIDTH = 3;
/** Ring layout: use largest possible pulse diameter (tiles). */
const WATER_PELLET_LAYOUT_DIAM_TILES = 0.75;
const WATER_PELLET_FILL_COLOR = '#4e66e4';
const WATER_PELLET_CONTOUR_PX = 5;
const WATER_PELLET_CONTOUR_COLOR = '#4ae05e';
/** Shared by all pellets; higher = faster default → max → default cycle. */
const WATER_PELLET_PULSE_HZ = 0.55;
/** Extra radial offset from tangent ring (px); uniform 0..max per pellet. */
const WATER_PELLET_RADIAL_JITTER_MAX_PX = 7;
/** Pull ring centers slightly closer to the max-tangent circle (px); keep small to avoid overlap into the spot. */
const WATER_PELLET_RING_INSET_PX = 6;
/** Every N ms: try to add 1 pellet to each visible water spot that is under its max. */
const WATER_PELLET_SPAWN_INTERVAL_MS = 3000;
const WATER_PELLET_REGEN_DELAY_MS = 1500;
const WATER_PELLET_SPAWN_FLIGHT_MS = 380;
/** Per-spot cap is random in [WATER_PELLET_MAX_PER_SPOT_MIN, WATER_PELLET_MAX_PER_SPOT_MAX]. */
const WATER_PELLET_MAX_PER_SPOT_MIN = 10;
const WATER_PELLET_MAX_PER_SPOT_MAX = 15;
/** World-px padding beyond camera rect when deciding if a spot is “in view” for spawn/regen. */
const WATER_PELLET_VIEW_MARGIN_PX = TILE_SIZE * 8;
/** When regen head is off-screen, retry after this many ms (keeps FIFO without starving). */
const WATER_PELLET_VIEW_REGEN_RETRY_MS = 80;
/** Arc length along ring (in tile lengths) below which placement retries (tight pairs). */
const WATER_PELLET_MIN_ARC_SEP_TILES = 0.15;
const WATER_PELLET_MIN_DIST_RETRY_MAX = 20;
/**
 * Grid resolution for estimating (pellet disk ∩ player OBB) / pellet disk. Higher = smoother overlap threshold.
 */
const WATER_PELLET_PLAYER_OBB_OVERLAP_GRID_N = 19;
/** Consume pellet only when at least this fraction of its area overlaps the player sprite bounding box (OBB). */
const WATER_PELLET_MIN_OVERLAP_FRAC_OF_PELLET = 0.25;
/** Plankton around ocean spawners: same timing / flight / regen as water pellets; ring outside spawner footprint. */
const PLANKTON_PELLET_LAYOUT_DIAM_TILES = 0.75;
const PLANKTON_PELLET_RADIAL_JITTER_MAX_PX = WATER_PELLET_RADIAL_JITTER_MAX_PX;
const PLANKTON_PELLET_RING_INSET_PX = WATER_PELLET_RING_INSET_PX;
const PLANKTON_PELLET_SPAWN_INTERVAL_MS = WATER_PELLET_SPAWN_INTERVAL_MS;
const PLANKTON_PELLET_REGEN_DELAY_MS = WATER_PELLET_REGEN_DELAY_MS;
const PLANKTON_PELLET_SPAWN_FLIGHT_MS = WATER_PELLET_SPAWN_FLIGHT_MS;
const PLANKTON_PELLET_MAX_PER_SPAWNER_MIN = WATER_PELLET_MAX_PER_SPOT_MIN;
const PLANKTON_PELLET_MAX_PER_SPAWNER_MAX = WATER_PELLET_MAX_PER_SPOT_MAX;
const PLANKTON_PELLET_VIEW_MARGIN_PX = WATER_PELLET_VIEW_MARGIN_PX;
const PLANKTON_PELLET_VIEW_REGEN_RETRY_MS = WATER_PELLET_VIEW_REGEN_RETRY_MS;
const PLANKTON_PELLET_MIN_ARC_SEP_TILES = WATER_PELLET_MIN_ARC_SEP_TILES;
const PLANKTON_PELLET_MIN_DIST_RETRY_MAX = WATER_PELLET_MIN_DIST_RETRY_MAX;
const PLANKTON_PELLET_PLAYER_OBB_OVERLAP_GRID_N = WATER_PELLET_PLAYER_OBB_OVERLAP_GRID_N;
const PLANKTON_PELLET_MIN_OVERLAP_FRAC_OF_PELLET = WATER_PELLET_MIN_OVERLAP_FRAC_OF_PELLET;
/** Tile grid stroke width as a fraction of tile edge length (world units); scales with zoom on screen. */
const TILE_GRID_LINE_TILE_FRAC = 0.04;
const TILE_GRID_COLOR = 'rgba(0,0,0,0.085)';
/** Fallback if js/water-spots-baked.js does not run (internal px). */
const INTERNAL_BAKED_WATER_SPOTS = JSON.parse(
  '[{"x":11538.445,"y":3960.504},{"x":19157.053,"y":3966.557},{"x":21921.092,"y":4049.104},{"x":10489.003,"y":5707.729},{"x":18084.571,"y":6348.245},{"x":20538.806,"y":5884.344},{"x":11777.515,"y":9418.126},{"x":12839.395,"y":9451.111},{"x":15932.049,"y":8822.652},{"x":10539.636,"y":10737.659},{"x":14402.948,"y":12030.214},{"x":19348.185,"y":11308.48},{"x":21978.231,"y":11056.507},{"x":7972.413,"y":14452.679},{"x":13337.637,"y":12962.528},{"x":17107.375,"y":14024.912},{"x":20884.152,"y":14496.892},{"x":8855.963,"y":15909.038},{"x":13514.997,"y":17167.676},{"x":16016.407,"y":16433.048},{"x":18687.846,"y":17121.217},{"x":9418.402,"y":17828.293},{"x":10336.516,"y":18005.484},{"x":17995.468,"y":17918.864},{"x":21586.837,"y":19379.204},{"x":8194.77,"y":20590.674},{"x":13615.724,"y":20776.086},{"x":16903.506,"y":20343.48},{"x":19002.404,"y":20468.005},{"x":20636.214,"y":21944.418},{"x":8124.138,"y":24344.565},{"x":15692.828,"y":23429.879},{"x":18267.976,"y":23060.777},{"x":20362.696,"y":23666.446},{"x":1146.59,"y":1153.551},{"x":6809.528,"y":760.556},{"x":12106.46,"y":386.522},{"x":16868.955,"y":295.366},{"x":21636.898,"y":851.782},{"x":23697.988,"y":763.196},{"x":25753.69,"y":1838.452},{"x":29656.123,"y":1753.551}]'
);
const HILL_GAP_FROM_OTHERS_PX = 8;
/** Within same cluster: negative = allow overlap (|value| ≈ max overlap in px); positive = gap. */
const HILL_GAP_WITHIN_CLUSTER_PX = -88;
/** Bump radius = main hill radius / this (bump is 1.3× smaller than the hill). */
const HILL_BUMP_RADIUS_DIVISOR = 1.3;
/** Bump when diameter (tiles) is strictly greater than this (so 3-tile hills can carry a satellite). */
const HILL_BUMP_DIAMETER_ABOVE_TILES = 2.5;
/** Non-cluster specials: bump probability. Clusters use bumps to hit piece targets. */
const HILL_BUMP_CHANCE = 0.88;
/** Ocean hills always keep their satellite bump (see reduceOceanHillSatelliteBumps). */
const OCEAN_HILL_BUMP_KEEP_FRACTION = 1;
/** Min main diameter (tiles) so main diameter − bump diameter ≥ 1 (bump radius = R/1.3). */
const HILL_CLUSTER_MIN_BIG_DIAMETER_TILES = 13 / 3 + 0.02;
/** Lone hills farther from cluster center (tiles). */
const HILL_LONE_MIN_SEP_FROM_CLUSTER_TILES = 3;
const HILL_CLUSTERS_PER_CHUNK = 3;
const HILL_CLUSTER_MIN_SEP_TILES = 5;
const HILL_CLUSTER_EXTRA_SEP_TILES = 6;
const EMPTY_HILL_BUMPS = Object.freeze([]);
const HILL_LAYOUT_CACHE_KEY = 'mope2017.hills.layout.v1';
const HILL_LAYOUT_CACHE_VERSION = 2;

const RESOURCE_SPAWNER_CACHE_KEY = 'mope2017.resourceSpawners.layout.v1';
/** Bump when spawn rules or layout format change so cached spawners regenerate. */
const RESOURCE_SPAWNER_CACHE_VERSION = 9;

function getHillBumps(hill) {
  if (!hill) return [];
  if (Array.isArray(hill.bumps) && hill.bumps.length) return hill.bumps;
  if (hill.bump) {
    if (!hill._singleBumpRef || hill._singleBumpRef[0] !== hill.bump) hill._singleBumpRef = [hill.bump];
    return hill._singleBumpRef;
  }
  return EMPTY_HILL_BUMPS;
}

/** Slide a circle from→to along hill/food discs. If two discs leave no gap, stay still. */
function slideCircleAgainstBodies(fromX, fromY, toX, toY, radius, bodies, eps) {
  const e = eps != null ? eps : 0.2;
  if (!bodies || !bodies.length) return { x: toX, y: toY, pinched: false };

  function gather(x, y) {
    const hits = [];
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const dx = x - b.x;
      const dy = y - b.y;
      const d = Math.hypot(dx, dy);
      const minSep = b.r + radius + e;
      if (d >= minSep - 1e-8) continue;
      const nx = d < 1e-6 ? 1 : dx / d;
      const ny = d < 1e-6 ? 0 : dy / d;
      hits.push({ b, nx, ny, minSep, pen: minSep - d });
    }
    return hits;
  }

  function isPinched(hits) {
    if (hits.length < 2) return false;
    for (let i = 0; i < hits.length; i++) {
      for (let j = i + 1; j < hits.length; j++) {
        const a = hits[i].b;
        const c = hits[j].b;
        const gap = Math.hypot(a.x - c.x, a.y - c.y) - a.r - c.r;
        if (gap < 2 * radius + 2 * e - 0.75) return true;
      }
    }
    return false;
  }

  function projectOut(x, y, hits) {
    let px = x;
    let py = y;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const dx = px - h.b.x;
      const dy = py - h.b.y;
      const d = Math.hypot(dx, dy);
      if (d < 1e-6) {
        px = h.b.x + h.minSep;
        py = h.b.y;
        continue;
      }
      if (d < h.minSep) {
        const s = h.minSep / d;
        px = h.b.x + dx * s;
        py = h.b.y + dy * s;
      }
    }
    return { x: px, y: py };
  }

  let sx = fromX;
  let sy = fromY;
  let startHits = gather(sx, sy);
  if (isPinched(startHits)) {
    const escapeHits = gather(toX, toY);
    if (!isPinched(escapeHits)) {
      let x = toX;
      let y = toY;
      if (escapeHits.length) {
        const p = projectOut(x, y, escapeHits);
        x = p.x;
        y = p.y;
      }
      return { x, y, pinched: false };
    }
    return { x: fromX, y: fromY, pinched: true };
  }
  if (startHits.length) {
    const p = projectOut(sx, sy, startHits);
    sx = p.x;
    sy = p.y;
    startHits = gather(sx, sy);
    if (isPinched(startHits)) return { x: fromX, y: fromY, pinched: true };
  }

  let vx = toX - fromX;
  let vy = toY - fromY;
  for (let iter = 0; iter < 5; iter++) {
    const hits = gather(sx, sy);
    if (isPinched(hits)) return { x: fromX, y: fromY, pinched: true };
    let clipped = false;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const vn = vx * h.nx + vy * h.ny;
      if (vn < 0) {
        vx -= h.nx * vn;
        vy -= h.ny * vn;
        clipped = true;
      }
    }
    if (!clipped) break;
  }

  let x = sx + vx;
  let y = sy + vy;
  let endHits = gather(x, y);
  if (isPinched(endHits)) return { x: fromX, y: fromY, pinched: true };
  if (endHits.length) {
    const p = projectOut(x, y, endHits);
    x = p.x;
    y = p.y;
    if (isPinched(gather(x, y))) return { x: fromX, y: fromY, pinched: true };
  }
  return { x, y, pinched: false };
}

/** Keep only motion that is not into contact discs. Never steps into a surface then snaps back. */
function clipDisplacementAgainstBodies(x, y, dx, dy, radius, bodies, eps) {
  const e = eps != null ? eps : 0.2;
  if (!bodies || !bodies.length) return { dx, dy, pinched: false };

  function gather(px, py) {
    const hits = [];
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const ox = px - b.x;
      const oy = py - b.y;
      const d = Math.hypot(ox, oy);
      const minSep = b.r + radius + e;
      if (d >= minSep - 1e-8) continue;
      const nx = d < 1e-6 ? 1 : ox / d;
      const ny = d < 1e-6 ? 0 : oy / d;
      hits.push({ b, nx, ny, minSep });
    }
    return hits;
  }

  function isPinched(hits) {
    if (hits.length < 2) return false;
    for (let i = 0; i < hits.length; i++) {
      for (let j = i + 1; j < hits.length; j++) {
        const a = hits[i].b;
        const c = hits[j].b;
        const gap = Math.hypot(a.x - c.x, a.y - c.y) - a.r - c.r;
        if (gap < 2 * radius + 2 * e - 0.75) return true;
      }
    }
    return false;
  }

  const hits = gather(x, y);
  const pinched = isPinched(hits);
  let vx = dx;
  let vy = dy;
  for (let iter = 0; iter < 6; iter++) {
    let clipped = false;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const vn = vx * h.nx + vy * h.ny;
      if (vn < 0) {
        vx -= h.nx * vn;
        vy -= h.ny * vn;
        clipped = true;
      }
    }
    if (!clipped) break;
  }

  if (pinched) {
    return { dx: vx, dy: vy, pinched: true };
  }

  const mag2 = vx * vx + vy * vy;
  if (mag2 > 1e-10 && bodies.length) {
    let bestT = 1;
    let hitN = null;
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const minSep = b.r + radius + e;
      const relx = x - b.x;
      const rely = y - b.y;
      const a = mag2;
      const bb = 2 * (relx * vx + rely * vy);
      const c = relx * relx + rely * rely - minSep * minSep;
      const disc = bb * bb - 4 * a * c;
      if (disc < 0) continue;
      const t = (-bb - Math.sqrt(disc)) / (2 * a);
      if (t >= 0 && t < bestT) {
        bestT = t;
        const hx = relx + vx * t;
        const hy = rely + vy * t;
        const hd = Math.hypot(hx, hy);
        hitN = hd < 1e-6 ? { nx: 1, ny: 0 } : { nx: hx / hd, ny: hy / hd };
      }
    }
    if (bestT < 1 && hitN) {
      const tStop = Math.max(0, bestT - 0.001);
      let rx = vx * (1 - tStop);
      let ry = vy * (1 - tStop);
      const vn = rx * hitN.nx + ry * hitN.ny;
      if (vn < 0) {
        rx -= hitN.nx * vn;
        ry -= hitN.ny * vn;
      }
      vx = vx * tStop + rx;
      vy = vy * tStop + ry;
    }
    const endHits = gather(x + vx, y + vy);
    if (endHits.length) {
      let ex = x + vx;
      let ey = y + vy;
      for (let i = 0; i < endHits.length; i++) {
        const h = endHits[i];
        const ox = ex - h.b.x;
        const oy = ey - h.b.y;
        const d = Math.hypot(ox, oy);
        if (d < 1e-6) {
          ex = h.b.x + h.minSep;
          ey = h.b.y;
        } else if (d < h.minSep) {
          const s = h.minSep / d;
          ex = h.b.x + ox * s;
          ey = h.b.y + oy * s;
        }
      }
      vx = ex - x;
      vy = ey - y;
    }
  }
  return { dx: vx, dy: vy, pinched };
}

function circlePinchedByBodies(x, y, radius, bodies, eps) {
  const e = eps != null ? eps : 0.2;
  if (!bodies || !bodies.length) return false;
  const hits = [];
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const d = Math.hypot(x - b.x, y - b.y);
    if (d < b.r + radius + e) hits.push(b);
  }
  if (hits.length < 2) return false;
  for (let i = 0; i < hits.length; i++) {
    for (let j = i + 1; j < hits.length; j++) {
      const a = hits[i];
      const c = hits[j];
      const gap = Math.hypot(a.x - c.x, a.y - c.y) - a.r - c.r;
      if (gap < 2 * radius + 2 * e - 0.75) return true;
    }
  }
  return false;
}

/** Hills that belong to at least one too-small gap around this circle. */
function getHillPinchHills(x, y, radius, bodies, eps) {
  const e = eps != null ? eps : 0.2;
  if (!bodies || !bodies.length) return [];
  const hits = [];
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const d = Math.hypot(x - b.x, y - b.y);
    if (d < b.r + radius + e) hits.push(b);
  }
  if (hits.length < 2) return [];
  const marked = [];
  for (let i = 0; i < hits.length; i++) {
    for (let j = i + 1; j < hits.length; j++) {
      const a = hits[i];
      const c = hits[j];
      const gap = Math.hypot(a.x - c.x, a.y - c.y) - a.r - c.r;
      if (gap >= 2 * radius + 2 * e - 0.75) continue;
      if (marked.indexOf(a) < 0) marked.push(a);
      if (marked.indexOf(c) < 0) marked.push(c);
    }
  }
  return marked;
}

/** True if this step gets closer to any hill in the pinch. */
function movementTowardHillPinch(x, y, dx, dy, radius, bodies, eps) {
  const hills = getHillPinchHills(x, y, radius, bodies, eps);
  if (hills.length < 2) return false;
  for (let i = 0; i < hills.length; i++) {
    const b = hills[i];
    const d0 = Math.hypot(x - b.x, y - b.y);
    const d1 = Math.hypot(x + dx - b.x, y + dy - b.y);
    if (d1 < d0 - 0.01) return true;
  }
  return false;
}

function facingTowardHillPinch(x, y, angle, radius, bodies, eps) {
  const fx = Math.cos(angle + Math.PI / 2);
  const fy = Math.sin(angle + Math.PI / 2);
  const hills = getHillPinchHills(x, y, radius, bodies, eps);
  if (hills.length < 2) return false;
  const pair = hills.slice().sort((a, b) => {
    return Math.hypot(x - a.x, y - a.y) - Math.hypot(x - b.x, y - b.y);
  }).slice(0, 2);
  let closer = 0;
  for (let i = 0; i < pair.length; i++) {
    const b = pair[i];
    const d0 = Math.hypot(x - b.x, y - b.y);
    const d1 = Math.hypot(x + fx * 24 - b.x, y + fy * 24 - b.y);
    if (d1 < d0 - 0.01) closer += 1;
  }
  return closer >= 1;
}

function serializeHillsForCache(hills) {
  return hills.map((h) => ({
    x: h.x,
    y: h.y,
    diameterTiles: h.diameterTiles,
    chunkBiome: h.chunkBiome,
    ocean: !!h.ocean,
    isRock: !!h.isRock,
    bumps: getHillBumps(h).map((b) => ({
      x: b.x,
      y: b.y,
      radius: b.radius,
      isRock: !!b.isRock
    }))
  }));
}

function tryLoadHillsFromCache(map) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(HILL_LAYOUT_CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== HILL_LAYOUT_CACHE_VERSION) return null;
    if (data.mapW !== map.width || data.mapH !== map.height || data.tileSize !== map.tileSize) return null;
    if (!Array.isArray(data.hills)) return null;
    return hydrateHillsFromEntries(map, data.hills);
  } catch (_e) {
    return null;
  }
}

function trySaveHillsToCache(map, hills) {
  try {
    if (typeof localStorage === 'undefined') return;
    const payload = {
      version: HILL_LAYOUT_CACHE_VERSION,
      mapW: map.width,
      mapH: map.height,
      tileSize: map.tileSize,
      hills: serializeHillsForCache(hills)
    };
    localStorage.setItem(HILL_LAYOUT_CACHE_KEY, JSON.stringify(payload));
  } catch (_e) {
    // Ignore storage failures (private mode/quota).
  }
}

function hydrateHillsFromEntries(map, entries) {
  if (!Array.isArray(entries) || !entries.length) return null;
  const hills = [];
  for (let i = 0; i < entries.length; i++) {
    const h = entries[i];
    if (typeof h.x !== 'number' || typeof h.y !== 'number' || typeof h.diameterTiles !== 'number') continue;
    const hill = {
      x: h.x,
      y: h.y,
      diameterTiles: h.diameterTiles,
      radius: (h.diameterTiles * map.tileSize) / 2,
      chunkBiome: h.chunkBiome || null,
      ocean: !!h.ocean,
      isRock: !!h.isRock
    };
    if (Array.isArray(h.bumps) && h.bumps.length) {
      hill.bumps = h.bumps
        .filter((b) => b && typeof b.x === 'number' && typeof b.y === 'number' && typeof b.radius === 'number')
        .map((b) => ({ x: b.x, y: b.y, radius: b.radius, isRock: !!b.isRock }));
    }
    syncHillBumpCompat(hill);
    hills.push(hill);
  }
  return hills.length ? hills : null;
}

function tryLoadBakedHills(map) {
  const baked = typeof BAKED_HILLS_LAYOUT !== 'undefined' ? BAKED_HILLS_LAYOUT : null;
  if (!baked || !Array.isArray(baked.hills)) return null;
  if (baked.mapW != null && baked.mapW !== map.width) return null;
  if (baked.mapH != null && baked.mapH !== map.height) return null;
  if (baked.tileSize != null && baked.tileSize !== map.tileSize) return null;
  return hydrateHillsFromEntries(map, baked.hills);
}

function deserializeResourceSpawnerFromCache(sp) {
  if (!sp || typeof sp.cx !== 'number' || typeof sp.cy !== 'number' || typeof sp.mainRadiusPx !== 'number')
    return null;
  if (typeof sp.hx !== 'number' || typeof sp.vy !== 'number' || typeof sp.shearPx !== 'number') return null;
  if (!Array.isArray(sp.radiiPx) || sp.radiiPx.length !== 4 || typeof sp.pulsePhase !== 'number') return null;
  if (sp.radiiPx.some((x) => typeof x !== 'number')) return null;
  return {
    cx: sp.cx,
    cy: sp.cy,
    mainRadiusPx: sp.mainRadiusPx,
    hx: sp.hx,
    vy: sp.vy,
    shearPx: sp.shearPx,
    radiiPx: sp.radiiPx.slice(),
    pulsePhase: sp.pulsePhase
  };
}

/**
 * Persists berry/plankton spawner layouts (localStorage). Only valid when hills match the cached hill layout
 * (see generate(): load from cache only if hills came from cache; otherwise regenerate and overwrite).
 */
function tryLoadResourceSpawnersFromCache(map) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(RESOURCE_SPAWNER_CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.version !== RESOURCE_SPAWNER_CACHE_VERSION) return null;
    if (data.mapW !== map.width || data.mapH !== map.height || data.tileSize !== map.tileSize) return null;
    if (!Array.isArray(data.berries) || !Array.isArray(data.plankton) || !Array.isArray(data.chunkTiers)) return null;
    const berries = [];
    for (let i = 0; i < data.berries.length; i++) {
      const d = deserializeResourceSpawnerFromCache(data.berries[i]);
      if (!d) return null;
      berries.push(d);
    }
    const plankton = [];
    for (let i = 0; i < data.plankton.length; i++) {
      const d = deserializeResourceSpawnerFromCache(data.plankton[i]);
      if (!d) return null;
      plankton.push(d);
    }
    if (data.chunkTiers.length !== map.worldChunks.length) return null;
    const tierByKey = new Map();
    for (let i = 0; i < data.chunkTiers.length; i++) {
      const e = data.chunkTiers[i];
      if (!e || typeof e.ci !== 'number' || typeof e.cj !== 'number' || typeof e.t !== 'number') return null;
      tierByKey.set(`${e.ci},${e.cj}`, e.t);
    }
    for (const ch of map.worldChunks) {
      const t = tierByKey.get(`${ch.ci},${ch.cj}`);
      if (t == null) return null;
      ch.resourceSpawnerTier = t;
    }
    return { berries, plankton };
  } catch (_e) {
    return null;
  }
}

function trySaveResourceSpawnersToCache(map, berries, plankton) {
  try {
    if (typeof localStorage === 'undefined') return;
    const chunkTiers = map.worldChunks.map((ch) => ({ ci: ch.ci, cj: ch.cj, t: ch.resourceSpawnerTier }));
    const payload = {
      version: RESOURCE_SPAWNER_CACHE_VERSION,
      mapW: map.width,
      mapH: map.height,
      tileSize: map.tileSize,
      berries,
      plankton,
      chunkTiers
    };
    localStorage.setItem(RESOURCE_SPAWNER_CACHE_KEY, JSON.stringify(payload));
  } catch (_e) {
    // Ignore storage failures (private mode/quota).
  }
}

function syncHillBumpCompat(hill) {
  const bumps = getHillBumps(hill);
  if (bumps.length) hill.bump = bumps[0];
  else delete hill.bump;
}

function applyHillRockDiameterBoost(map) {
  const ts = map.tileSize;
  const dt = HILL_ROCK_DIAMETER_BOOST_TILES;
  const bumpRadiusAdd = (dt * ts) / 2;
  const hills = map.hills;
  if (!hills || !hills.length) return;
  for (let hi = 0; hi < hills.length; hi++) {
    const hill = hills[hi];
    if (typeof hill.diameterTiles === 'number') {
      hill.diameterTiles += dt;
      hill.radius = (hill.diameterTiles * ts) / 2;
    }
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      bumps[bi].radius += bumpRadiusAdd;
    }
    syncHillBumpCompat(hill);
  }
}

function hillMainFillColorByBiome(hb, hill) {
  if (hill && hill.isRock) return HILL_ROCK_COLOR;
  if (hb === BIOMES.OCEAN) return HILL_OCEAN_FILL;
  if (hb === BIOMES.ARCTIC) return HILL_ARCTIC_FILL;
  return HILL_COLOR;
}

function hillBumpFillColorByBiome(hb, bump) {
  if (bump && bump.isRock) return HILL_ROCK_COLOR;
  if (hb === BIOMES.OCEAN) return HILL_OCEAN_FILL;
  if (hb === BIOMES.ARCTIC) return HILL_ARCTIC_FILL;
  return HILL_COLOR;
}

function hillTextureForBody(hb, isRock) {
  if (isRock) return TileTextures.hillRock;
  if (hb === BIOMES.OCEAN) return TileTextures.hillOcean;
  if (hb === BIOMES.ARCTIC) return TileTextures.hillArctic;
  return TileTextures.hillLand;
}

function drawHillBody(ctx, hb, isRock, cx, cy, radiusPx, camX, camY, scale, screenW, screenH) {
  const sx = (cx - camX) * scale + screenW / 2;
  const sy = (cy - camY) * scale + screenH / 2;
  const sr = radiusPx * scale;
  const tex = USE_HILL_SPRITES ? hillTextureForBody(hb, isRock) : null;
  if (tex) {
    ctx.drawImage(tex, sx - sr, sy - sr, sr * 2, sr * 2);
    return;
  }
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.fillStyle = isRock ? HILL_ROCK_COLOR : hillMainFillColorByBiome(hb, { isRock: false });
  ctx.fill();
}

/**
 * Full tile grid as one path in world space (same projection as drawHillBody: world units → screen via transform).
 * lineWidth = ts × TILE_GRID_LINE_TILE_FRAC → constant thickness relative to tile size on screen at any zoom.
 */
function drawTileGridWorldLayer(
  ctx,
  camX,
  camY,
  scale,
  screenW,
  screenH,
  ts,
  gridL,
  gridR,
  gridT,
  gridB,
  gridTx0,
  gridTx1,
  gridTy0,
  gridTy1
) {
  ctx.save();
  ctx.translate(screenW / 2, screenH / 2);
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);
  ctx.beginPath();
  ctx.rect(gridL, gridT, gridR - gridL, gridB - gridT);
  ctx.clip();
  ctx.beginPath();
  for (let tx = gridTx0; tx <= gridTx1; tx++) {
    const x = tx * ts;
    ctx.moveTo(x, gridT);
    ctx.lineTo(x, gridB);
  }
  for (let ty = gridTy0; ty <= gridTy1; ty++) {
    const y = ty * ts;
    ctx.moveTo(gridL, y);
    ctx.lineTo(gridR, y);
  }
  ctx.strokeStyle = TILE_GRID_COLOR;
  ctx.lineWidth = ts * TILE_GRID_LINE_TILE_FRAC;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.stroke();
  ctx.restore();
}

function oceanAdjacency01(map, cx, cy, r, ang) {
  const probe = Math.max(3, Math.min(28, r * 0.18));
  const px = cx + Math.cos(ang) * (r + probe);
  const py = cy + Math.sin(ang) * (r + probe);
  if (px < 0 || px >= map.width || py < 0 || py >= map.height) return 0;
  return map.getBaseBiome(px, py) === BIOMES.OCEAN ? 1 : 0;
}

function drawSelectiveOceanContourArc(ctx, map, cx, cy, r, camX, camY, scale, screenW, screenH, bodyList, contourColor) {
  const sx = (cx - camX) * scale + screenW / 2;
  const sy = (cy - camY) * scale + screenH / 2;
  const sr = r * scale;
  const segments = 72;
  const step = (Math.PI * 2) / segments;
  const touchesOtherBodyAt = (x, y) => {
    if (!bodyList || !bodyList.length) return false;
    for (let i = 0; i < bodyList.length; i++) {
      const b = bodyList[i];
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 2.5) return true;
    }
    return false;
  };
  ctx.strokeStyle = contourColor || HILL_ROCK_CONTOUR_COLOR;
  ctx.lineWidth = HILL_CONTOUR_WIDTH_PX;
  for (let i = 0; i < segments; i++) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const am = (a0 + a1) * 0.5;
    if (oceanAdjacency01(map, cx, cy, r, am) < 0.5) continue;
    const qx = cx + Math.cos(am) * r;
    const qy = cy + Math.sin(am) * r;
    if (touchesOtherBodyAt(qx, qy)) continue;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, a0, a1);
    ctx.stroke();
  }
}

function computeOceanContourSegments(map, cx, cy, r, bodyList) {
  const segments = 72;
  const step = (Math.PI * 2) / segments;
  const out = [];
  const touchesOtherBodyAt = (x, y) => {
    if (!bodyList || !bodyList.length) return false;
    for (let i = 0; i < bodyList.length; i++) {
      const b = bodyList[i];
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 2.5) return true;
    }
    return false;
  };
  for (let i = 0; i < segments; i++) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const am = (a0 + a1) * 0.5;
    if (oceanAdjacency01(map, cx, cy, r, am) < 0.5) continue;
    const qx = cx + Math.cos(am) * r;
    const qy = cy + Math.sin(am) * r;
    if (touchesOtherBodyAt(qx, qy)) continue;
    out.push([a0, a1]);
  }
  return out;
}

function strokeCachedContourSegments(ctx, sx, sy, sr, segs, color) {
  if (!segs || !segs.length) return;
  ctx.strokeStyle = color || HILL_OCEAN_ROCK_CONTOUR_COLOR;
  ctx.lineWidth = HILL_CONTOUR_WIDTH_PX;
  ctx.beginPath();
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    ctx.arc(sx, sy, sr, s[0], s[1]);
  }
  ctx.stroke();
}

/**
 * Union of disks (world px) for contour stroking. Each circle: { x, y, r, isRock? }.
 * - Non-rock: masked by any overlapping disk; split angles vs all neighbors.
 * - Rock: masked only by other rocks; split angles vs rock neighbors only (full circle vs grass).
 * useOceanAdjacency: ocean hill groups probe ocean; land rock groups pass false.
 */
function computeUnionContourSegments(map, circles, useOceanAdjacency) {
  if (!circles || !circles.length) return [];
  const segments = [];
  const TWO_PI = Math.PI * 2;
  const epsIn = 1e-2;
  const ANGLE_MERGE_EPS = 2e-5;

  function normAngle(a) {
    let x = a % TWO_PI;
    if (x < 0) x += TWO_PI;
    return x;
  }

  function sortUniqueAngles(angles) {
    if (angles.length === 0) return [];
    angles.sort((u, v) => u - v);
    const out = [angles[0]];
    for (let u = 1; u < angles.length; u++) {
      if (angles[u] - out[out.length - 1] > ANGLE_MERGE_EPS) out.push(angles[u]);
    }
    return out;
  }

  /** Mid-angle of the sweep from a0 to a1 (a1 may be > TWO_PI for the wrap segment). */
  function sweepMidAngle(a0, a1) {
    const mid = a0 + (a1 - a0) * 0.5;
    let m = mid;
    while (m >= TWO_PI) m -= TWO_PI;
    while (m < 0) m += TWO_PI;
    return m;
  }

  function segmentAccepts(a0, a1, c, i) {
    const am = sweepMidAngle(a0, a1);
    const mx = c.x + Math.cos(am) * c.r;
    const my = c.y + Math.sin(am) * c.r;
    const rock = !!c.isRock;
    for (let j = 0; j < circles.length; j++) {
      if (j === i) continue;
      const o = circles[j];
      if (Math.hypot(mx - o.x, my - o.y) >= o.r - epsIn) continue;
      if (rock) {
        if (!o.isRock) continue;
        return false;
      }
      return false;
    }
    if (useOceanAdjacency && oceanAdjacency01(map, c.x, c.y, c.r, am) < 0.5) return false;
    return true;
  }

  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const angles = [];
    const rock = !!c.isRock;
    for (let j = 0; j < circles.length; j++) {
      if (j === i) continue;
      const o = circles[j];
      if (rock && !o.isRock) continue;
      const pts = circleCircleIntersectionPoints(c.x, c.y, c.r, o.x, o.y, o.r);
      if (!pts) continue;
      angles.push(normAngle(Math.atan2(pts[0].y - c.y, pts[0].x - c.x)));
      angles.push(normAngle(Math.atan2(pts[1].y - c.y, pts[1].x - c.x)));
    }

    const theta = sortUniqueAngles(angles);
    const n = theta.length;

    if (n < 2) {
      const steps = 72;
      const step = TWO_PI / steps;
      for (let k = 0; k < steps; k++) {
        const a0 = k * step;
        const a1 = (k + 1) * step;
        if (!segmentAccepts(a0, a1, c, i)) continue;
        segments.push({ cx: c.x, cy: c.y, r: c.r, a0, a1 });
      }
      continue;
    }

    for (let k = 0; k < n; k++) {
      const a0 = theta[k];
      const a1 = k + 1 < n ? theta[k + 1] : theta[0] + TWO_PI;
      if (!segmentAccepts(a0, a1, c, i)) continue;
      segments.push({ cx: c.x, cy: c.y, r: c.r, a0, a1 });
    }
  }
  return segments;
}

/** Ocean hill groups: circles include main, bumps, rocks; rock arcs only clip vs other rocks. */
function computeUnionOceanContourSegments(map, circles) {
  return computeUnionContourSegments(map, circles, true);
}

function strokeUnionOceanContourSegments(
  ctx,
  segList,
  camX,
  camY,
  scale,
  screenW,
  screenH,
  color,
  lineWidthPx
) {
  if (!segList || !segList.length) return;
  ctx.strokeStyle = color || HILL_OCEAN_ROCK_CONTOUR_COLOR;
  ctx.lineWidth =
    lineWidthPx != null && lineWidthPx > 0 ? lineWidthPx : HILL_CONTOUR_WIDTH_PX;
  ctx.lineCap = 'round';
  // Each arc is its own subpath+stroke so Canvas does not draw straight connectors between
  // disjoint outer-boundary pieces (figure-8 / merged hill shapes).
  for (let s = 0; s < segList.length; s++) {
    const e = segList[s];
    const sx = (e.cx - camX) * scale + screenW / 2;
    const sy = (e.cy - camY) * scale + screenH / 2;
    const sr = e.r * scale;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, e.a0, e.a1);
    ctx.stroke();
  }
}

/** True if disk (cx,cy,r) intersects axis-aligned filled rect (same convention as pointInWorldRect). */
function circleOverlapsFilledAxisRect(cx, cy, r, x1, y1, x2, y2) {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  const cdx = Math.max(minX, Math.min(cx, maxX));
  const cdy = Math.max(minY, Math.min(cy, maxY));
  const dx = cx - cdx;
  const dy = cy - cdy;
  return dx * dx + dy * dy <= r * r;
}

/** Disk overlaps lake_tile strips or baked ocean inner circles (max pulsation radius). Matches isInLakeTileRectWorld / isInOceanInnerCircleLakeTile geometry. */
function oceanDiskOverlapsLakeTileOrInnerCircle(map, cx, cy, r) {
  const ts = map.tileSize;
  const OCEAN_Y_SHIFT = OCEAN_Y_SHIFT_TILES * ts;
  const arcticBoundary = map.arcticHeight + 2 * ts - OCEAN_Y_SHIFT;
  const RECT_PX = ts;
  const rectExpandPx = LAKE_TILE_RECT_EXPAND_TILES * ts;
  const lakeTileLeftX = MAP_CONFIG.lakeTileLeftTile * ts;
  const lakeTileRightX = MAP_CONFIG.lakeTileRightTile * ts;
  const hzTop = horizontalLakeStripTopInternalPx(ts);
  if (
    circleOverlapsFilledAxisRect(cx, cy, r, lakeTileLeftX, arcticBoundary, lakeTileLeftX + RECT_PX + rectExpandPx, map.height) ||
    circleOverlapsFilledAxisRect(cx, cy, r, lakeTileRightX - rectExpandPx, arcticBoundary, lakeTileRightX + RECT_PX, map.height) ||
    circleOverlapsFilledAxisRect(cx, cy, r, 0, hzTop - rectExpandPx, lakeTileLeftX + RECT_PX, hzTop + RECT_PX) ||
    circleOverlapsFilledAxisRect(cx, cy, r, lakeTileRightX, hzTop - rectExpandPx, map.width, hzTop + RECT_PX)
  ) {
    return true;
  }
  const list = map.oceanInnerCircles;
  if (!list || !list.length) return false;
  for (let i = 0; i < list.length; i++) {
    const circle = list[i];
    if (circle.boundaryType == null || circle.clipLine == null) continue;
    const rr = (circle.w / 2) * OCEAN_INNER_CIRCLE_MAX_PULSE;
    if (Math.hypot(cx - circle.x, cy - circle.y) < r + rr - 1e-6) return true;
  }
  return false;
}

function loneOceanHillOverlapsLakeTileOrInnerCircle(map, hill) {
  if (oceanDiskOverlapsLakeTileOrInnerCircle(map, hill.x, hill.y, hill.radius)) return true;
  const bumps = getHillBumps(hill);
  for (let bi = 0; bi < bumps.length; bi++) {
    const b = bumps[bi];
    if (oceanDiskOverlapsLakeTileOrInnerCircle(map, b.x, b.y, b.radius)) return true;
  }
  return false;
}

/**
 * After biomes: ocean hills that overlap (center distance < r1+r2) share one light-blue contour with all their bumps.
 * Lone ocean hill whose disks overlap lake_tile or ocean inner circles: contour skips ocean-adjacency clipping so the outline stays a full circle (no gaps on the land side).
 */
function buildOceanContourGroups(map) {
  const oceanHills = [];
  for (let i = 0; i < map.hills.length; i++) {
    if (map.hills[i].biome === BIOMES.OCEAN) oceanHills.push(map.hills[i]);
  }
  const n = oceanHills.length;
  const parent = new Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  function find(i) {
    if (parent[i] !== i) parent[i] = find(parent[i]);
    return parent[i];
  }
  function union(a, b) {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pa] = pb;
  }
  for (let i = 0; i < n; i++) {
    const hi = oceanHills[i];
    for (let j = i + 1; j < n; j++) {
      const hj = oceanHills[j];
      const d = Math.hypot(hi.x - hj.x, hi.y - hj.y);
      if (d < hi.radius + hj.radius) union(i, j);
    }
  }
  const byRoot = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!byRoot.has(r)) byRoot.set(r, []);
    byRoot.get(r).push(oceanHills[i]);
  }
  const groups = [];
  for (const [, groupHills] of byRoot) {
    const circles = [];
    for (let h = 0; h < groupHills.length; h++) {
      const hill = groupHills[h];
      circles.push({ x: hill.x, y: hill.y, r: hill.radius, isRock: !!hill.isRock });
      const bumps = getHillBumps(hill);
      for (let bi = 0; bi < bumps.length; bi++) {
        const b = bumps[bi];
        circles.push({ x: b.x, y: b.y, r: b.radius, isRock: !!b.isRock });
      }
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let c = 0; c < circles.length; c++) {
      const cir = circles[c];
      minX = Math.min(minX, cir.x - cir.r);
      maxX = Math.max(maxX, cir.x + cir.r);
      minY = Math.min(minY, cir.y - cir.r);
      maxY = Math.max(maxY, cir.y + cir.r);
    }
    const loneEdge =
      groupHills.length === 1 && loneOceanHillOverlapsLakeTileOrInnerCircle(map, groupHills[0]);
    const segments = loneEdge
      ? computeUnionContourSegments(map, circles, false)
      : computeUnionOceanContourSegments(map, circles);
    groups.push({ bounds: { minX, maxX, minY, maxY }, segments });
  }
  return groups;
}

/**
 * Land / arctic / mud rocks only: overlapping rocks share one contour (union arcs at rock–rock intersections).
 */
function buildLandRockContourGroups(map) {
  const rocks = [];
  for (let hi = 0; hi < map.hills.length; hi++) {
    const hill = map.hills[hi];
    const hb = hill.biome;
    if (hb === BIOMES.OCEAN) continue;
    if (hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
    if (hill.isRock) rocks.push({ x: hill.x, y: hill.y, r: hill.radius });
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      if (b.isRock) rocks.push({ x: b.x, y: b.y, r: b.radius });
    }
  }
  const n = rocks.length;
  const parent = new Array(n);
  for (let i = 0; i < n; i++) parent[i] = i;
  function find(i) {
    if (parent[i] !== i) parent[i] = find(parent[i]);
    return parent[i];
  }
  function union(a, b) {
    const pa = find(a);
    const pb = find(b);
    if (pa !== pb) parent[pa] = pb;
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = Math.hypot(rocks[i].x - rocks[j].x, rocks[i].y - rocks[j].y);
      if (d < rocks[i].r + rocks[j].r) union(i, j);
    }
  }
  const byRoot = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!byRoot.has(r)) byRoot.set(r, []);
    byRoot.get(r).push(rocks[i]);
  }
  const groups = [];
  for (const [, groupRocks] of byRoot) {
    const circles = groupRocks.map((rk) => ({ x: rk.x, y: rk.y, r: rk.r, isRock: true }));
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let c = 0; c < circles.length; c++) {
      const cir = circles[c];
      minX = Math.min(minX, cir.x - cir.r);
      maxX = Math.max(maxX, cir.x + cir.r);
      minY = Math.min(minY, cir.y - cir.r);
      maxY = Math.max(maxY, cir.y + cir.r);
    }
    const segments = computeUnionContourSegments(map, circles, false);
    groups.push({ bounds: { minX, maxX, minY, maxY }, segments });
  }
  return groups;
}

function chunkFullyCoveredByVolcano(map, ch) {
  const ts = map.tileSize;
  for (let ty = ch.ty0; ty <= ch.ty1; ty++) {
    for (let tx = ch.tx0; tx <= ch.tx1; tx++) {
      const cx = (tx + 0.5) * ts;
      const cy = (ty + 0.5) * ts;
      if (!chunkTileHasVolcano(map, cx, cy)) return false;
    }
  }
  return true;
}

function pickChunkClusterSpec(rng, dominantBiome) {
  if (dominantBiome === 'ocean') {
    return rng() < 0.7
      ? { bumps: 1, loneRockChance: 0.52, bumpRockChance: 0.85 }
      : { bumps: 0, loneRockChance: 0.52, bumpRockChance: 0 };
  }
  if (rng() < 0.5) return { bumps: 1, loneRockChance: 0.6, bumpRockChance: 0.72 };
  if (rng() < 0.6) return { bumps: 2, loneRockChance: 0.6, bumpRockChance: 1 };
  return { bumps: 0, loneRockChance: 0.6, bumpRockChance: 0 };
}

function sampleClusterBaseDiameterTiles(rng, bumpCount) {
  const bumpMode = 4.85;
  const loneMode = 4.15;
  if (bumpCount > 0) {
    const mode = rng() < 0.16 ? loneMode : bumpMode;
    return randomHillDiameterTilesWithMode(rng, mode);
  }
  const mode = rng() < 0.16 ? bumpMode : loneMode;
  return randomHillDiameterTilesWithMode(rng, mode);
}

function buildClusterBumps(hill, rng, count, bumpRockChance) {
  const bumps = [];
  const baseAngle = rng() * Math.PI * 2;
  const rockIndex = count >= 2 ? Math.floor(rng() * count) : -1;
  const pxPerTile = hill.diameterTiles > 0 ? (2 * hill.radius) / hill.diameterTiles : 0;
  const minBumpRadius = (HILL_DIAMETER_TILES_MIN * pxPerTile) / 2;
  for (let i = 0; i < count; i++) {
    const R = hill.radius;
    const mediumRare = rng() < 0.22;
    const sizeScale = mediumRare ? 0.36 + rng() * 0.14 : 0.24 + rng() * 0.12;
    const r = Math.max(minBumpRadius, R * sizeScale);
    const angleJitter = (rng() - 0.5) * (count >= 2 ? 0.8 : 1.9);
    const ang = baseAngle + angleJitter + (count >= 2 ? i * Math.PI : 0);
    const dMax = Math.min(0.95 * R, R + r * 0.2);
    let d = dMax;
    if (bumpFractionOutsideMain(R, r, dMax) >= 0.4) {
      let lo = 0.05 * R;
      let hi = dMax;
      for (let it = 0; it < 24; it++) {
        const mid = (lo + hi) * 0.5;
        if (bumpFractionOutsideMain(R, r, mid) >= 0.4) hi = mid;
        else lo = mid;
      }
      const dMin40 = hi;
      d = dMin40 + rng() * Math.max(1e-6, dMax - dMin40);
    }
    const isRock = count >= 2 ? i === rockIndex : rng() < bumpRockChance;
    bumps.push({
      x: hill.x + Math.cos(ang) * d,
      y: hill.y + Math.sin(ang) * d,
      radius: r,
      isRock
    });
  }
  hill.bumps = bumps;
  syncHillBumpCompat(hill);
}

function tryPlaceChunkConfiguredCluster(
  map,
  rng,
  hills,
  bounds,
  dominantBiome,
  strictBody,
  relaxedBody,
  featureCoverage,
  spec,
  placedClusterAnchors,
  clusterMinSepPx
) {
  const ts = map.tileSize;
  const jitterTiles = dominantBiome === 'ocean' ? HILL_CLUSTER_OCEAN_JITTER_TILES : HILL_CLUSTER_JITTER_TILES;
  const jitterMax = jitterTiles * ts;
  for (let attempt = 0; attempt < 11; attempt++) {
    const center = pickClusterCenterInChunk(map, bounds, dominantBiome, rng, featureCoverage, hills);
    const dt = Math.max(
      HILL_DIAMETER_TILES_MIN,
      Math.min(HILL_DIAMETER_TILES_MAX, sampleClusterBaseDiameterTiles(rng, spec.bumps))
    );
    const r = (dt * ts) / 2;
    for (const body of [strictBody, relaxedBody]) {
      for (let t = 0; t < 120; t++) {
        const ang = rng() * Math.PI * 2;
        const dist = rng() * jitterMax;
        const x = center.x + Math.cos(ang) * dist;
        const y = center.y + Math.sin(ang) * dist;
        if (!body(map, x, y, r, hills, [])) continue;
        if (placedClusterAnchors && placedClusterAnchors.length) {
          let tooClose = false;
          for (let ai = 0; ai < placedClusterAnchors.length; ai++) {
            const a = placedClusterAnchors[ai];
            const needSep = Math.max(clusterMinSepPx || 0, a.minSepPx || 0);
            if (Math.hypot(x - a.x, y - a.y) < a.radius + r + needSep) {
              tooClose = true;
              break;
            }
          }
          if (tooClose) continue;
        }
        const hill = {
          x,
          y,
          diameterTiles: dt,
          radius: r,
          chunkBiome: dominantBiome,
          ocean: dominantBiome === 'ocean'
        };
        if (spec.bumps > 0) {
          buildClusterBumps(hill, rng, spec.bumps, spec.bumpRockChance);
        } else if (rng() < spec.loneRockChance) {
          hill.isRock = true;
        }
        syncHillBumpCompat(hill);
        hills.push(hill);
        if (placedClusterAnchors) {
          placedClusterAnchors.push({
            x,
            y,
            radius: r,
            minSepPx: clusterMinSepPx || 0
          });
        }
        return true;
      }
    }
  }
  return false;
}

/** Triangular distribution on [min, max] with given mode (tiles). */
function randomHillDiameterTilesWithMode(rng, modeTiles) {
  const a = HILL_DIAMETER_TILES_MIN;
  const b = HILL_DIAMETER_TILES_MAX;
  const c = modeTiles;
  const F = (c - a) / (b - a);
  const u = rng();
  if (u < F) {
    return a + Math.sqrt(u * (b - a) * (c - a));
  }
  return b - Math.sqrt((1 - u) * (b - a) * (b - c));
}

/** Triangular distribution on [min, max] with mode at 4: few at 3 and 7, most near 4. */
function randomHillDiameterTiles(rng) {
  return randomHillDiameterTilesWithMode(rng, HILL_DIAMETER_MODE_TILES);
}

/** Same range as randomHillDiameterTiles but lower mode so large hills are rarer. */
function randomHillDiameterTilesRarerLarge(rng) {
  return randomHillDiameterTilesWithMode(rng, HILL_DIAMETER_MODE_TILES_RARER);
}

/** More lone hills in a chunk → bias toward smaller diameters (same [3,7] range). */
function randomLoneHillDiameterTiles(rng, loneIdx, loneTotal) {
  const base = randomHillDiameterTilesRarerLarge(rng);
  if (loneTotal <= 1) return base;
  const shrink = 0.92 - 0.42 * ((loneIdx + 1) / loneTotal);
  return Math.max(HILL_DIAMETER_TILES_MIN, Math.min(HILL_DIAMETER_TILES_MAX, base * shrink));
}

/** Intersection area of two circles (radii R, r; center distance d). */
function circleCircleIntersectionArea(d, R, r) {
  if (d >= R + r) return 0;
  if (d <= Math.abs(R - r)) {
    const rSmall = Math.min(R, r);
    return Math.PI * rSmall * rSmall;
  }
  const part1 = r * r * Math.acos((d * d + r * r - R * R) / (2 * d * r));
  const part2 = R * R * Math.acos((d * d + R * R - r * r) / (2 * d * R));
  const part3 =
    0.5 * Math.sqrt(Math.max(0, (-d + r + R) * (d + r - R) * (d - r + R) * (d + r + R)));
  return part1 + part2 - part3;
}

/** Fraction of bump disk area lying outside the main hill disk (cap at 50%). */
function bumpFractionOutsideMain(R, rBump, d) {
  const areaIn = circleCircleIntersectionArea(d, R, rBump);
  const bumpArea = Math.PI * rBump * rBump;
  return bumpArea > 1e-9 ? 1 - areaIn / bumpArea : 0;
}

/** Bump sits toward the rim; at most ~50% of bump area may stick outside the main disk. opts.force used in clusters. */
function assignHillBump(hill, rng, diameterTiles, opts) {
  const force = opts && opts.force;
  const ocean = opts && opts.ocean;
  if (diameterTiles <= HILL_BUMP_DIAMETER_ABOVE_TILES && !ocean) return;
  if (!force && rng() >= HILL_BUMP_CHANCE) return;
  const R = hill.radius;
  const ang = rng() * Math.PI * 2;
  const rBump = R / HILL_BUMP_RADIUS_DIVISOR;
  let lo = 0.28 * R;
  let hi = 0.94 * R;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (bumpFractionOutsideMain(R, rBump, mid) <= 0.5 + 1e-6) lo = mid;
    else hi = mid;
  }
  const dMax = lo;
  if (dMax < 0.3 * R) return;
  let d;
  if (ocean) {
    const fracAtMax = bumpFractionOutsideMain(R, rBump, dMax);
    if (fracAtMax < 0.25 - 1e-9) {
      d = dMax;
    } else {
      let lo2 = 0.28 * R;
      let hi2 = dMax;
      for (let i = 0; i < 22; i++) {
        const mid = (lo2 + hi2) / 2;
        if (bumpFractionOutsideMain(R, rBump, mid) >= 0.25 - 1e-9) hi2 = mid;
        else lo2 = mid;
      }
      const dMinOcean = hi2;
      d = dMinOcean + rng() * Math.max(1e-9, dMax - dMinOcean);
    }
  } else {
    const dMin = dMax * (0.52 + rng() * 0.38);
    d = dMin + rng() * (dMax - dMin);
  }
  hill.bump = {
    x: hill.x + Math.cos(ang) * d,
    y: hill.y + Math.sin(ang) * d,
    radius: rBump
  };
}

/**
 * Piece count = each main hill + each bump. Big diameter → 2 or 3-piece clusters; small → 1 main only.
 * Ocean: always main + one satellite bump (target 2); never twin-main clusters.
 * Returns { target, mainDt } so diameter and cluster shape stay consistent.
 */
function pickClusterTargetPieceCount(rng, dominantBiome) {
  const minBig = Math.max(HILL_BUMP_DIAMETER_ABOVE_TILES + 1e-6, HILL_CLUSTER_MIN_BIG_DIAMETER_TILES);
  if (dominantBiome === 'ocean') {
    const mainDt = minBig + rng() * (HILL_DIAMETER_TILES_MAX - minBig);
    return { target: 2, mainDt };
  }
  const mainDt = randomHillDiameterTilesRarerLarge(rng);
  if (mainDt >= HILL_BIG_DIAMETER_TILES) {
    return rng() < 0.48 ? { target: 2, mainDt } : { target: 3, mainDt };
  }
  if (mainDt >= HILL_LAND_ARCTIC_FORCED_PAIR_DIAMETER_TILES) {
    return rng() < 0.55 ? { target: 2, mainDt } : { target: 3, mainDt };
  }
  if (rng() < 0.42) {
    const pairDt = minBig + rng() * (HILL_DIAMETER_TILES_MAX - minBig);
    return { target: 2, mainDt: pairDt };
  }
  return { target: 1, mainDt };
}

/** Resamples until target is in [minT, maxT] (land/arctic) or returns null after maxTries. */
function pickClusterTargetPieceCountInRange(rng, dominantBiome, minT, maxT, maxTries) {
  const cap = maxTries != null ? maxTries : 48;
  for (let i = 0; i < cap; i++) {
    const pick = pickClusterTargetPieceCount(rng, dominantBiome);
    if (pick.target >= minT && pick.target <= maxT) return pick;
  }
  return null;
}

/** Second main in a 3-piece cluster: overlaps the big disk within allowed within-cluster gap. */
function tryPlaceClusterOverlappingSmall(map, rng, big, smallDiameterTiles, ts, hills, clusterHills, isValidBody) {
  const rSmall = (smallDiameterTiles * ts) / 2;
  const minWithin = Math.max(1, big.radius + rSmall + HILL_GAP_WITHIN_CLUSTER_PX);
  const maxDist = big.radius + rSmall - 2;
  if (maxDist <= minWithin) return null;
  for (let t = 0; t < 60; t++) {
    const ang = rng() * Math.PI * 2;
    const dist = minWithin + rng() * (maxDist - minWithin);
    const x = big.x + Math.cos(ang) * dist;
    const y = big.y + Math.sin(ang) * dist;
    if (!isValidBody(map, x, y, rSmall, hills, clusterHills)) continue;
    return { x, y };
  }
  return null;
}

/**
 * Fill a cluster until piece count (hills + bumps) reaches targetPieces or limits hit.
 * 2 pieces: one main + bump. 3 pieces: big main + small overlapping big + bump (order varies).
 * Every cluster with 2+ mains: largest diameter ≥ others + 1 tile.
 */
function placeHillClusterPieces(
  map,
  rng,
  hills,
  clusterHills,
  bestCx,
  bestCy,
  jitterMax,
  ts,
  targetPieces,
  isValidBody,
  options
) {
  const ocean = options && options.ocean;
  const chunkBiome = options && options.chunkBiome;
  const onHillLimit = options && options.onHillLimit;
  const presetMainDt = options && options.presetMainDt != null ? options.presetMainDt : null;
  let pieces = 0;
  let hillsPlaced = 0;
  let innerTries = 0;

  const minBigDt = Math.max(HILL_BUMP_DIAMETER_ABOVE_TILES + 1e-6, HILL_CLUSTER_MIN_BIG_DIAMETER_TILES);

  const pushMain = (x, y, diameterTiles) => {
    const radiusPx = (diameterTiles * ts) / 2;
    if (!isValidBody(map, x, y, radiusPx, hills, clusterHills)) return null;
    const hill = { x, y, diameterTiles, radius: radiusPx };
    if (chunkBiome) {
      hill.chunkBiome = chunkBiome;
      hill.ocean = chunkBiome === 'ocean';
    } else if (ocean) {
      hill.ocean = true;
    }
    clusterHills.push(hill);
    hills.push(hill);
    hillsPlaced++;
    return hill;
  };

  const popLastMain = () => {
    const h = clusterHills.pop();
    if (h) {
      hills.pop();
      delete h.bump;
    }
    return h;
  };

  if (targetPieces === 1) {
    let placedHill = null;
    while (pieces < 1 && hillsPlaced < HILL_CLUSTER_MAX_HILLS && innerTries < 220) {
      if (onHillLimit && onHillLimit()) break;
      innerTries++;
      const ang = rng() * Math.PI * 2;
      const dist = rng() * jitterMax;
      const x = bestCx + Math.cos(ang) * dist;
      const y = bestCy + Math.sin(ang) * dist;
      const diameterTiles =
        presetMainDt != null
          ? Math.max(HILL_DIAMETER_TILES_MIN, Math.min(HILL_DIAMETER_TILES_MAX, presetMainDt))
          : randomHillDiameterTilesRarerLarge(rng);
      const radiusPx = (diameterTiles * ts) / 2;
      if (!isValidBody(map, x, y, radiusPx, hills, clusterHills)) continue;
      const hill = { x, y, diameterTiles, radius: radiusPx };
      if (chunkBiome) {
        hill.chunkBiome = chunkBiome;
        hill.ocean = chunkBiome === 'ocean';
      } else if (ocean) {
        hill.ocean = true;
      }
      clusterHills.push(hill);
      hills.push(hill);
      hillsPlaced++;
      placedHill = hill;
      pieces = 1;
      break;
    }
    if (placedHill) {
      const oc = chunkBiome === 'ocean' || ocean;
      if (oc) {
        assignHillBump(placedHill, rng, placedHill.diameterTiles, { force: true, ocean: true });
      } else if (placedHill.diameterTiles < HILL_BIG_DIAMETER_TILES) {
        if (rng() < HILL_SMALL_SOLO_BUMP_CHANCE) {
          assignHillBump(placedHill, rng, placedHill.diameterTiles, { force: true });
        }
      }
    }
    return;
  }

  if (targetPieces === 2) {
    while (pieces < 2 && hillsPlaced < HILL_CLUSTER_MAX_HILLS && innerTries < 220) {
      if (onHillLimit && onHillLimit()) break;
      innerTries++;
      let diameterTiles;
      if (presetMainDt != null && presetMainDt >= minBigDt) {
        diameterTiles = Math.min(HILL_DIAMETER_TILES_MAX, Math.max(minBigDt, presetMainDt));
      } else {
        diameterTiles = minBigDt + rng() * (HILL_DIAMETER_TILES_MAX - minBigDt);
      }
      const ang = rng() * Math.PI * 2;
      const dist = rng() * jitterMax;
      const x = bestCx + Math.cos(ang) * dist;
      const y = bestCy + Math.sin(ang) * dist;
      const hill = pushMain(x, y, diameterTiles);
      if (!hill) continue;
      const bumpOpts = ocean || chunkBiome === 'ocean' ? { force: true, ocean: true } : { force: true };
      assignHillBump(hill, rng, diameterTiles, bumpOpts);
      if (hill.bump) {
        pieces = 2;
        break;
      }
      popLastMain();
    }
    return;
  }

  if (targetPieces === 3) {
    while (pieces < 3 && hillsPlaced < HILL_CLUSTER_MAX_HILLS && innerTries < 220) {
      if (onHillLimit && onHillLimit()) break;
      innerTries++;
      let bigDt;
      if (presetMainDt != null && presetMainDt >= minBigDt) {
        bigDt = Math.min(HILL_DIAMETER_TILES_MAX, Math.max(minBigDt, presetMainDt));
      } else {
        bigDt = minBigDt + rng() * (HILL_DIAMETER_TILES_MAX - minBigDt);
      }
      const ang = rng() * Math.PI * 2;
      const dist = rng() * jitterMax;
      const x = bestCx + Math.cos(ang) * dist;
      const y = bestCy + Math.sin(ang) * dist;
      const big = pushMain(x, y, bigDt);
      if (!big) continue;

      const smallMin = HILL_DIAMETER_TILES_MIN;
      const smallMax = Math.min(bigDt - 1, HILL_DIAMETER_TILES_MAX);
      if (smallMax <= smallMin) {
        popLastMain();
        continue;
      }
      const smallDt = smallMin + rng() * (smallMax - smallMin);
      const bumpThird = rng() < 0.5;

      if (bumpThird) {
        const p = tryPlaceClusterOverlappingSmall(map, rng, big, smallDt, ts, hills, clusterHills, isValidBody);
        if (!p) {
          popLastMain();
          continue;
        }
        const small = pushMain(p.x, p.y, smallDt);
        if (!small) {
          popLastMain();
          continue;
        }
        assignHillBump(big, rng, bigDt, { force: true });
        if (!big.bump) {
          popLastMain();
          popLastMain();
          continue;
        }
        pieces = 3;
        break;
      }

      assignHillBump(big, rng, bigDt, { force: true });
      if (!big.bump) {
        popLastMain();
        continue;
      }
      const p = tryPlaceClusterOverlappingSmall(map, rng, big, smallDt, ts, hills, clusterHills, isValidBody);
      if (!p) {
        popLastMain();
        continue;
      }
      const small = pushMain(p.x, p.y, smallDt);
      if (!small) {
        popLastMain();
        continue;
      }
      pieces = 3;
      break;
    }
  }
}

function createChunkHillBodyValidator(bounds, dominantBiome, relaxed) {
  return function isValidBody(mapRef, x, y, newRadiusPx, placedHills, clusterHills) {
    const b = mapRef.getBaseBiome(x, y);
    if (dominantBiome === 'ocean') {
      if (b !== BIOMES.OCEAN) return false;
    } else if (dominantBiome === 'arctic') {
      if (b !== BIOMES.ARCTIC) return false;
    } else if (b !== BIOMES.LAND) {
      return false;
    }
    if (x - newRadiusPx < 0 || x + newRadiusPx > mapRef.width || y - newRadiusPx < 0 || y + newRadiusPx > mapRef.height)
      return false;
    if (circleHitsVolcanoForHills(mapRef, x, y, newRadiusPx)) return false;
    const overflow = relaxed ? 0.38 : 0.1;
    const pad = overflow * newRadiusPx;
    if (x - newRadiusPx < bounds.minX - pad || x + newRadiusPx > bounds.maxX + pad) return false;
    if (y - newRadiusPx < bounds.minY - pad || y + newRadiusPx > bounds.maxY + pad) return false;
    if (relaxed && pointInVolcanoForHills(mapRef, x, y)) return false;
    for (const h of placedHills) {
      if (Math.hypot(x - h.x, y - h.y) < h.radius + newRadiusPx + HILL_GAP_FROM_OTHERS_PX) return false;
    }
    for (const h of clusterHills) {
      const minWithin = Math.max(1, h.radius + newRadiusPx + HILL_GAP_WITHIN_CLUSTER_PX);
      if (Math.hypot(x - h.x, y - h.y) < minWithin) return false;
    }
    return true;
  };
}

function pickClusterCenterInChunk(map, bounds, dominantBiome, rng, featureCoverage, hills) {
  const fc = featureCoverage == null ? 0 : featureCoverage;
  const useGrid =
    dominantBiome === 'ocean' || dominantBiome === 'land' || dominantBiome === 'arctic';
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  const halfW = (bounds.maxX - bounds.minX) * 0.5;
  const halfH = (bounds.maxY - bounds.minY) * 0.5;
  const rJitter = Math.max(1e-6, Math.min(halfW, halfH));
  const edgeMode = rng() < 0.3;
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < 140; i++) {
    let x;
    let y;
    if (i < 36) {
      const ang = rng() * Math.PI * 2;
      const t = rng();
      const dist = (0.06 + t * t * 0.45) * rJitter;
      x = cx + Math.cos(ang) * dist;
      y = cy + Math.sin(ang) * dist;
    } else if (useGrid && i % 2 === 0) {
      const cols = 3 + Math.floor(rng() * 3);
      const rows = 3 + Math.floor(rng() * 3);
      let ci;
      let ri;
      if (edgeMode) {
        ci = Math.floor(rng() * cols);
        ri = Math.floor(rng() * rows);
      } else {
        ci = Math.min(
          cols - 1,
          Math.max(0, Math.floor((rng() + rng()) * 0.5 * cols))
        );
        ri = Math.min(
          rows - 1,
          Math.max(0, Math.floor((rng() + rng()) * 0.5 * rows))
        );
      }
      const cw = (bounds.maxX - bounds.minX) / cols;
      const rh = (bounds.maxY - bounds.minY) / rows;
      x = bounds.minX + (ci + 0.1 + rng() * 0.8) * cw;
      y = bounds.minY + (ri + 0.1 + rng() * 0.8) * rh;
    } else {
      x = bounds.minX + rng() * (bounds.maxX - bounds.minX);
      y = bounds.minY + rng() * (bounds.maxY - bounds.minY);
    }
    const b = map.getBaseBiome(x, y);
    if (dominantBiome === 'ocean' && b !== BIOMES.OCEAN) continue;
    if (dominantBiome === 'arctic' && b !== BIOMES.ARCTIC) continue;
    if (dominantBiome === 'land' && b !== BIOMES.LAND) continue;
    const pref = weightedPlacementPreferenceScore(map, x, y, fc);
    if (pref === -Infinity) continue;
    if (
      hills &&
      pointInWaterLakeForHills(map, x, y) &&
      waterLakeHillCountInChunk(map, hills, bounds) >= WATER_LAKE_HILLS_PER_CHUNK_MAX
    ) {
      continue;
    }
    const volClear = mudVolcanoClearance(map, x, y);
    const interior = chunkInteriorPreference01(x, y, bounds);
    const positionBias = edgeMode
      ? (1 - interior) * (1 - interior) * HILL_CLUSTER_CHUNK_EDGE_WEIGHT
      : interior * interior * HILL_CLUSTER_CHUNK_INTERIOR_WEIGHT;
    const score = pref + Math.min(volClear, 8000) * 1e-4 + positionBias + rng() * 7;
    if (score > bestScore) {
      bestScore = score;
      best = { x, y };
    }
  }
  if (best) return best;
  return { x: cx, y: cy };
}

function tryPlaceLoneHillInChunk(
  map,
  rng,
  bounds,
  dominantBiome,
  hills,
  clusterCenter,
  minSepPx,
  loneIdx,
  loneTotal,
  ts,
  strictBody,
  relaxedBody,
  featureCoverage
) {
  const fc = featureCoverage == null ? 0 : featureCoverage;
  const useGrid =
    dominantBiome === 'ocean' || dominantBiome === 'land' || dominantBiome === 'arctic';
  const diameterTiles = randomLoneHillDiameterTiles(rng, loneIdx, loneTotal);
  const r = (diameterTiles * ts) / 2;
  let best = null;
  let bestPref = -Infinity;
  for (let t = 0; t < 160; t++) {
    let x;
    let y;
    if (useGrid && t % 2 === 0) {
      const cols = 3 + Math.floor(rng() * 3);
      const rows = 3 + Math.floor(rng() * 3);
      const ci = Math.floor(rng() * cols);
      const ri = Math.floor(rng() * rows);
      const cw = Math.max(0, bounds.maxX - bounds.minX - 2 * r) / cols;
      const rh = Math.max(0, bounds.maxY - bounds.minY - 2 * r) / rows;
      x = bounds.minX + r + (ci + 0.1 + rng() * 0.8) * cw;
      y = bounds.minY + r + (ri + 0.1 + rng() * 0.8) * rh;
    } else {
      x = bounds.minX + r + rng() * Math.max(0, bounds.maxX - bounds.minX - 2 * r);
      y = bounds.minY + r + rng() * Math.max(0, bounds.maxY - bounds.minY - 2 * r);
    }
    if (clusterCenter && Math.hypot(x - clusterCenter.x, y - clusterCenter.y) < minSepPx) continue;
    const ok = strictBody(map, x, y, r, hills, []) || relaxedBody(map, x, y, r, hills, []);
    if (!ok) continue;
    if (
      pointInWaterLakeForHills(map, x, y) &&
      waterLakeHillCountInChunk(map, hills, bounds) >= WATER_LAKE_HILLS_PER_CHUNK_MAX
    ) {
      continue;
    }
    const pref = weightedPlacementPreferenceScore(map, x, y, fc);
    if (pref === -Infinity) continue;
    const score = pref + rng() * 11;
    if (score > bestPref) {
      bestPref = score;
      best = { x, y };
    }
  }
  if (best) {
    const hill = {
      x: best.x,
      y: best.y,
      diameterTiles,
      radius: r,
      chunkBiome: dominantBiome,
      ocean: dominantBiome === 'ocean'
    };
    assignHillBump(
      hill,
      rng,
      diameterTiles,
      dominantBiome === 'ocean' ? { force: true, ocean: true } : {}
    );
    hills.push(hill);
    return true;
  }
  return false;
}

function tryPlaceClusterInChunk(
  map,
  rng,
  hills,
  bounds,
  dominantBiome,
  jitterTiles,
  strictBody,
  relaxedBody,
  featureCoverage,
  clusterOpts
) {
  const ts = map.tileSize;
  const jitterMax = jitterTiles * ts;
  const minT = clusterOpts && clusterOpts.minTarget != null ? clusterOpts.minTarget : 1;
  const maxT = clusterOpts && clusterOpts.maxTarget != null ? clusterOpts.maxTarget : 3;
  for (let attempt = 0; attempt < 7; attempt++) {
    const pick = pickClusterTargetPieceCountInRange(rng, dominantBiome, minT, maxT);
    if (!pick) continue;
    const center = pickClusterCenterInChunk(map, bounds, dominantBiome, rng, featureCoverage, hills);
    for (const body of [strictBody, relaxedBody]) {
      const clusterHills = [];
      placeHillClusterPieces(map, rng, hills, clusterHills, center.x, center.y, jitterMax, ts, pick.target, body, {
        chunkBiome: dominantBiome,
        ocean: dominantBiome === 'ocean',
        onHillLimit: () => false,
        presetMainDt: pick.mainDt
      });
      if (clusterHills.length > 0) return center;
    }
  }
  return null;
}

/** Decorative bushes (land/arctic): diameters d0, d0+0.25, d0+0.5, d0+0.75 tiles; parallelogram layout; pulse 1×–1.1× diameter. */
const BUSH_DIAMETER_SMALLEST_MIN_TILES = 1.7;
const BUSH_DIAMETER_SMALLEST_MAX_TILES = 1.95;
const BUSH_DIAMETER_STEP_TILES = 0.25;
/** Horizontal shear (px): one diagonal (TL–BR vs TR–BL) is slightly longer than the other. */
const BUSH_SHEAR_MIN_FRAC = 0.065;
const BUSH_SHEAR_MAX_FRAC = 0.135;
const BUSH_CHUNK_SPAWN_CHANCE = 0.8;
const BUSH_KINDS_LAND = ['blackberry', 'pear'];
const BUSH_KINDS_ARCTIC = ['blackberry', 'pear', 'nut'];
/** Min distance from bush hole center (cluster cx,cy) to any hill/rock disk edge, in tile widths. */
const BUSH_HOLE_MIN_CLEARANCE_TO_HILL_TILES = 3;
/** Corner spacing vs touching distance (R0+R1, R0+R2); <1 overlaps, 1 = tangent, >1 = gap between circles). */
const BUSH_CLUSTER_TIGHTNESS = 0.82;
/** Match lava pops; lower product = slower pulse. */
const BUSH_PULSE_TSPOTS = 3.85;
const BUSH_PULSE_SIN_SCALE = 0.68;
/** Phases for [TL, TR, BL, BR] — TL–BR diagonal = 0, TR–BL diagonal = π (same as lava_pop corners). */
const BUSH_PULSE_PHASE_BY_CORNER = [0, Math.PI, Math.PI, 0];
/** Max scale on radius/diameter vs rest (sin term → 1 + this). */
const BUSH_PULSE_DIAMETER_EXTRA = 0.1;
/** #44ce57 @ 92% opacity */
const BUSH_FILL_RGBA = 'rgba(68, 206, 87, 0.92)';

/** Land berry / ocean plankton spawner: main disk + four bush-layout satellites (slower pulse than bushes). */
const RESOURCE_SPAWNER_MAIN_DIAMETER_TILES = 2.5;
const RESOURCE_SPAWNER_SATELLITE_D0_MIN_TILES = 0.86;
const RESOURCE_SPAWNER_SATELLITE_D0_MAX_TILES = 0.98;
const RESOURCE_SPAWNER_SATELLITE_STEP_TILES = 0.17;
/** Extra multiplier on parallelogram hx/vy so smaller satellites still sit farther from the main disk. */
const RESOURCE_SPAWNER_SATELLITE_ARM_SPREAD_MULT = 1.22;
const RESOURCE_SPAWNER_CLUSTER_TIGHTNESS = 0.82;
const RESOURCE_SPAWNER_SHEAR_MIN_FRAC = 0.065;
const RESOURCE_SPAWNER_SHEAR_MAX_FRAC = 0.135;
/**
 * Per-tier spawn attempt probabilities (tier 1 / 2 / 3 → 40%, 50%, 65%).
 * Each chunk picks its tier index uniformly at random among all tiers.
 */
const RESOURCE_SPAWNER_CHUNK_TIER_SPAWN_CHANCES = [0.4, 0.5, 0.65];
/** Number of spawner tiers (1–3); tier roll is uniform among these indices. */
const RESOURCE_SPAWNER_CHUNK_TIER_COUNT = RESOURCE_SPAWNER_CHUNK_TIER_SPAWN_CHANCES.length;
/** Seeded RNG base for per-chunk spawner tier (minimap must match). */
const RESOURCE_SPAWNER_CHUNK_GEN_SEED = 99113;

/**
 * Chunk (ci,cj) → LCG seed. Linear seeds (ci*A+cj*B) stripe on the minimap when bucketing to 3 tiers.
 */
function resourceSpawnerChunkRngSeed(ci, cj) {
  let x = RESOURCE_SPAWNER_CHUNK_GEN_SEED >>> 0;
  x ^= Math.imul(ci >>> 0, 0x1b873593) >>> 0;
  x ^= Math.imul(cj >>> 0, 0xb5297c4d) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  x = Math.imul(x, 0x85ebca6b) >>> 0;
  x = (x ^ (x >>> 13)) >>> 0;
  return (x % 233279) + 1;
}

/** Spawner pulse slower than lava pops (`time*5.5`×`sin*0.9` → 4.95); same sin scale & diameter extra. */
const RESOURCE_SPAWNER_PULSE_TSPOTS = 3.95;
const RESOURCE_SPAWNER_PULSE_SIN_SCALE = 0.9;
const RESOURCE_SPAWNER_PULSE_DIAMETER_EXTRA = 0.14;
const BERRY_SPAWNER_FILL = '#cf635a';
const PLANKTON_SPAWNER_FILL = '#c6711f';
const BERRY_SPAWNER_MINIMAP_DOT_COLOR = '#ca6179';
const PLANKTON_SPAWNER_MINIMAP_DOT_COLOR = '#d99345';
/** Minimap marker radius (canvas px) for berry/plankton spawner centers. */
const RESOURCE_SPAWNER_MINIMAP_DOT_RADIUS = 3;
const BERRY_SPAWNER_SATELLITE_RGBA = 'rgba(207, 99, 90, 0.97)';
const PLANKTON_SPAWNER_SATELLITE_RGBA = 'rgba(198, 113, 31, 0.97)';
/** Largest satellite & every inner disk except the screen top-left one (that corner uses per-size rules below). */
const RESOURCE_SPAWNER_SAT_DIST_BIGGEST_FRAC = 0.65;
/** Top-left corner only: middle-sized satellite radial fraction when not using smallest protrusion. */
const RESOURCE_SPAWNER_SAT_DIST_MIDDLE_FRAC = 0.795;
/**
 * Smallest satellite: outer edge passes main rim by max(this px, frac × rSat). Larger = farther from main center.
 */
const RESOURCE_SPAWNER_SAT_SMALLEST_OUTSIDE_MIN_PX = 1.2;
const RESOURCE_SPAWNER_SAT_SMALLEST_OUTSIDE_RSAT_FRAC = 0.068;
/** Draw-only: smallest satellite rendered larger; layout/center math still uses base radiiPx. */
const RESOURCE_SPAWNER_SMALLEST_SATELLITE_DRAW_RADIUS_MULT = 1.26;
/** Draw-only: satellite in screen top-right (world +x, −y) uses this × largest satellite radius. */
const RESOURCE_SPAWNER_SAT_TOP_RIGHT_RADIUS_FRAC_OF_BIGGEST = 0.94;
/** Berry: prefer random land/arctic tile centers so coastal/mixed chunks are not starved (still uniform-ish). */
const RESOURCE_SPAWNER_BERRY_TILE_ANCHOR_BIAS = 0.72;
/** Land-base berry spawners: exclude the southernmost tile rows (internal ty; 0 = top). */
const RESOURCE_SPAWNER_BERRY_LAND_EXCLUDE_BOTTOM_TILE_ROWS = 12;
const RESOURCE_SPAWNER_BERRY_PLACE_ATTEMPTS = 220;
const RESOURCE_SPAWNER_PLANKTON_PLACE_ATTEMPTS = 220;
/** Min gap between spawner disks (main + satellites) and hill/rock disks; nudging pushes until this holds. */
const RESOURCE_SPAWNER_HILL_CLEARANCE_PX = 6;
const RESOURCE_SPAWNER_HILL_NUDGE_MAX_STEPS = 64;
/** Nudge step length as a fraction of tile size per iteration. */
const RESOURCE_SPAWNER_HILL_NUDGE_STEP_TILE_FRAC = 0.45;

/** Corners TL, TR, BL, BR — parallelogram (shearPx) so TL–BR and TR–BL lengths differ slightly. */
function bushCornerCentersFromCluster(cx, cy, hx, vy, shearPx) {
  const d = shearPx || 0;
  const cx0 = cx - hx / 2 - d / 2;
  const cy0 = cy - vy / 2;
  return [
    { x: cx0, y: cy0 },
    { x: cx0 + hx, y: cy0 },
    { x: cx0 + d, y: cy0 + vy },
    { x: cx0 + hx + d, y: cy0 + vy }
  ];
}

function bushCircleCentersWorld(bush) {
  return bushCornerCentersFromCluster(bush.cx, bush.cy, bush.hx, bush.vy, bush.shearPx);
}

/** 90° CCW around (cx,cy) in world px (y-down); same as canvas rotate(-π/2) about screen center. */
function bushRotateWorld90CCW(cx, cy, x, y) {
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx + dy, y: cy - dx };
}

/** Drawn bush circle centers (layout corners rotated 90° CCW — matches drawBerryBushesLayer). */
function bushCornerCentersDrawn(cx, cy, hx, vy, shearPx) {
  const raw = bushCornerCentersFromCluster(cx, cy, hx, vy, shearPx);
  const out = new Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    out[i] = bushRotateWorld90CCW(cx, cy, raw[i].x, raw[i].y);
  }
  return out;
}

function bushCircleCentersDrawnWorld(bush) {
  return bushCornerCentersDrawn(bush.cx, bush.cy, bush.hx, bush.vy, bush.shearPx);
}

/** 90° CW around (cx,cy) in world px (y-down). */
function rotateWorld90CW(cx, cy, x, y) {
  const dx = x - cx;
  const dy = y - cy;
  return { x: cx - dy, y: cy + dx };
}

function resourceSpawnerLargestSatelliteIndex(sp) {
  let bi = 0;
  for (let j = 1; j < 4; j++) {
    if (sp.radiiPx[j] > sp.radiiPx[bi]) bi = j;
  }
  return bi;
}

function resourceSpawnerSmallestSatelliteIndex(sp) {
  let si = 0;
  for (let j = 1; j < 4; j++) {
    if (sp.radiiPx[j] < sp.radiiPx[si]) si = j;
  }
  return si;
}

/** Index whose center lies most toward screen top-right (+world x, −world y). */
function resourceSpawnerTopRightSatelliteIndex(sp) {
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < 4; i++) {
    const c = resourceSpawnerSatelliteCenterWorld(sp, i);
    const vx = c.x - sp.cx;
    const vy = c.y - sp.cy;
    const score = vx - vy;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

/** Index most toward screen top-left (−world x, −world y); uses bush directions only (no radial placement). */
function resourceSpawnerTopLeftSatelliteIndex(sp) {
  let best = 0;
  let bestSum = Infinity;
  for (let i = 0; i < 4; i++) {
    const corners = bushCornerCentersFromCluster(sp.cx, sp.cy, sp.hx, sp.vy, sp.shearPx);
    const cr = bushRotateWorld90CCW(sp.cx, sp.cy, corners[i].x, corners[i].y);
    const p = rotateWorld90CW(sp.cx, sp.cy, cr.x, cr.y);
    const vx = p.x - sp.cx;
    const vy = p.y - sp.cy;
    const len = Math.hypot(vx, vy);
    if (len < 1e-3) continue;
    const s = vx / len + vy / len;
    if (s < bestSum) {
      bestSum = s;
      best = i;
    }
  }
  return best;
}

/** Effective draw/cull radius in px (base radiiPx + draw-only tweaks). */
function resourceSpawnerSatelliteDrawBaseRadiusPx(sp, ci) {
  const bi = resourceSpawnerLargestSatelliteIndex(sp);
  const si = resourceSpawnerSmallestSatelliteIndex(sp);
  const tri = resourceSpawnerTopRightSatelliteIndex(sp);
  if (ci === bi) return sp.radiiPx[ci];
  if (ci === tri) {
    return sp.radiiPx[bi] * RESOURCE_SPAWNER_SAT_TOP_RIGHT_RADIUS_FRAC_OF_BIGGEST;
  }
  if (ci === si) {
    return sp.radiiPx[ci] * RESOURCE_SPAWNER_SMALLEST_SATELLITE_DRAW_RADIUS_MULT;
  }
  return sp.radiiPx[ci];
}

/**
 * Inner satellite centers: direction from bush parallelogram + CCW + 90° CW about cluster center.
 * All satellites except the screen top-left one sit at BIGGEST_FRAC × mainR; top-left keeps smallest protrusion / middle / biggest rules.
 */
function resourceSpawnerSatelliteCenterWorld(sp, i) {
  const corners = bushCornerCentersFromCluster(sp.cx, sp.cy, sp.hx, sp.vy, sp.shearPx);
  const cr = bushRotateWorld90CCW(sp.cx, sp.cy, corners[i].x, corners[i].y);
  const p = rotateWorld90CW(sp.cx, sp.cy, cr.x, cr.y);
  const dx = p.x - sp.cx;
  const dy = p.y - sp.cy;
  const len = Math.hypot(dx, dy);
  const mainR = sp.mainRadiusPx;
  const rSat = sp.radiiPx[i];
  const biggestIdx = resourceSpawnerLargestSatelliteIndex(sp);
  const smallestIdx = resourceSpawnerSmallestSatelliteIndex(sp);
  const topLeftIdx = resourceSpawnerTopLeftSatelliteIndex(sp);
  let dist;
  if (i !== topLeftIdx) {
    dist = mainR * RESOURCE_SPAWNER_SAT_DIST_BIGGEST_FRAC;
  } else if (smallestIdx === biggestIdx) {
    dist = mainR * RESOURCE_SPAWNER_SAT_DIST_MIDDLE_FRAC;
  } else if (i === smallestIdx) {
    const out = Math.max(
      RESOURCE_SPAWNER_SAT_SMALLEST_OUTSIDE_MIN_PX,
      RESOURCE_SPAWNER_SAT_SMALLEST_OUTSIDE_RSAT_FRAC * rSat
    );
    dist = mainR - rSat + out;
  } else if (i === biggestIdx) {
    dist = mainR * RESOURCE_SPAWNER_SAT_DIST_BIGGEST_FRAC;
  } else {
    dist = mainR * RESOURCE_SPAWNER_SAT_DIST_MIDDLE_FRAC;
  }
  if (len < 1e-3) {
    const a = -Math.PI / 4 + (i * Math.PI) / 2;
    return { x: sp.cx + Math.cos(a) * dist, y: sp.cy + Math.sin(a) * dist };
  }
  const ux = dx / len;
  const uy = dy / len;
  return { x: sp.cx + ux * dist, y: sp.cy + uy * dist };
}

/** True if the entire bush footprint lies inside one hill main or bump disk (grass or rock). */
function bushFullyCoveredByHillOrRockDisk(map, bush) {
  const centers = bushCircleCentersDrawnWorld(bush);
  const radii = bush.radiiPx;
  for (const hill of map.hills) {
    const hb = hill.biome;
    if (hb !== BIOMES.OCEAN && hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
    const pieces = [{ x: hill.x, y: hill.y, r: hill.radius }];
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      pieces.push({ x: b.x, y: b.y, r: b.radius });
    }
    for (let pi = 0; pi < pieces.length; pi++) {
      const p = pieces[pi];
      let maxD = 0;
      for (let i = 0; i < 4; i++) {
        const d = Math.hypot(centers[i].x - p.x, centers[i].y - p.y) + radii[i];
        if (d > maxD) maxD = d;
      }
      if (maxD <= p.r + 0.75) return true;
    }
  }
  return false;
}

/** Cluster center (hole between the four circles) must be ≥ N tiles outside every grass/rock hill disk. */
function bushHoleCenterClearOfHillRock(map, cx, cy) {
  const ts = map.tileSize;
  const minEdgeDist = BUSH_HOLE_MIN_CLEARANCE_TO_HILL_TILES * ts;
  for (const hill of map.hills) {
    const hb = hill.biome;
    if (hb !== BIOMES.OCEAN && hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
    const pieces = [{ x: hill.x, y: hill.y, r: hill.radius }];
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      pieces.push({ x: b.x, y: b.y, r: b.radius });
    }
    for (let pi = 0; pi < pieces.length; pi++) {
      const p = pieces[pi];
      const distToEdge = Math.hypot(cx - p.x, cy - p.y) - p.r;
      if (distToEdge < minEdgeDist) return false;
    }
  }
  return true;
}

function isBushPlacementValid(map, centers, radiiPx, dominantBiome) {
  const wantLand = dominantBiome === 'land';
  const wantArctic = dominantBiome === 'arctic';
  for (let i = 0; i < 4; i++) {
    const px = centers[i].x;
    const py = centers[i].y;
    const r = radiiPx[i];
    if (px - r < 0 || px + r > map.width || py - r < 0 || py + r > map.height) return false;
    const b = map.getBiome(px, py);
    if (wantLand && b !== BIOMES.LAND) return false;
    if (wantArctic && b !== BIOMES.ARCTIC) return false;
    if (map.isInRiver(px, py)) return false;
    if (pointInTerrainFeatureForHillCoverage(map, px, py)) return false;
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2;
      const qx = px + Math.cos(ang) * r * 0.88;
      const qy = py + Math.sin(ang) * r * 0.88;
      const bb = map.getBiome(qx, qy);
      if (wantLand && bb !== BIOMES.LAND) return false;
      if (wantArctic && bb !== BIOMES.ARCTIC) return false;
      if (map.isInRiver(qx, qy)) return false;
      if (pointInTerrainFeatureForHillCoverage(map, qx, qy)) return false;
    }
  }
  return true;
}

function generateChunkBushes(map) {
  const chunks = map.worldChunks.length ? map.worldChunks : buildWorldChunks(map);
  const ts = map.tileSize;
  const out = [];
  const baseSeed = 88291;
  for (const ch of chunks) {
    if (ch.dominantBiome !== 'land' && ch.dominantBiome !== 'arctic') continue;
    if (chunkFullyCoveredByVolcano(map, ch)) continue;
    const rng = seededRandom(baseSeed + ch.ci * 10007 + ch.cj * 17003);
    if (rng() >= BUSH_CHUNK_SPAWN_CHANCE) continue;
    const kinds = ch.dominantBiome === 'arctic' ? BUSH_KINDS_ARCTIC : BUSH_KINDS_LAND;
    const kind = kinds[Math.floor(rng() * kinds.length)];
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
    let placed = false;
    for (let attempt = 0; attempt < 90 && !placed; attempt++) {
      const cx = ch.bounds.minX + rng() * (ch.bounds.maxX - ch.bounds.minX);
      const cy = ch.bounds.minY + rng() * (ch.bounds.maxY - ch.bounds.minY);
      const centers = bushCornerCentersDrawn(cx, cy, hx, vy, shearPx);
      if (!isBushPlacementValid(map, centers, radiiPx, ch.dominantBiome)) continue;
      const candidate = { cx, cy, hx, vy, radiiPx, shearPx };
      if (bushFullyCoveredByHillOrRockDisk(map, candidate)) continue;
      if (!bushHoleCenterClearOfHillRock(map, cx, cy)) continue;
      out.push({
        kind,
        cx,
        cy,
        hx,
        vy,
        radiiPx,
        shearPx,
        pulsePhase: rng() * Math.PI * 2
      });
      placed = true;
    }
  }
  return out;
}

function pointInAnyBeachExcludeRect(x, y) {
  for (const b of iceExcludeBeachRectsInternal()) {
    const bx = b[0];
    const by = b[1];
    const bw = b[2];
    const bh = b[3];
    if (x >= bx && x < bx + bw && y >= by && y < by + bh) return true;
  }
  return false;
}

/**
 * Arctic transition strip (same geometry as beach / ice exclusion): last row of Arctic, first row
 * south of Arctic (land in land columns, ocean in left/right ocean columns).
 */
function pointInArcticBorderForResourceSpawner(map, x, y) {
  const ts = map.tileSize;
  const tx = Math.floor(x / ts);
  const ty = Math.floor(y / ts);
  const ar = MAP_CONFIG.arcticRows;
  const base = map.getBaseBiome(x, y);
  if (base === BIOMES.ARCTIC) {
    return ty === ar - 1;
  }
  if (base === BIOMES.LAND) {
    return ty === ar;
  }
  if (base === BIOMES.OCEAN) {
    return ty === ar && (tx < MAP_CONFIG.oceanLeftEnd || tx >= MAP_CONFIG.oceanRightStart);
  }
  return false;
}

function resourceSpawnerOnBeachOrArcticBorder(map, x, y) {
  if (pointInAnyBeachExcludeRect(x, y)) return true;
  return pointInArcticBorderForResourceSpawner(map, x, y);
}

function resourceSpawnerCoverageRadiusPx(sp) {
  let m = sp.mainRadiusPx;
  for (let i = 0; i < 4; i++) {
    const c = resourceSpawnerSatelliteCenterWorld(sp, i);
    const r = resourceSpawnerSatelliteDrawBaseRadiusPx(sp, i);
    const d = Math.hypot(c.x - sp.cx, c.y - sp.cy) + r;
    if (d > m) m = d;
  }
  return m;
}

function resourceSpawnerSamplePoints(sp) {
  const pts = [];
  const mainR = sp.mainRadiusPx;
  pts.push({ x: sp.cx, y: sp.cy });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    pts.push({ x: sp.cx + Math.cos(a) * mainR * 0.92, y: sp.cy + Math.sin(a) * mainR * 0.92 });
  }
  for (let i = 0; i < 4; i++) {
    const c = resourceSpawnerSatelliteCenterWorld(sp, i);
    const r = sp.radiiPx[i];
    pts.push({ x: c.x, y: c.y });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      pts.push({ x: c.x + Math.cos(a) * r * 0.9, y: c.y + Math.sin(a) * r * 0.9 });
    }
  }
  return pts;
}

function buildResourceSpawnerLayout(rng, ts, cx, cy) {
  const mainRadiusPx = (RESOURCE_SPAWNER_MAIN_DIAMETER_TILES / 2) * ts;
  const d0 =
    RESOURCE_SPAWNER_SATELLITE_D0_MIN_TILES +
    rng() * (RESOURCE_SPAWNER_SATELLITE_D0_MAX_TILES - RESOURCE_SPAWNER_SATELLITE_D0_MIN_TILES);
  const diamTiles = [0, 1, 2, 3].map((k) => d0 + k * RESOURCE_SPAWNER_SATELLITE_STEP_TILES);
  const radiiPx = diamTiles.map((dt) => (dt * ts) / 2);
  const R0 = radiiPx[0];
  const R1 = radiiPx[1];
  const R2 = radiiPx[2];
  const hx =
    (R0 + R1) * RESOURCE_SPAWNER_CLUSTER_TIGHTNESS * RESOURCE_SPAWNER_SATELLITE_ARM_SPREAD_MULT;
  const vy =
    (R0 + R2) * RESOURCE_SPAWNER_CLUSTER_TIGHTNESS * RESOURCE_SPAWNER_SATELLITE_ARM_SPREAD_MULT;
  const shearFrac =
    RESOURCE_SPAWNER_SHEAR_MIN_FRAC +
    rng() * (RESOURCE_SPAWNER_SHEAR_MAX_FRAC - RESOURCE_SPAWNER_SHEAR_MIN_FRAC);
  const shearPx = (rng() < 0.5 ? -1 : 1) * shearFrac * hx;
  return {
    cx,
    cy,
    mainRadiusPx,
    hx,
    vy,
    shearPx,
    radiiPx,
    pulsePhase: rng() * Math.PI * 2
  };
}

function resourceSpawnerFullyCoveredByHillOrRockDisk(map, sp) {
  const radii = sp.radiiPx;
  const mainR = sp.mainRadiusPx;
  for (const hill of map.hills) {
    const hb = hill.biome;
    if (hb !== BIOMES.OCEAN && hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
    const pieces = [{ x: hill.x, y: hill.y, r: hill.radius }];
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      pieces.push({ x: b.x, y: b.y, r: b.radius });
    }
    for (let pi = 0; pi < pieces.length; pi++) {
      const p = pieces[pi];
      let maxD = Math.hypot(sp.cx - p.x, sp.cy - p.y) + mainR;
      for (let i = 0; i < 4; i++) {
        const c = resourceSpawnerSatelliteCenterWorld(sp, i);
        const d = Math.hypot(c.x - p.x, c.y - p.y) + radii[i];
        if (d > maxD) maxD = d;
      }
      if (maxD <= p.r + 0.75) return true;
    }
  }
  return false;
}

function resourceSpawnerDisksOverlapHillPiece(x1, y1, r1, px, py, pr, gapPx) {
  const g = gapPx != null ? gapPx : RESOURCE_SPAWNER_HILL_CLEARANCE_PX;
  const d = Math.hypot(x1 - px, y1 - py);
  return d < r1 + pr + g - 1e-6;
}

/** True if the main disk or any satellite disk intersects a grass/rock hill body (with clearance). */
function resourceSpawnerOverlapsHillOrRock(map, sp, gapPx) {
  const g = gapPx != null ? gapPx : RESOURCE_SPAWNER_HILL_CLEARANCE_PX;
  const mainR = sp.mainRadiusPx;
  const radii = sp.radiiPx;
  for (const hill of map.hills) {
    const hb = hill.biome;
    if (hb !== BIOMES.OCEAN && hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
    const pieces = [{ x: hill.x, y: hill.y, r: hill.radius }];
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      pieces.push({ x: b.x, y: b.y, r: b.radius });
    }
    for (let pi = 0; pi < pieces.length; pi++) {
      const p = pieces[pi];
      if (resourceSpawnerDisksOverlapHillPiece(sp.cx, sp.cy, mainR, p.x, p.y, p.r, g)) return true;
      for (let i = 0; i < 4; i++) {
        const c = resourceSpawnerSatelliteCenterWorld(sp, i);
        if (resourceSpawnerDisksOverlapHillPiece(c.x, c.y, radii[i], p.x, p.y, p.r, g)) return true;
      }
    }
  }
  return false;
}

function hillRepulsionUnitForResourceSpawner(map, sp, gapPx) {
  const g = gapPx != null ? gapPx : RESOURCE_SPAWNER_HILL_CLEARANCE_PX;
  let sx = 0;
  let sy = 0;
  const mainR = sp.mainRadiusPx;
  const radii = sp.radiiPx;
  for (const hill of map.hills) {
    const hb = hill.biome;
    if (hb !== BIOMES.OCEAN && hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
    const pieces = [{ x: hill.x, y: hill.y, r: hill.radius }];
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      pieces.push({ x: b.x, y: b.y, r: b.radius });
    }
    for (let pi = 0; pi < pieces.length; pi++) {
      const p = pieces[pi];
      let hit = false;
      if (resourceSpawnerDisksOverlapHillPiece(sp.cx, sp.cy, mainR, p.x, p.y, p.r, g)) hit = true;
      else {
        for (let i = 0; i < 4; i++) {
          const c = resourceSpawnerSatelliteCenterWorld(sp, i);
          if (resourceSpawnerDisksOverlapHillPiece(c.x, c.y, radii[i], p.x, p.y, p.r, g)) {
            hit = true;
            break;
          }
        }
      }
      if (!hit) continue;
      const dx = sp.cx - p.x;
      const dy = sp.cy - p.y;
      const len = Math.hypot(dx, dy);
      const inv = len > 1e-4 ? 1 / len : 1;
      sx += dx * inv;
      sy += dy * inv;
    }
  }
  const slen = Math.hypot(sx, sy);
  if (slen < 1e-6) return { dx: 0, dy: 0 };
  return { dx: sx / slen, dy: sy / slen };
}

function resourceSpawnerFootprintPaddingPx(sp) {
  return resourceSpawnerCoverageRadiusPx(sp) * (1 + RESOURCE_SPAWNER_PULSE_DIAMETER_EXTRA) + 8;
}

/** True if (x,y) lies in map pixel bounds (half-open on max edge to match tile indexing). */
function resourceSpawnerPointInsideMap(map, x, y) {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

/** True if spawner cluster center is far enough from map edges that pulse + footprint is not clipped. */
function resourceSpawnerCenterWithinMapBounds(map, sp) {
  const pad = resourceSpawnerFootprintPaddingPx(sp);
  return sp.cx >= pad && sp.cx <= map.width - pad && sp.cy >= pad && sp.cy <= map.height - pad;
}

function clampResourceSpawnerCenter(cx, cy, sp, chunkBounds, map) {
  const pad = resourceSpawnerFootprintPaddingPx(sp);
  const minX = Math.max(pad, chunkBounds.minX + pad);
  const maxX = Math.min(map.width - pad, chunkBounds.maxX - pad);
  const minY = Math.max(pad, chunkBounds.minY + pad);
  const maxY = Math.min(map.height - pad, chunkBounds.maxY - pad);
  if (minX > maxX || minY > maxY) {
    const minXb = Math.max(pad, chunkBounds.minX);
    const maxXb = Math.min(map.width - pad, chunkBounds.maxX);
    const minYb = Math.max(pad, chunkBounds.minY);
    const maxYb = Math.min(map.height - pad, chunkBounds.maxY);
    if (minXb > maxXb || minYb > maxYb) {
      return {
        cx: Math.min(map.width - pad, Math.max(pad, cx)),
        cy: Math.min(map.height - pad, Math.max(pad, cy))
      };
    }
    return { cx: Math.min(maxXb, Math.max(minXb, cx)), cy: Math.min(maxYb, Math.max(minYb, cy)) };
  }
  return { cx: Math.min(maxX, Math.max(minX, cx)), cy: Math.min(maxY, Math.max(minY, cy)) };
}

/**
 * Slide (cx,cy) away from overlapping hills until placementValid(sp) passes or steps exhausted.
 */
function nudgeResourceSpawnerFromHills(map, sp, chunkBounds, rng, placementValid) {
  const ts = map.tileSize;
  const step = RESOURCE_SPAWNER_HILL_NUDGE_STEP_TILE_FRAC * ts;
  const gap = RESOURCE_SPAWNER_HILL_CLEARANCE_PX;
  for (let iter = 0; iter < RESOURCE_SPAWNER_HILL_NUDGE_MAX_STEPS; iter++) {
    if (placementValid(sp) && !resourceSpawnerOverlapsHillOrRock(map, sp, gap)) return true;
    let { dx, dy } = hillRepulsionUnitForResourceSpawner(map, sp, gap);
    if (dx === 0 && dy === 0 && iter % 12 === 11) {
      const a = rng() * Math.PI * 2;
      dx = Math.cos(a);
      dy = Math.sin(a);
    }
    let nx = sp.cx + dx * step;
    let ny = sp.cy + dy * step;
    let cl = clampResourceSpawnerCenter(nx, ny, sp, chunkBounds, map);
    sp.cx = cl.cx;
    sp.cy = cl.cy;
  }
  return placementValid(sp) && !resourceSpawnerOverlapsHillOrRock(map, sp, gap);
}

function berryResourceSpawnerTerrainFootprintOnlyValid(map, sp, allow) {
  const pts = resourceSpawnerSamplePoints(sp);
  for (let i = 0; i < pts.length; i++) {
    if (!berryResourceSpawnerTerrainOk(map, pts[i].x, pts[i].y, allow)) return false;
  }
  return true;
}

function planktonResourceSpawnerTerrainFootprintOnlyValid(map, sp) {
  const covR = resourceSpawnerCoverageRadiusPx(sp) * (1 + RESOURCE_SPAWNER_PULSE_DIAMETER_EXTRA);
  if (oceanDiskOverlapsLakeTileOrInnerCircle(map, sp.cx, sp.cy, covR)) return false;
  const pts = resourceSpawnerSamplePoints(sp);
  for (let i = 0; i < pts.length; i++) {
    if (!planktonResourceSpawnerTerrainOk(map, pts[i].x, pts[i].y)) return false;
  }
  return true;
}

/**
 * Berry spawner footprint: each point must sit on an allowed base biome (land and/or arctic flags from chunk tile counts).
 */
function landBerrySpawnerTileRowAllowed(ty) {
  return ty <= MAP_TILES_H - 1 - RESOURCE_SPAWNER_BERRY_LAND_EXCLUDE_BOTTOM_TILE_ROWS;
}

function berryResourceSpawnerTerrainOk(map, x, y, allow) {
  if (!resourceSpawnerPointInsideMap(map, x, y)) return false;
  if (resourceSpawnerOnBeachOrArcticBorder(map, x, y)) return false;
  if (pointInVolcanoForHills(map, x, y)) return false;
  if (map.mudPointInRiverWaterZone(x, y)) return false;
  if (pointInTerrainFeatureForHillCoverage(map, x, y)) return false;
  const b = map.getBiome(x, y);
  if (b === BIOMES.LAKE || b === BIOMES.LAVA) return false;
  const base = map.getBaseBiome(x, y);
  if (!((allow.land && base === BIOMES.LAND) || (allow.arctic && base === BIOMES.ARCTIC))) return false;
  if (base === BIOMES.LAND) {
    const ty = Math.floor(y / map.tileSize);
    if (!landBerrySpawnerTileRowAllowed(ty)) return false;
  }
  return true;
}

function berryResourceSpawnerPlacementValid(map, sp, allow) {
  if (!resourceSpawnerCenterWithinMapBounds(map, sp)) return false;
  const pts = resourceSpawnerSamplePoints(sp);
  for (let i = 0; i < pts.length; i++) {
    if (!berryResourceSpawnerTerrainOk(map, pts[i].x, pts[i].y, allow)) return false;
  }
  if (resourceSpawnerFullyCoveredByHillOrRockDisk(map, sp)) return false;
  if (resourceSpawnerOverlapsHillOrRock(map, sp)) return false;
  return true;
}

/** Uniform random point in chunk axis-aligned bounds (world px). */
function randomPointInChunkUniform(rng, bounds) {
  const { minX, maxX, minY, maxY } = bounds;
  return {
    cx: minX + rng() * (maxX - minX),
    cy: minY + rng() * (maxY - minY)
  };
}

/**
 * Berry spawner seed position: usually a random land/arctic tile in the chunk (with jitter) so
 * mixed/coastal chunks are not dominated by ocean area; otherwise uniform in the chunk rect.
 */
function randomBerrySpawnerInitialCenter(map, rng, ch, berryAllow, ts) {
  if (
    (berryAllow.land || berryAllow.arctic) &&
    rng() < RESOURCE_SPAWNER_BERRY_TILE_ANCHOR_BIAS
  ) {
    const wTiles = ch.tx1 - ch.tx0 + 1;
    const hTiles = ch.ty1 - ch.ty0 + 1;
    const jitter = ts * 0.45;
    for (let t = 0; t < 64; t++) {
      const tx = ch.tx0 + Math.floor(rng() * wTiles);
      const ty = ch.ty0 + Math.floor(rng() * hTiles);
      const tb = map.getTileBiome(tx, ty);
      let okTile =
        (berryAllow.land && tb === BIOMES.LAND) || (berryAllow.arctic && tb === BIOMES.ARCTIC);
      if (okTile && tb === BIOMES.LAND && !landBerrySpawnerTileRowAllowed(ty)) okTile = false;
      if (!okTile) continue;
      return {
        cx: (tx + 0.5) * ts + (rng() - 0.5) * jitter,
        cy: (ty + 0.5) * ts + (rng() - 0.5) * jitter
      };
    }
  }
  return randomPointInChunkUniform(rng, ch.bounds);
}

/** Plankton spawner seed: prefer random ocean tiles in the chunk (both ocean columns), like berry spawners on land. */
function randomPlanktonSpawnerInitialCenter(map, rng, ch, ts) {
  if (rng() < RESOURCE_SPAWNER_BERRY_TILE_ANCHOR_BIAS) {
    const wTiles = ch.tx1 - ch.tx0 + 1;
    const hTiles = ch.ty1 - ch.ty0 + 1;
    const jitter = ts * 0.45;
    for (let t = 0; t < 64; t++) {
      const tx = ch.tx0 + Math.floor(rng() * wTiles);
      const ty = ch.ty0 + Math.floor(rng() * hTiles);
      if (map.getTileBiome(tx, ty) !== BIOMES.OCEAN) continue;
      return {
        cx: (tx + 0.5) * ts + (rng() - 0.5) * jitter,
        cy: (ty + 0.5) * ts + (rng() - 0.5) * jitter
      };
    }
  }
  return randomPointInChunkUniform(rng, ch.bounds);
}

function planktonResourceSpawnerTerrainOk(map, x, y) {
  if (!resourceSpawnerPointInsideMap(map, x, y)) return false;
  if (map.getBaseBiome(x, y) !== BIOMES.OCEAN) return false;
  if (resourceSpawnerOnBeachOrArcticBorder(map, x, y)) return false;
  if (pointInVolcanoForHills(map, x, y)) return false;
  if (map.mudPointInRiverWaterZone(x, y)) return false;
  const b = map.getBiome(x, y);
  if (b === BIOMES.LAKE || b === BIOMES.LAVA || b === BIOMES.MUD) return false;
  return true;
}

function planktonResourceSpawnerPlacementValid(map, sp) {
  if (!resourceSpawnerCenterWithinMapBounds(map, sp)) return false;
  const covR = resourceSpawnerCoverageRadiusPx(sp) * (1 + RESOURCE_SPAWNER_PULSE_DIAMETER_EXTRA);
  if (oceanDiskOverlapsLakeTileOrInnerCircle(map, sp.cx, sp.cy, covR)) return false;
  const pts = resourceSpawnerSamplePoints(sp);
  for (let i = 0; i < pts.length; i++) {
    if (!planktonResourceSpawnerTerrainOk(map, pts[i].x, pts[i].y)) return false;
  }
  if (resourceSpawnerFullyCoveredByHillOrRockDisk(map, sp)) return false;
  if (resourceSpawnerOverlapsHillOrRock(map, sp)) return false;
  return true;
}

function resourceSpawnerChunkShouldAttemptSpawn(rng, primaryChance) {
  return rng() < primaryChance;
}

/**
 * Tier index 0..2. One rng() draw; land-dominant chunks favor tiers 1–2, ocean-dominant slightly favor tier 3,
 * arctic (and ties) stay ~uniform.
 */
function resourceSpawnerTierIdxForChunkBiome(rng, dominantBiome) {
  const u = rng();
  if (dominantBiome === 'ocean') {
    if (u < 0.31) return 0;
    if (u < 0.62) return 1;
    return 2;
  }
  if (dominantBiome === 'land') {
    if (u < 0.37) return 0;
    if (u < 0.74) return 1;
    return 2;
  }
  return Math.floor(u * RESOURCE_SPAWNER_CHUNK_TIER_COUNT);
}

/** Tier 1–3 for minimap labels; matches first draw from generateResourceSpawners RNG when tier not set. */
function resourceSpawnerTierForChunkDisplay(ch) {
  if (ch.resourceSpawnerTier != null) return ch.resourceSpawnerTier;
  const r = seededRandom(resourceSpawnerChunkRngSeed(ch.ci, ch.cj));
  return resourceSpawnerTierIdxForChunkBiome(r, ch.dominantBiome) + 1;
}

function generateResourceSpawners(map) {
  const chunks = map.worldChunks.length ? map.worldChunks : buildWorldChunks(map);
  const ts = map.tileSize;
  const berries = [];
  const plankton = [];
  let sumTerrestrial = 0;
  let sumOcean = 0;
  let nBerryChunks = 0;
  let nPlanktonChunks = 0;
  for (let pci = 0; pci < chunks.length; pci++) {
    const pch = chunks[pci];
    const ter = (pch.landTileCount || 0) + (pch.arcticTileCount || 0);
    const oc = pch.oceanTileCount != null ? pch.oceanTileCount : 0;
    if (ter > 0) {
      sumTerrestrial += ter;
      nBerryChunks++;
    }
    if (oc > 0) {
      sumOcean += oc;
      nPlanktonChunks++;
    }
  }
  const planktonSpawnChanceMult =
    nBerryChunks > 0 && nPlanktonChunks > 0 && sumOcean > 0
      ? sumTerrestrial / nBerryChunks / (sumOcean / nPlanktonChunks)
      : 1;
  for (const ch of chunks) {
    const rng = seededRandom(resourceSpawnerChunkRngSeed(ch.ci, ch.cj));
    const tierIdx = resourceSpawnerTierIdxForChunkBiome(rng, ch.dominantBiome);
    ch.resourceSpawnerTier = tierIdx + 1;

    if (chunkFullyCoveredByVolcano(map, ch)) continue;
    const landN = ch.landTileCount || 0;
    const arcticN = ch.arcticTileCount || 0;
    const oceanN = ch.oceanTileCount != null ? ch.oceanTileCount : 0;
    const terrestrialN = landN + arcticN;
    const allowBerry = terrestrialN > 0;
    const allowPlankton = oceanN > 0;

    const spawnerSpawnChance = RESOURCE_SPAWNER_CHUNK_TIER_SPAWN_CHANCES[tierIdx];

    if (allowBerry) {
      if (resourceSpawnerChunkShouldAttemptSpawn(rng, spawnerSpawnChance)) {
        const berryAllow =
          landN > 0 && arcticN > 0
            ? { land: false, arctic: true }
            : { land: landN > 0, arctic: arcticN > 0 };
        let placed = false;
        for (let attempt = 0; attempt < RESOURCE_SPAWNER_BERRY_PLACE_ATTEMPTS && !placed; attempt++) {
          const { cx, cy } = randomBerrySpawnerInitialCenter(map, rng, ch, berryAllow, ts);
          const sp = buildResourceSpawnerLayout(rng, ts, cx, cy);
          const cl0 = clampResourceSpawnerCenter(sp.cx, sp.cy, sp, ch.bounds, map);
          sp.cx = cl0.cx;
          sp.cy = cl0.cy;
          if (!berryResourceSpawnerTerrainFootprintOnlyValid(map, sp, berryAllow)) continue;
          if (
            !nudgeResourceSpawnerFromHills(map, sp, ch.bounds, rng, (s) =>
              berryResourceSpawnerPlacementValid(map, s, berryAllow)
            )
          ) {
            continue;
          }
          berries.push(sp);
          placed = true;
        }
      }
    }

    if (allowPlankton) {
      const planktonChance = Math.min(1, spawnerSpawnChance * planktonSpawnChanceMult);
      if (resourceSpawnerChunkShouldAttemptSpawn(rng, planktonChance)) {
        let placed = false;
        for (let attempt = 0; attempt < RESOURCE_SPAWNER_PLANKTON_PLACE_ATTEMPTS && !placed; attempt++) {
          const { cx, cy } = randomPlanktonSpawnerInitialCenter(map, rng, ch, ts);
          const sp = buildResourceSpawnerLayout(rng, ts, cx, cy);
          const cl0 = clampResourceSpawnerCenter(sp.cx, sp.cy, sp, ch.bounds, map);
          sp.cx = cl0.cx;
          sp.cy = cl0.cy;
          if (!planktonResourceSpawnerTerrainFootprintOnlyValid(map, sp)) continue;
          if (
            !nudgeResourceSpawnerFromHills(map, sp, ch.bounds, rng, (s) =>
              planktonResourceSpawnerPlacementValid(map, s)
            )
          ) {
            continue;
          }
          plankton.push(sp);
          placed = true;
        }
      }
    }
  }
  return { berries, plankton };
}

function generateChunkHills(map) {
  const chunks = buildWorldChunks(map);
  map.worldChunks = chunks;
  const hills = [];
  for (const ch of chunks) {
    const rng = seededRandom(20260811 + ch.ci * 10007 + ch.cj * 17003);
    const { bounds, dominantBiome } = ch;
    if (chunkFullyCoveredByVolcano(map, ch)) continue;

    const strictBody = createChunkHillBodyValidator(bounds, dominantBiome, false);
    const relaxedBody = createChunkHillBodyValidator(bounds, dominantBiome, true);
    const placedClusterAnchors = [];
    for (let k = 0; k < HILL_CLUSTERS_PER_CHUNK; k++) {
      const spec = pickChunkClusterSpec(rng, dominantBiome);
      const clusterMinSepPx = (HILL_CLUSTER_MIN_SEP_TILES + rng() * HILL_CLUSTER_EXTRA_SEP_TILES) * map.tileSize;
      let ok = tryPlaceChunkConfiguredCluster(
        map,
        rng,
        hills,
        bounds,
        dominantBiome,
        strictBody,
        relaxedBody,
        ch.featureCoverage,
        spec,
        placedClusterAnchors,
        clusterMinSepPx
      );
      if (!ok) {
        ok = tryPlaceChunkConfiguredCluster(
          map,
          rng,
          hills,
          bounds,
          dominantBiome,
          strictBody,
          relaxedBody,
          ch.featureCoverage,
          { bumps: 0, loneRockChance: dominantBiome === 'ocean' ? 0.38 : 0.48, bumpRockChance: 0 },
          placedClusterAnchors,
          clusterMinSepPx
        );
      }
    }
  }
  return hills;
}

/**
 * Baked centers (internal px). Uses BAKED_WATER_SPOTS_LAYOUT from water-spots-baked.js when present; else INTERNAL_BAKED_WATER_SPOTS.
 */
function generateWaterSpots(map) {
  const radiusPx = (WATER_SPOT_DIAMETER_TILES / 2) * map.tileSize;
  const ext =
    typeof BAKED_WATER_SPOTS_LAYOUT !== 'undefined' && BAKED_WATER_SPOTS_LAYOUT && BAKED_WATER_SPOTS_LAYOUT.length
      ? BAKED_WATER_SPOTS_LAYOUT
      : null;
  const layout = ext || INTERNAL_BAKED_WATER_SPOTS;
  const spots = [];
  for (let i = 0; i < layout.length; i++) {
    const e = layout[i];
    spots.push({ x: e.x, y: e.y, radius: radiusPx });
  }
  return spots;
}

/** Random per pellet: min diameter [0.6,0.625], max [0.725,0.75] tiles; async phase. */
function assignWaterPelletPulseParams(pel) {
  pel.pulseMinDiamTiles = 0.6 + Math.random() * 0.025;
  pel.pulseMaxDiamTiles = 0.725 + Math.random() * 0.025;
  pel.pulsePhaseRad = Math.random() * Math.PI * 2;
}

/**
 * Per-pellet pulse: `timeSec` = absolute time (s). Each pellet has its own min/max diameter and phase.
 */
function getWaterPelletWorldRadiusPx(tileSize, timeSec, pel) {
  const minD = pel.pulseMinDiamTiles != null ? pel.pulseMinDiamTiles : 0.6125;
  const maxD = pel.pulseMaxDiamTiles != null ? pel.pulseMaxDiamTiles : 0.7375;
  const phase = pel.pulsePhaseRad != null ? pel.pulsePhaseRad : 0;
  const minR = (minD / 2) * tileSize;
  const maxR = (maxD / 2) * tileSize;
  const pulse =
    0.5 + 0.5 * Math.sin(timeSec * Math.PI * 2 * WATER_PELLET_PULSE_HZ + phase - Math.PI / 2);
  return minR + (maxR - minR) * pulse;
}

/** Same pulse law as water pellets (min/max diameters stored on `pel`). */
function getPlanktonWorldRadiusPx(tileSize, timeSec, pel) {
  return getWaterPelletWorldRadiusPx(tileSize, timeSec, pel);
}

function assignPlanktonPelletPulseParams(pel) {
  assignWaterPelletPulseParams(pel);
  if (pel.pulseMaxDiamTiles > 0.75) pel.pulseMaxDiamTiles = 0.75;
}

/**
 * World rect (internal px) expanded from camera; used to limit spawn/regen to on-screen spots.
 */
function getWaterPelletViewBounds(camera, screenW, screenH, marginPx) {
  const scale = camera.scale;
  const halfW = screenW / (2 * scale);
  const halfH = screenH / (2 * scale);
  const m = marginPx != null ? marginPx : 0;
  return {
    left: camera.x - halfW - m,
    right: camera.x + halfW + m,
    top: camera.y - halfH - m,
    bottom: camera.y + halfH + m
  };
}

function waterSpotCenterInViewBounds(ws, vb) {
  return (
    ws.x >= vb.left && ws.x <= vb.right && ws.y >= vb.top && ws.y <= vb.bottom
  );
}

function planktonSpawnerCenterInViewBounds(sp, vb) {
  return sp && sp.cx >= vb.left && sp.cx <= vb.right && sp.cy >= vb.top && sp.cy <= vb.bottom;
}

/**
 * Random angle on the water-spot ring (same base radius + radial jitter as before). Rejects
 * candidates within WATER_PELLET_MIN_ARC_SEP_TILES of any landed pellet (arc on this ring vs
 * same-spot pellets; center distance vs other spots).
 */
function waterPelletRemoveIfInsideHill(map, pel, timeSec, nowMs) {
  if (!map || !pel || !pel.active) return false;
  if (typeof map.isPointNearHillOrRock !== 'function') return false;
  const ts = map.tileSize;
  const r = getWaterPelletWorldRadiusPx(ts, timeSec != null ? timeSec : 0, pel);
  if (!map.isPointNearHillOrRock(pel.x, pel.y, r)) return false;
  pel.active = false;
  const rq = map._waterPelletRegenQueue;
  if (rq) {
    const wasEmpty = rq.length === 0;
    rq.push(pel);
    if (wasEmpty) {
      const t = nowMs != null ? nowMs : performance.now();
      map._waterPelletNextRegenMs = t + WATER_PELLET_REGEN_DELAY_MS;
    }
  }
  return true;
}

function pickWaterPelletRingTarget(map, ws, spotIndex, existingPellets) {
  const ts = map.tileSize;
  const R = ws.radius;
  const rLayout = (WATER_PELLET_LAYOUT_DIAM_TILES / 2) * ts;
  const baseRing = R + rLayout - WATER_PELLET_RING_INSET_PX;
  const minSepPx = WATER_PELLET_MIN_ARC_SEP_TILES * ts;
  function tooCloseCandidate(c) {
    const tx = c.targetX;
    const ty = c.targetY;
    const ang = c.angle;
    const rd = c.ringDist;
    for (let i = 0; i < existingPellets.length; i++) {
      const p = existingPellets[i];
      if (!p.active || !p.landed) continue;
      if (p.spotIndex === spotIndex) {
        const a = Math.atan2(p.targetY - ws.y, p.targetX - ws.x);
        let d = Math.abs(ang - a);
        if (d > Math.PI) d = Math.PI * 2 - d;
        if (d * rd < minSepPx) return true;
      } else if (Math.hypot(tx - p.targetX, ty - p.targetY) < minSepPx) {
        return true;
      }
    }
    return false;
  }
  function generateOnce() {
    const angle = Math.random() * Math.PI * 2;
    const radialExtra = Math.random() * WATER_PELLET_RADIAL_JITTER_MAX_PX;
    const ringDist = baseRing + radialExtra;
    const targetX = ws.x + Math.cos(angle) * ringDist;
    const targetY = ws.y + Math.sin(angle) * ringDist;
    return { targetX, targetY, angle, ringDist };
  }
  let last = null;
  for (let attempt = 0; attempt < WATER_PELLET_MIN_DIST_RETRY_MAX; attempt++) {
    const c = generateOnce();
    if (!tooCloseCandidate(c)) {
      return { targetX: c.targetX, targetY: c.targetY };
    }
    last = c;
  }
  if (last != null) {
    return { targetX: last.targetX, targetY: last.targetY };
  }
  const g = generateOnce();
  return { targetX: g.targetX, targetY: g.targetY };
}

function createWaterPelletObject(map, spotIndex, nowMs) {
  const ws = map.waterSpots[spotIndex];
  const pos = pickWaterPelletRingTarget(map, ws, spotIndex, map.waterSpotPellets);
  const pel = {
    spotIndex,
    targetX: pos.targetX,
    targetY: pos.targetY,
    fromX: ws.x,
    fromY: ws.y,
    x: ws.x,
    y: ws.y,
    spawnStartMs: nowMs,
    landed: false,
    active: true
  };
  assignWaterPelletPulseParams(pel);
  return pel;
}

/**
 * Ring around plankton spawner cluster (uses coverage radius like pond radius + layout tangent).
 */
function pickPlanktonRingTarget(map, sp, spawnerIndex, existingPellets) {
  const ts = map.tileSize;
  const R = resourceSpawnerCoverageRadiusPx(sp);
  const rLayout = (PLANKTON_PELLET_LAYOUT_DIAM_TILES / 2) * ts;
  const baseRing = R + rLayout - PLANKTON_PELLET_RING_INSET_PX;
  const minSepPx = PLANKTON_PELLET_MIN_ARC_SEP_TILES * ts;
  const cx = sp.cx;
  const cy = sp.cy;
  function tooCloseCandidate(c) {
    const tx = c.targetX;
    const ty = c.targetY;
    const ang = c.angle;
    const rd = c.ringDist;
    for (let i = 0; i < existingPellets.length; i++) {
      const p = existingPellets[i];
      if (!p.active || !p.landed) continue;
      if (p.spawnerIndex === spawnerIndex) {
        const a = Math.atan2(p.targetY - cy, p.targetX - cx);
        let d = Math.abs(ang - a);
        if (d > Math.PI) d = Math.PI * 2 - d;
        if (d * rd < minSepPx) return true;
      } else if (Math.hypot(tx - p.targetX, ty - p.targetY) < minSepPx) {
        return true;
      }
    }
    return false;
  }
  function generateOnce() {
    const angle = Math.random() * Math.PI * 2;
    const radialExtra = Math.random() * PLANKTON_PELLET_RADIAL_JITTER_MAX_PX;
    const ringDist = baseRing + radialExtra;
    const targetX = cx + Math.cos(angle) * ringDist;
    const targetY = cy + Math.sin(angle) * ringDist;
    return { targetX, targetY, angle, ringDist };
  }
  let last = null;
  for (let attempt = 0; attempt < PLANKTON_PELLET_MIN_DIST_RETRY_MAX; attempt++) {
    const c = generateOnce();
    if (!tooCloseCandidate(c)) {
      return { targetX: c.targetX, targetY: c.targetY };
    }
    last = c;
  }
  if (last != null) {
    return { targetX: last.targetX, targetY: last.targetY };
  }
  const g = generateOnce();
  return { targetX: g.targetX, targetY: g.targetY };
}

function createPlanktonPelletObject(map, spawnerIndex, nowMs) {
  const sp = map.planktonSpawners[spawnerIndex];
  const pos = pickPlanktonRingTarget(map, sp, spawnerIndex, map.planktonSpawnerPellets);
  const pel = {
    spawnerIndex,
    targetX: pos.targetX,
    targetY: pos.targetY,
    fromX: sp.cx,
    fromY: sp.cy,
    x: sp.cx,
    y: sp.cy,
    spawnStartMs: nowMs,
    landed: false,
    active: true,
    drawAngleRad: Math.random() * Math.PI * 2
  };
  assignPlanktonPelletPulseParams(pel);
  return pel;
}

function countPelletsForSpot(pellets, spotIndex) {
  let n = 0;
  for (let i = 0; i < pellets.length; i++) {
    if (pellets[i].spotIndex === spotIndex) n++;
  }
  return n;
}

function countPlanktonForSpawner(pellets, spawnerIndex) {
  let n = 0;
  for (let i = 0; i < pellets.length; i++) {
    if (pellets[i].spawnerIndex === spawnerIndex) n++;
  }
  return n;
}

/**
 * Hills placed from a one-time extraction of minimap green dots (#08992f) on the reference PNG.
 * Data: js/hills-minimap-layout.js (var HILLS_FROM_MINIMAP_LAYOUT). Sizes and "big" flag from blob area; bumps from biome + big/small rules.
 */
function hillsFromMinimapReferenceLayout(map) {
  const ts = map.tileSize;
  const hills = [];
  const layout = typeof HILLS_FROM_MINIMAP_LAYOUT !== 'undefined' ? HILLS_FROM_MINIMAP_LAYOUT : [];
  for (let i = 0; i < layout.length; i++) {
    const e = layout[i];
    const rng = seededRandom(88001 + i * 131071);
    const diameterTiles = Math.max(HILL_DIAMETER_TILES_MIN, e.diameterTiles);
    const radius = (diameterTiles * ts) / 2;
    let x = e.x;
    let y = e.y;
    x = Math.max(radius, Math.min(map.width - radius, x));
    y = Math.max(radius, Math.min(map.height - radius, y));
    const hill = { x, y, diameterTiles, radius };
    const tx = Math.floor(x / ts);
    const ty = Math.floor(y / ts);
    if (ty < MAP_CONFIG.arcticRows) hill.chunkBiome = 'arctic';
    else if (tx < MAP_CONFIG.oceanLeftEnd || tx >= MAP_CONFIG.oceanRightStart) {
      hill.chunkBiome = 'ocean';
      hill.ocean = true;
    } else hill.chunkBiome = 'land';

    if (hill.chunkBiome === 'ocean') {
      assignHillBump(hill, rng, diameterTiles, { force: true, ocean: true });
    } else if (e.big) {
      assignHillBump(hill, rng, diameterTiles, { force: true });
    } else if (rng() < HILL_SMALL_SOLO_BUMP_CHANCE) {
      assignHillBump(hill, rng, diameterTiles, { force: true });
    }
    hills.push(hill);
  }
  return hills;
}

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
}

/**
 * Moves a fraction of land/ocean hills into random arctic chunks (same disks; chunkBiome → arctic for color).
 * Failed moves keep the hill at its original spot.
 */
function transferHillsFromLandOceanToArcticChunks(map, hills) {
  const rng = seededRandom(99001 + 888);
  const chunkList = buildWorldChunks(map);
  const arcticChunks = chunkList.filter(
    (ch) => ch.dominantBiome === 'arctic' && ch.featureCoverage <= 0.95
  );
  if (arcticChunks.length === 0) return;

  const donorIdx = [];
  for (let i = 0; i < hills.length; i++) {
    const h = hills[i];
    if (h.chunkBiome === 'land' || h.chunkBiome === 'ocean') donorIdx.push(i);
  }
  if (donorIdx.length === 0) return;

  const nMove = Math.max(
    1,
    Math.min(donorIdx.length, Math.floor(donorIdx.length * 0.12), 40)
  );
  shuffleInPlace(donorIdx, rng);
  const toRemove = donorIdx.slice(0, nMove).sort((a, b) => b - a);

  for (let ri = 0; ri < toRemove.length; ri++) {
    const idx = toRemove[ri];
    const old = hills[idx];
    hills.splice(idx, 1);
    const placed = tryPlaceTransferredHillInArctic(map, hills, old, arcticChunks, rng);
    if (!placed) hills.push(old);
  }
}

function tryPlaceTransferredHillInArctic(map, hills, template, arcticChunks, rng) {
  const ts = map.tileSize;
  const r = template.radius;
  const dt =
    template.diameterTiles != null ? template.diameterTiles : (2 * r) / ts;

  for (let attempt = 0; attempt < 120; attempt++) {
    const ch = arcticChunks[Math.floor(rng() * arcticChunks.length)];
    const bounds = ch.bounds;
    const strictBody = createChunkHillBodyValidator(bounds, 'arctic', false);
    const relaxedBody = createChunkHillBodyValidator(bounds, 'arctic', true);
    const x = bounds.minX + rng() * (bounds.maxX - bounds.minX);
    const y = bounds.minY + rng() * (bounds.maxY - bounds.minY);
    if (!strictBody(map, x, y, r, hills, []) && !relaxedBody(map, x, y, r, hills, [])) continue;

    let bump = null;
    if (template.bump) {
      const dx = template.bump.x - template.x;
      const dy = template.bump.y - template.y;
      const bx = x + dx;
      const by = y + dy;
      const br = template.bump.radius;
      if (!circleHitsVolcanoForHills(map, bx, by, br)) {
        let ok = true;
        for (const h of hills) {
          if (Math.hypot(bx - h.x, by - h.y) < h.radius + br + HILL_GAP_FROM_OTHERS_PX) {
            ok = false;
            break;
          }
          if (h.bump) {
            const dbb = Math.hypot(bx - h.bump.x, by - h.bump.y);
            if (dbb < h.bump.radius + br + HILL_GAP_FROM_OTHERS_PX) {
              ok = false;
              break;
            }
          }
        }
        if (ok) bump = { x: bx, y: by, radius: br };
      }
    }

    const hill = {
      x,
      y,
      diameterTiles: dt,
      radius: r,
      chunkBiome: 'arctic',
      ocean: false
    };
    if (bump) hill.bump = bump;
    hills.push(hill);
    return true;
  }
  return false;
}

/**
 * Ocean hills with a satellite bump: optional thinning via OCEAN_HILL_BUMP_KEEP_FRACTION (1 = keep all).
 */
function reduceOceanHillSatelliteBumps(hills, rng) {
  for (let i = 0; i < hills.length; i++) {
    const h = hills[i];
    if (h.chunkBiome !== 'ocean' || !h.bump) continue;
    if (rng() < OCEAN_HILL_BUMP_KEEP_FRACTION) continue;
    delete h.bump;
  }
}

/** Intersection of two circle boundaries (world px). */
function circleCircleIntersectionPoints(cx0, cy0, r0, cx1, cy1, r1) {
  const dx = cx1 - cx0;
  const dy = cy1 - cy0;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9) return null;
  if (d > r0 + r1 + 1e-6) return null;
  if (d < Math.abs(r0 - r1) - 1e-6) return null;
  const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r0 * r0 - a * a));
  const px = cx0 + (dx * a) / d;
  const py = cy0 + (dy * a) / d;
  const rx = (-dy / d) * h;
  const ry = (dx / d) * h;
  return [
    { x: px + rx, y: py + ry },
    { x: px - rx, y: py - ry }
  ];
}

/** Mid-angle on arc from a1 to a2 when ctx.arc(..., counterclockwise) is `ccw`. Screen coords. */
function arcSweepMidAngleCanvas(a1, a2, ccw) {
  let sweep;
  if (ccw) {
    sweep = a2 - a1;
    while (sweep <= 0) sweep += 2 * Math.PI;
  } else {
    sweep = a2 - a1;
    while (sweep >= 0) sweep -= 2 * Math.PI;
  }
  return a1 + sweep / 2;
}

/**
 * On circle (cx,cy,r), pick canvas arc params from pA to pB whose midpoint lies outside the other disk (ox,oy,or).
 * Returns { start, end, ccw } for ctx.arc.
 */
function pickOuterArcCanvas(cx, cy, r, pA, pB, ox, oy, or) {
  const aA = Math.atan2(pA.y - cy, pA.x - cx);
  const aB = Math.atan2(pB.y - cy, pB.x - cx);
  for (const ccw of [false, true]) {
    const midA = arcSweepMidAngleCanvas(aA, aB, ccw);
    const mx = cx + r * Math.cos(midA);
    const my = cy + r * Math.sin(midA);
    if (Math.hypot(mx - ox, my - oy) >= or - 0.5) {
      return { start: aA, end: aB, ccw };
    }
  }
  return { start: aA, end: aB, ccw: false };
}

/**
 * One closed path tracing the outer boundary of the union of two disks (main + bump). Screen space.
 * Falls back to two separate circles when disjoint or one contains the other.
 */
function appendTwoCircleUnionOuterPath(ctx, sx1, sy1, sr1, sx2, sy2, sr2) {
  const d = Math.hypot(sx2 - sx1, sy2 - sy1);
  const eps = 1e-2;
  if (d >= sr1 + sr2 - eps) {
    ctx.arc(sx1, sy1, sr1, 0, Math.PI * 2);
    ctx.arc(sx2, sy2, sr2, 0, Math.PI * 2);
    return;
  }
  if (d <= Math.abs(sr1 - sr2) + eps) {
    if (sr1 >= sr2) ctx.arc(sx1, sy1, sr1, 0, Math.PI * 2);
    else ctx.arc(sx2, sy2, sr2, 0, Math.PI * 2);
    return;
  }
  const pts = circleCircleIntersectionPoints(sx1, sy1, sr1, sx2, sy2, sr2);
  if (!pts) {
    ctx.arc(sx1, sy1, sr1, 0, Math.PI * 2);
    ctx.arc(sx2, sy2, sr2, 0, Math.PI * 2);
    return;
  }
  const p1 = pts[0];
  const p2 = pts[1];
  const arc1 = pickOuterArcCanvas(sx1, sy1, sr1, p1, p2, sx2, sy2, sr2);
  const arc2 = pickOuterArcCanvas(sx2, sy2, sr2, p2, p1, sx1, sy1, sr1);
  ctx.moveTo(p1.x, p1.y);
  ctx.arc(sx1, sy1, sr1, arc1.start, arc1.end, arc1.ccw);
  ctx.arc(sx2, sy2, sr2, arc2.start, arc2.end, arc2.ccw);
  ctx.closePath();
}

// Baked ocean inner circles: corner on land/ocean boundary + rows/columns, 11 tiles apart
const OCEAN_Y_SHIFT_TILES = 2;
// Match draw: lake_tile rects expand up to 1 tile; ocean inner circles pulse up to 1 + 0.2 * 0.4
const LAKE_TILE_RECT_EXPAND_TILES = 1;
const OCEAN_INNER_CIRCLE_MAX_PULSE = 1 + 0.2 * 0.4;

function pointInWorldRect(px, py, x1, y1, x2, y2) {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return px >= minX && px <= maxX && py >= minY && py <= maxY;
}

function getBakedOceanInnerCircles(ts, landLeft, landRight, arcticBottom, mapHeight, mapWidth) {
  const leftBoundary = MAP_CONFIG.lakeTileLeftTile * ts;
  const rightBoundary = (MAP_CONFIG.lakeTileRightTile + 1) * ts;

  const FREE_CIRCLE_RADIUS_TILES = 5 * Math.SQRT2;
  const circleRadius = FREE_CIRCLE_RADIUS_TILES * ts;
  const CENTER_SPACING = 11 * ts;

  const landTopUserY = MAP_TILES_H - MAP_CONFIG.arcticRows - 1;
  const horizRowUserPy = horizontalOceanRowUserPy(ts);
  const colLeftX = (MAP_CONFIG.lakeTileLeftTile - 4) * ts;
  const colRightX = (MAP_CONFIG.oceanRightStart + 4) * ts;
  const yColStart = (landTopUserY - 16) * ts;
  /** User py += this for every vertical-column inner circle (y-axis stacks at col left/right), including the top one. */
  const verticalColumnYAxisUpPx = ts;

  const circles = [];
  const addLeftCircle = (x, y) => {
    const pos = pixelToInternal(x, y);
    circles.push({
      x: pos.x, y: pos.y, w: circleRadius * 2, h: circleRadius * 2,
      boundaryType: 'left', clipLine: leftBoundary, inOceanDir: 1, keepArctic: true
    });
  };
  const addRightCircle = (x, y) => {
    const pos = pixelToInternal(x, y);
    circles.push({
      x: pos.x, y: pos.y, w: circleRadius * 2, h: circleRadius * 2,
      boundaryType: 'right', clipLine: rightBoundary, inOceanDir: 1, keepArctic: true
    });
  };

  addLeftCircle(colLeftX, horizRowUserPy);
  for (let x = colLeftX - CENTER_SPACING; x + circleRadius > 0; x -= CENTER_SPACING) addLeftCircle(x, horizRowUserPy);
  for (let y = yColStart; y >= -1100; y -= CENTER_SPACING)
    addLeftCircle(colLeftX, y + verticalColumnYAxisUpPx);

  addRightCircle(colRightX, horizRowUserPy);
  for (let x = colRightX + CENTER_SPACING; x - circleRadius < mapWidth; x += CENTER_SPACING) addRightCircle(x, horizRowUserPy);
  for (let y = yColStart; y >= -1100; y -= CENTER_SPACING)
    addRightCircle(colRightX, y + verticalColumnYAxisUpPx);

  return circles;
}

/**
 * Fraction of pellet disk area overlapping the player sprite OBB (pivot-centered, halfW×halfH, rotated by angle).
 * Estimated by uniform-ish grid on unit disk; points in square [-1,1]² filtered to u²+v²≤1.
 */
function waterPelletOverlapFracWithPlayerObb(pelX, pelY, r, pivotX, pivotY, angle, halfW, halfH, gridN) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let inDisk = 0;
  let inBoth = 0;
  for (let ia = 0; ia < gridN; ia++) {
    for (let ib = 0; ib < gridN; ib++) {
      const u = ((ia + 0.5) / gridN) * 2 - 1;
      const v = ((ib + 0.5) / gridN) * 2 - 1;
      if (u * u + v * v > 1) continue;
      inDisk++;
      const wx = pelX + u * r;
      const wy = pelY + v * r;
      const dx = wx - pivotX;
      const dy = wy - pivotY;
      const lx = cos * dx + sin * dy;
      const ly = -sin * dx + cos * dy;
      if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) inBoth++;
    }
  }
  if (inDisk === 0) return 0;
  return inBoth / inDisk;
}

const _berryBushQueryOut = [];
let _berryBushQueryStamp = [];
let _berryBushQueryGen = 1;

function queryBerryBushIndices(map, left, top, right, bottom) {
  const list = map.berryBushes;
  const index = map._berryBushSpatial;
  if (!list || !list.length) {
    _berryBushQueryOut.length = 0;
    return _berryBushQueryOut;
  }
  if (!index) {
    _berryBushQueryOut.length = list.length;
    for (let i = 0; i < list.length; i++) _berryBushQueryOut[i] = i;
    return _berryBushQueryOut;
  }
  if (_berryBushQueryStamp.length < list.length) _berryBushQueryStamp.length = list.length;
  const gen = ++_berryBushQueryGen;
  if (_berryBushQueryGen > 1e9) {
    _berryBushQueryGen = 1;
    _berryBushQueryStamp.fill(0);
  }
  const n = MapPerf.queryPointSpatialIndex(
    index,
    left,
    top,
    right,
    bottom,
    _berryBushQueryOut,
    _berryBushQueryStamp,
    gen
  );
  _berryBushQueryOut.length = n;
  return _berryBushQueryOut;
}

/**
 * Hiding holes. Per chunk: 75% include a big hole, 52% have both sizes, 14% have only a small hole
 * (23% big only, 52% both, 14% small only, 11% none).
 * Outer disk may cover up to 25% forbidden terrain. Centers stay on open ground, clear of hills and other holes.
 */
const HOLE_BIG_ONLY_CHANCE = 0.23;
const HOLE_BOTH_CHANCE = 0.52;
const HOLE_SMALL_ONLY_CHANCE = 0.14;
const HOLE_FORBIDDEN_OVERLAP_MAX = 0.25;
const HOLE_PLACE_ATTEMPTS = 80;
const HOLE_PAIR_GAP_PX = 6;
const HOLE_LAYER_COLORS = ['#a3844a', '#7f6939', '#5c4e2a', '#40371f'];
const HOLE_BIG_DIAMETERS = [2.2, 1.84, 1.5, 1.2];
const HOLE_SMALL_DIAMETERS = [1.3, 0.95, 0.7];
const HOLE_DISK_SAMPLES = [];
(function buildHoleDiskSamples() {
  const n = 7;
  for (let ia = 0; ia < n; ia++) {
    for (let ib = 0; ib < n; ib++) {
      const u = ((ia + 0.5) / n) * 2 - 1;
      const v = ((ib + 0.5) / n) * 2 - 1;
      if (u * u + v * v > 1) continue;
      HOLE_DISK_SAMPLES.push(u, v);
    }
  }
})();

function holePointOnBeach(x, y) {
  const rects = iceExcludeBeachRectsInternal();
  for (let i = 0; i < rects.length; i++) {
    const rect = rects[i];
    if (x >= rect[0] && x <= rect[0] + rect[2] && y >= rect[1] && y <= rect[1] + rect[3]) return true;
  }
  return false;
}

function holePointOnCoastLakeStrip(map, x, y) {
  const ts = map.tileSize;
  const lakeL = MAP_CONFIG.lakeTileLeftTile * ts;
  const lakeR = MAP_CONFIG.lakeTileRightTile * ts;
  const hzTop = horizontalLakeStripTopInternalPx(ts);
  if (y >= map.arcticHeight && x >= lakeL && x <= lakeL + ts * 2) return true;
  if (y >= map.arcticHeight && x >= lakeR - ts && x <= lakeR + ts) return true;
  if (y >= hzTop - ts && y <= hzTop + ts && (x <= lakeL + ts || x >= lakeR)) return true;
  return false;
}

function holePointOnLakeIsland(map, x, y) {
  const r = 3 * map.tileSize + 10;
  const rr = r * r;
  const lakes = map.lakes || [];
  for (let i = 0; i < lakes.length; i++) {
    const lake = lakes[i];
    const islands = lake.islands || (lake.island ? [lake.island] : []);
    for (let j = 0; j < islands.length; j++) {
      const island = islands[j];
      const dx = x - island.x;
      const dy = y - island.y;
      if (dx * dx + dy * dy < rr) return true;
    }
  }
  return false;
}

function holePointOnVolcanoCrater(map, x, y) {
  const r = (VOLCANO_CENTER_STACK_LAYERS[0].dTiles * map.tileSize) / 2;
  const dx = x - map.volcanoCenterX;
  const dy = y - map.volcanoCenterY;
  return dx * dx + dy * dy < r * r;
}

function holePointOnVolcanoDecor(map, x, y) {
  const circles = map.volcanoCircles || [];
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const dx = x - c.x;
    const dy = y - c.y;
    const rad = c.w / 2;
    if (dx * dx + dy * dy < rad * rad) return true;
  }
  const small = map.volcanoSmallCircles || [];
  for (let i = 0; i < small.length; i++) {
    const c = small[i];
    const dx = x - c.x;
    const dy = y - c.y;
    const rad = c.w / 2;
    if (dx * dx + dy * dy < rad * rad) return true;
  }
  return false;
}

/** Lakes, rivers, lava, ice, beaches, lake islands, ocean, volcano crater and lava discs. */
function holePointForbidden(map, x, y) {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return true;
  const base = map.getBaseBiome(x, y);
  if (base !== BIOMES.LAND && base !== BIOMES.ARCTIC) return true;
  if (holePointOnBeach(x, y)) return true;
  if (holePointOnCoastLakeStrip(map, x, y)) return true;
  if (map.mudPointInRiverWaterZone(x, y)) return true;
  if (chunkTileHasIce(map, x, y)) return true;
  if (pointInWaterLakeForHills(map, x, y)) return true;
  if (pointInLavaLakeAreaForHills(map, x, y)) return true;
  if (holePointOnLakeIsland(map, x, y)) return true;
  if (holePointOnVolcanoCrater(map, x, y)) return true;
  if (holePointOnVolcanoDecor(map, x, y)) return true;
  return false;
}

function holeForbiddenAreaFrac(map, x, y, r) {
  const samples = HOLE_DISK_SAMPLES;
  let bad = 0;
  const n = samples.length / 2;
  for (let i = 0; i < samples.length; i += 2) {
    if (holePointForbidden(map, x + samples[i] * r, y + samples[i + 1] * r)) bad++;
  }
  return n > 0 ? bad / n : 1;
}

function holeOverlapsHill(map, x, y, r) {
  const near =
    typeof map._getHillsNearPoint === 'function' ? map._getHillsNearPoint(x, y, r + 700) : map.hills || [];
  for (let i = 0; i < near.length; i++) {
    const hill = near[i];
    const dx = x - hill.x;
    const dy = y - hill.y;
    if (dx * dx + dy * dy < (r + hill.radius) * (r + hill.radius)) return true;
    const bumps = getHillBumps(hill);
    for (let bi = 0; bi < bumps.length; bi++) {
      const b = bumps[bi];
      const bx = x - b.x;
      const by = y - b.y;
      if (bx * bx + by * by < (r + b.radius) * (r + b.radius)) return true;
    }
  }
  return false;
}

function holeOverlapsExisting(holes, x, y, r) {
  for (let i = 0; i < holes.length; i++) {
    const h = holes[i];
    const dx = x - h.x;
    const dy = y - h.y;
    const minSep = r + h.r + HOLE_PAIR_GAP_PX;
    if (dx * dx + dy * dy < minSep * minSep) return true;
  }
  return false;
}

/** Min px of the outer ring left visible around the next circle. They must not touch. */
const HOLE_RING_INSET_PX = 4;
/** Offset from the first circle, in px. Later rings stay inside the previous one. */
const HOLE_BIG_OFFSET_RANGES = [
  [0, 0],
  [2, 2],
  [2.5, 4],
  [3, 5]
];
const HOLE_SMALL_OFFSET_RANGES = [
  [0, 0],
  [2, 3],
  [3, 4]
];

function holeRingOffsets(rng, radii, ranges) {
  const dirs = [0, 1, -1, 1];
  const offs = [0];
  for (let i = 1; i < radii.length; i++) {
    const span = ranges[i][1] - ranges[i][0];
    const want = ranges[i][0] + (span > 0 ? rng() * span : 0);
    const prevPos = dirs[i - 1] * offs[i - 1];
    const sign = dirs[i];
    const maxDist = Math.max(0, radii[i - 1] - radii[i] - HOLE_RING_INSET_PX);
    const hi = sign > 0 ? prevPos + maxDist : -(prevPos - maxDist);
    offs.push(Math.max(0, Math.min(want, hi)));
  }
  return { offs: offs, dirs: dirs };
}

function buildHole(rng, x, y, r, big, ts) {
  const diams = big ? HOLE_BIG_DIAMETERS : HOLE_SMALL_DIAMETERS;
  const angle = rng() * Math.PI * 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const radii = diams.map((d) => (d * ts) / 2);
  const ranges = big ? HOLE_BIG_OFFSET_RANGES : HOLE_SMALL_OFFSET_RANGES;
  const placed = holeRingOffsets(rng, radii, ranges);
  const circles = [];
  for (let i = 0; i < diams.length; i++) {
    const dist = placed.offs[i] * placed.dirs[i];
    circles.push({
      x: x + cos * dist,
      y: y + sin * dist,
      r: radii[i],
      color: HOLE_LAYER_COLORS[i]
    });
  }
  return { x: x, y: y, r: r, big: !!big, circles: circles };
}

function tryPlaceHole(map, rng, bounds, big, holes) {
  const ts = map.tileSize;
  const outerTiles = big ? HOLE_BIG_DIAMETERS[0] : HOLE_SMALL_DIAMETERS[0];
  const r = (outerTiles * ts) / 2;
  const minX = bounds.minX + r;
  const maxX = bounds.maxX - r;
  const minY = bounds.minY + r;
  const maxY = bounds.maxY - r;
  if (maxX <= minX || maxY <= minY) return null;
  for (let attempt = 0; attempt < HOLE_PLACE_ATTEMPTS; attempt++) {
    const x = minX + rng() * (maxX - minX);
    const y = minY + rng() * (maxY - minY);
    if (holePointForbidden(map, x, y)) continue;
    if (holeOverlapsHill(map, x, y, r)) continue;
    if (holeOverlapsExisting(holes, x, y, r)) continue;
    if (holeForbiddenAreaFrac(map, x, y, r) > HOLE_FORBIDDEN_OVERLAP_MAX) continue;
    return buildHole(rng, x, y, r, big, ts);
  }
  return null;
}

function generateMapHoles(map) {
  const chunks = map.worldChunks && map.worldChunks.length ? map.worldChunks : buildWorldChunks(map);
  const holes = [];
  const baseSeed = 44117;
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    const rng = seededRandom(baseSeed + ch.ci * 10007 + ch.cj * 17011);
    const roll = rng();
    let wantBig = false;
    let wantSmall = false;
    if (roll < HOLE_BIG_ONLY_CHANCE) wantBig = true;
    else if (roll < HOLE_BIG_ONLY_CHANCE + HOLE_BOTH_CHANCE) {
      wantBig = true;
      wantSmall = true;
    } else if (roll < HOLE_BIG_ONLY_CHANCE + HOLE_BOTH_CHANCE + HOLE_SMALL_ONLY_CHANCE) {
      wantSmall = true;
    }
    if (!wantBig && !wantSmall) continue;
    if (wantBig) {
      const bigHole = tryPlaceHole(map, rng, ch.bounds, true, holes);
      if (bigHole) holes.push(bigHole);
    }
    if (wantSmall) {
      const smallHole = tryPlaceHole(map, rng, ch.bounds, false, holes);
      if (smallHole) holes.push(smallHole);
    }
  }
  return holes;
}

/** Ocean whirlpools: big-hole footprint, nested blue rings with center oscillation. */
const WHIRLPOOL_CHUNK_SEED = 55291;
const WHIRLPOOL_BIG_CHUNK_CHANCE = HOLE_BIG_ONLY_CHANCE + HOLE_BOTH_CHANCE;
const WHIRLPOOL_LAYER_COLORS = ['#2caac4', '#2d93b0', '#299fb9', '#2a8cab', '#27829e'];
/** Diameters (px at TILE_SIZE): match big hole outer, then −30, −50, −25, −40. */
const WHIRLPOOL_LAYER_DIAMETERS_PX = (function () {
  const ts = typeof TILE_SIZE !== 'undefined' ? TILE_SIZE : 100;
  const d0 = HOLE_BIG_DIAMETERS[0] * ts;
  return [d0, d0 - 30, d0 - 30 - 50, d0 - 30 - 50 - 25, d0 - 30 - 50 - 25 - 40];
})();
/** Oscillation speed (Hz); inner rings faster; rings 4–5 in sync. */
const WHIRLPOOL_OSC_HZ = [0.22, 0.32, 0.48, 0.78, 0.78];
const WHIRLPOOL_OSC_OUTER_MAX_WORLD_PX = 1.35;
const WHIRLPOOL_CONTOUR_COLOR = HILL_OCEAN_ROCK_CONTOUR_COLOR;

function whirlpoolPointForbidden(map, x, y) {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return true;
  if (map.getBaseBiome(x, y) !== BIOMES.OCEAN) return true;
  if (resourceSpawnerOnBeachOrArcticBorder(map, x, y)) return true;
  if (pointInVolcanoForHills(map, x, y)) return true;
  if (map.mudPointInRiverWaterZone(x, y)) return true;
  const b = map.getBiome(x, y);
  if (b === BIOMES.LAKE || b === BIOMES.LAVA || b === BIOMES.MUD) return true;
  return false;
}

function whirlpoolForbiddenAreaFrac(map, x, y, r) {
  const samples = HOLE_DISK_SAMPLES;
  let bad = 0;
  const n = samples.length / 2;
  for (let i = 0; i < samples.length; i += 2) {
    if (whirlpoolPointForbidden(map, x + samples[i] * r, y + samples[i + 1] * r)) bad++;
  }
  return n > 0 ? bad / n : 1;
}

function whirlpoolOverlapsExisting(whirlpools, x, y, r) {
  for (let i = 0; i < whirlpools.length; i++) {
    const w = whirlpools[i];
    const dx = x - w.x;
    const dy = y - w.y;
    const minSep = r + w.r + HOLE_PAIR_GAP_PX;
    if (dx * dx + dy * dy < minSep * minSep) return true;
  }
  return false;
}

function buildWhirlpool(x, y) {
  const circles = [];
  for (let i = 0; i < WHIRLPOOL_LAYER_DIAMETERS_PX.length; i++) {
    circles.push({
      r: WHIRLPOOL_LAYER_DIAMETERS_PX[i] * 0.5,
      color: WHIRLPOOL_LAYER_COLORS[i]
    });
  }
  const r = circles[0].r;
  return { x, y, r, big: true, circles };
}

function tryPlaceWhirlpool(map, rng, bounds, whirlpools) {
  const r = (HOLE_BIG_DIAMETERS[0] * map.tileSize) / 2;
  const minX = bounds.minX + r;
  const maxX = bounds.maxX - r;
  const minY = bounds.minY + r;
  const maxY = bounds.maxY - r;
  if (maxX <= minX || maxY <= minY) return null;
  for (let attempt = 0; attempt < HOLE_PLACE_ATTEMPTS; attempt++) {
    const x = minX + rng() * (maxX - minX);
    const y = minY + rng() * (maxY - minY);
    if (whirlpoolPointForbidden(map, x, y)) continue;
    if (holeOverlapsHill(map, x, y, r)) continue;
    if (whirlpoolOverlapsExisting(whirlpools, x, y, r)) continue;
    if (whirlpoolForbiddenAreaFrac(map, x, y, r) > HOLE_FORBIDDEN_OVERLAP_MAX) continue;
    return buildWhirlpool(x, y);
  }
  return null;
}

function generateMapWhirlpools(map) {
  const chunks = map.worldChunks && map.worldChunks.length ? map.worldChunks : buildWorldChunks(map);
  const whirlpools = [];
  let oceanChunks = 0;
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].dominantBiome === 'ocean') oceanChunks++;
  }
  const allChunks = chunks.length;
  const landArcticChunks = Math.max(1, allChunks - oceanChunks);
  /** Match big-hole attempt rate on land, scaled by land vs ocean chunk counts. */
  const perOceanChunkChance =
    WHIRLPOOL_BIG_CHUNK_CHANCE * Math.min(1.12, landArcticChunks / Math.max(1, oceanChunks));
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    if (ch.dominantBiome !== 'ocean') continue;
    const rng = seededRandom(WHIRLPOOL_CHUNK_SEED + ch.ci * 10007 + ch.cj * 17011);
    if (rng() >= perOceanChunkChance) continue;
    const placed = tryPlaceWhirlpool(map, rng, ch.bounds, whirlpools);
    if (placed) whirlpools.push(placed);
  }
  return whirlpools;
}

function whirlpoolOscScale(wp) {
  if (wp && wp.ringOscScale != null && wp.ringOscScale > 0) return wp.ringOscScale;
  return 1;
}

function whirlpoolMaxRingOffsetWorld(circles, ringIndex, oscScale) {
  if (!circles || ringIndex < 0 || ringIndex >= circles.length) return 0;
  const s = oscScale != null && oscScale > 0 ? oscScale : 1;
  if (ringIndex === 0) return WHIRLPOOL_OSC_OUTER_MAX_WORLD_PX * s;
  const parentR = circles[ringIndex - 1].r;
  const childR = circles[ringIndex].r;
  const gap = parentR - childR - HOLE_RING_INSET_PX * s;
  return Math.max(0.2 * s, gap * 0.22);
}

function whirlpoolRingOffsetWorld(wp, circles, ringIndex, timeSec) {
  const hz = ringIndex >= 3 ? WHIRLPOOL_OSC_HZ[3] : WHIRLPOOL_OSC_HZ[ringIndex];
  const phase = (ringIndex >= 3 ? 0 : ringIndex * 0.85) + wp.x * 0.011 + wp.y * 0.008;
  const theta = timeSec * Math.PI * 2 * hz + phase;
  const amp = whirlpoolMaxRingOffsetWorld(circles, ringIndex, whirlpoolOscScale(wp));
  return { ox: Math.cos(theta) * amp, oy: Math.sin(theta) * amp };
}

/** Same ring layout as buildWhirlpool, uniformly scaled to radiusWorld. */
function buildWhirlpoolForRadius(x, y, radiusWorld) {
  const template = buildWhirlpool(x, y);
  const scale = radiusWorld / template.r;
  const circles = [];
  for (let i = 0; i < template.circles.length; i++) {
    const c = template.circles[i];
    circles.push({ r: c.r * scale, color: c.color });
  }
  return { x, y, r: radiusWorld, circles, ringOscScale: scale };
}

/** Draw one whirlpool instance; options: globalAlpha, drawContour, outerTwoRingAlpha. */
function drawWhirlpoolInstance(ctx, camera, wp, timeSec, options) {
  const opts = options || {};
  const scale = camera.scale;
  const camX = camera.x;
  const camY = camera.y;
  const screenW = ctx.canvas.width;
  const screenH = ctx.canvas.height;
  const t = timeSec != null ? timeSec : 0;
  const globalAlpha = opts.globalAlpha != null ? opts.globalAlpha : 1;
  const drawContour = opts.drawContour === true;
  const outerTwoAlpha = opts.outerTwoRingAlpha != null ? opts.outerTwoRingAlpha : 1;
  const circles = wp.circles;
  if (!circles || !circles.length) return;
  let outerSx = 0;
  let outerSy = 0;
  let outerSr = 0;
  ctx.save();
  for (let ci = 0; ci < circles.length; ci++) {
    const c = circles[ci];
    const wob = whirlpoolRingOffsetWorld(wp, circles, ci, t);
    const cx = wp.x + wob.ox;
    const cy = wp.y + wob.oy;
    const sx = (cx - camX) * scale + screenW / 2;
    const sy = (cy - camY) * scale + screenH / 2;
    const sr = Math.max(0.5, c.r * scale);
    let ringAlpha = globalAlpha;
    if (ci === 0 || ci === 1) ringAlpha *= outerTwoAlpha;
    ctx.globalAlpha = ringAlpha;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = c.color;
    ctx.fill();
    if (ci === 0) {
      outerSx = sx;
      outerSy = sy;
      outerSr = sr;
    }
  }
  if (drawContour && outerSr > 0) {
    ctx.globalAlpha = globalAlpha;
    ctx.beginPath();
    ctx.arc(outerSx, outerSy, outerSr, 0, Math.PI * 2);
    ctx.strokeStyle = WHIRLPOOL_CONTOUR_COLOR;
    ctx.lineWidth =
      typeof mapFeatureContourLineWidthScreenPx === 'function'
        ? mapFeatureContourLineWidthScreenPx(scale, HOLE_CONTOUR_WIDTH_PX, screenW)
        : HOLE_CONTOUR_WIDTH_PX;
    ctx.stroke();
  }
  ctx.restore();
}

/** Whirlpool rings in screen space (cx/cy, radiusScreen px) — for octopus disguise, etc. */
function drawWhirlpoolRingsScreenLocal(ctx, cx, cy, radiusScreen, worldX, worldY, timeSec, options) {
  if (!(radiusScreen > 0) || typeof buildWhirlpoolForRadius !== 'function') return;
  const wx = worldX != null ? worldX : 0;
  const wy = worldY != null ? worldY : 0;
  const wp = buildWhirlpoolForRadius(wx, wy, radiusScreen);
  const circles = wp.circles;
  if (!circles || !circles.length) return;
  const t = timeSec != null ? timeSec : 0;
  const opts = options || {};
  const ringAlpha = opts.globalAlpha != null ? opts.globalAlpha : 1;
  ctx.save();
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * ringAlpha;
  for (let ci = 0; ci < circles.length; ci++) {
    const c = circles[ci];
    const wob = whirlpoolRingOffsetWorld(wp, circles, ci, t);
    const sr = Math.max(0.5, c.r);
    ctx.beginPath();
    ctx.arc(cx + wob.ox, cy + wob.oy, sr, 0, Math.PI * 2);
    ctx.fillStyle = c.color;
    ctx.fill();
  }
  ctx.restore();
}

const TERRAIN_TILE_ATLAS_MAX_SCALE = 0.4;
const TERRAIN_SKIP_TILE_GRID_BELOW_SCALE = 0.35;

class GameMap {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.tileSize = TILE_SIZE;
    this.tilesW = MAP_TILES_W;
    this.tilesH = MAP_TILES_H;
    this.lakes = [];
    this.lavaLakes = [];
    this.fires = [];
    this.volcanoCircles = [];
    this.volcanoSmallCircles = [];
    this.mudPatches = [];
    this.rivers = [];
    this.icePatches = [];
    this.hills = [];
    this.holes = [];
    this.whirlpools = [];
    this.cobwebs = [];
    this.waterSpots = [];
    this.waterSpotPellets = [];
    /** @type {number[]} max pellets per water spot index */
    this._waterPelletSpotMax = [];
    this._waterPelletNextSpawnMs = null;
    /** FIFO: eaten pellets respawn one at a time, WATER_PELLET_REGEN_DELAY_MS apart. */
    this._waterPelletRegenQueue = [];
    this._waterPelletNextRegenMs = null;
    this.planktonSpawnerPellets = [];
    /** @type {number[]} max plankton per plankton spawner index */
    this._planktonPelletSpawnerMax = [];
    this._planktonPelletNextSpawnMs = null;
    this._planktonPelletRegenQueue = [];
    this._planktonPelletNextRegenMs = null;
    this.worldChunks = [];
    this.rocks = [];
    this.berryBushes = [];
    this.trees = [];
    /** Land/arctic berry spawners (single main disk + 4 satellites). */
    this.berrySpawners = [];
    /** Ocean plankton spawners (same shape; placement rules differ). */
    this.planktonSpawners = [];
    this.oceanInnerCircles = [];
    this.islands = [];
    this.beachWidth = 60;
    // World pixel bounds: left ocean 0–7000, land 7100–22900, right ocean 23000–30000 (250×300 tiles)
    this.landLeft = MAP_CONFIG.landStart * TILE_SIZE;
    this.landRight = MAP_CONFIG.landEnd * TILE_SIZE;
    this.arcticHeight = MAP_CONFIG.arcticRows * TILE_SIZE;
    this.volcanoCenterX = 0;
    this.volcanoCenterY = 0;
    this.volcanoRadiusPx = 0;
    this.generate();
  }

  // Get base biome for tile (tx, ty) - y-down: ty 0 = top row
  getTileBiome(tx, ty) {
    if (ty < MAP_CONFIG.arcticRows) return BIOMES.ARCTIC;
    if (tx < MAP_CONFIG.oceanLeftEnd || tx >= MAP_CONFIG.oceanRightStart) return BIOMES.OCEAN;
    return BIOMES.LAND;
  }

  /** Cached biome lookup for hot paths (player movement). */
  getBiomeCached(x, y) {
    const cell = 80;
    const qx = Math.floor(x / cell);
    const qy = Math.floor(y / cell);
    if (qx === this._biomeCacheQx && qy === this._biomeCacheQy) return this._biomeCacheVal;
    this._biomeCacheQx = qx;
    this._biomeCacheQy = qy;
    this._biomeCacheVal = this.getBiome(x, y);
    return this._biomeCacheVal;
  }

  _buildBerryBushSpatialIndex() {
    if (!this.berryBushes || !this.berryBushes.length) {
      this._berryBushSpatial = null;
      return;
    }
    this._berryBushSpatial = MapPerf.buildPointSpatialIndex(
      this.berryBushes,
      MapPerf.BUSH_CELL_PX,
      (b) => b.cx,
      (b) => b.cy,
      this.width,
      this.height
    );
  }

  generate() {
    const ts = this.tileSize;
    const landLeft = MAP_CONFIG.landStart * ts;
    const landRight = MAP_CONFIG.landEnd * ts;
    const arcticBottom = MAP_CONFIG.arcticRows * ts;

    // Use baked lake data (consistent across runs), regenerate only small circles with overlap check
    const bakedLakes = getBakedLakeData(ts, this.width, arcticBottom);
    bakedLakes.forEach((lake, i) => {
      const edgeCircles = computeEdgeCircles(lake, i);
      this.lakes.push({ ...lake, edgeCircles });
    });

    // Ocean inner circles: along boundary with land and arctic
    const bakedOceanCircles = getBakedOceanInnerCircles(ts, landLeft, landRight, arcticBottom, this.height, this.width);
    this.oceanInnerCircles = bakedOceanCircles;

    this.icePatches = generateIcePatches(ts);

    // Lava lakes: on circumference of ring inside volcano center (fixed in MAP_CONFIG, not river midpoint)
    const vci = volcanoCenterInternalPx(ts);
    const volcanoCenterX = vci.x;
    const volcanoCenterY = vci.y;
    const VOLCANO_RADIUS_PX = (VOLCANO_TILE1_DIAMETER_TILES / 2) * ts;
    this.volcanoCenterX = volcanoCenterX;
    this.volcanoCenterY = volcanoCenterY;
    this.volcanoRadiusPx = VOLCANO_RADIUS_PX;
    const r = seededRandom(12345);  // fixed seed: same lava lakes every time
    const lavaLakeCount = 6 + Math.floor(r() * 4);  // 6–9 lava lakes
    // Lava ring radius: 10 tiles reference at 30-tile diameter; scales with VOLCANO_TILE1_DIAMETER_TILES
    const LAVA_RING_RADIUS = 10 * ts * (VOLCANO_TILE1_DIAMETER_TILES / 30);
    for (let i = 0; i < lavaLakeCount; i++) {
      // Lava lake diameter (inner circles scale with this)
      const diameterTiles = 5 + Math.floor(r() * 5);   // 5–9 tiles diameter
      const diameter = diameterTiles * ts;
      const angle = (i / lavaLakeCount) * Math.PI * 2 + (r() - 0.5) * 0.3;
      const x = volcanoCenterX + Math.cos(angle) * LAVA_RING_RADIUS;
      const y = volcanoCenterY + Math.sin(angle) * LAVA_RING_RADIUS;
      // Square for lava_pop corners (centered in lake), scaled for 5–9 tile lakes
      const halfSq = 0.35;  // square half-side = 0.35 * lake radius (tighter for smaller lakes)
      // Diagonal 1 expands when diagonal 2 contracts (π out of phase)
      const spots = [
        { ox: halfSq, oy: halfSq, phase: 0 },       // diagonal 1
        { ox: -halfSq, oy: halfSq, phase: Math.PI }, // diagonal 2 (opposite phase)
        { ox: halfSq, oy: -halfSq, phase: Math.PI }, // diagonal 2
        { ox: -halfSq, oy: -halfSq, phase: 0 }     // diagonal 1
      ];
      // 4 inner circles: larger, near edge so they clearly stick out
      const lakeRadius = diameter / 2;
      const innerDistFromCenter = lakeRadius * 0.7;  // 70% from center, near edge
      const innerCircles = [];
      for (let j = 0; j < 4; j++) {
        const innerDiameter = diameter * (0.52 + r() * 0.18);  // ~52–70% of main lava lake
        const baseAngle = (j / 4) * Math.PI * 2;
        const angleJitter = (r() - 0.5) * 0.2;
        const angle = baseAngle + angleJitter;
        const ix = x + Math.cos(angle) * innerDistFromCenter;
        const iy = y + Math.sin(angle) * innerDistFromCenter;
        innerCircles.push({ x: ix, y: iy, w: innerDiameter, h: innerDiameter });
      }
      const boundaryRadius = lakeRadius + ts * 0.2;  // volcano_tiles1 boundary (~20px margin, scales)
      // Small lava circles: 25px radius, place at 45° between inner circles and further out to avoid overlap
      const edgeCircleCount = Math.floor(r() * 4);  // 0–3 circles
      const edgeAngleOffset = Math.PI / 4 + (r() - 0.5) * 0.3;  // start at 45° (between inner circles)
      const edgeCircleDist = boundaryRadius + 35;  // offset scales with lava lake size
      const edgeCircles = [];
      for (let j = 0; j < edgeCircleCount; j++) {
        const baseAngle = edgeAngleOffset + (j / Math.max(1, edgeCircleCount)) * Math.PI * 2;
        const angleJitter = (r() - 0.5) * 0.4;  // slight spread
        const angle = baseAngle + angleJitter;
        const ex = x + Math.cos(angle) * edgeCircleDist;
        const ey = y + Math.sin(angle) * edgeCircleDist;
        edgeCircles.push({ x: ex, y: ey, w: 50, h: 50 });  // 25px radius = 50px diameter
      }
      this.lavaLakes.push({ x, y, w: diameter, h: diameter, spots, innerCircles, edgeCircles, boundaryRadius });
    }

    // 4 volcano circles: inside volcano_tile inner circumference
    const volcanoTileRadiusBase = VOLCANO_RADIUS_PX * (1484 / 1500);  // inner layer, scaled from 30-tile design
    const distFromCenter = volcanoTileRadiusBase - 2.5 * ts;  // slightly outward ring so larger discs read clearly
    for (let i = 0; i < 4; i++) {
      const diameterTiles = 8 + Math.floor(Math.random() * 3);   // 8–10 tiles diameter
      const diameter = diameterTiles * ts;
      const baseAngle = (i / 4) * Math.PI * 2;
      const angleJitter = (Math.random() - 0.5) * 0.2;  // ±~6° variation
      const angle = baseAngle + angleJitter;
      const x = volcanoCenterX + Math.cos(angle) * distFromCenter;
      const y = volcanoCenterY + Math.sin(angle) * distFromCenter;
      this.volcanoCircles.push({ x, y, w: diameter, h: diameter });
    }

    // Small circles: 1/4 tile (25 px) diameter, 30 px outside volcano_tile1
    const smallCircleRadius = ts / 4;  // 25 px = 1/4 tile
    const smallCircleDiameter = smallCircleRadius * 2;
    const smallCircleDist = VOLCANO_RADIUS_PX + 30;  // 30 px outside volcano_tile1
    const smallCircleCount = 2 + Math.floor(Math.random() * 2);  // 2–3 circles
    const angleOffset = Math.PI / 4;  // 45° offset so small circles sit between the 4 big circles
    for (let i = 0; i < smallCircleCount; i++) {
      const baseAngle = angleOffset + (i / smallCircleCount) * Math.PI * 2;
      const angleJitter = (Math.random() - 0.5) * 0.3;  // variation in spacing
      const angle = baseAngle + angleJitter;
      const x = volcanoCenterX + Math.cos(angle) * smallCircleDist;
      const y = volcanoCenterY + Math.sin(angle) * smallCircleDist;
      this.volcanoSmallCircles.push({ x, y, w: smallCircleDiameter, h: smallCircleDiameter });
    }

    this.mudPatches = generateMudPatches(this);
    let hillsFromCache = false;
    const bakedHills = tryLoadBakedHills(this);
    if (bakedHills && bakedHills.length) {
      this.hills = bakedHills;
      hillsFromCache = true;
    } else {
      this.hills = generateChunkHills(this);
      trySaveHillsToCache(this, this.hills);
    }
    applyHillRockDiameterBoost(this);
    for (let hi = 0; hi < this.hills.length; hi++) {
      this.assignHillBiomeAtGeneration(this.hills[hi]);
    }
    if (!this.worldChunks.length) {
      this.worldChunks = buildWorldChunks(this);
    }
    this.waterSpots = generateWaterSpots(this);
    this._oceanContourGroups = buildOceanContourGroups(this);
    this._landRockContourGroups = buildLandRockContourGroups(this);
    this._buildHillSpatialIndex();
    initFireLaunchState(this);
    this.berryBushes = generateChunkBushes(this);
    this._buildBerryBushSpatialIndex();
    if (TileTextures.loaded) {
      this._tileAtlas = MapPerf.buildTileAtlas(this);
    }
    if (hillsFromCache) {
      const cachedSpawners = tryLoadResourceSpawnersFromCache(this);
      if (cachedSpawners) {
        this.berrySpawners = cachedSpawners.berries;
        this.planktonSpawners = cachedSpawners.plankton;
      } else {
        const resourceSp = generateResourceSpawners(this);
        this.berrySpawners = resourceSp.berries;
        this.planktonSpawners = resourceSp.plankton;
        trySaveResourceSpawnersToCache(this, this.berrySpawners, this.planktonSpawners);
      }
    } else {
      const resourceSp = generateResourceSpawners(this);
      this.berrySpawners = resourceSp.berries;
      this.planktonSpawners = resourceSp.plankton;
      trySaveResourceSpawnersToCache(this, this.berrySpawners, this.planktonSpawners);
    }
    this.planktonSpawnerPellets = [];
    this._buildBerryPlanktonSpawnerSpatialIndex();
    this.holes = generateMapHoles(this);
    this.whirlpools = generateMapWhirlpools(this);
    if (typeof FoodSystem !== 'undefined') FoodSystem.init(this);
    if (typeof SnailSystem !== 'undefined') SnailSystem.init(this);
  }

  /**
   * Full biome resolution (mud/lakes vs chunk) — run once per hill after placement only.
   * After generate(), use getHillBiome() which only reads hill.biome (no lake/mud/volcano scans).
   */
  assignHillBiomeAtGeneration(hill) {
    let b;
    if (hill.chunkBiome === 'arctic') b = BIOMES.ARCTIC;
    else if (hill.chunkBiome === 'ocean') b = BIOMES.OCEAN;
    else if (hill.chunkBiome === 'land') {
      b = BIOMES.LAND;
      for (const mud of this.mudPatches) {
        if (Math.hypot(hill.x - mud.x, hill.y - mud.y) < mud.radius + hill.radius) {
          b = BIOMES.MUD;
          break;
        }
      }
    } else if (hill.y < this.arcticHeight) b = BIOMES.ARCTIC;
    else {
      b = BIOMES.LAND;
      for (const lake of this.lakes) {
        if (Math.hypot(hill.x - lake.x, hill.y - lake.y) < lake.radius + hill.radius) {
          b = lake.isArctic ? BIOMES.ARCTIC : BIOMES.LAND;
          break;
        }
      }
      if (b === BIOMES.LAND) {
        for (const mud of this.mudPatches) {
          if (Math.hypot(hill.x - mud.x, hill.y - mud.y) < mud.radius + hill.radius) {
            b = BIOMES.MUD;
            break;
          }
        }
      }
      if (b === BIOMES.LAND && (hill.x < this.landLeft || hill.x > this.landRight)) b = BIOMES.OCEAN;
    }
    hill.biome = b;
  }

  getBaseBiome(x, y) {
    const tx = Math.floor(x / this.tileSize);
    const ty = Math.floor(y / this.tileSize);
    return this.getTileBiome(tx, ty);
  }

  getBiome(x, y) {
    for (const lake of this.lakes) {
      const dist = Math.hypot(x - lake.x, y - lake.y);
      if (dist < lake.radius) return BIOMES.LAKE;
      if (lake.innerCircles) {
        for (const c of lake.innerCircles) {
          if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return BIOMES.LAKE;
        }
      }
      if (lake.edgeCircles) {
        for (const c of lake.edgeCircles) {
          if (Math.hypot(x - c.x, y - c.y) < 25) return BIOMES.LAKE;
        }
      }
    }
    for (const lake of this.lavaLakes) {
      const mainR = lake.boundaryRadius ?? (lake.w / 2 + this.tileSize * 0.2);
      if (Math.hypot(x - lake.x, y - lake.y) < mainR) return BIOMES.LAVA;
      if (lake.innerCircles) {
        for (const c of lake.innerCircles) {
          if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return BIOMES.LAVA;
        }
      }
      if (lake.edgeCircles) {
        for (const c of lake.edgeCircles) {
          if (Math.hypot(x - c.x, y - c.y) < 25) return BIOMES.LAVA;
        }
      }
    }
    for (const mud of this.mudPatches) {
      if (Math.hypot(x - mud.x, y - mud.y) < mud.radius) return BIOMES.MUD;
      if (mud.innerCircles) {
        for (const c of mud.innerCircles) {
          if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return BIOMES.MUD;
        }
      }
      if (mud.edgeCircles) {
        for (const c of mud.edgeCircles) {
          if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return BIOMES.MUD;
        }
      }
    }
    const waterSpots = this.waterSpots;
    if (waterSpots && waterSpots.length) {
      for (let i = 0; i < waterSpots.length; i++) {
        const ws = waterSpots[i];
        if (Math.hypot(x - ws.x, y - ws.y) < ws.radius) return BIOMES.LAKE;
      }
    }
    return this.getBaseBiome(x, y);
  }

  getHillBiome(hill) {
    return hill.biome;
  }

  /** Uniform grid of hill references by center cell — speeds collision and draw (avoids O(n²) ocean strokes). */
  _buildHillSpatialIndex() {
    const CELL = 1000;
    const cols = Math.max(1, Math.ceil(this.width / CELL));
    const rows = Math.max(1, Math.ceil(this.height / CELL));
    const grid = new Array(cols * rows);
    for (let i = 0; i < grid.length; i++) grid[i] = [];
    for (const hill of this.hills) {
      const bumps = getHillBumps(hill);
      let minX = hill.x - hill.radius;
      let maxX = hill.x + hill.radius;
      let minY = hill.y - hill.radius;
      let maxY = hill.y + hill.radius;
      for (let bi = 0; bi < bumps.length; bi++) {
        const b = bumps[bi];
        minX = Math.min(minX, b.x - b.radius);
        maxX = Math.max(maxX, b.x + b.radius);
        minY = Math.min(minY, b.y - b.radius);
        maxY = Math.max(maxY, b.y + b.radius);
      }
      hill._viewBounds = { minX, maxX, minY, maxY };
      const ix = Math.min(cols - 1, Math.max(0, Math.floor(hill.x / CELL)));
      const iy = Math.min(rows - 1, Math.max(0, Math.floor(hill.y / CELL)));
      grid[ix + iy * cols].push(hill);
    }
    this._hillCell = CELL;
    this._hillGridCols = cols;
    this._hillGridRows = rows;
    this._hillGrid = grid;
  }

  /** Hills in buckets overlapping a world-space rectangle (expanded by one cell for large radii). */
  _getHillsForViewport(left, top, right, bottom) {
    const CELL = this._hillCell;
    const cols = this._hillGridCols;
    const rows = this._hillGridRows;
    const grid = this._hillGrid;
    if (!grid || !CELL) return this.hills;
    const ix0 = Math.max(0, Math.floor(left / CELL) - 1);
    const ix1 = Math.min(cols - 1, Math.floor(right / CELL) + 1);
    const iy0 = Math.max(0, Math.floor(top / CELL) - 1);
    const iy1 = Math.min(rows - 1, Math.floor(bottom / CELL) + 1);
    const out = [];
    const seen = new Set();
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const bucket = grid[ix + iy * cols];
        for (let k = 0; k < bucket.length; k++) {
          const hill = bucket[k];
          if (seen.has(hill)) continue;
          seen.add(hill);
          const vb = hill._viewBounds;
          if (vb && (vb.maxX < left || vb.minX > right || vb.maxY < top || vb.minY > bottom)) continue;
          out.push(hill);
        }
      }
    }
    return out;
  }

  /** Hills whose bucket overlaps a square around (x,y) — for collision and stroke clipping. */
  _getHillsNearPoint(x, y, radiusPx) {
    const CELL = this._hillCell;
    const cols = this._hillGridCols;
    const rows = this._hillGridRows;
    const grid = this._hillGrid;
    if (!grid || !CELL) return this.hills;
    const ix0 = Math.max(0, Math.floor((x - radiusPx) / CELL));
    const ix1 = Math.min(cols - 1, Math.floor((x + radiusPx) / CELL));
    const iy0 = Math.max(0, Math.floor((y - radiusPx) / CELL));
    const iy1 = Math.min(rows - 1, Math.floor((y + radiusPx) / CELL));
    const out = [];
    const seen = new Set();
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const bucket = grid[ix + iy * cols];
        for (let k = 0; k < bucket.length; k++) {
          const hill = bucket[k];
          if (seen.has(hill)) continue;
          seen.add(hill);
          out.push(hill);
        }
      }
    }
    return out;
  }

  /** Spatial index for berry/plankton spawners — avoids scanning every spawner each draw / hill obstacle build. */
  _buildCircleListSpatialIndex(list, getX, getY, getRadiusPx) {
    if (!list || !list.length) {
      list._spatial = null;
      return;
    }
    const CELL = this._hillCell || 1000;
    const cols = Math.max(1, Math.ceil(this.width / CELL));
    const rows = Math.max(1, Math.ceil(this.height / CELL));
    const grid = new Array(cols * rows);
    for (let i = 0; i < grid.length; i++) grid[i] = [];
    for (let si = 0; si < list.length; si++) {
      const item = list[si];
      const cx = getX(item);
      const cy = getY(item);
      const cullR = getRadiusPx(item);
      const ix0 = Math.max(0, Math.floor((cx - cullR) / CELL));
      const ix1 = Math.min(cols - 1, Math.floor((cx + cullR) / CELL));
      const iy0 = Math.max(0, Math.floor((cy - cullR) / CELL));
      const iy1 = Math.min(rows - 1, Math.floor((cy + cullR) / CELL));
      for (let iy = iy0; iy <= iy1; iy++) {
        for (let ix = ix0; ix <= ix1; ix++) {
          grid[ix + iy * cols].push(si);
        }
      }
    }
    list._spatial = { CELL, cols, rows, grid };
  }

  _buildBerryPlanktonSpawnerSpatialIndex() {
    const cullR = (sp) => resourceSpawnerCoverageRadiusPx(sp) * (1 + RESOURCE_SPAWNER_PULSE_DIAMETER_EXTRA);
    this._buildCircleListSpatialIndex(
      this.berrySpawners,
      (sp) => sp.cx,
      (sp) => sp.cy,
      cullR
    );
    this._buildCircleListSpatialIndex(
      this.planktonSpawners,
      (sp) => sp.cx,
      (sp) => sp.cy,
      cullR
    );
  }

  /** Spawners whose footprint may intersect a world rectangle (uses spatial buckets when built). */
  _getCircleListForViewport(list, left, top, right, bottom, getCullRadiusPx) {
    if (!list || !list.length) return list;
    const meta = list._spatial;
    if (!meta) return list;
    const { CELL, cols, rows, grid } = meta;
    const ix0 = Math.max(0, Math.floor(left / CELL) - 1);
    const ix1 = Math.min(cols - 1, Math.floor(right / CELL) + 1);
    const iy0 = Math.max(0, Math.floor(top / CELL) - 1);
    const iy1 = Math.min(rows - 1, Math.floor(bottom / CELL) + 1);
    const out = [];
    const seen = new Set();
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const bucket = grid[ix + iy * cols];
        for (let k = 0; k < bucket.length; k++) {
          const si = bucket[k];
          if (seen.has(si)) continue;
          seen.add(si);
          const sp = list[si];
          const cullR = getCullRadiusPx(sp);
          if (
            sp.cx + cullR < left ||
            sp.cx - cullR > right ||
            sp.cy + cullR < top ||
            sp.cy - cullR > bottom
          ) {
            continue;
          }
          out.push(sp);
        }
      }
    }
    return out;
  }

  isWater(x, y) {
    const b = this.getBiome(x, y);
    return b === BIOMES.OCEAN || b === BIOMES.LAKE || b === BIOMES.RIVER;
  }

  /**
   * 1-tile-wide lake_tile strips at ocean/land/arctic boundaries (max expansion, same geometry as draw).
   */
  isInLakeTileRectWorld(x, y) {
    const ts = this.tileSize;
    const OCEAN_Y_SHIFT = OCEAN_Y_SHIFT_TILES * ts;
    const arcticBoundary = this.arcticHeight + 2 * ts - OCEAN_Y_SHIFT;
    const RECT_PX = ts;
    const rectExpandPx = LAKE_TILE_RECT_EXPAND_TILES * ts;
    const lakeTileLeftX = MAP_CONFIG.lakeTileLeftTile * ts;
    const lakeTileRightX = MAP_CONFIG.lakeTileRightTile * ts;
    const hzTop = horizontalLakeStripTopInternalPx(ts);
    if (pointInWorldRect(x, y, lakeTileLeftX, arcticBoundary, lakeTileLeftX + RECT_PX + rectExpandPx, this.height)) return true;
    if (pointInWorldRect(x, y, lakeTileRightX - rectExpandPx, arcticBoundary, lakeTileRightX + RECT_PX, this.height)) return true;
    if (pointInWorldRect(x, y, 0, hzTop - rectExpandPx, lakeTileLeftX + RECT_PX, hzTop + RECT_PX)) return true;
    if (pointInWorldRect(x, y, lakeTileRightX, hzTop - rectExpandPx, this.width, hzTop + RECT_PX)) return true;
    return false;
  }

  /** Baked ocean inner circles (lake_tile), max pulsation radius — matches visible water on land/ocean edge. */
  isInOceanInnerCircleLakeTile(x, y) {
    for (const circle of this.oceanInnerCircles) {
      if (circle.boundaryType == null || circle.clipLine == null) continue;
      const r = (circle.w / 2) * OCEAN_INNER_CIRCLE_MAX_PULSE;
      if (Math.hypot(x - circle.x, y - circle.y) < r) return true;
    }
    return false;
  }

  // True if player is in water/lava main area (main circle or inner circles) – NOT small edge circles (no speed penalty there)
  // Only slow in rivers, lakes, lava, ocean inner circles. Land/arctic tiles not covered by ocean inner circles = normal speed.
  _waterOrLavaMainArea(x, y, inRiverFn) {
    const ts = this.tileSize;
    if (inRiverFn.call(this, x, y)) return true;
    if (this.isInLakeTileRectWorld(x, y)) return true;
    if (this.isInOceanInnerCircleLakeTile(x, y)) return true;
    const leftBoundary = MAP_CONFIG.lakeTileLeftTile * ts;
    const rightBoundary = (MAP_CONFIG.lakeTileRightTile + 1) * ts;
    if (this.getBaseBiome(x, y) === BIOMES.OCEAN) {
      const OCEAN_Y_SHIFT = OCEAN_Y_SHIFT_TILES * ts;
      const arcticBoundary = this.arcticHeight + 2 * ts - OCEAN_Y_SHIFT;
      const RECT_PX = ts;
      const pastLeft = x >= leftBoundary && x < leftBoundary + RECT_PX && y >= arcticBoundary;
      const pastRight = x >= rightBoundary - RECT_PX && x < rightBoundary && y >= arcticBoundary;
      const pastArctic = y >= this.arcticHeight && y < arcticBoundary && (x < leftBoundary || x >= rightBoundary);
      if (pastLeft || pastRight || pastArctic) {
        for (const circle of this.oceanInnerCircles) {
          if (Math.hypot(x - circle.x, y - circle.y) < circle.w / 2) return true;
        }
        return false;
      }
      return true;
    }
    for (const lake of this.lakes) {
      if (Math.hypot(x - lake.x, y - lake.y) < lake.radius) return true;
      if (lake.innerCircles) {
        for (const c of lake.innerCircles) {
          if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
        }
      }
    }
    for (const lake of this.lavaLakes) {
      const mainR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
      if (Math.hypot(x - lake.x, y - lake.y) < mainR) return true;
      if (lake.innerCircles) {
        for (const c of lake.innerCircles) {
          if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
        }
      }
    }
    return false;
  }

  isInWaterOrLavaMainArea(x, y) {
    return this._waterOrLavaMainArea(x, y, this.isInRiver);
  }

  /** Small lake_tile puddles — same movement slowdown as open water when standing inside the circle. */
  isInWaterSpot(x, y) {
    const spots = this.waterSpots;
    if (!spots || !spots.length) return false;
    for (let i = 0; i < spots.length; i++) {
      const ws = spots[i];
      const dx = x - ws.x;
      const dy = y - ws.y;
      if (dx * dx + dy * dy <= ws.radius * ws.radius) return true;
    }
    return false;
  }

  /** Water/lava/ocean/lake strips for mud placement (uses river geometry when textures are not loaded yet). */
  isMudPlacementBlocked(x, y) {
    return this._waterOrLavaMainArea(x, y, this.mudPointInRiverWaterZone);
  }

  /**
   * Map world position to river texture local coords, or null if outside river bands.
   * Uses the same segment layout as draw (upper: left→right, lower: right→left).
   */
  _getRiverPixelAtWorld(x, y) {
    const ts = this.tileSize;
    const RIVER_IMG_H = MAP_CONFIG.riverImgH;
    const RIVER_IMG_W = MAP_CONFIG.riverImgW;
    const UPPER_TY = this.tilesH - 1 - MAP_CONFIG.upperRiverOffset - RIVER_TY_SHIFT;
    const LOWER_TY = this.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + RIVER_TY_SHIFT;
    const rc = riverClipBoundsPx(ts);
    const upperRiverClipLeft = rc.upperLeft;
    const upperRiverClipRight = rc.upperRight;
    const lowerRiverClipLeft = rc.lowerLeft;
    const lowerRiverClipRight = rc.lowerRight;
    const riverYUpper = UPPER_TY * ts;
    const riverYLower = LOWER_TY * ts;

    if (y >= riverYUpper && y <= riverYUpper + RIVER_IMG_H && x >= upperRiverClipLeft && x <= upperRiverClipRight) {
      const iy = y - riverYUpper;
      const nUpper = Math.ceil((upperRiverClipRight - upperRiverClipLeft) / (RIVER_IMG_W - RIVER_OVERLAP));
      for (let i = 0; i < nUpper; i++) {
        const rx = upperRiverClipLeft + i * (RIVER_IMG_W - RIVER_OVERLAP);
        if (x >= rx && x < rx + RIVER_IMG_W) {
          return { img: TileTextures.upperRiver, ix: x - rx, iy };
        }
      }
    }
    if (y >= riverYLower && y <= riverYLower + RIVER_IMG_H && x >= lowerRiverClipLeft && x <= lowerRiverClipRight) {
      const iy = y - riverYLower;
      const nLower = Math.ceil((lowerRiverClipRight - lowerRiverClipLeft) / (RIVER_IMG_W - RIVER_OVERLAP));
      for (let i = 0; i < nLower; i++) {
        const lowerRiverX = lowerRiverClipRight - (i + 1) * RIVER_IMG_W + i * RIVER_OVERLAP;
        if (x >= lowerRiverX && x < lowerRiverX + RIVER_IMG_W) {
          return { img: TileTextures.lowerRiver, ix: x - lowerRiverX, iy };
        }
      }
    }
    return null;
  }

  /** In river water (blue pixels of upper_river / lower_river), not banks inside the band bbox. */
  isInRiver(x, y) {
    const p = this._getRiverPixelAtWorld(x, y);
    if (!p || !p.img) return false;
    return sampleRiverIsBlue(p.img, p.ix, p.iy);
  }

  /**
   * River water for mud placement: blue pixels when textures are loaded; otherwise conservative inner channel
   * of the river segment (map.generate runs before river images finish loading, so isInRiver alone misses water).
   */
  mudPointInRiverWaterZone(x, y) {
    const p = this._getRiverPixelAtWorld(x, y);
    if (!p) return false;
    const img = p.img;
    if (img && img.complete && img.naturalWidth > 0) return sampleRiverIsBlue(img, p.ix, p.iy);
    const W = MAP_CONFIG.riverImgW;
    const H = MAP_CONFIG.riverImgH;
    const ix = Math.max(0, Math.min(W - 1, p.ix));
    const iy = Math.max(0, Math.min(H - 1, p.iy));
    const left = W * 0.14;
    const right = W * 0.86;
    const top = H * 0.05;
    const bot = H * 0.95;
    return ix >= left && ix <= right && iy >= top && iy <= bot;
  }

  // River current: upper pushes right, lower pushes left. Stronger when not dashing.
  getRiverCurrent(x, y, isDashing = false) {
    if (this.getBiome(x, y) === BIOMES.LAKE) return { vx: 0, vy: 0 };
    if (!this.isInRiver(x, y)) return { vx: 0, vy: 0 };
    if (this.isPointOnHillOrRock(x, y, true)) return { vx: 0, vy: 0 };
    const ts = this.tileSize;
    const RIVER_IMG_H = MAP_CONFIG.riverImgH;
    const UPPER_TY = this.tilesH - 1 - MAP_CONFIG.upperRiverOffset - RIVER_TY_SHIFT;
    const LOWER_TY = this.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + RIVER_TY_SHIFT;
    const CURRENT_SPEED = ts * (isDashing ? 0.55 : 1.7);
    const riverYUpper = UPPER_TY * ts;
    const riverYLower = LOWER_TY * ts;
    if (y >= riverYUpper && y <= riverYUpper + RIVER_IMG_H) return { vx: CURRENT_SPEED, vy: 0 };
    if (y >= riverYLower && y <= riverYLower + RIVER_IMG_H) return { vx: -CURRENT_SPEED, vy: 0 };
    return { vx: 0, vy: 0 };
  }

  isLava(x, y) {
    return this.getBiome(x, y) === BIOMES.LAVA;
  }

  getOverlappingFire(x, y, playerR) {
    const fires = this.fires;
    if (!fires || !fires.length) return null;
    const extra = playerR > 0 ? playerR : 0;
    const nowMs = performance.now();
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      if (!f || !f.active || !f.landed) continue;
      const dx = x - f.x;
      const dy = y - f.y;
      const rr = fireCurrentRadiusPx(f, nowMs) + extra;
      if (dx * dx + dy * dy <= rr * rr) return f;
    }
    return null;
  }

  removeFire(fire) {
    if (!fire) return false;
    fire.active = false;
    const fires = this.fires;
    if (!fires || !fires.length) return true;
    const idx = fires.indexOf(fire);
    if (idx >= 0) fires.splice(idx, 1);
    return true;
  }

  updateFires(nowMs, viewBounds) {
    if (!this.fires) this.fires = [];
    const fires = this.fires;
    const now = nowMs != null ? nowMs : performance.now();
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i];
      if (!f || !f.active) {
        fires.splice(i, 1);
        continue;
      }
      if (f.phase === 'flight') {
        const dt = Math.min(0.05, Math.max(0, (now - (f._lastMs != null ? f._lastMs : now)) / 1000));
        f._lastMs = now;
        const travelPx = f._travelPx > 0 ? f._travelPx : Math.hypot(f.targetX - f.fromX, f.targetY - f.fromY);
        const cruise = f._cruiseSpeed > 0 ? f._cruiseSpeed : travelPx / Math.max(0.08, FIRE_LAUNCH_FLIGHT_MS / 1000);
        if (f._speed == null) f._speed = cruise * 0.55;
        if (f._dist == null) f._dist = 0;
        if (f._dirX == null || f._dirY == null) {
          const mag = travelPx || 1;
          f._dirX = (f.targetX - f.fromX) / mag;
          f._dirY = (f.targetY - f.fromY) / mag;
        }
        if (f._dist < travelPx * FIRE_LAUNCH_DECEL_START) {
          const accel = cruise / 0.08;
          f._speed = Math.min(cruise, f._speed + accel * dt);
        } else {
          f._speed *= Math.exp(-dt / FIRE_LAUNCH_DECEL_TAU_SEC);
        }
        const step = f._speed * dt;
        const carryVx = f._carryVx || 0;
        const carryVy = f._carryVy || 0;
        if (step > 0) {
          f._dist += step;
          f.x += f._dirX * step + carryVx * dt;
          f.y += f._dirY * step + carryVy * dt;
        } else if (carryVx !== 0 || carryVy !== 0) {
          f.x += carryVx * dt;
          f.y += carryVy * dt;
        }
        f.sizeScale = fireCurrentSizeScale(f, now);
        const nearlyStopped = f._speed <= FIRE_LAUNCH_STOP_SPEED && f._dist >= travelPx * 0.5;
        const coastedFar = f._dist >= travelPx * 1.18 && f._speed <= cruise * 0.2;
        if (nearlyStopped || coastedFar) {
          f.landed = true;
          f.landedAtMs = now;
          f.phase = 'idle';
          f.sizeScale = 1;
          f._speed = 0;
        }
        continue;
      }
      if (f.phase === 'idle') {
        f.sizeScale = 1;
        if (now - (f.landedAtMs || now) >= FIRE_LAND_IDLE_MS) {
          f.phase = 'dying';
          f.dieStartMs = now;
        }
        continue;
      }
      if (f.phase === 'dying') {
        f.sizeScale = fireCurrentSizeScale(f, now);
        const t = Math.min(1, (now - f.dieStartMs) / FIRE_DIE_MS);
        if (t >= 1) {
          f.active = false;
          fires.splice(i, 1);
        }
      }
    }

    const lakes = this.lavaLakes || [];
    if (
      !this._fireNextSpawnMs ||
      this._fireNextSpawnMs.length !== lakes.length ||
      !this._fireLakeMax ||
      this._fireLakeMax.length !== lakes.length
    ) {
      ensureFireSpawnSchedulers(this, false);
    }
    for (let li = 0; li < lakes.length; li++) {
      const nextAt = this._fireNextSpawnMs[li];
      if (nextAt == null || now < nextAt) continue;
      const lake = lakes[li];
      if (!lavaLakeVisibleForFire(this, lake, viewBounds)) {
        this._fireNextSpawnMs[li] = now + 180;
        continue;
      }
      const cap = this._fireLakeMax[li] != null ? this._fireLakeMax[li] : FIRE_MAX_PER_LAKE_MIN;
      if (countFiresForLake(this.fires, li) < cap) {
        const spawned = createLaunchedFire(this, li, now);
        if (spawned) this.fires.push(spawned);
        this._fireNextSpawnMs[li] = now + (spawned ? fireSpawnIntervalMs() : 420);
      } else {
        this._fireNextSpawnMs[li] = now + fireSpawnIntervalMs();
      }
    }
  }

  drawFires(ctx, camera, time, left, top, right, bottom, hideFireId) {
    const img = TileTextures.fire;
    const fires = this.fires;
    if (!img || !fires || !fires.length) return;
    const scale = camera.scale;
    const nowMs = performance.now();
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      if (!f || !f.active) continue;
      if (hideFireId != null && f.id === hideFireId) continue;
      const sizeScale = f.sizeScale != null ? f.sizeScale : fireCurrentSizeScale(f, nowMs);
      const drawMult = fireDrawSizeMult(f);
      const fireH = this.tileSize * FIRE_HEIGHT_TILES * sizeScale * drawMult * scale;
      const fireW = this.tileSize * FIRE_WIDTH_TILES * sizeScale * drawMult * scale;
      const pad = Math.max(fireW, fireH) / scale + this.tileSize * 0.2;
      if (f.x + pad < left || f.x - pad > right || f.y + pad < top || f.y - pad > bottom) {
        continue;
      }
      const sx = (f.x - camera.x) * scale + ctx.canvas.width / 2;
      const sy = (f.y - camera.y) * scale + ctx.canvas.height / 2;
      drawFireSprite(ctx, img, sx, sy, fireW, fireH, time, 1);
    }
    if (typeof drawMapVenomProjectiles === 'function') {
      drawMapVenomProjectiles(ctx, this, camera, time, left, top, right, bottom, 'elevatedGround');
    }
  }

  drawHoles(ctx, camera, left, top, right, bottom) {
    const holes = this.holes;
    if (!holes || !holes.length) return;
    const scale = camera.scale;
    const camX = camera.x;
    const camY = camera.y;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    for (let i = 0; i < holes.length; i++) {
      const hole = holes[i];
      const cull = hole.r + 2;
      if (hole.x + cull < left || hole.x - cull > right || hole.y + cull < top || hole.y - cull > bottom) continue;
      const circles = hole.circles;
      for (let ci = 0; ci < circles.length; ci++) {
        const c = circles[ci];
        const sx = (c.x - camX) * scale + screenW / 2;
        const sy = (c.y - camY) * scale + screenH / 2;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.5, c.r * scale), 0, Math.PI * 2);
        ctx.fillStyle = c.color;
        ctx.fill();
      }
      const outer = circles[0];
      const osx = (outer.x - camX) * scale + screenW / 2;
      const osy = (outer.y - camY) * scale + screenH / 2;
      ctx.beginPath();
      ctx.arc(osx, osy, Math.max(0.5, outer.r * scale), 0, Math.PI * 2);
      ctx.strokeStyle = HOLE_CONTOUR_COLOR;
      ctx.lineWidth =
        typeof mapFeatureContourLineWidthScreenPx === 'function'
          ? mapFeatureContourLineWidthScreenPx(scale, HOLE_CONTOUR_WIDTH_PX, screenW)
          : HOLE_CONTOUR_WIDTH_PX;
      ctx.stroke();
    }
  }

  drawWhirlpools(ctx, camera, timeSec, left, top, right, bottom) {
    const whirlpools = this.whirlpools;
    if (!whirlpools || !whirlpools.length) return;
    const t = timeSec != null ? timeSec : 0;
    for (let i = 0; i < whirlpools.length; i++) {
      const wp = whirlpools[i];
      const cull = wp.r + 4;
      if (wp.x + cull < left || wp.x - cull > right || wp.y + cull < top || wp.y - cull > bottom) {
        continue;
      }
      drawWhirlpoolInstance(ctx, camera, wp, t, { drawContour: true });
    }
  }

  whirlpoolAt(x, y) {
    const whirlpools = this.whirlpools;
    if (!whirlpools || !whirlpools.length) return null;
    for (let i = 0; i < whirlpools.length; i++) {
      const w = whirlpools[i];
      const dx = x - w.x;
      const dy = y - w.y;
      if (dx * dx + dy * dy <= w.r * w.r) return w;
    }
    return null;
  }

  isArctic(x, y) {
    return this.getBiome(x, y) === BIOMES.ARCTIC;
  }

  /** True if (x, y) is on an arctic ice patch (base, top, or décor circles). */
  isOnIce(x, y) {
    return chunkTileHasIce(this, x, y);
  }

  /** Outer hiding-hole or whirlpool disk that contains (x, y), or null. */
  holeAt(x, y) {
    const holes = this.holes;
    if (holes && holes.length) {
      for (let i = 0; i < holes.length; i++) {
        const h = holes[i];
        const dx = x - h.x;
        const dy = y - h.y;
        if (dx * dx + dy * dy <= h.r * h.r) return h;
      }
    }
    if (typeof this.whirlpoolAt === 'function') {
      const w = this.whirlpoolAt(x, y);
      if (w) return w;
    }
    return null;
  }

  /** Rabbit / arctic hare Dig Hole: small hiding hole at (x, y) if placement rules allow. */
  canPlacePlayerDugHole(x, y) {
    const ts = this.tileSize;
    const r = (HOLE_SMALL_DIAMETERS[0] * ts) / 2;
    const holes = this.holes || [];
    if (holePointForbidden(this, x, y)) return false;
    if (holeOverlapsHill(this, x, y, r)) return false;
    if (holeOverlapsExisting(holes, x, y, r)) return false;
    if (holeForbiddenAreaFrac(this, x, y, r) > HOLE_FORBIDDEN_OVERLAP_MAX) return false;
    return true;
  }

  buildPlayerDugHolePreview(x, y) {
    if (!this.canPlacePlayerDugHole(x, y)) return null;
    const ts = this.tileSize;
    const r = (HOLE_SMALL_DIAMETERS[0] * ts) / 2;
    return buildHole(Math.random, x, y, r, false, ts);
  }

  tryPlacePlayerDugHole(x, y) {
    const hole = this.buildPlayerDugHolePreview(x, y);
    if (!hole) return null;
    if (!this.holes) this.holes = [];
    this.holes.push(hole);
    return hole;
  }

  pushPlayerDugHole(hole) {
    if (!hole) return null;
    if (!this.canPlacePlayerDugHole(hole.x, hole.y)) return null;
    if (!this.holes) this.holes = [];
    this.holes.push(hole);
    return hole;
  }

  addCobweb(cobweb) {
    if (!cobweb || cobweb.r <= 0) return null;
    if (!this.cobwebs) this.cobwebs = [];
    const nowMs = performance.now();
    this.cobwebs.push({
      x: cobweb.x,
      y: cobweb.y,
      r: cobweb.r,
      alpha: cobweb.alpha != null ? cobweb.alpha : 1,
      createdAtMs: cobweb.createdAtMs != null ? cobweb.createdAtMs : nowMs,
      craftMs: cobweb.craftMs != null ? cobweb.craftMs : 0
    });
    this._foodHillObstacleEpoch = (this._foodHillObstacleEpoch | 0) + 1;
    this._foodHillObstaclesKey = null;
    this._foodHillObstacles = null;
    this._foodHillObstacleGrid = null;
    return cobweb;
  }

  removeCobweb(cobweb) {
    const list = this.cobwebs;
    if (!list || !list.length || !cobweb) return false;
    let idx = list.indexOf(cobweb);
    if (idx < 0) {
      for (let i = 0; i < list.length; i++) {
        const cw = list[i];
        if (cw.x === cobweb.x && cw.y === cobweb.y && cw.r === cobweb.r) {
          idx = i;
          break;
        }
      }
    }
    if (idx < 0) return false;
    list.splice(idx, 1);
    if (!list.length) this.cobwebs = [];
    this._foodHillObstacleEpoch = (this._foodHillObstacleEpoch | 0) + 1;
    this._foodHillObstaclesKey = null;
    this._foodHillObstacles = null;
    this._foodHillObstacleGrid = null;
    return true;
  }

  pruneExpiredCobwebs(nowMs) {
    const list = this.cobwebs;
    if (!list || !list.length) return false;
    const t = nowMs != null ? nowMs : performance.now();
    let changed = false;
    for (let i = list.length - 1; i >= 0; i--) {
      const cw = list[i];
      const born = cw.createdAtMs != null ? cw.createdAtMs : t;
      if (t - born >= 7 * 60 * 1000) {
        list.splice(i, 1);
        changed = true;
      }
    }
    if (!list.length) this.cobwebs = [];
    if (changed) {
      this._foodHillObstacleEpoch = (this._foodHillObstacleEpoch | 0) + 1;
      this._foodHillObstaclesKey = null;
      this._foodHillObstacles = null;
      this._foodHillObstacleGrid = null;
    }
    return changed;
  }

  cobwebAt(x, y) {
    const list = this.cobwebs;
    if (!list || !list.length) return null;
    for (let i = 0; i < list.length; i++) {
      const cw = list[i];
      const dx = x - cw.x;
      const dy = y - cw.y;
      if (dx * dx + dy * dy <= cw.r * cw.r) return cw;
    }
    return null;
  }

  drawCobwebs(ctx, camera, left, top, right, bottom) {
    const list = this.cobwebs;
    if (!list || !list.length) return;
    if (typeof AbilityImages === 'undefined') return;
    AbilityImages.load('cobweb');
    const img = AbilityImages.get('cobweb');
    const scale = camera.scale;
    const camX = camera.x;
    const camY = camera.y;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    for (let i = 0; i < list.length; i++) {
      const cw = list[i];
      const cull = cw.r + 2;
      if (cw.x + cull < left || cw.x - cull > right || cw.y + cull < top || cw.y - cull > bottom) {
        continue;
      }
      const alpha = cw.alpha != null ? cw.alpha : 1;
      if (typeof drawCobwebSpriteWorld === 'function') {
        drawCobwebSpriteWorld(ctx, camera, cw.x, cw.y, cw.r * 2, alpha, img, true);
      } else {
        const sx = (cw.x - camX) * scale + screenW / 2;
        const sy = (cw.y - camY) * scale + screenH / 2;
        const drawSize = Math.max(1, cw.r * 2 * scale);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(img, sx - drawSize / 2, sy - drawSize / 2, drawSize, drawSize);
        ctx.restore();
      }
    }
  }

  /** Lake island land (same radii as draw): walkable / island_tile circle */
  isOnLakeIsland(x, y) {
    const ISLAND_TOP_RADIUS = 258;
    for (const lake of this.lakes) {
      const lakeIslands = lake.islands || (lake.island ? [lake.island] : []);
      for (const island of lakeIslands) {
        if (Math.hypot(x - island.x, y - island.y) < ISLAND_TOP_RADIUS) return true;
      }
    }
    return false;
  }

  /** The four decorative circles inside the main volcano tile (not lava lakes or small outer circles). */
  isInVolcanoCircle(x, y) {
    for (const c of this.volcanoCircles) {
      if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
    }
    return false;
  }

  /** Main volcano_tile1 disc (same radius as draw). */
  isInVolcanoTile1(x, y) {
    const dx = x - this.volcanoCenterX;
    const dy = y - this.volcanoCenterY;
    return Math.hypot(dx, dy) < this.volcanoRadiusPx;
  }

  /** Lakes, oceans, rivers, inner circles — not lava, not lake islands. */
  isBodyOfWater(x, y) {
    if (this.isOnLakeIsland(x, y)) return false;
    if (this.isInRiver(x, y)) return true;
    if (this.isLava(x, y)) return false;
    return this.isInWaterOrLavaMainArea(x, y);
  }

  getPlayerContourColor(x, y, player) {
    const WATER = '#007ec0';
    const VOLCANO = '#bf4f0b';
    const ARCTIC = '#808080';
    const LAND = '#09992f';
    if (
      player &&
      player.biome === 'ocean' &&
      (player.animal === 'crab' || player.animal === 'turtle') &&
      this.isPointOnHillOrRock(x, y, true)
    ) {
      return LAND;
    }
    if (this.isOnLakeIsland(x, y)) return LAND;
    if (this.isPointOnHillOrRock(x, y, true)) return LAND;
    if (this.isBodyOfWater(x, y)) return WATER;
    if (this.isInVolcanoTile1(x, y) || this.isLava(x, y)) return VOLCANO;
    if (this.isArctic(x, y)) return ARCTIC;
    return LAND;
  }

  _hillCollisionPushForWorldPoints(worldPoints, near, eps, hillOpts) {
    const skipNonRock = hillOpts && hillOpts.skipNonRockHills;
    const skipRocks = hillOpts && hillOpts.skipRocks;
    let totalDx = 0;
    let totalDy = 0;
    for (let pi = 0; pi < worldPoints.length; pi++) {
      const pt = worldPoints[pi];
      const cwx = pt.x;
      const cwy = pt.y;
      const pointR = pt.r != null ? pt.r : 0;
      for (let hi = 0; hi < near.length; hi++) {
        const hill = near[hi];
        const bodies = [{ x: hill.x, y: hill.y, r: hill.radius, isRock: !!hill.isRock }];
        const bumps = getHillBumps(hill);
        for (let bi = 0; bi < bumps.length; bi++) {
          const b = bumps[bi];
          bodies.push({ x: b.x, y: b.y, r: b.radius, isRock: !!b.isRock });
        }
        for (let bi = 0; bi < bodies.length; bi++) {
          const body = bodies[bi];
          if (body.isRock && skipRocks) continue;
          if (!body.isRock && skipNonRock) continue;
          const dx = cwx - body.x;
          const dy = cwy - body.y;
          const d = Math.hypot(dx, dy);
          const minSep = body.r + pointR + eps;
          if (d >= minSep - 1e-9) continue;
          const pen = minSep - d;
          let bestDx;
          let bestDy;
          if (d < 1e-6) {
            bestDx = pen;
            bestDy = 0;
          } else {
            const inv = pen / d;
            bestDx = dx * inv;
            bestDy = dy * inv;
          }
          totalDx += bestDx;
          totalDy += bestDy;
        }
      }
      const spawnerLists = [this.berrySpawners, this.planktonSpawners];
      for (let li = 0; li < spawnerLists.length; li++) {
        const list = spawnerLists[li];
        if (!list || !list.length) continue;
        for (let si = 0; si < list.length; si++) {
          const sp = list[si];
          const body = { x: sp.cx, y: sp.cy, r: sp.mainRadiusPx };
          const dx = cwx - body.x;
          const dy = cwy - body.y;
          const d = Math.hypot(dx, dy);
          const minSep = body.r + pointR + eps;
          if (d >= minSep - 1e-9) continue;
          const pen = minSep - d;
          let bestDx;
          let bestDy;
          if (d < 1e-6) {
            bestDx = pen;
            bestDy = 0;
          } else {
            const inv = pen / d;
            bestDx = dx * inv;
            bestDy = dy * inv;
          }
          totalDx += bestDx;
          totalDy += bestDy;
        }
      }
      const cobList = !(hillOpts && hillOpts.skipCobwebs) && this.cobwebs;
      if (cobList && cobList.length) {
        for (let ci = 0; ci < cobList.length; ci++) {
          const cw = cobList[ci];
          const body = { x: cw.x, y: cw.y, r: cw.r };
          const dx = cwx - body.x;
          const dy = cwy - body.y;
          const d = Math.hypot(dx, dy);
          const minSep = body.r + pointR + eps;
          if (d >= minSep - 1e-9) continue;
          const pen = minSep - d;
          let bestDx;
          let bestDy;
          if (d < 1e-6) {
            bestDx = pen;
            bestDy = 0;
          } else {
            const inv = pen / d;
            bestDx = dx * inv;
            bestDy = dy * inv;
          }
          totalDx += bestDx;
          totalDy += bestDy;
        }
      }
    }
    return { totalDx, totalDy };
  }

  _resolveHillCollisionPasses(px, py, buildWorldPoints, hillOpts) {
    const eps = 0.2;
    const SMOOTH = 0.38;
    const MAX_PASSES = 12;
    const MIN_PASS_PUSH = 0.04;
    const nearR = 900;
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      const near = this._getHillsNearPoint(px, py, nearR);
      if (!near.length) break;
      const worldPoints = buildWorldPoints(px, py);
      const { totalDx, totalDy } = this._hillCollisionPushForWorldPoints(
        worldPoints,
        near,
        eps,
        hillOpts
      );
      if (totalDx === 0 && totalDy === 0) break;
      const pushMag = Math.hypot(totalDx, totalDy);
      if (pass > 0 && pushMag < MIN_PASS_PUSH) break;
      px += totalDx * SMOOTH;
      py += totalDy * SMOOTH;
    }
    return { x: px, y: py };
  }

  /**
   * Keep a circle from overlapping hills/rocks and resource spawner main disks.
   */
  collectHillBodiesNear(x, y, radiusPx, hillOpts) {
    const skipNonRock = hillOpts && hillOpts.skipNonRockHills;
    const skipRocks = hillOpts && hillOpts.skipRocks;
    const nearR = Math.max(220, (radiusPx || 0) + 180);
    const near = this._getHillsNearPoint(x, y, nearR);
    const bodies = [];
    for (let hi = 0; hi < near.length; hi++) {
      const hill = near[hi];
      const parts = [{ x: hill.x, y: hill.y, r: hill.radius, isRock: !!hill.isRock }];
      const bumps = getHillBumps(hill);
      for (let bi = 0; bi < bumps.length; bi++) {
        const b = bumps[bi];
        parts.push({ x: b.x, y: b.y, r: b.radius, isRock: !!b.isRock });
      }
      for (let bi = 0; bi < parts.length; bi++) {
        const body = parts[bi];
        if (body.isRock && skipRocks) continue;
        if (!body.isRock && skipNonRock) continue;
        bodies.push({ x: body.x, y: body.y, r: body.r });
      }
    }
    const reach = nearR;
    const spawnerLists = [this.berrySpawners, this.planktonSpawners];
    for (let li = 0; li < spawnerLists.length; li++) {
      const list = spawnerLists[li];
      if (!list) continue;
      for (let si = 0; si < list.length; si++) {
        const sp = list[si];
        const r = sp.mainRadiusPx || 0;
        if (Math.hypot(x - sp.cx, y - sp.cy) > reach + r) continue;
        bodies.push({ x: sp.cx, y: sp.cy, r, spawner: true });
      }
    }
    const cobList = !(hillOpts && hillOpts.skipCobwebs) && this.cobwebs;
    if (cobList && cobList.length) {
      for (let ci = 0; ci < cobList.length; ci++) {
        const cw = cobList[ci];
        const r = cw.r || 0;
        if (Math.hypot(x - cw.x, y - cw.y) > reach + r) continue;
        bodies.push({ x: cw.x, y: cw.y, r, cobweb: true });
      }
    }
    return bodies;
  }

  slideCircleAgainstHills(fromX, fromY, toX, toY, radiusPx, hillOpts) {
    const mx = (fromX + toX) * 0.5;
    const my = (fromY + toY) * 0.5;
    const span = Math.hypot(toX - fromX, toY - fromY) * 0.5 + (radiusPx || 0) + 80;
    const bodies = this.collectHillBodiesNear(mx, my, span, hillOpts);
    return slideCircleAgainstBodies(fromX, fromY, toX, toY, radiusPx, bodies);
  }

  /** One-pass overlap vector (no multi-pass snap). Used for dive-exit shove. */
  getHillOverlapPush(x, y, radiusPx, hillOpts) {
    const near = this._getHillsNearPoint(x, y, 900);
    if (!near.length) return { dx: 0, dy: 0 };
    const push = this._hillCollisionPushForWorldPoints(
      [{ x, y, r: radiusPx }],
      near,
      0.2,
      hillOpts
    );
    return { dx: push.totalDx, dy: push.totalDy };
  }

  resolveCircleHillCollision(x, y, radiusPx, hillOpts) {
    return this.slideCircleAgainstHills(x, y, x, y, radiusPx, hillOpts);
  }

  /**
   * Keep opaque sprite samples (outside the green contour disk) off hills/rocks/spawner mains.
   * @param {{ lx: number, ly: number }[]} samples body-local offsets from pivot (world px)
   */
  resolveSampleCloudHillCollision(x, y, angle, samples, hillOpts) {
    if (!samples || !samples.length) {
      return { x, y };
    }
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return this._resolveHillCollisionPasses(
      x,
      y,
      (px, py) => {
        const pts = [];
        for (let i = 0; i < samples.length; i++) {
          const s = samples[i];
          pts.push({
            x: px + cos * s.lx - sin * s.ly,
            y: py + sin * s.lx + cos * s.ly,
            r: 0
          });
        }
        return pts;
      },
      hillOpts
    );
  }

  /**
   * Keep the player from overlapping hills/rocks and resource spawner **main** disks.
   * Uses the same green contour circle as draw.
   */
  resolvePlayerHillCollision(x, y, angle, spriteMeta, hillOpts) {
    const ts = this.tileSize;
    const contourRadiusWorld =
      spriteMeta && spriteMeta.animal != null
        ? computePlayerContourRadiusWorld(
            spriteMeta.animal,
            spriteMeta.xp ?? 0,
            ts,
            undefined,
            spriteMeta.visualTileScale
          )
        : computePlayerContourRadiusWorld(
            'mouse',
            0,
            ts,
            undefined,
            MOUSE_VISUAL_TILES_MIN
          );
    return this.resolveCircleHillCollision(x, y, contourRadiusWorld, hillOpts);
  }

  /** True if (x,y) overlaps a hill or rock body (optionally rocks only / hills only). */
  isPointOnHillOrRock(x, y, includeRocks) {
    if (!this._hillGrid || !this._hillCell) return false;
    const near = this._getHillsNearPoint(x, y, 180);
    for (let hi = 0; hi < near.length; hi++) {
      const hill = near[hi];
      const bodies = [{ x: hill.x, y: hill.y, r: hill.radius, isRock: !!hill.isRock }];
      const bumps = getHillBumps(hill);
      for (let bi = 0; bi < bumps.length; bi++) {
        const b = bumps[bi];
        bodies.push({ x: b.x, y: b.y, r: b.radius, isRock: !!b.isRock });
      }
      for (let bi = 0; bi < bodies.length; bi++) {
        const body = bodies[bi];
        if (!includeRocks && body.isRock) continue;
        if (Math.hypot(x - body.x, y - body.y) < body.r) return true;
      }
    }
    return false;
  }

  /** Like isPointOnHillOrRock, but counts a pad outside the rim (post-dive shove sits just outside). */
  isPointNearHillOrRock(x, y, padPx) {
    const pad = padPx > 0 ? padPx : 0;
    if (!this._hillGrid || !this._hillCell) return false;
    const near = this._getHillsNearPoint(x, y, 180 + pad);
    for (let hi = 0; hi < near.length; hi++) {
      const hill = near[hi];
      const bodies = [{ x: hill.x, y: hill.y, r: hill.radius, isRock: !!hill.isRock }];
      const bumps = getHillBumps(hill);
      for (let bi = 0; bi < bumps.length; bi++) {
        const b = bumps[bi];
        bodies.push({ x: b.x, y: b.y, r: b.radius, isRock: !!b.isRock });
      }
      for (let bi = 0; bi < bodies.length; bi++) {
        const body = bodies[bi];
        if (Math.hypot(x - body.x, y - body.y) < body.r + pad) return true;
      }
    }
    return false;
  }

  initWaterPelletSpawnState() {
    const n = this.waterSpots.length;
    this._waterPelletSpotMax = new Array(n);
    for (let i = 0; i < n; i++) {
      this._waterPelletSpotMax[i] =
        WATER_PELLET_MAX_PER_SPOT_MIN +
        Math.floor(Math.random() * (WATER_PELLET_MAX_PER_SPOT_MAX - WATER_PELLET_MAX_PER_SPOT_MIN + 1));
    }
    this._waterPelletNextSpawnMs = performance.now() + WATER_PELLET_SPAWN_INTERVAL_MS;
  }

  /** Landed pellets: same bunch/gap ring as live spawns, building the list incrementally. */
  seedInitialWaterPellets() {
    const spots = this.waterSpots;
    const pellets = this.waterSpotPellets;
    for (let wi = 0; wi < spots.length; wi++) {
      const cap = this._waterPelletSpotMax[wi];
      if (cap === undefined || cap <= 0) continue;
      const ws = spots[wi];
      for (let k = 0; k < cap; k++) {
        const pos = pickWaterPelletRingTarget(this, ws, wi, pellets);
        const pel = {
          spotIndex: wi,
          targetX: pos.targetX,
          targetY: pos.targetY,
          fromX: ws.x,
          fromY: ws.y,
          x: pos.targetX,
          y: pos.targetY,
          spawnStartMs: null,
          landed: true,
          active: true
        };
        assignWaterPelletPulseParams(pel);
        pellets.push(pel);
        waterPelletRemoveIfInsideHill(this, pel, 0, performance.now());
      }
    }
  }

  initPlanktonPelletSpawnState() {
    const n = this.planktonSpawners.length;
    this._planktonPelletSpawnerMax = new Array(n);
    for (let i = 0; i < n; i++) {
      this._planktonPelletSpawnerMax[i] =
        PLANKTON_PELLET_MAX_PER_SPAWNER_MIN +
        Math.floor(Math.random() * (PLANKTON_PELLET_MAX_PER_SPAWNER_MAX - PLANKTON_PELLET_MAX_PER_SPAWNER_MIN + 1));
    }
    this._planktonPelletNextSpawnMs = performance.now() + PLANKTON_PELLET_SPAWN_INTERVAL_MS;
  }

  seedInitialPlanktonPellets() {
    const spawners = this.planktonSpawners;
    const pellets = this.planktonSpawnerPellets;
    for (let si = 0; si < spawners.length; si++) {
      const cap = this._planktonPelletSpawnerMax[si];
      if (cap === undefined || cap <= 0) continue;
      const sp = spawners[si];
      for (let k = 0; k < cap; k++) {
        const pos = pickPlanktonRingTarget(this, sp, si, pellets);
        const pel = {
          spawnerIndex: si,
          targetX: pos.targetX,
          targetY: pos.targetY,
          fromX: sp.cx,
          fromY: sp.cy,
          x: pos.targetX,
          y: pos.targetY,
          spawnStartMs: null,
          landed: true,
          active: true,
          drawAngleRad: Math.random() * Math.PI * 2
        };
        assignPlanktonPelletPulseParams(pel);
        pellets.push(pel);
      }
    }
  }

  /**
   * @param {number} nowMs
   * @param {{ left: number, right: number, top: number, bottom: number } | null | undefined} viewBounds
   *        If set, periodic spawn and regen only run for spots whose center lies inside (off-screen waits).
   *        If null/undefined, all spots are considered visible (e.g. tests).
   */
  updateWaterSpotPellets(nowMs, viewBounds) {
    const pellets = this.waterSpotPellets;
    const flight = WATER_PELLET_SPAWN_FLIGHT_MS;
    const vb = viewBounds;
    const spotVisible = (wi) => {
      if (vb == null) return true;
      const ws = this.waterSpots[wi];
      return ws && waterSpotCenterInViewBounds(ws, vb);
    };
    for (let i = 0; i < pellets.length; i++) {
      const pel = pellets[i];
      if (!pel.active) continue;
      if (!pel.landed && pel.spawnStartMs != null) {
        const t = Math.min(1, (nowMs - pel.spawnStartMs) / flight);
        const e = 1 - Math.pow(1 - t, 3);
        pel.x = pel.fromX + (pel.targetX - pel.fromX) * e;
        pel.y = pel.fromY + (pel.targetY - pel.fromY) * e;
        if (t >= 1) {
          pel.landed = true;
          pel.x = pel.targetX;
          pel.y = pel.targetY;
          waterPelletRemoveIfInsideHill(this, pel, nowMs / 1000, nowMs);
        }
      }
    }
    const regenQ = this._waterPelletRegenQueue;
    if (
      regenQ.length > 0 &&
      this._waterPelletNextRegenMs != null &&
      nowMs >= this._waterPelletNextRegenMs
    ) {
      const head = regenQ[0];
      const siPeek = head ? head.spotIndex : -1;
      const canRegenHead =
        head &&
        siPeek >= 0 &&
        siPeek < this.waterSpots.length &&
        spotVisible(siPeek);
      if (canRegenHead) {
        const pel = regenQ.shift();
        if (pel) {
          const si = pel.spotIndex;
          if (si >= 0 && si < this.waterSpots.length) {
            const ws = this.waterSpots[si];
            const pos = pickWaterPelletRingTarget(this, ws, si, this.waterSpotPellets);
            pel.targetX = pos.targetX;
            pel.targetY = pos.targetY;
            pel.fromX = ws.x;
            pel.fromY = ws.y;
            pel.x = ws.x;
            pel.y = ws.y;
            pel.spawnStartMs = nowMs;
            pel.landed = false;
            pel.active = true;
          }
        }
        if (regenQ.length > 0) {
          this._waterPelletNextRegenMs = nowMs + WATER_PELLET_REGEN_DELAY_MS;
        } else {
          this._waterPelletNextRegenMs = null;
        }
      } else {
        this._waterPelletNextRegenMs = nowMs + WATER_PELLET_VIEW_REGEN_RETRY_MS;
      }
    }
    if (
      this.waterSpots.length > 0 &&
      this._waterPelletNextSpawnMs != null &&
      nowMs >= this._waterPelletNextSpawnMs
    ) {
      const maxArr = this._waterPelletSpotMax;
      for (let wi = 0; wi < this.waterSpots.length; wi++) {
        const cap = maxArr[wi];
        if (cap === undefined) continue;
        if (!spotVisible(wi)) continue;
        if (countPelletsForSpot(pellets, wi) < cap) {
          pellets.push(createWaterPelletObject(this, wi, nowMs));
        }
      }
      this._waterPelletNextSpawnMs = nowMs + WATER_PELLET_SPAWN_INTERVAL_MS;
    }
  }

  /**
   * Awards FOOD_TYPES.water_pellet xp when ≥ WATER_PELLET_MIN_OVERLAP_FRAC_OF_PELLET of the pellet disk
   * overlaps the player sprite OBB (same halfW/halfH as rendering: imgW×imgH mapped to world with height ts).
   * @param {number} timeSec absolute time (s) for per-pellet pulse phase
   */
  consumeWaterSpotPelletsIfOverlapping(player, timeSec, spriteMeta, nowMs) {
    const imgW = (spriteMeta && spriteMeta.imgW) || MOUSE_SPRITE_REF_WIDTH;
    const imgH = (spriteMeta && spriteMeta.imgH) || MOUSE_SPRITE_REF_HEIGHT;
    const ts = this.tileSize;
    const visualTiles = getPlayerVisualTileScale(player);
    const worldH = ts * visualTiles;
    const worldW = worldH * (imgW / imgH);
    const halfW = worldW / 2;
    const halfH = worldH / 2;
    const px = player.x;
    const py = player.y;
    const angle = player.angle;
    const playerTier =
      typeof getPlayerFeatureTier === 'function'
        ? getPlayerFeatureTier(player)
        : typeof player.getTier === 'function'
          ? player.getTier()
          : getTier(player.xp || 0);
    const xp =
      typeof getFoodXpForKind === 'function' ? getFoodXpForKind('water_drop', playerTier, player.animal) : 0;
    const pellets = this.waterSpotPellets;
    const nowEat = nowMs != null ? nowMs : performance.now();
    const bodyR = Math.hypot(halfW, halfH);
    const maxPelletR = (WATER_PELLET_LAYOUT_DIAM_TILES / 2) * ts;
    const maxReachSq = (bodyR + maxPelletR) * (bodyR + maxPelletR);
    const gridN = WATER_PELLET_PLAYER_OBB_OVERLAP_GRID_N;
    const minFrac = WATER_PELLET_MIN_OVERLAP_FRAC_OF_PELLET;
    let waterDropGain = 0;
    for (let i = 0; i < pellets.length; i++) {
      const pel = pellets[i];
      if (!pel.active || !pel.landed) continue;
      const dx = pel.x - px;
      const dy = pel.y - py;
      if (dx * dx + dy * dy > maxReachSq) continue;
      const r = getWaterPelletWorldRadiusPx(ts, timeSec, pel);
      const overlapFrac = waterPelletOverlapFracWithPlayerObb(
        pel.x,
        pel.y,
        r,
        px,
        py,
        angle,
        halfW,
        halfH,
        gridN
      );
      if (overlapFrac >= minFrac - 1e-6) {
        pel.active = false;
        const rq = this._waterPelletRegenQueue;
        const wasEmpty = rq.length === 0;
        rq.push(pel);
        if (wasEmpty) {
          this._waterPelletNextRegenMs = nowEat + WATER_PELLET_REGEN_DELAY_MS;
        }
        if (typeof applyPlayerXp === 'function') applyPlayerXp(player, player.xp + xp);
        else if (typeof grantPlayerXp === 'function') grantPlayerXp(player, xp);
        else {
          player.xp += xp;
          if (typeof player.updateFromAnimal === 'function') player.updateFromAnimal();
          if (typeof checkPendingUpgrade === 'function') checkPendingUpgrade();
        }
        waterDropGain += typeof WATER_DROP_DELTA !== 'undefined' ? WATER_DROP_DELTA : 10;
      }
    }
    if (waterDropGain > 0 && typeof playerApplyWaterDropGain === 'function') {
      playerApplyWaterDropGain(player, waterDropGain);
    }
  }

  updatePlanktonSpawnerPellets(nowMs, viewBounds) {
    const pellets = this.planktonSpawnerPellets;
    const flight = PLANKTON_PELLET_SPAWN_FLIGHT_MS;
    const vb = viewBounds;
    const spawners = this.planktonSpawners;
    const spawnerVisible = (si) => {
      if (vb == null) return true;
      const sp = spawners[si];
      return sp && planktonSpawnerCenterInViewBounds(sp, vb);
    };
    for (let i = 0; i < pellets.length; i++) {
      const pel = pellets[i];
      if (!pel.active) continue;
      if (!pel.landed && pel.spawnStartMs != null) {
        const t = Math.min(1, (nowMs - pel.spawnStartMs) / flight);
        const e = 1 - Math.pow(1 - t, 3);
        pel.x = pel.fromX + (pel.targetX - pel.fromX) * e;
        pel.y = pel.fromY + (pel.targetY - pel.fromY) * e;
        if (t >= 1) {
          pel.landed = true;
          pel.x = pel.targetX;
          pel.y = pel.targetY;
        }
      }
    }
    const regenQ = this._planktonPelletRegenQueue;
    if (
      regenQ.length > 0 &&
      this._planktonPelletNextRegenMs != null &&
      nowMs >= this._planktonPelletNextRegenMs
    ) {
      const head = regenQ[0];
      const siPeek = head ? head.spawnerIndex : -1;
      const canRegenHead =
        head && siPeek >= 0 && siPeek < spawners.length && spawnerVisible(siPeek);
      if (canRegenHead) {
        const pel = regenQ.shift();
        if (pel) {
          const si = pel.spawnerIndex;
          if (si >= 0 && si < spawners.length) {
            const sp = spawners[si];
            const pos = pickPlanktonRingTarget(this, sp, si, this.planktonSpawnerPellets);
            pel.targetX = pos.targetX;
            pel.targetY = pos.targetY;
            pel.fromX = sp.cx;
            pel.fromY = sp.cy;
            pel.x = sp.cx;
            pel.y = sp.cy;
            pel.spawnStartMs = nowMs;
            pel.landed = false;
            pel.active = true;
            pel.drawAngleRad = Math.random() * Math.PI * 2;
          }
        }
        if (regenQ.length > 0) {
          this._planktonPelletNextRegenMs = nowMs + PLANKTON_PELLET_REGEN_DELAY_MS;
        } else {
          this._planktonPelletNextRegenMs = null;
        }
      } else {
        this._planktonPelletNextRegenMs = nowMs + PLANKTON_PELLET_VIEW_REGEN_RETRY_MS;
      }
    }
    if (
      spawners.length > 0 &&
      this._planktonPelletNextSpawnMs != null &&
      nowMs >= this._planktonPelletNextSpawnMs
    ) {
      const maxArr = this._planktonPelletSpawnerMax;
      for (let si = 0; si < spawners.length; si++) {
        const cap = maxArr[si];
        if (cap === undefined) continue;
        if (!spawnerVisible(si)) continue;
        if (countPlanktonForSpawner(pellets, si) < cap) {
          pellets.push(createPlanktonPelletObject(this, si, nowMs));
        }
      }
      this._planktonPelletNextSpawnMs = nowMs + PLANKTON_PELLET_SPAWN_INTERVAL_MS;
    }
  }

  consumePlanktonSpawnerPelletsIfOverlapping(player, timeSec, spriteMeta, nowMs) {
    const imgW = (spriteMeta && spriteMeta.imgW) || MOUSE_SPRITE_REF_WIDTH;
    const imgH = (spriteMeta && spriteMeta.imgH) || MOUSE_SPRITE_REF_HEIGHT;
    const ts = this.tileSize;
    const visualTiles = getPlayerVisualTileScale(player);
    const worldH = ts * visualTiles;
    const worldW = worldH * (imgW / imgH);
    const halfW = worldW / 2;
    const halfH = worldH / 2;
    const px = player.x;
    const py = player.y;
    const angle = player.angle;
    const playerTier =
      typeof getPlayerFeatureTier === 'function'
        ? getPlayerFeatureTier(player)
        : typeof player.getTier === 'function'
          ? player.getTier()
          : getTier(player.xp || 0);
    const pellets = this.planktonSpawnerPellets;
    const nowEat = nowMs != null ? nowMs : performance.now();
    const bodyR = Math.hypot(halfW, halfH);
    const maxPelletR = (PLANKTON_PELLET_LAYOUT_DIAM_TILES / 2) * ts;
    const maxReachSq = (bodyR + maxPelletR) * (bodyR + maxPelletR);
    const gridN = PLANKTON_PELLET_PLAYER_OBB_OVERLAP_GRID_N;
    const minFrac = PLANKTON_PELLET_MIN_OVERLAP_FRAC_OF_PELLET;
    for (let i = 0; i < pellets.length; i++) {
      const pel = pellets[i];
      if (!pel.active || !pel.landed) continue;
      const dx = pel.x - px;
      const dy = pel.y - py;
      if (dx * dx + dy * dy > maxReachSq) continue;
      const r = getPlanktonWorldRadiusPx(ts, timeSec, pel);
      const overlapFrac = waterPelletOverlapFracWithPlayerObb(
        pel.x,
        pel.y,
        r,
        px,
        py,
        angle,
        halfW,
        halfH,
        gridN
      );
      if (overlapFrac >= minFrac - 1e-6) {
        pel.active = false;
        const rq = this._planktonPelletRegenQueue;
        const wasEmpty = rq.length === 0;
        rq.push(pel);
        if (wasEmpty) {
          this._planktonPelletNextRegenMs = nowEat + PLANKTON_PELLET_REGEN_DELAY_MS;
        }
        const xp =
          typeof getFoodXpForKind === 'function'
            ? getFoodXpForKind('plankton', playerTier, player.animal)
            : 5;
        if (typeof applyPlayerXp === 'function') applyPlayerXp(player, player.xp + xp);
        else if (typeof grantPlayerXp === 'function') grantPlayerXp(player, xp);
        else {
          player.xp += xp;
          if (typeof player.updateFromAnimal === 'function') player.updateFromAnimal();
          if (typeof checkPendingUpgrade === 'function') checkPendingUpgrade();
        }
      }
    }
  }

  /**
   * Decorative berry bushes only — call after Player.draw so bushes sit above the player sprite.
   * Viewport math must match draw().
   */
  drawBerryBushesLayer(ctx, camera, time = 0) {
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const left = camX - screenW / 2 / scale;
    const top = camY - screenH / 2 / scale;
    const right = camX + screenW / 2 / scale;
    const bottom = camY + screenH / 2 / scale;
    const berryList = this.berryBushes;
    if (!berryList || !berryList.length) return;
    const tSpots = time * BUSH_PULSE_TSPOTS;
    const bushIndices = queryBerryBushIndices(this, left, top, right, bottom);
    for (let bii = 0; bii < bushIndices.length; bii++) {
      const bush = berryList[bushIndices[bii]];
      const centers = bushCircleCentersDrawnWorld(bush);
      const pulseMax = 1 + BUSH_PULSE_DIAMETER_EXTRA;
      let maxExtent = 0;
      for (let ei = 0; ei < 4; ei++) {
        const cc = centers[ei];
        const d = Math.hypot(cc.x - bush.cx, cc.y - bush.cy) + bush.radiiPx[ei] * pulseMax;
        if (d > maxExtent) maxExtent = d;
      }
      const bx0 = bush.cx - maxExtent;
      const bx1 = bush.cx + maxExtent;
      const by0 = bush.cy - maxExtent;
      const by1 = bush.cy + maxExtent;
      if (bx1 < left || bx0 > right || by1 < top || by0 > bottom) continue;
      ctx.save();
      ctx.fillStyle = BUSH_FILL_RGBA;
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
  }

  draw(ctx, camera, time = 0, pelletTimeSec, drawHooks) {
    let climberOverlayBeforePlayer = null;
    let climberOverlayFinish = null;
    const pelletT = pelletTimeSec !== undefined ? pelletTimeSec : time;
    const playerTier = drawHooks && drawHooks.playerTier != null ? drawHooks.playerTier : null;
    if (!this._tileAtlas && TileTextures.loaded) {
      this._tileAtlas = MapPerf.buildTileAtlas(this);
    }
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const hillContourLw =
      typeof mapFeatureContourLineWidthScreenPx === 'function'
        ? mapFeatureContourLineWidthScreenPx(scale, HILL_CONTOUR_WIDTH_PX, screenW)
        : HILL_CONTOUR_WIDTH_PX;
    const left = camX - screenW / 2 / scale;
    const top = camY - screenH / 2 / scale;
    const right = camX + screenW / 2 / scale;
    const bottom = camY + screenH / 2 / scale;

    const layerPhase = drawHooks && drawHooks.layerPhase ? drawHooks.layerPhase : 'all';
    const drawStaticTerrain = layerPhase === 'all' || layerPhase === 'terrain';
    const drawDynamicWorld = layerPhase === 'all' || layerPhase === 'world';
    const drawFoodInMap = layerPhase === 'all' || layerPhase === 'world';

        // Tile layer: draw land, ocean, arctic tiles (100x100 px each)
    const ts = this.tileSize;
    const OCEAN_Y_SHIFT = OCEAN_Y_SHIFT_TILES * ts;
    const leftBoundary = MAP_CONFIG.lakeTileLeftTile * ts;
    const rightBoundary = (MAP_CONFIG.lakeTileRightTile + 1) * ts;
    const arcticBoundary = this.arcticHeight + 2 * ts - OCEAN_Y_SHIFT;

    if (drawStaticTerrain) {
    const txStart = Math.max(0, Math.floor(left / ts));
    const txEnd = Math.min(this.tilesW - 1, Math.ceil(right / ts));
    const tyStart = Math.max(0, Math.floor(top / ts));
    const tyEnd = Math.min(this.tilesH - 1, Math.ceil(bottom / ts));

    const gridL = Math.max(0, left);
    const gridR = Math.min(this.width, right);
    const gridT = Math.max(0, top);
    const gridB = Math.min(this.height, bottom);
    const gridTx0 = Math.floor(gridL / ts);
    const gridTx1 = Math.ceil(gridR / ts);
    const gridTy0 = Math.floor(gridT / ts);
    const gridTy1 = Math.ceil(gridB / ts);
    const txPreMin = Math.max(0, Math.min(txStart, gridTx0));
    const txPreMax = Math.min(this.tilesW, Math.max(txEnd + 1, gridTx1));
    const tyPreMin = Math.max(0, Math.min(tyStart, gridTy0));
    const tyPreMax = Math.min(this.tilesH, Math.max(tyEnd + 1, gridTy1));
    const colLeft = [];
    for (let tcx = txPreMin; tcx <= txPreMax; tcx++) {
      colLeft[tcx] = (tcx * ts - camX) * scale + screenW / 2;
    }
    const rowTop = [];
    for (let tcy = tyPreMin; tcy <= tyPreMax; tcy++) {
      rowTop[tcy] = (tcy * ts - camY) * scale + screenH / 2;
    }

    const prevSmoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;

    const useAtlas = this._tileAtlas && scale <= TERRAIN_TILE_ATLAS_MAX_SCALE;
    const tileStep = scale < 0.28 ? 4 : scale < 0.38 ? 2 : 1;
    const drawTileGrid = scale >= TERRAIN_SKIP_TILE_GRID_BELOW_SCALE;

    if (useAtlas) {
      const atlas = this._tileAtlas;
      const srcPerPx = 1 / atlas.pxPerTile;
      const srcX = left * srcPerPx;
      const srcY = top * srcPerPx;
      const srcW = (right - left) * srcPerPx;
      const srcH = (bottom - top) * srcPerPx;
      const destX = (left - camX) * scale + screenW / 2;
      const destY = (top - camY) * scale + screenH / 2;
      const destW = (right - left) * scale;
      const destH = (bottom - top) * scale;
      ctx.drawImage(atlas.canvas, srcX, srcY, srcW, srcH, destX, destY, destW, destH);
    } else {
      for (let ty = tyStart; ty <= tyEnd; ty += tileStep) {
        for (let tx = txStart; tx <= txEnd; tx += tileStep) {
          let biome = this.getTileBiome(tx, ty);
          if (biome === BIOMES.OCEAN) {
            const cx = tx * ts + ts / 2;
            const cy = ty * ts + ts / 2;
            const RECT_PX_TILE = ts;
            const pastLeft = cx >= leftBoundary && cx < leftBoundary + RECT_PX_TILE && cy >= arcticBoundary;
            const pastRight = cx >= rightBoundary - RECT_PX_TILE && cx < rightBoundary && cy >= arcticBoundary;
            const pastArctic =
              cy >= this.arcticHeight && cy < arcticBoundary && (cx < leftBoundary || cx >= rightBoundary);
            if (pastLeft || pastRight || pastArctic) {
              biome = ty < MAP_CONFIG.arcticRows ? BIOMES.ARCTIC : BIOMES.LAND;
            }
          }
          const sx = colLeft[tx];
          const sy = rowTop[ty];
          const tileRight = ((tx + tileStep) * ts - camX) * scale + screenW / 2;
          const tileBottom = ((ty + tileStep) * ts - camY) * scale + screenH / 2;
          const drawW = Math.max(1, Math.ceil(tileRight) - sx);
          const drawH = Math.max(1, Math.ceil(tileBottom) - sy);

          if (TileTextures.loaded && biome === BIOMES.LAND && TileTextures.land) {
            ctx.drawImage(TileTextures.land, 0, 0, 100, 100, sx, sy, drawW, drawH);
          } else if (TileTextures.loaded && biome === BIOMES.OCEAN && TileTextures.ocean) {
            ctx.drawImage(TileTextures.ocean, 0, 0, 100, 100, sx, sy, drawW, drawH);
          } else if (TileTextures.loaded && biome === BIOMES.ARCTIC && TileTextures.arctic) {
            ctx.drawImage(TileTextures.arctic, 0, 0, 100, 100, sx, sy, drawW, drawH);
          } else {
            if (biome === BIOMES.LAND) ctx.fillStyle = Textures.landPattern(ctx, 64);
            else if (biome === BIOMES.OCEAN) ctx.fillStyle = Textures.oceanPattern(ctx, 64);
            else if (biome === BIOMES.ARCTIC) ctx.fillStyle = Textures.arcticPattern(ctx, 64);
            else if (biome === BIOMES.BEACH) ctx.fillStyle = Textures.beachPattern(ctx, 48);
            else if (biome === BIOMES.RIVER) ctx.fillStyle = Textures.riverPattern(ctx, 32);
            else if (biome === BIOMES.MUD) ctx.fillStyle = '#8b7355';
            else if (biome === BIOMES.LAKE) ctx.fillStyle = '#3498db';
            else if (biome === BIOMES.LAVA) ctx.fillStyle = '#ff6b35';
            else ctx.fillStyle = BIOME_COLORS[biome];
            ctx.fillRect(sx, sy, drawW + 2, drawH + 2);
          }
        }
      }
    }

    if (drawTileGrid) {
      drawTileGridWorldLayer(
        ctx,
        camX,
        camY,
        scale,
        screenW,
        screenH,
        ts,
        gridL,
        gridR,
        gridT,
        gridB,
        gridTx0,
        gridTx1,
        gridTy0,
        gridTy1
      );
    }

    ctx.imageSmoothingEnabled = prevSmoothing;

    // Beach layer. All coords INTERNAL: (0,0)=top-left; y=0 top, y=height bottom.
    const beachTexture = TileTextures.beachTile;
    const beachColor = BIOME_COLORS[BIOMES.BEACH] || '#d4a84b';
    if (!this._beachJaggedCache) this._beachJaggedCache = {};
    const JAGGED_PATTERN = [0, 0, 0, 0, 1, 1];  // 4 short, 2 long (more frequent short zigzags)
    const OFFSET_MIN = 0;   // peaks: max 4 tiles from ocean (no overshoot past baseline)
    const OFFSET_MAX = 0.5 * ts;  // inner vertices: min 3.5 tiles from ocean (400-50=350)
    const makeJaggedPoints = (length, edgeId, towardOceanPositive) => {
      const cacheKey = edgeId + '_' + towardOceanPositive;
      if (this._beachJaggedCache[cacheKey]) return this._beachJaggedCache[cacheKey];
      const pts = [{ t: 0, offset: 0 }];
      let pos = 0;
      let sign = 1;
      let patternIdx = 0;
      while (pos < length) {
        let isLong = JAGGED_PATTERN[Math.max(0, patternIdx) % JAGGED_PATTERN.length];
        if (Math.random() < 0.10) isLong = 1 - isLong;
        if (Math.random() < 0.08 && patternIdx > 0) patternIdx--;
        patternIdx++;
        const segPx = isLong
          ? (3.5 + Math.random() * 1.5) * ts
          : (1 + Math.random()) * ts;  // min 1 tile for short
        pos = Math.min(length, pos + segPx);
        const t = pos / length;
        const isSharp = Math.random() < 0.45;
        let dev = isSharp ? 85 + Math.random() * 50 : 35 + Math.random() * 45;
        sign *= -1;
        let rawOffset = sign * dev;
        if (towardOceanPositive) rawOffset = Math.max(OFFSET_MIN, Math.min(rawOffset, OFFSET_MAX));
        else rawOffset = Math.max(-OFFSET_MAX, Math.min(rawOffset, OFFSET_MIN));
        pts.push({ t, offset: rawOffset });
      }
      pts[pts.length - 1].t = 1;
      this._beachJaggedCache[cacheKey] = pts;
      return pts;
    };
    const worldToScreenBeach = (wx, wy) => ({
      x: (wx - camX) * scale + screenW / 2,
      y: (wy - camY) * scale + screenH / 2
    });
    const JAGGED_MARGIN = 140;
    const drawBeachWithJaggedEdge = (rectLeft, rectTop, rectW, rectH, jaggedEdge, edgeId, towardOceanPositive) => {
      if (rectW <= 0 || rectH <= 0) return;
      if (rectLeft + rectW <= left || rectLeft >= right || rectTop + rectH <= top || rectTop >= bottom) return;
      const pts = makeJaggedPoints(jaggedEdge === 'left' || jaggedEdge === 'right' ? rectH : rectW, edgeId, towardOceanPositive);
      const toS = (wx, wy) => {
        const s = worldToScreenBeach(wx, wy);
        return [s.x, s.y];
      };
      ctx.save();
      ctx.beginPath();
      if (jaggedEdge === 'right') {
        ctx.moveTo(...toS(rectLeft, rectTop));
        ctx.lineTo(...toS(rectLeft + rectW, rectTop));
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(...toS(rectLeft + rectW + pts[i].offset, rectTop + pts[i].t * rectH));
        }
        ctx.lineTo(...toS(rectLeft + rectW, rectTop + rectH));
        ctx.lineTo(...toS(rectLeft, rectTop + rectH));
      } else if (jaggedEdge === 'left') {
        ctx.moveTo(...toS(rectLeft + rectW, rectTop));
        ctx.lineTo(...toS(rectLeft, rectTop));
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(...toS(rectLeft + pts[i].offset, rectTop + pts[i].t * rectH));
        }
        ctx.lineTo(...toS(rectLeft, rectTop + rectH));
        ctx.lineTo(...toS(rectLeft + rectW, rectTop + rectH));
      } else if (jaggedEdge === 'top') {
        ctx.moveTo(...toS(rectLeft, rectTop + rectH));
        ctx.lineTo(...toS(rectLeft, rectTop));
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(...toS(rectLeft + pts[i].t * rectW, rectTop + pts[i].offset));
        }
        ctx.lineTo(...toS(rectLeft + rectW, rectTop));
        ctx.lineTo(...toS(rectLeft + rectW, rectTop + rectH));
      } else return;
      ctx.closePath();
      ctx.clip();
      ctx.translate(worldToScreenBeach(rectLeft - JAGGED_MARGIN, rectTop - JAGGED_MARGIN).x, worldToScreenBeach(rectLeft - JAGGED_MARGIN, rectTop - JAGGED_MARGIN).y);
      ctx.scale(scale, scale);
      ctx.fillStyle = beachTexture ? MapPerf.getCachedPattern(ctx, beachTexture) : beachColor;
      ctx.fillRect(0, 0, rectW + JAGGED_MARGIN * 2, rectH + JAGGED_MARGIN * 2);
      ctx.restore();
    };
    const beachTopInternal = this.arcticHeight - 4 * ts;
    const vertBeachH = this.height - beachTopInternal;
    const lakeLpx = MAP_CONFIG.lakeTileLeftTile * ts;
    const lakeRpx = MAP_CONFIG.lakeTileRightTile * ts;
    drawBeachWithJaggedEdge(lakeLpx + ts, beachTopInternal, 400, vertBeachH, 'right', 0, false);
    drawBeachWithJaggedEdge(lakeRpx - 400, beachTopInternal, 400, vertBeachH, 'left', 1, true);
    drawBeachWithJaggedEdge(200, beachTopInternal, lakeLpx + ts - 200, 400, 'top', 2, true);
    drawBeachWithJaggedEdge(lakeRpx - 100, beachTopInternal, this.width - (lakeRpx - 100), 400, 'top', 3, true);

    if (drawHooks && drawHooks.layerPhase === 'terrain') {
      return { beforePlayer: climberOverlayBeforePlayer, afterPlayer: climberOverlayFinish };
    }
    }

    if (!drawDynamicWorld) {
      return { beforePlayer: climberOverlayBeforePlayer, afterPlayer: climberOverlayFinish };
    }

    // Ocean inner circles: 1/8 in land/arctic (kept), 7/8 in ocean (removed); 1-tile lake_tile rect along boundary
    // Pulsation: frequency for lake_tile rects, lakes, ocean inner circles (lower = slower)
    const LAKE_PULSE_FREQ = 1.2;
    const lakePhase = 0.5 + 0.5 * Math.sin(time * LAKE_PULSE_FREQ);
    const lakeTileTexture = TileTextures.lakeTile;  // raw, no grid
    const lakeTileColor = '#4D4DB9';
    const RECT_TILES = 1;
    const RECT_PX = RECT_TILES * ts;
    const RECT_EXPAND_TILES = 1;  // expand up to 1 tile into land/arctic
    const rectExpandPx = RECT_EXPAND_TILES * ts * lakePhase;

    const worldToScreen = (wx, wy) => ({
      x: (wx - camX) * scale + screenW / 2,
      y: (wy - camY) * scale + screenH / 2
    });

    const drawLakeTileRect = (x1, y1, x2, y2) => {
      if (x2 <= left || x1 >= right || y2 <= top || y1 >= bottom) return;
      ctx.save();
      const s1 = worldToScreen(x1, y1);
      const s2 = worldToScreen(x2, y2);
      ctx.beginPath();
      ctx.rect(Math.min(s1.x, s2.x), Math.min(s1.y, s2.y), Math.abs(s2.x - s1.x), Math.abs(s2.y - s1.y));
      ctx.clip();
      const rectLeft = Math.min(x1, x2);
      const rectTop = Math.min(y1, y2);
      const rectScreenLeft = (rectLeft - camX) * scale + screenW / 2;
      const rectScreenTop = (rectTop - camY) * scale + screenH / 2;
      ctx.translate(rectScreenLeft, rectScreenTop);
      ctx.scale(scale, scale);
      ctx.fillStyle = lakeTileTexture ? MapPerf.getCachedPattern(ctx, lakeTileTexture) : lakeTileColor;
      ctx.fillRect(0, 0, Math.abs(x2 - x1), Math.abs(y2 - y1));
      ctx.restore();
    };

    // 1. One-tile-wide lake_tile rectangle at fixed positions; pulsates 0–2 tiles into land/arctic
    const lakeTileLeftX = MAP_CONFIG.lakeTileLeftTile * ts;
    const lakeTileRightX = MAP_CONFIG.lakeTileRightTile * ts;
    const hzTop = horizontalLakeStripTopInternalPx(ts);
    drawLakeTileRect(lakeTileLeftX, arcticBoundary, lakeTileLeftX + RECT_PX + rectExpandPx, this.height);   // left vertical: expand right into land
    drawLakeTileRect(lakeTileRightX - rectExpandPx, arcticBoundary, lakeTileRightX + RECT_PX, this.height); // right vertical: expand left into land
    // Horizontal: strip below horizontal beach (+ optional extra shift)
    drawLakeTileRect(0, hzTop - rectExpandPx, lakeTileLeftX + RECT_PX, hzTop + RECT_PX);
    drawLakeTileRect(lakeTileRightX, hzTop - rectExpandPx, this.width, hzTop + RECT_PX);

    // 2. Circles: draw only parts overlapping land/arctic; clip out ocean; pulsate in sync with lake_tile rects
    // Same start/stop/reverse as rects, constant rate, slower (0.4x rect amplitude).
    const mapScreenLeft = worldToScreen(0, 0).x;
    const mapScreenTop = worldToScreen(0, 0).y;
    const mapScreenW = this.width * scale;
    const mapScreenH = this.height * scale;
    const OCEAN_CIRCLE_SPEED = 0.4;  // 0–1: fraction of rect expansion speed (constant rate)
    const oceanCirclePhase = OCEAN_CIRCLE_SPEED * lakePhase;
    const oceanCirclePulse = 1 + 0.2 * oceanCirclePhase;  // 1.0 → 1.08 at max (when rects at 100%)
    for (const circle of this.oceanInnerCircles) {
      if (!circle.boundaryType || circle.clipLine == null) continue;
      const circleRadius = (circle.w / 2) * oceanCirclePulse;
      const clx = circle.x - circleRadius;
      const cly = circle.y - circleRadius;
      if (clx + circleRadius * 2 > left && clx < right && cly + circleRadius * 2 > top && cly < bottom) {
        const clipLine = circle.clipLine;
        const boundaryType = circle.boundaryType;

        ctx.save();
        const clipScreenX = worldToScreen(clipLine, 0).x;
        const clipScreenY = worldToScreen(0, clipLine).y;
        const arcticBoundaryY = this.arcticHeight;
        const arcticClipScreenY = worldToScreen(0, arcticBoundaryY).y;
        if (boundaryType === 'left') {
          ctx.beginPath();
          if (circle.keepArctic) {
            ctx.rect(clipScreenX, -10000, screenW + 20000, screenH + 20000);
            ctx.rect(-10000, -10000, screenW + 20000, arcticClipScreenY + 10000);
          } else {
            ctx.rect(clipScreenX, -10000, screenW + 20000, screenH + 20000);
          }
          ctx.clip('nonzero');
        } else if (boundaryType === 'right') {
          ctx.beginPath();
          if (circle.keepArctic) {
            ctx.rect(-10000, -10000, clipScreenX + 10000, screenH + 20000);
            ctx.rect(-10000, -10000, screenW + 20000, arcticClipScreenY + 10000);
          } else {
            ctx.rect(-10000, -10000, clipScreenX + 10000, screenH + 20000);
          }
          ctx.clip('nonzero');
        } else if (boundaryType === 'arcticLeft' || boundaryType === 'arcticRight') {
          ctx.beginPath();
          ctx.rect(-10000, -10000, screenW + 20000, clipScreenY + 10000);
          ctx.clip();
        }
        // Cut off arctic part only when clipAboveArctic is set and circle does not keep arctic
        if (circle.keepArctic) { /* do not clip arctic */ } else if (circle.clipAboveArctic != null) {
          const arcticClipScreenY = worldToScreen(0, circle.clipAboveArctic).y;
          ctx.beginPath();
          ctx.rect(-10000, arcticClipScreenY, screenW + 20000, screenH + 20000);
          ctx.clip();
        }
        // Clip to map bounds (cut off parts sticking out of map)
        ctx.beginPath();
        ctx.rect(mapScreenLeft, mapScreenTop, mapScreenW, mapScreenH);
        ctx.clip();
        const circleScreenX = (circle.x - camX) * scale + screenW / 2;
        const circleScreenY = (circle.y - camY) * scale + screenH / 2;
        const circleScreenR = circleRadius * scale;
        const circleScreenLeft = (clx - camX) * scale + screenW / 2;
        const circleScreenTop = (cly - camY) * scale + screenH / 2;
        ctx.beginPath();
        ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(circleScreenLeft, circleScreenTop);
        ctx.scale(scale, scale);
        ctx.fillStyle = lakeTileTexture ? MapPerf.getCachedPattern(ctx, lakeTileTexture) : lakeTileColor;
        ctx.fillRect(0, 0, circleRadius * 2, circleRadius * 2);
        ctx.restore();
      }
    }

    // River layer: extends over lake_tile rects so river/waves draw on top of them
    const RIVER_TY_SHIFT = 12;  // tiles: upper shifted up, lower shifted down
    const UPPER_RIVER_TY = this.tilesH - 1 - MAP_CONFIG.upperRiverOffset - RIVER_TY_SHIFT;
    const LOWER_RIVER_TY = this.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + RIVER_TY_SHIFT;
    const RIVER_IMG_W = MAP_CONFIG.riverImgW;
    const RIVER_IMG_H = MAP_CONFIG.riverImgH;
    const rcRiver = riverClipBoundsPx(ts);
    const upperRiverClipRight = rcRiver.upperRight;
    const lowerRiverClipLeft = rcRiver.lowerLeft;
    const landLeft = this.landLeft;
    const landRight = this.landRight;
    const RIVER_OVERLAP = 2;  // overlap segments to prevent green seam lines
    const drawRiverSegment = (riverX, riverY, img, clipLeft, clipRight) => {
      if (!img) return;
      const segClipLeft = Math.max(riverX, clipLeft);
      const segClipRight = Math.min(riverX + RIVER_IMG_W, clipRight);
      if (segClipLeft >= segClipRight) return;  // entirely clipped
      const srcX = segClipLeft - riverX;
      const srcW = segClipRight - segClipLeft;
      const destX = (segClipLeft - camX) * scale + screenW / 2;
      const destW = srcW * scale;
      if (segClipLeft >= right || segClipRight <= left) return;  // off screen
      ctx.imageSmoothingEnabled = false;  // crisp edges, no anti-aliasing gaps
      ctx.drawImage(img, srcX, 0, srcW, RIVER_IMG_H, destX, (riverY - camY) * scale + screenH / 2, destW || 1, RIVER_IMG_H * scale);
      ctx.imageSmoothingEnabled = true;
    };
    const riverYUpper = UPPER_RIVER_TY * ts;
    const riverYLower = LOWER_RIVER_TY * ts;
    const upperRiverClipLeft = rcRiver.upperLeft;
    const upperRiverTotalW = upperRiverClipRight - upperRiverClipLeft;
    const nUpperSegments = Math.ceil(upperRiverTotalW / (RIVER_IMG_W - RIVER_OVERLAP));  // overlap spacing for full coverage to tile 240
    for (let i = 0; i < nUpperSegments; i++) {
      const upperRiverX = upperRiverClipLeft + i * (RIVER_IMG_W - RIVER_OVERLAP);
      if (upperRiverX + RIVER_IMG_W > left && upperRiverX < right) {
        drawRiverSegment(upperRiverX, riverYUpper, TileTextures.upperRiver, upperRiverClipLeft, upperRiverClipRight);
      }
    }
    const lowerRiverClipRight = rcRiver.lowerRight;
    const lowerRiverTotalW = lowerRiverClipRight - lowerRiverClipLeft;
    const nLowerSegments = Math.ceil(lowerRiverTotalW / (RIVER_IMG_W - RIVER_OVERLAP));  // overlap spacing for full coverage from tile 240 to 59
    for (let i = 0; i < nLowerSegments; i++) {
      const lowerRiverX = lowerRiverClipRight - (i + 1) * RIVER_IMG_W + i * RIVER_OVERLAP;
      if (lowerRiverX + RIVER_IMG_W > left && lowerRiverX < right) {
        drawRiverSegment(lowerRiverX, riverYLower, TileTextures.lowerRiver, lowerRiverClipLeft, lowerRiverClipRight);
      }
    }

    const vciDraw = volcanoCenterInternalPx(ts);
    const volcanoCenterX = vciDraw.x;
    const volcanoCenterY = vciDraw.y;
    const VOLCANO_RADIUS_PX = (VOLCANO_TILE1_DIAMETER_TILES / 2) * ts;  // volcano_tile1 radius
    const volcanoTileRadiusBase = VOLCANO_RADIUS_PX * (1484 / 1500);
    const volcanoPhase = 0.5 + 0.5 * Math.sin(time * 0.15);
    const volcanoTileRadiusPx = Math.min(
      VOLCANO_RADIUS_PX,
      volcanoTileRadiusBase + (VOLCANO_RADIUS_PX - volcanoTileRadiusBase - 10) * volcanoPhase
    );
    if (worldDiscInView(volcanoCenterX, volcanoCenterY, VOLCANO_RADIUS_PX, left, top, right, bottom)) {
      MapPerf.drawWorldPatternDisc(
        ctx,
        volcanoCenterX,
        volcanoCenterY,
        VOLCANO_RADIUS_PX,
        TileTextures.volcanoTile1,
        camX,
        camY,
        scale,
        screenW,
        screenH
      );
    }
    if (worldDiscInView(volcanoCenterX, volcanoCenterY, volcanoTileRadiusPx, left, top, right, bottom)) {
      MapPerf.drawWorldPatternDisc(
        ctx,
        volcanoCenterX,
        volcanoCenterY,
        volcanoTileRadiusPx,
        TileTextures.volcanoTile,
        camX,
        camY,
        scale,
        screenW,
        screenH
      );
    }

    const volcanoCircleTexture = TileTextures.volcanoTiles || TileTextures.volcanoTile;
    const volcanoCirclePulse = 0.9 + 0.1 * volcanoPhase;
    if (volcanoCircleTexture) {
      for (const circle of this.volcanoCircles) {
        const baseR = circle.w / 2;
        const circleRadius = baseR * volcanoCirclePulse;
        if (!worldDiscInView(circle.x, circle.y, circleRadius, left, top, right, bottom)) continue;
        MapPerf.drawWorldPatternDisc(
          ctx,
          circle.x,
          circle.y,
          circleRadius,
          volcanoCircleTexture,
          camX,
          camY,
          scale,
          screenW,
          screenH
        );
      }
    }

    const sx = (volcanoCenterX - camX) * scale + screenW / 2;
    const sy = (volcanoCenterY - camY) * scale + screenH / 2;
    for (let li = 0; li < VOLCANO_CENTER_STACK_LAYERS.length; li++) {
      const L = VOLCANO_CENTER_STACK_LAYERS[li];
      const rPx = (L.dTiles * ts) / 2;
      if (!worldDiscInView(volcanoCenterX, volcanoCenterY, rPx, left, top, right, bottom)) continue;
      const sr = rPx * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fillStyle = L.color;
      ctx.fill();
    }

    // Wave layer: upper_wave.png and lower_wave.png on top of rivers, moving right at 1.5 tiles/sec
    const WAVE_SPEED = TILE_SIZE * 1.5;  // 150 px/sec
    const WAVE_IMG_W = 300;
    const WAVE_IMG_H = 700;
    const WAVE_OFFSET_Y = 40;  // push waves down to fit inside river
    const WAVE_SPACING = 250;
    const waveDw = WAVE_IMG_W * scale;
    const waveDh = WAVE_IMG_H * scale;
    const waveInView = (wx, wy) => wx + WAVE_IMG_W > left && wx < right && wy + WAVE_IMG_H > top && wy < bottom;
    // Clip waves at river boundary so they disappear right where the river ends
    // Always visible: use image when loaded, else draw fallback wave pattern
    const drawWavesOnRiver = (riverY, waveImg, direction, riverClipLeft, riverClipRight) => {
      const riverTotalW = riverClipRight - riverClipLeft;
      const waveY = riverY + WAVE_OFFSET_Y;
      // Cover full river: direction>0 flows right (k positive = right), direction<0 flows left (k negative = left)
      const kStart = direction > 0
        ? -Math.ceil(WAVE_IMG_W / WAVE_SPACING)
        : -Math.ceil(riverTotalW / WAVE_SPACING) - Math.ceil(WAVE_IMG_W / WAVE_SPACING);
      const kEnd = direction > 0
        ? Math.ceil(riverTotalW / WAVE_SPACING) + Math.ceil(WAVE_IMG_W / WAVE_SPACING)
        : Math.ceil(WAVE_IMG_W / WAVE_SPACING) + 1;
      // Wrap time-based phase so waves loop endlessly (avoids overflow, ensures continuous flow)
      const phase = ((time * WAVE_SPEED) % WAVE_SPACING + WAVE_SPACING) % WAVE_SPACING;
      const baseOffset = direction > 0 ? phase : -phase;
      for (let k = kStart; k < kEnd; k++) {
        const offset = baseOffset + k * WAVE_SPACING;
        const waveWorldX = direction > 0
          ? riverClipLeft + offset
          : riverClipRight - WAVE_IMG_W + offset;  // leftward: wave right edge at boundary, offset negative
        const waveLeft = waveWorldX;
        const waveRight = waveWorldX + WAVE_IMG_W;
        const clipLeft = Math.max(waveLeft, riverClipLeft);
        const clipRight = Math.min(waveRight, riverClipRight);
        if (clipLeft >= clipRight) continue;  // wave fully past river end
        if (waveInView(clipLeft, waveY)) {
          const sy = (waveY - camY) * scale + screenH / 2;
          const destX = (clipLeft - camX) * scale + screenW / 2;
          const destW = (clipRight - clipLeft) * scale;
          if (waveImg) {
            const srcX = clipLeft - waveLeft;
            const srcW = clipRight - clipLeft;
            ctx.drawImage(waveImg, srcX, 0, srcW, WAVE_IMG_H, destX, sy, destW, waveDh);
          } else {
            ctx.save();
            ctx.globalAlpha = 0.4 + 0.15 * Math.sin(time * 2 + k * 0.5);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.fillRect(destX, sy, destW, waveDh);
            ctx.restore();
          }
        }
      }
    };
    drawWavesOnRiver(riverYUpper, TileTextures.upperWave, 1, upperRiverClipLeft, upperRiverClipRight);
    drawWavesOnRiver(riverYLower, TileTextures.lowerWave, -1, lowerRiverClipLeft, lowerRiverClipRight);

    // Lake layer: lake_floor base, lake_tile pulsating, inner circles (pulsating in sync), small circles (fixed 25px)
    // lakePhase from ocean layer (LAKE_PULSE_FREQ); each lake has its own floorRadius, tileRadiusMin/Max
    const lakeFloorTexture = TileTextures.lakeFloorTile;
    const lakeFloorColor = '#ADA439';  // fallback color from lake_floor_tile.png

    const drawLakeFloorCircle = (lake, radiusPx, texture) => {
      const lx = lake.x - radiusPx;
      const ly = lake.y - radiusPx;
      if (lx + radiusPx * 2 > left && lx < right && ly + radiusPx * 2 > top && ly < bottom) {
        ctx.save();
        const circleScreenX = (lake.x - camX) * scale + screenW / 2;
        const circleScreenY = (lake.y - camY) * scale + screenH / 2;
        const circleScreenR = radiusPx * scale;
        const circleScreenLeft = (lx - camX) * scale + screenW / 2;
        const circleScreenTop = (ly - camY) * scale + screenH / 2;
        ctx.beginPath();
        ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(circleScreenLeft, circleScreenTop);
        ctx.scale(scale, scale);
        if (texture) {
          ctx.fillStyle = MapPerf.getCachedPattern(ctx, texture);
          ctx.fillRect(0, 0, radiusPx * 2, radiusPx * 2);
        } else {
          ctx.fillStyle = lakeFloorColor;
          ctx.fillRect(0, 0, radiusPx * 2, radiusPx * 2);
        }
        ctx.restore();
      }
    };

    const drawLakeTileCircle = (lake, radiusPx, texture) => {
      const lx = lake.x - radiusPx;
      const ly = lake.y - radiusPx;
      if (lx + radiusPx * 2 > left && lx < right && ly + radiusPx * 2 > top && ly < bottom) {
        ctx.save();
        const circleScreenX = (lake.x - camX) * scale + screenW / 2;
        const circleScreenY = (lake.y - camY) * scale + screenH / 2;
        const circleScreenR = radiusPx * scale;
        const circleScreenLeft = (lx - camX) * scale + screenW / 2;
        const circleScreenTop = (ly - camY) * scale + screenH / 2;
        ctx.beginPath();
        ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(circleScreenLeft, circleScreenTop);
        ctx.scale(scale, scale);
        if (texture) {
          ctx.fillStyle = MapPerf.getCachedPattern(ctx, texture);
          ctx.fillRect(0, 0, radiusPx * 2, radiusPx * 2);
        } else {
          ctx.fillStyle = lakeTileColor;
          ctx.fillRect(0, 0, radiusPx * 2, radiusPx * 2);
        }
        ctx.restore();
      }
    };

    for (const lake of this.lakes) {
      const lakeTileRadiusPx = lake.tileRadiusMin + (lake.tileRadiusMax - lake.tileRadiusMin) * lakePhase;
      // 1. Lake floor base (below lake)
      drawLakeFloorCircle(lake, lake.floorRadius, lakeFloorTexture);
      // 2. Lake tile: pulsating
      drawLakeTileCircle(lake, lakeTileRadiusPx, lakeTileTexture);

      // 3. Inner circles: smaller, pulsate in sync with lake_tile
      if (lake.innerCircles && lake.innerCircles.length) {
        const lakeCirclePulse = 0.9 + 0.1 * lakePhase;
        for (const circle of lake.innerCircles) {
          const circleBaseRadius = circle.w / 2;
          const circleRadius = circleBaseRadius * lakeCirclePulse;
          const clx = circle.x - circleRadius;
          const cly = circle.y - circleRadius;
          if (clx + circleRadius * 2 > left && clx < right && cly + circleRadius * 2 > top && cly < bottom) {
            ctx.save();
            const circleScreenX = (circle.x - camX) * scale + screenW / 2;
            const circleScreenY = (circle.y - camY) * scale + screenH / 2;
            const circleScreenR = circleRadius * scale;
            const circleScreenLeft = (clx - camX) * scale + screenW / 2;
            const circleScreenTop = (cly - camY) * scale + screenH / 2;
            ctx.beginPath();
            ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
            ctx.clip();
            ctx.translate(circleScreenLeft, circleScreenTop);
            ctx.scale(scale, scale);
            if (lakeTileTexture) {
              ctx.fillStyle = MapPerf.getCachedPattern(ctx, lakeTileTexture);
              ctx.fillRect(0, 0, circleRadius * 2, circleRadius * 2);
            } else {
              ctx.fillStyle = lakeTileColor;
              ctx.fillRect(0, 0, circleRadius * 2, circleRadius * 2);
            }
            ctx.restore();
          }
        }
      }

      // 4. Small circles: 25px radius, fixed size (no pulsation), same color as lake_tile.png
      if (lake.edgeCircles && lake.edgeCircles.length) {
        const edgeR = 25;
        for (const circle of lake.edgeCircles) {
          const clx = circle.x - edgeR;
          const cly = circle.y - edgeR;
          if (clx + edgeR * 2 > left && clx < right && cly + edgeR * 2 > top && cly < bottom) {
            ctx.save();
            const circleScreenX = (circle.x - camX) * scale + screenW / 2;
            const circleScreenY = (circle.y - camY) * scale + screenH / 2;
            const circleScreenR = Math.max(4, edgeR * scale);
            ctx.beginPath();
            ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
            ctx.clip();
            const circleScreenLeft = (clx - camX) * scale + screenW / 2;
            const circleScreenTop = (cly - camY) * scale + screenH / 2;
            ctx.translate(circleScreenLeft, circleScreenTop);
            ctx.scale(scale, scale);
            if (lakeTileTexture) {
              ctx.fillStyle = MapPerf.getCachedPattern(ctx, lakeTileTexture);
              ctx.fillRect(0, 0, edgeR * 2, edgeR * 2);
            } else {
              ctx.fillStyle = lakeTileColor;
              ctx.fillRect(0, 0, edgeR * 2, edgeR * 2);
            }
            ctx.restore();
          }
        }
      }

      // 5. Islands: base circle (3 tiles, lake_floor_tile) + top circle (island_tile), on top of lake
      const lakeIslands = lake.islands || (lake.island ? [lake.island] : []);
      for (const island of lakeIslands) {
        const ISLAND_BASE_RADIUS = 3 * ts + 10;   // 3 tiles + 10 px
        const ISLAND_TOP_RADIUS = 258;
        const islandCx = island.x;
        const islandCy = island.y;
        const islandLeft = islandCx - ISLAND_BASE_RADIUS;
        const islandTop = islandCy - ISLAND_BASE_RADIUS;
        if (islandLeft + ISLAND_BASE_RADIUS * 2 > left && islandLeft < right && islandTop + ISLAND_BASE_RADIUS * 2 > top && islandTop < bottom) {
          // Base circle: 3 tiles radius, lake_floor_tile.png (pixel-clipping)
          const circleScreenX = (islandCx - camX) * scale + screenW / 2;
          const circleScreenY = (islandCy - camY) * scale + screenH / 2;
          const circleScreenR = ISLAND_BASE_RADIUS * scale;
          const circleScreenLeft = (islandLeft - camX) * scale + screenW / 2;
          const circleScreenTop = (islandTop - camY) * scale + screenH / 2;
          ctx.save();
          ctx.beginPath();
          ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
          ctx.clip();
          ctx.translate(circleScreenLeft, circleScreenTop);
          ctx.scale(scale, scale);
          if (lakeFloorTexture) {
            ctx.fillStyle = MapPerf.getCachedPattern(ctx, lakeFloorTexture);
            ctx.fillRect(0, 0, ISLAND_BASE_RADIUS * 2, ISLAND_BASE_RADIUS * 2);
          } else {
            ctx.fillStyle = lakeFloorColor;
            ctx.fillRect(0, 0, ISLAND_BASE_RADIUS * 2, ISLAND_BASE_RADIUS * 2);
          }
          ctx.restore();
          // Top circle: island_tile.png (pixel-clipping)
          const islandTileTexture = TileTextures.islandTile;
          const islandTileColor = '#d4a84b';
          const topLeft = islandCx - ISLAND_TOP_RADIUS;
          const topTop = islandCy - ISLAND_TOP_RADIUS;
          const topScreenLeft = (topLeft - camX) * scale + screenW / 2;
          const topScreenTop = (topTop - camY) * scale + screenH / 2;
          const topScreenR = ISLAND_TOP_RADIUS * scale;
          ctx.save();
          ctx.beginPath();
          ctx.arc(circleScreenX, circleScreenY, topScreenR, 0, Math.PI * 2);
          ctx.clip();
          ctx.translate(topScreenLeft, topScreenTop);
          ctx.scale(scale, scale);
          if (islandTileTexture) {
            ctx.fillStyle = MapPerf.getCachedPattern(ctx, islandTileTexture);
            ctx.fillRect(0, 0, ISLAND_TOP_RADIUS * 2, ISLAND_TOP_RADIUS * 2);
          } else {
            ctx.fillStyle = islandTileColor;
            ctx.fillRect(0, 0, ISLAND_TOP_RADIUS * 2, ISLAND_TOP_RADIUS * 2);
          }
          ctx.restore();
        }
      }
    }

    // Ice patches: ice_base fixed; ice_top oscillates default dia → 1730px max → default; slower pulse (lower ICE_PULSE_FREQ)
    const ICE_PULSE_FREQ = Math.PI / 2;
    const icePhase = 0.5 + 0.5 * Math.sin(time * ICE_PULSE_FREQ - Math.PI / 2);
    const iceBaseTexture = TileTextures.iceBaseTile;
    const iceTopTexture = TileTextures.iceTopTile;
    const iceBaseColor = '#E8F4FC';
    const iceTopColor = '#B8E4F5';
    const drawTextureBlobCircle = (cx, cy, radiusPx, texture, fallbackColor) => {
      const lx = cx - radiusPx;
      const ly = cy - radiusPx;
      if (lx + radiusPx * 2 > left && lx < right && ly + radiusPx * 2 > top && ly < bottom) {
        ctx.save();
        const circleScreenX = (cx - camX) * scale + screenW / 2;
        const circleScreenY = (cy - camY) * scale + screenH / 2;
        const circleScreenR = radiusPx * scale;
        const circleScreenLeft = (lx - camX) * scale + screenW / 2;
        const circleScreenTop = (ly - camY) * scale + screenH / 2;
        ctx.beginPath();
        ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(circleScreenLeft, circleScreenTop);
        ctx.scale(scale, scale);
        if (texture) {
          ctx.fillStyle = MapPerf.getCachedPattern(ctx, texture) || fallbackColor;
        } else {
          ctx.fillStyle = fallbackColor;
        }
        ctx.fillRect(0, 0, radiusPx * 2, radiusPx * 2);
        ctx.restore();
      }
    };
    for (const ice of this.icePatches) {
      drawTextureBlobCircle(ice.x, ice.y, ice.radius, iceBaseTexture, iceBaseColor);
      const topNominal = ice.topRadius;
      const topMaxDia = ice.topMaxDiameterPx ?? 1730;
      const rTopMax = topMaxDia / 2;
      const iceTopMargin = 4;
      const maxTopInsideBase = ice.radius - iceTopMargin;
      const iceTopRadiusPx = Math.min(
        maxTopInsideBase,
        topNominal + (rTopMax - topNominal) * icePhase
      );
      const iceTopScale = iceTopRadiusPx / topNominal;
      drawTextureBlobCircle(ice.x, ice.y, iceTopRadiusPx, iceTopTexture, iceTopColor);
      if (ice.innerCircles && ice.innerCircles.length) {
        for (const circle of ice.innerCircles) {
          const circleRadius = (circle.w / 2) * iceTopScale;
          drawTextureBlobCircle(circle.x, circle.y, circleRadius, iceTopTexture, iceTopColor);
        }
      }
      if (ice.edgeCircles && ice.edgeCircles.length) {
        for (const circle of ice.edgeCircles) {
          const er = circle.w / 2;
          drawTextureBlobCircle(circle.x, circle.y, er, iceTopTexture, iceTopColor);
        }
      }
    }

    // Mud patches: mud_top default radius = base − 20px; expands to base − 7px
    const MUD_TOP_DEFAULT_INSET_PX = 20;
    const MUD_TOP_MAX_INSET_PX = 7;
    const MUD_PULSE_FREQ = Math.PI / 4.75;
    const mudPhase = 0.5 + 0.5 * Math.sin(time * MUD_PULSE_FREQ - Math.PI / 2);
    const mudBaseTexture = TileTextures.mudBaseTile;
    const mudTopTexture = TileTextures.mudTopTile;
    const mudBaseColor = '#6b5344';
    const mudTopColor = '#8b7355';
    for (const mud of this.mudPatches) {
      drawTextureBlobCircle(mud.x, mud.y, mud.radius, mudBaseTexture, mudBaseColor);
      const mudTopRefR = mud.radius - MUD_TOP_DEFAULT_INSET_PX;
      const mudTopExpandR = mud.radius - MUD_TOP_MAX_INSET_PX;
      const mudTopRadiusPx = mudTopRefR + (mudTopExpandR - mudTopRefR) * mudPhase;
      const mudTopScale = mudTopRadiusPx / mudTopRefR;
      drawTextureBlobCircle(mud.x, mud.y, mudTopRadiusPx, mudTopTexture, mudTopColor);
      if (mud.innerCircles && mud.innerCircles.length) {
        for (const circle of mud.innerCircles) {
          const circleRadius = (circle.w / 2) * mudTopScale;
          drawTextureBlobCircle(circle.x, circle.y, circleRadius, mudTopTexture, mudTopColor);
        }
      }
      if (mud.edgeCircles && mud.edgeCircles.length) {
        for (const circle of mud.edgeCircles) {
          const er = circle.w / 2;
          drawTextureBlobCircle(circle.x, circle.y, er, mudTopTexture, mudTopColor);
        }
      }
    }

    // Water spots (before hills: hills draw on top where they overlap). Lake_tile fill, green contour.
    for (let wi = 0; wi < this.waterSpots.length; wi++) {
      const ws = this.waterSpots[wi];
      const r = ws.radius;
      const lx = ws.x - r;
      const ly = ws.y - r;
      if (lx + r * 2 > left && lx < right && ly + r * 2 > top && ly < bottom) {
        const circleScreenX = (ws.x - camX) * scale + screenW / 2;
        const circleScreenY = (ws.y - camY) * scale + screenH / 2;
        const circleScreenR = r * scale;
        const circleScreenLeft = (lx - camX) * scale + screenW / 2;
        const circleScreenTop = (ly - camY) * scale + screenH / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(circleScreenLeft, circleScreenTop);
        ctx.scale(scale, scale);
        let spotFill = lakeTileColor;
        if (lakeTileTexture && (lakeTileTexture.complete === undefined || lakeTileTexture.complete)) {
          try {
            const pat = MapPerf.getCachedPattern(ctx, lakeTileTexture);
            if (pat) spotFill = pat;
          } catch (e) {
            /* keep solid */
          }
        }
        ctx.fillStyle = spotFill;
        ctx.fillRect(0, 0, r * 2, r * 2);
        ctx.restore();
        ctx.beginPath();
        ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
        ctx.strokeStyle = WATER_SPOT_CONTOUR_COLOR;
        ctx.lineWidth =
          typeof mapFeatureContourLineWidthScreenPx === 'function'
            ? mapFeatureContourLineWidthScreenPx(scale, WATER_SPOT_CONTOUR_LINE_WIDTH, screenW)
            : WATER_SPOT_CONTOUR_LINE_WIDTH;
        ctx.stroke();
      }
    }

    // Lava lakes + volcano small circles (food draws after these — see below).
    const lavaPhasePreHills = 0.5 + 0.5 * Math.sin(time * 0.6);
    const lavaBoundaryTexturePreHills =
      TileTextures.volcanoTiles || TileTextures.volcanoTile1 || TileTextures.volcanoTile;
    const lavaTileTex = TileTextures.lavaTile;
    const tSpotsPreHills = time * 5.5;
    const lavaLakes = this.lavaLakes;
    const edgeR = 25;
    for (let li = 0; li < lavaLakes.length; li++) {
      const lake = lavaLakes[li];
      const boundaryR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
      const lakeCullR = lavaLakeDrawCoverageRadiusPx(lake, ts);
      if (
        lake.x + lakeCullR < left ||
        lake.x - lakeCullR > right ||
        lake.y + lakeCullR < top ||
        lake.y - lakeCullR > bottom
      ) {
        continue;
      }
        if (lavaBoundaryTexturePreHills) {
          MapPerf.drawWorldPatternDisc(
            ctx,
            lake.x,
            lake.y,
            boundaryR,
            lavaBoundaryTexturePreHills,
            camX,
            camY,
            scale,
            screenW,
            screenH
          );
        }
        if (lavaTileTex) {
          const lavaRadiusMin = boundaryR - 8;
          const lavaRadiusMax = boundaryR + 8;
          const lakeRadius = lavaRadiusMin + (lavaRadiusMax - lavaRadiusMin) * lavaPhasePreHills;
          MapPerf.drawWorldPatternDisc(
            ctx,
            lake.x,
            lake.y,
            lakeRadius,
            lavaTileTex,
            camX,
            camY,
            scale,
            screenW,
            screenH
          );
          const innerCircles = lake.innerCircles;
          if (innerCircles && innerCircles.length) {
            const innerPulse = 0.9 + 0.1 * lavaPhasePreHills;
            for (let ci = 0; ci < innerCircles.length; ci++) {
              const circle = innerCircles[ci];
              const circleRadius = (circle.w / 2) * innerPulse;
              MapPerf.drawWorldPatternDisc(
                ctx,
                circle.x,
                circle.y,
                circleRadius,
                lavaTileTex,
                camX,
                camY,
                scale,
                screenW,
                screenH
              );
            }
          }
          const spots = lake.spots;
          if (spots && spots.length) {
            const maxSpotSize = (lake.w / 2) * 0.35 * scale;
            const lakeCx = (lake.x - camX) * scale + screenW / 2;
            const lakeCy = (lake.y - camY) * scale + screenH / 2;
            const halfW = (lake.w / 2) * scale;
            const halfH = (lake.h / 2) * scale;
            ctx.fillStyle = LAVA_POP_FILL;
            ctx.beginPath();
            for (let si = 0; si < spots.length; si++) {
              const s = spots[si];
              const spotPulse = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(tSpotsPreHills * 0.9 + s.phase));
              const spotR = (maxSpotSize * spotPulse) / 2;
              if (spotR < 0.5) continue;
              const px = lakeCx + s.ox * halfW;
              const py = lakeCy + s.oy * halfH;
              ctx.moveTo(px + spotR, py);
              ctx.arc(px, py, spotR, 0, Math.PI * 2);
            }
            ctx.fill();
          }
          const edgeCircles = lake.edgeCircles;
          if (edgeCircles && edgeCircles.length) {
            for (let ei = 0; ei < edgeCircles.length; ei++) {
              const circle = edgeCircles[ei];
              if (
                circle.x + edgeR < left ||
                circle.x - edgeR > right ||
                circle.y + edgeR < top ||
                circle.y - edgeR > bottom
              ) {
                continue;
              }
              MapPerf.drawWorldPatternDisc(
                ctx,
                circle.x,
                circle.y,
                edgeR,
                lavaTileTex,
                camX,
                camY,
                scale,
                screenW,
                screenH
              );
            }
          }
        }
    }
    const smallCircleTexturePreHills = TileTextures.volcanoTiles || TileTextures.volcanoTile;
    const volcanoTileColorPreHills = '#8B7355';
    const smallCircles = this.volcanoSmallCircles;
    for (let sci = 0; sci < smallCircles.length; sci++) {
      const circle = smallCircles[sci];
      const cr = circle.w / 2;
      if (
        circle.x + cr < left ||
        circle.x - cr > right ||
        circle.y + cr < top ||
        circle.y - cr > bottom
      ) {
        continue;
      }
      if (
        smallCircleTexturePreHills &&
        MapPerf.drawWorldPatternDisc(
          ctx,
          circle.x,
          circle.y,
          cr,
          smallCircleTexturePreHills,
          camX,
          camY,
          scale,
          screenW,
          screenH
        )
      ) {
        continue;
      }
      const circleScreenX = (circle.x - camX) * scale + screenW / 2;
      const circleScreenY = (circle.y - camY) * scale + screenH / 2;
      const circleScreenR = Math.max(4, cr * scale);
      ctx.beginPath();
      ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
      ctx.fillStyle = volcanoTileColorPreHills;
      ctx.fill();
    }

    // Diving player sits under food, hills, spawners, and later overlay props.
    if (drawHooks && typeof drawHooks.drawPlayerBelowFood === 'function') {
      drawHooks.drawPlayerBelowFood(ctx);
    }

    if (typeof drawMapVenomProjectiles === 'function') {
      drawMapVenomProjectiles(ctx, this, camera, time, left, top, right, bottom, 'underFood');
    }

    if (drawHooks && typeof drawHooks.drawGroundInk === 'function') {
      drawHooks.drawGroundInk(ctx, camera, time);
    }

    // Holes / whirlpools: above terrain fluids; below food and rolled snowballs.
    this.drawHoles(ctx, camera, left, top, right, bottom);
    this.drawWhirlpools(ctx, camera, time, left, top, right, bottom);

    // All food sprites — above lava lakes/pops, lava inner/edge circles, and volcano small circles; below hills.
    if (drawFoodInMap && typeof FoodSystem !== 'undefined') {
      FoodSystem.draw(ctx, this, camera, pelletT, left, top, right, bottom, null, playerTier);
    }
    if (drawHooks && typeof drawHooks.drawWorldBelowHills === 'function') {
      drawHooks.drawWorldBelowHills(ctx, camera, time, left, top, right, bottom);
    }

    const drawFiresAboveTerrain = (targetCtx) => {
      if (!drawDynamicWorld) return;
      if (drawHooks && drawHooks.skipFires) return;
      const hideFireId = drawHooks && drawHooks.hideFireId != null ? drawHooks.hideFireId : null;
      this.drawFires(targetCtx, camera, time, left, top, right, bottom, hideFireId);
    };

    // Player + hills + spawners (order depends on terrain-climbing animals).
    const climbMode = drawHooks && drawHooks.terrainClimbMode;

    if (!climbMode && drawHooks && typeof drawHooks.drawFoodBeforePlayer === 'function') {
      drawHooks.drawFoodBeforePlayer(ctx);
    }
    if (!climbMode && drawHooks && typeof drawHooks.drawPlayerBelowHills === 'function') {
      drawHooks.drawPlayerBelowHills(ctx);
    }

    const spawnerCullR = (sp) =>
      resourceSpawnerCoverageRadiusPx(sp) * (1 + RESOURCE_SPAWNER_PULSE_DIAMETER_EXTRA);
    const drawResourceSpawnerList = (targetCtx, list, mainFill, satelliteRgba, contourStroke, contourW) => {
      if (!list || !list.length) return;
      const visible = this._getCircleListForViewport(list, left, top, right, bottom, spawnerCullR);
      const tSp = time * RESOURCE_SPAWNER_PULSE_TSPOTS;
      for (let si = 0; si < visible.length; si++) {
        const sp = visible[si];
        const mainSr = sp.mainRadiusPx * scale;
        const circleScreenX = (sp.cx - camX) * scale + screenW / 2;
        const circleScreenY = (sp.cy - camY) * scale + screenH / 2;
        targetCtx.fillStyle = mainFill;
        targetCtx.beginPath();
        targetCtx.arc(circleScreenX, circleScreenY, mainSr, 0, Math.PI * 2);
        targetCtx.fill();
        targetCtx.beginPath();
        targetCtx.arc(circleScreenX, circleScreenY, mainSr, 0, Math.PI * 2);
        targetCtx.strokeStyle = contourStroke;
        targetCtx.lineWidth = contourW;
        targetCtx.stroke();

        targetCtx.fillStyle = satelliteRgba;
        for (let ci = 0; ci < 4; ci++) {
          const cr = resourceSpawnerSatelliteCenterWorld(sp, ci);
          const ph = BUSH_PULSE_PHASE_BY_CORNER[ci];
          const pulse =
            1 +
            RESOURCE_SPAWNER_PULSE_DIAMETER_EXTRA *
              (0.5 +
                0.5 * Math.sin(tSp * RESOURCE_SPAWNER_PULSE_SIN_SCALE + ph + sp.pulsePhase));
          const rPx = resourceSpawnerSatelliteDrawBaseRadiusPx(sp, ci) * pulse;
          const sx = (cr.x - camX) * scale + screenW / 2;
          const sy = (cr.y - camY) * scale + screenH / 2;
          const sr = rPx * scale;
          targetCtx.beginPath();
          targetCtx.arc(sx, sy, sr, 0, Math.PI * 2);
          targetCtx.fill();
        }
      }
    };
    const hillsInView = this._getHillsForViewport(left, top, right, bottom);
    const drawNonRockHills = () => {
      for (let hi = 0; hi < hillsInView.length; hi++) {
        const hill = hillsInView[hi];
        const hb = hill.biome;
        if (hb !== BIOMES.OCEAN && hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
        const bumps = getHillBumps(hill);
        const vb = hill._viewBounds;
        if (vb && (vb.maxX < left || vb.minX > right || vb.maxY < top || vb.minY > bottom)) continue;
        if (!hill.isRock) {
          drawHillBody(ctx, hb, false, hill.x, hill.y, hill.radius, camX, camY, scale, screenW, screenH);
        }
        for (let bi = 0; bi < bumps.length; bi++) {
          const b = bumps[bi];
          if (b.isRock) continue;
          drawHillBody(ctx, hb, false, b.x, b.y, b.radius, camX, camY, scale, screenW, screenH);
        }
      }
    };
    const drawRockHills = (targetCtx) => {
      const c = targetCtx || ctx;
      for (let hi = 0; hi < hillsInView.length; hi++) {
        const hill = hillsInView[hi];
        const hb = hill.biome;
        if (hb !== BIOMES.OCEAN && hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
        const bumps = getHillBumps(hill);
        const vb = hill._viewBounds;
        if (vb && (vb.maxX < left || vb.minX > right || vb.maxY < top || vb.minY > bottom)) continue;
        if (hill.isRock) {
          drawHillBody(c, hb, true, hill.x, hill.y, hill.radius, camX, camY, scale, screenW, screenH);
        }
        for (let bi = 0; bi < bumps.length; bi++) {
          const b = bumps[bi];
          if (!b.isRock) continue;
          drawHillBody(c, hb, true, b.x, b.y, b.radius, camX, camY, scale, screenW, screenH);
        }
      }
    };
    const drawClimberContoursAndFood = (targetCtx) => {
      const landRockGroups = this._landRockContourGroups || [];
      for (let gi = 0; gi < landRockGroups.length; gi++) {
        const g = landRockGroups[gi];
        const b = g.bounds;
        if (b.maxX < left || b.minX > right || b.maxY < top || b.minY > bottom) continue;
        strokeUnionOceanContourSegments(
          targetCtx,
          g.segments,
          camX,
          camY,
          scale,
          screenW,
          screenH,
          HILL_ROCK_CONTOUR_COLOR,
          hillContourLw
        );
      }

      const oceanGroups = this._oceanContourGroups || [];
      for (let gi = 0; gi < oceanGroups.length; gi++) {
        const g = oceanGroups[gi];
        const b = g.bounds;
        if (b.maxX < left || b.minX > right || b.maxY < top || b.minY > bottom) continue;
        strokeUnionOceanContourSegments(
          targetCtx,
          g.segments,
          camX,
          camY,
          scale,
          screenW,
          screenH,
          HILL_OCEAN_ROCK_CONTOUR_COLOR,
          hillContourLw
        );
      }

      if (typeof FoodSystem !== 'undefined') {
        FoodSystem.drawFruitTrees(targetCtx, this, camera, pelletT, left, top, right, bottom);
        FoodSystem.drawMushroomBushes(targetCtx, this, camera, pelletT, left, top, right, bottom, {
          underBerryBushOnly: true
        }, playerTier);
        FoodSystem.drawHealingStones(targetCtx, this, camera, pelletT, left, top, right, bottom);
      }
    };

    if (climbMode) {
      drawNonRockHills();
      drawRockHills(ctx);
      drawClimberContoursAndFood(ctx);
      climberOverlayBeforePlayer = (overlayCtx) => {
        drawResourceSpawnerList(
          overlayCtx,
          this.berrySpawners,
          BERRY_SPAWNER_FILL,
          BERRY_SPAWNER_SATELLITE_RGBA,
          WATER_SPOT_CONTOUR_COLOR,
          hillContourLw
        );
        drawResourceSpawnerList(
          overlayCtx,
          this.planktonSpawners,
          PLANKTON_SPAWNER_FILL,
          PLANKTON_SPAWNER_SATELLITE_RGBA,
          HILL_OCEAN_ROCK_CONTOUR_COLOR,
          hillContourLw
        );
        if (drawDynamicWorld) this.drawCobwebs(overlayCtx, camera, left, top, right, bottom);
      };
      climberOverlayFinish = (overlayCtx) => {
        drawFiresAboveTerrain(overlayCtx);
        if (typeof FoodSystem !== 'undefined' && FoodSystem.drawGorillaThrows) {
          FoodSystem.drawGorillaThrows(overlayCtx, this, camera, pelletT, left, top, right, bottom, playerTier);
        }
      };
    } else {
      drawNonRockHills();
      drawRockHills();
      drawClimberContoursAndFood(ctx);
      drawResourceSpawnerList(
        ctx,
        this.berrySpawners,
        BERRY_SPAWNER_FILL,
        BERRY_SPAWNER_SATELLITE_RGBA,
        WATER_SPOT_CONTOUR_COLOR,
        hillContourLw
      );
      drawResourceSpawnerList(
        ctx,
        this.planktonSpawners,
        PLANKTON_SPAWNER_FILL,
        PLANKTON_SPAWNER_SATELLITE_RGBA,
        HILL_OCEAN_ROCK_CONTOUR_COLOR,
        hillContourLw
      );
      if (drawDynamicWorld) this.drawCobwebs(ctx, camera, left, top, right, bottom);
      drawFiresAboveTerrain(ctx);
      if (typeof FoodSystem !== 'undefined' && FoodSystem.drawGorillaThrows) {
        FoodSystem.drawGorillaThrows(ctx, this, camera, pelletT, left, top, right, bottom, playerTier);
      }
    }

    // Berry bushes: drawn in drawBerryBushesLayer (game.js) after map.draw.
    return { beforePlayer: climberOverlayBeforePlayer, afterPlayer: climberOverlayFinish };
  }

  drawMinimap(ctx, playerX, playerY, showChunkBorders, showChunkTiers, buildStaticOnly, showFruitTrees, showBushLabels) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const scaleX = w / this.width;
    const scaleY = h / this.height;
    const ts = this.tileSize;
    const tiersOn = !!showChunkTiers;
    if (!buildStaticOnly) {
      this._minimapStaticCache = this._minimapStaticCache || {};
      const cacheKey = `${tiersOn ? 'tiers-on' : 'tiers-off'}-mm18`;
      let cache = this._minimapStaticCache[cacheKey];
      if (!cache || cache.width !== w || cache.height !== h) {
        cache = document.createElement('canvas');
        cache.width = w;
        cache.height = h;
        const cctx = cache.getContext('2d');
        if (cctx) {
          this.drawMinimap(cctx, playerX, playerY, showChunkBorders, showChunkTiers, true, false, false);
          this._minimapStaticCache[cacheKey] = cache;
        } else {
          cache = null;
        }
      }
      if (cache) {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(cache, 0, 0, w, h);
        if (showFruitTrees) this._drawMinimapFruitTrees(ctx, scaleX, scaleY);
        if (showBushLabels && typeof FoodSystem !== 'undefined') {
          FoodSystem.drawMinimapBushLabels(ctx, this, scaleX, scaleY);
        }
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(playerX * scaleX, playerY * scaleY, 3 * (1 - 0.0667), 0, Math.PI * 2);
        ctx.fill();
        return;
      }
    }

    if (buildStaticOnly) {
      ctx.clearRect(0, 0, w, h);
    }

    const pxW = Math.max(1, Math.ceil(ts * scaleX));
    const pxH = Math.max(1, Math.ceil(ts * scaleY));
    for (let ty = 0; ty < this.tilesH; ty++) {
      for (let tx = 0; tx < this.tilesW; tx++) {
        const biome = this.getTileBiome(tx, ty);
        const dx = (tx * ts) * scaleX;
        const dy = (ty * ts) * scaleY;
        if (biome === BIOMES.LAVA) continue;
        if (biome === BIOMES.OCEAN || biome === BIOMES.RIVER) continue;
        ctx.globalAlpha = 1;
        if (biome === BIOMES.LAND) ctx.fillStyle = MINIMAP_LAND_OVERLAY_RGBA;
        else if (biome === BIOMES.ARCTIC) ctx.fillStyle = MINIMAP_ARCTIC_OVERLAY_RGBA;
        else ctx.fillStyle = MINIMAP_LAND_OVERLAY_RGBA;
        ctx.fillRect(dx, dy, pxW + 1, pxH + 1);
      }
    }

    const vciMm = volcanoCenterInternalPx(ts);
    const volcanoCenterX = vciMm.x;
    const volcanoCenterY = vciMm.y;
    const VOLCANO_RADIUS_PX = (VOLCANO_TILE1_DIAMETER_TILES / 2) * ts;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(volcanoCenterX * scaleX, volcanoCenterY * scaleY, VOLCANO_RADIUS_PX * scaleX, 0, Math.PI * 2);
    if (TileTextures.lavaTile) {
      ctx.clip();
      ctx.translate((volcanoCenterX - VOLCANO_RADIUS_PX) * scaleX, (volcanoCenterY - VOLCANO_RADIUS_PX) * scaleY);
      ctx.scale(scaleX, scaleY);
      ctx.fillStyle = MapPerf.getCachedPattern(ctx, TileTextures.lavaTile);
      ctx.fillRect(0, 0, VOLCANO_RADIUS_PX * 2, VOLCANO_RADIUS_PX * 2);
    } else {
      ctx.fillStyle = BIOME_COLORS[BIOMES.LAVA];
      ctx.fill();
    }
    ctx.restore();

    // River stripes on minimap: full canvas width (left ocean → right ocean) so land never shows between oceans
    const RIVER_IMG_H = MAP_CONFIG.riverImgH;
    const RIVER_TY_SHIFT = 12;
    const UPPER_RIVER_TY = this.tilesH - 1 - MAP_CONFIG.upperRiverOffset - RIVER_TY_SHIFT;
    const LOWER_RIVER_TY = this.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + RIVER_TY_SHIFT;
    const riverYUpper = UPPER_RIVER_TY * ts;
    const riverYLower = LOWER_RIVER_TY * ts;
    const RIVER_EXTRA_TILES = 1;
    const riverBandHeight = RIVER_IMG_H + 2 * RIVER_EXTRA_TILES * ts;
    const MIN_RIVER_PX = 4;
    const bandH = Math.max(MIN_RIVER_PX, riverBandHeight * scaleY);
    const riverBandY1 = (riverYUpper + RIVER_IMG_H / 2) * scaleY - bandH / 2;
    const riverBandY2 = (riverYLower + RIVER_IMG_H / 2) * scaleY - bandH / 2;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.clearRect(0, riverBandY1, w, bandH);
    ctx.clearRect(0, riverBandY2, w, bandH);
    applyMinimapOceanFill(ctx, MINIMAP_OCEAN_RIVER_LAKE_ALPHA);
    ctx.fillRect(0, riverBandY1, w, bandH);
    ctx.fillRect(0, riverBandY2, w, bandH);
    ctx.restore();
    for (const lake of this.lakes) {
      const lx = (lake.x - lake.radius) * scaleX;
      const ly = (lake.y - lake.radius) * scaleY;
      const lw = lake.radius * 2 * scaleX;
      const lh = lake.radius * 2 * scaleY;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(lake.x * scaleX, lake.y * scaleY, lake.radius * scaleX, 0, Math.PI * 2);
      ctx.clip();
      ctx.clearRect(lx, ly, lw, lh);
      applyMinimapOceanFill(ctx, MINIMAP_OCEAN_RIVER_LAKE_ALPHA);
      ctx.fillRect(lx, ly, lw, lh);
      ctx.restore();
    }
    // Ocean tiles: clear then fill (same translucent treatment as river bands / lakes).
    ctx.save();
    applyMinimapOceanFill(ctx, MINIMAP_OCEAN_RIVER_LAKE_ALPHA);
    for (let ty = 0; ty < this.tilesH; ty++) {
      for (let tx = 0; tx < this.tilesW; tx++) {
        if (this.getTileBiome(tx, ty) !== BIOMES.OCEAN) continue;
        const dx = (tx * ts) * scaleX;
        const dy = (ty * ts) * scaleY;
        ctx.clearRect(dx, dy, pxW + 1, pxH + 1);
        ctx.fillRect(dx, dy, pxW + 1, pxH + 1);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    const MINIMAP_ISLAND_RADIUS = (3 * ts + 10) * ISLAND_MINIMAP_RADIUS_SCALE;
    for (const lake of this.lakes) {
      const lakeIslands = lake.islands || (lake.island ? [lake.island] : []);
      for (const island of lakeIslands) {
        const ix = island.x * scaleX;
        const iy = island.y * scaleY;
        const ir = MINIMAP_ISLAND_RADIUS * scaleX;
        ctx.save();
        ctx.beginPath();
        ctx.arc(ix, iy, ir, 0, Math.PI * 2);
        ctx.clip();
        if (TileTextures.lakeFloorTile) {
          ctx.fillStyle = MapPerf.getCachedPattern(ctx, TileTextures.lakeFloorTile);
        } else {
          ctx.fillStyle = MINIMAP_LAKE_ISLAND_FALLBACK;
        }
        ctx.fillRect(ix - ir, iy - ir, ir * 2, ir * 2);
        ctx.restore();
      }
    }
    // Ice patches on minimap (opaque marker color)
    for (const ice of this.icePatches) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ice.x * scaleX, ice.y * scaleY, ice.radius * scaleX, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = MINIMAP_ICE_PATCH_COLOR;
      const bx = (ice.x - ice.radius) * scaleX;
      const by = (ice.y - ice.radius) * scaleY;
      const bw = ice.radius * 2 * scaleX;
      const bh = ice.radius * 2 * scaleY;
      ctx.fillRect(bx, by, bw, bh);
      ctx.restore();
    }
    for (const mud of this.mudPatches) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(mud.x * scaleX, mud.y * scaleY, mud.radius * scaleX, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = MINIMAP_MUD_COLOR;
      const bx = (mud.x - mud.radius) * scaleX;
      const by = (mud.y - mud.radius) * scaleY;
      const bw = mud.radius * 2 * scaleX;
      const bh = mud.radius * 2 * scaleY;
      ctx.fillRect(bx, by, bw, bh);
      ctx.restore();
    }
    // Water spots: same pattern + α as oceans / rivers / lakes.
    for (let wi = 0; wi < this.waterSpots.length; wi++) {
      const ws = this.waterSpots[wi];
      const wx = ws.x * scaleX;
      const wy = ws.y * scaleY;
      const wr = Math.max(1, ws.radius * scaleX * HILL_MINIMAP_RADIUS_SCALE);
      const bx = wx - wr;
      const by = wy - wr;
      const bw = wr * 2;
      const bh = wr * 2;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(wx, wy, wr, 0, Math.PI * 2);
      ctx.clip();
      ctx.clearRect(bx, by, bw, bh);
      applyMinimapOceanFill(ctx, MINIMAP_OCEAN_RIVER_LAKE_ALPHA);
      ctx.fillRect(bx, by, bw, bh);
      ctx.restore();
    }
    // Hills: reference green (#08992f) for grass and rocks (same dot color as classic minimap hills).
    for (const hill of this.hills) {
      const hb = hill.biome;
      if (hb !== BIOMES.OCEAN && hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.ARCTIC) continue;
      const hx = hill.x * scaleX;
      const hy = hill.y * scaleY;
      const hr = Math.max(1, hill.radius * scaleX * HILL_MINIMAP_RADIUS_SCALE);
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.fillStyle = HILL_COLOR;
      ctx.fill();
      const bumps = getHillBumps(hill);
      for (let bi = 0; bi < bumps.length; bi++) {
        const b = bumps[bi];
        const bx = b.x * scaleX;
        const by = b.y * scaleY;
        const br = Math.max(1, b.radius * scaleX * HILL_MINIMAP_RADIUS_SCALE);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.arc(hx, hy, hr, 0, Math.PI * 2);
        ctx.clip('evenodd');
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = HILL_COLOR;
        ctx.fill();
        ctx.restore();
      }
    }
    const berrySpMm = this.berrySpawners;
    if (berrySpMm && berrySpMm.length) {
      ctx.fillStyle = BERRY_SPAWNER_MINIMAP_DOT_COLOR;
      for (let si = 0; si < berrySpMm.length; si++) {
        const s = berrySpMm[si];
        ctx.beginPath();
        ctx.arc(s.cx * scaleX, s.cy * scaleY, RESOURCE_SPAWNER_MINIMAP_DOT_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const plankSpMm = this.planktonSpawners;
    if (plankSpMm && plankSpMm.length) {
      ctx.fillStyle = PLANKTON_SPAWNER_MINIMAP_DOT_COLOR;
      for (let pi = 0; pi < plankSpMm.length; pi++) {
        const s = plankSpMm[pi];
        ctx.beginPath();
        ctx.arc(s.cx * scaleX, s.cy * scaleY, RESOURCE_SPAWNER_MINIMAP_DOT_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (tiersOn) {
      const chunksTier = this.worldChunks;
      if (chunksTier && chunksTier.length) {
        ctx.save();
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let ti = 0; ti < chunksTier.length; ti++) {
          const ch = chunksTier[ti];
          const b = ch.bounds;
          const mcx = ((b.minX + b.maxX) / 2) * scaleX;
          const mcy = ((b.minY + b.maxY) / 2) * scaleY;
          const label = String(resourceSpawnerTierForChunkDisplay(ch));
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(0,0,0,0.88)';
          ctx.strokeText(label, mcx, mcy);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(label, mcx, mcy);
        }
        ctx.restore();
      }
    }
    if (!buildStaticOnly) {
      if (showFruitTrees) this._drawMinimapFruitTrees(ctx, scaleX, scaleY);
      if (showBushLabels && typeof FoodSystem !== 'undefined') {
        FoodSystem.drawMinimapBushLabels(ctx, this, scaleX, scaleY);
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(playerX * scaleX, playerY * scaleY, 3 * (1 - 0.0667), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Banana fruit trees = yellow, coconut = brown (see /show ft). */
  _drawMinimapFruitTrees(ctx, scaleX, scaleY) {
    const trees = this.fruitTrees;
    if (!trees || !trees.length) return;
    for (let i = 0; i < trees.length; i++) {
      const tree = trees[i];
      const hill = this.hills[tree.hillIndex];
      if (!hill) continue;
      ctx.fillStyle = tree.fruitKind === 'coconut' ? '#8B4513' : '#FFD700';
      ctx.beginPath();
      ctx.arc(hill.x * scaleX, hill.y * scaleY, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
