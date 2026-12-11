import { IMAGE_LIMITS } from '@/../convex/lib/models'

export function fitDimensions(
  width: number,
  height: number,
  maxPx: number,
): { width: number; height: number } {
  const longSide = Math.max(width, height)
  if (longSide <= maxPx) return { width, height }
  const scale = maxPx / longSide
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/** Shrinks an image (data URL) so its long side is at most maxPx; returns a JPEG data URL. */
export function fitImage(
  dataUrl: string,
  maxPx: number = IMAGE_LIMITS.maxInputPx,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const { width, height } = fitDimensions(img.naturalWidth, img.naturalHeight, maxPx)
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('That image could not be read. Try a different file.'))
        return
      }
      ctx.fillStyle = '#fff' // transparent PNGs would turn black as JPEG
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', 0.92))
    }
    img.onerror = () => reject(new Error('That image could not be read. Try a different file.'))
    img.src = dataUrl
  })
}
