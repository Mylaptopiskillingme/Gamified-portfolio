/**
 * Procedural flat-colour placeholder sprite generators for Stage 1.
 *
 * Strictly uses the 5-colour palette (INK, WHITE, LAVENDER, SAGE, SAND) and matches
 * the silhouettes & proportions of the user's reference chibi, house, and green village.
 * Each sprite is registered in AssetLoader by key so real PNG sprite sheets can replace
 * them in later stages without touching any scene or entity code.
 */

import {
  Direction,
  GAME,
  INTERIOR,
  PALETTE,
  PLAYER,
  VILLAGE,
} from '../constants';
import { AssetLoader } from './assetLoader';

function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D context for placeholder sprite');
  }
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/**
 * Generates a 16x24 white chibi blob sprite matching the reference sheet:
 * - Round white head with dark ink outline and subtle lavender underside shading
 * - Two dark dot eyes, no mouth (hidden when facing up)
 * - Small stubby body with lavender neck/shadow shading and alternating walk feet
 */
function buildPlayerSprite(dir: Direction, frame: 0 | 1 | 2): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(PLAYER.SPRITE_WIDTH, PLAYER.SPRITE_HEIGHT);
  const bobY = frame === 0 ? 0 : -1;

  // Ground shadow
  ctx.fillStyle = PALETTE.INK;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(4, 21, 8, 2);
  ctx.globalAlpha = 1;

  // --- Feet / Legs (bottom of body) ---
  const leftFootY = frame === 1 ? 19 : 20;
  const rightFootY = frame === 2 ? 19 : 20;

  // Body outline (ink)
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(4, 13 + bobY, 8, 7);
  ctx.fillRect(4, leftFootY, 3, 2);
  ctx.fillRect(9, rightFootY, 3, 2);

  // Body fill (white)
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(5, 14 + bobY, 6, 5);
  ctx.fillRect(5, leftFootY, 2, 1);
  ctx.fillRect(9, rightFootY, 2, 1);

  // Lavender body shading (neck shadow + right/back side shading like reference sheet)
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(5, 14 + bobY, 6, 1);
  if (dir === 'left') {
    ctx.fillRect(9, 15 + bobY, 2, 4);
  } else {
    ctx.fillRect(9, 15 + bobY, 2, 4);
  }

  // --- Head (round chibi silhouette) ---
  const headY = 3 + bobY;
  // Ink outline
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(4, headY, 8, 1); // top
  ctx.fillRect(3, headY + 1, 10, 8); // middle
  ctx.fillRect(4, headY + 9, 8, 1); // chin

  // White head fill
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(4, headY + 1, 8, 8);

  // Lavender head shading (subtle right/bottom edge)
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(10, headY + 2, 2, 6);
  ctx.fillRect(5, headY + 8, 6, 1);

  // --- Eyes (two ink dots, no mouth) ---
  ctx.fillStyle = PALETTE.INK;
  if (dir === 'down') {
    ctx.fillRect(5, headY + 4, 2, 2);
    ctx.fillRect(9, headY + 4, 2, 2);
  } else if (dir === 'left') {
    ctx.fillRect(4, headY + 4, 2, 2);
    ctx.fillRect(7, headY + 4, 2, 2);
  } else if (dir === 'right') {
    ctx.fillRect(7, headY + 4, 2, 2);
    ctx.fillRect(10, headY + 4, 2, 2);
  }
  // When facing 'up', show back of head (no eyes) with slightly more lavender shading
  if (dir === 'up') {
    ctx.fillStyle = PALETTE.LAVENDER;
    ctx.fillRect(4, headY + 7, 8, 2);
  }

  return canvas;
}

/** 16x16 grass tile with subtle flat-colour tuft variation. */
function buildGrassTile(variant: 0 | 1): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(0, 0, GAME.TILE_SIZE, GAME.TILE_SIZE);

  if (variant === 1) {
    // Minimal flat tuft accent in sand/white
    ctx.fillStyle = PALETTE.SAND;
    ctx.fillRect(4, 10, 2, 1);
    ctx.fillRect(11, 5, 1, 2);
  }
  return canvas;
}

/** 16x16 sand path tile with subtle flat edge speckle. */
function buildPathTile(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(0, 0, GAME.TILE_SIZE, GAME.TILE_SIZE);

  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(3, 4, 2, 1);
  ctx.fillRect(10, 12, 2, 1);
  return canvas;
}

/**
 * 64x60 3/4 top-down house placeholder matching the reference house silhouette:
 * - Peaked roof (lavender with ink outline & ridge)
 * - Upper cream/white gable + lower sand/white facade
 * - Centered front door with stone step & side window
 */
