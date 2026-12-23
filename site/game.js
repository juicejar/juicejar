// A small brick breaker. With juice on, everything extra you see comes from JuiceJar effects.
// It is also an example: search for "juice." to see all the places a real game needs it.
import { coinBurst, createCanvasJuice, damageNumber, explosion, hitStop, shake, shatter, shockwave, sparks, squash } from './juicejar.js'
import { FRUIT, STAGE, drawBackdrop, drawCrate, drawOrange, fitCanvas, runWhileVisible } from './sprites.js'

const RADIUS = 13
const GAP = 7

export function startGame(canvas) {
  const ctx = canvas.getContext('2d')
  const juice = createCanvasJuice({ background: STAGE, font: "'Bagel Fat One', sans-serif" })
  const backdrop = document.createElement('canvas')
  const scoreboard = {}
  const ball = { x: 0, y: 0, vx: 0, vy: 0, roll: 0 }
  const paddle = { x: 0, width: 120, height: 16 }
  let size = { width: 0, height: 0 }
  let bricks = []
  let score = 0
  let combo = 0
  let broken = 0
  let speed = 0
  let clock = 0
  let playerMoved = -Infinity
  let keys = 0
  let juicy = true

  function setUp() {
    size = fitCanvas(canvas)
    backdrop.width = canvas.width
    backdrop.height = canvas.height
    const paint = backdrop.getContext('2d')
    paint.setTransform(ctx.getTransform())
    drawBackdrop(paint, size.width, size.height)
    paddle.width = Math.max(84, Math.min(130, size.width * 0.16))
    paddle.y = size.height - 34
    paddle.x = size.width / 2
    layBricks()
    serve()
  }

  function layBricks() {
    const columns = Math.max(5, Math.min(11, Math.round(size.width / 92)))
    const rows = size.width < 560 ? 5 : 4
    const width = (size.width - GAP * (columns + 1)) / columns
    const height = 26
    bricks = Array.from({ length: columns * rows }, (_, i) => ({
      x: GAP + (i % columns) * (width + GAP) + width / 2,
      y: 62 + Math.floor(i / columns) * (height + GAP) + height / 2,
      width,
      height,
      color: FRUIT[Math.floor(i / columns) % FRUIT.length],
    }))
    if (juicy) for (const brick of bricks) juice.play(squash, { target: brick, amount: -0.3 })
  }

  function serve() {
    speed = Math.max(300, Math.min(400, size.width * 0.5))
    Object.assign(ball, { x: paddle.x, y: paddle.y - 60, vx: speed * 0.45, vy: -speed * 0.9 })
    combo = 0
  }

  // Everything below here is the same with and without juice, except for the "if (juicy)" lines.
  function update(seconds) {
    clock += seconds
    const auto = clock - playerMoved > 5
    if (keys) movePaddle(paddle.x + keys * 620 * seconds)
    else if (auto) paddle.x += (ball.x + Math.sin(clock * 1.7) * paddle.width * 0.34 - paddle.x) * Math.min(1, seconds * 9)
    paddle.x = Math.max(paddle.width / 2, Math.min(size.width - paddle.width / 2, paddle.x))

    const steps = Math.ceil((speed * seconds) / 5)
    for (let i = 0; i < steps; i++) moveBall(seconds / steps)
    ball.roll += (ball.vx * seconds) / RADIUS
  }

  function moveBall(seconds) {
    ball.x += ball.vx * seconds
    ball.y += ball.vy * seconds
    const wall = ball.x < RADIUS ? 1 : ball.x > size.width - RADIUS ? -1 : 0
    if (wall && Math.sign(ball.vx) !== wall) {
      ball.vx *= -1
      if (juicy) juice.play(squash, { target: ball, amount: -0.3, wobbles: 1 })
    }
    if (ball.y < RADIUS && ball.vy < 0) {
      ball.vy *= -1
      if (juicy) juice.play(squash, { target: ball, amount: 0.3, wobbles: 1 })
    }
    const overPaddle = Math.abs(ball.x - paddle.x) < paddle.width / 2 + RADIUS * 0.6
    if (ball.vy > 0 && overPaddle && ball.y > paddle.y - RADIUS && ball.y < paddle.y + paddle.height) bounceOffPaddle()
    const brick = bricks.find((b) => Math.abs(ball.x - b.x) < b.width / 2 + RADIUS && Math.abs(ball.y - b.y) < b.height / 2 + RADIUS)
    if (brick) hitBrick(brick)
    if (ball.y > size.height + 40) {
      if (juicy) juice.play(shake, { strength: 10 })
      serve()
    }
  }

  function bounceOffPaddle() {
    const angle = ((ball.x - paddle.x) / (paddle.width / 2)) * 0.95
    ball.y = paddle.y - RADIUS
    ball.vx = Math.sin(angle) * speed
    ball.vy = -Math.cos(angle) * speed
    combo = 0
    if (!juicy) return
    juice.play(squash, { target: paddle, amount: 0.4 })
    juice.play(squash, { target: ball, amount: 0.35, wobbles: 1 })
    juice.play(shockwave, { x: ball.x, y: paddle.y, size: 70, thickness: 6, zoom: 0 })
  }

  function hitBrick(brick) {
    const fromSide = Math.abs(ball.x - brick.x) / brick.width > Math.abs(ball.y - brick.y) / brick.height
    if (fromSide) ball.vx = Math.abs(ball.vx) * Math.sign(ball.x - brick.x)
    else ball.vy = Math.abs(ball.vy) * Math.sign(ball.y - brick.y || 1)
    bricks = bricks.filter((other) => other !== brick)
    combo++
    broken++
    score += combo * 10
    speed = Math.min(speed + 3, 460)
    if (juicy) celebrate(brick)
    if (!bricks.length) layBricks()
  }

  function celebrate(brick) {
    const { x, y, width, height, color } = brick
    const last = bricks.length === 0
    const big = last || broken % 9 === 0
    juice.play(shatter, { x, y, width, height, color, pieces: 4, force: 0.9 })
    juice.play(damageNumber, { x, y, text: `+${combo * 10}`, size: 20 + Math.min(combo, 8) * 2, rise: 44 })
    juice.play(hitStop, { freeze: last ? 180 : 26 + Math.min(combo, 6) * 7, zoom: last ? 0.08 : 0.01 })
    juice.play(shake, { strength: Math.min(4 + combo, 12) })
    juice.play(squash, { target: scoreboard, amount: -0.25 })
    for (const near of bricks) {
      if (Math.hypot(near.x - x, near.y - y) < width * 1.3) juice.play(squash, { target: near, amount: 0.16, wobbles: 3 })
    }
    if (big) {
      juice.play(explosion, { x, y, size: last ? 1.8 : 0.9 })
      juice.play(coinBurst, { x, y, to: { x: 34, y: 30 }, count: last ? 20 : 8 })
    } else {
      juice.play(sparks, { x: ball.x, y: ball.y, angle: (Math.atan2(ball.vy, ball.vx) * 180) / Math.PI, count: 9, reach: 80 })
    }
  }

  function draw() {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(backdrop, 0, 0)
    ctx.restore()
    for (const brick of bricks) juice.sprite(ctx, brick, brick.x, brick.y, (c) => drawCrate(c, brick.width, brick.height, brick.color))
    juice.sprite(ctx, paddle, paddle.x, paddle.y + paddle.height, (c) => {
      c.fillStyle = '#ffffff'
      c.beginPath()
      c.roundRect(-paddle.width / 2, -paddle.height, paddle.width, paddle.height, 8)
      c.fill()
      c.fillStyle = '#ffc22e'
      c.beginPath()
      c.roundRect(-paddle.width / 2 + 5, -paddle.height + 5, paddle.width - 10, paddle.height - 9, 4)
      c.fill()
    })
    juice.sprite(ctx, ball, ball.x, ball.y, (c) => drawOrange(c, RADIUS, { roll: ball.roll, look: ball.vx > 0 ? 0.6 : -0.6 }))
    juice.sprite(ctx, scoreboard, 18, 32, (c) => {
      c.fillStyle = '#ffffff'
      c.font = "24px 'Bagel Fat One', sans-serif"
      c.textBaseline = 'middle'
      c.fillText(String(score), 0, 0)
    })
  }

  function movePaddle(x) {
    playerMoved = clock
    paddle.x = x
  }

  const loop = runWhileVisible(canvas, (ms) => {
    const gameMs = juice.update(ms)
    update(Math.min(gameMs, 40) / 1000)
    juice.draw(ctx, draw)
  })

  canvas.addEventListener('pointermove', (event) => movePaddle(event.offsetX))
  canvas.addEventListener('pointerdown', (event) => movePaddle(event.offsetX))
  canvas.addEventListener('keydown', (event) => {
    const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!way) return
    keys = way
    event.preventDefault()
  })
  canvas.addEventListener('keyup', () => { keys = 0 })
  canvas.addEventListener('blur', () => { keys = 0 })

  let width = 0
  new ResizeObserver(() => {
    if (canvas.clientWidth === width) return
    width = canvas.clientWidth
    setUp()
    juice.draw(ctx, draw)
  }).observe(canvas)

  return {
    ...loop,
    setJuice(on) {
      juicy = on
      if (!on) juice.clear()
    },
  }
}
