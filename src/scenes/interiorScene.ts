/**
 * Interior Room Scene — Content-Complete Rooms + Pet Shop & Farm:
 * - "About Me" (`about`, Coral #E8735A): Bookshelf, Desk, Framed Photo, Plant, Noticeboard
 * - "My Work" (`work`, Indigo #5B5BD6): Curated gallery adapting cleanly for 2..8 projects
 * - "How I Use AI" (`ai`, Mint #3FC1A5): Workshop props mapped 1:1 to `CONTENT.aiWorkflow[]`
 * - "Pet Shop" (`petshop`, Yellow #F2C94C): Adopt any of the 6 pixel dogs to follow you everywhere
 * - "The Farm" (`farm`, Red #D94A4A): Buy any of the 6 farm mounts to ride around the village
 *
 * Your equipped pixel pet follows you inside every room.
 */

import { drawPixelText, measurePixelText } from '../assets/pixelFont';
import {
  GAME,
  HouseSceneId,
  INTERIOR,
  PALETTE,
  PLAYER,
} from '../constants';
import {
  CONTENT,
  ExhibitTheme,
  ProjectContent,
} from '../content';
import {
  findActiveInteractable,
  Interactable,
} from '../entities/interactable';
import { PetFollower } from '../entities/petFollower';
import { Player } from '../entities/player';
import { Camera } from '../systems/camera';
import { Rect, rectsOverlap, WorldBounds } from '../systems/collision';
import { MOUNT_CATALOG, MountId, PET_CATALOG, PetId } from '../systems/companions';
import { prefersReducedMotion } from '../systems/motion';
import { Scene, SceneContext, SceneEnterPayload, SpawnPoint } from './scene';

const WORK_THUMB_URLS = import.meta.glob('../assets/works/*-thumb.png', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

function buildWorkThumbUrlMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const [filePath, url] of Object.entries(WORK_THUMB_URLS)) {
    const match = filePath.match(/\/([^/]+)-thumb\.png$/);
    if (!match) continue;
    map.set(match[1], url);
  }
  return map;
}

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
  readonly thumb?: number;
  readonly petId?: PetId;
  readonly mountId?: MountId;
  readonly aiStageId?: string;
  readonly aiAnimPrefix?: string;
  readonly numberBadge?: string;
}

interface AiStationCoord {
  readonly stageId: string;
  readonly cx: number;
  readonly cy: number;
}

interface DecorPlacement {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface WorkExhibitBay {
  readonly id: string;
  readonly project: ProjectContent;
  readonly theme: ExhibitTheme;
  readonly row: 0 | 1;
  readonly frameX: number;
  readonly frameY: number;
  readonly frameW: number;
  readonly frameH: number;
  readonly plaqueY: number;
  readonly matRect: Rect;
}

interface WorkThemeProp {
  readonly theme: ExhibitTheme;
  readonly kind: 'wall' | 'floor';
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly phase: number;
}

export class InteriorScene implements Scene {
  public readonly id: HouseSceneId;
  private readonly ctx: SceneContext;
  private readonly camera = new Camera();
  private readonly player: Player;
  private readonly petFollower = new PetFollower();

  /** Flat decor drawn on the wall (windows, pegboards). */
  private readonly wallDecor: DecorPlacement[] = [];
  /** Flat decor drawn on the floor under everything (rugs). */
  private readonly floorDecor: DecorPlacement[] = [];
  /** Y-sorted non-interactive decor (benches, crates, small plants). */
  private readonly standingDecor: DecorPlacement[] = [];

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
  private readonly petInteractable: Interactable;
  private readonly visitedIds = new Set<string>();

  private returnSpawn: SpawnPoint | undefined;
  private activeInteractable: Interactable | null = null;
  private exitTriggered = false;
  private canTriggerMatExit = false;
  private elapsed = 0;

  /** AI Workshop S-curve station coordinates & floating brief follower state. */
  private readonly aiStations: AiStationCoord[] = [];
  private aiBriefX = 0;
  private aiBriefY = 0;
  private aiFinaleInteractable: Interactable | null = null;

  /** My Work featured exhibit bays, themed side props, crisp image overlay & optional Row-2 partition wall. */
  private readonly workBays: WorkExhibitBay[] = [];
  private readonly workThemeProps: WorkThemeProp[] = [];
  private readonly workThumbUrls = buildWorkThumbUrlMap();
  private workThumbsLayer: HTMLDivElement | null = null;
  private readonly workThumbEls = new Map<string, HTMLImageElement>();
  private workPartitionRect: Rect | null = null;

  constructor(ctx: SceneContext, id: HouseSceneId) {
    this.ctx = ctx;
    this.id = id;

    if (id === 'work') {
      const count = Math.max(1, Math.min(8, CONTENT.projects.length));
      const isTwoRows = count > 3;
      const topCount = isTwoRows ? Math.ceil(count / 2) : count;
      if (!isTwoRows) {
        // Full-screen width (20 cols = 320px) for 1-2 projects; expands gently for 3 projects
        // 11 rows (176px) fits completely inside the 180px viewport so frames never clip under the HUD
        this.cols = topCount <= 2 ? 20 : 22;
        this.rows = 11;
      } else {
        // 4..8 projects -> 2 rows separated by a free-standing gallery partition wall
        this.cols = Math.max(20, topCount * 7 + 4);
        this.rows = 19; // 304px tall
      }
      this.wallTopTiles = 5; // 80px tall north gallery wall for proportioned 4:3 frames + spacious 80px floor
    } else {
      this.cols = 20;
      this.rows = 12;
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
    } else if (id === 'ai') {
      this.buildAiWorkshop();
    } else if (id === 'petshop') {
      this.buildPetShop();
    } else {
      this.buildFarmBarn();
    }
    this.buildDecor();

    this.petInteractable = new Interactable({
      id: 'pet-following-dog-interior',
      triggerX: 0,
      triggerY: 0,
      promptX: 0,
      promptY: 0,
      radius: 24,
      label: 'Pet E',
      onInteract: () => {
        this.petFollower.pet();
        this.ctx.audio.playPetHappy();
      },
    });
  }

