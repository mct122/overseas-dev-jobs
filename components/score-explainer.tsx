'use client'
import dynamic from 'next/dynamic'
import { Suspense, useId, useState } from 'react'
import { useLang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-core'
import { verdict } from '@/lib/explain'
import { APPLY_THRESHOLD } from '@/lib/match'
import type { Job, MatchResult } from '@/lib/types'

// The panel (reasons, "what would raise it" and its re-scoring) loads on first
// open; pointing at or focusing the button starts the download a moment early.
const loadPanel = () => import('./score-explainer-panel')
const Panel = dynamic(loadPanel)

// Remembered while the page is open, so switching jobs keeps it open or shut.
let openMemory = false

/** Plain-language "why this score" and "what would raise it" for one job. */
export function ScoreExplainer({ job, match }: { job: Job; match: MatchResult }) {
  const { t } = useLang()
  const [open, setOpen] = useState(openMemory)
  const panelId = useId()
  const v = verdict(match.score)

  function toggle() {
    openMemory = !open
    setOpen(!open)
  }

  return (
    <section className="rounded-card bg-panel p-5 shadow-card md:p-6" data-testid="why" aria-labelledby={`${panelId}-h`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p id={`${panelId}-h`} className="text-[15px] font-bold" data-testid="verdict" data-verdict={v}>
          {t('why.verdict', { verdict: t(`verdict.${v}` as DictKey), n: match.score, min: APPLY_THRESHOLD })}
        </p>
        <button
          type="button"
          onClick={toggle}
          onPointerEnter={() => void loadPanel()}
          onFocus={() => void loadPanel()}
          aria-expanded={open}
          aria-controls={panelId}
          data-testid="why-toggle"
          className="rounded-full border-2 border-accent px-4 py-1 text-sm font-bold text-accent hover:bg-accent hover:text-on-accent"
        >
          {t('why.toggle')} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
      </div>
      {open && (
        // Only the panel waits for its chunk; the button above updates at once.
        <Suspense fallback={null}>
          <Panel id={panelId} job={job} match={match} />
        </Suspense>
      )}
    </section>
  )
}
