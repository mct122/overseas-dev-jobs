import { scoreBand } from '@/lib/match'

/** Circular match score. Lime for strong matches, grey otherwise. */
export function ScoreRing({ score, size = 56, label }: { score: number; size?: number; label?: string }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  const band = scoreBand(score)
  const color = band === 'high' ? '#c6ff00' : band === 'mid' ? '#e8f5b0' : '#6b6b6b'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${score}% ${label ?? ''}`.trim()} data-testid="score">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#262626" strokeWidth="4" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold" style={{ color }}>
        {score}
      </span>
    </div>
  )
}
