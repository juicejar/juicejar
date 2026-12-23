// A small scene that shows one effect at a time. Only that effect is added, so you see exactly what it does.
import { createCanvasJuice } from './juicejar.js'
import { STAGE, drawBackdrop, drawCrate, drawOrange, fitCanvas } from './sprites.js'

const HEIGHT = 300 // every scene is drawn 300 high and scaled to fit
const FLOOR = 236
const R = 27
const TIMES = {
  hit: { impact: 400, end: 900 },
  break: { impact: 400, end: 900 },
  jump: { impact: 440, end: 440 },
  collect: { impact: 250, end: 560 },
}

const between = (from, to, u) => from + (to - from) * Math.min(1, Math.max(0, u))

export function createStage(canvas) {
  const ctx = canvas.getContext('2d')
  const orange = {}
  const crate = {}
  let effect
  let values = {}
  let width = 0
  let juice
  let clock = Infinity
  let coins = 120
  let played = true

  function fit() {
    const size = fitCanvas(canvas)
    const scale = size.height / HEIGHT
    ctx.scale(scale, scale)
    width = size.width / scale
  }

  function show(nextEffect, nextValues) {
    effect = nextEffect
    values = nextValues
    crate.width = clampSize(values.width ?? 60)
    crate.height = clampSize(values.height ?? 60)
    crate.color = effect.params.width && values.color ? values.color : '#d9964a'
  }

  function play() {
    juice?.clear()
    juice = createCanvasJuice({ background: STAGE, font: "'Bagel Fat One', sans-serif" })
    clock = 0
    played = false
  }

  function step(ms) {
    if (!juice) return
    clock += juice.update(ms)
    if (!played && clock >= TIMES[effect.demo].impact) impact()
    draw()
  }

  function impact() {
    played = true
    const spot = crateSpot()
    const options = { ...values, target: effect.demo === 'jump' ? orange : crate }
    if (effect.demo === 'jump') Object.assign(options, { x: width / 2, y: FLOOR })
    else if (effect.demo === 'hit' && !effect.params.text) Object.assign(options, { x: spot.x - crate.width / 2, y: spot.y })
    else Object.assign(options, { x: spot.x, y: effect.params.text ? spot.y - crate.height / 2 - 12 : spot.y })
    if (effect.demo === 'collect') options.to = { x: width - 92, y: 36 }
    juice.play(effect, options)
  }

  const crateSpot = () =>
    effect.demo === 'collect' ? { x: width * 0.42, y: 104 } : { x: width * 0.68, y: FLOOR - crate.height / 2 }

  function orangeSpot() {
    const { impact, end } = TIMES[effect.demo]
    if (effect.demo === 'jump') return { x: width / 2, y: FLOOR - 118 * Math.sin(Math.PI * Math.min(1, clock / impact)) }
    if (effect.demo === 'collect') {
      const top = FLOOR - (crateSpot().y + crate.height / 2 + R * 2)
      const u = clock < impact ? 1 - (1 - clock / impact) ** 2 : 1 - ((clock - impact) / (end - impact)) ** 2
      return { x: crateSpot().x, y: FLOOR - top * Math.max(0, Math.min(1, u)) }
    }
    const home = width * 0.2
    const touch = crateSpot().x - crate.width / 2 - R
    if (clock < 250) return { x: between(home, home - 24, 1 - (1 - clock / 250) ** 2), y: FLOOR }
    if (clock < impact) return { x: between(home - 24, touch, ((clock - 250) / (impact - 250)) ** 3), y: FLOOR }
    const back = Math.min(1, (clock - impact) / (end - impact))
    return { x: between(touch, home, 1 - (1 - back) ** 2), y: FLOOR - 64 * Math.sin(Math.PI * back) }
  }

  function draw() {
    const crateGone = effect.demo === 'break' && clock >= TIMES.break.impact && clock < 1800
    const falling = effect.demo === 'break' && clock >= 1800 ? Math.max(0, 1 - (clock - 1800) / 260) : 0
    juice.draw(ctx, () => {
      drawBackdrop(ctx, width, HEIGHT)
      ctx.fillStyle = '#4a2257'
      ctx.fillRect(-60, FLOOR, width + 120, HEIGHT)
      if (!crateGone) {
        const { x, y } = crateSpot()
        juice.sprite(ctx, crate, x, y + crate.height / 2 - falling * 260, (c) => {
          c.translate(0, -crate.height / 2)
          drawCrate(c, crate.width, crate.height, crate.color)
        })
      }
      const spot = orangeSpot()
      const facing = effect.demo === 'jump' || effect.demo === 'collect' ? 0 : 0.7
      juice.sprite(ctx, orange, spot.x, spot.y, (c) => {
        c.translate(0, -R)
        drawOrange(c, R, { look: facing, roll: (spot.x - width * 0.2) / R })
      })
      if (effect.demo === 'collect') drawCounter()
    })
  }

  function drawCounter() {
    const arrived = between(0, values.count ?? 10, (clock - TIMES.collect.impact - 800) / 280)
    ctx.fillStyle = '#ffc933'
    ctx.beginPath()
    ctx.arc(width - 92, 36, 11, 0, 7)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = "24px 'Bagel Fat One', sans-serif"
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(coins + Math.round(arrived)), width - 72, 37)
  }

  return {
    fit,
    show,
    play,
    step,
    get idle() { return clock > (effect?.demo === 'break' ? 2100 : 1500) },
    // Draws one good moment, for the small pictures.
    picture(after) {
      play()
      const until = TIMES[effect.demo].impact + after
      for (let ms = 0; ms < until; ms += 8) step(8)
    },
  }
}

const clampSize = (size) => Math.max(20, Math.min(130, size))
