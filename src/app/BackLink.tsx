import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

/** Vers la page parente. Si on en vient, retour en arrière : filtres et position sont retrouvés. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  const { state } = useLocation()
  const navigate = useNavigate()

  return (
    <Link
      to={to}
      onClick={(event) => {
        if (!state?.fromParent) return
        event.preventDefault()
        navigate(-1)
      }}
      className="flex min-h-11 min-w-0 items-center self-start font-semibold hover:underline"
    >
      <span aria-hidden="true">←&nbsp;</span>
      <span className="truncate">{children}</span>
    </Link>
  )
}
