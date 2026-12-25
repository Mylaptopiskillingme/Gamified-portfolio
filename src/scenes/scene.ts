/**
 * Scene Interface & Shared SceneContext.
 *
 * Every scene receives the same typed context (AssetLoader, InputSystem,
 * CompanionStore, navigation & reusable Panel hooks).
 */

import { AssetLoader } from '../assets/assetLoader';
import { Direction, HairVariant, SceneId } from '../constants';
import { AudioSystem } from '../systems/audio';
import { CompanionStore } from '../systems/companions';
import { InputSystem } from '../systems/input';
import { PanelRequest } from '../ui/panel';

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
  readonly companions: CompanionStore;
  readonly audio: AudioSystem;
  /** Transition to another scene using an iris wipe focused at (focusX, focusY) in screen space. */
  transitionTo(
    sceneId: SceneId,
    payload?: SceneEnterPayload,
    focusScreenPos?: { x: number; y: number },
  ): void;
  /** Open the reusable HTML overlay Panel for any room prop, project, or shop item. */
  openPanel(request: PanelRequest): void;
  /** True while any modal Panel overlay is open above the canvas. */
  isPanelOpen(): boolean;
  /** True while the JRPG host DialogueBox overlay is open above the canvas. */
  isDialogueOpen(): boolean;
  getHairVariant(): HairVariant;
  setHairVariant(variant: HairVariant): void;
}

export interface Scene {
  readonly id: SceneId;
  onEnter(payload?: SceneEnterPayload): void;
  onExit(): void;
  update(dt: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  /** Screen-space focal point (usually player center) for the iris-wipe transition. */
  getTransitionFocus(): { x: number; y: number };
  /** Optional tap/click handler in 320x180 logical canvas coordinates. */
  handleCanvasClick?(logicalX: number, logicalY: number): void;
}
