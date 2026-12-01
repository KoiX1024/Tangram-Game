// 语言注册表：只含语言元信息，不含文案，运行时据此决定加载哪一份语言包。
// 新增语言：1) 在 locales/ 下添加 <code>.js；2) 在 locales/index.js 登记；3) 在下面加一行。

export const LOCALE_META = [
  { code: 'zh-CN', name: '简体中文', htmlLang: 'zh-CN', ogLocale: 'zh_CN' },
  { code: 'zh-TW', name: '繁體中文', htmlLang: 'zh-TW', ogLocale: 'zh_TW' },
  { code: 'ja', name: '日本語', htmlLang: 'ja', ogLocale: 'ja_JP' },
  { code: 'ko', name: '한국어', htmlLang: 'ko', ogLocale: 'ko_KR' },
  { code: 'en', name: 'English', htmlLang: 'en', ogLocale: 'en_US' },
]

export const DEFAULT_LOCALE = 'zh-CN'

export function findMeta(code) {
  return LOCALE_META.find((meta) => meta.code === code) || null
}

export function localeDir(code) {
  return code === DEFAULT_LOCALE ? '' : code.toLowerCase()
}

export function localePath(code, file) {
  const dir = localeDir(code)
  return dir ? `${dir}/${file}` : file
}

// 把任意语言标签（zh-Hant-HK、en-US、ja 等）映射到已支持的语言代码，无法匹配时返回 null。
export function matchLocale(candidate) {
  if (!candidate || typeof candidate !== 'string') return null
  if (findMeta(candidate)) return candidate
  const lower = candidate.toLowerCase()
  if (lower.startsWith('zh')) {
    return /hant|-tw|-hk|-mo/.test(lower) ? 'zh-TW' : 'zh-CN'
  }
  const base = lower.split('-')[0]
  const match = LOCALE_META.find((meta) => meta.code.split('-')[0].toLowerCase() === base)
  return match ? match.code : null
}
