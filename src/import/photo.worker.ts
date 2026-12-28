import { isSure, openDictionary } from './dictionary'
import { addMissing, findMiddle, findMissing, type ReadLine } from './dots'
import type { Reader } from './line.worker'
import { load, run } from './model'
import detection from './models/detection.onnx?url'
import words from './models/words.bin?url'
import type { Page } from './scan'
import { findTextLines, isSideways, type Pixels, straighten, type TextLine } from './textLines'

/* Lit une photo, dans un fil à part : "Annuler" doit répondre pendant les quelques secondes que cela prend. */

/** Assez pour trouver les lignes, et assez pour les lire. */
const SMALL = 1280
const LARGE = 2000
/** L'image gardée pour la relecture. */
const KEPT = 1200

const SCALE = { mean: [0.406, 0.456, 0.485], deviation: [0.225, 0.224, 0.229] }

const detector = load(detection)
const dictionary = fetch(words)
  .then((response) => response.arrayBuffer())
  .then((bits) => openDictionary(new Uint8Array(bits)))

type Reading = { text: string; score: number }

/**
 * Lire les lignes est le plus long. Mesuré sur un téléphone à quatre coeurs rapides : un quatrième lecteur ne gagne rien.
 * Ils se chargent pendant la recherche des lignes, une fois son modèle prêt : tous ensemble, ils se ralentissent.
 */
const workers = detector.then(() =>
  Array.from(
    { length: 3 },
    () => new Worker(new URL('./line.worker.ts', import.meta.url), { type: 'module' }),
  ),
)

const ask = (worker: Worker, row: Pixels, reader: Reader = 'careful') =>
  new Promise<Reading>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Reading | { error: string }>) =>
      'error' in data ? reject(new Error(data.error)) : resolve(data)
    worker.onerror = reject
    worker.postMessage({ row, reader }, [row.data.buffer])
  })

/** Relire plus large ces lignes en corrige la plupart. */
const DOUBTFUL = 0.93
/** En dessous, la page est à l'envers, ou floue. Mesuré : 0,85 et plus à l'endroit, 0,80 au plus à l'envers. */
const LEGIBLE = 0.82

/**
 * Chaque lecteur prend la ligne suivante dès qu'il a fini. Les plus longues d'abord : aucune n'attend à la fin.
 * `score` : la confiance dans les cinq premières, sans qu'un dessin compte. Sous `least`, on s'arrête là.
 */
async function readLines(page: Pixels, width: number, lines: TextLine[], least = 0) {
  const read: ReadLine[] = []
  const queue = [...lines.entries()].sort(([, a], [, b]) => getLength(b) - getLength(a))
  const first = queue.slice(0, 5).map(([index]) => index)
  const getScore = () => findMiddle(first.map((index) => read[index]?.score ?? 1))
  const isWord = await dictionary
  await Promise.all(
    (await workers).map(async (worker) => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [index, line] = next
        const { left, right, height, start, slope, bend } = line
        const cut = (stretch?: number) => straighten(page, line, page.width / width, stretch)
        let reading = await ask(worker, cut(), 'quick')
        if (!isSure(reading, isWord)) {
          reading = await ask(worker, cut())
          // Des lettres trop serrées se perdent : "2 cuil." au bout de pointillés, ou "1/2" lu "1½".
          for (const stretch of [1.3, 1.45]) {
            const isHalf = reading.text.includes('1½')
            if (!isHalf && (stretch > 1.3 || reading.score > DOUBTFUL)) break
            const wider = await ask(worker, cut(stretch))
            if (isHalf ? !wider.text.includes('1½') : wider.score > reading.score) reading = wider
          }
        }
        read[index] = {
          ...reading,
          left: left / width,
          right: right / width,
          height: height / width,
          start: start / width,
          end: (start + slope + bend) / width,
        }
        if (getScore() < least) queue.length = 0
      }
    }),
  )
  return { lines: read, score: getScore() }
}

const getLength = ({ left, right, height }: TextLine) => (right - left) / height

/** `turn` : en quarts de tour. `side` : le plus grand côté. `multiple` : complétée en blanc, à droite et en bas. */
function draw(image: ImageBitmap, turn: number, side: number, multiple = 1) {
  const scale = Math.min(1, side / Math.max(image.width, image.height))
  const [across, down] = turn % 2 ? [image.height, image.width] : [image.width, image.height]
  const width = Math.round(across * scale)
  const height = Math.round(down * scale)
  const fill = (length: number) => Math.ceil(length / multiple) * multiple
  const canvas = new OffscreenCanvas(fill(width), fill(height))
  const context = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D
  context.fillStyle = 'white'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.imageSmoothingQuality = 'high'
  context.translate(width / 2, height / 2)
  context.rotate((turn * Math.PI) / 2)
  context.scale(scale, scale)
  context.drawImage(image, -image.width / 2, -image.height / 2)
  return { canvas, context, width }
}

const getPixels = ({ canvas, context }: ReturnType<typeof draw>): Pixels =>
  context.getImageData(0, 0, canvas.width, canvas.height)

async function detect(image: ImageBitmap, turn: number) {
  // Le modèle divise l'image par 32.
  const drawing = draw(image, turn, SMALL, 32)
  const pixels = getPixels(drawing)
  const map = await run(await detector, pixels, SCALE)
  return { turn, width: drawing.width, lines: findTextLines(map, pixels.width, pixels.height) }
}

async function readPage(blob: Blob): Promise<Page> {
  const image = await createImageBitmap(blob)

  let found = await detect(image, 0)
  if (isSideways(found.lines)) found = await detect(image, 1)
  let page = getPixels(draw(image, found.turn, LARGE))
  let read = await readLines(page, found.width, found.lines, LEGIBLE)
  if (found.lines.length > 0 && read.score < LEGIBLE) {
    // À l'envers, les lignes sont trouvées mais ne se lisent pas.
    const flipped = await detect(image, found.turn + 2)
    const other = getPixels(draw(image, flipped.turn, LARGE))
    const again = await readLines(other, flipped.width, flipped.lines, read.score)
    if (again.score > read.score) {
      found = flipped
      page = other
      read = again
    } else read = await readLines(page, found.width, found.lines)
  }

  const { lines } = read
  const missing = findMissing(lines).map(({ left, right, height, start, end }) => ({
    left: left * found.width,
    right: right * found.width,
    height: height * found.width,
    start: start * found.width,
    slope: (end - start) * found.width,
    bend: 0,
  }))
  const { lines: amounts } = await readLines(page, found.width, missing)
  const { canvas: kept } = draw(image, found.turn, KEPT)
  return {
    lines: addMissing(lines, amounts),
    ratio: kept.height / kept.width,
    image: await kept.convertToBlob({ type: 'image/jpeg', quality: 0.7 }),
  }
}

export type Answer = { pages: Page[] } | { error: string }

addEventListener('message', async ({ data }: MessageEvent<Blob[]>) => {
  let answer: Answer
  try {
    const pages: Page[] = []
    for (const blob of data) pages.push(await readPage(blob))
    answer = { pages }
  } catch (error) {
    answer = { error: String(error) }
  }
  postMessage(answer)
})
