import { chips } from './components'
import { createInspector, directory } from './inspect'
import { makeView, partAt } from './view'
import { parts, ids, sections, link, cad, doc, proto } from './data'
const $ = (id) => document.getElementById(id)
const title = document.title
const host = $('view'),
  panel = $('panel'),
  controls = $('controls'),
  body = $('body'),
  poster = $('poster')
const icon = (id) => '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'
const pointer = matchMedia('(pointer:coarse)').matches
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
// Normalized hit targets in the exploded frame of the 2D viewer.
const fallbackCoords = [
  ['front', 0.785, 0.488],
  ['screen', 0.825, 0.592],
  ['touch', 0.744, 0.728],
  ['dpad', 0.901, 0.505],
  ['control', 0.653, 0.533],
  ['battery', 0.631, 0.27],
  ['main', 0.481, 0.546],
  ['housing', 0.341, 0.458],
  ['modem', 0.32, 0.776],
  ['plate', 0.257, 0.397],
  ['rail', 0.221, 0.302],
  ['screws', 0.188, 0.294],
  ['screws', 0.078, 0.447],
  ['screws', 0.046, 0.316],
  ['screws', 0.15, 0.197],
  ['screws', 0.091, 0.303],
  ['screws', 0.16, 0.209],
  ['backkey', 0.937, 0.548],
  ['keys', 0.846, 0.672],
  ['meter', 0.91, 0.433],
  ['switcher', 0.896, 0.574],
  ['lights', 0.761, 0.624],
]
// Screw centers projected onto the assembled rear view.
const rearScrews = [
  [0.13, 0.745],
  [0.618, 0.745],
  [0.618, 0.287],
  [0.193, 0.334],
  [0.471, 0.405],
  [0.165, 0.405],
]
const file = (i) => './assets/film/' + String(i).padStart(2, '0') + '.webp?v=2'
const partImage = (id) => './assets/parts/' + id + '.webp?v=2'
const assemblyAlt = () =>
  rear ? 'Flipper One rear view with six mounting screws' : 'Flipper One assembly'
let app = null,
  split = 1,
  rear = false,
  selected = null,
  mode = null,
  spinning = false,
  tween = null,
  ready = false,
  prevTime = 0,
  lastFilm = 30,
  pinch = null,
  drag = null
let retFocus = null,
  prevPose = null,
  selectionKey = null
const capture = new Map(),
  memo = []
const say = (msg) => {
  $('a11y').textContent = msg
}
const action = $('action'),
  slide = $('slide')
