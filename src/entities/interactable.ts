/**
 * Proximity Interactable & Animated "Press E" Prompt Bubble.
 *
 * When the player walks within `radius` of the interactable's trigger point,
 * a crisp "Press E" bubble eases in above the anchor with a gentle vertical bob.
 */

import { INTERACT, PALETTE } from '../constants';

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
  public readonly triggerX: number;
  public readonly triggerY: number;
  public readonly promptX: number;
  public readonly promptY: number;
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

  public distanceSqTo(px: number, py: number): number {
    const dx = px - this.triggerX;
    const dy = py - this.triggerY;
    return dx * dx + dy * dy;
  }

  public isWithinRange(px: number, py: number): boolean {
    return this.distanceSqTo(px, py) <= this.radius * this.radius;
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

  public renderPrompt(ctx: CanvasRenderingContext2D): void {
    if (this.visibility <= 0.01) return;

    // Ease-out cubic for snappy pop-in
    const eased = 1 - Math.pow(1 - this.visibility, 3);
    const riseOffset = (1 - eased) * 4;
    const bobOffset = Math.sin(this.bobTimer) * INTERACT.PROMPT_BOB_AMPLITUDE * eased;

    const cx = Math.round(this.promptX);
    const cy = Math.round(this.promptY - INTERACT.PROMPT_OFFSET_Y + riseOffset + bobOffset);

    ctx.save();
    ctx.globalAlpha = eased;
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const textW = Math.ceil(ctx.measureText(this.label).width);
    const boxW = textW + 8;
    const boxH = 11;
    const boxX = Math.round(cx - boxW / 2);
    const boxY = Math.round(cy - boxH / 2);

    // Bubble border & background
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(boxX - 1, boxY - 1, boxW + 2, boxH + 2);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(boxX, boxY, boxW, boxH);

    // Lavender accent strip on top edge
    ctx.fillStyle = PALETTE.LAVENDER;
    ctx.fillRect(boxX, boxY, boxW, 2);

    // Pointer tail
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(cx - 2, boxY + boxH + 1, 4, 1);
    ctx.fillRect(cx - 1, boxY + boxH + 2, 2, 1);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(cx - 1, boxY + boxH, 2, 1);

    // Label text
    ctx.fillStyle = PALETTE.INK;
    ctx.fillText(this.label, cx, boxY + boxH / 2 + 1);
    ctx.restore();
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
