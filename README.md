# Skandha's Pixel-Art Portfolio Game

Interactive 2D top-down pixel-art portfolio built with Vite, TypeScript, and HTML Canvas 2D (`320×180` internal resolution, integer-scaled).

## Commands

- `npm run dev` — Start local dev server
- `npm run build` — Typecheck (`tsc --noEmit`) and build production bundle
- `npm run generate:sprites` — Regenerate deterministic PNG sprite sheets into `src/assets/sprites/`

---

## Replacing sprites

All sprite sheets live in `src/assets/sprites/` and are loaded and cached by key via `AssetLoader` (`src/assets/assetLoader.ts`) and `src/assets/spriteSheets.ts`. You can replace any generated PNG with your own hand-drawn PNG using the **exact same filename, dimensions, and grid layout**—no game code changes required.

### Palette & Style Rules
- 1px near-black exterior outline (`#14121F`)
- Top-left (`↘`) lighting direction
- No anti-aliasing or semi-transparent pixels (use `alpha = 255` or `0`)

### 1. Player Base (`player_base.png`)
- **Sheet size:** `96 × 96` px (`6 columns × 4 rows`)
- **Frame size:** `16 × 24` px
- **Rows (directions):**
  - Row `0`: `down`
  - Row `1`: `up`
  - Row `2`: `left`
  - Row `3`: `right`
- **Columns (animations):**
  - Col `0`: `idle.0` (neutral breathing frame 1)
  - Col `1`: `idle.1` (breathing settle frame 2)
  - Col `2`: `walk.0` (step A + 1px bob)
  - Col `3`: `walk.1` (passing neutral)
  - Col `4`: `walk.2` (step B + 1px bob)
  - Col `5`: `walk.3` (passing neutral)
- **Registered keys:** `player.base.<dir>.idle.<0|1>` and `player.base.<dir>.walk.<0|1|2|3>`

### 2. Player Hair Variants (`player_hair_red.png`, `player_hair_blue.png`, `player_hair_yellow.png`, `player_hair_green.png`)
- **Sheet size:** `96 × 96` px (`6 columns × 4 rows`, `16 × 24` px per frame)
- Uses the exact same row/column layout and head-bob alignment as `player_base.png` so each hair layer composites cleanly over the chibi head without covering the eyes.
- **Registered keys:** `player.hair.<red|blue|yellow|green>.<dir>.idle.<0|1>` and `player.hair.<red|blue|yellow|green>.<dir>.walk.<0|1|2|3>`

### 3. Player Shadow & Walk Dust (`player_fx.png`)
- **Sheet size:** `40 × 8` px (single row)
- **Slices:**
  - `player.shadow`: `sx: 0, sy: 0, sw: 16, sh: 8` (anchored under feet at `y + 17`)
  - `fx.dust.0`: `sx: 16, sy: 0, sw: 8, sh: 8`
  - `fx.dust.1`: `sx: 24, sy: 0, sw: 8, sh: 8`
  - `fx.dust.2`: `sx: 32, sy: 0, sw: 8, sh: 8`

### 4. Village Tileset (`village_tiles.png`)
- **Sheet size:** `128 × 48` px (`8 columns × 3 rows`, `16 × 16` px per tile)
- **Row 0:** `tile.grass.0`, `tile.grass.1`, `tile.grass.2`, `tile.flower.coral`, `tile.flower.yellow`, `tile.sand.center`, `tile.stone.0`, `tile.stone.1`
- **Row 1:** `tile.sand.n`, `tile.sand.s`, `tile.sand.w`, `tile.sand.e`, `tile.sand.nw`, `tile.sand.ne`, `tile.sand.sw`, `tile.sand.se`
- **Row 2:** `tile.water.0`, `tile.water.1`, `tile.pond.n`, `tile.pond.s`, `tile.pond.w`, `tile.pond.e`, `tile.lilypad.0`, `tile.lilypad.1`

### 5. Village Houses (`village_houses.png`)
- **Sheet size:** `360 × 72` px (`5 columns × 1 row`, `72 × 72` px per house)
- **Col 0:** `village.house.about` (Coral cottage, door centered at `x + 32`)
- **Col 1:** `village.house.work` (Indigo gallery, door centered at `x + 32`)
- **Col 2:** `village.house.ai` (Mint workshop, door centered at `x + 29`)
- **Col 3:** `village.house.petshop` (Pet Shop boutique, door centered at `x + 32`)
- **Col 4:** `village.house.farm` (Red barn / The Farm, door centered at `x + 32`)

