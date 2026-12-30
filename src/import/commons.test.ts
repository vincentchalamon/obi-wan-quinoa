import { describe, expect, test, vi } from 'vitest'
import { type Page, toPhoto } from './commons'

// Vitest n'a pas de navigateur : l'auteur en HTML est essayé par `e2e/photo-search.spec.ts`.
vi.stubGlobal(
  'DOMParser',
  class {
    parseFromString = (text: string) => ({ body: { textContent: text } })
  },
)

const PATH = 'https://thumb.wikimedia.org/thumb/a/a0/Tarte.jpg'

const page = (license?: string, author?: string, width = 4000): Page => ({
  index: 1,
  title: 'File:Tarte aux poireaux.v2.jpg',
  imageinfo: [
    {
      url: 'https://upload.wikimedia.org/a/a0/Tarte.jpg',
      width,
      thumburl: `${PATH}/500px-Tarte.jpg`,
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Tarte.jpg',
      extmetadata: {
        LicenseShortName: license ? { value: license } : undefined,
        Artist: author ? { value: author } : undefined,
      },
    },
  ],
})

describe('licence', () => {
  test.each([
    ['CC0', 'CC0'],
    ['Public domain', 'Domaine public'],
    ['CC BY 2.0', 'CC BY 2.0'],
    ['CC BY-SA 4.0', 'CC BY-SA 4.0'],
  ])('%s', (name, license) => {
    expect(toPhoto(page(name, 'Marie'))?.credit).toEqual({
      author: 'Marie',
      license,
      source: 'https://commons.wikimedia.org/wiki/File:Tarte.jpg',
    })
  })

  test.each([undefined, 'GFDL', 'CC BY-NC 2.0', 'CC BY-ND 4.0', 'CC BY-SA 2.0 de', 'Fair use'])(
    'refusée : %s',
    (name) => expect(toPhoto(page(name, 'Marie'))).toBeUndefined(),
  )

  test("sans auteur, seulement si elle n'oblige pas à le citer", () => {
    expect(toPhoto(page('CC BY 4.0'))).toBeUndefined()
    expect(toPhoto(page('CC BY-SA 4.0', '  '))).toBeUndefined()
    expect(toPhoto(page('CC0'))?.credit.author).toBeUndefined()
  })
})

test('prend une taille déjà prête, ou la photo entière si elle est petite', () => {
  expect(toPhoto(page('CC0'))).toMatchObject({
    title: 'Tarte aux poireaux.v2',
    preview: `${PATH}/500px-Tarte.jpg`,
    url: `${PATH}/960px-Tarte.jpg`,
  })
  expect(toPhoto(page('CC0', undefined, 800))?.url).toBe('https://upload.wikimedia.org/a/a0/Tarte.jpg')
})

test('ignore une page sans image', () => {
  expect(toPhoto({ index: 1, title: 'File:Tarte.jpg' })).toBeUndefined()
})
