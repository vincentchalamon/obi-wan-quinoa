import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Link, redirect, useBlocker, useLocation, useNavigate } from 'react-router'
import { toRecipe } from '../api/mine'
import { findRecipe } from '../api/recipes'
import { ActionBar } from '../app/ActionBar'
import { IconButton } from '../app/IconButton'
import { useBackButton } from '../app/native'
import { PageTitle } from '../app/PageTitle'
import { Confirm } from '../app/Sheet'
import { products } from '../recipe/products'
import { RecipeView } from '../recipe/RecipePage'
import { DraftEditor } from './DraftEditor'
import { type Draft, findProblem, toMyRecipe } from './draft'
import { LinkField } from './ImportButton'
import { describeSite } from './link'
import { changeDraft, closeImport, type Import, importing, importLink, saveDraft, waiting } from './state'

const isReady = () => importing.get()?.status === 'READY'

export function importLoader() {
  return importing.get() ? null : redirect('/')
}

export function ImportPage() {
  const current = importing.use()
  const { state } = useLocation()
  const navigate = useNavigate()

  function leave() {
    closeImport()
    if (state?.fromParent) navigate(-1)
    else navigate('/', { replace: true })
  }

  if (!current) return null
  if (current.status === 'READY')
    return <Ready key={current.draft.source} draft={current.draft} onLeave={leave} />
  return (
    <div className="flex min-h-dvh flex-col">
      <Status current={current} onLeave={leave} />
      <ActionBar />
    </div>
  )
}

type StatusProps = { current: Exclude<Import, { status: 'READY' }>; onLeave: () => void }

function Status({ current, onLeave }: StatusProps) {
  const { state } = useLocation()

  switch (current.status) {
    case 'READING':
      return <Reading link={current.link} onCancel={onLeave} />
    case 'KNOWN':
      return (
        <Message title="Vous avez déjà cette recette" onClose={onLeave}>
          <p>{findRecipe(current.id)?.title}</p>
          <Link to={`/recipes/${current.id}`} replace state={state} className={MAIN}>
            Voir la recette
          </Link>
        </Message>
      )
    case 'NO_LINK':
      return (
        <Message title="Aucun lien dans ce texte" onClose={onLeave}>
          <LinkField />
        </Message>
      )
    case 'FAILED':
      return <Failed {...current} onClose={onLeave} />
  }
}

/** La fiche, puis sa correction. Rien n'est gardé avant "Enregistrer". */
function Ready({ draft, onLeave }: { draft: Draft; onLeave: () => void }) {
  const [isEditing, setEditing] = useState(false)
  const [isAsking, setAsking] = useState(false)
  const [hasFailed, setFailed] = useState(false)
  const isSaving = useRef(false)
  const next = waiting.use()
  const { state } = useLocation()
  const navigate = useNavigate()
  // Une réponse sur un produit inconnu change les allergènes.
  products.use()

  const blocker = useBlocker(
    ({ historyAction, nextLocation }) =>
      historyAction === 'POP' && isReady() && nextLocation.pathname !== '/import',
  )
  useBackButton(
    useCallback(() => {
      setEditing(false)
      return isEditing
    }, [isEditing]),
  )

  // biome-ignore lint/correctness/useExhaustiveDependencies: changer de vue ramène en haut
  useEffect(() => {
    window.scrollTo(0, 0)
    document.querySelector('h1')?.focus({ preventScroll: true })
  }, [isEditing])

  async function save() {
    if (isSaving.current) return
    isSaving.current = true
    try {
      const id = await saveDraft(draft)
      await navigate(`/recipes/${id}`, { replace: true, state })
      closeImport()
    } catch (error) {
      console.error(error)
      setFailed(true)
    }
    isSaving.current = false
  }

  const failure = hasFailed && (
    <p role="alert" className="w-full font-bold text-danger">
      Enregistrement impossible : il n'y a peut-être plus de place sur l'appareil.
    </p>
  )
  const askToLeave = () => setAsking(true)

  return (
    <>
      {isEditing ? (
        <DraftEditor
          heading="Corriger la recette"
          draft={draft}
          onChange={changeDraft}
          close={{ label: "Abandonner l'import", act: askToLeave }}
          onSave={save}
          failure={failure}
        />
      ) : (
        <>
          <RecipeView
            recipe={toRecipe(toMyRecipe(draft, 'import'))}
            top={
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold">Pas encore enregistrée</p>
                <IconButton label="Abandonner l'import" path="M6 6l12 12M18 6L6 18" onClick={askToLeave} />
              </div>
            }
          />
          <ActionBar>
            {failure}
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="min-h-14 flex-[1_1_8rem] rounded-full border-[1.5px] border-control px-5 font-semibold text-[1.0625rem] md:flex-none md:px-7"
            >
              Corriger
            </button>
            <button
              type="button"
              onClick={() =>
                findProblem(draft, products.get().answers) === undefined ? save() : setEditing(true)
              }
              className="min-h-14 flex-[1_1_8rem] rounded-full bg-accent px-5 font-bold text-ground text-lg md:flex-none md:px-7"
            >
              Enregistrer
            </button>
          </ActionBar>
        </>
      )}
      {(isAsking || blocker.state === 'blocked') && (
        <Confirm
          title="Abandonner l'import ?"
          action="Abandonner"
          onConfirm={() => {
            if (blocker.state !== 'blocked') return onLeave()
            closeImport()
            blocker.proceed()
          }}
          onClose={() => {
            setAsking(false)
            blocker.reset?.()
          }}
        >
          La recette ne sera pas enregistrée.
        </Confirm>
      )}
      {next && (
        <Confirm
          title="Abandonner l'import ?"
          action="Abandonner"
          onConfirm={() => {
            waiting.set(undefined)
            importLink(next)
          }}
          onClose={() => waiting.set(undefined)}
        >
          "{draft.title}" n'est pas enregistrée. Un nouveau lien, de {describeSite(next)}, attend d'être lu.
        </Confirm>
      )}
    </>
  )
}

