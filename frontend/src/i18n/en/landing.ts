export default {
  skipToContent: 'Skip to content',
  nav: {
    how: 'How it works',
    features: 'Features',
    showcase: 'Showcase',
    login: 'Login',
    getStarted: 'Start your saga',
    enterWorlds: 'Enter your worlds',
    ariaLabel: 'Landing navigation',
  },
  hero: {
    eyebrow: 'Tera-Story · Interactive storytelling',
    badge: 'Premium AI interactive storytelling platform',
    title: 'An interactive storytelling platform',
    titleAccent: 'that remembers every choice',
    subtitle: 'AI writes the next chapter from your choices, remembers characters and consequences so the story never loops.',
    fact: '3-level maps, 40+ achievements, progress saved after every chapter.',
    ctaPrimary: 'Start your saga',
    ctaSecondary: 'See how it works',
    videoLabel: 'Tera-Story cinematic hero preview',
    frameLabel: 'Tera-Story reader preview: chapter list, chapter prose and choices',
    frameUrl: 'terastory.app / play / chapter 07',
    frameChapters: 'Chapters',
    frameCh1: '05 · The temple gate',
    frameCh2: '06 · A whisper',
    frameCh3: '07 · Light in the mist',
    frameProseLabel: 'Chapter 07 · Passage 02',
    frameProse: 'The road to the temple fades into the mist. [[char:Lan]] walks ahead, her hand still marked by the lantern that just went out.',
    frameChoice1: '1 · Light the last lantern',
    frameChoice2: '2 · Wait for Lan to decide',
  },
  how: {
    title: 'How it works',
    subtitle: 'Three steps from an idea to a playthrough with characters, a map and choices.',
    items: [
      { title: 'Build a world', description: 'Declare lore, resources and organizations. AI can draft a first pass for you.' },
      { title: 'Choose a character', description: 'Create a protagonist before the first chapter opens. Stats and personality follow the whole playthrough.' },
      { title: 'Read and decide', description: 'Each chapter ends with 3–4 choices. The story records the outcome and continues from there.' },
    ],
  },
  moment: {
    title: 'Traces of choice',
    quote: 'Every choice leaves a trace.',
  },
  mediaPanel: {
    badge: 'Hero preview',
    chapterLabel: 'Live chapter',
    chapterTitle: 'The Starless Gate Opens',
    arcBadge: 'Arc II\nEcho active',
    description: 'Your protagonist raises the lantern. Gold threads ignite across the ruined observatory, mapping every promise, betrayal, and path not taken.',
    choices: [
      'Negotiate with the Archivist',
      'Enter the mirror continent',
      'Invoke the ember oath',
      'Send a whisper ahead',
    ],
  },
  stats: {
    geography: 'world geography',
    tools: 'story tools',
    achievements: 'achievements',
    paths: 'branching paths',
  },
  features: {
    eyebrow: 'Why it feels alive',
    title: 'A story platform with game-state memory.',
    subtitle: 'Instead of one-off chat, Tera-Story coordinates writer, context, image, support, and map agents around persistent entities.',
    items: [
      {
        title: 'AI writer agents',
        description: 'Two-pass story generation blends cinematic prose with persistent game-state updates.',
      },
      {
        title: 'Living worlds',
        description: 'Create continents, regions, locations, factions, resources, lore, and evolving conflicts.',
      },
      {
        title: 'RPG progression',
        description: 'Track stats, relationships, items, abilities, combat encounters, echoes, and achievements.',
      },
      {
        title: 'Interactive maps',
        description: 'Explore AI-generated geography with discovered locations and story-aware travel routes.',
      },
      {
        title: 'Choice consequences',
        description: 'Past choices return in later chapters as Echoes, so nothing you do is forgotten.',
      },
      {
        title: 'Play with friends',
        description: 'Share playthroughs and compare weekly leaderboards with other storytellers.',
      },
    ],
  },
  showcase: {
    eyebrow: 'Showcase',
    title: 'From blank premise to playable saga.',
    description: 'Design a world, create a protagonist, then let the system generate chapters, choices, maps, collectibles, and consequences that keep evolving.',
    highlights: [
      'Branching choices with delayed consequences',
      'AI-generated cards, whispers, and chronicle recaps',
      'Character-first adventures with custom progression',
      'Vietnamese and English storytelling support',
    ],
    cards: [
      { label: 'Protagonist', value: 'Oathbound cartographer' },
      { label: 'Current location', value: 'The Glass Meridian' },
      { label: 'Faction pressure', value: 'Archivists +14' },
      { label: 'Relic discovered', value: 'Solar Ink Prism' },
    ],
  },
  cinematic: {
    eyebrow: 'Cinematic previews',
    title: 'Every screen feels like a story moment.',
    description: 'World maps, prose, character sheets, and collectible cards — all rendered with the same cinematic dark + gold premium language.',
    worldMap: {
      label: 'World intelligence',
      title: 'Living geography',
      description: 'Explore continents, regions, and discovered locations with story-aware travel routes.',
    },
    reader: {
      label: 'Story studio',
      title: 'Cinematic chapters',
      description: 'Generated prose, choices, and consequences delivered in a premium reader flow.',
    },
    character: {
      label: 'Protagonist',
      title: 'RPG character sheet',
      description: 'Stats, inventory, abilities, and relationship threads that remember every choice.',
    },
    gallery: {
      label: 'Collectibles',
      title: 'Story card gallery',
      description: 'Unlock pivotal scenes as rare, epic, and legendary cards to share and revisit.',
    },
  },
  faq: {
    eyebrow: 'Questions',
    title: 'Built for ambitious story worlds.',
    questions: [
      {
        question: 'Is Tera-Story a writing app or a game?',
        answer: 'Both. It reads like premium interactive fiction while preserving RPG-style entities, stats, choices, maps, and progression.',
      },
      {
        question: 'Do I need to log in to view the landing page?',
        answer: 'No. The homepage is public. Logged-in players get a direct path back to their worlds.',
      },
    ],
  },
  cta: {
    title: 'Ready to open the next gate?',
    description: 'Start with one protagonist and one world. Tera-Story will help the saga grow into maps, factions, echoes, chapters, and legends.',
    primary: 'Start your saga',
    login: 'Login',
  },
  footer: {
    copyright: '© 2026 Tera-Story. AI-powered interactive storytelling.',
    links: {
      login: 'Login',
      register: 'Register',
      worlds: 'Worlds',
    },
  },
} as const;