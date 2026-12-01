/**
 * Smoothly lerping 2D Camera clamped to map bounds.
 *
 * When a map is smaller than the 320x180 viewport (e.g., cozy interior rooms),
 * the camera automatically centers the room in the viewport.
 */

import { CAMERA, GAME } from '../constants';

export class Camera {
  public x = 0;
  public y = 0;
  private mapWidth: number = GAME.WIDTH;
  private mapHeight: number = GAME.HEIGHT;

  /** Configure map dimensions for clamping. */
  public setBounds(mapWidth: number, mapHeight: number): void {
    this.mapWidth = mapWidth;
    this.mapHeight = mapHeight;
  }

  /** Immediately snap camera to target center (used on scene entry). */
  public snapTo(targetX: number, targetY: number): void {
    const clamped = this.computeClamped(targetX, targetY);
    this.x = clamped.x;
    this.y = clamped.y;
  }

  /** Smoothly follow target center using frame-rate-independent exponential lerp. */
  public follow(targetX: number, targetY: number, dt: number): void {
    const desired = this.computeClamped(targetX, targetY);
    const alpha = 1 - Math.exp(-CAMERA.FOLLOW_SPEED * dt);
    this.x += (desired.x - this.x) * alpha;
    this.y += (desired.y - this.y) * alpha;
  }

  /** Integer-snapped camera coordinates for crisp pixel-art rendering. */
  public getRenderOffset(): { x: number; y: number } {
    return {
      x: Math.round(this.x),
      y: Math.round(this.y),
    };
  }

  private computeClamped(targetX: number, targetY: number): { x: number; y: number } {
    let desiredX = targetX - GAME.WIDTH / 2;
    let desiredY = targetY - GAME.HEIGHT / 2;

    if (this.mapWidth <= GAME.WIDTH) {
      desiredX = -(GAME.WIDTH - this.mapWidth) / 2;
    } else {
      desiredX = Math.max(0, Math.min(desiredX, this.mapWidth - GAME.WIDTH));
    }

    if (this.mapHeight <= GAME.HEIGHT) {
      desiredY = -(GAME.HEIGHT - this.mapHeight) / 2;
    } else {
      desiredY = Math.max(0, Math.min(desiredY, this.mapHeight - GAME.HEIGHT));
    }

    return { x: desiredX, y: desiredY };
  }
}
