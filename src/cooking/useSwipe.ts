import { type PointerEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

/** Bande laissée au geste retour d'iOS et d'Android, en pixels. */
const EDGE = 28
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

type Swipe = { x: number; y: number; moving: boolean }
type Options = { onPrevious?: () => void; onNext?: () => void }

/**
 * Glisser à l'horizontale vers l'élément voisin. Le contenu suit le doigt ; sans voisin (`undefined`), il résiste
 * et revient. L'élément doit porter `touch-pan-y` : le défilement vertical reste au navigateur.
 */
export function useSwipe({ onPrevious, onNext }: Options) {
  const swipe = useRef<Swipe>(undefined)
  const [swiping, setSwiping] = useState(false)

  const target = (distance: number) => (distance < 0 ? onNext : onPrevious)

  async function settle(element: HTMLElement, distance: number) {
    swipe.current = undefined
    const action = Math.abs(distance) > 70 ? target(distance) : undefined
    const width = element.parentElement?.clientWidth ?? 0
    const end = action ? `translateX(${Math.sign(distance) * width}px)` : 'none'
    const start = element.style.transform
    // Posée d'avance : l'étape sortie reste dehors entre la fin de l'animation et l'affichage de la nouvelle.
    element.style.transform = end
    if (!reduced.matches) {
      const frames = [{ transform: start }, { transform: end }]
      await element.animate(frames, { duration: 180, easing: 'ease-out' }).finished
    }
    flushSync(() => {
      action?.()
      setSwiping(false)
    })
    element.style.transform = ''
  }

  return {
    swiping,
    handlers: {
      onPointerDown({ clientX, clientY, pointerType, isPrimary }: PointerEvent<HTMLElement>) {
        const onEdge = clientX < EDGE || clientX > window.innerWidth - EDGE
        if (pointerType !== 'touch' || !isPrimary || onEdge || swiping) return
        swipe.current = { x: clientX, y: clientY, moving: false }
      },
      onPointerMove({ clientX, clientY, currentTarget }: PointerEvent<HTMLElement>) {
        const { current } = swipe
        if (!current) return
        const distance = clientX - current.x
        if (!current.moving) {
          if (Math.abs(distance) < 12 || Math.abs(distance) < 1.5 * Math.abs(clientY - current.y)) return
          current.moving = true
          setSwiping(true)
        }
        currentTarget.style.transform = `translateX(${target(distance) ? distance : distance / 5}px)`
      },
      onPointerUp({ clientX, currentTarget }: PointerEvent<HTMLElement>) {
        if (swipe.current?.moving) settle(currentTarget, clientX - swipe.current.x)
        swipe.current = undefined
      },
      onPointerCancel({ currentTarget }: PointerEvent<HTMLElement>) {
        if (swipe.current?.moving) settle(currentTarget, 0)
        swipe.current = undefined
      },
    },
  }
}
