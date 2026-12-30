import { normalize } from '../api/recipes'
import type { Word } from './dictated'

/** Quand une ligne a été dite, en millisecondes. */
export type Heard = { from: number; to: number }

/** Le son mesuré, tous les dixièmes de seconde. */
const TICK = 100

const AMOUNT =
  /^(?:\d.*|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|demie?|environ|de|d|du|des|la|le|les|l|a|et|g|kg|cl|ml|dl|l|grammes?|kilos?|litres?|centilitres?|millilitres?|soupe|cafe|cuilleres?|gousses?|pincees?|poignees?|sachets?|tranches?|brins?|feuilles?|boites?|bottes?|verres?|tasses?|noix|petite?s?|grande?s?|gros|grosses?|bonnes?|moitie|quart)$/
const SMALL = new Set(['avec', 'dans', 'pour', 'puis', 'leur', 'jusqu', 'elle', 'dont', 'sans', 'entre'])

const split = (text: string) =>
  normalize(text)
    .replace(/œ/g, 'oe')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
const stem = (word: string) => word.slice(0, 4)
const keysOf = (text: string) => {
  const all = split(text).filter((word) => /\d/.test(word) || word.length > 2)
  const own = all.filter((word) => !AMOUNT.test(word) && !SMALL.has(word))
  return new Set((own.length > 0 ? own : all).map(stem))
}

/** Les lignes suivent à peu près l'ordre de la voix : à égalité, la plus proche de la précédente. */
export function locate(lines: string[], words: Word[]): (Heard | undefined)[] {
  const sources = words.map(({ text }) => split(text))
  let cursor = 0
  return lines.map((line) => {
    const keys = keysOf(line)
    const reach = split(line).length + 5
    const isHit = (index: number) => sources[index]?.some((word) => keys.has(stem(word))) ?? false
    let best: { first: number; last: number; score: number } | undefined
    for (let first = 0; first < words.length; first++) {
      if (!isHit(first)) continue
      const found = new Set<string>()
      let last = first
      for (let index = first; index < Math.min(words.length, first + reach); index++) {
        for (const word of sources[index] ?? []) {
          if (!keys.has(stem(word)) || found.has(stem(word))) continue
          found.add(stem(word))
          last = index
        }
      }
      const score = found.size / keys.size - Math.abs(first - cursor) / 200
      if (found.size >= keys.size / 2 && score > (best?.score ?? -1)) best = { first, last, score }
    }
    if (!best) return undefined
    let { first } = best
    const { last } = best
    for (
      let count = 0;
      count < 7 && first > 0 && sources[first - 1]?.every((word) => AMOUNT.test(word));
      count++
    )
      first--
    cursor = first
    return toHeard(words, first, last)
  })
}

function toHeard(words: Word[], first: number, last: number): Heard {
  const end = words[last]?.at ?? 0
  return {
    from: Math.max(0, (words[first]?.at ?? 0) - 200),
    // Un mot dure environ 75 ms par lettre.
    to: Math.min(
      words[last + 1]?.at ?? Number.POSITIVE_INFINITY,
      end + 400 + 75 * (words[last]?.text.length ?? 0),
    ),
  }
}

/** De la voix sans aucun mot : le service vocal a perdu un passage, sans le dire. */
export function findGaps(words: Word[], levels: number[]): Heard[] {
  if (levels.length < 10 || words.length === 0) return []
  const quiet = [...levels].sort((a, b) => a - b)[Math.floor(levels.length / 10)] ?? 0
  const isVoice = levels.map((level) => level > Math.max(300, quiet * 4))
  return words.flatMap((word, index) => {
    // Après le dernier mot, d'autres peuvent encore arriver.
    const next = words[index + 1]
    if (!next) return []
    const from = Math.floor(word.at / TICK)
    const voice = isVoice.slice(from, Math.floor(next.at / TICK)).filter(Boolean).length * TICK
    // "250" se dit en trois mots.
    const said = Math.max(250, 75 * word.text.length, 400 * (word.text.match(/\d/g)?.length ?? 0))
    return voice - said > 700 ? [{ from: word.at + said, to: next.at + 200 }] : []
  })
}
