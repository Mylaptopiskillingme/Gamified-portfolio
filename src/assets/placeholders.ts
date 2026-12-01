/**
 * Small procedural UI sprites that don't live in a PNG sheet yet (Sub-Phase D will move them).
 * All interior art now loads from `interior_tiles.png` and `interior_props.png`.
 */

import { PALETTE } from '../constants';
import { AssetLoader } from './assetLoader';

function buildVisitedTickSprite(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 9;
  canvas.height = 9;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D context for tick sprite');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(0, 0, 9, 9);
  ctx.fillStyle = PALETTE.SAGE;
  ctx.fillRect(1, 1, 7, 7);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(2, 4, 1, 2);
  ctx.fillRect(3, 5, 1, 2);
  ctx.fillRect(4, 4, 1, 2);
  ctx.fillRect(5, 3, 1, 2);
  ctx.fillRect(6, 2, 1, 2);
  return canvas;
}

export function registerPlaceholderSprites(assets: AssetLoader): void {
  assets.register('ui.visitedTick', buildVisitedTickSprite());
}
