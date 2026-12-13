// Ocean AI snails: wander, tuck, food/healing-stone interaction, tier-8+ player bites.

const SNAIL_SIZE_TILES = 1.25;
const SNAIL_MAX_OCEAN = 110;
const SNAIL_REGEN_INTERVAL_MS = 3500;
const SNAIL_REGEN_BATCH = 14;
const SNAIL_MAX_HEALTH = 10;
const SNAIL_BITE_DAMAGE = 2;
const SNAIL_BITE_MIN_TIER = 8;
const SNAIL_MOVE_SPEED_TILES = 0.42;
const SNAIL_WANDER_TURN_INTERVAL_MS = 2200;
const SNAIL_WANDER_TURN_JITTER_MS = 1400;
const SNAIL_CONTOUR_COLOR = '#3d8fd9';
/** Visible shell width / full image width (trims transparent padding). */
const SNAIL_SPRITE_BODY_WIDTH_FRAC = 0.86;
/** Inner contour diameter in sprite px at 500×500 art; scales with drawn snail height. */
const SNAIL_CONTOUR_INNER_DIAM_REF_PX = 335;
const SNAIL_SPRITE_REF_HEIGHT =
  typeof MOUSE_SPRITE_REF_HEIGHT !== 'undefined' ? MOUSE_SPRITE_REF_HEIGHT : 500;
/** Screen-space contour ring vs early-tier player ring at 500px art. */
const SNAIL_CONTOUR_RING_THICKNESS_MULT = 1.72;
/** Freeze dot layout on snail (tighter / smaller than player arctic freeze). */
const SNAIL_ARCTIC_FREEZE_CIRCLE_SPREAD_MULT = 0.78;
const SNAIL_ARCTIC_FREEZE_DOT_RADIUS_MULT = 0.68;
const SNAIL_TUCK_CHANCE = 0.75;
const SNAIL_UNTUCK_AFTER_DAMAGE_MS = 3000;
const SNAIL_COLLISION_RADIUS_MULT = (SNAIL_SIZE_TILES * SNAIL_SPRITE_BODY_WIDTH_FRAC) / 2;
const SNAIL_DRAG_COUPLING = 0.52;
const SNAIL_DRAG_PLAYER_SLOW = 0.28;
const SNAIL_PLACE_ATTEMPTS = 90;
const SNAIL_FORBIDDEN_FOOD = { clam: true, conch: true, watermelon: true };

const SnailImages = {
  _cache: {},
  get(name) {
    return this._cache[name] || null;
  },
  load() {
  const names = [
    ['snail', 'animals/AI/snail.png'],
    ['snail_tucked', 'animals/AI/snail_tucked.png']
  ];
    for (let i = 0; i < names.length; i++) {
      const key = names[i][0];
      if (this._cache[key]) continue;
      const img = new Image();
      img.src = names[i][1];
      this._cache[key] = img;
    }
  }
};

function snailCollisionRadiusPx(ts) {
  return SNAIL_COLLISION_RADIUS_MULT * ts;
}

function snailMaxHealth() {
  if (typeof samplePlayerHealthStat === 'function') return samplePlayerHealthStat(7);
  return SNAIL_MAX_HEALTH;
}

function snailEnsureHealth(s) {
  if (!s) return;
  if (s.maxHealth == null) s.maxHealth = snailMaxHealth();
  if (s.health == null) s.health = s.maxHealth;
}

function snailContourRadiusWorld(ts) {
  return snailCollisionRadiusPx(ts);
}

function snailGetCenter(s) {
  return { x: s.x, y: s.y };
}

function snailIsInOceanWater(map, x, y) {
  if (!map) return false;
  if (map.isInRiver && map.isInRiver(x, y)) return true;
  const base = map.getBaseBiome(x, y);
  if (base === BIOMES.OCEAN) return true;
  if (typeof map.getBiome === 'function' && map.getBiome(x, y) === BIOMES.LAKE) return true;
  return false;
}

function snailPointBlocked(map, x, y, r) {
  if (!map) return true;
  if (!snailIsInOceanWater(map, x, y) && !(map.isInRiver && map.isInRiver(x, y))) {
    const base = map.getBaseBiome(x, y);
    if (base !== BIOMES.OCEAN) return true;
  }
  if (typeof healingStonePointBlocked === 'function' && healingStonePointBlocked(map, x, y, r, 'ocean', null)) {
    return true;
  }
  return false;
}

function snailTryPlace(map) {
  const ts = map.tileSize || TILE_SIZE;
  const r = snailCollisionRadiusPx(ts);
  const rng = Math.random;
  for (let att = 0; att < SNAIL_PLACE_ATTEMPTS; att++) {
    let x;
    let y;
    if (typeof foodPickOceanPointInRect === 'function') {
      const bounds = { left: 0, right: map.width, top: map.arcticHeight, bottom: map.height };
      const pt = foodPickOceanPointInRect(map, rng, bounds, FOOD_OCEAN_SCATTER_MIN_DEPTH, FOOD_OCEAN_PLACEMENT_DEPTH_BIAS);
      if (!pt) continue;
      x = pt.x;
      y = pt.y;
    } else {
      x = rng() * map.width;
      y = map.arcticHeight + rng() * (map.height - map.arcticHeight);
    }
    if (!snailIsInOceanWater(map, x, y)) continue;
    if (snailPointBlocked(map, x, y, r)) continue;
    const sn = snailMake(x, y);
    if (!map.snails) map.snails = [];
    map.snails.push(sn);
    return true;
  }
  return false;
}

function snailMake(x, y) {
  const maxH = snailMaxHealth();
  const sn = {
    x,
    y,
    vx: 0,
    vy: 0,
    angle: Math.random() * Math.PI * 2,
    water: 100,
    health: maxH,
    maxHealth: maxH,
    animal: 'turtle',
    tucked: false,
    _wanderUntilMs: 0,
    _wanderTargetAngle: null,
    _holeIn: false,
    _holeHide: null,
    _lastDamageMs: null,
    _untuckAfterMs: null,
    _healingStoneHealMult: 1,
    _healthBarDisplay: 1,
    _healthBarShown: false,
    _healingStoneAuraAlpha: 0,
    _isOceanSnail: true,
    _healthSizeMult: 1,
    _died: false,
    _deathDrawAlpha: 1,
    getCenter() {
      return { x: this.x, y: this.y };
    }
  };
  return sn;
}

