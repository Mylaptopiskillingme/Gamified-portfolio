/**
 * Reusable Accessible HTML Panel Component (used across all 3 rooms + Controls Help).
 *
 * Features:
 * - 2px pixel-style border with inner bevel, themed by room accent colour
 * - Pixelify Sans headings + Inter body text
 * - Smooth open/close transition respecting `prefers-reduced-motion`
 * - Strict keyboard focus trapping, Esc to close (before room exit), backdrop click to close
 * - Built-in key image carousel (arrow keys + prev/next buttons) for My Work projects
 */

import { AssetLoader } from '../assets/assetLoader';
import { COMPANIONS, PALETTE } from '../constants';
import {
  AboutFactIcon,
  AboutSection,
  AiWorkflowBranch,
  AiWorkflowStage,
  AiWorkflowStep,
  CONTENT,
  LifeLessonCard,
  ProjectContent,
  QuestEntry,
  QuestLogoId,
  ToolIconId,
} from '../content';
import { AudioSystem } from '../systems/audio';
import { CompanionStore, MountDef, PetDef } from '../systems/companions';
import { openCaseStudyPip, openUrlPip } from './caseStudyPip';

export type PanelRequest =
  | { readonly kind: 'about'; readonly section: AboutSection }
  | { readonly kind: 'project'; readonly project: ProjectContent }
  | { readonly kind: 'ai'; readonly stage: AiWorkflowStage }
  | { readonly kind: 'ai-legend' }
  | { readonly kind: 'ai-finale' }
  | { readonly kind: 'pet-shop'; readonly pet: PetDef }
  | { readonly kind: 'mount-shop'; readonly mount: MountDef }
  | { readonly kind: 'controls' };

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const CLOSE_ANIMATION_MS = 160;

export interface PanelHostHooks {
  readonly getVisitedHousesCount?: () => number;
  readonly onGoToWork?: () => void;
  readonly onReplayIntro?: () => void;
  readonly canReplayGreeting?: () => boolean;
  readonly onReplayGreeting?: () => void;
}

export class PanelManager {
  private readonly backdrop: HTMLElement;
  private readonly dialog: HTMLElement;
  private readonly assets: AssetLoader;
  private readonly companions: CompanionStore;
  private readonly audio: AudioSystem;
  private readonly onToggleOpen: (isOpen: boolean) => void;
  private readonly hostHooks: PanelHostHooks;

