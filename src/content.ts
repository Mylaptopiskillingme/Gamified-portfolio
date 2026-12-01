/**
 * Single source of truth for all portfolio content.
 * Extracted verbatim from https://skandhaguhan.framer.website/
 *
 * Adding a new project is a single-object addition to `CONTENT.projects`.
 */

import traveligoCover from './assets/projects/traveligo/cover.png';
import traveligoHero from './assets/projects/traveligo/hero.png';
import traveligoShowcase from './assets/projects/traveligo/showcase.png';
import handmadeTalesCover from './assets/projects/handmade-tales/cover.png';
import handmadeTalesSlide1 from './assets/projects/handmade-tales/slide-1.png';
import handmadeTalesSlide2 from './assets/projects/handmade-tales/slide-2.png';

export interface ContactLink {
  readonly label: string;
  readonly url: string;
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

export interface AboutContent {
  readonly name: string;
  readonly role: string;
  readonly tagline: string;
  readonly heroSubcopy: string;
  readonly bio: readonly string[];
  readonly skills: readonly string[];
  readonly tools: readonly string[];
  readonly education: readonly string[];
  readonly workHistory: readonly WorkHistoryItem[];
  readonly testimonials: readonly Testimonial[];
  readonly contactLinks: readonly ContactLink[];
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
  readonly stage: string;
  readonly humanRole: string;
  readonly aiRole: string;
}

export interface PortfolioContent {
  readonly about: AboutContent;
  readonly projects: readonly ProjectContent[];
  readonly aiWorkflow: readonly AiWorkflowStage[];
}

export const CONTENT: PortfolioContent = {
  about: {
    name: 'Skandha Guhan',
    role: 'Product Designer',
    tagline: 'A Digital Craftsman that delivers results.',
    heroSubcopy:
      "As a product designer, I don't just design screens, but craft experiences. Screens come and go, but emotions stay a lifetime. What a privilege it is to design them.",
    bio: [
      'Me - boy live Chennai love travel, cars, animals, football and food.',
      'In design – Love make difference in world, one pixel at a time, make big bad systems, small and happy make me happy.',
      "Lil more stuff - My adhd brain think outside box cuz me don't know where box is, also love finding limits and breaking them. Me create my own limits, that's where design is best.",
      'I learnt discipline from football, empathy from animals, and balance from food. None of them were design lessons, but somehow, they became the foundation of how I design.',
    ],
    // TODO: Confirm/expand explicit skill tags — only general craft & values were in text on the Framer site
    skills: [
      'Product Design',
      'UI/UX Design',
      'TODO: Add specific skills (e.g., Design Systems, Prototyping, User Research)',
    ],
    // TODO: Other tools on the Framer homepage ("Fluent / Learning / Next project" & "Supercharged by:") were rendered as icon images without alt text
    tools: [
      'Figma',
      'TODO: List the rest of your tools from the Fluent / Learning / Supercharged by icon strips',
    ],
    // TODO: Education section was not present on https://skandhaguhan.framer.website/
    education: ['TODO: Add education details (degree, college, years)'],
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
    // TODO: Direct email / LinkedIn / social links were not present in the Framer HTML (Contact uses a Framer form)
    contactLinks: [
      {
        label: 'Framer Portfolio',
        url: 'https://skandhaguhan.framer.website/',
      },
      {
        label: 'About / Contact Page',
        url: 'https://skandhaguhan.framer.website/about-me',
      },
      {
        label: 'TODO: Add Email (mailto:...)',
        url: 'https://skandhaguhan.framer.website/about-me',
      },
      {
        label: 'TODO: Add LinkedIn URL',
        url: 'https://skandhaguhan.framer.website/about-me',
      },
    ],
  },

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
      // TODO: The /handmade-tales Framer page is a 29-slide image deck with no HTML body text — paste your preferred short summary, problem, and outcome here
      shortSummary:
        'TODO: Add short summary for Handmade Tales (the Framer case study is currently a 29-slide image deck without HTML text).',
      problem:
        'TODO: Add problem statement for Handmade Tales.',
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

  // Placeholder stages matching the 6 stages on https://skandhaguhan.framer.website/ai
  // Fill in your exact humanRole / aiRole details in a later stage.
  aiWorkflow: [
    {
      id: 'problem-brief',
      stage: 'Problem brief',
      humanRole: 'TODO: What I do fully myself',
      aiRole: 'TODO: What AI assists me with',
    },
    {
      id: 'secondary-research',
      stage: 'Secondary research',
      humanRole: 'TODO: What I do fully myself',
      aiRole: 'TODO: What AI assists me with',
    },
    {
      id: 'primary-research',
      stage: 'Primary research',
      humanRole: 'TODO: What I do fully myself',
      aiRole: 'TODO: What AI assists me with',
    },
    {
      id: 'validation',
      stage: 'Validation',
      humanRole: 'TODO: What I do fully myself',
      aiRole: 'TODO: What AI assists me with',
    },
    {
      id: 'design-exploration',
      stage: 'Design Exploration',
      humanRole: 'TODO: What I do fully myself',
      aiRole: 'TODO: What AI assists me with',
    },
    {
      id: 'usability-testing',
      stage: 'Usability Testing',
      humanRole: 'TODO: What I do fully myself',
      aiRole: 'TODO: What AI assists me with',
    },
  ],
};
