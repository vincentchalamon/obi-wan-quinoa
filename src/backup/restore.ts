import { addMine, listMine } from '../api/mine'
import { recipes } from '../api/recipes'
import { favorites } from '../favorites/favorites'
import { products } from '../recipe/products'
import { settings } from '../settings/settings'
import { type Backup, type Plan, planRestore } from './backup'
import { reminder } from './reminder'

export const plan = (backup: Backup): Plan =>
  planRestore(backup, listMine(), favorites.get().recipes, (id) => recipes.some((recipe) => recipe.id === id))

/** Échoue si le stockage est plein : rien n'est alors ajouté. */
export async function restore(backup: Backup) {
  // Relu : une recette a pu être importée pendant que le résumé était affiché.
  const { missing, favorites: added } = plan(backup)
  await addMine(missing)
  products.set({ answers: { ...backup.answers, ...products.get().answers } })
  if (added.length > 0) favorites.set({ recipes: [...favorites.get().recipes, ...added] })
  // Un réglage déjà changé sur ce téléphone y reste.
  const { units, theme, engine } = settings.get()
  settings.set({
    units: units === 'metric' ? backup.units : units,
    theme: theme === 'system' ? backup.theme : theme,
    engine: engine === 'google' ? backup.engine : engine,
  })
  if (!reminder.get().savedAt) reminder.set({ savedAt: backup.createdAt })
}
