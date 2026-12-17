import { EPS, add, sub, cross, dot, dist } from './vec.js'

export function signedArea(points) {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    sum += a.x * b.y - b.x * a.y
  }
  return sum / 2
}

export function area(points) {
  return Math.abs(signedArea(points))
}

export function centroid(points) {
  const a = signedArea(points)
  if (Math.abs(a) < EPS) {
    let x = 0
    let y = 0
    for (const p of points) {
      x += p.x
      y += p.y
    }
    return { x: x / points.length, y: y / points.length }
  }
  let cx = 0
  let cy = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const q = points[(i + 1) % points.length]
    const f = p.x * q.y - q.x * p.y
    cx += (p.x + q.x) * f
    cy += (p.y + q.y) * f
  }
  return { x: cx / (6 * a), y: cy / (6 * a) }
}

export function bounds(points) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of points) {
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}

export function perimeter(points) {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    sum += dist(points[i], points[(i + 1) % points.length])
  }
  return sum
}

export function reverse(points) {
  return points.slice().reverse()
}

export function ensureCCW(points) {
  return signedArea(points) < 0 ? reverse(points) : points.slice()
}

export function pointOnSegment(p, a, b, eps = EPS) {
  // 用点到线段的真实距离判断，不能用叉积绝对值：
  // 叉积 = 边长 × 垂距，短边会把容差放大成巨大的距离，
  // 使远离剪影的点也被误判为“在边界上”。
  const ab = sub(b, a)
  const lenSq = dot(ab, ab)
  if (lenSq <= EPS * EPS) return dist(p, a) <= eps
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / lenSq))
  const dx = p.x - (a.x + ab.x * t)
  const dy = p.y - (a.y + ab.y * t)
  return Math.hypot(dx, dy) <= eps
}

export function pointInPolygon(p, polygon, eps = EPS) {
  if (!polygon || polygon.length < 3) return false
  for (let i = 0; i < polygon.length; i++) {
    if (pointOnSegment(p, polygon[i], polygon[(i + 1) % polygon.length], eps)) {
      return true
    }
  }
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    const intersects = a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    if (intersects) inside = !inside
  }
  return inside
}

export function segmentsProperlyIntersect(a, b, c, d) {
  const r = sub(b, a)
  const s = sub(d, c)
  const rLen = Math.hypot(r.x, r.y)
  const sLen = Math.hypot(s.x, s.y)
  if (rLen <= EPS || sLen <= EPS) return false
  const denom = cross(r, s)
  // 叉积 = |r|·|s|·sinθ，除以边长后才是角度判据。
  if (Math.abs(denom) <= EPS * rLen * sLen) return false
  const qp = sub(c, a)
  const t = cross(qp, s) / denom
  const u = cross(qp, r) / denom
  // 端点接触不算相交；留出容差避免浮点误差把接触判成穿过。
  const margin = 1e-4
  return t > margin && t < 1 - margin && u > margin && u < 1 - margin
}

export function polygonInside(piece, container, eps = EPS) {
  if (!piece || piece.length < 3 || !container || container.length < 3) return false

  for (const p of piece) {
    if (!pointInPolygon(p, container, eps)) return false
  }

  // 边的中点与四分点也必须在内，防止穿过凹角后回到内部。
  for (let i = 0; i < piece.length; i++) {
    const a = piece[i]
    const b = piece[(i + 1) % piece.length]
    for (const t of [0.25, 0.5, 0.75]) {
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      if (!pointInPolygon(p, container, eps)) return false
    }
  }

  for (let i = 0; i < piece.length; i++) {
    const a = piece[i]
    const b = piece[(i + 1) % piece.length]
    for (let j = 0; j < container.length; j++) {
      const c = container[j]
      const d = container[(j + 1) % container.length]
      if (segmentsProperlyIntersect(a, b, c, d)) return false
    }
  }

  return true
}

function lineIntersection(s, e, a, b) {
  const d1 = cross(sub(b, a), sub(s, a))
  const d2 = cross(sub(b, a), sub(e, a))
  const denom = d1 - d2
  if (Math.abs(denom) < EPS) return { x: e.x, y: e.y }
  const t = d1 / denom
  return { x: s.x + (e.x - s.x) * t, y: s.y + (e.y - s.y) * t }
}

export function clipConvex(subject, clip) {
  if (!subject || subject.length < 3 || !clip || clip.length < 3) return []
  const clipPoly = ensureCCW(clip)
  let output = subject.slice()

  for (let i = 0; i < clipPoly.length; i++) {
    const a = clipPoly[i]
    const b = clipPoly[(i + 1) % clipPoly.length]
    const input = output
    output = []
    if (input.length === 0) break
    let s = input[input.length - 1]
    for (const e of input) {
      const eIn = cross(sub(b, a), sub(e, a)) >= -EPS
      const sIn = cross(sub(b, a), sub(s, a)) >= -EPS
      if (eIn) {
        if (!sIn) output.push(lineIntersection(s, e, a, b))
        output.push(e)
      } else if (sIn) {
        output.push(lineIntersection(s, e, a, b))
      }
      s = e
    }
  }
  return output
}

export function convexIntersectionArea(a, b) {
  if (!a || !b || a.length < 3 || b.length < 3) return 0
  const clipped = clipConvex(a, b)
  if (clipped.length < 3) return 0
  return area(clipped)
}

export function isConvex(points) {
  if (!points || points.length < 3) return false
  let sign = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    const c = points[(i + 2) % points.length]
    const v = cross(sub(b, a), sub(c, b))
    if (Math.abs(v) < EPS) continue
    const s = v > 0 ? 1 : -1
    if (sign === 0) sign = s
    else if (sign !== s) return false
  }
  return true
}

export function simplifyPolygon(points, eps = 1e-7) {
  if (!points || points.length < 3) return points ? points.slice() : []
  const cleaned = []
  for (const p of points) {
    const last = cleaned[cleaned.length - 1]
    if (!last || dist(last, p) > eps) cleaned.push({ x: p.x, y: p.y })
  }
  if (cleaned.length > 1 && dist(cleaned[0], cleaned[cleaned.length - 1]) <= eps) {
    cleaned.pop()
  }
  let changed = true
  while (changed && cleaned.length >= 3) {
    changed = false
    for (let i = 0; i < cleaned.length; i++) {
      const prev = cleaned[(i - 1 + cleaned.length) % cleaned.length]
      const curr = cleaned[i]
      const next = cleaned[(i + 1) % cleaned.length]
      const c = cross(sub(curr, prev), sub(next, curr))
      const d = dot(sub(curr, prev), sub(next, curr))
      if (Math.abs(c) <= eps && d >= -eps) {
        cleaned.splice(i, 1)
        changed = true
        break
      }
    }
  }
  return cleaned
}

export function transformPolygon(points, x, y, rotation, flipped) {
  const c = Math.cos(rotation)
  const s = Math.sin(rotation)
  const out = []
  for (const p of points) {
    const py = flipped ? -p.y : p.y
    out.push({ x: p.x * c - py * s + x, y: p.x * s + py * c + y })
  }
  return flipped ? out.reverse() : out
}

export function polygonEdges(points) {
  const edges = []
  for (let i = 0; i < points.length; i++) {
    edges.push([points[i], points[(i + 1) % points.length]])
  }
  return edges
}

export function edgeLength(edge) {
  return dist(edge[0], edge[1])
}

export function addPoints(a, b) {
  return a.map((p, i) => add(p, b[i]))
}
