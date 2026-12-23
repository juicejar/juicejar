// Copy this file, rename it to your-effect.js and change it. See CONTRIBUTING.md.
import { defineEffect, ease, many } from '../core.js'

export default defineEffect({
  name: 'template', // the same as the file name, small letters and dashes
  title: 'Template',
  about: 'Little dots pop out in a circle.', // one short sentence
  author: 'your-github-name',
  demo: 'hit', // how the website shows it: hit, break, jump or collect
  duration: 500, // milliseconds

  // Everything people can change. Numbers become sliders on the website.
  params: {
    count: { value: 12, min: 3, max: 40, step: 1, about: 'How many dots' },
    size: { value: 120, min: 20, max: 400, step: 10, about: 'How wide it gets, in pixels' },
    color: { value: '#ff5d73', about: 'Color of the dots' },
  },

  // Runs once at the start. Pick your random numbers here, never in frame.
  setup: ({ params, random }) => many(params.count, () => ({ turn: random(Math.PI * 2), size: random(6, 14) })),

  // Runs every frame. t is milliseconds since the start, u goes from 0 to 1.
  // Give back what it looks like right now. Everything must be gone when u reaches 1.
  frame(t, { u, params, state }) {
    const distance = (params.size / 2) * ease.out(u)
    return {
      shapes: state.map((dot) => ({
        kind: 'circle', // circle, ring, rect or text
        x: Math.cos(dot.turn) * distance,
        y: Math.sin(dot.turn) * distance,
        size: dot.size * (1 - u),
        color: params.color,
      })),
      // You can also return camera, flash and target. CONTRIBUTING.md explains them.
    }
  },
})
