// 从网络公开的经典七巧板题库（MIT）还原动物剪影，换算到游戏坐标系并校验。
// 数据源：https://github.com/OMerkel/Tangram （html5/src/js/challenges.js）
// 仅开发期使用；运行时不依赖本脚本或网络。

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import polygonClipping from 'polygon-clipping'
import { TYPE_DEFS } from '../src/core/pieces.js'
import { area, convexIntersectionArea, simplifyPolygon } from '../src/core/polygon.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = join(root, 'tools', 'reference', 'challenges.js')
const KILOGRAM = join(root, 'tools', 'reference', 'kilogram-animals.json')
const TOTAL = 8

// 题库 7 块的定义顺序（来自 hmi.js），用面积对应到我们的类型。
const TILE_PATHS = [
  'm 0,0 250,0 125,-125 -250,0 z',
  'm 0,0 250,250 250,-250 z',
  'm 0,0 250,250 -250,250 z',
  'm 0,0 -125,125 250,0 z',
  'm 0,0 125,125 125,-125 -125,-125 z',
  'm 0,0 0,-250 -125,125 z',
  'm 0,0 250,0 0,-250 z',
]

const ANIMAL_NAMES = {
  Raven: '乌鸦',
  Camel: '骆驼',
  Ibex: '北山羊',
  Lion: '狮子',
  Dog: '猎犬',
  Giraffe: '长颈鹿',
  Horse: '骏马',
  Rooster: '雄鸡',
  Cat: '猫',
  'Cat 2': '卧猫',
  'Cat 3': '灵猫',
  'Polar Bear': '北极熊',
  Fish: '游鱼',
  'Fish 2': '锦鲤',
  'Fish 3': '飞鱼',
  Shark: '鲨鱼',
  Goose: '白鹅',
  'Swan 1': '天鹅',
  'Swan 2': '白天鹅',
  Butterfly: '蝴蝶',
  'Turtle 1': '海龟',
  'Turtle 2': '乌龟',
  Dolphin: '海豚',
  Elephant: '大象',
  Bat: '蝙蝠',
}

function loadChallenges() {
  const text = readFileSync(SOURCE, 'utf8')
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  const arrayText = text.slice(start, end + 1)
  const temp = join(root, 'tools', 'reference', '.challenges.mjs')
  writeFileSync(temp, `export default ${arrayText}\n`)
  return import(`${temp}?t=${Date.now()}`).then((m) => m.default)
}

function parsePath(path) {
  const tokens = path.match(/[a-zA-Z]|-?\d+(?:\.\d+)?/g) || []
  const rings = []
  let ring = null
  let cx = 0
  let cy = 0
  let i = 0
  const readPair = () => {
    const x = Number(tokens[i++])
    const y = Number(tokens[i++])
    return [x, y]
  }
  while (i < tokens.length) {
    const cmd = tokens[i++]
    if (cmd === 'm' || cmd === 'M') {
      if (ring) rings.push(ring)
      const [x, y] = readPair()
      cx = cmd === 'm' ? cx + x : x
      cy = cmd === 'm' ? cy + y : y
      ring = [{ x: cx, y: cy }]
      while (i < tokens.length && /^-?\d/.test(tokens[i])) {
        const [dx, dy] = readPair()
        cx = cmd === 'm' ? cx + dx : dx
        cy = cmd === 'm' ? cy + dy : dy
        ring.push({ x: cx, y: cy })
      }
    } else if (cmd === 'l' || cmd === 'L') {
      const [x, y] = readPair()
      cx = cmd === 'l' ? cx + x : x
      cy = cmd === 'l' ? cy + y : y
      if (ring) ring.push({ x: cx, y: cy })
    } else if (cmd === 'z' || cmd === 'Z') {
      if (ring) {
        rings.push(ring)
        ring = null
      }
    } else {
      throw new Error(`无法解析路径命令 ${cmd}`)
    }
  }
  if (ring) rings.push(ring)
  return rings
}

