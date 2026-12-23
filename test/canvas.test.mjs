import test from 'node:test'
import assert from 'node:assert/strict'
import { createCanvasJuice } from '../src/canvas.js'
import { defineEffect } from '../src/core.js'

// Just enough of a 2D context to see what was asked of it.
class FakeContext {
  constructor(width = 400, height = 300, scale = 1) {
    this.canvas = { width: width * scale, height: height * scale }
    this.scaleNow = scale
    this.calls = []
    this.depth = 0
    this.fillStyle = '#000000'
    this.globalAlpha = 1
    for (const name of ['translate', 'rotate', 'scale', 'beginPath', 'fill', 'stroke', 'fillText', 'strokeText', 'clearRect', 'drawImage', 'setTransform']) {
      this[name] = (...args) => this.calls.push([name, ...args])
    }
  }
  getTransform() { return { a: this.scaleNow } }
  save() { this.depth++; this.calls.push(['save']) }
  restore() { this.depth--; this.calls.push(['restore']) }
  fillRect(...args) { this.calls.push(['fillRect', ...args, this.fillStyle, this.globalAlpha]) }
  ellipse(x, y, rx, ry, ...rest) {
    if (rx < 0 || ry < 0) throw new RangeError('negative radius')
    this.calls.push(['ellipse', x, y, rx, ry, ...rest])
  }
  named(name) { return this.calls.filter((call) => call[0] === name) }
}

const effect = (frame) => defineEffect({ name: 'test', duration: 100, frame })
const quiet = { seed: 1, calm: false }

test('draw runs the game drawing once and leaves the context as it was', () => {
  const ctx = new FakeContext()
  const juice = createCanvasJuice(quiet)
  let drawn = 0
  juice.draw(ctx, (given) => { drawn++; assert.equal(given, ctx) })
  assert.equal(drawn, 1)
  assert.equal(ctx.depth, 0)
})

test('an error inside the game drawing does not leave the context shaken', () => {
  const ctx = new FakeContext()
  const juice = createCanvasJuice(quiet)
  assert.throws(() => juice.draw(ctx, () => { throw new Error('game bug') }), /game bug/)
  assert.equal(ctx.depth, 0)
})

test('the camera moves around the middle of the screen, also on sharp phone screens', () => {
  const ctx = new FakeContext(400, 300, 3)
  const juice = createCanvasJuice(quiet)
  juice.play(effect(() => ({ camera: { x: 7, y: -3 } })))
  juice.update(16)
  juice.draw(ctx, () => {})
  assert.deepEqual(ctx.named('translate')[0], ['translate', 207, 147])
})

test('shapes are drawn where the effect was played', () => {
  const ctx = new FakeContext()
  const juice = createCanvasJuice(quiet)
  juice.play(effect(() => ({
    shapes: [
      { kind: 'circle', x: 5, y: 6, size: 10, color: '#ff0000', alpha: 0.5 },
      { kind: 'rect', width: 8, height: 4, angle: 1, color: '#00ff00' },
      { kind: 'ring', size: 40, thickness: 3, color: '#0000ff' },
      { kind: 'text', text: '+10', size: 20, color: '#ffffff', outline: '#000000' },
      { kind: 'circle', size: -4, color: '#ff0000' },
    ],
  })), { x: 100, y: 50 })
  juice.update(16)
  juice.draw(ctx, () => {})
  const moves = ctx.named('translate').map((call) => call.slice(1))
  assert.ok(moves.some(([x, y]) => x === 105 && y === 56))
  assert.deepEqual(ctx.named('ellipse')[0].slice(1, 5), [0, 0, 5, 5])
  assert.deepEqual(ctx.named('fillRect')[0].slice(1, 6), [-4, -2, 8, 4, '#00ff00'])
  assert.equal(ctx.named('stroke').length, 1)
  assert.equal(ctx.named('fillText')[0][1], '+10')
  assert.equal(ctx.named('strokeText').length, 1)
  assert.equal(ctx.depth, 0)
})

test('the background is painted first, the flash last', () => {
  const ctx = new FakeContext()
  const juice = createCanvasJuice({ ...quiet, background: '#123456' })
  juice.play(effect(() => ({ flash: { color: '#ffeeaa', alpha: 0.5 } })))
  juice.update(16)
  juice.draw(ctx, () => ctx.fillRect(1, 1, 1, 1))
  const rects = ctx.named('fillRect')
  assert.deepEqual(rects[0], ['fillRect', 0, 0, 400, 300, '#123456', 1])
  assert.deepEqual(rects.at(-1), ['fillRect', 0, 0, 400, 300, '#ffeeaa', 0.5])
})

test('sprite draws a target moved and squashed', () => {
  const ctx = new FakeContext()
  const hero = {}
  const juice = createCanvasJuice(quiet)
  juice.play(effect(() => ({ target: { x: 3, scaleX: 1.5, scaleY: 0.5 } })), { target: hero })
  juice.update(16)
  let drawnWith
  juice.sprite(ctx, hero, 40, 60, (given) => { drawnWith = given })
  assert.equal(drawnWith, ctx)
  assert.deepEqual(ctx.named('translate')[0], ['translate', 43, 60])
  assert.deepEqual(ctx.named('scale')[0], ['scale', 1.5, 0.5])
  assert.equal(ctx.depth, 0)
})

test('a tinted sprite is colored on its own sheet, so the background keeps its color', (t) => {
  const sheets = []
  globalThis.OffscreenCanvas = class {
    constructor(width, height) { this.width = width; this.height = height; this.ctx = new FakeContext(width, height); this.ctx.canvas = this; sheets.push(this) }
    getContext() { return this.ctx }
  }
  t.after(() => { delete globalThis.OffscreenCanvas })
  const ctx = new FakeContext()
  const enemy = {}
  const juice = createCanvasJuice(quiet)
  juice.play(effect(() => ({ target: { tint: '#ffffff', tintAlpha: 1 } })), { target: enemy })
  juice.update(16)
  let drawnWith
  juice.sprite(ctx, enemy, 40, 60, (given) => { drawnWith = given })
  assert.equal(drawnWith, sheets[0].ctx, 'the game must draw with the context it is given')
  assert.equal(ctx.named('drawImage').length, 1)
  assert.equal(ctx.named('fillRect').length, 0)
  juice.sprite(ctx, enemy, 40, 60, () => {})
  assert.equal(sheets.length, 1, 'the sheet is reused')
})
