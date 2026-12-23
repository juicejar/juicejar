import { clamp, defineEffect, ease, lerp, many, mixColor, toss } from '../core.js'

const TURN = Math.PI * 2

export default defineEffect({
  name: 'explosion',
  title: 'Explosion',
  about: 'A fireball with smoke, sparks and flying bits.',
  author: 'juicejar',
  demo: 'break',
  duration: 1000,
  params: {
    size: { value: 1, min: 0.3, max: 3, step: 0.1, about: 'How big it is' },
    color: { value: '#ff7a1a', about: 'Color of the fire' },
    shake: { value: 12, min: 0, max: 40, step: 1, about: 'How hard the screen shakes' },
  },
  setup: ({ random }) => ({
    fire: many(14, (i) => ({ angle: (i / 14) * TURN + random(-0.3, 0.3), far: random(16, 58), size: random(36, 66), wait: random(0, 80) })),
    smoke: many(13, (i) => ({ angle: (i / 13) * TURN + random(-0.4, 0.4), far: random(8, 74), size: random(40, 70), wait: random(60, 200) })),
    sparks: many(14, () => ({ angle: random(TURN), far: random(70, 150), life: random(320, 560), length: random(12, 24) })),
    bits: many(9, () => ({ vx: random(-280, 280), vy: random(-520, -140), spin: random(-14, 14), size: random(5, 11) })),
    shake: random(TURN),
  }),
  frame(t, { u, params, state }) {
    const { size, color } = params
    const out = (angle, distance) => ({ x: Math.cos(angle) * distance * size, y: Math.sin(angle) * distance * size })

    const smoke = state.smoke.map((puff) => {
      const v = clamp((t - puff.wait) / (960 - puff.wait))
      const spot = out(puff.angle, puff.far * ease.out(v))
      const grown = lerp(0.4, 1.1, ease.out(clamp(v * 2))) * (1 - v ** 2)
      return { kind: 'circle', x: spot.x, y: spot.y - 40 * v * size, size: v ? puff.size * grown * size : 0, color: mixColor('#9b8f9f', '#57505e', v * 1.3), alpha: 0.9 }
    })
    const fire = state.fire.map((ball) => {
      const v = clamp((t - ball.wait) / 430)
      const heat = v < 0.25 ? mixColor('#fff6d6', '#ffd34d', v * 4) : v < 0.55 ? mixColor('#ffd34d', color, (v - 0.25) / 0.3) : mixColor(color, '#5a2030', (v - 0.55) / 0.45)
      return { kind: 'circle', ...out(ball.angle, ball.far * ease.out(v)), size: ball.size * (1 - ease.in(v)) * size, color: heat }
    })
    const sparks = state.sparks.map((spark) => {
      const v = clamp(t / spark.life)
      return { kind: 'rect', ...out(spark.angle, 14 + spark.far * ease.out(v)), angle: spark.angle, width: spark.length * (1 - v) * size, height: 4 * (1 - v) * size, color: mixColor('#fff6d6', '#ffc02e', v) }
    })
    const bits = state.bits.map((bit) => {
      const spot = toss(t, { vx: bit.vx * size, vy: bit.vy * size })
      return { kind: 'rect', ...spot, angle: (bit.spin * t) / 1000, size: bit.size * size * (1 - ease.in(u)), color: mixColor(color, '#2b1620', 0.72), alpha: 1 - ease.in(u) }
    })
    const blast = clamp(t / 340)
    const ring = { kind: 'ring', size: lerp(20, 210, ease.out(blast)) * size, thickness: 12 * (1 - blast) * size, color: '#ffe9b0', alpha: 1 - blast }
    const core = { kind: 'circle', size: 96 * (1 - ease.in(clamp(t / 150))) * size, color: '#fffdf2' }

    const strength = params.shake * (1 - u) ** 3
    return {
      shapes: [...smoke, ring, ...bits, ...fire, core, ...sparks],
      camera: { x: strength * Math.sin(t * 0.09 + state.shake), y: strength * Math.cos(t * 0.11 + state.shake) },
      flash: { color: '#fff3d0', alpha: 0.4 * (1 - clamp(t / 80)) },
    }
  },
})
