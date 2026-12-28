import { Outlet, useMatch } from 'react-router'
import { recipes } from '../api/recipes'
import { TimerDock } from '../cooking/TimerDock'
import { CookBar } from '../recipe/RecipeBars'
import { settings } from '../settings/settings'
import { AddArticle } from '../shopping/AddArticle'
import { BackToTop } from './BackToTop'

export function Layout() {
  const { id } = useMatch('/recipes/:id')?.params ?? {}
  const { shopping } = settings.use()
  const onShopping = useMatch('/shopping') && shopping
  const cookable = recipes.find((recipe) => recipe.id === id)?.id

  return (
    <div className="flex min-h-dvh flex-col print:block">
      <div className="grow">
        <Outlet />
      </div>
      <div className="sticky bottom-0 z-10 print:hidden">
        {cookable && <BackToTop />}
        {onShopping && <AddArticle />}
        <div
          className={`peer not-empty:[view-transition-name:dock] not-empty:shadow-panel rounded-t-3xl bg-brand-deep pr-(--safe-right) pl-(--safe-left) ${cookable ? 'md:not-empty:pb-(--safe-bottom)' : 'not-empty:pb-(--safe-bottom)'}`}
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
