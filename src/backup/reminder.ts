import { createStore } from '../app/store'

const HOUR = 3_600_000
/** Pas pendant qu'on importe plusieurs recettes d'affilée. */
const AFTER_CHANGE = 12 * HOUR
const AFTER_LATER = 7 * 24 * HOUR

/** `savedAt` : dernière sauvegarde. `remindAt` : quand proposer la suivante. Zéro : jamais, ou rien à sauvegarder. */
export const reminder = createStore('backup', { savedAt: 0, remindAt: 0 })

/** Une recette importée, modifiée ou supprimée. Le délai part de la première : sinon, des changements réguliers le repousseraient sans fin. */
export function recordChange() {
  if (!reminder.get().remindAt) reminder.set({ remindAt: Date.now() + AFTER_CHANGE })
}

export function remindLater() {
  reminder.set({ remindAt: Date.now() + AFTER_LATER })
}

export function recordBackup() {
  reminder.set({ savedAt: Date.now(), remindAt: 0 })
}
