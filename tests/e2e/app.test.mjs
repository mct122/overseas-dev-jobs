// End-to-end checks against a production build in demo mode.
// Run: npm run build && npm run test:e2e   (starts `next start` itself)
// Browser: installed Google Chrome, or CHROME_PATH=/path/to/chromium.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { CEILINGS, runTaskTest } from './task-test.mjs'

const PORT = 3217
const BASE = `http://localhost:${PORT}`
let server
let browser

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/api/config`)).ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('server did not start')
}

before(async () => {
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    env: { ...process.env, DEMO_MODE: 'true' },
    stdio: 'ignore',
  })
  await waitForServer()
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
})

after(async () => {
  await browser?.close()
  server?.kill()
})

/** A context for a returning visitor: the first-visit guide is already done (it has its own tests below). */
async function newContext(options = {}, { guideDone = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, ...options })
  if (guideDone) await context.addInitScript(() => localStorage.setItem('odj.onboarding', JSON.stringify({ done: true })))
  return context
}

async function newPage(options, flags) {
  return (await newContext(options, flags)).newPage()
}

/**
 * In demo mode the default list is in the HTML, so nothing is fetched at
 * startup. Cases about fetching (errors, skeletons, live data) run a search:
 * the same request and states a live-mode page load goes through.
 */
async function searchAgain(page, what = 'developer') {
  await page.waitForSelector('[data-job-id]')
  await page.fill('input[name=what]', what)
  await page.press('input[name=what]', 'Enter')
}

const scores = (page) =>
  page.$$eval('[data-testid=job-list] [data-testid=score]', (els) => els.map((e) => Number(e.textContent)))

test('jobs load in demo mode, ranked by match, with a summary', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  const s = await scores(page)
  assert.equal(s.length, 12)
  assert.deepEqual(s, [...s].sort((a, b) => b - a))
  // One short visible badge; the full sentence is for screen readers.
  assert.equal(await page.evaluate(() => document.querySelector('[data-testid=mode-banner] > span').firstChild.textContent), 'Demo')
  assert.match(await page.textContent('[data-testid=mode-banner]'), /Demo mode/)
  assert.ok((await page.$$('[data-testid=matched-skills] li')).length > 0)
  assert.ok(await page.isVisible('[data-testid=benchmark]'))
  await page.context().close()
})

test('selecting a job shows its detail and keeps it in the URL', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.click('[data-job-id=demo-06]')
  await page.waitForFunction(() => document.querySelector('[data-testid=job-detail] h2')?.textContent?.includes('Bilingual'))
  assert.match(page.url(), /#demo-06$/)
  assert.match(await page.textContent('[data-testid=job-detail]'), /Japanese is a plus/)
  await page.reload()
  await page.waitForFunction(() => document.querySelector('[data-testid=job-detail] h2')?.textContent?.includes('Bilingual'))
  await page.context().close()
})

test('blockers and the salary reference label are shown with the score', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.click('[data-job-id=demo-04]')
  await page.waitForFunction(() => document.querySelector('[data-testid=job-detail] h2')?.textContent?.includes('Co-op'))
  const blockers = await page.$$eval('[data-testid=blockers] [data-blocker]', (els) => els.map((e) => e.getAttribute('data-blocker')))
  assert.deepEqual(blockers, ['studentRole', 'pay'])
  assert.match(await page.textContent('[data-testid=blockers]'), /−\s*40 Internship or co-op role/)
  // Blockers are always on screen (not behind "Why this score?"), next to the score parts, in the warning colour.
  assert.ok(await page.isVisible('[data-testid=breakdown] [data-testid=blockers]'))
  assert.equal(await page.$eval('[data-testid=blockers]', (el) => getComputedStyle(el).color), 'rgb(194, 65, 12)')
  // Software developers in BC: fewer than 30 ads, so the range is reference only.
  assert.equal(await page.getAttribute('[data-testid=benchmark-count]', 'data-quality'), 'reference')
  assert.match(await page.textContent('[data-testid=benchmark-count]'), /Reference only: \d+ BC ads \(under 30\)/)
  // DevOps in BC has 30+ ads.
  await page.click('[data-job-id=demo-09]')
  await page.waitForFunction(() => document.querySelector('[data-testid=job-detail] h2')?.textContent?.includes('DevOps'))
  assert.equal(await page.getAttribute('[data-testid=benchmark-count]', 'data-quality'), 'reliable')
  assert.equal(await page.$('[data-testid=blockers]'), null)
  await page.context().close()
})

test('language toggle switches to Japanese and is remembered', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  await page.click('[data-lang=ja]')
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === '求人')
  await page.waitForFunction(() => /[ぁ-んァ-ン一-龥]/.test(document.querySelector('[data-testid=summary]')?.textContent ?? ''))
  assert.equal(await page.getAttribute('html', 'lang'), 'ja')
  await page.reload()
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === '求人')
  await page.click('[data-lang=en]')
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'Jobs')
  await page.context().close()
})

test('page weight: Tracker and Profile start without motion code, and Japanese strings load only when chosen', async () => {
  const page = await newPage({ viewport: { width: 412, height: 823 } })
  const scripts = []
  page.on('response', async (res) => {
    if (res.request().resourceType() === 'script') scripts.push(await res.text().catch(() => ''))
  })
  const loaded = (needle) => scripts.some((s) => s.includes(needle))
  const MOTION_CODE = 'transformPerspective' // a motion-dom string that survives minification
  const JA_STRING = '応募管理' // "Tracker" in the Japanese dictionary
  // The JavaScript a page needs to start (the scripts in its HTML; links prefetch other pages later).
  const startupJs = async (path) => {
    const html = await (await fetch(BASE + path)).text()
    const tags = (html.match(/<script\b[^>]*>/g) ?? []).filter((tag) => !/nomodule/i.test(tag))
    const srcs = tags.map((tag) => tag.match(/src="([^"]+\.js)"/)?.[1]).filter(Boolean)
    return Promise.all(srcs.map(async (src) => (await fetch(BASE + src)).text()))
  }
  assert.ok((await startupJs('/')).some((s) => s.includes(MOTION_CODE)), 'the Jobs page does use motion')
  for (const path of ['/tracker', '/profile']) {
    const js = await startupJs(path)
    assert.ok(js.length > 0)
    assert.equal(js.some((s) => s.includes(MOTION_CODE)), false, `${path} starts without motion code`)
    scripts.length = 0
    await page.goto(BASE + path)
    await page.waitForLoadState('networkidle')
    assert.equal(await page.getAttribute('html', 'data-motion'), null)
    assert.equal(loaded(JA_STRING), false, `${path} loads no Japanese strings in English`)
  }
  await page.click('[data-lang=ja]')
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === 'プロフィール')
  assert.equal(loaded(JA_STRING), true, 'Japanese strings arrive when chosen')
  await page.context().close()
})

test('startup work: the Jobs list is in the HTML; a phone fetches no job, detail or analysis until a job is opened', async () => {
  const html = await (await fetch(BASE)).text()
  assert.equal((html.match(/data-job-id="/g) ?? []).length, 12, 'all 12 demo cards are server-rendered')
  assert.doesNotMatch(html, /data-testid="skeleton"/, 'no skeletons when the list is already there')

  const page = await newPage({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true })
  const requests = []
  page.on('request', (r) => requests.push(new URL(r.url()).pathname))
  await page.goto(BASE)
  await page.waitForLoadState('networkidle')
  for (const path of ['/api/jobs', '/api/config', '/api/analyze']) assert.equal(requests.includes(path), false, `no ${path} at startup on a phone`)
  assert.equal(await page.$('[data-testid=job-detail]'), null, 'the hidden detail is not rendered on a phone')
  await page.click('[data-job-id=demo-01]')
  await page.waitForSelector('[data-testid=summary]')
  assert.ok(requests.includes('/api/analyze'), 'the analysis runs once a job is opened')
  await page.context().close()
})

test('phone: opening a job after a search keeps the search results', async () => {
  const page = await newPage({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true })
  await page.goto(BASE)
  await page.waitForLoadState('networkidle')
  const all = await page.$$eval('[data-job-id]', (els) => els.length)
  await page.fill('input[name=what]', 'react')
  await Promise.all([page.waitForResponse((r) => r.url().includes('/api/jobs?what=react')), page.press('input[name=what]', 'Enter')])
  // Skeletons replace the cards while the search runs: wait for the new cards, not for the gap.
  await page.waitForFunction((n) => {
    const cards = document.querySelectorAll('[data-job-id]').length
    return cards > 0 && cards < n
  }, all)
  const found = await page.$$eval('[data-job-id]', (els) => els.map((el) => el.dataset.jobId))
  assert.ok(found.length > 0 && found.length < all, 'the search narrows the list')
  const requests = []
  page.on('request', (r) => requests.push(new URL(r.url()).pathname))
  await page.click(`[data-job-id=${found[0]}]`)
  await page.waitForSelector('[data-testid=summary]')
  await page.waitForLoadState('networkidle')
  assert.equal(requests.includes('/api/jobs'), false, 'the default search is not fetched over the results')
  await page.context().close()
})

test('returning visitor with their own filters: the prerendered list is hidden until re-ranked, with no layout shift', async () => {
  const context = await newContext()
  await context.addInitScript(() => localStorage.setItem('odj.list', JSON.stringify({ q: 'developer', where: 'Vancouver', remote: true, min: 0, sort: 'match', view: 'all' })))
  const page = await context.newPage()
  await page.addInitScript(() => {
    window.__cls = 0
    window.__hiddenAtStart = null
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value
    }).observe({ type: 'layout-shift', buffered: true })
    document.addEventListener('DOMContentLoaded', () => {
      const list = document.querySelector('[data-testid=job-list]')
      window.__hiddenAtStart = list ? getComputedStyle(list).visibility : null
    })
  })
  await page.goto(BASE)
  await page.waitForFunction(() => !('listWait' in document.documentElement.dataset))
  assert.equal(await page.evaluate(() => window.__hiddenAtStart), 'hidden', 'the default ranking is never shown')
  assert.equal(await page.isChecked('input[name=remote]'), true)
  assert.equal(await page.isVisible('[data-testid=job-list]'), true)
  await page.waitForTimeout(300)
  assert.ok((await page.evaluate(() => window.__cls)) < 0.01, 'no layout shift while re-ranking')
  await context.close()
})

test('saving a job puts it in the tracker', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.click('[data-job-id=demo-02]')
  await page.click('[data-status=applied]')
  await page.goto(`${BASE}/tracker`)
  await page.waitForSelector('[data-testid=tracker-list] li')
  assert.match(await page.textContent('[data-testid=tracker-list]'), /Full-Stack Developer \(Java \/ React\)/)
  assert.equal(await page.textContent('[data-count=applied]'), '1')
  await page.context().close()
})

test('editing the profile changes the scores', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  const before = (await scores(page)).reduce((a, b) => a + b, 0)
  await page.goto(`${BASE}/profile`)
  for (const name of ['Go', 'Kubernetes', 'Terraform', 'GCP', 'Swift']) {
    await page.click(`[data-testid=skill-picker] button:text-is("${name}")`)
  }
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  const afterSum = (await scores(page)).reduce((a, b) => a + b, 0)
  assert.ok(afterSum > before, `expected scores to rise (${before} -> ${afterSum})`)
  await page.context().close()
})

test('no request goes to Anthropic or Adzuna in demo mode', async () => {
  const page = await newPage()
  const external = []
  page.on('request', (r) => {
    if (/anthropic|adzuna\.com\/v1/.test(r.url())) external.push(r.url())
  })
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  assert.deepEqual(external, [])
  await page.context().close()
})

test('mobile layout has no horizontal scroll', async () => {
  const context = await newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  for (const path of ['/', '/check', '/tracker', '/profile']) {
    await page.goto(BASE + path)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(overflow <= 1, `${path} overflows by ${overflow}px`)
  }
  await context.close()
})

test('basic accessibility: names, landmarks, keyboard search', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  const unnamed = await page.$$eval('button, a, input, select, textarea', (els) =>
    els
      .filter((e) => {
        const name = e.getAttribute('aria-label') || e.textContent?.trim() || e.getAttribute('placeholder') || e.closest('label')?.textContent?.trim()
        return !name
      })
      .map((e) => e.outerHTML.slice(0, 80)),
  )
  assert.deepEqual(unnamed, [])
  assert.ok(await page.$('main'))
  assert.ok(await page.$('nav[aria-label=Main]'))
  assert.ok(await page.$('form[role=search]'))
  // Keyboard only: type a keyword and press Enter.
  await page.focus('input[name=what]')
  await page.keyboard.press('Control+A')
  await page.keyboard.type('kubernetes')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=job-list] > li').length === 2)
  await page.context().close()
})

test('shows an error message when the job API fails', async () => {
  const page = await newPage()
  await page.route('**/api/jobs**', (route) =>
    route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ mode: 'live', jobs: [], total: 0, error: 'upstream' }) }),
  )
  await page.goto(BASE)
  await searchAgain(page)
  await page.waitForSelector('text=Could not load jobs')
  await page.context().close()
})

test('live analysis waits for a click before calling Claude', async () => {
  const page = await newPage()
  const analyzeCalls = []
  await page.route('**/api/config', (route) => route.fulfill({ json: { jobs: 'demo', analysis: 'claude' } }))
  await page.route('**/api/analyze', (route) => {
    analyzeCalls.push(route.request().postDataJSON())
    return route.fulfill({
      json: {
        mode: 'claude',
        model: 'claude-opus-5-5',
        analysis: { summary: 'Mocked Claude summary.', mustHaves: ['React'], niceToHaves: [], fit: ['TypeScript'], gaps: [], questions: ['Visa?'] },
      },
    })
  })
  await page.goto(BASE)
  await page.waitForSelector('text=Analyze with Claude')
  await page.waitForTimeout(500)
  assert.equal(analyzeCalls.length, 0, 'no call before the click')
  await page.click('text=Analyze with Claude')
  await page.waitForSelector('text=Mocked Claude summary.')
  assert.equal(analyzeCalls.length, 1)
  assert.equal(analyzeCalls[0].lang, 'en')
  assert.ok(Array.isArray(analyzeCalls[0].profile.skills))
  assert.match(await page.textContent('[data-testid=analysis]'), /Written by claude-opus-5-5/)
  await page.context().close()
})

test('filters: remote only and minimum match', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  await page.check('text=Remote only')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=job-list] > li').length === 2)
  await page.uncheck('text=Remote only')
  await page.selectOption('select[name=min]', '80')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=job-list] > li').length < 12)
  const s = await scores(page)
  assert.ok(s.length > 0 && s.every((x) => x >= 80))
  await page.context().close()
})

test('demo labels its jobs as fictional samples on every page, with no Adzuna credit (EN and JA)', async () => {
  for (const [lang, label, one] of [['en', 'Sample jobs (fictional)', 'Sample job (fictional)'], ['ja', 'サンプル求人（架空）', 'サンプル求人（架空）']]) {
    const context = await newContext()
    await context.addInitScript((l) => localStorage.setItem('lang', l), lang)
    const page = await context.newPage()
    for (const path of ['/', '/check', '/tracker', '/profile']) {
      await page.goto(BASE + path)
      await page.waitForFunction((l) => document.documentElement.lang === l, lang)
      await page.waitForFunction((t) => document.querySelector('[data-testid=jobs-source]')?.textContent === t, label)
      assert.ok(await page.isVisible('[data-testid=jobs-source]'), `${lang} ${path}`)
      assert.equal(await page.locator('[data-testid=adzuna-attribution]').count(), 0, `${lang} ${path}`)
      assert.doesNotMatch(await page.textContent('body'), /adzuna/i, `${lang} ${path}`)
    }
    // The open demo posting says it is a sample too.
    await page.goto(BASE)
    await page.waitForSelector('[data-testid=summary]')
    assert.equal(await page.textContent('[data-testid=job-detail] [data-testid=job-source]'), one)
    await context.close()
  }
})

test('a live Adzuna posting (API mocked) carries the Adzuna attribution link; a board posting does not', async () => {
  const page = await newPage()
  const job = (id, source, title) => ({ id, source, title, company: 'Maple', location: 'Vancouver, BC', remote: false, description: 'React and Java', url: `https://example.com/${id}`, salaryMin: null, salaryMax: null, salaryPredicted: false, contractType: null, postedAt: '2026-12-10T00:00:00Z' })
  await page.route('**/api/jobs**', (route) =>
    route.fulfill({
      json: {
        mode: 'live',
        query: { what: 'developer', where: 'Vancouver', refresh: false },
        jobs: [job('adzuna-1', 'adzuna', 'Platform Engineer'), job('ashby-maple-2', 'ashby', 'Frontend Engineer')],
        total: 2,
        fetchedAt: '2026-12-14T08:00:00Z',
        sources: { boards: { companies: 11, failed: [] }, adzuna: { status: 'ok', used: 3, limit: 25 } },
      },
    }),
  )
  await page.goto(BASE)
  await searchAgain(page)
  await page.click('[data-job-id=adzuna-1]')
  const badge = page.locator('[data-testid=job-detail] [data-testid=adzuna-attribution]')
  await badge.waitFor()
  assert.equal(await badge.getAttribute('href'), 'https://www.adzuna.ca')
  assert.match(await badge.textContent(), /Jobs by\s*Adzuna/)
  await page.click('[data-job-id=ashby-maple-2]')
  await page.waitForFunction(() => /Ashby/.test(document.querySelector('[data-testid=job-detail] [data-testid=job-source]')?.textContent ?? ''))
  assert.equal(await page.locator('[data-testid=job-detail] [data-testid=adzuna-attribution]').count(), 0)
  await page.context().close()
})

