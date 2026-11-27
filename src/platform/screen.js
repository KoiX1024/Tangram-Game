import { MIN_VERSION, getMiniToolFor } from './env.js'

let active = false

export async function setKeepScreenOn(value) {
  const next = !!value
  if (active === next) return
  const miniTool = await getMiniToolFor(MIN_VERSION.keepScreenOn, ['setKeepScreenOn'])
  if (!miniTool) return
  try {
    await miniTool.setKeepScreenOn({ keepScreenOn: next })
    active = next
  } catch (err) {
    // 旧客户端或调用失败时不阻塞业务。
  }
}
