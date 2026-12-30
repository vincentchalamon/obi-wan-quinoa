import type { RecipeSummary } from '../api/types'

const BLOCK_SIZE = 5

/** Cinq recettes, dont une grande : au début du bloc, ou après les deux premières petites. */
export type Block = { featured: RecipeSummary; before: RecipeSummary[]; after: RecipeSummary[] }

/**
 * La grande recette est la première recommandée du bloc, sinon la première. Sa place alterne. `isRanked` : la première
 * est la meilleure, toujours.
 */
export function toBlocks(recipes: RecipeSummary[], isRanked = false): Block[] {
  const blocks: Block[] = []
  for (let start = 0; start < recipes.length; start += BLOCK_SIZE) {
    const block = recipes.slice(start, start + BLOCK_SIZE)
    const recommended = isRanked ? undefined : block.find((recipe) => recipe.recommended)
    const featured = recommended ?? (block[0] as RecipeSummary)
    const others = block.filter((recipe) => recipe !== featured)
    const split = blocks.length % 2 === 1 && others.length >= 2 ? 2 : 0
    blocks.push({ featured, before: others.slice(0, split), after: others.slice(split) })
  }
  return blocks
}
