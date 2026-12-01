let enabled = true
let lastAt = 0

const PATTERNS = {
  light: 12,
  medium: 24,
  heavy: 40,
}

export function setHapticsEnabled(value) {
  enabled = !!value
}

export async function vibrate(type = 'light') {
  if (!enabled) return
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return
  const now = Date.now()
  if (now - lastAt < 100) return
  lastAt = now
  try {
    navigator.vibrate(PATTERNS[type] || PATTERNS.light)
  } catch (err) {
    // 不支持振动或被系统禁用时静默失败。
  }
}
