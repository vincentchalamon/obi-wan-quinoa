import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { readDictation } from './dictated'
import { openDictionary } from './dictionary'
import { listEntries } from './entries'
import { findGaps } from './heard'
import { fixMisheard } from './misheard'

/** Trois mots par seconde. "·" : un silence. */
function hear(text: string) {
  let at = 0
  return text.split(' ').flatMap((text) => {
    at += text === '·' ? 2000 : 300
    return text === '·' ? [] : [{ text, at }]
  })
}
const read = (text: string) => {
  const { title, servings, ingredients, steps } = readDictation(hear(text))
  return {
    title,
    servings,
    ingredients: ingredients.map(({ text }) => text),
    steps: steps.map(({ text }) => text),
  }
}
const readIgnored = (text: string) => readDictation(hear(text)).ignored
const ingredients = (text: string) => read(`Gratin de courges · ${text}`).ingredients

describe('une recette dictée', () => {
  test('se range : titre, portions, ingrédients, étapes', () => {
    expect(
      read(
        "Recette du gratin de courges · pour 4 personnes · 500 g de courge · une gousse d'ail · Éplucher la courge · Enfourner pendant 40 minutes",
      ),
    ).toEqual({
      title: 'Gratin de courges',
      servings: 4,
      ingredients: ['500 g de courge', "1 gousse d'ail"],
      steps: ['Éplucher la courge.', 'Enfourner pendant 40 minutes.'],
    })
  })

  test("se raconte : les ingrédients sortent des étapes, qui passent à l'infinitif", () => {
    const { ingredients, steps } = read(
      'Tarte aux pommes · je mélange 200 g de farine · puis tu ajoutes 3 œufs',
    )
    expect(ingredients).toEqual(['200 g de farine', '3 œufs'])
    expect(steps).toEqual(['Mélanger la farine.', 'Puis ajouter les œufs.'])
  })

  test.each([
    [
      'le produit avant la quantité',
      'farine 100 g · beurre · 30 g · lait 30 cl',
      ['100 g de farine', '30 g de beurre', '300 ml de lait'],
    ],
    ['une correction', '200 g de sucre · euh non 150', ['150 g de sucre']],
    ['une autre quantité', 'une trentaine de biscuits · disons plutôt 24', ['24 biscuits']],
    [
      'la même quantité',
      'une cuillère à café de cumin et autant de paprika',
      ['1 c. à café de cumin', '1 c. à café de paprika'],
    ],
    [
      'un oignon, sans y voir "non"',
      "une patate douce · un oignon 2 gousses d'ail",
      ['1 patate douce', '1 oignon', "2 gousses d'ail"],
    ],
    ['des produits sans quantité', "l'huile d'olive, sel, poivre", ["huile d'olive", 'sel', 'poivre']],
    ['une demi-cuillère', 'une demi-cuillère à café de sel', ['½ c. à café de sel']],
    ['un kilo deux cents', 'un kilo 200 de pommes de terre', ['1,2 kg de pommes de terre']],
  ])('comprend %s', (_, text, expected) => {
    expect(ingredients(text)).toEqual(expected)
  })

  test("un oubli donne l'ingrédient, sa quantité et une étape", () => {
    const recipe =
      "Cookies · 200 g de farine · J'ajoute la farine. · Ah, · j'ai oublié la levure. Une demi cuillère à café avec la farine. · Mélanger"
    expect(read(recipe)).toMatchObject({
      ingredients: ['200 g de farine', '½ c. à café de levure'],
      steps: ['Ajouter la farine.', 'Ajouter la levure avec la farine.', 'Mélanger.'],
    })
    expect(ingredients("500 g de courge · j'ai oublié les œufs, trois")).toEqual([
      '500 g de courge',
      '3 œufs',
    ])
  })

  test('une vraie voix : les petites pauses et les points au hasard ne coupent pas les phrases', () => {
    expect(
      read(
        'Alors · pour la recette pour la recette des galettes de courges, · pour trois personnes · Un · ou deux oignons 400 · grammes de courge un · kilo de tomates de · céleri. · Commencez · par couper ou hacher la courge. Ajoutez · les tomates. Mélangez · vigoureusement dans un plat. · Le · mélange doit être une pâte lisse. · Faire une boule. Après deux minutes retournez les galettes. Elles doivent être grillées. Pendant · ce temps. Cuire le céleri',
      ),
    ).toEqual({
      title: 'Galettes de courges',
      servings: 3,
      ingredients: ['1 oignon, ou 2', '400 g de courge', '1 kg de tomates', '2 céleris'],
      steps: [
        'Commencer par couper ou hacher la courge.',
        'Ajouter les tomates.',
        'Mélanger vigoureusement dans un plat. Le mélange doit être une pâte lisse.',
        'Faire une boule.',
        'Après deux minutes retourner les galettes. Elles doivent être grillées.',
        'Pendant ce temps cuire le céleri.',
      ],
    })
    expect(read('Recette de poivrons farcis · 6 poivrons').title).toBe('Poivrons farcis')
  })

  test.each([
    ['portion · 4.', 4],
    ['Nous serons 10', 10],
    ["Mettons · qu'on soit. 6.", 6],
    ['Ce · partage en 6', 6],
    ['quatre · couverts', 4],
    ['Il · est marqué 4 à 6 personnes,', 4],
    ['12. · Pièces', 12],
  ])('"%s" donne les portions, jamais des œufs', (phrase, servings) => {
    expect(read(`Gratin de courges · ${phrase} · 500 g de courge · Éplucher la courge`)).toMatchObject({
      servings,
      ingredients: ['500 g de courge'],
    })
  })

  test("un nombre dans une étape n'est pas un ingrédient", () => {
    expect(ingredients('500 g de courge · Baisser à 180 et laisser 10 minutes')).toEqual(['500 g de courge'])
  })
})

