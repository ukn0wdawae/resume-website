import Lenis from 'lenis'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { ArcadeEngine, StageLayout } from '@/arcade/engine'

export interface ArcadeProfile {
  name: string
  badge: string
  headline: string
  headlineAccent: string
  bio: string
  location: string
  status: string
  email: string
  skills: string[]
  education: { short: string; degree: string; institution: string }[]
  socials: { href: string; label: string }[]
}

export interface ArcadeProject {
  title: string
  blurb: string
  href: string
  external: boolean
  image?: string
  tags: string[]
  year: number
}

interface ArcadeHomeProps {
  profile: ArcadeProfile
  projects: ArcadeProject[]
  counts: { projects: number; blog: number; academics: number }
  resume: { href: string; filename: string }
}

/** loading → lift (preloader slides away, intro plays) → hero (text in) → live (scroll unlocked) */
type Phase = 'loading' | 'lift' | 'hero' | 'live'
type Section = 'top' | 'about' | 'projects' | 'contact'

/** Scan progress at which each about box switches on */
const BOX_AT = { details: 0, bio: 0.36, skills: 0.68 }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** Set once the intro has played: coming back from another page skips straight to the room */
const SEEN_KEY = 'ar-intro-seen'
const seenIntro = () => {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return false
  }
}
const markSeen = () => {
  try {
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    /* private mode: just replay the intro next time */
  }
}

/**
 * Where you were when you left for another page, tied to that history entry. (The router's own
 * record gets clamped to the next page's height when it swaps in, so it can't be trusted here.)
 */
const LEAVE_KEY = 'ar-leave'
const historyIndex = () => (history.state as { index?: number } | null)?.index ?? -1
const rememberLeave = () => {
  try {
    sessionStorage.setItem(LEAVE_KEY, JSON.stringify({ index: historyIndex(), y: Math.round(window.scrollY) }))
  } catch {
    /* nothing to restore next time */
  }
}
/** The scroll position to come back to: only on Back/Forward to the same entry */
const returnY = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(LEAVE_KEY) ?? 'null') as { index: number; y: number } | null
    return v && v.index === historyIndex() ? v.y : 0
  } catch {
    return 0
  }
}

function Letters({ text, from }: { text: string; from: number }) {
  return (
    <>
      {[...text].map((ch, i) => (
        <span key={i} className="ar-l" style={{ '--i': i + from } as CSSProperties} aria-hidden="true">
          {ch === ' ' ? '\u00a0' : ch}
        </span>
      ))}
    </>
  )
}

/** Text that decodes itself when its box switches on; screen readers get the plain copy */
function Scramble({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" data-scramble={text}>
        {text}
      </span>
    </>
  )
}

const GLYPHS = '#%&*+=?<>/\\[]{}ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'
function scramble(el: HTMLElement, text: string, ms: number) {
  const start = performance.now()
  let lastStep = -1
  const handle = el as HTMLElement & { _scr?: number }
  if (handle._scr) cancelAnimationFrame(handle._scr)
  const tick = (now: number) => {
    const p = Math.min(1, (now - start) / ms)
    // Chunky, like an old terminal: ~25 updates a second
    const stepNo = Math.floor((now - start) / 40)
    if (stepNo !== lastStep || p === 1) {
      lastStep = stepNo
      const fixed = Math.floor(p * text.length)
      let out = text.slice(0, fixed)
      for (let i = fixed; i < text.length; i++) {
        out += text[i] === ' ' ? ' ' : GLYPHS[(Math.random() * GLYPHS.length) | 0]
      }
      el.textContent = out
    }
    if (p < 1) handle._scr = requestAnimationFrame(tick)
  }
  handle._scr = requestAnimationFrame(tick)
}

