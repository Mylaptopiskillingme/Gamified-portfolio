/**
 * AABB Collision System.
 *
 * Resolves axis-separated movement against solid rectangles and world bounds
 * so the player slides smoothly along walls, houses, trees, and fences without snagging.
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface WorldBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

/**
 * Moves a hitbox by (dx, dy) with axis-separated AABB resolution and world clamping.
 * Returns the resolved top-left (x, y) of the hitbox and whether either axis collided.
 */
export function moveWithCollision(
  box: Rect,
  dx: number,
  dy: number,
  solids: readonly Rect[],
  bounds: WorldBounds,
): { x: number; y: number; hitX: boolean; hitY: boolean } {
  let nextX = box.x + dx;
  let nextY = box.y;
  let hitX = false;
  let hitY = false;

  // --- Resolve X axis ---
  if (nextX < bounds.minX) {
    nextX = bounds.minX;
    hitX = true;
  } else if (nextX + box.w > bounds.maxX) {
    nextX = bounds.maxX - box.w;
    hitX = true;
  }

  const xBox: Rect = { x: nextX, y: nextY, w: box.w, h: box.h };
  for (const solid of solids) {
    if (rectsOverlap(xBox, solid)) {
      if (dx > 0) {
        nextX = solid.x - box.w;
      } else if (dx < 0) {
        nextX = solid.x + solid.w;
      }
      hitX = true;
      break;
    }
  }

  // --- Resolve Y axis ---
  nextY = box.y + dy;
  if (nextY < bounds.minY) {
    nextY = bounds.minY;
    hitY = true;
  } else if (nextY + box.h > bounds.maxY) {
    nextY = bounds.maxY - box.h;
    hitY = true;
  }

  const yBox: Rect = { x: nextX, y: nextY, w: box.w, h: box.h };
  for (const solid of solids) {
    if (rectsOverlap(yBox, solid)) {
      if (dy > 0) {
        nextY = solid.y - box.h;
      } else if (dy < 0) {
        nextY = solid.y + solid.h;
      }
      hitY = true;
      break;
    }
  }

  return { x: nextX, y: nextY, hitX, hitY };
}
