import type { Job } from './types'

// Layout rules for the 3D job city (components/city/). Pure functions, so they
// can be unit tested without WebGL: where each job's tower stands, how tall
// it is and its colour. One tower per job; office jobs stand at their area's
// real place on a map of Metro Vancouver (lib/city-map.json, from OpenStreetMap),
// grouped by company, and remote jobs float on a ring.

/** What the city needs from a scored job. */
export type CityJob = Pick<Job, 'id' | 'title' | 'company' | 'location' | 'remote'> & { score: number }

export type DistrictKey = 'vancouver' | 'northVancouver' | 'burnaby' | 'richmond' | 'surrey' | 'elsewhere' | 'remote'

/**
 * The map projection shared with scripts/build-city-map.py: scene units of
 * MAP.kmPerUnit km, x to the east and z to the south of (lat0, lon0).
 */
export const MAP = { lat0: 49.24, lon0: -123.0, kmPerUnit: 0.5 } as const

/** Scene position of a latitude / longitude (equirectangular, fine at city scale). */
export function project(lat: number, lon: number): { x: number; z: number } {
  const x = ((lon - MAP.lon0) * Math.cos((MAP.lat0 * Math.PI) / 180) * 111.32) / MAP.kmPerUnit
  const z = ((MAP.lat0 - lat) * 111.2) / MAP.kmPerUnit
  return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }
}

const area = (key: Exclude<DistrictKey, 'remote'>, lat: number, lon: number, pattern: RegExp | null) => ({ key, lat, lon, ...project(lat, lon), pattern })

/**
 * Areas at their real place on the map. Order matters: the first pattern that
 * matches the location wins ("North Vancouver" before "Vancouver"). Anything
 * else in an office goes to "elsewhere", an island in the Strait of Georgia
 * west of Richmond (Victoria, other cities). Vancouver's lots centre on
 * Broadway, south of downtown, so they stay clear of the inlet.
 */
export const DISTRICTS: { key: Exclude<DistrictKey, 'remote'>; lat: number; lon: number; x: number; z: number; pattern: RegExp | null }[] = [
  area('northVancouver', 49.315, -123.075, /north\s+vancouver|west\s+vancouver/i),
  area('vancouver', 49.263, -123.115, /vancouver/i),
  area('burnaby', 49.226, -123.0, /burnaby|new\s+westminster|coquitlam/i),
  area('richmond', 49.166, -123.136, /richmond|delta/i),
  area('surrey', 49.189, -122.849, /surrey|langley/i),
  area('elsewhere', 49.15, -123.26, null),
]

/** The ring of remote jobs: radius and height above the water. */
export const RING = { radius: 30, y: 9 } as const
/** Most towers drawn; the best scores are kept. */
export const MAX_TOWERS = 80
/** Distance between company lots in an area, and between towers of one company. */
export const LOT_SPACING = 5.6
export const TOWER_SPACING = 2.1
/** Towers per row inside a company lot. */
export const LOT_COLUMNS = 2

/** The area a job stands in: remote first (a remote job floats on the ring wherever its company is). */
export function districtOf(job: Pick<CityJob, 'location' | 'remote'>): DistrictKey {
  if (job.remote) return 'remote'
  for (const d of DISTRICTS) if (d.pattern?.test(job.location)) return d.key
  return 'elsewhere'
}

/** Tower height for a score (0–100 is clamped): 1 unit for 0, 13 for 100. */
export function towerHeight(score: number): number {
  return 1 + Math.min(100, Math.max(0, score)) * 0.12
}

/** Shortest and tallest tower in the city, in scene units. */
export const HEIGHT_RANGE = { min: 2, max: 14 } as const

/**
 * Tower height for a score among the scores shown: the lowest stands HEIGHT_RANGE.min tall and the highest
 * HEIGHT_RANGE.max, so 75 and 92 look different even when every job scores well. One score (or all equal)
 * stands at the plain towerHeight.
 */
export function towerHeightIn(score: number, low: number, high: number): number {
  if (!(high > low)) return towerHeight(score)
  const k = Math.min(1, Math.max(0, (score - low) / (high - low)))
  return HEIGHT_RANGE.min + k * (HEIGHT_RANGE.max - HEIGHT_RANGE.min)
}

/**
 * The point nearest to (x, y) within `radius` pixels (index), or null. Phones use it so a tap near a
 * thin tower still picks it.
 */
