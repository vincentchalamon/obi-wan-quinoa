import type { RecipeSummary } from '../api/types'
import { IconButton } from '../app/IconButton'
import { favorites, toggleFavorite } from './favorites'

type Props = { recipe: Pick<RecipeSummary, 'id' | 'title'>; small?: boolean }

export function FavoriteButton({ recipe: { id, title }, small }: Props) {
  const isFavorite = favorites.use().recipes.includes(id)

  return (
    <IconButton
      label={isFavorite ? `Retirer ${title} des favoris` : `Ajouter ${title} aux favoris`}
      filled={isFavorite}
      small={small}
      path="M12 3.4l2.65 5.4 5.95.87-4.3 4.2 1.02 5.93L12 17l-5.32 2.8 1.02-5.93-4.3-4.2 5.95-.87z"
      onClick={() => toggleFavorite(id)}
    />
  )
}
