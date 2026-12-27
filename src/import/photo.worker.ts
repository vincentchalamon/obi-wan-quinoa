import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import characters from './models/characters.txt?raw'
import detection from './models/detection.onnx?url'
import recognition from './models/recognition.onnx?url'
import type { Page, ReadLine } from './scan'
import { decode, findTextLines, isSideways, type Pixels, straighten, type TextLine } from './textLines'

/* Lit une photo, dans un fil à part : "Annuler" doit répondre pendant les quelques secondes que cela prend. */

env.wasm.wasmPaths = { wasm }
env.wasm.numThreads = 1

/** Dans l'ordre des sorties du modèle : aucun, les caractères, l'espace. */
const CHARACTERS = ['', ...characters.split('\n'), ' ']
/** Assez pour trouver les lignes, et assez pour les lire. */
const SMALL = 1280
const LARGE = 2000
/** L'image gardée pour la relecture. */
const KEPT = 1200

/** Moyenne et écart des couleurs, dans l'ordre bleu, vert, rouge attendu par les modèles. */
type Scale = { mean: number[]; deviation: number[] }
const DETECTION: Scale = { mean: [0.406, 0.456, 0.485], deviation: [0.225, 0.224, 0.229] }
const RECOGNITION: Scale = { mean: [0.5, 0.5, 0.5], deviation: [0.5, 0.5, 0.5] }

const sessions = Promise.all([InferenceSession.create(detection), InferenceSession.create(recognition)])

async function run(session: InferenceSession, { width, height, data }: Pixels, scale: Scale) {
  const size = width * height
  const values = new Float32Array(3 * size)
  for (let channel = 0; channel < 3; channel++) {
    const mean = scale.mean[channel] ?? 0
    const deviation = scale.deviation[channel] ?? 1
    for (let point = 0; point < size; point++)
      values[channel * size + point] = ((data[point * 4 + 2 - channel] ?? 0) / 255 - mean) / deviation
  }
  const [input = ''] = session.inputNames
  const [output = ''] = session.outputNames
  const results = await session.run({ [input]: new Tensor('float32', values, [1, 3, height, width]) })
  return results[output]?.data as Float32Array
}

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
  const [detector] = await sessions
  // Le modèle divise l'image par 32.
  const drawing = draw(image, turn, SMALL, 32)
  const pixels = getPixels(drawing)
  const map = await run(detector, pixels, DETECTION)
  return { turn, width: drawing.width, lines: findTextLines(map, pixels.width, pixels.height) }
}

async function readPage(blob: Blob): Promise<Page> {
  const [, reader] = await sessions
  const image = await createImageBitmap(blob)
  const read = async (page: Pixels, width: number, line: TextLine): Promise<ReadLine> => {
    const { left, right, height, start, slope, bend } = line
    const row = straighten(page, line, page.width / width)
    return {
      ...decode(await run(reader, row, RECOGNITION), CHARACTERS),
      left: left / width,
      right: right / width,
      height: height / width,
      start: start / width,
      end: (start + slope + bend) / width,
    }
  }

  let found = await detect(image, 0)
  if (isSideways(found.lines)) found = await detect(image, 1)
  let page = getPixels(draw(image, found.turn, LARGE))
  const measure = async ({ lines, width }: typeof found, page: Pixels) => {
    const longest = lines.toSorted((a, b) => b.right - b.left - (a.right - a.left)).slice(0, 3)
    let total = 0
    for (const line of longest) total += (await read(page, width, line)).score / longest.length
    return total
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

  const lines: ReadLine[] = []
  for (const line of found.lines) lines.push(await read(page, found.width, line))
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
