/**
 * Floating Pixel-Art Picture-in-Picture (PiP) Case Study Viewer.
 *
 * Opens Framer case study pages directly inside an embedded, draggable,
 * expandable/minimizable PiP window inside the main portfolio site—never
 * opening a new browser tab.
 */

import { ProjectContent } from '../content';

const DESKTOP_IFRAME_WIDTH = 1280;

export interface PipWindowOptions {
  readonly url: string;
  readonly title: string;
  readonly badge?: string;
}

class CaseStudyPipManager {
  private container: HTMLElement | null = null;
  private bodyEl: HTMLElement | null = null;
  private badgeEl: HTMLElement | null = null;
  private titleEl: HTMLElement | null = null;
  private iframeEl: HTMLIFrameElement | null = null;
  private loadingEl: HTMLElement | null = null;
  private expandBtn: HTMLButtonElement | null = null;
  private minimizeBtn: HTMLButtonElement | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private isOpen = false;
  private isExpanded = true;
  private isMinimized = false;

  // Drag state for floating PiP mode
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOrigLeft = 0;
  private dragOrigTop = 0;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.isOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.close();
    }
  };

  public openUrl(options: PipWindowOptions): void {
    this.ensureDom();
    if (
      !this.container ||
      !this.badgeEl ||
      !this.titleEl ||
      !this.iframeEl ||
      !this.loadingEl
    ) {
      return;
    }

    this.badgeEl.textContent = options.badge ?? 'CASE STUDY';
    this.titleEl.textContent = options.title;
    this.isOpen = true;
    this.isMinimized = false;
    this.isExpanded = true;
    this.resetPosition();
    this.syncClasses();

    this.loadingEl.textContent = `Loading ${options.title}...`;
    this.loadingEl.hidden = false;
    this.iframeEl.src = options.url;
    this.iframeEl.title = options.title;

    this.container.hidden = false;
    this.syncIframeScale();
    window.addEventListener('keydown', this.handleKeyDown, true);
  }

  public open(project: ProjectContent): void {
    this.openUrl({
      url: project.caseStudyUrl,
      title: project.title,
      badge: 'CASE STUDY',
    });
  }

  public close(): void {
    if (!this.isOpen || !this.container || !this.iframeEl) return;
    this.isOpen = false;
    this.container.hidden = true;
    this.iframeEl.src = 'about:blank';
    window.removeEventListener('keydown', this.handleKeyDown, true);
  }

  private ensureDom(): void {
    if (this.container) return;

    const win = document.createElement('aside');
    win.id = 'case-study-pip';
    win.className = 'pip-window';
    win.hidden = true;
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-modal', 'false');
    win.setAttribute('aria-label', 'Case study viewer');

    // Draggable Pixel Title Bar
    const header = document.createElement('div');
    header.className = 'pip-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'pip-title-wrap';

    const badge = document.createElement('span');
    badge.className = 'pip-badge';
    badge.textContent = 'CASE STUDY';

    const title = document.createElement('span');
    title.className = 'pip-title';

    titleWrap.append(badge, title);

    const controls = document.createElement('div');
    controls.className = 'pip-controls';

    const minBtn = document.createElement('button');
    minBtn.type = 'button';
    minBtn.className = 'pip-ctrl-btn';
    minBtn.textContent = '—';
    minBtn.title = 'Minimize PiP';
    minBtn.setAttribute('aria-label', 'Minimize case study window');
    minBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.isMinimized = !this.isMinimized;
      if (this.isMinimized) this.isExpanded = false;
      this.resetPosition();
      this.syncClasses();
    });

    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'pip-ctrl-btn';
    expandBtn.textContent = '⤢';
    expandBtn.title = 'Expand / Restore';
    expandBtn.setAttribute('aria-label', 'Expand case study window');
    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.isMinimized = false;
      this.isExpanded = !this.isExpanded;
      this.resetPosition();
      this.syncClasses();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pip-ctrl-btn pip-ctrl-close';
    closeBtn.textContent = '✕';
    closeBtn.title = 'Close (Esc)';
    closeBtn.setAttribute('aria-label', 'Close case study window');
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });

    controls.append(minBtn, expandBtn, closeBtn);
    header.append(titleWrap, controls);

    // Body with Loading Indicator + Embedded Iframe
    const body = document.createElement('div');
    body.className = 'pip-body';

    const loading = document.createElement('div');
    loading.className = 'pip-loading';
    loading.textContent = 'Loading case study...';

    const iframe = document.createElement('iframe');
    iframe.className = 'pip-iframe';
    iframe.setAttribute('loading', 'lazy');
    iframe.setAttribute('allowfullscreen', '');
    iframe.addEventListener('load', () => {
      loading.hidden = true;
    });

    body.append(loading, iframe);
    win.append(header, body);
    document.body.append(win);

    // Dragging support on the header when in compact floating PiP mode
    header.addEventListener('pointerdown', (e) => {
      if (this.isExpanded || this.isMinimized) return;
      if ((e.target as HTMLElement).closest('button')) return;
      this.dragPointerId = e.pointerId;
      const rect = win.getBoundingClientRect();
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragOrigLeft = rect.left;
      this.dragOrigTop = rect.top;
      win.style.left = `${rect.left}px`;
      win.style.top = `${rect.top}px`;
      win.style.right = 'auto';
      win.style.bottom = 'auto';
      win.classList.add('is-dragging');
      try {
        header.setPointerCapture(e.pointerId);
      } catch {
        // Ignore unsupported pointer capture
      }
    });

    header.addEventListener('pointermove', (e) => {
      if (this.dragPointerId !== e.pointerId) return;
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      const maxLeft = Math.max(8, window.innerWidth - win.offsetWidth - 8);
      const maxTop = Math.max(8, window.innerHeight - win.offsetHeight - 8);
      const nextLeft = Math.max(8, Math.min(maxLeft, this.dragOrigLeft + dx));
      const nextTop = Math.max(8, Math.min(maxTop, this.dragOrigTop + dy));
      win.style.left = `${Math.round(nextLeft)}px`;
      win.style.top = `${Math.round(nextTop)}px`;
    });

    const endDrag = (e: PointerEvent): void => {
      if (this.dragPointerId !== e.pointerId) return;
      this.dragPointerId = null;
      win.classList.remove('is-dragging');
    };
    header.addEventListener('pointerup', endDrag);
    header.addEventListener('pointercancel', endDrag);

    this.container = win;
    this.bodyEl = body;
    this.badgeEl = badge;
    this.titleEl = title;
    this.iframeEl = iframe;
    this.loadingEl = loading;
    this.expandBtn = expandBtn;
    this.minimizeBtn = minBtn;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.syncIframeScale());
      this.resizeObserver.observe(body);
    }
    window.addEventListener('resize', () => this.syncIframeScale());
  }

  /**
   * Keep the embedded iframe at a true 1280px desktop viewport width so Framer
   * always renders its desktop breakpoint, scaled cleanly to fit the PiP window.
   */
  private syncIframeScale(): void {
    if (!this.bodyEl || !this.iframeEl || !this.isOpen || this.isMinimized) return;
    const availW = this.bodyEl.clientWidth;
    const availH = this.bodyEl.clientHeight;
    if (availW <= 0 || availH <= 0) return;

    if (availW >= DESKTOP_IFRAME_WIDTH) {
      this.iframeEl.style.width = '100%';
      this.iframeEl.style.height = '100%';
      this.iframeEl.style.transform = 'none';
    } else {
      const scale = availW / DESKTOP_IFRAME_WIDTH;
      this.iframeEl.style.width = `${DESKTOP_IFRAME_WIDTH}px`;
      this.iframeEl.style.height = `${Math.ceil(availH / scale)}px`;
      this.iframeEl.style.transform = `scale(${scale})`;
    }
  }

  private resetPosition(): void {
    if (!this.container) return;
    this.container.style.left = '';
    this.container.style.top = '';
    this.container.style.right = '';
    this.container.style.bottom = '';
  }

  private syncClasses(): void {
    if (!this.container || !this.expandBtn || !this.minimizeBtn) return;
    this.container.classList.toggle('is-expanded', this.isExpanded);
    this.container.classList.toggle('is-minimized', this.isMinimized);
    this.expandBtn.textContent = this.isExpanded ? '⤡' : '⤢';
    this.expandBtn.setAttribute(
      'aria-label',
      this.isExpanded ? 'Restore floating PiP size' : 'Expand case study window',
    );
    this.minimizeBtn.textContent = this.isMinimized ? '▢' : '—';
    this.minimizeBtn.setAttribute(
      'aria-label',
      this.isMinimized ? 'Restore case study window' : 'Minimize case study window',
    );
    requestAnimationFrame(() => this.syncIframeScale());
  }
}

const pipManager = new CaseStudyPipManager();

export function openCaseStudyPip(project: ProjectContent): void {
  pipManager.open(project);
}

export function openUrlPip(options: PipWindowOptions): void {
  pipManager.openUrl(options);
}

export function closeCaseStudyPip(): void {
  pipManager.close();
}
