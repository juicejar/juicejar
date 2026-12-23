import { clamp, defineEffect, ease, mixColor } from '../core.js'

export default defineEffect({
  name: 'damage-number',
  title: 'Damage number',
  about: 'A number pops out and floats away. Good for damage and points.',
  author: 'juicejar',
  demo: 'hit',
  clock: 'real',
  duration: 800,
  params: {
    text: { value: '24', about: 'What it says' },
    color: { value: '#ffd23f', about: 'Color of the text' },
    size: { value: 34, min: 12, max: 90, step: 1, about: 'Height of the text, in pixels' },
    rise: { value: 60, min: 0, max: 160, step: 5, about: 'How far it floats up, in pixels' },
  },
  setup: ({ random }) => ({ drift: random(-16, 16), tilt: random(-0.14, 0.14) }),
  frame(t, { u, params, state }) {
    const pop = u < 0.22 ? ease.back(u / 0.22) : 1
    return {
      shapes: [{
        kind: 'text',
        text: params.text,
        x: state.drift * u,
        y: -params.rise * ease.out(u),
        angle: state.tilt,
        size: params.size * Math.max(0, pop),
        color: params.color,
        outline: mixColor(params.color, '#1b0a22', 0.88),
        alpha: 1 - clamp((u - 0.65) / 0.35),
      }],
    }
  },
})
