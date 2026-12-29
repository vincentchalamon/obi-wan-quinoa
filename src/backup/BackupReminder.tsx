import { Link } from 'react-router'
import { unreadable } from '../api/mine'
import { mine } from '../api/recipes'
import { reminder, remindLater } from './reminder'

/** Sur la liste, un moment après un changement. */
export function BackupReminder() {
  const { savedAt, remindAt } = reminder.use()
  const hasMine = mine.use().length > 0

  if (!hasMine || unreadable.get() || !remindAt || remindAt > Date.now()) return null

  return (
    <section
      aria-label="Sauvegarde"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-2xl bg-tint px-4 py-3"
    >
      <p className="min-w-0 flex-[1_1_16rem] font-bold text-lg">
        {savedAt
          ? 'Vos recettes ont changé depuis la dernière sauvegarde.'
          : 'Vos recettes ne sont pas sauvegardées.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/settings#backup"
          viewTransition
          state={{ fromParent: true }}
          className="flex min-h-11 items-center rounded-full bg-accent px-5 font-bold text-ground"
        >
          Sauvegarder
        </Link>
        <button
          type="button"
          onClick={() => {
            // Le bandeau disparaît : le focus va au titre de la page.
            document.querySelector('h1')?.focus({ preventScroll: true })
            remindLater()
          }}
          className="min-h-11 rounded-full border-[1.5px] border-control px-5 font-semibold"
        >
          Plus tard
        </button>
      </div>
    </section>
  )
}
