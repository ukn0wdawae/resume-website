import React from 'react'
import type { DistrictId } from '@/lib/world-types'
import { DISTRICTS } from '@/world/constants'
import { CANAL_ZONE, INFILL, ROUNDABOUTS, SITES, STREET } from '@/world/layout'
import type { WorldTelemetrySnapshot } from '@/world/engine'

interface CampusMinimapProps {
  telemetry: WorldTelemetrySnapshot
  onSelectDistrict: (id: DistrictId) => void
  onPilotToPoint: (x: number, z: number) => void
}

/** Drawing units. The street is 300 m long and 70 m wide, so the strip is tall and narrow. */
const W = 104
const H = 344
const VIEW = { x0: -40, x1: 40, z0: -240, z1: 72 }
const KX = W / (VIEW.x1 - VIEW.x0)
const KZ = H / (VIEW.z1 - VIEW.z0)
const mx = (x: number) =>
  (Math.max(VIEW.x0, Math.min(VIEW.x1, x)) - VIEW.x0) * KX
const mz = (z: number) =>
  (Math.max(VIEW.z0, Math.min(VIEW.z1, z)) - VIEW.z0) * KZ

/** A strip map of the street, north at the top. */
export const CampusMinimap: React.FC<CampusMinimapProps> = ({
  telemetry,
  onSelectDistrict,
  onPilotToPoint,
}) => {
  const ax = mx(telemetry.x)
  const az = mz(telemetry.z)
  const headingDeg = (telemetry.heading * 180) / Math.PI

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onPilotToPoint(
      VIEW.x0 +
        ((e.clientX - r.left) / Math.max(r.width, 1)) * (VIEW.x1 - VIEW.x0),
      VIEW.z0 +
        ((e.clientY - r.top) / Math.max(r.height, 1)) * (VIEW.z1 - VIEW.z0),
    )
  }

  return (
    <div
      data-testid="campus-minimap"
      className="rounded-2xl border border-white/15 bg-zinc-950/80 p-2 shadow-2xl backdrop-blur-xl"
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Map of the street"
        onClick={handleMapClick}
        className="block h-[min(44vh,344px)] w-auto cursor-crosshair rounded-xl bg-[#0c1410]"
        style={{ aspectRatio: `${W} / ${H}` }}
      >
        {/* Canal */}
        <rect
          x={0}
          y={mz(CANAL_ZONE.minZ)}
          width={W}
          height={(CANAL_ZONE.maxZ - CANAL_ZONE.minZ) * KZ}
          fill="#1d4d6b"
        />
        {/* Pavements, then the road and its roundabouts */}
        <rect
          x={mx(-STREET.buildingLine)}
          y={mz(-222)}
          width={STREET.buildingLine * 2 * KX}
          height={(56 + 222) * KZ}
          rx={5}
          fill="#3b3a36"
        />
        <rect
          x={mx(-STREET.half)}
          y={mz(-188)}
          width={STREET.half * 2 * KX}
          height={(16 + 188) * KZ}
          fill="#171a20"
        />
        {Object.values(ROUNDABOUTS).map((r) => (
          <g key={r.z}>
            <ellipse
              cx={mx(r.x)}
              cy={mz(r.z)}
              rx={r.outer * KX}
              ry={r.outer * KZ}
              fill="#171a20"
            />
            <ellipse
              cx={mx(r.x)}
              cy={mz(r.z)}
              rx={r.island * KX}
              ry={r.island * KZ}
              fill="#2f4a2c"
            />
          </g>
        ))}
        <line
          x1={mx(0)}
          x2={mx(0)}
          y1={mz(-172)}
          y2={mz(0)}
          stroke="#d9d6cc"
          strokeOpacity={0.55}
          strokeWidth={0.8}
          strokeDasharray="4 5"
        />
        {INFILL.map((b) => (
          <rect
            key={b.id}
            x={
              b.side > 0
                ? mx(STREET.buildingLine)
                : mx(-STREET.buildingLine - b.d)
            }
            y={mz(b.z - b.w / 2)}
            width={b.d * KX}
            height={b.w * KZ}
            rx={1.2}
            fill="#4b4038"
          />
        ))}
        {Object.values(SITES).map((s) => {
          const turned = Math.abs(Math.sin(s.yaw)) > 0.5
          const w = (turned ? s.bd : s.bw) * KX
          const h = (turned ? s.bw : s.bd) * KZ
          const cx = s.round
            ? s.x
            : s.x + (turned ? Math.sign(s.x) * (s.bd / 2) : 0)
          const cz =
            s.round || turned ? s.z : s.z - Math.cos(s.yaw) * (s.bd / 2)
          return (
            <rect
              key={s.id}
              x={mx(cx) - w / 2}
              y={mz(cz) - h / 2}
              width={w}
              height={h}
              rx={s.round ? w / 2 : 1.6}
              fill="#8a7a63"
            />
          )
        })}

        {DISTRICTS.map((d) => {
          const on = telemetry.activeDistrictId === d.id
          const x = mx(d.padPos[0])
          const y = mz(d.padPos[2])
          const left = d.padPos[0] < 0
          return (
            <g
              key={d.id}
              role="button"
              aria-label={`Go to ${d.name}`}
              data-testid={`minimap-${d.id}`}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation()
                onSelectDistrict(d.id)
              }}
            >
              <rect
                x={left ? 0 : x - 11}
                y={y - 12}
                width={left ? x + 11 : W - x + 11}
                height={24}
                fill="transparent"
                pointerEvents="all"
              />
              {on && (
                <circle
                  cx={x}
                  cy={y}
                  r={7.5}
                  fill={d.accent}
                  fillOpacity={0.25}
                />
              )}
              <circle
                cx={x}
                cy={y}
                r={4}
                fill={d.accent}
                stroke="#0c0f14"
                strokeWidth={1}
              />
              <text
                x={left ? 5 : W - 5}
                y={y + 3.4}
                textAnchor={left ? 'start' : 'end'}
                fontSize={9.5}
                fontWeight={600}
                fill={on ? '#ffffff' : '#e2e5ea'}
                stroke="#0c0f14"
                strokeWidth={2.6}
                strokeLinejoin="round"
                paintOrder="stroke"
              >
                {d.num}
              </text>
            </g>
          )
        })}

        <g transform={`translate(${ax} ${az}) rotate(${headingDeg})`}>
          <path
            d="M0 -7 L4.8 5 L0 2.4 L-4.8 5 Z"
            fill="#38bdf8"
            stroke="#ffffff"
            strokeWidth={1.1}
            strokeLinejoin="round"
          />
        </g>
      </svg>
    </div>
  )
}