function SocialIcon({ label }: { label: string }) {
  const l = label.toLowerCase()
  const paths: Record<string, ReactNode> = {
    github: (
      <path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.35 1.09 2.92.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.86v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z" />
    ),
    youtube: (
      <path d="M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8ZM10 15V9l5.2 3L10 15Z" />
    ),
    instagram: (
      <path d="M12 7.3a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4Zm0 7.75a3.05 3.05 0 1 1 0-6.1 3.05 3.05 0 0 1 0 6.1ZM17 6a1.1 1.1 0 1 1-2.2 0A1.1 1.1 0 0 1 17 6ZM12 3.6c2.73 0 3.05 0 4.13.06 2.77.13 4.07 1.44 4.2 4.2.05 1.08.06 1.4.06 4.14s0 3.05-.06 4.13c-.13 2.76-1.43 4.07-4.2 4.2-1.08.05-1.4.06-4.13.06s-3.05 0-4.13-.06c-2.78-.13-4.07-1.44-4.2-4.2C3.6 15.05 3.6 14.73 3.6 12s0-3.06.07-4.14c.12-2.76 1.42-4.07 4.2-4.2C8.94 3.61 9.27 3.6 12 3.6Z" />
    ),
    email: (
      <path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm1.5 2v.3l7.5 5.2 7.5-5.2V7h-15Zm15 2.7-7.5 5.2-7.5-5.2V17h15V9.7Z" />
    ),
    linkedin: (
      <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.5h4V21H3V9.5Zm7 0h3.8v1.6h.06c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.77 2.65 4.77 6.1V21h-4v-5.1c0-1.22-.02-2.79-1.7-2.79-1.7 0-1.96 1.33-1.96 2.7V21h-4V9.5Z" />
    ),
  }
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      {paths[l] ?? <text x="12" y="16" textAnchor="middle" fontSize="12">{label[0]}</text>}
    </svg>
  )
}

