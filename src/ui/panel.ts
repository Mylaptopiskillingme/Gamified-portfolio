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
  AiWorkflowStage,
  CONTENT,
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
  private readonly readQuestIds = new Set<string>();

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.openState) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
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

    this.extraKeyHandler = null;
    this.previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const { accent, content, onKey, wideStory, fixedQuest } = this.buildContent(request);
    this.extraKeyHandler = onKey ?? null;

    this.dialog.classList.toggle('panel-dialog--story', Boolean(wideStory));
    this.dialog.classList.toggle('panel-dialog--quest', Boolean(fixedQuest));
    this.dialog.style.setProperty('--panel-accent', accent);
    this.dialog.replaceChildren(content);

    this.backdrop.hidden = false;
    this.backdrop.classList.remove('is-closing');
    // Force reflow so open animation always triggers cleanly
    void this.backdrop.offsetWidth;
    this.backdrop.classList.add('is-open');

    this.openState = true;
    this.onToggleOpen(true);

    const focusables = this.getFocusables();
    if (focusables.length > 0) {
      focusables[0].focus();
    } else {
      this.dialog.focus();
    }
  }

  public close(): void {
    if (!this.openState) return;

    this.openState = false;
    this.extraKeyHandler = null;
    this.backdrop.classList.remove('is-open');
    this.backdrop.classList.add('is-closing');
    this.onToggleOpen(false);

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    const finalize = (): void => {
      this.backdrop.hidden = true;
      this.backdrop.classList.remove('is-closing');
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
    wideStory?: boolean;
    fixedQuest?: boolean;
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
        return {
          accent: PALETTE.CORAL,
          content: this.renderAboutSection(request.section),
          wideStory:
            request.section.contentKind === 'bio' ||
            request.section.contentKind === 'skills-tools',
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
      case 'ai':
        return {
          accent: PALETTE.MINT,
          content: this.renderAiStagePanel(request.stage),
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
      return this.renderContactPanel();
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

    // --- Footer: Progress Dots + Esc hint + Next: Skills → ---
    const footer = document.createElement('footer');
    footer.className = 'story-footer';

    const dotsNav = document.createElement('nav');
    dotsNav.className = 'story-dots';
    dotsNav.setAttribute('aria-label', 'About Me sections');

    const roomSections = about.roomSections;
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
      dot.setAttribute('aria-label', `${index + 1} of ${roomSections.length}: ${roomSec.panelTitle}`);
      dot.title = roomSec.panelTitle;
      dot.addEventListener('click', () => {
        if (roomSec.id === section.id) return;
        this.audio.playSelect();
        this.open({ kind: 'about', section: roomSec });
      });
      dotsNav.append(dot);
    });

    const footerRight = document.createElement('div');
    footerRight.className = 'story-footer-actions';

    const escHint = document.createElement('span');
    escHint.className = 'story-esc-hint';
    const kbd = document.createElement('kbd');
    kbd.textContent = 'Esc';
    escHint.append(kbd, document.createTextNode(' to close'));

    const nextSection = roomSections[currentIndex + 1] ?? roomSections[1];
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn-primary story-next-btn';
    nextBtn.textContent = 'Next: Skills →';
    if (nextSection) {
      nextBtn.addEventListener('click', () => {
        this.audio.playInteract();
        this.open({ kind: 'about', section: nextSection });
      });
    }

    footerRight.append(escHint, nextBtn);
    footer.append(dotsNav, footerRight);
    root.append(footer);

    return root;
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

    // --- Footer: 5 Progress Dots + Back: Story + Esc to close + Next: Experience → ---
    const footer = document.createElement('footer');
    footer.className = 'story-footer';

    const dotsNav = document.createElement('nav');
    dotsNav.className = 'story-dots';
    dotsNav.setAttribute('aria-label', 'About Me sections');

    const roomSections = about.roomSections;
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
        `${index + 1} of ${roomSections.length}: ${roomSec.panelTitle}`,
      );
      dot.title = roomSec.panelTitle;
      dot.addEventListener('click', () => {
        if (roomSec.id === section.id) return;
        this.audio.playSelect();
        this.open({ kind: 'about', section: roomSec });
      });
      dotsNav.append(dot);
    });

    const footerRight = document.createElement('div');
    footerRight.className = 'story-footer-actions';

    const prevSection = roomSections[currentIndex - 1];
    if (prevSection) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'btn-secondary skills-prev-btn';
      prevBtn.textContent = '← My Story';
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
      nextBtn.textContent = `Next: ${nextSection.panelTitle} →`;
      nextBtn.addEventListener('click', () => {
        this.audio.playInteract();
        this.open({ kind: 'about', section: nextSection });
      });
      footerRight.append(nextBtn);
    }

    footer.append(dotsNav, footerRight);
    root.append(footer);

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
      // Google Gemini 4-point star
      gemini: [
        [5, 1, 2, 10, PALETTE.INDIGO],
        [1, 5, 10, 2, PALETTE.POND_SHIMMER],
        [4, 4, 4, 4, PALETTE.INDIGO_LIGHT],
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

    const boardHint = document.createElement('p');
    boardHint.className = 'qboard-hint';
    boardHint.textContent = 'Select a company on the trail to inspect';

    boardHeadingWrap.append(boardHeading, boardHint);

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
    cork.append(boardHeadingWrap, mapArea);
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

    // --- Footer: 5 Progress Dots + Previous + Esc to close ---
    const footer = document.createElement('footer');
    footer.className = 'story-footer';

    const dotsNav = document.createElement('nav');
    dotsNav.className = 'story-dots';
    dotsNav.setAttribute('aria-label', 'About Me sections');

    const roomSections = CONTENT.about.roomSections;
    const currentRoomIdx = Math.max(
      0,
      roomSections.findIndex((s) => s.id === section.id),
    );

    roomSections.forEach((roomSec, index) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'story-dot';
      if (index === currentRoomIdx) {
        dot.classList.add('is-active');
        dot.setAttribute('aria-current', 'step');
      }
      dot.setAttribute(
        'aria-label',
        `${index + 1} of ${roomSections.length}: ${roomSec.panelTitle}`,
      );
      dot.title = roomSec.panelTitle;
      dot.addEventListener('click', () => {
        if (roomSec.id === section.id) return;
        this.audio.playSelect();
        this.open({ kind: 'about', section: roomSec });
      });
      dotsNav.append(dot);
    });

    const footerRight = document.createElement('div');
    footerRight.className = 'story-footer-actions';

    const prevRoom = roomSections[currentRoomIdx - 1];
    if (prevRoom) {
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'btn-secondary skills-prev-btn';
      prevBtn.textContent = `← ${prevRoom.panelTitle}`;
      prevBtn.addEventListener('click', () => {
        this.audio.playSelect();
        this.open({ kind: 'about', section: prevRoom });
      });
      footerRight.append(prevBtn);
    }

    const escHint = document.createElement('span');
    escHint.className = 'story-esc-hint';
    const kbd = document.createElement('kbd');
    kbd.textContent = 'Esc';
    escHint.append(kbd, document.createTextNode(' to close'));
    footerRight.append(escHint);

    footer.append(dotsNav, footerRight);
    root.append(footer);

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

  /** Redesigned "Say hello" Contact & Links panel (About Me + persistent HUD). */
  private renderContactPanel(): HTMLElement {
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

    // --- Body ---
    const body = document.createElement('div');
    body.className = 'contact-body';

    // Invitation copy + optional reply time
    const introBlock = document.createElement('div');
    introBlock.className = 'contact-intro-block';

    const invitation = document.createElement('p');
    invitation.className = 'contact-invitation';
    invitation.textContent = contact.invitation;
    introBlock.append(invitation);

    if (contact.replyTime) {
      const replyLine = document.createElement('p');
      replyLine.className = 'contact-reply-time';
      const clockIcon = this.createContactPixelIcon('clock');
      clockIcon.setAttribute('aria-hidden', 'true');
      replyLine.append(clockIcon, document.createTextNode(contact.replyTime));
      introBlock.append(replyLine);
    }

    body.append(introBlock);

    // Primary row: Large mailto email button + Copy button with aria-live confirmation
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
    body.append(primaryRow);

    // Secondary row: Equal-width buttons (LinkedIn, Behance/Dribbble, Résumé PDF)
    // Automatically hides any button whose URL is missing/empty.
    const secondaryItems: {
      readonly icon: 'linkedin' | 'behance' | 'resume';
      readonly label: string;
      readonly href: string;
      readonly download?: string;
    }[] = [];

    if (contact.linkedin && contact.linkedin.trim().length > 0) {
      secondaryItems.push({
        icon: 'linkedin',
        label: 'LinkedIn',
        href: contact.linkedin,
      });
    }
    if (contact.behance && contact.behance.trim().length > 0) {
      secondaryItems.push({
        icon: 'behance',
        label: 'Behance',
        href: contact.behance,
      });
    }
    if (contact.resumeUrl && contact.resumeUrl.trim().length > 0) {
      secondaryItems.push({
        icon: 'resume',
        label: 'Résumé (PDF)',
        href: contact.resumeUrl,
        download: 'Skandha-Guhan-Resume.pdf',
      });
    }

    if (secondaryItems.length > 0) {
      const secondaryRow = document.createElement('div');
      secondaryRow.className = 'contact-secondary-row';

      for (const item of secondaryItems) {
        const link = document.createElement('a');
        link.className = 'btn-secondary contact-sec-btn';
        link.href = item.href;
        if (item.download) {
          link.download = item.download;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        } else {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        const icon = this.createContactPixelIcon(item.icon);
        icon.setAttribute('aria-hidden', 'true');
        const span = document.createElement('span');
        span.textContent = item.label;
        link.append(icon, span);
        secondaryRow.append(link);
      }

      body.append(secondaryRow);
    }

    root.append(body);

    // --- Footer: "Houses visited x/3" + "Next: My Work →" (or thank-you line at 3/3) ---
    const footer = document.createElement('footer');
    footer.className = 'contact-footer';

    const visitedCount = Math.min(3, Math.max(0, this.hostHooks.getVisitedHousesCount?.() ?? 0));
    const visitedBadge = document.createElement('span');
    visitedBadge.className = 'contact-visited-pill';
    visitedBadge.textContent = `Houses visited ${visitedCount}/3`;

    footer.append(visitedBadge);

    if (visitedCount >= 3) {
      const thanks = document.createElement('p');
      thanks.className = 'contact-thanks';
      thanks.textContent = 'Thanks for exploring the whole village!';
      footer.append(thanks);
    } else {
      const nextWorkBtn = document.createElement('button');
      nextWorkBtn.type = 'button';
      nextWorkBtn.className = 'btn-primary contact-next-btn';
      nextWorkBtn.textContent = 'Next: My Work →';
      nextWorkBtn.addEventListener('click', () => {
        this.audio.playInteract();
        this.hostHooks.onGoToWork?.();
      });
      footer.append(nextWorkBtn);
    }

    root.append(footer);
    return root;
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

    // Problem & Outcome sections
    body.append(
      this.createCopyBlock('Problem', project.problem),
      this.createCopyBlock('Outcome', project.outcome),
    );

    // Footer actions
    const actions = document.createElement('div');
    actions.className = 'panel-actions';

    const hint = document.createElement('span');
    hint.className = 'panel-hint';
    hint.textContent =
      images.length > 1
        ? '← / → switch images · Esc closes'
        : 'Press Esc to return to gallery';

    const pipBtn = document.createElement('button');
    pipBtn.type = 'button';
    pipBtn.className = 'btn-primary';
    pipBtn.textContent = 'View full case study';
    pipBtn.addEventListener('click', () => {
      this.close();
      openCaseStudyPip(project);
    });

    actions.append(hint, pipBtn);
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

  /* --- 3. How I Use AI Workflow Stage Renderer --- */

  private renderAiStagePanel(stage: AiWorkflowStage): HTMLElement {
    const root = document.createElement('div');
    root.append(
      this.createHeader(stage.stage, CONTENT.aiIntro.tagline, 'HOW I USE AI'),
    );

    const body = document.createElement('div');
    body.className = 'panel-body';

    if (stage.isPlaceholder) {
      const notice = document.createElement('div');
      notice.className = 'todo-banner';
      notice.textContent =
        'TODO: This workflow stage is currently a placeholder. Fill in your exact details in src/content.ts.';
      body.append(notice);
    }

    body.append(
      this.createCopyBlock('What AI does', stage.aiDoes),
      this.createCopyBlock('What I decide myself', stage.humanDecides),
      this.createTagBlock('Tools I use', stage.tools),
    );

    root.append(body);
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

  private createTagBlock(headingText: string, tags: readonly string[]): HTMLElement {
    const block = document.createElement('div');
    block.className = 'panel-block';

    const h3 = document.createElement('h3');
    h3.className = 'panel-section-heading';
    h3.textContent = headingText;

    const ul = document.createElement('ul');
    ul.className = 'panel-tags';
    for (const tag of tags) {
      const li = document.createElement('li');
      li.textContent = tag;
      if (tag.includes('TODO:')) li.classList.add('is-todo');
      ul.append(li);
    }

    block.append(h3, ul);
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
