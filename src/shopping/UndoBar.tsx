import { shop, undo } from './state'

/** Annule le dernier geste qui a touché plusieurs articles. Pas de délai : la barre reste jusqu'au geste suivant. */
export function UndoBar() {
  const last = undo.use()

  return (
    <div role="status">
      {last && (
        <div className="flex flex-wrap items-center justify-end gap-x-3 bg-brand-deep py-2 pr-[max(0.5rem,var(--safe-right))] pl-[max(1rem,var(--safe-left))] text-white md:pb-[calc(var(--safe-bottom)+0.5rem)]">
          <p className="min-w-0 flex-[1_1_10rem] leading-snug">{last.message}</p>
          <button
            type="button"
            onClick={() => {
              shop(() => last.items)
              // Le bouton touché disparaît.
              document.querySelector('h1')?.focus({ preventScroll: true })
            }}
            className="min-h-12 rounded-full px-4 font-bold text-[1.0625rem] text-sun"
          >
            Annuler
          </button>
        </div>
      )}
    </div>
  )
}
