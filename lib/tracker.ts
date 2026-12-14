import type { Job, TrackerEntry, TrackerStatus } from './types'

// Application tracker: a small state machine kept in localStorage.

export const TRACKER_KEY = 'odj.tracker'
export const STATUSES: TrackerStatus[] = ['saved', 'applied', 'interview', 'offer', 'rejected']

export type Tracker = Record<string, TrackerEntry>

export function parseTracker(raw: string | null): Tracker {
  if (!raw) return {}
  try {
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {}
    const out: Tracker = {}
    for (const [id, e] of Object.entries(data as Record<string, TrackerEntry>)) {
      if (e && typeof e === 'object' && e.job && STATUSES.includes(e.status)) out[id] = e
    }
    return out
  } catch {
    return {}
  }
}

export function setStatus(
  tracker: Tracker,
  job: Pick<Job, 'id' | 'title' | 'company' | 'location' | 'url' | 'source'>,
  status: TrackerStatus,
  score: number | null,
  now = new Date().toISOString(),
): Tracker {
  const prev = tracker[job.id]
  if (prev?.status === status) return tracker
  const entry: TrackerEntry = {
    job: { id: job.id, title: job.title, company: job.company, location: job.location, url: job.url, source: job.source },
    status,
    score: score ?? prev?.score ?? null,
    note: prev?.note ?? '',
    updatedAt: now,
    history: [...(prev?.history ?? []), { status, at: now }],
  }
  return { ...tracker, [job.id]: entry }
}

export function setNote(tracker: Tracker, id: string, note: string, now = new Date().toISOString()): Tracker {
  const prev = tracker[id]
  if (!prev) return tracker
  return { ...tracker, [id]: { ...prev, note: note.slice(0, 2000), updatedAt: now } }
}

export function removeEntry(tracker: Tracker, id: string): Tracker {
  const next = { ...tracker }
  delete next[id]
  return next
}

/** Counts per status, for the pipeline header. */
export function pipeline(tracker: Tracker): Record<TrackerStatus, number> {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<TrackerStatus, number>
  for (const e of Object.values(tracker)) counts[e.status]++
  return counts
}
