import { useEffect, useRef, useState } from 'react'
import { Sheet, SheetButton } from '../app/Sheet'
import { createValue } from '../app/store'
import { addArticle } from './shopping'
import { shop, shopping } from './state'

/** Durée du surlignage, comme `--animate-added`. */
const HIGHLIGHT = 2400

/** Articles qui viennent d'être ajoutés : leurs lignes sont surlignées un instant. */
export const added = createValue<string[]>([])

function add(lines: string[]) {
  shop((items) => lines.reduce(addArticle, items))
  const ids = shopping
    .get()
    .items.slice(-lines.length)
    .map(({ id }) => id)
  added.set(ids)
  window.setTimeout(() => added.get() === ids && added.set([]), HIGHLIGHT)
}

/** Bouton rond, en bas à droite de la liste. */
export function AddArticle() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        aria-label="Ajouter des articles"
        onClick={() => setOpen(true)}
        className="absolute right-4 bottom-full mb-4 flex size-14 items-center justify-center rounded-full bg-sun text-ink shadow-float"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          className="size-6.5"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      {open && <AddSheet onClose={() => setOpen(false)} />}
    </>
  )
}

function AddSheet({ onClose }: { onClose: () => void }) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const lines = text.split('\n').filter((line) => line.trim())

  useEffect(() => field.current?.focus(), [])

  return (
    <Sheet title="Ajouter aux courses" onClose={onClose}>
      <label className="flex flex-col gap-2">
        <span className="text-muted">Un article par ligne, avec ou sans quantité</span>
        <textarea
          ref={field}
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={'1 oignon jaune\n120 g de chocolat noir'}
          className="field-sizing-content max-h-[40dvh] min-h-26 w-full resize-none rounded-2xl border-[1.5px] border-control bg-field px-4 py-3 font-medium text-lg placeholder:text-muted placeholder:opacity-100"
        />
      </label>
      <SheetButton
        type="button"
        aria-disabled={lines.length === 0}
        onClick={({ currentTarget }) => {
          if (lines.length === 0) return
          currentTarget.closest('dialog')?.close()
          add(lines)
        }}
      >
        {lines.length > 1 ? `Ajouter ${lines.length} articles` : 'Ajouter'}
      </SheetButton>
    </Sheet>
  )
}
