// The "Try an effect" part: pick an effect, change it, copy it.
import { effects } from './juicejar.js'
import { example, promptForAi } from './copy.js'
import { runWhileVisible } from './sprites.js'
import { createStage } from './stage.js'

const find = (selector) => document.querySelector(selector)

// Settings that look better on this stage than the plain default.
const STARTING_VALUES = { shatter: { floor: 24 } }

// The best moment for the small picture, in milliseconds after the hit.
const PICTURE_MOMENT = { explosion: 190, shatter: 150, 'coin-burst': 520, shockwave: 170, sparks: 90, 'damage-number': 260, squash: 40, 'hit-flash': 40, shake: 30, 'hit-stop': 40 }

export function startBench({ onCopy }) {
  const values = new Map(effects.map((effect) => [
    effect.name,
    { ...Object.fromEntries(Object.entries(effect.params).map(([key, { value }]) => [key, value])), ...STARTING_VALUES[effect.name] },
  ]))
  let chosen = effects[0]
  let engine = 'canvas'

  const stage = createStage(find('#stage'))
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let quietFor = 0

  runWhileVisible(find('#stage'), (ms) => {
    stage.step(ms)
    if (!stage.idle) quietFor = 0
    else if (!still.matches && (quietFor += ms) > 900) replay()
  })

  function replay() {
    quietFor = 0
    stage.show(chosen, values.get(chosen.name))
    stage.play()
  }

  const tiles = effects.map((effect) => {
    const tile = document.createElement('label')
    tile.className = 'tile'
    tile.innerHTML = '<input type="radio" name="effect"><canvas width="160" height="100" aria-hidden="true"></canvas><span></span>'
    tile.querySelector('span').textContent = effect.title
    const input = tile.querySelector('input')
    input.value = effect.name
    input.addEventListener('change', () => choose(effect))
    // Tapping the one that is already picked plays it again.
    input.addEventListener('click', () => { if (chosen === effect) replay() })
    find('#tiles').append(tile)
    return { effect, tile, input, picture: createStage(tile.querySelector('canvas')) }
  })

  function drawPictures() {
    for (const { effect, picture } of tiles) {
      picture.fit()
      picture.show(effect, values.get(effect.name))
      picture.picture(PICTURE_MOMENT[effect.name] ?? 150)
    }
  }

  function choose(effect) {
    chosen = effect
    const { input, tile } = tiles.find((tile) => tile.effect === effect)
    input.checked = true
    const row = find('#tiles')
    if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: tile.offsetLeft - row.clientWidth / 2 + tile.offsetWidth / 2, behavior: still.matches ? 'auto' : 'smooth' })
    find('#effect-title').textContent = effect.title
    find('#effect-about').textContent = effect.about
    const { author } = effect
    find('#effect-author').innerHTML = ''
    if (author !== 'juicejar') {
      const link = document.createElement('a')
      link.href = `https://github.com/${encodeURIComponent(author)}`
      link.textContent = author
      find('#effect-author').append('Made by ', link)
    }
    drawKnobs()
    changed()
  }

  function drawKnobs() {
    const current = values.get(chosen.name)
    find('#knobs').replaceChildren(...Object.entries(chosen.params).map(([key, setting]) => {
      const row = document.createElement('div')
      row.className = 'knob'
      const id = `knob-${key}`
      const label = document.createElement('label')
      label.htmlFor = id
      label.textContent = setting.about
      const input = document.createElement('input')
      input.id = id
      const out = document.createElement('output')
      out.htmlFor = id
      if (typeof setting.value === 'number') {
        Object.assign(input, { type: 'range', min: setting.min, max: setting.max, step: setting.step })
      } else {
        input.type = setting.value.startsWith('#') ? 'color' : 'text'
        input.maxLength = 12
      }
      input.value = current[key]
      out.textContent = input.type === 'text' ? '' : current[key]
      input.addEventListener('input', () => {
        current[key] = typeof setting.value === 'number' ? Number(input.value) : input.value
        if (input.type !== 'text') out.textContent = current[key]
        changed()
      })
      row.append(label, out, input)
      return row
    }))
  }

  function changed() {
    find('#example').textContent = example(chosen, values.get(chosen.name), engine)
    replay()
  }

  find('#knobs').addEventListener('submit', (event) => event.preventDefault())
  find('#stage').addEventListener('click', replay)
  find('#replay').addEventListener('click', replay)
  find('#reset').addEventListener('click', () => {
    const plain = Object.fromEntries(Object.entries(chosen.params).map(([key, { value }]) => [key, value]))
    values.set(chosen.name, { ...plain, ...STARTING_VALUES[chosen.name] })
    drawKnobs()
    changed()
  })
  for (const input of document.querySelectorAll('input[name="engine"]')) {
    input.addEventListener('change', () => {
      engine = input.value
      find('#example').textContent = example(chosen, values.get(chosen.name), engine)
    })
  }
  find('#copy-ai').addEventListener('click', (event) => onCopy(event.currentTarget, promptForAi(chosen, values.get(chosen.name), engine)))
  find('#copy-code').addEventListener('click', (event) => onCopy(event.currentTarget, example(chosen, values.get(chosen.name), engine)))

  let width = 0
  new ResizeObserver(() => {
    if (find('#stage').clientWidth === width) return
    width = find('#stage').clientWidth
    stage.fit()
    drawPictures()
    replay()
  }).observe(find('#stage'))

  choose(chosen)
  document.fonts?.ready.then(drawPictures)

  return {
    open(name) {
      const effect = effects.find((effect) => effect.name === name)
      if (effect) choose(effect)
      return Boolean(effect)
    },
  }
}
