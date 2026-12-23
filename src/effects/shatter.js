import { clamp, defineEffect, many, mixColor, toss } from '../core.js'

export default defineEffect({
  name: 'shatter',
  title: 'Shatter',
  about: 'Something breaks into chunks that tumble and bounce.',
  author: 'juicejar',
  demo: 'break',
  duration: 1100,
  params: {
    width: { value: 48, min: 8, max: 200, step: 2, about: 'Width of the thing that breaks, in pixels' },
    height: { value: 48, min: 8, max: 200, step: 2, about: 'Height of the thing that breaks, in pixels' },
    color: { value: '#d9964a', about: 'Color of the thing that breaks' },
    pieces: { value: 4, min: 2, max: 7, step: 1, about: 'Chunks per side, so 4 makes 16' },
    force: { value: 1, min: 0.2, max: 3, step: 0.1, about: 'How hard it bursts' },
    floor: { value: 0, min: 0, max: 400, step: 2, about: 'Pixels down to the ground, 0 for no ground' },
  },
  setup: ({ params, random }) =>
    many(Math.round(params.pieces) ** 2, (i) => {
      const side = Math.round(params.pieces)
      const x = ((i % side) + 0.5) / side - 0.5
      const y = (Math.floor(i / side) + 0.5) / side - 0.5
      return {
        x: x * params.width,
        y: y * params.height,
        vx: (x * 560 + random(-90, 90)) * params.force,
        vy: (y * 320 + random(-420, -160)) * params.force,
        spin: random(-13, 13),
        color: mixColor(params.color, '#2b1620', random(0, 0.35)),
        fade: random(0.55, 0.75),
      }
    }),
  frame(t, { u, params, state }) {
    const side = Math.round(params.pieces)
    const floor = params.floor || Infinity
    return {
      shapes: state.map((piece) => {
        const { x, y, landed } = toss(t, { ...piece, floor })
        const left = 1 - clamp((u - piece.fade) / (0.98 - piece.fade))
        return {
          kind: 'rect',
          x,
          y,
          angle: (piece.spin * t) / 1000 / (1 + landed),
          width: (params.width / side) * left,
          height: (params.height / side) * left,
          color: piece.color,
        }
      }),
    }
  },
})
