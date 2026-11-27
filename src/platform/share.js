import { MIN_VERSION, getMiniToolFor } from './env.js'

export async function shareCard() {
  const miniTool = await getMiniToolFor(MIN_VERSION.share, ['share'])
  if (!miniTool) return { ok: false, message: '当前版本不支持分享' }
  try {
    await miniTool.share({ type: 'card' })
    return { ok: true }
  } catch (err) {
    return { ok: false, message: '分享未完成' }
  }
}

export async function shareImage(dataUrl) {
  const miniTool = await getMiniToolFor(MIN_VERSION.share, ['share'])
  if (!miniTool) return { ok: false, message: '当前版本不支持分享图片' }
  try {
    let resource = dataUrl
    if (dataUrl.length > 200000 && typeof miniTool.writeTempFile === 'function') {
      const result = await miniTool.writeTempFile({ data: dataUrl })
      if (result && result.filePath) resource = result.filePath
    }
    await miniTool.share({ type: 'image', image_resource: resource })
    return { ok: true }
  } catch (err) {
    return { ok: false, message: '分享图片失败' }
  }
}

export async function saveImage(dataUrl) {
  const miniTool = await getMiniToolFor(9420, ['saveImageToPhotosAlbum'])
  if (!miniTool) return { ok: false, message: '当前版本不支持保存图片' }
  try {
    let filePath = dataUrl
    if (dataUrl.length > 200000 && typeof miniTool.writeTempFile === 'function') {
      const result = await miniTool.writeTempFile({ data: dataUrl })
      if (result && result.filePath) filePath = result.filePath
    }
    await miniTool.saveImageToPhotosAlbum({ filePath })
    return { ok: true }
  } catch (err) {
    return { ok: false, message: '保存图片失败' }
  }
}
