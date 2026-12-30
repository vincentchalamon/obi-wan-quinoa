import { Capacitor, type PluginListenerHandle, registerPlugin } from '@capacitor/core'
import { canDictate } from '../import/dictation'
import { isNative } from './native'

/** Raccourcis de l'icône, sur l'écran d'accueil d'Android. */
export type Shortcut = 'SHOPPING' | 'PHOTO' | 'FILE' | 'DICTATION'

/** Code natif : android/app/src/main/java/.../ShortcutsPlugin.java */
const Shortcuts = registerPlugin<{
  publish(options: { hasDictation: boolean }): Promise<void>
  pick(options: { isCamera: boolean }): Promise<{ files: { uri: string; type: string }[] }>
  addListener(event: 'launch', listener: (shortcut: { id: Shortcut }) => void): Promise<PluginListenerHandle>
}>('Shortcuts')

/** `isReady` : le téléphone a dit s'il sait dicter. */
export function setUpShortcuts(isReady: Promise<void>, onLaunch: (shortcut: Shortcut) => void) {
  if (!isNative) return
  Shortcuts.addListener('launch', ({ id }) => onLaunch(id))
  isReady.then(() => Shortcuts.publish({ hasDictation: canDictate.get() })).catch(console.error)
}

/** L'appareil photo, ou le choix de fichiers. Vide si l'utilisateur renonce. */
export async function pickFiles(isCamera: boolean): Promise<File[]> {
  const { files } = await Shortcuts.pick({ isCamera })
  return Promise.all(
    files.map(async ({ uri, type }) => {
      const response = await fetch(Capacitor.convertFileSrc(uri))
      if (!response.ok) throw new Error(`Fichier illisible : ${response.status}`)
      return new File([await response.blob()], '', { type })
    }),
  )
}
