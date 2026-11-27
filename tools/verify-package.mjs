import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')

const ALLOWED_EXT = new Set([
  '.html',
  '.css',
  '.js',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.svg',
  '.woff',
  '.woff2',
  '.json',
])

const problems = []
const warnings = []

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const info = statSync(full)
    if (info.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

if (!existsSync(dist)) {
  console.error('dist 不存在，请先运行 npm run build')
  process.exit(1)
}

const files = walk(dist, [])
const rel = files.map((file) => file.slice(dist.length + 1).replace(/\\/g, '/'))
const htmlAtRoot = rel.filter((name) => name.indexOf('/') === -1 && extname(name) === '.html')

if (htmlAtRoot.length !== 1) {
  problems.push(`根目录必须只有一个入口 HTML，当前 ${htmlAtRoot.length} 个`)
}
if (htmlAtRoot[0] !== 'index.html') {
  problems.push('入口文件必须命名为 index.html')
}
if (!rel.includes('app.js')) problems.push('缺少 app.js')
if (!rel.includes('style.css')) warnings.push('缺少 style.css')

let totalBytes = 0
for (const file of files) {
  const name = file.slice(dist.length + 1).replace(/\\/g, '/')
  const ext = extname(name).toLowerCase()
  const info = statSync(file)
  totalBytes += info.size
  if (!ALLOWED_EXT.has(ext)) problems.push(`不支持的文件类型：${name}`)
  if (ext === '.map') problems.push(`不应打包 source map：${name}`)

  if (ext === '.html') {
    const text = readFileSync(file, 'utf8')
    if (/<script\b(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(text)) {
      problems.push(`${name} 含内联脚本`)
    }
    if (/\son[a-z]+\s*=/i.test(text)) {
      problems.push(`${name} 含行内事件处理器`)
    }
    if (/<iframe\b/i.test(text)) problems.push(`${name} 含 iframe`)
    if (/(src|href)\s*=\s*["'](https?:)?\/\//i.test(text)) {
      problems.push(`${name} 引用了外部地址`)
    }
  }

  if (ext === '.js' || ext === '.css') {
    const text = readFileSync(file, 'utf8')
    if (/sourceMappingURL=/.test(text)) problems.push(`${name} 含 sourceMappingURL`)
    if (/(https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}\//i.test(text)) {
      problems.push(`${name} 含外部 URL`)
    }
    if (/\beval\s*\(/.test(text)) problems.push(`${name} 使用了 eval`)
    if (/\bnew\s+Function\s*\(/.test(text)) problems.push(`${name} 使用了 new Function`)
    if (/\bfetch\s*\(/.test(text)) problems.push(`${name} 使用了 fetch`)
    if (/\bXMLHttpRequest\b/.test(text)) problems.push(`${name} 使用了 XMLHttpRequest`)
    if (/\bWebSocket\b/.test(text)) problems.push(`${name} 使用了 WebSocket`)
    if (/\bnew\s+Worker\s*\(/.test(text)) problems.push(`${name} 使用了 Worker`)
    if (/\blocalStorage\b/.test(text)) warnings.push(`${name} 含 localStorage 字样，请确认仅开发期分支`)
    if (/\bindexedDB\b/i.test(text)) problems.push(`${name} 使用了 IndexedDB`)
  }
}

const entry = join(dist, 'app.js')
if (existsSync(entry)) {
  const size = statSync(entry).size
  if (size > 300 * 1024) warnings.push(`app.js ${(size / 1024).toFixed(1)} KB，超过 300 KB 预算`)
}

const limitMb = 10
if (totalBytes > limitMb * 1024 * 1024) {
  problems.push(`包体 ${(totalBytes / 1024 / 1024).toFixed(2)} MB，超过 ${limitMb} MB`)
}

console.log(`检查 dist：${files.length} 个文件，${(totalBytes / 1024).toFixed(1)} KB`)
for (const name of rel) console.log(`  ${name}`)

if (warnings.length) {
  console.log('')
  for (const item of warnings) console.log(`警告：${item}`)
}

if (problems.length) {
  console.log('')
  for (const item of problems) console.error(`错误：${item}`)
  process.exit(1)
}

console.log('')
console.log('包体检查通过')
