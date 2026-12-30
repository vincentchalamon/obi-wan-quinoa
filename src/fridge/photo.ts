import type { Food } from './engine'

/** Assez pour lire une étiquette et un code-barres. */
const SIDE = 2400
/** Deux pixels par point d'écran. */
const THUMBNAIL = 160

export async function drawPhoto(file: Blob): Promise<HTMLCanvasElement> {
  const photo = await createImageBitmap(file)
  const scale = Math.min(1, SIDE / Math.max(photo.width, photo.height))
  const canvas = draw(photo, 0, 0, photo.width, photo.height, photo.width * scale, photo.height * scale)
  photo.close()
  return canvas
}

/** Un carré autour du produit, sans le couper. Ses voisins sont assombris : on voit duquel il s'agit. */
export function drawThumbnail(photo: HTMLCanvasElement, [left, top, width, height]: Food['box']): string {
  const side = Math.min(Math.max(width, height), photo.width, photo.height)
  const x = Math.min(Math.max(0, left + (width - side) / 2), photo.width - side)
  const y = Math.min(Math.max(0, top + (height - side) / 2), photo.height - side)
  const thumbnail = draw(photo, x, y, side, side, THUMBNAIL, THUMBNAIL)
  const context = getContext(thumbnail)
  const scale = THUMBNAIL / side
  context.rect(0, 0, THUMBNAIL, THUMBNAIL)
  context.rect((left - x) * scale, (top - y) * scale, width * scale, height * scale)
  context.globalAlpha = 0.65
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-ink')
  context.fill('evenodd')
  return thumbnail.toDataURL('image/jpeg', 0.8)
}

export const toBase64 = (photo: HTMLCanvasElement) => photo.toDataURL('image/jpeg', 0.92).replace(/^.*?,/, '')

function draw(
  source: CanvasImageSource,
  x: number,
  y: number,
  sourceWidth: number,
  sourceHeight: number,
  width: number,
  height: number,
) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width)
  canvas.height = Math.round(height)
  const context = getContext(canvas)
  context.imageSmoothingQuality = 'high'
  context.drawImage(source, x, y, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height)
  return canvas
}

const getContext = (canvas: HTMLCanvasElement) => canvas.getContext('2d') as CanvasRenderingContext2D
