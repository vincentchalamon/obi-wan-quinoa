import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  const recipes = mode === 'test' || mode === 'e2e' ? 'e2e/recipes' : 'recipes'
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '#recipes': fileURLToPath(new URL(recipes, import.meta.url)) } },
    test: { include: ['src/**/*.test.ts'] },
  }
})
