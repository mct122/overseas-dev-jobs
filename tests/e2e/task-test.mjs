// Scripted first-time task test: five tasks a new visitor would try, each run
// from a fresh browser (empty storage, first-visit guide open) on the demo
// build, at desktop (1440 px) and phone (375 px) size.
//
// This is a count of a scripted path, not a user study. Each task lists the
// paths a first-time visitor could plausibly take; every path is run and the
// shortest one that reaches the goal is reported.
//
// What is counted:
// - step: one click or tap, one hover, one typed value (filling a field is a
//   click plus a type), one key press, or one scroll to bring a target on screen.
// - dead end: a step that does not move toward the goal. The harness detects two
//   kinds by itself, so they cannot be argued away:
//     scroll      the next control was off screen, so a scroll was needed first;
//     unlabelled  the control shows an icon only, so the visitor checks what it
//                 does first (a hover for the tooltip; a phone has no tooltip,
//                 so it is counted as one guess).
// - page change: a different route, or on a phone the list swapped for the job
//   detail (or back).
//
// Used by scripts/task-test.mjs (writes the JSON report) and by the e2e suite
// (fails when a task needs more steps than its ceiling).

export const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 375, height: 812 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
}

const FIRST_CARD = '[data-testid=job-list] > li:first-child [data-job-id]'
const LAST_LI = '[data-testid=job-list] > li:last-child'

/** Closes the first-visit guide the shortest way. */
const skipGuide = (t) => t.click('[data-testid=onboarding-skip]', 'Close the guide ("Skip for now")')

/** On a phone the detail is a separate screen: open the top job. */
const openTopOnPhone = async (t) => {
  if (t.device === 'phone') await t.click(FIRST_CARD, 'Open the top job')
}

const readStore = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), key)

export const TASKS = [
  {
    id: 'find',
    name: 'Find a good match',
    goal: 'A job marked "Worth applying" is open, with its verdict on screen.',
    paths: [
      {
        name: 'Close the guide, look at the top job',
        run: async (t) => {
          await skipGuide(t)
          await openTopOnPhone(t)
        },
      },
    ],
    check: async (page) => page.locator('[data-testid=job-detail] [data-testid=verdict][data-verdict=apply]').isVisible(),
  },
  {
    id: 'why',
    name: 'Understand why it scored that',
    goal: 'The reasons for the top job’s score are open.',
    paths: [
      {
        name: 'Close the guide, open "Why this score?"',
        run: async (t) => {
          await skipGuide(t)
          await openTopOnPhone(t)
          await t.click('[data-testid=job-detail] [data-testid=why-toggle]', 'Open "Why this score?"')
        },
      },
    ],
    check: async (page) => page.locator('[data-testid=why-reasons]').isVisible(),
  },
  {
    id: 'save',
    name: 'Save it',
    goal: 'The top job is saved (it is in the Tracker).',
    paths: [
      {
        name: 'Save on the card',
        run: async (t) => {
          await skipGuide(t)
          await t.click('[data-testid=job-list] > li:first-child [data-action=save]', 'Save from the card')
        },
      },
      {
        name: 'Save in the job detail',
        run: async (t) => {
          await skipGuide(t)
          await openTopOnPhone(t)
          await t.clickFirst(
            ['[data-testid=job-detail] [data-testid=detail-save]', '[data-testid=job-detail] [data-status=saved]'],
            'Save from the job detail',
          )
        },
      },
    ],
    check: async (page) => Object.keys((await readStore(page, 'odj.tracker')) ?? {}).length === 1,
  },
  {
    id: 'hide',
    name: 'Hide a bad one',
    goal: 'The lowest-scored job ("Poor fit") is hidden from the list.',
    paths: [
      {
        name: 'Hide on the card',
        run: async (t) => {
          await skipGuide(t)
          await t.click(`${LAST_LI} [data-action=hide]`, 'Hide the last (lowest) card')
        },
      },
    ],
    check: async (page) => Object.keys((await readStore(page, 'odj.hidden')) ?? {}).length === 1,
  },
  {
    id: 'minpay',
    name: 'Change minimum pay',
    goal: 'The profile’s minimum salary is 100,000.',
    paths: [
      {
        name: 'Profile page',
        run: async (t) => {
          await skipGuide(t)
          await t.click('nav[aria-label=Main] a[href="/profile"]', 'Go to Profile')
          await t.fill('[data-testid=min-salary]', '100000', 'Set the minimum salary')
        },
      },
      {
        name: 'Guide, step 2',
        run: async (t) => {
          await t.click('[data-testid=onboarding-next]', 'Next in the guide')
          await t.fill('[data-testid=onboarding] input[type=number]:not([data-testid=onb-years])', '100000', 'Set the minimum salary in the guide')
          await t.click('[data-testid=onboarding-skip]', 'Close the guide')
        },
      },
      {
        name: 'Pay setting on the Jobs page',
        run: async (t) => {
          await skipGuide(t)
          await t.fill('[data-testid=jobs-min-salary]', '100000', 'Set the minimum salary on the Jobs page')
        },
      },
    ],
    check: async (page) => (await readStore(page, 'odj.profile'))?.minSalary === 100000,
  },
]

