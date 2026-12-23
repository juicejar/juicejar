// The 3D part. Three.js is only loaded when you scroll near it.
import { runWhileVisible } from './sprites.js'

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.185.1/build/three.module.min.js'
const GROUND = '#35133f'

export async function startThreeDemo(canvas) {
  const [THREE, bits] = await Promise.all([import(THREE_URL), import('./juicejar-three.js')])
  const { coinBurst, createThreeJuice, damageNumber, explosion, hitFlash, hitStop, shake, shatter, shockwave, sparks, squash } = bits

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
  renderer.shadowMap.enabled = true
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(GROUND)
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)
  const juice = createThreeJuice({ THREE, scene, camera, pixelsPerUnit: 60, font: "'Bagel Fat One', sans-serif" })

  scene.add(new THREE.HemisphereLight('#fff2dd', '#6b3a7c', 2.1))
  const sun = new THREE.DirectionalLight('#fff6e6', 2.4)
  sun.position.set(-4, 9, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 })
  sun.shadow.radius = 5
  scene.add(sun)

  const paint = (color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, ...extra })
  const table = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.1, 0.5, 64), paint('#ffc22e'))
  table.position.y = -0.25
  table.receiveShadow = true
  scene.add(table)

  const fruit = makeFruit(THREE, paint)
  scene.add(...fruit)

  // Things that should happen a little later, counted in game time, so they wait during a freeze.
  let clock = 0
  let waiting = []
  const later = (ms, run) => waiting.push({ at: clock + ms, run })
  let smashed = 0

  function smash(piece) {
    if (piece.userData.busy) return
    piece.userData.busy = true
    smashed++
    juice.play(hitStop, { freeze: 90 })
    juice.play(hitFlash, { target: piece, push: 0 })
    later(1, () => burst(piece))
  }

  function burst(piece) {
    const { color, height } = piece.userData
    const middle = piece.position.clone().add(new THREE.Vector3(0, height / 2, 0))
    piece.visible = false
    juice.play(shatter, { at: middle, width: 90, height: 90, color, pieces: 6, force: 1.7, floor: (height / 2) * 60 })
    juice.play(shockwave, { at: middle, size: 300, thickness: 20 })
    juice.play(shake, { strength: 16 })
    juice.play(damageNumber, { at: middle, text: `+${smashed * 10}`, size: 52, rise: 120 })
    if (smashed % 3 === 0) {
      juice.play(explosion, { at: middle, size: 2.2 })
      juice.play(coinBurst, { at: middle, to: new THREE.Vector3(0, 6, 0), size: 26, count: 14, spread: 1.6 })
    } else {
      juice.play(sparks, { at: middle, spread: 360, reach: 210, count: 26 })
    }
    for (const other of fruit) if (!other.userData.busy) juice.play(squash, { target: other, amount: 0.12, wobbles: 3 })
    later(1100, () => {
      piece.visible = true
      piece.position.y = 8
      piece.userData.fall = 0
    })
  }

  function update(seconds) {
    clock += seconds * 1000
    const due = waiting.filter((job) => job.at <= clock)
    waiting = waiting.filter((job) => job.at > clock)
    for (const job of due) job.run()
    for (const piece of fruit) {
      const data = piece.userData
      piece.rotation.y += seconds * data.spin
      if (!piece.visible || piece.position.y <= 0) continue
      data.fall += seconds * 30
      piece.position.y -= data.fall * seconds
      if (piece.position.y > 0) continue
      piece.position.y = 0
      data.busy = false
      juice.play(squash, { target: piece, amount: 0.38 })
      juice.play(shockwave, { at: piece, size: 150, thickness: 8, zoom: 0 })
    }
  }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const middle = new THREE.Vector3(0, 0.15, 0)
  let distance = 12
  let sway = 0
  function aimCamera(seconds) {
    if (!still) sway += seconds * 0.35
    camera.position.set(Math.sin(sway) * 1.3, distance * 0.46, distance)
    camera.lookAt(middle)
  }

  runWhileVisible(canvas, (ms) => {
    const seconds = juice.update(ms) / 1000 // 0 while the game is frozen
    update(seconds)
    aimCamera(seconds)
    juice.render(() => renderer.render(scene, camera))
  })

  const pointer = new THREE.Vector2()
  const ray = new THREE.Raycaster()
  function pieceAt(event) {
    pointer.set((event.offsetX / canvas.clientWidth) * 2 - 1, 1 - (event.offsetY / canvas.clientHeight) * 2)
    ray.setFromCamera(pointer, camera)
    let found = ray.intersectObjects(fruit.filter((piece) => piece.visible), true)[0]?.object
    while (found && !fruit.includes(found)) found = found.parent
    return found
  }
  canvas.addEventListener('click', (event) => {
    const piece = pieceAt(event)
    if (piece) smash(piece)
  })
  canvas.addEventListener('pointermove', (event) => { canvas.style.cursor = pieceAt(event) ? 'pointer' : '' })
  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    const ready = fruit.filter((piece) => !piece.userData.busy)
    if (ready.length) smash(ready[smashed % ready.length])
  })

  new ResizeObserver(() => {
    const { clientWidth, clientHeight } = canvas
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
    distance = Math.max(10.2, 11 / Math.min(1.1, camera.aspect))
    aimCamera(0)
  }).observe(canvas)
}

