import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  ChevronUp,
  Compass,
  FastForward,
  Footprints,
  Gauge,
  LayoutList,
  Menu,
  Moon,
  Plane,
  Sun,
  Sunrise,
  X,
} from 'lucide-react'
import { STATIC_HOME } from '@/consts'
import { worldExhibits } from '@/lib/domain-utils'
import type { DistrictId, WorldData } from '@/lib/world-types'
import {
  DISTRICT_BY_ID,
  DISTRICTS,
  resolveUrlState,
  type AvatarMode,
  type LightPresetName,
  type QualityTier,
  type SurfaceMode,
} from '@/world/constants'
import {
  createCampusEngine,
  type CampusEngineHandle,
  type WorldTelemetrySnapshot,
} from '@/world/engine'
import { CampusMinimap } from './CampusMinimap'
import { DistrictDrawer } from './DistrictDrawer'
import { EditorialShowcase } from './EditorialShowcase'
import { LoadingScreen } from './LoadingScreen'
import { MobileTouchStick } from './MobileTouchStick'
import { QuickActions } from './QuickActions'
import { COMPACT, SHORT, TOUCH, useMedia } from './useMedia'

interface CampusWorldAppProps {
  data: WorldData
}

const INITIAL_TELEMETRY: WorldTelemetrySnapshot = {
  x: 0,
  y: 2.15,
  z: 40,
  heading: 0,
  speed: 0,
  avatar: 'drone',
  light: 'golden',
  quality: 'high',
  activeDistrictId: 'about',
  dockedDistrictId: 'about',
  autopilotActive: false,
  autopilotLabel: '',
  autopilotRemainingMeters: 0,
  autopilotTargetDistrictId: null,
  impacts: 0,
}

