import { defineEffect } from '../core.js'

export default defineEffect({
  name: 'squash',
  title: 'Squash and stretch',
  about: 'The target squashes flat and wobbles back, like jelly.',
  author: 'juicejar',
  demo: 'jump',
  duration: 480,
  params: {
    amount: { value: 0.35, min: -0.5, max: 0.5, step: 0.05, about: 'How flat it gets. Below 0 it stretches tall instead' },
    wobbles: { value: 2, min: 1, max: 5, step: 1, about: 'How many times it wobbles' },
  },
  frame(t, { u, params }) {
    const squash = params.amount * Math.cos(u * params.wobbles * Math.PI * 2) * (1 - u) ** 2
    return { target: { scaleX: 1 + squash, scaleY: 1 - squash } }
  },
})
