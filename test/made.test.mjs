// Checks the list of things people made, and the form on GitHub that they send them with.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { made } from '../site/made.js'

const place = (path) => new URL(`../${path}`, import.meta.url)
const read = (path) => readFileSync(place(path), 'utf8').replaceAll('\r\n', '\n')

const KINDS = ['game', 'website', 'video']
const isShort = (text) => typeof text === 'string' && text.trim().length > 0 && [...text].length <= 40
const isSafe = (link) => /^https:\/\//.test(link) && URL.canParse(link)

// Says in plain words what is wrong with a list. No words mean that all is well.
function mistakesIn(list) {
  const known = new Set()
  return list.flatMap(({ title, link, maker, kind }) => {
    const address = isSafe(link) ? new URL(link).href.replace(/\/$/, '') : link
    const mistakes = [
      !isShort(title) && 'title: 1 to 40 letters',
      !isSafe(link) && 'link: it has to start with https://',
      !isShort(maker) && 'maker: 1 to 40 letters',
      !KINDS.includes(kind) && `kind must be one of ${KINDS.join(', ')}`,
      known.has(address) && 'link: it is on the list twice',
    ]
    known.add(address)
    return mistakes.filter(Boolean).map((mistake) => `${title}: ${mistake}`)
  })
}

test('everything on the list is complete and correct', () => {
  assert.deepEqual(mistakesIn(made), [])
})

test('a mistake in the list is noticed', () => {
  const good = { title: 'Goblin Garden', link: 'https://example.com/goblins', maker: 'sam', kind: 'game' }
  const other = { title: 'x'.repeat(40), link: 'https://example.com/shop', maker: 'mia', kind: 'website' }
  assert.deepEqual(mistakesIn([good, other]), [])
  for (const [change, mistake] of [
    [{ title: 'x'.repeat(41) }, 'title: 1 to 40 letters'],
    [{ title: undefined }, 'title: 1 to 40 letters'],
    [{ link: 'http://example.com' }, 'link: it has to start with https://'],
    [{ link: 'javascript:alert(1)' }, 'link: it has to start with https://'],
    [{ link: undefined }, 'link: it has to start with https://'],
    [{ maker: ' ' }, 'maker: 1 to 40 letters'],
    [{ kind: 'Game' }, 'kind must be one of game, website, video'],
  ]) {
    const project = { ...good, ...change }
    assert.deepEqual(mistakesIn([other, project]), [`${project.title}: ${mistake}`])
  }
  assert.deepEqual(mistakesIn([good, other, { ...good, title: 'Again', link: `${good.link}/` }]), ['Again: link: it is on the list twice'])
})

test('the form on GitHub asks for the same four things', () => {
  const [, ...parts] = read('.github/ISSUE_TEMPLATE/made-something.yml').split(/^ {2}- type: /m)
  const questions = parts.filter((part) => !part.startsWith('markdown'))
  assert.deepEqual(questions.map((question) => question.match(/^ {4}id: (.+)$/m)?.[1]), ['project', 'link', 'maker', 'kind'])
  for (const question of questions) assert.match(question, /^ {6}required: true$/m, `nobody may skip this one:\n${question}`)
  const options = [...questions.at(-1).matchAll(/^ {8}- (.+)$/gm)].map(([, option]) => option.toLowerCase())
  assert.deepEqual(options, KINDS)
})

test('the button on the website opens that form', () => {
  const file = read('site/index.html').match(/data-repo="\/issues\/new\?template=([^"]+)"/)?.[1]
  assert.ok(file, 'the button is missing')
  assert.ok(existsSync(place(`.github/ISSUE_TEMPLATE/${file}`)), `there is no form called ${file}`)
})
