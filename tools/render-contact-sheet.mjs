// 开发期：生成全部关卡剪影联系表，便于人工核对图形与动物名称是否匹配。
// 用法：node tools/render-contact-sheet.mjs，然后打开 /editor/contact-sheet.html

import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { LEVELS } from '../src/data/catalog.js'
import { bounds } from '../src/core/polygon.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'editor', 'contact-sheet.html')

let cards = ''
for (let i = 0; i < LEVELS.length; i++) {
  const level = LEVELS[i]
  const b = bounds(level.outline)
  const pad = 0.3
  const w = b.width + pad * 2
  const h = b.height + pad * 2
  const scale = Math.min(200 / w, 200 / h)
  const points = level.outline
    .map((p) => `${((p.x - b.minX + pad) * scale).toFixed(2)},${((p.y - b.minY + pad) * scale).toFixed(2)}`)
    .join(' ')
  cards += `<div class="card">
    <div class="head"><span>${i + 1}</span><b>${level.title}</b><small>${b.width.toFixed(2)}×${b.height.toFixed(2)}</small></div>
    <svg viewBox="0 0 200 200" width="200" height="200">
      <polygon points="${points}" fill="#222831" stroke="#6f7a8a" stroke-width="1.4" />
    </svg>
  </div>`
}

const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>动物剪影联系表</title>
<style>
body { margin:0; padding:18px; background:#0b0c0f; color:#eceef2; font:13px -apple-system,sans-serif; }
h1 { font-size:18px; margin:0 0 14px; }
.grid { display:grid; grid-template-columns:repeat(5, 220px); gap:12px; }
.card { border:1px solid #262b34; border-radius:10px; background:#111318; padding:8px; text-align:center; }
.head { display:flex; justify-content:space-between; align-items:baseline; margin-bottom:4px; }
.head span { color:#6b727e; font-size:10px; }
.head b { color:#e0a458; font-size:13px; }
.head small { color:#6b727e; font-size:9px; }
svg { display:block; margin:auto; background:#0e0f12; border-radius:6px; }
</style></head><body>
<h1>${LEVELS.length} 关动物剪影联系表（用于人工核对）</h1>
<div class="grid">${cards}</div>
</body></html>
`
writeFileSync(out, html)
console.log(`生成 ${out}`)
