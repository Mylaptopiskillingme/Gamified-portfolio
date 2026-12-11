/**
 * Proximity Interactable & Animated "Press E" Prompt Bubble.
 *
 * When the player walks within `radius` of the interactable's trigger point,
 * a crisp "Press E" bubble eases in above the anchor with a gentle vertical bob.
 */

import { drawPixelText, measurePixelText } from '../assets/pixelFont';
import { INTERACT, PALETTE } from '../constants';
import { prefersReducedMotion } from '../systems/motion';

export interface InteractableConfig {
  readonly id: string;
  /** World-space point checked against the player's feet center. */
  readonly triggerX: number;
  readonly triggerY: number;
  /** World-space point above which the "Press E" bubble floats. */
  readonly promptX: number;
  readonly promptY: number;
  readonly radius?: number;
  readonly label?: string;
  readonly onInteract: () => void;
}

export class Interactable {
  public readonly id: string;
  public triggerX: number;
  public triggerY: number;
  public promptX: number;
  public promptY: number;
  public readonly radius: number;
  public readonly label: string;
  public readonly onInteract: () => void;

  /** 0..1 eased visibility for the prompt bubble. */
  private visibility = 0;
  private bobTimer = 0;

  constructor(config: InteractableConfig) {
    this.id = config.id;
    this.triggerX = config.triggerX;
    this.triggerY = config.triggerY;
    this.promptX = config.promptX;
    this.promptY = config.promptY;
    this.radius = config.radius ?? INTERACT.DEFAULT_RADIUS;
    this.label = config.label ?? 'Press E';
    this.onInteract = config.onInteract;
  }

  public setAnchor(
    triggerX: number,
    triggerY: number,
    promptX: number,
    promptY: number,
  ): void {
    this.triggerX = triggerX;
    this.triggerY = triggerY;
    this.promptX = promptX;
    this.promptY = promptY;
  }

  public distanceSqTo(px: number, py: number): number {
    const dx = px - this.triggerX;
    const dy = py - this.triggerY;
    return dx * dx + dy * dy;
  }

  public isWithinRange(px: number, py: number): boolean {
    return this.distanceSqTo(px, py) <= this.radius * this.radius;
  }

  /** Generous tap/click hit test around the floating Press E bubble in world coords. */
  public isPromptHit(worldX: number, worldY: number): boolean {
    if (this.visibility < 0.2) return false;
    const cx = this.promptX;
    const cy = this.promptY - INTERACT.PROMPT_OFFSET_Y;
    const halfW = Math.max(28, this.label.length * 3 + 12);
    return Math.abs(worldX - cx) <= halfW && Math.abs(worldY - cy) <= 18;
  }

  public update(dt: number, isActiveTarget: boolean): void {
    const rate = 1 / INTERACT.PROMPT_FADE_DURATION;
    if (isActiveTarget) {
      this.visibility = Math.min(1, this.visibility + dt * rate);
      this.bobTimer += dt * INTERACT.PROMPT_BOB_SPEED;
    } else {
      this.visibility = Math.max(0, this.visibility - dt * rate);
      if (this.visibility === 0) {
        this.bobTimer = 0;
      }
    }
  }

