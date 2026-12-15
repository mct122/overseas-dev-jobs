import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { APPLY_THRESHOLD, BLOCKER_PENALTY, ROLE_GATE_CAP, WEIGHTS } from '@/lib/match'
import { RELIABLE_COUNT } from '@/lib/salary'
import { MATCH_BLOCKERS } from '@/lib/types'

// The README explains the score; these checks keep its numbers equal to the code.

const section = (file: string, start: string, end: string) => {
  const text = readFileSync(file, 'utf8')
  return text.slice(text.indexOf(start), text.indexOf(end, text.indexOf(start)))
}

/** Points column of the fit table: rows "| Name | 55 | ..." in order. */
const points = (md: string) => [...md.matchAll(/^\|[^|]+\|\s*\+?(\d+)\s*\|/gm)].map((m) => Number(m[1]))

describe.each([
  ['README.md', '## How the score works', '### Ranking check', 'Blocker | When', `**${APPLY_THRESHOLD} or more**`, `−${BLOCKER_PENALTY} each`, `${RELIABLE_COUNT}+ ads`, `**capped at ${ROLE_GATE_CAP}**`],
  ['README.ja.md', '## スコアの仕組み', '### ラベル付きセット', 'ブロッカー | 条件', `**${APPLY_THRESHOLD}点以上**`, `1つにつき −${BLOCKER_PENALTY}`, `${RELIABLE_COUNT}件以上`, `**${ROLE_GATE_CAP}点が上限**`],
])('%s scoring section', (file, start, end, blockerHeader, threshold, penalty, reliable, roleCap) => {
  const md = section(file, start, end)
  const [fit, blockers] = md.split(blockerHeader)

  it('lists the same fit weights as lib/match.ts', () => {
    expect(points(fit)).toEqual([WEIGHTS.skills, WEIGHTS.location, WEIGHTS.level, WEIGHTS.pay, WEIGHTS.japanese])
  })

  it('states the blocker penalty, the apply threshold and the reliable-sample size', () => {
    expect(md).toContain(threshold)
    expect(md).toContain(penalty)
    expect(md).toContain(reliable)
  })

  it('states the role-gate cap', () => {
    expect(md).toContain(roleCap)
  })

  it('has one row per blocker', () => {
    const rows = blockers.split('\n').filter((l) => /^\|(?!-)/.test(l))
    expect(rows.length).toBe(MATCH_BLOCKERS.length)
  })
})
