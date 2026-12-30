import type { ReactNode } from 'react'
import { TimerDock } from '../cooking/TimerDock'

/** Bas d'une page sans navigation : minuteurs et recettes en cours, puis les boutons de la page, s'il y en a. */
export function ActionBar({ children }: { children?: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10">
      <div className="rounded-t-3xl bg-brand-deep pr-(--safe-right) pl-(--safe-left) not-empty:shadow-panel not-empty:[view-transition-name:dock]">
        <TimerDock />
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-3 border-line border-t bg-surface px-4 pt-3 pb-[calc(var(--safe-bottom)+1rem)] md:justify-end md:px-16">
          {children}
        </div>
      )}
    </div>
  )
}