function snailInit(map) {
  SnailImages.load();
  map.snails = map.snails || [];
  const target = Math.min(SNAIL_MAX_OCEAN, 88);
  let guard = 0;
  while (map.snails.length < target && guard++ < 40) snailTryPlace(map);
  map._snailNextRegenMs = performance.now() + SNAIL_REGEN_INTERVAL_MS;
}

function snailProcessRegen(map, nowMs) {
  if (map._snailNextRegenMs == null) map._snailNextRegenMs = nowMs + SNAIL_REGEN_INTERVAL_MS;
  if (nowMs < map._snailNextRegenMs) return;
  map._snailNextRegenMs = nowMs + SNAIL_REGEN_INTERVAL_MS;
  const list = map.snails;
  if (!list) return;
  for (let b = 0; b < SNAIL_REGEN_BATCH && list.length < SNAIL_MAX_OCEAN; b++) {
    if (!snailTryPlace(map)) break;
  }
}

function snailPickWanderAngle(sn) {
  sn._wanderTargetAngle = sn.angle + (Math.random() - 0.5) * Math.PI * 1.35;
  const gap = SNAIL_WANDER_TURN_INTERVAL_MS + Math.random() * SNAIL_WANDER_TURN_JITTER_MS;
  sn._wanderUntilMs = performance.now() + gap;
}

function snailUpdateHoleHide(sn, nowMs) {
  if (!sn || !game.map) return;
  const tNow = nowMs != null ? nowMs : performance.now();
  if (!sn._holeHide) sn._holeHide = { phase: 'out', startMs: tNow, dur: HOLE_ANIM_MS, from: 1 };
  const h = sn._holeHide;
  const elapsed = (tNow - h.startMs) / (h.dur > 0 ? h.dur : HOLE_ANIM_MS);
  if (h.phase === 'drop' && elapsed >= 1) h.phase = 'hidden';
  if (h.phase === 'climb' && elapsed >= 1) h.phase = 'out';
  const center = snailGetCenter(sn);
  const hole = typeof holeForEntityAt === 'function' ? holeForEntityAt(sn) : game.map.holeAt(center.x, center.y);
  let wantIn = !!hole;
  if (wantIn && hole && sn._holeIn && typeof game.map.whirlpoolAt === 'function') {
    const wp = game.map.whirlpoolAt(center.x, center.y);
    if (wp && Math.random() < 0.018) {
      const outAng = Math.atan2(center.y - wp.y, center.x - wp.x);
      sn._wanderTargetAngle = outAng - Math.PI / 2;
      wantIn = false;
    }
  }
  if (wantIn === !!sn._holeIn) return;
  const shown =
    typeof playerHoleShown === 'function' ? playerHoleShown(sn, tNow) : sn._holeIn ? 0 : 1;
  sn._holeIn = wantIn;
  h.phase = wantIn ? 'drop' : 'climb';
  h.from = shown;
  h.startMs = tNow;
  h.dur = HOLE_ANIM_MS;
}

function snailSlideOnHills(map, sn, oldX, oldY, r) {
  if (!FOOD_HILL_COLLISION_ENABLED || typeof foodSlideItemOnHills !== 'function') return false;
  const stub = { x: sn.x, y: sn.y, kind: 'plankton', active: true, landed: true };
  const pinched = foodSlideItemOnHills(map, stub, oldX, oldY, r);
  sn.x = stub.x;
  sn.y = stub.y;
  return !!pinched;
}

function snailClipMove(map, sn, dx, dy) {
  const ts = map.tileSize || TILE_SIZE;
  const r = snailCollisionRadiusPx(ts);
  if (typeof clipDisplacementAgainstBodies !== 'function' || typeof map.collectHillBodiesNear !== 'function') {
    return { dx, dy };
  }
  const bodies = map.collectHillBodiesNear(sn.x, sn.y, r + ts * 2, null);
  if (!bodies || !bodies.length) return { dx, dy };
  const clip = clipDisplacementAgainstBodies(sn.x, sn.y, dx, dy, r, bodies);
  return { dx: clip.dx, dy: clip.dy };
}

function snailUpdateWater(sn, map, dt) {
  if (entityIsHiddenInHoleOrWhirlpool(sn)) return;
  const inSource = snailIsInOceanWater(map, sn.x, sn.y);
  if (inSource) {
    if (
      typeof playerIsBurning === 'function' &&
      playerIsBurning(sn) &&
      !sn._burnWaterSingleTick
    ) {
      sn._burnExtinguishOnNextTick = true;
    }
    if (sn.water < 100) sn.water = Math.min(100, sn.water + WATER_OCEAN_REFILL_PER_SEC * dt);
    return;
  }
  sn.water = Math.max(0, sn.water - WATER_OCEAN_LAND_DRAIN_PER_SEC * dt);
}

function snailConfigureBurnAfterIgnite(sn, nowMs) {
  if (!sn || !sn._isOceanSnail) return;
  const map = typeof game !== 'undefined' && game.map ? game.map : null;
  if (!map || !snailIsInOceanWater(map, sn.x, sn.y)) return;
  const burnMs =
    typeof LAVA_DAMAGE_INTERVAL_MS !== 'undefined' ? LAVA_DAMAGE_INTERVAL_MS : 1000;
  sn._burnExtinguishOnNextTick = false;
  sn._burnWaterSingleTick = true;
  sn._burnWaterSingleTickDone = false;
  sn._burnUntilMs = nowMs + burnMs;
}

function snailTryStationaryFireIgnite(map, sn, nowMs) {
  if (!map || !sn || sn._died || sn._eatPull || !(sn.health > 0)) return;
  if (!snailIsInOceanWater(map, sn.x, sn.y)) return;
  if (typeof map.getOverlappingFire !== 'function') return;
  const ts = map.tileSize || TILE_SIZE;
  const r = snailCollisionRadiusPx(ts);
  const fire = map.getOverlappingFire(sn.x, sn.y, r);
  if (!fire) return;
  if (typeof fireWasShotByEntity === 'function' && fireWasShotByEntity(fire, sn)) return;
  if (typeof playerCanBurnFromFire === 'function' && !playerCanBurnFromFire(sn, fire)) return;
  const fireScale =
    fire.sizeScale != null
      ? fire.sizeScale
      : typeof fireCurrentSizeScale === 'function'
        ? fireCurrentSizeScale(fire, nowMs)
        : 1;
  if (typeof playerIgnite === 'function') {
    playerIgnite(sn, nowMs, {
      x: fire.x,
      y: fire.y,
      size:
        ts *
        (typeof FIRE_HEIGHT_TILES !== 'undefined' ? FIRE_HEIGHT_TILES : 0.75) *
        fireScale *
        (typeof fireDrawSizeMult === 'function' ? fireDrawSizeMult(fire) : 1),
      hideFireId: fire.id
    });
  }
  if (typeof map.removeFire === 'function') map.removeFire(fire);
}

