// Mope.io September 2017 - Main Game
// Browser-based .io game

function formatAnimalName(key) {
  const special = { arctichare: 'Arctic Hare', killerwhale: 'Killer Whale', bluewhale: 'Blue Whale',
    snowleopard: 'Snow Leopard', sabertooth: 'Sabertooth Tiger' };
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
if (minimapCanvas && TEMP_DISABLE_MINIMAP) {
  minimapCanvas.style.display = 'none';
} else if (minimapCanvas) {
  minimapCanvas.style.display = '';
}

// Resize canvas to fill window (ensure minimum size to prevent blank 0x0 canvas)
function resize() {
  const w = Math.max(100, window.innerWidth || 100);
  const h = Math.max(100, window.innerHeight || 100);
  canvas.width = w;
  canvas.height = h;
  if (minimapCanvas) {
    minimapCanvas.width = MAP_TILES_W;
    minimapCanvas.height = MAP_TILES_H;
  }
}
resize();
window.addEventListener('resize', resize);

// Player sprite loader — collision uses only non-transparent pixels (see collisionSamples)
const PLAYER_SPRITE_ALPHA_THRESHOLD = 28;
/** Sample every Nth pixel horizontally/vertically when building collision points (balance cost vs smoothness). */
const PLAYER_COLLISION_PIXEL_STEP = 10;
const PLAYER_COLLISION_SAMPLES_MAX = 480;

const PlayerSprite = {
  mouse: null,
  imgWidth: 0,
  imgHeight: 0,
  /** Array of { lx, ly } in world units from sprite center (pivot); matches map hill collision. */
  collisionSamples: null,
  load(callback) {
    const img = new Image();
    img.onload = () => {
      try {
        this.mouse = img;
        this.imgWidth = img.naturalWidth || img.width;
        this.imgHeight = img.naturalHeight || img.height;
        this._buildCollisionSamplesFromImage(img);
      } catch (e) {
        console.warn('PlayerSprite collision samples skipped:', e && e.message ? e.message : e);
        this.collisionSamples = [{ lx: 0, ly: 0 }];
      }
      if (callback) callback();
    };
    img.onerror = () => {
      this.collisionSamples = null;
      if (callback) callback();
    };
    img.src = MOUSE_SPRITE_PATH;
  },
  _buildCollisionSamplesFromImage(img) {
    const w = this.imgWidth;
    const h = this.imgHeight;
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

// Camera zoom (default computed after resize)
function getDefaultScale() {
  return Math.min(canvas.width / (15 * TILE_SIZE), canvas.height / (8 * TILE_SIZE));
}
const MIN_SCALE = 0.1;  // allows zooming out to see more of the map
const MAX_SCALE = typeof CAMERA_MAX_SCALE !== 'undefined' ? CAMERA_MAX_SCALE : 3;
const ZOOM_FACTOR = 1.12;

// Game state
const game = {
  map: null,
  player: null,
  foods: [],
  bots: [],
  particles: [],
  camera: { x: 0, y: 0, scale: 1 },
  keys: {},
  mouse: { x: 0, y: 0, worldX: 0, worldY: 0 },
  mouseLeftHeld: false,
  mouseInitialized: false,
  lastTime: 0,
  spawnChoice: null,
  cameraScaleInitialized: false,
  ready: false,
  floatingMessage: null,  // { text, until } - drawn above player in world
  /** When true, minimap draws chunk border grid (see /sb, /hb). */
  showMinimapChunkBorders: false,
  /** When true, minimap draws resource-spawner tier (1–3) on each chunk (see /st, /ht). */
  showMinimapChunkTiers: false,
  /** When true, minimap marks fruit trees: banana=yellow, coconut=brown (see /show ft, /hide ft). */
  showMinimapFruitTrees: false,
};

// Player class
class Player {
  constructor() {
    // Spawn in center of map (land)
    this.x = MAP_CONFIG.width / 2;
    this.y = MAP_CONFIG.height / 2;
    this.vx = 0;
    this.vy = 0;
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
    this.dashCooldown = 0;
    this.movedTowardCursor = false;
    this.currentMoveSpeed = 0;
    this.updateFromAnimal();
  }

  updateFromAnimal() {
    const def = LAND_ANIMALS[this.animal] || OCEAN_ANIMALS[this.animal] || ARCTIC_ANIMALS[this.animal];
    if (def) {
      this.speed = def.speed;
      this.color = def.color;
      this.size = def.size + Math.min(this.xp / 30000, 10);
    }
  }

  getTier() {
    return getTier(this.xp);
  }

  getXPForNextTier() {
    const tier = this.getTier();
    if (tier >= 16) return Infinity;
    return TIERS[tier].max;
  }

  dash() {
    if (this.dashCooldown > 0) return;
    const targetX = game.mouseInitialized ? game.mouse.worldX : this.x;
    const targetY = game.mouseInitialized ? game.mouse.worldY : this.y;
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      const nx = dx / dist;
      const ny = dy / dist;
      let dashSpeed = TILE_SIZE * 4.5;  // stronger dash to compensate for strong river current
      const dashBiome = game.map.getBiome(this.x, this.y);
      if (
        !game.map.isOnLakeIsland(this.x, this.y) &&
        (game.map.isInWaterOrLavaMainArea(this.x, this.y) ||
          dashBiome === BIOMES.MUD ||
          game.map.isInWaterSpot(this.x, this.y))
      ) {
        dashSpeed *= 0.5;  // same slow as water/lava on mud
      }
      const current = game.map.getRiverCurrent(this.x, this.y, true);
      if (current.vx !== 0 || current.vy !== 0) {
        const currentMag = Math.hypot(current.vx, current.vy);
        const currentDirX = current.vx / currentMag;
        const currentDirY = current.vy / currentMag;
        const cosAngle = nx * currentDirX + ny * currentDirY;  // 1 = with, -1 = against
        const angleFactor = 0.5 + 0.5 * cosAngle;  // 0..1
        dashSpeed *= 0.6 + 0.8 * angleFactor;    // 0.6 when against, 1.4 when with
      }
      this.vx += nx * dashSpeed;
      this.vy += ny * dashSpeed;
      this.dashCooldown = 1; // 1 second cooldown
    }
  }

  move(dt) {
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.invulnerable > 0) this.invulnerable = Math.max(0, this.invulnerable - dt * 60);

    // Boost periodically while holding left-click
    if (game.mouseLeftHeld && this.dashCooldown <= 0) this.dash();

    // Apply dash velocity (smooth decay over time)
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const inRiver = game.map.isInRiver(this.x, this.y);
    const dashDecay = (inRiver && this.dashCooldown <= 0) ? 0.3 : 0.94;  // decay fast when dash ends in river so current takes over immediately
    this.vx *= dashDecay;
    this.vy *= dashDecay;

    // River current: always pushes; player movement speed modulated by angle relative to current
    const isDashing = this.dashCooldown > 0;
    const current = game.map.getRiverCurrent(this.x, this.y, isDashing);
    this.x += current.vx * dt;
    this.y += current.vy * dt;

    // Target: mouse cursor
    const targetX = game.mouseInitialized ? game.mouse.worldX : this.x;
    const targetY = game.mouseInitialized ? game.mouse.worldY : this.y;
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const dist = Math.hypot(dx, dy);

    const deadZone = 1;
    const transitionWidth = this.size * 2;
    const alignThreshold = 0.35;  // ~20 degrees - must face cursor before moving

    // Compute angle to cursor (for rotation and alignment check)
    let angleDiff = Math.PI;  // default: not aligned
    if (game.mouseInitialized && dist > deadZone) {
      const targetAngle = Math.atan2(dy, dx) - Math.PI / 2;
      angleDiff = targetAngle - this.angle;
      while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
      while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
    }

    // 1. First rotate towards cursor (nose points toward mouse)
    if (game.mouseInitialized && dist > 1) {
      const rotSpeed = 10;
      this.angle += angleDiff * (1 - Math.exp(-rotSpeed * dt));
    }

    // 2. Then move in the direction the player is facing
    // Only require alignment when standing still (avoids "leap to the side"); when moving, keep going
    const aligned = dist <= deadZone || this.movedTowardCursor || Math.abs(angleDiff) < alignThreshold;
    if (dist > deadZone && aligned) {
      const excess = dist - deadZone;
      const t = Math.min(1, excess / transitionWidth);
      const smoothFactor = t * t * (3 - 2 * t);
      let waterSlow = 1;
      if (!game.map.isOnLakeIsland(this.x, this.y)) {
        const moveBiome = game.map.getBiome(this.x, this.y);
        if (game.map.isInRiver(this.x, this.y)) waterSlow = 0.65;  // river: can't move against current without dash
        else if (game.map.isInWaterOrLavaMainArea(this.x, this.y)) waterSlow = 0.42;  // lake & lava: slightly slower
        else if (moveBiome === BIOMES.MUD) waterSlow = 0.42;  // mud: same as open water
        else if (game.map.isInWaterSpot(this.x, this.y)) waterSlow = 0.42;  // small water spots: same as water
      }
      let maxSpeed = TILE_SIZE * 3 * smoothFactor * waterSlow;  // px/s
      const nx = Math.cos(this.angle + Math.PI / 2);
      const ny = Math.sin(this.angle + Math.PI / 2);
      const moveCurrent = game.map.getRiverCurrent(this.x, this.y, false);
      if (moveCurrent.vx !== 0 || moveCurrent.vy !== 0) {
        const currentMag = Math.hypot(moveCurrent.vx, moveCurrent.vy);
        const currentDirX = moveCurrent.vx / currentMag;
        const currentDirY = moveCurrent.vy / currentMag;
        const cosAngle = nx * currentDirX + ny * currentDirY;  // 1 = with current, -1 = against
        const angleFactor = 0.5 + 0.5 * cosAngle;  // 0..1: against to with
        maxSpeed += currentMag * angleFactor;  // add current to speed when aligned; less when against
      }
      // Speed decreases only when cursor is within 100px of center
      let targetSpeed = dist >= 100 ? maxSpeed : maxSpeed * (dist / 100);
      // Slow down when need to turn (large angleDiff) - speed up once aligned
      const turnSlowdown = Math.max(0.4, 1 - Math.abs(angleDiff) / (Math.PI * 0.9));
      targetSpeed *= turnSlowdown;
      // Accelerate quickly toward target speed
      const acceleration = maxSpeed * 12;  // reach max in ~80ms
      this.currentMoveSpeed = Math.min(targetSpeed, this.currentMoveSpeed + acceleration * dt);
      const moveSpeed = Math.min(this.currentMoveSpeed * dt, dist - deadZone);
      this.x += nx * moveSpeed;
      this.y += ny * moveSpeed;
      this.movedTowardCursor = true;
    } else {
      this.movedTowardCursor = false;
      this.currentMoveSpeed = 0;
    }

    const hillResolved = game.map.resolvePlayerHillCollision(this.x, this.y, this.angle, {
      imgW: PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH,
      imgH: PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT,
      cameraScale: game.camera.scale
    });
    const mushResolved = FoodSystem.resolvePlayerMushroomBushCollision(
      game.map,
      hillResolved.x,
      hillResolved.y,
      this.angle,
      {
        imgW: PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH,
        imgH: PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT,
        cameraScale: game.camera.scale
      }
    );
    this.x = mushResolved.x;
    this.y = mushResolved.y;

    // Bounds
    this.x = Math.max(this.size, Math.min(game.map.width - this.size, this.x));
    this.y = Math.max(this.size, Math.min(game.map.height - this.size, this.y));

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
   * Full sprite (green disk + image). Invoked from map.draw via drawPlayerBelowHills before resource spawners
   * and hill/rock layers so spawners and hills draw on top of the player.
   */
  draw(ctx, camera) {
    const sx = (this.x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (this.y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const imgW = PlayerSprite.imgWidth || MOUSE_SPRITE_REF_WIDTH;
    const imgH = PlayerSprite.imgHeight || MOUSE_SPRITE_REF_HEIGHT;
    const tileOnScreen = TILE_SIZE * camera.scale;
    const scale = tileOnScreen / imgH;
    const MOUSE_W = imgW * scale;
    const MOUSE_H = tileOnScreen;
    const contourRadius = (MOUSE_CONTOUR_DIAMETER_PX / 2) * scale;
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
    ctx.arc(contourCx, contourCy, contourRadius, 0, Math.PI * 2);
    ctx.fill();

    if (PlayerSprite.mouse) {
      ctx.drawImage(PlayerSprite.mouse, imgOffsetX, imgOffsetY, MOUSE_W, MOUSE_H);
    } else {
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, MOUSE_W / 2, MOUSE_H / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Food class
class Food {
  constructor(x, y, type) {
    this.x = x;
    this.y = y;
    this.type = type;
    const def = FOOD_TYPES[type] || FOOD_TYPES.berry;
    this.xp = def.xp;
    this.color = def.color;
    this.size = def.size;
  }

  draw(ctx, camera) {
    Textures.drawFood(ctx, this.x, this.y, this.type, this.size, camera);
  }
}

// Bot (AI animal)
class Bot {
  constructor(x, y, animal, xp) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;
    this.xp = xp || 0;
    this.animal = animal;
    this.health = 100;
    this.maxHealth = 100;
    this.size = 12;
    this.speed = 1;
    this.color = '#8B4513';
    this.target = null;
    this.updateFromAnimal();
  }

  updateFromAnimal() {
    const def = LAND_ANIMALS[this.animal] || OCEAN_ANIMALS[this.animal] || ARCTIC_ANIMALS[this.animal];
    if (def) {
      this.speed = def.speed;
      this.color = def.color;
      this.size = def.size + Math.min(this.xp / 30000, 10);
    }
  }

  getTier() {
    return getTier(this.xp);
  }

  move(dt) {
    // Simple AI: move toward food or wander
    if (this.target && game.foods.includes(this.target)) {
      const dx = this.target.x - this.x;
      const dy = this.target.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 5) {
        this.vx += (dx / dist) * this.speed * 80 * dt;
        this.vy += (dy / dist) * this.speed * 80 * dt;
      }
    } else {
      this.vx += (Math.random() - 0.5) * 20 * dt;
      this.vy += (Math.random() - 0.5) * 20 * dt;
    }
    this.vx *= 0.95;
    this.vy *= 0.95;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.x = Math.max(this.size, Math.min(game.map.width - this.size, this.x));
    this.y = Math.max(this.size, Math.min(game.map.height - this.size, this.y));
    if (Math.abs(this.vx) > 0.5 || Math.abs(this.vy) > 0.5) {
      this.angle = Math.atan2(this.vy, this.vx);
    }
  }

  draw(ctx, camera) {
    const sx = (this.x - camera.x) * camera.scale + ctx.canvas.width / 2;
    const sy = (this.y - camera.y) * camera.scale + ctx.canvas.height / 2;
    const scale = camera.scale * (this.health / this.maxHealth * 0.5 + 0.5);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(this.angle);
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.size * scale, this.size * 0.7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

// Spawn food
function spawnFood() {
  const types = ['berry', 'berry', 'berry', 'mushroom', 'redmushroom', 'carrot', 'plankton', 'lilypad', 'meat_small'];
  const x = Math.random() * game.map.width;
  const y = Math.random() * game.map.height;
  const biome = game.map.getBiome(x, y);
  let type = types[Math.floor(Math.random() * types.length)];
  if (biome === BIOMES.OCEAN) type = Math.random() < 0.7 ? 'plankton' : 'berry';
  if (biome === BIOMES.ARCTIC) type = Math.random() < 0.5 ? 'berry' : 'mushroom';
  game.foods.push(new Food(x, y, type));
}

// Spawn bots
function spawnBots() {
  const landAnimals = Object.keys(LAND_ANIMALS);
  for (let i = 0; i < 20; i++) {
    const animal = landAnimals[Math.floor(Math.random() * Math.min(5, landAnimals.length))];
    const def = LAND_ANIMALS[animal];
    const xp = def.xp + Math.random() * (TIERS[def.tier].max - def.xp) * 0.5;
    const x = MAP_CONFIG.width / 2 + (Math.random() - 0.5) * 1200;
    const y = MAP_CONFIG.height / 2 + (Math.random() - 0.5) * 1200;
    const bot = new Bot(x, y, animal, xp);
    game.bots.push(bot);
  }
}

// Get upgrade choices based on biome and tier
function getUpgradeChoices() {
  const tier = game.player.getTier();
  const nextTier = tier + 1;
  if (nextTier > 16) return [];
  const choices = [];
  const biome = game.map.getBiome(game.player.x, game.player.y);
  const animalSet = biome === BIOMES.OCEAN ? OCEAN_ANIMALS :
    biome === BIOMES.ARCTIC ? ARCTIC_ANIMALS : LAND_ANIMALS;
  const biomeName = biome === BIOMES.OCEAN ? 'ocean' : biome === BIOMES.ARCTIC ? 'arctic' : 'land';
  for (const [name, def] of Object.entries(animalSet)) {
    if (def.tier === nextTier) choices.push({ name, def, biome: biomeName });
  }
  // At mole/fox tier, allow switching to other biomes
  if (nextTier === 4 || nextTier === 6) {
    const otherSets = biome === BIOMES.OCEAN ? [LAND_ANIMALS, ARCTIC_ANIMALS] :
      biome === BIOMES.ARCTIC ? [LAND_ANIMALS, OCEAN_ANIMALS] : [OCEAN_ANIMALS, ARCTIC_ANIMALS];
    for (const other of otherSets) {
      for (const [name, def] of Object.entries(other)) {
        if (def.tier === nextTier && !choices.find(c => c.name === name))
          choices.push({ name, def, biome: name.includes('arctic') ? 'arctic' : name in OCEAN_ANIMALS ? 'ocean' : 'land' });
      }
    }
  }
  return choices.slice(0, 4);
}

// Check food collision
function checkFoodCollision() {
  const p = game.player;
  for (let i = game.foods.length - 1; i >= 0; i--) {
    const f = game.foods[i];
    const dist = Math.hypot(f.x - p.x, f.y - p.y);
    if (dist < p.size + f.size) {
      p.xp += f.xp;
      p.updateFromAnimal();
      game.foods.splice(i, 1);
    }
  }
}

// Check bot collision (predator/prey) - 1s attack interval per spec
function checkBotCollision(dt) {
  const p = game.player;
  if (p.invulnerable > 0) return;
  const now = performance.now() / 1000;
  for (const bot of game.bots) {
    const dist = Math.hypot(bot.x - p.x, bot.y - p.y);
    if (dist < p.size + bot.size + 5) {
      const pTier = p.getTier();
      const bTier = bot.getTier();
      if (bTier > pTier) {
        if (now - p.lastHitTime >= 1) {
          p.health -= 25;
          p.lastHitTime = now;
          if (p.health <= 0) die();
        }
      } else if (bTier < pTier) {
        if (now - (bot.lastHitTime || 0) >= 1) {
          bot.health -= 30;
          bot.lastHitTime = now;
          if (bot.health <= 0) {
            p.xp += 65;
            game.bots.splice(game.bots.indexOf(bot), 1);
          }
        }
      }
    }
  }
}

// Bots find food
function updateBotTargets() {
  for (const bot of game.bots) {
    if (!bot.target || !game.foods.includes(bot.target)) {
      let best = null;
      let bestDist = 300;
      for (const f of game.foods) {
        const dist = Math.hypot(f.x - bot.x, f.y - bot.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = f;
        }
      }
      bot.target = best;
    }
  }
}

// Bots eat food
function updateBotFood() {
  for (const bot of game.bots) {
    for (let i = game.foods.length - 1; i >= 0; i--) {
      const f = game.foods[i];
      if (Math.hypot(f.x - bot.x, f.y - bot.y) < bot.size + f.size) {
        bot.xp += f.xp;
        bot.updateFromAnimal();
        game.foods.splice(i, 1);
        bot.target = null;
        break;
      }
    }
  }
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
  game.player = new Player();
  game.player.xp = prevXp;
  game.player.updateFromAnimal();
  game.spawnChoice = null;
}

function doUpgrade(choice) {
  game.player.animal = choice.name;
  game.player.biome = choice.biome;
  game.player.updateFromAnimal();
  game.spawnChoice = null;
}

// Input
document.addEventListener('keydown', e => {
  game.keys[e.code] = true;
  if (e.code === 'Space') game.player.running = true;
  if (e.code === 'Enter' && game.spawnChoice) {
    e.preventDefault();
    doUpgrade(game.spawnChoice);
  }
});
document.addEventListener('keyup', e => {
  game.keys[e.code] = false;
  if (e.code === 'Space') game.player.running = false;
});
canvas.addEventListener('mousedown', e => {
  if (e.button === 0) {
    game.mouseLeftHeld = true;
    game.player.dash();
  } else if (e.button === 1) {
    e.preventDefault();
    game.camera.scale = getDefaultScale();
    game.cameraScaleInitialized = true;
  }
});
const gameContainer = document.getElementById('game-container');
gameContainer.addEventListener('wheel', e => {
  e.preventDefault();
  e.stopPropagation();
  if (e.deltaY > 0) {
    game.camera.scale = Math.max(MIN_SCALE, game.camera.scale / ZOOM_FACTOR);
  } else {
    game.camera.scale = Math.min(MAX_SCALE, game.camera.scale * ZOOM_FACTOR);
  }
}, { passive: false });
document.addEventListener('mouseup', e => {
  if (e.button === 0) game.mouseLeftHeld = false;
});
canvas.addEventListener('mousemove', e => {
  game.mouseInitialized = true;
  const rect = canvas.getBoundingClientRect();
  game.mouse.x = e.clientX - rect.left;
  game.mouse.y = e.clientY - rect.top;
  game.mouse.worldX = game.camera.x + (game.mouse.x - canvas.width/2) / game.camera.scale;
  game.mouse.worldY = game.camera.y + (game.mouse.y - canvas.height/2) / game.camera.scale;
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
}

document.addEventListener('keydown', e => {
  if (e.code === 'Enter' && !chatOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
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
    'Commands: /tp x y, /pos, /sb, /hb, /st, /ht, /show ft, /hide ft';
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
        game.player = new Player();
        game.camera.x = game.player.x;
        game.camera.y = game.player.y;
        game.ready = true;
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

// Update UI - no HUD: water drop, upgrade text, death message removed
function updateUI() {
  const hud = document.getElementById('hud-status');
  if (hud) {
    hud.innerHTML = '';
    hud.style.display = 'none';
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
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Loading...', canvas.width / 2, canvas.height / 2);
    if (game.initError) {
      ctx.fillStyle = '#ff6b6b';
      ctx.font = '14px sans-serif';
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
    game.mouse.worldX = game.camera.x + (game.mouse.x - canvas.width / 2) / game.camera.scale;
    game.mouse.worldY = game.camera.y + (game.mouse.y - canvas.height / 2) / game.camera.scale;
  }

  try {
    game.player.move(dt);
    game.bots.forEach(b => b.move(dt));
    updateBotTargets();
    updateBotFood();
    checkFoodCollision();
    const nowMs = performance.now();
    const camLerp = 1 - Math.exp(-8 * dt);
    game.camera.x += (game.player.x - game.camera.x) * camLerp;
    game.camera.y += (game.player.y - game.camera.y) * camLerp;
    const CAM_SNAP_EPS = 0.04;
    if (Math.abs(game.player.x - game.camera.x) < CAM_SNAP_EPS) game.camera.x = game.player.x;
    if (Math.abs(game.player.y - game.camera.y) < CAM_SNAP_EPS) game.camera.y = game.player.y;
    if (!game.cameraScaleInitialized) {
      game.camera.scale = getDefaultScale();
      game.cameraScaleInitialized = true;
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
    checkBotCollision(dt);
  } catch (err) {
    console.error('Game tick error:', err);
  }

  // Draw
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  try {
    game.map.draw(ctx, game.camera, timeSec, timeSec, {
      drawPlayerBelowHills: (c) => game.player.draw(c, game.camera)
    });
    game.map.drawBerryBushesLayer(ctx, game.camera, timeSec);
    if (typeof FoodSystem !== 'undefined') {
      FoodSystem.drawMushroomBushesAboveBerryLayer(ctx, game.map, game.camera, timeSec);
      FoodSystem.drawTreeFruit(ctx, game.map, game.camera, timeSec);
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
      ctx.font = '16px sans-serif';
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
          game.showMinimapFruitTrees
        );
      }
    }
  } catch (err) {
    console.error('Game draw error:', err);
    ctx.fillStyle = '#ff6b6b';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Draw error: ' + (err.message || err), 20, 40);
  }
  updateUI();
  updateFpsCounter();

  requestAnimationFrame(gameLoop);
}

init();
requestAnimationFrame(gameLoop);
