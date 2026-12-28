/* Écrit `words.bin` : node src/import/models/build-dictionary.ts <dossier du paquet npm dictionary-fr> */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeDictionary } from '../dictionary.ts'

type Ending = { strip: string; add: string; next: string; condition: RegExp }

const [, , folder = ''] = process.argv
const read = (name: string) => readFileSync(join(folder, name), 'utf8').split('\n')

/** Les terminaisons de chaque groupe. Les préfixes ("l'", "qu'") ne servent pas : ils sont lus à part. */
const endings = new Map<string, Ending[]>()
for (const line of read('index.aff')) {
  const [kind, group = '', strip = '', add = '', condition] = line.split(/\s+/)
  if (kind !== 'SFX' || !condition) continue
  const [text = '', next = ''] = add.split('/')
  const ending = {
    strip: strip === '0' ? '' : strip,
    add: text === '0' ? '' : text,
    next,
    condition: new RegExp(`${condition}$`),
  }
  endings.set(group, [...(endings.get(group) ?? []), ending])
}

const inflect = (word: string, groups: string): string[] =>
  (groups.match(/../gu) ?? [])
    .flatMap((group) => endings.get(group) ?? [])
    .filter(({ strip, condition }) => word.endsWith(strip) && condition.test(word))
    .flatMap(({ strip, add, next }) => {
      const form = word.slice(0, word.length - strip.length) + add
      return [form, ...inflect(form, next)]
    })

const words = new Set(
  read('index.dic')
    .slice(1)
    .flatMap((line) => {
      const [word = '', groups = ''] = (line.split(/\s/)[0] ?? '').split('/')
      // Un nom propre n'aide pas à lire une recette.
      return /^\p{Lu}/u.test(word) ? [] : [word, ...inflect(word, groups)]
    })
    .flatMap((word) => word.toLowerCase().match(/\p{L}{2,}/gu) ?? []),
)
writeFileSync(join(import.meta.dirname, 'words.bin'), writeDictionary([...words]))
console.log(`${words.size} mots`)
