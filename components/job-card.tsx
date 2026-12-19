'use client'
import { m } from 'motion/react'
import type { CSSProperties } from 'react'
import { useMotionReady, useStill } from './motion-provider'
import { ScoreRing } from './score-ring'
import { verdict } from '@/lib/explain'
import { useLang } from '@/lib/i18n'
import { formatCad, type DictKey } from '@/lib/i18n-core'
import type { CardReason, ListItem, ListJob } from '@/lib/list-state'
import { introCardDelayMs, MOTION, tween } from '@/lib/motion'
import type { TrackerEntry } from '@/lib/types'

// Room under the card text for the labelled Save and Hide buttons (they sit on
// top of the card button, so they cannot be inside it).
const ACTION_ROW = 'mt-2 h-8'

const ACTION = 'inline-flex h-8 items-center gap-1.5 rounded-full border bg-panel px-3 text-xs font-bold transition-colors'

// One line, always present (empty when there is nothing to say), so cards keep one height.
const REASON_ROW = 'mt-1 flex h-4'

/** The top one or two reasons next to the score, e.g. "React, Next.js match · Remote OK" or a blocker. */
function CardReasons({ reasons }: { reasons: CardReason[] }) {
  const { t, lang } = useLang()
  const text = (r: CardReason) =>
    r.kind === 'skills'
      ? t('card.why.skills', { skills: r.skills.join(lang === 'ja' ? '・' : ', ') })
      : t(`card.why.${r.kind === 'blocker' ? r.blocker : r.kind}` as DictKey)
  return (
    <span className={`${REASON_ROW} min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-xs font-semibold leading-4`} data-testid="card-reasons">
      {reasons.map((r, i) => (
        <span key={i} className={`flex min-w-0 items-center gap-1.5 ${i === reasons.length - 1 ? 'truncate' : 'shrink-0'}`} data-reason={r.kind === 'blocker' ? r.blocker : r.kind}>
          {i > 0 && <span aria-hidden="true" className="text-dim">·</span>}
          <span className={`truncate ${r.kind === 'blocker' ? 'text-warn' : 'text-accent'}`}>{text(r)}</span>
        </span>
      ))}
    </span>
  )
}

const VERDICT_TONE = { apply: 'bg-accent/10 text-accent', stretch: 'bg-raised text-soft', skip: 'bg-raised text-dim' } as const

function BookmarkIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  )
}

