// Mope.io September 2017 - Main Game
// Browser-based .io game

function formatAnimalName(key) {
  const special = {
    arctic_hare: 'Arctic Hare',
    arctic_fox: 'Arctic Fox',
    snow_leopard: 'Snow Leopard',
    polar_bear: 'Polar Bear',
    sabertooth_tiger: 'Sabertooth Tiger',
    killer_whale: 'Killer Whale',
    blue_whale: 'Blue Whale'
  };
  if (special[key]) return special[key];
  return key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())
    .replace(/_/g, ' ').trim();
}

const canvas = document.getElementById('game-canvas');
if (!canvas) {
  document.body.innerHTML = '<div style="color:#fff;padding:20px;font-family:sans-serif">Error: game-canvas element not found. Check that index.html is loaded correctly.</div>';
  throw new Error('game-canvas not found');
}
const ctx = canvas.getContext('2d');
if (!ctx) {
  document.body.innerHTML = '<div style="color:#fff;padding:20px;font-family:sans-serif">Error: Could not get 2D canvas context. Try a different browser.</div>';
  throw new Error('getContext 2d failed');
}
const minimapCanvas = document.getElementById('minimap');
const fpsCounterEl = document.getElementById('fps-counter');
/** How often the on-screen FPS label is refreshed (ms). */
const FPS_UPDATE_INTERVAL_MS = 1000;
const fpsState = {
  frameCount: 0,
  windowStart: 0
};
const TEMP_DISABLE_MINIMAP = false;
/** HUD bar size as fraction of game canvas (Mope.io reference proportions). */
const HUD_BAR_HEIGHT_RATIO = 0.030075188;
const HUD_XP_BAR_WIDTH_RATIO = 0.901538462;
const HUD_WATER_BAR_WIDTH_RATIO = 0.236538462;
if (minimapCanvas && TEMP_DISABLE_MINIMAP) {
  minimapCanvas.style.display = 'none';
} else if (minimapCanvas) {
  minimapCanvas.style.display = '';
}

// Resize canvas to fill window (ensure minimum size to prevent blank 0x0 canvas)
function layoutHudBars() {
  const waterBar = document.getElementById('water-bar');
  const xpBar = document.getElementById('xp-bar');
  if (!waterBar || !xpBar) return;
  const w = canvas.clientWidth || canvas.width;
  const h = canvas.clientHeight || canvas.height;
  const barH = h * HUD_BAR_HEIGHT_RATIO;
  waterBar.style.height = barH + 'px';
  xpBar.style.height = barH + 'px';
  waterBar.style.width = w * HUD_WATER_BAR_WIDTH_RATIO + 'px';
  xpBar.style.width = w * HUD_XP_BAR_WIDTH_RATIO + 'px';
}

function resize() {
  const w = Math.max(100, window.innerWidth || 100);
  const h = Math.max(100, window.innerHeight || 100);
  canvas.width = w;
  canvas.height = h;
  if (minimapCanvas) {
    minimapCanvas.width = MAP_TILES_W;
    minimapCanvas.height = MAP_TILES_H;
  }
  layoutHudBars();
}
resize();
window.addEventListener('resize', resize);

// Player sprite loader — collision uses only non-transparent pixels (see collisionSamples)
const PLAYER_SPRITE_ALPHA_THRESHOLD = 28;
/** Sample every Nth pixel horizontally/vertically when building collision points (balance cost vs smoothness). */
const PLAYER_COLLISION_PIXEL_STEP = 10;
const PLAYER_COLLISION_SAMPLES_MAX = 480;

/** Default ocean animal per tier (see animals.md). */
const TIER_OCEAN_ANIMAL = {
  1: 'shrimp',
  2: 'trout',
  3: 'crab',
  4: 'seahorse',
  5: 'squid',
  6: 'jellyfish',
  7: 'turtle',
  8: 'stingray',
  9: 'pufferfish',
  10: 'swordfish',
  11: 'octopus',
  12: 'shark',
  13: 'killer_whale',
  14: 'blue_whale',
  15: 'kraken'
};

/** Default land animal per tier (see animals.md). Tier 7 → zebra, tier 9 → gorilla. */
const TIER_LAND_ANIMAL = {
  1: 'mouse',
  2: 'rabbit',
  3: 'pig',
  4: 'mole',
  5: 'deer',
  6: 'fox',
  7: 'zebra',
  8: 'cheetah',
  9: 'gorilla',
  10: 'bear',
  11: 'crocodile',
  12: 'rhino',
  13: 'hippo',
  14: 'elephant',
  15: 'dragon',
  16: 'black_dragon',
  17: 'black_dragon'
};

const BLACK_DRAGON_TIER = 16;
const BLACK_DRAGON_NEXT_XP = 20000000;

const UPGRADE_UI_AUTO_SEC = 15;
const UPGRADE_BRACKET_IMG_PX = 150;
const UPGRADE_BRACKET_PX = 166;
const UPGRADE_BRACKET_GAP = 14;
const UPGRADE_BRACKET_EMPHASIS_SCALE = 1.12;
const UPGRADE_UI_TOP = 88;
const UPGRADE_UI_DROP_MS = 450;
const UPGRADE_BRACKET_FILL = 'rgba(34, 154, 58, 0.82)';
const UPGRADE_BRACKET_FILL_OCEAN = 'rgba(37, 155, 158, 0.82)';
const UPGRADE_BRACKET_FILL_ARCTIC = 'rgba(176, 216, 230, 0.88)';
const UPGRADE_BRACKET_RING_LAND = '#09992f';
const UPGRADE_BRACKET_RING_OCEAN = '#007ec0';
const UPGRADE_BRACKET_RING_ARCTIC = '#ffffff';
const UPGRADE_BRACKET_HOVER_RGB_BOOST = 28;
const UPGRADE_BRACKET_HOVER_ALPHA_BOOST = 0.12;

const upgradeImageCache = {};

/** Filename overrides for upgrade bracket previews. */
const UPGRADE_ANIMAL_SPRITE = {
  boa: 'boa_constrictor',
  spider: 'giant_spider',
  black_dragon: 'black_dragon'
};

const UPGRADE_ANIMAL_DISPLAY = {
  black_dragon: 'Black Dragon',
  arctic_hare: 'Arctic Hare',
  arctic_fox: 'Arctic Fox',
  snow_leopard: 'Snow Leopard',
  polar_bear: 'Polar Bear',
  sabertooth_tiger: 'Sabertooth Tiger',
  killer_whale: 'Killer Whale',
  blue_whale: 'Blue Whale',
  kraken: 'The Kraken',
  boa: 'Boa',
  spider: 'Spider'
};

const PlayerSprite = {
  _imgs: {},
  _loading: {},
  /** Body radius in sprite px: opaque pixels from center down-left at 45°. */
  _radiusPx: {},
  currentAnimal: 'mouse',
  imgWidth: 0,
  imgHeight: 0,
  /** Array of { lx, ly } in world units from sprite center (pivot); matches map hill collision. */
  collisionSamples: null,
  spritePath(animal) {
    if (animal === 'black_dragon') return 'animals/volcano/black_dragon.png';
    if (animal === 'boa') return 'animals/land/boa_constrictor.png';
    if (animal === 'spider') return 'animals/land/giant_spider.png';
    if (OCEAN_ANIMALS[animal]) return 'animals/ocean/' + animal + '.png';
    if (ARCTIC_ANIMALS[animal]) return 'animals/arctic/' + animal + '.png';
    return 'animals/land/' + animal + '.png';
  },
  getImage(animal) {
    const key = animal || this.currentAnimal;
    return this._imgs[key] || this._imgs.mouse || null;
  },
  getSpriteRadiusPx(animal) {
    const key = animal || this.currentAnimal;
    const cached = this._radiusPx[key];
    if (cached > 0) return cached;
    const img = this.getImage(key);
    if (img) {
      const r = this._measureHorizontalRadiusFromImage(img);
      if (r > 0) {
        this._radiusPx[key] = r;
        return r;
      }
    }
    const h = (img && (img.naturalHeight || img.height)) || this.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
    return h / 2;
  },
  _measureHorizontalRadiusFromImage(img) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return 0;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 0;
    ctx.drawImage(img, 0, 0);
    let id;
    try {
      id = ctx.getImageData(0, 0, w, h);
    } catch (e) {
      return 0;
    }
    return this._measureHorizontalRadiusFromPixels(id.data, w, h);
  },
  /** From image center, step down-left (45°) until a fully transparent pixel; count opaque steps. */
  _measureHorizontalRadiusFromPixels(pix, w, h) {
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    let radius = 0;
    for (let i = 0; ; i++) {
      const x = cx - i;
      const y = cy + i;
      if (x < 0 || y >= h) break;
      if (pix[(y * w + x) * 4 + 3] === 0) break;
      radius++;
    }
    return radius;
  },
  load(callback) {
    this.setAnimal('mouse', callback);
  },
  setAnimal(animal, callback) {
    const key = animal || 'mouse';
    if (this._imgs[key]) {
      this.currentAnimal = key;
      this._setActiveDimensions(key);
      if (callback) callback();
      return;
    }
    if (this._loading[key]) {
      this._loading[key].push(callback || (() => {}));
      return;
    }
    this._loading[key] = [callback || (() => {})];
    const img = new Image();
    img.onload = () => {
      this._imgs[key] = img;
      this.currentAnimal = key;
      this._setActiveDimensions(key);
      const cbs = this._loading[key];
      delete this._loading[key];
      for (let i = 0; i < cbs.length; i++) cbs[i]();
    };
    img.onerror = () => {
      const cbs = this._loading[key];
      delete this._loading[key];
      console.warn('PlayerSprite failed to load:', key);
      if (key !== 'mouse') this.setAnimal('mouse', () => { for (let i = 0; i < cbs.length; i++) cbs[i](); });
      else for (let i = 0; i < cbs.length; i++) cbs[i]();
    };
    img.src = this.spritePath(key);
  },
  _setActiveDimensions(animal) {
    const img = this._imgs[animal];
    if (!img) return;
    this.imgWidth = img.naturalWidth || img.width;
    this.imgHeight = img.naturalHeight || img.height;
    try {
      this._buildCollisionSamplesFromImage(img, animal);
    } catch (e) {
      console.warn('PlayerSprite collision samples skipped:', e && e.message ? e.message : e);
      this.collisionSamples = [{ lx: 0, ly: 0 }];
    }
  },
  _buildCollisionSamplesFromImage(img, animal) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) {
      this.collisionSamples = null;
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      this.collisionSamples = null;
      return;
    }
    ctx.drawImage(img, 0, 0);
    let id;
    try {
      id = ctx.getImageData(0, 0, w, h);
    } catch (e) {
      this.collisionSamples = [{ lx: 0, ly: 0 }];
      return;
    }
    const pix = id.data;
    if (!this._radiusPx) this._radiusPx = {};
    this._radiusPx[animal] = this._measureHorizontalRadiusFromPixels(pix, w, h);
    const ts = TILE_SIZE;
    const scale = ts / h;
    const samples = [];
    for (let v = 0; v < h; v += PLAYER_COLLISION_PIXEL_STEP) {
      for (let u = 0; u < w; u += PLAYER_COLLISION_PIXEL_STEP) {
        const a = pix[(v * w + u) * 4 + 3];
        if (a < PLAYER_SPRITE_ALPHA_THRESHOLD) continue;
        const lx = (u + 0.5 - w / 2) * scale;
        const ly = (v + 0.5 - h / 2) * scale;
        samples.push({ lx, ly });
      }
    }
    if (samples.length > PLAYER_COLLISION_SAMPLES_MAX) {
      const stride = Math.ceil(samples.length / PLAYER_COLLISION_SAMPLES_MAX);
      const thinned = [];
      for (let i = 0; i < samples.length; i += stride) thinned.push(samples[i]);
      this.collisionSamples = thinned;
    } else {
      this.collisionSamples = samples.length ? samples : [{ lx: 0, ly: 0 }];
    }
    if (!this.collisionSamples.length) this.collisionSamples = [{ lx: 0, ly: 0 }];
  }
};

