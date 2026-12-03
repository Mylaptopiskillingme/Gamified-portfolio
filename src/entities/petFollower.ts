/**
 * Following Pixel Pet Entity — Grounded Physics & Obstacle Collision.
 *
 * Uses real 2D velocity, acceleration, arrival damping, ground friction, and
 * AABB obstacle collision (`moveWithCollision`) so the dog trots naturally behind
 * the player, plants on its contact shadow, and navigates around props & walls.
 */

import { AssetLoader } from '../assets/assetLoader';
import { COMPANIONS, Direction } from '../constants';
import { moveWithCollision, Rect, WorldBounds } from '../systems/collision';
import { PetId } from '../systems/companions';
import { HeartFx } from './heartFx';
import { YSortable } from './prop';

const PET_WIDTH = 20;
const PET_HEIGHT = 18;
const PET_HITBOX_OFFSET_X = 5;
const PET_HITBOX_OFFSET_Y = 13;
const PET_HITBOX_W = 10;
const PET_HITBOX_H = 5;

const PET_MAX_SPEED = 94;
const PET_ACCEL = 460;
const PET_DECEL = 620;
const PET_ARRIVAL_RADIUS = 22;
const PET_STOP_DIST = 4;
const PET_LEASH_SNAP_DIST = 115;

export class PetFollower implements YSortable {
  public x = 0;
  public y = 0;
  private vx = 0;
  private vy = 0;
  private facing: 'left' | 'right' = 'right';
  private animTimer = 0;
  private isMoving = false;
  private activePetId: PetId | null = null;
  private happyTimer = 0;
  private readonly hearts = new HeartFx();

  public setPetId(petId: PetId | null): void {
    this.activePetId = petId;
  }

  public getAnchor(): { x: number; y: number; promptY: number } {
    return {
      x: this.x + PET_WIDTH / 2,
      y: this.y + PET_HEIGHT - 2,
      promptY: this.y + 2,
    };
  }

  /** Play a joyful hop and burst of pixel hearts when the player pets the dog. */
  public pet(): void {
    if (!this.activePetId) return;
    this.happyTimer = 0.45;
    this.hearts.spawnBurst(this.x + PET_WIDTH / 2, this.y);
  }

  /** Place the pet cleanly grounded beside/behind the player on scene entry. */
  public resetNear(playerCenterX: number, playerFootY: number): void {
    this.x = Math.round(playerCenterX - PET_WIDTH / 2 - 16);
    this.y = Math.round(playerFootY - PET_HEIGHT);
    this.vx = 0;
    this.vy = 0;
    this.facing = 'right';
    this.isMoving = false;
    this.animTimer = 0;
  }

  public getSortY(): number {
    return Math.round(this.y + PET_HEIGHT);
  }

  public update(
    dt: number,
    playerCenterX: number,
    playerFootY: number,
    playerFacing: Direction,
    solids: readonly Rect[],
    bounds: WorldBounds,
  ): void {
    if (!this.activePetId) return;

    this.happyTimer = Math.max(0, this.happyTimer - dt);
    this.hearts.update(dt);

    // Target point trails behind the player's facing direction
    let offsetX = 0;
    let offsetY = 0;
    if (playerFacing === 'left') offsetX = COMPANIONS.PET_FOLLOW_DISTANCE;
    else if (playerFacing === 'right') offsetX = -COMPANIONS.PET_FOLLOW_DISTANCE;
    else if (playerFacing === 'up') offsetY = COMPANIONS.PET_FOLLOW_DISTANCE;
    else offsetY = -COMPANIONS.PET_FOLLOW_DISTANCE;

    const targetX = clamp(
      playerCenterX + offsetX,
      bounds.minX + PET_HITBOX_W / 2,
      bounds.maxX - PET_HITBOX_W / 2,
    );
    const targetY = clamp(
      playerFootY + offsetY,
      bounds.minY + PET_HITBOX_H,
      bounds.maxY,
    );

    const myFootX = this.x + PET_WIDTH / 2;
    const myFootY = this.y + PET_HEIGHT;
    const dx = targetX - myFootX;
    const dy = targetY - myFootY;
    const dist = Math.hypot(dx, dy);

    // Safety leash if snagged around a wide building
    if (dist > PET_LEASH_SNAP_DIST) {
      this.x = Math.round(targetX - PET_WIDTH / 2);
      this.y = Math.round(targetY - PET_HEIGHT);
      this.vx = 0;
      this.vy = 0;
      this.isMoving = false;
      return;
    }

    if (dist > PET_STOP_DIST) {
      // Arrival steering ramps speed smoothly as the dog nears the target
      const speedScale = Math.min(1, dist / PET_ARRIVAL_RADIUS);
      const desiredVx = (dx / dist) * PET_MAX_SPEED * speedScale;
      const desiredVy = (dy / dist) * PET_MAX_SPEED * speedScale;
      this.vx = approach(this.vx, desiredVx, PET_ACCEL * dt);
      this.vy = approach(this.vy, desiredVy, PET_ACCEL * dt);
    } else {
      this.vx = approach(this.vx, 0, PET_DECEL * dt);
      this.vy = approach(this.vy, 0, PET_DECEL * dt);
    }

    const hitbox: Rect = {
      x: this.x + PET_HITBOX_OFFSET_X,
      y: this.y + PET_HITBOX_OFFSET_Y,
      w: PET_HITBOX_W,
      h: PET_HITBOX_H,
    };

    const resolved = moveWithCollision(
      hitbox,
      this.vx * dt,
      this.vy * dt,
      solids,
      bounds,
    );

    if (resolved.hitX) this.vx = 0;
    if (resolved.hitY) this.vy = 0;

    this.x = resolved.x - PET_HITBOX_OFFSET_X;
    this.y = resolved.y - PET_HITBOX_OFFSET_Y;

    const speedSq = this.vx * this.vx + this.vy * this.vy;
    this.isMoving = speedSq > 16;

    if (this.isMoving) {
      if (Math.abs(this.vx) > 4) {
        this.facing = this.vx < 0 ? 'left' : 'right';
      }
      this.animTimer += dt * 8.5;
    } else {
      // Face toward player when waiting nearby
      if (Math.abs(playerCenterX - myFootX) > 4) {
        this.facing = playerCenterX < myFootX ? 'left' : 'right';
      }
      this.animTimer += dt * 1.4;
    }
  }

  public render(ctx: CanvasRenderingContext2D, assets: AssetLoader): void {
    if (!this.activePetId) return;

    const drawX = Math.round(this.x);
    const drawY = Math.round(this.y);
    const frame = this.isMoving
      ? Math.floor(this.animTimer) % 2
      : Math.floor(this.animTimer) % 6 === 0
        ? 1
        : 0;

    const hopOffset =
      this.happyTimer > 0
        ? Math.round(Math.sin((this.happyTimer / 0.45) * Math.PI) * 4)
        : 0;

    // Grounded contact shadow directly underneath bottom-aligned paws (row 17)
    assets.draw(ctx, 'pet.shadow', drawX + 2, drawY + PET_HEIGHT - 4);
    assets.draw(
      ctx,
      `pet.${this.activePetId}.${this.facing}.${this.happyTimer > 0 ? 1 : frame}`,
      drawX,
      drawY - hopOffset,
    );
    this.hearts.render(ctx);
  }
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
