import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { DISTRICTS, RING, nearestWithin, riseEndMs, riseProgress, type CityLayout, type DistrictKey } from '@/lib/city'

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
  /** A tower was clicked or tapped (null: empty space). */
  onPick: (id: string | null) => void
}

type TowerMesh = { id: string; group: THREE.Group; body: THREE.Mesh; beam: THREE.Mesh; tag: CSS2DObject; index: number }

const BG = 0x070d1a
const VIEW_DISTANCE = 70
/** The camera looks at the middle of the areas, a little south of downtown. */
const CENTRE = new THREE.Vector3(0, 3, 4)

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
  private still: boolean
  private running = false
  private target = CENTRE.clone()
  private areaTags: HTMLElement[] = []

  constructor(
    private container: HTMLElement,
    layout: CityLayout,
    private options: CitySceneOptions,
  ) {
    this.still = options.still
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
    scene.fog = new THREE.FogExp2(BG, 0.0085)
    scene.add(new THREE.HemisphereLight(0x6c8cff, 0x0b1426, 1.3))
    const sun = new THREE.DirectionalLight(0x9fb8ff, 1.2)
    sun.position.set(-30, 50, 20)
    scene.add(sun)

    this.buildLand()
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
    this.resizeObserver = new ResizeObserver(() => this.fit())
    this.resizeObserver.observe(container)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.fit()
    this.play()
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

  private buildLand() {
    const water = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(400, 400)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x0a1830, roughness: 0.35, metalness: 0.6 })),
    )
    water.rotation.x = -Math.PI / 2
    water.position.y = -0.05
    this.scene.add(water)

    const land = this.track(new THREE.MeshStandardMaterial({ color: 0x15233f, roughness: 0.9, emissive: 0x0a1630, emissiveIntensity: 0.5 }))
    const slab = (shape: THREE.Shape) => {
      const mesh = new THREE.Mesh(this.track(new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false })), land)
      mesh.rotation.x = -Math.PI / 2
      mesh.position.y = -0.6
      this.scene.add(mesh)
      // A lit shoreline, so land and water read apart.
      const pts = shape.getPoints(24).map((p) => new THREE.Vector3(p.x, 0.02, -p.y))
      const shore = new THREE.LineLoop(this.track(new THREE.BufferGeometry().setFromPoints(pts)), shoreMat)
      this.scene.add(shore)
    }
    const shoreMat = this.track(new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.7 }))
    // The mainland south of the inlet (Vancouver, Burnaby, Richmond, Surrey) as one shore, the North Shore above it, and an island for elsewhere.
    const main = new THREE.Shape()
    main.moveTo(-16, 8)
    main.bezierCurveTo(-18, -4, -10, 3, -8, -8)
    main.lineTo(46, -8)
    main.lineTo(46, -46)
    main.lineTo(-16, -46)
    main.lineTo(-16, 8)
    slab(main)
    const north = new THREE.Shape()
    north.moveTo(-40, 13)
    north.lineTo(46, 13)
    north.lineTo(46, 60)
    north.lineTo(-40, 60)
    north.lineTo(-40, 13)
    slab(north)
    const island = new THREE.Shape()
    island.moveTo(-44, -16)
    island.bezierCurveTo(-40, -12, -22, -14, -20, -22)
    island.bezierCurveTo(-18, -32, -36, -36, -44, -30)
    island.lineTo(-44, -16)
    slab(island)

    // Background blocks, seeded so the city looks the same on every visit.
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const cells: [number, number, number][] = []
    for (let x = -14; x <= 44; x += 2.4) for (let z = -6; z <= 44; z += 2.4) if (rnd() > 0.45) cells.push([x, z, 0.4 + Math.pow(rnd(), 3) * 3])
    for (let x = -38; x <= 44; x += 2.8) for (let z = -58; z <= -15; z += 2.8) if (rnd() > 0.55) cells.push([x, z, 0.3 + rnd() * 1.2])
    const geo = this.track(new THREE.BoxGeometry(1, 1, 1))
    geo.translate(0, 0.5, 0)
    const mat = this.track(new THREE.MeshStandardMaterial({ color: 0x223664, roughness: 0.7, emissive: 0x12285a, emissiveIntensity: 0.8 }))
    const blocks = new THREE.InstancedMesh(geo, mat, cells.length)
    const m = new THREE.Matrix4()
    cells.forEach(([x, z, h], i) => {
      m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(1.4, h, 1.4))
      blocks.setMatrixAt(i, m)
    })
    this.scene.add(blocks)

    // Street grid on the mainland and the North Shore: faint lit lines between the blocks.
    const roads: THREE.Vector3[] = []
    const line = (x1: number, z1: number, x2: number, z2: number) => roads.push(new THREE.Vector3(x1, 0.03, z1), new THREE.Vector3(x2, 0.03, z2))
    for (let x = -13.2; x <= 44; x += 7.2) { line(x, -7, x, 44); line(x, -58, x, -15) }
    for (let z = -5; z <= 44; z += 7.2) line(-14, z, 45, z)
    for (let z = -57; z <= -15; z += 7.2) line(-38, z, 45, z)
    const roadMat = this.track(new THREE.LineBasicMaterial({ color: 0x4d7fe0, transparent: true, opacity: 0.28 }))
    this.scene.add(new THREE.LineSegments(this.track(new THREE.BufferGeometry().setFromPoints(roads)), roadMat))

    for (const d of DISTRICTS) {
      const tag = this.label(this.options.districtLabel(d.key), 'city-area')
      // Beside the area's lots (south, or north for the North Shore across the inlet), so towers do not cover it.
      tag.position.set(d.x, 0.4, d.key === 'northVancouver' ? d.z - 7 : d.z + 8.5)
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
      const tag = this.label(this.options.districtLabel('remote'), 'city-area')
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

    layout.towers.forEach((t, index) => {
      const color = new THREE.Color(t.color)
      const group = new THREE.Group()
      group.position.set(t.x, t.y, t.z)
      const body = new THREE.Mesh(
        boxGeo,
        this.track(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, transparent: true, opacity: 0.92, roughness: 0.3 })),
      )
      body.scale.y = t.height
      body.userData.id = t.id
      const cap = new THREE.Mesh(capGeo, this.track(new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(1.5) })))
      cap.position.y = t.height
      const beam = new THREE.Mesh(beamGeo, this.track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide })))
      beam.position.y = 0.08
      group.add(body, cap, beam)
      if (t.district === 'remote') group.add(new THREE.Mesh(padGeo, padMat))
      const tag = this.label(`${t.company.replace(/\s*\(fictional\)$/i, '')} · ${t.score}`, 'city-tag')
      tag.position.y = t.height + 1.3
      tag.visible = false
      group.add(tag)
      this.scene.add(group)
      this.towers.push({ id: t.id, group, body, beam, tag, index })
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
    if (e.pointerType !== 'mouse') return
    const id = this.towerAt(e)
    if (id === this.hovered) return
    this.hovered = id
    this.renderer.domElement.style.cursor = id ? 'pointer' : ''
    this.draw()
  }

  private down: { x: number; y: number } | null = null
  private onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY }
  }
  private onClick = (e: PointerEvent) => {
    // A drag or scroll is not a pick.
    if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 10) return
    this.options.onPick(this.towerAt(e))
  }

  private draw() {
    const ms = performance.now() - this.start
    const still = this.still
    const t = ms / 1000
    for (const tower of this.towers) {
      const k = still ? 1 : riseProgress(ms, tower.index)
      tower.group.scale.y = Math.max(0.001, k)
      const lit = tower.id === this.selected || tower.id === this.hovered
      tower.tag.visible = lit && k > 0.99
      const sel = tower.id === this.selected
      ;(tower.beam.material as THREE.MeshBasicMaterial).opacity = sel ? (still ? 0.85 : 0.7 + Math.sin(t * 4) * 0.2) : 0
      tower.beam.scale.setScalar(sel && !still ? 1 + Math.sin(t * 4) * 0.08 : 1)
      ;(tower.body.material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 1.1 : 0.55
    }
    if (!still) this.ring.rotation.z = t * 0.05
    // Camera: a slow orbit (a fixed angle when still), leaning towards the highlighted tower.
    const angle = still ? 0.9 : 0.9 + t * 0.035
    const goal = CENTRE.clone()
    const pick = this.towers.find((x) => x.id === this.selected)
    if (pick) {
      const p = new THREE.Vector3()
      pick.group.getWorldPosition(p)
      goal.lerp(p.setY(3), 0.3)
    }
    if (still || ms < riseEndMs(this.towers.length)) this.target.copy(goal)
    else this.target.lerp(goal, 0.05)
    // Portrait stages look down more steeply, so the map fills the height instead of the sky.
    const portrait = this.camera.aspect < 1
    const across = portrait ? VIEW_DISTANCE * 0.62 : VIEW_DISTANCE
    const up = portrait ? VIEW_DISTANCE * 1.05 : VIEW_DISTANCE * 0.6
    this.camera.position.set(CENTRE.x + Math.cos(angle) * across, up, CENTRE.z + Math.sin(angle) * across)
    this.camera.lookAt(this.target)
    if (this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
    this.labels.render(this.scene, this.camera)
    // The label renderer stacks by depth; area names always go under the job tags.
    for (const el of this.areaTags) el.style.zIndex = '0'
    for (const tw of this.towers) (tw.tag.element as HTMLElement).style.zIndex = '10000'
  }

  dispose() {
    this.stop()
    this.resizeObserver.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.removeEventListener('pointerdown', this.onDown)
    this.renderer.domElement.removeEventListener('pointerup', this.onClick)
    for (const d of this.disposables) d.dispose()
    this.composer?.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.labels.domElement.remove()
  }
}
