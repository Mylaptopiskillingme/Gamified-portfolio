/**
 * Accessible HTML Overlay Modal Manager.
 *
 * Handles focus trapping (Tab / Shift+Tab stays inside dialog), Esc to close
 * (without leaking Esc to the underlying game scene), backdrop click to close,
 * and restoring focus to the previous element/canvas on close.
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export class ModalManager {
  private readonly backdrop: HTMLElement;
  private readonly dialog: HTMLElement;
  private readonly onToggleOpen: (isOpen: boolean) => void;
  private previouslyFocused: HTMLElement | null = null;
  private openState = false;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.openState) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }

    if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  };

  private readonly handleBackdropClick = (event: MouseEvent): void => {
    if (event.target === this.backdrop) {
      this.close();
    }
  };

  constructor(
    backdrop: HTMLElement,
    dialog: HTMLElement,
    onToggleOpen: (isOpen: boolean) => void,
  ) {
    this.backdrop = backdrop;
    this.dialog = dialog;
    this.onToggleOpen = onToggleOpen;

    this.backdrop.addEventListener('click', this.handleBackdropClick);
    window.addEventListener('keydown', this.handleKeyDown, true);
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public open(content: HTMLElement): void {
    this.previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    this.dialog.replaceChildren(content);
    this.backdrop.hidden = false;
    this.openState = true;
    this.onToggleOpen(true);

    // Move focus into the dialog (first focusable control or the dialog itself)
    const focusables = this.getFocusables();
    if (focusables.length > 0) {
      focusables[0].focus();
    } else {
      this.dialog.focus();
    }
  }

  public close(): void {
    if (!this.openState) return;
    this.backdrop.hidden = true;
    this.dialog.replaceChildren();
    this.openState = false;
    this.onToggleOpen(false);

    if (this.previouslyFocused && document.contains(this.previouslyFocused)) {
      this.previouslyFocused.focus();
    }
    this.previouslyFocused = null;
  }

  private getFocusables(): HTMLElement[] {
    return Array.from(
      this.dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((el) => el.offsetParent !== null);
  }

  private trapFocus(event: KeyboardEvent): void {
    const focusables = this.getFocusables();
    if (focusables.length === 0) {
      event.preventDefault();
      this.dialog.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || active === this.dialog) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
