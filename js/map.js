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
  lavaPop: null,
  lakeFloorTile: null,
  lakeTile: null,
  islandTile: null,
  beachTile: null,
  iceBaseTile: null,
  iceTopTile: null,
  mudBaseTile: null,
  mudTopTile: null,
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
    const addGridToTile = (img) => {
      const c = document.createElement('canvas');
      c.width = c.height = 100;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, img.width || 100, img.height || 100, 0, 0, 100, 100);
      ctx.strokeStyle = 'rgba(0,0,0,0.06)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(99, 0); ctx.lineTo(99, 100);
      ctx.moveTo(0, 99); ctx.lineTo(100, 99);
      ctx.stroke();
      return c;  // canvas can be used with drawImage
    };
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
      this.land = addGridToTile(land);
      this.ocean = addGridToTile(ocean);
      this.oceanMinimap = tileWithoutGrid(ocean);  // no grid lines on minimap
      this.arctic = addGridToTile(arctic);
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
        loadImg('lava_pop.png'),
        loadImg('lake_floor_tile.png'),
        loadImg('island_tile.png'),
        loadImg('beach_tile.png'),
        loadImg('ice_base_tile.png'),
        loadImg('ice_top_tile.png'),
        loadImg('mud_base_tile.png'),
        loadImg('mud_top_tile.png')
      ]).then(([ltRes, ur, lr, uw, lw, vb, vt, vts, ll, lp, lft, islandTileRes, beachTileRes, iceBaseRes, iceTopRes, mudBaseRes, mudTopRes]) => {
        this.lakeTile = ltRes.status === 'fulfilled' ? ltRes.value : null;
        this.upperRiver = ur.status === 'fulfilled' ? ur.value : null;
        this.lowerRiver = lr.status === 'fulfilled' ? lr.value : null;
        this.upperWave = uw.status === 'fulfilled' ? uw.value : null;
        this.lowerWave = lw.status === 'fulfilled' ? lw.value : null;
        this.volcanoTile1 = vb.status === 'fulfilled' ? vb.value : null;
        this.volcanoTile = vt.status === 'fulfilled' ? vt.value : null;
        this.volcanoTiles = vts.status === 'fulfilled' ? vts.value : null;
        this.lavaTile = ll.status === 'fulfilled' ? ll.value : null;
        this.lavaPop = lp.status === 'fulfilled' ? lp.value : null;
        this.lakeFloorTile = lft && lft.status === 'fulfilled' ? lft.value : null;
        this.islandTile = islandTileRes && islandTileRes.status === 'fulfilled' ? islandTileRes.value : null;
        this.beachTile = beachTileRes && beachTileRes.status === 'fulfilled' ? beachTileRes.value : null;
        this.iceBaseTile = iceBaseRes && iceBaseRes.status === 'fulfilled' ? iceBaseRes.value : null;
        this.iceTopTile = iceTopRes && iceTopRes.status === 'fulfilled' ? iceTopRes.value : null;
        this.mudBaseTile = mudBaseRes && mudBaseRes.status === 'fulfilled' ? mudBaseRes.value : null;
        this.mudTopTile = mudTopRes && mudTopRes.status === 'fulfilled' ? mudTopRes.value : null;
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

// Seeded random for consistent lava lake generation (same position, radius, amount every time)
function seededRandom(seed) {
  return () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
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

/**
 * Land hill cluster centers: avoid volcano, rivers, mud, lava — but **not** water lakes, so clusters
 * can sit near lake shores.
 */
function emptyLandHillScore(map, x, y) {
  return Math.min(
    mudVolcanoClearance(map, x, y),
    mudRiverClearance(map, x, y),
    mudLavaLakeClearanceOnly(map, x, y),
    mudPatchClearance(map, x, y)
  );
}

function landHillCellIndex(cx, cy, xMin, xMax, yMin, yMax, grid) {
  const ix = Math.min(grid - 1, Math.max(0, Math.floor(((cx - xMin) / (xMax - xMin)) * grid)));
  const iy = Math.min(grid - 1, Math.max(0, Math.floor(((cy - yMin) / (yMax - yMin)) * grid)));
  return ix + iy * grid;
}

function landHillCellUnderfillBonus(cx, cy, xMin, xMax, yMin, yMax, cellCounts, grid, scale) {
  const idx = landHillCellIndex(cx, cy, xMin, xMax, yMin, yMax, grid);
  let maxC = 0;
  for (let i = 0; i < cellCounts.length; i++) {
    if (cellCounts[i] > maxC) maxC = cellCounts[i];
  }
  return (maxC - cellCounts[idx] + 1) * scale;
}

function landHillNearestClusterBonus(cx, cy, clusterCenters, pxScale) {
  if (!clusterCenters.length) return 0;
  let nearest = Infinity;
  for (const p of clusterCenters) {
    nearest = Math.min(nearest, Math.hypot(cx - p.x, cy - p.y));
  }
  return Math.min(nearest, 9000) * pxScale;
}

function combinedLandClusterCenterScore(map, cx, cy, clusterCenters, cellCounts, xMin, xMax, yMin, yMax) {
  const base = emptyLandHillScore(map, cx, cy);
  const cellB = landHillCellUnderfillBonus(
    cx,
    cy,
    xMin,
    xMax,
    yMin,
    yMax,
    cellCounts,
    HILL_LAND_GRID,
    HILL_LAND_CELL_BONUS_SCALE
  );
  const nnB = landHillNearestClusterBonus(cx, cy, clusterCenters, HILL_LAND_NEAREST_BONUS_PX);
  return base + cellB + nnB;
}

/** Index in [0, rows * cols * 2): left/right strip × row × column along strip, or -1 if not in ocean. */
function oceanHillCellIndex(map, cx, cy, yMin, yMax, rows, cols) {
  const m = 70;
  if (cy < yMin || cy > yMax) return -1;
  if (cx < m || cx > map.width - m) return -1;
  const rowH = (yMax - yMin) / rows;
  if (rowH <= 0) return -1;
  const row = Math.min(rows - 1, Math.max(0, Math.floor((cy - yMin) / rowH)));

  const leftW = map.landLeft - 2 * m;
  const rightW = map.width - map.landRight - 2 * m;
  if (leftW <= 0 || rightW <= 0) return -1;
  const colWL = leftW / cols;
  const colWR = rightW / cols;

  if (cx < map.landLeft) {
    const col = Math.min(cols - 1, Math.max(0, Math.floor((cx - m) / colWL)));
    return row * (cols * 2) + col;
  }
  if (cx > map.landRight) {
    const col = Math.min(cols - 1, Math.max(0, Math.floor((cx - (map.landRight + m)) / colWR)));
    return row * (cols * 2) + cols + col;
  }
  return -1;
}

function oceanHillCellUnderfillBonus(map, cx, cy, yMin, yMax, oceanCellCounts, rows, cols, scale) {
  const idx = oceanHillCellIndex(map, cx, cy, yMin, yMax, rows, cols);
  if (idx < 0) return -1e9;
  let maxC = 0;
  for (let i = 0; i < oceanCellCounts.length; i++) {
    if (oceanCellCounts[i] > maxC) maxC = oceanCellCounts[i];
  }
  return (maxC - oceanCellCounts[idx] + 1) * scale;
}

/** No distance-to-coast term — that biased every strip toward its horizontal center (vertical line). */
function combinedOceanClusterCenterScore(map, cx, cy, clusterCenters, oceanCellCounts, yMin, yMax) {
  const cellB = oceanHillCellUnderfillBonus(
    map,
    cx,
    cy,
    yMin,
    yMax,
    oceanCellCounts,
    HILL_OCEAN_GRID_ROWS,
    HILL_OCEAN_GRID_COLS,
    HILL_OCEAN_CELL_BONUS_SCALE
  );
  const nnB = landHillNearestClusterBonus(cx, cy, clusterCenters, HILL_LAND_NEAREST_BONUS_PX);
  return cellB + nnB;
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

/** Land hills: clusters on empty land + a few on river/lake/mud; triangular diameter [2.5,7] mode 4. */
const HILL_MAIN_TARGET = Math.round(208 * 0.85 * 0.8);
/** Land split into grid cells to spread clusters (avoids piling in one corner). */
const HILL_LAND_GRID = 7;
const HILL_LAND_CELL_BONUS_SCALE = 420;
/** Ocean: grid along each strip (rows × cols × left/right) so coverage is not a vertical line. */
const HILL_OCEAN_GRID_ROWS = 7;
const HILL_OCEAN_GRID_COLS = 5;
const HILL_OCEAN_CELL_BONUS_SCALE = 420;
const HILL_LAND_NEAREST_BONUS_PX = 0.055;
const HILL_SPECIAL_RIVER = Math.round(18 * 0.85 * 0.8);
const HILL_SPECIAL_LAKE = Math.round(6 * 0.85 * 0.8);
const HILL_SPECIAL_MUD = Math.round(18 * 0.85 * 0.8);
/** Minimum distance between cluster centers (world px); usually ≥ 5 tiles (sometimes closer). */
const HILL_CLUSTER_MIN_SEP_TILES = 5;
const HILL_CLUSTER_SEP_EXTRA_TILES = 12;
/** Ocean: spacing between cluster centers (tiles + rng * extra); usually ≥ 5 tiles. */
const OCEAN_HILL_CLUSTER_MIN_SEP_TILES = 5;
const OCEAN_HILL_CLUSTER_SEP_EXTRA_TILES = 12;
/** Ocean: looser jitter within a cluster than land. */
const OCEAN_HILL_CLUSTER_JITTER_TILES = 5.5;
/** Multiplier on area-proportional ocean hill count (slightly lower than land density; finer grid fills evenly). */
const OCEAN_HILL_COUNT_MULT = 1.08 * 0.8;
/** Max offset from cluster center for each hill; smaller → tighter clusters, more overlap. */
const HILL_CLUSTER_JITTER_TILES = 4;
/** Safety cap on main hills per cluster (pieces = hills + bumps, usually 3–4). */
const HILL_CLUSTER_MAX_HILLS = 8;
const HILL_CENTER_SAMPLE_COUNT = 72;
const HILL_DIAMETER_TILES_MIN = 2.5;
const HILL_DIAMETER_TILES_MAX = 7;
const HILL_DIAMETER_MODE_TILES = 4;
const HILL_COLOR = '#08992f';
const HILL_OCEAN_FILL = '#c1b142';
const HILL_OCEAN_STROKE = '#007ec0';
const HILL_OCEAN_STROKE_WIDTH = 2.25;
/** Minimap hill dots render slightly larger than true scale for visibility. */
const HILL_MINIMAP_RADIUS_SCALE = 1.25;
/** Lake island circles on minimap: same base as main map (3 tiles + 10 px), scaled up for visibility. */
const ISLAND_MINIMAP_RADIUS_SCALE = 1.25;
const HILL_GAP_FROM_OTHERS_PX = 8;
/** Within same cluster: negative = allow overlap (|value| ≈ max overlap in px); positive = gap. */
const HILL_GAP_WITHIN_CLUSTER_PX = -88;
/** Bump radius = main hill radius / this (bump is 1.3× smaller than the hill). */
const HILL_BUMP_RADIUS_DIVISOR = 1.3;
/** Bump when diameter (tiles) is strictly greater than this value (> 4). */
const HILL_BUMP_DIAMETER_ABOVE_TILES = 4;
/** Non-cluster specials: bump probability. Clusters use bumps to hit piece targets. */
const HILL_BUMP_CHANCE = 0.88;
/** Min main diameter (tiles) so main diameter − bump diameter ≥ 1 (bump radius = R/1.3). */
const HILL_CLUSTER_MIN_BIG_DIAMETER_TILES = 13 / 3 + 0.02;

/** Triangular distribution on [min, max] with mode at 4: few at 2.5 and 7, most near 4. */
function randomHillDiameterTiles(rng) {
  const a = HILL_DIAMETER_TILES_MIN;
  const b = HILL_DIAMETER_TILES_MAX;
  const c = HILL_DIAMETER_MODE_TILES;
  const F = (c - a) / (b - a);
  const u = rng();
  if (u < F) {
    return a + Math.sqrt(u * (b - a) * (c - a));
  }
  return b - Math.sqrt((1 - u) * (b - a) * (b - c));
}

/** Bump sits toward the rim so d + rBump clearly exceeds R. opts.force used in clusters. */
function assignHillBump(hill, rng, diameterTiles, opts) {
  const force = opts && opts.force;
  if (diameterTiles <= HILL_BUMP_DIAMETER_ABOVE_TILES) return;
  if (!force && rng() >= HILL_BUMP_CHANCE) return;
  const R = hill.radius;
  const ang = rng() * Math.PI * 2;
  const rBump = R / HILL_BUMP_RADIUS_DIVISOR;
  const d = R * (0.74 + rng() * 0.16);
  hill.bump = {
    x: hill.x + Math.cos(ang) * d,
    y: hill.y + Math.sin(ang) * d,
    radius: rBump
  };
}

/** Piece count = each main hill + each bump. Solo (1) or cluster 2–3 only (no 4+). */
function pickClusterTargetPieceCount(rng) {
  const u = rng();
  if (u < 0.4) return 1;
  if (u < 0.7) return 2;
  return 3;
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
  const onHillLimit = options && options.onHillLimit;
  let pieces = 0;
  let hillsPlaced = 0;
  let innerTries = 0;

  const minBigDt = Math.max(HILL_BUMP_DIAMETER_ABOVE_TILES + 1e-6, HILL_CLUSTER_MIN_BIG_DIAMETER_TILES);

  const pushMain = (x, y, diameterTiles) => {
    const radiusPx = (diameterTiles * ts) / 2;
    if (!isValidBody(map, x, y, radiusPx, hills, clusterHills)) return null;
    const hill = { x, y, diameterTiles, radius: radiusPx };
    if (ocean) hill.ocean = true;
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
    while (pieces < 1 && hillsPlaced < HILL_CLUSTER_MAX_HILLS && innerTries < 220) {
      if (onHillLimit && onHillLimit()) break;
      innerTries++;
      const ang = rng() * Math.PI * 2;
      const dist = rng() * jitterMax;
      const x = bestCx + Math.cos(ang) * dist;
      const y = bestCy + Math.sin(ang) * dist;
      const diameterTiles = randomHillDiameterTiles(rng);
      const radiusPx = (diameterTiles * ts) / 2;
      if (!isValidBody(map, x, y, radiusPx, hills, clusterHills)) continue;
      const hill = { x, y, diameterTiles, radius: radiusPx };
      if (ocean) hill.ocean = true;
      clusterHills.push(hill);
      hills.push(hill);
      hillsPlaced++;
      pieces = 1;
      break;
    }
    return;
  }

  if (targetPieces === 2) {
    while (pieces < 2 && hillsPlaced < HILL_CLUSTER_MAX_HILLS && innerTries < 220) {
      if (onHillLimit && onHillLimit()) break;
      innerTries++;
      const diameterTiles = minBigDt + rng() * (HILL_DIAMETER_TILES_MAX - minBigDt);
      const ang = rng() * Math.PI * 2;
      const dist = rng() * jitterMax;
      const x = bestCx + Math.cos(ang) * dist;
      const y = bestCy + Math.sin(ang) * dist;
      const hill = pushMain(x, y, diameterTiles);
      if (!hill) continue;
      assignHillBump(hill, rng, diameterTiles, { force: true });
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
      const bigDt = minBigDt + rng() * (HILL_DIAMETER_TILES_MAX - minBigDt);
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

function isFarFromClusterCenters(clusterCenters, cx, cy, minSepPx) {
  for (const p of clusterCenters) {
    if (Math.hypot(cx - p.x, cy - p.y) < minSepPx) return false;
  }
  return true;
}

/** Cluster seed point: land, not water/lava strips, not volcano (hills may sit on mud). */
function isValidHillClusterCenter(map, x, y) {
  const ts = map.tileSize;
  if (map.getBaseBiome(x, y) !== BIOMES.LAND || y < map.arcticHeight) return false;
  if (x <= map.landLeft + ts || x >= map.landRight - ts) return false;
  if (map.isInVolcanoTile1(x, y) || map.isInVolcanoCircle(x, y)) return false;
  if (map.isMudPlacementBlocked(x, y)) return false;
  for (const c of map.volcanoSmallCircles) {
    if (Math.hypot(x - c.x, y - c.y) < c.w / 2 + ts) return false;
  }
  return true;
}

function isValidHillBody(map, x, y, newRadiusPx, placedHills, clusterHills) {
  if (map.getBaseBiome(x, y) !== BIOMES.LAND || y < map.arcticHeight) return false;
  if (x <= map.landLeft + newRadiusPx || x >= map.landRight - newRadiusPx) return false;
  if (y <= map.arcticHeight + newRadiusPx || y >= map.height - newRadiusPx) return false;
  if (map.isInVolcanoTile1(x, y) || map.isInVolcanoCircle(x, y)) return false;
  if (map.isMudPlacementBlocked(x, y)) return false;
  for (const c of map.volcanoSmallCircles) {
    if (Math.hypot(x - c.x, y - c.y) < c.w / 2 + newRadiusPx + 6) return false;
  }
  for (const h of placedHills) {
    if (Math.hypot(x - h.x, y - h.y) < h.radius + newRadiusPx + HILL_GAP_FROM_OTHERS_PX) return false;
  }
  for (const h of clusterHills) {
    const minWithin = Math.max(
      1,
      h.radius + newRadiusPx + HILL_GAP_WITHIN_CLUSTER_PX
    );
    if (Math.hypot(x - h.x, y - h.y) < minWithin) return false;
  }
  return true;
}

/** Land-area hills (cluster target); used to scale ocean hill count to match density. */
function computeOceanHillTarget(map) {
  const H = map.height - map.arcticHeight;
  if (H <= 0) return 0;
  const landW = map.landRight - map.landLeft;
  const oceanW = map.landLeft + (map.width - map.landRight);
  const A_land = landW * H;
  const A_ocean = oceanW * H;
  if (A_land <= 0) return 0;
  return Math.round(((HILL_MAIN_TARGET * A_ocean) / A_land) * OCEAN_HILL_COUNT_MULT);
}

function isValidOceanClusterCenter(map, x, y) {
  const ts = map.tileSize;
  if (map.getBaseBiome(x, y) !== BIOMES.OCEAN) return false;
  if (x <= ts || x >= map.width - ts || y <= map.arcticHeight + ts || y >= map.height - ts) return false;
  return true;
}

function isValidOceanHillBody(map, x, y, newRadiusPx, placedHills, clusterHills) {
  if (map.getBaseBiome(x, y) !== BIOMES.OCEAN) return false;
  if (x <= newRadiusPx || x >= map.width - newRadiusPx || y <= map.arcticHeight + newRadiusPx || y >= map.height - newRadiusPx)
    return false;
  for (const c of map.volcanoSmallCircles) {
    if (Math.hypot(x - c.x, y - c.y) < c.w / 2 + newRadiusPx + 6) return false;
  }
  for (const h of placedHills) {
    if (Math.hypot(x - h.x, y - h.y) < h.radius + newRadiusPx + HILL_GAP_FROM_OTHERS_PX) return false;
  }
  for (const h of clusterHills) {
    const minWithin = Math.max(1, h.radius + newRadiusPx + HILL_GAP_WITHIN_CLUSTER_PX);
    if (Math.hypot(x - h.x, y - h.y) < minWithin) return false;
  }
  return true;
}

function generateOceanHills(map, rng, hills) {
  const target = computeOceanHillTarget(map);
  if (target <= 0) return;
  const clusterCenters = [];
  const margin = 70;
  const yMin = map.arcticHeight + margin;
  const yMax = map.height - margin;
  const leftW = map.landLeft - 2 * margin;
  const rightW = map.width - map.landRight - 2 * margin;
  if (leftW <= 0 || rightW <= 0) return;
  const rowH = (yMax - yMin) / HILL_OCEAN_GRID_ROWS;
  const oceanCells = HILL_OCEAN_GRID_ROWS * HILL_OCEAN_GRID_COLS * 2;
  const colWL = leftW / HILL_OCEAN_GRID_COLS;
  const colWR = rightW / HILL_OCEAN_GRID_COLS;
  const oceanCellCounts = new Array(oceanCells).fill(0);
  const ts = map.tileSize;
  const jitterMax = OCEAN_HILL_CLUSTER_JITTER_TILES * ts;
  const startLen = hills.length;
  let attempts = 0;
  while (hills.length - startLen < target && attempts < 120000) {
    attempts++;
    const sepThis =
      (OCEAN_HILL_CLUSTER_MIN_SEP_TILES + rng() * OCEAN_HILL_CLUSTER_SEP_EXTRA_TILES) * ts;
    let bestCx = null;
    let bestCy = null;
    let bestScore = -Infinity;
    for (let k = 0; k < HILL_CENTER_SAMPLE_COUNT; k++) {
      const cell = k % oceanCells;
      const cols2 = HILL_OCEAN_GRID_COLS * 2;
      const row = Math.floor(cell / cols2);
      const rem = cell % cols2;
      const side = rem < HILL_OCEAN_GRID_COLS ? 0 : 1;
      const col = side === 0 ? rem : rem - HILL_OCEAN_GRID_COLS;
      const cy = yMin + (row + rng()) * rowH;
      const cx =
        side === 0
          ? margin + (col + rng()) * colWL
          : map.landRight + margin + (col + rng()) * colWR;
      if (!isValidOceanClusterCenter(map, cx, cy)) continue;
      if (!isFarFromClusterCenters(clusterCenters, cx, cy, sepThis)) continue;
      const s = combinedOceanClusterCenterScore(map, cx, cy, clusterCenters, oceanCellCounts, yMin, yMax) + rng() * 0.5;
      if (s > bestScore) {
        bestScore = s;
        bestCx = cx;
        bestCy = cy;
      }
    }
    if (bestCx == null) continue;
    const targetPieces = pickClusterTargetPieceCount(rng);
    const clusterHills = [];
    placeHillClusterPieces(
      map,
      rng,
      hills,
      clusterHills,
      bestCx,
      bestCy,
      jitterMax,
      ts,
      targetPieces,
      isValidOceanHillBody,
      {
        ocean: true,
        onHillLimit: () => hills.length - startLen >= target
      }
    );
    if (clusterHills.length > 0) {
      clusterCenters.push({ x: bestCx, y: bestCy });
      const oci = oceanHillCellIndex(map, bestCx, bestCy, yMin, yMax, HILL_OCEAN_GRID_ROWS, HILL_OCEAN_GRID_COLS);
      if (oci >= 0) oceanCellCounts[oci]++;
    }
  }
}

function isValidSpecialHill(map, x, y, r, hills, kind) {
  if (map.isInVolcanoTile1(x, y) || map.isInVolcanoCircle(x, y)) return false;
  if (y < map.arcticHeight) return false;
  if (x - r < 0 || x + r > map.width || y - r < 0 || y + r > map.height) return false;
  for (const c of map.volcanoSmallCircles) {
    if (Math.hypot(x - c.x, y - c.y) < c.w / 2 + r + 6) return false;
  }
  for (const h of hills) {
    if (Math.hypot(x - h.x, y - h.y) < h.radius + r + HILL_GAP_FROM_OTHERS_PX) return false;
  }
  const inset = 6;
  if (kind === 'river') {
    return map.mudPointInRiverWaterZone(x, y);
  }
  if (kind === 'lake') {
    for (const lake of map.lakes) {
      if (Math.hypot(x - lake.x, y - lake.y) < lake.radius - r - inset) return true;
    }
    return false;
  }
  if (kind === 'mud') {
    for (const mud of map.mudPatches) {
      if (Math.hypot(x - mud.x, y - mud.y) < mud.radius - r - inset) return true;
    }
    return false;
  }
  return false;
}

function tryPlaceSpecialHills(map, hills, rng, kind, target) {
  const ts = map.tileSize;
  let placed = 0;
  let tries = 0;
  while (placed < target && tries < 12000) {
    tries++;
    let x;
    let y;
    if (kind === 'river') {
      const rects = mudRiverWaterRects(map);
      if (!rects.length) break;
      const rct = rects[Math.floor(rng() * rects.length)];
      x = rct.minX + rng() * (rct.maxX - rct.minX);
      y = rct.minY + rng() * (rct.maxY - rct.minY);
    } else if (kind === 'lake') {
      if (!map.lakes.length) break;
      const lake = map.lakes[Math.floor(rng() * map.lakes.length)];
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * (lake.radius * 0.78);
      x = lake.x + Math.cos(ang) * dist;
      y = lake.y + Math.sin(ang) * dist;
    } else {
      if (!map.mudPatches.length) break;
      const mud = map.mudPatches[Math.floor(rng() * map.mudPatches.length)];
      const ang = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * (mud.radius * 0.78);
      x = mud.x + Math.cos(ang) * dist;
      y = mud.y + Math.sin(ang) * dist;
    }
    const diameterTiles = randomHillDiameterTiles(rng);
    const radiusPx = (diameterTiles * ts) / 2;
    if (!isValidSpecialHill(map, x, y, radiusPx, hills, kind)) continue;
    const sp = { x, y, diameterTiles, radius: radiusPx };
    assignHillBump(sp, rng, diameterTiles);
    hills.push(sp);
    placed++;
  }
}

function generateHills(map) {
  const rng = seededRandom(77123);
  const hills = [];
  const clusterCenters = [];
  const margin = 70;
  const ts = map.tileSize;
  const jitterMax = HILL_CLUSTER_JITTER_TILES * ts;
  const xMin = map.landLeft + margin;
  const xMax = map.landRight - margin;
  const yMin = map.arcticHeight + margin;
  const yMax = map.height - margin;
  const landCellCount = HILL_LAND_GRID * HILL_LAND_GRID;
  const cellCounts = new Array(landCellCount).fill(0);
  let attempts = 0;
  while (hills.length < HILL_MAIN_TARGET && attempts < 120000) {
    attempts++;
    const sepThis =
      (HILL_CLUSTER_MIN_SEP_TILES + rng() * HILL_CLUSTER_SEP_EXTRA_TILES) * ts;
    let bestCx = null;
    let bestCy = null;
    let bestScore = -Infinity;
    const cw = (xMax - xMin) / HILL_LAND_GRID;
    const ch = (yMax - yMin) / HILL_LAND_GRID;
    for (let k = 0; k < HILL_CENTER_SAMPLE_COUNT; k++) {
      const cell = k % landCellCount;
      const ix = cell % HILL_LAND_GRID;
      const iy = Math.floor(cell / HILL_LAND_GRID);
      const cx = xMin + (ix + rng()) * cw;
      const cy = yMin + (iy + rng()) * ch;
      if (!isValidHillClusterCenter(map, cx, cy)) continue;
      if (!isFarFromClusterCenters(clusterCenters, cx, cy, sepThis)) continue;
      const s = combinedLandClusterCenterScore(map, cx, cy, clusterCenters, cellCounts, xMin, xMax, yMin, yMax);
      if (s > bestScore) {
        bestScore = s;
        bestCx = cx;
        bestCy = cy;
      }
    }
    if (bestCx == null) continue;
    const targetPieces = pickClusterTargetPieceCount(rng);
    const clusterHills = [];
    placeHillClusterPieces(
      map,
      rng,
      hills,
      clusterHills,
      bestCx,
      bestCy,
      jitterMax,
      ts,
      targetPieces,
      isValidHillBody,
      { ocean: false, onHillLimit: () => hills.length >= HILL_MAIN_TARGET }
    );
    if (clusterHills.length > 0) {
      clusterCenters.push({ x: bestCx, y: bestCy });
      const ci = landHillCellIndex(bestCx, bestCy, xMin, xMax, yMin, yMax, HILL_LAND_GRID);
      cellCounts[ci]++;
    }
  }
  tryPlaceSpecialHills(map, hills, rng, 'river', HILL_SPECIAL_RIVER);
  tryPlaceSpecialHills(map, hills, rng, 'lake', HILL_SPECIAL_LAKE);
  tryPlaceSpecialHills(map, hills, rng, 'mud', HILL_SPECIAL_MUD);
  generateOceanHills(map, rng, hills);
  return hills;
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

class GameMap {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.tileSize = TILE_SIZE;
    this.tilesW = MAP_TILES_W;
    this.tilesH = MAP_TILES_H;
    this.lakes = [];
    this.lavaLakes = [];
    this.volcanoCircles = [];
    this.volcanoSmallCircles = [];
    this.mudPatches = [];
    this.rivers = [];
    this.icePatches = [];
    this.hills = [];
    this.rocks = [];
    this.berryBushes = [];
    this.trees = [];
    this.oceanPlanktonBushes = [];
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
    this.hills = generateHills(this);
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
    return this.getBaseBiome(x, y);
  }

  getHillBiome(hill) {
    if (hill.y < this.arcticHeight) return BIOMES.ARCTIC;
    for (const lake of this.lakes) {
      if (Math.hypot(hill.x - lake.x, hill.y - lake.y) < lake.radius + hill.radius)
        return lake.isArctic ? BIOMES.ARCTIC : BIOMES.LAND;
    }
    for (const mud of this.mudPatches) {
      if (Math.hypot(hill.x - mud.x, hill.y - mud.y) < mud.radius + hill.radius) return BIOMES.MUD;
    }
    if (hill.x < this.landLeft || hill.x > this.landRight) return BIOMES.OCEAN;
    return BIOMES.LAND;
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
    const ts = this.tileSize;
    const RIVER_IMG_H = MAP_CONFIG.riverImgH;
    const UPPER_TY = this.tilesH - 1 - MAP_CONFIG.upperRiverOffset - RIVER_TY_SHIFT;
    const LOWER_TY = this.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + RIVER_TY_SHIFT;
    const CURRENT_SPEED = ts * (isDashing ? 0.65 : 2.2);
    const riverYUpper = UPPER_TY * ts;
    const riverYLower = LOWER_TY * ts;
    if (y >= riverYUpper && y <= riverYUpper + RIVER_IMG_H) return { vx: CURRENT_SPEED, vy: 0 };
    if (y >= riverYLower && y <= riverYLower + RIVER_IMG_H) return { vx: -CURRENT_SPEED, vy: 0 };
    return { vx: 0, vy: 0 };
  }

  isLava(x, y) {
    return this.getBiome(x, y) === BIOMES.LAVA;
  }

  isArctic(x, y) {
    return this.getBiome(x, y) === BIOMES.ARCTIC;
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

  getPlayerContourColor(x, y) {
    const WATER = '#007ec0';
    const VOLCANO = '#bf4f0b';
    const ARCTIC = '#ffffff';
    const LAND = '#09992f';
    if (this.isOnLakeIsland(x, y)) return LAND;
    if (this.isBodyOfWater(x, y)) return WATER;
    if (this.isInVolcanoTile1(x, y) || this.isLava(x, y)) return VOLCANO;
    if (this.isArctic(x, y)) return ARCTIC;
    return LAND;
  }

  /**
   * Keep the player from overlapping hill disks (main + bump); treats hills as unwalkable.
   */
  resolvePlayerHillCollision(x, y, playerRadius) {
    let px = x;
    let py = y;
    if (py < this.arcticHeight) return { x: px, y: py };
    const pushFrom = (cx, cy, r) => {
      const dx = px - cx;
      const dy = py - cy;
      const d = Math.hypot(dx, dy);
      const minD = r + playerRadius;
      if (d < minD) {
        if (d < 1e-6) {
          px = cx + minD;
          py = cy;
        } else {
          px = cx + (dx / d) * minD;
          py = cy + (dy / d) * minD;
        }
      }
    };
    for (let pass = 0; pass < 4; pass++) {
      for (const hill of this.hills) {
        if (hill.y < this.arcticHeight) continue;
        const hb = this.getHillBiome(hill);
        if (hb !== BIOMES.LAND && hb !== BIOMES.MUD && hb !== BIOMES.OCEAN) continue;
        pushFrom(hill.x, hill.y, hill.radius);
        if (hill.bump) pushFrom(hill.bump.x, hill.bump.y, hill.bump.radius);
      }
    }
    return { x: px, y: py };
  }

  draw(ctx, camera, time = 0) {
    const { x: camX, y: camY, scale } = camera;
    const screenW = ctx.canvas.width;
    const screenH = ctx.canvas.height;
    const left = camX - screenW / 2 / scale;
    const top = camY - screenH / 2 / scale;
    const right = camX + screenW / 2 / scale;
    const bottom = camY + screenH / 2 / scale;

        // Tile layer: draw land, ocean, arctic tiles (100x100 px each)
    const ts = this.tileSize;
    const OCEAN_Y_SHIFT = OCEAN_Y_SHIFT_TILES * ts;
    const leftBoundary = MAP_CONFIG.lakeTileLeftTile * ts;
    const rightBoundary = (MAP_CONFIG.lakeTileRightTile + 1) * ts;
    const arcticBoundary = this.arcticHeight + 2 * ts - OCEAN_Y_SHIFT;
    const txStart = Math.max(0, Math.floor(left / ts));
    const txEnd = Math.min(this.tilesW - 1, Math.ceil(right / ts));
    const tyStart = Math.max(0, Math.floor(top / ts));
    const tyEnd = Math.min(this.tilesH - 1, Math.ceil(bottom / ts));

    for (let ty = tyStart; ty <= tyEnd; ty++) {
      for (let tx = txStart; tx <= txEnd; tx++) {
        let biome = this.getTileBiome(tx, ty);
        if (biome === BIOMES.OCEAN) {
          const cx = tx * ts + ts / 2;
          const cy = ty * ts + ts / 2;
          const RECT_PX_TILE = ts;
          const pastLeft = cx >= leftBoundary && cx < leftBoundary + RECT_PX_TILE && cy >= arcticBoundary;
          const pastRight = cx >= rightBoundary - RECT_PX_TILE && cx < rightBoundary && cy >= arcticBoundary;
          const pastArctic = cy >= this.arcticHeight && cy < arcticBoundary && (cx < leftBoundary || cx >= rightBoundary);
          if (pastLeft || pastRight || pastArctic) {
            biome = ty < MAP_CONFIG.arcticRows ? BIOMES.ARCTIC : BIOMES.LAND;
          }
        }
        const sx = (tx * ts - camX) * scale + screenW / 2;
        const sy = (ty * ts - camY) * scale + screenH / 2;
        const drawW = ts * scale;
        const drawH = ts * scale;

        if (TileTextures.loaded && biome === BIOMES.LAND && TileTextures.land) {
          ctx.drawImage(TileTextures.land, sx, sy, drawW, drawH);
        } else if (TileTextures.loaded && biome === BIOMES.OCEAN && TileTextures.ocean) {
          ctx.drawImage(TileTextures.ocean, sx, sy, drawW, drawH);
        } else if (TileTextures.loaded && biome === BIOMES.ARCTIC && TileTextures.arctic) {
          ctx.drawImage(TileTextures.arctic, sx, sy, drawW, drawH);
        } else {
          // Fallback when images not loaded or other biomes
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
      ctx.fillStyle = beachTexture ? ctx.createPattern(beachTexture, 'repeat') : beachColor;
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
      ctx.fillStyle = lakeTileTexture ? ctx.createPattern(lakeTileTexture, 'repeat') : lakeTileColor;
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
        ctx.fillStyle = lakeTileTexture ? ctx.createPattern(lakeTileTexture, 'repeat') : lakeTileColor;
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
      ctx.drawImage(img, srcX, 0, srcW, RIVER_IMG_H, Math.round(destX), Math.round((riverY - camY) * scale + screenH / 2), Math.round(destW) || 1, RIVER_IMG_H * scale);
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
    const drawVolcanoLayer = (texture, radiusPx) => {
      if (!texture) return;
      const volcanoLeft = volcanoCenterX - radiusPx;
      const volcanoTop = volcanoCenterY - radiusPx;
      const volcanoRight = volcanoCenterX + radiusPx;
      const volcanoBottom = volcanoCenterY + radiusPx;
      if (volcanoRight > left && volcanoLeft < right && volcanoBottom > top && volcanoTop < bottom) {
        ctx.save();
        const volcanoScreenX = (volcanoCenterX - camX) * scale + screenW / 2;
        const volcanoScreenY = (volcanoCenterY - camY) * scale + screenH / 2;
        const volcanoScreenR = radiusPx * scale;
        const volcanoScreenLeft = (volcanoLeft - camX) * scale + screenW / 2;
        const volcanoScreenTop = (volcanoTop - camY) * scale + screenH / 2;
        ctx.beginPath();
        ctx.arc(volcanoScreenX, volcanoScreenY, volcanoScreenR, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(volcanoScreenLeft, volcanoScreenTop);
        ctx.scale(scale, scale);
        ctx.fillStyle = ctx.createPattern(texture, 'repeat');
        ctx.fillRect(0, 0, radiusPx * 2, radiusPx * 2);
        ctx.restore();
      }
    };
    drawVolcanoLayer(TileTextures.volcanoTile1, VOLCANO_RADIUS_PX);
    const volcanoTileRadiusBase = VOLCANO_RADIUS_PX * (1484 / 1500);  // volcano_tile inner layer, scaled
    const volcanoPhase = 0.5 + 0.5 * Math.sin(time * 0.15);  // 0→1→0, expand then contract
    const volcanoTileRadiusPx = Math.min(VOLCANO_RADIUS_PX, volcanoTileRadiusBase + (VOLCANO_RADIUS_PX - volcanoTileRadiusBase - 10) * volcanoPhase);  // same timing as inner circles, never past volcano_tile1
    drawVolcanoLayer(TileTextures.volcanoTile, volcanoTileRadiusPx);

    // 4 volcano circles: same phase/timing as main volcano_tile, expand/contract in sync
    const volcanoCircleTexture = TileTextures.volcanoTiles || TileTextures.volcanoTile;
    const volcanoCirclePulse = 0.9 + 0.1 * volcanoPhase;
    if (volcanoCircleTexture) {
      for (const circle of this.volcanoCircles) {
        const circleX = circle.x;
        const circleY = circle.y;
        const baseRadius = circle.w / 2;
        const circleRadius = baseRadius * volcanoCirclePulse;
        const lx = circleX - circle.w / 2;
        const ly = circleY - circle.h / 2;
        if (lx + circle.w > left && lx < right && ly + circle.h > top && ly < bottom) {
          ctx.save();
          const circleScreenX = (circleX - camX) * scale + screenW / 2;
          const circleScreenY = (circleY - camY) * scale + screenH / 2;
          const circleScreenR = circleRadius * scale;
          const circleScreenLeft = (circleX - circleRadius - camX) * scale + screenW / 2;
          const circleScreenTop = (circleY - circleRadius - camY) * scale + screenH / 2;
          ctx.beginPath();
          ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
          ctx.clip();
          ctx.translate(circleScreenLeft, circleScreenTop);
          ctx.scale(scale, scale);
          ctx.fillStyle = ctx.createPattern(volcanoCircleTexture, 'repeat');
          ctx.fillRect(0, 0, circleRadius * 2, circleRadius * 2);
          ctx.restore();
        }
      }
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
          ctx.fillStyle = ctx.createPattern(texture, 'repeat');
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
          ctx.fillStyle = ctx.createPattern(texture, 'repeat');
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
              ctx.fillStyle = ctx.createPattern(lakeTileTexture, 'repeat');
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
              ctx.fillStyle = ctx.createPattern(lakeTileTexture, 'repeat');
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
            ctx.fillStyle = ctx.createPattern(lakeFloorTexture, 'repeat');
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
            ctx.fillStyle = ctx.createPattern(islandTileTexture, 'repeat');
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
          ctx.fillStyle = ctx.createPattern(texture, 'repeat');
          ctx.fillRect(0, 0, radiusPx * 2, radiusPx * 2);
        } else {
          ctx.fillStyle = fallbackColor;
          ctx.fillRect(0, 0, radiusPx * 2, radiusPx * 2);
        }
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

    // Land hills: #08992f; ocean hills: #c1b142 + #007ec0 contour — after mud so land hills sit on mud
    /** Screen-space padding so stroke pixels (half-width + AA) never paint inside another hill's fill. */
    const oceanStrokeClipPad = Math.max(1, HILL_OCEAN_STROKE_WIDTH * 0.5 + 1);
    const addOceanHillClipCircles = (ctx, excludeHill) => {
      for (const h of this.hills) {
        if (h === excludeHill || !h.ocean || h.y < this.arcticHeight) continue;
        if (this.getHillBiome(h) !== BIOMES.OCEAN) continue;
        const hx = (h.x - camX) * scale + screenW / 2;
        const hy = (h.y - camY) * scale + screenH / 2;
        ctx.arc(hx, hy, h.radius * scale + oceanStrokeClipPad, 0, Math.PI * 2);
        if (h.bump) {
          const bb = h.bump;
          ctx.arc((bb.x - camX) * scale + screenW / 2, (bb.y - camY) * scale + screenH / 2, bb.radius * scale + oceanStrokeClipPad, 0, Math.PI * 2);
        }
      }
    };
    for (const hill of this.hills) {
      if (hill.y < this.arcticHeight) continue;
      const hb = this.getHillBiome(hill);
      if (hill.ocean) {
        if (hb !== BIOMES.OCEAN) continue;
      } else if (hb !== BIOMES.LAND && hb !== BIOMES.MUD) {
        continue;
      }
      const rPx = hill.radius * scale;
      let visMinX = hill.x - hill.radius;
      let visMaxX = hill.x + hill.radius;
      let visMinY = hill.y - hill.radius;
      let visMaxY = hill.y + hill.radius;
      if (hill.bump) {
        const b = hill.bump;
        visMinX = Math.min(visMinX, b.x - b.radius);
        visMaxX = Math.max(visMaxX, b.x + b.radius);
        visMinY = Math.min(visMinY, b.y - b.radius);
        visMaxY = Math.max(visMaxY, b.y + b.radius);
      }
      if (hill.ocean) {
        const pad = HILL_OCEAN_STROKE_WIDTH / scale;
        visMinX -= pad;
        visMaxX += pad;
        visMinY -= pad;
        visMaxY += pad;
      }
      if (visMaxX < left || visMinX > right || visMaxY < top || visMinY > bottom) continue;
      const sx = (hill.x - camX) * scale + screenW / 2;
      const sy = (hill.y - camY) * scale + screenH / 2;
      ctx.beginPath();
      ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
      if (hill.ocean) {
        ctx.fillStyle = HILL_OCEAN_FILL;
        ctx.fill();
      } else {
        ctx.fillStyle = HILL_COLOR;
        ctx.fill();
      }
      if (hill.bump) {
        const b = hill.bump;
        const bx = (b.x - camX) * scale + screenW / 2;
        const by = (b.y - camY) * scale + screenH / 2;
        const brPx = b.radius * scale;
        ctx.beginPath();
        ctx.arc(bx, by, brPx, 0, Math.PI * 2);
        if (hill.ocean) {
          ctx.fillStyle = HILL_OCEAN_FILL;
          ctx.fill();
        } else {
          ctx.fillStyle = HILL_COLOR;
          ctx.fill();
        }
      }
    }
    for (const hill of this.hills) {
      if (hill.y < this.arcticHeight || !hill.ocean) continue;
      if (this.getHillBiome(hill) !== BIOMES.OCEAN) continue;
      const rPx = hill.radius * scale;
      let visMinX = hill.x - hill.radius;
      let visMaxX = hill.x + hill.radius;
      let visMinY = hill.y - hill.radius;
      let visMaxY = hill.y + hill.radius;
      if (hill.bump) {
        const b = hill.bump;
        visMinX = Math.min(visMinX, b.x - b.radius);
        visMaxX = Math.max(visMaxX, b.x + b.radius);
        visMinY = Math.min(visMinY, b.y - b.radius);
        visMaxY = Math.max(visMaxY, b.y + b.radius);
      }
      const pad = HILL_OCEAN_STROKE_WIDTH / scale;
      visMinX -= pad;
      visMaxX += pad;
      visMinY -= pad;
      visMaxY += pad;
      if (visMaxX < left || visMinX > right || visMaxY < top || visMinY > bottom) continue;
      const sx = (hill.x - camX) * scale + screenW / 2;
      const sy = (hill.y - camY) * scale + screenH / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, screenW, screenH);
      addOceanHillClipCircles(ctx, hill);
      ctx.clip('evenodd');
      ctx.beginPath();
      ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
      ctx.strokeStyle = HILL_OCEAN_STROKE;
      ctx.lineWidth = Math.max(1, HILL_OCEAN_STROKE_WIDTH);
      ctx.stroke();
      ctx.restore();
      if (hill.bump) {
        const b = hill.bump;
        const bx = (b.x - camX) * scale + screenW / 2;
        const by = (b.y - camY) * scale + screenH / 2;
        const brPx = b.radius * scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, screenW, screenH);
        ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
        addOceanHillClipCircles(ctx, hill);
        ctx.clip('evenodd');
        ctx.beginPath();
        ctx.arc(bx, by, brPx, 0, Math.PI * 2);
        ctx.strokeStyle = HILL_OCEAN_STROKE;
        ctx.lineWidth = Math.max(1, HILL_OCEAN_STROKE_WIDTH);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Lava lakes: volcano_tiles boundary circle below, lava on top (pulsation never fully covers boundary)
    const lavaPhase = 0.5 + 0.5 * Math.sin(time * 0.6);  // faster pulsation
    const lavaBoundaryTexture = TileTextures.volcanoTiles || TileTextures.volcanoTile1 || TileTextures.volcanoTile;
    if (lavaBoundaryTexture) {
      for (const lake of this.lavaLakes) {
        const boundaryR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
        const blx = lake.x - boundaryR;
        const bly = lake.y - boundaryR;
        if (blx + boundaryR * 2 > left && blx < right && bly + boundaryR * 2 > top && bly < bottom) {
          ctx.save();
          const boundaryScreenX = (lake.x - camX) * scale + screenW / 2;
          const boundaryScreenY = (lake.y - camY) * scale + screenH / 2;
          const boundaryScreenR = boundaryR * scale;
          const boundaryScreenLeft = (blx - camX) * scale + screenW / 2;
          const boundaryScreenTop = (bly - camY) * scale + screenH / 2;
          ctx.beginPath();
          ctx.arc(boundaryScreenX, boundaryScreenY, boundaryScreenR, 0, Math.PI * 2);
          ctx.clip();
          ctx.translate(boundaryScreenLeft, boundaryScreenTop);
          ctx.scale(scale, scale);
          ctx.fillStyle = ctx.createPattern(lavaBoundaryTexture, 'repeat');
          ctx.fillRect(0, 0, boundaryR * 2, boundaryR * 2);
          ctx.restore();
        }
      }
    }
    const tSpots = time * 5.5;  // faster lava pop pulsation
    if (TileTextures.lavaTile) {
      for (const lake of this.lavaLakes) {
        const boundaryR = lake.boundaryRadius ?? (lake.w / 2 + ts * 0.2);
        const lavaRadiusMin = boundaryR - 8;   // volcano_tiles1 is 8px bigger than lava lake
        const lavaRadiusMax = boundaryR + 8;   // can expand slightly past volcano_tiles1 circumference
        const lakeRadius = lavaRadiusMin + (lavaRadiusMax - lavaRadiusMin) * lavaPhase;
        const lx = lake.x - lakeRadius;
        const ly = lake.y - lakeRadius;
        if (lx + lakeRadius * 2 > left && lx < right && ly + lakeRadius * 2 > top && ly < bottom) {
          ctx.save();
          const lakeScreenX = (lake.x - camX) * scale + screenW / 2;
          const lakeScreenY = (lake.y - camY) * scale + screenH / 2;
          const lakeScreenR = lakeRadius * scale;
          const lakeScreenLeft = (lx - camX) * scale + screenW / 2;
          const lakeScreenTop = (ly - camY) * scale + screenH / 2;
          ctx.beginPath();
          ctx.arc(lakeScreenX, lakeScreenY, lakeScreenR, 0, Math.PI * 2);
          ctx.clip();
          ctx.translate(lakeScreenLeft, lakeScreenTop);
          ctx.scale(scale, scale);
          ctx.fillStyle = ctx.createPattern(TileTextures.lavaTile, 'repeat');
          ctx.fillRect(0, 0, lakeRadius * 2, lakeRadius * 2);
          ctx.restore();
        }
        // 4 smaller lava circles inside main circle (pulsate with same phase)
        if (lake.innerCircles && lake.innerCircles.length) {
          for (const circle of lake.innerCircles) {
            const circleBaseRadius = circle.w / 2;
            const circleRadius = circleBaseRadius * (0.9 + 0.1 * lavaPhase);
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
              ctx.fillStyle = ctx.createPattern(TileTextures.lavaTile, 'repeat');
              ctx.fillRect(0, 0, circleRadius * 2, circleRadius * 2);
              ctx.restore();
            }
          }
        }
        // Lava pops: drawn after main lava and inner circles
        if (lx + lakeRadius * 2 > left && lx < right && ly + lakeRadius * 2 > top && ly < bottom) {
          const maxSpotSize = (lake.w / 2) * 0.35 * scale;
          const lakeCx = (lake.x - camX) * scale + screenW / 2;
          const lakeCy = (lake.y - camY) * scale + screenH / 2;
          for (const s of (lake.spots || [])) {
            const spotPulse = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(tSpots * 0.9 + s.phase));
            const spotSize = maxSpotSize * spotPulse;
            const px = lakeCx + s.ox * (lake.w / 2) * scale;
            const py = lakeCy + s.oy * (lake.h / 2) * scale;
            if (TileTextures.lavaPop) {
              ctx.drawImage(TileTextures.lavaPop, px - spotSize / 2, py - spotSize / 2, spotSize, spotSize);
            } else {
              const grad = ctx.createRadialGradient(px - spotSize / 2, py - spotSize / 2, 0, px, py, spotSize / 2);
              grad.addColorStop(0, '#ffcc66');
              grad.addColorStop(0.5, '#ff6b35');
              grad.addColorStop(1, 'rgba(255,80,20,0.5)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(px, py, spotSize / 2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
    }
    // Lava edge circles: 25px radius, fixed size (no pulse)
    if (TileTextures.lavaTile) {
      for (const lake of this.lavaLakes) {
        if (!lake.edgeCircles || !lake.edgeCircles.length) continue;
        for (const circle of lake.edgeCircles) {
          const edgeR = 25;  // 25px radius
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
            ctx.fillStyle = ctx.createPattern(TileTextures.lavaTile, 'repeat');
            ctx.fillRect(0, 0, edgeR * 2, edgeR * 2);
            ctx.restore();
          }
        }
      }
    }

    // Small circles: 1/4 tile diameter, outside volcano & big circles - draw last so not covered
    const smallCircleTexture = TileTextures.volcanoTiles || TileTextures.volcanoTile;
    const volcanoTileColor = '#8B7355';
    for (const circle of this.volcanoSmallCircles) {
      const lx = circle.x - circle.w / 2;
      const ly = circle.y - circle.h / 2;
      if (lx + circle.w > left && lx < right && ly + circle.h > top && ly < bottom) {
        ctx.save();
        const circleScreenX = (circle.x - camX) * scale + screenW / 2;
        const circleScreenY = (circle.y - camY) * scale + screenH / 2;
        const circleScreenR = Math.max(4, (circle.w / 2) * scale);  // min 4px so visible when zoomed out
        ctx.beginPath();
        ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
        if (smallCircleTexture) {
          ctx.clip();
          const circleScreenLeft = (lx - camX) * scale + screenW / 2;
          const circleScreenTop = (ly - camY) * scale + screenH / 2;
          ctx.translate(circleScreenLeft, circleScreenTop);
          ctx.scale(scale, scale);
          ctx.fillStyle = ctx.createPattern(smallCircleTexture, 'repeat');
          ctx.fillRect(0, 0, circle.w, circle.h);
        } else {
          ctx.fillStyle = volcanoTileColor;
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  drawMinimap(ctx, playerX, playerY) {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const scaleX = w / this.width;
    const scaleY = h / this.height;
    const ts = this.tileSize;

    // Use same tile images/patterns as main map for matching colors
    const drawTile = (c, tx, ty, dx, dy, dW, dH) => {
      const biome = this.getTileBiome(tx, ty);
      if (TileTextures.loaded && biome === BIOMES.LAND && TileTextures.land) {
        c.drawImage(TileTextures.land, dx, dy, dW, dH);
      } else if (TileTextures.loaded && (biome === BIOMES.OCEAN || biome === BIOMES.RIVER) && (TileTextures.oceanMinimap || TileTextures.ocean)) {
        const oceanImg = TileTextures.oceanMinimap || TileTextures.ocean;
        c.drawImage(oceanImg, dx, dy, dW, dH);
      } else if (TileTextures.loaded && biome === BIOMES.ARCTIC && TileTextures.arctic) {
        c.drawImage(TileTextures.arctic, dx, dy, dW, dH);
      } else {
        if (biome === BIOMES.LAND) c.fillStyle = Textures.landPattern(c, 64);
        else if (biome === BIOMES.OCEAN) c.fillStyle = Textures.oceanPattern(c, 64);
        else if (biome === BIOMES.ARCTIC) c.fillStyle = Textures.arcticPattern(c, 64);
        else if (biome === BIOMES.RIVER) c.fillStyle = TileTextures.loaded && (TileTextures.oceanMinimap || TileTextures.ocean)
          ? c.createPattern(TileTextures.oceanMinimap || TileTextures.ocean, 'repeat')
          : Textures.oceanPattern(c, 64);
        else c.fillStyle = BIOME_COLORS[biome];
        c.fillRect(dx, dy, dW + 1, dH + 1);
      }
    };

    const step = 4;
    for (let ty = 0; ty < this.tilesH; ty += step) {
      for (let tx = 0; tx < this.tilesW; tx += step) {
        const dx = (tx * ts) * scaleX;
        const dy = (ty * ts) * scaleY;
        const dW = Math.ceil(ts * step * scaleX);
        const dH = Math.ceil(ts * step * scaleY);
        drawTile(ctx, tx, ty, dx, dy, dW, dH);
      }
    }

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

    const vciMm = volcanoCenterInternalPx(ts);
    const volcanoCenterX = vciMm.x;
    const volcanoCenterY = vciMm.y;
    const VOLCANO_RADIUS_PX = (VOLCANO_TILE1_DIAMETER_TILES / 2) * ts;
    ctx.save();
    ctx.beginPath();
    ctx.arc(volcanoCenterX * scaleX, volcanoCenterY * scaleY, VOLCANO_RADIUS_PX * scaleX, 0, Math.PI * 2);
    if (TileTextures.lavaTile) {
      ctx.clip();
      ctx.translate((volcanoCenterX - VOLCANO_RADIUS_PX) * scaleX, (volcanoCenterY - VOLCANO_RADIUS_PX) * scaleY);
      ctx.scale(scaleX, scaleY);
      ctx.fillStyle = ctx.createPattern(TileTextures.lavaTile, 'repeat');
      ctx.fillRect(0, 0, VOLCANO_RADIUS_PX * 2, VOLCANO_RADIUS_PX * 2);
    } else {
      ctx.fillStyle = BIOME_COLORS[BIOMES.LAVA];
      ctx.fill();
    }
    ctx.restore();
    // River layer: draw after volcano so river stays ocean-colored where they overlap
    const oceanForMinimap = TileTextures.oceanMinimap || TileTextures.ocean;
    ctx.fillStyle = TileTextures.loaded && oceanForMinimap
      ? ctx.createPattern(oceanForMinimap, 'repeat')
      : Textures.oceanPattern(ctx, 64);
    ctx.fillRect(0, riverBandY1, w, bandH);
    ctx.fillRect(0, riverBandY2, w, bandH);
    // Lake layer: circles with same fill as ocean on minimap
    for (const lake of this.lakes) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(lake.x * scaleX, lake.y * scaleY, lake.radius * scaleX, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = TileTextures.loaded && oceanForMinimap
        ? ctx.createPattern(oceanForMinimap, 'repeat')
        : Textures.oceanPattern(ctx, 64);
      const lx = (lake.x - lake.radius) * scaleX;
      const ly = (lake.y - lake.radius) * scaleY;
      const lw = lake.radius * 2 * scaleX;
      const lh = lake.radius * 2 * scaleY;
      ctx.fillRect(lx, ly, lw, lh);
      ctx.restore();
    }
    // Lake islands on minimap: main-map base circle (3 tiles + 10 px), enlarged like hills for readability
    const MINIMAP_ISLAND_RADIUS = (3 * ts + 10) * ISLAND_MINIMAP_RADIUS_SCALE;
    const lakeFloorColor = '#ADA439';  // fallback from lake_floor_tile.png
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
          ctx.fillStyle = ctx.createPattern(TileTextures.lakeFloorTile, 'repeat');
        } else {
          ctx.fillStyle = lakeFloorColor;
        }
        ctx.fillRect(ix - ir, iy - ir, ir * 2, ir * 2);
        ctx.restore();
      }
    }
    // Lava lakes on volcano: lava_tile.png with circle clipping
    if (TileTextures.lavaTile) {
      for (const lake of this.lavaLakes) {
        const lx = (lake.x - lake.w / 2) * scaleX;
        const ly = (lake.y - lake.h / 2) * scaleY;
        ctx.save();
        ctx.beginPath();
        ctx.arc(lake.x * scaleX, lake.y * scaleY, (lake.w / 2) * scaleX, 0, Math.PI * 2);
        ctx.clip();
        ctx.translate(lx, ly);
        ctx.scale(scaleX, scaleY);
        ctx.fillStyle = ctx.createPattern(TileTextures.lavaTile, 'repeat');
        ctx.fillRect(0, 0, lake.w, lake.h);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = BIOME_COLORS[BIOMES.LAVA];
      for (const lake of this.lavaLakes) {
        const lx = (lake.x - lake.w / 2) * scaleX;
        const ly = (lake.y - lake.h / 2) * scaleY;
        const lw = lake.w * scaleX;
        const lh = lake.h * scaleY;
        ctx.fillRect(lx, ly, lw, lh);
      }
    }
    // Ice patches: one circle on minimap, filled with ice_top_tile (color/pattern) to label it
    const iceMiniTop = '#B8E4F5';
    for (const ice of this.icePatches) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(ice.x * scaleX, ice.y * scaleY, ice.radius * scaleX, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = TileTextures.iceTopTile
        ? ctx.createPattern(TileTextures.iceTopTile, 'repeat')
        : iceMiniTop;
      const bx = (ice.x - ice.radius) * scaleX;
      const by = (ice.y - ice.radius) * scaleY;
      const bw = ice.radius * 2 * scaleX;
      const bh = ice.radius * 2 * scaleY;
      ctx.fillRect(bx, by, bw, bh);
      ctx.restore();
    }
    const mudMiniTop = '#8b7355';
    for (const mud of this.mudPatches) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(mud.x * scaleX, mud.y * scaleY, mud.radius * scaleX, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = TileTextures.mudTopTile
        ? ctx.createPattern(TileTextures.mudTopTile, 'repeat')
        : mudMiniTop;
      const bx = (mud.x - mud.radius) * scaleX;
      const by = (mud.y - mud.radius) * scaleY;
      const bw = mud.radius * 2 * scaleX;
      const bh = mud.radius * 2 * scaleY;
      ctx.fillRect(bx, by, bw, bh);
      ctx.restore();
    }
    // Hills: #08992f on minimap; bump = only the disk outside the main hill (same idea as main-map ocean stroke clip)
    for (const hill of this.hills) {
      if (hill.y < this.arcticHeight) continue;
      const hb = this.getHillBiome(hill);
      if (hill.ocean) {
        if (hb !== BIOMES.OCEAN) continue;
      } else if (hb !== BIOMES.LAND && hb !== BIOMES.MUD) {
        continue;
      }
      const hx = hill.x * scaleX;
      const hy = hill.y * scaleY;
      const hr = Math.max(1, hill.radius * scaleX * HILL_MINIMAP_RADIUS_SCALE);
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.fillStyle = HILL_COLOR;
      ctx.fill();
      if (hill.bump) {
        const b = hill.bump;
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
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(playerX * scaleX, playerY * scaleY, 3 * (1 - 0.0667), 0, Math.PI * 2);
    ctx.fill();
  }
}
