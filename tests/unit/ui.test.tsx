import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DistrictDrawer } from '@/components/world/DistrictDrawer'
import { EditorialShowcase } from '@/components/world/EditorialShowcase'
import { LoadingScreen } from '@/components/world/LoadingScreen'
import { QuickActions } from '@/components/world/QuickActions'
import { RESUME, STATIC_HOME } from '@/consts'
import type { WorldData } from '@/lib/world-types'

const MOCK_WORLD_DATA: WorldData = {
  profile: {
    name: 'Manvith Reddy Dayam',
    monogram: 'MRD',
    badge: 'Software · ML · Mechatronics Engineer',
    greeting: 'Hallow!',
    headline:
      'Mechanical engineer turned software engineer — building systems on',
    headlineAccent: 'both sides of the screen',
    subheadline:
      "Master's in Computer Science at RIT, Bachelor's in Mechanical Engineering at Shiv Nadar University.",
    location: 'Rochester, NY · United States',
    coordinates: '43.0845° N · 77.6749° W',
    email: 'manvith10dayam@gmail.com',
    status: 'Open to Software, ML & Systems Engineering Roles',
    roles: [
      { label: 'Full-Stack Engineer', accent: 'violet' },
      { label: 'Machine Learning / AI Engineer', accent: 'amber' },
    ],
    education: [
      {
        id: 'rit',
        institution: 'Rochester Institute of Technology',
        shortName: 'RIT',
        degree: 'M.S. in Computer Science',
        location: 'Rochester, NY',
        period: 'Graduate',
        focus: 'Distributed Systems, ML, CV',
        courseCount: 1,
      },
      {
        id: 'snu',
        institution: 'Shiv Nadar University',
        shortName: 'SNU',
        degree: 'B.Tech in Mechanical Engineering',
        location: 'India',
        period: 'Undergraduate',
        focus: 'CFD, Mechatronics',
        courseCount: 1,
      },
    ],
    socials: [{ href: 'https://github.com/ukn0wdawae', label: 'GitHub' }],
    highlights: [],
  },
  featuredHighlights: [
    {
      slug: 'vasavi-diagnostics',
      collection: 'projects',
      title: 'Vasavi Diagnostics Admin',
      description: 'Clinical diagnostics lab platform',
      dateISO: '2025-08-28T00:00:00.000Z',
      dateFormatted: 'Aug 28, 2025',
      year: 2025,
      tags: ['nextjs', 'prisma'],
      href: '/projects/detail/vasavi-diagnostics',
      linkOpen: true,
      homepage: true,
      highlight: true,
      highlightBadge: 'Production System',
      domain: 'software',
      districtId: 'software',
    },
  ],
  projects: [
    {
      slug: 'news-classifier-kafka',
      collection: 'projects',
      title: 'News Classifier using Kafka',
      description: 'Real-time Kafka ML news classification',
      dateISO: '2024-02-03T00:00:00.000Z',
      dateFormatted: 'Feb 3, 2024',
      year: 2024,
      tags: ['kafka', 'spark'],
      href: '/projects/detail/news-classifier-kafka',
      externalUrl: 'https://github.com/ukn0wdawae/news-classifier-kafka',
      linkOpen: true,
      homepage: true,
      domain: 'software',
      districtId: 'software',
    },
    {
      slug: 'z-cd-nozzle-simulation',
      collection: 'projects',
      title: 'Supersonic CD Nozzle CFD',
      description: 'Shockwave simulation in converging-diverging nozzle',
      dateISO: '2022-05-10T00:00:00.000Z',
      dateFormatted: 'May 10, 2022',
      year: 2022,
      tags: ['cfd'],
      href: '/projects/detail/z-cd-nozzle-simulation',
      linkOpen: true,
      homepage: false,
      domain: 'mechanical',
      districtId: 'mechanical',
    },
  ],
  softwareProjects: [
    {
      slug: 'news-classifier-kafka',
      collection: 'projects',
      title: 'News Classifier using Kafka',
      description: 'Real-time Kafka ML news classification',
      dateISO: '2024-02-03T00:00:00.000Z',
      dateFormatted: 'Feb 3, 2024',
      year: 2024,
      tags: ['kafka', 'spark'],
      href: '/projects/detail/news-classifier-kafka',
      linkOpen: true,
      homepage: true,
      domain: 'software',
      districtId: 'software',
    },
  ],
  mechanicalProjects: [
    {
      slug: 'z-cd-nozzle-simulation',
      collection: 'projects',
      title: 'Supersonic CD Nozzle CFD',
      description: 'Shockwave simulation in converging-diverging nozzle',
      dateISO: '2022-05-10T00:00:00.000Z',
      dateFormatted: 'May 10, 2022',
      year: 2022,
      tags: ['cfd'],
      href: '/projects/detail/z-cd-nozzle-simulation',
      linkOpen: true,
      homepage: false,
      domain: 'mechanical',
      districtId: 'mechanical',
    },
  ],
  blog: [
    {
      slug: 'pdf-generation',
      collection: 'blog',
      title: 'Dynamic PDF Generation in Next.js',
      description: 'Rendering dynamic PDFs on demand',
      dateISO: '2025-05-01T00:00:00.000Z',
      dateFormatted: 'May 1, 2025',
      year: 2025,
      tags: ['react-pdf'],
      href: '/blog/detail/pdf-generation',
      linkOpen: true,
      homepage: true,
      districtId: 'blog',
    },
  ],
  academics: [
    {
      slug: 'rit-distributed-systems',
      collection: 'academics',
      title: 'Distributed Systems',
      description: 'Consensus, replication, fault tolerance',
      dateISO: '2024-09-01T00:00:00.000Z',
      dateFormatted: 'Sep 1, 2024',
      year: 2024,
      tags: ['rit'],
      href: '/academics/detail/rit-distributed-systems',
      linkOpen: false,
      homepage: true,
      school: 'rit',
      districtId: 'academics',
    },
    {
      slug: 'shiv-cfd',
      collection: 'academics',
      title: 'Computational Fluid Dynamics',
      description: 'Navier-Stokes finite volume solvers',
      dateISO: '2021-09-01T00:00:00.000Z',
      dateFormatted: 'Sep 1, 2021',
      year: 2021,
      tags: ['snu'],
      href: '/academics/detail/shiv-cfd',
      linkOpen: false,
      homepage: false,
      school: 'snu',
      districtId: 'academics',
    },
  ],
  ritCourses: [
    {
      slug: 'rit-distributed-systems',
      collection: 'academics',
      title: 'Distributed Systems',
      description: 'Consensus, replication, fault tolerance',
      dateISO: '2024-09-01T00:00:00.000Z',
      dateFormatted: 'Sep 1, 2024',
      year: 2024,
      tags: ['rit'],
      href: '/academics/detail/rit-distributed-systems',
      linkOpen: false,
      homepage: true,
      school: 'rit',
      districtId: 'academics',
    },
  ],
  snuCourses: [
    {
      slug: 'shiv-cfd',
      collection: 'academics',
      title: 'Computational Fluid Dynamics',
      description: 'Navier-Stokes finite volume solvers',
      dateISO: '2021-09-01T00:00:00.000Z',
      dateFormatted: 'Sep 1, 2021',
      year: 2021,
      tags: ['snu'],
      href: '/academics/detail/shiv-cfd',
      linkOpen: false,
      homepage: false,
      school: 'snu',
      districtId: 'academics',
    },
  ],
  tags: [{ kind: 'projects', tag: 'kafka', href: '/projects/kafka' }],
}

