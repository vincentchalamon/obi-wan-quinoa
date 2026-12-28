import { Outlet, useMatch } from 'react-router'
import { findRecipe } from '../api/recipes'
import { TimerDock } from '../cooking/TimerDock'
import { ImportButton } from '../import/ImportButton'
import { web } from '../import/web'
import { CookBar } from '../recipe/RecipeBars'
import { settings } from '../settings/settings'
import { AddArticle } from '../shopping/AddArticle'
import { BackToTop } from './BackToTop'

export function Layout() {
  const { id } = useMatch('/recipes/:id')?.params ?? {}
  const { shopping } = settings.use()
  const onList = useMatch('/')
  const onShopping = useMatch('/shopping') && shopping
  const cookable = id && findRecipe(id)?.id
  // La page web a ses propres minuteurs, par-dessus : un seul des deux reste en place d'une page à l'autre.
  const isCovered = !!web.use()

  return (
    <div className="flex min-h-dvh flex-col print:block">
      <div className="grow">
        <Outlet />
      </div>
      <div className="sticky bottom-0 z-10 print:hidden">
        {/* Côte à côte : empilés, ils cacheraient les croix des courses. */}
        <div className="absolute right-4 bottom-full mb-4 flex gap-3">
          {(onList || cookable || onShopping) && <BackToTop screens={onShopping ? 1 : 2} />}
          {onList && <ImportButton floating />}
          {onShopping && <AddArticle />}
        </div>
        <div
          className={`peer ${isCovered ? '' : 'not-empty:[view-transition-name:dock]'} not-empty:shadow-panel rounded-t-3xl bg-brand-deep pr-(--safe-right) pl-(--safe-left) ${cookable ? 'md:not-empty:pb-(--safe-bottom)' : 'not-empty:pb-(--safe-bottom)'}`}
        >
          <TimerDock recipeId={id} />
        </div>
        {/* Sous les boutons du téléphone, rien ne défile et rien n'est posé. "Mode cuisine" a déjà sa marge. */}
        <div
          className={`h-(--safe-bottom) bg-ground peer-not-empty:hidden ${cookable ? 'max-md:hidden' : ''}`}
        />
        {cookable && <CookBar id={cookable} />}
      </div>
    </div>
  )
}
