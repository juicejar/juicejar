// Draws JuiceJar effects in a Three.js scene.
// Everything it changes (camera, targets) is put back right after drawing, so your game never notices.
import { createJuice } from './core.js'

const SHAPE_VERTEX = `
  attribute vec3 center;
  attribute vec2 extent;
  attribute float spin;
  attribute vec4 tint;
  attribute vec3 look;
  uniform float lift;
  varying vec2 spot;
  varying vec4 color;
  varying vec2 kind;
  void main() {
    spot = position.xy * 2.0;
    color = tint;
    kind = look.xy;
    vec2 p = position.xy * extent;
    p = vec2(p.x * cos(spin) - p.y * sin(spin), p.x * sin(spin) + p.y * cos(spin));
    vec4 view = viewMatrix * vec4(center, 1.0);
    // Pull it towards the camera by as far as it reaches, or the floor would cut it in half.
    float pull = lift + look.z;
    if (isOrthographic) {
      view.z += pull;
    } else {
      float closer = 1.0 - min(pull / max(length(view.xyz), 0.001), 0.6);
      view.xyz *= closer;
      p *= closer;
    }
    view.xy += p;
    gl_Position = projectionMatrix * view;
  }`

const SHAPE_PIXEL = `
  varying vec2 spot;
  varying vec4 color;
  varying vec2 kind;
  void main() {
    float alpha = color.a;
    if (kind.x > 0.5) {
      float far = length(spot);
      float soft = fwidth(far);
      alpha *= 1.0 - smoothstep(1.0 - soft, 1.0, far);
      if (kind.x > 1.5) alpha *= smoothstep(kind.y - soft, kind.y, far);
    }
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(color.rgb, alpha);
    #include <colorspace_fragment>
  }`

const FLASH_VERTEX = `void main() { gl_Position = vec4(position.xy * 2.0, 0.0, 1.0); }`
const FLASH_PIXEL = `
  uniform vec3 color;
  uniform float alpha;
  void main() {
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }`

const KIND = { rect: 0, circle: 1, ring: 2 }