  private openState = false;
  private closeTimer: number | null = null;
  private previouslyFocused: HTMLElement | null = null;
  private extraKeyHandler: ((event: KeyboardEvent) => void) | null = null;
  private escapeOverride: (() => boolean) | null = null;
  private activeCleanup: (() => void) | null = null;
  private readonly readQuestIds = new Set<string>();

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.openState) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.escapeOverride && this.escapeOverride()) {
        return;
      }
      this.close();
      return;
    }

    if (event.key === 'Tab') {
      this.trapFocus(event);
      return;
    }

    if (this.extraKeyHandler) {
      this.extraKeyHandler(event);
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
    assets: AssetLoader,
    companions: CompanionStore,
    audio: AudioSystem,
    onToggleOpen: (isOpen: boolean) => void,
    hostHooks: PanelHostHooks = {},
  ) {
    this.backdrop = backdrop;
    this.dialog = dialog;
    this.assets = assets;
    this.companions = companions;
    this.audio = audio;
    this.onToggleOpen = onToggleOpen;
    this.hostHooks = hostHooks;

    this.backdrop.addEventListener('click', this.handleBackdropClick);
    window.addEventListener('keydown', this.handleKeyDown, true);
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public open(request: PanelRequest): void {
    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }

    if (this.activeCleanup) {
      this.activeCleanup();
      this.activeCleanup = null;
    }

    this.extraKeyHandler = null;
    this.escapeOverride = null;
    this.previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const {
      accent,
      content,
      onKey,
      onEscape,
      onCleanup,
      wideStory,
      fixedQuest,
      lifePanel,
      aiPanel,
      celebrateBackdrop,
      initialFocus,
    } = this.buildContent(request);
    this.extraKeyHandler = onKey ?? null;
    this.escapeOverride = onEscape ?? null;
    this.activeCleanup = onCleanup ?? null;

    this.dialog.classList.toggle('panel-dialog--story', Boolean(wideStory));
    this.dialog.classList.toggle('panel-dialog--quest', Boolean(fixedQuest));
    this.dialog.classList.toggle('panel-dialog--life', Boolean(lifePanel));
    this.dialog.classList.toggle('panel-dialog--ai', Boolean(aiPanel));
    this.backdrop.classList.toggle('panel-backdrop--celebrate', Boolean(celebrateBackdrop));
    this.dialog.style.setProperty('--panel-accent', accent);
    this.dialog.replaceChildren(content);

    this.backdrop.hidden = false;
    this.backdrop.classList.remove('is-closing');
    // Force reflow so open animation always triggers cleanly
    void this.backdrop.offsetWidth;
    this.backdrop.classList.add('is-open');

    this.openState = true;
    this.onToggleOpen(true);

    if (initialFocus && this.dialog.contains(initialFocus)) {
      initialFocus.focus();
    } else {
      const focusables = this.getFocusables();
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        this.dialog.focus();
      }
    }
  }

  public close(): void {
    if (!this.openState) return;

    this.openState = false;
    this.extraKeyHandler = null;
    this.escapeOverride = null;
    if (this.activeCleanup) {
      this.activeCleanup();
      this.activeCleanup = null;
    }
    this.backdrop.classList.remove('is-open');
    this.backdrop.classList.add('is-closing');
    this.onToggleOpen(false);

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    const finalize = (): void => {
      this.backdrop.hidden = true;
      this.backdrop.classList.remove('is-closing', 'panel-backdrop--celebrate');
      this.dialog.classList.remove(
        'panel-dialog--story',
        'panel-dialog--quest',
        'panel-dialog--life',
        'panel-dialog--ai',
      );
      this.dialog.replaceChildren();
      this.closeTimer = null;

      if (this.previouslyFocused && document.contains(this.previouslyFocused)) {
        this.previouslyFocused.focus();
      }
      this.previouslyFocused = null;
    };

    if (prefersReducedMotion) {
      finalize();
    } else {
      this.closeTimer = window.setTimeout(finalize, CLOSE_ANIMATION_MS);
    }
  }

  private buildContent(request: PanelRequest): {
    accent: string;
    content: HTMLElement;
    onKey?: (event: KeyboardEvent) => void;
    onEscape?: () => boolean;
    onCleanup?: () => void;
    wideStory?: boolean;
    fixedQuest?: boolean;
    lifePanel?: boolean;
    aiPanel?: boolean;
    celebrateBackdrop?: boolean;
    initialFocus?: HTMLElement;
  } {
    switch (request.kind) {
      case 'about': {
        if (request.section.contentKind === 'quests') {
          const result = this.renderQuestLogPanel(request.section);
          return {
            accent: PALETTE.CORAL,
            content: result.element,
            onKey: result.onKey,
            wideStory: true,
            fixedQuest: true,
          };
        }
        if (request.section.contentKind === 'chapters') {
          const result = this.renderLifeLessonsPanel(request.section);
          return {
            accent: PALETTE.CORAL,
            content: result.element,
            onKey: result.onKey,
            onEscape: result.onEscape,
            wideStory: true,
            lifePanel: true,
            celebrateBackdrop: true,
          };
        }
        return {
          accent: PALETTE.CORAL,
          content: this.renderAboutSection(request.section),
          wideStory: true,
        };
      }
      case 'project': {
        const result = this.renderProjectPanel(request.project);
        return {
          accent: PALETTE.INDIGO,
          content: result.element,
          onKey: result.onKey,
        };
      }
      case 'ai': {
        const result = this.renderAiStagePanel(request.stage);
        return {
          accent: PALETTE.MINT,
          content: result.element,
          onKey: result.onKey,
          onCleanup: result.onCleanup,
          initialFocus: result.initialFocus,
          wideStory: true,
          aiPanel: true,
        };
      }
      case 'ai-legend':
        return {
          accent: PALETTE.MINT,
          content: this.renderAiLegendPanel(),
        };
      case 'ai-finale':
        return {
          accent: PALETTE.MINT,
          content: this.renderAiFinalePanel(),
          wideStory: true,
          aiPanel: true,
          celebrateBackdrop: true,
        };
      case 'pet-shop':
        return {
          accent: PALETTE.HAIR_YELLOW,
          content: this.renderPetShopPanel(request.pet),
        };
      case 'mount-shop':
        return {
          accent: PALETTE.HAIR_RED,
          content: this.renderMountShopPanel(request.mount),
        };
      case 'controls':
        return {
          accent: PALETTE.LAVENDER,
          content: this.renderControlsPanel(),
        };
    }
  }

  private createHeader(titleText: string, subtitleText: string, badge?: string): HTMLElement {
    const header = document.createElement('div');
    header.className = 'panel-header';

    const left = document.createElement('div');
    if (badge) {
      const badgeEl = document.createElement('span');
      badgeEl.className = 'panel-badge';
      badgeEl.textContent = badge;
      left.append(badgeEl);
    }

    const title = document.createElement('h2');
    title.id = 'panel-title';
    title.className = 'panel-title';
    title.textContent = titleText;

    const sub = document.createElement('p');
    sub.className = 'panel-subtitle';
    sub.textContent = subtitleText;

    left.append(title, sub);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'panel-close';
    closeBtn.textContent = 'Esc ✕';
    closeBtn.setAttribute('aria-label', 'Close panel');
    closeBtn.addEventListener('click', () => this.close());

    header.append(left, closeBtn);
    return header;
  }

  /* --- 1. About Me Section Renderer --- */

  private renderAboutSection(section: AboutSection): HTMLElement {
    const { about } = CONTENT;
    const root = document.createElement('div');
    root.append(this.createHeader(section.panelTitle, section.subtitle, 'ABOUT ME'));

    const body = document.createElement('div');
    body.className = 'panel-body';

    if (section.contentKind === 'bio') {
      return this.renderMyStoryPanel(section);
    } else if (section.contentKind === 'skills-tools') {
      return this.renderSkillsToolsPanel(section);
    } else if (section.contentKind === 'experience-education') {
      const expHeading = document.createElement('h3');
      expHeading.className = 'panel-section-heading';
      expHeading.textContent = 'Experience';

      const expList = document.createElement('ul');
      expList.className = 'panel-timeline';
      for (const job of about.workHistory) {
        const li = document.createElement('li');
        const strong = document.createElement('strong');
        strong.textContent = `${job.role} — ${job.company}`;
        const span = document.createElement('span');
        span.className = 'panel-meta-inline';
        span.textContent = job.timeline;
        li.append(strong, span);
        expList.append(li);
      }

      const eduHeading = document.createElement('h3');
      eduHeading.className = 'panel-section-heading';
      eduHeading.textContent = 'Education';

      const eduList = document.createElement('ul');
      eduList.className = 'panel-list';
      for (const item of about.education) {
        const li = document.createElement('li');
        li.textContent = item;
        if (item.startsWith('TODO:')) li.classList.add('is-todo');
        eduList.append(li);
      }

      body.append(expHeading, expList, eduHeading, eduList);
    } else if (section.contentKind === 'chapters') {
      const note = document.createElement('p');
      note.className = 'panel-copy';
      note.textContent = about.chaptersNote;
      body.append(note);

      const grid = document.createElement('div');
      grid.className = 'panel-mini-grid';
      for (const ch of about.chapters) {
        const card = document.createElement('div');
        card.className = 'panel-mini-card';
        const h3 = document.createElement('h3');
        h3.textContent = ch.title;
        const p = document.createElement('p');
        p.textContent = `Taught me: ${ch.lesson}`;
        card.append(h3, p);
        grid.append(card);
      }
      body.append(grid);
    } else if (section.contentKind === 'contact') {
      return this.renderContactPanel(section);
    }

    root.append(body);
    return root;
  }

  /** Redesigned two-column "My Story" panel (About Me). */
  private renderMyStoryPanel(section: AboutSection): HTMLElement {
    const { about } = CONTENT;
    const root = document.createElement('div');
    root.className = 'story-panel';
    root.append(this.createHeader(section.panelTitle, section.subtitle, 'ABOUT ME'));

    const layout = document.createElement('div');
    layout.className = 'story-layout';

    // --- Left Column: Framed Portrait Placeholder + Quick Facts Inventory Row ---
    const sidebar = document.createElement('aside');
    sidebar.className = 'story-sidebar';
    sidebar.setAttribute('aria-label', 'Portrait and quick facts');

    const portraitCard = document.createElement('figure');
    portraitCard.className = 'story-portrait-frame';

    const portraitBox = document.createElement('div');
    portraitBox.className = 'story-portrait-canvas';
    if (about.portrait.src) {
      const img = document.createElement('img');
      img.className = 'story-portrait-img';
      img.src = about.portrait.src;
      img.alt = about.portrait.alt;
      portraitBox.append(img);
    } else {
      const placeholder = this.createPortraitPlaceholderSvg();
      placeholder.setAttribute('aria-hidden', 'true');
      const placeholderTag = document.createElement('span');
      placeholderTag.className = 'story-portrait-tag';
      placeholderTag.textContent = 'SKANDHA';
      portraitBox.setAttribute('role', 'img');
      portraitBox.setAttribute('aria-label', about.portrait.alt);
      portraitBox.append(placeholder, placeholderTag);
    }

    const caption = document.createElement('figcaption');
    caption.className = 'story-portrait-caption';
    caption.textContent = about.portrait.caption;

    portraitCard.append(portraitBox, caption);

    const factsWrap = document.createElement('div');
    factsWrap.className = 'story-facts';

    const factsHeading = document.createElement('h3');
    factsHeading.className = 'story-section-label';
    factsHeading.textContent = 'Quick Facts';

    const inventory = document.createElement('ul');
    inventory.className = 'story-inventory';
    inventory.setAttribute('aria-label', 'Quick facts inventory');

    for (const fact of about.facts) {
      const slot = document.createElement('li');
      slot.className = 'story-inv-slot';
      slot.title = fact.label;

      const iconWrap = document.createElement('span');
      iconWrap.className = 'story-inv-icon';
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.append(this.createPixelFactIcon(fact.icon));

      const label = document.createElement('span');
      label.className = 'story-inv-label';
      label.textContent = fact.label;

      slot.append(iconWrap, label);
      inventory.append(slot);
    }

    factsWrap.append(factsHeading, inventory);
    sidebar.append(portraitCard, factsWrap);

    // --- Right Column: Hero Quote + 3 Labelled Sections ---
    const main = document.createElement('div');
    main.className = 'story-main';

    const heroQuote = document.createElement('blockquote');
    heroQuote.className = 'story-hero-quote';
    heroQuote.textContent = `“${about.heroSubcopy}”`;
    main.append(heroQuote);

    const sectionsWrap = document.createElement('div');
    sectionsWrap.className = 'story-sections';

    for (const item of about.sections) {
      const sec = document.createElement('section');
      sec.className = 'story-section';

      const label = document.createElement('h3');
      label.className = 'story-section-label';
      label.textContent = item.label;

      const p = document.createElement('p');
      p.className = 'story-copy';
      for (const seg of item.segments) {
        if (seg.strong) {
          const strong = document.createElement('strong');
          strong.className = 'story-strong';
          strong.textContent = seg.text;
          p.append(strong);
        } else {
          p.append(document.createTextNode(seg.text));
        }
      }

      sec.append(label, p);
      sectionsWrap.append(sec);
    }

    main.append(sectionsWrap);
    layout.append(sidebar, main);
    root.append(layout);

    root.append(this.createAboutFooter(section));

    return root;
  }

  /** Shared bottom progress-dots + Prev/Next navigation footer across all 5 About Me panels. */
  private createAboutFooter(
    section: AboutSection,
    options: {
      readonly extraLeft?: HTMLElement;
      readonly endCta?: HTMLElement;
    } = {},
  ): HTMLElement {
    const footer = document.createElement('footer');
    footer.className = 'story-footer';

    const leftWrap = document.createElement('div');
    leftWrap.className = 'about-footer-left';

    const dotsNav = document.createElement('nav');
    dotsNav.className = 'story-dots';
    dotsNav.setAttribute('aria-label', 'About Me sections');

    const roomSections = CONTENT.about.roomSections;
    const currentIndex = Math.max(
      0,
      roomSections.findIndex((s) => s.id === section.id),
    );

    roomSections.forEach((roomSec, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'story-dot';
      if (index === currentIndex) {
        dot.classList.add('is-active');
        dot.setAttribute('aria-current', 'step');
      }
      dot.setAttribute(
        'aria-label',
        `${index + 1} of ${roomSections.length}: ${roomSec.navLabel}`,
      );
      dot.title = `${index + 1}. ${roomSec.navLabel}`;
      dot.addEventListener('click', () => {
        if (roomSec.id === section.id) return;
        this.audio.playSelect();
        this.open({ kind: 'about', section: roomSec });
      });
      dotsNav.append(dot);
    });

    leftWrap.append(dotsNav);
    if (options.extraLeft) {
      leftWrap.append(options.extraLeft);
    }

    const footerRight = document.createElement('div');
    footerRight.className = 'story-footer-actions';

    const prevSection = roomSections[currentIndex - 1];
    if (prevSection) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'btn-secondary skills-prev-btn';
      prevBtn.textContent = `← ${prevSection.navLabel}`;
      prevBtn.addEventListener('click', () => {
        this.audio.playSelect();
        this.open({ kind: 'about', section: prevSection });
      });
      footerRight.append(prevBtn);
    }

    const escHint = document.createElement('span');
    escHint.className = 'story-esc-hint';
    const kbd = document.createElement('kbd');
    kbd.textContent = 'Esc';
    escHint.append(kbd, document.createTextNode(' to close'));
    footerRight.append(escHint);

    const nextSection = roomSections[currentIndex + 1];
    if (nextSection) {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'btn-primary story-next-btn';
      nextBtn.textContent = `Next: ${nextSection.navLabel} →`;
      nextBtn.addEventListener('click', () => {
        this.audio.playInteract();
        this.open({ kind: 'about', section: nextSection });
      });
      footerRight.append(nextBtn);
    } else if (options.endCta) {
      footerRight.append(options.endCta);
    }

    footer.append(leftWrap, footerRight);
    return footer;
  }

  private createPortraitPlaceholderSvg(): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', '96');
    svg.setAttribute('height', '96');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.classList.add('story-portrait-svg');

    const rects: readonly [number, number, number, number, string][] = [
      // Soft twilight pixel sky backdrop
      [0, 0, 16, 16, PALETTE.INK],
      [1, 2, 1, 1, PALETTE.HAIR_YELLOW],
      [13, 1, 1, 1, PALETTE.LAVENDER],
      [14, 5, 1, 1, PALETTE.WARM_CREAM],
      // Hair & beanie accent
      [5, 2, 6, 2, PALETTE.CORAL],
      [4, 4, 8, 1, PALETTE.CORAL_SHADOW],
      // Chibi head & eyes
      [5, 5, 6, 5, PALETTE.WARM_CREAM],
      [6, 7, 1, 1, PALETTE.INK],
      [9, 7, 1, 1, PALETTE.INK],
      [5, 8, 1, 1, PALETTE.CORAL_LIGHT],
      [10, 8, 1, 1, PALETTE.CORAL_LIGHT],
      // Shoulders & hoodie
      [3, 11, 10, 5, PALETTE.LAVENDER],
      [5, 11, 6, 5, PALETTE.DEEP_LAVENDER],
      [7, 11, 2, 2, PALETTE.WARM_CREAM],
    ];

    for (const [x, y, w, h, fill] of rects) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.append(r);
    }
    return svg;
  }

  private createPixelFactIcon(kind: AboutFactIcon): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('width', '28');
    svg.setAttribute('height', '28');
    svg.setAttribute('shape-rendering', 'crispEdges');

    const iconRects: Record<AboutFactIcon, readonly [number, number, number, number, string][]> = {
      // Pixel airplane
      travel: [
        [5, 1, 2, 9, PALETTE.INDIGO],
        [1, 5, 10, 2, PALETTE.INDIGO_LIGHT],
        [4, 9, 4, 2, PALETTE.INDIGO_SHADOW],
        [5, 2, 2, 2, PALETTE.WHITE],
      ],
      // Pixel red/coral car
      car: [
        [3, 3, 6, 3, PALETTE.CORAL],
        [4, 4, 4, 2, PALETTE.POND_SHIMMER],
        [1, 6, 10, 3, PALETTE.CORAL_SHADOW],
        [2, 6, 8, 2, PALETTE.CORAL],
        [2, 7, 1, 1, PALETTE.HAIR_YELLOW],
        [9, 7, 1, 1, PALETTE.HAIR_YELLOW],
        [2, 9, 2, 2, PALETTE.INK],
        [8, 9, 2, 2, PALETTE.INK],
      ],
      // Pixel paw print
      animal: [
        [2, 3, 2, 2, PALETTE.BARK],
        [5, 2, 2, 2, PALETTE.BARK],
        [8, 3, 2, 2, PALETTE.BARK],
        [3, 6, 6, 4, PALETTE.DEEP_TIMBER],
        [4, 7, 4, 2, PALETTE.BARK],
      ],
      // Pixel football / soccer ball
      football: [
        [3, 2, 6, 8, PALETTE.INK],
        [2, 3, 8, 6, PALETTE.INK],
        [3, 3, 6, 6, PALETTE.WHITE],
        [5, 5, 2, 2, PALETTE.INK],
        [3, 3, 2, 1, PALETTE.INK],
        [7, 3, 2, 1, PALETTE.INK],
        [3, 8, 2, 1, PALETTE.INK],
        [7, 8, 2, 1, PALETTE.INK],
      ],
      // Pixel burger / food
      food: [
        [2, 2, 8, 3, PALETTE.HAIR_YELLOW_DARK],
        [3, 2, 6, 2, PALETTE.HAIR_YELLOW],
        [1, 5, 10, 1, PALETTE.LUSH_GREEN],
        [2, 6, 8, 2, PALETTE.CORAL_SHADOW],
        [2, 8, 8, 2, PALETTE.WARM_WOOD],
      ],
    };

    for (const [x, y, w, h, fill] of iconRects[kind]) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.append(r);
    }
    return svg;
  }

  /** Redesigned full-screen two-column "Skills & Tools" hero panel (About Me). */
  private renderSkillsToolsPanel(section: AboutSection): HTMLElement {
    const { about } = CONTENT;
    const root = document.createElement('div');
    root.className = 'story-panel';
    root.append(this.createHeader(section.panelTitle, section.subtitle, 'ABOUT ME'));

    const layout = document.createElement('div');
    layout.className = 'skills-layout';

    // --- Left Column: Core Craft Pillars + Supercharged By (AI) ---
    const sidebar = document.createElement('aside');
    sidebar.className = 'skills-sidebar';
    sidebar.setAttribute('aria-label', 'Core design craft and AI stack');

    const craftCard = document.createElement('div');
    craftCard.className = 'skills-card';

    const craftHeading = document.createElement('h3');
    craftHeading.className = 'story-section-label';
    craftHeading.textContent = 'Core Craft';

    const pillarList = document.createElement('ul');
    pillarList.className = 'skills-pillar-list';

    for (const pillar of about.skillPillars) {
      const li = document.createElement('li');
      li.className = 'skills-pillar-item';

      const title = document.createElement('span');
      title.className = 'skills-pillar-title';
      title.textContent = pillar.title;

      const detail = document.createElement('p');
      detail.className = 'skills-pillar-detail';
      detail.textContent = pillar.detail;

      li.append(title, detail);
      pillarList.append(li);
    }

    craftCard.append(craftHeading, pillarList);

    // Supercharged By (AI tools card, mirroring Framer portfolio)
    const aiCard = document.createElement('div');
    aiCard.className = 'skills-ai-card';

    const aiHeading = document.createElement('h3');
    aiHeading.className = 'story-section-label';
    aiHeading.textContent = 'Supercharged By';

    const aiTagline = document.createElement('p');
    aiTagline.className = 'skills-ai-tagline';
    aiTagline.textContent = 'AI is my horsepower, not my driver.';

    const aiRow = document.createElement('ul');
    aiRow.className = 'skills-ai-row';
    aiRow.setAttribute('aria-label', 'AI tools');

    for (const tool of about.aiTools) {
      const slot = document.createElement('li');
      slot.className = 'story-inv-slot';

      const iconWrap = document.createElement('span');
      iconWrap.className = 'story-inv-icon';
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.append(this.createPixelToolIcon(tool.id, 24));

      const label = document.createElement('span');
      label.className = 'story-inv-label';
      label.textContent = tool.name;

      slot.append(iconWrap, label);
      aiRow.append(slot);
    }

    aiCard.append(aiHeading, aiTagline, aiRow);
    sidebar.append(craftCard, aiCard);

    // --- Right Column: Hero Quote + Fluent / Learning / Next Project Tool Groups ---
    const main = document.createElement('div');
    main.className = 'skills-main';

    const heroQuote = document.createElement('blockquote');
    heroQuote.className = 'story-hero-quote';
    heroQuote.textContent = `“${section.subtitle}”`;
    main.append(heroQuote);

    const groupsWrap = document.createElement('div');
    groupsWrap.className = 'skills-groups';

    for (const group of about.toolGroups) {
      const groupSec = document.createElement('section');
      groupSec.className = 'skills-group';

      const groupLabel = document.createElement('h3');
      groupLabel.className = 'story-section-label';
      groupLabel.textContent = group.label;

      const grid = document.createElement('ul');
      grid.className = 'skills-tool-grid';

      for (const tool of group.items) {
        const li = document.createElement('li');
        li.className = 'skills-tool-slot';

        const iconWrap = document.createElement('span');
        iconWrap.className = 'skills-tool-icon';
        iconWrap.setAttribute('aria-hidden', 'true');
        iconWrap.append(this.createPixelToolIcon(tool.id, 22));

        const textWrap = document.createElement('span');
        textWrap.className = 'skills-tool-text';

        const name = document.createElement('span');
        name.className = 'skills-tool-name';
        name.textContent = tool.name;
        textWrap.append(name);

        if (tool.note) {
          const note = document.createElement('span');
          note.className = 'skills-tool-note';
          note.textContent = tool.note;
          textWrap.append(note);
        }

        li.append(iconWrap, textWrap);
        grid.append(li);
      }

      groupSec.append(groupLabel, grid);
      groupsWrap.append(groupSec);
    }

    main.append(groupsWrap);
    layout.append(sidebar, main);
    root.append(layout);

    root.append(this.createAboutFooter(section));

    return root;
  }

  private createPixelToolIcon(kind: ToolIconId, size: number): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('shape-rendering', 'crispEdges');

    const iconRects: Record<ToolIconId, readonly [number, number, number, number, string][]> = {
      // Figma classic 5-dot mark
      figma: [
        [3, 1, 3, 3, PALETTE.CORAL],
        [6, 1, 3, 3, PALETTE.CORAL_LIGHT],
        [3, 4, 3, 3, PALETTE.INDIGO],
        [6, 4, 3, 3, PALETTE.POND_SHIMMER],
        [3, 7, 3, 3, PALETTE.MINT],
      ],
      // Adobe Illustrator (Ai badge)
      illustrator: [
        [1, 1, 10, 10, PALETTE.DEEP_TIMBER],
        [3, 3, 3, 6, PALETTE.HAIR_YELLOW],
        [4, 4, 1, 2, PALETTE.DEEP_TIMBER],
        [4, 7, 1, 2, PALETTE.DEEP_TIMBER],
        [8, 3, 1, 1, PALETTE.HAIR_YELLOW],
        [8, 5, 1, 4, PALETTE.HAIR_YELLOW],
      ],
      // Framer lightning F mark
      framer: [
        [2, 1, 8, 3, PALETTE.INK],
        [2, 4, 4, 3, PALETTE.INK],
        [6, 4, 4, 3, PALETTE.DARK_STONE],
        [2, 7, 4, 2, PALETTE.INK],
        [4, 9, 2, 2, PALETTE.INK],
      ],
      // Shopify green shopping bag
      shopify: [
        [4, 1, 4, 2, PALETTE.DEEP_SAGE],
        [5, 2, 2, 1, PALETTE.WARM_CREAM],
        [2, 3, 8, 8, PALETTE.LUSH_GREEN],
        [7, 3, 3, 8, PALETTE.DEEP_SAGE],
        [4, 5, 3, 1, PALETTE.WHITE],
        [4, 6, 1, 2, PALETTE.WHITE],
        [5, 7, 2, 1, PALETTE.WHITE],
        [6, 8, 1, 1, PALETTE.WHITE],
        [4, 9, 3, 1, PALETTE.WHITE],
      ],
      // AI-assisted development: crisp code terminal + golden AI spark
      'ai-dev': [
        [1, 1, 10, 10, PALETTE.INK],
        [2, 2, 8, 8, PALETTE.INDIGO_SHADOW],
        // Pixel prompt chevron >_
        [3, 4, 1, 1, PALETTE.MINT_LIGHT],
        [4, 5, 1, 1, PALETTE.MINT_LIGHT],
        [3, 6, 1, 1, PALETTE.MINT_LIGHT],
        [5, 7, 3, 1, PALETTE.WHITE],
        // Golden AI sparkle top-right
        [8, 3, 1, 3, PALETTE.HAIR_YELLOW],
        [7, 4, 3, 1, PALETTE.HAIR_YELLOW],
      ],
      // Adobe Photoshop (Ps badge)
      photoshop: [
        [1, 1, 10, 10, PALETTE.INDIGO_SHADOW],
        [3, 3, 3, 6, PALETTE.POND_SHIMMER],
        [4, 4, 1, 2, PALETTE.INDIGO_SHADOW],
        [4, 7, 2, 2, PALETTE.INDIGO_SHADOW],
        [7, 5, 2, 1, PALETTE.POND_SHIMMER],
        [7, 6, 1, 1, PALETTE.POND_SHIMMER],
        [8, 7, 1, 1, PALETTE.POND_SHIMMER],
        [7, 8, 2, 1, PALETTE.POND_SHIMMER],
      ],
      // Rhino 3D wireframe prism
      rhino: [
        [4, 1, 4, 2, PALETTE.INK],
        [2, 3, 8, 2, PALETTE.DARK_STONE],
        [2, 5, 4, 5, PALETTE.MID_STONE],
        [6, 5, 4, 5, PALETTE.DARK_STONE],
        [4, 3, 4, 2, PALETTE.LIGHT_STONE],
        [5, 5, 2, 5, PALETTE.INK],
      ],
      // Rive stylized R mark
      rive: [
        [2, 2, 7, 2, PALETTE.INK],
        [7, 4, 2, 2, PALETTE.INK],
        [3, 5, 5, 2, PALETTE.INK],
        [6, 7, 2, 2, PALETTE.INK],
        [8, 9, 2, 2, PALETTE.INK],
      ],
      // ChatGPT geometric mint knot
      chatgpt: [
        [4, 1, 4, 2, PALETTE.MINT_SHADOW],
        [2, 3, 2, 6, PALETTE.MINT],
        [8, 3, 2, 6, PALETTE.MINT],
        [4, 9, 4, 2, PALETTE.MINT_SHADOW],
        [4, 4, 4, 4, PALETTE.MINT_LIGHT],
        [5, 5, 2, 2, PALETTE.WARM_CREAM],
      ],
      // Claude coral starburst
      claude: [
        [5, 1, 2, 10, PALETTE.CORAL],
        [1, 5, 10, 2, PALETTE.CORAL],
        [2, 2, 2, 2, PALETTE.CORAL_SHADOW],
        [8, 2, 2, 2, PALETTE.CORAL_SHADOW],
        [2, 8, 2, 2, PALETTE.CORAL_SHADOW],
        [8, 8, 2, 2, PALETTE.CORAL_SHADOW],
        [5, 5, 2, 2, PALETTE.WARM_CREAM],
      ],
      // Antigravity multicolor rising A / delta arch mark
      antigravity: [
        // Peak (indigo/blue)
        [5, 1, 2, 2, PALETTE.INDIGO],
        [4, 2, 4, 2, PALETTE.INDIGO_LIGHT],
        // Left ascending leg (blue -> mint)
        [3, 4, 2, 3, PALETTE.POND_SHIMMER],
        [2, 6, 2, 3, PALETTE.MINT],
        [1, 8, 2, 3, PALETTE.MINT_LIGHT],
        // Right ascending leg (coral -> hair-yellow)
        [7, 4, 2, 3, PALETTE.CORAL],
        [8, 6, 2, 3, PALETTE.HAIR_YELLOW],
        [9, 8, 2, 3, PALETTE.HAIR_YELLOW_DARK],
        // Floating inner orbit highlight
        [5, 5, 2, 2, PALETTE.WHITE],
      ],
    };

    for (const [x, y, w, h, fill] of iconRects[kind]) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.append(r);
    }
    return svg;
  }

  /**
   * Full-screen "Work Experience" Quest Board panel:
   * - Left: Parchment detail box with selected company name, role/dates, and bullet points from resume
   * - Right: Pixel-art wooden corkboard titled "Work experience" with 4 interconnected square company nodes
   * - Top bar: Read counter + Résumé view toggle + Esc close
   */
  private renderQuestLogPanel(section: AboutSection): {
    element: HTMLElement;
    onKey: (event: KeyboardEvent) => void;
  } {
    const quests = CONTENT.quests;
    let activeIndex = 0;
    let isResumeView = false;

    if (quests[0]) {
      this.readQuestIds.add(quests[0].id);
    }

    const root = document.createElement('div');
    root.className = 'story-panel quest-panel';

    // Header with visited counter + Résumé view toggle + Esc close
    const header = document.createElement('div');
    header.className = 'panel-header quest-header';

    const headerLeft = document.createElement('div');
    const badgeEl = document.createElement('span');
    badgeEl.className = 'panel-badge';
    badgeEl.textContent = 'ABOUT ME';

    const title = document.createElement('h2');
    title.id = 'panel-title';
    title.className = 'panel-title';
    title.textContent = section.panelTitle;

    const sub = document.createElement('p');
    sub.className = 'panel-subtitle';
    sub.textContent = section.subtitle;

    headerLeft.append(badgeEl, title, sub);

    const headerRight = document.createElement('div');
    headerRight.className = 'quest-header-controls';

    const readCounter = document.createElement('span');
    readCounter.className = 'quest-read-counter';
    readCounter.setAttribute('aria-live', 'polite');

    const resumeToggle = document.createElement('button');
    resumeToggle.type = 'button';
    resumeToggle.className = 'btn-secondary quest-resume-toggle';
    resumeToggle.setAttribute('aria-pressed', 'false');
    resumeToggle.textContent = 'Résumé view';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'panel-close';
    closeBtn.textContent = 'Esc ✕';
    closeBtn.setAttribute('aria-label', 'Close panel');
    closeBtn.addEventListener('click', () => this.close());

    headerRight.append(readCounter, resumeToggle, closeBtn);
    header.append(headerLeft, headerRight);
    root.append(header);

    // --- Main Two-Column Quest Board Stage (Left: Detail Box, Right: Corkboard Map) ---
    const boardStage = document.createElement('div');
    boardStage.className = 'qboard-stage';

    const detailBox = document.createElement('section');
    detailBox.className = 'qboard-detail';
    detailBox.setAttribute('aria-label', 'Selected company experience');

    const boardFrame = document.createElement('div');
    boardFrame.className = 'qboard-frame';
    boardFrame.setAttribute('aria-label', 'Work experience quest board');

    // Decorative pixel compass emblem at top-center + warm pixel lantern at top-left
    const compassWrap = document.createElement('span');
    compassWrap.className = 'qboard-compass';
    compassWrap.setAttribute('aria-hidden', 'true');
    compassWrap.append(this.createPixelCompassSvg());

    const lanternWrap = document.createElement('span');
    lanternWrap.className = 'qboard-lantern';
    lanternWrap.setAttribute('aria-hidden', 'true');
    lanternWrap.append(this.createPixelLanternSvg());

    const cork = document.createElement('div');
    cork.className = 'qboard-cork';

    const boardHeadingWrap = document.createElement('div');
    boardHeadingWrap.className = 'qboard-heading-wrap';

    const boardHeading = document.createElement('h3');
    boardHeading.className = 'qboard-heading';
    boardHeading.textContent = 'Work experience';

    boardHeadingWrap.append(boardHeading);

    // Pixel sticky note pinned with a small nail in the top-right corner of the corkboard
    const stickyNote = document.createElement('aside');
    stickyNote.className = 'qboard-sticky';
    stickyNote.setAttribute('aria-label', 'Tip');

    const stickyNail = document.createElement('span');
    stickyNail.className = 'qboard-sticky-nail';
    stickyNail.setAttribute('aria-hidden', 'true');

    const stickyText = document.createElement('span');
    stickyText.className = 'qboard-sticky-text';
    stickyText.textContent = 'Click on each company to learn more';

    const stickyFold = document.createElement('span');
    stickyFold.className = 'qboard-sticky-fold';
    stickyFold.setAttribute('aria-hidden', 'true');

    stickyNote.append(stickyNail, stickyText, stickyFold);

    // Interconnected 4-node zigzag map container
    const mapArea = document.createElement('div');
    mapArea.className = 'qboard-map';

    // Crisp connecting path lines between the 4 squares (desktop zigzag)
    const ns = 'http://www.w3.org/2000/svg';
    const trailSvg = document.createElementNS(ns, 'svg');
    trailSvg.setAttribute('class', 'qboard-trail');
    trailSvg.setAttribute('viewBox', '0 0 100 100');
    trailSvg.setAttribute('preserveAspectRatio', 'none');
    trailSvg.setAttribute('aria-hidden', 'true');

    const shadowLine = document.createElementNS(ns, 'polyline');
    shadowLine.setAttribute('points', '13,34 38,70 63,34 88,70');
    shadowLine.setAttribute('fill', 'none');
    shadowLine.setAttribute('stroke', PALETTE.INK);
    shadowLine.setAttribute('stroke-width', '2.6');
    shadowLine.setAttribute('vector-effect', 'non-scaling-stroke');

    const mainLine = document.createElementNS(ns, 'polyline');
    mainLine.setAttribute('points', '13,34 38,70 63,34 88,70');
    mainLine.setAttribute('fill', 'none');
    mainLine.setAttribute('stroke', PALETTE.WARM_CREAM);
    mainLine.setAttribute('stroke-width', '1.6');
    mainLine.setAttribute('stroke-dasharray', '6 4');
    mainLine.setAttribute('vector-effect', 'non-scaling-stroke');

    trailSvg.append(shadowLine, mainLine);

    const nodesGrid = document.createElement('ul');
    nodesGrid.className = 'qboard-nodes';
    nodesGrid.setAttribute('aria-label', 'Companies worked at');

    mapArea.append(trailSvg, nodesGrid);
    cork.append(boardHeadingWrap, stickyNote, mapArea);
    boardFrame.append(compassWrap, lanternWrap, cork);
    boardStage.append(detailBox, boardFrame);

    // --- Plain Résumé View ---
    const resumeView = document.createElement('div');
    resumeView.className = 'quest-resume-view';
    resumeView.hidden = true;

    const renderResumeList = (): void => {
      resumeView.replaceChildren();
      const ul = document.createElement('ul');
      ul.className = 'quest-resume-list';

      // Display newest-first in Résumé view
      for (const q of [...quests].reverse()) {
        const li = document.createElement('li');
        li.className = 'quest-resume-row';

        const top = document.createElement('div');
        top.className = 'quest-resume-top';

        const roleOrg = document.createElement('div');
        roleOrg.className = 'quest-resume-role-org';
        const roleStrong = document.createElement('strong');
        roleStrong.textContent = q.role;
        const orgSpan = document.createElement('span');
        orgSpan.textContent = q.domain
          ? ` · ${q.organisation} · ${q.domain}`
          : ` · ${q.organisation}`;
        roleOrg.append(roleStrong, orgSpan);

        const meta = document.createElement('div');
        meta.className = 'quest-resume-meta';
        const dates = document.createElement('span');
        dates.className = 'quest-dates';
        dates.textContent = q.dates;
        const statusTag = this.createQuestStatusTag(q.status);
        meta.append(dates, statusTag);

        top.append(roleOrg, meta);

        const bullets = document.createElement('ul');
        bullets.className = 'qboard-bullets qboard-bullets--compact';
        for (const point of q.highlights) {
          const item = document.createElement('li');
          item.textContent = point;
          bullets.append(item);
        }

        li.append(top, bullets);

        if (q.caseStudyUrl) {
          const csBtn = document.createElement('button');
          csBtn.type = 'button';
          csBtn.className = 'btn-secondary quest-resume-link';
          csBtn.textContent = 'View case study ↗';
          csBtn.addEventListener('click', () => {
            this.audio.playInteract();
            openUrlPip({
              title: `${q.organisation} — Case Study`,
              url: q.caseStudyUrl!,
              badge: 'CASE STUDY',
            });
          });
          li.append(csBtn);
        }

        ul.append(li);
      }

      resumeView.append(ul);
    };

    const nodeButtons: HTMLButtonElement[] = [];

    const updateReadCounter = (): void => {
      const readCount = quests.filter((q) => this.readQuestIds.has(q.id)).length;
      readCounter.textContent = `${readCount}/${quests.length} visited`;
    };

    const renderDetailBox = (quest: QuestEntry): void => {
      detailBox.replaceChildren();

      const topBar = document.createElement('div');
      topBar.className = 'qboard-detail-top';

      const logoBadge = document.createElement('span');
      logoBadge.className = 'qboard-detail-logo';
      logoBadge.setAttribute('aria-hidden', 'true');
      logoBadge.append(this.createCompanyLogoEl(quest, 44));

      const statusStamp = document.createElement('span');
      statusStamp.className =
        quest.status === 'completed'
          ? 'quest-stamp quest-stamp--completed'
          : 'quest-stamp quest-stamp--progress';
      statusStamp.textContent = quest.status === 'completed' ? 'COMPLETED' : 'IN PROGRESS';

      topBar.append(logoBadge, statusStamp);

      const nameEl = document.createElement('h3');
      nameEl.className = 'qboard-detail-company';
      nameEl.textContent = quest.organisation;

      const roleLine = document.createElement('p');
      roleLine.className = 'qboard-detail-role';
      roleLine.textContent = quest.domain
        ? `${quest.role} · ${quest.domain}`
        : quest.role;

      const dateLine = document.createElement('p');
      dateLine.className = 'qboard-detail-dates';
      dateLine.textContent = quest.dates;

      const divider = document.createElement('div');
      divider.className = 'qboard-detail-divider';

      const listHeading = document.createElement('h4');
      listHeading.className = 'story-section-label';
      listHeading.textContent = 'What I did';

      const bullets = document.createElement('ul');
      bullets.className = 'qboard-bullets';
      for (const point of quest.highlights) {
        const li = document.createElement('li');
        li.textContent = point;
        bullets.append(li);
      }

      detailBox.append(topBar, nameEl, roleLine, dateLine, divider, listHeading, bullets);

      if (quest.caseStudyUrl) {
        const actions = document.createElement('div');
        actions.className = 'qboard-detail-actions';

        const csBtn = document.createElement('button');
        csBtn.type = 'button';
        csBtn.className = 'btn-primary quest-casestudy-btn';
        csBtn.textContent = 'View case study ↗';
        csBtn.addEventListener('click', () => {
          this.audio.playInteract();
          openUrlPip({
            title: `${quest.organisation} — Case Study`,
            url: quest.caseStudyUrl!,
            badge: 'CASE STUDY',
          });
        });

        actions.append(csBtn);
        detailBox.append(actions);
      }
    };

    const pinColors = [PALETTE.CORAL, PALETTE.INDIGO_LIGHT, PALETTE.HAIR_YELLOW, PALETTE.MINT];

    const renderNodes = (): void => {
      nodesGrid.replaceChildren();
      nodeButtons.length = 0;

      quests.forEach((quest, idx) => {
        const li = document.createElement('li');
        li.className = `qboard-node-item qboard-node-item--${idx % 2 === 0 ? 'high' : 'low'}`;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'qboard-node';
        const isActive = idx === activeIndex;
        const isRead = this.readQuestIds.has(quest.id);
        if (isActive) {
          btn.classList.add('is-active');
          btn.setAttribute('aria-current', 'true');
        }
        btn.setAttribute(
          'aria-label',
          `${quest.organisation}, ${quest.role}, ${quest.dates}`,
        );

        // Pixel push-pin at top center of the square
        const pin = document.createElement('span');
        pin.className = 'qboard-pin';
        pin.style.background = pinColors[idx % pinColors.length];
        pin.setAttribute('aria-hidden', 'true');

        // Visited tick at top-right corner once inspected
        if (isRead) {
          const tick = document.createElement('span');
          tick.className = 'qboard-node-tick';
          tick.setAttribute('aria-label', 'Visited');
          tick.textContent = '✓';
          btn.append(tick);
        }

        // Square company logo tile
        const square = document.createElement('span');
        square.className = 'qboard-square';
        square.setAttribute('aria-hidden', 'true');
        square.append(this.createCompanyLogoEl(quest, 60));

        // Company name & dates right below the square
        const metaWrap = document.createElement('span');
        metaWrap.className = 'qboard-node-meta';

        const companyName = document.createElement('span');
        companyName.className = 'qboard-node-name';
        companyName.textContent = quest.organisation;

        const datesEl = document.createElement('span');
        datesEl.className = 'qboard-node-dates';
        datesEl.textContent = quest.dates;

        metaWrap.append(companyName, datesEl);
        btn.append(pin, square, metaWrap);

        btn.addEventListener('click', () => {
          selectQuest(idx);
        });

        li.append(btn);
        nodesGrid.append(li);
        nodeButtons.push(btn);
      });
    };

    const selectQuest = (idx: number): void => {
      if (quests.length === 0) return;
      activeIndex = (idx + quests.length) % quests.length;
      const selected = quests[activeIndex];
      this.readQuestIds.add(selected.id);
      this.audio.playSelect();
      updateReadCounter();
      renderNodes();
      renderDetailBox(selected);
    };

    resumeToggle.addEventListener('click', () => {
      isResumeView = !isResumeView;
      resumeToggle.setAttribute('aria-pressed', String(isResumeView));
      resumeToggle.classList.toggle('is-active', isResumeView);
      resumeToggle.textContent = isResumeView ? 'Quest board' : 'Résumé view';
      boardStage.hidden = isResumeView;
      resumeView.hidden = !isResumeView;
      if (isResumeView) {
        for (const q of quests) {
          this.readQuestIds.add(q.id);
        }
        updateReadCounter();
        renderResumeList();
      } else {
        renderNodes();
      }
      this.audio.playSelect();
    });

    updateReadCounter();
    renderNodes();
    if (quests[0]) {
      renderDetailBox(quests[0]);
    }

    root.append(boardStage, resumeView);

    root.append(this.createAboutFooter(section));

    return {
      element: root,
      onKey: (event: KeyboardEvent) => {
        if (isResumeView || quests.length <= 1) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          event.preventDefault();
          selectQuest(activeIndex + 1);
          nodeButtons[activeIndex]?.focus();
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          event.preventDefault();
          selectQuest(activeIndex - 1);
          nodeButtons[activeIndex]?.focus();
        }
      },
    };
  }

  private createCompanyLogoEl(quest: QuestEntry, size: number): HTMLElement | SVGSVGElement {
    if (quest.logoSrc) {
      const img = document.createElement('img');
      img.className = 'qboard-logo-img';
      img.src = quest.logoSrc;
      img.alt = `${quest.organisation} logo`;
      img.width = size;
      img.height = size;
      img.decoding = 'async';
      return img;
    }
    return this.createCompanyLogoSvg(quest.logo, size);
  }

  private createCompanyLogoSvg(logo: QuestLogoId, size: number): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('shape-rendering', 'crispEdges');

    const rectsByLogo: Record<
      QuestLogoId,
      readonly [number, number, number, number, string][]
    > = {
      // Beartown: cozy pixel bear emblem (merchandise brand)
      beartown: [
        [2, 2, 4, 4, PALETTE.DEEP_TIMBER],
        [10, 2, 4, 4, PALETTE.DEEP_TIMBER],
        [3, 3, 2, 2, PALETTE.WARM_WOOD],
        [11, 3, 2, 2, PALETTE.WARM_WOOD],
        [3, 4, 10, 10, PALETTE.BARK],
        [4, 3, 8, 1, PALETTE.BARK],
        [4, 13, 8, 1, PALETTE.DEEP_TIMBER],
        [5, 8, 6, 4, PALETTE.WARM_CREAM],
        [5, 6, 2, 2, PALETTE.INK],
        [9, 6, 2, 2, PALETTE.INK],
        [7, 9, 2, 1, PALETTE.INK],
        [6, 11, 4, 1, PALETTE.DEEP_TIMBER],
      ],
      // ThetaZero: crisp geometric pixel Theta + 0 mark
      thetazero: [
        [1, 1, 14, 14, PALETTE.INDIGO_SHADOW],
        [2, 2, 12, 12, PALETTE.INDIGO],
        // Pixel Theta (left)
        [3, 4, 4, 1, PALETTE.WHITE],
        [3, 11, 4, 1, PALETTE.WHITE],
        [3, 5, 1, 6, PALETTE.WHITE],
        [6, 5, 1, 6, PALETTE.WHITE],
        [4, 7, 2, 2, PALETTE.MINT_LIGHT],
        // Pixel Zero (right)
        [9, 4, 4, 1, PALETTE.HAIR_YELLOW],
        [9, 11, 4, 1, PALETTE.HAIR_YELLOW],
        [9, 5, 1, 6, PALETTE.HAIR_YELLOW],
        [12, 5, 1, 6, PALETTE.HAIR_YELLOW],
        [10, 7, 2, 2, PALETTE.INDIGO_LIGHT],
      ],
      // Handmade Tales: artisan craft heart & golden thread mark
      'handmade-tales': [
        [1, 1, 14, 14, PALETTE.WARM_CREAM],
        [2, 2, 12, 12, PALETTE.SAND],
        // Warm coral craft heart
        [4, 4, 3, 2, PALETTE.CORAL],
        [9, 4, 3, 2, PALETTE.CORAL],
        [3, 5, 10, 3, PALETTE.CORAL],
        [4, 8, 8, 2, PALETTE.CORAL],
        [6, 10, 4, 2, PALETTE.CORAL_SHADOW],
        [7, 12, 2, 1, PALETTE.CORAL_SHADOW],
        // Golden stitch sparkle
        [5, 6, 2, 1, PALETTE.WARM_CREAM],
        [9, 6, 2, 1, PALETTE.HAIR_YELLOW],
        [7, 8, 2, 1, PALETTE.HAIR_YELLOW],
      ],
      // Mastered: online learning crown / bold M crest
      mastered: [
        [1, 1, 14, 14, PALETTE.INK],
        [2, 2, 12, 12, PALETTE.PINE_SHADOW],
        // Bold golden-mint M crest
        [3, 4, 2, 8, PALETTE.HAIR_YELLOW],
        [11, 4, 2, 8, PALETTE.HAIR_YELLOW],
        [5, 5, 2, 3, PALETTE.WARM_CREAM],
        [9, 5, 2, 3, PALETTE.WARM_CREAM],
        [7, 7, 2, 3, PALETTE.MINT_LIGHT],
        // Top learning spark
        [7, 3, 2, 2, PALETTE.MINT_LIGHT],
      ],
    };

    for (const [x, y, w, h, fill] of rectsByLogo[logo]) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.append(r);
    }
    return svg;
  }

  private createPixelCompassSvg(): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('width', '28');
    svg.setAttribute('height', '28');
    svg.setAttribute('shape-rendering', 'crispEdges');

    const rects: readonly [number, number, number, number, string][] = [
      [3, 0, 6, 12, PALETTE.INK],
      [0, 3, 12, 6, PALETTE.INK],
      [2, 1, 8, 10, PALETTE.INK],
      [1, 2, 10, 8, PALETTE.INK],
      [3, 1, 6, 10, PALETTE.HAIR_YELLOW_DARK],
      [1, 3, 10, 6, PALETTE.HAIR_YELLOW_DARK],
      [3, 2, 6, 8, PALETTE.WARM_CREAM],
      [2, 3, 8, 6, PALETTE.WARM_CREAM],
      [5, 2, 2, 4, PALETTE.CORAL],
      [5, 6, 2, 4, PALETTE.DEEP_TIMBER],
      [3, 5, 6, 2, PALETTE.WARM_WOOD],
      [5, 5, 2, 2, PALETTE.HAIR_YELLOW],
    ];

    for (const [x, y, w, h, fill] of rects) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.append(r);
    }
    return svg;
  }

  private createPixelLanternSvg(): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 12 16');
    svg.setAttribute('width', '24');
    svg.setAttribute('height', '32');
    svg.setAttribute('shape-rendering', 'crispEdges');

    const rects: readonly [number, number, number, number, string][] = [
      [4, 0, 4, 2, PALETTE.INK],
      [5, 1, 2, 1, PALETTE.WARM_WOOD],
      [2, 2, 8, 2, PALETTE.INK],
      [3, 3, 6, 1, PALETTE.DEEP_TIMBER],
      [2, 4, 8, 8, PALETTE.INK],
      [3, 5, 6, 6, PALETTE.HAIR_YELLOW],
      [4, 6, 4, 4, PALETTE.WARM_CREAM],
      [5, 7, 2, 2, PALETTE.WHITE],
      [2, 12, 8, 3, PALETTE.INK],
      [3, 13, 6, 1, PALETTE.DEEP_TIMBER],
      [4, 15, 4, 1, PALETTE.INK],
    ];

    for (const [x, y, w, h, fill] of rects) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.append(r);
    }
    return svg;
  }

  private createQuestStatusTag(status: QuestEntry['status']): HTMLElement {
    const tag = document.createElement('span');
    tag.className =
      status === 'completed'
        ? 'quest-status quest-status--completed'
        : 'quest-status quest-status--progress';
    tag.textContent = status === 'completed' ? 'Completed' : 'In progress';
    return tag;
  }

  /** Redesigned "Say hello" Contact & Links full-screen two-column postcard spread. */
  private renderContactPanel(section: AboutSection): HTMLElement {
    const { contact } = CONTENT.about;
    const root = document.createElement('div');
    root.className = 'contact-panel';

    // --- Header: "Say hello" + green pixel status light + "Open to: ..." ---
    const header = document.createElement('div');
    header.className = 'panel-header contact-header';

    const left = document.createElement('div');
    const badgeEl = document.createElement('span');
    badgeEl.className = 'panel-badge';
    badgeEl.textContent = 'ABOUT ME';

    const title = document.createElement('h2');
    title.id = 'panel-title';
    title.className = 'panel-title contact-title';
    title.textContent = 'Say hello';

    const availLine = document.createElement('p');
    availLine.className = 'contact-availability';

    const statusLight = document.createElement('span');
    statusLight.className = 'contact-status-light';
    statusLight.setAttribute('aria-hidden', 'true');

    const openPrefix = document.createElement('strong');
    openPrefix.textContent = 'Open to: ';

    const openList = document.createElement('span');
    openList.textContent = contact.openTo.join(' · ');

    availLine.append(statusLight, openPrefix, openList);
    left.append(badgeEl, title, availLine);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'panel-close';
    closeBtn.textContent = 'Esc ✕';
    closeBtn.setAttribute('aria-label', 'Close panel');
    closeBtn.addEventListener('click', () => this.close());

    header.append(left, closeBtn);
    root.append(header);

    // --- Two-Column Full-Screen Spread (Left: Village Postcard, Right: Direct Actions) ---
    const layout = document.createElement('div');
    layout.className = 'contact-layout';

    // Left Column: Pixel-Art Village Postcard (artistic visual anchor + scannable open-to chips)
    const postcard = document.createElement('aside');
    postcard.className = 'contact-postcard';
    postcard.setAttribute('aria-label', 'Availability and location');

    const airmailTrim = document.createElement('div');
    airmailTrim.className = 'contact-airmail-trim';
    airmailTrim.setAttribute('aria-hidden', 'true');

    const artFrame = document.createElement('div');
    artFrame.className = 'contact-art-frame';
    artFrame.setAttribute('aria-hidden', 'true');
    artFrame.append(this.createVillageMailboxSvg());

    const postcardMeta = document.createElement('div');
    postcardMeta.className = 'contact-postcard-meta';

    const openLabel = document.createElement('span');
    openLabel.className = 'story-section-label';
    openLabel.textContent = 'Available For';

    const chips = document.createElement('ul');
    chips.className = 'contact-chips';
    for (const item of contact.openTo) {
      const li = document.createElement('li');
      li.className = 'contact-chip';
      li.textContent = item;
      chips.append(li);
    }

    postcardMeta.append(openLabel, chips);

    if (contact.replyTime) {
      const replyLine = document.createElement('p');
      replyLine.className = 'contact-reply-time';
      const clockIcon = this.createContactPixelIcon('clock');
      clockIcon.setAttribute('aria-hidden', 'true');
      replyLine.append(clockIcon, document.createTextNode(`${contact.replyTime} · Chennai, IN`));
      postcardMeta.append(replyLine);
    }

    postcard.append(airmailTrim, artFrame, postcardMeta);

    // Right Column: Editorial Headline, Invitation, Primary Email + Copy, Secondary Links
    const main = document.createElement('div');
    main.className = 'contact-main';

    const introBlock = document.createElement('div');
    introBlock.className = 'contact-intro-block';

    const heroLine = document.createElement('h3');
    heroLine.className = 'contact-hero-line';
    heroLine.textContent = 'Drop a note in the mailbox.';

    const invitation = document.createElement('p');
    invitation.className = 'contact-invitation';
    invitation.textContent = contact.invitation;

    introBlock.append(heroLine, invitation);
    main.append(introBlock);

    // Primary row: Large mailto email button + Copy button with aria-live confirmation
    const primaryGroup = document.createElement('div');
    primaryGroup.className = 'contact-action-group';

    const emailLabelHeading = document.createElement('span');
    emailLabelHeading.className = 'story-section-label';
    emailLabelHeading.textContent = 'Direct Email';

    const primaryRow = document.createElement('div');
    primaryRow.className = 'contact-primary-row';

    const emailLink = document.createElement('a');
    emailLink.className = 'btn-primary contact-email-btn';
    emailLink.href = `mailto:${contact.email}`;
    const mailIcon = this.createContactPixelIcon('mail');
    mailIcon.setAttribute('aria-hidden', 'true');
    const emailLabel = document.createElement('span');
    emailLabel.className = 'contact-email-addr';
    emailLabel.textContent = contact.email;
    emailLink.append(mailIcon, emailLabel);

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-secondary contact-copy-btn';
    const copyIcon = this.createContactPixelIcon('copy');
    copyIcon.setAttribute('aria-hidden', 'true');
    const copyText = document.createElement('span');
    copyText.textContent = 'Copy';
    copyBtn.append(copyIcon, copyText);

    const liveStatus = document.createElement('span');
    liveStatus.className = 'sr-only';
    liveStatus.setAttribute('role', 'status');
    liveStatus.setAttribute('aria-live', 'polite');

    let copyResetTimer: number | null = null;
    copyBtn.addEventListener('click', () => {
      const markCopied = (): void => {
        this.audio.playSelect();
        copyBtn.classList.add('is-copied');
        copyText.textContent = 'Copied!';
        liveStatus.textContent = `Copied ${contact.email} to clipboard`;
        if (copyResetTimer !== null) window.clearTimeout(copyResetTimer);
        copyResetTimer = window.setTimeout(() => {
          copyBtn.classList.remove('is-copied');
          copyText.textContent = 'Copy';
          liveStatus.textContent = '';
          copyResetTimer = null;
        }, 2200);
      };

      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(contact.email).then(markCopied).catch(() => {
          this.fallbackCopyText(contact.email);
          markCopied();
        });
      } else {
        this.fallbackCopyText(contact.email);
        markCopied();
      }
    });

    primaryRow.append(emailLink, copyBtn, liveStatus);
    primaryGroup.append(emailLabelHeading, primaryRow);
    main.append(primaryGroup);

    // Secondary row: Equal-width buttons (LinkedIn, Behance/Dribbble, Résumé PDF)
    const secondaryItems: {
      readonly icon: 'linkedin' | 'behance' | 'resume';
      readonly label: string;
      readonly hint: string;
      readonly href: string;
      readonly download?: string;
    }[] = [];

    if (contact.linkedin && contact.linkedin.trim().length > 0) {
      secondaryItems.push({
        icon: 'linkedin',
        label: 'LinkedIn',
        hint: '↗',
        href: contact.linkedin,
      });
    }
    if (contact.behance && contact.behance.trim().length > 0) {
      secondaryItems.push({
        icon: 'behance',
        label: 'Behance',
        hint: '↗',
        href: contact.behance,
      });
    }
    if (contact.resumeUrl && contact.resumeUrl.trim().length > 0) {
      secondaryItems.push({
        icon: 'resume',
        label: 'Résumé (PDF)',
        hint: '↓',
        href: contact.resumeUrl,
        download: 'Skandha-Guhan-Resume.pdf',
      });
    }

    if (secondaryItems.length > 0) {
      const secondaryGroup = document.createElement('div');
      secondaryGroup.className = 'contact-action-group';

      const linksHeading = document.createElement('span');
      linksHeading.className = 'story-section-label';
      linksHeading.textContent = 'Links & Résumé';

      const secondaryRow = document.createElement('div');
      secondaryRow.className = 'contact-secondary-row';

      for (const item of secondaryItems) {
        const link = document.createElement('a');
        link.className = 'btn-secondary contact-sec-btn';
        link.href = item.href;
        if (item.download) {
          link.download = item.download;
        }
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        const icon = this.createContactPixelIcon(item.icon);
        icon.setAttribute('aria-hidden', 'true');
        const span = document.createElement('span');
        span.textContent = item.label;
        const hintEl = document.createElement('span');
        hintEl.className = 'contact-sec-hint';
        hintEl.setAttribute('aria-hidden', 'true');
        hintEl.textContent = item.hint;
        link.append(icon, span, hintEl);
        secondaryRow.append(link);
      }

      secondaryGroup.append(linksHeading, secondaryRow);
      main.append(secondaryGroup);
    }

    layout.append(postcard, main);
    root.append(layout);

    // --- Footer: 5 Progress Dots + "Houses visited x/3" + ← Chest + Next: My Work → (or thank-you at 3/3) ---
    const visitedCount = Math.min(3, Math.max(0, this.hostHooks.getVisitedHousesCount?.() ?? 0));
    const visitedBadge = document.createElement('span');
    visitedBadge.className = 'contact-visited-pill';
    visitedBadge.textContent = `Houses visited ${visitedCount}/3`;

    let endCta: HTMLElement;
    if (visitedCount >= 3) {
      const thanks = document.createElement('p');
      thanks.className = 'contact-thanks';
      thanks.textContent = 'Thanks for exploring the whole village!';
      endCta = thanks;
    } else {
      const nextWorkBtn = document.createElement('button');
      nextWorkBtn.type = 'button';
      nextWorkBtn.className = 'btn-primary story-next-btn';
      nextWorkBtn.textContent = 'Next: My Work →';
      nextWorkBtn.addEventListener('click', () => {
        this.audio.playInteract();
        this.hostHooks.onGoToWork?.();
      });
      endCta = nextWorkBtn;
    }

    root.append(
      this.createAboutFooter(section, {
        extraLeft: visitedBadge,
        endCta,
      }),
    );
    return root;
  }

  /** Cozy Art-Bible pixel-art village mailbox & floating letter postcard scene. */
  private createVillageMailboxSvg(): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 40 26');
    svg.setAttribute('width', '280');
    svg.setAttribute('height', '182');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.classList.add('contact-mailbox-svg');

    const rects: readonly [number, number, number, number, string][] = [
      // Starry twilight sky
      [0, 0, 40, 18, PALETTE.INK],
      [0, 14, 40, 4, PALETTE.INDIGO_SHADOW],
      // Twinkling pixel stars & crescent moon
      [4, 3, 1, 1, PALETTE.WHITE],
      [11, 2, 1, 1, PALETTE.HAIR_YELLOW],
      [25, 3, 1, 1, PALETTE.LAVENDER],
      [33, 4, 2, 2, PALETTE.WARM_CREAM],
      [34, 4, 1, 1, PALETTE.INK],
      [36, 9, 1, 1, PALETTE.WHITE],
      // Calm night grass horizon
      [0, 18, 40, 2, PALETTE.SAGE],
      [0, 20, 40, 3, PALETTE.LUSH_GREEN],
      [0, 23, 40, 3, PALETTE.PINE_SHADOW],
      // Wooden mailbox post
      [10, 14, 4, 8, PALETTE.INK],
      [11, 14, 2, 7, PALETTE.BARK],
      [11, 14, 1, 7, PALETTE.WARM_WOOD],
      // Cozy coral mailbox body
      [6, 7, 13, 8, PALETTE.INK],
      [7, 6, 11, 1, PALETTE.INK],
      [7, 7, 11, 7, PALETTE.CORAL],
      [8, 7, 9, 2, PALETTE.CORAL_LIGHT],
      [14, 8, 4, 6, PALETTE.CORAL_SHADOW],
      // Mailbox door slot
      [7, 9, 4, 5, PALETTE.DEEP_TIMBER],
      [8, 10, 2, 3, PALETTE.INK],
      // Raised golden mail flag
      [14, 4, 2, 5, PALETTE.INK],
      [14, 4, 4, 2, PALETTE.HAIR_YELLOW],
      // Floating sealed pixel letter arriving on the right
      [22, 8, 12, 8, PALETTE.INK],
      [23, 9, 10, 6, PALETTE.WARM_CREAM],
      [23, 9, 10, 1, PALETTE.WHITE],
      [24, 10, 2, 1, PALETTE.WARM_WOOD],
      [30, 10, 2, 1, PALETTE.WARM_WOOD],
      [26, 11, 4, 1, PALETTE.WARM_WOOD],
      // Coral wax seal in center of letter
      [27, 11, 2, 2, PALETTE.CORAL],
      [27, 11, 1, 1, PALETTE.HAIR_YELLOW],
      // Subtle motion sparkle trail behind letter
      [20, 11, 1, 1, PALETTE.HAIR_YELLOW],
      [35, 11, 1, 1, PALETTE.MINT_LIGHT],
      [37, 12, 1, 1, PALETTE.LAVENDER],
      // Wildflower pixels on grass
      [4, 20, 1, 1, PALETTE.HAIR_YELLOW],
      [21, 21, 1, 1, PALETTE.CORAL_LIGHT],
      [33, 20, 1, 1, PALETTE.HAIR_YELLOW],
    ];

    for (const [x, y, w, h, fill] of rects) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.append(r);
    }
    return svg;
  }

  private fallbackCopyText(text: string): void {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    try {
      document.execCommand('copy');
    } catch {
      // Ignore if clipboard fallback is blocked
    }
    area.remove();
  }

  private createContactPixelIcon(
    kind: 'mail' | 'copy' | 'linkedin' | 'behance' | 'resume' | 'clock',
  ): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.classList.add('contact-pixel-icon');

    const rectsByKind: Record<
      'mail' | 'copy' | 'linkedin' | 'behance' | 'resume' | 'clock',
      readonly [number, number, number, number, string][]
    > = {
      mail: [
        [1, 2, 10, 8, PALETTE.WARM_CREAM],
        [1, 2, 10, 1, PALETTE.HAIR_YELLOW],
        [2, 3, 2, 1, PALETTE.CORAL],
        [8, 3, 2, 1, PALETTE.CORAL],
        [4, 4, 4, 1, PALETTE.CORAL],
        [5, 5, 2, 1, PALETTE.CORAL_SHADOW],
      ],
      copy: [
        [3, 1, 7, 7, PALETTE.INK],
        [4, 2, 5, 5, PALETTE.WHITE],
        [1, 4, 7, 7, PALETTE.INK],
        [2, 5, 5, 5, PALETTE.WARM_CREAM],
        [3, 7, 3, 1, PALETTE.DARK_STONE],
      ],
      linkedin: [
        [1, 1, 10, 10, PALETTE.INDIGO],
        [3, 3, 1, 1, PALETTE.WHITE],
        [3, 5, 1, 4, PALETTE.WHITE],
        [5, 5, 1, 4, PALETTE.WHITE],
        [6, 5, 2, 1, PALETTE.WHITE],
        [8, 6, 1, 3, PALETTE.WHITE],
      ],
      behance: [
        [1, 1, 10, 10, PALETTE.INDIGO_SHADOW],
        [2, 3, 3, 6, PALETTE.WHITE],
        [3, 4, 1, 1, PALETTE.INDIGO_SHADOW],
        [3, 7, 1, 1, PALETTE.INDIGO_SHADOW],
        [7, 4, 3, 1, PALETTE.MINT_LIGHT],
        [7, 6, 3, 3, PALETTE.WHITE],
        [8, 7, 1, 1, PALETTE.INDIGO_SHADOW],
      ],
      resume: [
        [2, 1, 7, 10, PALETTE.INK],
        [3, 2, 5, 8, PALETTE.WHITE],
        [7, 1, 2, 2, PALETTE.CORAL],
        [4, 4, 3, 1, PALETTE.CORAL_SHADOW],
        [4, 6, 3, 1, PALETTE.INK],
        [4, 8, 2, 1, PALETTE.INK],
      ],
      clock: [
        [3, 1, 6, 10, PALETTE.INK],
        [1, 3, 10, 6, PALETTE.INK],
        [3, 2, 6, 8, PALETTE.WARM_CREAM],
        [2, 3, 8, 6, PALETTE.WARM_CREAM],
        [5, 3, 1, 3, PALETTE.CORAL_SHADOW],
        [5, 5, 3, 1, PALETTE.INK],
      ],
    };

    for (const [x, y, w, h, fill] of rectsByKind[kind]) {
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(h));
      r.setAttribute('fill', fill);
      svg.append(r);
    }
    return svg;
  }

  /**
   * Redesigned "Life Outside Pixels" hero collectible lesson-cards panel:
   * - Main view (960px max): ABOUT ME tag, 36-44px headline, 18px subline, 3 collectible cards
   *   with accent fields & 2-4 frame idle pixel animations, staggered reveal + sparkle,
   *   footer with "Lessons collected x/3", progress dots, and "Next: Quests →".
   * - Detail view: smooth expand on click/Enter, story text, polaroid photos (or larger pixel art),
   *   highlighted designLink pull-quote, one-time "Collected" stamp + floating "+5" (+5 coins).
   */
  private renderLifeLessonsPanel(section: AboutSection): {
    element: HTMLElement;
    onKey: (event: KeyboardEvent) => void;
    onEscape: () => boolean;
  } {
    const data = CONTENT.about.lifeLessons;
    const cards = data.cards;
    let activeCardIndex: number | null = null;

    const root = document.createElement('div');
    root.className = 'life-panel';

    const liveAnnounce = document.createElement('span');
    liveAnnounce.className = 'sr-only';
    liveAnnounce.setAttribute('role', 'status');
    liveAnnounce.setAttribute('aria-live', 'polite');

    // --- Header (Tag + Esc close + Hero Headline + Subline) ---
    const header = document.createElement('div');
    header.className = 'life-header';

    const headerTop = document.createElement('div');
    headerTop.className = 'life-header-top';

    const tagEl = document.createElement('span');
    tagEl.className = 'panel-badge life-tag';
    tagEl.textContent = data.tag.toUpperCase();

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'panel-close';
    closeBtn.textContent = 'Esc ✕';
    closeBtn.setAttribute('aria-label', 'Close Life Outside Pixels panel');
    closeBtn.addEventListener('click', () => this.close());

    headerTop.append(tagEl, closeBtn);

    const headline = document.createElement('h2');
    headline.id = 'panel-title';
    headline.className = 'life-headline';
    headline.textContent = data.headline;

    const subline = document.createElement('p');
    subline.className = 'life-subline';
    subline.textContent = data.subline;

    header.append(headerTop, headline, subline);
    root.append(liveAnnounce, header);

    // --- Main Grid View ---
    const gridView = document.createElement('div');
    gridView.className = 'life-grid-view';

    const cardGrid = document.createElement('div');
    cardGrid.className = 'life-card-grid';
    cardGrid.setAttribute('role', 'list');
    cardGrid.setAttribute('aria-label', data.title);

    gridView.append(cardGrid);

    // --- Card Detail View ---
    const detailView = document.createElement('section');
    detailView.className = 'life-detail-view';
    detailView.hidden = true;
    detailView.setAttribute('aria-label', 'Lesson card details');

    // --- Lessons Collected Status Bar + Unified 5-Step About Me Footer ---
    const progressWrap = document.createElement('div');
    progressWrap.className = 'life-progress-wrap';

    const collectedLabel = document.createElement('span');
    collectedLabel.className = 'life-collected-count';

    const dotsWrap = document.createElement('div');
    dotsWrap.className = 'life-progress-dots';
    dotsWrap.setAttribute('aria-hidden', 'true');

    progressWrap.append(collectedLabel, dotsWrap);

    const footer = this.createAboutFooter(section, {
      extraLeft: progressWrap,
    });
    root.append(gridView, detailView, footer);

    const cardButtons: HTMLButtonElement[] = [];

    const updateProgressFooter = (): void => {
      const collectedCount = cards.filter((c) =>
        this.companions.isLessonCollected(c.id),
      ).length;
      collectedLabel.textContent = `Lessons collected ${collectedCount}/${cards.length}`;

      dotsWrap.replaceChildren();
      for (const card of cards) {
        const dot = document.createElement('span');
        dot.className = `life-dot life-dot--${card.accent}`;
        if (this.companions.isLessonCollected(card.id)) {
          dot.classList.add('is-collected');
        }
        dotsWrap.append(dot);
      }
    };

    const renderCards = (animateStagger: boolean): void => {
      cardGrid.replaceChildren();
      cardButtons.length = 0;

      cards.forEach((card, index) => {
        const isCollected = this.companions.isLessonCollected(card.id);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `life-card life-card--${card.accent}`;
        if (animateStagger) {
          btn.classList.add('is-entering');
          btn.style.setProperty('--card-index', String(index));
        }
        if (isCollected) {
          btn.classList.add('is-collected');
        }
        btn.setAttribute('role', 'listitem');
        btn.setAttribute(
          'aria-label',
          `${card.title}: ${card.lesson}.${isCollected ? ' Collected.' : ''} Tap to open.`,
        );

        // Coloured accent field with pixel illustration + idle animation + open sparkle
        const field = document.createElement('div');
        field.className = `life-card-field life-card-field--${card.accent}`;
        field.setAttribute('aria-hidden', 'true');

        const artWrap = document.createElement('div');
        artWrap.className = `life-art life-art--${card.id}`;
        artWrap.append(this.createLifeIllustrationSvg(card.id, 72));
        field.append(artWrap);

        // Small pixel sparkle burst on card entrance
        const sparkle = document.createElement('span');
        sparkle.className = 'life-sparkle';
        field.append(sparkle);

        if (isCollected) {
          const badge = document.createElement('span');
          badge.className = 'life-card-stamp';
          badge.textContent = 'Collected';
          field.append(badge);
        }

        // Card text body
        const body = document.createElement('div');
        body.className = 'life-card-body';

        const titleCaps = document.createElement('span');
        titleCaps.className = 'life-card-title';
        titleCaps.textContent = card.title;

        const lessonWord = document.createElement('span');
        lessonWord.className = 'life-card-lesson';
        lessonWord.textContent = card.lesson;

        const affordance = document.createElement('span');
        affordance.className = 'life-card-cta';
        affordance.textContent = 'Tap to open →';

        body.append(titleCaps, lessonWord, affordance);
        btn.append(field, body);

        btn.addEventListener('click', () => {
          openCardDetail(index);
        });

        cardGrid.append(btn);
        cardButtons.push(btn);
      });
    };

    const closeCardDetail = (): void => {
      const returnIdx = activeCardIndex ?? 0;
      activeCardIndex = null;
      detailView.hidden = true;
      gridView.hidden = false;
      header.hidden = false;
      renderCards(false);
      updateProgressFooter();
      cardButtons[returnIdx]?.focus();
    };

    const openCardDetail = (index: number): void => {
      const clamped = (index + cards.length) % cards.length;
      activeCardIndex = clamped;
      const card = cards[clamped];

      const justCollected = this.companions.collectLessonCard(card.id, 5);
      if (justCollected) {
        this.audio.playCoin();
        liveAnnounce.textContent = `Collected ${card.title}: ${card.lesson}. Plus 5 coins.`;
      } else {
        this.audio.playSelect();
        liveAnnounce.textContent = `Opened ${card.title}: ${card.lesson}.`;
      }

      updateProgressFooter();
      gridView.hidden = true;
      header.hidden = true;
      detailView.hidden = false;
      detailView.className = `life-detail-view life-detail--${card.accent}`;
      // Restart smooth expand transition cleanly
      detailView.classList.remove('is-expanding');
      void detailView.offsetWidth;
      detailView.classList.add('is-expanding');

      detailView.replaceChildren();

      // Top nav bar inside detail view: Back button + prev/next + Collected stamp (+5) + Esc close
      const detailTop = document.createElement('div');
      detailTop.className = 'life-detail-top';

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn-secondary life-back-btn';
      backBtn.textContent = '← Back';
      backBtn.setAttribute('aria-label', 'Back to lesson cards');
      backBtn.addEventListener('click', () => {
        this.audio.playSelect();
        closeCardDetail();
      });

      const detailRight = document.createElement('div');
      detailRight.className = 'life-detail-top-right';

      const stampWrap = document.createElement('div');
      stampWrap.className = 'life-detail-stamp-wrap';

      const stamp = document.createElement('span');
      stamp.className = justCollected
        ? 'life-collected-stamp is-fresh'
        : 'life-collected-stamp';
      stamp.textContent = 'Collected';
      stampWrap.append(stamp);

      if (justCollected) {
        const floatCoins = document.createElement('span');
        floatCoins.className = 'life-coin-float';
        floatCoins.setAttribute('aria-hidden', 'true');
        floatCoins.textContent = '+5';
        stampWrap.append(floatCoins);
      }

      const detailCloseBtn = document.createElement('button');
      detailCloseBtn.type = 'button';
      detailCloseBtn.className = 'panel-close';
      detailCloseBtn.textContent = 'Esc ✕';
      detailCloseBtn.setAttribute('aria-label', 'Return to lesson cards');
      detailCloseBtn.addEventListener('click', () => {
        this.audio.playSelect();
        closeCardDetail();
      });

      detailRight.append(stampWrap, detailCloseBtn);
      detailTop.append(backBtn, detailRight);

      // Detail Header (title small caps + large lesson heading)
      const detailHead = document.createElement('div');
      detailHead.className = 'life-detail-head';

      const kicker = document.createElement('span');
      kicker.className = 'life-detail-kicker';
      kicker.textContent = card.title;

      const lessonHeading = document.createElement('h3');
      lessonHeading.className = 'life-detail-title';
      lessonHeading.textContent = card.lesson;

      detailHead.append(kicker, lessonHeading);

      // Story paragraph
      const storyP = document.createElement('p');
      storyP.className = 'life-detail-story';
      storyP.textContent = card.story;

      // Media zone: up to 3 polaroid photos, OR larger animated pixel illustration if photos is empty
      const mediaZone = document.createElement('div');
      mediaZone.className = 'life-media-zone';

      const validPhotos = card.photos
        .filter((p) => p && typeof p.src === 'string' && p.src.trim().length > 0)
        .slice(0, 3);

      if (validPhotos.length > 0) {
        const polaroids = document.createElement('div');
        polaroids.className = 'life-polaroids';
        polaroids.setAttribute('role', 'list');
        polaroids.setAttribute('aria-label', `${card.title} photos`);

        validPhotos.forEach((photo, pIdx) => {
          const figure = document.createElement('figure');
          figure.className = `life-polaroid life-polaroid--tilt-${pIdx % 3}`;
          figure.setAttribute('role', 'listitem');
          figure.tabIndex = 0;

          const img = document.createElement('img');
          img.className = 'life-polaroid-img';
          img.src = photo.src;
          img.alt = photo.alt;
          img.loading = 'lazy';
          img.decoding = 'async';
          img.width = 240;
          img.height = 180;
          figure.append(img);

          if (photo.caption && photo.caption.trim().length > 0) {
            const cap = document.createElement('figcaption');
            cap.className = 'life-polaroid-caption';
            cap.textContent = photo.caption;
            figure.append(cap);
          }

          polaroids.append(figure);
        });
        mediaZone.append(polaroids);
      } else {
        const showcase = document.createElement('div');
        showcase.className = `life-art-showcase life-card-field--${card.accent}`;
        showcase.setAttribute('aria-hidden', 'true');

        const largeArt = document.createElement('div');
        largeArt.className = `life-art life-art--${card.id} life-art--large`;
        largeArt.append(this.createLifeIllustrationSvg(card.id, 112));
        showcase.append(largeArt);
        mediaZone.append(showcase);
      }

      // Highlighted designLink pull-quote with lesson word in accent colour
      const quoteBlock = document.createElement('blockquote');
      quoteBlock.className = `life-pullquote life-pullquote--${card.accent}`;

      const quoteTag = document.createElement('span');
      quoteTag.className = 'life-pullquote-lesson';
      quoteTag.textContent = card.lesson;

      const quoteText = document.createElement('p');
      quoteText.className = 'life-pullquote-text';
      this.appendHighlightedLesson(quoteText, card.designLink, card.lesson);

      quoteBlock.append(quoteTag, quoteText);

      // Subtle card switcher strip at bottom of detail view
      const navRow = document.createElement('div');
      navRow.className = 'life-detail-nav';

      const prevCard = cards[(clamped - 1 + cards.length) % cards.length];
      const nextCard = cards[(clamped + 1) % cards.length];

      const prevCardBtn = document.createElement('button');
      prevCardBtn.type = 'button';
      prevCardBtn.className = 'btn-secondary life-nav-btn';
      prevCardBtn.textContent = `← ${prevCard.title}`;
      prevCardBtn.addEventListener('click', () => openCardDetail(clamped - 1));

      const nextCardBtn = document.createElement('button');
      nextCardBtn.type = 'button';
      nextCardBtn.className = 'btn-secondary life-nav-btn';
      nextCardBtn.textContent = `${nextCard.title} →`;
      nextCardBtn.addEventListener('click', () => openCardDetail(clamped + 1));

      navRow.append(prevCardBtn, nextCardBtn);

      detailView.append(
        detailTop,
        detailHead,
        storyP,
        mediaZone,
        quoteBlock,
        navRow,
      );
      backBtn.focus();
    };

    renderCards(true);
    updateProgressFooter();

    return {
      element: root,
      onEscape: () => {
        if (activeCardIndex !== null) {
          this.audio.playSelect();
          closeCardDetail();
          return true;
        }
        return false;
      },
      onKey: (event: KeyboardEvent) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        const delta = event.key === 'ArrowRight' ? 1 : -1;
        event.preventDefault();

        if (activeCardIndex !== null) {
          openCardDetail(activeCardIndex + delta);
        } else {
          const focusedIdx = cardButtons.indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const baseIdx = focusedIdx >= 0 ? focusedIdx : 0;
          const nextIdx = (baseIdx + delta + cards.length) % cards.length;
          this.audio.playSelect();
          cardButtons[nextIdx]?.focus();
        }
      },
    };
  }

  private appendHighlightedLesson(
    container: HTMLElement,
    text: string,
    lessonWord: string,
  ): void {
    const regex = new RegExp(`(${lessonWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    for (const part of parts) {
      if (!part) continue;
      if (part.toLowerCase() === lessonWord.toLowerCase()) {
        const mark = document.createElement('span');
        mark.className = 'life-accent-word';
        mark.textContent = part;
        container.append(mark);
      } else {
        container.append(document.createTextNode(part));
      }
    }
  }

  private createLifeIllustrationSvg(
    kind: LifeLessonCard['id'],
    size: number,
  ): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.classList.add('life-pixel-svg');

    const addRects = (
      parent: SVGElement,
      rects: readonly [number, number, number, number, string][],
    ): void => {
      for (const [x, y, w, h, fill] of rects) {
        const r = document.createElementNS(ns, 'rect');
        r.setAttribute('x', String(x));
        r.setAttribute('y', String(y));
        r.setAttribute('width', String(w));
        r.setAttribute('height', String(h));
        r.setAttribute('fill', fill);
        parent.append(r);
      }
    };

    if (kind === 'football') {
      // Ground shadow + animated bouncing pixel football
      const shadowG = document.createElementNS(ns, 'g');
      shadowG.setAttribute('class', 'life-anim-shadow');
      addRects(shadowG, [
        [6, 17, 8, 2, PALETTE.PINE_SHADOW],
        [7, 17, 6, 1, PALETTE.INK],
      ]);

      const ballG = document.createElementNS(ns, 'g');
      ballG.setAttribute('class', 'life-anim-bounce');
      addRects(ballG, [
        // Crisp Ink circle outline
        [7, 3, 6, 1, PALETTE.INK],
        [5, 4, 10, 1, PALETTE.INK],
        [4, 5, 12, 8, PALETTE.INK],
        [5, 13, 10, 1, PALETTE.INK],
        [7, 14, 6, 1, PALETTE.INK],
        // White ball body + subtle stone shade
        [7, 4, 6, 10, PALETTE.WHITE],
        [5, 5, 10, 8, PALETTE.WHITE],
        [6, 12, 8, 1, PALETTE.LIGHT_STONE],
        [13, 6, 1, 6, PALETTE.LIGHT_STONE],
        // Classic pentagon patches
        [8, 7, 4, 3, PALETTE.INK],
        [9, 6, 2, 1, PALETTE.INK],
        [6, 5, 2, 2, PALETTE.INK],
        [12, 5, 2, 2, PALETTE.INK],
        [6, 11, 2, 2, PALETTE.INK],
        [12, 11, 2, 2, PALETTE.INK],
      ]);

      svg.append(shadowG, ballG);
    } else if (kind === 'animals') {
      // Ground shadow + cute pixel rescue dog with animated wagging tail
      const shadowG = document.createElementNS(ns, 'g');
      addRects(shadowG, [[4, 17, 12, 2, PALETTE.INDIGO_SHADOW]]);

      const tailG = document.createElementNS(ns, 'g');
      tailG.setAttribute('class', 'life-anim-wag');
      addRects(tailG, [
        [14, 8, 2, 2, PALETTE.INK],
        [15, 7, 2, 2, PALETTE.INK],
        [14, 9, 2, 2, PALETTE.WARM_WOOD],
        [15, 8, 1, 2, PALETTE.WARM_CREAM],
      ]);

      const dogG = document.createElementNS(ns, 'g');
      addRects(dogG, [
        // Ears
        [3, 4, 3, 4, PALETTE.INK],
        [4, 5, 1, 2, PALETTE.BARK],
        [9, 4, 3, 4, PALETTE.INK],
        [10, 5, 1, 2, PALETTE.BARK],
        // Head
        [4, 4, 7, 7, PALETTE.INK],
        [5, 5, 5, 5, PALETTE.WARM_WOOD],
        [6, 7, 3, 3, PALETTE.WARM_CREAM],
        // Eyes & nose
        [5, 6, 1, 1, PALETTE.INK],
        [9, 6, 1, 1, PALETTE.INK],
        [7, 8, 1, 1, PALETTE.INK],
        // Red collar
        [5, 10, 5, 2, PALETTE.CORAL],
        // Body & paws
        [5, 11, 10, 5, PALETTE.INK],
        [6, 11, 8, 4, PALETTE.WARM_WOOD],
        [6, 12, 5, 2, PALETTE.SAND],
        [5, 15, 2, 2, PALETTE.INK],
        [6, 15, 1, 1, PALETTE.WARM_CREAM],
        [12, 15, 2, 2, PALETTE.INK],
        [12, 15, 1, 1, PALETTE.WARM_CREAM],
      ]);

      svg.append(shadowG, tailG, dogG);
    } else {
      // Pixel burger on a plate with animated rising steam wisps
      const steamG = document.createElementNS(ns, 'g');
      steamG.setAttribute('class', 'life-anim-steam');
      addRects(steamG, [
        [6, 3, 1, 2, PALETTE.WHITE],
        [7, 2, 1, 1, PALETTE.WARM_CREAM],
        [10, 2, 1, 2, PALETTE.WHITE],
        [11, 1, 1, 1, PALETTE.WARM_CREAM],
        [13, 3, 1, 2, PALETTE.WHITE],
      ]);

      const burgerG = document.createElementNS(ns, 'g');
      addRects(burgerG, [
        // Plate
        [2, 16, 16, 2, PALETTE.INK],
        [3, 16, 14, 1, PALETTE.WHITE],
        [4, 17, 12, 1, PALETTE.LIGHT_STONE],
        // Outline
        [5, 6, 10, 1, PALETTE.INK],
        [4, 7, 12, 9, PALETTE.INK],
        // Top sesame bun
        [5, 7, 10, 3, PALETTE.HAIR_YELLOW_DARK],
        [6, 7, 8, 2, PALETTE.HAIR_YELLOW],
        [7, 8, 1, 1, PALETTE.WARM_CREAM],
        [10, 7, 1, 1, PALETTE.WARM_CREAM],
        [12, 8, 1, 1, PALETTE.WARM_CREAM],
        // Crisp green lettuce
        [4, 10, 12, 1, PALETTE.LUSH_GREEN],
        [5, 10, 3, 1, PALETTE.SUNLIT_SAGE],
        [10, 10, 4, 1, PALETTE.SUNLIT_SAGE],
        // Cheese + juicy patty
        [5, 11, 10, 1, PALETTE.HAIR_YELLOW],
        [5, 12, 10, 2, PALETTE.DEEP_TIMBER],
        [6, 12, 8, 1, PALETTE.BARK],
        // Bottom bun
        [5, 14, 10, 2, PALETTE.WARM_WOOD],
        [6, 14, 8, 1, PALETTE.SAND],
      ]);

      svg.append(steamG, burgerG);
    }

    return svg;
  }

  /* --- 2. My Work Project Preview + Key Image Carousel --- */

  private renderProjectPanel(project: ProjectContent): {
    element: HTMLElement;
    onKey: (event: KeyboardEvent) => void;
  } {
    const root = document.createElement('div');
    root.append(
      this.createHeader(
        project.title,
        `${project.role} · ${project.timeline}`,
        'CASE STUDY',
      ),
    );

    const body = document.createElement('div');
    body.className = 'panel-body';

    // Key image carousel (keyboard Left/Right + Prev/Next buttons)
    let activeIndex = 0;
    const images = project.keyImages;

    const carousel = document.createElement('div');
    carousel.className = 'carousel';

    const img = document.createElement('img');
    img.className = 'carousel-img';
    img.loading = 'lazy';
    img.decoding = 'async';
    if (images[0]) {
      img.src = images[0].src;
      img.alt = images[0].alt;
    }

    const controls = document.createElement('div');
    controls.className = 'carousel-controls';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'carousel-btn';
    prevBtn.textContent = '← Prev';
    prevBtn.setAttribute('aria-label', 'Previous project image');

    const counter = document.createElement('span');
    counter.className = 'carousel-counter';

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'carousel-btn';
    nextBtn.textContent = 'Next →';
    nextBtn.setAttribute('aria-label', 'Next project image');

    const updateCarousel = (nextIndex: number): void => {
      if (images.length === 0) return;
      activeIndex = (nextIndex + images.length) % images.length;
      const current = images[activeIndex];
      img.src = current.src;
      img.alt = current.alt;
      counter.textContent = `${activeIndex + 1} / ${images.length} · ${current.alt}`;
    };

    prevBtn.addEventListener('click', () => updateCarousel(activeIndex - 1));
    nextBtn.addEventListener('click', () => updateCarousel(activeIndex + 1));

    if (images.length > 0) {
      updateCarousel(0);
      carousel.append(img);
      if (images.length > 1) {
        controls.append(prevBtn, counter, nextBtn);
        carousel.append(controls);
      }
      body.append(carousel);
    }

    // Overview, Challenge & What I Did (or Outcome fallback)
    if (project.shortSummary) {
      body.append(this.createCopyBlock('Overview', project.shortSummary));
    }
    body.append(this.createCopyBlock('The Challenge', project.problem));

    if (project.highlights && project.highlights.length > 0) {
      const block = document.createElement('div');
      block.className = 'panel-block';
      const h3 = document.createElement('h3');
      h3.className = 'panel-section-heading';
      h3.textContent = 'What I Did';
      const list = document.createElement('ul');
      list.className = 'project-highlights-list';
      for (const item of project.highlights) {
        const li = document.createElement('li');
        const lead = document.createElement('strong');
        lead.textContent = `${item.label}: `;
        li.append(lead, document.createTextNode(item.detail));
        list.append(li);
      }
      block.append(h3, list);
      body.append(block);
    } else {
      body.append(this.createCopyBlock('Outcome', project.outcome));
    }

    // Footer actions
    const actions = document.createElement('div');
    actions.className = 'panel-actions';

    const hint = document.createElement('span');
    hint.className = 'panel-hint';
    hint.textContent =
      images.length > 1
        ? '← / → switch images · Esc closes'
        : 'Press Esc to return to gallery';

    const btnGroup = document.createElement('div');
    btnGroup.className = 'panel-action-group';

    if (project.liveUrl) {
      const liveLink = document.createElement('a');
      liveLink.className = 'btn-secondary';
      liveLink.href = project.liveUrl;
      liveLink.target = '_blank';
      liveLink.rel = 'noopener noreferrer';
      liveLink.textContent = 'Live site ↗';
      btnGroup.append(liveLink);
    }

    const pipBtn = document.createElement('button');
    pipBtn.type = 'button';
    pipBtn.className = 'btn-primary';
    pipBtn.textContent = 'View full case study';
    pipBtn.addEventListener('click', () => {
      this.close();
      openCaseStudyPip(project);
    });
    btnGroup.append(pipBtn);

    actions.append(hint, btnGroup);
    root.append(body, actions);

    const onKey = (event: KeyboardEvent): void => {
      if (images.length <= 1) return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        updateCarousel(activeIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        updateCarousel(activeIndex + 1);
      }
    };

    return { element: root, onKey };
  }

  /* --- 3. How I Use AI Workflow Renderers --- */

  private createAiActorIcon(who: 'me' | 'ai'): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ai-actor-svg');

    const add = (rects: readonly [number, number, number, number, string][]): void => {
      for (const [x, y, w, h, fill] of rects) {
        const r = document.createElementNS(ns, 'rect');
        r.setAttribute('x', String(x));
        r.setAttribute('y', String(y));
        r.setAttribute('width', String(w));
        r.setAttribute('height', String(h));
        r.setAttribute('fill', fill);
        svg.append(r);
      }
    };

    if (who === 'ai') {
      // Crisp 4-point pixel sparkle
      add([
        [5, 1, 2, 10, PALETTE.INDIGO],
        [1, 5, 10, 2, PALETTE.INDIGO],
        [4, 4, 4, 4, PALETTE.INDIGO_LIGHT],
        [5, 5, 2, 2, PALETTE.WHITE],
        [9, 2, 1, 1, PALETTE.INDIGO],
        [2, 9, 1, 1, PALETTE.INDIGO],
      ]);
    } else {
      // Crisp pixel open hand icon
      add([
        [4, 2, 1, 4, PALETTE.INK],
        [6, 1, 1, 5, PALETTE.INK],
        [8, 2, 1, 4, PALETTE.INK],
        [2, 5, 1, 3, PALETTE.INK],
        [3, 5, 6, 5, PALETTE.INK],
        [4, 6, 4, 3, PALETTE.SUNLIT_SAGE],
        [4, 3, 1, 3, PALETTE.SUNLIT_SAGE],
        [6, 2, 1, 4, PALETTE.SUNLIT_SAGE],
        [8, 3, 1, 3, PALETTE.SUNLIT_SAGE],
        [3, 6, 1, 2, PALETTE.SUNLIT_SAGE],
      ]);
    }
    return svg;
  }

  private renderAiLegendPanel(): HTMLElement {
    const root = document.createElement('div');
    root.className = 'ai-legend-root';
    root.append(
      this.createHeader(
        'How to read this room',
        CONTENT.aiWorkflow.headline,
        'HOW I USE AI',
      ),
    );

    const body = document.createElement('div');
    body.className = 'panel-body ai-legend-body';

    const intro = document.createElement('p');
    intro.className = 'panel-copy';
    intro.textContent =
      'Follow the glowing floor trail from Station 1 to 6 in any order. Each station shows which parts I own myself and where AI helps widen my view.';

    const grid = document.createElement('div');
    grid.className = 'ai-legend-grid';

    const meCard = document.createElement('div');
    meCard.className = 'ai-legend-card ai-legend-card--me';
    const mePill = document.createElement('span');
    mePill.className = 'ai-actor-pill ai-actor-pill--me';
    mePill.append(this.createAiActorIcon('me'), document.createTextNode('ME'));
    const meDesc = document.createElement('p');
    meDesc.className = 'ai-legend-desc';
    meDesc.textContent = CONTENT.aiWorkflow.legend.me;
    meCard.append(mePill, meDesc);

    const aiCard = document.createElement('div');
    aiCard.className = 'ai-legend-card ai-legend-card--ai';
    const aiPill = document.createElement('span');
    aiPill.className = 'ai-actor-pill ai-actor-pill--ai';
    aiPill.append(this.createAiActorIcon('ai'), document.createTextNode('AI'));
    const aiDesc = document.createElement('p');
    aiDesc.className = 'ai-legend-desc';
    aiDesc.textContent = CONTENT.aiWorkflow.legend.ai;
    aiCard.append(aiPill, aiDesc);

    grid.append(meCard, aiCard);

    const tip = document.createElement('p');
    tip.className = 'ai-legend-tip';
    tip.textContent =
      'Watch the brief floating behind you evolve as you complete stages. Complete all 6 to light up the main monitor at the top of the room.';

    body.append(intro, grid, tip);
    root.append(body);
    return root;
  }

  private createAiBranchIcon(branchId: string): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('width', '44');
    svg.setAttribute('height', '44');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ai-branch-svg');

    const add = (rects: readonly [number, number, number, number, string][]): void => {
      for (const [x, y, w, h, fill] of rects) {
        const r = document.createElementNS(ns, 'rect');
        r.setAttribute('x', String(x));
        r.setAttribute('y', String(y));
        r.setAttribute('width', String(w));
        r.setAttribute('height', String(h));
        r.setAttribute('fill', fill);
        svg.append(r);
      }
    };

    if (branchId === 'casual') {
      // Two friendly pixel user avatars with a chat bubble
      add([
        // Left person
        [4, 4, 4, 4, PALETTE.INK],
        [5, 5, 2, 2, PALETTE.WARM_CREAM],
        [3, 9, 6, 7, PALETTE.INK],
        [4, 10, 4, 5, PALETTE.MINT],
        // Right person
        [12, 5, 4, 4, PALETTE.INK],
        [13, 6, 2, 2, PALETTE.WARM_CREAM],
        [11, 10, 6, 6, PALETTE.INK],
        [12, 11, 4, 4, PALETTE.INDIGO_LIGHT],
        // Chat spark between them
        [9, 2, 3, 2, PALETTE.INK],
        [10, 2, 1, 1, PALETTE.HAIR_YELLOW],
      ]);
    } else {
      // Edge-case spotlight / helmet rider emblem
      add([
        // Target / spotlight ring
        [3, 3, 14, 14, PALETTE.INK],
        [4, 4, 12, 12, PALETTE.WARM_CREAM],
        [6, 6, 8, 8, PALETTE.CORAL_LIGHT],
        // Rider helmet & visor inside spotlight
        [7, 6, 6, 5, PALETTE.INK],
        [8, 7, 4, 3, PALETTE.CORAL],
        [10, 8, 2, 1, PALETTE.WHITE],
        // Shoulders
        [6, 12, 8, 4, PALETTE.INK],
        [7, 13, 6, 2, PALETTE.HAIR_YELLOW],
        // Crosshair ticks
        [9, 1, 2, 2, PALETTE.INK],
        [9, 17, 2, 2, PALETTE.INK],
        [1, 9, 2, 2, PALETTE.INK],
        [17, 9, 2, 2, PALETTE.INK],
      ]);
    }

    return svg;
  }

  private createAiStepCard(step: AiWorkflowStep, isEntering: boolean): HTMLLIElement {
    const li = document.createElement('li');
    li.className = `ai-step-card ai-step-card--${step.who}${isEntering ? ' is-entering' : ''}`;

    const topRow = document.createElement('div');
    topRow.className = 'ai-step-card-top';

    const actorPill = document.createElement('span');
    actorPill.className = `ai-actor-pill ai-actor-pill--${step.who}`;
    if (step.who === 'both') {
      actorPill.append(
        this.createAiActorIcon('me'),
        this.createAiActorIcon('ai'),
        document.createTextNode('ME + AI'),
      );
    } else {
      actorPill.append(
        this.createAiActorIcon(step.who),
        document.createTextNode(step.who === 'ai' ? 'AI' : 'ME'),
      );
    }

    const roleHint = document.createElement('span');
    roleHint.className = `ai-step-stamp-tag ai-step-stamp-tag--${step.who}`;
    roleHint.textContent =
      step.who === 'both'
        ? 'ME & AI TOGETHER'
        : step.who === 'ai'
          ? 'AI ASSIST'
          : 'OWNED BY ME';

    topRow.append(actorPill, roleHint);

    const textEl = document.createElement('p');
    textEl.className = 'ai-step-text';
    textEl.textContent = step.text;

    li.append(topRow, textEl);
    return li;
  }

  private renderAiStagePanel(stage: AiWorkflowStage): {
    element: HTMLElement;
    onKey: (event: KeyboardEvent) => void;
    onCleanup: () => void;
    initialFocus?: HTMLElement;
  } {
    const stages = CONTENT.aiWorkflow.stages;
    const stageIndex = stages.findIndex((s) => s.id === stage.id);
    const totalStages = stages.length;
    const branches = stage.branches ?? [];
    const hasBranches = branches.length > 0;
    const totalSteps = stage.steps.length;
    const isEmptyStage = !hasBranches && totalSteps === 0;
    const isDesignStage = stage.id === 'design';

    const root = document.createElement('div');
    root.className = 'ai-stage-shell';

    // Accessible live region for reveal, completion, coin award, and combine updates
    const liveStatus = document.createElement('p');
    liveStatus.className = 'sr-only';
    liveStatus.setAttribute('aria-live', 'polite');
    liveStatus.setAttribute('aria-atomic', 'true');
    root.append(liveStatus);

    // Compute "Who's driving" from the stage steps or branches (hidden when empty)
    const allStageSteps = hasBranches
      ? branches.flatMap((b) => b.steps)
      : stage.steps;
    const hasMe = allStageSteps.some((s) => s.who === 'me' || s.who === 'both');
    const hasAi = allStageSteps.some((s) => s.who === 'ai' || s.who === 'both');
    const driver: 'me' | 'ai' | 'both' | null = isEmptyStage
      ? null
      : hasMe && hasAi
        ? 'both'
        : hasMe
          ? 'me'
          : 'ai';

    // Header
    const header = document.createElement('div');
    header.className = 'ai-stage-header';

    const headerMain = document.createElement('div');
    headerMain.className = 'ai-stage-header-main';

    const metaRow = document.createElement('div');
    metaRow.className = 'ai-stage-meta-row';

    const numTag = document.createElement('span');
    numTag.className = 'panel-tag ai-stage-tag';
    numTag.textContent = `STAGE ${String(stage.number).padStart(2, '0')} / ${String(totalStages).padStart(2, '0')}`;
    metaRow.append(numTag);

    if (driver !== null) {
      const driverWrap = document.createElement('span');
      driverWrap.className = `ai-driver-badge ai-driver-badge--${driver}`;
      const driverLead = document.createElement('span');
      driverLead.className = 'ai-driver-lead';
      driverLead.textContent = "Who's driving:";
      driverWrap.append(driverLead);

      if (driver === 'me' || driver === 'both') {
        driverWrap.append(this.createAiActorIcon('me'));
      }
      if (driver === 'ai' || driver === 'both') {
        driverWrap.append(this.createAiActorIcon('ai'));
      }

      const driverVal = document.createElement('strong');
      driverVal.className = 'ai-driver-val';
      driverVal.textContent =
        driver === 'both' ? 'BOTH' : driver === 'me' ? 'ME' : 'AI';
      driverWrap.append(driverVal);
      metaRow.append(driverWrap);
    }

    const titleEl = document.createElement('h2');
    titleEl.id = 'panel-title';
    titleEl.className = 'ai-stage-title';
    titleEl.textContent = stage.name;

    headerMain.append(metaRow, titleEl);

    if (!isEmptyStage && stage.story) {
      const storyEl = document.createElement('p');
      storyEl.className = 'ai-stage-story';
      storyEl.textContent = stage.story;
      headerMain.append(storyEl);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'panel-close';
    closeBtn.setAttribute('aria-label', 'Close panel');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());

    header.append(headerMain, closeBtn);
    root.append(header);

    // Scrollable Body
    const body = document.createElement('div');
    body.className = isDesignStage
      ? 'ai-stage-body ai-stage-body--design'
      : 'ai-stage-body';

    const stepsColumn = document.createElement('div');
    stepsColumn.className = 'ai-steps-column';

    let revealedCount = 0;
    const autoRevealTimers: number[] = [];

    const clearAutoTimers = (): void => {
      while (autoRevealTimers.length > 0) {
        const id = autoRevealTimers.pop();
        if (id !== undefined) {
          window.clearTimeout(id);
        }
      }
    };

    const progressStrip = document.createElement('div');
    progressStrip.className = 'ai-step-progress-strip';

    const stepsDeck = document.createElement('ol');
    stepsDeck.className = 'ai-steps-deck';
    stepsDeck.setAttribute('aria-label', `${stage.name} workflow steps`);

    // Footer (declared early so completion updates dots/counts live)
    const footer = document.createElement('div');
    footer.className = 'story-footer ai-stage-footer';

    const footerProgress = document.createElement('div');
    footerProgress.className = 'ai-footer-progress';

    const dotsWrap = document.createElement('div');
    dotsWrap.className = 'story-dots ai-footer-dots';
    dotsWrap.setAttribute('role', 'navigation');
    dotsWrap.setAttribute('aria-label', 'AI workflow stages');

    const countLabel = document.createElement('span');
    countLabel.className = 'ai-footer-count';

    const footerActions = document.createElement('div');
    footerActions.className = 'story-footer-actions';

    const renderFooter = (): void => {
      dotsWrap.replaceChildren();
      stages.forEach((st, idx) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        const isCurrent = idx === stageIndex;
        const isDone = this.companions.isAiStageCompleted(st.id);
        dot.className = 'ai-stage-dot';
        if (isCurrent) dot.classList.add('is-active');
        if (isDone) dot.classList.add('is-complete');
        dot.setAttribute(
          'aria-label',
          `Stage ${st.number}: ${st.name}${isDone ? ' (completed)' : ''}`,
        );
        if (isCurrent) dot.setAttribute('aria-current', 'step');
        dot.addEventListener('click', () => {
          if (idx === stageIndex) return;
          this.audio.playPromptBlip();
          this.open({ kind: 'ai', stage: st });
        });
        dotsWrap.append(dot);
      });

      const doneCount = this.companions.getCompletedAiStagesCount();
      countLabel.textContent = `Stages ${doneCount}/${totalStages}`;

      footerActions.replaceChildren();

      if (stageIndex > 0) {
        const prevStage = stages[stageIndex - 1];
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'btn-secondary story-prev-btn';
        prevBtn.textContent = `← ${prevStage.number}. ${prevStage.name}`;
        prevBtn.addEventListener('click', () => {
          this.audio.playPromptBlip();
          this.open({ kind: 'ai', stage: prevStage });
        });
        footerActions.append(prevBtn);
      }

      const escHint = document.createElement('span');
      escHint.className = 'story-esc-hint';
      escHint.innerHTML = '<kbd>←</kbd><kbd>→</kbd> stages · <kbd>Esc</kbd> close';
      footerActions.append(escHint);

      if (stageIndex >= 0 && stageIndex < totalStages - 1) {
        const nextStage = stages[stageIndex + 1];
        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'btn-primary story-next-btn';
        nextBtn.textContent = `Next: ${nextStage.name} →`;
        nextBtn.addEventListener('click', () => {
          this.audio.playPromptBlip();
          this.open({ kind: 'ai', stage: nextStage });
        });
        footerActions.append(nextBtn);
      } else if (doneCount >= totalStages) {
        const finaleBtn = document.createElement('button');
        finaleBtn.type = 'button';
        finaleBtn.className = 'btn-primary story-next-btn';
        finaleBtn.textContent = 'Main Monitor Finale →';
        finaleBtn.addEventListener('click', () => {
          this.audio.playInteract();
          this.open({ kind: 'ai-finale' });
        });
        footerActions.append(finaleBtn);
      }
    };

    const triggerComplete = (): void => {
      const awarded = this.companions.completeAiStage(stage.id, 10);
      if (awarded) {
        this.audio.playCoin();
      }
      renderFooter();
      const doneCount = this.companions.getCompletedAiStagesCount();
      liveStatus.textContent = awarded
        ? `Stage ${stage.number} complete! +10 coins earned. ${doneCount} of ${totalStages} stages complete.`
        : `Stage ${stage.number} complete. ${doneCount} of ${totalStages} stages complete.`;
    };

    const renderSteps = (): void => {
      // Update top step pip strip
      progressStrip.replaceChildren();
      const stripLabel = document.createElement('span');
      stripLabel.className = 'ai-strip-label';
      stripLabel.textContent =
        revealedCount >= totalSteps
          ? `All ${totalSteps} ${totalSteps === 1 ? 'step' : 'steps'} revealed`
          : `Step ${revealedCount} of ${totalSteps}`;
      progressStrip.append(stripLabel);

      const pips = document.createElement('div');
      pips.className = 'ai-step-pips';
      pips.setAttribute('aria-hidden', 'true');
      stage.steps.forEach((step, idx) => {
        const pip = document.createElement('span');
        pip.className = 'ai-step-pip';
        if (idx < revealedCount) {
          pip.classList.add('is-revealed', `ai-step-pip--${step.who}`);
        }
        pips.append(pip);
      });
      progressStrip.append(pips);

      // Render revealed step cards
      stepsDeck.replaceChildren();
      for (let i = 0; i < revealedCount; i++) {
        const step = stage.steps[i];
        const isLatest = i === revealedCount - 1;
        stepsDeck.append(this.createAiStepCard(step, isLatest));
      }
    };

    const startAutoReveal = (): void => {
      clearAutoTimers();
      if (isEmptyStage || hasBranches || totalSteps === 0) return;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        revealedCount = totalSteps;
        renderSteps();
        triggerComplete();
        return;
      }

      revealedCount = 0;
      renderSteps();

      const firstDelayMs = 180;
      const stepIntervalMs = 520;
      for (let i = 0; i < totalSteps; i++) {
        const timerId = window.setTimeout(() => {
          revealedCount = i + 1;
          const justRevealed = stage.steps[i];
          this.audio.playPromptBlip();
          renderSteps();
          if (revealedCount >= totalSteps) {
            triggerComplete();
          } else {
            liveStatus.textContent = `Step ${revealedCount} of ${totalSteps} (${justRevealed.who === 'ai' ? 'AI' : 'Me'}): ${justRevealed.text}`;
          }
        }, firstDelayMs + i * stepIntervalMs);
        autoRevealTimers.push(timerId);
      }
    };

    let firstBranchBtn: HTMLButtonElement | undefined;

    if (hasBranches) {
      let activeBranch: AiWorkflowBranch | null = null;
      let lastBranchId: string | null = null;
      const visitedBranches = new Set<string>();

      const branchHost = document.createElement('div');
      branchHost.className = 'ai-branch-host';

      const renderBranchView = (): void => {
        branchHost.replaceChildren();
        body.scrollTop = 0;

        if (!activeBranch) {
          const chooser = document.createElement('div');
          chooser.className = 'ai-branch-chooser';

          const question = document.createElement('h3');
          question.className = 'ai-branch-question';
          question.textContent = stage.branchPrompt ?? 'Choose your user group';

          const grid = document.createElement('div');
          grid.className = 'ai-branch-grid';

          let focusTarget: HTMLButtonElement | undefined;

          branches.forEach((branch, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'ai-branch-btn';
            btn.setAttribute(
              'aria-label',
              `${branch.label} (${branch.steps.length} steps)`,
            );

            const iconWrap = document.createElement('span');
            iconWrap.className = 'ai-branch-icon-wrap';
            iconWrap.append(this.createAiBranchIcon(branch.id));

            const title = document.createElement('span');
            title.className = 'ai-branch-btn-title';
            title.textContent = branch.label;

            const meta = document.createElement('span');
            meta.className = 'ai-branch-btn-meta';
            meta.textContent = visitedBranches.has(branch.id)
              ? `${branch.steps.length} steps · ✓ Viewed`
              : `${branch.steps.length} steps · Open →`;

            btn.append(iconWrap, title, meta);
            btn.addEventListener('click', () => {
              activeBranch = branch;
              lastBranchId = branch.id;
              visitedBranches.add(branch.id);
              this.audio.playInteract();
              renderBranchView();
              triggerComplete();
              liveStatus.textContent = `${branch.label} selected. Showing ${branch.steps.length} steps.`;
            });

            if (idx === 0) {
              firstBranchBtn = btn;
            }
            if (lastBranchId === branch.id) {
              focusTarget = btn;
            }
            grid.append(btn);
          });

          chooser.append(question, grid);
          branchHost.append(chooser);

          if (focusTarget) {
            focusTarget.focus();
          }
        } else {
          const branch = activeBranch;
          const detail = document.createElement('div');
          detail.className = 'ai-branch-detail';

          const topBar = document.createElement('div');
          topBar.className = 'ai-branch-topbar';

          const backBtn = document.createElement('button');
          backBtn.type = 'button';
          backBtn.className = 'btn-secondary ai-branch-back-btn';
          backBtn.textContent = '← Back';
          backBtn.setAttribute('aria-label', 'Back to Choose your user group');
          backBtn.addEventListener('click', () => {
            activeBranch = null;
            this.audio.playPromptBlip();
            renderBranchView();
            liveStatus.textContent = 'Returned to Choose your user group.';
          });

          const groupBadge = document.createElement('span');
          groupBadge.className = 'ai-branch-active-label';
          groupBadge.textContent = `${branch.label} · ${branch.steps.length} steps`;

          topBar.append(backBtn, groupBadge);

          const branchList = document.createElement('ol');
          branchList.className = 'ai-steps-deck';
          branchList.setAttribute('aria-label', `${branch.label} steps`);
          branch.steps.forEach((step) => {
            branchList.append(this.createAiStepCard(step, true));
          });

          detail.append(topBar, branchList);
          branchHost.append(detail);
          backBtn.focus();
        }
      };

      renderBranchView();
      stepsColumn.append(branchHost);
    } else if (isEmptyStage) {
      // Fallback for any stage with empty steps and no branches
      stepsColumn.classList.add('ai-steps-column--empty');
      triggerComplete();
    } else {
      stepsColumn.append(progressStrip, stepsDeck);
      startAutoReveal();
    }

    // Optional Proof block ("Where I used this") — strictly hidden when proof is null
    if (stage.proof) {
      const proof = stage.proof;
      const proofCard = document.createElement('div');
      proofCard.className = 'ai-proof-card';

      const proofLabel = document.createElement('span');
      proofLabel.className = 'story-section-label';
      proofLabel.textContent = 'Where I used this';

      const proofRow = document.createElement('div');
      proofRow.className = 'ai-proof-row';

      const proofMeta = document.createElement('div');
      proofMeta.className = 'ai-proof-meta';

      const proofTitle = document.createElement('strong');
      proofTitle.className = 'ai-proof-project';
      proofTitle.textContent = proof.project;
      proofMeta.append(proofTitle);

      if (proof.note) {
        const proofNote = document.createElement('p');
        proofNote.className = 'ai-proof-note';
        proofNote.textContent = proof.note;
        proofMeta.append(proofNote);
      }

      proofRow.append(proofMeta);

      if (proof.url) {
        const proofBtn = document.createElement('button');
        proofBtn.type = 'button';
        proofBtn.className = 'btn-secondary ai-proof-btn';
        proofBtn.textContent = 'Open project ↗';
        proofBtn.addEventListener('click', () => {
          this.audio.playInteract();
          openUrlPip({
            title: proof.project,
            url: proof.url,
            badge: 'PROJECT',
          });
        });
        proofRow.append(proofBtn);
      }

      proofCard.append(proofLabel, proofRow);
      stepsColumn.append(proofCard);
    }

    body.append(stepsColumn);

    // Stage 5 Signature Moment: Interactive Pixel-Wireframe Design Studio
    if (isDesignStage) {
      body.append(this.buildAiDesignWorkbench(liveStatus));
    }

    footerProgress.append(dotsWrap, countLabel);
    footer.append(footerProgress, footerActions);
    renderFooter();

    root.append(body, footer);

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'ArrowLeft') {
        if (stageIndex > 0) {
          event.preventDefault();
          this.audio.playPromptBlip();
          this.open({ kind: 'ai', stage: stages[stageIndex - 1] });
        }
        return;
      }
      if (event.key === 'ArrowRight') {
        if (stageIndex >= 0 && stageIndex < totalStages - 1) {
          event.preventDefault();
          this.audio.playPromptBlip();
          this.open({ kind: 'ai', stage: stages[stageIndex + 1] });
        }
        return;
      }
    };

    const initialFocus = hasBranches ? firstBranchBtn : undefined;

    return { element: root, onKey, onCleanup: clearAutoTimers, initialFocus };
  }

  /**
   * Stage 5 ("Design exploration") Signature Interactive Moment:
   * Generic pixel-wireframe "My first concept" + 3 toggleable "AI directions" + "Combine" merge view.
   */
  private buildAiDesignWorkbench(liveStatus: HTMLElement): HTMLElement {
    type DirectionId = 'grid' | 'rail' | 'dock';

    interface DirectionDef {
      readonly id: DirectionId;
      readonly label: string;
      readonly partName: string;
    }

    const directions: readonly DirectionDef[] = [
      { id: 'grid', label: 'AI Direction A', partName: 'Card grid' },
      { id: 'rail', label: 'AI Direction B', partName: 'Side rail' },
      { id: 'dock', label: 'AI Direction C', partName: 'Action dock' },
    ];

    const selected = new Set<DirectionId>();
    let combinedParts: DirectionId[] | null = null;

    const lab = document.createElement('section');
    lab.className = 'ai-design-lab';
    lab.setAttribute('aria-label', 'Design exploration interactive studio');

    const labHeader = document.createElement('div');
    labHeader.className = 'ai-design-lab-head';

    const labTag = document.createElement('span');
    labTag.className = 'story-section-label';
    labTag.textContent = 'Interactive Studio';

    const labTitle = document.createElement('h3');
    labTitle.className = 'ai-design-lab-title';
    labTitle.textContent = 'Make, compare, combine';

    const labSub = document.createElement('p');
    labSub.className = 'ai-design-lab-sub';
    labSub.textContent =
      'Start from my first concept, toggle the strongest parts from the AI directions, then press Combine.';

    labHeader.append(labTag, labTitle, labSub);

    // 1. My first concept (base foundation)
    const conceptCard = document.createElement('div');
    conceptCard.className = 'ai-wire-concept';

    const conceptTop = document.createElement('div');
    conceptTop.className = 'ai-wire-card-head';
    const conceptBadge = document.createElement('span');
    conceptBadge.className = 'ai-actor-pill ai-actor-pill--me';
    conceptBadge.append(this.createAiActorIcon('me'), document.createTextNode('ME'));
    const conceptLabel = document.createElement('strong');
    conceptLabel.className = 'ai-wire-label';
    conceptLabel.textContent = 'My first concept';
    conceptTop.append(conceptBadge, conceptLabel);

    const conceptBody = document.createElement('div');
    conceptBody.className = 'ai-wire-concept-row';
    conceptBody.append(this.createPixelWireframeSvg('concept'));

    const conceptCaption = document.createElement('p');
    conceptCaption.className = 'ai-wire-caption';
    conceptCaption.textContent =
      'Unfiltered starting layout: clean header, focused hero, and single primary call to action.';
    conceptBody.append(conceptCaption);
    conceptCard.append(conceptTop, conceptBody);

    // 2. Three toggleable AI directions
    const dirHeadingRow = document.createElement('div');
    dirHeadingRow.className = 'ai-dir-head-row';

    const dirLabel = document.createElement('span');
    dirLabel.className = 'ai-dir-section-title';
    dirLabel.textContent = 'AI directions (toggle parts to keep)';

    const pickedCountEl = document.createElement('span');
    pickedCountEl.className = 'ai-picked-count';
    pickedCountEl.textContent = '0 of 3 picked';

    dirHeadingRow.append(dirLabel, pickedCountEl);

    const dirGrid = document.createElement('div');
    dirGrid.className = 'ai-dir-grid';

    // 3. Action bar & combined output
    const actionBar = document.createElement('div');
    actionBar.className = 'ai-combine-bar';

    const combineBtn = document.createElement('button');
    combineBtn.type = 'button';
    combineBtn.className = 'btn-primary ai-combine-btn';
    combineBtn.textContent = 'Combine into my iteration';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn-secondary ai-reset-btn';
    resetBtn.textContent = 'Reset';

    const combineHint = document.createElement('p');
    combineHint.className = 'ai-combine-hint';

    actionBar.append(combineBtn, resetBtn);

    const resultSlot = document.createElement('div');
    resultSlot.className = 'ai-combined-slot';
    resultSlot.hidden = true;

    const dirButtons = new Map<DirectionId, HTMLButtonElement>();

    const syncWorkbench = (): void => {
      pickedCountEl.textContent = `${selected.size} of ${directions.length} picked`;
      combineBtn.disabled = selected.size === 0;
      combineHint.textContent =
        selected.size === 0
          ? 'Pick at least one AI direction above, then press Combine.'
          : '';
      combineHint.hidden = selected.size > 0;

      for (const dir of directions) {
        const btn = dirButtons.get(dir.id);
        if (!btn) continue;
        const isOn = selected.has(dir.id);
        btn.classList.toggle('is-picked', isOn);
        btn.setAttribute('aria-pressed', String(isOn));
        const chip = btn.querySelector<HTMLElement>('.ai-dir-check');
        if (chip) {
          chip.textContent = isOn ? '✓ Picked' : '+ Pick part';
        }
      }

      if (combinedParts && combinedParts.length > 0) {
        resultSlot.hidden = false;
        resultSlot.replaceChildren();

        const mergedCard = document.createElement('div');
        mergedCard.className = 'ai-merged-card is-entering';

        const mergedHead = document.createElement('div');
        mergedHead.className = 'ai-wire-card-head';

        const meBadge = document.createElement('span');
        meBadge.className = 'ai-actor-pill ai-actor-pill--me';
        meBadge.append(this.createAiActorIcon('me'), document.createTextNode('ME'));

        const mergedTitle = document.createElement('strong');
        mergedTitle.className = 'ai-wire-label';
        mergedTitle.textContent = 'My combined iteration';

        const mergedStamp = document.createElement('span');
        mergedStamp.className = 'ai-merged-stamp';
        mergedStamp.textContent = 'MERGED';

        mergedHead.append(meBadge, mergedTitle, mergedStamp);

        const mergedRow = document.createElement('div');
        mergedRow.className = 'ai-merged-row';
        mergedRow.append(this.createPixelWireframeSvg('combined', combinedParts));

        const summary = document.createElement('div');
        summary.className = 'ai-merged-summary';

        const summaryTitle = document.createElement('p');
        summaryTitle.className = 'ai-merged-parts-title';
        summaryTitle.textContent = 'Combined from:';

        const chipsList = document.createElement('ul');
        chipsList.className = 'ai-merged-chips';

        const baseLi = document.createElement('li');
        baseLi.className = 'ai-merged-chip ai-merged-chip--me';
        baseLi.textContent = 'My first concept';
        chipsList.append(baseLi);

        for (const id of combinedParts) {
          const def = directions.find((d) => d.id === id);
          if (!def) continue;
          const li = document.createElement('li');
          li.className = 'ai-merged-chip ai-merged-chip--ai';
          li.textContent = `+ ${def.partName}`;
          chipsList.append(li);
        }

        summary.append(summaryTitle, chipsList);
        mergedRow.append(summary);
        mergedCard.append(mergedHead, mergedRow);
        resultSlot.append(mergedCard);
      } else {
        resultSlot.hidden = true;
        resultSlot.replaceChildren();
      }
    };

    for (const dir of directions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-dir-card';
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute(
        'aria-label',
        `${dir.label}: toggle ${dir.partName}`,
      );

      const top = document.createElement('div');
      top.className = 'ai-dir-card-top';
      const badge = document.createElement('span');
      badge.className = 'ai-actor-pill ai-actor-pill--ai ai-actor-pill--sm';
      badge.append(this.createAiActorIcon('ai'), document.createTextNode('AI'));
      const check = document.createElement('span');
      check.className = 'ai-dir-check';
      check.textContent = '+ Pick part';
      top.append(badge, check);

      const svg = this.createPixelWireframeSvg(dir.id);

      const name = document.createElement('span');
      name.className = 'ai-dir-name';
      name.textContent = dir.label;

      const part = document.createElement('span');
      part.className = 'ai-dir-part';
      part.textContent = dir.partName;

      btn.append(top, svg, name, part);
      btn.addEventListener('click', () => {
        if (selected.has(dir.id)) {
          selected.delete(dir.id);
        } else {
          selected.add(dir.id);
        }
        this.audio.playPromptBlip();
        syncWorkbench();
        liveStatus.textContent = `${dir.partName} ${selected.has(dir.id) ? 'selected' : 'deselected'}. ${selected.size} of ${directions.length} parts picked.`;
      });

      dirButtons.set(dir.id, btn);
      dirGrid.append(btn);
    }

    combineBtn.addEventListener('click', () => {
      if (selected.size === 0) return;
      combinedParts = directions
        .map((d) => d.id)
        .filter((id) => selected.has(id));
      this.audio.playInteract();
      syncWorkbench();
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultSlot.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'nearest',
      });
      const labels = combinedParts
        .map((id) => directions.find((d) => d.id === id)?.partName ?? id)
        .join(', ');
      liveStatus.textContent = `Combined my first concept with ${labels} into one iteration.`;
    });

    resetBtn.addEventListener('click', () => {
      selected.clear();
      combinedParts = null;
      this.audio.playPromptBlip();
      syncWorkbench();
      liveStatus.textContent = 'Design studio reset.';
    });

    syncWorkbench();
    lab.append(
      labHeader,
      conceptCard,
      dirHeadingRow,
      dirGrid,
      actionBar,
      combineHint,
      resultSlot,
    );
    return lab;
  }

  /** Generic Art-Bible pixel-wireframe illustrations for Stage 5 (no real client screens). */
  private createPixelWireframeSvg(
    variant: 'concept' | 'grid' | 'rail' | 'dock' | 'combined',
    parts: readonly ('grid' | 'rail' | 'dock')[] = [],
  ): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 64 44');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('ai-wire-svg');

    const rect = (x: number, y: number, w: number, h: number, fill: string): void => {
      const el = document.createElementNS(ns, 'rect');
      el.setAttribute('x', String(x));
      el.setAttribute('y', String(y));
      el.setAttribute('width', String(w));
      el.setAttribute('height', String(h));
      el.setAttribute('fill', fill);
      svg.append(el);
    };

    // Screen frame
    rect(0, 0, 64, 44, PALETTE.INK);
    rect(2, 2, 60, 40, PALETTE.WARM_CREAM);
    // Top window chrome bar
    rect(2, 2, 60, 6, PALETTE.LIGHT_STONE);
    rect(2, 8, 60, 1, PALETTE.INK);
    rect(4, 4, 2, 2, PALETTE.CORAL);
    rect(8, 4, 2, 2, PALETTE.HAIR_YELLOW);
    rect(12, 4, 2, 2, PALETTE.MINT);

    if (variant === 'concept') {
      // Minimal unfiltered starting wireframe: headline + single focus block + CTA
      rect(8, 12, 28, 3, PALETTE.INK);
      rect(8, 17, 48, 11, PALETTE.WHITE);
      rect(8, 17, 48, 1, PALETTE.SAGE);
      rect(8, 28, 48, 1, PALETTE.SAGE);
      rect(11, 20, 22, 2, PALETTE.LUSH_GREEN);
      rect(11, 24, 34, 2, PALETTE.MID_STONE);
      rect(8, 32, 18, 6, PALETTE.LUSH_GREEN);
      rect(11, 34, 12, 2, PALETTE.WHITE);
    } else if (variant === 'grid') {
      // AI Direction A: 2x2 modular card grid
      rect(6, 11, 24, 12, PALETTE.INDIGO_LIGHT);
      rect(6, 11, 24, 2, PALETTE.INDIGO);
      rect(9, 16, 14, 2, PALETTE.INK);
      rect(34, 11, 24, 12, PALETTE.INDIGO_LIGHT);
      rect(34, 11, 24, 2, PALETTE.INDIGO);
      rect(37, 16, 14, 2, PALETTE.INK);
      rect(6, 26, 24, 12, PALETTE.INDIGO_LIGHT);
      rect(6, 26, 24, 2, PALETTE.INDIGO);
      rect(9, 31, 14, 2, PALETTE.INK);
      rect(34, 26, 24, 12, PALETTE.INDIGO_LIGHT);
      rect(34, 26, 24, 2, PALETTE.INDIGO);
      rect(37, 31, 14, 2, PALETTE.INK);
    } else if (variant === 'rail') {
      // AI Direction B: Sticky left side rail + detail pane
      rect(2, 9, 15, 33, PALETTE.INDIGO_LIGHT);
      rect(17, 9, 1, 33, PALETTE.INDIGO);
      rect(5, 13, 9, 2, PALETTE.INDIGO);
      rect(5, 18, 9, 2, PALETTE.INK);
      rect(5, 23, 9, 2, PALETTE.INK);
      rect(5, 28, 7, 2, PALETTE.MID_STONE);
      rect(22, 13, 34, 4, PALETTE.INK);
      rect(22, 20, 34, 14, PALETTE.WHITE);
      rect(25, 23, 24, 2, PALETTE.MID_STONE);
      rect(25, 27, 18, 2, PALETTE.MID_STONE);
    } else if (variant === 'dock') {
      // AI Direction C: Content frame + sticky bottom action dock
      rect(8, 12, 48, 16, PALETTE.WHITE);
      rect(12, 16, 28, 3, PALETTE.INK);
      rect(12, 22, 36, 2, PALETTE.MID_STONE);
      // Sticky bottom action pill dock
      rect(8, 32, 48, 8, PALETTE.INDIGO);
      rect(11, 34, 10, 4, PALETTE.WHITE);
      rect(24, 34, 10, 4, PALETTE.INDIGO_LIGHT);
      rect(37, 34, 16, 4, PALETTE.MINT_LIGHT);
    } else {
      // Combined iteration: dynamically layers chosen parts onto My First Concept
      const hasRail = parts.includes('rail');
      const hasGrid = parts.includes('grid');
      const hasDock = parts.includes('dock');

      const contentLeft = hasRail ? 18 : 6;
      const contentW = hasRail ? 42 : 52;
      const contentBottom = hasDock ? 31 : 39;

      // Side rail layer (if picked)
      if (hasRail) {
        rect(2, 9, 13, 33, PALETTE.INDIGO_LIGHT);
        rect(15, 9, 1, 33, PALETTE.INDIGO);
        rect(4, 12, 9, 2, PALETTE.INDIGO);
        rect(4, 17, 9, 2, PALETTE.INK);
        rect(4, 22, 7, 2, PALETTE.INK);
      }

      // Concept header foundation (always present from My First Concept)
      rect(contentLeft, 11, Math.min(26, contentW - 4), 3, PALETTE.INK);
      rect(contentLeft, 15, contentW, 1, PALETTE.LUSH_GREEN);

      // Middle content: modular card grid (if picked) OR focused concept block
      if (hasGrid) {
        const halfW = Math.floor((contentW - 4) / 2);
        const cardH = hasDock ? 6 : 9;
        rect(contentLeft, 18, halfW, cardH, PALETTE.INDIGO_LIGHT);
        rect(contentLeft, 18, halfW, 2, PALETTE.INDIGO);
        rect(contentLeft + halfW + 4, 18, halfW, cardH, PALETTE.INDIGO_LIGHT);
        rect(contentLeft + halfW + 4, 18, halfW, 2, PALETTE.INDIGO);
        if (!hasDock) {
          rect(contentLeft, 29, halfW, cardH, PALETTE.WHITE);
          rect(contentLeft, 29, halfW, 2, PALETTE.LUSH_GREEN);
          rect(contentLeft + halfW + 4, 29, halfW, cardH, PALETTE.WHITE);
          rect(contentLeft + halfW + 4, 29, halfW, 2, PALETTE.LUSH_GREEN);
        } else {
          rect(contentLeft, 26, contentW, 3, PALETTE.WHITE);
        }
      } else {
        const boxH = Math.max(8, contentBottom - 20);
        rect(contentLeft, 18, contentW, boxH, PALETTE.WHITE);
        rect(contentLeft + 3, 21, Math.floor(contentW * 0.65), 2, PALETTE.LUSH_GREEN);
        if (boxH >= 12) {
          rect(contentLeft + 3, 25, Math.floor(contentW * 0.45), 2, PALETTE.MID_STONE);
        }
      }

      // Bottom action dock (if picked) OR concept primary CTA
      if (hasDock) {
        rect(contentLeft, 33, contentW, 7, PALETTE.INDIGO);
        rect(contentLeft + 3, 35, 10, 3, PALETTE.WHITE);
        rect(contentLeft + contentW - 15, 35, 12, 3, PALETTE.MINT_LIGHT);
      } else if (!hasGrid) {
        rect(contentLeft, 33, 18, 5, PALETTE.LUSH_GREEN);
        rect(contentLeft + 3, 35, 12, 1, PALETTE.WHITE);
      }
    }

    return svg;
  }

  private renderAiFinalePanel(): HTMLElement {
    const root = document.createElement('div');
    root.className = 'ai-stage-shell ai-finale-shell';

    const header = document.createElement('div');
    header.className = 'ai-stage-header';

    const headerMain = document.createElement('div');
    headerMain.className = 'ai-stage-header-main';

    const tag = document.createElement('span');
    tag.className = 'panel-tag ai-stage-tag';
    tag.textContent = 'HOW I USE AI · 6 / 6 COMPLETE';

    const titleEl = document.createElement('h2');
    titleEl.id = 'panel-title';
    titleEl.className = 'ai-finale-headline';
    titleEl.textContent = CONTENT.aiWorkflow.headline;

    headerMain.append(tag, titleEl);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'panel-close';
    closeBtn.setAttribute('aria-label', 'Close panel');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());

    header.append(headerMain, closeBtn);
    root.append(header);

    const body = document.createElement('div');
    body.className = 'ai-finale-body';

    // Lit pixel monitor centerpiece
    const heroCard = document.createElement('div');
    heroCard.className = 'ai-finale-hero';

    if (this.assets.has('ai.monitor.lit.0')) {
      const monitorWrap = document.createElement('div');
      monitorWrap.className = 'ai-finale-monitor-wrap';
      const monitorImg = document.createElement('img');
      monitorImg.src = this.assets.getDataUrlForSprite('ai.monitor.lit.0');
      monitorImg.alt = 'Lit workshop main monitor';
      monitorImg.width = 132;
      monitorImg.height = 72;
      monitorImg.className = 'ai-finale-monitor-img';
      monitorWrap.append(monitorImg);
      heroCard.append(monitorWrap);
    }

    // Legend summary row (ME vs AI verbatim)
    const legendRow = document.createElement('div');
    legendRow.className = 'ai-finale-legend';

    const meBox = document.createElement('div');
    meBox.className = 'ai-legend-card ai-legend-card--me';
    const mePill = document.createElement('span');
    mePill.className = 'ai-actor-pill ai-actor-pill--me';
    mePill.append(this.createAiActorIcon('me'), document.createTextNode('ME'));
    const meDesc = document.createElement('p');
    meDesc.className = 'ai-legend-desc';
    meDesc.textContent = CONTENT.aiWorkflow.legend.me;
    meBox.append(mePill, meDesc);

    const aiBox = document.createElement('div');
    aiBox.className = 'ai-legend-card ai-legend-card--ai';
    const aiPill = document.createElement('span');
    aiPill.className = 'ai-actor-pill ai-actor-pill--ai';
    aiPill.append(this.createAiActorIcon('ai'), document.createTextNode('AI'));
    const aiDesc = document.createElement('p');
    aiDesc.className = 'ai-legend-desc';
    aiDesc.textContent = CONTENT.aiWorkflow.legend.ai;
    aiBox.append(aiPill, aiDesc);

    legendRow.append(meBox, aiBox);
    heroCard.append(legendRow);

    // 6-stage evolved brief journey strip
    const trail = document.createElement('ol');
    trail.className = 'ai-finale-trail';
    CONTENT.aiWorkflow.stages.forEach((st, idx) => {
      const li = document.createElement('li');
      li.className = 'ai-finale-trail-item';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-finale-trail-btn';
      btn.setAttribute('aria-label', `Revisit Stage ${st.number}: ${st.name}`);

      const spriteKey = `ai.brief.${Math.min(5, idx)}`;
      if (this.assets.has(spriteKey)) {
        const img = document.createElement('img');
        img.src = this.assets.getDataUrlForSprite(spriteKey);
        img.alt = '';
        img.width = 28;
        img.height = 28;
        img.className = 'ai-finale-brief-img';
        btn.append(img);
      }

      const num = document.createElement('span');
      num.className = 'ai-finale-trail-num';
      num.textContent = `0${st.number}`;

      const name = document.createElement('span');
      name.className = 'ai-finale-trail-name';
      name.textContent = st.name;

      btn.append(num, name);
      btn.addEventListener('click', () => {
        this.audio.playPromptBlip();
        this.open({ kind: 'ai', stage: st });
      });

      li.append(btn);
      trail.append(li);
    });

    // Primary CTA row: Next: My Work & Contact
    const ctaRow = document.createElement('div');
    ctaRow.className = 'ai-finale-ctas';

    if (this.hostHooks.onGoToWork) {
      const workBtn = document.createElement('button');
      workBtn.type = 'button';
      workBtn.className = 'btn-primary ai-finale-btn';
      workBtn.textContent = 'Next: My Work →';
      workBtn.addEventListener('click', () => {
        this.audio.playInteract();
        this.hostHooks.onGoToWork?.();
      });
      ctaRow.append(workBtn);
    }

    const contactSection = CONTENT.about.roomSections.find(
      (s) => s.contentKind === 'contact',
    );
    if (contactSection) {
      const contactBtn = document.createElement('button');
      contactBtn.type = 'button';
      contactBtn.className = 'btn-secondary ai-finale-btn';
      contactBtn.textContent = 'Contact';
      contactBtn.addEventListener('click', () => {
        this.audio.playInteract();
        this.open({ kind: 'about', section: contactSection });
      });
      ctaRow.append(contactBtn);
    }

    body.append(heroCard, trail, ctaRow);

    const footer = document.createElement('div');
    footer.className = 'story-footer ai-stage-footer';

    const footerLeft = document.createElement('span');
    footerLeft.className = 'ai-footer-count';
    footerLeft.textContent = `Stages ${this.companions.getCompletedAiStagesCount()}/${CONTENT.aiWorkflow.stages.length}`;

    const escHint = document.createElement('span');
    escHint.className = 'story-esc-hint';
    escHint.innerHTML = '<kbd>Esc</kbd> to return to room';

    footer.append(footerLeft, escHint);
    root.append(body, footer);
    return root;
  }

  /* --- 4. Pet Shop & Farm Mount Shop Renderers --- */

  private renderPetShopPanel(pet: PetDef): HTMLElement {
    const root = document.createElement('div');
    const owned = this.companions.isPetOwned(pet.id);
    const isEquipped = this.companions.getEquippedPet() === pet.id;
    const coins = this.companions.getCoins();

    root.append(
      this.createHeader(
        pet.name,
        owned ? 'Adopted companion · Follows you everywhere' : `Price: ${pet.price} Coins`,
        'PET SHOP',
      ),
    );

    const body = document.createElement('div');
    body.className = 'panel-body';

    const preview = document.createElement('div');
    preview.className = 'shop-preview-card';
    const img = document.createElement('img');
    img.className = 'shop-preview-img';
    img.src = this.assets.getDataUrlForSprite(`pet.${pet.id}.right.0`);
    img.alt = `${pet.name} pixel sprite`;

    const info = document.createElement('div');
    info.className = 'shop-preview-info';
    const desc = document.createElement('p');
    desc.className = 'panel-copy';
    desc.textContent = pet.description;
    const wallet = document.createElement('span');
    wallet.className = 'shop-wallet';
    wallet.textContent = `Your Wallet: ${coins} Coins`;
    info.append(desc, wallet);
    preview.append(img, info);
    body.append(preview);

    const errorEl = document.createElement('p');
    errorEl.className = 'shop-error';
    errorEl.hidden = true;
    body.append(errorEl);

    const actions = document.createElement('div');
    actions.className = 'panel-actions';

    const hint = document.createElement('span');
    hint.className = 'panel-hint';
    hint.textContent = isEquipped
      ? 'Currently following you everywhere!'
      : 'Collect coins in the village or inspect portfolio rooms.';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = isEquipped ? 'btn-secondary' : 'btn-primary';
    if (isEquipped) {
      btn.textContent = 'Put Away Pet';
    } else if (owned) {
      btn.textContent = 'Call Pet to Follow';
    } else {
      btn.textContent = `Adopt for ${pet.price} Coins`;
      if (coins < pet.price) {
        btn.disabled = true;
      }
    }

    btn.addEventListener('click', () => {
      const res = this.companions.buyOrEquipPet(pet.id);
      if (!res.ok && res.reason) {
        errorEl.textContent = res.reason;
        errorEl.hidden = false;
        return;
      }
      this.dialog.replaceChildren(this.renderPetShopPanel(pet));
      const nextBtn = this.dialog.querySelector<HTMLElement>('.panel-actions button');
      nextBtn?.focus();
    });

    actions.append(hint, btn);
    root.append(body, actions);
    return root;
  }

  private renderMountShopPanel(mount: MountDef): HTMLElement {
    const root = document.createElement('div');
    const owned = this.companions.isMountOwned(mount.id);
    const isEquipped = this.companions.getEquippedMount() === mount.id;
    const coins = this.companions.getCoins();

    root.append(
      this.createHeader(
        mount.name,
        owned
          ? `Owned mount · ${COMPANIONS.MOUNT_SPEED_MULTIPLIER}x Village Speed`
          : `Price: ${mount.price} Coins · ${COMPANIONS.MOUNT_SPEED_MULTIPLIER}x Village Speed`,
        'THE FARM',
      ),
    );

    const body = document.createElement('div');
    body.className = 'panel-body';

    const preview = document.createElement('div');
    preview.className = 'shop-preview-card';
    const img = document.createElement('img');
    img.className = 'shop-preview-img shop-preview-mount';
    img.src = this.assets.getDataUrlForSprite(`mount.${mount.id}.right.0`);
    img.alt = `${mount.name} pixel sprite`;

    const info = document.createElement('div');
    info.className = 'shop-preview-info';
    const desc = document.createElement('p');
    desc.className = 'panel-copy';
    desc.textContent = mount.description;
    const wallet = document.createElement('span');
    wallet.className = 'shop-wallet';
    wallet.textContent = `Your Wallet: ${coins} Coins`;
    info.append(desc, wallet);
    preview.append(img, info);
    body.append(preview);

    const errorEl = document.createElement('p');
    errorEl.className = 'shop-error';
    errorEl.hidden = true;
    body.append(errorEl);

    const actions = document.createElement('div');
    actions.className = 'panel-actions';

    const hint = document.createElement('span');
    hint.className = 'panel-hint';
    hint.textContent = isEquipped
      ? 'Mounted outside! Press R in the Village to hop off/on.'
      : 'Rides in the Village and auto-parks outside house doors.';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = isEquipped ? 'btn-secondary' : 'btn-primary';
    if (isEquipped) {
      btn.textContent = 'Stable Mount';
    } else if (owned) {
      btn.textContent = 'Equip & Ride Outside';
    } else {
      btn.textContent = `Buy Mount for ${mount.price} Coins`;
      if (coins < mount.price) {
        btn.disabled = true;
      }
    }

    btn.addEventListener('click', () => {
      const res = this.companions.buyOrEquipMount(mount.id);
      if (!res.ok && res.reason) {
        errorEl.textContent = res.reason;
        errorEl.hidden = false;
        return;
      }
      this.dialog.replaceChildren(this.renderMountShopPanel(mount));
      const nextBtn = this.dialog.querySelector<HTMLElement>('.panel-actions button');
      nextBtn?.focus();
    });

    actions.append(hint, btn);
    root.append(body, actions);
    return root;
  }

  /* --- 5. Controls Help Renderer --- */

  private renderControlsPanel(): HTMLElement {
    const root = document.createElement('div');
    root.append(this.createHeader('Controls', 'How to explore the village', 'HELP'));

    const list = document.createElement('ul');
    list.className = 'controls-list';

    const rows: readonly [string, string][] = [
      ['WASD / Arrow Keys', 'Move around the village & interiors'],
      ['E', 'Enter a house, inspect a prop, or browse a shop'],
      ['R', 'Mount or dismount your equipped farm animal'],
      ['← / → (in panel)', 'Browse project screenshots in the carousel'],
      ['Enter', 'Start from the title screen'],
      ['Esc', 'Close open panel first, then exit room'],
      ['Door Mat', 'Walk onto the mat to return to the village'],
    ];

    for (const [keys, desc] of rows) {
      const li = document.createElement('li');
      const keySpan = document.createElement('span');
      keySpan.className = 'controls-key';
      keySpan.textContent = keys;
      const descSpan = document.createElement('span');
      descSpan.textContent = desc;
      li.append(keySpan, descSpan);
      list.append(li);
    }

    root.append(list);

    // Master Volume & Sound Toggle section
    const audioBox = document.createElement('section');
    audioBox.className = 'panel-audio-box';
    audioBox.setAttribute('aria-label', 'Audio settings');

    const audioRow = document.createElement('div');
    audioRow.className = 'panel-audio-row';

    const volLabel = document.createElement('label');
    volLabel.className = 'panel-audio-label';
    volLabel.htmlFor = 'panel-master-volume';
    volLabel.textContent = 'Master Volume';

    const volValue = document.createElement('span');
    volValue.className = 'panel-audio-value';
    volValue.textContent = `${Math.round(this.audio.getVolume() * 100)}%`;

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'panel-audio-mute';
    const syncMuteBtn = (): void => {
      const muted = this.audio.isMuted();
      muteBtn.textContent = muted ? 'Sound: OFF' : 'Sound: ON';
      muteBtn.setAttribute('aria-pressed', String(!muted));
      muteBtn.classList.toggle('is-on', !muted);
    };
    syncMuteBtn();

    muteBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.toggleMute();
      syncMuteBtn();
      if (!this.audio.isMuted()) {
        this.audio.playSelect();
      }
    });

    audioRow.append(volLabel, volValue, muteBtn);

    const slider = document.createElement('input');
    slider.id = 'panel-master-volume';
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.step = '5';
    slider.value = String(Math.round(this.audio.getVolume() * 100));
    slider.className = 'panel-volume-slider';
    slider.setAttribute('aria-label', 'Master volume percentage');
    slider.addEventListener('input', () => {
      const pct = Number(slider.value);
      volValue.textContent = `${pct}%`;
      this.audio.unlock();
      if (this.audio.isMuted() && pct > 0) {
        this.audio.setMuted(false);
        syncMuteBtn();
      }
      this.audio.setVolume(pct / 100);
    });
    slider.addEventListener('change', () => {
      if (!this.audio.isMuted()) {
        this.audio.playSelect();
      }
    });

    audioBox.append(audioRow, slider);
    root.append(audioBox);

    const showReplayGreeting = Boolean(
      this.hostHooks.onReplayGreeting && this.hostHooks.canReplayGreeting?.(),
    );

    if (this.hostHooks.onReplayIntro || showReplayGreeting) {
      const actions = document.createElement('div');
      actions.className = 'panel-actions controls-replay-actions';

      if (showReplayGreeting) {
        const replayGreetingBtn = document.createElement('button');
        replayGreetingBtn.type = 'button';
        replayGreetingBtn.className = 'btn-primary controls-replay-btn';
        replayGreetingBtn.textContent = 'Replay greeting';
        replayGreetingBtn.addEventListener('click', () => {
          this.audio.playInteract();
          this.hostHooks.onReplayGreeting?.();
        });
        actions.append(replayGreetingBtn);
      }

      if (this.hostHooks.onReplayIntro) {
        const replayBtn = document.createElement('button');
        replayBtn.type = 'button';
        replayBtn.className = 'btn-secondary controls-replay-btn';
        replayBtn.textContent = 'Replay intro';
        replayBtn.addEventListener('click', () => {
          this.audio.playInteract();
          this.hostHooks.onReplayIntro?.();
        });
        actions.append(replayBtn);
      }

      root.append(actions);
    }

    return root;
  }

  /* --- Shared Helpers --- */

  private createCopyBlock(headingText: string, text: string): HTMLElement {
    const block = document.createElement('div');
    block.className = 'panel-block';

    const h3 = document.createElement('h3');
    h3.className = 'panel-section-heading';
    h3.textContent = headingText;

    const p = document.createElement('p');
    p.className = 'panel-copy';
    p.textContent = text;
    if (text.includes('TODO:')) {
      p.classList.add('is-todo');
    }

    block.append(h3, p);
    return block;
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
