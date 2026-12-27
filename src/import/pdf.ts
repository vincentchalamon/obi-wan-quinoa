import {
  GlobalWorkerOptions,
  getDocument,
  InvalidPDFException,
  PasswordException,
} from 'pdfjs-dist/legacy/build/pdf.mjs'
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { readDocument } from './document'
import type { Draft } from './draft'
import type { Fragment } from './layout'

/* Chargé à la demande : le lecteur de PDF pèse plus que le reste de l'application. */

GlobalWorkerOptions.workerSrc = worker

/** Un livre entier prendrait trop longtemps. */
const MAX_PAGES = 30

/** `BROKEN` : pas un PDF, ou protégé. `NO_TEXT` : des images de pages. `CRASHED` : la lecture elle-même. */
export type PdfFailure = 'BROKEN' | 'NO_TEXT' | 'UNREADABLE' | 'CRASHED'

export async function readPdf(file: Blob): Promise<{ drafts: Draft[] } | { failure: PdfFailure }> {
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const document = await task.promise
    const fragments: Fragment[] = []
    for (let number = 1; number <= Math.min(document.numPages, MAX_PAGES); number++) {
      const page = await document.getPage(number)
      const { height } = page.getViewport({ scale: 1 })
      const { items } = await page.getTextContent()
      for (const item of items) {
        if (!('str' in item) || !item.str.trim()) continue
        const [, , skew, scale, x, y] = item.transform
        fragments.push({
          page: number,
          x,
          y: height - y,
          width: item.width,
          height: Math.hypot(skew, scale),
          text: item.str,
        })
      }
    }
    if (fragments.length === 0) return { failure: 'NO_TEXT' }
    const { info } = await document.getMetadata()
    const { Title } = info as { Title?: string }
    const drafts = readDocument(fragments, Title)
    return drafts.length > 0 ? { drafts } : { failure: 'UNREADABLE' }
  } catch (error) {
    if (error instanceof InvalidPDFException || error instanceof PasswordException)
      return { failure: 'BROKEN' }
    throw error
  } finally {
    task.destroy()
  }
}
