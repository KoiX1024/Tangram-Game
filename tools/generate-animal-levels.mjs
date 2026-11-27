// 手工动物剪影模板 + 求解器：为每个动物轮廓搜索七巧板摆法，生成关卡数据。
// 仅开发期使用；运行时不依赖 polygon-clipping。

import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import polygonClipping from 'polygon-clipping'

import { area, convexIntersectionArea, pointInPolygon, polygonInside, simplifyPolygon } from '../src/core/polygon.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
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
  { type: 'medium', key: 'medium' },
  { type: 'small', key: 'small' },
  { type: 'square', key: 'square' },
  { type: 'parallelogram', key: 'parallelogram' },
]
const COUNTS = { large: 2, medium: 1, small: 2, square: 1, parallelogram: 1 }

const ANIMALS = {
  fish: [[0, 0], [3, 0], [5, 2], [0, 2]],
  bird: [[0, 0], [2, -2], [4, 0], [2, 2]],
  cat: [[0, 0], [3, 0], [3, 1], [2, 1], [2, 2], [2, 3], [2, 4], [1, 3], [0, 4], [0, 3]],
  rabbit: [[0, 0], [2, 0], [2, 2], [2, 3], [2, 4], [1, 3], [0, 4], [0, 3], [0, 2], [-1, 1]],
  fox: [[0, 0], [4, 0], [4, 1], [2, 1], [2, 2], [3, 3], [1, 3], [0, 2]],
  turtle: [[0, 0], [3, 0], [4, 1], [3, 2], [0, 2], [-1, 1]],
  beetle: [[0, 0], [3, 0], [4, 1], [3, 2], [0, 2], [-1, 1]],
  duck: [[0, 0], [3, 0], [4, 1], [3, 2], [2, 2], [1, 3], [0, 2]],
  owl: [[0, 0], [2, 0], [3, 1], [2, 2], [2, 3], [0, 3], [-1, 2], [0, 1]],
  bear: [[0, 0], [4, 0], [4, 1], [3, 1], [3, 2], [2, 2], [2, 3], [1, 3], [1, 2], [0, 2]],
  swan: [[0, 0], [3, 0], [4, 1], [3, 2], [2, 2], [2, 3], [1, 3], [1, 2], [0, 2]],
}

const NAMES = [
  ['飞燕', '麻雀', '白鹭', '天鹅', '雄鹰', '夜鸮', '孔雀', '仙鹤', '海鸥', '鹦鹉', '火烈鸟', '喜鹊'],
  ['猛虎', '狐狸', '灰狼', '黑熊', '野兔', '梅花鹿', '羚羊', '猎豹', '大象', '犀牛', '猴子', '松鼠'],
  ['锦鲤', '金鱼', '鲨鱼', '海豚', '章鱼', '水母', '螃蟹', '海龟', '鲸鱼', '海马', '龙虾', '鲇鱼'],
  ['蝴蝶', '蜻蜓', '蜜蜂', '蚂蚁', '甲虫', '螳螂', '鸣蝉', '瓢虫', '蜘蛛', '蜈蚣', '蝗虫', '萤火虫'],
  ['青龙', '白虎', '朱雀', '玄武', '麒麟', '貔貅', '凤凰', '鲲鹏', '九尾狐', '独角兽', '饕餮', '应龙'],
]

