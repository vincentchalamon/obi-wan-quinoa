import { normalize } from '../api/recipes'
import type { Dictionary } from './dictionary'
import type { ReadingFailure } from './draft'
import type { Fragment } from './layout'
import { fixLetters } from './spelling'

/* Des lignes lues sur une photo, vers des textes placés comme dans un PDF. */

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

/** `image` : la page à l'endroit, pour comparer. `ratio` : sa hauteur pour une largeur de 1. */
export type Page = { lines: ReadLine[]; ratio: number; image: Blob }

/** Un morceau de page à montrer. Distances en largeurs de page. */
export type Excerpt = { page: number; left: number; top: number; width: number; height: number }

/** Sous ce score, un dessin ou un logo. */
const TEXT = 0.6
/** Des mots de quatre lettres ou plus qui existent. Imprimé : 0,87 et plus. Écrit à la main ou flou : 0,34 au plus. */
const KNOWN = 0.6
/** La confiance moyenne. Flou : 0,70. Écrit à la main : 0,85 à 0,91. Imprimé : 0,95 et plus, même dans une autre langue. */
const CLEAR = 0.77
const PRINTED = 0.93

/** Des mots mal lus sont crédibles mais faux : mieux vaut refuser, et dire pourquoi. */
export function findFailure(pages: Page[], isWord: Dictionary): ReadingFailure | undefined {
  const lines = pages.flatMap((page) => page.lines).filter(({ text }) => text.length > 5)
  if (lines.length < 6) return 'UNREADABLE_PHOTO'
  const score = lines.reduce((sum, { score }) => sum + score, 0) / lines.length
  const words = lines.flatMap(({ text }) => text.toLowerCase().match(/\p{L}{4,}/gu) ?? [])
  if (score > PRINTED || words.filter(isWord).length > words.length * KNOWN) return undefined
  return score < CLEAR ? 'BLURRED' : 'HANDWRITTEN'
}

/** Tout en majuscules, ou tout en minuscules. */
const matchCase = (word: string, fixed: string) =>
  word === word.toUpperCase() ? fixed.toUpperCase() : fixed.toLowerCase()

const UNIT = '(?:k?gr?|[dcm]?l|min|mn|cm|h)'

