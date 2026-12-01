/**
 * Village Scene — 2D top-down pixel-art hub.
 *
 * Features:
 * - Tile map (30x20 tiles = 480x320 px) with sage grass, sand path, treeline border,
 *   interior clearing trees, and wooden fences.
 * - Three houses with readable signs: "ABOUT ME", "MY WORK", "HOW I USE AI".
 * - Y-sorting of player, houses, trees, and fences so the player walks behind roofs
 *   and canopies and in front of lower walls and trunks.
 * - Smoothly lerped camera clamped to map bounds.
 * - Door proximity "Press E" prompt bubbles with iris-wipe transitions into interiors.
 */

import {
  GAME,
  PALETTE,
  PLAYER,
  SceneId,
  VILLAGE,
} from '../constants';
import {
  findActiveInteractable,
  Interactable,
} from '../entities/interactable';
import { Player } from '../entities/player';
import { StaticProp, YSortable } from '../entities/prop';
import { Camera } from '../systems/camera';
import { Rect, WorldBounds } from '../systems/collision';
import { Scene, SceneContext, SceneEnterPayload, SpawnPoint } from './scene';

const TILE_GRASS_A = 0;
const TILE_GRASS_B = 1;
const TILE_PATH = 2;

const MAP_WIDTH = VILLAGE.COLS * GAME.TILE_SIZE;
const MAP_HEIGHT = VILLAGE.ROWS * GAME.TILE_SIZE;

const DEFAULT_SPAWN: SpawnPoint = {
  x: 14 * GAME.TILE_SIZE,
  y: 13 * GAME.TILE_SIZE,
  facing: 'up',
};

interface HouseDef {
  readonly id: SceneId;
  readonly label: string;
  readonly spriteKey: string;
  readonly tileX: number;
  readonly tileY: number;
}

const HOUSE_DEFS: readonly HouseDef[] = [
  {
    id: 'about',
    label: 'ABOUT ME',
    spriteKey: 'village.house.about',
    tileX: 4,
    tileY: 6,
  },
  {
    id: 'work',
    label: 'MY WORK',
    spriteKey: 'village.house.work',
    tileX: 13,
    tileY: 4,
  },
  {
    id: 'ai',
    label: 'HOW I USE AI',
    spriteKey: 'village.house.ai',
    tileX: 22,
    tileY: 6,
  },
];

export class VillageScene implements Scene {
  public readonly id = 'village' as const;
  private readonly ctx: SceneContext;
  private readonly camera = new Camera();
  private readonly player: Player;

  private readonly tiles: number[][] = [];
  private readonly props: StaticProp[] = [];
  private readonly solids: Rect[] = [];
  private readonly interactables: Interactable[] = [];
  private readonly bounds: WorldBounds = {
    minX: GAME.TILE_SIZE,
    minY: GAME.TILE_SIZE * 2,
    maxX: MAP_WIDTH - GAME.TILE_SIZE,
    maxY: MAP_HEIGHT - GAME.TILE_SIZE,
  };

  private activeInteractable: Interactable | null = null;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
    this.player = new Player(DEFAULT_SPAWN.x, DEFAULT_SPAWN.y, DEFAULT_SPAWN.facing);
    this.camera.setBounds(MAP_WIDTH, MAP_HEIGHT);

