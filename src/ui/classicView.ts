/**
 * Classic Portfolio View ("Skip to classic portfolio").
 *
 * A clean, responsive, standalone-quality single-page portfolio rendered
 * exclusively from `CONTENT` using the same fonts (Pixelify Sans + Inter)
 * and palette as the interactive game.
 */

import { CONTENT } from '../content';
import { openCaseStudyPip } from './caseStudyPip';

export function renderClassicPortfolio(
  container: HTMLElement,
  onReturnToGame: () => void,
): void {
  const { about, projects, aiIntro, aiWorkflow } = CONTENT;
  const page = document.createElement('div');
  page.className = 'classic-page';

  // --- Sticky Navigation Bar ---
  const topbar = document.createElement('header');
  topbar.className = 'classic-topbar';

  const topbarInner = document.createElement('div');
  topbarInner.className = 'classic-container classic-topbar-inner';

  const brand = document.createElement('a');
  brand.className = 'classic-brand';
  brand.href = '#classic-hero';
  brand.textContent = about.name;

  const nav = document.createElement('nav');
  nav.className = 'classic-nav';
  nav.setAttribute('aria-label', 'Portfolio sections');

  const navItems: readonly [string, string][] = [
    ['Work', '#classic-work'],
    ['About', '#classic-about'],
    ['AI Workflow', '#classic-ai'],
    ['Contact', '#classic-contact'],
  ];
  for (const [label, href] of navItems) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    nav.append(a);
  }

  const playBtn = document.createElement('button');
  playBtn.type = 'button';
  playBtn.className = 'btn-primary classic-play-btn';
  playBtn.textContent = 'Play the game';
  playBtn.addEventListener('click', onReturnToGame);

  topbarInner.append(brand, nav, playBtn);
  topbar.append(topbarInner);
  page.append(topbar);

  // --- Main Content ---
  const main = document.createElement('main');
  main.className = 'classic-container classic-main';

  // 1. Hero
  const hero = document.createElement('section');
  hero.id = 'classic-hero';
  hero.className = 'classic-hero';

  const roleBadge = document.createElement('span');
  roleBadge.className = 'classic-kicker';
  roleBadge.textContent = `${about.name} · ${about.role}`;

  const h1 = document.createElement('h1');
  h1.textContent = about.tagline;

  const sub = document.createElement('p');
  sub.className = 'classic-hero-copy';
  sub.textContent = about.heroSubcopy;

  const heroActions = document.createElement('div');
  heroActions.className = 'classic-hero-actions';

  const viewWorkLink = document.createElement('a');
  viewWorkLink.className = 'btn-primary';
  viewWorkLink.href = '#classic-work';
  viewWorkLink.textContent = 'Explore My Work ↓';

  const contactLink = document.createElement('a');
  contactLink.className = 'btn-secondary';
  contactLink.href = '#classic-contact';
  contactLink.textContent = 'Contact Me';

  heroActions.append(viewWorkLink, contactLink);
  hero.append(roleBadge, h1, sub, heroActions);
  main.append(hero);

  // 2. Projects Grid ("My Work", Indigo accent)
  const workSection = createSection('classic-work', 'My Work', 'work');
  const projectGrid = document.createElement('div');
  projectGrid.className = 'classic-projects-grid';

  for (const project of projects) {
    const card = document.createElement('article');
    card.className = 'classic-card classic-project-card';

    if (project.keyImages[0]) {
      const img = document.createElement('img');
      img.className = 'classic-project-img';
      img.src = project.keyImages[0].src;
      img.alt = project.keyImages[0].alt;
      img.loading = 'lazy';
      card.append(img);
    }

    const cardBody = document.createElement('div');
    cardBody.className = 'classic-card-body';

    const title = document.createElement('h3');
    title.textContent = project.title;

    const meta = document.createElement('p');
    meta.className = 'classic-meta';
    meta.textContent = `${project.role} · ${project.timeline}`;

    const summary = document.createElement('p');
    summary.textContent = project.shortSummary;
    if (project.shortSummary.includes('TODO:')) summary.classList.add('is-todo');

    const problem = document.createElement('p');
    problem.innerHTML = `<strong>Problem:</strong> ${escapeHtml(project.problem)}`;
    if (project.problem.includes('TODO:')) problem.classList.add('is-todo');

    const outcome = document.createElement('p');
    outcome.innerHTML = `<strong>Outcome:</strong> ${escapeHtml(project.outcome)}`;

    const cardActions = document.createElement('div');
    cardActions.className = 'classic-project-actions';

    const pipBtn = document.createElement('button');
    pipBtn.type = 'button';
    pipBtn.className = 'btn-primary';
    pipBtn.textContent = 'View full case study';
    pipBtn.addEventListener('click', () => {
      openCaseStudyPip(project);
    });
    cardActions.append(pipBtn);

    if (project.liveUrl) {
      const liveLink = document.createElement('a');
      liveLink.className = 'btn-secondary';
      liveLink.href = project.liveUrl;
      liveLink.target = '_blank';
      liveLink.rel = 'noopener noreferrer';
      liveLink.textContent = 'Live site ↗';
      cardActions.append(liveLink);
    }

    cardBody.append(title, meta, summary, problem, outcome, cardActions);
    card.append(cardBody);
    projectGrid.append(card);
  }

  workSection.append(projectGrid);
  main.append(workSection);

  // 3. About Me (Coral accent)
  const aboutSection = createSection('classic-about', 'About Me', 'about');
  const aboutLayout = document.createElement('div');
  aboutLayout.className = 'classic-two-col';

  const bioCol = document.createElement('div');
  bioCol.className = 'classic-card';
  const bioHeading = document.createElement('h3');
  bioHeading.textContent = 'The human behind the pixels';
  bioCol.append(bioHeading);
  for (const para of about.bio) {
    const p = document.createElement('p');
    p.textContent = para;
    bioCol.append(p);
  }
  const chapNote = document.createElement('p');
  chapNote.className = 'classic-callout';
  chapNote.textContent = about.chaptersNote;
  bioCol.append(chapNote);

  const metaCol = document.createElement('div');
  metaCol.className = 'classic-stack';

  // Work history card
  const expCard = document.createElement('div');
  expCard.className = 'classic-card';
  const expH3 = document.createElement('h3');
  expH3.textContent = 'Experience';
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
  expCard.append(expH3, expList);

  // Skills, Tools & Education card
  const skillsCard = document.createElement('div');
  skillsCard.className = 'classic-card';
  const skillsH3 = document.createElement('h3');
  skillsH3.textContent = 'Skills, Tools & Education';
  const tagList = document.createElement('ul');
  tagList.className = 'panel-tags';
  for (const tag of [...about.skills, ...about.tools]) {
    const li = document.createElement('li');
    li.textContent = tag;
    if (tag.includes('TODO:')) li.classList.add('is-todo');
    tagList.append(li);
  }
  const eduList = document.createElement('ul');
  eduList.className = 'classic-list';
  for (const edu of about.education) {
    const li = document.createElement('li');
    li.textContent = edu;
    if (edu.includes('TODO:')) li.classList.add('is-todo');
    eduList.append(li);
  }
  skillsCard.append(skillsH3, tagList, eduList);

  metaCol.append(expCard, skillsCard);
  aboutLayout.append(bioCol, metaCol);
  aboutSection.append(aboutLayout);

  // Testimonials strip
  if (about.testimonials.length > 0) {
    const quotesHeading = document.createElement('h3');
    quotesHeading.className = 'classic-subheading';
    quotesHeading.textContent = 'Hear from what my clients have to say';
    const quotesGrid = document.createElement('div');
    quotesGrid.className = 'classic-three-col';
    for (const t of about.testimonials) {
      const fig = document.createElement('figure');
      fig.className = 'classic-card classic-quote';
      const bq = document.createElement('blockquote');
      bq.textContent = `“${t.quote}”`;
      const cap = document.createElement('figcaption');
      cap.innerHTML = `<strong>${escapeHtml(t.author)}</strong><span>${escapeHtml(t.role)}</span>`;
      fig.append(bq, cap);
      quotesGrid.append(fig);
    }
    aboutSection.append(quotesHeading, quotesGrid);
  }
  main.append(aboutSection);

  // 4. How I Use AI (Mint accent)
  const aiSection = createSection('classic-ai', 'How I Use AI', 'ai');
  const aiLead = document.createElement('p');
  aiLead.className = 'classic-section-intro';
  aiLead.innerHTML = `<strong>${escapeHtml(aiIntro.tagline)}.</strong> ${escapeHtml(aiIntro.body)}`;
  aiSection.append(aiLead);

  const aiGrid = document.createElement('div');
  aiGrid.className = 'classic-three-col';
  aiWorkflow.stages.forEach((stage) => {
    const card = document.createElement('article');
    card.className = 'classic-card';

    const stageNum = document.createElement('span');
    stageNum.className = 'classic-meta';
    stageNum.textContent = `Stage ${stage.number}`;

    const h3 = document.createElement('h3');
    h3.textContent = stage.name;

    card.append(stageNum, h3);

    const actorLabel = (who: 'me' | 'ai' | 'both'): string =>
      who === 'both' ? 'ME + AI' : who === 'ai' ? 'AI' : 'ME';

    if (stage.branches && stage.branches.length > 0) {
      for (const branch of stage.branches) {
        const subH4 = document.createElement('h4');
        subH4.textContent = branch.label;
        const stepsUl = document.createElement('ul');
        stepsUl.className = 'classic-list';
        for (const step of branch.steps) {
          const li = document.createElement('li');
          li.innerHTML = `<strong>${actorLabel(step.who)}:</strong> ${escapeHtml(step.text)}`;
          stepsUl.append(li);
        }
        card.append(subH4, stepsUl);
      }
    } else if (stage.steps.length > 0) {
      const stepsUl = document.createElement('ul');
      stepsUl.className = 'classic-list';
      for (const step of stage.steps) {
        const li = document.createElement('li');
        li.innerHTML = `<strong>${actorLabel(step.who)}:</strong> ${escapeHtml(step.text)}`;
        stepsUl.append(li);
      }
      card.append(stepsUl);
    }

    aiGrid.append(card);
  });
  aiSection.append(aiGrid);
  main.append(aiSection);

  // 5. Contact Section
  const contactSection = createSection('classic-contact', 'Contact', 'about');
  const contactCard = document.createElement('div');
  contactCard.className = 'classic-card classic-contact-card';

  const contactCopy = document.createElement('p');
  contactCopy.textContent =
    'Open for work — transforming the world one pixel at a time. Reach out via any link below:';

  const linksWrap = document.createElement('div');
  linksWrap.className = 'classic-links';
  for (const contact of about.contactLinks) {
    const a = document.createElement('a');
    a.className = contact.isTodo ? 'btn-secondary is-todo' : 'btn-primary';
    a.href = contact.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = `${contact.label} ↗`;
    linksWrap.append(a);
  }

  contactCard.append(contactCopy, linksWrap);
  contactSection.append(contactCard);
  main.append(contactSection);

  page.append(main);
  container.replaceChildren(page);
}

function createSection(
  id: string,
  headingText: string,
  accent: 'about' | 'work' | 'ai',
): HTMLElement {
  const section = document.createElement('section');
  section.id = id;
  section.className = `classic-section classic-accent-${accent}`;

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
