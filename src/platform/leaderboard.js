import { MIN_VERSION, getMiniToolFor } from './env.js'

const CACHE_MS = 60000
const SUBMIT_INTERVAL = 30000
const RETRY_DELAYS = [500, 1000, 2000, 4000]
const cache = new Map()
const lastSubmit = new Map()
let unauthorized = false

export const BOARD = {
  stars: 1,
  speed: 2,
  daily: 3,
  hardcore: 4,
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isUnauthorized(err) {
  return err && err.errCode === 1005
}

function markUnauthorized(err) {
  if (isUnauthorized(err)) unauthorized = true
  return err
}

export async function isLeaderboardAvailable() {
  if (unauthorized) return false
  return !!(await getMiniToolFor(MIN_VERSION.leaderboard, [
    'submitScore',
    'getRankList',
    'getMyRank',
  ]))
}

export async function submitScore(board, score) {
  if (unauthorized) return { ok: false, unauthorized: true, message: '排行榜未授权' }
  const now = Date.now()
  const last = lastSubmit.get(board) || 0
  if (now - last < SUBMIT_INTERVAL) return { ok: false, throttled: true }
  const value = Math.round(score)
  if (!Number.isFinite(value) || value < -1000000 || value > 1000000) {
    return { ok: false, invalid: true, message: '分数超出范围' }
  }
  const miniTool = await getMiniToolFor(MIN_VERSION.leaderboard, ['submitScore'])
  if (!miniTool) return { ok: false, unavailable: true, message: '排行榜不可用' }
  try {
    const result = await miniTool.submitScore({ board, score: value })
    lastSubmit.set(board, now)
    return { ok: true, score: result && result.score }
  } catch (err) {
    markUnauthorized(err)
    return {
      ok: false,
      code: err && err.errCode,
      unauthorized: isUnauthorized(err),
      message: (err && err.errMsg) || '提交成绩失败',
    }
  }
}

export async function getRankList(board, period = 'all') {
  if (unauthorized) return { ok: false, unauthorized: true, message: '排行榜未授权' }
  const key = `${board}:${period}`
  const cached = cache.get(key)
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return { ok: true, data: cached.data, cached: true }
  }
  const miniTool = await getMiniToolFor(MIN_VERSION.leaderboard, ['getRankList'])
  if (!miniTool) return { ok: false, unavailable: true, message: '排行榜不可用' }

  let lastError = null
  for (let attempt = 0; attempt <= RETRY_DELAYS.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAYS[attempt - 1])
    try {
      const result = await miniTool.getRankList({ board, period })
      const data = (result && result.data) || []
      cache.set(key, { at: Date.now(), data })
      return { ok: true, data }
    } catch (err) {
      lastError = markUnauthorized(err)
      if (isUnauthorized(err) || err && err.errCode !== 2002) break
    }
  }
  return {
    ok: false,
    code: lastError && lastError.errCode,
    unauthorized: isUnauthorized(lastError),
    message: (lastError && lastError.errMsg) || '读取排行榜失败',
  }
}

export async function getMyRank(board, period = 'all') {
  if (unauthorized) return { ok: false, unauthorized: true, message: '排行榜未授权' }
  const miniTool = await getMiniToolFor(MIN_VERSION.leaderboard, ['getMyRank'])
  if (!miniTool) return { ok: false, unavailable: true, message: '排行榜不可用' }
  try {
    const result = await miniTool.getMyRank({ board, period })
    return {
      ok: true,
      status: result && result.status,
      rank: result && result.rank,
      score: result && result.score,
    }
  } catch (err) {
    markUnauthorized(err)
    return {
      ok: false,
      code: err && err.errCode,
      unauthorized: isUnauthorized(err),
      message: (err && err.errMsg) || '读取排名失败',
    }
  }
}

export function clearLeaderboardCache() {
  cache.clear()
}

export function totalStars(progress) {
  let sum = 0
  for (const key of Object.keys(progress || {})) {
    sum += Number(progress[key].stars) || 0
  }
  return sum
}

export function speedScore(progress, levels) {
  if (!levels || !levels.length) return null
  let totalMs = 0
  for (const level of levels) {
    const entry = progress && progress[level.id]
    if (!entry || !entry.bestMs) return null
    totalMs += entry.bestMs
  }
  const seconds = totalMs / 1000
  return Math.max(0, Math.min(1000000, Math.round(1000000 - seconds)))
}

export function dailyScore(daily) {
  if (!daily || !daily.bestMs) return null
  const seconds = daily.bestMs / 1000
  return Math.max(0, Math.min(1000000, Math.round(1000000 - seconds)))
}