function displayRange() {
  if (split > 0) leaveRear()
  const percent = Math.round(split * 100)
  slide.value = percent
  slide.style.setProperty('--done', percent + '%')
  slide.setAttribute(
    'aria-valuetext',
    percent === 0 ? 'Assembled' : percent === 100 ? 'Disassembled' : percent + ' %',
  )
  const open = (tween ? tween.to : split) > 0.5
  action.querySelector('span').textContent = open ? 'Assemble' : 'Disassemble'
  action.querySelector('use').setAttribute('href', open ? '#together' : '#apart')
  const frame = rear ? 'rear' : Math.round(30 * split)
  if (!app && !selected && frame !== lastFilm) {
    lastFilm = frame
    poster.src = file(lastFilm)
    poster.alt = assemblyAlt()
  }
}
function start(target) {
  if (selected) show(null)
  stopSpin()
  if (app) app.reset()
  const to = target ?? ((tween ? tween.to : split) > 0.5 ? 0 : 1)
  tween = {
    to,
    from: split,
    ts: performance.now(),
    duration: reduce ? 1 : Math.max(300, Math.abs(to - split) * 1420),
  }
  displayRange()
}
function slider() {
  if (!ready) {
    displayRange()
    return
  }
  tween = null
  split = Number(slide.value) / 100
  displayRange()
}
function hint() {
  $('hint').innerHTML = ready
    ? app
      ? pointer
        ? 'Drag to rotate. Tap a part to inspect it.'
        : icon('mouse') + 'Drag to rotate. Click a part to inspect it.'
      : '2D view. Drag the slider or choose a part.'
    : 'Loading model…'
}
function stopSpin() {
  spinning = false
  $('rotate').setAttribute('aria-pressed', 'false')
}
function leaveRear() {
  if (!rear) return
  rear = false
  updateURL(null)
}
function resetView() {
  stopSpin()
  clearHot()
  app?.reset()
  leaveRear()
  displayRange()
}
function clearHot() {
  host.classList.remove('hot')
  $('tip').hidden = true
  app?.hover(null)
  inspector.setOver(null)
}
function zoom(f) {
  if (app) app.setZoom(app.getZoom() * f)
}
function pick(x, y) {
  if (app) return app.choose(x, y)
  if (selected) return null
  const b = poster.getBoundingClientRect(),
    nx = (x - b.left) / b.width,
    ny = (y - b.top) / b.height
  if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null
  const distanceTo = (a, h) => Math.hypot((nx - a) * (b.width / b.height), ny - h)
  if (rear) {
    if (rearScrews.some(([a, h]) => distanceTo(a, h) < 0.04)) return ['screws']
    if (nx < 0.08 || nx > 0.92 || ny < 0.18 || ny > 0.83) return null
    if (ny < 0.37 && nx > 0.15 && nx < 0.65) return ['rail']
    if (ny >= 0.37 && nx < (ny < 0.66 ? 0.49 : 0.65)) return ['plate']
    return ['housing']
  }
  if (split < 0.3) return [partAt({ x: (nx - 0.49) * 190, y: (0.485 - ny) * 107 + 3.68, z: 19 })]
  if (split < 0.7) return null
  let id,
    best = 0.14
  for (const [k, a, h] of fallbackCoords) {
    const d = distanceTo(a, h)
    if (k === 'screws' && d > 0.04) continue
    if (d < best) {
      best = d
      id = k
    }
  }
  return id ? [id] : null
}
let pending = false,
  hoverPoint = null
function tooltip(x, y) {
  if (pointer || tween || drag || !ready || spinning || (selected && !chips[selected]))
    return clearHot()
  const hit = pick(x, y)
  const sub = inspector.pick(hit, x, y)
  const id = hit?.[0]
  if ((selected || !id) && !sub) return clearHot()
  inspector.setOver(sub?.id || id)
  const tip = $('tip')
  tip.textContent = sub ? sub.model : parts[id].name
  tip.hidden = false
  tip.style.left = Math.max(9, Math.min(x + 15, innerWidth - tip.offsetWidth - 12)) + 'px'
  tip.style.top = Math.max(10, Math.min(y + 16, innerHeight - tip.offsetHeight - 10)) + 'px'
  host.classList.add('hot')
  app?.hover(sub ? null : id)
}
function href(name, url) {
  return (
    '<a target="_blank" rel="noopener noreferrer" href="' +
    link(url) +
    '">' +
    name +
    icon('external') +
    '</a>'
  )
}
const help =
  '<h2>Flipper One Explorer</h2><p>Slide the parts apart or press Assemble to put them back together.</p>' +
  '<h3>Inspect a component</h3><p>Choose the main board and click the processor, a connector or another marked part. You can also pick a component from the list.</p>' +
  '<h3>Controls</h3><p>Drag to rotate. Pinch or scroll to zoom. The label button hides the callouts. Use the link icon to share your selection.</p>' +
  '<p>With the model in focus, use the arrow keys to rotate it and Space to assemble or disassemble. Press Esc to go back.</p>' +
  '<h3>About the model</h3><p>This independent illustration uses the B.1 enclosure design and photos of prototype boards. It combines components from both sides of the main board. Positions and internal shapes are approximate. Assembly order may differ on the actual device.</p>' +
  '<div class="sources">' +
  href('B.1 design files', cad) +
  href('Flipper One', 'https://flipper.net/pages/flipper-one') +
  href('Flipper docs', doc) +
  href('Prototype photo', proto) +
  href('Source code', 'https://github.com/delovoyhomie/flipper-one-explorer') +
  href(
    'Credits and licenses',
    'https://github.com/delovoyhomie/flipper-one-explorer/blob/main/docs/licenses/NOTICE.md',
  ) +
  '</div>'
