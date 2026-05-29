# Mope.io September 2017 — Complete Game Reference

> Auto-generated technical reference from source code analysis (`js/`, `css/`, `map_features/`, `animals/`).  
> Purpose: document every mechanic, constant, coordinate rule, pulsation formula, asset path, and render pipeline for development toward a **multiplayer .io game with many players and high-quality sharp food sprites**.

---

## Table of Contents

1. [Project Structure & Script Load Order](#1-project-structure--script-load-order)
2. [Coordinate Systems](#2-coordinate-systems)
3. [Map Size & Layout](#3-map-size--layout)
4. [Biome Generation & Tile Layer](#4-biome-generation--tile-layer)
5. [Canvas Render Pipeline](#5-canvas-render-pipeline)
6. [Asset Folder Structure & Images](#6-asset-folder-structure--images)
7. [Tile Textures & Procedural Fallbacks](#7-tile-textures--procedural-fallbacks)
8. [Lakes, Islands & Inner/Edge Circles](#8-lakes-islands--inneredge-circles)
9. [Ice Patches](#9-ice-patches)
10. [Mud Patches](#10-mud-patches)
11. [Volcano & Lava Lakes](#11-volcano--lava-lakes)
12. [Ocean Inner Circles & Lake Tile Strips](#12-ocean-inner-circles--lake-tile-strips)
13. [Rivers & Waves](#13-rivers--waves)
14. [Beaches](#14-beaches)
15. [Water Spots & Pellets](#15-water-spots--pellets)
16. [Hills — Generation, Drawing, Collision](#16-hills--generation-drawing-collision)
17. [Berry Bushes & Resource Spawners](#17-berry-bushes--resource-spawners)
18. [Viewport Plankton (Camera-Following)](#18-viewport-plankton-camera-following)
19. [Complete Pulsation Reference](#19-complete-pulsation-reference)
20. [Color Palette Reference](#20-color-palette-reference)
21. [Player Movement, Camera & Input](#21-player-movement-camera--input)
22. [Food System & Sharp Rendering](#22-food-system--sharp-rendering)
23. [Collision & Interaction Matrix](#23-collision--interaction-matrix)
24. [Minimap](#24-minimap)
25. [Game Loop & Tick Order](#25-game-loop--tick-order)
26. [Chat Commands & Debug Flags](#26-chat-commands--debug-flags)
27. [Config Flags Summary](#27-config-flags-summary)
28. [Multiplayer / Performance Notes](#28-multiplayer--performance-notes)

---

## 1. Project Structure & Script Load Order

```
mope.io2017/
├── index.html
├── css/style.css
├── js/
│   ├── config.js           — constants, MAP_CONFIG, animals, food types, tiers
│   ├── canvas-render.js    — HiDPI resize, FoodLayer, texture tiers
│   ├── AssetManager.js     — PNG/vector caches, player layered bake
│   ├── textures.js         — procedural patterns, drawFoodBatch
│   ├── hills-minimap-layout.js — 258 hill positions from minimap PNG
│   ├── map.js              — ~7200 lines: world gen, draw, collision
│   └── game.js             — main loop, player, camera, UI
├── map_features/           — all map PNG tiles & features
├── animals/land/           — player animal sprites (mouse.png primary)
└── .cursor/rules/map-coordinates.mdc — coordinate conversion rules
```

**Script load order** (`index.html`):

1. `config.js`
2. `canvas-render.js`
3. `AssetManager.js`
4. `textures.js`
5. `hills-minimap-layout.js`
6. `map.js`
7. `game.js` (entry point)

**Stylesheet:** `css/style.css` (loaded in `<head>`).

---

## 2. Coordinate Systems

### User / tile coordinates (what players and comments use)

| Property | Value |
|----------|-------|
| Origin | **Bottom-left** (0, 0) |
| Max tile | (299, 249) top-right |
| X axis | Increases **right** |
| Y axis | Increases **up** |

### Internal / rendering coordinates (all `GameMap` positions & drawing)

| Property | Value |
|----------|-------|
| Origin | **Top-left** (0, 0) |
| Max pixel | (29999, 24999) bottom-right |
| Y axis | Increases **down** (y=0 = arctic top) |

### Conversions

**User tile center → internal pixel center:**
```
internal_x = (tx + 0.5) * TILE_SIZE
internal_y = MAP_CONFIG.height - (ty + 0.5) * TILE_SIZE
```

**User pixel (bottom-left origin) → internal:**
```
internal_x = px
internal_y = MAP_CONFIG.height - py
```

**Internal tile row → user tile row:**
```
user_ty = MAP_CONFIG.tilesH - 1 - internal_ty
```

> **Rule:** Always draw and store positions in **internal** coordinates. Convert only when displaying user-facing coords (`/tp`, `/pos`).

---

## 3. Map Size & Layout

| Constant | Value |
|----------|-------|
| `TILE_SIZE` | **100 px** |
| `MAP_TILES_W` | **300** tiles |
| `MAP_TILES_H` | **250** tiles |
| World width | **30,000 px** |
| World height | **25,000 px** |
| Map center (internal) | **(15000, 12500)** |

### Horizontal zones (tile columns, internal tx)

| Zone | Tile X range | Width |
|------|--------------|-------|
| Left ocean | tx 0–69 | 70 tiles (7000 px) |
| Left lake_tile strip | tx **70** | 1 tile |
| Land | tx **71–228** | 158 tiles |
| Right lake_tile strip | tx **229** | 1 tile |
| Right ocean | tx 230–299 | 70 tiles |

### Vertical zones

| Zone | Internal ty | User y (approx) |
|------|-------------|-----------------|
| Arctic | ty **0–34** (35 rows) | top of map |
| Land / ocean body | ty **35–249** | below arctic |
| Land/arctic boundary | internal y = **3500** | user y = **215** |

Key internal boundaries (ts=100):
- `arcticHeight` = 3500 px
- `landLeft` = 7100 px
- `landRight` = 23000 px
- `leftBoundary` (lake strip) = 7000 px
- `rightBoundary` = 23000 px

### Volcano center

- User tiles: **(150, 107.5)**
- Internal px: **(15050, 14250)**

---

## 4. Biome Generation & Tile Layer

### Base biome (`getTileBiome(tx, ty)` — internal tile indices)

```
if ty < 35           → ARCTIC
if tx < 70 or tx ≥ 230 → OCEAN
else                 → LAND
```

### Draw-time ocean override

Ocean tiles bordering lake strips or arctic transition may render as **LAND** or **ARCTIC** textures (not ocean blue) when center pixel falls in override rectangles (`leftBoundary`, `rightBoundary`, `arcticBoundary` with `OCEAN_Y_SHIFT_TILES = 2`).

### Runtime biome (`getBiome(x, y)`) — priority order

1. Water lake (main + inner circles; **not** 25 px edge circles)
2. Lava lake
3. Mud patch (+ inner/edge)
4. Water spot
5. Base tile biome

### Biome enum & fallback colors

| Biome | ID | Hex |
|-------|----|-----|
| LAND | 0 | `#3d7a2e` |
| OCEAN | 1 | `#1a3a5a` |
| ARCTIC | 2 | `#f0f8ff` |
| LAVA | 3 | `#ff6b35` |
| LAKE | 4 | `#3498db` |
| MUD | 5 | `#8b7355` |
| RIVER | 6 | `#2980b9` |
| BEACH | 7 | `#d4a84b` |

### Tile drawing

- Visible tiles only (viewport culling via `txStart..txEnd`, `tyStart..tyEnd`)
- Uses 100×100 PNG tiles scaled to screen with `imageSmoothingEnabled = false`
- Fallback: procedural patterns from `Textures.landPattern()` etc.
- Tile grid overlay: `TILE_GRID_COLOR = rgba(0,0,0,0.085)` + CSS background grid on `#game-container` (`#22a033`, 100 px)

---

## 5. Canvas Render Pipeline

### Layer stack (bottom → top)

| Z | Canvas ID | HiDPI | Contents |
|---|-----------|-------|----------|
| 0 | `#game-container` CSS | — | Green land grid background |
| 1 | `#world-canvas` | No (1:1 logical) | Map **back** phase |
| 2 | `#player-canvas` | **Yes** | Player sprite + green contour disk |
| 3 | `#map-front-canvas` | No | Map **front** phase, berry bushes, floating chat |
| 4 | `#food-canvas` | **Yes** | Food batch + viewport plankton |
| 10 | `#ui-overlay` | — | Minimap, chat |

### `map.draw()` phases

**`phase: 'back'`** (world canvas — below player):
1. Biome tiles + grid
2. Beaches (jagged)
3. Lake_tile rects (ocean boundary strips) + ocean inner circles
4. Rivers + volcano layers + volcano decorative circles + center stack
5. Waves on rivers
6. Lakes (floor → pulsating tile → inner → edge → islands)
7. Ice patches
8. Mud patches
9. Water spots + water pellets
10. Plankton spawner pellets *(if `DRAW_PLANKTON`)*
11. Lava lakes + lava pops + edge circles + volcano small circles

**`phase: 'front'`** (map-front canvas — above player):
1. Berry/plankton resource spawners (main disk + contour + pulsing satellites)
2. Hill bodies (grass, then rock)
3. Hill rock/ocean contour strokes

**After map front:** `drawBerryBushesLayer()` — decorative bushes above player, below food.

### HiDPI handling (`canvas-render.js`)

| Canvas type | Backing store | Transform |
|-------------|---------------|-----------|
| world, map-front | logical W×H | `setTransform(1,0,0,1,0,0)` |
| player, food | logical W×H × DPR | `setTransform(dpr,0,0,dpr,0,0)` |

- `TEXTURE_TIER_PX = 5` — quantize bake sizes to 5 px steps
- DPR change → clear player bake cache + `FoodLayer.invalidateAll()`

---

## 6. Asset Folder Structure & Images

### Runtime map tiles (`map_features/`)

| File | TileTextures key | Used for |
|------|------------------|----------|
| `land_tile.png` | `land` | Land biome base |
| `ocean_tile.png` | `ocean`, `oceanMinimap` | Ocean + minimap |
| `arctic_tile.png` | `arctic` | Arctic biome |
| `lake_tile.png` | `lakeTile` | Lakes, water spots, ocean strips |
| `lake_floor_tile.png` | `lakeFloorTile` | Lake floor, island bases |
| `island_tile.png` | `islandTile` | Island tops |
| `beach_tile.png` | `beachTile` | Jagged beach fills |
| `ice_base_tile.png` | `iceBaseTile` | Ice patch base |
| `ice_top_tile.png` | `iceTopTile` | Pulsating ice top |
| `mud_base_tile.png` | `mudBaseTile` | Mud base |
| `mud_top_tile.png` | `mudTopTile` | Pulsating mud top |
| `upper_river.png` | `upperRiver` | Upper river band |
| `lower_river.png` | `lowerRiver` | Lower river band |
| `upper_wave.png` | `upperWave` | Upper river waves |
| `lower_wave.png` | `lowerWave` | Lower river waves |
| `volcano_tile1.png` | `volcanoTile1` | Outer volcano disc (fixed) |
| `volcano_tile.png` | `volcanoTile` | Inner pulsating volcano |
| `volcano_tiles.png` | `volcanoTiles` | Volcano decorative circles *(file may be missing — falls back to volcano_tile)* |
| `lava_tile.png` | `lavaTile` | Lava lake fill |
| `hill.png` | `hillLand` | Hill sprite *(unused when `USE_HILL_SPRITES=false`)* |
| `ocean_hill.png` | `hillOcean` | Ocean hill sprite |
| `arctic_hill.png` | `hillArctic` | Arctic hill sprite |
| `rock.png` | `hillRock` | Rock overlay sprite |
| `food/plankton.png` | `planktonFood` | Viewport + spawner plankton pickup |

### Reference / unused assets

- `map_features/unused/` — alternate lava, river, volcano assets (not loaded)
- `minimap.png`, `sample_map.png`, screenshots — reference only
- `hills-minimap-layout.js` — extracted from `minimap.png` green dots `#08992f`

### Animal sprites (`animals/land/`)

| File | Usage |
|------|-------|
| `mouse.png` | Primary player sprite (loaded at runtime) |
| `mouse_tier1_*.png` | Alternate mouse variants (not auto-loaded) |

### Core tiles preprocessing

Land/ocean/arctic loaded tiles are cropped to **100×100** offscreen (grid lines stripped) before use.

---

## 7. Tile Textures & Procedural Fallbacks

When PNGs fail to load, `Textures.*Pattern(ctx, size)` generates:
- **Land:** vibrant green `#22a033` family with noise
- **Ocean:** blue gradient
- **Arctic:** white/ice
- **Beach:** sandy yellow
- **River:** blue band

Food vector caches (64×64 master, baked to exact diameter):
- `berry`, `redberry`, `water_pellet`, `plankton`, `meat_small`

---

## 8. Lakes, Islands & Inner/Edge Circles

### Four baked lakes (`getBakedLakeData`)

| Lake | User center (tx, ty) | Diameter (tiles) | Floor radius (px) | tileRadiusMin | tileRadiusMax |
|------|---------------------|------------------|-------------------|---------------|---------------|
| upper_lake | (145, 185) | 32.5 | 1625 | 1599 | 1638 |
| left_lake | (90, 121) | 27.5 | 1375 | 1353 | 1386 |
| right_lake | (208, 86) | 27.5 | 1375 | 1353 | 1386 |
| bottom_lake | (125, 28) | 27.5 | 1375 | 1353 | 1386 |

**Scaling formulas** (W = diameter × ts):
```
floorRadius = W / 2
tileRadiusMin = 984 * (W / 2000)
tileRadiusMax = 1008 * (W / 2000)
smallCircleDist = tileRadiusMax + 25 + 7
```

### Drawing order per lake

1. **Lake floor** — `lake_floor_tile.png`, fixed `floorRadius`
2. **Lake tile** — `lake_tile.png`, **pulsating** radius (see §19)
3. **5 inner circles** — pulsate with lake (90%–100% of base)
4. **1–2 edge circles** — fixed **25 px radius**, `lake_tile` texture
5. **Islands** — base radius **3×ts+10 = 310 px** (lake_floor), top radius **258 px** (island_tile)

### Inner circle generation (`generateLake`)

- **5 circles** per lake, seeded layout (2 pattern variants)
- Size tiers: small 37–40%, medium 48–52%, large 52–58% of lake diameter
- Angular gaps from `[100,110,120,130,140]` px arc lengths, normalized to 2π
- Placement: `innerDistFromCenter = LAKE_EDGE_RADIUS - innerRadius * (1 - stickOutFraction)`
- `stickOutFraction = 0.25 + random×0.08` (25–33% of radius sticks past lake edge)

### Edge circle placement

- At distance `smallCircleDist` from center
- 4° angle steps; pick 1–2 maximally separated valid angles
- Must not overlap main lake or inner circles

### Islands per lake

| Lake | Island count |
|------|--------------|
| upper, left, right | 2 each |
| bottom | 1 |

---

## 9. Ice Patches

### Generation (`generateIcePatches`)

- **7 patches** final (9 generated in 4 clusters, 2 removed)
- User band: tx 20–280, ty 228–235 (arctic)
- Cluster fractions: 0.08 (×2), 0.5 (×3), 0.72 (×2), 0.93 (×2)
- Cluster X spacing: **22 tiles**; Y offset `kOff × 3.6`
- Excluded from beach rectangles

### Per patch (`buildSingleIcePatch`)

```
topDiameterTiles = 16 + floor(random×3) + 4
baseExtra = 55 + floor(random×12) px
baseRadius = (topW + baseExtra) / 2
topMaxDiameterPx = min(baseW - 40, topW + 15 + floor(random×35))
topNominal = topDiameter / 2
```

### Inner circles (4 per patch)

- Base diameters: `[10, 7, 8, 6]` tiles ±1 jitter, clamped [4, 12] tiles
- Angles: `[120°, 210°, 300°, 30°] + jitter` (±7°)
- `stickOut = 0.26 + random×0.06`

### Edge circles (4 per patch)

- Angles: `[75°, 165°, 255°, 345°] + jitter`
- Diameter: **50 + floor(random×51)** px at distance R from center

### Drawing

1. **ice_base** — fixed radius
2. **ice_top** — **pulsates** (see §19)
3. Inner circles — scale with ice top pulse
4. Edge circles — fixed size on ice top texture

---

## 10. Mud Patches

### Constants

| Constant | Value |
|----------|-------|
| `MUD_BASE_DIAMETER_TILES` | 18 → radius **900 px** |
| `MUD_MIN_CENTER_SPACING_TILES` | 30 → **3000 px** min between centers |
| Original anchor | user tile **(182, 125)** |
| **Total count** | **11** (3 upper + 2 middle + 5 bottom band + 1 original) |

### Top layer pulse

- Default inset from base edge: **20 px**
- Max expanded inset: **7 px**
- Inner/edge decor scaled from ice logic with `decorScale = R / iceReferenceBaseRadiusPx`
- Optional **1.25×** big edge circles; extra **25 px** ring blob at `R + 30` in largest angular gap

---

## 11. Volcano & Lava Lakes

### Main volcano

| Property | Value |
|----------|-------|
| Center | internal (15050, 14250) |
| `VOLCANO_TILE1_DIAMETER_TILES` | 32.5 → radius **1625 px** |
| Inner tile base radius | `1625 × (1484/1500) ≈ 1607.7 px` |
| Inner tile max | `1625 - 10 = 1615 px` |

### 4 decorative volcano circles

- Diameter: **8–10 tiles** (800–1000 px)
- Ring distance: `volcanoTileRadiusBase - 2.5×ts ≈ 1332.7 px`
- Angles: `(i/4)×2π ± 0.1 rad jitter`
- **Pulse:** 90%–100% with `volcanoPhase` (see §19)

### 2–3 small circles

- Diameter **50 px** (25 px radius)
- At `1625 + 30 = 1655 px` from center, 45° between big circles

### Center stack (5 solid discs, largest first)

| dTiles | Color |
|--------|-------|
| 7 | `#815427` |
| 4.15 | `#6e4b29` |
| 3.44 | `#543d28` |
| 3.12 | `#3f3124` |
| 2.28 | `#ff6000` |

### Lava lakes (6–9 on ring)

```
count = 6 + floor(random×4)   // seed 12345
LAVA_RING_RADIUS = 10 × ts × (32.5/30) = 1083.33 px
angle_i = (i/count)×2π + (random-0.5)×0.3
diameter = (5 + floor(random×5)) × ts   // 500–900 px
boundaryRadius = lakeRadius + ts×0.2
```

**Per lava lake:**
- **Boundary ring:** `volcano_tiles` / `volcano_tile1` texture
- **Main fill:** `lava_tile`, pulses ±8 px around boundary
- **4 inner circles:** 52–70% of lake diameter at 70% radius, 90° apart
- **0–3 edge circles:** 50 px at `boundaryRadius + 35`
- **4 lava_pop spots:** at `(±0.35, ±0.35)` × lake radius, diagonal pulse pairs

---

## 12. Ocean Inner Circles & Lake Tile Strips

### Lake tile boundary strips (pulsating rects)

Four rectangles of `lake_tile` texture along ocean/land/arctic boundaries:
- Left vertical at tx=70
- Right vertical at tx=229
- Two horizontal strips at `horizontalLakeStripTopInternalPx()` (= beach bottom)

**Pulse:** expands 0–**1 tile** (100 px) into adjacent biome:
```
rectExpandPx = 1 × ts × lakePhase    // lakePhase from §19
```

### Ocean inner circles

| Constant | Value |
|----------|-------|
| `FREE_CIRCLE_RADIUS_TILES` | `5×√2 ≈ 7.071` tiles → **707.1 px** radius |
| `CENTER_SPACING` | **11 × ts = 1100 px** |
| `OCEAN_INNER_CIRCLE_MAX_PULSE` | **1.08** (108% of base) |

**Generation:**
1. Horizontal row at `horizontalOceanRowUserPy()` — circles spaced 1100 px leftward from left boundary anchor
2. Left vertical column at x = `(70-4)×100 = 6600`, stepping down 1100 px
3. Right column mirrored at x = `(230+4)×100 = 23400`

Each circle: diameter **1414.2 px**, only ~1/8 visible on land/arctic side via clip:
- Left: clip x ≥ 7000; keep arctic portion
- Right: clip x ≤ 23000

**Pulse:**
```
oceanCirclePulse = 1 + 0.2 × (0.4 × lakePhase)   // 100% → 108%
circleRadius = (circle.w/2) × oceanCirclePulse
```

---

## 13. Rivers & Waves

### River placement

| River | Internal ty | World Y (px) | Flow direction |
|-------|-------------|--------------|--------------|
| Upper | `250-1-141-12 = 96` | 9600 | Right (+vx) |
| Lower | `250-1-79+12 = 182` | 18200 | Left (−vx) |

- Texture: **1000×744 px** segments, **2 px overlap** between segments
- Clip bounds from `riverClipBoundsPx()` aligned to lake/ocean columns
- `RIVER_TY_SHIFT = 12` tiles vertical offset

### River current (player movement)

- Speed: `ts × 2.2` normal, `ts × 0.65` during dash decay in river
- Upper pushes +X, lower pushes −X

### Blue pixel water test (`riverPixelIsBlue`)

Pixel counts as river water if alpha ≥ 40 and:
- `b ≥ 100 && b > r+15 && b > g+8`, OR
- teal variant `b ≥ 85 && g ≥ 70 && r < 80 && b > r+10`

### Waves

| Constant | Value |
|----------|-------|
| `WAVE_SPEED` | **150 px/s** (1.5 tiles/s) |
| Image size | **300×700 px** |
| `WAVE_OFFSET_Y` | 40 px into river |
| `WAVE_SPACING` | 250 px |
| Upper direction | +1 (flows right) |
| Lower direction | −1 (flows left) |
| Fallback (no PNG) | white rect, alpha `0.4 + 0.15×sin(time×2 + k×0.5)` |

---

## 14. Beaches

### Placement (internal px)

- `beachTopInternal = arcticRows×ts - 4×ts = 3100`
- **Left vertical:** x = lakeL+ts, width **400**, full height below beach top
- **Right vertical:** x = lakeR−400, width **400**
- **Top horizontals:** height **400**, spanning land gaps below arctic

### Jagged edge algorithm

- Pattern: `[0,0,0,0,1,1]` — 4 short segments, 2 long per edge
- Short segments: 1–2 tiles into ocean; long: 3.5–5 tiles
- Deviation: 35–135 px from straight edge
- Fill: `beach_tile.png` or `#d4a84b`

---

## 15. Water Spots & Pellets

### Water spots (42 baked positions)

| Constant | Value |
|----------|-------|
| `WATER_SPOT_DIAMETER_TILES` | 4.75 → radius **237.5 px** |
| Contour | `#08992e`, **3 px** line width |
| Fill | `lake_tile.png` |
| Pulse | **None** (static) |

Positions: `INTERNAL_BAKED_WATER_SPOTS` (42 entries) or external `BAKED_WATER_SPOTS_LAYOUT`.

### Water spot pellets

| Constant | Value |
|----------|-------|
| Layout diameter | **0.75 tiles** (37.5 px radius) |
| Ring placement | `spotRadius + layoutRadius - 6 px inset` |
| Radial jitter | 0–**7 px** |
| Spawn interval | **3000 ms** |
| Regen delay after eat | **1500 ms** |
| Flight animation | **380 ms** |
| Max per spot | random **[10, 15]** |
| View margin | **800 px** (`TILE_SIZE × 8`) |
| Pulse frequency | **0.55 Hz** |
| Pulse diameter range | **0.6–0.625** to **0.725–0.75** tiles |
| Pickup overlap threshold | **≥25%** pellet area vs player OBB |
| OBB sample grid | **19×19** |
| Fill / contour | `#4e66e4` / `#4ae05e` (5 px contour) |

---

## 16. Hills — Generation, Drawing, Collision

### Active generator: `generateChunkHills()` (cached in localStorage)

- Key: `mope2017.hills.layout.v1`
- **NOT** using `hillsFromMinimapReferenceLayout()` at runtime (258-entry reference in `hills-minimap-layout.js` exists but is unused in `generate()`)

### Chunk grid

| Constant | Value |
|----------|-------|
| `CHUNK_TILE_SIZE` | **25** tiles → **12×10** chunks |
| `HILL_CLUSTERS_PER_CHUNK` | **3** attempts |
| Cluster separation | **(5 + random×6) × ts** = 500–1100 px |

### Hill sizes

- Diameter range: **[3, 7] tiles** (triangular distribution)
- After boost: **+0.5 tiles** → **[3.5, 7.5] tiles**
- `HILL_BIG_DIAMETER_TILES = 5.5` — "big" hill threshold

### Bumps (satellite disks)

| Constant | Value |
|----------|-------|
| `HILL_BUMP_CHANCE` | **0.88** |
| Bump radius | `mainRadius / 1.3` |
| Max protrusion | 50% of bump may stick outside main disk |
| Within-cluster overlap allowed | **−88 px** gap (intentional overlap) |
| Between clusters | **+8 px** minimum gap |

### Biome assignment (`assignHillBiomeAtGeneration`)

- LAND, ARCTIC, OCEAN, MUD based on position

### Drawing (`USE_HILL_SPRITES = false`)

Solid fills (sprites disabled):
| Biome | Fill | Contour |
|-------|------|---------|
| Land | `#08992f` | `#089a2d` (7 px) |
| Arctic | `#21883c` | same |
| Ocean | `#c1b142` | `#007ec0` (7 px) |
| Rock overlay | `#8d9687` | merged contour pass |

Draw order: non-rock bodies → rock bodies → land rock union contours → ocean union contours.

Minimap hill radius: **`× 1.25`** scale.

### Hill placement exclusions

Blocked by: rivers, ice, mud, volcano (tile1 + 4 circles + small circles), water lakes, lava lakes (main + inner + 25 px edge).

### Collision (`resolvePlayerHillCollision`)

- Uses player **green contour circle** (`getMouseContourRadiusWorld()` ≈ **39 px** at default constants)
- Collides with: hill main + all bumps + berry/plankton spawner **main disk only**
- **18 passes**, smooth factor **0.38**, epsilon **0.2**
- Spatial query radius: **900 px**

---

## 17. Berry Bushes & Resource Spawners

### Decorative bushes (`generateChunkBushes`)

| Constant | Value |
|----------|-------|
| Spawn chance per land/arctic chunk | **80%** |
| Circle count | **4** (parallelogram layout) |
| Base diameter d0 | **[1.7, 1.95] tiles** + steps [0, 0.25, 0.5, 0.75] |
| Layout shear | **6.5–13.5%** of hx |
| Kinds (land) | `blackberry`, `pear` |
| Kinds (arctic) | + `nut` |
| Fill | `rgba(68, 206, 87, 0.92)` (`#44ce57`) |
| Pulse | see §19 (`BUSH_PULSE_*`) |

### Berry spawners (land/arctic chunks)

| Constant | Value |
|----------|-------|
| Tier spawn chances | **40% / 50% / 65%** (tiers 1–3) |
| Main disk diameter | **2.5 tiles** → **125 px radius** |
| Main fill | `#cf635a` |
| Satellite d0 | **[0.86, 0.98] tiles**, step **0.17** |
| Placement attempts | **220** |
| Hill clearance nudge | **6 px** gap, max **64** steps |
| Land exclude bottom | **12** tile rows from south |
| Tile anchor bias | **72%** random land/arctic tile |
| Minimap dot | `#ca6179`, r=**3 px** |

### Plankton spawners (ocean chunks)

- Same geometry as berry spawners
- **120** placement attempts, uniform random in chunk
- **`DRAW_PLANKTON = false`** — currently **disabled** (no draw/sim)
- Fill: `#c6711f`, minimap `#d99345`

### Spawner satellite pulse

Main disk: **fixed size**. Satellites pulse (see §19 `RESOURCE_SPAWNER_PULSE_*`).

---

## 18. Viewport Plankton (Camera-Following)

**Enabled:** `VIEWPORT_PLANKTON_ENABLED = true`  
**Separate from** ocean plankton spawners.

| Constant | Value |
|----------|-------|
| Count in view | **5–10** (random target at startup) |
| Regen after eat | **10,000 ms** |
| Placement attempts | **48** |
| Min separation | **0.15 tiles** (15 px) |
| View margin | **800 px** |
| XP on eat | **5** (`FOOD_TYPES.plankton`) |
| Draw layer | `#food-canvas` (HiDPI) |
| Sprite | `plankton_food` PNG → `ensureExactCacheHiDPI` |
| Pulse | same as water pellets (0.55 Hz), max **0.75 tiles** diameter |
| Screen radius formula | `pr × camera.scale` (not max zoom constant) |

**Placement rules:** inside map, not in volcano hill zone, not on lava biome.

**Note:** When viewport plankton is enabled, food canvas does **full redraw every frame** (FoodLayer incremental cache bypassed).

---

## 19. Complete Pulsation Reference

Global time: `time` or `timeSec` (seconds) passed to draw/update.

### Master lake phase (lakes, ocean strips, ocean inner circles)

```javascript
LAKE_PULSE_FREQ = 1.2
lakePhase = 0.5 + 0.5 * sin(time × 1.2)
// Range [0, 1], period ≈ 5.24 s
```

| Object | Formula | Min | Max |
|--------|---------|-----|-----|
| Lake tile rect expand | `1 × ts × lakePhase` | 0 px | 100 px |
| Lake main tile radius | `tileRadiusMin + (tileRadiusMax - tileRadiusMin) × lakePhase` | min | max |
| Lake inner circles | `baseR × (0.9 + 0.1 × lakePhase)` | 90% | 100% |
| Lake edge circles | fixed | 25 px | 25 px |
| Ocean inner circles | `baseR × (1 + 0.08 × lakePhase)` | 100% | **108%** |

### Ice top

```javascript
ICE_PULSE_FREQ = π/2 ≈ 1.571 rad/s
icePhase = 0.5 + 0.5 * sin(time × ICE_PULSE_FREQ - π/2)

iceTopRadiusPx = min(maxTopInsideBase,
  topNominal + (rTopMax - topNominal) × icePhase)
iceTopScale = iceTopRadiusPx / topNominal
// Inner circles: baseR × iceTopScale
```

### Mud top

```javascript
MUD_PULSE_FREQ = π/4.75 ≈ 0.661 rad/s
mudPhase = 0.5 + 0.5 * sin(time × MUD_PULSE_FREQ - π/2)

mudTopRefR = radius - 20
mudTopExpandR = radius - 7
mudTopRadiusPx = mudTopRefR + (mudTopExpandR - mudTopRefR) × mudPhase
mudTopScale = mudTopRadiusPx / mudTopRefR
```

### Volcano

```javascript
volcanoPhase = 0.5 + 0.5 * sin(time × 0.15)   // ~42 s period

volcanoTileRadiusPx = min(VOLCANO_RADIUS_PX,
  volcanoTileRadiusBase + (VOLCANO_RADIUS_PX - volcanoTileRadiusBase - 10) × volcanoPhase)

volcanoCirclePulse = 0.9 + 0.1 × volcanoPhase   // 90%–100%
```

### Lava lakes

```javascript
lavaPhasePreHills = 0.5 + 0.5 * sin(time × 0.6)

lakeRadius = lerp(boundaryR - 8, boundaryR + 8, lavaPhasePreHills)
innerCircleR = baseR × (0.9 + 0.1 × lavaPhasePreHills)

// Lava pops (4 per lake):
tSpots = time × 5.5
spotPulse = 0.2 + 0.8 × (0.5 + 0.5 × sin(tSpots × 0.9 + spot.phase))
spotSize = (lake.w/2) × 0.35 × scale × spotPulse
// spot phases: [0, π, π, 0] at (±0.35, ±0.35) offsets
```

### Berry bushes

```javascript
tSpots = time × 3.85
pulse = 1 + 0.1 × (0.5 + 0.5 × sin(
  tSpots × 0.68 + BUSH_PULSE_PHASE_BY_CORNER[ci] + bush.pulsePhase))
// BUSH_PULSE_PHASE_BY_CORNER = [0, π, π, 0]  (TL, TR, BL, BR)
// Radius scale: [1.0, 1.1]
// bush.pulsePhase: random [0, 2π) per bush
```

### Resource spawner satellites

```javascript
tSp = time × 3.95
satellitePulse = 1 + 0.14 × (0.5 + 0.5 × sin(
  tSp × 0.9 + cornerPhase + sp.pulsePhase))
// Radius scale: [1.0, 1.14]
// Main disk: NO pulse
```

### Water / plankton pellets

```javascript
WATER_PELLET_PULSE_HZ = 0.55
pulse = 0.5 + 0.5 × sin(timeSec × 2π × 0.55 + pulsePhaseRad - π/2)
radius = minR + (maxR - minR) × pulse

// Per pellet at spawn:
pulseMinDiamTiles = 0.6 + random×0.025    // [0.6, 0.625]
pulseMaxDiamTiles = 0.725 + random×0.025  // [0.725, 0.75]
pulsePhaseRad = random × 2π
```

### River wave fallback

```javascript
alpha = 0.4 + 0.15 × sin(time × 2 + k × 0.5)
```

---

## 20. Color Palette Reference

### Biomes & terrain

| Name | Hex |
|------|-----|
| Land | `#3d7a2e` |
| Ocean | `#1a3a5a` |
| Arctic | `#f0f8ff` |
| Lava | `#ff6b35` |
| Lake | `#3498db` |
| Mud | `#8b7355` |
| River | `#2980b9` |
| Beach | `#d4a84b` |
| CSS land grid | `#22a033` |
| Canvas clear | `#1a1a2e` |

### Lakes & water

| Name | Hex |
|------|-----|
| Lake floor fallback | `#ADA439` |
| Lake tile fallback | `#4D4DB9` |
| Island tile | `#d4a84b` |
| Water spot contour | `#08992e` |
| Water pellet fill / contour | `#4e66e4` / `#4ae05e` |

### Ice & mud

| Name | Hex |
|------|-----|
| Ice base | `#E8F4FC` |
| Ice top | `#B8E4F5` |
| Mud base | `#6b5344` |
| Mud top | `#8b7355` |
| Minimap mud | `#97803e` |

### Volcano & lava

| Name | Hex |
|------|-----|
| Volcano tile fallback | `#8B7355` |
| Lava pop | `#ff8800` |
| Center stack | `#815427`, `#6e4b29`, `#543d28`, `#3f3124`, `#ff6000` |

### Hills

| Name | Hex |
|------|-----|
| Land hill | `#08992f` |
| Arctic hill | `#21883c` |
| Ocean hill | `#c1b142` |
| Rock | `#8d9687` |
| Rock contour land | `#089a2d` |
| Rock contour ocean | `#007ec0` |

### Player contour (`getPlayerContourColor`)

| Zone | Hex |
|------|-----|
| Land | `#09992f` |
| Water | `#007ec0` |
| Volcano/lava | `#bf4f0b` |
| Arctic | `#ffffff` |
| Lake island | `#09992f` (treated as land) |

### Spawners & bushes

| Name | Hex / RGBA |
|------|------------|
| Berry spawner | `#cf635a` |
| Berry satellite | `rgba(207, 99, 90, 0.97)` |
| Plankton spawner | `#c6711f` |
| Plankton satellite | `rgba(198, 113, 31, 0.97)` |
| Bush fill | `rgba(68, 206, 87, 0.92)` |
| Berry minimap dot | `#ca6179` |
| Plankton minimap dot | `#d99345` |

### Food types (`FOOD_TYPES`)

| Type | XP | Color | Size |
|------|-----|-------|------|
| berry | 3 | `#8B0000` | 6 |
| redberry | 1.5 | `#FF0000` | 5 |
| mushroom | 25 | `#8B4513` | 8 |
| redmushroom | 40 | `#DC143C` | 9 |
| carrot | 45 | `#FF8C00` | 7 |
| plankton | 5 | `#FFA500` | 4 |
| water_pellet | 5 | `#4e66e4` | 12 |
| lilypad | 75 | `#228B22` | 12 |
| acorn | 1000 | `#8B4513` | 6 |
| meat_small | 15 | `#8B0000` | 6 |
| meat_medium | 35 | `#A52A2A` | 10 |
| meat_large | 80 | `#800000` | 14 |

---

## 21. Player Movement, Camera & Input

### Player defaults

| Property | Value |
|----------|-------|
| Spawn | map center (15000, 12500) |
| Animal | mouse (tier 1) |
| Size | 12 |
| Invulnerable frames | 120 (~2 s at 60 fps) |
| Sprite | `animals/land/mouse.png` |
| World height | `TILE_SIZE` (100 px) — sprite scaled to 1 tile tall |
| Contour diameter | 400 px at 512 px reference → **~39 px** world radius |

### Movement (cursor-driven, not WASD)

| Constant | Value |
|----------|-------|
| Base max speed | **`TILE_SIZE × 3 = 300 px/s`** |
| Cursor slowdown radius | 100 px |
| Align threshold | 0.35 rad (~20°) |
| Acceleration | `maxSpeed × 12` |
| Rotation speed | 10 (exponential smoothing) |
| Water slow (river) | ×0.65 |
| Water slow (lake/lava/mud/spot) | ×0.42 |
| Lake island | no slow |

### Dash (left click / hold)

| Constant | Value |
|----------|-------|
| Base impulse | **`TILE_SIZE × 4.5 = 450 px/s`** |
| In water | ×0.5 |
| Cooldown | 1 s |
| Decay | ×0.94 (×0.3 in river after dash ends) |

### Camera

| Constant | Value |
|----------|-------|
| Default scale | `min(w/1500, h/800)` |
| Min scale | 0.1 |
| Max scale | **`CAMERA_MAX_SCALE = 3`** |
| Zoom factor | 1.12 per wheel notch |
| Follow lerp | `1 - exp(-8 × dt)` |
| Snap epsilon | 0.04 px |

### Input summary

- **Mouse move** on world canvas → aim direction
- **Left click/hold** → dash
- **Wheel** → zoom
- **Middle click** → reset zoom
- **Space/W** → placeholders (no effect in move)
- **Enter/Escape** → chat toggle

---

## 22. Food System & Sharp Rendering

### Food spawning

- `spawnFood()` exists but is **never called** at init — no automatic food population
- Manual spawn picks random map position with biome-weighted types

### Food draw (`Textures.drawFoodBatch`)

```
displayDiameter = food.size × camera.scale × 2
```

**Sharp quality pipeline:**
1. Vector master at 64×64 (`FOOD_VECTOR_CACHE_PX`) or PNG source
2. `assets.ensureExactCache(key, d, d)` — 5 px tier quantization
3. On HiDPI food canvas: `ensureExactCacheHiDPI` uses DPR-native offscreen buffer
4. Prewarm at load: diameters 5, 10, 15, … 100 for berry, plankton, water_pellet

### FoodLayer incremental cache

- Skips full redraw when camera stable (quantized position + scale key)
- **Bypassed** when viewport plankton enabled (full clear + redraw each frame)
- `onFoodAdded` / `onFoodRemoved` for incremental updates when cache active

### Player sharp rendering

- `bakePlayerWithBorder()` — green disk + PNG at DPR-native resolution
- 5 px tier quantization for drawW, drawH, contourRadius
- Cache key includes biome contour color

---

## 23. Collision & Interaction Matrix

| Feature | Detection | Effect |
|---------|-----------|--------|
| Hills + bumps | Contour circle vs disks | Push out (18 iter) |
| Spawner main disk | Same as hills | Push out |
| Spawner satellites | **No collision** | Visual only |
| Water/lava/mud/lake | `isInWaterOrLavaMainArea` | Slow movement |
| Lake islands | `isOnLakeIsland` | Walkable land, no water slow |
| Rivers | Blue pixel + band Y | Current + slow |
| Water spots | `isInWaterSpot` | Slow |
| Volcano/lava | `isLava`, `isInVolcanoTile1` | Damage zone / contour color |
| Water/plankton pellets | OBB overlap ≥25% | +XP, remove pellet |
| Viewport plankton | Same OBB test | +5 XP, 10 s regen |
| Food | Circle overlap | +XP, remove food |
| Bots | dist < sizes + 5 | Tier-based HP (bots not spawned by default) |

### Player OBB for pellet pickup

- Width: `imgW × (TILE_SIZE / imgH)` ≈ 352×(100/491) ≈ 71.7 px
- Height: `TILE_SIZE` = 100 px
- Rotated by player angle; 19×19 grid sample vs pellet circle

---

## 24. Minimap

| Property | Value |
|----------|-------|
| Canvas size | **300×250 px** (1 px = 1 tile) |
| Position | Top-right, 12 px inset |
| Player dot | white, r ≈ **2.8 px** |
| Static cache | Rebuilt on size/overlay flag change |
| Tile sampling step | **4** tiles |
| Hill radius scale | **×1.25** |
| Chunk grid (debug) | 25×25 tiles, white 45% alpha |
| Chunk tier labels (debug) | 1–3 at chunk center |

---

## 25. Game Loop & Tick Order

### Update (each frame, `dt` capped at 50 ms)

1. Mouse → world coords
2. `player.move(dt)`
3. Bot move/targets/food *(if any bots)*
4. `checkFoodCollision()`
5. Camera lerp + snap
6. Default scale init (once)
7. Water spot pellet update + consume
8. Viewport plankton update + consume *(if enabled)*
9. Plankton spawner pellets *(if `DRAW_PLANKTON`)*
10. `checkBotCollision()`

### Draw

1. World canvas: map back
2. Player canvas: player
3. Map front: map front + berry bushes + floating message
4. Food canvas: food + viewport plankton
5. Minimap
6. UI (HUD hidden)

---

## 26. Chat Commands & Debug Flags

| Command | Effect |
|---------|--------|
| `/tp x y` | Teleport to tile (user coords, bottom-left origin) |
| `/pos` | Show tile coords for 5 s above player |
| `/sb` | Show minimap chunk borders |
| `/hb` | Hide minimap chunk borders |
| `/st` | Show minimap chunk tier labels |
| `/ht` | Hide minimap chunk tier labels |

---

## 27. Config Flags Summary

| Flag | Default | Effect |
|------|---------|--------|
| `VIEWPORT_PLANKTON_ENABLED` | **true** | Camera-following plankton on food canvas |
| `DRAW_PLANKTON` | **false** | Ocean plankton spawner disks/pickups |
| `USE_HILL_SPRITES` | **false** | Procedural hill fills vs PNG sprites |
| `CAMERA_MAX_SCALE` | **3** | Max zoom in |
| `TEMP_DISABLE_MINIMAP` | **false** (in game.js) | Hide minimap |
| `MOUSE_CONTOUR_DIAMETER_PX` | **400** | Green disk size at 512 px ref |
| `MOUSE_SPRITE_REF_SIZE` | **512** | Reference for contour scaling |

---

## 28. Multiplayer / Performance Notes

Current architecture targets **sharp visuals for many food items**:

### Strengths
- **Layered canvases** separate static map from animated player/food
- **5 px texture tiers** cap offscreen bake proliferation
- **HiDPI** on player + food only (map stays 1:1 logical — cheaper)
- **Player layered bake** — contour + skin composed once per tier/DPR/biome color
- **Food exact-cache** — each food type baked to display diameter, not scaled every frame from tiny source
- **Viewport culling** on all draw loops (tiles, hills, pellets, plankton)
- **Hill spatial hash** (1000 px cells) for collision queries
- **Minimap static cache** — terrain baked once, player dot only updated per frame

### Current bottlenecks (for future optimization)
- **Per-tile biome draw** (~600 `drawImage` calls/frame when zoomed in)
- **Per-frame `createPattern()`** on pulsating lakes/ice/mud/lava/volcano (clip + pattern each frame)
- **Viewport plankton forces full food canvas redraw** every frame
- **`spawnFood()` / `spawnBots()` not wired** — multiplayer food/bots need server-side spawn + net sync
- **Single-player loop** — no WebSocket/server; all state is local

### Recommended direction for multiplayer + sharp food
1. Keep **food on dedicated HiDPI canvas** with exact-size caches (current approach)
2. Move plankton pulse to **separate animation layer** to restore FoodLayer incremental path
3. Server authoritative: player positions, food spawn/eat, pellet state, XP
4. Client interpolation for remote players on `player-canvas` equivalent per entity or batched layer
5. Consider **chunk caching** for static biome tiles (previously attempted — must not bake pulsing radii per frame)

---

*Document version: generated from codebase state at `/home/in4/mope.io2017`. For coordinate work, see also `.cursor/rules/map-coordinates.mdc`.*
