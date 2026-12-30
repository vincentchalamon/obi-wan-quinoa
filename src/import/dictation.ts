import { registerPlugin } from '@capacitor/core'
import { isNative } from '../app/native'
import { createValue } from '../app/store'
import type { Word } from './dictated'

/** Code natif : android/app/src/main/java/.../DictationPlugin.java */
const Dictation = registerPlugin<{
  isAvailable(): Promise<{ available: boolean }>
  /** `resumes` : à la suite de ce qui est déjà dit. Répond quand l'écoute est finie. */
  start(options: { resumes: boolean }): Promise<void>
  stop(): Promise<void>
  cancel(): Promise<void>
  addListener(event: 'level', listener: (sound: { level: number }) => void): Promise<{ remove(): void }>
  addListener(
    event: 'partial',
    listener: (heard: { text: string; at: number }) => void,
  ): Promise<{ remove(): void }>
  addListener(event: 'segment', listener: (heard: { words: Word[] }) => void): Promise<{ remove(): void }>
}>('Dictation')

/** Vrai dans l'APK, sur Android 14 et plus, avec le français installé. */
export const canDictate = createValue(false)

export async function setUpDictation() {
  if (!isNative) return
  await Dictation.isAvailable()
    .then(({ available }) => canDictate.set(available))
    .catch(console.error)
}

type Listener = {
  /** La force du son, tous les dixièmes de seconde. */
  onLevel: (level: number) => void
  /** Mots encore incertains. `at` : le moment où ils arrivent. */
  onPartial: (text: string, at: number) => void
  onWords: (words: Word[]) => void
  onEnd: (failure?: 'DENIED' | 'FAILED') => void
}

/** Écoute jusqu'à `stopDictation`. Renvoie de quoi annuler. */
export function dictate(resumes: boolean, { onLevel, onPartial, onWords, onEnd }: Listener): () => void {
  let active = true
  const handles = [
    Dictation.addListener('level', ({ level }) => active && onLevel(level)),
    Dictation.addListener('partial', ({ text, at }) => active && onPartial(text, at)),
    Dictation.addListener('segment', ({ words }) => active && onWords(words)),
  ]
  Dictation.start({ resumes }).then(
    () => active && onEnd(),
    ({ code }) => active && onEnd(code === 'DENIED' ? code : 'FAILED'),
  )
  return () => {
    active = false
    for (const handle of handles) handle.then((handle) => handle.remove())
    Dictation.cancel()
  }
}

export const stopDictation = () => Dictation.stop()
