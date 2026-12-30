import { normalize } from '../api/recipes'
import type { Ingredient, Step } from '../api/types'

/** `partial` : la quantité affichée est celle de toute la recette, pas seulement de cette étape. */
export type StepIngredient = { ingredient: Ingredient; partial: boolean }

const IGNORED = new Set(
  'a de du des la le les au aux et en l d un une pour sans avec petit petite gros grosse frais fraiche'.split(
    ' ',
  ),
)
/** "Saler et poivrer" cite le sel et le poivre. Un site écrit souvent "salez". */
const VERBS: Record<string, string> = { saler: 'sel', salez: 'sel', poivrer: 'poivre', poivrez: 'poivre' }
/** Ne désignent pas un ingrédient : "moule beurré", "eau bouillante". */
const DECOYS = /\b(beurr|farin|huil)ée?s?(?!\p{L})|\beau (très )?(bouillante|chaude|froide|salée)/giu
/** Départagent deux noms, mais ne suffisent pas : "la sauce" est souvent un mélange fait dans la recette. */
const VAGUE = new Set(['sauce'])
const PARTIAL = /\b(moitie|reste|restante?s?|partie|premiere?s?|derniere?s?)\b/

/**
 * Ingrédients cités dans chaque étape, en comparant les mots. Ce qui n'est pas reconnu n'apparaît pas :
 * une quantité peut manquer, elle n'est pas fausse. Entre "beurre, pour la pâte" et "beurre, pour le
 * caramel", c'est la précision citée dans l'étape qui départage.
 */
export function matchIngredients(ingredients: Ingredient[], steps: Step[]): StepIngredient[][] {
  const names = ingredients.map(({ name }) => words(name))
  const matches = steps.map(({ text }) => {
    const stepWords = new Set(words(text))
    const found = names.map((name) => name.filter((word) => stepWords.has(word)))
    // Pour un même mot, le nom le mieux cité l'emporte : "lait de coco" sur "lait" s'il est cité en entier,
    // "lait" sur "lait de coco" sinon.
    const score = (index: number) => {
      const count = found[index]?.length ?? 0
      return count + count / (names[index]?.length ?? 1) / 2
    }
    const cited = ingredients.filter((_, index) =>
      found[index]?.some(
        (word) =>
          !VAGUE.has(word) && !found.some((other, i) => other.includes(word) && score(i) > score(index)),
      ),
    )
    const sameName = (a: Ingredient, b: Ingredient) => words(a.name).join() === words(b.name).join()
    const isPrecise = ({ precision = '' }: Ingredient) => words(precision).some((word) => stepWords.has(word))
    return cited.filter(
      (ingredient) =>
        isPrecise(ingredient) || !cited.some((other) => sameName(other, ingredient) && isPrecise(other)),
    )
  })

  return matches.map((found, index) =>
    found.map((ingredient) => ({
      ingredient,
      partial:
        PARTIAL.test(normalize(steps[index]?.text ?? '')) ||
        matches.filter((others) => others.includes(ingredient)).length > 1,
    })),
  )
}

function words(text: string): string[] {
  return normalize(text.replace(DECOYS, ''))
    .split(/[^a-z]+/)
    .filter((word) => word && !IGNORED.has(word))
    .map((word) => VERBS[word] ?? (word.length > 3 ? word.replace(/[sx]$/, '') : word))
}
