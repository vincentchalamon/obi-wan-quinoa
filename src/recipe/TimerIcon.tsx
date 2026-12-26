export function TimerIcon({ className = 'size-5.5' }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <circle cx="12" cy="14" r="7.5" />
      <path d="M12 14V10M9.5 2.8h5M12 2.8v3.7" />
    </svg>
  )
}
