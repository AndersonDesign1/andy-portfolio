interface CaseStoryMediaBase {
  frame: "browser" | "phone" | "plain";
  label: string;
  poster?: string;
  src?: string;
  webm?: string;
}

/** A clip under the brief, after the last step, or inside one step (which then needs its number). */
export type CaseStoryMedia = CaseStoryMediaBase &
  (
    | { slot: "hero" | "steps"; step?: number }
    | {
        slot: "step";
        /** The step the clip sits in, counting from 1. */
        step: number;
      }
  );

/** The case study as told on the page, in Anderson's own voice. */
export interface CaseStory {
  /** Extra links beside the website: source code, a blog post. */
  links?: { href: string; label: string }[];
  media?: CaseStoryMedia[];
  /** Where it landed, in a short paragraph. */
  outcome?: string;
  overview: string;
  /** What went wrong along the way, and how it was solved. */
  problems?: { heading: string; problem: string; solution: string }[];
  steps: {
    body: string;
    heading: string;
    name: string;
    /** How long the step took. Left out when it simply kept going. */
    when?: string;
  }[];
  title: string;
  tools: string;
  when: string;
  why: string;
}

export interface CaseStudy {
  approach: {
    collaboration: string;
    iterations: string[];
    keyDecisions: {
      decision: string;
      rationale: string;
    }[];
    methodology: string;
    phases: {
      activities: string[];
      duration: string;
      name: string;
    }[];
    research: string[];
    userFeedback: string;
    wireframes?: string[];
  };
  challenge: {
    constraints: string[];
    context: string;
    metrics: string[];
    problem: string;
  };
  gallery: {
    images: {
      alt: string;
      src: string;
      title: string;
    }[];
  };
  goals: {
    primary: string[];
    stakeholder: string[];
    success: string[];
  };
  hero: {
    client: string;
    duration: string;
    heroImage: string;
    liveUrl?: string;
    overview: string;
    technologies: string[];
    title: string;
  };
  story?: CaseStory;
  results: {
    achievements: string[];
    beforeAfter: {
      after: string;
      before: string;
      improvement: string;
      metric: string;
    }[];
    deliverables: string[];
    metrics: string[];
    testimonials?: {
      name: string;
      quote: string;
      role: string;
    }[];
  };
}

export interface CaseStudyNavigation {
  next?: {
    slug: string;
    title: string;
  };
  prev?: {
    slug: string;
    title: string;
  };
}
