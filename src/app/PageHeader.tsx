import { Link } from 'react-router'
import { BackArrow, useBack } from './BackLink'
import { CartLink, MenuButton, TopNav } from './Nav'
import { PageTitle } from './PageTitle'

type Props = {
  title: string
  documentTitle?: string
  /** La liste : elle seule a le menu et le panier. Les autres pages ont une flèche de retour. */
  home?: boolean
  /** Le menu est ailleurs. */
  hideMenu?: boolean
}

/** Bandeau vert en tête de page : menu ou retour, ou navigation sur écran large, puis titre. */
export function PageHeader({ title, documentTitle = title, home, hideMenu }: Props) {
  return (
    <header className="bg-brand pt-(--safe-top) text-white">
      <PageTitle>{documentTitle}</PageTitle>
      <div
        className={`mx-auto flex max-w-7xl flex-col gap-4 px-4 pt-3 md:gap-6 md:px-16 ${home ? 'pb-2' : 'pb-6 md:pb-9'}`}
      >
        <div className="flex items-center justify-between gap-8">
          <div className="flex min-w-0 items-center gap-1.5">
            {home && <MenuButton className={`-ml-2.5 ${hideMenu ? 'invisible' : ''}`} />}
            {!home && <Back />}
            <Link
              to="/"
              className={`min-h-11 items-center font-semibold text-sun ${home ? 'flex' : 'hidden md:flex'}`}
            >
              Obi-Wan Quinoa
            </Link>
          </div>
          <TopNav />
          {home && <CartLink />}
        </div>
        <h1
          tabIndex={-1}
          className="outline-none font-extrabold font-title text-[min(2.625rem,19vw)] leading-none tracking-tight md:text-[clamp(3rem,6.2vw,5rem)]"
        >
          {title}
        </h1>
      </div>
    </header>
  )
}

/** Sur téléphone : vers l'écran précédent, ou la liste s'il n'y en a pas. La flèche est à la place du menu. */
function Back() {
  return (
    <Link to="/" viewTransition onClick={useBack()} className="flex min-w-0 items-center gap-1.5 md:hidden">
      <span className="-ml-2.5 flex size-11 shrink-0 items-center justify-center">
        <BackArrow />
      </span>
      <span className="sr-only">Retour, </span>
      <span className="font-semibold text-sun">Obi-Wan Quinoa</span>
    </Link>
  )
}
