/**
 * Map performance helpers: pattern cache, spatial indices, tile atlas, query buffers.
 */
const MapPerf = (function () {
  const patternByCtx = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  const patternFallback = Object.create(null);

  /** Baked circular clip of a repeating texture — one drawImage instead of save/clip/pattern fillRect per frame. */
  const circlePatternBitmapByImage =
    typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  const circlePatternBitmapFallback = Object.create(null);

  /** Above this world diameter, clip+pattern (matches pre-optimization sharpness). */
  const CIRCLE_PATTERN_BAKE_MAX_PX = 1024;

  function getCirclePatternBitmap(image, pixelDiam) {
    if (!image || pixelDiam < 4) return null;
    const d = Math.min(CIRCLE_PATTERN_BAKE_MAX_PX, Math.max(32, Math.round(pixelDiam)));
    if (circlePatternBitmapByImage) {
      let perImage = circlePatternBitmapByImage.get(image);
      if (!perImage) {
        perImage = new Map();
        circlePatternBitmapByImage.set(image, perImage);
      }
      let bmp = perImage.get(d);
      if (bmp) return bmp;
      const canvas = document.createElement('canvas');
      canvas.width = d;
      canvas.height = d;
      const g = canvas.getContext('2d');
      if (!g) return null;
      g.beginPath();
      g.arc(d / 2, d / 2, d / 2, 0, Math.PI * 2);
      g.clip();
      const pat = g.createPattern(image, 'repeat');
      if (pat) {
        g.fillStyle = pat;
        g.fillRect(0, 0, d, d);
      }
      perImage.set(d, canvas);
      return canvas;
    }
    const id = (image.src || String(image)) + '@' + d;
    if (!circlePatternBitmapFallback[id]) {
      const canvas = document.createElement('canvas');
      canvas.width = d;
      canvas.height = d;
      const g = canvas.getContext('2d');
      if (g) {
        g.beginPath();
        g.arc(d / 2, d / 2, d / 2, 0, Math.PI * 2);
        g.clip();
        const pat = g.createPattern(image, 'repeat');
        if (pat) {
          g.fillStyle = pat;
          g.fillRect(0, 0, d, d);
        }
      }
      circlePatternBitmapFallback[id] = canvas;
    }
    return circlePatternBitmapFallback[id];
  }

  /**
   * Original path: pattern repeats in world pixels (same as map.draw clip+fillRect).
   * Used for very large discs where baking the full world diameter is too heavy.
   */
  function drawWorldPatternDiscClipFill(ctx, cx, cy, radiusPx, texture, camX, camY, scale, screenW, screenH) {
    if (!texture || !ctx || radiusPx <= 0) return false;
    const left = cx - radiusPx;
    const top = cy - radiusPx;
    const right = cx + radiusPx;
    const bottom = cy + radiusPx;
    ctx.save();
    const circleScreenX = (cx - camX) * scale + screenW / 2;
    const circleScreenY = (cy - camY) * scale + screenH / 2;
    const circleScreenR = radiusPx * scale;
    const circleScreenLeft = (left - camX) * scale + screenW / 2;
    const circleScreenTop = (top - camY) * scale + screenH / 2;
    ctx.beginPath();
    ctx.arc(circleScreenX, circleScreenY, circleScreenR, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(circleScreenLeft, circleScreenTop);
    ctx.scale(scale, scale);
    ctx.fillStyle = getCachedPattern(ctx, texture);
    ctx.fillRect(0, 0, right - left, bottom - top);
    ctx.restore();
    return true;
  }

  /**
   * Draw a world-space disc filled with a repeating texture (scaled to screen).
   * Bake size matches world diameter so tile repeat matches the legacy clip path.
   * Returns true if drawn, false if skipped (no texture / off-screen / too small).
   */
  function drawWorldPatternDisc(ctx, cx, cy, radiusPx, texture, camX, camY, scale, screenW, screenH) {
    if (!texture || !ctx || radiusPx <= 0) return false;
    const screenR = radiusPx * scale;
    if (screenR < 0.75) return false;
    const worldDiam = radiusPx * 2;
    if (worldDiam > CIRCLE_PATTERN_BAKE_MAX_PX) {
      return drawWorldPatternDiscClipFill(
        ctx,
        cx,
        cy,
        radiusPx,
        texture,
        camX,
        camY,
        scale,
        screenW,
        screenH
      );
    }
    const bakeDiam = Math.max(32, Math.round(worldDiam / 16) * 16);
    const bmp = getCirclePatternBitmap(texture, bakeDiam);
    if (!bmp) {
      return drawWorldPatternDiscClipFill(
        ctx,
        cx,
        cy,
        radiusPx,
        texture,
        camX,
        camY,
        scale,
        screenW,
        screenH
      );
    }
    const sx = (cx - camX) * scale + screenW / 2 - screenR;
    const sy = (cy - camY) * scale + screenH / 2 - screenR;
    const size = screenR * 2;
    ctx.drawImage(bmp, sx, sy, size, size);
    return true;
  }

  function getCachedPattern(ctx, image) {
    if (!image || !ctx) return null;
    if (patternByCtx) {
      let perCtx = patternByCtx.get(ctx);
      if (!perCtx) {
        perCtx = new Map();
        patternByCtx.set(ctx, perCtx);
      }
      let pat = perCtx.get(image);
      if (!pat) {
        pat = ctx.createPattern(image, 'repeat');
        if (pat) perCtx.set(image, pat);
      }
      return pat;
    }
    const id = image.src || String(image);
    if (!patternFallback[id]) {
      patternFallback[id] = ctx.createPattern(image, 'repeat');
    }
    return patternFallback[id];
  }

  function buildPointSpatialIndex(items, cellPx, getX, getY, mapWidth, mapHeight) {
    const cell = cellPx;
    const mw = mapWidth != null ? mapWidth : 30000;
    const mh = mapHeight != null ? mapHeight : 30000;
    const cols = Math.max(1, Math.ceil(mw / cell));
    const rows = Math.max(1, Math.ceil(mh / cell));
    const grid = Object.create(null);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const x = getX(it);
      const y = getY(it);
      const ix = Math.min(cols - 1, Math.max(0, Math.floor(x / cell)));
      const iy = Math.min(rows - 1, Math.max(0, Math.floor(y / cell)));
      const k = ix + ',' + iy;
      if (!grid[k]) grid[k] = [];
      grid[k].push(i);
    }
    return { grid, cell, cols, rows };
  }

  function queryPointSpatialIndex(index, left, top, right, bottom, out, stamp, gen) {
    if (!index || !index.grid) return 0;
    const cell = index.cell;
    const cols = index.cols;
    const rows = index.rows;
    const ix0 = Math.max(0, Math.floor(left / cell) - 1);
    const ix1 = Math.min(cols - 1, Math.floor(right / cell) + 1);
    const iy0 = Math.max(0, Math.floor(top / cell) - 1);
    const iy1 = Math.min(rows - 1, Math.floor(bottom / cell) + 1);
    let n = 0;
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const bucket = index.grid[ix + ',' + iy];
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const idx = bucket[b];
          if (stamp[idx] === gen) continue;
          stamp[idx] = gen;
          out[n++] = idx;
        }
      }
    }
    return n;
  }

  /** Move one indexed item to a new cell after position changes (avoids full grid rebuild). */
  function updatePointSpatialIndex(index, itemIdx, x, y, itemCells) {
    if (!index || !index.grid) return false;
    const cell = index.cell;
    const cols = index.cols;
    const rows = index.rows;
    const ix = Math.min(cols - 1, Math.max(0, Math.floor(x / cell)));
    const iy = Math.min(rows - 1, Math.max(0, Math.floor(y / cell)));
    const newKey = ix + ',' + iy;
    const prevKey = itemCells[itemIdx];
    if (prevKey === newKey) return false;
    if (prevKey) {
      const oldBucket = index.grid[prevKey];
      if (oldBucket) {
        const at = oldBucket.indexOf(itemIdx);
        if (at >= 0) {
          oldBucket[at] = oldBucket[oldBucket.length - 1];
          oldBucket.pop();
        }
      }
    }
    if (!index.grid[newKey]) index.grid[newKey] = [];
    index.grid[newKey].push(itemIdx);
    itemCells[itemIdx] = newKey;
    return true;
  }

  function buildTileAtlas(map) {
    const ts = map.tileSize;
    const pxPerTile = 8;
    const aw = map.tilesW * pxPerTile;
    const ah = map.tilesH * pxPerTile;
    const canvas = document.createElement('canvas');
    canvas.width = aw;
    canvas.height = ah;
    const c = canvas.getContext('2d');
    if (!c) return null;
    const OCEAN_Y_SHIFT = OCEAN_Y_SHIFT_TILES * ts;
    const leftBoundary = MAP_CONFIG.lakeTileLeftTile * ts;
    const rightBoundary = (MAP_CONFIG.lakeTileRightTile + 1) * ts;
    const arcticBoundary = map.arcticHeight + 2 * ts - OCEAN_Y_SHIFT;
    for (let ty = 0; ty < map.tilesH; ty++) {
      for (let tx = 0; tx < map.tilesW; tx++) {
        let biome = map.getTileBiome(tx, ty);
        if (biome === BIOMES.OCEAN) {
          const cx = tx * ts + ts / 2;
          const cy = ty * ts + ts / 2;
          const pastLeft = cx >= leftBoundary && cx < leftBoundary + ts && cy >= arcticBoundary;
          const pastRight = cx >= rightBoundary - ts && cx < rightBoundary && cy >= arcticBoundary;
          const pastArctic =
            cy >= map.arcticHeight && cy < arcticBoundary && (cx < leftBoundary || cx >= rightBoundary);
          if (pastLeft || pastRight || pastArctic) {
            biome = ty < MAP_CONFIG.arcticRows ? BIOMES.ARCTIC : BIOMES.LAND;
          }
        }
        const dx = tx * pxPerTile;
        const dy = ty * pxPerTile;
        if (TileTextures.loaded && biome === BIOMES.LAND && TileTextures.land) {
          c.drawImage(TileTextures.land, 0, 0, 100, 100, dx, dy, pxPerTile, pxPerTile);
        } else if (TileTextures.loaded && biome === BIOMES.OCEAN && TileTextures.ocean) {
          c.drawImage(TileTextures.ocean, 0, 0, 100, 100, dx, dy, pxPerTile, pxPerTile);
        } else if (TileTextures.loaded && biome === BIOMES.ARCTIC && TileTextures.arctic) {
          c.drawImage(TileTextures.arctic, 0, 0, 100, 100, dx, dy, pxPerTile, pxPerTile);
        } else {
          if (biome === BIOMES.LAND) c.fillStyle = '#08992f';
          else if (biome === BIOMES.OCEAN) c.fillStyle = '#c1b142';
          else if (biome === BIOMES.ARCTIC) c.fillStyle = '#21883c';
          else c.fillStyle = BIOME_COLORS[biome] || '#333';
          c.fillRect(dx, dy, pxPerTile + 1, pxPerTile + 1);
        }
      }
    }
    return { canvas, pxPerTile, aw, ah };
  }

  return {
    getCachedPattern,
    getCirclePatternBitmap,
    drawWorldPatternDisc,
    drawWorldPatternDiscClipFill,
    CIRCLE_PATTERN_BAKE_MAX_PX,
    buildPointSpatialIndex,
    queryPointSpatialIndex,
    updatePointSpatialIndex,
    buildTileAtlas,
    BUSH_CELL_PX: 800,
    MUSHROOM_BUSH_CELL_PX: 500
  };
})();