export function createThreeJuice({ THREE, scene, camera, pixelsPerUnit = 60, lift = 0.5, font = 'system-ui, sans-serif', ...options } = {}) {
  if (!THREE || !scene || !camera) {
    throw new TypeError('JuiceJar: createThreeJuice needs THREE, scene and camera, for example createThreeJuice({ THREE, scene, camera })')
  }
  const right = new THREE.Vector3()
  const up = new THREE.Vector3()
  const lookAlongCamera = () => {
    camera.updateMatrixWorld()
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
  }
  const onScreen = (x, y) => new THREE.Vector3().addScaledVector(right, x / pixelsPerUnit).addScaledVector(up, -y / pixelsPerUnit)

  const spotOf = (thing) => {
    if (thing?.isObject3D) return thing.getWorldPosition(new THREE.Vector3())
    return new THREE.Vector3(thing?.x ?? 0, thing?.y ?? 0, thing?.z ?? 0)
  }
  const place = ({ at, target, to, x, y }) => {
    const spot = spotOf(at ?? target ?? { x, y })
    if (!to) return { at: spot, to: null }
    lookAlongCamera()
    const way = spotOf(to).sub(spot)
    return { at: spot, to: { x: way.dot(right) * pixelsPerUnit, y: -way.dot(up) * pixelsPerUnit } }
  }

  const juice = createJuice(options, place)
  const maxShapes = options.maxShapes ?? 600
  const shapes = makeShapes(THREE, maxShapes, lift)
  const flash = makeFlash(THREE)
  const labels = makeLabels(THREE, font)
  scene.add(shapes.mesh, flash.mesh, labels.group)

  // Wrap your render call: juice.render(() => renderer.render(scene, camera))
  juice.render = (draw) => {
    const undo = []
    lookAlongCamera()
    shapes.begin()
    labels.begin()
    for (const shape of juice.shapes) {
      const spot = onScreen(shape.x ?? 0, shape.y ?? 0).add(shape.at)
      if (shape.kind === 'text') labels.add(shape, spot, pixelsPerUnit)
      else shapes.add(shape, spot, pixelsPerUnit)
    }
    shapes.end()
    labels.end()
    flash.set(juice.flash)
    try {
      for (const [target, look] of juice.looks) if (target?.isObject3D) undo.push(poseTarget(target, look))
      undo.push(poseCamera())
      return draw()
    } finally {
      for (const putBack of undo.reverse()) putBack()
    }
  }

  juice.dispose = () => {
    juice.clear()
    scene.remove(shapes.mesh, flash.mesh, labels.group)
    for (const part of [shapes, flash, labels]) part.dispose()
    for (const material of flats.values()) material.dispose()
  }

  function moveInWorld(object, way) {
    if (object.parent) {
      object.parent.updateWorldMatrix(true, false)
      way.applyMatrix3(new THREE.Matrix3().setFromMatrix4(object.parent.matrixWorld).invert())
    }
    object.position.add(way)
  }

  function poseCamera() {
    const { x, y, angle, zoom } = juice.camera
    const position = camera.position.clone()
    const quaternion = camera.quaternion.clone()
    const zoomBefore = camera.zoom
    moveInWorld(camera, onScreen(-x, -y))
    camera.rotateZ(angle)
    if (zoom !== 1) {
      camera.zoom *= zoom
      camera.updateProjectionMatrix()
    }
    return () => {
      camera.position.copy(position)
      camera.quaternion.copy(quaternion)
      if (camera.zoom !== zoomBefore) {
        camera.zoom = zoomBefore
        camera.updateProjectionMatrix()
      }
    }
  }

  const flats = new Map()
  function flatMaterial(color) {
    if (!flats.has(color)) flats.set(color, new THREE.MeshBasicMaterial({ color }))
    return flats.get(color)
  }

  function poseTarget(target, look) {
    const position = target.position.clone()
    const quaternion = target.quaternion.clone()
    const scale = target.scale.clone()
    const materials = []
    moveInWorld(target, onScreen(look.x, look.y))
    target.rotateZ(-look.angle)
    target.scale.multiply(new THREE.Vector3(look.scaleX, look.scaleY, look.scaleX))
    if (look.tintAlpha > 0.35) {
      target.traverse((part) => {
        if (!part.isMesh) return
        materials.push([part, part.material])
        part.material = flatMaterial(look.tint)
      })
    }
    return () => {
      target.position.copy(position)
      target.quaternion.copy(quaternion)
      target.scale.copy(scale)
      for (const [part, material] of materials) part.material = material
    }
  }

  return juice
}

// Clicks and taps in the game must pass straight through effects.
const ghost = (object, order) => Object.assign(object, { frustumCulled: false, renderOrder: order, raycast() {} })

function colorReader(THREE) {
  const known = new Map()
  return (hex) => {
    if (!known.has(hex)) known.set(hex, new THREE.Color(hex))
    return known.get(hex)
  }
}

