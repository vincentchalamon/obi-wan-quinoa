import { normalize } from '../api/recipes'
import type { Word } from './dictated'
import type { Dictionary } from './dictionary'
import { countErrors } from './line'
import { WORDS } from './spelling'

/* Le service vocal invente un mot quand il ne connaît pas le bon : "arboriaux", "pecolino". Un mot du dictionnaire n'est jamais touché. */

/** Des mots de cuisine que ni le dictionnaire ni les recettes embarquées n'ont. */
const EXTRA =
  'arborio carnaroli vialone burrata stracciatella bresaola prosciutto bruschetta focaccia ciabatta orecchiette rigatoni pappardelle tahini zaatar gochujang kimchi panko dashi mirin edamame naan ghee paneer teriyaki tzatziki halloumi guacamole tortillas enchiladas quesadillas chipotle jalapeño pastrami tiramisu cheesecake brownies cookies pancakes crumble kombucha boulgour maryse pasta moussaka vigoureusement délicatement grossièrement énergiquement'.split(
    ' ',
  )

/** À peu près comme le mot se prononce, sans son accent. */
const toSound = (word: string) =>
  normalize(word)
    .replace(/e?aux?$/, 'o')
    .replace(/(?:e?s|x|t|e)$/, '')
    .replace(/ph/g, 'f')
    .replace(/qu|ck|c(?![eihy])/g, 'k')
    .replace(/y/g, 'i')
    .replace(/(.)\1/g, '$1')

const KNOWN = [...new Set([...WORDS, ...EXTRA])]
  .filter((word) => word.length > 4)
  .map((word) => ({ word, sound: toSound(word) }))
const isKnown = new Set([...WORDS, ...EXTRA])
const fixes = new Map<string, string>()

/** Le seul mot de cuisine qui sonne presque pareil, sinon le mot entendu. */
function findFix(word: string): string {
  const sound = toSound(word)
  const most = sound.length < 6 ? 0 : sound.length < 9 ? 1 : 2
  const near = KNOWN.map((known) => ({ ...known, errors: Math.abs(known.sound.length - sound.length) }))
    .filter(({ errors }) => errors <= most)
    .map((known) => ({ ...known, errors: countErrors(sound, known.sound) }))
    .filter(({ errors }) => errors <= most)
  const least = Math.min(...near.map(({ errors }) => errors))
  const best = near.filter(({ errors }) => errors === least)
  // "linguine" et "linguines" sonnent pareil : le nombre entendu est gardé.
  if (new Set(best.map(({ sound }) => sound)).size !== 1) return word
  const isPlural = /s$/.test(word)
  const same = best.find(({ word: known }) => /s$/.test(known) === isPlural)?.word
  const [first] = best
  return same ?? (first && isPlural && !/[xz]$/.test(first.word) ? `${first.word}s` : (first?.word ?? word))
}

export function fixMisheard(words: Word[], isWord: Dictionary): Word[] {
  return words.map((word, index) => {
    const [, heard = ''] = /^(?:[dl]['’])?(\p{L}{5,})[.,;:!?…]*$/iu.exec(word.text) ?? []
    const lower = heard.toLowerCase()
    // Une majuscule au milieu d'une phrase est un nom propre.
    const isName = heard !== lower && index > 0 && !/[.?!]$/.test(words[index - 1]?.text ?? '')
    if (!heard || isName || isKnown.has(lower) || isWord(lower)) return word
    const fix = fixes.get(lower) ?? findFix(lower)
    fixes.set(lower, fix)
    if (fix === lower) return word
    const text = heard === lower ? fix : fix.charAt(0).toUpperCase() + fix.slice(1)
    return { ...word, text: word.text.replace(heard, text) }
  })
}
