'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ScoreRing } from '../score-ring'
import type { WorldPillar, WorldScene } from './world-scene'
import { useLang } from '@/lib/i18n'
import type { DictKey, Lang } from '@/lib/i18n-core'
import { scoreJob } from '@/lib/match'
import { useActiveProfile } from '@/lib/store'
import { annualPay, annualPayCommon, citiesByPay, cityNote, companyLabel, titleParts, payHeight, payRangeText, WORLD_PAY, worldJobsFor, type WorldCity } from '@/lib/world'
import { CITY_MOTION_KEY } from './city-view'

const MOTION_EVENT = 'odj:city-motion'
function subscribeQuery(query: string) {
  return (cb: () => void) => {
    const mq = window.matchMedia(query)
    mq.addEventListener('change', cb)
    return () => mq.removeEventListener('change', cb)
  }
}
const REDUCED = '(prefers-reduced-motion: reduce)'
const SMALL = '(max-width: 640px)'
const subscribeReduced = subscribeQuery(REDUCED)
const subscribeSmall = subscribeQuery(SMALL)
const subscribeMotion = (cb: () => void) => {
  window.addEventListener('storage', cb)
  window.addEventListener(MOTION_EVENT, cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener(MOTION_EVENT, cb)
  }
}
const readMotionOff = () => window.localStorage.getItem(CITY_MOTION_KEY) === 'off'

const locale = (lang: Lang) => (lang === 'ja' ? 'ja-JP' : 'en-CA')

/** Money in a currency, whole units: "¥5,924,000", "US$186,640". */
export function money(n: number, currency: string, lang: Lang) {
  return new Intl.NumberFormat(locale(lang), { style: 'currency', currency, maximumFractionDigits: currency === 'JPY' ? 0 : n < 1000 ? 2 : 0 }).format(n)
}

/** Short CAD figure for a pillar tag: "CA$269k". */
export function shortCad(n: number) {
  return `CA$${Math.round(n / 1000)}k`
}

const PERIOD_KEYS = { hour: 'world.local.hour', week: 'world.local.week', month: 'world.local.month', year: 'world.local.year' } as const

/**
 * The world job city: software developer pay in each tech hub (official
 * statistics, see data/world-pay.json) as pillars on a world map, with
 * fictional sample jobs per city scored for the active profile. The scene is
 * decoration; the same cities are buttons in the list beside it.
 */
