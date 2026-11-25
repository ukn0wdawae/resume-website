import React, { useRef, useState } from 'react'
import { ChevronsUp, Zap } from 'lucide-react'

interface MobileTouchStickProps {
  /** Walkers jump; drones climb */
  ascendLabel: string
  onInput: (
    forward: number,
    right: number,
    boost: boolean,
    ascend: boolean,
  ) => void
}

const MAX_R = 34
const IDLE = { x: 0, y: 0, boost: false, ascend: false }

/** Thumb controls: steer on the left, boost and climb on the right. */
export const MobileTouchStick: React.FC<MobileTouchStickProps> = ({
  ascendLabel,
  onInput,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null)
  const pointer = useRef<number | null>(null)
  const input = useRef(IDLE)
  const [view, setView] = useState(IDLE)

  const send = (patch: Partial<typeof IDLE>) => {
    input.current = { ...input.current, ...patch }
    const i = input.current
    setView(i)
    onInput(-i.y / MAX_R, i.x / MAX_R, i.boost, i.ascend)
  }

  const steer = (clientX: number, clientY: number) => {
    const r = padRef.current?.getBoundingClientRect()
    if (!r) return
    const dx = clientX - (r.left + r.width / 2)
    const dy = clientY - (r.top + r.height / 2)
    const k = Math.min(1, MAX_R / Math.max(Math.hypot(dx, dy), 1e-3))
    send({ x: dx * k, y: dy * k })
  }

  const release = () => {
    pointer.current = null
    send({ x: 0, y: 0 })
  }

  const hold = (key: 'boost' | 'ascend') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      send({ [key]: true })
    },
    onPointerUp: () => send({ [key]: false }),
    onPointerCancel: () => send({ [key]: false }),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    style: { touchAction: 'none' as const },
  })

  const round = (on: boolean) =>
    `grid size-14 place-items-center rounded-full border transition-colors ${
      on
        ? 'border-amber-400 bg-amber-400 text-zinc-950'
        : 'border-white/20 bg-zinc-950/75 text-zinc-100'
    }`

  return (
    <div
      className="flex w-full select-none items-end justify-between"
      data-testid="mobile-touch-controls"
    >
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          pointer.current = e.pointerId
          steer(e.clientX, e.clientY)
        }}
        onPointerMove={(e) => {
          if (pointer.current === e.pointerId) steer(e.clientX, e.clientY)
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        style={{ touchAction: 'none' }}
        className="pointer-events-auto grid size-24 place-items-center rounded-full border border-white/20 bg-zinc-950/65 shadow-lg"
        role="application"
        aria-label="Steering stick"
        data-testid="touch-stick"
      >
        <div
          style={{ transform: `translate(${view.x}px, ${view.y}px)` }}
          className="size-10 rounded-full border border-amber-300/70 bg-amber-400/35"
        />
      </div>

      <div className="pointer-events-auto flex items-end gap-3">
        <button
          type="button"
          aria-label={ascendLabel}
          data-testid="touch-ascend"
          className={round(view.ascend)}
          {...hold('ascend')}
        >
          <ChevronsUp className="size-5" />
        </button>
        <button
          type="button"
          aria-label="Boost"
          data-testid="touch-boost"
          className={round(view.boost)}
          {...hold('boost')}
        >
          <Zap className="size-5" />
        </button>
      </div>
    </div>
  )
}
