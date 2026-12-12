import { chips } from './components'
import { projections } from './projections'
const el = (id) => document.getElementById(id)
const layer = el('annotations'),
  pins = el('pins'),
  wires = el('wires'),
  card = el('callout')
const panel = el('panel'),
  host = el('view'),
  stage = el('stage')
el('viewer').append(card)
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
const symbols = {
  cpu: 'chip',
  mcu: 'chip',
  ram: 'memory',
  storage: 'memory',
  pmic: 'power',
  wifi: 'wifi',
  gpio: 'board',
  eth0: 'ethernet',
  eth1: 'ethernet',
  usbc1: 'usb',
  usbc2: 'usb',
  usba: 'usb',
  hdmi: 'display',
  microsd: 'memory',
  antenna: 'antenna',
  'power-meter': 'power',
  coax: 'antenna',
  nav: 'dpad',
  contacts: 'touch',
  lcd: 'display',
  main: 'board',
  control: 'board',
  plate: 'board',
  rail: 'antenna',
  battery: 'battery',
  modem: 'antenna',
  screen: 'display',
  touch: 'touch',
  dpad: 'dpad',
  meter: 'power',
  lights: 'wifi',
  keys: 'memory',
}
const glyph = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'
const icon = (id) => glyph('ic-' + (symbols[id] || 'chip'))
const num = (i) => String(i + 1).padStart(2, '0')
const portrait = matchMedia('(max-aspect-ratio: 11/10)')
export function directory(id) {
  const list = chips[id]
  if (!list) return ''
  return (
    '<div class="component-head"><h3>Components</h3><span>' +
    list.length +
    '</span></div><div class="components">' +
    list
      .map(
        (c, i) =>
          '<button data-component="' +
          c.id +
          '"><small>' +
          num(i) +
          '</small><span>' +
          (c.id === 'eth0' || c.id === 'eth1' ? c.name : c.model) +
          '</span>' +
          glyph('forward') +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}
// The projection and the exact local pick use the same component positions.
function contains(c, point) {
  const dx = point.x - c.pos[0],
    dy = point.y - c.pos[1],
    a = (-c.angle * Math.PI) / 180
  return (
    Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= c.size[0] * 0.5 + 0.32 &&
    Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= c.size[1] * 0.5 + 0.32
  )
}
const hull = (c) => {
  const [x, y, z] = c.pos,
    [w, h] = c.size,
    a = (c.angle * Math.PI) / 180
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => [
    x + (i * w * Math.cos(a) - j * h * Math.sin(a)) * 0.5,
    y + (j * h * Math.cos(a) + i * w * Math.sin(a)) * 0.5,
    z,
  ])
}
const exploded = [
  ['plate', [3, 1, -11], 'Back plate', 0.105, 0.216],
  ['main', [-10, -5.7, -4.58], 'Main board', 0.453, 0.138],
  ['battery', [5, 8, 5.9], 'Battery', 0.603, 0.143],
  ['modem', [34, -1, -10.65], '5G modem', 0.142, 0.759],
  ['control', [1, 1, 10.29], 'Control board', 0.567, 0.759],
  ['screen', [2, 4, 17.9], 'Display', 0.85, 0.781],
]
const closed = [
  ['lights', [-41, 14, 17.5], 'Network LEDs', 0.26, 0.158],
  ['screen', [2, 15, 17.9], 'Display', 0.49, 0.129],
  ['meter', [61, 13, 18.75], 'Power meter', 0.765, 0.16],
  ['touch', [-44, -4, 19], 'Touchpad', 0.239, 0.79],
  ['keys', [2, -17, 20], 'App buttons', 0.51, 0.785],
  ['dpad', [49, 3, 20], 'D-pad', 0.8, 0.78],
]
const labels = {
  main: [
    ['eth0', 'Ethernet', 0.156, 0.18],
    ['storage', 'UFS 2.2', 0.342, 0.135],
    ['pmic', 'RK806S', 0.49, 0.198],
    ['wifi', 'Wi-Fi 6E', 0.76, 0.151],
    ['ram', 'LPDDR5', 0.253, 0.804],
    ['cpu', 'RK3576', 0.452, 0.86],
    ['gpio', 'GPIO', 0.685, 0.795],
    ['sim', 'Nano-SIM', 0.87, 0.76],
  ],
  control: [
    ['network', 'Status LEDs', 0.168, 0.168],
    ['mcu', 'RP2350B', 0.452, 0.185],
    ['nav', 'D-pad', 0.789, 0.151],
    ['contacts', 'Touchpad', 0.155, 0.788],
    ['app-keys', 'App buttons', 0.444, 0.83],
    ['lcd', 'LCD cable', 0.74, 0.81],
  ],
  housing: [
    ['ptt', 'Push-to-talk', 0.211, 0.154],
    ['loop', 'Lanyard loop', 0.792, 0.17],
    ['heatsink', 'Heatsink', 0.367, 0.813],
    ['coax', 'Antenna cables', 0.787, 0.775],
  ],
  front: [
    ['mic-grille', 'Microphone', 0.74, 0.159],
    ['speaker', 'Speaker', 0.25, 0.78],
  ],
}
const mainColor = '#45baff',
  mcuColor = '#ff5089',
  accent = '#ff932f'
const colorOf = (id) => (id === 'cpu' ? mainColor : id === 'mcu' ? mcuColor : accent)

// The four pre-rendered part views keep the same hit targets without WebGL.
const still = {
  defaultView: () => false,
  facing: (id) => (projections[id] ? 1 : -1),
  project(id, [x, y, z]) {
    const m = projections[id],
      r = el('poster').getBoundingClientRect()
    const value = (i) => m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12]
    return {
      x: r.x + r.width * (1 + value(0) / value(3)) * 0.5,
      y: r.y + r.height * (1 - value(1) / value(3)) * 0.5,
    }
  },
  reset() {},
  reserveSpace(px) {
    const pic = el('poster')
    const top = px || 55
    const h = Math.max(80, host.clientHeight - top - 62)
    const w = Math.min(host.clientWidth * 0.96, (h * 4) / 3, 840)
    pic.style.top = top + h * 0.5 + 'px'
    pic.style.width = w + 'px'
  },
}

