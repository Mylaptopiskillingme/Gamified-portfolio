/**
 * Single source of truth for all portfolio content.
 * Extracted verbatim from https://skandhaguhan.framer.website/
 *
 * One-object additions:
 * - Add a project       -> append 1 object to `CONTENT.projects`
 * - Add an About prop   -> append 1 object to `CONTENT.about.roomSections`
 * - Add a Quest         -> append 1 object to `CONTENT.quests`
 * - Add an AI stage     -> append 1 object to `CONTENT.aiWorkflow.stages`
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
import type { HouseSceneId } from './constants';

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

export type ExhibitTheme = 'travel' | 'craft' | 'learning' | 'generic';

export interface ProjectHighlight {
  readonly label: string;
  readonly detail: string;
}

export interface ProjectContent {
  readonly id: string;
  readonly title: string;
  readonly role: string;
  readonly timeline: string;
  readonly shortSummary: string;
  readonly problem: string;
  readonly outcome: string;
  readonly highlights?: readonly ProjectHighlight[];
  readonly liveUrl?: string;
  readonly keyImages: readonly ProjectImage[];
  readonly caseStudyUrl: string;
  readonly exhibitTheme?: ExhibitTheme;
  readonly keyImage?: string;
}

export type AiStepActor = 'me' | 'ai' | 'both';

export interface AiWorkflowStep {
  readonly who: AiStepActor;
  readonly text: string;
}

export interface AiWorkflowBranch {
  readonly id: string;
  readonly label: string;
  readonly steps: readonly AiWorkflowStep[];
}

export interface AiWorkflowProof {
  readonly project: string;
  readonly note: string;
  readonly url: string;
}

export interface AiWorkflowStage {
  readonly id: string;
  readonly number: number;
  readonly name: string;
  readonly story: string;
  readonly branchPrompt?: string;
  readonly branches?: readonly AiWorkflowBranch[];
  readonly steps: readonly AiWorkflowStep[];
  readonly proof: AiWorkflowProof | null;
}

export interface AiWorkflowContent {
  readonly headline: string;
  readonly legend: {
    readonly me: string;
    readonly ai: string;
  };
  readonly stages: readonly AiWorkflowStage[];
}

export type IntroExpression = 'neutral' | 'talking' | 'smile' | 'surprised';

export interface IntroChoice {
  readonly id: 'tour' | 'explore';
  readonly label: string;
}

export type DialogueLineEntry =
  | string
  | {
      readonly text: string;
      readonly expression?: IntroExpression;
    };

export interface HouseGreeting {
  readonly lines: readonly DialogueLineEntry[];
}

export interface IntroContent {
  readonly speaker: string;
  readonly lines: readonly DialogueLineEntry[];
  readonly choices: readonly IntroChoice[];
}

export interface PortfolioContent {
  readonly intro: IntroContent;
  /** First-visit host greetings keyed by house scene ID (1 object = 1 house greeting). */
  readonly houseGreetings: Partial<Record<HouseSceneId, HouseGreeting>>;
  readonly about: AboutContent;
  /** Work experience entries rendered in the About Me "Quest Log" (1 object = 1 quest). */
  readonly quests: readonly QuestEntry[];
  readonly projects: readonly ProjectContent[];
  readonly aiIntro: {
    readonly heading: string;
    readonly tagline: string;
    readonly body: string;
  };
  readonly aiWorkflow: AiWorkflowContent;
}

