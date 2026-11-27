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
import { dailyScore, speedScore, totalStars } from '../src/platform/leaderboard.js'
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

  it('maps daily best time into a score', () => {
    expect(dailyScore({ bestMs: 60000 })).toBe(999940)
    expect(dailyScore({ bestMs: null })).toBeNull()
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
