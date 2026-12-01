/**
 * Procedural flat-colour placeholder sprite generators (Stages 1 & 2).
 *
 * Uses the base 5-colour palette plus the 3 room accents (CORAL, INDIGO, MINT).
 * Every sprite is registered in AssetLoader by key so real PNG sprite sheets can
 * replace them in Stage 3 without touching any scene or entity code.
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

/** 16x24 white chibi blob sprite (4 directions × 3 frames). */
function buildPlayerSprite(dir: Direction, frame: 0 | 1 | 2): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(PLAYER.SPRITE_WIDTH, PLAYER.SPRITE_HEIGHT);
  const bobY = frame === 0 ? 0 : -1;

  ctx.fillStyle = PALETTE.INK;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(4, 21, 8, 2);
  ctx.globalAlpha = 1;

  const leftFootY = frame === 1 ? 19 : 20;
  const rightFootY = frame === 2 ? 19 : 20;

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(4, 13 + bobY, 8, 7);
  ctx.fillRect(4, leftFootY, 3, 2);
  ctx.fillRect(9, rightFootY, 3, 2);

  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(5, 14 + bobY, 6, 5);
  ctx.fillRect(5, leftFootY, 2, 1);
  ctx.fillRect(9, rightFootY, 2, 1);

  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(5, 14 + bobY, 6, 1);
  ctx.fillRect(9, 15 + bobY, 2, 4);

  const headY = 3 + bobY;
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(4, headY, 8, 1);
  ctx.fillRect(3, headY + 1, 10, 8);
  ctx.fillRect(4, headY + 9, 8, 1);

  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(4, headY + 1, 8, 8);

  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(10, headY + 2, 2, 6);
  ctx.fillRect(5, headY + 8, 6, 1);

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
  if (dir === 'up') {
    ctx.fillStyle = PALETTE.LAVENDER;
    ctx.fillRect(4, headY + 7, 8, 2);
  }

  return canvas;
}

function buildGrassTile(variant: 0 | 1): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(0, 0, GAME.TILE_SIZE, GAME.TILE_SIZE);
  if (variant === 1) {
    ctx.fillStyle = PALETTE.SAND;
    ctx.fillRect(4, 10, 2, 1);
    ctx.fillRect(11, 5, 1, 2);
  }
  return canvas;
}

function buildPathTile(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(0, 0, GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(3, 4, 2, 1);
  ctx.fillRect(10, 12, 2, 1);
  return canvas;
}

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

  ctx.fillStyle = PALETTE.INK;
  ctx.globalAlpha = 0.2;
  ctx.fillRect(4, h - 4, w - 8, 4);
  ctx.globalAlpha = 1;

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(6, 24, w - 12, 33);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(8, 26, w - 16, 29);

  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(8, 42, w - 16, 13);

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

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(w / 2 - 2, 4, 4, 10);

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(w - 19, 5, 8, 12);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(w - 17, 7, 4, 8);

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(w / 2 - 5, 29, 10, 8);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(w / 2 - 3, 31, 6, 4);

  const doorX = 16;
  const doorY = 41;
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(doorX, doorY, 14, 16);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(doorX + 2, doorY + 2, 10, 13);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(doorX + 9, doorY + 8, 2, 2);

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(doorX - 1, 56, 16, 3);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(doorX + 1, 57, 12, 1);

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(38, 43, 12, 10);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(40, 45, 8, 6);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(40, 45, 8, 2);

  return canvas;
}

function buildTreeSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(VILLAGE.TREE_WIDTH, VILLAGE.TREE_HEIGHT);

  ctx.fillStyle = PALETTE.INK;
  ctx.globalAlpha = 0.22;
  ctx.fillRect(4, 28, 16, 3);
  ctx.globalAlpha = 1;

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(8, 20, 8, 10);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(10, 21, 4, 8);

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(5, 2, 14, 20);
  ctx.fillRect(2, 6, 20, 14);

  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(6, 4, 12, 16);
  ctx.fillRect(4, 7, 16, 11);

  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(7, 5, 6, 2);
  ctx.fillRect(6, 7, 3, 2);

  return canvas;
}

function buildFenceSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(VILLAGE.FENCE_WIDTH, VILLAGE.FENCE_HEIGHT);

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 3, 16, 3);
  ctx.fillRect(0, 7, 16, 3);
  ctx.fillRect(2, 1, 4, 11);
  ctx.fillRect(10, 1, 4, 11);

  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(0, 4, 16, 1);
  ctx.fillRect(0, 8, 16, 1);
  ctx.fillRect(3, 2, 2, 9);
  ctx.fillRect(11, 2, 2, 9);

  return canvas;
}

/* --- Interior Room Tiles & Accents --- */

function buildInteriorFloorTile(tint: string): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.globalAlpha = 0.28;
  ctx.fillRect(0, 7, GAME.TILE_SIZE, 1);
  ctx.fillRect(0, 15, GAME.TILE_SIZE, 1);
  ctx.globalAlpha = 1;
  return canvas;
}

