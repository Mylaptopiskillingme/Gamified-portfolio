/**
 * Stage 4 Sub-Phase A: Ambient Village Life & Environmental Motion.
 *
 * - 4 wandering chickens (idle / walk / pause; scatter gently when player is near)
 * - 1 wandering village llama (idle / walk / pause; turns to look at player when near)
 * - 1 bouncing green slime (idle / hop; hops gently toward player when near, stopping politely)
 * - 1 pond duck gliding in the south-center pond + 4 butterflies + 3 static spotted mushrooms
 * - Environmental motion: pixel-dithered drifting cloud shadows + drifting petals & leaves
 *
 * All ground creatures respect `solids`, `bounds`, and house door keep-clear zones,
 * are Y-sorted with the player/props, and skip AI updates when off-screen.
 */

import { AssetLoader } from '../assets/assetLoader';
import { PALETTE, VILLAGE } from '../constants';
import { moveWithCollision, Rect, WorldBounds } from '../systems/collision';
import { YSortable } from './prop';

type ButterflyColor = 'coral' | 'yellow' | 'mint';

interface Butterfly {
  readonly color: ButterflyColor;
  readonly homeX: number;
  readonly homeY: number;
  readonly radiusX: number;
  readonly radiusY: number;
  readonly speed: number;
  phase: number;
  x: number;
  y: number;
}

interface Chicken {
  readonly homeX: number;
  readonly homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 'left' | 'right';
  state: 'idle' | 'walk' | 'scatter';
  timer: number;
  walkPhase: number;
}

interface VillageLlama {
  readonly homeX: number;
  readonly homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 'left' | 'right' | 'down';
  state: 'idle' | 'walk' | 'look';
  timer: number;
  walkPhase: number;
}

interface GreenSlime {
  readonly homeX: number;
  readonly homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hopTimer: number;
  hopDuration: number;
  cooldown: number;
  hopZ: number;
}

interface PondDuck {
  readonly minX: number;
  readonly maxX: number;
  readonly baseY: number;
  x: number;
  y: number;
  vx: number;
  bobPhase: number;
}

interface CloudShadow {
  x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly speed: number;
}

interface DriftParticle {
  readonly spriteKey: 'ambient.petal' | 'ambient.leaf';
  x: number;
  y: number;
  readonly vx: number;
  readonly vy: number;
  phase: number;
}

export interface CameraViewRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const WORLD_W = VILLAGE.COLS * 16;
const WORLD_H = VILLAGE.ROWS * 16;

// Door keep-clear zones so wandering critters never block house entrances
const DOOR_KEEP_CLEAR: readonly Rect[] = [
  { x: 56, y: 112, w: 36, h: 28 },   // About Me
  { x: 232, y: 96, w: 36, h: 28 },   // My Work
  { x: 408, y: 112, w: 36, h: 28 },  // How I Use AI
  { x: 72, y: 272, w: 36, h: 28 },   // Pet Shop
  { x: 392, y: 272, w: 36, h: 28 },  // The Farm
];

function isOnScreen(
  x: number,
  y: number,
  view: CameraViewRect,
  margin = 44,
): boolean {
  return (
    x >= view.x - margin &&
    x <= view.x + view.w + margin &&
    y >= view.y - margin &&
    y <= view.y + view.h + margin
  );
}

export class AmbientCreatures {
  private readonly chickens: Chicken[] = [];
  private readonly llama: VillageLlama;
  private readonly slime: GreenSlime;
  private readonly butterflies: Butterfly[] = [];
  private readonly duck: PondDuck;
  private readonly mushrooms: readonly { x: number; y: number }[];
  private readonly clouds: CloudShadow[] = [];
  private readonly particles: DriftParticle[] = [];
  private rngState = 1337;

