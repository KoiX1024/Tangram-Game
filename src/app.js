import './styles/main.css'
import { CHAPTER_TITLES, LEVELS, MAX_CHAPTER, getDailyLevel, getLevel, getNextLevel } from './data/catalog.js'
import { evaluateAchievements, countUnlocked } from './data/achievements.js'
import {
  applyPieceSnap,
  checkWin,
  createSession,
  deselectPiece,
  flipPiece,
  formatTime,
  getElapsed,
  getPiece,
  getResult,
  getSelected,
  pauseSession,
  pushHistory,
  redo,
  resetSession,
  resumeSession,
  rotatePiece,
  selectPiece,
  undo,
} from './game/session.js'
import { GameRenderer } from './render/canvas.js'
import { snapRotation } from './core/snap.js'
import { DEV } from './platform/env.js'
import { loadSave, scheduleSave, writeSave, flushSave } from './platform/storage.js'
import { applyWindowInfo } from './platform/window.js'
import {
  ensureAudio,
  playClick,
  playError,
  playRotate,
  playSnap,
  playWin,
  setSoundEnabled,
} from './platform/audio.js'
import { setHapticsEnabled, vibrate } from './platform/haptics.js'
import { setKeepScreenOn } from './platform/screen.js'
import {
  dateKey,
  ensureDaily,
  getChapterProgress,
  getLevelEntry,
  getLocalBests,
  getTotalStars,
  isLevelUnlocked,
  nextPlayableLevel,
  recordDailyResult,
  recordResult,
} from './storage/progress.js'
import {
  BOARD,
  dailyScore,
  getMyRank,
  getRankList,
  isLeaderboardAvailable,
  speedScore,
  submitScore,
} from './platform/leaderboard.js'

function esc(value) {
  return String(value).replace(/[&<>"]/g, (c) => {
    if (c === '&') return '&amp;'
    if (c === '<') return '&lt;'
    if (c === '>') return '&gt;'
    return '&quot;'
  })
}

function starsMarkup(stars, total) {
  const max = total || 3
  let html = ''
  for (let i = 0; i < max; i++) {
    html += `<span class="${i < stars ? 'on' : 'off'}">${i < stars ? '★' : '☆'}</span>`
  }
  return html
}

function starsText(stars) {
  let out = ''
  for (let i = 0; i < 3; i++) out += i < stars ? '★' : '☆'
  return out
}

function levelNumber(level) {
  const index = LEVELS.indexOf(level)
  return index >= 0 ? index + 1 : 0
}

class App {
  constructor(root) {
    this.root = root
    this.screenEl = root.querySelector('#screen')
    this.overlayEl = root.querySelector('#overlay')
    this.toastEl = root.querySelector('#toast')
    this.save = null
    this.session = null
    this.renderer = null
    this.level = null
    this.mode = 'level'
    this.view = 'home'
    this.chapter = 1
    this.timer = null
    this.timerEl = null
    this.winHandled = false
    this.autoPaused = false
    this.lastTapUid = null
    this.lastTapAt = 0
    this.leaderboardOk = false
    this.leaderboardState = null
    this.drag = null
    this.longPressTimer = null
    this.dragHandlers = null

    this.root.addEventListener('click', (ev) => {
      const target = ev.target.closest ? ev.target.closest('[data-action]') : null
      if (!target) return
      this.onAction(target.getAttribute('data-action'), target.getAttribute('data-id'), target, ev)
    })

    this.overlayEl.addEventListener('click', (ev) => {
      if (ev.target === this.overlayEl && !this.sheetLocked) this.closeSheet()
    })

    document.addEventListener('visibilitychange', () => {
      if (!this.session) return
      if (document.hidden) {
        if (!this.session.paused && !this.session.won) {
          pauseSession(this.session)
          this.autoPaused = true
          this.stopTimer()
        }
      } else if (this.autoPaused && this.view === 'game') {
        this.autoPaused = false
        this.showPause(true)
      }
    })

    window.addEventListener('pagehide', () => {
      if (this.save) flushSave()
    })
  }

  async start() {
    await applyWindowInfo()
    const result = await loadSave()
    this.save = result.save
    if (result.readFailed) {
      this.toast('存档读取失败，本次进度可能无法保存')
    }
    this.applySettings()
    this.showHome()
    this.leaderboardOk = await isLeaderboardAvailable()
    if (this.view === 'home') this.showHome()
    if (!this.save.seenIntro) {
      this.showIntro()
    }
  }

  applySettings() {
    const settings = this.save.settings
    setSoundEnabled(settings.sound)
    setHapticsEnabled(settings.haptics)
  }

  /* ---------------- navigation ---------------- */

  setScreen(html, view, className) {
    if (view !== 'game') this.destroyGame()
    this.view = view
    this.screenEl.className = className || 'screen'
    this.screenEl.innerHTML = html
    const body = this.screenEl.querySelector('.page-body')
    if (body) body.classList.add('fade-in')
  }

