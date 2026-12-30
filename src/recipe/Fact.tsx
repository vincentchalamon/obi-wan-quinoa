import type { ReactNode } from 'react'

const ICONS = {
  duration: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5V12l3 2',
  calories:
    'M12.5 3c.4 3.4 5.5 5.3 5.5 10.8a6 6 0 0 1-12 0c0-2.4 1.1-3.9 2.4-5.1.2 1.6.8 2.5 1.8 3 0-3.2.6-6.2 2.3-8.7z',
  allergens: 'M12 4 2.8 19.5h18.4zM12 10v4.5M12 17v.01',
  unknown:
    'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2.9-1.2 1.7M12 16.5v.01',
  cookware: 'M5 10.5h14V16a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2.5 12.5H5M19 12.5h2.5M4 7.5h16M12 7.5V5',
  oven: 'M5 3.5h14a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM4 8.5h16M7.5 6v.01M11 6v.01M7.5 12h9v5h-9z',
}

export function Icon({ name, className }: { name: keyof typeof ICONS; className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={ICONS[name]} />
    </svg>
  )
}

type Props = { icon: keyof typeof ICONS; label?: string; children: ReactNode }

/** Une information de la fiche. `label` : à l'écran, le picto le remplace. Il reste lu à voix haute, et imprimé. */
export function Fact({ icon, label, children }: Props) {
  return (
    <li className="flex gap-2.5 print:block">
      <Icon name={icon} className="mt-px size-[1.35em] text-brand-line print:hidden" />
      <div className="min-w-0">
        {label ? (
          <>
            <span className="sr-only print:not-sr-only">{label} : </span>
            <span className="inline-block first-letter:uppercase print:inline print:first-letter:normal-case">
              {children}
            </span>
          </>
        ) : (
          children
        )}
      </div>
    </li>
  )
}
