// Checks every file in src/effects. Add a file there and it is tested automatically.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { createJuice } from '../src/core.js'

const folder = new URL('../src/effects/', import.meta.url)
const files = readdirSync(folder).filter((file) => file.endsWith('.js'))

const DEMOS = ['hit', 'break', 'jump', 'collect']
const KINDS = ['circle', 'rect', 'ring', 'text']
const HEX = /^#[0-9a-f]{6}$/i
const NOT_ALLOWED = /\b(document|window|globalThis|self|fetch|XMLHttpRequest|WebSocket|eval|Function|localStorage|sessionStorage|indexedDB|navigator|process|require|setTimeout|setInterval|requestAnimationFrame|Date|performance|constructor|Math\.random)\b|import\s*\(/

// This catches mistakes and the trick below. It cannot find every trick, so a person still reads every file.
const forbiddenWord = (source) => source.replace(/\/\/.*$/gm, '').match(NOT_ALLOWED)?.[0]

test('a file that reaches for the whole page without naming it is stopped', () => {
  assert.equal(forbiddenWord("const page = [].map.constructor('return this')()"), 'constructor')
})

test('version 1 has its ten effects', () => {
  const first = ['shake', 'hit-stop', 'hit-flash', 'squash', 'damage-number', 'explosion', 'shatter', 'shockwave', 'sparks', 'coin-burst']
  const names = files.map((file) => file.replace('.js', ''))
  for (const name of first) assert.ok(names.includes(name), `${name} is missing`)
})

for (const file of files) {
  const name = file.replace(/^_|\.js$/g, '')
  const source = readFileSync(new URL(file, folder), 'utf8')

  test(`${file}: only works out numbers`, () => {
    const code = source.replace(/\/\/.*$/gm, '')
    const imports = [...code.matchAll(/^\s*import\b.*$/gm)].map((match) => match[0].trim())
    assert.equal(imports.length, 1, 'use one import line')
    assert.match(imports[0], /^import \{[^}]+\} from '\.\.\/core\.js'$/, "import only from '../core.js'")
    const bad = forbiddenWord(source)
    assert.equal(bad, undefined, `an effect may not use ${bad}`)
    assert.ok(source.split('\n').length <= 120, 'keep it under 120 lines')
  })

  test(`${file}: is described properly`, async () => {
    const { default: effect } = await import(new URL(file, folder))
    assert.equal(effect.name, name, 'the name must match the file name')
    assert.match(effect.name, /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/, 'use small letters and dashes')
    assert.ok(effect.title?.length > 1 && effect.title.length <= 24, 'title: 2 to 24 letters')
    assert.ok(effect.about?.length > 9 && effect.about.length <= 90, 'about: one short sentence')
    assert.ok(effect.author, 'author: your GitHub name')
    assert.ok(DEMOS.includes(effect.demo), `demo must be one of ${DEMOS.join(', ')}`)
    assert.ok(effect.duration >= 50 && effect.duration <= 3000, 'duration: 50 to 3000 ms')
    assert.ok(['game', 'real'].includes(effect.clock))
    for (const [key, setting] of Object.entries(effect.params)) {
      assert.ok(setting.about, `${key} needs an about text`)
      if (typeof setting.value !== 'number') continue
      const { value, min, max, step } = setting
      assert.ok(min <= value && value <= max && step > 0, `${key} needs min, max and step around its value`)
      if (key === 'angle') assert.equal(setting.wrap, true, 'an angle needs wrap: true, so -90 works too')
    }
  })

  test(`${file}: looks right from start to end`, async () => {
    const { default: effect } = await import(new URL(file, folder))
    const settings = (pick) => Object.fromEntries(
      Object.entries(effect.params).filter(([, p]) => typeof p.value === 'number').map(([key, p]) => [key, pick(p)]),
    )
    const versions = { normal: {}, smallest: settings((p) => p.min), biggest: settings((p) => p.max) }

    for (const [version, options] of Object.entries(versions)) {
      for (const to of [undefined, { x: 200, y: -150 }]) {
        const juice = createJuice({ seed: 5, calm: false, maxShapes: Infinity })
        const target = {}
        let flashes = 0
        let lit = false
        juice.play(effect, { x: 0, y: 0, target, to, ...options })
        let last
        let didSomething = false
        for (let guard = 0; juice.playing && guard < 2000; guard++) {
          const moved = juice.update(8)
          const where = `${version}, step ${guard}`
          if (juice.playing) last = { camera: juice.camera, look: juice.look(target), shapes: juice.shapes, flash: juice.flash }
          for (const [part, values] of Object.entries({ camera: juice.camera, look: juice.look(target) })) {
            for (const [key, value] of Object.entries(values)) {
              if (key !== 'tint') assert.ok(Number.isFinite(value), `${where}: ${part}.${key} is ${value}`)
            }
          }
          assert.ok(juice.look(target).scaleX > 0 && juice.look(target).scaleY > 0, `${where}: never turn a target inside out`)
          assert.ok(juice.shapes.length <= 150, `${where}: ${juice.shapes.length} shapes, keep it under 150`)
          for (const shape of juice.shapes) checkShape(shape, where)
          if (juice.flash.alpha > 0.1 && !lit) flashes++
          lit = juice.flash.alpha > 0.1
          const { camera, flash, shapes } = juice
          const still = camera.x === 0 && camera.y === 0 && camera.zoom === 1 && flash.alpha === 0 && shapes.length === 0
          const look = juice.look(target)
          const plain = look.x === 0 && look.y === 0 && look.angle === 0 && look.scaleX === 1 && look.scaleY === 1 && look.tintAlpha === 0
          if (moved < 7.99 || !still || !plain) didSomething = true
        }
        assert.ok(flashes <= 1, `${version}: flash the screen once at most`)
        if (version !== 'smallest') assert.ok(didSomething, `${version}: nothing happened`)
        assertSettled(last, version)
      }
    }
  })
}

