import { useState } from 'react'
import { UNDO_DELAY } from './state'

/** Fond d'un bouton "Annuler", qui se vide jusqu'à ce qu'il soit trop tard. */
export function UndoDelay({ at, className }: { at: number; className: string }) {
  // Affiché en cours de route (retour sur la fiche), il reprend au bon endroit.
  const [elapsed] = useState(() => Date.now() - at)

  return (
    <span
      aria-hidden="true"
      style={{ animationDuration: `${UNDO_DELAY}ms`, animationDelay: `${-elapsed}ms` }}
      className={`absolute inset-0 origin-left animate-drain motion-reduce:hidden ${className}`}
    />
  )
}
