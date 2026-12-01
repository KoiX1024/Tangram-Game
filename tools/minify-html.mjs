import { transformWithEsbuild } from 'vite'

// 静态 HTML 的压缩：内联 CSS/JS 交给 esbuild 压缩，JSON-LD 去掉缩进，
// 仅去掉行首缩进与注释。保留换行，避免改变跨行文本的空白渲染。
async function minifyCss(css) {
  const result = await transformWithEsbuild(css, 'inline.css', { loader: 'css', minify: true })
  return result.code.trim()
}

async function minifyJs(js) {
  const result = await transformWithEsbuild(js, 'inline.js', { loader: 'js', minify: true })
  return result.code.trim()
}

async function replaceAsync(input, pattern, replacer) {
  const parts = []
  let last = 0
  for (const match of input.matchAll(pattern)) {
    parts.push(input.slice(last, match.index))
    parts.push(await replacer(...match))
    last = match.index + match[0].length
  }
  parts.push(input.slice(last))
  return parts.join('')
}

export async function minifyHtml(html) {
  let out = await replaceAsync(html, /<style>([\s\S]*?)<\/style>/g, async (match, css) => {
    return `<style>${await minifyCss(css)}</style>`
  })

  out = await replaceAsync(out, /<script([^>]*)>([\s\S]*?)<\/script>/g, async (match, attrs, body) => {
    if (/\bsrc=/.test(attrs) || !body.trim()) return match
    if (/application\/ld\+json/.test(attrs)) {
      return `<script${attrs}>${JSON.stringify(JSON.parse(body))}</script>`
    }
    return `<script${attrs}>${await minifyJs(body)}</script>`
  })

  return out
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\n[ \t]*/g, '\n')
    .replace(/>\n</g, '><')
    .replace(/\n{2,}/g, '\n')
    .trim()
}
