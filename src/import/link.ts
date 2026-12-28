/** Suivi ajouté par les réseaux et les moteurs de recherche : la page reste la même sans lui. */
const TRACKING = /^(utm_|fbclid|gclid|xtor|srsltid|mc_)/

/**
 * Le lien d'un texte collé ou partagé, souvent accompagné d'un titre. Toujours en HTTPS, et toujours écrit de la même
 * façon : il sert aussi à reconnaître une recette déjà importée.
 */
export function findLink(text: string): string | undefined {
  const found =
    /(?:https?:\/\/|\bwww\.)[^\s<>"]+/i.exec(text)?.[0] ??
    // "exemple.fr/gateau", tapé sans le début.
    /^\s*((?:[\w-]+\.)+[a-z]{2,}\/\S+)\s*$/i.exec(text)?.[1]
  if (!found) return undefined
  try {
    const url = new URL(found.replace(/^(?:http:\/\/|(?!https:))/i, 'https://').replace(/[).,;:!?\]]+$/, ''))
    url.hash = ''
    for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name)
    return url.href
  } catch {
    return undefined
  }
}

/** "marmiton.org" */
export const describeSite = (url: string) => new URL(url).hostname.replace(/^www\./, '')

/** "marmiton.org/recettes/..." : le site d'abord, le reste se coupe. */
export function describeAddress(url: string): string {
  const address = url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')
  try {
    return decodeURI(address)
  } catch {
    return address
  }
}
