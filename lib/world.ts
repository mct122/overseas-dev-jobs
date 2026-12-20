import worldPay from '@/data/world-pay.json'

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

/** Cities sorted by annual median pay in the common currency, highest first. */
export function citiesByPay(cities = WORLD_PAY.cities) {
  return [...cities].sort((a, b) => annualPayCommon(b).median - annualPayCommon(a).median)
}
