# JuiceJar

Free effects for games, websites and videos. See each one before you pick it. Then copy it or hand it to your AI.

![The same small game, first plain and then with JuiceJar effects switched on](docs/preview.gif)

**[Play with all the effects](https://juicejar.github.io/juicejar/)** and change them until they feel right.

- Works with Canvas 2D and Three.js games, on websites and in videos
- One file, no dependencies, 9 to 11 KB zipped
- Looks the same at 30 and 144 frames per second
- Has a calm version for people who asked their device for less motion

## Use it with an AI

Open the [website](https://juicejar.github.io/juicejar/), pick an effect and press **Copy for AI**. Paste it into Claude, Cursor or any other AI and say when it should happen, like "when an enemy dies".

## Use it by hand

Save [juicejar.js](https://juicejar.github.io/juicejar/juicejar.js) in your game's folder.

```js
import { createCanvasJuice, explosion, hitStop } from './juicejar.js'

const juice = createCanvasJuice({ background: '#1b1030' })

// your game loop. If you already have one, put the two juice lines in it
let last = performance.now()
function loop(now) {
  const dt = juice.update(now - last) // milliseconds, 0 while an effect freezes the game
  last = now
  updateGame(dt)
  juice.draw(ctx, () => drawGame(ctx))
  requestAnimationFrame(loop)
}
requestAnimationFrame(loop)

// when an enemy dies
juice.play(hitStop)
juice.play(explosion, { x: enemy.x, y: enemy.y })
```

`ctx`, `enemy`, `updateGame` and `drawGame` stand for parts of your own game.

If you open your game with a double-click, the browser won't load a second file. Then paste the code at the top of your own script instead, and leave out the `import` line. The script must be a `<script type="module">`.

<details>
<summary>Three.js</summary>

Save [juicejar-three.js](https://juicejar.github.io/juicejar/juicejar-three.js) in your game's folder. It needs `WebGLRenderer` and Three.js r160 or newer.

```js
import * as THREE from 'three'
import { createThreeJuice, explosion, hitFlash } from './juicejar-three.js'

const juice = createThreeJuice({ THREE, scene, camera })

let last = performance.now()
function loop(now) {
  const dt = juice.update(now - last) / 1000 // seconds
  last = now
  updateGame(dt)
  juice.render(() => renderer.render(scene, camera))
}
renderer.setAnimationLoop(loop)

juice.play(explosion, { at: enemy.position })
juice.play(hitFlash, { target: enemy })
```

</details>

<details>
<summary>Websites</summary>

Save [juicejar-page.js](https://juicejar.github.io/juicejar/juicejar-page.js) next to your page. You need no loop and no canvas. See it [in a small shop](https://juicejar.github.io/juicejar/examples/website.html).

```js
import { createPageJuice, coinBurst, squash } from './juicejar-page.js'

const juice = createPageJuice()

button.addEventListener('click', () => {
  juice.play(squash, { target: button })
  juice.play(coinBurst, { at: button, to: cart })
})
```

`at`, `to` and `target` can be anything on your page. When the screen shakes, only `<main>` moves. If your page has none, say what should: `createPageJuice({ shakes: element })`.

</details>

<details>
<summary>Videos</summary>

Open [the example](https://juicejar.github.io/juicejar/examples/video.html) and press **Save video**. You get an MP4 file with every picture in it, made in your browser. To make your own, start from [video.js](site/examples/video.js) and [save-video.js](site/examples/save-video.js), or choose **Video** on the website and press **Copy for AI**.

Every picture is worked out from the start, so tools like Remotion can use it too.

</details>

<details>
<summary>Effects that move or color a target on a canvas</summary>

`hitFlash` and `squash` change how one thing is drawn. Draw that thing with `juice.sprite`. Inside the function, `0, 0` is its position. Draw with the `ctx` you are given.

```js
juice.draw(ctx, () => {
  drawGame(ctx)
  juice.sprite(ctx, hero, hero.x, hero.y, (ctx) => drawHero(ctx))
})

juice.play(squash, { target: hero })
```

</details>

## The effects

| Effect | What it does |
|---|---|
| `explosion` | A fireball with smoke, sparks and flying bits |
| `shatter` | Something breaks into chunks that tumble and bounce |
| `sparks` | Hot streaks fly off the point of contact |
| `hitStop` | The game freezes for a blink, so the hit feels heavy |
| `shake` | The whole screen rattles |
| `shockwave` | A ring of force rushes outwards and kicks up dust |
| `damageNumber` | A number pops out and floats away |
| `coinBurst` | Coins pop out, then fly to your score |
| `hitFlash` | The target lights up and gets knocked back |
| `squash` | The target squashes flat and wobbles back |

All their settings are on the website and in [llms.txt](https://juicejar.github.io/juicejar/llms.txt), which you can also give to your AI.

## Add your own effect

Every effect is one small file, and your name goes next to it on the website. You don't need to install anything, and you can use AI to write it. Start with [CONTRIBUTING.md](CONTRIBUTING.md), or pick an idea from the [wanted list](docs/wanted.md).

## License

[MIT](LICENSE). Use it in any game, website or video, free or paid. The effects in this project always stay free.
