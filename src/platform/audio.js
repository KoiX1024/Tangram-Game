let context = null
let enabled = true

function AudioCtor() {
  if (typeof window === 'undefined') return null
  return window.AudioContext || window.webkitAudioContext || null
}

export function setSoundEnabled(value) {
  enabled = !!value
}

export function ensureAudio() {
  if (!enabled) return null
  if (context) {
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      context.resume().catch(() => {})
    }
    return context
  }
  const Ctor = AudioCtor()
  if (!Ctor) return null
  try {
    context = new Ctor()
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      context.resume().catch(() => {})
    }
    return context
  } catch (err) {
    return null
  }
}

function tone(freq, duration, type, volume, delay) {
  const ctx = ensureAudio()
  if (!ctx) return
  try {
    const start = ctx.currentTime + (delay || 0)
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type || 'sine'
    osc.frequency.setValueAtTime(freq, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(volume || 0.04, start + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  } catch (err) {
    // 音频失败不影响游戏。
  }
}

export function playClick() {
  tone(620, 0.035, 'triangle', 0.03)
}

export function playSnap() {
  tone(880, 0.06, 'sine', 0.035)
  tone(1320, 0.05, 'sine', 0.02, 0.02)
}

export function playRotate() {
  tone(520, 0.03, 'triangle', 0.02)
}

export function playWin() {
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((freq, i) => tone(freq, 0.18, 'sine', 0.035, i * 0.09))
}

export function playError() {
  tone(180, 0.08, 'square', 0.025)
}
