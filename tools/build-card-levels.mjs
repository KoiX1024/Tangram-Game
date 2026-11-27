// 开发期：读取 tools/reference/fitted-levels.json（由 fit-silhouettes.mjs 生成），
// 按 card.txt 的 100 个动物名称生成 src/data/levels.js。每关都会通过判定校验，任何一关失败都会中止。

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { normalizeLevel, validateLevel } from '../src/core/level.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'src', 'data', 'levels.js')
const CARD = join(root, 'card.txt')
const FITTED = join(root, 'tools', 'reference', 'fitted-levels.json')

const CHAPTER_SIZE = 25
const CHAPTER_TITLES = ['萌宠', '草原', '飞羽', '奇珍']

const ZODIAC = new Set(['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'])

if (!existsSync(FITTED)) {
  throw new Error('缺少 tools/reference/fitted-levels.json，请先运行 node tools/fit-silhouettes.mjs')
}

const names = readFileSync(CARD, 'utf8')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean)
const fitted = JSON.parse(readFileSync(FITTED, 'utf8'))

const levels = names.map((title, index) => {
  const entry = fitted[title]
  if (!entry) throw new Error(`第 ${index + 1} 关「${title}」缺少拟合结果`)
  const chapter = Math.floor(index / CHAPTER_SIZE) + 1
  const inChapter = (index % CHAPTER_SIZE) + 1
  const level = {
    id: `ch${chapter}-${String(inChapter).padStart(2, '0')}`,
    title,
    chapter,
    difficulty: chapter <= 1 ? 1 : chapter <= 3 ? 2 : 3,
    par: 70 + (chapter - 1) * 20,
    tags: ZODIAC.has(title) ? ['animal', 'card', 'zodiac'] : ['animal', 'card'],
    source: 'card',
    decor: null,
    outline: entry.outline,
    solutions: [entry.solution],
  }
  const check = validateLevel(normalizeLevel(level))
  if (!check.valid) {
    throw new Error(`第 ${index + 1} 关「${title}」校验失败：${check.errors.join('; ')}`)
  }
  return level
})

const header = `// 由 tools/build-card-levels.mjs 按 card.txt 生成，共 ${levels.length} 关。
// 剪影：由 tools/fit-silhouettes.mjs 把动物剪影拟合为 7 块拼块的并集，并与解法一起固化。
// 剪影图形来源与署名见 tools/reference/silhouettes/CREDITS.md。
// 坐标单位：小三角直角边 = 1。解法格式：[type, x, y, rotationDeg, flipped]

`
writeFileSync(OUT, header + `export const RAW_LEVELS = ${JSON.stringify(levels, null, 2)}\n`)
console.log(`生成 ${levels.length} 关，${CHAPTER_TITLES.length} 章，标题唯一 ${new Set(levels.map((l) => l.title)).size} 个`)
for (let c = 1; c <= CHAPTER_TITLES.length; c++) {
  const list = levels.filter((l) => l.chapter === c)
  console.log(`第 ${c} 章 ${CHAPTER_TITLES[c - 1]}：${list.map((l) => l.title).join('、')}`)
}
