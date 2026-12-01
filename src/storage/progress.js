import { LEVELS } from '../data/catalog.js'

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

export function isLevelUnlocked(save, level) {
  const index = LEVELS.findIndex((item) => item.id === level.id)
  if (index <= 0) return true
  const entry = getLevelEntry(save, level.id)
  if (entry && entry.stars > 0) return true
  const previousEntry = getLevelEntry(save, LEVELS[index - 1].id)
  return !!previousEntry && previousEntry.stars > 0
}

export function isChapterUnlocked(save, chapter) {
  return LEVELS.some((level) => level.chapter === chapter && isLevelUnlocked(save, level))
}

export function computeUnlockedChapters(save) {
  let unlocked = 1
  for (const level of LEVELS) {
    if (isLevelUnlocked(save, level)) unlocked = Math.max(unlocked, level.chapter)
  }
  return unlocked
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
  let lastUnlocked = LEVELS[0]
  for (const level of LEVELS) {
    if (!isLevelUnlocked(save, level)) break
    lastUnlocked = level
    const entry = getLevelEntry(save, level.id)
    if (!entry || entry.stars === 0) return level
  }
  return lastUnlocked
}
