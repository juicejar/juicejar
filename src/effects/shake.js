import { defineEffect, many } from '../core.js'

export default defineEffect({
  name: 'shake',
  title: 'Screen shake',
  about: 'The whole screen rattles. Good for big hits and heavy landings.',
  author: 'juicejar',
  demo: 'hit',
  clock: 'real',
  duration: 420,
  params: {
    strength: { value: 14, min: 0, max: 40, step: 1, about: 'How far the screen moves, in pixels' },
    speed: { value: 14, min: 5, max: 30, step: 1, about: 'Shakes per second' },
  },
  setup: ({ random }) => many(6, () => random(Math.PI * 2)),
  frame(t, { u, params, state: start }) {
    const turn = (t / 1000) * params.speed * Math.PI * 2
    const wave = (i) => Math.sin(turn + start[i]) * 0.65 + Math.sin(turn * 1.7 + start[i + 1]) * 0.35
    const strength = params.strength * (1 - u) ** 2
    return { camera: { x: strength * wave(0), y: strength * wave(2), angle: strength * 0.0016 * wave(4) } }
  },
})
