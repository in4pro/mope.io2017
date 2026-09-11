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
const useTerrainCache =
  typeof LayerRenderer !== 'undefined' && LayerRenderer.enabled;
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
  if (useTerrainCache) {
    LayerRenderer.resize(w, h);
  }
  const container = document.getElementById('game-container');
  if (container) {
    container.style.position = 'relative';
    container.style.width = w + 'px';
    container.style.height = h + 'px';
  }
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

function startCameraPositionLerp(fromX, fromY, toX, toY, durationMs) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.hypot(dx, dy) < TILE_SIZE * 0.5) {
    game.camera.x = toX;
    game.camera.y = toY;
    game.camera.posLerp = null;
    return;
  }
  game.camera.x = fromX;
  game.camera.y = fromY;
  const baseDur = durationMs != null ? durationMs : (typeof CAMERA_POS_LERP_MS !== 'undefined' ? CAMERA_POS_LERP_MS : 480);
  game.camera.posLerp = {
    fromX,
    fromY,
    toX,
    toY,
    startMs: performance.now(),
    durationMs: baseDur
  };
}

function updateCameraPositionLerp(nowMs) {
  const lerp = game.camera.posLerp;
  if (!lerp) return false;
  lerp.toX = game.player.x;
  lerp.toY = game.player.y;
  const duration = lerp.durationMs != null ? lerp.durationMs : (typeof CAMERA_POS_LERP_MS !== 'undefined' ? CAMERA_POS_LERP_MS : 480);
  const t = Math.min(1, (nowMs - lerp.startMs) / duration);
  const eased = 1 - Math.pow(1 - t, 3);
  game.camera.x = lerp.fromX + (lerp.toX - lerp.fromX) * eased;
  game.camera.y = lerp.fromY + (lerp.toY - lerp.fromY) * eased;
  if (t >= 1) {
    game.camera.x = game.player.x;
    game.camera.y = game.player.y;
    game.camera.posLerp = null;
    return true;
  }
  return false;
}

/** Render camera — must match player position when the sprite is center-locked. */
function getRenderCamera(camera) {
  return camera;
}

// Game state
const game = {
  map: null,
  player: null,
  particles: [],
  camera: { x: 0, y: 0, scale: 1, povLerp: null, posLerp: null },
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
  /** Death spectate: roaming camera + delayed respawn upgrade. */
  death: null,
  _deathCountdownActive: false,
  /** Animated HUD fill display values (see updateUI). */
  hud: {
    water: { value: 100, from: 100, target: 100, startMs: null },
    xpFill: { value: 0, from: 0, target: 0, startMs: null }
  },
  lastDevXpBoostMs: 0,
  lastDevXpHoldMs: 0,
  lastSpitWaterMs: 0,
  lastLowTierPassiveXpMs: 0
};

const HUD_FILL_ANIM_MS = 480;
const HUD_WATER_DRAIN_ANIM_MS = 180;
const HUD_LAND_SPIKE_ANIM_MS = 320;
const HUD_LAND_REFILL_ANIM_MS = 320;
const SPIT_WATER_HUD_ANIM_MS = 360;
const HUD_WATER_STEP_ANIM_THRESHOLD = 0.5;
const DEV_XP_BOOST_COOLDOWN_MS = 500;
const DEV_XP_HOLD_COOLDOWN_MS = 500;
const LOW_TIER_PASSIVE_XP_INTERVAL_MS = 5000;
const LOW_TIER_PASSIVE_XP_MAX_TIER = 3;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function hudAnimateChannel(channel, target, nowMs, durationMs) {
  const dur = durationMs != null ? durationMs : HUD_FILL_ANIM_MS;
  if (channel.target !== target) {
    channel.from = channel.value;
    channel.target = target;
    channel.startMs = nowMs;
  }
  if (channel.startMs == null) {
    channel.value = target;
    return channel.value;
  }
  const t = Math.min(1, (nowMs - channel.startMs) / dur);
  if (t >= 1) {
    channel.value = channel.target;
    channel.startMs = null;
    channel._animMs = null;
    if (channel._waterDropHudAnim) {
      channel._waterDropHudAnim = false;
      playerEndWaterDropDepletionPause(game.player);
    }
    if (channel._spitWaterHudAnim) {
      playerEndSpitWaterHudHandoff(game.player);
    } else {
      channel._spitWaterHudAnim = false;
    }
    channel._dashWaterAnim = false;
    return channel.value;
  }
  channel.value = channel.from + (channel.target - channel.from) * easeInOutCubic(t);
  return channel.value;
}

/** Smooth water HUD: XP-style ease on steps (spit/eat/dash); soft follow during passive drain. */
function hudUpdateWaterDisplay(channel, target, nowMs) {
  if (channel.startMs != null) {
    return hudAnimateChannel(channel, channel.target, nowMs, channel._animMs);
  }
  const gap = Math.abs(target - channel.value);
  if (gap >= HUD_WATER_STEP_ANIM_THRESHOLD) {
    channel._animMs = gap >= 5 ? HUD_FILL_ANIM_MS : HUD_WATER_DRAIN_ANIM_MS;
    return hudAnimateChannel(channel, target, nowMs, channel._animMs);
  }
  const prevMs = channel._prevNowMs != null ? channel._prevNowMs : nowMs;
  const dt = Math.min(0.05, (nowMs - prevMs) / 1000);
  channel._prevNowMs = nowMs;
  channel.target = target;
  if (dt <= 0) return channel.value;
  const rising = target > channel.value;
  const followRate = rising ? 3.2 : 5;
  const blend = 1 - Math.exp(-followRate * dt);
  channel.value += (target - channel.value) * blend;
  if (Math.abs(channel.value - target) < 0.02) channel.value = target;
  channel.from = channel.value;
  return channel.value;
}

/** XP progress for the player's current animal tier (0–1). Stays full while upgrade is pending. */
function getXpBarFillRatio(xp, animal) {
  const animalTier =
    animal != null && typeof getAnimalTier === 'function'
      ? getAnimalTier(animal)
      : getTier(xp);
  if (animalTier >= TIERS.length) return 1;
  const tierMin = TIERS[animalTier - 1].min;
  const nextThreshold = TIERS[animalTier].min;
  if (nextThreshold <= tierMin) return 1;
  if (xp >= nextThreshold) return 1;
  return Math.max(0, Math.min(1, (xp - tierMin) / (nextThreshold - tierMin)));
}

function getXpBarFillRatioForPlayer(player) {
  if (!player) return 0;
  return getXpBarFillRatio(player.xp, player.animal);
}

/** Next-animal XP threshold for the player's current animal (not XP tier). */
function getNextTierXpThreshold(xp, animal) {
  const animalTier =
    animal != null && typeof getAnimalTier === 'function'
      ? getAnimalTier(animal)
      : getTier(xp);
  if (animalTier >= TIERS.length) return null;
  return TIERS[animalTier].min;
}

