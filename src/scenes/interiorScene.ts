/**
 * Interior Room Scene — Content-Complete Rooms for:
 * - "About Me" (`about`, Coral #E8735A): Bookshelf, Desk, Framed Photo, Plant, Noticeboard
 * - "My Work" (`work`, Indigo #5B5BD6): Curated gallery adapting cleanly for 2..8 projects
 * - "How I Use AI" (`ai`, Mint #3FC1A5): Workshop props mapped 1:1 to `CONTENT.aiWorkflow[]`
 *
 * All props/frames are generated from `src/content.ts`, show "Press E" bubbles,
 * mark themselves with a visited tick (`✓`) once inspected, and open the reusable Panel.
 * Walking onto the door mat or pressing Esc returns to the village in front of the house.
 */

import {
  GAME,
  HouseSceneId,
  INTERIOR,
  PALETTE,
  PLAYER,
} from '../constants';
import { CONTENT } from '../content';
import {
  findActiveInteractable,
  Interactable,
} from '../entities/interactable';
import { Player } from '../entities/player';
import { Camera } from '../systems/camera';
import { Rect, rectsOverlap, WorldBounds } from '../systems/collision';
import { Scene, SceneContext, SceneEnterPayload, SpawnPoint } from './scene';

interface RoomPropPlacement {
  readonly id: string;
  readonly spriteKey: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly label: string;
  readonly solid: Rect | null;
  readonly isGalleryFrame?: boolean;
}

export class InteriorScene implements Scene {
  public readonly id: HouseSceneId;
  private readonly ctx: SceneContext;
  private readonly camera = new Camera();
  private readonly player: Player;

  private readonly cols: number;
  private readonly rows: number;
  private readonly wallTopTiles: number;
  private readonly roomWidth: number;
  private readonly roomHeight: number;
  private readonly bounds: WorldBounds;
  private readonly doorMatRect: Rect;

  private readonly props: RoomPropPlacement[] = [];
  private readonly solids: Rect[] = [];
  private readonly interactables: Interactable[] = [];
  private readonly visitedIds = new Set<string>();

  private returnSpawn: SpawnPoint | undefined;
  private activeInteractable: Interactable | null = null;
  private exitTriggered = false;
  private canTriggerMatExit = false;

  constructor(ctx: SceneContext, id: HouseSceneId) {
    this.ctx = ctx;
    this.id = id;

    // Room dimensions adapt to room type & content count (e.g., 2..8 projects in My Work)
    if (id === 'work') {
      const count = Math.max(2, Math.min(8, CONTENT.projects.length));
      const neededWidth =
        count * INTERIOR.FRAME_WIDTH +
        (count - 1) * INTERIOR.FRAME_GAP +
        GAME.TILE_SIZE * 4;
      this.cols = Math.max(INTERIOR.COLS, Math.ceil(neededWidth / GAME.TILE_SIZE));
      this.rows = INTERIOR.ROWS;
      this.wallTopTiles = INTERIOR.GALLERY_WALL_TOP_TILES;
    } else if (id === 'ai') {
      const stagesPerRow = Math.max(3, Math.ceil(CONTENT.aiWorkflow.length / 2));
      const neededCols = stagesPerRow * 4 + 6;
      this.cols = Math.max(18, neededCols);
      this.rows = 11;
      this.wallTopTiles = INTERIOR.WALL_TOP_TILES;
    } else {
      this.cols = INTERIOR.COLS;
      this.rows = INTERIOR.ROWS;
      this.wallTopTiles = INTERIOR.WALL_TOP_TILES;
    }

    this.roomWidth = this.cols * GAME.TILE_SIZE;
    this.roomHeight = this.rows * GAME.TILE_SIZE;
    this.camera.setBounds(this.roomWidth, this.roomHeight);

    this.bounds = {
      minX: INTERIOR.WALL_EDGE_TILES * GAME.TILE_SIZE,
      minY: this.wallTopTiles * GAME.TILE_SIZE,
      maxX: this.roomWidth - INTERIOR.WALL_EDGE_TILES * GAME.TILE_SIZE,
      maxY: this.roomHeight - INTERIOR.WALL_EDGE_TILES * GAME.TILE_SIZE,
    };

    const matX = Math.round((this.roomWidth - INTERIOR.MAT_WIDTH) / 2);
    const matY = this.bounds.maxY - INTERIOR.MAT_HEIGHT;
    this.doorMatRect = {
      x: matX,
      y: matY,
      w: INTERIOR.MAT_WIDTH,
      h: INTERIOR.MAT_HEIGHT,
    };

    const spawnX = Math.round((this.roomWidth - PLAYER.SPRITE_WIDTH) / 2);
    const spawnY = Math.round(
      matY - PLAYER.HITBOX_OFFSET_Y - PLAYER.HITBOX_HEIGHT - 8,
    );
    this.player = new Player(spawnX, spawnY, 'up');

    if (id === 'about') {
      this.buildAboutRoom();
    } else if (id === 'work') {
      this.buildWorkGallery();
    } else {
      this.buildAiWorkshop();
    }
  }

