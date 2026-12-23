// Checks effects in videos: every picture can be made again in any order, and the MP4 file has all of them.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from '../scripts/build.mjs'

delete process.env.GITHUB_REPOSITORY // on GitHub it would win over package.json
const folder = mkdtempSync(join(tmpdir(), 'juicejar-video-'))
const site = join(folder, 'dist')
test.after(() => rmSync(folder, { recursive: true, force: true }))
writeFileSync(join(folder, 'package.json'), '{ "type": "module" }')
await build(site)
const load = (file) => import(pathToFileURL(join(site, file)))

// A canvas that writes down what is drawn on it.
function pretendCanvas(width = 1280, height = 720) {
  const drawn = []
  const canvas = { width, height, getContext: () => paper, drawn }
  const gradient = { addColorStop: (...args) => { drawn.push(['addColorStop', ...args]) } }
  const known = { canvas, globalAlpha: 1, getTransform: () => ({ a: 1 }), measureText: () => ({ width: 50 }), createLinearGradient: () => gradient, createRadialGradient: () => gradient }
  const paper = new Proxy(known, {
    get: (known, name) => known[name] ?? ((...args) => { drawn.push([name, ...args]) }),
    set: (known, name, value) => { known[name] = value; drawn.push([name, value === gradient ? 'gradient' : value]); return true },
  })
  return canvas
}

function useGlobals(t, world) {
  const before = Object.fromEntries(Object.keys(world).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))
  for (const [name, value] of Object.entries(world)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  t.after(() => {
    for (const [name, own] of Object.entries(before)) own ? Object.defineProperty(globalThis, name, own) : delete globalThis[name]
  })
}

// Opens an MP4 file: a list of parts, and most parts hold more parts.
const FOLDERS = ['moov', 'trak', 'edts', 'mdia', 'minf', 'dinf', 'stbl']
function openMp4(file, start = 0, end = file.length) {
  const view = new DataView(file.buffer, file.byteOffset)
  const parts = {}
  for (let at = start; at < end;) {
    const size = view.getUint32(at)
    const inside = at + 8
    const name = String.fromCharCode(...file.subarray(at + 4, at + 8))
    assert.ok(size >= 8 && at + size <= end, `${name} says it has ${size} bytes`)
    parts[name] = FOLDERS.includes(name) ? openMp4(file, inside, at + size) : { at: inside, bytes: file.subarray(inside, at + size), number: (place) => view.getUint32(inside + place) }
    at += size
  }
  return parts
}

const PICTURES = [[1, 2, 3], [4, 5], [6, 7, 8, 9]].map((bytes, i) => ({ data: new Uint8Array(bytes), key: i === 0, time: i * 33_333 }))

test('the MP4 writer puts three pictures into a file with all its parts', async () => {
  const { mp4 } = await load('examples/save-video.js')
  const file = mp4({ width: 640, height: 360, fps: 30, setup: new Uint8Array([1, 100, 0, 40]), pictures: PICTURES })
  const { ftyp, mdat, moov } = openMp4(file)
  assert.equal(String.fromCharCode(...ftyp.bytes.subarray(0, 4)), 'isom')
  assert.deepEqual([...mdat.bytes], [1, 2, 3, 4, 5, 6, 7, 8, 9])
  const { tkhd, mdia } = moov.trak
  const { stsd, stts, stss, stsc, stsz, stco } = mdia.minf.stbl
  assert.deepEqual([stsz.number(8), stsz.number(12), stsz.number(16), stsz.number(20)], [3, 3, 2, 4], 'three pictures and their sizes')
  assert.deepEqual([stts.number(8), stts.number(12)], [3, 1000], 'all of them are shown for the same time')
  assert.deepEqual([mdia.mdhd.number(12), mdia.mdhd.number(16)], [30_000, 3000], '3 pictures at 30 per second take 0.1 seconds')
  assert.deepEqual([moov.mvhd.number(12), moov.mvhd.number(16)], [30_000, 3000])
  assert.deepEqual([stss.number(4), stss.number(8)], [1, 1], 'only the first one stands alone')
  assert.deepEqual([stsc.number(4), stsc.number(12)], [1, 3], 'all in one piece')
  assert.equal(stco.number(8), mdat.at, 'this is where the pictures begin')
  assert.deepEqual([tkhd.number(76) / 65536, tkhd.number(80) / 65536], [640, 360])
  assert.ok(Buffer.from(stsd.bytes).includes(Buffer.from([...'avcC'].map((letter) => letter.charCodeAt()).concat(1, 100, 0, 40))))
})

