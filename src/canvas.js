// Draws JuiceJar effects on a normal 2D canvas.
import { createJuice } from './core.js'

const FULL_TURN = Math.PI * 2

export function createCanvasJuice({ background, font = 'system-ui, sans-serif', ...options } = {}) {
  const juice = createJuice(options)
  let sheet

  // Wrap your game's drawing: juice.draw(ctx, () => { ...draw everything... })
  juice.draw = (ctx, drawGame) => {
    const scale = ctx.getTransform().a || 1
    const width = ctx.canvas.width / scale
    const height = ctx.canvas.height / scale
    const { x, y, angle, zoom } = juice.camera
    if (background) fillScreen(background, 1)
    ctx.save()
    try {
      ctx.translate(width / 2 + x, height / 2 + y)
      ctx.rotate(angle)
      ctx.scale(zoom, zoom)
      ctx.translate(-width / 2, -height / 2)
      drawGame?.(ctx)
      for (const shape of juice.shapes) drawShape(ctx, shape, font)
    } finally {
      ctx.restore()
    }
    if (juice.flash.alpha > 0) fillScreen(juice.flash.color, juice.flash.alpha)

    function fillScreen(color, alpha) {
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = color
      ctx.fillRect(0, 0, width, height)
      ctx.restore()
    }
  }

  // Draw one thing that effects can move, squash or tint. Inside drawSprite, 0,0 is x,y.
  juice.sprite = (ctx, target, x, y, drawSprite) => {
    const look = juice.look(target)
    const pose = (to) => {
      to.translate(x + look.x, y + look.y)
      to.rotate(look.angle)
      to.scale(look.scaleX, look.scaleY)
    }
    ctx.save()
    if (look.tintAlpha > 0) {
      const { width, height } = ctx.canvas
      const paper = blankSheet(width, height)
      paper.setTransform(ctx.getTransform())
      pose(paper)
      drawSprite(paper)
      paper.setTransform(1, 0, 0, 1, 0, 0)
      paper.globalCompositeOperation = 'source-atop'
      paper.globalAlpha = look.tintAlpha
      paper.fillStyle = look.tint
      paper.fillRect(0, 0, width, height)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(sheet, 0, 0)
    } else {
      pose(ctx)
      drawSprite(ctx)
    }
    ctx.restore()
  }

  function blankSheet(width, height) {
    sheet ??= typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : document.createElement('canvas')
    if (sheet.width !== width) sheet.width = width
    if (sheet.height !== height) sheet.height = height
    const paper = sheet.getContext('2d')
    paper.setTransform(1, 0, 0, 1, 0, 0)
    paper.globalCompositeOperation = 'source-over'
    paper.globalAlpha = 1
    paper.clearRect(0, 0, width, height)
    return paper
  }

  return juice
}

function drawShape(ctx, shape, font) {
  const { at, kind, x = 0, y = 0, size = 0, angle = 0, color = '#ffffff', alpha = 1 } = shape
  const width = Math.max(0, shape.width ?? size)
  const height = Math.max(0, shape.height ?? size)
  if (alpha <= 0) return
  ctx.save()
  ctx.translate(at.x + x, at.y + y)
  ctx.rotate(angle)
  ctx.globalAlpha *= Math.min(1, alpha)
  ctx.fillStyle = color
  if (kind === 'rect') {
    ctx.fillRect(-width / 2, -height / 2, width, height)
  } else if (kind === 'text') {
    ctx.font = `800 ${size}px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (shape.outline) {
      ctx.strokeStyle = shape.outline
      ctx.lineWidth = size * 0.22
      ctx.lineJoin = 'round'
      ctx.strokeText(shape.text, 0, 0)
    }
    ctx.fillText(shape.text, 0, 0)
  } else {
    ctx.beginPath()
    ctx.ellipse(0, 0, width / 2, height / 2, 0, 0, FULL_TURN)
    if (kind === 'ring') {
      ctx.strokeStyle = color
      ctx.lineWidth = Math.max(0, shape.thickness ?? 2)
      ctx.stroke()
    } else {
      ctx.fill()
    }
  }
  ctx.restore()
}
