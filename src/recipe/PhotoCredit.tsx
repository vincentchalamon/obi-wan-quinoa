import type { PhotoCredit as Credit } from '../api/types'

/** Les licences CC BY demandent l'auteur, la source, la licence et la mention des modifications. */
export function PhotoCredit({ photo: { author, license, source } }: { photo: Credit }) {
  return (
    <p className="mt-3 text-[0.9375rem] text-muted">
      <a href={source} target="_blank" rel="noreferrer" className="underline">
        Photo
      </a>
      {author && ` : ${author}`}, recadrée,{' '}
      <a href={licenseUrl(license)} target="_blank" rel="noreferrer" className="underline">
        {license}
      </a>
    </p>
  )
}

function licenseUrl(license: string): string {
  if (license === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/deed.fr'
  if (license === 'Domaine public') return 'https://creativecommons.org/publicdomain/mark/1.0/deed.fr'
  // "CC BY-SA 4.0"
  const [, code = '', version] = license.split(' ')
  return `https://creativecommons.org/licenses/${code.toLowerCase()}/${version}/deed.fr`
}
