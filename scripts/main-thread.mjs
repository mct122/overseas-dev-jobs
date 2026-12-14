// Main-thread work per page load on a phone-sized first visit, measured in
// Chrome (no Lighthouse model): fresh browser context, 412 px, CPU slowed 4x by
// DevTools, no input, 6 s after navigation. Reports the median of N loads.
//
//   node scripts/main-thread.mjs <baseUrl> [loads] [paths, comma-separated]
//
// - task: all main-thread tasks (Chrome's TaskDuration counter)
// - script: JavaScript only (ScriptDuration)
// - layout: style and layout (RecalcStyleDuration + LayoutDuration)
// - blocking: sum over long tasks of the part above 50 ms (like TBT, but the
//   whole 6 s and observed, not simulated)
// Browser: installed Google Chrome, or CHROME_PATH.
import { chromium } from 'playwright-core'

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '')
const LOADS = Number(process.argv[3] ?? 7)
const PAGES = process.argv[4] ? process.argv[4].split(',') : ['/', '/check', '/tracker', '/profile']
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
try {
  for (const path of PAGES) {
    const rows = []
    for (let i = 0; i < LOADS; i++) {
      const context = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })
      const page = await context.newPage()
      await page.addInitScript(() => {
        window.__blocking = 0
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) window.__blocking += Math.max(0, e.duration - 50)
        }).observe({ type: 'longtask', buffered: true })
      })
      const cdp = await context.newCDPSession(page)
      await cdp.send('Performance.enable')
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      const requests = []
      page.on('request', (r) => requests.push(r.url()))
      await page.goto(base + path)
      await page.waitForTimeout(6000)
      const { metrics } = await cdp.send('Performance.getMetrics')
      const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]))
      rows.push({
        task: m.TaskDuration * 1000,
        script: m.ScriptDuration * 1000,
        layout: (m.RecalcStyleDuration + m.LayoutDuration) * 1000,
        blocking: await page.evaluate(() => window.__blocking),
        requests: requests.length,
        api: requests.filter((u) => u.includes('/api/')).map((u) => new URL(u).pathname),
      })
      await context.close()
    }
    const f = (k) => Math.round(median(rows.map((r) => r[k])))
    console.log(`${path.padEnd(9)} task ${f('task')} ms  script ${f('script')} ms  layout ${f('layout')} ms  blocking ${f('blocking')} ms  requests ${f('requests')}  api [${[...new Set(rows.flatMap((r) => r.api))].join(' ')}]`)
  }
} finally {
  await browser.close()
}
