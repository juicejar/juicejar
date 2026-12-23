// Saves what you draw on a canvas as an MP4 file, one picture after the other.
// So no picture gets lost, however slow the computer is. The browser's own MediaRecorder does lose some.

// drawFrame(ms) draws the picture at that time. progress(part) is called after each one, and part goes from 0 to 1.
export async function saveVideo({ canvas, drawFrame, seconds, fps = 60, name = 'video.mp4', progress = () => {} }) {
  const { width, height } = canvas
  if (width % 2 || height % 2) throw new Error('The width and height of the canvas must be even numbers, like 1280 and 720.')
  const settings = {
    codec: `avc1.6400${levelFor(width, height, fps)}`, width, height, framerate: fps,
    bitrate: Math.round(width * height * fps * 0.22), avc: { format: 'avc' },
  }
  if (typeof VideoEncoder !== 'function' || !(await VideoEncoder.isConfigSupported(settings)).supported) {
    throw new Error('This browser can\'t save videos. Please open this page in Chrome.')
  }

  const pictures = []
  let setup // tells a player how to read the pictures
  let problem
  const encoder = new VideoEncoder({
    output(picture, info) {
      const data = new Uint8Array(picture.byteLength)
      picture.copyTo(data)
      pictures.push({ data, key: picture.type === 'key', time: picture.timestamp })
      if (info?.decoderConfig?.description) setup = new Uint8Array(info.decoderConfig.description)
    },
    error(error) { problem = error },
  })
  encoder.configure(settings)

  const total = Math.round(seconds * fps)
  for (let i = 0; i < total && !problem; i++) {
    drawFrame((i * 1000) / fps)
    const picture = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) })
    encoder.encode(picture, { keyFrame: i % Math.round(fps) === 0 }) // once per second, so people can jump around in it
    picture.close()
    progress((i + 1) / total)
    // Don't let too many wait in line. The timer is only there in case the browser doesn't tell when one is done.
    while (encoder.encodeQueueSize > 4 && !problem) await new Promise((done) => { encoder.ondequeue = done; setTimeout(done, 500) })
  }
  if (!problem) await encoder.flush()
  if (problem) throw new Error(`The video could not be saved: ${problem.message}`)
  encoder.close()
  if (new Set(pictures.map(({ time }) => time)).size !== total) {
    throw new Error('This browser lost pictures while saving. Please open this page in Chrome.')
  }

  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([mp4({ width, height, fps, setup, pictures })], { type: 'video/mp4' }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000).unref?.()
}

// Bigger and faster videos need a higher level: blocks of 16 x 16 in one picture, blocks per second, and its code.
const LEVELS = [[8192, 245_760, '28'], [8704, 522_240, '2a'], [36_864, 983_040, '33'], [36_864, 2_073_600, '34']]

function levelFor(width, height, fps) {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16)
  const level = LEVELS.find(([most, perSecond]) => blocks <= most && blocks * fps <= perSecond)
  if (!level) throw new Error(`${width} x ${height} with ${fps} pictures per second is too much. The most is 3840 x 2160 with 60.`)
  return level[2]
}

// An MP4 file is a row of boxes. Each one starts with its size and a name of four letters, and can hold more boxes.
function bytes(...parts) {
  const all = parts.map((part) => (typeof part === 'string' ? new TextEncoder().encode(part) : part))
  const joined = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of all) {
    joined.set(part, at)
    at += part.length
  }
  return joined
}
const u16 = (...values) => new Uint8Array(values.flatMap((value) => [value >> 8, value]))
const u32 = (...values) => new Uint8Array(values.flatMap((value) => [value >>> 24, value >> 16, value >> 8, value]))
const zeros = (count) => new Uint8Array(count)
const box = (name, ...parts) => {
  const body = bytes(...parts)
  return bytes(u32(body.length + 8), name, body)
}
const flagged = (name, flags, ...parts) => box(name, u32(flags), ...parts)
const UPRIGHT = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000) // not turned and not stretched

// pictures is a list of { data, key, time }. All are shown for the same time.
// Firefox hands over some of them before earlier ones, because that saves space. Then the file also says when each one is shown.
export function mp4({ width, height, fps, setup, pictures }) {
  const each = 1000
  const perSecond = Math.round(fps * each)
  const length = pictures.length * each
  const keys = pictures.flatMap(({ key }, i) => (key ? [i + 1] : []))
  const place = new Map(pictures.map(({ time }) => time).sort((a, b) => a - b).map((time, i) => [time, i]))
  const later = pictures.map(({ time }, i) => place.get(time) - i)
  const pause = -Math.min(...later) // nothing can be shown before its turn, so all come this much later, and the film starts there
  const type = box('ftyp', 'isom', u32(512), 'isomiso2avc1mp41')
  const look = box('avc1', zeros(6), u16(1), zeros(16), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), zeros(32), u16(24, 0xffff), box('avcC', setup))
  const table = box('stbl',
    flagged('stsd', 0, u32(1), look),
    flagged('stts', 0, u32(1, pictures.length, each)),
    ...(pause ? [flagged('ctts', 0, u32(pictures.length, ...later.flatMap((places) => [1, (places + pause) * each])))] : []),
    flagged('stss', 0, u32(keys.length, ...keys)),
    flagged('stsc', 0, u32(1, 1, pictures.length, 1)),
    flagged('stsz', 0, u32(0, pictures.length, ...pictures.map(({ data }) => data.length))),
    flagged('stco', 0, u32(1, type.length + 8)))
  const media = box('mdia',
    flagged('mdhd', 0, u32(0, 0, perSecond, length), u16(0x55c4, 0)),
    flagged('hdlr', 0, u32(0), 'vide', zeros(12), 'JuiceJar\0'),
    box('minf', flagged('vmhd', 1, zeros(8)), box('dinf', flagged('dref', 0, u32(1), flagged('url ', 1))), table))
  const start = pause ? [box('edts', flagged('elst', 0, u32(1, length, pause * each, 0x10000)))] : []
  const track = box('trak', flagged('tkhd', 3, u32(0, 0, 1, 0, length, 0, 0), zeros(8), UPRIGHT, u32(width * 65536, height * 65536)), ...start, media)
  const movie = flagged('mvhd', 0, u32(0, 0, perSecond, length, 0x10000), u16(0x100, 0), zeros(8), UPRIGHT, zeros(24), u32(2))
  return bytes(type, box('mdat', ...pictures.map(({ data }) => data)), box('moov', movie, track))
}