test('a pasted posting is scored in the browser and can be saved', async () => {
  const page = await newPage()
  const external = []
  page.on('request', (r) => {
    if (!r.url().startsWith(BASE)) external.push(r.url())
  })
  await page.goto(`${BASE}/check`)
  await page.click('text=Check match')
  await page.waitForSelector('text=Paste the job title and the posting text first.')
  await page.fill('input[name=title]', 'Full-Stack Developer')
  await page.fill('input[name=company]', 'Acme')
  await page.fill('input[name=location]', 'Vancouver, BC')
  await page.fill('textarea[name=text]', 'Build features with React, TypeScript and Java on AWS. 3+ years of experience.')
  await page.click('text=Check match')
  await page.waitForSelector('[data-testid=job-detail]')
  assert.match(await page.textContent('[data-testid=job-source]'), /Pasted by you/)
  const matched = await page.textContent('[data-testid=matched-skills]')
  for (const skill of ['React', 'TypeScript', 'Java', 'AWS']) assert.ok(matched.includes(skill), skill)
  assert.equal(await page.$('text=View posting'), null, 'no link without a URL')
  await page.click('[data-status=saved]')
  await page.goto(`${BASE}/tracker`)
  await page.waitForSelector('text=Full-Stack Developer')
  assert.deepEqual(external, [])
  await page.context().close()
})

test('role gate: a non-development posting is capped at 20 and the blocker says why (EN and JA)', async () => {
  for (const [lang, capText] of [['en', 'Score capped at 20'], ['ja', 'スコアの上限は20点']]) {
    const context = await newContext()
    await context.addInitScript((l) => localStorage.setItem('lang', l), lang)
    const page = await context.newPage()
    await page.goto(`${BASE}/check`)
    await page.fill('input[name=title]', 'Data Analyst, Revenue & Margin')
    await page.fill('input[name=location]', 'Vancouver, BC')
    await page.fill('textarea[name=text]', 'SQL, Python, PostgreSQL, AWS and TypeScript reporting. 2+ years of experience.')
    await page.click('main form button[type=submit]')
    await page.waitForSelector('[data-testid=job-detail] [data-blocker=otherRole]')
    assert.equal(await page.textContent('[data-testid=job-detail] [data-testid=score]'), '20')
    assert.match(await page.textContent('[data-testid=role-cap]'), new RegExp(capText))
    await context.close()
  }
})

test('list cards show the top reasons next to the score, on desktop and phone, in English and Japanese', async () => {
  const expected = {
    en: { top: ['TypeScript, Python match', 'Vancouver area'], coop: 'Co-op or internship' },
    ja: { top: ['TypeScript・Pythonが一致', 'バンクーバー圏'], coop: 'Co-op・インターン' },
  }
  for (const viewport of [{ width: 1400, height: 1000 }, { width: 375, height: 812 }]) {
    for (const lang of ['en', 'ja']) {
      const context = await newContext({ viewport, isMobile: viewport.width < 768, hasTouch: viewport.width < 768 })
      await context.addInitScript((l) => localStorage.setItem('lang', l), lang)
      const page = await context.newPage()
      await page.goto(BASE)
      await page.waitForFunction((l) => document.documentElement.lang === l, lang)
      const where = `${viewport.width} px, ${lang}`
      const reasonsOf = (id) =>
        page.$$eval(`[data-job-id="${id}"] [data-testid=card-reasons] [data-reason]`, (els) => els.map((e) => e.textContent.replace(/^·/, '')))
      assert.deepEqual(await reasonsOf('demo-01'), expected[lang].top, where)
      // A blocked job leads with its blocker, in the warning colour.
      assert.equal((await reasonsOf('demo-04'))[0], expected[lang].coop, where)
      assert.match(await page.getAttribute('[data-job-id="demo-04"] [data-reason=studentRole] > span:last-child', 'class'), /text-warn/)
      // Every card has its reason line, on one line, inside the card.
      const lines = await page.$$eval('[data-testid=card-reasons]', (els) => els.map((e) => ({ h: e.getBoundingClientRect().height, sw: e.scrollWidth, w: e.parentElement.getBoundingClientRect().width })))
      assert.equal(lines.length, 12, where)
      for (const l of lines) assert.ok(l.h <= 16.5 && l.h > 0, `one line (${where}): ${l.h}`)
      await context.close()
    }
  }
  // Re-ranked in the browser (edited profile): the reasons come from the new score.
  const context = await newContext()
  await context.addInitScript(() => localStorage.setItem('odj.profile', JSON.stringify({ skills: ['Go'], yearsExperience: 3 })))
  const page = await context.newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id="demo-05"] [data-reason=skills]')
  assert.match(await page.textContent('[data-job-id="demo-05"] [data-testid=card-reasons]'), /Go match/)
  await context.close()
})

