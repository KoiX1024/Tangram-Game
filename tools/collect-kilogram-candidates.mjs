// 开发期：从 KiloGram 数据集中为每个动物词收集多个候选图形。
// 与 collect-kilogram.mjs 不同，这里保留同一动物的多个不同剪影，便于人工挑选最可辨认的一个。
// 仅开发期使用，产物不进入小工具包。

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import polygonClipping from 'polygon-clipping'
import { area, simplifyPolygon } from '../src/core/polygon.js'
import { centroid, matchPlacement } from './generate-from-reference.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const FULL = join(root, 'tools', 'reference', 'kilogram-full.json')
const OUT = join(root, 'tools', 'reference', 'kilogram-candidates.json')
const CACHE = join(root, 'tools', 'reference', 'svg')
const SVG_BASE = 'https://raw.githubusercontent.com/lil-lab/kilogram/main/dataset/tangrams-svg/'

const PER_WORD = Number(process.env.PER_WORD || 8)
const CONCURRENCY = Number(process.env.CONCURRENCY || 8)

const ANIMALS = {
  bird: '飞鸟', sparrow: '麻雀', swallow: '飞燕', dove: '斑鸠', pigeon: '鸽子',
  crow: '乌鸦', raven: '渡鸦', eagle: '雄鹰', hawk: '苍鹰', owl: '猫头鹰',
  parrot: '鹦鹉', peacock: '孔雀', flamingo: '火烈鸟', ostrich: '鸵鸟',
  penguin: '企鹅', duck: '鸭子', duckling: '雏鸭', goose: '白鹅', swan: '天鹅',
  chicken: '母鸡', chick: '雏鸡', rooster: '雄鸡', turkey: '火鸡', pelican: '鹈鹕',
  seagull: '海鸥', gull: '鸥鸟', crane: '仙鹤', stork: '鹳', heron: '苍鹭',
  cat: '花猫', kitten: '小猫', dog: '狗', puppy: '小狗', wolf: '狼', fox: '狐狸',
  lion: '狮子', tiger: '老虎', bear: '熊', panda: '熊猫', rabbit: '兔子', hare: '野兔',
  deer: '梅花鹿', elk: '麋鹿', moose: '驼鹿', giraffe: '长颈鹿', camel: '骆驼',
  horse: '骏马', donkey: '驴', zebra: '斑马', cow: '奶牛', bull: '公牛',
  buffalo: '水牛', bison: '野牛', goat: '山羊', sheep: '绵羊', ram: '公羊',
  pig: '猪', boar: '野猪', elephant: '大象', rhino: '犀牛', hippo: '河马',
  monkey: '猴子', ape: '猿', gorilla: '大猩猩', sloth: '树懒', koala: '考拉',
  squirrel: '松鼠', rat: '田鼠', mouse: '老鼠', beaver: '海狸', otter: '水獭',
  skunk: '臭鼬', raccoon: '浣熊', hedgehog: '刺猬', kangaroo: '袋鼠',
  fish: '游鱼', shark: '鲨鱼', whale: '鲸鱼', dolphin: '海豚', seal: '海豹',
  crab: '螃蟹', shrimp: '虾', lobster: '龙虾', octopus: '章鱼', jellyfish: '水母',
  turtle: '海龟', tortoise: '乌龟', frog: '青蛙', toad: '蟾蜍', lizard: '蜥蜴',
  snake: '蛇', crocodile: '鳄鱼', alligator: '短吻鳄', bat: '蝙蝠',
  butterfly: '蝴蝶', moth: '飞蛾', bee: '蜜蜂', ant: '蚂蚁', beetle: '甲虫',
  spider: '蜘蛛', dragonfly: '蜻蜓', grasshopper: '蝗虫', snail: '蜗牛',
  worm: '蚯蚓', caterpillar: '毛毛虫', firefly: '萤火虫', ladybug: '瓢虫',
  dinosaur: '恐龙', scorpion: '蝎子', llama: '羊驼', seahorse: '海马',
  mantis: '螳螂', cobra: '眼镜蛇', poodle: '贵宾犬', starfish: '海星',
  hen: '母鸡', reptile: '壁虎', serpent: '蟒蛇',
}

function normalizeWord(word) {
  const w = String(word || '').toLowerCase().replace(/^a |^an |^the /, '').trim()
  const single = w.split(/\s+/).find((part) => ANIMALS[part])
  return single || null
}

function scoreEntry(annotations) {
  const counts = new Map()
  for (const item of annotations || []) {
    const word = normalizeWord(item.whole && item.whole.wholeAnnotation)
    if (!word) continue
    counts.set(word, (counts.get(word) || 0) + 1)
  }
  let best = null
  const total = (annotations || []).length || 1
  for (const entry of counts) {
    if (!best || entry[1] > best[1]) best = entry
  }
  return best ? { word: best[0], count: best[1], confidence: best[1] / total } : null
}

