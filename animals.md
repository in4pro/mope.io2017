# Animals

Land, ocean, and arctic animal progression for the September 2017 recreation. **Upgrade XP** is the minimum total XP required to reach that tier (and choose one of its animals).

Asset paths are relative to the project root.

---

## Land tiers

| Tier | Upgrade XP | Animal(s) | Sprite |
|------|------------|-----------|--------|
| 1 | 0 | Mouse | `animals/land/mouse.png` |
| 2 | 50 | Rabbit | `animals/land/rabbit.png` |
| 3 | 200 | Pig | `animals/land/pig.png` |
| 4 | 450 | Mole | `animals/land/mole.png` |
| 5 | 1,000 | Deer | `animals/land/deer.png` |
| 6 | 2,100 | Fox | `animals/land/fox.png` |
| 7 | 4,200 | Donkey, Zebra | `animals/land/donkey.png`, `animals/land/zebra.png` |
| 8 | 7,900 | Cheetah | `animals/land/cheetah.png` |
| 9 | 15,000 | Gorilla, Lion | `animals/land/gorilla.png`, `animals/land/lion.png` |
| 10 | 28,500 | Bear | `animals/land/bear.png` |
| 11 | 54,000 | Crocodile | `animals/land/crocodile.png` |
| 12 | 105,000 | Rhino | `animals/land/rhino.png` |
| 13 | 250,000 | Hippo | `animals/land/hippo.png` |
| 14 | 500,000 | Elephant | `animals/land/elephant.png` |
| 15 | 1,000,000 | Dragon | `animals/land/dragon.png` |
| 16 | 10,000,000 | Black dragon | `animals/volcano/black_dragon.png` |

---

## Ocean tiers