function HideIcon({ undo }: { undo: boolean }) {
  return undo ? (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

/**
 * One job in the list: the card button (score, title, reasons, pay) with the
 * Save and Hide buttons on top of it. All state lives in the list; the card
 * only reports what was pressed.
 */
export function JobCard({
  item: { job, match },
  index,
  active,
  entry,
  isHidden,
  onSelect,
  onPreload,
  onSave,
  onHide,
}: {
  item: ListItem
  /** Position in the ranked list, so hiding can move focus to a neighbour. */
  index: number
  /** The card whose detail is shown. */
  active: boolean
  /** The tracker entry when the job is saved or further along. */
  entry: TrackerEntry | undefined
  isHidden: boolean
  onSelect: (id: string) => void
  /** Pointer went down on the card: a chance to start loading the detail code. */
  onPreload: () => void
  onSave: (job: ListJob, score: number) => void
  onHide: (job: ListJob, index: number) => void
}) {
  const { t, lang } = useLang()
  const reduced = useStill()
  const motionReady = useMotionReady()
  const st = entry?.status
  const v = verdict(match.score)
  const saveLabel = entry ? t('card.unsave', { title: job.title }) : t('card.save', { title: job.title })
  const hideLabel = isHidden ? t('card.unhide', { title: job.title }) : t('card.hide', { title: job.title })
  return (
    // Cards slide to their new place when filters or the ranking change
    // (transform only, so nothing else on the page shifts).
    <m.li
      layout={motionReady ? 'position' : false}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ ...tween(MOTION.enterMs, reduced), layout: tween(MOTION.layoutMs, reduced) }}
      className="odj-card relative"
      style={{ '--intro-delay': `${introCardDelayMs(index)}ms` } as CSSProperties}
    >
      <button
        type="button"
        onClick={() => onSelect(job.id)}
        onPointerDown={onPreload}
        aria-current={active ? 'true' : undefined}
        data-job-id={job.id}
        className={`flex w-full items-center gap-4 rounded-card bg-panel p-4 text-left shadow-card transition ${
          active
            ? 'ring-2 ring-accent shadow-[0_16px_36px_-18px_rgba(31,75,255,0.6)]'
            : 'hover:-translate-y-0.5 hover:ring-2 hover:ring-line motion-reduce:hover:translate-y-0'
        } motion-reduce:transition-none`}
      >
        <ScoreRing score={match.score} label={t('score.aria', { n: match.score })} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{job.title}</span>
          <span className="block truncate text-sm text-soft">
            {job.company} · {job.location}
          </span>
          <CardReasons reasons={match.reasons} />
          <span className="mt-1.5 flex items-center gap-2 truncate text-xs text-dim">
            <span className={`shrink-0 rounded-full px-2 py-0.5 font-bold ${VERDICT_TONE[v]}`}>{t(`verdict.${v}` as DictKey)}</span>
            <span className="truncate tabular-nums">
            {job.salaryMin ? formatCad(job.salaryMin, lang) + (job.salaryMax && job.salaryMax !== job.salaryMin ? `–${formatCad(job.salaryMax, lang)}` : '') : t('job.salaryNone')}
            {st ? ` · ${t(`status.${st}` as DictKey)}` : ''}
            </span>
          </span>
          <span aria-hidden="true" className={`block ${ACTION_ROW}`} />
        </span>
      </button>
      <span className="absolute bottom-4 left-[88px] flex gap-2">
        {entry && st !== 'saved' ? (
          <span className={`${ACTION} border-transparent text-accent`}>
            <BookmarkIcon filled />
            <span aria-hidden="true">{t(`status.${st}` as DictKey)}</span>
            <span className="sr-only">{t('card.tracked', { title: job.title, status: t(`status.${st}` as DictKey) })}</span>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onSave(job, match.score)}
            aria-pressed={!!entry}
            aria-label={saveLabel}
            data-action="save"
            className={`${ACTION} ${entry ? 'border-accent bg-accent/10 text-accent' : 'border-line-strong/60 text-soft hover:border-accent hover:text-accent'}`}
          >
            <BookmarkIcon filled={!!entry} />
            {t(entry ? 'card.savedShort' : 'card.saveShort')}
          </button>
        )}
        <button
          type="button"
          onClick={() => onHide(job, index)}
          aria-label={hideLabel}
          data-action={isHidden ? 'unhide' : 'hide'}
          className={`${ACTION} border-line-strong/60 text-soft hover:border-accent hover:text-accent`}
        >
          <HideIcon undo={isHidden} />
          {t(isHidden ? 'card.unhideShort' : 'card.hideShort')}
        </button>
      </span>
    </m.li>
  )
}

/** Grey placeholder with the same size as a job card, shown while jobs load (no layout shift when they arrive). */
export function SkeletonCard() {
  return (
    <li aria-hidden="true" className="flex items-center gap-4 rounded-card bg-panel/70 p-4 shadow-card" data-testid="skeleton">
      <span className="h-14 w-14 shrink-0 rounded-full border-[5px] border-line" />
      <span className="min-w-0 flex-1">
        <span className="flex h-6 items-center">
          <span className="h-3.5 w-3/4 rounded-full bg-line" />
        </span>
        <span className="flex h-5 items-center">
          <span className="h-3 w-1/2 rounded-full bg-line/70" />
        </span>
        <span className={`${REASON_ROW} items-center`}>
          <span className="h-2.5 w-2/5 rounded-full bg-line/60" />
        </span>
        <span className="mt-1.5 flex h-5 items-center">
          <span className="h-2.5 w-1/3 rounded-full bg-line/70" />
        </span>
        <span className={`${ACTION_ROW} flex items-center`}>
          <span className="h-4 w-28 rounded-full bg-line/70" />
        </span>
      </span>
    </li>
  )
}
