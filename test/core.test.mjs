import test from 'node:test'
import assert from 'node:assert/strict'
import { clamp, createJuice, createRandom, defineEffect, ease, lerp, many, mixColor, radians, toss } from '../src/core.js'

const near = (actual, expected, slack = 0.001) =>
  assert.ok(Math.abs(actual - expected) <= slack, `expected about ${expected}, got ${actual}`)

const effect = (extra = {}) =>
  defineEffect({ name: 'test', title: 'Test', about: 'A test.', author: 'me', demo: 'hit', duration: 100, frame: () => ({}), ...extra })

const quiet = { seed: 1, calm: false }

test('small helpers', () => {
  assert.equal(clamp(5, 0, 1), 1)
  assert.equal(clamp(-5, 0, 1), 0)
  assert.equal(lerp(10, 20, 0.5), 15)
  near(radians(180), Math.PI)
  for (const name of ['in', 'out', 'inOut', 'back']) {
    near(ease[name](0), 0)
    near(ease[name](1), 1)
  }
  assert.ok(ease.back(0.7) > 1, 'back goes past the end before it settles')
  assert.deepEqual(many(3, (i) => i * 2), [0, 2, 4])
  assert.deepEqual(many(2.6, (i) => i), [0, 1, 2], 'a slider can hand over half numbers')
})

test('mixColor blends hex colors, long or short', () => {
  assert.equal(mixColor('#000000', '#ffffff', 0.5), '#808080')
  assert.equal(mixColor('#f00', '#00f', 0), '#ff0000')
  assert.equal(mixColor('#f00', '#00f', 1), '#0000ff')
  assert.equal(mixColor('#000', '#fff', 9), '#ffffff')
})

test('toss follows gravity and bounces on the floor', () => {
  const free = toss(1000, { vx: 100, vy: 0, gravity: 1000 })
  near(free.x, 100)
  near(free.y, 500)
  assert.equal(free.landed, 0)
  for (let t = 0; t <= 4000; t += 16) {
    const p = toss(t, { vx: 50, vy: -400, gravity: 1400, floor: 30 })
    assert.ok(p.y <= 30.001, `went through the floor at ${t} ms`)
  }
  const resting = toss(4000, { vx: 50, vy: -400, gravity: 1400, floor: 30 })
  near(resting.y, 30)
  assert.ok(resting.landed > 0)
})

test('the same seed gives the same random numbers', () => {
  const a = createRandom(7)
  const b = createRandom(7)
  const list = many(20, () => a())
  assert.deepEqual(list, many(20, () => b()))
  assert.ok(list.every((n) => n >= 0 && n < 1))
  const r = createRandom(3)
  assert.ok(many(200, () => r(5, 6)).every((n) => n >= 5 && n < 6))
  assert.ok(many(200, () => r(4)).every((n) => n >= 0 && n < 4))
})

test('defineEffect says what is missing', () => {
  assert.throws(() => defineEffect({ title: 'No name', duration: 1, frame() {} }), /name/)
  assert.throws(() => defineEffect({ name: 'x', duration: 1 }), /frame/)
  assert.throws(() => defineEffect({ name: 'x', frame() {} }), /duration/)
})

test('update returns normal time when nothing slows the game', () => {
  const juice = createJuice(quiet)
  near(juice.update(16), 16)
  juice.play(effect())
  near(juice.update(16), 16)
})

test('an effect can freeze time, and a freeze that ends mid-frame gives the rest back', () => {
  const freeze = effect({ clock: 'real', duration: 40, time: () => 0 })
  const juice = createJuice(quiet)
  juice.play(freeze)
  near(juice.update(16), 0)
  near(juice.update(16), 0)
  near(juice.update(16), 8, 4)
  near(juice.update(16), 16)
})

test('game-clock effects wait during a freeze, real-clock effects do not', () => {
  const seen = { game: 0, real: 0 }
  const juice = createJuice(quiet)
  juice.play(effect({ clock: 'real', duration: 1000, time: () => 0 }))
  juice.play(effect({ duration: 1000, frame: (t) => { seen.game = t; return {} } }))
  juice.play(effect({ clock: 'real', duration: 1000, frame: (t) => { seen.real = t; return {} } }))
  juice.update(50)
  near(seen.game, 0)
  near(seen.real, 50)
})

