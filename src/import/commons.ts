import type { PhotoCredit } from '../api/types'

/*
 * Photos libres de Wikimedia Commons. Ni clé, ni serveur à nous : le site accepte d'être lu par un navigateur, et ne
 * garde que des photos réutilisables. Seul le texte cherché lui est envoyé.
 */

export type FoundPhoto = { title: string; preview: string; url: string; credit: PhotoCredit }

/** Une ligne de la réponse. `extmetadata` est écrit par les contributeurs, l'auteur en HTML. */
export type Page = {
  index: number
  title: string
  imageinfo?: {
    url: string
    width: number
    thumburl: string
    descriptionurl: string
    extmetadata?: Partial<Record<'LicenseShortName' | 'Artist', { value: string }>>
  }[]
}

/** Largeurs que Wikimedia garde déjà prêtes. */
const PREVIEW_WIDTH = 500
const PHOTO_WIDTH = 960
const TIMEOUT = 10_000

/** Échoue sans connexion, ou si le site est trop occupé. */
export async function searchPhotos(search: string, signal: AbortSignal): Promise<FoundPhoto[]> {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    // L'accord donné aux pages des autres sites.
    origin: '*',
    generator: 'search',
    gsrsearch: `${search} filetype:bitmap`,
    gsrnamespace: '6',
    gsrlimit: '20',
    prop: 'imageinfo',
    iiprop: 'url|size|extmetadata',
    iiextmetadatafilter: 'LicenseShortName|Artist',
    iiurlwidth: String(PREVIEW_WIDTH),
  })
  const response = await fetch(`https://commons.wikimedia.org/w/api.php?${query}`, {
    signal: withTimeout(signal),
  })
  const { error, query: found } = await response.json()
  // Une erreur arrive avec le statut 200.
  if (error) throw new Error(error.code)
  const pages: Page[] = found?.pages ?? []
  return pages.sort((a, b) => a.index - b.index).flatMap((page) => toPhoto(page) ?? [])
}

/** Rien si sa licence n'est pas sûre, ou si l'auteur à citer manque. */
export function toPhoto({ title, imageinfo: [info] = [] }: Page): FoundPhoto | undefined {
  const license = readLicense(info?.extmetadata?.LicenseShortName?.value)
  if (!info || !license) return undefined
  const author = readText(info.extmetadata?.Artist?.value)
  if (!author && license.startsWith('CC BY')) return undefined
  return {
    title: title.replace(/^[^:]+:/, '').replace(/\.\w+$/, ''),
    preview: info.thumburl,
    url:
      info.width > PHOTO_WIDTH
        ? info.thumburl.replace(`/${PREVIEW_WIDTH}px-`, `/${PHOTO_WIDTH}px-`)
        : info.url,
    credit: { author, license, source: info.descriptionurl },
  }
}

function readLicense(name = ''): string | undefined {
  const license = name === 'Public domain' ? 'Domaine public' : name
  return isFree(license) ? license : undefined
}

/** Celles des photos du catalogue. Ni NC, ni ND, ni version propre à un pays : son texte est à une autre adresse. */
export const isFree = (license: string) => /^(CC0|Domaine public|CC BY(-SA)? \d\.\d)$/.test(license)

function readText(html = ''): string | undefined {
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent
  return text.replace(/\s+/g, ' ').trim() || undefined
}

export async function downloadPhoto({ url }: FoundPhoto, signal: AbortSignal): Promise<Blob> {
  const response = await fetch(url, { signal: withTimeout(signal) })
  if (!response.ok) throw new Error(`Photo refusée : ${response.status}`)
  return response.blob()
}

/** `AbortSignal.any` manque avant iOS 17.4. */
function withTimeout(signal: AbortSignal): AbortSignal {
  const request = new AbortController()
  setTimeout(() => request.abort(), TIMEOUT)
  signal.addEventListener('abort', () => request.abort())
  return request.signal
}