  /** Non-interactive set dressing: rugs, windows, benches, crates, pegboards, small plants. */
  private buildDecor(): void {
    const minX = this.bounds.minX;
    const maxX = this.bounds.maxX;
    const maxY = this.bounds.maxY;
    const standing = (
      key: string,
      x: number,
      y: number,
      w: number,
      h: number,
      solid: boolean,
    ): void => {
      this.standingDecor.push({ key, x, y, w, h });
      if (solid) {
        this.solids.push({ x: x + 2, y: y + Math.round(h * 0.45), w: w - 4, h: Math.round(h * 0.55) });
      }
    };

    if (this.id === 'about') {
      this.floorDecor.push({ key: 'interior.rug.about', x: 124, y: 88, w: 72, h: 46 });
      this.wallDecor.push({ key: 'interior.window', x: 84, y: 6, w: 24, h: 20 });
      this.wallDecor.push({ key: 'interior.window', x: 212, y: 6, w: 24, h: 20 });
      standing('interior.plantsmall', minX + 2, maxY - 24, 18, 24, true);
      standing('interior.plantsmall', maxX - 20, maxY - 24, 18, 24, true);
    } else if (this.id === 'ai') {
      this.wallDecor.push({ key: 'interior.pegboard', x: 34, y: 15, w: 32, h: 16 });
      this.wallDecor.push({ key: 'interior.pegboard', x: 254, y: 15, w: 32, h: 16 });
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

    // Sync following pet inside the room
    this.petFollower.setPetId(this.ctx.companions.getEquippedPet());
    this.petFollower.resetNear(center.x, this.player.getSortY());

    // Position floating brief right behind the player on entering the AI Workshop
    this.aiBriefX = center.x + 14;
    this.aiBriefY = this.player.getSortY() + 2;

    if (this.id === 'work') {
      this.ensureWorkThumbsOverlay();
    }
  }

  public onExit(): void {
    this.activeInteractable = null;
    this.hideWorkThumbsOverlay();
  }

  public getTransitionFocus(): { x: number; y: number } {
    const center = this.player.getCenter();
    const cam = this.camera.getRenderOffset();
    return {
      x: center.x - cam.x,
      y: center.y - cam.y,
    };
  }

  public handleCanvasClick(logicalX: number, logicalY: number): void {
    const cam = this.camera.getRenderOffset();
    const worldX = logicalX + cam.x;
    const worldY = logicalY + cam.y;

    if (
      this.activeInteractable &&
      this.activeInteractable.isPromptHit(worldX, worldY)
    ) {
      this.ctx.audio.playInteract();
      this.activeInteractable.onInteract();
      return;
    }

    // In My Work, allow direct tap/click on any exhibit frame or viewing mat
    if (this.id === 'work') {
      for (const bay of this.workBays) {
        const hitFrame =
          worldX >= bay.frameX - 2 &&
          worldX <= bay.frameX + bay.frameW + 2 &&
          worldY >= bay.frameY - 2 &&
          worldY <= bay.plaqueY + 14;
        const hitMat =
          worldX >= bay.matRect.x &&
          worldX <= bay.matRect.x + bay.matRect.w &&
          worldY >= bay.matRect.y &&
          worldY <= bay.matRect.y + bay.matRect.h;
        if (hitFrame || hitMat) {
          const target = this.interactables.find((i) => i.id === bay.id);
          if (target) {
            this.ctx.audio.playInteract();
            target.onInteract();
            return;
          }
        }
      }
    }

    // In the AI Workshop, allow direct tap/click on stations, legend sign, or lit monitor
    if (this.id === 'ai') {
      const isLit =
        this.ctx.companions.getCompletedAiStagesCount() >=
        CONTENT.aiWorkflow.stages.length;
      if (
        isLit &&
        this.aiFinaleInteractable &&
        worldX >= 134 &&
        worldX <= 186 &&
        worldY >= 12 &&
        worldY <= 42
      ) {
        this.ctx.audio.playInteract();
        this.aiFinaleInteractable.onInteract();
        return;
      }

      for (const prop of this.props) {
        if (
          worldX >= prop.x - 4 &&
          worldX <= prop.x + prop.width + 4 &&
          worldY >= prop.y - 4 &&
          worldY <= prop.y + prop.height + 12
        ) {
          const target = this.interactables.find((i) => i.id === prop.id);
          if (target) {
            this.ctx.audio.playInteract();
            target.onInteract();
            return;
          }
        }
      }
    }
  }

  public update(dt: number): void {
    if (this.exitTriggered) return;
    this.elapsed += dt;

    if (this.ctx.input.consumeEscape()) {
      this.triggerExit();
      return;
    }

    const move = this.ctx.input.getMovementVector();
    this.player.update(dt, move, this.solids, this.bounds);
    const floorSurface =
      this.id === 'work' || this.id === 'ai' ? 'stone' : 'wood';
    this.ctx.audio.tickFootstep(dt, this.player.isMoving, floorSurface);

    const center = this.player.getCenter();
    this.camera.follow(center.x, center.y, dt);

    // Update equipped pet follower inside room with physics & prop collision
    this.petFollower.setPetId(this.ctx.companions.getEquippedPet());
    this.petFollower.update(
      dt,
      center.x,
      this.player.getSortY(),
      this.player.facing,
      this.solids,
      this.bounds,
    );

    // Update floating brief item trailing behind the player in the AI Workshop
    if (this.id === 'ai') {
      let offX = 14;
      let offY = 2;
      if (this.player.facing === 'right') {
        offX = -15;
        offY = -2;
      } else if (this.player.facing === 'left') {
        offX = 15;
        offY = -2;
      } else if (this.player.facing === 'down') {
        offX = 12;
        offY = -12;
      } else {
        offX = 12;
        offY = 6;
      }
      const targetX = Math.max(this.bounds.minX + 8, Math.min(this.bounds.maxX - 8, center.x + offX));
      const targetY = Math.max(this.bounds.minY + 10, Math.min(this.bounds.maxY - 6, this.player.getSortY() + offY));
      const followRate = Math.min(1, dt * 6.5);
      this.aiBriefX += (targetX - this.aiBriefX) * followRate;
      this.aiBriefY += (targetY - this.aiBriefY) * followRate;
    }

    const onMat = rectsOverlap(this.player.getHitbox(), this.doorMatRect);
    if (!onMat) {
      this.canTriggerMatExit = true;
    } else if (this.canTriggerMatExit) {
      this.triggerExit();
      return;
    }

    const hasPet = this.ctx.companions.getEquippedPet() !== null;
    if (hasPet) {
      const petPos = this.petFollower.getAnchor();
      this.petInteractable.setAnchor(petPos.x, petPos.y, petPos.x, petPos.promptY);
    }

    const prevInteractable = this.activeInteractable;
    const isAiFinaleReady =
      this.id === 'ai' &&
      this.aiFinaleInteractable !== null &&
      this.ctx.companions.getCompletedAiStagesCount() >=
      CONTENT.aiWorkflow.stages.length;
    const activeRoomInteractables = isAiFinaleReady && this.aiFinaleInteractable
      ? [...this.interactables, this.aiFinaleInteractable]
      : this.interactables;

    // Prioritize room props/frames/stalls first; fall back to petting your dog
    if (this.id === 'work') {
      const playerBox = this.player.getHitbox();
      let matchedBayId: string | null = null;
      for (const bay of this.workBays) {
        if (rectsOverlap(playerBox, bay.matRect)) {
          matchedBayId = bay.id;
          break;
        }
      }
      this.activeInteractable = matchedBayId
        ? (this.interactables.find((i) => i.id === matchedBayId) ?? null)
        : null;
    } else {
      this.activeInteractable = findActiveInteractable(
        activeRoomInteractables,
        center.x,
        center.y,
      );
    }
    if (!this.activeInteractable && hasPet) {
      this.activeInteractable = findActiveInteractable(
        [this.petInteractable],
        center.x,
        center.y,
      );
    }
    if (this.activeInteractable && this.activeInteractable !== prevInteractable) {
      this.ctx.audio.playPromptBlip();
    }
    for (const item of this.interactables) {
      item.update(dt, item === this.activeInteractable);
    }
    if (this.aiFinaleInteractable) {
      this.aiFinaleInteractable.update(
        dt,
        isAiFinaleReady && this.aiFinaleInteractable === this.activeInteractable,
      );
    }
    this.petInteractable.update(dt, hasPet && this.petInteractable === this.activeInteractable);

    if (this.activeInteractable && this.ctx.input.consumeInteract()) {
      if (this.activeInteractable !== this.petInteractable) {
        this.ctx.audio.playInteract();
      }
      this.activeInteractable.onInteract();
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const cam = this.camera.getRenderOffset();

    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(0, 0, GAME.WIDTH, GAME.HEIGHT);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    // 1. Room walls & floor (wallbase = baseboard row, floortop = soft wall shadow row)
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const isWall =
          row < this.wallTopTiles ||
          row >= this.rows - INTERIOR.WALL_EDGE_TILES ||
          col < INTERIOR.WALL_EDGE_TILES ||
          col >= this.cols - INTERIOR.WALL_EDGE_TILES;
        if (this.id === 'work' && !isWall) {
          this.drawWorkGalleryFloorTile(
            ctx,
            col * GAME.TILE_SIZE,
            row * GAME.TILE_SIZE,
            row === this.wallTopTiles,
            (row + col) % 2 === 0,
          );
          continue;
        }
        let kind: string;
        if (isWall) {
          kind = row === this.wallTopTiles - 1 ? 'wallbase' : 'wall';
        } else {
          kind = row === this.wallTopTiles ? 'floortop' : 'floor';
        }
        this.ctx.assets.draw(
          ctx,
          `tile.interior.${kind}.${this.id}`,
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

    // 1b. Wall decor + floor rug (flat under everything)
    for (const d of this.wallDecor) {
      this.ctx.assets.draw(ctx, d.key, d.x, d.y, d.w, d.h);
    }
    if (this.id === 'ai') {
      this.renderAiNorthMonitor(ctx);
      this.drawAiPath(ctx);
    }
    if (this.id === 'work') {
      this.renderWorkRunnerRug(ctx);
      this.renderWorkViewingMats(ctx);
    }
    for (const d of this.floorDecor) {
      this.ctx.assets.draw(ctx, d.key, d.x, d.y, d.w, d.h);
    }

    // 2. Exit door mat
    this.ctx.assets.draw(
      ctx,
      `interior.doormat.${this.id}`,
      this.doorMatRect.x,
      this.doorMatRect.y,
    );

    const hideLabels = this.ctx.isPanelOpen() || this.ctx.isDialogueOpen();
    const exitCx = Math.round(this.doorMatRect.x + this.doorMatRect.w / 2);
    if (!hideLabels) {
      const exitW = measurePixelText('EXIT', { font: '4x5', scale: 1, spacing: 1 }).width;
      ctx.fillStyle = PALETTE.INK;
      ctx.fillRect(
        Math.round(exitCx - exitW / 2) - 3,
        this.bounds.maxY + 2,
        exitW + 6,
        9,
      );
      drawPixelText(ctx, 'EXIT', exitCx, this.bounds.maxY + 4, {
        color: PALETTE.WHITE,
        font: '4x5',
        scale: 1,
        spacing: 1,
        align: 'center',
      });
    }

    // 3. Wall-mounted gallery frames / My Work Row-1 featured exhibit bays + themed wall props
    const floorProps: RoomPropPlacement[] = [];
    if (this.id === 'work') {
      for (const bay of this.workBays) {
        if (bay.row === 0) {
          this.renderWorkExhibitBay(ctx, bay);
        }
      }
      for (const tp of this.workThemeProps) {
        if (tp.kind === 'wall') {
          this.renderWorkThemeProp(ctx, tp);
        }
      }
    } else {
      for (const prop of this.props) {
        if (prop.isGalleryFrame) {
          this.renderGalleryFrame(ctx, prop);
        } else {
          floorProps.push(prop);
        }
      }
    }

    // 4. Y-sorted floor props + decor + following pet + player (player hidden while any panel is open)
    type DrawItem = { sortY: number; draw: () => void };
    const drawList: DrawItem[] = [
      ...(!this.ctx.isPanelOpen()
        ? [
          {
            sortY: this.player.getSortY(),
            draw: () =>
              this.player.render(ctx, this.ctx.assets, this.ctx.getHairVariant()),
          },
        ]
        : []),
      ...floorProps.map((prop) => ({
        sortY: prop.y + prop.height,
        draw: () => this.renderFloorProp(ctx, prop),
      })),
      ...this.standingDecor.map((d) => ({
        sortY: d.y + d.h,
        draw: () => this.ctx.assets.draw(ctx, d.key, d.x, d.y, d.w, d.h),
      })),
    ];

    if (this.id === 'work') {
      for (const tp of this.workThemeProps) {
        if (tp.kind === 'floor') {
          drawList.push({
            sortY: tp.y + tp.h,
            draw: () => this.renderWorkThemeProp(ctx, tp),
          });
        }
      }
    }

    if (this.id === 'work' && this.workPartitionRect) {
      const part = this.workPartitionRect;
      drawList.push({
        sortY: part.y + part.h,
        draw: () => {
          this.renderWorkPartitionWall(ctx, part);
          for (const bay of this.workBays) {
            if (bay.row === 1) {
              this.renderWorkExhibitBay(ctx, bay);
            }
          }
        },
      });
    }

    if (this.id === 'about') {
      // Cozy idle cat curled up on the coral rug (static when reduced motion is preferred)
      const catFrame = prefersReducedMotion()
        ? 0
        : Math.floor(this.elapsed * 1.4) % 2;
      drawList.push({
        sortY: 118,
        draw: () => {
          this.ctx.assets.draw(ctx, `ambient.cat.${catFrame}`, 168, 98, 20, 20);
        },
      });
    }

    if (
      this.id === 'ai' &&
      !this.ctx.isPanelOpen() &&
      this.ctx.companions.isAiStageCompleted('problem')
    ) {
      const reduced = prefersReducedMotion();
      const completedCount = this.ctx.companions.getCompletedAiStagesCount();
      const briefTier = Math.max(0, Math.min(5, completedCount - 1));
      const bobY = reduced ? 0 : Math.round(Math.sin(this.elapsed * 3.4) * 1.5);
      const bx = Math.round(this.aiBriefX - 7);
      const by = Math.round(this.aiBriefY - 12 + bobY);
      const shadowY = Math.round(this.aiBriefY + 1);
      drawList.push({
        sortY: this.aiBriefY,
        draw: () => {
          // Soft ground shadow under floating brief
          ctx.fillStyle = PALETTE.INK;
          ctx.globalAlpha = 0.28;
          ctx.fillRect(bx + 3, shadowY, 8, 2);
          ctx.globalAlpha = 1;
          this.ctx.assets.draw(ctx, `ai.brief.${briefTier}`, bx, by);
          if (!reduced && completedCount >= CONTENT.aiWorkflow.stages.length && Math.floor(this.elapsed * 3) % 2 === 0) {
            ctx.fillStyle = PALETTE.MINT_LIGHT;
            ctx.fillRect(bx + 12, by - 1, 2, 2);
          }
        },
      });
    }

    if (this.ctx.companions.getEquippedPet()) {
      drawList.push({
        sortY: this.petFollower.getSortY(),
        draw: () => this.petFollower.render(ctx, this.ctx.assets),
      });
    }

    drawList.sort((a, b) => a.sortY - b.sortY);
    for (const item of drawList) {
      item.draw();
    }

    // 5. Interaction prompt bubbles on top (hidden while any modal panel or dialogue is open)
    if (!hideLabels) {
      const promptBounds = { minX: 4, maxX: this.roomWidth - 4 };
      for (const item of this.interactables) {
        item.renderPrompt(ctx, promptBounds);
      }
      if (this.aiFinaleInteractable) {
        this.aiFinaleInteractable.renderPrompt(ctx, promptBounds);
      }
      if (this.ctx.companions.getEquippedPet()) {
        this.petInteractable.renderPrompt(ctx, promptBounds);
      }
    }

    ctx.restore();

    if (this.id === 'work') {
      this.syncWorkThumbsOverlay(cam);
    }
  }

  private renderGalleryFrame(
    ctx: CanvasRenderingContext2D,
    prop: RoomPropPlacement,
  ): void {
    // Soft spotlight cone (dithered, palette-only) + lighting strip above the frame
    this.ctx.assets.draw(ctx, 'interior.cone', prop.x - 5, prop.y - 5, prop.width + 10, prop.height + 18);
    this.ctx.assets.draw(ctx, 'interior.lightstrip', prop.x + 3, prop.y - 8, prop.width - 6, 4);
    this.ctx.assets.draw(ctx, prop.spriteKey, prop.x, prop.y, prop.width, prop.height);
    this.ctx.assets.draw(
      ctx,
      `interior.thumb.${(prop.thumb ?? 0) % 4}`,
      prop.x + 5,
      prop.y + 5,
      prop.width - 10,
      prop.height - 10,
    );
    if (this.activeInteractable?.id === prop.id) {
      this.drawHighlight(ctx, prop.spriteKey, prop.x, prop.y, prop.width, prop.height);
    }

    if (!this.ctx.isPanelOpen() && !this.ctx.isDialogueOpen()) {
      this.drawPropPlaque(
        ctx,
        Math.round(prop.x + prop.width / 2),
        prop.y + prop.height + 6,
        prop.label,
      );
    }

    if (this.visitedIds.has(prop.id)) {
      this.ctx.assets.draw(ctx, 'ui.visitedTick', prop.x + prop.width - 6, prop.y - 3);
    }
  }

  /** Pulsing 1px silhouette outline (white <-> accent light) on the interactive prop the player is near. */
  private drawHighlight(
    ctx: CanvasRenderingContext2D,
    spriteKey: string,
    x: number,
    y: number,
    w?: number,
    h?: number,
  ): void {
    const pulse = prefersReducedMotion()
      ? true
      : Math.floor(this.elapsed * 4) % 2 === 0;
    this.ctx.assets.drawOutline(
      ctx,
      spriteKey,
      x,
      y,
      pulse ? PALETTE.WHITE : PALETTE.HAIR_YELLOW,
      w,
      h,
    );
  }

  private renderFloorProp(
    ctx: CanvasRenderingContext2D,
    prop: RoomPropPlacement,
  ): void {
    const reduced = prefersReducedMotion();
    const animFrame = reduced ? 0 : Math.floor(this.elapsed * 3.2) % 2;
    const isNear = this.activeInteractable?.id === prop.id;

    let spriteKey = prop.spriteKey;
    if (prop.aiAnimPrefix) {
      const stationFrame = reduced
        ? 0
        : Math.floor(this.elapsed * 1.8 + prop.x * 0.03) % 2;
      spriteKey = `${prop.aiAnimPrefix}.${stationFrame}`;
    } else if (
      !reduced &&
      prop.spriteKey === 'prop.monitor' &&
      Math.floor(this.elapsed * 2) % 2 === 1
    ) {
      spriteKey = 'prop.monitor.1';
    }

    if (isNear) {
      this.drawHighlight(ctx, spriteKey, prop.x, prop.y, prop.width, prop.height);
    }
    this.ctx.assets.draw(ctx, spriteKey, prop.x, prop.y, prop.width, prop.height);

    let plaqueLabel = prop.label;
    let isChecked = this.visitedIds.has(prop.id);

    if (prop.aiStageId) {
      isChecked = this.ctx.companions.isAiStageCompleted(prop.aiStageId);
    } else if (prop.petId) {
      const petId = prop.petId;
      this.ctx.assets.draw(
        ctx,
        `pet.${petId}.right.${animFrame}`,
        prop.x + 2,
        prop.y - 6,
      );
      const owned = this.ctx.companions.isPetOwned(petId);
      const active = this.ctx.companions.getEquippedPet() === petId;
      isChecked = owned;
      if (active) {
        plaqueLabel = 'FOLLOWING';
      } else if (owned) {
        plaqueLabel = 'OWNED';
      }
    } else if (prop.mountId) {
      const mountId = prop.mountId;
      this.ctx.assets.draw(
        ctx,
        `mount.${mountId}.right.${animFrame}`,
        prop.x - 2,
        prop.y - 14,
      );
      const owned = this.ctx.companions.isMountOwned(mountId);
      const active = this.ctx.companions.getEquippedMount() === mountId;
      isChecked = owned;
      if (active) {
        plaqueLabel = 'EQUIPPED';
      } else if (owned) {
        plaqueLabel = 'OWNED';
      }
    }

    if (!this.ctx.isPanelOpen() && !this.ctx.isDialogueOpen()) {
      if (prop.numberBadge) {
        this.drawNumberBadge(
          ctx,
          Math.round(prop.x + prop.width / 2),
          prop.y + prop.height + 5,
          prop.numberBadge,
          isChecked,
          prop.numberBadge === '?',
        );
      } else {
        this.drawPropPlaque(
          ctx,
          Math.round(prop.x + prop.width / 2),
          prop.y + prop.height + 5,
          plaqueLabel,
        );
      }
    }

    if (isChecked) {
      this.ctx.assets.draw(ctx, 'ui.visitedTick', prop.x + prop.width - 6, prop.y - 3);
    }
  }

  /** Compact 11x11 Art-Bible number plaque used on AI workflow stations & legend sign. */
  private drawNumberBadge(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    badge: string,
    completed: boolean,
    isLegend = false,
  ): void {
    const { width: textW } = measurePixelText(badge, {
      font: '4x5',
      scale: 1,
      spacing: 1,
    });
    const w = Math.max(9, textW + 5);
    const h = 9;
    const x = Math.round(centerX - w / 2);
    const y = Math.round(centerY - 4);

    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = completed
      ? PALETTE.MINT_LIGHT
      : isLegend
        ? PALETTE.INDIGO_LIGHT
        : PALETTE.WARM_CREAM;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = completed
      ? PALETTE.MINT
      : isLegend
        ? PALETTE.INDIGO
        : PALETTE.WARM_WOOD;
    ctx.fillRect(x, y + h - 1, w, 1);

    drawPixelText(ctx, badge, centerX, y + 2, {
      color: PALETTE.INK,
      font: '4x5',
      scale: 1,
      spacing: 1,
      align: 'center',
    });
  }

  /** North-wall Main Monitor for the AI Workshop finale (dim standby until 6/6, then lit). */
  private renderAiNorthMonitor(ctx: CanvasRenderingContext2D): void {
    const mx = 138;
    const my = 14;
    const reduced = prefersReducedMotion();
    const isLit =
      this.ctx.companions.getCompletedAiStagesCount() >=
      CONTENT.aiWorkflow.stages.length;
    const key = isLit
      ? `ai.monitor.lit.${reduced ? 0 : Math.floor(this.elapsed * 2) % 2}`
      : 'ai.monitor.idle';
    if (isLit && this.activeInteractable?.id === 'ai-finale-monitor') {
      this.drawHighlight(ctx, key, mx, my);
    }
    this.ctx.assets.draw(ctx, key, mx, my);
  }

  /** Draws the winding S-curve floor conduit & next-station pulse in the AI Workshop. */
  private drawAiPath(ctx: CanvasRenderingContext2D): void {
    if (this.aiStations.length === 0) return;

    const reduced = prefersReducedMotion();
    const stages = CONTENT.aiWorkflow.stages;
    const completedSet = new Set(
      stages
        .filter((s) => this.ctx.companions.isAiStageCompleted(s.id))
        .map((s) => s.id),
    );
    const nextStage = stages.find((s) => !completedSet.has(s.id)) ?? null;
    const allComplete = completedSet.size >= stages.length;

    const drawQuadStrip = (
      x0: number,
      y0: number,
      cx: number,
      cy: number,
      x1: number,
      y1: number,
      lit: boolean,
      steps: number,
    ): void => {
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        const px = Math.round(mt * mt * x0 + 2 * mt * t * cx + t * t * x1);
        const py = Math.round(mt * mt * y0 + 2 * mt * t * cy + t * t * y1);

        // Crisp 6x6 pixel conduit floor tile
        ctx.fillStyle = lit ? PALETTE.MINT_SHADOW : PALETTE.MID_STONE;
        ctx.fillRect(px - 3, py - 3, 6, 6);
        ctx.fillStyle = lit ? PALETTE.MINT : PALETTE.LIGHT_STONE;
        ctx.fillRect(px - 2, py - 2, 4, 4);
        ctx.fillStyle = lit ? PALETTE.MINT_LIGHT : PALETTE.WARM_CREAM;
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    };

    const s = this.aiStations;
    const entranceX = 148;
    const entranceY = 162;

    // Entry lead-in strip: Entrance -> Station 1 (always softly lit to guide the eye)
    if (s[0]) {
      drawQuadStrip(
        entranceX,
        entranceY,
        104,
        162,
        s[0].cx + 14,
        s[0].cy + 2,
        true,
        9,
      );
    }

    // Station-to-station S-curve segments (1->2, 2->3, 3->4, 4->5, 5->6)
    const controlPoints: readonly { cx: number; cy: number; steps: number }[] = [
      { cx: 88, cy: 146, steps: 9 },   // 1 -> 2
      { cx: 188, cy: 136, steps: 11 }, // 2 -> 3
      { cx: 286, cy: 102, steps: 9 },  // 3 -> 4 (right S-bend upward)
      { cx: 214, cy: 76, steps: 10 },  // 4 -> 5 (upper sweep leftward)
      { cx: 108, cy: 74, steps: 10 },  // 5 -> 6 (upper sweep leftward)
    ];

    for (let i = 0; i < s.length - 1; i++) {
      const from = s[i];
      const to = s[i + 1];
      const ctrl = controlPoints[i] ?? {
        cx: Math.round((from.cx + to.cx) / 2),
        cy: Math.round((from.cy + to.cy) / 2),
        steps: 9,
      };
      const isLit = completedSet.has(from.stageId);
      drawQuadStrip(
        from.cx,
        from.cy,
        ctrl.cx,
        ctrl.cy,
        to.cx,
        to.cy,
        isLit,
        ctrl.steps,
      );
    }

    // Final conduit: Station 6 -> North-Wall Main Monitor
    const last = s[s.length - 1];
    if (last) {
      drawQuadStrip(last.cx, last.cy, 76, 42, 160, 42, allComplete, 12);
    }

    // Station floor pads + soft pulsing highlight under the next uncompleted station
    const pulseWave = reduced ? 0.65 : 0.5 + 0.5 * Math.sin(this.elapsed * 3.8);
    for (const coord of s) {
      const isDone = completedSet.has(coord.stageId);
      const isNext = nextStage?.id === coord.stageId;
      const padX = coord.cx - 16;
      const padY = coord.cy - 6;
      const padW = 32;
      const padH = 14;

      if (isNext) {
        // Soft pulsing mint halo around the next recommended station
        const expand = reduced ? 2 : pulseWave > 0.55 ? 3 : 2;
        ctx.fillStyle = PALETTE.MINT_LIGHT;
        ctx.globalAlpha = reduced ? 0.55 : 0.35 + pulseWave * 0.45;
        ctx.fillRect(
          padX - expand,
          padY - expand,
          padW + expand * 2,
          padH + expand * 2,
        );
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = isDone
        ? PALETTE.MINT_SHADOW
        : isNext
          ? PALETTE.MINT
          : PALETTE.MID_STONE;
      ctx.fillRect(padX, padY, padW, padH);
      ctx.fillStyle = isDone ? PALETTE.MINT_LIGHT : PALETTE.LIGHT_STONE;
      ctx.fillRect(padX + 1, padY + 1, padW - 2, padH - 2);
    }

    // Soft mint glow pad on the floor in front of the North Monitor when all 6 are done
    if (allComplete) {
      ctx.fillStyle = PALETTE.MINT_LIGHT;
      ctx.globalAlpha = reduced ? 0.5 : 0.35 + pulseWave * 0.4;
      ctx.fillRect(142, 36, 36, 10);
      ctx.globalAlpha = 1;
    }
  }

  private drawPropPlaque(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    centerY: number,
    text: string,
  ): void {
    const label = text.length > 18 ? `${text.slice(0, 16)}..` : text;
    const { width: textW } = measurePixelText(label, {
      font: '4x5',
      scale: 1,
      spacing: 1,
    });
    const w = textW + 6;
    const h = 9;
    const minPlaqueX = this.bounds.minX + 3;
    const maxPlaqueX = Math.max(minPlaqueX, this.bounds.maxX - 3 - w);
    const x = Math.max(minPlaqueX, Math.min(maxPlaqueX, Math.round(centerX - w / 2)));
    const textCenterX = Math.round(x + w / 2);
    const y = Math.round(centerY - 4);

    // Brass-style plaque: ink outline, cream face, wood shade underline, corner screws
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = PALETTE.WARM_CREAM;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = PALETTE.WARM_WOOD;
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillStyle = PALETTE.MID_STONE;
    ctx.fillRect(x + 1, y + 1, 1, 1);
    ctx.fillRect(x + w - 2, y + 1, 1, 1);
    drawPixelText(ctx, label, textCenterX, y + 2, {
      color: PALETTE.INK,
      font: '4x5',
      scale: 1,
      spacing: 1,
      align: 'center',
    });
  }

  private triggerExit(): void {
    this.exitTriggered = true;
    this.hideWorkThumbsOverlay();
    this.ctx.transitionTo(
      'village',
      { spawn: this.returnSpawn },
      this.getTransitionFocus(),
    );
  }

  /** Creates or reveals the crisp HTML image overlay aligned to My Work exhibit windows. */
  private ensureWorkThumbsOverlay(): void {
    if (typeof document === 'undefined') return;
    if (!this.workThumbsLayer) {
      const shell = document.getElementById('game-shell') ?? document.body;
      const layer = document.createElement('div');
      layer.className = 'work-thumbs-layer';
      layer.setAttribute('aria-hidden', 'true');
      for (const bay of this.workBays) {
        const src =
          this.workThumbUrls.get(bay.project.id) ??
          bay.project.keyImages[0]?.src ??
          '';
        if (!src) continue;
        const img = document.createElement('img');
        img.className = 'work-thumb-img';
        img.src = src;
        img.alt = '';
        img.decoding = 'async';
        layer.appendChild(img);
        this.workThumbEls.set(bay.id, img);
      }
      shell.appendChild(layer);
      this.workThumbsLayer = layer;
    }
    this.workThumbsLayer.hidden = false;
  }

  private hideWorkThumbsOverlay(): void {
    if (this.workThumbsLayer) {
      this.workThumbsLayer.hidden = true;
    }
  }

  /** Positions each crisp exhibit image 1:1 over its frame's inner art window. */
  private syncWorkThumbsOverlay(cam: { readonly x: number; readonly y: number }): void {
    if (!this.workThumbsLayer || this.workThumbEls.size === 0) return;
    const hide = this.exitTriggered || this.ctx.isPanelOpen();
    this.workThumbsLayer.hidden = hide;
    if (hide) return;

    const canvas = document.getElementById('game-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scaleX = rect.width / GAME.WIDTH;
    const scaleY = rect.height / GAME.HEIGHT;

    for (const bay of this.workBays) {
      const img = this.workThumbEls.get(bay.id);
      if (!img) continue;
      const artX = bay.frameX + 5 - cam.x;
      const artY = bay.frameY + 5 - cam.y;
      const artW = bay.frameW - 10;
      const artH = bay.frameH - 10;
      const outOfView =
        artX + artW <= 0 ||
        artX >= GAME.WIDTH ||
        artY + artH <= 0 ||
        artY >= GAME.HEIGHT;
      img.hidden = outOfView;
      if (!outOfView) {
        img.style.left = `${rect.left + artX * scaleX}px`;
        img.style.top = `${rect.top + artY * scaleY}px`;
        img.style.width = `${artW * scaleX}px`;
        img.style.height = `${artH * scaleY}px`;
      }
    }
  }

  /* --- Room Builders --- */

  private buildAboutRoom(): void {
    const sections = CONTENT.about.roomSections;
    const propW = 38;
    const propH = 30;
    const presetSlots: readonly { x: number; y: number }[] = [
      { x: 47, y: 108 },  // 1. Autobiography (bottom-left)
      { x: 47, y: 36 },   // 2. Skills (top-left)
      { x: 141, y: 36 },  // 3. Work Experience (top-center)
      { x: 235, y: 108 }, // 4. Chest (bottom-right)
      { x: 235, y: 36 },  // 5. Contact (top-right)
    ];

    sections.forEach((section, index) => {
      const slot = presetSlots[index] ?? {
        x: 42 + ((index * 52) % (this.roomWidth - 96)),
        y: 66,
      };

      const solid: Rect = {
        x: slot.x + 2,
        y: slot.y + 8,
        w: propW - 4,
        h: propH - 10,
      };

      this.props.push({
        id: section.id,
        spriteKey: `prop.${section.propKind}`,
        x: slot.x,
        y: slot.y,
        width: propW,
        height: propH,
        label: section.propLabel,
        solid,
      });
      this.solids.push(solid);

      const centerX = slot.x + Math.round(propW / 2);
      const triggerY = slot.y + propH + 6;

      this.interactables.push(
        new Interactable({
          id: section.id,
          triggerX: centerX,
          triggerY,
          promptX: centerX,
          promptY: slot.y - 1,
          radius: 28,
          label: 'Press E',
          onInteract: () => {
            this.visitedIds.add(section.id);
            this.ctx.companions.awardContentInspect(section.id);
            this.ctx.openPanel({ kind: 'about', section });
          },
        }),
      );
    });
  }

  private buildWorkGallery(): void {
    const projects = CONTENT.projects.slice(0, 8);
    const count = projects.length;
    if (count === 0) return;

    const isTwoRows = count > 3;
    const topCount = isTwoRows ? Math.ceil(count / 2) : count;
    const bottomCount = isTwoRows ? count - topCount : 0;

    const frameW = 54; // inner art 44x33 = exact 4:3 aspect ratio, balanced museum scale
    const frameH = 43;
    const matW = 52;
    const matH = 16;
    const walkableW = this.bounds.maxX - this.bounds.minX;

    const addRowBays = (
      rowProjects: readonly ProjectContent[],
      row: 0 | 1,
      wallAreaLeft: number,
      wallAreaWidth: number,
      frameY: number,
      plaqueY: number,
      matY: number,
    ): void => {
      const n = rowProjects.length;
      if (n === 0) return;
      const gap = Math.max(
        18,
        Math.min(48, Math.floor((wallAreaWidth - n * frameW) / (n + 1))),
      );
      const totalW = n * frameW + (n - 1) * gap;
      const startX = Math.round(wallAreaLeft + (wallAreaWidth - totalW) / 2);

      rowProjects.forEach((project, idx) => {
        const fx = startX + idx * (frameW + gap);
        const cx = fx + Math.round(frameW / 2);
        const matRect: Rect = {
          x: Math.round(cx - matW / 2),
          y: matY,
          w: matW,
          h: matH,
        };
        const bayId = `project-${project.id}`;
        const theme: ExhibitTheme = project.exhibitTheme ?? 'generic';

        this.workBays.push({
          id: bayId,
          project,
          theme,
          row,
          frameX: fx,
          frameY,
          frameW,
          frameH,
          plaqueY,
          matRect,
        });

        // Place small theme props beside the exhibit where space allows without crowding
        const propW = 22;
        const wallPropH = 18;
        const floorPropH = 16;
        let sideX: number | null = null;
        if (idx === 0 && fx - wallAreaLeft >= propW + 6) {
          sideX = Math.max(this.bounds.minX + 6, fx - propW - 10);
        } else if (idx === n - 1 && wallAreaLeft + wallAreaWidth - (fx + frameW) >= propW + 6) {
          sideX = Math.min(this.bounds.maxX - propW - 6, fx + frameW + 10);
        } else if (idx > 0 && gap >= propW + 8) {
          sideX = Math.round(fx - gap / 2 - propW / 2);
        }

        if (sideX !== null) {
          const phase = idx * 1.37 + row * 2.1;
          if (row === 0) {
            this.workThemeProps.push({
              theme,
              kind: 'wall',
              x: sideX,
              y: frameY + 14,
              w: propW,
              h: wallPropH,
              phase,
            });
          }
          const floorY = matY;
          this.workThemeProps.push({
            theme,
            kind: 'floor',
            x: sideX,
            y: floorY,
            w: propW,
            h: floorPropH,
            phase,
          });
          // Solid collision matching visible floor prop footprint
          this.solids.push({
            x: sideX + 2,
            y: floorY + 5,
            w: propW - 4,
            h: floorPropH - 5,
          });
        }

        this.interactables.push(
          new Interactable({
            id: bayId,
            triggerX: cx,
            triggerY: matY + Math.round(matH / 2),
            promptX: cx,
            promptY: matY - 2,
            radius: 26,
            label: `${project.title} E`,
            onInteract: () => {
              this.visitedIds.add(bayId);
              this.ctx.companions.awardContentInspect(bayId);
              this.ctx.openPanel({ kind: 'project', project });
            },
          }),
        );
      });
    };

    // Row 1: North Wall (wallTopTiles = 5 -> y = 0..80, clearing the top HUD bar)
    addRowBays(
      projects.slice(0, topCount),
      0,
      this.bounds.minX,
      walkableW,
      16,  // frameY (16..59, lamp at 11..14 cleanly below HUD; inner art 44x33 = exact 4:3)
      61,  // plaqueY (61..78)
      88,  // matY (88..104)
    );

    // Row 2 (4..8 projects): Free-standing gallery partition wall with side walkways
    if (isTwoRows && bottomCount > 0) {
      const sideWalkway = 24;
      const partX = this.bounds.minX + sideWalkway;
      const partW = walkableW - sideWalkway * 2;
      const partY = 132;
      const partH = 74;
      this.workPartitionRect = { x: partX, y: partY, w: partW, h: partH };

      // Solid collision matching visible partition body (leaves 6px top cap for depth)
      this.solids.push({
        x: partX,
        y: partY + 6,
        w: partW,
        h: partH - 6,
      });

      addRowBays(
        projects.slice(topCount),
        1,
        partX + 6,
        partW - 12,
        partY + 8,  // frameY
        partY + 54, // plaqueY
        partY + partH + 10, // matY
      );
    }
  }

  /** Calm, low-contrast museum gallery floor tile for My Work (replaces harsh checker). */
  private drawWorkGalleryFloorTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    isTopRow: boolean,
    isAlt: boolean,
  ): void {
    ctx.fillStyle = PALETTE.LIGHT_STONE;
    ctx.fillRect(x, y, GAME.TILE_SIZE, GAME.TILE_SIZE);

    if (isAlt) {
      ctx.fillStyle = PALETTE.WHITE;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(x, y, GAME.TILE_SIZE, GAME.TILE_SIZE);
      ctx.globalAlpha = 1;
    }

    // Subtle hairline grout seam
    ctx.fillStyle = PALETTE.MID_STONE;
    ctx.globalAlpha = 0.32;
    ctx.fillRect(x, y + GAME.TILE_SIZE - 1, GAME.TILE_SIZE, 1);
    ctx.fillRect(x + GAME.TILE_SIZE - 1, y, 1, GAME.TILE_SIZE);
    ctx.globalAlpha = 1;

    // Soft cast shadow under north wall baseboard
    if (isTopRow) {
      ctx.fillStyle = PALETTE.INK;
      ctx.globalAlpha = 0.16;
      ctx.fillRect(x, y, GAME.TILE_SIZE, 3);
      ctx.globalAlpha = 0.08;
      ctx.fillRect(x, y + 3, GAME.TILE_SIZE, 2);
      ctx.globalAlpha = 1;
    }
  }

  /** Woven indigo & cream gallery runner rug connecting the exit door to each exhibit mat. */
  private renderWorkRunnerRug(ctx: CanvasRenderingContext2D): void {
    if (this.workBays.length === 0) return;

    const rects: Rect[] = [];
    const addBand = (x: number, y: number, w: number, h: number): void => {
      if (w > 0 && h > 0) rects.push({ x, y, w, h });
    };

    const centerX = Math.round(this.roomWidth / 2);
    const doorTopY = this.doorMatRect.y;
    const row0Bays = this.workBays.filter((b) => b.row === 0);
    const row1Bays = this.workBays.filter((b) => b.row === 1);

    const addRowBranch = (bays: readonly WorkExhibitBay[], trunkY: number): void => {
      if (bays.length === 0) return;
      const centers = bays.map((b) => Math.round(b.matRect.x + b.matRect.w / 2));
      const minCx = Math.min(...centers);
      const maxCx = Math.max(...centers);
      const barH = 12;

      // Horizontal distributor bar
      addBand(minCx - 7, trunkY, maxCx - minCx + 14, barH);

      // Vertical spurs up to each viewing mat
      for (const bay of bays) {
        const cx = Math.round(bay.matRect.x + bay.matRect.w / 2);
        const spurTop = bay.matRect.y + bay.matRect.h - 1;
        const spurH = Math.max(0, trunkY - spurTop + 4);
        addBand(cx - 6, spurTop, 12, spurH);
      }
    };

    if (row1Bays.length === 0) {
      // Single-row gallery: straight spine from door to T-bar, then up to each viewing mat
      const trunkY = 117;
      addBand(centerX - 8, trunkY + 2, 16, Math.max(0, doorTopY - (trunkY + 2) + 1));
      addRowBranch(row0Bays, trunkY);
    } else if (this.workPartitionRect) {
      // Two-row gallery: door -> Row 2 T-bar, plus side aisle runners up to Row 1 T-bar
      const row1TrunkY = this.workPartitionRect.y + this.workPartitionRect.h + 36;
      const row0TrunkY = 114;
      addBand(centerX - 8, row1TrunkY + 2, 16, Math.max(0, doorTopY - (row1TrunkY + 2) + 1));
      addRowBranch(row1Bays, row1TrunkY);
      addRowBranch(row0Bays, row0TrunkY);

      // Left & right side aisle runners connecting Row 2 to Row 1 around the partition
      const leftAisleX = this.bounds.minX + 6;
      const rightAisleX = this.bounds.maxX - 16;
      addBand(leftAisleX, row0TrunkY, 10, row1TrunkY - row0TrunkY + 12);
      addBand(rightAisleX, row0TrunkY, 10, row1TrunkY - row0TrunkY + 12);
    }

    // Layered 3-pass draw so T-junctions & spurs merge into one seamless woven carpet
    ctx.fillStyle = PALETTE.INDIGO_SHADOW;
    for (const r of rects) {
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    ctx.fillStyle = PALETTE.WARM_CREAM;
    ctx.globalAlpha = 0.65;
    for (const r of rects) {
      ctx.fillRect(r.x + 1, r.y + 1, Math.max(0, r.w - 2), Math.max(0, r.h - 2));
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.INDIGO;
    for (const r of rects) {
      ctx.fillRect(r.x + 2, r.y + 2, Math.max(0, r.w - 4), Math.max(0, r.h - 4));
    }
  }

  /** Renders floor viewing mats in front of each exhibit, with soft glow when standing on one. */
  private renderWorkViewingMats(ctx: CanvasRenderingContext2D): void {
    const reduced = prefersReducedMotion();
    const pulse = reduced ? 0.65 : 0.5 + 0.5 * Math.sin(this.elapsed * 4.2);

    for (const bay of this.workBays) {
      const { x, y, w, h } = bay.matRect;
      const isActive = this.activeInteractable?.id === bay.id;
      const isVisited = this.visitedIds.has(bay.id);

      if (isActive) {
        // Soft glowing aura around the viewing mat
        const expand = reduced ? 2 : pulse > 0.5 ? 3 : 2;
        ctx.fillStyle = PALETTE.MINT_LIGHT;
        ctx.globalAlpha = reduced ? 0.45 : 0.28 + pulse * 0.34;
        ctx.fillRect(x - expand, y - expand, w + expand * 2, h + expand * 2);
        ctx.fillStyle = PALETTE.INDIGO_LIGHT;
        ctx.globalAlpha = reduced ? 0.5 : 0.35 + pulse * 0.25;
        ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
        ctx.globalAlpha = 1;
      }

      // Crisp Art Bible viewing mat
      ctx.fillStyle = PALETTE.INK;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = isActive
        ? PALETTE.INDIGO_LIGHT
        : isVisited
          ? PALETTE.MINT_SHADOW
          : PALETTE.INDIGO_SHADOW;
      ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
      ctx.fillStyle = isActive ? PALETTE.WHITE : PALETTE.WARM_CREAM;
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = isActive ? PALETTE.WARM_CREAM : PALETTE.SAND;
      ctx.fillRect(x + 3, y + 3, w - 6, h - 6);

      // Subtle corner pip woven accents
      ctx.fillStyle = isActive ? PALETTE.INDIGO : PALETTE.WARM_WOOD;
      ctx.fillRect(x + 4, y + 4, 2, 2);
      ctx.fillRect(x + w - 6, y + 4, 2, 2);
      ctx.fillRect(x + 4, y + h - 6, 2, 2);
      ctx.fillRect(x + w - 6, y + h - 6, 2, 2);
    }
  }

  /** Renders the free-standing gallery partition wall used for Row 2 in 4..8 project layouts. */
  private renderWorkPartitionWall(
    ctx: CanvasRenderingContext2D,
    part: Rect,
  ): void {
    // Ground drop shadow
    ctx.fillStyle = PALETTE.INK;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(part.x + 2, part.y + part.h, part.w - 2, 4);
    ctx.globalAlpha = 1;

    // Outer ink frame
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(part.x - 1, part.y - 1, part.w + 2, part.h + 2);

    // Top bevel cap
    ctx.fillStyle = PALETTE.INDIGO_LIGHT;
    ctx.fillRect(part.x, part.y, part.w, 4);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(part.x, part.y, part.w, 1);
    ctx.globalAlpha = 1;

    // Main indigo gallery wall face
    ctx.fillStyle = PALETTE.INDIGO;
    ctx.fillRect(part.x, part.y + 4, part.w, part.h - 14);
    // Subtle vertical architectural flutes
    ctx.fillStyle = PALETTE.INDIGO_SHADOW;
    ctx.globalAlpha = 0.3;
    for (let px = part.x + 8; px < part.x + part.w - 4; px += 12) {
      ctx.fillRect(px, part.y + 4, 1, part.h - 14);
    }
    ctx.globalAlpha = 1;

    // Baseboard strip
    ctx.fillStyle = PALETTE.INDIGO_SHADOW;
    ctx.fillRect(part.x, part.y + part.h - 10, part.w, 10);
    ctx.fillStyle = PALETTE.DEEP_LAVENDER;
    ctx.fillRect(part.x, part.y + part.h - 10, part.w, 1);
  }

  /** Renders a featured museum exhibit bay: overhead lamp, spotlight cone, large framed piece & plaque. */
  private renderWorkExhibitBay(
    ctx: CanvasRenderingContext2D,
    bay: WorkExhibitBay,
  ): void {
    const { frameX: fx, frameY: fy, frameW: fw, frameH: fh, plaqueY } = bay;
    const cx = fx + Math.round(fw / 2);
    const isActive = this.activeInteractable?.id === bay.id;
    const isVisited = this.visitedIds.has(bay.id);

    // 1. Soft trapezoidal spotlight cone above & across the exhibit
    const lampW = 26;
    const lampX = Math.round(cx - lampW / 2);
    const lampY = fy - 5;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lampX + 2, lampY + 3);
    ctx.lineTo(lampX + lampW - 2, lampY + 3);
    ctx.lineTo(fx + fw + 8, fy + fh + 16);
    ctx.lineTo(fx - 8, fy + fh + 16);
    ctx.closePath();
    ctx.fillStyle = PALETTE.WARM_CREAM;
    ctx.globalAlpha = isActive ? 0.2 : 0.12;
    ctx.fill();
    ctx.restore();

    // Overhead gallery lamp fixture
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(lampX - 1, lampY - 1, lampW + 2, 5);
    ctx.fillStyle = PALETTE.DARK_STONE;
    ctx.fillRect(lampX, lampY, lampW, 2);
    ctx.fillStyle = isActive ? PALETTE.WHITE : PALETTE.HAIR_YELLOW;
    ctx.fillRect(lampX + 2, lampY + 2, lampW - 4, 1);

    // 2. Large wall piece frame (bevelled museum wood + cream mat + inner art window)
    // Soft wall drop shadow
    ctx.fillStyle = PALETTE.INK;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(fx + 2, fy + fh + 1, fw, 2);
    ctx.globalAlpha = 1;

    // Active pulse highlight outline
    if (isActive) {
      const pulse = prefersReducedMotion()
        ? true
        : Math.floor(this.elapsed * 4) % 2 === 0;
      ctx.fillStyle = pulse ? PALETTE.WHITE : PALETTE.HAIR_YELLOW;
      ctx.fillRect(fx - 2, fy - 2, fw + 4, fh + 4);
    }

    // Outer ink border
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(fx - 1, fy - 1, fw + 2, fh + 2);

    // Wood frame body + bevel
    ctx.fillStyle = PALETTE.BARK;
    ctx.fillRect(fx, fy, fw, fh);
    ctx.fillStyle = PALETTE.WARM_WOOD;
    ctx.fillRect(fx, fy, fw, 2);
    ctx.fillRect(fx, fy, 2, fh);
    ctx.fillStyle = PALETTE.DEEP_TIMBER;
    ctx.fillRect(fx + 1, fy + fh - 2, fw - 1, 2);
    ctx.fillRect(fx + fw - 2, fy + 1, 2, fh - 1);

    // Inner cream gallery mat board
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(fx + 2, fy + 2, fw - 4, fh - 4);
    ctx.fillStyle = PALETTE.WARM_CREAM;
    ctx.fillRect(fx + 3, fy + 3, fw - 6, fh - 6);

    // Inner art window (44x33 = exact 4:3): fallback pixel art on canvas (covered 1:1 by crisp overlay)
    const artX = fx + 5;
    const artY = fy + 5;
    const artW = fw - 10;
    const artH = fh - 10;
    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(artX - 1, artY - 1, artW + 2, artH + 2);
    if (!this.workThumbEls.has(bay.id)) {
      this.drawWorkPlaceholderArt(ctx, bay.theme, artX, artY, artW, artH);
    } else {
      ctx.fillStyle = PALETTE.WARM_CREAM;
      ctx.fillRect(artX, artY, artW, artH);
    }

    // Subtle ambient dust motes drifting inside the spotlight cone (disabled under reduced motion)
    if (!prefersReducedMotion()) {
      for (let m = 0; m < 4; m++) {
        const seed = fx * 0.13 + m * 1.91;
        const cycle = (this.elapsed * (0.14 + m * 0.025) + seed) % 1;
        const mx = Math.round(
          cx + Math.sin(this.elapsed * 0.8 + seed * 3) * (10 + m * 7),
        );
        const my = Math.round(lampY + 5 + cycle * (fh + 18));
        const alpha = Math.sin(cycle * Math.PI) * (isActive ? 0.55 : 0.35);
        if (alpha > 0.05) {
          ctx.fillStyle = m % 2 === 0 ? PALETTE.WHITE : PALETTE.WARM_CREAM;
          ctx.globalAlpha = alpha;
          ctx.fillRect(mx, my, 1, 1);
        }
      }
      ctx.globalAlpha = 1;
    }

    // Visited badge at top-right of frame
    if (isVisited) {
      this.ctx.assets.draw(ctx, 'ui.visitedTick', fx + fw - 6, fy - 3);
    }

    // 3. Generously padded museum wall plaque directly beneath the frame (Title + Role)
    const titleUpper = bay.project.title.toUpperCase();
    const roleShort = this.formatPlaqueRole(bay.project.role);
    const titleW = measurePixelText(titleUpper, { font: '4x5', scale: 1, spacing: 1 }).width;
    const roleW = measurePixelText(roleShort, { font: '4x5', scale: 1, spacing: 1 }).width;
    const plaqueW = Math.max(92, titleW + 14, roleW + 14);
    const plaqueH = 17;
    const px = Math.max(
      this.bounds.minX + 4,
      Math.min(this.bounds.maxX - 4 - plaqueW, Math.round(cx - plaqueW / 2)),
    );
    const plaqueCx = Math.round(px + plaqueW / 2);

    ctx.fillStyle = PALETTE.INK;
    ctx.fillRect(px - 1, plaqueY - 1, plaqueW + 2, plaqueH + 2);
    ctx.fillStyle = PALETTE.WARM_CREAM;
    ctx.fillRect(px, plaqueY, plaqueW, plaqueH);
    ctx.fillStyle = PALETTE.WHITE;
    ctx.fillRect(px, plaqueY, plaqueW, 1);
    ctx.fillStyle = PALETTE.WARM_WOOD;
    ctx.fillRect(px, plaqueY + plaqueH - 1, plaqueW, 1);

    drawPixelText(ctx, titleUpper, plaqueCx, plaqueY + 2, {
      color: PALETTE.INK,
      font: '4x5',
      scale: 1,
      spacing: 1,
      align: 'center',
    });
    drawPixelText(ctx, roleShort, plaqueCx, plaqueY + 9, {
      color: PALETTE.DARK_STONE,
      font: '4x5',
      scale: 1,
      spacing: 1,
      align: 'center',
    });
  }

  /** Formats a project's role cleanly for the compact museum wall plaque. */
  private formatPlaqueRole(role: string): string {
    const clean = role.replace(/\s*\([^)]*\)/g, '').trim().toUpperCase();
    if (clean.length <= 16) return clean;
    if (clean.includes('PRODUCT DESIGNER')) return 'PRODUCT DESIGNER';
    return `${clean.slice(0, 15)}.`;
  }

  /** Tasteful Art-Bible pixel placeholder art per exhibitTheme (replaced by quantized thumbs in Phase B). */
  private drawWorkPlaceholderArt(
    ctx: CanvasRenderingContext2D,
    theme: ExhibitTheme,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    if (theme === 'travel') {
      // Sunlit horizon + sea + route card
      ctx.fillStyle = PALETTE.POND_SHIMMER;
      ctx.fillRect(x, y, w, Math.round(h * 0.55));
      ctx.fillStyle = PALETTE.POND_WATER;
      ctx.fillRect(x, y + Math.round(h * 0.55), w, h - Math.round(h * 0.55));
      // Warm sun
      ctx.fillStyle = PALETTE.HAIR_YELLOW;
      ctx.fillRect(x + w - 12, y + 3, 6, 6);
      // Distant hills
      ctx.fillStyle = PALETTE.DEEP_SAGE;
      ctx.fillRect(x, y + 10, 18, 5);
      ctx.fillStyle = PALETTE.LUSH_GREEN;
      ctx.fillRect(x + 12, y + 11, 20, 4);
      // Crisp floating UI ticket card
      ctx.fillStyle = PALETTE.INK;
      ctx.fillRect(x + 6, y + 6, 22, 13);
      ctx.fillStyle = PALETTE.WARM_CREAM;
      ctx.fillRect(x + 7, y + 7, 20, 11);
      ctx.fillStyle = PALETTE.CORAL;
      ctx.fillRect(x + 9, y + 9, 8, 3);
      ctx.fillStyle = PALETTE.INDIGO;
      ctx.fillRect(x + 9, y + 14, 14, 2);
    } else if (theme === 'craft') {
      // Warm terracotta studio + handcrafted ceramic vase & weave swatches
      ctx.fillStyle = PALETTE.SAND;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = PALETTE.CORAL_LIGHT;
      ctx.fillRect(x + 4, y + 2, 18, h - 4);
      // Arch & ceramic silhouette
      ctx.fillStyle = PALETTE.CORAL;
      ctx.fillRect(x + 8, y + 6, 10, 12);
      ctx.fillStyle = PALETTE.CORAL_SHADOW;
      ctx.fillRect(x + 10, y + 4, 6, 3);
      // Editorial product grid card on right
      ctx.fillStyle = PALETTE.INK;
      ctx.fillRect(x + 25, y + 4, 18, 16);
      ctx.fillStyle = PALETTE.WARM_CREAM;
      ctx.fillRect(x + 26, y + 5, 16, 14);
      ctx.fillStyle = PALETTE.BARK;
      ctx.fillRect(x + 28, y + 7, 5, 5);
      ctx.fillStyle = PALETTE.LUSH_GREEN;
      ctx.fillRect(x + 35, y + 7, 5, 5);
      ctx.fillStyle = PALETTE.DEEP_TIMBER;
      ctx.fillRect(x + 28, y + 14, 12, 2);
    } else if (theme === 'learning') {
      // Indigo study board + open lesson card + mint progress bar
      ctx.fillStyle = PALETTE.INDIGO_SHADOW;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = PALETTE.WARM_CREAM;
      ctx.fillRect(x + 5, y + 4, w - 10, h - 8);
      ctx.fillStyle = PALETTE.MINT;
      ctx.fillRect(x + 8, y + 7, 16, 3);
      ctx.fillStyle = PALETTE.HAIR_YELLOW;
      ctx.fillRect(x + 27, y + 7, 10, 3);
      ctx.fillStyle = PALETTE.MID_STONE;
      ctx.fillRect(x + 8, y + 13, 28, 2);
      ctx.fillRect(x + 8, y + 17, 20, 2);
    } else {
      // Generic clean editorial composition
      ctx.fillStyle = PALETTE.LAVENDER;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = PALETTE.WARM_CREAM;
      ctx.fillRect(x + 6, y + 4, w - 12, h - 8);
      ctx.fillStyle = PALETTE.INDIGO;
      ctx.fillRect(x + 9, y + 7, 14, 10);
      ctx.fillStyle = PALETTE.CORAL;
      ctx.fillRect(x + 26, y + 7, 12, 4);
      ctx.fillStyle = PALETTE.DARK_STONE;
      ctx.fillRect(x + 26, y + 13, 10, 2);
    }
  }

  /** Renders Art-Bible themed side props beside each My Work exhibit (with 2-frame idle animation). */
  private renderWorkThemeProp(
    ctx: CanvasRenderingContext2D,
    prop: WorkThemeProp,
  ): void {
    const { theme, kind, x, y, w, h, phase } = prop;
    const reduced = prefersReducedMotion();
    const frame = reduced ? 0 : Math.floor(this.elapsed * 1.8 + phase) % 2;

    if (kind === 'floor') {
      // Soft ground shadow beneath floor prop
      ctx.fillStyle = PALETTE.INK;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(x + 1, y + h - 2, w - 2, 3);
      ctx.globalAlpha = 1;
    }

    if (theme === 'travel') {
      if (kind === 'wall') {
        // Map pinboard: wood frame + cream map + blue sea + green land + pulsing route pin
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = PALETTE.BARK;
        ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = PALETTE.WARM_CREAM;
        ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
        // Sea & islands
        ctx.fillStyle = PALETTE.POND_SHIMMER;
        ctx.fillRect(x + 3, y + 3, 7, 10);
        ctx.fillStyle = PALETTE.LUSH_GREEN;
        ctx.fillRect(x + 10, y + 4, 8, 5);
        ctx.fillRect(x + 6, y + 10, 6, 4);
        // Route dotted line
        ctx.fillStyle = PALETTE.DEEP_TIMBER;
        ctx.fillRect(x + 8, y + 11, 2, 1);
        ctx.fillRect(x + 11, y + 9, 2, 1);
        // Pushpins (2-frame idle pulse on destination pin)
        ctx.fillStyle = PALETTE.CORAL;
        ctx.fillRect(x + 6, y + 11, 2, 2);
        ctx.fillStyle = frame === 0 ? PALETTE.CORAL : PALETTE.HAIR_YELLOW;
        ctx.fillRect(x + 14, y + 6, 2, 2);
        if (frame === 1) {
          ctx.fillStyle = PALETTE.WHITE;
          ctx.fillRect(x + 14, y + 5, 1, 1);
        }
      } else {
        // Leather suitcase (left) + indigo passport (right)
        const sx = x;
        const sy = y + 3;
        // Handle
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(sx + 5, sy - 3, 6, 3);
        ctx.fillStyle = PALETTE.DEEP_TIMBER;
        ctx.fillRect(sx + 6, sy - 2, 4, 2);
        // Suitcase body
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(sx, sy, 16, 12);
        ctx.fillStyle = PALETTE.BARK;
        ctx.fillRect(sx + 1, sy + 1, 14, 10);
        ctx.fillStyle = PALETTE.WARM_WOOD;
        ctx.fillRect(sx + 1, sy + 1, 14, 2);
        // Straps & brass clasps
        ctx.fillStyle = PALETTE.DEEP_TIMBER;
        ctx.fillRect(sx + 4, sy + 1, 2, 10);
        ctx.fillRect(sx + 10, sy + 1, 2, 10);
        ctx.fillStyle = frame === 0 ? PALETTE.HAIR_YELLOW : PALETTE.WHITE;
        ctx.fillRect(sx + 4, sy + 5, 2, 2);
        ctx.fillStyle = PALETTE.HAIR_YELLOW;
        ctx.fillRect(sx + 10, sy + 5, 2, 2);
        // Tiny travel sticker
        ctx.fillStyle = PALETTE.CORAL;
        ctx.fillRect(sx + 7, sy + 7, 2, 2);
        // Passport tucked beside suitcase
        const px = x + 15;
        const py = y + 7;
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(px, py, 7, 8);
        ctx.fillStyle = PALETTE.INDIGO_SHADOW;
        ctx.fillRect(px + 1, py + 1, 5, 6);
        ctx.fillStyle = PALETTE.HAIR_YELLOW;
        ctx.fillRect(px + 2, py + 3, 3, 2);
      }
    } else if (theme === 'craft') {
      if (kind === 'wall') {
        // Two-tier shelf of handmade items (ceramic vase, woven bowl, yarn)
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x, y + 6, w, 3);
        ctx.fillRect(x, y + 14, w, 3);
        ctx.fillStyle = PALETTE.WARM_WOOD;
        ctx.fillRect(x + 1, y + 7, w - 2, 1);
        ctx.fillRect(x + 1, y + 15, w - 2, 1);

        // Top shelf: terracotta vase + sage mug
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 2, y + 1, 6, 6);
        ctx.fillStyle = PALETTE.CORAL;
        ctx.fillRect(x + 3, y + 2, 4, 4);
        ctx.fillStyle = frame === 0 ? PALETTE.CORAL_LIGHT : PALETTE.WHITE;
        ctx.fillRect(x + 4, y + 2, 1, 2);

        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 12, y + 2, 6, 5);
        ctx.fillStyle = PALETTE.MINT;
        ctx.fillRect(x + 13, y + 3, 4, 3);

        // Bottom shelf: cream yarn ball + woven basket
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 3, y + 10, 6, 5);
        ctx.fillStyle = PALETTE.WARM_CREAM;
        ctx.fillRect(x + 4, y + 11, 4, 3);
        ctx.fillStyle = PALETTE.HAIR_YELLOW;
        ctx.fillRect(x + 5, y + 12, 2, 1);

        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 11, y + 10, 8, 5);
        ctx.fillStyle = PALETTE.BARK;
        ctx.fillRect(x + 12, y + 11, 6, 3);
        ctx.fillStyle = PALETTE.SAND;
        ctx.fillRect(x + 13, y + 12, 4, 1);
      } else {
        // Small crafts table with clay pot, fabric swatch & gentle glint
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x, y + 4, w, 7);
        ctx.fillRect(x + 2, y + 11, 3, 5);
        ctx.fillRect(x + w - 5, y + 11, 3, 5);
        // Tabletop
        ctx.fillStyle = PALETTE.WARM_WOOD;
        ctx.fillRect(x + 1, y + 5, w - 2, 4);
        ctx.fillStyle = PALETTE.SAND;
        ctx.fillRect(x + 1, y + 5, w - 2, 1);
        ctx.fillStyle = PALETTE.BARK;
        ctx.fillRect(x + 1, y + 9, w - 2, 1);
        // Legs
        ctx.fillStyle = PALETTE.DEEP_TIMBER;
        ctx.fillRect(x + 3, y + 11, 1, 4);
        ctx.fillRect(x + w - 4, y + 11, 1, 4);
        // Crafts on top: terracotta clay piece + woven coral swatch
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 3, y + 1, 6, 5);
        ctx.fillStyle = PALETTE.CORAL;
        ctx.fillRect(x + 4, y + 2, 4, 3);
        ctx.fillStyle = frame === 0 ? PALETTE.CORAL_LIGHT : PALETTE.WHITE;
        ctx.fillRect(x + 5, y + 2, 1, 1);

        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 11, y + 3, 8, 4);
        ctx.fillStyle = PALETTE.WARM_CREAM;
        ctx.fillRect(x + 12, y + 4, 6, 2);
        ctx.fillStyle = PALETTE.INDIGO;
        ctx.fillRect(x + 14, y + 4, 2, 2);
      }
    } else if (theme === 'learning') {
      if (kind === 'wall') {
        // Small chalkboard with chalk diagram & blinking cursor
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = PALETTE.BARK;
        ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
        ctx.fillStyle = PALETTE.PINE_SHADOW;
        ctx.fillRect(x + 2, y + 2, w - 4, h - 5);
        // Chalk lines
        ctx.fillStyle = PALETTE.WARM_CREAM;
        ctx.fillRect(x + 4, y + 5, 8, 1);
        ctx.fillRect(x + 4, y + 8, 11, 1);
        if (frame === 1) {
          ctx.fillStyle = PALETTE.HAIR_YELLOW;
          ctx.fillRect(x + 16, y + 8, 2, 2);
        }
        // Chalk tray
        ctx.fillStyle = PALETTE.WARM_WOOD;
        ctx.fillRect(x + 2, y + h - 3, w - 4, 2);
      } else {
        // Tidy bookstack with swaying bookmark ribbon
        const bx = x + 3;
        // Bottom book (indigo)
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(bx, y + 10, 16, 5);
        ctx.fillStyle = PALETTE.INDIGO;
        ctx.fillRect(bx + 1, y + 11, 14, 3);
        ctx.fillStyle = PALETTE.WARM_CREAM;
        ctx.fillRect(bx + 12, y + 11, 3, 3);
        // Middle book (coral)
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(bx + 1, y + 6, 14, 5);
        ctx.fillStyle = PALETTE.CORAL;
        ctx.fillRect(bx + 2, y + 7, 12, 3);
        // Top book (mint)
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(bx + 2, y + 2, 12, 5);
        ctx.fillStyle = PALETTE.MINT;
        ctx.fillRect(bx + 3, y + 3, 10, 3);
        // Bookmark ribbon (2-frame sway)
        ctx.fillStyle = PALETTE.HAIR_YELLOW;
        ctx.fillRect(bx + 8 + frame, y + 4, 2, 4);
      }
    } else {
      // Generic: subtle gallery sconce on wall; plant + small side table on floor
      if (kind === 'wall') {
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 5, y + 2, 12, 13);
        ctx.fillStyle = PALETTE.WARM_WOOD;
        ctx.fillRect(x + 6, y + 3, 10, 11);
        ctx.fillStyle = PALETTE.WARM_CREAM;
        ctx.fillRect(x + 7, y + 4, 8, 9);
        ctx.fillStyle = PALETTE.LUSH_GREEN;
        ctx.fillRect(x + 9, y + 6, 4, 5);
        ctx.fillStyle = frame === 0 ? PALETTE.SUNLIT_SAGE : PALETTE.MINT_LIGHT;
        ctx.fillRect(x + 10, y + 6, 2, 2);
      } else {
        // Small side table + potted plant with 2-frame leaf sway
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 2, y + 8, 18, 4);
        ctx.fillRect(x + 4, y + 12, 3, 4);
        ctx.fillRect(x + 15, y + 12, 3, 4);
        ctx.fillStyle = PALETTE.WARM_WOOD;
        ctx.fillRect(x + 3, y + 9, 16, 2);
        ctx.fillStyle = PALETTE.DEEP_TIMBER;
        ctx.fillRect(x + 5, y + 12, 1, 3);
        ctx.fillRect(x + 16, y + 12, 1, 3);
        // Terracotta pot
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 7, y + 4, 8, 5);
        ctx.fillStyle = PALETTE.CORAL;
        ctx.fillRect(x + 8, y + 5, 6, 3);
        // Leafy plant (2-frame gentle sway)
        ctx.fillStyle = PALETTE.INK;
        ctx.fillRect(x + 6 + frame, y, 10, 5);
        ctx.fillStyle = PALETTE.LUSH_GREEN;
        ctx.fillRect(x + 7 + frame, y + 1, 8, 3);
        ctx.fillStyle = PALETTE.SUNLIT_SAGE;
        ctx.fillRect(x + 8 + frame, y + 1, 4, 2);
      }
    }
  }

  private buildAiWorkshop(): void {
    const stages = CONTENT.aiWorkflow.stages;
    if (stages.length === 0) return;

    const stationW = 28;
    const stationH = 22;

    // Winding S-curve positions: 1 (bottom-left) -> 2 -> 3 (bottom-right) -> 4 (top-right) -> 5 -> 6 (top-left) -> North Monitor
    const sCurveSlots: readonly { readonly x: number; readonly y: number }[] = [
      { x: 32, y: 132 },  // 1. Problem brief
      { x: 116, y: 116 }, // 2. Secondary research
      { x: 232, y: 118 }, // 3. Primary research
      { x: 248, y: 56 },  // 4. Validation
      { x: 148, y: 66 },  // 5. Design exploration
      { x: 42, y: 54 },   // 6. Usability testing
    ];

    const stationSpriteMap: Record<string, string> = {
      problem: 'ai.station.problem',
      secondary: 'ai.station.secondary',
      primary: 'ai.station.primary',
      validation: 'ai.station.validation',
      design: 'ai.station.design',
      usability: 'ai.station.usability',
    };

    stages.forEach((stage, index) => {
      const slot = sCurveSlots[index] ?? {
        x: 42 + ((index * 52) % (this.roomWidth - 110)),
        y: 66,
      };
      const propId = `ai-${stage.id}`;
      const animPrefix = stationSpriteMap[stage.id] ?? 'ai.station.problem';
      const solid: Rect = {
        x: slot.x + 2,
        y: slot.y + 8,
        w: stationW - 4,
        h: stationH - 10,
      };

      this.props.push({
        id: propId,
        spriteKey: `${animPrefix}.0`,
        x: slot.x,
        y: slot.y,
        width: stationW,
        height: stationH,
        label: stage.name,
        solid,
        aiStageId: stage.id,
        aiAnimPrefix: animPrefix,
        numberBadge: String(stage.number),
      });
      this.solids.push(solid);

      const centerX = slot.x + Math.round(stationW / 2);
      const centerY = slot.y + stationH - 4;
      this.aiStations.push({ stageId: stage.id, cx: centerX, cy: centerY });

      this.interactables.push(
        new Interactable({
          id: propId,
          triggerX: centerX,
          triggerY: slot.y + stationH + 4,
          promptX: centerX,
          promptY: slot.y + 1,
          radius: 25,
          label: `${stage.name} E`,
          onInteract: () => {
            this.visitedIds.add(propId);
            this.ctx.openPanel({ kind: 'ai', stage });
          },
        }),
      );
    });

    // Entrance "How to read this room" Legend sign (right of entrance mat)
    const signX = 192;
    const signY = 144;
    const signW = 20;
    const signH = 20;
    const signSolid: Rect = {
      x: signX + 3,
      y: signY + 9,
      w: signW - 6,
      h: signH - 10,
    };
    this.props.push({
      id: 'ai-legend-sign',
      spriteKey: 'ai.legend.sign',
      x: signX,
      y: signY,
      width: signW,
      height: signH,
      label: 'How to read this room',
      solid: signSolid,
      numberBadge: '?',
    });
    this.solids.push(signSolid);

    this.interactables.push(
      new Interactable({
        id: 'ai-legend-sign',
        triggerX: signX + Math.round(signW / 2),
        triggerY: signY + signH - 2,
        promptX: signX + Math.round(signW / 2),
        promptY: signY + 1,
        radius: 24,
        label: 'How to read E',
        onInteract: () => {
          this.ctx.openPanel({ kind: 'ai-legend' });
        },
      }),
    );

    // North-wall Main Monitor finale trigger (only active once all 6 stages are completed)
    this.aiFinaleInteractable = new Interactable({
      id: 'ai-finale-monitor',
      triggerX: 160,
      triggerY: 42,
      promptX: 160,
      promptY: 28,
      radius: 26,
      label: 'Main Monitor E',
      onInteract: () => {
        this.ctx.openPanel({ kind: 'ai-finale' });
      },
    });
  }

  private buildPetShop(): void {
    const bedW = 24;
    const bedH = 18;
    const walkableW = this.bounds.maxX - this.bounds.minX;
    const topRow = PET_CATALOG.slice(0, 3);
    const bottomRow = PET_CATALOG.slice(3);

    const placeStalls = (list: typeof PET_CATALOG, y: number): void => {
      const step = walkableW / (list.length + 1);
      list.forEach((pet, idx) => {
        const centerX = Math.round(this.bounds.minX + step * (idx + 1));
        const x = Math.round(centerX - bedW / 2);
        const propId = `petshop-${pet.id}`;
        const solid: Rect = { x: x + 2, y: y + 4, w: bedW - 4, h: bedH - 6 };

        this.props.push({
          id: propId,
          spriteKey: 'prop.petbed',
          x,
          y,
          width: bedW,
          height: bedH,
          label: `${pet.name.toUpperCase()} ${pet.price}G`,
          solid,
          petId: pet.id,
        });
        this.solids.push(solid);

        this.interactables.push(
          new Interactable({
            id: propId,
            triggerX: centerX,
            triggerY: y + bedH + 8,
            promptX: centerX,
            promptY: y - 4,
            radius: 26,
            label: 'Press E',
            onInteract: () => {
              this.ctx.openPanel({ kind: 'pet-shop', pet });
            },
          }),
        );
      });
    };

    placeStalls(topRow, 42);
    placeStalls(bottomRow, 102);
  }

  private buildFarmBarn(): void {
    const stallW = 24;
    const stallH = 18;
    const walkableW = this.bounds.maxX - this.bounds.minX;
    const topRow = MOUNT_CATALOG.slice(0, 3);
    const bottomRow = MOUNT_CATALOG.slice(3);

    const placeStalls = (list: typeof MOUNT_CATALOG, y: number): void => {
      const step = walkableW / (list.length + 1);
      list.forEach((mount, idx) => {
        const centerX = Math.round(this.bounds.minX + step * (idx + 1));
        const x = Math.round(centerX - stallW / 2);
        const propId = `farm-${mount.id}`;
        const solid: Rect = { x: x + 2, y: y + 4, w: stallW - 4, h: stallH - 6 };

        this.props.push({
          id: propId,
          spriteKey: 'prop.haystall',
          x,
          y,
          width: stallW,
          height: stallH,
          label: `${mount.name.split(' ')[1]?.toUpperCase() ?? mount.name.toUpperCase()} ${mount.price}G`,
          solid,
          mountId: mount.id,
        });
        this.solids.push(solid);

        this.interactables.push(
          new Interactable({
            id: propId,
            triggerX: centerX,
            triggerY: y + stallH + 8,
            promptX: centerX,
            promptY: y - 6,
            radius: 26,
            label: 'Press E',
            onInteract: () => {
              this.ctx.openPanel({ kind: 'mount-shop', mount });
            },
          }),
        );
      });
    };

    placeStalls(topRow, 44);
    placeStalls(bottomRow, 104);
  }
}