function buildInteriorWallTile(accent: string): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(GAME.TILE_SIZE, GAME.TILE_SIZE);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(0, 0, GAME.TILE_SIZE, GAME.TILE_SIZE);
  // Subtle room-accent wainscot stripe
  ctx.fillStyle = accent;
  ctx.fillRect(0, GAME.TILE_SIZE - 4, GAME.TILE_SIZE, 2);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, GAME.TILE_SIZE - 2, GAME.TILE_SIZE, 2);
  return canvas;
}

function buildDoorMatSprite(accent: string): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.MAT_WIDTH, INTERIOR.MAT_HEIGHT);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 0, INTERIOR.MAT_WIDTH, INTERIOR.MAT_HEIGHT);
  ctx.fillStyle = accent;
  ctx.fillRect(1, 1, INTERIOR.MAT_WIDTH - 2, INTERIOR.MAT_HEIGHT - 2);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(4, 3, INTERIOR.MAT_WIDTH - 8, 1);
  ctx.fillRect(4, 6, INTERIOR.MAT_WIDTH - 8, 1);
  return canvas;
}

/* --- My Work Gallery Sprites (Indigo Accent) --- */

function buildProjectFrameSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.FRAME_WIDTH, INTERIOR.FRAME_HEIGHT);
  const w = INTERIOR.FRAME_WIDTH;
  const h = INTERIOR.FRAME_HEIGHT;

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(2, 2, w - 4, h - 4);
  ctx.fillStyle = PALETTE.INDIGO;
  ctx.fillRect(4, 4, w - 8, 6);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(4, 10, w - 8, 6);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(7, 6, 5, 4);

  return canvas;
}

function buildGalleryLightStripSprite(): HTMLCanvasElement {
  const w = INTERIOR.FRAME_WIDTH - 4;
  const h = 4;
  const { canvas, ctx } = createCanvas(w, h);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(2, 1, w - 4, 2);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(4, 1, w - 8, 1);
  return canvas;
}

/* --- About Me Room Props (Coral Accent #E8735A) --- */

function buildBookshelfSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.PROP_WIDTH, INTERIOR.PROP_HEIGHT);
  const w = INTERIOR.PROP_WIDTH;
  const h = INTERIOR.PROP_HEIGHT;

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(2, 2, w - 4, h - 4);

  // Two shelves with colourful flat books
  const shelfYs = [4, 12];
  const bookColors = [PALETTE.CORAL, PALETTE.LAVENDER, PALETTE.SAGE, PALETTE.WHITE];
  for (const sy of shelfYs) {
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(2, sy + 6, w - 4, 2);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = bookColors[(i + sy) % bookColors.length];
      ctx.fillRect(3 + i * 3.5, sy, 3, 6);
    }
  }
  return canvas;
}

function buildDeskSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.PROP_WIDTH, INTERIOR.PROP_HEIGHT);
  const w = INTERIOR.PROP_WIDTH;

  // Desk top & legs
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 4, w, 12);
  ctx.fillRect(2, 15, 4, 7);
  ctx.fillRect(w - 6, 15, 4, 7);

  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(2, 6, w - 4, 8);
  ctx.fillStyle = PALETTE.CORAL;
  ctx.fillRect(2, 12, w - 4, 2);

  // Sketchpad & stylus on desk
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(6, 7, 10, 5);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(7, 8, 8, 3);
  ctx.fillStyle = PALETTE.CORAL;
  ctx.fillRect(19, 8, 5, 2);
  return canvas;
}

function buildFramedPhotoSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.PROP_WIDTH, INTERIOR.PROP_HEIGHT);
  const w = INTERIOR.PROP_WIDTH;
  const h = INTERIOR.PROP_HEIGHT;

  // Easel / framed portrait
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(3, 1, w - 6, h - 3);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(5, 3, w - 10, h - 7);
  ctx.fillStyle = PALETTE.CORAL;
  ctx.fillRect(7, 5, w - 14, h - 11);
  // Little white chibi silhouette inside photo
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(11, 7, 6, 5);
  ctx.fillRect(12, 12, 4, 3);
  return canvas;
}

function buildPlantSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.PROP_WIDTH, INTERIOR.PROP_HEIGHT);

  // Terracotta pot (coral)
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(8, 13, 12, 9);
  ctx.fillStyle = PALETTE.CORAL;
  ctx.fillRect(10, 15, 8, 5);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(10, 14, 8, 1);

  // Flat sage leaves
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(7, 3, 14, 11);
  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(9, 5, 10, 8);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(10, 6, 3, 2);
  return canvas;
}

function buildNoticeboardSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.PROP_WIDTH, INTERIOR.PROP_HEIGHT);
  const w = INTERIOR.PROP_WIDTH;
  const h = INTERIOR.PROP_HEIGHT;

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 1, w, h - 3);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(2, 3, w - 4, h - 7);

  // Pinned notes with coral pushpins
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(4, 5, 8, 7);
  ctx.fillRect(15, 6, 9, 8);
  ctx.fillStyle = PALETTE.CORAL;
  ctx.fillRect(7, 5, 2, 2);
  ctx.fillRect(19, 6, 2, 2);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(5, 8, 5, 1);
  ctx.fillRect(16, 9, 6, 1);
  return canvas;
}

/* --- How I Use AI Workshop Props (Mint Accent #3FC1A5) --- */

function buildMonitorWorkbenchSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.PROP_WIDTH, INTERIOR.PROP_HEIGHT);
  const w = INTERIOR.PROP_WIDTH;

  // Workbench base
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 12, w, 10);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(2, 14, w - 4, 6);

  // Monitor
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(4, 1, w - 8, 12);
  ctx.fillStyle = PALETTE.MINT;
  ctx.fillRect(6, 3, w - 12, 8);
  // Code / prompt lines on screen
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(8, 5, 9, 1);
  ctx.fillRect(8, 7, 12, 1);
  ctx.fillRect(8, 9, 6, 1);
  return canvas;
}

function buildWhiteboardSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.PROP_WIDTH, INTERIOR.PROP_HEIGHT);
  const w = INTERIOR.PROP_WIDTH;
  const h = INTERIOR.PROP_HEIGHT;

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(1, 1, w - 2, h - 5);
  ctx.fillRect(4, h - 4, 3, 4);
  ctx.fillRect(w - 7, h - 4, 3, 4);

  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(3, 3, w - 6, h - 9);

  // Flowchart boxes in mint & ink
  ctx.fillStyle = PALETTE.MINT;
  ctx.fillRect(5, 5, 6, 4);
  ctx.fillRect(16, 8, 7, 4);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(11, 7, 5, 1);
  return canvas;
}

function buildPinnedNotesSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(INTERIOR.PROP_WIDTH, INTERIOR.PROP_HEIGHT);
  const w = INTERIOR.PROP_WIDTH;
  const h = INTERIOR.PROP_HEIGHT;

  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(1, 2, w - 2, h - 4);
  ctx.fillStyle = PALETTE.LAVENDER;
  ctx.fillRect(3, 4, w - 6, h - 8);

  // Three sticky notes (mint, white, sand)
  ctx.fillStyle = PALETTE.MINT;
  ctx.fillRect(5, 6, 6, 6);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(12, 6, 6, 6);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(19, 6, 5, 6);
  return canvas;
}

/** 9x9 crisp visited checkmark badge rendered on inspected props. */
function buildVisitedTickSprite(): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(9, 9);
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 0, 9, 9);
  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(1, 1, 7, 7);
  // White pixel checkmark
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(2, 4, 1, 2);
  ctx.fillRect(3, 5, 1, 2);
  ctx.fillRect(4, 4, 1, 2);
  ctx.fillRect(5, 3, 1, 2);
  ctx.fillRect(6, 2, 1, 2);
  return canvas;
}

/** Register every placeholder sprite under its canonical key. */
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

  assets.register('tile.interior.floor.about', buildInteriorFloorTile(PALETTE.SAND));
  assets.register('tile.interior.floor.work', buildInteriorFloorTile('#EFECE4'));
  assets.register('tile.interior.floor.ai', buildInteriorFloorTile('#E4EFEA'));

  assets.register('tile.interior.wall.about', buildInteriorWallTile(PALETTE.CORAL));
  assets.register('tile.interior.wall.work', buildInteriorWallTile(PALETTE.INDIGO));
  assets.register('tile.interior.wall.ai', buildInteriorWallTile(PALETTE.MINT));

  assets.register('interior.doormat.about', buildDoorMatSprite(PALETTE.CORAL));
  assets.register('interior.doormat.work', buildDoorMatSprite(PALETTE.INDIGO));
  assets.register('interior.doormat.ai', buildDoorMatSprite(PALETTE.MINT));

  assets.register('village.house.about', buildHouseSprite('lavender'));
  assets.register('village.house.work', buildHouseSprite('sand'));
  assets.register('village.house.ai', buildHouseSprite('white'));
  assets.register('village.tree', buildTreeSprite());
  assets.register('village.fence', buildFenceSprite());

  assets.register('interior.frame', buildProjectFrameSprite());
  assets.register('interior.lightstrip', buildGalleryLightStripSprite());

  // About Me props
  assets.register('prop.bookshelf', buildBookshelfSprite());
  assets.register('prop.desk', buildDeskSprite());
  assets.register('prop.photo', buildFramedPhotoSprite());
  assets.register('prop.plant', buildPlantSprite());
  assets.register('prop.noticeboard', buildNoticeboardSprite());

  // How I Use AI props
  assets.register('prop.monitor', buildMonitorWorkbenchSprite());
  assets.register('prop.whiteboard', buildWhiteboardSprite());
  assets.register('prop.notes', buildPinnedNotesSprite());

  assets.register('ui.visitedTick', buildVisitedTickSprite());
}
