// End-to-end checks against a production build in demo mode.
// Run: npm run build && npm run test:e2e   (starts `next start` itself)
// Browser: installed Google Chrome, or CHROME_PATH=/path/to/chromium.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'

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

async function newPage() {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
  return context.newPage()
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
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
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
  await page.fill('input[type=range]', '80')
  const s = await scores(page)
  assert.ok(s.length > 0 && s.every((x) => x >= 80))
  await page.context().close()
})

test('Adzuna attribution is visible on every page', async () => {
  const page = await newPage()
  for (const path of ['/', '/check', '/tracker', '/profile']) {
    await page.goto(BASE + path)
    assert.ok(await page.isVisible('[data-testid=adzuna-attribution]'), path)
  }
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
  await page.waitForSelector('[data-testid=fetch-status]')
  const status = await page.textContent('[data-testid=fetch-status]')
  assert.match(status, /saved copy, no API call/)
  assert.match(status, /Adzuna free calls used up/)
  assert.match(status, /Could not reach: Klue/)
  assert.match(await page.textContent('[data-testid=job-source]'), /Greenhouse/)
  await page.click('text=Refresh')
  await page.waitForTimeout(300)
  assert.deepEqual(jobsCalls, [null, '1'])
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
  const cards = await page.$$('[data-testid=job-list] button')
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
  // The first view is still, and the motion code is not loaded before any input.
  assert.ok(atFinal(await motionState(page)), 'first view shows final values at once')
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

test('motion: with reduced motion the final state shows at once', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 1000 }, reducedMotion: 'reduce' })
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

test('motion adds no layout shift and axe finds no serious issues', async () => {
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
    const serious = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })
      return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length})`)
    })
    assert.deepEqual(serious, [], `${path}: ${serious.join(', ')}`)
  }
  await page.context().close()
})
