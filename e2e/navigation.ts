import { expect, type Page } from '@playwright/test'

/** Sur téléphone, la navigation est dans un menu. */
export async function openMenu(page: Page) {
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  // Sur grand écran, les liens. Attendus : la page précédente peut être encore là.
  await expect(menu.or(page.getByRole('link', { name: 'Réglages' }))).toBeVisible()
  if (await menu.isVisible()) await menu.click()
}
