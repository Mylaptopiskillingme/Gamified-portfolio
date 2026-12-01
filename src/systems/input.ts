/**
 * Keyboard Input System.
 *
 * Tracks held movement keys (WASD + Arrow keys) and single-frame edge-triggered
 * action keys (Enter, E, Escape). Automatically clears state when paused (e.g.,
 * while an HTML overlay modal or Classic Portfolio view is open) so keys never stick.
 */

export interface MovementVector {
  readonly x: number;
  readonly y: number;
}

const MOVE_KEYS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
} as const;

const PREVENT_DEFAULT_CODES = new Set<string>([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
]);

export class InputSystem {
  private readonly held = new Set<string>();
  private readonly justPressed = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private paused = false;

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.paused) return;

    if (PREVENT_DEFAULT_CODES.has(event.code)) {
      event.preventDefault();
    }

    if (!this.held.has(event.code)) {
      this.justPressed.add(event.code);
    }
    this.held.add(event.code);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code);
  };

  private readonly onBlur = (): void => {
    this.clear();
  };

  public attach(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  /** Pause/resume game input capture (e.g., while an HTML modal is open). */
  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.clear();
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  /** Clear all held and queued presses. */
  public clear(): void {
    this.held.clear();
    this.justPressed.clear();
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
  }

  /** Set analog movement vector from the on-screen virtual joystick (-1..1). */
  public setVirtualMove(x: number, y: number): void {
    if (this.paused) {
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      return;
    }
    const mag = Math.hypot(x, y);
    if (mag > 1) {
      this.virtualMoveX = x / mag;
      this.virtualMoveY = y / mag;
    } else if (mag < 0.14) {
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
    } else {
      this.virtualMoveX = x;
      this.virtualMoveY = y;
    }
  }

  /** Must be called once at the end of each fixed simulation tick. */
  public endTick(): void {
    this.justPressed.clear();
  }

  /** Drive a held virtual key from on-screen touch controls. */
  public setVirtualKey(code: string, pressed: boolean): void {
    if (this.paused) {
      this.held.delete(code);
      return;
    }
    if (pressed) {
      if (!this.held.has(code)) {
        this.justPressed.add(code);
      }
      this.held.add(code);
    } else {
      this.held.delete(code);
    }
  }

  /** Trigger a single-frame virtual key press from on-screen touch buttons. */
  public tapVirtualKey(code: string): void {
    if (this.paused) return;
    this.justPressed.add(code);
  }

  /** Returns a normalised movement vector from WASD / Arrow keys. */
  public getMovementVector(): MovementVector {
    if (this.paused) return { x: 0, y: 0 };

    const up = this.isAnyHeld(MOVE_KEYS.up) ? 1 : 0;
    const down = this.isAnyHeld(MOVE_KEYS.down) ? 1 : 0;
    const left = this.isAnyHeld(MOVE_KEYS.left) ? 1 : 0;
    const right = this.isAnyHeld(MOVE_KEYS.right) ? 1 : 0;

    const rawX = right - left;
    const rawY = down - up;

    if (rawX !== 0 || rawY !== 0) {
      if (rawX !== 0 && rawY !== 0) {
        const invSqrt2 = Math.SQRT1_2;
        return { x: rawX * invSqrt2, y: rawY * invSqrt2 };
      }
      return { x: rawX, y: rawY };
    }

    return { x: this.virtualMoveX, y: this.virtualMoveY };
  }

  public consumeInteract(): boolean {
    return this.consumeCode('KeyE');
  }

  public consumeConfirm(): boolean {
    return this.consumeCode('Enter') || this.consumeCode('Space');
  }

  public consumeEscape(): boolean {
    return this.consumeCode('Escape');
  }

  public consumeLeft(): boolean {
    return this.consumeCode('ArrowLeft') || this.consumeCode('KeyA');
  }

  public consumeRight(): boolean {
    return this.consumeCode('ArrowRight') || this.consumeCode('KeyD');
  }

  public consumeMountToggle(): boolean {
    return this.consumeCode('KeyR');
  }

  private isAnyHeld(codes: readonly string[]): boolean {
    for (const code of codes) {
      if (this.held.has(code)) return true;
    }
    return false;
  }

  private consumeCode(code: string): boolean {
    if (this.paused) return false;
    if (this.justPressed.has(code)) {
      this.justPressed.delete(code);
      return true;
    }
    return false;
  }
}
