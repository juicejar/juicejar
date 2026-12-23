// JuiceJar core. It never draws: it only works out numbers that an adapter draws.

export const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value))
export const lerp = (from, to, u) => from + (to - from) * u
export const radians = (degrees) => (degrees * Math.PI) / 180
export const many = (count, make) => Array.from({ length: Math.round(count) }, (_, i) => make(i))

// Each takes 0 to 1 and gives back 0 to 1, but not at a steady speed.
export const ease = {
  in: (u) => u ** 3,
  out: (u) => 1 - (1 - u) ** 3,
  inOut: (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2),
  back: (u) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2, // goes past the end, then settles
}

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const isHex = (value) => typeof value === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)

function channels(hex) {
  const long = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex
  return [1, 3, 5].map((i) => parseInt(long.slice(i, i + 2), 16))
}

export function mixColor(from, to, u) {
  const a = channels(from)
  const b = channels(to)
  const part = (i) => Math.round(lerp(a[i], b[i], clamp(u))).toString(16).padStart(2, '0')
  return `#${part(0)}${part(1)}${part(2)}`
}

// Where a thrown thing is after t milliseconds. Speeds are pixels per second and y points down.
export function toss(t, { x = 0, y = 0, vx = 0, vy = 0, gravity = 1400, floor = Infinity, bounce = 0.45 }) {
  let left = t / 1000
  for (let landed = 0; landed < 6; landed++) {
    const drop = Math.max(0, floor - y)
    const hit = drop === Infinity ? Infinity : (-vy + Math.sqrt(vy * vy + 2 * gravity * drop)) / gravity
    if (left < hit) return { x: x + vx * left, y: y + vy * left + (gravity * left * left) / 2, landed }
    left -= hit
    x += vx * hit
    y = floor
    vy = -(vy + gravity * hit) * bounce
    vx *= 0.7
  }
  return { x, y: floor, landed: 6 }
}

