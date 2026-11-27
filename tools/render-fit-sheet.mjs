// 开发期：生成「目标剪影 / 拼出的七巧板」对照页，用于人工检查每关是否像对应动物。
// 用法：node tools/render-fit-sheet.mjs [动物名 ...]，然后打开 /editor/fit-sheet.html（不带参数时输出全部 100 关）

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { piecePolygon } from '../src/core/pieces.js'
import { bounds } from '../src/core/polygon.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(root, 'editor', 'fit-sheet.html')
const CARD = join(root, 'card.txt')
const FITTED = join(root, 'tools', 'reference', 'fitted-levels.json')

const COLORS = {
  large: '#ff6b6b',
  medium: '#ffd166',
  small: '#06d6a0',
  square: '#118ab2',
  parallelogram: '#c77dff',
}

const only = process.argv.slice(2)
const names = readFileSync(CARD, 'utf8')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter((n) => n && (only.length === 0 || only.includes(n)))
const card = readFileSync(CARD, 'utf8').split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
const fitted = JSON.parse(readFileSync(FITTED, 'utf8'))

let cards = ''
names.forEach((title) => {
  const i = card.indexOf(title)
  const entry = fitted[title]
  if (!entry) return
  const outline = entry.outline.map(([x, y]) => ({ x, y }))
  const b = bounds(outline)
  const pad = 0.3
  const scale = 190 / Math.max(b.width + pad * 2, b.height + pad * 2)
  const tx = (p) => ((p.x - b.minX + pad) * scale).toFixed(2)
  const ty = (p) => ((p.y - b.minY + pad) * scale).toFixed(2)
  const size = (b.width + pad * 2) * scale
  const h = (b.height + pad * 2) * scale
  const pieces = entry.solution
    .map(([type, x, y, rot, flip]) => {
      const poly = piecePolygon({ type, x, y, rotation: (rot * Math.PI) / 180, flipped: !!flip })
      const pts = poly.map((p) => `${tx(p)},${ty(p)}`).join(' ')
      return `<polygon points="${pts}" fill="${COLORS[type]}" fill-opacity="0.85" stroke="#0b0c0f" stroke-width="0.8"/>`
    })
    .join('')
  const encoded = encodeURI(`../tools/reference/silhouettes/${title}.svg`)
  const weakClass = entry.iou < 0.8 ? " weak" : ""
  cards += `<div class="card${weakClass}">
    <div class="head"><span>${i + 1}</span><b>${title}</b><small>IoU ${entry.iou.toFixed(3)}</small></div>
    <div class="pair">
      <img src="${encoded}" alt="${title}" width="150" height="150" />
      <svg viewBox="0 0 ${size.toFixed(2)} ${h.toFixed(2)}" width="190" height="190">${pieces}</svg>
    </div>
  </div>`
})

const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>动物剪影对照</title>
<style>
body { margin:0; padding:18px; background:#0b0c0f; color:#eceef2; font:13px -apple-system,sans-serif; }
h1 { font-size:18px; margin:0 0 14px; }
.grid { display:grid; grid-template-columns:repeat(4, 360px); gap:12px; }
.card { border:1px solid #262b34; border-radius:10px; background:#111318; padding:8px; }
.card.weak { border-color:#e05d5d; }
.head { display:flex; justify-content:space-between; align-items:baseline; margin-bottom:6px; }
.head span { color:#6b727e; font-size:10px; }
.head b { color:#e0a458; font-size:14px; }
.head small { color:#6b727e; font-size:11px; }
.pair { display:flex; gap:10px; align-items:center; justify-content:center; }
.pair img { background:#fff; border-radius:6px; padding:4px; box-sizing:border-box; }
.pair svg { background:#0e0f12; border-radius:6px; }
</style></head><body>
<h1>目标剪影（左，原图） / 拼出的七巧板（右）—— ${names.length} 关对照（红框：覆盖率 &lt; 0.80，待人工复核）</h1>
<div class="grid">${cards}</div>
</body></html>
`
writeFileSync(OUT, html)
console.log(`生成 ${OUT}`)
