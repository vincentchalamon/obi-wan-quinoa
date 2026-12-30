import { type PluginListenerHandle, registerPlugin } from '@capacitor/core'
import { isNative } from '../app/native'
import { createValue } from '../app/store'

/** Code natif : android/app/src/main/java/.../VoicePlugin.java */
const Voice = registerPlugin<{
  isAvailable(): Promise<{ available: boolean }>
  listen(): Promise<{ text?: string }>
  stop(): Promise<void>
  cancel(): Promise<void>
  addListener(event: 'partial', listener: (heard: { text: string }) => void): Promise<PluginListenerHandle>
}>('Voice')

/** Vrai dans l'APK, si le téléphone a un service vocal. */
export const canListen = createValue(false)

export function setUpVoice() {
  if (!isNative) return
  Voice.isAvailable()
    .then(({ available }) => canListen.set(available))
    .catch(console.error)
}

export type Heard =
  | { type: 'partial'; text: string }
  /** `text` : vide si rien n'est entendu, absent si l'écoute est annulée. */
  | { type: 'final'; text?: string }
  | { type: 'failure'; failure: 'DENIED' | 'FAILED' }

/** Écoute une phrase, jusqu'au silence. Renvoie de quoi annuler. */
export function listen(onHeard: (heard: Heard) => void): () => void {
  let active = true
  const tell = (heard: Heard) => active && onHeard(heard)

  const partial = Voice.addListener('partial', ({ text }) => tell({ type: 'partial', text }))
  Voice.listen().then(
    ({ text }) => tell({ type: 'final', text }),
    ({ code }) => tell({ type: 'failure', failure: code === 'DENIED' ? code : 'FAILED' }),
  )
  return () => {
    active = false
    partial.then((handle) => handle.remove())
    Voice.cancel()
  }
}

/** Arrête d'écouter, et garde ce qui a été dit. */
export function stopListening() {
  Voice.stop()
}
