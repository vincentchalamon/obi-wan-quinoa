import { registerPlugin } from '@capacitor/core'
import { listMine } from '../api/mine'
import { isNative } from '../app/native'
import { isIPhone } from '../app/pwa'
import { favorites } from '../favorites/favorites'
import { products } from '../recipe/products'
import { settings } from '../settings/settings'
import { nameBackup, writeBackup } from './backup'
import { recordBackup } from './reminder'

/** Code natif : android/app/src/main/java/.../BackupPlugin.java */
const BackupFile = registerPlugin<{
  /** Demande où l'enregistrer. */
  create(options: { name: string }): Promise<{ isChosen: boolean }>
  /** `data` : la suite du fichier, en base64. */
  write(options: { data: string }): Promise<void>
  close(): Promise<void>
  /** L'écriture a échoué : rien ne reste. */
  abort(): Promise<void>
}>('BackupFile')

/** Multiple de 3 : les morceaux en base64 se suivent. */
const CHUNK = 3 * 256 * 1024

/** Rien si l'utilisateur y renonce. Échoue si l'écriture échoue. */
export async function saveBackup(): Promise<boolean> {
  const { units, theme, engine } = settings.get()
  const file = await writeBackup({
    createdAt: Date.now(),
    recipes: listMine(),
    answers: products.get().answers,
    favorites: favorites.get().recipes,
    units,
    theme,
    engine,
  })
  const name = nameBackup(new Date())
  const isSaved = isNative ? await writeNative(file, name) : await give(file, name)
  if (isSaved) recordBackup()
  return isSaved
}

async function writeNative(file: Blob, name: string): Promise<boolean> {
  const { isChosen } = await BackupFile.create({ name })
  if (!isChosen) return false
  try {
    for (let start = 0; start < file.size; start += CHUNK) {
      await BackupFile.write({ data: await toBase64(file.slice(start, start + CHUNK)) })
    }
    await BackupFile.close()
    return true
  } catch (error) {
    await BackupFile.abort().catch(console.error)
    throw error
  }
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** Navigateur. Rien ne dit si un téléchargement a été gardé. */
async function give(file: Blob, name: string): Promise<boolean> {
  const files = [new File([file], name, { type: file.type })]
  // Sur iPhone, un téléchargement sortirait de l'application installée. Chrome, lui, refuse de partager un zip.
  if (isIPhone && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files })
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false
      throw error
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  return true
}
