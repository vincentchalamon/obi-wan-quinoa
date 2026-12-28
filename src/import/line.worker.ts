import { load, run } from './model'
import characters from './models/characters.txt?raw'
import quick from './models/quick-recognition.onnx?url'
import recognition from './models/recognition.onnx?url'
import { decode, type Pixels } from './textLines'

/* Lit une ligne. Plusieurs à la fois se partagent une page. */

/** Dans l'ordre des sorties des deux modèles : aucun, les caractères, l'espace. */
const CHARACTERS = ['', ...characters.split('\n'), ' ']
const SCALE = { mean: [0.5, 0.5, 0.5], deviation: [0.5, 0.5, 0.5] }

const sessions = { quick: load(quick), careful: load(recognition) }

/** `quick` : quatre fois plus rapide, deux fois plus de fautes. */
export type Reader = keyof typeof sessions

addEventListener('message', async ({ data }: MessageEvent<{ row: Pixels; reader: Reader }>) => {
  try {
    postMessage(decode(await run(await sessions[data.reader], data.row, SCALE), CHARACTERS))
  } catch (error) {
    postMessage({ error: String(error) })
  }
})
