import { normalize } from '../api/recipes'
import { parseIngredient } from './ingredient'
import { isUnderstood } from './line'
import { tidyText } from './steps'

/* Une page imprimée, vers une recette. On n'a que des textes et leur place : ni titres, ni listes, ni colonnes. */

/** `y` : la ligne de base, du haut vers le bas. */
export type Fragment = {
  page: number
  x: number
  y: number
  width: number
  height: number
  text: string
  /** Lue sur une photo : la ligne est entière, sa voisine est dans une autre colonne. */
  isWhole?: boolean
}

/** `ignored` : lu, mais laissé de côté. Une publicité, le titre d'une partie, des conseils. */
export type Layout = {
  title: string
  /** La ligne sous le titre : "Dessert, végétarien" sur nos fiches. */
  subtitle: string
  servings?: number
  minutes?: number
  calories?: number
  ingredients: string[]
  steps: string[]
  ignored: string[]
}

/** `order` : son rang dans le document, qui suit en général l'ordre de lecture. */
type Line = Fragment & { order: number; isBullet?: boolean }

const right = ({ x, width }: Fragment) => x + width
const middle = ({ x, width }: Fragment) => x + width / 2
const isSameSize = (a: Line, b: Line) => Math.max(a.height, b.height) / Math.min(a.height, b.height) < 1.12
const isSameRow = (a: Line, b: Line) =>
  a.page === b.page && Math.abs(a.y - b.y) < Math.min(a.height, b.height) * 0.4
const compare = (a: Line, b: Line) => a.page - b.page || a.y - b.y
const isBefore = (a: Line, b: Line) => compare(a, b) < 0
/** La valeur du milieu, ou plus basse si `share` est petit. */
const findMiddle = (values: number[], share = 0.5) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length * share)] ?? 0
/** Sans accents, majuscules ni espaces : "I N G R É D I E N T S" est un titre. */
const squeeze = (text: string) => normalize(text).replace(/[\s:|]+/g, '')

