import type {
  DistrictId,
  ProjectDomain,
  WorldData,
  WorldItem,
} from './world-types'

const MECHANICAL_TAGS = new Set([
  'mechanical-engineering-projects',
  'mechatronics-projects',
  'finite-element-analysis',
  'physics-simulation',
  'cad',
  'arduino-projects',
  'robotics-projects',
])

export function classifyProjectDomain(
  slug: string,
  tags: string[] = [],
): ProjectDomain {
  const lowerTags = tags.map((t) => t.toLowerCase())
  if (lowerTags.some((t) => MECHANICAL_TAGS.has(t))) return 'mechanical'
  const lowerSlug = slug.toLowerCase()
  if (
    lowerSlug.includes('nozzle') ||
    lowerSlug.includes('wrench') ||
    lowerSlug.includes('dhokla') ||
    lowerSlug.includes('sweet')
  ) {
    return 'mechanical'
  }
  return 'software'
}

/**
 * The cover shown on each lobby's big screen: the newest entry with a picture in the software
 * tower, the Foundry and the newsroom. Lists arrive newest first.
 */
export function worldExhibits(
  data: Pick<WorldData, 'softwareProjects' | 'mechanicalProjects' | 'blog'>,
): Partial<Record<DistrictId, string>> {
  const out: Partial<Record<DistrictId, string>> = {}
  const pick = (id: DistrictId, items: WorldItem[]) => {
    const src = items.find((i) => i.imageSrc)?.imageSrc
    if (src) out[id] = src
  }
  pick('software', data.softwareProjects)
  pick('mechanical', data.mechanicalProjects)
  pick('blog', data.blog)
  return out
}
