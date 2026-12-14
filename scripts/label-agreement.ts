// Scores a file of labelled real postings with the current scorer and reports
// how well the score agrees with the labels (schema: docs/ranking-eval.md).
// Run: npm run labels:agreement -- path/to/sample20.json [--out docs/label-agreement.md]
import { readFileSync, writeFileSync } from 'node:fs'
import { agreementMarkdown, labelAgreement, parseLabelSample } from '@/lib/label-agreement'

const args = process.argv.slice(2)
const outAt = args.indexOf('--out')
const out = outAt >= 0 ? args[outAt + 1] : null
const input = args.find((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1))
if (!input) {
  console.error('usage: npm run labels:agreement -- <sample.json> [--out report.md]')
  process.exit(2)
}

const report = labelAgreement(parseLabelSample(JSON.parse(readFileSync(input, 'utf8'))))
const md = agreementMarkdown(report, { source: input.replace(/\\/g, '/'), date: new Date().toISOString().slice(0, 10) })
if (out) {
  writeFileSync(out, md)
  console.log(`wrote ${out}`)
}
console.log(
  `n=${report.n} AUC=${report.auc?.toFixed(2) ?? 'n/a'} pairwise=${report.pairs.agreement?.toFixed(2) ?? 'n/a'} accuracy@${report.threshold}=${report.accuracy.toFixed(2)}`,
)