const INGREDIENTS = /^(les|vos|listedes)?ingredients?(pour.{1,25}|\(.{1,25})?$/
const STEPS =
  /^(la|les|etapesde(la)?)?(preparation|etapes?(asuivre)?|instructions?|realisation|methode|deroulement|progression|recette)(de(la)?recette)?$/
const END =
  /^(notes?|(le|les|nos)?(conseils?|astuces?)|materiel|ustensiles?|commentaires?|donnees?nutri|valeurs?nutri|informationsnutri|questionsfreq|leresumedesavis|vousaimerez|vousallezaimer|donneznousvotreavis|creditphoto|photo:|source|partager)/
const BULLET = /^(?:[•·▪◦‣∙●] ?|\.(?=\d))/
/** "Recette de financiers :" */
const NAMED = /^recette (?!.*[.!?])\p{L}.{0,40}$/iu
/** "> Pour varier" : un conseil, dans un livre. */
const TIP = /^> ?\p{Lu}/u
const AD = /^(la suite apres cette )?publicite$/
const BUTTON = /^(je |j'|ajouter |acheter)|€|\?$/
/** "Pour la pâte" */
const PART = /^pour (?:la|le|les|l'|un|une)\b/i
const SERVINGS =
  /(\d+)(?: ?(?:à|-) ?\d+)? ?(?:pers(?:onnes?)?|parts?|portions?|convives?|couverts?|pi[èe]ces?)(?!\p{L})/iu

/** En dessous, la source est trop mal lue pour valoir une correction. */
const READABLE = 0.7

/** Une par recette, dans l'ordre du document. `name` : le titre du document, s'il en a un. */
export function readLayout(fragments: Fragment[], name = ''): Layout[] {
  const lines = toLines(fragments)
  const starts = lines.filter(({ text }) => INGREDIENTS.test(squeeze(text)))
  const steps = lines.filter(({ text }) => STEPS.test(squeeze(text)))
  const titled = starts.flatMap((start) => steps.flatMap((step) => readTitled(lines, start, step) ?? []))
  const readings =
    titled.length > 0 ? titled : splitByTitle(lines).flatMap((part) => readUntitled(part) ?? [])
  // La même recette se lit de plusieurs façons, selon les titres choisis : la meilleure l'emporte.
  const kept: Reading[] = []
  for (const reading of readings.sort((a, b) => b.score - a.score)) {
    const isApart = kept.every(({ from, to }) => isBefore(to, reading.from) || isBefore(reading.to, from))
    if (isApart && (kept.length === 0 || reading.score >= 3)) kept.push(reading)
  }
  return kept
    .sort((a, b) => compare(a.from, b.from))
    .flatMap((reading, index) => {
      const previous = kept[index - 1]
      const next = kept[index + 1]
      const own = lines.filter(
        (line) => (!previous || isBefore(previous.to, line)) && (!next || isBefore(line, next.from)),
      )
      const { ingredients, steps } = reading
      const products = ingredients.filter((text) => !isPart(text))
      if (products.filter(isUnderstood).length < products.length * READABLE) return []
      return {
        ...readTitle(own, reading.from, name),
        ...readFacts(own, reading),
        ingredients,
        steps,
        ignored: findIgnored(own, reading),
      }
    })
}

/** Les morceaux d'une même ligne, recollés. Un grand espace sépare deux colonnes. */
function toLines(fragments: Fragment[]): Line[] {
  const rows: Line[][] = []
  dropRepeated(fragments).forEach((fragment, order) => {
    const line = { ...fragment, order }
    const row = rows.findLast(([first]) => first && isSameRow(first, line))
    if (row) row.push(line)
    else rows.push([line])
  })
  return rows
    .flatMap((row) => {
      const joined: Line[] = []
      for (const next of row.sort((a, b) => a.x - b.x)) {
        const last = joined.at(-1)
        const gap = last ? next.x - right(last) : 0
        // Un texte qui en recouvre un autre vient d'un bandeau.
        if (
          last &&
          !next.isWhole &&
          gap > next.height * -0.4 &&
          gap < next.height * 1.2 &&
          isSameSize(last, next)
        ) {
          last.text += (gap > next.height * 0.12 ? ' ' : '') + next.text
          last.width = right(next) - last.x
          last.order = Math.min(last.order, next.order)
        } else joined.push(next)
      }
      return joined
    })
    .map((line) => {
      const text = tidyText(line.text.replace(/\p{Co}/gu, ' '))
      return { ...line, text: text.replace(BULLET, ''), isBullet: BULLET.test(text) }
    })
    .filter(({ text }) => /[\p{L}\d½¼¾]/u.test(text))
    .sort(compare)
}

/** En-tête, pied de page, bandeau collé à l'écran : le même texte, à la même place, sur plusieurs pages. */
function dropRepeated(fragments: Fragment[]): Fragment[] {
  const place = ({ x, y, text }: Fragment) =>
    `${Math.round(x)} ${Math.round(y)} ${text.replace(/\d+(?= ?(?:of|sur|\/) ?\d+$)/, '')}`
  const places = Map.groupBy(fragments, place)
  return fragments.filter(
    (fragment) =>
      !/\p{L}{2}/u.test(fragment.text) ||
      places.get(place(fragment))?.every(({ page }) => page === fragment.page),
  )
}

/** Une recette possible. `used` : les lignes gardées. */
type Reading = { ingredients: string[]; steps: string[]; used: Line[]; score: number; from: Line; to: Line }

function readTitled(lines: Line[], start: Line, step: Line): Reading | undefined {
  const isBeside = start.page === step.page && Math.abs(start.y - step.y) < start.height * 2
  if (!isBeside && isBefore(step, start)) return undefined
  const border = Math.max(start.x, step.x) - 20
  const under = (title: Line) =>
    lines.filter(
      (line) =>
        isBefore(title, line) &&
        !isSameRow(line, title) &&
        (!isBeside || line.x > border === title.x > border),
    )
  const list = under(start).filter((line) => isBeside || isBefore(line, step))
  const size = findMiddle(lines.map(({ height }) => height))
  return read(until(list, start, size), until(under(step), step, size), start)
}

/**
 * Jusqu'au titre suivant : aussi grand que celui de la partie, sauf une étape ou une sous-partie. `size` : celle du
 * texte. Sur une photo, un titre à peine plus grand a la même : il faut alors plus grand que lui.
 */
function until(lines: Line[], title: Line, size: number): Line[] {
  const least = title.isWhole && title.height <= size ? size * 1.2 : title.height * 0.95
  const end = lines.findIndex(
    ({ text, height }) =>
      END.test(squeeze(text)) ||
      (height > least &&
        !/^([\d½⅓⅔¼¾⅛]|pour )/i.test(text) &&
        !SERVINGS.test(text) &&
        !INGREDIENTS.test(squeeze(text))),
  )
  return end < 0 ? lines : lines.slice(0, end)
}

/** Sans titre "Ingrédients" : une colonne de quantités à côté du texte. */
function readUntitled(lines: Line[]): Reading | undefined {
  const [first] = lines
  const title = lines.findIndex(({ text }) => STEPS.test(squeeze(text)))
  if (first && title > 0 && NAMED.test(first.text))
    return read(lines.slice(1, title), lines.slice(title + 1), first)
  const all = lines.filter(
    ({ text }) => text.length < 50 && isUnderstood(text) && parseIngredient(text).quantity,
  )
  const bullets = all.filter(({ isBullet }) => isBullet)
  const amounts = bullets.length < 3 ? all : bullets
  if (!first || amounts.length < 3) return undefined
  const from = Math.min(...amounts.map(({ x }) => x))
  const to = Math.max(...amounts.map(right))
  const isInColumn = (line: Line) =>
    middle(line) > from && middle(line) < to && line.width < (to - from) * 1.5
  const others = lines.filter((line) => !isInColumn(line))
  // Le texte de la recette, sans les colonnes voisines : durées, contact.
  const columns = [...Map.groupBy(others, ({ x }) => Math.round(x / 10)).values()]
  const [widest, ...rest] = columns.sort((a, b) => countLetters(b) - countLetters(a))
  const body = widest && followText(widest, rest)
  const tip = body?.findIndex(({ text }) => TIP.test(text)) ?? -1
  return body && read(lines.filter(isInColumn), tip < 0 ? body : body.slice(0, tip), first)
}

/** Le texte qui contourne une photo change de marge, sans changer d'interligne. */
function followText(body: Line[], others: Line[][]): Line[] {
  const isNext = (last: Line | undefined, next: Line | undefined) =>
    !!last &&
    !!next &&
    next.page === last.page &&
    next.y > last.y &&
    next.y - last.y < last.height * 2.5 &&
    next.x < right(last) &&
    last.x < right(next)
  const next = others.find((lines) => isNext(body.at(-1), lines[0]) || isNext(lines.at(-1), body[0]))
  if (!next) return body
  return followText(
    [...body, ...next].sort(compare),
    others.filter((lines) => lines !== next),
  )
}

const countLetters = (lines: Line[]) => lines.reduce((total, { text }) => total + text.length, 0)

/** Plusieurs recettes à la suite : chacune commence par le plus grand texte, ou par "Recette de financiers". */
function splitByTitle(lines: Line[]): Line[][] {
  const size = Math.max(...lines.filter(({ text }) => /\p{L}{4}/u.test(text)).map(({ height }) => height))
  // Une feuille sans titre plus grand que le texte.
  const isStart = ({ height, text }: Line) => (size < 11 ? NAMED.test(text) : height > size * 0.95)
  const parts: Line[][] = [[]]
  let title: Line | undefined
  for (const line of lines) {
    if (isStart(line)) {
      const isSameTitle = title?.page === line.page && line.y - title.y < size * 2
      if (!isSameTitle) parts.push([])
      title = line
    }
    parts.at(-1)?.push(line)
  }
  return parts
}

function read(list: Line[], text: Line[], from: Line): Reading | undefined {
  const ingredients = readList(list)
  const steps = readText(text)
  const products = ingredients.texts.filter((line) => !isPart(line))
  const understood = products.filter(isUnderstood).length
  if (understood === 0 || steps.texts.length === 0) return undefined
  const used = [...ingredients.used, ...steps.used].sort(compare)
  const doubts = products.length - understood
  return {
    ingredients: ingredients.texts,
    steps: steps.texts,
    used,
    score: understood - doubts / 2 + Math.min(steps.texts.length, 3) / 10,
    from,
    to: used.at(-1) ?? from,
  }
}

/** Entre le premier ingrédient et la dernière étape, et ce qui suit de près : les conseils. */
function findIgnored(lines: Line[], { from, to, used }: Reading): string[] {
  const kept = new Set(used.map(({ order }) => order))
  const inside = lines.filter((line) => isBefore(from, line) && !isBefore(to, line) && !kept.has(line.order))
  const after = lines.filter((line) => isBefore(to, line)).slice(0, 8)
  const isTitle = (text: string) => [INGREDIENTS, STEPS, END].some((title) => title.test(squeeze(text)))
  return [...inside, ...after]
    .map(({ text }) => text)
    .filter((text) => /\p{L}{3}/u.test(text) && !(isTitle(text) && text.length < 25))
}

/* Les ingrédients */

const CONTAINER =
  /^(?:petite?s? |grande?s? |grosse?s? )?(?:bo[iî]te|bocal|bol|botte|brique|barquette|cube|filet|grain|morceau|paquet|poign[ée]e|pointe|rouleau|tablette|verre)s?$/i

/** Une quantité sans son produit : "400 g", "1 petite boîte". */
function isAmount({ text }: Line): boolean {
  if (/^quelques? \p{L}+\(s\)$/iu.test(text)) return true
  const { name, quantity, precision } = parseIngredient(text)
  return !!quantity && !precision && (!name || CONTAINER.test(name))
}

const isPart = (text: string) => PART.test(text) || /:$/.test(text)

/** Une phrase, sans quantité ni produit connu. */
const isNoise = (text: string) =>
  !isPart(text) && !parseIngredient(text).quantity && !isUnderstood(text) && text.split(/[ ']/).length > 4

type Texts = { texts: string[]; used: Line[] }

const DIRECTIONS = ['RIGHT', 'LEFT', 'BELOW', 'ABOVE'] as const
type Direction = (typeof DIRECTIONS)[number]

function readList(lines: Line[]): Texts {
  return readBullets(lines) ?? readAmounts(lines)
}

/** La suite est sur la ligne d'après. */
const OPEN = /(?:[,+(]| (?:ou|et|de|à|soit|environ)| d['’])$/i

/** Une puce commence un ingrédient. Le reste le continue, nomme une partie, ou n'en est pas un : "Cuisson : 20 min". */
function readBullets(lines: Line[]): Texts | undefined {
  const isIngredient = ({ text }: Line) => isUnderstood(text) && !!parseIngredient(text).quantity
  const bullets = lines.filter(({ isBullet }) => isBullet)
  const plain = lines.filter((line) => !line.isBullet && isIngredient(line) && !DURATION.test(line.text))
  if (bullets.filter(isIngredient).length < 3 || plain.length > bullets.length) return undefined

  const items: { text: string; last: Line; isPart?: boolean }[] = []
  const used: Line[] = []
  for (const line of lines) {
    const previous = items.at(-1)
    const isNear = previous?.last.page === line.page && line.y - previous.last.y < previous.last.height * 3.5
    // "1 œuf entier", puis "+ 2 jaunes d'œufs"
    const added = /^\+ ?(?=\d)/.exec(line.text)
    // La puce n'a pas été lue. Pas après "300 g de chocolat ou".
    const isNew = /^\d/.test(line.text) && isIngredient(line) && !OPEN.test(previous?.text ?? '')
    if (line.isBullet || added || (isNear && isNew))
      items.push({ text: line.text.slice(added?.[0].length ?? 0), last: line })
    else if (previous?.isPart && isNear && isUpper(previous.text) === isUpper(line.text)) {
      previous.text += ` ${line.text}`
      previous.last = line
    } else if (isPart(line.text)) items.push({ text: line.text, last: line, isPart: true })
    else if (previous && !previous.isPart && isNear) {
      previous.text += ` ${line.text}`
      previous.last = line
    } else continue
    used.push(line)
  }
  // "150 g de beurre + pour le moule"
  return { texts: items.map(({ text }) => text.replace(/ \+ (?=pour )/, ', et ')), used }
}

const isUpper = (text: string) => text === text.toUpperCase()

function readAmounts(lines: Line[]): Texts {
  const useful = joinEnds(
    keepReadable(
      lines.filter(
        ({ text }) =>
          !INGREDIENTS.test(squeeze(text)) &&
          !AD.test(normalize(text)) &&
          !BUTTON.test(normalize(text)) &&
          // Le choix des portions : "1x 2x 3x", "4 personnes".
          !/^\d+x$/.test(text) &&
          !(SERVINGS.test(text) && text.length < 25),
      ),
    ),
  )
  const amounts = useful.filter(isAmount)
  const names = joinWraps(
    useful.filter((line) => !isAmount(line)),
    amounts,
  )
  const [best] = DIRECTIONS.map((direction) => pair(amounts, names, direction)).sort(
    (a, b) => b.score - a.score,
  )
  const size = findMiddle(names.map(({ height }) => height))
  const texts = (best?.lines ?? [])
    .sort((a, b) => a.order - b.order)
    // Plus grand que les ingrédients, et sans quantité : "Biscuit" est le titre d'une partie.
    .map(({ text, height }) =>
      height > size * 1.05 && !isPart(text) && !parseIngredient(text).quantity ? `${text} :` : text,
    )
    .filter((text) => !isNoise(text))
  const all = texts.join('\n')
  return { texts, used: useful.filter(({ text }) => all.includes(text)) }
}

/** Lignes centrées, "Amandes en poudre :" puis "35 g" dessous. */
function joinEnds(lines: Line[]): Line[] {
  const joined: Line[] = []
  for (const line of lines) {
    const start = joined.findLast(
      (other) =>
        other.page === line.page &&
        /:$/.test(other.text) &&
        !PART.test(other.text) &&
        Math.abs(middle(other) - middle(line)) < line.height * 0.5 &&
        line.y - other.y < line.height * 2,
    )
    if (start && isAmount(line)) start.text += ` ${line.text}`
    else joined.push(line)
  }
  return joined
}

/** Une publicité ou un bandeau n'a pas la taille des ingrédients. */
function keepReadable(lines: Line[]): Line[] {
  const isReadable = (line: Line) => isAmount(line) || isUnderstood(line.text) || isPart(line.text)
  return [...Map.groupBy(lines, ({ height }) => Math.round(height * 2)).values()]
    .filter((group) => group.filter(isReadable).length >= group.length * 0.3)
    .flat()
    .sort(compare)
}

/** Chaque quantité seule avec son produit : à côté, dessous, ou dessus. */
function pair(amounts: Line[], names: Line[], direction: Direction): { lines: Line[]; score: number } {
  const free = new Set(names.filter(({ text }) => !isPart(text)))
  let score = 0
  const pairs = amounts.map((amount) => {
    const [closest] = [...free]
      .map((name) => ({ name, distance: measure(amount, name, direction) }))
      .sort((a, b) => a.distance - b.distance)
    if (!closest || closest.distance === Number.POSITIVE_INFINITY) return amount
    const { name, distance } = closest
    free.delete(name)
    // À égalité, les plus proches.
    score += 1 - distance / 10_000
    return { ...name, text: `${amount.text} ${name.text}`, order: Math.min(amount.order, name.order) }
  })
  return { lines: [...pairs, ...names.filter((name) => isPart(name.text) || free.has(name))], score }
}

function measure(amount: Line, name: Line, direction: Direction): number {
  if (direction === 'RIGHT' || direction === 'LEFT') {
    const across = direction === 'RIGHT' ? name.x - right(amount) : amount.x - right(name)
    return isSameRow(amount, name) && across > 0 ? across : Number.POSITIVE_INFINITY
  }
  const down = direction === 'BELOW' ? name.y - amount.y : amount.y - name.y
  const isAligned =
    amount.page === name.page && amount.x < right(name) && name.x < right(amount) && down < amount.height * 5
  return isAligned && down > 0 ? down : Number.POSITIVE_INFINITY
}

const UNCLOSED = /\([^)]*$/
const UNFINISHED = /(?:^| )(?:de|d'|du|des|ou|à|et|en|avec|pour|sans|une?|la|le|les|au|aux)$|[,'-]$|: ?\d+$/iu

/** Un ingrédient coupé en deux lignes : plus serrées que deux ingrédients, ou phrase laissée en suspens. */
function joinWraps(lines: Line[], amounts: Line[]): Line[] {
  const isStart = (line: Line) =>
    !!parseIngredient(line.text).quantity || amounts.some((amount) => isSameRow(amount, line))
  const above = (line: Line) =>
    lines.findLast(
      (other) =>
        other.page === line.page &&
        isSameSize(other, line) &&
        line.y - other.y > other.height * 0.5 &&
        (Math.abs(other.x - line.x) < line.height ||
          Math.abs(middle(other) - middle(line)) < line.height * 0.5),
    )
  // Nul si aucune quantité ne marque le début d'un ingrédient.
  const usual = findMiddle(
    lines.filter(isStart).flatMap((line) => {
      const other = above(line)
      return other ? line.y - other.y : []
    }),
  )

  const joined: (Line & { last: Line })[] = []
  for (const line of lines) {
    const other = above(line)
    const start = joined.find(({ last }) => last === other)
    const gap = other ? line.y - other.y : Number.POSITIVE_INFINITY
    const isWrap =
      !!start &&
      gap < line.height * 2.2 &&
      (UNFINISHED.test(start.text) ||
        (gap < usual * 0.9 && (!isStart(line) || UNCLOSED.test(start.text))) ||
        (!isStart(line) &&
          (UNCLOSED.test(start.text) || (gap < line.height * 1.6 && isFull(start.last, line, lines)))))
    if (isWrap) {
      start.text += (/-$/.test(start.text) ? '' : ' ') + line.text
      start.last = line
    } else joined.push({ ...line, last: line })
  }
  return joined
}

/** Le premier mot de la suite ne tenait plus sur la ligne du dessus. */
function isFull(line: Line, next: Line, lines: Line[]): boolean {
  if (!/^[\p{Ll}(]/u.test(next.text)) return false
  const edge = Math.max(...lines.filter(({ x }) => Math.abs(x - line.x) < line.height).map(right))
  const [word = ''] = next.text.split(' ')
  return right(line) + (next.width * (word.length + 1)) / next.text.length > edge
}

/* La préparation */

const NUMBER = /^(?:[ée]tape ?)?\d{1,2} ?[.):]?$/i
const NUMBERED = /^\d{1,2} ?[.):] ?\p{L}/u
/** "② Dans un saladier", ou "3 Battez" quand le rond n'a pas été lu. */
const CIRCLED = /^(?:([①-⑳])|(\d{1,2})) ?(?=\p{Lu}\p{Ll})/u
const SENTENCE_END = /[.!?:)]$/

/** "Montage", "Pour le biscuit" : le titre d'une partie, pas une étape. */
const isSection = (text: string) =>
  /^\p{Lu}.{2,44}:$/u.test(text) ||
  (/^\p{Lu}/u.test(text) &&
    /^(?:(?:la |le |les |l')?(?:preparation|cuisson|montage|dressage|finitions?|service|decoration|assemblage)\b|(?:pour )?(?:la|le|les|l'|un|une)\b).{0,45}$/.test(
      normalize(text),
    ))

function readText(all: Line[]): Texts {
  const isCircled = areNumbers(all.flatMap(({ text }) => readNumber(text) ?? []))
  const lines = isCircled
    ? all.map((line) => ({ ...line, text: line.text.replace(CIRCLED, `${readNumber(line.text)}. `) }))
    : all
  const sizes = [...Map.groupBy(lines, ({ height }) => Math.round(height * 2) / 2)]
  const [[size = 0] = []] = sizes.sort(([, a], [, b]) => countLetters(b) - countLetters(a))
  const isBody = ({ height, text }: Line) =>
    Math.abs(height - size) < 0.6 && !NUMBER.test(text) && !AD.test(normalize(text))
  const body = lines.filter(isBody)
  const pitch = findPitch(body)
  // Par page : une colonne peut continuer de l'autre côté de la page suivante.
  const edges = new Map(
    [...Map.groupBy(body, ({ page }) => page)].map(([page, lines]) => {
      const left = findMiddle(lines.map(({ x }) => x))
      // Une ligne qui s'arrête avant finit son paragraphe.
      return [page, { left, end: left + (Math.max(...lines.map(right)) - left) * 0.7 }]
    }),
  )
  const numbers = lines.filter(({ text }) => NUMBER.test(text))
  const numbered = findNumbered(numbers, body)
  // Un titre, une publicité ou une photo sépare deux paragraphes.
  const starts = new Set(numbered)
  // Une étape par ligne, sans point final : la majuscule les sépare.
  const isStart = ({ text }: Line) => /^\p{Lu}/u.test(text)
  if (!body.some(({ text }) => /[.!?]$/.test(text))) for (const line of body.filter(isStart)) starts.add(line)
  for (const mark of lines)
    if (!isBody(mark) && !numbers.includes(mark)) starts.add(body.find((line) => isBefore(mark, line)))

  const paragraphs: { text: string; lines: Line[]; isTitle: boolean }[] = []
  let last: Line | undefined
  for (const [index, line] of body.entries()) {
    const previous = paragraphs.at(-1)
    const next = body[index + 1]
    const edge = edges.get(line.page)
    // Un titre au-dessus d'étapes numérotées.
    if (previous && /^1 ?[.)]/.test(line.text) && !/^\d|[.!?:)]$/.test(previous.text)) previous.isTitle = true
    const isDone = !!previous && SENTENCE_END.test(previous.text)
    const isContinued = !!previous && !isDone && !previous.isTitle && /^\p{Ll}/u.test(line.text)
    const isTitle =
      !/[.!?)]$/.test(line.text) &&
      // "3. Le couper en deux" est une étape, sauf si le texte de l'étape 3 suit.
      (!numbered.has(line) || (!!next && !numbered.has(next) && /^\p{Lu}/u.test(next.text))) &&
      (line.x < (edge?.left ?? 0) - line.height * 3 || ((isDone || !previous) && isSection(line.text)))
    const isSamePage = last?.page === line.page
    const isApart = !isSamePage || line.y - (last?.y ?? 0) > pitch * 1.25
    if (
      !previous ||
      previous.isTitle ||
      isTitle ||
      (!!last && !isDone && right(last) < (edges.get(last.page)?.end ?? 0) && /^\p{Lu}/u.test(line.text)) ||
      (starts.has(line) && !isContinued) ||
      NUMBERED.test(line.text) ||
      (isApart && !isContinued && (isSamePage || isDone))
    )
      paragraphs.push({ text: line.text, lines: [line], isTitle })
    else {
      previous.text += (/\p{L}-$/u.test(previous.text) ? '' : ' ') + line.text
      previous.lines.push(line)
    }
    last = line
  }
  const steps = paragraphs.filter(({ text, isTitle }) => !isTitle && !/\?$/.test(text))
  // Le libellé d'un bouton, sous la dernière étape.
  const isLabel = (text = '') => !SENTENCE_END.test(text) && text.split(' ').length <= 4
  while (isLabel(steps.at(-1)?.text) && SENTENCE_END.test(steps.at(-2)?.text ?? '')) steps.pop()
  return { texts: steps.map(({ text }) => text), used: steps.flatMap(({ lines }) => lines) }
}

function readNumber(text: string): number | undefined {
  const [, circled, digits] = CIRCLED.exec(text) ?? []
  return circled ? circled.charCodeAt(0) - 0x245f : digits ? Number(digits) : undefined
}

/** Des étapes se suivent : 2, 3, 5. "2 Oranges" puis "4 Citrons" sont une garniture. */
const areNumbers = (numbers: number[]) =>
  numbers.every((number, index) => index === 0 || number > (numbers[index - 1] ?? 0)) &&
  numbers.some((number) => numbers.includes(number + 1))

/** La première ligne de chaque étape. Son numéro est à côté ou au-dessus, ou au milieu de la hauteur de l'étape. */
function findNumbered(numbers: Line[], body: Line[]): Set<Line | undefined> {
  const beside = numbers.map(
    (number) =>
      body.find((line) => isSameRow(line, number)) ??
      body.find((line) => line.page === number.page && isBefore(number, line)),
  )
  const closest = (line: Line) =>
    numbers
      .filter(({ page }) => page === line.page)
      .toSorted((a, b) => Math.abs(a.y - line.y) - Math.abs(b.y - line.y))[0]
  const middles = body.filter((line, index) => {
    const number = closest(line)
    const previous = body[index - 1]
    return number && number !== (previous && closest(previous))
  })
  // Une étape commence par une majuscule.
  const count = (starts: (Line | undefined)[]) =>
    new Set(starts).size - 2 * starts.filter((line) => /^\p{Ll}/u.test(line?.text ?? '')).length
  return new Set(count(middles) > count(beside) ? middles : beside)
}

/** L'écart habituel entre deux lignes d'un paragraphe. */
function findPitch(lines: Line[]): number {
  const gaps = lines.flatMap((line, index) => {
    const next = lines[index + 1]
    return next && next.page === line.page && next.y > line.y ? next.y - line.y : []
  })
  // Des étapes d'une ligne, bien espacées, n'ont pas d'écart habituel.
  return Math.min(findMiddle(gaps, 0.3), findMiddle(lines.map(({ height }) => height)) * 2)
}

/* Le reste de la fiche */

/** Le plus grand texte avant les ingrédients, ou celui qui ressemble au titre du document. */
function readTitle(lines: Line[], from: Line, name: string): Pick<Layout, 'title' | 'subtitle'> {
  const titles: Line[] = []
  for (const line of lines) {
    if (isBefore(from, line)) break
    const plain = squeeze(line.text)
    if (!/\p{L}{3}/u.test(line.text) || INGREDIENTS.test(plain) || STEPS.test(plain)) continue
    const last = titles.at(-1)
    const isWrap =
      last?.page === line.page &&
      isSameSize(last, line) &&
      line.y - last.y < line.height * 2 &&
      (Math.abs(last.x - line.x) < line.height || Math.abs(middle(last) - middle(line)) < 200)
    if (last && isWrap) titles[titles.length - 1] = { ...line, text: `${last.text} ${line.text}` }
    else titles.push(line)
  }
  const findWords = (text: string) => new Set(normalize(text).match(/\p{L}{3,}/gu))
  const words = findWords(name)
  const share = ({ text }: Line) => {
    const found = findWords(text)
    const shared = (2 * [...found].filter((word) => words.has(word)).length) / (found.size + words.size)
    return shared > 0.4 ? shared : 0
  }
  const best = titles
    .filter(({ height, text }) => height >= 11 || NAMED.test(text))
    .toSorted((a, b) => share(b) - share(a) || b.height - a.height)[0]
  const isNamed = words.size > 1 && !(best && share(best))
  const title = isNamed ? name : (best?.text ?? '')
  return {
    title: title === title.toUpperCase() ? title.charAt(0) + title.slice(1).toLowerCase() : title,
    subtitle: (best && titles[titles.indexOf(best) + 1]?.text) ?? '',
  }
}

function readFacts(lines: Line[], { from, to }: Reading): Pick<Layout, 'servings' | 'minutes' | 'calories'> {
  const near = lines.filter((line) => !isBefore(to, line))
  // À partir du titre "Ingrédients", puis en remontant : une page propose souvent d'autres recettes.
  const rows = [...Map.groupBy(near, (line) => near.find((other) => isSameRow(other, line))).values()]
  const start = rows.findIndex((row) => row.includes(from))
  const texts = [...rows.slice(start), ...rows.slice(0, start).reverse()].map((row) =>
    row.map(({ text }) => text).join(' '),
  )
  const find = (pattern: RegExp) =>
    texts.flatMap((text) => Number(pattern.exec(text)?.[1]) || []).find(Boolean)
  const minutes = (label: string) => readMinutes(findValue(near, label, DURATION))
  const preparation = minutes('(?:tempsde)?prep(?:aration|\\.)')
  const parts = preparation + minutes('(?:tempsde)?cuisson') + minutes('(?:tempsde)?(?:repos|attente)')
  // "Ingrédients pour 12 mini cakes"
  const yields = /^ingr.*? pour (\d+) \p{L}/iu.exec(from.text)?.[1]
  return {
    servings:
      find(SERVINGS) ??
      (Number(yields) || undefined) ??
      (Number(findValue(near, '(?:portion|personne|part)s?', /\d+/)) || undefined),
    calories: find(/(\d+) ?kcal/i),
    minutes: minutes('(?:tempstotal|dureetotale|duree|total)') || (preparation && parts) || undefined,
  }
}

const DURATION = /\d+ ?h(?:eures?)?(?: ?\d+)?(?: ?(?:min|mn))?|\d+ ?(?:min|mn)/i

/** Sur la même ligne que son nom, à côté, ou juste dessous : "Cuisson : 35 min", "15 min de cuisson". */
function findValue(lines: Line[], label: string, value: RegExp): string {
  const isLabel = new RegExp(`^(?:${label}|de${label})$`)
  for (const line of lines) {
    const [found = ''] = value.exec(line.text) ?? []
    // "1 h 20 + 1 h de repos = 2 h 20", sur nos fiches : le repos n'est pas du temps de recette.
    if (!isLabel.test(squeeze(line.text.replace(found, '').replace(/\+.*/, '')))) continue
    if (found) return found
    const [closest] = lines
      .filter((other) => other.page === line.page && value.test(other.text) && other.text.length < 25)
      .map((other) => ({
        other,
        distance: Math.min(measure(line, other, 'RIGHT'), measure(line, other, 'BELOW')),
      }))
      .sort((a, b) => a.distance - b.distance)
    if (closest && closest.distance < Number.POSITIVE_INFINITY)
      return value.exec(closest.other.text)?.[0] ?? ''
  }
  return ''
}

/** Arrondies à 5 min. */
function readMinutes(text: string): number {
  const [, hours = 0] = /(\d+) ?h/i.exec(text) ?? []
  const [, minutes = 0] = /(?:h(?:eures?)? ?|^)(\d+)(?! ?h|\d)/i.exec(text) ?? []
  return Math.ceil((Number(hours) * 60 + Number(minutes)) / 5) * 5
}
