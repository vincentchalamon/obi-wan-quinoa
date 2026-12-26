import { useEffect, useRef } from 'react'

type Props = {
  name: string
  stops: number[]
  /** Absent : aucune limite. */
  value: number | undefined
  /** Un retour à la ligne est gardé. */
  format: (stop: number) => string
  onChange: (value: number | undefined) => void
}

/**
 * Maximum à choisir sur une ligne graduée, colorée jusqu'au cran choisi. À placer dans un `fieldset`.
 * Tous les crans tiennent sur un téléphone ; la ligne ne défile que si le texte est agrandi.
 */
export function Scale({ name, stops, value, format, onChange }: Props) {
  const line = useRef<HTMLDivElement>(null)

  // Le cran choisi peut être hors de vue. Pas de `scrollIntoView` : il ferait aussi défiler le panneau.
  useEffect(() => {
    const element = line.current
    const checked = element?.querySelector<HTMLElement>('label:has(:checked)')
    if (element && checked) element.scrollLeft = checked.offsetLeft - element.clientWidth / 2
  }, [])

  return (
    <div
      ref={line}
      className="relative isolate -mx-4 flex min-w-0 flex-[1_1_100%] overflow-x-auto overscroll-x-contain px-4 pb-1"
    >
      {[...stops, undefined].map((stop, index) => {
        const checked = stop === value
        const reached = value === undefined || (stop !== undefined && stop <= value)
        return (
          <label
            key={stop ?? 'all'}
            className="relative flex min-h-16 min-w-11 flex-1 shrink-0 flex-col items-center gap-1.5 whitespace-pre pt-1.5 text-center leading-tight rounded-xl text-[0.9375rem] has-checked:font-bold has-focus-visible:outline-3 has-focus-visible:outline-sun has-focus-visible:-outline-offset-3"
          >
            {index > 0 && (
              <span
                aria-hidden="true"
                className={`absolute top-[1.125rem] right-1/2 h-1.5 w-full ${reached ? 'bg-accent' : 'bg-line'}`}
              />
            )}
            <span
              aria-hidden="true"
              className="pointer-events-none z-10 flex size-7 items-center justify-center"
            >
              <span
                className={`rounded-full ${checked ? 'size-7 border-8 border-accent bg-ground' : reached ? 'size-4 bg-accent' : 'size-4 border-2 border-control bg-field'}`}
              />
            </span>
            {stop === undefined ? 'Tout' : format(stop)}
            <input
              type="radio"
              name={name}
              checked={checked}
              onChange={() => onChange(stop)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        )
      })}
    </div>
  )
}
