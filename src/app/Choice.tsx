import type { ReactNode } from 'react'

type ChoiceProps = { checked: boolean; onChange: () => void; children: ReactNode }

/** Case à cocher en forme de puce. À placer dans un `fieldset`. */
export function Choice({ checked, onChange, children }: ChoiceProps) {
  return (
    <label className="relative flex min-h-11 max-w-full items-center rounded-full border-[1.5px] border-control bg-field px-4 font-semibold has-checked:border-accent has-checked:bg-accent has-checked:text-ground has-focus-visible:outline-3 has-focus-visible:outline-sun has-focus-visible:outline-offset-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      {checked && (
        <span aria-hidden="true" className="mr-1.5">
          ✓
        </span>
      )}
      <span className="min-w-0 hyphens-auto">{children}</span>
    </label>
  )
}
