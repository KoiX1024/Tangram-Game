import { area, bounds, ensureCCW, perimeter, simplifyPolygon } from './polygon.js'
import { PIECE_LIST, TOTAL_AREA, isValidPieceSet } from './pieces.js'
import { degToRad } from './vec.js'
import { judgeBoard } from './judge.js'

function toPoint(p) {
  if (Array.isArray(p)) return { x: Number(p[0]), y: Number(p[1]) }
  return { x: Number(p.x), y: Number(p.y) }
}

export function normalizePlacement(raw, index) {
  if (Array.isArray(raw)) {
    return {
      type: raw[0],
      x: Number(raw[1]),
      y: Number(raw[2]),
      rotation: degToRad(Number(raw[3] || 0)),
      flipped: !!raw[4],
      uid: raw[5] || `p${index}`,
    }
  }
  return {
    type: raw.type,
    x: Number(raw.x),
    y: Number(raw.y),
    rotation: degToRad(Number(raw.rotation || 0)),
    flipped: !!raw.flipped,
    uid: raw.uid || `p${index}`,
  }
}

export function normalizeLevel(raw) {
  if (!raw || !raw.id) throw new Error('关卡缺少 id')
  const outline = ensureCCW(simplifyPolygon(raw.outline.map(toPoint)))
  const solutions = (raw.solutions || []).map((solution, si) =>
    solution.map((p, i) => normalizePlacement(p, i)),
  )
  const startLayout = raw.startLayout
    ? raw.startLayout.map((p, i) => normalizePlacement(p, i))
    : null

  return {
    id: String(raw.id),
    title: raw.title || raw.id,
    chapter: Number(raw.chapter || 1),
    difficulty: Number(raw.difficulty || 1),
    par: Number(raw.par || 90),
    tags: Array.isArray(raw.tags) ? raw.tags.slice() : [],
    decor: raw.decor || null,
    outline,
    solutions,
    startLayout,
    bounds: bounds(outline),
    area: area(outline),
    perimeter: perimeter(outline),
  }
}

export function validateLevel(level) {
  const errors = []

  if (!level.outline || level.outline.length < 3) {
    errors.push('剪影至少需要 3 个顶点')
  } else if (Math.abs(area(level.outline) - TOTAL_AREA) > 0.3) {
    errors.push(`剪影面积应为 ${TOTAL_AREA}，实际为 ${area(level.outline).toFixed(6)}`)
  }

  if (!level.solutions || level.solutions.length === 0) {
    errors.push('至少需要一个解法')
  }

  for (let si = 0; si < (level.solutions || []).length; si++) {
    const solution = level.solutions[si]
    if (solution.length !== 7) {
      errors.push(`解法 ${si + 1} 不是 7 块`)
      continue
    }
    if (!isValidPieceSet(solution)) {
      errors.push(`解法 ${si + 1} 的拼块集合不正确`)
      continue
    }
    const pieces = solution.map((p, i) => ({
      ...p,
      uid: `s${si}-${p.type}-${i}`,
      zone: 'board',
    }))
    const result = judgeBoard(pieces, level)
    if (!result.win) {
      errors.push(`解法 ${si + 1} 无法覆盖剪影：${result.message}`)
    }
  }

  return { valid: errors.length === 0, errors }
}

export function solutionAsPieces(level, solutionIndex = 0) {
  const solution = level.solutions[solutionIndex] || []
  return solution.map((p, i) => ({
    ...p,
    uid: PIECE_LIST[i] ? PIECE_LIST[i].uid : `p${i}`,
    zone: 'board',
  }))
}
