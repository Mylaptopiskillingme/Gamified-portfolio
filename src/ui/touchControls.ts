/**
 * Responsive Pixel-Art Mobile & Touch Controls.
 *
 * Auto-shows on touch / coarse-pointer devices (or on first touchstart) and stays
 * completely hidden on desktop. Drives `InputSystem` virtual keys directly so
 * movement, collision, hair picker, interaction, riding, and room exit behave
 * identically to keyboard controls.
 */

import { SceneId } from '../constants';
import { AudioSystem } from '../systems/audio';
import { CompanionStore } from '../systems/companions';
import { InputSystem } from '../systems/input';

export class TouchControls {
  private readonly root: HTMLElement;
  private readonly input: InputSystem;
  private readonly companions: CompanionStore;
  private readonly audio: AudioSystem;
  private readonly actionPrimaryBtn: HTMLButtonElement;
  private readonly actionMountBtn: HTMLButtonElement;
  private readonly actionBackBtn: HTMLButtonElement;

  private enabled = false;
  private currentScene: SceneId = 'title';
  private paused = false;

  constructor(
    root: HTMLElement,
    input: InputSystem,
    companions: CompanionStore,
    audio: AudioSystem,
  ) {
    this.root = root;
    this.input = input;
    this.companions = companions;
    this.audio = audio;

    this.actionPrimaryBtn = root.querySelector<HTMLButtonElement>('[data-touch-action="primary"]')!;
    this.actionMountBtn = root.querySelector<HTMLButtonElement>('[data-touch-action="mount"]')!;
    this.actionBackBtn = root.querySelector<HTMLButtonElement>('[data-touch-action="back"]')!;

    this.bindDirectionalPad();
    this.bindActionButtons();

    this.companions.onChange(() => this.syncVisibility());

    // Detect coarse pointer / small touch devices upfront
    const isCoarse =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const isSmallTouch =
      navigator.maxTouchPoints > 0 && window.innerWidth <= 920;

    if (isCoarse || isSmallTouch) {
      this.enable();
    } else {
      window.addEventListener(
        'touchstart',
        () => {
          this.enable();
        },
        { once: true, passive: true },
      );
    }
  }

  public setScene(sceneId: SceneId): void {
    this.currentScene = sceneId;
    this.syncVisibility();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.syncVisibility();
  }

  private enable(): void {
    if (this.enabled) return;
    this.enabled = true;
    this.syncVisibility();
  }

  private syncVisibility(): void {
    this.root.hidden = !this.enabled || this.paused;
    if (this.root.hidden) return;

    const isTitle = this.currentScene === 'title';
    const isVillage = this.currentScene === 'village';
    const isInterior = !isTitle && !isVillage;

    this.actionPrimaryBtn.textContent = isTitle ? 'START' : 'E';
    this.actionPrimaryBtn.setAttribute(
      'aria-label',
      isTitle ? 'Start game' : 'Interact',
    );

    const hasMount = this.companions.getEquippedMount() !== null;
    this.actionMountBtn.hidden = !(isVillage && hasMount);
    if (!this.actionMountBtn.hidden) {
      this.actionMountBtn.textContent = this.companions.isRiding() ? 'OFF' : 'RIDE';
    }

    this.actionBackBtn.hidden = !isInterior;
  }

  private bindDirectionalPad(): void {
    const dirButtons = this.root.querySelectorAll<HTMLButtonElement>('[data-touch-code]');
    dirButtons.forEach((btn) => {
      const code = btn.dataset.touchCode;
      if (!code) return;

      const press = (e: PointerEvent): void => {
        e.preventDefault();
        this.audio.unlock();
        btn.classList.add('is-pressed');
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if capture is unsupported
        }
        this.input.setVirtualKey(code, true);
      };

      const release = (e: PointerEvent): void => {
        e.preventDefault();
        btn.classList.remove('is-pressed');
        this.input.setVirtualKey(code, false);
      };

      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', () => {
        btn.classList.remove('is-pressed');
        this.input.setVirtualKey(code, false);
      });
    });
  }

  private bindActionButtons(): void {
    const wireTap = (
      btn: HTMLButtonElement,
      getCode: () => string,
    ): void => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.unlock();
        btn.classList.add('is-pressed');
        this.input.tapVirtualKey(getCode());
      });
      const release = (): void => {
        btn.classList.remove('is-pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    };

    wireTap(this.actionPrimaryBtn, () =>
      this.currentScene === 'title' ? 'Enter' : 'KeyE',
    );
    wireTap(this.actionMountBtn, () => 'KeyR');
    wireTap(this.actionBackBtn, () => 'Escape');
  }
}
