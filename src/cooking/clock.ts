import { useSyncExternalStore } from 'react'

let now = Date.now()
let interval: number | undefined
const listeners = new Set<() => void>()

/** L'heure, rafraîchie quatre fois par seconde tant que quelqu'un l'écoute. */
export const clock = {
  get: () => now,

  subscribe(listener: () => void) {
    listeners.add(listener)
    now = Date.now()
    interval ??= window.setInterval(() => {
      now = Date.now()
      for (const notify of listeners) notify()
    }, 250)
    return () => {
      listeners.delete(listener)
      if (listeners.size > 0) return
      window.clearInterval(interval)
      interval = undefined
    }
  },
}

const never = () => () => {}

/** `running` à faux : aucun rafraîchissement, donc aucun coût quand aucun minuteur ne tourne. */
export function useNow(running: boolean): number {
  return useSyncExternalStore(running ? clock.subscribe : never, clock.get)
}
