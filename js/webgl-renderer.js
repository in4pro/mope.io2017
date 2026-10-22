/**
 * WebGL batch renderer: terrain tiles + food sprites on GPU.
 * Terrain draws to #terrain-canvas; food renders to an offscreen canvas blitted in map.draw.
 */
const WebGLRenderer = (function () {
  const VERT_SRC =
    'attribute vec2 a_pos;' +
    'attribute vec2 a_uv;' +
    'uniform vec2 u_resolution;' +
    'varying vec2 v_uv;' +
    'void main(){' +
    'vec2 c=(a_pos/u_resolution)*2.0-1.0;' +
    'c.y*=-1.0;' +
    'gl_Position=vec4(c,0.0,1.0);' +
    'v_uv=a_uv;' +
    '}';

  const FRAG_SRC =
    'precision mediump float;' +
    'varying vec2 v_uv;' +
    'uniform sampler2D u_tex;' +
    'void main(){' +
    'gl_FragColor=texture2D(u_tex,v_uv);' +
    '}';

  const MAX_VERTS = 65536;
  const BG = [26 / 255, 26 / 255, 46 / 255, 1];

  let ready = false;
  let terrainCanvas = null;
  let foodCanvas = null;
  let terrainGl = null;
  let foodGl = null;
  let terrainProg = null;
  let foodProg = null;
  let terrainBuf = null;
  let foodBuf = null;
  let terrainData = null;
  let foodData = null;
  let terrainVertCount = 0;
  let foodVertCount = 0;
  let screenW = 0;
  let screenH = 0;

  const texCache = Object.create(null);
  let atlasTex = null;
  let atlasInfo = null;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('WebGLRenderer shader error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function linkProgram(gl, vs, fs) {
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('WebGLRenderer program error:', gl.getProgramInfoLog(prog));
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  function setupContext(canvas) {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      desynchronized: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true
    });
    if (!gl) return null;
    const vs = compile(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return null;
    const prog = linkProgram(gl, vs, fs);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!prog) return null;
    const buf = gl.createBuffer();
    const data = new Float32Array(MAX_VERTS * 4);
    return { gl, prog, buf, data };
  }

  function initGlContext(ctx) {
    const gl = ctx.gl;
    const posLoc = gl.getAttribLocation(ctx.prog, 'a_pos');
    const uvLoc = gl.getAttribLocation(ctx.prog, 'a_uv');
    ctx.posLoc = posLoc;
    ctx.uvLoc = uvLoc;
    ctx.uResolution = gl.getUniformLocation(ctx.prog, 'u_resolution');
    ctx.uTex = gl.getUniformLocation(ctx.prog, 'u_tex');
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindBuffer(gl.ARRAY_BUFFER, ctx.buf);
    gl.bufferData(gl.ARRAY_BUFFER, ctx.data.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(posLoc);
    gl.enableVertexAttribArray(uvLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
    gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);
  }

  function textureKey(img) {
    return img.src || 'img:' + img.width + 'x' + img.height + '@' + (img.naturalWidth || 0);
  }

  function ensureTexture(gl, img) {
    if (!img || !img.width) return null;
    const key = textureKey(img);
    let entry = texCache[key];
    if (entry && entry.gl === gl) {
      if (entry.img !== img) {
        gl.bindTexture(gl.TEXTURE_2D, entry.tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        entry.img = img;
      }
      return entry.tex;
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    texCache[key] = { gl, tex, img };
    return tex;
  }

  function ensureAtlasTexture(gl, atlas) {
    if (!atlas || !atlas.canvas) return null;
    if (atlasTex && atlasInfo === atlas) return atlasTex;
    atlasTex = ensureTexture(gl, atlas.canvas);
    atlasInfo = atlas;
    return atlasTex;
  }

  function pushQuad(data, off, x0, y0, x1, y1, u0, v0, u1, v1) {
    let i = off * 4;
    data[i++] = x0; data[i++] = y0; data[i++] = u0; data[i++] = v0;
    data[i++] = x1; data[i++] = y0; data[i++] = u1; data[i++] = v0;
    data[i++] = x0; data[i++] = y1; data[i++] = u0; data[i++] = v1;
    data[i++] = x0; data[i++] = y1; data[i++] = u0; data[i++] = v1;
    data[i++] = x1; data[i++] = y0; data[i++] = u1; data[i++] = v0;
    data[i++] = x1; data[i++] = y1; data[i++] = u1; data[i++] = v1;
    return off + 6;
  }

  function pushRotatedQuad(data, off, cx, cy, hw, hh, angle, u0, v0, u1, v1) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const corners = [
      [-hw, -hh],
      [hw, -hh],
      [-hw, hh],
      [hw, hh]
    ];
    const uvs = [u0, v0, u1, v0, u0, v1, u1, v1];
    const px = [];
    for (let k = 0; k < 4; k++) {
      const lx = corners[k][0];
      const ly = corners[k][1];
      px.push(cx + lx * c - ly * s, cy + lx * s + ly * c);
    }
    let i = off * 4;
    const tri = [0, 1, 2, 2, 1, 3];
    for (let t = 0; t < 6; t++) {
      const vi = tri[t];
      data[i++] = px[vi * 2];
      data[i++] = px[vi * 2 + 1];
      data[i++] = uvs[vi * 2];
      data[i++] = uvs[vi * 2 + 1];
    }
    return off + 6;
  }

  function flushRange(gl, prog, buf, data, startVert, endVert, w, h) {
    if (endVert <= startVert) return;
    gl.useProgram(prog);
    gl.uniform2f(prog.uResolution, w, h);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, endVert * 4));
    gl.drawArrays(gl.TRIANGLES, startVert, endVert - startVert);
  }

  function drawTileLayer(map, camera, w, h) {
    if (!ready || !terrainGl) return false;
    const gl = terrainGl;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const left = camX - w / 2 / scale;
    const top = camY - h / 2 / scale;
    const right = camX + w / 2 / scale;
    const bottom = camY + h / 2 / scale;
    const ts = map.tileSize;
    const OCEAN_Y_SHIFT = OCEAN_Y_SHIFT_TILES * ts;
    const leftBoundary = MAP_CONFIG.lakeTileLeftTile * ts;
    const rightBoundary = (MAP_CONFIG.lakeTileRightTile + 1) * ts;
    const arcticBoundary = map.arcticHeight + 2 * ts - OCEAN_Y_SHIFT;

    gl.viewport(0, 0, w, h);
    gl.clearColor(BG[0], BG[1], BG[2], BG[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (!map._tileAtlas && TileTextures.loaded) {
      map._tileAtlas = MapPerf.buildTileAtlas(map);
    }

    let vertCount = 0;
    const data = terrainData;
    let currentTex = null;
    let batchStart = 0;

    function flushBatch() {
      if (vertCount <= batchStart || !currentTex) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, currentTex);
      gl.uniform1i(terrainProg.uTex, 0);
      flushRange(gl, terrainProg, terrainBuf, data, batchStart, vertCount, w, h);
      batchStart = vertCount;
    }

    function setTexture(tex) {
      if (tex !== currentTex) {
        flushBatch();
        currentTex = tex;
      }
    }

    const useAtlas = map._tileAtlas && scale <= 0.4;
    if (useAtlas) {
      const atlas = map._tileAtlas;
      const tex = ensureAtlasTexture(gl, atlas);
      if (tex) {
        currentTex = tex;
        const srcPerPx = 1 / atlas.pxPerTile;
        const srcX = left * srcPerPx;
        const srcY = top * srcPerPx;
        const srcW = (right - left) * srcPerPx;
        const srcH = (bottom - top) * srcPerPx;
        const destX = (left - camX) * scale + w / 2;
        const destY = (top - camY) * scale + h / 2;
        const destW = (right - left) * scale;
        const destH = (bottom - top) * scale;
        const u0 = srcX / atlas.aw;
        const v0 = srcY / atlas.ah;
        const u1 = (srcX + srcW) / atlas.aw;
        const v1 = (srcY + srcH) / atlas.ah;
        vertCount = pushQuad(data, vertCount, destX, destY, destX + destW, destY + destH, u0, v0, u1, v1);
        flushBatch();
        return true;
      }
    }

    const tileStep = scale < 0.28 ? 4 : scale < 0.38 ? 2 : 1;
    const txStart = Math.max(0, Math.floor(left / ts));
    const txEnd = Math.min(map.tilesW - 1, Math.ceil(right / ts));
    const tyStart = Math.max(0, Math.floor(top / ts));
    const tyEnd = Math.min(map.tilesH - 1, Math.ceil(bottom / ts));

    const texLand = TileTextures.loaded && TileTextures.land ? ensureTexture(gl, TileTextures.land) : null;
    const texOcean = TileTextures.loaded && TileTextures.ocean ? ensureTexture(gl, TileTextures.ocean) : null;
    const texArctic = TileTextures.loaded && TileTextures.arctic ? ensureTexture(gl, TileTextures.arctic) : null;

    for (let ty = tyStart; ty <= tyEnd; ty += tileStep) {
      for (let tx = txStart; tx <= txEnd; tx += tileStep) {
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
        let tex = null;
        if (biome === BIOMES.LAND) tex = texLand;
        else if (biome === BIOMES.OCEAN) tex = texOcean;
        else if (biome === BIOMES.ARCTIC) tex = texArctic;
        if (!tex) continue;
        if (vertCount + 6 > MAX_VERTS) {
          flushBatch();
          batchStart = vertCount;
        }
        setTexture(tex);
        const sx = (tx * ts - camX) * scale + w / 2;
        const sy = (ty * ts - camY) * scale + h / 2;
        const tileRight = ((tx + tileStep) * ts - camX) * scale + w / 2;
        const tileBottom = ((ty + tileStep) * ts - camY) * scale + h / 2;
        vertCount = pushQuad(data, vertCount, sx, sy, tileRight, tileBottom, 0, 0, 1, 1);
      }
    }
    flushBatch();
    return true;
  }

  function drawFoodBatch(map, camera, timeSec, left, top, right, bottom, itemFilter, playerTier) {
    if (!ready || !foodGl || !map.foodItems) return false;
    const gl = foodGl;
    const scale = camera.scale;
    const camX = Math.round(camera.x * 1e4) / 1e4;
    const camY = Math.round(camera.y * 1e4) / 1e4;
    const w = screenW;
    const h = screenH;

    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const indices = typeof window !== 'undefined' && window.__foodGpu
      ? window.__foodGpu.foodQueryIndices(map, left, top, right, bottom)
      : null;
    if (!indices || !indices.length) return true;
    if (!window.__foodGpu) return false;

    const items = map.foodItems;
    const ts = map.tileSize || TILE_SIZE;
    const FOOD_KINDS = window.__foodGpu.FOOD_KINDS;
    const FoodImages = window.__foodGpu.FoodImages;
    const getFoodWorldMaxRadiusPx = window.__foodGpu.getFoodWorldMaxRadiusPx;
    const getFoodWorldHalfExtentsPx = window.__foodGpu.getFoodWorldHalfExtentsPx;
    const kindsNeeded = new Set();
    for (let di = 0; di < indices.length; di++) {
      const f = items[indices[di]];
      if (!f || !f.active) continue;
      if (itemFilter && !itemFilter(f)) continue;
      if (typeof foodDrawsInMainFoodPass === 'function' && !foodDrawsInMainFoodPass(f)) continue;
      if (
        typeof foodDrawsInMainFoodPass !== 'function' &&
        typeof foodFruitDrawsOnTreeLayer === 'function' &&
        foodFruitDrawsOnTreeLayer(f)
      ) {
        continue;
      }
      kindsNeeded.add(f.kind);
    }
    FoodImages.syncLoadedKinds(kindsNeeded, playerTier);

    const drawItems = [];
    for (let di = 0; di < indices.length; di++) {
      const f = items[indices[di]];
      if (!f || !f.active) continue;
      if (itemFilter && !itemFilter(f)) continue;
      if (typeof foodDrawsInMainFoodPass === 'function' && !foodDrawsInMainFoodPass(f)) continue;
      if (
        typeof foodDrawsInMainFoodPass !== 'function' &&
        typeof foodFruitDrawsOnTreeLayer === 'function' &&
        foodFruitDrawsOnTreeLayer(f)
      ) {
        continue;
      }
      const spec = FOOD_KINDS[f.kind];
      if (!spec) continue;
      const pr = getFoodWorldMaxRadiusPx(ts, timeSec, f, spec);
      if (f.x + pr < left || f.x - pr > right || f.y + pr < top || f.y - pr > bottom) continue;
      drawItems.push(f);
    }

    drawItems.sort(function (a, b) {
      return a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0;
    });

    let vertCount = 0;
    const data = foodData;
    let currentTex = null;
    let batchStart = 0;

    function flushBatch() {
      if (vertCount <= batchStart || !currentTex) return;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, currentTex);
      gl.uniform1i(foodProg.uTex, 0);
      flushRange(gl, foodProg, foodBuf, data, batchStart, vertCount, w, h);
      batchStart = vertCount;
    }

    function setTexture(tex) {
      if (tex !== currentTex) {
        flushBatch();
        currentTex = tex;
      }
    }

    for (let di = 0; di < drawItems.length; di++) {
      const f = drawItems[di];
      const spec = FOOD_KINDS[f.kind];
      const img = FoodImages.getForTier(f.kind, playerTier);
      if (!img || !img.width) continue;
      const tex = ensureTexture(gl, img);
      if (!tex) continue;
      if (vertCount + 6 > MAX_VERTS) {
        flushBatch();
        batchStart = vertCount;
      }
      setTexture(tex);
      const ext = getFoodWorldHalfExtentsPx(ts, timeSec, f, spec);
      const sx = (f.x - camX) * scale + w / 2;
      const sy = (f.y - camY) * scale + h / 2;
      const hw = ext.halfW * scale;
      const hh = ext.halfH * scale;
      const ang = spec.noRotate ? 0 : (f.drawAngleRad != null ? f.drawAngleRad : 0);
      if (Math.abs(ang) < 1e-6) {
        vertCount = pushQuad(data, vertCount, sx - hw, sy - hh, sx + hw, sy + hh, 0, 0, 1, 1);
      } else {
        vertCount = pushRotatedQuad(data, vertCount, sx, sy, hw, hh, ang, 0, 0, 1, 1);
      }
    }
    flushBatch();
    return true;
  }

  return {
    isReady() {
      return ready;
    },

    getFoodCanvas() {
      return foodCanvas;
    },

    init(terrainEl, foodEl) {
      if (ready) return true;
      if (!terrainEl || !foodEl) return false;
      terrainCanvas = terrainEl;
      foodCanvas = foodEl;
      const tCtx = setupContext(terrainCanvas);
      const fCtx = setupContext(foodCanvas);
      if (!tCtx || !fCtx) {
        console.warn('WebGLRenderer: WebGL unavailable, using Canvas2D fallback');
        return false;
      }
      terrainGl = tCtx.gl;
      foodGl = fCtx.gl;
      terrainProg = tCtx.prog;
      foodProg = fCtx.prog;
      terrainBuf = tCtx.buf;
      foodBuf = fCtx.buf;
      terrainData = tCtx.data;
      foodData = fCtx.data;
      terrainProg.uTex = terrainGl.getUniformLocation(terrainProg, 'u_tex');
      terrainProg.uResolution = terrainGl.getUniformLocation(terrainProg, 'u_resolution');
      foodProg.uTex = foodGl.getUniformLocation(foodProg, 'u_tex');
      foodProg.uResolution = foodGl.getUniformLocation(foodProg, 'u_resolution');
      initGlContext(tCtx);
      initGlContext(fCtx);
      ready = true;
      return true;
    },

    resize(w, h) {
      screenW = w;
      screenH = h;
      if (!ready) return;
      terrainCanvas.width = w;
      terrainCanvas.height = h;
      foodCanvas.width = w;
      foodCanvas.height = h;
    },

    drawTerrain(map, camera) {
      if (!ready) return false;
      return drawTileLayer(map, camera, screenW, screenH);
    },

    drawFood(map, camera, timeSec, left, top, right, bottom, itemFilter, playerTier) {
      if (!ready) return false;
      return drawFoodBatch(map, camera, timeSec, left, top, right, bottom, itemFilter, playerTier);
    }
  };
})();
