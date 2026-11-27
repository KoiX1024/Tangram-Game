import { LEVELS, MAX_CHAPTER } from './catalog.js'

export const ACHIEVEMENTS = [
  {
    id: 'first-clear',
    name: '初出茅庐',
    desc: '完成第一关',
    badge: '一',
    test: (save) => save.stats.clears >= 1,
  },
  {
    id: 'clear-10',
    name: '渐入佳境',
    desc: '通关 10 个关卡',
    badge: '十',
    test: (save) => clearedCount(save) >= 10,
  },
  {
    id: 'clear-30',
    name: '行至半途',
    desc: '通关 30 个关卡',
    badge: '半',
    test: (save) => clearedCount(save) >= 30,
  },
  {
    id: 'clear-60',
    name: '登堂入室',
    desc: '通关 60 个关卡',
    badge: '陆',
    test: (save) => clearedCount(save) >= 60,
  },
  {
    id: 'clear-all',
    name: '七巧宗师',
    desc: `通关全部 ${LEVELS.length} 关`,
    badge: '宗',
    test: (save) => clearedCount(save) >= LEVELS.length,
  },
  {
    id: 'stars-60',
    name: '星光初现',
    desc: '累计获得 60 颗星',
    badge: '星',
    test: (save) => totalStars(save) >= 60,
  },
  {
    id: 'stars-120',
    name: '星辉满堂',
    desc: '累计获得 120 颗星',
    badge: '辉',
    test: (save) => totalStars(save) >= 120,
  },
  {
    id: 'stars-180',
    name: '璀璨星河',
    desc: '累计获得 180 颗星',
    badge: '璨',
    test: (save) => totalStars(save) >= 180,
  },
  {
    id: 'stars-240',
    name: '星海无涯',
    desc: '累计获得 240 颗星',
    badge: '海',
    test: (save) => totalStars(save) >= 240,
  },
  {
    id: 'stars-perfect',
    name: '完美主义',
    desc: `全部 ${LEVELS.length} 关拿到三星`,
    badge: '满',
    test: (save) => totalStars(save) >= LEVELS.length * 3,
  },
  {
    id: 'speed-60',
    name: '疾速之手',
    desc: '任意关卡在 60 秒内完成',
    badge: '疾',
    test: (save) => fastestMs(save) !== null && fastestMs(save) <= 60000,
  },
  {
    id: 'daily-7',
    name: '每日不辍',
    desc: '连续 7 天完成每日挑战',
    badge: '日',
    test: (save) => (save.stats.streakBest || 0) >= 7,
  },
  {
    id: 'hardcore-clear',
    name: '硬核之心',
    desc: '开启硬核模式完成一关',
    badge: '硬',
    test: (save) => {
      const progress = save.progress || {}
      return Object.keys(progress).some((key) => !!progress[key].hardcore)
    },
  },
  {
    id: 'chapter-last',
    name: '抵达终章',
    desc: '解锁最后一章',
    badge: '终',
    test: (save) => (save.unlockedChapters || 1) >= MAX_CHAPTER,
  },
  {
    id: 'daily-perfect',
    name: '今日之星',
    desc: '每日挑战拿到三星',
    badge: '今',
    test: (save) => !!(save.daily && save.daily.stars >= 3),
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
    name: item.name,
    desc: item.desc,
    badge: item.badge,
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
