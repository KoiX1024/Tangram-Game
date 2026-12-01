import { defineConfig } from 'vite'
import { localeForAboutPath, renderAbout } from './tools/render-about.mjs'
import { localeForJsonPath, localeJson } from './tools/locale-json.mjs'

// 开发服务器里即时提供各语言的介绍页与语言包，与构建产物保持一致。
function devAssets() {
  return {
    name: 'tangram-dev-assets',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = req.url.split('?')[0]
        const jsonCode = localeForJsonPath(path)
        if (jsonCode) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(localeJson(jsonCode))
          return
        }
        const aboutCode = localeForAboutPath(path)
        if (aboutCode) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(await renderAbout(aboutCode))
          return
        }
        next()
      })
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [devAssets()],
  build: {
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    sourcemap: false,
    minify: 'esbuild',
    cssMinify: true,
    lib: {
      entry: 'src/app.js',
      formats: ['iife'],
      name: 'ShouyingApp',
      fileName: () => 'app.js',
      cssFileName: 'style',
    },
  },
})
