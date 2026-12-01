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
    },
    unlockedChapters: 1,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
}

function mergeSave(raw) {
  const base = defaultSave()
  if (!raw || typeof raw !== 'object') return base
  const merged = {
    ...base,
    ...raw,
    progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
    settings: { ...base.settings, ...(raw.settings || {}) },
    stats: {
      ...base.stats,
      ...(raw.stats || {}),
    },
    schemaVersion: 1,
  }
  // 清理旧版本遗留的每日挑战字段。
  delete merged.daily
  delete merged.stats.streak
  delete merged.stats.streakBest
  return merged
}

let status = 'uninitialized'
let memorySave = null
let pending = null
let pendingTimer = null

export function getStorageStatus() {
  return status
}

function readLocalStorage() {
  try {
    if (typeof window === 'undefined') return null
    const text = window.localStorage.getItem(KEY)
    if (!text) return null
    return JSON.parse(text)
  } catch (err) {
    return null
  }
}

function writeLocalStorage(save) {
  try {
    if (typeof window === 'undefined') return false
    window.localStorage.setItem(KEY, JSON.stringify(save))
    return true
  } catch (err) {
    return false
  }
}

export async function loadSave() {
  const parsed = readLocalStorage()
  status = typeof window === 'undefined' ? 'unavailable' : 'ready'
  memorySave = parsed ? mergeSave(parsed) : defaultSave()
  return { save: memorySave, status, readFailed: false }
}

export async function writeSave(save) {
  const next = { ...save, updatedAt: Date.now() }
  memorySave = next
  const ok = writeLocalStorage(next)
  status = ok ? 'ready' : 'error'
  return { ok, status, message: ok ? '' : '浏览器存档写入失败' }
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