function snailDeathShrinkMs() {
  return typeof DEATH_SHRINK_MS !== 'undefined' ? DEATH_SHRINK_MS : 220;
}

function snailDeathDisappearMs() {
  return typeof DEATH_DISAPPEAR_MS !== 'undefined' ? DEATH_DISAPPEAR_MS : 50;
}

function snailDeathShrinkEndMult() {
  return typeof DEATH_SHRINK_END_MULT !== 'undefined' ? DEATH_SHRINK_END_MULT : 0.28;
}

function snailBeginDeath(sn, nowMs) {
  if (!sn || sn._died || sn._eatPull) return;
  sn._died = true;
  sn._deathStartMs = nowMs;
  sn._deathShrinkFromMult = sn._healthSizeMult != null ? sn._healthSizeMult : 1;
  sn._deathDrawAlpha = 1;
  sn._deathShrinkDone = false;
  sn.health = 0;
  if (typeof playerExtinguishBurn === 'function') playerExtinguishBurn(sn, nowMs);
  if (typeof playerClearBurnState === 'function') playerClearBurnState(sn);
}

function snailUpdateDeathShrink(sn, nowMs) {
  if (!sn || !sn._died || sn._deathShrinkDone) return;
  const from =
    sn._deathShrinkFromMult != null
      ? sn._deathShrinkFromMult
      : sn._healthSizeMult != null
        ? sn._healthSizeMult
        : 1;
  const elapsed = nowMs - (sn._deathStartMs || nowMs);
  const shrinkMs = snailDeathShrinkMs();
  const fadeMs = snailDeathDisappearMs();
  const endMult = snailDeathShrinkEndMult();

  if (elapsed < shrinkMs) {
    const t = Math.max(0, Math.min(1, elapsed / shrinkMs));
    sn._healthSizeMult = from + (endMult * from - from) * t;
    sn._deathDrawAlpha = 1;
    return;
  }

  const fadeElapsed = elapsed - shrinkMs;
  sn._healthSizeMult = from * endMult;
  if (fadeElapsed >= fadeMs) {
    sn._deathDrawAlpha = 0;
    sn._healthSizeMult = 0;
    sn._deathShrinkDone = true;
    sn._dead = true;
    return;
  }
  sn._deathDrawAlpha = 1 - fadeElapsed / fadeMs;
}

function snailNotifyDamaged(sn, nowMs) {
  if (!sn) return;
  snailMaybeTuck(sn);
  sn._untuckAfterMs = nowMs + SNAIL_UNTUCK_AFTER_DAMAGE_MS;
  sn._lastDamageMs = nowMs;
  sn._healthBarShown = true;
  if (
    typeof MUSHROOM_BUSH_HEALTH_BAR_DISPLAY_SEC !== 'undefined' &&
    MUSHROOM_BUSH_HEALTH_BAR_DISPLAY_SEC > 0
  ) {
    sn._healthBarDrainSec = MUSHROOM_BUSH_HEALTH_BAR_DISPLAY_SEC;
  }
  if (typeof startEntityDamageFlash === 'function') startEntityDamageFlash(sn, nowMs);
}

function snailStartLavaDamagePulse(sn, nowMs) {
  if (!sn || sn._died) return;
  if (typeof playerStartLavaDamagePulse === 'function') playerStartLavaDamagePulse(sn);
  snailNotifyDamaged(sn, nowMs);
}

function snailHealingStoneMult(map, sn) {
  const list = map.healingStones;
  if (!list || !list.length) return 1;
  const ts = map.tileSize || TILE_SIZE;
  const r = snailContourRadiusWorld(ts);
  let mult = 1;
  for (let i = 0; i < list.length; i++) {
    const hs = list[i];
    if (hs.zone !== 'ocean' && !hs.isVolcano) continue;
    const body =
      typeof healingStoneCollisionCircle === 'function' ? healingStoneCollisionCircle(hs, ts) : null;
    if (!body) continue;
    const dist = Math.hypot(sn.x - body.x, sn.y - body.y);
    if (dist <= body.r + r + HEALING_STONE_CONTACT_REACH_PX) {
      mult = Math.max(mult, typeof HEALING_STONE_HEAL_MULT !== 'undefined' ? HEALING_STONE_HEAL_MULT : 4);
    }
  }
  return mult;
}

function snailBiteDamageAmount(sn) {
  return sn && sn.tucked ? 1 : SNAIL_BITE_DAMAGE;
}

