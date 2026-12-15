import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
const V = T.Vector3,
  Q = T.Quaternion,
  Box = T.Box3,
  rad = Math.PI / 180
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  Z = new V(0, 0, 1)
const rot = (axis, d) => new Q().setFromAxisAngle(axis, d * rad)
const pose = (tilt, roll, head = -10) =>
  rot(Z, head)
    .multiply(rot(Y, tilt))
    .multiply(rot(Z, roll - head))
const clamp = (x) => Math.min(1, Math.max(0, x))
const mixed = (a, b, t) => a + (b - a) * t
const offsets = {
  front: 143,
  screen: 143,
  control: 54,
  touch: 54,
  battery: 18,
  main: -22,
  housing: -109,
  modem: -132,
  plate: -188,
  rail: -188,
  screws: -260,
}
const caps = ['dpad', 'backkey', 'switcher', 'keys']
const inset = ['lights', 'meter']
const face = ['front', 'screen', ...caps]
export const partAt = ({ x, y, z }) => {
  if (z < 9) return 'front'
  if (Math.hypot(x - 48, y - 3.68) < 12.6) return 'dpad'
  if (Math.hypot(x - 61.1, y + 13.07) < 4.8) return 'backkey'
  if (x >= 34 && x < 46 && y >= -15 && y <= -7) return 'switcher'
  if (Math.hypot(Math.max(0, Math.abs(x + 44.4) - 4), y + 3.45) < 9.2) return 'touch'
  if (x > -25 && x < 29 && y < -14.5 && y > -20.2) return 'keys'
  if (x > 51 && y > 1 && y < 26 && x < 72 && Math.abs(x + 0.69 * y - 70) < 4.5) return 'meter'
  if (x > -48 && x < -30 && y > 10 && y < 22) return 'lights'
  if (Math.abs(x - 2) < 26.5 && Math.abs(y - 3.68) < 15) return 'screen'
  return 'front'
}
const corners = (b) =>
  Array.from(
    { length: 8 },
    (_, i) => new V(...['x', 'y', 'z'].map((a, j) => b[i & (1 << j) ? 'min' : 'max'][a])),
  )
