/**
 * Interior Room Scene (reused for "About Me", "My Work", and "How I Use AI").
 *
 * Features:
 * - Cozy centered placeholder room (floor tiles, walls, exit door mat).
 * - Walking onto the door mat OR pressing Esc transitions back to the village
 *   directly in front of the house the player entered.
 * - Inside "My Work" (`work`), automatically places one framed picture per entry
 *   in `CONTENT.projects`. Pressing E near a frame opens the HTML project panel.
 */

import {
  GAME,
  INTERIOR,
  PALETTE,
  PLAYER,
  SceneId,
} from '../constants';
import { CONTENT, ProjectContent } from '../content';
import {
  findActiveInteractable,
  Interactable,
} from '../entities/interactable';
import { Player } from '../entities/player';
import { Camera } from '../systems/camera';
import { Rect, rectsOverlap, WorldBounds } from '../systems/collision';
import { Scene, SceneContext, SceneEnterPayload, SpawnPoint } from './scene';

const ROOM_WIDTH = INTERIOR.COLS * GAME.TILE_SIZE;
const ROOM_HEIGHT = INTERIOR.ROWS * GAME.TILE_SIZE;

interface ProjectFramePlacement {
  readonly project: ProjectContent;
  readonly x: number;
  readonly y: number;
}

export class InteriorScene implements Scene {
  public readonly id: SceneId;
  private readonly ctx: SceneContext;
  private readonly camera = new Camera();
  private readonly player: Player;
  private readonly bounds: WorldBounds;
  private readonly doorMatRect: Rect;
  private readonly projectFrames: ProjectFramePlacement[] = [];
  private readonly interactables: Interactable[] = [];

  private returnSpawn: SpawnPoint | undefined;
  private activeInteractable: Interactable | null = null;
  private exitTriggered = false;
  /** Prevents immediate re-exit if player somehow overlaps the mat on frame 1. */
  private canTriggerMatExit = false;

  constructor(ctx: SceneContext, id: 'about' | 'work' | 'ai') {
    this.ctx = ctx;
    this.id = id;

    this.camera.setBounds(ROOM_WIDTH, ROOM_HEIGHT);

    // Walkable interior floor bounds (inside the walls)
    this.bounds = {
      minX: INTERIOR.WALL_EDGE_TILES * GAME.TILE_SIZE,
      minY: INTERIOR.WALL_TOP_TILES * GAME.TILE_SIZE,
      maxX: ROOM_WIDTH - INTERIOR.WALL_EDGE_TILES * GAME.TILE_SIZE,
      maxY: ROOM_HEIGHT - INTERIOR.WALL_EDGE_TILES * GAME.TILE_SIZE,
    };

    // Door mat placed at bottom-center of the walkable floor
    const matX = Math.round((ROOM_WIDTH - INTERIOR.MAT_WIDTH) / 2);
    const matY = this.bounds.maxY - INTERIOR.MAT_HEIGHT;
    this.doorMatRect = {
      x: matX,
      y: matY,
      w: INTERIOR.MAT_WIDTH,
      h: INTERIOR.MAT_HEIGHT,
    };

    // Default spawn slightly above the door mat facing into the room
    const spawnX = Math.round((ROOM_WIDTH - PLAYER.SPRITE_WIDTH) / 2);
    const spawnY = Math.round(matY - PLAYER.HITBOX_OFFSET_Y - PLAYER.HITBOX_HEIGHT - 8);
    this.player = new Player(spawnX, spawnY, 'up');

    if (this.id === 'work') {
      this.buildProjectGallery();
    }
  }

