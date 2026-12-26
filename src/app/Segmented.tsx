type Props<T extends string> = {
  name: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}

/** Quelques choix courts sur une rangée, un seul actif. À placer dans un `fieldset` : c'est lui qui le nomme. */
export function Segmented<T extends string>({ name, options, value, onChange }: Props<T>) {
  return (
    <div className="flex flex-wrap gap-1 rounded-[1.75rem] border-[1.5px] border-control bg-field p-1">
      {options.map((option) => (
        <label
          key={option.value}
          className="relative flex min-h-11 flex-[1_1_6rem] items-center justify-center rounded-full px-2 text-center font-semibold has-checked:bg-accent has-checked:text-ground has-focus-visible:outline-3 has-focus-visible:outline-sun has-focus-visible:outline-offset-2"
        >
          <input
            type="radio"
            name={name}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
          {option.value === value && (
            <span aria-hidden="true" className="mr-1.5">
              ✓
            </span>
          )}
          {option.label}
        </label>
      ))}
    </div>
  )
}
