/**
 * Minimal Game HUD Controller, Visited-Houses Tracker, Coins & Mount Toggle.
 *
 * - Updates the location pill (`Title` / `Village` / `About Me` / `My Work` / `How I Use AI` / `Pet Shop` / `The Farm`).
 * - Tracks the 3 portfolio houses (`about`, `work`, `ai`) for the contact toast.
 * - Displays wallet coins and quick Ride/Dismount (R) button when a mount is equipped.
 */

import { AssetLoader } from '../assets/assetLoader';
import { SceneId } from '../constants';
import { CONTENT } from '../content';
import { AudioSystem } from '../systems/audio';
import { CompanionStore } from '../systems/companions';

const TOTAL_PORTFOLIO_HOUSES = 3;

export interface HudElements {
  readonly homeBtn: HTMLButtonElement;
  readonly locationEl: HTMLElement;
  readonly visitedEl: HTMLElement;
  readonly stagesEl: HTMLElement;
  readonly coinsEl: HTMLElement;
  readonly mountToggleBtn: HTMLButtonElement;
  readonly muteBtn: HTMLButtonElement;
  readonly helpBtn: HTMLButtonElement;
  readonly contactBtn: HTMLButtonElement;
  readonly classicToggleBtn: HTMLButtonElement;
  readonly contactToastEl: HTMLElement;
  readonly toastContactBtn: HTMLButtonElement;
  readonly toastDismissBtn: HTMLButtonElement;
}

const SCENE_LABELS_MAP: Record<SceneId, string> = {
  title: 'Title',
  village: 'Village',
  about: 'About Me',
  work: 'My Work',
  ai: 'How I Use AI',
  petshop: 'Pet Shop',
  farm: 'The Farm',
};

export class HudController {
  private readonly elements: HudElements;
  private readonly companions: CompanionStore;
  private readonly audio: AudioSystem;
  private readonly visitedPortfolioHouses = new Set<'about' | 'work' | 'ai'>();
  private currentScene: SceneId = 'title';
  private toastDismissed = false;
  private assets: AssetLoader | null = null;

  constructor(
    elements: HudElements,
    companions: CompanionStore,
    audio: AudioSystem,
    callbacks: {
      onReturnHome: () => void;
      onOpenHelp: () => void;
      onOpenClassic: () => void;
      onOpenContact: () => void;
    },
  ) {
    this.elements = elements;
    this.companions = companions;
    this.audio = audio;

    const syncMuteButtonUi = (): void => {
      const muted = this.audio.isMuted();
      this.elements.muteBtn.setAttribute('aria-pressed', String(muted));
      this.elements.muteBtn.setAttribute(
        'aria-label',
        muted ? 'Unmute sound' : 'Mute sound',
      );
      this.elements.muteBtn.classList.toggle('is-muted', muted);
      this.syncMuteIcon();
    };

    syncMuteButtonUi();
    this.audio.onChange(syncMuteButtonUi);
    this.elements.muteBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.toggleMute();
    });
    this.elements.homeBtn.addEventListener('click', callbacks.onReturnHome);
    this.elements.helpBtn.addEventListener('click', callbacks.onOpenHelp);
    this.elements.contactBtn.addEventListener('click', callbacks.onOpenContact);
    this.elements.classicToggleBtn.addEventListener('click', callbacks.onOpenClassic);
    this.elements.toastContactBtn.addEventListener('click', callbacks.onOpenContact);
    this.elements.mountToggleBtn.addEventListener('click', () => {
      if (this.currentScene === 'village') {
        this.companions.toggleRiding();
      }
    });
    this.elements.toastDismissBtn.addEventListener('click', () => {
      this.toastDismissed = true;
      this.elements.contactToastEl.hidden = true;
    });

    this.companions.onChange(() => this.syncCompanionHud());
    this.syncCompanionHud();
  }

  /** Populate crisp pixel-art HUD icons once sprite sheets are loaded. */
  public bindIcons(assets: AssetLoader): void {
    this.assets = assets;
    this.setIcon(this.elements.locationEl, 'ui.icon.pin');
    this.setIcon(this.elements.visitedEl, 'ui.icon.house');
    this.setIcon(this.elements.coinsEl, 'coin.0');
    this.setIcon(this.elements.helpBtn, 'ui.icon.help');
    const fallback = this.elements.helpBtn.querySelector('.hud-fallback');
    if (fallback instanceof HTMLElement) {
      fallback.hidden = true;
    }
    this.syncMuteIcon();
  }

  public getVisitedHousesCount(): number {
    return this.visitedPortfolioHouses.size;
  }

  public setScene(sceneId: SceneId): void {
    this.currentScene = sceneId;
    this.elements.locationEl.dataset.scene = sceneId;
    this.setPillText(this.elements.locationEl, SCENE_LABELS_MAP[sceneId]);

    if (sceneId === 'about' || sceneId === 'work' || sceneId === 'ai') {
      this.visitedPortfolioHouses.add(sceneId);
    }

    const isTitle = sceneId === 'title';
    this.elements.homeBtn.hidden = isTitle;
    this.elements.visitedEl.hidden = isTitle;
    this.elements.coinsEl.hidden = isTitle;

    if (!isTitle) {
      this.setPillText(
        this.elements.visitedEl,
        `Houses ${this.visitedPortfolioHouses.size}/${TOTAL_PORTFOLIO_HOUSES}`,
      );
    }

    if (
      this.visitedPortfolioHouses.size >= TOTAL_PORTFOLIO_HOUSES &&
      !this.toastDismissed
    ) {
      this.elements.contactToastEl.hidden = false;
    }

    this.syncCompanionHud();
  }

  private syncCompanionHud(): void {
    this.setPillText(this.elements.coinsEl, `${this.companions.getCoins()} Coins`);

    const showStages = this.currentScene === 'ai';
    this.elements.stagesEl.hidden = !showStages;
    if (showStages) {
      const done = this.companions.getCompletedAiStagesCount();
      const total = CONTENT.aiWorkflow.stages.length;
      this.setPillText(this.elements.stagesEl, `Stages ${done}/${total}`);
    }

    const hasMount = this.companions.getEquippedMount() !== null;
    const showMountBtn = hasMount && this.currentScene === 'village';
    this.elements.mountToggleBtn.hidden = !showMountBtn;
    if (showMountBtn) {
      this.elements.mountToggleBtn.textContent = this.companions.isRiding()
        ? 'Dismount (R)'
        : 'Ride (R)';
    }
  }

  private syncMuteIcon(): void {
    if (!this.assets) return;
    this.setIcon(
      this.elements.muteBtn,
      this.audio.isMuted() ? 'ui.icon.sound_off' : 'ui.icon.sound_on',
    );
  }

  private setIcon(container: HTMLElement, spriteKey: string): void {
    if (!this.assets || !this.assets.has(spriteKey)) return;
    const img = container.querySelector<HTMLImageElement>('img.hud-icon');
    if (!img) return;
    img.src = this.assets.getDataUrlForSprite(spriteKey);
    img.hidden = false;
  }

  private setPillText(container: HTMLElement, text: string): void {
    const label = container.querySelector<HTMLElement>('.hud-label');
    if (label) {
      label.textContent = text;
    } else {
      container.textContent = text;
    }
  }
}