test('live list shows when it was fetched, the cache and the Adzuna allowance', async () => {
  const page = await newPage()
  const jobsCalls = []
  await page.route('**/api/jobs**', (route) => {
    jobsCalls.push(new URL(route.request().url()).searchParams.get('refresh'))
    return route.fulfill({
      json: {
        mode: 'live',
        query: { what: 'developer', where: 'Vancouver', refresh: false },
        jobs: [
          { id: 'greenhouse-maple-1', source: 'greenhouse', title: 'Software Engineer', company: 'Maple', location: 'Vancouver, BC', remote: false, description: 'React and Java', url: 'https://example.com/1', salaryMin: null, salaryMax: null, salaryPredicted: false, contractType: null, postedAt: '2026-12-10T00:00:00Z' },
        ],
        total: 1,
        fetchedAt: '2026-12-14T08:00:00Z',
        fromCache: true,
        sources: { boards: { companies: 11, failed: ['Klue'] }, adzuna: { status: 'quota', used: 25, limit: 25 } },
      },
    })
  })
  await page.goto(BASE)
  await searchAgain(page)
  await page.waitForSelector('[data-testid=fetch-status]')
  const status = await page.textContent('[data-testid=fetch-status]')
  assert.match(status, /saved copy, no API call/)
  assert.match(status, /Adzuna free calls used up/)
  assert.match(status, /Could not reach: Klue/)
  assert.match(await page.textContent('[data-testid=job-source]'), /Greenhouse/)
  await page.click('text=Refresh')
  await page.waitForTimeout(300)
  // (On a wide screen the full postings behind the prerendered cards are fetched once at startup too.)
  assert.deepEqual(jobsCalls.slice(-2), [null, '1'], 'the search, then one refresh')
  assert.equal(jobsCalls.filter((c) => c === '1').length, 1)
  await page.context().close()
})

test('score breakdown adds up and "would you apply" labels feed the ranking check', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=breakdown]')
  const parts = await page.$$eval('[data-testid=breakdown] [data-part]', (els) => els.map((e) => Number.parseInt(e.textContent, 10)))
  assert.equal(parts.length, 4)
  const top = Number(await page.textContent('[data-testid=job-detail] [data-testid=score]'))
  assert.ok(Math.abs(parts.reduce((a, b) => a + b, 0) - top) <= 5, 'parts add up to the score (Japanese bonus aside)')

  // Label the top job "yes" and the lowest job "no".
  await page.click('[data-pref=yes]')
  assert.equal(await page.getAttribute('[data-pref=yes]', 'aria-pressed'), 'true')
  const cards = await page.$$('[data-testid=job-list] [data-job-id]')
  await cards[cards.length - 1].click()
  await page.click('[data-pref=no]')

  await page.goto(`${BASE}/profile`)
  await page.waitForSelector('[data-testid=agreement]')
  assert.match(await page.textContent('[data-testid=agreement]'), /100%.*1 yes, 1 no/)

  // A minimum salary is kept and changes how pay is scored.
  await page.fill('[data-testid=min-salary]', '200000')
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=breakdown]')
  assert.equal(await page.textContent('[data-testid=breakdown] [data-part=pay]'), '0 / 15')
  await page.context().close()
})

// ---- Motion ----------------------------------------------------------------

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

/** Final-state checks for the ring, bars and chips of the open job. */
const motionState = (page) =>
  page.evaluate(() => {
    const ring = document.querySelector('[data-testid=job-detail] [data-ring-offset]')
    const track = document.querySelector('[data-testid=breakdown] [data-fill]')
    const chips = [...document.querySelectorAll('[data-testid=matched-skills] li, [data-testid=missing-skills] li')]
    const tx = new DOMMatrix(getComputedStyle(track).transform).m41
    return {
      ringOffset: Number.parseFloat(getComputedStyle(ring).strokeDashoffset),
      ringTarget: Number(ring.getAttribute('data-ring-offset')),
      barX: tx,
      barTarget: (Number(track.getAttribute('data-fill')) - 1) * track.parentElement.getBoundingClientRect().width,
      chipOpacity: chips.map((c) => Number(getComputedStyle(c).opacity)),
    }
  })

const atFinal = (s) =>
  Math.abs(s.ringOffset - s.ringTarget) < 0.5 && Math.abs(s.barX - s.barTarget) < 0.5 && s.chipOpacity.length > 0 && s.chipOpacity.every((o) => o === 1)

/** Click a job card and read the chip opacity two frames later (mid-transition). */
const clickAndSample = (page, id) =>
  page.evaluate(
    (jobId) =>
      new Promise((resolve) => {
        document.querySelector(`[data-job-id=${jobId}]`).click()
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const chip = document.querySelector('[data-testid=matched-skills] li')
            resolve(chip ? Number(getComputedStyle(chip).opacity) : null)
          }),
        )
      }),
    id,
  )

/** Toggle "Remote only" and report whether any card is mid-slide one frame later. */
const filterAndSample = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const box = [...document.querySelectorAll('input[type=checkbox]')][0]
        box.click()
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            resolve([...document.querySelectorAll('[data-testid=job-list] > li')].some((li) => getComputedStyle(li).transform !== 'none')),
          ),
        )
      }),
  )

test('motion: rings, bars and chips animate to their values within 300 ms; cards slide on filter', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  // The first view only plays the CSS intro (tested below); the motion code is not loaded before any input.
  await page.waitForFunction(() => !document.querySelector('.odj-intro'))
  assert.ok(atFinal(await motionState(page)), 'first view reaches its final values')
  assert.equal(await page.getAttribute('html', 'data-motion'), null)
  await page.keyboard.press('Shift')
  await page.waitForSelector('html[data-motion=ready]', { state: 'attached' })
  const mid = await clickAndSample(page, 'demo-06')
  assert.ok(mid !== null && mid < 1, `chips fade in (opacity ${mid} two frames after the click)`)
  await page.waitForTimeout(350)
  assert.ok(atFinal(await motionState(page)), 'final values reached within 350 ms of the click')
  await page.click('[data-job-id=demo-12]') // a lower card, so the list changes above and below it
  await page.check('text=Remote only')
  await page.uncheck('text=Remote only')
  await page.waitForTimeout(350)
  assert.equal(await filterAndSample(page), true, 'cards slide to their new place')
  await page.context().close()
})

/** The first view's CSS intro: which animations ran, with their timing, and the numbers shown. */
const introState = (page) =>
  page.evaluate(() => ({
    on: document.querySelector('.odj-intro') !== null,
    anims: document.getAnimations().filter((a) => a.animationName?.startsWith('odj-')).map((a) => {
      const t = a.effect.getTiming()
      const card = a.effect.target.closest('[data-testid=job-list] > li')
      return { name: a.animationName, delay: Number(t.delay), duration: Number(t.duration), card: card ? [...card.parentElement.children].indexOf(card) : -1 }
    }),
    numbers: [...document.querySelectorAll('[data-testid=job-list] [data-testid=score]')].map((el) => ({ label: el.getAttribute('aria-label'), text: el.textContent.trim() })),
  }))

test('first view: cards rise in turn, rings fill and numbers count up, each within 300 ms, with CSS only', async () => {
  const page = await newPage()
  await page.goto(BASE)
  const start = await introState(page)
  assert.equal(start.on, true, 'the intro class is in the first HTML')
  const names = new Set(start.anims.map((a) => a.name))
  for (const n of ['odj-rise', 'odj-ring', 'odj-count']) assert.ok(names.has(n), `${n} plays (${[...names].join(', ')})`)
  for (const a of start.anims) assert.ok(a.delay + a.duration <= 300, JSON.stringify(a))
  const rise = start.anims.filter((a) => a.name === 'odj-rise').sort((x, y) => x.card - y.card)
  assert.ok(rise.length >= 3, `cards rise: ${rise.length}`)
  for (let i = 1; i < rise.length; i++) assert.ok(rise[i].delay >= rise[i - 1].delay, `cards rise in turn: ${rise.map((r) => r.delay)}`)
  assert.ok(rise[1].delay > rise[0].delay, 'the second card waits for the first')
  assert.equal(await page.getAttribute('html', 'data-motion'), null, 'no motion code needed')
  await page.waitForFunction(() => !document.querySelector('.odj-intro'))
  const end = await introState(page)
  assert.equal(end.anims.length, 0, 'the intro is gone afterwards')
  for (const n of end.numbers) assert.ok(n.label.includes(n.text) && /^\d+$/.test(n.text), JSON.stringify(n))
  await page.context().close()
})

test('first view with reduced motion: no intro animation, the final numbers at once', async () => {
  const context = await newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(BASE)
  const now = await introState(page)
  assert.equal(now.anims.length, 0, JSON.stringify(now.anims))
  const shown = await page.evaluate(() => [...document.querySelectorAll('[data-testid=job-list] .odj-digits')].every((d) => getComputedStyle(d).display !== 'none'))
  assert.equal(shown, true, 'the digits are shown, not a counter')
  await context.close()
})

test('motion: with reduced motion the final state shows at once', async () => {
  const context = await newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=summary]')
  assert.ok(atFinal(await motionState(page)), 'final values without waiting')
  const mid = await clickAndSample(page, 'demo-06')
  assert.equal(mid, 1, 'chips are fully visible on the first frames')
  assert.ok(atFinal(await motionState(page)))
  assert.equal(await filterAndSample(page), false, 'cards jump straight to their place')
  await context.close()
})

test('motion adds no layout shift and axe finds no violations on any page', async () => {
  const page = await newPage()
  await page.addInitScript(() => {
    window.__cls = 0
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value
    }).observe({ type: 'layout-shift', buffered: true })
  })
  for (const path of ['/', '/check', '/tracker', '/profile']) {
    await page.goto(BASE + path)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(400)
    if (path === '/') assert.ok((await page.evaluate(() => window.__cls)) < 0.01, 'CLS under 0.01 on the jobs page')
    await page.addScriptTag({ content: AXE })
    const violations = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })
      return r.violations.map((v) => `${v.id} [${v.impact}] (${v.nodes.length})`)
    })
    assert.deepEqual(violations, [], `${path}: ${violations.join(', ')}`)
  }
  await page.context().close()
})

