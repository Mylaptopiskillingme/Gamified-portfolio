/**
 * Title Scene — Calm starry night sky with a pixel moon on the left, occasional
 * gentle meteor showers, "SKANDHA / DIGITAL PRODUCT DESIGNER" centered above
 * the 6-hero selection podium, and smooth wavy night grass below where the two
 * primary action buttons sit.
 */

import { drawPixelText } from '../assets/pixelFont';
import {
  CHARACTER_LABELS,
  GAME,
  HAIR_VARIANTS,
  HairVariant,
  PALETTE,
  PLAYER,
} from '../constants';
import { Scene, SceneContext } from './scene';

const PICKER_Y = 66;
const PICKER_SLOT_STEP = 34;
const HORIZON_Y = 90;

interface StarDef {
  readonly x: number;
  readonly y: number;
  readonly phase: number;
  readonly speed: number;
  readonly bright: boolean;
}

const STARS: readonly StarDef[] = [
  { x: 14, y: 12, phase: 0.3, speed: 1.8, bright: false },
  { x: 64, y: 14, phase: 1.5, speed: 2.1, bright: true },
  { x: 84, y: 26, phase: 2.8, speed: 1.5, bright: false },
  { x: 104, y: 10, phase: 0.9, speed: 2.3, bright: false },
  { x: 214, y: 12, phase: 1.9, speed: 1.7, bright: true },
  { x: 238, y: 24, phase: 0.4, speed: 2.0, bright: false },
  { x: 264, y: 14, phase: 2.5, speed: 1.6, bright: true },
  { x: 292, y: 22, phase: 1.1, speed: 2.2, bright: false },
  { x: 308, y: 36, phase: 3.2, speed: 1.8, bright: false },
  { x: 22, y: 54, phase: 2.1, speed: 1.9, bright: false },
  { x: 54, y: 48, phase: 0.7, speed: 1.6, bright: false },
  { x: 74, y: 60, phase: 3.4, speed: 2.0, bright: false },
  { x: 256, y: 46, phase: 1.3, speed: 1.8, bright: false },
  { x: 286, y: 56, phase: 2.9, speed: 2.1, bright: true },
  { x: 304, y: 68, phase: 0.6, speed: 1.7, bright: false },
  { x: 16, y: 74, phase: 2.3, speed: 1.5, bright: false },
  { x: 142, y: 52, phase: 1.7, speed: 1.9, bright: false },
  { x: 184, y: 54, phase: 0.2, speed: 2.2, bright: false },
];

interface MeteorDef {
  readonly delay: number;
  readonly duration: number;
  readonly startX: number;
  readonly startY: number;
  readonly dx: number;
  readonly dy: number;
}

/** Occasional gentle meteor shower burst (cycles every 9 seconds). */
const METEOR_CYCLE_SECONDS = 9.0;
const METEORS: readonly MeteorDef[] = [
  { delay: 1.6, duration: 0.75, startX: 250, startY: 8, dx: -76, dy: 34 },
  { delay: 2.15, duration: 0.65, startX: 294, startY: 16, dx: -64, dy: 28 },
  { delay: 2.65, duration: 0.7, startX: 126, startY: 6, dx: -68, dy: 30 },
];

interface GrassBladeDef {
  readonly x: number;
  readonly y: number;
  readonly h: number;
  readonly phase: number;
  readonly color: string;
}

const GRASS_BLADES: readonly GrassBladeDef[] = [
  { x: 18, y: 108, h: 4, phase: 0.2, color: PALETTE.SAGE },
  { x: 46, y: 120, h: 5, phase: 1.1, color: PALETTE.LUSH_GREEN },
  { x: 82, y: 104, h: 4, phase: 2.0, color: PALETTE.SAGE },
  { x: 118, y: 118, h: 4, phase: 0.8, color: PALETTE.LUSH_GREEN },
  { x: 196, y: 116, h: 4, phase: 1.6, color: PALETTE.LUSH_GREEN },
  { x: 238, y: 106, h: 4, phase: 2.5, color: PALETTE.SAGE },
  { x: 274, y: 122, h: 5, phase: 0.5, color: PALETTE.LUSH_GREEN },
  { x: 300, y: 110, h: 4, phase: 1.9, color: PALETTE.SAGE },
  { x: 28, y: 152, h: 5, phase: 1.4, color: PALETTE.DEEP_SAGE },
  { x: 64, y: 162, h: 4, phase: 2.7, color: PALETTE.LUSH_GREEN },
  { x: 252, y: 158, h: 5, phase: 0.9, color: PALETTE.LUSH_GREEN },
  { x: 290, y: 150, h: 4, phase: 2.2, color: PALETTE.DEEP_SAGE },
];

