import { removeEntry, setStatus, type Tracker } from './tracker'
import type { Job } from './types'

// Saved and hidden jobs.
// "Save" puts a job in the application tracker with the status Saved, so a
// saved job is in one place only. "Hide" takes a job out of the main list; the
// hidden list keeps enough to show and undo it.

export const HIDDEN_KEY = 'odj.hidden'

export type HiddenEntry = { title: string; company: string; at: string }
export type Hidden = Record<string, HiddenEntry>

export function parseHidden(raw: string | null): Hidden {
  if (!raw) return {}
  try {
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
    const out: Hidden = {}
    for (const [id, e] of Object.entries(data as Record<string, Partial<HiddenEntry>>)) {
      if (e && typeof e.title === 'string') out[id] = { title: e.title, company: typeof e.company === 'string' ? e.company : '', at: typeof e.at === 'string' ? e.at : '' }
    }
    return out
  } catch {
    return {}
  }
}

export function hideJob(hidden: Hidden, job: Pick<Job, 'id' | 'title' | 'company'>, now = new Date().toISOString()): Hidden {
  return { ...hidden, [job.id]: { title: job.title, company: job.company, at: now } }
}

export function unhideJob(hidden: Hidden, id: string): Hidden {
  if (!(id in hidden)) return hidden
  const next = { ...hidden }
  delete next[id]
  return next
}

/** Saved = anywhere in the tracker (a job that was applied to stays "saved"). */
export function isSaved(tracker: Tracker, id: string): boolean {
  return id in tracker
}

/**
 * Save an untracked job, or un-save a job that is only saved. A job further
 * along (applied, interview…) is left alone, so a click never loses progress.
 */
export function toggleSaved(tracker: Tracker, job: Pick<Job, 'id' | 'title' | 'company' | 'location' | 'url' | 'source'>, score: number | null, now?: string): Tracker {
  const entry = tracker[job.id]
  if (!entry) return setStatus(tracker, job, 'saved', score, now)
  if (entry.status === 'saved') return removeEntry(tracker, job.id)
  return tracker
}
