import { DEFAULT_LOCALE, LOCALE_META, findMeta, matchLocale } from './meta.js'

const STORAGE_KEY = 'tangram.lang'

let current = findMeta(DEFAULT_LOCALE)
let messages = {}
let pending = 0
const cache = new Map()

export function getLocale() {
  return current.code
}

export function localeList() {
  return LOCALE_META
}

export function t(key, params) {
  const message = messages[key] ?? key
  if (!params) return message
  return message.replace(/\{(\w+)\}/g, (match, name) =>
    name in params ? String(params[name]) : match,
  )
}

export function levelTitle(level) {
  return messages[`level.${level.id}`] || level.title
}

export function resolveLocale({ param, stored, languages }) {
  for (const candidate of [param, stored, ...(languages || [])]) {
    const code = matchLocale(candidate)
    if (code) return code
  }
  return DEFAULT_LOCALE
}

function browserEnv() {
  let storage = null
  try {
    storage = typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    storage = null
  }
  return {
    search: typeof location !== 'undefined' ? location.search : '',
    languages: typeof navigator !== 'undefined' ? navigator.languages : [],
    storage,
    document: typeof document !== 'undefined' ? document : null,
    version: readAssetVersion(typeof document !== 'undefined' ? document : null),
  }
}

function readAssetVersion(doc) {
  const meta = doc && doc.querySelector('meta[name="tangram-asset-version"]')
  return meta ? meta.getAttribute('content') || '' : ''
}

function readStored(storage) {
  try {
    return storage ? storage.getItem(STORAGE_KEY) : null
  } catch {
    return null
  }
}

function writeStored(storage, code) {
  try {
    if (storage) storage.setItem(STORAGE_KEY, code)
  } catch {
    // 隐私模式或存储被禁用时仅本次会话生效。
  }
}

function loadMessages(code, version) {
  if (!cache.has(code)) {
    const query = version ? `?v=${encodeURIComponent(version)}` : ''
    const request = fetch(`./i18n/${code}.json${query}`)
      .then((res) => {
        if (!res.ok) throw new Error(`语言包加载失败：${code}（${res.status}）`)
        return res.json()
      })
      .catch((error) => {
        cache.delete(code)
        throw error
      })
    cache.set(code, request)
  }
  return cache.get(code)
}

async function activate(code, env, token) {
  const target = findMeta(code) || findMeta(DEFAULT_LOCALE)
  let loaded
  try {
    loaded = await loadMessages(target.code, env.version)
  } catch (error) {
    if (target.code === DEFAULT_LOCALE) throw error
    return activate(DEFAULT_LOCALE, env, token)
  }
  if (token !== pending) return false
  messages = loaded
  current = target
  return true
}

function syncDocument(doc) {
  if (!doc) return
  doc.documentElement.lang = current.htmlLang
  doc.title = t('meta.title')
  setMeta(doc, 'name', 'description', t('meta.description'))
  setMeta(doc, 'property', 'og:title', t('meta.ogTitle'))
  setMeta(doc, 'property', 'og:description', t('meta.ogDescription'))
  setMeta(doc, 'property', 'og:locale', current.ogLocale)
  setMeta(doc, 'name', 'twitter:title', t('meta.ogTitle'))
  setMeta(doc, 'name', 'twitter:description', t('meta.ogDescription'))
}

function setMeta(doc, attr, name, value) {
  const el = doc.querySelector(`meta[${attr}="${name}"]`)
  if (el) el.setAttribute('content', value)
}

export async function initLocale(env = browserEnv()) {
  const param = new URLSearchParams(env.search || '').get('lang')
  const fromParam = matchLocale(param)
  if (fromParam) writeStored(env.storage, fromParam)
  const code = resolveLocale({
    param: fromParam,
    stored: readStored(env.storage),
    languages: env.languages,
  })
  const token = ++pending
  try {
    await activate(code, env, token)
  } catch (error) {
    console.error(error)
  }
  syncDocument(env.document)
  return current.code
}

export async function setLocale(code, env = browserEnv()) {
  if (!findMeta(code)) return false
  const token = ++pending
  if (!(await activate(code, env, token))) return false
  writeStored(env.storage, code)
  syncDocument(env.document)
  return true
}
