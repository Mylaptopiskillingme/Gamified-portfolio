/**
 * Scene Interface & Shared SceneContext.
 *
 * Every scene receives the same typed context (AssetLoader, InputSystem,
 * navigation & modal hooks) so scenes stay decoupled from DOM and loop plumbing.
 */

import { AssetLoader } from '../assets/assetLoader';
import { Direction, SceneId } from '../constants';
import { ProjectContent } from '../content';
import { InputSystem } from '../systems/input';

export interface SpawnPoint {
  readonly x: number;
  readonly y: number;
  readonly facing?: Direction;
}

export interface SceneEnterPayload {
  readonly spawn?: SpawnPoint;
  readonly returnSpawn?: SpawnPoint;
}

export interface SceneContext {
  readonly assets: AssetLoader;
  readonly input: InputSystem;
  /** Transition to another scene using an iris wipe focused at (focusX, focusY) in screen space. */
  transitionTo(
    sceneId: SceneId,
    payload?: SceneEnterPayload,
    focusScreenPos?: { x: number; y: number },
  ): void;
  /** Open the HTML project detail overlay modal. */
  openProjectPanel(project: ProjectContent): void;
}

export interface Scene {
  readonly id: SceneId;
  onEnter(payload?: SceneEnterPayload): void;
  onExit(): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  /** Screen-space focal point (usually player center) for the iris-wipe transition. */
  getTransitionFocus(): { x: number; y: number };
}
