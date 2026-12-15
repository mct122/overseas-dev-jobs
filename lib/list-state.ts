import type { Job, MatchBlocker, MatchResult } from './types'

// Search, filters, sort and view of the Jobs list. Kept in the URL (so a view
// can be shared or bookmarked) and in localStorage (so it is there next time).
// The URL wins when it has any list parameter; otherwise the saved state is used.

export const LIST_KEY = 'odj.list'

export type SortKey = 'match' | 'pay' | 'newest'
export const SORTS: SortKey[] = ['match', 'pay', 'newest']
export type ListView = 'all' | 'saved' | 'hidden'
export const VIEWS: ListView[] = ['all', 'saved', 'hidden']
/** Minimum-score choices; 65 is the apply line (APPLY_THRESHOLD). */
export const MIN_SCORES = [0, 40, 65, 80] as const

export type ListState = {
  q: string
  where: string
  remote: boolean
  min: number
  sort: SortKey
  view: ListView
}

export const DEFAULT_LIST: ListState = { q: 'developer', where: 'Vancouver', remote: false, min: 0, sort: 'match', view: 'all' }

const PARAMS = ['q', 'where', 'remote', 'min', 'sort', 'view'] as const

function clean(v: Partial<Record<keyof ListState, unknown>>): ListState {
  const min = Number(v.min)
  return {
    q: typeof v.q === 'string' ? v.q.slice(0, 100) : DEFAULT_LIST.q,
    where: typeof v.where === 'string' ? v.where.slice(0, 100) : DEFAULT_LIST.where,
    remote: v.remote === true || v.remote === '1' || v.remote === 'true',
    min: (MIN_SCORES as readonly number[]).includes(min) ? min : DEFAULT_LIST.min,
    sort: SORTS.includes(v.sort as SortKey) ? (v.sort as SortKey) : DEFAULT_LIST.sort,
    view: VIEWS.includes(v.view as ListView) ? (v.view as ListView) : DEFAULT_LIST.view,
  }
}

/** State from the URL query when it has any list parameter, else from storage, else the default. */
export function resolveListState(search: string, stored: string | null): ListState {
  const params = new URLSearchParams(search)
  if (PARAMS.some((p) => params.has(p))) {
    return clean(Object.fromEntries(PARAMS.filter((p) => params.has(p)).map((p) => [p, params.get(p)])))
  }
  if (stored) {
    try {
      const data = JSON.parse(stored)
      if (data && typeof data === 'object' && !Array.isArray(data)) return clean(data)
    } catch {}
  }
  return DEFAULT_LIST
}

/** Query string for a state; parameters at their default are left out. */
export function toQuery(state: ListState): string {
  const params = new URLSearchParams()
  if (state.q !== DEFAULT_LIST.q) params.set('q', state.q)
  if (state.where !== DEFAULT_LIST.where) params.set('where', state.where)
  if (state.remote) params.set('remote', '1')
  if (state.min !== DEFAULT_LIST.min) params.set('min', String(state.min))
  if (state.sort !== DEFAULT_LIST.sort) params.set('sort', state.sort)
  if (state.view !== DEFAULT_LIST.view) params.set('view', state.view)
  const s = params.toString()
  return s ? `?${s}` : ''
}

/** True when a filter narrows the list (search terms aside). */
export function hasFilters(state: ListState): boolean {
  return state.remote || state.min !== DEFAULT_LIST.min
}

/**
 * How many settings behind the phone's Filters button differ from the default
 * (remote only, minimum match, sort), shown on the button as "Filters · n".
 */
export function changedFilters(state: ListState): number {
  return Number(state.remote) + Number(state.min !== DEFAULT_LIST.min) + Number(state.sort !== DEFAULT_LIST.sort)
}

export type Ranked = { job: Job; match: MatchResult }

/**
 * A short reason shown next to the score on a job card. A blocker comes
 * first (it is why the score is low); otherwise the matched skills, then where
 * the job is. The UI turns these into words.
 */
export type CardReason =
  | { kind: 'skills'; skills: string[] }
  | { kind: 'local' }
  | { kind: 'remote' }
  | { kind: 'blocker'; blocker: MatchBlocker }

/** Most skills named in one reason, to keep it short. */
export const CARD_REASON_SKILLS = 2