test('effects end by themselves and leave nothing behind', () => {
  const juice = createJuice(quiet)
  const run = juice.play(effect({ frame: () => ({ camera: { x: 5 }, flash: { color: '#fff', alpha: 1 }, shapes: [{ kind: 'circle', size: 4 }] }) }))
  juice.update(16)
  assert.equal(run.done, false)
  assert.equal(juice.camera.x, 5)
  assert.equal(juice.shapes.length, 1)
  for (let i = 0; i < 10; i++) juice.update(16)
  assert.equal(run.done, true)
  assert.equal(juice.playing, 0)
  assert.deepEqual(juice.camera, { x: 0, y: 0, angle: 0, zoom: 1 })
  assert.equal(juice.flash.alpha, 0)
  assert.equal(juice.shapes.length, 0)
})

test('stop and clear end effects early', () => {
  const juice = createJuice(quiet)
  const run = juice.play(effect({ duration: 9999, frame: () => ({ camera: { x: 5 } }) }))
  juice.play(effect({ duration: 9999 }))
  juice.update(16)
  run.stop()
  juice.update(16)
  assert.equal(juice.camera.x, 0)
  assert.equal(juice.playing, 1)
  juice.clear()
  assert.equal(juice.playing, 0)
})

test('shapes remember where the effect was played', () => {
  const juice = createJuice(quiet)
  juice.play(effect({ frame: () => ({ shapes: [{ kind: 'rect', x: 3, y: 4, size: 2 }] }) }), { x: 100, y: 50 })
  juice.update(16)
  assert.deepEqual(juice.shapes[0].at, { x: 100, y: 50 })
  assert.equal(juice.shapes[0].x, 3)
})

test('a place can also be given as one point, and is not dragged along when it moves', () => {
  const enemy = { x: 70, y: 80 }
  const juice = createJuice(quiet)
  juice.play(effect({ frame: () => ({ shapes: [{ kind: 'rect', size: 2 }] }) }), { at: enemy })
  enemy.x = 0
  juice.update(16)
  assert.deepEqual(juice.shapes[0].at, { x: 70, y: 80 })
})

test('two effects on one target add up', () => {
  const enemy = {}
  const juice = createJuice(quiet)
  const push = effect({ frame: () => ({ target: { x: 4, scaleX: 2, tint: '#ffffff', tintAlpha: 0.5 } }) })
  juice.play(push, { target: enemy })
  juice.play(push, { target: enemy })
  juice.update(16)
  const look = juice.look(enemy)
  assert.equal(look.x, 8)
  assert.equal(look.scaleX, 4)
  assert.equal(look.tintAlpha, 0.5)
  assert.deepEqual(juice.look({}), { x: 0, y: 0, angle: 0, scaleX: 1, scaleY: 1, tint: '#ffffff', tintAlpha: 0 })
})

test('an effect is told how far along it is, from 0 to 1', () => {
  let got
  const juice = createJuice(quiet)
  juice.play(effect({ duration: 200, frame: (t, { u }) => { got = [t, u]; return {} } }))
  juice.update(50)
  assert.deepEqual(got, [50, 0.25])
})

test('settings are filled in, kept in range, and passed to the effect', () => {
  let got
  const adjustable = effect({
    params: { size: { value: 1, min: 0.5, max: 3 }, color: { value: '#ff0000' }, text: { value: 'hi' } },
    frame: (t, { params }) => { got = params; return {} },
  })
  const juice = createJuice(quiet)
  juice.play(adjustable)
  juice.update(1)
  assert.deepEqual(got, { size: 1, color: '#ff0000', text: 'hi' })
  juice.clear()
  juice.play(adjustable, { size: 99, color: '#00ff00', text: 12 })
  juice.update(1)
  assert.deepEqual(got, { size: 3, color: '#00ff00', text: '12' })
})

test('angles go round instead of stopping at the end', () => {
  const got = []
  const aimed = effect({
    params: { angle: { value: 0, min: 0, max: 360, wrap: true } },
    setup: ({ params }) => { got.push(params.angle) },
  })
  const juice = createJuice(quiet)
  for (const angle of [-90, 540, 360, 45]) juice.play(aimed, { angle })
  assert.deepEqual(got, [270, 180, 0, 45])
})

