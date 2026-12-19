'use client'
import { m } from 'motion/react'
import { useStill } from './motion-provider'
import { scoreBand } from '@/lib/match'
import type { CSSProperties } from 'react'
import { MOTION, ringOffset, tween } from '@/lib/motion'

/** Circular match score; `label` is the full accessible name ("Match score 92 out of 100"). Cobalt for strong matches, navy and slate below. The ring fills up to the score; on the first view of the list it also counts up (CSS only). */
export function ScoreRing({ score, size = 56, label }: { score: number; size?: number; label?: string }) {
  const reduced = useStill()
  const r = (size - 7) / 2
  const c = 2 * Math.PI * r
  const band = scoreBand(score)
  const color = band === 'high' ? '#1f4bff' : band === 'mid' ? '#3c4466' : '#5a6285'
  const offset = ringOffset(score, c)
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label ?? String(score)} data-testid="score">
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e3e8fb" strokeWidth="5" />
        <m.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduced ? false : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={tween(MOTION.ringMs, reduced)}
          data-ring-offset={offset.toFixed(2)}
          className="odj-ring"
          style={{ '--ring-c': c } as CSSProperties}
        />
      </svg>
      {/* On the first view CSS counts --odj-n up to the score in ::after while the digits wait (see .odj-intro). */}
      <span
        className="odj-score absolute inset-0 flex items-center justify-center text-base font-extrabold tabular-nums"
        style={{ color, '--odj-n': score } as CSSProperties}
      >
        <span className="odj-digits">{score}</span>
      </span>
    </div>
  )
}