test('design: rounded cards and buttons, sentence case, no monospace UI, Japanese font only in Japanese', async () => {
  const fonts = []
  const context = await newContext()
  const page = await context.newPage()
  page.on('request', (r) => r.url().endsWith('.woff2') && fonts.push(r.url()))
  for (const path of ['/', '/check', '/tracker', '/profile']) {
    await page.goto(BASE + path)
    await page.waitForLoadState('networkidle')
    const found = await page.evaluate(() => {
      const bad = []
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el)
        if (!el.textContent?.trim() || cs.display === 'none') continue
        if (cs.textTransform === 'uppercase') bad.push(`uppercase: ${el.tagName} ${el.textContent.slice(0, 30)}`)
        if (/mono/i.test(cs.fontFamily) && el.closest('pre, code') === null) bad.push(`monospace: ${el.tagName} ${el.textContent.slice(0, 30)}`)
      }
      for (const b of document.querySelectorAll('main button[type=submit], main [data-testid=views] button')) {
        if (parseFloat(getComputedStyle(b).borderTopLeftRadius) < 999) bad.push(`square button: ${b.textContent}`)
      }
      return { bad, font: getComputedStyle(document.body).fontFamily }
    })
    assert.deepEqual(found.bad, [], path)
    assert.match(found.font, /Nunito Sans/, 'Nunito Sans for Latin text')
  }
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=pref] button')
  assert.equal(await page.$eval('[data-job-id]', (el) => getComputedStyle(el).borderTopLeftRadius), '24px', 'cards are 24px round')
  assert.equal(await page.$eval('[data-testid=pref] button', (el) => getComputedStyle(el).borderTopStyle), 'solid', '"Yes, I would" is outlined')
  assert.equal(new Set(fonts).size, 1, `English loads one font file: ${[...new Set(fonts)].join(', ')}`)
  await page.click('[data-lang=ja]')
  await page.waitForFunction(() => [...document.fonts].some((f) => f.family.includes('Noto Sans JP') && f.status === 'loaded'))
  assert.ok(new Set(fonts).size > 1, 'Noto Sans JP files arrive only once Japanese is chosen')
  await context.close()
})

// ---- First-time use (usability round) ----------------------------------------

const axeAll = async (page) => {
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: AXE })
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })
    return r.violations.map((v) => `${v.id} [${v.impact}] (${v.nodes.length})`)
  })
}
const cardIds = (page) => page.$$eval('[data-testid=job-list] [data-job-id]', (els) => els.map((e) => e.getAttribute('data-job-id')))

test('first visit: the guide explains the score, sets the profile in 3 steps and re-ranks the list', async () => {
  const page = await newPage({}, { guideDone: false })
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=onboarding][open]')
  assert.match(await page.textContent('[data-testid=onboarding]'), /0 to 100/)
  assert.equal((await page.$$('[data-testid=onboarding-bands] li')).length, 3)
  assert.match(await page.textContent('[data-testid=ranked-for]'), /sample profile/)
  const before = await cardIds(page)
  assert.deepEqual(await axeAll(page), [], 'no axe violation with the guide open')

  await page.click('[data-testid=onboarding-next]')
  await page.fill('[data-testid=onb-years]', '1')
  await page.click('[data-testid=onboarding-next]')
  await page.click('text=Clear all')
  for (const name of ['Go', 'Kubernetes', 'Terraform', 'Docker', 'Linux']) await page.click(`[data-testid=onb-skills] button:text-is("${name}")`)
  assert.match(await page.textContent('[data-testid=onboarding]'), /5 selected/)
  await page.click('[data-testid=onboarding-finish]')
  await page.waitForSelector('[data-testid=onboarding]', { state: 'detached' })

  assert.equal(await page.getAttribute('[data-score-for=me]', 'aria-pressed'), 'true', '"Scored for you" is on')
  const after = await cardIds(page)
  assert.notDeepEqual(after, before, 'the ranking follows the new profile')
  assert.equal(after[0], 'demo-09', 'the DevOps job is now first')
  const s = await scores(page)
  assert.deepEqual(s, [...s].sort((a, b) => b - a))

  // Never shown again once done; reopened on request; Esc closes it.
  await page.reload()
  await page.waitForSelector('[data-job-id]')
  await page.waitForTimeout(300)
  assert.equal(await page.$('[data-testid=onboarding]'), null)
  await page.click('[data-testid=open-guide]')
  await page.waitForSelector('[data-testid=onboarding][open]')
  await page.keyboard.press('Escape')
  await page.waitForSelector('[data-testid=onboarding]', { state: 'detached' })
  await page.context().close()
})

test('first visit: skipping keeps the sample profile and the guide stays closed', async () => {
  const page = await newPage({}, { guideDone: false })
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=onboarding][open]')
  await page.click('[data-testid=onboarding-skip]')
  await page.waitForSelector('[data-testid=onboarding]', { state: 'detached' })
  assert.match(await page.textContent('[data-testid=ranked-for]'), /sample profile/)
  await page.reload()
  await page.waitForSelector('[data-job-id]')
  await page.waitForTimeout(300)
  assert.equal(await page.$('[data-testid=onboarding]'), null)
  await page.context().close()
})

test('why this score: plain reasons and what would raise it, with a one-click fix', async () => {
  const page = await newPage()
  await page.goto(`${BASE}/#demo-02`)
  await page.waitForSelector('[data-testid=why-toggle]')
  assert.match(await page.textContent('[data-testid=verdict]'), /Worth applying: 92 out of 100 \(the apply line is 65\)/)
  assert.equal(await page.getAttribute('[data-testid=why-toggle]', 'aria-expanded'), 'false')
  await page.click('[data-testid=why-toggle]')
  assert.equal(await page.getAttribute('[data-testid=why-toggle]', 'aria-expanded'), 'true')
  const reasons = await page.textContent('[data-testid=why-reasons]')
  assert.match(reasons, /You have \d+ of the \d+ skills this posting names/)
  assert.match(reasons, /Metro Vancouver/)
  const raise = await page.textContent('[data-testid=raise]')
  assert.match(raise, /What would raise it/)
  assert.match(raise, /Have REST APIs\? \+\d+/)
  const before = Number(await page.textContent('[data-testid=job-detail] [data-testid=score]'))
  await page.click('[data-testid=raise] button:has-text("Add to my skills")')
  await page.waitForFunction((b) => Number(document.querySelector('[data-testid=job-detail] [data-testid=score]')?.textContent) > b, before)
  await page.waitForTimeout(400)
  assert.deepEqual(await axeAll(page), [], 'no axe violation with the panel open')

  // A blocked job says which blockers are about the posting.
  await page.click('[data-job-id=demo-04]')
  await page.waitForSelector('[data-testid=why-panel]') // stays open while switching jobs
  assert.match(await page.textContent('[data-testid=why]'), /Poor fit: 0 out of 100/)
  assert.match(await page.textContent('[data-testid=raise]'), /About the posting, not you: Internship or co-op role/)
  await page.context().close()
})

test('equal scores follow the stated tie-break, and the list says so in English and Japanese', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  const ids = await cardIds(page)
  const s = await scores(page)
  // The demo list has ties at 92 (demo-01 matches more skills than demo-02) and
  // at 78 (same number of matched skills; demo-11 is the newer posting).
  assert.equal(s[ids.indexOf('demo-01')], s[ids.indexOf('demo-02')])
  assert.ok(ids.indexOf('demo-01') < ids.indexOf('demo-02'))
  assert.equal(s[ids.indexOf('demo-07')], s[ids.indexOf('demo-11')])
  assert.ok(ids.indexOf('demo-11') < ids.indexOf('demo-07'))
  assert.equal((await page.textContent('[data-testid=tie-note]')).trim(), 'Same score: ordered by matched skills, then newest.')
  // The same order after a fetch from the API (not the server-rendered list).
  await searchAgain(page)
  await page.waitForSelector('[data-testid=summary]')
  assert.deepEqual(await cardIds(page), ids)
  // No ties left, no note: only the jobs at 80 and above, minus one of the 92s.
  await page.click('button[aria-label="Hide Full-Stack Developer (Java / React)"]')
  await page.selectOption('select[name=min]', '80')
  await page.waitForFunction(() => !document.querySelector('[data-testid=tie-note]'))
  // Sorted by pay, the note is not about that order.
  await page.selectOption('select[name=min]', '0')
  await page.selectOption('select[name=sort]', 'pay')
  await page.waitForFunction(() => location.search.includes('sort=pay'))
  assert.equal(await page.$('[data-testid=tie-note]'), null)
  await page.context().close()

  const ja = await newContext()
  await ja.addInitScript(() => localStorage.setItem('lang', 'ja'))
  const jaPage = await ja.newPage()
  await jaPage.goto(BASE)
  await jaPage.waitForFunction(() => document.documentElement.lang === 'ja')
  assert.match(await jaPage.textContent('[data-testid=tie-note]'), /同じスコアは、一致したスキルが多い順、次に新しい順/)
  await ja.close()
})

test('filters and sort are in the URL and survive a reload and a new visit', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  await page.check('text=Remote only')
  await page.selectOption('select[name=sort]', 'pay')
  await page.waitForFunction(() => location.search.includes('sort=pay'))
  assert.match(page.url(), /\?remote=1&sort=pay/)
  const ids = await cardIds(page)
  assert.deepEqual(ids, ['demo-05', 'demo-08'], 'remote only, highest pay first')

  await page.reload()
  await page.waitForSelector('[data-job-id]')
  assert.equal(await page.isChecked('input[name=remote]'), true)
  assert.equal(await page.inputValue('select[name=sort]'), 'pay')
  assert.deepEqual(await cardIds(page), ids)

  // A new visit without the query comes back to the same list (localStorage).
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  assert.deepEqual(await cardIds(page), ids)
  assert.match(page.url(), /remote=1/)
  await page.click('[data-testid=clear-filters]')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=job-list] [data-job-id]').length === 12)
  assert.doesNotMatch(page.url(), /remote=/)
  await page.context().close()
})

test('phone (390 and 375 px): the first job card is in the first screen, guide open or closed, English and Japanese', async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 375, height: 812 }]) {
    for (const lang of ['en', 'ja']) {
      for (const guideDone of [false, true]) {
        const context = await newContext({ viewport, isMobile: true, hasTouch: true }, { guideDone })
        await context.addInitScript((l) => localStorage.setItem('lang', l), lang)
        const page = await context.newPage()
        await page.goto(BASE)
        await page.waitForFunction((l) => document.documentElement.lang === l, lang)
        await page.waitForSelector('[data-job-id]')
        if (!guideDone) await page.waitForSelector('[data-testid=onboarding][open]')
        const where = `${viewport.width} px, ${lang}, guide ${guideDone ? 'closed' : 'open'}`
        const card = await page.$eval('[data-testid=job-list] > li:first-child', (el) => el.getBoundingClientRect().toJSON())
        assert.ok(card.top >= 0 && card.top < viewport.height, `first card starts in the first screen (${where}): top ${card.top}`)
        assert.ok(card.bottom <= viewport.height, `the whole first card is in the first screen (${where}): bottom ${card.bottom}`)
        // Search and the list header stay visible; the filters are folded.
        assert.ok(await page.isVisible('input[name=what]'), `search visible (${where})`)
        assert.ok(await page.isVisible('[data-testid=jobs-min-salary]'), `min pay visible (${where})`)
        assert.equal(await page.isVisible('[data-testid=filters]'), false, `filters folded (${where})`)
        await context.close()
      }
    }
  }
})