const MIN_SCALE = 0.25;  // capped zoom-out to avoid excessive tile draw cost
const MAX_SCALE = typeof CAMERA_MAX_SCALE !== 'undefined' ? CAMERA_MAX_SCALE : 3;
const ZOOM_FACTOR = 1.12;

/** Ice: a along φ₀ (travel) + (F₂−F₁) along φ₁ (facing); v in world space + light steer. */
const ICE_F1 = 0.003;
const ICE_F2_SCALE = 0.09;
const ICE_REF_SPEED = TILE_SIZE * 3;
const ICE_VEL_STEER_RATE = 1.6;
const ICE_V0_REDIRECT = 0.22;
const ICE_STEER_FADE = 1.4;
const ICE_STEER_TURN_THRESHOLD = 0.2;

// Camera zoom: pov.w tiles visible across screen width; based on current animal, not XP tier.
function getDefaultScale(player) {
  const p = player || game.player;
  const tier = p ? getAnimalTier(p.animal) : 1;
  const pov = getTierDefaultPovTiles(tier);
  return canvas.width / (pov.w * TILE_SIZE);
}

function startCameraPovLerp(player) {
  const target = getDefaultScale(player);
  if (Math.abs(game.camera.scale - target) < 1e-6) {
    game.camera.scale = target;
    game.camera.povLerp = null;
    return;
  }
  game.camera.povLerp = {
    from: game.camera.scale,
    to: target,
    startMs: performance.now()
  };
}

function updateCameraPovLerp(nowMs) {
  const lerp = game.camera.povLerp;
  if (!lerp) return;
  const duration = typeof POV_LERP_MS !== 'undefined' ? POV_LERP_MS : 650;
  const t = Math.min(1, (nowMs - lerp.startMs) / duration);
  const eased = 1 - Math.pow(1 - t, 3);
  game.camera.scale = lerp.from + (lerp.to - lerp.from) * eased;
  if (t >= 1) {
    game.camera.scale = lerp.to;
    game.camera.povLerp = null;
  }
}

// Game state
const game = {
  map: null,
  player: null,
  particles: [],
  camera: { x: 0, y: 0, scale: 1, povLerp: null },
  keys: {},
  mouse: { x: 0, y: 0, worldX: 0, worldY: 0 },
  mouseLeftHeld: false,
  mouseInitialized: false,
  lastTime: 0,
  upgradeUI: null,
  cameraScaleInitialized: false,
  ready: false,
  floatingMessage: null,  // { text, until } - drawn above player in world
  /** When true, minimap draws chunk border grid (see /sb, /hb). */
  showMinimapChunkBorders: false,
  /** When true, minimap draws resource-spawner tier (1–3) on each chunk (see /st, /ht). */
  showMinimapChunkTiers: false,
  /** When true, minimap marks fruit trees: banana=yellow, coconut=brown (see /show ft, /hide ft). */
  showMinimapFruitTrees: false,
  /** When true, marks land + arctic berry bushes on the minimap (see /sbush, /hbush). */
  showMinimapBushLabels: false,
  /** Animated HUD fill display values (see updateUI). */
  hud: {
    water: { value: 100, from: 100, target: 100, startMs: null },
    xpFill: { value: 0, from: 0, target: 0, startMs: null }
  },
  lastDevXpBoostMs: 0,
  lastDevXpHoldMs: 0
};

const HUD_FILL_ANIM_MS = 480;
const DEV_XP_BOOST_COOLDOWN_MS = 500;
const DEV_XP_HOLD_COOLDOWN_MS = 500;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function hudAnimateChannel(channel, target, nowMs) {
  if (channel.target !== target) {
    channel.from = channel.value;
    channel.target = target;
    channel.startMs = nowMs;
  }
  if (channel.startMs == null) {
    channel.value = target;
    return channel.value;
  }
  const t = Math.min(1, (nowMs - channel.startMs) / HUD_FILL_ANIM_MS);
  if (t >= 1) {
    channel.value = channel.target;
    channel.startMs = null;
    return channel.value;
  }
  channel.value = channel.from + (channel.target - channel.from) * easeInOutCubic(t);
  return channel.value;
}

/** XP progress within current tier (0–1) toward the next tier threshold. Max tier stays full. */
function getXpBarFillRatio(xp) {
  const tier = getTier(xp);
  if (tier >= TIERS.length) return 1;
  const tierMin = TIERS[tier - 1].min;
  const tierMax = TIERS[tier].min;
  if (tierMax <= tierMin) return 1;
  return Math.max(0, Math.min(1, (xp - tierMin) / (tierMax - tierMin)));
}

function getNextTierXpThreshold(xp) {
  const tier = getTier(xp);
  if (tier >= TIERS.length) return null;
  return TIERS[tier].min;
}

/** XP span from current tier floor to next tier threshold. */
function getCurrentTierXpSpan(xp) {
  const tier = getTier(xp);
  if (tier >= TIERS.length) {
    const last = TIERS[TIERS.length - 1];
    const prev = TIERS[TIERS.length - 2];
    return last.min - prev.min;
  }
  return TIERS[tier].min - TIERS[tier - 1].min;
}

/** Dev boost (U key): 20% of the current tier XP threshold span. */
function getDevXpBoostAmount(xp) {
  return getCurrentTierXpSpan(xp) * 0.2;
}

function formatHudXp(xp) {
  if (xp >= 1000000) {
    const v = xp / 1000000;
    return (v >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/\.?0+$/, '')) + 'M';
  }
  if (xp >= 1000) {
    const v = xp / 1000;
    return (v >= 100 ? v.toFixed(0) : v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')) + 'K';
  }
  return String(Math.floor(xp));
}

const DASH_DURATION_SEC = 1;
const DASH_RAMP_UP_SEC = 0.3;
const DASH_PEAK_SPEED_TILES = 2.4;

function playerDashRiverCurrent(map, x, y, dashDirX, dashDirY) {
  const full = map.getRiverCurrent(x, y, false);
  if (full.vx === 0 && full.vy === 0) return full;
  const cmag = Math.hypot(full.vx, full.vy);
  const cosAngle = (dashDirX * full.vx + dashDirY * full.vy) / cmag;
  if (cosAngle < 0) return full;
  return map.getRiverCurrent(x, y, true);
}

function playerDashSpeedFactor(elapsedSec) {
  if (elapsedSec <= 0 || elapsedSec >= DASH_DURATION_SEC) return 0;
  if (elapsedSec < DASH_RAMP_UP_SEC) {
    const t = elapsedSec / DASH_RAMP_UP_SEC;
    return t * t * (3 - 2 * t);
  }
  const t = (elapsedSec - DASH_RAMP_UP_SEC) / (DASH_DURATION_SEC - DASH_RAMP_UP_SEC);
  const u = 1 - t;
  return u * u * (3 - 2 * u);
}

function playerIsDashActive(player) {
  return !!(player && player._dashPeakSpeed > 0);
}

// Player class
class Player {
  constructor() {
    // Spawn in center of map (land)
    this.x = MAP_CONFIG.width / 2;
    this.y = MAP_CONFIG.height / 2;
    this.vx = 0;
    this.vy = 0;
    this.iceVx = 0;
    this.iceVy = 0;
    this.iceAccelMag = 0;
    this.iceAccelX = 0;
    this.iceAccelY = 0;
    this.iceVelPhiPrev = null;
    this.iceSteerFade = 0;
    this.landPrevVx = 0;
    this.landPrevVy = 0;
    this.landAccelMag = 0;
    this.landAccelX = 0;
    this.landAccelY = 0;
    this._foodDragMult = 1;
    this._dashMoveBlend = 0;
    this._dashElapsed = 0;
    this._dashPeakSpeed = 0;
    this._dashDirX = 0;
    this._dashDirY = 0;
    this.angle = 0;
    this.xp = 0;
    this.water = 100;
    this.health = 100;
    this.maxHealth = 100;
    this.animal = 'mouse';
    this.biome = 'land';
    this.size = 12;
    this.speed = 1;
    this.color = '#8B4513';
    this.abilityCooldown = 0;
    this.abilityActive = false;
    this.running = false;
    this.diving = false;
    this.breath = 100;
    this.stunned = 0;
    this.poisoned = 0;
    this.invulnerable = 120; // 2s spawn invuln
    this.lastHitTime = 0;
    this.movedTowardCursor = false;
    this.currentMoveSpeed = 0;
    this.visualTileScale = computePlayerVisualTileScale('mouse', 0);
    this.updateFromAnimal();
  }

  getTargetVisualTileScale() {
    return computePlayerVisualTileScale(
      this.animal,
      getEffectiveXpForAnimalTier(this.animal, this.xp)
    );
  }

  updateVisualGrowth(dt) {
    const target = this.getTargetVisualTileScale();
    const lerp = 1 - Math.exp(-PLAYER_VISUAL_GROW_LERP * dt);
    this.visualTileScale += (target - this.visualTileScale) * lerp;
    if (Math.abs(target - this.visualTileScale) < 1e-4) {
      this.visualTileScale = target;
    }
  }

