// 手工设计兔子姿势并输出该关卡剪影与解法（开发期调试用）。
import polygonClipping from 'polygon-clipping'
import { area, simplifyPolygon } from '../src/core/polygon.js'

const LOCAL = {
  large: [[0, 0], [2, 0], [0, 2]],
  medium: [[0, 0], [1, 1], [-1, 1]],
  small: [[0, 0], [1, 0], [0, 1]],
  square: [[0, 0], [1, 0], [1, 1], [0, 1]],
  parallelogram: [[0, 0], [1, 0], [2, 1], [1, 1]],
  parallelogramFlipped: [[0, 0], [1, 0], [2, -1], [1, -1]],
}

function rotate(points, turns) {
  let out = points.map((p) => ({ x: p[0], y: p[1] }))
  for (let i = 0; i < turns; i++) out = out.map((p) => ({ x: -p.y, y: p.x }))
  return out
}
function translate(points, tx, ty) {
  return points.map((p) => ({ x: p.x + tx, y: p.y + ty }))
}
function centroid(points) {
  const a = area(points)
  let cx = 0, cy = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length]
    const f = p.x * q.y - q.x * p.y
    cx += (p.x + q.x) * f
    cy += (p.y + q.y) * f
  }
  return { x: cx / (6 * a), y: cy / (6 * a) }
}
function union(polys) {
  const geoms = polys.map((p) => {
    const pts = simplifyPolygon(p)
    const r = pts.map((q) => [q.x, q.y])
    r.push([r[0][0], r[0][1]])
    return [r]
  })
  try {
    const u = polygonClipping.union(...geoms)
    if (u.length !== 1 || u[0].length !== 1) console.log('components', u.map(g=>area(g[0].slice(0,-1).map(p=>({x:p[0],y:p[1]}))).toFixed(2)))
    return u.length === 1 && u[0].length === 1
      ? simplifyPolygon(u[0][0].slice(0, -1).map((p) => ({ x: p[0], y: p[1] })))
      : null
  } catch (err) {
    return null
  }
}

// 兔子：左耳、右耳、头、脖子、身体、后腿、尾巴
const specs = [
  ['large', 0, 0, 0],
  ['large', 2, 2, 2],
  ['square', 0, 2, 0],
  ['small', 0, 3, 0],
  ['small', 2, 3, 1],
  ['parallelogram', 2, 0, 1],
  ['medium', -1, 3, 0],
]

const polys = specs.map(([type, x, y, turns]) => translate(rotate(LOCAL[type], turns), x, y))
polys.forEach((p,i)=>console.log(i, JSON.stringify(p.map(q=>[q.x,q.y]))));
const outline = union(polys)
if (!outline) {
  console.log('并集不是单一轮廓')
  process.exit(1)
}
console.log('area', area(outline).toFixed(4), 'vertices', outline.length)
console.log(JSON.stringify(outline.map((p) => [p.x, p.y])))
const solution = specs.map(([type, x, y, turns]) => {
  const poly = translate(rotate(LOCAL[type], turns), x, y)
  const c = centroid(poly)
  const base = type === 'medium' ? 45 : 0
  return [type, Number(c.x.toFixed(6)), Number(c.y.toFixed(6)), base + turns * 90, type === 'parallelogramFlipped' ? 1 : 0]
})
console.log('solution', JSON.stringify(solution))
