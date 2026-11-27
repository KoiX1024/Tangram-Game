import { AREA_EPS, DIST_EPS } from './vec.js'
import { area, convexIntersectionArea, polygonInside } from './polygon.js'
import { TOTAL_AREA, isValidPieceSet, piecePolygon } from './pieces.js'

/**
 * 判定当前局面是否完成。
 * 依据：剪影面积 = 8；每块都在剪影内；两两无正面积重叠
 * => 7 块并集面积 = 8 = 剪影面积，且并集 ⊆ 剪影，故完全覆盖。
 */
export function judgeBoard(pieces, level, options = {}) {
  const areaEps = options.areaEps != null ? options.areaEps : AREA_EPS
  const distEps = options.distEps != null ? options.distEps : DIST_EPS
  const outline = level && level.outline

  if (!outline || outline.length < 3) {
    return { win: false, reason: 'invalid-level', message: '关卡剪影无效' }
  }

  const outlineArea = area(outline)
  if (Math.abs(outlineArea - TOTAL_AREA) > 0.3) {
    return { win: false, reason: 'invalid-level', message: '剪影面积不等于 8' }
  }

  const boardPieces = pieces.filter((p) => p.zone === 'board')
  if (boardPieces.length !== 7) {
    return {
      win: false,
      reason: 'missing',
      message: '还有拼块没有放上棋盘',
      remaining: 7 - boardPieces.length,
    }
  }

  if (!isValidPieceSet(boardPieces)) {
    return { win: false, reason: 'invalid-pieces', message: '拼块集合不正确' }
  }

  const entries = boardPieces.map((piece) => ({
    piece,
    poly: piecePolygon(piece),
  }))

  for (const entry of entries) {
    if (!polygonInside(entry.poly, outline, distEps)) {
      return {
        win: false,
        reason: 'outside',
        uid: entry.piece.uid,
        message: '有拼块超出了剪影',
      }
    }
  }

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const overlap = convexIntersectionArea(entries[i].poly, entries[j].poly)
      if (overlap > areaEps && overlap > 0.08) {
        return {
          win: false,
          reason: 'overlap',
          uids: [entries[i].piece.uid, entries[j].piece.uid],
          overlap,
          message: '拼块之间重叠了',
        }
      }
    }
  }

  return { win: true, reason: 'solved', message: '完成' }
}
