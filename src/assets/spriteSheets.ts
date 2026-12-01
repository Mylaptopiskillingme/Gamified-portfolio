/**
 * PNG Sprite Sheet Manifest & Loader.
 *
 * Imports generated/hand-drawn PNG sheets from `src/assets/sprites/` and
 * registers every animation frame, village tile, house, prop, pet, mount, and FX
 * sprite under canonical keys in `AssetLoader`.
 */

import { Direction, GAME, HairVariant, PLAYER, VILLAGE } from '../constants';
import { MOUNT_CATALOG, PET_CATALOG } from '../systems/companions';
import { AssetLoader, SpriteSheetSlice } from './assetLoader';

import ambientCreaturesUrl from './sprites/ambient_creatures.png';
import companionsFxUrl from './sprites/companions_fx.png';
import interiorPropsUrl from './sprites/interior_props.png';
import interiorTilesUrl from './sprites/interior_tiles.png';
import uiIconsUrl from './sprites/ui_icons.png';
import mountsUrl from './sprites/mounts.png';
import petsUrl from './sprites/pets.png';
import playerBaseUrl from './sprites/player_base.png';
import playerFxUrl from './sprites/player_fx.png';
import hairBlueUrl from './sprites/player_hair_blue.png';
import hairGreenUrl from './sprites/player_hair_green.png';
import hairRedUrl from './sprites/player_hair_red.png';
import hairYellowUrl from './sprites/player_hair_yellow.png';
import villageHousesUrl from './sprites/village_houses.png';
import villagePropsUrl from './sprites/village_props.png';
import villageTilesUrl from './sprites/village_tiles.png';

const DIRECTIONS: readonly Direction[] = ['down', 'up', 'left', 'right'];

function playerCellSuffix(col: number, row: number): string | null {
  const dir = DIRECTIONS[row];
  if (!dir) return null;
  if (col === 0 || col === 1) {
    return `${dir}.idle.${col}`;
  }
  if (col >= 2 && col <= 5) {
    return `${dir}.walk.${col - 2}`;
  }
  return null;
}

const HAIR_SHEET_URLS: Readonly<Record<Exclude<HairVariant, 'none'>, string>> = {
  red: hairRedUrl,
  blue: hairBlueUrl,
  yellow: hairYellowUrl,
  green: hairGreenUrl,
};

const VILLAGE_TILE_KEYS: readonly (readonly string[])[] = [
  [
    'tile.grass.0',
    'tile.grass.1',
    'tile.grass.2',
    'tile.flower.coral',
    'tile.flower.yellow',
    'tile.sand.center',
    'tile.stone.0',
    'tile.stone.1',
  ],
  [
    'tile.sand.n',
    'tile.sand.s',
    'tile.sand.w',
    'tile.sand.e',
    'tile.sand.nw',
    'tile.sand.ne',
    'tile.sand.sw',
    'tile.sand.se',
  ],
  [
    'tile.water.0',
    'tile.water.1',
    'tile.pond.n',
    'tile.pond.s',
    'tile.pond.w',
    'tile.pond.e',
    'tile.lilypad.0',
    'tile.lilypad.1',
  ],
];

const VILLAGE_HOUSE_KEYS = [
  'village.house.about',
  'village.house.work',
  'village.house.ai',
  'village.house.petshop',
  'village.house.farm',
] as const;

const SIDE_FRAMES = ['left.0', 'left.1', 'right.0', 'right.1'] as const;
const MOUNT_COL_KEYS = [
  'down.0',
  'down.1',
  'down.2',
  'down.head',
  'up.0',
  'up.1',
  'up.2',
  'up.tail',
  'left.0',
  'left.1',
  'right.0',
  'right.1',
] as const;