  constructor() {
    // 4 Wandering Chickens spread across village lawns
    const chickenSeeds: readonly [number, number][] = [
      [188, 162],
      [318, 158],
      [206, 240],
      [332, 232],
    ];
    chickenSeeds.forEach(([hx, hy], idx) => {
      this.chickens.push({
        homeX: hx,
        homeY: hy,
        x: hx,
        y: hy,
        vx: 0,
        vy: 0,
        facing: idx % 2 === 0 ? 'right' : 'left',
        state: 'idle',
        timer: 1.0 + idx * 0.65,
        walkPhase: idx * 0.8,
      });
    });

    // 1 Wandering Village Llama in the sunny north-east lawn
    this.llama = {
      homeX: 312,
      homeY: 132,
      x: 312,
      y: 132,
      vx: 0,
      vy: 0,
      facing: 'left',
      state: 'idle',
      timer: 1.8,
      walkPhase: 0,
    };

    // 1 Bouncing Green Slime on the cozy south-west grass near the plaza & pond
    this.slime = {
      homeX: 196,
      homeY: 222,
      x: 196,
      y: 222,
      vx: 0,
      vy: 0,
      hopTimer: 0,
      hopDuration: 0.42,
      cooldown: 1.1,
      hopZ: 0,
    };

    // 4 Butterflies drifting near flowers
    const butterflySeeds: readonly [ButterflyColor, number, number, number, number, number][] = [
      ['coral', 214, 148, 18, 10, 0.9],
      ['yellow', 304, 146, 16, 12, 1.05],
      ['mint', 124, 156, 20, 10, 0.85],
      ['coral', 330, 246, 16, 10, 0.95],
    ];
    butterflySeeds.forEach(([color, hx, hy, rx, ry, speed], idx) => {
      this.butterflies.push({
        color,
        homeX: hx,
        homeY: hy,
        radiusX: rx,
        radiusY: ry,
        speed,
        phase: idx * 1.4,
        x: hx,
        y: hy,
      });
    });

    // Pond duck gliding inside south-center pond
    this.duck = {
      minX: 242,
      maxX: 274,
      baseY: 266,
      x: 252,
      y: 266,
      vx: 9,
      bobPhase: 0,
    };

    // 3 Static decorative spotted mushrooms near trees & rocks
    this.mushrooms = [
      { x: 184, y: 122 },
      { x: 354, y: 126 },
      { x: 204, y: 278 },
    ];

    // 3 Slow pixel-dithered cloud shadows drifting across the village
    this.clouds.push(
      { x: 60, y: 135, rx: 34, ry: 14, speed: 6.5 },
      { x: 260, y: 215, rx: 42, ry: 16, speed: 5.2 },
      { x: 430, y: 165, rx: 30, ry: 12, speed: 7.4 },
    );

    // 8 Capped drifting petals & leaves
    for (let i = 0; i < 8; i++) {
      this.particles.push({
        spriteKey: i % 2 === 0 ? 'ambient.petal' : 'ambient.leaf',
        x: (i * 73) % WORLD_W,
        y: (i * 53) % WORLD_H,
        vx: 7 + (i % 3) * 2.5,
        vy: 3.5 + (i % 2) * 1.8,
        phase: i * 1.1,
      });
    }
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    view: CameraViewRect,
    solids: readonly Rect[],
    bounds: WorldBounds,
    sfx?: {
      readonly onChickenScatter?: () => void;
      readonly onSlimeHop?: () => void;
    },
  ): void {
    const allSolids = [...solids, ...DOOR_KEEP_CLEAR];

    // 1. Chickens (wander + gentle scatter when player approaches; skip off-screen)
    for (const c of this.chickens) {
      if (!isOnScreen(c.x, c.y, view)) continue;

      const dx = c.x + 8 - playerX;
      const dy = c.y + 12 - playerY;
      const distSq = dx * dx + dy * dy;

      if (c.state !== 'scatter' && distSq < 32 * 32) {
        const dist = Math.max(1, Math.sqrt(distSq));
        c.state = 'scatter';
        c.timer = 0.55;
        c.vx = (dx / dist) * 34;
        c.vy = (dy / dist) * 26;
        c.facing = c.vx >= 0 ? 'right' : 'left';
        sfx?.onChickenScatter?.();
      }

      c.timer -= dt;
      if (c.state === 'walk' || c.state === 'scatter') {
        const box: Rect = { x: c.x + 3, y: c.y + 8, w: 10, h: 6 };
        const res = moveWithCollision(box, c.vx * dt, c.vy * dt, allSolids, bounds);
        c.x = res.x - 3;
        c.y = res.y - 8;
        c.walkPhase += dt * (c.state === 'scatter' ? 10 : 6);
        if (c.timer <= 0 || res.hitX || res.hitY) {
          c.state = 'idle';
          c.vx = 0;
          c.vy = 0;
          c.timer = 1.2 + this.nextRand() * 2.0;
        }
      } else if (c.timer <= 0) {
        const toHomeX = c.homeX - c.x;
        const toHomeY = c.homeY - c.y;
        const homeDist = Math.hypot(toHomeX, toHomeY);
        let angle = this.nextRand() * Math.PI * 2;
        if (homeDist > 38) {
          angle = Math.atan2(toHomeY, toHomeX) + (this.nextRand() - 0.5) * 0.7;
        }
        const speed = 16;
        c.vx = Math.cos(angle) * speed;
        c.vy = Math.sin(angle) * speed;
        c.facing = c.vx >= 0 ? 'right' : 'left';
        c.state = 'walk';
        c.timer = 0.8 + this.nextRand() * 1.1;
      }
    }

    // 2. Village Llama (wander + turns to look at player when nearby; skip off-screen)
    if (isOnScreen(this.llama.x + 14, this.llama.y + 18, view)) {
      const l = this.llama;
      const dx = playerX - (l.x + 14);
      const dy = playerY - (l.y + 20);
      const distSq = dx * dx + dy * dy;

      if (distSq < 54 * 54) {
        l.state = 'look';
        l.vx = 0;
        l.vy = 0;
        if (dy > 14 && Math.abs(dx) < 22) {
          l.facing = 'down';
        } else {
          l.facing = dx >= 0 ? 'right' : 'left';
        }
      } else {
        if (l.state === 'look') {
          l.state = 'idle';
          l.timer = 1.1;
        }
        l.timer -= dt;
        if (l.state === 'walk') {
          const box: Rect = { x: l.x + 6, y: l.y + 16, w: 16, h: 8 };
          const res = moveWithCollision(box, l.vx * dt, l.vy * dt, allSolids, bounds);
          l.x = res.x - 6;
          l.y = res.y - 16;
          l.walkPhase += dt * 4.5;
          if (l.timer <= 0 || res.hitX || res.hitY) {
            l.state = 'idle';
            l.vx = 0;
            l.vy = 0;
            l.timer = 1.8 + this.nextRand() * 2.2;
          }
        } else if (l.timer <= 0) {
          const hx = l.homeX - l.x;
          const hy = l.homeY - l.y;
          let angle = this.nextRand() * Math.PI * 2;
          if (Math.hypot(hx, hy) > 36) {
            angle = Math.atan2(hy, hx) + (this.nextRand() - 0.5) * 0.6;
          }
          l.vx = Math.cos(angle) * 14;
          l.vy = Math.sin(angle) * 12;
          l.facing = l.vx >= 0 ? 'right' : 'left';
          l.state = 'walk';
          l.timer = 1.0 + this.nextRand() * 1.2;
        }
      }
    }

    // 3. Green Slime (bounces around; hops gently toward player when near, stops politely at 26px)
    if (isOnScreen(this.slime.x + 8, this.slime.y + 10, view)) {
      const sl = this.slime;
      if (sl.hopTimer > 0) {
        sl.hopTimer = Math.max(0, sl.hopTimer - dt);
        const progress = 1 - sl.hopTimer / sl.hopDuration;
        sl.hopZ = Math.sin(progress * Math.PI) * 5;

        const box: Rect = { x: sl.x + 3, y: sl.y + 8, w: 10, h: 6 };
        const res = moveWithCollision(box, sl.vx * dt, sl.vy * dt, allSolids, bounds);
        sl.x = res.x - 3;
        sl.y = res.y - 8;

        if (sl.hopTimer === 0) {
          sl.hopZ = 0;
          sl.vx = 0;
          sl.vy = 0;
          sl.cooldown = 0.75 + this.nextRand() * 0.9;
        }
      } else {
        sl.cooldown -= dt;
        if (sl.cooldown <= 0) {
          const dx = playerX - (sl.x + 8);
          const dy = playerY - (sl.y + 12);
          const dist = Math.hypot(dx, dy);

          if (dist < 62 && dist > 26) {
            // Hop gently toward player without getting in their way
            sl.vx = (dx / dist) * 26;
            sl.vy = (dy / dist) * 26;
            sfx?.onSlimeHop?.();
          } else {
            const hx = sl.homeX - sl.x;
            const hy = sl.homeY - sl.y;
            let angle = this.nextRand() * Math.PI * 2;
            if (Math.hypot(hx, hy) > 36) {
              angle = Math.atan2(hy, hx);
            }
            sl.vx = Math.cos(angle) * 20;
            sl.vy = Math.sin(angle) * 20;
          }
          sl.hopTimer = sl.hopDuration;
        }
      }
    }

    // 4. Butterflies (skip off-screen)
    for (const b of this.butterflies) {
      if (!isOnScreen(b.homeX, b.homeY, view, 60)) continue;
      b.phase += dt * b.speed;
      b.x = b.homeX + Math.sin(b.phase) * b.radiusX;
      b.y = b.homeY + Math.sin(b.phase * 2) * (b.radiusY * 0.5);
    }

    // 5. Pond duck (skip off-screen)
    if (isOnScreen(this.duck.x, this.duck.y, view, 60)) {
      this.duck.x += this.duck.vx * dt;
      if (this.duck.x >= this.duck.maxX) {
        this.duck.x = this.duck.maxX;
        this.duck.vx = -Math.abs(this.duck.vx);
      } else if (this.duck.x <= this.duck.minX) {
        this.duck.x = this.duck.minX;
        this.duck.vx = Math.abs(this.duck.vx);
      }
      this.duck.bobPhase += dt * 2.4;
      this.duck.y = this.duck.baseY + Math.round(Math.sin(this.duck.bobPhase));
    }

    // 6. Drifting cloud shadows (wrap cleanly across world)
    for (const cl of this.clouds) {
      cl.x += cl.speed * dt;
      if (cl.x - cl.rx > WORLD_W + 20) {
        cl.x = -cl.rx - 20;
      }
    }

    // 7. Drifting petals & leaves
    for (const p of this.particles) {
      p.phase += dt * 2.2;
      p.x += p.vx * dt;
      p.y += (p.vy + Math.sin(p.phase) * 3.2) * dt;
      if (p.x > WORLD_W + 8) p.x = -8;
      if (p.y > WORLD_H + 8) p.y = -8;
    }
  }