/** Ce que ce modèle confond. Beaucoup de livres ont des chiffres bas, où 0 est un petit "o". */
export function tidyRead(text: string): string {
  return (
    text
      // Aucun de ces accents n'existe en français.
      .replace(/[íìúóòá]/g, (letter) => letter.normalize('NFD').charAt(0))
      .replace(/(\d (?:à|ou) )S(?= )/g, '$18')
      // "soo g" : 500 g.
      .replace(new RegExp(`^([•·]? ?)s(?=[o\\d]{1,2} ?${UNIT}(?!\\p{L}))`, 'iu'), '$15')
      .replace(new RegExp(`(\\d) o(?= ?${UNIT}(?!\\p{L}))`, 'giu'), '$10')
      .replace(new RegExp(`\\d[\\do]*o(?=(?:${UNIT})?(?:de|d['’])?(?!\\p{L}))`, 'giu'), (number) =>
        number.replace(/o/gi, '0'),
      )
      .replace(new RegExp(`(\\d)(${UNIT})(?=de |d['’]|\\P{L}|$)`, 'giu'), '$1 $2')
      .replace(new RegExp(`(\\d ${UNIT})(?=de |d['’])`, 'giu'), '$1 ')
      .replace(
        /(^|[^\p{L}])(b?)(?:[aco]?(?:œ|æ|oe|e|o))[eœæ]?uf(s?)(?!\p{L})/giu,
        (word, before, b, s) => before + matchCase(word, `${b}œuf${s}`),
      )
      .replace(/(\d)(œufs?)/gi, '$1 $2')
      // "20œufs" en fait deux. "1 0 œufs" en fait peut-être dix : à relire.
      .replace(/^([•·.]? ?[2-9]) ?[o0] ?(?=œuf)/i, '$1 ')
      // "2 l de bouillon".
      .replace(/^([•·.]? ?\d)1 (?=de |d['’])/i, '$1 l ')
      .replace(
        /(^|\P{L})c(?:oœ|æ|ce)ur(s?)(?!\p{L})/giu,
        (word, before, s) => before + matchCase(word, `cœur${s}`),
      )
      .replace(
        /(^|\P{L})(l['’]?)?(?:c?œ|ce|oe)il(?!\p{L})/giu,
        (word, before, l) => before + matchCase(word, `${l ? "l'" : ''}œil`),
      )
      // "1/2" lu "½2", et "1 1/2" lu "11/2".
      .replace(/(^|\D)1½2(?!\d)/g, '$1½')
      .replace(/½ ?\/?2(?!\d)/g, '½')
      // "1/4 de cuillère" sans sa barre : personne n'en compte 14.
      .replace(/(^|\D)([13])4(?= ?(?:c\. ?à|cuil))/g, '$1$2/4')
      .replace(/(^|\D)(\d)1\/(?:2(?!\d)|(?= ))/g, '$1$2½')
      // "2v½", "1 pincée" et "1 min" lus avec une lettre.
      .replace(/(\d) ?[vV√] ?(?=[½¼¾])/g, '$1')
      .replace(/(^|\P{N} )[lI](?= (?:min|h|mug|pincée|cuil|moule|sachet))/gu, '$11')
      .replace(/(\d)S(?= ?min)/g, '$15')
      .replace(/(^| )lou(?= |$)/g, '$1(ou')
      // Des espaces perdus.
      .replace(/(\p{L}|,)(l['’])(?=\p{L})/gu, '$1 $2')
      .replace(/(\p{Ll}{2}ez)(les?|la)(?!\p{L})/gu, '$1 $2')
      .replace(/(^|\P{L})pour(les?|la)(?!\p{L})/giu, '$1pour $2')
      .replace(/(\p{L})([«“])/gu, '$1 $2')
      .replace(/([»”])(?=[\p{L}(])/gu, '$1 ')
      .replace(/(\p{Ll}): ?(?=[\p{Ll}\d])/gu, '$1 : ')
      .replace(/(\p{Ll}\.)(?=\p{Lu}\p{Ll})/gu, '$1 ')
      .replace(/(\d)à(?= \d)/g, '$1 à')
      .replace(/['’]{2}/g, "'")
      .replace(/^(?:[.·] |[-–—] ?)(?=\p{Lu}|[\d½¼¾])/u, '• ')
      // "180°c", dont le rond et le zéro se touchent.
      .replace(/(\d\d)[o0]c(?!\p{L})/gu, '$10 °C')
      .replace(/(\d{3}) ?C(?![\p{L}'’.])/gu, '$1 °C')
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/[°º]*℃|[°º]{2,} ?C|[°º] ?[ćĆ]/g, '°C')
      .replace(/(^|\P{L})àl['’]+(?=\p{L})/gu, "$1à l'")
      // Un titre écrit comme à la main, ou coupé par le bord.
      .replace(/^i?ngr\p{L}{1,2}dients?$/iu, 'Ingrédients')
      // Et l'inverse : "I'huile".
      .replace(/(^|\P{L})I(?=['’]\p{Ll})/gu, '$1l')
      .replace(/(d['’])l(?= ?(?:cm|kg|g|l|min|h)(?!p{L}))/g, '$11')
      .replace(/(\d)\.(?=\d+ ?(?:k?g|[cdm]?l|cm)(?!\p{L}))/gu, '$1,')
      .replace(/^([•·] ?)?(\d+) c (?=de |d['’])/, '$1$2 cl ')
      .replace(/(\d )pin[ce]?ée(?=s?(?!\p{L}))/gu, '$1pincée')
      .replace(/(^|\P{L})de mais(?!\p{L})/giu, '$1de maïs')
      // Un 1 lu comme une lettre.
      .replace(/(^|\P{L})I(?=[\doO]{1,2} ?(?:°|min))/gu, '$11')
      .replace(/(\d)O(?= ?min)/g, '$10')
      .replace(/^pour [lI] (?=\p{L})/iu, 'Pour 1 ')
      // "1poignée", "3-4cuillers", "2 clde".
      .replace(/^((?:\d-)?\d)(?=\p{Ll}{4})/u, '$1 ')
      // "1 • Faites mariner".
      .replace(/^(\d{1,2}) ?[•·] ?(?=\p{Lu}\p{Ll})/u, '$1. ')
      .replace(/[₀-₉]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) - 0x2080 + 0x30))
      .replace(/(\d) ?\/ ?(\d)/g, '$1/$2')
  )
}

const findMiddle = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0

/** Le corps du texte, en points : `layout.ts` compte sur les tailles d'une page A4. */
const BODY = 10

/** La hauteur mesurée varie d'une ligne à l'autre : tout le texte courant a la même taille, le reste va par paliers. */
function roundSize(measured: number, text: string): number {
  // Un mot court paraît plus haut : "Sel".
  const ratio = measured / (measured > 1 && text.length < 7 ? 1.25 : 1)
  return ratio > 0.7 && ratio < 1.4 ? 1 : 1.25 ** Math.round(Math.log(ratio) / Math.log(1.25))
}

/** Une page penchée, courbée ou vue de travers retrouve des lignes droites, des marges et des tailles nettes. */
export function toFragments(pages: Page[], isWord: Dictionary): Fragment[] {
  return pages.flatMap(({ lines: all }, index) => {
    const lines = dropEdges(
      all.filter(
        ({ text, score, left, right, height }) =>
          score > TEXT &&
          // Des pointillés seuls, parfois lus "OO".
          /[\p{L}\p{N}]/u.test(text) &&
          !/^[Oo0]{2,}$/.test(text) &&
          // "-67-" : un numéro de page.
          !/^[-–] ?\d{1,3} ?[-–]$/.test(text) &&
          // Une lettre sur toute une colonne : un filet, un dessin.
          text.length * height * 4 > right - left,
      ),
    )
    const angle = Math.atan(
      findMiddle(
        lines
          .filter(({ left, right, height }) => right - left > height * 6)
          .map(({ left, right, start, end }) => (end - start) / (right - left)),
      ),
    )
    const size = findMiddle(lines.map(({ height }) => height)) || 1
    const scale = BODY / size
    const fragments = dropDots(joinCapitals(lines, size)).map(({ text, left, right, start, height }) => ({
      page: index + 1,
      x: (left * Math.cos(angle) + start * Math.sin(angle)) * scale,
      y: (start * Math.cos(angle) - left * Math.sin(angle)) * scale,
      width: ((right - left) / Math.cos(angle)) * scale,
      height: BODY * roundSize(height / size, text),
      measured: height * scale,
      text: fixLetters(tidyRead(text), isWord),
      isWhole: true,
    }))
    joinTitles(fragments)
    return alignMargins(fragments).sort((a, b) => a.y - b.y)
  })
}

/** Le bord de la page voisine : des bouts de lignes, coupés par le bord de la photo. */
function dropEdges(lines: ReadLine[]): ReadLine[] {
  const isCut = ({ left, right }: ReadLine) => (left < 0.005 || right > 0.995) && right - left < 0.12
  const cut = lines.filter(isCut)
  return cut.length < 3 ? lines : lines.filter((line) => !cut.includes(line))
}

/** Une grande initiale est lue à part : "P", puis "AIN D'ÉPICES". */
function joinCapitals(lines: ReadLine[], size: number): ReadLine[] {
  const capitals = lines.filter(({ text, height }) => /^\p{Lu}$/u.test(text) && height > size * 1.4)
  return lines.flatMap((line) => {
    if (capitals.includes(line)) return []
    const capital = capitals.find(
      ({ right, start, height }) =>
        /^\p{Lu}{2}/u.test(line.text) &&
        Math.abs(line.left - right) < height &&
        Math.abs(line.start - start) < height,
    )
    if (!capital) return line
    const link = /^[LD]$/.test(capital.text) && /^[AEÉÈÊIOŒUYH]/.test(line.text) ? "'" : ''
    return { ...line, text: capital.text + link + line.text, left: capital.left, height: capital.height }
  })
}

/** "Farine ........ 200 g" : les pointillés d'une liste, pris pour des puces ou des points. */
function dropDots(lines: ReadLine[]): ReadLine[] {
  const DOTS = /\p{L}[ )）]*(?:\.{2,}|…)/u
  if (lines.filter(({ text }) => DOTS.test(text)).length < 3) return lines
  // "...gousse" : le 1 s'est perdu dedans.
  const ALONE = /^[ .…]*(?=(?:gousse|pincée|sachet|tranche|feuille|branche|botte)$)/
  const whole = lines.map((line) => ({ ...line, text: line.text.replace(ALONE, '1 ') }))
  return joinDots(whole).map((line) => ({
    ...line,
    text: line.text
      .replace(/^[ .…]+(?=[\d½¼¾]|[lI] )/, '')
      .replace(/ ?(?:\.{2,}|…)[ .…]*(?=[\d½¼¾]|[lI] )/, ' : ')
      .replace(/ ?(?:\.{2,}|…)[ .…]*$| \.$/, '')
      // La queue du "g".
      .replace(/(\d ?)[aq]$/, '$1g')
      // Des pointillés pas lus : "Salade verte30 g".
      .replace(/(\p{L})\.?(?=\d+(?:,\d+)? ?(?:k?g|[cdm]?l)$)/u, '$1 : '),
  }))
}

/** Le produit à gauche, sa quantité au bout des pointillés : la même ligne, avant de redresser la page. */
function joinDots(lines: ReadLine[]): ReadLine[] {
  const all = lines.filter(({ text }) => /^[ .…]*[\dlI½¼¾](?:cuil\.|c\.|[^.…]){0,18}$/.test(text))
  const edge = findMiddle(all.map(({ right }) => right))
  // Un numéro d'étape n'est pas au bout des pointillés.
  const amounts = all.filter(({ text, right }) => !/^\d+$/.test(text) || Math.abs(right - edge) < 0.02)
  // "Farine ........ 200 g" a déjà la sienne.
  const names = lines.filter((line) => !amounts.includes(line) && !/(?:\.{2}|…).*[\d½¼¾]/.test(line.text))
  const pairs = amounts
    .flatMap((amount) => names.map((name) => ({ amount, name, gap: Math.abs(name.end - amount.start) })))
    .filter(
      ({ amount, name, gap }) =>
        Math.abs(amount.left - name.right - 0.18) < 0.21 && gap < Math.max(amount.height, name.height) * 0.6,
    )
    .sort((a, b) => a.gap - b.gap)
  const joined = new Map<ReadLine, ReadLine>()
  const used = new Set<ReadLine>()
  for (const { amount, name } of pairs) {
    if (joined.has(name) || used.has(amount)) continue
    joined.set(name, amount)
    used.add(amount)
  }
  return lines.flatMap((line) => {
    const amount = joined.get(line)
    if (!amount) return used.has(line) ? [] : line
    const { text, right, end } = amount
    return {
      ...line,
      text: `${line.text.replace(/[ .…]+$/, '')} ... ${text.replace(/^[ .…]+/, '')}`,
      right,
      end,
    }
  })
}

/** De ligne en ligne, une marge qui penche reste une marge : toutes ses lignes prennent la même. */
function alignMargins(fragments: Fragment[]): Fragment[] {
  const margins: Fragment[][] = []
  for (const fragment of fragments.toSorted((a, b) => a.y - b.y)) {
    const margin = margins.find((lines) => {
      const last = lines.at(-1)
      const down = last ? fragment.y - last.y : 0
      // Sur la même ligne, ce sont deux colonnes : "3" et "carottes".
      return last && down > BODY * 0.4 && down < BODY * 6 && Math.abs(fragment.x - last.x) < BODY * 1.2
    })
    if (margin) margin.push(fragment)
    else margins.push([fragment])
  }
  return margins.flatMap((lines) => {
    const x = findMiddle(lines.map((line) => line.x))
    return lines.map((line) => ({ ...line, x, width: line.width + line.x - x }))
  })
}

/** Un titre sur plusieurs lignes a la même taille partout. */
function joinTitles(fragments: Fragment[]) {
  const titles = fragments.filter(({ height }) => height > BODY).sort((a, b) => a.y - b.y)
  for (const [index, line] of titles.entries()) {
    const above = titles
      .slice(0, index)
      .findLast(
        (other) =>
          line.y - other.y < line.height * 2.5 &&
          other.x < line.x + line.width &&
          line.x < other.x + other.width &&
          Math.min(line.height, other.height) / Math.max(line.height, other.height) > 0.6,
      )
    if (above) line.height = above.height
  }
}

/** Les nombres à part : "10 cl" est devenu "100 ml". */
const findWords = (text: string) => normalize(tidyRead(text)).match(/\p{L}{3,}/gu) ?? []
const findNumbers = (text: string): string[] => tidyRead(text).match(/\d+/g) ?? []

/**
 * Où chaque texte a été lu. Il a pu être réécrit ou découpé : ce sont ses mots qui le retrouvent. Un même texte écrit
 * deux fois se trouve à deux endroits.
 */
export function findExcerpts(texts: string[], pages: Page[]): (Excerpt | undefined)[] {
  const lines = pages.flatMap((page, index) =>
    page.lines
      .filter(({ score }) => score > TEXT)
      .map((line) => ({ ...line, page: index, words: findWords(line.text) })),
  )
  const used = new Set<ReadLine>()
  return texts.map((text) => {
    const words = new Set(findWords(text))
    const numbers = findNumbers(text)
    const hasNumber = (line: ReadLine) => findNumbers(line.text).some((number) => numbers.includes(number))
    const share = (line: (typeof lines)[number]) =>
      line.words.filter((word) => words.has(word)).length / Math.max(1, line.words.length)
    const found = lines.filter((line) => line.words.length > 0 && share(line) >= 0.6)
    const [best] = found.toSorted(
      (a, b) =>
        Number(used.has(a)) - Number(used.has(b)) ||
        b.words.length * share(b) - a.words.length * share(a) ||
        Number(hasNumber(b)) - Number(hasNumber(a)),
    )
    if (!best) return undefined
    // Les lignes voisines du même paragraphe.
    const near = found.filter(
      (line) =>
        line.page === best.page &&
        Math.abs(line.start - best.start) < best.height * 5 &&
        Math.abs(line.left - best.left) < best.height * 3,
    )
    for (const line of near) used.add(line)
    const left = Math.min(...near.map((line) => line.left))
    const top = Math.min(...near.map(({ start, end, height }) => Math.min(start, end) - height * 0.7))
    const right = Math.max(...near.map((line) => line.right))
    const bottom = Math.max(...near.map(({ start, end, height }) => Math.max(start, end) + height * 0.7))
    return { page: best.page, left, top, width: right - left, height: bottom - top }
  })
}
