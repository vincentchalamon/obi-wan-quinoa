import { Outlet, useMatch } from 'react-router'
import { TimerDock } from '../cooking/TimerDock'
import { BackToTop } from './BackToTop'
import { BottomNav } from './Nav'

export function Layout() {
  const onList = useMatch('/')

  return (
    <div className="flex min-h-dvh flex-col print:block">
      <div className="grow">
        <Outlet />
      </div>
      <div className="sticky bottom-0 z-10 print:hidden">
        {onList && <BackToTop />}
        <TimerDock />
        <BottomNav />
      </div>
    </div>
  )
}