// 动物细节锚点（基于未变换的模板坐标），随剪影一起旋转/镜像后写入关卡。
// eyes: 眼睛；lines: 喙、翅、触角等线条；spots: 斑纹。
const DECOR = {
  fish: { eyes: [[0.7, 0.7]], lines: [[[1.2, 0.4], [1.2, 1.6]]], spots: [[1.8, 1.0], [2.5, 0.6]] },
  bird: { eyes: [[2, -1]], lines: [[[2, -1.5], [2.7, -1.1]], [[2, 0], [0.6, 0.6]], [[2, 0], [3.4, 0.6]]], spots: [] },
  cat: { eyes: [[1.3, 3.2], [1.8, 3.2]], lines: [[[1.5, 3.5], [1.5, 3.7]]], spots: [[0.5, 1.0]] },
  rabbit: { eyes: [[1.3, 2.6], [1.8, 2.6]], lines: [[[1, 3], [0.6, 4.2]], [[1.8, 3], [2.2, 4.2]]], spots: [] },
  fox: { eyes: [[3.2, 0.6]], lines: [[[3.8, 0.5], [4.2, 0.5]], [[2.2, 2], [3, 3]]], spots: [] },
  turtle: { eyes: [[3.4, 1]], lines: [[[3.6, 1.4], [3.9, 1.6]]], spots: [[1, 1], [2, 1.4]] },
  beetle: { eyes: [[3.4, 1]], lines: [[[3.6, 0.8], [4.2, 0.3]], [[3.6, 1.2], [4.2, 1.7]]], spots: [[1.5, 1]] },
  duck: { eyes: [[0.6, 2.2]], lines: [[[0.2, 2.4], [-0.6, 2.4]]], spots: [] },
  owl: { eyes: [[0.6, 2.5], [1.5, 2.5]], lines: [[[1, 2.8], [1, 3.1]]], spots: [] },
  bear: { eyes: [[1.3, 2.5], [1.8, 2.5]], lines: [[[1.5, 2.8], [1.5, 3]]], spots: [[0.5, 0.5]] },
  swan: { eyes: [[1.4, 2.5]], lines: [[[1.2, 2.7], [0.4, 2.7]]], spots: [] },
}

const CHAPTER_BASES = {
  1: ['bird', 'swan', 'owl', 'duck'],
  2: ['cat', 'fox', 'rabbit', 'bear'],
  3: ['fish', 'turtle'],
  4: ['beetle', 'bird', 'duck'],
  5: ['bird', 'cat', 'fish', 'owl', 'swan', 'fox'],
}

function transformOutline(points, turns, mirrored) {
  let out = points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }))
  if (mirrored) out = out.map((p) => ({ x: -p.x, y: p.y }))
  for (let i = 0; i < turns; i++) {
    out = out.map((p) => ({ x: -p.y, y: p.x }))
  }
  return out
}

function transformDecor(decor, turns, mirrored) {
  if (!decor) return null
  const point = (p) => {
    let q = mirrored ? { x: -p[0], y: p[1] } : { x: p[0], y: p[1] }
    for (let i = 0; i < turns; i++) q = { x: -q.y, y: q.x }
    return [Number(q.x.toFixed(6)), Number(q.y.toFixed(6))]
  }
  return {
    eyes: (decor.eyes || []).map(point),
    lines: (decor.lines || []).map((line) => line.map(point)),
    spots: (decor.spots || []).map(point),
  }
}

function filterDecor(decor, outline) {
  if (!decor) return null
  const inside = (p) => pointInPolygon({ x: p[0], y: p[1] }, outline, 1e-6)
  return {
    eyes: (decor.eyes || []).filter(inside),
    lines: (decor.lines || []).filter((line) => line.length >= 2 && line.every(inside)),
    spots: (decor.spots || []).filter(inside),
  }
}

function outlineKey(points) {
  const b = bounds(points)
  const keys = points.map((p) => `${Math.round((p.x - b.minX) * 100)},${Math.round((p.y - b.minY) * 100)}`)
  keys.sort()
  return keys.join(';')
}

function rotate(points, turns) {
  let out = points.map((p) => ({ x: p[0], y: p[1] }))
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

function normalizeOutline(points) {
  const cleaned = simplifyPolygon(points.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y })))
  const signed = area(cleaned)
  return { points: cleaned, area: signed }
}

function enumeratePlacements(kind, outline) {
  const b = bounds(outline)
  const results = []
  const variants = []
  for (let turns = 0; turns < 4; turns++) {
    variants.push({ key: kind.key, turns, flipped: false })
    if (kind.type === 'parallelogram') {
      variants.push({ key: 'parallelogramFlipped', turns, flipped: true })
    }
  }
  for (const variant of variants) {
    const local = rotate(LOCAL[variant.key], variant.turns)
    for (let tx = b.minX - 2; tx <= b.maxX + 2; tx++) {
      for (let ty = b.minY - 2; ty <= b.maxY + 2; ty++) {
        const poly = translate(local, tx, ty)
        if (!polygonInside(poly, outline, 1e-6)) continue
        results.push({
          type: kind.type,
          flipped: variant.flipped,
          turns: variant.turns,
          poly,
          center: centroid(poly),
        })
      }
    }
  }
  return results
}

function overlaps(poly, placed) {
  for (const item of placed) {
    if (convexIntersectionArea(poly, item.poly) > 1e-6) return true
  }
  return false
}

