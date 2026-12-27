import { type PermissionState, type PluginListenerHandle, registerPlugin } from '@capacitor/core'
import { isNative } from '../app/native'
import { createValue } from '../app/store'
import type { Timer } from './cooking'
import { cooking } from './state'

type Step = { recipeId: string; step: number }
type Permission = { notifications: PermissionState }

/** Code natif : android/app/src/main/java/.../TimersPlugin.java */
const Timers = registerPlugin<{
  schedule(alarm: { id: number; at: number; title: string; text: string } & Step): Promise<void>
  cancel(alarm: { id: number }): Promise<void>
  checkPermissions(): Promise<Permission>
  requestPermissions(): Promise<Permission>
  addListener(event: 'open', listener: (step: Step) => void): Promise<PluginListenerHandle>
}>('Timers')

export const permission = createValue<'unknown' | 'granted' | 'denied'>('unknown')

/** Programme une notification par minuteur. Elle suit ses changements : pause, +1 min, arrêt. */
export function setUpNotifications(openStep: (recipeId: string, step: number) => void) {
  if (!isNative) return

  let previous = cooking.get().timers
  let queue = Promise.resolve()
  const enqueue = (task: () => Promise<void>) => {
    queue = queue.then(task).catch(console.error)
  }

  cooking.subscribe(() => {
    const { timers } = cooking.get()
    const obsolete = previous.filter((timer) => !timers.some((other) => isSame(timer, other)))
    const started = timers.filter((timer) => !previous.some((other) => isSame(timer, other)))
    previous = timers
    enqueue(async () => {
      for (const { id } of obsolete) await Timers.cancel({ id })
      await schedule(started)
    })
  })

  Timers.addListener('open', ({ recipeId, step }) => openStep(recipeId, step))

  enqueue(checkPermission)
  // L'autorisation a pu être donnée dans les réglages d'Android.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') enqueue(checkPermission)
  })
}

async function checkPermission() {
  const { notifications } = await Timers.checkPermissions()
  if (notifications !== 'prompt') await followPermission(notifications)
}

/**
 * Autorisation reçue : la page ne sonne plus, donc tous les minuteurs passent aux notifications.
 * Vrai aussi à l'ouverture : Android oublie les alarmes quand le téléphone redémarre.
 */
async function followPermission(notifications: PermissionState) {
  const isNew = notifications === 'granted' && permission.get() !== 'granted'
  permission.set(notifications === 'granted' ? 'granted' : 'denied')
  if (isNew) await program(cooking.get().timers)
}

/** L'étape et les textes changent quand la recette est modifiée. */
function isSame(a: Timer, b: Timer): boolean {
  const keys = ['id', 'endsAt', 'pausedAt', 'step', 'text', 'recipeTitle'] as const
  return keys.every((key) => a[key] === b[key])
}

function isRunning({ endsAt, pausedAt }: Timer): boolean {
  return pausedAt === undefined && endsAt > Date.now()
}

/** L'autorisation est demandée au premier minuteur, pas à l'ouverture. */
async function schedule(timers: Timer[]) {
  if (!timers.some(isRunning)) return
  const { notifications } = await Timers.requestPermissions()
  await followPermission(notifications)
  if (notifications === 'granted') await program(timers)
}

/** Sans risque si le minuteur est déjà programmé : même identifiant, l'alarme est remplacée. */
async function program(timers: Timer[]) {
  for (const { id, recipeId, recipeTitle, step, text, endsAt } of timers.filter(isRunning)) {
    await Timers.schedule({
      id,
      at: endsAt,
      title: `Étape ${step + 1} terminée`,
      text: `${recipeTitle} : ${text}`,
      recipeId,
      step,
    })
  }
}
