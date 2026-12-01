import { LOCALE_META } from '../src/i18n/meta.js'
import { messagesFor } from '../src/i18n/locales/index.js'

// 游戏运行时按需请求 ./i18n/<code>.json，构建与开发服务器共用这里的输出。
export function localeJson(code) {
  const messages = messagesFor(code)
  if (!messages) throw new Error(`未知语言：${code}`)
  return JSON.stringify(messages)
}

export function localeForJsonPath(pathname) {
  const match = /^\/i18n\/([^/]+)\.json$/.exec(pathname)
  if (!match) return null
  const meta = LOCALE_META.find((item) => item.code === match[1])
  return meta ? meta.code : null
}
