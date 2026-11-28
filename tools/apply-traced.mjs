// 开发期：把有来源记录的手描剪影（tools/reference/traced/svg/*.svg）覆盖到 silhouettes/，并同步署名。
// 只有 traced/batch*.json 中登记了来源与许可的剪影才会被采用；未登记的文件不会使用。
// CC BY-SA 默认不采用（派生轮廓需以相同方式共享），设置 ALLOW_SA=1 后才会采用。
// 用法：node tools/apply-traced.mjs（在 fetch-silhouettes 与 hand-silhouettes 之后运行）

import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TRACED = join(root, 'tools', 'reference', 'traced')
const SVG_DIR = join(TRACED, 'svg')
const SA_DIR = join(TRACED, 'sa')
const OUT_DIR = join(root, 'tools', 'reference', 'silhouettes')
const CREDITS_PATH = join(OUT_DIR, 'CREDITS.md')

const manifests = readdirSync(TRACED).filter((f) => /^batch\d+\.json$/.test(f))
const entries = manifests.flatMap((f) => JSON.parse(readFileSync(join(TRACED, f), 'utf8')))

const applied = []
const skipped = []
for (const entry of entries) {
  const title = entry.title
  if (!title) continue
  const isSA = /\bSA\b/.test(entry.license || '')
  const svg = join(isSA ? SA_DIR : SVG_DIR, `${title}.svg`)
  if (entry.skipped || !existsSync(svg)) {
    skipped.push(title)
    continue
  }
  if (!entry.source || !entry.license) {
    throw new Error(`${title}：缺少来源或许可，拒绝使用`)
  }
  if (/\bSA\b/.test(entry.license) && !process.env.ALLOW_SA) {
    skipped.push(`${title}（CC BY-SA，需 ALLOW_SA=1 才会采用）`)
    continue
  }
  copyFileSync(svg, join(OUT_DIR, `${title}.svg`))
  applied.push(entry)
}

const titles = new Set(applied.map((e) => e.title))
const kept = readFileSync(CREDITS_PATH, 'utf8')
  .split('\n')
  .filter((line) => ![...titles].some((t) => line.startsWith(`| ${t} |`)))
const rows = applied.map((e) => {
  const author = e.author ? `，作者：${e.author}` : ''
  return `| ${e.title} | 手描（参考图${author}） | ${e.license} | ${e.source} |`
})
writeFileSync(CREDITS_PATH, kept.join('\n').replace(/\n+$/, '\n') + rows.sort().join('\n') + '\n')
console.log(`采用手描剪影 ${applied.length} 个${skipped.length ? `；未采用：${skipped.join('、')}` : ''}`)
