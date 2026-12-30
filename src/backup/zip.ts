/*
 * Zip sans compression : les photos sont déjà compressées, et le texte est petit. Il s'ouvre partout, et chaque
 * fichier y porte une somme de contrôle : un fichier abîmé se voit.
 */

const LOCAL = 0x04034b50
const CENTRAL = 0x02014b50
const END = 0x06054b50
/** Noms en UTF-8. */
const UTF8 = 0x800

const TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  let rest = value
  for (let bit = 0; bit < 8; bit++) rest = rest & 1 ? 0xedb88320 ^ (rest >>> 1) : rest >>> 1
  return rest
})

function checksum(bytes: Uint8Array): number {
  let sum = -1
  for (const byte of bytes) sum = (TABLE[(sum ^ byte) & 255] ?? 0) ^ (sum >>> 8)
  return ~sum >>> 0
}

export async function zip(files: Map<string, Blob>): Promise<Blob> {
  const contents: BlobPart[] = []
  const directory: BlobPart[] = []
  let offset = 0
  let directorySize = 0
  for (const [path, file] of files) {
    const name = new TextEncoder().encode(path)
    const common = new DataView(new ArrayBuffer(26))
    common.setUint16(0, 20, true)
    common.setUint16(2, UTF8, true)
    // 1er janvier 1980 : une date nulle est refusée par certains logiciels.
    common.setUint16(8, 0x21, true)
    common.setUint32(10, checksum(new Uint8Array(await file.arrayBuffer())), true)
    common.setUint32(14, file.size, true)
    common.setUint32(18, file.size, true)
    common.setUint16(22, name.length, true)

    const local = new DataView(new ArrayBuffer(4))
    local.setUint32(0, LOCAL, true)
    contents.push(local.buffer, common.buffer, name, file)

    const start = new DataView(new ArrayBuffer(6))
    start.setUint32(0, CENTRAL, true)
    start.setUint16(4, 20, true)
    const end = new DataView(new ArrayBuffer(14))
    end.setUint32(10, offset, true)
    directory.push(start.buffer, common.buffer, end.buffer, name)

    offset += 30 + name.length + file.size
    directorySize += 46 + name.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, END, true)
  end.setUint16(8, files.size, true)
  end.setUint16(10, files.size, true)
  end.setUint32(12, directorySize, true)
  end.setUint32(16, offset, true)
  return new Blob([...contents, ...directory, end.buffer], { type: 'application/zip' })
}

/** Échoue si le fichier n'est pas un zip écrit par `zip`, ou s'il est abîmé. */
export async function unzip(file: Blob): Promise<Map<string, Blob>> {
  const end = new DataView(await file.slice(-22).arrayBuffer())
  if (end.getUint32(0, true) !== END) throw new Error('Pas un zip')
  const start = end.getUint32(16, true)
  const directory = await file.slice(start, start + end.getUint32(12, true)).arrayBuffer()
  const view = new DataView(directory)
  const files = new Map<string, Blob>()
  let at = 0
  for (let count = end.getUint16(10, true); count > 0; count--) {
    if (view.getUint32(at, true) !== CENTRAL || view.getUint16(at + 10, true) !== 0)
      throw new Error('Zip modifié')
    const size = view.getUint32(at + 24, true)
    const length = view.getUint16(at + 28, true)
    const name = new TextDecoder().decode(new Uint8Array(directory, at + 46, length))
    const from = view.getUint32(at + 42, true) + 30 + length
    const content = file.slice(from, from + size)
    if (checksum(new Uint8Array(await content.arrayBuffer())) !== view.getUint32(at + 16, true)) {
      throw new Error(`Abîmé : ${name}`)
    }
    files.set(name, content)
    at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return files
}
