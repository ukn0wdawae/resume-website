export type DistrictId =
  | 'about'
  | 'highlights'
  | 'software'
  | 'mechanical'
  | 'academics'
  | 'blog'

export type WorldZone = DistrictId

export type ProjectDomain = 'software' | 'mechanical'

export interface RoleBadge {
  label: string
  accent: 'violet' | 'amber' | 'emerald' | 'sky'
}

export interface SignatureHighlight {
  slug: string
  name: string
  shortLabel: string
  blurb: string
  href: string
  accent: 'violet' | 'amber' | 'emerald'
}

export interface WorldItem {
  slug: string
  collection: 'projects' | 'blog' | 'academics'
  title: string
  description: string
  dateISO: string
  dateFormatted: string
  year: number
  tags: string[]
  imageSrc?: string
  href: string
  externalUrl?: string
  linkOpen: boolean
  homepage: boolean
  highlight?: boolean
  highlightBadge?: string
  highlightNote?: string
  domain?: ProjectDomain
  school?: 'rit' | 'snu'
  isCurrent?: boolean
  districtId: DistrictId
}

export interface EducationEntry {
  id: 'rit' | 'snu'
  institution: string
  shortName: string
  degree: string
  location: string
  period: string
  focus: string
  courseCount: number
}

export interface WorldProfile {
  name: string
  monogram: string
  badge: string
  greeting: string
  headline: string
  headlineAccent: string
  subheadline: string
  location: string
  coordinates: string
  email: string
  status: string
  roles: RoleBadge[]
  education: EducationEntry[]
  socials: { href: string; label: string }[]
  highlights: SignatureHighlight[]
}

export interface WorldData {
  profile: WorldProfile
  featuredHighlights: WorldItem[]
  projects: WorldItem[]
  softwareProjects: WorldItem[]
  mechanicalProjects: WorldItem[]
  blog: WorldItem[]
  academics: WorldItem[]
  ritCourses: WorldItem[]
  snuCourses: WorldItem[]
  tags: { kind: 'projects' | 'blog' | 'academics'; tag: string; href: string }[]
}
