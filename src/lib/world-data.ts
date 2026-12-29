import { getImage } from 'astro:assets'
import { getCollection, type CollectionEntry } from 'astro:content'
import { HIGHLIGHT_SLUGS, SITE, SOCIAL_LINKS } from '@/consts'
import { classifyProjectDomain } from './domain-utils'
import type {
  DistrictId,
  EducationEntry,
  RoleBadge,
  SignatureHighlight,
  WorldData,
  WorldItem,
} from './world-types'

export { classifyProjectDomain } from './domain-utils'
export type {
  DistrictId,
  WorldZone,
  ProjectDomain,
  RoleBadge,
  SignatureHighlight,
  WorldItem,
  EducationEntry,
  WorldProfile,
  WorldData,
} from './world-types'

const ROLES: RoleBadge[] = [
  { label: 'Full-Stack Engineer', accent: 'violet' },
  { label: 'Machine Learning / AI Engineer', accent: 'amber' },
  { label: 'Backend & Distributed Systems', accent: 'emerald' },
  { label: 'Frontend / React Developer', accent: 'sky' },
  { label: 'Data Engineer', accent: 'amber' },
  { label: 'Robotics Engineer', accent: 'sky' },
  { label: 'Electro-Mechanical Engineer', accent: 'emerald' },
  { label: 'Software Engineer', accent: 'violet' },
]

