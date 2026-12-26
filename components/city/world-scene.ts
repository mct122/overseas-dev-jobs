import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { leaderLine, nearestWithin, placeLabels, scoreColor, type MapPolygon } from '@/lib/city'
import { worldCentre, worldPosition } from '@/lib/world'
import MAP from '@/lib/world-map.json'

// The world job city: one glowing pillar per tech hub on a Natural Earth map.
// Pillar height follows the hub's official pay reference (in CAD); the rules
// are in lib/world.ts. Label text is set with textContent only.

/** Whether this browser can draw WebGL (same check as the Vancouver city). */
export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export type WorldPillar = {
  id: string
  name: string
  lat: number
  lon: number
  /** Pillar height in map units. */
  height: number
  /** 0..1 along the pay ramp, for the colour. */
  level: number
  /** Short pay text under the name, e.g. "CA$269k". */
  pay: string
  jobs: number
}

export type WorldSceneOptions = {
  small: boolean
  still: boolean
  onPick: (id: string | null) => void
  onCameraMove?: () => void
}

type PillarMesh = { id: string; group: THREE.Group; body: THREE.Mesh; halo: THREE.Mesh; tag: CSS2DObject; height: number }

const BG = 0x070d1a
/** Default camera tilt: about 59 degrees above the map, so the land reads as a map. */
const TILT = 1.4
/** Pillars are drawn this many times their pay height, so they stand out on a whole-world view. */
const PILLAR_SCALE = 2

export class WorldScene {
  private renderer: THREE.WebGLRenderer
  private labels: CSS2DRenderer
  private composer: EffectComposer | null = null
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(40, 1, 0.1, 600)
  private pillars: PillarMesh[] = []
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private disposables: { dispose: () => void }[] = []
  private resizeObserver: ResizeObserver
  private frame = 0
  private start = performance.now()
  private selected: string | null = null
  private hovered: string | null = null
  private compiled = false
  private still: boolean
  private running = false
  private centre: THREE.Vector3
  private target: THREE.Vector3
  private view = { angle: Math.PI / 2, tilt: TILT, zoom: 1, moved: false }
  /** Half the spread of the hubs around the centre, in map units. */
  private span = { x: 0, z: 0 }
  private pointers = new Map<number, { x: number; y: number }>()
  private pinch = 0
  private down: { x: number; y: number } | null = null

  constructor(
    private container: HTMLElement,
    pillars: WorldPillar[],
    private options: WorldSceneOptions,
  ) {
    this.still = options.still
    container.dataset.camera = 'auto'
    const c = worldCentre()
    this.centre = new THREE.Vector3(c.x, 0, c.z)
    // Tags stand above the pillars, so look a little north of the middle to centre them.
    this.centre.z -= 12
    for (const p of pillars) {
      const at = worldPosition(p.lat, p.lon)
      this.span.x = Math.max(this.span.x, Math.abs(at.x - c.x))
      this.span.z = Math.max(this.span.z, Math.abs(at.z - c.z))
    }
    this.target = this.centre.clone()
    this.renderer = new THREE.WebGLRenderer({ antialias: !options.small, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.small ? 1.5 : 2))
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.domElement.dataset.testid = 'world-canvas'
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    Object.assign(this.renderer.domElement.style, { position: 'absolute', inset: '0', display: 'block' })
    container.appendChild(this.renderer.domElement)

    this.labels = new CSS2DRenderer()
    Object.assign(this.labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' })
    this.labels.domElement.setAttribute('aria-hidden', 'true')
    container.appendChild(this.labels.domElement)

    const scene = this.scene
    scene.background = new THREE.Color(BG)
    scene.fog = new THREE.FogExp2(BG, 0.006)
    scene.add(new THREE.HemisphereLight(0x6c8cff, 0x0b1426, 1.3))
    const sun = new THREE.DirectionalLight(0x9fb8ff, 1.1)
    sun.position.set(-30, 50, 20)
    scene.add(sun)

    this.buildMap()
    this.buildPillars(pillars)

    if (!options.small) {
      this.composer = new EffectComposer(this.renderer)
      this.composer.addPass(new RenderPass(scene, this.camera))
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.6, 0.2))
      this.composer.addPass(new OutputPass())
    }