  public onEnter(payload?: SceneEnterPayload): void {
    this.returnSpawn = payload?.returnSpawn;
    this.exitTriggered = false;
    this.canTriggerMatExit = false;
    this.activeInteractable = null;

    const spawnX = Math.round((this.roomWidth - PLAYER.SPRITE_WIDTH) / 2);
    const spawnY = Math.round(
      this.doorMatRect.y - PLAYER.HITBOX_OFFSET_Y - PLAYER.HITBOX_HEIGHT - 8,
    );
    this.player.setPosition(spawnX, spawnY, 'up');

    const center = this.player.getCenter();
    this.camera.snapTo(center.x, center.y);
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
    if (this.exitTriggered) return;

    // Esc exits the room (Panel captures Esc first when open)
    if (this.ctx.input.consumeEscape()) {
      this.triggerExit();
      return;
    }

    const move = this.ctx.input.getMovementVector();
    this.player.update(dt, move, this.solids, this.bounds);

    const center = this.player.getCenter();
    this.camera.follow(center.x, center.y, dt);

    // Door mat exit check (require at least one frame off-mat before arming)
    const onMat = rectsOverlap(this.player.getHitbox(), this.doorMatRect);
    if (!onMat) {
      this.canTriggerMatExit = true;
    } else if (this.canTriggerMatExit) {
      this.triggerExit();
      return;
    }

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

    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // 1. Room walls & floor
    const wallKey = `tile.interior.wall.${this.id}`;
    const floorKey = `tile.interior.floor.${this.id}`;

    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const isWall =
          row < this.wallTopTiles ||
          row >= this.rows - INTERIOR.WALL_EDGE_TILES ||
          col < INTERIOR.WALL_EDGE_TILES ||
          col >= this.cols - INTERIOR.WALL_EDGE_TILES;
        this.ctx.assets.draw(
          ctx,
          isWall ? wallKey : floorKey,
          col * GAME.TILE_SIZE,
          row * GAME.TILE_SIZE,
        );
      }
    }

    // Crisp floor border
    ctx.strokeStyle = PALETTE.INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(
      this.bounds.minX - 1,
      this.bounds.minY - 1,
      this.bounds.maxX - this.bounds.minX + 2,
      this.bounds.maxY - this.bounds.minY + 2,
    );

    // 2. Exit door mat
    this.ctx.assets.draw(
      ctx,
      `interior.doormat.${this.id}`,
      this.doorMatRect.x,
      this.doorMatRect.y,
    );

    ctx.save();
    ctx.font = 'bold 6px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.INK;
    ctx.fillText(
      'EXIT',
      Math.round(this.doorMatRect.x + this.doorMatRect.w / 2),
      this.bounds.maxY + 8,
    );
    ctx.restore();

    // 3. Wall-mounted gallery frames (drawn behind player)
    const floorProps: RoomPropPlacement[] = [];
    for (const prop of this.props) {
      if (prop.isGalleryFrame) {
        this.renderGalleryFrame(ctx, prop);
      } else {
        floorProps.push(prop);
      }
    }

    // 4. Y-sorted floor props + player
    type DrawItem = { sortY: number; draw: () => void };
    const drawList: DrawItem[] = [
      {
        sortY: this.player.getSortY(),
        draw: () => this.player.render(ctx, this.ctx.assets),
      },
      ...floorProps.map((prop) => ({
        sortY: prop.y + prop.height,
        draw: () => this.renderFloorProp(ctx, prop),
      })),
    ];

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) {
      item.draw();
    }

    // 5. Interaction prompt bubbles on top
    for (const item of this.interactables) {
      item.renderPrompt(ctx);
    }

    ctx.restore();
  }

  private renderGalleryFrame(
    ctx: CanvasRenderingContext2D,
    prop: RoomPropPlacement,
  ): void {
    // Subtle overhead gallery light beam
    ctx.save();
    ctx.fillStyle = PALETTE.WHITE;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.moveTo(prop.x + 4, prop.y - 6);
    ctx.lineTo(prop.x + prop.width - 4, prop.y - 6);
    ctx.lineTo(prop.x + prop.width + 2, prop.y + prop.height + 10);
    ctx.lineTo(prop.x - 2, prop.y + prop.height + 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Overhead lighting strip
    this.ctx.assets.draw(ctx, 'interior.lightstrip', prop.x + 2, prop.y - 8);

    // Framed picture
    this.ctx.assets.draw(ctx, prop.spriteKey, prop.x, prop.y);

    // Curated white plaque underneath frame (clear of floor border)
    this.drawPropPlaque(
      ctx,
      Math.round(prop.x + prop.width / 2),
      prop.y + prop.height + 6,
      prop.label,
    );

    if (this.visitedIds.has(prop.id)) {
      this.ctx.assets.draw(ctx, 'ui.visitedTick', prop.x + prop.width - 6, prop.y - 3);
    }
  }

  private renderFloorProp(
    ctx: CanvasRenderingContext2D,
    prop: RoomPropPlacement,
  ): void {
    this.ctx.assets.draw(ctx, prop.spriteKey, prop.x, prop.y);

    this.drawPropPlaque(
      ctx,
      Math.round(prop.x + prop.width / 2),
      prop.y + prop.height + 5,
      prop.label,
    );

    if (this.visitedIds.has(prop.id)) {
      this.ctx.assets.draw(ctx, 'ui.visitedTick', prop.x + prop.width - 6, prop.y - 3);
    }
  }

  private drawPropPlaque(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    text: string,
  ): void {
    ctx.save();
    ctx.font = 'bold 5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const label = text.length > 13 ? `${text.slice(0, 11)}..` : text;
    const w = Math.ceil(ctx.measureText(label).width) + 6;
    const x = Math.round(centerX - w / 2);
    const y = Math.round(centerY - 4);

    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(x - 1, y - 1, w + 2, 9);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(x, y, w, 7);
    ctx.fillStyle = PALETTE.INK;
    ctx.fillText(label, centerX, y + 4);
    ctx.restore();
  }

  private triggerExit(): void {
    this.exitTriggered = true;
    this.ctx.transitionTo(
      'village',
      { spawn: this.returnSpawn },
      this.getTransitionFocus(),
    );
  }

  /* --- Room Builders (All Driven by CONTENT) --- */

  private buildAboutRoom(): void {
    const sections = CONTENT.about.sections;
    // Curated cozy slots (north wall row + left/right floor bays; extra items auto-flow)
    const presetSlots: readonly { x: number; y: number }[] = [
      { x: 34, y: 36 },
      { x: 34, y: 88 },
      { x: 114, y: 36 },
      { x: 194, y: 88 },
      { x: 194, y: 36 },
    ];

    sections.forEach((section, index) => {
      const slot = presetSlots[index] ?? {
        x: 42 + ((index * 52) % (this.roomWidth - 96)),
        y: 66,
      };

      const solid: Rect = {
        x: slot.x + 2,
        y: slot.y + 6,
        w: INTERIOR.PROP_WIDTH - 4,
        h: INTERIOR.PROP_HEIGHT - 8,
      };

      this.props.push({
        id: section.id,
        spriteKey: `prop.${section.propKind}`,
        x: slot.x,
        y: slot.y,
        width: INTERIOR.PROP_WIDTH,
        height: INTERIOR.PROP_HEIGHT,
        label: section.propLabel,
        solid,
      });
      this.solids.push(solid);

      const centerX = slot.x + INTERIOR.PROP_WIDTH / 2;
      const triggerY = slot.y + INTERIOR.PROP_HEIGHT + 6;

      this.interactables.push(
        new Interactable({
          id: section.id,
          triggerX: centerX,
          triggerY,
          promptX: centerX,
          promptY: slot.y + 2,
          radius: 26,
          label: 'Press E',
          onInteract: () => {
            this.visitedIds.add(section.id);
            this.ctx.openPanel({ kind: 'about', section });
          },
        }),
      );
    });
  }

  private buildWorkGallery(): void {
    const projects = CONTENT.projects;
    const count = projects.length;
    if (count === 0) return;

    const totalWidth =
      count * INTERIOR.FRAME_WIDTH + (count - 1) * INTERIOR.FRAME_GAP;
    const startX = Math.round((this.roomWidth - totalWidth) / 2);
    const frameY = 14;

    projects.forEach((project, index) => {
      const fx = startX + index * (INTERIOR.FRAME_WIDTH + INTERIOR.FRAME_GAP);
      const propId = `project-${project.id}`;

      this.props.push({
        id: propId,
        spriteKey: 'interior.frame',
        x: fx,
        y: frameY,
        width: INTERIOR.FRAME_WIDTH,
        height: INTERIOR.FRAME_HEIGHT,
        label: project.title,
        solid: null,
        isGalleryFrame: true,
      });

      const centerX = fx + INTERIOR.FRAME_WIDTH / 2;
      const triggerY = this.bounds.minY + 8;

      this.interactables.push(
        new Interactable({
          id: propId,
          triggerX: centerX,
          triggerY,
          promptX: centerX,
          promptY: frameY + 6,
          radius: 24,
          label: 'Press E',
          onInteract: () => {
            this.visitedIds.add(propId);
            this.ctx.openPanel({ kind: 'project', project });
          },
        }),
      );
    });
  }

  private buildAiWorkshop(): void {
    const stages = CONTENT.aiWorkflow;
    const count = stages.length;
    if (count === 0) return;

    // Arrange workshop stations in 1 row (<= 3 stages) or 2 balanced rows (4+ stages)
    const topCount = count <= 3 ? count : Math.ceil(count / 2);
    const bottomCount = count - topCount;
    const walkableW = this.bounds.maxX - this.bounds.minX;

    const placeRow = (
      rowStages: readonly (typeof stages)[number][],
      rowStartIndex: number,
      y: number,
    ): void => {
      if (rowStages.length === 0) return;
      const step = walkableW / (rowStages.length + 1);
      rowStages.forEach((stage, i) => {
        const centerX = Math.round(this.bounds.minX + step * (i + 1));
        const x = Math.round(centerX - INTERIOR.PROP_WIDTH / 2);
        const propId = `ai-${stage.id}`;
        const solid: Rect = {
          x: x + 2,
          y: y + 6,
          w: INTERIOR.PROP_WIDTH - 4,
          h: INTERIOR.PROP_HEIGHT - 8,
        };

        this.props.push({
          id: propId,
          spriteKey: `prop.${stage.propKind}`,
          x,
          y,
          width: INTERIOR.PROP_WIDTH,
          height: INTERIOR.PROP_HEIGHT,
          label: `${rowStartIndex + i + 1}. ${stage.stage.split(' ')[0].toUpperCase()}`,
          solid,
        });
        this.solids.push(solid);

        this.interactables.push(
          new Interactable({
            id: propId,
            triggerX: centerX,
            triggerY: y + INTERIOR.PROP_HEIGHT + 6,
            promptX: centerX,
            promptY: y + 2,
            radius: 26,
            label: 'Press E',
            onInteract: () => {
              this.visitedIds.add(propId);
              this.ctx.openPanel({ kind: 'ai', stage });
            },
          }),
        );
      });
    };

    placeRow(stages.slice(0, topCount), 0, 38);
    if (bottomCount > 0) {
      placeRow(stages.slice(topCount), topCount, 90);
    }
  }
}
