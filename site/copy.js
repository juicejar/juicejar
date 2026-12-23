// Everything the Copy buttons put on the clipboard.
import { banner, bundle, exportName } from './bundle.js'
import sources from './sources.js'

const ENGINES = {
  canvas: { name: 'Canvas 2D', file: 'juicejar.js', create: 'createCanvasJuice', adapter: sources.canvas },
  three: { name: 'Three.js', file: 'juicejar-three.js', create: 'createThreeJuice', adapter: sources.three },
}

export const repoLink = sources.repo ? `https://github.com/${sources.repo}` : null

const copyOf = (engine, effects) => banner(sources) + bundle({ core: sources.core, adapter: ENGINES[engine].adapter, effects })

export const wholeLibrary = (engine) => copyOf(engine, sources.effects)

const usesTarget = (effect) => effect.demo === 'jump' || effect.name === 'hit-flash'

function playLine(effect, values, engine) {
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
export function example(effect, values, engine) {
  const { file, create } = ENGINES[engine]
  const name = exportName(effect.name)
  if (engine === 'three') {
    return `import { ${create}, ${name} } from './${file}'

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
${playLine(effect, values, engine)}`
  }
  const drawing = usesTarget(effect)
    ? `() => {
    drawGame(ctx)
    // draw the target like this, so it can move.
    // 0, 0 is its position
    juice.sprite(ctx, enemy, enemy.x, enemy.y, (ctx) => drawEnemy(ctx))
  }`
    : '() => drawGame(ctx)'
  return `import { ${create}, ${name} } from './${file}'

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
${playLine(effect, values, engine)}`
}

// One message with everything an AI needs, so it works in any chat, even without internet.
export function promptForAi(effect, values, engine) {
  const { name, file } = ENGINES[engine]
  const code = copyOf(engine, { [effect.name]: sources.effects[effect.name] })
  const settings = Object.entries(effect.params).map(([key, { about }]) => `- ${key}: ${about}`).join('\n')
  return `Add the "${effect.title}" effect from JuiceJar to my ${name} game.
JuiceJar is a small free library (MIT license). The full code is below, so there is nothing to install.

1. Save the code at the end as ${file} next to my game's code. Copy it exactly, including the first line, and don't rewrite it. If JuiceJar is already in my game, only add the ${exportName(effect.name)} part to it.
2. If my game is one HTML file, or I may open it with a double-click, the browser won't load a second file. Then put the code at the top of my game's own script instead, and leave out the import from './${file}'. If that script is not a <script type="module">, also leave out every "export". If a name is now used twice, rename the one in my game.
3. Connect it once: create one juice object, call juice.update() every frame and move the game with the time it gives back, and wrap my drawing in ${engine === 'three' ? 'juice.render()' : 'juice.draw()'}. If my game already has a loop, use that one. If JuiceJar is already connected, skip this.
4. Play the effect at the moment it belongs to in my game. If you're not sure which moment, ask me.
5. Don't change how my game plays, only how it feels.

How it is used, with the settings I picked:

\`\`\`js
${example(effect, values, engine)}
\`\`\`

Settings:
${settings}

${file}:

\`\`\`js
${code}\`\`\`
`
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
