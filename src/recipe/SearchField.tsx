import { type ReactNode, useEffect, useRef } from 'react'

type Props = {
  value: string
  onSearch: (search: string) => void
  /** Sur téléphone, prend la place de la loupe. */
  menu?: ReactNode
}

/** Recherche pendant la frappe, 250 ms après la dernière touche. */
export function SearchField({ value, onSearch, menu }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const timer = useRef<number>(undefined)

  // La recherche peut changer ailleurs ("Effacer les filtres"), mais pas sous les doigts.
  useEffect(() => {
    if (input.current && input.current !== document.activeElement) input.current.value = value
  }, [value])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function search(text: string, delay: number) {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => onSearch(text.trim()), delay)
  }

  return (
    <search className="relative w-full min-w-0 md:max-w-125 md:grow">
      {menu}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          search(input.current?.value ?? '', 0)
          input.current?.blur()
        }}
      >
        <label className="flex h-12 items-center gap-2 rounded-full bg-field pr-3 pl-3.5 text-text">
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className={`size-5 shrink-0 text-accent ${menu ? 'max-md:invisible' : ''}`}
          >
            <circle cx="9" cy="9" r="6" />
            <path d="M14 14l4 4" />
          </svg>
          <input
            ref={input}
            type="search"
            defaultValue={value}
            onChange={(event) => search(event.target.value, 250)}
            aria-label="Rechercher une recette"
            placeholder="Titre, ingrédient, contenant"
            enterKeyHint="search"
            className="min-w-0 grow bg-transparent font-medium placeholder:text-muted placeholder:opacity-100 focus-visible:shadow-none focus-visible:outline-none"
          />
        </label>
      </form>
    </search>
  )
}
