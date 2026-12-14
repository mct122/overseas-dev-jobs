// Captures the usability-review screenshots (docs/ux-review/<phase>/) from a
// production build in demo mode, desktop (1440 px) and phone (375 px), EN and JA.
// Run: DEMO_MODE=true npm run build && node scripts/ux-review.mjs before|after [baseUrl]
// With a baseUrl (for example the public demo) no local server is started.
// Browser: installed Google Chrome, or CHROME_PATH=/path/to/chromium.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const phase = process.argv[2] ?? 'after'
const remote = process.argv[3]
const PORT = 3221
const BASE = remote ?? `http://localhost:${PORT}`
const OUT = `docs/ux-review/${phase}`
const prefix = remote ? 'prod-' : ''

const server = remote
  ? null
  : spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
      env: { ...process.env, DEMO_MODE: 'true' },
      stdio: 'ignore',
    })

const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }
const PHONE = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }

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

  /** A fresh visitor (nothing in storage) unless `seen` marks onboarding as done. */
  async function open(device, lang, { seen = false } = {}) {
    const context = await browser.newContext(device)
    await context.addInitScript(
      ([l, s]) => {
        if (sessionStorage.getItem('__init')) return
        sessionStorage.setItem('__init', '1')
        localStorage.setItem('lang', l)
        if (s) localStorage.setItem('odj.onboarding', JSON.stringify({ done: true }))
      },
      [lang, seen],
    )
    return context.newPage()
  }
  const shot = (page, name, opts = {}) => page.screenshot({ path: `${OUT}/${prefix}${name}.png`, ...opts })
  const settle = (page) => page.waitForTimeout(600)

  // 1. First visit, desktop and phone, EN and JA.
  for (const lang of ['en', 'ja']) {
    for (const [device, tag] of [
      [DESKTOP, 'desktop'],
      [PHONE, 'mobile'],
    ]) {
      const page = await open(device, lang)
      await page.goto(BASE)
      await page.waitForSelector('[data-job-id]')
      await settle(page)
      await shot(page, `first-visit-${tag}-${lang}`)
      await page.context().close()
    }
  }
  if (remote) {
    await browser.close()
    process.exit(0)
  }

  // 2. Loading state (jobs API held back for 1.5 s).
  {
    const page = await open(PHONE, 'en', { seen: true })
    await page.route('**/api/jobs**', async (route) => {
      await new Promise((r) => setTimeout(r, 1500))
      await route.continue()
    })
    await page.goto(BASE)
    await page.waitForTimeout(500)
    await shot(page, 'loading-mobile-en')
    await page.context().close()
  }

  // 3. Score explanation on a phone: open a job and scroll to the breakdown.
  for (const lang of ['en', 'ja']) {
    const page = await open(PHONE, lang, { seen: true })
    await page.goto(`${BASE}/#demo-02`)
    await page.waitForSelector('[data-testid=breakdown]')
    if (await page.$('[data-testid=why-toggle]')) {
      await page.click('[data-testid=why-toggle]')
      await page.evaluate(() => document.querySelector('[data-testid=why]').scrollIntoView({ block: 'start' }))
    } else await page.locator('[data-testid=breakdown]').scrollIntoViewIfNeeded()
    await settle(page)
    await shot(page, `why-score-mobile-${lang}`)
    await page.context().close()
  }

  // 4. Desktop detail with the breakdown in view.
  {
    const page = await open(DESKTOP, 'en', { seen: true })
    await page.goto(`${BASE}/#demo-04`)
    await page.waitForSelector('[data-testid=breakdown]')
    if (await page.$('[data-testid=why-toggle]')) await page.click('[data-testid=why-toggle]')
    await settle(page)
    await shot(page, 'detail-blocked-desktop-en')
    await page.context().close()
  }

  // 5. No results: strictest filters.
  {
    const page = await open(DESKTOP, 'en', { seen: true })
    await page.goto(BASE)
    await page.waitForSelector('[data-job-id]')
    const remoteBox = page.locator('input[type=checkbox]').first()
    await remoteBox.check()
    if (await page.$('select[name=min]')) await page.selectOption('select[name=min]', '80')
    else await page.fill('input[type=range]', '90')
    await settle(page)
    await shot(page, 'no-results-desktop-en')
    await page.context().close()
  }

  // 6. Error state.
  {
    const page = await open(PHONE, 'en', { seen: true })
    await page.route('**/api/jobs**', (route) =>
      route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ mode: 'live', jobs: [], total: 0, error: 'upstream' }) }),
    )
    await page.goto(BASE)
    await page.waitForTimeout(800)
    await shot(page, 'error-mobile-en')
    await page.context().close()
  }

  // 7. Empty tracker and profile on a phone.
  {
    const page = await open(PHONE, 'en', { seen: true })
    await page.goto(`${BASE}/tracker`)
    await settle(page)
    await shot(page, 'tracker-empty-mobile-en')
    await page.goto(`${BASE}/profile`)
    await settle(page)
    await shot(page, 'profile-mobile-en')
    await page.context().close()
  }

  // 8. Keyboard: tab from the top of the page until the first job card.
  {
    const page = await open(DESKTOP, 'en', { seen: true })
    await page.goto(BASE)
    await page.waitForSelector('[data-job-id]')
    for (let i = 0; i < 12; i++) await page.keyboard.press('Tab')
    await settle(page)
    await shot(page, 'keyboard-12-tabs-desktop-en')
    await page.context().close()
  }

  // 9. After-only flows (onboarding, saved/hidden).
  if (phase === 'after') {
    const page = await open(PHONE, 'en')
    await page.goto(BASE)
    await page.waitForSelector('[data-testid=onboarding]')
    await settle(page)
    await shot(page, 'onboarding-step1-mobile-en')
    await page.click('[data-testid=onboarding-next]')
    await settle(page)
    await shot(page, 'onboarding-step2-mobile-en')
    await page.click('[data-testid=onboarding-next]')
    await settle(page)
    await shot(page, 'onboarding-step3-mobile-en')
    await page.context().close()

    const ja = await open(DESKTOP, 'ja')
    await ja.goto(BASE)
    await ja.waitForSelector('[data-testid=onboarding]')
    await settle(ja)
    await shot(ja, 'onboarding-step1-desktop-ja')
    await ja.context().close()

    const hidden = await open(DESKTOP, 'en', { seen: true })
    await hidden.goto(BASE)
    await hidden.waitForSelector('[data-job-id]')
    await hidden.click('li:has([data-job-id=demo-04]) [data-action=hide]')
    await settle(hidden)
    await shot(hidden, 'hide-undo-desktop-en')
    await hidden.context().close()
  }

  await browser.close()
  console.log(`screenshots written to ${OUT}/`)
} finally {
  server?.kill()
}
