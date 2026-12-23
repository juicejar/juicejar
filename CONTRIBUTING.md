# Add an effect

Every effect is **one small file** in `src/effects`. You can write it yourself or with an AI. Your name goes next to it on the website.

No idea yet? Pick one from the [wanted list](docs/wanted.md).

## 1. Make it

**With an AI:** open the [website](https://juicejar.github.io/juicejar/#add), press **Copy the starter message**, paste it into your AI and describe your idea.

**By hand:** copy [`src/effects/_template.js`](src/effects/_template.js) to `src/effects/your-effect.js` and change it. The comments explain each part.

## 2. Try it

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install.

```
git clone https://github.com/juicejar/juicejar.git
cd juicejar
npm start
```

Open http://localhost:4173. Your effect is in the list, with a slider for every setting. Change the file and reload the page until it feels right. Then check it:

```
npm test
```

The test tells you in plain words what to fix.

## 3. Send it

**In your browser:**

1. Open the [`src/effects`](src/effects) folder on GitHub.
2. Press **Add file**, then **Create new file**.
3. Name it like your effect, for example `ice-burst.js`, and paste your code.
4. Press **Commit changes**, then **Propose changes**, then **Create pull request**.

**With git:** make a branch, add your file and open a pull request as usual.

After that, a person reads your file and the tests run. One file is enough. Once it is in, the website updates on its own, and we add your effect to the README and take it off the wanted list.

## What gets added

- It feels good, and it is clearly different from the effects that are already here.
- It still looks right with every slider all the way up and all the way down.
- You made it, or your AI made it for you. Don't copy it from another project.
- One effect per pull request.

Better versions of existing effects are welcome too. Say what feels better, and add a short screen recording if you can.

## What an effect can return

`frame(t, { u, params, state, to })` answers "what does it look like right now?". `t` is milliseconds since the start and `u` goes from 0 to 1. Everything is optional:

| Return | What it does |
|---|---|
| `shapes` | A list of things to draw at the place the effect was played |
| `camera: { x, y, angle, zoom }` | Moves the whole screen. `zoom: 0.05` is 5% closer |
| `flash: { color, alpha }` | Covers the screen in a color. Once per effect at most |
| `target: { x, y, angle, scaleX, scaleY, tint, tintAlpha }` | Changes how the target is drawn |

An effect can also have `time(t, { params })`. It returns the speed of the game: `0` is frozen, `1` is normal.

Shapes look like this. Positions are pixels from the middle of the effect, and `y` points down.

```js
{ kind: 'circle', x: 0, y: 0, size: 10, color: '#ff8800', alpha: 1 }
{ kind: 'ring', size: 80, thickness: 6, color: '#ffffff' }
{ kind: 'rect', width: 12, height: 4, angle: 0.5, color: '#ff8800' }
{ kind: 'text', text: '+10', size: 24, color: '#ffffff', outline: '#331144' }
```

`demo` decides how the website shows your effect:

| `demo` | What you see |
|---|---|
| `hit` | The orange bumps into a crate, and the crate stays |
| `break` | The orange bumps into a crate, and the crate is gone |
| `jump` | The orange jumps and lands. The orange is the target |
| `collect` | The orange pops a crate from below, and `to` is the counter in the corner |

## Two rules for everyone's sake

- **Effects only work out numbers.** No `document`, no `fetch`, no timers, because your effect runs inside other people's games. The test catches common mistakes, and a person reads every file before it goes in.
- **No fast flashing.** It can trigger seizures, so an effect may flash the screen only once.

Be kind to each other in issues and reviews. Everybody's first effect is a bit wobbly.
