/**
 * Village Scene — 2D top-down pixel-art hub with 5 houses:
 * - "ABOUT ME" (Coral Cottage), "MY WORK" (Indigo Studio), "HOW I USE AI" (Mint Workshop)
 * - "PET SHOP" (Adopt pixel dogs that follow everywhere)
 * - "THE FARM" (Buy farm animals to ride around the village)
 *
 * Also features collectible spinning gold coins, following pet Y-sorting,
 * mount speed boost + R to dismount/mount, and auto-parking outside doors.
 */

import {
  COMPANIONS,
  Direction,
  GAME,
  HOUSE_ACCENTS,
  HouseSceneId,
  PALETTE,
  PLAYER,
  VILLAGE,
} from '../constants';
import { AmbientCreatures } from '../entities/ambientCreatures';
import {
  findActiveInteractable,
  Interactable,
} from '../entities/interactable';
import { PetFollower } from '../entities/petFollower';
import { Player } from '../entities/player';
import { StaticProp, YSortable } from '../entities/prop';
import { Camera } from '../systems/camera';
import { Rect, WorldBounds } from '../systems/collision';
import { prefersReducedMotion } from '../systems/motion';
import { Scene, SceneContext, SceneEnterPayload, SpawnPoint } from './scene';

type TileKind =
  | 'grass.0'
  | 'grass.1'
  | 'grass.2'
  | 'flower.coral'
  | 'flower.yellow'
  | 'sand'
  | 'stone'
  | 'water'
  | 'lilypad'
  | 'pond.n'
  | 'pond.s'
  | 'pond.w'
  | 'pond.e';

interface CollectibleCoin {
  readonly x: number;
  readonly y: number;
  collected: boolean;
}

interface ParkedMount {
  readonly x: number;
  readonly y: number;
  readonly facing: Direction;
}

const MAP_WIDTH = VILLAGE.COLS * GAME.TILE_SIZE;
const MAP_HEIGHT = VILLAGE.ROWS * GAME.TILE_SIZE;

const DEFAULT_SPAWN: SpawnPoint = {
  x: 16 * GAME.TILE_SIZE - PLAYER.SPRITE_WIDTH / 2,
  y: 11 * GAME.TILE_SIZE,
  facing: 'down',
};

interface HouseDef {
  readonly id: HouseSceneId;
  readonly label: string;
  readonly spriteKey: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly doorOffsetX: number;
}

const HOUSE_DEFS: readonly HouseDef[] = [
  {
    id: 'about',
    label: 'ABOUT ME',
    spriteKey: 'village.house.about',
    tileX: 3,
    tileY: 4,
    doorOffsetX: 32,
  },
  {
    id: 'work',
    label: 'MY WORK',
    spriteKey: 'village.house.work',
    tileX: 14,
    tileY: 3,
    doorOffsetX: 32,
  },
  {
    id: 'ai',
    label: 'HOW I USE AI',
    spriteKey: 'village.house.ai',
    tileX: 25,
    tileY: 4,
    doorOffsetX: 29,
  },
  {
    id: 'petshop',
    label: 'PET SHOP',
    spriteKey: 'village.house.petshop',
    tileX: 4,
    tileY: 14,
    doorOffsetX: 32,
  },
  {
    id: 'farm',
    label: 'THE FARM',
    spriteKey: 'village.house.farm',
    tileX: 24,
    tileY: 14,
    doorOffsetX: 32,
  },
];

export class VillageScene implements Scene {
  public readonly id = 'village' as const;
  private readonly ctx: SceneContext;
  private readonly camera = new Camera();
  private readonly player: Player;
  private readonly petFollower = new PetFollower();
  private readonly ambient = new AmbientCreatures();