describe('Portfolio React UI Components (EditorialShowcase & DistrictDrawer)', () => {
  it('renders EditorialShowcase, filters domains & searches live, and triggers 3D world launch', () => {
    const onEnter3D = vi.fn()
    render(
      <EditorialShowcase
        data={MOCK_WORLD_DATA}
        webglSupported={true}
        onEnter3DWorld={onEnter3D}
      />,
    )

    expect(screen.getByText('Manvith Reddy Dayam')).toBeTruthy()
    expect(screen.getByText('News Classifier using Kafka')).toBeTruthy()
    expect(screen.getByText('Supersonic CD Nozzle CFD')).toBeTruthy()

    // Filter to Mechanical only
    fireEvent.click(screen.getByTestId('editorial-filter-mechanical'))
    expect(screen.getByText('Supersonic CD Nozzle CFD')).toBeTruthy()
    expect(screen.queryByText('News Classifier using Kafka')).toBeNull()

    // Reset to All and search for Kafka
    fireEvent.click(screen.getByTestId('editorial-filter-all'))
    fireEvent.change(screen.getByTestId('editorial-search-input'), {
      target: { value: 'Kafka' },
    })
    expect(screen.getByText('News Classifier using Kafka')).toBeTruthy()
    expect(screen.queryByText('Supersonic CD Nozzle CFD')).toBeNull()

    // Launch 3D Campus button
    fireEvent.click(screen.getByTestId('enter-3d-world-btn'))
    expect(onEnter3D).toHaveBeenCalledWith('about')
  })

  it('renders DistrictDrawer across stations and supports collapse/expand & navigation', () => {
    const onToggle = vi.fn()
    const onSelect = vi.fn()
    const { rerender } = render(
      <DistrictDrawer
        data={MOCK_WORLD_DATA}
        districtId="about"
        open={true}
        onToggleOpen={onToggle}
        onSelectDistrict={onSelect}
        onOpenEditorial={() => {}}
      />,
    )

    expect(screen.getByText('Central Arrival Plaza')).toBeTruthy()
    expect(screen.getByText('M.S. in Computer Science')).toBeTruthy()

    fireEvent.click(screen.getByTestId('drawer-collapse-btn'))
    expect(onToggle).toHaveBeenCalledTimes(1)

    rerender(
      <DistrictDrawer
        data={MOCK_WORLD_DATA}
        districtId="software"
        open={true}
        onToggleOpen={onToggle}
        onSelectDistrict={onSelect}
        onOpenEditorial={() => {}}
      />,
    )
    expect(screen.getByText('Software & AI Tower')).toBeTruthy()
    expect(screen.getByText('News Classifier using Kafka')).toBeTruthy()
  })
})

