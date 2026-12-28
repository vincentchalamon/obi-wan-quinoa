import { load, run } from './model'
import detection from './models/detection.onnx?url'
import type { Page, ReadLine } from './scan'
import { findTextLines, isSideways, type Pixels, straighten, type TextLine } from './textLines'

/* Lit une photo, dans un fil à part : "Annuler" doit répondre pendant les quelques secondes que cela prend. */

/** Assez pour trouver les lignes, et assez pour les lire. */
const SMALL = 1280
const LARGE = 2000
/** L'image gardée pour la relecture. */
const KEPT = 1200

const SCALE = { mean: [0.406, 0.456, 0.485], deviation: [0.225, 0.224, 0.229] }

const detector = load(detection)

type Reading = { text: string; score: number }

/** Lire les lignes est le plus long : autant de lecteurs que de coeurs rapides. */
const readers = Array.from(
  { length: 4 },
  () => new Worker(new URL('./line.worker.ts', import.meta.url), { type: 'module' }),
)

const ask = (reader: Worker, row: Pixels) =>
  new Promise<Reading>((resolve, reject) => {
    reader.onmessage = ({ data }: MessageEvent<Reading | { error: string }>) =>
      'error' in data ? reject(new Error(data.error)) : resolve(data)
    reader.onerror = reject
    reader.postMessage(row, [row.data.buffer])
  })

/** Une ligne sur vingt : la relire plus large en corrige la plupart. */
const DOUBTFUL = 0.93

/** Chaque lecteur prend la ligne suivante dès qu'il a fini. Les plus longues d'abord : aucune n'attend à la fin. */
async function readLines(page: Pixels, width: number, lines: TextLine[]): Promise<ReadLine[]> {
  const read: ReadLine[] = []
  const queue = [...lines.entries()].sort(([, a], [, b]) => getLength(b) - getLength(a))
  await Promise.all(
    readers.map(async (reader) => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [index, line] = next
        const { left, right, height, start, slope, bend } = line
        const scale = page.width / width
        let reading = await ask(reader, straighten(page, line, scale))
        // Des lettres trop serrées se perdent : "2 cuil." au bout de pointillés.
        if (reading.score < DOUBTFUL) {
          const wider = await ask(reader, straighten(page, line, scale, 1.3))
          if (wider.score > reading.score) reading = wider
        }
        read[index] = {
          ...reading,
          left: left / width,
          right: right / width,
          height: height / width,
          start: start / width,
          end: (start + slope + bend) / width,
        }
      }
    }),
  )
  return read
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
  const measure = async ({ lines, width }: typeof found, page: Pixels) => {
    const longest = lines.toSorted((a, b) => b.right - b.left - (a.right - a.left)).slice(0, 3)
    const read = await readLines(page, width, longest)
    return read.reduce((sum, { score }) => sum + score, 0) / read.length
  }
  // À l'envers, les lignes sont trouvées mais ne se lisent pas.
  const score = await measure(found, page)
  if (score < 0.8) {
    const flipped = await detect(image, found.turn + 2)
    const other = getPixels(draw(image, flipped.turn, LARGE))
    if ((await measure(flipped, other)) > score) {
      found = flipped
      page = other
    }
  }

  const lines = await readLines(page, found.width, found.lines)
  const { canvas: kept } = draw(image, found.turn, KEPT)
  return {
    lines,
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