// random() is 0 to 1, random(5) is 0 to 5, random(2, 5) is 2 to 5. The same seed gives the same numbers.
export function createRandom(seed) {
  let s = seed >>> 0
  const next = () => {
    s = (s + 0x6d2b79f5) | 0
    let n = Math.imul(s ^ (s >>> 15), 1 | s)
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
  return (a = 1, b) => (b === undefined ? next() * a : a + next() * (b - a))
}

export function defineEffect(effect) {
  if (!effect?.name) throw new TypeError('JuiceJar: an effect needs a name')
  if (typeof effect.frame !== 'function') throw new TypeError(`JuiceJar: "${effect.name}" needs a frame(t, info) function`)
  if (!isNumber(effect.duration)) throw new TypeError(`JuiceJar: "${effect.name}" needs a duration in milliseconds`)
  return { clock: 'game', params: {}, ...effect }
}

const warned = new Set()
function warnOnce(message) {
  if (warned.has(message)) return
  warned.add(message)
  console.warn(`JuiceJar: ${message}`)
}

const PLACE_OPTIONS = ['x', 'y', 'at', 'to', 'target']

function readParams({ name, params }, options) {
  const result = {}
  for (const [key, { value, min, max, wrap }] of Object.entries(params)) {
    const given = options[key] ?? value
    if (typeof value === 'number') {
      if (!isNumber(given)) warnOnce(`${name}: ${key} must be a number, got ${given}`)
      const number = isNumber(given) ? given : value
      result[key] = wrap ? min + ((((number - min) % (max - min)) + (max - min)) % (max - min)) : clamp(number, min, max)
    } else if (isHex(value)) {
      if (!isHex(given)) warnOnce(`${name}: ${key} must be a color like ${value}, got ${given}`)
      result[key] = isHex(given) ? given : value
    } else {
      result[key] = typeof value === 'boolean' ? Boolean(given) : String(given)
    }
  }
  for (const key of Object.keys(options)) {
    if (key in params || PLACE_OPTIONS.includes(key)) continue
    warnOnce(`${name} has no setting called ${key}. It has: ${Object.keys(params).join(', ')}`)
  }
  return result
}

const NEUTRAL = Object.freeze({ x: 0, y: 0, angle: 0, scaleX: 1, scaleY: 1, tint: '#ffffff', tintAlpha: 0 })
const MOST_AT_ONCE = 100
const LIMITS = { shake: 48, angle: 0.12, zoomOut: 0.75, zoomIn: 1.35, flashesPerSecond: 3 }

const wantsCalm = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function placeOnCanvas({ x = 0, y = 0, at = { x, y }, to }) {
  return { at: { x: at.x, y: at.y }, to: to ? { x: to.x - at.x, y: to.y - at.y } : null }
}

export function createJuice(options = {}, place = placeOnCanvas) {
  const { seed = Date.now(), calm = wantsCalm(), maxStep = 100, maxShapes = 600 } = options
  const random = createRandom(seed)
  let running = []
  let looks = new Map()
  let now = 0
  let flashTimes = []
  let flashLit = false
  let flashMuted = false

  const juice = {
    calm,
    camera: { x: 0, y: 0, angle: 0, zoom: 1 },
    flash: { color: '#ffffff', alpha: 0 },
    shapes: [],
    get playing() { return running.length },
    get looks() { return looks },

    play(effect, settings = {}) {
      if (typeof effect?.frame !== 'function') {
        throw new TypeError('JuiceJar: play() needs an effect, for example juice.play(explosion, { x: 100, y: 80 })')
      }
      const { at, to } = place(settings)
      const params = readParams(effect, settings)
      const state = effect.setup?.({ params, to, random: createRandom(random(2 ** 32)) })
      const item = { effect, at, target: settings.target, info: { params, state, to }, t: 0 }
      running.push(item)
      if (running.length > MOST_AT_ONCE) running.shift()
      return {
        stop: () => { running = running.filter((other) => other !== item) },
        get done() { return !running.includes(item) },
      }
    },

    // Call once per frame with the milliseconds since the last frame.
    // Gives back how much time your game should move on by: 0 while an effect freezes it.
    update(ms) {
      let left = isNumber(ms) ? clamp(ms, 0, maxStep) : 0
      let gameTime = 0
      while (left > 1e-9) {
        const slice = Math.min(left, 4) // small slices, so a freeze can end in the middle of a frame
        let speed = 1
        for (const { effect, t, info } of running) {
          if (effect.time && t < effect.duration) speed = Math.min(speed, clamp(effect.time(t, info)))
        }
        for (const item of running) item.t += item.effect.clock === 'real' ? slice : slice * speed
        gameTime += slice * speed
        now += slice
        left -= slice
      }
      running = running.filter(({ effect, t }) => t < effect.duration)
      collect()
      return gameTime
    },

    // How a target should be drawn right now: moved, squashed, tinted.
    look: (target) => looks.get(target) ?? NEUTRAL,

    clear() {
      running = []
      collect()
    },
  }

  function collect() {
    const camera = { x: 0, y: 0, angle: 0, zoom: 0 }
    let flash = { color: '#ffffff', alpha: 0 }
    looks = new Map()
    juice.shapes = []
    for (const { effect, at, target, info, t } of running) {
      const frame = effect.frame(t, { ...info, u: t / effect.duration }) ?? {}
      for (const key in camera) camera[key] += frame.camera?.[key] ?? 0
      if (frame.flash?.alpha > flash.alpha) flash = { ...flash, ...frame.flash }
      if (frame.target && target !== undefined) looks.set(target, combine(looks.get(target) ?? NEUTRAL, frame.target))
      for (const shape of frame.shapes ?? []) {
        if (juice.shapes.length < maxShapes) juice.shapes.push({ ...shape, at })
      }
    }
    const loud = juice.calm ? 0.25 : 1
    const size = Math.hypot(camera.x, camera.y)
    const fit = size > LIMITS.shake ? LIMITS.shake / size : 1
    juice.camera = {
      x: camera.x * fit * loud,
      y: camera.y * fit * loud,
      angle: clamp(camera.angle, -LIMITS.angle, LIMITS.angle) * loud,
      zoom: 1 + (clamp(1 + camera.zoom, LIMITS.zoomOut, LIMITS.zoomIn) - 1) * loud,
    }
    juice.flash = { color: flash.color, alpha: guardFlash(clamp(flash.alpha)) * loud }
  }

  // Fast full-screen flashing can trigger seizures, so extra flashes are skipped.
  function guardFlash(alpha) {
    const lit = alpha > 0.1
    if (lit && !flashLit) {
      flashTimes = flashTimes.filter((time) => now - time < 1000)
      flashMuted = flashTimes.length >= LIMITS.flashesPerSecond
      if (!flashMuted) flashTimes.push(now)
    }
    flashLit = lit
    return flashMuted && lit ? 0 : alpha
  }

  return juice
}

function combine(a, b) {
  const tinted = (b.tintAlpha ?? 0) > a.tintAlpha
  return {
    x: a.x + (b.x ?? 0),
    y: a.y + (b.y ?? 0),
    angle: a.angle + (b.angle ?? 0),
    scaleX: a.scaleX * (b.scaleX ?? 1),
    scaleY: a.scaleY * (b.scaleY ?? 1),
    tint: tinted ? b.tint ?? '#ffffff' : a.tint,
    tintAlpha: tinted ? clamp(b.tintAlpha) : a.tintAlpha,
  }
}
