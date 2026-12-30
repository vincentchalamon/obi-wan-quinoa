import { normalize, recipes } from '../api/recipes'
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
  /** Sa hauteur mesurée : `height` ne garde que des paliers, un titre un peu plus grand y a la taille du texte. */
  measured?: number
}

/** `ignored` : lu, mais laissé de côté. Une publicité, le titre d'une partie, les conseils d'une photo. */
export type Layout = {
  title: string
  /** La ligne sous le titre : "Dessert, végétarien" sur nos fiches. */
  subtitle: string
  servings?: number
  minutes?: number
  cooking?: number
  pause?: number
  calories?: number
  ingredients: string[]
  steps: string[]
  /** Un paragraphe par ligne. */
  tips?: string
  ignored: string[]
  /** Photo lue en partie seulement : à compléter. */
  isPartial?: boolean
}

/** `order` : son rang dans le document, qui suit en général l'ordre de lecture. */
type Line = Fragment & { order: number; isBullet?: boolean; isFact?: boolean }

const right = ({ x, width }: Fragment) => x + width
const middle = ({ x, width }: Fragment) => x + width / 2
const isSameSize = (a: Line, b: Line) => Math.max(a.height, b.height) / Math.min(a.height, b.height) < 1.12
const isSameRow = (a: Line, b: Line) =>
  a.page === b.page && Math.abs(a.y - b.y) < Math.min(a.height, b.height) * 0.4
const isOver = (a: Fragment, b: Fragment) => a.x < right(b) && b.x < right(a)
const compare = (a: Line, b: Line) => a.page - b.page || a.y - b.y
const isBefore = (a: Line, b: Line) => compare(a, b) < 0
/** La valeur du milieu, ou plus basse si `share` est petit. */
const findMiddle = (values: number[], share = 0.5) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length * share)] ?? 0
/** Sans accents, majuscules ni espaces : "I N G R É D I E N T S" est un titre. */
const squeeze = (text: string) => normalize(text).replace(/[\s:|]+/g, '')

