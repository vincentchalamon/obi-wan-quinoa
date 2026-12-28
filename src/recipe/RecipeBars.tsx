import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import type { Recipe } from '../api/types'
import { BackArrow, useBack } from '../app/BackLink'
import { cooking } from '../cooking/state'

export function CookLink({ id, className }: { id: string; className: string }) {
  const { search } = useLocation()
  const session = cooking.use().sessions[id]

  return (
    <Link
      to={{ pathname: `/recipes/${id}/cook`, search }}
      state={{ fromParent: true }}
      viewTransition
      className={`items-center justify-center rounded-full bg-sun py-2 text-center font-bold text-ink ${className}`}
    >
      {session ? `Reprendre à l'étape ${session.step + 1}` : 'Mode cuisine'}
    </Link>
  )
}

/** Sur téléphone, en bas de l'écran : toujours sous le pouce. */
export function CookBar({ id }: { id: string }) {
  return (
    <nav
      aria-label="Cuisiner"
      className="border-line border-t bg-surface pt-2 pr-[max(1rem,var(--safe-right))] pb-[max(0.5rem,var(--safe-bottom))] pl-[max(1rem,var(--safe-left))] md:hidden"
    >
      <CookLink id={id} className="flex min-h-13 w-full text-[1.0625rem]" />
    </nav>
  )
}

type TopBarProps = { recipe: Recipe; back: { to: string; label: string } }

/** Glisse depuis le haut quand le grand titre n'est plus visible. */
export function RecipeTopBar({ recipe: { id, title }, back }: TopBarProps) {
  const [visible, setVisible] = useState(false)
  const onBack = useBack()

  useEffect(() => {
    const heading = document.querySelector('h1')
    if (!heading) return
    const observer = new IntersectionObserver((entries) => {
      // Plusieurs relevés peuvent arriver d'un coup : seul le dernier est à jour.
      const entry = entries.at(-1)
      if (entry) setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0)
    })
    observer.observe(heading)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      inert={!visible}
      className={`fixed inset-x-0 top-0 z-10 bg-brand pt-(--safe-top) text-white transition-[translate,visibility] duration-200 print:hidden ${visible ? '' : 'invisible -translate-y-full'}`}
    >
      <div className="flex min-h-14 items-center pr-[max(1rem,var(--safe-right))] pl-[max(1rem,var(--safe-left))] md:px-16">
        <Link
          to={back.to}
          viewTransition
          onClick={onBack}
          aria-label={back.label}
          className="-ml-2.5 flex size-11 shrink-0 items-center justify-center"
        >
          <BackArrow />
        </Link>
        <span aria-hidden="true" className="mr-3 ml-1 h-6 w-px shrink-0 bg-brand-line/50" />
        <p className="line-clamp-2 min-w-0 grow font-bold text-[1.0625rem] leading-tight">{title}</p>
        <CookLink id={id} className="ml-3 hidden min-h-11 shrink-0 px-5 md:flex" />
      </div>
    </div>
  )
}
