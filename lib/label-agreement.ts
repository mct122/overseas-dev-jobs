// Agreement between the match score and a person's own apply/skip labels on
// real postings. Input schema and metric definitions: docs/ranking-eval.md,
// "Owner label agreement". CLI: scripts/label-agreement.ts.
import { z } from 'zod'
import { APPLY_THRESHOLD, scoreJob } from './match'
import { noSalaryReason } from './pay-text'
import { precisionAt, rank } from './ranking-eval'
import { DEFAULT_PROFILE } from './profile'
import { MATCH_BLOCKERS, type Job, type MatchBlocker, type MatchResult, type Profile } from './types'

const posting = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  company: z.string().default(''),
  location: z.string().default(''),
  remote: z.boolean().default(false),
  description: z.string().default(''),
  url: z.string().default(''),
  salaryMin: z.number().positive().nullable().default(null),
  salaryMax: z.number().positive().nullable().default(null),
  /** The person's decision for this posting. */
  label: z.enum(['apply', 'skip']),
  /** Optional 1 (not interested) to 5 (very interested). */
  interest: z.number().int().min(1).max(5).optional(),
  note: z.string().optional(),
  /** Optional: the score the person saw when labelling (to report the scorer of that time). */
  labelingScore: z.number().min(0).max(100).optional(),
})

export const labelSampleSchema = z.object({
  /** Fields that differ from DEFAULT_PROFILE, if the labels were made for another profile. */
  profile: z
    .object({
      yearsExperience: z.number().min(0).max(60),
      skills: z.array(z.string()),
      languages: z.array(z.string()),
      openToRemote: z.boolean(),
      minSalary: z.number().positive().nullable(),
      citizenOrPR: z.boolean(),
      openToSenior: z.boolean(),
    })
    .partial()
    .optional(),
  postings: z.array(posting).min(2),
})

export type LabelSample = z.infer<typeof labelSampleSchema>
export type LabelledPosting = z.infer<typeof posting>

/** `match` is null when the stored labelling-time score is used instead of the current scorer. */
export type ScoredPosting = LabelledPosting & { score: number; match: MatchResult | null }

export type AgreementReport = {
  n: number
  apply: number
  skip: number
  /** P(score of a random apply posting > a random skip posting), ties count half. Null without both labels. */
  auc: number | null
  /** Apply/skip pairs: ordered correctly (apply strictly higher), tied, and wrong. */
  pairs: { total: number; correct: number; ties: number; wrong: number; agreement: number | null }
  /** Pairs with different interest values, where the more interesting posting scores strictly higher. */
  interestPairs: { total: number; correct: number; agreement: number | null }
  threshold: number
  accuracy: number
  /** Share of the top k (by score, ties by id) labelled apply. */
  precision: { k: number; value: number }[]
  scorer: 'current' | 'labeling'
  misclassified: ScoredPosting[]
  /** Apply/skip pairs where the skip posting scores the same or higher, largest gap first. */
  wrongPairs: { apply: ScoredPosting; skip: ScoredPosting; gap: number }[]
  /**
   * How often each blocker fired, overall and on apply postings, in MATCH_BLOCKERS
   * order. A blocker that never fires is a rule the labels have not tested; one
   * that fires on an apply posting is a rule to reword; one whose fires are all
   * `redundant` does no work on these labels. Null with the labelling-time scorer.
   */
  blockerCoverage: BlockerCount[] | null
  /** Postings with a posted salary: with none, the pay rule is untested. */
  withSalary: number
  /**
   * Postings with no salary only because their text gives pay the parser
   * will not guess at: USD amounts (not converted) or an hourly rate on a
   * part-time posting with no hours. The pay rule is neutral on these, so a
   * growing count means the pay rule is switched off for more of the data.
   */
  noSalaryBecause: { usdOnly: number; partTimeNoHours: number }
  scored: ScoredPosting[]
}

export type BlockerCount = {
  blocker: MatchBlocker
  fired: number
  firedOnApply: number
  /** Fires on postings whose weighted fit alone (before any blocker) was already below the apply threshold. */
  redundant: number
  /**
   * The redundant fires that were close to the threshold (within NEAR_THRESHOLD_MARGIN
   * points below it). Far below is dead weight; near the line is a rule that a small
   * weight change would make decisive, so it is the first to re-check.
   */
  redundantNear: number
}

/** Points below the apply threshold that still count as "near" it for redundant fires. */
export const NEAR_THRESHOLD_MARGIN = 10

/** The weighted fit before blockers and the role cap: what the weights alone say. */
export function weightedFit(m: MatchResult): number {
  const b = m.breakdown
  return Math.min(100, b.skills + b.location + b.level + b.pay + b.japanese)
}