function formatNiceDate(date: Date): string {
  return Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function extractRepoLink(body?: string, frontmatterUrl?: string): string | undefined {
  if (frontmatterUrl) return frontmatterUrl
  if (!body) return undefined
  const m = body.match(/https:\/\/github\.com\/[^\s"')>]+/i)
  return m ? m[0] : undefined
}

async function resolveThumb(
  img: CollectionEntry<'projects' | 'blog' | 'academics'>['data']['image'],
): Promise<string | undefined> {
  if (!img) return undefined
  try {
    const optimized = await getImage({ src: img, width: 720, format: 'webp' })
    return optimized.src
  } catch {
    return img.src
  }
}

export async function getWorldData(): Promise<WorldData> {
  const [rawProjects, rawBlog, rawAcademics] = await Promise.all([
    getCollection('projects', ({ data }) => !data.draft),
    getCollection('blog', ({ data }) => !data.draft),
    getCollection('academics', ({ data }) => !data.draft),
  ])

  rawProjects.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())
  rawBlog.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())
  rawAcademics.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf())

  const projects: WorldItem[] = await Promise.all(
    rawProjects.map(async (entry) => {
      const domain = classifyProjectDomain(entry.slug, entry.data.tags ?? [])
      const districtId: DistrictId =
        domain === 'mechanical' ? 'mechanical' : 'software'
      return {
        slug: entry.slug,
        collection: 'projects' as const,
        title: entry.data.title,
        description: entry.data.description,
        dateISO: entry.data.date.toISOString(),
        dateFormatted: formatNiceDate(entry.data.date),
        year: entry.data.date.getUTCFullYear(),
        tags: entry.data.tags ?? [],
        imageSrc: await resolveThumb(entry.data.image),
        href: `/projects/detail/${entry.slug}`,
        externalUrl: extractRepoLink(entry.body, entry.data.url),
        linkOpen: entry.data.linkOpen ?? true,
        homepage: Boolean(entry.data.homepage),
        highlight: Boolean(entry.data.highlight),
        domain,
        districtId,
      }
    }),
  )

  const blog: WorldItem[] = await Promise.all(
    rawBlog.map(async (entry) => ({
      slug: entry.slug,
      collection: 'blog' as const,
      title: entry.data.title,
      description: entry.data.description,
      dateISO: entry.data.date.toISOString(),
      dateFormatted: formatNiceDate(entry.data.date),
      year: entry.data.date.getUTCFullYear(),
      tags: entry.data.tags ?? [],
      imageSrc: await resolveThumb(entry.data.image),
      href: `/blog/detail/${entry.slug}`,
      externalUrl: extractRepoLink(entry.body, entry.data.url),
      linkOpen: entry.data.linkOpen ?? true,
      homepage: Boolean(entry.data.homepage),
      highlight: Boolean(entry.data.highlight),
      districtId: 'blog' as const,
    })),
  )

  const academics: WorldItem[] = await Promise.all(
    rawAcademics.map(async (entry) => {
      const tags = entry.data.tags ?? []
      const lowerTags = tags.map((t) => t.toLowerCase())
      const isRit =
        lowerTags.includes('rit') ||
        entry.slug.toLowerCase().startsWith('rit-') ||
        entry.data.description.toLowerCase().includes('rochester')
      return {
        slug: entry.slug,
        collection: 'academics' as const,
        title: entry.data.title,
        description: entry.data.description,
        dateISO: entry.data.date.toISOString(),
        dateFormatted: formatNiceDate(entry.data.date),
        year: entry.data.date.getUTCFullYear(),
        tags,
        imageSrc: await resolveThumb(entry.data.image),
        href: `/academics/detail/${entry.slug}`,
        externalUrl: entry.data.url,
        linkOpen: entry.data.linkOpen ?? false,
        homepage: Boolean(entry.data.homepage),
        highlight: Boolean(entry.data.highlight),
        school: isRit ? ('rit' as const) : ('snu' as const),
        isCurrent: lowerTags.includes('currently-enrolled'),
        districtId: 'academics' as const,
      }
    }),
  )

  const allContent = [...blog, ...projects, ...academics]
  const featuredHighlights: WorldItem[] = []
  const seenSlugs = new Set<string>()

  for (const cfg of HIGHLIGHT_SLUGS) {
    const found = allContent.find(
      (item) => item.slug.toLowerCase() === cfg.slug.toLowerCase(),
    )
    if (found && !seenSlugs.has(found.slug.toLowerCase())) {
      seenSlugs.add(found.slug.toLowerCase())
      featuredHighlights.push({
        ...found,
        highlight: true,
        highlightBadge:
          cfg.badge ??
          (found.collection === 'blog' ? 'Featured Article' : 'Signature Build'),
        highlightNote: cfg.note ?? found.description,
      })
    }
  }

  for (const item of allContent) {
    if (item.highlight && !seenSlugs.has(item.slug.toLowerCase())) {
      seenSlugs.add(item.slug.toLowerCase())
      featuredHighlights.push({
        ...item,
        highlightBadge:
          item.collection === 'blog' ? 'Featured Article' : 'Highlighted Work',
        highlightNote: item.description,
      })
    }
  }

  const findProjectHref = (needle: string) => {
    const match = projects.find((p) => p.slug.toLowerCase() === needle)
    return match ? match.href : '/projects'
  }

  const highlights: SignatureHighlight[] = [
    {
      slug: 'autonomous-ugv-coqui-survey',
      name: 'Coquí Survey Rover',
      shortLabel: 'Frog Rover',
      blurb:
        'A simulated ROS 2 rover uses five microphones to find frogs in 3D and combines LiDAR with SegFormer to navigate without GPS.',
      href: findProjectHref('autonomous-ugv-coqui-survey'),
      accent: 'emerald',
    },
    {
      slug: 'vasavi-diagnostics',
      name: 'Vasavi Diagnostics',
      shortLabel: 'Vasavi Lab',
      blurb:
        'Patients can book visits and track results. Lab staff manage billing and reports for 377 diagnostic tests.',
      href: findProjectHref('vasavi-diagnostics'),
      accent: 'violet',
    },
    {
      slug: 'suspended-anatomy',
      name: 'Suspended Engineering Anatomy',
      shortLabel: '3D Anatomy',
      blurb:
        'Explore six machines in 3D and take apart 206 components to see how each assembly works.',
      href: findProjectHref('suspended-anatomy'),
      accent: 'amber',
    },
    {
      slug: 'news-classifier-kafka',
      name: 'PulseLens',
      shortLabel: 'PulseLens',
      blurb:
        'Compare coverage of a story across up to 20 publishers and inspect the sentences behind each prediction.',
      href: findProjectHref('news-classifier-kafka'),
      accent: 'amber',
    },
    {
      slug: 'openpnp-simpore',
      name: 'OpenPnP Micro-Assembly',
      shortLabel: 'OpenPnP Cell',
      blurb:
        'Vision-guided LumenPnP cell with automated UV adhesive dispensing (15 hr to 5 min per 100 units).',
      href: findProjectHref('openpnp-simpore'),
      accent: 'emerald',
    },
  ]

  const ritCourses = academics.filter((a) => a.school === 'rit')
  const snuCourses = academics.filter((a) => a.school === 'snu')

  const education: EducationEntry[] = [
    {
      id: 'rit',
      institution: 'Rochester Institute of Technology',
      shortName: 'RIT',
      degree: 'M.S. in Computer Science',
      location: 'Rochester, NY',
      period: 'Graduate Studies',
      focus:
        'Distributed Systems, Machine Learning, Computer Vision, Compiler Construction, Algorithms & Cryptography',
      courseCount: ritCourses.length,
    },
    {
      id: 'snu',
      institution: 'Shiv Nadar University',
      shortName: 'SNU',
      degree: 'B.E. in Mechanical Engineering',
      location: 'Greater Noida, India',
      period: 'Undergraduate Studies',
      focus:
        'Computational Fluid Dynamics, Mechatronics, Manufacturing Processes, Solid Mechanics & Thermal Systems',
      courseCount: snuCourses.length,
    },
  ]

  const toTagItems = (
    kind: 'projects' | 'blog' | 'academics',
    items: WorldItem[],
  ) => {
    const seen = new Set<string>()
    const out: {
      kind: 'projects' | 'blog' | 'academics'
      tag: string
      href: string
    }[] = []
    for (const item of items) {
      for (const t of item.tags) {
        if (!seen.has(t)) {
          seen.add(t)
          out.push({
            kind,
            tag: t,
            href: `/${kind}/${encodeURIComponent(t)}`,
          })
        }
      }
    }
    return out
  }

  return {
    profile: {
      name: SITE.TITLE.trim(),
      monogram: 'MRD',
      badge: 'Software · ML · Mechatronics Engineer',
      bio: 'I build software for labs and automate precision assembly. My latest project is a simulated rover that finds frogs by sound.',
      location: 'Rochester, NY · United States',
      coordinates: '43.0845° N · 77.6749° W',
      email: SITE.EMAIL,
      status: 'Open to engineering roles',
      roles: ROLES,
      education,
      socials: SOCIAL_LINKS.map((s) => ({
        href: s.label === 'Email' ? `mailto:${s.href}` : s.href,
        label: s.label,
      })),
      highlights,
    },
    featuredHighlights,
    projects,
    softwareProjects: projects.filter((p) => p.domain === 'software'),
    mechanicalProjects: projects.filter((p) => p.domain === 'mechanical'),
    blog,
    academics,
    ritCourses,
    snuCourses,
    tags: [
      ...toTagItems('projects', projects),
      ...toTagItems('blog', blog),
      ...toTagItems('academics', academics),
    ],
  }
}
