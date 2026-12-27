import { Outlet, useMatch } from 'react-router'
import { TimerDock } from '../cooking/TimerDock'
import { UndoBar } from '../shopping/UndoBar'
import { BackToTop } from './BackToTop'
import { BottomNav } from './Nav'

export function Layout() {
  const onList = useMatch('/')
  const onShopping = useMatch('/shopping')
  const onRecipe = useMatch('/recipes/:id')

  return (
    <div className="flex min-h-dvh flex-col print:block">
      <div className="grow">
        <Outlet />
      </div>
      <div className="sticky bottom-0 z-10 print:hidden">
        {onList && <BackToTop />}
        {onShopping && <UndoBar />}
        <div className="not-empty:shadow-panel rounded-t-3xl bg-brand-deep pr-(--safe-right) pl-(--safe-left) md:not-empty:pb-(--safe-bottom)">
          <TimerDock recipeId={onRecipe?.params.id} />
        </div>
        <BottomNav />
      </div>
    </div>
  )
}
