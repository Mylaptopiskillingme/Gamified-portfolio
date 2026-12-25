/**
 * JRPG-Style Host DialogueBox Component (HTML/CSS Overlay).
 *
 * Features:
 * - Fixed bottom-center Art-Bible cream box (max-width 860px) with 2px ink outline,
 *   inner bevel, coral offset shadow, and top-left "SKANDHA" nameplate tab.
 * - Full-body pixel-art portrait overlapping the top-left edge (integer 3x desktop,
 *   2x mobile) with 2-frame idle bob, typing bounce, and automatic multi-frame
 *   expression sheet detection (neutral, talking, smile, surprised) with zero code changes.
 * - ~40 chars/sec typewriter: first E/Enter/Space/click/tap completes the current line;
 *   next press advances. Full-line aria-live="polite" announcements, focus trap, Esc/Skip.
 * - Strict prefers-reduced-motion support (instant text, no idle bob or typing bounce).
 */

import hostPortraitUrl from '../assets/host/skandha.png';
import { PALETTE } from '../constants';
import {
  CONTENT,
  DialogueLineEntry,
  IntroChoice,
  IntroExpression,
} from '../content';
import { AudioSystem } from '../systems/audio';
import { prefersReducedMotion } from '../systems/motion';

const CHARS_PER_SEC = 40;
const CHAR_INTERVAL_MS = Math.round(1000 / CHARS_PER_SEC);
const PORTRAIT_FRAME_WIDTH = 34;
const EXPRESSION_INDEX: Record<IntroExpression, number> = {
  neutral: 0,
  talking: 1,
  smile: 2,
  surprised: 3,
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export interface DialogueSequence {
  readonly speaker: string;
  readonly lines: readonly DialogueLineEntry[];
  /** Optional accent colour hex (defaults to PALETTE.CORAL; houses pass HOUSE_ACCENTS[id]). */
  readonly accentColor?: string;
  readonly choices?: readonly IntroChoice[];
  readonly onChoice?: (choice: IntroChoice) => void;
  readonly onComplete?: () => void;
  readonly onSkip?: () => void;
}

function normalizeLine(entry: DialogueLineEntry | undefined): {
  readonly text: string;
  readonly expression: IntroExpression;
} {
  if (!entry) {
    return { text: '', expression: 'neutral' };
  }
  if (typeof entry === 'string') {
    return { text: entry, expression: 'neutral' };
  }
  return {
    text: entry.text,
    expression: entry.expression ?? 'neutral',
  };
}

function srgbChannelToLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function relativeLuminance(r: number, g: number, b: number): number {
  return (
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b)
  );
}

/** Compute WCAG AA nameplate ink + light bevel tint for any hex accent colour. */
function computeDialogueAccentVars(accentHex?: string): {
  readonly main: string;
  readonly light: string;
  readonly ink: string;
} {
  const hex = (accentHex ?? PALETTE.CORAL).trim();
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex);
  if (!m) {
    return {
      main: PALETTE.CORAL,
      light: PALETTE.CORAL_LIGHT,
      ink: PALETTE.INK,
    };
  }
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;

  const lumBg = relativeLuminance(r, g, b);
  const lumInk = relativeLuminance(0x14, 0x12, 0x1f);
  const contrastInk = (Math.max(lumBg, lumInk) + 0.05) / (Math.min(lumBg, lumInk) + 0.05);
  const contrastWhite = (1.0 + 0.05) / (lumBg + 0.05);

  const mix = (channel: number): string =>
    Math.min(255, Math.round(channel + (255 - channel) * 0.42))
      .toString(16)
      .padStart(2, '0');

  return {
    main: `#${m[1]}`,
    light: `#${mix(r)}${mix(g)}${mix(b)}`,
    ink: contrastInk >= contrastWhite ? PALETTE.INK : PALETTE.WHITE,
  };
}

/** Resolve optional `{about.name}` / `{site.title}`-style tokens against CONTENT. */
function interpolateTokens(raw: string): string {
  return raw.replace(/\{([a-zA-Z0-9_.]+)\}/g, (match, path: string) => {
    if (path === 'site.title') {
      return document.title || CONTENT.about.name;
    }
    const parts = path.split('.');
    let cursor: unknown = CONTENT;
    for (const part of parts) {
      if (cursor && typeof cursor === 'object' && part in cursor) {
        cursor = (cursor as Record<string, unknown>)[part];
      } else {
        return match;
      }
    }
    return typeof cursor === 'string' || typeof cursor === 'number'
      ? String(cursor)
      : match;
  });
}

export class DialogueBox {
  private readonly root: HTMLElement;
  private readonly audio: AudioSystem;
  private readonly onToggleOpen: (isOpen: boolean) => void;

