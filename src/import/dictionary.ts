/*
 * Les mots français, en un demi-mégaoctet : un filtre de Bloom. Chaque mot allume quelques points, et un mot dont tous
 * les points sont allumés est connu. Moins d'un mot inconnu sur cent passe pour connu.
 */

const POINTS = 7

/** Deux empreintes du mot (FNV-1a), combinées. */
function findPoints(word: string, size: number): number[] {
  const hash = (seed: number) => {
    let value = seed
    for (let index = 0; index < word.length; index++)
      value = Math.imul(value ^ word.charCodeAt(index), 0x01000193)
    return (value ^ (value >>> 15)) >>> 0
  }
  const first = hash(0x811c9dc5)
  const second = (hash(0x5bd1e995) | 1) >>> 0
  return Array.from({ length: POINTS }, (_, index) => (first + index * second) % size)
}

export type Dictionary = (word: string) => boolean

export function writeDictionary(words: string[]): Uint8Array<ArrayBuffer> {
  const bits = new Uint8Array(Math.ceil((words.length * 10) / 8))
  for (const word of words)
    for (const point of findPoints(word, bits.length * 8))
      bits[point >> 3] = (bits[point >> 3] ?? 0) | (1 << (point & 7))
  return bits
}

/** Le mot est en minuscules. Une lettre seule vient d'une élision : "d'", "l'". */
export const openDictionary =
  (bits: Uint8Array): Dictionary =>
  (word) =>
    word.length < 2 ||
    findPoints(word, bits.length * 8).every((point) => (bits[point >> 3] ?? 0) & (1 << (point & 7)))

/**
 * Une ligne lue par le petit modèle, à garder telle quelle : tous ses mots existent. Une ligne courte avec un chiffre
 * est un ingrédient, dont la quantité compte trop. "ou6", "bol, Puis" ou "2 Dans" (pour "②") sont à relire.
 */
export function isSure({ text, score }: { text: string; score: number }, isWord: Dictionary): boolean {
  if (score < 0.95 || (/\d/.test(text) && text.length < 40)) return false
  if (/[½¼¾/]|\p{L}\d|,(?:\p{L}| \p{Lu})|^\d+ ?\p{Lu}/u.test(text)) return false
  // Le début d'un mot coupé en fin de ligne n'est pas un mot.
  const words = text.replace(/\p{L}+-$/u, '').match(/\p{L}+['’]?/gu) ?? []
  return words.every((word) => {
    const letters = word.replace(/['’]$/, '').toLowerCase()
    // "l'", "d'" : une lettre seule est une élision, ou une faute.
    return letters.length > 1 ? isWord(letters) : letters !== word.toLowerCase() || /[aày]/.test(letters)
  })
}
