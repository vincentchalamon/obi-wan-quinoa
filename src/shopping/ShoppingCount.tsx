import { toRows } from './shopping'
import { shopping } from './state'

export function describeCount(count: number): string {
  return `${count} ${count > 1 ? 'articles' : 'article'} à prendre`
}

/** Lignes de la liste qui restent à prendre. */
export function useShoppingCount(): number {
  return toRows(shopping.use().items.filter(({ checked, dropped }) => !checked && !dropped)).length
}

/** Nom du lien dans la navigation, avec ce qu'il reste à prendre. */
export function ShoppingCount({ label }: { label: string }) {
  const count = useShoppingCount()
  if (count === 0) return label

  return (
    <span className="relative">
      {label}
      <span
        aria-hidden="true"
        className="absolute bottom-[55%] left-[calc(100%-0.25em)] min-w-[1.6em] rounded-full bg-sun px-[0.35em] text-center font-bold text-[0.8125em] text-ink leading-[1.6]"
      >
        {count}
      </span>
      <span className="sr-only">{describeCount(count)}</span>
    </span>
  )
}