/**
 * Most steps and dead ends allowed per task, desktop and phone: the counts
 * after the 2026-12-15 fixes. The e2e suite fails if a change needs more.
 */
export const CEILINGS = {
  find: { desktop: [1, 0], phone: [2, 0] },
  why: { desktop: [2, 0], phone: [3, 0] },
  save: { desktop: [2, 0], phone: [2, 0] },
  hide: { desktop: [3, 1], phone: [3, 1] },
  minpay: { desktop: [3, 0], phone: [3, 0] },
}

class PathUnavailable extends Error {}

/** Records steps, dead ends and page changes while a path runs. */
function makeRecorder(page, device) {
  const steps = []
  let pageChanges = 0

  const where = () =>
    page.evaluate(() => ({
      path: location.pathname,
      detail: !!document.querySelector('[data-testid=back-to-list]'),
    }))

  async function locate(selector) {
    const loc = page.locator(selector).first()
    try {
      await loc.waitFor({ state: 'attached', timeout: 2500 })
    } catch {
      throw new PathUnavailable(`no ${selector}`)
    }
    return loc
  }

  /** A scroll step (dead end) when the control's centre is off screen. */
  async function reach(loc, why) {
    const off = await loc.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const cy = r.top + r.height / 2
      const cx = r.left + r.width / 2
      return cy < 0 || cy > window.innerHeight || cx < 0 || cx > window.innerWidth
    })
    if (off) {
      await loc.scrollIntoViewIfNeeded()
      steps.push({ action: 'scroll', why: `Scroll to: ${why}`, deadEnd: 'scroll' })
    }
  }

  /** An icon-only control costs one check (hover on desktop, a guess on a phone). */
  async function label(loc, why) {
    const text = (await loc.innerText()).trim()
    if (text) return
    if (device === 'desktop') await loc.hover()
    steps.push({ action: device === 'desktop' ? 'hover' : 'guess', why: `Icon only, check what it does: ${why}`, deadEnd: 'unlabelled' })
  }

  async function settle(before) {
    await page.waitForTimeout(250)
    const now = await where()
    if (now.path !== before.path || now.detail !== before.detail) pageChanges += 1
  }

  return {
    device,
    steps,
    get pageChanges() {
      return pageChanges
    },
    async click(selector, why) {
      const loc = await locate(selector)
      await loc.waitFor({ state: 'visible', timeout: 2500 }).catch(() => {
        throw new PathUnavailable(`hidden ${selector}`)
      })
      const before = await where()
      await reach(loc, why)
      await label(loc, why)
      await loc.click()
      steps.push({ action: device === 'phone' ? 'tap' : 'click', why })
      await settle(before)
    },
    /** Click the first of several selectors that exists (the same control under different names). */
    async clickFirst(selectors, why) {
      for (const s of selectors) {
        if ((await page.locator(s).count()) > 0) return this.click(s, why)
      }
      throw new PathUnavailable(`none of ${selectors.join(', ')}`)
    },
    async fill(selector, value, why) {
      const loc = await locate(selector)
      if (!(await loc.isVisible())) throw new PathUnavailable(`hidden ${selector}`)
      const before = await where()
      await reach(loc, why)
      await loc.click()
      steps.push({ action: device === 'phone' ? 'tap' : 'click', why: `Focus: ${why}` })
      await loc.fill(value)
      steps.push({ action: 'type', why: `Type ${value}` })
      await settle(before)
    },
  }
}

/** Runs one path in a fresh context; returns its counts, or why it could not run. */
export async function runPath(browser, base, task, path, device) {
  const context = await browser.newContext(DEVICES[device])
  const page = await context.newPage()
  try {
    await page.goto(base)
    await page.waitForSelector('[data-testid=onboarding][open]')
    await page.waitForSelector('[data-job-id]')
    // Let hydration finish so the first click does not land on the server HTML.
    await page.waitForFunction(() => !document.querySelector('[data-onb-ssr]'))
    const t = makeRecorder(page, device)
    try {
      await path.run(t)
    } catch (e) {
      if (e instanceof PathUnavailable) return { path: path.name, available: false, reason: e.message }
      throw e
    }
    await page.waitForTimeout(200)
    const reached = await task.check(page)
    return {
      path: path.name,
      available: true,
      reached,
      steps: t.steps.length,
      deadEnds: t.steps.filter((s) => s.deadEnd).length,
      pageChanges: t.pageChanges,
      log: t.steps,
    }
  } finally {
    await context.close()
  }
}

/** Every task on every device; per task and device, the shortest path that reached the goal. */
export async function runTaskTest(browser, base) {
  const results = []
  for (const task of TASKS) {
    for (const device of Object.keys(DEVICES)) {
      const tried = []
      for (const path of task.paths) tried.push(await runPath(browser, base, task, path, device))
      const ok = tried.filter((r) => r.available && r.reached)
      const best = ok.sort((a, b) => a.steps - b.steps || a.deadEnds - b.deadEnds || a.pageChanges - b.pageChanges)[0] ?? null
      results.push({
        task: task.id,
        name: task.name,
        goal: task.goal,
        device,
        best: best && { path: best.path, steps: best.steps, deadEnds: best.deadEnds, pageChanges: best.pageChanges, log: best.log },
        tried: tried.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'log'))),
      })
    }
  }
  return results
}
