// Captures the review screenshots of the line above the job list: desktop
// (1440 px) and phone (375 px), English and Japanese, a first-time visitor (no
// profile of their own) and a visitor with their own profile, device scale 1,
// from a production build in demo mode.
//
//   DEMO_MODE=true npm run build && node scripts/list-toolbar-shots.mjs <outDir> [appDir]
//
// appDir: another checkout with its own build (for example `main`, for the
// "before" set); defaults to this one. Browser: installed Google Chrome, or CHROME_PATH.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const OUT = resolve(process.argv[2] ?? 'docs/ux-review/list-toolbar-after')
const APP = resolve(process.argv[3] ?? '.')
const PORT = 3226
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

// A fictional profile of the visitor's own (as saved from the Profile page).
const OWN = { headline: 'Platform developer', location: 'Vancouver, BC', yearsExperience: 4, skills: ['Go', 'Kubernetes', 'Terraform', 'Docker', 'Linux'], languages: ['Japanese', 'English'], openToRemote: true, minSalary: 90000, citizenOrPR: false, openToSenior: false }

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

  for (const device of ['desktop', 'mobile']) {
    for (const lang of ['en', 'ja']) {
      for (const who of ['first-visit', 'own-profile']) {
        const context = await browser.newContext(DEVICES[device])
        await context.addInitScript(
          ([l, own]) => {
            localStorage.setItem('lang', l)
            localStorage.setItem('odj.onboarding', JSON.stringify({ done: true }))
            if (own) localStorage.setItem('odj.profile', own)
          },
          [lang, who === 'own-profile' ? JSON.stringify(OWN) : null],
        )
        const page = await context.newPage()
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto(BASE)
        await page.waitForFunction((l) => document.documentElement.lang === l, lang)
        await page.waitForSelector('[data-job-id]')
        await page.waitForTimeout(700)
        await page.screenshot({ path: join(OUT, `${who}-${device}-${lang}.png`) })
        await context.close()
      }
    }
  }
  await browser.close()
} finally {
  server.kill()
}