export function nearestWithin(points: { x: number; y: number }[], x: number, y: number, radius: number): number | null {
  let best: number | null = null
  let bestD = radius
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.y - y)
    if (d <= bestD) {
      best = i
      bestD = d
    }
  })
  return best
}

// Colour ramp from a weak to a strong match: navy, the app's cobalt, cyan, lime.
const RAMP = [0x1d3a8a, 0x2f6fed, 0x22d3ee, 0xa3e635]
/** Scores at or below LOW are the first colour, at or above HIGH the last. */
export const COLOR_RANGE = { low: 40, high: 85 } as const

/** Tower colour (0xRRGGBB) for a score, interpolated along the ramp. */
export function scoreColor(score: number): number {
  const t = Math.min(1, Math.max(0, (score - COLOR_RANGE.low) / (COLOR_RANGE.high - COLOR_RANGE.low))) * (RAMP.length - 1)
  const i = Math.min(RAMP.length - 2, Math.floor(t))
  const f = t - i
  const a = RAMP[i]
  const b = RAMP[i + 1]
  const mix = (shift: number) => Math.round(((a >> shift) & 0xff) * (1 - f) + ((b >> shift) & 0xff) * f)
  return (mix(16) << 16) | (mix(8) << 8) | mix(0)
}

/**
 * Offset of the n-th lot from its area's centre: the first in the middle,
 * then rings of 6, 12, 18 … lots around it.
 */
export function lotOffset(n: number, spacing = LOT_SPACING): { x: number; z: number } {
  if (n <= 0) return { x: 0, z: 0 }
  let ring = 1
  let first = 1
  while (n >= first + 6 * ring) {
    first += 6 * ring
    ring += 1
  }
  const slots = 6 * ring
  const angle = ((n - first) / slots) * Math.PI * 2 + ring * 0.5
  return { x: Math.cos(angle) * ring * spacing, z: Math.sin(angle) * ring * spacing }
}

export type Tower = {
  id: string
  district: DistrictKey
  company: string
  /** Job title, shown with the company when the tower is picked or hovered. */
  title: string
  score: number
  x: number
  /** Height of the tower's base: 0 on land, RING.y on the remote ring. */
  y: number
  z: number
  height: number
  color: number
}

export type CityLayout = {
  towers: Tower[]
  /** One tag per company lot on land. */
  companies: { name: string; district: DistrictKey; x: number; z: number }[]
  /** Areas with at least one tower, and how many. */
  districts: { key: DistrictKey; count: number }[]
  /** Jobs left out because of MAX_TOWERS. */
  dropped: number
}

const byScore = (a: CityJob, b: CityJob) => b.score - a.score || a.company.localeCompare(b.company) || a.id.localeCompare(b.id)

/** Places every job (best MAX_TOWERS) in the city. The same jobs always give the same layout. */
export function layoutCity(jobs: CityJob[], max = MAX_TOWERS): CityLayout {
  const kept = [...jobs].sort(byScore).slice(0, max)
  const scores = kept.map((j) => j.score)
  const low = Math.min(...scores)
  const high = Math.max(...scores)
  const heightOf = (score: number) => towerHeightIn(score, low, high)
  const towers: Tower[] = []
  const companies: CityLayout['companies'] = []
  const counts = new Map<DistrictKey, number>()

  // Land: per area, companies by their best score (the best stands in the middle).
  for (const d of DISTRICTS) {
    const here = kept.filter((j) => districtOf(j) === d.key)
    if (!here.length) continue
    counts.set(d.key, here.length)
    const order: string[] = []
    for (const j of here) if (!order.includes(j.company)) order.push(j.company)
    order.forEach((company, n) => {
      const lot = lotOffset(n)
      const cx = d.x + lot.x
      const cz = d.z + lot.z
      companies.push({ name: company, district: d.key, x: cx, z: cz })
      const own = here.filter((j) => j.company === company)
      const rows = Math.ceil(own.length / LOT_COLUMNS)
      own.forEach((j, k) => {
        const col = k % LOT_COLUMNS
        const row = Math.floor(k / LOT_COLUMNS)
        const cols = Math.min(LOT_COLUMNS, own.length)
        towers.push({
          id: j.id,
          district: d.key,
          company,
          title: j.title,
          score: j.score,
          x: cx + (col - (cols - 1) / 2) * TOWER_SPACING,
          y: 0,
          z: cz + (row - (rows - 1) / 2) * TOWER_SPACING,
          height: heightOf(j.score),
          color: scoreColor(j.score),
        })
      })
    })
  }

  // Remote: evenly round the ring, best score at the front (towards the camera's start).
  const remote = kept.filter((j) => districtOf(j) === 'remote')
  if (remote.length) counts.set('remote', remote.length)
  remote.forEach((j, k) => {
    const angle = Math.PI / 2 + (k / remote.length) * Math.PI * 2
    towers.push({
      id: j.id,
      district: 'remote',
      company: j.company,
      title: j.title,
      score: j.score,
      x: Math.cos(angle) * RING.radius,
      y: RING.y,
      z: Math.sin(angle) * RING.radius,
      height: heightOf(j.score),
      color: scoreColor(j.score),
    })
  })

  const districts = [...DISTRICTS.map((d) => d.key), 'remote' as const]
    .filter((key) => counts.has(key))
    .map((key) => ({ key, count: counts.get(key) ?? 0 }))
  return { towers, companies, districts, dropped: jobs.length - kept.length }
}

