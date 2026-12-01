/**
 * World Props & Y-Sortable Renderables.
 *
 * Houses, trees, fences, and signs implement `YSortable` so the scene can sort
 * them together with the player by their bottom baseline (`getSortY()`).
 */

import { AssetLoader } from '../assets/assetLoader';
import { PALETTE } from '../constants';
import { Rect } from '../systems/collision';

export interface YSortable {
  getSortY(): number;
  render(ctx: CanvasRenderingContext2D, assets: AssetLoader): void;
}

export class StaticProp implements YSortable {
  public readonly spriteKey: string;
  public readonly x: number;
  public readonly y: number;
  public readonly sortY: number;
  public readonly solid: Rect | null;
  public readonly signLabel: string | null;

  constructor(options: {
    spriteKey: string;
    x: number;
    y: number;
    sortY: number;
    solid?: Rect | null;
    signLabel?: string | null;
  }) {
    this.spriteKey = options.spriteKey;
    this.x = options.x;
    this.y = options.y;
    this.sortY = options.sortY;
    this.solid = options.solid ?? null;
    this.signLabel = options.signLabel ?? null;
  }

  public getSortY(): number {
    return this.sortY;
  }

  public render(ctx: CanvasRenderingContext2D, assets: AssetLoader): void {
    assets.draw(ctx, this.spriteKey, this.x, this.y);

    if (this.signLabel) {
      drawHouseSign(ctx, this.x, this.y, this.signLabel);
    }
  }
}

/**
 * Draws a crisp, readable pixel sign plaque mounted on the front roof/eave of a house
 * using strictly the Stage 1 palette (ink border, white fill, ink uppercase label).
 */
function drawHouseSign(
  ctx: CanvasRenderingContext2D,
  houseX: number,
  houseY: number,
  label: string,
): void {
  ctx.save();
  ctx.font = 'bold 6px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const textWidth = Math.ceil(ctx.measureText(label).width);
  const padX = 4;
  const boxW = Math.max(38, textWidth + padX * 2);
  const boxH = 11;
  const centerX = Math.round(houseX + 32);
  const boxX = Math.round(centerX - boxW / 2);
  const boxY = Math.round(houseY - 6);

  // Sign plaque
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(boxX - 1, boxY - 1, boxW + 2, boxH + 2);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(boxX, boxY, boxW, boxH);

  // Small pointer triangle toward roof
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(centerX - 1, boxY + boxH + 1, 2, 2);

  // Label text
  ctx.fillStyle = PALETTE.INK;
  ctx.fillText(label, centerX, boxY + boxH / 2 + 0.5);
  ctx.restore();
}