function snailUpdateHealth(sn, dt, nowMs) {
  snailEnsureHealth(sn);
  if (typeof foodUpdateDestructibleHealthBarDisplay === 'function') {
    foodUpdateDestructibleHealthBarDisplay(sn, dt > 0 ? dt : 1 / 60);
  }
  const healMult = snailHealingStoneMult(game.map, sn);
  sn._healingStoneHealMult = healMult;
  if (typeof updateHealingStoneAuraAlpha === 'function') {
    updateHealingStoneAuraAlpha(sn, healMult > 1, dt);
  }
  const frozen =
    typeof playerIsArcticFrozen === 'function' ? playerIsArcticFrozen(sn, nowMs) : false;
  const stunned =
    typeof playerIsStunned === 'function' ? playerIsStunned(sn, nowMs) : false;
  const poisoned = typeof entityIsPoisoned === 'function' ? entityIsPoisoned(sn, nowMs) : false;
  if (typeof updateEntityStunTimer === 'function') updateEntityStunTimer(sn, nowMs);
  if (typeof updateEntityPoisonTimers === 'function') updateEntityPoisonTimers(sn, nowMs);
  if (poisoned && sn._poisonDrainPerSec > 0) {
    const lost = sn._poisonDrainPerSec * dt;
    if (lost > 0) {
      sn.health = Math.max(0, sn.health - lost);
      snailNotifyDamaged(sn, nowMs);
    }
  }
  const burning = typeof playerIsBurning === 'function' ? playerIsBurning(sn) : false;
  if (burning) {
    if (sn._burnNextTickMs == null) sn._burnNextTickMs = nowMs;
    if (nowMs >= sn._burnNextTickMs) {
      const lavaInterval =
        typeof LAVA_DAMAGE_INTERVAL_MS !== 'undefined' ? LAVA_DAMAGE_INTERVAL_MS : 1000;
      while (sn._burnNextTickMs <= nowMs) sn._burnNextTickMs += lavaInterval;
      if (sn._burnWaterSingleTick) {
        if (!sn._burnWaterSingleTickDone) {
          snailStartLavaDamagePulse(sn, nowMs);
          sn._burnWaterSingleTickDone = true;
        } else if (typeof playerExtinguishBurn === 'function') {
          playerExtinguishBurn(sn, nowMs);
          sn._burnWaterSingleTick = false;
          sn._burnWaterSingleTickDone = false;
        }
      } else if (sn._burnExtinguishOnNextTick || (sn._burnUntilMs != null && nowMs >= sn._burnUntilMs)) {
        if (typeof playerExtinguishBurn === 'function') playerExtinguishBurn(sn, nowMs);
      } else if (!sn._arcticClimateBurn) {
        snailStartLavaDamagePulse(sn, nowMs);
      }
    }
  }
  if (sn._lavaDrainRemaining > 0 && sn._lavaDrainRate > 0) {
    const step = Math.min(sn._lavaDrainRemaining, sn._lavaDrainRate * dt);
    sn.health = Math.max(0, sn.health - step);
    sn._lavaDrainRemaining -= step;
    sn._healthBarShown = true;
    if (sn._lavaDrainRemaining <= 1e-6) {
      sn._lavaDrainRemaining = 0;
      sn._lavaDrainRate = 0;
    }
  }
  const noWater = sn.water <= 0;
  const canRegen =
    !noWater && !frozen && !stunned && !poisoned && !burning && sn.health < sn.maxHealth;
  if (canRegen) {
    const rate = healMult > 1 ? healMult : 1;
    sn.health = Math.min(sn.maxHealth, sn.health + (sn.maxHealth / HEALTH_REGEN_FULL_SEC) * dt * rate);
  }
  if (sn.tucked && sn._untuckAfterMs != null && nowMs >= sn._untuckAfterMs) {
    sn.tucked = false;
    sn._untuckAfterMs = null;
  }

  const thirsty =
    sn.water <= 0 &&
    !burning &&
    !frozen &&
    !stunned &&
    !poisoned &&
    !entityIsHiddenInHoleOrWhirlpool(sn);
  if (thirsty) {
    if (sn._thirstDamageNextMs == null) sn._thirstDamageNextMs = nowMs;
    const thirstInterval =
      typeof LAVA_DAMAGE_INTERVAL_MS !== 'undefined' ? LAVA_DAMAGE_INTERVAL_MS : 1000;
    if (nowMs >= sn._thirstDamageNextMs) {
      while (sn._thirstDamageNextMs <= nowMs) sn._thirstDamageNextMs += thirstInterval;
      snailStartLavaDamagePulse(sn, nowMs);
    }
  } else {
    sn._thirstDamageNextMs = null;
  }

  if (sn.health <= 0 && !sn._eatPull && !sn._died) {
    snailBeginDeath(sn, nowMs);
  }
}

function snailRemoveDeadFromMap(map, sn) {
  const list = map && map.snails;
  if (!list || !sn) return;
  const idx = list.indexOf(sn);
  if (idx < 0) return;
  const last = list.length - 1;
  if (idx !== last) list[idx] = list[last];
  list.pop();
}

function snailTryEatFood(map, sn, nowMs) {
  if (entityIsHiddenInHoleOrWhirlpool(sn)) return;
  const items = map.foodItems;
  if (!items || !items.length || typeof foodQueryIndices !== 'function') return;
  const ts = map.tileSize || TILE_SIZE;
  const sr = snailCollisionRadiusPx(ts);
  const margin = sr + ts * 2;
  const near = foodQueryIndices(map, sn.x - margin, sn.y - margin, sn.x + margin, sn.y + margin);
  if (!near) return;
  for (let i = 0; i < near.length; i++) {
    const idx = near[i];
    const f = items[idx];
    if (!f || !f.active || !f.landed || f.mouthPull) continue;
    if (SNAIL_FORBIDDEN_FOOD[f.kind]) continue;
    if (typeof foodIsDestructibleFoodKind === 'function' && foodIsDestructibleFoodKind(f.kind)) continue;
    if (f.kind === 'mushroom_bush') continue;
    const body = typeof foodGetCollisionCircle === 'function' ? foodGetCollisionCircle(map, f, ts) : null;
    if (!body) continue;
    const dist = Math.hypot(sn.x - body.x, sn.y - body.y);
    if (dist > body.r + sr * 0.85) continue;
    if (typeof foodDecrementDynamicGroupActive === 'function') foodDecrementDynamicGroupActive(map, items, f);
    if (!f.landed && typeof foodUnregisterInFlight === 'function') foodUnregisterInFlight(map, idx);
    f.active = false;
    if (typeof foodGridRemoveItem === 'function') foodGridRemoveItem(map, idx);
    if (typeof foodIsSourceAttachedItem === 'function' && foodIsSourceAttachedItem(f)) {
      const spec = FOOD_KINDS[f.kind];
      if (typeof foodScheduleSourceRegen === 'function') foodScheduleSourceRegen(map, f, nowMs, spec);
    } else {
      map._foodPovPendingSlots.push(f);
      if (typeof foodSchedulePovRespawnDelay === 'function') foodSchedulePovRespawnDelay(map, nowMs, null);
    }
    if (f.kind === 'water_drop' || f.kind === 'water_drop_edible') {
      sn.water = Math.min(100, sn.water + 8);
    }
    return;
  }
}

function snailApplyRiverCurrent(map, sn, dt) {
  if (!map.getRiverCurrent) return;
  const cur = map.getRiverCurrent(sn.x, sn.y, false);
  if (cur.vx !== 0 || cur.vy !== 0) {
    const oldX = sn.x;
    const oldY = sn.y;
    sn.x += cur.vx * dt;
    sn.y += cur.vy * dt;
    snailSlideOnHills(map, sn, oldX, oldY, snailCollisionRadiusPx(map.tileSize || TILE_SIZE));
  }
}

function snailMaybeTuck(sn) {
  if (sn.tucked) return;
  if (Math.random() < SNAIL_TUCK_CHANCE) sn.tucked = true;
}

function snailTakeDamage(sn, amount, nowMs, attacker) {
  snailEnsureHealth(sn);
  if (sn._died || !(sn.health > 0)) return;
  const dmg = amount > 0 ? amount : 0;
  if (dmg <= 0) return;
  sn.health = Math.max(0, sn.health - dmg);
  snailNotifyDamaged(sn, nowMs);
  sn._lastHitPlayer = attacker;
  if (sn.health <= 0 && !sn._eatPull && !sn._died && !attacker) snailBeginDeath(sn, nowMs);
}

