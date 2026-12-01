/**
 * Player Entity — 16x24 white chibi blob with 4-direction movement.
 *
 * Uses normalised diagonals, slight acceleration & deceleration for responsive
 * game feel, foot-level AABB collision, and Y-sort baseline (`footY`) so the player
 * walks behind roofs/canopies and in front of lower walls/trunks.
 */

import { AssetLoader } from '../assets/assetLoader';
import { Direction, PLAYER } from '../constants';
import { moveWithCollision, Rect, WorldBounds } from '../systems/collision';
import { MovementVector } from '../systems/input';

export class Player {
  /** Top-left sprite world position. */
  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public facing: Direction = 'down';

  private animTimer = 0;
  private animFrame: 0 | 1 | 2 = 0;

  constructor(startX: number, startY: number, facing: Direction = 'down') {
    this.x = startX;
    this.y = startY;
    this.facing = facing;
  }

  /** Reposition the player cleanly and reset velocity (used on scene transitions). */
  public setPosition(x: number, y: number, facing: Direction = this.facing): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.animTimer = 0;
    this.animFrame = 0;
  }

  /** Foot-level collision box in world space. */
  public getHitbox(): Rect {
    return {
      x: this.x + PLAYER.HITBOX_OFFSET_X,
      y: this.y + PLAYER.HITBOX_OFFSET_Y,
      w: PLAYER.HITBOX_WIDTH,
      h: PLAYER.HITBOX_HEIGHT,
    };
  }

  /** Center point of the player's feet (used for camera target & proximity checks). */
  public getCenter(): { x: number; y: number } {
    return {
      x: this.x + PLAYER.SPRITE_WIDTH / 2,
      y: this.y + PLAYER.HITBOX_OFFSET_Y + PLAYER.HITBOX_HEIGHT / 2,
    };
  }

  /** Bottom baseline Y coordinate used for painter's-algorithm Y-sorting. */
  public getSortY(): number {
    return this.y + PLAYER.HITBOX_OFFSET_Y + PLAYER.HITBOX_HEIGHT;
  }

  public update(
    dt: number,
    moveInput: MovementVector,
    solids: readonly Rect[],
    bounds: WorldBounds,
  ): void {
    const hasInput = moveInput.x !== 0 || moveInput.y !== 0;

    if (hasInput) {
      // Update 4-direction facing (prioritise dominant axis)
      if (Math.abs(moveInput.x) > Math.abs(moveInput.y)) {
        this.facing = moveInput.x < 0 ? 'left' : 'right';
      } else {
        this.facing = moveInput.y < 0 ? 'up' : 'down';
      }

      const targetVx = moveInput.x * PLAYER.MAX_SPEED;
      const targetVy = moveInput.y * PLAYER.MAX_SPEED;
      this.vx = approach(this.vx, targetVx, PLAYER.ACCEL * dt);
      this.vy = approach(this.vy, targetVy, PLAYER.ACCEL * dt);
    } else {
      this.vx = approach(this.vx, 0, PLAYER.DECEL * dt);
      this.vy = approach(this.vy, 0, PLAYER.DECEL * dt);
      if (Math.abs(this.vx) < PLAYER.STOP_EPSILON) this.vx = 0;
      if (Math.abs(this.vy) < PLAYER.STOP_EPSILON) this.vy = 0;
    }

    const hitbox = this.getHitbox();
    const resolved = moveWithCollision(
      hitbox,
      this.vx * dt,
      this.vy * dt,
      solids,
      bounds,
    );

    if (resolved.hitX) this.vx = 0;
    if (resolved.hitY) this.vy = 0;

    this.x = resolved.x - PLAYER.HITBOX_OFFSET_X;
    this.y = resolved.y - PLAYER.HITBOX_OFFSET_Y;

    // Subtle 2-step walk cycle
    const speedSq = this.vx * this.vx + this.vy * this.vy;
    if (speedSq > 4) {
      this.animTimer += dt * PLAYER.WALK_ANIM_FPS;
      this.animFrame = Math.floor(this.animTimer) % 2 === 0 ? 1 : 2;
    } else {
      this.animTimer = 0;
      this.animFrame = 0;
    }
  }

  public render(ctx: CanvasRenderingContext2D, assets: AssetLoader): void {
    const spriteKey = `player.${this.facing}.${this.animFrame}`;
    assets.draw(ctx, spriteKey, this.x, this.y);
  }
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}
