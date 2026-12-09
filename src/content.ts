/**
 * Single source of truth for all portfolio content.
 * Extracted verbatim from https://skandhaguhan.framer.website/
 *
 * One-object additions:
 * - Add a project       -> append 1 object to `CONTENT.projects`
 * - Add an About prop   -> append 1 object to `CONTENT.about.roomSections`
 * - Add a Quest         -> append 1 object to `CONTENT.quests`
 * - Add an AI stage     -> append 1 object to `CONTENT.aiWorkflow`
 */

import traveligoCover from './assets/projects/traveligo/cover.png';
import traveligoHero from './assets/projects/traveligo/hero.png';
import traveligoShowcase from './assets/projects/traveligo/showcase.png';
import handmadeTalesCover from './assets/projects/handmade-tales/cover.png';
import handmadeTalesSlide1 from './assets/projects/handmade-tales/slide-1.png';
import handmadeTalesSlide2 from './assets/projects/handmade-tales/slide-2.png';
import skandhaPortrait from './assets/portrait-skandha.png';
import logoBeartown from './assets/logos/beartown.png';
import logoHandmadeTales from './assets/logos/handmade-tales.png';
import logoMastered from './assets/logos/mastered.png';
import logoThetaZero from './assets/logos/thetazero.png';

export type AboutPropKind =
  | 'bookshelf'
  | 'desk'
  | 'photo'
  | 'plant'
  | 'noticeboard';

export type AiPropKind = 'monitor' | 'whiteboard' | 'notes';

export interface ContactLink {
  readonly label: string;
  readonly url: string;
  readonly isTodo?: boolean;
}

export interface ContactInfo {
  readonly email: string;
  readonly linkedin?: string;
  readonly behance?: string;
  readonly resumeUrl?: string;
  readonly openTo: readonly string[];
  readonly invitation: string;
  readonly replyTime?: string;
}

export interface WorkHistoryItem {
  readonly company: string;
  readonly role: string;
  readonly timeline: string;
}

export interface Testimonial {
  readonly quote: string;
  readonly author: string;
  readonly role: string;
}

export interface AboutPortrait {
  readonly src?: string;
  readonly alt: string;
  readonly caption: string;
}

export type AboutFactIcon = 'travel' | 'car' | 'animal' | 'football' | 'food';

export interface AboutFact {
  readonly icon: AboutFactIcon;
  readonly label: string;
}

export interface AboutStorySegment {
  readonly text: string;
  readonly strong?: boolean;
}

export interface AboutStorySection {
  readonly label: string;
  readonly segments: readonly AboutStorySegment[];
}

export interface SkillPillar {
  readonly title: string;
  readonly detail: string;
}

export type ToolIconId =
  | 'figma'
  | 'illustrator'
  | 'framer'
  | 'shopify'
  | 'ai-dev'
  | 'photoshop'
  | 'rhino'
  | 'rive'
  | 'chatgpt'
  | 'claude'
  | 'antigravity';

export interface ToolItem {
  readonly id: ToolIconId;
  readonly name: string;
  readonly note?: string;
}

export interface ToolGroup {
  readonly label: string;
  readonly items: readonly ToolItem[];
}

export type QuestStatus = 'completed' | 'in-progress';
export type QuestLogoId = 'beartown' | 'thetazero' | 'handmade-tales' | 'mastered';

export interface QuestEntry {
  readonly id: string;
  readonly logo: QuestLogoId;
  readonly logoSrc?: string;
  readonly title: string;
  readonly role: string;
  readonly organisation: string;
  readonly domain?: string;
  readonly dates: string;
  readonly status: QuestStatus;
  readonly highlights: readonly string[];
  readonly caseStudyUrl?: string;
}

export interface AboutSection {
  readonly id: string;
  readonly propKind: AboutPropKind;
  readonly propLabel: string;
  readonly navLabel: string;
  readonly panelTitle: string;
  readonly subtitle: string;
  readonly contentKind: 'bio' | 'skills-tools' | 'quests' | 'experience-education' | 'chapters' | 'contact';
}

export type LifeLessonAccent = 'mint' | 'indigo' | 'coral';

export interface LifeLessonPhoto {
  readonly src: string;
  readonly alt: string;
  readonly caption?: string;
}

