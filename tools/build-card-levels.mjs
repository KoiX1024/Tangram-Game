// 开发期：按 card.txt 的 100 个动物名称生成完整关卡数据。
// 优先使用 KiloGram 人工挑选的可辨认剪影；同科动物复用相近剪影并做旋转/镜像区分。
// 生成前会校验每一关的 7 块解法，任何一关失败都会中止。

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { RAW_LEVELS } from '../src/data/levels.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'src', 'data', 'levels.js')
const CANDIDATES = join(root, 'tools', 'reference', 'kilogram-candidates.json')
const BASE_SNAPSHOT = join(root, 'tools', 'reference', 'base-levels.json')

const CHAPTER_SIZE = 25
const CHAPTER_TITLES = ['萌宠', '草原', '飞羽', '奇珍']

// 名称 → 模板与变体。变体 0-3 为旋转，4-7 为镜像 + 旋转。
// 模板名：base:<现有 OMerkl/手工关卡标题> 或 kilo:<KiloGram 图形 id>。
const MAPPING = [
  // 第 1 章：萌宠（1-25）
  { title: '猫', source: 'base:卧猫', variant: 0 },
  { title: '狗', source: 'kilo:page8-234', variant: 0 },
  { title: '兔子', source: 'base:兔', variant: 0 },
  { title: '鱼', source: 'kilo:page6-123', variant: 0 },
  { title: '小鸟', source: 'kilo:page8-22', variant: 0 },
  { title: '鸭子', source: 'kilo:page7-145', variant: 0 },
  { title: '天鹅', source: 'kilo:page8-18', variant: 0 },
  { title: '乌龟', source: 'kilo:page1-142', variant: 0 },
  { title: '企鹅', source: 'kilo:page8-147', variant: 0 },
  { title: '大象', source: 'kilo:page3-157', variant: 0 },
  { title: '马', source: 'kilo:page5-86', variant: 0 },
  { title: '蝴蝶', source: 'kilo:page4-180', variant: 0 },
  { title: '青蛙', source: 'kilo:page3-7', variant: 0 },
  { title: '母鸡', source: 'kilo:page4-92', variant: 0 },
  { title: '公鸡', source: 'kilo:page5-65', variant: 0 },
  { title: '老鼠', source: 'kilo:page2-101', variant: 0 },
  { title: '松鼠', source: 'kilo:page5-94', variant: 0 },
  { title: '狐狸', source: 'kilo:page5-85', variant: 0 },
  { title: '熊', source: 'kilo:page6-140', variant: 0 },
  { title: '鹿', source: 'kilo:page6-135', variant: 0 },
  { title: '长颈鹿', source: 'kilo:page2-155', variant: 0 },
  { title: '狮子', source: 'base:虎', variant: 4 },
  { title: '老虎', source: 'base:虎', variant: 0 },
  { title: '猴子', source: 'kilo:page5-217', variant: 0 },
  { title: '袋鼠', source: 'kilo:page6-205', variant: 0 },

  // 第 2 章：草原（26-50）
  { title: '熊猫', source: 'kilo:page6-140', variant: 4 },
  { title: '考拉', source: 'kilo:page3-166', variant: 4 },
  { title: '狼', source: 'kilo:page5-85', variant: 4 },
  { title: '山羊', source: 'kilo:page1-27', variant: 0 },
  { title: '绵羊', source: 'kilo:page7-217', variant: 0 },
  { title: '奶牛', source: 'kilo:page9-32', variant: 0 },
  { title: '斑马', source: 'kilo:page5-86', variant: 4 },
  { title: '河马', source: 'kilo:page4-233', variant: 0 },
  { title: '犀牛', source: 'kilo:page4-58', variant: 0 },
  { title: '骆驼', source: 'kilo:page8-21', variant: 0 },
  { title: '驴', source: 'kilo:page7-217', variant: 4 },
  { title: '野猪', source: 'kilo:page1-13', variant: 0 },
  { title: '刺猬', source: 'kilo:page5-94', variant: 4 },
  { title: '水獭', source: 'kilo:page7-34', variant: 1 },
  { title: '海豹', source: 'kilo:page7-34', variant: 0 },
  { title: '鳄鱼', source: 'kilo:page4-249', variant: 0 },
  { title: '蛇', source: 'kilo:page4-155', variant: 0 },
  { title: '蜥蜴', source: 'kilo:page3-188', variant: 0 },
  { title: '恐龙', source: 'kilo:page1-44', variant: 0 },
  { title: '火烈鸟', source: 'kilo:page5-75', variant: 0 },
  { title: '孔雀', source: 'kilo:page4-180', variant: 4 },
  { title: '啄木鸟', source: 'kilo:page3-61', variant: 0 },
  { title: '鹦鹉', source: 'kilo:page3-56', variant: 0 },
  { title: '猫头鹰', source: 'kilo:page6-31', variant: 0 },
  { title: '老鹰', source: 'kilo:page7-105', variant: 0 },

  // 第 3 章：飞羽（51-75）
  { title: '秃鹫', source: 'kilo:page7-105', variant: 4 },
  { title: '鹤', source: 'kilo:page5-38', variant: 0 },
  { title: '鸵鸟', source: 'kilo:page5-6', variant: 0 },
  { title: '蜘蛛', source: 'kilo:page6-143', variant: 0 },
  { title: '蜜蜂', source: 'kilo:page5-74', variant: 0 },
  { title: '蜻蜓', source: 'kilo:page7-101', variant: 0 },
  { title: '螃蟹', source: 'kilo:page5-101', variant: 0 },
  { title: '龙虾', source: 'kilo:page3-187', variant: 0 },
  { title: '章鱼', source: 'kilo:page6-143', variant: 4 },
  { title: '海豚', source: 'kilo:page4-33', variant: 0 },
  { title: '鲨鱼', source: 'kilo:page1-42', variant: 0 },
  { title: '鲸鱼', source: 'kilo:page5-28', variant: 0 },
  { title: '虎鲸', source: 'base:海豚', variant: 0 },
  { title: '鲸鲨', source: 'kilo:page1-42', variant: 4 },
  { title: '海龟', source: 'kilo:page6-212', variant: 0 },
  { title: '海狮', source: 'kilo:page7-34', variant: 2 },
  { title: '海象', source: 'kilo:page4-233', variant: 4 },
  { title: '鲑鱼', source: 'kilo:page6-123', variant: 4 },
  { title: '鲤鱼', source: 'base:锦鲤', variant: 0 },
  { title: '鲶鱼', source: 'base:锦鲤', variant: 4 },
  { title: '剑鱼', source: 'base:飞鱼', variant: 0 },
  { title: '鳐鱼', source: 'base:飞鱼', variant: 4 },
  { title: '水母', source: 'kilo:page3-67', variant: 0 },
  { title: '海马', source: 'kilo:page5-102', variant: 0 },
  { title: '海星', source: 'kilo:page5-101', variant: 4 },

  // 第 4 章：奇珍（76-100）
  { title: '鹈鹕', source: 'kilo:page6-245', variant: 0 },
  { title: '信天翁', source: 'kilo:page7-161', variant: 0 },
  { title: '蝙蝠', source: 'kilo:page1-10', variant: 0 },
  { title: '猎豹', source: 'kilo:page5-96', variant: 0 },
  { title: '美洲豹', source: 'kilo:page5-96', variant: 4 },
  { title: '大猩猩', source: 'kilo:page4-204', variant: 0 },
  { title: '黑猩猩', source: 'kilo:page5-217', variant: 4 },
  { title: '狒狒', source: 'kilo:page4-204', variant: 4 },
  { title: '猞猁', source: 'base:卧猫', variant: 4 },
  { title: '美洲狮', source: 'kilo:page5-96', variant: 0 },
  { title: '北极熊', source: 'kilo:page6-140', variant: 4 },
  { title: '树懒', source: 'kilo:page3-166', variant: 0 },
  { title: '食蚁兽', source: 'kilo:page7-217', variant: 1 },
  { title: '穿山甲', source: 'kilo:page4-249', variant: 4 },
  { title: '犰狳', source: 'kilo:page1-142', variant: 4 },
  { title: '独角鲸', source: 'kilo:page5-28', variant: 4 },
  { title: '伞蜥蜴', source: 'kilo:page1-44', variant: 4 },
  { title: '变色龙', source: 'kilo:page3-188', variant: 4 },
  { title: '蝎子', source: 'kilo:page5-89', variant: 0 },
  { title: '螳螂', source: 'kilo:page2-129', variant: 0 },
  { title: '蝉', source: 'kilo:page5-12', variant: 0 },
  { title: '蜘蛛蟹', source: 'kilo:page6-143', variant: 0 },
  { title: '帝王企鹅', source: 'kilo:page8-147', variant: 4 },
  { title: '火鸡', source: 'kilo:page5-65', variant: 4 },
  { title: '凤凰', source: 'kilo:page8-22', variant: 4 },
]