test('the MP4 file says when each picture is shown, if they come in another order', async () => {
  const { mp4 } = await load('examples/save-video.js')
  const write = (times) => openMp4(mp4({ width: 640, height: 360, fps: 30, setup: new Uint8Array(4), pictures: PICTURES.map((picture, i) => ({ ...picture, time: times[i] })) })).moov.trak
  const mixed = write([33_333, 99_999, 66_666]) // the first, the third, the second. Firefox also starts one picture too late
  assert.deepEqual([4, 8, 12, 16, 20, 24, 28].map(mixed.mdia.minf.stbl.ctts?.number), [3, 1, 1000, 1, 2000, 1, 0], 'how much later than its turn')
  assert.deepEqual([4, 8, 12].map(mixed.edts.elst.number), [1, 3000, 1000], 'and nobody has to wait for the first one')
  const inOrder = write([0, 33_333, 66_666])
  assert.deepEqual([inOrder.mdia.minf.stbl.ctts, inOrder.edts], [undefined, undefined], 'otherwise that is not needed')
})

test('drawFrame draws the same picture in order and mixed up', async (t) => {
  const canvas = pretendCanvas()
  useGlobals(t, { document: { querySelector: () => canvas } })
  const { drawFrame, FPS, SECONDS } = await load('examples/video.js')
  const times = Array.from({ length: 24 }, (_, i) => (i * 10 * 1000) / FPS)
  assert.ok(times.at(-1) < SECONDS * 1000)
  const picture = (ms) => {
    canvas.drawn.length = 0
    drawFrame(ms)
    return JSON.stringify(canvas.drawn)
  }
  const inOrder = new Map(times.map((ms) => [ms, picture(ms)]))
  const mixed = times.map((ms, i) => times[(i * 7) % times.length])
  assert.equal(new Set(mixed).size, times.length)
  for (const ms of mixed) assert.ok(picture(ms) === inOrder.get(ms), `the picture at ${ms} is different the second time`)
  assert.ok(new Set(inOrder.values()).size > 12, 'the video must move')
  picture((SECONDS * FPS - 1) * 1000 / FPS)
  assert.deepEqual(canvas.drawn.filter(([name]) => name === 'ellipse'), [], 'at the end every effect is over')
})

test('the counter in the example goes up when the coins arrive', async (t) => {
  const canvas = pretendCanvas()
  useGlobals(t, { document: { querySelector: () => canvas } })
  const { drawFrame, FPS, SECONDS } = await import(`${pathToFileURL(join(site, 'examples/video.js'))}?counter`) // a fresh one, for this canvas
  const { coinBurst, mixColor } = await load('juicejar.js')
  const rim = mixColor(coinBurst.params.color.value, '#7a3b00', 0.45) // every flying coin has one
  let flew = 0
  for (let ms = 1800; ms < SECONDS * 1000; ms += 1000 / FPS) {
    canvas.drawn.length = 0
    drawFrame(ms)
    const flying = canvas.drawn.filter(([name, color]) => name === 'fillStyle' && color === rim).length
    const shown = Number(canvas.drawn.find(([name, text]) => name === 'fillText' && /^\d+$/.test(text))[1])
    assert.ok(Math.abs((16 - flying) * 10 - shown) <= 10, `at ${Math.round(ms)} ms ${16 - flying} of 16 coins are there, but the counter says ${shown}`)
    flew = Math.max(flew, flying)
  }
  assert.equal(flew, 16)
})

