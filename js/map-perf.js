/**
 * Map performance helpers: pattern cache, spatial indices, tile atlas, query buffers.
 */
const MapPerf = (function () {
  const patternByCtx = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  const patternFallback = Object.create(null);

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
    buildPointSpatialIndex,
    queryPointSpatialIndex,
    updatePointSpatialIndex,
    buildTileAtlas,
    BUSH_CELL_PX: 800,
    MUSHROOM_BUSH_CELL_PX: 500
  };
})();
