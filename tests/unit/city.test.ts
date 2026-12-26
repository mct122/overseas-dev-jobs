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
  MAP,
  project,
  inRing,
  inPolygons,
  separateLabels,
  placeLabels,
  labelEdge,
  leaderLine,
  coveredBadges,
  topMarks,
  type CityJob,
  type MapPolygon,
} from '@/lib/city'
import MAP_DATA from '@/lib/city-map.json'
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

describe('3D job city: the real map', () => {
  const land = MAP_DATA.land as MapPolygon[]
  const lakes = MAP_DATA.water as MapPolygon[]

  it('uses the same projection as the baked map, with the OpenStreetMap credit', () => {
    expect([MAP_DATA.lat0, MAP_DATA.lon0, MAP_DATA.kmPerUnit]).toEqual([MAP.lat0, MAP.lon0, MAP.kmPerUnit])
    expect(MAP_DATA.credit).toMatch(/OpenStreetMap contributors/)
    expect(project(MAP.lat0, MAP.lon0)).toEqual({ x: 0, z: 0 })
    // North is -z, east is +x; 1 km is 1 / kmPerUnit units.
    const north = project(MAP.lat0 + 1 / 111.2, MAP.lon0)
    expect(north.x).toBe(0)
    expect(north.z).toBeCloseTo(-1 / MAP.kmPerUnit, 1)
    expect(project(MAP.lat0, MAP.lon0 + 0.1).x).toBeGreaterThan(0)
  })

  it('puts every area on land at its real place, and elsewhere out at sea', () => {
    for (const d of DISTRICTS) {
      expect(project(d.lat, d.lon)).toEqual({ x: d.x, z: d.z })
      const onLand = inPolygons(land, d.x, d.z) && !inPolygons(lakes, d.x, d.z)
      expect(onLand, d.key).toBe(d.key !== 'elsewhere')
    }
    const at = (k: string) => DISTRICTS.find((d) => d.key === k)!
    expect(at('northVancouver').z).toBeLessThan(at('vancouver').z) // across the inlet to the north
    expect(at('surrey').x).toBeGreaterThan(at('burnaby').x)
    expect(at('richmond').z).toBeGreaterThan(at('vancouver').z)
  })

  it('knows water from land: Burrard Inlet and the Strait of Georgia are water, Stanley Park is land', () => {
    const inlet = project(49.296, -123.06)
    const strait = project(49.2, -123.28)
    const stanley = project(49.302, -123.142)
    expect(inPolygons(land, inlet.x, inlet.z)).toBe(false)
    expect(inPolygons(land, strait.x, strait.z)).toBe(false)
    expect(inPolygons(land, stanley.x, stanley.z)).toBe(true)
  })

  it('tests a point against a ring and its holes', () => {
    const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]]
    const hole: [number, number][] = [[4, 4], [6, 4], [6, 6], [4, 6]]
    expect(inRing(square, 5, 5)).toBe(true)
    expect(inRing(square, 11, 5)).toBe(false)
    expect(inPolygons([[square, hole]], 5, 5)).toBe(false)
    expect(inPolygons([[square, hole]], 2, 2)).toBe(true)
  })

  it('stays small enough for the page weight budget', () => {
    expect(JSON.stringify(MAP_DATA).length).toBeLessThan(80_000)
  })
})

describe('3D job city: labels', () => {
  it('leaves labels that do not touch where they are', () => {
    expect(separateLabels([{ left: 0, right: 50, top: 0, bottom: 20 }, { left: 100, right: 150, top: 0, bottom: 20 }])).toEqual([0, 0])
  })

  it('moves an area name off a job tag, never the job tag', () => {
    const dy = separateLabels([
      { left: 0, right: 80, top: 100, bottom: 120 },
      { left: 10, right: 90, top: 105, bottom: 125, fixed: true },
    ])
    expect(dy[1]).toBe(0)
    expect(Math.abs(dy[0])).toBeGreaterThan(0)
    const top = 100 + dy[0]
    expect(top + 20 <= 105 - 2 || top >= 125 + 2).toBe(true)
  })

  it('spreads a stack of overlapping names so none overlap', () => {
    const boxes = [0, 1, 2, 3].map((i) => ({ left: i * 5, right: 60 + i * 5, top: 200 + i * 4, bottom: 218 + i * 4 }))
    const dy = separateLabels(boxes)
    const placed = boxes.map((b, i) => ({ ...b, top: b.top + dy[i], bottom: b.bottom + dy[i] }))
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i], b = placed[j]
        expect(a.top < b.bottom && a.bottom > b.top).toBe(false)
      }
  })
})

