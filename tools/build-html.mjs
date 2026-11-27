import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const template = join(root, 'tools', 'index.prod.html')
const target = join(dist, 'index.html')

if (!existsSync(dist)) {
  console.error('dist 不存在，请先运行 vite build')
  process.exit(1)
}
if (!existsSync(join(dist, 'app.js'))) {
  console.error('dist/app.js 不存在，构建可能失败')
  process.exit(1)
}
if (!existsSync(join(dist, 'style.css'))) {
  console.warn('提示：dist/style.css 不存在，构建产物没有样式')
}
mkdirSync(dist, { recursive: true })
copyFileSync(template, target)

const files = readdirSync(dist).filter((name) => !name.startsWith('.'))
console.log('生产 index.html 已生成')
console.log('dist 内容：')
for (const name of files) {
  const info = statSync(join(dist, name))
  const kb = info.isFile() ? `${(info.size / 1024).toFixed(1)} KB` : '<dir>'
  console.log(`  ${name}  ${kb}`)
}
