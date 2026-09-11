/**
 * Offscreen terrain cache — blit tiles + beach to the main canvas; skip when atlas/zoom lerp is cheaper.
 */
const LayerRenderer = (function () {
  const BG = '#1a1a2e';
  const ATLAS_MAX_SCALE = 0.4;
  const SCALE_QUANTUM = 0.05;
  let bufferCanvas = null;
  let bufferCtx = null;
  let screenW = 0;
  let screenH = 0;
  let cacheKey = '';
  let cacheCam = null;

  function quantizeCamera(camera) {
    const ts = typeof TILE_SIZE !== 'undefined' ? TILE_SIZE : 100;
    const tx = Math.floor(camera.x / ts);
    const ty = Math.floor(camera.y / ts);
    const sq = Math.round(camera.scale / SCALE_QUANTUM) * SCALE_QUANTUM;
    return {
      x: (tx + 0.5) * ts,
      y: (ty + 0.5) * ts,
      scale: sq
    };
  }

  function makeCacheKey(camera, w, h) {
    const q = quantizeCamera(camera);
    return q.x + '|' + q.y + '|' + q.scale + '|' + w + '|' + h;
  }

  function ensureBuffer(w, h) {
    if (!bufferCanvas) {
      bufferCanvas = document.createElement('canvas');
      bufferCtx = bufferCanvas.getContext('2d', { desynchronized: true });
    }
    if (bufferCanvas.width !== w || bufferCanvas.height !== h) {
      bufferCanvas.width = w;
      bufferCanvas.height = h;
      cacheKey = '';
    }
    screenW = w;
    screenH = h;
  }

  function shouldCache(camera) {
    if (!camera || !(camera.scale > 0)) return false;
    if (camera.povLerp) return false;
    if (camera.scale <= ATLAS_MAX_SCALE) return false;
    return true;
  }

  function redrawTerrain(map, viewCamera, timeSec) {
    if (!bufferCtx || !map) return;
    cacheCam = quantizeCamera(viewCamera);
    bufferCtx.fillStyle = BG;
    bufferCtx.fillRect(0, 0, screenW, screenH);
    map.draw(bufferCtx, cacheCam, timeSec, timeSec, { layerPhase: 'terrain' });
  }

  function blitTerrainBuffer(targetCtx, viewCamera) {
    if (!targetCtx || !bufferCtx || !cacheCam) return;
    targetCtx.fillStyle = BG;
    targetCtx.fillRect(0, 0, screenW, screenH);
    const dx = (cacheCam.x - viewCamera.x) * viewCamera.scale;
    const dy = (cacheCam.y - viewCamera.y) * viewCamera.scale;
    targetCtx.drawImage(bufferCanvas, dx, dy);
  }

  return {
    /** Off by default — enable after verifying FPS gain at your zoom level. */
    enabled: false,

    /** Resize offscreen buffer when the game canvas dimensions change. */
    resize(w, h) {
      ensureBuffer(w, h);
    },

    /** True when terrain should be blit from cache instead of drawn in map.draw. */
    useCache(camera) {
      return this.enabled && shouldCache(camera);
    },

    /**
     * Blit cached terrain to targetCtx when beneficial; returns true if map.draw can skip static terrain.
     */
    blitTerrain(targetCtx, map, viewCamera, timeSec) {
      if (!this.useCache(viewCamera) || !targetCtx) return false;
      ensureBuffer(screenW || targetCtx.canvas.width, screenH || targetCtx.canvas.height);
      const key = makeCacheKey(viewCamera, screenW, screenH);
      if (key !== cacheKey) {
        cacheKey = key;
        redrawTerrain(map, viewCamera, timeSec);
      }
      blitTerrainBuffer(targetCtx, viewCamera);
      return true;
    },

    clearCaches() {
      cacheKey = '';
      cacheCam = null;
    }
  };
})();