export class TitleScene implements Scene {
  public readonly id = 'title' as const;
  private readonly ctx: SceneContext;
  private elapsed = 0;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
  }

  public onEnter(): void {
    this.elapsed = 0;
  }

  public onExit(): void {
    // Nothing to tear down
  }

  public getTransitionFocus(): { x: number; y: number } {
    return { x: GAME.WIDTH / 2, y: PICKER_Y + 12 };
  }

  /** Handle direct canvas click to pick any of the 6 character variants or arrows. */
  public handleCanvasClick(logicalX: number, logicalY: number): void {
    const startX = this.getPickerStartX();
    if (logicalY >= PICKER_Y - 6 && logicalY <= PICKER_Y + 32) {
      for (let i = 0; i < HAIR_VARIANTS.length; i++) {
        const slotCenterX = startX + i * PICKER_SLOT_STEP;
        if (Math.abs(logicalX - slotCenterX) <= 14) {
          this.ctx.setHairVariant(HAIR_VARIANTS[i]);
          this.ctx.audio.playSelect();
          return;
        }
      }
    }

    // Clickable < HERO: ... > arrows below the podium
    if (logicalY >= 96 && logicalY <= 112) {
      if (logicalX < GAME.WIDTH / 2 - 20) {
        this.cycleHair(-1);
      } else if (logicalX > GAME.WIDTH / 2 + 20) {
        this.cycleHair(1);
      }
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;

    if (this.ctx.input.consumeLeft()) {
      this.cycleHair(-1);
    } else if (this.ctx.input.consumeRight()) {
      this.cycleHair(1);
    }

    if (this.ctx.input.consumeConfirm()) {
      this.ctx.audio.playInteract();
      this.ctx.transitionTo('village', undefined, this.getTransitionFocus());
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    this.drawStarryNightSky(ctx);
    this.drawMoon(ctx);
    this.drawMeteorShower(ctx);
    this.drawTitleText(ctx);
    this.drawCalmWavyGrass(ctx);
    this.drawCharacterPodium(ctx);
    this.drawControlsHint(ctx);
  }

  private drawStarryNightSky(ctx: CanvasRenderingContext2D): void {
    // Deep starry night sky ending cleanly at the podium horizon (HORIZON_Y)
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(0, 0, GAME.WIDTH, HORIZON_Y + 4);

    // Very soft, subtle midnight-indigo horizon glow right above the grass
    this.drawDitherBand(ctx, HORIZON_Y - 20, 'rgba(59, 59, 153, 0.22)');
    ctx.fillStyle = 'rgba(59, 59, 153, 0.22)';
    ctx.fillRect(0, HORIZON_Y - 18, GAME.WIDTH, 18);
    this.drawDitherBand(ctx, HORIZON_Y - 9, 'rgba(91, 91, 214, 0.16)');
    ctx.fillStyle = 'rgba(91, 91, 214, 0.16)';
    ctx.fillRect(0, HORIZON_Y - 7, GAME.WIDTH, 10);

    // Calm twinkling pixel stars
    for (const star of STARS) {
      const pulse = Math.sin(this.elapsed * star.speed + star.phase);
      if (pulse < -0.5) continue;
      if (star.bright && pulse > 0.45) {
        ctx.fillStyle = PALETTE.WHITE;
        ctx.fillRect(star.x, star.y, 1, 1);
        ctx.fillStyle = 'rgba(184, 181, 230, 0.45)';
        ctx.fillRect(star.x - 1, star.y, 1, 1);
        ctx.fillRect(star.x + 1, star.y, 1, 1);
        ctx.fillRect(star.x, star.y - 1, 1, 1);
        ctx.fillRect(star.x, star.y + 1, 1, 1);
      } else {
        ctx.fillStyle = pulse > 0.2 ? PALETTE.WARM_CREAM : PALETTE.LAVENDER;
        ctx.fillRect(star.x, star.y, 1, 1);
      }
    }
  }

  private drawMoon(ctx: CanvasRenderingContext2D): void {
    // Clean round pixel moon on the upper-left sky (clear of top-left HUD)
    const cx = 36;
    const cy = 34;

    // Soft circular pixel halo (no square box)
    this.drawPixelCircle(ctx, cx, cy, 13, 'rgba(184, 181, 230, 0.08)');
    this.drawPixelCircle(ctx, cx, cy, 10, 'rgba(245, 236, 214, 0.14)');

    // Crisp luminous pixel moon disc
    this.drawPixelCircle(ctx, cx, cy, 7, PALETTE.WARM_CREAM);
    this.drawPixelCircle(ctx, cx - 1, cy - 1, 6, PALETTE.WHITE);

    // Subtle pixel craters for moon texture
    ctx.fillStyle = PALETTE.SAND;
    ctx.fillRect(cx + 1, cy - 3, 2, 2);
    ctx.fillRect(cx - 3, cy + 1, 2, 2);
    ctx.fillRect(cx + 2, cy + 2, 1, 1);
    ctx.fillStyle = PALETTE.LIGHT_STONE;
    ctx.fillRect(cx + 2, cy - 2, 1, 1);
    ctx.fillRect(cx - 2, cy + 2, 1, 1);
  }

  private drawMeteorShower(ctx: CanvasRenderingContext2D): void {
    const cycleT = this.elapsed % METEOR_CYCLE_SECONDS;
    for (const m of METEORS) {
      const localT = cycleT - m.delay;
      if (localT < 0 || localT > m.duration) continue;

      const p = localT / m.duration;
      const headX = m.startX + m.dx * p;
      const headY = m.startY + m.dy * p;
      // Fade in & out smoothly along trajectory
      const alpha = Math.sin(p * Math.PI);

      // Draw crisp stepped pixel tail trailing behind the meteor head
      const steps = 10;
      for (let s = steps; s >= 1; s--) {
        const tailX = Math.round(headX - (m.dx / m.duration) * (s * 0.014));
        const tailY = Math.round(headY - (m.dy / m.duration) * (s * 0.014));
        if (tailY >= HORIZON_Y - 2) continue;
        const tAlpha = alpha * (1 - s / (steps + 1)) * 0.75;
        ctx.fillStyle = `rgba(184, 181, 230, ${tAlpha.toFixed(2)})`;
        ctx.fillRect(tailX, tailY, 1, 1);
      }

      if (headY < HORIZON_Y - 2) {
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
        ctx.fillRect(Math.round(headX), Math.round(headY), 2, 1);
      }
    }
  }

  private drawTitleText(ctx: CanvasRenderingContext2D): void {
    const cx = GAME.WIDTH / 2;

    // Centered "SKANDHA" pixel logo just like before
    drawPixelText(ctx, 'SKANDHA', cx + 1, 18, {
      color: PALETTE.INDIGO,
      scale: 2,
      spacing: 1,
      align: 'center',
    });
    drawPixelText(ctx, 'SKANDHA', cx, 17, {
      color: PALETTE.WHITE,
      shadowColor: PALETTE.DEEP_LAVENDER,
      scale: 2,
      spacing: 1,
      align: 'center',
    });

    // "DIGITAL PRODUCT DESIGNER" with 3 flanking house-accent gems
    const subY = 36;
    drawPixelText(ctx, 'DIGITAL PRODUCT DESIGNER', cx, subY, {
      color: PALETTE.LAVENDER,
      scale: 1,
      spacing: 1,
      align: 'center',
      font: '4x5',
    });

    const gemY = subY + 1;
    ctx.fillStyle = PALETTE.CORAL;
    ctx.fillRect(cx - 76, gemY, 3, 3);
    ctx.fillStyle = PALETTE.INDIGO_LIGHT;
    ctx.fillRect(cx - 71, gemY, 3, 3);
    ctx.fillStyle = PALETTE.MINT;
    ctx.fillRect(cx - 66, gemY, 3, 3);

    ctx.fillStyle = PALETTE.MINT;
    ctx.fillRect(cx + 63, gemY, 3, 3);
    ctx.fillStyle = PALETTE.INDIGO_LIGHT;
    ctx.fillRect(cx + 68, gemY, 3, 3);
    ctx.fillStyle = PALETTE.CORAL;
    ctx.fillRect(cx + 73, gemY, 3, 3);

    // Subtle divider line with warm gold center pip
    ctx.fillStyle = PALETTE.DARK_STONE;
    ctx.fillRect(cx - 96, 46, 192, 1);
    ctx.fillStyle = PALETTE.HAIR_YELLOW;
    ctx.fillRect(cx - 2, 46, 4, 1);
  }

  private drawCalmWavyGrass(ctx: CanvasRenderingContext2D): void {
    // 1. Back horizon grass wave (starts right at the character podium)
    for (let x = 0; x < GAME.WIDTH; x++) {
      const waveY =
        HORIZON_Y +
        Math.round(
          Math.sin(x * 0.025 + this.elapsed * 0.7) * 2.2 +
            Math.cos(x * 0.012 - this.elapsed * 0.4) * 1.2,
        );
      ctx.fillStyle = PALETTE.SAGE;
      ctx.fillRect(x, waveY, 1, 2);
      ctx.fillStyle = PALETTE.LUSH_GREEN;
      ctx.fillRect(x, waveY + 2, 1, GAME.HEIGHT - waveY - 2);
    }

    // 2. Mid calm rolling grass wave
    for (let x = 0; x < GAME.WIDTH; x++) {
      const waveY =
        108 +
        Math.round(
          Math.sin(x * 0.02 - this.elapsed * 0.55 + 1.4) * 3.0 +
            Math.cos(x * 0.04 + this.elapsed * 0.35) * 1.2,
        );
      ctx.fillStyle = PALETTE.LUSH_GREEN;
      ctx.fillRect(x, waveY, 1, 2);
      ctx.fillStyle = PALETTE.DEEP_SAGE;
      ctx.fillRect(x, waveY + 2, 1, GAME.HEIGHT - waveY - 2);
    }

    // 3. Foreground deep serene night grass wave (provides rich contrast for buttons)
    for (let x = 0; x < GAME.WIDTH; x++) {
      const waveY =
        136 +
        Math.round(
          Math.sin(x * 0.018 + this.elapsed * 0.45 + 2.8) * 3.2 +
            Math.cos(x * 0.032 - this.elapsed * 0.3) * 1.4,
        );
      ctx.fillStyle = PALETTE.DEEP_SAGE;
      ctx.fillRect(x, waveY, 1, 2);
      ctx.fillStyle = PALETTE.PINE_SHADOW;
      ctx.fillRect(x, waveY + 2, 1, GAME.HEIGHT - waveY - 2);
    }

    // Gentle swaying pixel grass blades in the night breeze
    for (const blade of GRASS_BLADES) {
      const sway = Math.round(Math.sin(this.elapsed * 1.6 + blade.phase));
      ctx.fillStyle = blade.color;
      ctx.fillRect(blade.x, blade.y, 1, Math.ceil(blade.h / 2));
      ctx.fillRect(blade.x + sway, blade.y - Math.floor(blade.h / 2), 1, Math.floor(blade.h / 2));
    }
  }

  private drawCharacterPodium(ctx: CanvasRenderingContext2D): void {
    // Clean Sage & Sand podium resting right along the sky/grass horizon
    const platW = 216;
    const platX = Math.round((GAME.WIDTH - platW) / 2);
    const platY = PICKER_Y + 21;

    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(platX - 1, platY - 1, platW + 2, 10);
    ctx.fillStyle = PALETTE.PINE_SHADOW;
    ctx.fillRect(platX, platY + 6, platW, 2);
    ctx.fillStyle = PALETTE.SAGE;
    ctx.fillRect(platX, platY, platW, 6);
    ctx.fillStyle = PALETTE.SAND;
    ctx.fillRect(platX + 6, platY + 2, platW - 12, 2);

    const selected = this.ctx.getHairVariant();
    const startX = this.getPickerStartX();
    const idleFrame = Math.floor(this.elapsed * PLAYER.IDLE_ANIM_FPS) % 2;
    const walkFrame = Math.floor(this.elapsed * PLAYER.WALK_ANIM_FPS) % 4;

    for (let i = 0; i < HAIR_VARIANTS.length; i++) {
      const variant: HairVariant = HAIR_VARIANTS[i];
      const isSelected = variant === selected;
      const cx = startX + i * PICKER_SLOT_STEP;
      const spriteX = Math.round(cx - PLAYER.SPRITE_WIDTH / 2);
      const spriteY = PICKER_Y;

      if (isSelected) {
        // Clean highlight frame behind selected character (just like before)
        ctx.fillStyle = PALETTE.LAVENDER;
        ctx.fillRect(spriteX - 2, spriteY - 2, PLAYER.SPRITE_WIDTH + 4, PLAYER.SPRITE_HEIGHT + 5);
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(spriteX - 1, spriteY - 1, PLAYER.SPRITE_WIDTH + 2, PLAYER.SPRITE_HEIGHT + 3);
        ctx.fillStyle = PALETTE.HAIR_YELLOW;
        ctx.fillRect(spriteX + 2, platY + 1, PLAYER.SPRITE_WIDTH - 4, 2);
      }

      this.ctx.assets.draw(ctx, 'player.shadow', spriteX, spriteY + 17);
      const state = isSelected ? 'walk' : 'idle';
      const frame = isSelected ? walkFrame : idleFrame;
      this.ctx.assets.draw(ctx, `char.${variant}.down.${state}.${frame}`, spriteX, spriteY);
    }

    // Selected hero readout pill right below podium (high contrast over grass)
    const labelText = `< HERO: ${CHARACTER_LABELS[selected]} >`;
    drawPixelText(ctx, labelText, GAME.WIDTH / 2, platY + 13, {
      color: PALETTE.INK,
      scale: 1,
      spacing: 1,
      align: 'center',
      font: '4x5',
    });
    drawPixelText(ctx, labelText, GAME.WIDTH / 2, platY + 12, {
      color: PALETTE.WARM_CREAM,
      scale: 1,
      spacing: 1,
      align: 'center',
      font: '4x5',
    });
  }

  private drawControlsHint(ctx: CanvasRenderingContext2D): void {
    const hintY = GAME.HEIGHT - 12;
    drawPixelText(ctx, 'A/D PICKER · WASD MOVE · E INTERACT', GAME.WIDTH / 2, hintY + 1, {
      color: PALETTE.INK,
      scale: 1,
      spacing: 1,
      align: 'center',
      font: '4x5',
    });
    drawPixelText(ctx, 'A/D PICKER · WASD MOVE · E INTERACT', GAME.WIDTH / 2, hintY, {
      color: PALETTE.WARM_CREAM,
      scale: 1,
      spacing: 1,
      align: 'center',
      font: '4x5',
    });
  }

  private drawDitherBand(
    ctx: CanvasRenderingContext2D,
    y: number,
    color: string,
  ): void {
    ctx.fillStyle = color;
    for (let x = 0; x < GAME.WIDTH; x += 2) {
      ctx.fillRect(x, y, 1, 1);
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  }

  private drawPixelCircle(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    color: string,
  ): void {
    ctx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const span = Math.floor(Math.sqrt(r * r - dy * dy));
      ctx.fillRect(cx - span, cy + dy, span * 2 + 1, 1);
    }
  }

  private getPickerStartX(): number {
    const totalSpan = (HAIR_VARIANTS.length - 1) * PICKER_SLOT_STEP;
    return Math.round((GAME.WIDTH - totalSpan) / 2);
  }

  private cycleHair(delta: -1 | 1): void {
    const current = this.ctx.getHairVariant();
    const idx = HAIR_VARIANTS.indexOf(current);
    const nextIdx = (idx + delta + HAIR_VARIANTS.length) % HAIR_VARIANTS.length;
    this.ctx.setHairVariant(HAIR_VARIANTS[nextIdx]);
    this.ctx.audio.playSelect();
  }
}
