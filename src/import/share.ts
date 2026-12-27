import { type PluginListenerHandle, registerPlugin } from '@capacitor/core'
import { isNative } from '../app/native'

/** Code natif : android/app/src/main/java/.../SharePlugin.java */
const SharedText = registerPlugin<{
  addListener(event: 'receive', listener: (shared: { text: string }) => void): Promise<PluginListenerHandle>
}>('SharedText')

/** Menu "Partager" d'une autre application. */
export function setUpShare(onReceive: (text: string) => void) {
  if (isNative) SharedText.addListener('receive', ({ text }) => onReceive(text))
}
