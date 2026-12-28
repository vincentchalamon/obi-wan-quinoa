import { openDictionary } from './dictionary'
import { readDocument } from './document'
import type { Draft, ReadingFailure } from './draft'
import words from './models/words.bin?url'
import type { Answer } from './photo.worker'
import { findExcerpts, findFailure, toFragments } from './scan'
import { fixSpelling } from './spelling'

/* Chargé à la demande, comme le lecteur de PDF. */

/** Une photo par page, dans l'ordre. */
export async function readPhotos(
  photos: Blob[],
  signal: AbortSignal,
): Promise<{ drafts: Draft[] } | { failure: ReadingFailure }> {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./photo.worker.ts', import.meta.url), { type: 'module' })
  const answer = await new Promise<Answer>((resolve, reject) => {
    // Un worker arrêté ne répond plus : la promesse resterait en attente.
    signal.addEventListener('abort', () => reject(signal.reason))
    worker.onmessage = ({ data }: MessageEvent<Answer>) => resolve(data)
    worker.onerror = reject
    worker.postMessage(photos)
  }).finally(() => worker.terminate())
  if ('error' in answer) throw new Error(answer.error)

  const { pages } = answer
  const isWord = openDictionary(new Uint8Array(await (await fetch(words)).arrayBuffer()))
  const failure = findFailure(pages, isWord)
  if (failure) return { failure }
  const scans = pages.map(({ image, ratio }) => ({ image, ratio }))
  const drafts = readDocument(toFragments(pages, isWord)).map((draft) => {
    const ingredients = findExcerpts(
      draft.ingredients.map(({ text }) => text),
      pages,
    )
    const steps = findExcerpts(
      draft.steps.map(({ text }) => text),
      pages,
    )
    // Après avoir retrouvé leur place : la photo garde ses mots mal lus.
    const [title = '', ...texts] = fixSpelling(
      [draft.title, ...[...draft.ingredients, ...draft.steps].map(({ text }) => text)],
      isWord,
    )
    const count = draft.ingredients.length
    return {
      ...draft,
      title,
      scans,
      // Une lecture peut se tromper de mot : un produit inconnu est à corriger.
      ingredients: texts.slice(0, count).map((text, index) => ({
        text,
        exact: false,
        excerpt: ingredients[index],
      })),
      steps: texts.slice(count).map((text, index) => ({ text, excerpt: steps[index] })),
    }
  })
  return drafts.length > 0 ? { drafts } : { failure: 'UNREADABLE_PHOTO' }
}
