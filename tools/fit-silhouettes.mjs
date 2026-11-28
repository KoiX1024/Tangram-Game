// 开发期：把动物剪影（tools/reference/silhouettes/*.svg）拟合为 7 块七巧板的并集。
// 做法：
//   1. 把 SVG 栅格化为目标（面积归一到 8，与 7 块总面积一致）。
//   2. 束搜索逐块放置：每块都与已放块沿整条边贴合（接触长度 > 0），不重叠，
//      因此并集始终是连通的单一多边形；最终用 polygon-clipping 校验无孔洞。
//   3. 按覆盖率与超出面积打分，输出 outline 与解法。
// 用法：
//   node tools/fit-silhouettes.mjs            # 全部 100 个动物
//   node tools/fit-silhouettes.mjs 猫 狗      # 只重算指定动物（合并进已有结果）

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import polygonClipping from 'polygon-clipping'

import { TYPE_DEFS, TOTAL_AREA } from '../src/core/pieces.js'
import { area, convexIntersectionArea, ensureCCW } from '../src/core/polygon.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SIL_DIR = join(root, 'tools', 'reference', 'silhouettes')
const OUT = join(root, 'tools', 'reference', 'fitted-levels.json')
const CARD = join(root, 'card.txt')

const PI = Math.PI
const ROT_STEP = PI / 4
const CELL = 0.1
const MARGIN = 1
const BEAM = Number(process.env.BEAM || 600)
const S_VALUES = [0, 0.25, 0.5, 0.75, 1]
const TYPES = ['large', 'medium', 'small', 'square', 'parallelogram']
const COUNTS = { large: 2, medium: 1, small: 2, square: 1, parallelogram: 1 }
const OVERLAP_EPS = 1e-6
const CONTACT_MIN = 1e-3
// 并集计算时各块微量放大，避免贴边的浮点误差导致拓扑失败；不影响解法坐标。
const GROW = 1e-5

/* ---------------- SVG 解析 ---------------- */

const NUM_RE = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y

function parsePath(d) {
  const polylines = []
  let cur = null
  let i = 0
  let cmd = ''
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  let lastCubic = null
  let lastQuad = null
  const n = d.length

  const skip = () => {
    while (i < n && /[\s,]/.test(d[i])) i++
  }
  const num = () => {
    skip()
    NUM_RE.lastIndex = i
    const m = NUM_RE.exec(d)
    if (!m) throw new Error(`路径解析失败：${d.slice(i, i + 20)}`)
    i += m[0].length
    return parseFloat(m[0])
  }
  const flag = () => {
    skip()
    const c = d[i]
    i += 1
    return c === '1' ? 1 : 0
  }
  const hasNum = () => {
    skip()
    return i < n && /[-+.\d]/.test(d[i])
  }
  const startPoly = (x, y) => {
    if (cur && cur.length > 2) polylines.push(cur)
    cur = [[x, y]]
  }
  const pushPt = (x, y) => {
    if (!cur) cur = [[cx, cy]]
    cur.push([x, y])
  }

  while (true) {
    skip()
    if (i >= n) break
    if (/[A-Za-z]/.test(d[i])) {
      cmd = d[i]
      i += 1
    } else if (!cmd) {
      break
    }
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    if (C === 'Z') {
      if (cur && cur.length > 2) polylines.push(cur)
      cur = null
      cx = sx
      cy = sy
      lastCubic = null
      lastQuad = null
      continue
    }
    let ac = cmd
    do {
      const AC = ac.toUpperCase()
      const r = ac === ac.toLowerCase()
      const ox = r ? cx : 0
      const oy = r ? cy : 0
      if (AC === 'M') {
        const x = num() + ox
        const y = num() + oy
        startPoly(x, y)
        cx = x
        cy = y
        sx = x
        sy = y
        ac = r ? 'l' : 'L'
        lastCubic = null
        lastQuad = null
      } else if (AC === 'L') {
        const x = num() + ox
        const y = num() + oy
        pushPt(x, y)
        cx = x
        cy = y
        lastCubic = null
        lastQuad = null
      } else if (AC === 'H') {
        const x = num() + (r ? cx : 0)
        pushPt(x, cy)
        cx = x
        lastCubic = null
        lastQuad = null
      } else if (AC === 'V') {
        const y = num() + (r ? cy : 0)
        pushPt(cx, y)
        cy = y
        lastCubic = null
        lastQuad = null
      } else if (AC === 'C' || AC === 'S') {
        let x1
        let y1
        if (AC === 'C') {
          x1 = num() + ox
          y1 = num() + oy
        } else {
          x1 = lastCubic ? 2 * cx - lastCubic[0] : cx
          y1 = lastCubic ? 2 * cy - lastCubic[1] : cy
        }
        const x2 = num() + ox
        const y2 = num() + oy
        const x = num() + ox
        const y = num() + oy
        for (let k = 1; k <= 12; k++) {
          const t = k / 12
          const u = 1 - t
          pushPt(
            u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x,
            u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y,
          )
        }
        lastCubic = [x2, y2]
        lastQuad = null
        cx = x
        cy = y
      } else if (AC === 'Q' || AC === 'T') {
        let x1
        let y1
        if (AC === 'Q') {
          x1 = num() + ox
          y1 = num() + oy
        } else {
          x1 = lastQuad ? 2 * cx - lastQuad[0] : cx
          y1 = lastQuad ? 2 * cy - lastQuad[1] : cy
        }
        const x = num() + ox
        const y = num() + oy
        for (let k = 1; k <= 12; k++) {
          const t = k / 12
          const u = 1 - t
          pushPt(u * u * cx + 2 * u * t * x1 + t * t * x, u * u * cy + 2 * u * t * y1 + t * t * y)
        }
        lastQuad = [x1, y1]
        lastCubic = null
        cx = x
        cy = y
      } else if (AC === 'A') {
        const rx = num()
        const ry = num()
        const phi = num()
        const fa = flag()
        const fs = flag()
        const x = num() + ox
        const y = num() + oy
        for (const [px, py] of arcPoints(cx, cy, rx, ry, phi, fa, fs, x, y)) pushPt(px, py)
        cx = x
        cy = y
        lastCubic = null
        lastQuad = null
      } else {
        throw new Error(`不支持的路径命令 ${ac}`)
      }
    } while (hasNum())
  }
  if (cur && cur.length > 2) polylines.push(cur)
  return polylines
}

