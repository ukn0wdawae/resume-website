export type Site = {
  TITLE: string
  DESCRIPTION: string
  EMAIL: string
  NUM_POSTS_ON_HOMEPAGE: number
  POSTS_PER_PAGE: number
  SITEURL: string
}

export type Link = {
  href: string
  label: string
}

export const SITE: Site = {
  TITLE: 'Manvith Reddy Dayam ',
  DESCRIPTION:
    'Engineering portfolio of Manvith Reddy Dayam. Selected projects in software engineering, machine learning, robotics and manufacturing automation.',
  EMAIL: 'manvith10dayam@gmail.com',
  NUM_POSTS_ON_HOMEPAGE: 6,
  POSTS_PER_PAGE: 5,
  SITEURL: 'https://un0wdawae.vercel.app/',
}

/** Home: the 3D page. Every other page is a plain static page that links back to it. */
export const STATIC_HOME = '/'

/** Served from /public: replace public/resume.pdf to update every download button. */
export const RESUME = {
  href: '/resume.pdf',
  filename: 'Manvith_Reddy_Dayam_Resume.pdf',
}

export const NAV_LINKS: Link[] = [
  { href: '/academics', label: 'academics' },
  { href: '/projects', label: 'projects' },
  { href: '/blog', label: 'blog' },
]

export const SOCIAL_LINKS: Link[] = [
  { href: 'https://github.com/ukn0wdawae', label: 'GitHub' },
  {
    href: 'https://www.youtube.com/@manvithdayam3843/videos',
    label: 'Youtube',
  },
  // { href: 'https://wa.me/+19044970999 ', label: 'Whatsapp' },
  { href: 'https://www.instagram.com/manvithdayam/', label: 'Instagram' },
  { href: 'manvith10dayam@gmail.com', label: 'Email' },
]

/**
 * Curated Highlights Section (Articles & Signature Projects).
 * To feature any new blog post or project in the Highlights section:
 * - Either add its slug here, OR set `highlight: true` in its MDX frontmatter.
 */
export const HIGHLIGHT_SLUGS: {
  slug: string
  badge?: string
  note?: string
}[] = [
  {
    slug: 'autonomous-ugv-coqui-survey',
    badge: 'Graduate Research',
    note: 'ROS 2 rover that explores a forest without GPS, locates calling coquí frogs in 3D with a 5-mic array, and photographs them.',
  },
  {
    slug: 'vasavi-diagnostics',
    badge: 'Live Demo',
    note: 'Role-based Next.js & PostgreSQL 17 pathology lab and patient portal for 377-test reporting, trends, visit booking, paise billing, and Indic-script vector PDFs.',
  },
  {
    slug: 'suspended-anatomy',
    badge: '3D WebGL Gallery',
    note: 'Interactive Three.js & WebGL 2 gallery hanging 206 procedurally modeled parts across 6 machines on mesh-sampled ceiling wires.',
  },
  {
    slug: 'news-classifier-kafka',
    badge: 'Streaming AI',
    note: 'Local-first Apache Kafka and int8 ONNX DistilRoBERTa pipeline analyzing news topics, headline framing, rival-outlet leans, and reactions.',
  },
  {
    slug: 'openpnp-simpore',
    badge: 'Manufacturing Automation',
    note: 'Retrofitted LumenPnP & OpenPnP micro-assembly cell with UV adhesive dispensing that cut 100-unit assembly from 15 hours to 5 minutes.',
  },
  {
    slug: 'pdf-generation',
    badge: 'Featured Article',
    note: 'Store JSON payloads and render dynamic PDFs on demand in Next.js with @react-pdf/renderer.',
  },
  {
    slug: 'react-server-comopnents-setup',
    badge: 'Featured Article',
    note: 'A practical architecture guide to pairing modern React & Vite with any backend without Next.js lock-in.',
  },
  {
    slug: 'trading-bot-cpp',
    badge: 'In Progress',
    note: 'C++20 and CUDA research engine that tests trading strategies on $100 under a strict 10% loss limit, in simulation only.',
  },
  {
    slug: 'spotify2youtube',
    badge: 'Serverless Automation',
    note: 'Automated cron synchronization engine keeping Spotify and YouTube playlists in sync across APIs.',
  },
  {
    slug: 'functional-geometry',
    badge: 'CS & Mathematics',
    note: 'Reconstructing classical violin & lute geometry in Haskell using pure functional combinators.',
  },
]
