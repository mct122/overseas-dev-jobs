import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { DISTRICTS, RING, inPolygons, nearestWithin, riseEndMs, riseProgress, separateLabels, topMarks, coveredBadges, type CityLayout, type DistrictKey, type MapPolygon } from '@/lib/city'
import MAP_DATA from '@/lib/city-map.json'

// The 3D job city: an imperative Three.js scene, loaded only by the 3D page.
// Every rule (where a tower stands, its height and colour, the tour) is in
// lib/city.ts; this file only draws them. Text goes into labels with
// textContent only (company names come from job postings).

/** True when the browser can create a WebGL context. */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export type CitySceneOptions = {
  /** Phone-sized stage: lower pixel ratio, no bloom, no antialiasing. */
  small: boolean
  /** No animation: towers stand at full height, the camera does not move, frames are drawn on demand. */
  still: boolean
  /** Area names in the current language. */
  districtLabel: (key: DistrictKey) => string
  /** Name of the ring of remote jobs, shown on the ring itself. */
  ringLabel?: string
  /** A tower was clicked or tapped (null: empty space). */
  onPick: (id: string | null) => void
  /** The visitor turned or zoomed the camera. */
  onCameraMove?: () => void
}

type TowerMesh = { id: string; group: THREE.Group; body: THREE.Mesh; beam: THREE.Mesh; tag: CSS2DObject; rank: CSS2DObject | null; index: number }

const BG = 0x070d1a
const VIEW_DISTANCE = 78
/** The camera looks at the middle of the areas, between Vancouver, Burnaby and Richmond. */
const CENTRE = new THREE.Vector3(-4, 3, 3)

