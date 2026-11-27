// 开发期：按动物词分组渲染 KiloGram 候选剪影，便于人工挑选。
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bounds } from '../src/core/polygon.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const templates = JSON.parse(
  readFileSync(join(root, 'tools/reference/kilogram-candidates.json'), 'utf8'),
)

const groups = new Map()
for (const t of templates) {
  const list = groups.get(t.word) || []
  list.push(t)
  groups.set(t.word, list)
}

let cards = ''
for (const [word, list] of groups) {
  cards += `<div class="group"><h2>${list[0].title} <small>${word} · ${list.length}</small></h2><div class="grid">`
  list.forEach((t, i) => {
    const outline = t.outline.map((p) => ({ x: p[0], y: p[1] }))
    const b = bounds(outline)
    const pad = 0.3
    const scale = Math.min(120 / (b.width + pad * 2), 120 / (b.height + pad * 2))
    const points = outline
      .map((p) => `${((p.x - b.minX + pad) * scale).toFixed(2)},${((p.y - b.minY + pad) * scale).toFixed(2)}`)
      .join(' ')
    cards += `<div class="card"><div class="head"><span>${i + 1}</span><b>${t.title}</b><small>${t.id}</small></div>
      <svg viewBox="0 0 120 120" width="120" height="120"><polygon points="${points}" fill="#222831" stroke="#6f7a8a" stroke-width="1.4"/></svg>
      <div class="foot">c=${t.confidence} snd=${t.snd}</div></div>`
  })
  cards += '</div></div>'
}

writeFileSync(
  join(root, 'editor', 'candidate-sheet.html'),
  `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>KiloGram 候选</title><style>
body{margin:0;padding:16px;background:#0b0c0f;color:#eceef2;font:12px -apple-system,sans-serif}
h1{font-size:16px}h2{font-size:13px;color:#e0a458;margin:14px 0 6px}
h2 small{color:#6b727e;font-weight:400}
.grid{display:flex;flex-wrap:wrap;gap:8px}
.card{border:1px solid #262b34;border-radius:8px;background:#111318;padding:6px;text-align:center}
.head{display:flex;justify-content:space-between;gap:4px;font-size:9px;margin-bottom:2px}
.head span{color:#6b727e}.head b{color:#e0a458}.head small{color:#6b727e}
.foot{font-size:8px;color:#58606c}
svg{background:#0e0f12;border-radius:4px}
</style></head><body><h1>KiloGram 动物候选（按词分组）</h1>${cards}</body></html>`,
)
console.log(`生成候选联系表：${templates.length} 个，${groups.size} 组`)
