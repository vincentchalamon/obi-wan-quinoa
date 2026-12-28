import { type ChangeEvent, type SyntheticEvent, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { isNative } from '../app/native'
import { closeSheet, Sheet } from '../app/Sheet'
import { UndoDelay } from '../cooking/UndoDelay'
import { findLink } from './link'
import { givenUp, importFiles, importing, importLink, undoGiveUp } from './state'

export function ImportButton({ floating = false }: { floating?: boolean }) {
  const [choosing, setChoosing] = useState(false)
  const navigate = useNavigate()

  const start = () => navigate('/import', { state: { fromParent: true }, viewTransition: true })
  // Un seul import à la fois : celui qui attend d'être enregistré passe d'abord.
  const open = () => (importing.get()?.status === 'READY' ? start() : setChoosing(true))
  const last = givenUp.use()

  function undo() {
    undoGiveUp()
    start()
  }

  return (
    <>
      {floating ? (
        <>
          {/* Le même bouton importe et annule : le focus n'est pas perdu. */}
          <button
            type="button"
            aria-label={last ? undefined : 'Importer une recette'}
            title={last ? undefined : 'Importer une recette'}
            onClick={last ? undo : open}
            className={`relative flex min-h-14 min-w-14 items-center justify-center overflow-hidden rounded-full shadow-float ${last ? 'bg-brand-deep px-6 font-bold text-sun leading-tight' : 'bg-sun text-ink'}`}
          >
            {last ? (
              <>
                <UndoDelay at={last.at} className="bg-brand-raised" />
                <span className="relative">Annuler l'abandon</span>
              </>
            ) : (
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
            )}
          </button>
          <p aria-live="polite" className="sr-only">
            {last && 'Import abandonné.'}
          </p>
        </>
      ) : (
        <button
          type="button"
          onClick={open}
          className="min-h-12 rounded-full border-[1.5px] border-control px-6 font-semibold"
        >
          Importer une recette
        </button>
      )}
      {choosing && (
        <Sheet title="Importer une recette" onClose={() => setChoosing(false)}>
          {/* Pas de focus sur le champ : le clavier cacherait les fichiers. Un navigateur interdit de lire la page d'un autre site : seul l'APK le peut. */}
          {isNative ? (
            <>
              <LinkField onLink={start} />
              <p className="text-[0.9375rem] text-muted">
                Plus rapide : dans le navigateur, touchez Partager, puis Obi-Wan Quinoa.
              </p>
              <FileButtons onPick={start} />
            </>
          ) : (
            <>
              <FileButtons onPick={start} isMain />
              <p className="text-[0.9375rem] text-muted">
                Pour une recette du web : imprimez la page en PDF, puis choisissez-la ici.
              </p>
            </>
          )}
        </Sheet>
      )}
    </>
  )
}

type FileButtonsProps = { onPick?: () => void; isMain?: boolean }

export function FileButtons({ onPick, isMain }: FileButtonsProps) {
  return (
    <div className="flex w-full flex-col gap-3">
      <FileButton label="Prendre une photo" onPick={onPick} isMain={isMain} isCamera />
      <FileButton label="Choisir une photo ou un PDF" onPick={onPick} />
      <p className="text-[0.9375rem] text-muted">
        Une page imprimée, à plat, nette et sans ombre. L'écriture à la main ne se lit pas.
      </p>
    </div>
  )
}

type FileButtonProps = FileButtonsProps & { label: string; isCamera?: boolean }

function FileButton({ label, onPick, isMain, isCamera }: FileButtonProps) {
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
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={`min-h-14 rounded-full px-6 text-[1.125rem] ${
          isMain ? 'bg-accent font-bold text-ground' : 'border-[1.5px] border-control font-semibold'
        }`}
      >
        {label}
      </button>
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
      className="flex flex-col gap-3"
    >
      <label htmlFor="link" className="font-bold text-lg">
        Collez un lien
      </label>
      <input
        id="link"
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
        placeholder="https://"
        aria-invalid={isWrong}
        aria-describedby="link-error"
        className="min-h-14 w-full min-w-0 rounded-2xl border-[1.5px] border-control bg-field px-4 text-lg placeholder:text-muted placeholder:opacity-100 aria-invalid:border-2 aria-invalid:border-danger"
      />
      <p id="link-error" role="alert" className="font-bold text-danger empty:hidden">
        {isWrong && "Ce n'est pas un lien. Copiez l'adresse de la page dans le navigateur."}
      </p>
      <button
        type="submit"
        className="min-h-14 rounded-full bg-accent px-5 font-bold text-[1.125rem] text-ground"
      >
        Lire la recette
      </button>
    </form>
  )
}