export const CONTENT: PortfolioContent = {
  intro: {
    speaker: 'Skandha',
    lines: [
      "Hey! I'm Skandha, a digital product designer. Welcome to my townfolio.",
      'Use WASD or the arrow keys to move around and explore and the E key to interact.',
      "There are three houses to explore:\n\nAbout Me, has my story, skills and experience.\nMy Work, has my case studies.\nHow I Use AI, shows where AI helps me, and what I always do myself.\n\nI'll meet you again inside each house.",
      'You can earn coins by checking out the houses or collecting them on the road, and you can use them to buy animals to ride on or buy pets.',
      "In a hurry? 'Skip to classic portfolio' at the top right gives you everything on one clean page, and Contact is always one click away.",
      "Well, that's it. Get exploring!",
    ],
    choices: [],
  },
  houseGreetings: {
    about: {
      lines: [
        'Welcome to About Me! This is where you get to know the person behind the pixels.',
        "Walk up to anything with a 'Press E' bubble to open a piece of my story: skills, experience and more.",
        'For the best flow, start at Autobiography on the left, work your way through Skills and Work Experience, and finish at the Chest.',
      ],
    },
    work: {
      lines: [
        'Welcome to My Work! Every piece on display is a case study. Stand in front of one and press E for a quick preview.',
      ],
    },
    ai: {
      lines: [
        'Welcome to the workshop! This is how a design problem travels through my process, from first brief to final test.',
        "Follow the numbered path from 1 to 6. At every stop you'll see what AI helps with, and what I always do myself.",
        "Not sure how to read the colours? The '?' sign by the door explains it.",
      ],
    },
  },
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
      caseStudyUrl: '/case-studies/handmade-tales/index.html',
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
        'A simplified travel booking app designed for senior citizens and digitally inexperienced users, inspired by a family emergency when my grandparents struggled to book an urgent trip on their own.',
      problem:
        'Existing travel platforms overwhelm senior citizens and less tech savvy users with dense layouts and complex flows, forcing them to rely on family members for essential trips.',
      outcome:
        'Delivered an accessible 3 mode, 3 step travel booking concept with tactile controls and natural language AI Assist, rooted in the lesson that designing for someone is not the same as designing like someone.',
      highlights: [
        {
          label: 'Simplified the booking flow',
          detail:
            'Narrowed the experience to 3 core modes (Train, Hotel, Flight) and 3 clear steps (Filling, Choosing, Paying) to reduce cognitive load.',
        },
        {
          label: 'Designed for familiarity and trust',
          detail:
            'Introduced tactile cassette inspired controls, clear hierarchy, and a prominent Help button so users can navigate independently.',
        },
        {
          label: 'Added natural language AI Assist',
          detail:
            'Enabled users to describe their trip in plain language instead of struggling with crowded filters and complex forms.',
        },
      ],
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
      exhibitTheme: 'travel',
      keyImage: 'src/assets/projects/traveligo/cover.png',
    },
    {
      id: 'handmade-tales',
      title: 'Handmade Tales',
      role: 'Digital product designer (In-house designer)',
      timeline: 'Aug 2025 - Jan 2026',
      shortSummary:
        'A 5 month brand and Shopify storefront redesign for Handmade Tales, an artisan ecommerce marketplace connecting modern homes with traditional Indian craft.',
      problem:
        'The original storefront hurt trust and conversion. Weak contrast, uneven grids, and competing buy buttons broke the shopping flow, while craft history was buried at the bottom with no connection to the makers.',
      outcome:
        'Shipped a cohesive, founder friendly Shopify storefront that pairs clear shopping hierarchy with dedicated artisan storytelling and collapsible craft history.',
      highlights: [
        {
          label: 'Grounded the brand',
          detail:
            'Replaced loud, inconsistent visuals with a calm earth and stone identity so vibrant handmade pieces take center stage.',
        },
        {
          label: 'Balanced story with shopping',
          detail:
            'Rebuilt the homepage into an alternating product and story rhythm, added "The Unsung Heroes" artisans hub, and moved craft lore into collapsible product page drawers.',
        },
        {
          label: 'Shipped live on Shopify',
          detail:
            "Designed within Shopify's native theme system so the founders can add new inventory without breaking layouts.",
        },
      ],
      liveUrl: 'https://shophandmadetales.com/',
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
      caseStudyUrl: '/case-studies/handmade-tales/index.html',
      exhibitTheme: 'craft',
      keyImage: 'src/assets/projects/handmade-tales/cover.png',
    },
  ],

  aiIntro: {
    heading: 'The Ai way',
    tagline: 'AI is my horsepower not my driver',
    body: "AI wasn't used to make design decisions for me, it was used to remove repetitive research and exploration work so I could spend more time evaluating ideas, validating assumptions, and refining the final experience.",
  },

  aiWorkflow: {
    headline: 'AI widens the view. I make the call.',
    legend: {
      me: 'What I do fully myself',
      ai: 'What AI assists me with',
    },
    stages: [
      {
        id: 'problem',
        number: 1,
        name: 'Problem brief',
        story: 'Start with the real problem',
        branchPrompt: 'Choose your user group',
        branches: [
          {
            id: 'casual',
            label: 'Casual Users',
            steps: [
              {
                who: 'me',
                text: "Meet and talk with users, have a casual conversation and find what are the pain points they're having in their day to day life",
              },
              {
                who: 'me',
                text: 'Locate and target the gap or the unmet need',
              },
              {
                who: 'ai',
                text: 'Search to see if there already is a solution for this, if so enquire why that solution is not being used',
              },
              {
                who: 'me',
                text: 'Find the closest solution and do SWOT analysis',
              },
              {
                who: 'both',
                text: 'Gather all the insights and restructure the problem statement to rightfully serve the unmet need',
              },
            ],
          },
          {
            id: 'edge-case',
            label: 'Edge Case Users',
            steps: [
              {
                who: 'me',
                text: 'Find and locate an edge case user to whom you can deliver the maximum impact (eg last mile riders)',
              },
              {
                who: 'me',
                text: 'Shadow them for the whole day and document their end to end journey and their touch points.',
              },
              {
                who: 'me',
                text: 'Have a casual conversation with the rider and reinforce your learnings to make sure you have all the right facts',
              },
              {
                who: 'both',
                text: 'Synthesise all your research and come up with a gap or an unmet need and create a problem statement',
              },
            ],
          },
        ],
        steps: [],
        proof: null,
      },
      {
        id: 'secondary',
        number: 2,
        name: 'Secondary research',
        story: 'Read everything',
        proof: null,
        steps: [
          { who: 'ai', text: 'Expand and accelerate research' },
          { who: 'ai', text: 'Synthesise research and surface key insights' },
          {
            who: 'me',
            text: 'I infer and make the conclusion after looking through the targeted research and the sources',
          },
        ],
      },
      {
        id: 'primary',
        number: 3,
        name: 'Primary research',
        story: 'Talk to real people',
        proof: null,
        steps: [
          { who: 'ai', text: 'Use AI to generate deeper, more targeted questions' },
          { who: 'me', text: 'Choose the right method for primary research' },
        ],
      },
      {
        id: 'validation',
        number: 4,
        name: 'Validation',
        story: 'Check the problem is real',
        proof: null,
        steps: [
          {
            who: 'ai',
            text: 'Use AI to synthesise primary and secondary research, validate the problem, and refine the brief',
          },
          {
            who: 'me',
            text: "Evaluate the refined briefs against the identified problem or unmet need to determine whether they effectively address the gap and satisfy the target user's expectations.",
          },
        ],
      },
      {
        id: 'design',
        number: 5,
        name: 'Design exploration',
        story: 'Make, compare, combine',
        proof: null,
        steps: [
          {
            who: 'me',
            text: 'Create the first concepts myself for an unfiltered starting point',
          },
          {
            who: 'ai',
            text: 'Use multiple AI tools to rapidly generate and compare multiple screen directions to widen my field of view',
          },
          { who: 'ai', text: 'Critique my final iteration and suggest refinements' },
          { who: 'me', text: 'Combine the strongest ideas into my own iteration' },
        ],
      },
      {
        id: 'usability',
        number: 6,
        name: 'Usability testing',
        story: 'Try to break it',
        proof: null,
        steps: [
          {
            who: 'ai',
            text: 'Use AI to stress-test my designs from different user perspectives before real testing',
          },
          {
            who: 'me',
            text: 'Test the digital prototype with target users in real-world scenarios to evaluate its intuitiveness, usability, and effectiveness in addressing the identified problem.',
          },
        ],
      },
    ],
  },
};