const ZODIAC = new Set(['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'])

function transformTemplate(template, variant) {
  const turns = variant % 4
  const mirrored = variant >= 4
  const outline = template.outline.map((p) => {
    let x = mirrored ? -p.x : p.x
    let y = p.y
    for (let i = 0; i < turns; i++) {
      const nx = -y
      const ny = x
      x = nx
      y = ny
    }
    return [x, y]
  })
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
    return [p.type, x, y, rotation, flipped ? 1 : 0]
  })
  return { outline, solution }
}

function loadTemplates() {
  const templates = new Map()
  const baseLevels = existsSync(BASE_SNAPSHOT)
    ? JSON.parse(readFileSync(BASE_SNAPSHOT, 'utf8'))
    : RAW_LEVELS
  for (const level of baseLevels) {
    if (level.source === 'card') continue
    if (templates.has(`base:${level.title}`)) continue
    templates.set(`base:${level.title}`, {
      outline: level.outline.map((p) => ({ x: p[0], y: p[1] })),
      pieces: level.solutions[0].map((p) => ({
        type: p[0],
        x: p[1],
        y: p[2],
        rotation: p[3],
        flipped: !!p[4],
      })),
      source: level.source || 'omerkel',
    })
  }
  const candidates = JSON.parse(readFileSync(CANDIDATES, 'utf8'))
  for (const item of candidates) {
    templates.set(`kilo:${item.id}`, {
      outline: item.outline.map((p) => ({ x: p[0], y: p[1] })),
      pieces: item.pieces.map((p) => ({
        type: p[0],
        x: p[1],
        y: p[2],
        rotation: p[3],
        flipped: !!p[4],
      })),
      source: 'card',
    })
  }
  return templates
}