test('a wrong color or a broken number falls back instead of crashing the game', (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  let got
  const adjustable = effect({
    params: { size: { value: 1, min: 0.5, max: 3 }, color: { value: '#ff0000' } },
    frame: (_, { params }) => { got = params; return {} },
  })
  const juice = createJuice(quiet)
  juice.play(adjustable, { color: 'red', size: NaN })
  juice.update(1)
  assert.deepEqual(got, { size: 1, color: '#ff0000' })
  const said = () => warn.mock.calls.map((call) => call.arguments[0]).join('\n')
  assert.match(said(), /color.*#ff0000/)
  assert.match(said(), /size.*number/)
  const calls = warn.mock.callCount()
  juice.play(adjustable, { color: 'red' })
  assert.equal(warn.mock.callCount(), calls, 'the same warning is only shown once')
})

test('a misspelled setting is pointed out by name', (t) => {
  const warn = t.mock.method(console, 'warn', () => {})
  createJuice(quiet).play(effect({ params: { size: { value: 1, min: 0, max: 2 } } }), { x: 1, y: 2, sizee: 2 })
  assert.match(warn.mock.calls[0].arguments[0], /sizee.*size/)
})

test('play explains itself when it is called with no effect', () => {
  assert.throws(() => createJuice(quiet).play(undefined, { x: 1 }), /needs an effect/)
})

test('a tab that was hidden for minutes does not make the game jump', () => {
  const juice = createJuice(quiet)
  assert.ok(juice.update(180000) <= 100)
  assert.equal(juice.update(NaN), 0)
  assert.equal(juice.update(-50), 0)
})

test('spamming an effect stays within limits', () => {
  const juice = createJuice(quiet)
  const big = effect({ duration: 500, frame: () => ({ camera: { x: 20, y: 20, angle: 0.1, zoom: 0.2 }, shapes: many(50, () => ({ kind: 'rect', size: 2 })) }) })
  for (let i = 0; i < 200; i++) juice.play(big)
  juice.update(16)
  assert.ok(Math.hypot(juice.camera.x, juice.camera.y) <= 48.001)
  assert.ok(juice.camera.angle <= 0.12)
  assert.ok(juice.camera.zoom <= 1.35)
  assert.ok(juice.shapes.length <= 600)
  assert.ok(juice.playing <= 100, 'the oldest effects make room')
})

test('calm mode turns down shaking and flashing', () => {
  const loud = effect({ frame: () => ({ camera: { x: 40, zoom: 0.2 }, flash: { color: '#fff', alpha: 1 } }) })
  const juice = createJuice({ seed: 1, calm: true })
  juice.play(loud)
  juice.update(16)
  assert.ok(Math.abs(juice.camera.x) <= 10)
  assert.ok(juice.camera.zoom <= 1.05)
  assert.ok(juice.flash.alpha <= 0.3)
})

test('never more than three full-screen flashes in one second', () => {
  const juice = createJuice(quiet)
  const blink = effect({ duration: 50, frame: () => ({ flash: { color: '#fff', alpha: 1 } }) })
  let flashes = 0
  let lit = false
  for (let ms = 0; ms < 1000; ms += 10) {
    if (ms % 100 === 0) juice.play(blink)
    juice.update(10)
    const now = juice.flash.alpha > 0.1
    if (now && !lit) flashes++
    lit = now
  }
  assert.equal(flashes, 3)
})

test('the same seed plays the same way twice', () => {
  const scatter = effect({
    setup: ({ random }) => many(5, () => random(-10, 10)),
    frame: (t, { state }) => ({ shapes: state.map((x) => ({ kind: 'rect', x: x * t, size: 1 })) }),
  })
  const run = () => {
    const juice = createJuice({ seed: 42, calm: false })
    juice.play(scatter)
    juice.play(scatter)
    juice.update(16)
    return juice.shapes.map((s) => s.x)
  }
  const first = run()
  assert.deepEqual(first, run())
  assert.notDeepEqual(first.slice(0, 5), first.slice(5), 'two plays in a row do not look identical')
})