// All circles, rings and rectangles are one draw call, however many there are.
function makeShapes(THREE, most, lift) {
  const read = colorReader(THREE)
  const card = new THREE.PlaneGeometry(1, 1)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = card.index
  geometry.setAttribute('position', card.attributes.position)
  const list = (size) => new THREE.InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage)
  const parts = { center: list(3), extent: list(2), spin: list(1), tint: list(4), look: list(3) }
  for (const [name, part] of Object.entries(parts)) geometry.setAttribute(name, part)
  const material = new THREE.ShaderMaterial({
    vertexShader: SHAPE_VERTEX,
    fragmentShader: SHAPE_PIXEL,
    uniforms: { lift: { value: lift } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
  const mesh = ghost(new THREE.Mesh(geometry, material), 1000)
  mesh.name = 'juicejar-shapes'
  let count = 0
  return {
    mesh,
    begin() { count = 0 },
    add({ kind, x = 0, y = 0, size = 0, width = size, height = size, thickness = 2, angle = 0, color = '#ffffff', alpha = 1 }, spot, scale) {
      const extra = kind === 'ring' ? thickness : 0
      const { r, g, b } = read(color)
      parts.center.setXYZ(count, spot.x, spot.y, spot.z)
      parts.extent.setXY(count, (width + extra) / scale, (height + extra) / scale)
      parts.spin.setX(count, -angle)
      parts.tint.setXYZW(count, r, g, b, alpha)
      const reach = (Math.hypot(x, y) + Math.max(width, height) / 2) / scale
      parts.look.setXYZ(count, KIND[kind] ?? 1, Math.max(0, width - extra) / Math.max(0.001, width + extra), reach)
      count++
    },
    end() {
      geometry.instanceCount = count
      mesh.visible = count > 0
      for (const part of Object.values(parts)) part.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

function makeFlash(THREE) {
  const read = colorReader(THREE)
  const uniforms = { color: { value: new THREE.Color() }, alpha: { value: 0 } }
  const geometry = new THREE.PlaneGeometry(1, 1)
  const material = new THREE.ShaderMaterial({
    vertexShader: FLASH_VERTEX,
    fragmentShader: FLASH_PIXEL,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  })
  const mesh = ghost(new THREE.Mesh(geometry, material), 1002)
  mesh.name = 'juicejar-flash'
  return {
    mesh,
    set({ color, alpha }) {
      mesh.visible = alpha > 0
      uniforms.color.value.copy(read(color))
      uniforms.alpha.value = alpha
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    },
  }
}

const LABEL_HEIGHT = 96
const MOST_LABELS = 60

function makeLabels(THREE, font) {
  const group = new THREE.Group()
  group.name = 'juicejar-labels'
  const drawings = new Map()
  let used = 0

  function drawingOf({ text, color = '#ffffff', outline }) {
    const key = [text, color, outline].join('|')
    if (!drawings.has(key)) {
      if (drawings.size >= MOST_LABELS) {
        const [oldest, old] = drawings.entries().next().value
        old.texture.dispose()
        drawings.delete(oldest)
      }
      const sheet = document.createElement('canvas')
      const ctx = sheet.getContext('2d')
      const style = `800 ${LABEL_HEIGHT}px ${font}`
      ctx.font = style
      sheet.width = Math.ceil(ctx.measureText(text).width + LABEL_HEIGHT * 0.6)
      sheet.height = Math.ceil(LABEL_HEIGHT * 1.5)
      Object.assign(ctx, { font: style, textAlign: 'center', textBaseline: 'middle', lineJoin: 'round', lineWidth: LABEL_HEIGHT * 0.22 })
      if (outline) {
        ctx.strokeStyle = outline
        ctx.strokeText(text, sheet.width / 2, sheet.height / 2)
      }
      ctx.fillStyle = color
      ctx.fillText(text, sheet.width / 2, sheet.height / 2)
      const texture = new THREE.CanvasTexture(sheet)
      texture.colorSpace = THREE.SRGBColorSpace
      drawings.set(key, { texture, width: sheet.width / LABEL_HEIGHT, height: sheet.height / LABEL_HEIGHT })
    }
    return drawings.get(key)
  }

  return {
    group,
    begin() { used = 0 },
    add(shape, spot, scale) {
      if (typeof document === 'undefined') return
      if (!group.children[used]) {
        group.add(ghost(new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false })), 1001))
      }
      const sprite = group.children[used++]
      const { texture, width, height } = drawingOf(shape)
      const size = Math.max(0.001, shape.size ?? 0) / scale
      if (sprite.material.map !== texture) {
        sprite.material.map = texture
        sprite.material.needsUpdate = true
      }
      sprite.material.opacity = shape.alpha ?? 1
      sprite.material.rotation = -(shape.angle ?? 0)
      sprite.position.copy(spot)
      sprite.scale.set(width * size, height * size, 1)
    },
    end() {
      group.children.forEach((sprite, i) => { sprite.visible = i < used })
    },
    dispose() {
      for (const { texture } of drawings.values()) texture.dispose()
      for (const sprite of group.children) sprite.material.dispose()
    },
  }
}
