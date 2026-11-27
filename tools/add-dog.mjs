// 新增“狗”关卡：身体、方头与耳朵的横向姿态，7 块拼块已校验。
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { RAW_LEVELS } from '../src/data/levels.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'src', 'data', 'levels.js')

const level = {
  id: 'ch2-13',
  title: '狗',
  chapter: 2,
  difficulty: 2,
  par: 90,
  tags: ['animal'],
  source: 'handmade',
  decor: null,
  outline: [[-1, 1], [0, 0], [3, 0], [2, 1], [5, 1], [3, 3], [1, 1], [0, 1], [1, 2], [0, 2]],
  solutions: [[
    ['medium', 0, 0.666667, 45, 0],
    ['large', 1.333333, 0.666667, 90, 0],
    ['parallelogram', 0, 1.5, 180, 0],
    ['square', 2.5, 1.5, 180, 0],
    ['small', 2.333333, 0.333333, 0, 0],
    ['small', 2.666667, 2.333333, 90, 0],
    ['large', 3.666667, 1.666667, 0, 0],
  ]],
}

if (RAW_LEVELS.some((item) => item.title === level.title)) {
  console.log('狗关卡已存在，跳过')
  process.exit(0)
}
const check = validateLevel(normalizeLevel(level))
if (!check.valid) throw new Error(`狗关卡校验失败：${check.errors.join('; ')}`)

const updated = RAW_LEVELS.concat(level)
const header = `// 由工具生成并人工核对：动物剪影关卡（含 12 生肖），重复与低质量关卡已剔除。
// 坐标单位：小三角直角边 = 1。解法格式：[type, x, y, rotationDeg, flipped]

`
writeFileSync(OUT, header + `export const RAW_LEVELS = ${JSON.stringify(updated, null, 2)}\n`)
console.log(`新增狗关卡，当前共 ${updated.length} 关`)
