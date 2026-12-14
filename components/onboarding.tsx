'use client'
import { m } from 'motion/react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { LanguageToggle } from './language-toggle'
import { useStill } from './motion-provider'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import { MOTION, tween } from '@/lib/motion'
import { nextStep, ONBOARDING_STEPS, prevStep } from '@/lib/onboarding'

// Steps 2 and 3 (profile fields and the skill list) are a separate chunk:
// the first paint only needs step 1. Pointing at or focusing "Next" starts the
// download early.
const loadSetup = () => import('./onboarding-setup')
const Setup = dynamic(loadSetup)
const BANDS = [
  ['apply', 'bg-accent'],
  ['stretch', 'bg-[#3c4466]'],
  ['skip', 'bg-[#5a6285]'],
] as const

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
  const [step, setStep] = useState(0)
  const ref = useRef<HTMLDialogElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  const heading = useRef<HTMLHeadingElement>(null)
  const reduced = useStill()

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
        className="fixed inset-0 z-50 m-auto h-fit w-[calc(100%-1.5rem)] max-w-xl rounded-card bg-panel p-0 text-fg shadow-2xl"
      >
        <m.div
          key={step}
          initial={reduced || prerender ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={tween(MOTION.enterMs, reduced)}
          className="max-h-[85vh] overflow-y-auto p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-bold text-dim">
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
              <li key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-accent' : 'bg-line'}`} />
            ))}
          </ol>

          <h2 id="onb-title" ref={heading} tabIndex={-1} className="mt-5 text-2xl font-extrabold focus:outline-none">
            {t(`onb.title${step + 1}` as DictKey)}
          </h2>

          {step === 0 && (
            <div className="mt-3 space-y-4 text-[15px] text-soft">
              <p>{t('onb.body1')}</p>
              <ul className="space-y-2" data-testid="onboarding-bands">
                {BANDS.map(([band, color]) => (
                  <li key={band} className="flex items-center gap-3">
                    <span aria-hidden="true" className={`h-3 w-8 rounded-full ${color}`} />
                    <span className="text-fg">{t(`onb.band.${band}` as DictKey)}</span>
                  </li>
                ))}
              </ul>
              <p className="rounded-2xl bg-raised p-3 text-sm">
                {t('onb.sample')}{' '}
                <Link href="/profile#resume" onClick={onClose} className="font-bold text-accent underline" data-testid="onboarding-resume">
                  {t('onb.resume')}
                </Link>
              </p>
            </div>
          )}

          {step > 0 && <Setup step={step} />}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={onClose} className="text-sm font-semibold text-dim underline hover:text-fg" data-testid="onboarding-skip">
              {t('onb.skip')}
            </button>
            <div className="flex gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => setStep(prevStep(step))}
                  className="rounded-full border-2 border-line-strong px-5 py-2 text-sm font-bold text-soft hover:border-accent hover:text-accent"
                >
                  {t('onb.back')}
                </button>
              )}
              <button
                type="button"
                onClick={() => (next === null ? onClose() : setStep(next))}
                onPointerEnter={() => void loadSetup()}
                onPointerDown={() => void loadSetup()}
                onFocus={() => void loadSetup()}
                data-testid={next === null ? 'onboarding-finish' : 'onboarding-next'}
                className="rounded-full bg-accent px-6 py-2 text-sm font-bold text-on-accent hover:bg-accent-hover"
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
