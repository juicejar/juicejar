// Builds everything into dist/: the website and the three library files. Plain Node, nothing to install.
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { banner, bundle } from './bundle.mjs'
import { guideForAi } from './guide.mjs'
import { hintsForEditors } from './types.mjs'

const root = new URL('../', import.meta.url)
const read = (path) => readFile(new URL(path, root), 'utf8')

// These come first on the website. New effects follow in alphabetical order.
const FIRST = ['explosion', 'shatter', 'sparks', 'hit-stop', 'shake', 'shockwave', 'damage-number', 'coin-burst', 'hit-flash', 'squash']

async function readEffects() {
  const files = await readdir(new URL('src/effects/', root))
  const names = files.filter((file) => file.endsWith('.js') && !file.startsWith('_')).map((file) => file.replace('.js', ''))
  const place = (name) => (FIRST.includes(name) ? FIRST.indexOf(name) : FIRST.length)
  names.sort((a, b) => place(a) - place(b) || a.localeCompare(b))
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await read(`src/effects/${name}.js`)])))
}

// On GitHub this is filled in automatically. Anywhere else it comes from package.json.
function findRepo(info) {
  const fromPackage = info.repository.url.match(/github\.com\/([^/]+\/[^/.]+)/)?.[1]
  const repo = process.env.GITHUB_REPOSITORY || fromPackage
  return repo || null
}

export async function build(out) {
  const info = JSON.parse(await read('package.json'))
  const sources = {
    version: info.version,
    repo: findRepo(info),
    core: await read('src/core.js'),
    canvas: await read('src/canvas.js'),
    three: await read('src/three.js'),
    page: `${await read('src/canvas.js')}\n${await read('src/page.js')}`, // a page draws with the canvas part
    saveVideo: await read('site/examples/save-video.js'),
    template: await read('src/effects/_template.js'),
    effects: await readEffects(),
  }
  const library = (adapter) => banner(sources) + bundle({ core: sources.core, adapter: sources[adapter], effects: sources.effects })

  await rm(out, { recursive: true, force: true })
  await mkdir(out, { recursive: true })
  await cp(fileURLToPath(new URL('site/', root)), out, { recursive: true })
  const save = (name, text) => writeFile(join(out, name), text)
  await save('juicejar.js', library('canvas'))
  await save('juicejar-three.js', library('three'))
  await save('juicejar-page.js', library('page'))
  await save('sources.js', `export default ${JSON.stringify(sources, null, 1)}\n`)
  await save('bundle.js', await read('scripts/bundle.mjs'))
  const { effects } = await import(`${pathToFileURL(join(out, 'juicejar.js'))}?${Date.now()}`)
  await save('juicejar.d.ts', banner(sources) + hintsForEditors({ adapter: 'canvas', effects }))
  await save('juicejar-three.d.ts', banner(sources) + hintsForEditors({ adapter: 'three', effects }))
  await save('juicejar-page.d.ts', banner(sources) + hintsForEditors({ adapter: 'page', effects }))
  await save('llms.txt', guideForAi({ effects, repo: sources.repo }))
  return { effects: effects.length, repo: sources.repo }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const made = await build(fileURLToPath(new URL('dist', root)))
  console.log(`Built dist/ with ${made.effects} effects${made.repo ? ` for ${made.repo}` : ''}.`)
}
