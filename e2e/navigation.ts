import { expect, type Page } from '@playwright/test'

/** Sur téléphone, la navigation est dans un menu, sur la liste seulement. */
export async function openMenu(page: Page) {
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  // Sur grand écran, les liens. Attendus : la page précédente peut être encore là.
  await expect(menu.or(page.getByRole('link', { name: 'Réglages' }))).toBeVisible()
  if (await menu.isVisible()) await menu.click()
}

/** Attend la fin des glissements, avant une mesure ou une analyse d'accessibilité. Un chargement tourne sans fin. */
export async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.activeViewTransition?.finished
    const animations = document
      .getAnimations()
      .filter(({ effect }) => effect?.getComputedTiming().endTime !== Number.POSITIVE_INFINITY)
    await Promise.allSettled(animations.map(({ finished }) => finished))
  })
}
