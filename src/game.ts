/**
 * Core Game Host — Fixed-Timestep 60fps Loop, Integer Canvas Scaling,
 * Scene Registry, and Iris-Wipe Transition Coordinator.
 */

import { AssetLoader } from './assets/assetLoader';
import { registerPlaceholderSprites } from './assets/placeholders';
import { GAME, SceneId } from './constants';
import { ProjectContent } from './content';
import { InteriorScene } from './scenes/interiorScene';
import { Scene, SceneContext, SceneEnterPayload } from './scenes/scene';
import { TitleScene } from './scenes/titleScene';
import { VillageScene } from './scenes/villageScene';
import { InputSystem } from './systems/input';
import { IrisTransition } from './systems/transition';

export interface GameCallbacks {
  readonly onSceneChange: (sceneId: SceneId) => void;
  readonly onOpenProject: (project: ProjectContent) => void;
}

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly assets = new AssetLoader();
  private readonly input = new InputSystem();
  private readonly transition = new IrisTransition();
  private readonly scenes = new Map<SceneId, Scene>();
  private readonly callbacks: GameCallbacks;

  private activeScene: Scene;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private paused = false;

  private readonly handleResize = (): void => {
    this.resizeCanvasInteger();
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

    // Register Stage 1 flat-colour placeholder sprites by key
    registerPlaceholderSprites(this.assets);

    const sceneContext: SceneContext = {
      assets: this.assets,
      input: this.input,
      transitionTo: (sceneId, payload, focusPos) =>
        this.transitionTo(sceneId, payload, focusPos),
      openProjectPanel: (project) => this.callbacks.onOpenProject(project),
    };

    const title = new TitleScene(sceneContext);
    const village = new VillageScene(sceneContext);
    const about = new InteriorScene(sceneContext, 'about');
    const work = new InteriorScene(sceneContext, 'work');
    const ai = new InteriorScene(sceneContext, 'ai');

    this.scenes.set('title', title);
    this.scenes.set('village', village);
    this.scenes.set('about', about);
    this.scenes.set('work', work);
    this.scenes.set('ai', ai);

    this.activeScene = title;
  }

  public start(): void {
    this.input.attach();
    window.addEventListener('resize', this.handleResize);
    this.resizeCanvasInteger();

    this.activeScene.onEnter();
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
    window.removeEventListener('resize', this.handleResize);
  }

  /** Pause/resume simulation & input (e.g., when a modal or Classic view is open). */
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

  /** Resize canvas display strictly by integer multiples of 320x180. */
  public resizeCanvasInteger(): void {
    const scaleX = Math.floor(window.innerWidth / GAME.WIDTH);
    const scaleY = Math.floor(window.innerHeight / GAME.HEIGHT);
    const scale = Math.max(1, Math.min(scaleX, scaleY));

    this.canvas.width = GAME.WIDTH;
    this.canvas.height = GAME.HEIGHT;
    this.canvas.style.width = `${GAME.WIDTH * scale}px`;
    this.canvas.style.height = `${GAME.HEIGHT * scale}px`;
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
    this.transition.start(focus.x, focus.y, () => {
      this.activeScene.onExit();
      this.activeScene = nextScene;
      this.activeScene.onEnter(payload);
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
    this.transition.render(this.ctx);
  }
}
