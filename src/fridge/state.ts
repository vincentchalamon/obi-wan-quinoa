import { createStore, createValue } from '../app/store'
import { decide, type Knowledge, MIN_LIGHT, MIN_SHARPNESS, type View } from './decide'
import { look } from './engine'
import { type Item, merge } from './items'
import { getKnowledge } from './knowledge'
import { drawPhoto, drawThumbnail, toBase64 } from './photo'

/** Demain, le frigo aura changé. */
const KEPT = 4 * 60 * 60 * 1000

export const fridge = createStore('fridge', { items: [] as Item[], touchedAt: 0 })

/** En mémoire seulement : `localStorage` est dans la sauvegarde du téléphone, et une photo n'en sort jamais. */
const pictures = new Map<string, { thumbnail: string; views: View[] }>()
export const getThumbnail = (id: string) => pictures.get(id)?.thumbnail

/** La dernière photo analysée, pour la relire en entier. */
let last: { id: string; file: Blob } | undefined
export const getLastPhoto = () => last?.id

export type Looking = {
  image: string
  photo: number
  photos: number
  /** Le produit repris en photo. */
  target?: string
  food?: number
  foods?: number
}
export const looking = createValue<Looking | undefined>(undefined)

function change(items: Item[]) {
  fridge.set({ items: merge(items), touchedAt: Date.now() })
}

/** Oublie les produits d'hier, et ceux à préciser dont la photo a disparu : Android a fermé l'application. */
export function prune() {
  const { items, touchedAt } = fridge.get()
  const isOld = Date.now() - touchedAt > KEPT
  const kept = isOld ? [] : items.filter(({ id, name }) => name || pictures.has(id))
  if (kept.length < items.length) fridge.set({ items: kept })
}

export function nameItem(id: string, name: string) {
  change(fridge.get().items.map((item) => (item.id === id ? { ...item, name } : item)))
}

export function removeItem(id: string) {
  pictures.delete(id)
  change(fridge.get().items.filter((item) => item.id !== id))
}

export function clearItems() {
  pictures.clear()
  last = undefined
  change([])
}

/** `target` : la même chose, mieux prise. `whole` : la photo déjà analysée ne montre qu'un produit. */
type Job = { file: Blob; target?: string; whole?: string }

let jobs: Job[] = []

export function addPhotos(files: Blob[], target?: string) {
  return run(files.map((file) => ({ file, target })))
}

export function lookAtWhole() {
  if (last) run([{ file: last.file, whole: last.id }])
}

/** L'une après l'autre. Une photo peut s'ajouter pendant l'analyse, qui continue même si on quitte la page. */
async function run(added: Job[]) {
  jobs.push(...added)
  const current = looking.get()
  if (current) return looking.set({ ...current, photos: jobs.length })
  for (const [index, job] of jobs.entries()) {
    const image = URL.createObjectURL(job.file)
    looking.set({ image, photo: index + 1, photos: jobs.length, target: job.target })
    await analyse(job).catch((error) => {
      console.error(error)
      fail(job)
    })
    URL.revokeObjectURL(image)
  }
  jobs = []
  looking.set(undefined)
}

async function analyse({ file, target, whole }: Job) {
  const knowledge = getKnowledge()
  const photo = await drawPhoto(file)
  const foods = await look(toBase64(photo), !!whole, (progress) => {
    const current = looking.get()
    if (current) looking.set({ ...current, ...progress })
  })
  const found = foods.map(({ box, ...food }) => ({
    size: box[2] * box[3],
    thumbnail: drawThumbnail(photo, box),
    view: { ...food, others: foods.length - 1 },
  }))
  if (target) {
    const [largest] = found.sort((a, b) => b.size - a.size)
    if (largest) complete(target, largest.view, largest.thumbnail, await knowledge)
    return
  }
  last = { id: crypto.randomUUID(), file }
  const items: Item[] = []
  for (const { view, thumbnail } of found) {
    const id = crypto.randomUUID()
    pictures.set(id, { thumbnail, views: [view] })
    items.push({ id, photo: last.id, ...answer([view], await knowledge) })
  }
  change([...items, ...fridge.get().items.filter((item) => !whole || item.photo !== whole)])
}

/** Les deux photos se complètent, sauf si la première était ratée, ou mal comprise. */
function complete(id: string, view: View, thumbnail: string, knowledge: Knowledge) {
  const { items } = fridge.get()
  const item = items.find((item) => item.id === id)
  if (!item) return
  const before = item.name ? [] : (pictures.get(id)?.views ?? [])
  const isClear = ({ light, sharpness }: View) => light >= MIN_LIGHT && sharpness >= MIN_SHARPNESS
  const views = [...before.filter(isClear), view]
  pictures.set(id, { thumbnail, views })
  const next = { ...item, name: undefined, ...answer(views, knowledge) }
  change(items.map((item) => (item.id === id ? next : item)))
}

function answer(views: View[], knowledge: Knowledge) {
  const { status, names, advice, useBy } = decide(views, knowledge)
  return { ...(status === 'SURE' && { name: names[0] }), names, advice, useBy }
}

function fail({ target, whole }: Job) {
  const { items } = fridge.get()
  if (target) {
    return change(items.map((item) => (item.id === target ? { ...item, advice: 'UNREADABLE' } : item)))
  }
  if (whole) return
  const id = crypto.randomUUID()
  pictures.set(id, { thumbnail: '', views: [] })
  change([{ id, photo: id, names: [], advice: 'UNREADABLE' }, ...items])
}