test('phone: filters fold behind one button that shows how many are set; open or closed, axe 0 and no layout shift', async () => {
  const context = await newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  await page.addInitScript(() => {
    window.__cls = 0
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  const toggle = page.locator('[data-testid=filters-toggle]')
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
  assert.equal(await toggle.getAttribute('aria-controls'), 'list-filters')
  assert.equal((await toggle.innerText()).trim(), 'Filters')
  assert.equal(await page.isVisible('#list-filters'), false)
  await page.waitForTimeout(300)
  assert.deepEqual(await axeAll(page), [], 'no axe violation with the filters closed')

  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
  assert.ok(await page.isVisible('#list-filters [name=remote]'))
  await page.waitForTimeout(400)
  assert.deepEqual(await axeAll(page), [], 'no axe violation with the filters open')
  await page.check('#list-filters [name=remote]')
  await page.selectOption('#list-filters select[name=sort]', 'pay')
  await page.waitForFunction(() => location.search.includes('sort=pay'))
  assert.match(await toggle.innerText(), /Filters\s*· 2/)
  assert.match(await toggle.textContent(), /\(2 changed\)/, 'screen readers hear what the number means')
  assert.ok((await page.evaluate(() => window.__cls)) < 0.01, 'opening the filters causes no layout shift')

  // The settings persist (URL and storage): a new visit starts folded, with the count.
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  assert.match(page.url(), /remote=1&sort=pay/)
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
  assert.match(await toggle.innerText(), /Filters\s*· 2/)
  assert.deepEqual(await cardIds(page), ['demo-05', 'demo-08'])
  await page.click('[data-lang=ja]')
  await page.waitForFunction(() => document.querySelector('[data-testid=filters-toggle]')?.textContent?.includes('絞り込み'))
  assert.match(await toggle.innerText(), /絞り込み\s*· 2/)
  assert.match(await toggle.textContent(), /2件変更中/)
  await context.close()

  // From 768 px up the filters are always shown and there is no button.
  for (const width of [768, 1400]) {
    const wide = await newPage({ viewport: { width, height: 1000 } })
    await wide.goto(BASE)
    await wide.waitForSelector('[data-job-id]')
    assert.equal(await wide.isVisible('[data-testid=filters-toggle]'), false, `no Filters button at ${width} px`)
    assert.ok(await wide.isVisible('[data-testid=filters] select[name=sort]'), `filters shown at ${width} px`)
    await wide.context().close()
  }
})

test('save, hide and undo, with saved and hidden lists', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  await page.click('li:has([data-job-id=demo-02]) [data-action=save]')
  await page.waitForSelector('[data-testid=toast]:has-text("Saved: Full-Stack Developer")')
  assert.equal(await page.getAttribute('li:has([data-job-id=demo-02]) [data-action=save]', 'aria-pressed'), 'true')
  assert.match(await page.textContent('[data-view=saved]'), /Saved \(1\)/)

  await page.click('li:has([data-job-id=demo-04]) [data-action=hide]')
  await page.waitForSelector('[data-testid=toast]:has-text("Hidden: Junior Software Developer")')
  assert.ok(!(await cardIds(page)).includes('demo-04'))
  await page.click('[data-testid=undo]')
  await page.waitForSelector('[data-job-id=demo-04]')

  await page.click('li:has([data-job-id=demo-04]) [data-action=hide]')
  await page.waitForFunction(() => !document.querySelector('[data-job-id=demo-04]'))
  await page.reload()
  await page.waitForSelector('[data-job-id]')
  assert.ok(!(await cardIds(page)).includes('demo-04'), 'hidden after a reload')
  await page.click('[data-view=hidden]')
  assert.deepEqual(await cardIds(page), ['demo-04'])
  await page.click('li:has([data-job-id=demo-04]) [data-action=unhide]')
  await page.waitForSelector('[data-testid=empty]:has-text("No hidden jobs")')
  await page.click('[data-testid=empty] button:has-text("Show all jobs")')
  await page.waitForSelector('[data-job-id=demo-04]')

  await page.click('[data-view=saved]')
  assert.deepEqual(await cardIds(page), ['demo-02'])
  await page.goto(`${BASE}/tracker`)
  await page.waitForSelector('[data-testid=tracker-list] li')
  assert.equal(await page.textContent('[data-count=saved]'), '1')
  await page.context().close()
})

test('counts roll their changed digits and the chosen view pill slides', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  // The motion code loads on the first input; before that the plain text is shown.
  await page.click('li:has([data-job-id=demo-02]) [data-action=save]')
  await page.waitForFunction(() => document.documentElement.dataset.motion === 'ready')
  const saved = page.locator('[data-view=saved]')
  await saved.locator('number-flow-react[aria-hidden=true]').waitFor({ state: 'attached' })
  // The button is named once, by the plain sentence; the rolling digits are hidden from screen readers.
  assert.equal(await saved.locator('.sr-only').textContent(), 'Saved (1)')
  assert.ok(await page.getByRole('button', { name: 'Saved (1)', exact: true }).isVisible())
  assert.ok(await page.locator('[data-testid=ranked-for] number-flow-react').count() >= 1, 'the job count rolls too')

  // One filled pill marks the chosen view and moves with the choice.
  const pill = '[data-testid=views] button > span[aria-hidden=true].bg-accent'
  assert.equal(await page.locator(pill).count(), 1)
  const before = await page.locator(pill).boundingBox()
  await saved.click()
  await page.waitForSelector('[data-view=saved][aria-pressed=true] > span[aria-hidden=true].bg-accent')
  await page.waitForTimeout(400)
  assert.equal(await page.locator(pill).count(), 1)
  const after = await page.locator(pill).boundingBox()
  assert.ok(after.x > before.x, `pill moved right: ${before.x} -> ${after.x}`)
  await page.context().close()

  // With reduced motion: plain text and a plain filled button, no rolling digits or sliding pill.
  const still = await newPage({ reducedMotion: 'reduce' })
  await still.goto(BASE)
  await still.waitForSelector('[data-job-id]')
  await still.click('li:has([data-job-id=demo-02]) [data-action=save]')
  await still.waitForFunction(() => document.documentElement.dataset.motion === 'ready')
  await still.waitForSelector('[data-view=saved]:has-text("Saved (1)")')
  assert.equal(await still.locator('[data-testid=views] number-flow-react, [data-testid=ranked-for] number-flow-react').count(), 0)
  assert.equal(await still.locator(pill).count(), 0)
  assert.match(await still.getAttribute('[data-view=all]', 'class'), /bg-accent/)
  await still.context().close()
})

test('no-results, empty search and error states each offer a next step', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  await page.check('text=Remote only')
  await page.selectOption('select[name=min]', '80')
  await page.waitForSelector('[data-testid=empty]')
  assert.match(await page.textContent('[data-testid=empty]'), /No jobs match these filters\..*The filters hide 12 jobs\./)
  await page.click('[data-testid=empty-clear]')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=job-list] [data-job-id]').length === 12)

  await page.fill('input[name=what]', 'cobol mainframe')
  await page.press('input[name=what]', 'Enter')
  await page.waitForSelector('[data-testid=empty]:has-text("No jobs found")')
  await page.click('text=Reset search')
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=job-list] [data-job-id]').length === 12)
  assert.equal(await page.inputValue('input[name=what]'), 'developer')
  await page.context().close()

  // Error, then a working retry.
  const err = await newPage()
  let fail = true
  await err.route('**/api/jobs**', (route) =>
    fail ? route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ mode: 'live', jobs: [], total: 0, error: 'upstream' }) }) : route.continue(),
  )
  await err.goto(BASE)
  await searchAgain(err)
  await err.waitForSelector('[data-testid=error][role=alert]')
  fail = false
  await err.click('[data-testid=error] button:has-text("Try again")')
  await err.waitForSelector('[data-job-id]')
  assert.equal(await err.$('[data-testid=error]'), null)
  await err.context().close()
})

test('loading shows card-sized skeletons, then the list without layout shift', async () => {
  const page = await newPage()
  await page.addInitScript(() => {
    window.__cls = 0
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await page.route('**/api/jobs**', async (route) => {
    await new Promise((r) => setTimeout(r, 800))
    await route.continue()
  })
  await page.goto(BASE)
  await searchAgain(page)
  await page.waitForSelector('[data-testid=skeleton]')
  const skeletonH = await page.$eval('[data-testid=skeleton]', (e) => e.getBoundingClientRect().height)
  await page.waitForSelector('[data-job-id]')
  const cardH = await page.$eval('[data-testid=job-list] > li', (e) => e.getBoundingClientRect().height)
  assert.ok(Math.abs(skeletonH - cardH) <= 2, `skeleton ${skeletonH}px vs card ${cardH}px`)
  await page.waitForTimeout(300)
  assert.ok((await page.evaluate(() => window.__cls)) < 0.01, 'CLS under 0.01 with a slow API')
  await page.context().close()
})

test('phone (375 px): list, then detail with a way back; guide fits the screen', async () => {
  const context = await newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true }, { guideDone: false })
  const page = await context.newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=onboarding][open]')
  const box = await page.$eval('[data-testid=onboarding]', (e) => e.getBoundingClientRect().toJSON())
  assert.ok(box.left >= 0 && box.right <= 375, 'guide inside the screen')
  await page.click('[data-testid=onboarding-skip]')

  assert.equal(await page.isVisible('[data-testid=job-detail]'), false, 'list first, no detail under it')
  await page.click('[data-job-id=demo-03]')
  await page.waitForSelector('[data-testid=job-detail]', { state: 'visible' })
  assert.equal(await page.isVisible('[data-testid=job-list]'), false)
  await page.waitForFunction(() => document.activeElement?.id === 'detail-title') // focus moves to the job title
  await page.waitForTimeout(400) // let fades finish before checking contrast
  assert.deepEqual(await axeAll(page), [], 'no axe violation on the phone detail view')
  assert.ok((await page.evaluate(() => window.scrollY)) < 50, 'detail starts at the top')
  await page.click('[data-testid=back-to-list]')
  await page.waitForSelector('[data-testid=job-list]', { state: 'visible' })
  await page.waitForFunction(() => document.activeElement?.getAttribute('data-job-id') === 'demo-03') // focus back on the card
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  assert.ok(overflow <= 1, `overflows by ${overflow}px`)
  // Opening a shared link to a job goes straight to its detail.
  await page.goto('about:blank')
  await page.goto(`${BASE}/#demo-06`)
  await page.waitForSelector('[data-testid=back-to-list]')
  assert.match(await page.textContent('[data-testid=job-detail] h2'), /Bilingual/)
  await context.close()
})

test('keyboard: skip link, labelled controls, focus after hiding a job', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  await page.keyboard.press('Tab')
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Skip to content')
  await page.keyboard.press('Enter')
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'main')
  const names = await page.$$eval('[data-testid=job-list] [data-action]', (els) => els.slice(0, 2).map((e) => e.getAttribute('aria-label')))
  assert.deepEqual(names, ['Save Forward Deployed Engineer, Generative AI', 'Hide Forward Deployed Engineer, Generative AI'])
  assert.equal(await page.getAttribute('[data-testid=job-list] [data-testid=score]', 'aria-label'), 'Match score 92 out of 100')
  await page.focus('li:has([data-job-id=demo-01]) [data-action=hide]')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement?.getAttribute('data-job-id') === 'demo-02')
  await page.context().close()
})