let toastTimer
function toast(message) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    $('toast').hidden = true
  }, 2000)
}
async function copy() {
  try {
    await navigator.clipboard.writeText(location.href)
    toast('Link copied')
  } catch {
    window.prompt('Copy this link', location.href)
  }
}
function updateURL(component) {
  const detail = component ? component.model + ' · ' : ''
  document.title = selected ? detail + parts[selected].name + ' · Flipper One' : title
  const fragment = selected
    ? '#' + selected + (component ? '/' + component.id : '')
    : rear
      ? '#rear'
      : ''
  if (location.hash !== fragment)
    history.replaceState(null, '', location.pathname + location.search + fragment)
}
const inspector = createInspector({
  open: (id) => show('item', id),
  stop: stopSpin,
  updateURL,
  copy,
})
$('copy').onclick = copy
function show(next, id = null, extra = null, component = null) {
  clearHot()
  stopSpin()
  if (!mode && next) retFocus = document.activeElement
  const lastSelected = selected
  if (next === 'item' && !lastSelected) {
    prevPose = split
    tween = null
    displayRange()
  }
  mode = next
  selected = id
  selectionKey = extra
  inspector.setPart(selected)
  updateURL(null)
  $('copy').hidden = !selected
  panel.hidden = !mode
  panel.classList.toggle('inspect', !!selected)
  $('viewer').classList.toggle('show-panel', !!mode)
  $('labels').hidden = !!(ready && !app && !chips[selected])
  $('all').hidden = $('paging').hidden = !selected
  $('leave').hidden = !selected
  controls.hidden = !!selected
  $('parts').setAttribute('aria-expanded', String(mode === 'catalog'))
  $('head').textContent = mode === 'help' ? 'About' : mode === 'catalog' ? 'Flipper One parts' : ''
  body.className = mode || ''
  if (mode === 'item') {
    const p = parts[id]
    body.innerHTML =
      '<h2>' +
      p.name +
      '</h2><p>' +
      p.text +
      '</p>' +
      (chips[id] ? '<p class="note">' + p.note + '</p>' : '') +
      directory(id) +
      '<div class="sources"><div class="source-type">' +
      p.kind +
      '</div>' +
      (chips[id] ? '' : '<p class="note">' + p.note + '</p>') +
      '</div><div>' +
      [[p.source === cad ? 'B.1 design files' : 'Flipper docs', p.source], ...p.links]
        .map((l) => href(...l))
        .join('<br>') +
      '</div>'
    $('counter').textContent = ids.indexOf(id) + 1 + ' / ' + ids.length
    say(p.name)
  } else if (mode === 'catalog') {
    body.innerHTML = sections
      .map(
        (s, i) =>
          '<h3>' +
          s +
          '</h3>' +
          ids
            .filter((k) => parts[k].category === i)
            .map(
              (k) =>
                '<button class="row ' +
                (lastSelected === k ? 'current' : '') +
                '" data-key="' +
                k +
                '"><img alt="" src="' +
                partImage(k) +
                '">' +
                parts[k].name +
                icon('forward') +
                '</button>',
            )
            .join(''),
      )
      .join('')
  } else if (mode === 'help') {
    body.innerHTML = help
  }
  if (!selected && lastSelected && prevPose !== null) {
    split = prevPose
    displayRange()
    prevPose = null
  }
  poster.style.top = ''
  poster.alt = selected ? parts[selected].name : assemblyAlt()
  if (app) {
    if (selected || lastSelected) app.setFocus(selected, selectionKey)
    app.layout()
    app.draw(split, performance.now(), true)
  } else {
    poster.src = selected ? partImage(selected) : file(lastFilm)
    poster.style.width = selected ? 'min(88%,520px,40dvh)' : ''
  }
  body.scrollTop = 0
  if (component && chips[id]?.some((c) => c.id === component)) inspector.show(component)
  inspector.paint(app, split, true)
  if (!mode) {
    if (retFocus?.isConnected && !retFocus.hidden) retFocus.focus({ preventScroll: true })
    else host.focus({ preventScroll: true })
  } else if (next === 'catalog' && lastSelected) {
    const cur = body.querySelector('.current')
    cur?.scrollIntoView({ block: 'nearest' })
    cur?.focus({ preventScroll: true })
  } else if (!['prev', 'next'].includes(document.activeElement.id))
    $('close').focus({ preventScroll: true })
}
function walk(by) {
  if (selected) show('item', ids[(ids.indexOf(selected) + by + ids.length) % ids.length])
}
$('next').onclick = () => walk(1)
$('prev').onclick = () => walk(-1)
body.onclick = (e) => {
  const btn = e.target.closest('[data-key]')
  if (btn) show('item', btn.dataset.key)
  const cell = e.target.closest('[data-component]')
  if (cell) inspector.show(cell.dataset.component, true)
}
body.onpointerover = (e) => {
  const btn = e.target.closest('[data-key]')
  if (btn) app?.hover(btn.dataset.key)
  if (e.pointerType !== 'touch')
    inspector.setOver(e.target.closest('[data-component]')?.dataset.component || null)
}
body.onpointerleave = clearHot
$('close').onclick = $('leave').onclick = () => show(null)
$('help').onclick = () => show(mode === 'help' ? null : 'help')
$('all').onclick = () => show('catalog')
$('parts').onclick = () => show(mode === 'catalog' ? null : 'catalog')
action.onclick = () => start()
slide.oninput = slider
$('rotate').onclick = () => {
  if (!selected) leaveRear()
  spinning = !spinning
  $('rotate').setAttribute('aria-pressed', String(spinning))
  clearHot()
}
$('restore').onclick = resetView
$('smaller').onclick = () => zoom(0.82)
$('larger').onclick = () => zoom(1 / 0.82)
$('fullscreen').hidden = !document.fullscreenEnabled
$('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch {
    $('fullscreen').hidden = true
  }
}
document.onfullscreenchange = () => {
  const full = !!document.fullscreenElement
  $('fullscreen').setAttribute('aria-label', full ? 'Exit full screen' : 'Full screen')
  $('fullscreen').innerHTML = icon(full ? 'collapse' : 'expand')
}
const distance = () =>
  Math.hypot(...['x', 'y'].map((k) => [...capture.values()][0][k] - [...capture.values()][1][k]))
