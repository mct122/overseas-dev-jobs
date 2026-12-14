import type { Job } from './types'

// "Would I apply?" labels the user puts on jobs. They let the app check its
// own ranking: a good score should put every "yes" job above every "no" job.

export type Pref = 'yes' | 'no'
export type PrefEntry = { pref: Pref; job: Job; at: string }
export type Prefs = Record<string, PrefEntry>

export const PREFS_KEY = 'odj.prefs'

/** Accept only well-formed entries from storage. */
export function parsePrefs(raw: string | null): Prefs {
  if (!raw) return {}
  try {
    const data = JSON.parse(raw) as Record<string, Partial<PrefEntry>>
    const out: Prefs = {}
    for (const [id, e] of Object.entries(data ?? {})) {
      if ((e?.pref === 'yes' || e?.pref === 'no') && e.job && typeof e.job.title === 'string' && typeof e.job.description === 'string') {
        out[id] = { pref: e.pref, job: e.job as Job, at: typeof e.at === 'string' ? e.at : '' }
      }
    }
    return out
  } catch {
    return {}
  }
}

/** Set, change or clear (same label again) a job's label. Long descriptions are clipped to keep storage small. */
export function togglePref(prefs: Prefs, job: Job, pref: Pref, now: Date = new Date()): Prefs {
  const next = { ...prefs }
  if (next[job.id]?.pref === pref) delete next[job.id]
  else next[job.id] = { pref, job: { ...job, description: job.description.slice(0, 6000) }, at: now.toISOString() }
  return next
}

export type Agreement = { yes: number; no: number; pairs: number; ratio: number | null; misordered: { yes: string; no: string }[] }

/**
 * Share of (yes, no) pairs the score puts in the right order; ties count half.
 * This is the same number as ROC AUC on the user's own labels.
 */
export function rankingAgreement(items: { title: string; score: number; pref: Pref }[]): Agreement {
  const yes = items.filter((i) => i.pref === 'yes')
  const no = items.filter((i) => i.pref === 'no')
  let good = 0
  const misordered: Agreement['misordered'] = []
  for (const y of yes) {
    for (const n of no) {
      if (y.score > n.score) good += 1
      else if (y.score === n.score) good += 0.5
      else misordered.push({ yes: y.title, no: n.title })
    }
  }
  const pairs = yes.length * no.length
  return { yes: yes.length, no: no.length, pairs, ratio: pairs ? good / pairs : null, misordered: misordered.slice(0, 5) }
}