test('un passage perdu garde sa place', () => {
  const words = [...hear('Gratin · 500 g de courge'), { text: 'Mélanger', at: 9000 }]
  const levels = Array.from({ length: 95 }, (_, index) => (index > 40 && index < 80 ? 2000 : 10))
  const gaps = findGaps(words, levels)
  expect(gaps).toHaveLength(1)
  const draft = readDictation(words, undefined, gaps)
  expect(listEntries(draft).map(({ kind }) => kind)).toEqual(['INGREDIENT', 'LOST', 'STEP'])
})

test('la dernière ligne attend la fin de la phrase', () => {
  const draft = readDictation(hear('Gratin · 500 g de courge · 20 cl de crème'))
  expect(listEntries(draft)).toHaveLength(2)
  expect(listEntries(draft, draft.ingredients[1]?.heard?.to)).toHaveLength(1)
})

describe('un mot mal entendu', () => {
  const isWord = openDictionary(readFileSync('src/import/models/words.bin'))
  const fix = (text: string) =>
    fixMisheard(hear(text), isWord)
      .map(({ text }) => text)
      .join(' ')

  test.each([
    ['le riz arboriaux', 'le riz arborio'],
    ['du fromage. Pecolino', 'du fromage. Pecorino'],
    ['trois chalotes', 'trois échalotes'],
    ['laisser fiédir.', 'laisser tiédir.'],
    // Un mot du dictionnaire, un nom propre, un mot trop loin de tous.
    ['un carton vert', 'un carton vert'],
    ['la tarte de Manguy', 'la tarte de Manguy'],
    ['du boulbourphin', 'du boulbourphin'],
  ])('%s', (heard, expected) => {
    expect(fix(heard)).toBe(expected)
  })
})

describe('trois recettes de plus', () => {
  const steps = (text: string) => read(`Gratin de courges · 1 kg de courge · ${text}`).steps

  test('une préférence et un supplément sont des précisions', () => {
    expect(
      ingredients('300 g de penne de préférence complètes · 80 g de noix plus quelques-unes pour servir'),
    ).toEqual(['300 g de penne, de préférence complètes', '80 g de noix, plus quelques-unes pour servir'])
  })

  test("une louche d'un ingrédient déjà dit n'en ajoute pas un autre", () => {
    const { ingredients, steps } = read(
      "Soupe de courge · 1 litre de bouillon de légumes · Verser une louche de bouillon · Garder une louche d'eau de cuisson",
    )
    expect(ingredients).toEqual(['1 l de bouillon de légumes'])
    expect(steps).toEqual(['Verser une louche de bouillon.', "Garder une louche d'eau de cuisson."])
  })

  test("l'huile d'olive de la liste n'est pas proposée une seconde fois", () => {
    expect(ingredients("20 ml d'huile d'olive · Chauffer l'huile d'olive")).toEqual(["20 ml d'huile d'olive"])
  })

  test.each([
    'corriger la précédente étape',
    'Corriger · la dernière étape',
    "non je corrige l'étape précédente",
    "efface l'étape d'avant",
    "correction de l'étape précédente",
  ])('"%s" la remplace', (order) => {
    expect(steps(`Peler la courge · Couper la courge en dés · ${order} · Râper la courge`)).toEqual([
      'Peler la courge.',
      'Râper la courge.',
    ])
  })

  test('"corriger le dernier ingrédient" le remplace', () => {
    expect(ingredients('200 g de farine · 3 œufs · corriger le dernier ingrédient · 30 cl de lait')).toEqual([
      '200 g de farine',
      '300 ml de lait',
    ])
  })

  test.each([
    ['Pelé · et émincé la courge', ['Peler et émincer la courge.']],
    ['Diluer le miso dans le lait', ['Diluer le miso dans le lait.']],
    ['Verser la crème en · former 20 minutes', ['Verser la crème.', 'Enfourner 20 minutes.']],
    ['Verser les pâtés goûtées dans le plat', ['Verser les pâtes égouttées dans le plat.']],
    [
      'Ajouter la courge et la laisser · rissolé · quelques minutes',
      ['Ajouter la courge et la laisser rissoler quelques minutes.'],
    ],
  ])('%s', (heard, expected) => {
    expect(steps(heard)).toEqual(expected)
  })

  test('"Pas de" en tête de titre', () => {
    expect(read('Pas de bolognaise · 400 g de penne').title).toBe('Pâtes bolognaise')
  })
})

