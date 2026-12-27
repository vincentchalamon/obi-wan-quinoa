import { useState } from 'react'
import { ALLERGENS } from '../api/types'
import { Choice } from '../app/Choice'
import { closeSheet, Sheet, SheetButton } from '../app/Sheet'
import type { Content } from '../recipe/allergens'
import { ALLERGEN_LABELS } from '../recipe/labels'
import { answer } from '../recipe/products'
import { toggle } from '../recipe/query'

const CONTENTS: { content: Content; label: string }[] = [
  { content: 'MEAT', label: 'Viande' },
  { content: 'HONEY', label: 'Miel' },
  ...ALLERGENS.map((allergen) => ({ content: allergen, label: ALLERGEN_LABELS[allergen] })),
]

type Props = {
  product: string
  /** Absente : pas de réponse. Vide : rien de tout cela. */
  value: Content[] | undefined
  onChange: (value: Content[] | undefined) => void
}

/** Ce que contient un produit que l'application ne connaît pas. */
export function ContentsQuestion({ product, value, onChange }: Props) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 font-bold text-lg">Que contient "{product}" ?</legend>
      <div className="flex flex-wrap gap-2">
        {CONTENTS.map(({ content, label }) => (
          <Choice
            key={content}
            checked={value?.includes(content) ?? false}
            onChange={() => {
              const contents = toggle(value ?? [], content)
              onChange(contents.length > 0 ? contents : undefined)
            }}
          >
            {label}
          </Choice>
        ))}
        <Choice checked={value?.length === 0} onChange={() => onChange(value?.length === 0 ? undefined : [])}>
          Rien de tout cela
        </Choice>
      </div>
      <p className="mt-3 text-[0.9375rem] text-muted">
        Regardez l'étiquette. Votre réponse vaut pour toutes vos recettes.
      </p>
    </fieldset>
  )
}

type ButtonProps = { product: string }

/** Un produit à vérifier, sur la fiche. */
export function UnknownProduct({ product }: ButtonProps) {
  const [asking, setAsking] = useState(false)
  const [contents, setContents] = useState<Content[]>()

  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="min-h-11 font-bold underline underline-offset-4"
      >
        {product}
      </button>
      {asking && (
        <Sheet title="Produit inconnu" onClose={() => setAsking(false)}>
          <ContentsQuestion product={product} value={contents} onChange={setContents} />
          <SheetButton
            type="button"
            aria-disabled={!contents}
            onClick={(event) => {
              if (!contents) return
              closeSheet(event)
              answer(product, contents)
              // Le bouton qui a ouvert le panneau disparaît avec la question.
              document.querySelector('h1')?.focus({ preventScroll: true })
            }}
          >
            Valider
          </SheetButton>
        </Sheet>
      )}
    </>
  )
}
