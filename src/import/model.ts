import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import type { Pixels } from './textLines'

env.wasm.wasmPaths = { wasm }
env.wasm.numThreads = 1

/** Moyenne et écart des couleurs, dans l'ordre bleu, vert, rouge attendu par les modèles. */
export type Scale = { mean: number[]; deviation: number[] }

export const load = (model: string) => InferenceSession.create(model)

export async function run(session: InferenceSession, { width, height, data }: Pixels, scale: Scale) {
  const size = width * height
  const values = new Float32Array(3 * size)
  for (let channel = 0; channel < 3; channel++) {
    const mean = scale.mean[channel] ?? 0
    const deviation = scale.deviation[channel] ?? 1
    for (let point = 0; point < size; point++)
      values[channel * size + point] = ((data[point * 4 + 2 - channel] ?? 0) / 255 - mean) / deviation
  }
  const [input = ''] = session.inputNames
  const [output = ''] = session.outputNames
  const results = await session.run({ [input]: new Tensor('float32', values, [1, 3, height, width]) })
  return results[output]?.data as Float32Array
}