function arcPoints(x1, y1, rx, ry, phiDeg, fa, fs, x2, y2) {
  if (rx === 0 || ry === 0) return [[x2, y2]]
  rx = Math.abs(rx)
  ry = Math.abs(ry)
  const phi = (phiDeg * PI) / 180
  const cp = Math.cos(phi)
  const sp = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const x1p = cp * dx + sp * dy
  const y1p = -sp * dx + cp * dy
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry)
  if (lam > 1) {
    const s = Math.sqrt(lam)
    rx *= s
    ry *= s
  }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
  let co = Math.sqrt(Math.max(0, num / den))
  if (fa === fs) co = -co
  const cxp = (co * rx * y1p) / ry
  const cyp = (-co * ry * x1p) / rx
  const cx = cp * cxp - sp * cyp + (x1 + x2) / 2
  const cy = sp * cxp + cp * cyp + (y1 + y2) / 2
  const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
  const t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
  let dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
  if (!fs && dt > 0) dt -= 2 * PI
  else if (fs && dt < 0) dt += 2 * PI
  const out = []
  const seg = 16
  for (let k = 1; k <= seg; k++) {
    const t = t1 + (dt * k) / seg
    out.push([
      cx + rx * Math.cos(t) * cp - ry * Math.sin(t) * sp,
      cy + rx * Math.cos(t) * sp + ry * Math.sin(t) * cp,
    ])
  }
  return out
}

function applyTransform(polylines, transform) {
  if (!transform) return polylines
  const m = transform.match(/rotate\(\s*([-\d.e]+)(?:[\s,]+([-\d.e]+)[\s,]+([-\d.e]+))?\s*\)/)
  if (!m) return polylines
  const a = (parseFloat(m[1]) * PI) / 180
  const ox = m[2] ? parseFloat(m[2]) : 0
  const oy = m[3] ? parseFloat(m[3]) : 0
  const c = Math.cos(a)
  const s = Math.sin(a)
  return polylines.map((pl) =>
    pl.map(([x, y]) => {
      const dx = x - ox
      const dy = y - oy
      return [ox + dx * c - dy * s, oy + dx * s + dy * c]
    }),
  )
}

