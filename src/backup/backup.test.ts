import { describe, expect, test, vi } from 'vitest'
import type { SavedRecipe } from '../api/mine'
import { type Backup, nameBackup, planRestore, readBackup, writeBackup } from './backup'
import { unzip, zip } from './zip'

const PHOTO = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3])], { type: 'image/jpeg' })

const recipe = (changes: Partial<SavedRecipe> = {}): SavedRecipe => ({
  id: 'muffins-1',
  title: 'Muffins au chocolat',
  type: 'DESSERT',
  servings: 6,
  calories: undefined,
  duration: 'PT35M',
  cookingDuration: 'PT20M',
  pauseDuration: 'PT15M',
  ingredients: [
    { name: 'farine', quantity: { value: 200, unit: 'GRAM' } },
    { name: 'Kimchi', precision: 'égoutté' },
  ],
  steps: [{ text: 'Enfourner 20 min.', duration: 'PT20M' }],
  source: undefined,
  addedAt: 1000,
  photo: undefined,
  credit: undefined,
  ...changes,
})

const backup = (changes: Partial<Backup> = {}): Backup => ({
  createdAt: 2000,
  recipes: [
    recipe({ photo: PHOTO, source: 'https://exemple.fr/muffins' }),
    recipe({ id: 'pain-2', title: 'Pain' }),
  ],
  answers: { kimchi: ['FISH'] },
  favorites: ['muffins-1', 'houmous'],
  units: 'us',
  theme: 'dark',
  engine: 'duckduckgo',
  ...changes,
})

/** Le même fichier, avec un contenu changé à la main. */
async function rewrite(change: (content: Record<string, unknown>) => void) {
  const files = await unzip(await writeBackup(backup()))
  const content = JSON.parse((await files.get('sauvegarde.json')?.text()) ?? '')
  change(content)
  return zip(files.set('sauvegarde.json', new Blob([JSON.stringify(content)])))
}

describe('fichier', () => {
  test("se relit à l'identique", async () => {
    const read = await readBackup(await writeBackup(backup()))
    expect(read).toEqual(backup())
    const [first] = (read as Backup).recipes
    expect(first?.photo?.type).toBe('image/jpeg')
    expect(await first?.photo?.bytes()).toEqual(await PHOTO.bytes())
  })

  test('relit une ancienne sauvegarde', async () => {
    const file = await rewrite((content) => Object.assign(content, { format: 1 }))
    expect(await readBackup(file)).toEqual(backup())
  })

  test('garde les conseils', async () => {
    const saved = backup({ recipes: [recipe({ tips: 'Servir tiède.\nSe congèle.' })] })
    expect(await readBackup(await writeBackup(saved))).toEqual(saved)
  })

  test('garde le crédit de la photo', async () => {
    const credit = {
      author: 'Marie',
      license: 'CC BY-SA 4.0',
      source: 'https://commons.wikimedia.org/wiki/File:Muffins.jpg',
    }
    const saved = backup({ recipes: [recipe({ photo: PHOTO, credit })] })
    expect(await readBackup(await writeBackup(saved))).toEqual(saved)
  })

  test('ne garde que les réponses utiles à ses recettes', async () => {
    const file = await writeBackup(backup({ answers: { kimchi: ['FISH'], mirin: [] } }))
    expect(await readBackup(file)).toMatchObject({ answers: { kimchi: ['FISH'] } })
    expect(((await readBackup(file)) as Backup).answers).not.toHaveProperty('mirin')
  })

  test('porte la date du téléphone', () => {
    expect(nameBackup(new Date(2026, 0, 5, 0, 30))).toBe('obi-wan-quinoa-2026-01-05.zip')
  })
})

