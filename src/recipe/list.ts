import { type LoaderFunctionArgs, useLoaderData, useRevalidator } from 'react-router'
import { listRecipes, mine } from '../api/recipes'
import type { RecipeQuery, RecipeSummary } from '../api/types'
import { parseQuery } from './query'

type LoadedList = { query: RecipeQuery; recipes: RecipeSummary[]; pages: number; hasNext: boolean }

/**
 * Dernière liste affichée, avec toutes ses pages. Au retour d'une fiche, elle est réaffichée d'un coup :
 * la page retrouve sa hauteur, donc `ScrollRestoration` retrouve la position.
 */
let current: { key: string; list: LoadedList } | undefined
mine.subscribe(() => {
  current = undefined
})

export async function listLoader({ request }: LoaderFunctionArgs): Promise<LoadedList> {
  const { search, searchParams } = new URL(request.url)
  if (current?.key === search) return current.list

  const query = parseQuery(searchParams)
  const { items, hasNext } = await listRecipes(query, 0)
  const list = { query, recipes: items, pages: 1, hasNext }
  if (!request.signal.aborted) current = { key: search, list }
  return list
}

export function useRecipeList() {
  const list = useLoaderData<typeof listLoader>()
  const { revalidate } = useRevalidator()

  async function loadMore() {
    const { items, hasNext } = await listRecipes(list.query, list.pages)
    // Filtres changés, ou page déjà ajoutée.
    if (current?.list !== list) return
    current.list = { ...list, recipes: [...list.recipes, ...items], pages: list.pages + 1, hasNext }
    await revalidate()
  }

  return { ...list, loadMore }
}