function parseShapes(svg) {
  const vb = svg.match(/viewBox="([^"]+)"/)[1].trim().split(/[\s,]+/).map(Number)
  const shapes = []
  const tagRe = /<(path|polygon|circle|ellipse)\b([^>]*)>/g
  let m
  while ((m = tagRe.exec(svg))) {
    const tag = m[1]
    const attrs = {}
    for (const am of m[2].matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[am[1]] = am[2]
    let polylines
    if (tag === 'path') {
      const d = attrs.d || ''
      if (/^M0 0h512v512H0z$/i.test(d.trim())) continue
      polylines = parsePath(d)
    } else if (tag === 'polygon') {
      const nums = (attrs.points || '').trim().split(/[\s,]+/).map(Number)
      const pts = []
      for (let k = 0; k + 1 < nums.length; k += 2) pts.push([nums[k], nums[k + 1]])
      polylines = [pts]
    } else if (tag === 'circle' || tag === 'ellipse') {
      const cx = parseFloat(attrs.cx || 0)
      const cy = parseFloat(attrs.cy || 0)
      const rx = parseFloat(attrs.rx ?? attrs.r ?? 0)
      const ry = parseFloat(attrs.ry ?? attrs.r ?? 0)
      const pts = []
      for (let k = 0; k < 32; k++) {
        const t = (k / 32) * 2 * PI
        pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)])
      }
      polylines = [pts]
    }
    polylines = applyTransform(polylines, attrs.transform)
    shapes.push(polylines)
  }
  return { vb, shapes }
}

function windingOf(polyline, px, py) {
  let w = 0
  const n = polyline.length
  for (let i = 0; i < n; i++) {
    const [x1, y1] = polyline[i]
    const [x2, y2] = polyline[(i + 1) % n]
    const isLeft = (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1)
    if (y1 <= py) {
      if (y2 > py && isLeft > 0) w += 1
    } else if (y2 <= py && isLeft < 0) {
      w -= 1
    }
  }
  return w
}

// 每个 <path>/<polygon>/<circle> 按 nonzero 规则单独判断，多个元素取并集。
function insideShapes(shapes, px, py) {
  for (const polylines of shapes) {
    let w = 0
    for (const pl of polylines) w += windingOf(pl, px, py)
    if (w !== 0) return true
  }
  return false
}

/* ---------------- 目标栅格 ---------------- */

function buildTarget(title) {
  const svg = readFileSync(join(SIL_DIR, `${title}.svg`), 'utf8')
  const { vb, shapes } = parseShapes(svg)
  const [vx, vy, vw, vh] = vb
  const N = 160
  let cnt = 0
  let sumX = 0
  let sumY = 0
  for (let iy = 0; iy < N; iy++) {
    for (let ix = 0; ix < N; ix++) {
      const px = vx + ((ix + 0.5) * vw) / N
      const py = vy + ((iy + 0.5) * vh) / N
      if (insideShapes(shapes, px, py)) {
        cnt += 1
        sumX += px
        sumY += py
      }
    }
  }
  if (cnt === 0) throw new Error(`${title}：剪影为空`)
  const areaSvg = (cnt / (N * N)) * vw * vh
  const k = Math.sqrt(TOTAL_AREA / areaSvg)
  const cx = sumX / cnt
  const cy = sumY / cnt

  const toSvg = (wx, wy) => [wx / k + cx, wy / k + cy]
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let iy = 0; iy < N; iy++) {
    for (let ix = 0; ix < N; ix++) {
      const px = vx + ((ix + 0.5) * vw) / N
      const py = vy + ((iy + 0.5) * vh) / N
      if (!insideShapes(shapes, px, py)) continue
      const wx = (px - cx) * k
      const wy = (py - cy) * k
      minX = Math.min(minX, wx)
      maxX = Math.max(maxX, wx)
      minY = Math.min(minY, wy)
      maxY = Math.max(maxY, wy)
    }
  }
  const gx0 = minX - MARGIN
  const gy0 = minY - MARGIN
  const nx = Math.ceil((maxX - minX + 2 * MARGIN) / CELL)
  const ny = Math.ceil((maxY - minY + 2 * MARGIN) / CELL)
  const T = new Uint8Array(nx * ny)
  let tCount = 0
  for (let iy = 0; iy < ny; iy++) {
    for (let ix = 0; ix < nx; ix++) {
      const wx = gx0 + (ix + 0.5) * CELL
      const wy = gy0 + (iy + 0.5) * CELL
      const [sx, sy] = toSvg(wx, wy)
      if (insideShapes(shapes, sx, sy)) {
        T[iy * nx + ix] = 1
        tCount += 1
      }
    }
  }
  return { k, gx0, gy0, nx, ny, T, tCount }
}

