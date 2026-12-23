// Checks effects on a normal website, with a small pretend page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from '../scripts/build.mjs'
import { defineEffect } from '../src/core.js'
import { createPageJuice } from '../src/page.js'

const WIDTH = 800
const HEIGHT = 600

// Just enough of a page to see what is done to it. A page has its own styles, so nobody may write into them.
function thing(left, top, width, height) {
  const animations = new Set()
  return {
    style: Object.freeze({}),
    getBoundingClientRect: () => ({ left, top, width, height }),
    animate(steps, { composite }) {
      assert.equal(composite, 'add', 'the page may already move this thing, so add to that')
      const animation = { steps, paused: false, pause() { this.paused = true }, cancel() { animations.delete(this) }, effect: { setKeyframes(steps) { animation.steps = steps } } }
      animations.add(animation)
      return animation
    },
    get moves() {
      return [...animations].map(({ steps, paused }) => {
        assert.ok(paused, 'JuiceJar decides how far it is, not the browser')
        return Object.fromEntries(Object.entries(steps).map(([name, [value]]) => [name, value]))
      })
    },
  }
}

function openPage(t, { main = thing(0, 0, WIDTH, HEIGHT) } = {}) {
  const frames = new Map()
  const body = main.parentElement = thing(0, 0, WIDTH, HEIGHT)
  const page = { main, body, layers: new Set(), drawn: [], frames, warnings: [], button: thing(100, 200, 80, 40), cart: thing(700, 10, 40, 20) }
  const paper = new Proxy({ globalAlpha: 1, getTransform: () => ({ a: 1 }), measureText: () => ({ width: 50 }) }, {
    get: (known, name) => known[name] ?? ((...args) => { page.drawn.push([name, ...args]) }),
  })
  const createElement = () => {
    const layer = { style: {}, clientWidth: WIDTH, clientHeight: HEIGHT, setAttribute() {}, getContext: () => paper, remove() { page.layers.delete(layer) } }
    paper.canvas = layer
    return layer
  }
  let time = 0
  let ids = 0
  const world = {
    document: { createElement, querySelector: (name) => (name === 'main' ? page.main : null), documentElement: { append: (layer) => page.layers.add(layer) } },
    innerWidth: WIDTH,
    innerHeight: HEIGHT,
    devicePixelRatio: 1,
    performance: { now: () => time },
    getComputedStyle: () => ({ borderTopLeftRadius: '50%' }),
    requestAnimationFrame: (run) => { frames.set(++ids, run); return ids },
    cancelAnimationFrame: (id) => { frames.delete(id) },
  }
  const before = Object.fromEntries(Object.keys(world).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))
  for (const [name, value] of Object.entries(world)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  t.mock.method(console, 'warn', (text) => { page.warnings.push(text) })
  t.after(() => {
    for (const [name, own] of Object.entries(before)) own ? Object.defineProperty(globalThis, name, own) : delete globalThis[name]
  })
  // One picture of the browser, 16 milliseconds later.
  page.next = () => {
    time += 16
    const runs = [...frames.values()]
    frames.clear()
    for (const run of runs) run(time)
  }
  page.untilQuiet = () => {
    let pictures = 0
    for (; frames.size; pictures++) {
      assert.ok(pictures < 1000, 'it never ends')
      page.next()
    }
    return pictures
  }
  return page
}

const effect = (frame, more) => defineEffect({ name: 'test', duration: 100, frame, ...more })
const quiet = { seed: 1, calm: false }
const isLikeBefore = ({ button, main, body, layers, frames }) => {
  assert.deepEqual(button.moves, [], 'the button is still moved')
  assert.deepEqual(body.moves, [], 'the body still hides what is too wide')
  assert.deepEqual(main?.moves ?? [], [], '<main> is still moved')
  assert.equal(layers.size, 0, 'the layer is still there')
  assert.equal(frames.size, 0, 'it still runs')
}

test('a button moves without a loop of your own, and is like before at the end', (t) => {
  const page = openPage(t)
  const juice = createPageJuice(quiet)
  isLikeBefore(page)
  juice.play(effect((time) => ({ target: { x: 3, angle: 0.5, scaleX: 1 + time / 100, scaleY: 0.5 } })), { target: page.button })
  page.next()
  assert.deepEqual(page.button.moves, [{ translate: '3px 0px', rotate: '0.5rad', scale: '1.16 0.5', overflowAnchor: 'none' }])
  assert.equal(page.layers.size, 1)
  page.next()
  assert.equal(page.button.moves[0].scale, '1.32 0.5')
  assert.ok(page.untilQuiet() < 10)
  isLikeBefore(page)
})

