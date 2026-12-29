import { type ChangeEvent, useEffect, useEffectEvent, useRef, useState } from 'react'
import { toImage } from '../api/mine'
import type { RecipeType } from '../api/types'
import { IconButton } from '../app/IconButton'
import { RecipePhoto } from '../recipe/RecipePhoto'
import { BIN } from './LineEditor'
import { shrink } from './page'

const CAMERA =
  'M4 8h3.2l1.6-2.5h6.4L16.8 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z'
const GALLERY =
  'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM4 16.5l4.5-4.5 4 4 2.5-2.5 5 5M15.5 9.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2z'

type Props = { photo?: Blob; type: RecipeType; onChange: (photo: Blob | undefined) => void }

/** La photo du plat. Sans elle, l'aplat que montrera la recette. */
export function PhotoField({ photo, type, onChange }: Props) {
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<File>()
  const [hasFailed, setFailed] = useState(false)
  const keep = useEffectEvent(onChange)

  useEffect(() => {
    if (!picked) return
    let isActive = true
    shrink(picked)
      .then((photo) => {
        if (!isActive) return
        if (photo) keep(photo)
        else setFailed(true)
      })
      .catch((error) => {
        console.error(error)
        if (isActive) setFailed(true)
      })
    return () => {
      isActive = false
    }
  }, [picked])

  function pick(event: ChangeEvent<HTMLInputElement>) {
    setFailed(false)
    setPicked(event.target.files?.[0])
    // La même photo peut être reprise après avoir été retirée.
    event.target.value = ''
  }

  return (
    <fieldset className="mx-auto mt-5 w-full max-w-3xl px-4">
      <legend className="mb-1.5 font-semibold">Photo</legend>
      <div className="flex flex-wrap items-center gap-3">
        <span className="relative block h-24 w-32 shrink-0 overflow-hidden rounded-2xl">
          <RecipePhoto recipe={{ image: photo && toImage(photo), type }} small />
        </span>
        <IconButton label="Prendre une photo" path={CAMERA} onClick={() => camera.current?.click()} />
        <IconButton label="Choisir une photo" path={GALLERY} onClick={() => gallery.current?.click()} />
        {photo && (
          <IconButton
            label="Retirer la photo"
            path={BIN}
            onClick={() => {
              setPicked(undefined)
              setFailed(false)
              onChange(undefined)
              // Le bouton touché disparaît.
              camera.current?.parentElement?.querySelector('button')?.focus()
            }}
          />
        )}
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
        <input ref={gallery} type="file" accept="image/*" hidden onChange={pick} />
      </div>
      <p role="alert" className="mt-2 font-bold text-danger empty:hidden">
        {hasFailed && "Cette photo ne s'ouvre pas. Choisissez-en une autre."}
      </p>
    </fieldset>
  )
}
