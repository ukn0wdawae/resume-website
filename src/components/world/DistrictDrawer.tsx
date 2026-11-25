import React, { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  GraduationCap,
  Mail,
  Search,
  Sparkles,
} from 'lucide-react'
import type { DistrictId, WorldData, WorldItem } from '@/lib/world-types'
import { DISTRICT_BY_ID, DISTRICTS } from '@/world/constants'
import { useCopyEmail } from './useCopyEmail'

interface DistrictDrawerProps {
  data: WorldData
  districtId: DistrictId
  open: boolean
  onToggleOpen: () => void
  onSelectDistrict: (id: DistrictId) => void
  onOpenEditorial: () => void
  /** Phone-sized: a bottom sheet, or a side panel when the phone is on its side */
  compact?: boolean
  short?: boolean
}

const ROLE_ACCENT = {
  violet: 'border-violet-400/35 bg-violet-500/12 text-violet-200',
  amber: 'border-amber-400/35 bg-amber-500/12 text-amber-200',
  emerald: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200',
  sky: 'border-sky-400/35 bg-sky-500/12 text-sky-200',
} as const

function SocialIcon({ label }: { label: string }) {
  const k = label.toLowerCase()
  if (k.includes('git')) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="size-3.5">
        <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2.1c-3.2.7-3.88-1.38-3.88-1.38-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11.04 11.04 0 0 1 5.8 0c2.2-1.49 3.17-1.18 3.17-1.18.64 1.59.24 2.77.12 3.06.74.81 1.18 1.84 1.18 3.1 0 4.43-2.7 5.4-5.27 5.69.42.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
      </svg>
    )
  }
  if (k.includes('you')) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="size-3.5">
        <path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.56A3.02 3.02 0 0 0 .5 6.2 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.88.56 9.38.56 9.38.56s7.5 0 9.38-.56a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.24 3.6-6.24 3.6Z" />
      </svg>
    )
  }
  if (k.includes('insta')) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="size-3.5"
      >
        <rect x="2.5" y="2.5" width="19" height="19" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
      </svg>
    )
  }
  return <Mail className="size-3.5" />
}

