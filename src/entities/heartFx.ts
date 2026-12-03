/**
 * Crisp Pixel-Art Floating Heart Particles (Art Bible palette only).
 *
 * Used when the player pets their following dog or the village llama.
 */

import { PALETTE } from '../constants';

interface HeartParticle {
  x: number;
  y: number;
  readonly driftX: number;
  readonly speedY: number;
  age: number;
  readonly lifetime: number;
}

const HEART_GRID: readonly string[] = [
  '.ii.ii.',
  'iwwirri',
  'irrrrri',
  '.irrri.',
  '..iri..',
  '...i...',
];

const HEART_COLORS: Record<string, string> = {
  i: PALETTE.INK,
  r: PALETTE.HAIR_RED,
  w: PALETTE.CORAL_LIGHT,
};

export class HeartFx {
  private readonly hearts: HeartParticle[] = [];

  public spawnBurst(cx: number, topY: number): void {
    const seeds: readonly [number, number, number][] = [
      [-5, -4, 0.85],
      [0, 0, 0.95],
      [5, -3, 0.85],
    ];
    for (const [ox, drift, life] of seeds) {
      this.hearts.push({
        x: cx + ox,
        y: topY,
        driftX: drift,
        speedY: 16,
        age: 0,
        lifetime: life,
      });
    }
  }

  public update(dt: number): void {
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      const h = this.hearts[i];
      h.age += dt;
      h.y -= h.speedY * dt;
      h.x += h.driftX * dt;
      if (h.age >= h.lifetime) {
        this.hearts.splice(i, 1);
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    for (const h of this.hearts) {
      const bx = Math.round(h.x - 3);
      const by = Math.round(h.y - 3);
      for (let gy = 0; gy < HEART_GRID.length; gy++) {
        const row = HEART_GRID[gy];
        for (let gx = 0; gx < row.length; gx++) {
          const ch = row[gx];
          if (ch === '.') continue;
          ctx.fillStyle = HEART_COLORS[ch];
          ctx.fillRect(bx + gx, by + gy, 1, 1);
        }
      }
    }
  }
}
