import { type ChangeEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { data, useNavigate } from 'react-router'
import { countRecipes } from '../api/recipes'
import { ActionBar } from '../app/ActionBar'
import { PageHeader } from '../app/PageHeader'
import { Confirm, closeSheet, Sheet } from '../app/Sheet'
import { openWeb } from '../import/web'
import { parseQuery, toSearchParams } from '../recipe/query'
import { toWebLink } from '../recipe/webSearch'
import { settings } from '../settings/settings'
import { CameraIcon } from './CameraIcon'
import { describeUseBy } from './decide'
import { type DownloadFailure, download, engine, startDownload, stopDownload } from './engine'
import { suggestFoods, toFood } from './foods'
import type { Item } from './items'
import {
  addPhotos,
  clearItems,
  fridge,
  getLastPhoto,
  getThumbnail,
  type Looking,
  lookAtWhole,
  looking,
  nameItem,
  prune,
  removeItem,
} from './state'

/** Sur un appareil qui n'en est pas capable, la page n'existe pas. */
export function fridgeLoader() {
  if (!engine.get().isAvailable) throw data(null, { status: 404 })
  prune()
  return null
}

const withFoods = (foods: string[]) => ({ ...parseQuery(new URLSearchParams()), foods })

export function FridgePage() {
  const { isReady } = engine.use()
  const { items } = fridge.use()
  const current = looking.use()
  const isEmpty = items.length === 0 && !current

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="grow">
        <PageHeader title="Dans mon frigo" />
        {/* Sous l'heure et la batterie, la liste ne défile pas. */}
        <div className="fixed inset-x-0 top-0 z-10 h-(--safe-top) bg-brand" />
        <main className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 pt-5 pb-8 text-lg md:px-16 lg:pt-10">
          {!isReady ? <Download /> : isEmpty ? <Welcome /> : <Products items={items} current={current} />}
        </main>
      </div>
      {isReady ? <Actions items={items} /> : <ActionBar />}
    </div>
  )
}

const MAIN = 'min-h-14 rounded-full bg-accent px-4 md:px-7 font-bold text-[1.0625rem] text-ground'
const OTHER =
  'min-h-14 rounded-full border-[1.5px] border-control px-4 md:px-7 font-semibold text-[1.0625rem]'
const SMALL = 'min-h-11 rounded-full border-[1.5px] border-control px-4 py-1.5 font-semibold text-base'

const FAILURES: Record<DownloadFailure, string> = {
  OFFLINE: 'La connexion a été perdue. Vérifiez-la, puis réessayez : ce qui est déjà téléchargé est gardé.',
  FULL: "Il n'y a plus assez de place sur le téléphone. Libérez-en, puis réessayez.",
  FAILED: 'Le téléchargement a échoué. Réessayez un peu plus tard.',
  STOPPED: 'Le téléchargement est arrêté. Ce qui est déjà téléchargé est gardé.',
}

/** Une seule fois : de quoi reconnaître un produit. */
function Download() {
  const { size } = engine.use()
  const state = download.use()
  const megabytes = Math.round(size / 1_000_000)

  if (state && 'percent' in state)
    return (
      <div className="flex w-full max-w-xl flex-col items-start gap-4">
        <p id="download" className="font-bold">
          Téléchargement : {state.percent}&nbsp;% de {megabytes}&nbsp;Mo
        </p>
        <progress
          aria-labelledby="download"
          max={100}
          value={state.percent}
          className="h-3 w-full appearance-none overflow-hidden rounded-full bg-line [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-accent"
        />
        <button type="button" onClick={stopDownload} className={OTHER}>
          Arrêter
        </button>
      </div>
    )
  return (
    <div className="flex max-w-xl flex-col items-start gap-4">
      <p>Prenez vos produits en photo : l'application les reconnaît, et propose des recettes.</p>
      <p>
        Pour cela, il lui faut deux outils de reconnaissance d'images : l'un repère les produits sur la photo,
        l'autre trouve leur nom. Trop lourds pour être livrés avec l'application, ils se téléchargent une
        seule fois ({megabytes}&nbsp;Mo), de préférence en <span className="whitespace-nowrap">Wi-Fi</span>.
      </p>
      <p>Ensuite, tout se passe sur le téléphone : vos photos n'en sortent pas.</p>
      {state && (
        <p role="alert" className={state.failure === 'STOPPED' ? '' : 'font-bold text-danger'}>
          {FAILURES[state.failure]}
        </p>
      )}
      <button type="button" onClick={startDownload} className={MAIN}>
        {!state
          ? `Télécharger (${megabytes}\u00a0Mo)`
          : state.failure === 'STOPPED'
            ? 'Reprendre le téléchargement'
            : 'Réessayer'}
      </button>
    </div>
  )
}