function snailBeginEatPull(map, idx, sn, player, nowMs) {
  if (!sn || sn._eatPull) return;
  sn._eatPull = true;
  sn._eatPullStartMs = nowMs;
  sn._eatPullFromX = sn.x;
  sn._eatPullFromY = sn.y;
  sn._eatPullPlayer = player;
  sn._eatPullIdx = idx;
}

function snailDestroy(map, idx, player) {
  const list = map.snails;
  if (!list || idx < 0 || idx >= list.length) return;
  if (player && typeof grantFoodXp === 'function') grantFoodXp(player, 'conch');
  else if (player && typeof grantPlayerXp === 'function') grantPlayerXp(player, 80);
  const last = list.length - 1;
  if (idx !== last) list[idx] = list[last];
  list.pop();
  map._snailNextRegenMs = Math.min(map._snailNextRegenMs || performance.now() + 8000, performance.now() + 12000);
}

function snailUpdateEatPulls(map, nowMs) {
  const list = map.snails;
  if (!list) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const sn = list[i];
    if (!sn || !sn._eatPull) continue;
    const player = sn._eatPullPlayer;
    if (!player) continue;
    const t =
      typeof entityStepConsumePull === 'function'
        ? entityStepConsumePull(sn, player, nowMs)
        : 1;
    if (t >= 1) snailDestroy(map, i, player);
  }
}

