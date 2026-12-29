import type { ReactNode } from 'react'
import { PageHeader } from '../app/PageHeader'
import { isAndroid, isInstalled, isIPhone, isPwa } from '../app/pwa'
import { Segmented } from '../app/Segmented'
import { BackupSettings } from '../backup/BackupSettings'
import { formatQuantity, formatTemperature, type UnitSystem } from '../recipe/quantity'
import { type Engine, settings, type Theme } from './settings'

const UNITS: { value: UnitSystem; label: string }[] = [
  { value: 'metric', label: 'Métrique' },
  { value: 'us', label: 'US' },
]

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Auto' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
]

const ENGINES: { value: Engine; label: string; hint: string }[] = [
  {
    value: 'google',
    label: 'Google',
    hint: 'Montre la photo, la note et la durée des recettes. Demande une fois votre choix sur les cookies.',
  },
  {
    value: 'duckduckgo',
    label: 'DuckDuckGo',
    hint: 'Ne demande rien sur les cookies, mais ne montre pas de photo.',
  },
]

const REPOSITORY = 'https://github.com/vincentchalamon/obi-wan-quinoa'

const LICENSES = [
  { label: 'Logiciel libre, licence AGPL-3.0', href: `${REPOSITORY}/blob/main/LICENSE` },
  { label: 'Recettes : CC BY-SA 4.0', href: 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr' },
  { label: 'Codes-barres : Open Food Facts, ODbL', href: 'https://world.openfoodfacts.org/terms-of-use' },
  { label: 'Code source', href: REPOSITORY },
]

export function SettingsPage() {
  const { units, theme, engine } = settings.use()

  return (
    <>
      <PageHeader title="Réglages" />
      <main className="mx-auto max-w-7xl px-4 py-6.5 md:px-16 lg:py-10">
        <div className="flex max-w-xl flex-col gap-7">
          <Group title="Unités de mesure">
            {UNITS.map(({ value, label }) => (
              <UnitOption
                key={value}
                label={label}
                hint={example(value)}
                checked={units === value}
                onChange={() => settings.set({ units: value })}
              />
            ))}
          </Group>
          <Group title="Recherche sur Internet">
            <Segmented
              name="engine"
              options={ENGINES}
              value={engine}
              onChange={(value) => settings.set({ engine: value })}
            />
            <p aria-live="polite" className="text-[0.9375rem] text-muted">
              {ENGINES.find(({ value }) => value === engine)?.hint}
            </p>
          </Group>
          <Group title="Thème">
            <Segmented
              name="theme"
              options={THEMES}
              value={theme}
              onChange={(value) => settings.set({ theme: value })}
            />
          </Group>
          <Group title="Sauvegarde" id="backup">
            <BackupSettings />
          </Group>
          {isPwa && isAndroid && (
            <Install title="Application Android">
              <p>Avec elle, les minuteurs sonnent même quand le téléphone est verrouillé.</p>
              <a
                href={`${REPOSITORY}/releases`}
                className="flex min-h-11 items-center font-bold text-accent underline underline-offset-4"
              >
                Voir les versions à télécharger
              </a>
            </Install>
          )}
          {isPwa && isIPhone && !isInstalled && (
            <Install title="Installer sur l'iPhone">
              <p>Dans Safari, touchez Partager, puis "Sur l'écran d'accueil".</p>
            </Install>
          )}
          <div className="text-[0.9375rem] text-muted">
            <p>Version {import.meta.env.VITE_VERSION ?? 'de développement'}</p>
            <ul>
              {LICENSES.map(({ label, href }) => (
                <li key={href}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center underline underline-offset-4"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </>
  )
}

function example(units: UnitSystem): string {
  return [
    formatQuantity({ value: 250, unit: 'GRAM' }, units),
    formatQuantity({ value: 300, unit: 'MILLILITER' }, units),
    formatTemperature(180, units),
  ].join(', ')
}

function Install({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 font-extrabold font-title text-[1.625rem] leading-tight">{title}</h2>
      {children}
    </section>
  )
}

type GroupProps = { title: string; id?: string; children: ReactNode }

/** `id` : un lien peut y mener. */
function Group({ title, id, children }: GroupProps) {
  return (
    <fieldset id={id} className="scroll-mt-[calc(var(--safe-top)+1.25rem)] flex min-w-0 flex-col gap-2.5">
      <legend className="mb-3 max-w-full hyphens-auto font-extrabold font-title text-[1.625rem] leading-tight">
        {title}
      </legend>
      {children}
    </fieldset>
  )
}

type UnitOptionProps = { label: string; hint: string; checked: boolean; onChange: () => void }

function UnitOption({ label, hint, checked, onChange }: UnitOptionProps) {
  return (
    <label className="flex min-h-14 items-center gap-4 rounded-[1.125rem] border-2 border-line bg-surface px-4 py-2 has-checked:border-accent">
      <input
        type="radio"
        name="units"
        checked={checked}
        onChange={onChange}
        className="size-6 shrink-0 accent-accent"
      />
      <span className="flex min-w-0 flex-col">
        <span className="font-bold text-lg">{label}</span>
        <span className="text-[0.9375rem] text-muted">{hint}</span>
      </span>
    </label>
  )
}
