import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import {
  base64,
  button,
  call,
  dialog,
  html,
  importRecipe,
  install,
  LINK,
  paste,
  RECIPE,
  title,
} from './importing'

test.beforeEach(async ({ page }) => {
  await install(page)
  await page.goto('/')
})

test('un lien collé donne une fiche, enregistrée puis gardée', async ({ page }) => {
  await importRecipe(page)
  await expect(page).toHaveURL('/import')
  await expect(page.getByText('Pas encore enregistrée')).toBeVisible()
  await expect(
    page.locator('header').getByRole('listitem').filter({ hasText: 'Durée : 50 min' }),
  ).toBeVisible()
  await expect(page.getByText('410 kcal par portion')).toBeVisible()
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Allergènes repérés : lait, sésame' }),
  ).toBeVisible()
  await expect(page.getByLabel('Ingrédients').getByText('6 portions')).toBeVisible()
  await expect(page.getByText('Préchauffer le four à 180 °C.')).toBeVisible()
  // Rien à cuisiner tant qu'elle n'est pas enregistrée.
  await expect(page.getByRole('link', { name: 'Mode cuisine' })).toBeHidden()
  await expect(button(page, 'Lancer un minuteur de 25 min')).toBeHidden()

  await button(page, 'Enregistrer').click()
  await expect(page).toHaveURL(/\/recipes\/aubergines-laquees-\d+$/)
  await expect(page.getByText('Mes recettes')).toBeVisible()
  await expect(page.getByRole('link', { name: 'exemple.fr' })).toHaveAttribute('href', LINK)

  await page.reload()
  await expect(title(page)).toHaveText('Aubergines laquées')
  await page.getByRole('link', { name: 'Mode cuisine' }).click()
  await expect(title(page)).toContainText('Préchauffer le four')
  await page.goBack()
  await page.getByRole('link', { name: /Toutes les recettes/ }).click()
  await expect(page.getByRole('link', { name: /Aubergines laquées/ })).toBeVisible()
  await expect(page.getByText('Import à terminer')).toBeHidden()
})

test("après l'enregistrement, le retour mène à la liste", async ({ page }) => {
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL('/')
  await expect(title(page)).toHaveText('On cuisine quoi ?')
})

test('sans connexion, le lien est gardé pour réessayer', async ({ page }) => {
  await paste(page, 'https://hors-ligne.fr/tarte')
  await expect(title(page)).toHaveText('La page ne répond pas')
  await page.evaluate(
    (body) => Object.assign(Reflect.get(window, 'sites'), { 'https://hors-ligne.fr/tarte': { body } }),
    base64(html(RECIPE)),
  )
  await button(page, 'Réessayer').click()
  await expect(page.getByText('Pas encore enregistrée')).toBeVisible()
})

