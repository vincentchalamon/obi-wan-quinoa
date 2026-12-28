import { type MouseEvent, useRef } from 'react'
import { NavLink } from 'react-router'
import { settings } from '../settings/settings'
import { CartIcon } from '../shopping/CartIcon'
import { describeCount, ShoppingCount, useShoppingCount } from '../shopping/ShoppingCount'
import { scrollToTop } from './BackToTop'

const LINKS = [
  { to: '/', label: 'Recettes' },
  { to: '/fridge', label: 'Dans mon frigo' },
  { to: '/favorites', label: 'Favoris' },
  { to: '/shopping', label: 'Courses' },
  { to: '/settings', label: 'Réglages' },
]

function useLinks() {
  const { shopping, fridge } = settings.use()
  return LINKS.filter(({ to }) => (shopping || to !== '/shopping') && (fridge || to !== '/fridge'))
}

/** Toucher "Recettes" sur la liste remonte en haut, sans perdre les filtres. */
function onNavigate(event: MouseEvent<HTMLAnchorElement>) {
  const list = import.meta.env.BASE_URL
  if (event.currentTarget.pathname !== list || window.location.pathname !== list) return
  event.preventDefault()
  scrollToTop()
}

/** Sur téléphone, la navigation est dans un menu, sur la liste seulement. */
export function MenuButton({ className = '-ml-2.5' }: { className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)

  return (
    <>
      <button
        type="button"
        aria-label="Menu"
        onClick={() => dialog.current?.showModal()}
        className={`flex size-11 shrink-0 items-center justify-center md:hidden ${className}`}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          className="size-6.5"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        closedby="any"
        aria-label="Menu"
        className="drawer top-0 bottom-0 left-0 m-0 h-full overflow-clip flex-col open:flex max-h-none w-72 max-w-[85vw] bg-surface text-text backdrop:bg-ink/60 [--away:-100%] [view-transition-name:menu]"
      >
        {/* Mêmes marges que `PageHeader` : la croix prend la place du menu, et le nom ne bouge pas. */}
        <div className="drawer-still flex shrink-0 items-center gap-1.5 bg-brand px-4 pt-[calc(var(--safe-top)+0.75rem)] pb-3 text-white">
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => dialog.current?.close()}
            className="-ml-2.5 flex size-11 shrink-0 items-center justify-center"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              className="size-6.5"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <p className="font-semibold text-sun">Obi-Wan Quinoa</p>
        </div>
        <nav
          aria-label="Navigation principale"
          className="flex min-h-0 flex-col overflow-y-auto py-2 pl-(--safe-left) [&>:last-child]:mt-2 [&>:last-child]:border-line [&>:last-child]:border-t"
        >
          {useLinks().map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              state={{ fromParent: true }}
              viewTransition
              onClick={(event) => {
                dialog.current?.close()
                if (to !== '/') return
                // Le menu n'est que sur la liste : "Recettes" remonte en haut, sans perdre les filtres.
                event.preventDefault()
                scrollToTop()
              }}
              className="flex min-h-14 items-center px-4 font-semibold text-lg aria-[current=page]:bg-tint aria-[current=page]:font-bold aria-[current=page]:text-accent"
            >
              {to === '/shopping' ? <ShoppingCount label={label} /> : label}
            </NavLink>
          ))}
        </nav>
      </dialog>
    </>
  )
}

/** Sur téléphone, les courses à un geste, avec ce qu'il reste à prendre. */
export function CartLink() {
  const count = useShoppingCount()
  if (!settings.use().shopping) return null

  return (
    <NavLink
      to="/shopping"
      state={{ fromParent: true }}
      viewTransition
      className="relative -mr-2.5 flex size-11 shrink-0 items-center justify-center md:hidden"
    >
      <CartIcon className="size-6.5" />
      <span className="sr-only">Courses</span>
      {count > 0 && (
        <>
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 min-w-[1.6em] rounded-full bg-sun px-[0.35em] text-center font-bold text-ink text-xs leading-[1.6]"
          >
            {count}
          </span>{' '}
          <span className="sr-only">{describeCount(count)}</span>
        </>
      )}
    </NavLink>
  )
}

/** Navigation du haut, dans le bandeau vert, sur écran large. */
export function TopNav() {
  return (
    <nav
      aria-label="Navigation principale"
      className="hidden gap-5 whitespace-nowrap font-semibold text-[1.0625rem] md:flex lg:gap-7"
    >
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