export const CampusWorldApp: React.FC<CampusWorldAppProps> = ({ data }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const engineRef = useRef<CampusEngineHandle | null>(null)

  const [surface, setSurface] = useState<SurfaceMode>('world')
  const [webglSupported, setWebglSupported] = useState(true)
  const [worldReady, setWorldReady] = useState(false)
  const [lowPower, setLowPower] = useState(false)
  const [gpuLost, setGpuLost] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const compact = useMedia(COMPACT)
  const short = useMedia(SHORT)
  const touch = useMedia(TOUCH)
  const [progress, setProgress] = useState({ ratio: 0, label: 'Connecting' })
  const [drawerOpen, setDrawerOpen] = useState(true)
  const [activeDistrictId, setActiveDistrictId] = useState<DistrictId>('about')
  const [light, setLight] = useState<LightPresetName>('golden')
  const [avatar, setAvatar] = useState<AvatarMode>('drone')
  const [quality, setQuality] = useState<QualityTier>('high')
  const [telemetry, setTelemetry] =
    useState<WorldTelemetrySnapshot>(INITIAL_TELEMETRY)

  // Mount Three.js Campus Engine once and keep it alive (pausing rendering when Editorial Index is open!)
  useEffect(() => {
    const urlCfg = resolveUrlState(window.location.search)
    setActiveDistrictId(urlCfg.districtId)
    setLight(urlCfg.light)
    setAvatar(urlCfg.avatar)
    setSurface(urlCfg.surface)
    if (urlCfg.quality) setQuality(urlCfg.quality)

    // Phones start with the panel closed so the street is what you see first
    if (window.matchMedia(COMPACT).matches) setDrawerOpen(false)

    const canvas = canvasRef.current
    if (!canvas) return

    let engine: CampusEngineHandle | null = null
    try {
      engine = createCampusEngine(
        canvas,
        {
          initialDistrict: urlCfg.districtId,
          initialLight: urlCfg.light,
          initialAvatar: urlCfg.avatar,
          initialQuality: urlCfg.quality,
          // Readers who land on the editorial view never pay for the 3D download
          deferLoad: urlCfg.surface === 'editorial',
          gallery: data.featuredHighlights
            .map((h) => h.imageSrc)
            .filter((src): src is string => Boolean(src)),
          exhibits: worldExhibits(data),
        },
        {
          onReady: () => setWorldReady(true),
          onProgress: setProgress,
          onContextLost: () => setGpuLost(true),
          onTelemetry: (snap) => {
            setTelemetry(snap)
            setQuality(snap.quality)
          },
          onArrivalDistrict: (arrivedId) => {
            setActiveDistrictId(arrivedId)
            setDrawerOpen(true)
          },
          onSelectDistrict: (selectedId) => {
            setActiveDistrictId(selectedId)
            setDrawerOpen(true)
          },
        },
      )
      engineRef.current = engine
      setQuality(engine.getSnapshot().quality)
      setLowPower(engine.lowPower)
      if (urlCfg.surface === 'editorial') window.__ready = true
    } catch {
      setWebglSupported(false)
      setSurface('editorial')
      window.__ready = true
    }

    return () => {
      engine?.dispose()
      engineRef.current = null
    }
  }, [])

  // Pause/resume the WebGL frame loop when toggling Editorial Index. The first run is skipped:
  // the URL may already have chosen the editorial view, and un-pausing starts the download.
  const surfaceSettled = useRef(false)
  useEffect(() => {
    if (!surfaceSettled.current) {
      surfaceSettled.current = true
      return
    }
    engineRef.current?.setPaused(surface !== 'world')
  }, [surface])

  const syncUrlParams = useCallback((patch: Record<string, string | null>) => {
    const url = new URL(window.location.href)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) url.searchParams.delete(k)
      else url.searchParams.set(k, v)
    }
    url.searchParams.delete('view')
    window.history.replaceState({}, '', url.toString())
  }, [])

  const handleSelectDistrict = useCallback(
    (districtId: DistrictId) => {
      setActiveDistrictId(districtId)
      setMenuOpen(false)
      // On a phone the panel would hide the trip; it opens on arrival instead
      setDrawerOpen(!window.matchMedia(COMPACT).matches)
      syncUrlParams({
        station: districtId === 'about' ? null : districtId,
        mode: null,
      })
      if (surface !== 'world') {
        setSurface('world')
        engineRef.current?.setPaused(false)
      }
      engineRef.current?.flyToDistrict(districtId)
    },
    [surface, syncUrlParams],
  )

  const handleChangeLight = useCallback(
    (nextLight: LightPresetName) => {
      setLight(nextLight)
      engineRef.current?.setLightPreset(nextLight)
      syncUrlParams({ light: nextLight === 'golden' ? null : nextLight })
    },
    [syncUrlParams],
  )

  const handleChangeAvatar = useCallback(
    (nextAvatar: AvatarMode) => {
      setAvatar(nextAvatar)
      engineRef.current?.setAvatarMode(nextAvatar)
      syncUrlParams({ avatar: nextAvatar === 'drone' ? null : nextAvatar })
    },
    [syncUrlParams],
  )

  const handleCycleQuality = useCallback(() => {
    const order: QualityTier[] = ['high', 'balanced', 'fast']
    const next = order[(order.indexOf(quality) + 1) % order.length]
    setQuality(next)
    engineRef.current?.setQualityTier(next)
  }, [quality])

  const handleSwitchSurface = useCallback(
    (nextSurface: SurfaceMode) => {
      setSurface(nextSurface)
      syncUrlParams({
        mode: nextSurface === 'editorial' ? 'editorial' : null,
      })
    },
    [syncUrlParams],
  )

  const handleEnterFromEditorial = useCallback(
    (districtId?: DistrictId) => {
      setSurface('world')
      engineRef.current?.setPaused(false)
      if (districtId) {
        setActiveDistrictId(districtId)
        setDrawerOpen(true)
        syncUrlParams({
          mode: null,
          station: districtId === 'about' ? null : districtId,
        })
        engineRef.current?.flyToDistrict(districtId)
      } else {
        syncUrlParams({ mode: null })
      }
    },
    [syncUrlParams],
  )

  const controls = (
    <>
      {/* Avatar mode */}
      <div
        className="flex items-center rounded-xl border border-white/12 bg-white/[0.04] p-0.5"
        role="group"
        aria-label="Vehicle mode"
      >
        {(
          [
            ['drone', Plane, 'Drone'],
            ['walker', Footprints, 'Walker'],
          ] as const
        ).map(([mode, IconComp, label]) => (
          <button
            key={mode}
            type="button"
            data-testid={`avatar-${mode}-btn`}
            aria-pressed={avatar === mode}
            onClick={() => handleChangeAvatar(mode)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition touch:min-h-11 touch:min-w-11 ${
              avatar === mode
                ? 'bg-sky-400 text-zinc-950 shadow'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <IconComp className="size-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Time of day */}
      <div
        className="flex items-center rounded-xl border border-white/12 bg-white/[0.04] p-0.5"
        role="group"
        aria-label="Time of day lighting"
      >
        {(
          [
            ['morning', Sunrise, 'Day'],
            ['golden', Sun, 'Sunset'],
            ['night', Moon, 'Night'],
          ] as const
        ).map(([presetKey, IconComp, label]) => (
          <button
            key={presetKey}
            type="button"
            data-testid={`light-${presetKey}-btn`}
            aria-pressed={light === presetKey}
            aria-label={label}
            onClick={() => handleChangeLight(presetKey)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition touch:min-h-11 touch:min-w-11 ${
              light === presetKey
                ? 'bg-amber-400 text-zinc-950 shadow'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            <IconComp className="size-3.5" />
            <span className={compact ? 'sr-only' : 'hidden lg:inline'}>
              {label}
            </span>
          </button>
        ))}
      </div>

      <button
        type="button"
        data-testid="quality-tier-btn"
        onClick={handleCycleQuality}
        title="Graphics quality: High, Balanced or Fast"
        className="hidden items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-2 text-xs font-medium capitalize text-zinc-300 transition hover:border-white/25 hover:text-white lg:inline-flex"
      >
        <Gauge className="size-3.5 text-amber-300" />
        <span>{quality}</span>
      </button>

      <button
        type="button"
        data-testid="switch-editorial-btn"
        onClick={() => handleSwitchSurface('editorial')}
        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-400/15 px-2.5 py-2 text-xs font-medium text-amber-200 transition hover:bg-amber-400 hover:text-zinc-950 touch:min-h-11 touch:px-3.5"
      >
        <LayoutList className="size-3.5" />
        <span>{compact ? 'Index' : 'Editorial index'}</span>
      </button>
    </>
  )

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#0a0d14] text-zinc-100">
      {/* Persistent WebGL Canvas Layer */}
      <div
        className={
          surface === 'world' && webglSupported
            ? 'fixed inset-0 z-0'
            : 'pointer-events-none fixed inset-0 -z-10 opacity-0'
        }
      >
        <canvas
          ref={canvasRef}
          data-testid="campus-webgl-canvas"
          style={{ touchAction: 'none' }}
          className="block h-full w-full cursor-grab active:cursor-grabbing"
        />
      </div>

      {/* Editorial Showcase Surface (`?mode=editorial` or `[ Editorial Index ]` button) */}
      {surface === 'editorial' && (
        <EditorialShowcase
          data={data}
          webglSupported={webglSupported}
          onEnter3DWorld={handleEnterFromEditorial}
        />
      )}

      {/* 3D Campus World HUD Overlay */}
      {surface === 'world' && webglSupported && (
        <div
          data-testid="world-hud"
          className="pointer-events-none fixed inset-0 z-10 flex touch-manipulation flex-col justify-between"
          style={{
            padding: compact
              ? 'max(0.5rem, env(safe-area-inset-top)) max(0.5rem, env(safe-area-inset-right)) max(0.5rem, env(safe-area-inset-bottom)) max(0.5rem, env(safe-area-inset-left))'
              : '1rem',
          }}
        >
          {/* ---- TOP: IDENTITY + ACTIONS, CONTROLS ---- */}
          {compact ? (
            <header
              className={`pointer-events-auto rounded-2xl border border-white/15 bg-zinc-950/85 p-1.5 shadow-2xl ${
                short ? 'w-[19rem] max-w-[46vw]' : 'w-full'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-amber-400/40 bg-amber-400/15 text-[13px] font-semibold tracking-tight text-amber-300">
                  {data.profile.monogram}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold leading-tight text-white">
                    {data.profile.name}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs leading-none text-emerald-300">
                    <span className="size-1.5 rounded-full bg-emerald-400" />
                    Available
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="hud-menu-btn"
                  aria-expanded={menuOpen}
                  aria-controls="hud-menu"
                  aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                  onClick={() => setMenuOpen((o) => !o)}
                  className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.06] text-zinc-100"
                >
                  {menuOpen ? (
                    <X className="size-5" />
                  ) : (
                    <Menu className="size-5" />
                  )}
                </button>
              </div>
              {menuOpen && (
                <div
                  id="hud-menu"
                  data-testid="hud-menu"
                  className="mt-1.5 max-h-[calc(100dvh-6rem)] space-y-2 overflow-y-auto border-t border-white/10 pt-2"
                >
                  <QuickActions
                    email={data.profile.email}
                    lowPower={lowPower}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {controls}
                  </div>
                </div>
              )}
            </header>
          ) : (
            <div className="relative flex items-start justify-between gap-3">
              <header className="pointer-events-auto w-[17rem] shrink-0 rounded-2xl border border-white/15 bg-zinc-950/80 p-3 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-amber-400/40 bg-amber-400/15 text-[13px] font-semibold tracking-tight text-amber-300">
                    {data.profile.monogram}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold leading-tight tracking-tight text-white">
                      {data.profile.name}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs leading-none text-emerald-300">
                      <span className="size-1.5 rounded-full bg-emerald-400" />
                      Available
                    </p>
                  </div>
                </div>
                <div className="mt-3 border-t border-white/10 pt-3">
                  <QuickActions
                    email={data.profile.email}
                    lowPower={lowPower}
                  />
                </div>
              </header>

              <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-white/15 bg-zinc-950/80 p-2 shadow-2xl backdrop-blur-xl">
                {controls}
                <nav className="hidden items-center gap-4 border-l border-white/10 pl-3 pr-1.5 text-xs font-medium text-zinc-300 xl:flex">
                  <a
                    href="/projects"
                    className="transition hover:text-amber-300"
                  >
                    Projects
                  </a>
                  <a href="/blog" className="transition hover:text-amber-300">
                    Blog
                  </a>
                  <a
                    href="/academics"
                    className="transition hover:text-amber-300"
                  >
                    Academics
                  </a>
                </nav>
              </div>
            </div>
          )}

          {/* ---- AUTOPILOT ---- */}
          {telemetry.autopilotActive && (
            <div
              data-testid="autopilot-banner"
              className={`pointer-events-auto relative z-30 mt-2 flex items-center gap-x-3 gap-y-1 border border-sky-400/45 bg-zinc-950/85 text-xs text-sky-200 shadow-xl ${
                compact
                  ? `justify-between rounded-2xl py-1 pl-3 pr-1 ${short ? 'w-[19rem] max-w-[46vw]' : 'w-full'}`
                  : 'mx-auto w-fit flex-wrap rounded-2xl px-4 py-2 backdrop-blur-xl md:mx-0 md:max-w-[calc(100vw-29rem)] lg:absolute lg:left-1/2 lg:top-[4.75rem] lg:mt-0 lg:max-w-none lg:-translate-x-1/2 lg:rounded-full'
              }`}
            >
              <Compass className="size-3.5 animate-spin text-sky-400" />
              <span>
                Heading to <strong>{telemetry.autopilotLabel}</strong>
                <span className="tabular-nums">
                  {' '}
                  · {telemetry.autopilotRemainingMeters} m
                </span>
              </span>
              <button
                type="button"
                data-testid="autopilot-snap-btn"
                onClick={() => engineRef.current?.snapAutopilot()}
                className="inline-flex items-center gap-1 rounded-full bg-sky-400/20 px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-400 hover:text-zinc-950 touch:min-h-11 touch:px-3.5 touch:text-xs"
              >
                <FastForward className="size-3" />
                <span className="whitespace-nowrap">Arrive now</span>
              </button>
            </div>
          )}

          {/* ---- DOCKED DISTRICT PORTFOLIO DRAWER ---- */}
          <DistrictDrawer
            data={data}
            districtId={activeDistrictId}
            open={drawerOpen}
            onToggleOpen={() => setDrawerOpen((o) => !o)}
            onSelectDistrict={handleSelectDistrict}
            onOpenEditorial={() => handleSwitchSurface('editorial')}
            compact={compact}
            short={short}
          />

          {/* ---- BOTTOM DOCK: MAP, THUMB CONTROLS, DISTRICT RAIL ---- */}
          <div className="mt-auto flex flex-col gap-2">
            {!compact && (
              <div className="pointer-events-auto w-fit">
                <CampusMinimap
                  telemetry={telemetry}
                  onSelectDistrict={handleSelectDistrict}
                  onPilotToPoint={(x, z) =>
                    engineRef.current?.pilotToPoint(x, z)
                  }
                />
              </div>
            )}
            {touch && !menuOpen && !(compact && drawerOpen) && (
              <div
                className={
                  short
                    ? 'mb-0.5'
                    : !compact && drawerOpen
                      ? 'px-1 md:mr-[26.5rem] xl:mr-[29rem]'
                      : 'px-1'
                }
              >
                <MobileTouchStick
                  ascendLabel={avatar === 'drone' ? 'Climb' : 'Jump'}
                  onInput={(f, r, b, up) =>
                    engineRef.current?.setVirtualInput(f, r, b, up)
                  }
                />
              </div>
            )}
            <div className={short ? 'flex items-center gap-2' : 'contents'}>
              {compact && !drawerOpen && (
                <button
                  type="button"
                  data-testid="drawer-expand-btn"
                  onClick={() => setDrawerOpen(true)}
                  className={`pointer-events-auto flex min-h-11 items-center gap-2.5 rounded-2xl border border-white/20 bg-zinc-950/90 px-4 text-sm font-medium text-zinc-100 shadow-2xl ${
                    short ? 'max-w-[38vw] shrink-0' : 'w-full'
                  }`}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{
                      backgroundColor: DISTRICT_BY_ID[activeDistrictId].accent,
                    }}
                  />
                  <span className="min-w-0 flex-1 truncate text-left">
                    {DISTRICT_BY_ID[activeDistrictId].name}
                  </span>
                  <ChevronUp className="size-4 shrink-0 text-zinc-400" />
                </button>
              )}

              <div
                className={`pointer-events-auto flex min-w-0 flex-col gap-1.5 rounded-2xl border border-white/20 bg-zinc-950/90 shadow-2xl sm:flex-row sm:items-center sm:justify-between ${
                  compact ? 'p-1' : 'px-3.5 py-2 backdrop-blur-xl'
                } ${short && drawerOpen ? 'mr-[min(24rem,52vw)]' : ''}`}
              >
                {/* 6-District Autopilot Buttons */}
                <div
                  className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0"
                  role="navigation"
                  aria-label="Campus Districts"
                >
                  {DISTRICTS.map((d) => {
                    const isActive = activeDistrictId === d.id
                    return (
                      <button
                        key={d.id}
                        type="button"
                        data-testid={`district-nav-${d.id}`}
                        aria-current={isActive ? 'location' : undefined}
                        onClick={() => handleSelectDistrict(d.id)}
                        className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs transition touch:min-h-11 touch:px-3.5 sm:px-3 ${
                          isActive
                            ? 'bg-white font-semibold text-zinc-950 shadow'
                            : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span
                          className={`font-mono text-[10px] ${
                            isActive ? 'text-zinc-700' : 'text-amber-300'
                          }`}
                        >
                          {d.num}
                        </span>
                        <span>{d.shortLabel}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Subtle Controls Hint */}
                <div className="hidden items-center gap-2 pl-2 font-mono text-[10px] text-zinc-400 lg:flex">
                  <span className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-zinc-200">
                    WASD / Arrows
                  </span>
                  <span>Drive</span>
                  <span className="text-zinc-600">·</span>
                  <span>Drag Orbit</span>
                  <span className="text-zinc-600">·</span>
                  <span>Click Ground / District to Autopilot</span>
                  <span className="text-zinc-600">·</span>
                  <a href="/credits" className="hover:text-zinc-100">
                    Credits
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {gpuLost && surface === 'world' && (
        <div
          role="alertdialog"
          aria-labelledby="gpu-lost-title"
          data-testid="gpu-lost"
          className="fixed inset-0 z-50 grid place-items-center bg-[#0a0d14]/95 p-6"
        >
          <div className="max-w-sm space-y-4 text-center">
            <p id="gpu-lost-title" className="text-lg font-semibold text-white">
              3D stopped
            </p>
            <p className="text-sm leading-relaxed text-zinc-300">
              Your device ran short of graphics memory. Everything here is also
              on the static site.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <a
                href={STATIC_HOME}
                className="inline-flex min-h-11 items-center rounded-xl bg-amber-400 px-5 text-sm font-semibold text-zinc-950"
              >
                Open static site
              </a>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex min-h-11 items-center rounded-xl border border-white/20 px-5 text-sm font-semibold text-zinc-100"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      {surface === 'world' && webglSupported && (
        <LoadingScreen
          name={data.profile.name}
          headline={`${data.profile.headline} ${data.profile.headlineAccent}.`}
          ratio={progress.ratio}
          label={progress.label}
          done={worldReady}
        />
      )}
    </div>
  )
}
