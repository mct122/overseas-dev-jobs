import data from '@/data/salary-benchmarks.json'

// Salary benchmarks from Job Bank open data (Open Government Licence - Canada),
// built by scripts/build-salary-benchmarks.mjs.

export type Benchmark = (typeof data.benchmarks)[number]

export const SALARY_SOURCE = {
  period: data.period,
  url: data.sourceUrl,
  licence: data.licence,
  licenceUrl: data.licenceUrl,
}

/** NOC 2021 occupation a job title most likely belongs to. */
export function nocForTitle(title: string): string {
  const t = title.toLowerCase()
  if (/\b(manager|head of|director)\b/.test(t) && !/product/.test(t)) return '20012'
  if (/data scien|machine learning|\bml\b/.test(t)) return '21211'
  if (/security|cyber/.test(t)) return '21220'
  if (/business (systems )?analyst|business systems/.test(t)) return '21221'
  if (/devops|sre|site reliability|cloud|infrastructure|systems (administrator|analyst)/.test(t)) return '21222'
  if (/database|dba|data engineer/.test(t)) return '21223'
  if (/web designer|ui designer|ux/.test(t)) return '21233'
  if (/web developer|frontend|front-end|front end/.test(t)) return '21234'
  if (/software engineer|engineer/.test(t)) return '21231'
  return '21232'
}

/**
 * Benchmark for a title: the BC row for the same NOC 2021 occupation, even when
 * it is built from few ads (then it is labelled "reference only", see
 * benchmarkReliable). Only when BC has no row at all is the Canada-wide row
 * used, and the UI says so. Job Bank postings carry no seniority field, so the
 * range cannot be split by level.
 */
export function benchmarkFor(title: string): Benchmark | null {
  const noc = nocForTitle(title)
  return (
    data.benchmarks.find((b) => b.scope === 'British Columbia' && b.noc === noc) ??
    data.benchmarks.find((b) => b.scope === 'Canada' && b.noc === noc) ??
    null
  )
}

/** Where a posted salary sits against the benchmark. */
export function compareSalary(
  job: { salaryMin: number | null; salaryMax: number | null },
  bench: Benchmark | null,
): 'above' | 'within' | 'below' | null {
  if (!bench || (job.salaryMin === null && job.salaryMax === null)) return null
  const mid = ((job.salaryMin ?? job.salaryMax!) + (job.salaryMax ?? job.salaryMin!)) / 2
  if (mid > bench.p75) return 'above'
  if (mid < bench.p25) return 'below'
  return 'within'
}

/**
 * Fewer ads than this and the range is labelled "reference only" and is not
 * used for the pay part of the match score. With 30 ads the 25th and 75th
 * percentiles each rest on 7 or more postings.
 */
export const RELIABLE_COUNT = 30

export function benchmarkReliable(bench: Pick<Benchmark, 'count'>): boolean {
  return bench.count >= RELIABLE_COUNT
}

/** How the benchmark should be labelled: BC and reliable, BC from few ads, or Canada-wide because BC has none. */
export function benchmarkQuality(bench: Pick<Benchmark, 'count' | 'scope'>): 'reliable' | 'reference' | 'national' {
  if (bench.scope !== 'British Columbia') return 'national'
  return benchmarkReliable(bench) ? 'reliable' : 'reference'
}
