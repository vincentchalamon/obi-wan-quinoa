import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Link, redirect, useLocation, useNavigate } from 'react-router'
import { toRecipe } from '../api/mine'
import { findRecipe } from '../api/recipes'
import { ActionBar } from '../app/ActionBar'
import { IconButton } from '../app/IconButton'
import { useBackButton } from '../app/native'
import { PageTitle } from '../app/PageTitle'
import { Confirm } from '../app/Sheet'
import { useLeaving } from '../app/useLeaving'
import { products } from '../recipe/products'
import { RecipeView } from '../recipe/RecipePage'
import { DraftEditor } from './DraftEditor'
import { type Draft, findProblem, type ReadingFailure, toMyRecipe } from './draft'
import { FileButtons, LinkField } from './ImportButton'
import { describeSite } from './link'
import { changeDraft, closeImport, type Import, importing, importLink, saveDraft, waiting } from './state'

export function importLoader() {
  return importing.get() ? null : redirect('/')
}

export function ImportPage() {
  const latest = importing.use()
  // Terminé ou abandonné, l'import reste affiché : la page glisserait vide.
  const [current, setCurrent] = useState(latest)
  if (latest && latest !== current) setCurrent(latest)
  const leaving = useLeaving('/', () => importing.get()?.status === 'READY')

  function leave() {
    closeImport()
    leaving.leave()
  }

  if (!current) return null
  if (current.status === 'READY')
    return <Ready key={current.draft.source} draft={current.draft} leaving={leaving} onLeave={leave} />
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
      return <Reading from={current.from} onCancel={onLeave} />
    case 'KNOWN':
      return (
        <Message title="Vous avez déjà cette recette" onClose={onLeave}>
          <p>{findRecipe(current.id)?.title}</p>
          <Link to={`/recipes/${current.id}`} replace viewTransition state={state} className={MAIN}>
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
    case 'SEVERAL':
      return (
        <Message title="Quelle recette importer ?" onClose={onLeave}>
          {current.drafts.map((draft, index) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: deux recettes peuvent porter le même titre, et la liste ne change pas
              key={index}
              type="button"
              onClick={() => importing.set({ status: 'READY', draft })}
              className="min-h-14 w-full rounded-2xl border-[1.5px] border-control px-5 py-3 text-left"
            >
              <span className="block font-bold">{draft.title}</span>
              <span className="text-[0.9375rem] text-muted">
                {draft.ingredients.length} ingrédients, {draft.steps.length} étapes
              </span>
            </button>
          ))}
        </Message>
      )
    case 'UNREAD':
      return (
        <Message title={UNREAD[current.reason].title} onClose={onLeave}>
          <p>{UNREAD[current.reason].text}</p>
          <FileButtons isMain />
        </Message>
      )
    case 'FAILED':
      return <Failed {...current} onClose={onLeave} />
  }
}

const UNREAD: Record<ReadingFailure, { title: string; text: string }> = {
  BROKEN: {
    title: "Impossible d'ouvrir ce fichier",
    text: "Ce n'est pas un PDF, ou il est protégé par un mot de passe.",
  },
  CRASHED: {
    title: 'La lecture a échoué',
    text: 'Vérifiez la connexion, puis réessayez, ou choisissez un autre fichier.',
  },
  MIXED: {
    title: 'Trop de fichiers à la fois',
    text: 'Choisissez un seul PDF, ou seulement des photos.',
  },
  NO_TEXT: {
    title: 'Aucun texte dans ce PDF',
    text: 'Il contient des images de pages. Prenez-les en photo, ou choisissez leurs photos.',
  },
  UNREADABLE_PHOTO: {
    title: 'Impossible de déchiffrer cette recette',
    text: "L'application ne lit que les pages imprimées. Reprenez la photo de plus près, à plat et sans ombre.",
  },
  UNREADABLE: {
    title: 'Impossible de déchiffrer cette recette',
    text: "L'application n'y reconnaît pas assez d'ingrédients ou d'étapes. Vérifiez que le PDF contient bien une recette, en entier.",
  },
}

type ReadyProps = { draft: Draft; leaving: ReturnType<typeof useLeaving>; onLeave: () => void }

/** La fiche, puis sa correction. Un document se relit d'abord. Rien n'est gardé avant "Enregistrer". */
function Ready({ draft, leaving, onLeave }: ReadyProps) {
  const isDocument = !!draft.ignored
  const [isEditing, setEditing] = useState(isDocument)
  const [hasFailed, setFailed] = useState(false)
  const isSaving = useRef(false)
  const next = waiting.use()
  const { state } = useLocation()
  const navigate = useNavigate()
  // Une réponse sur un produit inconnu change les allergènes.
  products.use()

  useBackButton(
    useCallback(() => {
      if (isDocument) return false
      setEditing(false)
      return isEditing
    }, [isDocument, isEditing]),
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
      await navigate(`/recipes/${id}`, { replace: true, state, viewTransition: true })
      closeImport()
    } catch (error) {
      console.error(error)
      setFailed(true)
      isSaving.current = false
    }
  }

  const failure = hasFailed && (
    <p role="alert" className="w-full font-bold text-danger">
      Enregistrement impossible : il n'y a peut-être plus de place sur l'appareil.
    </p>
  )

  return (
    <>
      {isEditing ? (
        <DraftEditor
          heading={isDocument ? 'Relire la recette' : 'Corriger la recette'}
          notice={
            draft.scans
              ? 'Comparez avec la photo : un mot ou une quantité peut être mal lu.'
              : isDocument
                ? 'Comparez avec le document : il peut manquer une ligne.'
                : undefined
          }
          draft={draft}
          onChange={changeDraft}
          close={{ label: "Abandonner l'import", act: () => leaving.ask() }}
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
                <IconButton
                  label="Abandonner l'import"
                  path="M6 6l12 12M18 6L6 18"
                  onClick={() => leaving.ask()}
                />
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
      {leaving.isAsking && (
        <Confirm
          title="Abandonner l'import ?"
          action="Abandonner"
          onConfirm={onLeave}
          onClose={() => leaving.stay()}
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

function Reading({ from, onCancel }: { from: string; onCancel: () => void }) {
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
        <p className="mt-2 break-words text-brand-muted text-lg">{from}</p>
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
        <PrintHelp />
      </Message>
    )
  return (
    <Message title="Aucune recette dans cette page" onClose={onClose}>
      <p>
        L'application n'y a trouvé ni ingrédients, ni étapes. Vérifiez que le lien mène à une recette, et pas
        à une liste de recettes.
      </p>
      {page}
      <PrintHelp />
    </Message>
  )
}

/** Ce que le navigateur affiche, l'application sait presque toujours le lire une fois imprimé. */
function PrintHelp() {
  return (
    <>
      <p>Si la recette s'y affiche : imprimez la page en PDF, puis choisissez-la ici.</p>
      <FileButtons />
    </>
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