/** Towers the tour visits in turn when nothing is picked: the best scores first. */
export const TOUR_SIZE = 6
/** How long the tour stays on one tower. */
export const TOUR_MS = 4000

/** The best few jobs get a rank badge (#1, #2, #3) and a wider tower, so they stand out at a glance. */
export const TOP_MARKS = 3

/** Rank (0-based) of each of the best TOP_MARKS towers, by score. */
export function topMarks(towers: Tower[], size = TOP_MARKS): Map<string, number> {
  return new Map(tourOrder(towers, size).map((id, i) => [id, i]))
}

export function tourOrder(towers: Tower[], size = TOUR_SIZE): string[] {
  return [...towers]
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, size)
    .map((t) => t.id)
}

/** The tower the tour shows `ms` after it started (null when there are none). */
export function tourAt(order: string[], ms: number, stepMs = TOUR_MS): string | null {
  if (!order.length) return null
  return order[Math.floor(Math.max(0, ms) / stepMs) % order.length]
}

/** How far a tower has risen (0–1), `ms` after the city appeared; tower `index` starts a little later than the one before. */
export function riseProgress(ms: number, index: number): number {
  const t = (ms - 300 - index * 60) / 900
  const k = Math.min(1, Math.max(0, t))
  return 1 - Math.pow(1 - k, 3)
}

/** The whole intro has ended (every tower is up) after this long. */
export function riseEndMs(count: number): number {
  return 300 + Math.max(0, count - 1) * 60 + 900
}

/** One polygon of the baked map: the outer ring first, then holes; points are [x, z]. */
export type MapPolygon = [number, number][][]

