import { CapacitorHttp } from '@capacitor/core'
import type { Draft } from './draft'
import { findLink } from './link'
import { readPage } from './structured'

/*
 * Lecture d'une page par Android : un navigateur l'interdit, sauf accord du site. Rien n'y passe par un serveur à nous.
 */

export type Failure = 'OFFLINE' | 'REFUSED' | 'NO_RECIPE'

const TIMEOUT = 10_000
const PHOTO_WIDTH = 800
/** Android ne sauvegarde plus rien au-delà de 25 Mo, favoris compris. */
const PHOTO_WEIGHT = 100_000

export async function readLink(link: string): Promise<{ draft: Draft } | { failure: Failure }> {
  try {
    const page = await download(link)
    if (!page) return { failure: 'REFUSED' }
    // L'adresse finale : un lien court ou suivi y a mené.
    const found = readPage(decode(page.bytes, page.type), findLink(page.url) ?? link)
    if (!found) return { failure: 'NO_RECIPE' }
    return { draft: { ...found.draft, photo: await readPhoto(found.image) } }
  } catch (error) {
    console.error(error)
    return { failure: 'OFFLINE' }
  }
}

type Download = { bytes: Uint8Array<ArrayBuffer>; type: string; url: string }

/** Rien si le site refuse. Échoue si le site ne répond pas. */
async function download(url: string, redirects = 3): Promise<Download | undefined> {
  const response = await CapacitorHttp.get({
    url,
    // Sans lui, la requête s'annonce comme un programme Java, plus souvent refusé.
    headers: { 'User-Agent': navigator.userAgent, 'Accept-Language': 'fr-FR,fr;q=0.9' },
    // Sinon, Android décode tout en UTF-8.
    responseType: 'arraybuffer',
    connectTimeout: TIMEOUT,
    readTimeout: TIMEOUT,
  })
  const header = (name: string) =>
    Object.entries(response.headers).find(([key]) => key.toLowerCase() === name)?.[1] ?? ''
  // Android ne suit pas une redirection de HTTPS vers HTTP.
  if (response.status >= 300 && response.status < 400 && header('location') && redirects > 0) {
    const next = new URL(header('location'), url).href.replace(/^http:/, 'https:')
    return download(next, redirects - 1)
  }
  if (response.status !== 200) return undefined
  const bytes = Uint8Array.from(atob(response.data), (char) => char.charCodeAt(0))
  return { bytes, type: header('content-type'), url: response.url || url }
}

/** L'encodage annoncé par le site, sinon par la page. */
function decode(bytes: Uint8Array<ArrayBuffer>, type: string): string {
  const start = new TextDecoder('latin1').decode(bytes.subarray(0, 2048))
  const charset = /charset=["']?([\w-]+)/i
  try {
    return new TextDecoder((charset.exec(type) ?? charset.exec(start))?.[1]).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

/** Une photo manquante n'empêche pas d'importer. */
export async function readPhoto(url: string | undefined): Promise<Blob | undefined> {
  if (!url) return undefined
  try {
    const image = await download(url)
    return image && (await shrink(new Blob([image.bytes])))
  } catch (error) {
    console.error(error)
    return undefined
  }
}

let photoType: string | undefined
/** Safari n'écrit pas de WebP : il rend un PNG, bien plus lourd. */
function findPhotoType(): string {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  return canvas.toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg'
}

/** Échoue si ce n'est pas une image. */
export async function shrink(image: Blob): Promise<Blob | undefined> {
  const bitmap = await createImageBitmap(image)
  const scale = Math.min(1, PHOTO_WIDTH / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  photoType ??= findPhotoType()
  for (const quality of [0.8, 0.6, 0.4, 0.2]) {
    const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, photoType, quality))
    if (photo && photo.size <= PHOTO_WEIGHT) return photo
  }
  return undefined
}
