import { APPLY_THRESHOLD } from './match'
import type { Job } from './types'

// Blind labelling: the visitor marks Apply or Skip on postings without seeing
// any score, reason or blocker, and only afterwards reveals how well the score
// agrees. Labels stay in this browser (localStorage) and can be exported in the
// label-agreement format (docs/ranking-eval.md), so `npm run labels:agreement`
// reads the JSON export as is.

export type BlindLabel = 'apply' | 'skip'
/** What is kept per posting: the label and the fields the scorer and the export need. */
export type BlindEntry = {
  label: BlindLabel
  at: string
  job: Pick<Job, 'id' | 'title' | 'company' | 'location' | 'remote' | 'description' | 'url' | 'salaryMin' | 'salaryMax'>
}
export type BlindLabels = Record<string, BlindEntry>

export const BLIND_KEY = 'odj.blindLabels'
/** Postings longer than this are clipped in storage (the scorer reads the start of the text). */
export const BLIND_MAX_DESCRIPTION = 6000

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)

/** Accept only well-formed entries from storage. */
export function parseBlindLabels(raw: string | null): BlindLabels {
  if (!raw) return {}
  try {
    const data = JSON.parse(raw) as Record<string, Partial<BlindEntry>>
    const out: BlindLabels = {}
    for (const [id, e] of Object.entries(data ?? {})) {
      const j = e?.job
      if ((e?.label !== 'apply' && e?.label !== 'skip') || !j || typeof j.title !== 'string' || typeof j.description !== 'string') continue
      out[id] = {
        label: e.label,
        at: typeof e.at === 'string' ? e.at : '',
        job: {
          id,
          title: j.title,
          company: typeof j.company === 'string' ? j.company : '',
          location: typeof j.location === 'string' ? j.location : '',
          remote: j.remote === true,
          description: j.description,
          url: typeof j.url === 'string' ? j.url : '',
          salaryMin: num(j.salaryMin),
          salaryMax: num(j.salaryMax),
        },
      }
    }
    return out
  } catch {
    return {}
  }
}

/** Set or change a posting's label; the same label again clears it. */
export function setBlindLabel(labels: BlindLabels, job: Job, label: BlindLabel, now: Date = new Date()): BlindLabels {
  const next = { ...labels }
  if (next[job.id]?.label === label) {
    delete next[job.id]
    return next
  }
  const { id, title, company, location, remote, description, url, salaryMin, salaryMax } = job
  next[id] = { label, at: now.toISOString(), job: { id, title, company, location, remote, description: description.slice(0, BLIND_MAX_DESCRIPTION), url, salaryMin, salaryMax } }
  return next
}

/** A fixed order that does not follow the score: by a hash of the id, so it is the same on every visit. */
export function blindOrder<T extends { id: string }>(jobs: T[]): T[] {
  const hash = (s: string) => {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    return h >>> 0
  }
  return [...jobs].sort((a, b) => hash(a.id) - hash(b.id) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

export type BlindAgreement = {
  n: number
  apply: number
  skip: number
  threshold: number
  /** Share where "score >= threshold" matches the label. */
  accuracy: number
  /** What answering "skip" for every posting would get. */
  allSkip: number
  /** P(apply scores above skip), ties half. Null without both labels. */
  auc: number | null
  /** Postings where the score and the label disagree at the threshold, largest gap from the line first. */
  disagree: { id: string; title: string; label: BlindLabel; score: number }[]
}

/** Agreement between the labels and the scores (only computed when the visitor asks to reveal it). */
export function blindAgreement(items: { id: string; title: string; label: BlindLabel; score: number }[], threshold = APPLY_THRESHOLD): BlindAgreement {
  const applies = items.filter((i) => i.label === 'apply')
  const skips = items.filter((i) => i.label === 'skip')
  let good = 0
  for (const a of applies) for (const s of skips) good += a.score > s.score ? 1 : a.score === s.score ? 0.5 : 0
  const pairs = applies.length * skips.length
  const disagree = items
    .filter((i) => i.score >= threshold !== (i.label === 'apply'))
    .sort((a, b) => Math.abs(b.score - threshold) - Math.abs(a.score - threshold) || (a.id < b.id ? -1 : 1))
  return {
    n: items.length,
    apply: applies.length,
    skip: skips.length,
    threshold,
    accuracy: items.length ? (items.length - disagree.length) / items.length : 0,
    allSkip: items.length ? skips.length / items.length : 0,
    auc: pairs ? good / pairs : null,
    disagree,
  }
}

/** JSON export in the label-agreement input format (`npm run labels:agreement -- file.json`). */
export function blindExportJson(labels: BlindLabels): string {
  const postings = Object.values(labels)
    .sort((a, b) => a.at.localeCompare(b.at) || a.job.id.localeCompare(b.job.id))
    .map(({ job, label }) => ({ ...job, label }))
  return JSON.stringify({ _about: 'Blind apply/skip labels from Overseas Dev Jobs (score hidden while labelling).', postings }, null, 2) + '\n'
}

const csvCell = (v: string | number | boolean | null) => {
  const s = v === null ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV export: one row per labelled posting (no description, to keep it readable in a spreadsheet). */
export function blindExportCsv(labels: BlindLabels): string {
  const rows = Object.values(labels)
    .sort((a, b) => a.at.localeCompare(b.at) || a.job.id.localeCompare(b.job.id))
    .map(({ job, label, at }) => [job.id, job.title, job.company, job.location, job.url, label, at].map(csvCell).join(','))
  return ['id,title,company,location,url,label,labelled_at', ...rows].join('\n') + '\n'
}
