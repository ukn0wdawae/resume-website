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
    note: 'A ROS 2 rover locates coquí frogs by sound. With SegFormer terrain mapping, it found all 24 frogs and returned home in four simulated surveys.',
  },
  {
    slug: 'vasavi-diagnostics',
    badge: 'Live Demo',
    note: 'A diagnostic lab portal brings appointment scheduling, billing and reports for 377 tests together. Patients can compare results over time.',
  },
  {
    slug: 'suspended-anatomy',
    badge: '3D WebGL Gallery',
    note: 'Explore six machines in 3D, separate 206 components and inspect how each part fits into its assembly.',
  },
  {
    slug: 'news-classifier-kafka',
    badge: 'Streaming AI',
    note: 'Compare coverage of the same event across up to 20 publishers. PulseLens highlights differences in tone and shows the sentences behind each prediction.',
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
    badge: 'C++20 & CUDA',
    note: 'A single engine thread processed 13.8 million synthetic market events per second with 0.53 µs p99 latency from event to decision.',
  },
  {
    slug: 'spotify2youtube',
    badge: 'Serverless Automation',
    note: 'Scheduled playlist updates match YouTube tracks to Spotify and refresh existing playlists.',
  },
  {
    slug: 'functional-geometry',
    badge: 'CS & Mathematics',
    note: 'Reconstructing classical violin & lute geometry in Haskell using pure functional combinators.',
  },
]
