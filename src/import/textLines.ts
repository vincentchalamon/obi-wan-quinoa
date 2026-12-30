/* Où sont les lignes d'une image, et ce que les modèles en disent. Uniquement des calculs, sans image ni modèle. */

/** Une image, ou un morceau : rouge, vert, bleu, opacité. */
export type Pixels = { width: number; height: number; data: Uint8ClampedArray }

/**
 * Une ligne de texte. Son milieu suit une courbe, `start + slope * t + bend * t²`, où `t` va de 0 à gauche à 1 à
 * droite : une page est penchée, et se courbe près de la reliure.
 */
export type TextLine = {
  left: number
  right: number
  height: number
  start: number
  slope: number
  bend: number
}

/** Réglages publiés avec le modèle. */
const TEXT = 0.2
const SURE = 0.4
/** Le modèle ne marque que le coeur des lettres. Ce qu'il faut ajouter à sa hauteur, moitié en haut, moitié en bas. */
const GROWTH = 1.4
const MIN_PIXELS = 12

/** `map` : pour chaque point, la probabilité d'être sur du texte. */
export function findTextLines(map: Float32Array, width: number, height: number): TextLine[] {
  const seen = new Uint8Array(map.length)
  const lines: TextLine[] = []
  for (let seed = 0; seed < width * height; seed++) {
    if (seen[seed] || (map[seed] ?? 0) < TEXT) continue
    const points = [seed]
    seen[seed] = 1
    let total = 0
    // La liste grandit pendant le parcours : de proche en proche, toute la tache.
    for (const point of points) {
      total += map[point] ?? 0
      const x = point % width
      const around = [x > 0 ? point - 1 : -1, x < width - 1 ? point + 1 : -1, point - width, point + width]
      for (const next of around) {
        if (next < 0 || next >= map.length || seen[next] || (map[next] ?? 0) < TEXT) continue
        seen[next] = 1
        points.push(next)
      }
    }
    if (points.length >= MIN_PIXELS && total / points.length >= SURE) lines.push(follow(points, width))
  }
  return lines
}

function follow(points: number[], width: number): TextLine {
  let first = Number.POSITIVE_INFINITY
  let last = 0
  for (const point of points) {
    first = Math.min(first, point % width)
    last = Math.max(last, (point % width) + 1)
  }
  const length = last - first
  const core = points.length / length
  // Une ligne courte n'a pas de courbe fiable.
  const degree = length > core * 20 ? 2 : length > core * 4 ? 1 : 0
  const [start = 0, slope = 0, bend = 0] = fitCurve(
    points.map((point) => [((point % width) + 0.5 - first) / length, Math.floor(point / width) + 0.5]),
    degree,
  )
  const margin = (core * GROWTH) / 2
  return { left: first - margin, right: last + margin, height: core + 2 * margin, start, slope, bend }
}

/** Moindres carrés, par élimination. */
function fitCurve(points: [number, number][], degree: number): number[] {
  const size = degree + 1
  const powers = Array.from({ length: 2 * size - 1 }, () => 0)
  const sums = Array.from({ length: size }, () => 0)
  for (const [t, y] of points) {
    for (let power = 0, value = 1; power < powers.length; power++, value *= t) {
      powers[power] = (powers[power] ?? 0) + value
      if (power < size) sums[power] = (sums[power] ?? 0) + value * y
    }
  }
  const rows = sums.map((sum, row) => [...powers.slice(row, row + size), sum])
  for (const [pivot, base] of rows.entries()) {
    for (const [index, row] of rows.entries()) {
      if (index === pivot) continue
      const factor = (row[pivot] ?? 0) / (base[pivot] || 1)
      for (let column = 0; column <= size; column++)
        row[column] = (row[column] ?? 0) - factor * (base[column] ?? 0)
    }
  }
  return rows.map((row, index) => (row[size] ?? 0) / (row[index] || 1))
}

/** Page photographiée couchée : ses lignes sont plus hautes que larges. */
export function isSideways(lines: TextLine[]): boolean {
  const cores = lines
    .map((line) => ({
      width: line.right - line.left - 2 * getMargin(line),
      height: line.height / (1 + GROWTH),
    }))
    .filter(({ width, height }) => Math.max(width, height) > 40)
  return cores.filter(({ width, height }) => height > width * 1.5).length > cores.length / 2
}

/** Ce qui a été ajouté de chaque côté du coeur des lettres. */
const getMargin = ({ height }: TextLine) => (height * GROWTH) / (1 + GROWTH) / 2

/** Hauteur attendue par le modèle de lecture. */
const ROW = 48

/** La ligne, redressée. `scale` : de l'image où elle a été trouvée à `page`, plus grande. `stretch` : élargie. */
export function straighten(page: Pixels, line: TextLine, scale: number, stretch = 1): Pixels {
  const height = line.height * scale
  const left = line.left * scale
  const length = (line.right - line.left) * scale
  const width = Math.max(16, Math.round((stretch * length * ROW) / height))
  const step = length / width
  const margin = getMargin(line)
  const core = line.right - line.left - 2 * margin
  const data = new Uint8ClampedArray(width * ROW * 4)
  // Plusieurs points de la page pour un point de la ligne : leur moyenne.
  const samples = Math.max(1, Math.round(step))
  for (let column = 0; column < width; column++) {
    const t = Math.min(1, Math.max(0, (((column + 0.5) * step) / scale - margin) / core))
    const center = (line.start + line.slope * t + line.bend * t * t) * scale
    const lean = (line.slope + 2 * line.bend * t) / core
    for (let row = 0; row < ROW; row++) {
      const target = (row * width + column) * 4
      for (let channel = 0; channel < 3; channel++) {
        let sum = 0
        for (let sample = 0; sample < samples * samples; sample++) {
          const down = ((row + (Math.floor(sample / samples) + 0.5) / samples) / ROW - 0.5) * height
          const across = left + (column + ((sample % samples) + 0.5) / samples) * step
          sum += readPoint(page, across - down * lean, center + down, channel)
        }
        data[target + channel] = sum / (samples * samples)
      }
      data[target + 3] = 255
    }
  }
  return { width, height: ROW, data }
}

/** Entre quatre points. */
function readPoint({ width, height, data }: Pixels, x: number, y: number, channel: number): number {
  const column = Math.min(width - 2, Math.max(0, Math.floor(x)))
  const row = Math.min(height - 2, Math.max(0, Math.floor(y)))
  const right = Math.min(1, Math.max(0, x - column))
  const down = Math.min(1, Math.max(0, y - row))
  const at = (row * width + column) * 4 + channel
  const below = at + width * 4
  return (
    ((data[at] ?? 0) * (1 - right) + (data[at + 4] ?? 0) * right) * (1 - down) +
    ((data[below] ?? 0) * (1 - right) + (data[below + 4] ?? 0) * right) * down
  )
}

/**
 * Le texte d'une ligne. `scores` : de gauche à droite, la probabilité de chaque caractère. Le premier est "aucun", qui
 * sépare aussi deux lettres identiques.
 */
export function decode(scores: Float32Array, characters: string[]): { text: string; score: number } {
  const size = characters.length
  let text = ''
  let total = 0
  let previous = 0
  let count = 0
  for (let from = 0; from < scores.length; from += size) {
    let best = 0
    for (let index = 1; index < size; index++)
      if ((scores[from + index] ?? 0) > (scores[from + best] ?? 0)) best = index
    if (best !== 0 && best !== previous) {
      text += characters[best] ?? ''
      total += scores[from + best] ?? 0
      count++
    }
    previous = best
  }
  return { text: text.trim(), score: count && total / count }
}
