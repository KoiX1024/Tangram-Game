import { LEVELS, MAX_CHAPTER } from './catalog.js'
import { t } from '../i18n/index.js'

export const ACHIEVEMENTS = [
  {
    id: 'first-clear',
    test: (save) => save.stats.clears >= 1,
  },
  {
    id: 'clear-10',
    test: (save) => clearedCount(save) >= 10,
  },
  {
    id: 'clear-30',
    test: (save) => clearedCount(save) >= 30,
  },
  {
    id: 'clear-60',
    test: (save) => clearedCount(save) >= 60,
  },
  {
    id: 'clear-all',
    test: (save) => clearedCount(save) >= LEVELS.length,
  },
  {
    id: 'stars-60',
    test: (save) => totalStars(save) >= 60,
  },
  {
    id: 'stars-120',
    test: (save) => totalStars(save) >= 120,
  },
  {
    id: 'stars-180',
    test: (save) => totalStars(save) >= 180,
  },
  {
    id: 'stars-240',
    test: (save) => totalStars(save) >= 240,
  },
  {
    id: 'stars-perfect',
    test: (save) => totalStars(save) >= LEVELS.length * 3,
  },
  {
    id: 'speed-60',
    test: (save) => fastestMs(save) !== null && fastestMs(save) <= 60000,
  },
  {
    id: 'hardcore-clear',
    test: (save) => {
      const progress = save.progress || {}
      return Object.keys(progress).some((key) => !!progress[key].hardcore)
    },
  },
  {
    id: 'chapter-last',
    test: (save) => (save.unlockedChapters || 1) >= MAX_CHAPTER,
  },
]

export function clearedCount(save) {
  let count = 0
  const progress = save.progress || {}
  for (const key of Object.keys(progress)) {
    if (progress[key] && progress[key].stars > 0) count += 1
  }
  return count
}

export function totalStars(save) {
  let sum = 0
  const progress = save.progress || {}
  for (const key of Object.keys(progress)) {
    sum += Number(progress[key] && progress[key].stars) || 0
  }
  return sum
}

export function fastestMs(save) {
  let best = null
  const progress = save.progress || {}
  for (const key of Object.keys(progress)) {
    const entry = progress[key]
    if (entry && entry.bestMs != null && (best === null || entry.bestMs < best)) {
      best = entry.bestMs
    }
  }
  return best
}

export function evaluateAchievements(save) {
  return ACHIEVEMENTS.map((item) => ({
    id: item.id,
    name: t(`achievement.${item.id}.name`),
    desc: t(`achievement.${item.id}.desc`, { n: LEVELS.length }),
    badge: t(`achievement.${item.id}.badge`),
    unlocked: !!item.test(save),
  }))
}

export function countUnlocked(save) {
  let count = 0
  for (const item of ACHIEVEMENTS) {
    if (item.test(save)) count += 1
  }
  return count
}
