// 开发期关卡生成器：在整数网格上随机拼接 7 块七巧板，
// 用 polygon-clipping 求并集得到剪影，并校验解法可被游戏判定通过。
// 生成结果写入 src/data/levels.js，运行时不依赖该脚本或 polygon-clipping。

import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import polygonClipping from 'polygon-clipping'

import { area, convexIntersectionArea, simplifyPolygon } from '../src/core/polygon.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const S = Math.SQRT2
const TOTAL = 8

const LOCAL = {
  large: [[0, 0], [2, 0], [0, 2]],
  medium: [[0, 0], [1, 1], [-1, 1]],
  small: [[0, 0], [1, 0], [0, 1]],
  square: [[0, 0], [1, 0], [1, 1], [0, 1]],
  parallelogram: [[0, 0], [1, 0], [2, 1], [1, 1]],
  parallelogramFlipped: [[0, 0], [1, 0], [2, -1], [1, -1]],
}

const KINDS = [
  { type: 'large', key: 'large' },
  { type: 'large', key: 'large' },
  { type: 'medium', key: 'medium' },
  { type: 'small', key: 'small' },
  { type: 'small', key: 'small' },
  { type: 'square', key: 'square' },
  { type: 'parallelogram', key: 'parallelogram' },
]

// 关卡主题：全部使用动物，五章各 12 只。
const NAMES = [
  ['飞燕', '麻雀', '白鹭', '天鹅', '雄鹰', '夜鸮', '孔雀', '仙鹤', '海鸥', '鹦鹉', '火烈鸟', '喜鹊'],
  ['猛虎', '狐狸', '灰狼', '黑熊', '野兔', '梅花鹿', '羚羊', '猎豹', '大象', '犀牛', '猴子', '松鼠'],
  ['锦鲤', '金鱼', '鲨鱼', '海豚', '章鱼', '水母', '螃蟹', '海龟', '鲸鱼', '海马', '龙虾', '鲇鱼'],
  ['蝴蝶', '蜻蜓', '蜜蜂', '蚂蚁', '甲虫', '螳螂', '鸣蝉', '瓢虫', '蜘蛛', '蜈蚣', '蝗虫', '萤火虫'],
  ['青龙', '白虎', '朱雀', '玄武', '麒麟', '貔貅', '凤凰', '鲲鹏', '九尾狐', '独角兽', '饕餮', '应龙'],
]

function makeRandom(seed) {
  let state = seed >>> 0
  return function random() {
    state += 0x6d2b79f5
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function rotate(points, turns) {
  let out = points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }))
  for (let i = 0; i < turns; i++) {
    out = out.map((p) => ({ x: -p.y, y: p.x }))
  }
  return out
}

function translate(points, tx, ty) {
  return points.map((p) => ({ x: p.x + tx, y: p.y + ty }))
}

function centroid(points) {
  let cx = 0
  let cy = 0
  for (const p of points) {
    cx += p.x
    cy += p.y
  }
  return { x: cx / points.length, y: cy / points.length }
}

function overlaps(poly, placed) {
  for (const item of placed) {
    if (convexIntersectionArea(poly, item.poly) > 1e-6) return true
  }
  return false
}

function segmentsCollinear(a, b, c, d) {
  const abx = b.x - a.x
  const aby = b.y - a.y
  const cdx = d.x - c.x
  const cdy = d.y - c.y
  if (Math.abs(abx * cdy - aby * cdx) > 1e-9) return false
  if (Math.abs(abx * (c.y - a.y) - aby * (c.x - a.x)) > 1e-9) return false
  const dx = c.x - a.x
  const dy = c.y - a.y
  const lengthSq = abx * abx + aby * aby
  if (lengthSq < 1e-9) return false
  const t1 = (dx * abx + dy * aby) / lengthSq
  const t2 = ((d.x - a.x) * abx + (d.y - a.y) * aby) / lengthSq
  const lo = Math.max(0, Math.min(t1, t2))
  const hi = Math.min(1, Math.max(t1, t2))
  return (hi - lo) * Math.sqrt(lengthSq) > 0.24
}

export function sharesEdge(poly, placed) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    for (const item of placed) {
      for (let j = 0; j < item.poly.length; j++) {
        const c = item.poly[j]
        const d = item.poly[(j + 1) % item.poly.length]
        if (segmentsCollinear(a, b, c, d)) return true
      }
    }
  }
  return false
}

