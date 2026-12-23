import { clamp, defineEffect, ease, lerp, many, mixColor, toss } from '../core.js'

const FLY = 400 // milliseconds in the air before a coin heads for the counter

export default defineEffect({
  name: 'coin-burst',
  title: 'Coin burst',
  about: 'Coins pop out, then fly to your score. Pass "to" to say where.',
  author: 'juicejar',
  demo: 'collect',
  duration: 1200,
  params: {
    count: { value: 10, min: 1, max: 30, step: 1, about: 'How many coins' },
    size: { value: 20, min: 8, max: 48, step: 1, about: 'Size of a coin, in pixels' },
    spread: { value: 1, min: 0.2, max: 2.5, step: 0.1, about: 'How far they pop out' },
    color: { value: '#ffc933', about: 'Color of the coins' },
  },
  setup: ({ params, random }) =>
    many(params.count, (i) => ({
      wait: (i / params.count) * 260,
      vx: random(-190, 190) * params.spread,
      vy: random(-460, -240) * params.spread,
      spin: random(7, 13),
    })),
  frame(t, { params, state, to }) {
    const { size, color } = params
    const rim = mixColor(color, '#7a3b00', 0.45)
    const shapes = []
    for (const coin of state) {
      const age = t - coin.wait
      if (age < 0) continue
      const home = clamp((age - FLY) / 420)
      const start = toss(to ? Math.min(age, FLY + 120 * home) : age, coin)
      const x = to ? lerp(start.x, to.x, ease.in(home)) : start.x
      const y = to ? lerp(start.y, to.y, ease.in(home)) : start.y
      const alpha = to ? 1 : 1 - home
      const turn = Math.max(0.16, Math.abs(Math.cos((age / 1000) * coin.spin)))
      if (home < 1) {
        shapes.push({ kind: 'circle', x, y, width: size * turn, height: size, color: rim, alpha })
        shapes.push({ kind: 'circle', x, y, width: size * 0.72 * turn, height: size * 0.72, color: mixColor(color, '#fffbe8', 0.25), alpha })
      } else if (to) {
        const pop = clamp((age - FLY - 420) / 110)
        shapes.push({ kind: 'ring', x: to.x, y: to.y, size: size * (0.8 + 1.4 * pop), thickness: 4 * (1 - pop), color, alpha: 1 - pop })
      }
    }
    return { shapes }
  },
})
