// Captures the review screenshots of the Jobs page's first screen on a phone
// (390 × 844, device scale 1), English and Japanese, a returning visitor (guide
// closed) and a first visit (guide open), from a production build in demo mode.
// Where the build has the phone's Filters button, also with the filters open.
//
//   DEMO_MODE=true npm run build && node scripts/phone-filters-shots.mjs <outDir> [appDir]
//
// appDir: another checkout with its own build (for example `main`, for the
// "before" set); defaults to this one. Browser: installed Google Chrome, or CHROME_PATH.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const OUT = resolve(process.argv[2] ?? 'docs/ux-review/phone-filters-after')
const APP = resolve(process.argv[3] ?? '.')
const PORT = 3227
const BASE = `http://localhost:${PORT}`
const server = spawn(process.execPath, [join(APP, 'node_modules/next/dist/bin/next'), 'start', '-p', String(PORT)], {
  cwd: APP,
  env: { ...process.env, DEMO_MODE: 'true' },
  stdio: 'ignore',
})
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }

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

  for (const lang of ['en', 'ja']) {
    for (const state of ['closed', 'guide', 'filters-open']) {
      const context = await browser.newContext(PHONE)
      await context.addInitScript(
        ([l, done]) => {
          localStorage.setItem('lang', l)
          if (done) localStorage.setItem('odj.onboarding', JSON.stringify({ done: true }))
        },
        [lang, state !== 'guide'],
      )
      const page = await context.newPage()
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto(BASE)
      await page.waitForFunction((l) => document.documentElement.lang === l, lang)
      await page.waitForSelector('[data-job-id]')
      if (state === 'filters-open') {
        const toggle = await page.$('[data-testid=filters-toggle]')
        if (!toggle) {
          await context.close()
          continue
        }
        await toggle.click()
      }
      await page.waitForTimeout(700)
      await page.screenshot({ path: join(OUT, `jobs-390-${lang}-${state}.png`) })
      await context.close()
    }
  }
  await browser.close()
} finally {
  server.kill()
}
