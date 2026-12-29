import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { redirect, useLocation, useNavigate } from 'react-router'
import { ActionBar } from '../app/ActionBar'
import { IconButton } from '../app/IconButton'
import { PageTitle } from '../app/PageTitle'
import { Confirm } from '../app/Sheet'
import { useLeaving } from '../app/useLeaving'
import { useWakeLock } from '../cooking/useWakeLock'
import { formatDuration, parseDuration } from '../recipe/duration'
import { products } from '../recipe/products'
import { formatQuantity } from '../recipe/quantity'
import { TimerIcon } from '../recipe/TimerIcon'
import { settings } from '../settings/settings'
import { readDictation, type Word } from './dictated'
import { canDictate, dictate, stopDictation } from './dictation'
import { type Dictionary, openDictionary } from './dictionary'
import { type Entry, listEntries } from './entries'
import { findGaps } from './heard'
import { parseIngredient } from './ingredient'
import dictionary from './models/words.bin?url'
import { closeImport, importing } from './state'
import { readStep } from './steps'

export const dictateLoader = () => (canDictate.get() ? null : redirect('/'))

const FAILURES = {
  DENIED: 'Micro refusé. Autorisez-le dans les réglages du téléphone.',
  FAILED: "La dictée s'est arrêtée. Ce qui est écrit est gardé.",
}
/** Au-delà, le service vocal ne répondra plus : ce qui est écrit suffit. */
const LATE = 5000
/** Sans un mot au bout de ce temps, le téléphone est sans doute trop loin. */
const DEAF = 8000

const PAUSE = 'M9 6v12M15 6v12'
const MICROPHONE = 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21'

