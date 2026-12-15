'use client'
import { m } from 'motion/react'
import { useStill } from './motion-provider'
import { useLang } from '@/lib/i18n'
import { formatCad, type DictKey } from '@/lib/i18n-core'
import { fixedBlockers, improvements, reasons, type Improvement } from '@/lib/explain'
import { BLOCKER_PENALTY, ROLE_GATE_CAP } from '@/lib/match'
import { MOTION, tween } from '@/lib/motion'
import { useActiveProfile } from '@/lib/store'
import type { Job, MatchResult } from '@/lib/types'

const TONE = { good: 'text-accent', info: 'text-dim', warn: 'text-warn' } as const
const MARK = { good: '+', info: '·', warn: '−' } as const

/**
 * The open "why this score" panel. A separate chunk, loaded the first time a
 * visitor opens it; the reasons and the what-if re-scoring run only then.
 */
export default function ScoreExplainerPanel({ id, job, match }: { id: string; job: Job; match: MatchResult }) {
  const { t, lang } = useLang()
  const { profile, setOwn, setScoreFor } = useActiveProfile()
  // A fix always goes into the visitor's own profile, which then scores the jobs.
  const setProfile = (f: (p: typeof profile) => typeof profile) => {
    setOwn(f)
    setScoreFor('me')
  }
  const reduced = useStill()
  const why = reasons(job, match, profile)
  const ups = improvements(job, match, profile)
  const fixed = fixedBlockers(match)

  function apply(u: Improvement) {
    if (u.kind === 'skill') setProfile((p) => ({ ...p, skills: p.skills.includes(u.skill) ? p.skills : [...p.skills, u.skill] }))
    else if (u.setting === 'remote') setProfile((p) => ({ ...p, openToRemote: true }))
    else if (u.setting === 'senior') setProfile((p) => ({ ...p, openToSenior: true }))
    else setProfile((p) => ({ ...p, minSalary: u.value ?? p.minSalary }))
  }

  function label(u: Improvement): string {
    if (u.kind === 'skill') return t('raise.skill', { skill: u.skill, gain: u.gain })
    if (u.setting === 'minSalary') return t('raise.minSalary', { value: formatCad(u.value ?? 0, lang), gain: u.gain })
    return t(u.setting === 'remote' ? 'raise.remote' : 'raise.senior', { gain: u.gain })
  }

  return (
    <m.div
      id={id}
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={tween(MOTION.enterMs, reduced)}
      className="mt-4 grid gap-5 sm:grid-cols-2"
      data-testid="why-panel"
    >
      <div>
        <ul className="space-y-1.5 text-sm text-soft" data-testid="why-reasons">
          {why.map((r) => (
            <li key={r.key} className="flex gap-2">
              <span aria-hidden="true" className={`w-3 shrink-0 font-extrabold ${TONE[r.tone]}`}>
                {MARK[r.tone]}
              </span>
              <span>{t(r.key as DictKey, r.vars)}</span>
            </li>
          ))}
        </ul>
        {match.blockers.length > 0 && (
          <div className="mt-3 rounded-2xl bg-warn-bg p-3 text-sm font-semibold text-warn">
            <p>{t('why.blockers', { n: BLOCKER_PENALTY })}</p>
            <ul className="mt-1 list-disc pl-5">
              {match.blockers.map((b) => (
                <li key={b}>
                  {t(`blocker.${b}` as DictKey)}
                  {b === 'otherRole' && <> — {t('blocker.roleCap', { n: ROLE_GATE_CAP })}</>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div data-testid="raise">
        <h3 className="font-bold text-fg">{t('raise.title')}</h3>
        {ups.length === 0 ? (
          <p className="mt-2 text-sm text-dim">{t('raise.none')}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {ups.map((u) => (
              <li key={u.kind === 'skill' ? u.skill : u.setting} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-fg">{label(u)}</span>
                <button
                  type="button"
                  onClick={() => apply(u)}
                  className="rounded-full border-2 border-accent px-3 py-0.5 text-xs font-bold text-accent hover:bg-accent hover:text-on-accent"
                >
                  {u.kind === 'skill' ? (
                    <>
                      <span className="sr-only">{u.skill}: </span>
                      {t('raise.add')}
                    </>
                  ) : (
                    t('raise.apply')
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {fixed.length > 0 && (
          <p className="mt-3 text-xs text-dim">{t('raise.fixed', { list: fixed.map((b) => t(`blocker.${b}` as DictKey)).join(lang === 'ja' ? '、' : '; ') })}</p>
        )}
      </div>
    </m.div>
  )
}