/* ---------------- 拼块几何 ---------------- */

function localVerts(type, flip) {
  return TYPE_DEFS[type].local.map((p) => ({ x: p.x, y: flip ? -p.y : p.y }))
}

function rotatePt(p, rot) {
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }
}

function place(type, flip, rot, tx, ty) {
  return localVerts(type, flip).map((p) => {
    const r = rotatePt(p, rot)
    return { x: r.x + tx, y: r.y + ty }
  })
}

function flipOptions(type) {
  return TYPE_DEFS[type].canFlip ? [false, true] : [false]
}

function inConvex(poly, px, py) {
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    if ((b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y) < 0) return false
  }
  return true
}

function gainOf(target, poly) {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const p of poly) {
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
  }
  const ix0 = Math.max(0, Math.floor((minX - target.gx0) / CELL))
  const ix1 = Math.min(target.nx - 1, Math.ceil((maxX - target.gx0) / CELL))
  const iy0 = Math.max(0, Math.floor((minY - target.gy0) / CELL))
  const iy1 = Math.min(target.ny - 1, Math.ceil((maxY - target.gy0) / CELL))
  let dI = 0
  let dO = 0
  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const wx = target.gx0 + (ix + 0.5) * CELL
      const wy = target.gy0 + (iy + 0.5) * CELL
      if (!inConvex(poly, wx, wy)) continue
      if (target.T[iy * target.nx + ix]) dI += 1
      else dO += 1
    }
  }
  return { dI, dO }
}

function inGrid(target, poly) {
  const minX = target.gx0
  const minY = target.gy0
  const maxX = target.gx0 + target.nx * CELL
  const maxY = target.gy0 + target.ny * CELL
  return poly.every((p) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY)
}

/* ---------------- 束搜索 ---------------- */

function poseKey(pieces) {
  return pieces
    .map((p) => `${p.type}|${p.flip ? 1 : 0}|${p.rot.toFixed(3)}|${p.x.toFixed(3)}|${p.y.toFixed(3)}`)
    .sort()
    .join(';')
}

function* candidates(target, state) {
  const remainTypes = TYPES.filter((t) => state.remain[t] > 0)
  for (const P of state.polys) {
    const n = P.poly.length
    for (let i = 0; i < n; i++) {
      const A = P.poly[i]
      const B = P.poly[(i + 1) % n]
      const L = Math.hypot(B.x - A.x, B.y - A.y)
      if (L < 1e-9) continue
      const d = { x: (B.x - A.x) / L, y: (B.y - A.y) / L }
      const dAng = Math.atan2(d.y, d.x)
      for (const type of remainTypes) {
        for (const flip of flipOptions(type)) {
          const verts = localVerts(type, flip)
          const m = verts.length
          for (let j = 0; j < m; j++) {
            const v = { x: verts[(j + 1) % m].x - verts[j].x, y: verts[(j + 1) % m].y - verts[j].y }
            const vAng = Math.atan2(v.y, v.x)
            for (const extra of [0, PI]) {
              const need = dAng + extra - vAng
              const k = Math.round(need / ROT_STEP)
              if (Math.abs(need - k * ROT_STEP) > 1e-6) continue
              const rot = k * ROT_STEP
              for (const anchor of [j, (j + 1) % m]) {
                const ra = rotatePt(verts[anchor], rot)
                for (const s of S_VALUES) {
                  const qx = A.x + d.x * s * L
                  const qy = A.y + d.y * s * L
                  const tx = qx - ra.x
                  const ty = qy - ra.y
                  const world = verts.map((p) => {
                    const r = rotatePt(p, rot)
                    return { x: r.x + tx, y: r.y + ty }
                  })
                  const u1 = (world[j].x - A.x) * d.x + (world[j].y - A.y) * d.y
                  const u2 = (world[(j + 1) % m].x - A.x) * d.x + (world[(j + 1) % m].y - A.y) * d.y
                  const lo = Math.max(Math.min(u1, u2), 0)
                  const hi = Math.min(Math.max(u1, u2), L)
                  if (hi - lo <= CONTACT_MIN) continue
                  if (!inGrid(target, world)) continue
                  const ccw = ensureCCW(world)
                  let ok = true
                  for (const Q of state.polys) {
                    if (convexIntersectionArea(ccw, Q.poly) > OVERLAP_EPS) {
                      ok = false
                      break
                    }
                  }
                  if (!ok) continue
                  yield {
                    type,
                    flip,
                    rot,
                    x: tx,
                    y: ty,
                    poly: ccw,
                  }
                }
              }
            }
          }
        }
      }
    }
  }
}

