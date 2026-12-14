'use client'
import { m } from 'motion/react'
import { useStill } from './motion-provider'
import { scoreBand } from '@/lib/match'
import { MOTION, ringOffset, tween } from '@/lib/motion'

/** Circular match score; `label` is the full accessible name ("Match score 92 out of 100"). Cobalt for strong matches, slate and stone below. The ring fills up to the score. */
export function ScoreRing({ score, size = 56, label }: { score: number; size?: number; label?: string }) {
  const reduced = useStill()
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  const band = scoreBand(score)
  const color = band === 'high' ? '#1f4bff' : band === 'mid' ? '#3f4a63' : '#6b655c'
  const offset = ringOffset(score, c)
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label ?? String(score)} data-testid="score">
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e4dfd5" strokeWidth="4" />
        <m.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduced ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={tween(MOTION.ringMs, reduced)}
          data-ring-offset={offset.toFixed(2)}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold" style={{ color }}>
        {score}
      </span>
    </div>
  )
}
