import { useState } from 'react'
import { data, type LoaderFunctionArgs, useLoaderData, useLocation, useNavigate } from 'react-router'
import { findMine, type MyRecipe, removeMine, saveMine } from '../api/mine'
import { Confirm } from '../app/Sheet'
import { useLeaving } from '../app/useLeaving'
import { followRecipe, forgetRecipe } from '../cooking/state'
import { favorites } from '../favorites/favorites'
import { DraftEditor } from './DraftEditor'
import { toDraft, toMyRecipe } from './draft'

/** Une recette du catalogue ne se modifie pas. */
export function editLoader({ params: { id = '' } }: LoaderFunctionArgs): MyRecipe {
  const recipe = findMine(id)
  if (!recipe) throw data(null, { status: 404 })
  return recipe
}

export function EditPage() {
  const recipe = useLoaderData<typeof editLoader>()
  const { id } = recipe
  const [initial] = useState(() => toDraft(recipe))
  const [draft, setDraft] = useState(initial)
  const [isDeleting, setDeleting] = useState(false)
  const [failure, setFailure] = useState('')
  const { state } = useLocation()
  const navigate = useNavigate()
  const leaving = useLeaving(`/recipes/${id}`, () => JSON.stringify(draft) !== JSON.stringify(initial))

  async function save() {
    const edited = toMyRecipe(draft, id)
    try {
      await saveMine(edited)
    } catch (error) {
      console.error(error)
      return setFailure("Enregistrement impossible : il n'y a peut-être plus de place sur l'appareil.")
    }
    followRecipe(
      edited,
      draft.steps.map(({ from }) => from),
    )
    leaving.leave()
  }

  /** Les articles déjà dans la liste de courses restent : ils sont peut-être à acheter pour autre chose. */
  async function remove() {
    try {
      await removeMine(id)
    } catch (error) {
      console.error(error)
      setDeleting(false)
      return setFailure('Suppression impossible. Réessayez.')
    }
    forgetRecipe(id)
    favorites.set({ recipes: favorites.get().recipes.filter((favorite) => favorite !== id) })
    leaving.allow()
    // La fiche n'existe plus : elle est sautée.
    if (state?.fromList) navigate(-2)
    else navigate('/', { replace: true })
  }

  return (
    <>
      <DraftEditor
        heading="Modifier la recette"
        draft={draft}
        onChange={(changes) => setDraft({ ...draft, ...changes })}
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
          className="min-h-12 rounded-full border-[1.5px] border-danger px-5 font-semibold text-danger"
        >
          Supprimer la recette
        </button>
      </DraftEditor>
      {leaving.isAsking && (
        <Confirm
          title="Abandonner les modifications ?"
          action="Abandonner"
          onConfirm={() => leaving.leave()}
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
