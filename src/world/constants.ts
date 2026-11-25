import type { DistrictId } from '@/lib/world-types'

export type LightPresetName = 'morning' | 'golden' | 'night'
export type AvatarMode = 'drone' | 'walker'
export type QualityTier = 'high' | 'balanced' | 'fast'
export type SurfaceMode = 'world' | 'editorial'

export interface DistrictSpec {
  index: number
  id: DistrictId
  code: string
  num: string
  name: string
  shortLabel: string
  architecturalTitle: string
  subtitle: string
  accent: string
  /** Building center in metres */
  buildingPos: [number, number, number]
  /** Docking pad coordinates where drone/walker parks */
  padPos: [number, number, number]
  /** Forward heading (radians, 0 = -Z North, +PI/2 = +X East) when docked */
  dockHeading: number
}

/** The street runs south to north, so the world is long and narrow. */
export const WORLD_BOUNDS = {
  minX: -42,
  maxX: 42,
  minZ: -240,
  maxZ: 72,
} as const

export const DISTRICTS: DistrictSpec[] = [
  {
    index: 0,
    id: 'about',
    code: 'LOC-01 // HQ',
    num: '01',
    name: 'Central Arrival Plaza',
    shortLabel: 'Plaza · Bio',
    architecturalTitle: 'Command Pavilion & Civic Basin',
    subtitle: 'Who I am, education and core roles',
    accent: '#f59e0b',
    buildingPos: [0, 0, 61],
    padPos: [0, 0, 40],
    dockHeading: 0,
  },
  {
    index: 1,
    id: 'highlights',
    code: 'LOC-02 // SIG',
    num: '02',
    name: 'Signature Rotunda',
    shortLabel: 'Highlights',
    architecturalTitle: 'Curated Exhibition Colonnade',
    subtitle: 'Flagship Systems & Featured Engineering Essays',
    accent: '#fbbf24',
    buildingPos: [-25.9, 0, -22],
    padPos: [-10.6, 0, -22],
    dockHeading: -Math.PI / 2,
  },
  {
    index: 2,
    id: 'software',
    code: 'LOC-03 // SYS',
    num: '03',
    name: 'Software & AI Tower',
    shortLabel: 'Software & AI',
    architecturalTitle: 'Distributed Compute & ML Lab',
    subtitle: 'Full-Stack, Kafka/Spark Streaming, CV & NLP Builds',
    accent: '#38bdf8',
    buildingPos: [24.6, 0, -50],
    padPos: [10.6, 0, -50],
    dockHeading: Math.PI / 2,
  },
  {
    index: 3,
    id: 'mechanical',
    code: 'LOC-04 // FAB',
    num: '04',
    name: 'Mechatronics Foundry',
    shortLabel: 'Mechanical',
    architecturalTitle: 'Aero-Thermal & Robotics Hall',
    subtitle: 'Supersonic CFD Nozzle, FEA Mechanics & Automation',
    accent: '#34d399',
    buildingPos: [-23.6, 0, -78],
    padPos: [-10.6, 0, -78],
    dockHeading: -Math.PI / 2,
  },
  {
    index: 4,
    id: 'academics',
    code: 'LOC-05 // EDU',
    num: '05',
    name: 'Academic Hall',
    shortLabel: 'Academics',
    architecturalTitle: 'Seminar Hall & Library',
    subtitle: 'Graduate computer science and undergraduate mechanical courses',
    accent: '#a78bfa',
    buildingPos: [24, 0, -131],
    padPos: [10.6, 0, -131],
    dockHeading: Math.PI / 2,
  },
  {
    index: 5,
    id: 'blog',
    code: 'LOC-06 // COM',
    num: '06',
    name: 'Editorial Press & Dish',
    shortLabel: 'Blog & Contact',
    architecturalTitle: 'North Waterfront Observatory',
    subtitle: 'Technical Writing, Topic Index & Direct Dispatch',
    accent: '#f472b6',
    buildingPos: [0, 0, -227],
    padPos: [0, 0, -209],
    dockHeading: 0,
  },
]

export const DISTRICT_BY_ID: Record<DistrictId, DistrictSpec> =
  Object.fromEntries(DISTRICTS.map((d) => [d.id, d])) as Record<
    DistrictId,
    DistrictSpec
  >