// A tap already selects the part on pointerup. A second, synthetic click can hit
// the "Full model" button that just appeared under the finger.
host.addEventListener(
  'touchend',
  (e) => {
    if (e.cancelable) e.preventDefault()
  },
  { passive: false },
)
host.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || !ready) return
  host.setPointerCapture(e.pointerId)
  stopSpin()
  clearHot()
  capture.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (capture.size >= 2) {
    pinch = distance()
    if (drag) drag.moved = true
    return
  }
  drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }
})
host.addEventListener('pointermove', (e) => {
  if (!capture.has(e.pointerId)) {
    if (e.pointerType !== 'touch') {
      hoverPoint = [e.clientX, e.clientY]
      if (!pending) {
        pending = true
        requestAnimationFrame(() => {
          pending = false
          if (hoverPoint) tooltip(...hoverPoint)
        })
      }
    }
    return
  }
  const pt = capture.get(e.pointerId)
  const dx = e.clientX - pt.x,
    dy = e.clientY - pt.y
  pt.x = e.clientX
  pt.y = e.clientY
  if (capture.size > 1) {
    let d = distance()
    if (pinch > 0) zoom(d / pinch)
    pinch = d
    return
  }
  if (!drag || drag.id !== e.pointerId) return
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true
  if (drag.moved) {
    host.classList.add('drag')
    if (app) {
      if (!selected) leaveRear()
      app.move(dx, dy)
    } else if (!selected) {
      tween = null
      split = Math.min(1, Math.max(0, split + dx / (host.clientWidth * 0.68)))
      displayRange()
    }
  }
})
function endPointer(e) {
  if (!capture.has(e.pointerId)) return
  capture.delete(e.pointerId)
  if (capture.size) {
    pinch = null
    return
  }
  if (drag && !drag.moved && e.type === 'pointerup') {
    const hit = pick(e.clientX, e.clientY)
    const comp = inspector.pick(hit, e.clientX, e.clientY)
    if (!selected) {
      if (hit) show('item', hit[0], hit[1], comp?.id)
      else if (mode) show(null)
    } else if (comp) inspector.show(comp.id)
    else if (inspector.current()) inspector.show(null)
    else if (selected === 'front' && hit && hit[0] !== 'front') show('item', hit[0])
  }
  drag = null
  pinch = null
  host.classList.remove('drag')
}
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
  host.addEventListener(ev, endPointer)
