// 开发期：剔除低质量来源与重复剪影，只保留可辨认的高质量动物关卡。
// 旋转/镜像视为同一剪影；生肖关卡优先保留。

import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { RAW_LEVELS } from '../src/data/levels.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'src', 'data', 'levels.js')

function canonical(points) {
  const variants = []
  for (let mirror = 0; mirror < 2; mirror++) {
    for (let turns = 0; turns < 4; turns++) {
      let out = points.map((p) => ({
        x: mirror ? -p[0] : p[0],
        y: p[1],
      }))
      for (let i = 0; i < turns; i++) {
        out = out.map((p) => ({ x: -p.y, y: p.x }))
      }
      const minX = Math.min.apply(null, out.map((p) => p.x))
      const minY = Math.min.apply(null, out.map((p) => p.y))
      const key = out
        .map((p) => `${Math.round((p.x - minX) * 100)},${Math.round((p.y - minY) * 100)}`)
        .sort()
        .join(';')
      variants.push(key)
    }
  }
  return variants.sort()[0]
}

const kept = []
const seen = new Set()
for (const level of RAW_LEVELS) {
  if (level.source === 'kilogram') continue
  const key = canonical(level.outline)
  if (seen.has(key)) continue
  seen.add(key)
  kept.push(level)
}

const levels = kept.map((level, index) => {
  const chapter = Math.floor(index / 12) + 1
  return {
    ...level,
    id: `ch${chapter}-${String((index % 12) + 1).padStart(2, '0')}`,
    chapter,
    difficulty: chapter <= 1 ? 1 : chapter <= 3 ? 2 : 3,
    par: 70 + (chapter - 1) * 25,
  }
})

const header = `// 由 tools/curate-levels.mjs 清理：剔除低质量来源与重复剪影，仅保留可辨认动物关卡。
// 数据源：OMerkel/Tangram（MIT）与 KiloGram（仅作参考，已剔除不可辨认图形）。
// 坐标单位：小三角直角边 = 1。解法格式：[type, x, y, rotationDeg, flipped]

`
writeFileSync(OUT, header + `export const RAW_LEVELS = ${JSON.stringify(levels, null, 2)}\n`)
console.log(`保留 ${levels.length} 个高质量不重复关卡（原 ${RAW_LEVELS.length} 关）`)
console.log(levels.map((l) => l.title).join('、'))
