import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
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

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

function contentHash() {
  const hash = createHash('sha256')
  for (const name of ['app.js', 'style.css']) {
    const file = join(dist, name)
    if (existsSync(file)) hash.update(readFileSync(file))
  }
  return hash.digest('hex').slice(0, 8)
}

// CI 里用提交 SHA，保证每次发布都是新版本；本地构建用产物内容哈希。
const buildId = (process.env.GITHUB_SHA || '').slice(0, 7) || contentHash()
const version = `${pkg.version}-${buildId}`

const html = readFileSync(template, 'utf8')
if (!html.includes('__VERSION__')) {
  console.error('模板缺少 __VERSION__ 占位符')
  process.exit(1)
}

mkdirSync(dist, { recursive: true })
writeFileSync(target, html.replaceAll('__VERSION__', version))

const files = readdirSync(dist).filter((name) => !name.startsWith('.'))
console.log(`生产 index.html 已生成（v${version}）`)
console.log('dist 内容：')
for (const name of files) {
  const info = statSync(join(dist, name))
  const kb = info.isFile() ? `${(info.size / 1024).toFixed(1)} KB` : '<dir>'
  console.log(`  ${name}  ${kb}`)
}
