import type { MouseEvent } from 'react'

type Props = {
  label: string
  path: string
  filled?: boolean
  /** À côté d'un lien : la plus petite cible permise. */
  small?: boolean
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
}

/** Bouton rond à pictogramme. Sa couleur suit le texte autour. */
export function IconButton({ label, path, filled = false, small = false, onClick }: Props) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`flex shrink-0 items-center justify-center rounded-full border-[1.5px] border-current/60 ${small ? 'size-11' : 'size-13'} ${filled ? 'bg-brand text-sun' : ''}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={small ? 'size-5' : 'size-6'}
      >
        <path d={path} />
      </svg>
    </button>
  )
}
