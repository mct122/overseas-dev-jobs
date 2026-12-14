#!/usr/bin/env node
// Build data/salary-benchmarks.json from a Job Bank open data CSV (tab separated).
// Source: "Job Postings Advertised on Canada's National Job Bank Website",
// https://open.canada.ca/data/en/dataset/ea639e28-c0fc-48bf-b5dd-b8899bd43072
// Open Government Licence - Canada.
//
// Usage: node scripts/build-salary-benchmarks.mjs <file.csv> <label, e.g. "November 2026"> [out.json]
import { closeSync, createReadStream, openSync, readSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { summarise, TECH_NOCS, toAnnual } from './salary-lib.mjs'

const [file, label, out = 'data/salary-benchmarks.json'] = process.argv.slice(2)
if (!file || !label) {
  console.error('Usage: node scripts/build-salary-benchmarks.mjs <file.csv> <label> [out.json]')
  process.exit(1)
}

// Job Bank publishes the files as UTF-16LE with a byte order mark.
function detectEncoding(path) {
  const fd = openSync(path, 'r')
  const bom = Buffer.alloc(2)
  readSync(fd, bom, 0, 2, 0)
  closeSync(fd)
  return bom[0] === 0xff && bom[1] === 0xfe ? 'utf16le' : 'utf8'
}

const rl = createInterface({ input: createReadStream(file, detectEncoding(file)), crlfDelay: Infinity })
let header = null
const buckets = new Map() // key: `${scope}|${noc}` -> number[]
// One ad is listed once per work location; count it once per scope.
const seen = new Set()
let rows = 0
let duplicates = 0

for await (const line of rl) {
  const cells = line.split('\t')
  if (!header) {
    header = Object.fromEntries(cells.map((h, i) => [h.replace(/^﻿/, '').trim(), i]))
    continue
  }
  rows++
  const noc = cells[header['NOC21 Code']]?.trim()
  if (!TECH_NOCS[noc]) continue
  const annual = toAnnual(
    Number(cells[header['Salary Minimum']]),
    Number(cells[header['Salary Maximum']]),
    cells[header['Salary Per']]?.trim(),
  )
  if (annual === null) continue
  const province = cells[header['Province/Territory']]?.trim()
  const adKey = [
    noc,
    cells[header['Original Job Title']],
    cells[header['First Posting Date']],
    cells[header['Salary Minimum']],
    cells[header['Salary Maximum']],
  ].join('|')
  for (const scope of ['Canada', province === 'British Columbia' ? 'British Columbia' : null]) {
    if (!scope) continue
    if (seen.has(`${scope}|${adKey}`)) {
      duplicates++
      continue
    }
    seen.add(`${scope}|${adKey}`)
    const key = `${scope}|${noc}`
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key).push(annual)
  }
}

const benchmarks = [...buckets.entries()]
  .map(([key, values]) => {
    const [scope, noc] = key.split('|')
    return { scope, noc, occupation: TECH_NOCS[noc], ...summarise(values) }
  })
  .filter((b) => b.count >= 5)
  .sort((a, b) => a.scope.localeCompare(b.scope) || a.noc.localeCompare(b.noc))

await writeFile(
  out,
  JSON.stringify(
    {
      source: "Job Bank open data: Job Postings Advertised on Canada's National Job Bank Website",
      sourceUrl: 'https://open.canada.ca/data/en/dataset/ea639e28-c0fc-48bf-b5dd-b8899bd43072',
      licence: 'Open Government Licence - Canada',
      licenceUrl: 'https://open.canada.ca/en/open-government-licence-canada',
      period: label,
      note: 'Annual CAD, midpoint of each posted range. Hourly pay is converted at 2,080 hours a year. Postings without a salary are skipped, and an ad listed for several locations counts once.',
      benchmarks,
    },
    null,
    2,
  ) + '\n',
)
console.log(`Read ${rows} rows (${duplicates} repeated locations skipped), wrote ${benchmarks.length} benchmarks to ${out}`)