describe('des produits et des quantités dits vite', () => {
  test.each([
    [
      '600 g de penne huile · bouillon de légumes huile',
      ['600 g de penne', 'huile', 'bouillon de légumes', 'huile'],
    ],
    ['origan épices huile', ['origan', 'épices', 'huile']],
    ['sel et pisse', ['sel', 'épices']],
    ["un peu d'eau", ['eau']],
    ['300 g de yaourt à la grec', ['300 g de yaourt à la grecque']],
    ['2 doses de safran', ['2 doses de safran']],
    ["200 g d'agneau haché · Cuire la viande", ["200 g d'agneau haché"]],
  ])('%s', (heard, expected) => {
    expect(ingredients(heard).filter((line, index, all) => all.indexOf(line) === index)).toEqual([
      ...new Set(expected),
    ])
  })

  test.each([
    ['3 courgettes · Réserver une courgette pour la fin', 'Réserver une courgette pour la fin.'],
    ['3 courgettes · Couper 3 courgettes en dés', 'Couper les courgettes en dés.'],
    ["Mouiller avec un peu d'eau", "Mouiller avec un peu d'eau."],
    ['Verser le lait dans le bol ou · dans la casserole', 'Verser le lait dans le bol ou dans la casserole.'],
    ['Égoutter les pois, la purée · doit être lisse', 'Égoutter les pois. La purée doit être lisse.'],
    ['Servir en tranches fines en tranches fines', 'Servir en tranches fines.'],
  ])('%s', (heard, expected) => {
    expect(read(`Gratin de courges · ${heard}`).steps).toEqual([expected])
  })

  test('"palettes" sont des galettes, si la recette en parle', () => {
    const turn = '200 g de farine · Retourner les palettes'
    expect(read(`Galettes de sarrasin · ${turn}`).steps).toEqual(['Retourner les galettes.'])
    expect(read(`Gratin de courges · ${turn}`).steps).toEqual(['Retourner les palettes.'])
  })

  test('"mon sacré" est une moussaka', () => {
    expect(read('Mon sacré poulet · 1 poulet').title).toBe('Sacré poulet')
    expect(read('Mon · sacré de lentilles · 200 g de lentilles').title).toBe('Moussaka de lentilles')
  })
})

describe('une phrase négative garde son sens', () => {
  test.each([
    ['Ne pas trop cuire les pâtes', ['Ne pas trop cuire les pâtes.']],
    ['Ne jamais faire bouillir la crème', ['Ne jamais faire bouillir la crème.']],
    ['Ne · pas laisser bouillir', ['Ne pas laisser bouillir.']],
    ["Peler la courge · Ne pas l'écraser", ['Peler la courge.', "Ne pas l'écraser."]],
    ['Mélanger sans trop travailler la pâte', ['Mélanger sans trop travailler la pâte.']],
    ['Cuire 10 minutes ne pas remuer', ['Cuire 10 minutes.', 'Ne pas remuer.']],
    ['Cuire 10 minutes surtout ne pas remuer', ['Cuire 10 minutes.', 'Surtout ne pas remuer.']],
    ['Tu peles la courge tu ne la coupes pas', ['Peler la courge.', 'Ne pas la couper.']],
    ['On fait plus bouillir la crème', ['Ne plus faire bouillir la crème.']],
    ['Tu fais pas bouillir la crème', ['Ne pas faire bouillir la crème.']],
    ['Ne la faites pas bouillir', ['Ne pas la faire bouillir.']],
    ["N'ajoutez jamais la crème avant la fin", ['Ne jamais ajouter la crème avant la fin.']],
    ['Il ne faut pas éplucher la courge', ['Ne pas éplucher la courge.']],
    ["Remuer pour ne pas brûler l'ail", ["Remuer pour ne pas brûler l'ail."]],
  ])('%s', (heard, expected) => {
    expect(read(`Gratin de courges · 1 kg de courge · ${heard}`).steps).toEqual(expected)
  })
})

