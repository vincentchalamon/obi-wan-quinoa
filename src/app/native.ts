import { App } from '@capacitor/app'
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'
import { useEffect } from 'react'
import { settings } from '../settings/settings'

/** Vrai dans l'APK, faux dans un navigateur. */
export const isNative = Capacitor.isNativePlatform()

/** Code natif : android/app/src/main/java/.../PrintPlugin.java */
const Print = registerPlugin<{ print(document: { name: string }): Promise<void> }>('Print')

const darkDevice = window.matchMedia('(prefers-color-scheme: dark)')
let onBack = () => false
let darkPage = false

export function setUpNative() {
  if (!isNative) return

  App.addListener('backButton', ({ canGoBack }) => {
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
    if (dialog) {
      // Comme la touche Échap : un panneau peut garder le retour pour lui. La page web recule d'abord d'une page.
      const canClose = dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
      if (canClose) dialog.close()
    } else if (onBack()) return
    else if (canGoBack) window.history.back()
    else App.minimizeApp()
  })

  darkDevice.addEventListener('change', styleSystemBars)
  settings.subscribe(styleSystemBars)
  styleSystemBars()
}

/** Aperçu avant impression, qui propose aussi un PDF. `name` : nom du fichier. */
export function printPage(name: string) {
  if (isNative) Print.print({ name }).catch(console.error)
  else window.print()
}

/** Bouton retour d'Android. `handler` répond vrai s'il a géré le retour lui-même. */
export function useBackButton(handler: () => boolean) {
  useEffect(() => {
    onBack = handler
    return () => {
      onBack = () => false
    }
  }, [handler])
}

/** Page verte jusqu'en bas : la barre système du bas passe en clair sur foncé. */
export function useDarkPage() {
  useEffect(() => {
    darkPage = true
    styleSystemBars()
    return () => {
      darkPage = false
      styleSystemBars()
    }
  }, [])
}

function styleSystemBars() {
  if (!isNative) return
  const { theme } = settings.get()
  const dark = darkPage || theme === 'dark' || (theme === 'system' && darkDevice.matches)
  // En haut, toujours le bandeau vert. En bas, la navigation suit le thème.
  SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar })
  SystemBars.setStyle({
    style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    bar: SystemBarType.NavigationBar,
  })
}
