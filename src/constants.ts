/**
 * Centralised named constants for resolution, timing, physics, layout, and palette.
 * Keeps all tunable values in one place with no magic numbers scattered across systems.
 */

export const GAME = {
  /** Logical internal canvas width in pixels. */
  WIDTH: 320,
  /** Logical internal canvas height in pixels. */
  HEIGHT: 180,
  /** Fixed simulation rate (frames per second). */
  FPS: 60,
  /** Fixed timestep duration in seconds. */
  FIXED_DT: 1 / 60,
  /** Maximum frame delta (seconds) to avoid spiral-of-death after tab switches. */
  MAX_FRAME_DT: 0.1,
  /** Base tile size in pixels. */
  TILE_SIZE: 16,
} as const;

/**
 * Core 5-colour base palette + 3 room accent colours introduced in Stage 2.
 */
export const PALETTE = {
  INK: '#14121F',
  WHITE: '#FFFFFF',
  LAVENDER: '#B8B5E6',
  SAGE: '#8FBF8A',
  SAND: '#E8D8B0',
  /** About Me room warm coral accent. */
  CORAL: '#E8735A',
  /** My Work gallery indigo accent. */
  INDIGO: '#5B5BD6',
  /** How I Use AI workshop mint accent. */
  MINT: '#3FC1A5',
} as const;

export const PLAYER = {
  /** Sprite bounding dimensions (matches 16x24 chibi reference). */
  SPRITE_WIDTH: 16,
  SPRITE_HEIGHT: 24,
  /** Foot-level collision box relative to sprite top-left (allows walking behind roofs/canopies). */
  HITBOX_OFFSET_X: 3,
  HITBOX_OFFSET_Y: 16,
  HITBOX_WIDTH: 10,
  HITBOX_HEIGHT: 7,
  /** Max movement speed in pixels per second. */
  MAX_SPEED: 72,
  /** Acceleration rate in pixels per second^2 (snappy with slight weight). */
  ACCEL: 540,
  /** Friction / deceleration rate in pixels per second^2. */
  DECEL: 680,
  /** Minimum velocity threshold below which player snaps to 0. */
  STOP_EPSILON: 1.5,
  /** Walk animation cycle speed (cycles per second). */
  WALK_ANIM_FPS: 7,
} as const;

export const CAMERA = {
  /** Exponential smoothing factor per second (higher = snappier follow). */
  FOLLOW_SPEED: 8.5,
} as const;

export const INTERACT = {
  /** Default interaction trigger radius in pixels. */
  DEFAULT_RADIUS: 20,
  /** Ease-in/out duration for the "Press E" prompt bubble (seconds). */
  PROMPT_FADE_DURATION: 0.16,
  /** Vertical bob amplitude in pixels. */
  PROMPT_BOB_AMPLITUDE: 1.8,
  /** Vertical bob frequency in radians per second. */
  PROMPT_BOB_SPEED: 5.5,
  /** Distance above the anchor point where the bubble floats. */
  PROMPT_OFFSET_Y: 14,
} as const;

export const TRANSITION = {
  /** Duration of the closing iris wipe (seconds). */
  CLOSE_DURATION: 0.28,
  /** Brief dark hold between scenes (seconds). */
  HOLD_DURATION: 0.06,
  /** Duration of the opening iris wipe (seconds). */
  OPEN_DURATION: 0.28,
  /** Maximum iris radius large enough to cover the 320x180 diagonal. */
  MAX_RADIUS: 210,
} as const;

export const VILLAGE = {
  /** Village map dimensions in tiles (30x20 = 480x320 px, larger than 320x180 so camera scrolls). */
  COLS: 30,
  ROWS: 20,
  /** House sprite dimensions (3/4 top-down proportions matching reference). */
  HOUSE_WIDTH: 64,
  HOUSE_HEIGHT: 60,
  /** Solid footprint height at the bottom of a house (roof above is walkable behind). */
  HOUSE_SOLID_TOP_OFFSET: 24,
  /** Tree sprite dimensions. */
  TREE_WIDTH: 24,
  TREE_HEIGHT: 32,
  /** Tree trunk solid footprint offsets. */
  TREE_SOLID_OFFSET_X: 5,
  TREE_SOLID_OFFSET_Y: 20,
  TREE_SOLID_WIDTH: 14,
  TREE_SOLID_HEIGHT: 10,
  /** Fence segment dimensions. */
  FENCE_WIDTH: 16,
  FENCE_HEIGHT: 12,
} as const;

export const INTERIOR = {
  /** Default interior room dimensions in tiles (16x10 = 256x160 px). */
  COLS: 16,
  ROWS: 10,
  /** Top wall thickness in tiles (2.5 tiles = 40px -> 3 tiles = 48px? Keep 2 tiles = 32px for cosy walls, 3 for gallery lighting). */
  WALL_TOP_TILES: 2,
  /** Gallery north wall height in tiles (extra room for overhead lighting strip + frame + plaque). */
  GALLERY_WALL_TOP_TILES: 3,
  /** Side & bottom wall thickness in tiles. */
  WALL_EDGE_TILES: 1,
  /** Framed project artwork sprite dimensions. */
  FRAME_WIDTH: 28,
  FRAME_HEIGHT: 20,
  /** Horizontal spacing between gallery frames on the back wall. */
  FRAME_GAP: 20,
  /** Door mat width/height in pixels. */
  MAT_WIDTH: 24,
  MAT_HEIGHT: 10,
  /** Standard placeholder furniture prop dimensions. */
  PROP_WIDTH: 28,
  PROP_HEIGHT: 22,
} as const;

export type SceneId = 'title' | 'village' | 'about' | 'work' | 'ai';
export type HouseSceneId = 'about' | 'work' | 'ai';

export const SCENE_LABELS: Record<SceneId, string> = {
  title: 'Title',
  village: 'Village',
  about: 'About Me',
  work: 'My Work',
  ai: 'How I Use AI',
};

export const HOUSE_ACCENTS: Record<HouseSceneId, string> = {
  about: PALETTE.CORAL,
  work: PALETTE.INDIGO,
  ai: PALETTE.MINT,
};

export type Direction = 'down' | 'up' | 'left' | 'right';