host.onpointerleave = () => {
  hoverPoint = null
  clearHot()
}
host.onwheel = (e) => {
  if (!app) return
  e.preventDefault()
  clearHot()
  zoom(Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * 0.0018))
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (inspector.current()) inspector.show(null)
    else if (mode) show(null)
    else resetView()
    return
  }
  if (e.target.matches('input,button,a') || e.metaKey || e.ctrlKey || e.altKey) return
  let arrow = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[
    e.key
  ]
  if (arrow) {
    if (app && !selected) leaveRear()
    app?.move(...arrow)
    e.preventDefault()
  }
  if (e.code === 'Space') {
    e.preventDefault()
    start()
  }
  if (e.key === '+' || e.key === '=') zoom(1.15)
  if (e.key === '-') zoom(1 / 1.15)
})
function tick(now) {
  const dt = Math.min(0.05, (now - prevTime) / 1000)
  prevTime = now
  if (tween) {
    const t = Math.max(0, Math.min(1, (now - tween.ts) / tween.duration))
    split = tween.from + (tween.to - tween.from) * t * t * t * (10 + t * (6 * t - 15))
    if (t === 1) {
      split = tween.to
      tween = null
      say(split ? 'Disassembled' : 'Assembled')
    }
    clearHot()
    displayRange()
  }
  if (spinning) app?.spin(dt * 22)
  const rendered = app?.draw(split, now)
  inspector.paint(app, split, rendered)
  requestAnimationFrame(tick)
}
new ResizeObserver(() => app?.layout()).observe(host)
function disableGL() {
  app = null
  ready = true
  host.querySelector('canvas')?.remove()
  $('labels').hidden = !chips[selected]
  inspector.mark()
  poster.hidden = false
  $('rotate').parentElement.hidden = true
  host.style.cursor = 'ew-resize'
  hint()
  displayRange()
  if (selected) {
    poster.src = partImage(selected)
    poster.style.width = 'min(88%,520px,40dvh)'
  } else poster.src = file(lastFilm)
  for (let i = 0; i < 31; i++) {
    const im = new Image()
    im.src = file(i)
    memo.push(im)
  }
}
function openLink() {
  const [id, component] = location.hash.slice(1).split('/')
  if (id === 'rear') {
    if (mode) show(null)
    stopSpin()
    clearHot()
    tween = null
    split = 0
    rear = true
    app?.reset()
    app?.spin(180)
    displayRange()
    updateURL(null)
  } else if (ids.includes(id)) show('item', id, null, component)
  else if (selected) show(null)
  else if (rear) resetView()
}
window.addEventListener('hashchange', openLink)
async function init() {
  openLink()
  displayRange()
  requestAnimationFrame(tick)
  try {
    app = await makeView(host, controls, $('leave'), reduce)
    app.canvas.addEventListener('webglcontextlost', disableGL)
    if (selected) app.setFocus(selected, selectionKey)
    else if (rear) app.spin(180)
    app.draw(split, 0, true)
    inspector.mark()
    ready = true
    poster.hidden = true
    hint()
  } catch (err) {
    console.warn('3D unavailable', err)
    disableGL()
  }
}
init()
