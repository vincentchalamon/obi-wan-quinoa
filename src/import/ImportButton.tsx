import { type ChangeEvent, type MouseEvent, type SyntheticEvent, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { isNative } from '../app/native'
import { closeSheet, Sheet } from '../app/Sheet'
import { canDictate } from './dictation'
import { findLink } from './link'
import { importFiles, importing, importLink } from './state'

export function ImportButton({ floating = false }: { floating?: boolean }) {
  const [choosing, setChoosing] = useState(false)
  const navigate = useNavigate()

  const start = () => navigate('/import', { state: { fromParent: true }, viewTransition: true })
  // Un seul import à la fois : celui qui attend d'être enregistré passe d'abord.
  const open = () => (importing.get()?.status === 'READY' ? start() : setChoosing(true))

  return (
    <>
      {floating ? (
        <button
          type="button"
          aria-label="Ajouter une recette"
          title="Ajouter une recette"
          onClick={open}
          className="flex size-14 items-center justify-center rounded-full bg-sun text-ink shadow-float"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            className="size-6.5"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      ) : (
        <button
          type="button"
          onClick={open}
          className="min-h-12 rounded-full border-[1.5px] border-control px-6 font-semibold"
        >
          Ajouter une recette
        </button>
      )}
      {choosing && (
        <Sheet title="Ajouter une recette" onClose={() => setChoosing(false)}>
          {/* Pas de focus sur le champ : le clavier cacherait les fichiers. Un navigateur interdit de lire la page d'un autre site : seul l'APK le peut. */}
          {isNative ? (
            <>
              <LinkField onLink={start} />
              <hr className="border-line" />
              <FileButtons onPick={start} />
            </>
          ) : (
            <FileButtons onPick={start} />
          )}
        </Sheet>
      )}
    </>
  )
}

const CAMERA =
  'M4 8h3.2l1.6-2.5h6.4L16.8 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM12 16.5a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z'
const FILE =
  'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 17l2.2-3 1.6 2 1.2-1.4 2 2.4z'
const LINK =
  'M10 14a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.6l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2'
const MICROPHONE = 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21'

/** Sans lien : une photo, un fichier, ou la voix. */
export function FileButtons({ onPick }: { onPick?: () => void }) {
  const hasDictation = canDictate.use()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  function speak(event: MouseEvent<HTMLButtonElement>) {
    closeSheet(event)
    navigate('/dictate', {
      replace: pathname === '/import',
      state: { fromParent: true },
      viewTransition: true,
    })
  }

  return (
    <div className="flex w-full flex-wrap justify-around gap-3">
      <FileButton label="Prendre une photo" icon={CAMERA} onPick={onPick} isCamera />
      <FileButton label="Choisir une photo ou un PDF" icon={FILE} onPick={onPick} />
      {hasDictation && <RoundButton label="Dicter la recette" icon={MICROPHONE} onClick={speak} />}
    </div>
  )
}

function Icon({ path, className }: { path: string; className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={path} />
    </svg>
  )
}

type RoundButtonProps = {
  label: string
  icon: string
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
}

function RoundButton({ label, icon, onClick }: RoundButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-18 items-center justify-center rounded-full border-[1.5px] border-control text-accent"
    >
      <Icon path={icon} className="size-8" />
    </button>
  )
}

type FileButtonProps = Omit<RoundButtonProps, 'onClick'> & { onPick?: () => void; isCamera?: boolean }

function FileButton({ onPick, isCamera, ...button }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null)

  function read(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    if (files.length === 0) return
    closeSheet(event)
    importFiles(files)
    onPick?.()
  }

  return (
    <>
      <RoundButton {...button} onClick={() => input.current?.click()} />
      {isCamera ? (
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={read} />
      ) : (
        <input
          ref={input}
          type="file"
          accept="image/*,application/pdf,.pdf"
          multiple
          hidden
          onChange={read}
        />
      )}
    </>
  )
}

/** Un lien collé est lu aussitôt. */
export function LinkField({ onLink }: { onLink?: () => void }) {
  const [text, setText] = useState('')
  const [isWrong, setWrong] = useState(false)

  function read(value: string, event: SyntheticEvent<HTMLElement>) {
    const link = findLink(value)
    if (!link) return setWrong(true)
    closeSheet(event)
    importLink(link)
    onLink?.()
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        read(text, event)
      }}
      className="flex w-full flex-col gap-3"
    >
      <div className="relative">
        <label className="flex h-12 items-center gap-2 rounded-full border-[1.5px] border-control bg-field pr-12 pl-3.5 text-text has-aria-invalid:border-2 has-aria-invalid:border-danger">
          <Icon path={LINK} className="size-5 text-accent" />
          <input
            type="url"
            value={text}
            onChange={(event) => {
              const { value } = event.target
              // Le presse-papiers proposé par le clavier n'est pas un collage pour la page : plusieurs lettres d'un coup.
              const isPasted = value.length > text.length + 8
              setText(value)
              setWrong(false)
              if (isPasted && findLink(value)) read(value, event)
            }}
            enterKeyHint="go"
            autoComplete="off"
            aria-label="Lien de la recette"
            placeholder="https://"
            aria-invalid={isWrong}
            aria-describedby="link-error"
            className="min-w-0 grow bg-transparent font-medium placeholder:text-muted placeholder:opacity-100 focus-visible:shadow-none focus-visible:outline-none"
          />
        </label>
        <button
          type="submit"
          aria-label="Lire la recette"
          title="Lire la recette"
          className="absolute top-0 right-0 flex size-12 items-center justify-center text-ground"
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-accent">
            <Icon path="M5 12.5l4.5 4.5L19 7.5" className="size-6" />
          </span>
        </button>
      </div>
      <p id="link-error" role="alert" className="font-bold text-danger empty:hidden">
        {isWrong && "Ce n'est pas un lien. Copiez l'adresse de la page dans le navigateur."}
      </p>
    </form>
  )
}