  private readonly dialogEl: HTMLElement;
  private readonly nameplateEl: HTMLElement;
  private readonly portraitWrapEl: HTMLElement;
  private readonly portraitSpriteEl: HTMLElement;
  private readonly textEl: HTMLElement;
  private readonly liveRegionEl: HTMLElement;
  private readonly advanceCaretEl: HTMLElement;
  private readonly pageCounterEl: HTMLElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly choicesEl: HTMLElement;
  private readonly bodyEl: HTMLElement;

  private openState = false;
  private sequence: DialogueSequence | null = null;
  private lineIndex = 0;
  private fullLine = '';
  private currentLineExpression: IntroExpression = 'neutral';
  private revealedChars = 0;
  private isTyping = false;
  private showingChoices = false;
  private typeTimer: number | null = null;
  private portraitCols = 1;
  private talkFlip = false;
  private previouslyFocused: HTMLElement | null = null;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.openState) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.skip();
      return;
    }

    if (event.key === 'Tab') {
      this.trapFocus(event);
      return;
    }

    if (this.showingChoices) {
      // Phase A stub choice keyboard support (Phase B adds full W/S + ▶ cursor)
      return;
    }

    const isAdvanceKey =
      event.key === ' ' ||
      event.key === 'Enter' ||
      event.key === 'e' ||
      event.key === 'E';

    if (isAdvanceKey) {
      // Allow Skip button to activate normally via Enter/Space when focused
      if (document.activeElement === this.skipBtn) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      this.handleAdvance();
    }
  };

  constructor(
    root: HTMLElement,
    audio: AudioSystem,
    onToggleOpen: (isOpen: boolean) => void,
  ) {
    this.root = root;
    this.audio = audio;
    this.onToggleOpen = onToggleOpen;

    this.root.className = 'dialogue-overlay';
    this.root.hidden = true;

    this.dialogEl = document.createElement('div');
    this.dialogEl.className = 'dialogue-box';
    this.dialogEl.setAttribute('role', 'dialog');
    this.dialogEl.setAttribute('aria-modal', 'true');
    this.dialogEl.setAttribute('aria-labelledby', 'dialogue-speaker');
    this.dialogEl.tabIndex = -1;

    // Top-left nameplate tab
    this.nameplateEl = document.createElement('div');
    this.nameplateEl.id = 'dialogue-speaker';
    this.nameplateEl.className = 'dialogue-nameplate';
    this.nameplateEl.textContent = 'SKANDHA';

    // Always-visible Skip button in top-right corner
    this.skipBtn = document.createElement('button');
    this.skipBtn.type = 'button';
    this.skipBtn.className = 'dialogue-skip-btn';
    this.skipBtn.textContent = 'Skip';
    this.skipBtn.setAttribute('aria-label', 'Skip dialogue (Esc)');
    this.skipBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      this.skip();
    });

    // Portrait slot (overlapping left edge + top of box)
    this.portraitWrapEl = document.createElement('div');
    this.portraitWrapEl.className = 'dialogue-portrait-slot';
    this.portraitWrapEl.setAttribute('aria-hidden', 'true');

    this.portraitSpriteEl = document.createElement('div');
    this.portraitSpriteEl.className = 'dialogue-portrait-sprite';
    this.portraitSpriteEl.style.backgroundImage = `url("${hostPortraitUrl}")`;
    this.portraitSpriteEl.style.setProperty('--portrait-cols', '1');
    this.portraitSpriteEl.style.setProperty('--portrait-frame', '0');

    this.portraitWrapEl.append(this.portraitSpriteEl);

    // Probe natural dimensions so swapping in a 4-frame horizontal sheet works with zero code changes
    const probe = new Image();
    probe.onload = () => {
      const detectedCols = Math.max(
        1,
        Math.round(probe.naturalWidth / PORTRAIT_FRAME_WIDTH),
      );
      this.portraitCols = detectedCols;
      this.portraitSpriteEl.style.setProperty(
        '--portrait-cols',
        String(detectedCols),
      );
      this.setExpression('neutral');
    };
    probe.src = hostPortraitUrl;

    // Dialogue body (clickable/tappable to complete or advance)
    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'dialogue-body';
    this.bodyEl.addEventListener('click', () => {
      if (!this.showingChoices) {
        this.handleAdvance();
      }
    });

    this.textEl = document.createElement('p');
    this.textEl.className = 'dialogue-text';
    this.textEl.setAttribute('aria-hidden', 'true');

    // Full-line polite live region (never announces per character)
    this.liveRegionEl = document.createElement('p');
    this.liveRegionEl.className = 'sr-only';
    this.liveRegionEl.setAttribute('aria-live', 'polite');
    this.liveRegionEl.setAttribute('aria-atomic', 'true');

    this.choicesEl = document.createElement('div');
    this.choicesEl.className = 'dialogue-choices';
    this.choicesEl.hidden = true;

    const footer = document.createElement('div');
    footer.className = 'dialogue-footer';

    this.pageCounterEl = document.createElement('span');
    this.pageCounterEl.className = 'dialogue-counter';

    const promptWrap = document.createElement('span');
    promptWrap.className = 'dialogue-prompt-hint';
    promptWrap.innerHTML =
      '<span class="dialogue-hint-keys"><kbd>E</kbd> / <kbd>Space</kbd> / Click</span>';

    this.advanceCaretEl = document.createElement('span');
    this.advanceCaretEl.className = 'dialogue-caret';
    this.advanceCaretEl.setAttribute('aria-hidden', 'true');
    this.advanceCaretEl.textContent = '▼';
    this.advanceCaretEl.hidden = true;

    promptWrap.append(this.advanceCaretEl);
    footer.append(this.pageCounterEl, promptWrap);

    this.bodyEl.append(
      this.textEl,
      this.liveRegionEl,
      this.choicesEl,
      footer,
    );

    this.dialogEl.append(
      this.nameplateEl,
      this.skipBtn,
      this.portraitWrapEl,
      this.bodyEl,
    );
    this.root.append(this.dialogEl);

    window.addEventListener('keydown', this.handleKeyDown, true);
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public open(sequence: DialogueSequence): void {
    this.clearTypeTimer();
    this.previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    this.sequence = sequence;
    this.lineIndex = 0;
    this.showingChoices = false;
    this.choicesEl.hidden = true;
    this.choicesEl.replaceChildren();

    this.nameplateEl.textContent = sequence.speaker.toUpperCase();
    this.dialogEl.setAttribute(
      'aria-label',
      `Dialogue with ${sequence.speaker}`,
    );

    const accentVars = computeDialogueAccentVars(sequence.accentColor);
    this.dialogEl.style.setProperty('--dialogue-accent', accentVars.main);
    this.dialogEl.style.setProperty('--dialogue-accent-light', accentVars.light);
    this.dialogEl.style.setProperty('--dialogue-accent-ink', accentVars.ink);

    this.root.hidden = false;
    this.openState = true;
    this.onToggleOpen(true);

    this.startLine(0);
    this.dialogEl.focus();
  }

  public close(): void {
    if (!this.openState) return;
    this.clearTypeTimer();
    this.openState = false;
    this.isTyping = false;
    this.showingChoices = false;
    this.portraitWrapEl.classList.remove('is-typing');
    this.root.hidden = true;

    if (this.previouslyFocused && document.contains(this.previouslyFocused)) {
      this.previouslyFocused.focus();
    }
    this.previouslyFocused = null;
    this.onToggleOpen(false);
  }

  public skip(): void {
    const seq = this.sequence;
    this.close();
    seq?.onSkip?.();
  }

  private setExpression(expression: IntroExpression): void {
    const rawIdx = EXPRESSION_INDEX[expression] ?? 0;
    const clampedIdx = Math.min(rawIdx, Math.max(0, this.portraitCols - 1));
    this.portraitSpriteEl.dataset.expression = expression;
    this.portraitSpriteEl.style.setProperty(
      '--portrait-frame',
      String(clampedIdx),
    );
  }

  private startLine(index: number): void {
    if (!this.sequence) return;
    this.clearTypeTimer();

    const normalized = normalizeLine(this.sequence.lines[index]);
    this.fullLine = interpolateTokens(normalized.text);
    this.currentLineExpression = normalized.expression;
    this.lineIndex = index;
    this.showingChoices = false;
    this.choicesEl.hidden = true;
    this.pageCounterEl.textContent = `${index + 1} / ${this.sequence.lines.length}`;

    // Announce full line once for screen readers (never character-by-character)
    this.liveRegionEl.textContent = `${this.sequence.speaker}: ${this.fullLine}`;

    if (prefersReducedMotion()) {
      this.revealedChars = this.fullLine.length;
      this.renderVisibleText(this.fullLine);
      this.finishTyping();
      return;
    }

    this.revealedChars = 0;
    this.textEl.textContent = '';
    this.isTyping = true;
    this.advanceCaretEl.hidden = true;
    this.portraitWrapEl.classList.add('is-typing');
    this.setExpression(
      this.currentLineExpression === 'neutral'
        ? 'talking'
        : this.currentLineExpression,
    );

    this.typeTimer = window.setInterval(() => {
      this.revealedChars += 1;
      const ch = this.fullLine[this.revealedChars - 1] ?? '';
      this.renderVisibleText(this.fullLine.slice(0, this.revealedChars));

      if (ch.trim().length > 0 && this.revealedChars % 2 === 1) {
        this.audio.playDialogueBlip();
        this.talkFlip = !this.talkFlip;
        this.setExpression(
          this.talkFlip ? 'talking' : this.currentLineExpression,
        );
      }

      if (this.revealedChars >= this.fullLine.length) {
        this.finishTyping();
      }
    }, CHAR_INTERVAL_MS);
  }

  private renderVisibleText(visible: string): void {
    const houseMatches: readonly { readonly phrase: string; readonly cls: string }[] = [
      { phrase: 'About Me', cls: 'dialogue-house-hl--about' },
      { phrase: 'My Work', cls: 'dialogue-house-hl--work' },
      { phrase: 'How I Use AI', cls: 'dialogue-house-hl--ai' },
    ];

    const ranges: { start: number; end: number; cls: string }[] = [];
    for (const { phrase, cls } of houseMatches) {
      let searchFrom = 0;
      while (searchFrom < this.fullLine.length) {
        const idx = this.fullLine.indexOf(phrase, searchFrom);
        if (idx === -1) break;
        ranges.push({ start: idx, end: idx + phrase.length, cls });
        searchFrom = idx + phrase.length;
      }
    }

    if (ranges.length === 0) {
      this.textEl.textContent = visible;
      return;
    }

    ranges.sort((a, b) => a.start - b.start);
    const frag = document.createDocumentFragment();
    let cursor = 0;

    for (const r of ranges) {
      if (r.start >= visible.length) break;
      if (r.start > cursor) {
        frag.append(document.createTextNode(visible.slice(cursor, r.start)));
      }
      const sliceEnd = Math.min(r.end, visible.length);
      const strong = document.createElement('strong');
      strong.className = `dialogue-house-hl ${r.cls}`;
      strong.textContent = visible.slice(r.start, sliceEnd);
      frag.append(strong);
      cursor = sliceEnd;
    }

    if (cursor < visible.length) {
      frag.append(document.createTextNode(visible.slice(cursor)));
    }

    this.textEl.replaceChildren(frag);
  }

  private finishTyping(): void {
    this.clearTypeTimer();
    this.isTyping = false;
    this.revealedChars = this.fullLine.length;
    this.renderVisibleText(this.fullLine);
    this.portraitWrapEl.classList.remove('is-typing');
    this.setExpression(this.currentLineExpression);
    this.advanceCaretEl.hidden = false;
  }

  private handleAdvance(): void {
    if (!this.sequence) return;

    if (this.isTyping) {
      this.finishTyping();
      return;
    }

    const nextIdx = this.lineIndex + 1;
    if (nextIdx < this.sequence.lines.length) {
      this.audio.playPromptBlip();
      this.startLine(nextIdx);
      return;
    }

    if (this.sequence.choices && this.sequence.choices.length > 0) {
      this.showChoices(this.sequence.choices);
      return;
    }

    const onComplete = this.sequence.onComplete;
    this.close();
    onComplete?.();
  }

  private showChoices(choices: readonly IntroChoice[]): void {
    this.showingChoices = true;
    this.advanceCaretEl.hidden = true;
    this.choicesEl.replaceChildren();
    this.choicesEl.hidden = false;
    this.setExpression('smile');

    const list = document.createElement('div');
    list.className = 'dialogue-choice-list';
    list.setAttribute('role', 'group');
    list.setAttribute('aria-label', 'Choose how to begin');

    choices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dialogue-choice-btn';
      btn.innerHTML = `<span class="dialogue-choice-cursor" aria-hidden="true">▶</span><span>${choice.label}</span>`;
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        this.audio.playInteract();
        const cb = this.sequence?.onChoice;
        this.close();
        cb?.(choice);
      });
      list.append(btn);
      if (idx === 0) {
        window.requestAnimationFrame(() => btn.focus());
      }
    });

    this.choicesEl.append(list);
  }

  private clearTypeTimer(): void {
    if (this.typeTimer !== null) {
      window.clearInterval(this.typeTimer);
      this.typeTimer = null;
    }
  }

  private trapFocus(event: KeyboardEvent): void {
    const focusables = Array.from(
      this.dialogEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    ).filter((el) => !el.hidden && el.offsetParent !== null);

    if (focusables.length === 0) {
      event.preventDefault();
      this.dialogEl.focus();
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !this.dialogEl.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !this.dialogEl.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }
}
