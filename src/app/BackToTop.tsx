import { useEffect, useState } from 'react'

export function scrollToTop() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
}

/** Bouton rond, après deux écrans de défilement. */
export function BackToTop() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const update = () => setVisible(window.scrollY > 2 * window.innerHeight)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  if (!visible) return null

  return (
    <button
      type="button"
      aria-label="Revenir en haut de la liste"
      onClick={() => {
        scrollToTop()
        document.querySelector('h1')?.focus({ preventScroll: true })
      }}
      className="absolute right-4 bottom-full mb-4 flex size-14 items-center justify-center rounded-full border-2 border-ground bg-accent text-ground"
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