function snailPushFromCircle(cwx, cwy, contourR, eps, sn, ts, prevX, prevY) {
  const body = { x: sn.x, y: sn.y, r: snailCollisionRadiusPx(ts) };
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

function snailPlayerCanConsume(player) {
  const tier =
    typeof foodPlayerFeatureTier === 'function'
      ? foodPlayerFeatureTier(player)
      : typeof player.getTier === 'function'
        ? player.getTier()
        : 1;
  return tier >= SNAIL_BITE_MIN_TIER;
}

function snailTryPlayerBite(map, idx, sn, player, nowMs, px, py, push, iceSliding, dt, frameDx, frameDy) {
  if (!snailPlayerCanConsume(player)) return false;
  if (
    typeof playerContourMouthBiteContact === 'function' &&
    !playerContourMouthBiteContact(player, sn.x, sn.y)
  ) {
    return false;
  }
  if (sn._eatPull || entityIsHiddenInHoleOrWhirlpool(player)) return false;
  if (typeof destructibleObstacleHitOnCooldown === 'function' && destructibleObstacleHitOnCooldown(sn, nowMs)) {
    return false;
  }
  snailEnsureHealth(sn);
  if (!(sn.health > 0)) {
    if (!sn._eatPull) snailBeginEatPull(map, idx, sn, player, nowMs);
    return false;
  }
  snailTakeDamage(sn, snailBiteDamageAmount(sn), nowMs, player);
  if (typeof destructibleObstacleMarkHitCooldown === 'function') destructibleObstacleMarkHitCooldown(sn, nowMs);
  if (sn.health <= 0.02) snailBeginEatPull(map, idx, sn, player, nowMs);
  return true;
}

function snailApplyDragPhysics(sn, player, px, py, push, iceSliding, dt, frameDx, frameDy, map, opts) {
  if (typeof destructibleObstacleApplyFoodDrag !== 'function') {
    return { slowRate: SNAIL_DRAG_PLAYER_SLOW, moved: false };
  }
  const dragOpts = opts && typeof opts === 'object' ? opts : { onBiteCooldown: !!opts };
  const oldX = sn.x;
  const oldY = sn.y;
  return destructibleObstacleApplyFoodDrag(
    sn,
    player,
    px,
    py,
    push,
    !!iceSliding,
    dt,
    frameDx,
    frameDy,
    function (ob, mdx, mdy) {
      ob.x += mdx;
      ob.y += mdy;
      snailSlideOnHills(map, ob, oldX, oldY, snailCollisionRadiusPx(map.tileSize || TILE_SIZE));
    },
    dragOpts
  );
}

function snailUpdateCoastSlide(map, dt) {
  const list = map.snails;
  if (!list || !list.length || dt <= 0) return;
  const ts = map.tileSize || TILE_SIZE;
  const slideR = snailCollisionRadiusPx(ts);
  for (let i = 0; i < list.length; i++) {
    const sn = list[i];
    if (!sn || sn._eatPull) continue;
    if (sn._destructibleBiteFlight) {
      if (
        sn._abilityKnockback &&
        typeof entityUpdateAbilityKnockbackFlight === 'function'
      ) {
        entityUpdateAbilityKnockbackFlight(sn, dt, map);
        continue;
      }
      if (typeof destructibleObstacleUpdateBiteFlight === 'function') {
        destructibleObstacleUpdateBiteFlight(sn, dt, map, slideR, function (ob, mdx, mdy) {
          const oldX = ob.x;
          const oldY = ob.y;
          ob.x += mdx;
          ob.y += mdy;
          snailSlideOnHills(map, ob, oldX, oldY, slideR);
        });
      }
      continue;
    }
    if (sn._foodDraggedThisFrame) {
      sn._foodDraggedThisFrame = false;
      continue;
    }
    if (sn._mushroomBushBouncedThisFrame) {
      sn._mushroomBushBouncedThisFrame = false;
      continue;
    }
    let vx = sn.vx || 0;
    let vy = sn.vy || 0;
    if (Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5) {
      sn.vx = 0;
      sn.vy = 0;
      sn._mushroomBushEdibleCoast = false;
      sn._mushroomBushEdibleCoastMax = 0;
      continue;
    }
    const edibleCoast = !!sn._mushroomBushEdibleCoast;
    const firePostCoast = !!sn._destructibleBitePostCoast;
    const slideDrag =
      edibleCoast && !firePostCoast && typeof MUSHROOM_BUSH_EDIBLE_BUSH_COAST_DRAG !== 'undefined'
        ? MUSHROOM_BUSH_EDIBLE_BUSH_COAST_DRAG
        : 4.6;
    const drag =
      firePostCoast && typeof destructibleObstacleFireMomentumDecelFactor === 'function'
        ? destructibleObstacleFireMomentumDecelFactor(dt)
        : Math.exp(-slideDrag * dt);
    const maxSlide =
      edibleCoast && sn._mushroomBushEdibleCoastMax
        ? sn._mushroomBushEdibleCoastMax
        : typeof MUSHROOM_BUSH_EDIBLE_BUSH_MAX_SLIDE_RAM !== 'undefined'
          ? MUSHROOM_BUSH_EDIBLE_BUSH_MAX_SLIDE_RAM
          : TILE_SIZE * 5.5;
    const smag = Math.hypot(vx, vy);
    if (smag > maxSlide) {
      const s = maxSlide / smag;
      vx *= s;
      vy *= s;
    }
    const oldX = sn.x;
    const oldY = sn.y;
    sn.x += vx * dt;
    sn.y += vy * dt;
    const pinched = snailSlideOnHills(map, sn, oldX, oldY, slideR);
    if (typeof destructibleObstacleHaltCoastOnSolid === 'function') {
      const onHill =
        typeof foodItemAgainstHill === 'function' ? !!foodItemAgainstHill(map, sn, slideR) : false;
      destructibleObstacleHaltCoastOnSolid(map, sn, slideR, { pinched: !!pinched, onHill });
    }
    if (dt > 1e-6) {
      sn.vx = ((sn.x - oldX) / dt) * drag;
      sn.vy = ((sn.y - oldY) / dt) * drag;
    } else {
      sn.vx = vx * drag;
      sn.vy = vy * drag;
    }
    if (edibleCoast || firePostCoast) {
      const mom =
        sn._destructibleCoastMomentum ||
        sn._mushroomBushEdibleCoastMax ||
        Math.hypot(vx, vy);
      const stopSpd =
        typeof destructibleBiteFireStopSpeedForCruise === 'function'
          ? destructibleBiteFireStopSpeedForCruise(mom)
          : 8;
      if (Math.hypot(sn.vx, sn.vy) <= stopSpd) {
        sn._mushroomBushEdibleCoast = false;
        sn._mushroomBushEdibleCoastMax = 0;
        sn._destructibleBitePostCoast = false;
        sn._destructibleCoastMomentum = 0;
        sn.vx = 0;
        sn.vy = 0;
      }
    }
  }
}

function snailMoveOne(map, sn, dt, nowMs) {
  if (sn._eatPull) return;
  if (sn._died) {
    snailUpdateDeathShrink(sn, nowMs);
    return;
  }
  snailUpdateHoleHide(sn, nowMs);
  if (entityIsHiddenInHoleOrWhirlpool(sn)) return;
  if (nowMs >= (sn._wanderUntilMs || 0)) snailPickWanderAngle(sn);

  const targetAngle = sn._wanderTargetAngle != null ? sn._wanderTargetAngle : sn.angle;
  let angleDiff = targetAngle - sn.angle;
  while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
  while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;
  const rotSpeed = 10;
  sn.angle += angleDiff * (1 - Math.exp(-rotSpeed * dt));

  const nx = Math.cos(sn.angle + Math.PI / 2);
  const ny = Math.sin(sn.angle + Math.PI / 2);
  let speed = TILE_SIZE * SNAIL_MOVE_SPEED_TILES;
  if (typeof playerClimateDebuffSpeedMult === 'function') {
    speed *= playerClimateDebuffSpeedMult(sn, nowMs);
  }
  let dx = nx * speed * dt;
  let dy = ny * speed * dt;

  const ts = map.tileSize || TILE_SIZE;
  const clip = snailClipMove(map, sn, dx, dy);
  const oldX = sn.x;
  const oldY = sn.y;
  sn.x += clip.dx;
  sn.y += clip.dy;
  snailSlideOnHills(map, sn, oldX, oldY, snailCollisionRadiusPx(ts));

  snailApplyRiverCurrent(map, sn, dt);
  snailUpdateWater(sn, map, dt);
  snailTryStationaryFireIgnite(map, sn, nowMs);
  snailUpdateHealth(sn, dt, nowMs);
  snailTryEatFood(map, sn, nowMs);
}

function snailEatPullVisualScale(sn, nowMs) {
  if (!sn || !sn._eatPull || sn._eatPullStartMs == null) return 1;
  if (typeof entityConsumePullVisualScaleOf === 'function') {
    return entityConsumePullVisualScaleOf(sn, nowMs);
  }
  return 1;
}

function snailDrawOne(ctx, map, camera, sn, nowMs) {
  const ts = map.tileSize || TILE_SIZE;
  const scale = camera.scale;
  const holeVis = typeof playerHoleShown === 'function' ? playerHoleShown(sn, nowMs) : 1;
  if (holeVis <= 0.012) return;

  const deathAlpha = sn._died && sn._deathDrawAlpha != null ? sn._deathDrawAlpha : 1;
  if (deathAlpha <= 0.01) return;
  const sizeMult = sn._healthSizeMult != null ? sn._healthSizeMult : 1;
  const pullScale = sn._eatPull ? snailEatPullVisualScale(sn, nowMs) : 1;
  const sx = (sn.x - camera.x) * scale + ctx.canvas.width / 2;
  const sy = (sn.y - camera.y) * scale + ctx.canvas.height / 2;
  const holeSink = (1 - holeVis) * (typeof HOLE_SINK_PX !== 'undefined' ? HOLE_SINK_PX : 28);
  const drawH = TILE_SIZE * SNAIL_SIZE_TILES * scale * holeVis * pullScale * sizeMult;
  const img = SnailImages.get(sn.tucked ? 'snail_tucked' : 'snail');
  const aspect =
    img && img.naturalWidth > 0 ? img.naturalWidth / (img.naturalHeight || img.naturalWidth) : 1;
  const drawW = drawH * aspect;
  const bodyHalfW = (drawW * SNAIL_SPRITE_BODY_WIDTH_FRAC * holeVis) / 2;
  const contourInnerR =
    (drawH * SNAIL_CONTOUR_INNER_DIAM_REF_PX) / SNAIL_SPRITE_REF_HEIGHT / 2;
  const ringRefPx =
    typeof PLAYER_CONTOUR_RING_THICKNESS_EARLY_WORLD !== 'undefined'
      ? PLAYER_CONTOUR_RING_THICKNESS_EARLY_WORLD
      : 5;
  const ringW = Math.max(
    2,
    ringRefPx * (drawH / SNAIL_SPRITE_REF_HEIGHT) * SNAIL_CONTOUR_RING_THICKNESS_MULT
  );
  const flashInnerR = contourInnerR * 0.94;

  ctx.save();
  ctx.globalAlpha = deathAlpha;
  ctx.translate(sx, sy + holeSink);
  if (holeVis < 0.999) ctx.scale(holeVis, holeVis);
  ctx.rotate(sn.angle);

  const outerRadius = contourInnerR + ringW;
  const auraAlpha = sn._healingStoneAuraAlpha != null ? sn._healingStoneAuraAlpha : 0;
  const poisonAura =
    typeof entityPoisonAuraAlpha === 'function' ? entityPoisonAuraAlpha(sn, nowMs / 1000, nowMs) : 0;

  let contourColor = SNAIL_CONTOUR_COLOR;
  if (map && typeof map.getPlayerContourColor === 'function') {
    contourColor = map.getPlayerContourColor(sn.x, sn.y, null);
  }
  const localViewer = typeof game !== 'undefined' ? game.player : null;
  if (
    localViewer &&
    typeof snailPlayerCanConsume === 'function' &&
    snailPlayerCanConsume(localViewer) &&
    typeof CLIENT_EDIBLE_TARGET_CONTOUR !== 'undefined'
  ) {
    contourColor = CLIENT_EDIBLE_TARGET_CONTOUR;
  }
  if (typeof entityPoisonContourColor === 'function') {
    contourColor = entityPoisonContourColor(contourColor, sn, nowMs / 1000, nowMs);
  }
  ctx.fillStyle = contourColor;
  ctx.beginPath();
  ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
  ctx.arc(0, 0, contourInnerR, 0, Math.PI * 2, true);
  ctx.fill('evenodd');
  if (auraAlpha > 0.001 && typeof drawHealingStoneContactAuraRing === 'function') {
    drawHealingStoneContactAuraRing(ctx, outerRadius, ringW, auraAlpha);
  }

  if (img && img.complete && img.naturalWidth > 0) {
    const prevSmooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    if (typeof ctx.imageSmoothingQuality !== 'undefined') ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.imageSmoothingEnabled = prevSmooth;
  }

  const frozen = typeof playerIsArcticFrozen === 'function' ? playerIsArcticFrozen(sn, nowMs) : false;
  const stunned = typeof playerIsStunned === 'function' ? playerIsStunned(sn, nowMs) : false;
  if (frozen) {
    const freezeAlpha = holeVis * deathAlpha;
    if (typeof drawArcticFreezeContactAuraMask === 'function') {
      drawArcticFreezeContactAuraMask(
        ctx,
        outerRadius,
        ringW,
        -drawW / 2,
        -drawH / 2,
        drawW,
        drawH,
        freezeAlpha
      );
    }
    const ccAuraR =
      typeof ccAuraPulseLayoutRadiusPx === 'function'
        ? ccAuraPulseLayoutRadiusPx(outerRadius)
        : outerRadius * 0.5;
    if (typeof drawArcticFreezeCircles === 'function') {
      const freezeElapsed =
        sn._arcticFreezeAuraStartMs != null
          ? Math.max(0, (nowMs - sn._arcticFreezeAuraStartMs) / 1000)
          : 0;
      drawArcticFreezeCircles(ctx, ccAuraR, freezeElapsed, freezeAlpha);
    }
  } else if (stunned && typeof drawStunCircles === 'function') {
    const stunAlpha = holeVis * deathAlpha;
    const ccAuraR =
      typeof ccAuraPulseLayoutRadiusPx === 'function'
        ? ccAuraPulseLayoutRadiusPx(outerRadius)
        : outerRadius * 0.5;
    const stunElapsed =
      sn._stunAuraStartMs != null ? Math.max(0, (nowMs - sn._stunAuraStartMs) / 1000) : 0;
    drawStunCircles(
      ctx,
      ccAuraR,
      stunElapsed,
      stunAlpha,
      typeof STUN_DOT_FILL !== 'undefined' ? STUN_DOT_FILL : null
    );
  }
  const dmgFlash = typeof getEntityDamageFlashAlpha === 'function' ? getEntityDamageFlashAlpha(sn, nowMs) : 0;
  if (dmgFlash > 0.001) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    if (typeof drawEntityDamageFlashRing === 'function') drawEntityDamageFlashRing(ctx, 0, 0, flashInnerR, dmgFlash);
    ctx.restore();
  }
  if (auraAlpha > 0.001 && typeof drawHealingStoneContactAuraMask === 'function') {
    drawHealingStoneContactAuraMask(ctx, outerRadius, ringW, -drawW / 2, -drawH / 2, drawW, drawH, auraAlpha);
  }
  if (poisonAura > 0.001 && typeof drawPoisonContactAuraMask === 'function') {
    drawPoisonContactAuraMask(ctx, outerRadius, ringW, -drawW / 2, -drawH / 2, drawW, drawH, poisonAura);
  }
  if (typeof drawEntityCobwebPreyOverlay === 'function') {
    drawEntityCobwebPreyOverlay(ctx, sn, camera, outerRadius, holeVis, nowMs);
  }

  ctx.restore();

  if (
    !sn._eatPull &&
    holeVis > 0.9 &&
    sn.water <= (typeof WATER_LOW_THRESHOLD !== 'undefined' ? WATER_LOW_THRESHOLD : 20)
  ) {
    const dotR = Math.max(5, (typeof LOW_WATER_INDICATOR_RADIUS_PX !== 'undefined' ? LOW_WATER_INDICATOR_RADIUS_PX : 10) * scale);
    const bodyRScreen = contourInnerR + ringW;
    const dotY = sy + bodyRScreen + dotR + (typeof LOW_WATER_INDICATOR_BELOW_OFFSET_PX !== 'undefined' ? LOW_WATER_INDICATOR_BELOW_OFFSET_PX : 6);
    ctx.fillStyle = typeof LOW_WATER_INDICATOR_COLOR !== 'undefined' ? LOW_WATER_INDICATOR_COLOR : '#4a6ed1';
    ctx.beginPath();
    ctx.arc(sx, dotY, dotR, 0, Math.PI * 2);
    ctx.fill();
  }

  snailEnsureHealth(sn);
  if (
    !sn._eatPull &&
    !sn._died &&
    sn._healthBarShown &&
    sn.health < sn.maxHealth - 0.02 &&
    typeof drawMushroomBushHealthBar === 'function'
  ) {
    drawMushroomBushHealthBar(ctx, sx, sy, ts, scale, sn);
  }

  if (
    typeof playerIsBurning === 'function' &&
    playerIsBurning(sn) &&
    typeof drawEntityBurnFx === 'function'
  ) {
    drawEntityBurnFx(ctx, sn, camera, nowMs / 1000, nowMs);
  }
}

