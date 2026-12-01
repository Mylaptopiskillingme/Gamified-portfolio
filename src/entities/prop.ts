/**
 * World Props & Y-Sortable Renderables.
 *
 * Houses, trees, fences, lampposts, benches, and rocks implement `YSortable`
 * so the scene sorts them together with the player by their bottom baseline (`getSortY()`).
 */

import { AssetLoader } from '../assets/assetLoader';
import { drawPixelText, measurePixelText } from '../assets/pixelFont';
import { PALETTE, VILLAGE } from '../constants';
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
  public readonly signAccentColor: string;
  public readonly signWidth: number;

  constructor(options: {
    spriteKey: string;
    x: number;
    y: number;
    sortY: number;
    solid?: Rect | null;
    signLabel?: string | null;
    signAccentColor?: string;
    signWidth?: number;
  }) {
    this.spriteKey = options.spriteKey;
    this.x = options.x;
    this.y = options.y;
    this.sortY = options.sortY;
    this.solid = options.solid ?? null;
    this.signLabel = options.signLabel ?? null;
    this.signAccentColor = options.signAccentColor ?? PALETTE.LAVENDER;
    this.signWidth = options.signWidth ?? VILLAGE.HOUSE_WIDTH;
  }

  public getSortY(): number {
    return this.sortY;
  }

  public render(ctx: CanvasRenderingContext2D, assets: AssetLoader): void {
    assets.draw(ctx, this.spriteKey, this.x, this.y);

    if (this.signLabel) {
      drawHouseSign(
        ctx,
        this.x,
        this.y,
        this.signWidth,
        this.signLabel,
        this.signAccentColor,
      );
    }
  }
}

/**
 * Draws a crisp, readable pixel sign plaque mounted above a house roof
 * with a room-accent top strip, warm bottom bevel, twin posts, and 1-bit pixel font.
 */
function drawHouseSign(
  ctx: CanvasRenderingContext2D,
  houseX: number,
  houseY: number,
  houseWidth: number,
  label: string,
  accentColor: string,
): void {
  const { width: textWidth } = measurePixelText(label, {
    font: '4x5',
    scale: 1,
    spacing: 1,
  });
  const padX = 5;
  const boxW = Math.max(44, textWidth + padX * 2);
  const boxH = 12;
  const centerX = Math.round(houseX + houseWidth / 2);
  const boxX = Math.round(centerX - boxW / 2);
  const boxY = Math.round(houseY - 8);

  // Twin mounting posts down onto the roof peak
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(centerX - 6, boxY + boxH + 1, 2, 7);
  ctx.fillRect(centerX + 4, boxY + boxH + 1, 2, 7);
  ctx.fillStyle = PALETTE.BARK;
  ctx.fillRect(centerX - 5, boxY + boxH + 1, 1, 6);
  ctx.fillRect(centerX + 5, boxY + boxH + 1, 1, 6);

  // Sign plaque (1px ink border, white face, 2px house-accent top bar, sand bevel)
  ctx.fillStyle = PALETTE.INK;
  ctx.fillRect(boxX - 1, boxY - 1, boxW + 2, boxH + 2);
  ctx.fillStyle = PALETTE.WHITE;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.fillStyle = accentColor;
  ctx.fillRect(boxX, boxY, boxW, 2);
  ctx.fillStyle = PALETTE.SAND;
  ctx.fillRect(boxX, boxY + boxH - 1, boxW, 1);

  // Crisp pixel bitmap text
  drawPixelText(ctx, label, centerX, boxY + 4, {
    color: PALETTE.INK,
    font: '4x5',
    scale: 1,
    spacing: 1,
    align: 'center',
  });
}