export async function loadGameSpriteSheets(assets: AssetLoader): Promise<void> {
  const loads: Promise<void>[] = [];

  // 1. Player base chibi (96x96: 6 cols x 4 rows of 16x24)
  loads.push(
    assets.loadGridSheet(playerBaseUrl, {
      cols: 6,
      rows: 4,
      frameWidth: PLAYER.SPRITE_WIDTH,
      frameHeight: PLAYER.SPRITE_HEIGHT,
      keyForCell: (col, row) => {
        const suffix = playerCellSuffix(col, row);
        return suffix ? `player.base.${suffix}` : null;
      },
    }),
  );

  // 2. Hair variant overlay sheets (96x96 each)
  for (const [variant, url] of Object.entries(HAIR_SHEET_URLS) as [
    Exclude<HairVariant, 'none'>,
    string,
  ][]) {
    loads.push(
      assets.loadGridSheet(url, {
        cols: 6,
        rows: 4,
        frameWidth: PLAYER.SPRITE_WIDTH,
        frameHeight: PLAYER.SPRITE_HEIGHT,
        keyForCell: (col, row) => {
          const suffix = playerCellSuffix(col, row);
          return suffix ? `player.hair.${variant}.${suffix}` : null;
        },
      }),
    );
  }

  // 3. Player contact shadow + walk dust puff FX (40x8)
  loads.push(
    assets.loadSpriteSheet(playerFxUrl, [
      { key: 'player.shadow', sx: 0, sy: 0, sw: 16, sh: 8 },
      { key: 'fx.dust.0', sx: 16, sy: 0, sw: 8, sh: 8 },
      { key: 'fx.dust.1', sx: 24, sy: 0, sw: 8, sh: 8 },
      { key: 'fx.dust.2', sx: 32, sy: 0, sw: 8, sh: 8 },
    ]),
  );

  // 4. Village tileset (128x48: 8 cols x 3 rows of 16x16)
  loads.push(
    assets.loadGridSheet(villageTilesUrl, {
      cols: 8,
      rows: 3,
      frameWidth: GAME.TILE_SIZE,
      frameHeight: GAME.TILE_SIZE,
      keyForCell: (col, row) => VILLAGE_TILE_KEYS[row]?.[col] ?? null,
    }),
  );

  // 5. Five distinct village houses (360x72: 5 cols x 1 row of 72x72)
  loads.push(
    assets.loadGridSheet(villageHousesUrl, {
      cols: 5,
      rows: 1,
      frameWidth: VILLAGE.HOUSE_WIDTH,
      frameHeight: VILLAGE.HOUSE_HEIGHT,
      keyForCell: (col) => VILLAGE_HOUSE_KEYS[col] ?? null,
    }),
  );

  // 6. Village props atlas (128x64)
  loads.push(
    assets.loadSpriteSheet(villagePropsUrl, [
      { key: 'village.tree.oak', sx: 0, sy: 0, sw: 32, sh: 40 },
      { key: 'village.tree.pine', sx: 32, sy: 0, sw: 32, sh: 40 },
      { key: 'village.lamppost', sx: 64, sy: 0, sw: 16, sh: 32 },
      { key: 'village.signpost', sx: 80, sy: 0, sw: 24, sh: 24 },
      { key: 'village.bench', sx: 104, sy: 0, sw: 24, sh: 20 },
      { key: 'village.fence.h', sx: 0, sy: 40, sw: 16, sh: 16 },
      { key: 'village.fence.post', sx: 16, sy: 40, sw: 16, sh: 16 },
      { key: 'village.bush', sx: 32, sy: 40, sw: 20, sh: 16 },
      { key: 'village.rock.lg', sx: 52, sy: 40, sw: 20, sh: 16 },
      { key: 'village.rock.sm', sx: 72, sy: 40, sw: 16, sh: 12 },
    ]),
  );

  // 7. 6 Pixel Dog Pets (80x108: 4 cols x 6 rows of 20x18)
  loads.push(
    assets.loadGridSheet(petsUrl, {
      cols: 4,
      rows: PET_CATALOG.length,
      frameWidth: 20,
      frameHeight: 18,
      keyForCell: (col, row) => {
        const pet = PET_CATALOG[row];
        const frame = SIDE_FRAMES[col];
        return pet && frame ? `pet.${pet.id}.${frame}` : null;
      },
    }),
  );

  // 8. 6 Farm Mounts (336x156: 12 cols x 6 rows of 28x26)
  loads.push(
    assets.loadGridSheet(mountsUrl, {
      cols: MOUNT_COL_KEYS.length,
      rows: MOUNT_CATALOG.length,
      frameWidth: 28,
      frameHeight: 26,
      keyForCell: (col, row) => {
        const mount = MOUNT_CATALOG[row];
        const frame = MOUNT_COL_KEYS[col];
        return mount && frame ? `mount.${mount.id}.${frame}` : null;
      },
    }),
  );

  // 9. Coins, shop props & grounded companion shadows (112x24)
  loads.push(
    assets.loadSpriteSheet(companionsFxUrl, [
      { key: 'coin.0', sx: 0, sy: 0, sw: 12, sh: 12 },
      { key: 'coin.1', sx: 12, sy: 0, sw: 12, sh: 12 },
      { key: 'prop.petbed', sx: 24, sy: 0, sw: 24, sh: 18 },
      { key: 'prop.haystall', sx: 48, sy: 0, sw: 24, sh: 18 },
      { key: 'pet.shadow', sx: 72, sy: 0, sw: 16, sh: 6 },
      { key: 'mount.shadow', sx: 88, sy: 0, sw: 24, sh: 6 },
    ]),
  );

  loads.push(loadInteriorSheets(assets));

  await Promise.all(loads);
}