function extend(target, state, cand) {
  const { dI, dO } = gainOf(target, cand.poly)
  const remain = { ...state.remain, [cand.type]: state.remain[cand.type] - 1 }
  return {
    polys: [...state.polys, { type: cand.type, flip: cand.flip, rot: cand.rot, x: cand.x, y: cand.y, poly: cand.poly }],
    remain,
    inter: state.inter + dI,
    outside: state.outside + dO,
    score: state.inter + dI - (state.outside + dO),
  }
}

function startStates(target) {
  const remain0 = { ...COUNTS }
  const empty = { polys: [], remain: remain0, inter: 0, outside: 0, score: 0 }
  const starts = []
  const step = 2
  for (const type of TYPES) {
    for (const flip of flipOptions(type)) {
      for (let k = 0; k < 8; k++) {
        const rot = k * ROT_STEP
        for (let iy = 0; iy < target.ny; iy += step) {
          for (let ix = 0; ix < target.nx; ix += step) {
            if (!target.T[iy * target.nx + ix]) continue
            const tx = target.gx0 + (ix + 0.5) * CELL
            const ty = target.gy0 + (iy + 0.5) * CELL
            const world = place(type, flip, rot, tx, ty)
            if (!inGrid(target, world)) continue
            const cand = { type, flip, rot, x: tx, y: ty, poly: ensureCCW(world) }
            starts.push(extend(target, empty, cand))
          }
        }
      }
    }
  }
  starts.sort((a, b) => b.score - a.score)
  return dedupe(starts).slice(0, BEAM)
}

function dedupe(states) {
  const seen = new Set()
  const out = []
  for (const st of states) {
    const key = poseKey(st.polys)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(st)
  }
  return out
}

function searchStates(target) {
  let beam = startStates(target)
  for (let depth = 2; depth <= 7; depth++) {
    const children = []
    for (const st of beam) {
      for (const cand of candidates(target, st)) {
        const child = extend(target, st, cand)
        children.push({ st, cand, score: child.score })
      }
    }
    children.sort((a, b) => b.score - a.score)
    const next = []
    const seen = new Set()
    for (const c of children) {
      if (next.length >= BEAM) break
      const child = extend(target, c.st, c.cand)
      const key = poseKey(child.polys)
      if (seen.has(key)) continue
      seen.add(key)
      next.push(child)
    }
    beam = next
    if (beam.length === 0) break
  }
  return beam
}

/* ---------------- 结果 ---------------- */

function finalize(base, state) {
  const polys = state.polys.map((p) => {
    const c = centroidOf(p.poly)
    return p.poly.map((q) => [c.x + (q.x - c.x) * (1 + GROW), c.y + (q.y - c.y) * (1 + GROW)])
  })
  let union
  try {
    union = polygonClipping.union(...polys.map((ring) => [ring]))
  } catch {
    return null
  }
  if (union.length !== 1 || union[0].length !== 1) return null
  const ring = union[0][0].slice(0, -1)
  const outline = ring.map(([x, y]) => ({ x, y }))
  const outlineArea = area(outline)
  if (Math.abs(outlineArea - TOTAL_AREA) > 1e-3) return null
  const iou = evalIou(base, state.polys)
  const solution = state.polys.map((p) => [
    p.type,
    round(p.x, 12),
    round(p.y, 12),
    round(((p.rot * 180) / PI + 360) % 360, 9),
    p.flip ? 1 : 0,
  ])
  return {
    iou: round(iou, 4),
    outline: ring.map(([x, y]) => [round(x, 12), round(y, 12)]),
    solution,
  }
}

