// 开发期：在已可拼的动物摆法上做受控变形，生成更多不同的动物剪影模板。
// 变形后的并集即新剪影，原摆法就是解法，再用判定器复核。

import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import polygonClipping from 'polygon-clipping'

import { TYPE_DEFS } from '../src/core/pieces.js'
import { area, convexIntersectionArea, simplifyPolygon } from '../src/core/polygon.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'
import { ANIMALS, normalizeOutline, placementToSolution, solve } from './generate-animal-levels.mjs'
import { centroid, matchPlacement } from './generate-from-reference.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'tools/reference', 'evolved-animals.json')

const NAMES = [
  '袋鼠', '考拉', '树懒', '刺猬', '水獭', '海狸', '浣熊', '臭鼬', '鼹鼠', '田鼠',
  '野猪', '麋鹿', '驯鹿', '狍子', '羚羊', '斑马', '驴', '牦牛', '羊驼', '猴子',
  '猩猩', '狒狒', '狐狸', '郊狼', '豺', '猞猁', '豹', '猎豹', '美洲狮', '狼',
  '鳄', '蜥蜴', '壁虎', '巨蜥', '海蛇', '响尾蛇', '蝮蛇', '蟒', '眼镜王蛇',
  '龟', '鳖', '海星', '海胆', '珊瑚', '水母', '章鱼', '鱿鱼', '龙虾', '寄居蟹',
  '螳螂', '蟋蟀', '蝗虫', '蜻蜓', '豆娘', '金龟子', '瓢虫', '萤火虫', '蜘蛛', '蝎子',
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

function unionOutline(polys) {
  const geometries = polys.map((poly) => {
    const pts = simplifyPolygon(poly)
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
  const b = {
    minX: Math.min.apply(null, points.map((p) => p.x)),
    minY: Math.min.apply(null, points.map((p) => p.y)),
  }
  return points
    .map((p) => `${Math.round((p.x - b.minX) * 100)},${Math.round((p.y - b.minY) * 100)}`)
    .sort()
    .join(';')
}

function main() {
  const results = []
  const seen = new Set()
  const stats = { overlap: 0, union: 0, area: 0, invalid: 0, duplicate: 0 }

  for (const baseName of Object.keys(ANIMALS)) {
    const normalized = normalizeOutline(ANIMALS[baseName])
    const solution = solve(normalized.points)
    if (!solution) continue
    const placements = solution.map(placementToSolution).map((a) => ({
      type: a[0],
      x: a[1],
      y: a[2],
      rotation: a[3],
      flipped: !!a[4],
    }))

    for (const pieceIndex of [0, 1, 2, 3, 4, 5, 6]) {
      for (const rotationDelta of [45, 90, -45, -90]) {
        for (const dx of [-2, -1, -0.5, 0, 0.5, 1, 2]) {
          for (const dy of [-2, -1, -0.5, 0, 0.5, 1, 2]) {
          const candidate = placements.map((p, i) => ({ ...p }))
          candidate[pieceIndex].rotation += rotationDelta
          candidate[pieceIndex].x += dx
          candidate[pieceIndex].y += dy
          const polys = candidate.map(placementPolygon)
          if (overlaps(polys)) {
            stats.overlap++
            continue
          }
          const outline = unionOutline(polys)
          if (!outline || outline.length < 6 || outline.length > 24) {
            stats.union++
            continue
          }
          const outlineArea = area(outline)
          if (Math.abs(outlineArea - 8) > 0.3) {
            stats.area++
            continue
          }
          stats.passed = (stats.passed || 0) + 1
          const k = key(outline)
          if (seen.has(k)) {
            stats.duplicate++
            continue
          }

          const normalizedCandidate = placementsToRaw(candidate)
          const level = {
            id: 'evolved',
            outline: normalizedCandidate.outline.map((p) => [p.x, p.y]),
            solutions: [candidate.map((p) => [p.type, p.x, p.y, p.rotation, p.flipped ? 1 : 0])],
          }
          if (!validateLevel(normalizeLevel(level)).valid) {
            stats.invalid++
            continue
          }
          seen.add(k)
          results.push({
            title: NAMES[results.length % NAMES.length],
            outline: outline.map((p) => ({ x: Number(p.x.toFixed(6)), y: Number(p.y.toFixed(6)) })),
            pieces: candidate.map((p) => ({
              ...p,
              rotation: Number(p.rotation.toFixed(6)),
            })),
          })
          if (results.length >= 70) break
          }
          if (results.length >= 70) break
        }
        if (results.length >= 70) break
      }
      if (results.length >= 70) break
    }
    if (results.length >= 70) break
  }

  writeFileSync(OUT, JSON.stringify(results, null, 2))
  console.log(`生成 ${results.length} 个变形动物模板 → ${OUT}`, stats)
}

function placementsToRaw(candidate) {
  const polys = candidate.map(placementPolygon)
  return { outline: unionOutline(polys) }
}

main()