const INTERIOR_ROOM_KEYS = ['about', 'work', 'ai', 'petshop', 'farm'] as const;
const INTERIOR_TILE_ROWS = ['floor', 'floortop', 'wall', 'wallbase'] as const;

/** Atlas layout of interior_props.png (256x112). Documented in README "Replacing sprites". */
const INTERIOR_PROP_SLICES: readonly SpriteSheetSlice[] = [
  { key: 'prop.bookshelf', sx: 0, sy: 0, sw: 28, sh: 22 },
  { key: 'prop.desk', sx: 28, sy: 0, sw: 28, sh: 22 },
  { key: 'prop.photo', sx: 56, sy: 0, sw: 28, sh: 22 },
  { key: 'prop.plant', sx: 84, sy: 0, sw: 28, sh: 22 },
  { key: 'prop.noticeboard', sx: 112, sy: 0, sw: 28, sh: 22 },
  { key: 'prop.monitor', sx: 140, sy: 0, sw: 28, sh: 22 },
  { key: 'prop.monitor.1', sx: 168, sy: 0, sw: 28, sh: 22 },
  { key: 'prop.whiteboard', sx: 196, sy: 0, sw: 28, sh: 22 },
  { key: 'prop.notes', sx: 224, sy: 0, sw: 28, sh: 22 },
  { key: 'interior.frame', sx: 0, sy: 22, sw: 28, sh: 20 },
  { key: 'interior.thumb.0', sx: 28, sy: 22, sw: 20, sh: 12 },
  { key: 'interior.thumb.1', sx: 48, sy: 22, sw: 20, sh: 12 },
  { key: 'interior.thumb.2', sx: 68, sy: 22, sw: 20, sh: 12 },
  { key: 'interior.thumb.3', sx: 88, sy: 22, sw: 20, sh: 12 },
  { key: 'interior.doormat.about', sx: 108, sy: 22, sw: 24, sh: 10 },
  { key: 'interior.doormat.work', sx: 132, sy: 22, sw: 24, sh: 10 },
  { key: 'interior.doormat.ai', sx: 156, sy: 22, sw: 24, sh: 10 },
  { key: 'interior.doormat.petshop', sx: 180, sy: 22, sw: 24, sh: 10 },
  { key: 'interior.doormat.farm', sx: 204, sy: 22, sw: 24, sh: 10 },
  { key: 'interior.lightstrip', sx: 230, sy: 22, sw: 24, sh: 4 },
  { key: 'interior.cone', sx: 0, sy: 42, sw: 36, sh: 34 },
  { key: 'interior.rug.about', sx: 36, sy: 42, sw: 56, sh: 36 },
  { key: 'interior.bench', sx: 92, sy: 42, sw: 32, sh: 16 },
  { key: 'interior.pegboard', sx: 124, sy: 42, sw: 32, sh: 16 },
  { key: 'interior.window', sx: 156, sy: 42, sw: 24, sh: 20 },
  { key: 'interior.plantsmall', sx: 180, sy: 42, sw: 14, sh: 18 },
  { key: 'interior.crate', sx: 194, sy: 42, sw: 20, sh: 18 },
  { key: 'interior.rug.work', sx: 0, sy: 80, sw: 96, sh: 32 },
];

