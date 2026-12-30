import { CameraIcon } from '../fridge/CameraIcon'

type Props = { foods: string[]; onRemove: () => void }

/** Les produits du frigo, sur la liste et dans les filtres. L'appareil photo dit d'où ils viennent. */
export function FoodsChip({ foods, onRemove }: Props) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-sun bg-sun px-3.5 font-semibold text-[0.9375rem] text-ink md:min-h-12 md:px-5 md:text-base"
    >
      <CameraIcon className="size-5 shrink-0" />
      <span className="sr-only">Dans mon frigo : </span>
      <span className="first-letter:uppercase">
        {foods.length > 2 ? `${foods.length} produits` : foods.join(', ')}
      </span>
      <span aria-hidden="true">×</span>
      <span className="sr-only">, retirer ces produits</span>
    </button>
  )
}