  private readonly rawGrid: TileKind[][] = [];
  private readonly tileKeys: string[][] = [];
  private readonly props: StaticProp[] = [];
  private readonly solids: Rect[] = [];
  private readonly interactables: Interactable[] = [];
  private readonly llamaInteractable: Interactable;
  private readonly petInteractable: Interactable;
  private readonly coins: CollectibleCoin[] = [];
  private readonly bounds: WorldBounds = {
    minX: GAME.TILE_SIZE,
    minY: GAME.TILE_SIZE * 2,
    maxX: MAP_WIDTH - GAME.TILE_SIZE,
    maxY: MAP_HEIGHT - GAME.TILE_SIZE,
  };

  private activeInteractable: Interactable | null = null;
  private parkedMount: ParkedMount | null = null;
  private elapsed = 0;

  constructor(ctx: SceneContext) {
    this.ctx = ctx;
    this.player = new Player(DEFAULT_SPAWN.x, DEFAULT_SPAWN.y, DEFAULT_SPAWN.facing);
    this.camera.setBounds(MAP_WIDTH, MAP_HEIGHT);

    this.buildTileMap();
    this.buildWorldProps();
    this.buildCoins();

    this.llamaInteractable = new Interactable({
      id: 'pet-village-llama',
      triggerX: 0,
      triggerY: 0,
      promptX: 0,
      promptY: 0,
      radius: 28,
      label: 'Pet E',
      onInteract: () => {
        this.ambient.petLlama();
        this.ctx.audio.playPetHappy();
      },
    });

    this.petInteractable = new Interactable({
      id: 'pet-following-dog',
      triggerX: 0,
      triggerY: 0,
      promptX: 0,
      promptY: 0,
      radius: 26,
      label: 'Pet E',
      onInteract: () => {
        this.petFollower.pet();
        this.ctx.audio.playPetHappy();
      },
    });
  }

