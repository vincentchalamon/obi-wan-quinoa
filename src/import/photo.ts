import { readDocument } from './document'
import type { Draft, ReadingFailure } from './draft'
import type { Answer } from './photo.worker'
import { findExcerpts, isPrinted, toFragments } from './scan'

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
  if (!isPrinted(pages)) return { failure: 'UNREADABLE_PHOTO' }
  const scans = pages.map(({ image, ratio }) => ({ image, ratio }))
  const drafts = readDocument(toFragments(pages)).map((draft) => {
    const ingredients = findExcerpts(
      draft.ingredients.map(({ text }) => text),
      pages,
    )
    const steps = findExcerpts(
      draft.steps.map(({ text }) => text),
      pages,
    )
    return {
      ...draft,
      scans,
      // Une lecture peut se tromper de mot : un produit inconnu est à corriger.
      ingredients: draft.ingredients.map(({ text }, index) => ({
        text,
        exact: false,
        excerpt: ingredients[index],
      })),
      steps: draft.steps.map((step, index) => ({ ...step, excerpt: steps[index] })),
    }
  })
  return drafts.length > 0 ? { drafts } : { failure: 'UNREADABLE_PHOTO' }
}
