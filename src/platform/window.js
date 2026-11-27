import { MIN_VERSION, getMiniToolFor } from './env.js'

function isVisibleRect(rect) {
  return rect && rect.width > 0 && rect.height > 0
}

function setVar(name, value) {
  if (typeof document === 'undefined') return
  document.documentElement.style.setProperty(name, value)
}

export async function applyWindowInfo() {
  const miniTool = await getMiniToolFor(MIN_VERSION.windowInfo, ['getWindowInfo'])
  if (!miniTool) {
    setVar('--safe-top', '0px')
    setVar('--safe-right', '0px')
    setVar('--safe-bottom', '0px')
    setVar('--safe-left', '0px')
    setVar('--content-top', '8px')
    setVar('--content-bottom', '8px')
    return null
  }

  try {
    const info = await miniTool.getWindowInfo()
    const windowWidth = Number(info.windowWidth) || 0
    const windowHeight = Number(info.windowHeight) || 0
    const safeArea = info.safeArea || { top: 0, right: windowWidth, bottom: windowHeight, left: 0 }
    const menuButtons = info.menuButtons || {}
    const capsule = menuButtons.capsule
    const buttons = isVisibleRect(capsule)
      ? [capsule]
      : [menuButtons.back, menuButtons.me, menuButtons.share].filter(isVisibleRect)

    const safeTop = Number(safeArea.top) || 0
    const buttonBottom = buttons.reduce((top, rect) => Math.max(top, Number(rect.bottom) || 0), safeTop)
    const contentTop = buttonBottom + 8
    const bottomInset = Math.max(0, windowHeight - (Number(safeArea.bottom) || windowHeight))
    const leftInset = Math.max(0, Number(safeArea.left) || 0)
    const rightInset = Math.max(0, windowWidth - (Number(safeArea.right) || windowWidth))

    setVar('--safe-top', `${safeTop}px`)
    setVar('--safe-right', `${rightInset}px`)
    setVar('--safe-bottom', `${bottomInset}px`)
    setVar('--safe-left', `${leftInset}px`)
    setVar('--content-top', `${contentTop}px`)
    setVar('--content-bottom', `${bottomInset + 8}px`)
    setVar('--window-height', `${windowHeight}px`)
    return info
  } catch (err) {
    setVar('--content-top', '8px')
    setVar('--content-bottom', '8px')
    return null
  }
}
