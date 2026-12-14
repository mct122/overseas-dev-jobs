// Captures the redesign review screenshots: desktop (1440 px) and phone (375 px),
// English and Japanese, device scale 1, from a production build in demo mode.
//
//   DEMO_MODE=true npm run build && node scripts/redesign-shots.mjs <outDir> [appDir]
//
// appDir: another checkout with its own build (for example `main`, for the
// "before" set); defaults to this one. Browser: installed Google Chrome, or CHROME_PATH.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const OUT = resolve(process.argv[2] ?? 'docs/ux-review/redesign-after')
const APP = resolve(process.argv[3] ?? '.')
const PORT = 3225
const BASE = `http://localhost:${PORT}`
const server = spawn(process.execPath, [join(APP, 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT)], {
  cwd: APP,
  env: { ...process.env, DEMO_MODE: 'true' },
  stdio: 'ignore',
})

const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
}

// Tracker entries for the Tracker screenshots (fictional demo jobs).
const TRACKER_PLAN = [
  ['demo-02', 'applied'],
  ['demo-06', 'interview'],
  ['demo-01', 'saved'],
  ['demo-04', 'rejected'],
]

try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${BASE}/api/config`)).ok) break
    } catch {}
    if (i > 60) throw new Error('server did not start')
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
  mkdirSync(OUT, { recursive: true })

  // Build the tracker once through the UI, then reuse its storage.
  let trackerJson
  {
    const context = await browser.newContext(DEVICES.desktop)
    await context.addInitScript(() => localStorage.setItem('odj.onboarding', JSON.stringify({ done: true })))
    const page = await context.newPage()
    await page.goto(BASE)
    for (const [id, status] of TRACKER_PLAN) {
      await page.click(`[data-job-id=${id}]`)
      await page.waitForFunction((jobId) => document.querySelector('[data-testid=job-detail]') && location.hash === `#${jobId}`, id)
      await page.click(`[data-status=${status}]`)
    }
    trackerJson = await page.evaluate(() => localStorage.getItem('odj.tracker'))
    await context.close()
  }

  async function open(device, lang, { seen = true, tracker = null } = {}) {
    const context = await browser.newContext(DEVICES[device])
    await context.addInitScript(
      ([l, s, tr]) => {
        if (sessionStorage.getItem('__init')) return
        sessionStorage.setItem('__init', '1')
        localStorage.setItem('lang', l)
        if (s) localStorage.setItem('odj.onboarding', JSON.stringify({ done: true }))
        if (tr) localStorage.setItem('odj.tracker', tr)
      },
      [lang, seen, tracker],
    )
    const page = await context.newPage()
    await page.emulateMedia({ reducedMotion: 'reduce' }) // final state at once
    return page
  }
  const ready = (page, lang) => page.waitForFunction((l) => document.documentElement.lang === l, lang)
  const settle = (page) => page.waitForTimeout(700)

  for (const lang of ['en', 'ja']) {
    for (const device of ['desktop', 'mobile']) {
      const name = (what) => join(OUT, `${what}-${device}-${lang}.png`)

      // 1. First-visit guide.
      {
        const page = await open(device, lang, { seen: false })
        await page.goto(BASE)
        await page.waitForSelector('[data-testid=onboarding]')
        await ready(page, lang)
        await settle(page)
        await page.screenshot({ path: name('first-visit') })
        await page.context().close()
      }

      // 2. Jobs with "Why this score?" open (a strong match).
      {
        const page = await open(device, lang)
        await page.goto(`${BASE}/#demo-02`)
        await ready(page, lang)
        await page.waitForSelector('[data-testid=breakdown]')
        await page.click('[data-testid=why-toggle]')
        await page.waitForSelector('[data-testid=why-panel]')
        if (device === 'mobile') await page.evaluate(() => document.querySelector('[data-testid=why]').scrollIntoView({ block: 'start' }))
        await settle(page)
        await page.screenshot({ path: name('jobs-why') })
        await page.context().close()
      }

      // 3. A job with blockers (the fictional co-op role): breakdown and blockers in view.
      {
        const page = await open(device, lang)
        await page.goto(`${BASE}/#demo-04`)
        await ready(page, lang)
        await page.waitForSelector('[data-testid=blockers]')
        if (device === 'mobile') await page.evaluate(() => document.querySelector('[data-testid=breakdown]').scrollIntoView({ block: 'start' }))
        await settle(page)
        await page.screenshot({ path: name('blockers') })
        await page.context().close()
      }

      // 4. Check a posting, filled in and checked.
      {
        const page = await open(device, lang)
        await page.goto(`${BASE}/check`)
        await ready(page, lang)
        await page.fill('input[name=title]', 'Backend Developer (Java / Spring)')
        await page.fill('input[name=company]', 'Example Co. (fictional)')
        await page.fill('input[name=location]', 'Vancouver, BC')
        await page.fill(
          'textarea[name=text]',
          'We are looking for a backend developer to build APIs with Java and Spring Boot on AWS. You have 3+ years of experience, know SQL and PostgreSQL, and write tests. Kubernetes and Kafka are a plus. Hybrid in Vancouver.',
        )
        await page.click('form button[type=submit]')
        await page.waitForSelector('[data-testid=summary]')
        if (device === 'mobile') await page.evaluate(() => document.querySelector('[data-testid=job-detail]').scrollIntoView({ block: 'start' }))
        await settle(page)
        await page.screenshot({ path: name('check') })
        await page.context().close()
      }

      // 5. Tracker with four entries, 6. Profile.
      {
        const page = await open(device, lang, { tracker: trackerJson })
        await page.goto(`${BASE}/tracker`)
        await ready(page, lang)
        await page.waitForSelector('[data-testid=tracker-list] li')
        await settle(page)
        await page.screenshot({ path: name('tracker') })
        await page.goto(`${BASE}/profile`)
        await ready(page, lang)
        await settle(page)
        await page.screenshot({ path: name('profile') })
        await page.context().close()
      }
    }
  }
  await browser.close()
  console.log(`screenshots written to ${OUT}`)
} finally {
  server.kill()
}
