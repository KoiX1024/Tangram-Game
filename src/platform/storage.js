import { DEV, MIN_VERSION, getMiniToolFor, isPlatformAvailable } from './env.js'

const KEY = 'tangram.save.v1'

export function defaultSave() {
  return {
    schemaVersion: 1,
    progress: {},
    settings: {
      sound: true,
      haptics: true,
      snap: true,
      grid: false,
      reducedMotion: false,
      hardcore: false,
    },
    stats: {
      totalMs: 0,
      clears: 0,
      threeStars: 0,
      streak: { lastDate: '', count: 0 },
      streakBest: 0,
    },
    daily: { date: '', levelId: '', bestMs: null, attempts: 0, stars: 0 },
    unlockedChapters: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

function mergeSave(raw) {
  const base = defaultSave()
  if (!raw || typeof raw !== 'object') return base
  return {
    ...base,
    ...raw,
    progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
    settings: { ...base.settings, ...(raw.settings || {}) },
    stats: {
      ...base.stats,
      ...(raw.stats || {}),
      streak: { ...base.stats.streak, ...((raw.stats && raw.stats.streak) || {}) },
    },
    daily: { ...base.daily, ...(raw.daily || {}) },
    schemaVersion: 1,
  }
}

let status = 'uninitialized'
let memorySave = null
let pending = null
let pendingTimer = null

export function getStorageStatus() {
  return status
}

function readDevStorage() {
  try {
    const text = window.localStorage.getItem(KEY)
    if (!text) return null
    return JSON.parse(text)
  } catch (err) {
    return null
  }
}

function writeDevStorage(save) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save))
    return true
  } catch (err) {
    return false
  }
}

export async function loadSave() {
  if (isPlatformAvailable()) {
    const miniTool = await getMiniToolFor(MIN_VERSION.storage, ['getStorage', 'setStorage'])
    if (!miniTool) {
      status = 'unavailable'
      memorySave = defaultSave()
      return { save: memorySave, status, readFailed: false }
    }
    try {
      const result = await miniTool.getStorage({ key: KEY })
      const data = result && result.data
      if (data == null || data === '') {
        status = 'ok'
        memorySave = defaultSave()
        return { save: memorySave, status, readFailed: false }
      }
      const parsed = JSON.parse(data)
      status = 'ok'
      memorySave = mergeSave(parsed)
      return { save: memorySave, status, readFailed: false }
    } catch (err) {
      status = 'error'
      memorySave = defaultSave()
      return { save: memorySave, status, readFailed: true }
    }
  }

  if (DEV && typeof window !== 'undefined') {
    const parsed = readDevStorage()
    if (parsed) {
      status = 'dev'
      memorySave = mergeSave(parsed)
    } else {
      status = 'dev'
      memorySave = defaultSave()
    }
    return { save: memorySave, status, readFailed: false }
  }

  status = 'unavailable'
  memorySave = defaultSave()
  return { save: memorySave, status, readFailed: false }
}

export async function writeSave(save) {
  const next = { ...save, updatedAt: Date.now() }
  memorySave = next

  if (isPlatformAvailable()) {
    const miniTool = await getMiniToolFor(MIN_VERSION.storage, ['getStorage', 'setStorage'])
    if (!miniTool) {
      status = 'unavailable'
      return { ok: false, status, message: '当前客户端版本不支持本地存档' }
    }
    try {
      const result = await miniTool.setStorage({ key: KEY, data: JSON.stringify(next) })
      const ok = !!result && result.errMsg === 'setStorage:ok'
      status = ok ? 'ok' : 'error'
      return {
        ok,
        status,
        message: ok ? '' : '存档未确认写入',
      }
    } catch (err) {
      status = 'error'
      return { ok: false, status, message: '存档写入失败' }
    }
  }

  if (DEV && typeof window !== 'undefined') {
    const ok = writeDevStorage(next)
    status = ok ? 'dev' : 'error'
    return { ok, status, message: ok ? '' : '开发存档写入失败' }
  }

  status = 'unavailable'
  return { ok: false, status, message: '当前环境不支持持久化存档' }
}

export function scheduleSave(save) {
  pending = save
  if (pendingTimer) clearTimeout(pendingTimer)
  pendingTimer = setTimeout(() => {
    pendingTimer = null
    const value = pending
    pending = null
    if (value) writeSave(value)
  }, 500)
}

export async function flushSave() {
  if (pendingTimer) {
    clearTimeout(pendingTimer)
    pendingTimer = null
  }
  if (pending) {
    const value = pending
    pending = null
    return writeSave(value)
  }
  return null
}

export function getMemorySave() {
  return memorySave
}
