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

import { PALETTE } from '../constants';
import {
  AboutSection,
  AiWorkflowStage,
  CONTENT,
  ProjectContent,
} from '../content';

export type PanelRequest =
  | { readonly kind: 'about'; readonly section: AboutSection }
  | { readonly kind: 'project'; readonly project: ProjectContent }
  | { readonly kind: 'ai'; readonly stage: AiWorkflowStage }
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

export class PanelManager {
  private readonly backdrop: HTMLElement;
  private readonly dialog: HTMLElement;
  private readonly onToggleOpen: (isOpen: boolean) => void;

  private openState = false;
  private closeTimer: number | null = null;
  private previouslyFocused: HTMLElement | null = null;
  private extraKeyHandler: ((event: KeyboardEvent) => void) | null = null;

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

  public open(request: PanelRequest): void {
    if (this.closeTimer !== null) {
      window.clearTimeout(this.closeTimer);
      this.closeTimer = null;
    }

    this.extraKeyHandler = null;
    this.previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const { accent, content, onKey } = this.buildContent(request);
    this.extraKeyHandler = onKey ?? null;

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
  } {
    switch (request.kind) {
      case 'about':
        return {
          accent: PALETTE.CORAL,
          content: this.renderAboutSection(request.section),
        };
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
      const quote = document.createElement('p');
      quote.className = 'panel-lead';
      quote.textContent = about.heroSubcopy;
      body.append(quote);

      for (const paragraph of about.bio) {
        const p = document.createElement('p');
        p.className = 'panel-copy';
        p.textContent = paragraph;
        body.append(p);
      }
    } else if (section.contentKind === 'skills-tools') {
      body.append(
        this.createTagBlock('Skills', about.skills),
        this.createTagBlock('Tools', about.tools),
      );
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
      const intro = document.createElement('p');
      intro.className = 'panel-copy';
      intro.textContent = `${about.name} · ${about.role}. Reach out using any link below (opens in a new tab).`;
      body.append(intro);

      const links = document.createElement('div');
      links.className = 'panel-link-list';
      for (const contact of about.contactLinks) {
        const a = document.createElement('a');
        a.className = contact.isTodo ? 'btn-secondary is-todo' : 'btn-primary';
        a.href = contact.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = `${contact.label} ↗`;
        links.append(a);
      }
      body.append(links);
    }

    root.append(body);
    return root;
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

    const link = document.createElement('a');
    link.className = 'btn-primary';
    link.href = project.caseStudyUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View full case study ↗';

    actions.append(hint, link);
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

  /* --- 4. Controls Help Renderer --- */

  private renderControlsPanel(): HTMLElement {
    const root = document.createElement('div');
    root.append(this.createHeader('Controls', 'How to explore the village', 'HELP'));

    const list = document.createElement('ul');
    list.className = 'controls-list';

    const rows: readonly [string, string][] = [
      ['WASD / Arrow Keys', 'Move around the village & interiors'],
      ['E', 'Enter a house or inspect an interactive prop'],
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
