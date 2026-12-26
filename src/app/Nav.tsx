import type { MouseEvent } from 'react'
import { NavLink } from 'react-router'
import { settings } from '../settings/settings'
import { ShoppingCount } from '../shopping/ShoppingCount'
import { scrollToTop } from './BackToTop'

const LINKS = [
  { to: '/', label: 'Recettes' },
  { to: '/favorites', label: 'Favoris' },
  { to: '/shopping', label: 'Courses' },
  { to: '/settings', label: 'Réglages' },
]

function useLinks() {
  const { shopping } = settings.use()
  return LINKS.filter(({ to }) => shopping || to !== '/shopping')
}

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
      className="grid auto-cols-fr grid-flow-col overflow-hidden border-line border-t bg-surface pb-(--safe-bottom) md:hidden"
    >
      {useLinks().map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className="flex min-h-16 items-center justify-center text-[min(1rem,5vw)] font-medium text-muted aria-[current=page]:font-bold aria-[current=page]:text-accent"
        >
          {to === '/shopping' ? <ShoppingCount label={label} /> : label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Navigation du haut, dans le bandeau vert, sur écran large. */
export function TopNav() {
  return (
    <nav aria-label="Navigation principale" className="hidden gap-7 font-semibold text-[1.0625rem] md:flex">
      {useLinks().map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className="flex min-h-13 items-center decoration-3 decoration-sun underline-offset-8 hover:underline aria-[current=page]:underline"
        >
          {to === '/shopping' ? <ShoppingCount label={label} /> : label}
        </NavLink>
      ))}
    </nav>
  )
}