  public onEnter(payload?: SceneEnterPayload): void {
    const spawn = payload?.spawn ?? DEFAULT_SPAWN;
    this.player.setPosition(spawn.x, spawn.y, spawn.facing ?? 'down');
    const center = this.player.getCenter();
    this.camera.snapTo(center.x, center.y);
    this.activeInteractable = null;

    // Sync equipped pet right beside the player
    this.petFollower.setPetId(this.ctx.companions.getEquippedPet());
    this.petFollower.resetNear(center.x, this.player.getSortY());

    // Clear parked mount when returning outside a house (auto-remounts outside door if owned/equipped)
    if (this.ctx.companions.getEquippedMount()) {
      this.ctx.companions.setRiding(true);
      this.parkedMount = null;
    }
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
    this.elapsed += dt;

    // Toggle mount riding with R key
    if (this.ctx.input.consumeMountToggle() && this.ctx.companions.getEquippedMount()) {
      const wasRiding = this.ctx.companions.isRiding();
      this.ctx.companions.toggleRiding();
      this.ctx.audio.playMount();
      if (wasRiding) {
        const groundY = Math.round(this.player.getSortY());
        this.parkedMount = {
          x: Math.round(this.player.x - 6),
          y: groundY - 26,
          facing: this.player.facing,
        };
      } else {
        this.parkedMount = null;
      }
    }

    const activeMount = this.ctx.companions.getActiveMountDef();
    const speedMultiplier = activeMount ? COMPANIONS.MOUNT_SPEED_MULTIPLIER : 1;

    const move = this.ctx.input.getMovementVector();
    this.player.update(dt, move, this.solids, this.bounds, speedMultiplier);

    const center = this.player.getCenter();
    const tileCol = Math.max(
      0,
      Math.min(VILLAGE.COLS - 1, Math.floor(center.x / GAME.TILE_SIZE)),
    );
    const tileRow = Math.max(
      0,
      Math.min(VILLAGE.ROWS - 1, Math.floor(this.player.getSortY() / GAME.TILE_SIZE)),
    );
    const footSurface = activeMount
      ? 'mounted'
      : this.rawGrid[tileRow]?.[tileCol] === 'stone'
        ? 'stone'
        : 'grass';
    this.ctx.audio.tickFootstep(dt, this.player.isMoving, footSurface);

    this.camera.follow(center.x, center.y, dt);

    // Update following pet with real physics & world collision
    this.petFollower.setPetId(this.ctx.companions.getEquippedPet());
    this.petFollower.update(
      dt,
      center.x,
      this.player.getSortY(),
      this.player.facing,
      this.solids,
      this.bounds,
    );

    // Update ambient creatures only when reduced motion is not requested
    if (!prefersReducedMotion()) {
      const camOffset = this.camera.getRenderOffset();
      this.ambient.update(
        dt,
        center.x,
        this.player.getSortY(),
        { x: camOffset.x, y: camOffset.y, w: GAME.WIDTH, h: GAME.HEIGHT },
        this.solids,
        this.bounds,
        {
          onChickenScatter: () => this.ctx.audio.playChickenCluck(),
          onSlimeHop: () => this.ctx.audio.playSlimeBoing(),
        },
      );
    }

    // Collect nearby village coins
    for (const coin of this.coins) {
      if (coin.collected) continue;
      const dx = center.x - (coin.x + 6);
      const dy = center.y - (coin.y + 6);
      if (dx * dx + dy * dy <= 14 * 14) {
        coin.collected = true;
        this.ctx.audio.playCoin();
        this.ctx.companions.addCoins(COMPANIONS.VILLAGE_COIN_VALUE);
      }
    }

    // Always update llama heart bursts even in reduced motion
    this.ambient.tickHearts(dt);

    // Sync dynamic anchors for petting the llama and your equipped dog
    const llamaPos = this.ambient.getLlamaAnchor();
    this.llamaInteractable.setAnchor(llamaPos.x, llamaPos.y, llamaPos.x, llamaPos.promptY);

    const hasPet = this.ctx.companions.getEquippedPet() !== null;
    if (hasPet) {
      const petPos = this.petFollower.getAnchor();
      this.petInteractable.setAnchor(petPos.x, petPos.y, petPos.x, petPos.promptY);
    }

    const prevInteractable = this.activeInteractable;
    // Prioritize doors & signposts first; fall back to petting llama or dog
    this.activeInteractable = findActiveInteractable(
      this.interactables,
      center.x,
      center.y,
    );
    if (!this.activeInteractable) {
      const critters: Interactable[] = [this.llamaInteractable];
      if (hasPet) critters.push(this.petInteractable);
      this.activeInteractable = findActiveInteractable(
        critters,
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
    this.llamaInteractable.update(dt, this.llamaInteractable === this.activeInteractable);
    this.petInteractable.update(dt, hasPet && this.petInteractable === this.activeInteractable);

    if (this.activeInteractable && this.ctx.input.consumeInteract()) {
      const isCritter =
        this.activeInteractable === this.llamaInteractable ||
        this.activeInteractable === this.petInteractable;
      if (!isCritter) {
        this.ctx.audio.playInteract();
      }
      this.activeInteractable.onInteract();
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    const reduced = prefersReducedMotion();
    const cam = this.camera.getRenderOffset();
    const waterFrame = reduced
      ? 0
      : Math.floor(this.elapsed * VILLAGE.WATER_SHIMMER_FPS) % 2;
    const coinFrame = reduced ? 0 : Math.floor(this.elapsed * 5) % 2;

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

    const swayShift = Math.floor(this.elapsed * 2.2) % 2;

    for (let row = startRow; row <= endRow; row++) {
      for (let col = startCol; col <= endCol; col++) {
        const raw = this.rawGrid[row][col];
        let key = this.tileKeys[row][col];
        if (raw === 'water') {
          key = `tile.water.${waterFrame}`;
        } else if (raw === 'lilypad') {
          key = `tile.lilypad.${waterFrame}`;
        }
        const tx = col * GAME.TILE_SIZE;
        const ty = row * GAME.TILE_SIZE;
        this.ctx.assets.draw(ctx, key, tx, ty);

        // Subtle pixel-perfect swaying grass tuft tips on tufted grass tiles
        if (!reduced && (raw === 'grass.1' || raw === 'grass.2')) {
          const phase = (row + col + swayShift) % 2;
          ctx.fillStyle = PALETTE.LUSH_GREEN;
          ctx.fillRect(tx + 5 + phase, ty + 6, 1, 2);
          ctx.fillStyle = PALETTE.SUNLIT_SAGE;
          ctx.fillRect(tx + 10 + (1 - phase), ty + 11, 1, 1);
        }
      }
    }

    const viewRect = { x: cam.x, y: cam.y, w: GAME.WIDTH, h: GAME.HEIGHT };

    // 2. Ground ambient effects (pond duck + pixel-dithered drifting cloud shadows)
    this.ambient.renderGroundEffects(ctx, this.ctx.assets, viewRect);

    // 3. Build Y-sorted renderables (props + ambient critters + coins + parked mount + pet + player)
    const renderables: YSortable[] = [...this.props];
    this.ambient.appendSortableEntities(renderables, viewRect);

    for (const coin of this.coins) {
      if (coin.collected) continue;
      const bob = coinFrame === 1 ? -1 : 0;
      renderables.push({
        getSortY: () => coin.y + 11,
        render: (c, assets) => {
          assets.draw(c, `coin.${coinFrame}`, coin.x, coin.y + bob);
        },
      });
    }

    const equippedMountId = this.ctx.companions.getEquippedMount();
    if (this.parkedMount && equippedMountId && !this.ctx.companions.isRiding()) {
      const parked = this.parkedMount;
      renderables.push({
        getSortY: () => parked.y + 26,
        render: (c, assets) => {
          assets.draw(c, 'mount.shadow', parked.x + 2, parked.y + 22);
          if (parked.facing === 'down') {
            assets.draw(c, `mount.${equippedMountId}.down.0`, parked.x, parked.y);
            assets.draw(c, `mount.${equippedMountId}.down.head`, parked.x, parked.y);
          } else if (parked.facing === 'up') {
            assets.draw(c, `mount.${equippedMountId}.up.0`, parked.x, parked.y);
            assets.draw(c, `mount.${equippedMountId}.up.tail`, parked.x, parked.y);
          } else {
            assets.draw(c, `mount.${equippedMountId}.${parked.facing}.0`, parked.x, parked.y);
          }
        },
      });
    }

    if (this.ctx.companions.getEquippedPet()) {
      renderables.push(this.petFollower);
    }

    const activeMount = this.ctx.companions.getActiveMountDef();
    if (!this.ctx.isPanelOpen()) {
      renderables.push({
        getSortY: () => this.player.getSortY(),
        render: (c, assets) => {
          this.player.render(c, assets, this.ctx.getHairVariant(), activeMount);
        },
      });
    }

    renderables.sort((a, b) => a.getSortY() - b.getSortY());
    for (const entity of renderables) {
      entity.render(ctx, this.ctx.assets);
    }

    // Butterflies and drifting petals/leaves above props & grass
    this.ambient.renderAirEffects(ctx, this.ctx.assets, this.elapsed, viewRect);

    // 3. Interaction prompt bubbles (hidden while any panel or host dialogue is open)
    if (!this.ctx.isPanelOpen() && !this.ctx.isDialogueOpen()) {
      for (const item of this.interactables) {
        item.renderPrompt(ctx);
      }
      this.llamaInteractable.renderPrompt(ctx);
      if (this.ctx.companions.getEquippedPet()) {
        this.petInteractable.renderPrompt(ctx);
      }
    }

    ctx.restore();
  }

  private buildTileMap(): void {
    for (let row = 0; row < VILLAGE.ROWS; row++) {
      const rowKinds: TileKind[] = [];
      for (let col = 0; col < VILLAGE.COLS; col++) {
        const hash = (row * 17 + col * 31 + row * col * 7) % 29;
        if (hash === 3 || hash === 19) {
          rowKinds.push('grass.1');
        } else if (hash === 7) {
          rowKinds.push('grass.2');
        } else if (hash === 13 && row > 2 && row < 22) {
          rowKinds.push((row + col) % 2 === 0 ? 'flower.coral' : 'flower.yellow');
        } else {
          rowKinds.push('grass.0');
        }
      }
      this.rawGrid.push(rowKinds);
    }

    // Main horizontal avenue (rows 11..12)
    this.paintRect(4, 11, 28, 12, 'sand');
    // Upper branches to About Me, My Work, How I Use AI
    this.paintRect(4, 8, 5, 11, 'sand');
    this.paintRect(15, 7, 16, 10, 'sand');
    this.paintRect(26, 8, 27, 11, 'sand');

    // Lower branches to Pet Shop (west) & The Farm (east)
    this.paintRect(10, 12, 11, 20, 'sand');
    this.paintRect(5, 19, 11, 20, 'sand'); // leads to Pet Shop door
    this.paintRect(21, 12, 22, 20, 'sand');
    this.paintRect(21, 19, 27, 20, 'sand'); // leads to The Farm door

    // Central Cobblestone Plaza
    this.paintRect(14, 10, 17, 13, 'stone');

    // Scenic Shimmering Pond south-center (cols 14..18, rows 15..18)
    for (let r = 15; r <= 18; r++) {
      for (let c = 14; c <= 18; c++) {
        if (r === 15) {
          this.rawGrid[r][c] = 'pond.n';
        } else if (r === 18) {
          this.rawGrid[r][c] = 'pond.s';
        } else if (c === 14) {
          this.rawGrid[r][c] = 'pond.w';
        } else if (c === 18) {
          this.rawGrid[r][c] = 'pond.e';
        } else if (r === 16 && c === 16) {
          this.rawGrid[r][c] = 'lilypad';
        } else {
          this.rawGrid[r][c] = 'water';
        }
      }
    }

    const isWalkPath = (r: number, c: number): boolean => {
      if (r < 0 || r >= VILLAGE.ROWS || c < 0 || c >= VILLAGE.COLS) return false;
      const t = this.rawGrid[r][c];
      return t === 'sand' || t === 'stone';
    };

    for (let row = 0; row < VILLAGE.ROWS; row++) {
      const keys: string[] = [];
      for (let col = 0; col < VILLAGE.COLS; col++) {
        const kind = this.rawGrid[row][col];
        if (kind === 'stone') {
          keys.push((row + col) % 2 === 0 ? 'tile.stone.0' : 'tile.stone.1');
        } else if (kind === 'sand') {
          const n = isWalkPath(row - 1, col);
          const s = isWalkPath(row + 1, col);
          const w = isWalkPath(row, col - 1);
          const e = isWalkPath(row, col + 1);

          if (!n && !w) keys.push('tile.sand.nw');
          else if (!n && !e) keys.push('tile.sand.ne');
          else if (!s && !w) keys.push('tile.sand.sw');
          else if (!s && !e) keys.push('tile.sand.se');
          else if (!n) keys.push('tile.sand.n');
          else if (!s) keys.push('tile.sand.s');
          else if (!w) keys.push('tile.sand.w');
          else if (!e) keys.push('tile.sand.e');
          else keys.push('tile.sand.center');
        } else if (kind === 'water' || kind === 'lilypad') {
          keys.push(`tile.${kind}.0`);
        } else {
          keys.push(`tile.${kind}`);
        }
      }
      this.tileKeys.push(keys);
    }
  }

  private paintRect(
    c1: number,
    r1: number,
    c2: number,
    r2: number,
    kind: TileKind,
  ): void {
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (r >= 0 && r < VILLAGE.ROWS && c >= 0 && c < VILLAGE.COLS) {
          this.rawGrid[r][c] = kind;
        }
      }
    }
  }

  private buildWorldProps(): void {
    // --- 1. Five Distinct Houses + Door Interactables ---
    for (const def of HOUSE_DEFS) {
      const hx = def.tileX * GAME.TILE_SIZE;
      const hy = def.tileY * GAME.TILE_SIZE;

      const solid: Rect = {
        x: hx + 6,
        y: hy + VILLAGE.HOUSE_SOLID_TOP_OFFSET,
        w: VILLAGE.HOUSE_WIDTH - 12,
        h: VILLAGE.HOUSE_HEIGHT - VILLAGE.HOUSE_SOLID_TOP_OFFSET - 4,
      };

      this.props.push(
        new StaticProp({
          spriteKey: def.spriteKey,
          x: hx,
          y: hy,
          sortY: solid.y + solid.h,
          solid,
          signLabel: def.label,
          signAccentColor: HOUSE_ACCENTS[def.id],
          signWidth: VILLAGE.HOUSE_WIDTH,
        }),
      );
      this.solids.push(solid);

      const doorCenterX = hx + def.doorOffsetX;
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
          promptY: hy + 46,
          radius: 22,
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

    // --- 2. Pond Solid Water Collider ---
    this.solids.push({
      x: 14 * GAME.TILE_SIZE + 4,
      y: 15 * GAME.TILE_SIZE + 5,
      w: 5 * GAME.TILE_SIZE - 8,
      h: 4 * GAME.TILE_SIZE - 10,
    });

    // --- 3. Spawn Wooden Signpost & Pond Bench ---
    this.addStaticSolidProp('village.signpost', 284, 174, {
      x: 291,
      y: 189,
      w: 10,
      h: 8,
    });
    this.addStaticSolidProp('village.bench', 196, 256, {
      x: 198,
      y: 265,
      w: 20,
      h: 9,
    });

    // --- 4. Warm Lampposts ---
    const lampPositions: readonly { x: number; y: number }[] = [
      { x: 206, y: 162 },
      { x: 120, y: 158 },
      { x: 376, y: 158 },
      { x: 144, y: 274 },
      { x: 356, y: 274 },
    ];
    for (const lp of lampPositions) {
      this.addStaticSolidProp('village.lamppost', lp.x, lp.y, {
        x: lp.x + 5,
        y: lp.y + 24,
        w: 6,
        h: 7,
      });
    }

    // --- 5. Curated Treeline Border & Interior Clearing Trees ---
    const topTrees: readonly { x: number; y: number; type: 'oak' | 'pine' }[] = [
      { x: 8, y: 6, type: 'pine' },
      { x: 46, y: 4, type: 'oak' },
      { x: 86, y: 8, type: 'pine' },
      { x: 126, y: 4, type: 'oak' },
      { x: 166, y: 8, type: 'pine' },
      { x: 312, y: 8, type: 'pine' },
      { x: 352, y: 4, type: 'oak' },
      { x: 392, y: 8, type: 'pine' },
      { x: 432, y: 4, type: 'oak' },
      { x: 472, y: 6, type: 'pine' },
      { x: 504, y: 8, type: 'oak' },
    ];
    for (const t of topTrees) {
      this.addTree(t.x, t.y, t.type);
    }

    for (let y = 54; y <= 310; y += 52) {
      this.addTree(4, y, y % 104 === 54 ? 'oak' : 'pine');
      this.addTree(MAP_WIDTH - 36, y, y % 104 === 54 ? 'pine' : 'oak');
    }

    const bottomTrees: readonly { x: number; y: number; type: 'oak' | 'pine' }[] = [
      { x: 36, y: 334, type: 'oak' },
      { x: 112, y: 334, type: 'pine' },
      { x: 184, y: 334, type: 'oak' },
      { x: 256, y: 334, type: 'pine' },
      { x: 328, y: 334, type: 'oak' },
      { x: 416, y: 334, type: 'pine' },
      { x: 484, y: 334, type: 'oak' },
    ];
    for (const t of bottomTrees) {
      this.addTree(t.x, t.y, t.type);
    }

    // Clearing accent trees
    this.addTree(164, 86, 'oak');
    this.addTree(334, 86, 'pine');

    // --- 6. Split-Rail Fences (Cottage Gardens + Farm Pasture Paddock) ---
    const fencePositions: readonly { x: number; y: number; post?: boolean }[] = [
      // Cottage & Workshop upper gardens
      { x: 126, y: 120 },
      { x: 142, y: 120, post: true },
      { x: 476, y: 120 },
      { x: 492, y: 120, post: true },
      // Pet Shop side garden
      { x: 36, y: 204 },
      { x: 52, y: 204, post: true },
      // Farm pasture paddock on east edge
      { x: 460, y: 266 },
      { x: 476, y: 266 },
      { x: 492, y: 266, post: true },
      { x: 460, y: 312 },
      { x: 476, y: 312 },
      { x: 492, y: 312, post: true },
    ];
    for (const f of fencePositions) {
      this.addFence(f.x, f.y, Boolean(f.post));
    }

    // --- 7. Bushes & Rocks ---
    const bushes: readonly { x: number; y: number }[] = [
      { x: 136, y: 68 },
      { x: 364, y: 68 },
      { x: 44, y: 158 },
      { x: 340, y: 220 },
    ];
    for (const b of bushes) {
      this.addStaticSolidProp('village.bush', b.x, b.y, {
        x: b.x + 3,
        y: b.y + 6,
        w: 14,
        h: 8,
      });
    }

    const largeRocks: readonly { x: number; y: number }[] = [
      { x: 196, y: 294 },
      { x: 308, y: 294 },
    ];
    for (const r of largeRocks) {
      this.addStaticSolidProp('village.rock.lg', r.x, r.y, {
        x: r.x + 3,
        y: r.y + 6,
        w: 14,
        h: 8,
      });
    }

    this.addDecorProp('village.rock.sm', 190, 224);
    this.addDecorProp('village.rock.sm', 316, 224);
  }

  private buildCoins(): void {
    const spots: readonly { x: number; y: number }[] = [
      { x: 196, y: 184 }, // West plaza edge
      { x: 112, y: 184 }, // West avenue
      { x: 74, y: 158 }, // About Me path
      { x: 250, y: 132 }, // My Work path
      { x: 348, y: 184 }, // East avenue
      { x: 422, y: 158 }, // AI path
      { x: 164, y: 250 }, // Pet Shop path
      { x: 108, y: 304 }, // Near Pet Shop
      { x: 344, y: 250 }, // Farm path
      { x: 472, y: 288 }, // Inside Farm paddock
    ];
    for (const spot of spots) {
      this.coins.push({ x: spot.x, y: spot.y, collected: false });
    }
  }

  private addTree(x: number, y: number, type: 'oak' | 'pine'): void {
    const solid: Rect = {
      x: x + VILLAGE.TREE_SOLID_OFFSET_X,
      y: y + VILLAGE.TREE_SOLID_OFFSET_Y,
      w: VILLAGE.TREE_SOLID_WIDTH,
      h: VILLAGE.TREE_SOLID_HEIGHT,
    };

    this.props.push(
      new StaticProp({
        spriteKey: `village.tree.${type}`,
        x,
        y,
        sortY: solid.y + solid.h,
        solid,
      }),
    );
    this.solids.push(solid);
  }

  private addFence(x: number, y: number, isEndPost: boolean): void {
    const solid: Rect = isEndPost
      ? { x: x + 5, y: y + 6, w: 6, h: 8 }
      : { x: x + 1, y: y + 6, w: 14, h: 8 };

    this.props.push(
      new StaticProp({
        spriteKey: isEndPost ? 'village.fence.post' : 'village.fence.h',
        x,
        y,
        sortY: solid.y + solid.h,
        solid,
      }),
    );
    this.solids.push(solid);
  }

  private addStaticSolidProp(
    spriteKey: string,
    x: number,
    y: number,
    solid: Rect,
  ): void {
    this.props.push(
      new StaticProp({
        spriteKey,
        x,
        y,
        sortY: solid.y + solid.h,
        solid,
      }),
    );
    this.solids.push(solid);
  }

  private addDecorProp(spriteKey: string, x: number, y: number): void {
    this.props.push(
      new StaticProp({
        spriteKey,
        x,
        y,
        sortY: y + 10,
        solid: null,
      }),
    );
  }
}