function buildHouseSprite(accentRoof: 'lavender' | 'sand' | 'white'): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(VILLAGE.HOUSE_WIDTH, VILLAGE.HOUSE_HEIGHT);
  const w = VILLAGE.HOUSE_WIDTH;
  const h = VILLAGE.HOUSE_HEIGHT;

  const roofColor =
    accentRoof === 'lavender'
      ? PALETTE.LAVENDER
      : accentRoof === 'sand'
        ? PALETTE.SAND
        : PALETTE.WHITE;

  // Ground shadow
  ctx.fillStyle = PALETTE.INK;
  ctx.globalAlpha = 0.2;
  ctx.fillRect(4, h - 4, w - 8, 4);
  ctx.globalAlpha = 1;

  // Lower wall body (y = 24..56)
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(6, 24, w - 12, 33);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(8, 26, w - 16, 29);

  // Lower trim band (sand)
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(8, 42, w - 16, 13);

  // Peaked roof polygon (y = 2..28)
  ctx.fillStyle = PALETTE.INK;
  ctx.beginPath();
  ctx.moveTo(w / 2, 1);
  ctx.lineTo(w - 2, 25);
  ctx.lineTo(w - 2, 28);
  ctx.lineTo(2, 28);
  ctx.lineTo(2, 25);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = roofColor;
  ctx.beginPath();
  ctx.moveTo(w / 2, 4);
  ctx.lineTo(w - 5, 25);
  ctx.lineTo(5, 25);
  ctx.closePath();
  ctx.fill();

  // Roof ridge bar
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(w / 2 - 2, 4, 4, 10);

  // Chimney
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(w - 19, 5, 8, 12);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(w - 17, 7, 4, 8);

  // Upper gable window
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(w / 2 - 5, 29, 10, 8);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(w / 2 - 3, 31, 6, 4);

  // Front door (centered-left, matching reference)
  const doorX = 16;
  const doorY = 41;
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(doorX, doorY, 14, 16);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(doorX + 2, doorY + 2, 10, 13);
  // Door knob
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(doorX + 9, doorY + 8, 2, 2);

  // Front stone step
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(doorX - 1, 56, 16, 3);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(doorX + 1, 57, 12, 1);

  // Side window (right of door)
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(38, 43, 12, 10);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(40, 45, 8, 6);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(40, 45, 8, 2);

  return canvas;
}

/** 24x32 flat-colour pixel tree (canopy + ink outline + sand/ink trunk). */
function buildTreeSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(VILLAGE.TREE_WIDTH, VILLAGE.TREE_HEIGHT);

  // Shadow
  ctx.fillStyle = PALETTE.INK;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(4, 28, 16, 3);
  ctx.globalAlpha = 1;

  // Trunk
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(8, 20, 8, 10);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(10, 21, 4, 8);

  // Canopy (layered rounded blocks)
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(5, 2, 14, 20);
  ctx.fillRect(2, 6, 20, 14);

  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(6, 4, 12, 16);
  ctx.fillRect(4, 7, 16, 11);

  // Flat highlight on top of canopy
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(7, 5, 6, 2);
  ctx.fillRect(6, 7, 3, 2);

  return canvas;
}

/** 16x12 flat-colour fence segment. */
function buildFenceSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(VILLAGE.FENCE_WIDTH, VILLAGE.FENCE_HEIGHT);

  // Rails & posts outline
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 3, 16, 3);
  ctx.fillRect(0, 7, 16, 3);
  ctx.fillRect(2, 1, 4, 11);
  ctx.fillRect(10, 1, 4, 11);

  // Fill (sand/white)
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(0, 4, 16, 1);
  ctx.fillRect(0, 8, 16, 1);
  ctx.fillRect(3, 2, 2, 9);
  ctx.fillRect(11, 2, 2, 9);

  return canvas;
}

/** 16x16 interior floor tile. */
function buildInteriorFloorTile(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(0, 0, GAME.TILE_SIZE, GAME.TILE_SIZE);
  // Subtle plank line
  ctx.fillStyle = PALETTE.WHITE;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(0, 7, GAME.TILE_SIZE, 1);
  ctx.fillRect(0, 15, GAME.TILE_SIZE, 1);
  ctx.globalAlpha = 1;
  return canvas;
}

/** 16x16 interior wall tile. */
function buildInteriorWallTile(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(0, 0, GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, GAME.TILE_SIZE - 2, GAME.TILE_SIZE, 2);
  return canvas;
}

/** 24x10 exit door mat sprite. */
function buildDoorMatSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.MAT_WIDTH, INTERIOR.MAT_HEIGHT);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 0, INTERIOR.MAT_WIDTH, INTERIOR.MAT_HEIGHT);
  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(1, 1, INTERIOR.MAT_WIDTH - 2, INTERIOR.MAT_HEIGHT - 2);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(4, 3, INTERIOR.MAT_WIDTH - 8, 1);
  ctx.fillRect(4, 6, INTERIOR.MAT_WIDTH - 8, 1);
  return canvas;
}

/** 26x20 framed picture placeholder for the My Work gallery wall. */
function buildProjectFrameSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.FRAME_WIDTH, INTERIOR.FRAME_HEIGHT);
  const w = INTERIOR.FRAME_WIDTH;
  const h = INTERIOR.FRAME_HEIGHT;

  // Frame border
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 0, w, h);
  // Matte
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(2, 2, w - 4, h - 4);
  // Abstract mini-artwork inside frame (sage + lavender blocks)
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(4, 4, w - 8, 6);
  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(4, 10, w - 8, 6);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(7, 6, 4, 4);

  return canvas;
}

/** Register every Stage 1 placeholder sprite under its canonical key. */
export function registerPlaceholderSprites(assets: AssetLoader): void {
  const directions: readonly Direction[] = ['down', 'up', 'left', 'right'];
  const frames: readonly (0 | 1 | 2)[] = [0, 1, 2];

  for (const dir of directions) {
    for (const frame of frames) {
      assets.register(`player.${dir}.${frame}`, buildPlayerSprite(dir, frame));
    }
  }

  assets.register('tile.grass.0', buildGrassTile(0));
  assets.register('tile.grass.1', buildGrassTile(1));
  assets.register('tile.path', buildPathTile());
  assets.register('tile.interior.floor', buildInteriorFloorTile());
  assets.register('tile.interior.wall', buildInteriorWallTile());

  assets.register('village.house.about', buildHouseSprite('lavender'));
  assets.register('village.house.work', buildHouseSprite('sand'));
  assets.register('village.house.ai', buildHouseSprite('white'));
  assets.register('village.tree', buildTreeSprite());
  assets.register('village.fence', buildFenceSprite());

  assets.register('interior.doormat', buildDoorMatSprite());
  assets.register('interior.frame', buildProjectFrameSprite());
}
