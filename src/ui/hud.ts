/**
 * Minimal Game HUD Controller.
 *
 * Updates the current location pill (`Title` / `Village` / `About Me` / `My Work` / `How I Use AI`),
 * opens the "?" Controls Help overlay, and toggles Classic Portfolio mode.
 */

import { SCENE_LABELS, SceneId } from '../constants';

export interface HudElements {
  readonly locationEl: HTMLElement;
  readonly helpBtn: HTMLButtonElement;
  readonly classicToggleBtn: HTMLButtonElement;
}

export class HudController {
  private readonly elements: HudElements;

  constructor(
    elements: HudElements,
    callbacks: {
      onOpenHelp: () => void;
      onOpenClassic: () => void;
    },
  ) {
    this.elements = elements;
    this.elements.helpBtn.addEventListener('click', callbacks.onOpenHelp);
    this.elements.classicToggleBtn.addEventListener('click', callbacks.onOpenClassic);
  }

  public setScene(sceneId: SceneId): void {
    this.elements.locationEl.textContent = SCENE_LABELS[sceneId];
  }
}