  /** Render pond duck & drifting pixel-dithered cloud shadows on the ground layer. */
  public renderGroundEffects(
    ctx: CanvasRenderingContext2D,
    assets: AssetLoader,
    view: CameraViewRect,
  ): void {
    // Pond duck
    if (isOnScreen(this.duck.x, this.duck.y, view, 32)) {
      const dir = this.duck.vx >= 0 ? 'right' : 'left';
      assets.draw(
        ctx,
        `ambient.duck.${dir}.0`,
        Math.round(this.duck.x),
        Math.round(this.duck.y),
      );
    }

    // Crisp pixel-dithered cloud shadows (strictly PALETTE.PINE_SHADOW, zero blur)
    ctx.fillStyle = PALETTE.PINE_SHADOW;
    for (const cl of this.clouds) {
      if (!isOnScreen(cl.x, cl.y, view, cl.rx + 16)) continue;
      const minX = Math.max(Math.floor(view.x), Math.floor(cl.x - cl.rx));
      const maxX = Math.min(Math.ceil(view.x + view.w), Math.ceil(cl.x + cl.rx));
      const minY = Math.max(Math.floor(view.y), Math.floor(cl.y - cl.ry));
      const maxY = Math.min(Math.ceil(view.y + view.h), Math.ceil(cl.y + cl.ry));
      for (let y = minY; y <= maxY; y += 2) {
        for (let x = minX; x <= maxX; x += 2) {
          if (((x + y) & 3) !== 0) continue;
          const nx = (x - cl.x) / cl.rx;
          const ny = (y - cl.y) / cl.ry;
          if (nx * nx + ny * ny <= 1) {
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
  }

  /** Append Y-sorted chickens, llama, slime, and decorative mushrooms to draw list. */
  public appendSortableEntities(list: YSortable[], view: CameraViewRect): void {
    // Static spotted mushrooms
    for (const m of this.mushrooms) {
      if (!isOnScreen(m.x, m.y, view, 24)) continue;
      list.push({
        getSortY: () => m.y + 11,
        render: (ctx, assets) => {
          assets.draw(ctx, 'ambient.mushroom', m.x, m.y);
        },
      });
    }

    // Wandering chickens
    for (const c of this.chickens) {
      if (!isOnScreen(c.x, c.y, view, 24)) continue;
      list.push({
        getSortY: () => c.y + 14,
        render: (ctx, assets) => {
          const frame = c.state === 'idle' ? 0 : Math.floor(c.walkPhase) % 2;
          assets.draw(ctx, 'pet.shadow', Math.round(c.x), Math.round(c.y + 11));
          assets.draw(
            ctx,
            `ambient.chicken.${c.facing}.${frame}`,
            Math.round(c.x),
            Math.round(c.y),
          );
        },
      });
    }

    // Village llama
    if (isOnScreen(this.llama.x + 14, this.llama.y + 18, view, 32)) {
      const l = this.llama;
      list.push({
        getSortY: () => l.y + 26,
        render: (ctx, assets) => {
          const lx = Math.round(l.x);
          const ly = Math.round(l.y);
          assets.draw(ctx, 'mount.shadow', lx + 2, ly + 22);
          if (l.facing === 'down') {
            assets.draw(ctx, 'mount.llama.down.0', lx, ly);
            assets.draw(ctx, 'mount.llama.down.head', lx, ly);
          } else {
            const frame = l.state === 'walk' ? Math.floor(l.walkPhase) % 2 : 0;
            assets.draw(ctx, `mount.llama.${l.facing}.${frame}`, lx, ly);
          }
        },
      });
    }

    // Bouncing green slime
    if (isOnScreen(this.slime.x + 8, this.slime.y + 10, view, 24)) {
      const sl = this.slime;
      list.push({
        getSortY: () => sl.y + 14,
        render: (ctx, assets) => {
          const sx = Math.round(sl.x);
          const sy = Math.round(sl.y);
          assets.draw(ctx, 'pet.shadow', sx, sy + 10);
          const key = sl.hopTimer > 0 ? 'ambient.slime.1' : 'ambient.slime.0';
          assets.draw(ctx, key, sx, sy - Math.round(sl.hopZ));
        },
      });
    }
  }

  /** Render butterflies and drifting petals/leaves floating above the village. */
  public renderAirEffects(
    ctx: CanvasRenderingContext2D,
    assets: AssetLoader,
    elapsed: number,
    view: CameraViewRect,
  ): void {
    for (let i = 0; i < this.butterflies.length; i++) {
      const b = this.butterflies[i];
      if (!isOnScreen(b.x, b.y, view, 20)) continue;
      const wing = Math.floor(elapsed * 7 + i) % 2;
      assets.draw(
        ctx,
        `ambient.butterfly.${b.color}.${wing}`,
        Math.round(b.x - 6),
        Math.round(b.y - 6),
      );
    }

    for (const p of this.particles) {
      if (!isOnScreen(p.x, p.y, view, 12)) continue;
      assets.draw(ctx, p.spriteKey, Math.round(p.x), Math.round(p.y));
    }
  }

  private nextRand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }
}
