// 将兔子关卡替换为按图片姿态重做的剪影与解法。
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { RAW_LEVELS } from '../src/data/levels.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'src', 'data', 'levels.js')

const outline = [
  [-4, 2], [-3, 2], [-2, 3], [-2, 1], [-1, 1], [-1, 0], [0, 0],
  [0, 1], [-1, 2], [0, 3], [-1, 4], [-1, 3], [-3, 5], [-3, 4],
  [-4, 4], [-3, 3],
]
const solution = [
  ['square', -0.5, 0.5, 90, 0],
  ['medium', -1, 1.333333, 225, 0],
  ['large', -1.333333, 2.333333, 270, 0],
  ['large', -2.333333, 3.666667, 0, 0],
  ['parallelogram', -3, 2.5, 0, 0],
  ['small', -3.333333, 3.666667, 180, 0],
  ['small', -0.666667, 3.333333, 0, 0],
]

const index = RAW_LEVELS.findIndex((level) => level.title === '兔')
if (index < 0) throw new Error('未找到兔子关卡')

const updated = RAW_LEVELS.slice()
updated[index] = { ...updated[index], outline, solutions: [solution] }
const check = validateLevel(normalizeLevel(updated[index]))
if (!check.valid) throw new Error(`兔子关卡校验失败：${check.errors.join('; ')}`)

const header = `// 由 tools/curate-levels.mjs 清理，兔子关卡由 tools/update-rabbit.mjs 重做。
// 数据源：OMerkel/Tangram（MIT）与 KiloGram（仅作参考，已剔除不可辨认图形）。
// 坐标单位：小三角直角边 = 1。解法格式：[type, x, y, rotationDeg, flipped]

`
writeFileSync(OUT, header + `export const RAW_LEVELS = ${JSON.stringify(updated, null, 2)}\n`)
console.log('兔子关卡已替换并通过校验')
