import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'pwa/**',
  fullyParallel: true,
  timeout: 15_000,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    baseURL: 'http://localhost:4173',
  },
  projects: [
    { name: 'tablet', use: { viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: 'small-phone', use: { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true } },
    {
      name: 'pwa',
      testDir: 'e2e/pwa',
      testIgnore: [],
      use: {
        baseURL: 'http://localhost:4174/obi-wan-quinoa/',
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        serviceWorkers: 'allow',
      },
    },
  ],
  // Des builds à part, avec les recettes de test.
  webServer: [
    {
      command:
        'npx vite build --mode e2e --outDir dist-e2e --logLevel warn && npx vite preview --outDir dist-e2e --strictPort --bypass-lock',
      env: { VITE_VERSION: '1.2.3-beta.4' },
      url: 'http://localhost:4173',
      reuseExistingServer: false,
    },
    {
      command:
        'npx vite build --mode e2e-pwa --outDir dist-e2e-pwa --logLevel warn && npx vite preview --mode e2e-pwa --outDir dist-e2e-pwa --port 4174 --strictPort --bypass-lock',
      url: 'http://localhost:4174/obi-wan-quinoa/',
      reuseExistingServer: false,
    },
  ],
})
