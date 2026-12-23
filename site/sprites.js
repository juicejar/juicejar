// The little drawings used on this website. They are not part of the library.
export const STAGE = '#2b0f35'
export const FRUIT = ['#ff4b61', '#ff9a2e', '#ffd84a', '#7ccb3a', '#5b8cff', '#b06bff']
const DARK = '#35133f'
const FULL = Math.PI * 2

const oval = (ctx, x, y, rx, ry, color, turn = 0) => {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, turn, 0, FULL)
  ctx.fill()
}

// Drawn around 0,0. look is where the eyes point, from -1 to 1.
export function drawOrange(ctx, r, { roll = 0, look = 0, hurt = false } = {}) {
  ctx.save()
  oval(ctx, 0, 0, r, r, '#e8650c')
  oval(ctx, -r * 0.06, -r * 0.08, r * 0.9, r * 0.88, '#ff8f1f')
  ctx.save()
  ctx.rotate(roll)
  for (let i = 0; i < 5; i++) oval(ctx, Math.cos(i * 1.26) * r * 0.66, Math.sin(i * 1.26) * r * 0.66, r * 0.05, r * 0.05, '#e8650c')
  ctx.restore()
  oval(ctx, -r * 0.42, -r * 0.5, r * 0.2, r * 0.11, '#ffd08a', -0.7)
  oval(ctx, r * 0.28, -r * 1.02, r * 0.36, r * 0.17, '#3fae4a', -0.5)
  ctx.fillStyle = '#6b4a1f'
  ctx.fillRect(-r * 0.06, -r * 1.12, r * 0.13, r * 0.26)
  const eye = r * 0.3
  for (const side of [-1, 1]) {
    const x = side * eye + look * r * 0.14
    if (hurt) {
      ctx.strokeStyle = DARK
      ctx.lineWidth = r * 0.1
      ctx.beginPath()
      ctx.moveTo(x - r * 0.1, -r * 0.2)
      ctx.lineTo(x + r * 0.1, -r * 0.02)
      ctx.moveTo(x + r * 0.1, -r * 0.2)
      ctx.lineTo(x - r * 0.1, -r * 0.02)
      ctx.stroke()
    } else {
      oval(ctx, x, -r * 0.1, r * 0.12, r * 0.18, DARK)
      oval(ctx, x + r * 0.04, -r * 0.17, r * 0.045, r * 0.06, '#ffffff')
    }
  }
  ctx.strokeStyle = DARK
  ctx.lineWidth = r * 0.09
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.arc(look * r * 0.14, r * 0.16, r * 0.24, 0.25, Math.PI - 0.25)
  ctx.stroke()
  ctx.restore()
}

export function drawCrate(ctx, width, height, color) {
  const edge = Math.min(6, height * 0.16)
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(-width / 2, -height / 2, width, height, Math.min(5, height * 0.2))
  ctx.fill()
  ctx.clip()
  ctx.fillStyle = 'rgba(43, 15, 53, 0.26)'
  const slats = Math.max(1, Math.round(height / 22))
  for (let i = 1; i <= slats; i++) ctx.fillRect(-width / 2, -height / 2 + (height / (slats + 1)) * i - 1, width, 2)
  ctx.fillRect(-width / 2, height / 2 - edge * 0.7, width, edge)
  ctx.fillStyle = 'rgba(43, 15, 53, 0.36)'
  ctx.fillRect(-width / 2, -height / 2, edge, height)
  ctx.fillRect(width / 2 - edge, -height / 2, edge, height)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)'
  ctx.fillRect(-width / 2, -height / 2, width, Math.max(2, edge * 0.45))
  ctx.restore()
}

// Big faint citrus slices behind the action.
export function drawBackdrop(ctx, width, height) {
  ctx.fillStyle = STAGE
  ctx.fillRect(0, 0, width, height)
  const slice = (x, y, r, turn) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(turn)
    oval(ctx, 0, 0, r, r, '#34143f')
    oval(ctx, 0, 0, r * 0.88, r * 0.88, STAGE)
    ctx.fillStyle = '#34143f'
    for (let i = 0; i < 8; i++) {
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, r * 0.8, (i * FULL) / 8 + 0.07, ((i + 1) * FULL) / 8 - 0.07)
      ctx.fill()
    }
    ctx.restore()
  }
  slice(width * 0.12, height * 0.82, height * 0.42, 0.2)
  slice(width * 0.88, height * 0.5, height * 0.54, 0.6)
}

// Makes a canvas sharp on every screen. Gives back the size to draw in.
export function fitCanvas(canvas) {
  const sharp = Math.min(2, window.devicePixelRatio || 1)
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  canvas.width = Math.round(width * sharp)
  canvas.height = Math.round(height * sharp)
  canvas.getContext('2d').setTransform(sharp, 0, 0, sharp, 0, 0)
  return { width, height }
}

// Runs step(ms) every frame, but only while the element can be seen.
export function runWhileVisible(element, step) {
  let last = 0
  let frame = 0
  let seen = false
  let paused = false
  const tick = (now) => {
    step(now - last)
    last = now
    frame = requestAnimationFrame(tick)
  }
  const refresh = () => {
    cancelAnimationFrame(frame)
    if (!seen || paused) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting
    refresh()
  }, { rootMargin: '80px' }).observe(element)
  return {
    pause() { paused = true; refresh() },
    resume() { paused = false; refresh() },
  }
}
