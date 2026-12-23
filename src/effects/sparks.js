import { clamp, defineEffect, ease, many, mixColor, radians } from '../core.js'

export default defineEffect({
  name: 'sparks',
  title: 'Sparks',
  about: 'Hot streaks fly off the point of contact, like metal on metal.',
  author: 'juicejar',
  demo: 'hit',
  clock: 'real',
  duration: 560,
  params: {
    count: { value: 20, min: 4, max: 60, step: 1, about: 'How many sparks' },
    angle: { value: 235, min: 0, max: 360, step: 5, wrap: true, about: 'Direction they fly in degrees: 0 is right, 270 is up' },
    spread: { value: 130, min: 10, max: 360, step: 5, about: 'How wide the spray is, in degrees' },
    reach: { value: 130, min: 30, max: 300, step: 5, about: 'How far they fly, in pixels' },
    color: { value: '#ffb52e', about: 'Color they cool down to' },
  },
  setup: ({ params, random }) =>
    many(params.count, () => ({
      angle: radians(params.angle + random(-0.5, 0.5) * params.spread),
      far: params.reach * random(0.3, 1),
      life: random(220, 540),
    })),
  frame(t, { params, state }) {
    const flare = 1 - ease.out(clamp(t / 130))
    const star = [0.4, 0.4 + Math.PI / 2].map((angle) => ({ kind: 'rect', angle, width: params.reach * 0.8 * flare, height: 7 * flare, color: '#fffbe8' }))
    const streaks = state.map((spark) => {
      const v = clamp(t / spark.life)
      const distance = spark.far * ease.out(v)
      const fall = 60 * v * v
      return {
        kind: 'rect',
        x: Math.cos(spark.angle) * distance,
        y: Math.sin(spark.angle) * distance + fall,
        angle: Math.atan2(Math.sin(spark.angle) * spark.far * (1 - v) + fall, Math.cos(spark.angle) * spark.far * (1 - v)),
        width: spark.far * 0.42 * (1 - v) ** 2,
        height: 4 * (1 - v),
        color: mixColor('#fffbe8', params.color, v * 1.6),
      }
    })
    return { shapes: [...streaks, ...star, { kind: 'circle', size: params.reach * 0.3 * flare, color: '#fffbe8' }] }
  },
})
