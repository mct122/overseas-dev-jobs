import { describe, expect, it } from 'vitest'
import {
  COLOR_RANGE,
  DISTRICTS,
  districtOf,
  layoutCity,
  lotOffset,
  MAX_TOWERS,
  RING,
  riseEndMs,
  riseProgress,
  scoreColor,
  TOUR_MS,
  tourAt,
  tourOrder,
  towerHeight,
  towerHeightIn,
  nearestWithin,
  HEIGHT_RANGE,
  type CityJob,
} from '@/lib/city'
import { DEMO_JOBS } from '@/lib/sources/demo'

const job = (id: string, over: Partial<CityJob> = {}): CityJob => ({
  id,
  title: `Developer ${id}`,
  company: 'Acme',
  location: 'Vancouver, BC',
  remote: false,
  score: 50,
  ...over,
})

describe('3D job city: areas', () => {
  it('puts remote jobs on the ring wherever the company is, and offices in their area', () => {
    expect(districtOf({ location: 'Vancouver, BC', remote: true })).toBe('remote')
    expect(districtOf({ location: 'Vancouver, BC (hybrid)', remote: false })).toBe('vancouver')
    expect(districtOf({ location: 'North Vancouver, BC', remote: false })).toBe('northVancouver')
    expect(districtOf({ location: 'West Vancouver', remote: false })).toBe('northVancouver')
    expect(districtOf({ location: 'Burnaby, BC', remote: false })).toBe('burnaby')
    expect(districtOf({ location: 'Richmond, BC', remote: false })).toBe('richmond')
    expect(districtOf({ location: 'Surrey, BC', remote: false })).toBe('surrey')
    expect(districtOf({ location: 'Victoria, BC', remote: false })).toBe('elsewhere')
    expect(districtOf({ location: '', remote: false })).toBe('elsewhere')
  })

  it('places every demo job: no tower outside the map, no two towers on the same spot', () => {
    const layout = layoutCity(DEMO_JOBS.map((j, i) => ({ ...j, score: 30 + i * 5 })))
    expect(layout.towers).toHaveLength(DEMO_JOBS.length)
    expect(layout.dropped).toBe(0)
    const spots = new Set(layout.towers.map((t) => `${t.x.toFixed(2)},${t.y},${t.z.toFixed(2)}`))
    expect(spots.size).toBe(layout.towers.length)
    for (const t of layout.towers) {
      // Inside the land and water drawn by the scene (±46 units).
      expect(Math.abs(t.x)).toBeLessThan(46)
      expect(Math.abs(t.z)).toBeLessThan(46)
      if (t.district === 'remote') expect(Math.hypot(t.x, t.z)).toBeCloseTo(RING.radius)
      expect(t.y).toBe(t.district === 'remote' ? RING.y : 0)
    }
    expect(layout.districts.map((d) => d.key)).toEqual(['northVancouver', 'vancouver', 'burnaby', 'richmond', 'surrey', 'elsewhere', 'remote'])
    expect(layout.districts.reduce((n, d) => n + d.count, 0)).toBe(DEMO_JOBS.length)
  })
})

