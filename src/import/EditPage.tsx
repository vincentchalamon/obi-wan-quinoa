import { useRef, useState } from 'react'
import { data, type LoaderFunctionArgs, useLoaderData, useLocation, useNavigate } from 'react-router'
import { findMine, removeMine, run, saveMine } from '../api/mine'
import { Confirm } from '../app/Sheet'
import { useLeaving } from '../app/useLeaving'
import { followRecipe, forgetRecipe } from '../cooking/state'
import { favorites } from '../favorites/favorites'
import { DraftEditor } from './DraftEditor'
import { type Draft, toDraft, toMyRecipe } from './draft'

/** `hasNewPhoto` : changée, ou retirée. */
type Kept = Draft & { hasNewPhoto?: boolean }

/**
 * Une recette du catalogue ne se modifie pas. `kept` : des modifications pas encore enregistrées. Un minuteur ouvert,
 * un lien partagé ou Android peuvent faire quitter la page.
 */
export async function editLoader({ params: { id = '' } }: LoaderFunctionArgs) {
  const recipe = findMine(id)
  if (!recipe) throw data(null, { status: 404 })
  const kept = await run<Kept | undefined>('draft', 'readonly', (store) => store.get(id)).catch(
    () => undefined,
  )
  return { recipe, kept }
}

export function EditPage() {
  const { recipe, kept } = useLoaderData<typeof editLoader>()
  const { id, photo } = recipe
  const [initial] = useState(() => toDraft(recipe))
  const [draft, setDraft] = useState<Draft>(
    kept ? { ...kept, photo: kept.hasNewPhoto ? kept.photo : photo } : initial,
  )
  const isBusy = useRef(false)
  const [isDeleting, setDeleting] = useState(false)
  const [failure, setFailure] = useState('')
  const { state } = useLocation()
  const navigate = useNavigate()
  const leaving = useLeaving(
    `/recipes/${id}`,
    () => draft.photo !== photo || JSON.stringify(draft) !== JSON.stringify(initial),
  )

  function change(changes: Partial<Draft>) {
    const changed = { ...draft, ...changes }
    setDraft(changed)
    // La photo d'origine est déjà dans la recette.
    const hasNewPhoto = changed.photo !== photo
    const kept: Kept = { ...changed, photo: hasNewPhoto ? changed.photo : undefined, hasNewPhoto }
    run('draft', 'readwrite', (store) => store.put(kept, id)).catch(console.error)
  }

  const forget = () => run('draft', 'readwrite', (store) => store.delete(id)).catch(console.error)

  async function save() {
    // Un double appui décalerait deux fois les minuteurs.
    if (isBusy.current) return
    isBusy.current = true
    const edited = toMyRecipe(draft, id)
    try {
      await saveMine(edited)
    } catch (error) {
      console.error(error)
      isBusy.current = false
      return setFailure("Enregistrement impossible : il n'y a peut-être plus de place sur l'appareil.")
    }
    followRecipe(
      edited,
      draft.steps.map(({ from }) => from),
    )
    await forget()
    leaving.leave()
  }

  /** Les articles déjà dans la liste de courses restent : ils sont peut-être à acheter pour autre chose. */
  async function remove() {
    if (isBusy.current) return
    isBusy.current = true
    try {
      await removeMine(id)
    } catch (error) {
      console.error(error)
      isBusy.current = false
      setDeleting(false)
      return setFailure('Suppression impossible. Réessayez.')
    }
    forget()
    forgetRecipe(id)
    favorites.set({ recipes: favorites.get().recipes.filter((favorite) => favorite !== id) })
    leaving.allow()
    // La fiche n'existe plus : elle est sautée.
    if (state?.fromList) navigate(-2)
    else navigate('/', { replace: true, viewTransition: true })
  }

  return (
    <>
      <DraftEditor
        heading="Modifier la recette"
        draft={draft}
        onChange={change}
        notice={kept && "Ces modifications n'étaient pas encore enregistrées."}
        close={{ label: 'Fermer', act: () => leaving.ask() }}
        onSave={save}
        failure={
          failure && (
            <p role="alert" className="w-full font-bold text-danger">
              {failure}
            </p>
          )
        }
      >
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className="min-h-13 w-full rounded-full bg-danger px-5 py-2 font-bold text-[1.0625rem] text-ground md:max-w-80"
        >
          Supprimer la recette
        </button>
      </DraftEditor>
      {leaving.isAsking && (
        <Confirm
          title="Abandonner les modifications ?"
          action="Abandonner"
          onConfirm={() => {
            forget()
            leaving.leave()
          }}
          onClose={() => leaving.stay()}
        >
          La recette restera comme avant.
        </Confirm>
      )}
      {isDeleting && (
        <Confirm
          title="Supprimer cette recette ?"
          action="Supprimer"
          cancel="Garder"
          onConfirm={remove}
          onClose={() => setDeleting(false)}
        >
          C'est définitif. Elle quitte aussi vos favoris. Les articles déjà dans vos courses restent.
        </Confirm>
      )}
    </>
  )
}
