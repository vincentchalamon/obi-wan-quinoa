import type { ReactNode } from 'react'
import { countRecipes } from '../api/recipes'
import type { RecipeQuery } from '../api/types'
import { isNative } from '../app/native'
import { ImportButton } from '../import/ImportButton'
import { settings } from '../settings/settings'
import { clearFilters } from './query'
import { toWebLink } from './webSearch'

type Props = { query: RecipeQuery; onChange: (query: RecipeQuery) => void }

/** Rien dans l'application : d'abord ce que les filtres cachent, sinon Internet. */
export function NoRecipe({ query, onChange }: Props) {
  const { search } = query
  const hidden = countRecipes(clearFilters(query))

  if (!search)
    return (
      <Message text="Aucune recette ne correspond à ces filtres.">
        <button type="button" onClick={() => onChange(clearFilters(query))} className={MAIN}>
          Effacer les filtres
        </button>
        <ImportButton />
      </Message>
    )
  if (hidden > 0)
    return (
      <Message text={`Aucune recette ne correspond à "${search}" avec ces filtres.`}>
        <button type="button" onClick={() => onChange(clearFilters(query))} className={MAIN}>
          {hidden > 1 ? `Voir ${hidden} recettes sans filtre` : 'Voir 1 recette sans filtre'}
        </button>
        <WebLink query={query} className={OTHER} />
      </Message>
    )
  return (
    <Message text={`Aucune recette ne correspond à "${search}".`}>
      <WebLink query={query} className={MAIN} />
      <ImportButton />
    </Message>
  )
}

const MAIN = 'flex min-h-12 items-center gap-2.5 rounded-full bg-sun px-6 font-bold text-ink'
const OTHER =
  'flex min-h-12 items-center gap-2.5 rounded-full border-[1.5px] border-control px-6 font-semibold'

function Message({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-5 pb-6 text-lg">
      <p className="max-w-full">{text}</p>
      {children}
    </div>
  )
}

function WebLink({ query, className }: { query: RecipeQuery; className: string }) {
  const { engine } = settings.use()

  return (
    <>
      <a
        href={toWebLink(query, engine)}
        target="_blank"
        rel="noreferrer"
        aria-describedby="web-hint"
        className={className}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="size-5.5 shrink-0"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18" />
        </svg>
        Chercher sur Internet
      </a>
      <p id="web-hint" className="-mt-2 text-[0.9375rem] text-muted">
        {isNative
          ? 'Pour garder une recette trouvée : touchez Partager, puis Obi-Wan Quinoa.'
          : 'Pour garder une recette trouvée : imprimez la page en PDF, puis importez-la ici.'}
      </p>
    </>
  )
}
