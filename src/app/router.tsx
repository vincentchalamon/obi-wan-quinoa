import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router'
import { CookPage } from '../cooking/CookPage'
import { FavoritesPage, favoritesLoader } from '../favorites/FavoritesPage'
import { listLoader } from '../recipe/list'
import { RecipeListPage } from '../recipe/RecipeListPage'
import { RecipePage, recipeLoader, recipeShouldRevalidate } from '../recipe/RecipePage'
import { SettingsPage } from '../settings/SettingsPage'
import { ShoppingPage, shoppingLoader } from '../shopping/ShoppingPage'
import { ErrorPage } from './ErrorPage'
import { Layout } from './Layout'

const root = (
  <>
    <Outlet />
    <ScrollRestoration />
  </>
)

export const router = createBrowserRouter(
  [
    {
      element: root,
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
                { path: '/shopping', loader: shoppingLoader, element: <ShoppingPage /> },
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
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
)
