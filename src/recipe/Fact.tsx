import type { ReactNode } from 'react'

const ICONS = {
  duration: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 7.5V12l3 2',
  calories:
    'M12.5 3c.4 3.4 5.5 5.3 5.5 10.8a6 6 0 0 1-12 0c0-2.4 1.1-3.9 2.4-5.1.2 1.6.8 2.5 1.8 3 0-3.2.6-6.2 2.3-8.7z',
  allergens:
    'M12 21V8M12 8c-1.9-1.3-1.9-3.3 0-5 1.9 1.7 1.9 3.7 0 5zM12 13c-3 0-4.4-1.5-4.5-4.2C10.3 8.9 11.9 10.3 12 13zM12 13c3 0 4.4-1.5 4.5-4.2C13.7 8.9 12.1 10.3 12 13zM12 18c-3 0-4.4-1.5-4.5-4.2 2.8.1 4.4 1.5 4.5 4.2zM12 18c3 0 4.4-1.5 4.5-4.2-2.8.1-4.4 1.5-4.5 4.2z',
  unknown:
    'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2.9-1.2 1.7M12 16.5v.01',
  cookware: 'M5 10.5h14V16a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2.5 12.5H5M19 12.5h2.5M4 7.5h16M12 7.5V5',
  oven: 'M5 3.5h14a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM4 8.5h16M7.5 6v.01M11 6v.01M7.5 12h9v5h-9z',
}

/** Une information de la fiche. Sur papier, le texte suffit. */
export function Fact({ icon, children }: { icon: keyof typeof ICONS; children: ReactNode }) {
  return (
    <li className="flex gap-2.5 print:block">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="mt-px size-[1.35em] shrink-0 text-brand-line print:hidden"
      >
        <path d={ICONS[icon]} />
      </svg>
      <div className="min-w-0">{children}</div>
    </li>
  )
}
