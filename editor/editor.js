import polygonClipping from 'polygon-clipping'
import { RAW_LEVELS } from '../src/data/levels.js'
import { PIECE_LIST, piecePolygon, typeDef } from '../src/core/pieces.js'
import { bounds, pointInPolygon } from '../src/core/polygon.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'
import { pieceColor } from '../src/render/palette.js'

const canvas = document.getElementById('canvas')
const ctx = canvas.getContext('2d')
const statusEl = document.getElementById('status')
const jsonEl = document.getElementById('json')

const state = {
  id: '',
  title: '',
  chapter: 1,
  difficulty: 1,
  par: 90,
  outline: null,
  pieces: [],
  selected: null,
  scale: 40,
  originX: 0,
  originY: 0,
  drag: null,
}

function radToDeg(rad) {
  return (rad * 180) / Math.PI
}

function degToRad(deg) {
  return (deg * Math.PI) / 180
}

function setStatus(text, kind) {
  statusEl.textContent = text
  statusEl.className = `status ${kind || ''}`
}

function blankPieces() {
  return PIECE_LIST.map((p, i) => ({
    uid: p.uid,
    type: p.type,
    x: (i % 4) * 2.2,
    y: Math.floor(i / 4) * 2.2,
    rotation: 0,
    flipped: false,
  }))
}

function loadLevel(raw) {
  const level = normalizeLevel(raw)
  state.id = level.id
  state.title = level.title
  state.chapter = level.chapter
  state.difficulty = level.difficulty
  state.par = level.par
  state.outline = level.outline.map((p) => ({ x: p.x, y: p.y }))
  const solution = level.solutions[0]
  state.pieces = solution
    ? solution.map((p, i) => ({
        uid: PIECE_LIST[i] ? PIECE_LIST[i].uid : `p${i}`,
        type: p.type,
        x: p.x,
        y: p.y,
        rotation: p.rotation,
        flipped: !!p.flipped,
      }))
    : blankPieces()
  state.selected = null
  syncFields()
  fit()
  render()
  refreshJson()
}

function syncFields() {
  document.getElementById('f-id').value = state.id
  document.getElementById('f-title').value = state.title
  document.getElementById('f-chapter').value = String(state.chapter)
  document.getElementById('f-difficulty').value = String(state.difficulty)
  document.getElementById('f-par').value = String(state.par)
}

function readFields() {
  state.id = document.getElementById('f-id').value.trim() || 'ch1-01'
  state.title = document.getElementById('f-title').value.trim() || state.id
  state.chapter = Number(document.getElementById('f-chapter').value)
  state.difficulty = Number(document.getElementById('f-difficulty').value)
  state.par = Number(document.getElementById('f-par').value) || 90
}

function toRaw() {
  return {
    id: state.id,
    title: state.title,
    chapter: state.chapter,
    difficulty: state.difficulty,
    par: state.par,
    outline: state.outline
      ? state.outline.map((p) => [Number(p.x.toFixed(6)), Number(p.y.toFixed(6))])
      : [],
    solutions: [
      state.pieces.map((p) => [
        p.type,
        Number(p.x.toFixed(6)),
        Number(p.y.toFixed(6)),
        Number(radToDeg(p.rotation).toFixed(4)),
        p.flipped ? 1 : 0,
      ]),
    ],
  }
}

function refreshJson() {
  jsonEl.value = JSON.stringify(toRaw(), null, 2)
}

function fit() {
  const rect = canvas.getBoundingClientRect()
  canvas.width = Math.max(1, Math.round(rect.width))
  canvas.height = Math.max(1, Math.round(rect.height))
  const points = state.outline
    ? state.outline.slice()
    : state.pieces.reduce((out, p) => out.concat(piecePolygon(p)), [])
  if (!points.length) return
  const b = bounds(points)
  const pad = 48
  state.scale = Math.min(
    (rect.width - pad * 2) / Math.max(0.5, b.width),
    (rect.height - pad * 2) / Math.max(0.5, b.height),
  )
  if (!Number.isFinite(state.scale) || state.scale <= 0) state.scale = 40
  state.originX = rect.width / 2 - (b.minX + b.width / 2) * state.scale
  state.originY = rect.height / 2 - (b.minY + b.height / 2) * state.scale
}

function toScreen(p) {
  return { x: state.originX + p.x * state.scale, y: state.originY + p.y * state.scale }
}

function toWorld(p) {
  return { x: (p.x - state.originX) / state.scale, y: (p.y - state.originY) / state.scale }
}

function trace(points) {
  ctx.beginPath()
  points.forEach((p, i) => {
    const s = toScreen(p)
    if (i === 0) ctx.moveTo(s.x, s.y)
    else ctx.lineTo(s.x, s.y)
  })
  ctx.closePath()
}

function render() {
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#0b0c0f'
  ctx.fillRect(0, 0, w, h)

  if (state.outline) {
    trace(state.outline)
    ctx.fillStyle = '#1b1e24'
    ctx.fill()
    ctx.strokeStyle = '#3a404b'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }

  for (const piece of state.pieces) {
    const selected = piece.uid === state.selected
    trace(piecePolygon(piece))
    ctx.fillStyle = selected ? '#e0a458' : pieceColor(piece)
    ctx.fill()
    ctx.strokeStyle = selected ? '#f0b96f' : '#4a515e'
    ctx.lineWidth = selected ? 2 : 1
    ctx.stroke()
  }
}

function pointerPos(ev) {
  const rect = canvas.getBoundingClientRect()
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top }
}