  destroyGame() {
    this.stopTimer()
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer)
      this.longPressTimer = null
    }
    if (this.renderer) {
      this.renderer.destroy()
      this.renderer = null
    }
    if (this.session) {
      pauseSession(this.session)
    }
    this.session = null
    this.level = null
    setKeepScreenOn(false)
  }

  showHome() {
    const save = this.save
    const stars = getTotalStars(save)
    const cleared = Object.keys(save.progress || {}).filter(
      (key) => save.progress[key].stars > 0,
    ).length
    const target = nextPlayableLevel(save)
    const targetIndex = target ? LEVELS.indexOf(target) + 1 : 1
    const bests = getLocalBests(save)
    const fastest = bests.length ? formatTime(bests[0].bestMs) : '—'
    const daily = ensureDaily(save)
    const dailyDone = daily.bestMs != null
    const leaderboardButton = this.leaderboardOk
      ? '<button class="btn" data-action="leaderboard">排行</button>'
      : ''

    this.setScreen(
      `<div class="home-top fade-in">
        <div class="brand">七巧<em>板</em></div>
        <div class="brand-sub">Tangram · 硬核拼图</div>
        <div class="home-stats">
          <div class="home-stat-row"><span>已通关</span><b>${cleared} / ${LEVELS.length}</b></div>
          <div class="home-stat-row"><span>累计星数</span><b>${stars} / ${LEVELS.length * 3}</b></div>
          <div class="home-stat-row"><span>最快单关</span><b>${fastest}</b></div>
          <div class="home-stat-row"><span>每日挑战</span><b>${dailyDone ? `已完赛 ${formatTime(daily.bestMs)}` : '待挑战'}</b></div>
        </div>
      </div>
      <div class="home-actions fade-in">
        <button class="btn primary big" data-action="continue">
          <span>${cleared === 0 ? '开始挑战' : cleared >= LEVELS.length ? '再战一局' : '继续挑战'}</span>
          <small>第 ${targetIndex} 关 · ${target ? esc(target.title) : ''}</small>
        </button>
        <div class="btn-row">
          <button class="btn" data-action="levels">选关</button>
          <button class="btn" data-action="daily">每日挑战</button>
        </div>
        <div class="btn-row">
          <button class="btn" data-action="stats">统计</button>
          <button class="btn" data-action="achievements">成就</button>
          ${leaderboardButton}
        </div>
        <div class="btn-row">
          <button class="btn ghost" data-action="settings">设置</button>
        </div>
        <div class="home-foot">完全免费 · 无广告 · 无内购</div>
      </div>`,
      'home',
      'screen home pad',
    )
  }

  showLevels(chapter) {
    const save = this.save
    const active = chapter || this.chapter || 1
    this.chapter = active
    const totalStars = getTotalStars(save)
    let tabs = ''
    for (let c = 1; c <= MAX_CHAPTER; c++) {
      const unlocked = c <= (save.unlockedChapters || 1)
      tabs += `<button class="chapter-tab ${c === active ? 'active' : ''}" data-action="chapter" data-id="${c}" ${
        unlocked ? '' : 'disabled'
      }>${c}</button>`
    }

    const levels = LEVELS.filter((level) => level.chapter === active)
    const progress = getChapterProgress(save, active)
    let cards = ''
    for (const level of levels) {
      const entry = getLevelEntry(save, level.id)
      const unlocked = isLevelUnlocked(save, level)
      const stars = entry ? entry.stars : 0
      const number = LEVELS.indexOf(level) + 1
      cards += `<button class="level-card ${unlocked ? '' : 'locked'} ${stars > 0 ? 'cleared' : ''}"
          data-action="play-level" data-id="${esc(level.id)}">
          <span class="level-num">${number}</span>
          <span class="level-name">${esc(level.title)}</span>
          <span class="level-stars">${
            unlocked ? starsMarkup(stars) : '<span class="off">锁定</span>'
          }</span>
        </button>`
    }

    const unlockNotice =
      active < MAX_CHAPTER && (save.unlockedChapters || 1) <= active
        ? `<div class="notice" style="margin-top:16px">累计 ${this.chapterRequirement(active + 1)} 星解锁第 ${
            active + 1
          } 章。当前 ${totalStars} 星。</div>`
        : ''

    this.setScreen(
      `<header class="page-head">
          <button class="icon-btn" data-action="home">←</button>
          <div class="page-title">选关</div>
          <div class="game-timer">★ ${totalStars}</div>
        </header>
        <div class="chapter-tabs">${tabs}</div>
        <div class="page-body scroll fade-in">
          <div class="chapter-meta">
            <b>第 ${active} 章 · ${CHAPTER_TITLES[active] || ''}</b>
            <span>${progress.cleared}/${progress.total} 关 · ★ ${progress.stars}/${progress.maxStars}</span>
          </div>
          <div class="level-grid">${cards}</div>
          ${unlockNotice}
        </div>`,
      'levels',
      'screen',
    )
  }

  chapterRequirement(chapter) {
    const table = [0, 0, 15, 35, 60]
    return table[chapter] || 0
  }

  /* ---------------- game ---------------- */

  startLevel(levelId, mode) {
    const level = getLevel(levelId)
    if (!level) {
      this.toast('关卡不存在')
      return
    }
    if (mode !== 'daily' && !isLevelUnlocked(this.save, level)) {
      this.toast('先获得足够的星星解锁本章')
      return
    }
    this.destroyGame()
    this.mode = mode === 'daily' ? 'daily' : 'level'
    this.level = level
    this.winHandled = false
    this.lastTapUid = null
    this.session = createSession(level, {
      snap: this.save.settings.snap,
      grid: this.save.settings.grid,
      hardcore: this.save.settings.hardcore,
    })

    const number = LEVELS.indexOf(level) + 1
    const subtitle =
      this.mode === 'daily'
        ? `每日挑战 · ${dateKey()}`
        : `第 ${level.chapter} 章 · ${level.difficulty > 2 ? '困难' : level.difficulty > 1 ? '进阶' : '入门'}`

    this.setScreen(
      `<header class="game-hud">
        <button class="icon-btn" data-action="game-exit">←</button>
        <div class="game-heading">
          <div class="game-level">${this.mode === 'daily' ? '每日挑战' : `第 ${number} 关`} · ${esc(level.title)}</div>
          <div class="game-sub">${subtitle}</div>
        </div>
        <div class="game-timer" id="game-timer">0:00</div>
        <button class="icon-btn" data-action="game-pause">❚❚</button>
      </header>
      <div class="canvas-wrap"><canvas id="game-canvas"></canvas></div>
      <footer class="game-tools">
        <button class="tool" data-action="game-undo"><span class="tool-icon">↶</span><span class="tool-label">撤销</span></button>
        <button class="tool" data-action="game-redo"><span class="tool-icon">↷</span><span class="tool-label">重做</span></button>
        <button class="tool accent" data-action="game-rotate"><span class="tool-icon">⟳</span><span class="tool-label">旋转</span></button>
        <button class="tool" data-action="game-flip"><span class="tool-icon">⇄</span><span class="tool-label">翻转</span></button>
        <button class="tool" data-action="game-reset"><span class="tool-icon">↺</span><span class="tool-label">重来</span></button>
      </footer>`,
      'game',
      'screen game',
    )

    this.view = 'game'
    this.timerEl = this.screenEl.querySelector('#game-timer')
    const canvas = this.screenEl.querySelector('#game-canvas')
    this.renderer = new GameRenderer(canvas, this.session)
    this.bindCanvas(canvas)
    this.startTimer()
    this.updateToolState()
    setKeepScreenOn(true)
    ensureAudio()
  }

  updateToolState() {
    if (!this.screenEl) return
    const selected = getSelected(this.session)
    const rotate = this.screenEl.querySelector('[data-action="game-rotate"]')
    const flip = this.screenEl.querySelector('[data-action="game-flip"]')
    const canRotate = !!selected && selected.zone === 'board'
    const canFlip = canRotate && selected.type === 'parallelogram'
    if (rotate) rotate.disabled = !canRotate
    if (flip) flip.disabled = !canFlip
    const undoBtn = this.screenEl.querySelector('[data-action="game-undo"]')
    const redoBtn = this.screenEl.querySelector('[data-action="game-redo"]')
    if (undoBtn) undoBtn.disabled = this.session.history.length === 0
    if (redoBtn) redoBtn.disabled = this.session.redo.length === 0
  }

  startTimer() {
    this.stopTimer()
    this.timer = setInterval(() => this.updateTimerDisplay(), 250)
    this.updateTimerDisplay()
  }

  stopTimer() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  updateTimerDisplay() {
    if (!this.timerEl || !this.session) return
    this.timerEl.textContent = formatTime(getElapsed(this.session))
  }

  bindCanvas(canvas) {
    const renderer = this.renderer
    const session = this.session

    const point = (ev) => {
      const rect = canvas.getBoundingClientRect()
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top }
    }

    const clearLongPress = () => {
      if (this.longPressTimer) {
        clearTimeout(this.longPressTimer)
        this.longPressTimer = null
      }
    }

    const onDown = (ev) => {
      if (this.winHandled) return
      clearLongPress()
      ev.preventDefault()
      ensureAudio()
      const p = point(ev)
      const piece = renderer.hitTest(p.x, p.y)
      if (!piece) {
        deselectPiece(session)
        this.drag = null
        renderer.requestRender()
        this.updateToolState()
        return
      }

      selectPiece(session, piece.uid)
      const world = renderer.screenToWorld(p)
      this.drag = {
        mode: 'piece',
        uid: piece.uid,
        fromTray: piece.zone === 'tray',
        moved: false,
        startX: p.x,
        startY: p.y,
        offsetX: piece.x - world.x,
        offsetY: piece.y - world.y,
        historyPushed: false,
      }
      canvas.setPointerCapture(ev.pointerId)
      renderer.requestRender()
      this.updateToolState()

      // 平行四边形长按翻转；一旦开始拖拽就取消，避免与移动手势冲突。
      if (piece.type === 'parallelogram') {
        this.longPressTimer = setTimeout(() => {
          this.longPressTimer = null
          const current = this.drag
          if (!current || current.uid !== piece.uid || current.moved || current.longPressed) return
          if (flipPiece(session, piece.uid)) {
            current.longPressed = true
            playClick()
            vibrate('medium')
            renderer.requestRender()
            this.updateToolState()
            this.afterMove()
          }
        }, 500)
      }
    }

    const onMove = (ev) => {
      const drag = this.drag
      if (!drag) return
      ev.preventDefault()
      const p = point(ev)
      if (!drag.moved && Math.hypot(p.x - drag.startX, p.y - drag.startY) > 6) {
        drag.moved = true
        clearLongPress()
      }
      if (!drag.moved) return
      const piece = getPiece(session, drag.uid)
      if (!piece) return

      const world = renderer.screenToWorld(p)
      if (piece.zone === 'tray') {
        if (p.y < renderer.boardRect.h - 6) {
          pushHistory(session)
          drag.historyPushed = true
          piece.zone = 'board'
          piece.trayIndex = -1
          piece.x = world.x
          piece.y = world.y
          drag.fromTray = false
          drag.offsetX = 0
          drag.offsetY = 0
          vibrate('light')
        } else {
          return
        }
      } else {
        if (!drag.historyPushed) {
          pushHistory(session)
          drag.historyPushed = true
        }
        piece.x = world.x + drag.offsetX
        piece.y = world.y + drag.offsetY
      }
      renderer.requestRender()
    }

    const onUp = (ev) => {
      const drag = this.drag
      this.drag = null
      clearLongPress()
      if (!drag) return
      ev.preventDefault()
      const piece = getPiece(session, drag.uid)
      if (!piece || drag.longPressed) return

      if (piece.zone === 'tray') {
        if (!drag.moved) {
          this.placeFromTray(piece)
        }
        this.updateToolState()
        return
      }

      if (drag.moved) {
        session.moves += 1
        const snapped = applyPieceSnap(session, piece.uid)
        if (snapped) {
          playSnap()
          vibrate('light')
        }
      } else {
        const nowAt = Date.now()
        if (this.lastTapUid === piece.uid && nowAt - this.lastTapAt < 320) {
          pushHistory(session)
          piece.rotation = snapRotation(piece.rotation + Math.PI / 4, {
            stepDeg: 45,
            magnetDeg: 8,
          })
          session.moves += 1
          playRotate()
          vibrate('light')
          this.lastTapUid = null
          this.lastTapAt = 0
        } else {
          this.lastTapUid = piece.uid
          this.lastTapAt = nowAt
        }
      }

      this.afterMove()
    }

    const onCancel = () => {
      clearLongPress()
      this.drag = null
    }

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onCancel)
    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault())

    this.dragHandlers = { canvas, onDown, onMove, onUp, onCancel }
  }

  placeFromTray(piece) {
    const b = this.session.level.bounds
    const cx = b.minX + b.width / 2
    const cy = b.minY + b.height / 2
    const index = piece.trayIndex
    pushHistory(this.session)
    piece.zone = 'board'
    piece.trayIndex = -1
    piece.x = cx + ((index % 3) - 1) * 0.6
    piece.y = cy + (Math.floor(index / 3) - 0.5) * 0.6
    this.session.moves += 1
    playClick()
    vibrate('light')
    if (this.renderer) this.renderer.requestRender()
    this.updateToolState()
    this.afterMove()
  }

  afterMove() {
    if (!this.session) return
    this.updateToolState()
    const result = checkWin(this.session)
    if (DEV) {
      document.body.dataset.tangramDebug = JSON.stringify({
        reason: result.reason,
        won: this.session.won,
        moves: this.session.moves,
        pieces: this.session.pieces.map((p) => ({
          uid: p.uid,
          zone: p.zone,
          x: Number(p.x.toFixed(3)),
          y: Number(p.y.toFixed(3)),
          r: Number(((p.rotation * 180) / Math.PI).toFixed(1)),
        })),
      })
    }
    if (result.win) {
      this.handleWin()
    } else if (result.reason === 'overlap') {
      playError()
    }
    if (this.renderer) this.renderer.requestRender()
  }

  handleWin() {
    if (this.winHandled) return
    this.winHandled = true
    const session = this.session
    const result = getResult(session)
    if (!result) return

    const previous = getLevelEntry(this.save, result.levelId)
    const newBest = !previous || previous.bestMs == null || result.elapsedMs < previous.bestMs

    if (this.mode === 'daily') {
      recordDailyResult(this.save, result)
    } else {
      recordResult(this.save, result, this.level)
    }
    scheduleSave(this.save)
    playWin()
    vibrate('heavy')
    this.stopTimer()
    this.updateTimerDisplay()
    this.submitScores()
    const delay = this.save.settings.reducedMotion ? 200 : 760
    setTimeout(() => this.showResult(result, newBest), delay)
  }

  showResult(result, newBest) {
    const level = this.level
    const daily = this.save.daily
    const next = level ? getNextLevel(level.id) : null
    const dailyDone = this.mode === 'daily'
    const streak = this.save.stats.streak || { count: 0 }
    const newBestBadge = newBest ? '<div class="result-new">新的最佳成绩</div>' : ''

    const meta = [
      `${result.moves} 次移动`,
      dailyDone && streak.count > 0 ? `连续 ${streak.count} 天` : '',
    ]
      .filter(Boolean)
      .join(' · ')

    const foot = dailyDone
      ? `<div class="btn-row" style="margin-top:0">
           <button class="btn" data-action="daily">再来一次</button>
           <button class="btn primary" data-action="home">返回首页</button>
         </div>`
      : `<button class="btn primary" data-action="${next ? 'next-level' : 'levels'}" ${
          next ? `data-id="${esc(next.id)}"` : ''
        }>${next ? '下一关' : '返回选关'}</button>
         <div class="btn-row">
           <button class="btn" data-action="replay">重玩本关</button>
           <button class="btn ghost" data-action="levels">选关</button>
         </div>`

    this.showSheet({
      title: dailyDone ? '每日挑战完成' : '关卡完成',
      locked: true,
      body: `<div class="result">
        <div class="result-kicker">${dailyDone ? 'Daily Clear' : 'Level Clear'}</div>
        <div class="result-title">${esc(level ? level.title : '完成')}</div>
        <div class="result-stars">${starsMarkup(result.stars)}</div>
        <div class="result-time">${formatTime(result.elapsedMs)}</div>
        <div class="result-meta">${meta}</div>
        ${newBestBadge}
        ${
          dailyDone
            ? `<div class="result-meta" style="margin-top:14px">今日最佳 ${formatTime(
                daily.bestMs,
              )} · 已挑战 ${daily.attempts} 次</div>`
            : ''
        }
      </div>`,
      foot,
    })
  }

  showPause(auto) {
    if (!this.session || this.session.won) return
    pauseSession(this.session)
    this.stopTimer()
    this.updateTimerDisplay()
    this.showSheet({
      title: '已暂停',
      locked: true,
      body: `<div class="notice">${
        auto ? '页面切到后台，计时已暂停。' : '计时已暂停，慢慢想。'
      }</div>
        <div class="setting-row"><span class="setting-label">当前用时</span><b>${formatTime(
          getElapsed(this.session),
        )}</b></div>`,
      foot: `<button class="btn primary" data-action="resume">继续</button>
        <div class="btn-row">
          <button class="btn" data-action="replay">重玩本关</button>
          <button class="btn ghost" data-action="game-exit">退出关卡</button>
        </div>`,
    })
  }

  /* ---------------- tools ---------------- */

  rotateSelected(delta) {
    const piece = getSelected(this.session)
    if (!piece || piece.zone !== 'board') return
    rotatePiece(this.session, piece.uid, delta, { snap: true })
    playRotate()
    vibrate('light')
    if (this.renderer) this.renderer.requestRender()
    this.afterMove()
  }

  flipSelected() {
    const piece = getSelected(this.session)
    if (!piece || piece.zone !== 'board') return
    if (flipPiece(this.session, piece.uid)) {
      playClick()
      vibrate('light')
      if (this.renderer) this.renderer.requestRender()
      this.afterMove()
    }
  }

  /* ---------------- scores ---------------- */

  async submitScores() {
    if (!this.leaderboardOk) return
    try {
      await submitScore(BOARD.stars, getTotalStars(this.save))
      const speed = speedScore(this.save.progress, LEVELS)
      if (speed != null) await submitScore(BOARD.speed, speed)
      if (this.save.daily.bestMs != null) {
        const score = dailyScore(this.save.daily)
        if (score != null) await submitScore(BOARD.daily, score)
      }
    } catch (err) {
      // 排行榜失败不影响游戏。
    }
  }

  /* ---------------- sheets ---------------- */

  showSheet(options) {
    const title = options.title || ''
    const body = options.body || ''
    const foot = options.foot || ''
    this.sheetLocked = !!options.locked
    this.overlayEl.innerHTML = `<div class="sheet fade-in" role="dialog" aria-label="${esc(title)}">
      <div class="sheet-head">
        <div class="sheet-title">${title}</div>
        ${
          options.locked
            ? ''
            : '<button class="sheet-close" data-action="close-sheet">×</button>'
        }
      </div>
      <div class="sheet-body">${body}</div>
      ${foot ? `<div class="sheet-foot">${foot}</div>` : ''}
    </div>`
    this.overlayEl.classList.add('show')
    if (options.onMount) options.onMount(this.overlayEl)
  }

  closeSheet() {
    this.overlayEl.classList.remove('show')
    this.overlayEl.innerHTML = ''
    this.sheetLocked = false
  }

  showIntro() {
    this.showSheet({
      title: '玩法',
      locked: true,
      body: `<div class="notice">用 7 块拼块填满剪影：不留空隙，也不重叠。</div>
        <div class="setting-row"><span class="setting-label">拼板规格</span><span class="setting-desc" style="text-align:right">2 大三角 · 1 中三角 · 2 小三角 · 1 正方形 · 1 平行四边形</span></div>
        <div class="setting-row"><span class="setting-label">移动</span><span class="setting-desc" style="text-align:right">拖拽拼块，或点一下托盘里的拼块</span></div>
        <div class="setting-row"><span class="setting-label">旋转</span><span class="setting-desc" style="text-align:right">选中后点「旋转」，或双击拼块</span></div>
        <div class="setting-row"><span class="setting-label">翻转</span><span class="setting-desc" style="text-align:right">平行四边形可长按翻转，或点「翻转」</span></div>
        <div class="setting-row"><span class="setting-label">星级</span><span class="setting-desc" style="text-align:right">在目标时间内完成 = 三星</span></div>`,
      foot: '<button class="btn primary" data-action="intro-done">开始</button>',
    })
  }

  showSettings() {
    const s = this.save.settings
    const row = (id, label, desc, value) => `<div class="setting-row">
      <div><div class="setting-label">${label}</div><div class="setting-desc">${desc}</div></div>
      <button class="switch ${value ? 'on' : ''}" data-action="toggle" data-id="${id}" aria-label="${label}"></button>
    </div>`

    this.showSheet({
      title: '设置',
      body: `${row('sound', '音效', '合成音，不加载音频文件', s.sound)}
        ${row('haptics', '触感', '拼合与旋转时轻微振动', s.haptics)}
        ${row('snap', '吸附', '靠近目标位置自动对齐', s.snap)}
        ${row('grid', '网格', '显示 0.25 单位辅助网格', s.grid)}
        ${row('reducedMotion', '减少动效', '关闭通关脉冲动画', s.reducedMotion)}
        ${row('hardcore', '硬核模式', '关闭吸附，仅靠手感', s.hardcore)}
        <div class="setting-row" style="margin-top:10px">
          <div><div class="setting-label">清空进度</div><div class="setting-desc">删除全部星级、统计与每日记录</div></div>
          <button class="btn danger" style="width:auto;min-height:36px;padding:0 14px;font-size:12px" data-action="reset-progress">清空</button>
        </div>
        <div class="home-foot" style="margin-top:14px">七巧板拼图 v0.1 · 小红书小工具</div>`,
    })
  }

  showStats() {
    const save = this.save
    const total = getTotalStars(save)
    const bests = getLocalBests(save)
    const totalMs = save.stats.totalMs || 0
    const streak = save.stats.streak || { count: 0 }
    let chapterBars = ''
    for (let c = 1; c <= MAX_CHAPTER; c++) {
      const p = getChapterProgress(save, c)
      const pct = p.maxStars ? Math.round((p.stars / p.maxStars) * 100) : 0
      chapterBars += `<div class="chapter-bar">
        <span class="name">${CHAPTER_TITLES[c]}</span>
        <span class="track"><span class="fill" style="width:${pct}%"></span></span>
        <span class="value">${p.stars}/${p.maxStars}</span>
      </div>`
    }
    let bestRows = ''
    bests.slice(0, 8).forEach((row, i) => {
      bestRows += `<div class="best-row">
        <span class="rank">${i + 1}</span>
        <span class="title">${esc(row.level.title)}</span>
        <span class="time">${formatTime(row.bestMs)}</span>
      </div>`
    })

    this.showSheet({
      title: '统计',
      body: `<div class="stat-grid">
          <div class="stat-cell"><b>${total}</b><span>累计星数</span></div>
          <div class="stat-cell"><b>${save.stats.clears || 0}</b><span>通关次数</span></div>
          <div class="stat-cell"><b>${formatTime(totalMs)}</b><span>累计用时</span></div>
          <div class="stat-cell"><b>${streak.count || 0} 天</b><span>连续每日挑战</span></div>
        </div>
        <div class="section-label">章节进度</div>
        ${chapterBars}
        <div class="section-label">最快通关</div>
        <div class="best-list">${bestRows || '<div class="empty-state">还没有通关记录</div>'}</div>`,
    })
  }

  showAchievements() {
    const list = evaluateAchievements(this.save)
    let rows = ''
    for (const item of list) {
      rows += `<div class="achievement ${item.unlocked ? 'unlocked' : ''}">
        <div class="badge">${item.badge}</div>
        <div class="info">
          <div class="name">${item.name}</div>
          <div class="desc">${item.desc}</div>
        </div>
        <div class="desc" style="margin:0;color:${item.unlocked ? 'var(--accent)' : 'var(--text-faint)'}">${
          item.unlocked ? '已达成' : '未达成'
        }</div>
      </div>`
    }
    this.showSheet({
      title: `成就 · ${countUnlocked(this.save)}/${list.length}`,
      body: rows,
    })
  }

  async showLeaderboard() {
    if (!this.leaderboardOk) {
      this.showLocalLeaderboard()
      return
    }
    this.leaderboardState = { board: 1, period: 'all', loading: true, data: null, my: null }
    this.showSheet({
      title: '排行榜',
      body: '<div class="lb-content"></div>',
    })
    this.renderLeaderboard()
    await this.loadLeaderboard()
  }

  showLocalLeaderboard() {
    const bests = getLocalBests(this.save)
    let rows = ''
    bests.slice(0, 10).forEach((row, i) => {
      rows += `<div class="rank-row ${i < 3 ? 'top' : ''}">
        <span class="pos">${i + 1}</span>
        <span class="who">${esc(row.level.title)} · ${starsText(row.stars)}</span>
        <span class="score">${formatTime(row.bestMs)}</span>
      </div>`
    })
    this.showSheet({
      title: '本地记录',
      body: `<div class="notice">排行榜为平台内测能力，当前客户端暂不可用。下面是本机的最快通关记录。</div>
        ${rows || '<div class="empty-state">还没有通关记录</div>'}`,
    })
  }

  leaderboardBodyHtml() {
    const state = this.leaderboardState
    const boards = [
      { id: 1, label: '星数' },
      { id: 2, label: '速度' },
      { id: 3, label: '每日' },
    ]
    const periods = [
      { id: 'all', label: '总榜' },
      { id: 'month', label: '月榜' },
      { id: 'week', label: '周榜' },
      { id: 'day', label: '日榜' },
    ]
    let boardTabs = ''
    for (const b of boards) {
      boardTabs += `<button class="${state.board === b.id ? 'active' : ''}" data-action="lb-board" data-id="${
        b.id
      }">${b.label}</button>`
    }
    let periodTabs = ''
    for (const p of periods) {
      periodTabs += `<button class="${state.period === p.id ? 'active' : ''}" data-action="lb-period" data-id="${
        p.id
      }">${p.label}</button>`
    }

    let content = ''
    if (state.board === 2) {
      const speed = speedScore(this.save.progress, LEVELS)
      if (speed == null) {
        content = '<div class="empty-state">完成全部关卡后解锁速度榜。<br>成绩 = 1000000 − 全部关卡最佳用时（秒）。</div>'
      }
    }
    if (!content) {
      if (state.loading) {
        content = '<div class="empty-state">正在读取榜单…</div>'
      } else if (!state.data) {
        content = '<div class="empty-state">榜单暂不可用，稍后再试。</div>'
      } else if (state.data.length === 0) {
        content = '<div class="empty-state">这一期还没有人上榜。</div>'
      } else {
        let rows = ''
        state.data.forEach((row, i) => {
          rows += `<div class="rank-row ${i < 3 ? 'top' : ''}">
            <span class="pos">${row.rank || i + 1}</span>
            <span class="who">${row.nickname ? esc(row.nickname) : '匿名玩家'}</span>
            <span class="score">${this.formatLeaderboardScore(row.score)}</span>
          </div>`
        })
        content = rows
        const my = state.my
        if (my && my.ok) {
          let mineText = '本期暂无成绩'
          if (my.status === 'EXACT') mineText = `第 ${my.rank} 名`
          else if (my.status === 'OVER_LIMIT') mineText = '500+'
          else if (my.status === 'NO_SCORE') mineText = '本期暂无成绩'
          else if (my.status === 'NOT_PARTICIPATING') mineText = '尚未参与'
          content += `<div class="notice" style="margin:14px 0 0">我的排名：${mineText}</div>`
        }
      }
    }

    return `<div class="seg">${boardTabs}</div>
      <div class="seg">${periodTabs}</div>
      <div class="lb-list">${content}</div>`
  }

  formatLeaderboardScore(score) {
    if (this.leaderboardState.board === 1) return `${score} ★`
    const seconds = Math.max(0, 1000000 - score)
    return formatTime(seconds * 1000)
  }

  renderLeaderboard() {
    const el = this.overlayEl.querySelector('.lb-content')
    if (!el) return
    el.innerHTML = this.leaderboardBodyHtml()
  }

  async loadLeaderboard() {
    const state = this.leaderboardState
    if (!state) return
    state.loading = true
    state.data = null
    state.my = null
    this.renderLeaderboard()
    if (state.board === 2 && speedScore(this.save.progress, LEVELS) == null) {
      state.loading = false
      this.renderLeaderboard()
      return
    }
    const board = state.board
    const period = state.period
    const [list, mine] = await Promise.all([
      getRankList(board, period),
      getMyRank(board, period),
    ])
    if (!this.leaderboardState || this.leaderboardState.board !== board || this.leaderboardState.period !== period) {
      return
    }
    state.loading = false
    state.data = list.ok ? list.data : null
    state.my = mine
    if (!list.ok && list.code === 1005) {
      this.leaderboardOk = false
      this.closeSheet()
      this.toast('排行榜未授权，已切换为本地记录')
      this.showLocalLeaderboard()
      return
    }
    this.renderLeaderboard()
  }

  /* ---------------- actions ---------------- */

  onAction(action, id, target, ev) {
    if (action === 'close-sheet') {
      this.closeSheet()
      return
    }
    if (action === 'home') {
      this.closeSheet()
      this.showHome()
      return
    }
    if (action === 'levels') {
      this.closeSheet()
      this.showLevels(this.chapter)
      return
    }
    if (action === 'continue') {
      const level = nextPlayableLevel(this.save)
      if (level) this.startLevel(level.id, 'level')
      return
    }
    if (action === 'chapter') {
      this.showLevels(Number(id))
      return
    }
    if (action === 'play-level') {
      this.startLevel(id, 'level')
      return
    }
    if (action === 'daily') {
      this.closeSheet()
      const daily = ensureDaily(this.save)
      const level = getLevel(daily.levelId) || getDailyLevel(dateKey())
      if (level) this.startLevel(level.id, 'daily')
      return
    }
    if (action === 'settings') {
      this.showSettings()
      return
    }
    if (action === 'stats') {
      this.showStats()
      return
    }
    if (action === 'achievements') {
      this.showAchievements()
      return
    }
    if (action === 'leaderboard') {
      this.showLeaderboard()
      return
    }
    if (action === 'toggle') {
      const s = this.save.settings
      s[id] = !s[id]
      this.applySettings()
      scheduleSave(this.save)
      target.classList.toggle('on', !!s[id])
      if (id === 'sound' && s[id]) playClick()
      return
    }
    if (action === 'reset-progress') {
      this.showSheet({
        title: '清空进度',
        locked: true,
        body: '<div class="notice">将删除全部星级、统计、每日记录与本地成绩，无法恢复。</div>',
        foot: `<div class="btn-row" style="margin-top:0">
          <button class="btn" data-action="close-sheet">取消</button>
          <button class="btn danger" data-action="reset-progress-confirm">确认清空</button>
        </div>`,
      })
      return
    }
    if (action === 'reset-progress-confirm') {
      this.save.progress = {}
      this.save.stats = {
        totalMs: 0,
        clears: 0,
        threeStars: 0,
        streak: { lastDate: '', count: 0 },
        streakBest: 0,
      }
      this.save.daily = { date: '', levelId: '', bestMs: null, attempts: 0, stars: 0 }
      this.save.unlockedChapters = 1
      writeSave(this.save)
      this.closeSheet()
      this.showHome()
      this.toast('进度已清空')
      return
    }
    if (action === 'intro-done') {
      this.save.seenIntro = true
      scheduleSave(this.save)
      this.closeSheet()
      return
    }

    if (action === 'game-exit') {
      this.closeSheet()
      this.showLevels(this.level ? this.level.chapter : this.chapter)
      return
    }
    if (action === 'game-pause') {
      this.showPause(false)
      return
    }
    if (action === 'resume') {
      this.closeSheet()
      resumeSession(this.session)
      this.startTimer()
      return
    }
    if (action === 'replay') {
      this.closeSheet()
      if (this.level) this.startLevel(this.level.id, this.mode)
      return
    }
    if (action === 'next-level') {
      this.closeSheet()
      this.startLevel(id, 'level')
      return
    }
    if (action === 'game-undo') {
      if (undo(this.session)) {
        playClick()
        if (this.renderer) this.renderer.requestRender()
        this.updateToolState()
      }
      return
    }
    if (action === 'game-redo') {
      if (redo(this.session)) {
        playClick()
        if (this.renderer) this.renderer.requestRender()
        this.updateToolState()
      }
      return
    }
    if (action === 'game-rotate') {
      this.rotateSelected(Math.PI / 4)
      return
    }
    if (action === 'game-flip') {
      this.flipSelected()
      return
    }
    if (action === 'game-reset') {
      this.showSheet({
        title: '重来',
        locked: true,
        body: '<div class="notice">重置本关的所有拼块与计时，移动次数也会清零。</div>',
        foot: `<div class="btn-row" style="margin-top:0">
          <button class="btn" data-action="close-sheet">取消</button>
          <button class="btn danger" data-action="reset-confirm">重来</button>
        </div>`,
      })
      return
    }
    if (action === 'reset-confirm') {
      this.closeSheet()
      resetSession(this.session)
      this.winHandled = false
      this.lastTapUid = null
      this.startTimer()
      this.updateToolState()
      if (this.renderer) this.renderer.requestRender()
      return
    }

    if (action === 'lb-board') {
      this.leaderboardState.board = Number(id)
      this.loadLeaderboard()
      return
    }
    if (action === 'lb-period') {
      this.leaderboardState.period = id
      this.loadLeaderboard()
      return
    }
  }

  /* ---------------- misc ---------------- */

  toast(message) {
    if (!this.toastEl) return
    this.toastEl.textContent = message
    this.toastEl.classList.add('show')
    if (this.toastTimer) clearTimeout(this.toastTimer)
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show')
    }, 1900)
  }
}

const app = new App(document.getElementById('app'))
app.start()

if (import.meta.env && import.meta.env.DEV) {
  window.__tangram = app
}

export default app
