// Scores a file of labelled real postings and reports how well the score
// agrees with the labels (schema and metrics: docs/ranking-eval.md).
// Run: npm run labels:agreement -- <sample.json> [--out report.md] [--at 5,6] [--scorer labeling]
//   --scorer labeling  use each posting's stored labelingScore instead of the current scorer
import { readFileSync, writeFileSync } from 'node:fs'
import { agreementMarkdown, labelAgreement, noSalaryNote, parseLabelSample } from '@/lib/label-agreement'

const args = process.argv.slice(2)
const flag = (name: string) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const input = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'))
if (!input) {
  console.error('usage: npm run labels:agreement -- <sample.json> [--out report.md] [--at 5,6] [--scorer current|labeling]')
  process.exit(2)
}
const out = flag('--out')
const scorer = flag('--scorer') === 'labeling' ? 'labeling' : 'current'
const ks = (flag('--at') ?? '5,10').split(',').map(Number).filter((k) => k > 0)

const report = labelAgreement(parseLabelSample(JSON.parse(readFileSync(input, 'utf8'))), { scorer, ks })
const md = agreementMarkdown(report, { source: input.replace(/\\/g, '/'), date: new Date().toISOString().slice(0, 10) })
if (out) {
  writeFileSync(out, md)
  console.log(`wrote ${out}`)
}
const f2 = (x: number | null) => x?.toFixed(2) ?? 'n/a'
console.log(
  `${scorer}: n=${report.n} AUC=${f2(report.auc)} pairwise=${f2(report.pairs.agreement)} (${report.pairs.ties} tied) ` +
    report.precision.map((p) => `P@${p.k}=${f2(p.value)}`).join(' ') +
    ` accuracy@${report.threshold}=${f2(report.accuracy)}`,
)
if (report.blockerCoverage) {
  console.log(
    `blockers fired (on apply, redundant, near): ` +
      report.blockerCoverage.map((c) => `${c.blocker} ${c.fired} (${c.firedOnApply}, ${c.redundant}, ${c.redundantNear})`).join(', ') +
      ` · ${report.withSalary}/${report.n} with a posted salary` +
      (noSalaryNote(report) ? ` (${noSalaryNote(report)})` : ''),
  )
}
