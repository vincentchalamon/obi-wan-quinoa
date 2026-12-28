import { normalize } from '../api/recipes'

/** Mots d'une phrase dictée qui ne cherchent rien. */
const FILLERS = new Set(
  (
    'a ai aimerais au aux avec bien cherche cherchez chercher cuisiner d dans de des du elle en envie est et ' +
    'euh faire faut fais il j je l la le les m me moi montre n on ou plait plat pour qu que quelque chose qui ' +
    'recette recettes s se si svp t te trouve trouver un une veux voudrais y'
  ).split(' '),
)

/** Le contenant, pas le plat que l'on cuisine. */
const isDish = (text: string) => /^plat a (?:gratin|four)$/.test(normalize(text))

/**
 * Phrase dictée, réduite aux mots à chercher : la recherche les veut tous. "Une recette avec des pois chiches"
 * cherche "pois chiches". Une phrase sans mot utile est gardée telle quelle.
 */
export function toSearch(spoken: string): string {
  const words = spoken.split(/[\s,.;:!?'’-]+/).filter(Boolean)
  const useful = words.filter(
    (word, index) => !FILLERS.has(normalize(word)) || isDish(words.slice(index, index + 3).join(' ')),
  )
  return (useful.length > 0 ? useful : words).join(' ')
}
