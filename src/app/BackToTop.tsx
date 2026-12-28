import { useEffect, useState } from 'react'

export function scrollToTop() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
}

/** Bouton rond, après `screens` écrans de défilement. */
export function BackToTop({ screens }: { screens: number }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const update = () => setVisible(window.scrollY > screens * window.innerHeight)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [screens])

  if (!visible) return null

  return (
    <button
      type="button"
      aria-label="Revenir en haut"
      onClick={() => {
        scrollToTop()
        document.querySelector('h1')?.focus({ preventScroll: true })
      }}
      className="flex size-14 items-center justify-center rounded-full bg-accent text-ground shadow-float"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="size-6.5"
      >
        <path d="M12 20V5M5.5 11.5L12 5l6.5 6.5" />
      </svg>
    </button>
  )
}
