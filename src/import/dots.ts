/* "Farine ........ 200 g" : une liste dont les quantités sont au bout de pointillés, sur une photo. */

/** Une ligne lue. Distances en largeurs de page. `start` et `end` : le milieu de la ligne à ses deux bouts. */
export type ReadLine = {
  text: string
  /** De 0 à 1 : la confiance du modèle. */
  score: number
  left: number
  right: number
  height: number
  start: number
  end: number
}

type Pair = { name: ReadLine; amount: ReadLine }

export const findMiddle = (values: number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

const isDotted = (lines: ReadLine[]) =>
  lines.filter(({ text }) => /\p{L}[ )）]*(?:\.{2,}|…)/u.test(text)).length >= 3

/** Les pointillés, pris pour des puces ou des points. */
export function dropDots(lines: ReadLine[]): ReadLine[] {
  if (!isDotted(lines)) return lines
  // "...gousse" : le 1 s'est perdu dedans.
  const ALONE = /(?:^|(\p{L}) ?(?=[.…]))[ .…]*(?=(?:kg|gousse|pincée|sachet|tranche|feuille|branche|botte)$)/u
  const whole = lines.map((line) => ({
    ...line,
    text: line.text.replace(ALONE, (_, letter) => (letter ? `${letter} ... 1 ` : '1 ')),
  }))
  return joinDots(whole).map((line) => ({
    ...line,
    text: line.text
      .replace(/^[ .…]+(?=[\d½¼¾]|[lI] )/, '')
      .replace(/ ?(?:\.{2,}|…)[ .…]*(?=[\d½¼¾]|[lI] )/, ' : ')
      .replace(/ ?(?:\.{2,}|…)[ .…]*$| \.$/, '')
      // La queue du "g".
      .replace(/(\d ?)[aqo]$/, '$1g')
      // Des pointillés pas lus : "Salade verte30 g".
      .replace(/(\p{L})\.?(?=\d+(?:,\d+)? ?(?:(?:k?g|[cdm]?l)?$|c\. ?à|cuil))/u, '$1 : '),
  }))
}

/** Le produit à gauche, sa quantité au bout des pointillés : la même ligne, avant de redresser la page. */
function joinDots(lines: ReadLine[]): ReadLine[] {
  const pairs = findPairs(lines)
  return lines.flatMap((line) => {
    const amount = pairs.find(({ name }) => name === line)?.amount
    if (!amount) return pairs.some((pair) => pair.amount === line) ? [] : line
    return {
      ...line,
      text: `${line.text.replace(/[ .…]+$/, '')} ... ${amount.text.replace(/^[ .…]+/, '')}`,
      right: amount.right,
      end: amount.end,
    }
  })
}

function findPairs(lines: ReadLine[]): Pair[] {
  const all = lines.filter(({ text }) => /^[ .…]*[\dlI½¼¾](?:cuil\.|c\.|[^.…]){0,18}$/.test(text))
  const edge = findMiddle(all.map(({ right }) => right))
  // Un numéro d'étape n'est pas au bout des pointillés.
  const amounts = all.filter(
    ({ text, right, height }) => !/^\d+$/.test(text) || Math.abs(right - edge) < Math.max(0.02, height * 1.2),
  )
  // "Farine ........ 200 g" a déjà la sienne.
  const names = lines.filter((line) => !amounts.includes(line) && !/(?:\.{2}|…).*[\d½¼¾]/.test(line.text))
  const candidates = amounts
    .flatMap((amount) => names.map((name) => ({ amount, name, gap: Math.abs(name.end - amount.start) })))
    .filter(
      ({ amount, name, gap }) =>
        Math.abs(amount.left - name.right - 0.18) < 0.21 && gap < Math.max(amount.height, name.height) * 0.8,
    )
    .sort((a, b) => a.gap - b.gap)
  const pairs: Pair[] = []
  for (const { amount, name } of candidates)
    if (!pairs.some((pair) => pair.name === name || pair.amount === amount)) pairs.push({ amount, name })
  return pairs
}

/** "Œufs ........ 3" : un chiffre seul échappe au premier modèle. Où le chercher, d'après les lignes voisines. */
export function findMissing(all: ReadLine[]): Omit<ReadLine, 'text' | 'score'>[] {
  const lines = all.filter(({ text }) => /[\p{L}\d]/u.test(text))
  if (!isDotted(lines)) return []
  const pairs = findPairs(lines)
  const rows = [
    ...pairs.map(({ name, amount }) => ({ ...amount, left: name.left, start: name.start })),
    ...lines.filter(({ text }) => /\p{L}.*(?:\.{2}|…).*[\d½¼¾]/u.test(text)),
  ]
  const edge = findMiddle(rows.map(({ right }) => right))
  const height = findMiddle(rows.map((row) => row.height))
  return lines.flatMap((line) => {
    if (/\d/.test(line.text) || pairs.some(({ name, amount }) => name === line || amount === line)) return []
    const [closest] = rows.toSorted((a, b) => Math.abs(a.start - line.start) - Math.abs(b.start - line.start))
    if (!closest || Math.abs(closest.left - line.left) > 0.03 || line.right > edge - height) return []
    const slope = (closest.end - closest.start) / (closest.right - closest.left)
    // Le bout seulement : dans une longue rangée de points, un chiffre se perd encore.
    const left = Math.max(line.right, edge - height * 6)
    const right = edge + height
    const follow = (x: number) => line.end + slope * (x - line.right)
    return { left, right, height, start: follow(left), end: follow(right) }
  })
}

/** Ce qui vient d'être lu remplace ce qui l'avait été à moitié : "gousse", puis "1 gousse". */
export function addMissing(lines: ReadLine[], found: ReadLine[]): ReadLine[] {
  const amounts = found.filter(({ text }) => /\d/.test(text))
  const isAgain = (line: ReadLine) =>
    amounts.some(
      ({ left, right, start, height }) =>
        line.left > left - height &&
        line.right < right + height &&
        Math.abs(line.start - start) < height * 0.6,
    )
  // Cherché dans toute la largeur, un chiffre seul n'en prend que le bout.
  const trimmed = amounts.map((line) => ({
    ...line,
    left: Math.max(line.left, line.right - line.text.length * line.height),
  }))
  return [...lines.filter((line) => !isAgain(line)), ...trimmed]
}
