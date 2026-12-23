import { effects } from './juicejar.js'
import { startBench } from './bench.js'
import { copyText, repoLink, starterPrompt, wholeLibrary } from './copy.js'
import { startGame } from './game.js'
import { made } from './made.js'
import { startThreeDemo } from './three-demo.js'

const find = (selector) => document.querySelector(selector)

// Links to GitHub only show up once the project is on GitHub.
for (const link of document.querySelectorAll('[data-repo]')) {
  link.hidden = !repoLink
  if (repoLink) link.href = repoLink + link.dataset.repo
}

async function onCopy(button, text) {
  if (!(await copyText(text))) {
    find('#manual-text').value = text
    find('#manual').showModal()
    find('#manual-text').select()
    return
  }
  const before = (button.dataset.label ??= button.textContent)
  button.textContent = 'Copied'
  find('#said').textContent = `${before}: copied`
  clearTimeout(button.timer)
  button.timer = setTimeout(() => { button.textContent = before }, 1800)
}

const game = startGame(find('#game'))
const juiceSwitch = find('#juice')
juiceSwitch.addEventListener('change', () => {
  game.setJuice(juiceSwitch.checked)
  find('#juice-state').textContent = juiceSwitch.checked ? 'on' : 'off'
})

const pauseButton = find('#pause')
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches
const showPause = () => {
  pauseButton.textContent = paused ? 'Play' : 'Pause'
  if (paused) game.pause()
  else game.resume()
}
pauseButton.addEventListener('click', () => {
  paused = !paused
  showPause()
})
showPause()

const bench = startBench({ onCopy })
const openFromLink = () => {
  if (bench.open(decodeURIComponent(location.hash.slice(1)))) find('#effects').scrollIntoView()
}
addEventListener('hashchange', openFromLink)
openFromLink()

find('#copy-canvas').addEventListener('click', (event) => onCopy(event.currentTarget, wholeLibrary('canvas')))
find('#copy-three').addEventListener('click', (event) => onCopy(event.currentTarget, wholeLibrary('three')))
find('#copy-website').addEventListener('click', (event) => onCopy(event.currentTarget, wholeLibrary('website')))
find('#copy-starter').addEventListener('click', (event) => onCopy(event.currentTarget, starterPrompt()))
find('#manual-close').addEventListener('click', () => find('#manual').close())

// Titles and names come from other people, so they only ever go in as text.
const fillList = (list, entries) => find(list).replaceChildren(...entries.map(({ title, link, more }) => {
  const item = document.createElement('li')
  const open = document.createElement('a')
  open.href = link
  open.textContent = title
  item.append(open)
  if (more) item.append(more)
  return item
}))

if (made.length) {
  find('#made-count').textContent = `${made.length === 1 ? '1 project' : `${made.length} projects`} so far. Yours could be next.`
  fillList('#made-list', made.map(({ title, link, maker, kind }) => ({ title, link, more: `a ${kind} by ${maker}` })))
}

const makers = [...new Set(effects.map((effect) => effect.author))].filter((author) => author !== 'juicejar')
if (makers.length) fillList('#makers', makers.map((author) => ({ title: author, link: `https://github.com/${encodeURIComponent(author)}` })))

const scene = find('#scene')
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return
  observer.disconnect()
  startThreeDemo(scene)
    .then(() => find('#scene-note').remove())
    .catch((error) => {
      console.error(error)
      find('#scene-note').textContent = 'The 3D demo could not start. Check your connection and reload the page, or try a newer browser.'
    })
}, { rootMargin: '500px' }).observe(scene)