function evalIou(base, polys) {
  const covered = new Uint8Array(base.nx * base.ny)
  for (const p of polys) {
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (const q of p.poly) {
      minX = Math.min(minX, q.x)
      maxX = Math.max(maxX, q.x)
      minY = Math.min(minY, q.y)
      maxY = Math.max(maxY, q.y)
    }
    const ix0 = Math.max(0, Math.floor((minX - base.gx0) / CELL))
    const ix1 = Math.min(base.nx - 1, Math.ceil((maxX - base.gx0) / CELL))
    const iy0 = Math.max(0, Math.floor((minY - base.gy0) / CELL))
    const iy1 = Math.min(base.ny - 1, Math.ceil((maxY - base.gy0) / CELL))
    for (let iy = iy0; iy <= iy1; iy++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const wx = base.gx0 + (ix + 0.5) * CELL
        const wy = base.gy0 + (iy + 0.5) * CELL
        if (inConvex(p.poly, wx, wy)) covered[iy * base.nx + ix] = 1
      }
    }
  }
  let inter = 0
  let outside = 0
  for (let i = 0; i < covered.length; i++) {
    if (!covered[i]) continue
    if (base.T[i]) inter += 1
    else outside += 1
  }
  return inter / (base.tCount + outside)
}

// 膨胀目标：把细腿、细尾等加粗，便于拼块贴合；评分仍以原始参考图为准。
function dilateTarget(base, radius) {
  const rc = Math.round(radius / CELL)
  const T = new Uint8Array(base.T.length)
  const offsets = []
  for (let dy = -rc; dy <= rc; dy++) {
    for (let dx = -rc; dx <= rc; dx++) {
      if (dx * dx + dy * dy <= rc * rc) offsets.push([dx, dy])
    }
  }
  for (let iy = 0; iy < base.ny; iy++) {
    for (let ix = 0; ix < base.nx; ix++) {
      if (!base.T[iy * base.nx + ix]) continue
      for (const [dx, dy] of offsets) {
        const jx = ix + dx
        const jy = iy + dy
        if (jx >= 0 && jy >= 0 && jx < base.nx && jy < base.ny) T[jy * base.nx + jx] = 1
      }
    }
  }
  return { ...base, T }
}

function centroidOf(poly) {
  let x = 0
  let y = 0
  for (const p of poly) {
    x += p.x
    y += p.y
  }
  return { x: x / poly.length, y: y / poly.length }
}

function round(v, digits = 6) {
  const f = 10 ** digits
  return Math.round(v * f) / f
}

const DILATIONS = (process.env.DILATIONS || '0,0.2,0.4').split(',').map(Number)

function fitTitle(title) {
  const base = buildTarget(title)
  let best = null
  for (const radius of DILATIONS) {
    const target = radius > 0 ? dilateTarget(base, radius) : base
    const states = searchStates(target)
    for (const st of states) {
      if (st.polys.length !== 7) continue
      const fin = finalize(base, st)
      if (!fin) continue
      if (!best || fin.iou > best.iou) best = { ...fin, dilate: radius }
    }
  }
  return best
}

/* ---------------- 入口 ---------------- */

const names = readFileSync(CARD, 'utf8')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean)
const only = process.argv.slice(2)
const targets = only.length ? names.filter((n) => only.includes(n)) : names

const existing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {}
for (const title of targets) {
  const t0 = Date.now()
  const result = fitTitle(title)
  if (!result) {
    console.log(`${title}：未找到可用拼法`)
    continue
  }
  const previous = existing[title]
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1)
  if (previous && previous.iou >= result.iou) {
    console.log(`${title}  IoU ${result.iou} ≤ 原 ${previous.iou}，保留原结果  用时 ${elapsed}s`)
    continue
  }
  existing[title] = result
  writeFileSync(OUT, JSON.stringify(existing, null, 1))
  console.log(`${title}  IoU ${result.iou}  膨胀 ${result.dilate}  用时 ${elapsed}s`)
}
console.log(`已写入 ${OUT}（${Object.keys(existing).length} 个动物）`)