test('un site qui refuse, une page sans recette, un texte sans lien', async ({ page }) => {
  await install(page, {
    'https://ferme.fr/a': { status: 403 },
    'https://vide.fr/a': { body: base64('<p>Rien</p>') },
  })
  await page.reload()
  await paste(page, 'https://ferme.fr/a')
  await expect(title(page)).toHaveText('Impossible de lire cette page')
  await expect(page.getByRole('link', { name: 'Ouvrir la page' })).toHaveAttribute(
    'href',
    'https://ferme.fr/a',
  )
  await button(page, 'Fermer').click()
  await expect(page).toHaveURL('/')

  await paste(page, 'https://vide.fr/a')
  await expect(title(page)).toHaveText('Aucune recette dans cette page')
  await button(page, 'Fermer').click()

  await paste(page, 'tarte aux pommes')
  await expect(page.getByRole('alert')).toBeHidden()
  await button(page, 'Lire la recette').click()
  await expect(page.getByText("Ce n'est pas un lien.")).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('un lien déjà importé mène à sa recette', async ({ page }) => {
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await page.getByRole('link', { name: /Toutes les recettes/ }).click()
  await paste(page, `${LINK}?utm_source=ami#avis`)
  await expect(title(page)).toHaveText('Vous avez déjà cette recette')
  await page.getByRole('link', { name: 'Voir la recette' }).click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
})

test('page en ISO-8859-1, derrière une redirection vers HTTP', async ({ page }) => {
  await install(page, {
    'https://court.fr/x': { status: 301, location: 'http://vieux.fr/creme' },
    'https://vieux.fr/creme': {
      type: 'text/html; charset=ISO-8859-1',
      body: base64(html({ ...RECIPE, name: 'Crème brûlée', image: undefined }), 'latin1'),
    },
  })
  await page.reload()
  await paste(page, 'https://court.fr/x')
  await expect(title(page)).toHaveText('Crème brûlée')
  await expect(page.getByRole('link', { name: 'vieux.fr' })).toBeVisible()
})

test('annuler la lecture revient à la liste, sans rien garder', async ({ page }) => {
  await page.evaluate(() => {
    Reflect.get(window, 'Capacitor').nativePromise = () => new Promise(() => {})
  })
  await paste(page)
  await expect(title(page)).toHaveText('Lecture de la recette')
  await button(page, 'Annuler').click()
  await expect(page).toHaveURL('/')
  await expect(page.getByText('Import à terminer')).toBeHidden()
})

test('le retour pendant la lecture y renonce', async ({ page }) => {
  await page.goto('/shopping')
  await page.evaluate(() => {
    const bridge = Reflect.get(window, 'Capacitor')
    const read = bridge.nativePromise
    const answered = new Promise((resolve) => Reflect.set(window, 'answer', resolve))
    bridge.nativePromise = (...args: unknown[]) => answered.then(() => read(...args))
  })
  await call(page, 'share', LINK)
  await expect(title(page)).toHaveText('Lecture de la recette')
  await page.goBack()
  await expect(page).toHaveURL('/shopping')
  await page.evaluate(() => Reflect.get(window, 'answer')())
  // Le temps de lire la page et sa photo.
  await page.waitForTimeout(500)
  await page.getByRole('link', { name: 'Obi-Wan Quinoa' }).click()
  await expect(title(page)).toHaveText('On cuisine quoi ?')
  await expect(page.getByText('Import à terminer')).toBeHidden()
})

test.describe('menu Partager', () => {
  test("vers l'application fermée, ouvre la fiche", async ({ page }) => {
    // Android retient le lien, et le donne au pire moment : juste après le premier affichage.
    await page.addInitScript((link) => {
      new MutationObserver((_, observer) => {
        if (!document.querySelector('h1')) return
        observer.disconnect()
        Reflect.get(window, 'share')(link)
      }).observe(document, { childList: true, subtree: true })
    }, LINK)
    await page.reload()
    await expect(title(page)).toHaveText('Aubergines laquées')
  })

  test('ouvre la fiche, et garde la recette en cours', async ({ page }) => {
    await page.goto('/recipes/pancakes-aux-noix/cook')
    await expect(title(page)).toBeVisible()
    await call(page, 'share', `Aubergines laquées - Exemple ${LINK}`)
    await expect(title(page)).toHaveText('Aubergines laquées')
    await expect(page.getByLabel('Recettes et minuteurs en cours')).toBeVisible()
  })

  test('sans lien, le dit et propose un champ', async ({ page }) => {
    await call(page, 'share', 'Tarte aux pommes')
    await expect(title(page)).toHaveText('Aucun lien dans ce texte')
    await page.getByLabel('Lien de la recette').fill(LINK)
    await expect(title(page)).toHaveText('Aubergines laquées')
  })

  test("remplace l'import en attente, sauf un texte sans lien", async ({ page }) => {
    await install(page, { 'https://autre.fr/b': { body: base64(html({ ...RECIPE, name: 'Autre plat' })) } })
    await page.reload()
    await importRecipe(page)
    await call(page, 'share', 'Tarte aux pommes')
    await expect(title(page)).toHaveText('Aubergines laquées')
    await call(page, 'share', 'https://autre.fr/b')
    await expect(title(page)).toHaveText('Autre plat')
  })
})

test.describe('correction', () => {
  const field = (page: Page, name: string) => dialog(page).getByRole('textbox', { name })
  const ingredients = (page: Page) => page.getByRole('region', { name: 'Ingrédients' }).getByRole('listitem')

  test.beforeEach(async ({ page }) => {
    await importRecipe(page)
    await button(page, 'Corriger').click()
    await expect(title(page)).toHaveText('Corriger la recette')
  })

  test('un ingrédient tapé est compris pendant la frappe', async ({ page }) => {
    await button(page, 'Ajouter un ingrédient').click()
    await field(page, 'Ingrédient').fill('50g sucre')
    await expect(dialog(page).getByRole('listitem')).toHaveText('50 gsucre')
    await field(page, 'Ingrédient').press('Enter')
    await expect(dialog(page)).toBeHidden()
    await expect(ingredients(page).last()).toContainText('sucre')

    // Deux produits, deux lignes.
    await button(page, 'Ajouter un ingrédient').click()
    await field(page, 'Ingrédient').fill('sel, poivre')
    await button(page, 'Valider').click()
    await expect(ingredients(page)).toHaveCount(7)

    await ingredients(page).last().getByRole('button').click()
    await button(page, 'Supprimer').click()
    await expect(ingredients(page)).toHaveCount(6)
  })

  test("un produit inconnu bloque, jusqu'à la suggestion ou à la réponse", async ({ page }) => {
    await button(page, 'Ajouter un ingrédient').click()
    await field(page, 'Ingrédient').fill('50 g')
    await button(page, 'Valider').click()
    await expect(dialog(page).getByRole('alert')).toHaveText('!Il manque le produit.')

    await field(page, 'Ingrédient').fill('50 g de buerre')
    // Pas d'erreur sur un mot à moitié écrit.
    await expect(dialog(page).getByRole('alert')).toBeEmpty()
    await button(page, 'Valider').click()
    await expect(dialog(page).getByRole('alert')).toContainText('Produit inconnu.')
    await button(page, 'beurre ?').click()
    await expect(field(page, 'Ingrédient')).toHaveValue('50 g de beurre')
    await button(page, 'Valider').click()
    await expect(dialog(page)).toBeHidden()

    await button(page, 'Ajouter un ingrédient').click()
    await field(page, 'Ingrédient').fill('10 g de zibrule')
    await button(page, 'Valider').click()
    await page.getByRole('checkbox', { name: 'Soja' }).check()
    await button(page, 'Valider').click()
    await expect(dialog(page)).toBeHidden()
    await expect(ingredients(page).last()).toContainText('zibrule')

    // La réponse se retrouve, et se change.
    await ingredients(page).last().getByRole('button').click()
    await expect(page.getByRole('checkbox', { name: 'Soja' })).toBeChecked()
    await button(page, 'Fermer').click()
    await button(page, 'Enregistrer').click()
    await expect(
      page.getByRole('listitem').filter({ hasText: 'Allergènes repérés : lait, soja, sésame' }),
    ).toBeVisible()
  })

  test('une étape : son minuteur suit le texte, un retour à la ligne en fait deux', async ({ page }) => {
    await button(page, /Badigeonner/).click()
    await expect(dialog(page).getByText('Minuteur : 25 min')).toBeVisible()
    await field(page, 'Étape').fill('Badigeonner\ncuire 40 min à 200°C')
    await expect(dialog(page).getByText('Minuteur : 40 min')).toBeVisible()
    await button(page, 'Valider').click()
    await button(page, 'Enregistrer').click()
    await expect(button(page, 'Lancer un minuteur de 40 min')).toBeVisible()
    await expect(page.getByText('Cuire 40 min à 200 °C.')).toBeVisible()
  })

  test("une étape coupée en deux se joint à celle d'avant", async ({ page }) => {
    const steps = page.getByRole('region', { name: 'Préparation' }).getByRole('listitem')
    await steps.first().getByRole('button').click()
    await expect(button(page, /Joindre/)).toBeHidden()
    await field(page, 'Étape').fill('Couper les aubergines et\nles saler.')
    await button(page, 'Valider').click()
    const count = await steps.count()

    await steps.nth(1).getByRole('button').click()
    await button(page, "Joindre à l'étape 1").click()
    await expect(field(page, 'Étape')).toHaveValue('Couper les aubergines et les saler.')
    await expect(field(page, 'Étape')).toBeFocused()
    // Fermer ne change rien.
    await button(page, 'Fermer').click()
    await expect(steps).toHaveCount(count)

    await steps.nth(1).getByRole('button').click()
    await button(page, "Joindre à l'étape 1").click()
    await button(page, 'Valider').click()
    await expect(steps).toHaveCount(count - 1)
    await expect(steps.first()).toContainText('Couper les aubergines et les saler.')
  })

  test('sans titre ou sans étape, "Enregistrer" mène à ce qui manque', async ({ page }) => {
    await page.getByLabel('Titre').fill('')
    await button(page, 'Enregistrer').click()
    await expect(page.getByLabel('Titre')).toBeFocused()
    await page.getByLabel('Titre').fill('Mes aubergines')
    for (let left = 3; left > 0; left--) {
      await page
        .getByRole('region', { name: 'Préparation' })
        .getByRole('listitem')
        .first()
        .getByRole('button')
        .click()
      await button(page, 'Supprimer').click()
    }
    await button(page, 'Enregistrer').click()
    await expect(button(page, 'Ajouter une étape')).toBeFocused()
    await button(page, 'Ajouter une étape').click()
    await field(page, 'Étape').fill('Servir')
    await button(page, 'Valider').click()
    await expect(page.getByLabel('Dont cuisson')).toHaveValue('25')
    await page.getByLabel('Durée, en minutes').fill('')
    await expect(page.getByLabel('Dont cuisson')).toBeHidden()
    await page.getByLabel('Calories par portion').fill('')
    await page.getByLabel('Type').selectOption('Accompagnement')
    await button(page, 'Enregistrer').click()
    await expect(title(page)).toHaveText('Mes aubergines')
    await expect(page.getByText('Accompagnement')).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'Durée :' })).toHaveCount(0)
    await expect(page.getByText('kcal')).toBeHidden()
  })

  test("le retour d'Android ferme l'éditeur, puis la correction, puis abandonne", async ({ page }) => {
    await button(page, /Badigeonner/).click()
    await call(page, 'back')
    await expect(dialog(page)).toBeHidden()
    await call(page, 'back')
    await expect(page.getByText('Pas encore enregistrée')).toBeVisible()
    await call(page, 'back')
    await expect(page).toHaveURL('/')
    await expect(page.getByText('Import à terminer')).toBeHidden()
  })
})

