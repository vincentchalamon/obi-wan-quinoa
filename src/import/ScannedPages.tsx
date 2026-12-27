import { useEffect, useState } from 'react'
import type { Draft } from './draft'
import type { Excerpt } from './scan'

type Scans = NonNullable<Draft['scans']>

function useAddress(image: Blob | undefined): string | undefined {
  const [address, setAddress] = useState<string>()
  useEffect(() => {
    if (!image) return
    const created = URL.createObjectURL(image)
    setAddress(created)
    return () => URL.revokeObjectURL(created)
  }, [image])
  return address
}

/** Les photos, à comparer avec ce qui en a été lu. */
export function ScannedPages({ scans }: { scans: Scans }) {
  return (
    <details className="mx-auto mt-4 max-w-3xl px-4">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-lg">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-5 shrink-0 in-open:rotate-90"
        >
          <path d="M9 5l7 7-7 7" />
        </svg>
        {scans.length > 1 ? 'Voir les photos' : 'Voir la photo'}
      </summary>
      {scans.map((scan, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: les photos ne changent pas
        <ScannedPage key={index} {...scan} number={index + 1} />
      ))}
    </details>
  )
}

function ScannedPage({ image, ratio, number }: Scans[number] & { number: number }) {
  const address = useAddress(image)
  return (
    <img
      src={address}
      alt={`Page ${number}`}
      style={{ aspectRatio: 1 / ratio }}
      className="mt-2 w-full rounded-2xl"
    />
  )
}

/** Ce que la photo dit d'une ligne, au-dessus de son texte. */
export function ScannedLine({ scans, excerpt }: { scans?: Scans; excerpt?: Excerpt }) {
  const scan = excerpt && scans?.[excerpt.page]
  const address = useAddress(scan?.image)
  if (!scan) return null
  const { left, top, width, height } = excerpt
  return (
    <div
      role="img"
      aria-label="Extrait de la photo"
      className="relative max-h-[30dvh] w-full shrink-0 overflow-hidden rounded-xl"
      style={{ aspectRatio: width / height }}
    >
      <img
        src={address}
        alt=""
        className="absolute max-w-none"
        style={{
          width: `${100 / width}%`,
          left: `${(-100 * left) / width}%`,
          top: `${(-100 * top) / height}%`,
        }}
      />
    </div>
  )
}