/** Count each blocker over scored postings (all blockers listed, zeros included). */
export function blockerCoverage(scored: ScoredPosting[]): BlockerCount[] | null {
  if (scored.some((p) => !p.match)) return null
  return MATCH_BLOCKERS.map((blocker) => {
    const hit = scored.filter((p) => p.match!.blockers.includes(blocker))
    return {
      blocker,
      fired: hit.length,
      firedOnApply: hit.filter((p) => p.label === 'apply').length,
      redundant: hit.filter((p) => weightedFit(p.match!) < APPLY_THRESHOLD).length,
      redundantNear: hit.filter((p) => {
        const fit = weightedFit(p.match!)
        return fit < APPLY_THRESHOLD && fit >= APPLY_THRESHOLD - NEAR_THRESHOLD_MARGIN
      }).length,
    }
  })
}

export function parseLabelSample(raw: unknown): LabelSample {
  return labelSampleSchema.parse(raw)
}

function toJob(p: LabelledPosting): Job {
  return {
    id: p.id,
    source: 'manual',
    title: p.title,
    company: p.company,
    location: p.location,
    remote: p.remote,
    description: p.description,
    url: p.url,
    salaryMin: p.salaryMin,
    salaryMax: p.salaryMax,
    salaryPredicted: false,
    contractType: null,
    postedAt: '',
  }
}

export type AgreementOptions = {
  base?: Profile
  /** 'labeling' uses each posting's stored labelingScore (all must have one). */
  scorer?: 'current' | 'labeling'
  ks?: number[]
}

export function labelAgreement(sample: LabelSample, opts: AgreementOptions = {}): AgreementReport {
  const { base = DEFAULT_PROFILE, scorer = 'current', ks = [5, 10] } = opts
  const profile: Profile = { ...base, ...sample.profile }
  const scored: ScoredPosting[] = sample.postings.map((p) => {
    if (scorer === 'current') {
      const match = scoreJob(toJob(p), profile)
      return { ...p, score: match.score, match }
    }
    if (p.labelingScore === undefined) throw new Error(`${p.id}: no labelingScore`)
    return { ...p, score: p.labelingScore, match: null }
  })
  const applies = scored.filter((p) => p.label === 'apply')
  const skips = scored.filter((p) => p.label === 'skip')

  let correct = 0
  let ties = 0
  const wrongPairs: AgreementReport['wrongPairs'] = []
  for (const a of applies) {
    for (const s of skips) {
      if (a.score > s.score) correct++
      else {
        if (a.score === s.score) ties++
        wrongPairs.push({ apply: a, skip: s, gap: s.score - a.score })
      }
    }
  }
  wrongPairs.sort((x, y) => y.gap - x.gap || x.apply.id.localeCompare(y.apply.id) || x.skip.id.localeCompare(y.skip.id))
  const total = applies.length * skips.length

  let iTotal = 0
  let iCorrect = 0
  for (let i = 0; i < scored.length; i++) {
    for (let j = i + 1; j < scored.length; j++) {
      const [a, b] = [scored[i], scored[j]]
      if (a.interest === undefined || b.interest === undefined || a.interest === b.interest) continue
      iTotal++
      const [hi, lo] = a.interest > b.interest ? [a, b] : [b, a]
      if (hi.score > lo.score) iCorrect++
    }
  }

  const misclassified = scored.filter((p) => p.score >= APPLY_THRESHOLD !== (p.label === 'apply'))

  return {
    n: scored.length,
    apply: applies.length,
    skip: skips.length,
    auc: total ? (correct + ties / 2) / total : null,
    pairs: { total, correct, ties, wrong: total - correct - ties, agreement: total ? correct / total : null },
    interestPairs: { total: iTotal, correct: iCorrect, agreement: iTotal ? iCorrect / iTotal : null },
    threshold: APPLY_THRESHOLD,
    accuracy: (scored.length - misclassified.length) / scored.length,
    precision: ks.map((k) => ({ k, value: precisionAt(rank(scored.map((p) => ({ id: p.id, score: p.score, relevant: p.label === 'apply' }))), k) })),
    scorer,
    misclassified,
    wrongPairs,
    blockerCoverage: blockerCoverage(scored),
    withSalary: scored.filter((p) => p.salaryMin !== null || p.salaryMax !== null).length,
    noSalaryBecause: noSalaryCounts(scored),
    scored,
  }
}

function noSalaryCounts(scored: ScoredPosting[]): AgreementReport['noSalaryBecause'] {
  const reasons = scored.filter((p) => p.salaryMin === null && p.salaryMax === null).map((p) => noSalaryReason(p.description))
  return {
    usdOnly: reasons.filter((r) => r === 'usd-only').length,
    partTimeNoHours: reasons.filter((r) => r === 'part-time-no-hours').length,
  }
}

/** "3 of them only USD, 1 part-time with no hours", or '' when both are zero. */
export function noSalaryNote(r: Pick<AgreementReport, 'noSalaryBecause'>): string {
  const { usdOnly, partTimeNoHours } = r.noSalaryBecause
  const parts = [usdOnly ? `${usdOnly} only in USD` : '', partTimeNoHours ? `${partTimeNoHours} part-time hourly with no hours` : ''].filter(Boolean)
  return parts.length ? `no salary because pay is ${parts.join(', ')}` : ''
}

