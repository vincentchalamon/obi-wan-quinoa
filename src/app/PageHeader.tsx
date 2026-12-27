import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CartLink, MenuButton, TopNav } from './Nav'
import { PageTitle } from './PageTitle'

type Props = {
  title: string
  documentTitle?: string
  /** Le vert continue dessous. */
  flat?: boolean
  /** Le menu est ailleurs. */
  hideMenu?: boolean
  children?: ReactNode
}

/** Bandeau vert en tête de page : menu et panier, ou navigation sur écran large, puis titre. */
export function PageHeader({ title, documentTitle = title, flat, hideMenu, children }: Props) {
  return (
    <header className="bg-brand pt-(--safe-top) text-white">
      <PageTitle>{documentTitle}</PageTitle>
      <div
        className={`mx-auto flex max-w-7xl flex-col gap-4 px-4 pt-3 md:gap-6 md:px-16 ${flat ? 'pb-2' : 'pb-6 md:pb-9'}`}
      >
        <div className="flex items-center justify-between gap-8">
          <div className="flex min-w-0 items-center gap-1.5">
            <MenuButton className={`-ml-2.5 ${hideMenu ? 'invisible' : ''}`} />
            <Link to="/" className="flex min-h-11 items-center font-semibold text-sun">
              Obi-Wan Quinoa
            </Link>
          </div>
          <TopNav />
          <CartLink />
        </div>
        <h1
          tabIndex={-1}
          className="outline-none font-extrabold font-title text-[min(2.625rem,19vw)] leading-none tracking-tight md:text-[clamp(3rem,6.2vw,5rem)]"
        >
          {title}
        </h1>
        {children}
      </div>
    </header>
  )
}
