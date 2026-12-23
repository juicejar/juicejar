// Writes llms.txt: everything an AI needs to add JuiceJar to someone's game.
import { exportName } from './bundle.mjs'

// One setting in one sentence. The hints for code editors say the same.
export const explain = ({ value, min, max, about }) =>
  `${about}. Default ${JSON.stringify(value)}${min === undefined ? '' : `, from ${min} to ${max}`}.`

const setting = ([key, param]) => `  - ${key}: ${explain(param)}`

export function guideForAi({ effects, repo }) {
  const [owner, name] = repo?.split('/') ?? []
  const home = repo ? `https://${owner.toLowerCase()}.github.io/${name}/` : './'
  return `# JuiceJar

Free effects that make browser games feel good. MIT license, no dependencies, one file.

- Canvas 2D games: ${home}juicejar.js
- Three.js games: ${home}juicejar-three.js (WebGLRenderer, Three.js r160 or newer)

Download the file into the game's folder, then import from it. Do not rewrite the library.

If the game is one HTML file, or people may open it with a double-click, the browser will not load a second file. Then put the whole code at the top of the game's own script instead, and leave out the import. If that script is not a \`<script type="module">\`, also leave out every \`export\`. If a name is now used twice, rename the one in the game.

## Canvas 2D

\`\`\`js
import { createCanvasJuice, explosion, hitStop } from './juicejar.js'

const juice = createCanvasJuice({ background: '#1b1030' }) // background is painted behind the shaking screen

// If the game already has a loop, put the two juice lines in that one
let last = performance.now()
function loop(now) {
  const dt = juice.update(now - last) // milliseconds in, milliseconds out. It is 0 while an effect freezes the game
  last = now
  updateGame(dt) // always move the game with this dt
  juice.draw(ctx, () => drawGame(ctx)) // wrap all drawing
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

juice.play(explosion, { x: enemy.x, y: enemy.y, size: 1.5 })
\`\`\`

Effects with a target (hitFlash, squash) also need that target drawn like this. Inside the function, 0,0 is the target's position, and you must draw with the context you are given:

\`\`\`js
juice.draw(ctx, () => {
  drawGame(ctx)
  juice.sprite(ctx, hero, hero.x, hero.y, (ctx) => drawHero(ctx))
})

juice.play(squash, { target: hero })
\`\`\`

## Three.js

\`\`\`js
import * as THREE from 'three'
import { createThreeJuice, explosion, hitFlash } from './juicejar-three.js'

const juice = createThreeJuice({ THREE, scene, camera, pixelsPerUnit: 60 }) // 60 effect pixels = 1 world unit

// If the game already has a loop, put the two juice lines in that one
let last = performance.now()
function loop(now) {
  const dt = juice.update(now - last) / 1000 // seconds for your game. It is 0 while an effect freezes the game
  last = now
  updateGame(dt)
  juice.render(() => renderer.render(scene, camera)) // wrap the render call
}
renderer.setAnimationLoop(loop)

juice.play(explosion, { at: enemy.position })
juice.play(hitFlash, { target: enemy }) // target is an Object3D, no extra drawing needed
\`\`\`

## Good to know

- x and y are pixels in your game. y points down. Angles are in degrees: 0 is right, 90 is down.
- Colors must look like #ff8800.
- Put hitStop and shake on big hits only. If every hit shakes the screen, nothing feels big.
- People who ask their device for less motion get a calm version. You can also set juice.calm = true.

## Effects

${effects.map((effect) => `### ${exportName(effect.name)}\n\n${effect.about}\n\n${Object.entries(effect.params).map(setting).join('\n')}`).join('\n\n')}
`
}
