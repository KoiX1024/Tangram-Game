import { execFileSync } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const target = join(dist, 'tangram.zip')

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html 不存在，请先运行 npm run build')
  process.exit(1)
}
if (existsSync(target)) rmSync(target)

try {
  execFileSync('zip', ['-r', '-q', 'tangram.zip', 'index.html', 'app.js', 'style.css'], {
    cwd: dist,
    stdio: 'inherit',
  })
} catch (err) {
  console.error('打包失败：', err.message)
  process.exit(1)
}

console.log(`已生成 ${target}`)
