import { type PluginListenerHandle, registerPlugin } from '@capacitor/core'
import { isNative } from '../app/native'
import { createValue } from '../app/store'
import characters from '../import/models/characters.txt?url&no-inline'
import finder from '../import/models/detection.onnx?url'
import reader from '../import/models/recognition.onnx?url'
import { settings } from '../settings/settings'
import type { View } from './decide'

type Status = {
  /** Faux sur un téléphone trop ancien, ou avec trop peu de mémoire. */
  isAvailable: boolean
  /** Les modèles sont sur le téléphone. */
  isReady: boolean
  /** Ce qu'il y a à télécharger, en octets. */
  size: number
}
/** `box` : gauche, haut, largeur, hauteur. */
export type Food = Omit<View, 'others'> & { box: [number, number, number, number] }
/** Des adresses de fichiers, qu'Android ouvre lui-même : jamais un fichier intégré au code (`no-inline`). */
type Look = { image: string; isWhole: boolean; finder: string; reader: string; characters: string }

/** Code natif : android/app/src/main/java/.../FridgePlugin.java */
const Fridge = registerPlugin<{
  getStatus(): Promise<Status>
  download(): Promise<void>
  stop(): Promise<void>
  clear(): Promise<void>
  look(options: Look): Promise<{ foods: Food[] }>
  addListener(event: 'download', listener: (progress: { percent: number }) => void): Promise<unknown>
  addListener(
    event: 'look',
    listener: (progress: { food: number; foods: number }) => void,
  ): Promise<PluginListenerHandle>
}>('Fridge')

export const engine = createValue<Status>({ isAvailable: false, isReady: false, size: 0 })

export type DownloadFailure = 'OFFLINE' | 'FULL' | 'FAILED' | 'STOPPED'
export const download = createValue<{ percent: number } | { failure: DownloadFailure } | undefined>(undefined)

export function setUpFridge() {
  if (!isNative) return
  Fridge.getStatus()
    .then((status) => {
      // Des réglages repris d'un autre téléphone.
      if (!status.isAvailable) settings.set({ fridge: false })
      const isOn = settings.get().fridge
      engine.set({ ...status, isReady: status.isReady && isOn })
      // Désactivée : la place est rendue. Pas aussitôt, un appui de trop ferait tout retélécharger.
      if (status.isAvailable && !isOn) return Fridge.clear()
    })
    .catch(console.error)
  Fridge.addListener('download', ({ percent }) => {
    const current = download.get()
    if (current && 'percent' in current) download.set({ percent })
  }).catch(console.error)
}

/** Reprend où il s'était arrêté. */
export async function startDownload() {
  download.set({ percent: 0 })
  try {
    await Fridge.download()
    engine.set({ ...engine.get(), isReady: true })
    download.set(undefined)
  } catch (error) {
    const { code } = error as { code?: string }
    const isKnown = code === 'OFFLINE' || code === 'FULL' || code === 'STOPPED'
    download.set({ failure: isKnown ? code : 'FAILED' })
  }
}

export const stopDownload = () => Fridge.stop()

/** `image` : un JPEG en base64. `isWhole` : la photo ne montre qu'un produit. */
export async function look(
  image: string,
  isWhole: boolean,
  onProgress: (progress: { food: number; foods: number }) => void,
): Promise<Food[]> {
  const progress = await Fridge.addListener('look', onProgress)
  try {
    return (await Fridge.look({ image, isWhole, finder, reader, characters })).foods
  } finally {
    progress.remove()
  }
}
