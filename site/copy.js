// Everything the Copy buttons put on the clipboard. The MCP server gives AI tools the same texts.
import { banner, bundle, explain, exportName, homeOf } from './bundle.js'
import sources from './sources.js'

const loop = (draw) => `Connect it once: create one juice object, call juice.update() every frame and move the game with the time it gives back, and wrap the drawing in ${draw}. If the game already has a loop, use that one. If JuiceJar is already connected, skip this.`

const ENGINES = {
  canvas: { name: 'Canvas 2D game', kind: 'game', file: 'juicejar.js', create: 'createCanvasJuice', adapter: sources.canvas, connect: loop('juice.draw()') },
  three: { name: 'Three.js game', kind: 'game', file: 'juicejar-three.js', create: 'createThreeJuice', adapter: sources.three, connect: loop('juice.render()') },
  website: {
    name: 'website', kind: 'website', file: 'juicejar-page.js', create: 'createPageJuice', adapter: sources.page,
    connect: 'Create one juice object for the whole website. It runs and draws by itself, so add no loop and no canvas. at, to and target can be anything on the page. A link or a span only moves with display: inline-block. When the screen shakes, only <main> moves. If the page has no <main>, say what should move: createPageJuice({ shakes: element }). Don\'t pick a part with a menu that stays in place.',
  },
}

export const projects = Object.keys(ENGINES)

export const repoLink = sources.repo ? `https://github.com/${sources.repo}` : null

const copyOf = (engine, effects) => banner(sources) + bundle({ core: sources.core, adapter: ENGINES[engine].adapter, effects })

export const wholeLibrary = (engine) => copyOf(engine, sources.effects)

const usesTarget = (effect) => effect.demo === 'jump' || effect.name === 'hit-flash'

function playLine({ effect, values }, engine) {
  const changed = Object.entries(values).filter(([key, value]) => value !== effect.params[key]?.value)
  const { hit, target, score } = {
    canvas: { hit: 'x: enemy.x, y: enemy.y', target: 'enemy', score: '{ x: scoreX, y: scoreY }' },
    three: { hit: 'at: enemy.position', target: 'enemy', score: 'scoreObject' },
    website: { hit: 'at: button', target: 'button', score: 'cart' },
  }[engine]
  const place = usesTarget(effect) ? `target: ${target}` : hit
  const parts = [place, ...changed.map(([key, value]) => `${key}: ${typeof value === 'string' ? `'${value.replace(/['\\]/g, '\\$&')}'` : value}`)]
  if (effect.demo === 'collect') parts.splice(1, 0, `to: ${score}`)
  return `juice.play(${exportName(effect.name)}, { ${parts.join(', ')} })`
}

// The short example under the stage. It runs as it is: people only bring their own parts, like ctx, drawGame or button.
// picks is a list of { effect, values }.
export function example(picks, engine) {
  const { file, create } = ENGINES[engine]
  const names = picks.map(({ effect }) => exportName(effect.name)).join(', ')
  const plays = picks.map((pick) => playLine(pick, engine)).join('\n')
  if (engine === 'website') {
    return `import { ${create}, ${names} } from './${file}'

const juice = ${create}()

// when it happens
button.addEventListener('click', () => {
  ${plays.replaceAll('\n', '\n  ')}
})`
  }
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
  const { name, kind, file, connect } = ENGINES[engine]
  const effects = picks.map(({ effect }) => effect)
  const titles = effects.map(({ title }) => `"${title}"`).join(', ')
  const parts = effects.map((effect) => exportName(effect.name)).join(', ')
  const settings = effects.map((effect) => `${exportName(effect.name)}:\n${Object.entries(effect.params).map(([key, setting]) => `- ${key}: ${explain(setting)}`).join('\n')}`).join('\n\n')
  const get = withCode
    ? `Save the code at the end as ${file} next to the ${kind}'s code. Copy it exactly, including the first line, and don't rewrite it. If JuiceJar is already in the ${kind}, only add what is new: ${parts}.`
    : `Download ${homeOf(sources.repo)}${file} and save it next to the ${kind}'s code. Don't rewrite it. If the ${kind} already has this file, replace it.`
  const code = withCode ? `

${file}:

\`\`\`js
${copyOf(engine, Object.fromEntries(effects.map((effect) => [effect.name, sources.effects[effect.name]])))}\`\`\`
` : ''
  return `Add ${effects.length === 1 ? `the ${titles} effect` : `these effects`} from JuiceJar to the ${name}${effects.length === 1 ? '' : `: ${titles}`}.
JuiceJar is a small free library (MIT license). ${withCode ? 'The full code is below, so there is nothing to install.' : 'It is one file, so there is nothing to install.'}

1. ${get}
2. If the ${kind} is one HTML file, or people may open it with a double-click, the browser won't load a second file. Then put the code at the top of the ${kind}'s own script instead, and leave out the import from './${file}'. If that script is not a <script type="module">, also leave out every "export". If a name is now used twice, rename the one in the ${kind}.
3. ${connect}
4. Play each effect at the moment it belongs to in the ${kind}. If you're not sure which moment, ask.
5. Don't change how the ${kind} works, only how it feels.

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
