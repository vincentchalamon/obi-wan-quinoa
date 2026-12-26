import type { MouseEvent } from 'react'
import { NavLink } from 'react-router'
import { scrollToTop } from './BackToTop'

const LINKS = [
  { to: '/', label: 'Recettes' },
  { to: '/favorites', label: 'Favoris' },
  { to: '/settings', label: 'Réglages' },
]

/** Toucher "Recettes" sur la liste remonte en haut, sans perdre les filtres. */
function onNavigate(event: MouseEvent<HTMLAnchorElement>) {
  const list = import.meta.env.BASE_URL
  if (event.currentTarget.pathname !== list || window.location.pathname !== list) return
  event.preventDefault()
  scrollToTop()
}

/** Navigation du bas, sur téléphone. */
export function BottomNav() {
  return (
    <nav
      aria-label="Navigation principale"
      className="grid grid-cols-3 overflow-hidden border-line border-t bg-surface pb-(--safe-bottom) md:hidden"
    >
      {LINKS.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className="flex min-h-16 items-center justify-center text-[min(1rem,7vw)] font-medium text-muted aria-[current=page]:font-bold aria-[current=page]:text-accent"
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Navigation du haut, dans le bandeau vert, sur écran large. */
export function TopNav() {
  return (
    <nav aria-label="Navigation principale" className="hidden gap-7 font-semibold text-[1.0625rem] md:flex">
      {LINKS.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className="flex min-h-13 items-center decoration-3 decoration-sun underline-offset-8 hover:underline aria-[current=page]:underline"
        >
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
