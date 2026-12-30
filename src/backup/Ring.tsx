/** Une attente. Le texte à côté la dit. */
export function Ring({ className = 'size-6 border-3' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 animate-spin rounded-full border-current/30 border-t-current ${className}`}
    />
  )
}
