// 开发期：把清理后的 OMerkl/手工关卡快照到 reference，供 build-card-levels 反复使用。
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { RAW_LEVELS } from '../src/data/levels.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'tools', 'reference', 'base-levels.json')

const base = RAW_LEVELS.filter((level) => level.source !== 'card')
writeFileSync(OUT, JSON.stringify(base, null, 2))
console.log(`快照 ${base.length} 个基础关卡 → ${OUT}`)