const countDrafts = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const opening = indexedDB.open('quinoa')
        opening.onsuccess = () => {
          const counting = opening.result.transaction('draft').objectStore('draft').count()
          counting.onsuccess = () => {
            opening.result.close()
            resolve(counting.result)
          }
        }
      }),
  )

test('abandonner un lien ne demande rien, par la croix comme par le retour', async ({ page }) => {
  for (const leave of [() => button(page, "Abandonner l'import").click(), () => page.goBack()]) {
    await importRecipe(page)
    await leave()
    await expect(page).toHaveURL('/')
    await expect(page.getByText('Import à terminer')).toBeHidden()
    // Effacé juste après l'affichage : recharger plus tôt le retrouverait.
    await expect.poll(() => countDrafts(page)).toBe(0)
    await page.reload()
    await expect(title(page)).toHaveText('On cuisine quoi ?')
    await expect(page.getByText('Import à terminer')).toBeHidden()
  }
})

test('un import interrompu se reprend, avec ses corrections', async ({ page }) => {
  await importRecipe(page)
  await button(page, 'Corriger').click()
  await page.getByLabel('Titre').fill('Aubergines du dimanche')
  // Écrit peu après la dernière lettre.
  await page.waitForTimeout(500)
  await page.goto('/')
  await expect(page.getByText('Import à terminer : Aubergines du dimanche')).toBeVisible()
  await button(page, 'Ajouter une recette').click()
  await expect(title(page)).toHaveText('Aubergines du dimanche')
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
})

