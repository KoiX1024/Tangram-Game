// 平台能力检测。容器注入 window.xhs.miniTool；普通浏览器/开发预览下不存在。

export const MIN_VERSION = {
  storage: 9460,
  windowInfo: 9490,
  vibrate: 9500,
  cloud: 9510,
  leaderboard: 9510,
  share: 9530,
  keepScreenOn: 9550,
}

export const DEV = !!(import.meta.env && import.meta.env.DEV)

let cachedBuildVersion
let versionPromise = null

export function getMiniTool() {
  return (typeof window !== 'undefined' && window.xhs && window.xhs.miniTool) || null
}

export function isPlatformAvailable() {
  return !!getMiniTool()
}

function readBuildVersion(launchOptions) {
  const env = launchOptions && launchOptions.miniToolEnv
  const value = env && env.buildVersion
  if (typeof value !== 'number' && typeof value !== 'string') return null
  if (!/^[1-9]\d{6,}$/.test(String(value))) return null
  const version = Number(value)
  return Number.isSafeInteger(version) ? version : null
}

export async function getBuildVersion() {
  if (cachedBuildVersion !== undefined) return cachedBuildVersion

  const xhs = typeof window !== 'undefined' ? window.xhs : null
  const syncVersion = readBuildVersion(xhs && xhs.launchOptions)
  if (syncVersion !== null) {
    cachedBuildVersion = syncVersion
    return syncVersion
  }

  if (versionPromise) return versionPromise
  const miniTool = getMiniTool()
  if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') {
    cachedBuildVersion = null
    return null
  }
  versionPromise = (async () => {
    try {
      const options = await miniTool.getLaunchOptions()
      cachedBuildVersion = readBuildVersion(options)
      return cachedBuildVersion
    } catch (err) {
      cachedBuildVersion = null
      return null
    } finally {
      versionPromise = null
    }
  })()
  return versionPromise
}

export function getClientVersion(buildVersion) {
  return Number.isSafeInteger(buildVersion) && buildVersion > 0
    ? Math.floor(buildVersion / 1000)
    : null
}

export function isClientVersionAtLeast(buildVersion, minimumClientVersion) {
  const clientVersion = getClientVersion(buildVersion)
  return clientVersion !== null && clientVersion >= minimumClientVersion
}

export async function getMiniToolFor(minimumClientVersion, methods) {
  const buildVersion = await getBuildVersion()
  if (!isClientVersionAtLeast(buildVersion, minimumClientVersion)) return null
  const miniTool = getMiniTool()
  if (!miniTool) return null
  if (methods && methods.length) {
    for (const name of methods) {
      if (typeof miniTool[name] !== 'function') return null
    }
  }
  return miniTool
}

export function getRuntimeInfo() {
  return {
    dev: DEV,
    platform: isPlatformAvailable(),
  }
}
