import type { Knowledge } from './decide'

let knowledge: Promise<Knowledge> | undefined

/** Les 117 produits à comparer (voir README.md). Chargés à la première photo : ils ne servent qu'ici. */
export function getKnowledge(): Promise<Knowledge> {
  knowledge ??= load().catch((error) => {
    // La photo suivante réessaie.
    knowledge = undefined
    throw error
  })
  return knowledge
}

async function load(): Promise<Knowledge> {
  const [vectors, codes] = await Promise.all([import('./vectors.json'), import('./codes.json')])
  return {
    vectors: new Map(Object.entries(vectors.default).map(([name, vector]) => [name, toVector(vector)])),
    codes: new Map(
      Object.entries(codes.default).flatMap(([name, list]) => toCodes(list).map((code) => [code, name])),
    ),
  }
}

/** Des entiers sur 16 bits, ramenés à une longueur de 1. */
function toVector(text: string): number[] {
  const values = [...new Int16Array(Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer)]
  const length = Math.hypot(...values)
  return values.map((value) => value / length)
}

/** Triés, chacun écrit par son écart avec le précédent. */
function toCodes(list: string): number[] {
  let code = 0
  return list.split(' ').map((gap) => {
    code += Number.parseInt(gap, 36)
    return code
  })
}
