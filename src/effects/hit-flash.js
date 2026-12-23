import { clamp, defineEffect, ease, radians } from '../core.js'

export default defineEffect({
  name: 'hit-flash',
  title: 'Hit flash',
  about: 'The target lights up and gets knocked back for a moment.',
  author: 'juicejar',
  demo: 'hit',
  clock: 'real',
  duration: 280,
  params: {
    color: { value: '#ffffff', about: 'Color of the flash' },
    push: { value: 12, min: 0, max: 40, step: 1, about: 'How far the target is knocked back, in pixels' },
    angle: { value: 0, min: 0, max: 360, step: 5, wrap: true, about: 'Direction of the hit in degrees: 0 is right, 90 is down' },
  },
  frame(t, { u, params }) {
    const push = params.push * (u < 0.15 ? u / 0.15 : 1 - ease.inOut((u - 0.15) / 0.85))
    const angle = radians(params.angle)
    return {
      target: {
        x: Math.cos(angle) * push,
        y: Math.sin(angle) * push,
        tint: params.color,
        tintAlpha: clamp((0.75 - u) / 0.35),
      },
    }
  },
})
