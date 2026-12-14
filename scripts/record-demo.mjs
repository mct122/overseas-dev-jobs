// Records the short README clips (docs/demo-en.webp, docs/demo-ja.webp) from a production build in demo mode:
// open a strong match, then the co-op posting with its blockers, so the score ring,
// breakdown bars, skill chips and blocker lines animate.
// Run: npm run build && node scripts/record-demo.mjs   (needs Chrome and ffmpeg on PATH)
import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const PORT = 3221
const BASE = `http://localhost:${PORT}`
const SIZE = { width: 1280, height: 860 }
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
  env: { ...process.env, DEMO_MODE: 'true' },
  stdio: 'ignore',
})
const frameDir = mkdtempSync(join(tmpdir(), 'odj-frames-'))
try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${BASE}/api/config`)).ok) break
    } catch {}
    if (i > 60) throw new Error('server did not start')
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
  for (const lang of ['en', 'ja']) {
    const OUT = `docs/demo-${lang}.webp`
    const context = await browser.newContext({ viewport: SIZE })
    await context.addInitScript((l) => {
      localStorage.setItem('lang', l)
      localStorage.setItem('odj.onboarding', JSON.stringify({ done: true })) // the first-visit guide has its own screenshots
    }, lang)
    const page = await context.newPage()
    const wait = (ms) => page.waitForTimeout(ms)
    await page.goto(BASE)
    await page.waitForSelector('[data-testid=summary]')
    await wait(500)
    // Chrome's screencast sends a frame whenever the page repaints, with its time.
    const cdp = await context.newCDPSession(page)
    const frames = []
    cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = join(frameDir, `f${String(frames.length).padStart(4, '0')}.png`)
      writeFileSync(file, Buffer.from(data, 'base64'))
      frames.push({ file, t: metadata.timestamp })
      void cdp.send('Page.screencastFrameAck', { sessionId })
    })
    await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
    await page.reload()
    await page.waitForSelector('[data-testid=summary]')
    await page.evaluate(() => window.scrollTo(0, 190)) // header out of view, search bar at the top: breakdown and blockers fit
    await page.keyboard.press('Shift') // first input loads the motion code
    await page.waitForSelector('html[data-motion=ready]', { state: 'attached' })
    await wait(900)
    // Click without scrolling, so the breakdown and blockers stay in view.
    const pick = (id) => page.evaluate((jobId) => document.querySelector(`[data-job-id=${jobId}]`).click(), id)
    await pick('demo-06')
    await wait(1300)
    await pick('demo-04') // co-op: two blockers
    await wait(1600)
    await page.check('input[type=checkbox] >> nth=0') // remote only: the list reorders
    await wait(900)
    await page.uncheck('input[type=checkbox] >> nth=0')
    await wait(900)
    await cdp.send('Page.stopScreencast')
    await context.close()
    // Each frame is shown until the next one; resample to 15 fps, lossy animated WebP.
    const list = frames.map((f, i) => `file '${f.file.replace(/\\/g, '/')}'\nduration ${((frames[i + 1]?.t ?? f.t + 0.5) - f.t).toFixed(3)}`)
    writeFileSync(join(frameDir, 'list.txt'), list.join('\n') + `\nfile '${frames.at(-1).file.replace(/\\/g, '/')}'\n`)
    const r = spawnSync(
      'ffmpeg',
      [
        ...'-loglevel error -y -f concat -safe 0 -i'.split(' '),
        join(frameDir, 'list.txt'),
        ...'-vf fps=15,scale=840:-1:flags=lanczos -loop 0 -c:v libwebp_anim -quality 55 -compression_level 6'.split(' '),
        OUT,
      ],
      { stdio: 'inherit' },
    )
    if (r.status !== 0) throw new Error('ffmpeg failed')
    console.log(`wrote ${OUT}`)
  }
  await browser.close()
} finally {
  server.kill()
  rmSync(frameDir, { recursive: true, force: true })
}
