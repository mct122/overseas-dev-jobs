// Runs the scripted first-time task test (tests/e2e/task-test.mjs) on a
// production build in demo mode and writes the counts as JSON.
// Run: DEMO_MODE=true npm run build && node scripts/task-test.mjs <out.json> [baseUrl]
// Browser: installed Google Chrome, or CHROME_PATH=/path/to/chromium.
import { execSync, spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { runTaskTest } from '../tests/e2e/task-test.mjs'

const out = process.argv[2]
const remote = process.argv[3]
const PORT = 3223
const BASE = remote ?? `http://localhost:${PORT}`

const server = remote
  ? null
  : spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
      env: { ...process.env, DEMO_MODE: 'true' },
      stdio: 'ignore',
    })

try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${BASE}/api/config`)).ok) break
    } catch {}
    if (i > 60) throw new Error('server did not start')
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
  const results = await runTaskTest(browser, BASE)
  await browser.close()
  for (const r of results) {
    const b = r.best
    console.log(`${r.name.padEnd(32)} ${r.device.padEnd(8)} ${b ? `${b.steps} steps, ${b.deadEnds} dead ends, ${b.pageChanges} page changes (${b.path})` : 'NOT REACHED'}`)
  }
  if (out) {
    writeFileSync(out, JSON.stringify({ date: new Date().toLocaleDateString('sv-SE'), commit: execSync('git rev-parse --short HEAD').toString().trim(), base: remote ? BASE : 'local demo build', results }, null, 2) + '\n')
    console.log(`wrote ${out}`)
  }
} finally {
  server?.kill()
}
