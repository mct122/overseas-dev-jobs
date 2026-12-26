import worldPay from '@/data/world-pay.json'
import worldJobs from '@/data/world-jobs.json'
import demoJobs from '@/data/demo-jobs.json'
import type { Job } from '@/lib/types'

/** How often a published pay figure is paid. */
export type PayPeriod = 'hour' | 'week' | 'month' | 'year'

/** One tech hub with its official pay reference for software developers. */
export type WorldCity = {
  id: string
  name: string
  nameJa: string
  country: string
  countryJa: string
  lat: number
  lon: number
  currency: string
  period: PayPeriod
  low: number | null
  median: number
  high: number | null
  /** Whether `median` is a median or a mean (some sources only publish the mean). */
  stat: 'median' | 'mean'
  /** Which percentiles `low` and `high` are, when published. */
  range: 'p10-p90' | 'p25-p75' | null
  occupation: string
  source: string
  sourceUrl: string
  reference: string
  licence: string
  note?: string
  /** Japanese versions of the source notes, shown when the page is in Japanese. */
  occupationJa?: string
  sourceJa?: string
  referenceJa?: string
  licenceJa?: string
  noteJa?: string
}

type NoteField = 'occupation' | 'source' | 'reference' | 'licence' | 'note'

/** A source note in the page language; falls back to English when no Japanese text is stored. */
export function cityNote(city: WorldCity, field: NoteField, lang: 'en' | 'ja'): string | undefined {
  if (lang === 'ja') {
    const ja = city[`${field}Ja` as const]
    if (ja) return ja
  }
  return city[field]
}

/** A sample job's company name for the page language: the stored "(fictional)" marker reads "（架空）" in Japanese. */
export function companyLabel(company: string, lang: 'en' | 'ja'): string {
  return lang === 'ja' ? company.replace(/\s*\(fictional\)$/i, '（架空）') : company
}

/** A job title split before its bracketed tech stack ("Backend Engineer (Python / AWS)"), so the stack can wrap as one piece. */
export function titleParts(title: string): [string, string] {
  const m = title.match(/^(.*?)\s*([（(][^（()）]*[）)])$/)
  return m && m[1] ? [m[1], m[2]] : [title, '']
}

export type WorldPay = {
  currency: string
  fx: { date: string; source: string; sourceUrl: string; toCAD: Record<string, number> }
  cities: WorldCity[]
}

export const WORLD_PAY = worldPay as WorldPay

/** Hours, weeks or months in a year, used to turn a published figure into annual pay. */
export const PER_YEAR: Record<PayPeriod, number> = { hour: 2080, week: 52, month: 12, year: 1 }

/** Annual pay in the city's own currency, rounded to the unit. */
export function annualPay(city: Pick<WorldCity, 'period' | 'low' | 'median' | 'high'>) {
  const k = PER_YEAR[city.period]
  const y = (v: number | null) => (v === null ? null : Math.round(v * k))
  return { low: y(city.low), median: y(city.median)!, high: y(city.high) }
}

/** Annual pay converted to the common currency (CAD) at the stated rate, rounded to the hundred. */
export function annualPayCommon(city: Pick<WorldCity, 'period' | 'low' | 'median' | 'high' | 'currency'>, fx = WORLD_PAY.fx.toCAD) {
  const rate = fx[city.currency]
  if (rate === undefined) throw new Error(`No exchange rate for ${city.currency}`)
  const a = annualPay(city)
  const c = (v: number | null) => (v === null ? null : Math.round((v * rate) / 100) * 100)
  return { low: c(a.low), median: c(a.median)!, high: c(a.high) }
}

/**
 * Which range sentence the pay panel shows, as a dictionary key and the yearly
 * amounts it needs, or null. With both ends published it names the range; with
 * only the lower end (Germany: the upper quartile sits above the social
 * insurance ceiling) it names that end by the range's own percentile, so a
 * 25th percentile is never called "the lowest tenth".
 */
export function payRangeText(
  city: Pick<WorldCity, 'range'>,
  year: { low: number | null; high: number | null },
): { key: `world.range.${'p10-p90' | 'p25-p75'}` | `world.rangeLow.${'p10-p90' | 'p25-p75'}`; low: number; high: number | null } | null {
  if (!city.range || year.low === null) return null
  if (year.high !== null) return { key: `world.range.${city.range}`, low: year.low, high: year.high }
  return { key: `world.rangeLow.${city.range}`, low: year.low, high: null }
}

/** Cities sorted by annual median pay in the common currency, highest first. */
export function citiesByPay(cities = WORLD_PAY.cities) {
  return [...cities].sort((a, b) => annualPayCommon(b).median - annualPayCommon(a).median)
}


/** Map units per degree (same as scripts/build-world-map.py). */
export const WORLD_SCALE = 0.3

/** Equirectangular position of a place on the world map (north is -z). */
export function worldPosition(lat: number, lon: number) {
  return { x: lon * WORLD_SCALE, z: -lat * WORLD_SCALE }
}

/** Pillar height for a city: its annual median in CAD, from 1.5 (lowest) to 12 (highest) units. */
export function payHeight(medianCad: number, minCad: number, maxCad: number) {
  if (maxCad <= minCad) return 12
  return 1.5 + ((medianCad - minCad) / (maxCad - minCad)) * 10.5
}

/** A sample job and the city it is in. */
/** A fictional sample job in a hub; `titleJa` is the title shown on the Japanese page (scoring reads `title`). */
export type WorldJob = Job & { city: string; titleJa?: string }

/** Fictional sample jobs in each hub; Vancouver uses the list's demo jobs in the Vancouver area. */
export function worldJobsFor(cityId: string): WorldJob[] {
  if (cityId === 'vancouver') {
    return (demoJobs as Job[]).filter((j) => !j.remote && /vancouver|burnaby|richmond|surrey|, bc/i.test(j.location)).map((j) => ({ ...j, city: 'vancouver' }))
  }
  return (worldJobs as WorldJob[]).filter((j) => j.city === cityId)
}

/** Where the camera looks first: the middle of the hubs' bounding box. */
export function worldCentre(cities = WORLD_PAY.cities) {
  const xs = cities.map((c) => worldPosition(c.lat, c.lon).x)
  const zs = cities.map((c) => worldPosition(c.lat, c.lon).z)
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 }
}
