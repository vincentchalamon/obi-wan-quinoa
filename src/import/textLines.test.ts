import { expect, test } from 'vitest'
import { decode, findTextLines, isSideways, straighten } from './textLines'

const WIDTH = 200
const HEIGHT = 120

/** Une carte où chaque ligne suit `middle`, sur 6 points de haut. */
function draw(...middles: ((x: number) => number)[]): Float32Array {
  const map = new Float32Array(WIDTH * HEIGHT)
  for (const middle of middles)
    for (let x = 20; x < 180; x++)
      for (let y = 0; y < HEIGHT; y++) if (Math.abs(y + 0.5 - middle(x)) <= 3) map[y * WIDTH + x] = 0.9
  return map
}

test('chaque ligne est trouvée, avec toute sa hauteur', () => {
  const lines = findTextLines(
    draw(
      () => 30,
      () => 60,
    ),
    WIDTH,
    HEIGHT,
  )
  expect(lines).toHaveLength(2)
  const [line] = lines
  expect(line?.start).toBeCloseTo(30, 0)
  expect(line?.height).toBeCloseTo(14.4, 0)
  expect(line?.left).toBeLessThan(20)
  expect(line?.right).toBeGreaterThan(180)
})

test('une tache trop petite ou trop peu sûre est ignorée', () => {
  const map = new Float32Array(WIDTH * HEIGHT)
  map[500] = 0.9
  for (let x = 20; x < 180; x++) map[50 * WIDTH + x] = 0.3
  expect(findTextLines(map, WIDTH, HEIGHT)).toEqual([])
})

test('une ligne courbée est suivie, puis redressée', () => {
  const middle = (x: number) => 40 + ((x - 20) / 160) ** 2 * 30
  const [line] = findTextLines(draw(middle), WIDTH, HEIGHT)
  if (!line) throw new Error('ligne absente')
  expect(line.bend).toBeCloseTo(30, 0)
  // La même image, en noir sur blanc.
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4).fill(255)
  draw(middle).forEach((value, index) => {
    if (value) data.fill(0, index * 4, index * 4 + 3)
  })
  const { width, height, data: flat } = straighten({ width: WIDTH, height: HEIGHT, data }, line, 1)
  const at = (x: number, y: number) => flat[(y * width + x) * 4]
  for (const share of [0.1, 0.5, 0.9]) {
    expect(at(Math.round(width * share), height / 2)).toBeLessThan(60)
    expect(at(Math.round(width * share), 2)).toBeGreaterThan(200)
    expect(at(Math.round(width * share), height - 3)).toBeGreaterThan(200)
  }
})

test('une page couchée a des lignes debout', () => {
  const straight = findTextLines(
    draw(() => 30),
    WIDTH,
    HEIGHT,
  )
  expect(isSideways(straight)).toBe(false)
  const map = new Float32Array(WIDTH * HEIGHT)
  for (let y = 10; y < 110; y++) for (let x = 50; x < 56; x++) map[y * WIDTH + x] = 0.9
  expect(isSideways(findTextLines(map, WIDTH, HEIGHT))).toBe(true)
})

test('"aucun" sépare deux lettres identiques', () => {
  const best = [1, 1, 0, 2, 2, 0, 2, 1]
  const scores = Float32Array.from(
    best.flatMap((index) => [0, 1, 2].map((other) => (other === index ? 0.9 : 0.05))),
  )
  const { text, score } = decode(scores, ['', 'a', 'l'])
  expect(text).toBe('alla')
  expect(score).toBeCloseTo(0.9)
})
