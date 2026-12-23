import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { bundle, exportName } from '../scripts/bundle.mjs'
import { build } from '../scripts/build.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const effectNames = readdirSync(new URL('../src/effects/', import.meta.url)).filter((f) => !f.startsWith('_')).map((f) => f.replace('.js', ''))

const folder = mkdtempSync(join(tmpdir(), 'juicejar-'))
test.after(() => rmSync(folder, { recursive: true, force: true }))
let step = 0
async function load(code) {
  const file = join(folder, `bundle-${step++}.mjs`)
  writeFileSync(file, code)
  return import(pathToFileURL(file))
}

test('effect names turn into names you can write in code', () => {
  assert.equal(exportName('hit-stop'), 'hitStop')
  assert.equal(exportName('explosion'), 'explosion')
})

test('one file holds the engine and just the effects you picked', async () => {
  const code = bundle({
    core: read('src/core.js'),
    adapter: read('src/canvas.js'),
    effects: { 'hit-stop': read('src/effects/hit-stop.js'), explosion: read('src/effects/explosion.js') },
  })
  assert.doesNotMatch(code, /^\s*import\s/m)
  const lib = await load(code)
  assert.equal(typeof lib.createCanvasJuice, 'function')
  assert.equal(lib.hitStop.name, 'hit-stop')
  assert.equal(lib.explosion.name, 'explosion')
  assert.equal(lib.shatter, undefined)
  const juice = lib.createCanvasJuice({ seed: 1, calm: false })
  juice.play(lib.hitStop)
  assert.equal(juice.update(16), 0)
})

test('two effects may use the same helper names inside', async () => {
  const twin = (name) => `import { defineEffect } from '../core.js'\n\nconst SIZE = '${name}'\n\nexport default defineEffect({ name: '${name}', duration: 100, frame: () => ({ shapes: [{ kind: 'text', text: SIZE }] }) })\n`
  const lib = await load(bundle({ core: read('src/core.js'), adapter: read('src/canvas.js'), effects: { one: twin('one'), two: twin('two') } }))
  assert.equal(lib.one.frame().shapes[0].text, 'one')
  assert.equal(lib.two.frame().shapes[0].text, 'two')
})

test('the website, the README and npm say in the same words what JuiceJar is', () => {
  const [, headline, line] = read('site/index.html').match(/<h1>(.+)<\/h1>\s*<p>(.+)<\/p>/)
  const words = `${headline}. ${line}`
  assert.equal(JSON.parse(read('package.json')).description, words)
  assert.ok(read('README.md').split(/\r?\n/).includes(words), `the README does not say: ${words}`)
})

test('the build makes a website and all library files', async () => {
  const out = join(folder, 'dist')
  await build(out)
  for (const file of ['index.html', 'juicejar.js', 'juicejar-three.js', 'juicejar-page.js', 'llms.txt']) assert.ok(existsSync(join(out, file)), `${file} is missing`)
  const canvas = await import(pathToFileURL(join(out, 'juicejar.js')))
  const three = await import(pathToFileURL(join(out, 'juicejar-three.js')))
  const page = await import(pathToFileURL(join(out, 'juicejar-page.js')))
  assert.equal(typeof canvas.createCanvasJuice, 'function')
  assert.equal(typeof three.createThreeJuice, 'function')
  assert.equal(typeof page.createPageJuice, 'function')
  for (const name of effectNames) {
    assert.equal(canvas[exportName(name)]?.name, name)
    assert.equal(three[exportName(name)]?.name, name)
    assert.equal(page[exportName(name)]?.name, name)
  }
  const guide = readFileSync(join(out, 'llms.txt'), 'utf8')
  for (const name of effectNames) assert.match(guide, new RegExp(`\\b${exportName(name)}\\b`), `llms.txt does not mention ${name}`)
})
