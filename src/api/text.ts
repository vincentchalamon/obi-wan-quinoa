/** Sans accents ni majuscules, pour que "oeuf" trouve "Œuf". */
export function normalize(text: string): string {
  return text.toLowerCase().replaceAll('œ', 'oe').normalize('NFD').replace(/\p{M}/gu, '')
}

/** Sans pluriel non plus : "gousses d'ail" devient "gousse ail". */
export function simplify(name: string): string {
  return normalize(name)
    .replace(/\bd'/g, '')
    .split(/[^a-z]+/)
    .map((word) => (word.length > 3 ? word.replace(/s$|([ae]u)x$/, '$1') : word))
    .join(' ')
    .trim()
}
