import { RAW_LEVELS } from './levels.js'
import { normalizeLevel } from '../core/level.js'

export const LEVELS = RAW_LEVELS.map((raw) => normalizeLevel(raw))
export const LEVEL_MAP = new Map(LEVELS.map((level) => [level.id, level]))

export const CHAPTER_TITLES = {
  1: '萌宠',
  2: '草原',
  3: '飞羽',
  4: '奇珍',
}

export const MAX_CHAPTER = LEVELS.reduce((max, level) => Math.max(max, level.chapter), 1)

export function getLevel(id) {
  return LEVEL_MAP.get(id) || null
}

export function getChapterLevels(chapter) {
  return LEVELS.filter((level) => level.chapter === chapter)
}

export function getNextLevel(id) {
  const index = LEVELS.findIndex((level) => level.id === id)
  return index >= 0 && index + 1 < LEVELS.length ? LEVELS[index + 1] : null
}

export function getDailyLevel(dateKey) {
  if (!LEVELS.length) return null
  let hash = 2166136261
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  const index = Math.abs(hash) % LEVELS.length
  return LEVELS[index]
}
