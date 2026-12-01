import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    sourcemap: false,
    lib: {
      entry: 'src/app.js',
      formats: ['iife'],
      name: 'ShouyingApp',
      fileName: () => 'app.js',
      cssFileName: 'style',
    },
  },
})
