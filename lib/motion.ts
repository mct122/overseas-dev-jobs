// Motion timings and helpers. Pure functions so the rules (every UI transition
// at most 300 ms; reduced motion = final state at once) are unit tested.

/** Upper bound for any UI transition, start to finish, in ms. */
export const MAX_TRANSITION_MS = 300

export const MOTION = {
  /** Score ring filling up to its value. */
  ringMs: 300,
  /** Score breakdown bars growing to their value. */
  barMs: 280,
  /** Job cards sliding to their new place when filters or the ranking change. */
  layoutMs: 250,
  /** A job card appearing. */
  enterMs: 180,
  /** One skill chip fading in. */
  chipMs: 160,
  /** Delay between chips, capped so the last chip still ends within MAX_TRANSITION_MS. */
  chipStepMs: 30,
  chipMaxDelayMs: 140,
} as const

/**
 * The first view of the Jobs list: cards rise in turn, score rings fill and
 * their numbers count up. Plain CSS (app/globals.css, `.odj-intro`), so it
 * plays on the first paint without loading the motion code, and the OS
 * "reduce motion" setting turns it off. Every part ends by MAX_TRANSITION_MS.
 */
export const INTRO = {
  /** One card rising into place. */
  cardMs: 180,
  /** Delay between cards, capped so the last card still ends within MAX_TRANSITION_MS. */
  cardStepMs: 40,
  cardMaxDelayMs: 120,
  /** A ring filling and its number counting up from 0. */
  ringMs: 300,
  /** When the intro class comes off, after every part has ended. */
  clearAfterMs: 600,
} as const

/** Delay before card number `index` (0-based) rises on the first view, in ms. */
export function introCardDelayMs(index: number): number {
  return Math.min(Math.max(0, index) * INTRO.cardStepMs, INTRO.cardMaxDelayMs)
}

/** Ease-out (fast start, gentle stop), as a cubic-bezier. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const

export type Tween = { duration: number; delay?: number; ease?: readonly [number, number, number, number] }

/** A tween for motion, in seconds. With reduced motion: no duration, no delay. */
export function tween(ms: number, reduced: boolean, delayMs = 0): Tween {
  if (reduced) return { duration: 0, delay: 0 }
  return { duration: ms / 1000, delay: delayMs / 1000, ease: EASE_OUT }
}

/** Delay before chip number `index` (0-based) appears, in ms. */
export function chipDelayMs(index: number, reduced: boolean): number {
  if (reduced) return 0
  return Math.min(Math.max(0, index) * MOTION.chipStepMs, MOTION.chipMaxDelayMs)
}

/** Share of a bar or ring to fill, clamped to 0..1. */
export function fillFraction(value: number, max = 100): number {
  if (!(max > 0) || !Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value / max))
}

/** stroke-dashoffset for a ring of circumference `c` filled to `score` (0-100). */
export function ringOffset(score: number, c: number): number {
  return c * (1 - fillFraction(score))
}
