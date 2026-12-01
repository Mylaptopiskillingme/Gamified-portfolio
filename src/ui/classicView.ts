/**
 * Classic Portfolio View ("Skip to classic portfolio").
 *
 * Renders a clean, accessible single-page portfolio directly from `CONTENT`
 * so both the game and classic view stay 100% in sync.
 */

import { CONTENT } from '../content';

export function renderClassicPortfolio(
  container: HTMLElement,
  onReturnToGame: () => void,
): void {
  const { about, projects, aiWorkflow } = CONTENT;
  const root = document.createElement('div');
  root.className = 'classic-container';

  // Top bar
  const topbar = document.createElement('header');
  topbar.className = 'classic-topbar';

  const brand = document.createElement('p');
  brand.className = 'classic-brand';
  brand.textContent = `${about.name} — ${about.role}`;

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'btn-primary';
  backBtn.textContent = '← Play pixel-art portfolio';
  backBtn.addEventListener('click', onReturnToGame);

  topbar.append(brand, backBtn);
  root.append(topbar);

  // Hero
  const hero = document.createElement('section');
  hero.className = 'classic-hero';
  const h1 = document.createElement('h1');
  h1.textContent = about.tagline;
  const sub = document.createElement('p');
  sub.textContent = about.heroSubcopy;
  hero.append(h1, sub);
  root.append(hero);

  // Projects section
  const workSection = createSection('My Work');
  const grid = document.createElement('div');
  grid.className = 'classic-grid';

  for (const project of projects) {
    const card = document.createElement('article');
    card.className = 'classic-card';

    if (project.keyImages[0]) {
      const img = document.createElement('img');
      img.src = project.keyImages[0].src;
      img.alt = project.keyImages[0].alt;
      card.append(img);
    }

    const title = document.createElement('h3');
    title.textContent = project.title;
    const meta = document.createElement('div');
    meta.className = 'classic-meta';
    meta.textContent = `${project.role} · ${project.timeline}`;

    const summary = document.createElement('p');
    summary.textContent = project.shortSummary;

    const problem = document.createElement('p');
    problem.innerHTML = `<strong>Problem:</strong> ${escapeHtml(project.problem)}`;

    const outcome = document.createElement('p');
    outcome.innerHTML = `<strong>Outcome:</strong> ${escapeHtml(project.outcome)}`;

    const link = document.createElement('a');
    link.className = 'btn-primary';
    link.href = project.caseStudyUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View full case study →';

    card.append(title, meta, summary, problem, outcome, link);
    grid.append(card);
  }
  workSection.append(grid);
  root.append(workSection);

  // About section
  const aboutSection = createSection('About Me');
  const bioList = document.createElement('ul');
  bioList.className = 'classic-list';
  for (const paragraph of about.bio) {
    const li = document.createElement('li');
    li.textContent = paragraph;
    bioList.append(li);
  }
  aboutSection.append(bioList);

  const historyHeading = document.createElement('h3');
  historyHeading.textContent = 'Work History';
  const historyList = document.createElement('ul');
  historyList.className = 'classic-list';
  for (const item of about.workHistory) {
    const li = document.createElement('li');
    li.textContent = `${item.role} — ${item.company} (${item.timeline})`;
    historyList.append(li);
  }
  aboutSection.append(historyHeading, historyList);

  const skillsHeading = document.createElement('h3');
  skillsHeading.textContent = 'Skills & Tools';
  const tags = document.createElement('ul');
  tags.className = 'classic-tags';
  for (const tag of [...about.skills, ...about.tools]) {
    const li = document.createElement('li');
    li.textContent = tag;
    tags.append(li);
  }
  aboutSection.append(skillsHeading, tags);

  const eduHeading = document.createElement('h3');
  eduHeading.textContent = 'Education';
  const eduList = document.createElement('ul');
  eduList.className = 'classic-list';
  for (const edu of about.education) {
    const li = document.createElement('li');
    li.textContent = edu;
    eduList.append(li);
  }
  aboutSection.append(eduHeading, eduList);
  root.append(aboutSection);

  // AI Workflow placeholder section
  const aiSection = createSection('How I Use AI');
  const aiGrid = document.createElement('div');
  aiGrid.className = 'classic-grid';
  for (const stage of aiWorkflow) {
    const card = document.createElement('div');
    card.className = 'classic-card';
    const h3 = document.createElement('h3');
    h3.textContent = stage.stage;
    const human = document.createElement('p');
    human.textContent = `Human: ${stage.humanRole}`;
    const ai = document.createElement('p');
    ai.textContent = `AI: ${stage.aiRole}`;
    card.append(h3, human, ai);
    aiGrid.append(card);
  }
  aiSection.append(aiGrid);
  root.append(aiSection);

  // Contact section
  const contactSection = createSection('Contact');
  const linksWrap = document.createElement('div');
  linksWrap.className = 'classic-links';
  for (const contact of about.contactLinks) {
    const a = document.createElement('a');
    a.className = 'btn-primary';
    a.href = contact.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = contact.label;
    linksWrap.append(a);
  }
  contactSection.append(linksWrap);
  root.append(contactSection);

  container.replaceChildren(root);
}

function createSection(headingText: string): HTMLElement {
  const section = document.createElement('section');
  section.className = 'classic-section';
  const h2 = document.createElement('h2');
  h2.textContent = headingText;
  section.append(h2);
  return section;
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
