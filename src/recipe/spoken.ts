import { matchesText, normalize } from '../api/recipes'
import type { Recipe } from '../api/types'

/** Mots d'une phrase dictée qui ne cherchent rien. */
const FILLERS = new Set(
  `
  a au aux celle celles celui ceux d dans de des du en et la le les l ou par pas plus pour qu que quel quelle quelles quels qui quoi s sans se si
  sur un une y ce cet cette ces ca c comme mais donc or ni car chez vers
  il elle ils elles je j me m moi mon ma mes nous on nos notre te t toi tu ton ta tes son sa ses vous vos votre leur
  ai aurais aurait auriez avais avait avez avoir as ont eu aura aurez
  est es suis sont etait serait sera etre ete soit
  aime aimerais aimerait aimerions aller va vais allez vas irait
  veux veut voulez voulais voudrais voudrait voudrions envie besoin faut faudrait
  peux peut pouvez pourrais pourrait pourriez pouvoir sais sait savez saurais dois doit
  faire fais fait faites ferais ferait fera fasse
  affiche affichez afficher cherche cherchez chercher cherchais donne donnez donner montre montrez montrer
  trouve trouvez trouver trouverais propose proposez proposer ouvre ouvrez ouvrir voir vois dire dis dit
  cuisiner cuisine cuisinerais cuisinez preparer prepare preparez manger mange mangerait mangerais utiliser
  utilise finir terminer ecouler passer sauver reste restait restent acheter achete achetee rentre recu trouvais proposes trouves cherches penses connais connaissez
  recette recettes plat plats truc trucs chose choses idee idees quelque quelques repas menu diner dejeuner gouter
  dessert desserts entree entrees
  soir midi matin demain aujourd hui jour jours semaine week end weekend maintenant moment tout suite
  samedi dimanche lundi mardi mercredi jeudi vendredi
  frigo placard marche jardin maison enfants gens monde amis invites famille personnes
  euh heu hum hein ben bah bon bonjour salut ok okay ah oh eh eux alors voila enfin genre
  merci svp plait bien tres trop peu beaucoup plutot etre aussi encore vraiment juste facile rapide simple
  n avec quand comment pourquoi autour deja exemple plein petit petite petits petites bout fois attends attendez appelle appelait appelles
  `
    .trim()
    .split(/\s+/),
)

/** "maïs" n'est pas "mais". */
const isFiller = (word: string) => FILLERS.has(normalize(word)) && !/ï/i.test(word)

/** Le contenant, pas le plat que l'on cuisine. */
const isDish = (text: string) => /^plat a (?:gratin|four)$/.test(normalize(text))

/**
 * Phrase dictée, réduite aux mots à chercher : la recherche les veut tous. "Une recette avec des pois chiches"
 * cherche "pois chiches". Une phrase sans mot utile est gardée telle quelle.
 * Si elle ne trouve rien, seuls restent les mots que les recettes connaissent, même mal entendus.
 */
export function toSearch(spoken: string, recipes: Recipe[]): string {
  const words = spoken.split(/[\s,.;:!?'’-]+/).filter(Boolean)
  const useful = words.filter(
    (word, index) => !isFiller(word) || isDish(words.slice(index, index + 3).join(' ')),
  )
  const search = (useful.length > 0 ? useful : words).join(' ')
  if (useful.length === 0 || recipes.some((recipe) => matchesText(recipe, search))) return search
  return findBest(useful, recipes) ?? search
}

/** Le plus de mots possible, tant qu'une recette les a tous. À égalité, les mieux entendus, puis les plus rares. */
function findBest(words: string[], recipes: Recipe[]): string | undefined {
  const vocabulary = new Map(
    recipes
      .flatMap(({ title, cookware, ingredients }) => [
        title,
        cookware,
        ...ingredients.map(({ name }) => name),
      ])
      .flatMap((text) => text?.toLowerCase().split(/[^\p{L}\d]+/u) ?? [])
      .filter((word) => word.length > 2)
      .map((word) => [normalize(word), word]),
  )
  const known = [...new Set(words.flatMap((word) => recognize(word, vocabulary) ?? []))].slice(0, 8)
  const isExact = known.map((word) => words.includes(word))
  const matching = known.map((word) => recipes.filter((recipe) => matchesText(recipe, word)))
  let best: { search: string; size: number; exact: number; found: number } | undefined
  for (let mask = 1; mask < 2 ** known.length; mask++) {
    const isKept = (_: unknown, index: number) => (mask & (1 << index)) > 0
    const kept = known.filter(isKept)
    if (kept.length < (best?.size ?? 0)) continue
    const [first = [], ...others] = matching.filter(isKept)
    const found = first.filter((recipe) => others.every((recipes) => recipes.includes(recipe))).length
    if (found === 0) continue
    const exact = isExact.filter(isKept).filter(Boolean).length
    const gain = kept.length - (best?.size ?? 0) || exact - (best?.exact ?? 0) || (best?.found ?? 999) - found
    if (gain > 0) best = { search: kept.join(' '), size: kept.length, exact, found }
  }
  return best?.search
}

/** Le mot s'il est connu, ou celui qui se prononce presque pareil. `vocabulary` : sans accents, vers avec. */
function recognize(word: string, vocabulary: Map<string, string>): string | undefined {
  const plain = normalize(word)
  if (vocabulary.has(plain) || vocabulary.has(plain.replace(/[sx]$/, ''))) return word
  const sound = toSound(plain)
  if (sound.length < 4) return undefined
  let best: { word: string; distance: number } | undefined
  for (const [known, written] of vocabulary) {
    const other = toSound(known)
    const distance = measure(sound, other)
    const limit = sound.length > 6 && sound[0] === other[0] ? 2 : 1
    if (distance <= limit && distance < (best?.distance ?? 9)) best = { word: written, distance }
  }
  return best?.word
}

/** À peu près comme le mot se prononce, sans son accent ni sa terminaison. */
const toSound = (word: string) =>
  word
    .replace(/(?:er|ez|ees?|es?|s|x|t)$/, '')
    .replace(/ph/g, 'f')
    .replace(/qu|ck|c(?![eihy])|k/g, 'k')
    .replace(/y/g, 'i')
    .replace(/[ae]i|ei/g, 'e')
    .replace(/en|em|am/g, 'an')
    .replace(/([cs])?h/g, (all, before?: string) => (before ? all : ''))
    .replace(/(.)\1/g, '$1')

/** Lettres à changer, ajouter ou retirer. */
function measure(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 9
  let row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        (row[j] ?? 9) + 1,
        (next[j - 1] ?? 9) + 1,
        (row[j - 1] ?? 9) + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    row = next
  }
  return row[b.length] ?? 9
}