describe('3D job city: towers', () => {
  it('grows with the score and clamps it to 0–100', () => {
    expect(towerHeight(0)).toBe(1)
    expect(towerHeight(100)).toBe(13)
    expect(towerHeight(150)).toBe(13)
    expect(towerHeight(-5)).toBe(1)
    expect(towerHeight(80)).toBeGreaterThan(towerHeight(60))
  })

  it('colours from navy (weak) to lime (strong), blending in between', () => {
    expect(scoreColor(0)).toBe(0x1d3a8a)
    expect(scoreColor(COLOR_RANGE.low)).toBe(0x1d3a8a)
    expect(scoreColor(COLOR_RANGE.high)).toBe(0xa3e635)
    expect(scoreColor(100)).toBe(0xa3e635)
    expect(scoreColor(55)).toBe(0x2f6fed)
    const mid = scoreColor(47.5)
    expect(mid).not.toBe(0x1d3a8a)
    expect(mid).not.toBe(0x2f6fed)
  })

  it('stands the jobs of one company side by side on one lot, the best company in the middle of its area', () => {
    const layout = layoutCity([
      job('a', { company: 'Best', score: 90 }),
      job('b', { company: 'Best', score: 70 }),
      job('c', { company: 'Best', score: 60 }),
      job('d', { company: 'Other', score: 80 }),
    ])
    const vancouver = DISTRICTS.find((d) => d.key === 'vancouver')!
    expect(layout.companies[0]).toEqual({ name: 'Best', district: 'vancouver', x: vancouver.x, z: vancouver.z })
    const best = layout.towers.filter((t) => t.company === 'Best')
    for (const t of best) expect(Math.hypot(t.x - vancouver.x, t.z - vancouver.z)).toBeLessThan(2)
    const other = layout.towers.find((t) => t.company === 'Other')!
    expect(Math.hypot(other.x - vancouver.x, other.z - vancouver.z)).toBeGreaterThan(3)
  })

  it('spreads remote jobs evenly round the ring, the best at the front', () => {
    const layout = layoutCity([job('r1', { remote: true, score: 90 }), job('r2', { remote: true, score: 40 })])
    const [first, second] = layout.towers
    expect(first.id).toBe('r1')
    expect(first.x).toBeCloseTo(0)
    expect(first.z).toBeCloseTo(RING.radius)
    expect(second.z).toBeCloseTo(-RING.radius)
  })

  it('keeps only the best MAX_TOWERS and says how many were left out', () => {
    const many = Array.from({ length: MAX_TOWERS + 5 }, (_, i) => job(`j${i}`, { company: `C${i % 9}`, score: i % 101 }))
    const layout = layoutCity(many)
    expect(layout.towers).toHaveLength(MAX_TOWERS)
    expect(layout.dropped).toBe(5)
    expect(Math.min(...layout.towers.map((t) => t.score))).toBeGreaterThanOrEqual(5)
  })

  it('is the same for the same jobs in any order, and empty for none', () => {
    const jobs = [job('a', { score: 70 }), job('b', { company: 'B', score: 70 }), job('c', { remote: true })]
    expect(layoutCity([...jobs].reverse())).toEqual(layoutCity(jobs))
    expect(layoutCity([])).toEqual({ towers: [], companies: [], districts: [], dropped: 0 })
  })

  it('rings lots round the centre: 6 in the first ring, then 12', () => {
    expect(lotOffset(0)).toEqual({ x: 0, z: 0 })
    const r1 = [1, 2, 3, 4, 5, 6].map((n) => Math.hypot(lotOffset(n, 1).x, lotOffset(n, 1).z))
    for (const r of r1) expect(r).toBeCloseTo(1)
    expect(Math.hypot(lotOffset(7, 1).x, lotOffset(7, 1).z)).toBeCloseTo(2)
    expect(Math.hypot(lotOffset(18, 1).x, lotOffset(18, 1).z)).toBeCloseTo(2)
    expect(Math.hypot(lotOffset(19, 1).x, lotOffset(19, 1).z)).toBeCloseTo(3)
  })
})

describe('3D job city: motion', () => {
  it('tours the best matches in turn and wraps round', () => {
    const towers = layoutCity([job('a', { score: 60 }), job('b', { score: 90 }), job('c', { score: 75 })]).towers
    const order = tourOrder(towers, 2)
    expect(order).toEqual(['b', 'c'])
    expect(tourAt(order, 0)).toBe('b')
    expect(tourAt(order, TOUR_MS)).toBe('c')
    expect(tourAt(order, TOUR_MS * 2 + 10)).toBe('b')
    expect(tourAt(order, -50)).toBe('b')
    expect(tourAt([], 1000)).toBeNull()
  })

  it('raises the towers one after another and ends when the last is up', () => {
    expect(riseProgress(0, 0)).toBe(0)
    expect(riseProgress(700, 0)).toBeGreaterThan(riseProgress(700, 3))
    expect(riseProgress(riseEndMs(10), 9)).toBe(1)
    expect(riseProgress(riseEndMs(10) - 100, 9)).toBeLessThan(1)
    expect(riseEndMs(0)).toBe(riseEndMs(1))
  })
})

describe('3D job city: review fixes', () => {
  it('stretches heights over the scores shown, so 75 and 92 look different', () => {
    expect(towerHeightIn(75, 75, 92)).toBe(HEIGHT_RANGE.min)
    expect(towerHeightIn(92, 75, 92)).toBe(HEIGHT_RANGE.max)
    expect(towerHeightIn(92, 75, 92) - towerHeightIn(75, 75, 92)).toBeGreaterThan(10)
    expect(towerHeightIn(80, 80, 80)).toBe(towerHeight(80))
    expect(towerHeightIn(200, 0, 100)).toBe(HEIGHT_RANGE.max)
    const layout = layoutCity([job('a', { score: 75 }), job('b', { company: 'B', score: 92 })])
    expect(layout.towers.map((t) => t.height)).toEqual([HEIGHT_RANGE.max, HEIGHT_RANGE.min])
  })

  it('keeps towers apart: no two demo towers closer than a tower and a half', () => {
    const towers = layoutCity(DEMO_JOBS.map((j, i) => ({ ...j, score: 75 + (i % 18) }))).towers.filter((t) => t.district !== 'remote')
    for (const a of towers) for (const b of towers) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(2)
  })

  it('picks the nearest point within the radius, or none', () => {
    const pts = [{ x: 10, y: 10 }, { x: 40, y: 10 }]
    expect(nearestWithin(pts, 12, 12, 28)).toBe(0)
    expect(nearestWithin(pts, 30, 10, 28)).toBe(1)
    expect(nearestWithin(pts, 200, 200, 28)).toBeNull()
    expect(nearestWithin([], 0, 0, 28)).toBeNull()
  })
})
