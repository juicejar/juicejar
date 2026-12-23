// Everything the Copy buttons put on the clipboard. The MCP server gives AI tools the same texts.
import { banner, bundle, explain, exportName, homeOf } from './bundle.js'
import sources from './sources.js'

const ENGINES = {
  canvas: { name: 'Canvas 2D', file: 'juicejar.js', create: 'createCanvasJuice', adapter: sources.canvas },
  three: { name: 'Three.js', file: 'juicejar-three.js', create: 'createThreeJuice', adapter: sources.three },
}

export const projects = Object.keys(ENGINES)

export const repoLink = sources.repo ? `https://github.com/${sources.repo}` : null

const copyOf = (engine, effects) => banner(sources) + bundle({ core: sources.core, adapter: ENGINES[engine].adapter, effects })

export const wholeLibrary = (engine) => copyOf(engine, sources.effects)

const usesTarget = (effect) => effect.demo === 'jump' || effect.name === 'hit-flash'

function playLine({ effect, values }, engine) {
  const changed = Object.entries(values).filter(([key, value]) => value !== effect.params[key]?.value)
  const three = engine === 'three'
  const place = usesTarget(effect)
    ? 'target: enemy'
    : three ? 'at: enemy.position' : 'x: enemy.x, y: enemy.y'
  const parts = [place, ...changed.map(([key, value]) => `${key}: ${typeof value === 'string' ? `'${value.replace(/['\\]/g, '\\$&')}'` : value}`)]
  if (effect.demo === 'collect') parts.splice(1, 0, three ? 'to: scoreObject' : 'to: { x: scoreX, y: scoreY }')
  return `juice.play(${exportName(effect.name)}, { ${parts.join(', ')} })`
}

// The short example under the stage. It runs as it is: the game only brings its own parts, like ctx and drawGame.
// picks is a list of { effect, values }.
export function example(picks, engine) {
  const { file, create } = ENGINES[engine]
  const names = picks.map(({ effect }) => exportName(effect.name)).join(', ')
  const plays = picks.map((pick) => playLine(pick, engine)).join('\n')
  if (engine === 'three') {
    return `import { ${create}, ${names} } from './${file}'

const juice = ${create}({ THREE, scene, camera })

// your game loop. If you already have one,
// put the two juice lines in it
let last = performance.now()
function loop(now) {
  const dt = juice.update(now - last) / 1000 // seconds
  last = now
  updateGame(dt)
  juice.render(() => renderer.render(scene, camera))
}
renderer.setAnimationLoop(loop)

// when it happens
${plays}`
  }
  const drawing = picks.some(({ effect }) => usesTarget(effect))
    ? `() => {
    drawGame(ctx)
    // draw the target like this, so it can move.
    // 0, 0 is its position
    juice.sprite(ctx, enemy, enemy.x, enemy.y, (ctx) => drawEnemy(ctx))
  }`
    : '() => drawGame(ctx)'
  return `import { ${create}, ${names} } from './${file}'

const juice = ${create}()

// your game loop. If you already have one,
// put the two juice lines in it
let last = performance.now()
function loop(now) {
  const dt = juice.update(now - last) // milliseconds
  last = now
  updateGame(dt)
  juice.draw(ctx, ${drawing})
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

// when it happens
${plays}`
}

// One message with everything an AI needs. With the code in it, it works in any chat, even without internet.
// Without the code it is short, for an AI that can download the file.
export function promptForAi(picks, engine, { withCode = true } = {}) {
  const { name, file } = ENGINES[engine]
  const effects = picks.map(({ effect }) => effect)
  const titles = effects.map(({ title }) => `"${title}"`).join(', ')
  const parts = effects.map((effect) => exportName(effect.name)).join(', ')
  const settings = effects.map((effect) => `${exportName(effect.name)}:\n${Object.entries(effect.params).map(([key, setting]) => `- ${key}: ${explain(setting)}`).join('\n')}`).join('\n\n')
  const get = withCode
    ? `Save the code at the end as ${file} next to the game's code. Copy it exactly, including the first line, and don't rewrite it. If JuiceJar is already in the game, only add what is new: ${parts}.`
    : `Download ${homeOf(sources.repo)}${file} and save it next to the game's code. Don't rewrite it. If the game already has this file, replace it.`
  const code = withCode ? `

${file}:

\`\`\`js
${copyOf(engine, Object.fromEntries(effects.map((effect) => [effect.name, sources.effects[effect.name]])))}\`\`\`
` : ''
  return `Add ${effects.length === 1 ? `the ${titles} effect` : `these effects`} from JuiceJar to the ${name} game${effects.length === 1 ? '' : `: ${titles}`}.
JuiceJar is a small free library (MIT license). ${withCode ? 'The full code is below, so there is nothing to install.' : 'It is one file, so there is nothing to install.'}

1. ${get}
2. If the game is one HTML file, or people may open it with a double-click, the browser won't load a second file. Then put the code at the top of the game's own script instead, and leave out the import from './${file}'. If that script is not a <script type="module">, also leave out every "export". If a name is now used twice, rename the one in the game.
3. Connect it once: create one juice object, call juice.update() every frame and move the game with the time it gives back, and wrap the drawing in ${engine === 'three' ? 'juice.render()' : 'juice.draw()'}. If the game already has a loop, use that one. If JuiceJar is already connected, skip this.
4. Play each effect at the moment it belongs to in the game. If you're not sure which moment, ask.
5. Don't change how the game plays, only how it feels.

How it is used:

\`\`\`js
${example(picks, engine)}
\`\`\`

Settings of ${settings}${code}`
}

// For people who want to make a new effect with their AI.
export function starterPrompt() {
  return `Help me make a new effect for JuiceJar, a free library of effects for browser games.
An effect is one small JavaScript file. It never draws anything itself: it only answers "what does this look like after t milliseconds?" with plain numbers.

Rules:
- Import only from '../core.js'. You can use: clamp, lerp, ease (in, out, inOut, back), many, mixColor, radians, toss, defineEffect.
- Never use document, window, fetch, timers, Math.random or Date. Use the random function you get in setup.
- frame() can return: shapes (kind circle, ring, rect or text), camera { x, y, angle, zoom }, flash { color, alpha } and target { x, y, angle, scaleX, scaleY, tint, tintAlpha }.
- Use at most 150 shapes, and colors like #ff8800.
- When u reaches 1 everything must be faded, shrunk or back to normal, so nothing disappears suddenly.
- Name the file like the effect, for example ice-burst.js with name: 'ice-burst'. Keep it under 120 lines.

This is the starter file with explanations:

\`\`\`js
${sources.template}\`\`\`

This is a finished effect as an example:

\`\`\`js
${sources.effects.shockwave}\`\`\`

My idea for the effect: `
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
