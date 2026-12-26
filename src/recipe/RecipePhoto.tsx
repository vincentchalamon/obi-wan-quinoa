import type { RecipeSummary, RecipeType } from '../api/types'
import { TYPE_LABELS } from './labels'

const SWEET: RecipeType[] = ['DESSERT', 'BREAKFAST', 'SNACK', 'DRINK']

type Props = { recipe: Pick<RecipeSummary, 'image' | 'type'>; small?: boolean }

/** Remplit son parent. Sans photo : un aplat avec le type de plat. */
export function RecipePhoto({ recipe: { image, type }, small = false }: Props) {
  if (image) {
    return <img src={image} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
  }
  return (
    <span
      aria-hidden="true"
      className={`absolute inset-0 flex items-end font-extrabold font-title leading-none tracking-tight ${small ? 'p-2 text-[0.9375rem]' : 'p-3.5 text-2xl lg:text-[1.625rem]'} ${
        SWEET.includes(type) ? 'bg-sun text-ink' : 'bg-brand text-sun'
      }`}
    >
      <span className="min-w-0 hyphens-auto break-words">{TYPE_LABELS[type]}</span>
    </span>
  )
}
