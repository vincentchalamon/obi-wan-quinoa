import type { Advice } from './decide'

/** Un produit photographié. */
export type Item = {
  id: string
  /** La photo d'où il vient. */
  photo: string
  /** Reconnu, choisi ou écrit. Absent : à préciser. */
  name?: string
  /** Les plus probables. */
  names: string[]
  /** Ce qui aiderait à le reconnaître. `UNREADABLE` : la photo n'a pas pu être analysée. */
  advice: Advice | 'UNREADABLE'
  useBy?: string
}

/** Trois poivrons sont un seul produit. Le premier reste, avec la date la plus proche. */
export function merge(items: Item[]): Item[] {
  return items.flatMap((item, index) => {
    const { name } = item
    if (!name) return [item]
    if (items.findIndex((other) => other.name === name) < index) return []
    const dates = items.flatMap((other) => (other.name === name && other.useBy ? [other.useBy] : []))
    return [{ ...item, useBy: dates.sort()[0] }]
  })
}
