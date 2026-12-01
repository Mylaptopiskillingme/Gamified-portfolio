/**
 * Circular Iris-Wipe Scene Transition.
 *
 * Shrinks a dark ink mask around a screen-space focal point (usually the player),
 * invokes the midpoint swap callback while fully closed, then expands back open.
 */

import { GAME, PALETTE, TRANSITION } from '../constants';
import { prefersReducedMotion } from './motion';

type Phase = 'idle' | 'closing' | 'hold' | 'opening';

export class IrisTransition {
  private phase: Phase = 'idle';
  private timer = 0;
  private focusX: number = GAME.WIDTH / 2;
  private focusY: number = GAME.HEIGHT / 2;
  private onMidpoint: (() => { focusX?: number; focusY?: number } | void) | null = null;

  public isActive(): boolean {
    return this.phase !== 'idle';
  }

  /** Trigger an iris-wipe transition if one is not already running. */
  public start(
    focusX: number,
    focusY: number,
    onMidpoint: () => { focusX?: number; focusY?: number } | void,
  ): void {
    if (this.phase !== 'idle') return;
    this.phase = 'closing';
    this.timer = 0;
    this.focusX = focusX;
    this.focusY = focusY;
    this.onMidpoint = onMidpoint;
  }

  public update(dt: number): void {
    if (this.phase === 'idle') return;

    this.timer += dt;
    const reduced = prefersReducedMotion();
    const closeDur = reduced ? 0.04 : TRANSITION.CLOSE_DURATION;
    const holdDur = reduced ? 0.02 : TRANSITION.HOLD_DURATION;
    const openDur = reduced ? 0.04 : TRANSITION.OPEN_DURATION;

    if (this.phase === 'closing' && this.timer >= closeDur) {
      this.timer = 0;
      this.phase = 'hold';
      if (this.onMidpoint) {
        const nextFocus = this.onMidpoint();
        if (nextFocus?.focusX !== undefined) this.focusX = nextFocus.focusX;
        if (nextFocus?.focusY !== undefined) this.focusY = nextFocus.focusY;
        this.onMidpoint = null;
      }
    } else if (this.phase === 'hold' && this.timer >= holdDur) {
      this.timer = 0;
      this.phase = 'opening';
    } else if (this.phase === 'opening' && this.timer >= openDur) {
      this.timer = 0;
      this.phase = 'idle';
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    if (this.phase === 'idle') return;

    let radius = 0;
    if (this.phase === 'closing') {
      const t = Math.min(1, this.timer / TRANSITION.CLOSE_DURATION);
      // Deliberate cubic ease-in-out: smooth start, decisive snap shut
      const eased =
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      radius = TRANSITION.MAX_RADIUS * (1 - eased);
    } else if (this.phase === 'hold') {
      radius = 0;
    } else if (this.phase === 'opening') {
      const t = Math.min(1, this.timer / TRANSITION.OPEN_DURATION);
      // Deliberate cubic ease-out: crisp burst open with gentle settle
      const eased = 1 - Math.pow(1 - t, 3);
      radius = TRANSITION.MAX_RADIUS * eased;
    }

    const cx = Math.round(this.focusX);
    const cy = Math.round(this.focusY);
    const r = Math.floor(radius);

    ctx.save();
    ctx.fillStyle = PALETTE.INK;
    ctx.beginPath();
    ctx.rect(0, 0, GAME.WIDTH, GAME.HEIGHT);
    if (r > 0) {
      ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    }
    ctx.fill('evenodd');

    // Subtle crisp lavender iris rim while animating
    if (r > 2 && r < TRANSITION.MAX_RADIUS - 2) {
      ctx.strokeStyle = PALETTE.LAVENDER;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 1, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
