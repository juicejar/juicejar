// Plays JuiceJar effects on a normal website: above the page, and on its real buttons.
import { createCanvasJuice } from './canvas.js'

const isElement = (thing) => typeof thing?.getBoundingClientRect === 'function'

// On a website, a place can also be something on the page. Then its middle counts.
function middleOf(place) {
  if (!isElement(place)) return place
  const { left, top, width, height } = place.getBoundingClientRect()
  return { x: left + width / 2, y: top + height / 2 }
}

// shakes is the part that moves when the screen shakes. Normally that is <main>.
// If the whole page shook, a menu that stays in place would jump while people have scrolled down.
export function createPageJuice({ shakes, ...options } = {}) {
  const juice = createCanvasJuice({ ...options, background: undefined }) // the page is the background
  const moved = new Map() // everything that is moved right now, with the animation that does it
  let layer
  let ctx
  let away // while the page shakes: from its middle to the middle of the window
  let edge // while the page shakes: hides what is too wide, or a scroll bar would pop up
  let frame = 0
  let last = 0
  let warned = false

  const { play, clear } = juice
  juice.play = (effect, { at, to, target, ...settings } = {}) => {
    const place = at ?? (isElement(target) ? target : undefined)
    const run = play(effect, { ...settings, target, at: middleOf(place), to: middleOf(to) })
    if (!frame) start()
    return run
  }
  juice.clear = () => {
    clear()
    rest()
  }

  function start() {
    if (!layer) {
      layer = document.createElement('canvas')
      layer.setAttribute('aria-hidden', 'true')
      // all:initial, because many pages have a rule for every canvas, for example a background color.
      layer.style.cssText = 'all:initial;position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483647'
      ctx = layer.getContext('2d')
    }
    document.documentElement.append(layer) // outside of <body>, so it stays in place when that shakes
    last = performance.now()
    frame = requestAnimationFrame(step)
  }

  function step(now) {
    juice.update(now - last)
    last = now
    if (!juice.playing) return rest()
    const looks = [...juice.looks].filter(([target]) => isElement(target))
    const part = shakingPart()
    if (!part) endShake()
    for (const element of moved.keys()) if (element !== part && !juice.looks.has(element)) putBack(element)
    if (part) shake(part)
    for (const [element, look] of looks) move(element, look)
    draw(looks)
    frame = requestAnimationFrame(step)
  }

  function rest() {
    if (!frame) return
    cancelAnimationFrame(frame)
    frame = 0
    endShake()
    for (const element of moved.keys()) putBack(element)
    layer.remove()
  }

  function shakingPart() {
    const { x, y, angle, zoom } = juice.camera
    if (!x && !y && !angle && zoom === 1) return null
    const part = shakes ?? document.querySelector('main')
    if (!part && !warned) {
      warned = true
      console.warn('JuiceJar: this page has no <main>, so nothing shakes. Say what should: createPageJuice({ shakes: document.querySelector("#content") })')
    }
    return part
  }

  // Turns and zooms around the middle of the window, as in a game. The middle of a long page can be far away.
  function shake(part) {
    if (!away) {
      const { x, y } = middleOf(part)
      away = { x: innerWidth / 2 - x, y: innerHeight / 2 - y }
      if (part.parentElement) edge = hold(part.parentElement, { overflowX: ['clip', 'clip'] })
    }
    const { x, y, angle, zoom } = juice.camera
    const cos = Math.cos(angle) * zoom
    const sin = Math.sin(angle) * zoom
    move(part, {
      x: x + away.x - (away.x * cos - away.y * sin),
      y: y + away.y - (away.x * sin + away.y * cos),
      angle, scaleX: zoom, scaleY: zoom,
    })
  }

  function endShake() {
    away = undefined
    edge?.cancel()
    edge = undefined
  }

  // Adds to what the page itself does with the element, and never changes a style. So there is nothing to repair afterwards.
  function hold(element, steps) {
    const animation = element.animate(steps, { duration: 1000, composite: 'add' })
    animation.pause()
    return animation
  }

  function move(element, { x, y, angle, scaleX, scaleY }) {
    const still = (value) => [value, value]
    // overflowAnchor, because Firefox would scroll the page to keep a moving thing where it was.
    const steps = { translate: still(`${x}px ${y}px`), rotate: still(`${angle}rad`), scale: still(`${scaleX} ${scaleY}`), overflowAnchor: still('none') }
    if (moved.has(element)) moved.get(element).effect.setKeyframes(steps)
    else moved.set(element, hold(element, steps))
  }

  function putBack(element) {
    moved.get(element).cancel()
    moved.delete(element)
  }

  function draw(looks) {
    const sharp = Math.min(2, devicePixelRatio || 1)
    const width = Math.round(layer.clientWidth * sharp)
    const height = Math.round(layer.clientHeight * sharp)
    if (layer.width !== width || layer.height !== height) Object.assign(layer, { width, height })
    ctx.setTransform(sharp, 0, 0, sharp, 0, 0)
    ctx.clearRect(0, 0, width, height)
    for (const [element, { tint, tintAlpha }] of looks) if (tintAlpha > 0) color(element, tint, tintAlpha)
    juice.draw(ctx)
  }

  // Colors the box around the element. A tilted one gets an upright box, but only for a blink.
  function color(element, tint, alpha) {
    const { left, top, width, height } = element.getBoundingClientRect()
    const corner = getComputedStyle(element).borderTopLeftRadius
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = tint
    ctx.beginPath()
    ctx.roundRect(left, top, width, height, (parseFloat(corner) || 0) * (corner.endsWith('%') ? width / 100 : 1))
    ctx.fill()
    ctx.restore()
  }

  return juice
}
