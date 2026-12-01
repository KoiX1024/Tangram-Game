import { describe, expect, it, afterEach, beforeEach } from 'vitest'
import { LEVELS } from '../src/data/catalog.js'
import { DEFAULT_LOCALE, LOCALE_META, findMeta, localePath, matchLocale } from '../src/i18n/meta.js'
import { messagesFor } from '../src/i18n/locales/index.js'
import {
  getLocale,
  initLocale,
  levelTitle,
  resolveLocale,
  setLocale,
  t,
} from '../src/i18n/index.js'
import { aboutLangScript, localeForAboutPath, renderAbout } from '../tools/render-about.mjs'
import { localeForJsonPath, localeJson } from '../tools/locale-json.mjs'

const source = messagesFor(DEFAULT_LOCALE)
const isLevelKey = (key) => key.startsWith('level.')
const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')

function fakeStorage(initial = {}) {
  const store = new Map(Object.entries(initial))
  return {
    store,
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, value),
  }
}

// 模拟浏览器请求 ./i18n/<code>.json，记录每次请求以验证按需加载。
let requests = []
let failing = new Set()
const realFetch = globalThis.fetch

beforeEach(() => {
  requests = []
  failing = new Set()
  globalThis.fetch = async (url) => {
    requests.push(url)
    const code = /\.\/i18n\/([^.?]+)\.json/.exec(url)[1]
    if (failing.has(code)) return { ok: false, status: 404, json: async () => ({}) }
    const body = localeJson(code)
    return { ok: true, status: 200, json: async () => JSON.parse(body) }
  }
})

afterEach(async () => {
  await setLocale(DEFAULT_LOCALE, { storage: null, document: null, version: '' })
  globalThis.fetch = realFetch
})

describe('locale dictionaries', () => {
  it('have unique codes and complete metadata', () => {
    const codes = LOCALE_META.map((m) => m.code)
    expect(new Set(codes).size).toBe(codes.length)
    for (const meta of LOCALE_META) {
      expect(meta.name).toBeTruthy()
      expect(meta.htmlLang).toBeTruthy()
      expect(meta.ogLocale).toBeTruthy()
    }
  })

  for (const meta of LOCALE_META) {
    const messages = messagesFor(meta.code)

    it(`${meta.code} has a dictionary`, () => {
      expect(messages).toBeTruthy()
    })

    it(`${meta.code} has every source key`, () => {
      const missing = Object.keys(source).filter((k) => !(k in messages))
      expect(missing).toEqual([])
    })

    it(`${meta.code} has no unknown keys`, () => {
      const extra = Object.keys(messages).filter((k) => !isLevelKey(k) && !(k in source))
      expect(extra).toEqual([])
    })

    it(`${meta.code} keeps the same placeholders as the source`, () => {
      const mismatched = Object.keys(source).filter(
        (k) => placeholders(source[k]) !== placeholders(messages[k]),
      )
      expect(mismatched).toEqual([])
    })

    if (meta.code !== DEFAULT_LOCALE) {
      it(`${meta.code} names every level`, () => {
        const ids = LEVELS.map((level) => `level.${level.id}`)
        expect(ids.filter((id) => !messages[id])).toEqual([])
      })
    }
  }
})

describe('runtime loading', () => {
  it('fetches only the selected language', async () => {
    await initLocale({ search: '', languages: ['ja-JP', 'en'], storage: fakeStorage(), document: null, version: '' })
    expect(requests).toEqual(['./i18n/ja.json'])
    expect(getLocale()).toBe('ja')
    expect(t('home.start')).toBe(messagesFor('ja')['home.start'])
  })

  it('appends the asset version to the request', async () => {
    await initLocale({ search: '', languages: ['en'], storage: fakeStorage(), document: null, version: '0.1.0-abc' })
    expect(requests).toEqual(['./i18n/en.json?v=0.1.0-abc'])
  })

  it('falls back to Chinese when the selected language fails to load', async () => {
    failing.add('ko')
    const code = await initLocale({ search: '', languages: ['ko-KR'], storage: fakeStorage(), document: null, version: '' })
    expect(code).toBe(DEFAULT_LOCALE)
    expect(requests[0]).toBe('./i18n/ko.json')
    expect(t('home.start')).toBe(source['home.start'])
  })

  it('switching language loads that language once and remembers it', async () => {
    const storage = fakeStorage()
    const env = { storage, document: null, version: '' }
    await initLocale({ search: '', languages: ['en'], storage, document: null, version: '' })
    expect(await setLocale('ko', env)).toBe(true)
    expect(await setLocale('ko', env)).toBe(true)
    expect(requests.filter((url) => url.includes('ko.json'))).toHaveLength(1)
    expect(storage.store.get('tangram.lang')).toBe('ko')
  })

  it('does not load a language that is not registered', async () => {
    expect(await setLocale('fr', { storage: null, document: null, version: '' })).toBe(false)
    expect(requests).toEqual([])
  })
})

