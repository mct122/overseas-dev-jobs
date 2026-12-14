import { scoreBand } from '@/lib/match'

/** Circular match score. Cobalt for strong matches, slate and stone below. */
export function ScoreRing({ score, size = 56, label }: { score: number; size?: number; label?: string }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  const band = scoreBand(score)
  const color = band === 'high' ? '#1f4bff' : band === 'mid' ? '#3f4a63' : '#6b655c'
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${score}% ${label ?? ''}`.trim()} data-testid="score">
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e4dfd5" strokeWidth="4" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold" style={{ color }}>
        {score}
      </span>
    </div>
  )
}
