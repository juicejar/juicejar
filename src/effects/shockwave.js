import { clamp, defineEffect, ease, many } from '../core.js'

export default defineEffect({
  name: 'shockwave',
  title: 'Shockwave',
  about: 'A ring of force rushes outwards and kicks up dust.',
  author: 'juicejar',
  demo: 'break',
  duration: 480,
  params: {
    size: { value: 220, min: 40, max: 600, step: 10, about: 'How wide it gets, in pixels' },
    thickness: { value: 16, min: 2, max: 40, step: 1, about: 'How thick the ring starts, in pixels' },
    color: { value: '#ffffff', about: 'Color of the ring' },
    zoom: { value: 0.05, min: 0, max: 0.15, step: 0.01, about: 'How far the camera pushes in' },
  },
  setup: ({ random }) => many(16, (i) => ({ angle: ((i + random(0.6)) / 16) * Math.PI * 2, far: random(0.8, 1.12), size: random(5, 11) })),
  frame(t, { u, params, state }) {
    const ring = (wait, scale) => {
      const v = clamp((u - wait) / (1 - wait))
      return { kind: 'ring', size: params.size * scale * ease.out(v), thickness: params.thickness * scale * (1 - v), color: params.color, alpha: v ? 1 - ease.in(v) : 0 }
    }
    const dust = state.map((speck) => {
      const distance = (params.size / 2) * speck.far * ease.out(u)
      return { kind: 'circle', x: Math.cos(speck.angle) * distance, y: Math.sin(speck.angle) * distance, size: speck.size * (1 - u), color: params.color }
    })
    return { shapes: [ring(0, 1), ring(0.18, 0.7), ...dust], camera: { zoom: params.zoom * (1 - ease.out(u)) } }
  },
})
