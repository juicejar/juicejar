// Checks the hints for code editors with a real TypeScript, the same judge that VS Code uses.
// These tests are skipped when it is not there: npm install --no-save typescript@6.0.3
import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from '../scripts/build.mjs'
import { exportName } from '../scripts/bundle.mjs'

const ts = (await import('typescript').catch(() => null))?.default
const needs = { skip: ts ? false : 'needs TypeScript' }
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const folder = mkdtempSync(join(tmpdir(), 'juicejar-hints-')).replaceAll('\\', '/')
test.after(() => rmSync(folder, { recursive: true, force: true }))

// Installs the package the way npm does: only the files that package.json lists.
const installed = `${folder}/node_modules/juicejar`
if (ts) {
  await build(`${folder}/dist`)
  const { files } = JSON.parse(read('package.json'))
  for (const file of files.filter((file) => file.startsWith('dist/'))) cpSync(`${folder}/${file}`, `${installed}/${file}`)
  writeFileSync(`${installed}/package.json`, read('package.json'))
}

// Every line that ends in "// wrong" must be marked by the editor, and no other line.
const code = {
  'canvas-game.ts': `
import { createCanvasJuice, damageNumber, effects, explosion, hitStop, squash } from 'juicejar'

declare const ctx: CanvasRenderingContext2D
declare const workerCtx: OffscreenCanvasRenderingContext2D
declare const withoutHints: any
const hero = { x: 10, y: 20, lives: 3 }
const drawHero = (ctx: CanvasRenderingContext2D) => ctx.fillRect(0, 0, 10, 10)
const juice = createCanvasJuice({ background: '#1b1030', calm: false })

const dt: number = juice.update(16)
juice.draw(ctx, () => juice.sprite(ctx, hero, hero.x, hero.y, (ctx) => drawHero(ctx)))
juice.draw(workerCtx, (ctx) => ctx.fillRect(0, 0, dt, 10))
juice.play(hitStop)
juice.play(explosion, { x: 10, y: 20, size: 1.5, color: '#ff8800' }).stop()
juice.play(squash, { target: hero, amount: 0.4 })
juice.play(damageNumber, { at: hero, text: hero.lives })
juice.play(dt > 10 ? explosion : hitStop, { at: hero })
juice.play({ ...explosion, duration: 2000 }, { size: 2 })
juice.play(withoutHints, { size: 2 })
for (const effect of effects) juice.play(effect, { size: 2 })
export const biggest: number = explosion.params.size.max

juice.play(explosion, { sizee: 2 }) // wrong
juice.play(explosion, { size: 'big' }) // wrong
juice.play(hitStop, { size: 2 }) // wrong
juice.play(dt > 10 ? explosion : hitStop, { sizee: 2 }) // wrong
juice.play('explosion') // wrong
juice.update('16') // wrong
createCanvasJuice({ backgroundd: '#1b1030' }) // wrong
`,
  'three-game.ts': `
import { coinBurst, createThreeJuice, explosion, hitFlash } from 'juicejar/three'

// This is what Three.js looks like for people who did not install its hints
declare const THREE: any, scene: any, camera: any, renderer: any, enemy: any
// and this is the part of its hints that matters here
declare const goblin: { readonly isObject3D: true; position: { x: number; y: number; z: number } }

const juice = createThreeJuice({ THREE, scene, camera, pixelsPerUnit: 60 })
juice.render(() => renderer.render(scene, camera))
juice.play(explosion, { at: enemy.position, size: 2 })
juice.play(explosion, { at: goblin.position })
juice.play(coinBurst, { at: goblin, to: { x: 0, y: 2, z: 0 } })
juice.play(hitFlash, { target: enemy })
juice.play(hitFlash, { target: goblin })
juice.dispose()

createThreeJuice({ scene, camera }) // wrong
juice.play(explosion, { at: goblin.position, sizee: 2 }) // wrong
juice.play(hitFlash, { target: goblin.position }) // wrong
juice.play(explosion, { at: goblin, color: 0xff8800 }) // wrong
juice.draw() // wrong
`,
  'website.ts': `
import { coinBurst, createPageJuice, shake, squash } from 'juicejar/page'

declare const button: HTMLButtonElement
const cart = document.querySelector('#cart') // may be null
const juice = createPageJuice({ shakes: document.querySelector('#content'), calm: false })
juice.play(squash, { target: button, amount: 0.4 })
juice.play(coinBurst, { at: button, to: cart, count: 5 })
juice.play(shake)
button.addEventListener('click', (event) => juice.play(coinBurst, { at: event, to: cart }))
juice.clear()

juice.play(squash, { target: button, amountt: 0.4 }) // wrong
juice.play(squash, { target: '#buy' }) // wrong
juice.update(16) // wrong
juice.draw() // wrong
createPageJuice({ background: '#1b1030' }) // wrong
`,
  'own-effect.ts': read('src/effects/_template.js').replace("'../core.js'", "'juicejar'"),
  'own-effect-game.ts': `
import { createCanvasJuice, defineEffect } from 'juicejar'
import dots from './own-effect.js'

createCanvasJuice().play(dots, { count: 5 })
const ring = (size: number) => ({ kind: 'ring', size }) // many effects build their shapes in a helper
defineEffect({ name: 'rings', duration: 100, frame: (t, { u }) => ({ shapes: [ring(80 * u), ring(50 * u)] }) })

createCanvasJuice().play(dots, { countt: 5 }) // wrong
defineEffect({ name: 'no-frame', duration: 100 }) // wrong
`,
}