export async function makeView(host, controls, leave, reduce, asset = './assets/') {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.outputColorSpace = T.SRGBColorSpace
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(20, 1, 5, 2200)
  cam.position.z = 1100
  const root = new T.Group()
  scene.add(root)
  const env = new RoomEnvironment(),
    pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(env, 0.04).texture
  scene.environmentIntensity = 0.47
  env.dispose()
  pmrem.dispose()
  scene.add(new T.HemisphereLight(0xfffaf7, 0xb7bdce, 0.58))
  for (const [x, y, z, c, str] of [
    [-2, 4, 5, 0xfffcf6, 1.47],
    [3, -0.6, 2, 0xf5f7ff, 0.67],
    [1, 1, -1.7, 0xdbe6ff, 2.1],
    [-3, -0.6, -0.6, 0xc3deff, 0.87],
  ]) {
    const light = new T.DirectionalLight(c, str)
    light.position.set(x, y, z)
    scene.add(light)
  }
  const load = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const model = (await load.loadAsync(asset + 'one.glb?v=2')).scene
  const layers = {},
    pick = []
  let screen, atlas
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  for (const group of [...model.children]) {
    const id = group.name
    const holder = new T.Group()
    holder.name = 'part_' + id
    holder.add(group)
    root.add(holder)
    const bounds = new Box().setFromObject(group, true)
    const center = bounds.getCenter(new V())
    const layer = (layers[id] = {
      id,
      holder,
      group,
      bounds,
      center,
      corners: corners(bounds),
      meshes: [],
    })
    group.traverse((o) => {
      if (!o.isMesh) return
      const m = (o.material = o.material.clone())
      o.userData.part = id
      m.side = T.DoubleSide
      if (m.map) m.map.anisotropy = maxAniso
      m.envMapIntensity = 0.9
      if (m.name === 'fascia') {
        m.roughness = 0.53
        m.metalness = 0.035
        m.color.setScalar(0.54)
        m.emissive.setRGB(0.29, 0.29, 0.29)
        m.specularIntensity = 0.27
        m.envMapIntensity = 0.46
        m.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n roughnessFactor += (fract(sin(dot(floor(vMapUv*vec2(1766.,716.)),vec2(41.55,67.1)))*24557.1)-0.5)*.064;',
          )
        }
      }
      if (m.name === 'LCD') {
        screen = m
        m.envMapIntensity = 0.05
        m.color.setScalar(0.01)
        m.emissive.setRGB(1, 0.98, 0.98)
        m.roughness = 0.47
      }
      if (m.name.includes('sleeve')) {
        m.envMapIntensity = 1.5
        m.roughness = 0.4
      }
      if (m.metalness > 0.55) {
        m.envMapIntensity = 1.45
        m.roughness = Math.max(0.31, m.roughness)
      }
      m.userData.defaultEm = m.emissive.clone()
      pick.push(o)
      layer.meshes.push(o)
    })
  }
  if (!layers.front || !layers.screen || !layers.housing) throw Error('Missing product mesh')
  host.append(renderer.domElement)
  const groups = Object.values(layers),
    ray = new T.Raycaster(),
    ndc = new T.Vector2()
  let W = 1,
    H = 1,
    available = 1,
    portrait = 0,
    zoom = 1,
    drag = new Q(),
    focus = null,
    hot = null,
    screw = 'screw0',
    ref = 0
  let reserve = 0,
    need = true,
    frame = -1,
    previous = null
  const _a = new V(),
    _b = new V()
  const gt = new T.BufferGeometry(),
    lines = new T.LineSegments(
      gt,
      new T.LineDashedMaterial({
        color: 0xb6b8bd,
        dashSize: 0.66,
        gapSize: 1.55,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      }),
    )
  const pts = new Float32Array(24)
  gt.setAttribute('position', new T.BufferAttribute(pts, 3))
  lines.frustumCulled = false
  root.add(lines)
  const layout = () => {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    W = w
    H = h
    renderer.setSize(w, h, false)
    const short = h <= 560 && w > h * 1.1
    const bottom = Math.max(0, h - (focus ? leave : controls).getBoundingClientRect().top + 9)
    const top = Math.max(reserve, short ? 40 : Math.min(88, h * 0.135))
    available = Math.max(100, h - top - bottom)
    portrait = !focus ? clamp((1.37 - w / available) / 0.48) : 0
    cam.aspect = w / h
    cam.setViewOffset(w, h, 0, (bottom - top) * 0.5, w, h)
    need = true
  }
  const move = (dx, dy) => {
    drag
      .premultiply(rot(X, dy * 0.4))
      .premultiply(rot(Y, dx * 0.4))
      .normalize()
    need = true
  }
  const setZoom = (z) => {
    zoom = Math.min(4, Math.max(0.5, z))
    need = true
  }
  const spin = (delta) => {
    drag.premultiply(rot(Y, delta)).normalize()
    need = true
  }
  const reset = () => {
    zoom = 1
    drag.identity()
    need = true
  }
  const setFocus = (id, screwKey) => {
    if (id && !focus) previous = { drag: drag.clone(), zoom }
    focus = id
    if (screwKey?.startsWith('screw')) screw = screwKey
    if (!id && previous) {
      drag.copy(previous.drag)
      zoom = previous.zoom
      previous = null
    } else reset()
    layout()
  }
  const hover = (id) => {
    if (hot === id) return
    hot = id
    for (const l of groups) {
      const active =
        !focus &&
        (l.id === id ||
          (id === 'screws' && l.id.startsWith('screw')) ||
          ((inset.includes(id) || id === 'touch') && l.id === 'front'))
      for (const o of l.meshes) {
        const m = o.material
        m.emissive.copy(m.userData.defaultEm)
        if (active && m !== screen) m.emissive.add(new T.Color(0.054, 0.023, 0.005))
      }
    }
    need = true
  }
  const choose = (x, y) => {
    const r = host.getBoundingClientRect()
    ndc.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2)
    ray.setFromCamera(ndc, cam)
    const hits = ray.intersectObjects(
      pick.filter((m) => layers[m.userData.part].holder.visible),
      false,
    )
    if (!hits.length) {
      // The fasteners can project to just a few pixels on a phone.
      for (const l of groups) {
        if (!l.id.startsWith('screw') || !l.holder.visible) continue
        _a.copy(l.center).applyMatrix4(l.holder.matrixWorld).project(cam)
        if (Math.hypot((_a.x - ndc.x) * r.width * 0.5, (_a.y - ndc.y) * r.height * 0.5) < 12)
          return ['screws', l.id]
      }
      return null
    }
    let { object, point } = hits[0],
      id = object.userData.part
    if (id.startsWith('screw')) return ['screws', id]
    if (id === 'front') id = partAt(layers.front.holder.worldToLocal(point.clone()))
    return [id, null, layers[object.userData.part].holder.worldToLocal(point.clone())]
  }
  // Project assembly-space coordinates after the current explode, drag and zoom transforms.
  function project(id, xyz) {
    const layer = layers[id]
    if (!layer?.holder.visible) return null
    _a.fromArray(xyz).applyMatrix4(layer.holder.matrixWorld).project(cam)
    return { x: ((1 + _a.x) * W) / 2, y: ((1 - _a.y) * H) / 2 }
  }
  function facing(id) {
    const holder = layers[id]?.holder
    if (!holder?.visible) return -1
    return _a.copy(Z).transformDirection(holder.matrixWorld).z
  }
  const expand = (v) => {
    const t = v
    const p = portrait
    const facing = pose(53 * t, 30 * t)
    const vertical = rot(X, -54 * t).multiply(rot(Z, 6 * t))
    const rot0 = facing.clone().slerp(vertical, p)
    const spacing = {
      front: 142,
      screen: 142,
      control: 69,
      touch: 69,
      battery: 30,
      main: -12,
      housing: -133,
      modem: -66,
      plate: -211,
      rail: -211,
      screws: -300,
    }
    for (const l of groups) {
      const { id, holder } = l
      holder.visible = true
      holder.scale.setScalar(1)
      if (inset.includes(id)) {
        holder.visible = false
        continue
      }
      const plane = id.startsWith('screw') ? 'screws' : face.includes(id) ? 'front' : id
      const z = mixed(offsets[plane], spacing[plane], p)
      holder.position.set(0, 0, z * t).applyQuaternion(rot0)
      holder.quaternion.copy(rot0)
      if (face.includes(id))
        holder.quaternion.copy(pose(30 * t, 24 * t)).slerp(rot(X, -28 * t).multiply(rot(Z, 6 * t)), p)
      if (id === 'battery')
        holder.position.add(_a.set(mixed(37, 52, p) * t, mixed(62, 0, p) * t, 4 * t))
      if (id === 'main') holder.position.add(_a.set(-p * 15 * t, -7 * t, 0))
      if (id === 'modem') {
        holder.position.add(_a.set(mixed(-18, 10, p) * t, mixed(-111, 1, p) * t, 0))
        holder.quaternion.copy(pose(44 * t, 29 * t)).slerp(rot(X, -34 * t).multiply(rot(Z, -5 * t)), p)
      }
      // Each screw shares its mount's lateral motion. Only the axial travel differs.
      const mount = l.group.userData.mount ?? id
      if (mount === 'plate' || mount === 'rail') holder.position.y += 8 * t * (1 - p)
      if (mount === 'rail') holder.position.add(_a.set(-3 * t, 12 * t, 0))
      if (id === 'touch') holder.position.add(_a.set(6 * t, -2 * t, 9 * t))
      if (id === 'screen') holder.position.add(_a.set(0, 0, 0.03))
      if (id === 'main' || id === 'battery' || id === 'control' || id === 'touch')
        holder.visible = v > 0.018
    }
    const ends = [
      ['plate', -24, -17, -14],
      ['front', -40, -20, 11],
      ['rail', 61, 22, -14],
      ['front', 52, 20, 11],
      ['battery', 3, -6, 0],
      ['main', 6, -6, 0],
      ['modem', 36, -4, -12],
      ['housing', 34, -4, -12],
    ]
    ends.forEach(([id, x, y, z], i) => {
      const a = layers[id].holder
      _a.set(x, y, z)
        .applyQuaternion(a.quaternion)
        .add(a.position)
        .toArray(pts, 3 * i)
    })
    gt.attributes.position.needsUpdate = true
    lines.computeLineDistances()
    lines.visible = t > 0.36
    lines.material.opacity = 0.49 * clamp((t - 0.36) * 2.5)
  }
  function focusView() {
    const target = focus === 'screws' ? screw : focus
    const l = layers[target],
      b = l.bounds
    const orientation = target.startsWith('screw')
      ? pose(56, 34)
      : target === 'meter'
        ? pose(-10, -8)
        : caps.includes(target)
          ? pose(23, 11)
          : target === 'main' || target === 'control'
            ? pose(9, 4)
            : pose(15, 9)
    const center = l.center
    for (const { holder, id } of groups) {
      holder.visible = id === target || (target === 'front' && face.includes(id))
      if (!holder.visible) continue
      holder.position.copy(center).negate().applyQuaternion(orientation)
      holder.quaternion.copy(orientation)
      if (id === 'screen') holder.position.z += 0.03
    }
    const size = b.getSize(_a)
    const span = size.length()
    lines.visible = false
    if (target === 'main' || target === 'control')
      return Math.max(span * 1.04, (span * 0.49 * W) / available)
    if (reserve > 0) return Math.max(span * 1.14, (span * 0.54 * W) / available)
    return Math.max(span * 1.21, (span * 0.91 * W) / available)
  }
  function draw(split, time, force = false) {
    if (split !== ref) {
      need = true
      ref = split
    }
    if (!reduce && screen && atlas && layers.screen.holder.visible) {
      const f = Math.floor(time / 125) % 24
      if (f !== frame) {
        atlas.offset.set((f % 6) / 6, Math.floor(f / 6) / 4)
        frame = f
        need = true
      }
    }
    if (!need && !force) return false
    need = false
    let width
    if (focus) width = focusView()
    else {
      expand(split)
      const wide = mixed(190, 433, split),
        height = mixed(90, 220, split)
      width = Math.max(
        mixed(wide, mixed(180, 216, split), portrait),
        (W / available) * mixed(height, mixed(84, 402, split), portrait),
      )
    }
    root.quaternion.copy(drag)
    root.position.set(0, 0, 0)
    const bounds = new Box()
    for (const l of groups)
      if (l.holder.visible) {
        for (const c of l.corners)
          bounds.expandByPoint(
            _a
              .copy(c)
              .applyQuaternion(l.holder.quaternion)
              .add(l.holder.position)
              .applyQuaternion(drag),
          )
      }
    if (!focus) {
      const dims = bounds.getSize(_a)
      width = Math.max(width, dims.x * 1.04, ((dims.y * W) / available) * 1.025)
      bounds.getCenter(_b)
      root.position.set(-_b.x * 0.83, -_b.y * 0.97, -_b.z * 0.2)
    }
    if (reserve > 0 || focus === 'main' || focus === 'control') {
      const dims = bounds.getSize(_a)
      width = Math.max(width, ((dims.y * W) / available) * 1.08)
    }
    const camZ = focus ? Math.max(width * 1.95, 70) : 1100
    cam.position.z = camZ
    cam.near = focus ? Math.max(0.1, camZ * 0.003) : 5
    cam.far = camZ + 1100
    cam.fov = (2 * Math.atan(width / zoom / cam.aspect / (2 * camZ))) / rad
    cam.updateProjectionMatrix()
    renderer.render(scene, cam)
    return true
  }
  if (!reduce && screen)
    new T.TextureLoader().load(asset + 'lcd.webp', (texture) => {
      texture.colorSpace = T.SRGBColorSpace
      texture.flipY = false
      texture.repeat.set(1 / 6, 1 / 4)
      texture.anisotropy = maxAniso
      screen.map = screen.emissiveMap = atlas = texture
      screen.needsUpdate = true
      need = true
    })
  layout()
  return {
    draw,
    choose,
    project,
    facing,
    defaultView: () => Math.abs(drag.w) > 0.99998 && Math.abs(zoom - 1) < 0.015,

    reset,
    layout,
    setFocus,
    reserveSpace(pixels) {
      if (reserve === pixels) return
      reserve = pixels
      layout()
    },
    move,
    spin,
    hover,
    setZoom,
    getZoom: () => zoom,
    canvas: renderer.domElement,
  }
}
