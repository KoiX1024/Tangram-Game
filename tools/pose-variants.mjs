// 开发期：对已可拼的动物姿势做“沿外边缘翻折”变异，生成不同姿态的动物剪影。
// 翻折保持面积、连通与无重叠，翻折后的摆法就是解法。

import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import polygonClipping from 'polygon-clipping'

import { TYPE_DEFS } from '../src/core/pieces.js'
import { area, convexIntersectionArea, simplifyPolygon } from '../src/core/polygon.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'
import { solve, normalizeOutline, placementToSolution } from './generate-animal-levels.mjs'
import { matchPlacement } from './generate-from-reference.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ANIMALS_SOURCE = await import('./generate-animal-levels.mjs')
const OUT = join(root, 'tools/reference', 'pose-animals.json')

const POSE_NAMES = [
  '飞燕', '麻雀', '白鹭', '天鹅', '雄鹰', '夜鸮', '孔雀', '仙鹤', '海鸥', '鹦鹉',
  '火烈鸟', '喜鹊', '猛虎', '狐狸', '灰狼', '黑熊', '野兔', '梅花鹿', '羚羊', '猎豹',
  '大象', '犀牛', '猴子', '松鼠', '锦鲤', '金鱼', '鲨鱼', '海豚', '章鱼', '水母',
  '螃蟹', '海龟', '鲸鱼', '海马', '龙虾', '鲇鱼', '蝴蝶', '蜻蜓', '蜜蜂', '蚂蚁',
  '甲虫', '螳螂', '鸣蝉', '瓢虫', '蜘蛛', '蜈蚣', '蝗虫', '萤火虫', '青龙', '白虎',
  '朱雀', '玄武', '麒麟', '貔貅', '凤凰', '鲲鹏', '九尾狐', '独角兽', '饕餮', '应龙',
]

function placementPolygon(p) {
  const rad = (p.rotation * Math.PI) / 180
  const c = Math.cos(rad)
  const s = Math.sin(rad)
  return TYPE_DEFS[p.type].local.map((q) => {
    const y = p.flipped ? -q.y : q.y
    return { x: p.x + q.x * c - y * s, y: p.y + q.x * s + y * c }
  })
}

function reflect(p, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
  return { x: 2 * (a.x + t * dx) - p.x, y: 2 * (a.y + t * dy) - p.y }
}

function onSegment(p, a, b, eps = 1e-6) {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
  if (Math.abs(cross) > eps) return false
  const dot = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)
  return dot >= -eps && dot <= (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + eps
}

function boundaryEdges(poly, outline) {
  const result = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    for (let j = 0; j < outline.length; j++) {
      if (onSegment(mid, outline[j], outline[(j + 1) % outline.length], 0.03)) {
        result.push([a, b])
        break
      }
    }
  }
  return result
}

function exteriorEdges(poly, polys, index) {
  const result = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    let shared = false
    for (let j = 0; j < polys.length && !shared; j++) {
      if (j === index) continue
      const other = polys[j]
      for (let k = 0; k < other.length; k++) {
        if (onSegment(mid, other[k], other[(k + 1) % other.length], 1e-7)) {
          shared = true
          break
        }
      }
    }
    if (!shared) result.push([a, b])
  }
  return result
}

function unionOutline(polys, inflate = 1) {
  const geometries = polys.map((poly) => {
    let source = poly
    if (inflate !== 1) {
      const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length
      const cy = poly.reduce((s, p) => s + p.y, 0) / poly.length
      source = poly.map((p) => ({ x: cx + (p.x - cx) * inflate, y: cy + (p.y - cy) * inflate }))
    }
    const pts = simplifyPolygon(source)
    const ring = pts.map((p) => [p.x, p.y])
    ring.push([ring[0][0], ring[0][1]])
    return [ring]
  })
  try {
    const result = polygonClipping.union(...geometries)
    if (result.length !== 1 || result[0].length !== 1) return null
    return simplifyPolygon(result[0][0].slice(0, -1).map((p) => ({ x: p[0], y: p[1] })))
  } catch (err) {
    return null
  }
}

function overlaps(polys) {
  for (let i = 0; i < polys.length; i++) {
    for (let j = i + 1; j < polys.length; j++) {
      if (convexIntersectionArea(polys[i], polys[j]) > 1e-8) return true
    }
  }
  return false
}