  snapVisualToTarget() {
    this.visualTileScale = this.getTargetVisualTileScale();
  }

  updateFromAnimal() {
    const statKey = this.animal === 'black_dragon' ? 'dragon' : this.animal;
    const def =
      LAND_ANIMALS[statKey] ||
      OCEAN_ANIMALS[statKey] ||
      ARCTIC_ANIMALS[statKey] ||
      LAND_ANIMALS[this.animal] ||
      OCEAN_ANIMALS[this.animal] ||
      ARCTIC_ANIMALS[this.animal];
    if (def) {
      this.speed = def.speed;
      this.color = def.color;
      this.size = computePlayerSize(
        this.animal,
        getEffectiveXpForAnimalTier(this.animal, this.xp)
      );
    }
  }

  getTier() {
    return getTier(this.xp);
  }

  getXPForNextTier() {
    const tier = this.getTier();
    if (tier >= TIERS.length) return Infinity;
    return TIERS[tier].max;
  }

  dash() {
    if (playerIsDashActive(this)) return;
    if (playerIsIceSliding(this, game.map)) return;
    const targetX = game.mouseInitialized ? game.mouse.worldX : this.x;
    const targetY = game.mouseInitialized ? game.mouse.worldY : this.y;
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      const nx = dx / dist;
      const ny = dy / dist;
      let dashSpeed = TILE_SIZE * DASH_PEAK_SPEED_TILES;
      dashSpeed *= getPlayerTerrainDashMultiplier(this, game.map);
      if (!playerIgnoresRiverCurrent(this.animal)) {
        const current = game.map.getRiverCurrent(this.x, this.y, true);
        if (current.vx !== 0 || current.vy !== 0) {
          const currentMag = Math.hypot(current.vx, current.vy);
          const cosAngle = (nx * current.vx + ny * current.vy) / currentMag;
          const resistAgainst = playerResistsRiverCurrentWhenAgainst(this.animal) && cosAngle < 0;
          if (!resistAgainst) {
            const angleFactor = 0.5 + 0.5 * cosAngle;
            dashSpeed *= 0.6 + 0.8 * angleFactor;
          }
        }
      }
      this._dashElapsed = 0;
      this._dashPeakSpeed = dashSpeed;
      this._dashDirX = nx;
      this._dashDirY = ny;
      this._dashMoveBlend = 0;
    }
  }

  move(dt) {
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt * 60);

    const moveStartX = this.x;
    const moveStartY = this.y;

    const iceSliding = playerIsIceSliding(this, game.map);
    const foodDragKeep =
      this._foodDragMult != null && this._foodDragMult < 1 ? this._foodDragMult : 1;
    if (this._foodDragMult != null && this._foodDragMult < 1) this._foodDragMult = null;

    if (game.mouseLeftHeld && !playerIsDashActive(this) && !iceSliding) this.dash();

    if (playerIsDashActive(this)) {
      this._dashElapsed += dt;
      if (this._dashElapsed >= DASH_DURATION_SEC) {
        this._dashPeakSpeed = 0;
        this._dashElapsed = 0;
        this._dashMoveBlend = 0;
        if (!iceSliding) {
          this.vx = 0;
          this.vy = 0;
        }
      } else {
        const factor = playerDashSpeedFactor(this._dashElapsed);
        const effectiveFactor = factor * foodDragKeep;
        this._dashMoveBlend = factor;
        if (!iceSliding) {
          let vx = this._dashDirX * this._dashPeakSpeed * effectiveFactor;
          let vy = this._dashDirY * this._dashPeakSpeed * effectiveFactor;
          if (!playerIgnoresRiverCurrent(this.animal)) {
            const current = playerDashRiverCurrent(game.map, this.x, this.y, this._dashDirX, this._dashDirY);
            if (current.vx !== 0 || current.vy !== 0) {
              let applyCurrent = true;
              if (playerResistsRiverCurrentWhenAgainst(this.animal)) {
                const cmag = Math.hypot(current.vx, current.vy);
                const cosAngle = (this._dashDirX * current.vx + this._dashDirY * current.vy) / cmag;
                if (cosAngle < 0) applyCurrent = false;
              }
              if (applyCurrent) {
                vx += current.vx;
                vy += current.vy;
              }
            }
          }
          this.vx = vx;
          this.vy = vy;
        }
      }
    } else {
      this._dashMoveBlend = 0;
    }

    // Apply dash velocity (not while ice-sliding)
    if (iceSliding) {
      this.vx = 0;
      this.vy = 0;
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    const targetX = game.mouseInitialized ? game.mouse.worldX : this.x;
    const targetY = game.mouseInitialized ? game.mouse.worldY : this.y;
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const dist = Math.hypot(dx, dy);
    const deadZone = 1;
    const alignThreshold = 0.35;

    let angleDiff = Math.PI;
    if (game.mouseInitialized && dist > deadZone) {
      const targetAngle = Math.atan2(dy, dx) - Math.PI / 2;
      angleDiff = targetAngle - this.angle;
      while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
      while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    }

    const ignoresRiver = playerIgnoresRiverCurrent(this.animal);
    const inRiver = game.map.isInRiver(this.x, this.y);
    const dashDecay = !iceSliding && !ignoresRiver && inRiver && !playerIsDashActive(this) ? 0.3 : 0.94;
    if (!iceSliding && !playerIsDashActive(this)) {
      this.vx *= dashDecay;
      this.vy *= dashDecay;
    }

    const isDashing = playerIsDashActive(this);
    if (!ignoresRiver) {
      const current = game.map.getRiverCurrent(this.x, this.y, isDashing);
      let applyPush = true;
      if (playerResistsRiverCurrentWhenAgainst(this.animal) && (current.vx !== 0 || current.vy !== 0)) {
        const cosAngle = riverCurrentFacingCos(this, current);
        const wantsToMoveAgainst =
          dist > deadZone &&
          (this.movedTowardCursor || Math.abs(angleDiff) < alignThreshold) &&
          cosAngle < 0;
        if (wantsToMoveAgainst) applyPush = false;
      }
      if (applyPush && !isDashing) {
        this.x += current.vx * dt;
        this.y += current.vy * dt;
      }
    }

    const transitionWidth = this.size * 2;
    const useIceSlide = iceSliding;
    const dashBlend = !useIceSlide && this._dashMoveBlend > 0 ? this._dashMoveBlend : 0;

    // 1. First rotate towards cursor (nose points toward mouse)
    if (game.mouseInitialized && dist > 1) {
      const rotSpeed = 10;
      this.angle += angleDiff * (1 - Math.exp(-rotSpeed * dt));
    }

    // 2. Then move in the direction the player is facing
    // Only require alignment when standing still (avoids "leap to the side"); when moving, keep going
    const aligned = dist <= deadZone || this.movedTowardCursor || Math.abs(angleDiff) < alignThreshold;
    const nx = Math.cos(this.angle + Math.PI / 2);
    const ny = Math.sin(this.angle + Math.PI / 2);
    let targetVx = 0;
    let targetVy = 0;
    let landTargetSpeed = 0;

    if (dist > deadZone && (useIceSlide || aligned)) {
      const excess = dist - deadZone;
      const t = Math.min(1, excess / transitionWidth);
      const smoothFactor = t * t * (3 - 2 * t);
      let terrainSlow = getPlayerTerrainSpeedMultiplier(this, game.map);
      let maxSpeed = TILE_SIZE * 3 * smoothFactor * terrainSlow * foodDragKeep;  // px/s
      const moveCurrent = game.map.getRiverCurrent(this.x, this.y, false);
      maxSpeed = applyRiverCurrentMoveSpeedBonus(maxSpeed, this, moveCurrent);
      let targetSpeed = dist >= 100 ? maxSpeed : maxSpeed * (dist / 100);
      if (!useIceSlide) {
        const turnSlowdown = Math.max(0.4, 1 - Math.abs(angleDiff) / (Math.PI * 0.9));
        targetSpeed *= turnSlowdown;
      }
      landTargetSpeed = targetSpeed;
      targetVx = nx * targetSpeed;
      targetVy = ny * targetSpeed;
      this.movedTowardCursor = true;
    } else if (!useIceSlide) {
      this.movedTowardCursor = false;
    }

    if (useIceSlide) {
      const phi1 = this.angle + Math.PI / 2;
      const v0 = Math.hypot(this.iceVx, this.iceVy);
      const phi0 = this.iceVelPhiPrev != null
        ? this.iceVelPhiPrev
        : (v0 > 0.5 ? Math.atan2(this.iceVy, this.iceVx) : phi1);

      if (v0 < 1 && this.currentMoveSpeed > 1) {
        this.iceVx = this.currentMoveSpeed * Math.cos(phi1);
        this.iceVy = this.currentMoveSpeed * Math.sin(phi1);
        this.iceVelPhiPrev = phi1;
      }

      const a0 = this.iceAccelMag;
      const speedCap = (landTargetSpeed > 0 ? landTargetSpeed : ICE_REF_SPEED) * foodDragKeep;
      const atSpeedCap = v0 >= speedCap;

      const F2 = dist > deadZone && landTargetSpeed > 0 && !atSpeedCap
        ? landTargetSpeed * ICE_F2_SCALE
        : 0;
      const F1 = v0 > 0.5 ? ICE_F1 * (v0 / ICE_REF_SPEED) : 0;
      const forceMag = F2 - F1;

      const ax = a0 * Math.cos(phi0) + forceMag * Math.cos(phi1);
      const ay = a0 * Math.sin(phi0) + forceMag * Math.sin(phi1);

      const prevVx = this.iceVx;
      const prevVy = this.iceVy;
      const redirect = ICE_V0_REDIRECT;
      this.iceVx = prevVx * (1 - redirect) + v0 * Math.cos(phi0) * redirect + ax * dt;
      this.iceVy = prevVy * (1 - redirect) + v0 * Math.sin(phi0) * redirect + ay * dt;

      const curSpeed = Math.hypot(this.iceVx, this.iceVy);
      if (curSpeed > 0.001) {
        let travelFacingDelta = phi1 - Math.atan2(this.iceVy, this.iceVx);
        while (travelFacingDelta > Math.PI) travelFacingDelta -= 2 * Math.PI;
        while (travelFacingDelta < -Math.PI) travelFacingDelta += 2 * Math.PI;
        if (Math.abs(travelFacingDelta) > ICE_STEER_TURN_THRESHOLD) {
          this.iceSteerFade = 1;
        } else {
          this.iceSteerFade *= Math.exp(-ICE_STEER_FADE * dt);
        }

        const velSteer = (1 - Math.exp(-ICE_VEL_STEER_RATE * dt)) * this.iceSteerFade;
        const alignVx = curSpeed * Math.cos(phi1);
        const alignVy = curSpeed * Math.sin(phi1);
        this.iceVx += (alignVx - this.iceVx) * velSteer;
        this.iceVy += (alignVy - this.iceVy) * velSteer;
      } else {
        this.iceSteerFade *= Math.exp(-ICE_STEER_FADE * dt);
      }

      const newSpeed = Math.hypot(this.iceVx, this.iceVy);
      if (newSpeed > speedCap) {
        const scale = speedCap / newSpeed;
        this.iceVx *= scale;
        this.iceVy *= scale;
      }
      this.x += this.iceVx * dt;
      this.y += this.iceVy * dt;
      this.iceAccelMag = Math.hypot(ax, ay);
      this.iceAccelX = ax;
      this.iceAccelY = ay;
      if (newSpeed > 0.5) {
        this.iceVelPhiPrev = Math.atan2(this.iceVy, this.iceVx);
      }

      this.currentMoveSpeed = Math.hypot(this.iceVx, this.iceVy);
    } else {
      this.iceVx = 0;
      this.iceVy = 0;
      this.iceAccelMag = 0;
      this.iceAccelX = 0;
      this.iceAccelY = 0;
      this.iceVelPhiPrev = null;
      this.iceSteerFade = 0;
      if (dist > deadZone && aligned) {
        const targetSpeed = Math.hypot(targetVx, targetVy);
        if (targetSpeed > 0) {
          const residual = Math.hypot(this.vx, this.vy);
          if (residual > this.currentMoveSpeed) {
            this.currentMoveSpeed = Math.min(targetSpeed, residual);
          }
          if (dashBlend > 0) {
            const dashFloor =
              (this._dashPeakSpeed || TILE_SIZE * DASH_PEAK_SPEED_TILES) * dashBlend * foodDragKeep;
            this.currentMoveSpeed = Math.max(this.currentMoveSpeed, Math.min(targetSpeed, dashFloor));
          }
          const acceleration = targetSpeed * 12;
          if (foodDragKeep < 1) {
            this.currentMoveSpeed = Math.min(this.currentMoveSpeed, targetSpeed * foodDragKeep);
          }
          this.currentMoveSpeed = Math.min(targetSpeed, this.currentMoveSpeed + acceleration * dt);
          const moveSpeed = Math.min(this.currentMoveSpeed * dt, dist - deadZone);
          this.x += (targetVx / targetSpeed) * moveSpeed;
          this.y += (targetVy / targetSpeed) * moveSpeed;
        }
      } else if (!useIceSlide) {
        this.movedTowardCursor = false;
        const residual = Math.hypot(this.vx, this.vy);
        if (dashBlend > 0) {
          const dashFloor =
            (this._dashPeakSpeed || TILE_SIZE * DASH_PEAK_SPEED_TILES) * dashBlend * foodDragKeep;
          this.currentMoveSpeed = Math.max(this.currentMoveSpeed, dashFloor);
          const moveSpeed = this.currentMoveSpeed * dt;
          if (moveSpeed > 0) {
            this.x += nx * moveSpeed;
            this.y += ny * moveSpeed;
          }
        } else if (residual > 8) {
          this.currentMoveSpeed = Math.max(this.currentMoveSpeed, residual);
        } else {
          this.currentMoveSpeed = 0;
        }
      }
    }

    let px = this.x;
    let py = this.y;
    if (!playerIsDragonTier(this.animal)) {
      const hillResolved = game.map.resolvePlayerHillCollision(px, py, this.angle, {
        imgW: PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH,
        imgH: PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT,
        animal: this.animal,
        xp: this.xp,
        visualTileScale: this.visualTileScale,
        cameraScale: game.camera.scale
      }, getPlayerHillCollisionOpts(this.animal));
      px = hillResolved.x;
      py = hillResolved.y;
    }
    if (!playerIgnoresMushroomBushCollision(this.animal)) {
      const mushResolved = FoodSystem.resolvePlayerMushroomBushCollision(
        game.map,
        px,
        py,
        this.angle,
        {
          imgW: PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH,
          imgH: PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT,
          animal: this.animal,
          xp: this.xp,
          cameraScale: game.camera.scale
        },
        this
      );
      px = mushResolved.x;
      py = mushResolved.y;
      if (mushResolved.knockDx || mushResolved.knockDy) {
        this.vx += mushResolved.knockDx || 0;
        this.vy += mushResolved.knockDy || 0;
      }
    }
    if (typeof FoodSystem !== 'undefined') {
      const foodResolved = FoodSystem.resolvePlayerNonEdibleFoodCollision(
        game.map,
        px,
        py,
        this,
        performance.now() / 1000,
        iceSliding,
        dt,
        moveStartX,
        moveStartY
      );
      px = foodResolved.x;
      py = foodResolved.y;
    }
    this.x = px;
    this.y = py;

    // Bounds
    this.x = Math.max(this.size, Math.min(game.map.width - this.size, this.x));
    this.y = Math.max(this.size, Math.min(game.map.height - this.size, this.y));

    const phiTrack = this.angle + Math.PI / 2;
    let trackVx = iceSliding ? this.iceVx || 0 : this.vx || 0;
    let trackVy = iceSliding ? this.iceVy || 0 : this.vy || 0;
    if (!iceSliding && Math.hypot(trackVx, trackVy) < 8 && this.currentMoveSpeed > 1) {
      trackVx = Math.cos(phiTrack) * this.currentMoveSpeed;
      trackVy = Math.sin(phiTrack) * this.currentMoveSpeed;
    }
    if (dt > 0 && !iceSliding) {
      this.landAccelX = (trackVx - (this.landPrevVx || 0)) / dt;
      this.landAccelY = (trackVy - (this.landPrevVy || 0)) / dt;
      this.landAccelMag = Math.hypot(this.landAccelX, this.landAccelY);
      this.landPrevVx = trackVx;
      this.landPrevVy = trackVy;
    }

    // Immortal: health always full
    this.health = this.maxHealth;
    this.water = 100;
  }

  // World position of the mouse body center (contour circle center) – offset from pivot
  getCenter() {
    const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
    const circleCenterY = imgH / 2;
    const offsetWorld = (circleCenterY - imgH / 2) * (TILE_SIZE / imgH);
    return {
      x: this.x - Math.sin(this.angle) * offsetWorld,
      y: this.y + Math.cos(this.angle) * offsetWorld
    };
  }

  /**
   * Full sprite (green disk + image). Default: below hills/spawners via drawPlayerBelowHills.
   * Dragon tiers use drawPlayerAboveHills so they render on top while passing through.
   */
  draw(ctx, camera, timeSec) {
    const sx = (this.x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (this.y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const imgW = PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH;
    const img = PlayerSprite.getImage(this.animal);
    const imgH = img ? img.naturalHeight || img.height : MOUSE_SPRITE_REF_HEIGHT;
    const visualTiles = this.visualTileScale;
    const tileOnScreen = TILE_SIZE * camera.scale;
    const drawH = tileOnScreen * visualTiles;
    const drawW = drawH * (imgW / imgH);
    const scale = drawH / imgH;
    const innerRadius = computePlayerBodyRadiusScreenPx(
      this.animal,
      this.visualTileScale,
      imgH,
      camera.scale
    );
    const ringThickness = computePlayerContourRingThicknessScreenPx(
      timeSec,
      camera.scale,
      this.animal
    );
    const outerRadius = innerRadius + ringThickness;
    const imgOffsetX = -(imgW / 2) * scale;
    const imgOffsetY = -(imgH / 2) * scale;
    const contourCx = 0;
    const contourCy = 0;

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(sx, sy);
    ctx.rotate(this.angle);

    ctx.fillStyle = game.map ? game.map.getPlayerContourColor(this.x, this.y) : '#09992f';
    ctx.beginPath();
    ctx.arc(contourCx, contourCy, outerRadius, 0, Math.PI * 2);
    ctx.arc(contourCx, contourCy, innerRadius, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    const sprite = PlayerSprite.getImage(this.animal);
    if (sprite) {
      ctx.drawImage(sprite, imgOffsetX, imgOffsetY, drawW, drawH);
    } else {
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, drawW / 2, drawH / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Get upgrade choices based on biome and tier
function landAnimalForTier(tier) {
  return TIER_LAND_ANIMAL[tier] || 'mouse';
}

function getAnimalDef(animal) {
  const key = animal === 'black_dragon' ? 'dragon' : animal;
  return LAND_ANIMALS[key] || OCEAN_ANIMALS[key] || ARCTIC_ANIMALS[key] || null;
}

function getAnimalTier(animal) {
  return getAnimalConfigTier(animal);
}

function formatAnimalDisplayName(name) {
  if (UPGRADE_ANIMAL_DISPLAY[name]) return UPGRADE_ANIMAL_DISPLAY[name];
  const spaced = name.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function upgradeAnimalImagePath(name, biome) {
  if (name === 'black_dragon') return 'animals/volcano/black_dragon.png';
  const file = UPGRADE_ANIMAL_SPRITE[name] || name;
  if (biome === 'ocean') return 'animals/ocean/' + file + '.png';
  if (biome === 'arctic') return 'animals/arctic/' + file + '.png';
  return 'animals/land/' + file + '.png';
}

function syncPlayerAnimalToTier(player) {
  const animal = landAnimalForTier(getTier(player.xp));
  player.animal = animal;
  player.updateFromAnimal();
  player.snapVisualToTarget();
  PlayerSprite.setAnimal(animal);
  startCameraPovLerp(player);
  game.cameraScaleInitialized = true;
}

function applyPlayerXp(player, xp) {
  if (!player || !Number.isFinite(xp)) return;
  const nextXp = Math.max(0, xp);
  player.xp = nextXp;
  player.updateFromAnimal();
  checkPendingUpgrade();
  const nextFill = getXpBarFillRatio(player.xp);
  const ch = game.hud.xpFill;
  ch.from = ch.value;
  ch.target = nextFill;
  ch.startMs = performance.now();
}

function grantPlayerXp(player, amount) {
  if (!player || !amount || amount <= 0) return;
  applyPlayerXp(player, player.xp + amount);
}

function getUpgradeChoices(forTier) {
  const nextTier =
    forTier != null ? forTier : Math.min(getAnimalTier(game.player.animal) + 1, TIERS.length);
  if (nextTier > TIERS.length) return [];
  if (nextTier === BLACK_DRAGON_TIER) {
    return [{ name: 'black_dragon', def: { tier: BLACK_DRAGON_TIER }, biome: 'land' }];
  }

  const landChoices = [];
  const oceanChoices = [];
  const arcticChoices = [];

  for (const [name, def] of Object.entries(LAND_ANIMALS)) {
    if (def.tier === nextTier) landChoices.push({ name, def, biome: 'land' });
  }
  for (const [name, def] of Object.entries(OCEAN_ANIMALS)) {
    if (def.tier === nextTier) oceanChoices.push({ name, def, biome: 'ocean' });
  }
  for (const [name, def] of Object.entries(ARCTIC_ANIMALS)) {
    if (def.tier === nextTier) arcticChoices.push({ name, def, biome: 'arctic' });
  }

  const arcticVisible = shouldShowArcticUpgrades(game.player, game.map) ? arcticChoices : [];
  const biome = game.player.biome;
  if (biome === 'ocean') return [...oceanChoices, ...landChoices, ...arcticVisible];
  if (biome === 'arctic') return [...arcticVisible, ...landChoices, ...oceanChoices];
  return [...landChoices, ...oceanChoices, ...arcticVisible];
}

function isArcticAnimal(animal) {
  return !!ARCTIC_ANIMALS[animal];
}

/** Internal y of the upper river band top (player y below this = north of upper river in user coords). */
function getUpperRiverTopInternalY(map) {
  const RIVER_TY_SHIFT = 12;
  const upperTy = map.tilesH - 1 - MAP_CONFIG.upperRiverOffset - RIVER_TY_SHIFT;
  return upperTy * TILE_SIZE;
}

function shouldShowArcticUpgrades(player, map) {
  if (isArcticAnimal(player.animal)) return true;
  if (!map) return false;
  return player.y < getUpperRiverTopInternalY(map);
}

/** Animals unaffected by ice sliding — normal land movement on ice patches. */
const ICE_IMMUNE_ANIMALS = new Set([
  'reindeer',
  'muskox',
  'wolf',
  'polar_bear',
  'wolverine',
  'sabertooth_tiger',
  'mammoth',
  'yeti',
  'dragon',
  'black_dragon'
]);

function playerIgnoresIceSlide(animal) {
  return ICE_IMMUNE_ANIMALS.has(animal);
}

/** Land animals with full speed on mud (still slow on water and lava). */
const MUD_FAST_LAND_ANIMALS = new Set([
  'rabbit',
  'pig',
  'rhino',
  'elephant',
  'cobra',
  'boa',
  'wolverine',
  'sabertooth_tiger'
]);
/** Land animals with full speed on mud and water (still slow on lava). */
const WATER_MUD_FAST_LAND_ANIMALS = new Set(['hippo', 'crocodile']);
/** Land animals with full speed on water (still slow on mud and lava unless also mud-fast). */
const WATER_FAST_LAND_ANIMALS = new Set([
  'penguin',
  'seal',
  'walrus',
  'polar_bear',
  'wolverine',
  'sabertooth_tiger'
]);

/** Can walk over non-rock hills/rocks (ocean) — drawn above terrain, below spawners. */
const CLIMB_HILL_AND_ROCK_ANIMALS = new Set(['crab', 'turtle', 'seal', 'walrus']);
/** Can walk over non-rock hills only — rocks still block; drawn above hills, below spawners. */
const CLIMB_HILL_ONLY_ANIMALS = new Set([
  'gorilla',
  'bear',
  'boa',
  'spider',
  'polar_bear',
  'sabertooth_tiger',
  'yeti'
]);

function drawPlayerSafe(ctx, drawPlayer) {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  drawPlayer(ctx);
  ctx.restore();
}

function getTerrainClimbMode(animal) {
  if (playerClimbsRocks(animal)) return 'hills-and-rocks';
  if (playerClimbsTerrain(animal)) return 'hills-only';
  return null;
}

function playerClimbsTerrain(animal) {
  return CLIMB_HILL_AND_ROCK_ANIMALS.has(animal) || CLIMB_HILL_ONLY_ANIMALS.has(animal);
}

function playerClimbsRocks(animal) {
  return CLIMB_HILL_AND_ROCK_ANIMALS.has(animal);
}

/** Climbers standing on a hill/rock ignore mud slowdown (includes fruit-tree hills). */
function playerIgnoresMudSlowdown(player, map) {
  if (!playerClimbsTerrain(player.animal)) return false;
  return map.isPointOnHillOrRock(player.x, player.y, playerClimbsRocks(player.animal));
}

function playerIsOnHill(player, map) {
  if (!map || typeof map.isPointOnHillOrRock !== 'function') return false;
  return map.isPointOnHillOrRock(player.x, player.y, true);
}

function getPlayerHillCollisionOpts(animal) {
  if (playerIsDragonTier(animal) || playerClimbsRocks(animal)) {
    return { skipNonRockHills: true, skipRocks: true };
  }
  if (CLIMB_HILL_ONLY_ANIMALS.has(animal)) {
    return { skipNonRockHills: true, skipRocks: false };
  }
  return null;
}

function playerIgnoresMushroomBushCollision(animal) {
  return animal === 'black_dragon';
}

function playerDrawsOnTopLayer(animal) {
  return playerIsDragonTier(animal);
}

function playerDrawsAboveTerrain(animal) {
  return playerClimbsTerrain(animal);
}

function playerIsDragonTier(animal) {
  return animal === 'dragon' || animal === 'black_dragon';
}

function playerIgnoresRiverCurrent(animal) {
  return animal === 'dragon' || animal === 'black_dragon';
}

function playerResistsRiverCurrentWhenAgainst(animal) {
  return WATER_MUD_FAST_LAND_ANIMALS.has(animal);
}

function riverCurrentFacingCos(player, current) {
  if (!current || (current.vx === 0 && current.vy === 0)) return 0;
  const mag = Math.hypot(current.vx, current.vy);
  const nx = Math.cos(player.angle + Math.PI / 2);
  const ny = Math.sin(player.angle + Math.PI / 2);
  return (nx * current.vx + ny * current.vy) / mag;
}

function applyRiverCurrentMoveSpeedBonus(maxSpeed, player, moveCurrent) {
  if (playerIgnoresRiverCurrent(player.animal)) return maxSpeed;
  if (!moveCurrent || (moveCurrent.vx === 0 && moveCurrent.vy === 0)) return maxSpeed;
  const cosAngle = riverCurrentFacingCos(player, moveCurrent);
  if (playerResistsRiverCurrentWhenAgainst(player.animal) && cosAngle < 0) return maxSpeed;
  const currentMag = Math.hypot(moveCurrent.vx, moveCurrent.vy);
  const angleFactor = 0.5 + 0.5 * cosAngle;
  return maxSpeed + currentMag * angleFactor;
}

/** Terrain speed multiplier: land animals slow in water; ocean animals slow on land. */
function getPlayerTerrainSpeedMultiplier(player, map) {
  if (map.isOnLakeIsland(player.x, player.y)) return 1;

  const animal = player.animal;
  if (playerIsDragonTier(animal)) return 1;

  const inRiver = map.isInRiver(player.x, player.y);
  const inWaterMain = map.isInWaterOrLavaMainArea(player.x, player.y);
  const moveBiome = map.getBiomeCached(player.x, player.y);
  const inMud = moveBiome === BIOMES.MUD;
  const inWaterSpot = map.isInWaterSpot(player.x, player.y);
  const inLava = map.isLava(player.x, player.y);
  const inWater = !inMud && !inLava && (inRiver || inWaterSpot || inWaterMain);

  if (player.biome === 'ocean') {
    if (
      (animal === 'crab' || animal === 'turtle') &&
      map.isPointOnHillOrRock(player.x, player.y, true)
    ) {
      return 0.42;
    }
    return inWater || inMud ? 1 : 0.42;
  }

  if (WATER_MUD_FAST_LAND_ANIMALS.has(animal)) {
    return inLava ? 0.42 : 1;
  }

  if (WATER_FAST_LAND_ANIMALS.has(animal) && MUD_FAST_LAND_ANIMALS.has(animal)) {
    return inLava ? 0.42 : 1;
  }

  if (WATER_FAST_LAND_ANIMALS.has(animal)) {
    if (inLava) return 0.42;
    if (inWater) return 1;
    if (inMud && !playerIgnoresMudSlowdown(player, map)) return 0.42;
    return 1;
  }

  if (MUD_FAST_LAND_ANIMALS.has(animal)) {
    if (inMud) return 1;
    if (inLava || inWater) return 0.42;
    return 1;
  }

  if (inRiver) return 0.65;
  if (inLava || inWater || inWaterSpot) return 0.42;
  if (inMud && !playerIgnoresMudSlowdown(player, map)) return 0.42;
  return 1;
}

/** Dash uses a slightly harsher penalty than normal movement when slowed. */
function getPlayerTerrainDashMultiplier(player, map) {
  const moveMul = getPlayerTerrainSpeedMultiplier(player, map);
  if (moveMul >= 1) return 1;
  return 0.5;
}

function isOverOceanColumn(x) {
  const tx = Math.floor(x / TILE_SIZE);
  return tx < MAP_CONFIG.oceanLeftEnd || tx >= MAP_CONFIG.oceanRightStart;
}

/** Minimum land tiles from the ocean column edge when ocean → land upgrade teleports. */
const MIN_LAND_TILES_FROM_OCEAN = 7;
/** Minimum ocean tiles from the land column edge when land → ocean upgrade teleports. */
const MIN_OCEAN_TILES_FROM_LAND = 3;
/** Minimum land tiles below the arctic border when leaving arctic or entering land/ocean. */
const MIN_LAND_TILES_FROM_ARCTIC = 3;
/** Minimum arctic tiles below the arctic top when entering arctic from land. */
const MIN_ARCTIC_TILES_FROM_LAND = 3;
/** Minimum arctic tiles below the arctic top when entering arctic from ocean. */
const MIN_ARCTIC_TILES_FROM_OCEAN = 7;

function getMaxArcticInternalY(map, minTilesFromBorder) {
  return map.arcticHeight - minTilesFromBorder * TILE_SIZE;
}

function getMinLandYBelowArctic(map) {
  return map.arcticHeight + MIN_LAND_TILES_FROM_ARCTIC * TILE_SIZE;
}

function getClosestOceanX(currentX) {
  const leftMinX = TILE_SIZE * 0.5;
  const leftMaxX = (MAP_CONFIG.oceanLeftEnd - MIN_OCEAN_TILES_FROM_LAND - 0.5) * TILE_SIZE;
  const rightMinX = (MAP_CONFIG.oceanRightStart + MIN_OCEAN_TILES_FROM_LAND - 0.5) * TILE_SIZE;
  const rightMaxX = (MAP_CONFIG.tileMax.x + 0.5) * TILE_SIZE;
  const leftCenter = (leftMinX + leftMaxX) / 2;
  const rightCenter = (rightMinX + rightMaxX) / 2;
  if (Math.abs(currentX - leftCenter) <= Math.abs(currentX - rightCenter)) {
    return Math.max(leftMinX, Math.min(leftMaxX, currentX));
  }
  return Math.max(rightMinX, Math.min(rightMaxX, currentX));
}

function getClosestLandX(currentX) {
  const minLandTx = MAP_CONFIG.oceanLeftEnd + MIN_LAND_TILES_FROM_OCEAN - 1;
  const maxLandTx = (MAP_CONFIG.oceanRightStart - 1) - (MIN_LAND_TILES_FROM_OCEAN - 1);
  const leftLandX = (minLandTx + 0.5) * TILE_SIZE;
  const rightLandX = (maxLandTx + 0.5) * TILE_SIZE;
  return Math.max(leftLandX, Math.min(rightLandX, currentX));
}

/** Move player into arctic when upgrading from land/ocean. */
function repositionPlayerToClosestArctic(player, fromBiome) {
  const map = game.map;
  if (!map) return;

  const minTiles =
    fromBiome === 'ocean' ? MIN_ARCTIC_TILES_FROM_OCEAN : MIN_ARCTIC_TILES_FROM_LAND;
  const maxY = getMaxArcticInternalY(map, minTiles);
  const minY = TILE_SIZE * 0.5;

  if (player.y >= map.arcticHeight) {
    player.y = maxY;
  } else {
    player.y = Math.max(minY, Math.min(maxY, player.y));
  }
}

/** Move player into the nearest ocean when upgrading to an ocean animal while off-ocean. */
function repositionPlayerToClosestOcean(player, fromBiome) {
  const map = game.map;
  if (!map) return;

  const minLandY = getMinLandYBelowArctic(map);
  const inArctic = player.y < map.arcticHeight;
  const overOceanCol = isOverOceanColumn(player.x);
  const onOcean = map.getBaseBiome(player.x, player.y) === BIOMES.OCEAN;

  if (inArctic) {
    player.x = getClosestOceanX(player.x);
    player.y = Math.max(minLandY, map.arcticHeight + TILE_SIZE);
    return;
  }

  if (onOcean) {
    if (player.y < minLandY) player.y = minLandY;
    return;
  }

  player.x = getClosestOceanX(player.x);
  if (fromBiome === 'arctic' && player.y < minLandY) {
    player.y = minLandY;
  }
}

/** Move player onto closest land when upgrading to a land animal while in ocean or arctic. */
function repositionPlayerToClosestLand(player, fromBiome) {
  const map = game.map;
  if (!map) return;

  const minLandY = getMinLandYBelowArctic(map);

  if (fromBiome === 'arctic' || player.y < map.arcticHeight) {
    player.y = Math.max(minLandY, player.y);
    return;
  }

  if (map.getBaseBiome(player.x, player.y) === BIOMES.OCEAN) {
    player.x = getClosestLandX(player.x);
  }
}

function getHudXpLabelFontSizePx() {
  const el = document.getElementById('xp-bar-label');
  if (el) {
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs > 0) return fs;
  }
  return Math.min(20, Math.max(14, window.innerHeight * 0.02));
}

function getUpgradeChoiceImage(choice) {
  const key = choice.name + ':' + choice.biome;
  if (upgradeImageCache[key]) return upgradeImageCache[key];
  const img = new Image();
  img.src = upgradeAnimalImagePath(choice.name, choice.biome);
  upgradeImageCache[key] = img;
  return img;
}

function canvasLocalFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top) * scaleY
  };
}

function syncMouseFromCanvas(localX, localY) {
  game.mouseInitialized = true;
  game.mouse.x = localX;
  game.mouse.y = localY;
  game.mouse.worldX = game.camera.x + (localX - canvas.width / 2) / game.camera.scale;
  game.mouse.worldY = game.camera.y + (localY - canvas.height / 2) / game.camera.scale;
}

function playerIsOnIce(map, x, y) {
  if (!map || !map.icePatches) return false;
  if (typeof map.isOnIce === 'function') return map.isOnIce(x, y);
  return false;
}

/** True when ice slide physics apply (on ice, not immune, not on hill/rock). */
function playerIsIceSliding(player, map) {
  if (!player || !map) return false;
  if (playerIgnoresIceSlide(player.animal)) return false;
  if (!playerIsOnIce(map, player.x, player.y)) return false;
  return !playerIsOnHill(player, map);
}

function hideUpgradeUI() {
  game.upgradeUI = null;
}

function showUpgradeUI(targetTier) {
  if (!game.player || !game.map) return;
  const choices = getUpgradeChoices(targetTier);
  if (!choices.length) return;

  game.upgradeUI = {
    active: true,
    choices,
    images: choices.map(getUpgradeChoiceImage),
    hitBoxes: [],
    hoverIndex: null,
    targetTier,
    secondsLeft: UPGRADE_UI_AUTO_SEC,
    startedMs: performance.now(),
    lastWholeSecond: UPGRADE_UI_AUTO_SEC
  };
}

function getUpgradeBracketRing(choice) {
  if (choice.biome === 'ocean') return UPGRADE_BRACKET_RING_OCEAN;
  if (choice.biome === 'arctic') return UPGRADE_BRACKET_RING_ARCTIC;
  return UPGRADE_BRACKET_RING_LAND;
}

function getUpgradeBracketBaseFill(choice) {
  if (choice.biome === 'ocean') return UPGRADE_BRACKET_FILL_OCEAN;
  if (choice.biome === 'arctic') return UPGRADE_BRACKET_FILL_ARCTIC;
  return UPGRADE_BRACKET_FILL;
}

function brightenUpgradeBracketFill(fill) {
  const m = fill.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
  if (!m) return fill;
  const r = Math.min(255, parseInt(m[1], 10) + UPGRADE_BRACKET_HOVER_RGB_BOOST);
  const g = Math.min(255, parseInt(m[2], 10) + UPGRADE_BRACKET_HOVER_RGB_BOOST);
  const b = Math.min(255, parseInt(m[3], 10) + UPGRADE_BRACKET_HOVER_RGB_BOOST);
  const a = Math.min(1, (m[4] != null ? parseFloat(m[4]) : 1) + UPGRADE_BRACKET_HOVER_ALPHA_BOOST);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function getUpgradeBracketFill(choice, hovered) {
  const base = getUpgradeBracketBaseFill(choice);
  return hovered ? brightenUpgradeBracketFill(base) : base;
}

function computeUpgradeUiLayout(ui, nowMs, canvasW) {
  const t = nowMs != null ? nowMs : performance.now();
  const dropOffset = getUpgradeUiDropOffset(t, ui);
  const fontSize = getHudXpLabelFontSizePx();
  const count = ui.choices.length;
  const leftBracketPx = Math.round(UPGRADE_BRACKET_PX * UPGRADE_BRACKET_EMPHASIS_SCALE);
  const bracketSizes = new Array(count);
  let maxBracketPx = leftBracketPx;
  for (let i = 0; i < count; i++) {
    const size = i === 0 ? leftBracketPx : UPGRADE_BRACKET_PX;
    bracketSizes[i] = size;
    if (size > maxBracketPx) maxBracketPx = size;
  }
  const rowWidth =
    bracketSizes.reduce((sum, size) => sum + size, 0) + (count - 1) * UPGRADE_BRACKET_GAP;
  const cx = canvasW / 2;
  const rowLeft = cx - rowWidth / 2;
  const topY = UPGRADE_UI_TOP + dropOffset;
  const rowY = topY + fontSize + 10;
  const boxes = [];
  let x = rowLeft;
  for (let i = 0; i < count; i++) {
    const w = bracketSizes[i];
    const h = w;
    const y = rowY + (maxBracketPx - h) / 2;
    const imgPx = Math.round(UPGRADE_BRACKET_IMG_PX * (w / UPGRADE_BRACKET_PX));
    boxes.push({
      x,
      y,
      w,
      h,
      imgPx,
      choice: ui.choices[i],
      index: i,
      hovered: ui.hoverIndex === i
    });
    x += w + UPGRADE_BRACKET_GAP;
  }
  return {
    cx,
    topY,
    rowY,
    fontSize,
    maxBracketPx,
    boxes
  };
}

function updateUpgradeUiHover(canvasX, canvasY, nowMs) {
  const ui = game.upgradeUI;
  if (!ui?.active) return;
  const layout = computeUpgradeUiLayout(ui, nowMs, canvas.width);
  let hoverIndex = null;
  for (let i = 0; i < layout.boxes.length; i++) {
    const box = layout.boxes[i];
    if (
      canvasX >= box.x &&
      canvasX <= box.x + box.w &&
      canvasY >= box.y &&
      canvasY <= box.y + box.h
    ) {
      hoverIndex = i;
      break;
    }
  }
  ui.hoverIndex = hoverIndex;
}

function tryUpgradeKeySelect(keyIndex) {
  const ui = game.upgradeUI;
  if (!ui?.active || !ui.choices?.length) return false;
  if (keyIndex < 0 || keyIndex >= ui.choices.length) return false;
  doUpgrade(ui.choices[keyIndex]);
  return true;
}

function getPendingUpgradeTier() {
  if (!game.player) return null;
  const animalTier = getAnimalTier(game.player.animal);
  const xpTier = getTier(game.player.xp);
  if (xpTier <= animalTier) return null;
  if (animalTier >= BLACK_DRAGON_TIER) return null;
  if (xpTier > animalTier + 1 && animalTier > 1) return xpTier;
  return animalTier + 1;
}

function checkPendingUpgrade() {
  if (!game.player || game.upgradeUI?.active || !game.map) return;
  const tier = getPendingUpgradeTier();
  if (tier == null) return;
  showUpgradeUI(tier);
}

function updateUpgradeUI(nowMs) {
  if (!game.upgradeUI?.active || !game.player) return;

  const ui = game.upgradeUI;
  const elapsedSec = (nowMs - ui.startedMs) / 1000;
  const wholeSec = Math.max(0, UPGRADE_UI_AUTO_SEC - Math.floor(elapsedSec));
  if (wholeSec !== ui.lastWholeSecond) {
    ui.lastWholeSecond = wholeSec;
    ui.secondsLeft = wholeSec;
  }
  if (elapsedSec >= UPGRADE_UI_AUTO_SEC) {
    doUpgrade(ui.choices[0]);
  }
}

function getUpgradeUiDropOffset(nowMs, ui) {
  const t = Math.min(1, (nowMs - ui.startedMs) / UPGRADE_UI_DROP_MS);
  const eased = 1 - Math.pow(1 - t, 3);
  return -140 * (1 - eased);
}

function drawUpgradeUI(ctx, nowMs) {
  const ui = game.upgradeUI;
  if (!ui?.active || !ui.choices?.length) return;

  const t = nowMs != null ? nowMs : performance.now();
  const layout = computeUpgradeUiLayout(ui, t, canvas.width);
  const font = layout.fontSize + 'px Arial, Helvetica, sans-serif';
  const prompt = 'Choose an upgrade: (auto in ' + ui.secondsLeft + 's)';

  ctx.save();
  ctx.font = font;
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(prompt, layout.cx, layout.topY);

  ui.hitBoxes = [];

  for (let i = 0; i < layout.boxes.length; i++) {
    const box = layout.boxes[i];
    const choice = box.choice;

    ctx.fillStyle = getUpgradeBracketFill(choice, box.hovered);
    ctx.fillRect(box.x, box.y, box.w, box.h);

    const imgInset = (box.w - box.imgPx) / 2;
    const imgCx = box.x + box.w / 2;
    const imgCy = box.y + imgInset + box.imgPx / 2;

    drawPlayerContourRingScreen(ctx, imgCx, imgCy, choice.name, box.imgPx, getUpgradeBracketRing(choice));

    const img = ui.images[i];
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(
        img,
        box.x + imgInset,
        box.y + imgInset,
        box.imgPx,
        box.imgPx
      );
    }

    ctx.font = font;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(formatAnimalDisplayName(choice.name), box.x + box.w / 2, box.y + 6);

    ui.hitBoxes.push({ x: box.x, y: box.y, w: box.w, h: box.h, choice });
  }

  ctx.restore();
}

function tryUpgradeClickAt(canvasX, canvasY) {
  const ui = game.upgradeUI;
  if (!ui?.active || !ui.hitBoxes) return false;
  for (let i = 0; i < ui.hitBoxes.length; i++) {
    const box = ui.hitBoxes[i];
    if (
      canvasX >= box.x &&
      canvasX <= box.x + box.w &&
      canvasY >= box.y &&
      canvasY <= box.y + box.h
    ) {
      doUpgrade(box.choice);
      return true;
    }
  }
  return false;
}

function die() {
  game.player.health = 0;
  let countdown = 3;
  const interval = setInterval(() => {
    countdown--;
    if (countdown <= 0) {
      clearInterval(interval);
      respawn();
    }
  }, 1000);
}

function respawn() {
  const prevXp = game.player ? game.player.xp * 0.9 : 0;
  hideUpgradeUI();
  game.player = new Player();
  game.player.xp = prevXp;
  syncPlayerAnimalToTier(game.player);
}

function doUpgrade(choice) {
  if (!choice || !game.player) return;
  hideUpgradeUI();
  const prevBiome = game.player.biome;
  game.player.animal = choice.name;
  game.player.biome = choice.biome;
  if (choice.biome === 'ocean') {
    repositionPlayerToClosestOcean(game.player, prevBiome);
  } else if (choice.biome === 'land') {
    repositionPlayerToClosestLand(game.player, prevBiome);
  } else if (choice.biome === 'arctic') {
    repositionPlayerToClosestArctic(game.player, prevBiome);
  }
  game.player.updateFromAnimal();
  game.player.snapVisualToTarget();
  PlayerSprite.setAnimal(choice.name);
  startCameraPovLerp(game.player);
  game.cameraScaleInitialized = true;
  checkPendingUpgrade();
}

// Input
document.addEventListener('keydown', e => {
  if (game.upgradeUI?.active) {
    if (e.code === 'Enter' && !chatOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      tryUpgradeKeySelect(0);
      return;
    }
    if (e.code.startsWith('Digit') || e.code.startsWith('Numpad')) {
      const digit = parseInt(e.code.replace(/\D/g, ''), 10);
      if (digit >= 1 && digit <= game.upgradeUI.choices.length) {
        e.preventDefault();
        tryUpgradeKeySelect(digit - 1);
        return;
      }
    }
  }
  game.keys[e.code] = true;
  if (e.code === 'Space') game.player.running = true;
});
document.addEventListener('keyup', e => {
  game.keys[e.code] = false;
  if (e.code === 'Space') game.player.running = false;
});
canvas.addEventListener('mousedown', e => {
  if (e.button === 0) {
    const local = canvasLocalFromEvent(e);
    syncMouseFromCanvas(local.x, local.y);
    if (tryUpgradeClickAt(local.x, local.y)) return;
    game.mouseLeftHeld = true;
    game.player.dash();
  } else if (e.button === 1) {
    e.preventDefault();
    game.camera.povLerp = null;
    game.camera.scale = getDefaultScale();
    game.cameraScaleInitialized = true;
  }
});
const gameContainer = document.getElementById('game-container');
gameContainer.addEventListener('wheel', e => {
  e.preventDefault();
  e.stopPropagation();
  if (e.deltaY > 0) {
    game.camera.povLerp = null;
    game.camera.scale = Math.max(MIN_SCALE, game.camera.scale / ZOOM_FACTOR);
  } else {
    game.camera.povLerp = null;
    game.camera.scale = Math.min(MAX_SCALE, game.camera.scale * ZOOM_FACTOR);
  }
}, { passive: false });
document.addEventListener('mouseup', e => {
  if (e.button === 0) game.mouseLeftHeld = false;
});
canvas.addEventListener('mousemove', e => {
  const local = canvasLocalFromEvent(e);
  syncMouseFromCanvas(local.x, local.y);
  if (game.upgradeUI?.active) {
    updateUpgradeUiHover(local.x, local.y, performance.now());
  }
});

// Ability (W)
document.addEventListener('keydown', e => {
  if (e.code === 'KeyW' && game.player.abilityCooldown <= 0) {
    game.player.abilityCooldown = 2;
    // Placeholder for abilities
  }
});

// Chat / commands: T to open, Enter to submit, Escape to close
const chatContainer = document.getElementById('chat-container');
const chatInput = document.getElementById('chat-input');
let chatOpen = false;

function openChat() {
  if (!chatContainer || !chatInput || !game.ready) return;
  chatOpen = true;
  chatContainer.style.display = 'block';
  chatInput.value = '';
  chatInput.focus();
}

function closeChat() {
  if (!chatContainer || !chatInput) return;
  chatOpen = false;
  chatContainer.style.display = 'none';
  chatInput.value = '';
  chatInput.blur();
}

function executeCommand(cmd) {
  const trimmed = cmd.trim();
  if (!trimmed) return;
  const parts = trimmed.split(/\s+/);
  const name = parts[0].toLowerCase();
  if (name === '/tp' && parts.length >= 3) {
    const tx = Math.floor(parseFloat(parts[1]));
    const ty = Math.floor(parseFloat(parts[2]));
    if (isNaN(tx) || isNaN(ty)) return;
    const clampedTx = Math.max(0, Math.min(MAP_TILES_W - 1, tx));
    const clampedTy = Math.max(0, Math.min(MAP_TILES_H - 1, ty));
    // (0,0) = bottom-left: flip y so user ty 0 = bottom row
    const internalTy = MAP_TILES_H - 1 - clampedTy;
    const worldX = clampedTx * TILE_SIZE + TILE_SIZE / 2;
    const worldY = internalTy * TILE_SIZE + TILE_SIZE / 2;
    game.player.x = worldX;
    game.player.y = worldY;
    game.player.vx = 0;
    game.player.vy = 0;
    game.camera.x = worldX;
    game.camera.y = worldY;
    if (game.map) {
      game.map._biomeCacheQx = NaN;
      game.map._biomeCacheQy = NaN;
    }
  }
  if (name === '/pos') {
    // Player position in internal coords; convert to user tiles (0,0)=bottom-left, (299,249)=top-right
    const tx = Math.floor(game.player.x / TILE_SIZE);
    const internalTy = Math.floor(game.player.y / TILE_SIZE);
    const ty = MAP_TILES_H - 1 - internalTy;
    const coordsText = `Coordinates: (${tx}, ${ty})`;
    game.floatingMessage = { text: coordsText, until: performance.now() + 5000 };
    return;
  }
  if (name === '/sb') {
    game.showMinimapChunkBorders = true;
    return;
  }
  if (name === '/hb') {
    game.showMinimapChunkBorders = false;
    return;
  }
  if (name === '/st') {
    game.showMinimapChunkTiers = true;
    return;
  }
  if (name === '/ht') {
    game.showMinimapChunkTiers = false;
    return;
  }
  if (name === '/show' && parts[1] && parts[1].toLowerCase() === 'ft') {
    game.showMinimapFruitTrees = true;
    return;
  }
  if (name === '/hide' && parts[1] && parts[1].toLowerCase() === 'ft') {
    game.showMinimapFruitTrees = false;
    return;
  }
  if (
    (name === '/show' && parts[1] && parts[1].toLowerCase() === 'bushes') ||
    name === '/sbush'
  ) {
    game.showMinimapBushLabels = true;
    if (typeof FoodSystem !== 'undefined' && game.map) {
      const n = FoodSystem.ensureBushFoodKinds(game.map);
      game.floatingMessage = {
        text: n ? 'Minimap: bush labels on (' + n + ')' : 'No labeled bushes on map',
        until: performance.now() + 4000
      };
    }
    return;
  }
  if (
    (name === '/hide' && parts[1] && parts[1].toLowerCase() === 'bushes') ||
    name === '/hbush'
  ) {
    game.showMinimapBushLabels = false;
    game.floatingMessage = {
      text: 'Minimap: bush labels off',
      until: performance.now() + 3000
    };
    return;
  }
  if (name === '/xp' && parts.length >= 2) {
    const xp = parseFloat(parts[1]);
    if (!Number.isFinite(xp) || xp < 0 || !game.player) return;
    applyPlayerXp(game.player, xp);
    game.floatingMessage = {
      text: 'XP set to ' + formatHudXp(game.player.xp),
      until: performance.now() + 3000
    };
    return;
  }
  if (name === '/addxp' && parts.length >= 2) {
    const amount = parseFloat(parts[1]);
    if (!Number.isFinite(amount) || !game.player) return;
    applyPlayerXp(game.player, game.player.xp + amount);
    game.floatingMessage = {
      text: 'XP: ' + formatHudXp(game.player.xp),
      until: performance.now() + 3000
    };
    return;
  }
}

document.addEventListener('keydown', e => {
  if (e.code === 'Enter' && !chatOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (game.upgradeUI?.active) return;
    e.preventDefault();
    openChat();
  }
  if (e.code === 'Escape' && chatOpen) {
    e.preventDefault();
    closeChat();
  }
});

if (chatInput) {
  const defaultPlaceholder =
    'Commands: /tp x y, /pos, /xp n, /addxp n, /sb, /hb, /st, /ht, /show ft, /hide ft, /sbush, /hbush';
  chatInput.setAttribute('data-default-placeholder', chatInput.placeholder || defaultPlaceholder);
  chatInput.addEventListener('keydown', e => {
    if (e.code === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      const cmd = chatInput.value;
      executeCommand(cmd);
      chatInput.placeholder = chatInput.getAttribute('data-default-placeholder') || defaultPlaceholder;
      closeChat();
    }
  });
}

// Init - wait for tile textures before starting (prevents green screen when assets fail to load)
function init() {
  try {
    TileTextures.load(() => {
      try {
        PlayerSprite.load();
        game.map = new GameMap(MAP_CONFIG.width, MAP_CONFIG.height);
        if (!game.map._tileAtlas && TileTextures.loaded) {
          game.map._tileAtlas = MapPerf.buildTileAtlas(game.map);
        }
        game.player = new Player();
        game.camera.x = game.player.x;
        game.camera.y = game.player.y;
        game.ready = true;
        checkPendingUpgrade();
      } catch (err) {
        console.error('Init error:', err);
        game.initError = err.message || String(err);
      }
    });
  } catch (err) {
    console.error('TileTextures.load error:', err);
    game.initError = err.message || String(err);
  }
}

function isBlackDragonTier(xp) {
  return getTier(xp) >= BLACK_DRAGON_TIER;
}

// Bottom HUD: water + XP bars with ease-in-out fill animation
function updateUI(nowMs) {
  const waterBarEl = document.getElementById('water-bar');
  const waterFillEl = document.querySelector('#water-bar .hud-bar-fill-water');
  const waterLabelEl = document.getElementById('water-bar-label');
  const xpFillEl = document.querySelector('#xp-bar .hud-bar-fill-xp');
  const xpLabelEl = document.getElementById('xp-bar-label');
  if (!game.player || !waterFillEl || !xpFillEl || !xpLabelEl) return;

  const now = nowMs != null ? nowMs : performance.now();
  const waterTarget = Math.max(0, Math.min(100, game.player.water));
  const xpTarget = getXpBarFillRatio(game.player.xp);
  const lavaHud = isBlackDragonTier(game.player.xp);

  if (waterBarEl) waterBarEl.classList.toggle('hud-bar-lava', lavaHud);
  if (waterLabelEl) waterLabelEl.textContent = lavaHud ? 'LAVA' : 'WATER';

  const waterPct = hudAnimateChannel(game.hud.water, waterTarget, now);
  const xpPct = hudAnimateChannel(game.hud.xpFill, xpTarget, now);

  waterFillEl.style.width = waterPct + '%';
  xpFillEl.style.width = xpPct * 100 + '%';

  const xp = game.player.xp;
  if (lavaHud) {
    xpLabelEl.textContent =
      formatHudXp(xp) + ' xp (' + formatHudXp(BLACK_DRAGON_NEXT_XP) + ' xp Next Animal)';
  } else {
    const nextXp = getNextTierXpThreshold(xp);
    if (nextXp == null) {
      xpLabelEl.textContent = formatHudXp(xp) + ' xp';
    } else {
      xpLabelEl.textContent =
        formatHudXp(xp) + ' xp (' + formatHudXp(nextXp) + ' xp Next Animal)';
    }
  }
}

function updateFpsCounter() {
  if (!fpsCounterEl) return;
  const now = performance.now();
  if (fpsState.windowStart === 0) fpsState.windowStart = now;
  fpsState.frameCount++;
  const elapsed = now - fpsState.windowStart;
  if (elapsed < FPS_UPDATE_INTERVAL_MS) return;
  const fps = Math.round((fpsState.frameCount * 1000) / elapsed);
  fpsCounterEl.textContent = fps + ' FPS';
  fpsState.frameCount = 0;
  fpsState.windowStart = now;
}

// Main loop
function gameLoop(timestamp) {
  if (!game.ready || !game.map) {
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = '24px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Loading...', canvas.width / 2, canvas.height / 2);
    if (game.initError) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = '14px Arial, Helvetica, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Error: ' + game.initError, canvas.width / 2, canvas.height / 2 + 40);
    }
    updateFpsCounter();
    requestAnimationFrame(gameLoop);
    return;
  }
  if (game.lastTime === 0) game.lastTime = timestamp;
  const dt = Math.min(0.05, (timestamp - game.lastTime) / 1000);
  game.lastTime = timestamp;
  const timeSec = timestamp / 1000;

  // Recalculate mouse world position every tick (for rotation when cursor is still)
  if (game.mouseInitialized) {
    syncMouseFromCanvas(game.mouse.x, game.mouse.y);
  }

  try {
    const nowMs = performance.now();
    if (!chatOpen && game.keys['KeyU']) {
      if (nowMs - game.lastDevXpBoostMs >= DEV_XP_BOOST_COOLDOWN_MS) {
        const boost = getDevXpBoostAmount(game.player.xp);
        if (boost > 0) {
          grantPlayerXp(game.player, boost);
          game.lastDevXpBoostMs = nowMs;
        }
      }
    }
    if (!chatOpen && game.keys['KeyI']) {
      if (nowMs - game.lastDevXpHoldMs >= DEV_XP_HOLD_COOLDOWN_MS) {
        grantPlayerXp(game.player, 1);
        game.lastDevXpHoldMs = nowMs;
      }
    }
    game.player.updateVisualGrowth(dt);
    game.player.move(dt);
    if (!game.cameraScaleInitialized) {
      game.camera.scale = getDefaultScale();
      game.cameraScaleInitialized = true;
    } else {
      updateCameraPovLerp(nowMs);
    }
    const foodViewBounds = FoodSystem.getViewBounds(game.camera, canvas.width, canvas.height);
    const foodPovBounds = FoodSystem.getCameraViewBounds(game.camera, canvas.width, canvas.height);
    FoodSystem.update(game.map, nowMs, foodViewBounds, timeSec, foodPovBounds, game.player.x, game.player.y);
    FoodSystem.consumeOverlapping(
      game.map,
      game.player,
      timeSec,
      {
        imgW: PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH,
        imgH: PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT,
        collisionSamples: PlayerSprite.collisionSamples
      },
      nowMs
    );
    checkPendingUpgrade();
  } catch (err) {
    console.error('Game tick error:', err);
  }

  const camLerp = 1 - Math.exp(-8 * dt);
  game.camera.x += (game.player.x - game.camera.x) * camLerp;
  game.camera.y += (game.player.y - game.camera.y) * camLerp;
  const CAM_SNAP_EPS = 0.04;
  if (Math.abs(game.player.x - game.camera.x) < CAM_SNAP_EPS) game.camera.x = game.player.x;
  if (Math.abs(game.player.y - game.camera.y) < CAM_SNAP_EPS) game.camera.y = game.player.y;

  // Draw
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  try {
    const drawPlayer = (c) => game.player.draw(c, game.camera, timeSec);
    const drawOnTop = playerDrawsOnTopLayer(game.player.animal);
    const climbMode = getTerrainClimbMode(game.player.animal);
    const climberOverlayFinish = game.map.draw(ctx, game.camera, timeSec, timeSec, {
      drawPlayerBelowHills: !drawOnTop && !climbMode ? drawPlayer : null,
      terrainClimbMode: climbMode,
      playerTier: game.player.getTier()
    });
    if (climbMode) {
      if (typeof FoodSystem !== 'undefined') {
        FoodSystem.drawTreeFruit(ctx, game.map, game.camera, timeSec, game.player.getTier());
      }
      drawPlayerSafe(ctx, drawPlayer);
      if (typeof climberOverlayFinish === 'function') {
        climberOverlayFinish(ctx);
      }
    }
    game.map.drawBerryBushesLayer(ctx, game.camera, timeSec);
    if (typeof FoodSystem !== 'undefined') {
      FoodSystem.drawMushroomBushesAboveBerryLayer(ctx, game.map, game.camera, timeSec, game.player.getTier());
      if (!climbMode) {
        FoodSystem.drawTreeFruit(ctx, game.map, game.camera, timeSec, game.player.getTier());
      }
    }
    if (drawOnTop) {
      drawPlayerSafe(ctx, drawPlayer);
    }
    // Floating message above player (e.g. /pos result) - 5s duration, fades in last 2s
    if (game.floatingMessage && performance.now() < game.floatingMessage.until) {
      const msg = game.floatingMessage;
      const now = performance.now();
      const timeLeft = msg.until - now;
      const fadeDuration = 2000;
      const opacity = timeLeft < fadeDuration ? Math.max(0, timeLeft / fadeDuration) : 1;
      const offsetAbove = 80;
      const sx = (game.player.x - game.camera.x) * game.camera.scale + canvas.width / 2;
      const sy = (game.player.y - game.camera.y) * game.camera.scale + canvas.height / 2 - offsetAbove;
      ctx.save();
      ctx.font = '16px Arial, Helvetica, sans-serif';
      ctx.globalAlpha = opacity;
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.textAlign = 'center';
      ctx.strokeText(msg.text, sx, sy);
      ctx.fillText(msg.text, sx, sy);
      ctx.globalAlpha = 1;
      ctx.restore();
    } else if (game.floatingMessage) {
      game.floatingMessage = null;
    }
    drawUpgradeUI(ctx, timestamp);
    if (!TEMP_DISABLE_MINIMAP) {
      const center = game.player.getCenter();
      const mmCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
      if (mmCtx) {
        game.map.drawMinimap(
          mmCtx,
          center.x,
          center.y,
          game.showMinimapChunkBorders,
          game.showMinimapChunkTiers,
          false,
          game.showMinimapFruitTrees,
          game.showMinimapBushLabels
        );
      }
    }
  } catch (err) {
    console.error('Game draw error:', err);
    ctx.fillStyle = '#ff6b6b';
    ctx.font = '16px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Draw error: ' + (err.message || err), 20, 40);
  }
  updateUI(timestamp);
  updateUpgradeUI(timestamp);
  updateFpsCounter();

  requestAnimationFrame(gameLoop);
}

init();
requestAnimationFrame(gameLoop);

window.applyPlayerXp = applyPlayerXp;
window.grantPlayerXp = grantPlayerXp;
window.checkPendingUpgrade = checkPendingUpgrade;