    const el = this.renderer.domElement
    el.addEventListener('pointermove', this.onPointerMove)
    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointerup', this.onClick)
    el.addEventListener('pointercancel', this.onUp)
    el.addEventListener('wheel', this.onWheel, { passive: false })
    el.addEventListener('dblclick', this.onDouble)
    el.style.touchAction = 'pan-y'
    this.resizeObserver = new ResizeObserver(() => this.fit())
    this.resizeObserver.observe(container)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.fit()
    this.play()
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

  private buildMap() {
    const sea = new THREE.Mesh(this.track(new THREE.PlaneGeometry(400, 220)), this.track(new THREE.MeshStandardMaterial({ color: 0x0a1a33, roughness: 0.9 })))
    sea.rotation.x = -Math.PI / 2
    sea.position.set(0, -0.05, -6)
    this.scene.add(sea)
    const land = MAP.land as MapPolygon[]
    const shapes = land.map(([outer, ...holes]) => {
      const s = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x, -z)))
      for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))))
      return s
    })
    const mesh = new THREE.Mesh(
      this.track(new THREE.ShapeGeometry(shapes)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x1f3560, emissive: 0x12264a, emissiveIntensity: 0.6, roughness: 0.85 })),
    )
    mesh.rotation.x = -Math.PI / 2
    this.scene.add(mesh)
    // A lit coastline, so land and sea read apart.
    const pts: number[] = []
    for (const poly of land)
      for (const ring of poly)
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i]
          const b = ring[(i + 1) % ring.length]
          pts.push(a[0], 0.03, a[1], b[0], 0.03, b[1])
        }
    const geo = this.track(new THREE.BufferGeometry())
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    this.scene.add(new THREE.LineSegments(geo, this.track(new THREE.LineBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.7 }))))
  }

  private buildPillars(pillars: WorldPillar[]) {
    const bodyGeo = this.track(new THREE.CylinderGeometry(0.7, 0.7, 1, 24))
    bodyGeo.translate(0, 0.5, 0)
    const baseGeo = this.track(new THREE.RingGeometry(1, 1.35, 40))
    baseGeo.rotateX(-Math.PI / 2)
    const haloGeo = this.track(new THREE.RingGeometry(1.6, 2.2, 48))
    haloGeo.rotateX(-Math.PI / 2)
    for (const p of pillars) {
      const { x, z } = worldPosition(p.lat, p.lon)
      // Same ramp as the job towers, reaching from the lowest to the highest pay.
      const color = new THREE.Color(scoreColor(40 + p.level * 45))
      const height = p.height * PILLAR_SCALE
      const group = new THREE.Group()
      group.position.set(x, 0, z)
      const body = new THREE.Mesh(bodyGeo, this.track(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, transparent: true, opacity: 0.92 })))
      body.scale.y = height
      body.userData.id = p.id
      const base = new THREE.Mesh(baseGeo, this.track(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6 })))
      base.position.y = 0.04
      const halo = new THREE.Mesh(haloGeo, this.track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide })))
      halo.position.y = 0.06
      group.add(body, base, halo)
      const el = document.createElement('div')
      el.className = this.options.small ? 'world-tag world-tag--compact' : 'world-tag'
      el.dataset.city = p.id
      const name = document.createElement('b')
      name.textContent = p.name
      const pay = document.createElement('span')
      pay.textContent = p.pay
      el.append(name, pay)
      const tag = new CSS2DObject(el)
      tag.position.y = height + 1.4
      group.add(tag)
      this.scene.add(group)
      this.pillars.push({ id: p.id, group, body, halo, tag, height })
    }
  }

  private fit() {
    const w = Math.max(1, this.container.clientWidth)
    const h = Math.max(1, this.container.clientHeight)
    this.camera.aspect = w / h
    this.camera.fov = w / h < 1 ? 56 : 40
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
    this.labels.setSize(w, h)
    this.composer?.setSize(w, h)
    this.draw()
  }

  /** Highlights a hub (null: none) and flies the camera towards it. */
  setSelected(id: string | null) {
    this.selected = id
    if (!this.running) this.draw()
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

  private draw() {
    if (!this.compiled) return
    const t = (performance.now() - this.start) / 1000
    const still = this.still
    for (const p of this.pillars) {
      const sel = p.id === this.selected
      const lit = sel || p.id === this.hovered
      ;(p.body.material as THREE.MeshStandardMaterial).emissiveIntensity = lit ? 1.15 : 0.6
      ;(p.halo.material as THREE.MeshBasicMaterial).opacity = sel ? (still ? 0.85 : 0.65 + Math.sin(t * 4) * 0.2) : 0
      ;(p.tag.element as HTMLElement).dataset.lit = lit ? 'true' : 'false'
    }
    // The camera looks at the middle of the hubs; a picked hub pulls it most of the way there.
    const goal = this.centre.clone()
    const pick = this.pillars.find((p) => p.id === this.selected)
    if (pick) goal.lerp(pick.group.position.clone().setY(0), 0.85)
    if (still) this.target.copy(goal)
    else this.target.lerp(goal, 0.06)
    const zoom = this.view.zoom * (pick ? 0.5 : 1)
    const distance = this.fitDistance() * zoom
    const across = (distance * 0.75) / Math.sqrt(this.view.tilt)
    const up = distance * 0.75 * this.view.tilt
    const angle = this.view.angle
    this.camera.position.set(this.target.x + Math.cos(angle) * across, Math.max(6, up), this.target.z + Math.sin(angle) * across)
    this.camera.lookAt(this.target)
    if (this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
    this.labels.render(this.scene, this.camera)
    this.layoutLabels()
  }

  /** Camera distance (before zoom) at which every hub fits on the stage at the default tilt. */
  private fitDistance() {
    const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2)
    const hHalf = Math.atan(Math.tan(vHalf) * this.camera.aspect)
    const byWidth = (this.span.x * 1.1 + 14) / Math.tan(hHalf)
    const byDepth = (this.span.z * Math.sin(Math.atan(TILT ** 1.5)) + 26) / Math.tan(vHalf)
    return Math.max(byWidth, byDepth) / (0.75 * Math.sqrt(1 / TILT + TILT * TILT))
  }

  /** The picked tag stays put; other tags are nudged apart, kept inside the stage, or hidden when there is no room. */
  private layoutLabels() {
    const els = this.pillars
      .slice()
      .sort((a, b) => Number(b.id === this.selected) - Number(a.id === this.selected))
      .map((p) => p.tag.element as HTMLElement)
    const stage = this.container.getBoundingClientRect()
    const inset = 4
    const boxes = els.map((el, i) => {
      const r = el.getBoundingClientRect()
      const [px, py] = el.style.translate.split(' ').map((v) => parseFloat(v) || 0)
      const prevX = px || 0
      const prevY = py || 0
      return { left: r.left - prevX, right: r.right - prevX, top: r.top - prevY, bottom: r.bottom - prevY, fixed: i === 0 && this.selected !== null }
    })
    // The controls hint in the top-left corner stays put, so tags step clear of it.
    const hint = this.container.querySelector('[data-testid="world-hint"]')?.getBoundingClientRect()
    const others = hint && hint.height > 0 ? [{ left: hint.left, right: hint.right, top: hint.top, bottom: hint.bottom, fixed: true }] : []
    const spots = placeLabels([...boxes, ...others], { left: stage.left + inset, right: stage.right - inset, top: stage.top + inset, bottom: stage.bottom - inset }, 2, 6)
    const byEl = new Map(this.pillars.map((p) => [p.tag.element as HTMLElement, p]))
    const v = new THREE.Vector3()
    els.forEach((el, i) => {
      const { dx, dy, hidden, edge } = spots[i]
      el.style.translate = dx || dy ? `${dx}px ${dy}px` : ''
      // A tag moved off its pillar gets a thin leader back to the pillar's top, so it never floats on its own.
      const p = byEl.get(el)
      let lead = null
      if (p && !hidden && !edge && (dx || dy)) {
        v.copy(p.group.position).setY(p.height).project(this.camera)
        const top = { x: stage.left + ((v.x + 1) / 2) * stage.width, y: stage.top + ((1 - v.y) / 2) * stage.height }
        const b = boxes[i]
        lead = leaderLine({ left: b.left + dx, right: b.right + dx, top: b.top + dy, bottom: b.bottom + dy }, top)
      }
      if (lead) {
        el.dataset.lead = 'true'
        el.style.setProperty('--lead-y', `${lead.fromY}px`)
        el.style.setProperty('--lead-len', `${lead.len}px`)
        el.style.setProperty('--lead-deg', `${lead.deg}deg`)
      } else delete el.dataset.lead
      if (hidden) el.dataset.hidden = 'true'
      else delete el.dataset.hidden
      // A hub off the stage keeps a small marker at the edge, with an arrow pointing to where it is.
      if (edge) el.dataset.edge = edge
      else delete el.dataset.edge
    })
  }

  private pillarAt(e: PointerEvent | MouseEvent): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObjects(this.pillars.map((p) => p.body), false)[0]
    const id = (hit?.object.userData.id as string | undefined) ?? null
    if (id || !('pointerType' in e) || e.pointerType === 'mouse') return id
    // Touch: take the nearest pillar top within a finger's width.
    const v = new THREE.Vector3()
    const tops = this.pillars.map((p) => {
      v.copy(p.group.position).setY(p.height)
      v.project(this.camera)
      return { x: ((v.x + 1) / 2) * rect.width, y: ((1 - v.y) / 2) * rect.height }
    })
    const i = nearestWithin(tops, e.clientX - rect.left, e.clientY - rect.top, 28)
    return i === null ? null : this.pillars[i].id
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
        this.view.angle += dx * 0.006
        if (e.pointerType === 'mouse') this.view.tilt = Math.min(1.7, Math.max(0.45, this.view.tilt + dy * 0.006))
        this.moveCamera()
        this.renderer.domElement.style.cursor = 'grabbing'
      }
      return
    }
    if (e.pointerType !== 'mouse') return
    const id = this.pillarAt(e)
    if (id === this.hovered) return
    this.hovered = id
    this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab'
    if (!this.running) this.draw()
  }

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
    if (many || (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 10)) return
    this.options.onPick(this.pillarAt(e))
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
    if (!this.running) this.draw()
  }

  zoomBy(factor: number) {
    this.view.zoom = Math.min(1.5, Math.max(0.25, this.view.zoom * factor))
    this.moveCamera()
  }

  resetView() {
    this.view = { angle: Math.PI / 2, tilt: TILT, zoom: 1, moved: false }
    this.container.dataset.camera = 'auto'
    if (!this.running) this.draw()
  }

  dispose() {
    this.stop()
    this.resizeObserver.disconnect()
    document.removeEventListener('visibilitychange', this.onVisibility)
    const el = this.renderer.domElement
    el.removeEventListener('pointermove', this.onPointerMove)
    el.removeEventListener('pointerdown', this.onDown)
    el.removeEventListener('pointerup', this.onClick)
    el.removeEventListener('pointercancel', this.onUp)
    el.removeEventListener('wheel', this.onWheel)
    el.removeEventListener('dblclick', this.onDouble)
    for (const d of this.disposables) d.dispose()
    this.composer?.dispose()
    this.renderer.dispose()
    el.remove()
    this.labels.domElement.remove()
  }
}