const TIPS = [
  'Un à trois produits par photo, de près, sans rien devant.',
  'Le nom du produit bien visible, ou son code-barres.',
  'Une photo nette : tenez le téléphone immobile, dans un endroit éclairé.',
  "Une boîte sans étiquette ne se reconnaît pas : vous pourrez écrire ce qu'elle contient.",
]

function Tips() {
  return (
    <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
      {TIPS.map((tip) => (
        <li key={tip}>{tip}</li>
      ))}
    </ul>
  )
}

function Welcome() {
  return (
    <div className="flex max-w-xl flex-col items-start gap-5">
      <p>Prenez vos produits en photo, et voyez quoi cuisiner. Vos photos restent sur le téléphone.</p>
      <h2 className="font-extrabold font-title text-[1.625rem] leading-tight">Pour une bonne photo</h2>
      <Tips />
      <PhotoButton className={OTHER}>Choisir des photos</PhotoButton>
    </div>
  )
}

type PhotoButtonProps = {
  /** Le produit à reprendre. */
  target?: string
  /** Avec l'appareil photo. Sinon, celles du téléphone. */
  isCamera?: boolean
  className: string
  children: ReactNode
}

function PhotoButton({ target, isCamera, className, children }: PhotoButtonProps) {
  const input = useRef<HTMLInputElement>(null)

  function add(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    // La même photo peut être choisie de nouveau.
    event.target.value = ''
    if (files.length === 0) return
    closeSheet(event)
    addPhotos(files, target)
  }

  return (
    <>
      <button type="button" onClick={() => input.current?.click()} className={className}>
        {children}
      </button>
      {isCamera ? (
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={add} />
      ) : (
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={add} />
      )}
    </>
  )
}

/** Au-delà, ce ne sont pas les morceaux d'un seul produit. */
const MANY = 4

function Products({ items, current }: { items: Item[]; current?: Looking }) {
  const [isClearing, setClearing] = useState(false)
  const names = items.flatMap(({ name }) => name ?? [])
  const unknown = items.length - names.length
  const together = items.filter(({ photo }) => photo === getLastPhoto()).length

  return (
    <>
      <p role="status" className="sr-only">
        {current
          ? describeStep(current)
          : [
              names.length > 0 && `Vos produits : ${names.join(', ')}.`,
              unknown > 0 && `${unknown} à préciser.`,
            ]
              .filter(Boolean)
              .join(' ')}
      </p>
      {current && !current.target && <Loader current={current} />}
      {!current && together > 1 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p>
            {together} produits sur cette photo.
            {together > MANY && ' De plus près, un à trois à la fois, ils se reconnaissent mieux.'}
          </p>
          {together <= MANY && (
            <button type="button" onClick={lookAtWhole} className={SMALL}>
              C'est un seul produit
            </button>
          )}
        </div>
      )}
      {items.length > 0 && (
        <ul className="grid w-full grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] gap-x-10 border-line border-b">
          {items.map((item) => (
            <Product key={item.id} item={item} isLooking={current?.target === item.id} />
          ))}
        </ul>
      )}
      {names.length > 0 && countRecipes(withFoods(names)) === 0 && (
        <p>Aucune de vos recettes n'utilise {names.length > 1 ? 'ces produits' : 'ce produit'}.</p>
      )}
      <details className="group w-full max-w-xl">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center font-semibold underline underline-offset-4">
          Conseils pour une bonne photo
        </summary>
        <div className="pt-2 pb-1">
          <Tips />
        </div>
      </details>
      <div className="flex flex-wrap gap-3">
        <PhotoButton className={SMALL}>Choisir des photos</PhotoButton>
        {items.length > 0 && !current && (
          <button type="button" onClick={() => setClearing(true)} className={SMALL}>
            Tout retirer
          </button>
        )}
      </div>
      {isClearing && (
        <Confirm
          title="Tout retirer ?"
          action="Tout retirer"
          cancel="Garder"
          onConfirm={() => {
            setClearing(false)
            clearItems()
          }}
          onClose={() => setClearing(false)}
        >
          Il faudra reprendre vos produits en photo.
        </Confirm>
      )}
    </>
  )
}