test('new strings are translated: guide, filters, verdicts and empty states in Japanese', async () => {
  const context = await newContext({}, { guideDone: false })
  await context.addInitScript(() => localStorage.setItem('lang', 'ja'))
  const page = await context.newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=onboarding][open]')
  // The Japanese strings are a separate chunk, applied once it has loaded.
  await page.waitForFunction(() => /マッチ度スコアの見方/.test(document.querySelector('[data-testid=onboarding]')?.textContent ?? ''))
  await page.click('[data-testid=onboarding-skip]')
  assert.match(await page.textContent('[data-testid=filters]'), /並び順/)
  assert.match(await page.textContent('[data-testid=verdict]'), /応募する価値あり：100点中92点/)
  const latin = await page.evaluate(() => {
    const root = document.querySelector('main')
    const ignore = root.querySelectorAll('[data-testid=job-list], [data-testid=job-detail], [data-testid=mode-banner], input, option, [data-testid=language-toggle]')
    const skip = new Set(ignore)
    const words = []
    const walk = (n) => {
      if (skip.has(n)) return
      if (n.nodeType === 3) {
        const m = n.textContent.match(/\b[A-Za-z]{4,}\b/g)
        if (m) words.push(...m)
      } else for (const c of n.childNodes) walk(c)
    }
    walk(root)
    return words
  })
  assert.deepEqual(latin, [], 'no English words left outside job content')
  await context.close()
})

test('first-time task test: five tasks stay within their step and dead-end ceilings on desktop and phone', async () => {
  const results = await runTaskTest(browser, BASE)
  const over = []
  for (const r of results) {
    const [maxSteps, maxDead] = CEILINGS[r.task][r.device]
    if (!r.best) over.push(`${r.name} (${r.device}): goal not reached`)
    else if (r.best.steps > maxSteps || r.best.deadEnds > maxDead)
      over.push(`${r.name} (${r.device}): ${r.best.steps} steps / ${r.best.deadEnds} dead ends, ceiling ${maxSteps} / ${maxDead}`)
  }
  assert.deepEqual(over, [])
})

// A fictional resume: no real person, employer or address.
const RESUME = `Riley Sample (fictional)
Platform Engineer — Vancouver, BC
Platform engineer with 2 years of experience running Kubernetes clusters.
Quillfeather Systems (fictional), 2024 – Present: services in Go, Terraform, Docker and Linux on-call.`

test('own resume: paste, edit the chips, save, Jobs re-ranked for you, switch to the sample; the text is never sent', async () => {
  const page = await newPage()
  const sent = []
  page.on('request', (r) => sent.push(`${r.url()}\n${r.postData() ?? ''}`))
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  const sample = await cardIds(page)
  await page.click('[data-testid=use-resume]')
  await page.waitForSelector('[data-testid=resume-text]')
  assert.match(await page.textContent('[data-testid=resume]'), /not saved or sent anywhere/)

  await page.fill('[data-testid=resume-text]', RESUME)
  await page.click('[data-testid=resume-read]')
  await page.waitForSelector('[data-testid=resume-found]')
  const chips = () => page.$$eval('[data-testid=resume-chips] button', (els) => els.map((e) => e.textContent.replace('×', '').trim()))
  assert.deepEqual((await chips()).sort(), ['Docker', 'Go', 'Kubernetes', 'Linux', 'Terraform'])
  assert.equal(await page.inputValue('[data-testid=resume-years]'), '2')
  assert.equal(await page.inputValue('[data-testid=resume-location]'), 'Vancouver, BC')
  // Chips are editable: remove one, add one from the dictionary.
  await page.click('[data-testid=resume-chips] button[aria-label="Remove Linux"]')
  await page.selectOption('[data-testid=resume-add]', 'AWS')
  assert.deepEqual((await chips()).sort(), ['AWS', 'Docker', 'Go', 'Kubernetes', 'Terraform'])
  await page.fill('[data-testid=resume-min-salary]', '90000')
  await page.waitForTimeout(300)
  assert.deepEqual(await axeAll(page), [], 'no axe violation with the extracted profile open')
  await page.click('[data-testid=resume-save]')
  await page.waitForSelector('[data-testid=resume-saved]')
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('odj.profile')))
  assert.deepEqual([...stored.skills].sort(), ['AWS', 'Docker', 'Go', 'Kubernetes', 'Terraform'])
  assert.equal(stored.yearsExperience, 2)
  assert.equal(stored.minSalary, 90000)
  assert.equal(JSON.stringify(stored).includes('Quillfeather'), false, 'the resume text itself is not stored')

  await page.click('[data-testid=resume-saved] a')
  await page.waitForSelector('[data-score-for=me][aria-pressed=true]')
  await page.waitForFunction((first) => document.querySelector('[data-testid=job-list] [data-job-id]')?.getAttribute('data-job-id') !== first, sample[0])
  const mine = await cardIds(page)
  assert.equal(mine[0], 'demo-09', 'the DevOps job is first for this resume')
  await page.click('[data-job-id=demo-09]') // opening a job sends the analysis request
  await page.waitForSelector('[data-testid=summary]')

  await page.click('[data-score-for=sample]')
  await page.waitForFunction((first) => document.querySelector('[data-testid=job-list] [data-job-id]')?.getAttribute('data-job-id') === first, sample[0])
  assert.deepEqual(await cardIds(page), sample, 'back to the sample ranking')
  await page.reload()
  await page.waitForSelector('[data-score-for=sample][aria-pressed=true]')
  await page.click('[data-score-for=me]')
  await page.waitForFunction(() => document.querySelector('[data-testid=job-list] [data-job-id]')?.getAttribute('data-job-id') === 'demo-09')

  // No request carried the pasted text or any line of it.
  const lines = RESUME.split('\n').map((l) => l.trim())
  for (const r of sent) {
    for (const needle of [RESUME, ...lines, 'Quillfeather', 'Riley Sample']) assert.equal(r.includes(needle), false, `request contains "${needle.slice(0, 30)}"`)
  }
  assert.ok(sent.some((r) => r.includes('/api/analyze')), 'the check covered the analysis request')

  // Clear data: back to the sample profile.
  await page.goto(`${BASE}/profile`)
  await page.click('[data-testid=clear-data] button')
  await page.click('[data-testid=clear-yes]')
  await page.waitForSelector('[data-testid=cleared]')
  assert.equal(await page.evaluate(() => localStorage.getItem('odj.profile')), null)
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=use-resume]')
  assert.deepEqual(await cardIds(page), sample)
  await page.context().close()
})

test('list header: one main action (Use your resume, or the switch once a profile exists), settings on a quiet second line', async () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 375, height: 812 }]) {
    const page = await newPage({ viewport })
    await page.goto(BASE)
    await page.waitForSelector('[data-job-id]')
    const head = page.locator('[data-testid=ranked-for]')
    const settings = page.locator('[data-testid=list-settings]')
    // First visit: "Use your resume" is the only filled button in the header, and no switch yet.
    const resume = head.locator('[data-testid=use-resume]')
    assert.equal(await resume.getAttribute('href'), '/profile#resume')
    const filled = await head.locator('a, button').evaluateAll((els) =>
      els.filter((e) => getComputedStyle(e).backgroundColor === 'rgb(31, 75, 255)').map((e) => e.textContent),
    )
    assert.deepEqual(filled, ['Use your resume'])
    assert.ok((await resume.evaluate((e) => parseFloat(getComputedStyle(e).borderRadius))) >= 18, 'pill')
    assert.equal(await head.locator('[data-testid=score-for]').count(), 0)
    // Settings are a labelled group on their own line, below the header.
    assert.equal(await settings.getAttribute('role'), 'group')
    assert.equal(await settings.getAttribute('aria-label'), 'List settings')
    assert.match(await settings.textContent(), /Edit profile.*How the score works.*Min\. pay \(CAD\)/)
    assert.ok(await settings.locator('[data-testid=jobs-min-salary]').isVisible(), 'minimum pay stays a visible field')
    const [h, s] = [await head.boundingBox(), await settings.boundingBox()]
    assert.ok(s.y >= h.y + h.height, 'settings sit under the header')
    const fontSize = (l) => l.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
    assert.ok((await fontSize(settings)) < (await fontSize(head)), 'settings are quieter (smaller) than the header')
    const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    assert.ok(noScroll, `no horizontal scroll at ${viewport.width} px`)
    assert.deepEqual(await axeAll(page), [], `no axe violation at ${viewport.width} px`)

    // With a profile of their own (here: minimum pay changed), the switch replaces the button
    // (on a wide screen at the same height: both are 36 px).
    const before = h.height
    await page.fill('[data-testid=jobs-min-salary]', '100000')
    await page.waitForSelector('[data-testid=score-for]')
    assert.equal(await head.locator('[data-testid=use-resume]').count(), 0)
    assert.equal(await page.getAttribute('[data-score-for=me]', 'aria-pressed'), 'true')
    if (viewport.width > 1000) assert.equal((await head.boundingBox()).height, before, 'the header keeps its height')
    assert.equal(await page.inputValue('[data-testid=jobs-min-salary]'), '100000')
    // The resume stays reachable from Profile.
    await settings.locator('a[href="/profile"]').click()
    await page.waitForSelector('[data-testid=resume]')
    await page.context().close()
  }
})

test('list header in Japanese: short labels, settings group named', async () => {
  const page = await newPage()
  await page.addInitScript(() => localStorage.setItem('lang', 'ja'))
  await page.goto(BASE)
  await page.waitForFunction(() => document.documentElement.lang === 'ja')
  await page.waitForSelector('[data-job-id]')
  assert.equal((await page.textContent('[data-testid=use-resume]')).trim(), '職務経歴書を使う')
  assert.equal(await page.getAttribute('[data-testid=list-settings]', 'aria-label'), '一覧の設定')
  assert.match(await page.textContent('[data-testid=list-settings]'), /プロフィールを編集.*スコアの見方.*年収の下限/)
  await page.context().close()
})

