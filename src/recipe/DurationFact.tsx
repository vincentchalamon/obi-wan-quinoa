import { useState } from 'react'
import type { Recipe } from '../api/types'
import { describeDuration, describeParts, formatDuration, totalDuration } from './duration'
import { Icon } from './Fact'

/** Le total, puis son détail d'un geste. Sur papier, tout est écrit : c'est ce que l'import du PDF relit. */
export function DurationFact({ recipe }: { recipe: Recipe }) {
  const [isOpen, setOpen] = useState(false)
  const total = formatDuration(totalDuration(recipe))
  const parts = describeParts(recipe)

  return (
    <>
      <div className="print:hidden">
        <span className="sr-only">Durée : </span>
        {parts.length < 2 ? (
          total
        ) : (
          <>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpen(!isOpen)}
              className="-my-2.5 flex min-h-11 items-center gap-2"
            >
              {total}
              <span className="sr-only">, détail</span>
              <Icon name="unknown" className="size-5" />
            </button>
            {isOpen && (
              <dl className="mt-2 mb-1.5 grid w-fit grid-cols-[auto_auto] gap-x-6 rounded-xl bg-brand-raised px-4 py-2.5 text-base text-white">
                {parts.map(({ name, value }) => (
                  <div key={name} className="col-span-2 grid grid-cols-subgrid">
                    <dt>{name}</dt>
                    <dd className="text-right font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </>
        )}
      </div>
      <div className="hidden print:block">
        {describeDuration(recipe).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </>
  )
}
