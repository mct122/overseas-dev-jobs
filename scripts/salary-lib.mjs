// Pure helpers for build-salary-benchmarks.mjs (unit tested).

/** NOC 2021 codes for software and IT roles. */
export const TECH_NOCS = {
  '20012': 'Computer and information systems managers',
  '21211': 'Data scientists',
  '21220': 'Cybersecurity specialists',
  '21221': 'Business systems specialists',
  '21222': 'Information systems specialists',
  '21223': 'Database analysts and data administrators',
  '21230': 'Computer systems developers and programmers',
  '21231': 'Software engineers and designers',
  '21232': 'Software developers and programmers',
  '21233': 'Web designers',
  '21234': 'Web developers and programmers',
  '22220': 'Computer network and web technicians',
  '22222': 'Information systems testing technicians',
}

const HOURS_PER_YEAR = 2080

/** Midpoint of a posting's range, as annual CAD; null when unusable. */
export function toAnnual(min, max, per) {
  const lo = Number.isFinite(min) && min > 0 ? min : null
  const hi = Number.isFinite(max) && max > 0 ? max : lo
  if (lo === null) return null
  const mid = (lo + hi) / 2
  let annual
  if (per === 'Year') annual = mid
  else if (per === 'Hour') annual = mid * HOURS_PER_YEAR
  else if (per === 'Month') annual = mid * 12
  else if (per === 'Week') annual = mid * 52
  else return null
  // Drop obvious data-entry errors.
  return annual >= 20000 && annual <= 400000 ? Math.round(annual) : null
}

export function percentile(sorted, p) {
  if (sorted.length === 0) return null
  const idx = (sorted.length - 1) * p
  const lo = Math.floor(idx)
  const hi = Math.ceil(idx)
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo))
}

export function summarise(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return {
    count: sorted.length,
    p25: percentile(sorted, 0.25),
    median: percentile(sorted, 0.5),
    p75: percentile(sorted, 0.75),
  }
}
