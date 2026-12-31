import type { Content } from "./index";

export const en: Content = {
  title: "Valère Douillé, freelance front-end developer",
  job: "Freelance front-end developer.",
  tagline: "Interfaces with real depth.",
  skipLink: "Skip to content",
  mainNav: "Main navigation",
  sections: {
    projects: { id: "projects", title: "Projects" },
    path: { id: "experience", title: "Experience" },
    contact: { id: "contact", title: "Contact" },
  },
  projects: {
    "mobility-business": {
      name: "Mobility Business",
      teaser: "TotalEnergies' mobility portal for businesses",
      context: "TotalEnergies, since December 2024",
      summary:
        "The portal where companies manage their cards, badges and fleet, and keep track of their mobility spending.",
      work: [
        "Redesign of the card ordering flow, with a form generation library.",
        "An accessible search field for the design system, fully usable with a keyboard.",
        "Redesign of billing and transaction exports.",
        "Progressive rollouts, automated tests and production monitoring.",
      ],
      role: "Frontend Software Engineer, freelance",
    },
    stamina: {
      name: "Stamina",
      teaser: "Running with friends in a 3D world",
      context: "Personal project, in progress",
      summary: "An iOS running app where friends compete, solo or in groups, in a 3D world.",
      work: [
        "A weekly running goal, a leaderboard between friends and invite links.",
        "A 3D runner, prepared in Blender and rendered on the phone with React Three Fiber.",
        "A real route along the Seine, generated from OpenStreetMap data.",
        "An AI-assisted workflow to scope and document each feature.",
      ],
      role: "Design and development",
      screens: {
        seine: "The 3D runner, seen from behind, on a tree-lined track along the Seine",
        home: "The home screen, in French: two of this week's three runs done, and a recap of last week",
        leaderboard:
          "The weekly leaderboard between six friends, in French, with their runs and kilometres",
      },
      screensNote: "App in development, shown with sample data. Map:",
    },
    reconomia: {
      name: "Reconomia",
      teaser: "Two mobile apps",
      context: "Boulanger Group, February to August 2024",
      summary:
        "Two mobile apps for the Boulanger Group startup that gives home appliances a second life, from warehouse assessment to refurbishment.",
      work: [
        "Artisan, for managing refurbishment: architecture designed from the Figma mockups, then the app built from scratch.",
        "Also in Artisan: Keycloak authentication, API integration, reusable components and animated interfaces.",
        "Qualification, for assessing products in the warehouse: state management rework and data integration throughout the flow.",
        "QR code scanning to identify the product to assess.",
      ],
      role: "Front-end developer, freelance",
      url: "https://www.reconomia.com/",
    },
    "e-survey": {
      name: "e-survey",
      teaser: "Build your own surveys",
      context: "MIS Group, around two years",
      summary:
        "A market research platform to create custom surveys, send them to a panel of respondents and track the responses.",
      work: [
        "Survey builder UI in React, with 15 question types. I was its only front-end developer.",
        "Design of the data exchange between the UI and the dedicated REST API.",
        "Response tracking with automatic quota management.",
        "Integration of MIS Group's respondent panel into the platform.",
        "Global state with MobX, authentication, and React component optimization to avoid unnecessary re-renders.",
      ],
      role: "Front-end developer",
      url: "https://www.e-survey.io/en/",
      imageAlt:
        "The e-survey questionnaire editor, in French: outline on the left, sections and questions on the right",
    },
  },
  projectPage: {
    work: "What I did",
    role: "My role",
    tech: "Technologies",
    visit: "Visit the site",
    similar: "Have a similar project?",
    close: "Close",
  },
  path: [
    {
      dates: "Since December 2024",
      company: "TotalEnergies, via WayKonect",
      text: "Mobility Business, the mobility portal for businesses",
    },
    {
      dates: "February to August 2024",
      company: "Boulanger Group",
      text: "Reconomia, two mobile apps",
    },
    { dates: "2023", company: "Freelance", text: "I went out on my own, in Lille" },
    {
      dates: "Before 2023",
      company: "MIS Group",
      text: "More than five years, around two of them on e\u2011survey",
    },
  ],
  emailLink: "Email",
  cv: { label: "CV (PDF)", href: "/cv/CV-Valere-Douille-EN.pdf" },
  contact: {
    cta: "Let's talk about your project",
    context: "Freelance, based in Lille, France",
    text: "Tell me what you need in a few lines and I'll reply by email.",
  },
  credits: { models: "3D models:", by: "by", and: "and", changes: "simplified, licensed under" },
};
