/**
 * Player Entity — 16x24 white chibi blob with 4-direction movement,
 * 2-frame idle breathing, 4-frame walk cycle, selectable hair layer,
 * contact shadow, walking dust puffs, and grounded farm mount riding.
 */

import { AssetLoader } from '../assets/assetLoader';
import { Direction, HairVariant, PALETTE, PLAYER } from '../constants';
import { moveWithCollision, Rect, WorldBounds } from '../systems/collision';
import { MountDef } from '../systems/companions';
import { MovementVector } from '../systems/input';
import { prefersReducedMotion } from '../systems/motion';

interface DustPuff {
  readonly x: number;
  readonly y: number;
  age: number;
}

const MOUNT_SPRITE_WIDTH = 28;
const MOUNT_SPRITE_HEIGHT = 26;

export class Player {
  /** Top-left sprite world position. */
  public x: number;
  public y: number;
  public vx = 0;
  public vy = 0;
  public facing: Direction = 'down';
  public horizontalFacing: 'left' | 'right' = 'right';

  public isMoving = false;
  private idleTimer = 0;
  private walkTimer = 0;
  private idleFrame: 0 | 1 = 0;
  private walkFrame: 0 | 1 | 2 | 3 = 0;
  private dustSpawnTimer = 0;
  private readonly dustPuffs: DustPuff[] = [];

  constructor(startX: number, startY: number, facing: Direction = 'down') {
    this.x = startX;
    this.y = startY;
    this.facing = facing;
  }