function bounds(points) {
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

export function unionOutline(placed) {
  const ring = (poly) => {
    const pts = simplifyPolygon(poly)
    const closed = pts.map((p) => [p.x, p.y])
    closed.push([closed[0][0], closed[0][1]])
    return [closed]
  }
  const result = polygonClipping.union(...placed.map((item) => ring(item.poly)))
  if (!result || result.length !== 1 || result[0].length !== 1) return null
  const outline = result[0][0].slice(0, -1).map((p) => ({ x: p[0], y: p[1] }))
  if (outline.length < 4 || outline.length > 24) return null
  if (Math.abs(area(outline) - TOTAL) > 1e-4) return null
  const b = bounds(outline)
  if (b.width < 2 || b.height < 2 || b.width > 8 || b.height > 8) return null
  if (b.width / b.height > 3 || b.height / b.width > 3) return null
  return outline
}

function randomPlacement(random, kind) {
  const flipped = kind.type === 'parallelogram' && random() < 0.5
  const key = flipped ? 'parallelogramFlipped' : kind.key
  const turns = Math.floor(random() * 4)
  const local = rotate(LOCAL[key], turns)
  return { type: kind.type, flipped, turns, local }
}

export function buildArrangement(random, maxAttempts) {
  const kinds = KINDS.slice()
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const tmp = kinds[i]
    kinds[i] = kinds[j]
    kinds[j] = tmp
  }

  const placed = []
  for (let i = 0; i < kinds.length; i++) {
    let accepted = false
    for (let attempt = 0; attempt < maxAttempts && !accepted; attempt++) {
      const placement = randomPlacement(random, kinds[i])
      let tx
      let ty
      if (placed.length === 0) {
        tx = 0
        ty = 0
      } else {
        const all = []
        for (const item of placed) all.push(...item.poly)
        const b = bounds(all)
        tx = Math.round(b.minX - 2 + random() * (b.width + 4))
        ty = Math.round(b.minY - 2 + random() * (b.height + 4))
      }
      const poly = translate(placement.local, tx, ty)
      if (overlaps(poly, placed)) continue
      if (placed.length > 0 && !sharesEdge(poly, placed)) continue
      placed.push({
        type: placement.type,
        flipped: placement.flipped,
        turns: placement.turns,
        poly,
        center: centroid(poly),
      })
      accepted = true
    }
    if (!accepted) return null
  }
  return placed
}

function canonicalKey(outline) {
  const b = bounds(outline)
  const shifted = outline.map((p) => `${Math.round((p.x - b.minX) * 100)},${Math.round((p.y - b.minY) * 100)}`)
  shifted.sort()
  return shifted.join(';')
}

function placementsToSolution(placed) {
  return placed.map((item) => {
    const base = item.type === 'medium' ? 45 : 0
    return [
      item.type,
      Number(item.center.x.toFixed(6)),
      Number(item.center.y.toFixed(6)),
      base + item.turns * 90,
      item.flipped ? 1 : 0,
    ]
  })
}

function generate(count) {
  const random = makeRandom(20261127)
  const seen = new Set()
  const levels = []
  const stats = { placedFailed: 0, unionFailed: 0, duplicate: 0, validateFailed: 0 }
  let attempts = 0

  while (levels.length < count && attempts < count * 4000) {
    attempts++
    const placed = buildArrangement(random, 240)
    if (!placed) {
      stats.placedFailed++
      continue
    }
    const outline = unionOutline(placed)
    if (!outline) {
      stats.unionFailed++
      continue
    }
    const key = canonicalKey(outline)
    if (seen.has(key)) {
      stats.duplicate++
      continue
    }
    if (seen.has(key)) continue
    seen.add(key)

    const index = levels.length
    const chapter = Math.min(5, Math.floor(index / 12) + 1)
    const title = NAMES[chapter - 1][index % 12]
    const level = {
      id: `ch${chapter}-${String((index % 12) + 1).padStart(2, '0')}`,
      title,
      chapter,
      difficulty: chapter <= 1 ? 1 : chapter <= 3 ? 2 : 3,
      par: chapter === 1 ? 70 : chapter === 2 ? 90 : chapter === 3 ? 120 : chapter === 4 ? 150 : 180,
      tags: [],
      outline: outline.map((p) => [p.x, p.y]),
      solutions: [placementsToSolution(placed)],
    }
    const normalized = normalizeLevel(level)
    const check = validateLevel(normalized)
    if (!check.valid) {
      stats.validateFailed++
      continue
    }
    levels.push(level)
  }

  return { levels, attempts, unique: seen.size, stats }
}

if (process.argv[1] && process.argv[1].endsWith('generate-levels.mjs')) {
  const result = generate(60)
  if (result.levels.length < 60) {
    console.error(`只生成了 ${result.levels.length} 关，尝试 ${result.attempts} 次`, result.stats)
    process.exit(1)
  }

  const header = `// 由 tools/generate-levels.mjs 生成。坐标单位为世界单位：小三角直角边 = 1。
// 解法格式：[type, x, y, rotationDeg, flipped]
// 请勿手工编辑；如需调整关卡，请在开发期编辑器中完成并重新生成。

`
  const body = `export const RAW_LEVELS = ${JSON.stringify(result.levels, null, 2)}\n`
  writeFileSync(join(root, 'src', 'data', 'levels.js'), header + body)
  console.log(`生成 ${result.levels.length} 关，共尝试 ${result.attempts} 次，去重后 ${result.unique} 个形状`)
}