export class CityScene {
  private renderer: THREE.WebGLRenderer
  private labels: CSS2DRenderer
  private composer: EffectComposer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500)
  private towers: TowerMesh[] = []
  private ring: THREE.Mesh
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private disposables: { dispose: () => void }[] = []
  private resizeObserver: ResizeObserver
  private frame = 0
  private start = performance.now()
  private selected: string | null = null
  private hovered: string | null = null
  /** False until the shaders are compiled off the main thread (no long task on first paint). */
  private compiled = false
  private still: boolean
  private running = false
  private target = CENTRE.clone()
  private areaTags: HTMLElement[] = []
  /** Camera the visitor can move: orbit angle, height factor and zoom. `moved` stops the automatic orbit until reset. */
  private view = { angle: 0.9, tilt: 1, zoom: 1, moved: false }
  private orbitAt = 0
  private lastMs = 0
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch = 0

  constructor(
    private container: HTMLElement,
    layout: CityLayout,
    private options: CitySceneOptions,
  ) {
    this.still = options.still
    container.dataset.camera = 'auto'
    this.renderer = new THREE.WebGLRenderer({ antialias: !options.small, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.small ? 1.5 : 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.domElement.dataset.testid = 'city-canvas'
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    Object.assign(this.renderer.domElement.style, { position: 'absolute', inset: '0', display: 'block' })
    container.appendChild(this.renderer.domElement)

    this.labels = new CSS2DRenderer()
    Object.assign(this.labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' })
    this.labels.domElement.setAttribute('aria-hidden', 'true')
    container.appendChild(this.labels.domElement)

    const scene = this.scene
    scene.background = new THREE.Color(BG)
    scene.fog = new THREE.FogExp2(BG, 0.0065)
    scene.add(new THREE.HemisphereLight(0x6c8cff, 0x0b1426, 1.3))
    const sun = new THREE.DirectionalLight(0x9fb8ff, 1.2)
    sun.position.set(-30, 50, 20)
    scene.add(sun)

    this.buildLand(layout)
    this.ring = this.buildRing(layout)
    this.buildTowers(layout)

    if (!options.small) {
      this.composer = new EffectComposer(this.renderer)
      this.composer.addPass(new RenderPass(scene, this.camera))
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.6, 0.18))
      this.composer.addPass(new OutputPass())
    }

    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.addEventListener('pointerdown', this.onDown)
    this.renderer.domElement.addEventListener('pointerup', this.onClick)
    this.renderer.domElement.addEventListener('pointercancel', this.onUp)
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false })
    this.renderer.domElement.addEventListener('dblclick', this.onDouble)
    // One finger: a sideways drag turns the city, an up-down swipe still scrolls the page; two fingers zoom.
    this.renderer.domElement.style.touchAction = 'pan-y'
    this.resizeObserver = new ResizeObserver(() => this.fit())
    this.resizeObserver.observe(container)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.fit()
    this.play()
    // Compile the shaders in parallel (KHR_parallel_shader_compile) before the first frame, instead of
    // in one long blocking task inside the first render.
    const compile = typeof this.renderer.compileAsync === 'function' ? this.renderer.compileAsync(this.scene, this.camera) : Promise.resolve()
    compile
      .catch(() => undefined)
      .then(() => {
        this.compiled = true
        this.draw()
      })
  }

  private track<T extends { dispose: () => void }>(thing: T): T {
    this.disposables.push(thing)
    return thing
  }

  private label(text: string, className: string): CSS2DObject {
    const el = document.createElement('div')
    el.className = className
    el.textContent = text
    return new CSS2DObject(el)
  }

  private buildLand(layout: CityLayout) {
    const water = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(600, 600)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x0a1830, roughness: 0.35, metalness: 0.6 })),
    )
    water.rotation.x = -Math.PI / 2
    water.position.y = -0.05
    this.scene.add(water)

    // The real map (OpenStreetMap, baked by scripts/build-city-map.py): land, lakes and rivers, parks, roads.
    const toShape = ([outer, ...holes]: MapPolygon) => {
      const shape = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)))
      shape.holes = holes.map((h) => new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))))
      return shape
    }
    const flat = (polygons: MapPolygon[], color: number, y: number, emissive = 0, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      if (!polygons.length) return
      const geo = this.track(new THREE.ShapeGeometry(polygons.map(toShape)))
      geo.rotateX(-Math.PI / 2)
      const mesh = new THREE.Mesh(geo, this.track(new THREE.MeshStandardMaterial({ color, roughness: 0.9, emissive, emissiveIntensity: 0.6, ...extra })))
      mesh.position.y = y
      this.scene.add(mesh)
    }
    const land = MAP_DATA.land as MapPolygon[]
    const lakes = MAP_DATA.water as MapPolygon[]
    const parks = MAP_DATA.parks as MapPolygon[]
    flat(land, 0x1a2a48, 0, 0x0c1a36)
    flat(parks, 0x1d4a3c, 0.02, 0x0b2a22)
    flat(lakes, 0x0c1f3d, 0.03, 0, { roughness: 0.35, metalness: 0.6 })
    // The elsewhere island, off the map's west shore.
    const isle = DISTRICTS.find((d) => d.key === 'elsewhere')!
    const island = new THREE.Mesh(this.track(new THREE.CircleGeometry(6, 40)), this.track(new THREE.MeshStandardMaterial({ color: 0x1a2a48, emissive: 0x0c1a36, emissiveIntensity: 0.6 })))
    island.rotation.x = -Math.PI / 2
    island.position.set(isle.x, 0, isle.z)
    this.scene.add(island)

    const lines = (paths: [number, number][][], y: number, color: number, opacity: number) => {
      const pts: THREE.Vector3[] = []
      for (const path of paths) for (let i = 1; i < path.length; i++) pts.push(new THREE.Vector3(path[i - 1][0], y, path[i - 1][1]), new THREE.Vector3(path[i][0], y, path[i][1]))
      this.scene.add(new THREE.LineSegments(this.track(new THREE.BufferGeometry().setFromPoints(pts)), this.track(new THREE.LineBasicMaterial({ color, transparent: true, opacity }))))
    }
    // A lit shoreline, so land and water read apart; primary roads faint, highways bright.
    const rings = (polygons: MapPolygon[]) => polygons.flatMap((p) => p.map((r) => [...r, r[0]]))
    lines([...rings(land), [...Array(41)].map((_, i) => [isle.x + Math.cos((i / 40) * Math.PI * 2) * 6, isle.z + Math.sin((i / 40) * Math.PI * 2) * 6] as [number, number])], 0.04, 0x3b82f6, 0.75)
    lines(MAP_DATA.primary as [number, number][][], 0.05, 0x6f8fd8, 0.3)
    lines(MAP_DATA.major as [number, number][][], 0.06, 0xe0b25e, 0.45)

    // Low background blocks on land around the areas (seeded: the same city on every visit), clear of water, parks and towers.
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const cells: [number, number, number][] = []
    const [minX, minZ, maxX, maxZ] = MAP_DATA.bounds
    const near = (x: number, z: number, r: number) => layout.towers.some((t) => t.district !== 'remote' && Math.hypot(t.x - x, t.z - z) < r)
    for (let x = minX + 1; x < maxX; x += 1.6) {
      for (let z = minZ + 1; z < maxZ; z += 1.6) {
        const r = rnd()
        const h = rnd()
        const d = Math.min(...DISTRICTS.filter((a) => a.key !== 'elsewhere').map((a) => Math.hypot(a.x - x, a.z - z)))
        if (d > 16 || r < 0.35 + d / 30) continue
        if (!inPolygons(land, x, z) || inPolygons(lakes, x, z) || inPolygons(parks, x, z) || near(x, z, 1.8)) continue
        cells.push([x, z, 0.25 + Math.pow(h, 3) * (d < 6 ? 3 : 1.2)])
      }
    }
    const geo = this.track(new THREE.BoxGeometry(1, 1, 1))
    geo.translate(0, 0.5, 0)
    const mat = this.track(new THREE.MeshStandardMaterial({ color: 0x223664, roughness: 0.7, emissive: 0x12285a, emissiveIntensity: 0.8 }))
    const blocks = new THREE.InstancedMesh(geo, mat, Math.max(1, cells.length))
    const m = new THREE.Matrix4()
    cells.forEach(([x, z, h], i) => {
      m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(0.9, h, 0.9))
      blocks.setMatrixAt(i, m)
    })
    blocks.count = cells.length
    this.scene.add(blocks)

    for (const d of DISTRICTS) {
      const tag = this.label(this.options.districtLabel(d.key), 'city-area')
      // Beside the area's lots (south, or north for the North Shore across the inlet), so towers do not cover it.
      if (d.key === 'elsewhere') tag.position.set(d.x + 9, 0.4, d.z) // east of the island, so narrow stages keep it in view
      else tag.position.set(d.x, 0.4, d.key === 'northVancouver' ? d.z - 7 : d.z + 8.5)
      this.areaTags.push(tag.element as HTMLElement)
      this.scene.add(tag)
    }
  }

  private buildRing(layout: CityLayout): THREE.Mesh {
    const ring = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(RING.radius, 0.08, 8, 160)),
      this.track(new THREE.MeshBasicMaterial({ color: 0x2f6fed })),
    )
    ring.rotation.x = Math.PI / 2
    ring.position.y = RING.y
    ring.visible = layout.towers.some((t) => t.district === 'remote')
    this.scene.add(ring)
    if (ring.visible) {
      const tag = this.label(this.options.ringLabel ?? this.options.districtLabel('remote'), 'city-area city-ring')
      tag.position.set(0, RING.y + 1.2, RING.radius + 2)
      this.areaTags.push(tag.element as HTMLElement)
      this.scene.add(tag)
    }
    return ring
  }

  private buildTowers(layout: CityLayout) {
    const boxGeo = this.track(new THREE.BoxGeometry(1.1, 1, 1.1))
    boxGeo.translate(0, 0.5, 0)
    const capGeo = this.track(new THREE.BoxGeometry(1.16, 0.12, 1.16))
    const padGeo = this.track(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 24))
    const padMat = this.track(new THREE.MeshBasicMaterial({ color: 0x2f6fed, transparent: true, opacity: 0.5 }))
    // The selected tower gets a glowing ring at its base (a thin light beam read as a rendering glitch).
    const beamGeo = this.track(new THREE.RingGeometry(1.0, 1.45, 40))
    beamGeo.rotateX(-Math.PI / 2)

    const marks = topMarks(layout.towers)
    layout.towers.forEach((t, index) => {
      const color = new THREE.Color(t.color)
      const mark = marks.get(t.id)
      const group = new THREE.Group()
      group.position.set(t.x, t.y, t.z)
      const body = new THREE.Mesh(
        boxGeo,
        this.track(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, transparent: true, opacity: 0.92, roughness: 0.3 })),
      )
      body.scale.y = t.height
      body.userData.id = t.id
      // The best few jobs stand wider, so they are found at a glance.
      if (mark !== undefined) body.scale.x = body.scale.z = 1.45
      const cap = new THREE.Mesh(capGeo, this.track(new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.5) })))
      cap.position.y = t.height
      if (mark !== undefined) cap.scale.set(1.45, 1, 1.45)
      const beam = new THREE.Mesh(beamGeo, this.track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide })))
      beam.position.y = 0.08
      group.add(body, cap, beam)
      if (t.district === 'remote') group.add(new THREE.Mesh(padGeo, padMat))
      // Company and score, and the job title under them.
      const el = document.createElement('div')
      el.className = 'city-tag'
      const head = document.createElement('b')
      // A best match keeps its rank on the tag, since the badge hides while the tag shows.
      if (mark !== undefined) {
        const chip = document.createElement('i')
        chip.className = 'city-tag-rank'
        chip.textContent = `#${mark + 1}`
        head.append(chip)
      }
      head.append(`${t.company.replace(/\s*\(fictional\)$/i, '')} · ${t.score}`)
      const sub = document.createElement('span')
      sub.textContent = t.title
      el.append(head, sub)
      const tag = new CSS2DObject(el)
      tag.position.y = t.height + 1.3
      tag.visible = false
      group.add(tag)
      let rank: CSS2DObject | null = null
      if (mark !== undefined) {
        rank = this.label(`#${mark + 1}`, 'city-rank')
        rank.position.y = t.height + 1
        group.add(rank)
      }
      this.scene.add(group)
      this.towers.push({ id: t.id, group, body, beam, tag, rank, index })
    })
  }

  private fit() {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.camera.aspect = w / h
    // Narrow stages step back so the whole city stays in view.
    this.camera.fov = w / h < 1 ? 54 : 42
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.labels.setSize(w, h)
    this.composer?.setSize(w, h)
    this.draw()
  }

  /** Highlights a tower (null: none): its tag, a light beam, and the camera leans towards it. */
  setSelected(id: string | null) {
    this.selected = id
    this.draw()
  }

  setStill(still: boolean) {
    if (still === this.still) return
    this.still = still
    if (still) this.stop()
    else this.play()
    this.draw()
  }

  private onVisibility = () => {
    if (document.hidden) this.stop()
    else this.play()
  }

  private play() {
    if (this.running || this.still || document.hidden) return
    this.running = true
    const loop = () => {
      if (!this.running) return
      this.draw()
      this.frame = requestAnimationFrame(loop)
    }
    this.frame = requestAnimationFrame(loop)
  }

  private stop() {
    this.running = false
    cancelAnimationFrame(this.frame)
  }

  private towerAt(e: PointerEvent | MouseEvent): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObjects(this.towers.map((t) => t.body), false)[0]
    const id = (hit?.object.userData.id as string | undefined) ?? null
    if (id || !('pointerType' in e) || e.pointerType === 'mouse') return id
    // Touch: towers are thin on a phone, so take the nearest tower top within a finger's width.
    const p = new THREE.Vector3()
    const tops = this.towers.map((tw) => {
      tw.group.getWorldPosition(p)
      p.y += (tw.body.scale.y * tw.group.scale.y) / 2
      p.project(this.camera)
      return { x: (p.x + 1) / 2 * rect.width, y: (1 - p.y) / 2 * rect.height }
    })
    const i = nearestWithin(tops, e.clientX - rect.left, e.clientY - rect.top, 28)
    return i === null ? null : this.towers[i].id
  }

  private onPointerMove = (e: PointerEvent) => {
    const last = this.pointers.get(e.pointerId)
    if (last) {
      const dx = e.clientX - last.x
      const dy = e.clientY - last.y
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (this.pinch) this.zoomBy(this.pinch / d)
        this.pinch = d
        return
      }
      if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 4) {
        this.view.angle += dx * 0.008
        // Mouse only: up and down tilts (on touch it scrolls the page).
        if (e.pointerType === 'mouse') this.view.tilt = Math.min(1.7, Math.max(0.35, this.view.tilt + dy * 0.006))
        this.moveCamera()
        this.renderer.domElement.style.cursor = 'grabbing'
      }
      return
    }
    if (e.pointerType !== 'mouse') return
    const id = this.towerAt(e)
    if (id === this.hovered) return
    this.hovered = id
    this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab'
    this.draw()
  }

  private down: { x: number; y: number } | null = null
  private onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.pinch = 0
  }
  private onUp = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId)
    this.pinch = 0
    this.renderer.domElement.style.cursor = ''
  }
  private onClick = (e: PointerEvent) => {
    const many = this.pointers.size > 1
    this.onUp(e)
    // A drag, a pinch or a scroll is not a pick.
    if (many || (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 10)) return
    this.options.onPick(this.towerAt(e))
  }
  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.zoomBy(Math.exp(e.deltaY * 0.0012))
  }
  private onDouble = () => this.resetView()

  private moveCamera() {
    this.view.moved = true
    this.container.dataset.camera = 'moved'
    this.options.onCameraMove?.()
    this.draw()
  }

  /** Zoom by a factor (below 1 comes closer), within limits. */
  zoomBy(factor: number) {
    this.view.zoom = Math.min(1.6, Math.max(0.3, this.view.zoom * factor))
    this.moveCamera()
  }

  /** Back to the starting view, and the automatic orbit resumes. */
  resetView() {
    this.view = { angle: 0.9, tilt: 1, zoom: 1, moved: false }
    this.orbitAt = 0
    this.container.dataset.camera = 'auto'
    this.draw()
  }

  /** The visitor has moved the camera since the last reset. */
  get cameraMoved() {
    return this.view.moved
  }

  private draw() {
    if (!this.compiled) return
    const ms = performance.now() - this.start
    const still = this.still
    const t = ms / 1000
    for (const tower of this.towers) {
      const k = still ? 1 : riseProgress(ms, tower.index)
      tower.group.scale.y = Math.max(0.001, k)
      const lit = tower.id === this.selected || tower.id === this.hovered
      tower.tag.visible = lit && k > 0.99
      if (tower.rank) tower.rank.visible = !tower.tag.visible && k > 0.99
      const sel = tower.id === this.selected
      ;(tower.beam.material as THREE.MeshBasicMaterial).opacity = sel ? (still ? 0.85 : 0.7 + Math.sin(t * 4) * 0.2) : 0
      tower.beam.scale.setScalar(sel && !still ? 1 + Math.sin(t * 4) * 0.08 : 1)
      ;(tower.body.material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 1.1 : 0.55
    }
    if (!still) this.ring.rotation.z = t * 0.05
    // Camera: a slow orbit (a fixed angle when still, or once the visitor has moved it), leaning towards the highlighted tower.
    const dt = Math.min(0.1, (ms - this.lastMs) / 1000)
    this.lastMs = ms
    if (!still && !this.view.moved) this.orbitAt += dt * 0.035
    const angle = this.view.angle + this.orbitAt
    const goal = CENTRE.clone()
    const pick = this.towers.find((x) => x.id === this.selected)
    if (pick && !this.view.moved) {
      const p = new THREE.Vector3()
      pick.group.getWorldPosition(p)
      goal.lerp(p.setY(3), 0.3)
    }
    if (still || this.view.moved || ms < riseEndMs(this.towers.length)) this.target.copy(goal)
    else this.target.lerp(goal, 0.05)
    // Portrait stages look down more steeply, so the map fills the height instead of the sky.
    const portrait = this.camera.aspect < 1
    // Wide stages start a little closer, so the towers fill the frame instead of the empty south of the map.
    const distance = VIEW_DISTANCE * this.view.zoom * (portrait ? 1 : 0.94)
    const across = (portrait ? distance * 0.62 : distance) / Math.sqrt(this.view.tilt)
    const up = (portrait ? distance * 1.05 : distance * 0.6) * this.view.tilt
    this.camera.position.set(CENTRE.x + Math.cos(angle) * across, Math.max(4, up), CENTRE.z + Math.sin(angle) * across)
    this.camera.lookAt(this.target)
    if (this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
    this.labels.render(this.scene, this.camera)
    // The label renderer stacks by depth; area names always go under the job tags.
    for (const el of this.areaTags) el.style.zIndex = '0'
    for (const tw of this.towers) (tw.tag.element as HTMLElement).style.zIndex = '10000'
    this.layoutLabels()
  }

  /** Nudge area names apart from each other and from the job tags shown, so no two labels overlap. */
  private layoutLabels() {
    // Job tags and rank badges stay on their towers (a badge that moved read as the next tower's rank); only area names move.
    const tags = this.towers.filter((tw) => tw.tag.visible).map((tw) => tw.tag.element as HTMLElement)
    const ranks = this.towers.filter((tw) => tw.rank?.visible).map((tw) => tw.rank!.element as HTMLElement)
    const box = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      const prev = parseFloat(el.style.translate.split(' ')[1] || '0') || 0
      return { left: r.left, right: r.right, top: r.top - prev, bottom: r.bottom - prev, empty: r.width === 0 }
    }
    const tagBoxes = tags.map(box)
    // A badge under a job tag is hidden; the tag shows its own rank chip.
    const covered = coveredBadges(tagBoxes, ranks.map(box))
    ranks.forEach((el, i) => (el.style.visibility = covered[i] ? 'hidden' : ''))
    const fixedEls = [...tags, ...ranks.filter((_, i) => !covered[i])]
    const els = [...fixedEls, ...this.areaTags]
    const boxes = els.map((el, i) => ({ ...box(el), fixed: i < fixedEls.length }))
    const shown = boxes.map((b, i) => [b, i] as const).filter(([b]) => !b.empty)
    const dy = separateLabels(shown.map(([b]) => b))
    shown.forEach(([, i], k) => {
      if (i >= fixedEls.length) els[i].style.translate = dy[k] ? `0 ${dy[k]}px` : ''
    })
  }

  dispose() {
    this.stop()
    this.resizeObserver.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.removeEventListener('pointerdown', this.onDown)
    this.renderer.domElement.removeEventListener('pointerup', this.onClick)
    this.renderer.domElement.removeEventListener('pointercancel', this.onUp)
    this.renderer.domElement.removeEventListener('wheel', this.onWheel)
    this.renderer.domElement.removeEventListener('dblclick', this.onDouble)
    for (const d of this.disposables) d.dispose()
    this.composer?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.labels.domElement.remove()
  }
}
