import { Link } from 'react-router'
import { importing } from './state'

/** Sur la liste : un import quitté avant d'être enregistré, par exemple pour un minuteur. */
export function PendingImport() {
  const current = importing.use()

  if (current?.status !== 'READY') return null

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl bg-tint px-4 py-3">
      <p>
        Import à terminer : <strong>{current.draft.title || 'recette dictée'}</strong>
      </p>
      <Link
        to="/import"
        viewTransition
        state={{ fromParent: true }}
        className="flex min-h-11 items-center rounded-full bg-accent px-5 font-bold text-ground"
      >
        Reprendre
      </Link>
    </div>
  )
}
