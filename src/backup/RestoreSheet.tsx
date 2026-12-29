import { useEffect, useRef, useState } from 'react'
import { Sheet, SheetButton } from '../app/Sheet'
import { type Backup, type BackupFailure, type Plan, readBackup } from './backup'
import { formatDate } from './formatDate'
import { Ring } from './Ring'
import { plan, restore } from './restore'
import { SLOW } from './useSave'

const FAILURES: Record<BackupFailure, string> = {
  NOT_BACKUP:
    "Ce fichier n'est pas une sauvegarde d'Obi-Wan Quinoa. Son nom commence d'habitude par \"obi-wan-quinoa\".",
  DAMAGED: "Cette sauvegarde est incomplète ou a été modifiée. Rien n'a été ajouté. Choisissez-en une autre.",
  TOO_RECENT:
    "Cette sauvegarde vient d'une version plus récente. Mettez l'application à jour, puis réessayez.",
}

export type Restored = { recipes: number; favorites: number }

type Props = { file: File; onRestored: (restored: Restored) => void; onClose: () => void }

/** Le résumé d'abord : rien ne change avant "Restaurer". */
export function RestoreSheet({ file, onRestored, onClose }: Props) {
  const [backup, setBackup] = useState<Backup | { failure: BackupFailure }>()
  const [isSlow, setSlow] = useState(false)

  useEffect(() => {
    let isOpen = true
    const timer = window.setTimeout(setSlow, SLOW, true)
    readBackup(file)
      .catch((error) => {
        // Fichier devenu illisible : Drive sans connexion, par exemple.
        console.error(error)
        return { failure: 'DAMAGED' as const }
      })
      .then((result) => isOpen && setBackup(result))
    return () => {
      isOpen = false
      window.clearTimeout(timer)
    }
  }, [file])

  if (!backup && !isSlow) return null
  return (
    <Sheet title="Restaurer" onClose={onClose}>
      {!backup ? (
        <p role="status" className="flex items-center gap-4 py-4 text-lg">
          <Ring className="size-10 border-4" />
          Lecture de la sauvegarde...
        </p>
      ) : 'failure' in backup ? (
        <p role="alert" className="text-lg">
          {FAILURES[backup.failure]}
        </p>
      ) : (
        <Summary backup={backup} onRestored={onRestored} />
      )}
    </Sheet>
  )
}

export const count = (value: number, one: string, many: string) => `${value} ${value > 1 ? many : one}`

function Summary({ backup, onRestored }: { backup: Backup; onRestored: Props['onRestored'] }) {
  // Figé : la liste ne se vide pas pendant que le panneau se ferme.
  const [{ missing, known, homonyms, favorites }] = useState<Plan>(() => plan(backup))
  const [hasFailed, setFailed] = useState(false)
  const isRestoring = useRef(false)

  const isNew = missing.length > 0 || favorites.length > 0

  return (
    <>
      <div className="flex flex-col gap-1 text-lg">
        <p className="text-muted">Sauvegarde du {formatDate(backup.createdAt)}</p>
        <p className="font-bold">
          {missing.length > 0
            ? `${count(missing.length, 'recette', 'recettes')} à ajouter`
            : 'Aucune recette à ajouter'}
          {known > 0 && `, ${known} déjà là`}
        </p>
        {favorites.length > 0 && <p>{count(favorites.length, 'favori', 'favoris')} à ajouter</p>}
      </div>
      {homonyms.length > 0 && (
        <p className="rounded-2xl bg-tint px-4 py-3">
          {homonyms.length > 1
            ? `Ces recettes existent déjà avec d'autres ingrédients : ${homonyms.map((title) => `"${title}"`).join(', ')}. Les deux versions seront gardées.`
            : `"${homonyms[0]}" existe déjà avec d'autres ingrédients : les deux seront gardées.`}
        </p>
      )}
      {missing.length > 0 && (
        <ul aria-label="Recettes à ajouter" className="divide-y divide-line">
          {missing.map(({ id, title }) => (
            <li key={id} className="py-2">
              {title}
            </li>
          ))}
        </ul>
      )}
      {hasFailed && (
        <p role="alert" className="font-bold text-danger">
          Rien n'a été ajouté : il n'y a peut-être plus de place sur l'appareil.
        </p>
      )}
      {isNew && (
        <SheetButton
          type="button"
          onClick={async (event) => {
            const button = event.currentTarget
            if (isRestoring.current) return
            isRestoring.current = true
            try {
              await restore(backup)
            } catch (error) {
              console.error(error)
              isRestoring.current = false
              return setFailed(true)
            }
            button.closest('dialog')?.close()
            onRestored({ recipes: missing.length, favorites: favorites.length })
          }}
        >
          Restaurer
        </SheetButton>
      )}
    </>
  )
}
