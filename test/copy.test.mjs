// Checks what people copy: the whole file, the message for an AI and every example.
// Each example runs exactly as it is written, inside a pretend game.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from '../scripts/build.mjs'

// Only the 3D examples need Three.js, see three.test.mjs.
const THREE = await import('three').catch(() => null)
const FRAMES = 40

delete process.env.GITHUB_REPOSITORY // on GitHub it would win over package.json
const folder = mkdtempSync(join(tmpdir(), 'juicejar-'))
const site = join(folder, 'dist')
test.after(() => rmSync(folder, { recursive: true, force: true }))
writeFileSync(join(folder, 'package.json'), '{ "type": "module" }')
if (THREE) {
  mkdirSync(join(folder, 'node_modules/three'), { recursive: true })
  writeFileSync(join(folder, 'node_modules/three/package.json'), '{ "type": "module", "main": "index.js" }')
  writeFileSync(join(folder, 'node_modules/three/index.js'), `export * from '${import.meta.resolve('three')}'\n`)
}
await build(site)

const load = (file) => import(pathToFileURL(join(site, file)))
const { example, promptForAi, wholeLibrary } = await load('copy.js')
const { effects } = await load('juicejar.js')

const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
const texts = { 'README.md': read(new URL('../README.md', import.meta.url)), 'llms.txt': read(join(site, 'llms.txt')) }
const codeIn = (text) => [...text.matchAll(/```js\n([\s\S]*?)```/g)].map(([, code]) => code)
const pick = (effect) => ({ effect, values: Object.fromEntries(Object.entries(effect.params).map(([key, { value }]) => [key, value])) })

// What every game brings along. This one only writes down what it is asked to do.
function pretendGame(engine, log) {
  const frames = []
  const paper = new Proxy({ canvas: { width: 400, height: 300 }, globalAlpha: 1, getTransform: () => ({ a: 1 }), measureText: () => ({ width: 50 }) }, {
    get: (known, name) => known[name] ?? ((...args) => { log.push([name, ...args]) }),
  })
  const game = {
    performance: { now: () => 0 }, // always the same start, so two runs can be compared
    requestAnimationFrame: (run) => { frames.push(run) },
    document: { createElement: () => ({ getContext: () => paper }) },
    updateGame: (dt) => { log.push(['updateGame', dt]) },
  }
  if (engine === 'canvas') {
    return Object.assign(game, {
      frames,
      ctx: paper,
      enemy: { x: 100, y: 80 },
      scoreX: 380,
      scoreY: 20,
      drawGame: () => { log.push(['picture']) },
      drawEnemy: (ctx) => { ctx.fillRect(-10, -10, 20, 20) },
    })
  }
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const material = new THREE.MeshBasicMaterial()
  const enemy = new THREE.Mesh(new THREE.BoxGeometry(), material)
  const scoreObject = new THREE.Object3D()
  camera.position.z = 10
  scoreObject.position.set(3, 3, 0)
  scene.add(enemy, scoreObject)
  const renderer = {
    setAnimationLoop(loop) {
      const again = (now) => { loop(now); frames.push(again) }
      frames.push(again)
    },
    render() {
      let visible = 0
      scene.traverseVisible(() => { visible++ })
      log.push(['picture', visible, ...camera.position, ...enemy.position, ...enemy.scale, enemy.material === material])
    },
  }
  return Object.assign(game, { frames, THREE, scene, camera, renderer, enemy, scoreObject })
}

let files = 0
async function run(code, engine) {
  const log = []
  const { frames, ...game } = pretendGame(engine, log)
  Object.assign(globalThis, game)
  const file = `example-${files++}.js`
  writeFileSync(join(site, file), code)
  await load(file)
  for (let i = 1; i <= FRAMES; i++) for (const frame of frames.splice(0)) frame(i * 16)
  return log
}

// The loop has to run, the game has to move on, and the effect has to change the picture.
async function works(code, engine, where) {
  assert.ok(code, `${where}: the example is missing`)
  const seen = await run(code, engine).catch((error) => assert.fail(`${where}: ${error}`))
  const plain = await run(code.replace(/^juice\.play\(.*$/gm, ''), engine)
  assert.equal(seen.filter(([what]) => what === 'picture').length, FRAMES, `${where}: the loop must draw every frame`)
  const steps = plain.filter(([what]) => what === 'updateGame').map(([, dt]) => dt)
  assert.ok(steps.length === FRAMES && steps.every((dt) => dt > 0), `${where}: the game must move on`)
  assert.notDeepEqual(seen, plain, `${where}: nobody can see the effect`)
}

test('every copy starts with its version, its license and where it came from', () => {
  const { version } = JSON.parse(read(new URL('../package.json', import.meta.url)))
  const line = `// JuiceJar ${version}, MIT license. https://github.com/juicejar/juicejar\n`
  for (const [engine, file] of Object.entries({ canvas: 'juicejar.js', three: 'juicejar-three.js', website: 'juicejar-page.js', video: 'juicejar.js' })) {
    assert.equal(wholeLibrary(engine).split('\n')[0] + '\n', line, `the button that copies ${file}`)
    assert.equal(wholeLibrary(engine), read(join(site, file)), `the button must copy exactly what is in ${file}`)
    for (const effect of effects) {
      const code = codeIn(promptForAi([pick(effect)], engine))[1]
      assert.equal(code.split('\n')[0] + '\n', line, `Copy for AI, ${effect.name}, ${engine}`)
    }
  }
})

for (const engine of ['canvas', 'three']) {
  const options = { skip: engine === 'three' && !THREE ? 'Three.js is not installed' : false }
  const create = { canvas: 'createCanvasJuice', three: 'createThreeJuice' }[engine]

  for (const [where, text] of Object.entries(texts)) {
    test(`${engine}: the example in ${where} runs exactly as it is written`, options, () =>
      works(codeIn(text).find((code) => code.includes(create)), engine, where))
  }

  test(`${engine}: Copy code runs exactly as it is written`, options, async () => {
    for (const effect of effects) await works(example([pick(effect)], engine), engine, effect.name)
  })

  test(`${engine}: one example can show all effects at once`, options, async () => {
    const code = example(effects.map(pick), engine)
    assert.equal(code.match(new RegExp(create, 'g')).length, 2, 'one import and one juice object, however many effects')
    assert.equal(code.match(/^juice\.play\(/gm).length, effects.length)
    await works(code, engine, 'all effects')
  })

  test(`${engine}: Copy for AI also works in a game that is one HTML file`, options, async () => {
    for (const effect of effects) {
      const message = promptForAi([pick(effect)], engine)
      assert.match(message, /one HTML file.*<script type="module">.*"export"/, 'the AI must know where the code goes')
      const [use, code] = codeIn(message)
      const together = `${code}\n${use.replace(/^import .*\n/, '')}`
      await works(together, engine, effect.name)
      await works(`{\n${together.replace(/^export /gm, '')}\n}`, engine, `${effect.name} without export`)
    }
  })
}
