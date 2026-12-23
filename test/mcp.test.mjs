// Checks what AI tools get from the MCP server. It runs on Cloudflare later, but needs no network to answer.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from '../scripts/build.mjs'

delete process.env.GITHUB_REPOSITORY // on GitHub it would win over package.json
const folder = mkdtempSync(join(tmpdir(), 'juicejar-mcp-'))
const site = join(folder, 'dist')
test.after(() => rmSync(folder, { recursive: true, force: true }))
writeFileSync(join(folder, 'package.json'), '{ "type": "module" }')
await build(site)

const load = (file) => import(pathToFileURL(join(site, file)))
const { default: server } = await load('mcp.js')
const { effects } = await load('juicejar.js')
const { promptForAi } = await load('copy.js')
const HOME = 'https://juicejar.github.io/juicejar/'
const NOW = '2026-07-28'

async function post(body, headers = {}) {
  const response = await server.fetch(new Request('https://mcp.example/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }))
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

// Older tools say their version once, in initialize. Newer ones say it in every message and again in the headers.
const older = (method, params) => post({ jsonrpc: '2.0', id: 1, method, params })
const newer = (method, params = {}, { version = NOW, ...headers } = {}) => post(
  { jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': version } } },
  { 'mcp-protocol-version': version, 'mcp-method': method, ...(params.name ? { 'mcp-name': params.name } : {}), ...headers },
)
const call = async (name, args) => (await older('tools/call', { name, arguments: args })).body.result
const textOf = (result) => result.content[0].text

test('older tools can connect, and get the version they asked for', async () => {
  for (const version of ['2025-11-25', '2025-06-18', '2025-03-26']) {
    assert.equal((await older('initialize', { protocolVersion: version })).body.result.protocolVersion, version)
  }
  assert.equal((await older('initialize', { protocolVersion: '1999-01-01' })).body.result.protocolVersion, '2025-11-25')
  assert.deepEqual(await post({ jsonrpc: '2.0', method: 'notifications/initialized' }), { status: 202, body: null })
  assert.deepEqual((await older('ping')).body.result, {})
  assert.deepEqual((await older('tools/list')).body.result.tools.map((tool) => tool.name), ['list_effects', 'get_effects'])
  assert.equal((await older('nope')).body.error.code, -32601)
})

test('newer tools can connect without a greeting', async () => {
  const found = (await newer('server/discover')).body.result
  assert.deepEqual([found.resultType, found.supportedVersions, found.cacheScope], ['complete', [NOW], 'public'])
  const list = (await newer('tools/list')).body.result
  assert.ok(list.ttlMs > 0 && list.resultType === 'complete' && list.tools.length === 2)
  const { result } = (await newer('tools/call', { name: 'list_effects', arguments: {} })).body
  assert.deepEqual([result.resultType, result.isError], ['complete', false])
})

test('newer tools hear what is wrong with their message', async () => {
  const strange = await newer('tools/list', {}, { version: '2030-01-01' })
  assert.deepEqual([strange.status, strange.body.error.code, strange.body.error.data.supported], [400, -32022, [NOW]])
  for (const headers of [{ 'mcp-method': 'tools/call' }, { 'mcp-protocol-version': '2025-11-25' }]) {
    const { status, body } = await newer('tools/list', {}, headers)
    assert.deepEqual([status, body.error.code], [400, -32020])
  }
  const { status, body } = await newer('tools/call', { name: 'get_effects', arguments: {} }, { 'mcp-name': 'list_effects' })
  assert.deepEqual([status, body.error.code], [400, -32020])
  assert.equal((await newer('nope')).status, 404)
})

test('everything else gets a clear no', async () => {
  assert.equal((await server.fetch(new Request('https://mcp.example/'))).status, 405)
  for (const nonsense of ['{', '[]', '5', 'null', '"hello"']) {
    const { status, body } = await post(nonsense)
    assert.ok(status === 400 && body.error.code < 0, `${nonsense} got ${status}`)
  }
  assert.equal((await older('tools/call', { name: 'toString' })).body.error.code, -32602)
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: null })).body.error.code, -32602)
})

test('list_effects shows every effect with its preview and all its settings', async () => {
  const text = textOf(await call('list_effects', {}))
  for (const { name, about, params } of effects) {
    assert.ok(text.includes(`${name}: ${about}`), `${name} is missing`)
    assert.ok(text.includes(`${HOME}#${name}\n`), `${name} has no preview`)
    for (const [key, { about }] of Object.entries(params)) assert.ok(text.includes(`${key}: ${about}`), `${name}: ${key} is missing`)
  }
})

test('get_effects says where to download the file, with the same words as the website', async () => {
  const picks = ['explosion', 'hit-flash'].map((name) => ({ effect: effects.find((effect) => effect.name === name), values: {} }))
  for (const [project, file] of Object.entries({ canvas: 'juicejar.js', three: 'juicejar-three.js', website: 'juicejar-page.js', video: 'juicejar.js' })) {
    const result = await call('get_effects', { effects: ['explosion', 'hit-flash'], project })
    assert.equal(result.isError, false)
    assert.equal(textOf(result), promptForAi(picks, project, { withCode: false }))
    assert.ok(textOf(result).includes(`${HOME}${file} `), 'the address of the file is missing')
    assert.ok(textOf(result).length < 5000, 'without the code the answer should be short')
    for (const [, path] of textOf(result).matchAll(/https:\/\/juicejar\.github\.io\/juicejar\/(\S+\.js)/g)) assert.ok(existsSync(join(site, path)), `${path} is not on the website`)
  }
  assert.equal(textOf(await call('get_effects', { effects: 'explosion', project: 'canvas' })), promptForAi(picks.slice(0, 1), 'canvas', { withCode: false }), 'one name without a list is fine too')
})

test('get_effects can give the code itself, and that code runs', async () => {
  const text = textOf(await call('get_effects', { effects: ['explosion', 'shake'], project: 'canvas', include_code: true }))
  const code = [...text.matchAll(/```js\n([\s\S]*?)```/g)].at(-1)[1]
  assert.match(code, /^\/\/ JuiceJar \d+\.\d+\.\d+, MIT license\. https:/)
  const library = await import(`data:text/javascript,${encodeURIComponent(code)}`)
  assert.deepEqual(library.effects.map((effect) => effect.name), ['explosion', 'shake'])
})

test('a wrong name gets an answer with the right names', async () => {
  for (const args of [{ effects: ['fireball'], project: 'canvas' }, { effects: [], project: 'canvas' }, { project: 'canvas' }]) {
    const result = await call('get_effects', args)
    assert.ok(result.isError && /explosion, shatter/.test(textOf(result)), JSON.stringify(args))
  }
  for (const args of [{ effects: ['shake'], project: 'unity' }, { effects: ['shake'] }, undefined]) {
    const result = await call('get_effects', args)
    assert.ok(result.isError && /canvas, three, website, video/.test(textOf(result)), JSON.stringify(args))
  }
})

test('the website names the same address in all three ways to connect', () => {
  const page = readFileSync(join(site, 'index.html'), 'utf8')
  const addresses = page.match(/https:\/\/[\w.-]+\.workers\.dev/g) ?? []
  assert.equal(addresses.length, 3)
  assert.equal(new Set(addresses).size, 1)
})

test('the settings for Cloudflare lead to the file that the build makes', () => {
  const settings = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''))
  assert.equal(settings.name, 'mcp')
  assert.ok(existsSync(join(folder, settings.main)), `the build does not make ${settings.main}`)
  assert.match(settings.compatibility_date, /^\d{4}-\d{2}-\d{2}$/)
})