/** On parle, la recette se range : en bas ce qui est entendu, au-dessus ce qui est compris. */
export function DictatePage() {
  const { state } = useLocation()
  const navigate = useNavigate()
  const [words, setWords] = useState<Word[]>([])
  const [live, setLive] = useState<Word[]>([])
  const [caption, setCaption] = useState('')
  const [take, setTake] = useState(1)
  const [status, setStatus] = useState<'LISTENING' | 'PAUSED' | 'ENDING'>('LISTENING')
  const [failure, setFailure] = useState<keyof typeof FAILURES>()
  const [isDeaf, setDeaf] = useState(false)
  const [isWord, setIsWord] = useState<Dictionary>()
  const levels = useRef<number[]>([])
  /** Les derniers mots arrivent juste avant la fin : l'affichage peut ne pas encore les avoir. */
  const heard = useRef<Word[]>([])
  /** Les mots encore incertains : si l'écoute casse, ils valent mieux que rien. */
  const uncertain = useRef<Word[]>([])
  const isDone = useRef(false)
  const button = useRef<HTMLButtonElement>(null)
  const isEmpty = words.length === 0 && live.length === 0
  const leaving = useLeaving('/', () => words.length > 0 && !isDone.current)
  useWakeLock()

  const { answers } = products.use()
  const gaps = findGaps(words, levels.current)
  const draft = readDictation([...words, ...live], answers, gaps, isWord)
  const entries = listEntries(draft, live.at(-1)?.at)
  // Sans les passages perdus.
  const said = (lines: { text: string }[]) => lines.filter(({ text }) => text).length
  const [ingredients, steps] = [said(draft.ingredients), said(draft.steps)]

  /** À chaque phrase : un minuteur, un lien partagé ou Android peuvent quitter cette page sans prévenir. */
  function keep() {
    const gaps = findGaps(heard.current, levels.current)
    const draft = readDictation(heard.current, products.get().answers, gaps, isWord)
    importing.set({ status: 'READY', draft: { ...draft, isDictated: true } })
  }

  const add = useEffectEvent((words: Word[]) => {
    heard.current = [...heard.current, ...words]
    uncertain.current = []
    setLive([])
    setWords(heard.current)
    keep()
  })

  function finish() {
    keep()
    navigate('/import', { replace: true, state, viewTransition: true })
  }

  useEffect(() => {
    fetch(dictionary)
      .then((response) => response.arrayBuffer())
      .then((bits) => setIsWord(() => openDictionary(new Uint8Array(bits))))
      // Sans lui, un mot mal entendu reste écrit tel quel.
      .catch(console.error)
  }, [])

  const onEnd = useEffectEvent((failure?: keyof typeof FAILURES) => {
    if (uncertain.current.length > 0) add(uncertain.current)
    setFailure(failure)
    setStatus('PAUSED')
    if (isDone.current) finish()
  })
  useEffect(() => {
    // Le silence que l'application ajoute devant une reprise.
    if (take > 1) levels.current.push(...Array(15).fill(0))
    return dictate(take > 1, {
      onLevel(level) {
        levels.current.push(level)
        button.current?.style.setProperty('--level', String(Math.min(1, level / 4000)))
      },
      onPartial(text, at) {
        const clean = text.replace(/[?.]$/, '')
        setCaption(clean)
        uncertain.current = clean
          .split(' ')
          .filter(Boolean)
          .map((text, index) => ({ text, at: uncertain.current[index]?.at ?? at }))
        setLive(uncertain.current)
      },
      onWords: (words) => add(words),
      onEnd,
    })
  }, [take])

  useEffect(() => {
    if (status !== 'ENDING') return
    const timer = window.setTimeout(onEnd, LATE)
    return () => window.clearTimeout(timer)
  }, [status])

  const isListening = status === 'LISTENING'
  useEffect(() => {
    if (!isEmpty || !isListening) return setDeaf(false)
    const timer = window.setTimeout(() => setDeaf(true), DEAF)
    return () => window.clearTimeout(timer)
  }, [isEmpty, isListening])

  // Suit la dernière ligne, sauf si l'on est remonté lire.
  const isFollowing = useRef(true)
  useEffect(() => {
    const follow = () => {
      const { scrollHeight, clientHeight, scrollTop } = document.documentElement
      isFollowing.current = scrollHeight - clientHeight - scrollTop < 160
    }
    window.addEventListener('scroll', follow, { passive: true })
    return () => window.removeEventListener('scroll', follow)
  }, [])
  const last = entries.at(-1)?.key
  // biome-ignore lint/correctness/useExhaustiveDependencies: à chaque ligne rangée
  useEffect(() => {
    if (isFollowing.current)
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
  }, [last, entries.length])

  return (
    <div className="flex min-h-dvh flex-col">
      <main className="flex grow flex-col">
        <PageTitle>Dicter une recette</PageTitle>
        <header className="sticky top-0 z-10 bg-brand pt-(--safe-top) text-white">
          <div className="mx-auto max-w-3xl px-4 pt-3 pb-4">
            <h1 className="font-extrabold font-title text-[1.75rem] leading-tight">
              {draft.title || 'Quelle recette ?'}
            </h1>
            <ul className="mt-2 flex flex-wrap gap-2 font-semibold">
              <Pill isMissing={!draft.servings}>
                {draft.servings ? count(draft.servings, 'portion') : 'Portions ?'}
              </Pill>
              <Pill isMissing={ingredients === 0}>
                {ingredients > 0 ? count(ingredients, 'ingrédient') : 'Ingrédients ?'}
              </Pill>
              <Pill isMissing={steps === 0}>{steps > 0 ? count(steps, 'étape') : 'Étapes ?'}</Pill>
            </ul>
          </div>
        </header>
        {entries.length === 0 ? (
          <Help />
        ) : (
          <div className="mx-auto flex w-full max-w-3xl grow flex-col justify-end gap-3 px-4 py-4">
            {group(entries).map((entries) =>
              entries[0]?.kind === 'INGREDIENT' ? (
                <ul key={entries[0].key} className="rounded-2xl bg-panel px-1 py-1 text-xl leading-snug">
                  {entries.map(({ key, text }) => (
                    <Ingredient key={key} text={text} />
                  ))}
                </ul>
              ) : (
                entries.map(({ key, ...entry }) => <Other key={key} {...entry} />)
              ),
            )}
          </div>
        )}
        <ActionBar>
          <div className="w-full">
            <p role="status" className={`font-bold ${failure ? 'text-danger' : 'text-accent'}`}>
              {failure
                ? FAILURES[failure]
                : status === 'PAUSED'
                  ? 'En pause'
                  : status === 'ENDING'
                    ? "J'écris les derniers mots"
                    : isDeaf
                      ? "Je n'entends rien"
                      : "J'écoute"}
            </p>
            {/* Hauteur fixe : les boutons ne bougent pas quand le texte s'allonge. */}
            <p
              className={`flex h-[3.5rem] flex-col justify-end overflow-hidden text-xl leading-[1.75rem] ${live.length > 0 ? 'font-semibold' : 'text-muted'}`}
            >
              <span>
                {failure === 'DENIED'
                  ? 'Puis touchez le micro.'
                  : status === 'PAUSED'
                    ? 'Touchez le micro pour continuer.'
                    : caption || (isDeaf ? 'Rapprochez le téléphone.' : 'Prenez votre temps.')}
              </span>
            </p>
          </div>
          <IconButton label="Abandonner la dictée" path="M6 6l12 12M18 6L6 18" onClick={leaving.ask} />
          <button
            ref={button}
            type="button"
            aria-label={isListening ? "Mettre l'écoute en pause" : "Reprendre l'écoute"}
            disabled={status === 'ENDING'}
            onClick={() => {
              if (isListening) {
                setStatus('ENDING')
                stopDictation()
              } else {
                setFailure(undefined)
                setStatus('LISTENING')
                setTake(take + 1)
              }
            }}
            style={
              isListening
                ? { boxShadow: '0 0 0 calc(3px + 9px * var(--level, 0)) var(--color-sun-track)' }
                : {}
            }
            className="mx-3 my-1 flex size-16 shrink-0 items-center justify-center rounded-full bg-sun text-ink transition-shadow duration-100"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-8"
            >
              <path d={isListening ? PAUSE : MICROPHONE} />
            </svg>
          </button>
          <button
            type="button"
            disabled={isEmpty || status === 'ENDING'}
            onClick={() => {
              isDone.current = true
              if (status === 'PAUSED') return finish()
              setStatus('ENDING')
              stopDictation()
            }}
            className="min-h-14 grow rounded-full bg-accent px-4 font-bold text-ground text-lg disabled:opacity-40 md:grow-0"
          >
            Terminer
          </button>
        </ActionBar>
      </main>
      {leaving.isAsking && (
        <LeaveDictation
          onLeave={() => {
            closeImport()
            leaving.leave()
          }}
          onStay={leaving.stay}
        />
      )}
    </div>
  )
}