export function createInspector({ open, stop, updateURL, copy }) {
  let part = null,
    chosen = null,
    over = null,
    visible = true,
    app = null,
    split = 1,
    dirty = true
  let anchors = [],
    sceneKey = '',
    elements = [],
    compact = false
  const get = (id) => chips[part]?.find((c) => c.id === id)
  const mark = () => {
    dirty = true
  }
  const setOver = (id) => {
    if (id === over) return
    over = id
    for (const btn of panel.querySelectorAll('[data-component]'))
      btn.classList.toggle('over', btn.dataset.component === id)
    mark()
  }
  const switchLayout = () => {
    compact = !!chosen && (portrait.matches || stage.clientHeight < 614 || stage.clientWidth < 704)
    card.classList.toggle('docked', compact)
    el('viewer').classList.toggle('detail', !!chosen)
    if (!compact) {
      card.style.width = ''
      card.style.height = ''
    }
    if (!chosen || compact) {
      if (app !== still || chips[part]) app?.reserveSpace(0)
      else el('poster').style.top = ''
    }
    panel.inert = compact
    panel.classList.toggle('covered', compact)
  }
  const show = (id, fromList = false) => {
    const c = get(id)
    const last = chosen
    chosen = c || null
    setOver(null)
    stop()
    mark()
    card.hidden = !chosen
    switchLayout()
    for (const btn of panel.querySelectorAll('[data-component]'))
      btn.setAttribute('aria-pressed', String(btn.dataset.component === id))
    updateURL(chosen)
    if (!chosen) {
      if (last && document.activeElement === document.body)
        panel.querySelector('[data-component="' + last.id + '"]')?.focus({ preventScroll: true })
      return
    }
    if (fromList && app) {
      const p = app.project(part, c.pos)
      if (
        !p ||
        app.facing(part) < 0.25 ||
        p.x < 18 ||
        p.x > host.clientWidth - 18 ||
        p.y < 65 ||
        p.y > host.clientHeight - 64
      )
        app.reset()
    }
    card.style.setProperty('--light', colorOf(id))
    card.dataset.hue = id === 'cpu' ? 'blue' : id === 'mcu' ? 'pink' : 'orange'
    const n = chips[part].indexOf(c)
    card.innerHTML =
      '<div class="bubble-title"><div class="chip-icon">' +
      icon(id) +
      '</div><div><span>' +
      c.name +
      '</span><h2>' +
      c.model +
      '</h2></div><button id="dismiss" aria-label="Close component details">' +
      glyph('x') +
      '</button></div>' +
      '<div class="bubble-content"><p>' +
      c.text +
      '</p><dl>' +
      c.specs.map(([k, v]) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>').join('') +
      '</dl></div>' +
      '<div class="bubble-foot"><a href="' +
      c.url +
      '" target="_blank" rel="noopener noreferrer">Source ' +
      glyph('external') +
      '</a><button aria-label="Copy component link" id="chip-copy">' +
      glyph('share') +
      '</button>' +
      '<button id="chip-prev" aria-label="Previous component">' +
      glyph('back') +
      '</button><span>' +
      num(n) +
      ' / ' +
      chips[part].length +
      '</span><button id="chip-next" aria-label="Next component">' +
      glyph('forward') +
      '</button></div>'
    card.scrollTop = 0
    el('dismiss').onclick = () => show(null)
    el('chip-copy').onclick = copy
    const walk = (by) => {
      const list = chips[part]
      show(list[(n + by + list.length) % list.length].id, true)
    }
    el('chip-prev').onclick = () => walk(-1)
    el('chip-next').onclick = () => walk(1)
    const btn = panel.querySelector('[data-component="' + id + '"]')
    if (btn && !fromList && !compact) btn.scrollIntoView({ block: 'nearest' })
    if (compact) el('dismiss').focus({ preventScroll: true })
    el('a11y').textContent = c.name + ' ' + c.model
  }
  const setPart = (id) => {
    part = id
    chosen = null
    over = null
    card.hidden = true
    switchLayout()
    sceneKey = ''
    mark()
  }
  const pick = (hit, x, y) => {
    if (!part && hit && chips[hit[0]] && hit[2] && app?.facing(hit[0]) > 0.17) {
      const c = chips[hit[0]].find((c) => contains(c, hit[2]) && Math.abs(c.pos[2] - hit[2].z) < 1.9)
      if (c && ['cpu', 'mcu', 'ram', 'wifi', 'storage', 'speaker', 'mic-grille', 'ptt'].includes(c.id))
        return c
    }
    if (!part || !chips[part] || !app || app.facing(part) < 0.095) return null
    const c =
      hit?.[2] && chips[part].find((c) => contains(c, hit[2]) && Math.abs(c.pos[2] - hit[2].z) < 5)
    if (c) return c
    let near,
      dist = matchMedia('(pointer:coarse)').matches ? 15 : 9
    for (const { p, c } of anchors) {
      const d = Math.hypot(p.x - x, p.y - y)
      if (app === still) {
        const shape = hull(c).map((q) => still.project(part, q))
        const sides = shape.map((a, i) => {
          const b = shape[(i + 1) % 4]
          return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)
        })
        if (sides.every((t) => t <= 0) || sides.every((t) => t >= 0)) return c
      }
      if (d < dist) {
        near = c
        dist = d
      }
    }
    return near
  }
  const toggle = () => {
    visible = !visible
    mark()
    el('labels').setAttribute('aria-pressed', String(visible))
    el('labels').setAttribute('aria-label', visible ? 'Hide labels' : 'Show labels')
  }
  el('labels').onclick = toggle
  pins.onclick = (e) => {
    const label = e.target.closest('button')
    if (!label) return
    if (part) show(label.dataset.id, true)
    else open(label.dataset.id)
  }
  const edge = (x, y, x2, y2, stroke, elbow = true) => {
    return (
      '<path d="M' +
      x +
      ' ' +
      y +
      (elbow ? ' V' + (y + (y2 - y) * 0.68) + ' H' + x2 + ' V' + y2 : ' L' + x2 + ' ' + y2) +
      '" stroke="' +
      stroke +
      '"/>'
    )
  }
  const point = (p, color, r, id = '') =>
    '<circle data-anchor="' +
    id +
    '" cx="' +
    p.x +
    '" cy="' +
    p.y +
    '" r="' +
    r +
    '" fill="' +
    color +
    '" stroke="#0008" stroke-width="1"/>'
  pins.onpointerover = (e) => {
    if (e.pointerType !== 'touch') setOver(e.target.closest('button')?.dataset.id || null)
  }
  pins.onpointerleave = () => setOver(null)
  const paint = (view, v, forced = false) => {
    app = view || (chips[part] ? still : null)
    split = v
    if (!dirty && !forced) return
    dirty = false
    switchLayout()
    const w = host.clientWidth,
      h = host.clientHeight
    const live = app?.defaultView() && visible && !chosen
    const canLabel = live && w >= 664 && h >= 536
    const full = !part && panel.hidden && (split === 1 || split === 0)
    const tall = live && portrait.matches && w >= 340 && h > 635 && w / h < 0.7
    const handheld =
      split === 1
        ? [
            ['battery', [5, 8, 5.9], 'Battery', 0.256, 0.349],
            ['modem', [34, -1, -10.65], 'Modem', 0.26, 0.529],
            ['main', [-10, -5.7, -4.58], 'Main board', 0.826, 0.407],
            ['plate', [3, 1, -11], 'Back plate', 0.162, 0.709],
          ]
        : [
            ['touch', [-44, -4, 19], 'Touchpad', 0.2, 0.284],
            ['screen', [2, 15, 17.9], 'Display', 0.477, 0.229],
            ['dpad', [49, 3, 20], 'D-pad', 0.8, 0.285],
            ['keys', [2, -17, 20], 'App buttons', 0.516, 0.721],
          ]
    const list =
      tall && full
        ? handheld
        : canLabel
          ? part
            ? labels[part] || []
            : full
              ? split
                ? exploded
                : closed
              : []
          : []
    const key = part + '-' + list.map((item) => item[0]).join('/')
    if (sceneKey !== key) {
      pins.innerHTML = list
        .map(
          ([id, , name]) =>
            '<button data-id="' +
            id +
            '">' +
            icon(id) +
            (part ? labels[part].find((l) => l[0] === id)[1] : name) +
            '</button>',
        )
        .join('')
      sceneKey = key
      elements = [...pins.children]
    }
    let svg = ''
    const tagged = new Set()
    const onFront = app && chips[part] && app.facing(part) > 0.095
    anchors = onFront
      ? chips[part].map((c) => ({ p: app.project(part, c.pos), c })).filter((a) => a.p)
      : []
    for (const [i, t] of list.entries()) {
      const [id, xy, , fx, fy] = part ? [t[0], get(t[0])?.pos, t[1], t[2], t[3]] : t
      const panelFace = !part && split === 0 && ['lights', 'meter', 'touch'].includes(id)
      const p = xy && app.project(panelFace ? 'front' : part || id, xy)
      const el = elements[i]
      if (!p) {
        el.hidden = true
        continue
      }
      const x = fx * w,
        y = fy * h
      const lateral = tall && full && split === 1
      const above = lateral ? p.y > y : fy < 0.5
      const delta = above ? p.y - y : y - p.y
      const hidden =
        !lateral &&
        (delta < 24 || (!above && y > h - (part ? 72 : 141)) || (above && y < 76 && x > w - 421))
      el.hidden = hidden
      if (hidden) continue
      tagged.add(id)
      el.style.left = x + 'px'
      el.style.top = y + 'px'
      const active = id === over
      el.classList.toggle('lit', active)
      const color = active ? accent : '#bebebeaa'
      if (lateral) {
        const end = x + (x < p.x ? 1 : -1) * (el.offsetWidth / 2 + 6)
        const mid = end + (p.x - end) * 0.45
        svg +=
          '<path d="M' +
          p.x +
          ' ' +
          p.y +
          ' H' +
          mid +
          ' V' +
          y +
          ' H' +
          end +
          '" stroke="' +
          color +
          '"/>'
      } else svg += edge(p.x, p.y, x, y + (above ? 17 : -17), color)
      svg += point(p, active ? accent : '#ddd', 2.4, id)
    }
    for (const { c, p } of anchors) {
      if (!visible || tagged.has(c.id) || over === c.id || chosen || app.facing(part) < 0.36) continue
      if (p.x < 5 || p.x > w - 5 || p.y < 6 || p.y > h - 6) continue
      svg +=
        '<circle data-anchor="' +
        c.id +
        '" cx="' +
        p.x +
        '" cy="' +
        p.y +
        '" r="4.3" fill="#141414ac" stroke="#fff" stroke-width="1.25"/>'
    }
    const highlight = (c, col) => {
      if (!c || !onFront) return null
      const p = app.project(part, c.pos)
      const poly = hull(c).map((q) => app.project(part, q))
      svg +=
        '<polygon points="' +
        poly.map((pt) => pt.x + ',' + pt.y).join(' ') +
        '" fill="' +
        col +
        '28" stroke="' +
        col +
        '" stroke-width="1.8" />'
      return p
    }
    if (over !== chosen?.id && part) highlight(get(over), accent)
    if (chosen) {
      const col = colorOf(chosen.id)
      const p = highlight(chosen, col)
      const a = card.offsetWidth,
        b = card.offsetHeight
      const px = p?.x ?? w * 0.46,
        py = p?.y ?? h * 0.54
      let x, y
      if (compact) {
        const r = panel.getBoundingClientRect()
        x = r.x + 8
        y = r.y + 8
        card.style.width = Math.max(0, r.width - 16) + 'px'
        card.style.height = Math.max(0, r.height - 16) + 'px'
      } else {
        const toolLeft = el('tools').getBoundingClientRect().left - 22
        const top = Math.max(16, Math.min(40, h * 0.04))
        x = clamp(px - a * 0.5 + 72, 20, Math.max(20, toolLeft - a))
        y = top
        app?.reserveSpace(Math.round(y + b + 26))
      }
      card.style.left = x + 'px'
      card.style.top = y + 'px'
      if (p && px >= 0 && py >= 0 && px < w && py < h) {
        if (compact && portrait.matches) svg += edge(px, py, clamp(px, 30, w - 30), h, col, false)
        else if (compact) svg += '<path d="M' + px + ' ' + py + ' H' + w + '" stroke="' + col + '"/>'
        else {
          svg += edge(px, py, clamp(px, x + 28, x + a - 28), y + b, col)
        }
        svg += point(p, col, 3.8, chosen.id)
      }
    }
    wires.innerHTML = svg
  }
  new ResizeObserver(mark).observe(stage)
  new ResizeObserver(mark).observe(el('poster'))
  new ResizeObserver(mark).observe(card)
  return { paint, mark, setOver, setPart, pick, show, current: () => chosen }
}