  /** Reposition the player cleanly and reset velocity & transient FX. */
  public setPosition(x: number, y: number, facing: Direction = this.facing): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    if (facing === 'left' || facing === 'right') {
      this.horizontalFacing = facing;
    }
    this.isMoving = false;
    this.idleTimer = 0;
    this.walkTimer = 0;
    this.idleFrame = 0;
    this.walkFrame = 0;
    this.dustSpawnTimer = 0;
    this.dustPuffs.length = 0;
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
    speedMultiplier = 1,
  ): void {
    const hasInput = moveInput.x !== 0 || moveInput.y !== 0;
    const isMounted = speedMultiplier > 1;
    // Mounted animals have slightly heavier startup/stopping inertia for grounded game feel
    const accel = isMounted ? PLAYER.ACCEL * 0.88 : PLAYER.ACCEL;
    const decel = isMounted ? PLAYER.DECEL * 0.72 : PLAYER.DECEL;

    if (hasInput) {
      if (Math.abs(moveInput.x) > Math.abs(moveInput.y)) {
        this.facing = moveInput.x < 0 ? 'left' : 'right';
      } else {
        this.facing = moveInput.y < 0 ? 'up' : 'down';
      }
      if (moveInput.x !== 0) {
        this.horizontalFacing = moveInput.x < 0 ? 'left' : 'right';
      }

      const maxSpeed = PLAYER.MAX_SPEED * speedMultiplier;
      const targetVx = moveInput.x * maxSpeed;
      const targetVy = moveInput.y * maxSpeed;
      this.vx = approach(this.vx, targetVx, accel * dt);
      this.vy = approach(this.vy, targetVy, accel * dt);
    } else {
      this.vx = approach(this.vx, 0, decel * dt);
      this.vy = approach(this.vy, 0, decel * dt);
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

    const speedSq = this.vx * this.vx + this.vy * this.vy;
    this.isMoving = speedSq > 4;

    if (this.isMoving) {
      this.idleTimer = 0;
      this.idleFrame = 0;
      this.walkTimer += dt * PLAYER.WALK_ANIM_FPS * (isMounted ? 1.25 : 1);
      this.walkFrame = (Math.floor(this.walkTimer) % 4) as 0 | 1 | 2 | 3;

      if (!prefersReducedMotion()) {
        this.dustSpawnTimer += dt;
        if (this.dustSpawnTimer >= PLAYER.DUST_INTERVAL) {
          this.dustSpawnTimer -= PLAYER.DUST_INTERVAL;
          const groundY = this.getSortY();
          this.dustPuffs.push({
            x: Math.round(this.x + PLAYER.SPRITE_WIDTH / 2 - 4),
            y: Math.round(groundY - 5),
            age: 0,
          });
        }
      }
    } else {
      this.walkTimer = 0;
      this.walkFrame = 0;
      this.dustSpawnTimer = PLAYER.DUST_INTERVAL * 0.75;
      this.idleTimer += dt * PLAYER.IDLE_ANIM_FPS;
      this.idleFrame = (Math.floor(this.idleTimer) % 2) as 0 | 1;
    }

    for (let i = this.dustPuffs.length - 1; i >= 0; i--) {
      this.dustPuffs[i].age += dt;
      if (this.dustPuffs[i].age >= PLAYER.DUST_DURATION) {
        this.dustPuffs.splice(i, 1);
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    assets: AssetLoader,
    hairVariant: HairVariant = 'none',
    activeMount: MountDef | null = null,
  ): void {
    // 1. Walk dust puffs right at the ground baseline
    for (const puff of this.dustPuffs) {
      const progress = puff.age / PLAYER.DUST_DURATION;
      const frame = progress < 0.34 ? 0 : progress < 0.7 ? 1 : 2;
      assets.draw(ctx, `fx.dust.${frame}`, puff.x, puff.y);
    }

    if (activeMount) {
      const groundY = Math.round(this.getSortY());
      const mountX = Math.round(
        this.x + (PLAYER.SPRITE_WIDTH - MOUNT_SPRITE_WIDTH) / 2,
      );
      // Bottom-aligned mount hooves (row 25) land directly inside mount.shadow at groundY
      const mountY = groundY - MOUNT_SPRITE_HEIGHT;
      assets.draw(ctx, 'mount.shadow', mountX + 2, groundY - 4);

      if (this.facing === 'down' || this.facing === 'up') {
        const verticalFrame = !this.isMoving
          ? 0
          : this.walkFrame === 0
            ? 1
            : this.walkFrame === 2
              ? 2
              : 0;
        const strideDip = verticalFrame !== 0 ? 1 : 0;

        assets.draw(
          ctx,
          `mount.${activeMount.id}.${this.facing}.${verticalFrame}`,
          mountX,
          mountY,
        );

        const riderX = Math.round(this.x);
        const riderY = Math.round(
          mountY + activeMount.saddleYVertical - 16 + strideDip,
        );

        // Pair of straddling chibi boots gripping the mount's left and right flanks
        const bootY = riderY + 16;
        for (const bootX of [mountX + 7, mountX + 18]) {
          ctx.fillStyle = PALETTE.INK;
          ctx.fillRect(bootX, bootY, 3, 4);
          ctx.fillStyle = PALETTE.WHITE;
          ctx.fillRect(bootX + 1, bootY + 1, 1, 1);
          ctx.fillStyle = PALETTE.LAVENDER;
          ctx.fillRect(bootX + 1, bootY + 2, 1, 1);
        }

        assets.drawCropped(
          ctx,
          `player.base.${this.facing}.idle.0`,
          riderX,
          riderY,
          PLAYER.SPRITE_WIDTH,
          18,
        );
        if (hairVariant !== 'none') {
          assets.drawCropped(
            ctx,
            `player.hair.${hairVariant}.${this.facing}.idle.0`,
            riderX,
            riderY,
            PLAYER.SPRITE_WIDTH,
            18,
          );
        }

        if (this.facing === 'down') {
          // Front head/snout/ears/beak sits in front of the rider's lap & torso
          assets.draw(ctx, `mount.${activeMount.id}.down.head`, mountX, mountY);
        } else {
          // Tail wags subtly on the mount's hindquarters in front of the rider's back
          const wagX =
            verticalFrame === 1 ? -1 : verticalFrame === 2 ? 1 : 0;
          assets.draw(
            ctx,
            `mount.${activeMount.id}.up.tail`,
            mountX + wagX,
            mountY,
          );
        }
        return;
      }

      const sideFrame = this.isMoving ? this.walkFrame % 2 : 0;
      assets.draw(
        ctx,
        `mount.${activeMount.id}.${this.horizontalFacing}.${sideFrame}`,
        mountX,
        mountY,
      );

      // Seat chibi squarely behind neck/ears with lower torso overlapping the saddle (zero air gap)
      const seatShiftX =
        this.horizontalFacing === 'left'
          ? activeMount.saddleOffsetX
          : -activeMount.saddleOffsetX;
      const riderX = Math.round(this.x + seatShiftX);
      const strideDip = this.isMoving && sideFrame === 1 ? 1 : 0;
      const riderY = Math.round(mountY + activeMount.saddleY - 16 + strideDip);
      const riderFace: Direction = this.horizontalFacing;

      assets.drawCropped(
        ctx,
        `player.base.${riderFace}.idle.0`,
        riderX,
        riderY,
        PLAYER.SPRITE_WIDTH,
        18,
      );
      if (hairVariant !== 'none') {
        assets.drawCropped(
          ctx,
          `player.hair.${hairVariant}.${riderFace}.idle.0`,
          riderX,
          riderY,
          PLAYER.SPRITE_WIDTH,
          18,
        );
      }

      // Seated side-leg straddling the mount's flank
      const legX = riderX + 6;
      const legY = riderY + 17;
      ctx.fillStyle = PALETTE.INK;
      ctx.fillRect(legX, legY, 4, 4);
      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(legX + 1, legY, 2, 2);
      ctx.fillStyle = PALETTE.LAVENDER;
      ctx.fillRect(legX + 1, legY + 2, 2, 1);
      return;
    }

    // Standard walking chibi
    assets.draw(ctx, 'player.shadow', this.x, this.y + 17);

    const state = this.isMoving ? 'walk' : 'idle';
    const frame = this.isMoving ? this.walkFrame : this.idleFrame;

    assets.draw(ctx, `player.base.${this.facing}.${state}.${frame}`, this.x, this.y);
    if (hairVariant !== 'none') {
      assets.draw(
        ctx,
        `player.hair.${hairVariant}.${this.facing}.${state}.${frame}`,
        this.x,
        this.y,
      );
    }
  }
}

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
}