function buildLevels(templates) {
  const levels = []
  const usedTitles = new Set()
  for (let index = 0; index < MAPPING.length; index++) {
    const item = MAPPING[index]
    if (usedTitles.has(item.title)) throw new Error(`动物名称重复：${item.title}`)
    usedTitles.add(item.title)

    const template = templates.get(item.source)
    if (!template) throw new Error(`缺少模板 ${item.source}（${item.title}）`)
    const chapter = Math.floor(index / CHAPTER_SIZE) + 1
    const inChapter = (index % CHAPTER_SIZE) + 1
    const { outline, solution } = transformTemplate(template, item.variant)
    const level = {
      id: `ch${chapter}-${String(inChapter).padStart(2, '0')}`,
      title: item.title,
      chapter,
      difficulty: chapter <= 1 ? 1 : chapter <= 3 ? 2 : 3,
      par: 70 + (chapter - 1) * 20,
      tags: ZODIAC.has(item.title) ? ['animal', 'card', 'zodiac'] : ['animal', 'card'],
      source: template.source,
      decor: null,
      outline,
      solutions: [solution],
    }
    const check = validateLevel(normalizeLevel(level))
    if (!check.valid) {
      throw new Error(`第 ${index + 1} 关「${item.title}」校验失败：${check.errors.join('; ')}`)
    }
    levels.push(level)
  }
  return levels
}

const levels = buildLevels(loadTemplates())
const header = `// 由 tools/build-card-levels.mjs 按 card.txt 生成，共 ${levels.length} 关。
// 图形来源：OMerkel/Tangram（MIT）、手工设计、KiloGram（授权说明见 tools/reference/README.md）。
// 坐标单位：小三角直角边 = 1。解法格式：[type, x, y, rotationDeg, flipped]

`
writeFileSync(OUT, header + `export const RAW_LEVELS = ${JSON.stringify(levels, null, 2)}\n`)
console.log(`生成 ${levels.length} 关，${CHAPTER_TITLES.length} 章，标题唯一 ${new Set(levels.map((l) => l.title)).size} 个`)
for (let c = 1; c <= CHAPTER_TITLES.length; c++) {
  const list = levels.filter((l) => l.chapter === c)
  console.log(`第 ${c} 章 ${CHAPTER_TITLES[c - 1]}：${list.map((l) => l.title).join('、')}`)
}
