import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { run, saveMine } from '../api/mine'
import { mine } from '../api/recipes'
import { createValue } from '../app/store'
import { UNDO_DELAY } from '../cooking/state'
import { createId, type Draft, type ReadingFailure, toMyRecipe } from './draft'
import { describeSite, findLink } from './link'
import { type Failure, readLink } from './page'

/** Un seul import à la fois. */
export type Import =
  /** `from` : le site, le nom du fichier, ou le nombre de photos. */
  | { status: 'READING'; from: string }
  | { status: 'FAILED'; reason: Failure; link: string }
  | { status: 'NO_LINK' }
  | { status: 'UNREAD'; reason: ReadingFailure }
  /** Un document de plusieurs recettes : laquelle ? */
  | { status: 'SEVERAL'; drafts: Draft[] }
  /** Lien déjà importé. */
  | { status: 'KNOWN'; id: string }
  | { status: 'READY'; draft: Draft }

export const importing = createValue<Import | undefined>(undefined)

/** Lien partagé pendant qu'une autre recette attend d'être enregistrée. */
export const waiting = createValue<string | undefined>(undefined)

/** Dernier import abandonné, tant que cela s'annule. */
export const givenUp = createValue<{ draft: Draft; at: number } | undefined>(undefined)

/** À attendre avant le premier affichage : Android ferme souvent une application en arrière-plan. */
export async function loadDraft() {
  try {
    const draft = await run<Draft | undefined>('draft', 'readonly', (store) => store.get('current'))
    if (draft) importing.set({ status: 'READY', draft })
  } catch (error) {
    console.error(error)
  }
  let timer: number | undefined
  importing.subscribe(() => {
    window.clearTimeout(timer)
    timer = window.setTimeout(keepDraft, importing.get()?.status === 'READY' ? 300 : 0)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') keepDraft()
  })
}

function keepDraft() {
  const current = importing.get()
  run('draft', 'readwrite', (store) =>
    current?.status === 'READY' ? store.put(current.draft, 'current') : store.delete('current'),
  ).catch(console.error)
}

export async function importLink(link: string) {
  const known = findKnown(link)
  if (known) return importing.set(known)
  const reading: Import = { status: 'READING', from: describeSite(link) }
  importing.set(reading)
  const result = await readLink(link)
  // Annulé, ou remplacé par un autre lien.
  if (importing.get() !== reading) return
  if ('failure' in result) return importing.set({ status: 'FAILED', reason: result.failure, link })
  importing.set(findKnown(result.draft.source) ?? { status: 'READY', draft: result.draft })
}

/** Un PDF, ou une photo par page. */
export async function importFiles(files: File[]) {
  const pdf = files.find(({ type, name }) => type === 'application/pdf' || /\.pdf$/i.test(name))
  if (pdf && files.length > 1) return importing.set({ status: 'UNREAD', reason: 'MIXED' })
  const from = pdf?.name ?? (files.length > 1 ? `${files.length} photos` : 'Votre photo')
  const reading: Import = { status: 'READING', from }
  importing.set(reading)
  const reader = new AbortController()
  const stop = importing.subscribe(() => importing.get() !== reading && reader.abort())
  // À la première visite de la PWA, le lecteur vient encore du réseau.
  const result = await (pdf
    ? import('./pdf').then(({ readPdf }) => readPdf(pdf))
    : import('./photo').then(({ readPhotos }) => readPhotos(files, reader.signal))
  ).catch((error) => {
    if (!reader.signal.aborted) console.error(error)
    return { failure: 'CRASHED' as const }
  })
  stop()
  if (importing.get() !== reading) return
  if ('failure' in result) return importing.set({ status: 'UNREAD', reason: result.failure })
  const { drafts } = result
  const [draft, ...others] = drafts
  if (draft) importing.set(others.length > 0 ? { status: 'SEVERAL', drafts } : { status: 'READY', draft })
}

function findKnown(link: string | undefined): Import | undefined {
  const recipe = mine.get().find((recipe) => recipe.mine?.source === link)
  return link && recipe ? { status: 'KNOWN', id: recipe.id } : undefined
}

/** Un import à terminer n'est jamais remplacé sans l'accord de l'utilisateur. */
export function receiveText(text: string) {
  const link = findLink(text)
  const current = importing.get()
  if (current?.status !== 'READY') {
    if (link) importLink(link)
    else importing.set({ status: 'NO_LINK' })
  } else if (link && link !== current.draft.source) waiting.set(link)
}

export function changeDraft(changes: Partial<Draft>) {
  const current = importing.get()
  if (current?.status === 'READY') importing.set({ status: 'READY', draft: { ...current.draft, ...changes } })
}

/** Échoue si le stockage est plein. Répond l'identifiant de la recette. */
export async function saveDraft(draft: Draft): Promise<string> {
  const recipe = toMyRecipe(draft, createId(draft.title, Date.now()))
  await saveMine(recipe)
  // Tout de suite : fermer l'application juste après ne doit pas laisser un import à terminer.
  await run('draft', 'readwrite', (store) => store.delete('current')).catch(console.error)
  return recipe.id
}

/** Enregistré, ou rien à perdre. */
export function closeImport() {
  importing.set(undefined)
}

function giveUp() {
  const current = importing.get()
  closeImport()
  if (current?.status !== 'READY') return
  const last = { draft: current.draft, at: Date.now() }
  givenUp.set(last)
  window.setTimeout(() => {
    if (givenUp.get() === last) givenUp.set(undefined)
  }, UNDO_DELAY)
}

export function undoGiveUp() {
  const last = givenUp.get()
  if (last) importing.set({ status: 'READY', draft: last.draft })
  givenUp.set(undefined)
}

/**
 * Revenir à la liste, par la croix ou le retour, abandonne l'import : le bouton pour l'annuler y est. Revenir ailleurs
 * ne renonce qu'à une lecture ou à un échec : une recette lue attend sur la liste. Un minuteur qui sonne ne renonce à rien.
 */
export function useGiveUp() {
  const { pathname } = useLocation()
  const action = useNavigationType()
  const last = useRef(pathname)

  // Avant l'affichage : la liste montrerait un instant l'import à terminer.
  useLayoutEffect(() => {
    const hasLeft = last.current === '/import' && pathname !== '/import'
    if (hasLeft && pathname === '/') giveUp()
    else if (hasLeft && action === 'POP' && importing.get()?.status !== 'READY') closeImport()
    // Un autre import a pris sa place : l'annulation le remplacerait.
    if (pathname === '/import') givenUp.set(undefined)
    last.current = pathname
  }, [pathname, action])
}
