import { transformPolygon } from './polygon.js'

const S = Math.SQRT2

// 局部坐标以质心为原点，未旋转时：
// - 三角形直角边沿 +x / +y
// - 正方形轴对齐
// - 平行四边形短边沿 +x，长边沿 45°
export const TYPE_DEFS = {
  large: {
    type: 'large',
    label: '大三角',
    area: 2,
    canFlip: false,
    local: [
      { x: -2 / 3, y: -2 / 3 },
      { x: 4 / 3, y: -2 / 3 },
      { x: -2 / 3, y: 4 / 3 },
    ],
  },
  medium: {
    type: 'medium',
    label: '中三角',
    area: 1,
    canFlip: false,
    local: [
      { x: -S / 3, y: -S / 3 },
      { x: (2 * S) / 3, y: -S / 3 },
      { x: -S / 3, y: (2 * S) / 3 },
    ],
  },
  small: {
    type: 'small',
    label: '小三角',
    area: 0.5,
    canFlip: false,
    local: [
      { x: -1 / 3, y: -1 / 3 },
      { x: 2 / 3, y: -1 / 3 },
      { x: -1 / 3, y: 2 / 3 },
    ],
  },
  square: {
    type: 'square',
    label: '正方形',
    area: 1,
    canFlip: false,
    local: [
      { x: -0.5, y: -0.5 },
      { x: 0.5, y: -0.5 },
      { x: 0.5, y: 0.5 },
      { x: -0.5, y: 0.5 },
    ],
  },
  parallelogram: {
    type: 'parallelogram',
    label: '平行四边形',
    area: 1,
    canFlip: true,
    local: [
      { x: -1, y: -0.5 },
      { x: 0, y: -0.5 },
      { x: 1, y: 0.5 },
      { x: 0, y: 0.5 },
    ],
  },
}

export const PIECE_LIST = [
  { uid: 'large-1', type: 'large' },
  { uid: 'large-2', type: 'large' },
  { uid: 'medium-1', type: 'medium' },
  { uid: 'small-1', type: 'small' },
  { uid: 'small-2', type: 'small' },
  { uid: 'square-1', type: 'square' },
  { uid: 'parallelogram-1', type: 'parallelogram' },
]

export const TOTAL_AREA = 8

export function typeDef(type) {
  return TYPE_DEFS[type]
}

export function maxRadius(type) {
  const def = TYPE_DEFS[type]
  let r = 0
  for (const p of def.local) {
    const d = Math.hypot(p.x, p.y)
    if (d > r) r = d
  }
  return r
}

export function piecePolygon(piece) {
  const def = TYPE_DEFS[piece.type]
  if (!def) return []
  const flipped = !!piece.flipped && def.canFlip
  return transformPolygon(def.local, piece.x, piece.y, piece.rotation || 0, flipped)
}

export function localPolygon(type) {
  return TYPE_DEFS[type].local
}

export function countTypes(pieces) {
  const counts = { large: 0, medium: 0, small: 0, square: 0, parallelogram: 0 }
  for (const p of pieces) {
    if (counts[p.type] != null) counts[p.type] += 1
  }
  return counts
}

export function isValidPieceSet(pieces) {
  const counts = countTypes(pieces)
  return (
    counts.large === 2 &&
    counts.medium === 1 &&
    counts.small === 2 &&
    counts.square === 1 &&
    counts.parallelogram === 1
  )
}
