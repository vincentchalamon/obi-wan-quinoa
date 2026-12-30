import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { allRecipes } from '../api/recipes'
import { toSearch } from './spoken'
import { canListen, type Heard, listen, stopListening } from './voice'

type Props = {
  value: string
  onSearch: (search: string) => void
  /** Sur téléphone, le menu prend la place de la loupe. */
  hasMenu: boolean
}

const FAILURES = {
  SILENCE: 'Rien entendu. Touchez le micro pour réessayer.',
  DENIED: 'Micro refusé. Autorisez-le dans les réglages du téléphone.',
  FAILED: "La dictée n'a pas marché. Réessayez, ou écrivez.",
}

/** Recherche pendant la frappe, 250 ms après la dernière touche. Dans l'APK, elle se dicte aussi. */
export function SearchField({ value, onSearch, hasMenu }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const timer = useRef<number>(undefined)
  const hasVoice = canListen.use()
  const [listening, setListening] = useState(false)
  const [stopped, setStopped] = useState(false)
  const [failure, setFailure] = useState<keyof typeof FAILURES>()

  // La recherche peut changer ailleurs ("Effacer les filtres"), mais pas sous les doigts.
  const follow = useEffectEvent((value: string) => {
    if (input.current && input.current !== document.activeElement && !listening) input.current.value = value
  })
  useEffect(() => follow(value), [value])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  function search(text: string, delay: number) {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => onSearch(text.trim()), delay)
  }

  const onHeard = useEffectEvent((heard: Heard) => {
    if (!input.current) return
    if (heard.type === 'partial') {
      const text = toSearch(heard.text, allRecipes())
      input.current.value = text
      search(text, 250)
      return
    }
    setListening(false)
    if (heard.type === 'final' && heard.text) {
      const text = toSearch(heard.text, allRecipes())
      input.current.value = text
      search(text, 0)
      return
    }
    input.current.value = value
    if (heard.type === 'failure') setFailure(heard.failure)
    else if (heard.text === '') setFailure('SILENCE')
  })
  useEffect(() => {
    if (listening) return listen(onHeard)
  }, [listening])

  function toggleVoice() {
    if (!input.current) return
    if (!listening) {
      // Sans clavier, et sans l'ancienne recherche : on voit ce qui est entendu.
      input.current.blur()
      input.current.value = ''
      setFailure(undefined)
      setStopped(false)
      setListening(true)
    } else if (!stopped) {
      setStopped(true)
      stopListening()
    } else {
      // Le service vocal ne répond plus : ce qui est déjà écrit reste.
      setListening(false)
      search(input.current.value || value, 0)
      input.current.value ||= value
    }
  }

  // Police agrandie : la place revient au texte. Le micro cède la sienne seulement si le menu est déjà là.
  const narrow = hasMenu ? '@max-[12rem]:pr-3' : ''

  return (
    <search className="block w-full">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          search(input.current?.value ?? '', 0)
          input.current?.blur()
        }}
        className="@container relative"
      >
        <label
          className={`flex h-12 items-center gap-2 rounded-full bg-field pl-3.5 text-text ${hasVoice ? `pr-12 ${narrow}` : 'pr-3'}`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className={`size-5 shrink-0 text-accent ${hasMenu ? 'max-md:invisible' : '@max-[12rem]:hidden'}`}
          >
            <circle cx="9" cy="9" r="6" />
            <path d="M14 14l4 4" />
          </svg>
          <input
            ref={input}
            type="search"
            defaultValue={value}
            onChange={(event) => {
              setListening(false)
              setFailure(undefined)
              search(event.target.value, 250)
            }}
            aria-label="Rechercher une recette"
            placeholder={listening ? 'Je vous écoute...' : 'Titre, ingrédient, contenant'}
            enterKeyHint="search"
            className="min-w-0 grow bg-transparent font-medium placeholder:text-muted placeholder:opacity-100 focus-visible:shadow-none focus-visible:outline-none"
          />
        </label>
        {hasVoice && <VoiceButton listening={listening} hidesWhenNarrow={hasMenu} onClick={toggleVoice} />}
      </form>
      <p role="status" className={failure ? 'px-3.5 pt-2 font-medium' : 'sr-only'}>
        {failure && FAILURES[failure]}
      </p>
    </search>
  )
}

type VoiceButtonProps = { listening: boolean; hidesWhenNarrow: boolean; onClick: () => void }

function VoiceButton({ listening, hidesWhenNarrow, onClick }: VoiceButtonProps) {
  const label = listening ? "Arrêter l'écoute" : 'Dicter la recherche'
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`absolute top-0.5 right-0.5 flex size-11 items-center justify-center rounded-full ${listening ? 'animate-listen bg-sun text-ink motion-reduce:animate-none' : 'text-accent'} ${hidesWhenNarrow ? '@max-[12rem]:hidden' : ''}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-6"
      >
        {listening ? (
          <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" />
        ) : (
          <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
        )}
      </svg>
    </button>
  )
}