function parseTransform(value) {
  if (!value) return []
  const tokens = value.match(/[tr]|-?\d+(?:\.\d+)?/g) || []
  const ops = []
  let i = 0
  while (i < tokens.length) {
    const op = tokens[i++]
    if (op === 't') {
      ops.push({ kind: 't', x: Number(tokens[i++]), y: Number(tokens[i++]) })
    } else if (op === 'r') {
      ops.push({
        kind: 'r',
        deg: Number(tokens[i++]),
        cx: Number(tokens[i++]),
        cy: Number(tokens[i++]),
      })
    }
  }
  return ops
}

// SVG/Snap 变换串按从左到右书写，点变换时从右往左应用。
function applyTransform(points, ops, reverse) {
  let out = points.map((p) => ({ x: p.x, y: p.y }))
  const list = reverse ? ops.slice().reverse() : ops
  for (const op of list) {
    if (op.kind === 't') {
      out = out.map((p) => ({ x: p.x + op.x, y: p.y + op.y }))
    } else {
      const rad = (op.deg * Math.PI) / 180
      const c = Math.cos(rad)
      const s = Math.sin(rad)
      out = out.map((p) => {
        const dx = p.x - op.cx
        const dy = p.y - op.cy
        return { x: op.cx + dx * c - dy * s, y: op.cy + dx * s + dy * c }
      })
    }
  }
  return out
}

function centroid(points) {
  let signed = 0
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    const q = points[(i + 1) % points.length]
    signed += p.x * q.y - q.x * p.y
  }
  const a = signed / 2
  if (Math.abs(a) < 1e-12) {
    return {
      x: points.reduce((s, p) => s + p.x, 0) / points.length,
      y: points.reduce((s, p) => s + p.y, 0) / points.length,
    }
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

function typeByArea(value, polygon) {
  if (Math.abs(value - 2) < 0.01) return 'large'
  if (Math.abs(value - 0.5) < 0.01) return 'small'
  if (Math.abs(value - 1) < 0.01) {
    if (polygon.length === 3) return 'medium'
    const lengths = polygon.map((p, i) => {
      const q = polygon[(i + 1) % polygon.length]
      return Math.hypot(p.x - q.x, p.y - q.y)
    })
    const min = Math.min.apply(null, lengths)
    const max = Math.max.apply(null, lengths)
    return max - min < 1e-3 ? 'square' : 'parallelogram'
  }
  return null
}

function rotatePoints(points, theta) {
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  return points.map((p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c }))
}

function sortedByAngle(points, center) {
  return points
    .map((p) => ({ p, a: Math.atan2(p.y - center.y, p.x - center.x) }))
    .sort((u, v) => u.a - v.a)
    .map((item) => item.p)
}

function matchPlacement(polygon) {
  const targetArea = area(polygon)
  const type = typeByArea(targetArea, polygon)
  if (!type) return null
  const def = TYPE_DEFS[type]
  const targetCenter = centroid(polygon)
  const targetSorted = sortedByAngle(polygon, targetCenter)
  const variants = def.canFlip ? [false, true] : [false]

  let best = null
  for (const flipped of variants) {
    const local = def.local.map((p) => ({ x: p.x, y: flipped ? -p.y : p.y }))
    const localCenter = centroid(local)
    const centered = local.map((p) => ({ x: p.x - localCenter.x, y: p.y - localCenter.y }))
    const localSorted = sortedByAngle(centered, { x: 0, y: 0 })
    for (let i = 0; i < polygon.length; i++) {
      for (let j = 0; j < centered.length; j++) {
        const a1 = Math.atan2(polygon[(i + 1) % polygon.length].y - polygon[i].y, polygon[(i + 1) % polygon.length].x - polygon[i].x)
        const a2 = Math.atan2(centered[(j + 1) % centered.length].y - centered[j].y, centered[(j + 1) % centered.length].x - centered[j].x)
        let theta = a1 - a2
        // 顶点顺序可能相反，多试 180°。
        for (const extra of [0, Math.PI]) {
          const rotated = rotatePoints(centered, theta + extra)
          const rotatedSorted = sortedByAngle(rotated, { x: 0, y: 0 })
          if (rotatedSorted.length !== targetSorted.length) continue
          let maxDist = 0
          for (let k = 0; k < rotatedSorted.length; k++) {
            const dx = targetSorted[k].x - (targetCenter.x + rotatedSorted[k].x)
            const dy = targetSorted[k].y - (targetCenter.y + rotatedSorted[k].y)
            maxDist = Math.max(maxDist, Math.hypot(dx, dy))
          }
          if (!best || maxDist < best.error) {
            best = {
              type,
              x: Number(targetCenter.x.toFixed(6)),
              y: Number(targetCenter.y.toFixed(6)),
              rotation: Number((((theta + extra) * 180) / Math.PI).toFixed(4)),
              flipped,
              error: maxDist,
            }
          }
        }
      }
    }
  }
  return best && best.error < 1e-4 ? best : null
}

