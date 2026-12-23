import { clamp, defineEffect, ease } from '../core.js'

export default defineEffect({
  name: 'hit-stop',
  title: 'Hit stop',
  about: 'The game freezes for a blink, so the hit feels heavy.',
  author: 'juicejar',
  demo: 'hit',
  clock: 'real',
  duration: 300,
  params: {
    freeze: { value: 90, min: 20, max: 200, step: 5, about: 'How long the game freezes, in milliseconds' },
    zoom: { value: 0.05, min: 0, max: 0.15, step: 0.01, about: 'How far the camera pushes in' },
  },
  // 0 stops the game, 1 is normal speed. After the freeze it speeds up again.
  time: (t, { params }) => (t < params.freeze ? 0 : clamp(0.3 + (t - params.freeze) / 140)),
  frame: (t, { u, params }) => ({ camera: { zoom: params.zoom * (1 - ease.out(u)) } }),
})
