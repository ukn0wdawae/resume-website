import type { ProjectDomain } from './world-types'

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