export interface LifeLessonCard {
  readonly id: 'football' | 'animals' | 'food';
  readonly title: string;
  readonly lesson: string;
  readonly accent: LifeLessonAccent;
  readonly story: string;
  readonly designLink: string;
  readonly photos: readonly LifeLessonPhoto[];
}

export interface LifeLessonsContent {
  readonly tag: string;
  readonly title: string;
  readonly headline: string;
  readonly subline: string;
  readonly cards: readonly LifeLessonCard[];
}

export interface AboutContent {
  readonly name: string;
  readonly role: string;
  readonly tagline: string;
  readonly heroSubcopy: string;
  readonly portrait: AboutPortrait;
  readonly facts: readonly AboutFact[];
  /** Three structured story blocks shown in the "My Story" panel. */
  readonly sections: readonly AboutStorySection[];
  readonly bio: readonly string[];
  readonly chaptersNote: string;
  readonly chapters: readonly { readonly title: string; readonly lesson: string }[];
  readonly lifeLessons: LifeLessonsContent;
  readonly skills: readonly string[];
  readonly skillPillars: readonly SkillPillar[];
  readonly tools: readonly string[];
  readonly toolGroups: readonly ToolGroup[];
  readonly aiTools: readonly ToolItem[];
  readonly education: readonly string[];
  readonly workHistory: readonly WorkHistoryItem[];
  readonly testimonials: readonly Testimonial[];
  readonly contact: ContactInfo;
  readonly contactLinks: readonly ContactLink[];
  /** Drives the interactive props in the "About Me" room (1 object = 1 prop). */
  readonly roomSections: readonly AboutSection[];
}

export interface ProjectImage {
  readonly src: string;
  readonly alt: string;
}

export interface ProjectContent {
  readonly id: string;
  readonly title: string;
  readonly role: string;
  readonly timeline: string;
  readonly shortSummary: string;
  readonly problem: string;
  readonly outcome: string;
  readonly keyImages: readonly ProjectImage[];
  readonly caseStudyUrl: string;
}

export interface AiWorkflowStage {
  readonly id: string;
  readonly propKind: AiPropKind;
  readonly stage: string;
  readonly aiDoes: string;
  readonly humanDecides: string;
  readonly tools: readonly string[];
  readonly isPlaceholder?: boolean;
}

export interface PortfolioContent {
  readonly about: AboutContent;
  /** Work experience entries rendered in the About Me "Quest Log" (1 object = 1 quest). */
  readonly quests: readonly QuestEntry[];
  readonly projects: readonly ProjectContent[];
  readonly aiIntro: {
    readonly heading: string;
    readonly tagline: string;
    readonly body: string;
  };
  readonly aiWorkflow: readonly AiWorkflowStage[];
}

