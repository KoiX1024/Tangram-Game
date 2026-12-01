import './styles/main.css'
import { LEVELS, MAX_CHAPTER, getLevel, getNextLevel } from './data/catalog.js'
import { evaluateAchievements, countUnlocked } from './data/achievements.js'
import { getLocale, initLocale, levelTitle, localeList, setLocale, t } from './i18n/index.js'
import { localePath } from './i18n/meta.js'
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
import { loadSave, scheduleSave, writeSave, flushSave } from './platform/storage.js'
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
  getChapterProgress,
  getLevelEntry,
  getLocalBests,
  getTotalStars,
  isChapterUnlocked,
  isLevelUnlocked,
  nextPlayableLevel,
  recordResult,
} from './storage/progress.js'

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
    this.view = 'home'
    this.chapter = 1
    this.timer = null
    this.timerEl = null
    this.winHandled = false
    this.autoPaused = false
    this.lastTapUid = null
    this.lastTapAt = 0
    this.drag = null
    this.longPressTimer = null
    this.dragHandlers = null

    this.root.addEventListener('click', (ev) => {
      const target = ev.target.closest ? ev.target.closest('[data-action]') : null
      if (!target) return
      this.onAction(target.getAttribute('data-action'), target.getAttribute('data-id'), target, ev)
    })

    this.root.addEventListener('change', (ev) => {
      const target = ev.target
      if (target.getAttribute && target.getAttribute('data-action') === 'set-locale') {
        this.changeLocale(target.value)
      }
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
    await initLocale()
    const result = await loadSave()
    this.save = result.save
    if (result.readFailed) {
      this.toast(t('toast.readFailed'))
    }
    this.applySettings()
    this.showHome()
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

    this.setScreen(
      `<div class="home-top fade-in">
        <div class="home-bar">${this.languagePicker()}</div>
        <div class="brand">${t('brand.logo')}</div>
        <div class="brand-sub">${t('home.tagline')}</div>
        <div class="home-stats">
          <div class="home-stat-row"><span>${t('home.cleared')}</span><b>${cleared} / ${LEVELS.length}</b></div>
          <div class="home-stat-row"><span>${t('home.stars')}</span><b>${stars} / ${LEVELS.length * 3}</b></div>
          <div class="home-stat-row"><span>${t('home.fastest')}</span><b>${fastest}</b></div>
        </div>
      </div>
      <div class="home-actions fade-in">
        <button class="btn primary big" data-action="continue">
          <span>${cleared === 0 ? t('home.start') : cleared >= LEVELS.length ? t('home.replay') : t('home.continue')}</span>
          <small>${target ? t('home.nextLevel', { n: targetIndex, title: esc(levelTitle(target)) }) : ''}</small>
        </button>
        <div class="btn-row">
          <button class="btn" data-action="levels">${t('home.levels')}</button>
          <button class="btn" data-action="stats">${t('home.stats')}</button>
          <button class="btn" data-action="achievements">${t('home.achievements')}</button>
        </div>
        <div class="btn-row">
          <button class="btn ghost" data-action="settings">${t('home.settings')}</button>
        </div>
        <div class="home-foot">${t('home.free')}<a class="home-about" href="./${localePath(getLocale(), 'about.html')}">${t('home.about')}</a></div>
      </div>`,
      'home',
      'screen home pad',
    )
  }

  languagePicker() {
    const label = esc(t('settings.language.label'))
    const options = localeList()
      .map(
        (meta) =>
          `<option value="${meta.code}" ${meta.code === getLocale() ? 'selected' : ''}>${esc(meta.name)}</option>`,
      )
      .join('')
    return `<label class="lang-picker" title="${label}">
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.8 3.8 5.8 3.8 9s-1.3 6.2-3.8 9c-2.5-2.8-3.8-5.8-3.8-9S9.5 5.8 12 3z"/></svg>
      <select data-action="set-locale" aria-label="${label}">${options}</select>
    </label>`
  }

  showLevels(chapter) {
    const save = this.save
    let active = chapter || this.chapter || 1
    if (!isChapterUnlocked(save, active)) {
      active = 1
      for (let c = 1; c <= MAX_CHAPTER; c++) {
        if (isChapterUnlocked(save, c)) active = c
      }
    }
    this.chapter = active
    const totalStars = getTotalStars(save)
    let tabs = ''
    for (let c = 1; c <= MAX_CHAPTER; c++) {
      const unlocked = isChapterUnlocked(save, c)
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
          <span class="level-name">${esc(levelTitle(level))}</span>
          <span class="level-stars">${
            unlocked ? starsMarkup(stars) : `<span class="off">${t('levels.locked')}</span>`
          }</span>
        </button>`
    }

    const unlockNotice = levels.some((level) => !isLevelUnlocked(save, level))
      ? `<div class="notice" style="margin-top:16px">${t('levels.notice')}</div>`
      : ''

    this.setScreen(
      `<header class="page-head">
          <button class="icon-btn" data-action="home">←</button>
          <div class="page-title">${t('levels.title')}</div>
          <div class="game-timer">★ ${totalStars}</div>
        </header>
        <div class="chapter-tabs">${tabs}</div>
        <div class="page-body scroll fade-in">
          <div class="chapter-meta">
            <b>${t('levels.chapterHeading', { n: active, title: t(`chapter.${active}`) })}</b>
            <span>${t('levels.progress', { cleared: progress.cleared, total: progress.total, stars: progress.stars, max: progress.maxStars })}</span>
          </div>
          <div class="level-grid">${cards}</div>
          ${unlockNotice}
        </div>`,
      'levels',
      'screen',
    )
  }

  /* ---------------- game ---------------- */

  startLevel(levelId) {
    const level = getLevel(levelId)
    if (!level) {
      this.toast(t('levels.missing'))
      return
    }
    if (!isLevelUnlocked(this.save, level)) {
      this.toast(t('levels.lockedToast'))
      return
    }
    this.destroyGame()
    this.level = level
    this.winHandled = false
    this.lastTapUid = null
    this.session = createSession(level, {
      snap: this.save.settings.snap,
      grid: this.save.settings.grid,
      hardcore: this.save.settings.hardcore,
    })

    const number = LEVELS.indexOf(level) + 1
    const difficulty = level.difficulty > 2 ? 3 : level.difficulty > 1 ? 2 : 1
    const subtitle = t('game.subtitle', {
      chapter: level.chapter,
      difficulty: t(`difficulty.${difficulty}`),
    })

    this.setScreen(
      `<header class="game-hud">
        <button class="icon-btn" data-action="game-exit">←</button>
        <div class="game-heading">
          <div class="game-level">${t('game.title', { n: number, title: esc(levelTitle(level)) })}</div>
          <div class="game-sub">${subtitle}</div>
        </div>
        <div class="game-timer" id="game-timer">0:00</div>
        <button class="icon-btn" data-action="game-pause">❚❚</button>
      </header>
      <div class="canvas-wrap"><canvas id="game-canvas"></canvas></div>
      <footer class="game-tools">
        <button class="tool" data-action="game-undo"><span class="tool-icon">↶</span><span class="tool-label">${t('tool.undo')}</span></button>
        <button class="tool" data-action="game-redo"><span class="tool-icon">↷</span><span class="tool-label">${t('tool.redo')}</span></button>
        <button class="tool accent" data-action="game-rotate"><span class="tool-icon">⟳</span><span class="tool-label">${t('tool.rotate')}</span></button>
        <button class="tool" data-action="game-flip"><span class="tool-icon">⇄</span><span class="tool-label">${t('tool.flip')}</span></button>
        <button class="tool" data-action="game-reset"><span class="tool-icon">↺</span><span class="tool-label">${t('tool.reset')}</span></button>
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
    if (import.meta.env.DEV) {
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

    recordResult(this.save, result, this.level)
    scheduleSave(this.save)
    playWin()
    vibrate('heavy')
    this.stopTimer()
    this.updateTimerDisplay()
    const delay = this.save.settings.reducedMotion ? 200 : 760
    setTimeout(() => this.showResult(result, newBest), delay)
  }

  showResult(result, newBest) {
    const level = this.level
    const next = level ? getNextLevel(level.id) : null
    const newBestBadge = newBest ? `<div class="result-new">${t('result.newBest')}</div>` : ''

    const meta = t('result.moves', { n: result.moves })

    const foot = `<button class="btn primary" data-action="${next ? 'next-level' : 'levels'}" ${
      next ? `data-id="${esc(next.id)}"` : ''
    }>${next ? t('result.next') : t('result.backToLevels')}</button>
         <div class="btn-row">
           <button class="btn" data-action="replay">${t('result.replay')}</button>
           <button class="btn ghost" data-action="levels">${t('result.levels')}</button>
         </div>`

    this.showSheet({
      title: t('result.title'),
      locked: true,
      body: `<div class="result">
        <div class="result-kicker">${t('result.kicker')}</div>
        <div class="result-title">${esc(level ? levelTitle(level) : t('result.fallbackTitle'))}</div>
        <div class="result-stars">${starsMarkup(result.stars)}</div>
        <div class="result-time">${formatTime(result.elapsedMs)}</div>
        <div class="result-meta">${meta}</div>
        ${newBestBadge}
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
      title: t('pause.title'),
      locked: true,
      body: `<div class="notice">${auto ? t('pause.auto') : t('pause.manual')}</div>
        <div class="setting-row"><span class="setting-label">${t('pause.elapsed')}</span><b>${formatTime(
          getElapsed(this.session),
        )}</b></div>`,
      foot: `<button class="btn primary" data-action="resume">${t('pause.resume')}</button>
        <div class="btn-row">
          <button class="btn" data-action="replay">${t('action.replay')}</button>
          <button class="btn ghost" data-action="game-exit">${t('pause.exit')}</button>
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

  /* ---------------- sheets ---------------- */

  showSheet(options) {
    const title = options.title || ''
    const body = options.body || ''
    const foot = options.foot || ''
    this.sheetLocked = !!options.locked
    this.sheetRerender = options.rerender || null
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
    this.sheetRerender = null
  }

  showIntro() {
    this.showSheet({
      title: t('intro.title'),
      locked: true,
      body: `<div class="notice">${t('intro.lead')}</div>
        <div class="setting-row"><span class="setting-label">${t('intro.spec.label')}</span><span class="setting-desc" style="text-align:right">${t('intro.spec.value')}</span></div>
        <div class="setting-row"><span class="setting-label">${t('intro.move.label')}</span><span class="setting-desc" style="text-align:right">${t('intro.move.desc')}</span></div>
        <div class="setting-row"><span class="setting-label">${t('intro.rotate.label')}</span><span class="setting-desc" style="text-align:right">${t('intro.rotate.desc')}</span></div>
        <div class="setting-row"><span class="setting-label">${t('intro.flip.label')}</span><span class="setting-desc" style="text-align:right">${t('intro.flip.desc')}</span></div>
        <div class="setting-row"><span class="setting-label">${t('intro.star.label')}</span><span class="setting-desc" style="text-align:right">${t('intro.star.desc')}</span></div>`,
      foot: `<button class="btn primary" data-action="intro-done">${t('intro.start')}</button>`,
    })
  }

  showSettings() {
    const s = this.save.settings
    const row = (id, label, desc, value) => `<div class="setting-row">
      <div><div class="setting-label">${label}</div><div class="setting-desc">${desc}</div></div>
      <button class="switch ${value ? 'on' : ''}" data-action="toggle" data-id="${id}" aria-label="${label}"></button>
    </div>`
    this.showSheet({
      title: t('settings.title'),
      rerender: () => this.showSettings(),
      body: `${row('sound', t('settings.sound.label'), t('settings.sound.desc'), s.sound)}
        ${row('haptics', t('settings.haptics.label'), t('settings.haptics.desc'), s.haptics)}
        ${row('snap', t('settings.snap.label'), t('settings.snap.desc'), s.snap)}
        ${row('grid', t('settings.grid.label'), t('settings.grid.desc'), s.grid)}
        ${row('reducedMotion', t('settings.reducedMotion.label'), t('settings.reducedMotion.desc'), s.reducedMotion)}
        ${row('hardcore', t('settings.hardcore.label'), t('settings.hardcore.desc'), s.hardcore)}
        <div class="setting-row" style="margin-top:10px">
          <div><div class="setting-label">${t('settings.reset.label')}</div><div class="setting-desc">${t('settings.reset.desc')}</div></div>
          <button class="btn danger" style="width:auto;min-height:36px;padding:0 14px;font-size:12px" data-action="reset-progress">${t('action.clear')}</button>
        </div>
        <div class="home-foot" style="margin-top:14px">${t('settings.version', { name: t('app.name'), version: '0.1' })}</div>`,
    })
  }

  async changeLocale(code) {
    if (!(await setLocale(code))) return
    this.refreshLocale()
  }

  refreshLocale() {
    if (this.view === 'home') this.showHome()
    else if (this.view === 'levels') this.showLevels(this.chapter)
    if (this.overlayEl.classList.contains('show') && this.sheetRerender) this.sheetRerender()
  }

  showStats() {
    const save = this.save
    const total = getTotalStars(save)
    const bests = getLocalBests(save)
    const totalMs = save.stats.totalMs || 0
    let chapterBars = ''
    for (let c = 1; c <= MAX_CHAPTER; c++) {
      const p = getChapterProgress(save, c)
      const pct = p.maxStars ? Math.round((p.stars / p.maxStars) * 100) : 0
      chapterBars += `<div class="chapter-bar">
        <span class="name">${t(`chapter.${c}`)}</span>
        <span class="track"><span class="fill" style="width:${pct}%"></span></span>
        <span class="value">${t('levels.progress', { cleared: p.cleared, total: p.total, stars: p.stars, max: p.maxStars })}</span>
      </div>`
    }
    let bestRows = ''
    bests.slice(0, 8).forEach((row, i) => {
      bestRows += `<div class="best-row">
        <span class="rank">${i + 1}</span>
        <span class="title">${esc(levelTitle(row.level))}</span>
        <span class="time">${formatTime(row.bestMs)}</span>
      </div>`
    })

    this.showSheet({
      title: t('stats.title'),
      rerender: () => this.showStats(),
      body: `<div class="stat-grid">
          <div class="stat-cell"><b>${total}</b><span>${t('stats.stars')}</span></div>
          <div class="stat-cell"><b>${save.stats.clears || 0}</b><span>${t('stats.clears')}</span></div>
          <div class="stat-cell"><b>${formatTime(totalMs)}</b><span>${t('stats.time')}</span></div>
          <div class="stat-cell"><b>${save.stats.threeStars || 0}</b><span>${t('stats.threeStars')}</span></div>
        </div>
        <div class="section-label">${t('stats.chapters')}</div>
        ${chapterBars}
        <div class="section-label">${t('stats.bests')}</div>
        <div class="best-list">${bestRows || `<div class="empty-state">${t('stats.empty')}</div>`}</div>`,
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
          item.unlocked ? t('achievements.done') : t('achievements.pending')
        }</div>
      </div>`
    }
    this.showSheet({
      title: t('achievements.title', { unlocked: countUnlocked(this.save), total: list.length }),
      rerender: () => this.showAchievements(),
      body: rows,
    })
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
      if (level) this.startLevel(level.id)
      return
    }
    if (action === 'chapter') {
      this.showLevels(Number(id))
      return
    }
    if (action === 'play-level') {
      this.startLevel(id)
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
        title: t('reset.progress.title'),
        locked: true,
        body: `<div class="notice">${t('reset.progress.body')}</div>`,
        foot: `<div class="btn-row" style="margin-top:0">
          <button class="btn" data-action="close-sheet">${t('action.cancel')}</button>
          <button class="btn danger" data-action="reset-progress-confirm">${t('reset.progress.confirm')}</button>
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
      }
      this.save.unlockedChapters = 1
      writeSave(this.save)
      this.closeSheet()
      this.showHome()
      this.toast(t('reset.progress.done'))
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
      if (this.level) this.startLevel(this.level.id)
      return
    }
    if (action === 'next-level') {
      this.closeSheet()
      this.startLevel(id)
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
        title: t('reset.game.title'),
        locked: true,
        body: `<div class="notice">${t('reset.game.body')}</div>`,
        foot: `<div class="btn-row" style="margin-top:0">
          <button class="btn" data-action="close-sheet">${t('action.cancel')}</button>
          <button class="btn danger" data-action="reset-confirm">${t('reset.game.confirm')}</button>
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

if (import.meta.env.DEV) {
  window.__tangram = app
}

export default app
