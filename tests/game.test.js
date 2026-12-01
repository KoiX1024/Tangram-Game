import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/data/catalog.js'
import { normalizeLevel } from '../src/core/level.js'
import {
  checkWin,
  computeStars,
  createSession,
  formatTime,
  getResult,
  resetSession,
  rotatePiece,
  setPiecePosition,
  undo,
} from '../src/game/session.js'
import { speedScore, totalStars } from '../src/platform/leaderboard.js'
import {
  isChapterUnlocked,
  isLevelUnlocked,
  nextPlayableLevel,
} from '../src/storage/progress.js'
import { pieceColor } from '../src/render/palette.js'
import { PIECE_LIST } from '../src/core/pieces.js'

const level = LEVELS[0]

function solveDirectly(session) {
  const used = new Set()
  for (const target of session.level.solutions[0]) {
    const piece = session.pieces.find((p) => p.type === target.type && !used.has(p.uid))
    used.add(piece.uid)
    setPiecePosition(session, piece.uid, target.x, target.y)
    piece.rotation = target.rotation
    piece.flipped = !!target.flipped
  }
  return checkWin(session)
}

describe('session', () => {
  it('starts with seven pieces in the tray', () => {
    const session = createSession(level)
    expect(session.pieces.length).toBe(7)
    expect(session.pieces.every((p) => p.zone === 'tray')).toBe(true)
    expect(session.won).toBe(false)
  })

  it('can be solved by placing pieces at the reference solution', () => {
    const session = createSession(level)
    const result = solveDirectly(session)
    expect(result.win).toBe(true)
    expect(session.won).toBe(true)
    expect(getResult(session).stars).toBe(3)
  })

  it('awards two stars when the par time is exceeded', () => {
    const session = createSession(level)
    session.elapsedMs = (level.par + 1) * 1000
    expect(computeStars(session)).toBe(2)
  })

  it('undoes rotations', () => {
    const session = createSession(level)
    const piece = session.pieces[0]
    const before = piece.rotation
    rotatePiece(session, piece.uid, Math.PI / 4)
    expect(session.pieces[0].rotation).not.toBe(before)
    expect(undo(session)).toBe(true)
    expect(session.pieces[0].rotation).toBe(before)
  })

  it('resets pieces and timer state', () => {
    const session = createSession(level)
    solveDirectly(session)
    resetSession(session)
    expect(session.moves).toBe(0)
    expect(session.won).toBe(false)
    expect(session.pieces.every((p) => p.zone === 'tray')).toBe(true)
  })
})

describe('leaderboard scores', () => {
  it('sums stars from progress', () => {
    expect(totalStars({ a: { stars: 2 }, b: { stars: 3 }, c: {} })).toBe(5)
  })

  it('returns null speed score until every level is cleared', () => {
    expect(speedScore({ a: { bestMs: 1000 } }, LEVELS)).toBeNull()
  })

  it('maps elapsed time into a descending score', () => {
    const progress = {}
    for (const item of LEVELS) progress[item.id] = { bestMs: 10000 }
    const score = speedScore(progress, LEVELS)
    expect(score).toBe(1000000 - (LEVELS.length * 10))
  })
})

describe('level progression', () => {
  function saveWith(clearedIds) {
    const progress = {}
    for (const id of clearedIds) progress[id] = { stars: 3, bestMs: 1000 }
    return { progress, stats: { clears: 0, totalMs: 0, threeStars: 0 }, unlockedChapters: 1 }
  }

  it('unlocks the next level only after clearing the current one', () => {
    const save = saveWith([])
    expect(isLevelUnlocked(save, LEVELS[0])).toBe(true)
    expect(isLevelUnlocked(save, LEVELS[1])).toBe(false)

    save.progress[LEVELS[0].id] = { stars: 1 }
    expect(isLevelUnlocked(save, LEVELS[1])).toBe(true)
    expect(isLevelUnlocked(save, LEVELS[2])).toBe(false)
  })

  it('unlocks a chapter once any level inside it is reachable', () => {
    const save = saveWith([])
    expect(isChapterUnlocked(save, 1)).toBe(true)
    expect(isChapterUnlocked(save, 2)).toBe(false)

    for (const item of LEVELS.filter((lvl) => lvl.chapter === 1)) {
      save.progress[item.id] = { stars: 1 }
    }
    expect(isChapterUnlocked(save, 2)).toBe(true)
  })

  it('continues at the first uncleared unlocked level', () => {
    const save = saveWith([LEVELS[0].id])
    expect(nextPlayableLevel(save).id).toBe(LEVELS[1].id)
  })

  it('keeps legacy cleared levels unlocked even with gaps', () => {
    const save = saveWith([LEVELS[4].id])
    expect(isLevelUnlocked(save, LEVELS[4])).toBe(true)
    expect(isLevelUnlocked(save, LEVELS[5])).toBe(true)
    expect(isLevelUnlocked(save, LEVELS[6])).toBe(false)
  })
})

describe('piece palette', () => {
  it('gives every one of the seven pieces a distinct color', () => {
    const colors = PIECE_LIST.map((piece) => pieceColor(piece))
    expect(new Set(colors).size).toBe(7)
  })
})

describe('formatting', () => {
  it('formats milliseconds as m:ss', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(65000)).toBe('1:05')
  })

  it('normalizes generated levels', () => {
    for (const raw of LEVELS) {
      const normalized = normalizeLevel(raw)
      expect(normalized.solutions.length).toBeGreaterThan(0)
      expect(normalized.solutions[0].length).toBe(7)
    }
  })
})
