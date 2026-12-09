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
import { CONTENT } from '../content';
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
}

interface DecorPlacement {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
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

  constructor(ctx: SceneContext, id: HouseSceneId) {
    this.ctx = ctx;
    this.id = id;

    if (id === 'work') {
      const count = Math.max(2, Math.min(8, CONTENT.projects.length));
      const neededWidth =
        count * INTERIOR.FRAME_WIDTH +
        (count - 1) * INTERIOR.FRAME_GAP +
        GAME.TILE_SIZE * 4;
      this.cols = Math.max(INTERIOR.COLS, Math.ceil(neededWidth / GAME.TILE_SIZE));
      this.rows = INTERIOR.ROWS;
      this.wallTopTiles = INTERIOR.GALLERY_WALL_TOP_TILES;
    } else if (id === 'ai' || id === 'petshop' || id === 'farm') {
      this.cols = 20;
      this.rows = 12;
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
      this.floorDecor.push({ key: 'interior.rug.about', x: 100, y: 78, w: 56, h: 36 });
      this.wallDecor.push({ key: 'interior.window', x: 72, y: 5, w: 24, h: 20 });
      this.wallDecor.push({ key: 'interior.window', x: 160, y: 5, w: 24, h: 20 });
      standing('interior.plantsmall', minX + 2, maxY - 20, 14, 18, true);
      standing('interior.plantsmall', maxX - 16, maxY - 20, 14, 18, true);
    } else if (this.id === 'work') {
      const benches = Math.max(1, Math.floor(this.roomWidth / 160));
      for (let i = 0; i < benches; i++) {
        const cx = Math.round((this.roomWidth * (i + 1)) / (benches + 1));
        standing('interior.bench', cx - 16, 88, 32, 16, true);
      }
    } else if (this.id === 'ai') {
      this.wallDecor.push({ key: 'interior.pegboard', x: Math.round(this.roomWidth * 0.2) - 16, y: 6, w: 32, h: 16 });
      this.wallDecor.push({ key: 'interior.pegboard', x: Math.round(this.roomWidth * 0.8) - 16, y: 6, w: 32, h: 16 });
      standing('interior.crate', minX + 2, maxY - 20, 20, 18, true);
      standing('interior.crate', maxX - 22, maxY - 20, 20, 18, true);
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

  public handleCanvasClick(logicalX: number, logicalY: number): void {
    if (!this.activeInteractable) return;
    const cam = this.camera.getRenderOffset();
    if (this.activeInteractable.isPromptHit(logicalX + cam.x, logicalY + cam.y)) {
      this.ctx.audio.playInteract();
      this.activeInteractable.onInteract();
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
    // Prioritize room props/frames/stalls first; fall back to petting your dog
    this.activeInteractable = findActiveInteractable(
      this.interactables,
      center.x,
      center.y,
    );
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
      this.ctx.assets.draw(ctx, d.key, d.x, d.y);
    }
    for (const d of this.floorDecor) {
      this.ctx.assets.draw(ctx, d.key, d.x, d.y);
    }

    // 2. Exit door mat
    this.ctx.assets.draw(
      ctx,
      `interior.doormat.${this.id}`,
      this.doorMatRect.x,
      this.doorMatRect.y,
    );

    const exitCx = Math.round(this.doorMatRect.x + this.doorMatRect.w / 2);
    if (!this.ctx.isPanelOpen()) {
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

    // 3. Wall-mounted gallery frames
    const floorProps: RoomPropPlacement[] = [];
    for (const prop of this.props) {
      if (prop.isGalleryFrame) {
        this.renderGalleryFrame(ctx, prop);
      } else {
        floorProps.push(prop);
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
        draw: () => this.ctx.assets.draw(ctx, d.key, d.x, d.y),
      })),
    ];

    if (this.id === 'about') {
      // Cozy idle cat curled up on the coral rug (static when reduced motion is preferred)
      const catFrame = prefersReducedMotion()
        ? 0
        : Math.floor(this.elapsed * 1.4) % 2;
      drawList.push({
        sortY: 98,
        draw: () => {
          this.ctx.assets.draw(ctx, `ambient.cat.${catFrame}`, 136, 84);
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

    // 5. Interaction prompt bubbles on top (hidden while any modal panel is open)
    if (!this.ctx.isPanelOpen()) {
      for (const item of this.interactables) {
        item.renderPrompt(ctx);
      }
      if (this.ctx.companions.getEquippedPet()) {
        this.petInteractable.renderPrompt(ctx);
      }
    }

    ctx.restore();
  }

  private renderGalleryFrame(
    ctx: CanvasRenderingContext2D,
    prop: RoomPropPlacement,
  ): void {
    // Soft spotlight cone (dithered, palette-only) + lighting strip above the frame
    this.ctx.assets.draw(ctx, 'interior.cone', prop.x - 4, prop.y - 4);
    this.ctx.assets.draw(ctx, 'interior.lightstrip', prop.x + 2, prop.y - 8);
    this.ctx.assets.draw(ctx, prop.spriteKey, prop.x, prop.y);
    this.ctx.assets.draw(
      ctx,
      `interior.thumb.${(prop.thumb ?? 0) % 4}`,
      prop.x + 4,
      prop.y + 4,
    );
    if (this.activeInteractable?.id === prop.id) {
      this.drawHighlight(ctx, prop.spriteKey, prop.x, prop.y);
    }

    if (!this.ctx.isPanelOpen()) {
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
    );
  }

  private renderFloorProp(
    ctx: CanvasRenderingContext2D,
    prop: RoomPropPlacement,
  ): void {
    const reduced = prefersReducedMotion();
    const animFrame = reduced ? 0 : Math.floor(this.elapsed * 3.2) % 2;
    const isNear = this.activeInteractable?.id === prop.id;

    if (isNear) {
      this.drawHighlight(ctx, prop.spriteKey, prop.x, prop.y);
    }
    const spriteKey =
      !reduced &&
      prop.spriteKey === 'prop.monitor' &&
      Math.floor(this.elapsed * 2) % 2 === 1
        ? 'prop.monitor.1'
        : prop.spriteKey;
    this.ctx.assets.draw(ctx, spriteKey, prop.x, prop.y);

    let plaqueLabel = prop.label;
    let isChecked = this.visitedIds.has(prop.id);

    if (prop.petId) {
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

    if (!this.ctx.isPanelOpen()) {
      this.drawPropPlaque(
        ctx,
        Math.round(prop.x + prop.width / 2),
        prop.y + prop.height + 5,
        plaqueLabel,
      );
    }

    if (isChecked) {
      this.ctx.assets.draw(ctx, 'ui.visitedTick', prop.x + prop.width - 6, prop.y - 3);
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
    const x = Math.round(centerX - w / 2);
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
    drawPixelText(ctx, label, centerX, y + 2, {
      color: PALETTE.INK,
      font: '4x5',
      scale: 1,
      spacing: 1,
      align: 'center',
    });
  }

  private triggerExit(): void {
    this.exitTriggered = true;
    this.ctx.transitionTo(
      'village',
      { spawn: this.returnSpawn },
      this.getTransitionFocus(),
    );
  }

  /* --- Room Builders --- */

  private buildAboutRoom(): void {
    const sections = CONTENT.about.roomSections;
    const presetSlots: readonly { x: number; y: number }[] = [
      { x: 34, y: 88 },  // 1. Autobiography (bottom-left)
      { x: 34, y: 36 },  // 2. Skills (top-left)
      { x: 114, y: 36 }, // 3. Work Experience (top-center)
      { x: 194, y: 88 }, // 4. Chest (bottom-right)
      { x: 194, y: 36 }, // 5. Contact (top-right)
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
            this.ctx.companions.awardContentInspect(section.id);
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
        thumb: index,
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
            this.ctx.companions.awardContentInspect(propId);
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
              this.ctx.companions.awardContentInspect(propId);
              this.ctx.openPanel({ kind: 'ai', stage });
            },
          }),
        );
      });
    };

    placeRow(stages.slice(0, topCount), 0, 40);
    if (bottomCount > 0) {
      placeRow(stages.slice(topCount), topCount, 98);
    }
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
