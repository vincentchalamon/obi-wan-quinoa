import { type ComponentProps, type ReactNode, useId, useLayoutEffect, useRef } from 'react'
import { IconButton } from './IconButton'

type Props = {
  title: string
  /** Boutons à gauche de la croix. */
  actions?: ReactNode
  /** Appelé après la fermeture, quelle que soit sa cause. */
  onClose: () => void
  children: ReactNode
}

/** Panneau en bas de l'écran, sous le pouce. Au milieu sur un grand écran. */
export function Sheet({ title, actions, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()

  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby={id}
      className="mx-0 mt-auto mb-0 max-h-[calc(100dvh-var(--safe-top)-1rem)] w-full max-w-none rounded-t-3xl bg-ground text-text backdrop:bg-ink/60 md:m-auto md:max-w-lg md:rounded-3xl"
    >
      <div className="flex flex-col gap-5 px-4 pt-4 pb-[calc(var(--safe-bottom)+1.25rem)] md:px-6">
        <div className="flex items-center justify-between gap-2">
          <h2
            id={id}
            tabIndex={-1}
            className="min-w-0 grow font-extrabold font-title text-[1.625rem] leading-none outline-none"
          >
            {title}
          </h2>
          {actions}
          <IconButton label="Fermer" path="M6 6l12 12M18 6L6 18" onClick={() => dialog.current?.close()} />
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** Bouton principal d'un panneau : reste visible quand le contenu défile. */
export function SheetButton({ children, ...props }: ComponentProps<'button'>) {
  return (
    <div className="sticky bottom-0 -mx-4 -mb-[calc(var(--safe-bottom)+1.25rem)] bg-ground px-4 pt-2 pb-[calc(var(--safe-bottom)+1.25rem)] md:-mx-6 md:px-6">
      <button
        {...props}
        className="min-h-14 w-full rounded-full bg-accent px-5 font-bold text-[1.125rem] text-ground aria-disabled:opacity-40"
      >
        {children}
      </button>
    </div>
  )
}