describe('Quick actions under the name', () => {
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('links to the static site, the resume download and a mailto', () => {
    render(<QuickActions email="someone@example.com" />)

    const site = screen.getByTestId('browse-static-btn')
    expect(site.getAttribute('href')).toBe(STATIC_HOME)

    const resume = screen.getByTestId('download-resume-btn')
    expect(resume.getAttribute('href')).toBe(RESUME.href)
    expect(resume.getAttribute('download')).toBe(RESUME.filename)

    expect(screen.getByTestId('email-me-btn').getAttribute('href')).toBe(
      'mailto:someone@example.com',
    )
  })

  it('copies the address and confirms it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    render(<QuickActions email="someone@example.com" />)

    fireEvent.click(screen.getByTestId('copy-email-btn'))
    await waitFor(() =>
      expect(screen.getByTestId('copy-email-btn').textContent).toContain(
        'Copied!',
      ),
    )
    expect(writeText).toHaveBeenCalledWith('someone@example.com')
  })

  it('still copies where the Clipboard API is missing (plain http)', async () => {
    vi.stubGlobal('navigator', { ...navigator, clipboard: undefined })
    const exec = vi.fn().mockReturnValue(true)
    document.execCommand = exec
    render(<QuickActions email="someone@example.com" />)

    fireEvent.click(screen.getByTestId('copy-email-btn'))
    await waitFor(() => expect(exec).toHaveBeenCalledWith('copy'))
    await waitFor(() =>
      expect(screen.getByTestId('copy-email-btn').textContent).toContain(
        'Copied!',
      ),
    )
  })
})

describe('Loading screen', () => {
  afterEach(cleanup)

  it('reports progress and always offers a way out to the static site', () => {
    render(
      <LoadingScreen
        name="Someone"
        headline="Builder."
        ratio={0.42}
        label="Vehicles"
        done={false}
      />,
    )
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
      '42',
    )
    expect(screen.getByText('Vehicles')).toBeTruthy()
    expect(screen.getByTestId('loader-static-link').getAttribute('href')).toBe(
      STATIC_HOME,
    )
  })
})
