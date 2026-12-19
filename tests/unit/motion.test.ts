import { describe, expect, it } from 'vitest'
import { chipDelayMs, EASE_OUT, fillFraction, INTRO, introCardDelayMs, MAX_TRANSITION_MS, MOTION, ringOffset, tween } from '@/lib/motion'

describe('motion timings', () => {
  it('keeps every transition within 300 ms', () => {
    for (const ms of [MOTION.ringMs, MOTION.barMs, MOTION.layoutMs, MOTION.enterMs, MOTION.chipMs]) expect(ms).toBeLessThanOrEqual(MAX_TRANSITION_MS)
    expect(MAX_TRANSITION_MS).toBe(300)
  })

  it('staggers chips but the last one of any number still ends by 300 ms', () => {
    expect([0, 1, 2].map((i) => chipDelayMs(i, false))).toEqual([0, 30, 60])
    for (const n of [1, 5, 20, 100]) expect(chipDelayMs(n - 1, false) + MOTION.chipMs).toBeLessThanOrEqual(MAX_TRANSITION_MS)
    expect(chipDelayMs(-1, false)).toBe(0)
  })

  it('converts to seconds with an ease-out curve', () => {
    expect(tween(300, false, 60)).toEqual({ duration: 0.3, delay: 0.06, ease: EASE_OUT })
  })
})

describe('first-view intro', () => {
  it('staggers the cards, and the last card and every ring still end by 300 ms', () => {
    expect([0, 1, 2, 3].map(introCardDelayMs)).toEqual([0, 40, 80, 120])
    for (const n of [1, 6, 50]) expect(introCardDelayMs(n - 1) + INTRO.cardMs).toBeLessThanOrEqual(MAX_TRANSITION_MS)
    expect(INTRO.ringMs).toBeLessThanOrEqual(MAX_TRANSITION_MS)
    expect(introCardDelayMs(-3)).toBe(0)
  })

  it('takes the intro class off only after every part has ended', () => {
    expect(INTRO.clearAfterMs).toBeGreaterThan(INTRO.cardMaxDelayMs + INTRO.cardMs)
    expect(INTRO.clearAfterMs).toBeGreaterThan(INTRO.ringMs)
  })
})

describe('reduced motion', () => {
  it('has no duration and no delay, so the final state shows at once', () => {
    expect(tween(MOTION.ringMs, true)).toEqual({ duration: 0, delay: 0 })
    expect(tween(MOTION.barMs, true, 100)).toEqual({ duration: 0, delay: 0 })
    expect(chipDelayMs(5, true)).toBe(0)
  })
})

describe('fill', () => {
  it('clamps to 0..1 and guards bad input', () => {
    expect(fillFraction(42)).toBe(0.42)
    expect(fillFraction(8, 15)).toBeCloseTo(0.5333, 4)
    expect(fillFraction(120)).toBe(1)
    expect(fillFraction(-5)).toBe(0)
    expect(fillFraction(5, 0)).toBe(0)
    expect(fillFraction(Number.NaN)).toBe(0)
  })

  it('ring offset is the unfilled part of the circumference', () => {
    expect(ringOffset(100, 200)).toBe(0)
    expect(ringOffset(0, 200)).toBe(200)
    expect(ringOffset(25, 200)).toBe(150)
  })
})
