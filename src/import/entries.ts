import type { Draft } from './draft'

/** Une ligne comprise, dans l'ordre où elle a été dite. `LOST` : de la voix sans aucun mot. */
export type Entry = { key: string; kind: 'INGREDIENT' | 'STEP' | 'LOST'; text: string; number?: number }

/** La fin d'une phrase change encore ce qu'on en comprend. */
const SETTLED = 1200

/** `latest` : le moment du dernier mot, si l'on parle encore. */
export function listEntries({ ingredients, steps }: Draft, latest = Number.POSITIVE_INFINITY): Entry[] {
  let number = 0
  const lines = [
    // Une quantité corrigée se remarque : la clé change avec le texte.
    ...ingredients.map((line, index) => ({
      ...line,
      kind: 'INGREDIENT' as const,
      key: `i${index}${line.text}`,
    })),
    ...steps.map((line, index) => ({
      ...line,
      kind: 'STEP' as const,
      key: `s${index}`,
      number: line.text ? ++number : undefined,
    })),
  ]
  return lines
    .flatMap(({ kind, text, heard, key, ...line }) =>
      heard && heard.to < latest - SETTLED
        ? [
            {
              key,
              kind: text ? kind : ('LOST' as const),
              text,
              at: heard.to,
              number: 'number' in line ? line.number : undefined,
            },
          ]
        : [],
    )
    .sort((a, b) => a.at - b.at)
}
