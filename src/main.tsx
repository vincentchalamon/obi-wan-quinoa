import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { loadMine } from './api/mine'
import { setUpNative } from './app/native'
import { setUpPwa } from './app/pwa'
import { createRouter } from './app/router'
import { pickFiles, setUpShortcuts } from './app/shortcuts'
import { setUpAlarm } from './cooking/alarm'
import { prune } from './cooking/cooking'
import { setUpNotifications } from './cooking/notifications'
import { keepOpenRecipe, openStep } from './cooking/openStep'
import { cook } from './cooking/state'
import { setUpFridge } from './fridge/engine'
import { setUpDictation } from './import/dictation'
import { setUpShare } from './import/share'
import { importFiles, importing, loadDraft, receiveText } from './import/state'
import { setUpVoice } from './recipe/voice'
import { followTheme } from './settings/settings'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root est absent de index.html')

followTheme()
setUpNative()
setUpVoice()
const isDictationReady = setUpDictation()
setUpPwa()

cook(prune)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') cook(prune)
})
setUpAlarm()

Promise.all([loadMine(), loadDraft(), setUpFridge()]).then(() => {
  const router = createRouter()
  setUpNotifications((recipeId, step) => {
    openStep(router.navigate, router.state.location, recipeId, step)
  })
  setUpShare((text) => {
    const { pathname } = router.state.location
    keepOpenRecipe(router.state.location)
    receiveText(text)
    // Une dictée en cours continue.
    const current = importing.get()
    const isDictating = pathname === '/dictate' && current?.status === 'READY'
    if (pathname !== '/import' && !isDictating)
      router.navigate('/import', { state: { fromParent: pathname === '/' }, viewTransition: true })
  })

  setUpShortcuts(isDictationReady, async (shortcut) => {
    const open = (page: string) => {
      const { location } = router.state
      if (location.pathname === page) return
      keepOpenRecipe(location)
      const fromParent = page === '/shopping' || location.pathname === '/'
      router.navigate(page, { state: { fromParent }, viewTransition: true })
    }
    if (shortcut === 'SHOPPING') return open('/shopping')
    // Un seul import à la fois : celui qui attend passe d'abord. Une dictée en cours continue.
    // Après un échec, rien n'est à perdre : le nouvel import le remplace.
    const status = importing.get()?.status
    if (status === 'READY' || status === 'SEVERAL' || status === 'READING')
      return router.state.location.pathname !== '/dictate' && open('/import')
    if (shortcut === 'DICTATION') return open('/dictate')
    try {
      const files = await pickFiles(shortcut === 'PHOTO')
      if (files.length === 0) return
      importFiles(files)
    } catch (error) {
      // Un fichier resté sur Drive, sans connexion.
      console.error(error)
      importing.set({ status: 'UNREAD', reason: 'CRASHED' })
    }
    open('/import')
  })

  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
})
