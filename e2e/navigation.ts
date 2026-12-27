import { expect, type Page } from '@playwright/test'

/** Sur téléphone, la navigation est dans un menu. */
export async function openMenu(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  if (await menu.isVisible()) await menu.click()
}
