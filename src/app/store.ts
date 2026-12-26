import { useSyncExternalStore } from 'react'

/** Valeur partagée entre les écrans. */
export function createValue<T>(initial: T) {
  const listeners = new Set<() => void>()
  let value = initial

  const get = () => value

  function set(next: T) {
    value = next
    for (const listener of listeners) listener()
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { get, set, subscribe, use: () => useSyncExternalStore(subscribe, get) }
}

/** Valeur gardée sur l'appareil (`localStorage`). */
export function createStore<T extends object>(key: string, initial: T) {
  const value = createValue(read())

  function read(): T {
    try {
      return { ...initial, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
    } catch {
      return initial
    }
  }

  function set(changes: Partial<T>) {
    const next = { ...value.get(), ...changes }
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Stockage plein : la valeur reste valable jusqu'à la fermeture.
    }
    value.set(next)
  }

  return { ...value, set }
}
