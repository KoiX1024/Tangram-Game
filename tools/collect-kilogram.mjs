// 从 KiloGram 数据集中挑选动物题材关卡：读取标注中的动物名称，
// 下载对应 SVG，解析 7 块拼块坐标，生成统一模板供关卡生成器使用。
// 仅开发期使用。

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { area, simplifyPolygon } from '../src/core/polygon.js'
import { centroid, matchPlacement } from './generate-from-reference.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const FULL = join(root, 'tools', 'reference', 'kilogram-full.json')
const OUT = join(root, 'tools', 'reference', 'kilogram-animals.json')
const SVG_BASE = 'https://raw.githubusercontent.com/lil-lab/kilogram/main/dataset/tangrams-svg/'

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
  mantis: '螳螂', dragonfly: '蜻蜓', cobra: '眼镜蛇', poodle: '贵宾犬',
  starfish: '海星', hen: '母鸡', reptile: '壁虎', serpent: '蟒蛇',
}

function normalizeWord(word) {
  const w = String(word || '').toLowerCase().replace(/^a |^an |^the /, '').trim()
  const single = w.split(/\s+/).find((part) => ANIMALS[part])
  return single || null
}

function mostCommonAnimal(annotations) {
  const counts = new Map()
  for (const item of annotations || []) {
    const word = normalizeWord(item.whole && item.whole.wholeAnnotation)
    if (!word) continue
    counts.set(word, (counts.get(word) || 0) + 1)
  }
  let best = null
  for (const entry of counts) {
    if (!best || entry[1] > best[1]) best = entry
  }
  return best ? best[0] : null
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
  return result.size === 7 ? Array.from(result.entries()).sort((a, b) => a[0] - b[0]).map((e) => e[1]) : null
}

async function main() {
  const data = JSON.parse(readFileSync(FULL, 'utf8'))
  const candidates = []
  for (const id of Object.keys(data)) {
    const word = mostCommonAnimal(data[id].annotations)
    if (word && ANIMALS[word]) candidates.push({ id, word, title: ANIMALS[word] })
  }

  const usedWords = new Set()
  const selected = []
  for (const candidate of candidates) {
    if (usedWords.has(candidate.word)) continue
    usedWords.add(candidate.word)
    selected.push(candidate)
    if (selected.length >= 80) break
  }

  const templates = []
  for (const item of selected) {
    let svg
    try {
      const response = await fetch(`${SVG_BASE}${item.id}.svg`)
      if (!response.ok) continue
      svg = await response.text()
    } catch (err) {
      continue
    }
    const polygons = parseSvgPolygons(svg)
    if (!polygons) continue

    const total = polygons.reduce((sum, poly) => sum + area(poly), 0)
    const scale = Math.sqrt(8 / total)
    const pieces = []
    let ok = true
    for (const poly of polygons) {
      const scaled = simplifyPolygon(poly.map((p) => ({ x: p.x * scale, y: p.y * scale })))
      const placement = matchPlacement(scaled)
      if (!placement) {
        ok = false
        break
      }
      pieces.push(placement)
    }
    if (!ok) continue

    let union = null
    for (const inflate of [1.002, 1.005, 1.01, 1.02]) {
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
        const pc = (await import('polygon-clipping')).default
        union = pc.union(...geometries)
      } catch (err) {
        union = null
      }
      if (union && union.length === 1 && union[0].length === 1) break
      union = null
    }
    if (!union) continue

    const outline = simplifyPolygon(
      union[0][0].slice(0, -1).map((p) => ({ x: p[0], y: p[1] })),
    )
    templates.push({ id: item.id, title: item.title, word: item.word, outline, pieces })
    console.log(`${item.title} (${item.id})`)
    if (templates.length >= 70) break
  }

  writeFileSync(OUT, JSON.stringify(templates, null, 2))
  console.log(`收集 ${templates.length} 个动物模板 → ${OUT}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