Ocean animals share the same tier XP thresholds, **base size**, **size range**, and **POV** as the land animals on that tier (see [Size and POV](#size-and-pov)). Each tier also offers one ocean upgrade alongside the land option(s).

| Tier | Upgrade XP | Animal | Sprite |
|------|------------|--------|--------|
| 1 | 0 | Shrimp | `animals/ocean/shrimp.png` |
| 2 | 50 | Trout | `animals/ocean/trout.png` |
| 3 | 200 | Crab | `animals/ocean/crab.png` |
| 4 | 450 | Seahorse | `animals/ocean/seahorse.png` |
| 5 | 1,000 | Squid | `animals/ocean/squid.png` |
| 6 | 2,100 | Jellyfish | `animals/ocean/jellyfish.png` |
| 7 | 4,200 | Turtle | `animals/ocean/turtle.png` |
| 8 | 7,900 | Stingray | `animals/ocean/stingray.png` |
| 9 | 15,000 | Pufferfish | `animals/ocean/pufferfish.png` |
| 10 | 28,500 | Swordfish | `animals/ocean/swordfish.png` |
| 11 | 54,000 | Octopus | `animals/ocean/octopus.png` |
| 12 | 105,000 | Shark | `animals/ocean/shark.png` |
| 13 | 250,000 | Killer whale | `animals/ocean/killer_whale.png` |
| 14 | 500,000 | Blue whale | `animals/ocean/blue_whale.png` |
| 15 | 1,000,000 | Kraken | `animals/ocean/kraken.png` |

---

## Arctic tiers

Arctic animals share the same tier XP thresholds, **base size**, **size range**, and **POV** as the land animals on that tier (see [Size and POV](#size-and-pov)). Each tier (1–15) also offers one arctic upgrade alongside the land and ocean options.

| Tier | Upgrade XP | Animal | Sprite |
|------|------------|--------|--------|
| 1 | 0 | Chipmunk | `animals/arctic/chipmunk.png` |
| 2 | 50 | Arctic hare | `animals/arctic/arctic_hare.png` |
| 3 | 200 | Penguin | `animals/arctic/penguin.png` |
| 4 | 450 | Seal | `animals/arctic/seal.png` |
| 5 | 1,000 | Reindeer | `animals/arctic/reindeer.png` |
| 6 | 2,100 | Arctic fox | `animals/arctic/arctic_fox.png` |
| 7 | 4,200 | Muskox | `animals/arctic/muskox.png` |
| 8 | 7,900 | Wolf | `animals/arctic/wolf.png` |
| 9 | 15,000 | Snow leopard | `animals/arctic/snow_leopard.png` |
| 10 | 28,500 | Walrus | `animals/arctic/walrus.png` |
| 11 | 54,000 | Polar bear | `animals/arctic/polar_bear.png` |
| 12 | 105,000 | Wolverine | `animals/arctic/wolverine.png` |
| 13 | 250,000 | Sabertooth tiger | `animals/arctic/sabertooth_tiger.png` |
| 14 | 500,000 | Mammoth | `animals/arctic/mammoth.png` |
| 15 | 1,000,000 | Yeti | `animals/arctic/yeti.png` |

### Upgrade UI brackets

At every tier (1–15), the upgrade picker shows land, ocean, and (when visible) arctic animals for that tier.

| Bracket | Fill color | Contour ring |
|---------|------------|--------------|
| Land | `rgba(34, 154, 58, 0.82)` (green) | `#09992f` |
| Ocean | `rgba(37, 155, 158, 0.82)` (teal) | `#007ec0` |
| Arctic | `rgba(176, 216, 230, 0.88)` (ice blue) | `#ffffff` (white) |

Bracket dimensions match land brackets: **166 × 166 px** tile, **150 × 150 px** sprite preview, **14 px** gap.

**Order (left → right):**

- **Land animal** upgrading: land bracket(s) first, ocean bracket(s) next, arctic bracket on the **far right** (when visible).
- **Ocean animal** upgrading: ocean bracket(s) on the **far left**, land bracket(s) next, arctic bracket on the **far right** (when visible).
- **Arctic animal** upgrading: arctic bracket(s) on the **far left**, land bracket(s) next, ocean bracket(s) on the **far right**.

**Arctic bracket visibility:**

- If the player **is** an arctic animal, the arctic bracket always appears in the upgrade row (any map position).
- If the player is **not** an arctic animal, the arctic bracket appears only when the player’s **user y-coordinate** is **greater** than the upper river’s y-coordinate (i.e. north of the upper river). Below that, no arctic bracket is shown.

**Cross-biome upgrade teleport:**

| From → To | Rule |
|-----------|------|
| Land → ocean | Closest ocean column; **X** unchanged except moved into ocean; at least **3** ocean tiles from the land/ocean border |
| Ocean → land | Closest land column; at least **7** land tiles from the ocean border |
| Land → arctic | Closest arctic tile (same **X**); at least **3** arctic tiles below the arctic/land border |
| Ocean → arctic | Closest arctic tile; at least **7** arctic tiles below the arctic/land border |
| Arctic → land | Closest land tile; at least **3** land tiles below the arctic/land border |
| Arctic → ocean | Closest ocean column; at least **3** tiles below the arctic/land border |

---

### XP thresholds (quick reference)

```
0 → 50 → 200 → 450 → 1k → 2.1k → 4.2k → 7.9k → 15k → 28.5k → 54k → 105k → 250k → 500k → 1m → 10m
```

---

## Size and POV

**Size** is the collision/stat radius used in gameplay (`js/config.js`). While on a tier, size also grows with total XP:

```
size = baseSize + min(xp / 30_000, 10)
```

The table below lists each animal’s **base size**, the **size range** while it is the active tier (from tier upgrade XP until the next tier), and its default **POV** (point of view): the visible world rectangle in tiles at default camera zoom, before manual wheel zoom.

**POV baseline (mouse / shrimp):** 20 tiles wide × 12 tiles high.

Other animals scale from the mouse baseline by √(baseSize / 12), keeping the same aspect ratio:

```
povWidth  = 20 × √(baseSize / 12)
povHeight = 12 × √(baseSize / 12)
```

POV is tier-based and **universal per tier** (same for land, ocean, and arctic on that tier). Visual tile min/max bounds live in `ANIMAL_VISUAL_TILES` (`js/config.js`); stat **base size** is in each animal definition.

**Arctic size exceptions** (POV always follows tier; visual/stat sizes may differ):

| Arctic animal | Matches | Notes |
|---------------|---------|-------|
| Snow leopard | Cheetah | Base size & visual bounds |
| Polar bear | Bear | Base size & visual bounds (max +0.12 vs prior bear max) |
| Wolverine | Shark | Visual bounds |
| Sabertooth tiger | Killer whale | Visual bounds |
| Walrus | Swordfish | Max visual +0.12 tiles vs swordfish |
| Yeti | Dragon | Min & max visual −0.16 tiles vs dragon |

Sizes below list land/ocean baselines by tier; arctic uses the same unless the table footnotes apply.

| Tier | Land animal | Ocean animal | Arctic animal | Base size | Size range | POV (W × H tiles) |
|------|-------------|--------------|---------------|-----------|------------|-------------------|
| 1 | Mouse | Shrimp | Chipmunk | 12 | 12 – 12 | 20 × 12 |
| 2 | Rabbit | Trout | Arctic hare | 14 | 14 – 14 | 22 × 13 |
| 3 | Pig | Crab | Penguin | 18 | 18 – 18 | 24 × 15 |
| 4 | Mole | Seahorse | Seal | 20 | 20 – 20 | 26 × 16 |
| 5 | Deer | Squid | Reindeer | 24 | 24 – 24.1 | 28 × 17 |
| 6 | Fox | Jellyfish | Arctic fox | 22 | 22.1 – 22.1 | 27 × 16 |
| 7 | Donkey / Zebra | Turtle | Muskox | 28 | 28.1 – 28.3 | 31 × 18 |
| 8 | Cheetah | Stingray | Wolf | 30 | 30.3 – 30.5 | 32 × 19 |
| 9 | Gorilla / Lion | Pufferfish | Snow leopard † | 30 | 30.5 – 30.9 | 34 × 20 |
| 10 | Bear | Swordfish | Walrus ‡ | 42 | 42.9 – 43.8 | 37 × 22 |
| 11 | Crocodile | Octopus | Polar bear † | 42 | 47.8 – 49.5 | 39 × 24 |
| 12 | Rhino | Shark | Wolverine § | 50 | 53.5 – 58.3 | 41 × 25 |
| 13 | Hippo | Killer whale | Sabertooth tiger § | 54 | 62.3 – 64 | 42 × 25 |
| 14 | Elephant | Blue whale | Mammoth | 60 | 70 – 70 | 45 × 27 |
| 15 | Dragon | Kraken | Yeti ¶ | 70 | 80 – 80 | 48 × 29 |
| 16 | Black dragon | — | — | 70 | 80 – 80 | 48 × 29 |

† Base size & visual bounds match cheetah / bear (POV stays tier 9 / 11). Bear & polar bear visual max 3.50 tiles.  
‡ Visual max 3.50 tiles (swordfish max 3.38 + 0.12).  
§ Visual bounds match shark / killer whale.  
¶ Visual min 3.80, max 5.61 tiles (dragon 3.96 / 5.77 − 0.16).

POV widths and heights are rounded to the nearest whole tile. Tier 7 ocean (turtle) matches zebra base size; tier 9 ocean (pufferfish) matches gorilla base size.

---

## Food consumption by tier

Each food has a **minimum tier** required to eat it. All listed foods remain edible through **tier 16**. Rules are defined in `FOOD_MIN_TIER` (`js/config.js`).

**Client sprites:** when the local player **can** eat a food, the renderer uses `map_features/food/<biome>/<food>_edible.png`; otherwise it uses the default `<food>.png`. Arctic and island variants share the same tier gate as their land/ocean counterparts (e.g. `arctic_pear` follows `pear`).

### Minimum tier per food

| Food | Min tier | Sprite folder | Notes |
|------|----------|---------------|-------|
| Water drop | 1 | `land/` | Also from water spots |
| Berry | 1 | `land/`, `arctic/` | Spawner ring + scattered |
| Plankton | 1 | `ocean/` | Spawner ring + scattered |
| Carrot | 2 | `land/` | Mud patches |
| Mushroom (brown) | 3 | `land/`, `arctic/` | |
| Blackberry | 3 | `land/`, `arctic/` | Island copies use same rule |
| Seaweed | 3 | `ocean/` | |
| Lilypad | 5 | `land/` | |
| Cloudberry | 5 | `arctic/` | |
| Mushroom (red) | 6 | `land/`, `arctic/` | |
| Kelp | 6 | `ocean/` | |
| Starfish | 6 | `ocean/` | |
| Watermelon slice | 6 | `volcano/` | Lava lakes |
| Pear | 7 | `land/`, `arctic/` | Fruit trees, islands |
| Arctic nut | 7 | `arctic/` | |
| Mushroom bush | 7 | — | Red mushroom icon on bush; tier gate key `mushroom_bush` |
| Banana | 9 | `land/` | Fruit trees |
| Coconut | 9 | `land/` | Fruit trees |
| Clam | 9 | `ocean/` | |
| Watermelon | 9 | `volcano/` | Whole fruit in lava lakes |
| Conch | 11 | `ocean/` | |

### Foods each tier can consume

| Tier | Edible foods |
|------|----------------|
| 1 | water drop, berry, plankton |
| 2 | tier 1 + carrot |
| 3 | tier 2 + mushroom (brown), blackberry, seaweed |
| 4 | tier 3 (no new foods) |
| 5 | tier 3 + lilypad, cloudberry |
| 6 | tier 5 + mushroom (red), kelp, starfish, watermelon slice |
| 7 | tier 6 + pear, arctic nut, mushroom bush |
| 8 | tier 7 (no new foods) |
| 9 | tier 8 + banana, coconut, clam, watermelon |
| 10 | tier 9 (no new foods) |
| 11 | tier 10 + conch |
| 12–16 | all foods above |

---

## Land skins not yet assigned to a tier

These sprites exist under `animals/land/` but are not in the tier list above. To be placed in a future update:

| Sprite | File |
|--------|------|
| Boa constrictor | `animals/land/boa_constrictor.png` |
| Cobra | `animals/land/cobra.png` |
| Giant spider | `animals/land/giant_spider.png` |

---

## Ability classification

Per-animal ability IDs, **stun** / **freeze** CC labels, and room for damage/knockback notes: **[animal-abilities.md](animal-abilities.md)**.

## TODO (later)

- Stats (speed, damage) — size and POV documented above; abilities partially documented in `animal-abilities.md`
- Volcano / biome-specific rules
