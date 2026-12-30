import { type MouseEvent, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { PhotoCredit } from '../api/types'
import { Sheet, SheetButton } from '../app/Sheet'
import { Ring } from '../backup/Ring'
import { downloadPhoto, type FoundPhoto, searchPhotos } from './commons'
import { shrink } from './page'

type Props = { title: string; onPick: (photo: Blob, credit: PhotoCredit) => void; onClose: () => void }

type Result = { status: 'SEARCHING' | 'FAILED' } | { status: 'FOUND'; photos: FoundPhoto[] }

/** Cherche le titre de la recette dès l'ouverture. Un appui prend la photo, un appui maintenu l'agrandit. */
export function PhotoSearch({ title, onPick, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController>(undefined)
  const [result, setResult] = useState<Result>()
  const [taking, setTaking] = useState<FoundPhoto>()
  const [isRefused, setRefused] = useState(false)

  function start() {
    request.current?.abort()
    request.current = new AbortController()
    setTaking(undefined)
    setRefused(false)
    return request.current.signal
  }

  async function search() {
    const text = input.current?.value.trim()
    if (!text) return
    input.current?.blur()
    const signal = start()
    setResult({ status: 'SEARCHING' })
    try {
      const photos = await searchPhotos(text, signal)
      if (!signal.aborted) setResult({ status: 'FOUND', photos })
    } catch (error) {
      if (signal.aborted) return
      console.error(error)
      setResult({ status: 'FAILED' })
    }
  }

  const searchTitle = useEffectEvent(search)
  useEffect(() => {
    searchTitle()
    return () => request.current?.abort()
  }, [])

  async function take(found: FoundPhoto, dialog: HTMLDialogElement | null) {
    const signal = start()
    setTaking(found)
    try {
      const photo = await shrink(await downloadPhoto(found, signal))
      if (signal.aborted) return
      if (!photo) throw new Error('Photo trop lourde')
      onPick(photo, found.credit)
      dialog?.close()
    } catch (error) {
      if (signal.aborted) return
      console.error(error)
      setTaking(undefined)
      setRefused(true)
    }
  }

  return (
    <Sheet title="Chercher une photo" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          search()
        }}
        className="flex flex-col gap-2"
      >
        <div className="relative">
          <label className="flex h-12 items-center rounded-full border-[1.5px] border-control bg-field pr-13 pl-4">
            <input
              ref={input}
              type="search"
              defaultValue={title}
              aria-label="Nom du plat"
              placeholder="Nom du plat"
              enterKeyHint="search"
              autoComplete="off"
              className="min-w-0 grow bg-transparent font-medium placeholder:text-muted placeholder:opacity-100 focus-visible:shadow-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
          </label>
          <button
            type="submit"
            aria-label="Chercher"
            title="Chercher"
            className="absolute top-0 right-0 flex size-12 items-center justify-center text-ground"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-accent">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                className="size-5"
              >
                <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20" />
              </svg>
            </span>
          </button>
        </div>
        <p className="px-4 text-[0.9375rem] text-muted">Photos sous licence libre, Wikimedia Commons</p>
      </form>
      <div role="status" className="empty:hidden">
        {result?.status === 'SEARCHING' && (
          <p className="flex items-center gap-4 py-4 text-lg">
            <Ring className="size-8 border-4 text-accent" />
            Recherche...
          </p>
        )}
        {result?.status === 'FOUND' && (
          <p className={result.photos.length > 0 ? 'sr-only' : 'py-2 text-lg'}>
            {result.photos.length > 0
              ? `Photos trouvées : ${result.photos.length}`
              : 'Aucune photo. Essayez avec moins de mots.'}
          </p>
        )}
      </div>
      {result?.status === 'FAILED' && (
        <>
          <p role="alert" className="font-bold text-danger">
            Pas de réponse. Vérifiez la connexion, puis réessayez.
          </p>
          <SheetButton type="button" onClick={search}>
            Réessayer
          </SheetButton>
        </>
      )}
      {isRefused && (
        <p role="alert" className="font-bold text-danger">
          Cette photo ne s'ouvre pas. Choisissez-en une autre.
        </p>
      )}
      {result?.status === 'FOUND' && result.photos.length > 0 && (
        <Gallery
          photos={result.photos}
          taking={taking}
          onTake={(photo, event) => take(photo, event.currentTarget.closest('dialog'))}
        />
      )}
    </Sheet>
  )
}

const HOLD = 350

type GalleryProps = {
  photos: FoundPhoto[]
  taking?: FoundPhoto
  onTake: (photo: FoundPhoto, event: MouseEvent<HTMLButtonElement>) => void
}

function Gallery({ photos, taking, onTake }: GalleryProps) {
  const list = useRef<HTMLUListElement>(null)
  const timer = useRef<number>(undefined)
  /** Relâcher après un aperçu ne prend pas la photo. */
  const wasHeld = useRef(false)
  const [held, setHeld] = useState<FoundPhoto>()

  // Le doigt bouge toujours un peu : sans cela, la liste défilerait et fermerait l'aperçu.
  useEffect(() => {
    if (!held) return
    const stay = (event: TouchEvent) => event.preventDefault()
    const element = list.current
    element?.addEventListener('touchmove', stay, { passive: false })
    return () => element?.removeEventListener('touchmove', stay)
  }, [held])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function press(photo: FoundPhoto) {
    wasHeld.current = false
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      wasHeld.current = true
      setHeld(photo)
    }, HOLD)
  }

  function release() {
    window.clearTimeout(timer.current)
    setHeld(undefined)
  }

  return (
    <>
      <ul ref={list} className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
        {photos.map((photo) => (
          <li key={photo.credit.source}>
            <button
              type="button"
              aria-label={photo.title}
              aria-busy={taking === photo}
              onPointerDown={(event) => event.button === 0 && press(photo)}
              onPointerUp={release}
              onPointerCancel={release}
              onPointerLeave={release}
              // Le menu d'Android sur une image maintenue.
              onContextMenu={(event) => event.preventDefault()}
              onClick={(event) => {
                // Au clavier, il n'y a pas d'aperçu.
                if (event.detail === 0 || !wasHeld.current) onTake(photo, event)
              }}
              className="relative block aspect-4/3 w-full select-none overflow-hidden rounded-2xl bg-tint [-webkit-touch-callout:none]"
            >
              <img
                src={photo.preview}
                alt=""
                loading="lazy"
                draggable={false}
                className="absolute inset-0 size-full object-cover"
              />
              {taking === photo && (
                <span className="absolute inset-0 flex items-center justify-center bg-ink/60 text-white">
                  <Ring className="size-8 border-4" />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {held && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink/90 p-4 text-white">
          <img src={held.preview} alt="" className="min-h-0 w-full rounded-2xl object-contain md:max-w-3xl" />
          <p className="text-center text-[0.9375rem]">
            {[held.credit.author, held.credit.license].filter(Boolean).join(', ')}
          </p>
        </div>
      )}
    </>
  )
}
