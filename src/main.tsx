import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { loadMine } from './api/mine'
import { setUpNative } from './app/native'
import { setUpPwa } from './app/pwa'
import { createRouter } from './app/router'
import { setUpAlarm } from './cooking/alarm'
import { prune } from './cooking/cooking'
import { setUpNotifications } from './cooking/notifications'
import { keepOpenRecipe, openStep } from './cooking/openStep'
import { cook } from './cooking/state'
import { setUpFridge } from './fridge/engine'
import { setUpDictation } from './import/dictation'
import { setUpShare } from './import/share'
import { importing, loadDraft, receiveText } from './import/state'
import { setUpVoice } from './recipe/voice'
import { followTheme } from './settings/settings'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root est absent de index.html')

followTheme()
setUpNative()
setUpVoice()
setUpDictation()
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

  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
})
