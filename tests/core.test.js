import { describe, expect, it } from 'vitest'
import { area, clipConvex, convexIntersectionArea, isConvex, pointInPolygon, pointOnSegment, polygonInside, simplifyPolygon } from '../src/core/polygon.js'
import { PIECE_LIST, TOTAL_AREA, isValidPieceSet, piecePolygon } from '../src/core/pieces.js'
import { judgeBoard } from '../src/core/judge.js'
import { normalizeLevel, solutionAsPieces, validateLevel } from '../src/core/level.js'
import { RAW_LEVELS } from '../src/data/levels.js'
import { applySnap, snapToEdges } from '../src/core/snap.js'
import { degToRad } from '../src/core/vec.js'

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

  it('does not treat far points as lying on a micro edge', () => {
    const sliver = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 2, y: 2.000004 },
      { x: 0, y: 2 },
    ]
    expect(pointOnSegment({ x: 10, y: 10 }, sliver[2], sliver[3], 0.01)).toBe(false)
    expect(pointInPolygon({ x: 10, y: 10 }, sliver, 0.01)).toBe(false)
    expect(pointInPolygon({ x: 1, y: 1 }, sliver, 0.01)).toBe(true)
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

  it('rejects the cat level when a piece is moved outside the silhouette', () => {
    const raw = RAW_LEVELS.find((level) => level.id === 'ch1-01')
    const level = normalizeLevel(raw)
    const pieces = solutionAsPieces(level, 0)
    const offset = level.bounds.width + 2
    pieces.forEach((_, i) => {
      const moved = pieces.map((piece, j) =>
        j === i ? { ...piece, x: piece.x + offset } : piece,
      )
      const result = judgeBoard(moved, level)
      expect(result.win).toBe(false)
      expect(result.reason).toBe('outside')
    })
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

  it('rejects any piece placed outside the silhouette', () => {
    for (const raw of RAW_LEVELS) {
      const level = normalizeLevel(raw)
      const pieces = solutionAsPieces(level, 0)
      const offset = level.bounds.width + 2
      for (let i = 0; i < pieces.length; i++) {
        const moved = pieces.map((piece, j) =>
          j === i ? { ...piece, x: piece.x + offset } : piece,
        )
        const result = judgeBoard(moved, level)
        if (result.win) {
          throw new Error(`${raw.id}: piece ${i} placed outside still wins`)
        }
        expect(result.reason).toBe('outside')
      }
    }
  })
})

describe('edge snap', () => {
  const box = {
    outline: [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 3 },
      { x: 0, y: 3 },
    ],
    solutions: [],
  }
  const opts = { snap: true, vertexSnap: false, tolDist: 0.09, tolAngle: degToRad(3) }

  it('snaps a piece whose two edges sit near the silhouette corner', () => {
    const piece = { type: 'square', x: 0.53, y: 0.54, rotation: degToRad(2), flipped: false }
    const result = snapToEdges(piece, box, [], opts)
    expect(result).not.toBeNull()
    expect(result.x).toBeCloseTo(0.5, 6)
    expect(result.y).toBeCloseTo(0.5, 6)
    expect(result.rotation).toBeCloseTo(0, 6)
  })

  it('does not snap when only one edge is aligned', () => {
    const piece = { type: 'square', x: 1.53, y: 0.54, rotation: degToRad(2), flipped: false }
    expect(snapToEdges(piece, box, [], opts)).toBeNull()
  })

  it('does not snap when the edges are beyond tolerance', () => {
    const piece = { type: 'square', x: 0.7, y: 0.7, rotation: 0, flipped: false }
    expect(snapToEdges(piece, box, [], opts)).toBeNull()
  })

  it('applySnap prefers edge alignment over vertex snapping', () => {
    const piece = { type: 'square', x: 0.53, y: 0.54, rotation: degToRad(2), flipped: false }
    const result = applySnap(piece, box, [], { ...opts, vertexSnap: true })
    expect(result.x).toBeCloseTo(0.5, 6)
    expect(result.y).toBeCloseTo(0.5, 6)
  })

  it('leaves the shipped reference solutions in place', () => {
    for (const raw of RAW_LEVELS) {
      const level = normalizeLevel(raw)
      const pieces = solutionAsPieces(level, 0)
      const polys = pieces.map((p) => piecePolygon(p))
      pieces.forEach((piece, i) => {
        const others = polys.filter((_, j) => j !== i)
        const result = snapToEdges(piece, level, others, opts)
        if (!result) return
        expect(Math.hypot(result.x - piece.x, result.y - piece.y)).toBeLessThan(1e-3)
        const moved = { ...piece, x: result.x, y: result.y, rotation: result.rotation }
        expect(polygonInside(piecePolygon(moved), level.outline, 0.01)).toBe(true)
      })
    }
  })
})

describe('seam snap and legality', () => {
  const box = {
    outline: [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 3 },
      { x: 0, y: 3 },
    ],
    solutions: [],
  }
  const opts = { snap: true, vertexSnap: true, vertexTol: 0.1, tolDist: 0.09, tolAngle: degToRad(3) }
  const legal = (piece, level, others) => {
    const poly = piecePolygon(piece)
    if (!polygonInside(poly, level.outline, 0.01)) return false
    return others.every((o) => convexIntersectionArea(poly, o) <= 1e-4)
  }

  it('snaps to a neighbouring piece when one edge sits on a seam and one on the silhouette', () => {
    const placed = { type: 'square', x: 0.5, y: 0.5, rotation: 0, flipped: false }
    const placedPoly = piecePolygon(placed)
    const piece = { type: 'square', x: 1.53, y: 0.52, rotation: degToRad(2), flipped: false }
    const result = snapToEdges(piece, box, [placedPoly], opts)
    expect(result).not.toBeNull()
    expect(result.x).toBeCloseTo(1.5, 6)
    expect(result.y).toBeCloseTo(0.5, 6)
    expect(result.rotation).toBeCloseTo(0, 6)
  })

  it('never turns a legal pose into an illegal one', () => {
    let seed = 99
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
    let checked = 0
    for (const raw of RAW_LEVELS) {
      const level = normalizeLevel(raw)
      const pieces = solutionAsPieces(level, 0)
      const polys = pieces.map((p) => piecePolygon(p))
      pieces.forEach((base, i) => {
        const others = polys.filter((_, j) => j !== i)
        for (let s = 0; s < 8; s++) {
          const r = s === 0 ? 0 : 0.06 * Math.sqrt(rnd())
          const a = rnd() * 2 * Math.PI
          const piece = {
            ...base,
            x: base.x + r * Math.cos(a),
            y: base.y + r * Math.sin(a),
            rotation: base.rotation + (s === 0 ? 0 : (rnd() * 2 - 1) * degToRad(2)),
          }
          if (!legal(piece, level, others)) continue
          const snapped = applySnap(piece, level, others, { ...opts, grid: true, gridSize: 0.25 })
          expect(legal({ ...piece, ...snapped }, level, others)).toBe(true)
          checked++
        }
      })
    }
    expect(checked).toBeGreaterThan(200)
  })
})