function describeStep({ food, foods = 1 }: Looking): string {
  if (!food) return 'Recherche des produits...'
  return foods > 1 ? `Produit ${food} sur ${foods}...` : 'Lecture du produit...'
}

const SPINNER = 'shrink-0 animate-spin rounded-full border-brand-track border-t-sun'

/** La photo, pendant qu'elle est analysée. */
function Loader({ current }: { current: Looking }) {
  const { image, photo, photos } = current
  const card = useRef<HTMLDivElement>(null)

  // La liste peut être longue : la suite se passe en haut.
  useEffect(() => {
    card.current?.scrollIntoView({ block: 'center' })
  }, [])

  return (
    <div
      ref={card}
      aria-hidden="true"
      className="relative flex min-h-52 w-full max-w-xl flex-col items-center justify-center gap-4 overflow-hidden rounded-3xl bg-ink p-5 text-center text-white"
    >
      <img src={image} alt="" className="absolute inset-0 size-full object-cover opacity-30" />
      <span className={`relative size-14 border-6 ${SPINNER}`} />
      <p className="relative font-bold text-xl">
        {describeStep(current)}
        {photos > 1 && (
          <span className="block font-semibold text-base">
            Photo {photo} sur {photos}
          </span>
        )}
      </p>
    </div>
  )
}

const ADVICE: Record<Item['advice'], string> = {
  DARK: 'La photo est trop sombre : rapprochez-vous de la lumière.',
  BLURRED: 'La photo est floue : tenez le téléphone immobile, un peu plus loin.',
  BAD_CODE: 'Le code-barres est illisible : montrez-le à plat, sans reflet.',
  CROWDED: 'Prenez le produit seul, de plus près.',
  HIDDEN: 'Quelque chose gêne peut-être : montrez le côté où son nom est écrit, sans rien devant.',
  UNREADABLE: "Impossible d'analyser la photo : reprenez-la.",
}

function Product({ item, isLooking }: { item: Item; isLooking: boolean }) {
  const { id, name, names, advice, useBy } = item
  const [isNaming, setNaming] = useState(false)
  const thumbnail = getThumbnail(id)
  const count = name ? countRecipes(withFoods([name])) : 0
  const title = name ?? (names.length > 0 ? 'Lequel ?' : 'Produit non reconnu')

  return (
    <li className="flex flex-wrap items-start gap-3.5 border-line border-t py-3.5">
      <span className="relative flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-tint text-accent">
        {thumbnail ? (
          <img src={thumbnail} alt="" className="size-full object-cover" />
        ) : (
          <CameraIcon className="size-8" />
        )}
        {isLooking && (
          <span className="absolute inset-0 flex items-center justify-center bg-ink/75">
            <span className={`size-9 border-4 ${SPINNER}`} />
          </span>
        )}
      </span>
      <div className="flex min-w-0 flex-[1_1_12rem] flex-col gap-2.5">
        <div className="flex min-h-11 items-start gap-1">
          <div className="min-w-0 grow pt-1.5">
            <h2 className="font-bold leading-tight first-letter:uppercase">{title}</h2>
            {name && (
              <p className="text-[0.9375rem] text-muted">
                {count > 1 ? `${count} recettes` : count === 1 ? '1 recette' : 'Aucune recette'}
              </p>
            )}
            {name && describeUseBy(useBy) && <p className="text-[0.9375rem]">{describeUseBy(useBy)}</p>}
            {name && advice === 'UNREADABLE' && <p className="text-[0.9375rem]">{ADVICE[advice]}</p>}
          </div>
          {name && (
            <SmallIcon
              label={`Corriger : ${name}`}
              path="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"
              onClick={() => setNaming(true)}
            />
          )}
          <SmallIcon
            label={`Retirer : ${name ?? 'produit non reconnu'}`}
            path="M7 7l10 10M17 7L7 17"
            onClick={() => removeItem(id)}
          />
        </div>
        {!name && (
          <>
            {(names.length === 0 || advice === 'UNREADABLE') && (
              <p className="text-[0.9375rem] text-muted">{ADVICE[advice]}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {names.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => nameItem(id, choice)}
                  className="min-h-11 rounded-full bg-accent px-4 py-1.5 font-bold text-base text-ground first-letter:uppercase"
                >
                  {choice}
                </button>
              ))}
              {names.length === 0 && (
                <PhotoButton target={id} isCamera className={SMALL}>
                  Reprendre la photo
                </PhotoButton>
              )}
              <button type="button" onClick={() => setNaming(true)} className={SMALL}>
                {names.length > 0 ? 'Autre...' : 'Écrire son nom'}
              </button>
            </div>
          </>
        )}
      </div>
      {isNaming && <NameSheet item={item} onClose={() => setNaming(false)} />}
    </li>
  )
}

