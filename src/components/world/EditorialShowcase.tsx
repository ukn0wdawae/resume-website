// Locomotive.ca + Three.js Showcase Inspired Full Editorial Portfolio & Resume Surface.
// Serves as both a 1-click alternative front-end view (`[ Editorial Index ]`) and a zero-friction
// recruiter/accessible index linking seamlessly into Astro detailed case-study pages AND 3D districts!
import React, { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  Box,
  Check,
  Copy,
  ExternalLink,
  Mail,
  Navigation,
  Search,
} from 'lucide-react'
import type { DistrictId, WorldData } from '@/lib/world-types'
import { DISTRICTS } from '@/world/constants'
import { useCopyEmail } from './useCopyEmail'

interface EditorialShowcaseProps {
  data: WorldData
  webglSupported: boolean
  onEnter3DWorld: (districtId?: DistrictId) => void
}

export const EditorialShowcase: React.FC<EditorialShowcaseProps> = ({
  data,
  webglSupported,
  onEnter3DWorld,
}) => {
  const [domainFilter, setDomainFilter] = useState<
    'all' | 'software' | 'mechanical' | 'blog'
  >('all')
  const [schoolTab, setSchoolTab] = useState<'all' | 'rit' | 'snu'>('all')
  const [search, setSearch] = useState('')
  const { copied, copy: handleCopyEmail } = useCopyEmail(data.profile.email)

  const archiveItems = useMemo(() => {
    const combined = [...data.projects, ...data.blog]
    return combined.filter((item) => {
      if (domainFilter === 'blog' && item.collection !== 'blog') return false
      if (domainFilter === 'software' && item.domain !== 'software')
        return false
      if (domainFilter === 'mechanical' && item.domain !== 'mechanical') {
        return false
      }
      const q = search.trim().toLowerCase()
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [data.projects, data.blog, domainFilter, search])

  const visibleCourses = useMemo(() => {
    if (schoolTab === 'rit') return data.ritCourses
    if (schoolTab === 'snu') return data.snuCourses
    return data.academics
  }, [data.academics, data.ritCourses, data.snuCourses, schoolTab])

  return (
    <div
      data-testid="editorial-showcase"
      className="min-h-screen bg-[#0a0c10] text-zinc-100 selection:bg-amber-400 selection:text-zinc-950"
    >
      {/* Sticky Locomotive Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0a0c10]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-8 place-items-center rounded-lg border border-amber-400/40 bg-amber-400/15 font-mono text-xs font-bold text-amber-300">
              {data.profile.monogram}
            </span>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">
                {data.profile.name}
              </p>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-zinc-400">
                {data.profile.coordinates}
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-6 font-mono text-xs uppercase tracking-wider text-zinc-400 md:flex">
            <a href="#selected" className="hover:text-white">
              01 Selected
            </a>
            <a href="#index" className="hover:text-white">
              02 Index ({data.projects.length + data.blog.length})
            </a>
            <a href="#education" className="hover:text-white">
              03 Academics ({data.academics.length})
            </a>
            <a href="/projects" className="hover:text-amber-300">
              Projects
            </a>
            <a href="/blog" className="hover:text-amber-300">
              Blog
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {webglSupported && (
              <button
                type="button"
                data-testid="enter-3d-world-btn"
                onClick={() => onEnter3DWorld('about')}
                className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-4 py-1.5 text-xs font-semibold text-zinc-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300"
              >
                <Box className="size-3.5" />
                <span>Launch 3D Campus</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 pb-24 pt-10 sm:px-8 sm:pt-16">
        {/* ---- ASYMMETRIC LOCOMOTIVE HERO ---- */}
        <section className="border-b border-white/10 pb-14 sm:pb-20">
          <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs uppercase tracking-[0.18em] text-zinc-400">
            <span>EDITION 2026 // PORTFOLIO & ENGINEERING DOSSIER</span>
            <span className="inline-flex items-center gap-2 text-emerald-300">
              <span className="size-2 rounded-full bg-emerald-400" />
              {data.profile.status}
            </span>
          </div>

          <h1 className="mt-6 max-w-5xl text-4xl font-semibold leading-[1.06] tracking-tight text-white sm:text-6xl lg:text-7xl">
            Mechanical rigor meets{' '}
            <span className="font-serif font-normal italic text-amber-300">
              distributed software
            </span>{' '}
            &amp; machine intelligence.
          </h1>

          <div className="mt-10 grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
                {data.profile.subheadline}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {data.profile.roles.map((r) => (
                  <span
                    key={r.label}
                    className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 font-mono text-xs text-zinc-200"
                  >
                    {r.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/12 bg-white/[0.025] p-5 lg:col-span-5">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                <span>3D Campus Districts</span>
                <span>6 Landmarks</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DISTRICTS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={!webglSupported}
                    onClick={() => onEnter3DWorld(d.id)}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-zinc-950/70 px-3 py-2 text-left text-xs transition hover:border-amber-400/50 disabled:opacity-50"
                  >
                    <span>
                      <span className="mr-1.5 font-mono text-[10px] text-amber-300">
                        {d.num}
                      </span>
                      <span className="text-zinc-200">{d.shortLabel}</span>
                    </span>
                    <Navigation className="size-3 text-zinc-500" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---- 01: THREE.JS-SHOWCASE STYLE CURATED BENTO GRID ---- */}
        <section id="selected" className="border-b border-white/10 py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-amber-300">
                01 // CURATED SHOWCASE
              </p>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Signature{' '}
                <span className="font-serif italic text-zinc-300">
                  Systems &amp; Writing
                </span>
              </h2>
            </div>
            <a
              href="/projects"
              className="font-mono text-xs uppercase tracking-wider text-zinc-300 hover:text-amber-300"
            >
              Open Full Astro Archive →
            </a>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.featuredHighlights.map((item, idx) => (
              <article
                key={item.slug}
                className="group flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-zinc-900/50 transition duration-300 hover:-translate-y-1 hover:border-amber-400/50"
              >
                {item.imageSrc && (
                  <a
                    href={item.href}
                    className="relative aspect-[16/9] w-full overflow-hidden border-b border-white/10 bg-zinc-950"
                  >
                    <img
                      src={item.imageSrc}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-zinc-950/85 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300 backdrop-blur-md">
                      0{idx + 1} · {item.highlightBadge}
                    </span>
                  </a>
                )}

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={item.href}
                      className="text-lg font-semibold leading-snug text-white group-hover:text-amber-300"
                    >
                      {item.title}
                    </a>
                    <ArrowUpRight className="mt-1 size-4 shrink-0 text-zinc-400 group-hover:text-amber-300" />
                  </div>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-400">
                    {item.highlightNote ?? item.description}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <a
                      href={item.href}
                      className="font-mono text-[11px] font-semibold uppercase tracking-wider text-amber-300 hover:underline"
                    >
                      Read Detailed Case Study →
                    </a>
                    {webglSupported && (
                      <button
                        type="button"
                        onClick={() => onEnter3DWorld(item.districtId)}
                        className="font-mono text-[10px] uppercase tracking-wider text-zinc-400 hover:text-white"
                      >
                        3D District ↗
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ---- 02: LOCOMOTIVE NUMBERED INTERACTIVE ARCHIVE RAIL ---- */}
        <section id="index" className="border-b border-white/10 py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-sky-300">
                02 // COMPLETE ENGINEERING INDEX
              </p>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Projects &amp;{' '}
                <span className="font-serif italic text-zinc-300">
                  Technical Dispatches
                </span>
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', `All (${data.projects.length + data.blog.length})`],
                  [
                    'software',
                    `Software & AI (${data.softwareProjects.length})`,
                  ],
                  [
                    'mechanical',
                    `Mechanical (${data.mechanicalProjects.length})`,
                  ],
                  ['blog', `Articles (${data.blog.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  data-testid={`editorial-filter-${key}`}
                  onClick={() => setDomainFilter(key)}
                  className={`rounded-full px-3.5 py-1.5 font-mono text-xs uppercase tracking-wider transition ${
                    domainFilter === key
                      ? 'bg-white font-semibold text-zinc-950'
                      : 'border border-white/15 bg-white/[0.03] text-zinc-300 hover:border-white/30'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative mb-6 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-3 size-4 text-zinc-400" />
            <input
              type="search"
              data-testid="editorial-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, stack, Kafka, Next.js, CFD..."
              className="w-full rounded-xl border border-white/15 bg-white/[0.04] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="divide-y divide-white/10 border-y border-white/10">
            {archiveItems.map((item, idx) => (
              <div
                key={`${item.collection}-${item.slug}`}
                className="group grid items-center gap-4 py-5 transition hover:bg-white/[0.025] sm:px-3 md:grid-cols-12"
              >
                <div className="font-mono text-xs text-zinc-500 md:col-span-1">
                  {String(idx + 1).padStart(2, '0')}
                </div>

                <div className="md:col-span-4">
                  {item.linkOpen ? (
                    <a
                      href={item.href}
                      className="text-base font-semibold text-white transition group-hover:text-amber-300 sm:text-lg"
                    >
                      {item.title}
                    </a>
                  ) : (
                    <span className="text-base font-semibold text-white sm:text-lg">
                      {item.title}
                    </span>
                  )}
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-amber-300/90">
                      {item.collection === 'blog'
                        ? 'Article'
                        : item.domain === 'mechanical'
                          ? 'Mechanical / CFD'
                          : 'Software / AI'}
                    </span>
                    <span className="text-zinc-600">·</span>
                    <span className="font-mono text-[10px] text-zinc-400">
                      {item.dateFormatted}
                    </span>
                  </div>
                </div>

                <p className="text-sm text-zinc-400 md:col-span-5">
                  {item.description}
                </p>

                <div className="flex items-center justify-end gap-3 md:col-span-2">
                  {item.externalUrl && (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-xs text-sky-300 hover:underline"
                    >
                      <span>Repo</span>
                      <ExternalLink className="size-3.5" />
                    </a>
                  )}
                  {item.linkOpen && (
                    <a
                      href={item.href}
                      className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 font-mono text-xs text-zinc-200 transition group-hover:border-amber-400 group-hover:text-amber-300"
                    >
                      <span>Details</span>
                      <ArrowUpRight className="size-3.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ---- 03: EDUCATION & COURSEWORK ---- */}
        <section id="education" className="border-b border-white/10 py-16">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="font-mono text-xs uppercase tracking-[0.18em] text-violet-300">
                03 // ACADEMIC FOUNDATION
              </p>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                RIT{' '}
                <span className="font-serif italic text-zinc-400">&times;</span>{' '}
                Shiv Nadar
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                Bridging physical conservation laws, CFD, and mechatronics with
                graduate computer science, compilers, vision, and distributed
                systems.
              </p>

              <div className="mt-6 space-y-3">
                {data.profile.education.map((edu) => (
                  <div
                    key={edu.id}
                    className="rounded-2xl border border-white/12 bg-white/[0.03] p-4"
                  >
                    <div className="flex items-center justify-between font-mono text-xs text-amber-300">
                      <span>{edu.shortName}</span>
                      <span>{edu.location}</span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-white">
                      {edu.degree}
                    </h3>
                    <p className="text-xs text-zinc-400">{edu.institution}</p>
                    <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                      {edu.focus}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  {(
                    [
                      ['all', `All Courses (${data.academics.length})`],
                      ['rit', `RIT M.S. CS (${data.ritCourses.length})`],
                      ['snu', `SNU B.Tech (${data.snuCourses.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSchoolTab(key)}
                      className={`rounded-full px-3 py-1 font-mono text-xs uppercase tracking-wider transition ${
                        schoolTab === key
                          ? 'bg-violet-400 font-semibold text-zinc-950'
                          : 'border border-white/15 bg-white/[0.03] text-zinc-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <a
                  href="/academics"
                  className="font-mono text-xs uppercase tracking-wider text-violet-300 hover:underline"
                >
                  Open Academics Page →
                </a>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {visibleCourses.map((c) => (
                  <div
                    key={c.slug}
                    className="rounded-xl border border-white/10 bg-white/[0.025] p-3.5"
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400">
                      <span className="text-violet-300">
                        {c.school === 'rit' ? 'RIT · CS' : 'SNU · MECH'}
                      </span>
                      <span>{c.year}</span>
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-zinc-100">
                      {c.title}
                    </h4>
                    <p className="mt-1 text-xs text-zinc-400">
                      {c.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---- 04: EDITORIAL CONTACT DISPATCH ---- */}
        <section className="pt-16">
          <div className="rounded-3xl border border-white/12 bg-gradient-to-br from-amber-500/12 via-zinc-900/70 to-zinc-950 p-8 sm:p-12">
            <p className="font-mono text-xs uppercase tracking-[0.18em] text-amber-300">
              04 // INITIATE CONVERSATION
            </p>
            <h2 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-5xl">
              Let&apos;s build something{' '}
              <span className="font-serif italic text-amber-300">
                remarkable
              </span>{' '}
              together.
            </h2>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={`mailto:${data.profile.email}`}
                className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-6 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300"
              >
                <Mail className="size-4" />
                <span>{data.profile.email}</span>
              </a>
              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-3 font-mono text-xs uppercase tracking-wider text-zinc-200 hover:border-white/40"
              >
                {copied ? (
                  <Check className="size-4 text-emerald-400" />
                ) : (
                  <Copy className="size-4" />
                )}
                <span>{copied ? 'Address Copied' : 'Copy Email'}</span>
              </button>
              {data.profile.socials.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target={s.href.startsWith('mailto:') ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className="rounded-full border border-white/15 px-4 py-3 font-mono text-xs uppercase tracking-wider text-zinc-300 transition hover:border-amber-400/50 hover:text-amber-300"
                >
                  {s.label} ↗
                </a>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
