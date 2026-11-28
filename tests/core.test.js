import { describe, expect, it } from 'vitest'
import { area, clipConvex, convexIntersectionArea, isConvex, pointInPolygon, polygonInside, simplifyPolygon } from '../src/core/polygon.js'
import { PIECE_LIST, TOTAL_AREA, isValidPieceSet, piecePolygon } from '../src/core/pieces.js'
import { judgeBoard } from '../src/core/judge.js'
import { normalizeLevel, validateLevel } from '../src/core/level.js'
import { RAW_LEVELS } from '../src/data/levels.js'

const S = Math.SQRT2

describe('polygon helpers', () => {
  it('computes the area of a unit square', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ]
    expect(area(square)).toBeCloseTo(1, 10)
    expect(isConvex(square)).toBe(true)
  })

  it('clips two overlapping convex polygons', () => {
    const a = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
    ]
    const b = [
      { x: 1, y: 1 },
      { x: 3, y: 1 },
      { x: 3, y: 3 },
      { x: 1, y: 3 },
    ]
    expect(convexIntersectionArea(a, b)).toBeCloseTo(1, 10)
    expect(clipConvex(a, b).length).toBe(4)
  })

  it('detects points inside concave polygons', () => {
    const lShape = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 2 },
      { x: 0, y: 2 },
    ]
    expect(pointInPolygon({ x: 0.5, y: 0.5 }, lShape)).toBe(true)
    expect(pointInPolygon({ x: 1.5, y: 1.5 }, lShape)).toBe(false)
  })

  it('rejects pieces crossing a concave notch', () => {
    const lShape = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 2 },
      { x: 0, y: 2 },
    ]
    const crossing = [
      { x: 0.5, y: 1.2 },
      { x: 1.6, y: 1.2 },
      { x: 1.6, y: 1.6 },
      { x: 0.5, y: 1.6 },
    ]
    expect(polygonInside(crossing, lShape)).toBe(false)
  })

  it('simplifies collinear vertices', () => {
    const poly = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
    ]
    expect(simplifyPolygon(poly).length).toBe(4)
  })
})

describe('piece set', () => {
  it('has total area 8', () => {
    let sum = 0
    for (const piece of PIECE_LIST) {
      sum += area(piecePolygon({ ...piece, x: 0, y: 0, rotation: 0 }))
    }
    expect(sum).toBeCloseTo(TOTAL_AREA, 10)
    expect(isValidPieceSet(PIECE_LIST)).toBe(true)
  })
})

describe('judge', () => {
  const squareLevel = normalizeLevel({
    id: 'test-square',
    outline: [
      [0, 0],
      [2 * S, 0],
      [2 * S, 2 * S],
      [0, 2 * S],
    ],
    solutions: [
      [
        ['large', S, S / 3, 225, 0],
        ['large', S / 3, S, 135, 0],
        ['medium', (5 * S) / 3, (5 * S) / 3, 180, 0],
        ['square', 1.5 * S, S, 315, 0],
        ['parallelogram', 0.75 * S, 1.75 * S, 135, 0],
        ['small', (11 * S) / 6, S / 2, 315, 0],
        ['small', S, (4 * S) / 3, 45, 0],
      ],
    ],
  })

  it('accepts the reference solution', () => {
    const pieces = squareLevel.solutions[0].map((p, i) => ({
      ...p,
      uid: `p${i}`,
      zone: 'board',
    }))
    expect(judgeBoard(pieces, squareLevel).win).toBe(true)
  })

  it('rejects a piece outside the silhouette', () => {
    const pieces = squareLevel.solutions[0].map((p, i) => ({
      ...p,
      uid: `p${i}`,
      zone: 'board',
    }))
    pieces[0] = { ...pieces[0], x: pieces[0].x - 4 }
    const result = judgeBoard(pieces, squareLevel)
    expect(result.win).toBe(false)
    expect(result.reason).toBe('outside')
  })

  it('rejects overlapping pieces', () => {
    const pieces = squareLevel.solutions[0].map((p, i) => ({
      ...p,
      uid: `p${i}`,
      zone: 'board',
    }))
    pieces[3] = { ...pieces[3], x: pieces[3].x - 0.06, y: pieces[3].y + 0.06 }
    const result = judgeBoard(pieces, squareLevel)
    expect(result.win).toBe(false)
    expect(result.reason).toBe('overlap')
  })

  it('rejects a board with a small gap (overlap within old 0.08 tolerance)', () => {
    const pieces = squareLevel.solutions[0].map((p, i) => ({
      ...p,
      uid: `p${i}`,
      zone: 'board',
    }))
    pieces[3] = { ...pieces[3], x: pieces[3].x - 0.01, y: pieces[3].y + 0.01 }
    const result = judgeBoard(pieces, squareLevel)
    expect(result.win).toBe(false)
    expect(result.reason).toBe('overlap')
    expect(result.overlap).toBeLessThan(0.08)
  })

  it('rejects a piece poking slightly out of the silhouette', () => {
    const pieces = squareLevel.solutions[0].map((p, i) => ({
      ...p,
      uid: `p${i}`,
      zone: 'board',
    }))
    pieces[0] = { ...pieces[0], x: pieces[0].x - 0.05 }
    const result = judgeBoard(pieces, squareLevel)
    expect(result.win).toBe(false)
    expect(result.reason).toBe('outside')
  })

  it('rejects incomplete boards', () => {
    const pieces = squareLevel.solutions[0].slice(0, 6).map((p, i) => ({
      ...p,
      uid: `p${i}`,
      zone: 'board',
    }))
    const result = judgeBoard(pieces, squareLevel)
    expect(result.win).toBe(false)
    expect(result.reason).toBe('missing')
  })
})

describe('shipped levels', () => {
  it('are structurally valid', () => {
    expect(RAW_LEVELS.length).toBeGreaterThan(0)
    const ids = new Set()
    for (const raw of RAW_LEVELS) {
      expect(ids.has(raw.id)).toBe(false)
      ids.add(raw.id)
      const level = normalizeLevel(raw)
      const result = validateLevel(level)
      if (!result.valid) {
        throw new Error(`${raw.id}: ${result.errors.join('; ')}`)
      }
    }
  })
})