  public renderPrompt(
    ctx: CanvasRenderingContext2D,
    clampX?: { readonly minX: number; readonly maxX: number },
  ): void {
    if (this.visibility < 0.2) return;

    const reduced = prefersReducedMotion();
    const eased = reduced ? 1 : 1 - Math.pow(1 - this.visibility, 3);
    const riseOffset = reduced ? 0 : Math.round((1 - eased) * 4);
    const bobOffset = reduced
      ? 0
      : Math.round(
          Math.sin(this.bobTimer) * INTERACT.PROMPT_BOB_AMPLITUDE * eased,
        );

    const cx = Math.round(this.promptX);
    const cy = Math.round(
      this.promptY - INTERACT.PROMPT_OFFSET_Y + riseOffset + bobOffset,
    );

    const upperLabel = this.label.toUpperCase();
    const hasEKeycap = upperLabel.endsWith(' E');
    const prefix = hasEKeycap ? upperLabel.slice(0, -2) : this.label;
    const { width: prefixW } = measurePixelText(prefix, {
      font: '4x5',
      scale: 1,
      spacing: 1,
    });
    const keycapW = hasEKeycap ? 9 : 0;
    const contentW = hasEKeycap ? prefixW + 3 + keycapW : prefixW;
    const boxW = contentW + 8;
    const boxH = 13;
    let boxX = Math.round(cx - boxW / 2);
    if (clampX) {
      boxX = Math.max(clampX.minX, Math.min(clampX.maxX - boxW, boxX));
    }
    const boxY = Math.round(cy - boxH / 2);
    const tailX = Math.max(boxX + 3, Math.min(boxX + boxW - 4, cx));

    // Rounded-corner pixel speech bubble outline (#14121F)
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(boxX, boxY - 1, boxW, boxH + 2);
    ctx.fillRect(boxX - 1, boxY, boxW + 2, boxH);

    // Warm cream interior with crisp top-left highlight & bottom-right bevel
    ctx.fillStyle = PALETTE.WARM_CREAM;
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(boxX, boxY, boxW, 1);
    ctx.fillRect(boxX, boxY, 1, boxH - 1);
    ctx.fillStyle = PALETTE.WARM_WOOD;
    ctx.fillRect(boxX + 1, boxY + boxH - 1, boxW - 1, 1);
    ctx.fillRect(boxX + boxW - 1, boxY + 1, 1, boxH - 1);

    // Pointer tail
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(tailX - 2, boxY + boxH + 1, 4, 1);
    ctx.fillRect(tailX - 1, boxY + boxH + 2, 2, 1);
    ctx.fillStyle = PALETTE.WARM_CREAM;
    ctx.fillRect(tailX - 1, boxY + boxH, 2, 1);

    if (hasEKeycap) {
      const textX = boxX + 4;
      drawPixelText(ctx, prefix, textX, boxY + 4, {
        color: PALETTE.INK,
        font: '4x5',
        scale: 1,
        spacing: 1,
      });

      // Gold pixel keycap badge for [E]
      const capX = textX + prefixW + 3;
      const capY = boxY + 2;
      ctx.fillStyle = PALETTE.INK;
      ctx.fillRect(capX, capY, keycapW, 9);
      ctx.fillStyle = PALETTE.HAIR_YELLOW;
      ctx.fillRect(capX + 1, capY + 1, keycapW - 2, 7);
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(capX + 1, capY + 1, keycapW - 2, 1);
      ctx.fillStyle = PALETTE.HAIR_YELLOW_DARK;
      ctx.fillRect(capX + 1, capY + 7, keycapW - 2, 1);
      drawPixelText(ctx, 'E', capX + 5, capY + 2, {
        color: PALETTE.INK,
        font: '4x5',
        scale: 1,
        spacing: 1,
        align: 'center',
      });
    } else {
      drawPixelText(ctx, this.label, Math.round(boxX + boxW / 2), boxY + 4, {
        color: PALETTE.INK,
        font: '4x5',
        scale: 1,
        spacing: 1,
        align: 'center',
      });
    }
  }
}

/** Finds the closest interactable within range of the player's feet. */
export function findActiveInteractable(
  interactables: readonly Interactable[],
  px: number,
  py: number,
): Interactable | null {
  let closest: Interactable | null = null;
  let closestDistSq = Infinity;

  for (const item of interactables) {
    if (!item.isWithinRange(px, py)) continue;
    const distSq = item.distanceSqTo(px, py);
    if (distSq < closestDistSq) {
      closestDistSq = distSq;
      closest = item;
    }
  }

  return closest;
}