const f2 = (x: number | null) => (x === null ? 'n/a' : x.toFixed(2))
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')

function breakdown(m: MatchResult | null): string {
  if (!m) return 'labelling-time score (no breakdown)'
  const b = m.breakdown
  const parts = `skills ${b.skills}, location ${b.location}, level ${b.level}, pay ${b.pay}` + (b.japanese ? `, Japanese +${b.japanese}` : '')
  const cap = b.roleCap ? `, role cap ${b.roleCap}` : ''
  return m.blockers.length ? `${parts}; blockers: ${m.blockers.join(', ')} (${b.penalty}${cap})` : parts
}

/** Markdown report. `maxPairs` limits the wrongly ordered pairs listed (all are counted). */
export function agreementMarkdown(r: AgreementReport, opts: { source: string; date: string; maxPairs?: number }): string {
  const maxPairs = opts.maxPairs ?? 20
  const lines = [
    '# Owner label agreement',
    '',
    `Source: \`${opts.source}\` · ${r.scorer === 'current' ? `scored with the current scorer on ${opts.date}` : 'scores shown at labelling time'} · ${r.n} postings (${r.apply} apply, ${r.skip} skip)`,
    '',
    '| Metric | Value |',
    '|---|---:|',
    `| AUC (score vs. apply label, ties count half) | ${f2(r.auc)} |`,
    `| Pairwise agreement (apply scored strictly above skip) | ${f2(r.pairs.agreement)} (${r.pairs.correct}/${r.pairs.total}, ${r.pairs.ties} tied) |`,
    ...r.precision.map((p) => `| Precision@${p.k} | ${p.value.toFixed(2)} |`),
    `| Accuracy at ${r.threshold} | ${r.accuracy.toFixed(2)} (${r.n - r.misclassified.length}/${r.n}) |`,
  ]
  if (r.interestPairs.total) {
    lines.push(`| Interest pairs ordered correctly (1–5 scale) | ${f2(r.interestPairs.agreement)} (${r.interestPairs.correct}/${r.interestPairs.total}) |`)
  }
  if (r.blockerCoverage) {
    const never = r.blockerCoverage.filter((c) => c.fired === 0).map((c) => c.blocker)
    lines.push(
      '',
      '## Blocker coverage',
      '',
      `${r.withSalary} of ${r.n} postings have a posted salary.` +
        (noSalaryNote(r) ? ` Pay rule neutral on: ${noSalaryNote(r)}.` : '') +
        (never.length ? ` Never fired (untested by these labels): ${never.join(', ')}.` : ' Every blocker fired at least once.'),
      '',
      '',
      `"Redundant" counts fires on postings the weights alone already put below ${r.threshold}: a blocker whose fires are all redundant does no work on these labels. ` +
        `"Near" is the part of those within ${NEAR_THRESHOLD_MARGIN} points of ${r.threshold}: a small weight change would make the blocker decide those postings, so re-check them first.`,
      '',
      '| Blocker | Fired | On apply | Redundant | Redundant, near |',
      '|---|---:|---:|---:|---:|',
      ...r.blockerCoverage.map((c) => `| ${c.blocker} | ${c.fired} | ${c.firedOnApply} | ${c.redundant} | ${c.redundantNear} |`),
    )
  }
  lines.push('', `## Misclassified at ${r.threshold} (${r.misclassified.length})`, '')
  if (r.misclassified.length) {
    lines.push('| Posting | Label | Score | Breakdown |', '|---|---|---:|---|')
    for (const p of r.misclassified) lines.push(`| ${cell(`${p.id}: ${p.title}`)} | ${p.label} | ${p.score} | ${breakdown(p.match)} |`)
  } else lines.push('None.')
  lines.push('', `## Wrongly ordered pairs (${r.wrongPairs.length})`, '')
  if (r.wrongPairs.length) {
    lines.push('| Apply posting | Score | Skip posting | Score |', '|---|---:|---|---:|')
    for (const w of r.wrongPairs.slice(0, maxPairs)) {
      lines.push(`| ${cell(`${w.apply.id}: ${w.apply.title}`)} | ${w.apply.score} | ${cell(`${w.skip.id}: ${w.skip.title}`)} | ${w.skip.score} |`)
    }
    if (r.wrongPairs.length > maxPairs) lines.push('', `${r.wrongPairs.length - maxPairs} more not listed.`)
  } else lines.push('None.')
  lines.push('', '## All postings', '', '| Posting | Label | Interest | Score | Breakdown |', '|---|---|---:|---:|---|')
  for (const p of [...r.scored].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))) {
    lines.push(`| ${cell(`${p.id}: ${p.title}`)} | ${p.label} | ${p.interest ?? ''} | ${p.score} | ${breakdown(p.match)} |`)
  }
  return lines.join('\n') + '\n'
}
