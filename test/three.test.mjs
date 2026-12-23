// These need Three.js: npm install --no-save three@0.187.0
// Without it they are skipped, so you can add an effect without installing anything.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createThreeJuice } from '../src/three.js'
import { defineEffect } from '../src/core.js'
import coinBurst from '../src/effects/coin-burst.js'
import damageNumber from '../src/effects/damage-number.js'

const THREE = await import('three').catch(() => null)
const skip = THREE ? false : 'Three.js is not installed'

const near = (actual, expected, slack = 0.001) =>
  assert.ok(Math.abs(actual - expected) <= slack, `expected about ${expected}, got ${actual}`)
const effect = (frame, extra) => defineEffect({ name: 'test', duration: 1000, frame, ...extra })

function world(options) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(0, 0, 10)
  const enemy = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: '#ff0000' }))
  enemy.position.set(2, 1, 0)
  scene.add(enemy)
  const juice = createThreeJuice({ THREE, scene, camera, pixelsPerUnit: 50, seed: 1, calm: false, ...options })
  return { scene, camera, enemy, juice }
}
const poseOf = (object) => [...object.position.toArray(), ...object.quaternion.toArray(), ...object.scale.toArray(), object.zoom ?? 1]
const layer = (scene) => scene.getObjectByName('juicejar-shapes')

test('says what it needs', () => {
  assert.throws(() => createThreeJuice({}), /THREE, scene and camera/)
})

test('the camera shakes only while the scene is drawn', { skip }, () => {
  const { camera, juice } = world()
  const before = poseOf(camera)
  juice.play(effect(() => ({ camera: { x: 10, y: 5, angle: 0.05, zoom: 0.1 } })))
  juice.update(16)
  let during
  juice.render(() => { during = poseOf(camera) })
  near(Math.abs(during[0]), 0.2)
  near(Math.abs(during[1]), 0.1)
  near(during.at(-1), 1.1)
  assert.deepEqual(poseOf(camera), before)
})

test('a target is squashed and tinted only while the scene is drawn', { skip }, () => {
  const { enemy, juice } = world()
  const before = poseOf(enemy)
  const material = enemy.material
  juice.play(effect(() => ({ target: { x: 25, scaleX: 1.5, scaleY: 0.5, tint: '#ffffff', tintAlpha: 1 } })), { target: enemy })
  juice.update(16)
  juice.render(() => {
    near(enemy.position.x, 2.5)
    near(enemy.scale.x, 1.5)
    near(enemy.scale.y, 0.5)
    near(enemy.scale.z, 1.5)
    assert.notEqual(enemy.material, material)
    assert.equal(enemy.material.color.getHexString(), 'ffffff')
  })
  assert.deepEqual(poseOf(enemy), before)
  assert.equal(enemy.material, material)
})

test('an error while drawing still puts everything back', { skip }, () => {
  const { camera, enemy, juice } = world()
  const before = [poseOf(camera), poseOf(enemy)]
  juice.play(effect(() => ({ camera: { x: 10 }, target: { scaleX: 2 } })), { target: enemy })
  juice.update(16)
  assert.throws(() => juice.render(() => { throw new Error('game bug') }), /game bug/)
  assert.deepEqual([poseOf(camera), poseOf(enemy)], before)
})

test('shapes appear where the effect was played, even if the enemy moves on', { skip }, () => {
  const { scene, enemy, juice } = world()
  juice.play(effect(() => ({ shapes: [{ kind: 'circle', x: 50, y: -100, size: 25, color: '#00ff00', alpha: 0.5 }] })), { at: enemy })
  enemy.position.set(-9, -9, 0)
  juice.update(16)
  juice.render(() => {
    const { center, extent, tint, look } = layer(scene).geometry.attributes
    assert.equal(layer(scene).geometry.instanceCount, 1)
    near(look.getZ(0), Math.hypot(1, 2) + 0.25, 0.01) // how far it reaches, so the floor does not cut it off
    near(center.getX(0), 3)
    near(center.getY(0), 3)
    near(extent.getX(0), 0.5)
    near(tint.getW(0), 0.5)
  })
})

test('coins fly to a 3D object', { skip }, () => {
  const { scene, enemy, juice } = world()
  const chest = new THREE.Object3D()
  chest.position.set(-3, 4, 0)
  juice.play(coinBurst, { at: enemy.position, to: chest, count: 1 })
  for (let i = 0; i < 102; i++) juice.update(8)
  juice.render(() => {
    const { center } = layer(scene).geometry.attributes
    near(center.getX(0), -3, 0.6)
    near(center.getY(0), 4, 0.6)
  })
})

test('effects without a place, or with text, do not crash outside a browser', { skip }, () => {
  const { juice } = world()
  juice.play(damageNumber, { text: '5' })
  juice.update(16)
  juice.render(() => {})
})

test('clicking on things in the scene never hits an effect', { skip }, () => {
  const { scene, camera, enemy, juice } = world()
  juice.play(effect(() => ({ shapes: [{ kind: 'rect', size: 500, color: '#ffffff' }], flash: { color: '#ffffff', alpha: 1 } })), { at: enemy })
  juice.update(16)
  juice.render(() => {})
  scene.updateMatrixWorld()
  const ray = new THREE.Raycaster()
  ray.setFromCamera(new THREE.Vector2(0, 0), camera)
  assert.equal(ray.intersectObjects(scene.children, true).length, 0)
})

test('dispose takes everything out of the scene', { skip }, () => {
  const { scene, enemy, juice } = world()
  juice.dispose()
  assert.deepEqual(scene.children, [enemy])
})
