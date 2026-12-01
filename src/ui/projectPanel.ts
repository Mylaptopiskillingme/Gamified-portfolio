/**
 * Project Detail HTML Overlay Panel (opened from "My Work" framed pictures).
 *
 * Displays title, role, timeline, key image, short summary, and a
 * "View full case study" button linking to the live Framer case study URL.
 */

import { ProjectContent } from '../content';

export function buildProjectPanelElement(
  project: ProjectContent,
  onClose: () => void,
): HTMLElement {
  const wrapper = document.createElement('div');

  // Header
  const header = document.createElement('div');
  header.className = 'modal-header';

  const titleGroup = document.createElement('div');
  const title = document.createElement('h2');
  title.id = 'modal-title';
  title.className = 'modal-title';
  title.textContent = project.title;

  const meta = document.createElement('p');
  meta.className = 'modal-meta';
  meta.textContent = `${project.role} · ${project.timeline}`;

  titleGroup.append(title, meta);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close';
  closeBtn.textContent = 'Esc ✕';
  closeBtn.setAttribute('aria-label', 'Close project panel');
  closeBtn.addEventListener('click', onClose);

  header.append(titleGroup, closeBtn);
  wrapper.append(header);

  // Key image
  const heroImage = project.keyImages[0];
  if (heroImage) {
    const img = document.createElement('img');
    img.className = 'project-hero';
    img.src = heroImage.src;
    img.alt = heroImage.alt;
    wrapper.append(img);
  }

  // Summary
  const summary = document.createElement('p');
  summary.className = 'project-summary';
  summary.textContent = project.shortSummary;
  wrapper.append(summary);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'modal-actions';

  const hint = document.createElement('span');
  hint.className = 'modal-meta';
  hint.textContent = 'Press Esc to return to gallery';

  const link = document.createElement('a');
  link.className = 'btn-primary';
  link.href = project.caseStudyUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'View full case study →';

  actions.append(hint, link);
  wrapper.append(actions);

  return wrapper;
}

export function buildControlsHelpElement(onClose: () => void): HTMLElement {
  const wrapper = document.createElement('div');

  const header = document.createElement('div');
  header.className = 'modal-header';

  const title = document.createElement('h2');
  title.id = 'modal-title';
  title.className = 'modal-title';
  title.textContent = 'Controls';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close';
  closeBtn.textContent = 'Esc ✕';
  closeBtn.setAttribute('aria-label', 'Close controls help');
  closeBtn.addEventListener('click', onClose);

  header.append(title, closeBtn);

  const list = document.createElement('ul');
  list.className = 'controls-list';

  const rows: readonly [string, string][] = [
    ['WASD / Arrow Keys', 'Move around the village & interiors'],
    ['E', 'Enter a house or inspect a framed project'],
    ['Enter', 'Start from the title screen'],
    ['Esc', 'Close overlay panel or exit an interior'],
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

  wrapper.append(header, list);
  return wrapper;
}