export const CONTENT: PortfolioContent = {
  about: {
    name: 'Skandha Guhan',
    role: 'Product Designer',
    tagline: 'A Digital Craftsman that delivers results.',
    heroSubcopy:
      "As a product designer, I don't just design screens, but craft experiences. Screens come and go, but emotions stay a lifetime. What a privilege it is to design them.",
    portrait: {
      src: skandhaPortrait,
      alt: 'Semi-pixelated portrait of Skandha Guhan',
      caption: 'Skandha · Chennai, IN',
    },
    facts: [
      { icon: 'travel', label: 'Travel' },
      { icon: 'car', label: 'Cars' },
      { icon: 'animal', label: 'Animals' },
      { icon: 'football', label: 'Football' },
      { icon: 'food', label: 'Food' },
    ],
    sections: [
      {
        label: 'What I do',
        segments: [
          { text: 'I love making a difference ' },
          { text: 'one pixel at a time', strong: true },
          { text: ', turning ' },
          { text: 'big, complex systems', strong: true },
          { text: ' into ' },
          { text: 'small, joyful experiences', strong: true },
          { text: ' that genuinely feel good to use.' },
        ],
      },
      {
        label: 'How I think',
        segments: [
          { text: "My ADHD brain doesn't just think " },
          { text: 'outside the box', strong: true },
          { text: ". I don't even know where the box is. Great ideas start " },
          { text: 'messy and unfiltered', strong: true },
          { text: ', and the real craft is ' },
          { text: 'finding the core, giving it structure, and making it accessible', strong: true },
          { text: '.' },
        ],
      },
      {
        label: 'What I love',
        segments: [
          { text: 'Based in ' },
          { text: 'Chennai', strong: true },
          { text: ", I'm happiest around " },
          { text: 'travel, cars, animals, football, and messy good food', strong: true },
          { text: ', from a saucy Subway to a juicy burrito or raj kachori.' },
        ],
      },
    ],
    bio: [
      'Me - boy live Chennai love travel, cars, animals, football and food.',
      'In design – Love make difference in world, one pixel at a time, make big bad systems, small and happy make me happy.',
      "Lil more stuff - My adhd brain think outside box cuz me don't know where box is, also love finding limits and breaking them. Me create my own limits, that's where design is best.",
      'Some of the best things in life are messy a saucy subway, a juicy burrito, or a raj kachori. And honestly, so am I. My life’s a mess, but that’s half the fun. Great ideas often start messy and unfiltered. The real craft is finding the core, giving it structure, and making it accessible.',
    ],
    chaptersNote:
      'I learnt discipline from football, empathy from animals, and balance from food. None of them were design lessons, but somehow, they became the foundation of how I design.',
    chapters: [
      { title: 'Football', lesson: 'Discipline' },
      { title: 'Animals', lesson: 'Empathy' },
      { title: 'Food', lesson: 'Balance' },
    ],
    lifeLessons: {
      tag: 'About Me',
      title: 'Life Outside Pixels',
      headline: 'None of my best design lessons were design lessons.',
      subline: 'Football, animals and food taught me how I design.',
      cards: [
        {
          id: 'football',
          title: 'Football',
          lesson: 'Discipline',
          accent: 'mint',
          story:
            "Everyone has that one childhood dream that never really leaves them. Football was mine. I played for my school team as its youngest player, joined clubs, and came close to an I-League selection.",
          designLink:
            "Talent is only a starting point. The real difference is discipline, consistency, and the willingness to keep working when nobody's watching.",
          photos: [],
        },
        {
          id: 'animals',
          title: 'Animals',
          lesson: 'Empathy',
          accent: 'indigo',
          story:
            "I've actively volunteered in animal shelters, rescued street dogs and even fostered them.",
          designLink:
            "Look beyond what's visible. Great design begins with truly understanding the people and the problem.",
          photos: [],
        },
        {
          id: 'food',
          title: 'Food',
          lesson: 'Restraint',
          accent: 'coral',
          story:
            "I'm one of the biggest foodies you'll ever meet, and trying every cuisine is on my bucket list.",
          designLink:
            "Just because I can add something doesn't mean I should. Restraint makes design clearer, easier to use, and more enjoyable.",
          photos: [],
        },
      ],
    },
    skills: [
      'Digital Product Design',
      'UI/UX Design',
      'UX Research & Validation',
      'Design Systems',
      'Brand & Creative Direction',
      'Usability Testing',
    ],
    skillPillars: [
      {
        title: 'Digital Product Design',
        detail: 'End-to-end web and mobile experiences built with structure and craft.',
      },
      {
        title: 'Research & Validation',
        detail: 'Problem briefs, primary and secondary research, and usability testing.',
      },
      {
        title: 'Systems & Simplification',
        detail: 'Turning complex flows into intuitive, accessible interfaces.',
      },
      {
        title: 'Brand & Direction',
        detail: 'Cohesive visual language, typography, and creative direction.',
      },
    ],
    tools: [
      'Figma',
      'Adobe Illustrator',
      'Framer',
      'Shopify',
      'AI-assisted development',
      'Adobe Photoshop',
      'Rhino 3D',
      'Rive',
      'ChatGPT',
      'Claude',
      'Antigravity',
    ],
    toolGroups: [
      {
        label: 'Fluent',
        items: [
          { id: 'figma', name: 'Figma', note: 'UI & Systems' },
          { id: 'illustrator', name: 'Illustrator', note: 'Vector & Brand' },
          { id: 'framer', name: 'Framer', note: 'Web & Motion' },
          { id: 'shopify', name: 'Shopify', note: 'E-Commerce' },
          { id: 'ai-dev', name: 'AI-assisted development', note: 'Prototyping & Code' },
        ],
      },
      {
        label: 'Learning',
        items: [
          { id: 'photoshop', name: 'Photoshop', note: 'Visual Editing' },
          { id: 'rhino', name: 'Rhino 3D', note: '3D Modeling' },
        ],
      },
      {
        label: 'Next project',
        items: [{ id: 'rive', name: 'Rive', note: 'Interactive Motion' }],
      },
    ],
    aiTools: [
      { id: 'chatgpt', name: 'ChatGPT' },
      { id: 'claude', name: 'Claude' },
      { id: 'antigravity', name: 'Antigravity' },
    ],
    // TODO: Education section was not present on https://skandhaguhan.framer.website/
    education: ['TODO: Add education details (degree, institution, graduation year)'],
    workHistory: [
      {
        company: 'Mastered (Australia)',
        role: 'Freelance Designer',
        timeline: 'May 2026 - July 2026',
      },
      {
        company: 'Handmade Tales',
        role: 'Digital product designer',
        timeline: 'Aug 2025 - Jan 2026',
      },
      {
        company: 'Theta Zero',
        role: 'UX Design intern',
        timeline: 'Jun 2025 - Jul 2025',
      },
      {
        company: 'Haze by Beartown (Now Beria)',
        role: 'Head of Design',
        timeline: 'Dec 2024 - Aug 2025',
      },
    ],
    testimonials: [
      {
        quote:
          'Working with Skandha felt like handing our brand to someone who genuinely cared. His thoughtful approach, attention to detail, professionalism, and understanding of our story made the entire experience exceptional.',
        author: 'Saranya',
        role: 'Co-founder & Creative Director, Handmade Tales',
      },
      {
        quote:
          'Skandha is an excellent person to work with. As the creative head for Haze, he brought fresh direction and creativity that renewed my confidence in the brand. I still turn to him for design work, and he consistently delivers beyond expectations.',
        author: 'Aryaa',
        role: 'Co-founder Beartown & Founder Beria',
      },
      {
        quote:
          'Skandha was highly professional from concept to delivery. He managed timelines and expectations seamlessly, kept me informed throughout, and delivered an outstanding result within budget. I highly recommend him.',
        author: 'Gil Polglase',
        role: 'CEO, Mastered',
      },
    ],
    contact: {
      email: 'skandhaguhank@gmail.com',
      linkedin: 'https://www.linkedin.com/in/skandhaguhan-karthikeyan-b4064228b',
      behance: '',
      resumeUrl: '/Skandha-Guhan-Resume.pdf',
      openTo: ['Product Design internships', 'Freelance UX/UI', 'Full-time roles'],
      invitation:
        'Whether you have a product idea, a team looking for a thoughtful designer, or just want to talk craft and systems, my inbox is always open.',
      replyTime: 'Usually replies within 24 hours',
    },
    contactLinks: [
      {
        label: 'Email Skandha',
        url: 'mailto:skandhaguhank@gmail.com',
      },
      {
        label: 'LinkedIn',
        url: 'https://www.linkedin.com/in/skandhaguhan-karthikeyan-b4064228b',
      },
      {
        label: 'Résumé (PDF)',
        url: '/Skandha-Guhan-Resume.pdf',
      },
      {
        label: 'Framer Portfolio',
        url: 'https://skandhaguhan.framer.website/',
      },
    ],
    roomSections: [
      {
        id: 'about-bookshelf',
        propKind: 'bookshelf',
        propLabel: 'AUTOBIOGRAPHY',
        navLabel: 'Autobiography',
        panelTitle: 'My Story',
        subtitle: 'The human behind the pixels',
        contentKind: 'bio',
      },
      {
        id: 'about-desk',
        propKind: 'desk',
        propLabel: 'SKILLS',
        navLabel: 'Skills',
        panelTitle: 'Skills & Tools',
        subtitle: 'Jack of all trades is a master of none, but I sure am a master of some.',
        contentKind: 'skills-tools',
      },
      {
        id: 'about-noticeboard',
        propKind: 'noticeboard',
        propLabel: 'WORK EXPERIENCE',
        navLabel: 'Work Experience',
        panelTitle: 'Work Experience',
        subtitle: 'Four design roles since December 2024',
        contentKind: 'quests',
      },
      {
        id: 'about-plant',
        propKind: 'plant',
        propLabel: 'CHEST',
        navLabel: 'Chest',
        panelTitle: 'Life Outside Pixels',
        subtitle: 'Important chapters of my life',
        contentKind: 'chapters',
      },
      {
        id: 'about-photo',
        propKind: 'photo',
        propLabel: 'CONTACT',
        navLabel: 'Contact',
        panelTitle: 'Contact & Links',
        subtitle: 'Open for work — say hello',
        contentKind: 'contact',
      },
    ],
  },

  quests: [
    {
      id: 'quest-beartown',
      logo: 'beartown',
      logoSrc: logoBeartown,
      title: 'Beartown',
      role: 'Head of Design',
      organisation: 'Beartown',
      domain: 'Merchandise brand',
      dates: 'Dec 2024 – Aug 2025',
      status: 'completed',
      highlights: [
        'Set product and brand direction with leadership, aligned to business goals.',
        'Designed T-shirt graphics and product assets for the merchandise line.',
        'Established a design system and guidelines so the brand stays consistent without me.',
      ],
    },
    {
      id: 'quest-thetazero',
      logo: 'thetazero',
      logoSrc: logoThetaZero,
      title: 'ThetaZero',
      role: 'UX Designer',
      organisation: 'ThetaZero',
      dates: 'Jun – Jul 2025',
      status: 'completed',
      highlights: [
        'Ran user research and field studies to test product ideas and surface real user pain points.',
        'Turned the findings into sitemaps and user journey flows that shaped navigation, working closely with stakeholders on usability.',
      ],
    },
    {
      id: 'quest-handmade-tales',
      logo: 'handmade-tales',
      logoSrc: logoHandmadeTales,
      title: 'Handmade Tales',
      role: 'In-house Designer',
      organisation: 'Handmade Tales',
      domain: 'E-commerce brand',
      dates: 'Aug 2025 – Jan 2026',
      status: 'completed',
      highlights: [
        "Designed and launched the company's Shopify website from concept to live: information architecture, wireframes, prototypes, responsive UI and custom sections.",
        'Revamped the brand identity, aligning it with business goals and customer needs.',
      ],
      caseStudyUrl: 'https://skandhaguhan.framer.website/handmade-tales',
    },
    {
      id: 'quest-mastered',
      logo: 'mastered',
      logoSrc: logoMastered,
      title: 'Mastered',
      role: 'Freelance UI/UX Designer',
      organisation: 'Mastered',
      domain: 'Online learning app',
      dates: 'May – Jul 2026',
      status: 'in-progress',
      highlights: [
        "Designed the app's complete interface and design system, from onboarding through to lessons, working directly with the CEO and CTO.",
        "Shaped the course page's information hierarchy, including a color-coded tag system for difficulty and duration.",
        'Added marketing ideas and an Indian-user perspective to make the product feel more universal.',
      ],
    },
  ],

  projects: [
    {
      id: 'traveligo',
      title: 'TRAVELIGO',
      role: 'Ui/Ux Designer',
      timeline: '1.5 Months · Passion Project',
      shortSummary:
        'Adventure has no age limit. It all began during a family emergency when my grandparents needed to travel to the city immediately. Witnessing this firsthand made me question why something as essential as travel remains so complicated and overwhelming for senior citizens and those who are less familiar with technology.',
      problem:
        'Senior citizens and digitally inexperienced users often struggle to book travel independently because existing platforms are complex and confusing, increasing dependency on family members during travel.',
      // Note: Case study ends with "The Gyan" (reflection/learnings) rather than post-launch metrics
      outcome:
        'Designed a focused 3-mode (Train, Hotel, Flight), 3-step (Filling, Choosing, Paying) experience with natural-language AI Assist, tactile cassette-inspired controls, and a prominent Help button. Key reflection: "Designing for someone is not the same as designing like someone". TODO: Add quantitative outcome metrics if desired.',
      keyImages: [
        {
          src: traveligoCover,
          alt: 'Traveligo project cover',
        },
        {
          src: traveligoHero,
          alt: 'Traveligo case study hero',
        },
        {
          src: traveligoShowcase,
          alt: 'Traveligo UI showcase',
        },
      ],
      caseStudyUrl: 'https://skandhaguhan.framer.website/travilgo',
    },
    {
      id: 'handmade-tales',
      title: 'Handmade Tales',
      role: 'Digital product designer (In-house designer)',
      timeline: 'Aug 2025 - Jan 2026',
      // TODO: The /handmade-tales Framer page is a 29-slide image deck with no HTML body text
      shortSummary:
        'TODO: Add short summary for Handmade Tales (the Framer case study is a 29-slide image deck without HTML text).',
      problem: 'TODO: Add problem statement for Handmade Tales.',
      outcome:
        '"Working with Skandha felt like handing our brand to someone who truly cared. He took the time to understand our story and values, and his thoughtful approach and attention to detail made the final result even better than we imagined. He delivered on time and we’d happily recommend him." — Saranya, Co-founder & Creative Director, Handmade Tales. TODO: Add project outcome details.',
      keyImages: [
        {
          src: handmadeTalesCover,
          alt: 'Handmade Tales project cover',
        },
        {
          src: handmadeTalesSlide1,
          alt: 'Handmade Tales case study title slide',
        },
        {
          src: handmadeTalesSlide2,
          alt: 'Handmade Tales case study overview slide',
        },
      ],
      caseStudyUrl: 'https://skandhaguhan.framer.website/handmade-tales',
    },
  ],

  aiIntro: {
    heading: 'The Ai way',
    tagline: 'AI is my horsepower not my driver',
    body: "AI wasn't used to make design decisions for me, it was used to remove repetitive research and exploration work so I could spend more time evaluating ideas, validating assumptions, and refining the final experience.",
  },

  // Stage titles match https://skandhaguhan.framer.website/ai; hover details were not in static HTML
  // Adding a new AI workflow stage is a single-object addition here.
  aiWorkflow: [
    {
      id: 'problem-brief',
      propKind: 'monitor',
      stage: 'Problem brief',
      aiDoes: 'TODO: Describe what AI assists you with during the Problem brief stage.',
      humanDecides: 'TODO: Describe what you decide yourself during the Problem brief stage.',
      tools: ['TODO: Add AI tools used in this stage'],
      isPlaceholder: true,
    },
    {
      id: 'secondary-research',
      propKind: 'whiteboard',
      stage: 'Secondary research',
      aiDoes: 'TODO: Describe what AI assists you with during Secondary research.',
      humanDecides: 'TODO: Describe what you decide yourself during Secondary research.',
      tools: ['TODO: Add AI tools used in this stage'],
      isPlaceholder: true,
    },
    {
      id: 'primary-research',
      propKind: 'notes',
      stage: 'Primary research',
      aiDoes: 'TODO: Describe what AI assists you with during Primary research.',
      humanDecides: 'TODO: Describe what you decide yourself during Primary research.',
      tools: ['TODO: Add AI tools used in this stage'],
      isPlaceholder: true,
    },
    {
      id: 'validation',
      propKind: 'monitor',
      stage: 'Validation',
      aiDoes: 'TODO: Describe what AI assists you with during Validation.',
      humanDecides: 'TODO: Describe what you decide yourself during Validation.',
      tools: ['TODO: Add AI tools used in this stage'],
      isPlaceholder: true,
    },
    {
      id: 'design-exploration',
      propKind: 'whiteboard',
      stage: 'Design Exploration',
      aiDoes: 'TODO: Describe what AI assists you with during Design Exploration.',
      humanDecides: 'TODO: Describe what you decide yourself during Design Exploration.',
      tools: ['TODO: Add AI tools used in this stage'],
      isPlaceholder: true,
    },
    {
      id: 'usability-testing',
      propKind: 'notes',
      stage: 'Usability Testing',
      aiDoes: 'TODO: Describe what AI assists you with during Usability Testing.',
      humanDecides: 'TODO: Describe what you decide yourself during Usability Testing.',
      tools: ['TODO: Add AI tools used in this stage'],
      isPlaceholder: true,
    },
  ],
};