test("un produit inconnu sort la recette des filtres, jusqu'à la réponse", async ({ page }) => {
  const card = page.getByRole('link', { name: /Aubergines laquées/ })
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
  const recipe = page.url()
  await page.goto('/?mine=true&without=GLUTEN')
  await expect(page.getByText('Aucune recette ne correspond')).toBeVisible()
  await page.goto('/?mine=true&diet=VEGETARIAN')
  await expect(page.getByText('Aucune recette ne correspond')).toBeVisible()

  await page.goto(recipe)
  await button(page, 'shaoxing').click()
  await expect(button(page, 'Valider')).toHaveAttribute('aria-disabled', 'true')
  await page.getByRole('checkbox', { name: 'Rien de tout cela' }).check()
  await button(page, 'Valider').click()
  await expect(page.getByText('À vérifier')).toBeHidden()
  await expect(title(page)).toBeFocused()
  await expect(page.getByText('Plat, végétarien')).toBeVisible()
  await page.goto('/?mine=true&without=GLUTEN')
  await expect(card).toBeVisible()
  await page.goto('/?mine=true&without=MILK')
  await expect(page.getByText('Aucune recette ne correspond')).toBeVisible()
})

test('"Mes recettes" apparaît avec la première recette', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
  await expect(button(page, 'Mes recettes')).toBeHidden()
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await page.getByRole('link', { name: /Toutes les recettes/ }).click()
  await button(page, 'Mes recettes').click()
  await expect(page).toHaveURL('/?mine=true')
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Aubergines laquées'])
  await button(page, /^Filtres/).click()
  await expect(page.getByRole('checkbox', { name: 'Mes recettes' })).toBeChecked()
})