### 6. Village Props Atlas (`village_props.png`)
- **Sheet size:** `128 × 64` px
- **Slices:**
  - `village.tree.oak`: `sx: 0, sy: 0, sw: 32, sh: 40`
  - `village.tree.pine`: `sx: 32, sy: 0, sw: 32, sh: 40`
  - `village.lamppost`: `sx: 64, sy: 0, sw: 16, sh: 32`
  - `village.signpost`: `sx: 80, sy: 0, sw: 24, sh: 24`
  - `village.bench`: `sx: 104, sy: 0, sw: 24, sh: 20`
  - `village.fence.h`: `sx: 0, sy: 40, sw: 16, sh: 16`
  - `village.fence.post`: `sx: 16, sy: 40, sw: 16, sh: 16`
  - `village.bush`: `sx: 32, sy: 40, sw: 20, sh: 16`
  - `village.rock.lg`: `sx: 52, sy: 40, sw: 20, sh: 16`
  - `village.rock.sm`: `sx: 72, sy: 40, sw: 16, sh: 12`

### 7. Pixel Pets (`pets.png`)
- **Sheet size:** `80 × 108` px (`4 columns × 6 rows`, `20 × 18` px per frame)
- **Cols:** `0=left.0`, `1=left.1`, `2=right.0`, `3=right.1`
- **Rows:** `shepherd`, `golden`, `dachshund`, `corgi`, `rottweiler`, `poodle`

### 8. Farm Mounts (`mounts.png`)
- **Sheet size:** `336 × 156` px (`12 columns × 6 rows`, `28 × 26` px per frame)
- **Cols:** `0=down.0`, `1=down.1`, `2=down.2`, `3=down.head`, `4=up.0`, `5=up.1`, `6=up.2`, `7=up.tail`, `8=left.0`, `9=left.1`, `10=right.0`, `11=right.1`
- **Rows:** `pig`, `sheep`, `cow`, `llama`, `ostrich`, `horse`

### 9. Coins, Shop Props & Companion Shadows (`companions_fx.png`)
- **Sheet size:** `112 × 24` px
- **Slices:** `coin.0` (`0,0,12,12`), `coin.1` (`12,0,12,12`), `prop.petbed` (`24,0,24,18`), `prop.haystall` (`48,0,24,18`), `pet.shadow` (`72,0,16,6`), `mount.shadow` (`88,0,24,6`)


### 10. Interior Tiles (`interior_tiles.png`)
- **Sheet size:** `80 × 64` px, `16 × 16` tiles. **Cols:** `about`, `work`, `ai`, `petshop`, `farm`.
- **Rows:** `0=floor`, `1=floortop` (floor with wall-shadow dither), `2=wall`, `3=wallbase` (wall with baseboard).
- Keys: `tile.interior.<row>.<room>`.

### 11. Interior Props Atlas (`interior_props.png`)
- **Sheet size:** `256 × 112` px. Slices (x, y, w, h):
  - Row y=0 (28×22 each, x = 0, 28, … 224): `prop.bookshelf`, `prop.desk`, `prop.photo`, `prop.plant`, `prop.noticeboard`, `prop.monitor` (frame 0), `prop.monitor.1` (frame 1), `prop.whiteboard`, `prop.notes`
  - Row y=22: `interior.frame` (0,22,28,20), `interior.thumb.0..3` (28+20·i, 22, 20, 12), `interior.doormat.<room>` (108+24·i, 22, 24, 10), `interior.lightstrip` (230,22,24,4)
  - Row y=42: `interior.cone` (0,42,36,34), `interior.rug.about` (36,42,56,36), `interior.bench` (92,42,32,16), `interior.pegboard` (124,42,32,16), `interior.window` (156,42,24,20), `interior.plantsmall` (180,42,14,18), `interior.crate` (194,42,20,18)
  - Row y=80: `interior.rug.work` (0,80,96,32)


### 12. UI Icons (`ui_icons.png`)
- **Sheet size:** `96 × 16` px. Slices:
  - `ui.icon.sound_on` (`0, 0, 16, 16`)
  - `ui.icon.sound_off` (`16, 0, 16, 16`)
  - `ui.icon.help` (`32, 0, 16, 16`)
  - `ui.icon.pin` (`48, 0, 16, 16`)
  - `ui.icon.house` (`64, 0, 16, 16`)
  - `ui.visitedTick` (`80, 0, 9, 9`)


### 13. Ambient Village & Interior Creatures (`ambient_creatures.png`)
- **Sheet size:** `96 × 64` px. Slices:
  - Row `y=0` (`12 × 12` each): `ambient.butterfly.coral.0/1`, `ambient.butterfly.yellow.0/1`, `ambient.butterfly.mint.0/1`
  - Row `y=14` (`16 × 14` each): `ambient.bird.left.0/1`, `ambient.bird.right.0/1`, `ambient.duck.left.0`, `ambient.duck.right.0`
  - Row `y=30` (`16 × 16` each): `ambient.chicken.left.0/1`, `ambient.chicken.right.0/1`, `ambient.slime.0/1`
  - Row `y=48`: `ambient.cat.0/1` (`16 × 16`), `ambient.mushroom` (`12 × 12`), `ambient.petal` (`6 × 6`), `ambient.leaf` (`6 × 6`)
