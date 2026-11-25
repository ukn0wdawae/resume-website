import React, { useEffect, useState } from 'react'
import { Download, PanelsTopLeft } from 'lucide-react'
import { RESUME, STATIC_HOME } from '@/consts'

interface LoadingScreenProps {
  name: string
  headline: string
  /** 0..1 */
  ratio: number
  label: string
  done: boolean
}

/** Full-screen loader. Nobody has to wait: the static site and resume are one tap away. */
export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  name,
  headline,
  ratio,
  label,
  done,
}) => {
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setGone(true), 900)
    return () => clearTimeout(t)
  }, [done])

  if (gone) return null
  const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100)

  return (
    <div
      data-testid="world-loader"
      className={`fixed inset-0 z-40 flex flex-col justify-between bg-[#0a0d14] px-[max(1.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-zinc-100 transition-opacity duration-700 sm:px-[max(2.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] [@media(min-height:500px)]:sm:py-10 ${
        done ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Key art: a still of the campus itself */}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <img
          src="/world-assets/key-art.webp"
          alt=""
          loading="lazy"
          className="h-full w-full object-cover opacity-70 motion-safe:animate-[campus-drift_24s_ease-out_forwards]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0d14] via-[#0a0d14]/55 to-[#0a0d14]/35" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0a0d14]/80 via-[#0a0d14]/20 to-transparent" />
      </div>

      <p className="relative font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-300">
        Interactive portfolio
      </p>

      <div className="relative max-w-3xl">
        <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-6xl">
          {name}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-200 sm:text-base">
          {headline}
        </p>
      </div>

      <div className="relative space-y-5">
        <div className="flex items-baseline justify-between gap-4 font-mono text-xs">
          <span className="text-zinc-300">{label}</span>
          <span className="tabular-nums text-zinc-200">{pct}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Loading the 3D campus"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="h-[3px] w-full overflow-hidden rounded-full bg-white/20"
        >
          <div
            className="h-full origin-left bg-amber-400 transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
          <a
            href={STATIC_HOME}
            data-testid="loader-static-link"
            className="inline-flex items-center gap-2 text-zinc-200 underline decoration-white/30 underline-offset-4 transition hover:text-white hover:decoration-white/60 touch:min-h-11"
          >
            <PanelsTopLeft className="size-4 text-sky-300" />
            Skip to the static site
          </a>
          <a
            href={RESUME.href}
            download={RESUME.filename}
            className="inline-flex items-center gap-2 text-zinc-200 underline decoration-white/30 underline-offset-4 transition hover:text-white hover:decoration-white/60 touch:min-h-11"
          >
            <Download className="size-4 text-amber-300" />
            Download resume
          </a>
        </div>
      </div>
    </div>
  )
}
