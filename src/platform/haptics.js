import { MIN_VERSION, getMiniToolFor } from './env.js'

let enabled = true
let lastAt = 0

export function setHapticsEnabled(value) {
  enabled = !!value
}

export async function vibrate(type = 'light') {
  if (!enabled) return
  const now = Date.now()
  if (now - lastAt < 100) return
  lastAt = now
  const miniTool = await getMiniToolFor(MIN_VERSION.vibrate, ['vibrateShort'])
  if (!miniTool) return
  try {
    await miniTool.vibrateShort({ type })
  } catch (err) {
    // 无马达或系统关闭触感时静默失败。
  }
}
