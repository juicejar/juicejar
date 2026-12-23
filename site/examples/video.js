// A video of 4 seconds with JuiceJar effects. Change the list and the drawings to make your own.
import { clamp, coinBurst, createCanvasJuice, damageNumber, explosion, shake, shockwave, squash } from '../juicejar.js'

export const SECONDS = 4
export const FPS = 60
export const canvas = document.querySelector('#video')
const ctx = canvas.getContext('2d')
const orange = { x: 640, y: 480 }

// What happens, and when in milliseconds. Keep it in this order.
const MOMENTS = [
  { at: 500, effect: squash, settings: { target: orange, amount: 0.5 } },
  { at: 500, effect: shockwave, settings: { x: 640, y: 560 } },
  { at: 1500, effect: explosion, settings: { ...orange, size: 2 } },
  { at: 1500, effect: shake, settings: { strength: 18 } },
  { at: 1500, effect: coinBurst, settings: { ...orange, to: { x: 1040, y: 100 }, count: 16, size: 36 } },
  { at: 2600, effect: damageNumber, settings: { x: 1110, y: 210, text: '+160', size: 70 } },
]

// Draws the picture at this time. It always starts from 0 with the same seed.
// So a picture looks the same every time, and pictures can be made in any order.
export function drawFrame(ms) {
  const juice = createCanvasJuice({ seed: 1, calm: false })
  let clock = 0
  let time = 0 // the time in the scene. It stands still while an effect freezes it
  const goTo = (moment) => {
    while (clock < moment) {
      const step = Math.min(100, moment - clock) // update() takes at most 100 at a time
      time += juice.update(step)
      clock += step
    }
  }
  for (const { at, effect, settings } of MOMENTS) {
    if (at > ms) break
    goTo(at)
    juice.play(effect, settings)
  }
  goTo(ms)
  juice.draw(ctx, () => drawScene(juice, time))
}

function drawScene(juice, time) {
  // A bit bigger than the picture, so no edge shows when it shakes.
  ctx.fillStyle = '#3c1549'
  ctx.fillRect(-80, -80, 1440, 880)
  ctx.fillStyle = '#5b2a6b'
  ctx.fillRect(-80, 560, 1440, 240)

  if (time < 1500) {
    const fall = clamp(time / 500)
    juice.sprite(ctx, orange, orange.x, orange.y - 620 * (1 - fall * fall), drawOrange)
  }
  ctx.textBaseline = 'middle'
  drawCoin(1040, 100)
  ctx.textAlign = 'left'
  write(String(Math.round(16 * clamp((time - 2310) / 250)) * 10), 1080, 104, 64) // the 16 coins arrive between 2320 and 2564
  ctx.textAlign = 'center'
  ctx.globalAlpha = clamp((time - 2700) / 400)
  write('Made with JuiceJar', 640, 380, 96)
  ctx.globalAlpha = 1
}

function write(text, x, y, size) {
  ctx.font = `800 ${size}px system-ui, sans-serif`
  ctx.fillStyle = '#ffeecb'
  ctx.fillText(text, x, y)
}

function drawCoin(x, y) {
  circle(x, y, 26, '#c98a1b')
  circle(x, y, 20, '#ffd257')
}

function drawOrange(ctx) {
  circle(0, 0, 80, '#ff8f1f')
  ctx.fillStyle = '#3fae4a'
  ctx.beginPath()
  ctx.ellipse(26, -84, 34, 16, -0.5, 0, Math.PI * 2)
  ctx.fill()
  circle(-24, -8, 10, '#35133f')
  circle(24, -8, 10, '#35133f')
  ctx.strokeStyle = '#35133f'
  ctx.lineWidth = 7
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(0, 14, 22, 0.35, Math.PI - 0.35)
  ctx.stroke()
}

function circle(x, y, radius, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}
