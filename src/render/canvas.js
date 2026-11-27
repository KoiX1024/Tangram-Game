import { TYPE_DEFS } from '../core/pieces.js'
import { bounds, pointInPolygon } from '../core/polygon.js'
import { lighten, pieceColor } from './palette.js'

const COLORS = {
  bg: '#0E0F12',
  board: '#101217',
  silhouette: '#1B1E24',
  silhouetteStroke: '#2C313B',
  tray: '#0B0C0F',
  trayLine: '#1E2229',
  pieceStroke: '#4A515E',
  accent: '#E0A458',
  success: '#6FB3A8',
  grid: 'rgba(255, 255, 255, 0.045)',
}

function tracePolygon(ctx, points, center, scale, rotation, flipped) {
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  ctx.beginPath()
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const py = flipped ? -p.y : p.y
    const x = center.x + (p.x * cos - py * sin) * scale
    const y = center.y + (p.x * sin + py * cos) * scale
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

function traceWorldPolygon(ctx, points, toScreen) {
  ctx.beginPath()
  for (let i = 0; i < points.length; i++) {
    const p = toScreen(points[i])
    if (i === 0) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  }
  ctx.closePath()
}

export class GameRenderer {
  constructor(canvas, session) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.session = session
    this.level = session.level
    this.width = 0
    this.height = 0
    this.dpr = 1
    this.zoom = 1
    this.panX = 0
    this.panY = 0
    this.fitScale = 1
    this.scale = 1
    this.originX = 0
    this.originY = 0
    this.boardRect = { x: 0, y: 0, w: 0, h: 0 }
    this.trayRect = { x: 0, y: 0, w: 0, h: 0 }
    this.slots = []
    this.outlineBounds = bounds(this.level.outline)
    this.frame = null
    this.winStartedAt = 0
    this.onResize = () => this.resize()
    window.addEventListener('resize', this.onResize)
    window.addEventListener('orientationchange', this.onResize)
    this.resize()
  }

  destroy() {
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('orientationchange', this.onResize)
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = null
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect()
    const width = Math.max(1, rect.width || this.canvas.clientWidth || 320)
    const height = Math.max(1, rect.height || this.canvas.clientHeight || 480)
    this.width = width
    this.height = height
    this.dpr = Math.min(
      window.devicePixelRatio || 1,
      1.5,
      Math.sqrt(2000000 / (width * height)),
    )
    this.canvas.width = Math.round(width * this.dpr)
    this.canvas.height = Math.round(height * this.dpr)
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    this.computeLayout()
    this.requestRender()
  }

  computeLayout() {
    const trayH = this.width < 560 ? 136 : 112
    this.boardRect = { x: 0, y: 0, w: this.width, h: this.height - trayH }
    this.trayRect = { x: 0, y: this.height - trayH, w: this.width, h: trayH }

    const pad = Math.max(18, Math.min(36, this.width * 0.05))
    const bw = Math.max(0.1, this.outlineBounds.width)
    const bh = Math.max(0.1, this.outlineBounds.height)
    this.fitScale = Math.min(
      (this.boardRect.w - pad * 2) / bw,
      (this.boardRect.h - pad * 2) / bh,
    )
    if (!Number.isFinite(this.fitScale) || this.fitScale <= 0) this.fitScale = 20
    this.scale = this.fitScale * this.zoom

    const bcx = this.outlineBounds.minX + bw / 2
    const bcy = this.outlineBounds.minY + bh / 2
    this.originX = this.boardRect.x + this.boardRect.w / 2 - bcx * this.scale + this.panX
    this.originY = this.boardRect.y + this.boardRect.h / 2 - bcy * this.scale + this.panY

    this.slots = this.computeSlots()
  }

  computeSlots() {
    const cols = this.width < 560 ? 4 : 7
    const rows = Math.ceil(7 / cols)
    const cellW = this.trayRect.w / cols
    const cellH = this.trayRect.h / rows
    const slots = []
    for (let i = 0; i < 7; i++) {
      const row = Math.floor(i / cols)
      const col = i % cols
      const countInRow = row === rows - 1 ? 7 - row * cols : cols
      const rowOffset = (this.trayRect.w - countInRow * cellW) / 2
      slots.push({
        x: this.trayRect.x + rowOffset + cellW * (col + 0.5),
        y: this.trayRect.y + cellH * (row + 0.5),
        w: cellW,
        h: cellH,
        size: Math.min(cellW, cellH) * 0.82,
      })
    }
    return slots
  }

  resetView() {
    this.zoom = 1
    this.panX = 0
    this.panY = 0
    this.computeLayout()
    this.requestRender()
  }

  zoomAt(screenX, screenY, factor) {
    const before = this.screenToWorld({ x: screenX, y: screenY })
    this.zoom = Math.max(0.6, Math.min(4, this.zoom * factor))
    this.scale = this.fitScale * this.zoom
    const bcx = this.outlineBounds.minX + this.outlineBounds.width / 2
    const bcy = this.outlineBounds.minY + this.outlineBounds.height / 2
    const baseX = this.boardRect.x + this.boardRect.w / 2 - bcx * this.scale
    const baseY = this.boardRect.y + this.boardRect.h / 2 - bcy * this.scale
    this.panX = screenX - before.x * this.scale - baseX
    this.panY = screenY - before.y * this.scale - baseY
    this.computeLayout()
    this.requestRender()
  }

  panBy(dx, dy) {
    this.panX += dx
    this.panY += dy
    this.computeLayout()
    this.requestRender()
  }

  worldToScreen(p) {
    return {
      x: this.originX + p.x * this.scale,
      y: this.originY + p.y * this.scale,
    }
  }

  screenToWorld(p) {
    return {
      x: (p.x - this.originX) / this.scale,
      y: (p.y - this.originY) / this.scale,
    }
  }

  // 所有托盘拼板共用同一比例，保留大 / 中 / 小的真实尺寸关系。
  // 最大拼板（大三角、平行四边形）跨 2 个世界单位。
  trayScaleFor(piece) {
    const slot = this.slots[piece.trayIndex] || this.slots[0]
    return Math.max(4, Math.min(slot.size / 2.2, this.fitScale * 0.78))
  }

  getPieceTransform(piece) {
    if (piece.zone === 'tray') {
      const slot = this.slots[piece.trayIndex] || this.slots[0]
      return {
        x: slot ? slot.x : this.width / 2,
        y: slot ? slot.y : this.height - 60,
        scale: this.trayScaleFor(piece),
        rotation: piece.rotation,
        flipped: piece.flipped,
      }
    }
    const p = this.worldToScreen(piece)
    return {
      x: p.x,
      y: p.y,
      scale: this.scale,
      rotation: piece.rotation,
      flipped: piece.flipped,
    }
  }

  pieceScreenPolygon(piece) {
    const t = this.getPieceTransform(piece)
    const def = TYPE_DEFS[piece.type]
    const cos = Math.cos(t.rotation)
    const sin = Math.sin(t.rotation)
    const pts = []
    for (const p of def.local) {
      const py = t.flipped ? -p.y : p.y
      pts.push({
        x: t.x + (p.x * cos - py * sin) * t.scale,
        y: t.y + (p.x * sin + py * cos) * t.scale,
      })
    }
    return pts
  }

  hitTest(x, y) {
    const sorted = this.session.pieces.slice().sort((a, b) => b.z - a.z)
    for (const piece of sorted) {
      if (pointInPolygon({ x, y }, this.pieceScreenPolygon(piece), 0.5)) return piece
    }
    return null
  }

  requestRender() {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = null
      this.render()
    })
  }

  render() {
    const ctx = this.ctx
    ctx.clearRect(0, 0, this.width, this.height)
    ctx.fillStyle = COLORS.bg
    ctx.fillRect(0, 0, this.width, this.height)

    this.drawBoard(ctx)
    this.drawGrid(ctx)
    this.drawSilhouette(ctx)
    this.drawTray(ctx)
    this.drawPieces(ctx)
    this.drawWinPulse(ctx)
  }

  drawBoard(ctx) {
    const r = this.boardRect
    ctx.fillStyle = COLORS.board
    ctx.fillRect(r.x, r.y, r.w, r.h)
  }

  drawGrid(ctx) {
    if (!this.session.settings.grid) return
    const b = this.outlineBounds
    const step = 0.25
    ctx.save()
    ctx.strokeStyle = COLORS.grid
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = Math.ceil(b.minX / step) * step; x <= b.maxX; x += step) {
      const p = this.worldToScreen({ x, y: b.minY })
      const q = this.worldToScreen({ x, y: b.maxY })
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
    }
    for (let y = Math.ceil(b.minY / step) * step; y <= b.maxY; y += step) {
      const p = this.worldToScreen({ x: b.minX, y })
      const q = this.worldToScreen({ x: b.maxX, y })
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(q.x, q.y)
    }
    ctx.stroke()
    ctx.restore()
  }

  drawSilhouette(ctx) {
    const toScreen = (p) => this.worldToScreen(p)
    ctx.save()
    traceWorldPolygon(ctx, this.level.outline, toScreen)
    ctx.fillStyle = COLORS.silhouette
    ctx.fill()
    ctx.strokeStyle = COLORS.silhouetteStroke
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.restore()
  }

  drawTray(ctx) {
    const r = this.trayRect
    ctx.save()
    ctx.fillStyle = COLORS.tray
    ctx.fillRect(r.x, r.y, r.w, r.h)
    ctx.strokeStyle = COLORS.trayLine
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(r.x, r.y + 0.5)
    ctx.lineTo(r.x + r.w, r.y + 0.5)
    ctx.stroke()
    ctx.restore()
  }

  drawPieces(ctx) {
    const pieces = this.session.pieces.slice().sort((a, b) => a.z - b.z)
    for (const piece of pieces) {
      this.drawPiece(ctx, piece)
    }
  }

  drawPiece(ctx, piece) {
    const t = this.getPieceTransform(piece)
    const def = TYPE_DEFS[piece.type]
    const selected = piece.uid === this.session.selectedUid
    const isBoard = piece.zone === 'board'

    ctx.save()
    if (selected) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
      ctx.shadowBlur = 16
      ctx.shadowOffsetY = 5
    } else if (isBoard) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
      ctx.shadowBlur = 8
      ctx.shadowOffsetY = 3
    }

    const color = pieceColor(piece)
    tracePolygon(ctx, def.local, t, t.scale, t.rotation, t.flipped)
    ctx.fillStyle = selected ? lighten(color, 0.24) : color
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0

    ctx.strokeStyle = selected ? COLORS.accent : COLORS.pieceStroke
    ctx.lineWidth = selected ? 2.2 : 1.1
    ctx.stroke()

    if (piece.type === 'parallelogram' && piece.flipped) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)'
      ctx.fill()
    }
    ctx.restore()
  }

  drawWinPulse(ctx) {
    if (!this.session.won) return
    if (!this.winStartedAt) this.winStartedAt = performance.now()
    const elapsed = performance.now() - this.winStartedAt
    if (elapsed > 1400) return
    const t = elapsed / 1400
    const alpha = Math.sin(t * Math.PI) * 0.9
    ctx.save()
    traceWorldPolygon(ctx, this.level.outline, (p) => this.worldToScreen(p))
    ctx.strokeStyle = `rgba(111, 179, 168, ${alpha})`
    ctx.lineWidth = 3 + Math.sin(t * Math.PI) * 2
    ctx.stroke()
    ctx.restore()
    this.requestRender()
  }
}
