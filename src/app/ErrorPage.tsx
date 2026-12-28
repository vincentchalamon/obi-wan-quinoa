import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { PageHeader } from './PageHeader'

/** Adresse inconnue (route `*` ou 404 d'un loader), ou erreur inattendue. */
export function ErrorPage() {
  const error = useRouteError()
  const notFound = error == null || (isRouteErrorResponse(error) && error.status === 404)

  return (
    <>
      <PageHeader title={notFound ? 'Page introuvable' : 'Oups'} />
      <main className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-8 text-lg md:px-16">
        <p>
          {notFound
            ? "Cette page n'existe pas, ou n'existe plus."
            : "Quelque chose s'est mal passé. Fermez l'application, puis rouvrez-la."}
        </p>
        <Link
          to="/"
          viewTransition
          className="flex min-h-12 items-center rounded-full bg-sun px-6 font-bold text-ink"
        >
          Voir les recettes
        </Link>
      </main>
    </>
  )
}
