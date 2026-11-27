import { PIECE_LIST, piecePolygon, typeDef } from '../core/pieces.js'
import { judgeBoard } from '../core/judge.js'
import { applySnap, snapRotation } from '../core/snap.js'
import { radToDeg } from '../core/vec.js'

function now() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()
}

function clonePieces(pieces) {
  return pieces.map((p) => ({ ...p }))
}

export function createSession(level, settings = {}) {
  const pieces = PIECE_LIST.map((def, i) => ({
    uid: def.uid,
    type: def.type,
    x: 0,
    y: 0,
    rotation: 0,
    flipped: false,
    zone: 'tray',
    trayIndex: i,
    z: i,
  }))

  const session = {
    level,
    pieces,
    initialPieces: clonePieces(pieces),
    selectedUid: null,
    startedAt: now(),
    elapsedMs: 0,
    paused: false,
    won: false,
    winInfo: null,
    moves: 0,
    restarts: 0,
    history: [],
    redo: [],
    settings: {
      snap: true,
      grid: false,
      hardcore: false,
      ...settings,
    },
    lastJudge: null,
  }

  if (level.startLayout && level.startLayout.length === 7) {
    session.pieces = level.startLayout.map((placement, i) => ({
      uid: PIECE_LIST[i].uid,
      type: placement.type,
      x: placement.x,
      y: placement.y,
      rotation: placement.rotation,
      flipped: !!placement.flipped,
      zone: 'board',
      trayIndex: -1,
      z: i,
    }))
    session.initialPieces = clonePieces(session.pieces)
  }

  return session
}

export function getElapsed(session) {
  if (session.paused) return session.elapsedMs
  return session.elapsedMs + (now() - session.startedAt)
}

export function pauseSession(session) {
  if (session.paused) return
  session.elapsedMs = getElapsed(session)
  session.paused = true
}

export function resumeSession(session) {
  if (!session.paused) return
  session.startedAt = now()
  session.paused = false
}

export function stopSessionTimer(session) {
  if (!session.paused) {
    session.elapsedMs = getElapsed(session)
    session.paused = true
  }
}

export function resetSessionTimer(session) {
  session.elapsedMs = 0
  session.startedAt = now()
  session.paused = false
}

export function getPiece(session, uid) {
  return session.pieces.find((p) => p.uid === uid) || null
}

export function getSelected(session) {
  return session.selectedUid ? getPiece(session, session.selectedUid) : null
}

export function selectPiece(session, uid) {
  const piece = getPiece(session, uid)
  if (!piece) return null
  session.selectedUid = uid
  const maxZ = session.pieces.reduce((max, p) => Math.max(max, p.z), 0)
  piece.z = maxZ + 1
  return piece
}

export function deselectPiece(session) {
  session.selectedUid = null
}

export function snapshot(session) {
  return {
    pieces: clonePieces(session.pieces),
    selectedUid: session.selectedUid,
    moves: session.moves,
  }
}

function restoreSnapshot(session, snap) {
  session.pieces = clonePieces(snap.pieces)
  session.selectedUid = snap.selectedUid
  session.moves = snap.moves
}

export function pushHistory(session) {
  session.history.push(snapshot(session))
  if (session.history.length > 50) session.history.shift()
  session.redo.length = 0
}

export function undo(session) {
  if (!session.history.length) return false
  const current = snapshot(session)
  const previous = session.history.pop()
  session.redo.push(current)
  restoreSnapshot(session, previous)
  return true
}

export function redo(session) {
  if (!session.redo.length) return false
  const current = snapshot(session)
  const next = session.redo.pop()
  session.history.push(current)
  restoreSnapshot(session, next)
  return true
}

export function setPiecePosition(session, uid, x, y) {
  const piece = getPiece(session, uid)
  if (!piece) return
  piece.x = x
  piece.y = y
  piece.zone = 'board'
  piece.trayIndex = -1
}

export function moveToTray(session, uid, trayIndex) {
  const piece = getPiece(session, uid)
  if (!piece) return
  piece.zone = 'tray'
  piece.trayIndex = trayIndex
  piece.x = 0
  piece.y = 0
  piece.rotation = 0
  piece.flipped = false
}

export function rotatePiece(session, uid, deltaRad, options = {}) {
  const piece = getPiece(session, uid)
  if (!piece) return
  pushHistory(session)
  let next = piece.rotation + deltaRad
  if (options.snap !== false) {
    next = snapRotation(next, { stepDeg: 15, magnetDeg: 5 })
  }
  piece.rotation = next
  session.moves += 1
}

export function flipPiece(session, uid) {
  const piece = getPiece(session, uid)
  if (!piece) return false
  const def = typeDef(piece.type)
  if (!def.canFlip) return false
  pushHistory(session)
  piece.flipped = !piece.flipped
  session.moves += 1
  return true
}

export function applyPieceSnap(session, uid, options = {}) {
  const piece = getPiece(session, uid)
  if (!piece || piece.zone !== 'board') return null
  if (session.settings.hardcore || session.settings.snap === false) return null
  const others = session.pieces
    .filter((p) => p.uid !== uid && p.zone === 'board')
    .map((p) => piecePolygon(p))
  const snapped = applySnap(piece, session.level, others, {
    snap: true,
    vertexSnap: true,
    grid: session.settings.grid,
    gridSize: 0.25,
    tolDist: 0.09,
    tolAngle: 0.052,
    vertexTol: 0.1,
  })
  const changed =
    Math.abs(snapped.x - piece.x) > 1e-9 ||
    Math.abs(snapped.y - piece.y) > 1e-9 ||
    Math.abs(snapped.rotation - piece.rotation) > 1e-9 ||
    !!snapped.flipped !== !!piece.flipped
  piece.x = snapped.x
  piece.y = snapped.y
  piece.rotation = snapped.rotation
  piece.flipped = snapped.flipped
  return changed
}

export function checkWin(session) {
  if (session.won) return { win: true, reason: 'solved', message: '完成' }
  const result = judgeBoard(session.pieces, session.level)
  session.lastJudge = result
  if (result.win) {
    stopSessionTimer(session)
    session.won = true
    session.winInfo = {
      elapsedMs: session.elapsedMs,
      stars: computeStars(session),
      moves: session.moves,
      restarts: session.restarts,
    }
  }
  return result
}

export function computeStars(session) {
  const parMs = session.level.par * 1000
  return session.elapsedMs <= parMs ? 3 : 2
}

export function resetSession(session) {
  session.pieces = clonePieces(session.initialPieces)
  session.selectedUid = null
  session.won = false
  session.winInfo = null
  session.history.length = 0
  session.redo.length = 0
  session.moves = 0
  session.restarts += 1
  session.lastJudge = null
  resetSessionTimer(session)
}

export function getResult(session) {
  if (!session.won || !session.winInfo) return null
  return {
    levelId: session.level.id,
    elapsedMs: session.winInfo.elapsedMs,
    stars: session.winInfo.stars,
    moves: session.moves,
    restarts: session.restarts,
    hardcore: !!session.settings.hardcore,
    at: Date.now(),
  }
}

export function boardPolygons(session) {
  return session.pieces.filter((p) => p.zone === 'board').map((p) => piecePolygon(p))
}

export function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s < 10 ? '0' : ''}${s}`
}

export function rotationDegrees(piece) {
  return ((radToDeg(piece.rotation) % 360) + 360) % 360
}