let editor
function open() {
  if (editor) return editor
  for (const [name, text] of Object.entries(code)) writeFileSync(`${folder}/${name}`, text)
  const settings = {
    strict: true, noEmit: true, types: [],
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.Preserve, moduleResolution: ts.ModuleResolutionKind.Bundler,
  }
  editor = ts.createLanguageService({
    getCompilationSettings: () => settings,
    getCurrentDirectory: () => folder,
    getDefaultLibFileName: ts.getDefaultLibFilePath,
    getScriptFileNames: () => Object.keys(code).map((name) => `${folder}/${name}`),
    getScriptVersion: () => '1',
    getScriptSnapshot: (file) => (ts.sys.fileExists(file) ? ts.ScriptSnapshot.fromString(ts.sys.readFile(file)) : undefined),
    fileExists: ts.sys.fileExists, readFile: ts.sys.readFile, directoryExists: ts.sys.directoryExists, getDirectories: ts.sys.getDirectories,
  })
  return editor
}

function complaints(file) {
  const found = [...open().getSyntacticDiagnostics(file), ...open().getSemanticDiagnostics(file)]
  return found.map(({ file, start, messageText }) => ({
    line: file.text.slice(0, start).split('\n').length,
    text: ts.flattenDiagnosticMessageText(messageText, ' '),
  }))
}

for (const name of Object.keys(code)) {
  test(`${name}: only the wrong lines are marked`, needs, () => {
    const lines = code[name].split('\n')
    const marked = new Map(complaints(`${folder}/${name}`).map(({ line, text }) => [line, text]))
    for (const [line, text] of marked) assert.match(lines[line - 1], /\/\/ wrong$/, `"${lines[line - 1]}" is right, but the editor says: ${text}`)
    lines.forEach((text, i) => { if (text.endsWith('// wrong')) assert.ok(marked.has(i + 1), `the editor does not notice: ${text}`) })
  })
}

for (const [name, place] of [['juicejar', 'juicejar.js'], ['juicejar-three', 'juicejar-three.js'], ['juicejar-page', 'juicejar-page.js']]) {
  test(`${name}.d.ts: has no mistakes and knows everything in ${place}`, needs, async () => {
    const file = `${installed}/dist/${name}.d.ts`
    const program = open().getProgram()
    const source = program.getSourceFile(file)
    assert.ok(source, `the package has no ${name}.d.ts, or package.json does not lead to it`)
    assert.deepEqual(complaints(file), [])
    const checker = program.getTypeChecker()
    const known = checker.getExportsOfModule(checker.getSymbolAtLocation(source))
      .filter(({ flags }) => flags & ts.SymbolFlags.Value).map((symbol) => symbol.name)
    const real = Object.keys(await import(pathToFileURL(`${installed}/dist/${place}`)))
    assert.deepEqual(known.sort(), real.sort())
  })
}

test('while you type, the editor shows every setting of every effect', needs, async () => {
  const { effects } = await import(pathToFileURL(`${installed}/dist/juicejar.js`))
  const file = `${folder}/typing.ts`
  const names = effects.map((effect) => exportName(effect.name))
  const text = `import { createCanvasJuice, ${names.join(', ')} } from 'juicejar'\nconst juice = createCanvasJuice()\n${names.map((name) => `juice.play(${name}, {  })`).join('\n')}\n`
  code['typing.ts'] = text
  writeFileSync(file, text)
  for (const effect of effects) {
    const line = `juice.play(${exportName(effect.name)}, { `
    const cursor = text.indexOf(line) + line.length
    const shown = open().getCompletionsAtPosition(file, cursor, {}).entries.map((entry) => entry.name)
    assert.deepEqual(shown.sort(), ['at', 'target', 'to', 'x', 'y', ...Object.keys(effect.params)].sort(), effect.name)
    for (const [key, { about }] of Object.entries(effect.params)) {
      const { documentation } = open().getCompletionEntryDetails(file, cursor, key, {}, undefined, {}, undefined)
      assert.ok(documentation.map((part) => part.text).join('').startsWith(about), `${effect.name}: ${key} is not explained`)
    }
  }
})
