import { isPwa } from '../app/pwa'
import { createValue } from '../app/store'
import { readRecipe } from '../recipe/allergens'
import { products } from '../recipe/products'
import { mine } from './recipes'
import { type Recipe, SEASONS } from './types'

/*
 * Recettes importées, gardées sur l'appareil avec leur photo. `localStorage` est trop petit pour des photos, et
 * ignore un stockage plein : ici, l'échec remonte jusqu'à l'écran.
 */

/** Une recette d'un format plus récent est ignorée, pas effacée. */
const FORMAT = 1

/** Ce que l'utilisateur a importé. Allergènes et régimes se déduisent à l'ouverture : la table s'améliore. */
export type MyRecipe = Pick<
  Recipe,
  'id' | 'title' | 'type' | 'servings' | 'calories' | 'duration' | 'ingredients' | 'steps'
> & { source?: string; photo?: Blob }

type Stored = MyRecipe & { format: number; addedAt: number }

let stored: Stored[] = []
const images = new Map<Blob, string>()

/** La lecture a échoué : la liste ne montre que le catalogue. */
export const unreadable = createValue(false)

/** À attendre avant le premier affichage. */
export async function loadMine() {
  try {
    const all = await run<Stored[]>('recipes', 'readonly', (store) => store.getAll())
    stored = all.filter(isReadable).sort((a, b) => b.addedAt - a.addedAt)
    publish()
  } catch (error) {
    console.error(error)
    unreadable.set(true)
  }
  products.subscribe(publish)
}

export function findMine(id: string): MyRecipe | undefined {
  return stored.find((recipe) => recipe.id === id)
}

/** Définitif. */
export async function removeMine(id: string) {
  await run('recipes', 'readwrite', (store) => store.delete(id))
  stored = stored.filter((recipe) => recipe.id !== id)
  publish()
}

/** Échoue si le stockage est plein. */
export async function saveMine(recipe: MyRecipe) {
  const old = stored.find(({ id }) => id === recipe.id)
  const saved = { ...recipe, format: FORMAT, addedAt: old?.addedAt ?? Date.now() }
  await run('recipes', 'readwrite', (store) => store.put(saved))
  stored = old ? stored.map((other) => (other === old ? saved : other)) : [saved, ...stored]
  publish()
  // Sans cet accord, un navigateur peut effacer les données d'un site peu visité.
  if (isPwa) navigator.storage?.persist?.().catch(console.error)
}

function publish() {
  mine.set(stored.map(toRecipe))
}

export function toRecipe({ source, photo, ...recipe }: MyRecipe): Recipe {
  const { allergens, diets, unknown } = readRecipe(recipe.ingredients, products.get().answers)
  return {
    ...recipe,
    allergens,
    diets,
    seasons: [...SEASONS],
    recommended: false,
    image: photo && toImage(photo),
    mine: { source, unknown },
  }
}

function toImage(photo: Blob): string {
  const image = images.get(photo) ?? URL.createObjectURL(photo)
  images.set(photo, image)
  return image
}

/** Une recette abîmée est ignorée, sans bloquer les autres. */
function isReadable({ id, format, title, ingredients, steps }: Stored): boolean {
  return (
    format <= FORMAT &&
    [id, title].every((text) => typeof text === 'string') &&
    Array.isArray(ingredients) &&
    ingredients.every((ingredient) => typeof ingredient?.name === 'string') &&
    Array.isArray(steps) &&
    steps.every((step) => typeof step?.text === 'string')
  )
}

/**
 * Ouverte à chaque fois : iOS coupe une connexion restée ouverte en arrière-plan. Une base muette échoue, sans
 * bloquer l'application.
 */
export async function run<T>(
  name: 'recipes' | 'draft',
  mode: IDBTransactionMode,
  act: (store: IDBObjectStore) => IDBRequest,
): Promise<T> {
  const database = await open()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(name, mode)
      const request = act(transaction.objectStore(name))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    database.close()
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('quinoa', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('recipes', { keyPath: 'id' })
      request.result.createObjectStore('draft')
    }
    const timeout = setTimeout(reject, 2000, new Error('IndexedDB ne répond pas'))
    request.onsuccess = () => {
      clearTimeout(timeout)
      resolve(request.result)
    }
    request.onerror = () => {
      clearTimeout(timeout)
      reject(request.error)
    }
  })
}