test('une quantité écrite dans une étape ne suit pas les portions, et la fiche le dit', async ({ page }) => {
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await button(page, 'Une portion de plus').click()
  await expect(page.getByText('ni les quantités écrites dans les étapes')).toBeVisible()
  // Deux fois sur grand écran, quand l'en-tête apparaît.
  await page.getByRole('link', { name: 'Mode cuisine' }).filter({ visible: true }).first().click()
  await expect(title(page)).toContainText('Préchauffer')
  await expect(page.getByText('Quantités du texte')).toBeHidden()
  await button(page, 'Suivante').click()
  await expect(page.getByText('Quantités du texte prévues pour 6 portions.')).toBeVisible()
  await page.goBack()
  await button(page, /Ajouter aux courses/).click()
  await page.goto('/shopping')
  await expect(page.getByRole('checkbox', { name: /aubergines/ })).toBeVisible()
})

test('une recette abîmée est ignorée, sans cacher les autres', async ({ page }) => {
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('quinoa')
        request.onsuccess = () => {
          const transaction = request.result.transaction('recipes', 'readwrite')
          transaction.objectStore('recipes').put({ id: 'abimee-1', format: 1, title: 'Abîmée' })
          transaction.objectStore('recipes').put({ id: 'future-1', format: 99, title: 'Future' })
          transaction.oncomplete = resolve
        }
      }),
  )
  await page.goto('/?mine=true')
  await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toHaveText(['Aubergines laquées'])
})

test('sans base de données, le catalogue reste là, et la page le dit', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: { open: () => ({}) } }))
  await page.goto('/')
  await expect(page.getByText("Vos recettes importées n'ont pas pu être lues.")).toBeVisible()
  await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toBeVisible()
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await expect(page.getByRole('alert')).toContainText('Enregistrement impossible')
  await expect(page.getByText('Pas encore enregistrée')).toBeVisible()
})

test('le "+" reste en place, et ne cache pas la dernière recette', async ({ page }) => {
  const add = page.getByRole('button', { name: 'Ajouter une recette' })
  const before = await add.boundingBox()
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(button(page, 'Afficher plus')).toBeHidden({ timeout: 200 })
  }).toPass()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const after = await add.boundingBox()
  expect(after?.y).toBeCloseTo(before?.y ?? 0, 0)
  const last = await page.getByRole('main').getByRole('listitem').last().boundingBox()
  expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThan(after?.y ?? 0)
})

test('une recherche sans résultat propose un import', async ({ page }) => {
  await page.goto('/?q=introuvable')
  await page.getByRole('main').getByRole('button', { name: 'Ajouter une recette' }).click()
  await expect(dialog(page)).toBeVisible()
})

/** Passe par tous les écrans de l'import. */
async function visit(page: Page, check: (screen: string) => Promise<void>) {
  await button(page, 'Ajouter une recette').click()
  await check('panneau')
  await page.getByLabel('Lien de la recette').fill('https://hors-ligne.fr/tarte')
  await expect(title(page)).toHaveText('La page ne répond pas')
  await check('échec')
  await button(page, 'Fermer').click()
  await importRecipe(page)
  await check('fiche')
  await button(page, 'shaoxing').click()
  await check('question')
  await button(page, 'Fermer').click()
  await button(page, 'Corriger').click()
  await check('correction')
  await button(page, 'Ajouter un ingrédient').click()
  await page.getByRole('textbox', { name: 'Ingrédient' }).fill('50 buerre')
  await button(page, 'Valider').click()
  await check('ingrédient')
  await button(page, 'Fermer').click()
  await button(page, 'Ajouter une étape').click()
  await check('étape')
  await button(page, 'Fermer').click()
  await page
    .getByRole('region', { name: 'Préparation' })
    .getByRole('listitem')
    .nth(1)
    .getByRole('button')
    .click()
  await check('étape à joindre')
  await button(page, 'Fermer').click()
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
  await check('enregistrée')
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibilité, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await visit(page, async (screen) => {
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations, screen).toEqual([])
    })
  })
}

test('police à 200 % : rien ne dépasse en largeur', async ({ page }) => {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  await visit(page, async (screen) => {
    const overflow = await page.evaluate(() =>
      [document.documentElement, ...document.querySelectorAll('dialog')].map(
        ({ scrollWidth, clientWidth }) => scrollWidth - clientWidth,
      ),
    )
    expect(Math.max(...overflow), screen).toBe(0)
  })
})
