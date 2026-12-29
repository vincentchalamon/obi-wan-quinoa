import { createBrowserRouter, type Location, Outlet, ScrollRestoration } from 'react-router'
import { CookPage } from '../cooking/CookPage'
import { FavoritesPage, favoritesLoader } from '../favorites/FavoritesPage'
import { FridgePage, fridgeLoader } from '../fridge/FridgePage'
import { DictatePage, dictateLoader } from '../import/DictatePage'
import { EditPage, editLoader } from '../import/EditPage'
import { ImportPage, importLoader } from '../import/ImportPage'
import { useGiveUp } from '../import/state'
import { WebWindow } from '../import/WebWindow'
import { listLoader } from '../recipe/list'
import { RecipeListPage } from '../recipe/RecipeListPage'
import { RecipePage, recipeLoader, recipeShouldRevalidate } from '../recipe/RecipePage'
import { SettingsPage } from '../settings/SettingsPage'
import { ShoppingPage } from '../shopping/ShoppingPage'
import { ErrorPage } from './ErrorPage'
import { Layout } from './Layout'
import { followDirection } from './transitions'

let router: ReturnType<typeof createBrowserRouter>

/** Du mode cuisine, on revient en haut de la fiche, pas là où on l'avait quittée. Ailleurs, la position est retrouvée. */
function scrollKey({ key, pathname }: Location): string {
  const fromCook = router.state.location.pathname.endsWith('/cook')
  return fromCook && !pathname.endsWith('/cook') ? `${key}/top` : key
}

function Root() {
  useGiveUp()
  return (
    <>
      <Outlet />
      <WebWindow />
      <ScrollRestoration getKey={scrollKey} />
    </>
  )
}

/** Les adresses des recettes importées n'existent qu'une fois celles-ci lues. */
export function createRouter() {
  router = createBrowserRouter(
    [
      {
        element: <Root />,
        hydrateFallbackElement: null,
        children: [
          {
            element: <Layout />,
            children: [
              {
                errorElement: <ErrorPage />,
                children: [
                  { path: '/', loader: listLoader, element: <RecipeListPage /> },
                  {
                    path: '/recipes/:id',
                    loader: recipeLoader,
                    shouldRevalidate: recipeShouldRevalidate,
                    element: <RecipePage />,
                  },
                  { path: '/favorites', loader: favoritesLoader, element: <FavoritesPage /> },
                  { path: '/shopping', element: <ShoppingPage /> },
                  { path: '/settings', element: <SettingsPage /> },
                  { path: '*', element: <ErrorPage /> },
                ],
              },
            ],
          },
          {
            path: '/recipes/:id/cook',
            loader: recipeLoader,
            shouldRevalidate: recipeShouldRevalidate,
            element: <CookPage />,
            errorElement: <ErrorPage />,
          },
          {
            path: '/recipes/:id/edit',
            loader: editLoader,
            element: <EditPage />,
            errorElement: <ErrorPage />,
          },
          { path: '/fridge', loader: fridgeLoader, element: <FridgePage />, errorElement: <ErrorPage /> },
          { path: '/dictate', loader: dictateLoader, element: <DictatePage />, errorElement: <ErrorPage /> },
          {
            path: '/import',
            loader: importLoader,
            element: <ImportPage />,
            errorElement: <ErrorPage />,
          },
        ],
      },
    ],
    { basename: import.meta.env.BASE_URL },
  )
  followDirection(router)
  return router
}
