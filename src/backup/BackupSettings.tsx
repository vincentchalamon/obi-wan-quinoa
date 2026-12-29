import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { unreadable } from '../api/mine'
import { formatDate } from './formatDate'
import { count, type Restored, RestoreSheet } from './RestoreSheet'
import { Ring } from './Ring'
import { reminder } from './reminder'
import { useSave } from './useSave'

const BUTTON =
  'flex min-h-14 flex-[1_1_9rem] items-center justify-center gap-3 rounded-full px-6 text-[1.125rem]'

export function BackupSettings() {
  const { savedAt, remindAt } = reminder.use()
  const { save, isBusy, hasFailed } = useSave()
  const [file, setFile] = useState<File>()
  const [restored, setRestored] = useState<Restored>()
  const input = useRef<HTMLInputElement>(null)

  if (unreadable.use())
    return <p>Vos recettes n'ont pas pu être lues. Fermez l'application, puis rouvrez-la.</p>

  function read(event: ChangeEvent<HTMLInputElement>) {
    setRestored(undefined)
    setFile(event.target.files?.[0])
    // Le même fichier peut être choisi deux fois de suite.
    event.target.value = ''
  }

  return (
    <>
      <p>Vos recettes, leurs photos, vos favoris et vos réglages, dans un fichier.</p>
      <p className="text-[0.9375rem] text-muted">
        Une copie sur cet appareil disparaît avec lui : choisissez plutôt Drive, par exemple.
      </p>
      <p role="status" className="font-bold">
        {savedAt ? `Dernière sauvegarde : ${formatDate(savedAt)}.` : 'Aucune sauvegarde pour le moment.'}
        {remindAt > 0 && savedAt > 0 && ' Vos recettes ont changé depuis.'}
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={save} className={`${BUTTON} bg-accent font-bold text-ground`}>
          {isBusy && <Ring />}
          {isBusy ? 'Sauvegarde...' : 'Sauvegarder'}
        </button>
        <button
          type="button"
          onClick={() => input.current?.click()}
          className={`${BUTTON} border-[1.5px] border-control font-semibold`}
        >
          Restaurer
        </button>
      </div>
      {hasFailed && (
        <p role="alert" className="font-bold text-danger">
          La sauvegarde a échoué. Réessayez, ou choisissez un autre endroit.
        </p>
      )}
      <input
        ref={input}
        type="file"
        aria-label="Fichier de sauvegarde"
        accept=".zip,application/zip,application/x-zip-compressed,application/octet-stream"
        hidden
        onChange={read}
      />
      <div role="status" className="empty:hidden">
        {restored && <Confirmation {...restored} />}
      </div>
      {file && <RestoreSheet file={file} onRestored={setRestored} onClose={() => setFile(undefined)} />}
    </>
  )
}

/** Reste jusqu'à ce qu'on quitte la page. */
function Confirmation({ recipes, favorites }: Restored) {
  const box = useRef<HTMLDivElement>(null)
  const added = count(favorites, 'favori', 'favoris')

  // Sous les boutons, elle peut être hors de l'écran.
  useEffect(() => {
    box.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [])

  return (
    <div
      ref={box}
      className="flex animate-glow items-start gap-3 rounded-2xl bg-tint px-4 py-3 motion-reduce:shadow-glow"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-7 shrink-0 rounded-full bg-accent stroke-3 stroke-ground p-1"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      <div className="min-w-0">
        <p className="text-balance font-bold text-lg">
          {recipes > 0
            ? `${count(recipes, 'recette restaurée', 'recettes restaurées')}${favorites > 0 ? `, avec ${added}` : ''}.`
            : `${added} ${favorites > 1 ? 'restaurés' : 'restauré'}.`}
        </p>
        {recipes > 0 && (
          <Link
            to="/?mine=true"
            viewTransition
            state={{ fromParent: true }}
            className="flex min-h-11 items-center font-bold underline underline-offset-4"
          >
            Voir mes recettes
          </Link>
        )}
      </div>
    </div>
  )
}