test('the browser does not scroll the page because something moves', (t) => {
  const page = openPage(t)
  const juice = createPageJuice(quiet)
  juice.play(effect(() => ({ target: { x: 3 }, camera: { x: 5 } })), { target: page.button })
  for (let i = 0; i < 2; i++) {
    page.next()
    assert.deepEqual([page.button, page.main].map(({ moves }) => moves[0].overflowAnchor), ['none', 'none'], 'Firefox scrolls to keep things in place')
  }
})

test('at, to and target can be things on the page', (t) => {
  const page = openPage(t)
  const juice = createPageJuice(quiet)
  const seen = []
  const fly = effect((time, { to }) => { seen.push(to); return { shapes: [{ kind: 'circle', size: 4, color: '#ff0000' }] } })
  const placeOf = (settings) => { juice.play(fly, settings); page.next(); const { x, y } = juice.shapes[0].at; juice.clear(); return [x, y] }
  assert.deepEqual(placeOf({ at: page.button, to: page.cart }), [140, 220])
  assert.deepEqual(seen[0], { x: 720 - 140, y: 20 - 220 })
  assert.deepEqual(placeOf({ target: page.button }), [140, 220], 'a target is a place too')
  assert.deepEqual(placeOf({ x: 5, y: 6 }), [5, 6])
  assert.deepEqual(placeOf({ at: { x: 7, y: 8 }, target: page.button }), [7, 8], 'like the place of a click')
  assert.deepEqual(placeOf({ at: null, to: null, target: null }), [0, 0], 'something that is not on the page must not break the page')
})

test('clear() in the middle puts everything back at once, and effects still work afterwards', (t) => {
  const page = openPage(t)
  const juice = createPageJuice(quiet)
  const all = effect(() => ({ target: { x: 3 }, camera: { x: 5 } }))
  juice.clear()
  for (let round = 0; round < 2; round++) {
    juice.play(all, { target: page.button })
    page.next()
    assert.deepEqual([page.button.moves.length, page.main.moves.length, page.layers.size], [1, 1, 1])
    juice.clear()
    isLikeBefore(page)
  }
})

test('what stops first is put back first', (t) => {
  const page = openPage(t)
  const juice = createPageJuice(quiet)
  juice.play(effect(() => ({ target: { x: 3 }, camera: { x: 5 } })), { target: page.button })
  juice.play(effect(() => ({ target: { x: 3 } }), { duration: 400 }), { target: page.cart })
  for (let i = 0; i < 8; i++) page.next()
  assert.deepEqual([page.button, page.main, page.body, page.cart].map(({ moves }) => moves.length), [0, 0, 0, 1])
  page.untilQuiet()
  assert.equal(page.cart.moves.length, 0)
})

// Where a point of the window ends up after a thing is moved.
function follow([x, y], thing) {
  const { left, top, width, height } = thing.getBoundingClientRect()
  const [{ translate, rotate, scale }] = thing.moves
  const [moveX, moveY] = translate.split(' ').map(parseFloat)
  const [wide, high] = scale.split(' ').map(Number)
  const [cos, sin] = [Math.cos(parseFloat(rotate)), Math.sin(parseFloat(rotate))]
  const middle = [left + width / 2, top + height / 2]
  const [fromX, fromY] = [(x - middle[0]) * wide, (y - middle[1]) * high]
  return [middle[0] + moveX + fromX * cos - fromY * sin, middle[1] + moveY + fromX * sin + fromY * cos]
}

test('a long page shakes around the middle of the window', (t) => {
  const page = openPage(t, { main: thing(0, -1000, WIDTH, 5000) })
  const juice = createPageJuice(quiet)
  juice.play(effect(() => ({ camera: { x: 5, y: -3, angle: 0.1, zoom: 0.2 } })))
  for (let i = 0; i < 3; i++) {
    page.next()
    const [x, y] = follow([WIDTH / 2, HEIGHT / 2], page.main)
    assert.ok(Math.abs(x - 405) < 1e-6 && Math.abs(y - 297) < 1e-6, `the middle went to ${x}, ${y}`)
  }
  page.untilQuiet()
  isLikeBefore(page)
})

