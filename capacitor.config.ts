/// <reference types="@capacitor/app" />
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.vincentchalamon.obiwanquinoa',
  appName: 'Obi-Wan Quinoa',
  webDir: 'dist',
  // Prolonge l'écran de démarrage jusqu'à l'affichage de la page.
  backgroundColor: '#1f5138',
  plugins: {
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover' },
  },
}

export default config