function makeFruit(THREE, paint) {
  const build = ({ at, height, color, spin = 0.3, parts }) => {
    const group = new THREE.Group()
    for (const part of parts) {
      part.castShadow = true
      group.add(part)
    }
    group.position.set(at[0], 0, at[1])
    group.userData = { height, color, spin, fall: 0, busy: false }
    return group
  }
  const ball = (r, material, stretch = [1, 1, 1], y = r * stretch[1]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), material)
    mesh.scale.set(...stretch)
    mesh.position.y = y
    return mesh
  }
  const green = paint('#3fae4a')
  const leaf = (y, turn = 0) => {
    const mesh = ball(0.3, green, [1.2, 0.22, 0.55], y)
    mesh.position.x = Math.cos(turn) * 0.26
    mesh.position.z = Math.sin(turn) * 0.26
    mesh.rotation.set(0, -turn, 0.35)
    return mesh
  }
  const stem = (y) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.24, 10), paint('#6b4a1f'))
    mesh.position.y = y
    return mesh
  }

  const stripes = document.createElement('canvas')
  stripes.width = 256
  stripes.height = 32
  const ctx = stripes.getContext('2d')
  ctx.fillStyle = '#3f9b45'
  ctx.fillRect(0, 0, 256, 32)
  ctx.fillStyle = '#1e5f33'
  for (let i = 0; i < 8; i++) ctx.fillRect(i * 32, 0, 13, 32)
  const melonSkin = new THREE.CanvasTexture(stripes)
  melonSkin.colorSpace = THREE.SRGBColorSpace

  const berry = new THREE.Mesh(
    new THREE.LatheGeometry(new THREE.SplineCurve([[0, 0], [0.2, 0.05], [0.46, 0.38], [0.65, 0.8], [0.62, 1.14], [0.34, 1.32], [0, 1.35]].map(([x, y]) => new THREE.Vector2(x, y))).getPoints(30), 40),
    paint('#f2364f'),
  )
  const seeds = Array.from({ length: 16 }, (_, i) => {
    const y = 0.4 + (i % 4) * 0.22
    const turn = i * 1.7
    const r = [0.5, 0.6, 0.66, 0.63][i % 4]
    const seed = ball(0.04, paint('#ffe08a'), [1, 1.5, 1], y)
    seed.position.x = Math.cos(turn) * r
    seed.position.z = Math.sin(turn) * r
    return seed
  })
  const tips = (r, x, material) => [-1, 1].map((side) => {
    const tip = ball(r, material, [1, 1, 1], 0.66)
    tip.position.x = side * x
    return tip
  })
  const lemon = paint('#ffd84a')
  const lime = paint('#8fd13f')

  return [
    build({ at: [0, -1.3], height: 2, color: '#ff5d6c', spin: 0.18, parts: [ball(1.05, paint('#ffffff', { map: melonSkin }), [1.28, 1, 1])] }),
    build({ at: [-2.7, 0.1], height: 1.6, color: '#ff9a2e', parts: [ball(0.86, paint('#ff8f1f')), stem(1.74), leaf(1.76)] }),
    build({ at: [2.75, 0.1], height: 1.4, color: '#f2364f', parts: [berry, ...seeds, stem(1.42), leaf(1.36), leaf(1.36, 2.1), leaf(1.36, 4.2)] }),
    build({ at: [-1.15, 1.75], height: 1.2, color: '#d9f08a', parts: [ball(0.64, lime, [1.12, 1, 1]), ...tips(0.14, 0.72, lime)] }),
    build({ at: [1.25, 1.75], height: 1.2, color: '#fff0a8', parts: [ball(0.66, lemon, [1.2, 1, 1]), ...tips(0.18, 0.8, lemon)] }),
  ]
}