describe('t()', () => {
  it('interpolates parameters', async () => {
    await setLocale('en', { storage: null, document: null, version: '' })
    expect(getLocale()).toBe('en')
    expect(t('levels.progress', { cleared: 1, total: 25, stars: 2, max: 75 })).toContain('1/25')
    expect(t('does.not.exist')).toBe('does.not.exist')
  })

  it('uses the level name of the active locale, else the data title', async () => {
    const level = LEVELS[0]
    await setLocale('zh-CN', { storage: null, document: null, version: '' })
    expect(levelTitle(level)).toBe(level.title)
    await setLocale('en', { storage: null, document: null, version: '' })
    expect(levelTitle(level)).not.toBe(level.title)
  })

  it('rejects unsupported locales', async () => {
    expect(await setLocale('xx-YY', { storage: null, document: null, version: '' })).toBe(false)
    expect(getLocale()).toBe(DEFAULT_LOCALE)
  })
})

describe('locale detection', () => {
  it('maps browser tags to supported locales', () => {
    expect(matchLocale('zh-Hant-HK')).toBe('zh-TW')
    expect(matchLocale('zh-TW')).toBe('zh-TW')
    expect(matchLocale('zh-HK')).toBe('zh-TW')
    expect(matchLocale('zh-CN')).toBe('zh-CN')
    expect(matchLocale('zh')).toBe('zh-CN')
    expect(matchLocale('en-US')).toBe('en')
    expect(matchLocale('ja-JP')).toBe('ja')
    expect(matchLocale('ko-KR')).toBe('ko')
    expect(matchLocale('fr-FR')).toBeNull()
  })

  it('prefers URL, then saved choice, then browser languages', () => {
    expect(resolveLocale({ param: 'ja', stored: 'en', languages: ['ko'] })).toBe('ja')
    expect(resolveLocale({ param: null, stored: 'en', languages: ['ko'] })).toBe('en')
    expect(resolveLocale({ param: null, stored: null, languages: ['fr', 'ko-KR'] })).toBe('ko')
    expect(resolveLocale({ param: null, stored: null, languages: ['fr'] })).toBe(DEFAULT_LOCALE)
  })
})

describe('about pages', () => {
  it('renders every language without leftover placeholders', async () => {
    for (const meta of LOCALE_META) {
      const html = await renderAbout(meta.code)
      expect(html).toContain(`<html lang="${meta.htmlLang}">`)
      expect(html).not.toMatch(/\{\{/)
    }
  })

  it('minifies the page but keeps the language links separated', async () => {
    const html = await renderAbout('en')
    expect(html).not.toMatch(/\n[ \t]+</)
    expect(html).toContain('</a> <a href="../zh-tw/about.html')
    const script = /<script id="tangram-lang">([\s\S]*?)<\/script>/.exec(html)[1]
    expect(() => new Function('location', 'navigator', 'localStorage', 'URLSearchParams', script)).not.toThrow()
  })

  it('maps paths to locales', () => {
    expect(localeForAboutPath('/about.html')).toBe('zh-CN')
    expect(localeForAboutPath('/en/about.html')).toBe('en')
    expect(localeForAboutPath('/zh-tw/about.html')).toBe('zh-TW')
    expect(localeForAboutPath('/fr/about.html')).toBeNull()
    expect(localeForAboutPath('/index.html')).toBeNull()
    expect(localePath('en', 'about.html')).toBe('en/about.html')
  })

  function runAboutScript(code, { search = '', stored = null, languages = [] } = {}) {
    const storage = fakeStorage(stored ? { 'tangram.lang': stored } : {})
    const redirect = { to: null }
    const location = { search, replace: (url) => (redirect.to = url) }
    new Function('location', 'navigator', 'localStorage', 'URLSearchParams', aboutLangScript(code))(
      location,
      { languages },
      storage,
      URLSearchParams,
    )
    return { redirect: redirect.to, stored: storage.store.get('tangram.lang') ?? null }
  }

  it('entry page follows URL, saved choice, then browser languages', () => {
    expect(runAboutScript('zh-CN', { languages: ['ja-JP', 'ja'] }).redirect).toBe('./ja/about.html')
    expect(runAboutScript('zh-CN', { languages: ['zh-Hant-HK'] }).redirect).toBe('./zh-tw/about.html')
    expect(runAboutScript('zh-CN', { languages: ['fr-FR'] }).redirect).toBeNull()
    expect(runAboutScript('zh-CN', { stored: 'en', languages: ['ja'] }).redirect).toBe('./en/about.html')
    expect(runAboutScript('zh-CN', { search: '?lang=ko', stored: 'en' })).toEqual({
      redirect: './ko/about.html',
      stored: 'ko',
    })
    expect(runAboutScript('zh-CN', { search: '?lang=zh-CN', stored: 'en' })).toEqual({
      redirect: null,
      stored: 'zh-CN',
    })
  })

  it('other language pages never redirect, but save an explicit choice', () => {
    expect(runAboutScript('en', { languages: ['ja'] })).toEqual({ redirect: null, stored: null })
    expect(runAboutScript('en', { search: '?lang=ja' })).toEqual({ redirect: null, stored: 'ja' })
  })

  it('serves language packs as JSON for the dev server', () => {
    expect(localeForJsonPath('/i18n/ja.json')).toBe('ja')
    expect(localeForJsonPath('/i18n/fr.json')).toBeNull()
    expect(localeForJsonPath('/en/about.html')).toBeNull()
    expect(JSON.parse(localeJson('en'))['home.start']).toBe(messagesFor('en')['home.start'])
  })

  it('finds metadata for every registered locale', () => {
    for (const meta of LOCALE_META) expect(findMeta(meta.code)).toEqual(meta)
  })
})
