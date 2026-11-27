import { AREA_EPS, DIST_EPS, angleDiff, degToRad, dist, radToDeg } from './vec.js'
import { convexIntersectionArea, polygonInside } from './polygon.js'
import { piecePolygon, typeDef } from './pieces.js'

export function snapRotation(rad, options = {}) {
  const stepDeg = options.stepDeg || 15
  const magnetDeg = options.magnetDeg != null ? options.magnetDeg : 4
  const deg = radToDeg(rad)
  const nearest = Math.round(deg / stepDeg) * stepDeg
  if (Math.abs(deg - nearest) <= magnetDeg) return degToRad(nearest)
  return rad
}

function overlapsOthers(poly, others) {
  for (const other of others) {
    if (convexIntersectionArea(poly, other) > AREA_EPS) return true
  }
  return false
}

export function snapToSolution(piece, level, others, options = {}) {
  if (!level || !level.solutions || !level.solutions.length) return null
  const tolDist = options.tolDist != null ? options.tolDist : 0.08
  const tolAngle = options.tolAngle != null ? options.tolAngle : degToRad(3)
  const def = typeDef(piece.type)
  let best = null

  for (const solution of level.solutions) {
    for (const target of solution) {
      if (target.type !== piece.type) continue
      if (def.canFlip && !!target.flipped !== !!piece.flipped) continue
      const d = dist(piece, target)
      const a = angleDiff(piece.rotation, target.rotation)
      if (d > tolDist || a > tolAngle) continue
      if (!best || d + a * 0.2 < best.score) {
        best = { x: target.x, y: target.y, rotation: target.rotation, flipped: !!target.flipped, score: d + a * 0.2 }
      }
    }
  }

  if (!best) return null
  const candidate = { ...piece, x: best.x, y: best.y, rotation: best.rotation, flipped: best.flipped }
  const poly = piecePolygon(candidate)
  if (!polygonInside(poly, level.outline, DIST_EPS)) return null
  if (overlapsOthers(poly, others)) return null
  return { x: best.x, y: best.y, rotation: best.rotation, flipped: best.flipped }
}

export function snapToVertices(piecePoly, others, tol) {
  let best = null
  for (const p of piecePoly) {
    for (const other of others) {
      for (const q of other) {
        const d = dist(p, q)
        if (d <= tol && (!best || d < best.d)) {
          best = { d, dx: q.x - p.x, dy: q.y - p.y }
        }
      }
    }
  }
  return best ? { dx: best.dx, dy: best.dy } : null
}

export function snapGrid(value, size) {
  if (!size) return value
  return Math.round(value / size) * size
}

export function applySnap(piece, level, others, options = {}) {
  const result = {
    x: piece.x,
    y: piece.y,
    rotation: piece.rotation,
    flipped: piece.flipped,
  }

  if (options.snap === false) return result

  result.rotation = snapRotation(piece.rotation, options)

  const solutionSnap = snapToSolution({ ...piece, rotation: result.rotation }, level, others, options)
  if (solutionSnap) {
    return solutionSnap
  }

  if (options.vertexSnap !== false) {
    const poly = piecePolygon({ ...piece, ...result })
    const targets = others.slice()
    if (level && level.outline) targets.push(level.outline)
    const vertexSnap = snapToVertices(poly, targets, options.vertexTol || 0.12)
    if (vertexSnap) {
      result.x += vertexSnap.dx
      result.y += vertexSnap.dy
    }
  }

  if (options.grid && options.gridSize) {
    result.x = snapGrid(result.x, options.gridSize)
    result.y = snapGrid(result.y, options.gridSize)
  }

  return result
}