function getNextTierXpThresholdForPlayer(player) {
  if (!player) return null;
  return getNextTierXpThreshold(player.xp, player.animal);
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
/** Water bar: passive drain/refill rates (% per second). */
const WATER_DRAIN_PER_SEC = 100 / 240;
const WATER_LAND_SPIKE_INTERVAL_SEC = 2;
const WATER_LAND_SPIKE_AMOUNT = 1.3;
const WATER_LAND_REFILL_SPIKE_INTERVAL_SEC = 0.22;
const WATER_LAND_REFILL_SPIKE_AMOUNT = 1.3;
const WATER_LAND_MUD_REFILL_SPIKE_INTERVAL_SEC = 0.34;
const WATER_LAND_MUD_REFILL_SPIKE_AMOUNT = 0.85;
/** Land water-spot refill rate (spike amount / interval) — healing stones use healMult× this. */
const WATER_SOURCE_REFILL_PER_SEC = WATER_LAND_REFILL_SPIKE_AMOUNT / WATER_LAND_REFILL_SPIKE_INTERVAL_SEC;
const DASH_WATER_SPIKE_AMOUNT = 1.5;
/** Dash water drains over this window (shorter than full dash, longer than instant). */
const DASH_WATER_DRAIN_SEC = 0.28;
const DASH_WATER_LOSS_PER_SEC = DASH_WATER_SPIKE_AMOUNT / DASH_WATER_DRAIN_SEC;
const DASH_WATER_HUD_ANIM_MS = DASH_WATER_DRAIN_SEC * 1000;
/** Extra pause after a dash before the next dash can start (water spike spacing). */
const DASH_WATER_COOLDOWN_SEC = 0.3;
/** In water/mud, land animals refill just above continuous dash water loss. */
const WATER_REFILL_PER_SEC = DASH_WATER_LOSS_PER_SEC * 1.1;
const WATER_MUD_REFILL_PER_SEC = DASH_WATER_LOSS_PER_SEC * 0.72;
const WATER_OCEAN_LAND_DRAIN_PER_SEC = 100 / 12;
const WATER_OCEAN_REFILL_PER_SEC = 100 / 10;
const WATER_OCEAN_MUD_REFILL_PER_SEC = 100 / 20;
const WATER_DROP_DELTA = 5;
const WATER_SPIT_COST = 5;
const WATER_LOW_THRESHOLD = 20;
const WATER_DASH_MIN = 15;
const SPIT_WATER_TRAVEL_TILES = 4;
const SPIT_WATER_FLIGHT_MS = 420;
/** Soft stop after the drop has traveled its flight distance. */
const SPIT_WATER_DECEL_MS = 140;
/** Minimum ms between spit attempts (prevents double-spit on a single tap). */
const SPIT_WATER_COOLDOWN_MS = 180;
const LOW_WATER_INDICATOR_BELOW_OFFSET_PX = 6;
const LOW_WATER_INDICATOR_COLOR = '#4a6ed1';
const LOW_WATER_INDICATOR_RADIUS_PX = 10;
/** Healing-stone contact aura: ring outside green contour + tint over animal sprite. */
const HEALING_STONE_AURA_RING_COLOR = '#80046d';
const HEALING_STONE_AURA_MASK_RGBA = 'rgba(128, 4, 109, 0.14)';
const HEALING_STONE_AURA_FADE_SEC = 0.5;
const SPIT_WATER_PICKUP_DELAY_MS = 450;
/** Tier ≥ 7 mushroom bush: match tier < 7 food-drag top speed (1 − FOOD_PLAYER_SLOW_RAM). */
const MUSHROOM_BUSH_EDIBLE_DRAG_KEEP = 0.76;
const MUSHROOM_BUSH_EDIBLE_ENVELOPE_DOWN_RATE = 22;
const MUSHROOM_BUSH_EDIBLE_ENVELOPE_UP_RATE = 9;

/** World health bar (above player). Empty track matches HUD water/XP bars. */
const HEALTH_BAR_TRACK_RGBA = 'rgba(0, 0, 0, 0.38)';
const HEALTH_BAR_FILL_RGBA = 'rgb(22, 215, 41)';
/** Length = this fraction of the inner body-circle diameter. */
const HEALTH_BAR_INNER_DIAM_FRAC = 0.6;
/** Thickness / length: thicker for tiny animals, thinner for huge ones. */
const HEALTH_BAR_HEIGHT_TO_LENGTH_SMALL = 0.42;
const HEALTH_BAR_HEIGHT_TO_LENGTH_LARGE = 0.14;
const HEALTH_BAR_THICKNESS_SIZE_MIN_TILES = 0.96;
const HEALTH_BAR_THICKNESS_SIZE_MAX_TILES = 4.84;
const HEALTH_BAR_ABOVE_GAP_SCREEN_PX = 20;

function getHealthBarHeightToLength(player) {
  const tiles = Math.max(
    HEALTH_BAR_THICKNESS_SIZE_MIN_TILES,
    Math.min(
      HEALTH_BAR_THICKNESS_SIZE_MAX_TILES,
      player
        ? typeof getPlayerEffectiveVisualTileScale === 'function'
          ? getPlayerEffectiveVisualTileScale(player)
          : player.visualTileScale || HEALTH_BAR_THICKNESS_SIZE_MIN_TILES
        : HEALTH_BAR_THICKNESS_SIZE_MIN_TILES
    )
  );
  const u =
    (tiles - HEALTH_BAR_THICKNESS_SIZE_MIN_TILES) /
    (HEALTH_BAR_THICKNESS_SIZE_MAX_TILES - HEALTH_BAR_THICKNESS_SIZE_MIN_TILES);
  return (
    HEALTH_BAR_HEIGHT_TO_LENGTH_SMALL +
    (HEALTH_BAR_HEIGHT_TO_LENGTH_LARGE - HEALTH_BAR_HEIGHT_TO_LENGTH_SMALL) * u
  );
}
const HEALTH_BAR_FADE_OUT_MS = 420;
/** Fill + first-reveal fade share this duration so they play together. */
const HEALTH_BAR_FILL_ANIM_MS = 480;
const HEALTH_BAR_FADE_IN_MS = HEALTH_BAR_FILL_ANIM_MS;
const HEALTH_MAX_LERP_RATE = 2.4;
const HEALTH_SIZE_LERP_RATE = 7;
/** Full-bar regen time. Ocean-on-land water empties in 12s; health fills slower. */
const HEALTH_REGEN_FULL_SEC = 24;
/** At ~0 HP, image is 3/4 of full-health size for current XP/tier progress. */
const HEALTH_SIZE_MIN_MULT = 0.75;
/** Lava / no-water: fixed HP per second-tick pulse. */
const LAVA_DAMAGE_INTERVAL_MS = 1000;
const HEALTH_DAMAGE_PER_TICK = 10 / 9;
const LAVA_DAMAGE_DRAIN_MS = 420;

const DEATH_XP_KEEP_FRAC = 0.3;
const DEATH_UPGRADE_DELAY_MS = 2000;
/** Slow roaming spectate camera (tiles/sec). */
const DEATH_CAMERA_SPEED_TILES = 0.95;
const DEATH_CAMERA_SPEED_EASE = 1.6;
const DEATH_CAMERA_TURN_RATE = 2.1;
/** Death: shrink in size, then vanish linearly over a few ms. */
const DEATH_SHRINK_MS = 220;
const DEATH_DISAPPEAR_MS = 50;
const DEATH_SHRINK_END_MULT = 0.28;

/**
 * Continuous animal-tier progress (1 … 17) using XP within the current animal tier.
 * Used so max HP / thirst duration rise smoothly between discrete tiers.
 */
function getPlayerHealthTierProgress(player) {
  if (!player) return 1;
  const tier = Math.max(1, getAnimalTier(player.animal) || 1);
  if (tier >= TIERS.length) return TIERS.length;
  const floorXp = TIERS[tier - 1].min;
  const nextXp = TIERS[tier].min;
  if (!(nextXp > floorXp) || !Number.isFinite(nextXp)) return tier;
  const effXp =
    typeof getEffectiveXpForAnimalTier === 'function'
      ? getEffectiveXpForAnimalTier(player.animal, player.xp)
      : player.xp;
  const u = Math.max(0, Math.min(1, (effXp - floorXp) / (nextXp - floorXp)));
  return tier + u;
}

/**
 * Max HP curve. Anchors: t1=5, t7=10, t15=20, t16=30.
 * Other tiers interpolate between those anchors (smooth within-tier XP too).
 */
function samplePlayerHealthStat(tierProgress) {
  const t = Math.max(1, Math.min(17, tierProgress));
  if (t <= 7) {
    return 5 + (t - 1) * (5 / 6);
  }
  if (t <= 15) {
    return 10 + (t - 7) * (10 / 8);
  }
  if (t <= 16) {
    return 20 + (t - 15) * 10;
  }
  return 30;
}

function getPlayerMaxHealthTarget(player) {
  return samplePlayerHealthStat(getPlayerHealthTierProgress(player));
}

function playerHasNoWaterHealthDrain(player) {
  return !!(
    player &&
    playerUsesWaterSystem(player) &&
    player.water <= 0 &&
    !player._waterDepletionPaused
  );
}

function playerTakesLavaDamage(player, map) {
  if (!player || !map) return false;
  if (typeof playerIsDragonTier === 'function' && playerIsDragonTier(player.animal)) return false;
  if (player.invulnerable > 0) return false;
  return typeof map.isLava === 'function' ? map.isLava(player.x, player.y) : false;
}

function getHealthDamageChunk(player) {
  if (!player || !(player.health > 0)) return 0;
  return Math.min(player.health, HEALTH_DAMAGE_PER_TICK);
}

function playerStartLavaDamagePulse(player) {
  if (!player || player.maxHealth <= 0 || player._died) return;
  const chunk = getHealthDamageChunk(player);
  if (!(chunk > 0)) return;
  const maxH = player.maxHealth;
  const startRatio = Math.max(0, Math.min(1, player.health / maxH));
  const endRatio = Math.max(0, Math.min(1, (player.health - chunk) / maxH));
  player._lavaDrainRemaining = chunk;
  player._lavaDrainRate = chunk / (LAVA_DAMAGE_DRAIN_MS / 1000);

  const now = performance.now();
  const revealing =
    !player._healthBarShown ||
    player._healthBarAlpha == null ||
    player._healthBarAlpha < 0.15;
  const ch = ensurePlayerHealthHud(player);
  if (revealing || playerIsFullyHealed(player)) {
    ch.value = startRatio;
    ch.from = startRatio;
  } else {
    ch.from = ch.value;
  }
  ch.target = endRatio;
  ch.startMs = now;
  ch._animMs = LAVA_DAMAGE_DRAIN_MS;
  ch._lockTargetUntilMs = now + LAVA_DAMAGE_DRAIN_MS;
  if (playerIsOnHealingStone(player)) {
    ch._lockTargetUntilMs = null;
    ch.startMs = null;
    ch._animMs = null;
  } else {
    playerNotifyHealthDamage(player, chunk);
  }
}

function playerNotifyHealthDamage(player, amount) {
  if (!player || !(amount > 0)) return;
  const now = performance.now();
  const wasHidden = !player._healthBarShown;
  const revealing =
    wasHidden ||
    player._healthBarAlpha == null ||
    player._healthBarAlpha < 0.15;

  player._healthBarShown = true;
  player._lastHealthDamageMs = now;

  /** Only kick fade+first-chunk once when the bar appears from hidden/full. */
  if (!revealing) return;
  if (player._healthBarFadeInStartMs != null && !wasHidden) return;

  player._healthBarFadeInStartMs = now;
  const ch = ensurePlayerHealthHud(player);
  if (ch._lockTargetUntilMs != null && now < ch._lockTargetUntilMs) {
    /** Lava (or other) already queued a chunk anim — keep it, just align fade. */
    if (ch._animMs > 0) {
      player._healthBarFadeInDurationMs = ch._animMs;
    }
    return;
  }
  const fullRatio = 1;
  ch.value = fullRatio;
  ch.from = fullRatio;
  ch.target =
    player.maxHealth > 0 ? Math.max(0, Math.min(1, player.health / player.maxHealth)) : 0;
  ch.startMs = now;
  ch._animMs = HEALTH_BAR_FILL_ANIM_MS;
  player._healthBarFadeInDurationMs = HEALTH_BAR_FADE_IN_MS;
}

function playerIsFullyHealed(player) {
  if (!player || !(player.maxHealth > 0)) return true;
  return player.health >= player.maxHealth - 0.02;
}

function getHealthBarAlpha(player, nowMs) {
  if (!player) return 0;
  const now = nowMs != null ? nowMs : performance.now();
  const fullyHealed = playerIsFullyHealed(player);

  if (!player._healthBarShown && fullyHealed && player._lastHealthDamageMs == null) {
    return 0;
  }

  /** Stay visible while damaged; only fade out once fully healed. */
  if (!fullyHealed) {
    player._healthBarShown = true;
    player._healthBarFadeOutStartMs = null;
    const fadeInStart = player._healthBarFadeInStartMs;
    const fadeInMs =
      player._healthBarFadeInDurationMs > 0
        ? player._healthBarFadeInDurationMs
        : HEALTH_BAR_FADE_IN_MS;
    if (fadeInStart != null && now < fadeInStart + fadeInMs) {
      return Math.max(0, Math.min(1, (now - fadeInStart) / fadeInMs));
    }
    return 1;
  }

  if (!player._healthBarShown) return 0;
  if (player._healthBarFadeOutStartMs == null) {
    player._healthBarFadeOutStartMs = now;
  }
  const fadeT = (now - player._healthBarFadeOutStartMs) / HEALTH_BAR_FADE_OUT_MS;
  if (fadeT >= 1) {
    player._healthBarShown = false;
    player._healthBarFadeOutStartMs = null;
    player._lastHealthDamageMs = null;
    player._healthBarFadeInStartMs = null;
    player._healthBarFadeInDurationMs = null;
    return 0;
  }
  return 1 - fadeT;
}

function getPlayerHealthSizeMultTarget(player) {
  if (!player || !(player.maxHealth > 0)) return 1;
  const ratio = Math.max(0, Math.min(1, player.health / player.maxHealth));
  /** Linear: full HP → 1× XP size; ~0 HP → 3/4 of that same XP size. */
  return HEALTH_SIZE_MIN_MULT + (1 - HEALTH_SIZE_MIN_MULT) * ratio;
}

function getPlayerEffectiveVisualTileScale(player) {
  if (!player) return 1;
  if (typeof getPlayerVisualTileScale === 'function') {
    return getPlayerVisualTileScale(player);
  }
  const base = player.visualTileScale != null ? player.visualTileScale : 1;
  const mult = player._healthSizeMult != null ? player._healthSizeMult : 1;
  return base * mult;
}

function ensurePlayerHealthHud(player) {
  if (!player._healthHud) {
    const ratio =
      player.maxHealth > 0 ? Math.max(0, Math.min(1, player.health / player.maxHealth)) : 1;
    player._healthHud = { value: ratio, from: ratio, target: ratio, startMs: null };
  }
  return player._healthHud;
}

function playerIsHealthRegening(player) {
  if (!player || player._died || !(player.maxHealth > 0)) return false;
  if (player.health >= player.maxHealth - 0.02) return false;
  if (playerIsOnHealingStone(player)) return true;
  if (player._lavaDrainRemaining > 0) return false;
  if (playerTakesLavaDamage(player, game.map)) return false;
  if (playerHasNoWaterHealthDrain(player)) return false;
  return true;
}

/** Smooth fill display (XP-style ease) toward current health ratio. */
function updatePlayerHealthBarFill(player, nowMs) {
  const ch = ensurePlayerHealthHud(player);
  const target =
    player.maxHealth > 0 ? Math.max(0, Math.min(1, player.health / player.maxHealth)) : 0;
  const now = nowMs != null ? nowMs : performance.now();
  /** Healing stone: always track HP 1:1 (even during burn chunk drains). */
  if (playerIsOnHealingStone(player) && player.health < player.maxHealth - 0.02) {
    ch._lockTargetUntilMs = null;
    ch.value = target;
    ch.from = target;
    ch.target = target;
    ch.startMs = null;
    ch._animMs = null;
    return ch.value;
  }
  const locked = ch._lockTargetUntilMs != null && now < ch._lockTargetUntilMs;
  /** Regen tracks HP 1:1 like ocean-on-land water, not a chunk ease. */
  if (!locked && playerIsHealthRegening(player)) {
    ch.value = target;
    ch.from = target;
    ch.target = target;
    ch.startMs = null;
    ch._animMs = null;
    return ch.value;
  }
  if (!locked && Math.abs(ch.target - target) > 1e-6) {
    ch.from = ch.value;
    ch.target = target;
    ch.startMs = now;
    ch._animMs = HEALTH_BAR_FILL_ANIM_MS;
  }
  if (ch.startMs == null) {
    ch.value = locked ? ch.target : target;
    return ch.value;
  }
  const animMs = ch._animMs > 0 ? ch._animMs : HEALTH_BAR_FILL_ANIM_MS;
  const t = Math.min(1, (now - ch.startMs) / animMs);
  if (t >= 1) {
    ch.value = ch.target;
    ch.startMs = null;
    ch._animMs = null;
    if (ch._lockTargetUntilMs != null && now >= ch._lockTargetUntilMs) {
      ch._lockTargetUntilMs = null;
    }
    return ch.value;
  }
  ch.value = ch.from + (ch.target - ch.from) * easeInOutCubic(t);
  return ch.value;
}

/** Ramp healing-stone aura opacity while touching; fade out after contact ends. */
function updateHealingStoneAuraAlpha(player, touching, dt) {
  if (!player) return;
  const step = dt != null && dt > 0 ? dt : 1 / 60;
  const rate = step / HEALING_STONE_AURA_FADE_SEC;
  let alpha = player._healingStoneAuraAlpha != null ? player._healingStoneAuraAlpha : 0;
  if (touching) alpha = Math.min(1, alpha + rate);
  else alpha = Math.max(0, alpha - rate);
  player._healingStoneAuraAlpha = alpha;
}

function drawHealingStoneContactAuraRing(ctx, greenOuterRadius, ringThickness, alpha) {
  if (alpha <= 0.001) return;
  const auraOuterRadius = greenOuterRadius + ringThickness;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = HEALING_STONE_AURA_RING_COLOR;
  ctx.beginPath();
  ctx.arc(0, 0, auraOuterRadius, 0, Math.PI * 2);
  ctx.arc(0, 0, greenOuterRadius, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  ctx.restore();
}

function drawHealingStoneContactAuraMask(
  ctx,
  greenOuterRadius,
  ringThickness,
  imgOffsetX,
  imgOffsetY,
  drawW,
  drawH,
  alpha
) {
  if (alpha <= 0.001) return;
  const auraOuterRadius = greenOuterRadius + ringThickness;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.arc(0, 0, auraOuterRadius, 0, Math.PI * 2);
  ctx.clip();
  ctx.beginPath();
  ctx.rect(imgOffsetX, imgOffsetY, drawW, drawH);
  ctx.clip();
  ctx.fillStyle = HEALING_STONE_AURA_MASK_RGBA;
  ctx.fillRect(imgOffsetX, imgOffsetY, drawW, drawH);
  ctx.restore();
}

function drawPlayerHealthBar(ctx, player, camera, timeSec) {
  if (!player || player._died || isDeathSpectating()) return;
  const now = performance.now();
  const alpha = getHealthBarAlpha(player, now);
  /** Keep fill anim in sync even on the first fade frame (alpha may be ~0). */
  const fillRatio = updatePlayerHealthBarFill(player, now);
  if (alpha <= 0.001 || player.maxHealth <= 0) return;
  const sx = (player.x - camera.x) * camera.scale + ctx.canvas.width / 2;
  const sy = (player.y - camera.y) * camera.scale + ctx.canvas.height / 2;
  const img = typeof PlayerSprite !== 'undefined' ? PlayerSprite.getImage(player.animal) : null;
  const imgH = img ? img.naturalHeight || img.height : MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = getPlayerEffectiveVisualTileScale(player);
  const innerR =
    typeof computePlayerBodyRadiusScreenPx === 'function'
      ? computePlayerBodyRadiusScreenPx(player.animal, visualTiles, imgH, camera.scale)
      : getPlayerBodyRadiusWorld(player.animal, visualTiles, imgH) * camera.scale;
  const outerR =
    typeof computePlayerContourRadiusScreenPx === 'function'
      ? computePlayerContourRadiusScreenPx(
          player.animal,
          visualTiles,
          imgH,
          camera.scale,
          timeSec
        )
      : innerR + 5;
  const barW = Math.max(8, innerR * 2 * HEALTH_BAR_INNER_DIAM_FRAC);
  const barH = Math.max(4, barW * getHealthBarHeightToLength(player));
  const barX = sx - barW / 2;
  const barY = sy - outerR - barH - HEALTH_BAR_ABOVE_GAP_SCREEN_PX;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = HEALTH_BAR_TRACK_RGBA;
  ctx.fillRect(barX, barY, barW, barH);
  if (fillRatio > 0) {
    ctx.fillStyle = HEALTH_BAR_FILL_RGBA;
    ctx.fillRect(barX, barY, barW * fillRatio, barH);
  }
  ctx.restore();
}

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

/** True while dash is still consuming its one-time water spike (refill blocked until this ends). */
function playerIsDashWaterDraining(player) {
  return playerIsDashActive(player) && player._dashWaterRemaining > 0;
}

function playerUsesWaterSystem(player) {
  return !!(player && player.animal !== 'black_dragon');
}

function playerIsInWaterSource(map, player) {
  return playerWaterSourceKind(map, player) === 'water';
}

function playerIsCrabOrTurtle(player) {
  return !!(player && (player.animal === 'crab' || player.animal === 'turtle'));
}

function playerCrabOrTurtleOnLandFeature(map, player) {
  return playerIsCrabOrTurtle(player) && map.isPointOnHillOrRock(player.x, player.y, true);
}

/** True on lakes, rivers, ocean inner circles, etc. — not dry ocean-column land tiles. */
function playerPointInWaterSource(map, x, y) {
  if (map.isOnLakeIsland(x, y)) return false;
  if (map.isInWaterSpot(x, y)) return true;
  if (map.isLava(x, y)) return false;
  if (map.isInRiver(x, y)) return true;
  if (map.isInLakeTileRectWorld(x, y)) return true;
  if (map.isInOceanInnerCircleLakeTile(x, y)) return true;
  for (const lake of map.lakes || []) {
    if (Math.hypot(x - lake.x, y - lake.y) < lake.radius) return true;
    if (lake.innerCircles) {
      for (const c of lake.innerCircles) {
        if (Math.hypot(x - c.x, y - c.y) < c.w / 2) return true;
      }
    }
  }
  return false;
}

function playerOnHillOrRock(map, player) {
  return !!(map && player && map.isPointOnHillOrRock(player.x, player.y, true));
}

function playerInOceanBiome(map, player) {
  return !!(map && player && map.getBaseBiome(player.x, player.y) === BIOMES.OCEAN);
}

/** @returns {'water'|'mud'|null} */
function playerWaterSourceKind(map, player) {
  if (!map || !player) return null;
  const x = player.x;
  const y = player.y;
  if (map.isOnLakeIsland(x, y)) return null;
  if (playerCrabOrTurtleOnLandFeature(map, player)) return null;
  if (map.getBiomeCached(x, y) === BIOMES.MUD) return 'mud';
  if (playerPointInWaterSource(map, x, y)) return 'water';
  return null;
}

/** Refill sources — ocean animals also hydrate on dry ocean-column tiles (e.g. near plankton). */
function playerWaterRefillKind(map, player) {
  if (!map || !player) return null;
  const kind = playerWaterSourceKind(map, player);
  if (kind) return kind;
  if (
    player.biome === 'ocean' &&
    !playerIsCrabOrTurtle(player) &&
    playerInOceanBiome(map, player) &&
    !playerOnHillOrRock(map, player)
  ) {
    return 'water';
  }
  return null;
}

function playerWaterRefillRate(map, player) {
  const kind = playerWaterRefillKind(map, player);
  if (!kind || playerIsDashWaterDraining(player)) return 0;
  if (playerUsesLandWaterDrainRate(player, map)) return 0;
  if (player.biome === 'ocean') {
    if (kind === 'mud') return WATER_OCEAN_MUD_REFILL_PER_SEC;
    return WATER_OCEAN_REFILL_PER_SEC;
  }
  return 0;
}

function playerUsesLandWaterRefillSpikes(player, map) {
  if (!playerWaterSourceKind(map, player)) return false;
  if (playerIsDashWaterDraining(player)) return false;
  return playerUsesLandWaterDrainRate(player, map);
}

/** Ocean animals on land drain fast; crab/turtle always use land drain rate. */
function playerUsesLandWaterDrainRate(player, map) {
  if (player.biome !== 'ocean') return true;
  if (playerIsCrabOrTurtle(player)) return true;
  return false;
}

function playerWaterDrainRate(map, player) {
  if (playerWaterSourceKind(map, player)) return 0;
  if (playerUsesLandWaterDrainRate(player, map)) return 0;
  return WATER_OCEAN_LAND_DRAIN_PER_SEC;
}

function playerIsOnHealingStone(player) {
  return !!(player && player._healingStoneHealMult > 1);
}

function playerHealingStoneBlocksWaterDrain(player) {
  return playerIsOnHealingStone(player);
}

function playerUsesLandWaterSpikeDrain(player, map) {
  if (playerHealingStoneBlocksWaterDrain(player)) return false;
  if (playerIsWaterDepletionPaused(player)) return false;
  if (!playerUsesLandWaterDrainRate(player, map)) return false;
  if (playerWaterSourceKind(map, player)) return false;
  if (playerIsDashActive(player)) return false;
  if (playerInOceanBiome(map, player) && !playerOnHillOrRock(map, player)) return false;
  return true;
}

function playerIsSpitWaterHudAnimActive() {
  const ch = game.hud.water;
  return !!(ch._spitWaterHudAnim && ch.startMs != null);
}

function playerUsesOceanContinuousDrain(player, map) {
  if (playerHealingStoneBlocksWaterDrain(player)) return false;
  if (playerIsSpitWaterHudAnimActive()) return false;
  if (playerIsWaterDepletionPaused(player)) return false;
  if (playerWaterSourceKind(map, player)) return false;
  if (playerUsesLandWaterDrainRate(player, map)) return false;
  if (playerInOceanBiome(map, player) && !playerOnHillOrRock(map, player)) return false;
  if (playerIsDashWaterDraining(player)) return false;
  return true;
}

/** Ocean animals (except crab/turtle): HUD tracks water 1:1 during continuous drain/refill. */
function playerUsesOceanSmoothWaterHud(player, map) {
  if (playerIsSpitWaterHudAnimActive()) return false;
  if (!player || player.biome !== 'ocean' || playerIsCrabOrTurtle(player)) return false;
  if (playerWaterRefillKind(map, player)) return true;
  return playerUsesOceanContinuousDrain(player, map);
}

function hudSetWaterDisplayInstant(channel, value) {
  channel.value = value;
  channel.target = value;
  channel.from = value;
  channel.startMs = null;
  channel._prevNowMs = null;
}

function fillPlayerWaterInstant() {
  if (!game.player || !playerUsesWaterSystem(game.player)) return;
  game.player.water = 100;
  game.player._waterDepletionPaused = false;
  hudSetWaterDisplayInstant(game.hud.water, 100);
}

function playerIsLowWaterSlowed(player) {
  return playerUsesWaterSystem(player) && player.water <= WATER_DASH_MIN;
}

function startDashWaterHudAnim(player) {
  const ch = game.hud.water;
  ch.from = ch.value;
  ch.target = Math.max(0, player.water - DASH_WATER_SPIKE_AMOUNT);
  ch.startMs = performance.now();
  ch._animMs = DASH_WATER_HUD_ANIM_MS;
  ch._dashWaterAnim = true;
}

function playerMouthWorldPos(player) {
  const imgH = getPlayerSpriteImageHeight(player.animal);
  const bodyR = getPlayerBodyRadiusWorld(
    player.animal,
    getPlayerEffectiveVisualTileScale(player),
    imgH
  );
  const dirX = Math.cos(player.angle + Math.PI / 2);
  const dirY = Math.sin(player.angle + Math.PI / 2);
  const mouthDist = bodyR * 1.22;
  return {
    x: player.x + dirX * mouthDist,
    y: player.y + dirY * mouthDist,
    dirX,
    dirY
  };
}

function playerCanDash(player) {
  if (!player) return false;
  if (playerIsDashActive(player)) return false;
  if (player._dashRechargeUntilMs && performance.now() < player._dashRechargeUntilMs) return false;
  if (playerIsIceSliding(player, game.map)) return false;
  if (playerUsesWaterSystem(player) && player.water <= WATER_DASH_MIN) return false;
  return true;
}

function playerEndWaterDropDepletionPause(player) {
  if (!player) return;
  player._waterDepletionPaused = false;
  player._landWaterSpikeNextMs = performance.now();
}

function playerIsWaterDepletionPaused(player) {
  if (!player || !player._waterDepletionPaused) return false;
  const ch = game.hud.water;
  if (ch._waterDropHudAnim && ch.startMs != null) return true;
  playerEndWaterDropDepletionPause(player);
  return false;
}

function playerApplyWaterDropGain(player, amount) {
  if (!player || !playerUsesWaterSystem(player) || amount <= 0) return;
  player.water = Math.max(0, Math.min(100, player.water + amount));
  player._waterDepletionPaused = true;
  player._landWaterSpikeNextMs = null;
  const ch = game.hud.water;
  ch.from = ch.value;
  ch.target = player.water;
  ch.startMs = performance.now();
  const gap = Math.abs(ch.target - ch.from);
  ch._animMs = gap >= 5 ? HUD_FILL_ANIM_MS : HUD_WATER_DRAIN_ANIM_MS;
  ch._waterDropHudAnim = true;
  ch._dashWaterAnim = false;
}

function playerAddWater(player, amount) {
  playerApplyWaterDropGain(player, amount);
}

function applyLandWaterSpike(player) {
  player.water = Math.max(0, player.water - WATER_LAND_SPIKE_AMOUNT);
  const ch = game.hud.water;
  ch.from = ch.value;
  ch.target = player.water;
  ch.startMs = performance.now();
  ch._animMs = HUD_LAND_SPIKE_ANIM_MS;
  ch._dashWaterAnim = false;
}

function applyLandWaterRefillSpike(player) {
  if (player.water >= 100) return;
  const kind = game.map ? playerWaterRefillKind(game.map, player) : null;
  const amount =
    kind === 'mud' ? WATER_LAND_MUD_REFILL_SPIKE_AMOUNT : WATER_LAND_REFILL_SPIKE_AMOUNT;
  player.water = Math.min(100, player.water + amount);
  const ch = game.hud.water;
  ch.from = ch.value;
  ch.target = player.water;
  ch.startMs = performance.now();
  ch._animMs = HUD_LAND_REFILL_ANIM_MS;
  ch._dashWaterAnim = false;
}

function playerUsesOceanSpitSmoothHud(player) {
  return !!(player && player.biome === 'ocean' && !playerIsCrabOrTurtle(player));
}

function applySpitWaterHudAnim(player) {
  const ch = game.hud.water;
  ch.from = ch.value;
  ch.target = player.water;
  ch.startMs = performance.now();
  ch._animMs = SPIT_WATER_HUD_ANIM_MS;
  ch._spitWaterHudAnim = true;
  ch._dashWaterAnim = false;
  ch._waterDropHudAnim = false;
  ch._prevNowMs = null;
}

function playerEndSpitWaterHudHandoff(player) {
  if (!player) return;
  const ch = game.hud.water;
  const w = player.water;
  ch.value = w;
  ch.target = w;
  ch.from = w;
  ch.startMs = null;
  ch._animMs = null;
  ch._spitWaterHudAnim = false;
  ch._prevNowMs = null;
}

function tryPlayerSpitWater(player) {
  if (!player || !playerUsesWaterSystem(player)) return false;
  if (playerIsInWaterSource(game.map, player)) return false;
  if (player.water <= WATER_LOW_THRESHOLD) return false;
  if (player.water < WATER_SPIT_COST) return false;
  if (!game.map || typeof FoodSystem === 'undefined') return false;
  player.water = Math.max(0, player.water - WATER_SPIT_COST);
  applySpitWaterHudAnim(player);
  FoodSystem.spawnPlayerSpitWaterDrop(game.map, player, performance.now());
  return true;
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
    this._mushroomBushEnvelopePhase = null;
    this._mushroomBushSpeedMult = 1;
    this._mushroomBushEnvelopeKeep = MUSHROOM_BUSH_EDIBLE_DRAG_KEEP;
    this._mushroomBushHitSpeedCap = 0;
    this._dashMoveBlend = 0;
    this._dashElapsed = 0;
    this._dashPeakSpeed = 0;
    this._dashDirX = 0;
    this._dashDirY = 0;
    this._dashWaterRemaining = 0;
    this._dashRechargeUntilMs = 0;
    this._landWaterSpikeNextMs = null;
    this._landWaterRefillSpikeNextMs = null;
    this._waterDepletionPaused = false;
    this.angle = 0;
    this.xp = 0;
    this.water = 100;
    this.health = 5;
    this.maxHealth = 5;
    this._healthHud = { value: 1, from: 1, target: 1, startMs: null };
    this._lastHealthDamageMs = null;
    this._healthBarFadeInStartMs = null;
    this._healthBarFadeInDurationMs = null;
    this._healthBarFadeOutStartMs = null;
    this._healthBarShown = false;
    this._healthBarAlpha = 0;
    this._healthSizeMult = 1;
    this._deathDrawAlpha = 1;
    this._lavaDamageNextMs = null;
    this._thirstDamageNextMs = null;
    this._lavaDrainRemaining = 0;
    this._lavaDrainRate = 0;
    this._died = false;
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
    this._riverCurrentHillBlocked = false;
    this.visualTileScale = computePlayerVisualTileScale('mouse', 0);
    this.updateFromAnimal();
    this.maxHealth = getPlayerMaxHealthTarget(this);
    this.health = this.maxHealth;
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
    return getAnimalTier(this.animal);
  }

  getXpTier() {
    return getTier(this.xp);
  }

  getXPForNextTier() {
    const tier = this.getXpTier();
    if (tier >= TIERS.length) return Infinity;
    return TIERS[tier].max;
  }

  dash() {
    if (!playerCanDash(this)) return;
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
      if (playerUsesWaterSystem(this)) {
        this._dashWaterRemaining = DASH_WATER_SPIKE_AMOUNT;
        startDashWaterHudAnim(this);
      }
    }
  }

  updateWater(dt) {
    if (!playerUsesWaterSystem(this) || !game.map) return;

    if (playerIsDashActive(this) && this._dashWaterRemaining > 0) {
      const loss = Math.min(DASH_WATER_LOSS_PER_SEC * dt, this._dashWaterRemaining);
      this.water = Math.max(0, this.water - loss);
      this._dashWaterRemaining -= loss;
    }

    if (playerIsOnHealingStone(this)) {
      this._landWaterSpikeNextMs = null;
      this._landWaterRefillSpikeNextMs = null;
      if (this.water >= 100) {
        this.water = 100;
        this._healingStoneWaterRefillActive = false;
      } else if (!playerIsDashWaterDraining(this) && !playerIsWaterDepletionPaused(this)) {
        const rate = WATER_SOURCE_REFILL_PER_SEC * this._healingStoneHealMult;
        this.water = Math.min(100, this.water + rate * dt);
        this._healingStoneWaterRefillActive = true;
      } else {
        this._healingStoneWaterRefillActive = false;
      }
      return;
    }

    this._healingStoneWaterRefillActive = false;

    const refillKind = playerWaterRefillKind(game.map, this);
    const dashWaterDraining = playerIsDashWaterDraining(this);

    if (refillKind && !dashWaterDraining) {
      this._landWaterSpikeNextMs = null;
      if (playerUsesLandWaterRefillSpikes(this, game.map)) {
        const nowMs = performance.now();
        const spikeIntervalSec =
          refillKind === 'mud'
            ? WATER_LAND_MUD_REFILL_SPIKE_INTERVAL_SEC
            : WATER_LAND_REFILL_SPIKE_INTERVAL_SEC;
        if (this._landWaterRefillSpikeNextMs == null) {
          this._landWaterRefillSpikeNextMs = nowMs;
        }
        while (nowMs >= this._landWaterRefillSpikeNextMs && this.water < 100) {
          this._landWaterRefillSpikeNextMs += spikeIntervalSec * 1000;
          applyLandWaterRefillSpike(this);
        }
      } else {
        this._landWaterRefillSpikeNextMs = null;
        const refillRate = playerWaterRefillRate(game.map, this);
        if (refillRate > 0 && this.water < 100) {
          this.water = Math.min(100, this.water + refillRate * dt);
        }
      }
    } else {
      if (dashWaterDraining) {
        this._landWaterRefillSpikeNextMs = null;
      }
      if (!playerWaterSourceKind(game.map, this)) {
        if (playerUsesOceanContinuousDrain(this, game.map)) {
          this.water = Math.max(0, this.water - WATER_OCEAN_LAND_DRAIN_PER_SEC * dt);
        } else if (playerUsesLandWaterSpikeDrain(this, game.map)) {
          const nowMs = performance.now();
          if (this._landWaterSpikeNextMs == null) {
            this._landWaterSpikeNextMs = nowMs + WATER_LAND_SPIKE_INTERVAL_SEC * 1000;
          }
          while (nowMs >= this._landWaterSpikeNextMs) {
            this._landWaterSpikeNextMs += WATER_LAND_SPIKE_INTERVAL_SEC * 1000;
            applyLandWaterSpike(this);
          }
        } else {
          this._landWaterSpikeNextMs = null;
        }
      }
    }
  }

  updateHealth(dt) {
    if (this._died) return;
    const prevHealth = this.health;
    const targetMax = getPlayerMaxHealthTarget(this);
    const prevMax = this.maxHealth;
    const blend = 1 - Math.exp(-HEALTH_MAX_LERP_RATE * dt);
    this.maxHealth += (targetMax - this.maxHealth) * blend;
    if (Math.abs(this.maxHealth - targetMax) < 0.001) this.maxHealth = targetMax;

    const dMax = this.maxHealth - prevMax;
    if (dMax > 0) this.health += dMax;

    const noWater = playerHasNoWaterHealthDrain(this);
    const inLava = playerTakesLavaDamage(this, game.map);
    const nowMs = performance.now();

    if (inLava) {
      this._thirstDamageNextMs = null;
      if (this._lavaDamageNextMs == null) {
        this._lavaDamageNextMs = nowMs;
      }
      if (nowMs >= this._lavaDamageNextMs) {
        while (this._lavaDamageNextMs <= nowMs) {
          this._lavaDamageNextMs += LAVA_DAMAGE_INTERVAL_MS;
        }
        playerStartLavaDamagePulse(this);
      }
    } else if (noWater) {
      this._lavaDamageNextMs = null;
      if (this._thirstDamageNextMs == null) {
        this._thirstDamageNextMs = nowMs;
      }
      if (nowMs >= this._thirstDamageNextMs) {
        while (this._thirstDamageNextMs <= nowMs) {
          this._thirstDamageNextMs += LAVA_DAMAGE_INTERVAL_MS;
        }
        playerStartLavaDamagePulse(this);
      }
    } else {
      this._lavaDamageNextMs = null;
      this._thirstDamageNextMs = null;
      this._lavaDrainRemaining = 0;
      this._lavaDrainRate = 0;
      if (this._healthHud) this._healthHud._lockTargetUntilMs = null;
    }

    if (this._lavaDrainRemaining > 0 && this._lavaDrainRate > 0) {
      const step = Math.min(this._lavaDrainRemaining, this._lavaDrainRate * dt);
      this.health -= step;
      this._lavaDrainRemaining -= step;
      if (this._lavaDrainRemaining <= 1e-6) {
        this._lavaDrainRemaining = 0;
        this._lavaDrainRate = 0;
      }
    }

    this.health = Math.max(0, Math.min(this.maxHealth, this.health));
    const lost = prevHealth - this.health;
    const healMult = this._healingStoneHealMult > 1 ? this._healingStoneHealMult : 1;
    const onHealingStone = healMult > 1;
    const canNormalRegen =
      !inLava && !noWater && !(this._lavaDrainRemaining > 0) && this.health < this.maxHealth;
    if (lost > 1e-4) {
      playerNotifyHealthDamage(this, lost);
    }
    if (onHealingStone && this.health < this.maxHealth) {
      this.health = Math.min(
        this.maxHealth,
        this.health + (this.maxHealth / HEALTH_REGEN_FULL_SEC) * dt * healMult
      );
    } else if (canNormalRegen && lost <= 1e-4) {
      this.health = Math.min(
        this.maxHealth,
        this.health + (this.maxHealth / HEALTH_REGEN_FULL_SEC) * dt
      );
    }

    /** Skip normal health-size lerp while the death shrink/fade owns the scale. */
    if (!this._died) {
      const sizeTarget = getPlayerHealthSizeMultTarget(this);
      const sizeBlend = 1 - Math.exp(-HEALTH_SIZE_LERP_RATE * dt);
      this._healthSizeMult += (sizeTarget - (this._healthSizeMult || 1)) * sizeBlend;
      if (Math.abs(this._healthSizeMult - sizeTarget) < 0.001) this._healthSizeMult = sizeTarget;
    }

    this._healthBarAlpha = getHealthBarAlpha(this);

    if (this.health <= 0 && !this._died) {
      this.health = 0;
      this._lavaDrainRemaining = 0;
      this._lavaDrainRate = 0;
      die();
    }
  }

  updateMushroomBushSpeedEnvelope(dt) {
    if (!this._mushroomBushEnvelopePhase) return 1;
    const targetKeep = this._mushroomBushEnvelopeKeep ?? MUSHROOM_BUSH_EDIBLE_DRAG_KEEP;
    let mult = this._mushroomBushSpeedMult ?? 1;
    if (this._mushroomBushEnvelopePhase === 'down') {
      const blend = 1 - Math.exp(-MUSHROOM_BUSH_EDIBLE_ENVELOPE_DOWN_RATE * dt);
      mult += (targetKeep - mult) * blend;
      this._mushroomBushSpeedMult = mult;
      if (Math.abs(mult - targetKeep) < 0.012) {
        this._mushroomBushSpeedMult = targetKeep;
        this._mushroomBushEnvelopePhase = 'up';
      }
    } else if (this._mushroomBushEnvelopePhase === 'up') {
      const blend = 1 - Math.exp(-MUSHROOM_BUSH_EDIBLE_ENVELOPE_UP_RATE * dt);
      mult += (1 - mult) * blend;
      this._mushroomBushSpeedMult = mult;
      if (mult >= 0.992) {
        this._mushroomBushSpeedMult = 1;
        this._mushroomBushEnvelopePhase = null;
      }
    }
    return this._mushroomBushSpeedMult ?? 1;
  }

  _mushroomBushEnvelopeSpeedCap() {
    if (!this._mushroomBushEnvelopePhase) return Infinity;
    const base = this._mushroomBushHitSpeedCap || TILE_SIZE * 3;
    return base * (this._mushroomBushSpeedMult ?? 1);
  }

  _applyMushroomBushEnvelopeSpeed(iceSliding) {
    if (!this._mushroomBushEnvelopePhase) return;
    const cap = this._mushroomBushEnvelopeSpeedCap();
    this.currentMoveSpeed = Math.min(this.currentMoveSpeed || 0, cap);
    if (iceSliding) {
      const vmag = Math.hypot(this.iceVx || 0, this.iceVy || 0);
      if (vmag > cap) {
        const s = cap / vmag;
        this.iceVx = (this.iceVx || 0) * s;
        this.iceVy = (this.iceVy || 0) * s;
      }
    } else {
      const vmag = Math.hypot(this.vx || 0, this.vy || 0);
      if (vmag > cap) {
        const s = cap / vmag;
        this.vx = (this.vx || 0) * s;
        this.vy = (this.vy || 0) * s;
      }
    }
  }

  triggerMushroomBushSpeedEnvelope(isDashing) {
    const isNewHit = !this._mushroomBushEnvelopePhase;
    const speedNow = Math.max(
      this.currentMoveSpeed || 0,
      Math.hypot(this.vx || 0, this.vy || 0),
      Math.hypot(this.iceVx || 0, this.iceVy || 0),
      isDashing ? this._dashPeakSpeed || 0 : 0,
      TILE_SIZE * 2
    );
    if (isNewHit && typeof grantFoodXp === 'function') grantFoodXp(this, 'mushroom_bush');
    this._mushroomBushHitSpeedCap = speedNow;
    this._mushroomBushEnvelopeKeep = MUSHROOM_BUSH_EDIBLE_DRAG_KEEP;
    this._mushroomBushEnvelopePhase = 'down';
    if (this._mushroomBushSpeedMult == null) this._mushroomBushSpeedMult = 1;
    this.updateMushroomBushSpeedEnvelope(1 / 60);
    const iceSliding = typeof playerIsIceSliding === 'function' && playerIsIceSliding(this, game.map);
    this._applyMushroomBushEnvelopeSpeed(iceSliding);
  }

  move(dt) {
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt * 60);

    const moveStartX = this.x;
    const moveStartY = this.y;

    const iceSliding = playerIsIceSliding(this, game.map);
    let foodDragKeep = 1;
    if (this._foodDragMult != null && this._foodDragMult < 1) {
      foodDragKeep = Math.min(foodDragKeep, this._foodDragMult);
      this._foodDragMult = null;
    }
    const mushroomKeep = this.updateMushroomBushSpeedEnvelope(dt);
    foodDragKeep = Math.min(foodDragKeep, mushroomKeep);
    this._applyMushroomBushEnvelopeSpeed(iceSliding);

    if (game.mouseLeftHeld && !iceSliding) this.dash();

    if (playerIsDashActive(this)) {
      this._dashElapsed += dt;
      if (this._dashElapsed >= DASH_DURATION_SEC) {
        this._dashPeakSpeed = 0;
        this._dashElapsed = 0;
        this._dashMoveBlend = 0;
        this._dashWaterRemaining = 0;
        this._dashRechargeUntilMs = performance.now() + DASH_WATER_COOLDOWN_SEC * 1000;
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
                this._riverCurrentHillBlocked = riverCurrentBlockedByHill(this, game.map, current, dt);
                if (!this._riverCurrentHillBlocked) {
                  vx += current.vx;
                  vy += current.vy;
                }
              }
            }
          }
          this.vx = vx;
          this.vy = vy;
          this._applyMushroomBushEnvelopeSpeed(false);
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
      this._applyMushroomBushEnvelopeSpeed(false);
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
      if (!isDashing) {
        if (applyPush && (current.vx !== 0 || current.vy !== 0)) {
          this._riverCurrentHillBlocked = riverCurrentBlockedByHill(this, game.map, current, dt);
          if (this._riverCurrentHillBlocked) applyPush = false;
        } else {
          this._riverCurrentHillBlocked = false;
        }
      }
      if (applyPush && !isDashing) {
        this.x += current.vx * dt;
        this.y += current.vy * dt;
      }
    } else {
      this._riverCurrentHillBlocked = false;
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
      if (!this._riverCurrentHillBlocked) {
        maxSpeed = applyRiverCurrentMoveSpeedBonus(maxSpeed, this, moveCurrent);
      }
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
      this._applyMushroomBushEnvelopeSpeed(true);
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
            this.currentMoveSpeed = Math.min(targetSpeed, residual, this._mushroomBushEnvelopeSpeedCap());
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
          this._applyMushroomBushEnvelopeSpeed(useIceSlide);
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
          const envCap = this._mushroomBushEnvelopeSpeedCap();
          this.currentMoveSpeed = Math.min(Math.max(this.currentMoveSpeed, residual), envCap);
        } else {
          this.currentMoveSpeed = 0;
        }
      }
    }

    let px = this.x;
    let py = this.y;
    if (!playerIsDragonTier(this.animal)) {
      const hillResolved = game.map.resolvePlayerHillCollision(
        px,
        py,
        this.angle,
        getPlayerHillResolveSpriteMeta(this),
        getPlayerHillCollisionOpts(this.animal)
      );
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
        this,
        iceSliding,
        dt,
        moveStartX,
        moveStartY
      );
      px = mushResolved.x;
      py = mushResolved.y;
    }
    if (!playerIgnoresHealingStoneCollision(this.animal)) {
      const stoneResolved = FoodSystem.resolvePlayerHealingStoneCollision(
        game.map,
        px,
        py,
        this,
        iceSliding,
        dt,
        moveStartX,
        moveStartY
      );
      px = stoneResolved.x;
      py = stoneResolved.y;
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

    // Health + thirst drain (no longer immortal)
    if (typeof FoodSystem !== 'undefined' && FoodSystem.processHealingStoneContactForPlayer) {
      FoodSystem.processHealingStoneContactForPlayer(game.map, this, performance.now(), dt);
    }
    this.updateWater(dt);
    this.updateHealth(dt);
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
    const visualTiles = getPlayerEffectiveVisualTileScale(this);
    const tileOnScreen = TILE_SIZE * camera.scale;
    const drawH = tileOnScreen * visualTiles;
    const drawW = drawH * (imgW / imgH);
    const scale = drawH / imgH;
    const innerRadius = computePlayerBodyRadiusScreenPx(
      this.animal,
      visualTiles,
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
    const deathAlpha = this._died && this._deathDrawAlpha != null ? this._deathDrawAlpha : 1;
    if (deathAlpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = deathAlpha;
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(sx, sy);
    ctx.rotate(this.angle);

    const contourColor = game.map
      ? game.map.getPlayerContourColor(this.x, this.y, this)
      : '#09992f';
    ctx.fillStyle = contourColor;
    ctx.beginPath();
    ctx.arc(contourCx, contourCy, outerRadius, 0, Math.PI * 2);
    ctx.arc(contourCx, contourCy, innerRadius, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    /** Deer (and similar skins): terrain-colored fill in the sprite–ring gap. */
    ctx.beginPath();
    ctx.arc(contourCx, contourCy, innerRadius, 0, Math.PI * 2);
    ctx.fill();

    const auraAlpha = this._healingStoneAuraAlpha != null ? this._healingStoneAuraAlpha : 0;
    if (auraAlpha > 0.001) {
      drawHealingStoneContactAuraRing(ctx, outerRadius, ringThickness, auraAlpha);
    }

    const sprite = PlayerSprite.getImage(this.animal);
    if (sprite) {
      ctx.drawImage(sprite, imgOffsetX, imgOffsetY, drawW, drawH);
    } else {
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, drawW / 2, drawH / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (auraAlpha > 0.001) {
      drawHealingStoneContactAuraMask(
        ctx,
        outerRadius,
        ringThickness,
        imgOffsetX,
        imgOffsetY,
        drawW,
        drawH,
        auraAlpha
      );
    }
    ctx.restore();

    if (!this._died && playerUsesWaterSystem(this) && this.water <= WATER_LOW_THRESHOLD) {
      const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
      const bodyRScreen =
        getPlayerBodyRadiusWorld(this.animal, getPlayerEffectiveVisualTileScale(this), imgH) *
        camera.scale;
      const ringScreen = computePlayerContourRingThicknessScreenPx(timeSec, camera.scale, this.animal);
      const dotR = Math.max(7, LOW_WATER_INDICATOR_RADIUS_PX * camera.scale);
      const dotY = sy + bodyRScreen + ringScreen + dotR + LOW_WATER_INDICATOR_BELOW_OFFSET_PX;
      ctx.fillStyle = LOW_WATER_INDICATOR_COLOR;
      ctx.beginPath();
      ctx.arc(sx, dotY, dotR, 0, Math.PI * 2);
      ctx.fill();
    }

    drawPlayerHealthBar(ctx, this, camera, timeSec);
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

function hudBumpXpTarget(toFill) {
  const ch = game.hud.xpFill;
  if (toFill <= ch.value + 1e-6) return;
  ch.from = ch.value;
  ch.target = toFill;
  ch.startMs = performance.now();
  ch._animMs = HUD_FILL_ANIM_MS;
}

function hudUpdateXpDisplay(nowMs) {
  const ch = game.hud.xpFill;
  const xpTarget = getXpBarFillRatioForPlayer(game.player);
  if (xpTarget > ch.target + 1e-6) {
    hudBumpXpTarget(xpTarget);
  }
  if (ch.startMs != null) {
    return hudAnimateChannel(ch, ch.target, nowMs, ch._animMs || HUD_FILL_ANIM_MS);
  }
  ch.value = xpTarget;
  ch.target = xpTarget;
  ch.from = xpTarget;
  return xpTarget;
}

function applyPlayerXp(player, xp) {
  if (!player || !Number.isFinite(xp)) return;
  const oldXp = player.xp;
  const oldAnimal = player.animal;
  const nextXp = Math.max(0, xp);
  player.xp = nextXp;
  player.updateFromAnimal();
  checkPendingUpgrade();
  const oldFill = getXpBarFillRatio(oldXp, oldAnimal);
  const newFill = getXpBarFillRatio(player.xp, player.animal);
  if (Math.abs(newFill - oldFill) < 1e-6) return;
  if (newFill < oldFill - 1e-6) {
    const ch = game.hud.xpFill;
    ch.value = newFill;
    ch.from = newFill;
    ch.target = newFill;
    ch.startMs = null;
    ch._animMs = null;
    return;
  }
  hudBumpXpTarget(newFill);
}

function grantPlayerXp(player, amount) {
  if (!player || !amount || amount <= 0) return;
  applyPlayerXp(player, player.xp + amount);
}

/** Fractional XP drip (healing stones) — updates bar smoothly without integer chunk grants. */
function grantPlayerXpContinuous(player, delta) {
  if (!player || !(delta > 0)) return;
  const prevXp = player.xp;
  const prevTier = getTier(prevXp);
  player.xp += delta;
  const nextTier = getTier(player.xp);
  if (nextTier !== prevTier || Math.floor(player.xp) !== Math.floor(prevXp)) {
    player.updateFromAnimal();
    checkPendingUpgrade();
  }
}

function hudFollowXpContinuous(nowMs) {
  const ch = game.hud.xpFill;
  const xpTarget = getXpBarFillRatioForPlayer(game.player);
  ch.startMs = null;
  ch._animMs = null;
  ch.target = xpTarget;
  const prevMs = ch._healingStoneXpHudMs != null ? ch._healingStoneXpHudMs : nowMs;
  const dt = Math.min(0.05, (nowMs - prevMs) / 1000);
  ch._healingStoneXpHudMs = nowMs;
  if (dt > 0) {
    const blend = 1 - Math.exp(-14 * dt);
    ch.value += (xpTarget - ch.value) * blend;
  }
  if (Math.abs(ch.value - xpTarget) < 1e-5) ch.value = xpTarget;
  ch.from = ch.value;
  return ch.value;
}

function getUpgradeChoices(forTier) {
  const xpTier = getTier(game.player.xp);
  const nextTier =
    forTier != null ? forTier : Math.max(getAnimalTier(game.player.animal) + 1, xpTier);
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
  if (!drawPlayer) return;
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

function getPlayerHillResolveSpriteMeta(player) {
  return {
    imgW: PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH,
    imgH: PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT,
    animal: player.animal,
    xp: player.xp,
    visualTileScale: getPlayerEffectiveVisualTileScale(player),
    cameraScale: game.camera && game.camera.scale
  };
}

/**
 * True when a river-current step cannot move the player (still against a hill).
 * Avoids current-vs-collision fighting that jitters the camera.
 */
function riverCurrentBlockedByHill(player, map, current, dt) {
  if (!player || !map || !current) return false;
  if (playerIsDragonTier(player.animal)) return false;
  const stepX = current.vx * dt;
  const stepY = current.vy * dt;
  const stepMag2 = stepX * stepX + stepY * stepY;
  if (stepMag2 < 1e-6) return false;
  const resolved = map.resolvePlayerHillCollision(
    player.x + stepX,
    player.y + stepY,
    player.angle,
    getPlayerHillResolveSpriteMeta(player),
    getPlayerHillCollisionOpts(player.animal)
  );
  const netX = resolved.x - player.x;
  const netY = resolved.y - player.y;
  const progress = (netX * stepX + netY * stepY) / stepMag2;
  const blockedMin = player._riverCurrentHillBlocked ? 0.4 : 0.18;
  return progress < blockedMin;
}

function playerIgnoresMushroomBushCollision(animal) {
  return animal === 'black_dragon';
}

function playerIgnoresHealingStoneCollision(animal) {
  return playerIsDragonTier(animal);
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

  let mul = 1;

  if (player.biome === 'ocean') {
    if (playerIsCrabOrTurtle(player)) {
      mul = 1;
    } else {
      mul = inWater || inMud ? 1 : 0.42;
    }
  } else if (WATER_MUD_FAST_LAND_ANIMALS.has(animal)) {
    mul = inLava ? 0.42 : 1;
  } else if (WATER_FAST_LAND_ANIMALS.has(animal) && MUD_FAST_LAND_ANIMALS.has(animal)) {
    mul = inLava ? 0.42 : 1;
  } else if (WATER_FAST_LAND_ANIMALS.has(animal)) {
    if (inLava) mul = 0.42;
    else if (inWater) mul = 1;
    else if (inMud && !playerIgnoresMudSlowdown(player, map)) mul = 0.42;
    else mul = 1;
  } else if (MUD_FAST_LAND_ANIMALS.has(animal)) {
    if (inMud) mul = 1;
    else if (inLava || inWater) mul = 0.42;
    else mul = 1;
  } else if (inRiver) {
    mul = 0.65;
  } else if (inLava || inWater || inWaterSpot) {
    mul = 0.42;
  } else if (inMud && !playerIgnoresMudSlowdown(player, map)) {
    mul = 0.42;
  }

  if (playerIsLowWaterSlowed(player)) mul = Math.min(mul, 0.42);
  return mul;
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

function isUpgradeTeleportBiomeOk(map, x, y, biome, fromBiome) {
  const minLandY = getMinLandYBelowArctic(map);
  if (biome === 'ocean') {
    return map.getBaseBiome(x, y) === BIOMES.OCEAN && y >= minLandY;
  }
  if (biome === 'arctic') {
    const minTiles =
      fromBiome === 'ocean' ? MIN_ARCTIC_TILES_FROM_OCEAN : MIN_ARCTIC_TILES_FROM_LAND;
    const maxY = getMaxArcticInternalY(map, minTiles);
    return y >= TILE_SIZE * 0.5 && y <= maxY;
  }
  if (map.getBaseBiome(x, y) === BIOMES.OCEAN) return false;
  if (fromBiome === 'arctic' && y < minLandY) return false;
  return true;
}

function playerUpgradeCenterBlockedByHill(map, x, y, animal) {
  if (playerClimbsTerrain(animal) || playerIsDragonTier(animal)) return false;
  if (CLIMB_HILL_ONLY_ANIMALS.has(animal)) {
    return map.isPointOnHillOrRock(x, y, false);
  }
  return map.isPointOnHillOrRock(x, y, true);
}

/** After biome teleport, slide further along the travel line until past blocking hills. */
function resolveUpgradeTeleportPastHills(player, fromX, fromY, targetBiome, fromBiome) {
  const map = game.map;
  if (!map || playerClimbsTerrain(player.animal) || playerIsDragonTier(player.animal)) return;

  const hillOpts = getPlayerHillCollisionOpts(player.animal);
  const spriteMeta = {
    animal: player.animal,
    xp: player.xp,
    visualTileScale: getPlayerEffectiveVisualTileScale(player)
  };

  const tx = player.x;
  const ty = player.y;
  let dx = tx - fromX;
  let dy = ty - fromY;
  let dist = Math.hypot(dx, dy);
  /** Same-spot upgrade: do not invent a slide direction or move the player. */
  if (dist < TILE_SIZE * 0.25) return;

  const ux = dx / dist;
  const uy = dy / dist;
  const step = TILE_SIZE * 0.35;
  const maxDist = dist + TILE_SIZE * 28;
  const pad = player.size || TILE_SIZE * 0.5;

  for (let d = dist; d <= maxDist; d += step) {
    let x = fromX + ux * d;
    let y = fromY + uy * d;
    x = Math.max(pad, Math.min(map.width - pad, x));
    y = Math.max(pad, Math.min(map.height - pad, y));
    if (!isUpgradeTeleportBiomeOk(map, x, y, targetBiome, fromBiome)) continue;
    if (playerUpgradeCenterBlockedByHill(map, x, y, player.animal)) continue;
    const resolved = map.resolvePlayerHillCollision(x, y, player.angle, spriteMeta, hillOpts);
    if (playerUpgradeCenterBlockedByHill(map, resolved.x, resolved.y, player.animal)) continue;
    if (!isUpgradeTeleportBiomeOk(map, resolved.x, resolved.y, targetBiome, fromBiome)) continue;
    player.x = resolved.x;
    player.y = resolved.y;
    return;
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

function showUpgradeUI(targetTier, opts) {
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
    deathRespawn: !!(opts && opts.deathRespawn),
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
  return xpTier;
}

function checkPendingUpgrade() {
  if (!game.player || !game.map) return;
  if (isDeathSpectating()) return;
  const tier = getPendingUpgradeTier();
  if (tier == null) return;
  if (game.upgradeUI?.active) {
    if (game.upgradeUI.deathRespawn) return;
    if (game.upgradeUI.targetTier !== tier) showUpgradeUI(tier);
    return;
  }
  showUpgradeUI(tier);
}

function updateDeathSpectate(nowMs, dt) {
  if (!isDeathSpectating()) return;
  updateDeathShrink(nowMs);
  updateDeathCameraRoam(dt);
  const d = game.death;
  if (!d.upgradeShown && nowMs - d.diedAtMs >= DEATH_UPGRADE_DELAY_MS) {
    d.upgradeShown = true;
    const tier = Math.max(1, getTier(game.player.xp));
    showUpgradeUI(tier, { deathRespawn: true });
  }
}

function updateDeathShrink(nowMs) {
  const d = game.death;
  const player = game.player;
  if (!d || !player) return;
  if (d.shrinkDone) {
    player._healthSizeMult = 0;
    player._deathDrawAlpha = 0;
    return;
  }

  const from =
    d.shrinkFromMult != null
      ? d.shrinkFromMult
      : player._healthSizeMult || HEALTH_SIZE_MIN_MULT;
  const elapsed = nowMs - d.diedAtMs;

  if (elapsed < DEATH_SHRINK_MS) {
    const t = Math.max(0, Math.min(1, elapsed / DEATH_SHRINK_MS));
    player._healthSizeMult = from + (DEATH_SHRINK_END_MULT * from - from) * t;
    player._deathDrawAlpha = 1;
    return;
  }

  const fadeElapsed = elapsed - DEATH_SHRINK_MS;
  player._healthSizeMult = from * DEATH_SHRINK_END_MULT;
  if (fadeElapsed >= DEATH_DISAPPEAR_MS) {
    player._deathDrawAlpha = 0;
    player._healthSizeMult = 0;
    d.shrinkDone = true;
    return;
  }
  /** Linear vanish over a few ms after the size drop. */
  player._deathDrawAlpha = 1 - fadeElapsed / DEATH_DISAPPEAR_MS;
}

function deathPlayerStillVisible() {
  const d = game.death;
  if (!d || !game.player || d.shrinkDone) return false;
  const alpha = game.player._deathDrawAlpha;
  if (alpha != null && alpha <= 0.01) return false;
  return (game.player._healthSizeMult || 0) > 0.01;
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
  const prompt = ui.deathRespawn
    ? 'Choose an animal: (auto in ' + ui.secondsLeft + 's)'
    : 'Choose an upgrade: (auto in ' + ui.secondsLeft + 's)';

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

function setHudBarsVisible(visible) {
  const hud = document.getElementById('hud-bottom');
  if (hud) hud.classList.toggle('hud-hidden', !visible);
}

function isDeathSpectating() {
  return !!(game.death && game.death.active);
}

function startDeathCameraRoam() {
  const d = game.death;
  if (!d) return;
  d.camAng = Math.random() * Math.PI * 2;
  d.camTargetAng = d.camAng;
  d.camSpeed = 0;
  d.camTargetSpeed = TILE_SIZE * DEATH_CAMERA_SPEED_TILES;
  d.camVx = 0;
  d.camVy = 0;
}

function shortestAngleDelta(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function updateDeathCameraRoam(dt) {
  const d = game.death;
  if (!d || !game.map) return;

  const speedBlend = 1 - Math.exp(-DEATH_CAMERA_SPEED_EASE * dt);
  d.camSpeed += (d.camTargetSpeed - d.camSpeed) * speedBlend;

  let angDelta = shortestAngleDelta(d.camAng, d.camTargetAng);
  const maxTurn = DEATH_CAMERA_TURN_RATE * dt;
  if (Math.abs(angDelta) <= maxTurn) {
    d.camAng = d.camTargetAng;
  } else {
    d.camAng += Math.sign(angDelta) * maxTurn;
  }

  d.camVx = Math.cos(d.camAng) * d.camSpeed;
  d.camVy = Math.sin(d.camAng) * d.camSpeed;

  let x = game.camera.x + d.camVx * dt;
  let y = game.camera.y + d.camVy * dt;
  const pad = TILE_SIZE * 2;
  const minX = pad;
  const maxX = game.map.width - pad;
  const minY = pad;
  const maxY = game.map.height - pad;

  let bounced = false;
  if (x < minX) {
    x = minX;
    bounced = true;
  } else if (x > maxX) {
    x = maxX;
    bounced = true;
  }
  if (y < minY) {
    y = minY;
    bounced = true;
  } else if (y > maxY) {
    y = maxY;
    bounced = true;
  }

  if (bounced) {
    /** Reflect heading smoothly toward the interior instead of snapping. */
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    d.camTargetAng = Math.atan2(cy - y, cx - x) + (Math.random() - 0.5) * 0.7;
    d.camSpeed *= 0.55;
  }

  game.camera.x = x;
  game.camera.y = y;
  game.camera.posLerp = null;
}

function pickRandomSpawnInBiome(map, biome, animal) {
  if (!map) return { x: MAP_CONFIG.width / 2, y: MAP_CONFIG.height / 2 };
  const pad = TILE_SIZE * 2;
  const minLandY = getMinLandYBelowArctic(map);
  const leftOceanMaxX = (MAP_CONFIG.oceanLeftEnd - MIN_OCEAN_TILES_FROM_LAND - 0.5) * TILE_SIZE;
  const rightOceanMinX = (MAP_CONFIG.oceanRightStart + MIN_OCEAN_TILES_FROM_LAND - 0.5) * TILE_SIZE;
  const landMinX = (MAP_CONFIG.oceanLeftEnd + MIN_LAND_TILES_FROM_OCEAN - 0.5) * TILE_SIZE;
  const landMaxX = (MAP_CONFIG.oceanRightStart - MIN_LAND_TILES_FROM_OCEAN - 0.5) * TILE_SIZE;
  const arcticMaxY = getMaxArcticInternalY(map, MIN_ARCTIC_TILES_FROM_LAND);

  for (let i = 0; i < 100; i++) {
    let x;
    let y;
    if (biome === 'ocean') {
      if (Math.random() < 0.5) {
        x = pad + Math.random() * Math.max(TILE_SIZE, leftOceanMaxX - pad);
      } else {
        x = rightOceanMinX + Math.random() * Math.max(TILE_SIZE, map.width - pad - rightOceanMinX);
      }
      y = minLandY + Math.random() * Math.max(TILE_SIZE, map.height - pad - minLandY);
    } else if (biome === 'arctic') {
      x = pad + Math.random() * (map.width - pad * 2);
      y = pad + Math.random() * Math.max(TILE_SIZE, arcticMaxY - pad);
    } else {
      x = landMinX + Math.random() * Math.max(TILE_SIZE, landMaxX - landMinX);
      y = minLandY + Math.random() * Math.max(TILE_SIZE, map.height - pad - minLandY);
    }
    x = Math.max(pad, Math.min(map.width - pad, x));
    y = Math.max(pad, Math.min(map.height - pad, y));
    if (typeof map.isLava === 'function' && map.isLava(x, y)) continue;
    if (biome === 'ocean' && map.getBaseBiome(x, y) !== BIOMES.OCEAN) continue;
    if (biome === 'arctic' && !map.isArctic(x, y)) continue;
    if (biome === 'land') {
      if (map.getBaseBiome(x, y) === BIOMES.OCEAN) continue;
      if (map.isArctic(x, y)) continue;
    }
    if (
      animal &&
      typeof playerUpgradeCenterBlockedByHill === 'function' &&
      playerUpgradeCenterBlockedByHill(map, x, y, animal)
    ) {
      continue;
    }
    return { x, y };
  }

  if (biome === 'ocean') {
    return { x: getClosestOceanX(map.width / 2), y: Math.max(minLandY, map.height * 0.55) };
  }
  if (biome === 'arctic') {
    return { x: map.width / 2, y: Math.max(pad, arcticMaxY * 0.5) };
  }
  return { x: map.width / 2, y: Math.max(minLandY, map.height * 0.55) };
}

function syncHudBarsToPlayer(player) {
  if (!player) return;
  player.water = 100;
  player._waterDepletionPaused = false;
  hudSetWaterDisplayInstant(game.hud.water, 100);
  const xpFill = getXpBarFillRatioForPlayer(player);
  game.hud.xpFill.value = xpFill;
  game.hud.xpFill.from = xpFill;
  game.hud.xpFill.target = xpFill;
  game.hud.xpFill.startMs = null;
  game.hud.xpFill._animMs = null;
  player.maxHealth = getPlayerMaxHealthTarget(player);
  player.health = player.maxHealth;
  player._healthSizeMult = 1;
  player._healthBarShown = false;
  player._healthBarAlpha = 0;
  player._healthHud = { value: 1, from: 1, target: 1, startMs: null };
}

function die() {
  if (!game.player || game.player._died) return;
  if (isDeathSpectating()) return;

  const player = game.player;
  player._died = true;
  player.health = 0;
  player._lavaDrainRemaining = 0;
  player._lavaDrainRate = 0;
  player._healthBarShown = false;
  player._healthBarAlpha = 0;
  player._deathDrawAlpha = 1;

  const keptXp = Math.max(0, player.xp * DEATH_XP_KEEP_FRAC);
  player.xp = keptXp;

  hideUpgradeUI();
  setHudBarsVisible(false);
  game.camera.posLerp = null;
  game.camera.povLerp = null;

  const now = performance.now();
  game.death = {
    active: true,
    diedAtMs: now,
    upgradeShown: false,
    shrinkFromMult:
      player._healthSizeMult != null ? player._healthSizeMult : HEALTH_SIZE_MIN_MULT,
    shrinkDone: false,
    camAng: 0,
    camTargetAng: 0,
    camSpeed: 0,
    camTargetSpeed: 0,
    camVx: 0,
    camVy: 0
  };
  startDeathCameraRoam();
}

function respawnFromDeathChoice(choice) {
  if (!choice || !game.player || !game.map) return;
  const keptXp = game.player.xp;
  const fromX = game.camera.x;
  const fromY = game.camera.y;

  hideUpgradeUI();
  game.death = null;
  setHudBarsVisible(true);

  game.player = new Player();
  game.player.xp = keptXp;
  game.player.animal = choice.name;
  game.player.biome = choice.biome;
  const spawn = pickRandomSpawnInBiome(game.map, choice.biome, choice.name);
  game.player.x = spawn.x;
  game.player.y = spawn.y;
  game.player.updateFromAnimal();
  game.player.snapVisualToTarget();
  syncHudBarsToPlayer(game.player);
  PlayerSprite.setAnimal(choice.name);
  if (typeof FoodSystem !== 'undefined' && FoodSystem.resolveUpgradeNonEdibleOverlaps) {
    FoodSystem.resolveUpgradeNonEdibleOverlaps(game.map, game.player);
  }

  const movedDist = Math.hypot(game.player.x - fromX, game.player.y - fromY);
  const dur = Math.min(
    1100,
    Math.max(
      typeof CAMERA_POS_LERP_MS !== 'undefined' ? CAMERA_POS_LERP_MS : 480,
      movedDist * 0.1
    )
  );
  startCameraPositionLerp(fromX, fromY, game.player.x, game.player.y, dur);
  startCameraPovLerp(game.player);
  game.cameraScaleInitialized = true;
  checkPendingUpgrade();
}

function respawn() {
  hideUpgradeUI();
  game.death = null;
  setHudBarsVisible(true);
  const prevXp = game.player ? game.player.xp : 0;
  game.player = new Player();
  game.player.xp = prevXp;
  syncPlayerAnimalToTier(game.player);
  syncHudBarsToPlayer(game.player);
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
  game.camera.posLerp = null;
}

function doUpgrade(choice) {
  if (!choice || !game.player) return;
  if (game.upgradeUI?.deathRespawn || isDeathSpectating()) {
    respawnFromDeathChoice(choice);
    return;
  }
  hideUpgradeUI();
  const prevBiome = game.player.biome;
  const fromX = game.player.x;
  const fromY = game.player.y;
  const fromAngle = game.player.angle;
  game.player.animal = choice.name;
  game.player.biome = choice.biome;
  if (choice.biome !== prevBiome) {
    if (choice.biome === 'ocean') {
      repositionPlayerToClosestOcean(game.player, prevBiome);
    } else if (choice.biome === 'land') {
      repositionPlayerToClosestLand(game.player, prevBiome);
    } else if (choice.biome === 'arctic') {
      repositionPlayerToClosestArctic(game.player, prevBiome);
    }
    resolveUpgradeTeleportPastHills(game.player, fromX, fromY, choice.biome, prevBiome);
  }
  game.player.angle = fromAngle;
  game.player.updateFromAnimal();
  fillPlayerWaterInstant();
  /** Keep current visual size and ease toward the new animal — no instant snap. */
  PlayerSprite.setAnimal(choice.name);
  if (typeof FoodSystem !== 'undefined' && FoodSystem.resolveUpgradeNonEdibleOverlaps) {
    FoodSystem.resolveUpgradeNonEdibleOverlaps(game.map, game.player);
  }
  game.player.x = choice.biome === prevBiome ? fromX : game.player.x;
  game.player.y = choice.biome === prevBiome ? fromY : game.player.y;
  game.player.angle = fromAngle;
  const movedDist = Math.hypot(game.player.x - fromX, game.player.y - fromY);
  if (movedDist >= TILE_SIZE * 0.5) {
    const dur = Math.min(
      900,
      Math.max(
        typeof CAMERA_POS_LERP_MS !== 'undefined' ? CAMERA_POS_LERP_MS : 480,
        movedDist * 0.12
      )
    );
    startCameraPositionLerp(fromX, fromY, game.player.x, game.player.y, dur);
  } else {
    game.camera.x = game.player.x;
    game.camera.y = game.player.y;
    game.camera.posLerp = null;
  }
  startCameraPovLerp(game.player);
  game.cameraScaleInitialized = true;
  const xpFill = getXpBarFillRatioForPlayer(game.player);
  game.hud.xpFill.value = xpFill;
  game.hud.xpFill.from = xpFill;
  game.hud.xpFill.target = xpFill;
  game.hud.xpFill.startMs = null;
  game.hud.xpFill._animMs = null;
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
  if (isDeathSpectating() || game.player._died) return;

  const now = nowMs != null ? nowMs : performance.now();
  const waterTarget = Math.max(0, Math.min(100, game.player.water));
  const lavaHud = isBlackDragonTier(game.player.xp);

  const lowWater = !lavaHud && waterTarget <= WATER_LOW_THRESHOLD;
  if (waterBarEl) {
    waterBarEl.classList.toggle('hud-bar-lava', lavaHud);
    waterBarEl.classList.toggle('hud-bar-low-water', lowWater);
  }
  if (waterLabelEl) {
    if (lavaHud) waterLabelEl.textContent = 'LAVA';
    else if (lowWater) waterLabelEl.textContent = 'Low Water';
    else waterLabelEl.textContent = 'WATER';
  }

  let waterPct;
  const waterCh = game.hud.water;
  if (waterCh._dashWaterAnim && waterCh.startMs != null) {
    waterPct = hudAnimateChannel(waterCh, waterCh.target, now, waterCh._animMs);
  } else if (waterCh._waterDropHudAnim && waterCh.startMs != null) {
    waterPct = hudAnimateChannel(waterCh, waterCh.target, now, waterCh._animMs);
  } else if (waterCh._spitWaterHudAnim && waterCh.startMs != null) {
    waterPct = hudAnimateChannel(waterCh, waterCh.target, now, waterCh._animMs);
  } else if (playerUsesOceanSmoothWaterHud(game.player, game.map)) {
    hudSetWaterDisplayInstant(game.hud.water, waterTarget);
    waterPct = waterTarget;
  } else if (playerIsOnHealingStone(game.player) && waterTarget >= 100) {
    hudSetWaterDisplayInstant(game.hud.water, 100);
    waterPct = 100;
  } else if (game.player._healingStoneWaterRefillActive) {
    waterPct = hudUpdateWaterDisplay(game.hud.water, waterTarget, now);
  } else {
    waterPct = hudUpdateWaterDisplay(game.hud.water, waterTarget, now);
  }
  const xpPct = game.player._healingStoneXpActive
    ? hudFollowXpContinuous(now)
    : hudUpdateXpDisplay(now);

  waterFillEl.style.width = waterPct + '%';
  xpFillEl.style.width = xpPct * 100 + '%';

  const xp = game.player.xp;
  if (lavaHud) {
    xpLabelEl.textContent =
      formatHudXp(xp) + ' xp (' + formatHudXp(BLACK_DRAGON_NEXT_XP) + ' xp Next Animal)';
  } else {
    const nextXp = getNextTierXpThresholdForPlayer(game.player);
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
    if (isDeathSpectating()) {
      updateDeathSpectate(nowMs, dt);
      if (!game.cameraScaleInitialized) {
        game.camera.scale = getDefaultScale();
        game.cameraScaleInitialized = true;
      } else {
        updateCameraPovLerp(nowMs);
      }
      const foodViewBounds = FoodSystem.getViewBounds(game.camera, canvas.width, canvas.height);
      const foodPovBounds = FoodSystem.getCameraViewBounds(game.camera, canvas.width, canvas.height);
      FoodSystem.update(game.map, nowMs, foodViewBounds, timeSec, foodPovBounds, null);
    } else {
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
      if (!chatOpen && game.keys['KeyS'] && game.player) {
        if (nowMs - game.lastSpitWaterMs >= SPIT_WATER_COOLDOWN_MS) {
          game.lastSpitWaterMs = nowMs;
          tryPlayerSpitWater(game.player);
        }
      }
      game.player.updateVisualGrowth(dt);
      game.player.move(dt);
      if (game.player.getTier() <= LOW_TIER_PASSIVE_XP_MAX_TIER) {
        if (nowMs - game.lastLowTierPassiveXpMs >= LOW_TIER_PASSIVE_XP_INTERVAL_MS) {
          game.lastLowTierPassiveXpMs = nowMs;
          grantPlayerXp(game.player, 1);
        }
      } else {
        game.lastLowTierPassiveXpMs = nowMs;
      }
      if (game.camera.posLerp) {
        updateCameraPositionLerp(nowMs);
      } else {
        game.camera.x = game.player.x;
        game.camera.y = game.player.y;
      }
      if (!game.cameraScaleInitialized) {
        game.camera.scale = getDefaultScale();
        game.cameraScaleInitialized = true;
      } else {
        updateCameraPovLerp(nowMs);
      }
      const foodViewBounds = FoodSystem.getViewBounds(game.camera, canvas.width, canvas.height);
      const foodPovBounds = FoodSystem.getCameraViewBounds(game.camera, canvas.width, canvas.height);
      FoodSystem.update(game.map, nowMs, foodViewBounds, timeSec, foodPovBounds, game.player);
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
      if (!game.camera.posLerp) {
        game.camera.x = game.player.x;
        game.camera.y = game.player.y;
      }
      checkPendingUpgrade();
    }
  } catch (err) {
    console.error('Game tick error:', err);
  }

  const renderCamera = getRenderCamera(game.camera);
  const playerTier = isDeathSpectating()
    ? getTier(game.player.xp)
    : game.player.getTier();
  const terrainFromCache = useTerrainCache &&
    LayerRenderer.blitTerrain(ctx, game.map, renderCamera, timeSec);

  if (!terrainFromCache) {
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  try {
    const spectating = isDeathSpectating();
    const showCorpse = spectating && deathPlayerStillVisible();
    const hidePlayer = (game.player && game.player._died && !showCorpse) || (spectating && !showCorpse);
    const drawPlayer = hidePlayer ? null : (c) => game.player.draw(c, renderCamera, timeSec);
    const drawOnTop = !hidePlayer && playerDrawsOnTopLayer(game.player.animal);
    const climbMode = hidePlayer ? null : getTerrainClimbMode(game.player.animal);
    const climberOverlayFinish = game.map.draw(ctx, renderCamera, timeSec, timeSec, {
      layerPhase: terrainFromCache ? 'world' : 'all',
      drawPlayerBelowHills: !drawOnTop && !climbMode ? drawPlayer : null,
      terrainClimbMode: climbMode,
      playerTier
    });
    if (climbMode) {
      if (typeof FoodSystem !== 'undefined') {
        FoodSystem.drawTreeFruit(ctx, game.map, renderCamera, timeSec, game.player.getTier());
      }
      drawPlayerSafe(ctx, drawPlayer);
      if (typeof climberOverlayFinish === 'function') {
        climberOverlayFinish(ctx);
      }
    }
    game.map.drawBerryBushesLayer(ctx, renderCamera, timeSec);
    if (typeof FoodSystem !== 'undefined') {
      FoodSystem.drawMushroomBushesAboveBerryLayer(ctx, game.map, renderCamera, timeSec, game.player.getTier());
      const stoneVb = FoodSystem.getViewBounds(renderCamera, canvas.width, canvas.height);
      FoodSystem.drawHealingStones(
        ctx,
        game.map,
        renderCamera,
        timeSec,
        stoneVb.left,
        stoneVb.top,
        stoneVb.right,
        stoneVb.bottom
      );
      if (!climbMode) {
        FoodSystem.drawTreeFruit(ctx, game.map, renderCamera, timeSec, game.player.getTier());
      }
    }
    if (drawOnTop) {
      drawPlayerSafe(ctx, drawPlayer);
    }
    if (typeof FoodSystem !== 'undefined' && FoodSystem.drawInFlightFoodItems) {
      const spitVb = FoodSystem.getViewBounds(renderCamera, canvas.width, canvas.height);
      FoodSystem.drawInFlightFoodItems(
        ctx,
        game.map,
        renderCamera,
        timeSec,
        spitVb.left,
        spitVb.top,
        spitVb.right,
        spitVb.bottom,
        game.player.getTier(),
        (f) => f.playerSpit
      );
    }
    // Floating message above player (e.g. /pos result) - 5s duration, fades in last 2s
    if (game.floatingMessage && performance.now() < game.floatingMessage.until) {
      const msg = game.floatingMessage;
      const now = performance.now();
      const timeLeft = msg.until - now;
      const fadeDuration = 2000;
      const opacity = timeLeft < fadeDuration ? Math.max(0, timeLeft / fadeDuration) : 1;
      const offsetAbove = 80;
      const sx = (game.player.x - renderCamera.x) * renderCamera.scale + canvas.width / 2;
      const sy = (game.player.y - renderCamera.y) * renderCamera.scale + canvas.height / 2 - offsetAbove;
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
      const center = isDeathSpectating()
        ? { x: game.camera.x, y: game.camera.y }
        : game.player.getCenter();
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
window.grantPlayerXpContinuous = grantPlayerXpContinuous;
window.checkPendingUpgrade = checkPendingUpgrade;