test('own resume is reachable from the first-visit guide', async () => {
  const page = await newPage({}, { guideDone: false })
  await page.goto(BASE)
  await page.waitForSelector('[data-testid=onboarding][open]')
  await page.click('[data-testid=onboarding-resume]')
  await page.waitForSelector('[data-testid=resume-text]')
  assert.match(page.url(), /\/profile#resume$/)
  assert.equal(await page.$('[data-testid=onboarding]'), null)
  await page.context().close()
})

test('blind labelling: no score until revealed, labels kept, JSON/CSV export, agreement, axe 0 (EN and JA)', async () => {
  const context = await newContext({ acceptDownloads: true })
  const page = await context.newPage()
  await page.goto(`${BASE}/profile`)
  await page.click('[data-testid=blind-link]')
  await page.waitForSelector('[data-testid=blind-card]')
  assert.match(page.url(), /\/label$/)
  // Title, company and description only: no score, reasons, blockers, verdicts or pay.
  for (const sel of ['[data-testid=score]', '[data-testid=card-reasons]', '[data-testid=blockers]', '[data-blocker]']) assert.equal(await page.$(sel), null, sel)
  const text = await page.textContent('[data-testid=blind-card]')
  for (const word of [/match/i, /worth applying/i, /blocker/i, /capped/i, /\$\d/, /\d+ out of 100/]) assert.doesNotMatch(text, word)
  assert.match(await page.textContent('[data-testid=blind-progress]'), /0 of 12 labelled/)
  // Label three: Apply, Skip, Skip (each moves on to the next posting).
  const ids = []
  for (const l of ['apply', 'skip', 'skip']) {
    ids.push(await page.getAttribute('[data-testid=blind-card]', 'data-job'))
    await page.click(`[data-testid=blind-card] [data-label=${l}]`)
    await page.waitForFunction((id) => document.querySelector('[data-testid=blind-card]').dataset.job !== id, ids.at(-1))
  }
  assert.equal(new Set(ids).size, 3)
  await page.reload()
  await page.waitForSelector('[data-testid=blind-card]')
  assert.match(await page.textContent('[data-testid=blind-progress]'), /3 of 12 labelled/)
  // Back to a labelled one: its label shows as pressed.
  await page.click('text=Previous')
  // Export JSON in the label-agreement format, and CSV.
  const [json] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid=export-json]')])
  assert.match(json.suggestedFilename(), /^blind-labels-\d{4}-\d{2}-\d{2}\.json$/)
  const data = JSON.parse(readFileSync(await json.path(), 'utf8'))
  assert.deepEqual(data.postings.map((p) => [p.id, p.label]), [[ids[0], 'apply'], [ids[1], 'skip'], [ids[2], 'skip']])
  assert.ok(data.postings.every((p) => typeof p.description === 'string' && p.description.length > 0))
  const [csv] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid=export-csv]')])
  assert.equal(readFileSync(await csv.path(), 'utf8').trim().split('\n').length, 4)
  // Reveal: accuracy against all-skip, AUC with both classes.
  await page.click('[data-testid=reveal]')
  await page.waitForSelector('[data-testid=blind-metrics]')
  assert.match(await page.textContent('[data-metric=accuracy]'), /Agreement at 65: \d+% \(\d of 3\)/)
  assert.match(await page.textContent('[data-metric=all-skip]'), /67%/)
  assert.match(await page.textContent('[data-metric=auc]'), /AUC .*: [01]\.\d\d/)
  await page.addScriptTag({ content: AXE })
  const axe = () =>
    page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => `${v.id} [${v.impact}]`))
  assert.deepEqual(await axe(), [])
  // Japanese, and a phone without horizontal scroll.
  await page.click('[data-lang=ja]')
  await page.waitForFunction(() => document.documentElement.lang === 'ja')
  await page.waitForSelector('text=ブラインドでラベル付け')
  assert.match(await page.textContent('[data-testid=blind-progress]'), /12件中3件にラベル済み/)
  assert.match(await page.textContent('[data-metric=all-skip]'), /全部「見送る」/)
  assert.deepEqual(await axe(), [])
  await page.setViewportSize({ width: 375, height: 812 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  // "Delete my data" on Profile also removes the blind labels.
  assert.ok(await page.evaluate(() => localStorage.getItem('odj.blindLabels')))
  await page.goto(`${BASE}/profile`)
  await page.click('[data-testid=clear-data] button')
  await page.click('[data-testid=clear-yes]')
  await page.waitForSelector('[data-testid=cleared]')
  assert.equal(await page.evaluate(() => localStorage.getItem('odj.blindLabels')), null)
  await context.close()
})

// ---- 3D job city -----------------------------------------------------------

/** The city drew its canvas, or (no WebGL in this browser) its fallback. Returns which. */
async function cityReady(page) {
  await page.waitForSelector('[data-testid=city-canvas], [data-testid=city-fallback]', { timeout: 20000 })
  return (await page.$('[data-testid=city-canvas]')) ? 'canvas' : 'fallback'
}

test('3D city: the jobs of the list as towers, on desktop and phone, with no horizontal scroll and axe 0', async () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await newPage({ viewport })
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(`${BASE}/city`)
    assert.equal(await page.title(), '3D job city · Overseas Dev Jobs')
    const drawn = await cityReady(page)
    const stage = page.locator('[data-testid=city-stage]')
    assert.equal(await stage.getAttribute('data-towers'), '12', 'one tower per job of the default search')
    assert.equal(await page.locator('[data-testid=city-list] button').count(), 12)
    if (drawn === 'canvas') {
      const [canvas, box] = [await page.locator('[data-testid=city-canvas]').boundingBox(), await stage.boundingBox()]
      assert.ok(Math.abs(canvas.width - box.width) < 2 && Math.abs(canvas.height - box.height) < 2, 'the scene fills its stage')
      assert.equal(await page.locator('[data-testid=city-canvas]').getAttribute('aria-hidden'), 'true')
    }
    // The list beside the scene is ranked like the Jobs list.
    const listed = await page.$$eval('[data-testid=city-list] button span:first-child', (els) => els.map((e) => Number(e.textContent)))
    assert.deepEqual(listed, [...listed].sort((a, b) => b - a))
    // Nothing picked: the best match is shown.
    assert.match(await page.textContent('[data-testid=city-picked]'), new RegExp(String(listed[0])))
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(overflow <= 0, `no horizontal scroll at ${viewport.width} px`)
    assert.deepEqual(await axeAll(page), [], `no axe violation at ${viewport.width} px`)
    assert.deepEqual(errors, [])
    await page.context().close()
  }
})

test('3D city: picking a job shows it and "Open in the list" opens its detail', async () => {
  const page = await newPage()
  await page.goto(`${BASE}/city`)
  await cityReady(page)
  const third = page.locator('[data-testid=city-list] button').nth(2)
  const id = await third.getAttribute('data-city-job')
  const title = await third.locator('span.block').first().textContent()
  // The tour is not announced: the panel is a live region only for a job the user picked.
  const panel = page.locator('[data-testid=city-picked]')
  assert.equal(await panel.getAttribute('aria-live'), 'off')
  assert.match(await page.textContent('[data-testid=city-touring]'), /Tour of the best matches · \d of \d/)
  await third.click()
  assert.equal(await third.getAttribute('aria-pressed'), 'true')
  assert.equal(await panel.getAttribute('aria-live'), 'polite')
  assert.equal(await page.textContent('[data-testid=city-picked-title]'), title)
  assert.equal(await page.locator('[data-testid=city-touring]').count(), 0)
  await page.click('[data-testid=city-resume-tour]')
  assert.equal(await third.getAttribute('aria-pressed'), 'false')
  await third.click()
  await page.click('[data-testid=city-open]')
  await page.waitForURL((u) => new URL(u).pathname === '/' && decodeURIComponent(new URL(u).hash) === `#${id}`)
  await page.waitForSelector('#detail-title')
  assert.equal(await page.textContent('#detail-title'), title)
  await page.context().close()
})

test('3D city: follows the list filters and the hidden jobs', async () => {
  const context = await newContext()
  await context.addInitScript(() =>
    localStorage.setItem('odj.list', JSON.stringify({ q: 'developer', where: 'Vancouver', remote: true, min: 0, sort: 'match', view: 'all' })),
  )
  const page = await context.newPage()
  await page.goto(`${BASE}/city`)
  await cityReady(page)
  const remote = await page.locator('[data-testid=city-list] button').count()
  assert.ok(remote > 0 && remote < 12, `remote only keeps the remote jobs (${remote})`)
  assert.equal(await page.locator('[data-testid=city-stage]').getAttribute('data-towers'), String(remote))
  await context.close()
})

test('3D city: Motion off stands it still and is remembered; reduced motion does the same and locks the switch', async () => {
  const page = await newPage()
  await page.goto(`${BASE}/city`)
  await cityReady(page)
  const stage = page.locator('[data-testid=city-stage]')
  const motion = page.locator('[data-testid=city-motion]')
  assert.equal(await stage.getAttribute('data-still'), 'false')
  assert.equal(await motion.getAttribute('aria-checked'), 'true')
  await motion.click()
  assert.equal(await stage.getAttribute('data-still'), 'true')
  assert.equal(await motion.getAttribute('aria-checked'), 'false')
  await page.reload()
  await cityReady(page)
  assert.equal(await stage.getAttribute('data-still'), 'true', 'remembered after a reload')
  await motion.click()
  assert.equal(await stage.getAttribute('data-still'), 'false')
  await page.context().close()

  const reduced = await newPage({ reducedMotion: 'reduce' })
  await reduced.goto(`${BASE}/city`)
  await cityReady(reduced)
  assert.equal(await reduced.locator('[data-testid=city-stage]').getAttribute('data-still'), 'true')
  assert.ok(await reduced.locator('[data-testid=city-motion]').isDisabled(), 'the switch cannot turn motion on')
  await reduced.context().close()
})

test('3D city: drag turns the camera without picking, zoom and reset buttons, map credit', async () => {
  const page = await newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(`${BASE}/city`)
  // Without WebGL the list beside the scene is the whole page; nothing to turn.
  if ((await cityReady(page)) !== 'canvas') return page.context().close()
  // The map credit and the camera buttons, each with an accessible name.
  const credit = page.locator('[data-testid=city-credit] a')
  assert.match(await credit.textContent(), /OpenStreetMap contributors/)
  assert.equal(await credit.getAttribute('href'), 'https://www.openstreetmap.org/copyright')
  for (const [id, name] of [['city-zoom-in', 'Zoom in'], ['city-zoom-out', 'Zoom out'], ['city-reset-view', 'Reset the view']]) {
    assert.equal(await page.locator(`[data-testid=${id}]`).getAttribute('aria-label'), name)
  }
  const stage = page.locator('[data-testid=city-stage]')
  const canvas = page.locator('[data-testid=city-canvas]')
  assert.equal(await stage.getAttribute('data-camera'), 'auto')
  // One finger up and down still scrolls the page on a phone.
  assert.equal(await canvas.evaluate((el) => el.style.touchAction), 'pan-y')
  const box = await canvas.boundingBox()
  await page.mouse.move(box.x + 60, box.y + box.height - 60)
  await page.mouse.down()
  await page.mouse.move(box.x + 260, box.y + box.height - 90, { steps: 8 })
  await page.mouse.up()
  assert.equal(await stage.getAttribute('data-camera'), 'moved')
  assert.equal(await page.locator('[data-testid=city-list] button[aria-pressed=true]').count(), 0, 'a drag picks nothing')
  // Still touring (the tour may have moved on meanwhile): nothing was picked.
  assert.equal(await page.locator('[data-testid=city-touring]').count(), 1)
  assert.equal(await page.locator('[data-testid=city-picked]').getAttribute('aria-live'), 'off')
  await page.click('[data-testid=city-reset-view]')
  assert.equal(await stage.getAttribute('data-camera'), 'auto')
  await page.click('[data-testid=city-zoom-in]')
  assert.equal(await stage.getAttribute('data-camera'), 'moved')
  await canvas.dblclick({ position: { x: 30, y: box.height - 30 } })
  assert.equal(await stage.getAttribute('data-camera'), 'auto')
  // The wheel zooms the scene instead of scrolling the page.
  const scroll = await page.evaluate(() => window.scrollY)
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, 300)
  assert.equal(await stage.getAttribute('data-camera'), 'moved')
  assert.equal(await page.evaluate(() => window.scrollY), scroll)
  await page.context().close()
})