// What a browser brings along for saving a video. order: which pictures it hands over, all at the end.
function pretendBrowser(t, { supported = true, forgets = 0, order } = {}) {
  const canvas = pretendCanvas()
  const seen = { canvas, asked: [], encoded: [], files: [], links: [] }
  const ready = []
  class VideoEncoder {
    static isConfigSupported(config) { seen.asked.push(config); return { supported } }
    encodeQueueSize = 0
    constructor({ output }) { this.output = output }
    configure() {}
    encode({ timestamp }, { keyFrame }) {
      seen.encoded.push({ timestamp, keyFrame })
      if (seen.encoded.length <= forgets) return
      const data = new Uint8Array([seen.encoded.length % 256])
      const handOver = () => this.output({ type: keyFrame ? 'key' : 'delta', timestamp, byteLength: 1, copyTo: (to) => to.set(data) }, keyFrame ? { decoderConfig: { description: new Uint8Array([1, 100, 0, 40]) } } : {})
      if (order) ready.push(handOver)
      else handOver()
    }
    flush() { for (const i of order ?? []) ready[i]() }
    close() {}
  }
  class VideoFrame {
    constructor(from, { timestamp }) { assert.equal(from, canvas); this.timestamp = timestamp }
    close() {}
  }
  useGlobals(t, {
    VideoEncoder,
    VideoFrame,
    document: { querySelector: () => canvas, createElement: (name) => (name === 'canvas' ? pretendCanvas() : { click() { seen.links.push(this.download) } }) },
  })
  t.mock.method(URL, 'createObjectURL', (file) => { seen.files.push(file); return 'blob:1' })
  t.mock.method(URL, 'revokeObjectURL', () => {})
  return seen
}

test('saveVideo saves every picture and says how far it is', async (t) => {
  const { saveVideo } = await load('examples/save-video.js')
  const seen = pretendBrowser(t)
  const times = []
  const steps = []
  await saveVideo({ canvas: seen.canvas, drawFrame: (ms) => times.push(Math.round(ms)), seconds: 0.5, fps: 10, name: 'cat.mp4', progress: (part) => steps.push(part) })
  assert.deepEqual(times, [0, 100, 200, 300, 400])
  assert.deepEqual(seen.encoded.map(({ timestamp }) => timestamp), [0, 100_000, 200_000, 300_000, 400_000])
  assert.deepEqual(steps, [0.2, 0.4, 0.6, 0.8, 1])
  assert.deepEqual(seen.links, ['cat.mp4'])
  const { moov } = openMp4(new Uint8Array(await seen.files[0].arrayBuffer()))
  assert.equal(moov.trak.mdia.minf.stbl.stsz.number(8), 5)
})

test('saveVideo also works in Firefox, which hands over the pictures in another order', async (t) => {
  const { saveVideo } = await load('examples/save-video.js')
  const seen = pretendBrowser(t, { order: [0, 2, 1, 4, 3] })
  await saveVideo({ canvas: seen.canvas, drawFrame() {}, seconds: 0.5, fps: 10 })
  const { stsz, ctts } = openMp4(new Uint8Array(await seen.files[0].arrayBuffer())).moov.trak.mdia.minf.stbl
  assert.equal(stsz.number(8), 5)
  assert.deepEqual([12, 20, 28, 36, 44].map(ctts.number), [1000, 2000, 0, 2000, 0])
})

test('saveVideo asks for a level that fits the size', async (t) => {
  const { saveVideo } = await load('examples/save-video.js')
  const seen = pretendBrowser(t)
  for (const [width, height, fps, codec] of [[1280, 720, 60, 'avc1.640028'], [1080, 1920, 60, 'avc1.64002a'], [2560, 1440, 24, 'avc1.640033'], [3840, 2160, 60, 'avc1.640034']]) {
    Object.assign(seen.canvas, { width, height })
    await saveVideo({ canvas: seen.canvas, drawFrame() {}, seconds: 0.1, fps })
    assert.equal(seen.asked.at(-1).codec, codec, `${width} x ${height}`)
  }
})

