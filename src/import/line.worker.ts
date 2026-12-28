import { load, run } from './model'
import characters from './models/characters.txt?raw'
import recognition from './models/recognition.onnx?url'
import { decode, type Pixels } from './textLines'

/* Lit une ligne. Plusieurs à la fois se partagent une page. */

/** Dans l'ordre des sorties du modèle : aucun, les caractères, l'espace. */
const CHARACTERS = ['', ...characters.split('\n'), ' ']
const SCALE = { mean: [0.5, 0.5, 0.5], deviation: [0.5, 0.5, 0.5] }

const session = load(recognition)

addEventListener('message', async ({ data }: MessageEvent<Pixels>) => {
  try {
    postMessage(decode(await run(await session, data, SCALE), CHARACTERS))
  } catch (error) {
    postMessage({ error: String(error) })
  }
})