describe('3D job city: the best matches stand out', () => {
  it('marks the three best jobs #1, #2, #3 by score, and carries each job title for its tag', () => {
    const jobs: CityJob[] = [55, 91, 70, 88, 91].map((score, i) => ({ id: `j${i}`, title: `Job ${i}`, company: `Co ${i}`, location: 'Vancouver, BC', remote: false, score }))
    const layout = layoutCity(jobs)
    expect([...topMarks(layout.towers)]).toEqual([['j1', 0], ['j4', 1], ['j3', 2]])
    expect(layout.towers.find((t) => t.id === 'j2')?.title).toBe('Job 2')
  })
})


describe('3D job city: rank badges stay on their towers', () => {
  it('hides a badge that a job tag covers and keeps the others', () => {
    const tag = { left: 100, right: 260, top: 50, bottom: 86 }
    const badges = [
      { left: 150, right: 180, top: 70, bottom: 86 },
      { left: 400, right: 430, top: 70, bottom: 86 },
      { left: 150, right: 180, top: 70, bottom: 86, empty: true },
    ]
    expect(coveredBadges([tag], badges)).toEqual([true, false, false])
    expect(coveredBadges([], badges)).toEqual([false, false, false])
  })
})

describe('3D world: labels kept inside the stage', () => {
  const stage = { left: 0, right: 300, top: 0, bottom: 200 }

  it('slides a label that pokes out sideways back inside', () => {
    const [left, right] = placeLabels([{ left: -20, right: 40, top: 50, bottom: 70 }, { left: 280, right: 330, top: 120, bottom: 140 }], stage)
    expect(left).toEqual({ dx: 20, dy: 0, hidden: false, edge: null })
    expect(right).toEqual({ dx: -30, dy: 0, hidden: false, edge: 'right' })
  })

  it('never shifts a label above or below the stage to make room', () => {
    const [a, b] = placeLabels([{ left: 10, right: 80, top: 2, bottom: 22 }, { left: 20, right: 90, top: 4, bottom: 24 }], stage)
    expect(a.dy).toBe(0)
    expect(b.dy).toBeGreaterThan(0)
  })

  it('hides a label with no free spot, but never the picked one', () => {
    const tight = { left: 0, right: 100, top: 0, bottom: 24 }
    const spots = placeLabels(
      [
        { left: 10, right: 80, top: 2, bottom: 22 },
        { left: 12, right: 82, top: 2, bottom: 22, fixed: true },
      ],
      tight,
    )
    expect(spots[1]).toEqual({ dx: 0, dy: 0, hidden: false, edge: null })
    expect(spots[0].hidden).toBe(true)
  })

  it('keeps a picked label inside even when it starts outside', () => {
    const [stuck] = placeLabels([{ left: 10, right: 80, top: 190, bottom: 210, fixed: true }], { left: 0, right: 300, top: 185, bottom: 200 })
    expect(stuck).toEqual({ dx: 0, dy: -10, hidden: false, edge: null })
    const [spot] = placeLabels([{ left: 10, right: 80, top: 190, bottom: 210, fixed: true }], stage)
    expect(spot.hidden).toBe(false)
    expect(210 + spot.dy).toBeLessThanOrEqual(200)
    expect(190 + spot.dy).toBeGreaterThanOrEqual(0)
  })
})

describe('3D world: hubs off the stage', () => {
  const stage = { left: 0, right: 300, top: 0, bottom: 200 }
  it('names the edge a label lies beyond, and none for a label on the stage', () => {
    expect(labelEdge({ left: -80, right: -20, top: 50, bottom: 70 }, stage)).toBe('left')
    expect(labelEdge({ left: 290, right: 350, top: 50, bottom: 70 }, stage)).toBe('right')
    expect(labelEdge({ left: 10, right: 70, top: -30, bottom: -10 }, stage)).toBe('top')
    expect(labelEdge({ left: 10, right: 70, top: 195, bottom: 215 }, stage)).toBe('bottom')
    expect(labelEdge({ left: -10, right: 50, top: 50, bottom: 70 }, stage)).toBeNull()
  })

  it('slides an off-stage label to the edge and marks it', () => {
    const [spot] = placeLabels([{ left: -80, right: -20, top: 50, bottom: 70 }], stage)
    expect(spot).toEqual({ dx: 80, dy: 0, hidden: false, edge: 'left' })
  })
})

describe('3D world: leaders for moved tags', () => {
  const tag = { left: 100, right: 160, top: 40, bottom: 60 }
  it('runs from the bottom edge down to a pillar top below the tag', () => {
    expect(leaderLine(tag, { x: 130, y: 100 })).toEqual({ fromY: 10, len: 40, deg: 90 })
  })
  it('runs from the top edge up to a pillar top above the tag, at an angle', () => {
    const l = leaderLine(tag, { x: 160, y: 10 })!
    expect(l.fromY).toBe(-10)
    expect(l.len).toBe(42)
    expect(l.deg).toBe(-45)
  })
  it('draws none when the pillar top is right by the tag', () => {
    expect(leaderLine(tag, { x: 130, y: 65 })).toBeNull()
    expect(leaderLine(tag, { x: 200, y: 50 })).toBeNull()
  })
})
