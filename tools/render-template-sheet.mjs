// 开发期：生成所有候选动物模板的联系表，用于挑选替换关卡。
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bounds } from '../src/core/polygon.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const templates = JSON.parse(
  readFileSync(join(root, 'tools/reference/kilogram-animals.json'), 'utf8'),
)

let cards = ''
templates.forEach((t, i) => {
  const b = bounds(t.outline)
  const pad = 0.3
  const scale = Math.min(120 / (b.width + pad * 2), 120 / (b.height + pad * 2))
  const points = t.outline
    .map((p) => `${((p.x - b.minX + pad) * scale).toFixed(2)},${((p.y - b.minY + pad) * scale).toFixed(2)}`)
    .join(' ')
  cards += `<div class="card"><div class="head"><span>${i + 1}</span><b>${t.title}</b><small>${t.id}</small></div>
    <svg viewBox="0 0 120 120" width="120" height="120"><polygon points="${points}" fill="#222831" stroke="#6f7a8a" stroke-width="1.4"/></svg></div>`
})

writeFileSync(
  join(root, 'editor', 'template-sheet.html'),
  `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>候选模板</title><style>
body{margin:0;padding:16px;background:#0b0c0f;color:#eceef2;font:12px -apple-system,sans-serif}
h1{font-size:16px}.grid{display:grid;grid-template-columns:repeat(8,140px);gap:8px}
.card{border:1px solid #262b34;border-radius:8px;background:#111318;padding:6px;text-align:center}
.head{display:flex;justify-content:space-between;font-size:9px;margin-bottom:2px}
.head span{color:#6b727e}.head b{color:#e0a458}.head small{color:#6b727e}
svg{background:#0e0f12;border-radius:4px}
</style></head><body><h1>候选动物模板（KiloGram）</h1><div class="grid">${cards}</div></body></html>`,
)
console.log(`生成候选模板 ${templates.length} 个`)