describe('une correction', () => {
  test.each([
    [
      '200 g de farine · 100 g de beurre · 3 œufs · non 250 g de farine',
      ['250 g de farine', '100 g de beurre', '3 œufs'],
    ],
    ['200 g de farine · 100 g de beurre · non 2 œufs', ['200 g de farine', '100 g de beurre', '2 œufs']],
    ['1 kg de courge · Cuire à 180 · non 200', ['1 kg de courge']],
    ['1 kg de courge · non 2', ['2 kg de courge']],
    ['20 cl de crème · non 30', ['300 ml de crème']],
    ['1 c. à soupe de cumin · non une cuillère à café', ['1 c. à café de cumin']],
  ])('%s', (heard, expected) => {
    expect(ingredients(heard)).toEqual(expected)
  })

  test("une étape corrigée retire les ingrédients qu'elle avait ajoutés", () => {
    const heard =
      '1 kg de courge · Peler la courge · Ajouter 3 œufs · corriger la dernière étape · Ajouter 2 oignons'
    expect(read(`Gratin · ${heard}`)).toMatchObject({
      ingredients: ['1 kg de courge', '2 oignons'],
      steps: ['Peler la courge.', 'Ajouter les oignons.'],
    })
  })

  test('le dernier ingrédient se corrige aussi pendant les étapes', () => {
    const heard =
      '1 kg de courge · 3 œufs · Peler la courge · corriger le dernier ingrédient · 4 œufs · Couper la courge'
    expect(read(`Gratin · ${heard}`)).toMatchObject({
      ingredients: ['1 kg de courge', '4 œufs'],
      steps: ['Peler la courge.', 'Couper la courge.'],
    })
  })

  test('"refaire la dernière étape" est une étape', () => {
    expect(read('Gratin · 1 kg de courge · Peler la courge · Refaire la dernière étape').steps).toEqual([
      'Peler la courge.',
      'Refaire la dernière étape.',
    ])
  })
})

describe('aucune quantité ne se perd', () => {
  test('dite dans une étape, elle va dans la liste', () => {
    expect(read('Pain de mie · farine · sel · Ajouter 200 g de farine')).toMatchObject({
      ingredients: ['200 g de farine', 'sel'],
      steps: ['Ajouter la farine.'],
    })
  })

  test("d'un autre produit, ou différente, elle reste écrite dans l'étape", () => {
    expect(read('Soupe · 40 cl de lait de coco · Verser 20 cl de lait').steps).toEqual([
      'Verser 20 cl de lait.',
    ])
  })

  test.each([
    ['100 g de sucre plus 50 g pour le moule', ['100 g de sucre, plus 50 g pour le moule']],
    ['un kilo 200 grammes de farine', ['1,2 kg de farine']],
    ['deux litres et demi de lait', ['2 ½ l de lait']],
    ['beurre · sucre · lait', ['beurre', 'sucre', 'lait']],
  ])('%s', (heard, expected) => {
    expect(ingredients(heard)).toEqual(expected)
  })
})

describe("rien n'est effacé en silence", () => {
  test("un verbe inconnu commence quand même l'étape", () => {
    expect(read('Pain · 500 g de farine · Triturer la pâte dix minutes · Cuire 30 minutes').steps).toEqual([
      'Triturer la pâte dix minutes.',
      'Cuire 30 minutes.',
    ])
    expect(ingredients('verre · laurier · persil')).toContain('persil')
  })

  test.each([
    ["Il m'en faut trois bien noires", "Il m'en faut trois bien noires"],
    [
      'ma grand-mère la servait toujours le dimanche avec toute la famille',
      'Ma grand-mère la servait toujours le dimanche avec toute la famille',
    ],
    ['pas de sel', 'Pas de sel'],
  ])('"%s" reste à vérifier', (heard, expected) => {
    const recipe = `Soupe · 1 kg de courge · ${heard} · Éplucher la courge`
    expect(readIgnored(recipe)).toEqual([expected])
    expect(read(recipe)).toMatchObject({ ingredients: ['1 kg de courge'], steps: ['Éplucher la courge.'] })
  })

  test('une dictée comprise ne laisse rien de côté', () => {
    expect(
      readIgnored("Gratin de courges · pour 4 personnes · d'abord · 500 g de courge · Éplucher la courge"),
    ).toEqual([])
  })
})

test('une correction ne fait pas oublier la suite de la phrase', () => {
  const { ingredients, steps } = read(
    'Soupe · 1 kg de courge · Peler la courge · Enfin non deux jaunes de un seul on verse la courge dans la soupe',
  )
  expect(ingredients).toEqual(['1 kg de courge'])
  expect(steps.join(' ')).toContain('deux jaunes')
  expect(steps.at(-1)).toBe('Verser la courge dans la soupe.')
})
