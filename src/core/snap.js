import { AREA_EPS, DIST_EPS, angleDiff, degToRad, dist, dot, normalizeAngle, radToDeg, sub } from './vec.js'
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

const MIN_EDGE_OVERLAP = 0.05
const EPS_LEN = 1e-6

function targetEdges(outline, others) {
  const edges = []
  for (let k = 0; k < outline.length; k++) {
    edges.push({ P: outline[k], Q: outline[(k + 1) % outline.length], turn: 0 })
  }
  for (const poly of others) {
    for (let k = 0; k < poly.length; k++) {
      edges.push({ P: poly[k], Q: poly[(k + 1) % poly.length], turn: Math.PI })
    }
  }
  return edges
}

function alignedEdgePairs(poly, targets, tolDist, tolAngle) {
  const pairs = []
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i]
    const B = poly[(i + 1) % poly.length]
    const dir = Math.atan2(B.y - A.y, B.x - A.x)
    for (const { P, Q, turn } of targets) {
      const tdir = Math.atan2(Q.y - P.y, Q.x - P.x) + turn
      if (angleDiff(dir, tdir) > tolAngle) continue
      const L = dist(P, Q)
      if (L < EPS_LEN) continue
      const u = { x: (Q.x - P.x) / L, y: (Q.y - P.y) / L }
      const n = { x: -u.y, y: u.x }
      const pa = sub(A, P)
      const pb = sub(B, P)
      if (Math.abs(dot(pa, n)) > tolDist || Math.abs(dot(pb, n)) > tolDist) continue
      const ta = dot(pa, u)
      const tb = dot(pb, u)
      const overlap = Math.min(Math.max(ta, tb), L) - Math.max(Math.min(ta, tb), 0)
      if (overlap < MIN_EDGE_OVERLAP) continue
      pairs.push({
        i,
        P,
        n,
        rot: normalizeAngle(tdir - dir),
        mid: { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 },
      })
    }
  }
  return pairs
}

export function snapToEdges(piece, level, others, options = {}) {
  if (!level || !level.outline || level.outline.length < 3) return null
  const tolDist = options.tolDist != null ? options.tolDist : 0.09
  const tolAngle = options.tolAngle != null ? options.tolAngle : degToRad(3)
  const poly = piecePolygon(piece)
  const pairs = alignedEdgePairs(poly, targetEdges(level.outline, others), tolDist, tolAngle)
  if (pairs.length < 2) return null

  const c = { x: piece.x, y: piece.y }
  let best = null
  for (let a = 0; a < pairs.length; a++) {
    for (let b = a + 1; b < pairs.length; b++) {
      const p = pairs[a]
      const q = pairs[b]
      if (p.i === q.i) continue
      const det = p.n.x * q.n.y - p.n.y * q.n.x
      if (Math.abs(det) < 0.2) continue

      const delta = (p.rot + q.rot) / 2
      const rotateAboutC = (v) => {
        const d = sub(v, c)
        const cos = Math.cos(delta)
        const sin = Math.sin(delta)
        return { x: c.x + d.x * cos - d.y * sin, y: c.y + d.x * sin + d.y * cos }
      }
      const mp = rotateAboutC(p.mid)
      const mq = rotateAboutC(q.mid)
      const rp = dot(p.n, sub(p.P, mp))
      const rq = dot(q.n, sub(q.P, mq))
      const tx = (rp * q.n.y - p.n.y * rq) / det
      const ty = (p.n.x * rq - q.n.x * rp) / det
      const shift = Math.hypot(tx, ty)
      if (shift > 2 * tolDist) continue

      const candidate = {
        ...piece,
        x: piece.x + tx,
        y: piece.y + ty,
        rotation: piece.rotation + delta,
      }
      const candPoly = piecePolygon(candidate)
      if (!polygonInside(candPoly, level.outline, DIST_EPS)) continue
      if (overlapsOthers(candPoly, others)) continue
      const score = shift + Math.abs(delta)
      if (!best || score < best.score) {
        best = { x: candidate.x, y: candidate.y, rotation: candidate.rotation, flipped: !!piece.flipped, score }
      }
    }
  }

  if (!best) return null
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

  const edgeSnap = snapToEdges(piece, level, others, options)
  if (edgeSnap) {
    return edgeSnap
  }

  if (options.vertexSnap !== false) {
    const poly = piecePolygon({ ...piece, ...result })
    const targets = others.slice()
    if (level && level.outline) targets.push(level.outline)
    const vertexSnap = snapToVertices(poly, targets, options.vertexTol || 0.12)
    if (vertexSnap) {
      const moved = { ...result, x: result.x + vertexSnap.dx, y: result.y + vertexSnap.dy }
      if (isLegalPose(moved, piece, level, others)) {
        result.x = moved.x
        result.y = moved.y
      }
    }
  }

  if (options.grid && options.gridSize) {
    const gridded = {
      ...result,
      x: snapGrid(result.x, options.gridSize),
      y: snapGrid(result.y, options.gridSize),
    }
    if (isLegalPose(gridded, piece, level, others)) {
      result.x = gridded.x
      result.y = gridded.y
    }
  }

  return result
}

function isLegalPose(pose, piece, level, others) {
  if (!level || !level.outline) return true
  const poly = piecePolygon({ ...piece, ...pose })
  return polygonInside(poly, level.outline, DIST_EPS) && !overlapsOthers(poly, others)
}
