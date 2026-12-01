import zhCN from './zh-CN.js'
import zhTW from './zh-TW.js'
import ja from './ja.js'
import ko from './ko.js'
import en from './en.js'

// 文案文件只在构建时转为 JSON（dist/i18n/<code>.json），浏览器按需加载当前语言。
const MESSAGE_FILES = {
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  ja,
  ko,
  en,
}

export function messagesFor(code) {
  const file = MESSAGE_FILES[code]
  return file ? file.messages : null
}