/** The top one or two reasons for a card, from the scorer's result (no re-scoring). */
export function cardReasons(match: Pick<MatchResult, 'matched' | 'blockers' | 'location'>, max = 2): CardReason[] {
  const out: CardReason[] = match.blockers.map((blocker) => ({ kind: 'blocker' as const, blocker }))
  // With a blocker, the skills still say what does fit; without one, where the job is too.
  if (match.matched.length) out.splice(Math.min(out.length, 1), 0, { kind: 'skills', skills: match.matched.slice(0, CARD_REASON_SKILLS) })
  if (match.location === 'local') out.push({ kind: 'local' })
  else if (match.location === 'remote' && !match.blockers.includes('location')) out.push({ kind: 'remote' })
  return out.slice(0, max)
}

/** What a job card needs: no description, no summaries. */
export type ListJob = Pick<Job, 'id' | 'source' | 'title' | 'company' | 'location' | 'remote' | 'url' | 'salaryMin' | 'salaryMax' | 'postedAt'>
/**
 * A card in the list: the job's list fields, its score, how many skills
 * matched (only the count, to break ties) and the short reasons shown next to
 * the score. A `Ranked` with its reasons added (`withReasons`) is one.
 */
export type ListItem = SortItem & { match: { reasons: CardReason[] } }
/** What sorting and filtering read: list fields, score and the matched-skill count. Every `Ranked` is one. */
export type SortItem = { job: ListJob; match: Pick<MatchResult, 'score'> & { matched: { length: number } } }

/** A scored job with its card reasons, so it can be shown as a card. */
export function withReasons({ job, match }: Ranked): { job: Job; match: MatchResult & { reasons: CardReason[] } } {
  return { job, match: { ...match, reasons: cardReasons(match) } }
}

/** The list fields of a scored job, for the list rendered on the server. */
export function toListItem({ job, match }: Ranked): ListItem {
  const { id, source, title, company, location, remote, url, salaryMin, salaryMax, postedAt } = job
  return { job: { id, source, title, company, location, remote, url, salaryMin, salaryMax, postedAt }, match: { score: match.score, matched: { length: match.matched.length }, reasons: cardReasons(match) } }
}

function midPay(job: ListJob): number {
  const lo = job.salaryMin ?? job.salaryMax
  const hi = job.salaryMax ?? job.salaryMin
  return lo === null || hi === null ? -1 : (lo + hi) / 2
}

/**
 * Order of two jobs by match. Equal scores are broken in a fixed, stated way
 * (shown under the list as "Same score: ordered by matched skills, then
 * newest"): more matched skills first, then the newer posting, then the job
 * id, so the order never depends on how the jobs arrived. Scores are not
 * changed, only the order of equal ones.
 */
export function compareMatch(a: SortItem, b: SortItem): number {
  return (
    b.match.score - a.match.score ||
    b.match.matched.length - a.match.matched.length ||
    (b.job.postedAt || '').localeCompare(a.job.postedAt || '') ||
    (a.job.id < b.job.id ? -1 : a.job.id > b.job.id ? 1 : 0)
  )
}

/** True when two jobs in the list share a score, so the tie-break decides their order. */
export function hasScoreTies(items: SortItem[]): boolean {
  const seen = new Set<number>()
  for (const { match } of items) {
    if (seen.has(match.score)) return true
    seen.add(match.score)
  }
  return false
}

/** Pay and date ties fall back to the match order above, so every sort is stable. */
export function sortRanked<T extends SortItem>(items: T[], sort: SortKey): T[] {
  const byMatch = compareMatch
  const cmp =
    sort === 'pay'
      ? (a: T, b: T) => midPay(b.job) - midPay(a.job) || byMatch(a, b)
      : sort === 'newest'
        ? (a: T, b: T) => (b.job.postedAt || '').localeCompare(a.job.postedAt || '') || byMatch(a, b)
        : byMatch
  return [...items].sort(cmp)
}

/**
 * Apply the view and the sort. Filters narrow the main list only: the saved
 * and hidden lists always show everything in them, so nothing gets lost there.
 */
export function visibleJobs<T extends SortItem>(items: T[], state: ListState, saved: Set<string>, hidden: Set<string>): T[] {
  const inView =
    state.view === 'hidden'
      ? items.filter(({ job }) => hidden.has(job.id))
      : state.view === 'saved'
        ? items.filter(({ job }) => saved.has(job.id))
        : items.filter(({ job, match }) => !hidden.has(job.id) && match.score >= state.min && (!state.remote || job.remote))
  return sortRanked(inView, state.sort)
}