function checkShape(shape, where) {
  assert.ok(KINDS.includes(shape.kind), `${where}: unknown shape ${shape.kind}`)
  for (const key of ['x', 'y', 'size', 'width', 'height', 'angle', 'thickness', 'alpha']) {
    if (shape[key] !== undefined) assert.ok(Number.isFinite(shape[key]), `${where}: ${shape.kind}.${key} is ${shape[key]}`)
  }
  for (const key of ['size', 'width', 'height', 'thickness']) assert.ok((shape[key] ?? 0) >= 0, `${where}: ${key} is below 0`)
  assert.ok((shape.alpha ?? 1) >= 0 && (shape.alpha ?? 1) <= 1, `${where}: alpha is ${shape.alpha}`)
  assert.match(shape.color, HEX, `${where}: use a color like #ff8800`)
}

// The last moment must be almost back to normal, or the end looks like a glitch.
function assertSettled({ camera, look, shapes, flash }, version) {
  assert.ok(Math.hypot(camera.x, camera.y) < 1.5, `${version}: the camera is still moving at the end`)
  assert.ok(Math.abs(camera.zoom - 1) < 0.01, `${version}: the zoom has not settled`)
  assert.ok(Math.abs(look.scaleX - 1) < 0.04 && Math.abs(look.scaleY - 1) < 0.04, `${version}: the target is still squashed`)
  assert.ok(Math.hypot(look.x, look.y) < 1.5, `${version}: the target has not returned`)
  assert.ok(look.tintAlpha < 0.15, `${version}: the target is still tinted`)
  assert.ok(flash.alpha < 0.05, `${version}: the flash is still visible`)
  const visible = shapes.filter((s) => (s.alpha ?? 1) > 0.12 && Math.max(s.size ?? 0, Math.min(s.width ?? 0, s.height ?? 0)) > 1.5 && s.thickness !== 0)
  assert.equal(visible.length, 0, `${version}: ${visible.length} shapes vanish suddenly, fade or shrink them first`)
}