/** Even-odd test: is (x, z) inside the ring? */
export function inRing(ring: [number, number][], x: number, z: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i]
    const [xj, zj] = ring[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/** Is (x, z) inside any of the polygons (and not in one of its holes)? */
export function inPolygons(polygons: MapPolygon[], x: number, z: number): boolean {
  return polygons.some(([outer, ...holes]) => inRing(outer, x, z) && !holes.some((h) => inRing(h, x, z)))
}

/** A label on screen, in pixels. `fixed` labels (job tags) never move; the others make room for them. */
export type LabelBox = { left: number; right: number; top: number; bottom: number; fixed?: boolean; empty?: boolean }

/**
 * Vertical nudges (px) that keep labels from overlapping: fixed labels stay put, then each other
 * label takes the smallest shift (0, up, down, up further…) that clears every label already placed.
 */
export function separateLabels(boxes: LabelBox[], gap = 2, tries = 8): number[] {
  const dy = boxes.map(() => 0)
  const placed: LabelBox[] = []
  const hits = (b: LabelBox, d: number) =>
    placed.some((p) => b.left < p.right + gap && b.right > p.left - gap && b.top + d < p.bottom + gap && b.bottom + d > p.top - gap)
  const order = boxes.map((_, i) => i).sort((a, b) => Number(!!boxes[b].fixed) - Number(!!boxes[a].fixed))
  for (const i of order) {
    const b = boxes[i]
    if (!b.fixed) {
      const step = b.bottom - b.top + gap
      const shifts = [0, ...Array.from({ length: tries }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil((k + 1) / 2) * step)]
      dy[i] = shifts.find((d) => !hits(b, d)) ?? 0
    }
    placed.push({ ...b, top: b.top + dy[i], bottom: b.bottom + dy[i] })
  }
  return dy
}


/** Which edge of the stage a label's own spot lies beyond (its centre is outside), or null when it is on the stage. */
export type LabelEdge = 'left' | 'right' | 'top' | 'bottom' | null

/** Where a label ends up: moved by (dx, dy) px, or hidden when there is no free spot inside the stage; `edge` marks a label whose hub is off the stage. */
export type LabelSpot = { dx: number; dy: number; hidden: boolean; edge: LabelEdge }

/**
 * A thin leader from a tag that was moved off its pillar back to the pillar's top: it starts at the middle of
 * the tag's bottom edge (or top edge, for a pillar above the tag) and is given relative to the tag's centre.
 * Null when the pillar top is within `min` px of the tag vertically (the tag still reads as its own).
 */
export function leaderLine(
  b: Omit<LabelBox, 'fixed' | 'empty'>,
  anchor: { x: number; y: number },
  min = 10,
): { fromY: number; len: number; deg: number } | null {
  const cx = (b.left + b.right) / 2
  const cy = (b.top + b.bottom) / 2
  const below = anchor.y > cy
  const sy = below ? b.bottom : b.top
  const vx = anchor.x - cx
  const vy = anchor.y - sy
  if ((below ? vy : -vy) < min) return null
  return { fromY: Math.round(sy - cy), len: Math.round(Math.hypot(vx, vy)), deg: Math.round((Math.atan2(vy, vx) * 180) / Math.PI) }
}

/** The edge a box's centre lies beyond, if any (left/right first). */
export function labelEdge(b: Omit<LabelBox, 'fixed' | 'empty'>, bounds: Omit<LabelBox, 'fixed' | 'empty'>): LabelEdge {
  const cx = (b.left + b.right) / 2
  const cy = (b.top + b.bottom) / 2
  if (cx < bounds.left) return 'left'
  if (cx > bounds.right) return 'right'
  if (cy < bounds.top) return 'top'
  if (cy > bounds.bottom) return 'bottom'
  return null
}

/**
 * Like `separateLabels`, but every label also stays inside `bounds` (the stage): it is first slid
 * sideways back inside, then takes the smallest vertical shift that is free and still inside.
 * A label with no such spot is hidden rather than drawn over another one or off the stage;
 * fixed labels (the picked hub) are never hidden, only kept inside.
 */
export function placeLabels(boxes: LabelBox[], bounds: Omit<LabelBox, 'fixed' | 'empty'>, gap = 2, tries = 6): LabelSpot[] {
  const out: LabelSpot[] = boxes.map(() => ({ dx: 0, dy: 0, hidden: false, edge: null }))
  const placed: LabelBox[] = []
  const hits = (l: number, r: number, t: number, b: number) =>
    placed.some((p) => l < p.right + gap && r > p.left - gap && t < p.bottom + gap && b > p.top - gap)
  const order = boxes.map((_, i) => i).sort((a, b) => Number(!!boxes[b].fixed) - Number(!!boxes[a].fixed))
  for (const i of order) {
    const b = boxes[i]
    const edge = labelEdge(b, bounds)
    let dx = 0
    if (b.left < bounds.left) dx = bounds.left - b.left
    else if (b.right > bounds.right) dx = bounds.right - b.right
    const step = b.bottom - b.top + gap
    const shifts = [0, ...Array.from({ length: tries }, (_, k) => (k % 2 ? 1 : -1) * Math.ceil((k + 1) / 2) * step)]
    const inside = (d: number) => b.top + d >= bounds.top && b.bottom + d <= bounds.bottom
    let dy = shifts.find((d) => inside(d) && !hits(b.left + dx, b.right + dx, b.top + d, b.bottom + d))
    if (dy === undefined) {
      if (!b.fixed) {
        out[i] = { dx: 0, dy: 0, hidden: true, edge }
        continue
      }
      dy = b.top < bounds.top ? bounds.top - b.top : b.bottom > bounds.bottom ? bounds.bottom - b.bottom : 0
    }
    out[i] = { dx, dy, hidden: false, edge }
    placed.push({ left: b.left + dx, right: b.right + dx, top: b.top + dy, bottom: b.bottom + dy })
  }
  return out
}

/** For each badge, whether it overlaps any of the tags (so it can be hidden instead of moved off its tower). */
export function coveredBadges(tags: LabelBox[], badges: LabelBox[], gap = 2): boolean[] {
  return badges.map(
    (b) => !b.empty && tags.some((t) => !t.empty && b.left < t.right + gap && b.right > t.left - gap && b.top < t.bottom + gap && b.bottom > t.top - gap),
  )
}