describe('fichier refusé en entier', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})

  test("autre chose qu'une sauvegarde", async () => {
    const failure = { failure: 'NOT_BACKUP' }
    expect(await readBackup(new Blob(['']))).toEqual(failure)
    expect(await readBackup(new Blob(['%PDF-1.7 un document bien plus long que la fin']))).toEqual(failure)
    expect(await readBackup(await zip(new Map([['photo.jpg', PHOTO]])))).toEqual(failure)
  })

  test('incomplet ou abîmé', async () => {
    const file = await writeBackup(backup())
    expect(await readBackup(file.slice(0, -40))).toEqual({ failure: 'DAMAGED' })
    const bytes = await file.bytes()
    bytes[200] = (bytes[200] ?? 0) ^ 1
    expect(await readBackup(new Blob([bytes]))).toEqual({ failure: 'DAMAGED' })
  })

  test("d'une version suivante", async () => {
    const file = await rewrite((content) => Object.assign(content, { format: 4 }))
    expect(await readBackup(file)).toEqual({ failure: 'TOO_RECENT' })
  })

  test('sans numéro de version', async () => {
    const file = await rewrite((content) => Object.assign(content, { format: undefined }))
    expect(await readBackup(file)).toEqual({ failure: 'DAMAGED' })
  })

  test.each([
    ['source', 'javascript:alert(1)'],
    ['source', 'pas un lien'],
    ['type', 'PIZZA'],
    ['servings', 0],
    ['servings', '4'],
    ['duration', '35 min'],
    ['cookingDuration', 20],
    ['title', ''],
    ['ingredients', [{ name: 'sel', quantity: { value: 1, unit: 'KILO' } }]],
    ['steps', [{}]],
    ['tips', ['Servir tiède.']],
    ['credit', { license: 'CC BY-NC 4.0', source: 'https://exemple.fr/photo' }],
    ['credit', { license: 'CC0', source: 'javascript:alert(1)' }],
    ['photo', 'photos/absente.webp'],
    ['photo', 'sauvegarde.json'],
  ])('%s : %j', async (field, value) => {
    const file = await rewrite(({ recipes }) =>
      Object.assign((recipes as object[])[1] ?? {}, { [field]: value }),
    )
    expect(await readBackup(file)).toEqual({ failure: 'DAMAGED' })
  })
})

describe('restaurer', () => {
  const plan = (
    saved: SavedRecipe[],
    present: SavedRecipe[],
    favorites: string[] = [],
    mine: string[] = [],
  ) => planRestore({ recipes: saved, favorites }, present, mine, (id) => id === 'houmous')

  test('ajoute tout à une application vide', () => {
    expect(plan([recipe()], [], ['muffins-1', 'houmous', 'disparue'])).toEqual({
      missing: [recipe()],
      known: 0,
      homonyms: [],
      favorites: ['muffins-1', 'houmous'],
    })
  })

  test('garde une recette modifiée depuis', () => {
    expect(plan([recipe()], [recipe({ title: 'Muffins', ingredients: [] })])).toMatchObject({
      missing: [],
      known: 1,
    })
  })

  test('reconnaît une recette supprimée puis importée à nouveau, et lui rend son étoile', () => {
    const source = 'https://exemple.fr/muffins'
    const byLink = recipe({ id: 'muffins-9', source, ingredients: [] })
    expect(plan([recipe({ source })], [byLink], ['muffins-1'])).toEqual({
      missing: [],
      known: 1,
      homonyms: [],
      favorites: ['muffins-9'],
    })
    const byContent = recipe({ id: 'muffins-9', title: 'MUFFINS AU CHOCOLAT', steps: [] })
    expect(plan([recipe()], [byContent])).toMatchObject({ missing: [], known: 1 })
  })

  test('dans le doute, garde les deux', () => {
    const other = recipe({ id: 'muffins-9', ingredients: [{ name: 'farine' }] })
    expect(plan([recipe()], [other])).toMatchObject({ known: 0, homonyms: ['Muffins au chocolat'] })
  })

  test('ne remet pas une étoile déjà là', () => {
    expect(plan([], [], ['houmous'], ['houmous'])).toMatchObject({ favorites: [] })
  })
})