test('3D city: linked from the Jobs list and back, in English and Japanese', async () => {
  const page = await newPage()
  await page.goto(BASE)
  await page.waitForSelector('[data-job-id]')
  await page.click('[data-testid=open-city]')
  await page.waitForURL(`${BASE}/city`)
  await cityReady(page)
  await page.click('[data-lang=ja]')
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === '3D求人シティ')
  assert.equal(await page.textContent('[data-testid=city-to-list]'), '一覧に戻る')
  await page.click('[data-testid=city-to-list]')
  await page.waitForURL(`${BASE}/`)
  await page.waitForSelector('[data-job-id]')
  assert.equal(await page.textContent('[data-testid=open-city]'), '3Dの街で見る')
  await page.context().close()
})

// ---- World job city ------------------------------------------------------------

async function worldReady(page) {
  await page.waitForSelector('[data-testid=world-canvas], [data-testid=world-fallback]', { timeout: 20000 })
  return (await page.$('[data-testid=world-canvas]')) ? 'canvas' : 'fallback'
}
const cad = (s) => Number(s.replace(/[^0-9]/g, ''))

test('World city: 13 hubs ranked by pay on a world map, on desktop and phone, with no horizontal scroll and axe 0', async () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await newPage({ viewport })
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(`${BASE}/city/world`)
    assert.equal(await page.title(), 'World job city · Overseas Dev Jobs')
    const drawn = await worldReady(page)
    const stage = page.locator('[data-testid=world-stage]')
    assert.equal(await stage.getAttribute('data-pillars'), '13')
    const buttons = page.locator('[data-testid=world-list] button')
    assert.equal(await buttons.count(), 13)
    const pay = await page.$$eval('[data-testid=world-list] button > span:last-child', (els) => els.map((e) => e.textContent))
    const values = pay.map(cad)
    assert.deepEqual(values, [...values].sort((a, b) => b - a), 'highest pay first')
    assert.match(pay[0], /^CA\$\d+k$/)
    if (drawn === 'canvas') {
      const [canvas, box] = [await page.locator('[data-testid=world-canvas]').boundingBox(), await stage.boundingBox()]
      assert.ok(Math.abs(canvas.width - box.width) < 2 && Math.abs(canvas.height - box.height) < 2, 'the scene fills its stage')
      assert.equal(await page.locator('[data-testid=world-canvas]').getAttribute('aria-hidden'), 'true')
      assert.equal(await page.locator('.world-tag').count(), 13, 'one tag per hub')
      // Every tag that is drawn sits inside the stage and clear of the others (crowded ones are hidden).
      await page.waitForTimeout(400)
      const tags = await page.$$eval('.world-tag:not([data-hidden=true])', (els) => els.map((e) => e.getBoundingClientRect().toJSON()))
      const area = await stage.boundingBox()
      assert.ok(tags.length >= 8, `most tags are shown at ${viewport.width} px (${tags.length})`)
      for (const t of tags) assert.ok(t.left >= area.x - 1 && t.right <= area.x + area.width + 1 && t.top >= area.y - 1 && t.bottom <= area.y + area.height + 1, 'tag inside the stage')
      for (let i = 0; i < tags.length; i++)
        for (let j = i + 1; j < tags.length; j++) {
          const [a, b] = [tags[i], tags[j]]
          assert.ok(!(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top), 'tags do not overlap')
        }
      const credit = page.locator('[data-testid=world-credit] a')
      assert.match(await credit.textContent(), /Natural Earth/)
    }
    assert.match(await page.textContent('[data-testid=world-picked]'), /Pick a pillar/)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(overflow <= 0, `no horizontal scroll at ${viewport.width} px`)
    assert.deepEqual(await axeAll(page), [], `no axe violation at ${viewport.width} px`)
    assert.deepEqual(errors, [])
    await page.context().close()
  }
})

test('World city: picking a city shows its official pay with the source, and its sample jobs scored for the profile', async () => {
  const page = await newPage()
  await page.goto(`${BASE}/city/world`)
  await worldReady(page)
  const london = page.locator('[data-world-city=london]')
  await london.click()
  assert.equal(await london.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.textContent('[data-testid=world-picked-name]'), 'London')
  assert.match(await page.textContent('[data-testid=world-pay]'), /£78,629 a year/)
  assert.match(await page.textContent('[data-testid=world-pay-cad]'), /About \$145,000 in Canadian dollars/)
  assert.match(await page.locator('[data-testid=world-source]').getAttribute('href'), /^https:\/\/www\.ons\.gov\.uk\//)
  const jobs = page.locator('[data-testid=world-jobs] [data-world-job]')
  assert.ok((await jobs.count()) >= 2)
  assert.match(await page.textContent('[data-testid=world-jobs]'), /\(fictional\)/)
  const scores = await page.$$eval('[data-testid=world-jobs] [data-world-job] [aria-label^="Match score"]', (els) => els.map((e) => Number(e.getAttribute('aria-label').match(/\d+/)[0])))
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a), 'best match first')
  // An hourly figure is also shown per year; Vancouver points to the real search in the 3D city.
  await page.click('[data-world-city=vancouver]')
  assert.match(await page.textContent('[data-testid=world-pay]'), /\$56\.15 an hour/)
  assert.match(await page.textContent('[data-testid=world-picked]'), /\/ a year/)
  assert.ok(await page.locator('[data-testid=world-jobs] a[href="/city"]').count())
  // Picking it again clears it; reset also clears the pick.
  await page.click('[data-world-city=vancouver]')
  assert.match(await page.textContent('[data-testid=world-picked]'), /Pick a pillar/)
  await page.click('[data-world-city=tokyo]')
  if ((await worldReady(page)) === 'canvas') {
    await page.click('[data-testid=world-reset-view]')
    assert.match(await page.textContent('[data-testid=world-picked]'), /Pick a pillar/)
  }
  await page.context().close()
})

test('World city: linked from the 3D city and back, camera buttons, and Japanese', async () => {
  const page = await newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(`${BASE}/city`)
  await cityReady(page)
  // The control hint names the gestures of the device: wheel with a mouse, pinch on a touch screen.
  assert.equal(await page.locator('[data-testid=city-hint]').innerText(), 'Drag to turn · scroll to zoom')
  await page.click('[data-testid=city-to-world]')
  await page.waitForURL(`${BASE}/city/world`)
  assert.equal(await page.locator('[data-testid=world-hint]').innerText(), 'Drag to turn · scroll to zoom')
  const touch = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await touch.goto(`${BASE}/city/world`)
  assert.equal(await touch.locator('[data-testid=world-hint]').innerText(), 'Drag to turn · pinch to zoom')
  await touch.goto(`${BASE}/city`)
  assert.equal(await touch.locator('[data-testid=city-hint]').innerText(), 'Drag to turn · pinch to zoom')
  await touch.close()
  if ((await worldReady(page)) === 'canvas') {
    const stage = page.locator('[data-testid=world-stage]')
    assert.equal(await stage.getAttribute('data-camera'), 'auto')
    for (const [id, name] of [['world-zoom-in', 'Zoom in'], ['world-zoom-out', 'Zoom out'], ['world-reset-view', 'Reset the view']]) {
      assert.equal(await page.locator(`[data-testid=${id}]`).getAttribute('aria-label'), name)
    }
    // Tags moved off their pillars keep a thin leader back to the pillar.
    await page.waitForTimeout(300)
    assert.ok((await page.locator('.world-tag[data-lead=true]').count()) >= 1, 'a leader for a moved tag')
    // The stage is shaped to the map (no empty band below it), and no tag sits on the controls hint.
    const fit = await page.evaluate(() => {
      const s = document.querySelector('[data-testid=world-stage]').getBoundingClientRect()
      const h = document.querySelector('[data-testid=world-hint]').getBoundingClientRect()
      const onHint = [...document.querySelectorAll('.world-tag')]
        .filter((t) => getComputedStyle(t).visibility !== 'hidden')
        .map((t) => t.getBoundingClientRect())
        .filter((r) => r.left < h.right && r.right > h.left && r.top < h.bottom && r.bottom > h.top).length
      return { ratio: s.width / s.height, onHint }
    })
    assert.ok(fit.ratio >= 1.2, `stage is wider than tall (${fit.ratio.toFixed(2)})`)
    assert.equal(fit.onHint, 0, 'no tag on the controls hint')
    await page.click('[data-testid=world-zoom-in]')
    assert.equal(await stage.getAttribute('data-camera'), 'moved')
    // Zoomed in, hubs that leave the stage keep a marker at its edge that points their way.
    await page.click('[data-testid=world-zoom-in]')
    await page.waitForTimeout(600)
    assert.ok((await page.locator('.world-tag[data-edge]:not([data-hidden=true])').count()) >= 1, 'an edge marker for an off-stage hub')
    await page.click('[data-testid=world-reset-view]')
    assert.equal(await stage.getAttribute('data-camera'), 'auto')
  }
  await page.click('[data-lang=ja]')
  await page.waitForFunction(() => document.querySelector('h1')?.textContent === '世界の求人マップ')
  await page.click('[data-world-city=tokyo]')
  assert.equal(await page.textContent('[data-testid=world-picked-name]'), '東京')
  assert.match(await page.textContent('[data-testid=world-pay]'), /年収 ￥5,924,000/)
  assert.match(await page.textContent('[data-testid=world-picked]'), /平均/)
  // The source notes are in Japanese too, not only the labels.
  assert.match(await page.textContent('[data-testid=world-source]'), /厚生労働省 job tag/)
  assert.match(await page.textContent('[data-testid=world-note]'), /平均年収（賞与込み）/)
  // Sample job titles are in Japanese too.
  assert.match(await page.textContent('[data-testid=world-jobs] [data-world-job] p'), /エンジニア|開発者|マネージャー/)
  const jaJobs = await page.textContent('[data-testid=world-jobs]')
  assert.match(jaJobs, /（架空）/)
  assert.doesNotMatch(jaJobs, /\(fictional\)/)
  // On a phone a long title wraps before its bracketed stack, never inside it.
  const wide = page.viewportSize()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(300)
  const stacks = await page.$$eval('[data-testid=world-jobs] [data-world-job] p span.inline-block', (els) => els.map((e) => e.getClientRects().length))
  assert.ok(stacks.length >= 1 && stacks.every((n) => n === 1), `each stack on one line: ${stacks}`)
  await page.setViewportSize(wide)
  await page.click('[data-world-city=london]')
  assert.match(await page.textContent('[data-testid=world-source]'), /英国国家統計局/)
  assert.doesNotMatch(await page.textContent('[data-testid=world-picked]'), /full-time employees/)
  await page.click('[data-testid=world-to-city]')
  await page.waitForURL(`${BASE}/city`)
  await cityReady(page)
  assert.equal(await page.textContent('[data-testid=city-to-world]'), '世界版を見る')
  await page.context().close()
})