    this.buildTileMap();
    this.buildWorldProps();
  }

  public onEnter(payload?: SceneEnterPayload): void {
    const spawn = payload?.spawn ?? DEFAULT_SPAWN;
    this.player.setPosition(spawn.x, spawn.y, spawn.facing ?? 'down');
    const center = this.player.getCenter();
    this.camera.snapTo(center.x, center.y);
    this.activeInteractable = null;
  }

  public onExit(): void {
    this.activeInteractable = null;
  }

  public getTransitionFocus(): { x: number; y: number } {
    const center = this.player.getCenter();
    const cam = this.camera.getRenderOffset();
    return {
      x: center.x - cam.x,
      y: center.y - cam.y,
    };
  }

  public update(dt: number): void {
    const move = this.ctx.input.getMovementVector();
    this.player.update(dt, move, this.solids, this.bounds);

    const center = this.player.getCenter();
    this.camera.follow(center.x, center.y, dt);

    this.activeInteractable = findActiveInteractable(
      this.interactables,
      center.x,
      center.y,
    );

    for (const item of this.interactables) {
      item.update(dt, item === this.activeInteractable);
    }

    if (this.activeInteractable && this.ctx.input.consumeInteract()) {
      this.activeInteractable.onInteract();
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const cam = this.camera.getRenderOffset();

    // Clear with ink
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // 1. Ground tile layer
    const startCol = Math.max(0, Math.floor(cam.x / GAME.TILE_SIZE));
    const endCol = Math.min(
      VILLAGE.COLS - 1,
      Math.ceil((cam.x + GAME.WIDTH) / GAME.TILE_SIZE),
    );
    const startRow = Math.max(0, Math.floor(cam.y / GAME.TILE_SIZE));
    const endRow = Math.min(
      VILLAGE.ROWS - 1,
      Math.ceil((cam.y + GAME.HEIGHT) / GAME.TILE_SIZE),
    );

    for (let row = startRow; row <= endRow; row++) {
      for (let col = startCol; col <= endCol; col++) {
        const tile = this.tiles[row][col];
        const key =
          tile === TILE_PATH
            ? 'tile.path'
            : tile === TILE_GRASS_B
              ? 'tile.grass.1'
              : 'tile.grass.0';
        this.ctx.assets.draw(ctx, key, col * GAME.TILE_SIZE, row * GAME.TILE_SIZE);
      }
    }

    // 2. Y-sorted entities (props + player)
    const renderables: YSortable[] = [...this.props, this.player];
    renderables.sort((a, b) => a.getSortY() - b.getSortY());

    for (const entity of renderables) {
      entity.render(ctx, this.ctx.assets);
    }

    // 3. Interaction prompt bubbles (rendered above everything in world space)
    for (const item of this.interactables) {
      item.renderPrompt(ctx);
    }

    ctx.restore();
  }

  private buildTileMap(): void {
    for (let row = 0; row < VILLAGE.ROWS; row++) {
      const rowData: number[] = [];
      for (let col = 0; col < VILLAGE.COLS; col++) {
        // Deterministic grass tuft speckle
        const isTuft = (row * 7 + col * 13) % 11 === 0;
        rowData.push(isTuft ? TILE_GRASS_B : TILE_GRASS_A);
      }
      this.tiles.push(rowData);
    }

    // Main horizontal village path across the clearing (rows 12..13)
    this.paintPathRect(5, 12, 24, 13);

    // Branch paths up to each of the 3 house front doors
    // Left house ("ABOUT ME") door around col 5
    this.paintPathRect(5, 10, 6, 12);
    // Center house ("MY WORK") door around col 14
    this.paintPathRect(14, 8, 15, 15);
    // Right house ("HOW I USE AI") door around col 23
    this.paintPathRect(23, 10, 24, 12);

    // Small welcoming plaza in the center of the clearing
    this.paintPathRect(13, 11, 16, 14);
  }

  private paintPathRect(c1: number, r1: number, c2: number, r2: number): void {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (r >= 0 && r < VILLAGE.ROWS && c >= 0 && c < VILLAGE.COLS) {
          this.tiles[r][c] = TILE_PATH;
        }
      }
    }
  }

  private buildWorldProps(): void {
    // --- 1. Three Portfolio Houses + Door Interactables ---
    for (const def of HOUSE_DEFS) {
      const hx = def.tileX * GAME.TILE_SIZE;
      const hy = def.tileY * GAME.TILE_SIZE;

      // Solid footprint covers lower wall only, so player can walk behind the peaked roof!
      const solid: Rect = {
        x: hx + 6,
        y: hy + VILLAGE.HOUSE_SOLID_TOP_OFFSET,
        w: VILLAGE.HOUSE_WIDTH - 12,
        h: VILLAGE.HOUSE_HEIGHT - VILLAGE.HOUSE_SOLID_TOP_OFFSET - 3,
      };

      const houseProp = new StaticProp({
        spriteKey: def.spriteKey,
        x: hx,
        y: hy,
        sortY: solid.y + solid.h,
        solid,
        signLabel: def.label,
      });

      this.props.push(houseProp);
      this.solids.push(solid);

      // Door center aligns with the placeholder front door (x + 23, y + 57)
      const doorCenterX = hx + 23;
      const doorTriggerY = hy + VILLAGE.HOUSE_HEIGHT + 2;
      const returnSpawn: SpawnPoint = {
        x: Math.round(doorCenterX - PLAYER.SPRITE_WIDTH / 2),
        y: Math.round(hy + VILLAGE.HOUSE_HEIGHT - PLAYER.HITBOX_OFFSET_Y + 4),
        facing: 'down',
      };

      this.interactables.push(
        new Interactable({
          id: `door-${def.id}`,
          triggerX: doorCenterX,
          triggerY: doorTriggerY,
          promptX: doorCenterX,
          promptY: hy + 40,
          radius: 20,
          label: 'Press E',
          onInteract: () => {
            this.ctx.transitionTo(
              def.id,
              { returnSpawn },
              this.getTransitionFocus(),
            );
          },
        }),
      );
    }

    // --- 2. Dense Treeline Border (cozy forest clearing feel) ---
    // Top treeline
    for (let x = 8; x <= MAP_WIDTH - 32; x += 26) {
      this.addTree(x, 6);
    }
    // Left & right border trees
    for (let y = 38; y <= MAP_HEIGHT - 44; y += 34) {
      this.addTree(4, y);
      this.addTree(MAP_WIDTH - 28, y);
    }
    // Bottom border trees (leaving a decorative gap near center)
    for (let x = 24; x <= MAP_WIDTH - 48; x += 30) {
      if (x > 195 && x < 265) continue;
      this.addTree(x, MAP_HEIGHT - 36);
    }

    // --- 3. Decorative Clearing Trees (great for testing Y-sorting!) ---
    this.addTree(164, 108);
    this.addTree(306, 108);
    this.addTree(88, 224);
    this.addTree(366, 224);

    // --- 4. Wooden Fences Framing the Clearing ---
    const fencePositions: readonly { x: number; y: number }[] = [
      // Left garden fence
      { x: 112, y: 214 },
      { x: 128, y: 214 },
      { x: 144, y: 214 },
      // Right garden fence
      { x: 312, y: 214 },
      { x: 328, y: 214 },
      { x: 344, y: 214 },
      // Small north-side decorative fences flanking My Work
      { x: 176, y: 152 },
      { x: 288, y: 152 },
    ];

    for (const pos of fencePositions) {
      this.addFence(pos.x, pos.y);
    }
  }

  private addTree(x: number, y: number): void {
    const solid: Rect = {
      x: x + VILLAGE.TREE_SOLID_OFFSET_X,
      y: y + VILLAGE.TREE_SOLID_OFFSET_Y,
      w: VILLAGE.TREE_SOLID_WIDTH,
      h: VILLAGE.TREE_SOLID_HEIGHT,
    };

    this.props.push(
      new StaticProp({
        spriteKey: 'village.tree',
        x,
        y,
        sortY: solid.y + solid.h,
        solid,
      }),
    );
    this.solids.push(solid);
  }

  private addFence(x: number, y: number): void {
    const solid: Rect = {
      x: x + 1,
      y: y + 4,
      w: VILLAGE.FENCE_WIDTH - 2,
      h: VILLAGE.FENCE_HEIGHT - 4,
    };

    this.props.push(
      new StaticProp({
        spriteKey: 'village.fence',
        x,
        y,
        sortY: solid.y + solid.h,
        solid,
      }),
    );
    this.solids.push(solid);
  }
}
