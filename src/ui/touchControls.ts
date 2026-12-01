/**
 * Stage 4 Sub-Phase C: Mobile & Touch Controls.
 *
 * - Semi-transparent pixel-styled virtual joystick (bottom-left) driving smooth
 *   analog movement in `InputSystem` (plus left/right hair picker flick on Title).
 * - Semi-transparent pixel "E" action button (bottom-right) + optional RIDE / EXIT.
 * - Friendly pixel-styled "Rotate your device" portrait hint on narrow phones
 *   with a "Play in portrait" dismiss button so users are never stuck.
 * - Auto-activates on coarse-pointer / touch devices or first `touchstart`.
 */

import { SceneId } from '../constants';
import { AudioSystem } from '../systems/audio';
import { CompanionStore } from '../systems/companions';
import { InputSystem } from '../systems/input';

const JOYSTICK_MAX_RADIUS = 32;

export class TouchControls {
  private readonly root: HTMLElement;
  private readonly rotateHint: HTMLElement | null;
  private readonly input: InputSystem;
  private readonly companions: CompanionStore;
  private readonly audio: AudioSystem;
  private readonly joystickBase: HTMLElement;
  private readonly joystickKnob: HTMLElement;
  private readonly actionPrimaryBtn: HTMLButtonElement;
  private readonly actionMountBtn: HTMLButtonElement;
  private readonly actionBackBtn: HTMLButtonElement;

  private enabled = false;
  private currentScene: SceneId = 'title';
  private paused = false;
  private rotateDismissed = false;
  private activePointerId: number | null = null;
  private titleFlickLock = false;

  constructor(
    root: HTMLElement,
    rotateHint: HTMLElement | null,
    input: InputSystem,
    companions: CompanionStore,
    audio: AudioSystem,
  ) {
    this.root = root;
    this.rotateHint = rotateHint;
    this.input = input;
    this.companions = companions;
    this.audio = audio;

    this.joystickBase = root.querySelector<HTMLElement>('[data-touch-joystick]')!;
    this.joystickKnob = root.querySelector<HTMLElement>('[data-touch-knob]')!;
    this.actionPrimaryBtn = root.querySelector<HTMLButtonElement>('[data-touch-action="primary"]')!;
    this.actionMountBtn = root.querySelector<HTMLButtonElement>('[data-touch-action="mount"]')!;
    this.actionBackBtn = root.querySelector<HTMLButtonElement>('[data-touch-action="back"]')!;

    this.bindVirtualJoystick();
    this.bindActionButtons();
    this.bindRotateHint();

    this.companions.onChange(() => this.syncVisibility());
    window.addEventListener('resize', () => this.syncRotateHint());
    window.addEventListener('orientationchange', () => this.syncRotateHint());

    // Detect coarse pointer / touch devices upfront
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

    this.syncRotateHint();
  }

  public setScene(sceneId: SceneId): void {
    this.currentScene = sceneId;
    this.syncVisibility();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.resetJoystick();
    }
    this.syncVisibility();
    this.syncRotateHint();
  }

  private enable(): void {
    if (this.enabled) return;
    this.enabled = true;
    this.syncVisibility();
    this.syncRotateHint();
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

  private bindRotateHint(): void {
    if (!this.rotateHint) return;
    const dismissBtn = this.rotateHint.querySelector<HTMLButtonElement>(
      '[data-rotate-dismiss]',
    );
    dismissBtn?.addEventListener('click', () => {
      this.rotateDismissed = true;
      this.syncRotateHint();
    });
  }

  private syncRotateHint(): void {
    if (!this.rotateHint) return;
    const isNarrowPortrait =
      window.innerWidth <= 680 && window.innerHeight > window.innerWidth;
    const show =
      !this.paused &&
      !this.rotateDismissed &&
      isNarrowPortrait;
    this.rotateHint.hidden = !show;
  }

  private resetJoystick(): void {
    this.activePointerId = null;
    this.titleFlickLock = false;
    this.joystickBase.classList.remove('is-active');
    this.joystickKnob.style.transform = 'translate(0px, 0px)';
    this.input.setVirtualMove(0, 0);
  }

  private updateJoystickFromPoint(clientX: number, clientY: number): void {
    const rect = this.joystickBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_MAX_RADIUS) {
      dx = (dx / dist) * JOYSTICK_MAX_RADIUS;
      dy = (dy / dist) * JOYSTICK_MAX_RADIUS;
    }

    this.joystickKnob.style.transform = `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;

    const nx = dx / JOYSTICK_MAX_RADIUS;
    const ny = dy / JOYSTICK_MAX_RADIUS;

    if (this.currentScene === 'title') {
      if (!this.titleFlickLock && Math.abs(nx) > 0.55) {
        this.titleFlickLock = true;
        this.input.tapVirtualKey(nx < 0 ? 'ArrowLeft' : 'ArrowRight');
      } else if (Math.abs(nx) < 0.25) {
        this.titleFlickLock = false;
      }
      this.input.setVirtualMove(0, 0);
    } else {
      this.input.setVirtualMove(nx, ny);
    }
  }

  private bindVirtualJoystick(): void {
    this.joystickBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.audio.unlock();
      this.activePointerId = e.pointerId;
      this.joystickBase.classList.add('is-active');
      try {
        this.joystickBase.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
      this.updateJoystickFromPoint(e.clientX, e.clientY);
    });

    this.joystickBase.addEventListener('pointermove', (e) => {
      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      this.updateJoystickFromPoint(e.clientX, e.clientY);
    });

    const endPointer = (e: PointerEvent): void => {
      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      this.resetJoystick();
    };

    this.joystickBase.addEventListener('pointerup', endPointer);
    this.joystickBase.addEventListener('pointercancel', endPointer);
    this.joystickBase.addEventListener('lostpointercapture', () => {
      this.resetJoystick();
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
