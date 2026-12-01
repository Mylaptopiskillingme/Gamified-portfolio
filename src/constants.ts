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
 * 32-colour Art Bible Master Palette (strictly enforced across all sprites & canvas draws).
 */
export const PALETTE = {
  // Core & Chibi Body (4)
  INK: '#14121F',
  WHITE: '#FFFFFF',
  LAVENDER: '#B8B5E6',
  DEEP_LAVENDER: '#8C88C8',

  // Foliage & Grass (5)
  SUNLIT_SAGE: '#B5D99C',
  SAGE: '#8FBF8A',
  LUSH_GREEN: '#6FA876',
  DEEP_SAGE: '#4B8A66',
  PINE_SHADOW: '#2E5E4E',

  // Sand, Earth & Warm Wood (5)
  WARM_CREAM: '#F5ECD6',
  SAND: '#E8D8B0',
  WARM_WOOD: '#C8AE7D',
  BARK: '#946F48',
  DEEP_TIMBER: '#5E4234',

  // Stone & Pond Water (5)
  LIGHT_STONE: '#D2D1DE',
  MID_STONE: '#A9A8B8',
  DARK_STONE: '#717087',
  POND_SHIMMER: '#6CC5D9',
  POND_WATER: '#4799B8',

  // House & Room Accents (9)
  CORAL_LIGHT: '#F49C84',
  CORAL: '#E8735A',
  CORAL_SHADOW: '#B84B39',
  INDIGO_LIGHT: '#8888EE',
  INDIGO: '#5B5BD6',
  INDIGO_SHADOW: '#3B3B99',
  MINT_LIGHT: '#7CE0C8',
  MINT: '#3FC1A5',
  MINT_SHADOW: '#288C78',

  // Hair Variants & Warm Glow (4)
  HAIR_RED: '#D94A4A',
  HAIR_RED_DARK: '#9E2B35',
  HAIR_YELLOW: '#F2C94C',
  HAIR_YELLOW_DARK: '#C9942A',
} as const;

export const MASTER_PALETTE_HEX: ReadonlySet<string> = new Set(
  Object.values(PALETTE).map((hex) => hex.toUpperCase()),
);

export type HairVariant =
  | 'sunhat'
  | 'beanie'
  | 'cap'
  | 'lab'
  | 'spiky'
  | 'blonde';

export const HAIR_VARIANTS: readonly HairVariant[] = [
  'sunhat',
  'beanie',
  'cap',
  'lab',
  'spiky',
  'blonde',
];

export const CHARACTER_LABELS: Record<HairVariant, string> = {
  sunhat: 'SUNHAT',
  beanie: 'BEANIE',
  cap: 'SAILOR',
  lab: 'PROF',
  spiky: 'SCOUT',
  blonde: 'RIVAL',
};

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
  /** Idle breathing animation rate (frames per second). */
  IDLE_ANIM_FPS: 2.2,
  /** Walk animation cycle speed (frames per second). */
  WALK_ANIM_FPS: 8.5,
  /** Seconds between dust puffs while moving. */
  DUST_INTERVAL: 0.15,
  /** Lifetime of each dust puff in seconds. */
  DUST_DURATION: 0.3,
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
  /** Village map dimensions in tiles (34x24 = 544x384 px for 5 houses, plaza, pond & pasture). */
  COLS: 34,
  ROWS: 24,
  /** House sprite dimensions (72x72 3/4 top-down proportions). */
  HOUSE_WIDTH: 72,
  HOUSE_HEIGHT: 72,
  /** Solid footprint height at the bottom of a house (upper 34px roof is walkable behind). */
  HOUSE_SOLID_TOP_OFFSET: 34,
  /** Tree sprite dimensions (Oak & Pine). */
  TREE_WIDTH: 32,
  TREE_HEIGHT: 40,
  /** Tree trunk solid footprint offsets. */
  TREE_SOLID_OFFSET_X: 9,
  TREE_SOLID_OFFSET_Y: 27,
  TREE_SOLID_WIDTH: 14,
  TREE_SOLID_HEIGHT: 10,
  /** Fence segment dimensions. */
  FENCE_WIDTH: 16,
  FENCE_HEIGHT: 16,
  /** Water pond shimmer animation rate (frames per second). */
  WATER_SHIMMER_FPS: 1.8,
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
  /** Horizontal spacing between gallery frames on the back wall (leaves clear breathing room for plaques). */
  FRAME_GAP: 50,
  /** Door mat width/height in pixels. */
  MAT_WIDTH: 24,
  MAT_HEIGHT: 10,
  /** Standard placeholder furniture prop dimensions. */
  PROP_WIDTH: 28,
  PROP_HEIGHT: 22,
} as const;

export const COMPANIONS = {
  /** Starting wallet balance so visitors can adopt a pet or mount right away. */
  STARTER_COINS: 40,
  /** Coins awarded the first time a portfolio item is inspected. */
  INSPECT_REWARD_COINS: 10,
  /** Value of each collectible gold coin scattered around the village. */
  VILLAGE_COIN_VALUE: 5,
  /** Trailing distance maintained by following pets (pixels). */
  PET_FOLLOW_DISTANCE: 18,
  /** Speed boost applied when riding an equipped farm mount in the Village. */
  MOUNT_SPEED_MULTIPLIER: 1.48,
} as const;

export type HouseSceneId = 'about' | 'work' | 'ai' | 'petshop' | 'farm';
export type SceneId = 'title' | 'village' | HouseSceneId;

export const SCENE_LABELS: Record<SceneId, string> = {
  title: 'Title',
  village: 'Village',
  about: 'About Me',
  work: 'My Work',
  ai: 'How I Use AI',
  petshop: 'Pet Shop',
  farm: 'The Farm',
};

export const HOUSE_ACCENTS: Record<HouseSceneId, string> = {
  about: PALETTE.CORAL,
  work: PALETTE.INDIGO,
  ai: PALETTE.MINT,
  petshop: PALETTE.HAIR_YELLOW,
  farm: PALETTE.HAIR_RED,
};

export type Direction = 'down' | 'up' | 'left' | 'right';