function key(points) {
  const minX = Math.min.apply(null, points.map((p) => p.x))
  const minY = Math.min.apply(null, points.map((p) => p.y))
  return points
    .map((p) => `${Math.round((p.x - minX) * 100)},${Math.round((p.y - minY) * 100)}`)
    .sort()
    .join(';')
}

function main() {
  const results = []
  const seen = new Set()
  const stats = { noUnion: 0, noEdge: 0, overlap: 0, badOutline: 0, badMatch: 0, invalid: 0, dup: 0 }

  for (const baseName of Object.keys(ANIMALS_SOURCE.ANIMALS)) {
    const normalized = normalizeOutline(ANIMALS_SOURCE.ANIMALS[baseName])
    const solution = solve(normalized.points)
    if (!solution) continue
    let placements = solution.map(placementToSolution).map((a) => ({
      type: a[0], x: a[1], y: a[2], rotation: a[3], flipped: !!a[4],
    }))

    for (let depth = 0; depth < 2 && results.length < 70; depth++) {
      let mutated = false
      for (let i = 0; i < placements.length && !mutated && results.length < 70; i++) {
        const polys = placements.map(placementPolygon)
        const edges = exteriorEdges(polys[i], polys, i)
        if (!edges.length) stats.noEdge++
        for (const edge of edges) {
          let reflected = polys[i].map((p) => reflect(p, edge[0], edge[1]))
          const all = polys.reduce((acc, p) => acc.concat(p), [])
          const ccx = all.reduce((s, p) => s + p.x, 0) / all.length
          const ccy = all.reduce((s, p) => s + p.y, 0) / all.length
          const rcx = reflected.reduce((s, p) => s + p.x, 0) / reflected.length
          const rcy = reflected.reduce((s, p) => s + p.y, 0) / reflected.length
          let dx = rcx - ccx
          let dy = rcy - ccy
          const dl = Math.hypot(dx, dy) || 1
          dx /= dl
          dy /= dl

          let nextPolys = null
          for (const shift of [0, 0.1, 0.25, 0.5, 1]) {
            const moved = reflected.map((p) => ({ x: p.x + dx * shift, y: p.y + dy * shift }))
            const candidate = polys.slice()
            candidate[i] = moved
            if (!overlaps(candidate)) {
              reflected = moved
              nextPolys = candidate
              break
            }
          }
          if (!nextPolys) {
            stats.overlap++
            continue
          }
          const nextOutline = unionOutline(nextPolys, 1.005)
          if (!nextOutline || nextOutline.length < 6 || nextOutline.length > 26) {
            stats.badOutline++
            continue
          }
          if (Math.abs(area(nextOutline) - 8) > 0.3) {
            stats.badOutline++
            continue
          }
          const k = key(nextOutline)
          if (seen.has(k)) {
            stats.dup++
            continue
          }

          const nextPlacements = placements.map((p, idx) => {
            if (idx !== i) return { ...p }
            const found = matchPlacement(reflected)
            return found ? { type: found.type, x: found.x, y: found.y, rotation: found.rotation, flipped: found.flipped } : null
          })
          if (nextPlacements.some((p) => !p)) {
            stats.badMatch++
            continue
          }

          const level = {
            id: 'pose',
            outline: nextOutline.map((p) => [p.x, p.y]),
            solutions: [nextPlacements.map((p) => [p.type, p.x, p.y, p.rotation, p.flipped ? 1 : 0])],
          }
          if (!validateLevel(normalizeLevel(level)).valid) {
            stats.invalid++
            continue
          }

          seen.add(k)
          results.push({
            title: POSE_NAMES[results.length % POSE_NAMES.length],
            outline: nextOutline.map((p) => ({ x: Number(p.x.toFixed(6)), y: Number(p.y.toFixed(6)) })),
            pieces: nextPlacements.map((p) => ({ ...p, rotation: Number(p.rotation.toFixed(6)) })),
          })
          placements = nextPlacements
          mutated = true
          break
        }
      }
      if (!mutated) break
    }
  }

  writeFileSync(OUT, JSON.stringify(results, null, 2))
  console.log(`生成 ${results.length} 个姿势模板 → ${OUT}`, stats)
}

main()