async function loadInteriorSheets(assets: AssetLoader): Promise<void> {
  await Promise.all([
    assets.loadGridSheet(interiorTilesUrl, {
      cols: INTERIOR_ROOM_KEYS.length,
      rows: INTERIOR_TILE_ROWS.length,
      frameWidth: GAME.TILE_SIZE,
      frameHeight: GAME.TILE_SIZE,
      keyForCell: (col, row) => {
        const room = INTERIOR_ROOM_KEYS[col];
        const kind = INTERIOR_TILE_ROWS[row];
        return room && kind ? `tile.interior.${kind}.${room}` : null;
      },
    }),
    assets.loadSpriteSheet(interiorPropsUrl, INTERIOR_PROP_SLICES),
    assets.loadSpriteSheet(uiIconsUrl, [
      { key: 'ui.icon.sound_on', sx: 0, sy: 0, sw: 16, sh: 16 },
      { key: 'ui.icon.sound_off', sx: 16, sy: 0, sw: 16, sh: 16 },
      { key: 'ui.icon.help', sx: 32, sy: 0, sw: 16, sh: 16 },
      { key: 'ui.icon.pin', sx: 48, sy: 0, sw: 16, sh: 16 },
      { key: 'ui.icon.house', sx: 64, sy: 0, sw: 16, sh: 16 },
      { key: 'ui.visitedTick', sx: 80, sy: 0, sw: 9, sh: 9 },
    ]),
    assets.loadSpriteSheet(ambientCreaturesUrl, [
      { key: 'ambient.butterfly.coral.0', sx: 0, sy: 0, sw: 12, sh: 12 },
      { key: 'ambient.butterfly.coral.1', sx: 12, sy: 0, sw: 12, sh: 12 },
      { key: 'ambient.butterfly.yellow.0', sx: 24, sy: 0, sw: 12, sh: 12 },
      { key: 'ambient.butterfly.yellow.1', sx: 36, sy: 0, sw: 12, sh: 12 },
      { key: 'ambient.butterfly.mint.0', sx: 48, sy: 0, sw: 12, sh: 12 },
      { key: 'ambient.butterfly.mint.1', sx: 60, sy: 0, sw: 12, sh: 12 },
      { key: 'ambient.bird.left.0', sx: 0, sy: 14, sw: 16, sh: 14 },
      { key: 'ambient.bird.left.1', sx: 16, sy: 14, sw: 16, sh: 14 },
      { key: 'ambient.bird.right.0', sx: 32, sy: 14, sw: 16, sh: 14 },
      { key: 'ambient.bird.right.1', sx: 48, sy: 14, sw: 16, sh: 14 },
      { key: 'ambient.duck.left.0', sx: 64, sy: 14, sw: 16, sh: 14 },
      { key: 'ambient.duck.right.0', sx: 80, sy: 14, sw: 16, sh: 14 },
      { key: 'ambient.chicken.left.0', sx: 0, sy: 30, sw: 16, sh: 16 },
      { key: 'ambient.chicken.left.1', sx: 16, sy: 30, sw: 16, sh: 16 },
      { key: 'ambient.chicken.right.0', sx: 32, sy: 30, sw: 16, sh: 16 },
      { key: 'ambient.chicken.right.1', sx: 48, sy: 30, sw: 16, sh: 16 },
      { key: 'ambient.slime.0', sx: 64, sy: 30, sw: 16, sh: 16 },
      { key: 'ambient.slime.1', sx: 80, sy: 30, sw: 16, sh: 16 },
      { key: 'ambient.cat.0', sx: 0, sy: 48, sw: 16, sh: 16 },
      { key: 'ambient.cat.1', sx: 16, sy: 48, sw: 16, sh: 16 },
      { key: 'ambient.mushroom', sx: 32, sy: 48, sw: 12, sh: 12 },
      { key: 'ambient.petal', sx: 48, sy: 48, sw: 6, sh: 6 },
      { key: 'ambient.leaf', sx: 56, sy: 48, sw: 6, sh: 6 },
    ]),
  ]);
}
