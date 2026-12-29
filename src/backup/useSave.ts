import { useRef, useState } from 'react'
import { saveBackup } from './file'

export const SLOW = 500

/** `BUSY` : seulement si c'est long, un anneau aussitôt disparu ferait clignoter l'écran. */
export function useSave() {
  const [status, setStatus] = useState<'BUSY' | 'FAILED'>()
  const isSaving = useRef(false)

  async function save() {
    if (isSaving.current) return false
    isSaving.current = true
    setStatus(undefined)
    const timer = window.setTimeout(setStatus, SLOW, 'BUSY')
    try {
      const isSaved = await saveBackup()
      setStatus(undefined)
      return isSaved
    } catch (error) {
      console.error(error)
      setStatus('FAILED')
      return false
    } finally {
      window.clearTimeout(timer)
      isSaving.current = false
    }
  }

  return { save, isBusy: status === 'BUSY', hasFailed: status === 'FAILED' }
}
