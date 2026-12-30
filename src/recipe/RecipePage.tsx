import type { ReactNode } from 'react'
import {
  data,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunctionArgs,
  useLoaderData,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router'
import { findRecipe, mine } from '../api/recipes'
import type { Ingredient, Recipe, Step } from '../api/types'
import { BackLink } from '../app/BackLink'
import { IconButton } from '../app/IconButton'
import { printPage } from '../app/native'
import { PageTitle } from '../app/PageTitle'
import { formatClock } from '../cooking/formatClock'
import { abandoned, abandonRecipe, cooking, launchTimer, undoAbandon, useStepTimer } from '../cooking/state'
import { UndoDelay } from '../cooking/UndoDelay'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { UnknownProduct } from '../import/ContentsQuestion'
import { describeSite } from '../import/link'
import { mentionsQuantity } from '../import/steps'
import { settings } from '../settings/settings'
import { AddToShopping } from '../shopping/AddToShopping'
import { DurationFact } from './DurationFact'
import { formatDuration, parseDuration } from './duration'
import { Fact } from './Fact'
import { describeAllergens, describeDiets, TYPE_LABELS } from './labels'
import { PhotoCredit } from './PhotoCredit'
import { formatQuantity, formatTemperature, formatText, scale, splitDurations } from './quantity'
import { CookLink, RecipeTopBar } from './RecipeBars'
import { MineBadge } from './RecipeCard'
import { RecipePhoto } from './RecipePhoto'
import { formatServings, MAX_SERVINGS, useServings } from './servings'
import { TimerIcon } from './TimerIcon'

export function recipeLoader({ params: { id = '' } }: LoaderFunctionArgs): Recipe {
  const recipe = findRecipe(id)
  if (!recipe) throw data(null, { status: 404 })
  return recipe
}

/** Changer le nombre de portions ne recharge pas la recette. */
export function recipeShouldRevalidate({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname !== nextUrl.pathname
}

export function RecipePage() {
  const { id } = useLoaderData<typeof recipeLoader>()
  const { state } = useLocation()
  const navigate = useNavigate()
  // Une réponse sur un produit inconnu change ses allergènes.
  mine.use()
  const recipe = findRecipe(id)
  if (!recipe) return null
  const back = state?.fromFavorites
    ? { to: '/favorites', name: 'Favoris', label: 'Retour aux favoris' }
    : state?.fromShopping
      ? { to: '/shopping', name: 'Courses', label: 'Retour aux courses' }
      : { to: '/', name: 'Toutes les recettes', label: 'Retour aux recettes' }

  return (
    <RecipeView
      recipe={recipe}
      top={
        <>
          <RecipeTopBar key={id} recipe={recipe} back={back} />
          <div className="flex items-center justify-between gap-3">
            <BackLink to={back.to}>{back.name}</BackLink>
            <div className="flex shrink-0 gap-2">
              <FavoriteButton recipe={recipe} small />
              <IconButton
                small
                label="Enregistrer en PDF"
                path="M12 4v11m-5-5 5 5 5-5M5 20h14"
                onClick={() => printPage(recipe.title)}
              />
              {recipe.mine && (
                <IconButton
                  small
                  label="Modifier"
                  path="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19zM14 6.5l3.5 3.5"
                  onClick={() =>
                    navigate(`/recipes/${id}/edit`, {
                      state: { fromParent: true, fromList: !!state?.fromParent },
                      viewTransition: true,
                    })
                  }
                />
              )}
            </div>
          </div>
        </>
      }
      actions={<CookActions key={id} recipe={recipe} />}
    />
  )
}

type ViewProps = {
  recipe: Recipe
  /** Au-dessus du titre. */
  top: ReactNode
  /** Absentes : recette pas encore enregistrée. Ni portions, ni courses, ni minuteurs. */
  actions?: ReactNode
}

export function RecipeView({ recipe, top, actions }: ViewProps) {
  const { units } = settings.use()
  const { servings } = useServings(recipe)
  const { title, type, diets, duration, calories, cookware, ovenTemperature, steps, tips, photo } = recipe
  const allergens = describeAllergens(recipe)
  const isSaved = !!actions

  return (
    <main className="lg:grid lg:grid-cols-[minmax(0,58fr)_minmax(0,70fr)]">
      <PageTitle>{title}</PageTitle>
      <div className="relative h-[min(20.25rem,38dvh)] lg:h-auto lg:min-h-150 print:float-right print:mb-5 print:ml-6 print:h-[4.5cm] print:min-h-0 print:w-[6cm] print:overflow-hidden print:rounded-lg">
        <RecipePhoto recipe={recipe} />
        {/* La photo passe sous l'heure et la batterie : un voile les garde lisibles. */}
        <div className="absolute inset-x-0 top-0 h-(--safe-top) bg-ink/60 print:hidden" />
      </div>
      <header className="flex flex-col justify-between gap-7 bg-brand px-4 py-6 text-white md:px-16 lg:py-10 print:bg-transparent print:p-0 print:text-text">
        <div className="print:hidden">{top}</div>
        <div className="flex flex-col gap-4.5 print:gap-3">
          <p className="font-semibold text-lg text-sun print:text-accent">
            {[TYPE_LABELS[type], ...describeDiets(diets)].join(', ')}
          </p>
          <h1
            tabIndex={-1}
            className="text-balance break-words font-extrabold font-title text-[clamp(2.75rem,6.2vw,5.25rem)] leading-[0.95] tracking-tight outline-none print:order-first print:text-[2.25rem]"
          >
            {title}
          </h1>
          {recipe.mine && isSaved && (
            <p className="flex print:hidden">
              <MineBadge />
            </p>
          )}
          <ul className="flex flex-col gap-1 text-brand-muted text-lg leading-snug print:block print:text-text">
            {/* À l'écran, les portions sont au-dessus des ingrédients. */}
            <li className="hidden print:list-item">{formatServings(servings)}</li>
            {duration && (
              <Fact icon="duration">
                <DurationFact recipe={recipe} />
              </Fact>
            )}
            {calories && <Fact icon="calories">{calories} kcal par portion</Fact>}
            <Fact icon="allergens" label={allergens.label}>
              {allergens.text}
            </Fact>
            {recipe.mine && recipe.mine.unknown.length > 0 && (
              <Fact icon="unknown">
                <span className="flex flex-wrap items-center gap-x-3">
                  À vérifier :
                  {recipe.mine.unknown.map((product) => (
                    <UnknownProduct key={product} product={product} />
                  ))}
                </span>
              </Fact>
            )}
            {cookware && (
              <Fact icon="cookware" label="Contenant">
                {cookware}
              </Fact>
            )}
            {ovenTemperature && (
              <Fact icon="oven" label="Four">
                {formatTemperature(ovenTemperature, units)}
              </Fact>
            )}
          </ul>
          {recipe.mine && (
            <p className="text-brand-muted text-sm print:text-text">
              Allergènes et régimes sont déduits des ingrédients : vérifiez les étiquettes.
            </p>
          )}
          {actions && <div className="flex flex-wrap items-center gap-3 print:hidden">{actions}</div>}
        </div>
      </header>
      <Ingredients recipe={recipe} isSaved={isSaved} />
      <section
        aria-labelledby="steps"
        className="flex flex-col gap-6 px-4 py-9 md:px-16 lg:py-11 print:gap-3 print:p-0 print:pt-5"
      >
        <h2 id="steps" className="font-extrabold font-title text-[2.125rem] leading-none">
          Préparation
        </h2>
        <ol className="flex flex-col gap-6 text-lg print:gap-2">
          {steps.map((step, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: les étapes n'ont pas d'identifiant et ne changent pas d'ordre
            <StepRow key={index} recipe={recipe} step={step} index={index} isSaved={isSaved} />
          ))}
        </ol>
        {tips && (
          <>
            <h2 className="mt-3 print:mt-1 font-extrabold font-title text-[2.125rem] leading-none">
              Conseils
            </h2>
            {/* Sur papier, l'écart sépare les paragraphes : c'est ce qui les distingue à l'import du PDF. */}
            <div className="flex flex-col gap-1 text-lg print:block print:space-y-2">
              {tips.split('\n').map((tip, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: les conseils ne changent pas d'ordre
                <p key={index} className="print:break-inside-avoid">
                  {formatText(tip, units)}
                </p>
              ))}
            </div>
          </>
        )}
        <div className="flex break-inside-avoid break-before-avoid justify-between gap-4">
          {photo && <PhotoCredit photo={photo} />}
          {recipe.mine?.source && (
            <p className="mt-3 text-[0.9375rem] text-muted">
              Source :{' '}
              <a href={recipe.mine.source} target="_blank" rel="noreferrer" className="underline">
                {describeSite(recipe.mine.source)}
              </a>
            </p>
          )}
          <p className="mt-3 hidden shrink-0 text-[0.9375rem] text-muted print:block">Obi-Wan Quinoa</p>
        </div>
      </section>
    </main>
  )
}

function CookActions({ recipe: { id } }: { recipe: Recipe }) {
  const session = cooking.use().sessions[id]
  const last = abandoned.use()
  const canUndo = last?.recipeId === id && !session

  return (
    <>
      <CookLink id={id} className="hidden min-h-13 self-start px-6.5 text-[1.0625rem] md:flex" />
      {/* Le même bouton abandonne et annule : le focus n'est pas perdu. */}
      {(session || canUndo) && (
        <button
          type="button"
          onClick={() => (session ? abandonRecipe(id) : undoAbandon())}
          data-undo={canUndo || undefined}
          className="relative overflow-hidden min-h-13 rounded-full border-[1.5px] border-current/60 px-5 font-semibold"
        >
          {canUndo && <UndoDelay at={last.at} className="bg-brand-raised" />}
          <span className="relative">{session ? 'Abandonner' : "Annuler l'abandon"}</span>
        </button>
      )}
      <p aria-live="polite" className="sr-only">
        {canUndo && 'Recette abandonnée, minuteurs arrêtés.'}
      </p>
    </>
  )
}

function Ingredients({ recipe, isSaved }: { recipe: Recipe; isSaved: boolean }) {
  const { state } = useLocation()
  const [, setParams] = useSearchParams()
  const { servings, initial } = useServings(recipe)

  function change(next: number) {
    setParams(next === initial ? {} : { servings: String(next) }, {
      replace: true,
      preventScrollReset: true,
      state,
    })
  }

  return (
    <section
      aria-labelledby="ingredients"
      className="flex flex-col gap-5 bg-panel px-4 py-9 md:px-16 lg:px-12 lg:py-11 print:clear-both print:mt-5 print:gap-3 print:rounded-xl print:px-6 print:py-4"
    >
      <h2
        id="ingredients"
        className="font-extrabold font-title text-[2.125rem] text-panel-title leading-none"
      >
        Ingrédients
      </h2>
      {isSaved ? (
        <div className="flex items-center gap-3 print:hidden">
          <ServingsButton
            label="Une portion de moins"
            disabled={servings <= 1}
            onClick={() => change(servings - 1)}
          >
            −
          </ServingsButton>
          <output className="font-bold text-lg">{formatServings(servings)}</output>
          <ServingsButton
            label="Une portion de plus"
            disabled={servings >= MAX_SERVINGS}
            onClick={() => change(servings + 1)}
          >
            +
          </ServingsButton>
        </div>
      ) : (
        <p className="font-bold text-lg">{formatServings(servings)}</p>
      )}
      {isSaved && <AddToShopping recipe={recipe} servings={servings} />}
      <ul className="text-lg print:columns-2 print:gap-12 print:[column-rule:1px_solid_var(--color-panel-line)]">
        {recipe.ingredients.map((ingredient, index) => (
          <IngredientRow
            // biome-ignore lint/suspicious/noArrayIndexKey: les ingrédients n'ont pas d'identifiant et ne changent pas d'ordre
            key={index}
            ingredient={ingredient}
            servings={servings}
            recipeServings={recipe.servings}
          />
        ))}
      </ul>
      {servings !== recipe.servings && (
        <p className="text-[0.9375rem]">
          Recette prévue pour {formatServings(recipe.servings)} : les durées et le contenant ne changent pas
          {recipe.steps.some(({ text }) => mentionsQuantity(text)) &&
            ', ni les quantités écrites dans les étapes'}
          .
        </p>
      )}
    </section>
  )
}

type ServingsButtonProps = { label: string; disabled: boolean; onClick: () => void; children: string }

function ServingsButton({ label, disabled, onClick, children }: ServingsButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className="flex size-11 items-center justify-center rounded-full bg-panel-title font-semibold text-[1.375rem] text-panel leading-none aria-disabled:opacity-40"
    >
      {children}
    </button>
  )
}

type IngredientRowProps = { ingredient: Ingredient; servings: number; recipeServings: number }

function IngredientRow({
  ingredient: { name, precision, quantity },
  servings,
  recipeServings,
}: IngredientRowProps) {
  const { units } = settings.use()

  return (
    <li className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-panel-line border-t py-3 leading-snug print:break-inside-avoid print:grid-cols-[minmax(min-content,7.5rem)_minmax(0,1fr)] print:gap-3 print:py-1.5">
      <span className="font-bold">
        {quantity && formatQuantity(scale(quantity, servings, recipeServings), units)}
      </span>
      <span>
        {name}
        {precision && <span className="text-panel-muted">, {precision}</span>}
      </span>
    </li>
  )
}

type StepRowProps = { recipe: Recipe; step: Step; index: number; isSaved: boolean }

function StepRow({ recipe, step: { text, duration }, index, isSaved }: StepRowProps) {
  const { units } = settings.use()
  const parts = splitDurations(formatText(text, units))

  return (
    <li className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-4 gap-y-2.5 md:grid-cols-[2.75rem_minmax(0,1fr)_auto] print:break-inside-avoid">
      <span
        aria-hidden="true"
        className="font-extrabold font-title text-3xl text-accent leading-7 print:text-2xl"
      >
        {index + 1}
      </span>
      <p>
        {parts.map((part, position) =>
          position % 2 === 1 ? (
            // biome-ignore lint/suspicious/noArrayIndexKey: découpage d'un texte qui ne change pas
            <PrintedDuration key={position}>{part}</PrintedDuration>
          ) : (
            part
          ),
        )}
        {duration && parts.length === 1 && (
          <span className="hidden print:inline">
            {' '}
            <PrintedDuration>{formatDuration(parseDuration(duration))}</PrintedDuration>
          </span>
        )}
      </p>
      {duration && isSaved && (
        <StepTimer recipe={recipe} step={index} duration={formatDuration(parseDuration(duration))} />
      )}
      {duration && !isSaved && (
        <p className="col-start-2 flex items-center gap-2 font-semibold text-base text-muted md:col-start-3">
          <TimerIcon />
          {formatDuration(parseDuration(duration))}
        </p>
      )}
    </li>
  )
}

/** Mise en valeur sur le papier seulement : à l'écran, le bouton du minuteur y suffit. */
function PrintedDuration({ children }: { children: string }) {
  return <span className="print:whitespace-nowrap print:font-bold print:text-accent">{children}</span>
}

type StepTimerProps = { recipe: Recipe; step: number; duration: string }

function StepTimer({ recipe, step, duration }: StepTimerProps) {
  const running = useStepTimer(recipe.id, step)
  const { servings } = useServings(recipe)

  return (
    <button
      type="button"
      aria-label={running ? undefined : `Lancer un minuteur de ${duration}`}
      aria-disabled={!!running}
      onClick={running ? undefined : () => launchTimer(recipe, step, servings)}
      className="col-start-2 flex min-h-11 items-center gap-2 self-start justify-self-start rounded-full bg-tint pr-4 pl-3.5 font-bold text-accent text-base tabular-nums md:col-start-3 md:-my-2 print:hidden"
    >
      <TimerIcon />
      {running ? formatClock(running.left) : duration}
    </button>
  )
}