function CaseStudyCard({ item, badge }: { item: WorldItem; badge?: string }) {
  return (
    <div className="group rounded-xl border border-white/12 bg-white/[0.035] p-3.5 transition-all duration-200 hover:border-amber-400/50 hover:bg-white/[0.06]">
      <div className="flex items-start gap-3">
        {item.imageSrc && (
          <a
            href={item.linkOpen ? item.href : undefined}
            className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-zinc-900"
          >
            <img
              src={item.imageSrc}
              alt={item.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          </a>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {badge && (
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                {badge}
              </span>
            )}
            <span className="font-mono text-[10px] text-zinc-400">
              {item.year}
            </span>
          </div>
          {item.linkOpen ? (
            <a
              href={item.href}
              className="mt-1 flex items-start justify-between gap-1.5 text-sm font-semibold leading-snug text-zinc-100 transition-colors group-hover:text-amber-300"
            >
              <span>{item.title}</span>
              <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-zinc-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-amber-300" />
            </a>
          ) : (
            <h4 className="mt-1 text-sm font-semibold leading-snug text-zinc-100">
              {item.title}
            </h4>
          )}
        </div>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-zinc-300/90">
        {item.highlightNote ?? item.description}
      </p>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
        <div className="flex flex-wrap gap-1">
          {item.tags.slice(0, 3).map((t) => (
            <span
              key={t}
              className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300"
            >
              #{t}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {item.externalUrl && (
            <a
              href={item.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-sky-300 hover:text-sky-200"
            >
              <span>Source</span>
              <ExternalLink className="size-3" />
            </a>
          )}
          {item.linkOpen && (
            <a
              href={item.href}
              className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300 hover:text-amber-200"
            >
              <span>Case Study</span>
              <ArrowUpRight className="size-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

export const DistrictDrawer: React.FC<DistrictDrawerProps> = ({
  data,
  districtId,
  open,
  onToggleOpen,
  onSelectDistrict,
  onOpenEditorial,
  compact = false,
  short = false,
}) => {
  const spec = DISTRICT_BY_ID[districtId] ?? DISTRICTS[0]
  const { copied, copy: copyEmail } = useCopyEmail(data.profile.email)
  const [highlightFilter, setHighlightFilter] = useState<
    'all' | 'projects' | 'articles'
  >('all')
  const [schoolFilter, setSchoolFilter] = useState<'all' | 'rit' | 'snu'>('all')
  const [query, setQuery] = useState('')

  const prevSpec =
    DISTRICTS[(spec.index - 1 + DISTRICTS.length) % DISTRICTS.length]
  const nextSpec = DISTRICTS[(spec.index + 1) % DISTRICTS.length]

  const filteredHighlights = useMemo(() => {
    return data.featuredHighlights.filter((item) => {
      if (highlightFilter === 'articles') return item.collection === 'blog'
      if (highlightFilter === 'projects') return item.collection === 'projects'
      return true
    })
  }, [data.featuredHighlights, highlightFilter])

  const filteredSoftware = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return data.softwareProjects
    return data.softwareProjects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)),
    )
  }, [data.softwareProjects, query])

  const filteredCourses = useMemo(() => {
    const base =
      schoolFilter === 'rit'
        ? data.ritCourses
        : schoolFilter === 'snu'
          ? data.snuCourses
          : data.academics
    const q = query.trim().toLowerCase()
    if (!q) return base
    return base.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q),
    )
  }, [data.academics, data.ritCourses, data.snuCourses, schoolFilter, query])

  if (!open) {
    // On phones the collapsed state lives in the bottom dock
    if (compact) return null
    return (
      <div className="pointer-events-auto fixed bottom-20 right-3 z-20 sm:right-5 md:bottom-auto md:top-28 lg:top-20">
        <button
          type="button"
          data-testid="drawer-expand-btn"
          onClick={onToggleOpen}
          className="flex items-center gap-2.5 rounded-full border border-white/20 bg-zinc-950/85 px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-xl transition hover:border-amber-400/60"
        >
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: spec.accent }}
          />
          <span className="font-mono uppercase tracking-wider text-zinc-400">
            {spec.num}
          </span>
          <span className="font-semibold">{spec.name}</span>
          <ChevronUp className="size-3.5 text-zinc-400 md:hidden" />
          <ChevronDown className="hidden size-3.5 text-zinc-400 md:block" />
        </button>
      </div>
    )
  }

  return (
    <aside
      data-testid="district-drawer"
      aria-label={`${spec.name} Portfolio Dossier`}
      className={`pointer-events-auto fixed z-20 flex flex-col overflow-hidden rounded-2xl border border-white/20 bg-zinc-950/92 text-zinc-100 shadow-2xl backdrop-blur-2xl ${
        short
          ? 'bottom-2 right-[max(0.5rem,env(safe-area-inset-right))] top-2 w-[min(24rem,52vw)]'
          : compact
            ? 'inset-x-2.5 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] max-h-[66dvh]'
            : 'inset-x-4 bottom-20 max-h-[52vh] md:left-auto md:right-5 md:top-[7.25rem] md:max-h-none md:w-[410px] lg:top-[4.75rem] xl:w-[448px]'
      }`}
    >
      {/* Locomotive System Header Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/12 bg-white/[0.03] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-300">
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: spec.accent }}
          />
          <span>{spec.code}</span>
          <span className="text-zinc-600">/</span>
          <span>0{spec.index + 1} OF 06</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onSelectDistrict(prevSpec.id)}
            title={`Autopilot to ${prevSpec.name}`}
            className="grid place-items-center rounded-lg border border-white/10 p-1.5 text-zinc-300 transition hover:border-white/25 hover:bg-white/10 touch:size-11"
            aria-label="Previous district"
          >
            <ArrowLeft className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onSelectDistrict(nextSpec.id)}
            title={`Autopilot to ${nextSpec.name}`}
            className="grid place-items-center rounded-lg border border-white/10 p-1.5 text-zinc-300 transition hover:border-white/25 hover:bg-white/10 touch:size-11"
            aria-label="Next district"
          >
            <ArrowRight className="size-3.5" />
          </button>
          <button
            type="button"
            data-testid="drawer-collapse-btn"
            onClick={onToggleOpen}
            title="Minimize panel to view full 3D world"
            className="ml-1 rounded-lg border border-white/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-zinc-300 transition hover:border-white/25 hover:bg-white/10 touch:min-h-11 touch:px-3 touch:text-xs"
          >
            Hide
          </button>
        </div>
      </div>

      {/* Scrollable Editorial Body */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-amber-300/90">
            {spec.architecturalTitle}
          </p>
          <h2 className="mt-0.5 flex items-baseline gap-2 text-xl font-bold tracking-tight text-white sm:text-2xl">
            <span className="font-serif text-2xl font-normal italic text-zinc-400">
              {spec.num}.
            </span>
            <span>{spec.name}</span>
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {spec.subtitle}
          </p>
        </div>

        {/* ---- 01: ABOUT / COMMAND PAVILION ---- */}
        {districtId === 'about' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-400/25 bg-gradient-to-br from-amber-500/10 via-zinc-900/60 to-transparent p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                  <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
                  {data.profile.status}
                </span>
                <span className="font-mono text-[10px] text-zinc-400">
                  {data.profile.location}
                </span>
              </div>

              <h3 className="mt-3 text-base font-semibold leading-snug text-zinc-100">
                {data.profile.headline}{' '}
                <span className="font-serif text-lg italic text-amber-300">
                  {data.profile.headlineAccent}
                </span>
                .
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                {data.profile.subheadline}
              </p>
            </div>

            {/* Education Split Cards */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {data.profile.education.map((edu) => (
                <button
                  key={edu.id}
                  type="button"
                  onClick={() => onSelectDistrict('academics')}
                  className="group rounded-xl border border-white/12 bg-white/[0.03] p-3 text-left transition hover:border-amber-400/45 hover:bg-white/[0.06]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      {edu.shortName} · {edu.courseCount} Courses
                    </span>
                    <GraduationCap className="size-3.5 text-zinc-400 group-hover:text-amber-300" />
                  </div>
                  <p className="mt-1 text-xs font-semibold text-white">
                    {edu.degree}
                  </p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    {edu.institution}
                  </p>
                </button>
              ))}
            </div>

            {/* Engineering Roles */}
            <div>
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-400">
                Target Engineering Roles
              </p>
              <div className="flex flex-wrap gap-1.5">
                {data.profile.roles.map((r) => (
                  <span
                    key={r.label}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${ROLE_ACCENT[r.accent]}`}
                  >
                    {r.label}
                  </span>
                ))}
              </div>
            </div>

            {/* Quick District Autopilot Grid */}
            <div>
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.15em] text-zinc-400">
                Pilot Drone to Campus Districts
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DISTRICTS.slice(1).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDistrict(d.id)}
                    className="flex items-center justify-between rounded-xl border border-white/12 bg-white/[0.03] px-3 py-2 text-left text-xs transition hover:border-amber-400/50 hover:bg-white/[0.07] touch:min-h-11"
                  >
                    <span>
                      <span className="mr-1.5 font-mono text-[10px] text-amber-300">
                        {d.num}
                      </span>
                      <span className="font-medium text-zinc-100">
                        {d.shortLabel}
                      </span>
                    </span>
                    <ArrowRight className="size-3 text-zinc-400" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onOpenEditorial}
                  className="flex items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/12 px-3 py-2 text-left text-xs font-medium text-amber-200 transition hover:bg-amber-500/20 touch:min-h-11"
                >
                  <span>Full Editorial Index</span>
                  <ArrowUpRight className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Direct Contact Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.025] p-3">
              <button
                type="button"
                onClick={copyEmail}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-200 hover:text-amber-300 touch:min-h-11"
              >
                {copied ? (
                  <Check className="size-3.5 text-emerald-400" />
                ) : (
                  <Copy className="size-3.5 text-zinc-400" />
                )}
                <span className="font-mono">
                  {copied ? 'Copied email!' : data.profile.email}
                </span>
              </button>
              <div className="flex items-center gap-1.5">
                {data.profile.socials.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target={s.href.startsWith('mailto:') ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    title={s.label}
                    className="grid place-items-center rounded-lg border border-white/10 bg-white/5 p-1.5 text-zinc-300 transition hover:border-amber-400/50 hover:text-amber-300 touch:size-11"
                  >
                    <SocialIcon label={s.label} />
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ---- 02: SIGNATURE ROTUNDA (HIGHLIGHTS) ---- */}
        {districtId === 'highlights' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(
                  [
                    ['all', `All (${data.featuredHighlights.length})`],
                    ['projects', 'Systems'],
                    ['articles', 'Essays'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setHighlightFilter(key)}
                    className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition touch:min-h-10 touch:px-3.5 touch:text-xs ${
                      highlightFilter === key
                        ? 'bg-amber-400 font-bold text-zinc-950'
                        : 'border border-white/12 bg-white/5 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Sparkles className="size-4 text-amber-300" />
            </div>

            <div className="space-y-2.5">
              {filteredHighlights.map((item) => (
                <CaseStudyCard
                  key={item.slug}
                  item={item}
                  badge={item.highlightBadge}
                />
              ))}
            </div>
          </div>
        )}

        {/* ---- 03: SOFTWARE & AI TOWER ---- */}
        {districtId === 'software' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-zinc-400" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter software, ML, Kafka, React..."
                  className="w-full rounded-xl border border-white/12 bg-white/5 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <a
                href="/projects"
                className="shrink-0 rounded-xl border border-sky-400/35 bg-sky-500/10 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-300 hover:bg-sky-500/20"
              >
                All ({data.projects.length}) →
              </a>
            </div>

            <div className="space-y-2.5">
              {filteredSoftware.map((item) => (
                <CaseStudyCard
                  key={item.slug}
                  item={item}
                  badge="Software / AI"
                />
              ))}
              {filteredSoftware.length === 0 && (
                <p className="py-6 text-center text-xs text-zinc-400">
                  No software builds match &ldquo;{query}&rdquo;.
                </p>
              )}
            </div>
          </div>
        )}

        {/* ---- 04: MECHATRONICS & AERO FOUNDRY ---- */}
        {districtId === 'mechanical' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <span>CFD · Finite Element Analysis · Mechatronics</span>
              <a
                href="/projects"
                className="font-mono text-[10px] font-semibold uppercase underline"
              >
                Archive →
              </a>
            </div>
            <div className="space-y-2.5">
              {data.mechanicalProjects.map((item) => (
                <CaseStudyCard
                  key={item.slug}
                  item={item}
                  badge="Mechanical / CFD"
                />
              ))}
            </div>
          </div>
        )}

        {/* ---- 05: ACADEMIC HALL ---- */}
        {districtId === 'academics' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(
                  [
                    ['all', `All (${data.academics.length})`],
                    ['rit', `RIT (${data.ritCourses.length})`],
                    ['snu', `SNU (${data.snuCourses.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSchoolFilter(key)}
                    className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition touch:min-h-10 touch:px-3.5 touch:text-xs ${
                      schoolFilter === key
                        ? 'bg-violet-400 font-bold text-zinc-950'
                        : 'border border-white/12 bg-white/5 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <a
                href="/academics"
                className="font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-300 hover:underline"
              >
                Full Catalog →
              </a>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-zinc-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search algorithms, compilers, vision, CFD..."
                className="w-full rounded-xl border border-white/12 bg-white/5 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              {filteredCourses.map((course) => (
                <div
                  key={course.slug}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 transition hover:border-violet-400/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        course.school === 'rit'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-sky-500/20 text-sky-300'
                      }`}
                    >
                      {course.school === 'rit'
                        ? 'RIT · M.S. CS'
                        : 'SNU · B.Tech'}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      {course.year}
                    </span>
                  </div>
                  {course.linkOpen ? (
                    <a
                      href={course.href}
                      className="mt-1 flex items-center justify-between text-xs font-semibold text-zinc-100 hover:text-violet-300"
                    >
                      <span>{course.title}</span>
                      <ArrowUpRight className="size-3.5" />
                    </a>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-zinc-100">
                      {course.title}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                    {course.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ---- 06: EDITORIAL PRESS & DIRECT DISPATCH ---- */}
        {districtId === 'blog' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Engineering Articles ({data.blog.length})
              </span>
              <a
                href="/blog"
                className="font-mono text-[10px] font-semibold uppercase tracking-wider text-pink-300 hover:underline"
              >
                All Articles →
              </a>
            </div>

            <div className="space-y-2.5">
              {data.blog.map((post) => (
                <CaseStudyCard key={post.slug} item={post} badge="Essay" />
              ))}
            </div>

            {/* Direct Contact Dispatch Card */}
            <div className="rounded-xl border border-pink-400/30 bg-pink-500/10 p-3.5">
              <p className="font-mono text-[10px] uppercase tracking-wider text-pink-300">
                Direct Hiring & Collaboration Dispatch
              </p>
              <p className="mt-1 text-xs text-zinc-200">
                Reach out directly for Software, ML, Distributed Systems, or
                Robotics roles.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={`mailto:${data.profile.email}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
                >
                  <Mail className="size-3.5" />
                  <span>Email Manvith</span>
                </a>
                <button
                  type="button"
                  onClick={copyEmail}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-zinc-950/60 px-3 py-1.5 font-mono text-xs text-zinc-200 hover:border-white/40"
                >
                  {copied ? (
                    <Check className="size-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="size-3.5" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy Address'}</span>
                </button>
              </div>
            </div>

            {/* Topic Tags */}
            <div>
              <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Explore by Topic Tag
              </p>
              <div className="flex flex-wrap gap-1.5">
                {data.tags.slice(0, 14).map((t) => (
                  <a
                    key={`${t.kind}-${t.tag}`}
                    href={t.href}
                    className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-zinc-300 transition hover:border-pink-400/50 hover:text-pink-200"
                  >
                    #{t.tag}
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