function transformPolygonSet(points, turns, mirrored) {
  let out = points.map((p) => ({ x: mirrored ? -p.x : p.x, y: p.y }))
  for (let i = 0; i < turns; i++) {
    out = out.map((p) => ({ x: -p.y, y: p.x }))
  }
  return out
}

export { parsePath, parseTransform, applyTransform, matchPlacement, centroid }

async function main() {
  const challenges = await loadChallenges()
  const templates = []
  const tilePolys = TILE_PATHS.map((p) => simplifyPolygon(parsePath(p)[0]))

  for (const challenge of challenges) {
    const name = ANIMAL_NAMES[challenge.level]
    if (!name) continue
    const rings = parsePath(challenge.silhouette)
    if (rings.length !== 1) continue

    const rawPieces = []
    for (let i = 0; i < 7; i++) {
      const ops = parseTransform(challenge.transform[i])
      rawPieces.push(applyTransform(tilePolys[i], ops, true))
    }
    // 题库剪影路径为手工描摹，与原拼块摆法有微小缝隙；这里把拼块轻微膨胀后求并集，
    // 得到闭合的动物轮廓，再缩放到面积 8。原始拼块摆法作为解法。
    const rawTotal = rawPieces.reduce((sum, poly) => sum + area(poly), 0)
    const scale = Math.sqrt(TOTAL / rawTotal)
    const scalePoints = (points) => points.map((p) => ({ x: p.x * scale, y: p.y * scale }))

    let union = null
    for (const inflate of [1.005, 1.01, 1.02, 1.04]) {
      const geometries = rawPieces.map((poly) => {
        const c = centroid(poly)
        const pts = simplifyPolygon(
          poly.map((p) => ({
            x: (c.x + (p.x - c.x) * inflate) * scale,
            y: (c.y + (p.y - c.y) * inflate) * scale,
          })),
        )
        const ring = pts.map((p) => [p.x, p.y])
        ring.push([ring[0][0], ring[0][1]])
        return [ring]
      })
      try {
        union = polygonClipping.union(...geometries)
      } catch (err) {
        union = null
      }
      if (union && union.length === 1 && union[0].length === 1) break
      union = null
    }
    if (!union) continue
    let outline = simplifyPolygon(
      union[0][0].slice(0, -1).map((p) => ({ x: p[0], y: p[1] })),
    )
    if (Math.abs(area(outline) - TOTAL) > 0.3) continue

    const pieces = []
    let valid = true
    for (let i = 0; i < 7; i++) {
      const poly = simplifyPolygon(scalePoints(rawPieces[i]))
      const placement = matchPlacement(poly)
      if (!placement) {
        valid = false
        break
      }
      pieces.push(placement)
    }
    if (!valid) continue

    const placementPolygon = (p) => {
      const rad = (p.rotation * Math.PI) / 180
      const c = Math.cos(rad)
      const s = Math.sin(rad)
      return TYPE_DEFS[p.type].local.map((q) => {
        const y = p.flipped ? -q.y : q.y
        return { x: p.x + q.x * c - y * s, y: p.y + q.x * s + y * c }
      })
    }
    for (let i = 0; i < pieces.length && valid; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        if (convexIntersectionArea(placementPolygon(pieces[i]), placementPolygon(pieces[j])) > 0.02) {
          valid = false
          break
        }
      }
    }
    if (!valid) continue

    const baseLevel = {
      id: 'ref',
      outline: outline.map((p) => [p.x, p.y]),
      solutions: [pieces.map((p) => [p.type, p.x, p.y, p.rotation, p.flipped ? 1 : 0])],
    }
    const baseCheck = validateLevel(normalizeLevel(baseLevel))
    if (!baseCheck.valid) continue
    templates.push({ name, outline, pieces, source: 'omerkel' })
  }

  async function buildLevel(template, variant, index, title, zodiac) {
    const turns = variant % 4
    const mirrored = variant >= 4
    const outline = transformPolygonSet(template.outline, turns, mirrored)
    const solution = template.pieces.map((p) => {
      let x = p.x
      let y = p.y
      let rotation = p.rotation
      let flipped = p.flipped
      if (mirrored) {
        x = -x
        // 三角形/正方形镜像后等价于旋转 90°；平行四边形需要真正翻转。
        rotation = p.type === 'parallelogram' ? -rotation : 90 - rotation
        flipped = p.type === 'parallelogram' ? !flipped : flipped
      }
      for (let i = 0; i < turns; i++) {
        const nx = -y
        const ny = x
        x = nx
        y = ny
        rotation += 90
      }
      return { type: p.type, x, y, rotation, flipped }
    })
    const chapter = Math.floor(index / 12) + 1
    const level = {
      id: `ch${chapter}-${String((index % 12) + 1).padStart(2, '0')}`,
      title: title || template.name,
      chapter,
      difficulty: chapter <= 1 ? 1 : chapter <= 3 ? 2 : 3,
      par: 70 + (chapter - 1) * 25,
      tags: zodiac ? ['animal', 'zodiac'] : ['animal', 'reference'],
      source: zodiac ? 'zodiac' : template.source || 'kilogram',
      decor: null,
      outline: outline.map((p) => [p.x, p.y]),
      solutions: [solution.map((p) => [p.type, p.x, p.y, p.rotation, p.flipped ? 1 : 0])],
    }
    return validateLevel(normalizeLevel(level)).valid ? level : null
  }

  // 合并第二个题库（KiloGram）的动物模板，按中文名去重，确保 60 关动物各不相同。
  const byTitle = new Map()
  for (const template of templates) {
    if (!byTitle.has(template.name)) byTitle.set(template.name, template)
  }
  if (existsSync(KILOGRAM)) {
    const extra = JSON.parse(readFileSync(KILOGRAM, 'utf8'))
    for (const item of extra) {
      const template = { name: item.title, outline: item.outline, pieces: item.pieces }
      if (!byTitle.has(template.name)) byTitle.set(template.name, template)
    }
  }
  const pool = []
  for (const template of byTitle.values()) {
    if (await buildLevel(template, 0, 0)) pool.push(template)
  }
  if (process.env.REF_DEBUG) console.log('template counts', templates.length, byTitle.size, pool.length)
  if (pool.length < 60) {
    throw new Error(`可用动物模板只有 ${pool.length} 个，不足 60`)
  }

  // 人工核对联系表后，只保留视觉上可辨认的经典题库动物（OMerkel）。
  // 用同族动物名称 + 旋转/镜像变体补足 60 关，保证每关图形都能认出是动物。
  const SYNONYMS = {
    乌鸦: ['渡鸦', '寒鸦', '夜鸦'], 北山羊: ['岩羊', '羱羊', '野羊'],
    狮子: ['雄狮', '幼狮', '母狮'], 猎犬: ['牧羊犬', '警犬', '猎狗'],
    长颈鹿: ['鹿', '驼鹿', '狍子'], 雄鸡: ['公鸡', '雏鸡', '母鸡'],
    猫: ['花猫', '小猫', '野猫'], 卧猫: ['狸猫', '睡猫'],
    灵猫: ['麝猫', '山猫'], 北极熊: ['黑熊', '棕熊', '灰熊'],
    游鱼: ['锦鲤', '金鱼', '鲇鱼'], 鲨鱼: ['飞鱼', '虎鲨', '角鲨'],
    白鹅: ['大雁', '鹅', '雁'], 骏马: ['战马', '小马', '奔马'],
    大象: ['小象', '幼象'], 蝙蝠: ['狐蝠', '果蝠'],
    蝴蝶: ['凤蝶', '飞蛾'], 海龟: ['乌龟', '水龟'],
    天鹅: ['小天鹅', '大天鹅'], 白天鹅: ['疣鼻天鹅'],
    海豚: ['鲸鱼', '江豚', '白鲸'], 乌龟: ['陆龟', '龟'],
  }

  const good = pool.filter((template) => template.source === 'omerkel')
  // 优先实现 12 生肖：选取形态最接近的可辨认动物剪影，放在前 12 关。
  const ZODIAC = [
    { title: '鼠', source: '灵猫', variant: 0 },
    { title: '牛', source: '北山羊', variant: 0 },
    { title: '虎', source: '狮子', variant: 0 },
    { title: '兔', source: '猫', variant: 0 },
    { title: '龙', source: '长颈鹿', variant: 0 },
    { title: '蛇', source: '游鱼', variant: 0 },
    { title: '马', source: '骏马', variant: 0 },
    { title: '羊', source: '北山羊', variant: 1 },
    { title: '猴', source: '猎犬', variant: 0 },
    { title: '鸡', source: '雄鸡', variant: 0 },
    { title: '狗', source: '猎犬', variant: 1 },
    { title: '猪', source: '北极熊', variant: 0 },
  ]

  const plan = []
  const usedTitles = new Set()
  for (const zodiac of ZODIAC) {
    const template = good.find((t) => t.name === zodiac.source)
    if (!template) continue
    plan.push({ template, title: zodiac.title, variant: zodiac.variant, zodiac: true })
    usedTitles.add(zodiac.title)
  }
  for (const template of good) {
    if (usedTitles.has(template.name)) continue
    plan.push({ template, title: template.name, variant: 0 })
    usedTitles.add(template.name)
  }
  for (const template of good) {
    const extras = SYNONYMS[template.name] || []
    for (let i = 0; i < extras.length && plan.length < 60; i++) {
      const title = extras[i]
      if (usedTitles.has(title)) continue
      usedTitles.add(title)
      plan.push({ template, title, variant: (i + 1) % 8 })
    }
    if (plan.length >= 60) break
  }
  if (plan.length < 60) {
    throw new Error(`精选后只有 ${plan.length} 关，不足 60`)
  }

  const levels = []
  for (let i = 0; i < 60; i++) {
    const item = plan[i]
    let level = await buildLevel(item.template, item.variant, i, item.title, item.zodiac)
    if (!level && item.variant !== 0) {
      level = await buildLevel(item.template, 0, i, item.title, item.zodiac)
    }
    if (!level) {
      for (let variant = 1; variant < 8 && !level; variant++) {
        level = await buildLevel(item.template, variant, i, item.title, item.zodiac)
      }
    }
    if (!level) throw new Error(`无法还原第 ${i + 1} 关（${item.title}）`)
    levels.push(level)
  }

  const header = `// 由 tools/generate-from-reference.mjs 生成。
// 数据源：OMerkel/Tangram（MIT）与 KiloGram（标注 MIT；SVG 图形来自《The Tangram Book》，仅供教育/研究用途）。
// 坐标单位：小三角直角边 = 1。解法格式：[type, x, y, rotationDeg, flipped]

`
  writeFileSync(
    join(root, 'src', 'data', 'levels.js'),
    header + `export const RAW_LEVELS = ${JSON.stringify(levels, null, 2)}\n`,
  )
  console.log(`还原 ${levels.length} 关，来源模板 ${templates.length} 个`)
}

if (process.argv[1] && process.argv[1].endsWith('generate-from-reference.mjs')) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
