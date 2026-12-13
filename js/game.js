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

document.addEventListener(
  'contextmenu',
  e => {
    e.preventDefault();
    e.stopPropagation();
  },
  true
);
document.addEventListener(
  'auxclick',
  e => {
    if (e.button === 2) e.preventDefault();
  },
  true
);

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
/** Ability square from 1024×573 reference: left 16, top 502, 50×49 (bottom 22). */
const HUD_ABILITY_LEFT_RATIO = 16 / 1024;
const HUD_ABILITY_BOTTOM_RATIO = 22 / 573;
const HUD_ABILITY_WIDTH_RATIO = 50 / 1024;
const HUD_ABILITY_HEIGHT_RATIO = 49 / 573;
const HUD_DIVE_SIZE_DIVISOR = 1.5;
const HUD_DIVE_GAP_PX = 6;
if (minimapCanvas && TEMP_DISABLE_MINIMAP) {
  minimapCanvas.style.display = 'none';
} else if (minimapCanvas) {
  minimapCanvas.style.display = '';
}

// Resize canvas to fill window (ensure minimum size to prevent blank 0x0 canvas)
function layoutHudBars() {
  const waterBar = document.getElementById('water-bar');
  const xpBar = document.getElementById('xp-bar');
  const abilitySlot = document.getElementById('ability-slot');
  if (!waterBar || !xpBar) return;
  const w = canvas.clientWidth || canvas.width;
  const h = canvas.clientHeight || canvas.height;
  const barH = h * HUD_BAR_HEIGHT_RATIO;
  waterBar.style.height = barH + 'px';
  xpBar.style.height = barH + 'px';
  waterBar.style.width = w * HUD_WATER_BAR_WIDTH_RATIO + 'px';
  xpBar.style.width = w * HUD_XP_BAR_WIDTH_RATIO + 'px';
  if (abilitySlot) {
    layoutAbilityAndDiveSlots(w, h, hudLayoutPlayer());
  }
}

function playerUsesConditionalAbilityHud(animal) {
  if (animal === 'gorilla') return true;
  if (animal === 'crab' || animal === 'turtle') return true;
  return playerUsesIceSlideBoostAbility(animal);
}

function playerAbilityContextReady(player, map) {
  if (!player || !map) return true;
  if (playerUsesSquidInkAbility(player.animal)) {
    if (!playerSquidInkWindowActive(player, performance.now())) return false;
    return playerIsInDiveWater(player, map);
  }
  if (player.animal === 'gorilla') return playerGorillaCanThrow(map, player);
  if (playerIsCrabOrTurtle(player)) return playerCrabOrTurtleShellEligible(map, player);
  if (playerUsesIceSlideBoostAbility(player.animal)) return playerIsIceSliding(player, map);
  if (playerUsesDigHoleAbility(player.animal)) return playerCanDigHole(map, player);
  if (playerUsesFoxPullAbility(player.animal)) return entityIsHiddenInHoleOrWhirlpool(player);
  return true;
}

function playerAbilityHudEligible(player, map) {
  return playerAbilityContextReady(player, map);
}

/** Dim ability HUD when poisoned, climate-blocked, or missing context (ice, trees, etc.). */
function playerAbilityHudDimmed(player, map, nowMs) {
  if (!player || !map) return false;
  const now = nowMs != null ? nowMs : performance.now();
  if (playerIsPoisoned(player, now)) return true;
  if (playerCcBlocksAbilityAndDive(player, now)) return true;
  if (
    playerUsesSquidInkAbility(player.animal) &&
    (!playerSquidInkWindowActive(player, now) ||
      !map ||
      !playerIsInDiveWater(player, map))
  ) {
    return true;
  }
  if (!playerAbilityContextReady(player, map)) return true;
  return false;
}

function playerShowsAbilitySlot(player) {
  if (!player || typeof getAnimalTier !== 'function') return false;
  return getAnimalTier(player.animal) > 1;
}

function playerShowsDiveHudSlot(player, map) {
  if (!player || !map || player._died) return false;
  return playerIsInDiveWater(player, map);
}

/** When both HUD slots show: true = dive uses the large bottom slot (ability uses the small top slot). */
function playerConditionalHudDivePrimary(map, player) {
  if (!map || !player || !playerIsInDiveWater(player, map)) return false;
  if (playerUsesConditionalAbilityHud(player.animal)) {
    return !playerAbilityHudEligible(player, map);
  }
  return false;
}

function playerGorillaCanThrow(map, player) {
  if (!map || !player || player.animal !== 'gorilla') return false;
  if (
    playerClimbsTerrain(player.animal) &&
    map.isPointOnHillOrRock(player.x, player.y, playerClimbsRocks(player.animal))
  ) {
    return true;
  }
  if (typeof FoodSystem !== 'undefined' && FoodSystem.playerNearAnyFruitTree) {
    return FoodSystem.playerNearAnyFruitTree(map, player.x, player.y);
  }
  return false;
}

function hudLayoutPlayer() {
  try {
    return game.player;
  } catch (e) {
    return null;
  }
}

function playerAbilityCooldownActive(player, nowMs) {
  if (!player || !player._abilityCooldownUntilMs) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return now < player._abilityCooldownUntilMs;
}

function playerCrabOrTurtleHudDivePrimary(map, player) {
  return playerConditionalHudDivePrimary(map, player);
}

function playerHudSlotsSwapped(player, nowMs) {
  if (!player) return false;
  if (playerUsesConditionalAbilityHud(player.animal)) {
    try {
      return playerConditionalHudDivePrimary(game.map, player);
    } catch (e) {
      return false;
    }
  }
  if (!playerShowsAbilitySlot(player) || !playerAbilityCooldownActive(player, nowMs)) return false;
  try {
    return !!(game.map && playerIsInDiveWater(player, game.map));
  } catch (e) {
    return false;
  }
}

function applyHudSlotRect(el, rect) {
  if (!el || !rect) return;
  el.style.left = rect.left + 'px';
  el.style.bottom = rect.bottom + 'px';
  el.style.width = rect.w + 'px';
  el.style.height = rect.h + 'px';
}

function layoutAbilityAndDiveSlots(w, h, player, nowMs) {
  const abilitySlot = document.getElementById('ability-slot');
  const diveSlot = document.getElementById('dive-slot');
  const abilityW = w * HUD_ABILITY_WIDTH_RATIO;
  const abilityH = h * HUD_ABILITY_HEIGHT_RATIO;
  const abilityLeft = w * HUD_ABILITY_LEFT_RATIO;
  const abilityBottom = h * HUD_ABILITY_BOTTOM_RATIO;
  const aboveAbility = playerShowsAbilitySlot(player);
  const diveW = aboveAbility ? abilityW / HUD_DIVE_SIZE_DIVISOR : abilityW;
  const diveH = aboveAbility ? abilityH / HUD_DIVE_SIZE_DIVISOR : abilityH;
  const abilityRect = {
    left: abilityLeft,
    bottom: abilityBottom,
    w: abilityW,
    h: abilityH
  };
  const diveRect = {
    left: aboveAbility ? abilityLeft + (abilityW - diveW) / 2 : abilityLeft,
    bottom: aboveAbility ? abilityBottom + abilityH + HUD_DIVE_GAP_PX : abilityBottom,
    w: diveW,
    h: diveH
  };
  const swap = playerHudSlotsSwapped(player, nowMs);
  if (abilitySlot) {
    applyHudSlotRect(abilitySlot, swap ? diveRect : abilityRect);
    abilitySlot.classList.toggle('hud-slot-swapped', swap);
  }
  if (diveSlot) {
    applyHudSlotRect(diveSlot, swap ? abilityRect : diveRect);
    diveSlot.classList.toggle('dive-slot-full', !aboveAbility && !swap);
    diveSlot.classList.toggle('hud-slot-swapped', swap);
  }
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
const UPGRADE_BRACKET_RING_ARCTIC = '#808080';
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
    if (this._imgs[key]) return this._imgs[key];
    if (key && !this._loading[key]) this.preloadAnimal(key);
    if (key === 'mouse' || !key) return this._imgs.mouse || null;
    return null;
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
  /** Load sprites into cache without switching the active player animal / collision samples. */
  preloadAnimal(animal, callback) {
    const key = animal || 'mouse';
    if (this._imgs[key]) {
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
      const cbs = this._loading[key];
      delete this._loading[key];
      for (let i = 0; i < cbs.length; i++) cbs[i]();
    };
    img.onerror = () => {
      const cbs = this._loading[key];
      delete this._loading[key];
      console.warn('PlayerSprite failed to preload:', key);
      for (let i = 0; i < cbs.length; i++) cbs[i]();
    };
    img.src = this.spritePath(key);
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

const AbilityImages = {
  _imgs: {},
  _loading: {},
  path(name) {
    if (name === DRAGON_FIRE_ABILITY_IMAGE) return 'map_features/fire.png';
    return 'animals/abilities/' + name + '.png';
  },
  get(name) {
    return this._imgs[name] || null;
  },
  load(name) {
    if (!name || this._imgs[name] || this._loading[name]) return;
    this._loading[name] = true;
    const img = new Image();
    img.onload = () => {
      this._imgs[name] = img;
      delete this._loading[name];
    };
    img.onerror = () => {
      delete this._loading[name];
      console.warn('AbilityImages failed to load:', name);
    };
    img.src = this.path(name);
  }
};

const MIN_SCALE = 0.25;  // capped zoom-out to avoid excessive tile draw cost
/** While hidden in a hole: half speed, and this fraction of the normal visible width. */
const HOLE_MOVE_SPEED_MULT = 0.5;
const HOLE_POV_TILE_SCALE = 0.68;
const HOLE_ANIM_MS = 200;
const HOLE_POV_LERP_MS = 240;
const HOLE_SINK_PX = 18;
const MAX_SCALE = typeof CAMERA_MAX_SCALE !== 'undefined' ? CAMERA_MAX_SCALE : 3;
const ZOOM_FACTOR = 1.12;

/** Ice: a along φ₀ (travel) + (F₂−F₁) along φ₁ (facing); v in world space + light steer. */
const ICE_F1 = 0.003;
const ICE_F2_SCALE = 0.09;
/** Base land move speed (tiles/s) and rotation toward cursor — shared with dash/ice tuning. */
const PLAYER_BASE_MOVE_SPEED_TILES = 2.85;
const PLAYER_ROTATION_SPEED = 8;
const MOUSE_AIM_RESPONSE_DELAY_MS = 100;
const ICE_REF_SPEED = TILE_SIZE * PLAYER_BASE_MOVE_SPEED_TILES;
const ICE_VEL_STEER_RATE = 1.6;
const ICE_V0_REDIRECT = 0.22;
const ICE_STEER_FADE = 1.4;
const ICE_STEER_TURN_THRESHOLD = 0.2;
/** Penguin / seal / walrus: hold RMB on ice for boosted slide + body hit-zone circles. */
const ICE_SLIDE_BOOST_ANIMALS = new Set(['penguin', 'seal', 'walrus']);
const ICE_SLIDE_BOOST_SPEED_MULT = 1.82;
const ICE_SLIDE_BOOST_F2_MULT = 1.85;
const ICE_SLIDE_BOOST_STEER_RATE_MULT = 1.05;
const ICE_SLIDE_BOOST_V0_REDIRECT_MULT = 0.94;
const ICE_SLIDE_CIRCLE_ALPHA = 0.08;
const ICE_SLIDE_OUTER_CENTER_Y_FRAC = -0.26;
const ICE_SLIDE_INNER_CENTER_Y_FRAC = 0.48;
const ICE_SLIDE_OUTER_CIRCLE_RADIUS_FRAC = 0.96;
const ICE_SLIDE_INNER_CIRCLE_RADIUS_FRAC = 0.74;
const ICE_SLIDE_PULSE_FREQ = 4.2;
const ICE_SLIDE_PULSE_AMP = 0.09;
const ICE_SLIDE_PULSE_MIN_SPEED = TILE_SIZE * 0.28;

// Camera zoom: pov.w tiles visible across screen width; based on current animal, not XP tier.
function getDefaultScale(player) {
  const p = player || game.player;
  const tier = p ? getAnimalTier(p.animal) : 1;
  const pov = getTierDefaultPovTiles(tier);
  const holeScale = p && p._holeIn ? HOLE_POV_TILE_SCALE : 1;
  const scaleW = canvas.width / (pov.w * holeScale * TILE_SIZE);
  if (
    tier >= (typeof POV_TIER_BLACK_DRAGON !== 'undefined' ? POV_TIER_BLACK_DRAGON : 16) &&
    pov.h > 0
  ) {
    const scaleH = canvas.height / (pov.h * holeScale * TILE_SIZE);
    return Math.max(scaleW, scaleH);
  }
  return scaleW;
}

function startCameraPovLerp(player, durationMs) {
  const target = getDefaultScale(player);
  if (Math.abs(game.camera.scale - target) < 1e-6) {
    game.camera.scale = target;
    game.camera.povLerp = null;
    return;
  }
  game.camera.povLerp = {
    from: game.camera.scale,
    to: target,
    startMs: performance.now(),
    durationMs: durationMs
  };
}

function updateCameraPovLerp(nowMs) {
  const lerp = game.camera.povLerp;
  if (!lerp) return;
  const duration =
    lerp.durationMs != null ? lerp.durationMs : typeof POV_LERP_MS !== 'undefined' ? POV_LERP_MS : 650;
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
    syncGameplayCameraToPlayer();
    game.camera.posLerp = null;
    return true;
  }
  return false;
}

function clearPlayerHillPinchHold(player) {
  if (!player) return;
  player._riverHillPinched = false;
  player._pinchHoldX = null;
  player._pinchHoldY = null;
  player._pinchLastDx = null;
  player._pinchLastDy = null;
}

function holdPlayerInHillPinch(player, x, y) {
  if (!player) return;
  player._riverHillPinched = true;
  if (player._pinchHoldX == null) {
    player._pinchHoldX = x;
    player._pinchHoldY = y;
  }
}

function setPlayerHillPinchHold(player, x, y) {
  if (!player) return;
  player._riverHillPinched = true;
  player._pinchHoldX = x;
  player._pinchHoldY = y;
}

function holeAcceptsAnimal(hole, animal) {
  if (!hole || animal === 'black_dragon') return false;
  const tier = typeof getAnimalTier === 'function' ? getAnimalTier(animal) : 1;
  if (tier >= 16) return false;
  if (animal === 'spider') return true;
  if (tier >= 7) return hole.big === true;
  return tier >= 1;
}

function playerUsableHole(player) {
  if (!player || player._died || !game.map || typeof game.map.holeAt !== 'function') return null;
  const c = player.getCenter();
  const hole = game.map.holeAt(c.x, c.y);
  return holeAcceptsAnimal(hole, player.animal) ? hole : null;
}

/** True while hidden inside a land hole or ocean whirlpool (same footprint rules). */
function entityIsHiddenInHoleOrWhirlpool(entity) {
  return !!(entity && entity._holeIn);
}

/** In a hole/whirlpool: skip world collision unless ability knockback is ejecting the entity. */
function entityHoleCollisionPassthrough(entity) {
  if (!entityIsHiddenInHoleOrWhirlpool(entity)) return false;
  return !entity._abilityKnockback;
}

function playerHoleShown(player, nowMs) {
  if (!player || player._died) return 1;
  const h = player._holeHide;
  if (!h || h.phase === 'out') return 1;
  if (h.phase === 'hidden') return 0;
  const dur = h.dur > 0 ? h.dur : HOLE_ANIM_MS;
  const t = Math.min(1, ((nowMs != null ? nowMs : performance.now()) - h.startMs) / dur);
  const e = t * t * (3 - 2 * t);
  const from = h.from != null ? h.from : 1;
  const to = h.phase === 'drop' ? 0 : 1;
  return from + (to - from) * e;
}

function updatePlayerHoleHide(player, nowMs) {
  if (!player) return;
  const tNow = nowMs != null ? nowMs : performance.now();
  if (player._died) {
    const was = !!player._holeIn;
    player._holeIn = false;
    player._holeHide = null;
    if (was && player === game.player) startCameraPovLerp(player, HOLE_POV_LERP_MS);
    return;
  }
  if (!player._holeHide) {
    player._holeHide = { phase: 'out', startMs: tNow, dur: HOLE_ANIM_MS, from: 1 };
  }
  const h = player._holeHide;
  const elapsed = (tNow - h.startMs) / (h.dur > 0 ? h.dur : HOLE_ANIM_MS);
  if (h.phase === 'drop' && elapsed >= 1) h.phase = 'hidden';
  if (h.phase === 'climb' && elapsed >= 1) h.phase = 'out';
  const wantIn = !!playerUsableHole(player);
  if (wantIn === !!player._holeIn) return;
  const shown = playerHoleShown(player, tNow);
  if (wantIn && !player._holeIn) {
    queueEntityChatBubbleHoleDrop(player);
    if (player._burning) playerExtinguishBurn(player, tNow);
  }
  player._holeIn = wantIn;
  h.phase = wantIn ? 'drop' : 'climb';
  h.from = shown;
  h.startMs = tNow;
  h.dur = HOLE_ANIM_MS;
  if (player === game.player) startCameraPovLerp(player, HOLE_POV_LERP_MS);
}

function syncGameplayCameraToPlayer() {
  const p = game.player;
  if (!p) return;
  game.camera.x = p.x;
  game.camera.y = p.y;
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
  mouseRightHeld: false,
  /** performance.now() when scheduled tryBeginAbilityInput should run; null if none. */
  _abilityInputPendingFireMs: null,
  mouseInitialized: false,
  lastTime: 0,
  upgradeUI: null,
  cameraScaleInitialized: false,
  ready: false,
  floatingMessage: null,  // { text, until } - drawn above player in world
  chatBubble: null,       // { text, until } - opaque chat box above health bar
  causeWaves: [],         // killer whale Cause Wave entities in world space
  howls: [],              // wolf Howl traveling circles in world space
  rollSnowballs: [],      // mammoth Roll Snowball projectiles
  squidInks: [],          // squid Squirt Ink ground puddles
  krakenWhirlpools: [],   // kraken ability whirlpools (below food/animals)
  /** Other players / bots with Player-like fields (x, y, animal, draw, getCenter). */
  worldAnimals: [],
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

function formatHudXp(xp, opts) {
  const megaDecimals = !!(opts && opts.megaDecimals);
  if (xp >= 1000000) {
    const v = xp / 1000000;
    if (megaDecimals) return v.toFixed(2) + 'M';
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
/** Ocean animals on dry land: full water bar empties in this many seconds (amphibious exempt). */
const WATER_OCEAN_LAND_DRAIN_PER_SEC = 100 / 8;
const WATER_OCEAN_REFILL_PER_SEC = 100 / 10;
const WATER_OCEAN_MUD_REFILL_PER_SEC = 100 / 20;
const WATER_DROP_DELTA = 5;
const WATER_SPIT_COST = 5;
const WATER_LOW_THRESHOLD = 20;
const WATER_DASH_MIN = 15;
const SPIT_WATER_TRAVEL_TILES = 4;
const SPIT_WATER_FLIGHT_MS = 420;
/** Soft stop after the drop has traveled its flight distance. */
const SPIT_WATER_DECEL_MS = 320;
/** Red blink overlay when an HP entity takes damage. */
const DAMAGE_FLASH_DURATION_MS = 250;
/** Minimum ms between spit attempts (prevents double-spit on a single tap). */
const SPIT_WATER_COOLDOWN_MS = 180;
const GORILLA_THROW_COOLDOWN_MS = 6000;
/** Range = spit travel × this; cruise speed = spit × GORILLA_THROW_SPEED_MULT. */
const GORILLA_THROW_TRAVEL_MULT = 1.6;
const GORILLA_THROW_SPEED_MULT = 1.22;
/** Food vacuumed into mouth (elephant trunk ability). */
const MOUTH_PULL_FLIGHT_MS = 280;
const LOW_WATER_INDICATOR_BELOW_OFFSET_PX = 6;
const LOW_WATER_INDICATOR_COLOR = '#4a6ed1';
const LOW_WATER_INDICATOR_RADIUS_PX = 10;
/** Healing-stone contact aura: ring outside green contour + tint over animal sprite. */
const HEALING_STONE_AURA_RING_COLOR = '#80046d';
const HEALING_STONE_AURA_MASK_RGBA = 'rgba(128, 4, 109, 0.14)';
const HEALING_STONE_AURA_FADE_SEC = 0.5;
const POISON_AURA_RING_COLOR = '#75ee08';
const POISON_AURA_MASK_RGBA = 'rgba(117, 238, 8, 0.28)';
/** Non-arctic animals in the arctic: periodic brief freeze. */
const ARCTIC_FREEZE_DAMAGE_MAX_HP_FRAC = 0.25;
const ARCTIC_LAND_BURN_DAMAGE_MAX_HP_FRAC = 0.25;
const ARCTIC_FREEZE_INTERVAL_MS = 15000;
const ARCTIC_FREEZE_DURATION_MS = 3000;
const ARCTIC_FREEZE_MOVE_SPEED_MULT = 0.2;
const ARCTIC_FREEZE_MASK_RGBA = 'rgba(255, 255, 255, 0.28)';
const ARCTIC_FREEZE_DOT_FILL = '#EAF6FF';
/** Stun/freeze aura dots — cluster inside outer contour (spins while CC active). */
const CC_AURA_CIRCLE_SPREAD = 0.14;
const CC_AURA_CIRCLE_RADIUS_MULT = 0.11;
const CC_AURA_CIRCLE_R_MAX_MULT = 0.11;
const CC_AURA_LAYOUT_OUTER_RADIUS_FRAC = 0.68;
/** Small dots are half the radius of big dots (2× smaller diameter). */
const CC_AURA_BIG_TO_SMALL_RADIUS_RATIO = 2;
const CC_AURA_SPIN_RAD_PER_SEC = 4 * Math.PI;

function ccAuraPulseLayoutRadiusPx(contourOuterRadiusPx) {
  return contourOuterRadiusPx > 0 ? contourOuterRadiusPx * CC_AURA_LAYOUT_OUTER_RADIUS_FRAC : 0;
}
const ARCTIC_FREEZE_CIRCLE_SPREAD = CC_AURA_CIRCLE_SPREAD;
/** Ability stun — like arctic freeze; XP-bar-colored dots, no sprite mask. */
const STUN_DURATION_MS = 2500;
/** Sliding window for stuns refreshed every tick (ink, wave, whirlpool). */
const STUN_HOLD_DURATION_MS = 2000;
const STUN_DOT_FILL = '#f0d24a';
const STUN_CIRCLE_SPREAD = CC_AURA_CIRCLE_SPREAD;
/** Stun aura: tight square, slower spin, diagonals pulse together from the max dot size. */
const STUN_AURA_GAP_PX = 2;
const STUN_AURA_GROW_MULT = 1.2;
const STUN_AURA_SHRINK_MULT = 5 / 6;
const STUN_AURA_SPIN_RAD_PER_SEC = CC_AURA_SPIN_RAD_PER_SEC * 0.32;
const STUN_AURA_PULSE_RAD_PER_SEC = (Math.PI * 2) / 1.15;
const ARCTIC_LAND_BURN_INTERVAL_MS = 15000;
const ARCTIC_LAND_BURN_DURATION_MS = 2000;
const ARCTIC_LAND_BURN_PARTIAL_ANIMALS = { wolverine: true, sabertooth_tiger: true, yeti: true };
const POISON_DURATION_MS = 5000;
/** Continuous drain: fraction of max HP lost if poison runs full duration. */
const POISON_DRAIN_MAX_HP_FRAC = 0.14;
const POISON_PULSE_RAD_PER_SEC = 3.4;
const POISON_AURA_BLINK_ALPHA_MIN = 0.34;
const POISON_AURA_BLINK_ALPHA_MAX = 0.88;
const POISON_IMMUNE_ANIMALS = { cobra: true, boa: true, spider: true };
/** Cobweb trap: poison after this long in caught phase; then 3s tail after release. */
const COBWEB_PREY_POISON_AFTER_CAUGHT_MS = 5000;
/** Spider cobweb poison lasts 25% less than the general poison clock. */
const COBWEB_PREY_POISON_DURATION_MS = Math.round(POISON_DURATION_MS * 0.75);
const COBWEB_PREY_POISON_TAIL_AFTER_RELEASE_MS = Math.round(3000 * 0.75);
/** Dive bubbles: same fade as the healing-stone mask. Unlisted animals keep the 6s (2× ocean-on-land) air bar. */
const DIVING_COOLDOWN_SEC = 2;
/** Mole Dig: same underground state as a water dive, on dry ground. */
const MOLE_DIG_DURATION_SEC = 12;
const MOLE_DIG_COOLDOWN_MS = 8000;
const MOLE_DIG_BUBBLE_COLOR = '#866a34';
const DONKEY_KICK_EXTEND_MS = 140;
const DONKEY_KICK_HOLD_MS = 250;
const DONKEY_KICK_FADE_MS = 200;
const DONKEY_ABILITY_COOLDOWN_MS = 5000;
const DIG_HOLE_ABILITY_COOLDOWN_MS = 20000;
const DIG_HOLE_BEHIND_TILES = 0.55;
const DIG_HOLE_ANIM_MS = DONKEY_KICK_EXTEND_MS + DONKEY_KICK_HOLD_MS;
const BEAR_ABILITY_COOLDOWN_MS = 5000;
const BEAR_CLAW_IMAGE_SCALE = 1.55;
const BEAR_CLAW_COLLIDER_RADIUS_MULT = 1.14;
/** Gap between body disk and claw art (fraction of inner body radius). */
const BEAR_CLAW_BODY_GAP_FRAC = 0.06;
const DONKEY_KICK_CIRCLE_ALPHA = 0.08;
const DONKEY_KICK_IMAGE_SCALE = 1.6;
const DONKEY_KICK_SLOW_SEC = 0.2;
const DONKEY_KICK_CRAWL_TILES = 0.85;
const DONKEY_KICK_END_INSET = 0.2;
const ROAR_STYLE_ABILITY_COOLDOWN_MS = 8000;
const ROAR_STYLE_RADIUS_TILES = 3;
const ROAR_STYLE_CIRCLE_ALPHA = DONKEY_KICK_CIRCLE_ALPHA;
const ROAR_STYLE_EXTEND_MS = 380;
const ROAR_STYLE_HOLD_MS = 750;
const ROAR_STYLE_FADE_MS = 200;
const ROAR_STYLE_ANIMALS = {
  lion: { slotLabel: 'Roar', chatLines: ['RAWR!!'] },
  hippo: { slotLabel: 'Loud Noise', chatLines: ['GROAN!', 'GROOAAN!', 'Grrroooooan!'] },
  wolverine: { slotLabel: 'Growl', chatLines: ['GROWL!'] }
};
/** Foxes — pull-from-hole soundwave while hidden in hole/whirlpool (see animal-abilities.md). */
const FOX_PULL_ANIMALS = { fox: true, arctic_fox: true };
const FOX_PULL_RADIUS_TILES = 1.75;
const FOX_PULL_ABILITY_COOLDOWN_MS = 8000;
const FOX_PULL_CHAT_LINE = 'Bark, OUT!!!';
/** Roarers — expanding soundwave only (see animal-abilities.md). */
const ROARER_DAMAGE = {
  lion: 2.5,
  wolverine: 3.5,
  hippo: 4
};
const CAUSE_WAVE_ABILITY_COOLDOWN_MS = 8000;
const CAUSE_WAVE_TRAVEL_MS = 5000;
const CAUSE_WAVE_FADEIN_MS = 320;
const CAUSE_WAVE_FADEOUT_MS = 650;
const CAUSE_WAVE_SPEED_TILES = 3.12;
const CAUSE_WAVE_START_SCALE = 0.42;
const CAUSE_WAVE_END_SCALE = 0.96;
const CAUSE_WAVE_BASE_WIDTH_TILES = 2.85;
const CAUSE_WAVE_SIDE_TILT_RAD = (15 * Math.PI) / 180;
const CAUSE_WAVE_IMG_W = 185;
const CAUSE_WAVE_IMG_H = 185;
const CAUSE_WAVE_HIT_ALPHA = 28;
const CAUSE_WAVE_PLAYER_SLOW_MS = 1000;
const CAUSE_WAVE_SLOW_BLEND_SEC = CAUSE_WAVE_PLAYER_SLOW_MS / 1000;
const CAUSE_WAVE_SLOW_SPEED_FRAC = 0.62;
const CAUSE_WAVE_SMOOTH_RECOVER_MS = 520;
/** One-time HP when a cause wave first touches a valid target (below caster tier, under tier 13). */
const CAUSE_WAVE_ENTITY_DAMAGE = 4;
const CAUSE_WAVE_DAMAGE_IMMUNE_MIN_TIER = 13;
/** XP stolen per mouth bite on prey, interpolated by tier + position within tier (see preyBiteXpStealAmount). */
const PREY_BITE_XP_TIER_RANGES = {
  1: { min: 0, max: 5 },
  2: { min: 7, max: 12 },
  3: { min: 14, max: 20 },
  4: { min: 25, max: 47 },
  5: { min: 64, max: 84 },
  6: { min: 84, max: 107 },
  7: { min: 190, max: 300 },
  8: { min: 630, max: 850 },
  9: { min: 1000, max: 1840 },
  10: { min: 2040, max: 3100 },
  11: { min: 3250, max: 4800 },
  12: { min: 5260, max: 6840 },
  13: { min: 7200, max: 9990 }
};
const PREY_BITE_XP_HIGH_TIER_FIXED = 10000;
/** Local viewer-only contour tints by relative tier (not synced). */
const CLIENT_EDIBLE_TARGET_CONTOUR = '#4ae05e';
const CLIENT_PREDATOR_TARGET_CONTOUR = '#d93030';
/** Wolf Howl — dim traveling circle; lifetime matches Cause Wave travel + fade-out. */
const WOLF_HOWL_PLAYER_SLOW_MS = 500;
const WOLF_HOWL_RADIUS_MULT = 1.45;
const WOLF_HOWL_SPEED_TILES = 2.05;
const WOLF_HOWL_CIRCLE_ALPHA = ROAR_STYLE_CIRCLE_ALPHA;
const WOLF_HOWL_HIT_CHAT = 'Ahhh!';
const WOLF_HOWL_CAST_CHAT = 'AWOOOO!';
/** Squid Squirt Ink — after taking damage; stun-only ground puddle (see animal-abilities.md). */
/** Squirt Ink only after taking damage within SQUID_INK_DAMAGE_WINDOW_MS. */
const SQUID_INK_REQUIRE_RECENT_DAMAGE = false;
const SQUID_INK_DAMAGE_WINDOW_MS = 2000;
const SQUID_INK_POP_MS = 240;
const SQUID_INK_GROUND_MS = 6000;
const SQUID_INK_FADE_MS = 700;
const SQUID_INK_ABILITY_COOLDOWN_MS = 8000;
const SQUID_INK_LAYOUT_SCALE = 1.32;
const SQUID_INK_SIZE_MULT = 2;
const SQUID_INK_DRAW_SHRINK = 0.92;
const SQUID_INK_MAIN_COVER_FRAC = 0.76;
const SQUID_INK_UNDER_MAIN_RADIUS_FRAC = 0.9;
const SQUID_INK_MAIN_ALPHA = 0.82;
const SQUID_INK_UNDER_MAIN_ALPHA = 0.995;
const SQUID_INK_BLOB_FILL = '#0a0a0c';
const SQUID_INK_UNDER_MAIN_FILL = 'rgba(1, 1, 2, 0.98)';
const SQUID_INK_MAIN_FILL = 'rgba(2, 2, 4, 0.78)';
const SQUID_INK_SATELLITE_FILL = 'rgba(2, 2, 4, 0.86)';
/** No stun while overlapping squid ink colliders. */
const SQUID_INK_IMMUNE_ANIMALS = {
  squid: true,
  octopus: true,
  dragon: true,
  kraken: true,
  yeti: true,
  black_dragon: true
};
/** Kraken Whirlpool ability — ground FX centered on kraken (see animal-abilities.md). */
const KRAKEN_WHIRLPOOL_RADIUS_TILES = 5;
const KRAKEN_WHIRLPOOL_DURATION_MS = 6000;
const KRAKEN_WHIRLPOOL_FADE_MS = 450;
const KRAKEN_WHIRLPOOL_ABILITY_COOLDOWN_MS = 8000;
const KRAKEN_WHIRLPOOL_DAMAGE = 5;
const KRAKEN_WHIRLPOOL_PULL_TILES_PER_SEC = 3.4;
const KRAKEN_WHIRLPOOL_SOURCE_TIER =
  typeof getAnimalConfigTier === 'function' ? getAnimalConfigTier('kraken') : 15;
/** Octopus Disguise — fade into a random world prop/animal silhouette (contour-sized). */
const OCTOPUS_DISGUISE_ABILITY_COOLDOWN_MS = 8000;
const OCTOPUS_DISGUISE_FADE_MS = 280;
const OCTOPUS_DISGUISE_KINDS = [
  { type: 'hill', biome: 'ocean' },
  { type: 'food', kind: 'plankton' },
  { type: 'whirlpool' },
  { type: 'food', kind: 'starfish' },
  { type: 'food', kind: 'kelp' },
  { type: 'food', kind: 'seaweed' },
  { type: 'food', kind: 'ocean_healing_stone' },
  { type: 'animal', animal: 'zebra' },
  { type: 'animal', animal: 'jellyfish' },
  { type: 'animal', animal: 'squid' },
  { type: 'animal', animal: 'turtle' },
  { type: 'animal', animal: 'stingray' },
  { type: 'animal', animal: 'pufferfish' },
  { type: 'animal', animal: 'swordfish' },
  { type: 'snail' }
];
let causeWaveHitMask = null;
const EXTRA_BOOST_COOLDOWN_MS = 4000;
const EXTRA_BOOST_DURATION_SEC = 1.35;
const EXTRA_BOOST_PEAK_SPEED_TILES = 5.2;
const EXTRA_BOOST_RAMP_UP_SEC = 0.09;
/** Dim hit-zone circle vs full contour outer radius (cheetah / snow leopard use 1). */
const EXTRA_BOOST_DIM_RADIUS_MULT = {
  seahorse: 0.62,
  /** Slightly smaller dim circle than seahorse. */
  trout: 0.55
};

function getExtraBoostDimRadiusMult(animal) {
  const m = EXTRA_BOOST_DIM_RADIUS_MULT[animal];
  return m != null ? m : 1;
}
const ZEBRA_KICK_LEGS = [
  { anchorDeg: 45, rotateDeg: 45 },
  { anchorDeg: -45, rotateDeg: -45 }
];
const ZEBRA_KICK_IMAGE_SCALE = 1.28;
const ZEBRA_KICK_ANCHOR_INSET = 0.1;
const ZEBRA_KICK_STOP_EXTEND = 0.52;
const ZEBRA_KICK_CIRCLE_RADIUS_MULT = 0.5;
const BLUE_WHALE_TAIL_IMAGE_SCALE = 1.65;
/** Dim ability hit zone on blue whale tail slap and elephant trunk feast circle. */
const ABILITY_AOE_CIRCLE_RADIUS_MULT = 1.12;
const ELEPHANT_TRUNK_IMAGE_SCALE = 1.38;
const ELEPHANT_TRUNK_ANCHOR_INSET = 0.12;
const ELEPHANT_TRUNK_REACH_INNER_MULT = 0.22;
const ELEPHANT_TRUNK_SWING_DEG = 20;
/** Elephant trunk feast dim zone — semicircle on the mouth, radius = trunk length. */
const ELEPHANT_TRUNK_FEAST_CIRCLE_ALPHA = 0.12;
const ELEPHANT_TRUNK_FEAST_CIRCLE_COLOR = '#A9A9A9';
/** Joint punchers — moving hit collider during DONKEY_KICK_EXTEND_MS (see animal-abilities.md). */
const PUNCHER_FX_TYPES = {
  donkey_kick: true,
  zebra_kick: true,
  elephant_trunk_swing: true,
  blue_whale_tail_slap: true
};
const PUNCHER_KNOCK_MAX_TILES = 5;
const PUNCHER_KNOCK_MIN_TILES = 1;
const PUNCHER_DAMAGE = {
  donkey_kick: 4,
  elephant_trunk_swing: 5,
  blue_whale_tail_slap: 5,
  zebra_kick_per_leg: 2,
  zebra_kick_both: 4
};
/** Scratchers — forward claw collider during DONKEY_KICK_EXTEND_MS (see animal-abilities.md). */
const SCRATCHER_FX_TYPE = 'bear_claw_slash';
const SCRATCHER_KNOCK_MAX_TILES = 3;
const SCRATCHER_KNOCK_MIN_TILES = 2;
const SCRATCHER_DAMAGE = {
  bear: 3,
  polar_bear: 4,
  sabertooth_tiger: 6
};
const SABERTOOTH_SCRATCH_LATERAL_MULT = 0.38;
/** Facing-up default: left = bear_ability, right = claw_flipped (no canvas mirror). */
const SABERTOOTH_CLAW_LEFT_ABILITY = 'bear_ability';
const SABERTOOTH_CLAW_RIGHT_ABILITY = 'claw_flipped';
const CHARGE_ABILITY_ANIMALS = {
  muskox: 'muskox_ability',
  swordfish: 'swordfish_ability',
  rhino: 'rhino_ability'
};
/** Rammers — hold charge; contour-ring contact deals damage + knock (see animal-abilities.md). */
const RAMMER_DAMAGE = {
  muskox: 2.5,
  swordfish: 3,
  rhino: 3.5
};
const RAMMER_KNOCK_MIN_TILES = 3;
const RAMMER_KNOCK_MAX_TILES = 4;
/** Mushroom bushes + edible conches during rammer charge (rhino, etc.). */
const RAMMER_DESTRUCTIBLE_KNOCK_TILES = 5;
const CHARGE_ABILITY_DURATION_MS = 4000;
const CHARGE_ABILITY_COOLDOWN_MS = 5000;
const MAMMOTH_ROLL_SNOWBALL_COOLDOWN_MS = 5000;
const MAMMOTH_ROLL_SNOWBALL_LIFETIME_MS = 3000;
const MAMMOTH_ROLL_SNOWBALL_SPEED_TILES = 3.6;
const MAMMOTH_ROLL_SNOWBALL_DIAM_TILES = 1.35;
const MAMMOTH_ROLL_SNOWBALL_FREEZE_MIN_MS = 1000;
const MAMMOTH_ROLL_SNOWBALL_FREEZE_MAX_MS = 5000;
const MAMMOTH_ROLL_SNOWBALL_TIER = 14;
const MAMMOTH_ROLL_SNOWBALL_DMG_ABOVE = 0.15;
const MAMMOTH_ROLL_SNOWBALL_DMG_AT = 0.18;
const MAMMOTH_ROLL_SNOWBALL_DMG_BELOW = 0.2;
/** Mammoth and yeti snowballs: 10% of the target's max health and a real freeze. */
const SNOWBALL_HIT_DAMAGE_FRAC = 0.1;
const ROLL_SNOWBALL_START_DIAM_TILES = 1;
const ROLL_SNOWBALL_MAX_DIAM_TILES = 2.25;
const YETI_FREEZE_COOLDOWN_MS = 6000;
const YETI_SNOWBALL_HOLD_MS = 1000;
const YETI_SNOWBALL_BLEND_MS = 220;
const YETI_SNOWBALL_FORM_SPEED_MULT = 0.34;
const YETI_ROLL_SNOWBALL_SIZE_BOOST = 1.05;
const MAMMOTH_ROLL_SNOWBALL_SIZE_BOOST = 1.38;
/** Ability roll snowballs need more rolled distance to reach the same diameter (slower growth). */
const ABILITY_ROLL_SNOWBALL_GROWTH_DIST_MULT = 1.55;
/** Hold snowball form diameter vs yeti body (2.5 / 3 tiles at default yeti size). */
const YETI_SNOWBALL_FORM_VISUAL_TILE_RATIO = 2.5 / 3;
const YETI_SNOWBALL_SPREAD_DEG = 28;
const YETI_FREEZE_WAVE_COLOR = '#8ec5c3';
const YETI_FREEZE_WAVE_ALPHA = 0.24;
const YETI_SNOWFLAKE_IMAGE = 'yeti_snowflake';
const YETI_SNOWBALL_SPAWN_DIST_TILES = 0.68;
const YETI_SNOWFLAKE_RING_FRAC = 0.62;
const CHARGE_ABILITY_SPEED_MULT = 3;
const CHARGE_ABILITY_BLEND_MS = 280;
/** Wind-up after W / right-click before ability (or ability-path dive) begins. */
const ABILITY_INPUT_DELAY_MS = 100;
const PUFFERFISH_INFLATE_IMAGE = 'pufferfish_ability';
const PUFFERFISH_INFLATE_MS = 380;
const PUFFERFISH_INFLATED_HOLD_MS = 8000;
const PUFFERFISH_INFLATE_COOLDOWN_MS = 6000;
const PUFFERFISH_INFLATE_SCALE_MULT = 1.85;
const PUFFERFISH_INFLATE_SPEED_MULT = 0.38;
const PUFFERFISH_INFLATE_INPUT_GRACE_MS = 120;
const PUFFERFISH_INFLATE_CONTACT_DAMAGE = 3;
const PUFFERFISH_INFLATE_CONTACT_KNOCK_TILES = 1.5;
const PUFFERFISH_INFLATE_HIT_COOLDOWN_MS = 2000;
const SHELL_ABILITY_IMAGES = { crab: 'crab_ability', turtle: 'turtle_ability' };
const SHELL_TUCK_MS = 360;
const TURTLE_SHELL_TUCK_MS = 250;
const SHELL_SPEED_MULT = 0.25;
const SPIDER_WEB_ABILITY_IMAGE = 'cobweb';
const SPIDER_WEB_MIN_TILES = 1;
const SPIDER_WEB_MAX_TILES = 5;
const SPIDER_WEB_GROW_MS = 7000;
const SPIDER_WEB_MIN_ALPHA = 0.5;
const SPIDER_WEB_ABILITY_SPEED_MULT = 0.32;
const SPIDER_WEB_COOLDOWN_MS = 8000;
const SPIDER_WEB_PIVOT_REAR_FRAC = 0.72;
const SPIDER_WEB_ARM_FRAC = 0.38;
const SPIDER_WEB_SWING_SPRING = 42;
const SPIDER_WEB_SWING_DAMP = 5.5;
const SPIDER_WEB_TAIL_PULSE_HZ = 1.15;
const SPIDER_WEB_TAIL_PULSE_MAX_R = 5.5;
const SPIDER_WEB_CONTOUR_ON_COBWEB = '#ffffff';
const COBWEB_LIFETIME_MS = 7 * 60 * 1000;
/** Subtle breathe on placed map cobwebs only (not cobweb_with_prey or ability webs). */
const COBWEB_PLACED_PULSE_HZ = 0.42;
const COBWEB_PLACED_PULSE_SIZE = 0.048;
const COBWEB_PREY_ABILITY_IMAGE = 'cobweb_with_prey';
/** Land/ocean/arctic animals above tier 5 (tier 6+) can be caught; spider is excluded. */
const COBWEB_PREY_MIN_ANIMAL_TIER = 6;
/** Trapped until overlay fades: 5s + time spent growing the web (up to full craft). */
const COBWEB_PREY_TRAP_BASE_MS = 5000;
const COBWEB_PREY_APPROACH_MS = 320;
const COBWEB_PREY_SWAP_FADE_MS = 220;
const COBWEB_PREY_RELEASE_FADE_MS = 1000;
const COBWEB_PREY_MOVE_SPEED_MULT = 0.28;
const COBWEB_PREY_SLOW_RAMP_RATE = 4.8;
/** Prey overlay diameter vs green contour outer diameter. */
const COBWEB_PREY_SIZE_VS_RING = 1.14;
const SHELL_INPUT_GRACE_MS = 120;
/** Extra tuck past measured ability limbs so the composite meets turtle_ability.png. */
const TURTLE_SHELL_EXTRA_TUCK_FRAC = 0.22;
/** Normalized layout: limbs lerp to turtle_ability.png; shell stays fixed (ability shell pose). */
const TURTLE_SHELL_LIMBS = {
  headSrc: { x: 130 / 500, y: 392 / 500, w: 240 / 500, h: 108 / 500 },
  tailSrc: { x: 178 / 500, y: 0, w: 144 / 500, h: 94 / 500 },
  base: {
    head: { cx: 0.499, cy: 0.895, hw: 166 / 500 / 2, hh: 104 / 500 / 2 },
    tail: { cx: 0.499, cy: 0.089, hw: 104 / 500 / 2, hh: 90 / 500 / 2 }
  },
  shelled: {
    head: { cx: 0.5081, cy: 0.8378, hw: 51 / 185 / 2, hh: 15 / 185 / 2 },
    tail: { cx: 0.4973, cy: 0.1351, hw: 31 / 185 / 2, hh: 13 / 185 / 2 }
  },
  shelledAnchor: {
    head: { cx: 0.5081, cy: 0.814, hw: 51 / 185 / 2 * 0.8, hh: 15 / 185 / 2 * 0.8 },
    tail: { cx: 0.4973, cy: 0.152, hw: 31 / 185 / 2 * 0.8, hh: 13 / 185 / 2 * 0.8 }
  }
};
let turtleShellOnlyCanvas = null;
let turtleShellOnlyCanvasKey = '';
/** Crab claws: full crop rotates + slides so finger aim/position match crab_ability (body stays fixed). */
const CRAB_SHELL_BODY_DISK_RX = 0.36;
const CRAB_SHELL_BODY_DISK_RY = 0.36;
const CRAB_SHELL_FINGER_TOP_Y = 0.19;
const CRAB_SHELL_FINGER_BOTTOM_Y = 0.81;
/** Gentle slide + spin toward crab_ability (orbit pivot, no teleport / no snap phases). */
const CRAB_SHELL_CLAW_TUCK_DEG = 64;
const CRAB_SHELL_CLAW_NUDGE = 0.78;
/** Right-claw tuck only; left claw mirrors this motion across sprite vertical center. */
const CRAB_SHELL_CLAW_TUCK = {
  transCx: 0.272,
  transCy: 0.922,
  rotDeg: CRAB_SHELL_CLAW_TUCK_DEG
};
/** Reference centroids inside each claw crop (sprite 0–1) for mirrored left-claw solve. */
const CRAB_SHELL_CLAW_MIRROR_REF = {
  topCentroid: { x: 0.5537969063643877, y: 0.08907427087023263 },
  bottomCentroid: { x: 0.5343505698860228, y: 0.909995200959808 }
};
const CRAB_SHELL_CLAWS = {
  top: {
    base: {
      drawSrc: { x: 0.365, y: 0, w: 0.315, h: 0.168 },
      pivotCx: 0.5,
      pivotCy: 0.14
    }
  },
  bottom: {
    base: {
      drawSrc: { x: 0.345, y: 0.835, w: 0.318, h: 0.158 },
      pivotCx: 0.5,
      pivotCy: 0.86
    }
  }
};
/** Both eyes move as one sprite; `src` is the origin hole, `drawSrc` includes soft edges (nothing clipped). */
const CRAB_SHELL_EYE_SPRITE = {
  key: 'eyes',
  base: {
    src: { x: 0.294, y: 0.212, w: 0.244, h: 0.58 },
    drawSrc: { x: 0.288, y: 0.172, w: 0.256, h: 0.624 }
  },
  ability: {
    src: { x: 0.227, y: 0.286, w: 0.173, h: 0.411 },
    drawSrc: { x: 0.221, y: 0.248, w: 0.185, h: 0.455 }
  }
};
const CRAB_SHELL_CARAPACE_FILL_RGB = [190, 35, 7];
/** Pad origin fill only (not the moving eye draw crop). */
const CRAB_SHELL_EYE_FILL_PAD = 0.014;
const CRAB_SHELL_CANVAS_CACHE_VER = 'finger-v19';
let crabBodyOnlyCanvas = null;
let crabBodyOnlyCanvasKey = '';
const crabClawPartCanvasCache = Object.create(null);
/** Max shove speed when surfacing inside a hill/rock/solid (tiles/sec). */
const DIVE_UNSTUCK_SPEED_TILES = 7;
const DIVING_AIR_DEFAULT_DURATION_SEC = 6;
const DIVING_AIR_DURATION_SEC = {
  octopus: 16,
  rhino: 16,
  wolverine: 16,
  dragon: 16,
  elephant: 48,
  mammoth: 48,
  crocodile: 60,
  shark: 60,
  hippo: 72,
  killer_whale: 72,
  blue_whale: 72,
  kraken: 96
};

function getDivingAirDrainPerSec(animal) {
  const duration = DIVING_AIR_DURATION_SEC[animal] || DIVING_AIR_DEFAULT_DURATION_SEC;
  return 100 / duration;
}
const DIVING_VISUAL_FADE_SEC = 0.32;
/** Lava pops use `time * 5.5`; slightly slower so diagonals stay in sync but pulse less often. */
const DIVING_PULSE_TSPOTS = 4.4;
const DIVING_PULSE_SIN_SCALE = 0.9;
const DIVING_FILL = '#3A7FC1';
/** Circles from diving.png, offsets from the 200×200 image center. TL–BR phase 0, TR–BL phase π.
 *  Large dots = pulse max, small dots = pulse min. Positions are pushed out, then the cluster
 *  is scaled down so max pulse still fits inside the inner contour circle. */
const DIVING_CIRCLE_R_MAX = 41.5;
const DIVING_CIRCLE_R_MIN = 29.5;
const DIVING_CIRCLE_SPREAD = 1.28;
const BLUE_WHALE_DIVE_DOT_COLOR = '#1f2b62';
/** Sprite-space center of the black body dot on blue_whale.png (500×500). */
const BLUE_WHALE_DIVE_DOT_OFFSET = { x: -0.5, y: 78.5 };
const BLUE_WHALE_DIVE_DOT_R = 16.5;
const KILLER_WHALE_DIVE_DOT_COLOR = '#504b4c';
/** Sprite-space center of the gray body dot on killer_whale.png (500×500). */
const KILLER_WHALE_DIVE_DOT_OFFSET = { x: 1.5, y: 32.5 };
const KILLER_WHALE_DIVE_DOT_R = 18.83;
/** shark_fin.png as a vector so rotation stays sharp. Local px around the fin bbox center. */
const SHARK_FIN_COLOR = '#8C92BF';
const SHARK_FIN_WIDTH_MULT = 1.24;
const SHARK_FIN_LOCAL = [
  { x: -33.5, y: -65.5 },
  { x: -33.5, y: 64.5 },
  { x: 33.5, y: 64.5 }
];
const DIVING_CIRCLES = [
  { x: -50.51, y: -48.5, phase: 0 },
  { x: 60.99, y: -48.51, phase: Math.PI },
  { x: -55.5, y: 54.03, phase: Math.PI },
  { x: 50.5, y: 53.5, phase: 0 }
];
const DIVING_IMAGE_EXTENT = DIVING_CIRCLES.reduce(function (max, c) {
  const extent = Math.hypot(c.x, c.y) * DIVING_CIRCLE_SPREAD + DIVING_CIRCLE_R_MAX;
  return extent > max ? extent : max;
}, 0);
const CC_AURA_IMAGE_EXTENT = DIVING_CIRCLES.reduce(function (max, c) {
  const extent =
    Math.hypot(c.x, c.y) * CC_AURA_CIRCLE_SPREAD + DIVING_CIRCLE_R_MAX * CC_AURA_CIRCLE_R_MAX_MULT;
  return extent > max ? extent : max;
}, 0);
const SPIT_WATER_PICKUP_DELAY_MS = 450;
/** Tier ≥ 7 mushroom bush: match tier < 7 food-drag top speed (1 − FOOD_PLAYER_SLOW_RAM). */
const MUSHROOM_BUSH_EDIBLE_DRAG_KEEP = 0.76;
const MUSHROOM_BUSH_EDIBLE_ENVELOPE_DOWN_RATE = 22;
const MUSHROOM_BUSH_EDIBLE_ENVELOPE_UP_RATE = 9;

/** World health bar (above player). Empty track matches HUD water/XP bars. */
const HEALTH_BAR_TRACK_RGBA = 'rgba(0, 0, 0, 0.38)';
const HEALTH_BAR_FILL_RGBA = 'rgb(22, 215, 41)';
/** Bar height / length ratio measured at tier-1 mouse on tier-1 POV. */
const HEALTH_BAR_HEIGHT_TO_LENGTH = 0.28;
/** Shorter than full tier-1 contour diameter (screen px length). */
const HEALTH_BAR_LENGTH_SCREEN_FRAC = 0.88;
/** In-tier size gain vs animal visual scale (0.5 = half the animal’s growth rate). */
const HEALTH_BAR_WITHIN_TIER_GROWTH_FRAC = 0.5;
/** Legacy stack: gap from contour top to where the health bar used to sit (screen px). */
const HEALTH_BAR_ABOVE_GAP_SCREEN_PX = 20;
/** Black dragon bar, relative to the normal tier bar at that animal’s own POV. */
const BLACK_DRAGON_HEALTH_BAR_W_MULT = 1.54;
const BLACK_DRAGON_HEALTH_BAR_H_MULT = 1.4;

/** Tier-1 mouse outer contour diameter on screen at tier-1 default POV (bar length). */
function getHealthBarTier1ReferenceWidthPx(canvasW) {
  const w = canvasW > 0 ? canvasW : 1024;
  const tier1Scale = w / (POV_TILES_W_MIN * TILE_SIZE);
  const visualTiles =
    typeof MOUSE_VISUAL_TILES_MIN !== 'undefined' ? MOUSE_VISUAL_TILES_MIN : 0.96;
  const imgH =
    typeof MOUSE_SPRITE_REF_HEIGHT !== 'undefined' ? MOUSE_SPRITE_REF_HEIGHT : 500;
  if (typeof computePlayerContourRadiusScreenPx === 'function') {
    return (
      computePlayerContourRadiusScreenPx('mouse', visualTiles, imgH, tier1Scale, 0) * 2
    );
  }
  return 48;
}

/**
 * Base health bar at each tier’s default (min) visual size — tier-1 mouse @ tier-1 POV (screen px).
 */
function getHealthBarTier1ScreenSizePx(canvasW) {
  const barW = Math.max(
    8,
    getHealthBarTier1ReferenceWidthPx(canvasW) * HEALTH_BAR_LENGTH_SCREEN_FRAC
  );
  const barH = Math.max(4, barW * HEALTH_BAR_HEIGHT_TO_LENGTH);
  return { barW, barH };
}

/** Scale bar with in-tier XP growth; resets to 1× when the animal upgrades (new min visual size). */
function getHealthBarWithinTierGrowthMult(player) {
  if (!player) return 1;
  const bounds =
    typeof getAnimalVisualTileBounds === 'function'
      ? getAnimalVisualTileBounds(player.animal)
      : null;
  const minTiles =
    bounds && bounds.min > 0
      ? bounds.min
      : typeof MOUSE_VISUAL_TILES_MIN !== 'undefined'
        ? MOUSE_VISUAL_TILES_MIN
        : 0.96;
  const visual =
    typeof getPlayerEffectiveVisualTileScale === 'function'
      ? getPlayerEffectiveVisualTileScale(player)
      : player.visualTileScale != null
        ? player.visualTileScale
        : minTiles;
  if (!(minTiles > 0)) return 1;
  const animalMult = visual / minTiles;
  return 1 + (animalMult - 1) * HEALTH_BAR_WITHIN_TIER_GROWTH_FRAC;
}

/** Camera scale at an animal’s tier POV on this canvas (no hole zoom). */
function getAnimalTierPovScale(animal, canvasW, canvasH) {
  const w = canvasW > 0 ? canvasW : 1024;
  const h = canvasH > 0 ? canvasH : w;
  const tier = typeof getAnimalTier === 'function' ? getAnimalTier(animal) : 1;
  const pov = getTierDefaultPovTiles(tier);
  const scaleW = w / (pov.w * TILE_SIZE);
  if (
    tier >= (typeof POV_TIER_BLACK_DRAGON !== 'undefined' ? POV_TIER_BLACK_DRAGON : 16) &&
    pov.h > 0
  ) {
    return Math.max(scaleW, h / (pov.h * TILE_SIZE));
  }
  return scaleW;
}

function getHealthBarScreenSize(camera, canvasW, player, canvasH) {
  const base = getHealthBarTier1ScreenSizePx(canvasW);
  const mult = getHealthBarWithinTierGrowthMult(player);
  let barW = Math.max(8, base.barW * mult);
  let barH = Math.max(4, base.barH * mult);
  if (player && player.animal === 'black_dragon') {
    barW *= BLACK_DRAGON_HEALTH_BAR_W_MULT;
    barH *= BLACK_DRAGON_HEALTH_BAR_H_MULT;
  }
  const ownerScale = getAnimalTierPovScale(player && player.animal, canvasW, canvasH);
  const viewerScale = camera && camera.scale > 0 ? camera.scale : ownerScale;
  if (ownerScale > 0 && viewerScale > 0) {
    const rel = viewerScale / ownerScale;
    barW *= rel;
    barH *= rel;
  }
  return { barW: Math.max(1, barW), barH: Math.max(1, barH) };
}
const HEALTH_BAR_FADE_OUT_MS = 420;
/** Fill + first-reveal fade share this duration so they play together. */
const HEALTH_BAR_FILL_ANIM_MS = 480;
const HEALTH_BAR_FADE_IN_MS = HEALTH_BAR_FILL_ANIM_MS;
const HEALTH_MAX_LERP_RATE = 2.4;
const HEALTH_SIZE_LERP_RATE = 7;
/** Full-bar regen time. Ocean-on-land water empties in 12s; health fills slower. */
const HEALTH_REGEN_FULL_SEC = 48;
/** At ~0 HP, image is 3/4 of full-health size for current XP/tier progress. */
const HEALTH_SIZE_MIN_MULT = 0.75;
/** Lava / no-water: fixed HP per second-tick pulse. */
const LAVA_DAMAGE_INTERVAL_MS = 1000;
const HEALTH_DAMAGE_PER_TICK = 10 / 9;
const LAVA_DAMAGE_DRAIN_MS = 420;
/** Ability hits and mouth bites — shorter than burn/thirst so the bar drops quickly. */
const ABILITY_BITE_HEALTH_DRAIN_MS = 160;
/** Ability kills use the food consume pull, but finish faster even from farther away. */
const ABILITY_KILL_CONSUME_MS = 180;
const MOUTH_BITE_MAX_HEALTH_FRAC = 0.2;
const BURN_DURATION_MS = 5000;
const BURN_WATER_DROPS_TO_EXTINGUISH = 3;
const FIRE_ATTACH_MS = 260;
const FIRE_FADE_MS = 680;
const FIRE_OVERLAY_ALPHA = 0.62;
/** Inner-ring fraction: at max pulse, paired fires cover the contour interior. */
const FIRE_BURN_COVER_INNER_DIAM_FRAC = 0.72;
/** Diagonal center offset as fraction of inner body radius (closer = more overlap). */
const FIRE_BURN_DIAG_INNER_R_FRAC = 0.165;
const DRAGON_FIRE_ABILITY_IMAGE = 'fire';
const DRAGON_FIRE_ABILITY_COOLDOWN_MS = 2000;
const COBRA_VENOM_ABILITY_IMAGE = 'cobra_ability';
const COBRA_VENOM_TUCK_MS = 200;
const COBRA_VENOM_VOLLEY_INTERVAL_MS = 2000;
const COBRA_VENOM_MAX_VOLLEYS = 4;
const COBRA_VENOM_GROUND_MS = 3000;
const COBRA_VENOM_GROUND_SHRINK_MS = 260;
const COBRA_VENOM_MASK_ALPHA_PEAK = 0.48;
const COBRA_VENOM_CAST_CHAT = 'HISSSS!';
const COBRA_VENOM_SPREAD_DEG = 15;
const COBRA_VENOM_TRAVEL_MULT = 1.45;
const COBRA_VENOM_FLIGHT_SPEED_MULT = 1.32;
const COBRA_VENOM_DAMAGE = 4;
const COBRA_VENOM_POISON_MS = 7000;
const COBRA_VENOM_COOLDOWN_MS = 8000;
const COBRA_VENOM_HOLD_SPEED_MULT = 0.32;
/** Layout authored at cobra.png / cobra_ability.png reference size (500×500). */
const COBRA_VENOM_LAYOUT_REF = 500;
const COBRA_VENOM_HEAD_REF_W = 152;
const COBRA_VENOM_HEAD_REF_H = 242;
const COBRA_VENOM_HEAD_SLIDE_REF_PX = 74;

function cobraVenomLandImageLoader(src) {
  return {
    _img: null,
    _loading: false,
    get() {
      return this._img;
    },
    load() {
      if (this._img || this._loading) return;
      this._loading = true;
      const img = new Image();
      img.onload = () => {
        this._img = img;
        this._loading = false;
      };
      img.onerror = () => {
        this._loading = false;
      };
      img.src = src;
    }
  };
}

const CobraVenomBodyImage = cobraVenomLandImageLoader('animals/land/cobra_body.png');
const CobraVenomHeadImage = cobraVenomLandImageLoader('animals/land/cobra_head.png');
/** Fireball travel at minimum visual size for that species (scales up with growth). */
const DRAGON_FIRE_TRAVEL_TILES_AT_MIN_SIZE = 5;
const BLACK_DRAGON_TRIPLE_FIRE_XP = 20000000;
const BLACK_DRAGON_FIRE_TRAVEL_MULT = 1.45;

function fireSpriteWidthFromHeight(heightPx) {
  const wTiles = typeof FIRE_WIDTH_TILES !== 'undefined' ? FIRE_WIDTH_TILES : 0.9;
  const hTiles = typeof FIRE_HEIGHT_TILES !== 'undefined' ? FIRE_HEIGHT_TILES : 0.75;
  return heightPx * (wTiles / hTiles);
}

function playerDragonFireTravelTiles(player) {
  if (!player) return DRAGON_FIRE_TRAVEL_TILES_AT_MIN_SIZE;
  const visual =
    typeof getPlayerEffectiveVisualTileScale === 'function'
      ? getPlayerEffectiveVisualTileScale(player)
      : player.visualTileScale || 1;
  let minVisual = 3.96;
  if (player.animal === 'black_dragon') {
    minVisual = 8;
  } else if (typeof getAnimalVisualTileBounds === 'function') {
    minVisual = getAnimalVisualTileBounds('dragon').min;
  }
  if (!(minVisual > 0)) minVisual = 3.96;
  let travel = DRAGON_FIRE_TRAVEL_TILES_AT_MIN_SIZE * Math.max(0.35, visual / minVisual);
  if (player.animal === 'black_dragon') travel *= BLACK_DRAGON_FIRE_TRAVEL_MULT;
  return travel;
}

function entityFireOverlayWorldSizePx(entity) {
  if (entity && entity._isOceanSnail) {
    const ts = (game.map && game.map.tileSize) || TILE_SIZE;
    const sizeTiles = typeof SNAIL_SIZE_TILES !== 'undefined' ? SNAIL_SIZE_TILES : 1.25;
    const bodyFrac =
      typeof SNAIL_SPRITE_BODY_WIDTH_FRAC !== 'undefined' ? SNAIL_SPRITE_BODY_WIDTH_FRAC : 0.86;
    const bodyDiam = ts * sizeTiles * bodyFrac;
    const coverFrac =
      typeof FIRE_BURN_COVER_INNER_DIAM_FRAC !== 'undefined' ? FIRE_BURN_COVER_INNER_DIAM_FRAC : 0.72;
    const pulseMax = 1 + (typeof FIRE_PULSE_AMP !== 'undefined' ? FIRE_PULSE_AMP : 0.08);
    return Math.max(ts * 0.35, (bodyDiam * coverFrac) / pulseMax);
  }
  return playerFireOverlayWorldSizePx(entity);
}

function entityBurnFireDiagOffsetWorld(entity) {
  if (entity && entity._isOceanSnail) {
    const ts = (game.map && game.map.tileSize) || TILE_SIZE;
    const sizeTiles = typeof SNAIL_SIZE_TILES !== 'undefined' ? SNAIL_SIZE_TILES : 1.25;
    const bodyFrac =
      typeof SNAIL_SPRITE_BODY_WIDTH_FRAC !== 'undefined' ? SNAIL_SPRITE_BODY_WIDTH_FRAC : 0.86;
    const bodyR = (ts * sizeTiles * bodyFrac) / 2;
    const diagFrac =
      typeof FIRE_BURN_DIAG_INNER_R_FRAC !== 'undefined' ? FIRE_BURN_DIAG_INNER_R_FRAC : 0.28;
    return Math.max(ts * 0.06, bodyR * diagFrac);
  }
  return playerBurnFireDiagOffsetWorld(entity);
}

function playerFireOverlayWorldSizePx(player) {
  if (!player) {
    const tiles = typeof FIRE_SIZE_TILES !== 'undefined' ? FIRE_SIZE_TILES : 0.75;
    return TILE_SIZE * tiles;
  }
  const innerD = playerInnerRingDiameterWorld(player);
  const amp = typeof FIRE_PULSE_AMP !== 'undefined' ? FIRE_PULSE_AMP : 0.08;
  const pulseMax = 1 + amp;
  return Math.max(TILE_SIZE * 0.35, (innerD * FIRE_BURN_COVER_INNER_DIAM_FRAC) / pulseMax);
}

function playerBurnFireDiagOffsetWorld(player) {
  const innerR = playerInnerRingDiameterWorld(player) * 0.5;
  return Math.max(TILE_SIZE * 0.08, innerR * FIRE_BURN_DIAG_INNER_R_FRAC);
}

function fireCollisionEntitiesForGame() {
  const out = [];
  if (game.player && !game.player._died) out.push(game.player);
  const players = game.players;
  if (players && players.length) {
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p && !p._died && p !== game.player) out.push(p);
    }
  }
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let j = 0; j < world.length; j++) {
      const a = world[j];
      if (a && !a._died) out.push(a);
    }
  }
  const map = game.map;
  const snails = map && map.snails;
  if (snails && snails.length) {
    for (let s = 0; s < snails.length; s++) {
      const sn = snails[s];
      if (!sn || sn._eatPull || sn._dead || sn._died) continue;
      if (sn.health != null && !(sn.health > 0)) continue;
      out.push(sn);
    }
  }
  return out;
}

function fireRotateDirForVenom(dirX, dirY, angleRad) {
  const mag = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / mag;
  const ny = dirY / mag;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return { x: nx * c - ny * s, y: nx * s + ny * c };
}

function playerUsesHoldCobraVenomAbility(animal) {
  return animal === 'cobra';
}

function playerCobraVenomAbilityActive(player) {
  const fx = player && player._abilityFx;
  return !!(fx && fx.type === 'cobra_venom');
}

function getCobraVenomDrawState(fx, nowMs) {
  if (!fx || fx.type !== 'cobra_venom') return { retract: 0, abilityShow: 0 };
  const elapsed = nowMs - fx.phaseStartMs;
  const tuckMs = COBRA_VENOM_TUCK_MS;
  if (fx.phase === 'tuck_in') {
    const t = Math.min(1, elapsed / tuckMs);
    return { retract: smoothstep01(t), abilityShow: 0 };
  }
  if (fx.phase === 'spitting') return { retract: 1, abilityShow: 1 };
  if (fx.phase === 'tuck_out') {
    const t = Math.min(1, elapsed / tuckMs);
    return { retract: 1 - smoothstep01(t), abilityShow: 0 };
  }
  return { retract: 0, abilityShow: 0 };
}

function playerCobraVenomAbilitySpeedMult(player) {
  return playerCobraVenomAbilityActive(player) ? COBRA_VENOM_HOLD_SPEED_MULT : 1;
}

function drawCobraVenomBodyAndHead(ctx, bodyImg, headImg, x, y, w, h, retract) {
  CobraVenomBodyImage.load();
  CobraVenomHeadImage.load();
  const t = Math.max(0, Math.min(1, retract));
  const ref = COBRA_VENOM_LAYOUT_REF;
  const sW = w / ref;
  const sH = h / ref;
  const body = bodyImg && bodyImg.complete && bodyImg.naturalWidth > 0 ? bodyImg : null;
  if (body) {
    ctx.drawImage(body, x, y, w, h);
  }
  const head = headImg && headImg.complete && headImg.naturalWidth > 0 ? headImg : null;
  if (!head) return;
  const hw = COBRA_VENOM_HEAD_REF_W * sW;
  const hh = COBRA_VENOM_HEAD_REF_H * sH;
  const hx = x + (w - hw) * 0.5;
  const slide = COBRA_VENOM_HEAD_SLIDE_REF_PX * sH * t;
  const hy = y + h - hh - slide;
  ctx.drawImage(head, hx, hy, hw, hh);
}

function drawCobraVenomAbilitySprite(ctx, sprite, abilityImg, x, y, w, h, fx, nowMs) {
  const st = getCobraVenomDrawState(fx, nowMs);
  CobraVenomBodyImage.load();
  CobraVenomHeadImage.load();
  const bodyImg = CobraVenomBodyImage.get();
  const headImg = CobraVenomHeadImage.get();
  if (st.abilityShow >= 1 && abilityImg && abilityImg.complete && abilityImg.naturalWidth > 0) {
    ctx.drawImage(abilityImg, x, y, w, h);
    return;
  }
  drawCobraVenomBodyAndHead(ctx, bodyImg, headImg, x, y, w, h, st.retract);
}

function cobraVenomGroundLifetimeMs() {
  return COBRA_VENOM_GROUND_MS + COBRA_VENOM_GROUND_SHRINK_MS;
}

function cobraVenomGroundSizeScale(v, nowMs) {
  if (!v || v.phase !== 'ground') return 1;
  const now = nowMs != null ? nowMs : performance.now();
  const elapsed = now - (v.landedAtMs != null ? v.landedAtMs : now);
  if (elapsed < COBRA_VENOM_GROUND_MS) return 1;
  const shrinkT = Math.min(1, (elapsed - COBRA_VENOM_GROUND_MS) / COBRA_VENOM_GROUND_SHRINK_MS);
  return 1 - smoothstep01(shrinkT);
}

function cobraVenomDrawLayerMatches(v, drawLayer) {
  const elevated = !!(v && v.onHillOrRock && v.phase === 'ground');
  if (drawLayer === 'elevatedGround') return elevated;
  if (drawLayer === 'underFood') return !elevated;
  return true;
}

function startCobraVenomCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + COBRA_VENOM_COOLDOWN_MS;
  player._abilityCooldownTotalMs = COBRA_VENOM_COOLDOWN_MS;
  player.abilityCooldown = COBRA_VENOM_COOLDOWN_MS / 1000;
}

function cobraVenomProjectileLand(v, nowMs, map) {
  const now = nowMs != null ? nowMs : performance.now();
  v.phase = 'ground';
  v.landedAtMs = now;
  v._speed = 0;
  v.onHillOrRock = !!(
    map &&
    typeof map.isPointOnHillOrRock === 'function' &&
    map.isPointOnHillOrRock(v.x, v.y, true)
  );
}

function trySpawnCobraVenomVolley(map, player, nowMs) {
  if (!map || !player) return;
  showPlayerChatBubble(COBRA_VENOM_CAST_CHAT);
  const mouth = typeof playerMouthWorldPos === 'function' ? playerMouthWorldPos(player) : null;
  if (!mouth) return;
  const ts = map.tileSize;
  const travelTiles = playerDragonFireTravelTiles(player) * COBRA_VENOM_TRAVEL_MULT;
  const travelPx = travelTiles * ts;
  const spread = (COBRA_VENOM_SPREAD_DEG * Math.PI) / 180;
  const cruise =
    (travelPx /
      Math.max(0.08, typeof FIRE_LAUNCH_FLIGHT_MS !== 'undefined' ? FIRE_LAUNCH_FLIGHT_MS / 1000 : 0.52)) *
    COBRA_VENOM_FLIGHT_SPEED_MULT;
  if (!map.venomProjectiles) map.venomProjectiles = [];
  if (map._nextVenomId == null) map._nextVenomId = 1;
  const dirs = [
    fireRotateDirForVenom(mouth.dirX, mouth.dirY, -spread),
    fireRotateDirForVenom(mouth.dirX, mouth.dirY, spread)
  ];
  const now = nowMs != null ? nowMs : performance.now();
  for (let d = 0; d < dirs.length; d++) {
    const dir = dirs[d];
    const venom = {
      id: map._nextVenomId++,
      active: true,
      phase: 'flight',
      x: mouth.x,
      y: mouth.y,
      fromX: mouth.x,
      fromY: mouth.y,
      targetX: mouth.x + dir.x * travelPx,
      targetY: mouth.y + dir.y * travelPx,
      _travelPx: travelPx,
      _dirX: dir.x,
      _dirY: dir.y,
      _dist: 0,
      _speed: cruise * 0.72,
      _cruiseSpeed: cruise,
      _lastMs: now,
      shooterRef: player,
      rWorld: ts * 0.32
    };
    if (typeof projectileApplyShooterMomentum === 'function') {
      const flightSec =
        (typeof FIRE_LAUNCH_FLIGHT_MS !== 'undefined' ? FIRE_LAUNCH_FLIGHT_MS : 520) / 1000;
      projectileApplyShooterMomentum(venom, player, dir.x, dir.y, {
        flightSec,
        travelPxKey: '_travelPx',
        cruiseKey: '_cruiseSpeed',
        speedKey: '_speed',
        speedStartRatio: 0.72,
        retarget: true
      });
    }
    map.venomProjectiles.push(venom);
  }
}

function updateMapVenomProjectiles(map, nowMs) {
  if (!map || !map.venomProjectiles || !map.venomProjectiles.length) return;
  const list = map.venomProjectiles;
  const now = nowMs != null ? nowMs : performance.now();
  const flightMs = typeof FIRE_LAUNCH_FLIGHT_MS !== 'undefined' ? FIRE_LAUNCH_FLIGHT_MS : 520;
  const decelStart = typeof FIRE_LAUNCH_DECEL_START !== 'undefined' ? FIRE_LAUNCH_DECEL_START : 0.78;
  const decelTau = typeof FIRE_LAUNCH_DECEL_TAU_SEC !== 'undefined' ? FIRE_LAUNCH_DECEL_TAU_SEC : 0.22;
  const stopSpd = typeof FIRE_LAUNCH_STOP_SPEED !== 'undefined' ? FIRE_LAUNCH_STOP_SPEED : 8;
  for (let i = list.length - 1; i >= 0; i--) {
    const v = list[i];
    if (!v || !v.active) {
      list.splice(i, 1);
      continue;
    }
    if (v.phase === 'ground') {
      const elapsed = now - (v.landedAtMs != null ? v.landedAtMs : now);
      if (elapsed >= cobraVenomGroundLifetimeMs()) {
        list.splice(i, 1);
      }
      continue;
    }
    if (v.phase !== 'flight') {
      list.splice(i, 1);
      continue;
    }
    const dt = Math.min(0.05, Math.max(0, (now - (v._lastMs != null ? v._lastMs : now)) / 1000));
    v._lastMs = now;
    const travelPx =
      v._travelPx > 0 ? v._travelPx : Math.hypot(v.targetX - v.fromX, v.targetY - v.fromY);
    const cruise = v._cruiseSpeed > 0 ? v._cruiseSpeed : travelPx / Math.max(0.08, flightMs / 1000);
    if (v._speed == null) v._speed = cruise * 0.55;
    if (v._dist == null) v._dist = 0;
    if (v._dirX == null || v._dirY == null) {
      const mag = travelPx || 1;
      v._dirX = (v.targetX - v.fromX) / mag;
      v._dirY = (v.targetY - v.fromY) / mag;
    }
    if (v._dist < travelPx * decelStart) {
      const accel = cruise / 0.08;
      v._speed = Math.min(cruise, v._speed + accel * dt);
    } else {
      v._speed *= Math.exp(-dt / decelTau);
    }
    const step = v._speed * dt;
    const carryVx = v._carryVx || 0;
    const carryVy = v._carryVy || 0;
    if (step > 0) {
      v._dist += step;
      v.x += v._dirX * step + carryVx * dt;
      v.y += v._dirY * step + carryVy * dt;
    } else if (carryVx !== 0 || carryVy !== 0) {
      v.x += carryVx * dt;
      v.y += carryVy * dt;
    }
    const nearlyStopped = v._speed <= stopSpd && v._dist >= travelPx * 0.5;
    const coastedFar = v._dist >= travelPx * 1.18 && v._speed <= cruise * 0.2;
    if (nearlyStopped || coastedFar) {
      cobraVenomProjectileLand(v, now, map);
    }
  }
}

function processVenomProjectileEntityCollisions(map, nowMs, entities) {
  if (!map || !map.venomProjectiles || !map.venomProjectiles.length || !entities || !entities.length) {
    return;
  }
  const list = map.venomProjectiles;
  const now = nowMs != null ? nowMs : performance.now();
  const ts = map.tileSize;
  for (let i = list.length - 1; i >= 0; i--) {
    const v = list[i];
    if (!v || !v.active || v.phase !== 'flight') continue;
    const vr = v.rWorld > 0 ? v.rWorld : ts * 0.32;
    for (let e = 0; e < entities.length; e++) {
      const ent = entities[e];
      if (!ent || ent._died) continue;
      if (ent === v.shooterRef) continue;
      if (entityPoisonImmune(ent)) continue;
      let er = 0;
      if (ent._isOceanSnail && typeof snailCollisionRadiusPx === 'function') {
        er = snailCollisionRadiusPx(ts);
      } else if (typeof foodPlayerBodyRadiusWorld === 'function') {
        er = foodPlayerBodyRadiusWorld(ent, ts);
      }
      if (!(er > 0)) er = ts * 0.45;
      const dx = ent.x - v.x;
      const dy = ent.y - v.y;
      if (dx * dx + dy * dy > (vr + er * 0.94) * (vr + er * 0.94)) continue;
      const dmg = COBRA_VENOM_DAMAGE;
      if (ent._isOceanSnail && typeof snailTakeDamage === 'function') {
        snailTakeDamage(ent, dmg, now, v.shooterRef || null);
      } else if (ent.health != null && ent.maxHealth != null) {
        const prev = ent.health;
        ent.health = Math.max(0, ent.health - dmg);
        const lost = prev - ent.health;
        if (lost > 1e-4 && ent === game.player) playerNotifyHealthDamage(ent, lost);
      }
      entityApplyPoison(ent, now, COBRA_VENOM_POISON_MS);
      v.active = false;
      list.splice(i, 1);
      break;
    }
  }
}

const COBRA_VENOM_DROP_DIAM_TILES = 0.72;
const COBRA_VENOM_RING_THICK_SCREEN_MULT = 1.15;
const COBRA_VENOM_GROUND_PULSE_HZ = 0.42;
const COBRA_VENOM_GROUND_PULSE_SIZE = 0.055;

function drawMapVenomProjectiles(ctx, map, camera, timeSec, left, top, right, bottom, drawLayer) {
  if (!map || !map.venomProjectiles || !map.venomProjectiles.length) return;
  if (typeof FoodImages === 'undefined') return;
  FoodImages.request('water_drop');
  const img = FoodImages.get('water_drop');
  if (!img || !img.complete || img.naturalWidth <= 0) return;
  const scale = camera.scale;
  const ts = map.tileSize;
  const nowMs = performance.now();
  const baseDropD = ts * COBRA_VENOM_DROP_DIAM_TILES;
  const ringExtra = Math.max(1.5, ts * 0.08 * COBRA_VENOM_RING_THICK_SCREEN_MULT * scale);
  for (let i = 0; i < map.venomProjectiles.length; i++) {
    const v = map.venomProjectiles[i];
    if (!v || !v.active || (v.phase !== 'flight' && v.phase !== 'ground')) continue;
    if (!cobraVenomDrawLayerMatches(v, drawLayer || 'all')) continue;
    const groundScale = cobraVenomGroundSizeScale(v, nowMs);
    if (v.phase === 'ground' && groundScale <= 0.001) continue;
    let dropD = baseDropD * groundScale;
    if (v.phase === 'ground') {
      const phaseGround = (v.x || 0) * 0.013 + (v.y || 0) * 0.01;
      const wob = Math.sin(timeSec * COBRA_VENOM_GROUND_PULSE_HZ * Math.PI * 2 + phaseGround);
      dropD *= 1 + COBRA_VENOM_GROUND_PULSE_SIZE * wob;
    }
    const outerPad = (dropD * 0.55 * scale + ringExtra) / scale;
    if (v.x + outerPad < left || v.x - outerPad > right || v.y + outerPad < top || v.y - outerPad > bottom) {
      continue;
    }
    const sx = (v.x - camera.x) * scale + ctx.canvas.width / 2;
    const sy = (v.y - camera.y) * scale + ctx.canvas.height / 2;
    const drawW = dropD * scale;
    const drawH = dropD * scale;
    const phase = (v.x || 0) * 0.013 + (v.y || 0) * 0.01;
    const blink = poisonPulseBlend(timeSec, phase);
    const visAlpha =
      POISON_AURA_BLINK_ALPHA_MIN +
      (POISON_AURA_BLINK_ALPHA_MAX - POISON_AURA_BLINK_ALPHA_MIN) * blink;
    const bodyR = Math.max(drawW, drawH) * 0.42;
    const outerR = bodyR + ringExtra;
    ctx.drawImage(img, sx - drawW / 2, sy - drawH / 2, drawW, drawH);

    ctx.save();
    ctx.globalAlpha *= visAlpha;
    ctx.fillStyle = POISON_AURA_RING_COLOR;
    ctx.beginPath();
    ctx.arc(sx, sy, outerR, 0, Math.PI * 2);
    ctx.arc(sx, sy, bodyR, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
    ctx.restore();

    const maskFillAlpha = Math.min(1, COBRA_VENOM_MASK_ALPHA_PEAK * visAlpha * 1.22);
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, outerR, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(117, 238, 8, ' + maskFillAlpha + ')';
    ctx.fillRect(sx - outerR * 1.1, sy - outerR * 1.1, outerR * 2.2, outerR * 2.2);
    ctx.restore();
  }
}

function stopCobraVenomAbility(player, nowMs, startCooldown) {
  if (!player || !playerCobraVenomAbilityActive(player)) return;
  const fx = player._abilityFx;
  fx.phase = 'tuck_out';
  fx.phaseStartMs = nowMs != null ? nowMs : performance.now();
  fx._pendingCooldown = !!startCooldown;
}

function finishCobraVenomIfTuckDone(player, nowMs) {
  const fx = player && player._abilityFx;
  if (!fx || fx.type !== 'cobra_venom' || fx.phase !== 'tuck_out') return;
  const now = nowMs != null ? nowMs : performance.now();
  if (now - fx.phaseStartMs < COBRA_VENOM_TUCK_MS) return;
  const cd = fx._pendingCooldown;
  player._abilityFx = null;
  player.abilityActive = false;
  if (!player._cobraVenomBlockedUntilRelease) player._skipDiveUntilRmbRelease = false;
  if (cd) startCobraVenomCooldown(player, now);
}

function updateCobraVenomAbilityState(nowMs) {
  const player = game.player;
  if (!player || player._died || isDeathSpectating()) return;
  if (!playerUsesHoldCobraVenomAbility(player.animal)) return;
  if (!playerCobraVenomAbilityActive(player) && !playerAbilityInputHeld()) {
    player._cobraVenomBlockedUntilRelease = false;
  }
  finishCobraVenomIfTuckDone(player, nowMs);

  if (playerCobraVenomAbilityActive(player)) {
    const fx = player._abilityFx;
    const now = nowMs != null ? nowMs : performance.now();

    if (playerClimateBlocksHoldInput(player, now)) {
      playerInterruptHoldAbilitiesForClimate(player, now);
      return;
    }

    if (fx.phase === 'tuck_in') {
      if (!playerAbilityInputHeld()) {
        stopCobraVenomAbility(player, now, false);
        return;
      }
      if (now - fx.phaseStartMs >= COBRA_VENOM_TUCK_MS) {
        fx.phase = 'spitting';
        fx.phaseStartMs = now;
        fx.nextVolleyMs = now;
        fx.volleysDone = 0;
      }
      return;
    }

    if (fx.phase === 'spitting') {
      if (
        fx.volleysDone >= COBRA_VENOM_MAX_VOLLEYS ||
        !playerAbilityInputHeld()
      ) {
        stopCobraVenomAbility(player, now, true);
        return;
      }
      if (fx.nextVolleyMs != null && now >= fx.nextVolleyMs && fx.volleysDone < COBRA_VENOM_MAX_VOLLEYS) {
        trySpawnCobraVenomVolley(game.map, player, now);
        fx.volleysDone = (fx.volleysDone | 0) + 1;
        fx.nextVolleyMs = now + COBRA_VENOM_VOLLEY_INTERVAL_MS;
      }
      return;
    }

    if (fx.phase === 'tuck_out') {
      return;
    }
  }

  if (
    playerAbilityInputHeld() &&
    !player._cobraVenomBlockedUntilRelease &&
    !playerClimateBlocksHoldInput(player, nowMs) &&
    playerCanUseAbility() &&
    !abilityInputDelayBlocksAction(nowMs)
  ) {
    AbilityImages.load(COBRA_VENOM_ABILITY_IMAGE);
    CobraVenomBodyImage.load();
    CobraVenomHeadImage.load();
    const n = nowMs != null ? nowMs : performance.now();
    playerInterruptLeftClickDash(player);
    player._abilityFx = {
      type: 'cobra_venom',
      phase: 'tuck_in',
      phaseStartMs: n,
      volleysDone: 0,
      nextVolleyMs: null
    };
    player.abilityActive = true;
    player._skipDiveUntilRmbRelease = true;
  }
}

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

/** Fire projectiles / stationary fire (dragons can burn; lava uses playerCanBurnFromLava). */
function playerCanCatchFire(player) {
  if (!player || player._died) return false;
  if (player.invulnerable > 0) return false;
  return true;
}

function playerCanBurnFromLava(player) {
  if (!playerCanCatchFire(player)) return false;
  if (typeof playerIsDragonTier === 'function' && playerIsDragonTier(player.animal)) return false;
  return true;
}

/** Black dragon ignores volcano/lava-lake fires; only dragon-shot projectiles can ignite it. */
function playerCanBurnFromFire(player, fire) {
  if (!playerCanCatchFire(player)) return false;
  if (!fire) return false;
  if (player.animal !== 'black_dragon') return true;
  return typeof fireIsDragonPlayerShot === 'function' && fireIsDragonPlayerShot(fire);
}

function playerIsBurning(player) {
  return !!(player && player._burning);
}

function playerBurnFxHidesFireId(player) {
  const fx = player && player._burnFx;
  if (!fx || fx.phase !== 'attach' || fx.hideFireId == null) return null;
  return fx.hideFireId;
}

function playerInnerRingDiameterWorld(player) {
  if (!player) return TILE_SIZE;
  const imgH =
    typeof getPlayerSpriteImageHeight === 'function'
      ? getPlayerSpriteImageHeight(player.animal)
      : PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
  const tiles =
    typeof getPlayerEffectiveVisualTileScale === 'function'
      ? getPlayerEffectiveVisualTileScale(player)
      : player.visualTileScale || 1;
  const r = getPlayerBodyRadiusWorld(player.animal, tiles, imgH);
  const inflate =
    typeof getPlayerInflateScale === 'function' ? getPlayerInflateScale(player, performance.now()) : 1;
  return Math.max(1, r * 2 * inflate);
}

function playerBodyRadiusWorldForFire(player, map) {
  if (typeof foodPlayerBodyRadiusWorld === 'function') {
    return foodPlayerBodyRadiusWorld(player, map && map.tileSize);
  }
  return playerInnerRingDiameterWorld(player) * 0.5;
}

function playerOverlappingStationaryFire(player, map) {
  if (!player || !map || typeof map.getOverlappingFire !== 'function') return null;
  const fire = map.getOverlappingFire(player.x, player.y, playerBodyRadiusWorldForFire(player, map));
  if (fire && typeof fireWasShotByEntity === 'function' && fireWasShotByEntity(fire, player)) {
    return null;
  }
  return fire;
}

function playerConsumeOverlappingFire(player, map) {
  const fire = playerOverlappingStationaryFire(player, map);
  if (!fire || typeof map.removeFire !== 'function') return fire;
  map.removeFire(fire);
  return fire;
}

function playerTouchesBurnHazard(player, map) {
  if (!player || player._died || player.invulnerable > 0 || !map) return null;
  if (playerSpiderCobwebTerrainBypass(player, map)) return null;
  const fire = playerOverlappingStationaryFire(player, map);
  if (fire && playerCanBurnFromFire(player, fire)) return { type: 'fire', fire };
  if (
    playerCanBurnFromLava(player) &&
    typeof map.isLava === 'function' &&
    map.isLava(player.x, player.y)
  ) {
    return { type: 'lava' };
  }
  return null;
}

function playerStartBurnFx(player, fromX, fromY, fromSize, hideFireId, nowMs) {
  player._burnFx = {
    phase: 'attach',
    startMs: nowMs,
    fromX: fromX,
    fromY: fromY,
    fromSize: fromSize > 0 ? fromSize : entityFireOverlayWorldSizePx(player),
    hideFireId: hideFireId != null ? hideFireId : null
  };
}

function playerIgnite(player, nowMs, source) {
  if (!playerCanCatchFire(player)) return;
  const fx = player._burnFx;
  const activeBurn =
    player._burning && fx && (fx.phase === 'attach' || fx.phase === 'active');
  player._burning = true;
  player._burnExtinguishOnNextTick = false;
  if (activeBurn) {
    if (nowMs >= player._burnUntilMs) player._burnUntilMs = nowMs + BURN_DURATION_MS;
    if (playerIsInHoldAbilityOrDive(player, nowMs)) {
      playerInterruptHoldAbilitiesForClimate(player, nowMs);
    }
    return;
  }
  player._burnUntilMs = nowMs + BURN_DURATION_MS;
  player._burnNextTickMs = nowMs;
  player._burnWaterDropsThisTick = 0;
  if (source && source.x != null && source.y != null) {
    playerStartBurnFx(
      player,
      source.x,
      source.y,
      source.size,
      source.hideFireId,
      nowMs
    );
  } else {
    playerStartBurnFx(player, player.x, player.y, entityFireOverlayWorldSizePx(player), null, nowMs);
  }
  if (!player._isOceanSnail) {
    playerInterruptHoldAbilitiesForClimate(player, nowMs);
  } else if (typeof snailConfigureBurnAfterIgnite === 'function') {
    snailConfigureBurnAfterIgnite(player, nowMs);
  }
}

function playerClearBurnState(player) {
  if (!player) return;
  player._arcticClimateBurn = false;
  player._burning = false;
  player._burnUntilMs = 0;
  player._burnNextTickMs = null;
  player._burnWaterDropsThisTick = 0;
  player._burnExtinguishOnNextTick = false;
  player._lavaDrainRemaining = 0;
  player._lavaDrainRate = 0;
}

function playerExtinguishBurn(player, nowMs) {
  if (!player) return;
  const hadFx = !!(player._burnFx && player._burnFx.phase !== 'fade');
  player._arcticClimateBurn = false;
  playerClearBurnState(player);
  if (hadFx) {
    player._burnFx.phase = 'fade';
    player._burnFx.startMs = nowMs != null ? nowMs : performance.now();
    player._burnFx.hideFireId = null;
    player._burnFx.fadeSize = entityFireOverlayWorldSizePx(player);
  }
}

function playerNotifyBurnWaterDropConsumed(player) {
  if (!player || !player._burning) return;
  player._burnWaterDropsThisTick = (player._burnWaterDropsThisTick || 0) + 1;
  if (player._burnWaterDropsThisTick >= BURN_WATER_DROPS_TO_EXTINGUISH) {
    playerExtinguishBurn(player, performance.now());
  }
}

function getEntityBurnFxDrawState(entity, nowMs) {
  const fx = entity && entity._burnFx;
  if (!fx) return null;
  const destSize = entityFireOverlayWorldSizePx(entity);
  const destX = entity.x;
  const destY = entity.y;
  if (fx.phase === 'attach') {
    const t = Math.min(1, (nowMs - fx.startMs) / FIRE_ATTACH_MS);
    const e = 1 - Math.pow(1 - t, 3);
    if (t >= 1) {
      fx.phase = 'active';
      fx.hideFireId = null;
      return { x: destX, y: destY, size: destSize, alpha: FIRE_OVERLAY_ALPHA };
    }
    return {
      x: fx.fromX + (destX - fx.fromX) * e,
      y: fx.fromY + (destY - fx.fromY) * e,
      size: fx.fromSize + (destSize - fx.fromSize) * e,
      alpha: 1 + (FIRE_OVERLAY_ALPHA - 1) * e
    };
  }
  if (fx.phase === 'fade') {
    const shrinkMs = typeof DEATH_SHRINK_MS !== 'undefined' ? DEATH_SHRINK_MS : 220;
    const disappearMs = typeof DEATH_DISAPPEAR_MS !== 'undefined' ? DEATH_DISAPPEAR_MS : 50;
    const endMult = typeof DEATH_SHRINK_END_MULT !== 'undefined' ? DEATH_SHRINK_END_MULT : 0.28;
    const fromSize = fx.fadeSize != null && fx.fadeSize > 0 ? fx.fadeSize : destSize;
    const elapsed = nowMs - fx.startMs;
    if (elapsed >= shrinkMs + disappearMs) {
      entity._burnFx = null;
      return null;
    }
    if (elapsed < shrinkMs) {
      const t = Math.max(0, Math.min(1, elapsed / shrinkMs));
      const size = fromSize + (fromSize * endMult - fromSize) * t;
      return { x: destX, y: destY, size, alpha: FIRE_OVERLAY_ALPHA };
    }
    const fadeElapsed = elapsed - shrinkMs;
    const size = fromSize * endMult;
    const alpha = FIRE_OVERLAY_ALPHA * (1 - fadeElapsed / disappearMs);
    if (alpha <= 0.01) {
      entity._burnFx = null;
      return null;
    }
    return { x: destX, y: destY, size, alpha };
  }
  return { x: destX, y: destY, size: destSize, alpha: FIRE_OVERLAY_ALPHA };
}

function getPlayerBurnFxDrawState(player, nowMs) {
  return getEntityBurnFxDrawState(player, nowMs);
}

function drawEntityBurnFx(ctx, entity, camera, timeSec, nowMs) {
  if (!ctx || !entity || !camera) return;
  const st = getEntityBurnFxDrawState(entity, nowMs != null ? nowMs : performance.now());
  if (!st) return;
  const img = typeof TileTextures !== 'undefined' ? TileTextures.fire : null;
  if (!img || typeof drawFireSprite !== 'function') return;
  const scale = camera.scale;
  const cx = (st.x - camera.x) * scale + ctx.canvas.width / 2;
  const cy = (st.y - camera.y) * scale + ctx.canvas.height / 2;
  const fireH = st.size * scale;
  const fireW = fireSpriteWidthFromHeight(fireH);
  const diagOff = entityBurnFireDiagOffsetWorld(entity) * scale;
  const deathAlpha = entity._died && entity._deathDrawAlpha != null ? entity._deathDrawAlpha : 1;
  const alpha = st.alpha * deathAlpha;
  drawFireSprite(ctx, img, cx - diagOff, cy - diagOff, fireW, fireH, timeSec, alpha, 0, false);
  drawFireSprite(ctx, img, cx + diagOff, cy + diagOff, fireW, fireH, timeSec, alpha, 0, false);
}

function drawPlayerBurnFx(ctx, player, camera, timeSec, nowMs) {
  drawEntityBurnFx(ctx, player, camera, timeSec, nowMs);
}

function playerIncomingDamageMult(player, nowMs) {
  if (!playerShellAbilityActive(player)) return 1;
  const blend = getShellSpeedBlend(
    player._abilityFx,
    nowMs != null ? nowMs : performance.now(),
    player.animal
  );
  if (blend <= 0.001) return 1;
  return 1 - 0.5 * Math.min(1, blend);
}

function getHealthDamageChunk(player) {
  if (!player || !(player.health > 0)) return 0;
  const chunk = Math.min(player.health, HEALTH_DAMAGE_PER_TICK);
  return chunk * playerIncomingDamageMult(player, performance.now());
}

function startEntityDamageFlash(entity, nowMs) {
  if (!entity) return;
  const now = nowMs != null ? nowMs : performance.now();
  entity._damageFlashStartMs = now;
  entity._damageFlashUntilMs = now + DAMAGE_FLASH_DURATION_MS;
  if (entity.animal != null) entity._lastHealthDamageMs = now;
  if (entity === game.player) octopusOnPlayerCombatDamage(entity, now);
}

function getEntityDamageFlashAlpha(entity, nowMs) {
  if (!entity || entity._damageFlashUntilMs == null) return 0;
  const now = nowMs != null ? nowMs : performance.now();
  const start = entity._damageFlashStartMs || now;
  const duration = DAMAGE_FLASH_DURATION_MS;
  const elapsed = now - start;
  if (elapsed >= duration || elapsed < 0) return 0;
  const t = elapsed / duration;
  const peak = 0.52;
  if (t < 0.38) return (t / 0.38) * peak;
  return (1 - (t - 0.38) / 0.62) * peak;
}

/** Red hurt mask inside the inner collision disk (inside the green contour ring). */
function drawEntityDamageFlashRing(ctx, cx, cy, innerRadiusPx, alpha) {
  if (alpha <= 0.001 || !(innerRadiusPx > 0)) return;
  const r = innerRadiusPx * 0.94;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = 'rgba(220, 36, 36, 0.88)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function playerStartLavaDamagePulse(player) {
  if (!player || player.maxHealth <= 0 || player._died) return;
  const chunk = getHealthDamageChunk(player);
  if (!(chunk > 0)) return;
  startEntityDamageFlash(player, performance.now());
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
  if (
    player.health <= 0.02 &&
    !(player._smoothDamageRemaining > 0) &&
    !(player._lavaDrainRemaining > 0)
  ) {
    return 0;
  }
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

function playerIsHealthRegening(player, nowMs) {
  if (!player || player._died || !(player.maxHealth > 0)) return false;
  if (player.health >= player.maxHealth - 0.02) return false;
  const now = nowMs != null ? nowMs : performance.now();
  if (
    playerIsArcticFrozen(player, now) ||
    playerIsStunned(player, now) ||
    playerIsArcticLandBurning(player, now)
  ) {
    return false;
  }
  if (playerIsOnHealingStone(player)) return true;
  if (player._lavaDrainRemaining > 0) return false;
  if (player._smoothDamageRemaining > 0 || player._eatPull) return false;
  if (playerIsBurning(player) || playerTakesLavaDamage(player, game.map)) return false;
  if (playerHasNoWaterHealthDrain(player)) return false;
  return true;
}

/** Smooth fill display (XP-style ease) toward current health ratio. */
function updatePlayerHealthBarFill(player, nowMs) {
  const ch = ensurePlayerHealthHud(player);
  const target =
    player.maxHealth > 0 ? Math.max(0, Math.min(1, player.health / player.maxHealth)) : 0;
  const now = nowMs != null ? nowMs : performance.now();
  /** Ability and bite drains tick HP every frame — the bar follows that immediately. */
  if (player._smoothDamageRemaining > 0 || player._lavaDrainRemaining > 0) {
    ch._lockTargetUntilMs = null;
    ch.value = target;
    ch.from = target;
    ch.target = target;
    ch.startMs = null;
    ch._animMs = null;
    return ch.value;
  }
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
  if (!locked && playerIsHealthRegening(player, now)) {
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

function poisonPulseBlend(timeSec, phaseRad) {
  const s = Math.sin(timeSec * POISON_PULSE_RAD_PER_SEC + (phaseRad || 0));
  return (s + 1) * 0.5;
}

function entityPoisonImmune(entity) {
  const animal = entity && entity.animal;
  return !!(animal && POISON_IMMUNE_ANIMALS[animal]);
}

function playerIsPoisoned(player, nowMs) {
  if (!player || entityPoisonImmune(player)) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return player._poisonUntilMs != null && now < player._poisonUntilMs;
}

function entityIsPoisoned(entity, nowMs) {
  if (!entity || entity._died || entityPoisonImmune(entity)) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return entity._poisonUntilMs != null && now < entity._poisonUntilMs;
}

function entityPoisonAuraAlpha(entity, timeSec, nowMs) {
  if (!entityIsPoisoned(entity, nowMs)) return 0;
  const phase = (entity.x || 0) * 0.012 + (entity.y || 0) * 0.009;
  const blend = poisonPulseBlend(timeSec, phase);
  return (
    POISON_AURA_BLINK_ALPHA_MIN +
    (POISON_AURA_BLINK_ALPHA_MAX - POISON_AURA_BLINK_ALPHA_MIN) * blend
  );
}

function entityPoisonContourColor(baseColor, entity, timeSec, nowMs) {
  if (!entityIsPoisoned(entity, nowMs)) return baseColor;
  return POISON_AURA_RING_COLOR;
}

function poisonHealthDrainPerSecForDuration(maxHealth, durationMs) {
  const maxH = maxHealth > 0 ? maxHealth : 5;
  const dur = durationMs != null && durationMs > 0 ? durationMs : POISON_DURATION_MS;
  return (maxH * POISON_DRAIN_MAX_HP_FRAC) / (dur / 1000);
}

function playerHoldStyleAbilityActive(player, nowMs) {
  if (!player) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return (
    playerChargeAbilityActive(player) ||
    playerInflateAbilityActive(player) ||
    playerShellAbilityActive(player) ||
    playerSpiderWebAbilityActive(player) ||
    playerCobraVenomAbilityActive(player) ||
    playerYetiHoldActive(player) ||
    playerOctopusDisguiseHoldActive(player) ||
    !!player._moleDigging
  );
}

function playerIsInHoldAbilityOrDive(player, nowMs) {
  return !!(
    player &&
    (playerHoldStyleAbilityActive(player, nowMs) ||
      player.diving ||
      playerExtraBoostActive(player) ||
      playerRoarAbilityLocksMove(player) ||
      playerYetiFreezeWaveLocksMove(player))
  );
}

function playerInterruptHoldAbilities(player, nowMs, opts) {
  if (!player) return;
  const now = nowMs != null ? nowMs : performance.now();
  const startCooldown = !!(opts && opts.startCooldown);
  const hadHold =
    playerHoldStyleAbilityActive(player, now) ||
    !!player.diving ||
    playerExtraBoostActive(player);
  if (!hadHold) return;

  if (playerExtraBoostActive(player)) finishExtraBoostAbility(player, now, startCooldown);

  if (playerSpiderWebAbilityActive(player)) {
    stopSpiderWebAbility(player, now, startCooldown);
    if (startCooldown) player._webBlockedUntilRmbRelease = true;
  }

  if (playerRoarAbilityLocksMove(player)) finishRoarAbility(player, now, startCooldown);

  if (playerCobraVenomAbilityActive(player)) {
    stopCobraVenomAbility(player, now, startCooldown);
    if (startCooldown) player._cobraVenomBlockedUntilRelease = true;
  }

  if (playerYetiHoldActive(player)) {
    if (startCooldown) finishYetiHoldAndCast(player, now);
    else stopYetiHoldWithoutCast(player, now);
    if (startCooldown) player._yetiBlockedUntilRelease = true;
  }

  if (playerOctopusDisguiseHoldActive(player)) {
    stopOctopusDisguiseHold(player, now, startCooldown);
    if (startCooldown) player._octopusDisguiseBlockedUntilRelease = true;
  }

  if (playerChargeAbilityActive(player)) {
    stopChargeAbility(player, now, startCooldown);
    if (startCooldown) player._chargeBlockedUntilRmbRelease = true;
  }

  if (playerInflateAbilityActive(player)) {
    if (startCooldown) {
      const scale = getPlayerInflateScale(player, now);
      beginInflateDeflate(player, now, scale, true);
      if (player._abilityFx) player._abilityFx._climateInterruptCooldown = true;
    } else {
      stopInflateAbility(player, now, false);
    }
  }

  if (playerShellAbilityActive(player)) {
    beginShellTuckOut(player, now, true);
    if (startCooldown) {
      player._abilityCooldownUntilMs = now + CHARGE_ABILITY_COOLDOWN_MS;
      player._abilityCooldownTotalMs = CHARGE_ABILITY_COOLDOWN_MS;
      player.abilityCooldown = CHARGE_ABILITY_COOLDOWN_MS / 1000;
    }
  }

  if (player.diving) {
    if (player._moleDigging) {
      playerStopDive(
        player,
        now,
        startCooldown ? { blockUntilRelease: true } : { interruptHold: true }
      );
      if (startCooldown) player._digBlockedUntilRelease = true;
    } else {
      playerStopDive(player, now);
    }
  }

  game._abilityInputPendingFireMs = null;
  playerClearPendingDiveAfterInstantAbility(player);
  player._skipDiveUntilRmbRelease = false;
  player._diveHoldResume = false;
  if (!startCooldown) {
    player._chargeBlockedUntilRmbRelease = false;
    player._inflateBlockedUntilRelease = false;
    player._shellBlockedUntilRelease = false;
    player._digBlockedUntilRelease = false;
    player._webBlockedUntilRmbRelease = false;
  }
}

function playerInterruptHoldAbilitiesForClimate(player, nowMs) {
  playerInterruptHoldAbilities(player, nowMs, { startCooldown: true });
}

function playerIsStunned(entity, nowMs) {
  if (!entity || entity._died) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return entity._stunUntilMs != null && now < entity._stunUntilMs;
}

function updateEntityStunTimer(entity, nowMs) {
  if (!entity) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (entity._stunUntilMs != null && now >= entity._stunUntilMs) {
    entity._stunUntilMs = null;
    entity._stunAuraStartMs = null;
    entity.stunned = 0;
  } else if (playerIsStunned(entity, now)) {
    entity.stunned = 1;
  }
}

/** While frozen or stunned, other stun/freeze abilities (not snowballs) cannot affect this entity. */
function entityImmuneToStunFreezeCcAbilities(entity, nowMs) {
  return playerIsArcticFrozen(entity, nowMs) || playerIsStunned(entity, nowMs);
}

function playerCcBlocksAbilityAndDive(player, nowMs) {
  if (!player || player._died) return false;
  return (
    playerIsBurning(player) || playerIsArcticFrozen(player, nowMs) || playerIsStunned(player, nowMs)
  );
}

function playerClimateBlocksHoldInput(player, nowMs) {
  return playerCcBlocksAbilityAndDive(player, nowMs);
}

function playerShouldInterruptHoldAbilitiesForClimate(player, nowMs) {
  return playerClimateBlocksHoldInput(player, nowMs);
}

function playerShouldInterruptHoldAbilitiesForLowWater(player) {
  if (!player) return false;
  return playerUsesWaterSystem(player) && player.water <= WATER_LOW_THRESHOLD;
}

function playerInterruptAbilitiesForPoison(player, nowMs) {
  if (!player || !playerIsPoisoned(player, nowMs)) return;
  playerInterruptHoldAbilities(player, nowMs);
}

function entityApplyPoison(entity, nowMs, durationMs) {
  if (!entity || entity._died || entityPoisonImmune(entity)) return false;
  const now = nowMs != null ? nowMs : performance.now();
  const dur = durationMs != null && durationMs > 0 ? durationMs : POISON_DURATION_MS;
  entity._poisonUntilMs = now + dur;
  entity.poisoned = 1;
  entity._poisonDrainPerSec = poisonHealthDrainPerSecForDuration(entity.maxHealth, dur);
  if (entity === game.player) playerInterruptAbilitiesForPoison(entity, now);
  return true;
}

function updateEntityPoisonTimers(entity, nowMs) {
  if (!entity) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (entity._poisonUntilMs != null && now >= entity._poisonUntilMs) {
    entity._poisonUntilMs = null;
    entity.poisoned = 0;
    entity._poisonDrainPerSec = null;
  }
}

function entityBeginCobwebTrapPoison(entity, nowMs) {
  if (!entity || entity._died || entityPoisonImmune(entity)) return false;
  const now = nowMs != null ? nowMs : performance.now();
  entity._poisonUntilMs = now + 60000;
  entity.poisoned = 1;
  entity._poisonDrainPerSec = poisonHealthDrainPerSecForDuration(
    entity.maxHealth,
    COBWEB_PREY_POISON_DURATION_MS
  );
  if (entity === game.player) playerInterruptAbilitiesForPoison(entity, now);
  return true;
}

function entityRefreshCobwebTrapPoison(entity, nowMs) {
  if (!entity || entity._died || entityPoisonImmune(entity)) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (entity._poisonUntilMs == null || now >= entity._poisonUntilMs - 400) {
    entity._poisonUntilMs = now + 600;
    entity.poisoned = 1;
  }
}

function schedulePoisonAfterCobwebRelease(entity, prey, nowMs) {
  if (!entity || !prey || !prey._cobwebPoisonStarted || entityPoisonImmune(entity)) return;
  const now = nowMs != null ? nowMs : performance.now();
  entity._poisonUntilMs = now + COBWEB_PREY_POISON_TAIL_AFTER_RELEASE_MS;
  entity.poisoned = 1;
  entity._poisonDrainPerSec = poisonHealthDrainPerSecForDuration(
    entity.maxHealth,
    COBWEB_PREY_POISON_DURATION_MS
  );
}

function updateCobwebPreyPoison(entity, prey, nowMs) {
  if (!entity || !prey || prey.phase !== 'caught' || prey.startMs == null || prey.fadeStartMs != null) {
    return;
  }
  const elapsed = nowMs - prey.startMs;
  if (elapsed < COBWEB_PREY_POISON_AFTER_CAUGHT_MS) return;
  if (!prey._cobwebPoisonStarted) {
    if (entityBeginCobwebTrapPoison(entity, nowMs)) prey._cobwebPoisonStarted = true;
  } else {
    entityRefreshCobwebTrapPoison(entity, nowMs);
  }
}

function drawPoisonContactAuraRing(ctx, greenOuterRadius, ringThickness, alpha) {
  if (alpha <= 0.001) return;
  const auraOuterRadius = greenOuterRadius + ringThickness;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = POISON_AURA_RING_COLOR;
  ctx.beginPath();
  ctx.arc(0, 0, auraOuterRadius, 0, Math.PI * 2);
  ctx.arc(0, 0, greenOuterRadius, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  ctx.restore();
}

function drawPoisonContactAuraMask(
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
  const auraOuterRadius = greenOuterRadius;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha * 1.22);
  ctx.beginPath();
  ctx.arc(0, 0, auraOuterRadius, 0, Math.PI * 2);
  ctx.clip();
  ctx.beginPath();
  ctx.rect(imgOffsetX, imgOffsetY, drawW, drawH);
  ctx.clip();
  ctx.fillStyle = POISON_AURA_MASK_RGBA;
  ctx.fillRect(imgOffsetX, imgOffsetY, drawW, drawH);
  ctx.restore();
}

function drawClimateContactAuraMask(
  ctx,
  greenOuterRadius,
  ringThickness,
  imgOffsetX,
  imgOffsetY,
  drawW,
  drawH,
  alpha,
  rgba
) {
  if (alpha <= 0.001) return;
  const auraOuterRadius = greenOuterRadius + ringThickness;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha * 1.22);
  ctx.beginPath();
  ctx.arc(0, 0, auraOuterRadius, 0, Math.PI * 2);
  ctx.clip();
  ctx.beginPath();
  ctx.rect(imgOffsetX, imgOffsetY, drawW, drawH);
  ctx.clip();
  ctx.fillStyle = rgba;
  ctx.fillRect(imgOffsetX, imgOffsetY, drawW, drawH);
  ctx.restore();
}

function drawArcticFreezeContactAuraMask(
  ctx,
  contourOuterRadius,
  ringThickness,
  imgOffsetX,
  imgOffsetY,
  drawW,
  drawH,
  alpha
) {
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, alpha * 1.22);
  ctx.beginPath();
  ctx.arc(0, 0, contourOuterRadius, 0, Math.PI * 2);
  ctx.clip();
  ctx.beginPath();
  ctx.rect(imgOffsetX, imgOffsetY, drawW, drawH);
  ctx.clip();
  ctx.fillStyle = ARCTIC_FREEZE_MASK_RGBA;
  ctx.fillRect(imgOffsetX, imgOffsetY, drawW, drawH);
  ctx.restore();
}

function playerClimateDamageMaxHealth(player) {
  if (!player) return 5;
  const target =
    typeof getPlayerMaxHealthTarget === 'function' ? getPlayerMaxHealthTarget(player) : null;
  if (target != null && target > 0) return target;
  return player.maxHealth > 0 ? player.maxHealth : 5;
}

function entityClimateDamageRefMaxHealth(entity) {
  if (!entity) return 0;
  if (entity._isOceanSnail) {
    if (typeof snailEnsureHealth === 'function') snailEnsureHealth(entity);
    return entity.maxHealth > 0
      ? entity.maxHealth
      : typeof snailMaxHealth === 'function'
        ? snailMaxHealth()
        : 10;
  }
  return playerClimateDamageMaxHealth(entity);
}

function entityApplyClimateMaxHealthDamage(entity, frac, nowMs) {
  if (!entity || entity._died || !(frac > 0)) return;
  const refMax = entityClimateDamageRefMaxHealth(entity);
  if (!(refMax > 0)) return;
  const dmg = refMax * frac;
  if (dmg <= 0) return;
  const prev = entity.health != null ? entity.health : refMax;
  entity.health = Math.max(0, prev - dmg);
  const lost = prev - entity.health;
  if (lost <= 1e-6) return;
  const now = nowMs != null ? nowMs : performance.now();
  startEntityDamageFlash(entity, now);
  if (entity._isOceanSnail) {
    entity._healthBarShown = true;
    if (typeof foodUpdateDestructibleHealthBarDisplay === 'function') {
      foodUpdateDestructibleHealthBarDisplay(entity, 1 / 60);
    }
    if (
      entity.health <= 0 &&
      !entity._eatPull &&
      !entity._died &&
      typeof snailBeginDeath === 'function'
    ) {
      snailBeginDeath(entity, now);
    }
    return;
  }
  const ch = ensurePlayerHealthHud(entity);
  const barMax = entity.maxHealth > 0 ? entity.maxHealth : refMax;
  const ratio = barMax > 0 ? Math.max(0, Math.min(1, entity.health / barMax)) : 0;
  ch.target = ratio;
  ch.value = ratio;
  ch.from = ratio;
  ch.startMs = now;
  ch._animMs = 0;
  ch._lockTargetUntilMs = null;
  entity._healthBarShown = true;
  entity._lastHealthDamageMs = now;
  entity._healthBarFadeInStartMs = now;
  entity._healthBarFadeInDurationMs =
    typeof HEALTH_BAR_FADE_IN_MS !== 'undefined' ? HEALTH_BAR_FADE_IN_MS : 320;
}

function playerApplyClimateMaxHealthDamage(player, frac, nowMs) {
  entityApplyClimateMaxHealthDamage(player, frac, nowMs);
}

function playerIsArcticFrozen(player, nowMs) {
  if (!player || player._died) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return player._arcticFreezeUntilMs != null && now < player._arcticFreezeUntilMs;
}

/** Snowball freeze is timed, not cleared by leaving the arctic or being an arctic animal. */
function entitySnowballFreezeActive(entity, nowMs) {
  if (!entity || entity._snowballFreezeUntilMs == null) return false;
  const now = nowMs != null ? nowMs : performance.now();
  if (now >= entity._snowballFreezeUntilMs) {
    entity._snowballFreezeUntilMs = null;
    return false;
  }
  return true;
}

function entityKeepSnowballFreeze(entity, nowMs) {
  if (!entitySnowballFreezeActive(entity, nowMs)) return false;
  entity._arcticFreezeUntilMs = entity._snowballFreezeUntilMs;
  return true;
}

function playerIsArcticLandBurning(player, nowMs) {
  if (!player || player._died) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return player._arcticLandBurnUntilMs != null && now < player._arcticLandBurnUntilMs;
}

function playerClimateDebuffSpeedMult(player, nowMs) {
  if (playerIsArcticFrozen(player, nowMs) || playerIsStunned(player, nowMs)) {
    return ARCTIC_FREEZE_MOVE_SPEED_MULT;
  }
  return 1;
}

function entityCcMaxMoveSpeedPx(entity, map, nowMs) {
  const mult = playerClimateDebuffSpeedMult(entity, nowMs);
  if (mult >= 0.999) return null;
  let terrain = 1;
  if (map && entity && typeof getPlayerTerrainSpeedMultiplier === 'function') {
    terrain = getPlayerTerrainSpeedMultiplier(entity, map);
  }
  return TILE_SIZE * 3 * mult * terrain;
}

function entityEnforceCcMoveSpeedLimit(entity, map, nowMs) {
  const cap = entityCcMaxMoveSpeedPx(entity, map, nowMs);
  if (cap == null || !(cap > 0) || !entity) return;
  const clampPair = (vx, vy) => {
    const mx = vx || 0;
    const my = vy || 0;
    const mag = Math.hypot(mx, my);
    if (mag <= cap) return { x: mx, y: my };
    const s = cap / mag;
    return { x: mx * s, y: my * s };
  };
  if ((entity.currentMoveSpeed || 0) > cap) entity.currentMoveSpeed = cap;
  const v = clampPair(entity.vx, entity.vy);
  entity.vx = v.x;
  entity.vy = v.y;
  const ice = clampPair(entity.iceVx, entity.iceVy);
  entity.iceVx = ice.x;
  entity.iceVy = ice.y;
}

/**
 * @param {{ fromCcAbility?: boolean, ignoreCcImmunity?: boolean }} opts
 * fromCcAbility: player ability (not climate). ignoreCcImmunity: snowballs still apply on frozen/stunned targets.
 */
function entityStartArcticFreeze(entity, nowMs, opts) {
  if (!entity || entity._died) return false;
  const options = opts || {};
  if (
    options.fromCcAbility &&
    !options.ignoreCcImmunity &&
    entityImmuneToStunFreezeCcAbilities(entity, nowMs)
  ) {
    return false;
  }
  const now = nowMs != null ? nowMs : performance.now();
  const alreadyFrozen = entity._arcticFreezeUntilMs != null && now < entity._arcticFreezeUntilMs;
  if (!alreadyFrozen || entity._arcticFreezeAuraStartMs == null) entity._arcticFreezeAuraStartMs = now;
  const climateUntil = now + ARCTIC_FREEZE_DURATION_MS;
  const snowUntil =
    entity._snowballFreezeUntilMs != null && entity._snowballFreezeUntilMs > now
      ? entity._snowballFreezeUntilMs
      : 0;
  entity._arcticFreezeUntilMs = Math.max(climateUntil, snowUntil);
  entity._arcticFreezeNextMs = now + ARCTIC_FREEZE_INTERVAL_MS;
  if (entity._dashPeakSpeed > 0) playerCancelDash(entity);
  const moveMap = typeof game !== 'undefined' ? game.map : null;
  entityEnforceCcMoveSpeedLimit(entity, moveMap, now);
  entityApplyClimateMaxHealthDamage(entity, ARCTIC_FREEZE_DAMAGE_MAX_HP_FRAC, now);
  if (!entity._isOceanSnail) {
    playerInterruptHoldAbilitiesForClimate(entity, now);
  }
  return true;
}

/**
 * @param {{ fromCcAbility?: boolean, ignoreCcImmunity?: boolean }} opts
 */
function entityStartStun(entity, nowMs, opts) {
  if (!entity || entity._died) return false;
  const options = opts || {};
  if (
    options.fromCcAbility !== false &&
    !options.ignoreCcImmunity &&
    entityImmuneToStunFreezeCcAbilities(entity, nowMs)
  ) {
    return false;
  }
  const now = nowMs != null ? nowMs : performance.now();
  const duration =
    options.durationMs > 0 ? options.durationMs : STUN_DURATION_MS;
  const until = now + duration;
  const alreadyStunned = entity._stunUntilMs != null && now < entity._stunUntilMs;
  if (!alreadyStunned || entity._stunAuraStartMs == null) entity._stunAuraStartMs = now;
  entity._stunUntilMs =
    entity._stunUntilMs != null ? Math.max(entity._stunUntilMs, until) : until;
  entity.stunned = 1;
  if (entity._dashPeakSpeed > 0) playerCancelDash(entity);
  const moveMap = typeof game !== 'undefined' ? game.map : null;
  entityEnforceCcMoveSpeedLimit(entity, moveMap, now);
  if (!entity._isOceanSnail) {
    playerInterruptHoldAbilitiesForClimate(entity, now);
  }
  return true;
}

/** Stun-only offensive abilities (no knockback); see animal-abilities.md. */
const ABILITY_STUN_NO_KNOCKBACK_ANIMALS = {
  squid: true,
  jellyfish: true,
  stingray: true,
  wolf: true,
  gorilla: true,
  octopus: true,
  shark: true,
  killer_whale: true,
  kraken: true
};

function playerUsesStunOnlyAbility(animal) {
  return !!(animal && ABILITY_STUN_NO_KNOCKBACK_ANIMALS[animal]);
}

function entityApplyStunOnlyAbilityHit(target, nowMs) {
  if (!target || target._died) return false;
  if (entityImmuneToStunFreezeCcAbilities(target, nowMs)) return false;
  return entityStartStun(target, nowMs, { fromCcAbility: true });
}

function entityReleaseSquidInkStunFromPuddle(entity, puddle) {
  if (!entity) return;
  if (entity._squidInkStunSources) {
    entity._squidInkStunSources.delete(puddle);
    if (entity._squidInkStunSources.size === 0) entity._squidInkStunSources = null;
  }
  if (
    entity._stunFromSquidInk &&
    (!entity._squidInkStunSources || entity._squidInkStunSources.size === 0)
  ) {
    entity._stunUntilMs = null;
    entity._stunAuraStartMs = null;
    entity.stunned = 0;
    entity._stunFromSquidInk = false;
  }
}

function squidInkPuddleEndStunForTargets(puddle) {
  if (!puddle || !puddle.affectedTargets) return;
  for (const target of puddle.affectedTargets) {
    entityReleaseSquidInkStunFromPuddle(target, puddle);
  }
  puddle.affectedTargets.clear();
}

function entityIsImmuneToSquidInk(entity) {
  if (!entity || !entity.animal) return false;
  return !!(SQUID_INK_IMMUNE_ANIMALS[entity.animal]);
}

function entityReleaseCauseWaveStunFromWave(entity, wave) {
  if (!entity) return;
  if (entity._causeWaveStunSources) {
    entity._causeWaveStunSources.delete(wave);
    if (entity._causeWaveStunSources.size === 0) entity._causeWaveStunSources = null;
  }
  if (
    entity._stunFromCauseWave &&
    (!entity._causeWaveStunSources || entity._causeWaveStunSources.size === 0)
  ) {
    entity._stunUntilMs = null;
    entity._stunAuraStartMs = null;
    entity.stunned = 0;
    entity._stunFromCauseWave = false;
  }
}

function causeWaveEndStunForTargets(wave) {
  if (!wave || !wave.affectedTargets) return;
  for (const target of wave.affectedTargets) {
    entityReleaseCauseWaveStunFromWave(target, wave);
  }
  wave.affectedTargets.clear();
}

function causeWaveRegisterAffectedTarget(wave, target) {
  if (!wave || !target || target._died) return;
  if (!wave.affectedTargets) wave.affectedTargets = new Set();
  wave.affectedTargets.add(target);
}

/** True while an active cause wave still owns this entity (only wave drift should move it). */
function entityCauseWavePushActive(entity, nowMs) {
  if (!entity || entity._died) return false;
  const list = game.causeWaves;
  if (!list || !list.length) return false;
  const now = nowMs != null ? nowMs : performance.now();
  for (let i = 0; i < list.length; i++) {
    const wave = list[i];
    if (!wave || wave.alpha == null || wave.alpha <= 0.001) continue;
    const age = now - wave.startMs;
    if (age >= CAUSE_WAVE_TRAVEL_MS + CAUSE_WAVE_FADEOUT_MS) continue;
    if (wave.affectedTargets && wave.affectedTargets.has(entity)) return true;
  }
  return false;
}

/** Kraken pull: lower-tier targets inside a live whirlpool are moved only by that pull. */
function entityKrakenWhirlpoolPullActive(entity, nowMs) {
  if (!entity || entity._died) return false;
  const list = game.krakenWhirlpools;
  if (!list || !list.length) return false;
  const now = nowMs != null ? nowMs : performance.now();
  if (
    typeof krakenWhirlpoolTargetTier === 'function' &&
    typeof KRAKEN_WHIRLPOOL_SOURCE_TIER !== 'undefined' &&
    krakenWhirlpoolTargetTier(entity) >= KRAKEN_WHIRLPOOL_SOURCE_TIER
  ) {
    return false;
  }
  for (let i = 0; i < list.length; i++) {
    const instance = list[i];
    if (!instance || krakenWhirlpoolLifetimeExpired(instance, now)) continue;
    if (krakenWhirlpoolVisualAlpha(instance, now) <= 0.001) continue;
    if (krakenWhirlpoolHitsEntity(instance, entity, now)) return true;
  }
  return false;
}

/**
 * True while another player's ability is what moves this entity.
 * Collision may block the other body, but must not change this position.
 */
function entityAbilityDisplacementActive(entity, nowMs) {
  if (!entity || entity._died || entity._eatPull) return false;
  const now = nowMs != null ? nowMs : performance.now();
  if (entityCauseWavePushActive(entity, now)) return true;
  if (typeof entityAbilityKnockbackBlocksLocomotion === 'function' && entityAbilityKnockbackBlocksLocomotion(entity)) {
    return true;
  }
  if (entityKrakenWhirlpoolPullActive(entity, now)) return true;
  return false;
}

/** While the wave exists, keep everyone it has touched stunned (cleared when the wave vanishes). */
function refreshCauseWaveStunForWave(wave, nowMs) {
  if (!wave || wave.alpha <= 0.001 || !wave.affectedTargets || !wave.affectedTargets.size) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (const target of wave.affectedTargets) {
    if (!target || target._died) continue;
    if (entityImmuneToStunFreezeCcAbilities(target, now)) continue;
    if (!target._causeWaveStunSources) target._causeWaveStunSources = new Set();
    target._causeWaveStunSources.add(wave);
    target._stunFromCauseWave = true;
    entityStartStun(target, now, { fromCcAbility: true, durationMs: STUN_HOLD_DURATION_MS });
  }
}

/** Squid ink — refresh stun each tick while the target overlaps the puddle collider. */
function entityApplySquidInkStunWhileInside(target, nowMs, puddle) {
  if (!target || target._died || !puddle) return false;
  if (entityIsImmuneToSquidInk(target)) return false;
  if (!puddle.affectedTargets) puddle.affectedTargets = new Set();
  puddle.affectedTargets.add(target);
  if (!target._squidInkStunSources) target._squidInkStunSources = new Set();
  target._squidInkStunSources.add(puddle);
  target._stunFromSquidInk = true;
  return entityStartStun(target, nowMs, {
    fromCcAbility: true,
    ignoreCcImmunity: true,
    durationMs: STUN_HOLD_DURATION_MS
  });
}

function entityReleaseKrakenWhirlpoolStunFromInstance(entity, instance) {
  if (!entity) return;
  if (entity._krakenWhirlpoolStunSources) {
    entity._krakenWhirlpoolStunSources.delete(instance);
    if (entity._krakenWhirlpoolStunSources.size === 0) entity._krakenWhirlpoolStunSources = null;
  }
  if (
    entity._stunFromKrakenWhirlpool &&
    (!entity._krakenWhirlpoolStunSources || entity._krakenWhirlpoolStunSources.size === 0)
  ) {
    entity._stunUntilMs = null;
    entity._stunAuraStartMs = null;
    entity.stunned = 0;
    entity._stunFromKrakenWhirlpool = false;
  }
}

function krakenWhirlpoolEndStunForTargets(instance) {
  if (!instance || !instance.stunnedTargets) return;
  for (const target of instance.stunnedTargets) {
    entityReleaseKrakenWhirlpoolStunFromInstance(target, instance);
  }
  instance.stunnedTargets.clear();
}

function entityApplyKrakenWhirlpoolStunWhileInside(target, nowMs, instance) {
  if (!target || target._died || !instance) return false;
  if (!instance.stunnedTargets) instance.stunnedTargets = new Set();
  instance.stunnedTargets.add(target);
  if (!target._krakenWhirlpoolStunSources) target._krakenWhirlpoolStunSources = new Set();
  target._krakenWhirlpoolStunSources.add(instance);
  target._stunFromKrakenWhirlpool = true;
  return entityStartStun(target, nowMs, {
    fromCcAbility: true,
    ignoreCcImmunity: true,
    durationMs: STUN_HOLD_DURATION_MS
  });
}

/** Animals whose offensive abilities knock back targets (see animal-abilities.md). */
const ABILITY_KNOCKBACK_ANIMALS = {
  fox: true,
  arctic_fox: true,
  muskox: true,
  donkey: true,
  zebra: true,
  lion: true,
  pufferfish: true,
  bear: true,
  swordfish: true,
  polar_bear: true,
  rhino: true,
  hippo: true,
  sabertooth_tiger: true,
  elephant: true,
  blue_whale: true
};

const ENTITY_KNOCKBACK_STILL_SPEED = 8;
const ENTITY_KNOCKBACK_MIN_STRENGTH = 0.28;

function playerUsesAbilityKnockback(animal) {
  return !!(animal && ABILITY_KNOCKBACK_ANIMALS[animal]);
}

/**
 * River-style coupling: still or moving with knock → full strength; moving against → weaker.
 * Uses velocity, then ice velocity, then facing × currentMoveSpeed when nearly still.
 */
function entityKnockbackStrengthFactor(entity, knockNx, knockNy) {
  if (!entity) return 1;
  let vx = entity.vx || 0;
  let vy = entity.vy || 0;
  let mag = Math.hypot(vx, vy);
  if (mag < ENTITY_KNOCKBACK_STILL_SPEED && entity.iceVx != null) {
    vx = entity.iceVx || 0;
    vy = entity.iceVy || 0;
    mag = Math.hypot(vx, vy);
  }
  if (mag < ENTITY_KNOCKBACK_STILL_SPEED && (entity.currentMoveSpeed || 0) > ENTITY_KNOCKBACK_STILL_SPEED) {
    const phi = entity.angle + Math.PI / 2;
    vx = Math.cos(phi) * entity.currentMoveSpeed;
    vy = Math.sin(phi) * entity.currentMoveSpeed;
    mag = entity.currentMoveSpeed;
  }
  if (mag < ENTITY_KNOCKBACK_STILL_SPEED) return 1;
  const cosKnock = (vx / mag) * knockNx + (vy / mag) * knockNy;
  return 0.5 + 0.5 * cosKnock;
}

function entityAbilityKnockbackMode(attacker) {
  if (!attacker) return 'ram';
  if (typeof destructibleBiteKnockMode === 'function') {
    const dashing =
      typeof playerIsDashActive === 'function' ? playerIsDashActive(attacker) : false;
    return destructibleBiteKnockMode(attacker, dashing);
  }
  return 'ram';
}

function entityKnockDirectionAwayFrom(attacker, target) {
  const ac = attacker && typeof attacker.getCenter === 'function' ? attacker.getCenter() : attacker;
  const tc = target && typeof target.getCenter === 'function' ? target.getCenter() : target;
  if (!ac || !tc) return null;
  const dx = tc.x - ac.x;
  const dy = tc.y - ac.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return null;
  return { nx: dx / d, ny: dy / d };
}

function entityAbilityKnockColliderRadius(entity, map) {
  if (entity && entity._isOceanSnail && typeof snailCollisionRadiusPx === 'function') {
    return snailCollisionRadiusPx((map && map.tileSize) || TILE_SIZE);
  }
  if (entity && entity.animal && typeof getPlayerHillContourRadius === 'function') {
    return getPlayerHillContourRadius(entity);
  }
  const nowMs = performance.now();
  if (typeof entityContourRadiusWorld === 'function') return entityContourRadiusWorld(entity, nowMs);
  return TILE_SIZE;
}

function entityAbilityKnockbackBlocksLocomotion(entity) {
  return !!(entity && entity._abilityKnockback && entity._destructibleBiteFlight);
}

/**
 * Ability knockback — same bite-flight integrator as mushroom bush/conch/snail HP knocks
 * (ramp cruise, fire-style decel, short coast). Scales impulse by entityKnockbackStrengthFactor.
 */
function entityApplyAbilityKnockback(entity, knockNx, knockNy, options) {
  if (!entity || entity._died) return false;
  if (typeof destructibleObstacleBeginBiteFlight !== 'function') return false;
  const mag = Math.hypot(knockNx, knockNy);
  if (mag < 1e-6) return false;
  const nx = knockNx / mag;
  const ny = knockNy / mag;
  const opts = options || {};
  const rawFactor = entityKnockbackStrengthFactor(entity, nx, ny);
  const minF =
    opts.minStrength != null
      ? opts.minStrength
      : opts.travelTiles != null
        ? 1
        : ENTITY_KNOCKBACK_MIN_STRENGTH;
  const strength = Math.max(minF, rawFactor);
  const mode = opts.mode || 'ram';
  if (typeof playerCancelDash === 'function') playerCancelDash(entity);
  if (typeof destructibleObstacleAbortBiteCoast === 'function') destructibleObstacleAbortBiteCoast(entity);
  if (!destructibleObstacleBeginBiteFlight(entity, mode, nx, ny)) return false;
  entity._abilityKnockback = true;
  if (strength < 0.999) {
    entity._biteTravelPx = (entity._biteTravelPx || 0) * strength;
    entity._biteCruise = (entity._biteCruise || 0) * strength;
    entity._biteSpeed = (entity._biteSpeed || 0) * strength;
    entity._biteMaxSlide = (entity._biteMaxSlide || 0) * strength;
    entity.vx = (entity.vx || 0) * strength;
    entity.vy = (entity.vy || 0) * strength;
  }
  const flightMs =
    typeof FIRE_LAUNCH_FLIGHT_MS !== 'undefined' ? FIRE_LAUNCH_FLIGHT_MS : 520;
  const flightSec = flightMs / 1000;
  if (opts.travelTiles != null && opts.travelTiles > 0) {
    const mult = opts.knockMult != null ? opts.knockMult : 1;
    const travelPx = opts.travelTiles * mult * TILE_SIZE;
    const cruise = travelPx / Math.max(0.08, flightSec);
    let speed = cruise * 0.55;
    speed = Math.min(speed, cruise);
    entity._biteTravelPx = travelPx;
    entity._biteCruise = cruise;
    entity._biteSpeed = speed;
    entity._biteMaxSlide = Math.max(entity._biteMaxSlide || 0, cruise);
    entity._biteDist = 0;
    entity.vx = nx * speed;
    entity.vy = ny * speed;
  }
  entity._biteFlightEndMs = performance.now() + flightMs * 1.22;
  const knockSpd = Math.hypot(entity.vx || 0, entity.vy || 0);
  if (entity.currentMoveSpeed != null) {
    entity.currentMoveSpeed = Math.max(entity.currentMoveSpeed || 0, knockSpd);
  }
  return true;
}

function entityUpdateAbilityKnockbackFlight(entity, dt, map) {
  if (
    !entity ||
    !entity._abilityKnockback ||
    !entity._destructibleBiteFlight ||
    typeof destructibleObstacleUpdateBiteFlight !== 'function'
  ) {
    return false;
  }
  const r = entityAbilityKnockColliderRadius(entity, map);
  const result = destructibleObstacleUpdateBiteFlight(entity, dt, map, r, null);
  if (!result.flying) entity._abilityKnockback = false;
  if (entity.currentMoveSpeed != null) {
    entity.currentMoveSpeed = Math.hypot(entity.vx || 0, entity.vy || 0);
  }
  return !!(result.flying || result.moved);
}

/** Stun + knock when attacker is a listed knockback animal (or opts.knockback). */
function entityApplyAbilityStunAndKnockback(target, attacker, nowMs, options) {
  const opts = options || {};
  const now = nowMs != null ? nowMs : performance.now();
  const wantKnock =
    opts.knockback === true ||
    (attacker && playerUsesAbilityKnockback(attacker.animal) && opts.knockback !== false);
  if (!entityStartStun(target, now, { fromCcAbility: true })) return false;
  if (!wantKnock) return true;
  let nx = opts.knockNx;
  let ny = opts.knockNy;
  if ((nx == null || ny == null) && attacker) {
    const dir = entityKnockDirectionAwayFrom(attacker, target);
    if (dir) {
      nx = dir.nx;
      ny = dir.ny;
    }
  }
  if (nx == null || ny == null) return true;
  const mode =
    opts.mode ||
    (attacker && entityAbilityKnockbackMode(attacker)) ||
    'ram';
  entityApplyAbilityKnockback(target, nx, ny, { mode, minStrength: opts.minStrength });
  return true;
}

function playerStartArcticFreeze(player, nowMs) {
  entityStartArcticFreeze(player, nowMs);
}

function updateEntityArcticFreeze(entity, map, nowMs) {
  if (!entity || entity._died || entity._eatPull || !map) return;
  if (entity.animal && isArcticAnimal(entity.animal)) {
    entity._arcticClimateInside = false;
    entity._arcticFreezeNextMs = null;
    if (!entityKeepSnowballFreeze(entity, nowMs)) {
      entity._arcticFreezeUntilMs = null;
      entity._arcticFreezeAuraStartMs = null;
    }
    return;
  }
  const inside = map.isArctic(entity.x, entity.y);
  entity._arcticClimateInside = inside;
  if (!inside) {
    if (!entityKeepSnowballFreeze(entity, nowMs)) {
      entity._arcticFreezeUntilMs = null;
      entity._arcticFreezeAuraStartMs = null;
    }
    return;
  }
  if (playerIsArcticFrozen(entity, nowMs)) {
    if (entity._dashPeakSpeed > 0) playerCancelDash(entity);
    return;
  }
  if (entity._arcticFreezeUntilMs != null && nowMs >= entity._arcticFreezeUntilMs) {
    if (!entityKeepSnowballFreeze(entity, nowMs)) {
      entity._arcticFreezeUntilMs = null;
      entity._arcticFreezeAuraStartMs = null;
    }
  }
  const cooldownReady = entity._arcticFreezeNextMs == null || nowMs >= entity._arcticFreezeNextMs;
  if (cooldownReady) {
    entityStartArcticFreeze(entity, nowMs);
  }
}

function playerStartArcticLandBurn(player, nowMs) {
  playerApplyClimateMaxHealthDamage(player, ARCTIC_LAND_BURN_DAMAGE_MAX_HP_FRAC, nowMs);
  player._arcticLandBurnUntilMs = nowMs + ARCTIC_LAND_BURN_DURATION_MS;
  player._arcticLandBurnNextMs = nowMs + ARCTIC_LAND_BURN_INTERVAL_MS;
  playerCancelDash(player);
  if (!playerCanCatchFire(player)) return;
  player._arcticClimateBurn = true;
  playerIgnite(player, nowMs, {
    x: player.x,
    y: player.y,
    size: playerFireOverlayWorldSizePx(player),
    hideFireId: null
  });
  player._burnUntilMs = nowMs + ARCTIC_LAND_BURN_DURATION_MS;
}

function isOnLandBetweenRivers(map, x, y) {
  if (!map || map.isArctic(x, y)) return false;
  if (map.getBaseBiome(x, y) === BIOMES.OCEAN) return false;
  if (isOverOceanColumn(x)) return false;
  const ts = map.tileSize || TILE_SIZE;
  const RIVER_TY_SHIFT = 12;
  const upperTy = map.tilesH - 1 - MAP_CONFIG.upperRiverOffset - RIVER_TY_SHIFT;
  const lowerTy = map.tilesH - 1 - MAP_CONFIG.lowerRiverOffset + RIVER_TY_SHIFT;
  const riverYUpper = upperTy * ts;
  const riverYLower = lowerTy * ts;
  const riverH = MAP_CONFIG.riverImgH;
  const bandTop = riverYUpper + riverH;
  return y >= bandTop && y <= riverYLower;
}

function playerInArcticLandBurnZone(player, map) {
  if (!player || !map || !isArcticAnimal(player.animal)) return false;
  if (map.isArctic(player.x, player.y)) return false;
  if (map.getBaseBiome(player.x, player.y) === BIOMES.OCEAN) return false;
  if (playerPointInWaterSource(map, player.x, player.y)) return false;
  if (ARCTIC_LAND_BURN_PARTIAL_ANIMALS[player.animal]) {
    return isOnLandBetweenRivers(map, player.x, player.y);
  }
  return true;
}

function updatePlayerArcticFreeze(player, map, nowMs) {
  updateEntityArcticFreeze(player, map, nowMs);
}

function updatePlayerArcticLandBurn(player, map, nowMs) {
  if (!player || player._died || !map) return;
  if (!isArcticAnimal(player.animal)) {
    player._arcticLandBurnZoneInside = false;
    player._arcticLandBurnNextMs = null;
    player._arcticLandBurnUntilMs = null;
    return;
  }
  if (playerPointInWaterSource(map, player.x, player.y)) {
    player._arcticLandBurnZoneInside = false;
    player._arcticLandBurnUntilMs = null;
    if (player._arcticClimateBurn) playerExtinguishBurn(player, nowMs);
    return;
  }
  const inside = playerInArcticLandBurnZone(player, map);
  player._arcticLandBurnZoneInside = inside;
  if (!inside) {
    player._arcticLandBurnUntilMs = null;
    if (player._arcticClimateBurn) playerExtinguishBurn(player, nowMs);
    return;
  }
  if (playerIsArcticLandBurning(player, nowMs)) {
    if (player._dashPeakSpeed > 0) playerCancelDash(player);
    return;
  }
  if (player._arcticLandBurnUntilMs != null && nowMs >= player._arcticLandBurnUntilMs) {
    player._arcticLandBurnUntilMs = null;
  }
  const burnCooldownReady =
    player._arcticLandBurnNextMs == null || nowMs >= player._arcticLandBurnNextMs;
  if (burnCooldownReady) {
    playerStartArcticLandBurn(player, nowMs);
  }
}

function getPlayerHealthBarLayout(player, camera, canvasW, canvasH, timeSec) {
  if (!player || !camera) return null;
  const sx = (player.x - camera.x) * camera.scale + canvasW / 2;
  const sy = (player.y - camera.y) * camera.scale + canvasH / 2;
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
  const chatBoxH = chatUiBoxHeightPx(outerR);
  const { barW, barH } = getHealthBarScreenSize(camera, canvasW, player, canvasH);
  const chatBoxY =
    sy -
    outerR -
    barH -
    HEALTH_BAR_ABOVE_GAP_SCREEN_PX -
    CHAT_UI_ABOVE_HEALTH_BAR_PX -
    chatBoxH;
  const barX = sx - barW / 2;
  const barY = chatBoxY + chatBoxH;
  return {
    sx,
    sy,
    innerR,
    outerR,
    chatBoxY,
    chatBoxH,
    barX,
    barY,
    barW,
    barH
  };
}

function drawPlayerHealthBar(ctx, player, camera, timeSec) {
  if (!player || player._died || isDeathSpectating()) return;
  const now = performance.now();
  const alpha = getHealthBarAlpha(player, now);
  /** Keep fill anim in sync even on the first fade frame (alpha may be ~0). */
  const fillRatio = updatePlayerHealthBarFill(player, now);
  if (alpha <= 0.001 || player.maxHealth <= 0) return;
  const layout = getPlayerHealthBarLayout(
    player,
    camera,
    ctx.canvas.width,
    ctx.canvas.height,
    timeSec
  );
  if (!layout) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = HEALTH_BAR_TRACK_RGBA;
  ctx.fillRect(layout.barX, layout.barY, layout.barW, layout.barH);
  if (fillRatio > 0) {
    ctx.fillStyle = HEALTH_BAR_FILL_RGBA;
    ctx.fillRect(layout.barX, layout.barY, layout.barW * fillRatio, layout.barH);
  }
  ctx.restore();
}

const CHAT_BUBBLE_BG = '#08992f';
const CHAT_BUBBLE_TEXT = '#e6c34a';
const CHAT_BUBBLE_DURATION_MS = 5200;
const CHAT_BUBBLE_FADE_MS = 700;
const CHAT_BUBBLE_PAD_X = 10;
const CHAT_BUBBLE_PAD_Y = 3;
/** Legacy gap between health bar top and chat box bottom when anchoring chat (screen px). */
const CHAT_UI_ABOVE_HEALTH_BAR_PX = 4;
/** Extra lift for chat bubbles sent while hidden in a hiding hole. */
const CHAT_BUBBLE_ABOVE_HOLE_EXTRA_PX = 22;
const CHAT_BUBBLE_FONT_PX = 24;
const CHAT_BUBBLE_RADIUS = 0;
const CHAT_BUBBLE_MAX_ROWS = 4;
const CHAT_BUBBLE_ROW_GAP_PX = 4;
const CHAT_INPUT_PLACEHOLDER = 'Chat here...';
const CHAT_INPUT_PAD_LEFT_PX = 10;
const CHAT_INPUT_TRAILING_AFTER_TEXT_PX = 10;
const CHAT_INPUT_MAX_W = 520;
const CHAT_INPUT_HEIGHT_TO_ANIMAL = 0.28;
const CHAT_INPUT_MIN_H = 32;
const CHAT_INPUT_MAX_H = 46;
/** Enter-to-type chat: gap from sprite center to box bottom (screen px). */
const CHAT_INPUT_ABOVE_SPRITE_CENTER_PX = 20;
/** Screen contour diameter at which chat height begins shrinking (px). */
const CHAT_UI_HEIGHT_REF_DIAM = 72;
/** Large-tier contour diameter — max height reduction (px). */
const CHAT_UI_HEIGHT_LARGE_DIAM = 240;
const CHAT_UI_HEIGHT_LARGE_SHRINK = 0.36;

function chatUiBoxHeightPx(outerRadiusScreenPx) {
  const diam = Math.max(0, outerRadiusScreenPx * 2);
  let h = Math.max(
    CHAT_INPUT_MIN_H,
    Math.min(CHAT_INPUT_MAX_H, diam * CHAT_INPUT_HEIGHT_TO_ANIMAL)
  );
  if (diam <= CHAT_UI_HEIGHT_REF_DIAM) return h;
  const t = Math.min(
    1,
    (diam - CHAT_UI_HEIGHT_REF_DIAM) / Math.max(1, CHAT_UI_HEIGHT_LARGE_DIAM - CHAT_UI_HEIGHT_REF_DIAM)
  );
  h *= 1 - t * CHAT_UI_HEIGHT_LARGE_SHRINK;
  return Math.max(CHAT_INPUT_MIN_H, h);
}

/** Screen position for the Enter-to-type chat input only (not the post-send bubble). */
function getPlayerChatInputLayout(player, camera, canvasW, canvasH, timeSec) {
  if (!player || !camera) return null;
  const sx = (player.x - camera.x) * camera.scale + canvasW / 2;
  const sy = (player.y - camera.y) * camera.scale + canvasH / 2;
  const img = typeof PlayerSprite !== 'undefined' ? PlayerSprite.getImage(player.animal) : null;
  const imgH = img ? img.naturalHeight || img.height : MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = getPlayerEffectiveVisualTileScale(player);
  const outerR =
    typeof computePlayerContourRadiusScreenPx === 'function'
      ? computePlayerContourRadiusScreenPx(
          player.animal,
          visualTiles,
          imgH,
          camera.scale,
          timeSec
        )
      : TILE_SIZE;
  const drawScale = imgH > 0 ? (TILE_SIZE * camera.scale * visualTiles) / imgH : camera.scale;
  const ringOffSprite =
    typeof getPlayerContourRingOffsetSpritePx === 'function'
      ? getPlayerContourRingOffsetSpritePx(player.animal)
      : { x: 0, y: 0 };
  const contourZenithY = sy + ringOffSprite.y * drawScale - outerR;
  const boxH = chatUiBoxHeightPx(outerR);
  const chatBottomY = sy - CHAT_INPUT_ABOVE_SPRITE_CENTER_PX;
  let chatBoxY = chatBottomY - boxH;
  chatBoxY = Math.max(contourZenithY, chatBoxY);
  return { sx, chatBoxY, outerR, boxH };
}

function chatUiBubbleFontPx(boxH) {
  return Math.max(20, Math.min(CHAT_BUBBLE_FONT_PX, boxH - 4));
}

function measureChatInputTextWidthPx(fontPx, text) {
  if (!chatCaretMeasureCtx) {
    chatCaretMeasureCtx = document.createElement('canvas').getContext('2d');
  }
  chatCaretMeasureCtx.font = fontPx + 'px Arial, Helvetica, sans-serif';
  return chatCaretMeasureCtx.measureText(String(text || '')).width;
}

function chatInputWidthPx(boxH, value, placeholder) {
  const fontPx = chatUiBubbleFontPx(boxH);
  const ph = placeholder != null ? placeholder : CHAT_INPUT_PLACEHOLDER;
  const textW = Math.max(measureChatInputTextWidthPx(fontPx, ph), measureChatInputTextWidthPx(fontPx, value));
  const w =
    CHAT_INPUT_PAD_LEFT_PX + textW + CHAT_INPUT_TRAILING_AFTER_TEXT_PX;
  return Math.min(CHAT_INPUT_MAX_W, Math.ceil(w));
}

function chatBubbleSourceHoleSnapshot(entity) {
  if (!entity || !entity._holeIn || !game.map) return null;
  const hole = holeForEntityAt(entity);
  if (!hole) return null;
  return { x: hole.x, y: hole.y, r: hole.r };
}

/** Lines spoken while hiding keep their hole snapshot anchor after climb-out. */
function chatBubbleAnchorsAtHole(entity, bubble) {
  return !!(bubble && bubble.sourceHole);
}

/** Bubbles drawn on the player chat stack (excludes hole-anchored lines while hiding). */
function entityChatBubblesOnPlayerStack(entity, list) {
  if (!list || !list.length) return [];
  return list.filter((b) => b && !chatBubbleAnchorsAtHole(entity, b));
}

function entityChatBubbleList(entity) {
  if (!entity) return null;
  if (entity._chatBubbles && entity._chatBubbles.length) return entity._chatBubbles;
  if (entity._chatBubble) return [entity._chatBubble];
  return null;
}

function syncEntityChatBubbleLegacyFields(entity) {
  if (!entity) return;
  const list = entity._chatBubbles;
  entity._chatBubble = list && list.length ? list[list.length - 1] : null;
  if (entity === game.player) game.chatBubble = entity._chatBubble;
}

function removeEntityChatBubbleEntry(entity, bubble) {
  if (!entity || !bubble) return;
  const list = entity._chatBubbles;
  if (list && list.length) {
    const idx = list.indexOf(bubble);
    if (idx >= 0) list.splice(idx, 1);
    if (!list.length) entity._chatBubbles = null;
  } else if (entity._chatBubble === bubble) {
    entity._chatBubble = null;
  }
  syncEntityChatBubbleLegacyFields(entity);
}

function showEntityChatBubble(entity, text) {
  const trimmed = String(text || '').trim();
  if (!trimmed || !entity) return;
  const now = performance.now();
  if (!entity._chatBubbles) entity._chatBubbles = [];
  entity._chatBubbles = entity._chatBubbles.filter((b) => b && now < b.until);
  while (entity._chatBubbles.length >= CHAT_BUBBLE_MAX_ROWS) {
    entity._chatBubbles.shift();
  }
  const sourceHole = chatBubbleSourceHoleSnapshot(entity);
  entity._chatBubbles.push({
    text: trimmed,
    until: now + CHAT_BUBBLE_DURATION_MS,
    sentInHole: !!sourceHole,
    sourceHole: sourceHole
  });
  syncEntityChatBubbleLegacyFields(entity);
}

function showPlayerChatBubble(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed || !game.player) return;
  showEntityChatBubble(game.player, trimmed);
}

function holeForEntityAt(entity) {
  if (!entity || !game.map || typeof game.map.holeAt !== 'function') return null;
  const center = typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const hole = game.map.holeAt(center.x, center.y);
  if (!hole) return null;
  if (entity.animal && !holeAcceptsAnimal(hole, entity.animal)) return null;
  return hole;
}

/** Chat bubble anchor above a hiding hole (snapshot or live hole object). */
function chatBubbleLayoutAboveHole(hole, camera, canvasW, canvasH, chatBoxH) {
  if (!hole) return null;
  const sx = (hole.x - camera.x) * camera.scale + canvasW / 2;
  const holeTopSy = (hole.y - hole.r - camera.y) * camera.scale + canvasH / 2;
  const chatBoxY =
    holeTopSy -
    CHAT_UI_ABOVE_HEALTH_BAR_PX -
    CHAT_BUBBLE_ABOVE_HOLE_EXTRA_PX -
    chatBoxH;
  return { sx, chatBoxY };
}

function entityChatBubbleHoleDropVis(bubble, nowMs) {
  const drop = bubble && bubble._holeDrop;
  if (!drop) return null;
  const dur = drop.dur > 0 ? drop.dur : HOLE_ANIM_MS;
  const t = Math.min(1, (nowMs - drop.startMs) / dur);
  const e = t * t * (3 - 2 * t);
  const from = drop.from != null ? drop.from : 1;
  return from + (0 - from) * e;
}

function beginEntityChatBubbleHoleDrop(entity, bubble, layout, nowMs) {
  if (!entity || !bubble || !layout || bubble._holeDrop) return;
  bubble._holeDrop = {
    startMs: nowMs,
    dur: HOLE_ANIM_MS,
    from: 1,
    sx: layout.sx,
    boxY: layout.chatBoxY,
    boxH: layout.chatBoxH
  };
  bubble.sentInHole = false;
  bubble._holeDropPending = false;
}

function queueEntityChatBubbleHoleDrop(entity) {
  const list = entityChatBubbleList(entity);
  if (!list || !list.length) return;
  const now = performance.now();
  for (let i = 0; i < list.length; i++) {
    const bubble = list[i];
    if (bubble.sentInHole || bubble._holeDrop) continue;
    if (now >= bubble.until) continue;
    bubble._holeDropPending = true;
  }
}

function clearEntityChatBubble(entity) {
  if (!entity) return;
  entity._chatBubbles = null;
  entity._chatBubble = null;
  entity._chatBubbleHoleDropPending = false;
  if (entity === game.player) game.chatBubble = null;
}

function drawChatBubbleBox(ctx, boxX, boxY, boxW, boxH, fontPx, text, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.font = fontPx + 'px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CHAT_BUBBLE_BG;
  fillChatRoundRect(ctx, boxX, boxY, boxW, boxH, CHAT_BUBBLE_RADIUS);
  ctx.fillStyle = CHAT_BUBBLE_TEXT;
  ctx.fillText(text, boxX + CHAT_BUBBLE_PAD_X, boxY + boxH / 2);
  ctx.restore();
}

function entityChatBubbleRowOffsetPx(boxH, stackFromBottom) {
  const rows = Math.max(0, Number(stackFromBottom) || 0);
  return rows * (boxH + CHAT_BUBBLE_ROW_GAP_PX);
}

function pruneEntityChatBubbles(entity, nowMs) {
  if (!entity || !entity._chatBubbles || !entity._chatBubbles.length) return [];
  entity._chatBubbles = entity._chatBubbles.filter((b) => b && nowMs < b.until);
  if (!entity._chatBubbles.length) entity._chatBubbles = null;
  syncEntityChatBubbleLegacyFields(entity);
  return entity._chatBubbles || [];
}

function drawEntityChatBubbleOnScreen(ctx, camera, entity, timeSec, bubble, now, stackFromBottom, stackCount) {
  if (!bubble || now >= bubble.until) {
    removeEntityChatBubbleEntry(entity, bubble);
    return;
  }
  const layout =
    entity.animal && typeof getPlayerHealthBarLayout === 'function'
      ? getPlayerHealthBarLayout(
          entity,
          camera,
          ctx.canvas.width,
          ctx.canvas.height,
          timeSec
        )
      : null;
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const timeLeft = bubble.until - now;
  let opacity = timeLeft < CHAT_BUBBLE_FADE_MS ? Math.max(0, timeLeft / CHAT_BUBBLE_FADE_MS) : 1;
  const boxH = layout ? layout.chatBoxH : CHAT_BUBBLE_FONT_PX + CHAT_BUBBLE_PAD_Y * 2;
  const fontPx = layout ? chatUiBubbleFontPx(boxH) : CHAT_BUBBLE_FONT_PX;

  ctx.save();
  ctx.font = fontPx + 'px Arial, Helvetica, sans-serif';
  const textW = ctx.measureText(bubble.text).width;
  ctx.restore();
  const boxW = textW + CHAT_BUBBLE_PAD_X * 2;

  const rowOffset = entityChatBubbleRowOffsetPx(boxH, stackFromBottom);
  const stackedLayout = layout ? { ...layout, chatBoxY: layout.chatBoxY - rowOffset } : null;

  if (bubble._holeDropPending && stackedLayout && !bubble._holeDrop) {
    beginEntityChatBubbleHoleDrop(entity, bubble, stackedLayout, now);
  }

  const dropVis = entityChatBubbleHoleDropVis(bubble, now);
  if (dropVis != null) {
    if (dropVis <= 0.012) {
      removeEntityChatBubbleEntry(entity, bubble);
      return;
    }
    const drop = bubble._holeDrop;
    const sx = drop.sx;
    const sink = (1 - dropVis) * HOLE_SINK_PX;
    const boxY = drop.boxY + sink;
    const cx = sx;
    const cy = boxY + drop.boxH / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(dropVis, dropVis);
    ctx.translate(-cx, -cy);
    drawChatBubbleBox(ctx, sx - boxW / 2, boxY, boxW, drop.boxH, fontPx, bubble.text, opacity * dropVis);
    ctx.restore();
    return;
  }

  let sx;
  let boxY;
  if (chatBubbleAnchorsAtHole(entity, bubble)) {
    const anchor = chatBubbleLayoutAboveHole(
      bubble.sourceHole,
      camera,
      ctx.canvas.width,
      ctx.canvas.height,
      boxH
    );
    if (anchor) {
      sx = anchor.sx;
      boxY = anchor.chatBoxY - rowOffset;
    } else if (layout) {
      sx = layout.sx;
      boxY = layout.chatBoxY - rowOffset;
    } else {
      sx = (center.x - camera.x) * camera.scale + ctx.canvas.width / 2;
      const sy = (center.y - camera.y) * camera.scale + ctx.canvas.height / 2;
      boxY = sy - 72 - boxH;
    }
  } else if (layout) {
    sx = layout.sx;
    boxY = layout.chatBoxY - rowOffset;
  } else {
    sx = (center.x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (center.y - camera.y) * camera.scale + ctx.canvas.height / 2;
    boxY = sy - 72 - boxH - rowOffset;
  }

  drawChatBubbleBox(ctx, sx - boxW / 2, boxY, boxW, boxH, fontPx, bubble.text, opacity);
}

function fillChatRoundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.rect(x, y, w, h);
  }
  ctx.fill();
}

function drawEntityWorldChatBubble(ctx, camera, entity) {
  const now = performance.now();
  const list = pruneEntityChatBubbles(entity, now);
  if (!list.length) return;
  const timeSec = now / 1000;
  const playerStack = entityChatBubblesOnPlayerStack(entity, list);
  const holeStack = list.filter((b) => b && chatBubbleAnchorsAtHole(entity, b));
  for (let i = 0; i < list.length; i++) {
    const bubble = list[i];
    if (!bubble) continue;
    let stackFromBottom = 0;
    if (chatBubbleAnchorsAtHole(entity, bubble)) {
      const hi = holeStack.indexOf(bubble);
      stackFromBottom = hi >= 0 ? holeStack.length - 1 - hi : 0;
    } else {
      const si = playerStack.indexOf(bubble);
      stackFromBottom = si >= 0 ? playerStack.length - 1 - si : 0;
    }
    drawEntityChatBubbleOnScreen(
      ctx,
      camera,
      entity,
      timeSec,
      bubble,
      now,
      stackFromBottom,
      chatBubbleAnchorsAtHole(entity, bubble) ? holeStack.length : playerStack.length
    );
  }
}

function drawWorldEntityChatBubbles(ctx, camera) {
  const list = game.worldAnimals;
  if (!list || !list.length) return;
  for (let i = 0; i < list.length; i++) drawEntityWorldChatBubble(ctx, camera, list[i]);
  if (game.players && game.players.length) {
    for (let j = 0; j < game.players.length; j++) {
      const p = game.players[j];
      if (p && p !== game.player) drawEntityWorldChatBubble(ctx, camera, p);
    }
  }
}

function drawPlayerChatBubble(ctx, player, camera, timeSec) {
  if (!player || player._died) {
    if (player && player._died) clearEntityChatBubble(player);
    return;
  }
  drawEntityWorldChatBubble(ctx, camera, player);
}

function playerDashRiverCurrent(map, x, y, dashDirX, dashDirY) {
  const full = map.getRiverCurrent(x, y, false);
  if (full.vx === 0 && full.vy === 0) return full;
  const cmag = Math.hypot(full.vx, full.vy);
  const cosAngle = (dashDirX * full.vx + dashDirY * full.vy) / cmag;
  if (cosAngle < 0) return full;
  return map.getRiverCurrent(x, y, true);
}

function playerDashDurationSec(player) {
  if (player && player._dashDurationSec > 0) return player._dashDurationSec;
  return DASH_DURATION_SEC;
}

function playerDashRampUpSec(player) {
  if (player && player._dashRampUpSec > 0) return player._dashRampUpSec;
  return DASH_RAMP_UP_SEC;
}

function playerDashSpeedFactor(elapsedSec, durationSec, rampUpSec) {
  const dur = durationSec != null && durationSec > 0 ? durationSec : DASH_DURATION_SEC;
  const ramp = rampUpSec != null && rampUpSec > 0 ? rampUpSec : DASH_RAMP_UP_SEC;
  if (elapsedSec <= 0 || elapsedSec >= dur) return 0;
  if (elapsedSec < ramp) {
    const t = elapsedSec / ramp;
    if (ramp < DASH_RAMP_UP_SEC - 0.01) return t * t * t;
    return t * t * (3 - 2 * t);
  }
  const t = (elapsedSec - ramp) / (dur - ramp);
  const u = 1 - t;
  return u * u * (3 - 2 * u);
}

function createExtraBoostFx(player, nowMs) {
  const timeSec = nowMs / 1000;
  const imgH = getPlayerSpriteImageHeight(player.animal);
  const visualTiles = getPlayerEffectiveVisualTileScale(player);
  const drawScaleWorld = getPlayerDrawScaleWorld(visualTiles, imgH);
  const ringOff = getPlayerContourRingOffsetSpritePx(player.animal);
  const ox = ringOff.x * drawScaleWorld;
  const oy = ringOff.y * drawScaleWorld;
  const c = Math.cos(player.angle);
  const s = Math.sin(player.angle);
  return {
    type: 'extra_boost',
    startMs: nowMs,
    worldCx: player.x + ox * c - oy * s,
    worldCy: player.y + ox * s + oy * c,
    dimRWorld:
      getPlayerContourOuterRadiusWorld(player.animal, visualTiles, imgH, timeSec) *
      getExtraBoostDimRadiusMult(player.animal)
  };
}

function playerUsesExtraBoostAbility(animal) {
  return (
    animal === 'cheetah' ||
    animal === 'snow_leopard' ||
    animal === 'seahorse' ||
    animal === 'trout'
  );
}

function playerUsesRoarStyleAbility(animal) {
  return !!ROAR_STYLE_ANIMALS[animal];
}

function playerUsesFoxPullAbility(animal) {
  return !!(animal && FOX_PULL_ANIMALS[animal]);
}

function playerUsesRoarerAbility(animal) {
  return playerUsesRoarStyleAbility(animal);
}

function soundwaveRadiusTilesForFx(fx) {
  if (!fx) return ROAR_STYLE_RADIUS_TILES;
  if (fx.waveRadiusTiles != null) return fx.waveRadiusTiles;
  if (fx.type === 'fox_pull_wave') return FOX_PULL_RADIUS_TILES;
  return ROAR_STYLE_RADIUS_TILES;
}

function playerSoundwaveAbilityActiveFx(player) {
  const fx = player && player._abilityFx;
  if (!fx) return null;
  if (fx.type === 'roar_style' && playerUsesRoarStyleAbility(player.animal)) return fx;
  if (fx.type === 'fox_pull_wave' && playerUsesFoxPullAbility(player.animal)) return fx;
  return null;
}

function playerFoxPullWaveActiveFx(player) {
  const fx = playerSoundwaveAbilityActiveFx(player);
  return fx && fx.type === 'fox_pull_wave' ? fx : null;
}

function soundwaveDrawCenterWorld(player, fx) {
  if (fx && fx.type === 'fox_pull_wave' && fx.originHole) {
    return { x: fx.originHole.x, y: fx.originHole.y };
  }
  if (!player) return { x: 0, y: 0 };
  return typeof player.getCenter === 'function' ? player.getCenter() : { x: player.x, y: player.y };
}

function soundwaveAttackerMatchesFx(attacker, fx) {
  if (!attacker || !fx) return false;
  if (fx.type === 'roar_style') return playerUsesRoarerAbility(attacker.animal);
  if (fx.type === 'fox_pull_wave') return playerUsesFoxPullAbility(attacker.animal);
  return false;
}

function soundwaveWaveRadiusWorld(elapsed, radiusTiles) {
  if (elapsed < 0) return 0;
  const expandT = Math.min(1, elapsed / ROAR_STYLE_EXTEND_MS);
  const eased = 1 - Math.pow(1 - expandT, 3);
  return radiusTiles * TILE_SIZE * eased;
}

function roarerWaveRadiusWorld(elapsed) {
  return soundwaveWaveRadiusWorld(elapsed, ROAR_STYLE_RADIUS_TILES);
}

/** Full wave reach at center; zero at outer rim (distance in tiles from origin). */
function soundwaveKnockTilesForTargetDist(distPx, radiusTiles) {
  const ts = TILE_SIZE;
  const t = radiusTiles - distPx / ts;
  return Math.max(0, Math.min(radiusTiles, t));
}

function roarerKnockTilesForTargetDist(distPx) {
  return soundwaveKnockTilesForTargetDist(distPx, ROAR_STYLE_RADIUS_TILES);
}

/**
 * Knock travel so the target ends outside the full soundwave disk — green contour
 * tangent to the wave (no overlap). Uses max(scaled knock, radial clearance).
 */
function soundwaveKnockTravelTilesForHit(attacker, target, distPx, nowMs, dir, radiusTiles) {
  const ts = TILE_SIZE;
  const scaled = soundwaveKnockTilesForTargetDist(distPx, radiusTiles);
  if (scaled <= 0.08) return 0;
  const tr = rammerEntityContourRadiusWorld(target, nowMs);
  const waveMaxR = radiusTiles * ts;
  const slop = rammerContourTouchSlopWorld();
  const needCenterDist = waveMaxR + tr + slop;
  let gapPx = Math.max(0, needCenterDist - distPx);
  if (dir && attacker && gapPx > 0) {
    const ac = soundwaveDrawCenterWorld(attacker, attacker._abilityFx);
    const tc =
      typeof target.getCenter === 'function' ? target.getCenter() : { x: target.x, y: target.y };
    const rdx = tc.x - ac.x;
    const rdy = tc.y - ac.y;
    const rd = Math.hypot(rdx, rdy);
    if (rd > 1e-6) {
      const dot = dir.nx * (rdx / rd) + dir.ny * (rdy / rd);
      if (dot > 0.2) gapPx /= dot;
    }
  }
  const clearanceTiles = gapPx / ts;
  return Math.max(scaled, clearanceTiles);
}

function roarerKnockTravelTilesForHit(attacker, target, distPx, nowMs, dir) {
  return soundwaveKnockTravelTilesForHit(
    attacker,
    target,
    distPx,
    nowMs,
    dir,
    ROAR_STYLE_RADIUS_TILES
  );
}

function roarerKnockDirFromAttacker(attacker, target) {
  if (typeof entityKnockDirectionAwayFrom === 'function') {
    const dir = entityKnockDirectionAwayFrom(attacker, target);
    if (dir) return dir;
  }
  if (!attacker) return null;
  const ac = soundwaveDrawCenterWorld(attacker, attacker._abilityFx);
  const tcx = target && target.x != null ? target.x : 0;
  const tcy = target && target.y != null ? target.y : 0;
  const dx = tcx - ac.x;
  const dy = tcy - ac.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) {
    const ang = attacker.angle;
    return { nx: Math.cos(ang + Math.PI / 2), ny: Math.sin(ang + Math.PI / 2) };
  }
  return { nx: dx / d, ny: dy / d };
}

function soundwaveReachedTarget(attacker, target, waveR, nowMs, fx) {
  if (!attacker || !target) return false;
  const ac = soundwaveDrawCenterWorld(attacker, fx);
  const tc =
    typeof target.getCenter === 'function' ? target.getCenter() : { x: target.x, y: target.y };
  const tr = rammerEntityContourRadiusWorld(target, nowMs);
  const dist = Math.hypot(tc.x - ac.x, tc.y - ac.y);
  const slop = rammerContourTouchSlopWorld();
  return waveR + slop >= Math.max(0, dist - tr);
}

function roarerSoundwaveReachedTarget(attacker, target, waveR, elapsed, nowMs) {
  return soundwaveReachedTarget(attacker, target, waveR, nowMs, attacker._abilityFx);
}

function soundwaveTryHitTarget(attacker, target, nowMs, elapsed) {
  if (!attacker || !target || target === attacker || target._died) return false;
  const fx = attacker._abilityFx;
  if (!fx || (fx.type !== 'roar_style' && fx.type !== 'fox_pull_wave')) return false;
  if (!soundwaveAttackerMatchesFx(attacker, fx)) return false;
  if (!fx._soundwaveHits) fx._soundwaveHits = new Set();
  if (fx._soundwaveHits.has(target)) return false;

  const radiusTiles = soundwaveRadiusTilesForFx(fx);
  const waveR = soundwaveWaveRadiusWorld(elapsed, radiusTiles);
  if (!soundwaveReachedTarget(attacker, target, waveR, nowMs, fx)) return false;

  const ac = soundwaveDrawCenterWorld(attacker, fx);
  const tc =
    typeof target.getCenter === 'function' ? target.getCenter() : { x: target.x, y: target.y };
  const distPx = Math.hypot(tc.x - ac.x, tc.y - ac.y);
  const dir = roarerKnockDirFromAttacker(attacker, target);
  const knockTiles = dir
    ? soundwaveKnockTravelTilesForHit(attacker, target, distPx, nowMs, dir, radiusTiles)
    : 0;

  if (fx.type === 'roar_style') {
    const damage = ROARER_DAMAGE[attacker.animal];
    if (damage > 0 && entityAbilityTargetIsPrey(attacker, target)) {
      entityApplyFlatAbilityDamage(target, damage, nowMs, attacker);
    }
  }
  if (!entityImmuneToStunFreezeCcAbilities(target, nowMs)) {
    entityStartStun(target, nowMs, { fromCcAbility: true });
  }
  if (knockTiles > 0.08 && dir) {
    entityApplyAbilityKnockback(target, dir.nx, dir.ny, {
      mode: 'ram',
      travelTiles: knockTiles,
      knockMult: 1
    });
  }

  fx._soundwaveHits.add(target);
  return true;
}

function roarerTryHitTarget(attacker, target, nowMs, elapsed) {
  return soundwaveTryHitTarget(attacker, target, nowMs, elapsed);
}

function updateSoundwaveHitsForAttacker(attacker, nowMs) {
  if (!attacker || attacker._died) return;
  const fx = attacker._abilityFx;
  if (!fx || (fx.type !== 'roar_style' && fx.type !== 'fox_pull_wave')) return;
  if (!soundwaveAttackerMatchesFx(attacker, fx)) return;
  const elapsed = nowMs - fx.startMs;
  if (roarAbilityFadeAlpha(elapsed) <= 0.001) return;
  forEachPuncherCollisionTarget(attacker, function (target) {
    soundwaveTryHitTarget(attacker, target, nowMs, elapsed);
  });
}

function updateRoarerWaveHitsForAttacker(attacker, nowMs) {
  updateSoundwaveHitsForAttacker(attacker, nowMs);
}

function updateSoundwaveHits(nowMs) {
  if (game.player) updateSoundwaveHitsForAttacker(game.player, nowMs);
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let i = 0; i < world.length; i++) {
      const ent = world[i];
      if (!ent || ent._died) continue;
      updateSoundwaveHitsForAttacker(ent, nowMs);
    }
  }
}

function updateRoarerWaveHits(nowMs) {
  updateSoundwaveHits(nowMs);
}

function playerUsesCauseWaveAbility(animal) {
  return animal === 'killer_whale';
}

function playerUsesWolfHowlAbility(animal) {
  return animal === 'wolf';
}

function roarStyleAbilityConfig(animal) {
  return ROAR_STYLE_ANIMALS[animal] || null;
}

function pickRoarStyleChatLine(animal) {
  const cfg = roarStyleAbilityConfig(animal);
  if (!cfg || !cfg.chatLines.length) return 'RAWR!!';
  const lines = cfg.chatLines;
  return lines[Math.floor(Math.random() * lines.length)];
}

function playerExtraBoostActive(player) {
  const fx = player && player._abilityFx;
  return !!(fx && fx.type === 'extra_boost');
}

function startExtraBoostCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + EXTRA_BOOST_COOLDOWN_MS;
  player._abilityCooldownTotalMs = EXTRA_BOOST_COOLDOWN_MS;
  player.abilityCooldown = EXTRA_BOOST_COOLDOWN_MS / 1000;
}

function finishExtraBoostAbility(player, nowMs, startCooldown) {
  if (!player || !playerExtraBoostActive(player)) return;
  player._abilityFx = null;
  player.abilityActive = false;
  if (startCooldown !== false) startExtraBoostCooldown(player, nowMs);
}

function playerDashMomentumVelocity(player) {
  if (!player) return { vx: 0, vy: 0 };
  if (typeof playerIsDashActive === 'function' && playerIsDashActive(player)) {
    const blend = player._dashMoveBlend > 0 ? player._dashMoveBlend : 1;
    const peak = player._dashPeakSpeed || 0;
    return {
      vx: (player._dashDirX || 0) * peak * blend,
      vy: (player._dashDirY || 0) * peak * blend
    };
  }
  return { vx: 0, vy: 0 };
}

function playerInterruptLeftClickDash(player) {
  if (!player || playerExtraBoostActive(player)) return;
  if (!playerIsDashActive(player)) return;
  const dashMom = playerDashMomentumVelocity(player);
  player._shotMomentumVx = dashMom.vx;
  player._shotMomentumVy = dashMom.vy;
  player._shotMomentumMs = performance.now();
  player._dashPeakSpeed = 0;
  player._dashElapsed = 0;
  player._dashMoveBlend = 0;
  player._dashWaterRemaining = 0;
  player._dashDurationSec = 0;
  player._dashRampUpSec = 0;
}

function playerCanBeginDash(player, forAbility) {
  if (!player) return false;
  const nowMs = performance.now();
  if (
    playerIsArcticFrozen(player, nowMs) ||
    playerIsStunned(player, nowMs) ||
    playerIsArcticLandBurning(player, nowMs)
  ) {
    return false;
  }
  if (playerKickAbilityLocksMove(player)) return false;
  if (!forAbility && playerHoldAbilityBlocksDash(player)) return false;
  if (!forAbility) {
    if (playerIsDashActive(player)) return false;
    if (player._dashRechargeUntilMs && performance.now() < player._dashRechargeUntilMs) return false;
  } else if (playerExtraBoostActive(player)) {
    return false;
  }
  if (!forAbility && playerIsIceSliding(player, game.map)) return false;
  if (playerUsesWaterSystem(player) && player.water <= WATER_DASH_MIN) return false;
  return true;
}

function playerTryBeginDash(player, peakSpeedTiles, durationSec, abilityFx, rampUpSec) {
  if (!player || !game.map) return false;
  const forAbility = !!abilityFx;
  if (!playerCanBeginDash(player, forAbility)) return false;
  if (forAbility) playerInterruptLeftClickDash(player);
  const targetX = game.mouseInitialized ? game.mouse.worldX : player.x;
  const targetY = game.mouseInitialized ? game.mouse.worldY : player.y;
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= 1) return false;
  const nx = dx / dist;
  const ny = dy / dist;
  let dashSpeed = TILE_SIZE * peakSpeedTiles;
  dashSpeed *= getPlayerTerrainDashMultiplier(player, game.map);
  if (!playerIgnoresRiverCurrent(player.animal)) {
    const current = game.map.getRiverCurrent(player.x, player.y, true);
    if (current.vx !== 0 || current.vy !== 0) {
      const currentMag = Math.hypot(current.vx, current.vy);
      const cosAngle = (nx * current.vx + ny * current.vy) / currentMag;
      const resistAgainst = playerResistsRiverCurrentWhenAgainst(player.animal) && cosAngle < 0;
      if (!resistAgainst) {
        const angleFactor = 0.5 + 0.5 * cosAngle;
        dashSpeed *= 0.6 + 0.8 * angleFactor;
      }
    }
  }
  player._dashElapsed = 0;
  player._dashPeakSpeed = dashSpeed;
  player._dashDirX = nx;
  player._dashDirY = ny;
  player._dashMoveBlend = 0;
  player._dashDurationSec = durationSec > 0 ? durationSec : DASH_DURATION_SEC;
  player._dashRampUpSec = rampUpSec > 0 ? rampUpSec : DASH_RAMP_UP_SEC;
  if (abilityFx) {
    player._abilityFx = abilityFx;
    player.abilityActive = true;
  }
  if (playerUsesWaterSystem(player)) {
    player._dashWaterRemaining = DASH_WATER_SPIKE_AMOUNT;
    startDashWaterHudAnim(player);
  }
  return true;
}

function playerIsDashActive(player) {
  return !!(player && player._dashPeakSpeed > 0);
}

function playerCancelDash(player) {
  if (!player) return;
  if (playerExtraBoostActive(player)) finishExtraBoostAbility(player, performance.now(), true);
  player._dashPeakSpeed = 0;
  player._dashElapsed = 0;
  player._dashMoveBlend = 0;
  player._dashWaterRemaining = 0;
  player._dashDurationSec = 0;
  player._dashRampUpSec = 0;
  player.vx = 0;
  player.vy = 0;
  player.currentMoveSpeed = 0;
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

/** Ocean animals that use the slow land water drain on shore (not the fast ocean-on-land drain). */
function playerIsAmphibiousOceanAnimal(player) {
  return !!(
    player &&
    (player.animal === 'crab' || player.animal === 'turtle' || player.animal === 'octopus')
  );
}

function playerCrabOrTurtleOnLandFeature(map, player) {
  return playerIsCrabOrTurtle(player) && map.isPointOnHillOrRock(player.x, player.y, true);
}

/** True on lakes, rivers, ocean inner circles, etc. — not dry ocean-column land tiles. */
function playerPointInWaterSource(map, x, y) {
  if (map.isOnLakeIsland(x, y)) return false;
  if (typeof map.isPointOnHillOrRock === 'function' && map.isPointOnHillOrRock(x, y, true)) {
    return false;
  }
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

/** Ocean animals on land drain fast; crab/turtle/octopus use the slower land spike drain. */
function playerUsesLandWaterDrainRate(player, map) {
  if (player.biome !== 'ocean') return true;
  if (playerIsAmphibiousOceanAnimal(player)) return true;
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

/** Healing-stone water refill: HUD tracks player.water 1:1 (same as HP/XP drip on stones). */
function playerUsesHealingStoneSmoothWaterHud(player) {
  return playerIsOnHealingStone(player);
}

function hudSetWaterDisplayInstant(channel, value) {
  channel.value = value;
  channel.target = value;
  channel.from = value;
  channel.startMs = null;
  channel._prevNowMs = null;
}

function hudClearWaterBarAnims(channel) {
  if (!channel) return;
  channel.startMs = null;
  channel._animMs = null;
  channel._prevNowMs = null;
  channel._dashWaterAnim = false;
  channel._waterDropHudAnim = false;
  channel._spitWaterHudAnim = false;
}

function playerIsDiving(player) {
  return !!(player && player.diving);
}
if (typeof console !== 'undefined' && console.log) {
  console.log('mope dive-under ready', window.__MOPE_BUILD || 0);
}

function playerPhasesObstacles(player) {
  return playerIsDiving(player);
}

function playerDiveUnstuckActive(player) {
  return !!(player && player._diveUnstuck && !player.diving);
}

function playerDiveSolidFoodUnstuckActive(player) {
  return !!(player && player._diveSolidFoodUnstuck && !player.diving);
}

function playerDiveObstacleUnstuckActive(player) {
  return playerDiveUnstuckActive(player) || playerDiveSolidFoodUnstuckActive(player);
}

function playerSmoothObstacleUnstuckActive(player) {
  return playerDiveObstacleUnstuckActive(player) || !!(player && player._spiderCobwebUnstuck);
}

function playerOverlappingSolidFoodForDiveUnstuck(player, map) {
  if (!player || !map || typeof FoodSystem === 'undefined' || !FoodSystem.isOverlappingSolidForDiveUnstuck) {
    return false;
  }
  if (playerIsDragonTier(player.animal) || playerPhasesObstacles(player)) return false;
  if (playerSpiderCobwebTerrainBypass(player, map)) return false;
  return FoodSystem.isOverlappingSolidForDiveUnstuck(map, player);
}

function playerSolidFoodObstaclePushMag(player, map) {
  if (!player || !map || typeof FoodSystem === 'undefined' || !FoodSystem.getSolidObstaclePush) return 0;
  const push = FoodSystem.getSolidObstaclePush(map, player);
  return Math.hypot(push.dx || 0, push.dy || 0);
}

function playerSolidFoodObstacleOverlap(player, map) {
  if (!player || !map) return false;
  if (playerIsDragonTier(player.animal) || playerPhasesObstacles(player)) return false;
  if (playerSpiderCobwebTerrainBypass(player, map)) return false;
  return playerSolidFoodObstaclePushMag(player, map) >= 0.45;
}

function playerNearSolidFoodObstacle(player, map) {
  if (!player || !map || typeof FoodSystem === 'undefined' || !FoodSystem.isNearSolidObstacle) return false;
  if (playerIsDragonTier(player.animal) || playerPhasesObstacles(player)) return false;
  if (playerSpiderCobwebTerrainBypass(player, map)) return false;
  return FoodSystem.isNearSolidObstacle(map, player, TILE_SIZE * 1.75);
}

function playerCombinedObstaclePushAt(player, map, x, y) {
  if (!player || !map) return { dx: 0, dy: 0 };
  const hillPush = playerHillOverlapPushAt(player, map, x, y);
  let dx = hillPush.dx || 0;
  let dy = hillPush.dy || 0;
  if (
    x === player.x &&
    y === player.y &&
    typeof FoodSystem !== 'undefined'
  ) {
    let foodPush = { dx: 0, dy: 0 };
    if (
      (player._diveSolidFoodUnstuck || player._spiderCobwebUnstuck) &&
      FoodSystem.getDiveSurfaceObstaclePush
    ) {
      foodPush = FoodSystem.getDiveSurfaceObstaclePush(map, player);
    } else if (FoodSystem.getSolidObstaclePush) {
      foodPush = FoodSystem.getSolidObstaclePush(map, player);
    }
    dx += foodPush.dx || 0;
    dy += foodPush.dy || 0;
  }
  return { dx, dy };
}

function playerSpiderIllegalObstaclePush(player, map) {
  if (!player || !map) return { dx: 0, dy: 0 };
  const hillPush = playerHillOverlapPushAt(player, map, player.x, player.y);
  let dx = hillPush.dx || 0;
  let dy = hillPush.dy || 0;
  if (typeof FoodSystem !== 'undefined' && FoodSystem.getDiveSurfaceObstaclePush) {
    const foodPush = FoodSystem.getDiveSurfaceObstaclePush(map, player);
    dx += foodPush.dx || 0;
    dy += foodPush.dy || 0;
  }
  return { dx, dy };
}

function playerSpiderIllegalObstacleOverlap(player, map) {
  if (!player || !map) return false;
  if (playerSpiderCobwebTerrainBypass(player, map)) return false;
  const push = playerSpiderIllegalObstaclePush(player, map);
  return Math.hypot(push.dx || 0, push.dy || 0) >= 0.45;
}

function playerApplySpiderCobwebUnstuck(player, dt) {
  if (!player || !player._spiderCobwebUnstuck || !game.map) return;
  const map = game.map;
  const push = playerSpiderIllegalObstaclePush(player, map);
  const dx = push.dx || 0;
  const dy = push.dy || 0;
  const mag = Math.hypot(dx, dy);
  if (mag < 0.45) {
    player._spiderCobwebUnstuck = false;
    return;
  }
  const maxStep = TILE_SIZE * DIVE_UNSTUCK_SPEED_TILES * (dt > 0 ? dt : 1 / 60);
  const step = Math.min(mag, maxStep);
  player.x += (dx / mag) * step;
  player.y += (dy / mag) * step;
  const pad = player.size || TILE_SIZE * 0.5;
  player.x = Math.max(pad, Math.min(map.width - pad, player.x));
  player.y = Math.max(pad, Math.min(map.height - pad, player.y));
  if (!playerSpiderIllegalObstacleOverlap(player, map)) player._spiderCobwebUnstuck = false;
}

function playerApplyDiveUnstuck(player, dt) {
  if (!playerDiveObstacleUnstuckActive(player) || !game.map) return;
  const map = game.map;
  const push = playerCombinedObstaclePushAt(player, map, player.x, player.y);
  const dx = push.dx || 0;
  const dy = push.dy || 0;
  const mag = Math.hypot(dx, dy);
  const stillHill =
    playerForbiddenHillOverlap(player, map) &&
    playerHillOverlapMagAt(player, map, player.x, player.y) >= 0.45;
  const stillFood =
    player._diveSolidFoodUnstuck && playerOverlappingSolidFoodForDiveUnstuck(player, map);
  if (mag < 0.45) {
    if (stillHill || stillFood) return;
    player._diveUnstuck = false;
    player._diveSolidFoodUnstuck = false;
    return;
  }
  const maxStep = TILE_SIZE * DIVE_UNSTUCK_SPEED_TILES * (dt > 0 ? dt : 1 / 60);
  const step = Math.min(mag, maxStep);
  player.x += (dx / mag) * step;
  player.y += (dy / mag) * step;
  const pad = player.size || TILE_SIZE * 0.5;
  player.x = Math.max(pad, Math.min(map.width - pad, player.x));
  player.y = Math.max(pad, Math.min(map.height - pad, player.y));
  if (
    player._diveSolidFoodUnstuck &&
    !playerOverlappingSolidFoodForDiveUnstuck(player, map)
  ) {
    player._diveSolidFoodUnstuck = false;
  }
  if (
    !player._diveSolidFoodUnstuck &&
    !(
      playerForbiddenHillOverlap(player, map) &&
      playerHillOverlapMagAt(player, map, player.x, player.y) >= 0.45
    )
  ) {
    player._diveUnstuck = false;
  }
}

function playerIsInDiveWater(player, map) {
  if (!player || !map) return false;
  if (playerPointInWaterSource(map, player.x, player.y)) return true;
  return !!(typeof map.isBodyOfWater === 'function' && map.isBodyOfWater(player.x, player.y));
}

/** Dry ground for mole Dig: anywhere the water dive cannot start. */
function playerMoleCanDig(map, player) {
  return !!(map && player && player.animal === 'mole' && !playerIsInDiveWater(player, map));
}

function playerUsesHoldDigAbility(animal) {
  return animal === 'mole';
}

function playerUsesHoldSpiderWebAbility(animal) {
  return animal === 'spider';
}

function playerSpiderWebAbilityActive(player) {
  const fx = player && player._abilityFx;
  return !!(fx && fx.type === 'spider_web');
}

function playerSpiderWebAbilitySpeedMult(player) {
  return playerSpiderWebAbilityActive(player) ? SPIDER_WEB_ABILITY_SPEED_MULT : 1;
}

function playerHoldAbilityBlocksDash(player) {
  if (!player) return false;
  if (playerUsesHoldSpiderWebAbility(player.animal) && playerSpiderWebAbilityActive(player)) return true;
  if (playerUsesHoldCobraVenomAbility(player.animal) && playerCobraVenomAbilityActive(player)) return true;
  if (playerUsesYetiFreezeAbility(player.animal) && playerYetiSnowballFormActive(player)) return true;
  return false;
}

function playerSpiderCobwebColliderRadiusWorld(player) {
  if (!player) return 0;
  const imgH =
    typeof PlayerSprite !== 'undefined' && PlayerSprite.imgHeight
      ? PlayerSprite.imgHeight
      : MOUSE_SPRITE_REF_HEIGHT;
  return getPlayerContourOuterRadiusWorld(
    player.animal,
    getPlayerEffectiveVisualTileScale(player),
    imgH,
    0
  );
}

function playerSpiderOverlapsCobwebCollider(player, map) {
  if (!player || player.animal !== 'spider' || !map) return false;
  const list = map.cobwebs;
  if (!list || !list.length) return false;
  const radius = playerSpiderCobwebColliderRadiusWorld(player);
  if (radius <= 0) return false;
  const center = typeof player.getCenter === 'function' ? player.getCenter() : { x: player.x, y: player.y };
  for (let i = 0; i < list.length; i++) {
    const cw = list[i];
    const dx = center.x - cw.x;
    const dy = center.y - cw.y;
    if (dx * dx + dy * dy < (radius + cw.r) * (radius + cw.r)) return true;
  }
  return false;
}

function playerSpiderOnCobweb(player, map) {
  return playerSpiderOverlapsCobwebCollider(player, map);
}

function playerSpiderCobwebTerrainBypass(player, map) {
  return playerSpiderOnCobweb(player, map);
}

function entityCanBeCaughtByCobweb(entity) {
  if (!entity || entity._died) return false;
  if (entity.animal === 'spider' || entity._isOceanSnail) return false;
  const tier =
    typeof getAnimalConfigTier === 'function' ? getAnimalConfigTier(entity.animal) : 1;
  return tier >= COBWEB_PREY_MIN_ANIMAL_TIER;
}

function entityCobwebTrapBodyRadiusWorld(entity, map) {
  const ts = (map && map.tileSize) || TILE_SIZE;
  if (typeof foodPlayerContourRadiusWorld === 'function') {
    return foodPlayerContourRadiusWorld(entity, ts);
  }
  const imgH =
    typeof PlayerSprite !== 'undefined' && PlayerSprite.imgHeight
      ? PlayerSprite.imgHeight
      : MOUSE_SPRITE_REF_HEIGHT;
  return getPlayerContourOuterRadiusWorld(
    entity.animal,
    getPlayerEffectiveVisualTileScale(entity),
    imgH,
    0
  );
}

function findCobwebTrapContact(map, entity) {
  const list = map && map.cobwebs;
  if (!list || !list.length || !entity) return null;
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const radius = entityCobwebTrapBodyRadiusWorld(entity, map);
  if (radius <= 0) return null;
  let hit = null;
  let bestDist = Infinity;
  for (let i = 0; i < list.length; i++) {
    const cw = list[i];
    const cr = cw.r || 0;
    const dx = center.x - cw.x;
    const dy = center.y - cw.y;
    const dist = Math.hypot(dx, dy);
    if (dist >= radius + cr) continue;
    if (dist < bestDist) {
      bestDist = dist;
      hit = cw;
    }
  }
  return hit;
}

function entityCobwebPreyActive(entity) {
  return !!entity && !!entity._cobwebPrey;
}

function entityCobwebPreyOverlayAlpha(entity, nowMs) {
  const prey = entity && entity._cobwebPrey;
  if (!prey) return 0;
  if (prey.phase === 'approach') return 1;
  if (prey.fadeStartMs == null) return 1;
  const t = Math.min(1, (nowMs - prey.fadeStartMs) / (prey.fadeMs || COBWEB_PREY_RELEASE_FADE_MS));
  return Math.max(0, 1 - t);
}

function entityCobwebPreySpeedMult(entity, nowMs) {
  const prey = entity && entity._cobwebPrey;
  if (!prey) return 1;
  if (prey._speedMult != null) return prey._speedMult;
  return 1;
}

function updateCobwebPreySpeedMult(entity, dt) {
  const prey = entity && entity._cobwebPrey;
  if (!prey) return;
  const step = dt != null && dt > 0 ? dt : 1 / 60;
  const blend = 1 - Math.exp(-COBWEB_PREY_SLOW_RAMP_RATE * step);
  let mult = prey._speedMult != null ? prey._speedMult : 1;
  if (prey.fadeStartMs != null) {
    mult += (1 - mult) * blend;
    if (mult > 0.992) mult = 1;
    prey._speedMult = mult;
    return;
  }
  const targetSlow = COBWEB_PREY_MOVE_SPEED_MULT;
  const shouldSlow =
    prey.phase === 'caught' ||
    prey.keepSlowThroughApproach ||
    (prey.phase === 'approach' && !prey.approachRetainPreyOverlay);
  const target = shouldSlow ? targetSlow : 1;
  mult += (target - mult) * blend;
  if (Math.abs(mult - target) < 0.01) mult = target;
  prey._speedMult = mult;
}

function cobwebPreyTrapDurationMs(craftMs) {
  const crafted =
    craftMs != null && craftMs > 0 ? Math.min(craftMs, SPIDER_WEB_GROW_MS) : 0;
  return COBWEB_PREY_TRAP_BASE_MS + crafted;
}

function cobwebPreyReleaseOnDamage(entity, nowMs) {
  const prey = entity && entity._cobwebPrey;
  if (!prey || prey.phase !== 'caught' || prey.fadeStartMs != null) return;
  const now = nowMs != null ? nowMs : performance.now();
  schedulePoisonAfterCobwebRelease(entity, prey, now);
  prey.fadeStartMs = now;
}

function updateEntityCobwebPrey(entity, nowMs, dt) {
  const prey = entity && entity._cobwebPrey;
  if (!prey) return;
  updateCobwebPreySpeedMult(entity, dt);
  const now = nowMs != null ? nowMs : performance.now();
  if (prey.fadeStartMs != null) {
    const fadeMs = prey.fadeMs || COBWEB_PREY_RELEASE_FADE_MS;
    if (now - prey.fadeStartMs >= fadeMs) entity._cobwebPrey = null;
    return;
  }
  if (prey.phase === 'approach') {
    const moveMs = prey.approachMoveMs || COBWEB_PREY_APPROACH_MS;
    const swapFadeMs = prey.approachSwapFadeMs || COBWEB_PREY_SWAP_FADE_MS;
    const totalMs = prey.approachRetainPreyOverlay ? moveMs : moveMs + swapFadeMs;
    if (now - prey.approachStartMs >= totalMs) {
      prey.phase = 'caught';
      if (prey.startMs == null) prey.startMs = now;
    }
  }
  updateCobwebPreyPoison(entity, prey, now);
  const trapMs =
    prey.trapDurationMs != null
      ? prey.trapDurationMs
      : cobwebPreyTrapDurationMs(null);
  if (prey.startMs != null && now - prey.startMs >= trapMs) {
    schedulePoisonAfterCobwebRelease(entity, prey, now);
    prey.fadeStartMs = now;
    prey.fadeMs = COBWEB_PREY_RELEASE_FADE_MS;
  }
}

function entityCanBeginCobwebPreyApproach(entity) {
  const prey = entity && entity._cobwebPrey;
  if (!prey) return true;
  if (prey.fadeStartMs != null) return false;
  if (prey.phase === 'approach') return false;
  return prey.phase === 'caught';
}

function beginCobwebPreyApproach(entity, cw, nowMs, opts) {
  const now = nowMs != null ? nowMs : performance.now();
  const keepSlow = !!(opts && opts.keepSlow);
  const replaceTimer = !!(opts && opts.replaceTimer);
  const speedMult =
    opts && opts.speedMult != null
      ? opts.speedMult
      : keepSlow
        ? COBWEB_PREY_MOVE_SPEED_MULT
        : 1;
  entity._cobwebPrey = {
    phase: 'approach',
    approachStartMs: now,
    approachMoveMs: COBWEB_PREY_APPROACH_MS,
    approachSwapFadeMs: COBWEB_PREY_SWAP_FADE_MS,
    keepSlowThroughApproach: keepSlow,
    approachRetainPreyOverlay: keepSlow,
    _speedMult: speedMult,
    fromX: cw.x,
    fromY: cw.y,
    fromDiamWorld: (cw.r || 0) * 2,
    trapDurationMs: cobwebPreyTrapDurationMs(cw.craftMs),
    startMs: replaceTimer ? now : null,
    fadeStartMs: null,
    fadeMs: COBWEB_PREY_RELEASE_FADE_MS,
    _cobwebPoisonStarted: !!(opts && opts.poisonStarted)
  };
}

function tryTrapEntityInCobweb(entity, map) {
  if (!entity || entity._died || !map) return false;
  if (!entityCanBeCaughtByCobweb(entity)) return false;
  if (!entityCanBeginCobwebPreyApproach(entity)) return false;
  const cw = findCobwebTrapContact(map, entity);
  if (!cw) return false;
  if (typeof map.removeCobweb === 'function') map.removeCobweb(cw);
  const prevPrey = entity._cobwebPrey;
  const wasCaught = !!(prevPrey && prevPrey.phase === 'caught' && prevPrey.fadeStartMs == null);
  const speedMult =
    wasCaught && prevPrey._speedMult != null ? prevPrey._speedMult : COBWEB_PREY_MOVE_SPEED_MULT;
  beginCobwebPreyApproach(entity, cw, performance.now(), {
    keepSlow: wasCaught,
    speedMult: wasCaught ? speedMult : 1,
    replaceTimer: wasCaught,
    poisonStarted: !!(prevPrey && prevPrey._cobwebPoisonStarted)
  });
  return true;
}

function worldOffsetToPlayerLocal(dx, dy, angle) {
  return {
    x: dx * Math.cos(angle) + dy * Math.sin(angle),
    y: -dx * Math.sin(angle) + dy * Math.cos(angle)
  };
}

function cobwebPreyApproachMoveEase(prey, nowMs) {
  const moveMs = prey.approachMoveMs || COBWEB_PREY_APPROACH_MS;
  const t = Math.min(1, (nowMs - prey.approachStartMs) / moveMs);
  return 1 - Math.pow(1 - t, 2.4);
}

function cobwebPreyOverlayDimensions(outerRadius) {
  AbilityImages.load(COBWEB_PREY_ABILITY_IMAGE);
  const preyImg = AbilityImages.get(COBWEB_PREY_ABILITY_IMAGE);
  const preyW = outerRadius * 2 * COBWEB_PREY_SIZE_VS_RING;
  let preyH = preyW;
  if (preyImg && preyImg.naturalWidth > 0) {
    const aspect =
      (preyImg.naturalHeight || preyImg.height) / (preyImg.naturalWidth || preyImg.width);
    preyH = preyW * aspect;
  }
  return { w: preyW, h: preyH, img: preyImg };
}

function drawCobwebPreyImageCentered(ctx, preyW, preyH, preyImg, alpha) {
  if (alpha <= 0.001 || !preyImg || !preyImg.complete || preyImg.naturalWidth <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(preyImg, -preyW / 2, -preyH / 2, preyW, preyH);
  ctx.restore();
}

function cobwebPreyPlainAlphaDuringMove(overlayAlpha, elapsed, moveMs, swapFadeMs) {
  const fadeStart = Math.max(0, moveMs - swapFadeMs);
  if (elapsed <= fadeStart) return overlayAlpha;
  const fadeT = Math.min(1, (elapsed - fadeStart) / swapFadeMs);
  return overlayAlpha * (1 - fadeT);
}

function drawEntityCobwebPreyOverlay(ctx, entity, camera, outerRadius, animalAlpha, nowMs) {
  const prey = entity && entity._cobwebPrey;
  if (!prey) return;
  const overlayAlpha = entityCobwebPreyOverlayAlpha(entity, nowMs) * animalAlpha;
  if (overlayAlpha <= 0.001) return;
  const { w: preyW, h: preyH, img: preyImgCached } = cobwebPreyOverlayDimensions(outerRadius);

  if (prey.phase === 'approach') {
    const moveMs = prey.approachMoveMs || COBWEB_PREY_APPROACH_MS;
    const swapFadeMs = prey.approachSwapFadeMs || COBWEB_PREY_SWAP_FADE_MS;
    const elapsed = nowMs - prey.approachStartMs;
    const camScale = camera && camera.scale ? camera.scale : 1;
    const fromSize = (prey.fromDiamWorld || TILE_SIZE) * camScale;
    const retainPrey = !!prey.approachRetainPreyOverlay;

    if (retainPrey) {
      drawCobwebPreyImageCentered(ctx, preyW, preyH, preyImgCached, overlayAlpha);
    }

    if (elapsed < moveMs) {
      const moveEase = cobwebPreyApproachMoveEase(prey, nowMs);
      const wx = prey.fromX + (entity.x - prey.fromX) * moveEase;
      const wy = prey.fromY + (entity.y - prey.fromY) * moveEase;
      const angle = entity.angle != null ? entity.angle : 0;
      const local = worldOffsetToPlayerLocal(wx - entity.x, wy - entity.y, angle);
      const drawW = fromSize + (preyW - fromSize) * moveEase;
      const drawH = fromSize + (preyH - fromSize) * moveEase;
      const plainAlpha = cobwebPreyPlainAlphaDuringMove(
        overlayAlpha,
        elapsed,
        moveMs,
        swapFadeMs
      );
      if (plainAlpha <= 0.001) return;
      AbilityImages.load(SPIDER_WEB_ABILITY_IMAGE);
      const img = AbilityImages.get(SPIDER_WEB_ABILITY_IMAGE);
      if (!img || !img.complete || img.naturalWidth <= 0) return;
      ctx.save();
      ctx.globalAlpha = plainAlpha;
      ctx.drawImage(img, local.x - drawW / 2, local.y - drawH / 2, drawW, drawH);
      ctx.restore();
      return;
    }

    if (retainPrey) return;

    const inT = Math.min(1, (elapsed - moveMs) / swapFadeMs);
    const preyInEase = 1 - Math.pow(1 - inT, 2.2);
    const preyAlpha = overlayAlpha * preyInEase;
    drawCobwebPreyImageCentered(ctx, preyW, preyH, preyImgCached, preyAlpha);
    return;
  }

  drawCobwebPreyImageCentered(ctx, preyW, preyH, preyImgCached, overlayAlpha);
}

function spiderWebGrowT(nowMs, startMs) {
  return Math.min(1, (nowMs - startMs) / SPIDER_WEB_GROW_MS);
}

function spiderWebSizeTilesForT(t) {
  const ease = t * t * (3 - 2 * t);
  return SPIDER_WEB_MIN_TILES + (SPIDER_WEB_MAX_TILES - SPIDER_WEB_MIN_TILES) * ease;
}

function spiderWebAlphaForT(t) {
  const ease = t * t * (3 - 2 * t);
  return SPIDER_WEB_MIN_ALPHA + (1 - SPIDER_WEB_MIN_ALPHA) * ease;
}

function spiderWebRearDirUnit(angle) {
  const fx = Math.cos(angle + Math.PI / 2);
  const fy = Math.sin(angle + Math.PI / 2);
  return { x: -fx, y: -fy };
}

function computeSpiderWebPivotWorld(player) {
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = getPlayerEffectiveVisualTileScale(player);
  const bodyR = foodPlayerBodyRadiusWorld(player, ts);
  const rear = spiderWebRearDirUnit(player.angle);
  const dist = bodyR * SPIDER_WEB_PIVOT_REAR_FRAC;
  return { x: player.x + rear.x * dist, y: player.y + rear.y * dist };
}

function spiderWebTargetHangAngle(player) {
  const rear = spiderWebRearDirUnit(player.angle);
  return Math.atan2(rear.y, rear.x);
}

function updateSpiderWebSwingPhysics(player, fx, dt) {
  if (!player || !fx || fx.type !== 'spider_web') return;
  const target = spiderWebTargetHangAngle(player);
  let hang = fx.webHangAngle != null ? fx.webHangAngle : target;
  let vel = fx.webAngularVel || 0;
  let diff = target - hang;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  vel += diff * SPIDER_WEB_SWING_SPRING * dt;
  vel *= Math.exp(-SPIDER_WEB_SWING_DAMP * dt);
  hang += vel * dt;
  fx.webHangAngle = hang;
  fx.webAngularVel = vel;
  const pivot = computeSpiderWebPivotWorld(player);
  fx.pivotX = pivot.x;
  fx.pivotY = pivot.y;
  const t = spiderWebGrowT(performance.now(), fx.startMs);
  const sizeTiles = spiderWebSizeTilesForT(t);
  const arm = sizeTiles * TILE_SIZE * SPIDER_WEB_ARM_FRAC;
  fx.webCenterX = pivot.x + Math.cos(hang) * arm;
  fx.webCenterY = pivot.y + Math.sin(hang) * arm;
  fx.sizeTiles = sizeTiles;
  fx.alpha = spiderWebAlphaForT(t);
}

function drawCobwebSpriteWorld(ctx, camera, worldX, worldY, diameterWorld, alpha, img, pulsePlaced) {
  if (alpha <= 0.001 || diameterWorld <= 0) return;
  let diam = diameterWorld;
  if (pulsePlaced) {
    const tSec = performance.now() * 0.001;
    const wob = Math.sin(
      tSec * COBWEB_PLACED_PULSE_HZ * Math.PI * 2 + worldX * 0.012 + worldY * 0.009
    );
    diam *= 1 + COBWEB_PLACED_PULSE_SIZE * wob;
  }
  const scale = camera.scale;
  const sx = (worldX - camera.x) * scale + ctx.canvas.width / 2;
  const sy = (worldY - camera.y) * scale + ctx.canvas.height / 2;
  const drawSize = Math.max(1, diam * scale);
  ctx.save();
  ctx.globalAlpha = alpha;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, sx - drawSize / 2, sy - drawSize / 2, drawSize, drawSize);
  } else {
    const r = drawSize / 2;
    ctx.fillStyle = 'rgba(235, 235, 235, 0.55)';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = Math.max(1, r * 0.08);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpiderWebTailPulses(ctx, innerRadius, outerRadius, timeSec) {
  const phase = timeSec * SPIDER_WEB_TAIL_PULSE_HZ * Math.PI * 2;
  const tA = (Math.sin(phase) + 1) * 0.5;
  const tB = (Math.sin(phase + Math.PI) + 1) * 0.5;
  const tipR = outerRadius != null ? outerRadius : innerRadius;
  const rearY = -tipR * 1.08;
  const spread = innerRadius * 0.16;
  const spots = [
    { x: -spread, y: rearY, t: tA },
    { x: spread, y: rearY, t: tB }
  ];
  for (let i = 0; i < spots.length; i++) {
    const spot = spots[i];
    const r = 1.2 + SPIDER_WEB_TAIL_PULSE_MAX_R * spot.t;
    const a = 0.12 + 0.62 * spot.t;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(spot.x, spot.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawActiveSpiderWebBelowPlayer(ctx, camera) {
  const player = game.player;
  const fx = player && player._abilityFx;
  if (!fx || fx.type !== 'spider_web') return;
  AbilityImages.load(SPIDER_WEB_ABILITY_IMAGE);
  const img = AbilityImages.get(SPIDER_WEB_ABILITY_IMAGE);
  const sizeTiles = fx.sizeTiles != null ? fx.sizeTiles : SPIDER_WEB_MIN_TILES;
  const alpha = fx.alpha != null ? fx.alpha : SPIDER_WEB_MIN_ALPHA;
  const cx = fx.webCenterX != null ? fx.webCenterX : player.x;
  const cy = fx.webCenterY != null ? fx.webCenterY : player.y;
  drawCobwebSpriteWorld(ctx, camera, cx, cy, sizeTiles * TILE_SIZE, alpha, img);
}

function commitSpiderWebToMap(player, fx, nowMs) {
  if (!game.map || !fx || typeof game.map.addCobweb !== 'function') return;
  const sizeTiles = fx.sizeTiles != null ? fx.sizeTiles : SPIDER_WEB_MIN_TILES;
  const r = (sizeTiles * TILE_SIZE) / 2;
  if (!(r > 0)) return;
  const alpha = fx.alpha != null ? fx.alpha : SPIDER_WEB_MIN_ALPHA;
  const now = nowMs != null ? nowMs : performance.now();
  const craftMs =
    fx.startMs != null
      ? Math.max(0, Math.min(SPIDER_WEB_GROW_MS, now - fx.startMs))
      : 0;
  const wx =
    fx.webCenterX != null ? fx.webCenterX : fx.pivotX != null ? fx.pivotX : player ? player.x : 0;
  const wy =
    fx.webCenterY != null ? fx.webCenterY : fx.pivotY != null ? fx.pivotY : player ? player.y : 0;
  game.map.addCobweb({
    x: wx,
    y: wy,
    r: r,
    alpha: alpha,
    craftMs: craftMs
  });
}

function releaseSpiderWebOnInputUp(nowMs) {
  const player = game.player;
  if (!player || !playerSpiderWebAbilityActive(player)) return;
  const fx = player._abilityFx;
  if (fx) {
    updateSpiderWebSwingPhysics(player, fx, 1 / 60);
  }
  stopSpiderWebAbility(player, nowMs != null ? nowMs : performance.now(), true);
  player._webBlockedUntilRmbRelease = false;
}

function stopSpiderWebAbility(player, nowMs, startCooldown) {
  if (!player || !playerSpiderWebAbilityActive(player)) return;
  const fx = player._abilityFx;
  if (!fx) return;
  const step = 1 / 60;
  updateSpiderWebSwingPhysics(player, fx, step);
  if (fx.sizeTiles > 0.05) {
    commitSpiderWebToMap(player, fx, nowMs);
  }
  player._abilityFx = null;
  player.abilityActive = false;
  if (player._skipDiveUntilRmbRelease && !playerKickAbilityLocksMove(player)) {
    player._skipDiveUntilRmbRelease = false;
  }
  if (startCooldown) {
    const now = nowMs != null ? nowMs : performance.now();
    player._abilityCooldownUntilMs = now + SPIDER_WEB_COOLDOWN_MS;
    player._abilityCooldownTotalMs = SPIDER_WEB_COOLDOWN_MS;
    player.abilityCooldown = SPIDER_WEB_COOLDOWN_MS / 1000;
  }
}

function tryStartSpiderWebAbility() {
  if (!game.ready || !game.player) return false;
  const player = game.player;
  const nowMs = performance.now();
  if (!playerUsesHoldSpiderWebAbility(player.animal)) return false;
  if (playerClimateBlocksHoldInput(player, nowMs)) return false;
  if (player._webBlockedUntilRmbRelease) return false;
  if (playerSpiderWebAbilityActive(player)) return true;
  if (!playerCanUseAbility()) return false;
  playerInterruptLeftClickDash(player);
  AbilityImages.load(SPIDER_WEB_ABILITY_IMAGE);
  const now = performance.now();
  const hang = spiderWebTargetHangAngle(player);
  const pivot = computeSpiderWebPivotWorld(player);
  player._abilityFx = {
    type: 'spider_web',
    startMs: now,
    webHangAngle: hang,
    webAngularVel: 0,
    pivotX: pivot.x,
    pivotY: pivot.y,
    webCenterX: pivot.x,
    webCenterY: pivot.y,
    sizeTiles: SPIDER_WEB_MIN_TILES,
    alpha: SPIDER_WEB_MIN_ALPHA
  };
  player.abilityActive = true;
  return true;
}

function updateSpiderWebAbilityState(nowMs, dt) {
  const player = game.player;
  if (!player || player._died || isDeathSpectating()) return;
  if (!playerSpiderWebAbilityActive(player) && player._webBlockedUntilRmbRelease) {
    if (!playerAbilityInputHeld()) player._webBlockedUntilRmbRelease = false;
  }
  if (playerSpiderWebAbilityActive(player)) {
    if (playerClimateBlocksHoldInput(player, nowMs)) {
      playerInterruptHoldAbilitiesForClimate(player, nowMs);
      return;
    }
    const fx = player._abilityFx;
    updateSpiderWebSwingPhysics(player, fx, dt > 0 ? dt : 1 / 60);
    const growT = spiderWebGrowT(nowMs, fx.startMs);
    if (growT >= 1) {
      stopSpiderWebAbility(player, nowMs, true);
      player._webBlockedUntilRmbRelease = true;
      return;
    }
    if (!playerAbilityInputHeld()) {
      stopSpiderWebAbility(player, nowMs, true);
      player._webBlockedUntilRmbRelease = false;
    }
    return;
  }
  if (
    playerUsesHoldSpiderWebAbility(player.animal) &&
    playerAbilityInputHeld() &&
    !player._webBlockedUntilRmbRelease &&
    !playerClimateBlocksHoldInput(player, nowMs) &&
    playerCanUseAbility() &&
    !abilityInputDelayBlocksAction(nowMs)
  ) {
    tryStartSpiderWebAbility();
  }
}

function playerUsesDigHoleAbility(animal) {
  return animal === 'rabbit' || animal === 'arctic_hare';
}

function digHoleWorldPointBehindPlayer(player, distTiles) {
  const dist = (distTiles != null ? distTiles : DIG_HOLE_BEHIND_TILES) * TILE_SIZE;
  const ang = player.angle;
  const fx = Math.cos(ang + Math.PI / 2);
  const fy = Math.sin(ang + Math.PI / 2);
  return { x: player.x - fx * dist, y: player.y - fy * dist };
}

function playerPointForbiddenForDigHole(map, x, y) {
  if (!map) return true;
  if (playerPointInWaterSource(map, x, y)) return true;
  if (typeof map.isLava === 'function' && map.isLava(x, y)) return true;
  if (typeof pointInLavaLakeAreaForHills === 'function' && pointInLavaLakeAreaForHills(map, x, y)) {
    return true;
  }
  return false;
}

function playerCanDigHole(map, player) {
  if (!map || !player || !playerUsesDigHoleAbility(player.animal)) return false;
  if (playerPointForbiddenForDigHole(map, player.x, player.y)) return false;
  const behind = digHoleWorldPointBehindPlayer(player);
  if (playerPointForbiddenForDigHole(map, behind.x, behind.y)) return false;
  if (typeof map.canPlacePlayerDugHole === 'function' && !map.canPlacePlayerDugHole(behind.x, behind.y)) {
    return false;
  }
  return true;
}

function playerCanStartDive(player, map) {
  if (!player || player._died || isDeathSpectating()) return false;
  const now = performance.now();
  if (playerIsPoisoned(player, now)) return false;
  if (playerClimateBlocksHoldInput(player, now)) return false;
  if (player.diving) return false;
  if (player._diveCooldownUntilMs && now < player._diveCooldownUntilMs) {
    return false;
  }
  if (!map) return false;
  if (playerIsInDiveWater(player, map)) return true;
  if (player.animal === 'mole') return false;
  if (player._diveReenterFromHill) {
    if (player._diveUnstuck) return true;
    if (typeof map.isPointNearHillOrRock === 'function') {
      if (map.isPointNearHillOrRock(player.x, player.y, TILE_SIZE * 1.75)) return true;
    } else if (map.isPointOnHillOrRock(player.x, player.y, true)) {
      return true;
    }
    if (playerSolidFoodObstacleOverlap(player, map)) return true;
    return playerNearSolidFoodObstacle(player, map);
  }
  return false;
}

function playerUsesHoldChargeAbility(animal) {
  return !!CHARGE_ABILITY_ANIMALS[animal];
}

function playerUsesRammerAbility(animal) {
  return Object.prototype.hasOwnProperty.call(RAMMER_DAMAGE, animal);
}

function rammerKnockDirFromAttacker(attacker) {
  if (!attacker) return null;
  const ang = attacker.angle;
  const nx = Math.cos(ang + Math.PI / 2);
  const ny = Math.sin(ang + Math.PI / 2);
  const d = Math.hypot(nx, ny);
  if (d < 1e-6) return null;
  return { nx: nx / d, ny: ny / d };
}

function rammerChargeKnockProgress(attacker, nowMs) {
  return playerChargeAbilityBlend(attacker, nowMs);
}

function rammerKnockTilesForProgress(progress) {
  const t = Math.max(0, Math.min(1, progress));
  return RAMMER_KNOCK_MIN_TILES + (RAMMER_KNOCK_MAX_TILES - RAMMER_KNOCK_MIN_TILES) * t;
}

function playerUsesHoldInflateAbility(animal) {
  return animal === 'pufferfish';
}

function playerUsesHoldShellAbility(animal) {
  return animal === 'crab' || animal === 'turtle';
}

function playerUsesHoldStyleAbility(animal) {
  return (
    playerUsesHoldChargeAbility(animal) ||
    playerUsesHoldInflateAbility(animal) ||
    playerUsesHoldShellAbility(animal) ||
    playerUsesHoldDigAbility(animal) ||
    playerUsesHoldSpiderWebAbility(animal) ||
    playerUsesHoldCobraVenomAbility(animal) ||
    playerUsesYetiFreezeAbility(animal)
  );
}

function playerUsesDragonFireAbility(animal) {
  return playerIsDragonTier(animal);
}

function rammerEntityContourRadiusWorld(entity, nowMs) {
  if (!entity) return 0;
  if (entity._isOceanSnail && typeof snailContourRadiusWorld === 'function') {
    const ts = (game.map && game.map.tileSize) || TILE_SIZE;
    return snailContourRadiusWorld(ts);
  }
  if (entity.animal && typeof foodPlayerContourRadiusWorld === 'function') {
    const ts = (game.map && game.map.tileSize) || TILE_SIZE;
    return foodPlayerContourRadiusWorld(entity, ts);
  }
  return entityContourRadiusWorld(entity, nowMs);
}

function rammerTargetIsMushroomBush(ob) {
  const list = game.map && game.map.mushroomBushes;
  return !!(ob && list && list.indexOf(ob) >= 0);
}

function rammerChargeDestructibleKind(ob) {
  if (!ob || ob._eatPull) return null;
  if (ob._isOceanSnail) return 'snail';
  if (ob.kind === 'conch') return 'conch';
  if (rammerTargetIsMushroomBush(ob)) return 'mushroom_bush';
  return null;
}

function rammerTargetContourRadiusWorld(target, nowMs) {
  if (!target) return 0;
  const map = game.map;
  const ts = (map && map.tileSize) || TILE_SIZE;
  const kind = rammerChargeDestructibleKind(target);
  if (kind === 'mushroom_bush' && typeof mushroomBushCollisionRadiusWorld === 'function') {
    return mushroomBushCollisionRadiusWorld(ts);
  }
  if (kind === 'conch' && map && typeof foodGetCollisionCircle === 'function') {
    return foodGetCollisionCircle(map, target, ts).r;
  }
  return rammerEntityContourRadiusWorld(target, nowMs);
}

function rammerContourTouchSlopWorld() {
  const eps =
    typeof FOOD_PLAYER_COLLISION_EPS !== 'undefined' ? FOOD_PLAYER_COLLISION_EPS : 0.2;
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  return eps + ts * 0.08;
}

function rammerCirclesTouch(ax, ay, ar, bx, by, br, slop) {
  const touch = ar + br + (slop != null ? slop : 0);
  return Math.hypot(ax - bx, ay - by) <= touch;
}

/** Contour-ring contact — includes movement segment so hits register before push separation. */
function rammerContourHitsTarget(attacker, target, nowMs, moveStartX, moveStartY) {
  if (!attacker || !target) return false;
  const tc =
    typeof target.getCenter === 'function' ? target.getCenter() : { x: target.x, y: target.y };
  const ar = rammerEntityContourRadiusWorld(attacker, nowMs);
  const tr = rammerTargetContourRadiusWorld(target, nowMs);
  const slop = rammerContourTouchSlopWorld();
  const ecx = attacker.x;
  const ecy = attacker.y;
  if (rammerCirclesTouch(ecx, ecy, ar, tc.x, tc.y, tr, slop)) return true;

  const sx = moveStartX != null ? moveStartX : ecx;
  const sy = moveStartY != null ? moveStartY : ecy;
  const segDx = ecx - sx;
  const segDy = ecy - sy;
  const segLen2 = segDx * segDx + segDy * segDy;
  if (segLen2 < 1e-8) return false;
  let t = ((tc.x - sx) * segDx + (tc.y - sy) * segDy) / segLen2;
  t = Math.max(0, Math.min(1, t));
  const cx = sx + segDx * t;
  const cy = sy + segDy * t;
  return rammerCirclesTouch(cx, cy, ar, tc.x, tc.y, tr, slop);
}

function rammerStopChargeAfterHit(attacker, nowMs) {
  if (!attacker) return;
  stopChargeAbility(attacker, nowMs, true);
  attacker._chargeBlockedUntilRmbRelease = true;
}

function rammerApplyChargeKnockback(attacker, target, nowMs) {
  const knockTiles = rammerKnockTilesForProgress(rammerChargeKnockProgress(attacker, nowMs));
  const dir = rammerKnockDirFromAttacker(attacker);
  if (dir && knockTiles > 0) {
    entityApplyAbilityKnockback(target, dir.nx, dir.ny, {
      mode: 'ram',
      travelTiles: knockTiles,
      knockMult: 1
    });
  }
}

function rammerApplyDestructibleChargeKnockback(attacker, target) {
  const dir = rammerKnockDirFromAttacker(attacker);
  if (dir) {
    entityApplyAbilityKnockback(target, dir.nx, dir.ny, {
      mode: 'ram',
      travelTiles: RAMMER_DESTRUCTIBLE_KNOCK_TILES,
      knockMult: 1
    });
  }
}

function rammerAttackerCanKnockDestructible(attacker, kind) {
  if (kind === 'mushroom_bush') return true;
  if (kind === 'conch') {
    const tier =
      typeof foodPlayerFeatureTier === 'function'
        ? foodPlayerFeatureTier(attacker)
        : typeof attacker.getTier === 'function'
          ? attacker.getTier()
          : 1;
    return typeof foodCanConsumeByTier === 'function' && foodCanConsumeByTier('conch', tier);
  }
  return false;
}

function rammerDestructibleKnockReady(ob, nowMs) {
  if (!ob) return false;
  if (ob._abilityKnockback) return false;
  if (ob._destructibleBiteFlight) {
    const now = nowMs != null ? nowMs : performance.now();
    if (ob._biteFlightEndMs == null || now < ob._biteFlightEndMs) return false;
  }
  return true;
}

/** While charging, skip bite/drag on these props — knock comes from `updateRammerChargeHits`. */
function rammerChargeSkipsDestructibleBiteDrag(player, ob) {
  if (!player || !ob) return false;
  if (!playerUsesRammerAbility(player.animal) || !playerChargeAbilityActive(player)) return false;
  if (ob._isOceanSnail) return false;
  if (rammerTargetIsMushroomBush(ob)) return true;
  if (ob.kind === 'conch') {
    return rammerAttackerCanKnockDestructible(player, 'conch');
  }
  return false;
}

function rammerTryHitDestructible(attacker, ob, kind, nowMs, moveStartX, moveStartY) {
  if (!attacker || !ob || !kind) return false;
  if (kind !== 'mushroom_bush' && kind !== 'conch') return false;
  if (!playerUsesRammerAbility(attacker.animal)) return false;
  if (!playerChargeAbilityActive(attacker)) return false;
  if (!rammerAttackerCanKnockDestructible(attacker, kind)) return false;
  if (!rammerDestructibleKnockReady(ob, nowMs)) return false;
  if (!rammerContourHitsTarget(attacker, ob, nowMs, moveStartX, moveStartY)) return false;
  rammerApplyDestructibleChargeKnockback(attacker, ob);
  return true;
}

function forEachRammerChargeDestructibleNear(attacker, nowMs, moveStartX, moveStartY, fn) {
  const map = game.map;
  if (!map || !attacker || typeof fn !== 'function') return;
  const ts = map.tileSize || TILE_SIZE;
  const ecx = attacker.x;
  const ecy = attacker.y;
  const ar = rammerEntityContourRadiusWorld(attacker, nowMs);
  const margin = ar + ts * 6;

  const mbList = map.mushroomBushes;
  if (mbList && mbList.length && typeof foodQueryMushroomBushIndices === 'function') {
    const indices = foodQueryMushroomBushIndices(
      map,
      ecx - margin,
      ecy - margin,
      ecx + margin,
      ecy + margin
    );
    for (let i = 0; i < indices.length; i++) {
      const mb = mbList[indices[i]];
      if (!mb || mb._eatPull) continue;
      fn(mb, 'mushroom_bush');
    }
  }

  const items = map.foodItems;
  if (items && items.length && typeof foodQueryIndices === 'function') {
    const foodNear = foodQueryIndices(map, ecx - margin, ecy - margin, ecx + margin, ecy + margin);
    if (foodNear) {
      for (let j = 0; j < foodNear.length; j++) {
        const f = items[foodNear[j]];
        if (!f || !f.active || !f.landed || f.kind !== 'conch') continue;
        fn(f, 'conch');
      }
    }
  }
}

function rammerTryHitTarget(attacker, target, nowMs, moveStartX, moveStartY) {
  if (!attacker || !target || target === attacker || target._died) return false;
  if (!playerUsesRammerAbility(attacker.animal)) return false;
  if (!playerChargeAbilityActive(attacker)) return false;
  const fx = attacker._abilityFx;
  if (fx && fx._rammerHitDone) return false;
  if (!rammerContourHitsTarget(attacker, target, nowMs, moveStartX, moveStartY)) return false;

  const damage = RAMMER_DAMAGE[attacker.animal];
  if (damage > 0) entityApplyFlatAbilityDamage(target, damage, nowMs, attacker);
  if (!entityImmuneToStunFreezeCcAbilities(target, nowMs)) {
    entityStartStun(target, nowMs, { fromCcAbility: true });
  }
  rammerApplyChargeKnockback(attacker, target, nowMs);
  if (fx) fx._rammerHitDone = true;
  return true;
}

function updateRammerChargeHitsForAttacker(attacker, nowMs, moveStartX, moveStartY) {
  if (!attacker || attacker._died || !playerUsesRammerAbility(attacker.animal)) return false;
  if (!playerChargeAbilityActive(attacker)) return false;
  const fx = attacker._abilityFx;
  if (!fx) return false;

  forEachRammerChargeDestructibleNear(attacker, nowMs, moveStartX, moveStartY, function (ob, kind) {
    rammerTryHitDestructible(attacker, ob, kind, nowMs, moveStartX, moveStartY);
  });

  if (fx._rammerHitDone) return false;

  let cancelCharge = false;
  forEachPuncherCollisionTarget(attacker, function (target) {
    if (cancelCharge) return;
    if (rammerTryHitTarget(attacker, target, nowMs, moveStartX, moveStartY)) cancelCharge = true;
  });
  return cancelCharge;
}

function updateRammerChargeHits(nowMs, moveStartX, moveStartY) {
  if (game.player) {
    const sx = moveStartX != null ? moveStartX : game.player.x;
    const sy = moveStartY != null ? moveStartY : game.player.y;
    if (updateRammerChargeHitsForAttacker(game.player, nowMs, sx, sy)) {
      rammerStopChargeAfterHit(game.player, nowMs);
    }
  }
}

function playerAbilityKeyHeld() {
  if (typeof chatBlocksGameplay === 'function' && chatBlocksGameplay()) return false;
  return !!game.keys['KeyW'];
}

function playerAbilityInputHeld() {
  return !!(game.mouseRightHeld || playerAbilityKeyHeld());
}

function abilityInputDelayBlocksAction(nowMs) {
  const pending = game._abilityInputPendingFireMs;
  if (pending == null) return false;
  if (!playerAbilityInputHeld()) return false;
  return nowMs < pending;
}

function scheduleAbilityInputBegin(nowMs) {
  if (!game.ready || !game.player) return;
  if (typeof chatBlocksGameplay === 'function' && chatBlocksGameplay()) return;
  if (game._abilityInputPendingFireMs != null) return;
  const now = nowMs != null ? nowMs : performance.now();
  game._abilityInputPendingFireMs = now + ABILITY_INPUT_DELAY_MS;
}

function clearAbilityInputPendingIfReleased() {
  if (!playerAbilityInputHeld()) {
    game._abilityInputPendingFireMs = null;
    if (game.player) playerClearPendingDiveAfterInstantAbility(game.player);
  }
}

function updateAbilityInputDelay(nowMs) {
  const pending = game._abilityInputPendingFireMs;
  if (pending == null) return;
  if (!playerAbilityInputHeld()) {
    game._abilityInputPendingFireMs = null;
    return;
  }
  if (nowMs >= pending) {
    game._abilityInputPendingFireMs = null;
    tryBeginAbilityInput();
  }
}

function tryBeginAbilityInput() {
  if (!game.ready || !game.player) return;
  if (typeof chatBlocksGameplay === 'function' && chatBlocksGameplay()) return;
  const player = game.player;
  const nowMs = performance.now();
  if (playerClimateBlocksHoldInput(player, nowMs)) return;
  if (playerUsesHoldChargeAbility(player.animal)) {
    if (tryStartChargeAbility()) player._skipDiveUntilRmbRelease = true;
    else tryBeginDiveFromInput();
  } else if (playerUsesHoldInflateAbility(player.animal)) {
    tryStartInflateAbility();
  } else if (playerUsesHoldShellAbility(player.animal)) {
    if (playerCrabOrTurtleShellEligible(game.map, player)) {
      if (tryStartShellAbility()) player._skipDiveUntilRmbRelease = true;
    } else {
      tryBeginDiveFromInput();
    }
  } else if (playerUsesHoldDigAbility(player.animal) && game.map && playerMoleCanDig(game.map, player)) {
    tryStartMoleDig(player);
  } else if (playerUsesHoldSpiderWebAbility(player.animal)) {
    if (tryStartSpiderWebAbility()) player._skipDiveUntilRmbRelease = true;
    else tryBeginDiveFromInput();
  } else if (playerUsesHoldCobraVenomAbility(player.animal)) {
    updateCobraVenomAbilityState(performance.now());
  } else if (playerUsesYetiFreezeAbility(player.animal)) {
    tryStartYetiHoldAbility();
  } else if (playerUsesHoldOctopusDisguiseAbility(player.animal)) {
    if (tryStartOctopusDisguiseHold()) player._skipDiveUntilRmbRelease = true;
    else tryBeginDiveFromInput();
  } else if (tryUsePlayerAbility()) {
    player._skipDiveUntilRmbRelease = true;
    player._awaitDiveAfterInstantAbility = true;
    playerTryFinishRmbAbilityForDive();
  } else {
    tryBeginDiveFromInput();
  }
}

function playerChargeAbilityActive(player) {
  const fx = player && player._abilityFx;
  return !!(fx && fx.type === 'charge');
}

function playerChargeAbilitySpeedMult(player) {
  return playerChargeAbilityActive(player) ? CHARGE_ABILITY_SPEED_MULT : 1;
}

function smoothstep01(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function playerChargeAbilityBlend(player, nowMs) {
  if (!player) return 0;
  const now = nowMs != null ? nowMs : performance.now();
  const fx = player._abilityFx;
  if (fx && fx.type === 'charge') {
    return smoothstep01((now - fx.startMs) / CHARGE_ABILITY_BLEND_MS);
  }
  if (player._chargeBlendOutMs != null) {
    const t = 1 - (now - player._chargeBlendOutMs) / CHARGE_ABILITY_BLEND_MS;
    if (t <= 0) {
      player._chargeBlendOutMs = null;
      return 0;
    }
    return smoothstep01(t);
  }
  return 0;
}

function stopChargeAbility(player, nowMs, startCooldown) {
  if (!player || !playerChargeAbilityActive(player)) return;
  player._chargeBlendOutMs = nowMs != null ? nowMs : performance.now();
  player._abilityFx = null;
  player.abilityActive = false;
  if (startCooldown) {
    const now = nowMs != null ? nowMs : performance.now();
    player._abilityCooldownUntilMs = now + CHARGE_ABILITY_COOLDOWN_MS;
    player._abilityCooldownTotalMs = CHARGE_ABILITY_COOLDOWN_MS;
    player.abilityCooldown = CHARGE_ABILITY_COOLDOWN_MS / 1000;
  }
}

function tryStartChargeAbility() {
  if (!game.ready || !game.player) return false;
  const player = game.player;
  const nowMs = performance.now();
  if (!playerUsesHoldChargeAbility(player.animal)) return false;
  if (playerClimateBlocksHoldInput(player, nowMs)) return false;
  if (player._chargeBlockedUntilRmbRelease) return false;
  if (playerChargeAbilityActive(player)) return true;
  if (!playerCanUseAbility()) return false;
  playerInterruptLeftClickDash(player);
  const imageName = CHARGE_ABILITY_ANIMALS[player.animal];
  AbilityImages.load(imageName);
  player._abilityFx = { type: 'charge', startMs: performance.now(), image: imageName };
  player.abilityActive = true;
  player._chargeBlendOutMs = null;
  return true;
}

function updateChargeAbilityState(nowMs) {
  const player = game.player;
  if (!player || player._died || isDeathSpectating()) return;
  if (playerChargeAbilityActive(player)) {
    if (playerClimateBlocksHoldInput(player, nowMs)) {
      playerInterruptHoldAbilitiesForClimate(player, nowMs);
      return;
    }
    const fx = player._abilityFx;
    if (nowMs - fx.startMs >= CHARGE_ABILITY_DURATION_MS) {
      stopChargeAbility(player, nowMs, true);
      player._chargeBlockedUntilRmbRelease = true;
      return;
    }
    if (!playerAbilityInputHeld()) {
      stopChargeAbility(player, nowMs, true);
      player._chargeBlockedUntilRmbRelease = false;
    }
    return;
  }
  if (
    playerUsesHoldChargeAbility(player.animal) &&
    playerAbilityInputHeld() &&
    !player._chargeBlockedUntilRmbRelease &&
    !playerClimateBlocksHoldInput(player, nowMs) &&
    playerCanUseAbility() &&
    !abilityInputDelayBlocksAction(nowMs)
  ) {
    tryStartChargeAbility();
  }
}

function playerInflateAbilityActive(player) {
  const fx = player && player._abilityFx;
  return !!(fx && fx.type === 'inflate');
}

function getInflateScale(fx, nowMs) {
  if (!fx || fx.type !== 'inflate') return 1;
  const elapsed = nowMs - fx.phaseStartMs;
  const t = Math.min(1, elapsed / PUFFERFISH_INFLATE_MS);
  const ease = smoothstep01(t);
  if (fx.phase === 'inflate') {
    return 1 + (PUFFERFISH_INFLATE_SCALE_MULT - 1) * ease;
  }
  if (fx.phase === 'inflated') {
    return PUFFERFISH_INFLATE_SCALE_MULT;
  }
  if (fx.phase === 'deflate') {
    const from = fx.deflateFromScale != null ? fx.deflateFromScale : PUFFERFISH_INFLATE_SCALE_MULT;
    return from - (from - 1) * ease;
  }
  return 1;
}

function getPlayerInflateScale(player, nowMs) {
  if (!playerInflateAbilityActive(player)) return 1;
  return getInflateScale(player._abilityFx, nowMs != null ? nowMs : performance.now());
}

function playerInflateDrawUsesAbilityImage(fx) {
  return !!(fx && fx.phase !== 'deflate');
}

function playerInflateAbilitySpeedMult(player, nowMs) {
  if (!playerInflateAbilityActive(player)) return 1;
  const now = nowMs != null ? nowMs : performance.now();
  const fx = player._abilityFx;
  if (!fx || fx.type !== 'inflate') return 1;
  let t = 0;
  if (fx.phase === 'inflated') {
    t = 1;
  } else if (fx.phase === 'inflate') {
    const elapsed = now - fx.phaseStartMs;
    t = smoothstep01(Math.min(1, elapsed / PUFFERFISH_INFLATE_MS));
  } else if (fx.phase === 'deflate') {
    const scale = getInflateScale(fx, now);
    if (scale <= 1.001) return 1;
    t = (scale - 1) / (PUFFERFISH_INFLATE_SCALE_MULT - 1);
  }
  return 1 - (1 - PUFFERFISH_INFLATE_SPEED_MULT) * Math.max(0, Math.min(1, t));
}

function pufferfishInflateContactActive(player, nowMs) {
  if (!player || player.animal !== 'pufferfish' || !playerInflateAbilityActive(player)) return false;
  const fx = player._abilityFx;
  if (!fx || fx.phase === 'deflate') return false;
  const now = nowMs != null ? nowMs : performance.now();
  return getInflateScale(fx, now) > 1.001;
}

function pufferfishInflateContourRadiusWorld(player, nowMs) {
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  if (typeof foodPlayerContourRadiusWorld === 'function') {
    return foodPlayerContourRadiusWorld(player, ts);
  }
  const scale = getPlayerInflateScale(player, nowMs);
  return rammerEntityContourRadiusWorld(player, nowMs) * scale;
}

function pufferfishInflateTryHitTarget(attacker, target, nowMs) {
  if (!pufferfishInflateContactActive(attacker, nowMs)) return false;
  if (!attacker || !target || target === attacker || target._died) return false;
  const fx = attacker._abilityFx;
  if (!fx || fx.type !== 'inflate') return false;
  if (!fx._inflateHitAt) fx._inflateHitAt = new Map();
  const lastHit = fx._inflateHitAt.get(target);
  if (lastHit != null && nowMs - lastHit < PUFFERFISH_INFLATE_HIT_COOLDOWN_MS) return false;

  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  const ar = pufferfishInflateContourRadiusWorld(attacker, nowMs);
  const tr = rammerEntityContourRadiusWorld(target, nowMs);
  const ac =
    typeof attacker.getCenter === 'function' ? attacker.getCenter() : { x: attacker.x, y: attacker.y };
  const tc =
    typeof target.getCenter === 'function' ? target.getCenter() : { x: target.x, y: target.y };
  const dist = Math.hypot(tc.x - ac.x, tc.y - ac.y);
  const slop = rammerContourTouchSlopWorld();
  if (dist > ar + tr + slop) return false;

  entityApplyFlatAbilityDamage(target, PUFFERFISH_INFLATE_CONTACT_DAMAGE, nowMs, attacker);
  if (!entityImmuneToStunFreezeCcAbilities(target, nowMs)) {
    entityStartStun(target, nowMs, { fromCcAbility: true });
  }
  const dir =
    typeof entityKnockDirectionAwayFrom === 'function'
      ? entityKnockDirectionAwayFrom(attacker, target)
      : null;
  if (dir) {
    entityApplyAbilityKnockback(target, dir.nx, dir.ny, {
      mode: 'ram',
      travelTiles: PUFFERFISH_INFLATE_CONTACT_KNOCK_TILES,
      knockMult: 1
    });
  }
  fx._inflateHitAt.set(target, nowMs);
  return true;
}

function updatePufferfishInflateHitsForAttacker(attacker, nowMs) {
  if (!attacker || attacker._died || attacker.animal !== 'pufferfish') return;
  if (!pufferfishInflateContactActive(attacker, nowMs)) return;
  forEachPuncherCollisionTarget(attacker, function (target) {
    pufferfishInflateTryHitTarget(attacker, target, nowMs);
  });
}

function updatePufferfishInflateHits(nowMs) {
  if (game.player) updatePufferfishInflateHitsForAttacker(game.player, nowMs);
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let i = 0; i < world.length; i++) {
      const ent = world[i];
      if (!ent || ent._died) continue;
      updatePufferfishInflateHitsForAttacker(ent, nowMs);
    }
  }
}

function beginInflateDeflate(player, nowMs, fromScale, blockedUntilRelease) {
  const fx = player._abilityFx;
  if (!fx || fx.type !== 'inflate') return;
  fx.phase = 'deflate';
  fx.phaseStartMs = nowMs;
  fx.deflateFromScale = fromScale;
  if (blockedUntilRelease) player._inflateBlockedUntilRelease = true;
}

function stopInflateAbility(player, nowMs, startCooldown) {
  if (!player || !playerInflateAbilityActive(player)) return;
  player._abilityFx = null;
  player.abilityActive = false;
  if (player._skipDiveUntilRmbRelease && !playerKickAbilityLocksMove(player)) {
    player._skipDiveUntilRmbRelease = false;
  }
  if (startCooldown) {
    const now = nowMs != null ? nowMs : performance.now();
    player._abilityCooldownUntilMs = now + PUFFERFISH_INFLATE_COOLDOWN_MS;
    player._abilityCooldownTotalMs = PUFFERFISH_INFLATE_COOLDOWN_MS;
    player.abilityCooldown = PUFFERFISH_INFLATE_COOLDOWN_MS / 1000;
  }
}

function tryStartInflateAbility() {
  if (!game.ready || !game.player) return false;
  const player = game.player;
  const nowMs = performance.now();
  if (!playerUsesHoldInflateAbility(player.animal)) return false;
  if (player._inflateBlockedUntilRelease) return false;
  if (playerInflateAbilityActive(player)) return true;
  if (!playerCanUseAbility()) return false;
  playerInterruptLeftClickDash(player);
  if (player.diving) playerStopDive(player, performance.now());
  AbilityImages.load(PUFFERFISH_INFLATE_IMAGE);
  const now = performance.now();
  player._abilityFx = {
    type: 'inflate',
    phase: 'inflate',
    phaseStartMs: now,
    image: PUFFERFISH_INFLATE_IMAGE,
    _inflateHitAt: new Map()
  };
  player.abilityActive = true;
  player._skipDiveUntilRmbRelease = true;
  return true;
}

function updateInflateAbilityState(nowMs) {
  const player = game.player;
  if (!player || player._died || isDeathSpectating()) return;
  if (!playerUsesHoldInflateAbility(player.animal)) return;

  updatePufferfishInflateHits(nowMs);

  const fx = player._abilityFx;
  if (fx && fx.type === 'inflate') {
    if (playerClimateBlocksHoldInput(player, nowMs)) {
      playerInterruptHoldAbilitiesForClimate(player, nowMs);
      return;
    }
    player.abilityActive = true;
    const elapsed = nowMs - fx.phaseStartMs;
    const inputHeld = playerAbilityInputHeld();

    if (fx.phase === 'inflate') {
      if (elapsed >= PUFFERFISH_INFLATE_MS) {
        fx.phase = 'inflated';
        fx.phaseStartMs = nowMs;
      } else if (!inputHeld && elapsed >= PUFFERFISH_INFLATE_INPUT_GRACE_MS) {
        beginInflateDeflate(player, nowMs, getInflateScale(fx, nowMs), false);
      }
      return;
    }

    if (fx.phase === 'inflated') {
      if (!inputHeld) {
        beginInflateDeflate(player, nowMs, PUFFERFISH_INFLATE_SCALE_MULT, false);
      } else if (elapsed >= PUFFERFISH_INFLATED_HOLD_MS) {
        beginInflateDeflate(player, nowMs, PUFFERFISH_INFLATE_SCALE_MULT, true);
      }
      return;
    }

    if (fx.phase === 'deflate') {
      if (elapsed >= PUFFERFISH_INFLATE_MS) {
        stopInflateAbility(player, nowMs, true);
        player._inflateBlockedUntilRelease = !!fx._climateInterruptCooldown;
      }
    }
    return;
  }

  if (
    playerAbilityInputHeld() &&
    !player._inflateBlockedUntilRelease &&
    !playerClimateBlocksHoldInput(player, nowMs) &&
    playerCanUseAbility() &&
    !abilityInputDelayBlocksAction(nowMs)
  ) {
    tryStartInflateAbility();
  }
}

function playerShellAbilityActive(player) {
  const fx = player && player._abilityFx;
  return !!(fx && fx.type === 'shell');
}

function getShellBlend(fx, nowMs) {
  if (!fx || fx.type !== 'shell') return 0;
  const elapsed = nowMs - fx.phaseStartMs;
  const t = Math.min(1, elapsed / SHELL_TUCK_MS);
  const ease = smoothstep01(t);
  if (fx.phase === 'tuck_in') return ease;
  if (fx.phase === 'shelled') return 1;
  if (fx.phase === 'tuck_out') return smoothstep01(1 - t);
  return 0;
}

function playerShellTuckMs(player) {
  if (player && (player.animal === 'turtle' || player.animal === 'crab')) return TURTLE_SHELL_TUCK_MS;
  return SHELL_TUCK_MS;
}

function getHideShellDrawState(fx, nowMs) {
  const elapsed = nowMs - fx.phaseStartMs;
  const tuckMs = TURTLE_SHELL_TUCK_MS;
  if (fx.phase === 'tuck_in') {
    const t = Math.min(1, elapsed / tuckMs);
    return { retract: smoothstep01(t), abilityShow: 0 };
  }
  if (fx.phase === 'shelled') return { retract: 1, abilityShow: 1 };
  if (fx.phase === 'tuck_out') {
    const t = Math.min(1, elapsed / tuckMs);
    return { retract: 1 - smoothstep01(t), abilityShow: 0 };
  }
  return { retract: 0, abilityShow: 0 };
}

function getTurtleShellDrawState(fx, nowMs) {
  return getHideShellDrawState(fx, nowMs);
}

function getCrabShellDrawState(fx, nowMs) {
  return getHideShellDrawState(fx, nowMs);
}

function getShellSpeedBlend(fx, nowMs, animal) {
  if (animal === 'turtle' || animal === 'crab') {
    const st = getHideShellDrawState(fx, nowMs);
    return Math.max(st.retract * 0.9, st.abilityShow);
  }
  return getShellBlend(fx, nowMs);
}

function playerShellAbilitySpeedMult(player, nowMs) {
  if (!playerShellAbilityActive(player)) return 1;
  const now = nowMs != null ? nowMs : performance.now();
  const blend = getShellSpeedBlend(player._abilityFx, now, player.animal);
  return 1 - (1 - SHELL_SPEED_MULT) * blend;
}

function beginShellTuckOut(player, nowMs, blockedUntilRelease) {
  const fx = player._abilityFx;
  if (!fx || fx.type !== 'shell') return;
  if (fx.phase === 'tuck_out') return;
  fx.phase = 'tuck_out';
  fx.phaseStartMs = nowMs;
  if (blockedUntilRelease) player._shellBlockedUntilRelease = true;
}

function stopShellAbility(player) {
  if (!player || !playerShellAbilityActive(player)) return;
  player._abilityFx = null;
  player.abilityActive = false;
  if (player._skipDiveUntilRmbRelease && !playerKickAbilityLocksMove(player)) {
    player._skipDiveUntilRmbRelease = false;
  }
}

function tryStartShellAbility() {
  if (!game.ready || !game.player || !game.map) return false;
  const player = game.player;
  const nowMs = performance.now();
  if (!playerUsesHoldShellAbility(player.animal)) return false;
  if (playerClimateBlocksHoldInput(player, nowMs)) return false;
  if (player._shellBlockedUntilRelease) return false;
  if (!playerCrabOrTurtleShellEligible(game.map, player)) return false;
  if (playerIsPoisoned(player, performance.now())) return false;
  if (playerShellAbilityActive(player)) return true;
  if (playerChargeAbilityActive(player) || playerInflateAbilityActive(player)) return false;
  if (playerKickAbilityLocksMove(player)) return false;
  playerInterruptLeftClickDash(player);
  if (player.diving) playerStopDive(player, performance.now());
  const imageName = SHELL_ABILITY_IMAGES[player.animal];
  if (!imageName) return false;
  AbilityImages.load(imageName);
  const now = performance.now();
  player._abilityFx = {
    type: 'shell',
    phase: 'tuck_in',
    phaseStartMs: now,
    image: imageName
  };
  player.abilityActive = true;
  player._skipDiveUntilRmbRelease = true;
  return true;
}

function playerCrabOrTurtleShellEligible(map, player) {
  if (!playerIsCrabOrTurtle(player) || !map) return false;
  if (map.isPointOnHillOrRock(player.x, player.y, true)) return true;
  if (playerPointInWaterSource(map, player.x, player.y)) return false;
  if (typeof map.isBodyOfWater === 'function' && map.isBodyOfWater(player.x, player.y)) return false;
  return true;
}

function updateShellAbilityState(nowMs) {
  const player = game.player;
  if (!player || player._died || isDeathSpectating()) return;
  if (!playerUsesHoldShellAbility(player.animal)) return;

  const fx = player._abilityFx;
  if (fx && fx.type === 'shell') {
    if (playerClimateBlocksHoldInput(player, nowMs)) {
      playerInterruptHoldAbilitiesForClimate(player, nowMs);
      return;
    }
    player.abilityActive = true;
    const elapsed = nowMs - fx.phaseStartMs;
    const eligible = playerCrabOrTurtleShellEligible(game.map, player);
    const inputHeld = playerAbilityInputHeld();

    if (fx.phase === 'tuck_in') {
      if (!eligible || playerIsPoisoned(player, nowMs)) {
        beginShellTuckOut(player, nowMs, false);
      } else if (!inputHeld && elapsed >= SHELL_INPUT_GRACE_MS) {
        beginShellTuckOut(player, nowMs, false);
      } else if (elapsed >= playerShellTuckMs(player)) {
        fx.phase = 'shelled';
        fx.phaseStartMs = nowMs;
      }
      return;
    }

    if (fx.phase === 'shelled') {
      if (!eligible || !inputHeld || playerIsPoisoned(player, nowMs)) {
        beginShellTuckOut(player, nowMs, false);
      }
      return;
    }

    if (fx.phase === 'tuck_out') {
      if (elapsed >= playerShellTuckMs(player)) stopShellAbility(player);
    }
    return;
  }

  if (
    playerAbilityInputHeld() &&
    !player._shellBlockedUntilRelease &&
    !playerClimateBlocksHoldInput(player, nowMs) &&
    playerCrabOrTurtleShellEligible(game.map, player) &&
    !playerIsPoisoned(player, nowMs) &&
    !playerChargeAbilityActive(player) &&
    !playerInflateAbilityActive(player) &&
    !playerKickAbilityLocksMove(player) &&
    !abilityInputDelayBlocksAction(nowMs)
  ) {
    tryStartShellAbility();
  }
}

function turtleAbilityPixelIsLimb(r, g, b, a) {
  return a > 28 && g > 70 && g > r + 22 && g > b + 22;
}

function ensureTurtleShellOnlyCanvas(abilityImg) {
  if (!abilityImg) return null;
  const w = abilityImg.naturalWidth || abilityImg.width;
  const h = abilityImg.naturalHeight || abilityImg.height;
  if (!(w > 0 && h > 0)) return null;
  const key = w + 'x' + h;
  if (turtleShellOnlyCanvas && turtleShellOnlyCanvasKey === key) return turtleShellOnlyCanvas;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cx = c.getContext('2d');
  if (!cx) return null;
  cx.drawImage(abilityImg, 0, 0, w, h);
  const img = cx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (turtleAbilityPixelIsLimb(d[i], d[i + 1], d[i + 2], d[i + 3])) {
      d[i + 3] = 0;
    }
  }
  cx.putImageData(img, 0, 0);
  turtleShellOnlyCanvas = c;
  turtleShellOnlyCanvasKey = key;
  return turtleShellOnlyCanvas;
}

function drawTurtleFixedShellOverlay(ctx, abilityImg, x, y, w, h) {
  const shell = ensureTurtleShellOnlyCanvas(abilityImg);
  if (shell) ctx.drawImage(shell, x, y, w, h);
  else if (abilityImg) ctx.drawImage(abilityImg, x, y, w, h);
}

function drawTurtleLimbFromRect(ctx, sprite, iw, ih, srcNorm, rect, x, y, w, h) {
  const sx = srcNorm.x * iw;
  const sy = srcNorm.y * ih;
  const sw = srcNorm.w * iw;
  const sh = srcNorm.h * ih;
  const dx = x + (rect.cx - rect.hw) * w;
  const dy = y + (rect.cy - rect.hh) * h;
  const dw = rect.hw * 2 * w;
  const dh = rect.hh * 2 * h;
  if (dw <= 0.5 || dh <= 0.5) return;
  ctx.drawImage(sprite, sx, sy, sw, sh, dx, dy, dw, dh);
}

function lerpTurtleLimbRect(from, to, t) {
  const u = Math.max(0, Math.min(1, t));
  return {
    cx: from.cx + (to.cx - from.cx) * u,
    cy: from.cy + (to.cy - from.cy) * u,
    hw: from.hw + (to.hw - from.hw) * u,
    hh: from.hh + (to.hh - from.hh) * u
  };
}

function turtleEffectiveShelledRect(kind) {
  const cfg = TURTLE_SHELL_LIMBS;
  const measured = cfg.shelled[kind];
  const deep = cfg.shelledAnchor[kind];
  const f = TURTLE_SHELL_EXTRA_TUCK_FRAC;
  return lerpTurtleLimbRect(measured, deep, f);
}

function drawTurtleLimbUniform(ctx, sprite, iw, ih, srcNorm, baseRect, shelledRect, t, x, y, w, h) {
  const u = Math.max(0, Math.min(1, t));
  const cx = baseRect.cx + (shelledRect.cx - baseRect.cx) * u;
  const cy = baseRect.cy + (shelledRect.cy - baseRect.cy) * u;
  const scaleX = (baseRect.hw + (shelledRect.hw - baseRect.hw) * u) / baseRect.hw;
  const scaleY = (baseRect.hh + (shelledRect.hh - baseRect.hh) * u) / baseRect.hh;
  const scale = Math.min(scaleX, scaleY);
  const baseW = baseRect.hw * 2 * w;
  const baseH = baseRect.hh * 2 * h;
  const sx = srcNorm.x * iw;
  const sy = srcNorm.y * ih;
  const sw = srcNorm.w * iw;
  const sh = srcNorm.h * ih;
  if (scale <= 0.001) return;
  ctx.save();
  ctx.translate(x + cx * w, y + cy * h);
  ctx.scale(scale, scale);
  ctx.drawImage(sprite, sx, sy, sw, sh, -baseW / 2, -baseH / 2, baseW, baseH);
  ctx.restore();
}

function drawTurtleLimbTuck(ctx, sprite, iw, ih, srcNorm, baseRect, kind, t, x, y, w, h) {
  const shelledRect = turtleEffectiveShelledRect(kind);
  const u = smoothstep01(Math.max(0, Math.min(1, t)));
  drawTurtleLimbUniform(ctx, sprite, iw, ih, srcNorm, baseRect, shelledRect, u, x, y, w, h);
}

function drawTurtleShellTuck(ctx, sprite, abilityImg, x, y, w, h, state) {
  if (!sprite) {
    if (abilityImg && state.abilityShow > 0) ctx.drawImage(abilityImg, x, y, w, h);
    return;
  }
  const iw = sprite.naturalWidth || sprite.width || 500;
  const ih = sprite.naturalHeight || sprite.height || 500;
  const cfg = TURTLE_SHELL_LIMBS;
  const t = state.retract;

  if (state.abilityShow >= 0.999 && abilityImg) {
    ctx.drawImage(abilityImg, x, y, w, h);
    return;
  }

  drawTurtleLimbTuck(ctx, sprite, iw, ih, cfg.tailSrc, cfg.base.tail, 'tail', t, x, y, w, h);
  drawTurtleLimbTuck(ctx, sprite, iw, ih, cfg.headSrc, cfg.base.head, 'head', t, x, y, w, h);
  drawTurtleFixedShellOverlay(ctx, abilityImg, x, y, w, h);
}

function crabBasePixelIsRed(r, g, b, a) {
  return a > 28 && r > 90 && r > g + 12 && r > b + 5;
}

/** Only the pincer tips (outside the body disk) rotate — not the round body or claw stems. */
function crabBasePixelIsClaw(r, g, b, a, x, y, w, h) {
  if (!crabBasePixelIsRed(r, g, b, a)) return false;
  const nx = x / w;
  const ny = y / h;
  const dx = (nx - 0.5) / CRAB_SHELL_BODY_DISK_RX;
  const dy = (ny - 0.5) / CRAB_SHELL_BODY_DISK_RY;
  if (dx * dx + dy * dy <= 1) return false;
  return ny < CRAB_SHELL_FINGER_TOP_Y || ny > CRAB_SHELL_FINGER_BOTTOM_Y;
}

function crabNormInSrcRect(nx, ny, src) {
  return nx >= src.x && nx <= src.x + src.w && ny >= src.y && ny <= src.y + src.h;
}

function crabNormInsideBodyDisk(nx, ny) {
  const dx = (nx - 0.5) / CRAB_SHELL_BODY_DISK_RX;
  const dy = (ny - 0.5) / CRAB_SHELL_BODY_DISK_RY;
  return dx * dx + dy * dy <= 0.92;
}

function crabNormInClawDrawSrc(nx, ny) {
  const top = CRAB_SHELL_CLAWS.top.base.drawSrc;
  const bottom = CRAB_SHELL_CLAWS.bottom.base.drawSrc;
  return crabNormInSrcRect(nx, ny, top) || crabNormInSrcRect(nx, ny, bottom);
}

function crabShellFillCarapacePixel(d, i) {
  d[i] = CRAB_SHELL_CARAPACE_FILL_RGB[0];
  d[i + 1] = CRAB_SHELL_CARAPACE_FILL_RGB[1];
  d[i + 2] = CRAB_SHELL_CARAPACE_FILL_RGB[2];
  d[i + 3] = 255;
}

function crabEyeOriginFillRect() {
  const s = CRAB_SHELL_EYE_SPRITE.base.src;
  const p = CRAB_SHELL_EYE_FILL_PAD;
  const x = Math.max(0, s.x - p);
  const y = Math.max(0, s.y - p);
  return {
    x,
    y,
    w: Math.min(1 - x, s.w + p * 2),
    h: Math.min(1 - y, s.h + p * 2)
  };
}

function ensureCrabBodyOnlyCanvas(sprite) {
  if (!sprite) return null;
  const w = sprite.naturalWidth || sprite.width;
  const h = sprite.naturalHeight || sprite.height;
  if (!(w > 0 && h > 0)) return null;
  const key = CRAB_SHELL_CANVAS_CACHE_VER + ':' + w + 'x' + h;
  if (crabBodyOnlyCanvas && crabBodyOnlyCanvasKey === key) return crabBodyOnlyCanvas;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cx = c.getContext('2d');
  if (!cx) return null;
  cx.drawImage(sprite, 0, 0, w, h);
  const img = cx.getImageData(0, 0, w, h);
  const d = img.data;
  const eyeFill = crabEyeOriginFillRect();
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const a = d[i + 3];
      const nx = px / w;
      const ny = py / h;
      if (
        crabNormInSrcRect(nx, ny, eyeFill) &&
        crabNormInsideBodyDisk(nx, ny)
      ) {
        crabShellFillCarapacePixel(d, i);
      } else if (
        crabBasePixelIsClaw(r, g, b, a, px, py, w, h) ||
        (crabBasePixelIsRed(r, g, b, a) && crabNormInClawDrawSrc(nx, ny))
      ) {
        d[i + 3] = 0;
      }
    }
  }
  cx.putImageData(img, 0, 0);
  crabBodyOnlyCanvas = c;
  crabBodyOnlyCanvasKey = key;
  return crabBodyOnlyCanvas;
}

function drawCrabFixedBodyOverlay(ctx, sprite, x, y, w, h) {
  const body = ensureCrabBodyOnlyCanvas(sprite);
  if (body) ctx.drawImage(body, x, y, w, h);
  else if (sprite) ctx.drawImage(sprite, x, y, w, h);
}

function crabSpriteCropPxRect(iw, ih, srcNorm) {
  const x1 = Math.max(0, srcNorm.x * iw);
  const y1 = Math.max(0, srcNorm.y * ih);
  const x2 = Math.min(iw, (srcNorm.x + srcNorm.w) * iw);
  const y2 = Math.min(ih, (srcNorm.y + srcNorm.h) * ih);
  const sx = Math.max(0, Math.floor(x1));
  const sy = Math.max(0, Math.floor(y1));
  const sw = Math.max(0, Math.ceil(x2) - sx);
  const sh = Math.max(0, Math.ceil(y2) - sy);
  return { sx, sy, sw, sh };
}

function ensureCrabSpriteCropCanvas(sprite, partKey, srcNorm, sourceTag) {
  if (!sprite) return null;
  const iw = sprite.naturalWidth || sprite.width;
  const ih = sprite.naturalHeight || sprite.height;
  if (!(iw > 0 && ih > 0)) return null;
  const tag = sourceTag || 'base';
  const cacheKey =
    CRAB_SHELL_CANVAS_CACHE_VER +
    ':crop:' +
    partKey +
    ':' +
    tag +
    ':' +
    srcNorm.x +
    ',' +
    srcNorm.y +
    ',' +
    srcNorm.w +
    ',' +
    srcNorm.h +
    ':' +
    iw +
    'x' +
    ih;
  if (crabClawPartCanvasCache[cacheKey]) return crabClawPartCanvasCache[cacheKey];
  const pxRect = crabSpriteCropPxRect(iw, ih, srcNorm);
  const sx = pxRect.sx;
  const sy = pxRect.sy;
  const sw = pxRect.sw;
  const sh = pxRect.sh;
  if (sw <= 0 || sh <= 0) return null;
  const c = document.createElement('canvas');
  c.width = sw;
  c.height = sh;
  const cx = c.getContext('2d');
  if (!cx) return null;
  cx.drawImage(sprite, sx, sy, sw, sh, 0, 0, sw, sh);
  crabClawPartCanvasCache[cacheKey] = { canvas: c, srcNorm, sw, sh };
  return crabClawPartCanvasCache[cacheKey];
}

function lerpCrabShellSrcRect(from, to, u) {
  return {
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u,
    w: from.w + (to.w - from.w) * u,
    h: from.h + (to.h - from.h) * u
  };
}

function drawCrabSpriteCropAtRect(ctx, part, rectNorm, x, y, w, h, alpha) {
  if (!(alpha > 0.001) || !part || !part.canvas) return;
  const dx = x + rectNorm.x * w;
  const dy = y + rectNorm.y * h;
  const dw = rectNorm.w * w;
  const dh = rectNorm.h * h;
  if (dw <= 0.5 || dh <= 0.5) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.drawImage(part.canvas, 0, 0, part.sw, part.sh, dx, dy, dw, dh);
  ctx.restore();
}

function crabClawTuckCentroidAfterTransform(px, py, pivotCx, pivotCy, transCx, transCy, rotRad, nudgeT) {
  const vx = px - pivotCx;
  const vy = py - pivotCy;
  const c = Math.cos(rotRad);
  const s = Math.sin(rotRad);
  return {
    x: pivotCx + transCx * nudgeT + (vx * c - vy * s),
    y: pivotCy + transCy * nudgeT + (vx * s + vy * c)
  };
}

function crabClawTuckTransForMirroredGoal(goalX, goalY, px, py, pivotCx, pivotCy, rotRad, nudgeT) {
  if (nudgeT <= 1e-5) return { transCx: 0, transCy: 0 };
  const vx = px - pivotCx;
  const vy = py - pivotCy;
  const c = Math.cos(rotRad);
  const s = Math.sin(rotRad);
  const rx = vx * c - vy * s;
  const ry = vx * s + vy * c;
  return {
    transCx: (goalX - pivotCx - rx) / nudgeT,
    transCy: (goalY - pivotCy - ry) / nudgeT
  };
}

/** Right claw uses shared tuck; left claw mirrors the right claw path across x = 0.5. */
function crabClawTuckMotion(partKey, clawCfg, u) {
  const nudgeT = u * CRAB_SHELL_CLAW_NUDGE;
  const tuck = CRAB_SHELL_CLAW_TUCK;
  const rotRad = ((tuck.rotDeg * Math.PI) / 180) * u;
  if (partKey === 'top') {
    return { transCx: tuck.transCx, transCy: tuck.transCy, rotRad, nudgeT };
  }
  const topBase = CRAB_SHELL_CLAWS.top.base;
  const botBase = clawCfg.base;
  const ref = CRAB_SHELL_CLAW_MIRROR_REF;
  const endTop = crabClawTuckCentroidAfterTransform(
    ref.topCentroid.x,
    ref.topCentroid.y,
    topBase.pivotCx,
    topBase.pivotCy,
    tuck.transCx,
    tuck.transCy,
    rotRad,
    nudgeT
  );
  const mirrored = crabClawTuckTransForMirroredGoal(
    1 - endTop.x,
    endTop.y,
    ref.bottomCentroid.x,
    ref.bottomCentroid.y,
    botBase.pivotCx,
    botBase.pivotCy,
    -rotRad,
    nudgeT
  );
  return { transCx: mirrored.transCx, transCy: mirrored.transCy, rotRad: -rotRad, nudgeT };
}

/** Orbit pivot: small slide + rotation together (matches crab_ability tuck, no body teleport). */
function drawCrabClawFingerAlign(ctx, part, drawSrc, clawCfg, partKey, u, x, y, w, h) {
  if (!part || !part.canvas) return;
  const dw = drawSrc.w * w;
  const dh = drawSrc.h * h;
  if (dw <= 0.5 || dh <= 0.5) return;
  const motion = crabClawTuckMotion(partKey, clawCfg, u);
  const pivotCx = clawCfg.base.pivotCx;
  const pivotCy = clawCfg.base.pivotCy;
  const pivotX = x + pivotCx * w;
  const pivotY = y + pivotCy * h;
  const pivotLocalX = ((pivotCx - drawSrc.x) / drawSrc.w) * dw;
  const pivotLocalY = ((pivotCy - drawSrc.y) / drawSrc.h) * dh;
  ctx.save();
  ctx.translate(
    pivotX + motion.transCx * motion.nudgeT * w,
    pivotY + motion.transCy * motion.nudgeT * h
  );
  ctx.rotate(motion.rotRad);
  ctx.drawImage(part.canvas, 0, 0, part.sw, part.sh, -pivotLocalX, -pivotLocalY, dw, dh);
  ctx.restore();
}

function drawCrabEyeTuck(ctx, baseSprite, abilityImg, t, x, y, w, h) {
  const u = smoothstep01(Math.max(0, Math.min(1, t)));
  const cfg = CRAB_SHELL_EYE_SPRITE;
  const rect = lerpCrabShellSrcRect(cfg.base.drawSrc, cfg.ability.drawSrc, u);
  const basePart = ensureCrabSpriteCropCanvas(baseSprite, cfg.key, cfg.base.drawSrc, 'base');
  const abilPart = abilityImg
    ? ensureCrabSpriteCropCanvas(abilityImg, cfg.key, cfg.ability.drawSrc, 'ability')
    : null;
  drawCrabSpriteCropAtRect(ctx, basePart, rect, x, y, w, h, 1 - u);
  if (abilPart) drawCrabSpriteCropAtRect(ctx, abilPart, rect, x, y, w, h, u);
}

function drawCrabEyesTuck(ctx, baseSprite, abilityImg, t, x, y, w, h) {
  drawCrabEyeTuck(ctx, baseSprite, abilityImg, t, x, y, w, h);
}

function drawCrabClawTuck(ctx, baseSprite, partKey, clawCfg, t, x, y, w, h) {
  const u = smoothstep01(Math.max(0, Math.min(1, t)));
  const b = clawCfg.base;
  const part = ensureCrabSpriteCropCanvas(baseSprite, partKey, b.drawSrc, 'base');
  drawCrabClawFingerAlign(ctx, part, b.drawSrc, clawCfg, partKey, u, x, y, w, h);
}

function drawCrabShellTuck(ctx, sprite, abilityImg, x, y, w, h, state, contourRing) {
  if (!sprite) {
    if (abilityImg && state.abilityShow > 0) ctx.drawImage(abilityImg, x, y, w, h);
    return;
  }
  const iw = sprite.naturalWidth || sprite.width || 500;
  const ih = sprite.naturalHeight || sprite.height || 500;
  const aiw = abilityImg ? abilityImg.naturalWidth || abilityImg.width || iw : iw;
  const aih = abilityImg ? abilityImg.naturalHeight || abilityImg.height || ih : ih;
  const cfg = CRAB_SHELL_CLAWS;
  const t = state.retract;

  if (state.abilityShow >= 0.999 && abilityImg) {
    ctx.drawImage(abilityImg, x, y, w, h);
    return;
  }

  drawCrabFixedBodyOverlay(ctx, sprite, x, y, w, h);
  if (contourRing) {
    drawPlayerContourRingAnnulus(
      ctx,
      contourRing.contourColor,
      contourRing.ringOffset,
      contourRing.innerRadius,
      contourRing.outerRadius
    );
  }
  drawCrabClawTuck(ctx, sprite, 'top', cfg.top, t, x, y, w, h);
  drawCrabClawTuck(ctx, sprite, 'bottom', cfg.bottom, t, x, y, w, h);
  drawCrabEyesTuck(ctx, sprite, abilityImg, t, x, y, w, h);
}

function drawPlayerContourRingAnnulus(ctx, contourColor, ringOffset, innerRadius, outerRadius) {
  ctx.save();
  ctx.translate(ringOffset.x, ringOffset.y);
  ctx.fillStyle = contourColor;
  ctx.beginPath();
  ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
  ctx.arc(0, 0, innerRadius, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  ctx.restore();
}

function crabShellTuckNeedsRingOnTop(shellFx, nowMs) {
  if (!shellFx || shellFx.type !== 'shell') return false;
  const st = getCrabShellDrawState(shellFx, nowMs);
  return st.retract > 0.02 || st.abilityShow > 0.02;
}

function drawPlayerShellSprite(ctx, shellFx, animal, sprite, abilityImg, x, y, w, h, nowMs, contourRing) {
  if (animal === 'turtle') {
    if (!shellFx || shellFx.type !== 'shell') {
      if (sprite) ctx.drawImage(sprite, x, y, w, h);
      return;
    }
    const st = getTurtleShellDrawState(shellFx, nowMs);
    if (st.retract <= 0.001 && st.abilityShow <= 0.001) {
      if (sprite) ctx.drawImage(sprite, x, y, w, h);
      return;
    }
    drawTurtleShellTuck(ctx, sprite, abilityImg, x, y, w, h, st);
    return;
  }

  if (animal === 'crab') {
    if (!shellFx || shellFx.type !== 'shell') {
      if (sprite) ctx.drawImage(sprite, x, y, w, h);
      return;
    }
    const st = getCrabShellDrawState(shellFx, nowMs);
    if (st.retract <= 0.001 && st.abilityShow <= 0.001) {
      if (sprite) ctx.drawImage(sprite, x, y, w, h);
      return;
    }
    drawCrabShellTuck(ctx, sprite, abilityImg, x, y, w, h, st, contourRing);
    return;
  }

  const blend = getShellBlend(shellFx, nowMs);
  if (blend <= 0.001) {
    if (sprite) ctx.drawImage(sprite, x, y, w, h);
    return;
  }
  if (blend >= 0.999 && abilityImg) {
    ctx.drawImage(abilityImg, x, y, w, h);
    return;
  }
  if (sprite) {
    ctx.save();
    ctx.globalAlpha *= 1 - blend;
    ctx.drawImage(sprite, x, y, w, h);
    ctx.restore();
  }
  if (abilityImg) {
    ctx.save();
    ctx.globalAlpha *= blend;
    ctx.drawImage(abilityImg, x, y, w, h);
    ctx.restore();
  }
}

function playerStopChargeOnPlayerHit(player) {
  if (playerChargeAbilityActive(player)) stopChargeAbility(player, performance.now(), true);
}

/** After a one-shot RMB ability ends, wait this long before dive if the key is still held. */
const INSTANT_ABILITY_DIVE_DELAY_MS = 500;

function playerClearPendingDiveAfterInstantAbility(player) {
  if (!player) return;
  player._diveAfterInstantAbilityUntilMs = null;
  player._awaitDiveAfterInstantAbility = false;
}

function playerInstantAbilityStillBlockingDive(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  if (playerKickAbilityLocksMove(player)) return true;
  if (playerOctopusDisguiseHoldActive(player)) return true;
  if (playerHoldStyleAbilityActive(player, now)) return true;
  if (playerRoarAbilityLocksMove(player)) return true;
  if (playerYetiFreezeWaveLocksMove(player)) return true;
  return false;
}

function playerScheduleDiveAfterInstantAbility(player, nowMs) {
  if (!player) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (playerInstantAbilityStillBlockingDive(player, now)) return;
  if (!playerAbilityInputHeld()) {
    player._skipDiveUntilRmbRelease = false;
    playerClearPendingDiveAfterInstantAbility(player);
    return;
  }
  player._skipDiveUntilRmbRelease = true;
  const until = now + INSTANT_ABILITY_DIVE_DELAY_MS;
  if (player._diveAfterInstantAbilityUntilMs != null && player._diveAfterInstantAbilityUntilMs > now) return;
  player._diveAfterInstantAbilityUntilMs = until;
}

function playerExecutePendingDiveAfterInstantAbility(nowMs) {
  const player = game.player;
  if (!player) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (!playerAbilityInputHeld()) {
    player._skipDiveUntilRmbRelease = false;
    return;
  }
  if (playerInstantAbilityStillBlockingDive(player, now)) {
    player._diveAfterInstantAbilityUntilMs = now + 50;
    return;
  }
  player._skipDiveUntilRmbRelease = false;
  player._awaitDiveAfterInstantAbility = false;
  tryBeginDiveFromInput();
}

function updateDiveAfterInstantAbilityDelay(nowMs) {
  const player = game.player;
  if (!player || player._diveAfterInstantAbilityUntilMs == null) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (now < player._diveAfterInstantAbilityUntilMs) return;
  player._diveAfterInstantAbilityUntilMs = null;
  playerExecutePendingDiveAfterInstantAbility(now);
}

/** While ability key stays down after a one-shot cast, arm / run the post-ability dive delay. */
function updatePlayerHeldAbilityDiveResume(nowMs) {
  const player = game.player;
  if (!player || player._died || isDeathSpectating()) return;
  updateDiveAfterInstantAbilityDelay(nowMs);
  if (!playerAbilityInputHeld()) {
    if (!player._diveAfterInstantAbilityUntilMs) player._awaitDiveAfterInstantAbility = false;
    return;
  }
  if (!player._awaitDiveAfterInstantAbility && !player._diveAfterInstantAbilityUntilMs) return;
  if (playerInstantAbilityStillBlockingDive(player, nowMs)) return;
  if (playerHoldStyleAbilityActive(player, nowMs)) return;
  if (player._diveAfterInstantAbilityUntilMs == null) {
    playerScheduleDiveAfterInstantAbility(player, nowMs);
  }
}

function playerTryFinishRmbAbilityForDive() {
  playerScheduleDiveAfterInstantAbility(game.player, performance.now());
}

function playerWantsDive() {
  if (abilityInputDelayBlocksAction(performance.now())) return false;
  if (game.player && game.player._skipDiveUntilRmbRelease) return false;
  if (game.player && playerChargeAbilityActive(game.player)) return false;
  if (game.player && playerInflateAbilityActive(game.player)) return false;
  if (game.player && playerShellAbilityActive(game.player)) return false;
  if (game.player && playerSpiderWebAbilityActive(game.player)) return false;
  if (game.player && playerExtraBoostActive(game.player)) return false;
  if (
    game.player &&
    playerUsesHoldChargeAbility(game.player.animal) &&
    playerAbilityInputHeld() &&
    (playerChargeAbilityActive(game.player) || playerCanUseAbility())
  ) {
    return false;
  }
  if (
    game.player &&
    playerUsesHoldInflateAbility(game.player.animal) &&
    playerAbilityInputHeld() &&
    (playerInflateAbilityActive(game.player) || playerCanUseAbility())
  ) {
    return false;
  }
  if (
    game.player &&
    game.map &&
    playerUsesHoldShellAbility(game.player.animal) &&
    playerCrabOrTurtleShellEligible(game.map, game.player) &&
    playerAbilityInputHeld()
  ) {
    return false;
  }
  if (
    game.player &&
    playerUsesHoldSpiderWebAbility(game.player.animal) &&
    playerAbilityInputHeld() &&
    (playerSpiderWebAbilityActive(game.player) || playerCanUseAbility())
  ) {
    return false;
  }
  if (
    game.player &&
    playerUsesHoldCobraVenomAbility(game.player.animal) &&
    playerAbilityInputHeld() &&
    (playerCobraVenomAbilityActive(game.player) || playerCanUseAbility())
  ) {
    return false;
  }
  if (
    game.player &&
    playerUsesYetiFreezeAbility(game.player.animal) &&
    playerAbilityInputHeld() &&
    (playerYetiHoldActive(game.player) || playerCanUseAbility())
  ) {
    return false;
  }
  if (
    game.player &&
    playerUsesHoldOctopusDisguiseAbility(game.player.animal) &&
    playerAbilityInputHeld() &&
    (playerOctopusDisguiseHoldActive(game.player) || playerCanUseAbility())
  ) {
    return false;
  }
  if (game.player && game.map && playerIceSlideBoostInputHeld(game.player, game.map)) return false;
  return playerAbilityInputHeld();
}

function tryBeginDiveFromInput() {
  if (!game.ready || !game.player || !game.map) return;
  if (playerWantsDive() && playerCanStartDive(game.player, game.map)) playerStartDive(game.player);
}

function playerCanUseAbility() {
  if (!game.ready || !game.player || game.player._died || isDeathSpectating()) return false;
  if (typeof chatBlocksGameplay === 'function' && chatBlocksGameplay()) return false;
  if (playerChargeAbilityActive(game.player)) return false;
  if (playerInflateAbilityActive(game.player)) return false;
  if (playerShellAbilityActive(game.player)) return false;
  if (playerSpiderWebAbilityActive(game.player)) return false;
  if (playerCobraVenomAbilityActive(game.player)) return false;
  if (playerYetiHoldActive(game.player)) return false;
  if (playerOctopusDisguiseHoldActive(game.player)) return false;
  if (playerExtraBoostActive(game.player)) return false;
  if (playerKickAbilityLocksMove(game.player)) return false;
  const now = performance.now();
  if (playerIsPoisoned(game.player, now)) return false;
  if (game.map && !playerAbilityContextReady(game.player, game.map)) return false;
  if (game.player._abilityCooldownUntilMs && now < game.player._abilityCooldownUntilMs) return false;
  return true;
}

function startKickAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + DONKEY_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = DONKEY_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = DONKEY_ABILITY_COOLDOWN_MS / 1000;
}

function startDigHoleAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + DIG_HOLE_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = DIG_HOLE_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = DIG_HOLE_ABILITY_COOLDOWN_MS / 1000;
}

function startBearClawAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + BEAR_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = BEAR_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = BEAR_ABILITY_COOLDOWN_MS / 1000;
}

function startRoarStyleAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + ROAR_STYLE_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = ROAR_STYLE_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = ROAR_STYLE_ABILITY_COOLDOWN_MS / 1000;
}

function startFoxPullAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + FOX_PULL_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = FOX_PULL_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = FOX_PULL_ABILITY_COOLDOWN_MS / 1000;
}

function startWolfHowlAbilityCooldown(player, nowMs) {
  startRoarStyleAbilityCooldown(player, nowMs);
}

function startGorillaThrowCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + GORILLA_THROW_COOLDOWN_MS;
  player._abilityCooldownTotalMs = GORILLA_THROW_COOLDOWN_MS;
  player.abilityCooldown = GORILLA_THROW_COOLDOWN_MS / 1000;
}

function startCauseWaveAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + CAUSE_WAVE_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = CAUSE_WAVE_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = CAUSE_WAVE_ABILITY_COOLDOWN_MS / 1000;
}

function startDragonFireAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + DRAGON_FIRE_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = DRAGON_FIRE_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = DRAGON_FIRE_ABILITY_COOLDOWN_MS / 1000;
}

function ensureCauseWaveHitMask() {
  if (causeWaveHitMask) return true;
  const img = AbilityImages.get('killer_whale_ability');
  if (!img || !(img.naturalWidth || img.width)) return false;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cx = c.getContext('2d');
  if (!cx) return false;
  cx.drawImage(img, 0, 0, w, h);
  causeWaveHitMask = { w, h, data: cx.getImageData(0, 0, w, h).data };
  return true;
}

function causeWaveSampleAlpha(ix, iy) {
  const m = causeWaveHitMask;
  if (!m || ix < 0 || iy < 0 || ix >= m.w || iy >= m.h) return 0;
  return m.data[(iy * m.w + ix) * 4 + 3];
}

function causeWavePointInImage(rx, ry, scale, drawX, drawY) {
  const ix = Math.floor((rx - drawX) / scale);
  const iy = Math.floor((ry - drawY) / scale);
  return causeWaveSampleAlpha(ix, iy) > CAUSE_WAVE_HIT_ALPHA;
}

function causeWavePointInSegment(lx, ly, scale, w, h, ox, oy, rot, drawX, drawY) {
  const dx = lx - ox;
  const dy = ly - oy;
  const c = Math.cos(-rot);
  const s = Math.sin(-rot);
  const rx = dx * c - dy * s;
  const ry = dx * s + dy * c;
  return causeWavePointInImage(rx, ry, scale, drawX, drawY);
}

function causeWaveWorldPixelScale(wave) {
  return (CAUSE_WAVE_BASE_WIDTH_TILES * TILE_SIZE * wave.scale) / CAUSE_WAVE_IMG_W;
}

function causeWaveHitsLocal(lx, ly, wave) {
  if (!ensureCauseWaveHitMask()) return false;
  const scale = causeWaveWorldPixelScale(wave);
  const w = CAUSE_WAVE_IMG_W * scale;
  const h = CAUSE_WAVE_IMG_H * scale;
  const tilt = CAUSE_WAVE_SIDE_TILT_RAD;
  if (causeWavePointInSegment(lx, ly, scale, w, h, 0, 0, 0, -w / 2, 0)) return true;
  if (causeWavePointInSegment(lx, ly, scale, w, h, -w / 2, 0, -tilt, -w, 0)) return true;
  if (causeWavePointInSegment(lx, ly, scale, w, h, w / 2, 0, tilt, 0, 0)) return true;
  return false;
}

function causeWaveHitsWorldPoint(wave, wx, wy) {
  if (!wave || wave.alpha <= 0.001) return false;
  const dx = wx - wave.cx;
  const dy = wy - wave.cy;
  const heading = wave.angle;
  const c = Math.cos(-heading);
  const s = Math.sin(-heading);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return causeWaveHitsLocal(lx, -ly, wave);
}

function causeWaveHitsFood(wave, wx, wy, radius) {
  if (causeWaveHitsWorldPoint(wave, wx, wy)) return true;
  const r = radius > 0 ? radius : 0;
  if (!r) return false;
  const vx = wave.vx || 0;
  const vy = wave.vy || 0;
  const vm = Math.hypot(vx, vy);
  if (vm > 1e-6) {
    const nx = vx / vm;
    const ny = vy / vm;
    if (causeWaveHitsWorldPoint(wave, wx - nx * r, wy - ny * r)) return true;
    if (causeWaveHitsWorldPoint(wave, wx - nx * r * 0.55, wy - ny * r * 0.55)) return true;
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    if (causeWaveHitsWorldPoint(wave, wx + Math.cos(a) * r, wy + Math.sin(a) * r)) return true;
  }
  return false;
}

function causeWaveVelocity(wave) {
  return { vx: wave.vx, vy: wave.vy };
}

function playerCauseWaveSlowActive(player, nowMs) {
  if (!player || !player._causeWaveSlowUntilMs) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return now < player._causeWaveSlowUntilMs;
}

function playerCauseWaveSmoothRecoverActive(player, nowMs) {
  if (!player || !player._causeWaveSmoothRecoverUntilMs) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return now < player._causeWaveSmoothRecoverUntilMs;
}

function beginAbilityCastSlow(player, nowMs, slowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  const dur = slowMs != null && slowMs > 0 ? slowMs : CAUSE_WAVE_PLAYER_SLOW_MS;
  playerInterruptLeftClickDash(player);
  player._causeWaveSmoothRecoverUntilMs = null;
  player._causeWaveSlowStartMs = now;
  player._causeWaveSlowUntilMs = now + dur;
  player._abilityCastSlowBlendSec = dur / 1000;
  player._kickStopFromSpeed = Math.max(
    player.currentMoveSpeed || 0,
    Math.hypot(player.vx || 0, player.vy || 0),
    Math.hypot(player.iceVx || 0, player.iceVy || 0)
  );
  player._kickLockAngle = player.angle;
}

function beginCauseWavePlayerSlow(player, nowMs) {
  beginAbilityCastSlow(player, nowMs, CAUSE_WAVE_PLAYER_SLOW_MS);
}

function updateCauseWavePlayerSlow(player, nowMs) {
  if (!player || !player._causeWaveSlowUntilMs) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (now < player._causeWaveSlowUntilMs) return;
  player._causeWaveSlowUntilMs = null;
  player._causeWaveSlowStartMs = null;
  player._abilityCastSlowBlendSec = null;
  player._causeWaveSmoothRecoverUntilMs = now + CAUSE_WAVE_SMOOTH_RECOVER_MS;
  playerInterruptLeftClickDash(player);
  if (!playerKickAbilityActiveFx(player)) {
    player._kickStopFromSpeed = null;
    player._kickLockAngle = null;
    player.vx = 0;
    player.vy = 0;
    player.iceVx = 0;
    player.iceVy = 0;
    player.currentMoveSpeed = 0;
  }
}

function spawnCauseWave(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  AbilityImages.load('killer_whale_ability');
  ensureCauseWaveHitMask();
  beginCauseWavePlayerSlow(player, now);
  const dir = playerAbilityForwardDir(player);
  const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = getPlayerEffectiveVisualTileScale(player);
  const bodyR =
    typeof getPlayerContourOuterRadiusWorld === 'function'
      ? getPlayerContourOuterRadiusWorld(player.animal, visualTiles, imgH, now / 1000)
      : getPlayerBodyRadiusWorld(player.animal, visualTiles, imgH) * 1.15;
  const spawnDist = bodyR + TILE_SIZE * 0.55;
  const speed = TILE_SIZE * CAUSE_WAVE_SPEED_TILES;
  game.causeWaves.push({
    cx: player.x + dir.x * spawnDist,
    cy: player.y + dir.y * spawnDist,
    angle: player.angle,
    startMs: now,
    vx: dir.x * speed,
    vy: dir.y * speed,
    scale: CAUSE_WAVE_START_SCALE,
    alpha: 0,
    owner: player,
    hitEntities: new Set()
  });
  startCauseWaveAbilityCooldown(player, now);
}

function causeWaveHitsEntity(wave, entity, nowMs) {
  if (!wave || !entity || wave.alpha <= 0.001) return false;
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const er = entityContourRadiusWorld(entity, nowMs);
  return causeWaveHitsFood(wave, center.x, center.y, er);
}

function causeWaveEntityDamageEligible(wave, target) {
  if (!wave || !target) return false;
  const targetTier = entityFeatureTier(target);
  if (targetTier >= CAUSE_WAVE_DAMAGE_IMMUNE_MIN_TIER) return false;
  const owner = wave.owner;
  if (!owner) return targetTier < CAUSE_WAVE_DAMAGE_IMMUNE_MIN_TIER;
  return targetTier < entityFeatureTier(owner);
}

function causeWaveApplyFirstContactDamage(wave, target, nowMs) {
  if (!wave || !target || target._died) return;
  if (!wave.hitEntities) wave.hitEntities = new Set();
  if (wave.hitEntities.has(target)) return;
  if (!causeWaveEntityDamageEligible(wave, target)) return;
  wave.hitEntities.add(target);
  const owner = wave.owner;
  const now = nowMs != null ? nowMs : performance.now();
  if (target.maxHealth != null || target._standStillSpawn || target.animal) {
    playerPreyApplyMouthBiteDamage(target, owner, now, {
      ignoreBiteCooldown: true,
      skipXpTransfer: true
    });
    return;
  }
  if (typeof entityApplyFlatAbilityDamage === 'function') {
    entityApplyFlatAbilityDamage(target, CAUSE_WAVE_ENTITY_DAMAGE, now, owner);
  }
}

function causeWaveDriftEntity(target, vel, dt, map, nowMs) {
  if (!target || target._died || !vel || dt <= 0) return;
  if (typeof entityIsHiddenInHoleOrWhirlpool === 'function' && entityIsHiddenInHoleOrWhirlpool(target)) {
    return;
  }
  const oldX = target.x;
  const oldY = target.y;
  target.x += vel.vx * dt;
  target.y += vel.vy * dt;
  if (map && typeof foodSlideItemOnHills === 'function') {
    const r = entityContourRadiusWorld(target, nowMs);
    if (r > 0) foodSlideItemOnHills(map, target, oldX, oldY, r);
  }
}

function updateCauseWaveEntityDrift(dt, nowMs) {
  const list = game.causeWaves;
  if (!list || !list.length || dt <= 0) return;
  const now = nowMs != null ? nowMs : performance.now();
  const map = game.map;
  for (let wi = 0; wi < list.length; wi++) {
    const wave = list[wi];
    if (!wave || wave.alpha <= 0.001) continue;
    const vel = causeWaveVelocity(wave);
    if (!vel || (!(Math.abs(vel.vx) > 0) && !(Math.abs(vel.vy) > 0))) continue;
    const owner = wave.owner;
    if (!wave.affectedTargets) wave.affectedTargets = new Set();
    forEachHowlCollisionTarget(owner, function (target) {
      if (!causeWaveHitsEntity(wave, target, now)) return;
      const firstTouch = !wave.affectedTargets.has(target);
      causeWaveRegisterAffectedTarget(wave, target);
      if (firstTouch) causeWaveApplyFirstContactDamage(wave, target, now);
      causeWaveDriftEntity(target, vel, dt, map, now);
    });
    refreshCauseWaveStunForWave(wave, now);
  }
}

function updateCauseWaveEntityHits(nowMs) {
  const list = game.causeWaves;
  if (!list || !list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (let wi = 0; wi < list.length; wi++) {
    const wave = list[wi];
    if (!wave || wave.alpha <= 0.001) continue;
    if (!wave.hitEntities) wave.hitEntities = new Set();
    const owner = wave.owner;
    forEachHowlCollisionTarget(owner, function (target) {
      if (!causeWaveHitsEntity(wave, target, now)) return;
      causeWaveApplyFirstContactDamage(wave, target, now);
    });
  }
}

function playerUsesSquidInkAbility(animal) {
  return animal === 'squid';
}

function playerSquidInkWindowActive(player, nowMs) {
  if (!player || player.animal !== 'squid') return false;
  if (!SQUID_INK_REQUIRE_RECENT_DAMAGE) return true;
  const last = player._lastHealthDamageMs;
  if (last == null) return false;
  const now = nowMs != null ? nowMs : performance.now();
  return now - last <= SQUID_INK_DAMAGE_WINDOW_MS;
}

function startSquidInkAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + SQUID_INK_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = SQUID_INK_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = SQUID_INK_ABILITY_COOLDOWN_MS / 1000;
}

function squidInkRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function squidInkBuildLayout(bodyR, seed) {
  const rng = squidInkRng(seed);
  const scale = SQUID_INK_LAYOUT_SCALE * SQUID_INK_SIZE_MULT * SQUID_INK_DRAW_SHRINK;
  const r = bodyR * 0.26 * scale;
  const shear = r * (0.38 + rng() * 0.1);
  const halfW = r - shear * 0.5;
  const halfH = r * 0.98;
  const corners = [
    { lx: -halfW, ly: -halfH },
    { lx: halfW + shear, ly: -halfH },
    { lx: -halfW + shear * 0.74, ly: halfH },
    { lx: halfW + shear * 1.74, ly: halfH }
  ];
  const blobs = [];
  let maxReach = 0;
  for (let i = 0; i < corners.length; i++) {
    const c = corners[i];
    const sizeJitter = 0.98 + rng() * 0.04;
    const br = r * sizeJitter;
    blobs.push({ lx: c.lx, ly: c.ly, r: br });
    maxReach = Math.max(maxReach, Math.hypot(c.lx, c.ly) + br);
  }
  const mainR = maxReach * (SQUID_INK_MAIN_COVER_FRAC + rng() * 0.03);
  const underMainR = mainR * SQUID_INK_UNDER_MAIN_RADIUS_FRAC;
  const satellites = [];
  const satCount = 4 + Math.floor(rng() * 2);
  for (let si = 0; si < satCount; si++) {
    const ang = rng() * Math.PI * 2;
    const detached = si === 0;
    const dist = detached
      ? mainR * (1.26 + rng() * 0.1)
      : mainR * (0.96 + rng() * 0.1);
    satellites.push({
      lx: Math.cos(ang) * dist,
      ly: Math.sin(ang) * dist,
      r: mainR * (0.12 + rng() * 0.08),
      alpha: detached ? 0.58 + rng() * 0.14 : 0.72 + rng() * 0.18,
      detached
    });
  }
  return { blobs, mainR, underMainR, satellites, regionR: bodyR * scale * 1.08 };
}

function squidInkLocalToWorld(puddle, lx, ly) {
  const ang = puddle.angle;
  const dirX = Math.cos(ang + Math.PI / 2);
  const dirY = Math.sin(ang + Math.PI / 2);
  const rightX = dirY;
  const rightY = -dirX;
  return {
    x: puddle.x + rightX * lx - dirX * ly,
    y: puddle.y + rightY * lx - dirY * ly
  };
}

function entitySquirtInkPuddle(entity, nowMs, options) {
  const opts = options || {};
  const now = nowMs != null ? nowMs : performance.now();
  if (!entity) return false;
  const squidCast = entity.animal === 'squid';
  const octopusInk = !!opts.octopusReactiveInk;
  if (!squidCast && !octopusInk) return false;
  if (squidCast && !opts.skipCombatCheck && !playerSquidInkWindowActive(entity, now)) return false;
  if (squidCast && game.map && !playerIsInDiveWater(entity, game.map)) return false;
  if (octopusInk && game.map && !playerIsInDiveWater(entity, game.map)) return false;
  if (squidCast) playerInterruptLeftClickDash(entity);
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  const bodyR =
    typeof foodPlayerContourRadiusWorld === 'function'
      ? foodPlayerContourRadiusWorld(entity, ts)
      : entityContourRadiusWorld(entity, now);
  const fwd = playerAbilityForwardDir(entity);
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const aheadDist = bodyR * 0.42;
  const px = center.x + fwd.x * aheadDist;
  const py = center.y + fwd.y * aheadDist;
  const seed = (((px * 73856093) ^ (py * 19349663) ^ ((now | 0) * 2654435761)) >>> 0) + 1;
  const layout = squidInkBuildLayout(bodyR, seed);
  if (!game.squidInks) game.squidInks = [];
  game.squidInks.push({
    x: px,
    y: py,
    angle: entity.angle,
    startMs: now,
    owner: entity,
    layout,
    bodyR,
    affectedTargets: new Set()
  });
  if (squidCast && !opts.skipCooldown) startSquidInkAbilityCooldown(entity, now);
  if (squidCast && SQUID_INK_REQUIRE_RECENT_DAMAGE) entity._lastHealthDamageMs = null;
  return true;
}

function spawnSquidInkPuddle(player, nowMs) {
  return entitySquirtInkPuddle(player, nowMs, {});
}

function playerUsesOctopusDisguiseAbility(animal) {
  return animal === 'octopus';
}

function startOctopusDisguiseCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + OCTOPUS_DISGUISE_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = OCTOPUS_DISGUISE_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = OCTOPUS_DISGUISE_ABILITY_COOLDOWN_MS / 1000;
}

function octopusDisguisePickKind() {
  const list = OCTOPUS_DISGUISE_KINDS;
  return list[Math.floor(Math.random() * list.length)];
}

function octopusDisguisePrewarmKind(kind) {
  if (!kind) return;
  if (kind.type === 'animal' && kind.animal && typeof PlayerSprite !== 'undefined') {
    PlayerSprite.load(kind.animal);
  } else if (kind.type === 'food' && kind.kind && typeof FoodImages !== 'undefined') {
    FoodImages.request(kind.kind);
  } else if (kind.type === 'snail' && typeof SnailImages !== 'undefined') {
    SnailImages.load();
  }
}

function playerUsesHoldOctopusDisguiseAbility(animal) {
  return playerUsesOctopusDisguiseAbility(animal);
}

function playerOctopusDisguiseHoldActive(player) {
  const fx = player && player._abilityFx;
  return !!(fx && fx.type === 'octopus_disguise');
}

function tryStartOctopusDisguiseHold() {
  if (!game.ready || !game.player) return false;
  const player = game.player;
  const nowMs = performance.now();
  if (!playerUsesHoldOctopusDisguiseAbility(player.animal)) return false;
  if (playerClimateBlocksHoldInput(player, nowMs)) return false;
  if (player._octopusDisguiseBlockedUntilRelease) return false;
  if (playerOctopusDisguiseHoldActive(player)) return true;
  if (!playerCanUseAbility()) return false;
  playerInterruptLeftClickDash(player);
  const kind = octopusDisguisePickKind();
  octopusDisguisePrewarmKind(kind);
  player._octopusDisguise = { kind, startMs: nowMs, phase: 'toDisguise' };
  player._abilityFx = { type: 'octopus_disguise', startMs: nowMs };
  player.abilityActive = true;
  player._skipDiveUntilRmbRelease = true;
  return true;
}

function updateOctopusDisguiseAbilityState(nowMs) {
  const player = game.player;
  if (!player || player._died || isDeathSpectating()) return;
  if (!playerUsesHoldOctopusDisguiseAbility(player.animal)) return;
  octopusDisguiseAdvancePhase(player, nowMs);

  if (playerOctopusDisguiseHoldActive(player)) {
    if (playerClimateBlocksHoldInput(player, nowMs)) {
      stopOctopusDisguiseHold(player, nowMs, true);
      player._octopusDisguiseBlockedUntilRelease = true;
      return;
    }
    if (!playerAbilityInputHeld()) {
      stopOctopusDisguiseHold(player, nowMs, true);
      player._octopusDisguiseBlockedUntilRelease = false;
    }
    return;
  }

  if (
    playerAbilityInputHeld() &&
    !player._octopusDisguiseBlockedUntilRelease &&
    !playerClimateBlocksHoldInput(player, nowMs) &&
    playerCanUseAbility() &&
    !abilityInputDelayBlocksAction(nowMs)
  ) {
    if (tryStartOctopusDisguiseHold()) player._skipDiveUntilRmbRelease = true;
  } else if (!playerAbilityInputHeld()) {
    player._octopusDisguiseBlockedUntilRelease = false;
  }
}

function stopOctopusDisguiseHold(player, nowMs, startCooldown) {
  if (!playerOctopusDisguiseHoldActive(player)) return;
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityFx = null;
  player.abilityActive = false;
  if (player._octopusDisguise && player._octopusDisguise.phase !== 'toOctopus') {
    player._octopusDisguise.phase = 'toOctopus';
    player._octopusDisguise.revealStartMs = now;
  } else if (!player._octopusDisguise) {
    player._octopusDisguise = null;
  }
  if (startCooldown) startOctopusDisguiseCooldown(player, now);
  if (player._skipDiveUntilRmbRelease) {
    player._skipDiveUntilRmbRelease = false;
    tryBeginDiveFromInput();
  }
}

function octopusDisguiseAdvancePhase(player, nowMs) {
  const d = player && player._octopusDisguise;
  if (!d) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (d.phase === 'toDisguise' && now - d.startMs >= OCTOPUS_DISGUISE_FADE_MS) {
    d.phase = 'active';
  }
  if (d.phase === 'toOctopus' && d.revealStartMs != null && now - d.revealStartMs >= OCTOPUS_DISGUISE_FADE_MS) {
    player._octopusDisguise = null;
  }
}

function octopusDisguiseBlend(player, nowMs) {
  const d = player && player._octopusDisguise;
  if (!d) {
    return { octopus: 1, disguise: 0, hideContour: false };
  }
  const now = nowMs != null ? nowMs : performance.now();
  if (d.phase === 'toDisguise') {
    const t = Math.min(1, (now - d.startMs) / OCTOPUS_DISGUISE_FADE_MS);
    const e = smoothstep01(t);
    return { octopus: 1 - e, disguise: e, hideContour: e > 0.12 };
  }
  if (d.phase === 'active') {
    return { octopus: 0, disguise: 1, hideContour: true };
  }
  if (d.phase === 'toOctopus') {
    const t = Math.min(1, (now - d.revealStartMs) / OCTOPUS_DISGUISE_FADE_MS);
    const e = smoothstep01(t);
    return { octopus: e, disguise: 1 - e, hideContour: 1 - e > 0.12 };
  }
  return { octopus: 1, disguise: 0, hideContour: false };
}

function playerOctopusDisguiseRevealsOnHit(player, nowMs) {
  const d = player && player._octopusDisguise;
  if (!d || d.phase === 'toOctopus') return false;
  if (d.phase === 'active') return true;
  if (d.phase === 'toDisguise') {
    const now = nowMs != null ? nowMs : performance.now();
    return now - d.startMs >= OCTOPUS_DISGUISE_FADE_MS * 0.3;
  }
  return false;
}

function octopusRevealFromDisguise(player, nowMs, opts) {
  const options = opts || {};
  const d = player && player._octopusDisguise;
  if (!d) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (d.phase === 'toOctopus') return;
  d.phase = 'toOctopus';
  d.revealStartMs = now;
  if (options.squirtInk) {
    entitySquirtInkPuddle(player, now, {
      octopusReactiveInk: true,
      skipCombatCheck: true,
      skipCooldown: true
    });
  }
}

function octopusOnPlayerCombatDamage(player, nowMs) {
  if (!playerOctopusDisguiseRevealsOnHit(player, nowMs)) return;
  const wasHold = playerOctopusDisguiseHoldActive(player);
  if (wasHold) stopOctopusDisguiseHold(player, nowMs, true);
  else octopusRevealFromDisguise(player, nowMs, { squirtInk: true });
  if (wasHold) {
    const inkNow = nowMs != null ? nowMs : performance.now();
    entitySquirtInkPuddle(player, inkNow, {
      octopusReactiveInk: true,
      skipCombatCheck: true,
      skipCooldown: true
    });
  }
}

function drawOctopusDisguiseProp(ctx, player, outerRadius, timeSec, alpha) {
  const d = player && player._octopusDisguise;
  if (!d || !d.kind || alpha <= 0.001 || !(outerRadius > 0)) return;
  const kind = d.kind;
  const size = outerRadius * 2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (kind.type === 'whirlpool') {
    if (typeof drawWhirlpoolRingsScreenLocal === 'function') {
      drawWhirlpoolRingsScreenLocal(ctx, 0, 0, outerRadius, player.x, player.y, timeSec, {
        globalAlpha: 1
      });
    }
    ctx.restore();
    return;
  }
  let img = null;
  if (kind.type === 'animal' && kind.animal && typeof PlayerSprite !== 'undefined') {
    PlayerSprite.load(kind.animal);
    img = PlayerSprite.getImage(kind.animal);
  } else if (kind.type === 'food' && kind.kind && typeof FoodImages !== 'undefined') {
    FoodImages.request(kind.kind);
    img = FoodImages.get(kind.kind);
  } else if (kind.type === 'snail' && typeof SnailImages !== 'undefined') {
    SnailImages.load();
    img = SnailImages.get('snail');
  } else if (kind.type === 'hill') {
    const hb = kind.biome === 'arctic' ? BIOMES.ARCTIC : kind.biome === 'ocean' ? BIOMES.OCEAN : BIOMES.LAND;
    const tex =
      typeof hillTextureForBody === 'function'
        ? hillTextureForBody(hb, false)
        : hb === BIOMES.OCEAN && typeof TileTextures !== 'undefined'
          ? TileTextures.hillOcean
          : null;
    if (tex && tex.complete && tex.naturalWidth > 0) {
      ctx.drawImage(tex, -outerRadius, -outerRadius, size, size);
    } else {
      ctx.fillStyle =
        typeof hillMainFillColorByBiome === 'function'
          ? hillMainFillColorByBiome(hb, { isRock: false })
          : '#2caac4';
      ctx.beginPath();
      ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  if (img && img.complete && img.naturalWidth > 0) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const aspect = iw / ih;
    let drawW = size;
    let drawH = size;
    if (aspect > 1) drawH = size / aspect;
    else drawW = size * aspect;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    ctx.fillStyle = 'rgba(40, 70, 95, 0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, outerRadius * 0.92, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function updateOctopusDisguiseState(nowMs) {
  const player = game.player;
  if (!player || player.animal !== 'octopus') return;
  octopusDisguiseAdvancePhase(player, nowMs);
}

function squidInkPopScale(puddle, nowMs) {
  const elapsed = nowMs - puddle.startMs;
  if (elapsed <= 0) return 0;
  if (elapsed >= SQUID_INK_POP_MS) return 1;
  const t = elapsed / SQUID_INK_POP_MS;
  return smoothstep01(t);
}

function squidInkVisualAlpha(puddle, nowMs) {
  const age = nowMs - puddle.startMs;
  const holdEnd = SQUID_INK_POP_MS + SQUID_INK_GROUND_MS;
  if (age <= holdEnd) return 1;
  return Math.max(0, 1 - (age - holdEnd) / SQUID_INK_FADE_MS);
}

function squidInkLifetimeExpired(puddle, nowMs) {
  return nowMs - puddle.startMs >= SQUID_INK_POP_MS + SQUID_INK_GROUND_MS + SQUID_INK_FADE_MS;
}

function squidInkColliderRadiusWorld(puddle, nowMs) {
  if (!puddle || !puddle.layout) return 0;
  const pop = squidInkPopScale(puddle, nowMs);
  if (pop <= 0.04) return 0;
  return puddle.layout.mainR * pop;
}

function squidInkHitsEntity(puddle, entity, nowMs) {
  const r = squidInkColliderRadiusWorld(puddle, nowMs);
  if (!(r > 0)) return false;
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const er = entityContourRadiusWorld(entity, nowMs);
  return Math.hypot(center.x - puddle.x, center.y - puddle.y) <= r + er * 0.92;
}

function updateSquidInkPuddleHits(nowMs) {
  const list = game.squidInks;
  if (!list || !list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (let i = 0; i < list.length; i++) {
    const puddle = list[i];
    if (!puddle || squidInkLifetimeExpired(puddle, now)) continue;
    if (squidInkVisualAlpha(puddle, now) <= 0.001) continue;
    const owner = puddle.owner;
    forEachHowlCollisionTarget(owner, function (target) {
      if (entityIsImmuneToSquidInk(target)) return;
      if (!squidInkHitsEntity(puddle, target, now)) return;
      entityApplySquidInkStunWhileInside(target, now, puddle);
    });
  }
}

function updateSquidInkPuddles(nowMs) {
  const list = game.squidInks;
  if (!list || !list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  updateSquidInkPuddleHits(now);
  for (let i = list.length - 1; i >= 0; i--) {
    const puddle = list[i];
    if (!puddle) {
      list.splice(i, 1);
      continue;
    }
    if (squidInkVisualAlpha(puddle, now) <= 0.001 && !puddle._inkStunEnded) {
      squidInkPuddleEndStunForTargets(puddle);
      puddle._inkStunEnded = true;
    }
    if (squidInkLifetimeExpired(puddle, now)) {
      if (!puddle._inkStunEnded) squidInkPuddleEndStunForTargets(puddle);
      list.splice(i, 1);
    }
  }
}

function drawSquidInkPuddles(ctx, camera, nowMs) {
  const list = game.squidInks;
  if (!list || !list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (let i = 0; i < list.length; i++) {
    const puddle = list[i];
    if (!puddle || !puddle.layout) continue;
    const alpha = squidInkVisualAlpha(puddle, now);
    if (alpha <= 0.001) continue;
    const pop = squidInkPopScale(puddle, now);
    if (pop <= 0.001) continue;
    const sx = (puddle.x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (puddle.y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const scale = camera.scale * pop;
    const layout = puddle.layout;
    const baseA = alpha * pop;
    ctx.save();
    ctx.translate(sx, sy);
    const underMainR =
      layout.underMainR != null
        ? layout.underMainR
        : layout.mainR * SQUID_INK_UNDER_MAIN_RADIUS_FRAC;
    if (underMainR > 0) {
      ctx.globalAlpha = baseA * SQUID_INK_UNDER_MAIN_ALPHA;
      ctx.fillStyle = SQUID_INK_UNDER_MAIN_FILL;
      ctx.beginPath();
      ctx.arc(0, 0, underMainR * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = SQUID_INK_BLOB_FILL;
    ctx.globalAlpha = baseA;
    for (let bi = 0; bi < layout.blobs.length; bi++) {
      const b = layout.blobs[bi];
      const w = squidInkLocalToWorld(puddle, b.lx, b.ly);
      const bsx = (w.x - puddle.x) * scale;
      const bsy = (w.y - puddle.y) * scale;
      const br = b.r * scale;
      if (br <= 0.2) continue;
      ctx.beginPath();
      ctx.arc(bsx, bsy, br, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = baseA * SQUID_INK_MAIN_ALPHA;
    ctx.fillStyle = SQUID_INK_MAIN_FILL;
    ctx.beginPath();
    ctx.arc(0, 0, layout.mainR * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = SQUID_INK_SATELLITE_FILL;
    for (let si = 0; si < layout.satellites.length; si++) {
      const s = layout.satellites[si];
      const w = squidInkLocalToWorld(puddle, s.lx, s.ly);
      const ssx = (w.x - puddle.x) * scale;
      const ssy = (w.y - puddle.y) * scale;
      const sr = s.r * scale;
      if (sr <= 0.15) continue;
      ctx.globalAlpha = baseA * s.alpha;
      ctx.beginPath();
      ctx.arc(ssx, ssy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function playerUsesKrakenWhirlpoolAbility(animal) {
  return animal === 'kraken';
}

function startKrakenWhirlpoolAbilityCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + KRAKEN_WHIRLPOOL_ABILITY_COOLDOWN_MS;
  player._abilityCooldownTotalMs = KRAKEN_WHIRLPOOL_ABILITY_COOLDOWN_MS;
  player.abilityCooldown = KRAKEN_WHIRLPOOL_ABILITY_COOLDOWN_MS / 1000;
}

function krakenWhirlpoolRadiusWorld() {
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  return ts * KRAKEN_WHIRLPOOL_RADIUS_TILES;
}

function krakenWhirlpoolSyncCenter(instance) {
  const owner = instance && instance.owner;
  if (!owner || owner._died) return;
  const center =
    typeof owner.getCenter === 'function' ? owner.getCenter() : { x: owner.x, y: owner.y };
  instance.x = center.x;
  instance.y = center.y;
}

function spawnKrakenWhirlpoolAbility(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  if (!player || player.animal !== 'kraken') return false;
  if (typeof buildWhirlpoolForRadius !== 'function') return false;
  playerInterruptLeftClickDash(player);
  const center =
    typeof player.getCenter === 'function' ? player.getCenter() : { x: player.x, y: player.y };
  const r = krakenWhirlpoolRadiusWorld();
  const wp = buildWhirlpoolForRadius(center.x, center.y, r);
  wp.startMs = now;
  wp.owner = player;
  wp.stunnedTargets = new Set();
  wp.damagedTargets = new Set();
  if (!game.krakenWhirlpools) game.krakenWhirlpools = [];
  game.krakenWhirlpools.push(wp);
  startKrakenWhirlpoolAbilityCooldown(player, now);
  return true;
}

function krakenWhirlpoolVisualAlpha(instance, nowMs) {
  const age = nowMs - instance.startMs;
  if (age <= KRAKEN_WHIRLPOOL_DURATION_MS) return 1;
  return Math.max(0, 1 - (age - KRAKEN_WHIRLPOOL_DURATION_MS) / KRAKEN_WHIRLPOOL_FADE_MS);
}

function krakenWhirlpoolLifetimeExpired(instance, nowMs) {
  return (
    nowMs - instance.startMs >= KRAKEN_WHIRLPOOL_DURATION_MS + KRAKEN_WHIRLPOOL_FADE_MS
  );
}

function krakenWhirlpoolHitsEntity(instance, entity, nowMs) {
  if (!instance || instance.r <= 0) return false;
  if (krakenWhirlpoolVisualAlpha(instance, nowMs) <= 0.001) return false;
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const er = entityContourRadiusWorld(entity, nowMs);
  return Math.hypot(center.x - instance.x, center.y - instance.y) <= instance.r + er * 0.92;
}

function krakenWhirlpoolTargetTier(entity) {
  return entityFeatureTier(entity);
}

function krakenWhirlpoolApplyPull(target, owner, dt) {
  if (!target || !owner || target._died || !(dt > 0)) return;
  const ownerCenter =
    typeof owner.getCenter === 'function' ? owner.getCenter() : { x: owner.x, y: owner.y };
  const targetCenter =
    typeof target.getCenter === 'function' ? target.getCenter() : { x: target.x, y: target.y };
  const dx = ownerCenter.x - targetCenter.x;
  const dy = ownerCenter.y - targetCenter.y;
  const dist = Math.hypot(dx, dy);
  if (!(dist > 1)) return;
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  const step = ts * KRAKEN_WHIRLPOOL_PULL_TILES_PER_SEC * dt;
  const move = Math.min(dist * 0.38, step);
  const nx = dx / dist;
  const ny = dy / dist;
  if (typeof target.x === 'number') target.x += nx * move;
  if (typeof target.y === 'number') target.y += ny * move;
}

function updateKrakenWhirlpoolHits(nowMs, dt) {
  const list = game.krakenWhirlpools;
  if (!list || !list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  const pullDt = dt != null && dt > 0 ? dt : 1 / 60;
  for (let i = 0; i < list.length; i++) {
    const instance = list[i];
    if (!instance || krakenWhirlpoolLifetimeExpired(instance, now)) continue;
    if (krakenWhirlpoolVisualAlpha(instance, now) <= 0.001) continue;
    const owner = instance.owner;
    if (!owner || owner._died) continue;
    krakenWhirlpoolSyncCenter(instance);
    forEachHowlCollisionTarget(owner, function (target) {
      if (!krakenWhirlpoolHitsEntity(instance, target, now)) return;
      const tier = krakenWhirlpoolTargetTier(target);
      if (tier < KRAKEN_WHIRLPOOL_SOURCE_TIER) {
        entityApplyKrakenWhirlpoolStunWhileInside(target, now, instance);
        krakenWhirlpoolApplyPull(target, owner, pullDt);
        return;
      }
      if (tier === KRAKEN_WHIRLPOOL_SOURCE_TIER || tier === KRAKEN_WHIRLPOOL_SOURCE_TIER + 1) {
        if (!instance.damagedTargets) instance.damagedTargets = new Set();
        if (instance.damagedTargets.has(target)) return;
        instance.damagedTargets.add(target);
        entityApplyFlatAbilityDamage(target, KRAKEN_WHIRLPOOL_DAMAGE, now, owner);
      }
    });
  }
}

function updateKrakenWhirlpools(nowMs, dt) {
  const list = game.krakenWhirlpools;
  if (!list || !list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  updateKrakenWhirlpoolHits(now, dt);
  for (let i = list.length - 1; i >= 0; i--) {
    const instance = list[i];
    if (!instance) {
      list.splice(i, 1);
      continue;
    }
    const owner = instance.owner;
    if (owner && owner._died && !instance._stunEnded) {
      krakenWhirlpoolEndStunForTargets(instance);
      instance._stunEnded = true;
      list.splice(i, 1);
      continue;
    }
    if (krakenWhirlpoolVisualAlpha(instance, now) <= 0.001 && !instance._stunEnded) {
      krakenWhirlpoolEndStunForTargets(instance);
      instance._stunEnded = true;
    }
    if (krakenWhirlpoolLifetimeExpired(instance, now)) {
      if (!instance._stunEnded) krakenWhirlpoolEndStunForTargets(instance);
      list.splice(i, 1);
    }
  }
}

function drawKrakenAbilityWhirlpools(ctx, camera, timeSec, nowMs) {
  const list = game.krakenWhirlpools;
  if (!list || !list.length || typeof drawWhirlpoolInstance !== 'function') return;
  const now = nowMs != null ? nowMs : performance.now();
  const t = timeSec != null ? timeSec : now / 1000;
  const cam = camera;
  const left = cam.x - ctx.canvas.width / (2 * cam.scale);
  const right = cam.x + ctx.canvas.width / (2 * cam.scale);
  const top = cam.y - ctx.canvas.height / (2 * cam.scale);
  const bottom = cam.y + ctx.canvas.height / (2 * cam.scale);
  for (let i = 0; i < list.length; i++) {
    const instance = list[i];
    if (!instance || !instance.circles) continue;
    const alpha = krakenWhirlpoolVisualAlpha(instance, now);
    if (alpha <= 0.001) continue;
    krakenWhirlpoolSyncCenter(instance);
    const cull = instance.r + 4;
    if (
      instance.x + cull < left ||
      instance.x - cull > right ||
      instance.y + cull < top ||
      instance.y - cull > bottom
    ) {
      continue;
    }
    drawWhirlpoolInstance(ctx, camera, instance, t, {
      globalAlpha: alpha,
      drawContour: false
    });
  }
}

function updateCauseWaves(dt, nowMs) {
  const list = game.causeWaves;
  if (!list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (let i = list.length - 1; i >= 0; i--) {
    const wave = list[i];
    const age = now - wave.startMs;
    if (age >= CAUSE_WAVE_TRAVEL_MS + CAUSE_WAVE_FADEOUT_MS) {
      if (!wave._causeWaveStunEnded) causeWaveEndStunForTargets(wave);
      list.splice(i, 1);
      continue;
    }
    wave.cx += wave.vx * dt;
    wave.cy += wave.vy * dt;
    const travelT = Math.min(1, age / CAUSE_WAVE_TRAVEL_MS);
    const grow = Math.pow(travelT, 2.45);
    wave.scale = CAUSE_WAVE_START_SCALE + (CAUSE_WAVE_END_SCALE - CAUSE_WAVE_START_SCALE) * grow;
    if (age < CAUSE_WAVE_FADEIN_MS) {
      wave.alpha = age / CAUSE_WAVE_FADEIN_MS;
    } else if (age > CAUSE_WAVE_TRAVEL_MS) {
      wave.alpha = Math.max(0, 1 - (age - CAUSE_WAVE_TRAVEL_MS) / CAUSE_WAVE_FADEOUT_MS);
    } else {
      wave.alpha = 1;
    }
    if (wave.alpha <= 0.001 && !wave._causeWaveStunEnded) {
      causeWaveEndStunForTargets(wave);
      wave._causeWaveStunEnded = true;
    }
  }
}

function drawCauseWaveSegments(ctx, scale, alpha) {
  const img = AbilityImages.get('killer_whale_ability');
  if (!img) return;
  const w = CAUSE_WAVE_IMG_W * scale;
  const h = CAUSE_WAVE_IMG_H * scale;
  const tilt = CAUSE_WAVE_SIDE_TILT_RAD;
  ctx.save();
  ctx.scale(1, -1);
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, -w / 2, 0, w, h);
  ctx.save();
  ctx.translate(-w / 2, 0);
  ctx.rotate(-tilt);
  ctx.drawImage(img, -w, 0, w, h);
  ctx.restore();
  ctx.save();
  ctx.translate(w / 2, 0);
  ctx.rotate(tilt);
  ctx.drawImage(img, 0, 0, w, h);
  ctx.restore();
  ctx.restore();
}

function drawCauseWaves(ctx, camera, nowMs) {
  const list = game.causeWaves;
  if (!list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (let i = 0; i < list.length; i++) {
    const wave = list[i];
    if (wave.alpha <= 0.001) continue;
    const sx = (wave.cx - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (wave.cy - camera.y) * camera.scale + ctx.canvas.height / 2;
    const scale = causeWaveWorldPixelScale(wave) * camera.scale;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(wave.angle);
    drawCauseWaveSegments(ctx, scale, wave.alpha);
    ctx.restore();
  }
}

function wolfHowlRadiusWorldForPlayer(player, nowMs) {
  const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = getPlayerEffectiveVisualTileScale(player);
  const timeSec = (nowMs != null ? nowMs : performance.now()) / 1000;
  if (typeof getPlayerContourOuterRadiusWorld === 'function') {
    return getPlayerContourOuterRadiusWorld(player.animal, visualTiles, imgH, timeSec);
  }
  return getPlayerBodyRadiusWorld(player.animal, visualTiles, imgH) * 1.15;
}

function entityContourRadiusWorld(entity, nowMs) {
  if (!entity) return 0;
  if (entity._isOceanSnail && typeof snailContourRadiusWorld === 'function') {
    const ts = (game.map && game.map.tileSize) || TILE_SIZE;
    return snailContourRadiusWorld(ts);
  }
  const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = getPlayerEffectiveVisualTileScale(entity);
  const animal = entity.animal || 'mouse';
  const timeSec = (nowMs != null ? nowMs : performance.now()) / 1000;
  if (typeof getPlayerContourOuterRadiusWorld === 'function') {
    return getPlayerContourOuterRadiusWorld(animal, visualTiles, imgH, timeSec);
  }
  return getPlayerBodyRadiusWorld(animal, visualTiles, imgH) * 1.15;
}

function forEachHowlCollisionTarget(exclude, fn) {
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let i = 0; i < world.length; i++) {
      const a = world[i];
      if (!a || a === exclude || a._died) continue;
      fn(a);
    }
  }
  const players = game.players;
  if (players && players.length) {
    for (let j = 0; j < players.length; j++) {
      const p = players[j];
      if (!p || p === exclude || p._died) continue;
      fn(p);
    }
  }
  const map = game.map;
  const snails = map && map.snails;
  if (snails && snails.length) {
    for (let s = 0; s < snails.length; s++) {
      const sn = snails[s];
      if (!sn || sn === exclude || sn._eatPull || sn._dead || sn._died) continue;
      if (sn.health != null && !(sn.health > 0)) continue;
      fn(sn);
    }
  }
  const gp = game.player;
  if (gp && gp !== exclude && !gp._died) fn(gp);
}

function howlCircleHitsEntity(howl, entity, nowMs) {
  if (!howl || !entity || howl.alpha <= 0.001) return false;
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const entityR = entityContourRadiusWorld(entity, nowMs);
  const dist = Math.hypot(center.x - howl.cx, center.y - howl.cy);
  return dist <= howl.radiusWorld + entityR;
}

function spawnWolfHowl(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  beginAbilityCastSlow(player, now, WOLF_HOWL_PLAYER_SLOW_MS);
  const dir = playerAbilityForwardDir(player);
  const radiusWorld = wolfHowlRadiusWorldForPlayer(player, now) * WOLF_HOWL_RADIUS_MULT;
  const center = typeof player.getCenter === 'function' ? player.getCenter() : { x: player.x, y: player.y };
  const speed = TILE_SIZE * WOLF_HOWL_SPEED_TILES;
  const spawnDist = radiusWorld * 0.45;
  if (!game.howls) game.howls = [];
  game.howls.push({
    cx: center.x + dir.x * spawnDist,
    cy: center.y + dir.y * spawnDist,
    vx: dir.x * speed,
    vy: dir.y * speed,
    angle: player.angle,
    startMs: now,
    alpha: 0,
    radiusWorld,
    owner: player,
    hitEntities: new Set()
  });
  showPlayerChatBubble(WOLF_HOWL_CAST_CHAT);
  startWolfHowlAbilityCooldown(player, now);
}

function updateHowls(dt, nowMs) {
  const list = game.howls;
  if (!list || !list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (let i = list.length - 1; i >= 0; i--) {
    const howl = list[i];
    const age = now - howl.startMs;
    if (age >= CAUSE_WAVE_TRAVEL_MS + CAUSE_WAVE_FADEOUT_MS) {
      list.splice(i, 1);
      continue;
    }
    howl.cx += howl.vx * dt;
    howl.cy += howl.vy * dt;
    if (age < CAUSE_WAVE_FADEIN_MS) {
      howl.alpha = age / CAUSE_WAVE_FADEIN_MS;
    } else if (age > CAUSE_WAVE_TRAVEL_MS) {
      howl.alpha = Math.max(0, 1 - (age - CAUSE_WAVE_TRAVEL_MS) / CAUSE_WAVE_FADEOUT_MS);
    } else {
      howl.alpha = 1;
    }
  }
}

function updateHowlAnimalHits(nowMs) {
  const list = game.howls;
  if (!list || !list.length) return;
  const now = nowMs != null ? nowMs : performance.now();
  for (let hi = 0; hi < list.length; hi++) {
    const howl = list[hi];
    if (howl.alpha <= 0.001) continue;
    forEachHowlCollisionTarget(howl.owner, function (target) {
      if (howl.hitEntities.has(target)) return;
      if (!howlCircleHitsEntity(howl, target, now)) return;
      howl.hitEntities.add(target);
      entityApplyStunOnlyAbilityHit(target, now);
      showEntityChatBubble(target, WOLF_HOWL_HIT_CHAT);
    });
  }
}

function mammothRollSnowballDamageFrac(targetTier) {
  const mammothTier = MAMMOTH_ROLL_SNOWBALL_TIER;
  const tier = targetTier != null ? targetTier : 1;
  if (tier > mammothTier) return MAMMOTH_ROLL_SNOWBALL_DMG_ABOVE;
  if (tier < mammothTier) return MAMMOTH_ROLL_SNOWBALL_DMG_BELOW;
  return MAMMOTH_ROLL_SNOWBALL_DMG_AT;
}

function mammothRollSnowballMaxTravelPx() {
  const spd = TILE_SIZE * MAMMOTH_ROLL_SNOWBALL_SPEED_TILES;
  return spd * (MAMMOTH_ROLL_SNOWBALL_LIFETIME_MS / 1000);
}

function mammothRollSnowballFreezeMs(distRolled) {
  const maxDist = mammothRollSnowballMaxTravelPx();
  const t = maxDist > 0 ? Math.min(1, Math.max(0, distRolled / maxDist)) : 0;
  return (
    MAMMOTH_ROLL_SNOWBALL_FREEZE_MIN_MS +
    t * (MAMMOTH_ROLL_SNOWBALL_FREEZE_MAX_MS - MAMMOTH_ROLL_SNOWBALL_FREEZE_MIN_MS)
  );
}

function entityMaxHealthForAbilityDamage(entity) {
  if (!entity) return 0;
  if (typeof getPlayerMaxHealthTarget === 'function') {
    const ref = getPlayerMaxHealthTarget(entity);
    if (ref > 0) return ref;
  }
  return entity.maxHealth > 0 ? entity.maxHealth : 0;
}

function entityUsesSmoothHealthDrain(entity) {
  return !!(entity && entity.animal && !entity._isOceanSnail && !entity._eatPull && !entity._died);
}

/** Burn/thirst-style drain: HP ticks down over LAVA_DAMAGE_DRAIN_MS instead of snapping. */
function entityStartSmoothHealthDrain(entity, amount, nowMs, opts) {
  if (!entity || entity._died || entity._eatPull || !(amount > 0)) return 0;
  if (!(entity.maxHealth > 0)) return 0;
  if (entity.health == null) entity.health = entity.maxHealth;
  const pending = entity._smoothDamageRemaining || 0;
  const hpLeft = Math.max(0, entity.health - pending);
  const chunk = Math.min(hpLeft, amount);
  if (!(chunk > 0)) return 0;
  const now = nowMs != null ? nowMs : performance.now();
  const startRatio = Math.max(0, Math.min(1, entity.health / entity.maxHealth));
  entity._smoothDamageRemaining = pending + chunk;
  entity._smoothDamageRate = entity._smoothDamageRemaining / (ABILITY_BITE_HEALTH_DRAIN_MS / 1000);
  const endHealth = Math.max(0, entity.health - entity._smoothDamageRemaining);
  const endRatio = entity.maxHealth > 0 ? endHealth / entity.maxHealth : 0;
  if (endHealth <= 1e-4 && opts && opts.killer) {
    entity._fatalDrainKiller = opts.killer;
    entity._fatalDrainFromAbility = !!(opts && opts.ability);
  }
  startEntityDamageFlash(entity, now);
  const ch = ensurePlayerHealthHud(entity);
  const revealing =
    !entity._healthBarShown || entity._healthBarAlpha == null || entity._healthBarAlpha < 0.15;
  if (revealing) {
    ch.value = startRatio;
    ch.from = startRatio;
  } else {
    ch.from = ch.value;
  }
  ch.target = startRatio;
  ch.value = startRatio;
  ch.from = startRatio;
  ch.startMs = null;
  ch._animMs = null;
  ch._lockTargetUntilMs = null;
  entity._healthBarShown = true;
  entity._healthBarAlpha = 1;
  entity._healthBarFadeInStartMs = null;
  entity._healthBarFadeInDurationMs = null;
  entity._healthBarFadeOutStartMs = null;
  entity._lastHealthDamageMs = now;
  return chunk;
}

function entityApplyMaxHealthFractionDamage(entity, frac, nowMs, attacker) {
  if (!entity || entity._died || !(frac > 0)) return 0;
  const refMax = entityMaxHealthForAbilityDamage(entity);
  if (!(refMax > 0)) return 0;
  if (entity.health == null) {
    if (entity.maxHealth != null) entity.health = entity.maxHealth;
    else return 0;
  }
  const dmg = refMax * frac;
  if (!(dmg > 0)) return 0;
  const now = nowMs != null ? nowMs : performance.now();
  if (entityUsesSmoothHealthDrain(entity)) {
    return entityStartSmoothHealthDrain(entity, dmg, now, { killer: attacker, ability: !!attacker });
  }
  const prev = entity.health;
  entity.health = Math.max(0, entity.health - dmg);
  const lost = prev - entity.health;
  if (lost <= 1e-4) return 0;
  startEntityDamageFlash(entity, now);
  if (entity === game.player) {
    const ch = ensurePlayerHealthHud(entity);
    const barMax = entity.maxHealth > 0 ? entity.maxHealth : refMax;
    const ratio = barMax > 0 ? Math.max(0, Math.min(1, entity.health / barMax)) : 0;
    ch.target = ratio;
    ch.value = ratio;
    ch.from = ratio;
    ch.startMs = now;
    ch._animMs = 0;
    ch._lockTargetUntilMs = null;
    entity._healthBarShown = true;
    entity._lastHealthDamageMs = now;
    playerNotifyHealthDamage(entity, lost);
  }
  return lost;
}

function playerUsesYetiFreezeAbility(animal) {
  return animal === 'yeti';
}

function playerYetiHoldActive(player) {
  const fx = player && player._abilityFx;
  return !!(fx && fx.type === 'yeti_ball');
}

function playerYetiFreezeWaveActiveFx(player) {
  const fx = player && player._abilityFx;
  if (!fx || fx.type !== 'yeti_freeze') return null;
  if (!playerUsesYetiFreezeAbility(player.animal)) return null;
  return fx;
}

function yetiFreezeWaveFadeAlpha(elapsed) {
  return roarAbilityFadeAlpha(elapsed);
}

function playerYetiFreezeWaveLocksMove(player) {
  const fx = playerYetiFreezeWaveActiveFx(player);
  if (!fx) return false;
  return yetiFreezeWaveFadeAlpha(performance.now() - fx.startMs) > 0.001;
}

function rollSnowballDiameterTiles(ball) {
  const maxDist = mammothRollSnowballMaxTravelPx();
  const rolled = ball && ball.distRolled != null ? ball.distRolled : 0;
  const growthDistMult =
    ball && ball.growthDistMult != null ? ball.growthDistMult : 1;
  const t = Math.min(1, rolled / (Math.max(1, maxDist) * growthDistMult));
  const start =
    ball && ball.startDiamTiles != null ? ball.startDiamTiles : ROLL_SNOWBALL_START_DIAM_TILES;
  const maxD =
    ball && ball.maxDiamTiles != null ? ball.maxDiamTiles : ROLL_SNOWBALL_MAX_DIAM_TILES;
  return start + (maxD - start) * t;
}

function yetiRollSnowballDiameterTiles() {
  return {
    start: ROLL_SNOWBALL_START_DIAM_TILES * YETI_ROLL_SNOWBALL_SIZE_BOOST,
    max: ROLL_SNOWBALL_MAX_DIAM_TILES
  };
}

function mammothRollSnowballDiameterTiles() {
  return {
    start: ROLL_SNOWBALL_START_DIAM_TILES * MAMMOTH_ROLL_SNOWBALL_SIZE_BOOST,
    max: ROLL_SNOWBALL_MAX_DIAM_TILES
  };
}

function abilityRollSnowballDiameterTiles(player) {
  if (!player) return null;
  if (player.animal === 'yeti') return yetiRollSnowballDiameterTiles(player);
  if (player.animal === 'mammoth') return mammothRollSnowballDiameterTiles(player);
  return null;
}

function rollSnowballRadiusWorld(ball) {
  return (rollSnowballDiameterTiles(ball) * TILE_SIZE) / 2;
}

function playerYetiSnowballFormBlend(player, nowMs) {
  if (!player) return 0;
  const now = nowMs != null ? nowMs : performance.now();
  if (player._yetiFormBlendOutMs != null) {
    const t = Math.min(1, (now - player._yetiFormBlendOutMs) / YETI_SNOWBALL_BLEND_MS);
    const from = player._yetiFormBlendOutFrom != null ? player._yetiFormBlendOutFrom : 0;
    if (t >= 1) {
      player._yetiFormBlendOutMs = null;
      player._yetiFormBlendOutFrom = null;
      return 0;
    }
    return from * (1 - smoothstep01(t));
  }
  const fx = player._abilityFx;
  if (fx && fx.type === 'yeti_ball' && fx.phase === 'snowball') {
    const t = Math.min(1, (now - fx.phaseStartMs) / YETI_SNOWBALL_BLEND_MS);
    return smoothstep01(t);
  }
  return 0;
}

function playerYetiSnowballFormActive(player, nowMs) {
  return playerYetiSnowballFormBlend(player, nowMs) > 0.02;
}

function playerYetiHideContourRing(player, nowMs) {
  if (!playerUsesYetiFreezeAbility(player.animal)) return false;
  return playerYetiSnowballFormBlend(player, nowMs) > 0.02;
}

function playerYetiSnowballFormSpeedMult(player, nowMs) {
  const blend = playerYetiSnowballFormBlend(player, nowMs);
  if (blend <= 0.001) return 1;
  return 1 - (1 - YETI_SNOWBALL_FORM_SPEED_MULT) * blend;
}

function playerShouldInterruptYetiHold(player, nowMs) {
  if (!player) return false;
  const now = nowMs != null ? nowMs : performance.now();
  if (playerClimateBlocksHoldInput(player, now)) return true;
  if (playerIsPoisoned(player, now)) return true;
  if (entityCobwebPreyActive(player)) return true;
  if (playerCauseWaveSlowActive(player, now)) return true;
  return false;
}

function startYetiFreezeCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + YETI_FREEZE_COOLDOWN_MS;
  player._abilityCooldownTotalMs = YETI_FREEZE_COOLDOWN_MS;
  player.abilityCooldown = YETI_FREEZE_COOLDOWN_MS / 1000;
}

function spawnRollSnowballFromPlayer(player, nowMs, dirX, dirY) {
  if (!player) return;
  const now = nowMs != null ? nowMs : performance.now();
  if (typeof FoodImages !== 'undefined' && FoodImages.request) FoodImages.request('snowball');
  const speed = TILE_SIZE * MAMMOTH_ROLL_SNOWBALL_SPEED_TILES;
  const dirMag = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / dirMag;
  const ny = dirY / dirMag;
  const mouth = playerMouthWorldPos(player);
  const abilitySizes = abilityRollSnowballDiameterTiles(player);
  const startDiam =
    abilitySizes != null ? abilitySizes.start : ROLL_SNOWBALL_START_DIAM_TILES;
  const maxDiam =
    abilitySizes != null ? abilitySizes.max : ROLL_SNOWBALL_MAX_DIAM_TILES;
  const spawnDistTiles =
    player.animal === 'yeti'
      ? YETI_SNOWBALL_SPAWN_DIST_TILES + startDiam * 0.35
      : 0.42 + startDiam * 0.35;
  const spawnDist = TILE_SIZE * spawnDistTiles;
  const baseR = (startDiam * TILE_SIZE) / 2;
  if (!game.rollSnowballs) game.rollSnowballs = [];
  const ball = {
    x: mouth.x + nx * spawnDist,
    y: mouth.y + ny * spawnDist,
    vx: nx * speed,
    vy: ny * speed,
    dirX: nx,
    dirY: ny,
    speed,
    angle: player.angle,
    startMs: now,
    distRolled: 0,
    baseRadiusWorld: baseR,
    radiusWorld: baseR,
    owner: player,
    hitEntities: new Set()
  };
  if (abilitySizes != null) {
    ball.startDiamTiles = startDiam;
    ball.maxDiamTiles = maxDiam;
    ball.growthDistMult = ABILITY_ROLL_SNOWBALL_GROWTH_DIST_MULT;
  }
  game.rollSnowballs.push(ball);
}

function spawnYetiRollSnowballs(player, nowMs) {
  if (!player || player.animal !== 'yeti') return false;
  if (typeof FoodImages !== 'undefined' && FoodImages.request) FoodImages.request('snowball');
  const spread = (YETI_SNOWBALL_SPREAD_DEG * Math.PI) / 180;
  const mouth = playerMouthWorldPos(player);
  const baseDir = playerAbilityForwardDir(player);
  const baseMag = Math.hypot(baseDir.x, baseDir.y) || 1;
  const bx = baseDir.x / baseMag;
  const by = baseDir.y / baseMag;
  const dirs = [
    fireRotateDirForVenom(bx, by, -spread * 0.5),
    fireRotateDirForVenom(bx, by, spread * 0.5),
    fireRotateDirForVenom(-bx, -by, -spread * 0.5),
    fireRotateDirForVenom(-bx, -by, spread * 0.5)
  ];
  playerInterruptLeftClickDash(player);
  for (let i = 0; i < dirs.length; i++) spawnRollSnowballFromPlayer(player, nowMs, dirs[i].x, dirs[i].y);
  return true;
}

function castYetiFreezeAbility(player, nowMs) {
  if (!player || player.animal !== 'yeti') return false;
  const now = nowMs != null ? nowMs : performance.now();
  player._kickStopFromSpeed = Math.max(
    player.currentMoveSpeed || 0,
    Math.hypot(player.vx || 0, player.vy || 0),
    Math.hypot(player.iceVx || 0, player.iceVy || 0)
  );
  player._kickLockAngle = player.angle;
  player._dashPeakSpeed = 0;
  player._dashElapsed = 0;
  player._dashMoveBlend = 0;
  player._dashWaterRemaining = 0;
  player._abilityFx = { type: 'yeti_freeze', startMs: now };
  player.abilityActive = true;
  AbilityImages.load(YETI_SNOWFLAKE_IMAGE);
  spawnYetiRollSnowballs(player, now);
  startYetiFreezeCooldown(player, now);
  return true;
}

function finishYetiHoldAndCast(player, nowMs) {
  if (!playerYetiHoldActive(player)) return;
  const now = nowMs != null ? nowMs : performance.now();
  const blend = playerYetiSnowballFormBlend(player, now);
  player._yetiFormBlendOutMs = now;
  player._yetiFormBlendOutFrom = blend;
  castYetiFreezeAbility(player, now);
  if (!player._skipDiveUntilRmbRelease) player._skipDiveUntilRmbRelease = true;
  player._awaitDiveAfterInstantAbility = true;
}

function stopYetiHoldWithoutCast(player, nowMs) {
  if (!playerYetiHoldActive(player)) return;
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityFx = null;
  player.abilityActive = false;
  player._yetiFormBlendOutMs = now;
  player._yetiFormBlendOutFrom = playerYetiSnowballFormBlend(player, now);
  player._skipDiveUntilRmbRelease = false;
}

function finishYetiFreezeWave(player, nowMs, startCooldown) {
  if (!playerYetiFreezeWaveActiveFx(player)) return;
  if (startCooldown) startYetiFreezeCooldown(player, nowMs);
  player._abilityFx = null;
  player.abilityActive = false;
  player._kickStopFromSpeed = null;
  player._kickLockAngle = null;
  if (player._skipDiveUntilRmbRelease) {
    playerTryFinishRmbAbilityForDive();
  }
}

function tryStartYetiHoldAbility() {
  if (!game.ready || !game.player) return false;
  const player = game.player;
  const nowMs = performance.now();
  if (!playerUsesYetiFreezeAbility(player.animal)) return false;
  if (playerClimateBlocksHoldInput(player, nowMs)) return false;
  if (player._yetiBlockedUntilRelease) return false;
  if (playerYetiHoldActive(player)) return true;
  if (!playerCanUseAbility()) return false;
  playerInterruptLeftClickDash(player);
  AbilityImages.load(YETI_SNOWFLAKE_IMAGE);
  if (typeof FoodImages !== 'undefined' && FoodImages.request) FoodImages.request('snowball');
  player._abilityFx = {
    type: 'yeti_ball',
    phase: 'hold',
    phaseStartMs: nowMs,
    holdStartMs: nowMs
  };
  player.abilityActive = true;
  player._yetiFormBlendOutMs = null;
  player._yetiFormBlendOutFrom = null;
  player._skipDiveUntilRmbRelease = true;
  return true;
}

function updateYetiAbilityState(nowMs) {
  const player = game.player;
  if (!player || player._died || isDeathSpectating()) return;
  if (!playerUsesYetiFreezeAbility(player.animal)) return;

  const waveFx = playerYetiFreezeWaveActiveFx(player);
  if (waveFx) {
    const now = nowMs != null ? nowMs : performance.now();
    if (yetiFreezeWaveFadeAlpha(now - waveFx.startMs) <= 0.001) {
      finishYetiFreezeWave(player, now, false);
    }
    return;
  }

  if (playerYetiHoldActive(player)) {
    const fx = player._abilityFx;
    const now = nowMs != null ? nowMs : performance.now();
    if (playerShouldInterruptYetiHold(player, now)) {
      finishYetiHoldAndCast(player, now);
      player._yetiBlockedUntilRelease = true;
      return;
    }
    if (
      fx.phase === 'hold' &&
      now - fx.holdStartMs >= YETI_SNOWBALL_HOLD_MS
    ) {
      fx.phase = 'snowball';
      fx.phaseStartMs = now;
    }
    if (!playerAbilityInputHeld()) {
      finishYetiHoldAndCast(player, now);
      player._yetiBlockedUntilRelease = false;
    }
    return;
  }

  if (
    playerAbilityInputHeld() &&
    !player._yetiBlockedUntilRelease &&
    !playerClimateBlocksHoldInput(player, nowMs) &&
    playerCanUseAbility() &&
    !abilityInputDelayBlocksAction(nowMs)
  ) {
    tryStartYetiHoldAbility();
  } else if (!playerAbilityInputHeld()) {
    player._yetiBlockedUntilRelease = false;
  }
}

function drawYetiFreezeFx(ctx, camera, player, nowMs, baseAlpha) {
  const fx = playerYetiFreezeWaveActiveFx(player);
  if (!fx) return false;
  const elapsed = nowMs - fx.startMs;
  const fade = yetiFreezeWaveFadeAlpha(elapsed);
  if (fade <= 0.001) return false;

  const center = player.getCenter();
  const sx = (center.x - camera.x) * camera.scale + ctx.canvas.width / 2;
  const sy = (center.y - camera.y) * camera.scale + ctx.canvas.height / 2;
  const fullR = ROAR_STYLE_RADIUS_TILES * TILE_SIZE * camera.scale;
  const expandT = Math.min(1, elapsed / ROAR_STYLE_EXTEND_MS);
  const eased = 1 - Math.pow(1 - expandT, 3);
  const radius = fullR * eased;

  ctx.save();
  ctx.globalAlpha = baseAlpha * fade * YETI_FREEZE_WAVE_ALPHA;
  ctx.fillStyle = YETI_FREEZE_WAVE_COLOR;
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const flake = AbilityImages.get(YETI_SNOWFLAKE_IMAGE);
  if (flake && flake.complete && flake.naturalWidth > 0 && radius > 4) {
    const flakeSize = Math.max(14, radius * 0.28);
    const flakeSx = sx;
    const flakeSy = sy - radius * YETI_SNOWFLAKE_RING_FRAC;
    ctx.save();
    ctx.globalAlpha = baseAlpha * fade;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(flake, flakeSx - flakeSize / 2, flakeSy - flakeSize / 2, flakeSize, flakeSize);
    ctx.restore();
  }
  return true;
}

function entityApplyRollSnowballFreeze(entity, nowMs, freezeMs) {
  if (!entity || entity._died || !(freezeMs > 0)) return false;
  const now = nowMs != null ? nowMs : performance.now();
  const until = now + freezeMs;
  const alreadyFrozen = entity._arcticFreezeUntilMs != null && now < entity._arcticFreezeUntilMs;
  if (!alreadyFrozen || entity._arcticFreezeAuraStartMs == null) entity._arcticFreezeAuraStartMs = now;
  entity._snowballFreezeUntilMs =
    entity._snowballFreezeUntilMs != null ? Math.max(entity._snowballFreezeUntilMs, until) : until;
  entity._arcticFreezeUntilMs =
    entity._arcticFreezeUntilMs != null ? Math.max(entity._arcticFreezeUntilMs, until) : until;
  if (typeof playerCancelDash === 'function' && entity._dashPeakSpeed > 0) playerCancelDash(entity);
  const moveMap = typeof game !== 'undefined' ? game.map : null;
  if (typeof entityEnforceCcMoveSpeedLimit === 'function') {
    entityEnforceCcMoveSpeedLimit(entity, moveMap, now);
  }
  if (!entity._isOceanSnail && typeof playerInterruptHoldAbilitiesForClimate === 'function') {
    playerInterruptHoldAbilitiesForClimate(entity, now);
  }
  return true;
}

function startMammothRollSnowballCooldown(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  player._abilityCooldownUntilMs = now + MAMMOTH_ROLL_SNOWBALL_COOLDOWN_MS;
  player._abilityCooldownTotalMs = MAMMOTH_ROLL_SNOWBALL_COOLDOWN_MS;
  player.abilityCooldown = MAMMOTH_ROLL_SNOWBALL_COOLDOWN_MS / 1000;
}

function spawnMammothRollSnowball(player, nowMs) {
  if (!player || player.animal !== 'mammoth') return false;
  playerInterruptLeftClickDash(player);
  const dir = playerAbilityForwardDir(player);
  const dirMag = Math.hypot(dir.x, dir.y) || 1;
  spawnRollSnowballFromPlayer(player, nowMs, dir.x / dirMag, dir.y / dirMag);
  return true;
}

function rollSnowballHitsEntity(ball, entity, nowMs) {
  if (!ball || !entity) return false;
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const entityR = entityContourRadiusWorld(entity, nowMs);
  const dist = Math.hypot(center.x - ball.x, center.y - ball.y);
  return dist <= rollSnowballRadiusWorld(ball) + entityR * 0.9;
}

function rollSnowballSlideAlongSolids(map, ball, oldX, oldY, targetX, targetY) {
  const r = rollSnowballRadiusWorld(ball);
  if (!map || typeof map.slideCircleAgainstHills !== 'function') {
    return { x: targetX, y: targetY };
  }
  const slid = map.slideCircleAgainstHills(oldX, oldY, targetX, targetY, r, null);
  if (Math.hypot(slid.x - oldX, slid.y - oldY) > 1e-4) {
    return { x: slid.x, y: slid.y };
  }
  const dx = targetX - oldX;
  const dy = targetY - oldY;
  const stepLen = Math.hypot(dx, dy);
  if (stepLen < 1e-6) return { x: oldX, y: oldY };
  const span = stepLen * 0.5 + r + 120;
  const mx = (oldX + targetX) * 0.5;
  const my = (oldY + targetY) * 0.5;
  const bodies =
    typeof map.collectHillBodiesNear === 'function'
      ? map.collectHillBodiesNear(mx, my, span, null)
      : null;
  if (!bodies || !bodies.length || typeof clipDisplacementAgainstBodies !== 'function') {
    return { x: slid.x, y: slid.y };
  }
  const tryClip = (cdx, cdy) => {
    const c = clipDisplacementAgainstBodies(oldX, oldY, cdx, cdy, r, bodies);
    return { x: oldX + c.dx, y: oldY + c.dy, m: Math.hypot(c.dx, c.dy) };
  };
  let best = tryClip(dx, dy);
  const ux = dx / stepLen;
  const uy = dy / stepLen;
  const px = -uy;
  const py = ux;
  const alts = [
    tryClip(px * stepLen, py * stepLen),
    tryClip(-px * stepLen, -py * stepLen),
    tryClip(ux * stepLen * 0.65 + px * stepLen * 0.75, uy * stepLen * 0.65 + py * stepLen * 0.75),
    tryClip(ux * stepLen * 0.65 - px * stepLen * 0.75, uy * stepLen * 0.65 - py * stepLen * 0.75)
  ];
  for (let ai = 0; ai < alts.length; ai++) {
    if (alts[ai].m > best.m) best = alts[ai];
  }
  if (best.m > 1e-4) return { x: best.x, y: best.y };
  let pushX = 0;
  let pushY = 0;
  for (let bi = 0; bi < bodies.length; bi++) {
    const b = bodies[bi];
    const bx = oldX - b.x;
    const by = oldY - b.y;
    const d = Math.hypot(bx, by);
    const minSep = b.r + r + 0.2;
    if (d >= minSep - 1e-6) continue;
    const pen = minSep - Math.max(d, 1e-6);
    const nx = d < 1e-6 ? 1 : bx / d;
    const ny = d < 1e-6 ? 0 : by / d;
    pushX += nx * pen;
    pushY += ny * pen;
  }
  if (Math.hypot(pushX, pushY) > 1e-4) {
    const eased = map.slideCircleAgainstHills(oldX, oldY, oldX + pushX, oldY + pushY, r, null);
    if (Math.hypot(eased.x - oldX, eased.y - oldY) > 1e-4) return { x: eased.x, y: eased.y };
    const pushed = tryClip(pushX, pushY);
    if (pushed.m > 1e-4) return { x: pushed.x, y: pushed.y };
  }
  return { x: slid.x, y: slid.y };
}

function rollSnowballHitTarget(ball, target, nowMs) {
  if (!ball || !target || ball.hitEntities.has(target)) return false;
  if (!rollSnowballHitsEntity(ball, target, nowMs)) return false;
  ball.hitEntities.add(target);
  entityApplyRollSnowballFreeze(target, nowMs, ARCTIC_FREEZE_DURATION_MS);
  if (target._isOceanSnail && typeof snailTakeDamage === 'function' && target.maxHealth > 0) {
    snailTakeDamage(target, target.maxHealth * SNOWBALL_HIT_DAMAGE_FRAC, nowMs, ball.owner);
  } else {
    entityApplyMaxHealthFractionDamage(target, SNOWBALL_HIT_DAMAGE_FRAC, nowMs, ball.owner);
  }
  return true;
}

function updateRollSnowballs(dt, nowMs) {
  const list = game.rollSnowballs;
  if (!list || !list.length) return;
  const map = game.map;
  const now = nowMs != null ? nowMs : performance.now();
  const step = dt > 0 ? dt : 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const ball = list[i];
    const age = now - ball.startMs;
    if (age >= MAMMOTH_ROLL_SNOWBALL_LIFETIME_MS) {
      list.splice(i, 1);
      continue;
    }
    const oldX = ball.x;
    const oldY = ball.y;
    const cruise =
      ball.speed != null && ball.speed > 0
        ? ball.speed
        : Math.hypot(ball.vx, ball.vy);
    const dirX =
      ball.dirX != null
        ? ball.dirX
        : cruise > 0
          ? ball.vx / cruise
          : 0;
    const dirY =
      ball.dirY != null
        ? ball.dirY
        : cruise > 0
          ? ball.vy / cruise
          : 0;
    const carryVx = ball._carryVx || 0;
    const carryVy = ball._carryVy || 0;
    const targetX = oldX + dirX * cruise * step + carryVx * step;
    const targetY = oldY + dirY * cruise * step + carryVy * step;
    if (map) {
      const pos = rollSnowballSlideAlongSolids(map, ball, oldX, oldY, targetX, targetY);
      ball.x = pos.x;
      ball.y = pos.y;
    } else {
      ball.x = targetX;
      ball.y = targetY;
    }
    ball.vx = dirX * cruise + carryVx;
    ball.vy = dirY * cruise + carryVy;
    const move = Math.hypot(ball.x - oldX, ball.y - oldY);
    ball.distRolled = (ball.distRolled || 0) + move;
    ball.radiusWorld = rollSnowballRadiusWorld(ball);
    let absorbed = false;
    forEachHowlCollisionTarget(ball.owner, function (target) {
      if (absorbed) return;
      if (rollSnowballHitTarget(ball, target, now)) absorbed = true;
    });
    if (absorbed) {
      list.splice(i, 1);
    }
  }
}

function drawRollSnowballs(ctx, camera, nowMs) {
  const list = game.rollSnowballs;
  if (!list || !list.length) return;
  let img = typeof FoodImages !== 'undefined' ? FoodImages._imgs.snowball : null;
  if (!img && typeof FoodImages !== 'undefined') {
    FoodImages.request('snowball');
    img = FoodImages._imgs.snowball;
  }
  for (let i = 0; i < list.length; i++) {
    const ball = list[i];
    const rWorld = rollSnowballRadiusWorld(ball);
    const d = rWorld * 2;
    const sx = (ball.x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (ball.y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const drawD = d * camera.scale;
    ctx.save();
    ctx.translate(sx, sy);
    if (img) {
      ctx.drawImage(img, -drawD / 2, -drawD / 2, drawD, drawD);
    } else {
      ctx.fillStyle = '#f4f8fc';
      ctx.beginPath();
      ctx.arc(0, 0, drawD / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawHowls(ctx, camera, nowMs, baseAlpha) {
  const list = game.howls;
  if (!list || !list.length) return;
  const alphaMult = baseAlpha != null ? baseAlpha : 1;
  for (let i = 0; i < list.length; i++) {
    const howl = list[i];
    if (howl.alpha <= 0.001) continue;
    const sx = (howl.cx - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (howl.cy - camera.y) * camera.scale + ctx.canvas.height / 2;
    const radius = howl.radiusWorld * camera.scale;
    ctx.save();
    ctx.globalAlpha = alphaMult * howl.alpha * WOLF_HOWL_CIRCLE_ALPHA;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(sx, sy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function playerUsesPuncherAbilityFx(fxType) {
  return !!(fxType && PUNCHER_FX_TYPES[fxType]);
}

function kickAbilityExtendEased(elapsed) {
  const extendT = Math.min(1, Math.max(0, elapsed / DONKEY_KICK_EXTEND_MS));
  return 1 - Math.pow(1 - extendT, 3);
}

function puncherPlayerFrame(player, ts) {
  const ang = player._kickLockAngle != null ? player._kickLockAngle : player.angle;
  const dirX = Math.cos(ang + Math.PI / 2);
  const dirY = Math.sin(ang + Math.PI / 2);
  const rightX = dirY;
  const rightY = -dirX;
  const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = getPlayerEffectiveVisualTileScale(player);
  const innerR = foodPlayerBodyRadiusWorld(player, ts);
  const outerR = foodPlayerContourRadiusWorld(player, ts);
  const scaleWorld = (visualTiles * ts) / imgH;
  return {
    cx: player.x,
    cy: player.y,
    dirX,
    dirY,
    rightX,
    rightY,
    innerR,
    outerR,
    scaleWorld
  };
}

function puncherLocalToWorld(frame, lx, ly) {
  return {
    x: frame.cx + frame.rightX * lx + frame.dirX * ly,
    y: frame.cy + frame.rightY * lx + frame.dirY * ly
  };
}

function puncherZebraLegLocals(frame, legIndex, eased) {
  const leg = ZEBRA_KICK_LEGS[legIndex];
  if (!leg) return null;
  const img = AbilityImages.get('zebra_ability');
  const kickScale = frame.scaleWorld * ZEBRA_KICK_IMAGE_SCALE;
  const ah = ((img && (img.naturalHeight || img.height)) || 123) * kickScale;
  const attachDist = frame.innerR * (1 - ZEBRA_KICK_ANCHOR_INSET);
  const endCy = -(ah / 2 + frame.innerR * (DONKEY_KICK_END_INSET + ZEBRA_KICK_STOP_EXTEND));
  const cy = endCy * eased;
  const anchorRad = (leg.anchorDeg * Math.PI) / 180;
  const dirX = Math.sin(anchorRad);
  const dirY = -Math.cos(anchorRad);
  const anchorX = dirX * attachDist;
  const anchorY = dirY * attachDist;
  const rotRad = (leg.rotateDeg * Math.PI) / 180;
  const footX = anchorX - cy * Math.sin(rotRad);
  const footY = anchorY + cy * Math.cos(rotRad);
  const dimR = frame.outerR * ZEBRA_KICK_CIRCLE_RADIUS_MULT;
  return { anchorX, anchorY, footX, footY, r: dimR };
}

function puncherActiveColliders(player, elapsed, ts) {
  if (!player || elapsed < 0 || elapsed >= DONKEY_KICK_EXTEND_MS) return [];
  const fx = player._abilityFx;
  if (!fx || !playerUsesPuncherAbilityFx(fx.type)) return [];
  const eased = kickAbilityExtendEased(elapsed);
  const frame = puncherPlayerFrame(player, ts);
  const colliders = [];

  if (fx.type === 'donkey_kick' || fx.type === 'blue_whale_tail_slap') {
    const dimR =
      fx.type === 'donkey_kick'
        ? frame.outerR
        : frame.outerR * ABILITY_AOE_CIRCLE_RADIUS_MULT;
    const originLy = 0;
    const endLy = -(frame.outerR + dimR);
    const ly = originLy + (endLy - originLy) * eased;
    const w = puncherLocalToWorld(frame, 0, ly);
    colliders.push({
      cx: w.x,
      cy: w.y,
      r: dimR,
      originCx: frame.cx,
      originCy: frame.cy,
      endCx: puncherLocalToWorld(frame, 0, endLy).x,
      endCy: puncherLocalToWorld(frame, 0, endLy).y,
      progress: eased,
      legIndex: null
    });
    return colliders;
  }

  if (fx.type === 'zebra_kick') {
    for (let i = 0; i < ZEBRA_KICK_LEGS.length; i++) {
      const legAt0 = puncherZebraLegLocals(frame, i, 0);
      const legAt1 = puncherZebraLegLocals(frame, i, 1);
      if (!legAt0 || !legAt1) continue;
      const ax = legAt0.anchorX + (legAt1.footX - legAt0.anchorX) * eased;
      const ay = legAt0.anchorY + (legAt1.footY - legAt0.anchorY) * eased;
      const w = puncherLocalToWorld(frame, ax, ay);
      const o = puncherLocalToWorld(frame, legAt0.anchorX, legAt0.anchorY);
      const e = puncherLocalToWorld(frame, legAt1.footX, legAt1.footY);
      colliders.push({
        cx: w.x,
        cy: w.y,
        r: legAt1.r,
        originCx: o.x,
        originCy: o.y,
        endCx: e.x,
        endCy: e.y,
        progress: eased,
        legIndex: i
      });
    }
    return colliders;
  }

  if (fx.type === 'elephant_trunk_swing') {
    const dimR = frame.outerR * ABILITY_AOE_CIRCLE_RADIUS_MULT;
    const attachDist = frame.innerR * (1 - ELEPHANT_TRUNK_ANCHOR_INSET);
    const endLy = attachDist + dimR;
    const originLy = attachDist;
    const ly = originLy + (endLy - originLy) * eased;
    const w = puncherLocalToWorld(frame, 0, ly);
    const zone = elephantTrunkFeastZoneFromFrame(frame, elapsed);
    if (!zone) return colliders;
    colliders.push({
      cx: zone.cx,
      cy: zone.cy,
      r: zone.r,
      half: true,
      dirX: zone.dirX,
      dirY: zone.dirY,
      originCx: zone.cx,
      originCy: zone.cy,
      endCx: zone.endCx,
      endCy: zone.endCy,
      progress: eased,
      legIndex: null
    });
  }
  return colliders;
}

function puncherKnockTilesForProgress(progress) {
  const t = Math.max(0, Math.min(1, progress));
  return PUNCHER_KNOCK_MAX_TILES + (PUNCHER_KNOCK_MIN_TILES - PUNCHER_KNOCK_MAX_TILES) * t;
}

function punchCircleHitsEntity(circle, entity, nowMs) {
  if (!circle || !entity) return false;
  const center =
    typeof entity.getCenter === 'function' ? entity.getCenter() : { x: entity.x, y: entity.y };
  const dx = center.x - circle.cx;
  const dy = center.y - circle.cy;
  const er = entityContourRadiusWorld(entity, nowMs);
  if (circle.half && circle.dirX != null && circle.dirY != null) {
    if (dx * circle.dirX + dy * circle.dirY < -er * 0.15) return false;
  }
  const dist = Math.hypot(dx, dy);
  return dist <= circle.r + er * 0.9;
}

function entityApplyFlatAbilityDamage(entity, amount, nowMs, attacker, opts) {
  if (!entity || entity._died || !(amount > 0)) return 0;
  const now = nowMs != null ? nowMs : performance.now();
  if (entity._isOceanSnail && typeof snailTakeDamage === 'function') {
    snailTakeDamage(entity, amount, now, attacker);
    return amount;
  }
  if (entity.health == null) {
    if (entity.maxHealth != null) entity.health = entity.maxHealth;
    else return 0;
  }
  if (entityUsesSmoothHealthDrain(entity)) {
    const abilityKill = opts && opts.ability != null ? !!opts.ability : !!attacker;
    return entityStartSmoothHealthDrain(entity, amount, now, { killer: attacker, ability: abilityKill });
  }
  const prev = entity.health;
  entity.health = Math.max(0, prev - amount);
  const lost = prev - entity.health;
  if (lost <= 1e-4) return 0;
  startEntityDamageFlash(entity, now);
  if (entity === game.player) {
    const refMax = entityMaxHealthForAbilityDamage(entity);
    const ch = ensurePlayerHealthHud(entity);
    const barMax = entity.maxHealth > 0 ? entity.maxHealth : refMax;
    const ratio = barMax > 0 ? Math.max(0, Math.min(1, entity.health / barMax)) : 0;
    ch.target = ratio;
    ch.value = ratio;
    ch.from = ratio;
    ch.startMs = now;
    ch._animMs = 0;
    ch._lockTargetUntilMs = null;
    entity._healthBarShown = true;
    entity._lastHealthDamageMs = now;
    playerNotifyHealthDamage(entity, lost);
  }
  return lost;
}

function puncherKnockDirFromCircle(circle) {
  const dx = circle.cx - circle.originCx;
  const dy = circle.cy - circle.originCy;
  const d = Math.hypot(dx, dy);
  if (d > 1e-6) return { nx: dx / d, ny: dy / d };
  const edx = circle.endCx - circle.originCx;
  const edy = circle.endCy - circle.originCy;
  const ed = Math.hypot(edx, edy);
  if (ed > 1e-6) return { nx: edx / ed, ny: edy / ed };
  return null;
}

function puncherDamageForHit(fxType, legsMask) {
  if (fxType === 'zebra_kick') {
    const n = (legsMask & 1 ? 1 : 0) + (legsMask & 2 ? 1 : 0);
    return n >= 2 ? PUNCHER_DAMAGE.zebra_kick_both : PUNCHER_DAMAGE.zebra_kick_per_leg;
  }
  return PUNCHER_DAMAGE[fxType] || 0;
}

function puncherTryHitTarget(attacker, target, circle, fx, nowMs) {
  if (!attacker || !target || !circle || !fx || target === attacker || target._died) return;
  if (!punchCircleHitsEntity(circle, target, nowMs)) return;
  if (!fx._punchColliderHits) fx._punchColliderHits = new Map();
  let legMask = fx._punchColliderHits.get(target) || 0;
  const legBit = circle.legIndex != null ? 1 << circle.legIndex : 1;
  if (circle.legIndex != null) {
    if (legMask & legBit) return;
    legMask |= legBit;
  } else if (legMask & 1) {
    return;
  } else {
    legMask = 1;
  }
  if (entityImmuneToStunFreezeCcAbilities(target, nowMs)) return;
  if (!entityStartStun(target, nowMs, { fromCcAbility: true })) return;

  const prevMask = fx._punchColliderHits.get(target) || 0;
  const combinedMask = circle.legIndex != null ? prevMask | legBit : 1;
  fx._punchColliderHits.set(target, combinedMask);

  let damage = 0;
  if (fx.type === 'zebra_kick') {
    const prevCount = (prevMask & 1 ? 1 : 0) + (prevMask & 2 ? 1 : 0);
    const newCount = (combinedMask & 1 ? 1 : 0) + (combinedMask & 2 ? 1 : 0);
    if (newCount >= 2 && prevCount < 2) {
      damage = PUNCHER_DAMAGE.zebra_kick_both - PUNCHER_DAMAGE.zebra_kick_per_leg;
    } else if (newCount === 1 && prevCount === 0) {
      damage = PUNCHER_DAMAGE.zebra_kick_per_leg;
    } else {
      return;
    }
  } else {
    damage = puncherDamageForHit(fx.type, 0);
  }
  if (damage > 0) entityApplyFlatAbilityDamage(target, damage, nowMs, attacker);

  let knockMult = 1;
  if (fx.type === 'zebra_kick') {
    const prevCountKnock = (prevMask & 1 ? 1 : 0) + (prevMask & 2 ? 1 : 0);
    const newCountKnock = (combinedMask & 1 ? 1 : 0) + (combinedMask & 2 ? 1 : 0);
    if (newCountKnock === 1 && prevCountKnock === 0) knockMult = 1;
    else if (newCountKnock >= 2 && prevCountKnock < 2) {
      knockMult = prevCountKnock === 0 ? 2 : 1;
    } else {
      knockMult = 0;
    }
  }
  if (knockMult <= 0) return;
  const knockTiles = puncherKnockTilesForProgress(circle.progress) * knockMult;
  const dir = puncherKnockDirFromCircle(circle);
  if (dir && knockTiles > 0) {
    entityApplyAbilityKnockback(target, dir.nx, dir.ny, {
      mode: 'ram',
      travelTiles: knockTiles,
      knockMult: 1
    });
  }
}

function forEachPuncherCollisionTarget(attacker, fn) {
  forEachHowlCollisionTarget(attacker, fn);
}

function updatePuncherHitsForAttacker(attacker, nowMs, ts) {
  const fx = attacker && attacker._abilityFx;
  if (!fx || !playerUsesPuncherAbilityFx(fx.type)) return;
  const now = nowMs != null ? nowMs : performance.now();
  const elapsed = now - fx.startMs;
  const circles = puncherActiveColliders(attacker, elapsed, ts);
  if (!circles.length) return;
  for (let ci = 0; ci < circles.length; ci++) {
    const circle = circles[ci];
    forEachPuncherCollisionTarget(attacker, function (target) {
      puncherTryHitTarget(attacker, target, circle, fx, now);
    });
  }
}

function updatePuncherAbilityHits(nowMs) {
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  if (game.player) updatePuncherHitsForAttacker(game.player, nowMs, ts);
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let i = 0; i < world.length; i++) {
      updatePuncherHitsForAttacker(world[i], nowMs, ts);
    }
  }
}

function updatePuncherAbilityState(nowMs) {
  updatePuncherAbilityHits(nowMs);
  updateScratcherAbilityHits(nowMs);
}

function playerUsesScratcherAbility(animal) {
  return animal === 'bear' || animal === 'polar_bear' || animal === 'sabertooth_tiger';
}

function loadScratcherAbilityImages(animal) {
  AbilityImages.load('bear_ability');
  if (animal === 'sabertooth_tiger') {
    AbilityImages.load(SABERTOOTH_CLAW_RIGHT_ABILITY);
  }
}

function scratcherClawImageScreenSize(img, scaleWorld, cameraScale) {
  const clawScale = scaleWorld * BEAR_CLAW_IMAGE_SCALE;
  const w = ((img && (img.naturalWidth || img.width)) || 148) * clawScale * cameraScale;
  const h = ((img && (img.naturalHeight || img.height)) || 132) * clawScale * cameraScale;
  return { w, h };
}

function entityFeatureTier(entity) {
  if (!entity) return 1;
  if (entity.animal && typeof getAnimalConfigTier === 'function') {
    return getAnimalConfigTier(entity.animal);
  }
  if (typeof entity.getTier === 'function') return entity.getTier();
  return 1;
}

function entityAbilityTargetIsPrey(attacker, target) {
  if (!attacker || !target) return false;
  return entityFeatureTier(target) < entityFeatureTier(attacker);
}

/** Lowest prey tier this attacker can eat. Tiers below that are too small to consume. */
function predatorMinEdibleTier(attackerTier) {
  const tier = attackerTier != null ? attackerTier : 1;
  if (tier >= 16) return 7;
  if (tier >= 14) return 6;
  if (tier >= 12) return 5;
  if (tier >= 10) return 4;
  if (tier >= 9) return 3;
  if (tier >= 7) return 2;
  return 1;
}

function entityCanConsumePrey(attacker, target) {
  if (!attacker || !target || target._died || attacker === target) return false;
  const attackerTier =
    typeof foodPlayerFeatureTier === 'function'
      ? foodPlayerFeatureTier(attacker)
      : entityFeatureTier(attacker);
  const targetTier =
    typeof foodPlayerFeatureTier === 'function'
      ? foodPlayerFeatureTier(target)
      : entityFeatureTier(target);
  if (!(targetTier < attackerTier)) return false;
  return targetTier >= predatorMinEdibleTier(attackerTier);
}

/** Client-only contour for other animals the local player can / cannot prey on. */
function viewerClientContourColorForEntity(viewer, subject) {
  if (!viewer || !subject || viewer === subject || subject._died) return null;
  if (typeof foodPlayerFeatureTier !== 'function') return null;
  const viewerTier = foodPlayerFeatureTier(viewer);
  const subjectTier = foodPlayerFeatureTier(subject);
  if (subjectTier > viewerTier) return CLIENT_PREDATOR_TARGET_CONTOUR;
  if (entityCanConsumePrey(viewer, subject)) return CLIENT_EDIBLE_TARGET_CONTOUR;
  return null;
}

function preyTierXpSpan(tier) {
  const idx = Math.max(0, Math.min(TIERS.length - 1, tier - 1));
  const tierMin = TIERS[idx].min;
  const tierTop =
    tier < TIERS.length ? TIERS[tier].min - 1 : TIERS[idx].max != null ? TIERS[idx].max : tierMin;
  return { tierMin, tierTop, span: Math.max(1, tierTop - tierMin) };
}

function preyBiteXpStealAmount(prey) {
  if (!prey) return 0;
  const tier =
    typeof foodPlayerFeatureTier === 'function'
      ? foodPlayerFeatureTier(prey)
      : typeof getTier === 'function'
        ? getTier(prey.xp || 0)
        : 1;
  if (tier >= 14) return PREY_BITE_XP_HIGH_TIER_FIXED;
  const row = PREY_BITE_XP_TIER_RANGES[tier];
  if (!row) return 0;
  const xp = prey.xp != null ? prey.xp : 0;
  const spanInfo = preyTierXpSpan(tier);
  const t = Math.max(0, Math.min(1, (xp - spanInfo.tierMin) / spanInfo.span));
  return row.min + (row.max - row.min) * t;
}

function preyBiteTransferXp(prey, attacker) {
  if (!prey || !attacker) return 0;
  const steal = Math.floor(preyBiteXpStealAmount(prey));
  if (!(steal > 0)) return 0;
  const tier =
    typeof foodPlayerFeatureTier === 'function'
      ? foodPlayerFeatureTier(prey)
      : typeof getTier === 'function'
        ? getTier(prey.xp || 0)
        : 1;
  const tierMin = TIERS[Math.max(0, tier - 1)].min;
  const available = Math.max(0, (prey.xp || 0) - tierMin);
  const applied = Math.min(steal, available);
  if (!(applied > 0)) return 0;
  prey.xp -= applied;
  if (typeof prey.updateFromAnimal === 'function') prey.updateFromAnimal();
  if (typeof grantPlayerXp === 'function') grantPlayerXp(attacker, applied);
  else if (typeof applyPlayerXp === 'function') applyPlayerXp(attacker, attacker.xp + applied);
  return applied;
}

function playerPreyMouthBiteDamageChunk(target) {
  if (!target || !(target.maxHealth > 0)) return 0;
  const pending = target._smoothDamageRemaining || 0;
  const hpLeft = Math.max(0, target.health - pending);
  return Math.min(hpLeft, target.maxHealth * MOUTH_BITE_MAX_HEALTH_FRAC);
}

function playerPreyBeginEatPull(target, player, nowMs, opts) {
  if (!target || target._eatPull || target._died) return;
  const now = nowMs != null ? nowMs : performance.now();
  const ability = !!(opts && opts.ability);
  target._eatPull = true;
  target._eatPullStartMs = now;
  target._eatPullFromX = target.x;
  target._eatPullFromY = target.y;
  target._eatPullPlayer = player;
  target._consumePullMs = ability
    ? ABILITY_KILL_CONSUME_MS
    : typeof foodMouthPullFlightMs === 'function'
      ? foodMouthPullFlightMs()
      : 320;
  target.health = 0;
  target._smoothDamageRemaining = 0;
  target._smoothDamageRate = 0;
  target._healthBarShown = false;
  target._healthBarAlpha = 0;
  target.vx = 0;
  target.vy = 0;
  target.iceVx = 0;
  target.iceVy = 0;
  target.currentMoveSpeed = 0;
}

function playerPreyEatPullVisualScale(target, nowMs) {
  if (!target || !target._eatPull) return 1;
  if (typeof entityConsumePullVisualScaleOf === 'function') {
    return entityConsumePullVisualScaleOf(target, nowMs);
  }
  return 1;
}

function playerPreyFinishConsume(target, player) {
  if (!target || target._died) return;
  target._eatPull = false;
  target._eatPullPlayer = null;
  if (target._standStillSpawn) {
    worldSpawnHandleDeath(target);
    return;
  }
  if (target === game.player) {
    die();
    return;
  }
  target._died = true;
  target.health = 0;
}

function updatePlayerPreyEatPulls(nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  const pullOne = function (ent) {
    if (!ent || !ent._eatPull) return;
    const player = ent._eatPullPlayer;
    if (!player || player._died) {
      ent._eatPull = false;
      return;
    }
    const t =
      typeof entityStepConsumePull === 'function' ? entityStepConsumePull(ent, player, now) : 1;
    if (t >= 1) playerPreyFinishConsume(ent, player);
  };
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let i = 0; i < world.length; i++) pullOne(world[i]);
  }
  const players = game.players;
  if (players && players.length) {
    for (let j = 0; j < players.length; j++) pullOne(players[j]);
  }
  if (game.player) pullOne(game.player);
}

function playerPreyApplyMouthBiteDamage(target, attacker, nowMs, opts) {
  if (!target || target._died || target._eatPull) return false;
  const now = nowMs != null ? nowMs : performance.now();
  const useCooldown = !(opts && opts.ignoreBiteCooldown);
  if (
    useCooldown &&
    typeof destructibleObstacleHitOnCooldown === 'function' &&
    destructibleObstacleHitOnCooldown(target, now)
  ) {
    return false;
  }
  if (!(target.maxHealth > 0) && typeof getPlayerMaxHealthTarget === 'function') {
    target.maxHealth = getPlayerMaxHealthTarget(target);
  }
  if (target.health == null) target.health = target.maxHealth;
  if (!(target.health > 0)) {
    if (!target._eatPull && attacker) playerPreyBeginEatPull(target, attacker, now);
    return false;
  }
  const chunk = playerPreyMouthBiteDamageChunk(target);
  if (!(chunk > 0)) return false;
  target._lastHitPlayer = attacker;
  entityApplyFlatAbilityDamage(target, chunk, now, attacker, { ability: false });
  if (!(opts && opts.skipXpTransfer) && attacker) preyBiteTransferXp(target, attacker);
  if (useCooldown && typeof destructibleObstacleMarkHitCooldown === 'function') {
    destructibleObstacleMarkHitCooldown(target, now);
  }
  return true;
}

function playerAnimalCanMouthBite(attacker, target) {
  return entityCanConsumePrey(attacker, target);
}

function entityPlayerMouthBiteTryHit(target, attacker, nowMs) {
  if (!playerAnimalCanMouthBite(attacker, target)) return false;
  if (
    typeof playerContourMouthBiteContact === 'function' &&
    !playerContourMouthBiteContact(attacker, target.x, target.y)
  ) {
    return false;
  }
  return playerPreyApplyMouthBiteDamage(target, attacker, nowMs);
}

function playerAnimalCollisionEntities(exclude) {
  const out = [];
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let i = 0; i < world.length; i++) {
      const ent = world[i];
      if (!ent || ent === exclude || ent._died || !ent._standStillSpawn) continue;
      out.push(ent);
    }
  }
  const players = game.players;
  if (players && players.length) {
    for (let j = 0; j < players.length; j++) {
      const p = players[j];
      if (!p || p === exclude || p._died) continue;
      out.push(p);
    }
  }
  return out;
}

function playerAnimalEntityCollisionRadius(ent, ts) {
  if (typeof foodPlayerContourRadiusWorld === 'function') {
    return foodPlayerContourRadiusWorld(ent, ts);
  }
  return ent.size || ts || TILE_SIZE;
}

function scratcherPlayerFrame(player, ts) {
  const ang = player._kickLockAngle != null ? player._kickLockAngle : player.angle;
  const dirX = Math.cos(ang + Math.PI / 2);
  const dirY = Math.sin(ang + Math.PI / 2);
  const rightX = dirY;
  const rightY = -dirX;
  const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
  const visualTiles = getPlayerEffectiveVisualTileScale(player);
  const innerR = foodPlayerBodyRadiusWorld(player, ts);
  const outerR = foodPlayerContourRadiusWorld(player, ts);
  const scaleWorld = (visualTiles * ts) / imgH;
  return {
    cx: player.x,
    cy: player.y,
    dirX,
    dirY,
    rightX,
    rightY,
    innerR,
    outerR,
    scaleWorld,
    ang
  };
}

function scratcherLocalToWorld(frame, lx, ly) {
  return {
    x: frame.cx + frame.rightX * lx + frame.dirX * ly,
    y: frame.cy + frame.rightY * lx + frame.dirY * ly
  };
}

function scratcherClawLayout(innerRadius, scaleWorld, animal) {
  const img = AbilityImages.get('bear_ability');
  const clawScale = scaleWorld * BEAR_CLAW_IMAGE_SCALE;
  const aw = ((img && (img.naturalWidth || img.width)) || 148) * clawScale;
  const ah = ((img && (img.naturalHeight || img.height)) || 132) * clawScale;
  const gap = innerRadius * BEAR_CLAW_BODY_GAP_FRAC;
  const singleR = Math.max(aw, ah) * 0.5 * BEAR_CLAW_COLLIDER_RADIUS_MULT;
  const originLy = innerRadius + gap;
  const endLy = innerRadius + gap + ah / 2;
  const isSabertooth = animal === 'sabertooth_tiger';
  const lateral = isSabertooth ? aw * SABERTOOTH_SCRATCH_LATERAL_MULT : 0;
  const colliderR = isSabertooth ? singleR + lateral : singleR;
  return { aw, ah, originLy, endLy, colliderR, singleR, lateral, isSabertooth };
}

function scratcherClawProgress(elapsed, forFoodCircle) {
  if (elapsed < 0) return null;
  if (elapsed < DONKEY_KICK_EXTEND_MS) return kickAbilityExtendEased(elapsed);
  if (forFoodCircle && bearClawSlashAlpha(elapsed) > 0.001) return 1;
  return null;
}

function scratcherClawCircle(player, elapsed, ts, forFoodCircle) {
  const fx = player && player._abilityFx;
  if (!fx || fx.type !== SCRATCHER_FX_TYPE) return null;
  const progress = scratcherClawProgress(elapsed, forFoodCircle);
  if (progress == null) return null;
  const frame = scratcherPlayerFrame(player, ts);
  const layout = scratcherClawLayout(frame.innerR, frame.scaleWorld, player.animal);
  const ly = layout.originLy + (layout.endLy - layout.originLy) * progress;
  const w = scratcherLocalToWorld(frame, 0, ly);
  const o = scratcherLocalToWorld(frame, 0, layout.originLy);
  const e = scratcherLocalToWorld(frame, 0, layout.endLy);
  return {
    cx: w.x,
    cy: w.y,
    r: layout.colliderR,
    originCx: o.x,
    originCy: o.y,
    endCx: e.x,
    endCy: e.y,
    progress,
    frame,
    layout
  };
}

function scratcherKnockTilesForProgress(progress) {
  const t = Math.max(0, Math.min(1, progress));
  return (
    SCRATCHER_KNOCK_MAX_TILES + (SCRATCHER_KNOCK_MIN_TILES - SCRATCHER_KNOCK_MAX_TILES) * t
  );
}

function scratcherTryHitTarget(attacker, target, circle, fx, nowMs) {
  if (!attacker || !target || !circle || !fx || target === attacker || target._died) return;
  if (!entityAbilityTargetIsPrey(attacker, target)) return;
  if (!punchCircleHitsEntity(circle, target, nowMs)) return;
  if (!fx._scratcherHits) fx._scratcherHits = new Map();
  if (fx._scratcherHits.get(target)) return;
  if (entityImmuneToStunFreezeCcAbilities(target, nowMs)) return;
  if (!entityStartStun(target, nowMs, { fromCcAbility: true })) return;
  fx._scratcherHits.set(target, true);
  const damage = SCRATCHER_DAMAGE[attacker.animal] || 0;
  if (damage > 0) entityApplyFlatAbilityDamage(target, damage, nowMs, attacker);
  const knockTiles = scratcherKnockTilesForProgress(circle.progress);
  const dir = puncherKnockDirFromCircle(circle);
  if (dir && knockTiles > 0) {
    entityApplyAbilityKnockback(target, dir.nx, dir.ny, {
      mode: 'ram',
      travelTiles: knockTiles,
      knockMult: 1
    });
  }
}

function updateScratcherHitsForAttacker(attacker, nowMs, ts) {
  const fx = attacker && attacker._abilityFx;
  if (!fx || fx.type !== SCRATCHER_FX_TYPE) return;
  const elapsed = nowMs - fx.startMs;
  if (elapsed < 0 || elapsed >= DONKEY_KICK_EXTEND_MS) return;
  const circle = scratcherClawCircle(attacker, elapsed, ts, false);
  if (!circle) return;
  forEachPuncherCollisionTarget(attacker, function (target) {
    scratcherTryHitTarget(attacker, target, circle, fx, nowMs);
  });
}

function updateScratcherAbilityHits(nowMs) {
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  if (game.player) updateScratcherHitsForAttacker(game.player, nowMs, ts);
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let i = 0; i < world.length; i++) {
      updateScratcherHitsForAttacker(world[i], nowMs, ts);
    }
  }
}

function startKickAbility(player, now, fxType) {
  playerInterruptLeftClickDash(player);
  player._kickStopFromSpeed = Math.max(
    player.currentMoveSpeed || 0,
    Math.hypot(player.vx || 0, player.vy || 0),
    Math.hypot(player.iceVx || 0, player.iceVy || 0)
  );
  player._kickLockAngle = player.angle;
  player._dashPeakSpeed = 0;
  player._dashElapsed = 0;
  player._dashMoveBlend = 0;
  player._dashWaterRemaining = 0;
  player._abilityFx = { type: fxType, startMs: now, _punchColliderHits: new Map() };
  player.abilityActive = true;
}

function startDigHoleAbility(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  const behind = digHoleWorldPointBehindPlayer(player);
  let holePreview = null;
  if (game.map && typeof game.map.buildPlayerDugHolePreview === 'function') {
    holePreview = game.map.buildPlayerDugHolePreview(behind.x, behind.y);
  }
  if (!holePreview) return;
  startKickAbility(player, now, 'dig_hole');
  player._abilityFx.holePreview = holePreview;
  player._abilityFx.holeSpawned = false;
}

function finishDigHoleAbility(player, nowMs) {
  if (!player || !player._abilityFx || player._abilityFx.type !== 'dig_hole') return;
  startDigHoleAbilityCooldown(player, nowMs);
  player._abilityFx = null;
  player.abilityActive = false;
  player._kickStopFromSpeed = null;
  player._kickLockAngle = null;
  playerTryFinishRmbAbilityForDive();
}

function updateDigHoleAbilityState(nowMs) {
  const player = game.player;
  const fx = player && player._abilityFx;
  if (!fx || fx.type !== 'dig_hole') return;
  const now = nowMs != null ? nowMs : performance.now();
  const elapsed = now - fx.startMs;
  if (!fx.holeSpawned && elapsed >= DIG_HOLE_ANIM_MS) {
    fx.holeSpawned = true;
    if (game.map && fx.holePreview && typeof game.map.pushPlayerDugHole === 'function') {
      game.map.pushPlayerDugHole(fx.holePreview);
    }
  }
  if (kickAbilityFadeAlpha(elapsed) <= 0.001) finishDigHoleAbility(player, now);
}

function digHoleAbilityAnimScale(elapsedMs) {
  const extendT = Math.min(1, elapsedMs / DIG_HOLE_ANIM_MS);
  return 1 - Math.pow(1 - extendT, 3);
}

function drawDigHoleAbilityWorldFx(ctx, camera, fx, nowMs, baseAlpha) {
  if (!fx || fx.holeSpawned) return false;
  const preview = fx.holePreview;
  if (!preview || !preview.circles || !preview.circles.length) return false;
  const elapsed = nowMs - fx.startMs;
  if (elapsed >= DIG_HOLE_ANIM_MS) return false;
  const scale = digHoleAbilityAnimScale(elapsed);
  if (scale <= 0.001) return true;
  const cx = preview.x;
  const cy = preview.y;
  const scaleCam = camera.scale;
  const screenW = ctx.canvas.width;
  const screenH = ctx.canvas.height;
  const camX = camera.x;
  const camY = camera.y;
  const holeScreenX = (cx - camX) * scaleCam + screenW / 2;
  const holeScreenY = (cy - camY) * scaleCam + screenH / 2;
  const clipR = Math.max(0.5, preview.r * scale * scaleCam);
  const circles = preview.circles;
  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.beginPath();
  ctx.arc(holeScreenX, holeScreenY, clipR, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const sx = (c.x - camX) * scaleCam + screenW / 2;
    const sy = (c.y - camY) * scaleCam + screenH / 2;
    const r = Math.max(0.5, c.r * scaleCam);
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = c.color;
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.beginPath();
  ctx.arc(holeScreenX, holeScreenY, clipR, 0, Math.PI * 2);
  ctx.strokeStyle = typeof HOLE_CONTOUR_COLOR !== 'undefined' ? HOLE_CONTOUR_COLOR : '#000';
  ctx.lineWidth =
    typeof mapFeatureContourLineWidthScreenPx === 'function'
      ? mapFeatureContourLineWidthScreenPx(scaleCam, 5, screenW)
      : 5;
  ctx.stroke();
  ctx.restore();
  return true;
}

function playerUsesBearClawAbility(animal) {
  return playerUsesScratcherAbility(animal);
}

function finishBearClawAbility(player, nowMs) {
  if (!player || !player._abilityFx || player._abilityFx.type !== 'bear_claw_slash') return;
  startBearClawAbilityCooldown(player, nowMs);
  player._abilityFx = null;
  player.abilityActive = false;
  player._kickStopFromSpeed = null;
  player._kickLockAngle = null;
  playerTryFinishRmbAbilityForDive();
}

function startBearClawAbility(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  playerInterruptLeftClickDash(player);
  player._kickStopFromSpeed = Math.max(
    player.currentMoveSpeed || 0,
    Math.hypot(player.vx || 0, player.vy || 0),
    Math.hypot(player.iceVx || 0, player.iceVy || 0)
  );
  player._kickLockAngle = player.angle;
  player._dashPeakSpeed = 0;
  player._dashElapsed = 0;
  player._dashMoveBlend = 0;
  player._dashWaterRemaining = 0;
  player._abilityFx = {
    type: SCRATCHER_FX_TYPE,
    startMs: now,
    _scratcherHits: new Map()
  };
  player.abilityActive = true;
}

function tryUsePlayerAbility() {
  if (!playerCanUseAbility()) return false;
  const player = game.player;
  const now = performance.now();
  if (playerUsesDigHoleAbility(player.animal)) {
    if (!game.map || !playerCanDigHole(game.map, player)) return false;
    startDigHoleAbility(player, now);
    return !!player._abilityFx;
  }
  if (player.animal === 'donkey') {
    AbilityImages.load('donkey_ability');
    startKickAbility(player, now, 'donkey_kick');
    return true;
  }
  if (playerUsesBearClawAbility(player.animal)) {
    loadScratcherAbilityImages(player.animal);
    startBearClawAbility(player, now);
    return true;
  }
  if (player.animal === 'zebra') {
    AbilityImages.load('zebra_ability');
    startKickAbility(player, now, 'zebra_kick');
    return true;
  }
  if (player.animal === 'blue_whale') {
    AbilityImages.load('blue_whale_ability');
    startKickAbility(player, now, 'blue_whale_tail_slap');
    return true;
  }
  if (player.animal === 'elephant') {
    AbilityImages.load('elephant_ability');
    startKickAbility(player, now, 'elephant_trunk_swing');
    return true;
  }
  if (playerUsesFoxPullAbility(player.animal)) {
    if (!entityIsHiddenInHoleOrWhirlpool(player)) return false;
    startFoxPullAbility(player, now);
    return true;
  }
  if (playerUsesRoarStyleAbility(player.animal)) {
    startRoarAbility(player, now);
    return true;
  }
  if (playerUsesWolfHowlAbility(player.animal)) {
    spawnWolfHowl(player, now);
    return true;
  }
  if (playerUsesCauseWaveAbility(player.animal)) {
    spawnCauseWave(player, now);
    return true;
  }
  if (playerUsesSquidInkAbility(player.animal)) {
    if (!game.map || !playerIsInDiveWater(player, game.map)) return false;
    return spawnSquidInkPuddle(player, now);
  }
  if (playerUsesKrakenWhirlpoolAbility(player.animal)) {
    return spawnKrakenWhirlpoolAbility(player, now);
  }
  if (player.animal === 'gorilla') {
    if (!playerGorillaCanThrow(game.map, player)) return false;
    if (typeof FoodSystem === 'undefined' || !FoodSystem.spawnPlayerGorillaThrow) return false;
    playerInterruptLeftClickDash(player);
    if (!FoodSystem.spawnPlayerGorillaThrow(game.map, player, now)) return false;
    showPlayerChatBubble('OOOoo Ooo!');
    startGorillaThrowCooldown(player, now);
    return true;
  }
  if (playerUsesExtraBoostAbility(player.animal)) {
    const ok = playerTryBeginDash(
      player,
      EXTRA_BOOST_PEAK_SPEED_TILES,
      EXTRA_BOOST_DURATION_SEC,
      createExtraBoostFx(player, now),
      EXTRA_BOOST_RAMP_UP_SEC
    );
    return ok;
  }
  if (playerUsesDragonFireAbility(player.animal)) {
    if (!game.map || typeof spawnDragonFireProjectile !== 'function') return false;
    playerInterruptLeftClickDash(player);
    if (!spawnDragonFireProjectile(game.map, player, now)) return false;
    AbilityImages.load(DRAGON_FIRE_ABILITY_IMAGE);
    startDragonFireAbilityCooldown(player, now);
    return true;
  }
  if (player.animal === 'mammoth') {
    if (!spawnMammothRollSnowball(player, now)) return false;
    startMammothRollSnowballCooldown(player, now);
    return true;
  }
  return false;
}

function isKickStyleAbilityFxType(type) {
  return (
    type === 'donkey_kick' ||
    type === 'zebra_kick' ||
    type === 'blue_whale_tail_slap' ||
    type === 'elephant_trunk_swing' ||
    type === 'bear_claw_slash' ||
    type === 'dig_hole'
  );
}

function kickAbilityFadeAlpha(elapsed) {
  const fadeAt = DONKEY_KICK_EXTEND_MS + DONKEY_KICK_HOLD_MS;
  if (elapsed < fadeAt) return 1;
  return Math.max(0, 1 - (elapsed - fadeAt) / DONKEY_KICK_FADE_MS);
}

function playerRoarAbilityActiveFx(player) {
  const fx = playerSoundwaveAbilityActiveFx(player);
  return fx && fx.type === 'roar_style' ? fx : null;
}

function roarAbilityFadeAlpha(elapsed) {
  const fadeAt = ROAR_STYLE_EXTEND_MS + ROAR_STYLE_HOLD_MS;
  if (elapsed < fadeAt) return 1;
  return Math.max(0, 1 - (elapsed - fadeAt) / ROAR_STYLE_FADE_MS);
}

function playerRoarAbilityLocksMove(player) {
  const fx = playerRoarAbilityActiveFx(player);
  if (!fx) return false;
  return roarAbilityFadeAlpha(performance.now() - fx.startMs) > 0.001;
}

function startRoarAbility(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  playerInterruptLeftClickDash(player);
  player._kickStopFromSpeed = Math.max(
    player.currentMoveSpeed || 0,
    Math.hypot(player.vx || 0, player.vy || 0),
    Math.hypot(player.iceVx || 0, player.iceVy || 0)
  );
  player._kickLockAngle = player.angle;
  player._dashPeakSpeed = 0;
  player._dashElapsed = 0;
  player._dashMoveBlend = 0;
  player._dashWaterRemaining = 0;
  player._abilityFx = { type: 'roar_style', startMs: now, _soundwaveHits: new Set() };
  player.abilityActive = true;
  showPlayerChatBubble(pickRoarStyleChatLine(player.animal));
}

function startFoxPullAbility(player, nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  if (!entityIsHiddenInHoleOrWhirlpool(player)) return;
  const originHole = chatBubbleSourceHoleSnapshot(player);
  player._abilityFx = {
    type: 'fox_pull_wave',
    startMs: now,
    waveRadiusTiles: FOX_PULL_RADIUS_TILES,
    originHole: originHole,
    _soundwaveHits: new Set()
  };
  player.abilityActive = true;
  showEntityChatBubble(player, FOX_PULL_CHAT_LINE);
}

function finishSoundwaveAbility(player, nowMs, startCooldown) {
  const fx = playerSoundwaveAbilityActiveFx(player);
  if (!fx) return;
  if (startCooldown) {
    if (fx.type === 'fox_pull_wave') startFoxPullAbilityCooldown(player, nowMs);
    else startRoarStyleAbilityCooldown(player, nowMs);
  }
  player._abilityFx = null;
  player.abilityActive = false;
  if (fx.type === 'roar_style') {
    player._kickStopFromSpeed = null;
    player._kickLockAngle = null;
  }
  playerTryFinishRmbAbilityForDive();
}

function finishRoarAbility(player, nowMs, startCooldown) {
  if (!playerRoarAbilityActiveFx(player)) return;
  finishSoundwaveAbility(player, nowMs, startCooldown);
}

function finishFoxPullAbility(player, nowMs, startCooldown) {
  if (!playerFoxPullWaveActiveFx(player)) return;
  finishSoundwaveAbility(player, nowMs, startCooldown);
}

function updateRoarAbilityState(nowMs) {
  const now = nowMs != null ? nowMs : performance.now();
  updateSoundwaveHits(now);
  const player = game.player;
  const fx = playerSoundwaveAbilityActiveFx(player);
  if (!fx) return;
  if (playerClimateBlocksHoldInput(player, now)) {
    finishSoundwaveAbility(player, now, true);
    return;
  }
  if (roarAbilityFadeAlpha(now - fx.startMs) <= 0.001) {
    finishSoundwaveAbility(player, now, true);
  }
}

function drawSoundwaveFx(ctx, camera, player, nowMs, baseAlpha) {
  const fx = playerSoundwaveAbilityActiveFx(player);
  if (!fx) return false;
  const elapsed = nowMs - fx.startMs;
  const fade = roarAbilityFadeAlpha(elapsed);
  if (fade <= 0.001) return false;

  const center = soundwaveDrawCenterWorld(player, fx);
  const sx = (center.x - camera.x) * camera.scale + ctx.canvas.width / 2;
  const sy = (center.y - camera.y) * camera.scale + ctx.canvas.height / 2;
  const radiusTiles = soundwaveRadiusTilesForFx(fx);
  const fullR = radiusTiles * TILE_SIZE * camera.scale;
  const expandT = Math.min(1, elapsed / ROAR_STYLE_EXTEND_MS);
  const eased = 1 - Math.pow(1 - expandT, 3);
  const radius = fullR * eased;

  ctx.save();
  ctx.globalAlpha = baseAlpha * fade * ROAR_STYLE_CIRCLE_ALPHA;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(sx, sy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return true;
}

function drawLionRoarFx(ctx, camera, player, nowMs, baseAlpha) {
  return drawSoundwaveFx(ctx, camera, player, nowMs, baseAlpha);
}

function playerKickAbilityActiveFx(player) {
  const fx = player && player._abilityFx;
  if (!fx || !isKickStyleAbilityFxType(fx.type)) return null;
  return fx;
}

function playerKickAbilityLocksMove(player) {
  if (playerRoarAbilityLocksMove(player)) return true;
  if (playerYetiFreezeWaveLocksMove(player)) return true;
  if (playerCauseWaveSlowActive(player)) return true;
  const fx = playerKickAbilityActiveFx(player);
  if (!fx) return false;
  const elapsed = performance.now() - fx.startMs;
  if (fx.type === 'bear_claw_slash') return bearClawSlashAlpha(elapsed) > 0.001;
  return kickAbilityFadeAlpha(elapsed) > 0.001;
}

function playerAbilityHudActive(player, nowMs) {
  if (!player) return false;
  if (player._moleDigging) return true;
  if (playerSpiderWebAbilityActive(player)) return true;
  if (playerCobraVenomAbilityActive(player)) return true;
  if (playerYetiHoldActive(player)) return true;
  if (playerOctopusDisguiseHoldActive(player)) return true;
  if (playerYetiFreezeWaveActiveFx(player)) return true;
  if (playerChargeAbilityActive(player)) return true;
  if (playerInflateAbilityActive(player)) return true;
  if (playerShellAbilityActive(player)) return true;
  if (playerExtraBoostActive(player)) return true;
  if (playerIceSlideBoostActive(player, game.map)) return true;
  if (playerCauseWaveSlowActive(player, nowMs)) return true;
  const waveFx = playerSoundwaveAbilityActiveFx(player);
  if (waveFx) {
    const now = nowMs != null ? nowMs : performance.now();
    return roarAbilityFadeAlpha(now - waveFx.startMs) > 0.001;
  }
  const fx = playerKickAbilityActiveFx(player);
  if (!fx) return false;
  const now = nowMs != null ? nowMs : performance.now();
  const elapsed = now - fx.startMs;
  if (fx.type === 'bear_claw_slash') return bearClawSlashAlpha(elapsed) > 0.001;
  return kickAbilityFadeAlpha(elapsed) > 0.001;
}

function applyKickAbilityDecel(player, dt, iceSliding) {
  const now = performance.now();
  const fx = player._abilityFx;
  let startMs = null;
  if (playerCauseWaveSlowActive(player, now)) {
    startMs = player._causeWaveSlowStartMs != null ? player._causeWaveSlowStartMs : now;
  } else {
    if (!fx) return;
    startMs = fx.startMs;
  }
  const causeWaveSlow = playerCauseWaveSlowActive(player, now);
  const elapsedSec = (now - startMs) / 1000;
  const slowSec = causeWaveSlow
    ? player._abilityCastSlowBlendSec != null
      ? player._abilityCastSlowBlendSec
      : CAUSE_WAVE_SLOW_BLEND_SEC
    : DONKEY_KICK_SLOW_SEC;
  const t = Math.min(1, elapsedSec / slowSec);
  const ease = t * t * (3 - 2 * t);
  const from = player._kickStopFromSpeed > 0 ? player._kickStopFromSpeed : 0;
  const crawl = TILE_SIZE * DONKEY_KICK_CRAWL_TILES;
  let target;
  if (causeWaveSlow) {
    target = from <= 0 ? 0 : from * CAUSE_WAVE_SLOW_SPEED_FRAC;
  } else {
    target = from <= 0 ? 0 : Math.min(from, crawl);
  }
  const speed = from + (target - from) * ease;
  player.currentMoveSpeed = speed;
  const ang = player._kickLockAngle != null ? player._kickLockAngle : player.angle;
  const nx = Math.cos(ang + Math.PI / 2);
  const ny = Math.sin(ang + Math.PI / 2);
  if (iceSliding) {
    const v = Math.hypot(player.iceVx || 0, player.iceVy || 0);
    if (v > 1e-4 && speed > 0.5) {
      const s = speed / v;
      player.iceVx *= s;
      player.iceVy *= s;
      player.x += player.iceVx * dt;
      player.y += player.iceVy * dt;
    } else if (speed > 0.5) {
      player.iceVx = nx * speed;
      player.iceVy = ny * speed;
      player.x += player.iceVx * dt;
      player.y += player.iceVy * dt;
    } else {
      player.iceVx = 0;
      player.iceVy = 0;
    }
  } else if (speed > 0.5) {
    player.vx = nx * speed;
    player.vy = ny * speed;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
  } else {
    player.vx = 0;
    player.vy = 0;
  }
}

function drawExtraBoostWorldMark(ctx, camera, fx, baseAlpha, nowMs) {
  const elapsed = nowMs - fx.startMs;
  if (elapsed >= EXTRA_BOOST_DURATION_SEC * 1000) return false;
  const dimR = fx.dimRWorld * camera.scale;
  const sx = (fx.worldCx - camera.x) * camera.scale + ctx.canvas.width / 2;
  const sy = (fx.worldCy - camera.y) * camera.scale + ctx.canvas.height / 2;
  ctx.save();
  ctx.globalAlpha = baseAlpha * DONKEY_KICK_CIRCLE_ALPHA;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(sx, sy, dimR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return true;
}

function bearClawSlashTotalMs() {
  return DONKEY_KICK_EXTEND_MS + DONKEY_KICK_HOLD_MS + DONKEY_KICK_FADE_MS;
}

/** Fade in (extend window), hold, then fade out — no positional motion. */
function bearClawSlashAlpha(elapsed) {
  if (elapsed <= 0) return 0;
  const fadeInMs = DONKEY_KICK_EXTEND_MS;
  const holdMs = DONKEY_KICK_HOLD_MS;
  const fadeOutMs = DONKEY_KICK_FADE_MS;
  if (elapsed < fadeInMs) {
    const t = elapsed / fadeInMs;
    return t * t * (3 - 2 * t);
  }
  if (elapsed < fadeInMs + holdMs) return 1;
  const out = elapsed - fadeInMs - holdMs;
  if (out >= fadeOutMs) return 0;
  return 1 - out / fadeOutMs;
}

function getBearClawSlashCircleWorld(player, nowMs, tileSize) {
  const fx = player && player._abilityFx;
  if (!fx || fx.type !== SCRATCHER_FX_TYPE) return null;
  const now = nowMs != null ? nowMs : performance.now();
  const elapsed = now - fx.startMs;
  const circle = scratcherClawCircle(player, elapsed, tileSize || TILE_SIZE, true);
  if (!circle) return null;
  return { cx: circle.cx, cy: circle.cy, r: circle.r };
}

/** Bear/polar: art needs horizontal mirror; sabertooth uses separate left/right PNGs as-authored. */
function drawScratcherClawImage(ctx, img, aw, ah, mirrorSingleClaw) {
  if (!img || !(aw > 0) || !(ah > 0)) return;
  if (mirrorSingleClaw) ctx.scale(-1, 1);
  ctx.drawImage(img, -aw / 2, -ah / 2, aw, ah);
}

function drawBearClawSlashFxWorld(ctx, camera, nowMs, player, fx, baseAlpha) {
  const elapsed = nowMs - fx.startMs;
  const fade = bearClawSlashAlpha(elapsed);
  if (fade <= 0.001 || !player) return false;
  const ts = (game.map && game.map.tileSize) || TILE_SIZE;
  const state = scratcherClawCircle(player, elapsed, ts, true);
  if (!state) return false;
  const progress =
    state.progress != null
      ? state.progress
      : scratcherClawProgress(elapsed, true);
  const lyWorld =
    state.layout.originLy +
    (state.layout.endLy - state.layout.originLy) * (progress != null ? progress : 1);
  const sx = (player.x - camera.x) * camera.scale + ctx.canvas.width / 2;
  const sy = (player.y - camera.y) * camera.scale + ctx.canvas.height / 2;
  const cam = camera.scale;
  const lyPx = lyWorld * cam;
  const latPx = state.layout.lateral * cam;

  ctx.save();
  ctx.globalAlpha = baseAlpha * fade;
  ctx.translate(sx, sy);
  ctx.rotate(state.frame.ang);

  if (state.layout.isSabertooth && state.layout.lateral > 0) {
    const leftImg = AbilityImages.get(SABERTOOTH_CLAW_LEFT_ABILITY);
    const rightImg = AbilityImages.get(SABERTOOTH_CLAW_RIGHT_ABILITY) || leftImg;
    const left = scratcherClawImageScreenSize(leftImg, state.frame.scaleWorld, cam);
    const right = scratcherClawImageScreenSize(rightImg, state.frame.scaleWorld, cam);
    ctx.save();
    ctx.translate(-latPx, lyPx);
    drawScratcherClawImage(ctx, leftImg, left.w, left.h, false);
    ctx.restore();
    ctx.save();
    ctx.translate(latPx, lyPx);
    drawScratcherClawImage(ctx, rightImg, right.w, right.h, false);
    ctx.restore();
  } else {
    const img = AbilityImages.get('bear_ability');
    const aw = state.layout.aw * cam;
    const ah = state.layout.ah * cam;
    ctx.translate(0, lyPx);
    drawScratcherClawImage(ctx, img, aw, ah, true);
  }
  ctx.restore();
  return true;
}

function drawDonkeyBackKickFx(ctx, innerRadius, outerRadius, ringOffset, scale, nowMs, fx, baseAlpha) {
  const elapsed = nowMs - fx.startMs;
  const fade = kickAbilityFadeAlpha(elapsed);
  if (fade <= 0.001) return false;
  const img = AbilityImages.get('donkey_ability');
  const kickScale = scale * DONKEY_KICK_IMAGE_SCALE;
  const aw = ((img && (img.naturalWidth || img.width)) || 185) * kickScale;
  const ah = ((img && (img.naturalHeight || img.height)) || 123) * kickScale;
  const endCy = -(innerRadius * (1 - DONKEY_KICK_END_INSET) + ah / 2);
  const extendT = Math.min(1, elapsed / DONKEY_KICK_EXTEND_MS);
  const eased = 1 - Math.pow(1 - extendT, 3);
  const cy = endCy * eased;
  const dimR = outerRadius;
  const alpha = baseAlpha * fade;

  ctx.save();
  ctx.translate(ringOffset.x, ringOffset.y);
  ctx.globalAlpha = alpha * DONKEY_KICK_CIRCLE_ALPHA;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(0, -(outerRadius + dimR), dimR, 0, Math.PI * 2);
  ctx.fill();

  if (img) {
    ctx.globalAlpha = alpha;
    ctx.translate(0, cy);
    ctx.drawImage(img, -aw / 2, -ah / 2, aw, ah);
  }
  ctx.restore();
  return true;
}

function drawZebraKickFx(ctx, innerRadius, outerRadius, ringOffset, scale, nowMs, fx, baseAlpha) {
  const elapsed = nowMs - fx.startMs;
  const fade = kickAbilityFadeAlpha(elapsed);
  if (fade <= 0.001) return false;
  const img = AbilityImages.get('zebra_ability');
  const kickScale = scale * ZEBRA_KICK_IMAGE_SCALE;
  const aw = ((img && (img.naturalWidth || img.width)) || 185) * kickScale;
  const ah = ((img && (img.naturalHeight || img.height)) || 123) * kickScale;
  const attachDist = innerRadius * (1 - ZEBRA_KICK_ANCHOR_INSET);
  const endCy = -(ah / 2 + innerRadius * (DONKEY_KICK_END_INSET + ZEBRA_KICK_STOP_EXTEND));
  const extendT = Math.min(1, elapsed / DONKEY_KICK_EXTEND_MS);
  const eased = 1 - Math.pow(1 - extendT, 3);
  const cy = endCy * eased;
  const dimR = outerRadius * ZEBRA_KICK_CIRCLE_RADIUS_MULT;
  const alpha = baseAlpha * fade;

  ctx.save();
  ctx.translate(ringOffset.x, ringOffset.y);
  for (let i = 0; i < ZEBRA_KICK_LEGS.length; i++) {
    const leg = ZEBRA_KICK_LEGS[i];
    const anchorRad = (leg.anchorDeg * Math.PI) / 180;
    const dirX = Math.sin(anchorRad);
    const dirY = -Math.cos(anchorRad);
    const anchorX = dirX * attachDist;
    const anchorY = dirY * attachDist;
    const rotRad = (leg.rotateDeg * Math.PI) / 180;
    const footLocalY = cy;
    const footX = anchorX - footLocalY * Math.sin(rotRad);
    const footY = anchorY + footLocalY * Math.cos(rotRad);

    if (img) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(anchorX, anchorY);
      ctx.rotate(rotRad);
      ctx.translate(0, cy);
      ctx.translate(0, ah / 2);
      ctx.drawImage(img, -aw / 2, -ah / 2, aw, ah);
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = alpha * DONKEY_KICK_CIRCLE_ALPHA;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(footX, footY, dimR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  return true;
}

function drawBlueWhaleTailSlapFx(ctx, innerRadius, outerRadius, ringOffset, scale, nowMs, fx, baseAlpha) {
  const elapsed = nowMs - fx.startMs;
  const fade = kickAbilityFadeAlpha(elapsed);
  if (fade <= 0.001) return false;
  const img = AbilityImages.get('blue_whale_ability');
  const kickScale = scale * BLUE_WHALE_TAIL_IMAGE_SCALE;
  const aw = ((img && (img.naturalWidth || img.width)) || 185) * kickScale;
  const ah = ((img && (img.naturalHeight || img.height)) || 185) * kickScale;
  const endCy = -(innerRadius * (1 - DONKEY_KICK_END_INSET) + ah / 2);
  const extendT = Math.min(1, elapsed / DONKEY_KICK_EXTEND_MS);
  const eased = 1 - Math.pow(1 - extendT, 3);
  const cy = endCy * eased;
  const dimR = outerRadius * ABILITY_AOE_CIRCLE_RADIUS_MULT;
  const alpha = baseAlpha * fade;

  ctx.save();
  ctx.translate(ringOffset.x, ringOffset.y);
  ctx.globalAlpha = alpha * DONKEY_KICK_CIRCLE_ALPHA;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(0, -(outerRadius + dimR), dimR, 0, Math.PI * 2);
  ctx.fill();

  if (img) {
    ctx.globalAlpha = alpha;
    ctx.translate(0, cy);
    ctx.drawImage(img, -aw / 2, -ah / 2, aw, ah);
  }
  ctx.restore();
  return true;
}

function playerAbilityForwardDir(player) {
  const ang =
    player && player._kickLockAngle != null ? player._kickLockAngle : player ? player.angle : 0;
  return {
    x: Math.cos(ang + Math.PI / 2),
    y: Math.sin(ang + Math.PI / 2)
  };
}

function elephantTrunkFeastMetrics(innerR, scaleWorld, elapsed) {
  const img = AbilityImages.get('elephant_ability');
  const trunkScale = scaleWorld * ELEPHANT_TRUNK_IMAGE_SCALE;
  const ah = ((img && (img.naturalHeight || img.height)) || 185) * trunkScale;
  const { reach, swingRad } = elephantTrunkSwingMotion(elapsed);
  const mouthDist = innerR * (1 - ELEPHANT_TRUNK_ANCHOR_INSET);
  const reachPx = innerR * ELEPHANT_TRUNK_REACH_INNER_MULT * reach;
  return {
    mouthDist,
    reachPx,
    swingRad,
    ah,
    trunkLen: reachPx + ah
  };
}

function elephantTrunkFeastZoneFromFrame(frame, elapsed) {
  if (!frame) return null;
  const m = elephantTrunkFeastMetrics(frame.innerR, frame.scaleWorld, elapsed);
  const mouth = puncherLocalToWorld(frame, 0, m.mouthDist);
  const tip = puncherLocalToWorld(frame, 0, m.mouthDist + m.trunkLen);
  return {
    cx: mouth.x,
    cy: mouth.y,
    r: m.trunkLen,
    dirX: frame.dirX,
    dirY: frame.dirY,
    endCx: tip.x,
    endCy: tip.y
  };
}

function getElephantAbilityFeastCircleWorld(player, nowMs, tileSize) {
  const fx = player && player._abilityFx;
  if (!fx || fx.type !== 'elephant_trunk_swing') return null;
  const now = nowMs != null ? nowMs : performance.now();
  const elapsed = now - fx.startMs;
  if (kickAbilityFadeAlpha(elapsed) <= 0.001) return null;
  const ts = tileSize || TILE_SIZE;
  const frame = puncherPlayerFrame(player, ts);
  const zone = elephantTrunkFeastZoneFromFrame(frame, elapsed);
  if (!zone) return null;
  return {
    cx: zone.cx,
    cy: zone.cy,
    r: zone.r,
    half: true,
    dirX: zone.dirX,
    dirY: zone.dirY
  };
}

function elephantTrunkSwingMotion(elapsed) {
  const activeMs = DONKEY_KICK_EXTEND_MS + DONKEY_KICK_HOLD_MS;
  const maxSwing = (ELEPHANT_TRUNK_SWING_DEG * Math.PI) / 180;
  const extendT = Math.min(1, elapsed / DONKEY_KICK_EXTEND_MS);
  const reach = 1 - Math.pow(1 - extendT, 3);
  if (elapsed < activeMs) {
    const t = elapsed / activeMs;
    const e = 1 - Math.pow(1 - t, 2);
    return { reach, swingRad: maxSwing - 2 * maxSwing * e };
  }
  const fadeT = Math.min(1, (elapsed - activeMs) / DONKEY_KICK_FADE_MS);
  return { reach: reach * (1 - fadeT), swingRad: -maxSwing };
}

function drawElephantTrunkSwingFx(ctx, innerRadius, outerRadius, ringOffset, scale, nowMs, fx, baseAlpha) {
  const elapsed = nowMs - fx.startMs;
  const fade = kickAbilityFadeAlpha(elapsed);
  if (fade <= 0.001) return false;
  const img = AbilityImages.get('elephant_ability');
  const trunkScale = scale * ELEPHANT_TRUNK_IMAGE_SCALE;
  const aw = ((img && (img.naturalWidth || img.width)) || 164) * trunkScale;
  const ah = ((img && (img.naturalHeight || img.height)) || 185) * trunkScale;
  const metrics = elephantTrunkFeastMetrics(innerRadius, scale, elapsed);
  const { swingRad, mouthDist, reachPx, trunkLen } = metrics;
  const alpha = baseAlpha * fade;

  ctx.save();
  ctx.translate(ringOffset.x, ringOffset.y);
  ctx.globalAlpha = alpha * ELEPHANT_TRUNK_FEAST_CIRCLE_ALPHA;
  ctx.fillStyle = ELEPHANT_TRUNK_FEAST_CIRCLE_COLOR;
  ctx.beginPath();
  ctx.arc(0, mouthDist, trunkLen, 0, Math.PI, false);
  ctx.closePath();
  ctx.fill();

  if (img) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(0, mouthDist);
    ctx.rotate(swingRad);
    ctx.translate(0, reachPx);
    ctx.translate(0, ah / 2);
    ctx.drawImage(img, -aw / 2, -ah / 2, aw, ah);
    ctx.restore();
  }
  ctx.restore();
  return true;
}

function drawPlayerAbilityFx(ctx, player, innerRadius, outerRadius, ringOffset, scale, nowMs, baseAlpha) {
  const fx = player && player._abilityFx;
  if (!fx) return;
  if (fx.type === 'charge' || fx.type === 'inflate' || fx.type === 'extra_boost') return;
  if (fx.type === 'bear_claw_slash') return;
  let alive = false;
  if (fx.type === 'donkey_kick') {
    alive = drawDonkeyBackKickFx(
      ctx,
      innerRadius,
      outerRadius,
      ringOffset,
      scale,
      nowMs,
      fx,
      baseAlpha
    );
  } else if (fx.type === 'zebra_kick') {
    alive = drawZebraKickFx(
      ctx,
      innerRadius,
      outerRadius,
      ringOffset,
      scale,
      nowMs,
      fx,
      baseAlpha
    );
  } else if (fx.type === 'blue_whale_tail_slap') {
    alive = drawBlueWhaleTailSlapFx(
      ctx,
      innerRadius,
      outerRadius,
      ringOffset,
      scale,
      nowMs,
      fx,
      baseAlpha
    );
  } else if (fx.type === 'elephant_trunk_swing') {
    alive = drawElephantTrunkSwingFx(
      ctx,
      innerRadius,
      outerRadius,
      ringOffset,
      scale,
      nowMs,
      fx,
      baseAlpha
    );
  } else if (fx.type === 'dig_hole') {
    alive = kickAbilityFadeAlpha(nowMs - fx.startMs) > 0.001;
  }
  if (!alive && isKickStyleAbilityFxType(fx.type) && fx.type !== 'bear_claw_slash') {
    if (fx.type === 'dig_hole') finishDigHoleAbility(player, nowMs);
    else {
      startKickAbilityCooldown(player, nowMs);
      player._abilityFx = null;
      player.abilityActive = false;
      player._kickStopFromSpeed = null;
      player._kickLockAngle = null;
      playerTryFinishRmbAbilityForDive();
    }
  }
}

function playerAbilityOverlayAlpha(player) {
  if (!player) return 0;
  const deathAlpha = player._died && player._deathDrawAlpha != null ? player._deathDrawAlpha : 1;
  if (deathAlpha <= 0.01) return 0;
  const diveAlpha = player._diveVisualAlpha != null ? player._diveVisualAlpha : 0;
  return deathAlpha * (1 - diveAlpha);
}

/** Ability VFX above hills, rocks, and spawners (world-anchored or player-attached). */
function drawPlayerAbilityOverlays(ctx, player, camera, timeSec, nowMs) {
  if (!player) return;
  const animalAlpha = playerAbilityOverlayAlpha(player);
  if (animalAlpha <= 0.001) return;
  const now = nowMs != null ? nowMs : performance.now();

  drawCauseWaves(ctx, camera, now);
  drawHowls(ctx, camera, now, animalAlpha);

  if (playerSoundwaveAbilityActiveFx(player)) {
    const overlayAlpha =
      playerFoxPullWaveActiveFx(player) && playerHoleShown(player, now) <= 0.012 ? 1 : animalAlpha;
    if (!drawSoundwaveFx(ctx, camera, player, now, overlayAlpha)) {
      finishSoundwaveAbility(player, now, true);
    }
  }

  if (playerUsesYetiFreezeAbility(player.animal)) {
    if (!drawYetiFreezeFx(ctx, camera, player, now, animalAlpha)) {
      finishYetiFreezeWave(player, now, false);
    }
  }

  const fx = player._abilityFx;
  if (fx && fx.type === SCRATCHER_FX_TYPE) {
    const clawAlive = drawBearClawSlashFxWorld(ctx, camera, now, player, fx, animalAlpha);
    if (!clawAlive) finishBearClawAbility(player, now);
  }

  if (player._abilityFx && player._abilityFx.type === 'dig_hole') {
    drawDigHoleAbilityWorldFx(ctx, camera, player._abilityFx, now, animalAlpha);
  }

  const kickFx = playerKickAbilityActiveFx(player);
  if (kickFx && kickFx.type !== 'bear_claw_slash' && kickFx.type !== 'dig_hole') {
    const sx = (player.x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (player.y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const imgW = PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH;
    const img = PlayerSprite.getImage(player.animal);
    const imgH = img ? img.naturalHeight || img.height : MOUSE_SPRITE_REF_HEIGHT;
    const visualTiles = getPlayerEffectiveVisualTileScale(player);
    const tileOnScreen = TILE_SIZE * camera.scale;
    const drawH = tileOnScreen * visualTiles;
    const scale = drawH / imgH;
    const inflateScaleMult = getPlayerInflateScale(player, now);
    const innerRadius =
      computePlayerBodyRadiusScreenPx(player.animal, visualTiles, imgH, camera.scale) * inflateScaleMult;
    const ringThickness =
      computePlayerContourRingThicknessScreenPx(timeSec, camera.scale, player.animal) * inflateScaleMult;
    const outerRadius = innerRadius + ringThickness;
    const ringOffSprite =
      typeof getPlayerContourRingOffsetSpritePx === 'function'
        ? getPlayerContourRingOffsetSpritePx(player.animal)
        : { x: 0, y: 0 };
    const ringOffset = { x: ringOffSprite.x * scale, y: ringOffSprite.y * scale };

    ctx.save();
    ctx.globalAlpha = animalAlpha;
    ctx.translate(sx, sy);
    ctx.rotate(player.angle);
    drawPlayerAbilityFx(ctx, player, innerRadius, outerRadius, ringOffset, scale, now, 1);
    ctx.restore();
  }
}

function tryStartMoleDig(player) {
  if (!player || player.animal !== 'mole') return false;
  const nowMs = performance.now();
  if (playerClimateBlocksHoldInput(player, nowMs)) return false;
  if (player._moleDigging) return true;
  if (player._digBlockedUntilRelease) return false;
  if (player._died || isDeathSpectating()) return false;
  if (!playerCanUseAbility()) return false;
  if (!game.map || !playerMoleCanDig(game.map, player)) return false;
  player.diving = true;
  player._moleDigging = true;
  player._diveHoldResume = true;
  player._diveUnstuck = false;
  player._diveSolidFoodUnstuck = false;
  player._diveReenterFromHill = false;
  player._diveBubbleFill = MOLE_DIG_BUBBLE_COLOR;
  player.breath = 100;
  player.abilityActive = true;
  const ch = game.hud && game.hud.water;
  if (ch) {
    hudClearWaterBarAnims(ch);
    hudSetWaterDisplayInstant(ch, 100);
  }
  return true;
}

function playerStartDive(player) {
  if (!player) return;
  player.diving = true;
  player._moleDigging = false;
  player._diveBubbleFill = null;
  player._diveHoldResume = true;
  player._diveUnstuck = false;
  player._diveSolidFoodUnstuck = false;
  player._diveReenterFromHill = false;
  player.breath = 100;
  const ch = game.hud && game.hud.water;
  if (ch) {
    hudClearWaterBarAnims(ch);
    hudSetWaterDisplayInstant(ch, 100);
  }
  if (
    (player.animal === 'killer_whale' || player.animal === 'blue_whale') &&
    game.map &&
    typeof FoodSystem !== 'undefined' &&
    typeof FoodSystem.spawnWhaleDiveBurstFood === 'function'
  ) {
    FoodSystem.spawnWhaleDiveBurstFood(game.map, player, performance.now());
  }
}

function playerStopDive(player, nowMs, opts) {
  if (!player || !player.diving) return;
  const moleDig = !!player._moleDigging;
  player.diving = false;
  player._moleDigging = false;
  if (moleDig) player.abilityActive = false;
  player.breath = 100;
  const now = nowMs != null ? nowMs : performance.now();
  if (moleDig) {
    const interruptHold = !!(opts && opts.interruptHold);
    if (!interruptHold) {
      player._abilityCooldownUntilMs = now + MOLE_DIG_COOLDOWN_MS;
      player._abilityCooldownTotalMs = MOLE_DIG_COOLDOWN_MS;
      player.abilityCooldown = MOLE_DIG_COOLDOWN_MS / 1000;
    }
    if (opts && opts.blockUntilRelease) player._digBlockedUntilRelease = true;
  } else {
    player._diveCooldownUntilMs = now + DIVING_COOLDOWN_SEC * 1000;
  }
  const ch = game.hud && game.hud.water;
  if (ch && playerUsesWaterSystem(player)) {
    hudClearWaterBarAnims(ch);
    hudSetWaterDisplayInstant(ch, Math.max(0, Math.min(100, player.water)));
  }
  player._diveUnstuck = true;
  const leftWater = !!(opts && opts.leftWater);
  if (!leftWater && game.map) {
    if (game.map.isPointOnHillOrRock(player.x, player.y, true)) {
      player._diveReenterFromHill = true;
    }
    if (playerOverlappingSolidFoodForDiveUnstuck(player, game.map)) {
      player._diveReenterFromHill = true;
      player._diveSolidFoodUnstuck = true;
    }
  }
}

function updateDiveVisualAlpha(player, dt) {
  if (!player) return;
  const step = dt != null && dt > 0 ? dt : 1 / 60;
  const rate = step / DIVING_VISUAL_FADE_SEC;
  let alpha = player._diveVisualAlpha != null ? player._diveVisualAlpha : 0;
  if (player.diving) alpha = Math.min(1, alpha + rate);
  else alpha = Math.max(0, alpha - rate);
  player._diveVisualAlpha = alpha;
  if (!player.diving && alpha <= 0) player._diveBubbleFill = null;
}

function playerUsesIceSlideBoostAbility(animal) {
  return ICE_SLIDE_BOOST_ANIMALS.has(animal);
}

function playerIceSlideBoostInputHeld(player, map) {
  if (!player || !map) return false;
  if (!playerUsesIceSlideBoostAbility(player.animal)) return false;
  const now = performance.now();
  if (playerIsPoisoned(player, now)) return false;
  if (playerClimateBlocksHoldInput(player, now)) return false;
  if (!playerIsIceSliding(player, map)) return false;
  return !!game.mouseRightHeld;
}

function playerIceSlideBoostActive(player, map) {
  return playerIceSlideBoostInputHeld(player, map);
}

function iceSlideBoostCirclePulseScale(timeSec, iceSpeedWorld) {
  if (!(iceSpeedWorld > ICE_SLIDE_PULSE_MIN_SPEED)) return 1;
  const w = 0.5 + 0.5 * Math.sin(timeSec * ICE_SLIDE_PULSE_FREQ);
  return 1 + ICE_SLIDE_PULSE_AMP * w;
}

function drawIceSlideBoostCircles(ctx, outerRadius, timeSec, iceSpeedWorld) {
  if (!(outerRadius > 0)) return;
  const pulse = iceSlideBoostCirclePulseScale(timeSec, iceSpeedWorld);
  const outerY = outerRadius * ICE_SLIDE_OUTER_CENTER_Y_FRAC;
  const innerY = outerRadius * ICE_SLIDE_INNER_CENTER_Y_FRAC;
  const outerR = outerRadius * ICE_SLIDE_OUTER_CIRCLE_RADIUS_FRAC * pulse;
  const innerR = outerRadius * ICE_SLIDE_INNER_CIRCLE_RADIUS_FRAC * pulse;
  ctx.save();
  ctx.fillStyle = '#000';
  ctx.globalAlpha *= ICE_SLIDE_CIRCLE_ALPHA;
  ctx.beginPath();
  ctx.arc(0, outerY, outerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, innerY, innerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayerPulseCircles(
  ctx,
  innerRadius,
  timeSec,
  alpha,
  fill,
  pulseTspots,
  circles,
  circleSpread,
  imageExtent,
  radiusMult,
  radiusMaxMult
) {
  const extent = imageExtent > 0 ? imageExtent : DIVING_IMAGE_EXTENT;
  if (alpha <= 0.001 || !(innerRadius > 0) || !(extent > 0) || !circles || !circles.length) return;
  const diveScale = innerRadius / extent;
  const spread = circleSpread != null ? circleSpread : DIVING_CIRCLE_SPREAD;
  const pulseRate = pulseTspots != null ? pulseTspots : DIVING_PULSE_TSPOTS;
  const tDive = timeSec * pulseRate;
  const rScale = radiusMult != null ? radiusMult : 1;
  const rMaxScale = radiusMaxMult != null ? radiusMaxMult : rScale;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fill || DIVING_FILL;
  const rMin = DIVING_CIRCLE_R_MIN * diveScale * rScale;
  const rMax = DIVING_CIRCLE_R_MAX * diveScale * rMaxScale;
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const t = 0.5 + 0.5 * Math.sin(tDive * DIVING_PULSE_SIN_SCALE + c.phase);
    const r = rMin + (rMax - rMin) * t;
    if (r <= 0.15) continue;
    ctx.beginPath();
    ctx.arc(c.x * spread * diveScale, c.y * spread * diveScale, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const ARCTIC_FREEZE_IMAGE_EXTENT = CC_AURA_IMAGE_EXTENT;

function drawPlayerDivingCircles(ctx, innerRadius, timeSec, alpha, fill, pulseTspots) {
  drawPlayerPulseCircles(
    ctx,
    innerRadius,
    timeSec,
    alpha,
    fill,
    pulseTspots,
    DIVING_CIRCLES,
    DIVING_CIRCLE_SPREAD,
    DIVING_IMAGE_EXTENT
  );
}

function drawPlayerCcAuraSpinningCircles(
  ctx,
  innerRadius,
  timeSec,
  alpha,
  fill,
  circles,
  circleSpread,
  imageExtent,
  radiusMult,
  radiusMaxMult
) {
  const extent = imageExtent > 0 ? imageExtent : CC_AURA_IMAGE_EXTENT;
  if (alpha <= 0.001 || !(innerRadius > 0) || !(extent > 0) || !circles || !circles.length) return;
  const diveScale = innerRadius / extent;
  const spread = circleSpread != null ? circleSpread : CC_AURA_CIRCLE_SPREAD;
  const rMaxScale = radiusMaxMult != null ? radiusMaxMult : CC_AURA_CIRCLE_R_MAX_MULT;
  const rBig = DIVING_CIRCLE_R_MAX * diveScale * rMaxScale;
  const rSmall = rBig / CC_AURA_BIG_TO_SMALL_RADIUS_RATIO;
  const spin = (timeSec != null ? timeSec : 0) * CC_AURA_SPIN_RAD_PER_SEC;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fill || STUN_DOT_FILL;
  ctx.rotate(spin);
  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const r = c.phase === 0 ? rBig : rSmall;
    if (r <= 0.15) continue;
    ctx.beginPath();
    ctx.arc(c.x * spread * diveScale, c.y * spread * diveScale, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCcSquarePulseCircles(ctx, innerRadius, elapsedSec, alpha, dotFill) {
  const extent = CC_AURA_IMAGE_EXTENT;
  if (alpha <= 0.001 || !(innerRadius > 0) || !(extent > 0)) return;
  const diveScale = innerRadius / extent;
  const r0 = DIVING_CIRCLE_R_MAX * diveScale * CC_AURA_CIRCLE_R_MAX_MULT;
  if (r0 <= 0.15) return;
  const half = r0 + STUN_AURA_GAP_PX * 0.5;
  const elapsed = elapsedSec > 0 ? elapsedSec : 0;
  const pulse = 0.5 - 0.5 * Math.cos(elapsed * STUN_AURA_PULSE_RAD_PER_SEC);
  const rGrow = r0 * (1 + (STUN_AURA_GROW_MULT - 1) * pulse);
  const rShrink = r0 * (1 - (1 - STUN_AURA_SHRINK_MULT) * pulse);
  const dots = [
    { x: -half, y: -half, r: rGrow },
    { x: half, y: half, r: rGrow },
    { x: half, y: -half, r: rShrink },
    { x: -half, y: half, r: rShrink }
  ];
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = dotFill || STUN_DOT_FILL;
  ctx.rotate(elapsed * STUN_AURA_SPIN_RAD_PER_SEC);
  for (let i = 0; i < dots.length; i++) {
    const d = dots[i];
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawArcticFreezeCircles(ctx, innerRadius, elapsedSec, alpha, dotFill) {
  drawCcSquarePulseCircles(
    ctx,
    innerRadius,
    elapsedSec,
    alpha,
    dotFill || ARCTIC_FREEZE_DOT_FILL
  );
}

function drawStunCircles(ctx, innerRadius, elapsedSec, alpha, dotFill) {
  drawCcSquarePulseCircles(ctx, innerRadius, elapsedSec, alpha, dotFill || STUN_DOT_FILL);
}

function drawDiveBodyDot(ctx, spriteScale, offset, radius, color) {
  if (!(spriteScale > 0) || !(radius > 0) || !offset) return;
  const r = radius * spriteScale;
  if (r <= 0.2) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(offset.x * spriteScale, offset.y * spriteScale, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawBlueWhaleDiveDot(ctx, spriteScale) {
  drawDiveBodyDot(
    ctx,
    spriteScale,
    BLUE_WHALE_DIVE_DOT_OFFSET,
    BLUE_WHALE_DIVE_DOT_R,
    BLUE_WHALE_DIVE_DOT_COLOR
  );
}

function drawKillerWhaleDiveDot(ctx, spriteScale) {
  drawDiveBodyDot(
    ctx,
    spriteScale,
    KILLER_WHALE_DIVE_DOT_OFFSET,
    KILLER_WHALE_DIVE_DOT_R,
    KILLER_WHALE_DIVE_DOT_COLOR
  );
}

function drawSharkDiveFin(ctx, spriteScale) {
  if (!(spriteScale > 0)) return;
  ctx.fillStyle = SHARK_FIN_COLOR;
  ctx.beginPath();
  for (let i = 0; i < SHARK_FIN_LOCAL.length; i++) {
    const p = SHARK_FIN_LOCAL[i];
    const x = p.x * spriteScale * SHARK_FIN_WIDTH_MULT;
    const y = p.y * spriteScale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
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

/** World target when food is eaten (sprite center). */
function playerEatCenterWorldPos(player) {
  if (!player) return { x: 0, y: 0 };
  return { x: player.x, y: player.y };
}

function playerCanDash(player) {
  return playerCanBeginDash(player, false);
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
  if (player !== game.player) return;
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
  if (player !== game.player) return;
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
  if (player !== game.player) return;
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
  if (game.map && playerIsInDiveWater(player, game.map)) return false;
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
    this._dashDurationSec = 0;
    this._dashRampUpSec = 0;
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
    this._burning = false;
    this._burnUntilMs = 0;
    this._burnNextTickMs = null;
    this._burnWaterDropsThisTick = 0;
    this._burnExtinguishOnNextTick = false;
    this._burnFx = null;
    this._died = false;
    this.animal = 'mouse';
    this.biome = 'land';
    this.size = 12;
    this.speed = 1;
    this.color = '#8B4513';
    this.abilityCooldown = 0;
    this.abilityActive = false;
    this._abilityFx = null;
    this._abilityCooldownUntilMs = 0;
    this._abilityCooldownTotalMs = 0;
    this.running = false;
    this.diving = false;
    this._moleDigging = false;
    this._digBlockedUntilRelease = false;
    this._diveBubbleFill = null;
    this.breath = 100;
    this._diveVisualAlpha = 0;
    this._diveCooldownUntilMs = 0;
    this._diveHoldResume = false;
    this._diveAfterInstantAbilityUntilMs = null;
    this._awaitDiveAfterInstantAbility = false;
    this._skipDiveUntilRmbRelease = false;
    this._chargeBlendOutMs = null;
    this._chargeBlockedUntilRmbRelease = false;
    this._webBlockedUntilRmbRelease = false;
    this._cobraVenomBlockedUntilRelease = false;
    this._inflateBlockedUntilRelease = false;
    this._shellBlockedUntilRelease = false;
    this._diveUnstuck = false;
    this._diveSolidFoodUnstuck = false;
    this._diveReenterFromHill = false;
    this._spiderOnCobwebPrev = false;
    this._spiderCobwebUnstuck = false;
    this._cobwebPrey = null;
    this._poisonUntilMs = null;
    this._poisonDrainPerSec = null;
    this._arcticFreezeUntilMs = null;
    this._snowballFreezeUntilMs = null;
    this._arcticFreezeAuraStartMs = null;
    this._arcticFreezeNextMs = null;
    this._arcticClimateInside = false;
    this._arcticLandBurnUntilMs = null;
    this._arcticLandBurnNextMs = null;
    this._arcticLandBurnZoneInside = false;
    this._arcticClimateBurn = false;
    this._stunUntilMs = null;
    this.stunned = 0;
    this.poisoned = 0;
    this.invulnerable = 120; // 2s spawn invuln
    this.lastHitTime = 0;
    this.movedTowardCursor = false;
    this.currentMoveSpeed = 0;
    this._holeIn = false;
    this._holeHide = null;
    this._riverCurrentHillBlocked = false;
    this._riverHillPinched = false;
    this._pinchHoldX = null;
    this._pinchHoldY = null;
    this._pinchLastDx = null;
    this._pinchLastDy = null;
    this._hillPinchFrozen = false;
    this._hillPinchSpeed = 1;
    this._hillPinchBraking = false;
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
    if (this.animal === 'donkey') AbilityImages.load('donkey_ability');
    else if (playerUsesBearClawAbility(this.animal)) loadScratcherAbilityImages(this.animal);
    else if (this.animal === 'zebra') AbilityImages.load('zebra_ability');
    else if (this.animal === 'blue_whale') AbilityImages.load('blue_whale_ability');
    else if (this.animal === 'elephant') AbilityImages.load('elephant_ability');
    else if (this.animal === 'mammoth' && typeof FoodImages !== 'undefined') FoodImages.request('snowball');
    else if (playerUsesYetiFreezeAbility(this.animal)) {
      AbilityImages.load(YETI_SNOWFLAKE_IMAGE);
      if (typeof FoodImages !== 'undefined') FoodImages.request('snowball');
    }
    else if (CHARGE_ABILITY_ANIMALS[this.animal]) AbilityImages.load(CHARGE_ABILITY_ANIMALS[this.animal]);
    else if (this.animal === 'pufferfish') AbilityImages.load(PUFFERFISH_INFLATE_IMAGE);
    else if (SHELL_ABILITY_IMAGES[this.animal]) AbilityImages.load(SHELL_ABILITY_IMAGES[this.animal]);
    else if (this.animal === 'killer_whale') AbilityImages.load('killer_whale_ability');
    else if (playerUsesDragonFireAbility(this.animal)) AbilityImages.load(DRAGON_FIRE_ABILITY_IMAGE);
    else if (playerUsesHoldSpiderWebAbility(this.animal)) AbilityImages.load(SPIDER_WEB_ABILITY_IMAGE);
    else if (playerUsesHoldCobraVenomAbility(this.animal)) {
      AbilityImages.load(COBRA_VENOM_ABILITY_IMAGE);
      CobraVenomBodyImage.load();
      CobraVenomHeadImage.load();
    }
    const kickFxForAnimal = playerUsesDigHoleAbility(this.animal)
      ? 'dig_hole'
      : this.animal === 'donkey'
        ? 'donkey_kick'
        : playerUsesBearClawAbility(this.animal)
          ? 'bear_claw_slash'
          : this.animal === 'zebra'
            ? 'zebra_kick'
            : this.animal === 'blue_whale'
              ? 'blue_whale_tail_slap'
              : this.animal === 'elephant'
                ? 'elephant_trunk_swing'
                : null;
    if (kickFxForAnimal == null && this._abilityFx && isKickStyleAbilityFxType(this._abilityFx.type)) {
      this._abilityFx = null;
      this._kickStopFromSpeed = null;
      this._kickLockAngle = null;
    } else if (kickFxForAnimal && this._abilityFx && this._abilityFx.type !== kickFxForAnimal) {
      if (this._abilityFx.type === 'spider_web') {
        stopSpiderWebAbility(this, performance.now(), false);
      } else {
        this._abilityFx = null;
        this._kickStopFromSpeed = null;
        this._kickLockAngle = null;
      }
    }
    if (
      this._abilityFx &&
      this._abilityFx.type === 'charge' &&
      CHARGE_ABILITY_ANIMALS[this.animal] !== this._abilityFx.image
    ) {
      stopChargeAbility(this, performance.now(), false);
    }
    if (this._abilityFx && this._abilityFx.type === 'spider_web' && !playerUsesHoldSpiderWebAbility(this.animal)) {
      stopSpiderWebAbility(this, performance.now(), false);
    }
    if (this._abilityFx && this._abilityFx.type === 'cobra_venom' && !playerUsesHoldCobraVenomAbility(this.animal)) {
      this._abilityFx = null;
      this.abilityActive = false;
      this._cobraVenomBlockedUntilRelease = false;
    }
    if (this._abilityFx && this._abilityFx.type === 'inflate' && !playerUsesHoldInflateAbility(this.animal)) {
      stopInflateAbility(this, performance.now(), false);
    }
    if (this._abilityFx && this._abilityFx.type === 'shell') {
      const shellImg = SHELL_ABILITY_IMAGES[this.animal];
      if (!shellImg || this._abilityFx.image !== shellImg) stopShellAbility(this);
    }
    if (this._abilityFx && this._abilityFx.type === 'extra_boost' && !playerUsesExtraBoostAbility(this.animal)) {
      finishExtraBoostAbility(this, performance.now(), false);
      playerCancelDash(this);
    }
    if (
      this._abilityFx &&
      this._abilityFx.type === 'roar_style' &&
      !playerUsesRoarStyleAbility(this.animal)
    ) {
      finishRoarAbility(this, performance.now(), false);
    } else if (
      this._abilityFx &&
      this._abilityFx.type === 'fox_pull_wave' &&
      !playerUsesFoxPullAbility(this.animal)
    ) {
      finishFoxPullAbility(this, performance.now(), false);
    }
    if (this._abilityFx && this._abilityFx.type === 'yeti_ball' && !playerUsesYetiFreezeAbility(this.animal)) {
      stopYetiHoldWithoutCast(this, performance.now());
    }
    if (this._abilityFx && this._abilityFx.type === 'yeti_freeze' && !playerUsesYetiFreezeAbility(this.animal)) {
      finishYetiFreezeWave(this, performance.now(), false);
    }
    if (!playerUsesCauseWaveAbility(this.animal)) {
      this._causeWaveSlowUntilMs = null;
      this._causeWaveSlowStartMs = null;
      this._causeWaveSmoothRecoverUntilMs = null;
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
    playerTryBeginDash(this, DASH_PEAK_SPEED_TILES, DASH_DURATION_SEC, null);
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
      } else if (!playerIsDashWaterDraining(this)) {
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

    const nowMs = performance.now();
    if (playerHoldStyleAbilityActive(this, nowMs) && playerShouldInterruptHoldAbilitiesForLowWater(this)) {
      playerInterruptHoldAbilities(this, nowMs);
    }
  }

  updateHealth(dt) {
    if (this._died) return;
    if (this._eatPull) {
      this.health = 0;
      this._healthBarShown = false;
      this._healthBarAlpha = 0;
      return;
    }
    const prevHealth = this.health;
    const targetMax = getPlayerMaxHealthTarget(this);
    const prevMax = this.maxHealth;
    const blend = 1 - Math.exp(-HEALTH_MAX_LERP_RATE * dt);
    this.maxHealth += (targetMax - this.maxHealth) * blend;
    if (Math.abs(this.maxHealth - targetMax) < 0.001) this.maxHealth = targetMax;

    const dMax = this.maxHealth - prevMax;
    if (dMax > 0) this.health += dMax;

    const noWater = playerHasNoWaterHealthDrain(this);
    const nowMs = performance.now();
    updatePlayerArcticFreeze(this, game.map, nowMs);
    updatePlayerArcticLandBurn(this, game.map, nowMs);
    updateEntityStunTimer(this, nowMs);
    if (playerIsArcticFrozen(this, nowMs) || playerIsStunned(this, nowMs)) {
      if (this._dashPeakSpeed > 0) playerCancelDash(this);
      entityEnforceCcMoveSpeedLimit(this, game.map, nowMs);
    }
    if (
      playerIsInHoldAbilityOrDive(this, nowMs) &&
      playerShouldInterruptHoldAbilitiesForClimate(this, nowMs)
    ) {
      playerInterruptHoldAbilitiesForClimate(this, nowMs);
    }
    const cobwebSafe = playerSpiderCobwebTerrainBypass(this, game.map);
    const hazard = cobwebSafe ? null : playerTouchesBurnHazard(this, game.map);
    const inWater = playerWaterSourceKind(game.map, this) === 'water';

    if (hazard) {
      if (hazard.type === 'fire' && hazard.fire) {
        const fireScale =
          hazard.fire.sizeScale != null
            ? hazard.fire.sizeScale
            : typeof fireCurrentSizeScale === 'function'
              ? fireCurrentSizeScale(hazard.fire, nowMs)
              : 1;
        playerIgnite(this, nowMs, {
          x: hazard.fire.x,
          y: hazard.fire.y,
          size:
            TILE_SIZE *
            (typeof FIRE_HEIGHT_TILES !== 'undefined' ? FIRE_HEIGHT_TILES : 0.75) *
            fireScale *
            (typeof fireDrawSizeMult === 'function' ? fireDrawSizeMult(hazard.fire) : 1),
          hideFireId: hazard.fire.id
        });
        playerConsumeOverlappingFire(this, game.map);
      } else {
        playerIgnite(this, nowMs, {
          x: this.x,
          y: this.y,
          size: playerFireOverlayWorldSizePx(this),
          hideFireId: null
        });
      }
    } else {
      playerConsumeOverlappingFire(this, game.map);
      if (this._burning && inWater) {
        this._burnExtinguishOnNextTick = true;
      }
    }

    const burning = playerIsBurning(this);

    if (burning) {
      this._thirstDamageNextMs = null;
      this._lavaDamageNextMs = null;
      if (this._burnNextTickMs == null) this._burnNextTickMs = nowMs;
      if (nowMs >= this._burnNextTickMs) {
        while (this._burnNextTickMs <= nowMs) {
          this._burnNextTickMs += LAVA_DAMAGE_INTERVAL_MS;
        }
        if (this._burnExtinguishOnNextTick || nowMs >= this._burnUntilMs) {
          playerExtinguishBurn(this, nowMs);
        } else if (!this._arcticClimateBurn) {
          this._burnWaterDropsThisTick = 0;
          playerStartLavaDamagePulse(this);
        }
      }
    } else if (noWater && !cobwebSafe) {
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
      if (!this._burnFx || this._burnFx.phase === 'fade') {
        this._lavaDrainRemaining = 0;
        this._lavaDrainRate = 0;
        if (this._healthHud) this._healthHud._lockTargetUntilMs = null;
      }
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
    if (this._smoothDamageRemaining > 0 && this._smoothDamageRate > 0) {
      const step = Math.min(this._smoothDamageRemaining, this._smoothDamageRate * dt);
      this.health -= step;
      this._smoothDamageRemaining -= step;
      if (this._smoothDamageRemaining <= 1e-6) {
        this._smoothDamageRemaining = 0;
        this._smoothDamageRate = 0;
        if (this._fatalDrainKiller && this.health <= 0.05 && !this._eatPull) {
          this.health = 0;
          this._healthBarShown = false;
          this._healthBarAlpha = 0;
          if (this._healthHud) {
            this._healthHud.value = 0;
            this._healthHud.target = 0;
            this._healthHud.from = 0;
            this._healthHud._lockTargetUntilMs = null;
          }
          const killer = this._fatalDrainKiller;
          const ability = !!this._fatalDrainFromAbility;
          this._fatalDrainKiller = null;
          this._fatalDrainFromAbility = false;
          playerPreyBeginEatPull(this, killer, performance.now(), { ability: ability });
        }
      }
    }
    if (this._eatPull) {
      this.health = 0;
      this._healthBarShown = false;
      this._healthBarAlpha = 0;
      return;
    }

    updateEntityPoisonTimers(this, nowMs);
    let poisonLost = 0;
    if (playerIsPoisoned(this, nowMs)) {
      const rate =
        this._poisonDrainPerSec != null && this._poisonDrainPerSec > 0
          ? this._poisonDrainPerSec
          : poisonHealthDrainPerSecForDuration(this.maxHealth, POISON_DURATION_MS);
      poisonLost = rate * dt;
      if (poisonLost > 0) this.health -= poisonLost;
    }

    this.health = Math.max(0, Math.min(this.maxHealth, this.health));
    const lost = prevHealth - this.health;
    const healMult = this._healingStoneHealMult > 1 ? this._healingStoneHealMult : 1;
    const onHealingStone = healMult > 1;
    const climateDebuff =
      playerIsArcticFrozen(this, nowMs) ||
      playerIsStunned(this, nowMs) ||
      playerIsArcticLandBurning(this, nowMs);
    const canNormalRegen =
      !burning &&
      !climateDebuff &&
      !noWater &&
      !(this._lavaDrainRemaining > 0) &&
      !(this._smoothDamageRemaining > 0) &&
      !playerIsPoisoned(this, nowMs) &&
      this.health < this.maxHealth;
    if (lost > 1e-4) {
      if (this === game.player) {
        playerNotifyHealthDamage(this, lost);
        const nonPoisonLost = Math.max(0, lost - poisonLost);
        if (nonPoisonLost > 1e-4) cobwebPreyReleaseOnDamage(this, nowMs);
      }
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

    if (this.health <= 0 && !this._died && !this._eatPull && !(this._smoothDamageRemaining > 0)) {
      this.health = 0;
      this._lavaDrainRemaining = 0;
      this._lavaDrainRate = 0;
      if (this._standStillSpawn) {
        worldSpawnHandleDeath(this);
      } else if (this === game.player) {
        die();
      } else {
        this._died = true;
      }
    }
  }

  updateMushroomBushSpeedEnvelope(dt) {
    if (!this._mushroomBushEnvelopePhase) return 1;
    const targetKeep = this._mushroomBushEnvelopeKeep ?? MUSHROOM_BUSH_EDIBLE_DRAG_KEEP;
    const downRate =
      this._mushroomBushEnvelopeDownRate != null
        ? this._mushroomBushEnvelopeDownRate
        : MUSHROOM_BUSH_EDIBLE_ENVELOPE_DOWN_RATE;
    const upRate =
      this._mushroomBushEnvelopeUpRate != null
        ? this._mushroomBushEnvelopeUpRate
        : MUSHROOM_BUSH_EDIBLE_ENVELOPE_UP_RATE;
    let mult = this._mushroomBushSpeedMult ?? 1;
    if (this._mushroomBushEnvelopePhase === 'down') {
      const blend = 1 - Math.exp(-downRate * dt);
      mult += (targetKeep - mult) * blend;
      this._mushroomBushSpeedMult = mult;
      if (Math.abs(mult - targetKeep) < 0.012) {
        this._mushroomBushSpeedMult = targetKeep;
        this._mushroomBushEnvelopePhase = 'up';
      }
    } else if (this._mushroomBushEnvelopePhase === 'up') {
      const blend = 1 - Math.exp(-upRate * dt);
      mult += (1 - mult) * blend;
      this._mushroomBushSpeedMult = mult;
      if (mult >= 0.992) {
        this._mushroomBushSpeedMult = 1;
        this._mushroomBushEnvelopePhase = null;
        this._mushroomBushEnvelopeDownRate = null;
        this._mushroomBushEnvelopeUpRate = null;
      }
    }
    return this._mushroomBushSpeedMult ?? 1;
  }

  _mushroomBushEnvelopeSpeedCap() {
    if (!this._mushroomBushEnvelopePhase) return Infinity;
    const base = this._mushroomBushHitSpeedCap || TILE_SIZE * PLAYER_BASE_MOVE_SPEED_TILES;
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
    if (this._eatPull) {
      this.vx = 0;
      this.vy = 0;
      this.iceVx = 0;
      this.iceVy = 0;
      this.currentMoveSpeed = 0;
      return;
    }
    updatePlayerHoleHide(this, performance.now());
    const holeMul = this._holeIn ? HOLE_MOVE_SPEED_MULT : 1;
    const inflateMoveMult = playerInflateAbilitySpeedMult(this, performance.now());
    const standStillSpawn = !!this._standStillSpawn;

    const moveStartX = this.x;
    const moveStartY = this.y;

    const iceSliding = playerIsIceSliding(this, game.map);
    let abilityKnockLocoBlock = entityAbilityKnockbackBlocksLocomotion(this);
    if (abilityKnockLocoBlock && game.map) {
      entityUpdateAbilityKnockbackFlight(this, dt, game.map);
      this.iceVx = 0;
      this.iceVy = 0;
      this.currentMoveSpeed = Math.hypot(this.vx || 0, this.vy || 0);
      abilityKnockLocoBlock = entityAbilityKnockbackBlocksLocomotion(this);
    }
    let foodDragKeep = 1;
    if (this._foodDragMult != null && this._foodDragMult < 1) {
      foodDragKeep = Math.min(foodDragKeep, this._foodDragMult);
      this._foodDragMult = null;
    }
    const mushroomKeep = this.updateMushroomBushSpeedEnvelope(dt);
    foodDragKeep = Math.min(foodDragKeep, mushroomKeep);
    foodDragKeep = Math.min(
      foodDragKeep,
      entityCobwebPreySpeedMult(this, performance.now())
    );
    this._applyMushroomBushEnvelopeSpeed(iceSliding);

    const kickLock = playerKickAbilityLocksMove(this);
    const causeWaveRecover = playerCauseWaveSmoothRecoverActive(this);
    if (playerHoldAbilityBlocksDash(this)) {
      if (playerIsDashActive(this)) playerCancelDash(this);
    } else if (
      !standStillSpawn &&
      game.mouseLeftHeld &&
      !iceSliding &&
      !kickLock &&
      !abilityKnockLocoBlock
    ) {
      this.dash();
    }

    if (playerIsDashActive(this) && !abilityKnockLocoBlock) {
      this._dashElapsed += dt;
      const dashDur = playerDashDurationSec(this);
      if (this._dashElapsed >= dashDur) {
        const extraBoost = playerExtraBoostActive(this);
        this._dashPeakSpeed = 0;
        this._dashElapsed = 0;
        this._dashMoveBlend = 0;
        this._dashWaterRemaining = 0;
        this._dashDurationSec = 0;
        this._dashRampUpSec = 0;
        this._dashRechargeUntilMs = performance.now() + DASH_WATER_COOLDOWN_SEC * 1000;
        if (extraBoost) finishExtraBoostAbility(this, performance.now(), true);
        if (!iceSliding) {
          this.vx = 0;
          this.vy = 0;
        }
      } else {
        const factor = playerDashSpeedFactor(this._dashElapsed, dashDur, playerDashRampUpSec(this));
        const effectiveFactor = factor * foodDragKeep * inflateMoveMult;
        this._dashMoveBlend = factor;
        if (iceSliding && playerExtraBoostActive(this)) {
          const speed = this._dashPeakSpeed * effectiveFactor * holeMul;
          this.iceVx = this._dashDirX * speed;
          this.iceVy = this._dashDirY * speed;
          if (speed > 0.5) {
            this.iceVelPhiPrev = Math.atan2(this.iceVy, this.iceVx);
          }
          this.currentMoveSpeed = speed;
        } else if (!iceSliding && !causeWaveRecover) {
          let vx = this._dashDirX * this._dashPeakSpeed * effectiveFactor * holeMul;
          let vy = this._dashDirY * this._dashPeakSpeed * effectiveFactor * holeMul;
          if (
            !playerIgnoresRiverCurrent(this.animal) &&
            !playerSpiderCobwebTerrainBypass(this, game.map)
          ) {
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
        } else if (!iceSliding && causeWaveRecover) {
          this._dashMoveBlend = 0;
        }
      }
    } else {
      this._dashMoveBlend = 0;
    }

    // Apply dash velocity after intersection brake so a dash can coast like a walk.

    const aim = gameMouseAimWorld();
    const targetX = aim ? aim.x : this.x;
    const targetY = aim ? aim.y : this.y;
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const distRaw = Math.hypot(dx, dy);
    const dist = standStillSpawn ? 0 : distRaw;
    const deadZone = 1;
    const alignThreshold = 0.35;

    let angleDiff = Math.PI;
    if (game.mouseInitialized && dist > deadZone) {
      const targetAngle = Math.atan2(dy, dx) - Math.PI / 2;
      angleDiff = targetAngle - this.angle;
      while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
      while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    }

    const ignoresRiver =
      playerIgnoresRiverCurrent(this.animal) || playerSpiderCobwebTerrainBypass(this, game.map);
    const inRiver = game.map.isInRiver(this.x, this.y);
    const dashDecay = !iceSliding && !ignoresRiver && inRiver && !playerIsDashActive(this) ? 0.3 : 0.94;
    if (!kickLock && !iceSliding && !playerIsDashActive(this)) {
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
      if (applyPush && !isDashing && !kickLock && !abilityKnockLocoBlock) {
        this.x += current.vx * dt;
        this.y += current.vy * dt;
      }
    } else {
      this._riverCurrentHillBlocked = false;
    }

    const transitionWidth = this.size * 2;
    const useIceSlide = iceSliding;
    const extraBoostOnIce = useIceSlide && playerExtraBoostActive(this);
    const dashBlend =
      this._dashMoveBlend > 0 && (!useIceSlide || extraBoostOnIce) && !causeWaveRecover
        ? this._dashMoveBlend
        : 0;

    // 1. First rotate towards cursor (nose points toward mouse)
    if (
      !standStillSpawn &&
      !kickLock &&
      !abilityKnockLocoBlock &&
      game.mouseInitialized &&
      dist > 1
    ) {
      const rotSpeed = PLAYER_ROTATION_SPEED;
      this.angle += angleDiff * (1 - Math.exp(-rotSpeed * dt));
    }
    updatePlayerHillPinchBrake(this, game.map, dt);

    if (iceSliding) {
      this.vx = 0;
      this.vy = 0;
    } else if (!kickLock && !abilityKnockLocoBlock) {
      entityEnforceCcMoveSpeedLimit(this, game.map, performance.now());
      this._applyMushroomBushEnvelopeSpeed(false);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    // 2. Then move in the direction the player is facing
    // Only require alignment when standing still (avoids "leap to the side"); when moving, keep going
    const aligned = dist <= deadZone || this.movedTowardCursor || Math.abs(angleDiff) < alignThreshold;
    const nx = Math.cos(this.angle + Math.PI / 2);
    const ny = Math.sin(this.angle + Math.PI / 2);
    let targetVx = 0;
    let targetVy = 0;
    let landTargetSpeed = 0;

    if (kickLock) {
      this.movedTowardCursor = false;
      applyKickAbilityDecel(this, dt, useIceSlide);
    } else if (!abilityKnockLocoBlock && dist > deadZone && (useIceSlide || aligned)) {
      const excess = dist - deadZone;
      const t = Math.min(1, excess / transitionWidth);
      const smoothFactor = t * t * (3 - 2 * t);
      let terrainSlow = getPlayerTerrainSpeedMultiplier(this, game.map);
      const chargeMult = playerChargeAbilitySpeedMult(this);
      const inflateSpeedMult = inflateMoveMult;
      const shellSpeedMult = playerShellAbilitySpeedMult(this);
      const webSpeedMult = playerSpiderWebAbilitySpeedMult(this);
      const cobraVenomSpeedMult = playerCobraVenomAbilitySpeedMult(this);
      const yetiSnowMult = playerYetiSnowballFormSpeedMult(this, performance.now());
      const preySpeedMult = entityCobwebPreySpeedMult(this, performance.now());
      const arcticFreezeMult = playerClimateDebuffSpeedMult(this, performance.now());
      let maxSpeed =
        TILE_SIZE *
        PLAYER_BASE_MOVE_SPEED_TILES *
        smoothFactor *
        terrainSlow *
        foodDragKeep *
        chargeMult *
        inflateSpeedMult *
        shellSpeedMult *
        webSpeedMult *
        cobraVenomSpeedMult *
        yetiSnowMult *
        preySpeedMult *
        arcticFreezeMult *
        holeMul; // px/s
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
      if (useIceSlide && playerIceSlideBoostActive(this, game.map)) {
        landTargetSpeed *= ICE_SLIDE_BOOST_SPEED_MULT;
      }
      targetVx = nx * targetSpeed;
      targetVy = ny * targetSpeed;
      this.movedTowardCursor = true;
    } else if (!useIceSlide) {
      this.movedTowardCursor = false;
    }

    if (kickLock) {
      /* Decel already applied above. */
    } else if (abilityKnockLocoBlock) {
      /* Bite-flight integrator already moved the player this frame. */
    } else if (useIceSlide) {
      const iceSlideBoost = playerIceSlideBoostActive(this, game.map);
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
      const speedCap =
        (landTargetSpeed > 0 ? landTargetSpeed : ICE_REF_SPEED * holeMul) * foodDragKeep;
      const atSpeedCap = v0 >= speedCap;

      const F2 =
        dist > deadZone && landTargetSpeed > 0 && !atSpeedCap && !this._hillPinchBraking
          ? landTargetSpeed * ICE_F2_SCALE * (iceSlideBoost ? ICE_SLIDE_BOOST_F2_MULT : 1)
          : 0;
      const F1 = v0 > 0.5 ? ICE_F1 * (v0 / ICE_REF_SPEED) : 0;
      const forceMag = F2 - F1;

      const ax = a0 * Math.cos(phi0) + forceMag * Math.cos(phi1);
      const ay = a0 * Math.sin(phi0) + forceMag * Math.sin(phi1);

      const prevVx = this.iceVx;
      const prevVy = this.iceVy;
      const redirect = ICE_V0_REDIRECT * (iceSlideBoost ? ICE_SLIDE_BOOST_V0_REDIRECT_MULT : 1);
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

        const steerRate =
          ICE_VEL_STEER_RATE * (iceSlideBoost ? ICE_SLIDE_BOOST_STEER_RATE_MULT : 1);
        const velSteer = (1 - Math.exp(-steerRate * dt)) * this.iceSteerFade;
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
      if (extraBoostOnIce && this._dashMoveBlend > 0 && !kickLock) {
        const dashSpeed =
          this._dashPeakSpeed * this._dashMoveBlend * foodDragKeep * holeMul * inflateMoveMult;
        this.iceVx = this._dashDirX * dashSpeed;
        this.iceVy = this._dashDirY * dashSpeed;
        this.iceVelPhiPrev = Math.atan2(this.iceVy, this.iceVx);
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
          if (dashBlend > 0 && !this._hillPinchBraking) {
            const dashFloor =
              (this._dashPeakSpeed || TILE_SIZE * DASH_PEAK_SPEED_TILES) *
              dashBlend *
              foodDragKeep *
              holeMul *
              inflateMoveMult;
            this.currentMoveSpeed = Math.max(this.currentMoveSpeed, Math.min(targetSpeed, dashFloor));
          }
          const acceleration = this._hillPinchBraking ? 0 : targetSpeed * 12;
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
        if (dashBlend > 0 && !this._hillPinchBraking) {
          const dashFloor =
            (this._dashPeakSpeed || TILE_SIZE * DASH_PEAK_SPEED_TILES) *
            dashBlend *
            foodDragKeep *
            holeMul *
            inflateMoveMult;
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

    this._hillBodyCacheKey = null;
    this._hillBodyCache = null;

    let px = this.x;
    let py = this.y;
    const causeWaveCarriedMs = performance.now();
    const causeWaveCarried = entityAbilityDisplacementActive(this, causeWaveCarriedMs);
    const holeCollisionPassthrough = entityHoleCollisionPassthrough(this);
    const phaseObstacles = playerPhasesObstacles(this);
    if (this.animal === 'spider' && game.map) {
      const onCobweb = playerSpiderCobwebTerrainBypass(this, game.map);
      if (onCobweb) {
        this._spiderCobwebUnstuck = false;
      } else if (this._spiderOnCobwebPrev || this._spiderCobwebUnstuck) {
        if (playerSpiderIllegalObstacleOverlap(this, game.map)) this._spiderCobwebUnstuck = true;
      }
    }
    if (game.map && !holeCollisionPassthrough) playerTryStartHillUnstuck(this, game.map);
    const diveObstacleUnstuck = playerSmoothObstacleUnstuckActive(this);
    if (this._spiderCobwebUnstuck && !holeCollisionPassthrough) {
      playerApplySpiderCobwebUnstuck(this, dt);
      px = this.x;
      py = this.y;
    } else if (playerDiveObstacleUnstuckActive(this) && !holeCollisionPassthrough) {
      playerApplyDiveUnstuck(this, dt);
      px = this.x;
      py = this.y;
    }
    if (!holeCollisionPassthrough) {
    if (
      !phaseObstacles &&
      !diveObstacleUnstuck &&
      !playerIsDragonTier(this.animal) &&
      !playerSpiderCobwebTerrainBypass(this, game.map)
    ) {
      const hillR = getPlayerHillContourRadius(this);
      const hillOpts = getPlayerHillCollisionOpts(this.animal);
      const hillBodies = getCachedPlayerHillBodies(
        this,
        game.map,
        moveStartX,
        moveStartY,
        hillR + 80,
        hillOpts
      );
      let dx = px - moveStartX;
      let dy = py - moveStartY;
      const cur = game.map.getRiverCurrent(moveStartX, moveStartY, false);
      const cmag = Math.hypot(cur.vx || 0, cur.vy || 0);
      const dashing = playerIsDashActive(this);
      if (this._riverHillPinched && !dashing && cmag > 1e-6) {
        const cnx = cur.vx / cmag;
        const cny = cur.vy / cmag;
        const along = dx * cnx + dy * cny;
        if (along < 0) {
          dx -= cnx * along;
          dy -= cny * along;
        }
      }
      const destPinched = (sx, sy) =>
        typeof circlePinchedByBodies === 'function' &&
        circlePinchedByBodies(sx, sy, hillR, hillBodies);
      const startPinched = destPinched(moveStartX, moveStartY);
      const clip = clipDisplacementAgainstBodies(moveStartX, moveStartY, dx, dy, hillR, hillBodies);
      px = moveStartX + clip.dx;
      py = moveStartY + clip.dy;
      if (destPinched(px, py) || startPinched) holdPlayerInHillPinch(this, px, py);
      else clearPlayerHillPinchHold(this);
      this._hillPinchFrozen = !!this._hillPinchBraking && this.currentMoveSpeed < 4;
    }
    if (
      !causeWaveCarried &&
      !phaseObstacles &&
      !diveObstacleUnstuck &&
      !this._hillPinchFrozen &&
      !playerIgnoresMushroomBushCollision(this.animal)
    ) {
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
    if (
      !causeWaveCarried &&
      !phaseObstacles &&
      !diveObstacleUnstuck &&
      !this._hillPinchFrozen &&
      typeof FoodSystem !== 'undefined'
    ) {
      const destructEdibleResolved = FoodSystem.resolvePlayerDestructibleEdibleFoodCollision(
        game.map,
        px,
        py,
        this,
        iceSliding,
        dt,
        moveStartX,
        moveStartY
      );
      px = destructEdibleResolved.x;
      py = destructEdibleResolved.y;
    }
    if (
      !causeWaveCarried &&
      !phaseObstacles &&
      !diveObstacleUnstuck &&
      !this._hillPinchFrozen &&
      typeof SnailSystem !== 'undefined' &&
      SnailSystem.resolvePlayerSnailCollision
    ) {
      const snailResolved = SnailSystem.resolvePlayerSnailCollision(
        game.map,
        px,
        py,
        this,
        iceSliding,
        dt,
        moveStartX,
        moveStartY
      );
      px = snailResolved.x;
      py = snailResolved.y;
    }
    if (
      !phaseObstacles &&
      !diveObstacleUnstuck &&
      !this._hillPinchFrozen &&
      !this._standStillSpawn
    ) {
      const spawnResolved = worldSpawnResolvePlayerCollision(
        game.map,
        px,
        py,
        this,
        iceSliding,
        dt,
        moveStartX,
        moveStartY
      );
      px = spawnResolved.x;
      py = spawnResolved.y;
    }
    if (
      !causeWaveCarried &&
      !phaseObstacles &&
      !diveObstacleUnstuck &&
      !this._hillPinchFrozen &&
      !playerIgnoresHealingStoneCollision(this, game.map)
    ) {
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
    if (
      !causeWaveCarried &&
      !phaseObstacles &&
      !diveObstacleUnstuck &&
      !this._hillPinchFrozen &&
      typeof FoodSystem !== 'undefined'
    ) {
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
    if (
      !standStillSpawn &&
      !phaseObstacles &&
      playerChargeAbilityActive(this) &&
      playerUsesRammerAbility(this.animal)
    ) {
      this.x = px;
      this.y = py;
      const rammerNowMs = performance.now();
      if (updateRammerChargeHitsForAttacker(this, rammerNowMs, moveStartX, moveStartY)) {
        rammerStopChargeAfterHit(this, rammerNowMs);
      }
    }
    }
    this.x = px;
    this.y = py;

    // Bounds
    this.x = Math.max(this.size, Math.min(game.map.width - this.size, this.x));
    this.y = Math.max(this.size, Math.min(game.map.height - this.size, this.y));

    if (this.animal === 'spider' && game.map) {
      this._spiderOnCobwebPrev = playerSpiderCobwebTerrainBypass(this, game.map);
    }
    if (!holeCollisionPassthrough) {
      tryTrapEntityInCobweb(this, game.map);
      updateEntityCobwebPrey(this, performance.now(), dt);
    }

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
    if (this._standStillSpawn) {
      if (this.diving) playerStopDive(this);
      updateDiveVisualAlpha(this, dt);
    } else {
      this.updateDiving(dt);
    }
  }

  updateDiving(dt) {
    const climateNow = performance.now();
    if (playerClimateBlocksHoldInput(this, climateNow) && playerIsInHoldAbilityOrDive(this, climateNow)) {
      playerInterruptHoldAbilitiesForClimate(this, climateNow);
    }
    if (this._died) {
      if (this.diving) playerStopDive(this);
      updateDiveVisualAlpha(this, dt);
      return;
    }
    if (this._moleDigging) {
      const held = playerAbilityInputHeld();
      const onLand = playerMoleCanDig(game.map, this);
      if (!held || !onLand) {
        playerStopDive(this, null, { blockUntilRelease: !!(held && !onLand) });
      } else {
        const step = dt != null && dt > 0 ? dt : 1 / 60;
        this.breath = Math.max(0, this.breath - (100 / MOLE_DIG_DURATION_SEC) * step);
        if (this.breath <= 0) {
          this.breath = 0;
          playerStopDive(this, null, { blockUntilRelease: true });
        }
      }
      updateDiveVisualAlpha(this, dt);
      return;
    }
    const rightHeld = playerWantsDive();
    if (this.diving) {
      if (!rightHeld) {
        playerStopDive(this);
      } else if (!playerIsInDiveWater(this, game.map)) {
        playerStopDive(this, null, { leftWater: true });
      } else {
        this.breath = Math.max(0, this.breath - getDivingAirDrainPerSec(this.animal) * dt);
        if (this.breath <= 0) {
          this.breath = 0;
          playerStopDive(this);
        }
      }
    } else if (rightHeld && playerCanStartDive(this, game.map)) {
      playerStartDive(this);
    } else if (
      this.animal === 'mole' &&
      playerAbilityInputHeld() &&
      !this._digBlockedUntilRelease &&
      !playerClimateBlocksHoldInput(this, climateNow) &&
      playerMoleCanDig(game.map, this) &&
      !abilityInputDelayBlocksAction(climateNow)
    ) {
      tryStartMoleDig(this);
    }
    updateDiveVisualAlpha(this, dt);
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
    const holeVis = playerHoleShown(this, performance.now());
    if (holeVis <= 0.012) return;
    const sx = (this.x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (this.y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const holeSink = (1 - holeVis) * HOLE_SINK_PX;
    const poseHole = () => {
      ctx.translate(sx, sy + holeSink);
      if (holeVis < 0.999) ctx.scale(holeVis, holeVis);
    };
    const img = PlayerSprite.getImage(this.animal);
    const imgW = img
      ? img.naturalWidth || img.width
      : PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH;
    const imgH = img ? img.naturalHeight || img.height : MOUSE_SPRITE_REF_HEIGHT;
    const visualTiles = getPlayerEffectiveVisualTileScale(this);
    const pullScale = this._eatPull ? playerPreyEatPullVisualScale(this, performance.now()) : 1;
    const tileOnScreen = TILE_SIZE * camera.scale;
    const drawH = tileOnScreen * visualTiles * pullScale;
    const drawW = drawH * (imgW / imgH);
    const scale = drawH / imgH;
    const inflateScaleMult = getPlayerInflateScale(this, performance.now());
    const innerRadius =
      computePlayerBodyRadiusScreenPx(this.animal, visualTiles, imgH, camera.scale) *
      inflateScaleMult *
      pullScale;
    const ringThickness =
      computePlayerContourRingThicknessScreenPx(timeSec, camera.scale, this.animal) *
      inflateScaleMult *
      pullScale;
    const outerRadius = innerRadius + ringThickness;
    const imgOffsetX = -(imgW / 2) * scale;
    const imgOffsetY = -(imgH / 2) * scale;
    const ringOffSprite =
      typeof getPlayerContourRingOffsetSpritePx === 'function'
        ? getPlayerContourRingOffsetSpritePx(this.animal)
        : { x: 0, y: 0 };
    const ringOffset = { x: ringOffSprite.x * scale, y: ringOffSprite.y * scale };
    const deathAlpha = this._died && this._deathDrawAlpha != null ? this._deathDrawAlpha : 1;
    if (deathAlpha <= 0.01) return;
    const diveAlpha = this._diveVisualAlpha != null ? this._diveVisualAlpha : 0;
    const animalAlpha = deathAlpha * (1 - diveAlpha);
    const bubbleAlpha = deathAlpha * diveAlpha;
    const climateNowDraw = performance.now();
    const octoBlend =
      this.animal === 'octopus' ? octopusDisguiseBlend(this, climateNowDraw) : null;

    if (animalAlpha > 0.001) {
      ctx.save();
      ctx.globalAlpha = animalAlpha;
      ctx.globalCompositeOperation = 'source-over';
      poseHole();
      const bodyAng =
        this._kickLockAngle != null &&
        this._abilityFx &&
        this._abilityFx.type === SCRATCHER_FX_TYPE
          ? this._kickLockAngle
          : this.angle;
      ctx.rotate(bodyAng);

      let contourColor = game.map
        ? game.map.getPlayerContourColor(this.x, this.y, this)
        : '#09992f';
      const localViewer = typeof game !== 'undefined' ? game.player : null;
      if (localViewer && this !== localViewer) {
        const relTint = viewerClientContourColorForEntity(localViewer, this);
        if (relTint) contourColor = relTint;
      }
      if (playerSpiderOnCobweb(this, game.map)) contourColor = SPIDER_WEB_CONTOUR_ON_COBWEB;
      const auraAlpha = this._healingStoneAuraAlpha != null ? this._healingStoneAuraAlpha : 0;
      const poisonAuraAlpha = entityPoisonAuraAlpha(this, timeSec, performance.now());
      contourColor = entityPoisonContourColor(contourColor, this, timeSec, performance.now());

      if (playerIceSlideBoostActive(this, game.map)) {
        const iceSpeed = Math.hypot(this.iceVx || 0, this.iceVy || 0);
        drawIceSlideBoostCircles(ctx, outerRadius, timeSec, iceSpeed);
      }
      if (
        !playerYetiHideContourRing(this, performance.now()) &&
        !(octoBlend && octoBlend.hideContour)
      ) {
        ctx.save();
        ctx.translate(ringOffset.x, ringOffset.y);
        ctx.fillStyle = contourColor;
        ctx.beginPath();
        ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
        ctx.arc(0, 0, innerRadius, 0, Math.PI * 2, true);
        ctx.fill('evenodd');
        if (auraAlpha > 0.001) {
          drawHealingStoneContactAuraRing(ctx, outerRadius, ringThickness, auraAlpha);
        }
        ctx.restore();
      }

      const sprite = PlayerSprite.getImage(this.animal);
      const inflateFx = playerInflateAbilityActive(this) ? this._abilityFx : null;
      const shellFx = !inflateFx && playerShellAbilityActive(this) ? this._abilityFx : null;
      const chargeImgName = CHARGE_ABILITY_ANIMALS[this.animal];
      const chargeImg =
        !inflateFx && !shellFx && playerChargeAbilityActive(this) && chargeImgName
          ? AbilityImages.get(chargeImgName)
          : null;
      let spriteDrawX = imgOffsetX;
      let spriteDrawY = imgOffsetY;
      let spriteDrawW = drawW;
      let spriteDrawH = drawH;
      if (inflateFx) {
        const drawImg = playerInflateDrawUsesAbilityImage(inflateFx)
          ? AbilityImages.get(PUFFERFISH_INFLATE_IMAGE)
          : sprite;
        spriteDrawW = drawW * inflateScaleMult;
        spriteDrawH = drawH * inflateScaleMult;
        spriteDrawX = imgOffsetX - (spriteDrawW - drawW) / 2;
        spriteDrawY = imgOffsetY - (spriteDrawH - drawH) / 2;
        if (drawImg) {
          ctx.drawImage(drawImg, spriteDrawX, spriteDrawY, spriteDrawW, spriteDrawH);
        }
      } else if (shellFx) {
        const shellImg = AbilityImages.get(shellFx.image);
        const shellNow = performance.now();
        const crabContourRing =
          this.animal === 'crab' && crabShellTuckNeedsRingOnTop(shellFx, shellNow)
            ? { contourColor, ringOffset, innerRadius, outerRadius }
            : null;
        drawPlayerShellSprite(
          ctx,
          shellFx,
          this.animal,
          sprite,
          shellImg,
          imgOffsetX,
          imgOffsetY,
          drawW,
          drawH,
          shellNow,
          crabContourRing
        );
        spriteDrawX = imgOffsetX;
        spriteDrawY = imgOffsetY;
        spriteDrawW = drawW;
        spriteDrawH = drawH;
      } else if (this.animal === 'cobra' && playerCobraVenomAbilityActive(this)) {
        const cobraNow = performance.now();
        const venomAb = AbilityImages.get(COBRA_VENOM_ABILITY_IMAGE);
        drawCobraVenomAbilitySprite(
          ctx,
          sprite,
          venomAb,
          imgOffsetX,
          imgOffsetY,
          drawW,
          drawH,
          this._abilityFx,
          cobraNow
        );
      } else if (chargeImg) {
        ctx.drawImage(chargeImg, imgOffsetX, imgOffsetY, drawW, drawH);
      } else if (playerUsesYetiFreezeAbility(this.animal)) {
        const yetiNow = performance.now();
        const snowBlend = playerYetiSnowballFormBlend(this, yetiNow);
        const holdFx = playerYetiHoldActive(this) ? this._abilityFx : null;
        const holdPhase = holdFx ? holdFx.phase : null;
        const blendingOut = this._yetiFormBlendOutMs != null;
        const snowTileScale = visualTiles * YETI_SNOWBALL_FORM_VISUAL_TILE_RATIO;
        const snowDrawH = tileOnScreen * snowTileScale;
        const snowDrawW = snowDrawH * (imgW / imgH);
        const snowOffsetX = imgOffsetX + (drawW - snowDrawW) / 2;
        const snowOffsetY = imgOffsetY + (drawH - snowDrawH) / 2;

        const drawYetiBody = (alpha) => {
          if (!(alpha > 0.001) || !sprite) return;
          ctx.save();
          ctx.globalAlpha *= alpha;
          ctx.drawImage(sprite, imgOffsetX, imgOffsetY, drawW, drawH);
          ctx.restore();
        };

        const drawHoldSnowball = (alpha) => {
          if (!(alpha > 0.001)) return;
          let snowImg =
            typeof FoodImages !== 'undefined' ? FoodImages.get('snowball') : null;
          if (!snowImg && typeof FoodImages !== 'undefined') {
            FoodImages.request('snowball');
            snowImg = FoodImages.get('snowball');
          }
          ctx.save();
          ctx.globalAlpha *= alpha;
          if (snowImg) {
            ctx.drawImage(snowImg, snowOffsetX, snowOffsetY, snowDrawW, snowDrawH);
          } else {
            ctx.fillStyle = '#f4f8fc';
            ctx.beginPath();
            ctx.ellipse(
              snowOffsetX + snowDrawW / 2,
              snowOffsetY + snowDrawH / 2,
              snowDrawW / 2,
              snowDrawH / 2,
              0,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
          ctx.restore();
        };

        if (blendingOut) {
          drawYetiBody(1 - snowBlend);
          drawHoldSnowball(snowBlend);
        } else if (holdPhase === 'snowball') {
          drawHoldSnowball(Math.max(snowBlend, 0.02));
        } else if (holdPhase === 'hold') {
          drawYetiBody(1);
        } else if (sprite) {
          ctx.drawImage(sprite, imgOffsetX, imgOffsetY, drawW, drawH);
        } else {
          ctx.fillStyle = this.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, drawW / 2, drawH / 2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (sprite) {
        if (octoBlend && octoBlend.disguise > 0.001) {
          drawOctopusDisguiseProp(ctx, this, outerRadius, timeSec, octoBlend.disguise);
        }
        if (!octoBlend || octoBlend.octopus > 0.001) {
          ctx.save();
          if (octoBlend) ctx.globalAlpha *= octoBlend.octopus;
          ctx.drawImage(sprite, imgOffsetX, imgOffsetY, drawW, drawH);
          ctx.restore();
        }
      } else {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, drawW / 2, drawH / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (playerSpiderWebAbilityActive(this)) {
        drawSpiderWebTailPulses(ctx, innerRadius, outerRadius, timeSec);
      }
      drawEntityCobwebPreyOverlay(
        ctx,
        this,
        camera,
        outerRadius,
        animalAlpha,
        performance.now()
      );
      const dmgFlash = getEntityDamageFlashAlpha(this, performance.now());
      if (dmgFlash > 0.001) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        drawEntityDamageFlashRing(ctx, 0, 0, innerRadius, dmgFlash * animalAlpha);
        ctx.restore();
      }
      if (auraAlpha > 0.001) {
        ctx.save();
        ctx.translate(ringOffset.x, ringOffset.y);
        drawHealingStoneContactAuraMask(
          ctx,
          outerRadius,
          ringThickness,
          spriteDrawX - ringOffset.x,
          spriteDrawY - ringOffset.y,
          spriteDrawW,
          spriteDrawH,
          auraAlpha
        );
        ctx.restore();
      }
      if (poisonAuraAlpha > 0.001) {
        ctx.save();
        ctx.translate(ringOffset.x, ringOffset.y);
        drawPoisonContactAuraMask(
          ctx,
          outerRadius,
          ringThickness,
          spriteDrawX - ringOffset.x,
          spriteDrawY - ringOffset.y,
          spriteDrawW,
          spriteDrawH,
          poisonAuraAlpha
        );
        ctx.restore();
      }
      const climateNow = performance.now();
      if (playerIsArcticFrozen(this, climateNow)) {
        ctx.save();
        ctx.translate(ringOffset.x, ringOffset.y);
        drawArcticFreezeContactAuraMask(
          ctx,
          outerRadius,
          ringThickness,
          spriteDrawX - ringOffset.x,
          spriteDrawY - ringOffset.y,
          spriteDrawW,
          spriteDrawH,
          1
        );
        ctx.restore();
        ctx.save();
        const freezeElapsed =
          this._arcticFreezeAuraStartMs != null
            ? Math.max(0, (climateNow - this._arcticFreezeAuraStartMs) / 1000)
            : 0;
        drawArcticFreezeCircles(
          ctx,
          ccAuraPulseLayoutRadiusPx(outerRadius),
          freezeElapsed,
          animalAlpha,
          ARCTIC_FREEZE_DOT_FILL
        );
        ctx.restore();
      } else if (playerIsStunned(this, climateNow)) {
        ctx.save();
        const stunElapsed =
          this._stunAuraStartMs != null
            ? Math.max(0, (climateNow - this._stunAuraStartMs) / 1000)
            : 0;
        drawStunCircles(
          ctx,
          ccAuraPulseLayoutRadiusPx(outerRadius),
          stunElapsed,
          animalAlpha,
          STUN_DOT_FILL
        );
        ctx.restore();
      }
      ctx.restore();
    }

    if (bubbleAlpha > 0.001) {
      ctx.save();
      ctx.globalAlpha = bubbleAlpha;
      poseHole();
      ctx.rotate(this.angle);
      drawPlayerDivingCircles(ctx, innerRadius, timeSec, 1, this._diveBubbleFill);
      if (this.animal === 'blue_whale') drawBlueWhaleDiveDot(ctx, scale);
      if (this.animal === 'killer_whale') drawKillerWhaleDiveDot(ctx, scale);
      if (this.animal === 'shark') drawSharkDiveFin(ctx, scale);
      ctx.restore();
    }

    if (
      holeVis > 0.9 &&
      !this._died &&
      !this.diving &&
      playerUsesWaterSystem(this) &&
      this.water <= WATER_LOW_THRESHOLD
    ) {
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

    if (holeVis > 0.9) drawPlayerHealthBar(ctx, this, camera, timeSec);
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

/** On a hill body while the ground tile is river/lake/water-spot — no water move slow. */
function playerIgnoresWaterSlowdownOnHill(player, map) {
  if (!player || !map || !playerIsOnHill(player, map)) return false;
  if (map.isOnLakeIsland(player.x, player.y)) return false;
  if (map.isLava(player.x, player.y)) return false;
  if (map.getBiomeCached(player.x, player.y) === BIOMES.MUD) return false;
  return (
    map.isInRiver(player.x, player.y) ||
    map.isInWaterSpot(player.x, player.y) ||
    map.isInWaterOrLavaMainArea(player.x, player.y)
  );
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
    return {
      skipNonRockHills: true,
      skipRocks: false,
      skipCobwebs: animal === 'spider'
    };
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

function getPlayerHillContourRadius(player) {
  if (typeof computePlayerContourRadiusWorld !== 'function') return TILE_SIZE;
  let r = computePlayerContourRadiusWorld(
    player.animal,
    player.xp ?? 0,
    TILE_SIZE,
    undefined,
    getPlayerEffectiveVisualTileScale(player)
  );
  if (typeof getPlayerInflateScale === 'function') {
    r *= getPlayerInflateScale(player, performance.now());
  }
  return r;
}

function playerHillOverlapPushAt(player, map, x, y) {
  if (!player || !map || typeof map.getHillOverlapPush !== 'function') return { dx: 0, dy: 0 };
  return map.getHillOverlapPush(
    x,
    y,
    getPlayerHillContourRadius(player),
    getPlayerHillCollisionOpts(player.animal)
  );
}

function playerForbiddenHillOverlap(player, map) {
  if (!player || !map || typeof map.isPointOnHillOrRock !== 'function') return false;
  if (playerIsDragonTier(player.animal) || playerPhasesObstacles(player)) return false;
  if (playerSpiderCobwebTerrainBypass(player, map)) return false;
  if (playerClimbsRocks(player.animal)) return false;
  const x = player.x;
  const y = player.y;
  if (CLIMB_HILL_ONLY_ANIMALS.has(player.animal)) {
    if (!map.isPointOnHillOrRock(x, y, true)) return false;
    return !map.isPointOnHillOrRock(x, y, false);
  }
  if (playerClimbsTerrain(player.animal)) return false;
  return map.isPointOnHillOrRock(x, y, true);
}

function playerTryStartHillUnstuck(player, map) {
  if (!player || !map || playerDiveUnstuckActive(player)) return;
  if (playerIsDragonTier(player.animal) || playerPhasesObstacles(player)) return;
  if (playerSpiderCobwebTerrainBypass(player, map)) return;
  if (playerForbiddenHillOverlap(player, map)) {
    const push = playerHillOverlapPushAt(player, map, player.x, player.y);
    if (Math.hypot(push.dx || 0, push.dy || 0) >= 0.45) player._diveUnstuck = true;
  }
}

function playerHillOverlapMagAt(player, map, x, y) {
  const push = playerHillOverlapPushAt(player, map, x, y);
  return Math.hypot(push.dx || 0, push.dy || 0);
}

/** Two (or more) hills leave no legal circle — one-pass push still overlaps. */
function playerIsHillPinchedAt(player, map, x, y) {
  const push = playerHillOverlapPushAt(player, map, x, y);
  const mag = Math.hypot(push.dx || 0, push.dy || 0);
  if (mag < 0.45) return false;
  const after = playerHillOverlapMagAt(player, map, x + (push.dx || 0), y + (push.dy || 0));
  return after > 0.7;
}

const HILL_PINCH_CHECK_INTERVAL_MS = 48;

function hillOptsCacheKey(hillOpts) {
  if (!hillOpts) return '';
  return (
    (hillOpts.skipNonRockHills ? 'h' : '') +
    (hillOpts.skipRocks ? 'r' : '') +
    (hillOpts.skipCobwebs ? 'w' : '')
  );
}

/** Per-frame cache for collectHillBodiesNear (move + pinch share one query). */
function getCachedPlayerHillBodies(player, map, x, y, radiusPx, hillOpts) {
  if (!player || !map || typeof map.collectHillBodiesNear !== 'function') return [];
  const frame = game._simFrame | 0;
  const cacheKey =
    frame +
    ':' +
    Math.round(x * 0.05) +
    ':' +
    Math.round(y * 0.05) +
    ':' +
    Math.round(radiusPx * 0.05) +
    ':' +
    hillOptsCacheKey(hillOpts);
  if (player._hillBodyCacheKey === cacheKey && player._hillBodyCache) {
    return player._hillBodyCache;
  }
  let bodies = map.collectHillBodiesNear(x, y, radiusPx, hillOpts);
  if (player.animal === 'spider') {
    bodies = bodies.filter((b) => !b.cobweb);
  }
  player._hillBodyCacheKey = cacheKey;
  player._hillBodyCache = bodies;
  return bodies;
}

/** True only while overlapping two hills you cannot fit between. */
function playerAtTwoHillIntersection(player, map) {
  if (!player || !map || typeof map.collectHillBodiesNear !== 'function') return false;
  if (typeof circlePinchedByBodies !== 'function') return false;
  const hillR = getPlayerHillContourRadius(player);
  const hillOpts = getPlayerHillCollisionOpts(player.animal);
  const bodies = getCachedPlayerHillBodies(player, map, player.x, player.y, hillR + 80, hillOpts);
  return circlePinchedByBodies(player.x, player.y, hillR, bodies);
}

/** Brake when facing into a two-hill pinch; ease off when looking away. */
function updatePlayerHillPinchBrake(player, map, dt) {
  if (!player) return;
  player._hillPinchBraking = false;
  if (
    !map ||
    playerIsDragonTier(player.animal) ||
    playerPhasesObstacles(player) ||
    playerSpiderCobwebTerrainBypass(player, map)
  ) {
    player._hillPinchSpeed = 1;
    return;
  }
  const hillR = getPlayerHillContourRadius(player);
  const hillOpts = getPlayerHillCollisionOpts(player.animal);
  const bodies = getCachedPlayerHillBodies(player, map, player.x, player.y, hillR + 80, hillOpts);
  const pinched =
    typeof circlePinchedByBodies === 'function' &&
    circlePinchedByBodies(player.x, player.y, hillR, bodies);
  if (!pinched) {
    player._hillPinchSpeed += (1 - (player._hillPinchSpeed || 1)) * (1 - Math.exp(-8 * dt));
    if (player._hillPinchSpeed > 0.98) player._hillPinchSpeed = 1;
    return;
  }
  const dashing = playerIsDashActive(player);
  const toward = dashing
    ? typeof movementTowardHillPinch === 'function' &&
      movementTowardHillPinch(
        player.x,
        player.y,
        player._dashDirX || 0,
        player._dashDirY || 0,
        hillR,
        bodies
      )
    : typeof facingTowardHillPinch === 'function' &&
      facingTowardHillPinch(player.x, player.y, player.angle, hillR, bodies);
  if (toward) {
    player._hillPinchBraking = true;
    const t = Math.min(Math.max(dt, 0), 0.05);
    const keep = Math.exp(-4.8 * t);
    const dashSpd = Math.hypot(player.vx || 0, player.vy || 0);
    if (dashSpd > player.currentMoveSpeed) player.currentMoveSpeed = dashSpd;
    player.currentMoveSpeed *= keep;
    player.vx = (player.vx || 0) * keep;
    player.vy = (player.vy || 0) * keep;
    player.iceVx = (player.iceVx || 0) * keep;
    player.iceVy = (player.iceVy || 0) * keep;
    if (player._dashPeakSpeed > 0) player._dashPeakSpeed *= keep;
    player._hillPinchSpeed = keep;
    if (dashing && player._dashPeakSpeed < 12 && player.currentMoveSpeed < 12) {
      player._dashPeakSpeed = 0;
      player._dashElapsed = 0;
      player._dashMoveBlend = 0;
      player._dashWaterRemaining = 0;
    }
  } else {
    player._hillPinchSpeed += (1 - (player._hillPinchSpeed || 0)) * (1 - Math.exp(-5.5 * dt));
    if (player._hillPinchSpeed > 0.98) player._hillPinchSpeed = 1;
  }
}

/**
 * Current stays off while latched in a two-hill wedge so walk and current
 * cannot fight. Unlatches only after a current step would also be free.
 */
function riverCurrentBlockedByHill(player, map, current, dt) {
  if (!player || !map) {
    if (player) clearPlayerHillPinchHold(player);
    return false;
  }
  if (playerIsDragonTier(player.animal) || playerPhasesObstacles(player)) {
    clearPlayerHillPinchHold(player);
    return false;
  }
  const cmag = Math.hypot(current.vx || 0, current.vy || 0);
  if (cmag < 1e-6) {
    clearPlayerHillPinchHold(player);
    return false;
  }
  if (!player._riverHillPinched) {
    const now = performance.now();
    if (player._hillPinchCheckNextMs != null && now < player._hillPinchCheckNextMs) {
      clearPlayerHillPinchHold(player);
      return false;
    }
    player._hillPinchCheckNextMs = now + HILL_PINCH_CHECK_INTERVAL_MS;
  }
  const pinched = playerAtTwoHillIntersection(player, map);
  if (pinched) holdPlayerInHillPinch(player, player.x, player.y);
  else clearPlayerHillPinchHold(player);
  return pinched;
}

function playerIgnoresMushroomBushCollision(animal) {
  return false;
}

function playerIgnoresHealingStoneCollision(player, map) {
  if (!player) return false;
  if (playerIsDragonTier(player.animal)) return true;
  return playerSpiderCobwebTerrainBypass(player, map);
}

function playerDrawsOnTopLayer(player, map) {
  if (!player) return false;
  if (playerIsDragonTier(player.animal)) return true;
  return playerSpiderOverlapsCobwebCollider(player, map);
}

function playerDrawsAboveTerrain(animal) {
  return playerClimbsTerrain(animal);
}

function playerIsDragonTier(animal) {
  return animal === 'dragon' || animal === 'black_dragon';
}

/** Dragon tiers pass over animals too small for them to eat. */
function dragonFloatsAboveAnimal(dragon, other) {
  if (!dragon || !other || !playerIsDragonTier(dragon.animal)) return false;
  const dragonTier =
    typeof foodPlayerFeatureTier === 'function' ? foodPlayerFeatureTier(dragon) : entityFeatureTier(dragon);
  const otherTier =
    typeof foodPlayerFeatureTier === 'function' ? foodPlayerFeatureTier(other) : entityFeatureTier(other);
  if (!(otherTier < dragonTier)) return false;
  return otherTier < predatorMinEdibleTier(dragonTier);
}

function animalsSkipMutualCollision(a, b) {
  return dragonFloatsAboveAnimal(a, b) || dragonFloatsAboveAnimal(b, a);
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
  if (playerSpiderCobwebTerrainBypass(player, map)) return 1;

  const animal = player.animal;
  if (playerIsDragonTier(animal)) return 1;
  if (player._moleDigging) return 1;

  let inRiver = map.isInRiver(player.x, player.y);
  const inWaterMain = map.isInWaterOrLavaMainArea(player.x, player.y);
  const moveBiome = map.getBiomeCached(player.x, player.y);
  const inMud = moveBiome === BIOMES.MUD;
  const inWaterSpot = map.isInWaterSpot(player.x, player.y);
  const inLava = map.isLava(player.x, player.y);
  let inWater = !inMud && !inLava && (inRiver || inWaterSpot || inWaterMain);
  if (playerIgnoresWaterSlowdownOnHill(player, map)) {
    inRiver = false;
    inWater = false;
  }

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
  } else if (inLava || inWater) {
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

  const onOcean = map.getBaseBiome(player.x, player.y) === BIOMES.OCEAN;
  if (onOcean || isOverOceanColumn(player.x)) {
    player.x = getClosestLandX(player.x);
  }

  if (player.y >= map.arcticHeight || onOcean) {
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
  const w = canvasLocalToWorld(localX, localY);
  game.mouse.worldX = w.x;
  game.mouse.worldY = w.y;

  const aimMoveEps = 1.5;
  if (game._mousePrevLocalX == null || game._mousePrevLocalY == null) {
    game._mousePrevLocalX = localX;
    game._mousePrevLocalY = localY;
    game._mouseAimFrozenX = w.x;
    game._mouseAimFrozenY = w.y;
    game._mouseAimDelayUntilMs = 0;
    game._mouseGestureActive = false;
    return;
  }

  const prevLocalX = game._mousePrevLocalX;
  const prevLocalY = game._mousePrevLocalY;
  const movedThisFrame =
    Math.hypot(localX - prevLocalX, localY - prevLocalY) > aimMoveEps;
  game._mousePrevLocalX = localX;
  game._mousePrevLocalY = localY;

  if (movedThisFrame) {
    if (!game._mouseGestureActive) {
      const now = performance.now();
      const frozen = canvasLocalToWorld(prevLocalX, prevLocalY);
      game._mouseAimFrozenX = frozen.x;
      game._mouseAimFrozenY = frozen.y;
      game._mouseAimDelayUntilMs = now + MOUSE_AIM_RESPONSE_DELAY_MS;
      game._mouseGestureActive = true;
    }
  } else {
    game._mouseGestureActive = false;
  }
}

function canvasLocalToWorld(localX, localY) {
  return {
    x: game.camera.x + (localX - canvas.width / 2) / game.camera.scale,
    y: game.camera.y + (localY - canvas.height / 2) / game.camera.scale
  };
}

function gameMouseAimWorldLive() {
  return canvasLocalToWorld(game.mouse.x, game.mouse.y);
}

function updateMouseAimResponse(nowMs) {
  if (!game.mouseInitialized || game._mouseAimFrozenX == null) return;
  if (nowMs >= game._mouseAimDelayUntilMs) {
    game._mouseAimFrozenX = game.mouse.worldX;
    game._mouseAimFrozenY = game.mouse.worldY;
  }
}

function gameMouseAimWorld() {
  if (!game.mouseInitialized) return null;
  const now = performance.now();
  if (now < (game._mouseAimDelayUntilMs || 0)) {
    return {
      x: game._mouseAimFrozenX != null ? game._mouseAimFrozenX : game.mouse.worldX,
      y: game._mouseAimFrozenY != null ? game._mouseAimFrozenY : game.mouse.worldY
    };
  }
  return gameMouseAimWorldLive();
}

function playerIsOnIce(map, x, y) {
  if (!map || !map.icePatches) return false;
  if (typeof map.isOnIce === 'function') return map.isOnIce(x, y);
  return false;
}

/** True when ice slide physics apply (on ice, not immune, not on hill/rock). */
function playerIsIceSliding(player, map) {
  if (!player || !map) return false;
  if (playerSpiderCobwebTerrainBypass(player, map)) return false;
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
  if (!visible) {
    const slot = document.getElementById('ability-slot');
    if (slot) slot.classList.add('ability-slot-hidden');
    const dive = document.getElementById('dive-slot');
    if (dive) dive.classList.add('dive-slot-hidden');
  }
}

function abilitySlotLabelForAnimal(animal) {
  if (playerUsesDragonFireAbility(animal)) return 'Fire';
  if (playerUsesHoldDigAbility(animal)) return 'Dig';
  if (playerUsesHoldSpiderWebAbility(animal)) return 'Spin Web';
  if (playerUsesHoldCobraVenomAbility(animal)) return 'Venom';
  if (playerUsesYetiFreezeAbility(animal)) return 'Freeze';
  if (animal === 'mammoth') return 'Roll Snowball';
  if (CHARGE_ABILITY_ANIMALS[animal]) return 'Charge';
  if (playerUsesHoldInflateAbility(animal)) return 'Inflate';
  if (playerUsesHoldShellAbility(animal)) return 'Hide in Shell';
  if (playerUsesExtraBoostAbility(animal)) return 'Extra Boost';
  if (animal === 'gorilla') return 'Throw Banana';
  if (animal === 'donkey') return 'Back Kick';
  if (animal === 'zebra') return 'Kick';
  if (animal === 'elephant') return 'Trunk Hit';
  if (animal === 'blue_whale') return 'Tail Slap';
  if (animal === 'sabertooth_tiger') return 'Double Claw';
  if (playerUsesScratcherAbility(animal)) return 'Claw Slash';
  if (playerUsesFoxPullAbility(animal)) return 'Pull From Hole';
  if (playerUsesWolfHowlAbility(animal)) return 'Howl';
  if (playerUsesIceSlideBoostAbility(animal)) return 'Slide on Ice';
  if (playerUsesDigHoleAbility(animal)) return 'Dig Hole';
  const roarCfg = roarStyleAbilityConfig(animal);
  if (roarCfg) return roarCfg.slotLabel;
  if (playerUsesCauseWaveAbility(animal)) return 'Cause Wave';
  if (playerUsesSquidInkAbility(animal)) return 'Squirt Ink';
  if (playerUsesOctopusDisguiseAbility(animal)) return 'Disguise';
  return 'Ability';
}

function updateAbilitySlot(nowMs) {
  const slot = document.getElementById('ability-slot');
  const img = document.getElementById('ability-slot-animal');
  if (!slot) return;
  const player = game.player;
  const hud = document.getElementById('hud-bottom');
  const hudHidden = !!(hud && hud.classList.contains('hud-hidden'));
  const show = !!(
    player &&
    !player._died &&
    !isDeathSpectating() &&
    !hudHidden &&
    playerShowsAbilitySlot(player)
  );
  const now = nowMs != null ? nowMs : performance.now();
  slot.classList.toggle('ability-slot-hidden', !show);
  let abilityDimmed = false;
  try {
    abilityDimmed = !!(show && game.map && playerAbilityHudDimmed(player, game.map, now));
  } catch (e) {
    abilityDimmed = false;
  }
  slot.classList.toggle('ability-slot-dimmed', abilityDimmed);
  const abilityHudActive = show && playerAbilityHudActive(player, now);
  slot.classList.toggle('ability-slot-active', abilityHudActive);
  slot.classList.toggle(
    'ability-slot-charge-active',
    abilityHudActive && player && playerUsesHoldStyleAbility(player.animal)
  );
  const labelEl = document.getElementById('ability-slot-label');
  if (labelEl) {
    labelEl.textContent = player ? abilitySlotLabelForAnimal(player.animal) : 'Ability';
  }
  const cd = document.getElementById('ability-slot-cd');
  const cdFill = document.getElementById('ability-slot-cd-fill');
  const until = player && player._abilityCooldownUntilMs ? player._abilityCooldownUntilMs : 0;
  const remaining = until - now;
  const total =
    (player && player._abilityCooldownTotalMs) ||
    CHARGE_ABILITY_COOLDOWN_MS ||
    PUFFERFISH_INFLATE_COOLDOWN_MS ||
    DONKEY_ABILITY_COOLDOWN_MS ||
    ROAR_STYLE_ABILITY_COOLDOWN_MS ||
    FOX_PULL_ABILITY_COOLDOWN_MS ||
    CAUSE_WAVE_ABILITY_COOLDOWN_MS ||
    SQUID_INK_ABILITY_COOLDOWN_MS ||
    OCTOPUS_DISGUISE_ABILITY_COOLDOWN_MS ||
    EXTRA_BOOST_COOLDOWN_MS ||
    GORILLA_THROW_COOLDOWN_MS ||
    BEAR_ABILITY_COOLDOWN_MS ||
    DRAGON_FIRE_ABILITY_COOLDOWN_MS ||
    DIG_HOLE_ABILITY_COOLDOWN_MS ||
    SPIDER_WEB_COOLDOWN_MS ||
    COBRA_VENOM_COOLDOWN_MS ||
    YETI_FREEZE_COOLDOWN_MS;
  const onCd = show && remaining > 0;
  if (cd) cd.classList.toggle('ability-slot-cd-hidden', !onCd);
  if (cdFill) {
    cdFill.style.width = onCd ? Math.max(0, Math.min(1, remaining / total)) * 100 + '%' : '0%';
  }
  const canvasW = canvas.clientWidth || canvas.width;
  const canvasH = canvas.clientHeight || canvas.height;
  layoutAbilityAndDiveSlots(canvasW, canvasH, player, now);
  if (!show || !img) return;
  if (playerUsesDragonFireAbility(player.animal)) {
    AbilityImages.load(DRAGON_FIRE_ABILITY_IMAGE);
    const firePath = AbilityImages.path(DRAGON_FIRE_ABILITY_IMAGE);
    if (img.getAttribute('src') !== firePath) img.src = firePath;
    return;
  }
  if (playerUsesHoldSpiderWebAbility(player.animal)) {
    AbilityImages.load(SPIDER_WEB_ABILITY_IMAGE);
    const webPath = AbilityImages.path(SPIDER_WEB_ABILITY_IMAGE);
    if (img.getAttribute('src') !== webPath) img.src = webPath;
    return;
  }
  if (playerUsesHoldCobraVenomAbility(player.animal)) {
    AbilityImages.load(COBRA_VENOM_ABILITY_IMAGE);
    const venomPath = AbilityImages.path(COBRA_VENOM_ABILITY_IMAGE);
    if (img.getAttribute('src') !== venomPath) img.src = venomPath;
    return;
  }
  if (playerUsesScratcherAbility(player.animal)) {
    loadScratcherAbilityImages(player.animal);
    const clawPath = AbilityImages.path('bear_ability');
    if (img.getAttribute('src') !== clawPath) img.src = clawPath;
    return;
  }
  if (playerUsesHoldInflateAbility(player.animal)) {
    AbilityImages.load(PUFFERFISH_INFLATE_IMAGE);
    const puffPath = AbilityImages.path(PUFFERFISH_INFLATE_IMAGE);
    if (img.getAttribute('src') !== puffPath) img.src = puffPath;
    return;
  }
  if (typeof PlayerSprite === 'undefined') return;
  const path = PlayerSprite.spritePath(player.animal);
  if (img.getAttribute('src') !== path) img.src = path;
}

function updateDiveSlot(nowMs) {
  const slot = document.getElementById('dive-slot');
  const fill = document.getElementById('dive-slot-cooldown');
  if (!slot) return;
  const player = game.player;
  const hud = document.getElementById('hud-bottom');
  const hudHidden = !!(hud && hud.classList.contains('hud-hidden'));
  let showDive = false;
  try {
    showDive = !!(
      player &&
      game.map &&
      !player._died &&
      !isDeathSpectating() &&
      playerShowsDiveHudSlot(player, game.map)
    );
  } catch (e) {
    showDive = false;
  }
  const show = !!(player && !player._died && !isDeathSpectating() && !hudHidden && showDive);
  slot.classList.toggle('dive-slot-hidden', !show);
  if (!show) {
    slot.classList.remove('dive-slot-active');
    if (fill) fill.style.width = '0%';
    return;
  }
  const canvasW = canvas.clientWidth || canvas.width;
  const canvasH = canvas.clientHeight || canvas.height;
  const now = nowMs != null ? nowMs : performance.now();
  layoutAbilityAndDiveSlots(canvasW, canvasH, player, now);
  const diving = playerIsDiving(player);
  slot.classList.toggle('dive-slot-active', diving);
  let diveDimmed = false;
  try {
    diveDimmed = !diving && !playerCanStartDive(player, game.map);
  } catch (e) {
    diveDimmed = false;
  }
  slot.classList.toggle('dive-slot-dimmed', diveDimmed);
  if (!fill) return;
  if (diving) {
    fill.style.width = '0%';
    return;
  }
  const until = player._diveCooldownUntilMs || 0;
  const remaining = until - now;
  if (remaining <= 0) {
    fill.style.width = '0%';
    return;
  }
  const total = DIVING_COOLDOWN_SEC * 1000;
  fill.style.width = Math.max(0, Math.min(1, remaining / total)) * 100 + '%';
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

/**
 * Clears active debuffs, climate punishments, and combat DOT timers when the player
 * upgrades to a new animal. Add new timed afflictions here so they do not carry over.
 */
function playerClearTimedDebuffsOnUpgrade(player, nowMs) {
  if (!player) return;
  const now = nowMs != null ? nowMs : performance.now();

  playerClearBurnState(player);
  player._burnFx = null;

  player._arcticFreezeUntilMs = null;
  player._snowballFreezeUntilMs = null;
  player._arcticFreezeAuraStartMs = null;
  player._arcticFreezeNextMs = null;
  player._arcticClimateInside = false;
  player._arcticLandBurnUntilMs = null;
  player._arcticLandBurnNextMs = null;
  player._arcticLandBurnZoneInside = false;
  player._arcticClimateBurn = false;

  player._poisonUntilMs = null;
  player._poisonDrainPerSec = null;
  player.poisoned = 0;

  player._lavaDrainRemaining = 0;
  player._lavaDrainRate = 0;
  player._lavaDamageNextMs = null;
  player._thirstDamageNextMs = null;
  player._landWaterSpikeNextMs = null;
  player._landWaterRefillSpikeNextMs = null;

  player._cobwebPrey = null;
  player._causeWaveSlowUntilMs = null;
  player._causeWaveSlowStartMs = null;
  player._causeWaveSmoothRecoverUntilMs = null;

  player._stunUntilMs = null;
  player.stunned = 0;
  player._stunFromSquidInk = false;
  player._squidInkStunSources = null;
  player._stunFromCauseWave = false;
  player._causeWaveStunSources = null;
  player._stunFromKrakenWhirlpool = false;
  player._krakenWhirlpoolStunSources = null;
  player._octopusDisguise = null;
  player._damageFlashUntilMs = null;
  player._damageFlashStartMs = null;

  if (player._healthHud) {
    player._healthHud._lockTargetUntilMs = null;
  }

  playerCancelDash(player);
}

function playerRefreshAfterUpgrade(player) {
  if (!player) return;
  const nowMs = performance.now();
  playerClearTimedDebuffsOnUpgrade(player, nowMs);
  if (typeof game !== 'undefined') game._abilityInputPendingFireMs = null;
  playerInterruptHoldAbilities(player, nowMs);
  if (player.diving) {
    player.diving = false;
    player.breath = 100;
    player._diveHoldResume = false;
    player._diveUnstuck = false;
    player._diveSolidFoodUnstuck = false;
    player._diveReenterFromHill = false;
    player._spiderCobwebUnstuck = false;
    player._diveVisualAlpha = 0;
    player._moleDigging = false;
    player._digBlockedUntilRelease = false;
    player._diveBubbleFill = null;
  }
  player._diveCooldownUntilMs = 0;
  player._abilityFx = null;
  player.abilityActive = false;
  player._abilityCooldownUntilMs = 0;
  player._abilityCooldownTotalMs = 0;
  player.abilityCooldown = 0;
  player._octopusDisguise = null;
  playerClearPendingDiveAfterInstantAbility(player);
  player._kickStopFromSpeed = null;
  player._kickLockAngle = null;
  player._chargeBlendOutMs = null;
  player._chargeBlockedUntilRmbRelease = false;
  player._webBlockedUntilRmbRelease = false;
  player._cobraVenomBlockedUntilRelease = false;
  player._inflateBlockedUntilRelease = false;
  player._shellBlockedUntilRelease = false;
  player._digBlockedUntilRelease = false;
  player._octopusDisguiseBlockedUntilRelease = false;
  player._moleDigging = false;
  player._skipDiveUntilRmbRelease = false;
  syncHudBarsToPlayer(player);
}

function syncHudBarsToPlayer(player) {
  if (!player) return;
  playerClearTimedDebuffsOnUpgrade(player);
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
  if (typeof closeChat === 'function') closeChat();
  if (player.diving) playerStopDive(player);
  if (playerChargeAbilityActive(player)) stopChargeAbility(player, performance.now(), false);
  if (playerInflateAbilityActive(player)) stopInflateAbility(player, performance.now(), false);
  if (playerCobraVenomAbilityActive(player)) {
    player._abilityFx = null;
    player.abilityActive = false;
  }
  player.health = 0;
  player._lavaDrainRemaining = 0;
  player._lavaDrainRate = 0;
  playerClearBurnState(player);
  player._burnFx = null;
  player._cobwebPrey = null;
  player._poisonUntilMs = null;
  player._poisonDrainPerSec = null;
  player.poisoned = 0;
  player._healthBarShown = false;
  player._healthBarAlpha = 0;
  player._deathDrawAlpha = 1;
  game.causeWaves = [];
  game.howls = [];
  game.rollSnowballs = [];
  game.squidInks = [];
  game.krakenWhirlpools = [];
  player._causeWaveSlowUntilMs = null;
  player._causeWaveSlowStartMs = null;
  player._causeWaveSmoothRecoverUntilMs = null;

  const keptXp = Math.max(0, player.xp * DEATH_XP_KEEP_FRAC);
  player.xp = keptXp;

  hideUpgradeUI();
  setHudBarsVisible(false);
  game.camera.posLerp = null;
  game.camera.povLerp = null;
  player._holeIn = false;
  player._holeHide = null;
  startCameraPovLerp(player, HOLE_POV_LERP_MS);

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
  playerRefreshAfterUpgrade(game.player);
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
  const onOcean =
    !!(game.map && game.map.getBaseBiome(fromX, fromY) === BIOMES.OCEAN);
  const inArctic = !!(game.map && fromY < game.map.arcticHeight);
  const onArcticTiles = !!(game.map && game.map.isArctic(fromX, fromY));
  /** Ocean animals off-ocean, or anywhere in the arctic band (including arctic ocean water). */
  const pullToOcean = choice.biome === 'ocean' && (!onOcean || inArctic);
  /** Arctic animals in ocean or off arctic land/ice — pull north like land animals pulled off ocean. */
  const pullToArctic = choice.biome === 'arctic' && (onOcean || !onArcticTiles);
  const biomeChanged = choice.biome !== prevBiome;
  const wrongLandSpot = choice.biome === 'land' && inArctic;
  const needsBiomeReposition =
    pullToOcean || pullToArctic || biomeChanged || wrongLandSpot;
  game.player.animal = choice.name;
  game.player.biome = choice.biome;
  if (needsBiomeReposition) {
    if (choice.biome === 'ocean') {
      repositionPlayerToClosestOcean(game.player, prevBiome);
    } else if (choice.biome === 'land') {
      repositionPlayerToClosestLand(game.player, inArctic || prevBiome === 'arctic' ? 'arctic' : prevBiome);
    } else if (choice.biome === 'arctic') {
      repositionPlayerToClosestArctic(game.player, prevBiome);
    }
    resolveUpgradeTeleportPastHills(game.player, fromX, fromY, choice.biome, prevBiome);
  }
  game.player.angle = fromAngle;
  game.player.updateFromAnimal();
  playerRefreshAfterUpgrade(game.player);
  /** Keep current visual size and ease toward the new animal — no instant snap. */
  PlayerSprite.setAnimal(choice.name);
  if (typeof FoodSystem !== 'undefined' && FoodSystem.resolveUpgradeNonEdibleOverlaps) {
    FoodSystem.resolveUpgradeNonEdibleOverlaps(game.map, game.player);
  }
  if (!needsBiomeReposition) {
    game.player.x = fromX;
    game.player.y = fromY;
  }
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
  if (typeof chatBlocksGameplay === 'function' && chatBlocksGameplay()) return;
  game.keys[e.code] = true;
  if (e.code === 'Space' && game.player) game.player.running = true;
});
document.addEventListener('keyup', e => {
  game.keys[e.code] = false;
  if (e.code === 'Space') game.player.running = false;
  if (e.code === 'KeyW' && game.player) {
    if (playerChargeAbilityActive(game.player) && !game.mouseRightHeld) {
      stopChargeAbility(game.player, performance.now(), true);
    }
    if (playerSpiderWebAbilityActive(game.player) && !playerAbilityInputHeld()) {
      releaseSpiderWebOnInputUp(performance.now());
    }
    if (playerYetiHoldActive(game.player) && !playerAbilityInputHeld()) {
      finishYetiHoldAndCast(game.player, performance.now());
    }
    if (playerOctopusDisguiseHoldActive(game.player) && !playerAbilityInputHeld()) {
      stopOctopusDisguiseHold(game.player, performance.now(), true);
    }
    if (!playerAbilityInputHeld()) {
      clearAbilityInputPendingIfReleased();
      game.player._chargeBlockedUntilRmbRelease = false;
      game.player._inflateBlockedUntilRelease = false;
      game.player._shellBlockedUntilRelease = false;
      game.player._digBlockedUntilRelease = false;
      game.player._yetiBlockedUntilRelease = false;
      game.player._octopusDisguiseBlockedUntilRelease = false;
      game.player._diveHoldResume = false;
      playerClearPendingDiveAfterInstantAbility(game.player);
      game.player._skipDiveUntilRmbRelease = false;
    }
  }
});
function syncMouseFromPointerEvent(e) {
  const local = canvasLocalFromEvent(e);
  syncMouseFromCanvas(local.x, local.y);
  /** Recover a held right button; never clear it here (Firefox often reports buttons=0 while RMB is down). */
  if (typeof e.buttons === 'number' && (e.buttons & 2)) setMouseRightHeld(true);
  if (game.upgradeUI?.active) {
    updateUpgradeUiHover(local.x, local.y, performance.now());
  }
}

function setMouseRightHeld(held) {
  const wasHeld = !!game.mouseRightHeld;
  game.mouseRightHeld = !!held;
  if (held && !wasHeld) scheduleAbilityInputBegin();
  if (!held && wasHeld && game.player) {
    clearAbilityInputPendingIfReleased();
    if (playerChargeAbilityActive(game.player) && !playerAbilityKeyHeld()) {
      stopChargeAbility(game.player, performance.now(), true);
    }
    if (playerSpiderWebAbilityActive(game.player) && !playerAbilityInputHeld()) {
      releaseSpiderWebOnInputUp(performance.now());
    }
    if (playerYetiHoldActive(game.player) && !playerAbilityInputHeld()) {
      finishYetiHoldAndCast(game.player, performance.now());
    }
    if (playerOctopusDisguiseHoldActive(game.player) && !playerAbilityInputHeld()) {
      stopOctopusDisguiseHold(game.player, performance.now(), true);
    }
    if (!playerAbilityInputHeld()) {
      game.player._chargeBlockedUntilRmbRelease = false;
      game.player._inflateBlockedUntilRelease = false;
      game.player._shellBlockedUntilRelease = false;
      game.player._digBlockedUntilRelease = false;
      game.player._yetiBlockedUntilRelease = false;
      game.player._octopusDisguiseBlockedUntilRelease = false;
      game.player._diveHoldResume = false;
      playerClearPendingDiveAfterInstantAbility(game.player);
      game.player._skipDiveUntilRmbRelease = false;
    }
  }
}

document.addEventListener(
  'pointerdown',
  e => {
    syncMouseFromPointerEvent(e);
    if (e.button === 2) setMouseRightHeld(true);
  },
  true
);
document.addEventListener(
  'pointerup',
  e => {
    if (e.button === 2) setMouseRightHeld(false);
    else if (e.button === 0) game.mouseLeftHeld = false;
  },
  true
);
document.addEventListener(
  'pointercancel',
  e => {
    if (e.button === 2) setMouseRightHeld(false);
  },
  true
);
document.addEventListener('pointermove', syncMouseFromPointerEvent, { passive: true });
canvas.addEventListener('mousedown', e => {
  const local = canvasLocalFromEvent(e);
  syncMouseFromCanvas(local.x, local.y);
  if (e.button === 0) {
    dismissChatInputFocusForGameplay();
    if (tryUpgradeClickAt(local.x, local.y)) return;
    game.mouseLeftHeld = true;
    game.player.dash();
  } else if (e.button === 1) {
    e.preventDefault();
    game.camera.povLerp = null;
    game.camera.scale = getDefaultScale();
    game.cameraScaleInitialized = true;
  } else if (e.button === 2) {
    e.preventDefault();
    setMouseRightHeld(true);
  }
});
document.addEventListener(
  'mousedown',
  e => {
    if (e.button === 2) {
      e.preventDefault();
      setMouseRightHeld(true);
    }
  },
  true
);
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
  if (e.button === 2) setMouseRightHeld(false);
});
canvas.addEventListener('mousemove', e => {
  syncMouseFromPointerEvent(e);
});

// Ability (W)
document.addEventListener('keydown', e => {
  if (e.code !== 'KeyW' || e.repeat) return;
  if (typeof chatBlocksGameplay === 'function' && chatBlocksGameplay()) return;
  scheduleAbilityInputBegin();
});

// Chat / commands: T to open, Enter to submit, Escape to close
const chatContainer = document.getElementById('chat-container');
const chatInput = document.getElementById('chat-input');
const chatCaret = document.getElementById('chat-caret');
let chatOpen = false;
let chatCaretMeasureCtx = null;

function chatInputFocused() {
  return !!(chatOpen && chatInput && document.activeElement === chatInput);
}

function chatBlocksGameplay() {
  return chatInputFocused();
}

function dismissChatInputFocusForGameplay() {
  if (!chatInputFocused()) return;
  chatInput.blur();
  for (const code in game.keys) {
    if (Object.prototype.hasOwnProperty.call(game.keys, code)) game.keys[code] = false;
  }
  if (game.player) game.player.running = false;
  updateChatCaretPosition();
}

function updateChatInputPosition() {
  if (!chatOpen || !chatContainer || !game.player || !game.camera) return;
  const cam = game.camera;
  const inputLayout = getPlayerChatInputLayout(
    game.player,
    cam,
    canvas.width,
    canvas.height,
    performance.now() / 1000
  );
  if (!inputLayout) return;
  const h = inputLayout.boxH;
  const w = chatInput
    ? chatInputWidthPx(h, chatInput.value, chatInput.placeholder || CHAT_INPUT_PLACEHOLDER)
    : chatInputWidthPx(h, '', CHAT_INPUT_PLACEHOLDER);
  if (chatInput) {
    chatInput.style.width = w + 'px';
    chatInput.style.height = h + 'px';
    chatInput.style.fontSize = chatUiBubbleFontPx(h) + 'px';
    chatInput.style.paddingRight = CHAT_INPUT_TRAILING_AFTER_TEXT_PX + 'px';
    chatInput.style.paddingLeft = CHAT_INPUT_PAD_LEFT_PX + 'px';
  }
  const centerY = inputLayout.chatBoxY + h / 2;
  chatContainer.style.left = inputLayout.sx + 'px';
  chatContainer.style.top = centerY + 'px';
}

function updateChatCaretPosition() {
  if (!chatCaret || !chatInput) return;
  if (!chatOpen || document.activeElement !== chatInput) {
    chatCaret.style.display = 'none';
    return;
  }
  chatCaret.style.display = 'block';
  const cs = getComputedStyle(chatInput);
  if (!chatCaretMeasureCtx) {
    chatCaretMeasureCtx = document.createElement('canvas').getContext('2d');
  }
  chatCaretMeasureCtx.font = cs.font;
  const pos = chatInput.selectionStart != null ? chatInput.selectionStart : chatInput.value.length;
  const before = chatInput.value.slice(0, pos);
  const padLeft = parseFloat(cs.paddingLeft) || 0;
  const x = padLeft + chatCaretMeasureCtx.measureText(before).width - (chatInput.scrollLeft || 0);
  chatCaret.style.left = x + 'px';
}

function restartChatCaretBlink() {
  if (!chatCaret) return;
  chatCaret.style.animation = 'none';
  void chatCaret.offsetWidth;
  chatCaret.style.animation = '';
}

function openChat() {
  if (!chatContainer || !chatInput || !game.ready) return;
  if (game.player && game.player._died) return;
  chatOpen = true;
  chatContainer.style.display = 'block';
  chatInput.value = '';
  chatInput.placeholder = CHAT_INPUT_PLACEHOLDER;
  updateChatInputPosition();
  updateChatCaretPosition();
  restartChatCaretBlink();
  chatInput.focus();
}

function closeChat() {
  if (!chatContainer || !chatInput) return;
  chatOpen = false;
  chatContainer.style.display = 'none';
  chatInput.value = '';
  chatInput.blur();
  updateChatCaretPosition();
}

const SPAWN_ANIMAL_ALIASES = {
  blackdragon: 'black_dragon',
  sabertooth: 'sabertooth_tiger',
  bluewhale: 'blue_whale',
  polarbear: 'polar_bear',
  arcticfox: 'arctic_fox'
};

function spawnAnimalNameIsKnown(animal) {
  if (!animal) return false;
  if (animal === 'black_dragon') return true;
  return !!(
    LAND_ANIMALS[animal] ||
    OCEAN_ANIMALS[animal] ||
    ARCTIC_ANIMALS[animal] ||
    (typeof getAnimalDef === 'function' && getAnimalDef(animal))
  );
}

function resolveSpawnAnimalName(raw) {
  const key = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/-/g, '_');
  if (!key) return null;
  const alias = SPAWN_ANIMAL_ALIASES[key];
  const resolved = alias || key;
  if (resolved === 'black_dragon') return 'black_dragon';
  if (spawnAnimalNameIsKnown(resolved)) return resolved;
  return null;
}

function spawnBiomeForAnimal(animal) {
  if (typeof OCEAN_ANIMALS !== 'undefined' && OCEAN_ANIMALS[animal]) return 'ocean';
  if (typeof ARCTIC_ANIMALS !== 'undefined' && ARCTIC_ANIMALS[animal]) return 'arctic';
  return 'land';
}

function defaultXpForSpawnAnimal(animal) {
  if (animal === 'black_dragon') {
    const tierRow = TIERS[BLACK_DRAGON_TIER - 1];
    return tierRow && tierRow.min != null ? tierRow.min : 10000000;
  }
  const def = typeof getAnimalDef === 'function' ? getAnimalDef(animal) : null;
  if (def && def.xp != null) return def.xp;
  const tier = getAnimalConfigTier(animal);
  const tierRow = TIERS[Math.max(0, tier - 1)];
  return tierRow && tierRow.min != null ? tierRow.min : 0;
}

/** Match upgrade / respawn: correct biome, XP, size, health, and sprite for this species. */
function initWorldSpawnAnimal(ent, animal) {
  ent._standStillSpawn = true;
  ent.animal = animal;
  ent.biome = spawnBiomeForAnimal(animal);
  ent.xp = defaultXpForSpawnAnimal(animal);
  ent.updateFromAnimal();
  ent.snapVisualToTarget();
  ent.visualTileScale = ent.getTargetVisualTileScale();
  ent.water = 100;
  ent._waterDepletionPaused = false;
  ent._healthSizeMult = 1;
  ent.maxHealth = getPlayerMaxHealthTarget(ent);
  ent.health = ent.maxHealth;
  ent._healthHud = { value: 1, from: 1, target: 1, startMs: null };
  ent._healthBarShown = false;
  ent._healthBarAlpha = 0;
  ent._lastHealthDamageMs = null;
  ent.invulnerable = 0;
  ent.vx = 0;
  ent.vy = 0;
  ent.iceVx = 0;
  ent.iceVy = 0;
  ent.currentMoveSpeed = 0;
  ent.running = false;
  ent.diving = false;
  ent.abilityActive = false;
  ent._abilityFx = null;
  if (typeof PlayerSprite !== 'undefined' && PlayerSprite.preloadAnimal) {
    PlayerSprite.preloadAnimal(animal);
  }
  if (typeof playerClearTimedDebuffsOnUpgrade === 'function') {
    playerClearTimedDebuffsOnUpgrade(ent, performance.now());
  }
  if (
    typeof FoodSystem !== 'undefined' &&
    FoodSystem.resolveUpgradeNonEdibleOverlaps &&
    game.map
  ) {
    FoodSystem.resolveUpgradeNonEdibleOverlaps(game.map, ent);
  }
}

function worldSpawnHandleDeath(ent) {
  if (!ent || ent._died) return;
  ent._died = true;
  ent.health = 0;
  ent._lavaDrainRemaining = 0;
  ent._lavaDrainRate = 0;
  if (typeof playerClearBurnState === 'function') playerClearBurnState(ent);
  ent._burnFx = null;
  if (ent.diving && typeof playerStopDive === 'function') playerStopDive(ent);
  ent.abilityActive = false;
  ent._abilityFx = null;
}

function worldSpawnCollisionRadiusWorld(ent, ts) {
  if (!ent) return 0;
  if (typeof foodPlayerContourRadiusWorld === 'function') {
    return foodPlayerContourRadiusWorld(ent, ts);
  }
  return ent.size || ts || TILE_SIZE;
}

function playerAnimalSlideOnHills(map, ent, oldX, oldY, r) {
  if (!FOOD_HILL_COLLISION_ENABLED || typeof foodSlideItemOnHills !== 'function') return false;
  const stub = { x: ent.x, y: ent.y, kind: 'plankton', active: true, landed: true };
  const pinched = foodSlideItemOnHills(map, stub, oldX, oldY, r);
  ent.x = stub.x;
  ent.y = stub.y;
  return !!pinched;
}

function playerAnimalPushFromCircle(cwx, cwy, contourR, eps, ent, ts, prevX, prevY) {
  const body = { x: ent.x, y: ent.y, r: playerAnimalEntityCollisionRadius(ent, ts) };
  if (typeof foodPushPlayerFromBodyCircle === 'function') {
    return foodPushPlayerFromBodyCircle(cwx, cwy, contourR, eps, body, prevX, prevY);
  }
  const minSep = body.r + contourR + eps;
  const dist = Math.hypot(cwx - body.x, cwy - body.y);
  if (dist >= minSep) return { totalDx: 0, totalDy: 0, hit: false };
  const overlap = minSep - dist;
  const ux = dist > 1e-6 ? (cwx - body.x) / dist : 1;
  const uy = dist > 1e-6 ? (cwy - body.y) / dist : 0;
  return { totalDx: ux * overlap, totalDy: uy * overlap, hit: true };
}

/** Collision + mouth bites vs spawned AIs and other player entities. */
function worldSpawnResolvePlayerCollision(map, x, y, player, iceSliding, dt, prevX, prevY) {
  const targets = playerAnimalCollisionEntities(player);
  if (!targets.length || !player || player._standStillSpawn) return { x, y };
  if (entityIsHiddenInHoleOrWhirlpool(player)) return { x, y };
  const collisionNowMs = performance.now();
  if (entityAbilityDisplacementActive(player, collisionNowMs)) return { x, y };
  const step = dt != null && dt > 0 ? dt : 1 / 60;
  const ts = (map && map.tileSize) || TILE_SIZE;
  const contourRadiusWorld =
    typeof foodPlayerContourRadiusWorld === 'function'
      ? foodPlayerContourRadiusWorld(player, ts)
      : player.size;
  const eps = typeof FOOD_PLAYER_COLLISION_EPS !== 'undefined' ? FOOD_PLAYER_COLLISION_EPS : 0.2;
  let px = x;
  let py = y;
  const frameDx = prevX != null ? px - prevX : 0;
  const frameDy = prevY != null ? py - prevY : 0;
  const contacts = [];

  for (let i = 0; i < targets.length; i++) {
    const ent = targets[i];
    if (entityIsHiddenInHoleOrWhirlpool(ent)) continue;
    if (ent._eatPull) continue;
    if (animalsSkipMutualCollision(player, ent)) continue;
    const pushed = playerAnimalPushFromCircle(px, py, contourRadiusWorld, eps, ent, ts, prevX, prevY);
    if (!pushed.hit) continue;
    contacts.push({ ent, push: { dx: pushed.totalDx, dy: pushed.totalDy } });
  }
  if (!contacts.length) return { x, y };

  let maxSlowRate = 0;
  let dragged = false;
  const isDashing =
    typeof playerIsDashActive === 'function' ? playerIsDashActive(player) : player._dashPeakSpeed > 0;
  for (let c = 0; c < contacts.length; c++) {
    const hit = contacts[c];
    if (
      typeof rammerChargeSkipsDestructibleBiteDrag === 'function' &&
      rammerChargeSkipsDestructibleBiteDrag(player, hit.ent)
    ) {
      continue;
    }
    const colliderR = playerAnimalEntityCollisionRadius(hit.ent, ts);
    const entCanBite = playerAnimalCanMouthBite(player, hit.ent);
    let friction;
    if (entCanBite && typeof destructibleConsumerTierContact === 'function') {
      friction = destructibleConsumerTierContact(
        hit.ent,
        player,
        px,
        py,
        hit.push,
        iceSliding,
        step,
        frameDx,
        frameDy,
        isDashing,
        collisionNowMs,
        function (ob, mdx, mdy) {
          const oldX = ob.x;
          const oldY = ob.y;
          ob.x += mdx;
          ob.y += mdy;
          playerAnimalSlideOnHills(map, ob, oldX, oldY, colliderR);
        },
        function () {
          return entityPlayerMouthBiteTryHit(hit.ent, player, collisionNowMs);
        },
        map,
        colliderR
      );
    } else {
      friction =
        typeof destructibleApplyNonEdibleFoodDrag === 'function'
          ? destructibleApplyNonEdibleFoodDrag(
              hit.ent,
              player,
              px,
              py,
              hit.push,
              !!iceSliding,
              step,
              frameDx,
              frameDy,
              function (ob, mdx, mdy) {
                const oldX = ob.x;
                const oldY = ob.y;
                ob.x += mdx;
                ob.y += mdy;
                playerAnimalSlideOnHills(map, ob, oldX, oldY, colliderR);
              }
            )
          : { slowRate: 0.82, moved: false };
    }
    if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
    if (friction.moved) dragged = true;
  }

  const sepSmooth =
    dragged && typeof FOOD_PLAYER_COLLISION_DRAG_SMOOTH !== 'undefined'
      ? FOOD_PLAYER_COLLISION_DRAG_SMOOTH
      : typeof FOOD_PLAYER_COLLISION_SMOOTH !== 'undefined'
        ? FOOD_PLAYER_COLLISION_SMOOTH
        : 0.38;
  for (let pass = 0; pass < 8; pass++) {
    let totalDx = 0;
    let totalDy = 0;
    for (let c = 0; c < contacts.length; c++) {
      const hit = contacts[c];
      const pushed = playerAnimalPushFromCircle(px, py, contourRadiusWorld, eps, hit.ent, ts, prevX, prevY);
      if (!pushed.hit) continue;
      totalDx += pushed.totalDx;
      totalDy += pushed.totalDy;
    }
    if (totalDx === 0 && totalDy === 0) break;
    px += totalDx * sepSmooth;
    py += totalDy * sepSmooth;
  }

  if (maxSlowRate > 0 && typeof foodApplyPlayerDragSlowdown === 'function') {
    foodApplyPlayerDragSlowdown(player, !!iceSliding, maxSlowRate);
    const keep = 1 - maxSlowRate;
    player._foodDragMult =
      player._foodDragMult != null && player._foodDragMult < 1
        ? Math.min(player._foodDragMult, keep)
        : keep;
  }

  return { x: px, y: py };
}

function worldSpawnAnimalDrawLayer(ent) {
  if (!ent || ent._died) return null;
  if (playerIsDiving(ent)) return 'below';
  if (playerDrawsOnTopLayer(ent, game.map)) return 'above';
  if (getTerrainClimbMode(ent.animal)) return 'climb';
  return 'below';
}

function spawnStandStillAnimal(animalName, anchor) {
  const animal = resolveSpawnAnimalName(animalName);
  if (!animal || typeof Player !== 'function') return null;
  const dummy = new Player();
  initWorldSpawnAnimal(dummy, animal);
  const ref = anchor || game.player;
  const ang = ref && ref.angle != null ? ref.angle : 0;
  const faceX = Math.cos(ang + Math.PI / 2);
  const faceY = Math.sin(ang + Math.PI / 2);
  const stack = game.worldAnimals ? game.worldAnimals.length : 0;
  const offset = TILE_SIZE * (2.5 + stack * 0.45);
  dummy.x = (ref ? ref.x : dummy.x) + faceX * offset;
  dummy.y = (ref ? ref.y : dummy.y) + faceY * offset;
  dummy.angle = ang;
  if (!game.worldAnimals) game.worldAnimals = [];
  game.worldAnimals.push(dummy);
  return dummy;
}

function updateWorldSpawnAnimals(dt, nowMs) {
  const list = game.worldAnimals;
  if (!list || !list.length) return;
  const t = nowMs != null ? nowMs : performance.now();
  for (let i = list.length - 1; i >= 0; i--) {
    const ent = list[i];
    if (!ent || ent._died) {
      list.splice(i, 1);
      continue;
    }
    if (typeof updateEntityArcticFreeze === 'function' && game.map) {
      updateEntityArcticFreeze(ent, game.map, t);
    }
    ent.updateVisualGrowth(dt);
    ent.move(dt);
  }
}

function drawWorldSpawnAnimalsLayer(ctx, camera, timeSec, layer) {
  const list = game.worldAnimals;
  if (!list || !list.length || !layer) return;
  const nowMs = performance.now();
  for (let i = 0; i < list.length; i++) {
    const ent = list[i];
    if (!ent || ent._died || ent._eatPull) continue;
    if (worldSpawnAnimalDrawLayer(ent) !== layer) continue;
    ent.draw(ctx, camera, timeSec);
    if (typeof drawPlayerAbilityOverlays === 'function') {
      drawPlayerAbilityOverlays(ctx, ent, camera, timeSec, nowMs);
    }
    if (typeof drawPlayerBurnFx === 'function') {
      drawPlayerBurnFx(ctx, ent, camera, timeSec, nowMs);
    }
  }
}

function drawConsumePullEntities(ctx, camera, timeSec) {
  const nowMs = performance.now();
  const drawOne = function (ent) {
    if (!ent || ent._died || !ent._eatPull) return;
    ent.draw(ctx, camera, timeSec);
    if (typeof drawPlayerAbilityOverlays === 'function') {
      drawPlayerAbilityOverlays(ctx, ent, camera, timeSec, nowMs);
    }
  };
  const world = game.worldAnimals;
  if (world && world.length) {
    for (let i = 0; i < world.length; i++) drawOne(world[i]);
  }
  const players = game.players;
  if (players && players.length) {
    for (let j = 0; j < players.length; j++) drawOne(players[j]);
  }
  if (game.player) drawOne(game.player);
}

function drawWorldSpawnBelowHills(ctx, camera, timeSec) {
  drawWorldSpawnAnimalsLayer(ctx, camera, timeSec, 'below');
}

function drawWorldSpawnAboveHills(ctx, camera, timeSec) {
  drawWorldSpawnAnimalsLayer(ctx, camera, timeSec, 'above');
}

function drawWorldSpawnClimbers(ctx, camera, timeSec) {
  drawWorldSpawnAnimalsLayer(ctx, camera, timeSec, 'climb');
}

function submitChat(raw) {
  const text = String(raw || '').trim();
  if (!text) return;
  if (text.charAt(0) === '/') {
    executeCommand(text);
    return;
  }
  showPlayerChatBubble(text);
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
    clearPlayerHillPinchHold(game.player);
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
  if (name === '/spawn' && parts.length >= 2 && game.player && game.map) {
    const kind = String(parts[1]).toLowerCase().replace(/\s+/g, '_');
    if (kind === 'snail') {
      let sx = game.player.x;
      let sy = game.player.y;
      if (typeof SnailSystem !== 'undefined' && typeof SnailSystem.spawnAt === 'function') {
        const sn = SnailSystem.spawnAt(game.map, sx, sy);
        if (sn) {
          game.floatingMessage = {
            text: 'Spawned snail',
            until: performance.now() + 2800
          };
        } else {
          game.floatingMessage = {
            text: 'Could not spawn snail',
            until: performance.now() + 2800
          };
        }
      } else if (typeof snailSpawnAt === 'function') {
        snailSpawnAt(game.map, sx, sy);
        game.floatingMessage = { text: 'Spawned snail', until: performance.now() + 2800 };
      }
      return;
    }
    const spawned = spawnStandStillAnimal(parts.slice(1).join('_'));
    if (spawned) {
      const label =
        typeof formatAnimalDisplayName === 'function'
          ? formatAnimalDisplayName(spawned.animal)
          : spawned.animal;
      game.floatingMessage = {
        text: 'Spawned ' + label,
        until: performance.now() + 2800
      };
    } else {
      game.floatingMessage = {
        text: 'Unknown animal: ' + kind + ' (use underscores, e.g. blue_whale)',
        until: performance.now() + 3200
      };
    }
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

document.addEventListener(
  'pointerdown',
  e => {
    if (e.button !== 0 || !chatInputFocused()) return;
    if (chatContainer && chatContainer.contains(e.target)) return;
    dismissChatInputFocusForGameplay();
  },
  true
);

if (chatInput) {
  chatInput.addEventListener('keydown', e => {
    if (e.code === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      submitChat(chatInput.value);
      closeChat();
      return;
    }
    requestAnimationFrame(updateChatCaretPosition);
  });
  chatInput.addEventListener('input', () => {
    updateChatInputPosition();
    updateChatCaretPosition();
    restartChatCaretBlink();
  });
  chatInput.addEventListener('focus', () => {
    updateChatCaretPosition();
    restartChatCaretBlink();
  });
  chatInput.addEventListener('blur', () => {
    updateChatCaretPosition();
  });
  chatInput.addEventListener('click', () => {
    chatInput.focus();
    updateChatCaretPosition();
    restartChatCaretBlink();
  });
  chatInput.addEventListener('keyup', updateChatCaretPosition);
  chatInput.addEventListener('scroll', updateChatCaretPosition);
}

// Init - wait for tile textures before starting (prevents green screen when assets fail to load)
function init() {
  try {
    TileTextures.load(() => {
      try {
        PlayerSprite.load();
        AbilityImages.load('donkey_ability');
        AbilityImages.load('bear_ability');
        AbilityImages.load(SABERTOOTH_CLAW_RIGHT_ABILITY);
        AbilityImages.load('zebra_ability');
        AbilityImages.load('blue_whale_ability');
        AbilityImages.load('elephant_ability');
        AbilityImages.load('muskox_ability');
        AbilityImages.load('swordfish_ability');
        AbilityImages.load('rhino_ability');
        AbilityImages.load(PUFFERFISH_INFLATE_IMAGE);
        AbilityImages.load('crab_ability');
        AbilityImages.load('turtle_ability');
        AbilityImages.load('killer_whale_ability');
        AbilityImages.load(SPIDER_WEB_ABILITY_IMAGE);
        AbilityImages.load(COBWEB_PREY_ABILITY_IMAGE);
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
  updateAbilitySlot(nowMs);
  updateDiveSlot(nowMs);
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
  const divingHud = playerIsDiving(game.player);

  const lowWater = !lavaHud && !divingHud && waterTarget <= WATER_LOW_THRESHOLD;
  if (waterBarEl) {
    waterBarEl.classList.toggle('hud-bar-air', divingHud);
    waterBarEl.classList.toggle('hud-bar-lava', lavaHud && !divingHud);
    waterBarEl.classList.toggle('hud-bar-low-water', lowWater);
  }
  if (waterLabelEl) {
    if (divingHud) waterLabelEl.textContent = 'AIR';
    else if (lavaHud) waterLabelEl.textContent = 'Lava';
    else if (lowWater) waterLabelEl.textContent = 'Low Water';
      else waterLabelEl.textContent = 'Water';
  }

  let waterPct;
  const waterCh = game.hud.water;
  if (divingHud) {
    const airTarget = Math.max(0, Math.min(100, game.player.breath));
    hudSetWaterDisplayInstant(waterCh, airTarget);
    waterPct = airTarget;
  } else if (waterCh._dashWaterAnim && waterCh.startMs != null) {
    waterPct = hudAnimateChannel(waterCh, waterCh.target, now, waterCh._animMs);
  } else if (waterCh._waterDropHudAnim && waterCh.startMs != null) {
    waterPct = hudAnimateChannel(waterCh, waterCh.target, now, waterCh._animMs);
  } else if (waterCh._spitWaterHudAnim && waterCh.startMs != null) {
    waterPct = hudAnimateChannel(waterCh, waterCh.target, now, waterCh._animMs);
  } else if (playerUsesOceanSmoothWaterHud(game.player, game.map)) {
    hudSetWaterDisplayInstant(game.hud.water, waterTarget);
    waterPct = waterTarget;
  } else if (playerUsesHealingStoneSmoothWaterHud(game.player)) {
    hudSetWaterDisplayInstant(game.hud.water, waterTarget);
    waterPct = waterTarget;
  } else {
    waterPct = hudUpdateWaterDisplay(game.hud.water, waterTarget, now);
  }
  const xpPct = game.player._healingStoneXpActive
    ? hudFollowXpContinuous(now)
    : hudUpdateXpDisplay(now);

  waterFillEl.style.width = waterPct + '%';
  xpFillEl.style.width = xpPct * 100 + '%';

  const xp = game.player.xp;
  const hudXpFmt = (value) => formatHudXp(value, lavaHud ? { megaDecimals: true } : null);
  if (lavaHud) {
    xpLabelEl.textContent =
      hudXpFmt(xp) + ' xp (' + hudXpFmt(BLACK_DRAGON_NEXT_XP) + ' xp Next Animal)';
  } else {
    const nextXp = getNextTierXpThresholdForPlayer(game.player);
    if (nextXp == null) {
      xpLabelEl.textContent = hudXpFmt(xp) + ' xp';
    } else {
      xpLabelEl.textContent =
        hudXpFmt(xp) + ' xp (' + hudXpFmt(nextXp) + ' xp Next Animal)';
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
  game._simFrame = (game._simFrame | 0) + 1;
  const timeSec = timestamp / 1000;

  // Recalculate mouse world position every tick (for rotation when cursor is still)
  if (game.mouseInitialized) {
    syncMouseFromCanvas(game.mouse.x, game.mouse.y);
    updateMouseAimResponse(performance.now());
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
      if (typeof SnailSystem !== 'undefined' && SnailSystem.update) {
        SnailSystem.update(game.map, dt, nowMs);
      }
      if (game.map && typeof game.map.updateFires === 'function') {
        game.map.updateFires(nowMs, foodViewBounds);
      }
      if (game.map && typeof game.map.pruneExpiredCobwebs === 'function') {
        game.map.pruneExpiredCobwebs(nowMs);
      }
      if (game.map && typeof processFlyingFireEntityCollisions === 'function') {
        processFlyingFireEntityCollisions(game.map, nowMs, fireCollisionEntitiesForGame());
      }
      if (game.map && typeof updateMapVenomProjectiles === 'function') {
        updateMapVenomProjectiles(game.map, nowMs);
      }
      if (game.map && typeof processVenomProjectileEntityCollisions === 'function') {
        processVenomProjectileEntityCollisions(game.map, nowMs, fireCollisionEntitiesForGame());
      }
      if (game.map && typeof processFoodProjectileEntityCollisions === 'function') {
        processFoodProjectileEntityCollisions(game.map, nowMs, fireCollisionEntitiesForGame());
      }
      const preyEntities = fireCollisionEntitiesForGame();
      for (let pe = 0; pe < preyEntities.length; pe++) {
        const ent = preyEntities[pe];
        if (!ent || ent === game.player) continue;
        tryTrapEntityInCobweb(ent, game.map);
        updateEntityCobwebPrey(ent, nowMs, dt);
      }
    } else {
      if (!chatBlocksGameplay() && game.keys['KeyU']) {
        if (nowMs - game.lastDevXpBoostMs >= DEV_XP_BOOST_COOLDOWN_MS) {
          const boost = getDevXpBoostAmount(game.player.xp);
          if (boost > 0) {
            grantPlayerXp(game.player, boost);
            game.lastDevXpBoostMs = nowMs;
          }
        }
      }
      if (!chatBlocksGameplay() && game.keys['KeyI']) {
        if (nowMs - game.lastDevXpHoldMs >= DEV_XP_HOLD_COOLDOWN_MS) {
          grantPlayerXp(game.player, 1);
          game.lastDevXpHoldMs = nowMs;
        }
      }
      if (!chatBlocksGameplay() && game.keys['KeyS'] && game.player) {
        if (nowMs - game.lastSpitWaterMs >= SPIT_WATER_COOLDOWN_MS) {
          game.lastSpitWaterMs = nowMs;
          tryPlayerSpitWater(game.player);
        }
      }
      updateAbilityInputDelay(nowMs);
      updatePlayerHeldAbilityDiveResume(nowMs);
      updateCauseWaves(dt, nowMs);
      game.player.updateVisualGrowth(dt);
      game.player.move(dt);
      updateChargeAbilityState(nowMs);
      updateInflateAbilityState(nowMs);
      updateShellAbilityState(nowMs);
      updateSpiderWebAbilityState(nowMs, dt);
      updateCobraVenomAbilityState(nowMs);
      updateOctopusDisguiseAbilityState(nowMs);
      updateYetiAbilityState(nowMs);
      updateRoarAbilityState(nowMs);
      updateDigHoleAbilityState(nowMs);
      updatePuncherAbilityState(nowMs);
      updateWorldSpawnAnimals(dt, nowMs);
      updateCauseWavePlayerSlow(game.player, nowMs);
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
        syncGameplayCameraToPlayer();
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
      if (typeof SnailSystem !== 'undefined' && SnailSystem.update) {
        SnailSystem.update(game.map, dt, nowMs);
      }
      if (game.map && typeof game.map.updateFires === 'function') {
        game.map.updateFires(nowMs, foodViewBounds);
      }
      if (game.map && typeof game.map.pruneExpiredCobwebs === 'function') {
        game.map.pruneExpiredCobwebs(nowMs);
      }
      if (game.map && typeof processFlyingFireEntityCollisions === 'function') {
        processFlyingFireEntityCollisions(game.map, nowMs, fireCollisionEntitiesForGame());
      }
      if (game.map && typeof updateMapVenomProjectiles === 'function') {
        updateMapVenomProjectiles(game.map, nowMs);
      }
      if (game.map && typeof processVenomProjectileEntityCollisions === 'function') {
        processVenomProjectileEntityCollisions(game.map, nowMs, fireCollisionEntitiesForGame());
      }
      if (game.map && typeof processFoodProjectileEntityCollisions === 'function') {
        processFoodProjectileEntityCollisions(game.map, nowMs, fireCollisionEntitiesForGame());
      }
      const preyEntitiesLive = fireCollisionEntitiesForGame();
      for (let pe = 0; pe < preyEntitiesLive.length; pe++) {
        const ent = preyEntitiesLive[pe];
        if (!ent || ent === game.player) continue;
        tryTrapEntityInCobweb(ent, game.map);
        updateEntityCobwebPrey(ent, nowMs, dt);
      }
      updateHowls(dt, nowMs);
      updateHowlAnimalHits(nowMs);
      updateCauseWaveEntityDrift(dt, nowMs);
      updateCauseWaveEntityHits(nowMs);
      updatePlayerPreyEatPulls(nowMs);
      updateRollSnowballs(dt, nowMs);
      if (game.causeWaves.length && typeof FoodSystem.applyCauseWaveDrift === 'function') {
        FoodSystem.applyCauseWaveDrift(
          game.map,
          game.causeWaves,
          dt,
          foodViewBounds,
          causeWaveHitsFood,
          causeWaveVelocity
        );
      }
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
      updateSquidInkPuddles(nowMs);
      updateOctopusDisguiseState(nowMs);
      updateKrakenWhirlpools(nowMs, dt);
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
    const drawPlayer =
      hidePlayer || (game.player && game.player._eatPull)
        ? null
        : (c) => game.player.draw(c, renderCamera, timeSec);
    const drawEntitiesBelowHills = (c) => {
      drawWorldSpawnBelowHills(c, renderCamera, timeSec);
      if (drawPlayer) drawPlayerSafe(c, drawPlayer);
    };
    const divingUnder = !hidePlayer && playerIsDiving(game.player);
    const drawOnTop =
      !hidePlayer && !divingUnder && playerDrawsOnTopLayer(game.player, game.map);
    const climbMode = hidePlayer || divingUnder ? null : getTerrainClimbMode(game.player.animal);
    const drawBelowPlayerAndHills = (c, phase) => {
      const abilityNow = performance.now();
      if (phase === 'belowHills' && typeof drawRollSnowballs === 'function') {
        drawRollSnowballs(c, renderCamera, abilityNow);
      }
      if (phase === 'belowPlayer') {
        if (typeof FoodSystem !== 'undefined' && FoodSystem.drawMouthPullBelowPlayer) {
          FoodSystem.drawMouthPullBelowPlayer(c, game.map, renderCamera, timeSec, playerTier);
        }
        drawConsumePullEntities(c, renderCamera, timeSec);
        if (
          game.player &&
          !hidePlayer &&
          playerExtraBoostActive(game.player) &&
          typeof drawExtraBoostWorldMark === 'function'
        ) {
          const alpha = playerAbilityOverlayAlpha(game.player);
          if (!drawExtraBoostWorldMark(c, renderCamera, game.player._abilityFx, alpha, abilityNow)) {
            finishExtraBoostAbility(game.player, abilityNow, true);
          }
        }
      }
    };
    const drawTreeFruitMouthBelowPlayer = (c) => drawBelowPlayerAndHills(c, 'belowPlayer');
    const drawWorldBelowHills = (c) => drawBelowPlayerAndHills(c, 'belowHills');
    const spiderDrawWebAboveSpawners =
      !hidePlayer &&
      !divingUnder &&
      game.player &&
      playerSpiderWebAbilityActive(game.player);
    const craftingSpiderWithWeb =
      spiderDrawWebAboveSpawners && !drawOnTop && !divingUnder;
    const mapDrawOverlays = game.map.draw(ctx, renderCamera, timeSec, timeSec, {
      layerPhase: terrainFromCache ? 'world' : 'all',
      drawGroundInk:
        typeof drawSquidInkPuddles === 'function' ||
        typeof drawKrakenAbilityWhirlpools === 'function'
          ? function (c, cam, mapTimeSec) {
              const inkNow = performance.now();
              if (typeof drawSquidInkPuddles === 'function') drawSquidInkPuddles(c, cam, inkNow);
              if (typeof drawKrakenAbilityWhirlpools === 'function') {
                drawKrakenAbilityWhirlpools(c, cam, mapTimeSec, inkNow);
              }
            }
          : null,
      drawPlayerBelowFood: divingUnder ? drawPlayer : null,
      drawFoodBeforePlayer:
        !hidePlayer && !divingUnder && !climbMode ? drawTreeFruitMouthBelowPlayer : null,
      drawWorldBelowHills:
        typeof drawRollSnowballs === 'function' ? drawWorldBelowHills : null,
      drawPlayerBelowHills:
        !drawOnTop && !craftingSpiderWithWeb && !climbMode && !divingUnder
          ? drawEntitiesBelowHills
          : !drawOnTop && !climbMode
            ? (c) => drawWorldSpawnBelowHills(c, renderCamera, timeSec)
            : null,
      terrainClimbMode: climbMode,
      playerTier,
      hideFireId: playerBurnFxHidesFireId(game.player),
      skipFires: craftingSpiderWithWeb
    });
    const climberOverlayBeforePlayer =
      mapDrawOverlays && typeof mapDrawOverlays.beforePlayer === 'function'
        ? mapDrawOverlays.beforePlayer
        : null;
    const climberOverlayFinish =
      mapDrawOverlays && typeof mapDrawOverlays.afterPlayer === 'function'
        ? mapDrawOverlays.afterPlayer
        : typeof mapDrawOverlays === 'function'
          ? mapDrawOverlays
          : null;
    if (climbMode) {
      if (typeof FoodSystem !== 'undefined') {
        FoodSystem.drawTreeFruit(ctx, game.map, renderCamera, timeSec, game.player.getTier());
        FoodSystem.drawMouthPullBelowPlayer(ctx, game.map, renderCamera, timeSec, playerTier);
      }
      drawConsumePullEntities(ctx, renderCamera, timeSec);
      drawWorldSpawnBelowHills(ctx, renderCamera, timeSec);
      if (climberOverlayBeforePlayer) climberOverlayBeforePlayer(ctx);
      drawWorldSpawnClimbers(ctx, renderCamera, timeSec);
      drawPlayerSafe(ctx, drawPlayer);
      if (climberOverlayFinish) climberOverlayFinish(ctx);
    }
    game.map.drawBerryBushesLayer(ctx, renderCamera, timeSec);
    if (typeof FoodSystem !== 'undefined') {
      FoodSystem.drawMushroomBushesAboveBerryLayer(ctx, game.map, renderCamera, timeSec, game.player.getTier());
      if (typeof SnailSystem !== 'undefined' && SnailSystem.draw) {
        const sVb = FoodSystem.getViewBounds(renderCamera, canvas.width, canvas.height);
        SnailSystem.draw(
          ctx,
          game.map,
          renderCamera,
          timeSec,
          sVb.left,
          sVb.top,
          sVb.right,
          sVb.bottom
        );
      }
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
      if (game.map && typeof game.map.drawCobwebs === 'function') {
        game.map.drawCobwebs(
          ctx,
          renderCamera,
          stoneVb.left,
          stoneVb.top,
          stoneVb.right,
          stoneVb.bottom
        );
      }
      if (spiderDrawWebAboveSpawners) drawActiveSpiderWebBelowPlayer(ctx, renderCamera);
      if (craftingSpiderWithWeb) {
        drawWorldSpawnBelowHills(ctx, renderCamera, timeSec);
        drawPlayerSafe(ctx, drawPlayer);
      }
      if (!climbMode) {
        FoodSystem.drawTreeFruit(ctx, game.map, renderCamera, timeSec, game.player.getTier());
      }
      if (craftingSpiderWithWeb && game.map && typeof game.map.drawFires === 'function') {
        game.map.drawFires(
          ctx,
          renderCamera,
          timeSec,
          stoneVb.left,
          stoneVb.top,
          stoneVb.right,
          stoneVb.bottom,
          playerBurnFxHidesFireId(game.player)
        );
      }
    }
    if (drawOnTop) {
      drawWorldSpawnAboveHills(ctx, renderCamera, timeSec);
      drawPlayerSafe(ctx, drawPlayer);
    } else {
      drawWorldSpawnAboveHills(ctx, renderCamera, timeSec);
    }
    const foxPullWaveActive =
      !hidePlayer && game.player && playerFoxPullWaveActiveFx(game.player);
    if (
      (!hidePlayer && game.player && playerHoleShown(game.player, performance.now()) > 0.9) ||
      foxPullWaveActive
    ) {
      const abilityNow = performance.now();
      drawPlayerAbilityOverlays(ctx, game.player, renderCamera, timeSec, abilityNow);
      if (playerHoleShown(game.player, abilityNow) > 0.9) {
        drawPlayerBurnFx(ctx, game.player, renderCamera, timeSec, abilityNow);
      }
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
    drawPlayerChatBubble(ctx, game.player, renderCamera, timeSec);
    drawWorldEntityChatBubbles(ctx, renderCamera);
    updateChatInputPosition();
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
  try {
    updateUI(timestamp);
    updateUpgradeUI(timestamp);
    updateFpsCounter();
  } catch (err) {
    console.error('Game UI error:', err);
  }

  requestAnimationFrame(gameLoop);
}

init();
requestAnimationFrame(gameLoop);

window.applyPlayerXp = applyPlayerXp;
window.grantPlayerXp = grantPlayerXp;
window.grantPlayerXpContinuous = grantPlayerXpContinuous;
window.checkPendingUpgrade = checkPendingUpgrade;