function snailSpawnAt(map, x, y) {
  if (!map) return null;
  const sn = snailMake(x, y);
  map.snails = map.snails || [];
  map.snails.push(sn);
  return sn;
}

const SnailSystem = {
  init(map) {
    snailInit(map);
  },

  spawnAt(map, x, y) {
    return snailSpawnAt(map, x, y);
  },

  update(map, dt, nowMs) {
    if (!map || !map.snails) return;
    snailProcessRegen(map, nowMs != null ? nowMs : performance.now());
    snailUpdateCoastSlide(map, dt > 0 ? dt : 1 / 60);
    snailUpdateEatPulls(map, nowMs != null ? nowMs : performance.now());
    const step = dt > 0 ? dt : 1 / 60;
    const t = nowMs != null ? nowMs : performance.now();
    for (let i = map.snails.length - 1; i >= 0; i--) {
      const sn = map.snails[i];
      if (!sn) continue;
      if (sn._eatPull) continue;
      if (typeof foodUpdateDestructibleHealthBarDisplay === 'function') {
        foodUpdateDestructibleHealthBarDisplay(sn, step);
      }
      if (!sn._died && typeof updateEntityArcticFreeze === 'function') {
        updateEntityArcticFreeze(sn, map, t);
      }
      snailMoveOne(map, sn, step, t);
      if (sn._dead) snailRemoveDeadFromMap(map, sn);
    }
  },

  resolvePlayerSnailCollision(map, x, y, player, iceSliding, dt, prevX, prevY) {
    const list = map.snails;
    if (!list || !list.length || !player) return { x, y };
    if (entityIsHiddenInHoleOrWhirlpool(player)) return { x, y };
    const step = dt != null && dt > 0 ? dt : 1 / 60;
    const ts = map.tileSize || TILE_SIZE;
    const canConsume = snailPlayerCanConsume(player);
    const contourRadiusWorld =
      typeof foodPlayerContourRadiusWorld === 'function'
        ? foodPlayerContourRadiusWorld(player, ts)
        : player.size;
    const eps = typeof FOOD_PLAYER_COLLISION_EPS !== 'undefined' ? FOOD_PLAYER_COLLISION_EPS : 0.2;
    const margin = contourRadiusWorld + eps + TILE_SIZE * 2;
    let px = x;
    let py = y;
    const frameDx = prevX != null ? px - prevX : 0;
    const frameDy = prevY != null ? py - prevY : 0;
    const collisionNowMs = performance.now();
    const contacts = [];

    for (let i = 0; i < list.length; i++) {
      const sn = list[i];
      if (!sn || sn._eatPull || sn._died) continue;
      const pushed = snailPushFromCircle(px, py, contourRadiusWorld, eps, sn, ts, prevX, prevY);
      if (!pushed.hit) continue;
      contacts.push({ sn, idx: i, push: { dx: pushed.totalDx, dy: pushed.totalDy } });
    }
    if (!contacts.length) return { x, y };

    let maxSlowRate = 0;
    let dragged = false;
    const rammerCharge =
      typeof destructibleRammerChargeBlocksBiteKnock === 'function' &&
      destructibleRammerChargeBlocksBiteKnock(player);
    for (let c = 0; c < contacts.length; c++) {
      const hit = contacts[c];
      if (rammerCharge) continue;
      const pen = Math.hypot(hit.push.dx, hit.push.dy);
      const onCooldown =
        typeof destructibleObstacleHitOnCooldown === 'function' &&
        destructibleObstacleHitOnCooldown(hit.sn, collisionNowMs);
      if (canConsume) {
        const isDashing =
          typeof playerIsDashActive === 'function' ? playerIsDashActive(player) : player._dashPeakSpeed > 0;
        const oldX = hit.sn.x;
        const oldY = hit.sn.y;
        const snailR = snailCollisionRadiusPx(map.tileSize || TILE_SIZE);
        const friction =
          typeof destructibleConsumerTierContact === 'function'
            ? destructibleConsumerTierContact(
                hit.sn,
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
                  ob.x += mdx;
                  ob.y += mdy;
                  snailSlideOnHills(map, ob, oldX, oldY, snailR);
                },
                function () {
                  return snailTryPlayerBite(
                    map,
                    hit.idx,
                    hit.sn,
                    player,
                    collisionNowMs,
                    px,
                    py,
                    hit.push,
                    iceSliding,
                    step,
                    frameDx,
                    frameDy
                  );
                },
                map,
                snailR
              )
            : snailApplyDragPhysics(hit.sn, player, px, py, hit.push, iceSliding, step, frameDx, frameDy, map, {
                onBiteCooldown: onCooldown
              });
        if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
        if (friction.moved) dragged = true;
      } else {
        const friction =
          typeof destructibleApplyNonEdibleFoodDrag === 'function'
            ? destructibleApplyNonEdibleFoodDrag(
                hit.sn,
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
                  snailSlideOnHills(map, ob, oldX, oldY, snailCollisionRadiusPx(map.tileSize || TILE_SIZE));
                }
              )
            : snailApplyDragPhysics(hit.sn, player, px, py, hit.push, iceSliding, step, frameDx, frameDy, map, {
                massMult:
                  typeof DESTRUCTIBLE_NON_EDIBLE_MASS_MULT !== 'undefined'
                    ? DESTRUCTIBLE_NON_EDIBLE_MASS_MULT
                    : 0.82
              });
        if (friction.slowRate > maxSlowRate) maxSlowRate = friction.slowRate;
        if (friction.moved) dragged = true;
      }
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
        if (hit.sn._eatPull) continue;
        const pushed = snailPushFromCircle(px, py, contourRadiusWorld, eps, hit.sn, ts, prevX, prevY);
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
  },

  draw(ctx, map, camera, timeSec, left, top, right, bottom) {
    const list = map.snails;
    if (!list || !list.length) return;
    const ts = map.tileSize || TILE_SIZE;
    const nowMs = performance.now();

    for (let i = 0; i < list.length; i++) {
      const sn = list[i];
      if (!sn || sn._eatPull) continue;
      if (sn.x + ts < left || sn.x - ts > right || sn.y + ts < top || sn.y - ts > bottom) continue;
      snailDrawOne(ctx, map, camera, sn, nowMs);
    }
  },

  drawEatPullBelowPlayer(ctx, map, camera, timeSec, left, top, right, bottom) {
    const list = map.snails;
    if (!list || !list.length) return;
    const ts = map.tileSize || TILE_SIZE;
    const nowMs = performance.now();
    for (let i = 0; i < list.length; i++) {
      const sn = list[i];
      if (!sn || !sn._eatPull) continue;
      if (sn.x + ts < left || sn.x - ts > right || sn.y + ts < top || sn.y - ts > bottom) continue;
      snailDrawOne(ctx, map, camera, sn, nowMs);
    }
  }
};