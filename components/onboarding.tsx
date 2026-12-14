'use client'
import { m } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { LanguageToggle } from './language-toggle'
import { useStill } from './motion-provider'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import { MOTION, tween } from '@/lib/motion'
import { nextStep, ONBOARDING_STEPS, prevStep } from '@/lib/onboarding'
import { DEFAULT_PROFILE } from '@/lib/profile'
import { SKILLS, type SkillCategory } from '@/lib/skills'
import { useProfile } from '@/lib/store'

const CATEGORIES: SkillCategory[] = ['language', 'framework', 'cloud', 'data', 'ai', 'practice']
const BANDS = [
  ['apply', 'bg-accent'],
  ['stretch', 'bg-[#3f4a63]'],
  ['skip', 'bg-[#6b655c]'],
] as const

const field = 'mt-1 w-full rounded-xl border border-line bg-panel px-4 py-2.5 focus:border-accent focus:outline-none'

/**
 * First-visit guide in a modal dialog: what the score means, then experience
 * and skills. Every change is saved to the profile at once, so skipping keeps
 * whatever was set so far. Esc or "Skip for now" closes it for good.
 *
 * `prerender`: the server render and the first client render, before storage
 * is read. Step 1 is then in the HTML, and CSS shows it only when the head
 * script found no finished guide, so a first visitor sees it at first paint and
 * a returning visitor never does. The same element stays on screen after
 * hydration (no second paint): it is an open dialog with aria-modal, and while
 * it is open everything else is made inert, the page does not scroll and Esc
 * closes it.
 */
