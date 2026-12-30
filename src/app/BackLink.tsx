import type { MouseEvent, ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

/** Vers la page parente. Si on en vient, retour en arrière : filtres et position sont retrouvés. */
export function useBack() {
  const { state } = useLocation()
  const navigate = useNavigate()

  return (event: MouseEvent) => {
    if (!state?.fromParent) return
    event.preventDefault()
    navigate(-1)
  }
}

export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      viewTransition
      onClick={useBack()}
      className="flex min-h-11 w-fit min-w-0 max-w-full items-center font-semibold hover:underline"
    >
      <span aria-hidden="true">←&nbsp;</span>
      <span className="truncate">{children}</span>
    </Link>
  )
}

export function BackArrow() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-6.5 shrink-0"
    >
      <path d="M20 12H5M11.5 5.5L5 12l6.5 6.5" />
    </svg>
  )
}
