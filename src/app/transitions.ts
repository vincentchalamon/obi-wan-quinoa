import type { createBrowserRouter } from 'react-router'

let drawnByBrowser = false

// Dès l'import, donc avant la création du routeur : il écoute le même événement, et le premier inscrit passe devant.
window.addEventListener('popstate', (event) => {
  drawnByBrowser = event.hasUAVisualTransition
})

/**
 * Sens du changement de page, lu par `styles.css` : `forward`, `back`, ou `none` si le navigateur l'a déjà
 * animé lui-même (geste retour de l'iPhone).
 */
export function followDirection(router: ReturnType<typeof createBrowserRouter>) {
  let current = router.state.location

  router.subscribe(({ location, historyAction }) => {
    if (location === current) return
    // L'adresse d'une page commence par celle de sa parente : "/" pour toutes, la fiche pour son mode cuisine.
    const parent = location.pathname.replace(/\/?$/, '/')
    const back = historyAction === 'POP' || `${current.pathname}/`.startsWith(parent)
    document.documentElement.dataset.motion = drawnByBrowser ? 'none' : back ? 'back' : 'forward'
    drawnByBrowser = false
    current = location
  })
}
