import { type PointerEvent, useRef, useState } from 'react'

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
 * Maximum à choisir sur une ligne graduée. Le curseur suit le doigt, ou un cran se touche. À placer dans un
 * `fieldset`. Police agrandie : seuls les noms des deux bouts sont affichés, le choix est écrit dans le titre.
 */
export function Scale({ name, stops, value, format, onChange }: Props) {
  const all = [...stops, undefined]
  const half = 0.5 / all.length
  const start = useRef<number>(undefined)
  /** Position du doigt, de 0 à 1. */
  const [drag, setDrag] = useState<number>()
  const at = drag ?? all.indexOf(value) / all.length + half

  function follow({ clientX, pointerId, currentTarget }: PointerEvent<HTMLDivElement>) {
    if (start.current === undefined) return
    if (drag === undefined && Math.abs(clientX - start.current) < 6) return
    currentTarget.setPointerCapture(pointerId)
    const { left, width } = currentTarget.getBoundingClientRect()
    const next = Math.min(1 - half, Math.max(half, (clientX - left) / width))
    setDrag(next)
    const stop = all[Math.floor(next * all.length)]
    if (stop !== value) onChange(stop)
  }

  function release() {
    start.current = undefined
    setDrag(undefined)
  }

  return (
    <div
      onPointerDown={({ clientX }) => {
        start.current = clientX
      }}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerCancel={release}
      className="@container relative isolate -mx-2.5 grid flex-[1_1_100%] touch-pan-y select-none auto-cols-fr grid-flow-col pb-1"
    >
      <span
        aria-hidden="true"
        style={{ insetInline: `${half * 100}%` }}
        className="absolute top-[1.125rem] h-1.5 rounded-full bg-line"
      />
      <span
        aria-hidden="true"
        style={{ left: `${half * 100}%`, width: `${(at - half) * 100}%` }}
        className={`absolute top-[1.125rem] h-1.5 rounded-full bg-accent ${drag === undefined ? 'transition-[width] duration-150' : ''}`}
      />
      {all.map((stop, index) => {
        const reached = (index + 0.5) / all.length <= at + 0.001
        return (
          <label
            key={stop ?? 'all'}
            className="relative flex min-h-16 flex-col items-center gap-1.5 whitespace-pre rounded-xl pt-1.5 text-center text-[0.9375rem] leading-tight has-checked:font-bold has-focus-visible:outline-3 has-focus-visible:outline-sun has-focus-visible:-outline-offset-3"
          >
            <span aria-hidden="true" className="flex size-7 items-center justify-center">
              <span
                className={`size-3.5 rounded-full ${reached ? 'bg-accent' : 'border-2 border-control bg-field'}`}
              />
            </span>
            <span className={index > 0 && stop !== undefined ? '@max-[17rem]:sr-only' : ''}>
              {stop === undefined ? 'Tout' : format(stop)}
            </span>
            <input
              type="radio"
              name={name}
              checked={stop === value}
              onChange={() => onChange(stop)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        )
      })}
      <span
        aria-hidden="true"
        style={{ left: `${at * 100}%` }}
        className={`pointer-events-none absolute top-1 -ml-4 size-8 rounded-full border-8 border-accent bg-ground shadow-float ${drag === undefined ? 'transition-[left,scale] duration-150' : 'scale-120'}`}
      />
    </div>
  )
}