test('no scroll bar pops up while the page moves sideways', (t) => {
  const page = openPage(t)
  createPageJuice(quiet).play(effect(() => ({ camera: { x: 5 } })))
  page.next()
  page.next()
  assert.deepEqual(page.body.moves, [{ overflowX: 'clip' }])
  page.untilQuiet()
  isLikeBefore(page)
})

test('only what should shake is moved', (t) => {
  const page = openPage(t)
  const shaking = effect(() => ({ camera: { x: 5 } }))
  createPageJuice(quiet).play(effect(() => ({ shapes: [{ kind: 'circle', size: 4 }] })))
  page.next()
  assert.deepEqual(page.main.moves, [], 'nothing shakes, so leave <main> alone')
  page.untilQuiet()
  createPageJuice({ ...quiet, shakes: page.cart }).play(shaking)
  page.next()
  assert.deepEqual([page.main.moves.length, page.cart.moves.length], [0, 1])
  page.untilQuiet()
  page.main = null
  const juice = createPageJuice(quiet)
  juice.play(shaking)
  page.untilQuiet()
  juice.play(shaking)
  page.untilQuiet()
  assert.equal(page.warnings.length, 1, 'say it once')
  assert.match(page.warnings[0], /no <main>.*shakes/)
})

test('a colored button is painted in its own shape', (t) => {
  const page = openPage(t)
  createPageJuice(quiet).play(effect(() => ({ target: { tint: '#ff0000', tintAlpha: 0.5 } })), { target: page.button })
  page.next()
  assert.deepEqual(page.drawn.find(([name]) => name === 'roundRect'), ['roundRect', 100, 200, 80, 40, 40])
})

test('it can be made where there is no page yet, for example on a server', () => {
  assert.equal(typeof globalThis.document, 'undefined')
  createPageJuice().clear()
})

// What people copy with the answer "Website".
delete process.env.GITHUB_REPOSITORY // on GitHub it would win over package.json
const folder = mkdtempSync(join(tmpdir(), 'juicejar-page-'))
const site = join(folder, 'dist')
test.after(() => rmSync(folder, { recursive: true, force: true }))
writeFileSync(join(folder, 'package.json'), '{ "type": "module" }')
await build(site)
const load = (file) => import(pathToFileURL(join(site, file)))
const { example, promptForAi, wholeLibrary } = await load('copy.js')
const { effects } = await load('juicejar-page.js')
const codeIn = (text) => [...text.matchAll(/```js\n([\s\S]*?)```/g)].map(([, code]) => code)
const pick = (effect) => ({ effect, values: Object.fromEntries(Object.entries(effect.params).map(([key, { value }]) => [key, value])) })
let files = 0

// Runs the code as it is, clicks the button, and looks whether anything happens.
async function works(code, page, where) {
  assert.ok(code, `${where}: the example is missing`)
  const file = `example-${files++}.js`
  writeFileSync(join(site, file), code)
  const clicks = []
  page.button.addEventListener = (name, run) => { if (name === 'click') clicks.push(run) }
  Object.assign(globalThis, { button: page.button, cart: page.cart })
  await load(file)
  for (const click of clicks) click()
  assert.ok(clicks.length && page.untilQuiet() > 1, `${where}: a click does nothing`)
  isLikeBefore(page)
}

test('the button for the whole file copies juicejar-page.js', () => {
  assert.equal(wholeLibrary('website'), readFileSync(join(site, 'juicejar-page.js'), 'utf8'))
})

test('website: Copy code and Copy for AI run exactly as they are written', async (t) => {
  const page = openPage(t)
  for (const effect of effects) {
    await works(example([pick(effect)], 'website'), page, `Copy code, ${effect.name}`)
    const message = promptForAi([pick(effect)], 'website')
    assert.doesNotMatch(message.split('```')[0], /\bgame|juice\.(update|draw|render)/, 'a website is not a game and has no loop')
    const [use, code] = codeIn(message)
    await works(`${code}\n${use.replace(/^import .*\n/, '')}`, page, `Copy for AI, ${effect.name}`)
  }
  await works(example(effects.map(pick), 'website'), page, 'all effects at once')
})

test('website: the examples in the README and in llms.txt run exactly as they are written', async (t) => {
  const page = openPage(t)
  for (const [where, file] of [['README.md', new URL('../README.md', import.meta.url)], ['llms.txt', join(site, 'llms.txt')]]) {
    const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
    await works(codeIn(text).find((code) => code.includes('createPageJuice')), page, where)
  }
})