/** Refaire une dictée prend des minutes : la perdre demande un accord. */
export function LeaveDictation({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) {
  return (
    <Confirm title="Abandonner la dictée ?" action="Abandonner" onConfirm={onLeave} onClose={onStay}>
      Il faudra redire toute la recette.
    </Confirm>
  )
}

const count = (value: number, name: string) => `${value} ${name}${value > 1 ? 's' : ''}`

/** Ce qui est déjà dit, ce qui ne l'est pas : un aide-mémoire, pas un ordre à suivre. */
function Pill({ isMissing, children }: { isMissing: boolean; children: string }) {
  return (
    <li
      className={`rounded-full border-[1.5px] px-3 py-0.5 ${isMissing ? 'border-brand-line border-dashed text-brand-muted' : 'border-sun bg-sun text-ink'}`}
    >
      {children}
    </li>
  )
}

function Help() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 text-lg leading-snug">
      <p>Lisez votre carnet, ou racontez la recette comme elle vient.</p>
      <ul className="space-y-2">
        {[
          '"Gratin dauphinois, pour cinq"',
          '"Un litre de lait, deux gousses d\'ail"',
          '"Peler les pommes de terre"',
        ].map((text) => (
          <li key={text} className="w-fit rounded-2xl rounded-bl-sm bg-tint px-4 py-2.5 font-semibold">
            {text}
          </li>
        ))}
      </ul>
      <p className="text-muted">
        Un silence n'arrête rien. Une erreur ? Dites "non, 150 grammes" ou "corriger la dernière étape".
      </p>
    </div>
  )
}

function group(entries: Entry[]): Entry[][] {
  const groups: Entry[][] = []
  for (const entry of entries) {
    const last = groups.at(-1)
    if (last && entry.kind === 'INGREDIENT' && last[0]?.kind === 'INGREDIENT') last.push(entry)
    else groups.push([entry])
  }
  return groups
}

function Ingredient({ text }: { text: string }) {
  const { units } = settings.use()
  const { name, precision, quantity } = parseIngredient(text)
  return (
    <li className="grid animate-landed grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 rounded-xl px-3 py-1.5">
      <span className="font-bold">{quantity && formatQuantity(quantity, units)}</span>
      <span>
        {name}
        {precision && <span className="text-panel-muted">, {precision}</span>}
      </span>
    </li>
  )
}

function Other({ kind, text, number }: Omit<Entry, 'key'>) {
  if (kind === 'LOST')
    return (
      <p className="animate-landed rounded-2xl border-2 border-danger border-dashed px-4 py-3 font-semibold text-lg leading-snug">
        Je n'ai pas compris un passage. Redites-le.
      </p>
    )
  const { duration } = readStep(text)
  return (
    <div className="grid animate-landed grid-cols-[2rem_minmax(0,1fr)] rounded-xl px-1 py-1 text-xl leading-snug">
      <span aria-hidden="true" className="font-extrabold font-title text-2xl text-accent leading-7">
        {number}
      </span>
      <span>
        {text}
        {duration && (
          <span className="mt-1 flex items-center gap-2 font-semibold text-base text-muted">
            <TimerIcon />
            {formatDuration(parseDuration(duration))}
          </span>
        )}
      </span>
    </div>
  )
}