test('saveVideo says in plain words what is wrong', async (t) => {
  const { saveVideo } = await load('examples/save-video.js')
  const save = (canvas) => saveVideo({ canvas, drawFrame() {}, seconds: 1, fps: 10 })
  await assert.rejects(save(pretendCanvas()), /can't save videos.*Chrome/, 'no VideoEncoder at all')
  await assert.rejects(save(pretendBrowser(t, { supported: false }).canvas), /can't save videos.*Chrome/)
  await assert.rejects(save(pretendCanvas(641, 360)), /even numbers/)
  const { canvas, links } = pretendBrowser(t, { forgets: 2 })
  await assert.rejects(save(canvas), /lost pictures.*Chrome/, 'never save a video with holes')
  assert.deepEqual(links, [])
  await assert.rejects(save(pretendBrowser(t, { order: [0, 1, 1, 3, 4, 5, 6, 7, 8, 9] }).canvas), /lost pictures.*Chrome/, 'one came twice, so another one is missing')
})

// What people copy with the answer "Video".
const { example, promptForAi } = await load('copy.js')
const { effects } = await load('juicejar.js')
const codeIn = (text) => [...text.matchAll(/```js\n([\s\S]*?)```/g)].map(([, code]) => code)
const pick = (effect) => ({ effect, values: Object.fromEntries(Object.entries(effect.params).map(([key, { value }]) => [key, value])) })
let files = 0

// Runs the code as it is, presses the button, and looks whether the effect is in the video.
async function works(code, t, where) {
  const run = async (code) => {
    const seen = pretendBrowser(t)
    const clicks = []
    useGlobals(t, {
      canvas: seen.canvas, ctx: seen.canvas.getContext(), logo: { x: 640, y: 360 },
      drawScene: (ctx) => { ctx.fillRect(0, 0, 1280, 720) }, drawLogo: (ctx) => { ctx.fillRect(-50, -50, 100, 100) },
      saveButton: { addEventListener: (name, run) => clicks.push(run) },
    })
    const file = `video-example-${files++}.js`
    writeFileSync(join(site, file), code)
    await load(file)
    for (const click of clicks) await click()
    assert.deepEqual([seen.encoded.length, seen.links.length], [240, 1], `${where}: 4 seconds with 60 pictures`)
    return JSON.stringify(seen.canvas.drawn)
  }
  const plain = await run(code.replace(/^ {2}\{ at: .*\n/gm, ''))
  const drawn = await run(code)
  assert.ok(drawn !== plain, `${where}: nobody can see the effect`)
  return { drawn, plain }
}

test('video: Copy code and Copy for AI run exactly as they are written', async (t) => {
  writeFileSync(join(site, 'save-video.js'), `export * from './examples/save-video.js'\n`) // people save it next to juicejar.js
  await works(example(effects.map(pick), 'video'), t, 'all effects')
  for (const effect of effects.filter(({ name }) => ['explosion', 'squash', 'coin-burst'].includes(name))) {
    const message = promptForAi([pick(effect)], 'video')
    assert.doesNotMatch(message.split('```')[0], /\bgame/, 'a video is not a game')
    const [use, library, saving] = codeIn(message)
    const { drawn, plain } = await works(`${library}\n${saving}\n${use.replace(/^import .*\n/gm, '')}`, t, `Copy for AI, ${effect.name}`)
    assert.equal(drawn.slice(-200), plain.slice(-200), `${effect.name}: it has to be over after 4 seconds`)
  }
})

test('every effect has a line in the video example, in the right order', () => {
  const code = example(effects.map(pick), 'video')
  const times = [...code.matchAll(/^ {2}\{ at: (\d+), effect: \w+, settings: \{ .+ \} \},$/gm)].map(([, at]) => Number(at))
  assert.equal(times.length, effects.length)
  assert.deepEqual(times, times.toSorted((a, b) => a - b))
  assert.ok(times.at(-1) < 4000)
})