export function WorldView() {
  const { t, lang } = useLang()
  const { profile, loaded: profileLoaded } = useActiveProfile()
  const [picked, setPicked] = useState<string | null>(null)
  const [sceneFailed, setSceneFailed] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<WorldScene | null>(null)

  const osReduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false)
  const small = useSyncExternalStore(subscribeSmall, () => window.matchMedia(SMALL).matches, () => false)
  const motionOff = useSyncExternalStore(subscribeMotion, readMotionOff, () => false)
  const still = osReduced || motionOff

  const cities = useMemo(() => citiesByPay(), [])
  const name = (c: WorldCity) => (lang === 'ja' ? c.nameJa : c.name)
  const country = (c: WorldCity) => (lang === 'ja' ? c.countryJa : c.country)

  const pillars: WorldPillar[] = useMemo(() => {
    const medians = cities.map((c) => annualPayCommon(c).median)
    const min = Math.min(...medians)
    const max = Math.max(...medians)
    return cities.map((c) => {
      const cad = annualPayCommon(c).median
      return {
        id: c.id,
        name: lang === 'ja' ? c.nameJa : c.name,
        lat: c.lat,
        lon: c.lon,
        height: payHeight(cad, min, max),
        level: max > min ? (cad - min) / (max - min) : 1,
        pay: shortCad(cad),
        jobs: worldJobsFor(c.id).length,
      }
    })
  }, [cities, lang])

  const current = cities.find((c) => c.id === picked) ?? null
  const jobs = useMemo(() => {
    if (!current || !profileLoaded) return []
    return worldJobsFor(current.id)
      .map((job) => ({ job, match: scoreJob(job, profile) }))
      .sort((a, b) => b.match.score - a.match.score)
  }, [current, profile, profileLoaded])

  const stillRef = useRef(still)
  const pickedRef = useRef(picked)
  useEffect(() => {
    stillRef.current = still
    pickedRef.current = picked
  })
  useEffect(() => {
    const el = stage.current
    if (!el) return
    let alive = true
    let scene: WorldScene | null = null
    import('./world-scene')
      .then((mod) => {
        if (!alive) return
        if (!mod.webglAvailable()) {
          setSceneFailed(true)
          return
        }
        scene = new mod.WorldScene(el, pillars, {
          small,
          still: stillRef.current,
          onPick: (id) => id && setPicked(id),
        })
        scene.setSelected(pickedRef.current)
        sceneRef.current = scene
      })
      .catch(() => alive && setSceneFailed(true))
    return () => {
      alive = false
      scene?.dispose()
      sceneRef.current = null
    }
  }, [pillars, small])

  useEffect(() => sceneRef.current?.setSelected(picked), [picked])
  useEffect(() => sceneRef.current?.setStill(still), [still])

  function cameraAction(key: 'in' | 'out' | 'reset') {
    const scene = sceneRef.current
    if (key === 'reset') {
      setPicked(null)
      scene?.resetView()
    } else scene?.zoomBy(key === 'in' ? 0.8 : 1.25)
  }

  function toggleMotion() {
    window.localStorage.setItem(CITY_MOTION_KEY, motionOff ? 'on' : 'off')
    window.dispatchEvent(new Event(MOTION_EVENT))
  }

  const link = 'font-semibold text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent'

  return (
    <div className="px-6 pb-24 pt-6 md:px-10" data-testid="world">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-3xl font-extrabold md:text-4xl">{t('world.title')}</h1>
        <Link href="/city" className={link} data-testid="world-to-city">
          {t('world.toCity')}
        </Link>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-soft">{t('world.lead')}</p>

      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0">
          <div
            ref={stage}
            className="relative h-[52vh] min-h-[320px] overflow-hidden rounded-card bg-[#070d1a] shadow-card md:aspect-[5/4] md:h-auto md:max-h-[560px] md:min-h-[440px] md:w-full"
            data-testid="world-stage"
            data-still={still ? 'true' : 'false'}
            data-pillars={pillars.length}
          >
            {!sceneFailed ? (
              <>
                <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5" data-testid="world-controls">
                  {[
                    { key: 'in' as const, label: t('city.zoomIn'), icon: '+' },
                    { key: 'out' as const, label: t('city.zoomOut'), icon: '−' },
                    { key: 'reset' as const, label: t('city.resetView'), icon: '⟲' },
                  ].map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => cameraAction(b.key)}
                      aria-label={b.label}
                      title={b.label}
                      className="grid h-9 w-9 place-items-center rounded-full bg-[rgba(7,13,26,.78)] text-lg font-bold leading-none text-[#dbe5ff] shadow-card ring-1 ring-white/15 hover:bg-[rgba(30,50,90,.9)]"
                      data-testid={`world-${b.key === 'reset' ? 'reset-view' : `zoom-${b.key}`}`}
                    >
                      <span aria-hidden="true">{b.icon}</span>
                    </button>
                  ))}
                </div>
                <p className="pointer-events-none absolute left-3 top-3 z-10 rounded-full bg-[rgba(7,13,26,.72)] px-2.5 py-1 text-[11.5px] text-[#c9d6f5]" data-testid="world-hint">
                  <span className="pointer-coarse:hidden">{t('world.controlsHint')}</span>
                  <span className="hidden pointer-coarse:inline">{t('world.controlsHintTouch')}</span>
                </p>
                <p className="absolute bottom-2 right-3 z-10 text-[10.5px] text-[#9fb0d6]" data-testid="world-credit">
                  <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">
                    {t('world.mapCredit')}
                  </a>
                </p>
              </>
            ) : (
              <div className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-[#c9d6f5]" data-testid="world-fallback">
                <p>{t('world.noWebgl')}</p>
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-fg">
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5" data-testid="world-legend" aria-label={t('world.legendTitle')}>
              <li className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="whitespace-nowrap">{t('world.legend')}</span>
                <span className="flex items-center gap-2">
                  <span aria-hidden="true" className="h-2.5 w-28 rounded-full bg-[linear-gradient(90deg,#1d3a8a,#2f6fed,#22d3ee,#a3e635)]" />
                  <span className="whitespace-nowrap text-soft">{t('world.legendRange')}</span>
                </span>
              </li>
            </ul>
            <button
              type="button"
              role="switch"
              aria-checked={!still}
              disabled={osReduced}
              onClick={toggleMotion}
              className="inline-flex items-center gap-2 rounded-full bg-panel px-3 py-1.5 font-semibold text-fg shadow-card disabled:opacity-60"
              data-testid="world-motion"
            >
              <span aria-hidden="true" className={`h-4 w-7 rounded-full p-0.5 transition-colors ${still ? 'bg-line-strong/50' : 'bg-accent'}`}>
                <span className={`block h-3 w-3 rounded-full bg-white transition-transform ${still ? '' : 'translate-x-3'}`} />
              </span>
              {t('city.motion')}
            </button>
          </div>
          {osReduced ? <p className="mt-1 text-[12.5px] text-dim">{t('city.motionOs')}</p> : null}
          <p className="mt-2 text-[12.5px] text-dim">{t('world.fxNote', { date: WORLD_PAY.fx.date })}</p>
        </div>

        <aside className="min-w-0 space-y-4" aria-label={t('world.panel')}>
          <section className="rounded-card bg-panel p-5 shadow-card" aria-live="polite" data-testid="world-picked">
            {current ? <PayPanel city={current} name={name(current)} country={country(current)} /> : <p className="text-sm text-soft">{t('world.pickHint')}</p>}
          </section>

          {current ? (
            <section className="rounded-card bg-panel p-3 shadow-card" data-testid="world-jobs">
              <h2 className="px-2 pb-1 pt-1 text-sm font-extrabold">{t('world.jobsHeading', { city: name(current), n: jobs.length })}</h2>
              <p className="px-2 pb-2 text-[12.5px] text-dim">
                {current.id === 'vancouver' ? (
                  <>
                    {t('world.vancouverJobs')}{' '}
                    <Link href="/city" className={link}>
                      {t('world.toCity')}
                    </Link>
                  </>
                ) : (
                  t('world.jobsNote')
                )}
              </p>
              <ol className="space-y-2">
                {jobs.map(({ job, match }) => (
                  <li key={job.id} className="flex items-start gap-3 rounded-[14px] bg-raised px-2 py-2" data-world-job={job.id}>
                    <ScoreRing score={match.score} size={42} label={t('world.scoreLabel', { n: match.score })} />
                    <div className="min-w-0 text-[13px]">
                      <p className="font-bold leading-snug text-fg"><JobTitle title={lang === 'ja' && job.titleJa ? job.titleJa : job.title} /></p>
                      <p className="text-soft">{companyLabel(job.company, lang)}</p>
                      {job.summary ? <p className="mt-0.5 text-dim">{lang === 'ja' ? job.summary.ja : job.summary.en}</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <section className="rounded-card bg-panel p-3 shadow-card">
            <h2 className="px-2 pb-2 pt-1 text-sm font-extrabold">{t('world.cities', { n: cities.length })}</h2>
            <ol className="space-y-1" data-testid="world-list">
              {cities.map((c, i) => (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-pressed={picked === c.id}
                    onClick={() => setPicked((p) => (p === c.id ? null : c.id))}
                    className={`flex w-full items-center gap-3 rounded-[14px] px-2 py-1.5 text-left text-[13px] transition-colors ${picked === c.id ? 'bg-raised' : 'hover:bg-raised'}`}
                    data-world-city={c.id}
                  >
                    <span className="w-6 shrink-0 text-right font-extrabold tabular-nums text-dim">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-fg">{name(c)}</span>
                      <span className="block truncate text-soft">{country(c)}</span>
                    </span>
                    <span className="shrink-0 font-extrabold tabular-nums text-accent">{shortCad(annualPayCommon(c).median)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  )
}

function PayPanel({ city, name, country }: { city: WorldCity; name: string; country: string }) {
  const { t, lang } = useLang()
  const year = annualPay(city)
  const cad = annualPayCommon(city)
  const fmt = (n: number) => money(n, city.currency, lang)
  const statKey: DictKey = city.stat === 'mean' ? 'world.mean' : 'world.median'
  const r = payRangeText(city, year)
  const range = r ? t(r.key, { low: fmt(r.low), high: r.high === null ? '' : fmt(r.high) }) : null
  return (
    <div>
      <p className="text-[13px] text-soft">
        {country} · {t('world.payHeading')}
      </p>
      <h2 className="mt-0.5 text-xl font-extrabold" data-testid="world-picked-name">
        {name}
      </h2>
      <p className="mt-3 text-[13px] font-semibold text-soft">{t(statKey)}</p>
      <p className="text-2xl font-extrabold tabular-nums text-fg" data-testid="world-pay">
        {t(PERIOD_KEYS[city.period], { v: fmt(city.median) })}
      </p>
      {city.period !== 'year' ? (
        <p className="text-sm tabular-nums text-soft">
          {fmt(year.median)} / {t('world.perYear')}
        </p>
      ) : null}
      <p className="mt-1 text-sm font-semibold tabular-nums text-accent" data-testid="world-pay-cad">
        {t('world.inCad', { v: money(cad.median, 'CAD', lang) })}
      </p>
      {range ? <p className="mt-2 text-[13px] text-soft">{range}</p> : null}
      <dl className="mt-3 space-y-1 text-[12.5px] text-dim">
        <div>
          <dt className="inline font-semibold">{t('world.source')}: </dt>
          <dd className="inline">
            <a href={city.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-dim/40 underline-offset-2 hover:text-fg" data-testid="world-source">
              {cityNote(city, 'source', lang)}
            </a>{' '}
            ({cityNote(city, 'occupation', lang)})
          </dd>
        </div>
        <div>
          <dt className="inline font-semibold">{t('world.reference')}: </dt>
          <dd className="inline">{cityNote(city, 'reference', lang)}</dd>
        </div>
        <div>{cityNote(city, 'licence', lang)}</div>
        {city.note ? <div data-testid="world-note">{cityNote(city, 'note', lang)}</div> : null}
      </dl>
    </div>
  )
}

/** A job title whose bracketed stack moves to the next line as one piece instead of breaking inside it. */
function JobTitle({ title }: { title: string }) {
  const [head, stack] = titleParts(title)
  if (!stack) return <>{title}</>
  return (
    <>
      {head} <span className="inline-block max-w-full">{stack}</span>
    </>
  )
}
