// Captures the README / test-report screenshots from a production build in demo mode.
// Run: DEMO_MODE=true npm run build && npm run screenshots
// Browser: installed Google Chrome, or CHROME_PATH=/path/to/chromium.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const PORT = 3219
const BASE = `http://localhost:${PORT}`
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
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
  mkdirSync('docs/evidence', { recursive: true })

  async function desktop(lang) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
    await context.addInitScript((l) => {
      localStorage.setItem('lang', l)
      localStorage.setItem('odj.onboarding', JSON.stringify({ done: true }))
    }, lang)
    return context.newPage()
  }

  for (const lang of ['en', 'ja']) {
    const page = await desktop(lang)
    await page.goto(BASE)
    await page.waitForFunction((l) => document.documentElement.lang === l, lang) // Japanese strings load on demand
    await page.click('[data-job-id]')
    await page.waitForSelector('[data-testid=summary]')
    // Let the first-view intro and the ring fill end, so the numbers are final.
    await page.waitForFunction(() => !document.querySelector('.odj-intro'))
    await page.waitForTimeout(500)
    await page.screenshot({ path: `docs/screenshot-jobs-${lang}.png` })
    await page.context().close()
  }

  const page = await desktop('en')
  await page.goto(BASE)
  const plan = [['applied', 0], ['interview', 1], ['saved', 2], ['saved', 4], ['rejected', 7]]
  for (const [status, n] of plan) {
    await page.locator('[data-job-id]').nth(n).click()
    await page.click(`[data-status=${status}]`)
  }
  await page.goto(`${BASE}/tracker`)
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'docs/screenshot-tracker.png' })
  await page.context().close()

  const check = await desktop('en')
  await check.goto(`${BASE}/check`)
  await check.fill('input[name=title]', 'Backend Developer (Java / Spring)')
  await check.fill('input[name=company]', 'Example Co. (fictional)')
  await check.fill('input[name=location]', 'Vancouver, BC')
  await check.fill(
    'textarea[name=text]',
    'We are looking for a backend developer to build APIs with Java and Spring Boot on AWS. You have 3+ years of experience, know SQL and PostgreSQL, and write tests. Kubernetes and Kafka are a plus. Hybrid in Vancouver.',
  )
  await check.click('text=Check match')
  await check.waitForSelector('[data-testid=summary]')
  await check.screenshot({ path: 'docs/screenshot-check.png' })
  await check.context().close()

  // Own resume (a fictional one): what was found, before saving.
  const resume = await desktop('en')
  await resume.goto(`${BASE}/profile`)
  await resume.fill(
    '[data-testid=resume-text]',
    'Riley Sample (fictional)\nPlatform Engineer, Vancouver, BC\nPlatform engineer with 2 years of experience running Kubernetes clusters.\nQuillfeather Systems (fictional), 2024 – Present: services in Go, Terraform, Docker and Linux on-call.',
  )
  await resume.click('[data-testid=resume-read]')
  await resume.waitForSelector('[data-testid=resume-found]')
  await (await resume.$('[data-testid=resume]')).screenshot({ path: 'docs/screenshot-resume.png' })
  await resume.context().close()

  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await phone.addInitScript(() => localStorage.setItem('odj.onboarding', JSON.stringify({ done: true })))
  await phone.goto(BASE)
  await phone.waitForSelector('[data-job-id]')
  await phone.screenshot({ path: 'docs/evidence/mobile-jobs.png' })
  await phone.goto(`${BASE}/tracker`)
  await phone.waitForTimeout(500)
  await phone.screenshot({ path: 'docs/evidence/mobile-tracker.png' })
  await browser.close()
  console.log('screenshots written to docs/')
} finally {
  server.kill()
}
