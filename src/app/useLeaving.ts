import { useRef, useState } from 'react'
import { useBlocker, useLocation, useNavigate } from 'react-router'

/**
 * Quitter une page demande un accord, par la croix comme par le retour, si `isNeeded` : ce qui serait perdu.
 * `parent` : où aller si on n'en vient pas.
 */
export function useLeaving(parent: string, isNeeded = () => false) {
  const [isAsking, setAsking] = useState(false)
  const isAllowed = useRef(false)
  const { state } = useLocation()
  const navigate = useNavigate()
  const blocker = useBlocker(
    ({ historyAction, currentLocation, nextLocation }) =>
      historyAction === 'POP' &&
      currentLocation.pathname !== nextLocation.pathname &&
      !isAllowed.current &&
      isNeeded(),
  )

  function leave() {
    // Un double appui reculerait de deux pages.
    if (isAllowed.current) return
    isAllowed.current = true
    if (blocker.state === 'blocked') blocker.proceed()
    else if (state?.fromParent) navigate(-1)
    else navigate(parent, { replace: true, viewTransition: true })
  }

  return {
    leave,
    isAsking: isAsking || blocker.state === 'blocked',
    /** Croix : sans rien à perdre, la page se ferme. */
    ask() {
      if (isNeeded()) setAsking(true)
      else leave()
    },
    stay() {
      setAsking(false)
      blocker.reset?.()
    },
    /** Plus rien à perdre : enregistré, abandonné ou supprimé. */
    allow() {
      isAllowed.current = true
    },
  }
}