const INGREDIENTS =
  /^((les|vos|listedes)?ingredients?|ilvousfaut|ilfaut|cequ'ilfaut|cequ'ilvousfaut)(pour.{1,25}|\(.{1,25}|[•·].{1,20})?$/
const STEPS =
  /^(la|les|le|etapesde(la)?)?(preparation|etapes?(asuivre)?|instructions?|realisation|methode|deroulement|progression|recette|marcheasuivre|moded'emploi|confection|execution)(de(la)?recette)?(\(.{1,15}\))?$/
/** "PRÉPARATION • 5 min • CUISSON • 35 min" : le seul titre des étapes, dans certains livres. */
const TIMED = /^preparation[•·]?\d/
/** "1 • Faites mariner" : des étapes sans titre. */
const FIRST = /^1 ?[.)•·] ?\p{Lu}/u
/** "Ingrédients : 200 g de farine, 3 œufs", puis "Préparation : Mélanger" : chacun en un paragraphe. */
const INLINE =
  /^((?:les )?ingr[ée]dients(?: pour [^:]{1,25})?|(?:la )?(?:pr[ée]paration|r[ée]alisation|recette)(?= ?[:.] ?\p{L})) ?[:.] ?(?=.{12})/iu
const END =
  /^(notes?|(le)?trucs?|bonasavoir|suggestions?|lesaviezvous|leplus|pourvarier|(le|les|nos)?(conseils?|astuces?)|[vt]ariantes?$|materiel|ustensiles?|commentaires?|donnees?nutri|valeurs?nutri|informationsnutri|questionsfreq|leresumedesavis|vousaimerez|vousallezaimer|donneznousvotreavis|creditphoto|photo:|source|partager|pourservir[-–—])/
const TIPS = /^(?:le|les|nos|vos)?(?:conseils?|astuces?)$/
const BULLET = /^(?:[•·▪◦‣∙●] ?|\.(?=\d))/
/** "Recette de financiers :" */
const NAMED = /^recette (?!.*[.!?])\p{L}.{0,40}$/iu
/** "> Pour varier" : un conseil, dans un livre. */
const TIP = /^> ?\p{Lu}/u
/** Sur une photo, "préparation" au début d'une ligne peut finir une phrase. */
const isHeading = ({ isWhole, text }: Line, title: RegExp) =>
  title.test(squeeze(text)) && !(isWhole && /^\p{Ll}/u.test(text))
/** "Astuce" : ce qui suit n'est plus la recette. Pas "(voir / astuces ci-dessous)", la suite d'une phrase. */
const isEnd = ({ isWhole, text }: Line) => END.test(squeeze(text)) && !(isWhole && /^\p{Ll}/u.test(text))
const AD = /^(la suite apres cette )?publicite$/
const BUTTON = /^(je |j'|ajouter |acheter)|€|\?$/
/** "Pour la pâte" */
const PART = /^(?:pour (?:la|le|les|l'|un|une|servir))\b/i
const SERVINGS =
  /(\d+)(?: ?(?:à|-) ?\d+)? ?(?:pers(?:onnes?)?|parts?|portions?|convives?|couverts?|pi[èe]ces?)(?!\p{L})/iu

/** En dessous, la source est trop mal lue. Une photo s'ouvre quand même : elle reste à côté pour corriger. */
const READABLE = 0.7

/** Une par recette, dans l'ordre du document. `name` : le titre du document, s'il en a un. */
export function readLayout(fragments: Fragment[], name = ''): Layout[] {
  const lines = toLines(fragments)
  const starts = lines.filter((line) => isHeading(line, INGREDIENTS))
  const steps = lines.filter((line) => isHeading(line, STEPS))
  const readAll = (steps: Line[]) =>
    starts.flatMap((start) =>
      steps.flatMap((step) => {
        const isLevel = start.page === step.page && Math.abs(start.y - step.y) < start.height * 2
        // Deux colonnes dont l'une commence plus bas, ou deux titres mal alignés : le meilleur l'emporte.
        const isApart = !!start.isWhole && start.page === step.page && !isOver(start, step)
        return [isLevel, isLevel || isApart].flatMap(
          (isBeside) => readTitled(lines, start, step, isBeside) ?? [],
        )
      }),
    )
  const others = [TIMED, FIRST].map((title) =>
    lines.filter(({ isWhole, text }) => isWhole && title.test(title === FIRST ? text : squeeze(text))),
  )
  const titled = [steps, ...others].map(readAll).find((readings) => readings.length > 0) ?? []
  const readings =
    titled.length > 0 ? titled : splitByTitle(lines).flatMap((part) => readUntitled(part) ?? [])
  // La même recette se lit de plusieurs façons, selon les titres choisis : la meilleure l'emporte.
  const kept: Reading[] = []
  for (const reading of readings.sort((a, b) => b.score - a.score)) {
    const isApart = kept.every(({ from, to }) => isBefore(to, reading.from) || isBefore(reading.to, from))
    if (isApart && (kept.length === 0 || reading.score >= 3)) kept.push(reading)
  }
  if (kept.length === 0) return lines.some(({ isWhole }) => isWhole) ? readPart(lines) : []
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
      const isPartial = products.filter(isUnderstood).length < products.length * READABLE
      if (isPartial && !reading.from.isWhole) return []
      const tips = findTips(own, reading.to)
      return {
        ...readTitle(own, reading.from, name),
        ...readFacts(own, reading),
        ingredients,
        steps,
        tips: readParagraphs(tips) || undefined,
        ignored: findIgnored(
          own.filter((line) => !tips.includes(line)),
          reading,
        ),
        isPartial: isPartial || undefined,
      }
    })
}

/** Une photo sans recette reconnue, ou la moitié d'une recette : ce qui ressemble à un ingrédient ou à une étape. */
function readPart(lines: Line[]): Layout[] {
  const [first] = lines
  if (!first) return []
  // "3 Ajoutez les œufs" est une étape.
  const isNumbered = areNumbers(lines.map(({ text }) => text))
  const isIngredient = ({ text }: Line) =>
    !(isNumbered && CIRCLED.test(text)) &&
    text.length < 50 &&
    isUnderstood(text) &&
    !!parseIngredient(text).quantity &&
    !DURATION.test(text)
  const size = findMiddle(lines.map(({ height }) => height))
  const cards = readCards(lines.filter((line) => !isIngredient(line)))
  const list = [...lines.filter(isIngredient), ...cards.list].sort(compare)
  // Une adresse ou un slogan, en bas d'une carte.
  const isShouted = lines.filter(({ text }) => isUpper(text)).length > lines.length / 2
  const others = lines.filter(
    ({ text, height }) =>
      height <= size * 1.2 &&
      text.length > 15 &&
      !(SERVINGS.test(text) && text.length < 25) &&
      !/^(?:www\.|https?:)/i.test(text) &&
      (isShouted || !isUpper(text)),
  )
  const steps = readText(others.filter((line) => !list.includes(line) && !cards.used.includes(line)))
  if (list.length === 0 && steps.texts.length === 0) return []
  const used = new Set([...list, ...cards.used, ...steps.used].map(({ order }) => order))
  const last = lines.at(-1) ?? first
  const reading = { ingredients: [], steps: [], used: list, score: 0, from: last, to: last }
  const { title, subtitle } = readTitle(lines, last, '')
  return [
    {
      title,
      subtitle,
      ...readFacts(lines, reading),
      ingredients: list.map(({ text }) => text),
      steps: steps.texts,
      ignored: lines
        .filter(({ order, text }) => !used.has(order) && /\p{L}{3}/u.test(text) && text !== title)
        .map(({ text }) => text),
      isPartial: true,
    },
  ]
}

/** Une image par ingrédient, sans titre : "75 g", et "de roquefort" dessous. */
function readCards(lines: Line[]): { list: Line[]; used: Line[] } {
  const short = lines.filter(
    ({ text }) => text.length < 25 && !/[.!:]$/.test(text) && !SERVINGS.test(text) && !DURATION.test(text),
  )
  const amounts = short.filter(isAmount)
  const names: Line[] = []
  for (const line of short.filter((line) => !isAmount(line) && line.height < 16)) {
    const last = names.findLast((name) => isOver(name, line) && line.y - name.y < line.height * 3)
    // "fines tranches", puis "de lard".
    if (last && /^(?:de |d')/i.test(line.text)) last.text += ` ${line.text}`
    else names.push({ ...line })
  }
  const list = pair(amounts, names, 'BELOW').lines.filter(
    (line) => !isAmount(line) && (parseIngredient(line.text).quantity || isUnderstood(line.text)),
  )
  if (list.filter(({ text }) => parseIngredient(text).quantity).length < 2) return { list: [], used: [] }
  return { list, used: short.filter(({ text }) => list.some((line) => line.text.includes(text))) }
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
    .flatMap((line) => {
      const [found, title = ''] = (line.isWhole && /^\p{Lu}/u.test(line.text) && INLINE.exec(line.text)) || []
      if (!found) return line
      return [
        { ...line, text: title, y: line.y - line.height * 0.6 },
        { ...line, text: line.text.slice(found.length) },
      ]
    })
    .filter(({ text }) => /[\p{L}\d½¼¾%]/u.test(text))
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

function readTitled(lines: Line[], start: Line, step: Line, isBeside: boolean): Reading | undefined {
  if (!isBeside && isBefore(step, start)) return undefined
  const border = start.isWhole ? findBorder(lines, start, step) : Math.max(start.x, step.x) - 20
  const isOnSide = (line: Line, title: Line) =>
    title.isWhole ? middle(line) > border === middle(title) > border : line.x > border === title.x > border
  // Un encadré "Astuces" à cheval sur deux colonnes : son titre d'un côté, son texte de l'autre.
  const tips = lines.filter((line) => line.isWhole && isEnd(line) && line.text.length < 25)
  const isTip = (line: Line) =>
    tips.some((tip) => isOver(tip, line) && line.y > tip.y && line.y - tip.y < line.height * 2)
  const under = (title: Line) =>
    lines.filter(
      (line) =>
        !isTip(line) &&
        // Sans titre, la première étape fait partie du texte, comme le haut de la colonne d'à côté.
        (isTop(line, title) || (isSameRow(line, title) ? FIRST.test(title.text) : isBefore(title, line))) &&
        (!isBeside || isOnSide(line, title)),
    )
  // "3. Incorporez", à la hauteur de "1. Préparez", ouvre la colonne d'à côté.
  const isStep = (line: Line) => FIRST.test(step.text) && isSameRow(line, step)
  const list = under(start).filter((line) => isBeside || (isBefore(line, step) && !isStep(line)))
  const size = findMiddle(lines.map(({ height }) => height))
  const reading = read(
    until(stack(list, start, size), start, size),
    until(stack(under(step), step, size), step, size),
    start,
  )
  if (!reading) return undefined
  // Les colonnes empilées ont changé de place, pas la page.
  const used = new Set(reading.used.map(({ order }) => order))
  return { ...reading, to: lines.findLast(({ order }) => used.has(order)) ?? reading.to }
}

/** À côté d'un titre, sur une page penchée : le haut de la colonne suivante, pas une durée. */
const isTop = (line: Line, title: Line) =>
  !!line.isWhole &&
  line.x > right(title) &&
  Math.abs(line.y - title.y) < title.height &&
  line.text.length > 15 &&
  !DURATION.test(line.text) &&
  !SERVINGS.test(line.text)

/** Entre deux titres centrés sur leur colonne : là où le moins de lignes passent, et le plus large. */
function findBorder(lines: Line[], start: Line, step: Line): number {
  const [from = 0, to = 0] = [middle(start), middle(step)].sort((a, b) => a - b)
  const under = lines.filter((line) => isBefore(start, line) && isBefore(step, line))
  const [best] = findGaps(under)
    .filter(({ x }) => x > from && x < to)
    .sort((a, b) => a.crossing.length - b.crossing.length || b.width - a.width)
  return best ? best.x - best.width / 2 : Math.max(start.x, step.x) - 20
}

/** Les endroits où une colonne peut commencer. `crossing` : les lignes qui passent au travers. Un bout peut dépasser. */
function findGaps(lines: Line[]) {
  return [...new Set(lines.map(({ x }) => x))].map((x) => {
    const crossing = lines.filter((line) => line.x < x && right(line) > x + line.height)
    const before = lines.filter((line) => line.x < x && !crossing.includes(line))
    return { x, crossing, before, width: x - Math.max(...before.map(right)) }
  })
}

/** Une photo dont le texte est sur plusieurs colonnes : chacune passe sous la précédente. */
function stack(all: Line[], title: Line, size: number): Line[] {
  if (!title.isWhole) return all
  const isTitle = ({ height }: Line) => height > size * 1.2 && height > title.height * 0.95
  const lines = dropEnd(all, isTitle)
  const text = lines.filter((line) => !isTitle(line))
  const [gap] = findGaps(text)
    .filter(({ x, crossing, before }) => {
      const columns = [before, text.filter((line) => line.x >= x)]
      return (
        crossing.length < text.length / 4 &&
        columns.every(
          // Des quantités à droite de leurs produits ne sont pas une colonne de texte.
          (column) => column.length >= 3 && column.filter(isAmount).length < column.length / 2,
        )
      )
    })
    .sort((a, b) => a.crossing.length - b.crossing.length || b.width - a.width)
  if (!gap) return lines

  // Un titre ou une ligne entière sépare ce qui est au-dessus de ce qui est en dessous.
  const bands: Line[][] = [[]]
  for (const line of lines) {
    if (isTitle(line) || gap.crossing.includes(line)) bands.push([line], [])
    else bands.at(-1)?.push(line)
  }
  let bottom = Number.NEGATIVE_INFINITY
  const isLeft = (line: Line) => line.x < gap.x
  return bands
    .flatMap((band) => {
      const first = band.filter(isLeft)
      const second = band.filter((line) => !isLeft(line))
      return first.length > 0 && second.length > 0
        ? [first, second].map((column) => stack(column, title, size))
        : [band]
    })
    .filter((part) => part.length > 0)
    .flatMap((part) => {
      const isColumn = part.every((line) => !isLeft(line) && !isTitle(line))
      const across = isColumn ? gap.x - Math.min(...text.map(({ x }) => x)) : 0
      const down = Math.max(0, bottom + size * 1.3 - (part[0]?.y ?? 0))
      const moved = part.map((line) => ({ ...line, x: line.x - across, y: line.y + down }))
      bottom = moved.at(-1)?.y ?? bottom
      return moved
    })
}

/** "Conseil", en bas d'une colonne : ce qui suit s'en va, sauf la suite des autres colonnes. */
function dropEnd(lines: Line[], isTitle: (line: Line) => boolean): Line[] {
  const index = lines.findIndex((line) => isEnd(line) && (isTitle(line) || line.text.length < 25))
  const end = lines[index]
  if (!end) return lines
  const above = lines.slice(0, index)
  const below = lines.slice(index + 1)
  const isOther = ({ x }: Line) =>
    above.some((line) => line.x === x) &&
    below.every((line) => line.x !== x || right(line) < end.x || line.x > right(end))
  return [...above, ...below.filter(isOther)]
}

/**
 * Jusqu'au titre suivant : aussi grand que celui de la partie, sauf une étape ou une sous-partie. `size` : celle du
 * texte. Sur une photo, un titre à peine plus grand a la même : il faut alors plus grand que lui.
 */
function until(lines: Line[], title: Line, size: number): Line[] {
  const least = title.isWhole && title.height <= size ? size * 1.2 : title.height * 0.95
  const end = lines.findIndex((line) => {
    const { text } = line
    return (
      isEnd(line) ||
      (line.height > least &&
        !/^([\d½⅓⅔¼¾⅛]|pour )/i.test(text) &&
        !(line.isWhole && /^\p{Ll}/u.test(text)) &&
        !NUMBER.test(text) &&
        !SERVINGS.test(text) &&
        !INGREDIENTS.test(squeeze(text)))
    )
  })
  return end < 0 ? lines : lines.slice(0, end)
}

/** Sans titre "Ingrédients" : une colonne de quantités à côté du texte. */
function readUntitled(lines: Line[]): Reading | undefined {
  const [first] = lines
  const title = lines.findIndex(({ text }) => STEPS.test(squeeze(text)))
  if (first && title > 0 && NAMED.test(first.text))
    return read(lines.slice(1, title), lines.slice(title + 1), first)
  const inline = findInline(lines)
  if (first && inline) {
    const size = findMiddle(lines.map(({ height }) => height))
    const [title = first] = inline.list
    const steps = inline.rest.slice(inline.rest.findIndex((line) => isHeading(line, STEPS)) + 1)
    return read(inline.list, until(stack(steps, title, size), title, size), first)
  }
  const all = lines.filter(
    ({ isWhole, text }) =>
      text.length < 50 &&
      isUnderstood(text) &&
      parseIngredient(text).quantity &&
      // "une crème légère." ou "5. Répartir" viennent des étapes.
      !(isWhole && !/^[\d½⅓⅔¼¾⅛](?! ?[.)] ?\p{Lu})/u.test(text)),
  )
  const bullets = all.filter(({ isBullet }) => isBullet)
  // Sur une photo, une puce peut se perdre : ce qui commence à la même marge en avait une.
  const isBulleted = (line: Line) =>
    bullets.some((bullet) => bullet === line || (line.isWhole && Math.abs(bullet.x - line.x) < line.height))
  const amounts = bullets.length < 3 ? all : all.filter(isBulleted)
  if (!first || amounts.length < 3) return undefined
  const from = Math.min(...amounts.map(({ x }) => x))
  const to = Math.max(...amounts.map(right))
  const isInColumn = (line: Line) =>
    middle(line) > from && middle(line) < to && line.width < (to - from) * 1.5
  // Une photo de la seule liste : son titre n'est pas une étape.
  const size = findMiddle(lines.map(({ height }) => height))
  const [top = first] = amounts
  const others = lines.filter(
    (line) =>
      !isInColumn(line) &&
      !(line.isWhole && line.height > size * 1.2) &&
      // Au-dessus des ingrédients : la présentation de la recette.
      !(line.isWhole && isBefore(line, top) && line.x < to && right(line) > from),
  )
  // Le texte de la recette, sans les colonnes voisines : durées, contact.
  const columns = [...Map.groupBy(others, ({ x }) => Math.round(x / 10)).values()]
  const [widest, ...rest] = columns.sort((a, b) => countLetters(b) - countLetters(a))
  const body = widest && followText(widest, rest)
  const tip = body?.findIndex((line) => TIP.test(line.text) || (line.isWhole && isEnd(line))) ?? -1
  return body && read(lines.filter(isInColumn), tip < 0 ? body : body.slice(0, tip), first)
}

/** "4 œufs • 250 g de farine • 200 g de sucre", sans titre : des lignes qui se suivent, avec plusieurs quantités. */
function findInline(lines: Line[]): { list: Line[]; rest: Line[] } | undefined {
  const isInline = ({ isWhole, text }: Line) =>
    isWhole &&
    !SERVINGS.test(text) &&
    !DURATION.test(text) &&
    text.split(SEPARATOR).filter((part) => parseIngredient(part).quantity).length >= 2
  const from = lines.findIndex(isInline)
  const to = lines.findLastIndex(isInline)
  if (from < 0) return undefined
  // La dernière ligne : "de sucre • sel", "poivre" ou "décor)".
  const [last, next] = lines.slice(to)
  const isLast =
    last &&
    next &&
    next.y - last.y < next.height * 2 &&
    (SEPARATOR.test(next.text) || isUnderstood(next.text) || UNCLOSED.test(last.text))
  const end = to + (isLast ? 2 : 1)
  const list = lines.slice(from, end)
  return readInline(list) && { list, rest: lines.slice(end) }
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
  // Une phrase dans la liste : une étape, donc un mauvais découpage.
  const doubts = products.length - understood + 4 * products.filter((text) => text.length > 100).length
  return {
    ingredients: ingredients.texts,
    steps: steps.texts,
    used,
    score: understood - doubts / 2 + Math.min(steps.texts.length, 3) / 10,
    from,
    to: used.at(-1) ?? from,
  }
}

/** Sous le titre "Conseils", après les étapes. Un texte d'une autre taille n'en fait plus partie. */
function findTips(lines: Line[], to: Line): Line[] {
  const index = lines.findIndex(
    (line) => !line.isWhole && isBefore(to, line) && TIPS.test(squeeze(line.text)),
  )
  const [title, first] = lines.slice(index)
  if (index < 0 || !title || !first) return []
  const under = until(lines.slice(index + 1), title, first.height)
  const end = under.findIndex((line) => !isSameSize(line, first))
  return end < 0 ? under : under.slice(0, end)
}

function readParagraphs(lines: Line[]): string {
  return lines
    .map(({ text, page, y }, index) => {
      const last = lines[index - 1]
      if (!last) return text
      return (last.page !== page || y - last.y > last.height * 1.75 ? '\n' : ' ') + text
    })
    .join('')
}

/** Entre le premier ingrédient et la dernière étape, et ce qui suit de près. */
function findIgnored(lines: Line[], { from, to, used }: Reading): string[] {
  const kept = new Set(used.map(({ order }) => order))
  const inside = lines.filter((line) => isBefore(from, line) && !isBefore(to, line) && !kept.has(line.order))
  const after = lines.filter((line) => isBefore(to, line)).slice(0, from.isWhole ? undefined : 8)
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
  return readInline(lines) ?? readBullets(lines) ?? readAmounts(lines)
}

/** Entre deux ingrédients d'une même ligne, hors parenthèses. */
const SEPARATOR = /(?: ?[•·] ?|(?: ?;|,| -|\.(?= \d)) )(?![^(]*\))/

/** "200 g de farine, 3 œufs (battus), sel et poivre." : plusieurs ingrédients par ligne. */
function readInline(lines: Line[]): Texts | undefined {
  if (!lines[0]?.isWhole) return undefined
  const hasQuantity = (text: string) => !!parseIngredient(text).quantity
  const texts: string[] = []
  const joined = lines
    .reduce((text, line) => {
      // La virgule du bout de la ligne s'est perdue.
      const isNext =
        /\p{L}{3}$/u.test(text) && /^\d/.test(line.text) && hasQuantity(line.text) && !OPEN.test(text)
      return joinWord(isNext ? `${text},` : text, line.text)
    }, '')
    .trim()
  // Une puce perdue : "1 tomate • 1 échalote 1 œuf • ...".
  const isBulleted = joined.split(/[•·]/).length > 3
  const text = isBulleted ? joined.replace(/(\p{L}\)?) (?=[\d½¼¾]+ (?!%))/gu, '$1 • ') : joined
  for (const part of text.split(SEPARATOR)) {
    // "râpé", "végétarien" : la suite du même.
    if (texts.length === 0 || hasQuantity(part) || isUnderstood(part)) texts.push(part)
    else texts[texts.length - 1] += `, ${part}`
  }
  const count = texts.filter(hasQuantity).length
  // Des phrases : les étapes, pas une liste.
  if (texts.some((text) => text.length > 100)) return undefined
  if (count < 3 || count <= lines.filter(({ text }) => hasQuantity(text)).length * 2) return undefined
  return { texts: texts.map((text) => text.replace(/\.$/, '')), used: lines }
}

/** La suite est sur la ligne d'après. */
const OPEN = /(?:[,+(]| (?:ou|et|de|à|soit|environ)| d['’])$/i

/** Une puce commence un ingrédient. Le reste le continue, nomme une partie, ou n'en est pas un : "Cuisson : 20 min". */
function readBullets(lines: Line[]): Texts | undefined {
  const isIngredient = ({ text }: Line) => isUnderstood(text) && !!parseIngredient(text).quantity
  // "Cacao en poudre", sans puce lue ni quantité.
  const isAlone = ({ isWhole, text }: Line) => isWhole && /^\p{Lu}\p{Ll}/u.test(text) && isUnderstood(text)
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
    const isOpen = OPEN.test(previous?.text ?? '') || UNCLOSED.test(previous?.text ?? '')
    const isNew = !isOpen && (/^\d/.test(line.text) ? isIngredient(line) : isAlone(line))
    // La toute première puce, perdue aussi.
    const isFirst = !previous && line.isWhole && /^\d/.test(line.text) && plain.includes(line)
    // "La croûte" entre deux ingrédients : le titre d'une partie.
    const heading = !isOpen && line.isWhole && /^(?:La|Le|Les) \S+( \S+)?$/.test(line.text)
    if (heading && !line.isBullet)
      items.push({ text: line.text.replace(/^L/, 'Pour l'), last: line, isPart: true })
    else if (line.isBullet || added || isFirst || (isNear && isNew))
      items.push({ text: line.text.slice(added?.[0].length ?? 0), last: line })
    else if (previous?.isPart && isNear && isUpper(previous.text) === isUpper(line.text)) {
      previous.text += ` ${line.text}`
      previous.last = line
    } else if (isPart(line.text) && !(line.isWhole && isOpen))
      items.push({ text: line.text, last: line, isPart: true })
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

/** Les parties d'une recette. Certaines peuvent aussi être un ingrédient : "Crème", "Caramel". */
const PARTS: [RegExp, string][] = [
  [/^(?:Pâte|Garniture|Finition|Farce|Marinade|Dorure|Vinaigrette)$/, 'Pour la '],
  [/^(?:Glaçage|Décor|Dressage|Nappage|Crumble|Streusel)$/, 'Pour le '],
  [/^(?:Crème|Sauce|Ganache|Meringue|Chantilly|Mousse)$/, 'Pour la '],
  [/^(?:Biscuit|Caramel|Sirop|Bouillon|Coulis)$/, 'Pour le '],
  [/^(?:La|Le|Les) \p{L}+$/u, 'Pour '],
  [/^En option$/, ''],
]
const findPart = (text: string) => PARTS.find(([name]) => name.test(text))
/** Ce qui ne peut pas être un ingrédient. */
const isSurePart = (text: string) =>
  [...PARTS.slice(0, 2), ...PARTS.slice(-1)].some(([name]) => name.test(text))

function readAmounts(lines: Line[]): Texts {
  const useful = joinEnds(
    keepReadable(
      lines.filter(
        ({ text }) =>
          !INGREDIENTS.test(squeeze(text)) &&
          !AD.test(normalize(text)) &&
          !BUTTON.test(normalize(text)) &&
          // Le temps, en haut de la colonne.
          text.replace(DURATION, '') &&
          // Le choix des portions : "1x 2x 3x", "4 personnes".
          !/^\d+x$/.test(text) &&
          !(SERVINGS.test(text) && text.length < 25) &&
          // "POUR 4", puis "PERSONNES".
          !/^(?:pour \d+|personnes)$/i.test(text),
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
  // "La pâte", "La crème" : plusieurs, sans quantité, sont des titres de parties.
  const parts = names.filter(({ isWhole, text }) => isWhole && findPart(text)).map(({ text }) => text)
  const hasParts = parts.length > 1 || parts.some(isSurePart)
  const texts = (best?.lines ?? [])
    .sort((a, b) => (a.isWhole ? compare(a, b) : a.order - b.order))
    // Plus grand que les ingrédients, et sans quantité : "Biscuit" est le titre d'une partie.
    .map((line) => {
      const { text, height } = line
      const part = hasParts && line.isWhole && findPart(text)
      if (part) return `${part[1]}${part[1] ? text.charAt(0).toLowerCase() + text.slice(1) : text} :`
      // "ÉPAISSISSEMENT", dans une liste en minuscules.
      const isHeading = line.isWhole && isUpper(text) && /^\p{L}{6,}$/u.test(text) && !isUnderstood(text)
      if (isHeading && !names.every((name) => isUpper(name.text)))
        return `Pour ${/^[AEÉÈIOUH]/.test(text) ? "l'" : 'la partie '}${text.toLowerCase()} :`
      return height > size * 1.05 && !isPart(text) && !parseIngredient(text).quantity ? `${text} :` : text
    })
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
        (Math.abs(middle(other) - middle(line)) < line.height * 0.5 ||
          (!!line.isWhole && Math.abs(other.x - line.x) < line.height)) &&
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
  // "Crème liquide : 2 cuil. à soupe" a déjà la sienne.
  const hasAmount = ({ isWhole, text }: Line) => isWhole && !!parseIngredient(text).quantity
  const free = new Set(names.filter((name) => !isPart(name.text) && !hasAmount(name)))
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
  return {
    lines: [...pairs, ...names.filter((name) => isPart(name.text) || hasAmount(name) || free.has(name))],
    score,
  }
}

function measure(amount: Line, name: Line, direction: Direction): number {
  if (direction === 'RIGHT' || direction === 'LEFT') {
    const across = direction === 'RIGHT' ? name.x - right(amount) : amount.x - right(name)
    // Sur une photo, le cadre d'un mot déborde un peu sur son voisin.
    const least = name.isWhole ? -name.height * 1.5 : 0
    return isSameRow(amount, name) && across > least ? Math.max(0, across) : Number.POSITIVE_INFINITY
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
  // "1 poignée", seul entre "10 cl de lait" et "de noix".
  const isSplit = (from: Line, to: Line) =>
    amounts.some((amount) => isBefore(from, amount) && isBefore(amount, to) && isOver(amount, to))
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
    // "Sucre : 2 cuil. à soupe", puis "œuf" : la quantité finit la ligne.
    const isDone =
      !!start &&
      isUnderstood(line.text) &&
      !/ (?:de|à|ou|et)$/.test(start.text) &&
      !/^(?:k?g|[cdm]?l|c\.|cuil\p{L}*|pincées?|gousses?|sachets?|tranches?|feuilles?)(?!\p{L})/iu.test(
        line.text,
      ) &&
      (/^\P{N}+ : ?[\d½¼¾]+.*\p{L}$/u.test(start.text) ||
        // "125 g de crème", puis "Sel et poivre".
        (line.isWhole &&
          /^\p{Lu}\p{Ll}/u.test(line.text) &&
          !UNFINISHED.test(start.text) &&
          !UNCLOSED.test(start.text)) ||
        // "Œufs : 3", puis "Levure : 8 g". Mais "Farine : 250", puis "g".
        (line.isWhole && /: ?[\d½¼¾]+$/.test(start.text)) ||
        // "Huile d'olive", puis "sel" : rien ne reste à finir.
        (line.isWhole &&
          isUnderstood(start.text) &&
          !parseIngredient(start.text).quantity &&
          !UNFINISHED.test(start.text) &&
          !UNCLOSED.test(start.text)))
    const isWrap =
      !!start &&
      !isDone &&
      gap < line.height * 2.2 &&
      (UNFINISHED.test(start.text) ||
        // "1 c. à soupe d'huile", puis "de sésame".
        (line.isWhole && /^(?:(?:de|du|des|en) |d')/.test(line.text) && !isSplit(start.last, line)) ||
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
  const column = lines.filter(({ x }) => Math.abs(x - line.x) < line.height)
  // Trop peu de lignes pour savoir où la colonne finit.
  if (line.isWhole && column.length < 4) return false
  const edge = Math.max(...column.map(right))
  const [word = ''] = next.text.split(' ')
  const more = (next.width * (word.length + 1)) / next.text.length
  // Un texte centré n'a pas de marge : sa ligne la plus longue la remplace.
  if (line.isWhole && Math.abs(next.x - line.x) > line.height)
    return line.width + more > Math.max(...column.map(({ width }) => width))
  return right(line) + more > edge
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
  const isCircled = areNumbers(all.map(({ text }) => text))
  const lines = isCircled
    ? all.map((line) => ({ ...line, text: line.text.replace(CIRCLED, `${readNumber(line.text)}. `) }))
    : all
  const sizes = [...Map.groupBy(lines, ({ height }) => Math.round(height * 2) / 2)]
  const [[size = 0] = []] = sizes.sort(([, a], [, b]) => countLetters(b) - countLetters(a))
  const isBody = ({ height, text, isWhole }: Line) =>
    Math.abs(height - size) < 0.6 &&
    !NUMBER.test(text) &&
    !AD.test(normalize(text)) &&
    // "POUR 4 PERSONNES", au-dessus des étapes.
    !(isWhole && /^pour .{0,20}[^.]$/i.test(text) && SERVINGS.test(text))
  const body = lines.filter(isBody)
  const pitch = findPitch(body)
  // Par page : une colonne peut continuer de l'autre côté de la page suivante.
  const edges = new Map(
    [...Map.groupBy(body, ({ page }) => page)].map(([page, lines]) => {
      const left = findMiddle(lines.map(({ x }) => x))
      const center = findMiddle(lines.map(middle))
      const spread = (from: number, place: (line: Line) => number) =>
        findMiddle(lines.map((line) => Math.abs(place(line) - from)))
      // Un texte centré n'a pas de marge.
      if (lines[0]?.isWhole && spread(left, ({ x }) => x) > size + spread(center, middle))
        return [page, undefined]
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
      // "Les mélanger dans une passoire avec le", puis "sucre" : une phrase.
      !(line.isWhole && (UNFINISHED.test(line.text) || /^\p{Ll}/u.test(next?.text ?? ''))) &&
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
      previous.text = line.isWhole
        ? joinWord(previous.text, line.text)
        : previous.text + (/\p{L}-$/u.test(previous.text) ? '' : ' ') + line.text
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

/** "écha-" puis "lotes" est un mot coupé, "versez-" puis "les" en sont deux. */
function joinWord(text: string, next: string): string {
  const [, start] = /(\p{L}+)-$/u.exec(text) ?? []
  // Le point s'est perdu : "du même diamètre", puis "Placez celui-ci".
  if (/\p{Ll}$/u.test(text) && /^\p{Lu}\p{Ll}+ez /u.test(next)) return `${text}. ${next}`
  if (!start) return `${text} ${next}`
  const [end = ''] = /^\p{L}+/u.exec(next) ?? []
  const isApart = PRONOUN.test(end) || (start.length > 2 && WORDS.has(normalize(end)))
  return (isApart ? text : text.slice(0, -1)) + next
}

const PRONOUN = /^(?:les?|la|l|en|y|vous|leur|lui)$/i
const WORDS = new Set(
  recipes.flatMap(({ steps }) => steps.flatMap(({ text }) => normalize(text).match(/\p{L}+/gu) ?? [])),
)

function readNumber(text: string): number | undefined {
  const [, circled, digits] = CIRCLED.exec(text) ?? []
  return circled ? circled.charCodeAt(0) - 0x245f : digits ? Number(digits) || 1 : undefined
}

/** Des étapes se suivent : 2, 3, 5. "2 Oranges" puis "4 Citrons" sont une garniture. "1. Peler" compte aussi. */
function areNumbers(texts: string[]): boolean {
  const numbers = texts.flatMap(
    (text) => readNumber(text) ?? (Number(/^(\d{1,2})\. ?\p{Lu}/u.exec(text)?.[1]) || []),
  )
  return (
    numbers.every((number, index) => index === 0 || number > (numbers[index - 1] ?? 0)) &&
    (numbers.some((number) => numbers.includes(number + 1)) || texts.some((text) => /^[①-⑳]/.test(text)))
  )
}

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
    const plain = squeeze(line.text)
    // Sur une photo, la colonne d'à côté passe entre deux lignes du titre.
    const last =
      (line.isWhole && line.height > 11 && titles.findLast(({ height }) => height > 11)) || titles.at(-1)
    const isUnder = isBefore(from, line)
    if (!/\p{L}{3}/u.test(line.text) || INGREDIENTS.test(plain) || STEPS.test(plain)) {
      if (isUnder) break
      continue
    }
    // "Mini toasts", "au lard", "ET ROQUEFORT" : une police par ligne.
    const isLinked = line.height > 11 && /^(?:et|aux?|à) /i.test(line.text)
    // "Risotto aux légumes", puis "verts" : un mot court se mesure mal.
    const isRest =
      line.isWhole &&
      (UNFINISHED.test(last?.text ?? '') ||
        (/^\p{Ll}/u.test(line.text) && (line.measured ?? 0) > line.height * 1.2) ||
        isLinked)
    const isWrap =
      last?.page === line.page &&
      (isSameSize(last, line) || isRest) &&
      !(line.isWhole && (SERVINGS.test(line.text) || DURATION.test(line.text))) &&
      // Le nom de la collection, au-dessus d'un titre en majuscules.
      (!line.isWhole || isLinked || isUpper(last.text) === isUpper(line.text)) &&
      line.y - last.y < Math.max(line.height, isRest ? last.height * 0.9 : 0) * 2 &&
      (Math.abs(last.x - line.x) < line.height || Math.abs(middle(last) - middle(line)) < 200)
    // Sans titre "Ingrédients", la lecture commence au titre de la recette, qui peut avoir une suite.
    if (isUnder && !(isWrap && (isRest || line.height > 11))) break
    if (last && isWrap)
      titles[titles.indexOf(last)] = {
        ...line,
        height: last.height,
        measured: Math.max(last.measured ?? 0, line.measured ?? 0),
        // Une virgule, lue comme un point.
        text: `${line.isWhole ? last.text.replace(/\.$/, ',') : last.text} ${isLinked && !isUpper(last.text) ? line.text.toLowerCase() : line.text}`,
      }
    else titles.push(line)
  }
  const findWords = (text: string) => new Set(normalize(text).match(/\p{L}{3,}/gu))
  const words = findWords(name)
  const share = ({ text }: Line) => {
    const found = findWords(text)
    const shared = (2 * [...found].filter((word) => words.has(word)).length) / (found.size + words.size)
    return shared > 0.4 ? shared : 0
  }
  // Sur une photo, un logo ou un nom de collection peut être aussi grand que le titre.
  const countWhole = ({ isWhole, text }: Line) => (isWhole ? text.length + (isUpper(text) ? 100 : 0) : 0)
  const best =
    titles
      .filter(({ height, text }) => height >= 11 || NAMED.test(text))
      .toSorted((a, b) => share(b) - share(a) || b.height - a.height || countWhole(b) - countWhole(a))[0] ??
    // Un titre à peine plus grand que le texte, sur une photo.
    titles
      .filter(
        ({ isWhole, text }) => isWhole && !SERVINGS.test(text) && !DURATION.test(text) && !/[.,]$/.test(text),
      )
      .toSorted((a, b) => (b.measured ?? 0) - (a.measured ?? 0))[0]
  const isNamed = words.size > 1 && !(best && share(best))
  // "Harengs farcis > Haerings" : le nom d'origine.
  const title = isNamed ? name : (best?.text ?? '').replace(/(.{8}) ?> .*/, '$1')
  return {
    title: title === title.toUpperCase() ? title.charAt(0) + title.slice(1).toLowerCase() : title,
    subtitle: (best && titles[titles.indexOf(best) + 1]?.text) ?? '',
  }
}

function readFacts(
  lines: Line[],
  { from, to }: Reading,
): Pick<Layout, 'servings' | 'minutes' | 'cooking' | 'pause' | 'calories'> {
  const near = lines.filter((line) => !isBefore(to, line)).flatMap(splitFacts)
  // À partir du titre "Ingrédients", puis en remontant : une page propose souvent d'autres recettes.
  const rows = [...Map.groupBy(near, (line) => near.find((other) => isSameRow(other, line))).values()]
  const start = rows.findIndex((row) => row.includes(from))
  const texts = [...rows.slice(start), ...rows.slice(0, start).reverse()].map((row) =>
    row.map(({ text }) => text).join(' '),
  )
  const find = (pattern: RegExp) =>
    texts.flatMap((text) => Number(pattern.exec(text)?.[1]) || []).find(Boolean)
  const minutes = (label: string) => readMinutes(findValue(near, label, DURATION))
  const round = (minutes: number) => Math.ceil(minutes / 5) * 5 || undefined
  const preparation = minutes('(?:tempsde)?prep(?:aration|\\.)')
  // "Dont cuisson", "dont repos" : sur nos fiches.
  const cooking = minutes('(?:tempsde|dont)?cuisson')
  const pause = minutes('(?:tempsde|dont)?(?:repos|attente)')
  // Une cuisson illisible : mieux vaut aucune durée qu'une durée trop courte.
  const isUnsure = near.some(
    ({ isFact, text }) => isFact && /^(?:cuisson|repos)/i.test(text) && !DURATION.test(text),
  )
  const total = round(
    minutes('(?:tempstotal|dureetotale|duree|total)') ||
      (preparation && !isUnsure ? preparation + cooking + pause : 0),
  )
  // "Ingrédients pour 12 mini cakes"
  const yields = /^ingr.*?(?: pour |[•·] ?)(\d+) ?(?:\p{L}|$)/iu.exec(from.text)?.[1]
  // "Pour 1 mug" à côté des durées, ou "POUR 4" au-dessus de "PERSONNES".
  const facts = near.find(({ isFact, text }) => (isFact ? /^pour\P{L}/iu : /^pour \d+$/i).test(text))?.text
  // "Pour 10 gâteaux", seul sur sa ligne. Pas "Pour 30 min" ni "Pour 50 cl".
  const pieces = near.find(
    ({ isWhole, text }) =>
      isWhole && /^pour \d+ (?:à \d+ )?\p{L}{4,}/iu.test(text) && text.length < 25 && !DURATION.test(text),
  )?.text
  return {
    servings:
      find(SERVINGS) ??
      (Number(yields) || undefined) ??
      (Number(/\d+/.exec(facts ?? pieces ?? '')?.[0]) || undefined) ??
      (Number(findValue(near, '(?:portion|personne|part)s?', /\d+/)) || undefined),
    calories: find(/(\d+) ?kcal/i),
    minutes: total,
    // Plus longs que le tout : mal lus.
    ...(!total || cooking + pause <= total ? { cooking: round(cooking), pause: round(pause) } : {}),
  }
}

/** "Pour 4 personnes - Préparation : 20 min - Cuisson : 10 min", sur une seule ligne d'une photo. */
function splitFacts(line: Line): Line[] {
  const parts = line.text.split(
    /[ .•·-]+(?=(?:pour|pr[ée]p(?:aration|\.)|cuisson|repos|attente|temps total|difficult[ée]|niveau|co[uû]t) ?[:•·])/iu,
  )
  const count = parts.filter((part) => DURATION.test(part)).length
  if (!line.isWhole || count < (parts.length > 2 ? 1 : 2)) return [line]
  return parts.map((text) => ({ ...line, text, isFact: true }))
}

const DURATION = /\d+ ?h(?:eures?)?(?: ?\d+)?(?: ?(?:min|mn))?|\d+ ?(?:min|mn)/i

/** Sur la même ligne que son nom, à côté, ou juste dessous : "Cuisson : 35 min", "15 min de cuisson". */
function findValue(lines: Line[], label: string, value: RegExp): string {
  const isLabel = new RegExp(`^(?:${label}|de${label})$`)
  for (const line of lines) {
    const [found = ''] = value.exec(line.text) ?? []
    // "1 h 20 + 1 h de repos = 2 h 20", sur nos fiches : le repos n'est pas du temps de recette.
    if (!isLabel.test(squeeze(line.text.replace(found, '').replace(/[+•·].*|~| environ$/, '')))) continue
    if (found) return found
    const [closest] = lines
      .filter((other) => other.page === line.page && value.test(other.text) && other.text.length < 25)
      // "2 à 3 heures minimum." finit une étape, sous le titre "Préparation".
      .filter((other) => !(other.isWhole && /\p{L}{4}\.$/u.test(other.text)))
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

function readMinutes(text: string): number {
  const [, hours = 0] = /(\d+) ?h/i.exec(text) ?? []
  const [, minutes = 0] = /(?:h(?:eures?)? ?|^)(\d+)(?! ?h|\d)/i.exec(text) ?? []
  return Number(hours) * 60 + Number(minutes)
}
