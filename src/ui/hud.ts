/**
 * Minimal Game HUD Controller & Visited-Houses Tracker.
 *
 * - Updates the location pill (`Title` / `Village` / `About Me` / `My Work` / `How I Use AI`).
 * - Tracks which of the 3 houses have been visited (`about`, `work`, `ai`).
 * - Once all 3 houses are visited, displays a subtle on-screen message pointing
 *   the visitor to the contact info (with a quick "Open Contact" button).
 */

import { HouseSceneId, SCENE_LABELS, SceneId } from '../constants';

const TOTAL_HOUSES = 3;

export interface HudElements {
  readonly locationEl: HTMLElement;
  readonly visitedEl: HTMLElement;
  readonly helpBtn: HTMLButtonElement;
  readonly classicToggleBtn: HTMLButtonElement;
  readonly contactToastEl: HTMLElement;
  readonly toastContactBtn: HTMLButtonElement;
  readonly toastDismissBtn: HTMLButtonElement;
}

export class HudController {
  private readonly elements: HudElements;
  private readonly visitedHouses = new Set<HouseSceneId>();
  private toastDismissed = false;

  constructor(
    elements: HudElements,
    callbacks: {
      onOpenHelp: () => void;
      onOpenClassic: () => void;
      onOpenContact: () => void;
    },
  ) {
    this.elements = elements;
    this.elements.helpBtn.addEventListener('click', callbacks.onOpenHelp);
    this.elements.classicToggleBtn.addEventListener('click', callbacks.onOpenClassic);
    this.elements.toastContactBtn.addEventListener('click', callbacks.onOpenContact);
    this.elements.toastDismissBtn.addEventListener('click', () => {
      this.toastDismissed = true;
      this.elements.contactToastEl.hidden = true;
    });
  }

  public setScene(sceneId: SceneId): void {
    this.elements.locationEl.textContent = SCENE_LABELS[sceneId];

    if (sceneId === 'about' || sceneId === 'work' || sceneId === 'ai') {
      this.visitedHouses.add(sceneId);
    }

    if (sceneId === 'title') {
      this.elements.visitedEl.hidden = true;
    } else {
      this.elements.visitedEl.hidden = false;
      this.elements.visitedEl.textContent = `Houses ${this.visitedHouses.size}/${TOTAL_HOUSES}`;
    }

    if (this.visitedHouses.size >= TOTAL_HOUSES && !this.toastDismissed) {
      this.elements.contactToastEl.hidden = false;
    }
  }
}