function solve(outline) {
  const candidates = {}
  for (const kind of KINDS) {
    candidates[kind.type] = enumeratePlacements(kind, outline)
    if (!candidates[kind.type].length) return null
  }

  const remaining = { ...COUNTS }
  const placed = []
  const order = ['large', 'parallelogram', 'medium', 'square', 'small']

  function search() {
    const next = order.find((type) => remaining[type] > 0)
    if (!next) return placed.slice()
    remaining[next] -= 1
    // 大块优先，且候选按与已放拼块接触面积排序能更快收敛；这里保持整数顺序即可。
    for (const candidate of candidates[next]) {
      if (overlaps(candidate.poly, placed)) continue
      placed.push(candidate)
      const found = search()
      if (found) return found
      placed.pop()
    }
    remaining[next] += 1
    return null
  }

  return search()
}

function placementToSolution(item) {
  const base = item.type === 'medium' ? 45 : 0
  return [
    item.type,
    Number(item.center.x.toFixed(6)),
    Number(item.center.y.toFixed(6)),
    base + item.turns * 90,
    item.flipped ? 1 : 0,
  ]
}

function generate() {
  const seen = new Set()
  const levels = []

  for (let chapter = 1; chapter <= 5; chapter++) {
    const bases = CHAPTER_BASES[chapter]
    for (let j = 0; j < 12; j++) {
      const title = NAMES[chapter - 1][j]
      let chosen = null
      const startVariant = Math.floor(j / bases.length) % 8
      const allBases = Object.keys(ANIMALS)
      const tryBases = [bases[j % bases.length]]
      for (const base of allBases) {
        if (tryBases.indexOf(base) < 0) tryBases.push(base)
      }

      for (let attempt = 0; attempt < tryBases.length * 8 && !chosen; attempt++) {
        const variant = (startVariant + attempt) % 8
        const base = tryBases[Math.floor(attempt / 8) % tryBases.length]
        const turns = variant % 4
        const mirrored = variant >= 4
        const raw = transformOutline(ANIMALS[base], turns, mirrored)
        const normalized = normalizeOutline(raw)
        if (Math.abs(normalized.area - TOTAL) > 1e-4) continue
        const key = outlineKey(normalized.points)
        if (seen.has(key)) continue
        const solution = solve(normalized.points)
        if (!solution) continue
        seen.add(key)
        chosen = {
          outline: normalized.points.map((p) => ({
            x: Number(p.x.toFixed(6)),
            y: Number(p.y.toFixed(6)),
          })),
          decor: filterDecor(transformDecor(DECOR[base], turns, mirrored), normalized.points),
          solution,
        }
      }

      if (!chosen) {
        throw new Error(`无法为 ${title} 找到可用的动物剪影`)
      }

      const level = {
        id: `ch${chapter}-${String(j + 1).padStart(2, '0')}`,
        title,
        chapter,
        difficulty: chapter <= 1 ? 1 : chapter <= 3 ? 2 : 3,
        par: chapter === 1 ? 70 : chapter === 2 ? 90 : chapter === 3 ? 120 : chapter === 4 ? 150 : 180,
        tags: ['animal'],
        decor: chosen.decor,
        outline: chosen.outline.map((p) => [p.x, p.y]),
        solutions: [chosen.solution.map(placementToSolution)],
      }
      const check = validateLevel(normalizeLevel(level))
      if (!check.valid) {
        throw new Error(`关卡 ${level.id} 校验失败：${check.errors.join('; ')}`)
      }
      levels.push(level)
    }
  }
  return levels
}

if (process.argv[1] && process.argv[1].endsWith('generate-animal-levels.mjs')) {
  const levels = generate()
  const header = `// 由 tools/generate-animal-levels.mjs 生成：手工动物剪影模板 + 求解器搜索摆法。
// 坐标单位为世界单位：小三角直角边 = 1。解法格式：[type, x, y, rotationDeg, flipped]
// 请勿手工编辑；如需调整关卡，请在开发期编辑器中完成并重新生成。

`
  writeFileSync(join(root, 'src', 'data', 'levels.js'), header + `export const RAW_LEVELS = ${JSON.stringify(levels, null, 2)}\n`)
  console.log(`生成 ${levels.length} 个动物剪影关卡，全部通过判定校验`)
}

export { ANIMALS, solve, normalizeOutline, placementToSolution, transformOutline }