canvas.addEventListener('pointerdown', (ev) => {
  const p = pointerPos(ev)
  const world = toWorld(p)
  let hit = null
  for (const piece of state.pieces.slice().reverse()) {
    if (pointInPolygon(world, piecePolygon(piece), 0.01)) {
      hit = piece
      break
    }
  }
  state.selected = hit ? hit.uid : null
  if (hit) {
    state.drag = {
      uid: hit.uid,
      dx: hit.x - world.x,
      dy: hit.y - world.y,
    }
    canvas.setPointerCapture(ev.pointerId)
  }
  document.getElementById('flip').disabled = !hit || hit.type !== 'parallelogram'
  render()
})

canvas.addEventListener('pointermove', (ev) => {
  if (!state.drag) return
  const piece = state.pieces.find((p) => p.uid === state.drag.uid)
  if (!piece) return
  const world = toWorld(pointerPos(ev))
  piece.x = world.x + state.drag.dx
  piece.y = world.y + state.drag.dy
  render()
  refreshJson()
})

const stopDrag = () => {
  state.drag = null
}
canvas.addEventListener('pointerup', stopDrag)
canvas.addEventListener('pointercancel', stopDrag)

function selectedPiece() {
  return state.pieces.find((p) => p.uid === state.selected) || null
}

document.getElementById('rot-left').addEventListener('click', () => {
  const piece = selectedPiece()
  if (!piece) return
  piece.rotation -= degToRad(15)
  render()
  refreshJson()
})

document.getElementById('rot-right').addEventListener('click', () => {
  const piece = selectedPiece()
  if (!piece) return
  piece.rotation += degToRad(15)
  render()
  refreshJson()
})

document.getElementById('flip').addEventListener('click', () => {
  const piece = selectedPiece()
  if (!piece || !typeDef(piece.type).canFlip) return
  piece.flipped = !piece.flipped
  render()
  refreshJson()
})

document.getElementById('to-tray').addEventListener('click', () => {
  const piece = selectedPiece()
  if (!piece) return
  const i = Math.max(0, PIECE_LIST.findIndex((p) => p.uid === piece.uid))
  piece.x = (i % 4) * 2.2
  piece.y = Math.floor(i / 4) * 2.2
  piece.rotation = 0
  piece.flipped = false
  render()
  refreshJson()
})

document.getElementById('clear-outline').addEventListener('click', () => {
  state.outline = null
  fit()
  render()
  refreshJson()
})

document.getElementById('make-outline').addEventListener('click', () => {
  readFields()
  const ring = (poly) => {
    const pts = poly.map((p) => [p.x, p.y])
    pts.push([pts[0][0], pts[0][1]])
    return [pts]
  }
  const result = polygonClipping.union(...state.pieces.map((p) => ring(piecePolygon(p))))
  if (!result || result.length !== 1 || result[0].length !== 1) {
    setStatus('并集不是单个无孔多边形：检查拼块是否相连或留有空洞', 'err')
    return
  }
  state.outline = result[0][0].slice(0, -1).map((p) => ({ x: p[0], y: p[1] }))
  fit()
  render()
  refreshJson()
  validate()
})

document.getElementById('validate').addEventListener('click', validate)

function validate() {
  readFields()
  const raw = toRaw()
  try {
    const level = normalizeLevel(raw)
    const result = validateLevel(level)
    if (result.valid) setStatus('校验通过：剪影面积 8，7 块拼块可完全覆盖', 'ok')
    else setStatus(`校验失败：\n${result.errors.join('\n')}`, 'err')
  } catch (err) {
    setStatus(`校验失败：${err.message}`, 'err')
  }
}

document.getElementById('copy').addEventListener('click', async () => {
  refreshJson()
  try {
    await navigator.clipboard.writeText(jsonEl.value)
    setStatus('已复制到剪贴板', 'ok')
  } catch (err) {
    jsonEl.select()
    setStatus('无法自动复制，已选中文本，请手动复制', 'err')
  }
})

document.getElementById('new-level').addEventListener('click', () => {
  state.id = `ch1-${String(RAW_LEVELS.length + 1).padStart(2, '0')}`
  state.title = '新关卡'
  state.outline = null
  state.pieces = blankPieces()
  state.selected = null
  syncFields()
  fit()
  render()
  refreshJson()
  setStatus('已创建空白关卡，摆放 7 块后点击「生成剪影」')
})

const CACHE_KEY = 'tangram.editor.draft.v1'
document.getElementById('save-local').addEventListener('click', () => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(toRaw()))
    setStatus('已保存到浏览器本地（开发机）', 'ok')
  } catch (err) {
    setStatus('保存失败', 'err')
  }
})

function buildLevelList() {
  const container = document.getElementById('levels')
  container.innerHTML = ''
  RAW_LEVELS.forEach((raw, index) => {
    const button = document.createElement('button')
    button.textContent = `${String(index + 1).padStart(2, '0')} · ${raw.title}`
    button.addEventListener('click', () => {
      Array.from(container.children).forEach((child) => child.classList.remove('active'))
      button.classList.add('active')
      loadLevel(raw)
    })
    container.appendChild(button)
  })
}

window.addEventListener('resize', () => {
  fit()
  render()
})

buildLevelList()
try {
  const draft = localStorage.getItem(CACHE_KEY)
  if (draft) loadLevel(JSON.parse(draft))
  else loadLevel(RAW_LEVELS[0])
} catch (err) {
  loadLevel(RAW_LEVELS[0])
}