export interface LightPresetConfig {
  skyEl: number
  el: number
  az: number
  sunI: number
  sunC: string
  hemiS: string
  hemiG: string
  hemiI: number
  envI: number
  turb: number
  ray: number
  mie: number
  mieG: number
  fogC: string
  fogD: number
  exp: number
  night: number
  cloudLit: string
  cloudShade: string
  cloudA: number
  /** Exposure of the photographic sky panorama */
  skyGain: number
}

export const LIGHT_PRESETS: Record<LightPresetName, LightPresetConfig> = {
  morning: {
    skyEl: 30,
    el: 42,
    az: 138,
    sunI: 3.6,
    sunC: '#fff3e0',
    hemiS: '#cfe2ff',
    hemiG: '#586650',
    hemiI: 0.35,
    envI: 1.15,
    turb: 2.5,
    ray: 1.15,
    mie: 0.0035,
    mieG: 0.8,
    fogC: '#c9d8ea',
    fogD: 0.0026,
    exp: 0.78,
    night: 0,
    cloudLit: '#ffffff',
    cloudShade: '#b7c2d0',
    cloudA: 0.68,
    skyGain: 1.45,
  },
  golden: {
    skyEl: 5.5,
    el: 14.5,
    az: 330,
    sunI: 5.2,
    sunC: '#ffb571',
    hemiS: '#f6cfae',
    hemiG: '#4b3d30',
    hemiI: 0.32,
    envI: 1.35,
    turb: 4.8,
    ray: 2.35,
    mie: 0.0068,
    mieG: 0.86,
    fogC: '#e9bd93',
    fogD: 0.0031,
    exp: 0.84,
    night: 0,
    cloudLit: '#ffd5ab',
    cloudShade: '#948387',
    cloudA: 0.66,
    skyGain: 1.15,
  },
  night: {
    skyEl: -14,
    el: 40,
    az: 205,
    sunI: 0.49,
    sunC: '#9cb4ff',
    hemiS: '#4a6596',
    hemiG: '#1a1713',
    hemiI: 0.85,
    envI: 2.1,
    turb: 2.0,
    ray: 0.6,
    mie: 0.002,
    mieG: 0.8,
    fogC: '#101d33',
    fogD: 0.0034,
    exp: 1.2,
    night: 1,
    cloudLit: '#3a4660',
    cloudShade: '#141b29',
    cloudA: 0.4,
    skyGain: 0.1,
  },
}

/**
 * Resolves deep-link query params (`?station=`, `?view=`, `?light=`, `?avatar=`, `?mode=`)
 * cleanly, supporting legacy `?view=` links from Astro archive/header pages.
 */
export function resolveUrlState(search: string): {
  districtId: DistrictId
  light: LightPresetName
  avatar: AvatarMode
  surface: SurfaceMode
  quality?: QualityTier
} {
  const params = new URLSearchParams(search)

  const rawStation = (
    params.get('station') ||
    params.get('view') ||
    ''
  ).toLowerCase()
  const stationAliases: Record<string, DistrictId> = {
    about: 'about',
    overview: 'about',
    plaza: 'about',
    intro: 'about',
    highlights: 'highlights',
    featured: 'highlights',
    software: 'software',
    projects: 'software',
    mechanical: 'mechanical',
    foundry: 'mechanical',
    academics: 'academics',
    education: 'academics',
    blog: 'blog',
    connect: 'blog',
    contact: 'blog',
  }
  const districtId: DistrictId = stationAliases[rawStation] ?? 'about'

  const rawLight = (params.get('light') || '').toLowerCase()
  const light: LightPresetName =
    rawLight === 'morning' || rawLight === 'golden' || rawLight === 'night'
      ? rawLight
      : 'golden'

  const rawAvatar = (params.get('avatar') || '').toLowerCase()
  const avatar: AvatarMode = rawAvatar === 'walker' ? 'walker' : 'drone'

  const rawMode = (params.get('mode') || '').toLowerCase()
  const surface: SurfaceMode =
    rawMode === 'editorial' || rawMode === '2d' || rawMode === 'reader'
      ? 'editorial'
      : 'world'

  const rawQuality = (params.get('quality') || '').toLowerCase()
  const quality: QualityTier | undefined =
    rawQuality === 'high' || rawQuality === 'balanced' || rawQuality === 'fast'
      ? rawQuality
      : undefined

  return { districtId, light, avatar, surface, quality }
}