function parseSvgPolygons(svg) {
  const regex = /<polygon\b[^>]*\bid="([1-7])"[^>]*\bpoints="([^"]+)"/g
  const result = new Map()
  let match
  while ((match = regex.exec(svg))) {
    const id = Number(match[1])
    const points = match[2]
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const parts = pair.split(',').map(Number)
        return { x: parts[0], y: parts[1] }
      })
    result.set(id, simplifyPolygon(points))
  }
  return result.size === 7
    ? Array.from(result.entries()).sort((a, b) => a[0] - b[0]).map((e) => e[1])
    : null
}

async function download(id) {
  const file = join(CACHE, `${id}.svg`)
  if (existsSync(file)) return readFileSync(file, 'utf8')
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${SVG_BASE}${id}.svg`)
      if (!response.ok) return null
      const text = await response.text()
      writeFileSync(file, text)
      return text
    } catch (err) {
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)))
    }
  }
  return null
}

function unionOutline(polygons, scale) {
  for (const inflate of [1.002, 1.005, 1.01, 1.02, 1.04]) {
    const geometries = polygons.map((poly) => {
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
      const union = polygonClipping.union(...geometries)
      if (union && union.length === 1 && union[0].length === 1) {
        return simplifyPolygon(
          union[0][0].slice(0, -1).map((p) => ({ x: p[0], y: p[1] })),
        )
      }
    } catch (err) {
      // 继续尝试更大的膨胀
    }
  }
  return null
}

function buildTemplate(svg) {
  const polygons = parseSvgPolygons(svg)
  if (!polygons) return null
  const total = polygons.reduce((sum, poly) => sum + area(poly), 0)
  if (!(total > 0)) return null
  const scale = Math.sqrt(8 / total)

  const pieces = []
  for (const poly of polygons) {
    const scaled = simplifyPolygon(poly.map((p) => ({ x: p.x * scale, y: p.y * scale })))
    const placement = matchPlacement(scaled)
    if (!placement) return null
    pieces.push(placement)
  }

  const outline = unionOutline(polygons, scale)
  if (!outline) return null
  if (Math.abs(area(outline) - 8) > 0.35) return null
  return { outline, pieces }
}

async function main() {
  mkdirSync(CACHE, { recursive: true })
  const data = JSON.parse(readFileSync(FULL, 'utf8'))

  const groups = new Map()
  for (const id of Object.keys(data)) {
    const entry = data[id]
    const scored = scoreEntry(entry.annotations)
    if (!scored) continue
    const list = groups.get(scored.word) || []
    list.push({
      id,
      word: scored.word,
      title: ANIMALS[scored.word],
      confidence: scored.confidence,
      count: scored.count,
      snd: Number(entry.snd || 0),
      pnd: Number(entry.pnd || 0),
      psa: Number(entry.psa || 0),
    })
    groups.set(scored.word, list)
  }

  const selected = []
  for (const [word, list] of groups) {
    list.sort((a, b) => b.confidence - a.confidence || a.snd - b.snd || a.id.localeCompare(b.id))
    selected.push(...list.slice(0, PER_WORD))
  }
  console.log(`候选 ${selected.length} 个，覆盖 ${groups.size} 个动物词`)

  const templates = []
  let done = 0
  let index = 0
  async function worker() {
    while (index < selected.length) {
      const item = selected[index++]
      const svg = await download(item.id)
      done++
      if (done % 50 === 0) console.log(`进度 ${done}/${selected.length}`)
      if (!svg) continue
      const built = buildTemplate(svg)
      if (!built) continue
      templates.push({
        id: item.id,
        word: item.word,
        title: item.title,
        confidence: Number(item.confidence.toFixed(3)),
        snd: item.snd,
        outline: built.outline.map((p) => [Number(p.x.toFixed(5)), Number(p.y.toFixed(5))]),
        pieces: built.pieces.map((p) => [
          p.type,
          Number(p.x.toFixed(6)),
          Number(p.y.toFixed(6)),
          Number(p.rotation.toFixed(4)),
          p.flipped ? 1 : 0,
        ]),
      })
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))

  templates.sort((a, b) => a.word.localeCompare(b.word) || b.confidence - a.confidence)
  writeFileSync(OUT, JSON.stringify(templates, null, 2))
  console.log(`成功还原 ${templates.length} 个候选 → ${OUT}`)

  const counts = new Map()
  for (const item of templates) counts.set(item.word, (counts.get(item.word) || 0) + 1)
  const rows = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])
  console.log(rows.map(([w, n]) => `${ANIMALS[w]}(${w}):${n}`).join('  '))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
