import { useEffect } from 'react'

/** Garde l'écran allumé. La WebView annule la demande dès que la page est masquée : on la renouvelle. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let active = true

    async function request() {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (!active) lock.release()
      } catch {
        // Non pris en charge, ou refusé (batterie faible) : l'écran suit les réglages de l'appareil.
      }
    }

    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', request)
      lock?.release()
    }
  }, [])
}
