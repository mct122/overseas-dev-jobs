// Agreement between the match score and a person's own apply/skip labels on
// real postings. Input schema and metric definitions: docs/ranking-eval.md,
// "Owner label agreement". CLI: scripts/label-agreement.ts.
import { z } from 'zod'
import { APPLY_THRESHOLD, scoreJob } from './match'
import { DEFAULT_PROFILE } from './profile'
import type { Job, MatchResult, Profile } from './types'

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
    })
    .partial()
    .optional(),
  postings: z.array(posting).min(2),
})

export type LabelSample = z.infer<typeof labelSampleSchema>
export type LabelledPosting = z.infer<typeof posting>

export type ScoredPosting = LabelledPosting & { match: MatchResult }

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
  misclassified: ScoredPosting[]
  /** Apply/skip pairs where the skip posting scores the same or higher, largest gap first. */
  wrongPairs: { apply: ScoredPosting; skip: ScoredPosting; gap: number }[]
  scored: ScoredPosting[]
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

export function labelAgreement(sample: LabelSample, base: Profile = DEFAULT_PROFILE): AgreementReport {
  const profile: Profile = { ...base, ...sample.profile }
  const scored: ScoredPosting[] = sample.postings.map((p) => ({ ...p, match: scoreJob(toJob(p), profile) }))
  const applies = scored.filter((p) => p.label === 'apply')
  const skips = scored.filter((p) => p.label === 'skip')

  let correct = 0
  let ties = 0
  const wrongPairs: AgreementReport['wrongPairs'] = []
  for (const a of applies) {
    for (const s of skips) {
      if (a.match.score > s.match.score) correct++
      else {
        if (a.match.score === s.match.score) ties++
        wrongPairs.push({ apply: a, skip: s, gap: s.match.score - a.match.score })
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
      if (hi.match.score > lo.match.score) iCorrect++
    }
  }

  const misclassified = scored.filter((p) => p.match.score >= APPLY_THRESHOLD !== (p.label === 'apply'))

  return {
    n: scored.length,
    apply: applies.length,
    skip: skips.length,
    auc: total ? (correct + ties / 2) / total : null,
    pairs: { total, correct, ties, wrong: total - correct - ties, agreement: total ? correct / total : null },
    interestPairs: { total: iTotal, correct: iCorrect, agreement: iTotal ? iCorrect / iTotal : null },
    threshold: APPLY_THRESHOLD,
    accuracy: (scored.length - misclassified.length) / scored.length,
    misclassified,
    wrongPairs,
    scored,
  }
}

const f2 = (x: number | null) => (x === null ? 'n/a' : x.toFixed(2))
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')

function breakdown(m: MatchResult): string {
  const b = m.breakdown
  const parts = `skills ${b.skills}, location ${b.location}, level ${b.level}, pay ${b.pay}` + (b.japanese ? `, Japanese +${b.japanese}` : '')
  return m.blockers.length ? `${parts}; blockers: ${m.blockers.join(', ')} (${b.penalty})` : parts
}

/** Markdown report. `maxPairs` limits the wrongly ordered pairs listed (all are counted). */
export function agreementMarkdown(r: AgreementReport, opts: { source: string; date: string; maxPairs?: number }): string {
  const maxPairs = opts.maxPairs ?? 20
  const lines = [
    '# Owner label agreement',
    '',
    `Source: \`${opts.source}\` · scored ${opts.date} · ${r.n} postings (${r.apply} apply, ${r.skip} skip)`,
    '',
    '| Metric | Value |',
    '|---|---:|',
    `| AUC (score vs. apply label, ties count half) | ${f2(r.auc)} |`,
    `| Pairwise agreement (apply scored strictly above skip) | ${f2(r.pairs.agreement)} (${r.pairs.correct}/${r.pairs.total}, ${r.pairs.ties} tied) |`,
    `| Accuracy at ${r.threshold} | ${r.accuracy.toFixed(2)} (${r.n - r.misclassified.length}/${r.n}) |`,
  ]
  if (r.interestPairs.total) {
    lines.push(`| Interest pairs ordered correctly (1–5 scale) | ${f2(r.interestPairs.agreement)} (${r.interestPairs.correct}/${r.interestPairs.total}) |`)
  }
  lines.push('', `## Misclassified at ${r.threshold} (${r.misclassified.length})`, '')
  if (r.misclassified.length) {
    lines.push('| Posting | Label | Score | Breakdown |', '|---|---|---:|---|')
    for (const p of r.misclassified) lines.push(`| ${cell(`${p.id}: ${p.title}`)} | ${p.label} | ${p.match.score} | ${breakdown(p.match)} |`)
  } else lines.push('None.')
  lines.push('', `## Wrongly ordered pairs (${r.wrongPairs.length})`, '')
  if (r.wrongPairs.length) {
    lines.push('| Apply posting | Score | Skip posting | Score |', '|---|---:|---|---:|')
    for (const w of r.wrongPairs.slice(0, maxPairs)) {
      lines.push(`| ${cell(`${w.apply.id}: ${w.apply.title}`)} | ${w.apply.match.score} | ${cell(`${w.skip.id}: ${w.skip.title}`)} | ${w.skip.match.score} |`)
    }
    if (r.wrongPairs.length > maxPairs) lines.push('', `${r.wrongPairs.length - maxPairs} more not listed.`)
  } else lines.push('None.')
  lines.push('', '## All postings', '', '| Posting | Label | Interest | Score | Breakdown |', '|---|---|---:|---:|---|')
  for (const p of [...r.scored].sort((a, b) => b.match.score - a.match.score || a.id.localeCompare(b.id))) {
    lines.push(`| ${cell(`${p.id}: ${p.title}`)} | ${p.label} | ${p.interest ?? ''} | ${p.match.score} | ${breakdown(p.match)} |`)
  }
  return lines.join('\n') + '\n'
}