export function ArcadeHome({ profile, projects, counts, resume }: ArcadeHomeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const heroRef = useRef<HTMLElement>(null)
  const aboutRef = useRef<HTMLElement>(null)
  const projectsRef = useRef<HTMLElement>(null)
  const contactRef = useRef<HTMLElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  /** Where to put the page once it unlocks (the restored position when coming back) */
  const resumeY = useRef(0)
  const boxRefs = useRef<Record<'details' | 'bio' | 'skills', HTMLDivElement | null>>({ details: null, bio: null, skills: null })
  const counterRef = useRef<HTMLDivElement>(null)
  const counterNumRef = useRef<HTMLSpanElement>(null)
  const engineRef = useRef<ArcadeEngine | null>(null)
  const lenisRef = useRef<Lenis | null>(null)
  const progress = useRef(0)
  const [phase, setPhase] = useState<Phase>('loading')
  const [section, setSection] = useState<Section>('top')
  const [noGL, setNoGL] = useState(false)

  const [first, ...rest] = profile.name.split(' ')
  const last = rest.join(' ')
  const mail = `mailto:${profile.email}`

  // ------------------------------------------------ boot the scene
  useEffect(() => {
    let disposed = false
    // Back from another page: keep your place. A fresh visit starts at the top.
    resumeY.current = seenIntro() ? returnY() : 0
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
    document.addEventListener('astro:before-preparation', rememberLeave)
    window.addEventListener('pagehide', rememberLeave)
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const fail = () => {
      if (disposed) return
      // A half-built scene can't play the intro: drop it and show the page without 3D
      engineRef.current?.dispose()
      engineRef.current = null
      setNoGL(true)
      progress.current = 1
    }
    import('@/arcade/engine')
      .then(({ createArcadeEngine }) => {
        if (disposed || !canvasRef.current) return
        const engine = createArcadeEngine(canvasRef.current, {
          reducedMotion,
          onProgress: (p) => (progress.current = Math.max(progress.current, p)),
        })
        engineRef.current = engine
        if (import.meta.env.DEV) (window as unknown as { __arcade: ArcadeEngine }).__arcade = engine
        return engine.ready
      })
      .catch(fail)
    return () => {
      disposed = true
      document.removeEventListener('astro:before-preparation', rememberLeave)
      window.removeEventListener('pagehide', rememberLeave)
      engineRef.current?.dispose()
      engineRef.current = null
    }
  }, [])

  const start = useCallback(() => {
    setPhase('lift')
    const engine = engineRef.current
    if (!engine) {
      window.setTimeout(() => setPhase('live'), 700)
      return
    }
    if (seenIntro() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Already watched it this visit: lights on, straight in
      engine.skipIntro()
      window.setTimeout(() => setPhase('hero'), 350)
      window.setTimeout(() => setPhase('live'), 1100)
      return
    }
    // Unlocking counts as seen, even when the timer beats a slow intro: going back must not replay it
    const unlock = () => {
      window.clearTimeout(timeout)
      markSeen()
      setPhase('live')
    }
    const timeout = window.setTimeout(() => {
      engine.skipIntro()
      unlock()
    }, 9000)
    engine.playIntro({ onHero: () => setPhase('hero'), onDone: unlock })
  }, [])

  // ------------------------------------------------ preloader: a bar that never outruns the download
  useEffect(() => {
    if (phase !== 'loading') return
    const t0 = performance.now()
    let shown = 0
    let raf = 0
    const step = () => {
      const cap = Math.min(progress.current, (performance.now() - t0) / 700)
      shown += (cap - shown) * 0.14
      if (cap >= 1 && 1 - shown < 0.003) shown = 1
      if (barRef.current) barRef.current.style.transform = `scaleX(${shown})`
      if (shown >= 1) {
        start()
        return
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [phase, start])

  // ------------------------------------------------ smooth scroll, locked until the intro lands
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const lenis = reduced ? null : new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.9 })
    lenisRef.current = lenis
    if (import.meta.env.DEV) (window as unknown as { __lenis: Lenis | null }).__lenis = lenis
    return () => {
      lenis?.destroy()
      lenisRef.current = null
    }
  }, [])

  useEffect(() => {
    const locked = phase !== 'live'
    document.documentElement.style.overflow = locked ? 'hidden' : ''
    if (locked) lenisRef.current?.stop()
    else {
      lenisRef.current?.start()
      if (resumeY.current > 0) {
        const y = resumeY.current
        resumeY.current = 0
        if (lenisRef.current) lenisRef.current.scrollTo(y, { immediate: true, force: true })
        else window.scrollTo(0, y)
      }
    }
    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [phase])

  // ------------------------------------------------ one frame loop: scroll → layout → 3D → boxes
  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const layout: StageLayout = { heroBottom: 1e5, aboutBottom: 1e5, enter: 0, scan: 0, contact: -1 }
    const on = { details: false, bio: false, skills: false, counter: false }
    let activeSection: Section = 'top'
    let raf = 0
    let scrolled = false

    const flip = (key: keyof typeof on, value: boolean) => {
      if (on[key] === value) return
      on[key] = value
      const el = key === 'counter' ? counterRef.current : boxRefs.current[key]
      if (!el) return
      el.dataset.on = value ? '1' : '0'
      if (value && !reducedMotion) {
        el.querySelectorAll<HTMLElement>('[data-scramble]').forEach((s) => scramble(s, s.dataset.scramble ?? '', 520))
      }
    }

    const measure = () => {
      const h = window.innerHeight
      const hero = heroRef.current?.getBoundingClientRect()
      const about = aboutRef.current?.getBoundingClientRect()
      const proj = projectsRef.current?.getBoundingClientRect()
      const contact = contactRef.current?.getBoundingClientRect()
      if (!hero || !about || !proj || !contact) return
      layout.heroBottom = hero.bottom
      layout.aboutBottom = about.bottom
      layout.enter = clamp01(-hero.top / Math.max(1, hero.height))
      // The scan runs over the pinned stretch of the about section, then holds at 100 for a beat
      const pin = Math.max(1, about.height - h)
      layout.scan = clamp01(-about.top / (pin * 0.82))
      layout.contact = contact.top < h ? clamp01((h - contact.top) / h) : -1

      const inAbout = layout.enter > 0.94 && about.bottom > h * 0.55
      flip('details', inAbout && layout.scan >= BOX_AT.details)
      flip('bio', inAbout && layout.scan >= BOX_AT.bio)
      flip('skills', inAbout && layout.scan >= BOX_AT.skills)
      flip('counter', layout.enter > 0.85 && about.bottom > h * 0.7)

      const next: Section =
        layout.contact > 0.5 ? 'contact' : proj.top < h * 0.5 ? 'projects' : layout.enter > 0.5 ? 'about' : 'top'
      if (next !== activeSection) {
        activeSection = next
        setSection(next)
      }
      const isScrolled = hero.top < -8
      if (isScrolled !== scrolled) {
        scrolled = isScrolled
        document.documentElement.dataset.arScrolled = isScrolled ? '1' : '0'
      }
    }

    const place = () => {
      const engine = engineRef.current
      if (!engine) return
      const a = engine.anchors
      const put = (el: HTMLElement | null, x: number, y: number) => {
        if (el) el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      }
      put(boxRefs.current.details, a.head.x, a.head.y)
      put(boxRefs.current.bio, a.left.x, a.left.y)
      put(boxRefs.current.skills, a.right.x, a.right.y)
      put(counterRef.current, a.counter.x, a.counter.y)
      const counter = counterNumRef.current
      const percent = String(Math.round(layout.scan * 100)).padStart(3, '0')
      if (counter && counter.textContent !== percent) counter.textContent = percent
    }

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      lenisRef.current?.raf(now)
      measure()
      const engine = engineRef.current
      if (engine) {
        engine.setLayout(layout)
        engine.frame(now)
        if (layout.enter > 0.3 && layout.aboutBottom > 0) place()
      }
    }
    raf = requestAnimationFrame(loop)

    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      engineRef.current?.setPointer((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
    }
    const onResize = () => engineRef.current?.resize()
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('resize', onResize)
    }
  }, [])

  // ------------------------------------------------ content below the 3D plays in when it arrives
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('.ar-reveal')
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          e.target.classList.add('is-in')
          io.unobserve(e.target)
        }
      },
      { threshold: 0.18, rootMargin: '0px 0px -6% 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  const scrollTo = useCallback((target: number | HTMLElement | null, offset = 0) => {
    if (target === null) return
    const lenis = lenisRef.current
    if (lenis) lenis.scrollTo(target, { offset, duration: 1.8 })
    else window.scrollTo(0, typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY + offset)
  }, [])

  const goAbout = useCallback(() => scrollTo(aboutRef.current, 2), [scrollTo])
  const goProjects = useCallback(() => scrollTo(projectsRef.current, -40), [scrollTo])
  const goContact = useCallback(() => scrollTo(document.documentElement.scrollHeight), [scrollTo])
  const goTop = useCallback(() => scrollTo(0), [scrollTo])

  const year = new Date().getFullYear()
  const where = profile.location.split('·')[0].trim()

  return (
    <div className="ar-root" data-phase={phase} data-nogl={noGL ? '1' : undefined}>
      <canvas ref={canvasRef} className="ar-canvas" aria-hidden="true" />

      {/* ------------------------------------------------ preloader */}
      {phase !== 'live' && (
        <div className="ar-pre" aria-hidden={phase !== 'loading'}>
          <div className="ar-pre-inner" role="status">
            <span className="ar-pre-word">
              Loading
              <span className="ar-pre-dots" aria-hidden="true">
                <span>.</span>
                <span>.</span>
                <span>.</span>
              </span>
            </span>
            <div className="ar-pre-bar">
              <div ref={barRef} className="ar-pre-fill" />
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------ header */}
      <header className="ar-header">
        <button type="button" className="ar-logo" onClick={goTop} aria-label={`${profile.name}, back to top`}>
          <span>MRD</span>
        </button>
        <nav className="ar-nav" aria-label="Sections">
          <button type="button" onClick={goAbout} aria-current={section === 'about' ? 'true' : undefined}>
            About
          </button>
          <button type="button" onClick={goProjects} aria-current={section === 'projects' ? 'true' : undefined}>
            Projects
          </button>
          <button type="button" onClick={goContact} aria-current={section === 'contact' ? 'true' : undefined}>
            Contact
          </button>
        </nav>
        <div className="ar-header-right">
          <a className="ar-btn ar-btn-ghost ar-hide-sm" href={resume.href} download={resume.filename}>
            Résumé
          </a>
          <a className="ar-btn ar-btn-hot ar-btn-touch" href={mail} aria-label="Get in touch">
            <span className="ar-hide-sm">Get in touch</span>
            <span className="ar-show-sm" aria-hidden="true">
              <SocialIcon label="email" />
            </span>
          </a>
        </div>
      </header>

      <main>
        {/* ------------------------------------------------ hero: the room's card */}
        <section ref={heroRef} id="top" className="ar-hero" aria-label="Intro">
          <div className="ar-hero-copy">
            <p className="ar-kicker">
              <span className="ar-live" aria-hidden="true" /> {where}
            </p>
            <h1 className="ar-name" aria-label={profile.name}>
              <span className="ar-name-line">
                <Letters text={first} from={0} />
              </span>
              <span className="ar-name-line">
                <Letters text={last} from={first.length} />
              </span>
            </h1>
            <div className="ar-banner">
              <span>Engineer</span>
            </div>
          </div>
          <button type="button" className="ar-scrollhint" onClick={goAbout} aria-label="Scroll to about">
            <span className="ar-mouse" aria-hidden="true">
              <span />
            </span>
            <span className="ar-chev" aria-hidden="true" />
          </button>
        </section>

        {/* ------------------------------------------------ about: the body scan */}
        <section ref={aboutRef} id="about" className="ar-about" aria-label="About me">
          <div ref={(el) => (boxRefs.current.details = el)} className="ar-box ar-box-left ar-box-details" data-on="0">
            <span className="ar-box-dot" aria-hidden="true" />
            <span className="ar-box-line" aria-hidden="true" />
            <div className="ar-box-card">
              <p className="ar-box-title">
                <Scramble text={first} />
              </p>
              <p className="ar-box-sub">
                <svg viewBox="0 0 24 24" width="11" height="11" aria-hidden="true" fill="currentColor">
                  <path d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z" />
                </svg>
                <Scramble text={where} />
              </p>
              <p className="ar-box-status">
                <span className="ar-live" aria-hidden="true" /> {profile.status}
              </p>
            </div>
          </div>

          <div ref={(el) => (boxRefs.current.bio = el)} className="ar-box ar-box-left ar-box-bio" data-on="0">
            <span className="ar-box-dot" aria-hidden="true" />
            <span className="ar-box-line" aria-hidden="true" />
            <div className="ar-box-card">
              <p className="ar-box-label">
                <Scramble text="Profile" />
              </p>
              <p className="ar-box-text">{profile.bio}</p>
              <ul className="ar-box-edu">
                {profile.education.map((e) => (
                  <li key={e.short}>
                    {e.degree} · <b>{e.short}</b>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div ref={(el) => (boxRefs.current.skills = el)} className="ar-box ar-box-right ar-box-skills" data-on="0">
            <span className="ar-box-dot" aria-hidden="true" />
            <span className="ar-box-line" aria-hidden="true" />
            <div className="ar-box-card">
              <p className="ar-box-label">
                <Scramble text="Skills" />
              </p>
              <ul className="ar-box-list">
                {profile.skills.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          <div ref={counterRef} className="ar-counter" data-on="0" aria-hidden="true">
            <span ref={counterNumRef}>000</span>
          </div>
        </section>

        {/* ------------------------------------------------ projects */}
        <section ref={projectsRef} id="projects" className="ar-projects" aria-labelledby="ar-projects-title">
          <div className="ar-proj-inner">
            <header className="ar-proj-head ar-reveal">
              <span className="ar-tag">Selected</span>
              <h2 id="ar-projects-title" className="ar-proj-title">
                Projects
              </h2>
            </header>
            <ul className="ar-proj-grid">
              {projects.map((p, i) => (
                <li key={p.href} className="ar-reveal" style={{ '--d': `${(i % 2) * 0.12}s` } as CSSProperties}>
                  <a
                    className="ar-card"
                    href={p.href}
                    {...(p.external ? { target: '_blank', rel: 'noreferrer' } : {})}
                  >
                    <span className="ar-card-media">
                      {p.image ? (
                        <img src={p.image} alt="" loading="lazy" decoding="async" />
                      ) : (
                        <span className="ar-card-fallback" aria-hidden="true">
                          {p.title
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')}
                        </span>
                      )}
                      <span className="ar-card-year">{p.year}</span>
                    </span>
                    <span className="ar-card-title">{p.title}</span>
                    <span className="ar-card-blurb">{p.blurb}</span>
                  </a>
                </li>
              ))}
              <li className="ar-reveal" style={{ '--d': `${(projects.length % 2) * 0.12}s` } as CSSProperties}>
                <a className="ar-card ar-card-more" href="/projects">
                  <span className="ar-card-media">
                    <span className="ar-plus" aria-hidden="true" />
                  </span>
                  <span className="ar-card-title">All {counts.projects} projects</span>
                  <span className="ar-card-blurb">Robots, ML pipelines, full-stack apps and CFD</span>
                </a>
              </li>
            </ul>
            <nav className="ar-more ar-reveal" aria-label="More">
              <a href="/blog">
                Blog <span>{counts.blog}</span>
              </a>
              <a href="/academics">
                Academics <span>{counts.academics}</span>
              </a>
              <a href={resume.href} download={resume.filename}>
                Résumé <span>PDF</span>
              </a>
            </nav>
          </div>
        </section>

        {/* ------------------------------------------------ contact */}
        <section ref={contactRef} id="contact" className="ar-contact" aria-labelledby="ar-contact-title">
          <div className="ar-contact-copy">
            <h2 id="ar-contact-title" className="ar-contact-title ar-reveal">
              Let&rsquo;s work
              <br />
              together!
            </h2>
            <p className="ar-contact-sub ar-reveal" style={{ '--d': '0.1s' } as CSSProperties}>
              {profile.status}. Got a role, a robot or a wild idea? I&rsquo;d love to hear about it.
            </p>
            <ul className="ar-socials ar-reveal" style={{ '--d': '0.2s' } as CSSProperties}>
              <li>
                <a href={mail} aria-label="Email" title={profile.email}>
                  <SocialIcon label="email" />
                </a>
              </li>
              {profile.socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noreferrer" aria-label={s.label} title={s.label}>
                    <SocialIcon label={s.label} />
                  </a>
                </li>
              ))}
            </ul>
            <a className="ar-btn ar-btn-hot ar-btn-lg ar-reveal" style={{ '--d': '0.3s' } as CSSProperties} href={mail}>
              {profile.email}
            </a>
          </div>
          <footer className="ar-footer">
            <span className="ar-footer-copy">
              © {year} {profile.name}
            </span>
            <button type="button" className="ar-top" onClick={goTop} aria-label="Back to top">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </button>
            <nav className="ar-footer-links" aria-label="Pages">
              <a href="/projects">Projects</a>
              <a href="/blog">Blog</a>
              <a href="/academics">Academics</a>
            </nav>
          </footer>
        </section>
      </main>

    </div>
  )
}
