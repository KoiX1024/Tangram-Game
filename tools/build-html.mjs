import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LOCALE_META, localePath } from '../src/i18n/meta.js'
import { localeJson } from './locale-json.mjs'
import { SITE_URL, renderAbout } from './render-about.mjs'
import { minifyHtml } from './minify-html.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const template = join(root, 'index.html')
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
for (const name of ['robots.txt', 'llms.txt', 'og.png', 'favicon.svg']) {
  if (!existsSync(join(dist, name))) {
    console.error(`缺少 dist/${name}，请检查 public/ 目录`)
    process.exit(1)
  }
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

let html = readFileSync(template, 'utf8')

if (!html.includes('</head>')) {
  console.error('index.html 缺少 </head>')
  process.exit(1)
}
if (!html.includes('/src/app.js')) {
  console.error('index.html 缺少开发入口 /src/app.js')
  process.exit(1)
}

html = html.replace(
  '  </head>',
  `    <link rel="stylesheet" href="./style.css?v=${version}" />\n  </head>`,
)
html = html.replace(
  /<script type="module" src="\/src\/app\.js"><\/script>/,
  `<script src="./app.js?v=${version}"></script>`,
)
html = html.replace('<meta name="tangram-asset-version" content="" />', `<meta name="tangram-asset-version" content="${version}" />`)

mkdirSync(dist, { recursive: true })
writeFileSync(target, await minifyHtml(html))

mkdirSync(join(dist, 'i18n'), { recursive: true })
for (const meta of LOCALE_META) {
  const out = join(dist, localePath(meta.code, 'about.html'))
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, await renderAbout(meta.code))
  writeFileSync(join(dist, 'i18n', `${meta.code}.json`), localeJson(meta.code))
}

const today = new Date().toISOString().slice(0, 10)
const alternates = (file) =>
  [
    ...LOCALE_META.map(
      (meta) =>
        `      <xhtml:link rel="alternate" hreflang="${meta.htmlLang}" href="${SITE_URL}${localePath(meta.code, file)}"/>`,
    ),
    `      <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}${file}"/>`,
  ].join('\n')
const aboutUrls = LOCALE_META.map(
  (meta) => `  <url>
    <loc>${SITE_URL}${localePath(meta.code, 'about.html')}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
${alternates('about.html')}
  </url>`,
).join('\n')
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>${SITE_URL}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
${aboutUrls}
</urlset>
`
writeFileSync(join(dist, 'sitemap.xml'), sitemap)

const files = readdirSync(dist).filter((name) => !name.startsWith('.'))
console.log(`生产 index.html 已生成（v${version}）`)
console.log('dist 内容：')
for (const name of files) {
  const info = statSync(join(dist, name))
  const kb = info.isFile() ? `${(info.size / 1024).toFixed(1)} KB` : '<dir>'
  console.log(`  ${name}  ${kb}`)
}