function SmallIcon({ label, path, onClick }: { label: string; path: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-11 shrink-0 items-center justify-center text-muted last:-mr-2.5"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-5.5"
      >
        <path d={path} />
      </svg>
    </button>
  )
}

/** Les réponses proches, le nom à écrire, ou une autre photo. */
function NameSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const { id, name, names } = item
  const [text, setText] = useState('')
  const written = text.trim()
  const choices = written ? suggestFoods(written) : names.filter((other) => other !== name)

  return (
    <Sheet title="Quel est ce produit ?" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!written) return
          closeSheet(event)
          nameItem(id, toFood(written))
        }}
        className="flex flex-col gap-4"
      >
        <label className="flex flex-col gap-2">
          <span className="font-bold text-lg">Son nom</span>
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            enterKeyHint="done"
            autoComplete="off"
            className="min-h-14 w-full min-w-0 rounded-2xl border-[1.5px] border-control bg-field px-4 text-lg"
          />
        </label>
        {choices.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {choices.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={(event) => {
                  closeSheet(event)
                  nameItem(id, choice)
                }}
                className={`first-letter:uppercase ${SMALL}`}
              >
                {choice}
              </button>
            ))}
          </div>
        )}
        <button type="submit" aria-disabled={!written} className={`${MAIN} aria-disabled:opacity-40`}>
          Valider
        </button>
      </form>
      <div className="flex flex-col gap-3 border-line border-t pt-5">
        {!name && <p className="text-muted">{ADVICE[item.advice]}</p>}
        <PhotoButton target={id} isCamera className={OTHER}>
          Reprendre la photo
        </PhotoButton>
      </div>
    </Sheet>
  )
}

function Actions({ items }: { items: Item[] }) {
  const navigate = useNavigate()
  const names = items.flatMap(({ name }) => name ?? [])
  const query = withFoods(names)
  const count = countRecipes(query)
  const list = `/?${toSearchParams(query)}`

  /** Les pages web s'ouvrent sur la liste, qui dit alors qu'aucune recette ne correspond. */
  function search() {
    openWeb(toWebLink(query, settings.get().engine))
    navigate(list)
  }

  if (names.length === 0)
    return (
      <ActionBar>
        <PhotoButton isCamera className={`${MAIN} grow md:grow-0`}>
          Prendre une photo
        </PhotoButton>
      </ActionBar>
    )
  return (
    <ActionBar>
      <PhotoButton isCamera className={`${OTHER} flex-[1_1_7rem] md:flex-none`}>
        Autre photo
      </PhotoButton>
      <button
        type="button"
        onClick={count > 0 ? () => navigate(list, { viewTransition: true }) : search}
        className={`${MAIN} flex-[2_1_9.5rem] md:flex-none`}
      >
        {count === 0 ? 'Chercher sur Internet' : count === 1 ? 'Voir 1 recette' : `Voir ${count} recettes`}
      </button>
    </ActionBar>
  )
}