export function Onboarding({ onClose, prerender = false }: { onClose: () => void; prerender?: boolean }) {
  const { t } = useLang()
  const [profile, setProfile] = useProfile()
  const [step, setStep] = useState(0)
  const ref = useRef<HTMLDialogElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  const heading = useRef<HTMLHeadingElement>(null)
  const reduced = useStill()
  const has = new Set(profile.skills)

  useEffect(() => {
    const d = ref.current
    if (prerender || !d) return
    const others = [
      ...document.querySelectorAll<HTMLElement>('[data-modal-inert]'),
      ...[...(d.parentElement?.children ?? [])].filter((el): el is HTMLElement => el !== d && !el.hasAttribute('data-onb-backdrop')),
    ]
    for (const el of others) el.inert = true
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      for (const el of others) el.inert = false
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', onKey)
    }
  }, [prerender])
  useEffect(() => {
    if (!prerender) heading.current?.focus()
  }, [step, prerender])

  const next = nextStep(step)
  const toggleSkill = (name: string) =>
    setProfile((p) => ({ ...p, skills: p.skills.includes(name) ? p.skills.filter((s) => s !== name) : [...p.skills, name] }))

  return (
    <>
      <div data-onb-backdrop="" data-onb-ssr={prerender ? '' : undefined} aria-hidden="true" className="fixed inset-0 z-40 bg-black/40" />
      <dialog
        ref={ref}
        open
        aria-modal="true"
        data-onb-ssr={prerender ? '' : undefined}
        aria-labelledby="onb-title"
        data-testid="onboarding"
        className="fixed inset-0 z-50 m-auto h-fit w-[calc(100%-1.5rem)] max-w-xl rounded-2xl border border-line bg-panel p-0 text-fg shadow-2xl"
      >
        <m.div
          key={step}
          initial={reduced || prerender ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={tween(MOTION.enterMs, reduced)}
          className="max-h-[85vh] overflow-y-auto p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-xs uppercase tracking-wider text-dim">
              {t('onb.dialog')} · {t('onb.step', { n: step + 1, total: ONBOARDING_STEPS })}
            </p>
            <span className="flex items-center gap-2">
              <LanguageToggle />
              <button type="button" onClick={onClose} aria-label={t('onb.close')} className="rounded-full px-2 text-xl leading-none text-dim hover:text-fg">
                ×
              </button>
            </span>
          </div>
          <ol className="mt-3 flex gap-1.5" aria-hidden="true">
            {Array.from({ length: ONBOARDING_STEPS }, (_, i) => (
              <li key={i} className={`h-1 flex-1 rounded ${i <= step ? 'bg-accent' : 'bg-line'}`} />
            ))}
          </ol>

          <h2 id="onb-title" ref={heading} tabIndex={-1} className="mt-5 text-2xl font-bold tracking-tight focus:outline-none">
            {t(`onb.title${step + 1}` as DictKey)}
          </h2>

          {step === 0 && (
            <div className="mt-3 space-y-4 text-[15px] text-soft">
              <p>{t('onb.body1')}</p>
              <ul className="space-y-2" data-testid="onboarding-bands">
                {BANDS.map(([band, color]) => (
                  <li key={band} className="flex items-center gap-3">
                    <span aria-hidden="true" className={`h-3 w-8 rounded ${color}`} />
                    <span className="text-fg">{t(`onb.band.${band}` as DictKey)}</span>
                  </li>
                ))}
              </ul>
              <p className="rounded-xl bg-raised p-3 text-sm">{t('onb.sample')}</p>
            </div>
          )}

          {step === 1 && (
            <div className="mt-3 space-y-4">
              <p className="text-[15px] text-soft">{t('onb.body2')}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm text-soft">
                  {t('profile.years')}
                  <input
                    type="number"
                    min={0}
                    max={40}
                    inputMode="numeric"
                    value={profile.yearsExperience}
                    onChange={(e) => setProfile((p) => ({ ...p, yearsExperience: Math.max(0, Math.min(40, Number(e.target.value) || 0)) }))}
                    className={field}
                    data-testid="onb-years"
                  />
                </label>
                <label className="block text-sm text-soft">
                  {t('profile.minSalary')}
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    inputMode="numeric"
                    value={profile.minSalary ?? ''}
                    onChange={(e) => {
                      const n = Number(e.target.value)
                      setProfile((p) => ({ ...p, minSalary: e.target.value === '' || !(n > 0) ? null : Math.min(500_000, Math.round(n)) }))
                    }}
                    className={field}
                  />
                </label>
              </div>
              {(
                [
                  ['openToRemote', 'profile.remote'],
                  ['openToSenior', 'profile.openToSenior'],
                  ['citizenOrPR', 'profile.citizen'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="flex items-start gap-2 text-sm text-soft">
                  <input
                    type="checkbox"
                    checked={profile[k]}
                    onChange={(e) => setProfile((p) => ({ ...p, [k]: e.target.checked }))}
                    className="mt-0.5 accent-[#1f4bff]"
                  />
                  {t(label)}
                </label>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="mt-3 space-y-4">
              <p className="text-[15px] text-soft">{t('onb.body3')}</p>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-mono text-dim" aria-live="polite">
                  {t('onb.selected', { n: profile.skills.length })}
                </span>
                <button type="button" onClick={() => setProfile((p) => ({ ...p, skills: [] }))} className="text-soft underline hover:text-fg">
                  {t('onb.clearSkills')}
                </button>
                <button type="button" onClick={() => setProfile((p) => ({ ...p, skills: DEFAULT_PROFILE.skills }))} className="text-soft underline hover:text-fg">
                  {t('onb.sampleSkills')}
                </button>
              </div>
              <div className="space-y-3" data-testid="onb-skills">
                {CATEGORIES.map((cat) => (
                  <fieldset key={cat}>
                    <legend className="mb-1.5 font-mono text-xs uppercase tracking-wider text-dim">{t(`cat.${cat}` as DictKey)}</legend>
                    <div className="flex flex-wrap gap-1.5">
                      {SKILLS.filter((s) => s.category === cat).map((s) => {
                        const on = has.has(s.name)
                        return (
                          <button
                            key={s.name}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggleSkill(s.name)}
                            className={`rounded-full border px-2.5 py-0.5 text-sm transition-colors ${on ? 'border-accent bg-accent text-on-accent' : 'border-line-strong text-soft hover:border-accent'}`}
                          >
                            {s.name}
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={onClose} className="text-sm text-dim underline hover:text-fg" data-testid="onboarding-skip">
              {t('onb.skip')}
            </button>
            <div className="flex gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep(prevStep(step))}
                  className="rounded-full border border-line-strong px-4 py-2 text-sm text-soft hover:border-accent hover:text-fg"
                >
                  {t('onb.back')}
                </button>
              )}
              <button
                type="button"
                onClick={() => (next === null ? onClose() : setStep(next))}
                data-testid={next === null ? 'onboarding-finish' : 'onboarding-next'}
                className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover"
              >
                {next === null ? t('onb.finish') : t('onb.next')}
              </button>
            </div>
          </div>
        </m.div>
      </dialog>
    </>
  )
}
