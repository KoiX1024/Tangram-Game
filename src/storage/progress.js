import { getDailyLevel, LEVELS } from '../data/catalog.js'

export const CHAPTER_UNLOCK_STARS = [0, 15, 35, 60]

export function dateKey(date) {
  const d = date || new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function getLevelEntry(save, levelId) {
  return (save.progress && save.progress[levelId]) || null
}

export function getTotalStars(save) {
  let sum = 0
  const progress = save.progress || {}
  for (const key of Object.keys(progress)) {
    sum += Number(progress[key].stars) || 0
  }
  return sum
}

export function computeUnlockedChapters(save) {
  const stars = getTotalStars(save)
  let unlocked = 1
  for (let i = 1; i < CHAPTER_UNLOCK_STARS.length; i++) {
    if (stars >= CHAPTER_UNLOCK_STARS[i]) unlocked = i + 1
  }
  return unlocked
}

export function isLevelUnlocked(save, level) {
  return level.chapter <= (save.unlockedChapters || 1)
}

export function recordResult(save, result, level) {
  const entry = save.progress[result.levelId] || {
    stars: 0,
    bestMs: null,
    clears: 0,
    lastAt: 0,
  }
  entry.stars = Math.max(entry.stars, result.stars)
  entry.bestMs = entry.bestMs == null ? result.elapsedMs : Math.min(entry.bestMs, result.elapsedMs)
  entry.hardcore = entry.hardcore || !!result.hardcore
  entry.clears += 1
  entry.lastAt = result.at
  save.progress[result.levelId] = entry

  save.stats.clears += 1
  save.stats.totalMs += result.elapsedMs
  save.stats.threeStars = Object.keys(save.progress).filter(
    (key) => save.progress[key].stars >= 3,
  ).length
  save.unlockedChapters = computeUnlockedChapters(save)

  return save
}

export function ensureDaily(save, key) {
  const today = key || dateKey()
  if (!save.daily || save.daily.date !== today) {
    const level = getDailyLevel(today)
    save.daily = {
      date: today,
      levelId: level ? level.id : '',
      bestMs: null,
      attempts: 0,
      stars: 0,
    }
  }
  return save.daily
}

export function recordDailyResult(save, result, key) {
  const today = key || dateKey()
  const daily = ensureDaily(save, today)
  if (result.levelId !== daily.levelId) return save
  daily.attempts += 1
  daily.bestMs = daily.bestMs == null ? result.elapsedMs : Math.min(daily.bestMs, result.elapsedMs)
  daily.stars = Math.max(daily.stars || 0, result.stars)

  const streak = save.stats.streak || { lastDate: '', count: 0 }
  if (streak.lastDate !== today) {
    const yesterday = dateKey(new Date(Date.now() - 86400000))
    streak.count = streak.lastDate === yesterday ? (streak.count || 0) + 1 : 1
    streak.lastDate = today
    save.stats.streak = streak
    save.stats.streakBest = Math.max(save.stats.streakBest || 0, streak.count)
  }
  return save
}

export function isDailyLevel(save, levelId, key) {
  const daily = ensureDaily(save, key)
  return daily.levelId === levelId
}

export function getChapterProgress(save, chapter) {
  const levels = LEVELS.filter((level) => level.chapter === chapter)
  let stars = 0
  let cleared = 0
  for (const level of levels) {
    const entry = getLevelEntry(save, level.id)
    if (entry) {
      stars += entry.stars
      if (entry.stars > 0) cleared += 1
    }
  }
  return { stars, cleared, total: levels.length, maxStars: levels.length * 3 }
}

export function getLocalBests(save) {
  const rows = []
  for (const level of LEVELS) {
    const entry = getLevelEntry(save, level.id)
    if (entry && entry.bestMs != null) {
      rows.push({ level, bestMs: entry.bestMs, stars: entry.stars })
    }
  }
  rows.sort((a, b) => a.bestMs - b.bestMs)
  return rows
}

export function nextPlayableLevel(save) {
  for (const level of LEVELS) {
    const entry = getLevelEntry(save, level.id)
    if (!entry || entry.stars === 0) {
      return isLevelUnlocked(save, level) ? level : LEVELS[0]
    }
  }
  return LEVELS[LEVELS.length - 1]
}
