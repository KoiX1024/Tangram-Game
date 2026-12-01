let sentinel = null
let active = false

export async function setKeepScreenOn(value) {
  const next = !!value
  if (active === next) return
  if (typeof navigator === 'undefined' || !navigator.wakeLock) return

  if (!next) {
    active = false
    const current = sentinel
    sentinel = null
    if (current) {
      try {
        await current.release()
      } catch (err) {
        // 已释放或页面不可见时忽略。
      }
    }
    return
  }

  try {
    const lock = await navigator.wakeLock.request('screen')
    sentinel = lock
    active = true
    lock.addEventListener('release', () => {
      if (sentinel === lock) {
        sentinel = null
        active = false
      }
    })
  } catch (err) {
    // 浏览器拒绝（电量低、页面不可见等）时不阻塞游戏。
  }
}
