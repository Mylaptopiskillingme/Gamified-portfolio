/**
 * Core Game Host — Fixed-Timestep 60fps Loop, Integer Canvas Scaling,
 * Sprite-Sheet Boot Loader, Scene Registry, and Iris-Wipe Transition Coordinator.
 */

import { AssetLoader } from './assets/assetLoader';
import { loadGameSpriteSheets } from './assets/spriteSheets';
import { GAME, HairVariant, HouseSceneId, PALETTE, SceneId } from './constants';
import { InteriorScene } from './scenes/interiorScene';
import { Scene, SceneContext, SceneEnterPayload } from './scenes/scene';
import { TitleScene } from './scenes/titleScene';
import { VillageScene } from './scenes/villageScene';
import { AudioSystem } from './systems/audio';
import { CompanionStore } from './systems/companions';
import { InputSystem } from './systems/input';
import { IrisTransition } from './systems/transition';
import { PanelRequest } from './ui/panel';

export interface GameCallbacks {
  readonly onSceneChange: (sceneId: SceneId) => void;
  readonly onOpenPanel: (request: PanelRequest) => void;
}

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly assets = new AssetLoader();
  private readonly input = new InputSystem();
  private readonly companions = new CompanionStore();
  private readonly audio = new AudioSystem();
  private readonly transition = new IrisTransition();
  private readonly scenes = new Map<SceneId, Scene>();
  private readonly callbacks: GameCallbacks;

  private readonly titleScene: TitleScene;
  private readonly vignetteCanvas: HTMLCanvasElement;
  private activeScene: Scene;
  private hairVariant: HairVariant = 'beanie';
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private paused = false;
  private panelOpen = false;
  private dialogueOpen = false;
  private tabHidden = false;

  private readonly handleResize = (): void => {
    this.resizeCanvasInteger();
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible') {
      this.tabHidden = true;
      this.input.clear();
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else if (this.tabHidden) {
      this.tabHidden = false;
      this.lastTimestamp = performance.now();
      this.accumulator = 0;
      if (this.rafId === null) {
        this.rafId = requestAnimationFrame(this.loop);
      }
    }
  };

  private readonly handleCanvasClick = (event: MouseEvent): void => {
    if (this.paused || this.transition.isActive()) return;
    if (!this.activeScene.handleCanvasClick) return;

    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const logicalX = ((event.clientX - rect.left) / rect.width) * GAME.WIDTH;
    const logicalY = ((event.clientY - rect.top) / rect.height) * GAME.HEIGHT;
    this.activeScene.handleCanvasClick(logicalX, logicalY);
  };

  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.ctx.imageSmoothingEnabled = false;
    this.vignetteCanvas = this.buildPixelVignette();

    const sceneContext: SceneContext = {
      assets: this.assets,
      input: this.input,
      companions: this.companions,
      audio: this.audio,
      transitionTo: (sceneId, payload, focusPos) =>
        this.transitionTo(sceneId, payload, focusPos),
      openPanel: (request) => this.callbacks.onOpenPanel(request),
      isPanelOpen: () => this.panelOpen,
      isDialogueOpen: () => this.dialogueOpen,
      getHairVariant: () => this.hairVariant,
      setHairVariant: (variant) => {
        this.hairVariant = variant;
      },
    };

    this.titleScene = new TitleScene(sceneContext);
    const village = new VillageScene(sceneContext);
    const about = new InteriorScene(sceneContext, 'about');
    const work = new InteriorScene(sceneContext, 'work');
    const ai = new InteriorScene(sceneContext, 'ai');
    const petshop = new InteriorScene(sceneContext, 'petshop');
    const farm = new InteriorScene(sceneContext, 'farm');

    this.scenes.set('title', this.titleScene);
    this.scenes.set('village', village);
    this.scenes.set('about', about);
    this.scenes.set('work', work);
    this.scenes.set('ai', ai);
    this.scenes.set('petshop', petshop);
    this.scenes.set('farm', farm);

    this.activeScene = this.titleScene;
  }

  public getAssets(): AssetLoader {
    return this.assets;
  }

  public getCompanions(): CompanionStore {
    return this.companions;
  }

  public getAudio(): AudioSystem {
    return this.audio;
  }

  public getInput(): InputSystem {
    return this.input;
  }

  public async start(
    onProgress?: (progress: number) => void,
  ): Promise<void> {
    await loadGameSpriteSheets(this.assets, onProgress);

    this.input.attach();
    this.audio.attach();
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.addEventListener('click', this.handleCanvasClick);
    this.resizeCanvasInteger();

    // Dev-only QA hook: http://localhost:5173/?scene=about|work|ai|petshop|farm|village
    if (import.meta.env.DEV) {
      const requested = new URLSearchParams(window.location.search).get('scene');
      const debugScene = requested
        ? this.scenes.get(requested as SceneId)
        : undefined;
      if (debugScene) {
        this.activeScene = debugScene;
      }
    }

    this.activeScene.onEnter();
    this.audio.setScene(this.activeScene.id);
    this.callbacks.onSceneChange(this.activeScene.id);

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.input.detach();
    this.audio.detach();
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.removeEventListener('click', this.handleCanvasClick);
  }

  /** Track whether an HTML modal panel is currently open (used by scenes to hide prop labels). */
  public setPanelOpen(open: boolean): void {
    this.panelOpen = open;
  }

  /** Track whether the JRPG DialogueBox is open (hides prop labels & prompts while keeping player visible). */
  public setDialogueOpen(open: boolean): void {
    this.dialogueOpen = open;
  }

  /** True while the circular iris-wipe transition is actively animating. */
  public isTransitioning(): boolean {
    return this.transition.isActive();
  }

  /** Pause/resume simulation & input (e.g., when a Panel or Classic view is open). */
  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.input.setPaused(paused);
    if (!paused) {
      this.lastTimestamp = performance.now();
      this.accumulator = 0;
    }
  }

  public getCurrentSceneId(): SceneId {
    return this.activeScene.id;
  }

  /** Transition directly to a portfolio house (e.g. from panel footer CTA). */
  public goToHouse(houseId: HouseSceneId): void {
    if (this.activeScene.id === houseId) return;
    this.audio.unlock();
    this.transitionTo(houseId);
  }

  /** Return to the Title Screen so the player can change character style/hair anytime. */
  public returnToTitle(): void {
    if (this.activeScene.id === 'title') return;
    this.transitionTo('title');
  }

  /** Start the game directly from the Title Screen primary CTA button. */
  public startGameFromTitle(): void {
    if (this.activeScene.id !== 'title') return;
    this.audio.unlock();
    this.audio.playInteract();
    this.transitionTo('village', undefined, this.titleScene.getTransitionFocus());
  }

  /** Size canvas edge-to-edge full screen on landscape/desktop, and full-width 16:9 on portrait. */
  public resizeCanvasInteger(): void {
    this.canvas.width = GAME.WIDTH;
    this.canvas.height = GAME.HEIGHT;

    if (window.innerWidth >= window.innerHeight) {
      this.canvas.style.width = '100vw';
      this.canvas.style.height = '100dvh';
    } else {
      const w = window.innerWidth;
      const h = Math.round((w * GAME.HEIGHT) / GAME.WIDTH);
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }
    this.ctx.imageSmoothingEnabled = false;
  }

  private transitionTo(
    sceneId: SceneId,
    payload?: SceneEnterPayload,
    focusScreenPos?: { x: number; y: number },
  ): void {
    if (this.transition.isActive()) return;
    const nextScene = this.scenes.get(sceneId);
    if (!nextScene) {
      throw new Error(`Game: unknown scene "${sceneId}"`);
    }

    const focus = focusScreenPos ?? this.activeScene.getTransitionFocus();
    this.audio.playDoor();
    this.transition.start(focus.x, focus.y, () => {
      this.activeScene.onExit();
      this.activeScene = nextScene;
      this.activeScene.onEnter(payload);
      this.audio.setScene(this.activeScene.id);
      this.callbacks.onSceneChange(this.activeScene.id);
      const nextFocus = this.activeScene.getTransitionFocus();
      return { focusX: nextFocus.x, focusY: nextFocus.y };
    });
  }

  private readonly loop = (now: number): void => {
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;

    if (!this.paused) {
      const clampedDt = Math.min(Math.max(rawDt, 0), GAME.MAX_FRAME_DT);
      this.accumulator += clampedDt;

      while (this.accumulator >= GAME.FIXED_DT) {
        this.fixedUpdate(GAME.FIXED_DT);
        this.accumulator -= GAME.FIXED_DT;
      }
    }

    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private fixedUpdate(dt: number): void {
    if (this.transition.isActive()) {
      this.transition.update(dt);
    } else {
      this.activeScene.update(dt);
    }
    this.input.endTick();
  }

  private render(): void {
    this.ctx.imageSmoothingEnabled = false;
    this.activeScene.render(this.ctx);
    if (this.activeScene.id !== 'title') {
      this.ctx.drawImage(this.vignetteCanvas, 0, 0);
    }
    this.transition.render(this.ctx);
  }

  /**
   * Pre-rendered pixel-dithered corner vignette & top-left highlight rim.
   * Uses strictly Art Bible palette pixels (zero blur, zero off-palette blending).
   */
  private buildPixelVignette(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = GAME.WIDTH;
    c.height = GAME.HEIGHT;
    const vctx = c.getContext('2d');
    if (!vctx) return c;

    // 4x4 Bayer ordered-dither matrix for soft, strictly on-palette corner falloff
    const bayer = [
      [0, 8, 2, 10],
      [12, 4, 14, 6],
      [3, 11, 1, 9],
      [15, 7, 13, 5],
    ];

    const cx = GAME.WIDTH / 2;
    const cy = GAME.HEIGHT / 2;
    vctx.fillStyle = PALETTE.INK;

    for (let y = 0; y < GAME.HEIGHT; y++) {
      for (let x = 0; x < GAME.WIDTH; x++) {
        const nx = (x - cx) / cx;
        const ny = (y - cy) / cy;
        const dist = Math.sqrt(nx * nx + ny * ny);
        // Subtle ordered-dither vignette only at the outermost viewport corners
        if (dist > 1.24) {
          const strength = Math.min(1, (dist - 1.24) / 0.24);
          const threshold = (bayer[y & 3][x & 3] + 0.5) / 16;
          if (strength * 0.28 > threshold) {
            vctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }

    return c;
  }
}