function Reading({ link, onCancel }: { link: string; onCancel: () => void }) {
  return (
    <main className="flex grow flex-col items-center justify-center gap-6 bg-brand px-4 pt-(--safe-top) pb-(--safe-bottom) text-center text-white">
      <PageTitle>Importer une recette</PageTitle>
      <span
        aria-hidden="true"
        className="size-16 animate-spin rounded-full border-6 border-brand-track border-t-sun"
      />
      <div role="status">
        <h1 tabIndex={-1} className="font-extrabold font-title text-[2rem] leading-tight outline-none">
          Lecture de la recette
        </h1>
        <p className="mt-2 text-brand-muted text-lg">{describeSite(link)}</p>
      </div>
      <button
        type="button"
        onClick={onCancel}
        className="min-h-13 rounded-full border-[1.5px] border-brand-line px-7 font-semibold text-[1.0625rem]"
      >
        Annuler
      </button>
    </main>
  )
}

type FailedProps = { reason: 'OFFLINE' | 'REFUSED' | 'NO_RECIPE'; link: string; onClose: () => void }

function Failed({ reason, link, onClose }: FailedProps) {
  const page = (
    <a href={link} target="_blank" rel="noreferrer" className={MAIN}>
      Ouvrir la page
    </a>
  )
  if (reason === 'OFFLINE')
    return (
      <Message title="La page ne répond pas" onClose={onClose}>
        <p>Vérifiez la connexion, puis réessayez.</p>
        <button type="button" onClick={() => importLink(link)} className={MAIN}>
          Réessayer
        </button>
      </Message>
    )
  if (reason === 'REFUSED')
    return (
      <Message title="Impossible de lire cette page" onClose={onClose}>
        <p>{describeSite(link)} refuse la lecture, ou la page n'existe plus.</p>
        {page}
      </Message>
    )
  return (
    <Message title="Aucune recette dans cette page" onClose={onClose}>
      <p>
        L'application n'y a trouvé ni ingrédients, ni étapes. Vérifiez que le lien mène à une recette, et pas
        à une liste de recettes.
      </p>
      {page}
    </Message>
  )
}

const MAIN = 'flex min-h-13 items-center rounded-full bg-sun px-6.5 font-bold text-[1.0625rem] text-ink'

function Message({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])

  return (
    <main className="grow">
      <PageTitle>{title}</PageTitle>
      <header className="bg-brand pt-(--safe-top) text-white">
        <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 pt-3 pb-7">
          <div className="flex items-center justify-between gap-3">
            <p className="font-semibold text-sun">Importer une recette</p>
            <IconButton label="Fermer" path="M6 6l12 12M18 6L6 18" onClick={onClose} />
          </div>
          <h1
            ref={heading}
            tabIndex={-1}
            className="font-extrabold font-title text-[2.25rem] leading-none outline-none"
          >
            {title}
          </h1>
        </div>
      </header>
      <div className="mx-auto flex max-w-3xl flex-col items-start gap-6 px-4 py-7 text-lg">{children}</div>
    </main>
  )
}