  public onEnter(payload?: SceneEnterPayload): void {
    this.returnSpawn = payload?.returnSpawn;
    this.exitTriggered = false;
    this.canTriggerMatExit = false;
    this.activeInteractable = null;

    const spawnX = Math.round((ROOM_WIDTH - PLAYER.SPRITE_WIDTH) / 2);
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

    // Esc returns to the village right outside this house
    if (this.ctx.input.consumeEscape()) {
      this.triggerExit();
      return;
    }

    const move = this.ctx.input.getMovementVector();
    this.player.update(dt, move, [], this.bounds);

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

    // Check interactables (project frames in "My Work")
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

    // Outer void in ink
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // 1. Room walls & floor
    for (let row = 0; row < INTERIOR.ROWS; row++) {
      for (let col = 0; col < INTERIOR.COLS; col++) {
        const isWall =
          row < INTERIOR.WALL_TOP_TILES ||
          row >= INTERIOR.ROWS - INTERIOR.WALL_EDGE_TILES ||
          col < INTERIOR.WALL_EDGE_TILES ||
          col >= INTERIOR.COLS - INTERIOR.WALL_EDGE_TILES;
        const key = isWall ? 'tile.interior.wall' : 'tile.interior.floor';
        this.ctx.assets.draw(ctx, key, col * GAME.TILE_SIZE, row * GAME.TILE_SIZE);
      }
    }

    // Crisp room outline
    ctx.strokeStyle = PALETTE.INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(
      INTERIOR.WALL_EDGE_TILES * GAME.TILE_SIZE - 1,
      INTERIOR.WALL_TOP_TILES * GAME.TILE_SIZE - 1,
      ROOM_WIDTH - INTERIOR.WALL_EDGE_TILES * GAME.TILE_SIZE * 2 + 2,
      ROOM_HEIGHT -
        (INTERIOR.WALL_TOP_TILES + INTERIOR.WALL_EDGE_TILES) * GAME.TILE_SIZE +
        2,
    );

    // 2. Exit door mat
    this.ctx.assets.draw(ctx, 'interior.doormat', this.doorMatRect.x, this.doorMatRect.y);

    // Subtle "EXIT" label on the bottom wall under the mat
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

    // 3. Framed project pictures on the back wall (My Work only)
    for (const frame of this.projectFrames) {
      this.ctx.assets.draw(ctx, 'interior.frame', frame.x, frame.y);

      // Crisp project title plaque directly below the frame (clear of the wall/floor border)
      ctx.save();
      ctx.font = 'bold 5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const shortTitle =
        frame.project.title.length > 14
          ? `${frame.project.title.slice(0, 12)}..`
          : frame.project.title;
      const centerX = Math.round(frame.x + INTERIOR.FRAME_WIDTH / 2);
      const labelY = frame.y + INTERIOR.FRAME_HEIGHT + 5;
      const labelW = Math.ceil(ctx.measureText(shortTitle).width) + 6;
      const labelX = Math.round(centerX - labelW / 2);

      ctx.fillStyle = PALETTE.WHITE;
      ctx.fillRect(labelX, labelY - 3, labelW, 7);
      ctx.fillStyle = PALETTE.INK;
      ctx.fillText(shortTitle, centerX, labelY + 0.5);
      ctx.restore();
    }

    // 4. Player
    this.player.render(ctx, this.ctx.assets);

    // 5. Interaction prompt bubbles
    for (const item of this.interactables) {
      item.renderPrompt(ctx);
    }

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

  /**
   * Dynamically lays out one framed picture per project in `CONTENT.projects`.
   * Adding a project to `content.ts` automatically adds a frame here.
   */
  private buildProjectGallery(): void {
    const projects = CONTENT.projects;
    const count = projects.length;
    if (count === 0) return;

    const totalWidth =
      count * INTERIOR.FRAME_WIDTH + (count - 1) * INTERIOR.FRAME_GAP;
    const startX = Math.round((ROOM_WIDTH - totalWidth) / 2);
    const frameY = 2;

    projects.forEach((project, index) => {
      const fx = startX + index * (INTERIOR.FRAME_WIDTH + INTERIOR.FRAME_GAP);
      this.projectFrames.push({ project, x: fx, y: frameY });

      const centerX = fx + INTERIOR.FRAME_WIDTH / 2;
      const triggerY = this.bounds.minY + 6;

      this.interactables.push(
        new Interactable({
          id: `project-${project.id}`,
          triggerX: centerX,
          triggerY,
          promptX: centerX,
          promptY: frameY + 12,
          radius: 22,
          label: 'Press E',
          onInteract: () => {
            this.ctx.openProjectPanel(project);
          },
        }),
      );
    });
  }
}
