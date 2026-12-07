# Animal ability classification

Reference for ability **types**, crowd control (CC), damage, knockback, and implementation status. Ability IDs match `js/config.js` (`ability` field on each animal).

**Related mechanics (code):**

| CC effect | Duration | On hit targets | Notes |
|-----------|----------|----------------|-------|
| **Stun** | 2 s | `entityStartStun(..., { fromCcAbility: true })` | Small XP-orange pulsing dots near the contour ring center (same layout as freeze); no sprite mask; 0.2× move speed (same as freeze). While stunned or frozen, other stun/freeze abilities cannot re-apply (no damage from those hits). |
| **Freeze** | 2 s | `entityStartArcticFreeze(..., { fromCcAbility: true })` | White mask + ice dots; 0.2× move speed; climate arctic uses the same freeze path without `fromCcAbility`. |
| **Snowball** | 2 s freeze | `ignoreCcImmunity: true` | Mammoth / Yeti rolls still freeze stunned or frozen targets. |
| **Knockback** | — | `entityApplyAbilityKnockback` / `entityApplyAbilityStunAndKnockback` | **Fire-launch** cruise ramp + `FIRE_LAUNCH_DECEL_*` slowdown (same feel as fireballs / spit projectiles). During ability knockback, entities **slide around** hills, rocks, spawners, and healing stones instead of stopping flat. Impulse scale uses river-style coupling via `entityKnockbackStrengthFactor`: still or moving **with** the knock direction → full strength; moving **against** → weaker (`0.5 + 0.5 × cos θ`, floor `0.28`). |
| **Puncher** | extend window | `updatePuncherAbilityState` | Joint melee: invisible collider (radius = dim circle) slides out during `DONKEY_KICK_EXTEND_MS`, then vanishes when the dim circle rests. Knock distance **5 tiles** at the origin → **1 tile** at full extension. See [Punchers](#punchers-joint-melee). |
| **Scratcher** | extend window | `updateScratcherAbilityHits` | Forward claw collider (radius = scratch art) slides out during `DONKEY_KICK_EXTEND_MS`. Damage only vs **lower-tier prey**. Knock **3 tiles** at origin → **2 tiles** at full extension. See [Scratchers](#scratchers-claw-slash). |
| **Rammer** | hold charge | `updateRammerChargeHits` | **Contour ring** overlap with another animal/AI while charging. Knock **3 tiles** at charge start → **4 tiles** at full charge speed. First contact **cancels** the charge. See [Rammers](#rammers-hold-charge). |
| **Roarer** | expanding wave | `updateSoundwaveHits` | **Loud noise** ring expands to **3 tiles**. Knock only from the wave: **3 tiles** at the roarer → **0** at the rim (stun only). See [Roarers](#roarers-loud-noise). |
| **Fox (pull)** | hole shockwave | `updateSoundwaveHits` | **Pull From Hole** only while hidden in a hole/whirlpool. **1.75-tile** shockwave (same rules as roarers). See [Foxes](#foxes-pull-from-hole). |

---

## CC effect by animal

Animals whose **player ability** is designed to inflict **stun** or **freeze** on other animals/AI when implemented.

### Stun (ability applies stun on other animals)

| Tier | Biome | Animal | Ability ID | HUD / name (typical) | Knockback |
|------|-------|--------|------------|----------------------|-----------|
| 5 | Ocean | Squid | `ink` | Ink | — |
| 6 | Land | Fox | `pull_hole` | Pull From Hole | **Yes** |
| 6 | Ocean | Jellyfish | `sting` | Sting | — |
| 6 | Arctic | Arctic fox | `pull_hole` | Pull From Hole | **Yes** |
| 7 | Land | Donkey | `back_kick` | Back kick | **Yes** |
| 7 | Land | Zebra | `kick` | Kick | **Yes** |
| 7 | Arctic | Muskox | `dash` | Dash | **Yes** |
| 8 | Ocean | Stingray | `shock` | Shock | — |
| 8 | Arctic | Wolf | `howl` | Howl | — |
| 9 | Land | Lion | `roar` | Roar | **Yes** |
| 9 | Ocean | Pufferfish | `puff` | Puff (inflate contact) | **Yes** |
| 9 | Land | Gorilla | `throw` | Throw | — |
| 10 | Land | Bear | `claw` | Claw | **Yes** |
| 10 | Ocean | Swordfish | `charge` | Charge | **Yes** |
| 11 | Ocean | Octopus | `disguise` | Disguise | — |
| 11 | Arctic | Polar bear | `claw` | Claw | **Yes** |
| 12 | Land | Rhino | `charge` | Charge | **Yes** |
| 12 | Arctic | Wolverine | `roar` | Growl | **Yes** |
| 12 | Ocean | Shark | `dive` | Dive | — |
| 13 | Land | Hippo | `groan` | Loud noise | **Yes** |
| 13 | Ocean | Killer whale | `wave` | Wave | — |
| 13 | Arctic | Sabertooth tiger | `double_claw` | Double claw (scratcher) | **Yes** |
| 14 | Land | Elephant | `trunk` | Trunk | **Yes** |
| 14 | Ocean | Blue whale | `tail_slap` | Tail slap | **Yes** |
| 15 | Ocean | Kraken | `whirlpool` | Whirlpool | — |

### Punchers (joint melee)

Close-range **punchers** use a moving hit volume tied to the limb sprite (leg, trunk, or tail). Same dim circle as today; collider matches its radius.

| Animal | Joint | Emit from | Damage | Notes |
|--------|-------|-----------|--------|--------|
| Donkey | Back kick | **Back** | 4 HP | One collider |
| Zebra | Both rear legs | **Back** | 2 HP / leg; **4 HP** if both legs hit same target | Two colliders; 2× knock when both connect |
| Elephant | Trunk swing | **Front** | 6 HP | |
| Blue whale | Tail slap | **Back** | 6 HP | |

Knockback uses `entityApplyAbilityKnockback` with `travelTiles` between **5** (collider near origin) and **1** (collider at full extension). Also applies **stun** on hit.

### Scratchers (claw slash)

**Bear**, **polar bear**, and **sabertooth tiger** swipe a forward claw during the ability extend phase. The hit circle matches the claw image radius (sabertooth: one collider spanning both symmetric scratches). Only animals **below the attacker’s tier** take damage.

| Animal | Damage (prey only) | Visual |
|--------|-------------------|--------|
| Bear | 3 HP | One claw |
| Polar bear | 4 HP | One claw |
| Sabertooth tiger | 6 HP | Two mirrored claws |

Knockback **3 → 2 tiles** by collider progress; also applies **stun** on hit. Ability HUD uses the **claw** art (`bear_ability`).

### Pufferfish (inflate contact)

While **inflating** or **inflated**, touching the puffer’s **outer contour ring** deals **3 HP**, **stun**, and **1.5 tiles** knockback. Hit radius matches the ring (scales with the inflate animation). **2 s** cooldown per target between hits. Movement (including dash) is slowed while puffing up and for the full **inflated** hold.

### Foxes (pull from hole)

**Fox** and **arctic fox** can use **Pull From Hole** only while hidden inside a **land hole** or **ocean whirlpool** (8 s cooldown). A **1.75-tile** shockwave expands from the hole center (same knock/stun rules as roarers). Chat above the hole: **Bark, OUT!!!** While any animal/AI is hidden in a hole/whirlpool, it does not collide with the world except when hit by this shockwave (knockback ejects them).

| Animal | Shockwave radius | Damage | Knockback |
|--------|------------------|--------|-----------|
| Fox | 1.75 tiles | — (stun only) | same scaling as roarers |
| Arctic fox | 1.75 tiles | — | same |

### Roarers (loud noise)

**Lion**, **wolverine**, and **hippo** share the expanding **3-tile** soundwave (`roar_style`). Each target is hit **once per roar** (`fx._roarerHits` reset every cast). Damage and **stun** apply when the wave front reaches the target’s contour; **knockback is only from the wave** (not a body slam).

| Animal | Damage | Knockback |
|--------|--------|-----------|
| Lion | 2.5 HP | **3 tiles** at the roarer → **none** at the wave rim (stun only) |
| Wolverine | 3.5 HP | same |
| Hippo | 4 HP | same |

Knock tiles when hit: `max(0, 3 − center_distance_in_tiles)`, but travel is at least enough to move the target’s contour **outside** the full 3-tile wave disk (tangent to the wave, no overlap).

### Stun + knockback (quick list)

Among stun abilities, these also **knock back** other animals / AIs:

| Tier | Animals |
|------|---------|
| 6 | Fox, Arctic fox |
| 7 | Muskox, **Donkey**, **Zebra** (punchers) |
| 9 | **Lion** (roarer) |
| 10 | **Bear** (scratcher), Swordfish (rammer) |
| 11 | **Polar bear** (scratcher) |
| 12 | **Wolverine** (roarer), Rhino (rammer) |
| 13 | **Hippo** (roarer), **Sabertooth** (scratcher) |
| 14 | **Elephant**, **Blue whale** (punchers) |

### Freeze (ability applies freeze on other animals)

| Tier | Biome | Animal | Ability ID | HUD / name (typical) | Knockback |
|------|-------|--------|------------|----------------------|-----------|
| 14 | Arctic | Mammoth | `snowball` | Snowball | — |
| 15 | Arctic | Yeti | `freeze` | Freeze | — |

Yeti/Mammoth snowball hits use full arctic freeze (including snowballs on targets already stunned or frozen).

---

## Full roster by tier

Land, ocean, and arctic options at each tier. **CC**: `Stun`, `Freeze`, or `—`. **KB**: knockback on other animals/AIs (`✓` only when stun + knockback above).

| Tier | Land | CC | KB | Ocean | CC | KB | Arctic | CC | KB |
|------|------|----|----|-------|----|----|--------|----|-----|
| 1 | Mouse · — | — | — | Shrimp · `sprint_injured` | — | — | Chipmunk · `climb` | — | — |
| 2 | Rabbit · `dig_hole` | — | — | Trout · `extra_boost` | — | — | Arctic hare · `dig_hole` | — | — |
| 3 | Pig · `stink` | — | — | Crab · `shell` | — | — | Penguin · `slide` | — | — |
| 4 | Mole · `dig` | — | — | Seahorse · `extra_boost` | — | — | Seal · `slide` | — | — |
| 5 | Deer · `dig_food` | — | — | **Squid** · `ink` | Stun | — | Reindeer · `snow` | — | — |
| 6 | **Fox** · `pull_hole` | Stun | ✓ | **Jellyfish** · `sting` | Stun | — | **Arctic fox** · `pull_hole` | Stun | ✓ |
| 7 | **Donkey** · `back_kick` / **Zebra** · `kick` | Stun | ✓ | Turtle · `shell` | — | — | **Muskox** · `dash` | Stun | ✓ |
| 8 | Cheetah · `extra_boost` | — | — | **Stingray** · `shock` | Stun | — | **Wolf** · `howl` | Stun | — |
| 9 | **Lion** · `roar` / **Gorilla** · `throw` | Stun | ✓ / — | **Pufferfish** · `puff` | Stun | ✓ | Snow leopard · `extra_boost` | — | — |
| 10 | **Bear** · `claw` | Stun | ✓ | **Swordfish** · `charge` | Stun | ✓ | Walrus · `slide` | — | — |
| 11 | Crocodile · `bite_pull` | — | — | **Octopus** · `disguise` | Stun | — | **Polar bear** · `claw` | Stun | ✓ |
| 12 | **Rhino** · `charge` | Stun | ✓ | **Shark** · `dive` | Stun | — | **Wolverine** · `roar` | Stun | — |
| 13 | **Hippo** · `groan` | Stun | ✓ | **Killer whale** · `wave` | Stun | — | **Sabertooth** · `double_claw` | Stun | ✓ |
| 14 | **Elephant** · `trunk` | Stun | ✓ | **Blue whale** · `tail_slap` | Stun | ✓ | **Mammoth** · `snowball` | Freeze | — |
| 15 | Dragon · `fire` | — | — | **Kraken** · `whirlpool` | Stun | — | **Yeti** · `freeze` | Freeze | — |
| 16 | Black dragon · (fire) | — | — | — | — | — | — | — | — |

**Land tier 12 alternate:** Cobra · `venom` — —.  
**Land tier 13 alternate:** Boa · `coil` — —.  
**Land tier 14 alternate:** Spider · `web` — —.

---

## TODO (classification)

- [ ] Damage model per ability (fraction max HP, flat, etc.)
- [ ] Knockback strength / impulse values per ability
- [ ] Implementation status column per animal
- [ ] Self-buff vs offensive AOE vs projectile tags

See also: [animals.md](animals.md) (tiers, XP, sprites).